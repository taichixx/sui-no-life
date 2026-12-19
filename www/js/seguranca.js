/* =====================================================================
   Segurança: usuário + senha, e chave de recuperação ("esqueci a senha").

   Como funciona:
   - Os dados da Ana são criptografados (AES-GCM 256) com uma CHAVE DE DADOS aleatória.
   - A chave de dados fica guardada embrulhada duas vezes:
       1) com uma chave derivada da SENHA  (PBKDF2-SHA256, 600 mil rodadas, sal aleatório)
       2) com uma chave derivada da CHAVE DE RECUPERAÇÃO (mesmo processo)
   - A senha nunca é guardada. Sem a senha ou a chave de recuperação, os dados não abrem.
   - Tentativas erradas bloqueiam a entrada por um tempo (vale mesmo fechando o app).
   ===================================================================== */
'use strict';
const SEG = (() => {
  const RODADAS = 600000;
  const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';     // sem 0/O, 1/I/L
  const $ = id => document.getElementById(id);
  const enc = new TextEncoder();
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a)));
  const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const normChave = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const normUsuario = s => String(s || '').trim().toLowerCase();
  let chaveDados = null;
  /* Título das telas de entrada: o nome do app até escolher o perfil; depois, o nome dela. */
  let tituloTela = 'Xodozinho';
  const cab = () => `<h1>✦ ${String(tituloTela).toUpperCase().replace(/[&<>"']/g, '')}</h1>`;

  /* ---------- criptografia ---------- */
  async function derivar(segredo, salB64, rodadas = RODADAS) {
    const base = await crypto.subtle.importKey('raw', enc.encode(segredo), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: deB64(salB64), iterations: rodadas },
      base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  }
  const novoSal = () => b64(crypto.getRandomValues(new Uint8Array(16)));
  async function embrulhar(dek, segredo) {
    const sal = novoSal(), iv = crypto.getRandomValues(new Uint8Array(12));
    const kek = await derivar(segredo, sal);
    return { sal, rodadas: RODADAS, iv: b64(iv), c: b64(await crypto.subtle.wrapKey('raw', dek, kek, { name: 'AES-GCM', iv })) };
  }
  /** Abre a chave de dados; lança erro se o segredo estiver errado. */
  async function desembrulhar(emb, segredo) {
    const kek = await derivar(segredo, emb.sal, emb.rodadas || RODADAS);
    return crypto.subtle.unwrapKey('raw', deB64(emb.c), kek, { name: 'AES-GCM', iv: deB64(emb.iv) },
      { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  }
  function gerarChave() {
    const a = crypto.getRandomValues(new Uint32Array(16));
    const s = Array.from(a, n => LETRAS[n % LETRAS.length]).join('');
    return s.match(/.{4}/g).join('-');
  }

  /* ---------- bloqueio por tentativas ---------- */
  async function bloqueado() { const t = await DB.kv('tentativas', { n: 0, ate: 0 }); return t.ate > Date.now() ? Math.ceil((t.ate - Date.now()) / 1000) : 0; }
  async function errou() {
    const t = await DB.kv('tentativas', { n: 0, ate: 0 }); t.n++;
    if (t.n >= 5) t.ate = Date.now() + (t.n >= 15 ? 15 * 60000 : t.n >= 10 ? 5 * 60000 : 60000);
    await DB.setKv('tentativas', t);
    return t.ate > Date.now() ? Math.ceil((t.ate - Date.now()) / 1000) : 0;
  }
  const acertou = () => DB.setKv('tentativas', { n: 0, ate: 0 });
  const tempoTxt = s => s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`;

  /* ---------- telas ---------- */
  const caixa = () => $('blqCaixa');
  function mostrar(html) { $('bloqueio').classList.remove('oculto'); caixa().innerHTML = html; }
  function esconder() { $('bloqueio').classList.add('oculto'); caixa().innerHTML = ''; }
  const campoSenha = (id, ph, auto) => `<div class="senha-campo"><input id="${id}" type="password" autocomplete="${auto}" placeholder="${ph}"><button type="button" class="olho" data-alvo="${id}" title="Mostrar">👁</button></div>`;
  function ligarOlhos() { caixa().querySelectorAll('.olho').forEach(b => b.onclick = () => { const i = $(b.dataset.alvo); i.type = i.type === 'password' ? 'text' : 'password'; }); }
  function forca(s) {
    let p = 0; if (s.length >= 8) p++; if (s.length >= 12) p++; if (/[a-z]/.test(s) && /[A-Z]/.test(s)) p++; if (/\d/.test(s)) p++; if (/[^\w\s]/.test(s)) p++;
    return ['muito fraca', 'fraca', 'razoável', 'boa', 'forte', 'muito forte'][p];
  }
  function validarNova(s1, s2) {
    if (s1.length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (s1 !== s2) return 'As duas senhas não são iguais.';
    return null;
  }
  const ocupado = (b, sim, txt) => { b.disabled = sim; if (txt) b.textContent = txt; };

  /** Tela que mostra a chave de recuperação e só segue quando a pessoa confirma que anotou. */
  function telaChave(chave, titulo, texto) {
    return new Promise(ok => {
      mostrar(`${cab()}<h3>${titulo}</h3><p>${texto}</p><div class="chave-grande" id="sgMostra"></div>
        <label class="cfg"><span>Anotei a chave em um lugar seguro</span><input type="checkbox" id="sgAnotei"></label>
        <button class="principal" id="sgOk" disabled>Continuar</button>`);
      $('sgMostra').textContent = chave;
      $('sgAnotei').onchange = e => { $('sgOk').disabled = !e.target.checked; };
      $('sgOk').onclick = () => ok();
    });
  }

  /** Primeira vez (ou migração da versão com chave de acesso): criar usuário e senha. */
  function telaCriar(podeVoltar) {
    return new Promise(pronto => {
      mostrar(`${cab()}<p><b>Crie seu usuário e senha.</b> Eles protegem a Ana: sem a senha, ninguém abre o app nem lê as conversas.</p>
        <form id="sgForm"><input id="sgUser" autocomplete="username" placeholder="Usuário" maxlength="40">
        ${campoSenha('sgS1', 'Senha (mín. 6 caracteres)', 'new-password')}<div class="small" id="sgForca"></div>
        ${campoSenha('sgS2', 'Repita a senha', 'new-password')}
        <button class="principal" type="submit" id="sgBtn">Criar e entrar</button></form><p class="erro" id="sgErro"></p>
        ${podeVoltar ? '<p><a href="#" id="sgVoltarPerfis">← Voltar aos perfis</a></p>' : ''}`);
      ligarOlhos(); setTimeout(() => $('sgUser').focus(), 50);
      if (podeVoltar) $('sgVoltarPerfis').onclick = e => { e.preventDefault(); location.reload(); };
      $('sgS1').oninput = e => { $('sgForca').textContent = e.target.value ? 'Força: ' + forca(e.target.value) : ''; };
      $('sgForm').onsubmit = async e => {
        e.preventDefault();
        const u = $('sgUser').value.trim(), s1 = $('sgS1').value, s2 = $('sgS2').value;
        if (!u) return void ($('sgErro').textContent = 'Escolha um nome de usuário.');
        if (usuarioEmUso(u)) return void ($('sgErro').textContent = 'Já existe um perfil com esse usuário neste aparelho. Escolha outro nome (ou volte e entre nele).');
        const erro = validarNova(s1, s2); if (erro) return void ($('sgErro').textContent = erro);
        ocupado($('sgBtn'), true, 'Protegendo…');
        try { pronto(await criarConta(u, s1)); } catch (err) { $('sgErro').textContent = 'Erro: ' + err.message; ocupado($('sgBtn'), false, 'Criar e entrar'); }
      };
    });
  }
  async function criarConta(usuario, senha) {
    const velha = await DB.chaveAntiga();
    let chaveRec = null;
    const dek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    DB.usarChave(dek);
    if (velha) { await DB.recifrar(velha); chaveRec = await DB.kv('access_key'); }       // a chave de acesso antiga vira a de recuperação
    if (!chaveRec || normChave(chaveRec).length < 8) chaveRec = gerarChave();
    SYNC.definirSenha(usuario.trim(), senha);
    const auth = { v: 2, usuario: usuario.trim(), senha: await embrulhar(dek, senha), rec: await embrulhar(dek, normChave(chaveRec)), criado: Date.now() };
    await DB.setKv('auth', auth); await DB.setKv('access_key', chaveRec); await acertou();
    await telaChave(chaveRec, '🔑 Sua chave de recuperação', 'Se um dia esquecer a senha, é com esta chave que você cria uma nova. <b>Guarde longe do aparelho</b> (papel, outro celular). Sem a senha e sem esta chave, não tem como recuperar a Ana.');
    return dek;
  }

  /** Tela de entrada. `jaDentro` = só trancou a tela (o app já estava aberto). */
  function telaEntrar(auth, jaDentro) {
    return new Promise(pronto => {
      mostrar(`${cab()}<p>${jaDentro ? '🔒 A Ana está trancada.' : 'Entre com seu usuário e senha.'}</p>
        <form id="sgForm"><input id="sgUser" autocomplete="username" placeholder="Usuário">
        ${campoSenha('sgS1', 'Senha', 'current-password')}
        <button class="principal" type="submit" id="sgBtn">Entrar</button></form><p class="erro" id="sgErro"></p>
        <p><a href="#" id="sgEsqueci">Esqueci a senha</a>${!jaDentro && lerPerfis().length > 1 ? ' · <a href="#" id="sgOutroPerfil">Outro perfil</a>' : ''}</p>`);
      if ($('sgOutroPerfil')) $('sgOutroPerfil').onclick = e => { e.preventDefault(); location.reload(); };
      ligarOlhos();
      $('sgUser').value = auth.usuario; setTimeout(() => $('sgS1').focus(), 50);
      $('sgEsqueci').onclick = e => { e.preventDefault(); telaRecuperar(auth).then(pronto); };
      $('sgForm').onsubmit = async e => {
        e.preventDefault();
        const espera = await bloqueado(); if (espera) return void ($('sgErro').textContent = `Muitas tentativas erradas. Aguarde ${tempoTxt(espera)}.`);
        ocupado($('sgBtn'), true, 'Conferindo…'); $('sgErro').textContent = '';
        let dek = null;
        try { dek = await desembrulhar(auth.senha, $('sgS1').value); } catch {}
        const userOk = normUsuario($('sgUser').value) === normUsuario(auth.usuario);
        if (dek && userOk) { await acertou(); SYNC.definirSenha(auth.usuario, $('sgS1').value); pronto(dek); return; }
        const b = await errou();
        $('sgErro').textContent = 'Usuário ou senha incorretos.' + (b ? ` Bloqueado por ${tempoTxt(b)}.` : '');
        ocupado($('sgBtn'), false, 'Entrar'); $('sgS1').select();
      };
    });
  }

  /** Esqueci a senha: chave de recuperação → senha nova. */
  function telaRecuperar(auth) {
    return new Promise(pronto => {
      mostrar(`${cab()}<h3>Esqueci a senha</h3><p class="small">Digite a <b>chave de recuperação</b> (aquela que apareceu quando você criou a senha) e escolha uma senha nova. Nada é perdido.</p>
        <form id="sgForm"><input id="sgRec" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX">
        <input id="sgUser" autocomplete="username" placeholder="Usuário (pode trocar)">
        ${campoSenha('sgS1', 'Senha nova (mín. 6 caracteres)', 'new-password')}
        ${campoSenha('sgS2', 'Repita a senha nova', 'new-password')}
        <button class="principal" type="submit" id="sgBtn">Criar senha nova</button></form><p class="erro" id="sgErro"></p>
        <p><a href="#" id="sgVoltar">← Voltar</a> · <a href="#" id="sgPerdi">Perdi a senha e a chave</a></p>`);
      ligarOlhos();
      $('sgUser').value = auth.usuario; setTimeout(() => $('sgRec').focus(), 50);
      $('sgVoltar').onclick = e => { e.preventDefault(); telaEntrar(auth).then(pronto); };
      $('sgPerdi').onclick = e => { e.preventDefault(); telaApagar(auth).then(pronto); };
      $('sgForm').onsubmit = async e => {
        e.preventDefault();
        const espera = await bloqueado(); if (espera) return void ($('sgErro').textContent = `Muitas tentativas erradas. Aguarde ${tempoTxt(espera)}.`);
        const erro = validarNova($('sgS1').value, $('sgS2').value); if (erro) return void ($('sgErro').textContent = erro);
        if (!$('sgUser').value.trim()) return void ($('sgErro').textContent = 'Escolha um nome de usuário.');
        ocupado($('sgBtn'), true, 'Conferindo…');
        let dek = null;
        try { dek = await desembrulhar(auth.rec, normChave($('sgRec').value)); } catch {}
        if (!dek) { const b = await errou(); $('sgErro').textContent = 'Chave de recuperação incorreta.' + (b ? ` Bloqueado por ${tempoTxt(b)}.` : ''); ocupado($('sgBtn'), false, 'Criar senha nova'); return; }
        auth.senha = await embrulhar(dek, $('sgS1').value); auth.usuario = $('sgUser').value.trim(); SYNC.definirSenha(auth.usuario, $('sgS1').value);
        await DB.setKv('auth', auth); await acertou();
        pronto(dek);
        setTimeout(() => TELAS?.toast?.('Senha nova criada ✓'), 1500);
      };
    });
  }

  /** Último recurso: apagar tudo. */
  function telaApagar(auth) {
    return new Promise(pronto => {
      mostrar(`${cab()}<h3>⚠ Perdi a senha e a chave</h3>
        <p>Sem a senha e sem a chave de recuperação, <b>não existe jeito de abrir os dados</b>: é isso que protege a Ana.</p>
        <p>A única saída é <b>apagar tudo</b> (conversas, memórias, diário, sonhos e o progresso com a Ana) e começar do zero. Se você tiver um backup exportado, dá para importar depois.</p>
        <p class="small">Para confirmar, digite <b>APAGAR TUDO</b>:</p>
        <input id="sgConf" autocomplete="off"><button class="perigo" id="sgApagar" disabled style="margin-top:8px">Apagar tudo e começar do zero</button>
        <p><a href="#" id="sgVoltar">← Voltar</a></p>`);
      $('sgConf').oninput = e => { $('sgApagar').disabled = e.target.value.trim().toUpperCase() !== 'APAGAR TUDO'; };
      $('sgVoltar').onclick = e => { e.preventDefault(); telaRecuperar(auth).then(pronto); };
      $('sgApagar').onclick = async () => { const db = DB.nomeBanco(); await DB.apagarTudo(); removerPerfil(db); location.reload(); };
    });
  }

  /* ---------- perfis ----------
     Lista guardada no aparelho (só o usuário e o nome da companheira de cada perfil; nada secreto).
     Cada perfil tem o seu próprio banco de dados, criptografado com a sua própria senha. */
  const CHAVE_PERFIS = 'ana_perfis';
  const lerPerfis = () => { try { return JSON.parse(localStorage.getItem(CHAVE_PERFIS)) || []; } catch { return []; } };
  const gravarPerfis = l => localStorage.setItem(CHAVE_PERFIS, JSON.stringify(l));
  function registrarPerfil(db, dados) {
    const l = lerPerfis(), i = l.findIndex(p => p.db === db), p = { ...(l[i] || { db, criado: Date.now() }), ...dados, usado: Date.now() };
    if (i >= 0) l[i] = p; else l.push(p); gravarPerfis(l);
  }
  /** Outro perfil deste aparelho já usa esse usuário? */
  const usuarioEmUso = u => lerPerfis().some(p => p.db !== DB.nomeBanco() && normUsuario(p.usuario) === normUsuario(u));
  function removerPerfil(db) { gravarPerfis(lerPerfis().filter(p => p.db !== db)); }
  /** Versão antiga (um perfil só): acha os bancos que já existem e coloca na lista. */
  async function migrarPerfis() {
    if (lerPerfis().length || !indexedDB.databases) return;
    for (const { name } of await indexedDB.databases()) {
      if (name !== 'ana' && !String(name).startsWith('ana_p_')) continue;
      const d = await new Promise(ok => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
      if (!d) continue;
      try {
        if (d.objectStoreNames.contains('kv')) {
          const ler = k => new Promise(ok => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); });
          const auth = await ler('auth');
          if (auth?.usuario) registrarPerfil(name, { usuario: auth.usuario, nome: (await ler('nome_companheira')) || 'Ana' });
        }
      } finally { d.close(); }
    }
  }
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /** Tela "Quem vai entrar?". Devolve o nome do banco do perfil escolhido (ou de um novo). */
  async function escolherPerfil() {
    await migrarPerfis();
    const l = lerPerfis().sort((a, b) => (b.usado || 0) - (a.usado || 0));
    if (!l.length) return { db: 'ana', novo: true };
    return new Promise(pronto => {
      mostrar(`${cab()}<p>Quem vai entrar?</p><div class="perfis" id="sgPerfis"></div>
        <button id="sgNovoPerfil" style="margin-top:10px">➕ Novo perfil</button>`);
      for (const p of l) {
        const b = document.createElement('button'); b.className = 'perfil';
        b.innerHTML = `<span class="av">${esc((p.nome || 'A').charAt(0))}</span><span><b>${esc(p.usuario)}</b><br><small>💜 ${esc(p.nome || 'Ana')}</small></span>`;
        b.onclick = () => pronto({ db: p.db, novo: false }); $('sgPerfis').append(b);
      }
      $('sgNovoPerfil').onclick = () => {
        const usados = new Set(l.map(p => p.db)); let db;
        do db = 'ana_p_' + Math.random().toString(36).slice(2, 8); while (usados.has(db));
        pronto({ db: usados.has('ana') ? db : 'ana', novo: true, voltar: true });
      };
    });
  }
  /** Depois de criar o perfil: o nome da companheira (dá para mudar depois em Configurações). */
  function telaNome() {
    return new Promise(pronto => {
      mostrar(`${cab()}<p><b>Como ela vai se chamar?</b></p>
        <p class="small">É o nome da sua companheira virtual. Você pode trocar depois em ⚙ Configurações.</p>
        <form id="sgForm"><input id="sgNome" maxlength="20" value="Ana" autocomplete="off">
        <button class="principal" type="submit" id="sgBtn">Continuar</button></form><p class="erro" id="sgErro"></p>`);
      setTimeout(() => { $('sgNome').focus(); $('sgNome').select(); }, 50);
      $('sgForm').onsubmit = async e => {
        e.preventDefault();
        try { const n = NOME.validar($('sgNome').value); await DB.setKv('nome_companheira', n); NOME.definir(n); pronto(n); }
        catch (err) { $('sgErro').textContent = err.message; }
      };
    });
  }

  /* ---------- API ---------- */
  /** Ao abrir o app: escolhe o perfil, entra (ou cria a conta). Ao terminar, os dados estão abertos. */
  async function entrar() {
    if (!crypto?.subtle) throw new Error('Este aparelho não tem criptografia disponível.');
    const perfil = await escolherPerfil();
    await DB.iniciar(perfil.db);
    NOME.definir(await DB.kv('nome_companheira', 'Ana'));
    const auth = await DB.kv('auth');
    if (auth) tituloTela = NOME.atual();
    chaveDados = auth ? await telaEntrar(auth, false) : await telaCriar(perfil.voltar);
    DB.usarChave(chaveDados);
    if (!auth) await telaNome();
    const a2 = await DB.kv('auth');
    registrarPerfil(DB.nomeBanco(), { usuario: a2?.usuario || '', nome: NOME.atual() });
    esconder();
  }
  /** Tranca a tela (os dados continuam na memória até destrancar). */
  async function trancar() {
    if (!$('bloqueio').classList.contains('oculto')) return;
    const auth = await DB.kv('auth');
    await telaEntrar(auth, true);
    esconder();
  }
  async function conferirSenha(senha) {
    const auth = await DB.kv('auth');
    try { await desembrulhar(auth.senha, senha); await acertou(); return true; }
    catch { await errou(); return false; }
  }
  async function trocarSenha(atual, nova, repetida) {
    const erro = validarNova(nova, repetida); if (erro) throw new Error(erro);
    if (await bloqueado()) throw new Error('Muitas tentativas erradas. Aguarde um pouco.');
    if (!(await conferirSenha(atual))) throw new Error('A senha atual está errada.');
    const auth = await DB.kv('auth'); auth.senha = await embrulhar(chaveDados, nova); await DB.setKv('auth', auth); SYNC.definirSenha(auth.usuario, nova);
  }
  async function trocarUsuario(senha, novo) {
    if (!String(novo || '').trim()) throw new Error('Escolha um nome de usuário.');
    if (usuarioEmUso(novo)) throw new Error('Outro perfil deste aparelho já usa esse usuário.');
    if (!(await conferirSenha(senha))) throw new Error('Senha errada.');
    const auth = await DB.kv('auth'); auth.usuario = novo.trim(); await DB.setKv('auth', auth); SYNC.definirSenha(auth.usuario, senha);
    registrarPerfil(DB.nomeBanco(), { usuario: auth.usuario });
  }
  async function verChaveRecuperacao(senha) {
    if (await bloqueado()) throw new Error('Muitas tentativas erradas. Aguarde um pouco.');
    if (!(await conferirSenha(senha))) throw new Error('Senha errada.');
    return DB.kv('access_key');
  }
  async function novaChaveRecuperacao(senha) {
    if (!(await conferirSenha(senha))) throw new Error('Senha errada.');
    const k = gerarChave(), auth = await DB.kv('auth');
    auth.rec = await embrulhar(chaveDados, normChave(k)); await DB.setKv('auth', auth); await DB.setKv('access_key', k);
    return k;
  }
  async function usuario() { return (await DB.kv('auth'))?.usuario || ''; }
  async function confirmarSenha(senha) {
    if (!senha) throw new Error('Digite a sua senha.');
    if (await bloqueado()) throw new Error('Muitas tentativas erradas. Aguarde um pouco.');
    if (!(await conferirSenha(senha))) throw new Error('Senha errada.');
  }
  /* ---------- backup em arquivo, criptografado com a senha ---------- */
  async function chaveArquivo(senha, sal, rodadas) {
    const base = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: deB64(sal), iterations: rodadas }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  const gz = async (bytes, modo) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(modo === 'c' ? new CompressionStream('gzip') : new DecompressionStream('gzip'))).arrayBuffer());
  /** Fecha o backup com a senha atual (precisa acertar a senha). */
  async function cifrarBackup(dados, senha) {
    await confirmarSenha(senha);
    const sal = novoSal(), iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await chaveArquivo(senha, sal, RODADAS);
    const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, await gz(enc.encode(JSON.stringify(dados)), 'c'));
    let s = ''; const u = new Uint8Array(c); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
    return { formato: 'ana-app-cifrado', versao: 1, criado: new Date().toISOString(), sal, rodadas: RODADAS, iv: b64(iv), c: btoa(s) };
  }
  const ehBackupCifrado = o => o?.formato === 'ana-app-cifrado';
  /** Abre um backup cifrado com a senha de quem o fez. */
  async function abrirBackup(o, senha) {
    if (!senha) throw new Error('Digite a senha de quem fez o backup.');
    try {
      const k = await chaveArquivo(senha, o.sal, o.rodadas || RODADAS);
      const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(o.iv) }, k, deB64(o.c));
      return JSON.parse(new TextDecoder().decode(await gz(new Uint8Array(p), 'd')));
    } catch { throw new Error('Senha errada para este backup.'); }
  }
  /** Muda o nome da companheira (Configurações). */
  async function mudarNome(n) { n = NOME.validar(n); await DB.setKv('nome_companheira', n); NOME.definir(n); registrarPerfil(DB.nomeBanco(), { nome: n }); return n; }
  /** Apaga o perfil atual inteiro (precisa da senha). */
  async function apagarPerfil(senha) {
    await confirmarSenha(senha);
    const db = DB.nomeBanco(); await DB.apagarTudo(); removerPerfil(db); location.reload();
  }
  return { cifrarBackup, abrirBackup, ehBackupCifrado, mudarNome, apagarPerfil, perfis: lerPerfis, registrarPerfil, confirmarSenha, entrar, trancar, trocarSenha, trocarUsuario, verChaveRecuperacao, novaChaveRecuperacao, usuario };
})();
