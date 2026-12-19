/* =====================================================================
   Notificações: avisam quando a Ana manda mensagem.
   - PC: aviso do sistema quando a janela não está em foco.
   - Celular: na hora (app em segundo plano) e, ao sair do app, deixa
     agendadas as próximas mensagens dela (bom dia, boa noite, saudade,
     lembrete de encontro). Quando você volta, elas aparecem na conversa.
   ===================================================================== */
'use strict';
const NOTIF = (() => {
  const nativo = () => !!window.Capacitor?.isNativePlatform?.();
  const plugin = () => window.Capacitor?.Plugins?.LocalNotifications || window.Capacitor?.registerPlugin?.('LocalNotifications');
  const ligadas = () => CONFIG.get('notificacoes') !== false;
  const longe = () => document.hidden || !document.hasFocus();
  const curto = t => { t = String(t).replace(/\s+/g, ' ').trim(); return t.length > 160 ? t.slice(0, 157) + '…' : t; };
  let proxId = 1;

  async function iniciar() {
    if (nativo()) {
      try {
        const p = plugin(); const s = await p.checkPermissions();
        if (s.display !== 'granted' && ligadas()) await p.requestPermissions();
      } catch (e) { console.warn('Notificações indisponíveis:', e); }
      await voltou();
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) saiu(); else voltou(); });
    window.anaNativo?.aoAbrirConversa?.(() => TELAS.irPara('conversa'));
  }

  /** Aviso imediato (se você não está olhando o app). */
  async function agora(txt) {
    if (!ligadas() || !longe()) return;
    try {
      if (nativo()) {
        await plugin().schedule({ notifications: [{ id: 900000 + (proxId++ % 90000), title: NOME.atual() + ' 💜', body: NOME.aplicar(curto(txt)), smallIcon: 'ic_stat_ana', iconColor: '#9B6BFF' }] });
      } else if (window.anaNativo?.notificar) {
        window.anaNativo.notificar({ titulo: NOME.atual() + ' 💜', texto: NOME.aplicar(curto(txt)) });
      } else if ('Notification' in window) {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission !== 'granted') return;
        const n = new Notification('Ana 💜', { body: NOME.aplicar(curto(txt)), icon: 'img/icone.png' });
        n.onclick = () => { window.anaNativo?.focar?.(); window.focus(); TELAS.irPara('conversa'); n.close(); };
      }
    } catch (e) { console.warn('Notificação falhou:', e); }
  }

  /* ---------- celular: agenda as próximas mensagens dela ---------- */
  const um = l => l[Math.floor(Math.random() * l.length)];
  /** Lista do que ela mandaria nas próximas horas (com o app fechado). */
  async function planejar() {
    const st = MUNDO.estado(), mult = MUNDO.velocidade();
    if (MUNDO.pausado() || CONFIG.get('tempo_fechado') === false || CONFIG.get('iniciativa') === false || st.affinity < 20) return [];
    const m0 = MUNDO.minAbs(), fim = m0 + 18 * 3600 * mult / 60, F = VIDA.FALAS, cand = [];
    const [ult] = await DB.ultimos('messages', 1);
    for (let di = Math.floor(m0 / 1440); di * 1440 < fim; di++) {
      const acorda = di * 1440 + MUNDO.horaAcordar(di) * 60 + 25;
      const chuva = VIDA.clima(acorda).molhado;
      cand.push({ m: acorda, k: 'bomdia', texto: um(chuva ? F.bomdia_chuva : F.bomdia) });
      if (st.affinity >= 30) cand.push({ m: di * 1440 + 21.6 * 60, k: 'boanoite', texto: um(F.boanoite) });
      if (st.affinity >= 30 && di % 7 < 5) cand.push({ m: di * 1440 + 17.4 * 60, k: 'fimaula', texto: um(F.fimaula) });
      for (const e of AGENDA.lista()) if (e.status === 'confirmado' && e.world_day === di && e.hora >= 4)
        cand.push({ m: di * 1440 + (e.hora - 2) * 60, k: 'lembrete', texto: um(F.lembrete).replace('{e}', AGENDA.desc(e) + ' às ' + AGENDA.hhmm(e.hora)) });
    }
    if (ult && ult.world_min != null && !(await DB.kv('saudade_' + ult.id))) cand.push({ m: ult.world_min + 2160, k: 'saudade', texto: um(F.saudade), ultId: ult.id });
    // Só no futuro, de dia (8h–22h no seu relógio), no máximo 4 e com 3 horas reais entre uma e outra.
    const lista = []; let ultimoTs = Date.now() / 1000 + 20 * 60;
    for (const c of cand.filter(c => c.m > m0 && c.m < fim).sort((a, b) => a.m - b.m)) {
      const ts = MUNDO.tsReal(c.m), h = new Date(ts * 1000).getHours();
      if (h < 8 || h >= 22 || ts - ultimoTs < 3 * 3600 && lista.length) continue;
      if (ts < ultimoTs || lista.some(x => x.k === c.k)) continue;            // sem repetir o mesmo tipo
      lista.push({ ...c, ts, id: 1000 + lista.length }); ultimoTs = ts;
      if (lista.length >= 4) break;
    }
    return lista;
  }
  async function saiu() {
    if (!nativo() || !ligadas() || !document.getElementById('bloqueio').classList.contains('oculto')) return;
    try {
      await cancelarAgendadas();
      const lista = await planejar(); if (!lista.length) return;
      await plugin().schedule({ notifications: lista.map(n => ({ id: n.id, title: NOME.atual() + ' 💜', body: NOME.aplicar(curto(n.texto)), schedule: { at: new Date(n.ts * 1000), allowWhileIdle: true }, smallIcon: 'ic_stat_ana', iconColor: '#9B6BFF' })) });
      await DB.setKv('notif_agendadas', lista);
    } catch (e) { console.warn('Agendar notificações falhou:', e); }
  }
  /** Cancela só as que ainda NÃO chegaram (as que já chegaram ficam na barra do celular). */
  async function cancelarAgendadas() {
    const agoraS = Date.now() / 1000, l = ((await DB.kv('notif_agendadas', [])) || []).filter(n => n.ts > agoraS);
    if (l.length) { try { await plugin().cancel({ notifications: l.map(n => ({ id: n.id })) }); } catch {} }
  }
  /** Voltou ao app: o que já foi avisado vira mensagem dela na conversa; o resto é cancelado. */
  async function voltou() {
    if (!nativo() || !DB.temCripto()) return;
    const l = (await DB.kv('notif_agendadas', [])) || []; if (!l.length) return;
    await cancelarAgendadas(); await DB.setKv('notif_agendadas', []);
    const agoraS = Date.now() / 1000, ini = (await DB.kv('iniciativa', null)) || {}, diHoje = MUNDO.hora().di;
    let novas = 0;
    for (const n of l.filter(n => n.ts <= agoraS)) {
      await DB.add('messages', { role: 'assistant', content: n.texto, created: n.ts, world_min: n.m, world_day: Math.floor(n.m / 1440), iniciativa: 1 });
      if (n.ultId) await DB.setKv('saudade_' + n.ultId, true);
      if (Math.floor(n.m / 1440) === diHoje && ini.di === diHoje) { ini.feitos = ini.feitos || {}; ini.feitos[n.k] = 1; ini.qtd = (ini.qtd || 0) + 1; ini.ultimo = n.m; }
      novas++;
    }
    if (novas) { await DB.setKv('iniciativa', ini); TELAS.recarregarConversa?.(); TELAS.toast(`💬 ${novas} mensagem(ns) da Ana`); }
  }

  return { iniciar, agora, planejar, saiu, voltou };
})();
