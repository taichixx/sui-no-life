package com.ana.companheira;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import android.os.StatFs;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

/**
 * IA dentro do celular (experimental).
 * - info: identifica o aparelho (RAM, espaço, processador) para recomendar um modelo.
 * - baixar / cancelar / apagar: baixa o modelo (uma vez; continua de onde parou se a internet cair).
 * - iniciar / parar: liga o motor (llama.cpp) só neste aparelho (127.0.0.1), protegido por uma chave.
 * O motor vem dentro do APK (lib/arm64-v8a/libllama_*.so) e roda como um processo separado.
 */
@CapacitorPlugin(name = "IALocal")
public class IALocalPlugin extends Plugin {
    private static final String[] HOSTS_PERMITIDOS = { "huggingface.co", "cdn-lfs.huggingface.co", "cas-bridge.xethub.hf.co", "cdn-lfs-us-1.hf.co", "cdn-lfs.hf.co" };
    private Process proc;
    private final StringBuilder saida = new StringBuilder();
    private volatile boolean cancelar = false;
    private volatile Thread baixando = null;

    private File pasta() {
        File d = new File(getContext().getFilesDir(), "modelos");
        if (!d.exists()) d.mkdirs();
        return d;
    }

    private static boolean nomeValido(String n) {
        return n != null && n.matches("[A-Za-z0-9._-]{1,120}\\.gguf");
    }

    private static String recursosCpu() {
        try (BufferedReader r = new BufferedReader(new FileReader("/proc/cpuinfo"))) {
            String l;
            while ((l = r.readLine()) != null) if (l.startsWith("Features")) return l;
        } catch (Exception ignored) { }
        return "";
    }

    private boolean rodando() {
        if (proc == null) return false;
        try { proc.exitValue(); return false; } catch (IllegalThreadStateException e) { return true; }
    }

    @PluginMethod
    public void info(PluginCall call) {
        ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        am.getMemoryInfo(mi);
        StatFs sf = new StatFs(getContext().getFilesDir().getPath());
        String f = recursosCpu();
        JSObject r = new JSObject();
        r.put("aparelho", Build.MANUFACTURER + " " + Build.MODEL);
        r.put("android", Build.VERSION.RELEASE);
        r.put("abi", Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "");
        r.put("ram", mi.totalMem);
        r.put("ramLivre", mi.availMem);
        r.put("espacoLivre", sf.getAvailableBytes());
        r.put("nucleos", Runtime.getRuntime().availableProcessors());
        r.put("dotprod", f.contains("asimddp"));
        r.put("i8mm", f.contains("i8mm"));
        r.put("motor", new File(getContext().getApplicationInfo().nativeLibraryDir, "libllama_dotprod.so").exists());
        JSArray modelos = new JSArray();
        File[] arqs = pasta().listFiles();
        if (arqs != null) for (File a : arqs) {
            JSObject m = new JSObject();
            m.put("arquivo", a.getName());
            m.put("tamanho", a.length());
            m.put("completo", a.getName().endsWith(".gguf"));
            modelos.put(m);
        }
        r.put("modelos", modelos);
        r.put("rodando", rodando());
        r.put("baixando", baixando != null);
        call.resolve(r);
    }

