/* =====================================================================
   Agenda: encontros e compromissos marcados com a Ana.
   - Marcados pela conversa (a IA entende o plano e se a Ana aceitou) ou na aba Agenda.
   - A Ana decide conforme afinidade, confiança, humor, faltas e provas.
   - No horário, ela vai ao lugar. Se você aparece, a relação melhora; se fura, ela fica magoada.
   ===================================================================== */
'use strict';
const AGENDA = (() => {
  const DUR_PADRAO = 180;                  // minutos do mundo
  const SEMANA = { segunda: 0, terca: 1, quarta: 2, quinta: 3, sexta: 4, sabado: 5, domingo: 6 };
  let itens = [];                          // cache decifrado: {id, world_day, hora, dur, atividade, lugar, status, falta_aula, presente, origem, created}
  let aoMudar = () => {};
  const sem = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const rnd = seed => { const x = Math.sin(seed) * 10000; return x - Math.floor(x); };

  /* ---------- guardar (atividade e lugar vão criptografados em content) ---------- */
  const paraBanco = e => { const { atividade, lugar, ...resto } = e; return { ...resto, content: JSON.stringify({ atividade, lugar }) }; };
  const doBanco = r => { let d = {}; try { d = JSON.parse(r.content); } catch {} const { content, ...resto } = r; return { ...resto, atividade: d.atividade || 'Encontro', lugar: d.lugar || '' }; };
  async function carregar() { itens = (await DB.todos('agenda')).map(doBanco).sort((a, b) => inicio(a) - inicio(b)); }
  async function salvar(e) { if (e.id) await DB.put('agenda', paraBanco(e)); else e.id = await DB.add('agenda', paraBanco(e)); await carregar(); aoMudar(); return e; }

  /** "passear no parque" (sem repetir "em parque"). */
  const desc = e => e.atividade + (e.lugar && !sem(e.atividade).includes(sem(e.lugar)) ? ' (' + e.lugar + ')' : '');
  const inicio = e => e.world_day * 1440 + e.hora * 60;
  const fim = e => inicio(e) + (e.dur || DUR_PADRAO);
  const hhmm = h => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;
  function quando(e) {
    const t = MUNDO.hora(e.world_day * 1440), hoje = MUNDO.hora().di, d = e.world_day - hoje;
    const rel = d === 0 ? 'hoje' : d === 1 ? 'amanhã' : d > 1 && d < 7 ? t.diaSemana.toLowerCase() : `dia ${t.dia}/${String(t.mes).padStart(2, '0')}`;
    return `${rel} (${t.diaSemana}, dia ${t.dia}) às ${hhmm(e.hora)}`;
  }

  /* ---------- faculdade: provas e faltas ---------- */
  const temProva = di => di % 7 < 5 && rnd(di * 31 + 7) < 0.12;          // ~1 prova a cada 8 dias de aula
  const temAula = (di, h) => di % 7 < 5 && ((h >= 7 && h < 12) || (h >= 13 && h < 17));
  const sobrepoeAula = (di, h, dur) => { for (let m = 0; m < dur; m += 30) { const hh = h + m / 60; if (hh < 24 && temAula(di, hh)) return true; } return false; };
  const faltasSemana = di => itens.filter(e => e.falta_aula && ['aconteceu', 'furou'].includes(e.status) && e.world_day > di - 7 && e.world_day <= di).length;
  function provasProximas() {
    const hoje = MUNDO.hora().di, out = [];
    for (let d = hoje; d < hoje + 7; d++) if (temProva(d)) out.push(d);
    return out;
  }

  /* ---------- a Ana aceita? ---------- */
  /** Diz o quanto a Ana está disposta. Devolve {nivel: 'nao'|'hesita'|'sim', motivo}. */
  function disposicao(di, h, dur = DUR_PADRAO) {
    const st = MUNDO.estado(), aff = st.affinity, tr = st.trust, falta = sobrepoeAula(di, h, dur);
    if (h < 6 || h >= 23) return { nivel: 'nao', motivo: 'é tarde demais (ou cedo demais)', fala: 'esse horário é tarde demais pra mim', falta };
    if (st.mood === 'Irritada' || st.mood === 'Triste') return { nivel: 'nao', motivo: `você está ${st.mood.toLowerCase()} hoje`, fala: 'hoje eu não estou num dia bom', falta };
    if (falta) {
      if (temProva(di)) return { nivel: 'nao', motivo: 'nesse dia você tem PROVA na faculdade', fala: 'nesse dia eu tenho prova, não posso faltar de jeito nenhum', falta };
      const f = faltasSemana(di);
      if (f >= 2) return { nivel: 'nao', motivo: `você já faltou ${f} vezes nesta semana e está preocupada com as notas`, fala: `eu já faltei ${f} vezes essa semana... minhas notas vão cair`, falta };
      if (aff < 50 || tr < 40) return { nivel: 'nao', motivo: 'você é estudiosa e ainda não tem intimidade para faltar por alguém', fala: 'eu não costumo faltar aula... ainda não me sinto à vontade pra isso', falta };
      if (aff < 70 || tr < 55) return { nivel: 'hesita', motivo: 'faltar à aula te deixa culpada: só aceite se ele insistir com um bom motivo; senão sugira depois da aula', fala: 'faltar aula me deixa culpada... e se for depois da aula?', falta };
      return { nivel: 'sim', motivo: 'você fica tentada a faltar com ele, com um pouco de culpa', fala: '', falta };
    }
    const noite = h >= 20;
    if (aff < 20) return { nivel: 'nao', motivo: 'vocês ainda se conhecem pouco: você é tímida demais para sair', fala: 'a gente ainda se conhece pouco... fico sem jeito de sair assim', falta };
    if (aff < 45) return noite ? { nivel: 'nao', motivo: 'sair à noite com alguém que conhece pouco te deixa insegura', fala: 'sair à noite me deixa insegura... pode ser de dia?', falta }
      : { nivel: 'hesita', motivo: 'você aceita programas simples e de dia em lugares públicos (sorvete, parque, biblioteca, livraria)', fala: 'ainda fico meio sem jeito', falta };
    if (aff < 70) return { nivel: 'sim', motivo: 'você gosta da companhia dele e aceita a maioria dos programas', falta };
    return { nivel: 'sim', motivo: 'você adora passar tempo com ele', falta };
  }

  /** Texto para a IA: compromissos marcados e como decidir convites. */
  function textoPrompt() {
    const agora = MUNDO.minAbs(), t = MUNDO.hora();
    const prox = itens.filter(e => ['confirmado', 'acontecendo'].includes(e.status) && fim(e) > agora).slice(0, 5)
      .map(e => `- ${quando(e)}: ${desc(e)}${e.falta_aula ? ' (vai faltar à aula)' : ''}${e.status === 'acontecendo' ? ' — ACONTECENDO AGORA' : ''}`);
    const passados = itens.filter(e => ['aconteceu', 'furou'].includes(e.status) && e.world_day >= t.di - 3).slice(-3)
      .map(e => `- ${desc(e)}: ${e.status === 'aconteceu' ? 'vocês foram juntos' : 'ELE NÃO APARECEU (você ficou esperando)'}`);
    const provas = provasProximas().map(d => { const x = MUNDO.hora(d * 1440); return `${x.diaSemana} (dia ${x.dia})`; });
    const sair = disposicao(t.di, 15), faltar = disposicao(t.di % 7 < 5 ? t.di : t.di + (7 - t.di % 7), 9, 120);
    const p = [];
    if (prox.length) p.push('Compromissos marcados com o usuário (você lembra deles):\n' + prox.join('\n'));
    if (passados.length) p.push('Encontros recentes:\n' + passados.join('\n'));
    p.push(`Provas na faculdade nos próximos dias: ${provas.join(', ') || 'nenhuma'}.`);
    p.push(`CONVITES PARA SAIR: se ele te convidar para algum lugar, decida como a Ana decidiria. Hoje: ${sair.motivo}. ` +
      `FALTAR À FACULDADE: ${faltar.motivo}. Se aceitar, confirme claramente o dia e o horário; se recusar, diga com gentileza e, se quiser, sugira outro momento. ` +
      'Você pode mudar de ideia se ele insistir com bons argumentos, mas nunca falte em dia de prova.');
    return p.join('\n');
  }

  /* ---------- entender datas ---------- */
  function diaDe(texto, refDi) {
    const s = sem(texto).trim(); if (!s) return null;
    if (/depois de amanha/.test(s)) return refDi + 2;
    if (/amanha/.test(s)) return refDi + 1;
    if (/hoje|agora|mais tarde|hj/.test(s)) return refDi;
    if (/fim de semana|final de semana/.test(s)) { let d = refDi + 1; while (d % 7 !== 5) d++; return d; }
    for (const [nome, i] of Object.entries(SEMANA)) if (s.includes(nome)) { let d = refDi + 1; while (d % 7 !== i) d++; return d; }
    const m = s.match(/(\d{1,2})/);
    if (m) {
      const n = +m[1]; if (n < 1 || n > 30) return null;
      const t = MUNDO.hora(refDi * 1440), base = refDi - (t.dia - 1);           // primeiro dia deste mês
      return n >= t.dia ? base + n - 1 : base + 30 + n - 1;                     // já passou → mês que vem
    }
    return null;
  }
  function horaDe(texto) {
    const s = sem(texto); if (!s) return null;
    const m = s.match(/(\d{1,2})\s*(?:h|:|horas?)\s*(\d{2})?/) || s.match(/^(\d{1,2})$/);
    if (m) { let h = +m[1] + (m[2] ? +m[2] / 60 : 0); if (/tarde|noite/.test(s) && h < 12) h += 12; return h < 24 ? h : null; }
    if (/manha/.test(s)) return 10; if (/almoco/.test(s)) return 12; if (/tarde/.test(s)) return 15; if (/noite/.test(s)) return 19.5;
    return null;
  }

  /* ---------- marcar ---------- */
  /** Um compromisso confirmado no mesmo dia é tratado como o mesmo plano (ex.: mudar o horário). */
  function existeParecido(di) { return itens.find(e => e.world_day === di && e.status === 'confirmado'); }
  /** Plano vindo da análise da conversa: {dia, hora, lugar, atividade, ana_aceitou}. */
  async function doChat(plano) {
    if (!plano || typeof plano !== 'object') return null;
    const hoje = MUNDO.hora().di, di = diaDe(String(plano.dia ?? ''), hoje);
    if (di == null || di < hoje) return null;
    let h = horaDe(String(plano.hora ?? '')); const falta0 = !!+plano.falta_aula;
    if (h == null) h = falta0 ? 9 : 15;
    if (di === hoje && di * 1440 + h * 60 < MUNDO.minAbs()) return null;
    const atividade = String(plano.atividade || 'Sair juntos').slice(0, 80), lugar = String(plano.lugar || '').slice(0, 60);
    const aceitou = plano.ana_aceitou === 1 || plano.ana_aceitou === true || plano.ana_aceitou === '1';
    const recusou = plano.ana_aceitou === 0 || plano.ana_aceitou === false || plano.ana_aceitou === '0';
    if (!aceitou && !recusou) return null;                                   // ainda conversando sobre isso
    const ja = existeParecido(di);
    if (ja) { if (aceitou) { Object.assign(ja, { hora: h, atividade, lugar: lugar || ja.lugar, status: 'confirmado' }); return salvar(ja); } return null; }
    const e = { world_day: di, hora: h, dur: DUR_PADRAO, atividade, lugar, status: aceitou ? 'confirmado' : 'recusado', falta_aula: sobrepoeAula(di, h, DUR_PADRAO) || falta0, presente: false, origem: 'conversa', created: Date.now() / 1000 };
    await salvar(e);
    TELAS.toast(aceitou ? `📅 Marcado: ${e.atividade} — ${quando(e)}` : '📅 A Ana recusou o convite');
    return e;
  }
  /** Marcado na aba Agenda (sem IA): a Ana decide pelas regras. Devolve {e, resposta}. */
  async function marcar(di, h, atividade, lugar) {
    DB.marcarAlterado();
    const d = disposicao(di, h);
    let aceita = d.nivel === 'sim' || (d.nivel === 'hesita' && Math.random() < 0.45);
    const e = { world_day: di, hora: h, dur: DUR_PADRAO, atividade: atividade || 'Sair juntos', lugar: lugar || '', status: aceita ? 'confirmado' : 'recusado', falta_aula: d.falta, presente: false, origem: 'agenda', created: Date.now() / 1000 };
    await salvar(e);
    const resposta = aceita
      ? (d.falta ? '*Ana morde o lábio, pensando na aula.* ...Tá bom. Só dessa vez, hein? (Espero que ninguém da turma descubra.)' : d.nivel === 'hesita' ? '*Ana pensa um pouco e sorri tímida.* ...Tá. Pode ser. Eu vou.' : '*Os olhos de Ana brilham.* Sim! Vou marcar aqui pra não esquecer.')
      : `*Ana abaixa os olhos.* Desculpa... ${(d.fala || 'hoje não dá').replace(/[?.!]$/, m => m)}${/[?.!]$/.test(d.fala || '') ? '' : '.'} Quem sabe outro dia?`;
    await MEMORIA.evento(aceita ? `Combinamos: ${desc(e)}, ${quando(e)}.` : `O usuário convidou a Ana para ${e.atividade} (${quando(e)}) e ela recusou.`);
    return { e, resposta, aceita };
  }
  async function cancelar(id, porQuem = 'usuario') {
    const e = itens.find(x => x.id === id); if (!e || !['confirmado', 'acontecendo'].includes(e.status)) return;
    const emCima = inicio(e) - MUNDO.minAbs() < 180;          // menos de 3 h antes
    e.status = 'cancelado'; await salvar(e);
    if (porQuem === 'usuario') {
      if (emCima) await MUNDO.magoar(1, 1, 10);
      await MEMORIA.evento(`O usuário cancelou o encontro: ${e.atividade}${emCima ? ' (em cima da hora)' : ''}.`);
    }
  }
  /** Pela conversa: "vamos cancelar" cancela o próximo compromisso. */
  async function cancelarProximo() { const e = itens.find(x => x.status === 'confirmado' && fim(x) > MUNDO.minAbs()); if (e) { await cancelar(e.id); TELAS.toast(`📅 Cancelado: ${e.atividade}`); } }

  /* ---------- acontecer ---------- */
  /** Compromisso acontecendo no minuto m (usado pela rotina). */
  const ativoEm = m => itens.find(e => ['confirmado', 'acontecendo'].includes(e.status) && m >= inicio(e) && m < fim(e)) || null;
  const ativo = () => itens.find(e => e.status === 'acontecendo') || null;
  /** Chamado depois de cada avanço do relógio: começa e termina encontros. */
  async function tique() {
    const m = MUNDO.minAbs(); let mudou = false;
    for (const e of itens) {
      if (e.status === 'confirmado' && m >= inicio(e) && m < fim(e)) {
        if (MUNDO.estado().sleeping) {   // ela pegou no sono antes: ninguém é culpado
          e.status = 'cancelado'; await salvar(e); mudou = true;
          await MEMORIA.evento(`A Ana acabou dormindo antes do encontro (${e.atividade}).`); continue;
        }
        e.status = 'acontecendo'; await salvar(e); mudou = true;
        TELAS.toast(`📅 Está na hora: ${desc(e)}! A Ana está te esperando.`);
        CASA.chamarEncontro?.(e);
      }
      if (['confirmado', 'acontecendo'].includes(e.status) && m >= fim(e)) { await terminar(e); mudou = true; }
    }
    return mudou;
  }
  async function chegar() {
    const e = ativo(); if (!e || e.presente) return e;
    e.presente = true; await salvar(e);
    await MEMORIA.evento(`O usuário chegou para o encontro: ${desc(e)}${e.falta_aula ? ' (a Ana faltou à aula para isso)' : ''}.`);
    return e;
  }
  async function terminar(e, cedo = false) {
    if (e.presente) {
      e.status = 'aconteceu';
      await MUNDO.efeito(3, 2.5, -4, 'encontro_' + e.id);
      await MEMORIA.evento(`Encontro com o usuário: ${desc(e)}${e.falta_aula ? ', faltando à aula' : ''}. Foi especial.`);
      await MEMORIA.adicionar('ana', 'acontecimento', `Fui com o usuário: ${desc(e)} (${MUNDO.hora(e.world_day * 1440).diaSemana}).`, 'permanente', 2, 'auto');
    } else {
      e.status = 'furou';
      await MUNDO.magoar(3, 4, 30);
      await MEMORIA.evento(`O usuário NÃO apareceu no encontro marcado (${desc(e)}). A Ana ficou esperando sozinha.`);
      await MEMORIA.adicionar('ana', 'relacionamento', `O usuário me deixou esperando e não apareceu: ${e.atividade} (${MUNDO.hora(e.world_day * 1440).diaSemana}).`, 'permanente', 3, 'auto');
      TELAS.toast('💔 Você não apareceu no encontro. A Ana ficou esperando…');
    }
    e.fim_real = cedo ? MUNDO.minAbs() : null; await salvar(e);
    if (MUNDO.estado().activity.startsWith('Encontro')) { MUNDO.estado().override_until = 0; await MUNDO.salvar(); }
  }
  async function encerrarAgora() { const e = ativo(); if (e) { e.dur = Math.max(30, Math.round(MUNDO.minAbs() - inicio(e))); await terminar(e, true); } }

  return { carregar, textoPrompt, disposicao, doChat, marcar, cancelar, cancelarProximo, ativoEm, ativo, tique, chegar, encerrarAgora,
    lista: () => itens, desc, quando, hhmm, temProva, faltasSemana, sobrepoeAula, diaDe, aoMudar: fn => { aoMudar = fn; } };
})();
