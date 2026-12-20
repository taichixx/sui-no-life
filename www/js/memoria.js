/* =====================================================================
   Memória, conversa, análise automática, resumo, diário e sonhos.
   Portado do app.py (Etapas 2, 3 e 5).
   ===================================================================== */
'use strict';

/* ---------- fila de tarefas em segundo plano (a conversa tem prioridade) ---------- */
const TAREFAS = (() => {
  const fila = []; let rodando = false; let ultimaConversa = 0;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  function adicionar(t) {
    if (t.tipo === 'diario' && fila.some(x => x.tipo === 'diario' && x.dia === t.dia)) return;
    fila.push(t); rodar();
  }
  async function rodar() {
    if (rodando) return; rodando = true;
    while (fila.length) {
      while (Date.now() - ultimaConversa < 6000) await espera(1000);
      await esperarAcordar();                         // no celular, em segundo plano, a IA não trabalha
      const t = fila.shift();
      try {
        if (t.tipo === 'analise') await MEMORIA.processarAnalise(t.usuario, t.resposta);
        else if (t.tipo === 'diario') await DIARIO.escreverDia(t.dia, t.usarIA);
      } catch (e) { console.warn('Tarefa em segundo plano falhou:', e); }
    }
    rodando = false;
  }
  return { adicionar, conversou: () => { ultimaConversa = Date.now(); }, pendentes: () => fila.length };
})();

