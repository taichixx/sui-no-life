/* =====================================================================
   Sincronizar pela rede de casa (PC ⇄ celular), sem fazer nada.
   - O PC fica "ouvindo" na porta 8765 (só na rede de casa).
   - O celular procura o PC sozinho e manda/traz a Ana:
       quem mudou por último ganha; se os dois mudaram, você escolhe.
   - Tudo vai criptografado com uma chave tirada do seu usuário + senha:
     outro aparelho sem a sua senha não consegue nem ler nem mandar nada.
   - Antes de substituir, guarda uma cópia do que tinha (para desfazer).
   ===================================================================== */
'use strict';
const SYNC = (() => {
  const PORTA = 8765, V = 1;
  // Coisas de cada aparelho: não vão nem vêm na sincronização.
  const LOCAIS = new Set(['config', 'ia_url', 'ia_modelo', 'ia_confiaveis', 'ia_modo', 'ialocal_modelo', 'dispositivo_id', 'sync_par', 'sync_chave_par', 'notif_agendadas', 'backup_antes_sync', 'layout', '_alterado']);
  let avisouConflito = false, chave = null, ocupado = false, ultimoAuto = 0, estado = { txt: '', conflito: null };
  const enc = new TextEncoder(), dec = new TextDecoder();
  const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
  const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const ehPC = () => !!window.anaNativo?.syncLigar && !window.__testeComoCelular;

  /* ---------- chave e criptografia ---------- */
  async function derivar(usuario, senha) {
    const sal = await crypto.subtle.digest('SHA-256', enc.encode('ana-sync-v1|' + String(usuario).trim().toLowerCase()));
    const base = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 200000 }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  /** Chamado ao entrar (a senha só fica na memória como chave, nunca guardada). */
  async function definirSenha(usuario, senha) { try { chave = await derivar(usuario, senha); } catch (e) { console.warn(e); } }
  async function comprimir(bytes) {
    if (!window.CompressionStream) return { z: 0, b: bytes };
    return { z: 1, b: new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()) };
  }
  async function descomprimir(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
  async function selar(k, obj) {
    const { z, b } = await comprimir(enc.encode(JSON.stringify(obj))), iv = crypto.getRandomValues(new Uint8Array(12));
    return { v: V, z, iv: b64(iv), c: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, b)) };
  }
  async function abrir(k, env) {
    let b = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(env.iv) }, k, deB64(env.c)));
    if (env.z) b = await descomprimir(b);
    return JSON.parse(dec.decode(b));
  }
  async function meuId() {
    let id = await DB.kv('dispositivo_id');
    if (!id) { id = b64(crypto.getRandomValues(new Uint8Array(9))); await DB.setKv('dispositivo_id', id); }
    return id;
  }
  /** Chave da senha do OUTRO aparelho (se for diferente da sua). Guardada criptografada. */
  async function chavePar() {
    const raw = await DB.kv('sync_chave_par'); if (!raw) return null;
    try { return await crypto.subtle.importKey('raw', deB64(raw), 'AES-GCM', true, ['encrypt', 'decrypt']); } catch { return null; }
  }
  async function definirSenhaDoPar(usuario, senha) {
    const k = await derivar(usuario, senha); await DB.setKv('sync_chave_par', b64(await crypto.subtle.exportKey('raw', k)));
  }

  /* ---------- aplicar dados recebidos ---------- */
  async function aplicar(dados, alterado) {
    // Cópia de segurança do que estava aqui (criptografada), para poder desfazer.
    await DB.setKv('backup_antes_sync', JSON.stringify({ quando: Date.now(), dados: await DB.exportar() }));
    const kv = { ...(dados.kv || {}) }; for (const k of LOCAIS) delete kv[k];
    for (const k of await DB.chavesKv()) if (!LOCAIS.has(k) && !DB.NAO_EXPORTA.has(k)) await DB.delKv(k);
    await DB.importar({ ...dados, kv });
    await DB.setAlterado(alterado);
  }
  async function desfazer() {
    const b = await DB.kv('backup_antes_sync'); if (!b) throw new Error('Não há cópia anterior.');
    const { dados } = JSON.parse(b); await aplicar(dados, Date.now()); await recarregar();
  }

  async function recarregar() { if (window.recarregarDados) await window.recarregarDados(); else location.reload(); }

  /* Segurança do lado que responde: bloqueia depois de 10 senhas erradas em 10 min (por 15 min)
     e recusa pedidos repetidos (alguém gravando e reenviando o que passou na rede). */
  let erros = [], bloqueadoAte = 0; const vistos = new Map();
  function errouSenha() { const t = Date.now(); erros = erros.filter(x => t - x < 600000); erros.push(t); if (erros.length >= 10) { bloqueadoAte = t + 900000; erros = []; } }
  function jaVisto(n) {
    const t = Date.now(); for (const [k, v] of vistos) if (t - v > 1200000) vistos.delete(k);
    if (!n || vistos.has(n)) return true; vistos.set(n, t); return false;
  }

  /* ---------- lado do PC: responde aos pedidos ---------- */
  async function atender({ metodo, caminho, corpo }) {
    if (caminho === '/ana-sync/oi') return { status: 200, corpo: { app: 'ana-sync', v: V, id: await meuId(), nome: ehPC() ? 'PC' : 'celular' } };
    if (caminho !== '/ana-sync' || metodo !== 'POST') return { status: 404, corpo: { erro: 'não existe' } };
    if (!chave || !document.getElementById('bloqueio').classList.contains('oculto')) return { status: 503, corpo: { erro: 'trancado' } };
    if (Date.now() < bloqueadoAte) return { status: 429, corpo: { erro: 'bloqueado' } };
    let p; try { p = await abrir(chave, corpo); } catch { errouSenha(); return { status: 403, corpo: { erro: 'senha' } }; }
    if (!p || Math.abs(Date.now() - p.t) > 15 * 60000) return { status: 403, corpo: { erro: 'relogio' } };
    if (jaVisto(p.n)) return { status: 403, corpo: { erro: 'repetido' } };
    const ok = async obj => ({ status: 200, corpo: await selar(chave, obj) });
    if (p.op === 'estado') return ok({ alterado: await DB.alterado(), id: await meuId(), msgs: await DB.contar('messages') });
    if (p.op === 'baixar') return ok({ dados: await DB.exportar(), alterado: await DB.alterado() });
    if (p.op === 'enviar') {
      if (MEMORIA.ocupada() || MEMORIA.emConversa()) return ok({ erro: 'ocupado' });   // você está conversando no PC
      await aplicar(p.dados, p.alterado);
      setTimeout(async () => { await recarregar(); TELAS.toast('📡 A Ana chegou do celular ✓'); }, 300);
      return ok({ ok: true });
    }
    return { status: 400, corpo: { erro: 'pedido desconhecido' } };
  }
  async function ligarServidor() {
    if (!ehPC()) return null;
    window.anaNativo.aoPedidoSync(atender);
    const r = await window.anaNativo.syncLigar(CONFIG.get('sync') !== false);
    estado.txt = r?.ok ? `Ligada. O celular encontra este PC sozinho (${(r.ips || []).join(', ')}).` : (CONFIG.get('sync') === false ? 'Desligada.' : 'Não consegui abrir a porta ' + PORTA + ': ' + (r?.erro || '?'));
    return r;
  }

  /* ---------- lado do celular: acha o PC e sincroniza ---------- */
  async function achar() {
    const meu = await meuId(), par = (await DB.kv('sync_par')) || {};
    const ok = d => d && d.app === 'ana-sync' && d.id !== meu;
    if (par.ip) { try { const r = await IA.http(`http://${par.ip}:${PORTA}/ana-sync/oi`, 'GET', null, 2000); const d = JSON.parse(r.texto); if (ok(d)) return { ip: par.ip, id: d.id }; } catch {} }
    const achados = await IA.procurar([PORTA], () => {}, { pararNoPrimeiro: true, caminho: '/ana-sync/oi', aceitar: ok });
    return achados[0] ? { ip: achados[0].ip, id: achados[0].dados.id } : null;
  }
  async function pedir(ip, k, obj, ms = 120000) {
    const n = b64(crypto.getRandomValues(new Uint8Array(12)));
    const r = await IA.http(`http://${ip}:${PORTA}/ana-sync`, 'POST', await selar(k, { ...obj, t: Date.now(), n }), ms);
    let d; try { d = JSON.parse(r.texto); } catch { throw new Error('resposta estranha do PC'); }
    if (r.status === 403) { const e = new Error(d.erro === 'relogio' ? 'O relógio do PC e do celular estão diferentes.' : d.erro === 'repetido' ? 'Pedido recusado pelo PC. Tente de novo.' : 'senha'); e.senha = d.erro === 'senha'; throw e; }
    if (r.status === 503) throw new Error('A Ana do PC está trancada (entre com a senha no PC).');
    if (r.status === 429) throw new Error('O PC bloqueou a sincronização por 15 minutos depois de várias senhas erradas.');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return abrir(k, d);
  }
  /**
   * Sincroniza com o PC. modo: 'auto' (silencioso), 'manual', 'trazer' ou 'levar' (resolve conflito).
   * Devolve {txt, conflito?, precisaSenha?}.
   */
  async function sincronizar(modo = 'manual') {
    if (ehPC() || ocupado || !chave) return { txt: estado.txt };
    const automatico = modo === 'auto' || modo === 'auto-trazer';
    if (automatico && (CONFIG.get('sync') === false || MEMORIA.ocupada())) return { txt: estado.txt };
    ocupado = true;
    try {
      const pc = await achar();
      if (!pc) return fim('PC não encontrado na rede (ele precisa estar ligado, com a Ana aberta, no mesmo Wi-Fi).');
      let k = chave, est;
      try { est = await pedir(pc.ip, k, { op: 'estado' }, 15000); }
      catch (e) {
        if (!e.senha) throw e;
        k = await chavePar(); if (!k) return fim('A senha da Ana no PC é diferente da daqui.', { precisaSenha: true });
        try { est = await pedir(pc.ip, k, { op: 'estado' }, 15000); } catch (e2) { if (e2.senha) return fim('A senha salva do PC não funcionou mais.', { precisaSenha: true }); throw e2; }
      }
      const meu = await DB.alterado(), dele = est.alterado || 0;
      const par = (await DB.kv('sync_par')) || {}, mesmo = par.id === est.id;
      const mudouEu = mesmo ? meu > (par.meu || 0) : meu > 0, mudouEle = mesmo ? dele > (par.dele || 0) : dele > 0;
      let acao = null;
      if (modo === 'trazer') acao = 'trazer'; else if (modo === 'levar') acao = 'levar';
      else if (mudouEle && !mudouEu) acao = 'trazer';
      else if (mudouEu && !mudouEle) acao = 'levar';
      else if (mudouEu && mudouEle) {
        const c = { meu, dele, msgsPC: est.msgs, msgsAqui: await DB.contar('messages') };
        await DB.setKv('sync_par', { ...par, ip: pc.ip, id: est.id });
        if (automatico && !avisouConflito) avisouConflito = true, TELAS.toast('📡 O PC e este aparelho têm conversas diferentes: escolha qual Ana fica em ⚙ Configurações.');
        return fim('Os dois aparelhos têm coisas novas. Escolha qual Ana fica.', { conflito: c });
      }
      if (acao === 'levar' && modo === 'auto-trazer') return fim('Há novidades daqui: vão para o PC quando você sair do app.');
      if (automatico && acao === 'trazer' && document.hidden) return fim(estado.txt);
      if (!acao) { await DB.setKv('sync_par', { ...par, ip: pc.ip, id: est.id, meu, dele }); return fim('✓ Tudo igual no PC e aqui.'); }
      if (acao === 'trazer') {
        const r = await pedir(pc.ip, k, { op: 'baixar' });
        await aplicar(r.dados, r.alterado);
        await DB.setKv('sync_par', { ip: pc.ip, id: est.id, meu: r.alterado, dele: r.alterado });
        await recarregar(); TELAS.toast('📡 A Ana do PC chegou ✓');
        return fim(`✓ A Ana do PC chegou aqui (${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}).`);
      }
      const r = await pedir(pc.ip, k, { op: 'enviar', dados: await DB.exportar(), alterado: meu || Date.now() }, 300000);
      if (r.erro === 'ocupado') return fim('Você está conversando com a Ana no PC agora; não troquei nada lá.');
      await DB.setKv('sync_par', { ip: pc.ip, id: est.id, meu: meu || Date.now(), dele: meu || Date.now() });
      if (!automatico) TELAS.toast('📡 A Ana daqui foi para o PC ✓');
      return fim(`✓ Enviada para o PC (${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}).`);
    } catch (e) {
      return fim('Não deu para sincronizar: ' + (e.message || e));
    } finally { ocupado = false; }
  }
  function fim(txt, extra = {}) { estado = { txt, conflito: extra.conflito || null, precisaSenha: !!extra.precisaSenha }; TELAS.atualizarSync?.(); return estadoAtual(); }
  const estadoAtual = () => ({ ...estado });
  /** Automático no celular: ao abrir, ao voltar, ao sair e a cada 3 minutos. */
  function auto(levar) {
    if (ehPC() || (!levar && Date.now() - ultimoAuto < 45000)) return; ultimoAuto = Date.now();
    sincronizar(levar ? 'auto' : 'auto-trazer').catch(() => {});
  }
  function iniciar() {
    if (ehPC()) { ligarServidor(); return; }
    setTimeout(() => auto(true), 4000);                         // ao abrir: traz ou leva
    setInterval(() => { if (appAcordado()) auto(false); }, 3 * 60000);   // de tempos em tempos: só traz (nunca dormindo)
    document.addEventListener('visibilitychange', () => auto(document.hidden));   // ao sair: leva
  }

  return { iniciar, definirSenha, definirSenhaDoPar, sincronizar, ligarServidor, desfazer, estado: estadoAtual, ehPC, PORTA, temChave: () => !!chave };
})();