    @PluginMethod
    public void baixar(PluginCall call) {
        final String url = call.getString("url"), arquivo = call.getString("arquivo");
        if (!nomeValido(arquivo) || url == null || !url.startsWith("https://huggingface.co/")) { call.reject("Endereço ou nome de arquivo inválido."); return; }
        if (baixando != null) { call.reject("Já estou baixando um modelo."); return; }
        cancelar = false;
        final File destino = new File(pasta(), arquivo), parte = new File(pasta(), arquivo + ".part");
        baixando = new Thread(() -> {
            HttpURLConnection c = null;
            try {
                long ja = parte.exists() ? parte.length() : 0;
                URL u = new URL(url);
                // segue os redirecionamentos só para servidores do Hugging Face, sempre por https
                for (int i = 0; i < 6; i++) {
                    c = (HttpURLConnection) u.openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(15000); c.setReadTimeout(30000);
                    c.setRequestProperty("User-Agent", "sui-no-life");
                    if (ja > 0) c.setRequestProperty("Range", "bytes=" + ja + "-");
                    int st = c.getResponseCode();
                    if (st >= 300 && st < 400) {
                        URL prox = new URL(u, c.getHeaderField("Location"));
                        c.disconnect();
                        if (!"https".equals(prox.getProtocol()) || !hostPermitido(prox.getHost())) throw new Exception("redirecionamento não permitido: " + prox.getHost());
                        u = prox; continue;
                    }
                    break;
                }
                int st = c.getResponseCode();
                if (st == 416) { ja = 0; parte.delete(); throw new Exception("arquivo mudou no servidor; tente de novo"); }
                if (st != 200 && st != 206) throw new Exception("HTTP " + st);
                if (st == 200) ja = 0;                                   // servidor não continuou: começa do zero
                long total = ja + c.getContentLengthLong();
                try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(parte, ja > 0)) {
                    byte[] buf = new byte[1 << 16]; int n; long feito = ja, ultimo = 0;
                    while ((n = in.read(buf)) > 0) {
                        if (cancelar) throw new InterruptedException();
                        out.write(buf, 0, n); feito += n;
                        long agora = System.currentTimeMillis();
                        if (agora - ultimo > 500) { ultimo = agora; progresso(arquivo, feito, total, "baixando", null); }
                    }
                    if (total > 0 && feito < total) throw new Exception("download incompleto");
                }
                if (!parte.renameTo(destino)) throw new Exception("não consegui salvar o arquivo");
                progresso(arquivo, destino.length(), destino.length(), "pronto", null);
            } catch (InterruptedException e) {
                progresso(arquivo, parte.length(), 0, "pausado", null);
            } catch (Exception e) {
                progresso(arquivo, parte.length(), 0, "erro", e.getMessage());
            } finally {
                if (c != null) c.disconnect();
                baixando = null;
            }
        });
        baixando.start();
        call.resolve();
    }

    private static boolean hostPermitido(String h) {
        for (String p : HOSTS_PERMITIDOS) if (h.equals(p)) return true;
        return h.endsWith(".huggingface.co") || h.endsWith(".hf.co");
    }

    private void progresso(String arquivo, long feito, long total, String estado, String erro) {
        JSObject d = new JSObject();
        d.put("arquivo", arquivo); d.put("baixado", feito); d.put("total", total); d.put("estado", estado);
        if (erro != null) d.put("erro", erro);
        notifyListeners("progresso", d);
    }

    @PluginMethod
    public void cancelar(PluginCall call) { cancelar = true; call.resolve(); }

    @PluginMethod
    public void apagar(PluginCall call) {
        String arquivo = call.getString("arquivo");
        if (!nomeValido(arquivo)) { call.reject("Nome inválido."); return; }
        if (rodando()) pararProcesso();
        new File(pasta(), arquivo).delete();
        new File(pasta(), arquivo + ".part").delete();
        call.resolve();
    }

    @PluginMethod
    public void iniciar(PluginCall call) {
        final String arquivo = call.getString("arquivo"), chave = call.getString("chave");
        final int porta = call.getInt("porta", 8090), ctx = call.getInt("ctx", 12288), threads = call.getInt("threads", 4);
        if (!nomeValido(arquivo) || chave == null || !chave.matches("[A-Za-z0-9]{16,64}")) { call.reject("Pedido inválido."); return; }
        File modelo = new File(pasta(), arquivo);
        if (!modelo.exists()) { call.reject("O modelo não foi baixado."); return; }
        if (rodando()) { call.resolve(); return; }
        String f = recursosCpu();
        File libs = new File(getContext().getApplicationInfo().nativeLibraryDir);
        File motor = new File(libs, f.contains("i8mm") ? "libllama_i8mm.so" : "libllama_dotprod.so");
        if (!f.contains("asimddp")) { call.reject("Este processador não é compatível com a IA no celular."); return; }
        if (!motor.exists()) { call.reject("O motor de IA não veio neste APK."); return; }
        List<String> cmd = new ArrayList<>();
        cmd.add(motor.getAbsolutePath());
        cmd.add("-m"); cmd.add(modelo.getAbsolutePath());
        cmd.add("--host"); cmd.add("127.0.0.1");
        cmd.add("--port"); cmd.add(String.valueOf(porta));
        cmd.add("--api-key"); cmd.add(chave);
        cmd.add("-c"); cmd.add(String.valueOf(ctx));
        cmd.add("-t"); cmd.add(String.valueOf(threads));
        cmd.add("-np"); cmd.add("2");                 // 2 espaços: conversa e tarefas de fundo
        cmd.add("--jinja");
        cmd.add("--reasoning-budget"); cmd.add("0");
        cmd.add("--no-webui");
        synchronized (saida) { saida.setLength(0); }
        try {
            ProcessBuilder pb = new ProcessBuilder(cmd).redirectErrorStream(true);
            pb.environment().put("LD_LIBRARY_PATH", libs.getAbsolutePath());
            pb.directory(pasta());
            proc = pb.start();
        } catch (Exception e) { call.reject("Não consegui ligar o motor: " + e.getMessage()); return; }
        final Process p = proc;
        final boolean[] respondeu = { false };
        new Thread(() -> {
            try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream()))) {
                String l;
                while ((l = r.readLine()) != null) {
                    synchronized (saida) { saida.append(l).append('\n'); if (saida.length() > 12000) saida.delete(0, saida.length() - 8000); }
                    if (!respondeu[0] && l.contains("listening on")) { respondeu[0] = true; call.resolve(); }
                }
            } catch (Exception ignored) { }
            if (!respondeu[0]) { respondeu[0] = true; call.reject("O motor parou ao ligar. " + ultimasLinhas(6)); }
        }).start();
        new Thread(() -> {
            try { Thread.sleep(180000); } catch (InterruptedException ignored) { }
            if (!respondeu[0]) { respondeu[0] = true; pararProcesso(); call.reject("O motor demorou demais para ligar."); }
        }).start();
    }

    private String ultimasLinhas(int n) {
        synchronized (saida) {
            String[] ls = saida.toString().split("\n");
            StringBuilder b = new StringBuilder();
            for (int i = Math.max(0, ls.length - n); i < ls.length; i++) b.append(ls[i]).append('\n');
            return b.toString().trim();
        }
    }

    private void pararProcesso() {
        if (proc != null) { proc.destroy(); try { proc.waitFor(); } catch (Exception ignored) { } proc = null; }
    }

    @PluginMethod
    public void parar(PluginCall call) { pararProcesso(); call.resolve(); }

    @PluginMethod
    public void estado(PluginCall call) {
        JSObject r = new JSObject();
        r.put("rodando", rodando());
        r.put("saida", ultimasLinhas(15));
        call.resolve(r);
    }

    @Override
    protected void handleOnDestroy() { pararProcesso(); }
}
