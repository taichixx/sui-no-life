/* =====================================================================
   Banco de dados local (IndexedDB) com criptografia AES-GCM.
   Os campos de texto pessoal (content, o resumo e a chave de recuperação) ficam
   criptografados com a chave de dados, que só é aberta com a senha do usuário
   (ou com a chave de recuperação). Ver seguranca.js.
   ===================================================================== */
'use strict';
const DB = (() => {
  const VERSAO = 2;
  let NOME = 'ana';            // cada perfil tem o seu banco ('ana' = o primeiro; 'ana_p_xxxx' = os outros)
  const TABELAS = ['messages', 'memories', 'diary', 'dreams', 'activity_log', 'events', 'agenda'];
  const SEGREDO = new Set(['content']);          // campos criptografados
  let conn = null, chave = null;

  function abrir() {
    return new Promise((ok, erro) => {
      const r = indexedDB.open(NOME, VERSAO);
      r.onupgradeneeded = () => {
        const d = r.result;
        for (const t of TABELAS) if (!d.objectStoreNames.contains(t)) d.createObjectStore(t, { keyPath: 'id', autoIncrement: true });
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');           // configurações e estado
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
  }
  const req = r => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
  const loja = (t, modo = 'readonly') => conn.transaction(t, modo).objectStore(t);

  /* ---------- criptografia ---------- */
  /** Chave da versão 1.x (guardada sem senha). Só existe para migrar os dados antigos. */
  async function chaveAntiga() { return (await req(loja('kv').get('_chave'))) || null; }
  const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
  const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function cifrar(txt) {
    if (!chave) return txt;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(String(txt ?? '')));
    return { iv: b64(iv), c: b64(c) };
  }
  async function decifrar(v, k = chave) {
    if (v == null || typeof v === 'string') return v ?? '';
    if (!k) return '[criptografado]';
    try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(v.iv) }, k, deB64(v.c))); }
    catch { return '[Não foi possível abrir este registro]'; }
  }
  async function selar(obj) { const o = { ...obj }; for (const f of SEGREDO) if (f in o) o[f] = await cifrar(o[f]); return o; }
  async function abrirReg(obj) { if (!obj) return obj; const o = { ...obj }; for (const f of SEGREDO) if (f in o) o[f] = await decifrar(o[f]); return o; }

  /* ---------- API ---------- */
  async function iniciar(nomeBanco) {
    if (nomeBanco && !conn) NOME = nomeBanco;
    if (!conn) {
      conn = await abrir();
      try { await navigator.storage?.persist?.(); } catch {}   // pede para o sistema não apagar os dados
    }
  }
  async function add(t, obj) { if (t === 'messages' && obj?.role === 'user') marcarAlterado(); return req(loja(t, 'readwrite').add(await selar(obj))); }
  async function put(t, obj) { return req(loja(t, 'readwrite').put(await selar(obj))); }
  async function get(t, id) { return abrirReg(await req(loja(t).get(id))); }
  async function del(t, id) { return req(loja(t, 'readwrite').delete(id)); }
  async function limpar(t) { return req(loja(t, 'readwrite').clear()); }
  async function todos(t, { cru = false } = {}) {
    const linhas = await req(loja(t).getAll());
    return cru ? linhas : Promise.all(linhas.map(abrirReg));
  }
  /** Últimos n registros (ordem crescente de id). */
  async function ultimos(t, n) {
    const out = [];
    await new Promise((ok, erro) => {
      const c = loja(t).openCursor(null, 'prev');
      c.onsuccess = () => { const cur = c.result; if (cur && out.length < n) { out.push(cur.value); cur.continue(); } else ok(); };
      c.onerror = () => erro(c.error);
    });
    return Promise.all(out.reverse().map(abrirReg));
  }
  async function contar(t) { return req(loja(t).count()); }

  /* kv: configurações e estado (o resumo é criptografado) */
  const KV_SECRETO = new Set(['summary', 'access_key', 'backup_antes_sync', 'sync_chave_par']);
  async function kv(k, padrao = null) { const v = await req(loja('kv').get(k)); return v === undefined ? padrao : (KV_SECRETO.has(k) ? decifrar(v) : v); }
  async function setKv(k, v) { return req(loja('kv', 'readwrite').put(KV_SECRETO.has(k) ? await cifrar(v) : v, k)); }
  async function chavesKv() { return req(loja('kv').getAllKeys()); }
  /* "Última mudança feita por você" (para a sincronização saber qual aparelho está mais novo).
     Só conta o que VOCÊ faz (mensagens, loja, agenda, ações na casa), não o que a Ana faz sozinha. */
  let alteradoMem = null;
  function marcarAlterado() { alteradoMem = Date.now(); if (conn) req(loja('kv', 'readwrite').put(alteradoMem, '_alterado')).catch(() => {}); }
  async function alterado() {
    if (alteradoMem == null) {
      alteradoMem = (await req(loja('kv').get('_alterado'))) || 0;
      if (!alteradoMem) {   // dados de antes desta versão: vale a hora da sua última mensagem
        const msgs = await req(loja('messages').getAll()), ult = msgs.filter(m => m.role === 'user').pop();
        if (ult?.created) { alteradoMem = Math.round(ult.created * 1000); await req(loja('kv', 'readwrite').put(alteradoMem, '_alterado')); }
      }
    }
    return alteradoMem;
  }
  async function setAlterado(v) { alteradoMem = v || 0; await req(loja('kv', 'readwrite').put(alteradoMem, '_alterado')); }
  async function delKv(k) { return req(loja('kv', 'readwrite').delete(k)); }

  /* ---------- backup ---------- */
  async function exportar() {
    const dados = { formato: 'ana-app', versao: 1, exportado: new Date().toISOString() };
    for (const t of TABELAS) dados[t] = await todos(t);
    const kvs = {};
    const chaves = await req(loja('kv').getAllKeys());
    for (const k of chaves) if (!NAO_EXPORTA.has(k)) kvs[k] = await kv(k);   // senha e chaves não vão no backup
    dados.kv = kvs;
    return dados;
  }
  /** Importa um backup deste app OU o backup_ana.json do servidor antigo (Termux). */
  async function importar(dados) {
    if (!dados || typeof dados !== 'object') throw new Error('Arquivo inválido');
    const antigo = !dados.formato && Array.isArray(dados.messages) && Array.isArray(dados.settings);
    const kvs = {};
    if (antigo) {
      // settings [{key,value}] e state [{...}] do servidor Python
      for (const s of dados.settings) {
        if (['dup_repaired', 'legacy_migrated'].includes(s.key)) continue;
        kvs[s.key] = ['world_start', 'last_chat_min', 'shy_until_min', 'last_hostile_min', 'summary_upto'].includes(s.key) ? Number(s.value) : s.value;
      }
      const st = (dados.state || [])[0];
      if (st) { delete st.id; delete st.updated; kvs.state = st; }
    } else Object.assign(kvs, dados.kv || {});
    for (const k of NAO_EXPORTA) delete kvs[k];
    for (const t of TABELAS) await limpar(t);
    // Os ids mudam na importação: o ponto até onde o resumo já cobre é convertido para o novo id.
    const ateAntigo = Number(kvs.summary_upto || 0); let ateNovo = 0;
    for (const t of TABELAS) {
      const linhas = [...(dados[t] || [])].sort((a, b) => (a.id || 0) - (b.id || 0));
      for (const linha of linhas) {
        const o = { ...linha }; delete o.id;
        if (['messages', 'memories', 'diary', 'dreams'].includes(t)) o.content = o.content ?? '';
        const novo = await add(t, o);
        if (t === 'messages' && linha.id <= ateAntigo) ateNovo = novo;
      }
    }
    kvs.summary_upto = ateNovo;
    if (antigo) await delKv('relogio');   // o relógio é refeito a partir do world_start antigo
    for (const [k, v] of Object.entries(kvs)) await setKv(k, v);
  }
  const NAO_EXPORTA = new Set(['_chave', 'access_key', 'auth', 'tentativas', 'backup_antes_sync', 'sync_chave_par', 'sync_par', 'dispositivo_id', 'notif_agendadas', '_alterado']);
  /** Passa a usar a chave de dados aberta pela senha. */
  function usarChave(k) { chave = k; }
  /** Re-criptografa tudo da chave antiga para a chave atual (migração da versão 1.x). */
  async function recifrar(velha) {
    for (const t of TABELAS) {
      for (const linha of await req(loja(t).getAll())) {
        let mudou = false; const o = { ...linha };
        for (const f of SEGREDO) if (o[f] && typeof o[f] === 'object' && o[f].iv) { o[f] = await cifrar(await decifrar(o[f], velha)); mudou = true; }
        if (mudou) await req(loja(t, 'readwrite').put(o));
      }
    }
    for (const k of KV_SECRETO) {
      const v = await req(loja('kv').get(k));
      if (v && typeof v === 'object' && v.iv) await req(loja('kv', 'readwrite').put(await cifrar(await decifrar(v, velha)), k));
    }
    await delKv('_chave');
  }
  /** Apaga TODOS os dados (usado só em "esqueci a senha e a chave"). */
  async function apagarTudo() {
    conn.close(); conn = null; chave = null;
    await new Promise((ok, erro) => { const r = indexedDB.deleteDatabase(NOME); r.onsuccess = ok; r.onerror = () => erro(r.error); r.onblocked = ok; });
  }
  /** Recomeçar: apaga só as partes escolhidas. Conta, senha e configurações ficam. */
  async function recomecar({ conversas, memorias, diario, relacao }) {
    if (conversas) { await limpar('messages'); for (const k of ['summary', 'summary_upto', 'last_chat_min', 'pendente']) await delKv(k); }
    if (memorias) await limpar('memories');
    if (diario) { await limpar('diary'); await limpar('dreams'); await limpar('events'); }
    if (relacao) { await limpar('activity_log'); await limpar('agenda'); for (const k of ['state', 'relogio', 'world_start', 'shy_until_min', 'last_hostile_min', 'casa_first', 'loja', 'namorando', 'vida', 'notas', 'iniciativa', 'bilhete', 'pendente', 'celular_novo', 'conheceu_di', 'perguntou_aniv']) await delKv(k); }
  }
  return { nomeBanco: () => NOME, NAO_EXPORTA, chavesKv, marcarAlterado, alterado, setAlterado, iniciar, delKv, usarChave, recomecar, chaveAntiga, recifrar, apagarTudo, add, put, get, del, todos, ultimos, contar, kv, setKv, exportar, importar, limpar, temCripto: () => !!chave, cifrarTexto: cifrar, decifrarTexto: decifrar };
})();
