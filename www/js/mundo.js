/* =====================================================================
   Mundo da Ana: relógio (velocidade ajustável, pausa e pulos), rotina, energia, humor e relação.
   Portado do app.py (Etapa 4), com as correções da casa.
   ===================================================================== */
'use strict';
const MUNDO = (() => {
  const VELOCIDADES = { 1: 'Tempo real (1 dia = 24 h)', 6: 'Lenta (1 dia = 4 h)', 12: 'Normal (1 dia = 2 h)', 24: 'Rápida (1 dia = 1 h)', 72: 'Muito rápida (1 dia = 20 min)' };
  const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  const TETO_DIA = { aff: 8, trust: 5 };      // limite de ganho por dia do mundo (conversa + casa juntos)
  const ESTADO_PADRAO = { mood: 'Tranquila', energy: 80, trust: 0, affinity: 0, location: 'Casa', activity: 'Descansando', sleeping: 0,
    valence: 10, tick_min: null, aff_day: -1, aff_gain: 0, trust_gain: 0, override_until: 0, dream_told: 1, wake_min: null, usados: {} };
  let st = null;
  // Relógio: minuto do mundo = ancora_min + (agora - ancora_ts) * mult / 60. Pausas congelam o relógio.
  let rel = null;
  const agoraS = () => Date.now() / 1000;
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));

  async function iniciar() {
    rel = await DB.kv('relogio');
    if (!rel) {
      // Primeira vez (ou dados antigos): o mundo começou em world_start às 06:00, a 72x.
      let inicio = await DB.kv('world_start');
      if (!inicio) { inicio = agoraS(); await DB.setKv('world_start', inicio); }
      const antigo = 360 + (agoraS() - inicio) * 72 / 60;
      rel = { ancora_ts: agoraS(), ancora_min: antigo, mult: 12, pausas: [], pausado_desde: null, visto_ts: agoraS() };
    }
    rel.pausas = (rel.pausas || []).filter(p => p === 'manual');          // pausa da resposta não sobrevive a reinício
    if (rel.pausado_desde && !rel.pausas.length) { rel.ancora_ts += agoraS() - rel.pausado_desde; rel.pausado_desde = null; }
    // Opção: o tempo não passa com o app fechado
    if (!rel.pausado_desde && CONFIG.get('tempo_fechado') === false && rel.visto_ts) rel.ancora_ts += Math.max(0, agoraS() - rel.visto_ts);
    rel.visto_ts = agoraS();
    await salvarRelogio();
    st = { ...ESTADO_PADRAO, ...(await DB.kv('state', {})) };
    if (typeof st.usados !== 'object' || !st.usados) st.usados = {};
  }
  const salvar = () => DB.setKv('state', st);
  const salvarRelogio = () => DB.setKv('relogio', rel);

  /* ---------- relógio ---------- */
  const minAbs = (s = agoraS()) => rel.ancora_min + (Math.min(s, rel.pausado_desde ?? Infinity) - rel.ancora_ts) * rel.mult / 60;
  /** Para registros antigos sem minuto do mundo: aproxima com a velocidade atual. */
  const tsReal = m => rel.ancora_ts + (m - rel.ancora_min) * 60 / rel.mult;
  async function mudarVelocidade(mult) {
    mult = +mult; if (!VELOCIDADES[mult]) return;
    const m = minAbs(); rel.ancora_ts = rel.pausado_desde ?? agoraS(); rel.ancora_min = m; rel.mult = mult; await salvarRelogio();
  }
  async function pausar(motivo = 'manual') {
    if (!rel.pausas.includes(motivo)) rel.pausas.push(motivo);
    if (!rel.pausado_desde) rel.pausado_desde = agoraS();
    await salvarRelogio();
  }
  async function retomar(motivo = 'manual') {
    rel.pausas = rel.pausas.filter(p => p !== motivo);
    if (!rel.pausas.length && rel.pausado_desde) { rel.ancora_ts += agoraS() - rel.pausado_desde; rel.pausado_desde = null; }
    await salvarRelogio();
  }
  const pausadoManual = () => rel.pausas.includes('manual');
  async function marcarVisto() { rel.visto_ts = agoraS(); await salvarRelogio(); }
  /** Pula o relógio para a frente até o minuto `alvo`. A Ana vive esse tempo (energia, sono, diário). */
  async function pular(alvo) {
    const m = minAbs(); if (alvo <= m) return { erro: 'Só dá para pular para a frente.' };
    rel.ancora_min += alvo - m; await salvarRelogio();
    await avancar();
    return { ok: true };
  }
  /** Calcula o minuto do próximo momento escolhido. */
  function proximo(tipo, horaEscolhida) {
    const t = hora(), di = t.di, em = (d, h) => d * 1440 + h * 60;
    const prox = h => em(di, h) > t.abs + 1 ? em(di, h) : em(di + 1, h);
    switch (tipo) {
      case 'manha': { const d = t.hd < horaAcordar(di) ? di : di + 1; return em(d, horaAcordar(d)) + 5; }
      case 'almoco': return prox(12);
      case 'aula_fim': return prox(17.5);
      case 'noite': return prox(19);
      case 'dormir': return prox(21);
      case 'hora': return prox(+horaEscolhida);
      case 'fds': { let d = di + 1; while (d % 7 !== 5) d++; return em(d, 9); }
    }
    return null;
  }
  function hora(m = minAbs()) {
    const total = Math.floor(m), di = Math.floor(total / 1440), md = total % 1440;
    const ano = Math.floor(di / 360) + 1, dAno = di % 360, mes = Math.floor(dAno / 30) + 1, dia = dAno % 30 + 1;
    const h = Math.floor(md / 60), mi = md % 60, p = n => String(n).padStart(2, '0');
    return { ano, mes, dia, h, mi, hd: h + mi / 60, diaSemana: DIAS[di % 7], txt: `${p(h)}:${p(mi)}`,
      data: `Dia ${p(dia)}, mês ${p(mes)}, ano ${ano}`, di, fimDeSemana: di % 7 >= 5, abs: m };
  }
  const ehNoite = (hd = hora().hd) => hd >= 19 || hd < 6;

  /* ---------- rotina ---------- */
  const GASTO = { 'Aula': -4, 'Almoço': 1, 'Jantando': .5, 'Estudando': -3, 'Passeando': -3, 'Tomando sorvete': -1, 'Lendo': .5,
    'Assistindo anime': 1, 'Descansando': 3, 'Preparando-se': -.5, 'Acordando': -.5, 'Voltando para casa': -1, 'Dormindo': 12, 'Recebendo uma visita': -1.5 };
  function rnd(seed) { let x = Math.sin(seed) * 10000; return x - Math.floor(x); }           // aleatório fixo por dia/bloco
  const escolher = (di, bloco, ops) => ops[Math.floor(rnd(di * 97 + bloco) * ops.length)];
  const fds = di => di % 7 >= 5;
  function agenda(di, h) {
    if (fds(di)) {
      if (h < 9) return ['Casa', 'Acordando'];
      if (h >= 12 && h < 13) return ['Casa', 'Almoço'];
      if (h >= 18) return escolher(di, Math.floor((h - 18) / 1.5) + 20, [['Casa', 'Lendo'], ['Casa', 'Assistindo anime'], ['Casa', 'Descansando'], ['Casa', 'Estudando'], ['Casa', 'Jantando']]);
      return escolher(di, Math.floor((h - 9) / 3), [['Cidade', 'Passeando'], ['Biblioteca', 'Estudando'], ['Casa', 'Lendo'], ['Casa', 'Assistindo anime'], ['Cidade', 'Tomando sorvete'], ['Casa', 'Descansando']]);
    }
    if (h < 7) return ['Casa', 'Preparando-se'];
    if (h < 12) return ['Faculdade', 'Aula'];
    if (h < 13) return ['Refeitório', 'Almoço'];
    if (h < 17) return ['Faculdade', 'Aula'];
    if (h < 18) return ['Caminho', 'Voltando para casa'];
    return escolher(di, Math.floor((h - 18) / 1.5), [['Casa', 'Estudando'], ['Casa', 'Lendo'], ['Casa', 'Assistindo anime'], ['Casa', 'Descansando'], ['Casa', 'Jantando']]);
  }
  const horaAcordar = di => fds(di) ? 8 : 6;
  const horaDormir = e => e <= 35 ? 21 : (e <= 60 ? 22 : 23);

  async function registrar(di, m, local, atv) {
    const hh = String(Math.floor((m % 1440) / 60)).padStart(2, '0'), mm = String(Math.floor(m % 60)).padStart(2, '0');
    await DB.add('activity_log', { world_day: di, abs_min: m, hhmm: `${hh}:${mm}`, location: local, activity: atv });
  }

  /* ---------- relação (uma regra só para a casa e a conversa) ---------- */
  const FASES = [{ n: 'Conhecidos', aff: 0, tr: 0 }, { n: 'Amizade', aff: 20, tr: 0 }, { n: 'Amizade especial', aff: 45, tr: 40 }, { n: 'Romance', aff: 80, tr: 70 }];
  function fase(s = st) { let i = 0; FASES.forEach((f, k) => { if (s.affinity >= f.aff && s.trust >= f.tr) i = k; }); return i; }
  function infoRelacao(s = st) {
    const i = fase(s), atual = FASES[i], prox = FASES[i + 1];
    if (!prox) return { nome: atual.n, pct: clamp((s.affinity - 80) / 20, 0, 1), dica: 'fase atual: Romance' };
    const pct = clamp((s.affinity - atual.aff) / (prox.aff - atual.aff), 0, 1);
    const falta = s.affinity >= prox.aff ? `falta confiança ${prox.tr}` : `afinidade ${prox.aff}` + (prox.tr ? ` · confiança ${prox.tr}` : '');
    return { nome: atual.n, pct, dica: `próxima: ${prox.n} (${falta})` };
  }
  function timidez(tr) { return tr < 20 ? 'ainda muito tímida e reservada com o usuário' : tr < 50 ? 'um pouco tímida, mas já mais à vontade' : 'à vontade e afetuosa com o usuário'; }

  /* ---------- humor ---------- */
  async function calcularHumor(s, m) {
    if (s.sleeping) return 'Tranquila';
    const e = s.energy, v = s.valence, aff = s.affinity, tr = s.trust;
    const timidaAte = Number(await DB.kv('shy_until_min', 0)) || 0;
    const ultConversa = await DB.kv('last_chat_min');
    const desde = ultConversa != null ? m - ultConversa : null;
    const ultHostil = Number(await DB.kv('last_hostile_min', -1e9));
    if (e <= 20) return 'Cansada';
    if (m < timidaAte) return 'Envergonhada';
    if (desde != null && desde > 2880 && aff >= 15 && v < 35) return 'Solitária';
    if (v <= -45) return 'Triste';
    if (v <= -20) return (m - ultHostil) < 360 ? 'Irritada' : 'Triste';
    if (v >= 45 && e >= 60) return 'Animada';
    if (v >= 25) return aff >= 40 ? 'Carinhosa' : 'Feliz';
    if (e <= 30) return 'Cansada';
    if (tr < 25) return 'Tímida';
    if (v < 0) return 'Ansiosa';
    return 'Tranquila';
  }

  /* ---------- simulação ---------- */
  async function passo(m, dt, eventos) {
    const t = hora(m), h = t.hd, di = t.di, antes = st.location + '|' + st.activity;
    st.energy = clamp(st.energy + (GASTO[st.activity] ?? (String(st.activity).startsWith('Encontro') ? -1.5 : -1)) * dt / 60);
    const base = 10 + st.affinity * 0.1 + (typeof VIDA !== 'undefined' ? VIDA.valenciaClima(m) : 0);
    st.valence += (base - st.valence) * (1 - Math.pow(0.5, dt / 1440));
    const wh = horaAcordar(di), noite = h >= 21 || h < wh;
    const enc = typeof AGENDA !== 'undefined' ? AGENDA.ativoEm(m) : null;
    if (enc && !st.sleeping) {
      // Encontro marcado: ela vai ao lugar combinado (mesmo se fosse hora de aula)
      st.location = enc.lugar ? enc.lugar[0].toUpperCase() + enc.lugar.slice(1) : 'Cidade'; st.activity = 'Encontro: ' + enc.atividade;
    } else if (st.sleeping) {
      if (!noite && (st.energy >= 70 || (h >= 6 && h < 12))) {
        Object.assign(st, { sleeping: 0, wake_min: m, dream_told: 0, location: 'Casa', activity: 'Acordando' });
      }
    } else if (h >= horaDormir(st.energy) || h < wh) {
      Object.assign(st, { sleeping: 1, location: 'Casa', activity: 'Dormindo', override_until: 0 });
      eventos.push(Math.max(0, h >= 12 ? di : di - 1));
    } else if (st.override_until > m) {
      // atividade escolhida por você continua por um tempo
    } else {
      let [loc, atv] = agenda(di, h);
      if (loc === 'Cidade' && typeof VIDA !== 'undefined' && VIDA.chove(m)) [loc, atv] = ['Casa', h >= 15 ? 'Assistindo anime' : 'Lendo'];   // chuva: fica em casa
      if (st.energy <= 8 && (atv === 'Passeando' || atv === 'Estudando')) [loc, atv] = ['Casa', 'Descansando'];
      st.location = loc; st.activity = atv;
    }
    st.mood = await calcularHumor(st, m);
    if (st.location + '|' + st.activity !== antes) await registrar(di, m, st.location, st.activity);
  }

  let avancando = null;
  /** Atualiza a Ana até agora (cobre também o tempo em que o app ficou fechado). */
  function avancar() { return avancando ||= _avancar().finally(() => { avancando = null; }); }
  async function _avancar() {
    const agora = minAbs();
    if (st.tick_min == null) {
      const t = hora(agora);
      if (t.hd >= 21 || t.hd < horaAcordar(t.di)) Object.assign(st, { location: 'Casa', activity: 'Dormindo', sleeping: 1 });
      else { const [l, a] = agenda(t.di, t.hd); Object.assign(st, { location: l, activity: a, sleeping: 0 }); }
      st.tick_min = agora; await registrar(t.di, agora, st.location, st.activity); await salvar(); return;
    }
    const gap = agora - st.tick_min;
    if (gap < 2) return;
    const step = gap <= 1440 ? 10 : 30, eventos = [];
    // Se o app ficou fechado por muito tempo, simula no máximo 30 dias do mundo.
    let m = Math.max(st.tick_min, agora - 30 * 1440);
    while (m < agora - 1e-9) { const dt = Math.min(step, agora - m); m += dt; await passo(m, dt, eventos); }
    st.tick_min = agora; st.energy = +st.energy.toFixed(2); st.valence = +st.valence.toFixed(2);
    await salvar();
    if (typeof AGENDA !== 'undefined') await AGENDA.tique();
    for (const dia of eventos.slice(-7)) TAREFAS.adicionar({ tipo: 'diario', dia, usarIA: (agora - (dia + 1) * 1440) <= 1440 });
    if (eventos.length) DIARIO.dormiu?.();
  }

  /* ---------- ganhos e perdas (com teto diário e retorno decrescente) ---------- */
  function zerarDia() {
    const d = hora().di;
    if (st.aff_day !== d) { st.aff_day = d; st.aff_gain = 0; st.trust_gain = 0; st.usados = {}; }
  }
  /** Aplica afinidade/confiança/energia. `chave` faz a mesma ação render menos se repetida no mesmo dia. */
  async function efeito(a = 0, t = 0, e = 0, chave = null) {
    zerarDia();
    const n = chave ? (st.usados[chave] = (st.usados[chave] || 0) + 1) : 1, k = 1 / n;
    let da = a * k, dt = t * k;
    if (da > 0) { da = Math.min(da * (1 - st.affinity / 120), Math.max(0, TETO_DIA.aff - st.aff_gain)); st.aff_gain += da; }
    if (dt > 0) { dt = Math.min(dt * (1 - st.trust / 130), Math.max(0, TETO_DIA.trust - st.trust_gain)); st.trust_gain += dt; }
    st.affinity = clamp(st.affinity + da); st.trust = clamp(st.trust + dt); st.energy = clamp(st.energy + e);
    if (a > 0 || t > 0) st.valence = clamp(st.valence + 3 * k, -100, 100);
    st.mood = await calcularHumor(st, minAbs());
    await salvar();
    return { da: +da.toFixed(1), dt: +dt.toFixed(1), teto: (a > 0 && da < 0.05) };
  }
  /** Resultado da análise de uma conversa (sentimento -2..2, carinho, hostil). */
  async function aplicarAnalise({ sentimento: s = 0, carinho = 0, hostil = 0 }) {
    const agora = minAbs();
    st.valence = clamp(st.valence + s * 7 + (carinho ? 3 : 0), -100, 100);
    if (s >= 1 || carinho) {
      await efeito(carinho ? 1.2 : 0.8, s >= 1 ? (carinho ? 0.8 : 0.5) : 0, 0);
      if (carinho && st.trust < 30) await DB.setKv('shy_until_min', agora + 90);
    }
    if (hostil || s <= -2) { await magoar(1.5, 2); }
    else if (s === -1) { st.affinity = clamp(st.affinity - 0.3); st.trust = clamp(st.trust - 0.5); }
    st.mood = await calcularHumor(st, agora); await salvar();
  }
  async function magoar(aff, tr, valencia = 0) {
    st.affinity = clamp(st.affinity - aff); st.trust = clamp(st.trust - tr); st.valence = clamp(st.valence - valencia, -100, 100);
    await DB.setKv('last_hostile_min', minAbs());
    st.mood = await calcularHumor(st, minAbs()); await salvar();
  }

  /* ---------- ações ---------- */
  const ACOES = { visit: ['Casa', 'Recebendo uma visita', 480], rest: ['Casa', 'Descansando', 240], walk: ['Cidade', 'Passeando', 360],
    study: ['Biblioteca', 'Estudando', 240], watch: ['Casa', 'Assistindo anime', 240], go_home: ['Casa', 'Voltando para casa', 90] };
  const NOME_ACAO = { visit: 'Recebendo uma visita', rest: 'Descansando', walk: 'Passeando', study: 'Estudando', watch: 'Assistindo anime', go_home: 'Voltando para casa' };
  async function acao(tipo) {
    await avancar();
    const t = hora(), m = t.abs;
    if (tipo === 'sleep') return dormir();
    if (st.sleeping) return { erro: 'A Ana está dormindo.' };
    if (st.activity === 'Aula') return { erro: 'A Ana está em aula agora. Espere o intervalo ou o fim do dia.' };
    if (tipo === 'visit' && st.affinity < 50) return { erro: 'A visita à casa dela é desbloqueada com afinidade 50.' };
    const a = ACOES[tipo]; if (!a) return { erro: 'Ação desconhecida' };
    Object.assign(st, { location: a[0], activity: a[1], override_until: m + a[2] });
    await registrar(t.di, m, a[0], a[1]); st.mood = await calcularHumor(st, m); await salvar();
    return { ok: true, msg: `Ana agora está: ${NOME_ACAO[tipo]}.` };
  }
  async function dormir(forcar = false) {
    await avancar();
    const t = hora(), h = t.hd;
    if (st.sleeping) return { ok: true, msg: 'A Ana já está dormindo.' };
    if (!forcar && !(h >= 20 || h < 6) && st.energy > 25) return { erro: 'Ainda não é hora de dormir e a Ana não está cansada.' };
    const dia = Math.max(0, h >= 12 ? t.di : t.di - 1);
    Object.assign(st, { sleeping: 1, activity: 'Dormindo', location: 'Casa', override_until: 0 });
    await registrar(dia, t.abs, 'Casa', 'Dormindo'); await salvar();
    TAREFAS.adicionar({ tipo: 'diario', dia, usarIA: true });
    return { ok: true, msg: 'A Ana foi dormir. O diário e o sonho serão escritos em breve.' };
  }
  async function acordar() {
    Object.assign(st, { sleeping: 0, activity: 'Acordando', location: 'Casa', energy: Math.min(100, st.energy + 45), dream_told: 0, wake_min: minAbs(), override_until: 0 });
    st.mood = await calcularHumor(st, minAbs()); await salvar();
  }
  /** Plano do dia, para a aba Rotina. */
  function plano() {
    const t = hora(), out = []; let antes = null;
    for (let q = 0; q < 48; q++) {
      const h = q / 2; const [l, a] = (h >= 21 || h < horaAcordar(t.di)) ? ['Casa', 'Dormindo'] : agenda(t.di, h);
      if (l + a !== antes) { out.push({ hora: `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`, atividade: a, local: l }); antes = l + a; }
    }
    return out;
  }
  /** Só para o modo de teste: muda valores direto. */
  async function ajustarTeste(campos) { Object.assign(st, campos); if (!('mood' in campos)) st.mood = await calcularHumor(st, minAbs()); await salvar(); }

  return { horaAcordar, iniciar, avancar, hora, ehNoite, minAbs, tsReal, estado: () => st, infoRelacao, fase, timidez, efeito, aplicarAnalise, magoar,
    acao, dormir, acordar, plano, ajustarTeste, salvar, clamp, mudarVelocidade, pausar, retomar, pausadoManual, marcarVisto, pular, proximo,
    velocidade: () => rel.mult, VELOCIDADES, pausado: () => !!rel.pausado_desde };
})();
