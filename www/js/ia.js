/* =====================================================================
   Conexão com a IA local: qualquer programa com a API da OpenAI na rede de casa
   ou no próprio aparelho (Garlic LLM no PS4, LM Studio, Ollama, KoboldCpp, llama.cpp).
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
    const h = hostPorta(cfg.url); if (h) { const l = (await DB.kv('ia_confiaveis', [])) || []; if (!l.includes(h)) await DB.setKv('ia_confiaveis', [...l, h].slice(-20)); }
    online = null; ultimoTeste = 0;
    return { ...cfg };
  }

  const hostPorta = url => { const m = String(url).match(/^https?:\/\/([^/:]+)(?::(\d+))?/i); return m ? `${m[1]}:${m[2] || 80}` : null; };
  /** Segurança: só conecta sozinho em IA do próprio aparelho ou num endereço que você já aprovou.
      (Numa rede compartilhada, outro aparelho poderia fingir ser uma IA para ler as conversas.) */
  async function confiavel(ip, porta) {
    if (ip === '127.0.0.1' || ip === 'localhost') return true;
    const l = (await DB.kv('ia_confiaveis', [])) || [], salvo = await DB.kv('ia_url');
    return l.includes(`${ip}:${porta}`) || (salvo && hostPorta(salvo) === `${ip}:${porta}`);
  }
  /** HTTP: no PC passa pelo Electron (sem CORS); no celular (Capacitor) o fetch já é nativo. */
  async function http(url, method = 'GET', body = null, timeoutMs = 180000, extras = {}) {
    if (window.anaNativo?.http) {
      const r = await window.anaNativo.http({ url, method, body, timeoutMs, auth: extras.Authorization });
      if (r.erro) throw new Error(r.erro);
      return r;
    }
    // Celular (Capacitor): conexão nativa do Android, com limite de tempo de verdade.
    const nativo = window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.CapacitorHttp;
    if (nativo) {
      const conectar = Math.min(timeoutMs, 4000);
      const pedido = nativo.request({ url, method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...extras }, data: body || undefined,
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
      const r = await fetch(url, { method, signal: ctl.signal, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...extras }, body: body ? JSON.stringify(body) : undefined });
      return { ok: r.ok, status: r.status, texto: await r.text() };
    } catch (e) { throw new Error(e.name === 'AbortError' ? 'tempo esgotado' : (e.message || String(e))); }
    finally { clearTimeout(t); }
  }

  // Corta as palavras muito improváveis (é delas que saem coisas sem sentido, como "chutar pão").
  const AMOSTRAGEM = { top_p: 0.9, min_p: 0.05, repeat_penalty: 1.05 };
  function limparPensamento(txt) {
    let t = String(txt || '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^[\s\S]*?<\/think>/i, '');
    // Modelos pequenos às vezes repetem um pedaço das instruções internas: corta daí em diante.
    const i = t.search(/\[(SITUAÇÃO AGORA|FIM DA SITUAÇÃO)|Mensagem dele:/i); if (i >= 0) t = t.slice(0, i);
    return t.trim();
  }

  /** Texto parcial sem o "pensamento" do modelo (inclusive um <think> ainda aberto). */
  function parcialLimpo(t) {
    t = String(t || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
    if (/<\/think>/i.test(t)) t = t.replace(/^[\s\S]*?<\/think>/i, '');
    const i = t.search(/<think>/i); if (i >= 0) t = t.slice(0, i);
    const k = t.search(/\[(SITUAÇÃO AGORA|FIM DA SITUAÇÃO)|Mensagem dele:/i); if (k >= 0) t = t.slice(0, k);
    return t.trimStart();
  }
  /** Resposta em pedaços (SSE): vai chamando aoParcial(textoAtéAgora). Devolve o texto completo. */
  async function chamarAosPedacos(corpo, timeoutMs, aoParcial, a = alvoCasa()) {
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
      r = await window.anaNativo.stream({ url: a.url, body: corpo, timeoutMs, auth: cabecalhos(a).Authorization }, ler);
      if (r.erro) throw new Error(r.erro);
    } else {
      // Celular: fetch normal do WebView, lendo aos pedaços.
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
      try {
        const resp = await fetch(a.url, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', ...cabecalhos(a) }, body: JSON.stringify(corpo) });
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

  /* ---------- qual IA usar: a de casa (PS4/PC) ou a do celular ---------- */
  const alvoCasa = () => ({ url: cfg.url, modelo: cfg.modelo, local: false });
  const cabecalhos = a => (a.chave ? { Authorization: 'Bearer ' + a.chave } : {});
  let ultimoAlvo = 'casa';
  /** modo: 'auto' (casa quando estiver por perto, senão celular), 'celular' ou 'casa'. */
  async function alvo() {
    const modo = (await DB.kv('ia_modo')) || 'auto';
    if (modo === 'casa' || typeof IALOCAL === 'undefined' || !(await IALOCAL.pronta())) return alvoCasa();
    if (modo === 'celular') return IALOCAL.alvo();
    if (online === true && Date.now() - ultimoTeste < 30000) return alvoCasa();
    try { const r = await http(cfg.url.replace(/\/v1\/chat\/completions\/?$/, '') + '/v1/models', 'GET', null, 2500); if (r.ok) { online = true; ultimoTeste = Date.now(); return alvoCasa(); } } catch {}
    return IALOCAL.alvo();
  }
  const erroConexao = (a, e) => a.local
    ? `A IA do celular não respondeu. Ela é experimental: tente de novo, ou feche outros apps para liberar memória. Detalhe: ${e.message}`
    : `Não consegui falar com a IA (${a.url}). Confira se o programa de IA (Garlic no PS4, LM Studio, Ollama…) está aberto e na mesma rede, e se o endereço está certo em ⚙ Configurações. Detalhe: ${e.message}`;

  /** Devolve {ok:true, texto} ou {ok:false, erro}. Com aoParcial, a resposta chega aos pedaços. */
  async function chamar(mensagens, { maxTokens = 500, temperatura = 0.8, timeoutMs = 180000, aoParcial = null } = {}) {
    const a = await alvo(); ultimoAlvo = a.local ? 'celular' : 'casa';
    if (a.local) {
      timeoutMs = Math.max(timeoutMs, 600000);   // celular: a primeira resposta pode demorar
      // Modelos pequenos esquecem regras do começo: um lembrete curto no fim (não atrapalha o reaproveitamento).
      const u = mensagens.length - 1;
      if (mensagens[u]?.role === 'user' && String(mensagens[u].content).includes('[FIM DA SITUAÇÃO]'))
        mensagens = [...mensagens.slice(0, u), { ...mensagens[u], content: String(mensagens[u].content).replace('[FIM DA SITUAÇÃO]',
          'LEMBRETE: você é a Ana; ações SEMPRE em terceira pessoa entre asteriscos (ex.: *Ana sorri.*), nunca "eu sorrio"; um parágrafo curto; nunca repita este bloco.\n[FIM DA SITUAÇÃO]') }];
    }
    // o nome que você escolheu (só no que o app escreve; o que VOCÊ escreveu vai do jeito que está)
    mensagens = mensagens.map(({ _dele, ...m }) => {
      if (_dele) return m;                                                       // mensagem antiga dele
      const t = String(m.content), k = t.indexOf('[FIM DA SITUAÇÃO]');           // a última: o bloco é do sistema, o resto é dele
      return { ...m, content: m.role === 'user' && k >= 0 ? NOME.aplicar(t.slice(0, k)) + t.slice(k) : NOME.aplicar(t) };
    });
    if (a.local) {
      try { await IALOCAL.ligar(); }
      catch (e) { return { ok: false, erro: `Não consegui ligar a IA do celular. ${e.message}` }; }
    }
    const corpo = { model: a.modelo, messages: mensagens, temperature: temperatura, max_tokens: maxTokens, ...AMOSTRAGEM,
      // No celular o motor tem dois espaços: 0 para a conversa e 1 para as tarefas de fundo (memória, diário),
      // assim uma não apaga o que a outra já deixou pronto, e cada resposta sai mais rápido.
      ...(a.local ? { chat_template_kwargs: { enable_thinking: false }, cache_prompt: true, id_slot: aoParcial ? 0 : 1 } : {}) };
    const marcar = ok => { if (!a.local) { online = ok; ultimoTeste = Date.now(); } };
    for (let tentativa = 0; ; tentativa++) try {
      let texto;
      if (aoParcial) texto = limparPensamento(await chamarAosPedacos({ ...corpo, stream: true }, timeoutMs, aoParcial, a));
      else {
        const r = await http(a.url, 'POST', corpo, timeoutMs, cabecalhos(a));
        if (!r.ok) throw new Error('HTTP ' + r.status);
        texto = limparPensamento(JSON.parse(r.texto)?.choices?.[0]?.message?.content);
      }
      marcar(true);
      if (!texto) return { ok: false, erro: 'A IA respondeu vazio. Tente de novo.' };
      return { ok: true, texto };
    } catch (e) {
      // O Android pode ter fechado o motor (falta de memória): religa e tenta mais uma vez.
      if (a.local && tentativa === 0 && !/HTTP 4/.test(e.message)) {
        try { if (await IALOCAL.reiniciar() === 'religado') continue; } catch {}
      }
      marcar(false);
      return { ok: false, erro: erroConexao(a, e) };
    }
  }

  /** Testa a conexão (GET /v1/models). Resultado guardado por 30 s. */
  async function status(forcar = false) {
    if (!forcar && online !== null && Date.now() - ultimoTeste < 30000 && online) return { online, onde: 'casa', modelos: modelosVistos, ...cfg };
    let modelos = [];
    try {
      const r = await http(cfg.url.replace(/\/v1\/chat\/completions\/?$/, '') + '/v1/models', 'GET', null, 5000);
      online = r.ok;
      try { modelos = (JSON.parse(r.texto).data || []).map(m => m.id); } catch {}
    } catch { online = false; }
    ultimoTeste = Date.now(); modelosVistos = modelos;
    const modo = (await DB.kv('ia_modo')) || 'auto';
    if (typeof IALOCAL !== 'undefined' && modo !== 'casa' && (modo === 'celular' || !online) && await IALOCAL.pronta())
      return { online: true, onde: 'celular', modelos, ...cfg, casaOnline: online };
    return { online, onde: 'casa', modelos, ...cfg };
  }
  /* Programas de IA que a Ana reconhece (todos com a API da OpenAI). Porta padrão de cada um. */
  const SERVIDORES = [
    { porta: 8080, nome: 'Garlic LLM (PS4) / llama.cpp' },
    { porta: 1234, nome: 'LM Studio' },
    { porta: 11434, nome: 'Ollama' },
    { porta: 5001, nome: 'KoboldCpp' },
  ];
  const PORTAS_IA = SERVIDORES.map(x => x.porta);
  /** Nome amigável do programa encontrado. */
  function nomeServidor(porta, dados) {
    const dono = String(dados?.data?.[0]?.owned_by || '').toLowerCase();
    if (dono.includes('garlic')) return 'Garlic LLM (PS4)';
    if (dono.includes('koboldcpp')) return 'KoboldCpp';
    if (dono.includes('llamacpp') || dono.includes('llama.cpp')) return 'llama.cpp';
    return SERVIDORES.find(x => x.porta === +porta)?.nome || 'Servidor de IA';
  }
  /**
   * Procura na rede de casa. `portas` pode ser um número ou uma lista.
   * Ordem: o próprio aparelho → o último endereço que funcionou e os vizinhos → cada computador da rede (todas as portas).
   * Devolve [{ip, porta, modelos, nome}] (ou {ip, porta, dados} quando `aceitar` é dado).
   */
  async function procurar(portas = PORTAS_IA, progresso = () => {}, { pararNoPrimeiro = false, caminho = '/v1/models', aceitar = null, redesQuais = 'todas' } = {}) {
    portas = [].concat(portas);
    const proprias = new Set(), redes = new Set();
    try { for (const ip of (await window.anaNativo?.redes?.()) || []) proprias.add(ip.split('.').slice(0, 3).join('.')); } catch {}
    const m = cfg.url.match(/\/\/(\d+\.\d+\.\d+)\.(\d+)(?::(\d+))?/); if (m) proprias.add(m[1]);
    // 'proprias' = a rede deste aparelho e a do último endereço; 'comuns' = redes mais comuns dos roteadores no Brasil.
    if (redesQuais !== 'comuns') for (const r of proprias) redes.add(r);
    if (redesQuais !== 'proprias') for (const r of ['192.168.0', '192.168.1', '192.168.15', '192.168.100', '192.168.2', '192.168.3', '10.0.0']) if (redesQuais === 'todas' || !proprias.has(r)) redes.add(r);
    const alvos = new Map(), por = (ip, porta) => alvos.set(`${ip}:${porta}`, { ip, porta });
    if (!aceitar && redesQuais !== 'comuns') for (const p of portas) por('127.0.0.1', p);   // IA no próprio aparelho
    if (m && redesQuais !== 'comuns') {
      const base = +m[2], pSalva = +(m[3] || 80);
      por(`${m[1]}.${base}`, portas.includes(pSalva) ? pSalva : portas[0]); for (const p of portas) por(`${m[1]}.${base}`, p);
      for (let d = 1; d <= 30; d++) for (const x of [base - d, base + d]) if (x >= 1 && x <= 254) por(`${m[1]}.${x}`, portas.includes(pSalva) ? pSalva : portas[0]);
    }
    for (const r of redes) for (let i = 1; i <= 254; i++) for (const p of portas) por(`${r}.${i}`, p);
    const lista = [...alvos.values()], achados = []; let feitos = 0;
    async function testar({ ip, porta }) {
      try {
        if (pararNoPrimeiro && achados.length) return;
        const r = await http(`http://${ip}:${porta}${caminho}`, 'GET', null, 1200);
        if (r.ok) {
          const d = JSON.parse(r.texto);
          if (aceitar) { if (aceitar(d)) achados.push({ ip, porta, dados: d }); }
          else if (Array.isArray(d.data) && d.data.length) achados.push({ ip, porta, modelos: d.data.map(x => x.id), nome: nomeServidor(porta, d) });
        }
      } catch {}
      progresso(++feitos, lista.length, achados.length);
    }
    const fila = lista;
    // (com o app em segundo plano no celular, a busca pausa e continua quando você voltar)
    await Promise.all(Array.from({ length: 48 }, async () => { while (fila.length && !(pararNoPrimeiro && achados.length)) { await esperarAcordar(); await testar(fila.shift()); } }));
    return achados;
  }
  /** Busca em duas etapas: a sua rede inteira (acha todas) e, se nada, as redes comuns (para na primeira). */
  async function procurarIA(progresso = () => {}) {
    const a = await procurar(PORTAS_IA, (f, t, n) => progresso(f / t * 0.6, n), { redesQuais: 'proprias' });
    if (a.length) return a;
    return procurar(PORTAS_IA, (f, t, n) => progresso(0.6 + f / t * 0.4, n), { redesQuais: 'comuns', pararNoPrimeiro: true });
  }
  return { onde: () => ultimoAlvo, procurarIA, confiavel, SERVIDORES, nomeServidor, http, carregar, salvar, chamar, status, procurar, config: () => ({ ...cfg }), estaOnline: () => online === true, PADRAO };
})();
