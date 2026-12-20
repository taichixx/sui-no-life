/* Início do app: banco → chave de acesso → mundo → telas. */
'use strict';
(async () => {
  try {
    await SEG.entrar();            // escolhe o perfil, abre o banco dele e entra
    await CONFIG.carregar();
    await IA.carregar();
    await MUNDO.iniciar();
    await AGENDA.carregar();
    await VIDA.carregar();
    await LOJA.carregar();
    await MUNDO.avancar();
    TELAS.iniciar();
    await CASA.iniciar();
    TELAS.atualizarTopo();
    // Depois de receber a Ana de outro aparelho: relê tudo do banco, sem fechar o app nem pedir a senha.
    window.recarregarDados = async () => {
      NOME.definir(await DB.kv('nome_companheira', 'Ana')); SEG.registrarPerfil(DB.nomeBanco(), { nome: NOME.atual() });
      await CONFIG.carregar(); await IA.carregar(); await MUNDO.iniciar(); await AGENDA.carregar(); await VIDA.carregar(); await LOJA.carregar();
      await MUNDO.avancar(); TELAS.atualizarTopo(); CASA.refreshAna(); CASA.tique(true); TELAS.recarregarConversa(); TELAS.recarregarAbaSeVisivel();
    };
    NOTIF.iniciar(); SYNC.iniciar();
    // Sem conexão ao abrir: procura a IA. Conecta sozinha só numa IA já aprovada (ou do próprio aparelho, se for a única);
    // se achar uma IA nova, pergunta; se achar várias, deixa você escolher em Configurações.
    TELAS.atualizarIA(true).then(async s => {
      if (s.online) return;
      TELAS.toast('Procurando a IA na rede…');
      const achados = await IA.procurarIA();
      if (!achados.length) return;
      const conectar = async a => {
        const atual = IA.config().modelo;
        const modelo = a.modelos.includes(atual) ? atual : (a.modelos.find(m => m.toLowerCase() === atual.toLowerCase()) || a.modelos[0] || atual);
        await IA.salvar(`http://${a.ip}:${a.porta}/v1/chat/completions`, modelo);
        await TELAS.atualizarIA(true); TELAS.toast(`IA conectada: ${a.nome} em ${a.ip} ✓`);
      };
      const aprovadas = []; for (const a of achados) if (a.ip !== '127.0.0.1' && await IA.confiavel(a.ip, a.porta)) aprovadas.push(a);
      if (aprovadas.length === 1) return conectar(aprovadas[0]);
      if (achados.length === 1) {
        const a = achados[0];
        if (a.ip === '127.0.0.1' || await IA.confiavel(a.ip, a.porta)) return conectar(a);
        if (confirm(`A Ana achou uma IA na rede:\n\n${a.nome} em ${a.ip}:${a.porta}\n\nConectar? As suas conversas serão enviadas para esse aparelho. Só aceite se ele for seu (ou de alguém de confiança).`)) return conectar(a);
        return TELAS.toast('Não conectei. Você pode escolher a IA em ⚙ Configurações.');
      }
      TELAS.toast(`Achei ${achados.length} IAs (${achados.map(a => a.nome.split(' ')[0]).join(', ')}). Escolha qual usar em ⚙ Configurações → Procurar a IA.`);
    });
    // Trancar sozinha quando ficar sem uso
    let ultimoUso = Date.now();
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true });
    setInterval(() => {
      if (!appAcordado()) return;
      const min = CONFIG.get('auto_tranca');
      if (min > 0 && Date.now() - ultimoUso > min * 60000 && document.getElementById('bloqueio').classList.contains('oculto')) SEG.trancar().then(() => { ultimoUso = Date.now(); });
    }, 20000);
    DIARIO.aoDormir(() => { TELAS.toast('A Ana foi dormir 💤'); });
    // relógio do mundo: a cada 10 s
    setInterval(async () => {
      if (!appAcordado()) return;                       // dormindo: o tempo é posto em dia ao voltar
      try { await MUNDO.avancar(); MUNDO.marcarVisto(); TELAS.atualizarTopo(); CASA.tique(); TELAS.recarregarAbaSeVisivel(); VIDA.tique(); }
      catch (e) { console.warn('Relógio do mundo falhou:', e); }
    }, 10000);
    setInterval(() => { if (appAcordado()) TELAS.atualizarIA(false); }, 30000);
    // Ao voltar para o app (celular), atualiza na hora.
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      // Voltou: põe em dia o tempo que passou (rotina, sono, diário e sonhos) e confere a IA.
      try { await MUNDO.avancar(); MUNDO.marcarVisto(); TELAS.atualizarTopo(); CASA.tique(); TELAS.recarregarAbaSeVisivel(); } catch (e) { console.warn(e); }
      TELAS.atualizarIA(false); setTimeout(() => { if (appAcordado()) VIDA.tique(); }, 3000);
    });
  } catch (e) {
    console.error(e);
    document.getElementById('blqCaixa').innerHTML = '<h1>✦ SUI NO LIFE</h1><p class="erro"></p>';
    document.querySelector('#blqCaixa .erro').textContent = 'Erro ao iniciar: ' + (e.message || e);
    document.getElementById('bloqueio').classList.remove('oculto');
  }
})();
