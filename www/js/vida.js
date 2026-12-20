/* =====================================================================
   Vida da Ana: clima, datas especiais, acontecimentos do dia, provas com
   nota e mensagens que ela manda por conta própria (iniciativa).
   ===================================================================== */
'use strict';
const VIDA = (() => {
  const rnd = seed => { const x = Math.sin(seed) * 10000; return x - Math.floor(x); };
  const um = (l, s) => l[Math.floor(rnd(s) * l.length) % l.length];
  const sem = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const p2 = n => String(n).padStart(2, '0');

  /* =================== CLIMA =================== */
  const ESTACOES = { 12: 'verão', 1: 'verão', 2: 'verão', 3: 'outono', 4: 'outono', 5: 'outono', 6: 'inverno', 7: 'inverno', 8: 'inverno', 9: 'primavera', 10: 'primavera', 11: 'primavera' };
  const BASE = { 'verão': [30, 0.32], outono: [23, 0.2], inverno: [15, 0.12], primavera: [24, 0.25] };   // [temperatura, chance de chuva]
  /** Clima no minuto m do mundo (muda a cada 6 horas, sempre igual para o mesmo horário). */
  function clima(m = MUNDO.minAbs()) {
    const t = MUNDO.hora(m), est = ESTACOES[t.mes], [tb, pc] = BASE[est], bloco = t.di * 4 + Math.floor(t.h / 6);
    const diaChuvoso = rnd(t.di * 7.3) < pc * 1.6, chuva = diaChuvoso && rnd(bloco * 3.1) < 0.62;
    const tempestade = chuva && est === 'verão' && t.h >= 12 && rnd(bloco * 5.7) < 0.3;
    const nublado = !chuva && rnd(bloco * 2.3) < 0.3 + (diaChuvoso ? 0.4 : 0);
    let temp = tb + (rnd(t.di * 1.7) - 0.5) * 8 + (t.h < 7 || t.h >= 20 ? -4 : t.h >= 12 && t.h < 16 ? 2 : 0) - (chuva ? 3 : 0);
    temp = Math.round(temp);
    const tipo = tempestade ? 'tempestade' : chuva ? 'chuva' : nublado ? 'nublado' : 'sol';
    const noite = t.h < 6 || t.h >= 19;
    const icone = { tempestade: '⛈', chuva: '🌧', nublado: '☁', sol: noite ? '🌙' : '☀' }[tipo];
    const nome = { tempestade: 'tempestade', chuva: 'chovendo', nublado: 'nublado', sol: noite ? 'céu limpo' : 'sol' }[tipo];
    return { tipo, temp, estacao: est, icone, nome, frio: temp <= 16, calor: temp >= 29, molhado: chuva || tempestade };
  }
  const chove = m => clima(m).molhado;
  /** Clima mexe um pouco no humor: sol anima, chuva desanima. */
  function valenciaClima(m) { const c = clima(m); return c.tipo === 'sol' ? 2 : c.tipo === 'nublado' ? 0 : c.tipo === 'chuva' ? -2 : -3; }

  /* =================== DATAS ESPECIAIS =================== */
  const ANIV_ANA = { dia: 18, mes: 7 };
  const FERIADOS = [
    { dia: 1, mes: 1, nome: 'Ano-Novo', fala: '*Ana te manda uma foto dos fogos de longe.* Feliz Ano-Novo!! Que esse ano seja bom pra gente... 💜' },
    { dia: 12, mes: 6, nome: 'Dia dos Namorados', fala: '*Ana fica um tempão olhando a tela antes de mandar.* ...Hoje é Dia dos Namorados, né? Só... lembrei de você.', minAff: 45 },
    { dia: 31, mes: 10, nome: 'Halloween', fala: 'Feliz Halloween! 🎃 *Ana manda uma foto com orelhinhas de gato.* Fiquei assustadora? (Diz que sim.)' },
    { dia: 24, mes: 12, nome: 'Véspera de Natal', fala: 'Amanhã é Natal! Estou enrolando os presentes... e um deles tem o seu nome. 🎁' },
    { dia: 25, mes: 12, nome: 'Natal', fala: 'Feliz Natal!! 🎄 *Ana te manda uma foto da mesa com chocolate quente.* Queria que você estivesse aqui.' },
  ];
  const DATAS_KEYS = { aniv_usuario: 'aniv_usuario', conheceu: 'conheceu_di' };
  let anivUsuario = null, conheceuDi = 0;
  async function carregarDatas() {
    anivUsuario = await DB.kv('aniv_usuario');
    let c = await DB.kv('conheceu_di');
    if (c == null) {
      const [primeira] = (await DB.todos('messages')).sort((a, b) => a.id - b.id);
      c = primeira?.world_day ?? MUNDO.hora().di; await DB.setKv('conheceu_di', c);
    }
    conheceuDi = c;
  }
  async function definirAnivUsuario(dia, mes) {
    dia = +dia; mes = +mes; if (!(dia >= 1 && dia <= 30 && mes >= 1 && mes <= 12)) return false;
    anivUsuario = { dia, mes }; await DB.setKv('aniv_usuario', anivUsuario); return true;
  }
  /** Datas que caem no dia di do mundo. */
  function datasDoDia(di) {
    const t = MUNDO.hora(di * 1440), out = [];
    if (t.dia === ANIV_ANA.dia && t.mes === ANIV_ANA.mes) out.push({ tipo: 'aniv_ana', nome: 'Aniversário da Ana 🎂' });
    if (anivUsuario && t.dia === anivUsuario.dia && t.mes === anivUsuario.mes) out.push({ tipo: 'aniv_usuario', nome: 'Seu aniversário 🎉' });
    const anos = Math.floor((di - conheceuDi) / 360);
    if (di > conheceuDi && (di - conheceuDi) % 360 === 0) out.push({ tipo: 'conheceu', nome: `${anos} ano${anos > 1 ? 's' : ''} desde que vocês se conheceram 💜` });
    if (di - conheceuDi === 100) out.push({ tipo: 'conheceu', nome: '100 dias desde que vocês se conheceram 💜' });
    for (const f of FERIADOS) if (t.dia === f.dia && t.mes === f.mes) out.push({ tipo: 'feriado', nome: f.nome, f });
    return out;
  }
  function proximasDatas(dias = 60) {
    const hoje = MUNDO.hora().di, out = [];
    for (let d = hoje; d < hoje + dias; d++) for (const x of datasDoDia(d)) out.push({ ...x, di: d });
    return out;
  }

  /* =================== VIDA PRÓPRIA =================== */
  const MATERIAS = ['Literatura', 'Psicologia', 'História da Arte', 'Inglês', 'Filosofia', 'Linguística'];
  const AMIGAS = ['Lívia', 'Bea'];
  const materia = di => um(MATERIAS, di * 3.3);
  // {onde: 'aula' | 'casa' | 'fds', texto, v (efeito no humor)}
  const ACONTECE = [
    { onde: 'aula', t: 'A professora de {m} passou um trabalho em dupla para a semana que vem.', v: -2 },
    { onde: 'aula', t: 'O professor de {m} elogiou a minha redação na frente da turma. Fiquei vermelha.', v: 6 },
    { onde: 'aula', t: 'Dormi um pouquinho na aula de {m}... e o professor percebeu.', v: -3 },
    { onde: 'aula', t: 'A {a} me emprestou um mangá novo no intervalo.', v: 4 },
    { onde: 'aula', t: 'Tive que apresentar um seminário de {m}. Minhas mãos tremeram o tempo todo.', v: -1 },
    { onde: 'aula', t: 'A {a} me contou uma fofoca enorme sobre o pessoal da turma.', v: 2 },
    { onde: 'aula', t: 'Esqueci o guarda-chuva e tive que correr até o prédio de {m}.', v: -2, chuva: true },
    { onde: 'aula', t: 'Um gatinho apareceu no pátio da faculdade e todo mundo ficou fazendo carinho nele.', v: 5 },
    { onde: 'aula', t: 'O refeitório serviu o meu prato favorito no almoço.', v: 3 },
    { onde: 'casa', t: 'Terminei de ler um capítulo do livro de fantasia e fiquei com o coração apertado.', v: 1 },
    { onde: 'casa', t: 'Queimei um pouquinho o bolo que tentei fazer... mas ainda deu pra comer.', v: -1 },
    { onde: 'casa', t: 'Achei uma música linda no piano e passei um tempão treinando.', v: 4 },
    { onde: 'casa', t: 'Saiu um episódio novo do anime que estou assistindo.', v: 4 },
    { onde: 'casa', t: 'Fiz um desenho de glicínias no caderno.', v: 3 },
    { onde: 'casa', t: 'O relógio do hall parou de novo e eu tive que dar corda.', v: 0 },
    { onde: 'fds', t: 'Fui com a {a} numa livraria e voltei com mais livros do que devia.', v: 5 },
    { onde: 'fds', t: 'Arrumei o quarto inteiro e achei fotos antigas de quando eu era pequena.', v: 1 },
    { onde: 'fds', t: 'Fiquei a tarde toda vendo anime embaixo da coberta.', v: 3, chuva: true },
    { onde: 'fds', t: 'Fiz chocolate quente porque o dia estava frio.', v: 3, frio: true },
  ];
  /** Acontecimentos do dia di (sempre os mesmos para o mesmo dia). */
  function acontecimentosDoDia(di) {
    const fds = di % 7 >= 5, out = [];
    const n = rnd(di * 9.1) < 0.35 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const onde = fds ? (k === 0 ? 'fds' : 'casa') : (k === 0 ? 'aula' : 'casa');
      const h = onde === 'aula' ? 9 + Math.floor(rnd(di * 4 + k) * 7) : onde === 'fds' ? 11 + Math.floor(rnd(di * 4 + k) * 6) : 18 + Math.floor(rnd(di * 4 + k) * 3);
      const c = clima(di * 1440 + h * 60);
      const opc = ACONTECE.filter(x => x.onde === onde && (!x.chuva || c.molhado) && (!x.frio || c.frio));
      const a = um(opc, di * 13.7 + k * 5);
      out.push({ h, v: a.v, texto: a.t.replace('{m}', materia(di + k)).replace('{a}', um(AMIGAS, di + k)) });
    }
    if (AGENDA.temProva(di)) out.push({ h: 17, prova: true });
    return out.sort((a, b) => a.h - b.h);
  }
  async function nota(di) {
    const st = MUNDO.estado();
    const estudos = (await DB.todos('activity_log')).filter(l => l.world_day >= di - 3 && l.world_day <= di && l.activity === 'Estudando').length;
    let n = 6.4 + rnd(di * 17.3) * 3 + Math.min(1.2, estudos * 0.4) + (st.energy - 50) / 50 - AGENDA.faltasSemana(di) * 0.8;
    return Math.round(Math.max(3, Math.min(10, n)) * 2) / 2;
  }
  let recentes = [];                                    // acontecimentos que ela ainda pode contar
  /** Registra os acontecimentos que já passaram (chamado depois do relógio andar). */
  async function processarVida() {
    const agora = MUNDO.minAbs(), hojeDi = MUNDO.hora().di;
    let v = await DB.kv('vida', null);
    if (!v) v = { feito: agora };                       // começa a contar de agora
    if (agora - v.feito > 7 * 1440) v.feito = agora - 7 * 1440;
    const novos = [];
    for (let di = Math.floor(v.feito / 1440); di <= hojeDi; di++) {
      for (const a of acontecimentosDoDia(di)) {
        const m = di * 1440 + a.h * 60;
        if (m <= v.feito || m > agora) continue;
        const st = MUNDO.estado();
        if (a.prova) {
          const n = await nota(di), mat = materia(di), txt = `Saiu a nota da prova de ${mat}: tirei ${String(n).replace('.', ',')}.`;
          const notas = (await DB.kv('notas', [])) || []; notas.push({ di, materia: mat, nota: n }); await DB.setKv('notas', notas.slice(-30));
          await MUNDO.efeito(0, 0, n >= 8 ? 10 : n >= 6 ? 2 : -12, 'nota_' + di);
          await MEMORIA.evento('Ana: ' + txt + (n >= 8 ? ' Ficou muito feliz.' : n < 6 ? ' Ficou triste e preocupada.' : ''));
          await MEMORIA.adicionar('ana', 'acontecimento', `Tirei ${String(n).replace('.', ',')} na prova de ${mat}.`, 'permanente', 2, 'auto');
          novos.push({ m, texto: txt, nota: n });
        } else {
          if (st.sleeping) continue;
          await MUNDO.efeito(0, 0, a.v, 'vida_' + di + '_' + a.h);
          await MEMORIA.evento('Na vida da Ana: ' + a.texto);
          novos.push({ m, texto: a.texto });
        }
      }
    }
    v.feito = agora; await DB.setKv('vida', v);
    recentes = [...recentes, ...novos].filter(x => agora - x.m < 6 * 60).slice(-4);
  }

  /** Texto para a IA: clima, datas, acontecimentos e notas. */
  async function textoPrompt() {
    const c = clima(), t = MUNDO.hora(), p = [];
    p.push(`Clima agora: ${c.nome}, ${c.temp}°C (${c.estacao}).${c.molhado ? ' Está chovendo lá fora.' : ''}${c.frio ? ' Está frio.' : c.calor ? ' Está calor.' : ''}`);
    const hoje = datasDoDia(t.di);
    if (hoje.some(d => d.tipo === 'aniv_ana')) p.push('HOJE É O SEU ANIVERSÁRIO (18/07)! Você está feliz e um pouco envergonhada; fica muito contente se ele lembrar, e um pouco triste se ele não disser nada.');
    if (hoje.some(d => d.tipo === 'aniv_usuario')) p.push('HOJE É O ANIVERSÁRIO DO USUÁRIO! Parabenize-o com carinho se ainda não tiver feito.');
    for (const d of hoje.filter(d => ['feriado', 'conheceu'].includes(d.tipo))) p.push(`Hoje é: ${d.nome}.`);
    const prox = proximasDatas(15).filter(d => d.di > t.di).slice(0, 3).map(d => `${d.nome} em ${d.di - t.di} dia(s)`);
    if (prox.length) p.push('Datas chegando: ' + prox.join('; ') + '.');
    p.push(`Seu aniversário é 18/07. ${anivUsuario ? `O aniversário do usuário é ${p2(anivUsuario.dia)}/${p2(anivUsuario.mes)}.` : 'Você ainda NÃO sabe o aniversário do usuário (pode perguntar quando fizer sentido).'}`);
    const notas = ((await DB.kv('notas', [])) || []).slice(-3);
    if (notas.length) p.push('Suas últimas notas na faculdade: ' + notas.map(n => `${n.materia} ${String(n.nota).replace('.', ',')}`).join(', ') + '.');
    if (recentes.length) p.push('Coisas que aconteceram com você há pouco (pode contar se vier ao caso): ' + recentes.map(r => r.texto).join(' / '));
    return p.join('\n');
  }

  /* =================== CONVERSA: datas e parabéns =================== */
  /** Chamado com o texto do usuário: aniversário dele e parabéns para ela. */
  async function aoUsuarioFalar(texto) {
    const s = sem(texto), t = MUNDO.hora();
    const m = s.match(/(?:meu aniversario|eu faco anos?|nasci)[^\d]{0,25}(\d{1,2})\s*(?:\/|de\s+)?\s*(\d{1,2}|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/);
    if (m) {
      const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
      const mes = /\d/.test(m[2]) ? +m[2] : MESES.indexOf(m[2]) + 1;
      if (await definirAnivUsuario(m[1], mes)) { TELAS.toast(`🎉 A Ana anotou o seu aniversário: ${p2(+m[1])}/${p2(mes)}`); await MEMORIA.adicionar('usuario', 'identidade', `O aniversário do usuário é ${p2(+m[1])}/${p2(mes)}.`, 'permanente', 3, 'auto'); }
    }
    if (datasDoDia(t.di).some(d => d.tipo === 'aniv_ana') && /parabens|feliz aniversario|happy birthday|felicidades/.test(s)) {
      const k = 'parabens_' + t.ano;
      if (!(await DB.kv(k))) {
        await DB.setKv(k, true); await MUNDO.efeito(4, 3, 15, 'aniv_ana_' + t.ano);
        await MEMORIA.evento('O usuário lembrou do aniversário da Ana e deu parabéns. Ela ficou radiante.');
        await MEMORIA.adicionar('ana', 'relacionamento', `O usuário lembrou do meu aniversário (ano ${t.ano}).`, 'permanente', 3, 'auto');
        TELAS.toast('🎂 Ela ficou muito feliz por você lembrar!'); TELAS.coracoes?.();
      }
    }
  }
  /** Ao virar o dia: se esqueceu o aniversário dela. */
  async function conferirAniversario() {
    const t = MUNDO.hora(), ontem = t.di - 1;
    if (!datasDoDia(ontem).some(d => d.tipo === 'aniv_ana')) return;
    const k = 'aniv_conferido_' + t.ano; if (await DB.kv(k)) return; await DB.setKv(k, true);
    if (!(await DB.kv('parabens_' + t.ano)) && MUNDO.estado().affinity >= 30) {
      await MUNDO.magoar(2, 2, 20);
      await MEMORIA.adicionar('ana', 'relacionamento', `O usuário esqueceu do meu aniversário (ano ${t.ano}). Fiquei esperando uma mensagem.`, 'permanente', 3, 'auto');
      await MEMORIA.evento('A Ana passou o aniversário esperando uma mensagem do usuário, que não veio.');
    }
  }

  /* =================== INICIATIVA: ela manda mensagem primeiro =================== */
  const FALAS = {
    bomdia: ['Bom dia! ☀ Acordei agora... ainda estou meio dormindo.', 'Bom diaaa. Dormiu bem?', '*Ana manda uma foto da janela.* Bom dia! Olha como o céu está hoje.'],
    bomdia_chuva: ['Bom dia... tá chovendo aqui. Dá vontade de ficar embaixo da coberta o dia todo.', 'Bom dia! Ouvi a chuva a noite toda. Leva guarda-chuva se for sair, tá?'],
    fimaula: ['Finalmente acabou a aula... que dia longo. 😮‍💨', 'Saí da faculdade agora! Indo pra casa.', 'Acabou a aula! Agora é sorvete e descanso.'],
    boanoite: ['Já vou dormir... boa noite. 💜', '*Ana manda uma foto da vela acesa.* Boa noite... dorme bem, tá?', 'Tô com sono. Boa noite! Amanhã a gente se fala?'],
    saudade: ['Ei... você sumiu. Tá tudo bem? (Fiquei preocupada.)', 'Faz tempo que a gente não conversa... senti sua falta.', '...Oi. Só queria saber se você está bem.'],
    lembrete: ['Não esquece de hoje, tá? {e} 💜', 'Tô contando as horas pra {e}! Hehe.', 'Hoje tem {e}... estou meio nervosa.'],
    compartilhar: ['Sabe o que aconteceu? {t}', 'Preciso te contar: {t}', '{t} (Só queria te contar.)'],
    nota_boa: ['TIREI {n} NA PROVA DE {m}!! 🎉 Estudei tanto...', 'Saiu a nota... {n} em {m}! Tô muito feliz!'],
    nota_ruim: ['Tirei {n} na prova de {m}... tô meio pra baixo. 😔', 'Saiu a nota de {m}. {n}. Não quero falar muito disso...'],
    perguntar_aniv: ['Ei... quando é o seu aniversário? Quero anotar pra não esquecer!', 'Pergunta aleatória: que dia você faz aniversário? (É pra uma coisa... secreta.)'],
    aniv_usuario: ['FELIZ ANIVERSÁRIO!! 🎉🎂 Lembrei, viu? Espero que o seu dia seja lindo!', '*Ana manda um áudio cantando parabéns, toda tímida.* ...Feliz aniversário! 💜'],
    aniv_ana: ['Bom dia... hoje é um dia especial pra mim. Você sabe qual é? (Não vou falar, hein.)', 'Hoje eu acordei sorrindo. Sabe por quê? 🎂 ...Ok, é meu aniversário. Hehe.'],
  };
  const INSTRUCOES = {
    bomdia: 'Você acabou de acordar e quer mandar um bom dia para ele.', fimaula: 'Sua aula acabou agora e você quer mandar uma mensagem para ele.',
    boanoite: 'Você está indo dormir e quer desejar boa noite.', saudade: 'Ele está sumido há um tempo e você sente falta; mande uma mensagem tímida.',
    lembrete: 'Hoje vocês têm um encontro marcado ({e}); lembre-o com carinho.', compartilhar: 'Aconteceu isto com você e você quer contar para ele: {t}',
    nota_boa: 'Saiu a nota da sua prova: {n} em {m}. Você está muito feliz e quer contar.', nota_ruim: 'Saiu a nota da sua prova: {n} em {m}. Você está triste e quer desabafar um pouco.',
    perguntar_aniv: 'Você quer descobrir o aniversário dele; pergunte de um jeito fofo.', aniv_usuario: 'Hoje é o aniversário dele! Mande parabéns com muito carinho.',
    aniv_ana: 'Hoje é o seu aniversário (18/07). Mande uma mensagem tímida dando uma dica, sem pedir presente.',
    feriado: 'Hoje é {f}. Mande uma mensagem sobre isso.',
  };
  let ocupada = false;
  /** Escolhe um motivo para mandar mensagem agora (ou null). */
  async function motivo() {
    const st = MUNDO.estado(), t = MUNDO.hora(), m = MUNDO.minAbs();
    if (st.sleeping || st.activity === 'Aula' || st.affinity < 10) return null;
    const ini = (await DB.kv('iniciativa', null)) || {}; if (ini.di !== t.di) { ini.di = t.di; ini.feitos = {}; ini.qtd = 0; }
    const cel = await DB.kv('celular_novo');
    if (ini.qtd >= (cel ? 8 : 5) || (ini.ultimo && m - ini.ultimo < (cel ? 60 : 90))) return null;
    const [ult] = await DB.ultimos('messages', 1);
    const desdeUser = ult?.world_min != null ? m - ult.world_min : null;
    if (desdeUser != null && desdeUser < 25) return null;         // vocês acabaram de conversar
    const feito = k => ini.feitos[k], datas = datasDoDia(t.di), c = clima();
    const r = { ini };
    const acordou = st.wake_min != null && m - st.wake_min < 150;
    if (datas.some(d => d.tipo === 'aniv_usuario') && !feito('aniv_usuario') && st.affinity >= 20) return { ...r, k: 'aniv_usuario' };
    if (datas.some(d => d.tipo === 'aniv_ana') && acordou && !feito('aniv_ana') && st.affinity >= 25) return { ...r, k: 'aniv_ana' };
    const fer = datas.find(d => d.tipo === 'feriado' && (!d.f.minAff || st.affinity >= d.f.minAff));
    if (fer && !feito('feriado') && t.h >= 10) return { ...r, k: 'feriado', f: fer.f };
    const enc = AGENDA.lista().find(e => e.status === 'confirmado' && e.world_day === t.di && e.hora - t.hd > 1 && e.hora - t.hd < 5);
    if (enc && !feito('lembrete')) return { ...r, k: 'lembrete', e: AGENDA.desc(enc) + ' às ' + AGENDA.hhmm(enc.hora) };
    const nt = recentes.find(x => x.nota != null && !feito('nota_' + x.m));
    if (nt && st.affinity >= 15) return { ...r, k: nt.nota >= 7 ? 'nota_boa' : 'nota_ruim', n: String(nt.nota).replace('.', ','), mat: materia(t.di), marca: 'nota_' + nt.m };
    if (desdeUser != null && desdeUser > 2160 && st.affinity >= 20 && !feito('saudade') && !(await DB.kv('saudade_' + ult.id))) return { ...r, k: 'saudade', marca2: 'saudade_' + ult.id };
    if (acordou && !feito('bomdia') && st.affinity >= 20 && rnd(t.di * 2.9) < 0.8) return { ...r, k: c.molhado ? 'bomdia_chuva' : 'bomdia', marca: 'bomdia' };
    if (t.di % 7 < 5 && t.hd >= 17 && t.hd < 18.5 && !feito('fimaula') && st.affinity >= 30 && rnd(t.di * 3.7) < 0.6) return { ...r, k: 'fimaula' };
    const ac = recentes.find(x => x.nota == null && !feito('ac_' + x.m));
    if (ac && st.affinity >= 15 && rnd(ac.m) < 0.55) return { ...r, k: 'compartilhar', t: ac.texto, marca: 'ac_' + ac.m };
    if (ac) ini.feitos['ac_' + ac.m] = 1;                        // decidiu não contar esse
    if (!anivUsuario && st.affinity >= 25 && !feito('perguntar_aniv') && t.di - ((await DB.kv('perguntou_aniv', -99)) || -99) >= 5 && rnd(t.di * 5.1) < 0.4) return { ...r, k: 'perguntar_aniv', marca2: 'perguntou_aniv' };
    if (t.hd >= 21 && t.hd < 23 && !feito('boanoite') && st.affinity >= 30 && rnd(t.di * 6.1) < 0.6) return { ...r, k: 'boanoite' };
    await DB.setKv('iniciativa', ini);
    return null;
  }
  const preencher = (s, o) => String(s).replace('{e}', o.e || '').replace('{t}', o.t || '').replace('{n}', o.n || '').replace('{m}', o.mat || '').replace('{f}', o.f?.nome || '');
  /** A cada tique do relógio: talvez a Ana mande uma mensagem. */
  async function tique() {
    if (ocupada || MEMORIA.ocupada() || CONFIG.get('iniciativa') === false || !appAcordado()) return;
    if (!document.getElementById('bloqueio').classList.contains('oculto')) return;
    ocupada = true;
    try {
      await processarVida();
      await conferirAniversario();
      if (await DB.kv('pendente')) { await MEMORIA.responderPendentes(); return; }
      const bil = await DB.kv('bilhete'), st = MUNDO.estado();
      if (bil && !st.sleeping && st.activity !== 'Aula') {
        await DB.delKv('bilhete');
        await MEMORIA.evento(`A Ana encontrou o bilhete do usuário: "${bil.texto}"`);
        await MEMORIA.falarPrimeiro(`Você acabou de encontrar um bilhete que ele deixou para você. Estava escrito: "${bil.texto}". Mande uma mensagem reagindo a ele.`, '*Ana manda uma foto do bilhete.* Achei isso aqui... 💜 Obrigada. Fiquei sorrindo sozinha.');
        return;
      }
      if (MEMORIA.emConversa()) return;                    // vocês estão conversando: ela não interrompe
      const o = await motivo(); if (!o) return;
      const ini = o.ini; ini.feitos[o.marca || o.k] = 1; ini.qtd = (ini.qtd || 0) + 1; ini.ultimo = MUNDO.minAbs(); await DB.setKv('iniciativa', ini);
      if (o.marca2) await DB.setKv(o.marca2, o.k === 'perguntar_aniv' ? MUNDO.hora().di : true);
      const fallback = o.k === 'feriado' ? o.f.fala : preencher(um(FALAS[o.k], Date.now() / 1000), o);
      const instr = preencher(INSTRUCOES[o.k.replace('_chuva', '')] || INSTRUCOES.bomdia, o);
      await MEMORIA.falarPrimeiro(instr, fallback);
    } catch (e) { console.warn('Iniciativa falhou:', e); }
    finally { ocupada = false; }
  }

  return { FALAS, carregar: carregarDatas, clima, chove, valenciaClima, datasDoDia, proximasDatas, definirAnivUsuario, anivUsuario: () => anivUsuario, ANIV_ANA,
    textoPrompt, aoUsuarioFalar, tique, processarVida, acontecimentosDoDia, ocupada: () => ocupada, notas: async () => (await DB.kv('notas', [])) || [] };
})();
