/* =====================================================================
   Conexão com a IA (Garlic LLM no PS4, API compatível com OpenAI).
   Não usa internet: só a rede de casa. Sem IA, o app continua funcionando.
   ===================================================================== */
'use strict';
const IA = (() => {
  const PADRAO = { url: 'http://192.168.0.100:8080/v1/chat/completions', modelo: 'Qwen3.5-9B' };
  let cfg = { ...PADRAO }, online = null, ultimoTeste = 0, modelosVistos = [];

  async function carregar() {
    cfg.url = await DB.kv('ia_url', PADRAO.url);
    cfg.modelo = await DB.kv('ia_modelo', PADRAO.modelo);
  }
  async function salvar(url, modelo) {
    url = String(url || '').trim(); modelo = String(modelo || '').trim() || PADRAO.modelo;
    // Aceita só o IP (ex.: 192.168.0.111) ou IP:porta e completa o resto.
    if (url && !/^https?:\/\//i.test(url)) url = 'http://' + url;
    if (url && !/\/v1\/chat\/completions\/?$/.test(url)) url = url.replace(/\/+$/, '').replace(/\/v1$/, '') + (/:\d+$/.test(url.replace(/\/+$/, '')) ? '' : ':8080') + '/v1/chat/completions';
    cfg.url = url || PADRAO.url; cfg.modelo = modelo;
    await DB.setKv('ia_url', cfg.url); await DB.setKv('ia_modelo', cfg.modelo);
    online = null; ultimoTeste = 0;
    return { ...cfg };
  }

  /** HTTP: no PC passa pelo Electron (sem CORS); no celular (Capacitor) o fetch já é nativo. */
  async function http(url, method = 'GET', body = null, timeoutMs = 180000) {
    if (window.anaNativo?.http) {
      const r = await window.anaNativo.http({ url, method, body, timeoutMs });
      if (r.erro) throw new Error(r.erro);
      return r;
    }
    // Celular (Capacitor): conexão nativa do Android, com limite de tempo de verdade.
    const nativo = window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.CapacitorHttp;
    if (nativo) {
      const conectar = Math.min(timeoutMs, 4000);
      const pedido = nativo.request({ url, method, headers: body ? { 'Content-Type': 'application/json' } : {}, data: body || undefined,
        connectTimeout: conectar, readTimeout: timeoutMs, responseType: 'text' });
      let t; const limite = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('tempo esgotado')), timeoutMs + 1500); });
      try {
        const r = await Promise.race([pedido, limite]);
        const texto = typeof r.data === 'string' ? r.data : JSON.stringify(r.data ?? '');
        return { ok: r.status >= 200 && r.status < 300, status: r.status, texto };
      } catch (e) { throw new Error(e.message || String(e)); }
      finally { clearTimeout(t); }
    }
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { method, signal: ctl.signal, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
      return { ok: r.ok, status: r.status, texto: await r.text() };
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'tempo esgotado' : (e.message || String(e))); }
    finally { clearTimeout(t); }
  }

  // Corta as palavras muito improváveis (é delas que saem coisas sem sentido, como "chutar pão").
  const AMOSTRAGEM = { top_p: 0.9, min_p: 0.05, repeat_penalty: 1.05 };
  function limparPensamento(txt) {
    return String(txt || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '').trim();
  }

  /** Texto parcial sem o "pensamento" do modelo (inclusive um <think> ainda aberto). */
  function parcialLimpo(t) {
    t = String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
    if (/<\/think>/i.test(t)) t = t.replace(/^[\s\S]*?<\/think>/i, '');
    const i = t.search(/<think>/i); if (i >= 0) t = t.slice(0, i);
    return t.trimStart();
  }
  /** Resposta em pedaços (SSE): vai chamando aoParcial(textoAtéAgora). Devolve o texto completo. */
  async function chamarAosPedacos(corpo, timeoutMs, aoParcial) {
    let buf = '', conteudo = '', bruto = '';
    const ler = s => {
      bruto += s; buf += s; let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const linha = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!linha.startsWith('data:')) continue;
        const d = linha.slice(5).trim(); if (d === '[DONE]') continue;
        try { const j = JSON.parse(d); const c = j?.choices?.[0]?.delta?.content ?? j?.choices?.[0]?.message?.content; if (c) { conteudo += c; aoParcial(parcialLimpo(conteudo)); } } catch {}
      }
    };
    let r;
    if (window.anaNativo?.stream) {
      r = await window.anaNativo.stream({ url: cfg.url, body: corpo, timeoutMs }, ler);
      if (r.erro) throw new Error(r.erro);
    } else {
      // Celular: fetch normal do WebView (a IA do PS4 libera o acesso), lendo aos pedaços.
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
      try {
        const resp = await fetch(cfg.url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
        if (resp.ok && resp.body?.getReader) {
          const rd = resp.body.getReader(), dec = new TextDecoder();
          for (;;) { const { done, value } = await rd.read(); if (done) break; ler(dec.decode(value, { stream: true })); }
          r = { ok: true, status: resp.status, texto: bruto };
        } else r = { ok: resp.ok, status: resp.status, texto: await resp.text() };
      } catch (e) { throw new Error(e.name === 'AbortError' ? 'tempo esgotado' : (e.message || String(e))); }
      finally { clearTimeout(t); }
    }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    ler('\n');
    if (!conteudo) { try { conteudo = JSON.parse(r.texto)?.choices?.[0]?.message?.content || ''; } catch {} }   // servidor sem streaming
    return conteudo;
  }

  /** Devolve {ok:true, texto} ou {ok:false, erro}. Com aoParcial, a resposta chega aos pedaços. */
  async function chamar(mensagens, { maxTokens = 500, temperatura = 0.8, timeoutMs = 180000, aoParcial = null } = {}) {
    if (aoParcial) {
      try {
        const bruto = await chamarAosPedacos({ model: cfg.modelo, messages: mensagens, temperature: temperatura, max_tokens: maxTokens, ...AMOSTRAGEM, stream: true }, timeoutMs, aoParcial);
        const texto = limparPensamento(bruto); online = true; ultimoTeste = Date.now();
        if (!texto) return { ok: false, erro: 'A IA respondeu vazio. Tente de novo.' };
        return { ok: true, texto };
      } catch (e) {
        online = false; ultimoTeste = Date.now();
        return { ok: false, erro: `Não consegui falar com a IA (${cfg.url}). Veja se o PS4 está ligado com o Garlic LLM e se o IP está certo. Detalhe: ${e.message}` };
      }
    }
    try {
      const r = await http(cfg.url, 'POST', { model: cfg.modelo, messages: mensagens, temperature: temperatura, max_tokens: maxTokens, ...AMOSTRAGEM }, timeoutMs);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const d = JSON.parse(r.texto);
      const texto = limparPensamento(d?.choices?.[0]?.message?.content);
      online = true; ultimoTeste = Date.now();
      if (!texto) return { ok: false, erro: 'A IA respondeu vazio. Tente de novo.' };
      return { ok: true, texto };
    } catch (e) {
      online = false; ultimoTeste = Date.now();
      return { ok: false, erro: `Não consegui falar com a IA (${cfg.url}). Veja se o PS4 está ligado com o Garlic LLM e se o IP está certo. Detalhe: ${e.message}` };
    }
  }

  /** Testa a conexão (GET /v1/models). Resultado guardado por 30 s. */
  async function status(forcar = false) {
    if (!forcar && online !== null && Date.now() - ultimoTeste < 30000) return { online, modelos: modelosVistos, ...cfg };
    let modelos = [];
    try {
      const r = await http(cfg.url.replace(/\/v1\/chat\/completions\/?$/, '') + '/v1/models', 'GET', null, 5000);
      online = r.ok;
      try { modelos = (JSON.parse(r.texto).data || []).map(m => m.id); } catch {}
    } catch { online = false; }
    ultimoTeste = Date.now(); modelosVistos = modelos;
    return { online, modelos, ...cfg };
  }
  /** Procura o Garlic LLM na rede de casa (porta 8080). Devolve [{ip, porta, modelos}]. */
  async function procurar(porta = 8080, progresso = () => {}, { pararNoPrimeiro = false, caminho = '/v1/models', aceitar = null } = {}) {
    const redes = new Set();
    try { for (const ip of (await window.anaNativo?.redes?.()) || []) redes.add(ip.split('.').slice(0, 3).join('.')); } catch {}
    const m = cfg.url.match(/\/\/(\d+\.\d+\.\d+)\.(\d+)/); if (m) redes.add(m[1]);
    // Redes mais comuns dos roteadores no Brasil.
    for (const r of ['192.168.0', '192.168.1', '192.168.15', '192.168.100', '192.168.2', '192.168.3', '10.0.0']) redes.add(r);
    // Ordem: primeiro o IP salvo e os vizinhos dele (o roteador costuma repetir), depois o resto.
    const alvos = new Set();
    if (m) { const base = +m[2]; alvos.add(`${m[1]}.${base}`); for (let d = 1; d <= 30; d++) for (const x of [base - d, base + d]) if (x >= 1 && x <= 254) alvos.add(`${m[1]}.${x}`); }
    for (const r of redes) for (let i = 1; i <= 254; i++) alvos.add(`${r}.${i}`);
    const lista = [...alvos], achados = []; let feitos = 0;
    async function testar(ip) {
      try {
        if (pararNoPrimeiro && achados.length) return;
        const r = await http(`http://${ip}:${porta}${caminho}`, 'GET', null, 1200);
        if (r.ok) {
          const d = JSON.parse(r.texto);
          if (aceitar) { if (aceitar(d)) achados.push({ ip, porta, dados: d }); }
          else if (Array.isArray(d.data)) achados.push({ ip, porta, modelos: d.data.map(x => x.id) });
        }
      } catch {}
      progresso(++feitos, lista.length, achados.length);
    }
    const fila = lista;
    await Promise.all(Array.from({ length: 48 }, async () => { while (fila.length && !(pararNoPrimeiro && achados.length)) await testar(fila.shift()); }));
    return achados;
  }
  return { http, carregar, salvar, chamar, status, procurar, config: () => ({ ...cfg }), estaOnline: () => online === true, PADRAO };
})();