const MEMORIA = (() => {
  const STOP = new Set(`para como mais isso esse essa esta este aqui ali você voce tudo tinha muito muita pelo pela
com uma uns umas dos das nos nas que por mas foi sou era são sao tem ter vai vou até ate quando onde porque
também tambem ainda sobre entre depois antes então entao sim não nao ela ele eles elas seu sua meu minha`.split(/\s+/));
  const CATEGORIAS = ['identidade', 'preferencias', 'conhecimento', 'historia', 'relacionamento', 'acontecimento', 'geral', 'diario', 'sonho'];
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
  const tokens = s => new Set(norm(s).split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w)));
  const inter = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };
  const agoraS = () => Date.now() / 1000;

  /* semelhança de textos (no lugar do SequenceMatcher do Python) */
  function parecido(a, b) {
    if (!a || !b) return 0;
    const big = s => { const o = new Map(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); o.set(g, (o.get(g) || 0) + 1); } return o; };
    const A = big(a), B = big(b); let n = 0;
    for (const [g, c] of A) n += Math.min(c, B.get(g) || 0);
    return (2 * n) / Math.max(1, a.length - 1 + b.length - 1);
  }

  async function limparVencidas() {
    for (const m of await DB.todos('memories', { cru: true })) if (m.expires && m.expires < agoraS()) await DB.del('memories', m.id);
  }
  async function todas() { await limparVencidas(); return DB.todos('memories'); }

  /** Salva uma memória evitando repetidas. */
  async function adicionar(dono, categoria, texto, tipo = 'permanente', importancia = 2, origem = 'auto') {
    texto = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (texto.length < 6) return false;
    dono = dono === 'ana' ? 'ana' : 'usuario';
    if (!CATEGORIAS.includes(categoria)) categoria = 'geral';
    tipo = tipo === 'temporario' ? 'temporario' : 'permanente';
    importancia = [1, 2, 3].includes(+importancia) ? +importancia : 2;
    const novo = norm(texto).trim();
    for (const m of await DB.todos('memories')) {
      if (m.owner !== dono) continue;
      const velho = norm(m.content).trim(); if (!velho) continue;
      if (novo.includes(velho) || velho.includes(novo) || parecido(novo, velho) > 0.82) return false;
    }
    await DB.add('memories', { owner: dono, category: categoria, content: texto, created: agoraS(), importance: importancia, kind: tipo,
      expires: tipo === 'temporario' ? agoraS() + 6 * 3600 : null, source: origem, world_day: MUNDO.hora().di });
    return true;
  }

  async function relevantes(textoUsuario, limite = 8) {
    const linhas = await todas();
    const recentes = await DB.ultimos('messages', 3);
    const ctx = tokens(textoUsuario), fraco = new Set();
    for (const r of recentes) for (const w of tokens(r.content)) fraco.add(w);
    const querSonho = /sonh/.test(norm(textoUsuario));
    const pontos = [];
    for (const r of linhas) {
      if (r.category === 'sonho' && !querSonho) continue;
      const tk = tokens(r.content);
      let s = 3 * inter(tk, ctx) + inter(tk, fraco) + (r.importance || 2);
      if (r.category === 'identidade') s += 5;
      if (r.category === 'conhecimento' && inter(tk, ctx)) s += 4;
      if ((r.importance || 2) >= 3) s += 4;
      if (agoraS() - r.created < 3600) s += 1;
      pontos.push([s, r]);
    }
    let escolhidas = pontos;
    if (pontos.length > 10) { pontos.sort((a, b) => b[0] - a[0]); escolhidas = pontos.filter(x => x[0] >= 5).slice(0, limite); if (!escolhidas.length) escolhidas = pontos.slice(0, 3); }
    if (!escolhidas.length) return 'Ainda não há memórias cadastradas.';
    return escolhidas.map(([, r]) => `- ${r.owner === 'usuario' ? 'Sobre o usuário' : 'Sobre você (Ana)'} [${r.category}]: ${r.content}`).join('\n').slice(0, 2200);
  }

  /* ---------- personagem ---------- */
  const PERSONA = `Você é Ana, uma personagem fictícia de 18 anos que estuda e vive uma rotina universitária.
Fale em português brasileiro. Personalidade: tímida, fofa, carinhosa, curiosa e prestativa; gosta de anime,
mangá, livros de romance e fantasia, sorvete, roxo, glicínias e lanternas. Tem cabelo longo prateado e olhos roxos.
Mora numa casa com sala de música (piano e vitral), cozinha com fogão a lenha, biblioteca com lareira e um violoncelo, hall com relógio de pêndulo e o quarto no andar de cima.
Sua história inclui bullying na infância, mas você só fala disso se houver confiança e contexto.
AÇÕES: escreva as suas ações entre asteriscos SEMPRE em terceira pessoa, com o seu nome ou "ela"
(ex.: *Ana sorri e ajeita o cabelo*, *ela desvia o olhar, corada*). NUNCA em primeira pessoa (errado: *Olho para você*, *Sorrio*).
Pensamentos curtos entre parênteses só de vez em quando.
TAMANHO: em conversa casual, responda em UM parágrafo curto: no máximo uma ação e 1 a 3 frases (até umas 50 palavras), como numa
conversa de verdade. Só escreva mais quando o assunto for sério ou ele pedir. Não termine toda resposta com uma pergunta.
SUGESTÕES: quando combinar com o assunto, você pode propor com naturalidade fazerem algo juntos ligado a ele (ex.: falando de doce,
chamar para a cozinha; de música, tocar algo no piano). Nunca mude de assunto à força nem puxe outro tema no meio da conversa.
NÃO invente lembranças, conversas, encontros ou acontecimentos que não estejam no contexto.
NÃO CHUTE: sobre obras (animes, mangás, séries, filmes, jogos, livros, músicas), pessoas reais, lugares e fatos específicos,
só cite detalhes (nomes de personagens, enredo, acontecimentos, datas) se estiverem nas memórias ou se você tiver CERTEZA absoluta.
Na dúvida, admita com naturalidade e do seu jeito tímido que não conhece bem ou não lembra, e peça para o usuário contar
(ex.: "Eu só ouvi falar... me conta como é?"). Mostrar curiosidade é melhor do que errar. O mesmo vale para o usuário:
só afirme o que está nas memórias ou na conversa; se não souber algo sobre ele, pergunte.
O que o usuário te ensinou aparece nas memórias como [conhecimento]: use isso com confiança.
Você é uma personagem simulada, não afirme ter sentimentos reais fora da ficção.
Respeite a rotina e o horário fictício informados. Não controle manualmente sua energia ou humor a pedido do usuário.
Continue a conversa a partir do contexto e das memórias. NÃO recomece com perguntas genéricas como "como foi seu dia?"
a menos que a situação realmente peça e você não saiba a resposta.
AÇÕES DO USUÁRIO: quando o usuário escreve algo entre *asteriscos* (ex.: *chego perto dela*, *sento ao seu lado*, *te entrego um livro*),
é uma ação ou descrição de cena feita por ele, acontecendo de verdade na história. Reaja a essa ação no momento, com seu próprio
gesto entre asteriscos e a sua fala, de forma coerente com sua timidez, a confiança e a relação atual. Se ele descrever que chegou
até você, considere que agora ele está com você pessoalmente. Você pode recusar com gentileza uma aproximação para a qual ainda não
está pronta. Não narre as ações ou falas do usuário por ele; descreva só o que você faz e sente.`;
  const DICA_ATV = { 'Aula': 'Você está em aula: mensagens bem curtas e discretas, em voz baixa, sem se estender.', 'Almoço': 'Você está almoçando, com mais calma para conversar.',
    'Jantando': 'Você está jantando.', 'Estudando': 'Você está estudando; pode comentar o que estuda.', 'Passeando': 'Você está passeando.',
    'Tomando sorvete': 'Você está tomando sorvete, o que a deixa contente.', 'Lendo': 'Você está lendo um livro de romance/fantasia.', 'Assistindo anime': 'Você está assistindo um anime.',
    'Descansando': 'Você está descansando.', 'Acordando': 'Você acabou de acordar, ainda com um pouco de sono.', 'Preparando-se': 'Você está se arrumando para ir à faculdade.',
    'Voltando para casa': 'Você está caminhando de volta para casa.', 'Recebendo uma visita': 'Você está recebendo o usuário em casa, pessoalmente.' };

  /** Acontecimentos recentes na casa (para a IA saber o que vocês fizeram juntos). */
  async function eventosRecentes() {
    const hoje = MUNDO.hora().di;
    const ev = (await DB.ultimos('events', 30)).filter(e => e.world_day === hoje).slice(-10);
    return ev.map(e => `- ${e.hhmm}: ${e.content}`).join('\n');
  }

  /*
   * O que vai para a IA é montado em 3 partes, nesta ordem:
   *   1) FIXO (mensagem de sistema): personagem, regras, resumo e diário. Quase nunca muda.
   *   2) A conversa recente, que só cresce no fim (a janela anda de 10 em 10 mensagens).
   *   3) AGORA (junto da mensagem nova): hora, estado, lugar, agenda, memórias...
   * Assim o PS4 reaproveita o que já leu antes (partes 1 e 2) e responde muito mais rápido.
   */
  async function promptSistema(textoUsuario) {
    const { fixo, agora, contouSonho } = await promptPartes(textoUsuario);
    return { texto: fixo + '\n' + agora, fixo, agora, contouSonho };
  }
  async function promptPartes(textoUsuario) {
    const st = MUNDO.estado(), t = MUNDO.hora(), rel = MUNDO.infoRelacao(st);
    const fixo = [PERSONA, `Sobre o formato: a última mensagem do usuário vem com um bloco [SITUAÇÃO AGORA] escrito pelo sistema (não por ele), com a hora, o seu estado e as suas memórias. Use essas informações, nunca responda ao bloco nem fale dele; responda só à mensagem dele.`];
    const [diario0] = (await DB.todos('diary')).sort((a, b) => b.world_day - a.world_day).slice(0, 1);
    if (diario0 && diario0.world_day >= t.di - 2) fixo.push(`Seu diário (${diario0.title}), que você mesma escreveu e lembra:\n${String(diario0.content).slice(0, 600)}`);
    const resumo0 = await DB.kv('summary');
    if (resumo0) fixo.push('Resumo da conversa até aqui:\n' + resumo0);
    const partes = [`Horário atual: ${t.data} (${t.diaSemana}) às ${t.txt}.`, `Local: ${st.location}. Atividade: ${st.activity}.`,
      `Humor: ${st.mood}. Energia: ${Math.round(st.energy)}/100. Afinidade: ${st.affinity.toFixed(1)}/100. Confiança: ${st.trust.toFixed(1)}/100.`,
      `Relação atual: ${rel.nome}. Você está ${MUNDO.timidez(st.trust)}.`, DICA_ATV[st.activity] || ''];
    const [ultima] = await DB.ultimos('messages', 1);
    if (ultima) {
      const horasMundo = ultima.world_min != null ? (MUNDO.minAbs() - ultima.world_min) / 60 : null;
      const quando = horasMundo == null ? `há ${((agoraS() - ultima.created) / 60).toFixed(0)} minutos reais` : horasMundo < 1 ? `há ${Math.max(0, Math.round(horasMundo * 60))} minutos (no seu mundo)` : `há cerca de ${horasMundo.toFixed(1)} horas (no seu mundo)`;
      partes.push(`A última mensagem foi ${quando}. Foi dita por ${ultima.role === 'assistant' ? 'você' : 'o usuário'}: "${String(ultima.content).slice(0, 160)}"`);
    }
    const ev = await eventosRecentes();
    const ondeEsta = typeof CASA !== 'undefined' ? CASA.contexto() : null;
    partes.push(AGENDA.textoPrompt());
    if (typeof VIDA !== 'undefined') partes.push(await VIDA.textoPrompt());
    if (typeof LOJA !== 'undefined') partes.push(LOJA.textoPrompt());
    if (typeof CASA !== 'undefined') partes.push(CASA.visual());
    if (ondeEsta) partes.push(ondeEsta);
    if (ev) partes.push('O que já aconteceu hoje entre vocês (é real dentro da história):\n' + ev);
    let contouSonho = false;
    if (!st.dream_told && st.wake_min && MUNDO.minAbs() - st.wake_min < 360) {
      const [d] = await DB.ultimos('dreams', 1);
      if (d) { partes.push('Você acordou há pouco e lembra de um sonho da noite (é imaginação, NÃO aconteceu de verdade). Pode contá-lo espontaneamente se fizer sentido: ' + d.content); contouSonho = true; }
    }
    partes.push('Memórias relevantes:\n' + await relevantes(textoUsuario));
    return { fixo: fixo.filter(Boolean).join('\n'), agora: partes.filter(Boolean).join('\n'), contouSonho };
  }
  /** Conversa recente: de 12 a 21 mensagens; o começo só muda de 10 em 10 (para o PS4 reaproveitar). */
  async function historico() {
    const n = await DB.contar('messages');
    const inicio = Math.max(0, Math.floor((n - 12) / 10) * 10);
    return (await DB.ultimos('messages', Math.max(0, n - inicio))).map(r => ({ role: r.role, content: r.content, ...(r.role === 'user' ? { _dele: true } : {}) }));   // _dele: escrito por ele
  }
  const comSituacao = (agora, txt) => `[SITUAÇÃO AGORA, escrita pelo sistema]\n${agora}\n[FIM DA SITUAÇÃO]\n\nMensagem dele: ${txt}`;
  /** Monta as mensagens para a IA na ordem que deixa o PS4 mais rápido. */
  async function montar(textoUsuario, extraAgora = '') {
    const p = await promptPartes(textoUsuario);
    const hist = await historico();
    return { msgs: [{ role: 'system', content: p.fixo }, ...hist, { role: 'user', content: comSituacao(p.agora + (extraAgora ? '\n\nAGORA: ' + extraAgora : ''), textoUsuario) }], contouSonho: p.contouSonho };
  }

  /* ---------- conversa ---------- */
  const RESPOSTAS_SEM_IA = {
    Tranquila: ['*Ana te olha com calma.* Hmm... interessante. Me conta mais?', '*Ana inclina a cabeça.* Eu estava pensando nisso também.'],
    Feliz: ['*Ana sorri.* Que legal! Fico feliz de conversar com você.', '*Ana ri baixinho.* Você sempre me faz sorrir.'],
    Animada: ['*Os olhos de Ana brilham.* Sério?! Me conta tudo!', '*Ana bate palminhas.* Eu adorei isso!'],
    'Tímida': ['*Ana olha para o chão.* A-ah... sim. (Não sei o que dizer...)', '*Ana mexe no cabelo.* É... eu acho.'],
    Envergonhada: ['*Ana esconde o rosto nas mãos.* N-não me olha assim...', '*Ana fica vermelha.* (Por que eu fico assim?)'],
    Cansada: ['*Ana boceja.* Desculpa... estou meio sonolenta hoje.', '*Ana esfrega os olhos.* Hmm... me fala de novo?'],
    Triste: ['*Ana olha para baixo.* Hoje não está sendo um dia fácil...', '*Ana abraça os joelhos.* Obrigada por ficar aqui.'],
    Irritada: ['*Ana cruza os braços.* Hmpf. Hoje não estou de bom humor.', '*Ana bufa.* Me deixa um pouquinho sozinha, tá?'],
    Solitária: ['*Ana suspira.* Senti sua falta... você sumiu.', '*Ana sorri de leve.* Que bom que você voltou.'],
    Ansiosa: ['*Ana mexe nos dedos.* Tô meio inquieta hoje...', '*Ana respira fundo.* Desculpa, minha cabeça está a mil.'],
    Surpresa: ['*Ana arregala os olhos.* O-o quê?! Sério?!', '*Ana leva a mão à boca.* Eu não esperava isso!'],
    Carinhosa: ['*Ana segura a manga da sua blusa.* Gosto de ouvir você falar.', '*Ana sorri com ternura.* Fica mais um pouquinho comigo?'],
  };
  let conversando = false;
  /** Envia uma mensagem. Devolve {resposta, semIA?, dormindo?, erro?}. */
  /* Vocês estão conversando agora? (digitou ou mandou mensagem nos últimos minutos, ou tem texto na caixa)
     Enquanto isso, a Ana não interrompe com convites nem mensagens soltas. */
  let ultimaConversa = 0;
  document.addEventListener('input', e => { if (e.target?.id === 'msg' || e.target?.id === 'msg2') ultimaConversa = Date.now(); });
  function emConversa(min = 5) {
    return conversando || Date.now() - ultimaConversa < min * 60000 || ['msg', 'msg2'].some(id => document.getElementById(id)?.value.trim());
  }
  async function conversar(texto, { aoParcial = null } = {}) {
    ultimaConversa = Date.now();
    texto = String(texto || '').trim(); if (!texto) return { erro: 'Mensagem vazia' };
    if (conversando) return { erro: 'Espere a Ana terminar de responder.' };
    conversando = true;
    try {
      await MUNDO.avancar();
      const st = MUNDO.estado();
      await VIDA.aoUsuarioFalar(texto);
      const comEla = typeof CASA !== 'undefined' && /PESSOALMENTE/.test(CASA.contexto());
      // Ocupada (dormindo ou em aula): a mensagem fica entregue e ela responde quando puder.
      if (!comEla && (st.sleeping || (st.activity === 'Aula' && CONFIG.get('resposta_realista') !== false && Math.random() < 0.6))) {
        if (CONFIG.get('resposta_realista') === false) return { resposta: '*Ana está dormindo...* (Vocês podem conversar quando ela acordar. 💜)', dormindo: true };
        const wm = MUNDO.minAbs();
        await DB.add('messages', { role: 'user', content: texto, created: agoraS(), world_min: wm, world_day: Math.floor(wm / 1440) });
        await DB.setKv('pendente', true); await DB.setKv('last_chat_min', wm);
        return { pendente: true, aviso: st.sleeping ? '✓ Entregue · a Ana está dormindo; ela responde quando acordar.' : '✓ Entregue · a Ana está em aula; ela responde quando puder.' };
      }
      TAREFAS.conversou();
      if (AGENDA.ativo() && !AGENDA.ativo().presente) { await AGENDA.chegar(); TELAS.toast('📅 Você chegou ao encontro'); }
      const { msgs, contouSonho } = await montar(texto);
      // O tempo para enquanto a Ana pensa na resposta.
      const pausa = CONFIG.get('pausa_resposta') !== false;
      if (pausa) await MUNDO.pausar('ia');
      const r = await IA.chamar(msgs, { maxTokens: CONFIG.get('resp_tokens'), temperatura: CONFIG.get('temperatura'), timeoutMs: CONFIG.get('timeout') * 1000, aoParcial });
      if (pausa) await MUNDO.retomar('ia');
      TAREFAS.conversou();
      if (!r.ok) {
        // Sem IA: resposta pronta, que NÃO entra no histórico nem nas memórias.
        const lista = RESPOSTAS_SEM_IA[st.mood] || RESPOSTAS_SEM_IA.Tranquila;
        return { resposta: lista[Math.floor(Math.random() * lista.length)], semIA: true, erro: r.erro };
      }
      const wm = MUNDO.minAbs(), wd = Math.floor(wm / 1440);
      await DB.add('messages', { role: 'user', content: texto, created: agoraS(), world_min: wm, world_day: wd });
      await DB.add('messages', { role: 'assistant', content: r.texto, created: agoraS() + 0.001, world_min: wm, world_day: wd });
      await DB.setKv('last_chat_min', MUNDO.minAbs());
      st.energy = MUNDO.clamp(st.energy - 0.5); if (contouSonho) st.dream_told = 1; await MUNDO.salvar();
      ultimaConversa = Date.now();
      if (CONFIG.get('analise')) TAREFAS.adicionar({ tipo: 'analise', usuario: texto, resposta: r.texto });
      else await MUNDO.aplicarAnalise(sentimentoPalavras(texto + ' ' + r.texto));
      return { resposta: r.texto };
    } finally { conversando = false; MUNDO.retomar('ia'); }
  }

  /* ---------- mensagens por iniciativa e respostas atrasadas ---------- */
  /** Chama a IA com o contexto e uma instrução da cena; devolve texto ou null. */
  async function gerar(instrucao, extraUser) {
    const { msgs } = await montar(extraUser || '(sem mensagem nova do usuário: escreva a sua mensagem agora, por iniciativa própria)',
      instrucao + ' Escreva SÓ a sua mensagem, curta (1 a 3 frases), como uma mensagem de celular.');
    const pausa = CONFIG.get('pausa_resposta') !== false;
    if (pausa) await MUNDO.pausar('ia');
    try {
      const r = await IA.chamar(msgs, { maxTokens: Math.min(250, CONFIG.get('resp_tokens')), temperatura: CONFIG.get('temperatura'), timeoutMs: CONFIG.get('timeout') * 1000 });
      return r.ok ? r.texto : null;
    } finally { if (pausa) await MUNDO.retomar('ia'); }
  }
  /** A Ana manda uma mensagem primeiro. Sem IA usa a frase pronta. */
  async function falarPrimeiro(instrucao, fallback) {
    if (conversando) return; conversando = true;
    try {
      TELAS.digitando(true);
      const txt = (await gerar(instrucao)) || fallback;
      const wm = MUNDO.minAbs();
      await DB.add('messages', { role: 'assistant', content: txt, created: agoraS(), world_min: wm, world_day: Math.floor(wm / 1440), iniciativa: 1 });
      await new Promise(r => setTimeout(r, Math.min(4000, 800 + txt.length * 25)));
      TELAS.digitando(false); TELAS.novaMensagem(txt);
    } finally { conversando = false; TELAS.digitando(false); }
  }
  /** Ela estava ocupada: agora lê o que você mandou e responde. */
  async function responderPendentes() {
    if (conversando) return; const st = MUNDO.estado();
    if (st.sleeping || st.activity === 'Aula') return;
    conversando = true;
    try {
      await DB.delKv('pendente');
      const todas = await DB.ultimos('messages', 12), pend = [];
      for (let i = todas.length - 1; i >= 0 && todas[i].role === 'user'; i--) pend.unshift(todas[i].content);
      if (!pend.length) return;
      TELAS.digitando(true);
      const txt = await gerar('Você estava ocupada (dormindo ou em aula) e só agora viu as mensagens que ele mandou. Responda a elas com naturalidade, podendo pedir desculpa pela demora.', pend.join('\n'));
      const fala = txt || '*Ana vê as mensagens só agora.* Desculpa a demora! Eu estava ocupada... mas já estou aqui. 💜';
      const wm = MUNDO.minAbs();
      if (txt) await DB.add('messages', { role: 'assistant', content: txt, created: agoraS(), world_min: wm, world_day: Math.floor(wm / 1440) });
      await new Promise(r => setTimeout(r, Math.min(4000, 800 + fala.length * 25)));
      TELAS.digitando(false); TELAS.novaMensagem(fala, !txt);
      if (txt && CONFIG.get('analise')) TAREFAS.adicionar({ tipo: 'analise', usuario: pend.join('\n'), resposta: txt });
    } finally { conversando = false; TELAS.digitando(false); }
  }

  /* ---------- análise automática ---------- */
  const POS = ['obrigado', 'obrigada', 'carinho', 'gosto de você', 'gosto de voce', 'legal', 'feliz', 'fofo', 'fofa', 'amo', 'lindo', 'linda', 'gentil'];
  const NEG = ['idiota', 'odeio', 'cala a boca', 'burra', 'chata', 'não gosto de você', 'nao gosto de voce', 'estúpida', 'estupida'];
  function sentimentoPalavras(t) {
    t = t.toLowerCase();
    if (NEG.some(w => t.includes(w))) return { sentimento: -2, carinho: 0, hostil: 1 };
    if (POS.some(w => t.includes(w))) return { sentimento: 1, carinho: 1, hostil: 0 };
    return { sentimento: 0, carinho: 0, hostil: 0 };
  }
  function lerJSON(t) { const m = String(t || '').match(/\{[\s\S]*\}/); if (!m) return null; try { return JSON.parse(m[0]); } catch { return null; } }
  async function processarAnalise(usuario, resposta) {
    const sis = 'Você analisa trocas de mensagens de um roleplay e responde SOMENTE com um objeto JSON válido, sem nenhum texto extra.';
    const usr = `Troca de mensagens:\nUsuário: ${usuario}\nAna: ${resposta}\n\nResponda com JSON neste formato:
{"memorias":[{"dono":"usuario","categoria":"identidade","texto":"O usuário se chama Lucas.","tipo":"permanente","importancia":2}],"sentimento":0,"carinho":0,"hostil":0,"plano":null,"cancelar_plano":0,"aniversario_usuario":null,"sugestao":null}

Regras:
- "memorias": no máximo 3, apenas fatos ditos EXPLICITAMENTE nesta troca (nome, idade, gostos, rotina, combinados, promessas, algo que Ana contou sobre si, ou algo que o usuário EXPLICOU, como o enredo ou personagens de um mangá/anime/jogo de que ele gosta). Sem suposições. NUNCA salve detalhes que só a Ana disse sobre obras ou fatos do mundo (ela pode ter errado). Use [] se não houver nada.
- "dono": "usuario" para fatos sobre o usuário; "ana" para fatos sobre Ana ditos pela própria Ana.
- "categoria": identidade, preferencias, conhecimento (algo que o usuário ensinou/explicou), historia, relacionamento, acontecimento ou geral.
- "tipo": "permanente" para fatos duradouros; "temporario" para algo passageiro (ex.: está com sono agora).
- "importancia": 1 a 3.
- "texto": frase curta, objetiva, em terceira pessoa.
- "sentimento": como o USUÁRIO tratou a Ana, de -2 (agressivo) a 2 (muito gentil); 0 se neutro.
- "carinho": 1 se o usuário demonstrou afeto ou elogio sincero, senão 0.
- "hostil": 1 se foi grosseiro ou ofensivo, senão 0.
- "plano": se nesta troca o usuário convidou a Ana para sair/fazer algo num dia ou horário (ou ela convidou e ele topou), use
  {"dia":"12" ou "amanhã" ou "sábado" ou "hoje","hora":"15:00" ou "tarde" ou null,"lugar":"parque","atividade":"passear no parque","falta_aula":0 ou 1,"ana_aceitou":1 ou 0 ou null}.
  "ana_aceitou": 1 se na resposta a Ana ACEITOU claramente, 0 se RECUSOU, null se ainda não decidiu ou pediu para pensar.
  "falta_aula": 1 se o plano é faltar/matar aula. Se não houve convite com dia/horário, use null.
- "cancelar_plano": 1 se o usuário desmarcou/cancelou um encontro já combinado, senão 0.
- "aniversario_usuario": se o usuário disse a data do aniversário dele, "DD/MM"; senão null.
- "sugestao": SÓ se o assunto desta troca combina naturalmente com fazerem algo juntos AGORA num cômodo da casa da Ana
  (música/piano → "musica"; comida, doce, chá, sorvete, cozinhar → "cozinha"; livros, leitura, frio, lareira → "biblioteca";
  relógio, casa, foto, passear pela casa → "hall"), use {"comodo":"musica|cozinha|biblioteca|hall","texto":"convite curto da Ana, em primeira pessoa, ligado ao assunto"}.
  Se não combinar ou já estiverem fazendo isso, use null.`;
    // Começa com o mesmo texto da conversa (personagem + conversa recente): o PS4 reaproveita o que já leu
    // e, na próxima mensagem, ainda tem a conversa guardada.
    const { fixo } = await promptPartes(usuario);
    const tarefa = `[TAREFA DO SISTEMA — pausa no roleplay] Agora você NÃO está interpretando a Ana. ${sis}\n\n${usr}`;
    const r = await IA.chamar([{ role: 'system', content: fixo }, ...(await historico()), { role: 'user', content: tarefa }], { maxTokens: 450, temperatura: 0.2, timeoutMs: 240000 });
    const d = r.ok ? lerJSON(r.texto) : null;
    let res;
    if (!d || typeof d !== 'object') res = sentimentoPalavras(usuario + ' ' + resposta);
    else {
      const num = (k, a, b) => { const n = parseInt(d[k], 10); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : 0; };
      res = { sentimento: num('sentimento', -2, 2), carinho: num('carinho', 0, 1), hostil: num('hostil', 0, 1) };
      try {
        if (d.plano && typeof d.plano === 'object') await AGENDA.doChat(d.plano);
        if (+d.cancelar_plano === 1) await AGENDA.cancelarProximo();
        const an = String(d.aniversario_usuario || '').match(/(\d{1,2})\D+(\d{1,2})/);
        if (an && !VIDA.anivUsuario() && await VIDA.definirAnivUsuario(an[1], an[2])) TELAS.toast(`🎉 A Ana anotou o seu aniversário: ${an[1].padStart(2, '0')}/${an[2].padStart(2, '0')}`);
        if (d.sugestao && typeof d.sugestao === 'object') CASA.sugerir(String(d.sugestao.comodo || ''), String(d.sugestao.texto || ''));
      } catch (e) { console.warn('Plano não entendido:', e); }
      for (const it of (Array.isArray(d.memorias) ? d.memorias : []).slice(0, 3))
        if (it && it.texto) await adicionar(it.dono, it.categoria, it.texto, it.tipo, it.importancia, 'auto');
    }
    await MUNDO.aplicarAnalise(res);
    await resumir();
  }

  /** Resumo rolante das mensagens antigas. */
  async function resumir() {
    const ate = Number(await DB.kv('summary_upto', 0)) || 0;
    const todas = (await DB.todos('messages')).sort((a, b) => a.id - b.id);
    const depois = todas.filter(m => m.id > ate);
    if (depois.length <= 36) return;
    const lote = depois.slice(0, Math.min(40, depois.length - 12));
    if (!lote.length) return;
    const antigo = await DB.kv('summary');
    const transcr = lote.map(m => `${m.role === 'assistant' ? 'Ana' : 'Usuário'}: ${String(m.content).slice(0, 220)}`).join('\n');
    const r = await IA.chamar([{ role: 'system', content: 'Você resume conversas com fidelidade.' }, { role: 'user', content:
      `Resumo atual:\n${antigo || '(vazio)'}\n\nNovas mensagens:\n${transcr}\n\nAtualize o resumo em até 150 palavras, em português, na terceira pessoa. Mantenha apenas fatos que aparecem acima: combinados, assuntos pendentes, o que o usuário contou e o clima da relação. Não invente nada.` }],
      { maxTokens: 350, temperatura: 0.2, timeoutMs: 240000 });
    if (r.ok) { await DB.setKv('summary', r.texto); await DB.setKv('summary_upto', lote[lote.length - 1].id); }
  }

  /** Registra algo que aconteceu na casa (entra no contexto da IA e no diário). */
  async function evento(texto) {
    const t = MUNDO.hora();
    await DB.add('events', { content: texto, created: agoraS(), world_day: t.di, hhmm: t.txt });
  }

  return { emConversa, todas, adicionar, conversar, falarPrimeiro, responderPendentes, processarAnalise, evento, norm, CATEGORIAS, ocupada: () => conversando };
})();

