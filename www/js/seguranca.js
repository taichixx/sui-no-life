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
      mostrar(`<h1>✦ ANA</h1><h3>${titulo}</h3><p>${texto}</p><div class="chave-grande" id="sgMostra"></div>
        <label class="cfg"><span>Anotei a chave em um lugar seguro</span><input type="checkbox" id="sgAnotei"></label>
        <button class="principal" id="sgOk" disabled>Continuar</button>`);
      $('sgMostra').textContent = chave;
      $('sgAnotei').onchange = e => { $('sgOk').disabled = !e.target.checked; };
      $('sgOk').onclick = () => ok();
    });
  }

  /** Primeira vez (ou migração da versão com chave de acesso): criar usuário e senha. */
  function telaCriar() {
    return new Promise(pronto => {
      mostrar(`<h1>✦ ANA</h1><p><b>Crie seu usuário e senha.</b> Eles protegem a Ana: sem a senha, ninguém abre o app nem lê as conversas.</p>
        <form id="sgForm"><input id="sgUser" autocomplete="username" placeholder="Usuário" maxlength="40">
        ${campoSenha('sgS1', 'Senha (mín. 6 caracteres)', 'new-password')}<div class="small" id="sgForca"></div>
        ${campoSenha('sgS2', 'Repita a senha', 'new-password')}
        <button class="principal" type="submit" id="sgBtn">Criar e entrar</button></form><p class="erro" id="sgErro"></p>`);
      ligarOlhos(); setTimeout(() => $('sgUser').focus(), 50);
      $('sgS1').oninput = e => { $('sgForca').textContent = e.target.value ? 'Força: ' + forca(e.target.value) : ''; };
      $('sgForm').onsubmit = async e => {
        e.preventDefault();
        const u = $('sgUser').value.trim(), s1 = $('sgS1').value, s2 = $('sgS2').value;
        if (!u) return void ($('sgErro').textContent = 'Escolha um nome de usuário.');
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
      mostrar(`<h1>✦ ANA</h1><p>${jaDentro ? '🔒 A Ana está trancada.' : 'Entre com seu usuário e senha.'}</p>
        <form id="sgForm"><input id="sgUser" autocomplete="username" placeholder="Usuário">
        ${campoSenha('sgS1', 'Senha', 'current-password')}
        <button class="principal" type="submit" id="sgBtn">Entrar</button></form><p class="erro" id="sgErro"></p>
        <p><a href="#" id="sgEsqueci">Esqueci a senha</a></p>`);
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
      mostrar(`<h1>✦ ANA</h1><h3>Esqueci a senha</h3><p class="small">Digite a <b>chave de recuperação</b> (aquela que apareceu quando você criou a senha) e escolha uma senha nova. Nada é perdido.</p>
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
      mostrar(`<h1>✦ ANA</h1><h3>⚠ Perdi a senha e a chave</h3>
        <p>Sem a senha e sem a chave de recuperação, <b>não existe jeito de abrir os dados</b>: é isso que protege a Ana.</p>
        <p>A única saída é <b>apagar tudo</b> (conversas, memórias, diário, sonhos e o progresso com a Ana) e começar do zero. Se você tiver um backup exportado, dá para importar depois.</p>
        <p class="small">Para confirmar, digite <b>APAGAR TUDO</b>:</p>
        <input id="sgConf" autocomplete="off"><button class="perigo" id="sgApagar" disabled style="margin-top:8px">Apagar tudo e começar do zero</button>
        <p><a href="#" id="sgVoltar">← Voltar</a></p>`);
      $('sgConf').oninput = e => { $('sgApagar').disabled = e.target.value.trim().toUpperCase() !== 'APAGAR TUDO'; };
      $('sgVoltar').onclick = e => { e.preventDefault(); telaRecuperar(auth).then(pronto); };
      $('sgApagar').onclick = async () => { await DB.apagarTudo(); location.reload(); };
    });
  }

  /* ---------- API ---------- */
  /** Ao abrir o app: entra (ou cria a conta). Ao terminar, os dados estão abertos. */
  async function entrar() {
    if (!crypto?.subtle) throw new Error('Este aparelho não tem criptografia disponível.');
    const auth = await DB.kv('auth');
    chaveDados = auth ? await telaEntrar(auth, false) : await telaCriar();
    DB.usarChave(chaveDados);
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
    if (!(await conferirSenha(senha))) throw new Error('Senha errada.');
    const auth = await DB.kv('auth'); auth.usuario = novo.trim(); await DB.setKv('auth', auth); SYNC.definirSenha(auth.usuario, senha);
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
    if (await bloqueado()) throw new Error('Muitas tentativas erradas. Aguarde um pouco.');
    if (!(await conferirSenha(senha))) throw new Error('Senha errada.');
  }
  return { confirmarSenha, entrar, trancar, trocarSenha, trocarUsuario, verChaveRecuperacao, novaChaveRecuperacao, usuario };
})();
