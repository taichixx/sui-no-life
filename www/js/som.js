/* =====================================================================
   Sons da Ana, gerados na hora (sem arquivos e sem internet):
   aviso de mensagem, chuva e uma música calma de fundo em casa.
   ===================================================================== */
'use strict';
const SOM = (() => {
  let ctx = null, mestre = null, chuva = null, musica = null, desbloqueado = false;

  function contexto() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC(); mestre = ctx.createGain(); mestre.gain.value = 0.8; mestre.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  // O navegador só deixa tocar som depois do primeiro toque/clique.
  function liberar() {
    if (desbloqueado) return; desbloqueado = true;
    contexto(); atualizar();
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, liberar, { once: false, passive: true }));

  const efeitosLigados = () => CONFIG.get('sons') !== false;
  const musicaLigada = () => CONFIG.get('musica') !== false;

  /** "Plim" suave de mensagem nova. */
  function mensagem() {
    if (!efeitosLigados() || !desbloqueado) return; const c = contexto(); if (!c) return;
    const t = c.currentTime;
    [[1318.5, 0], [1975.5, 0.11]].forEach(([f, d]) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.12, t + d + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.55);
      o.connect(g); g.connect(mestre); o.start(t + d); o.stop(t + d + 0.6);
    });
  }

  /* ---------- chuva: ruído filtrado em laço ---------- */
  function ruido(c, seg = 3) {
    const b = c.createBuffer(1, c.sampleRate * seg, c.sampleRate), d = b.getChannelData(0); let ult = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; ult = (ult + 0.04 * w) / 1.04; d[i] = ult * 3.2 + w * 0.08; }
    return b;
  }
  function chuvaLigar(forte) {
    const c = contexto(); if (!c) return;
    const alvo = forte ? 0.22 : 0.12;
    if (chuva) { chuva.g.gain.setTargetAtTime(alvo, c.currentTime, 1.5); return; }
    const src = c.createBufferSource(); src.buffer = ruido(c); src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
    const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(alvo, c.currentTime, 1.5);
    src.connect(f); f.connect(g); g.connect(mestre); src.start();
    chuva = { src, g };
  }
  function chuvaDesligar() {
    if (!chuva || !ctx) return; const c = chuva; chuva = null;
    c.g.gain.setTargetAtTime(0, ctx.currentTime, 1); setTimeout(() => { try { c.src.stop(); } catch {} }, 4000);
  }

  /* ---------- música de fundo: acordes lentos e notas de piano suaves ---------- */
  const ACORDES = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];   // Lá menor, Fá, Dó, Sol
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  function nota(c, destino, n, t, dur, vol, tipo = 'triangle') {
    const o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.value = hz(n);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(destino); o.start(t); o.stop(t + dur + 0.05);
  }
  function pad(c, destino, notas, t, dur) {
    for (const n of notas) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = hz(n - 12);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 1.5); g.gain.setValueAtTime(0.035, t + dur - 1.5); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(destino); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  function musicaLigar() {
    const c = contexto(); if (!c || musica) return;
    const saida = c.createGain(); saida.gain.value = 0; saida.gain.setTargetAtTime(0.5, c.currentTime, 2);
    const filtro = c.createBiquadFilter(); filtro.type = 'lowpass'; filtro.frequency.value = 2200;
    const eco = c.createDelay(); eco.delayTime.value = 0.42; const ecoG = c.createGain(); ecoG.gain.value = 0.28;
    filtro.connect(saida); filtro.connect(eco); eco.connect(ecoG); ecoG.connect(eco); ecoG.connect(saida); saida.connect(mestre);
    let prox = c.currentTime + 0.3, i = 0;
    const DUR = 6.4;   // segundos por acorde
    const agendar = () => {
      while (prox < c.currentTime + DUR * 2) {
        const ac = ACORDES[i % ACORDES.length]; pad(c, filtro, ac, prox, DUR + 0.6);
        const escala = [...ac, ...ac.map(n => n + 12)];
        for (let k = 0; k < 8; k++) if (Math.random() < 0.7) nota(c, filtro, escala[Math.floor(Math.random() * escala.length)] + 12, prox + k * (DUR / 8) + Math.random() * 0.05, 1.8, 0.05);
        prox += DUR; i++;
      }
    };
    agendar(); const timer = setInterval(agendar, 2000);
    musica = { saida, timer };
  }
  function musicaDesligar() {
    if (!musica || !ctx) return; const m = musica; musica = null;
    clearInterval(m.timer); m.saida.gain.setTargetAtTime(0, ctx.currentTime, 1); setTimeout(() => { try { m.saida.disconnect(); } catch {} }, 5000);
  }

  /** Liga/desliga chuva e música conforme a cena (chamado pela casa a cada atualização). */
  let cena = { chuva: 0, casa: false };
  function ambiente(estado) { cena = { ...cena, ...estado }; atualizar(); }
  function atualizar() {
    if (!desbloqueado) return;
    const oculto = document.hidden;
    if (efeitosLigados() && cena.chuva && !oculto) chuvaLigar(cena.chuva > 1); else chuvaDesligar();
    if (musicaLigada() && cena.casa && !oculto) musicaLigar(); else musicaDesligar();
  }
  document.addEventListener('visibilitychange', atualizar);

  return { mensagem, ambiente, atualizar };
})();
