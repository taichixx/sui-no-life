/* Início do app: banco → chave de acesso → mundo → telas. */
'use strict';
(async () => {
  try {
    await DB.iniciar();
    await SEG.entrar();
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
      await CONFIG.carregar(); await IA.carregar(); await MUNDO.iniciar(); await AGENDA.carregar(); await VIDA.carregar(); await LOJA.carregar();
      await MUNDO.avancar(); TELAS.atualizarTopo(); CASA.refreshAna(); CASA.tique(true); TELAS.recarregarConversa(); TELAS.recarregarAbaSeVisivel();
    };
    NOTIF.iniciar(); SYNC.iniciar();
    // Sem conexão ao abrir: procura o PS4 sozinha (uma vez) e conecta se achar só um.
    TELAS.atualizarIA(true).then(async s => {
      if (s.online) return;
      TELAS.toast('Procurando o PS4 na rede…');
      const achados = await IA.procurar(8080, () => {}, { pararNoPrimeiro: true });
      if (achados.length === 1) {
        const a = achados[0], atual = IA.config().modelo;
        const modelo = a.modelos.includes(atual) ? atual : (a.modelos.find(m => m.toLowerCase() === atual.toLowerCase()) || a.modelos[0] || atual);
        await IA.salvar(`http://${a.ip}:${a.porta}/v1/chat/completions`, modelo);
        await TELAS.atualizarIA(true); TELAS.toast(`PS4 encontrado em ${a.ip} e conectado ✓`);
      }
    });
    // Trancar sozinha quando ficar sem uso
    let ultimoUso = Date.now();
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true });
    setInterval(() => {
      const min = CONFIG.get('auto_tranca');
      if (min > 0 && Date.now() - ultimoUso > min * 60000 && document.getElementById('bloqueio').classList.contains('oculto')) SEG.trancar().then(() => { ultimoUso = Date.now(); });
    }, 20000);
    DIARIO.aoDormir(() => { TELAS.toast('A Ana foi dormir 💤'); });
    // relógio do mundo: a cada 10 s
    setInterval(async () => {
      try { await MUNDO.avancar(); MUNDO.marcarVisto(); TELAS.atualizarTopo(); CASA.tique(); TELAS.recarregarAbaSeVisivel(); VIDA.tique(); }
      catch (e) { console.warn('Relógio do mundo falhou:', e); }
    }, 10000);
    setInterval(() => TELAS.atualizarIA(false), 30000);
    // Ao voltar para o app (celular), atualiza na hora.
    document.addEventListener('visibilitychange', async () => { if (!document.hidden) { await MUNDO.avancar(); TELAS.atualizarTopo(); CASA.tique(); } });
  } catch (e) {
    console.error(e);
    document.getElementById('blqCaixa').innerHTML = '<h1>✦ ANA</h1><p class="erro"></p>';
    document.querySelector('#blqCaixa .erro').textContent = 'Erro ao iniciar: ' + (e.message || e);
    document.getElementById('bloqueio').classList.remove('oculto');
  }
})();