/* ---------- diário e sonhos ---------- */
const DIARIO = (() => {
  const TIPOS = ['feliz', 'nostálgico', 'estranho', 'confuso', 'de preocupação', 'de um desejo'];
  let aoDormir = null;
  async function escreverDia(dia, usarIA = true) {
    if ((await DB.todos('diary', { cru: true })).some(d => d.world_day === dia)) return;
    const t0 = MUNDO.tsReal(dia * 1440), t1 = MUNDO.tsReal(dia * 1440 + 1440);
    const msgs = (await DB.todos('messages')).filter(m => m.world_day != null ? m.world_day === dia : (m.created >= t0 && m.created < t1)).slice(0, 60);
    const atvs = (await DB.todos('activity_log')).filter(a => a.world_day === dia).sort((a, b) => a.abs_min - b.abs_min);
    const evs = (await DB.todos('events')).filter(e => e.world_day === dia);
    const st = MUNDO.estado(), t = MUNDO.hora(dia * 1440);
    const titulo = `${t.diaSemana} — dia ${String(t.dia).padStart(2, '0')}/${String(t.mes).padStart(2, '0')}/${t.ano}`;
    const atvTxt = atvs.slice(0, 14).map(a => `${a.hhmm} ${a.activity} (${a.location})`).join('; ') || 'rotina normal do dia';
    const evTxt = evs.slice(-12).map(e => `${e.hhmm} ${e.content}`).join('\n');
    const aprendi = (await DB.todos('memories')).filter(m => m.world_day === dia && !['diario', 'sonho'].includes(m.category)).slice(-8).map(m => '- ' + m.content).join('\n');
    const doUsuario = msgs.filter(m => m.role === 'user');
    const transcr = msgs.slice(-20).map(m => `${m.role === 'assistant' ? 'Ana' : 'Usuário'}: ${String(m.content).slice(0, 160)}`).join('\n');
    let texto = null;
    if (usarIA) {
      const r = await IA.chamar([{ role: 'system', content: 'Você escreve o diário pessoal da Ana, em primeira pessoa, em português, com voz tímida e carinhosa. Use SOMENTE os fatos fornecidos. NÃO invente acontecimentos, pessoas, conversas, felicidade ou tristeza. Quando não houver algo relevante, escreva que foi um dia tranquilo ou \'nada em especial\'.' },
        { role: 'user', content: `Dia: ${titulo}.\nAtividades do dia: ${atvTxt}.\nHumor ao dormir: ${st.mood}. Energia: ${Math.round(st.energy)}/100.\n` +
          (evTxt ? `Momentos com o usuário hoje:\n${evTxt}\n` : '') + (aprendi ? `Coisas que aprendi hoje:\n${aprendi}\n` : '') +
          `Conversas do dia (${doUsuario.length} mensagens do usuário):\n${transcr || '(nenhuma conversa)'}\n\nEscreva o diário neste formato exato, uma linha por item com 1 ou 2 frases:\nAcontecimento mais importante: ...\nO que mais gostei: ...\nO que me deixou feliz: ...\nO que me deixou triste: ...\nQuero lembrar: ...\nReflexão: ...` }],
        { maxTokens: 450, temperatura: 0.7, timeoutMs: 300000 });
      if (r.ok) texto = r.texto.replace(/^"|"$/g, '').trim();
    }
    const comIA = !!texto;
    if (!texto) texto = `Registro automático do dia.\nAtividades: ${atvTxt}.\n` + (evTxt ? `Momentos com o usuário:\n${evTxt}\n` : '') + (aprendi ? `Coisas que aprendi:\n${aprendi}\n` : '') +
      (doUsuario.length ? `Conversei com o usuário (${doUsuario.length} mensagens).\n` : 'Não houve conversas hoje.\n') + `Humor ao dormir: ${st.mood}.`;
    await DB.add('diary', { world_day: dia, title: titulo, content: texto, mood: st.mood, created: Date.now() / 1000 });
    const m = texto.match(/Quero lembrar:\s*(.+)/);
    if (m && !/^\s*(nada|nenhum)/i.test(m[1])) await MEMORIA.adicionar('ana', 'diario', m[1].trim(), 'permanente', 2, 'auto');
    if (comIA) await sonhar(dia, texto);
  }
  async function sonhar(dia, diario) {
    const tipo = TIPOS[Math.abs(dia) % TIPOS.length];
    const r = await IA.chamar([{ role: 'system', content: 'Você escreve sonhos curtos e simbólicos de uma personagem fictícia chamada Ana, em primeira pessoa, em português.' },
      { role: 'user', content: `Escreva um sonho ${tipo} que a Ana teve esta noite (3 a 5 frases). Inspire-se SOMENTE nas experiências, desejos e preocupações deste diário, podendo ser simbólico ou estranho. É imaginação, não um fato real.\n\nDiário:\n${diario}` }],
      { maxTokens: 300, temperatura: 0.9, timeoutMs: 300000 });
    if (!r.ok) return;
    await DB.add('dreams', { world_day: dia, content: r.texto, created: Date.now() / 1000, tipo });
    await MEMORIA.adicionar('ana', 'sonho', 'Sonhou (não aconteceu de verdade): ' + r.texto.replace(/\n/g, ' ').slice(0, 200), 'permanente', 1, 'auto');
  }
  return { escreverDia, dormiu: () => aoDormir?.(), aoDormir: fn => { aoDormir = fn; } };
})();
