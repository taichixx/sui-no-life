// Sui no Life no PC (Electron). Não usa navegador nem internet:
// abre os arquivos locais de www/ e só fala com a IA da rede de casa ou do próprio PC.
const { app, BrowserWindow, ipcMain, shell, Menu, Notification } = require('electron');
const path = require('path');
const http = require('http');
const os = require('os');

const fs = require('fs');
app.setName('Sui no Life');
// Quem já usava as versões antigas (chamadas "Ana" ou "Xodozinho") continua com os mesmos dados.
// (Só quando a pasta é a padrão: se outra pasta já foi escolhida, ela é respeitada.)
if (app.getPath('userData') === path.join(app.getPath('appData'), 'Sui no Life')) {
  for (const nome of ['Ana', 'Xodozinho']) {
    const antiga = path.join(app.getPath('appData'), nome);
    if (fs.existsSync(path.join(antiga, 'IndexedDB'))) { app.setPath('userData', antiga); break; }
  }
}
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win;
function criarJanela() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 380, minHeight: 560,
    title: 'Sui no Life', backgroundColor: '#100d18',
    icon: path.join(__dirname, '..', 'www', 'img', 'icone.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false,
    },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', 'www', 'index.html'));
  // Nenhum link abre dentro do app; links externos (se houver) vão para fora.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  // F11 = tela cheia, F12 = ferramentas de depuração, Ctrl+R = recarregar
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (i.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
    if (i.control && i.key.toLowerCase() === 'r') { win.reload(); e.preventDefault(); }
  });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(criarJanela);
app.on('window-all-closed', () => app.quit());

// IPs deste PC na rede (para procurar o PS4 na mesma rede)
ipcMain.handle('ana:redes', () => Object.values(os.networkInterfaces()).flat()
  .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address));

// Servidor de IA protegido por chave: só aceita um cabeçalho "Bearer <chave>" simples.
const autorizacao = a => (typeof a === 'string' && /^Bearer [\w.\-]{1,200}$/.test(a) ? { Authorization: a } : {});
// Resposta da IA chegando aos pedaços (streaming): cada pedaço vai para a página na hora.
ipcMain.handle('ana:stream', async (e, id, req) => {
  const { url, body, timeoutMs = 180000, auth } = req || {};
  if (!/^https?:\/\//i.test(String(url))) return { ok: false, status: 0, erro: 'Endereço inválido' };
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', ...autorizacao(auth) }, body: JSON.stringify(body) });
    if (!r.ok || !r.body) return { ok: false, status: r.status, texto: await r.text() };
    const dec = new TextDecoder(); let tudo = '';
    for await (const parte of r.body) { const s = dec.decode(parte, { stream: true }); tudo += s; if (!e.sender.isDestroyed()) e.sender.send('ana:parte', id, s); }
    return { ok: true, status: r.status, texto: tudo };
  } catch (err) {
    return { ok: false, status: 0, erro: err.name === 'AbortError' ? 'tempo esgotado' : String(err.cause?.code || err.message || err) };
  } finally { clearTimeout(t); }
});
// Aviso do sistema que fica na tela até você clicar ou fechar.
const avisos = new Set();
ipcMain.handle('ana:notificar', (_e, { titulo, texto } = {}) => {
  if (!Notification.isSupported()) return false;
  const n = new Notification({ title: String(titulo || 'Sui no Life'), body: String(texto || ''), icon: path.join(__dirname, '..', 'www', 'img', 'icone.png'), timeoutType: 'never', urgency: 'normal' });
  avisos.add(n);
  n.on('click', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.webContents.send('ana:abrir-conversa'); } avisos.delete(n); });
  n.on('close', () => avisos.delete(n));
  n.show(); return true;
});
ipcMain.handle('ana:focar', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

// Pedidos HTTP para a IA saem daqui (processo principal), sem as restrições de CORS da página.
ipcMain.handle('ana:http', async (_e, req) => {
  const { url, method = 'GET', body, timeoutMs = 180000, auth } = req || {};
  if (!/^https?:\/\//i.test(String(url))) return { ok: false, status: 0, erro: 'Endereço inválido' };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      method, signal: ctl.signal,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...autorizacao(auth) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const texto = await r.text();
    return { ok: r.ok, status: r.status, texto };
  } catch (err) {
    return { ok: false, status: 0, erro: err.name === 'AbortError' ? 'tempo esgotado' : String(err.cause?.code || err.message || err) };
  } finally { clearTimeout(t); }
});

/* ---------- Sincronização com o celular (rede de casa, porta 8765) ----------
   Este processo só repassa os pedidos para a página, que confere a senha
   (tudo chega criptografado) e responde. Sem a senha, nada é lido nem gravado. */
const PORTA_SYNC = 8765;
let servidorSync = null, seqSync = 0;
const esperando = new Map();
const ipsLocais = () => Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
function pedirAPagina(pedido) {
  return new Promise(ok => {
    if (!win || win.isDestroyed()) return ok({ status: 503, corpo: { erro: 'janela fechada' } });
    const id = ++seqSync; const t = setTimeout(() => { esperando.delete(id); ok({ status: 504, corpo: { erro: 'sem resposta' } }); }, 180000);
    esperando.set(id, r => { clearTimeout(t); ok(r); });
    win.webContents.send('ana:sync-pedido', id, pedido);
  });
}
ipcMain.handle('ana:sync-resposta', (_e, id, r) => { const f = esperando.get(id); if (f) { esperando.delete(id); f(r || { status: 500, corpo: {} }); } });
ipcMain.handle('ana:sync-ligar', (_e, ligar) => new Promise(ok => {
  if (!ligar) { if (servidorSync) { servidorSync.close(); servidorSync = null; } return ok({ ok: true, ligado: false }); }
  if (servidorSync) return ok({ ok: true, ligado: true, porta: PORTA_SYNC, ips: ipsLocais() });
  const srv = http.createServer((req, res) => {
    const cab = { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Private-Network': 'true' };
    if (req.method === 'OPTIONS') { res.writeHead(204, cab); return res.end(); }
    const partes = []; let tam = 0, grande = false;
    req.on('data', c => { tam += c.length; if (tam > 300 * 1024 * 1024) { grande = true; req.destroy(); } else partes.push(c); });
    req.on('end', async () => {
      if (grande) return;
      let corpo = null; try { if (tam) corpo = JSON.parse(Buffer.concat(partes).toString('utf8')); } catch { res.writeHead(400, cab); return res.end('{"erro":"json"}'); }
      const r = await pedirAPagina({ metodo: req.method, caminho: String(req.url || '').split('?')[0], corpo });
      res.writeHead(r.status || 200, cab); res.end(JSON.stringify(r.corpo ?? {}));
    });
  });
  srv.on('error', err => { servidorSync = null; ok({ ok: false, erro: err.code || err.message }); });
  srv.listen(PORTA_SYNC, '0.0.0.0', () => { servidorSync = srv; ok({ ok: true, ligado: true, porta: PORTA_SYNC, ips: ipsLocais() }); });
}));
