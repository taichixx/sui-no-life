/* =====================================================================
   Loja: dinheiro, trabalho (1 hora do mundo = 1.000) e itens com função.
   Os itens ficam na sua mochila até você dar para a Ana ou usar.
   ===================================================================== */
'use strict';
const LOJA = (() => {
  const I = n => `img/itens/${n}.webp`;
  // tipo: comida | flor | mimo | acessorio | perfume | especial
  // a/t/v/en = afinidade, confiança, humor, energia; min = afinidade mínima para ela se sentir à vontade com o presente
  const ITENS = {
    pirulito: { n: 'Pirulito', p: 1000, tipo: 'comida', a: 0.6, t: 0.3, v: 4, en: 3, f: '*Ana coloca o pirulito na boca e sorri.* Hehe... doce de uva!' },
    chocolate: { n: 'Barra de chocolate', p: 1000, tipo: 'comida', a: 0.8, t: 0.4, v: 5, en: 5, f: '*Ana quebra um pedaço e te oferece.* Metade é sua. Eu insisto.' },
    bubble_tea: { n: 'Bubble tea', p: 1000, tipo: 'comida', a: 0.8, t: 0.4, v: 5, en: 4, f: '*Ana toma um gole e os olhos brilham.* As bolinhas! Eu amo isso.' },
    macarons: { n: 'Macarons', p: 1500, tipo: 'comida', a: 1, t: 0.5, v: 6, en: 4, f: '*Ana segura um macaron lilás com cuidado.* É bonito demais pra comer... (comeu.)' },
    cupcake: { n: 'Cupcake', p: 1500, tipo: 'comida', a: 1, t: 0.5, v: 6, en: 5, f: '*Ana tira a cereja e te dá.* Pra você. O resto é meu.' },
    frappe: { n: 'Frappé', p: 1500, tipo: 'comida', a: 1, t: 0.5, v: 5, en: 8, f: '*Ana toma e suspira.* Era exatamente disso que eu precisava hoje.' },
    bolo: { n: 'Fatia de bolo', p: 2000, tipo: 'comida', a: 1.2, t: 0.6, v: 7, en: 6, f: '*Ana come devagar, saboreando.* De frutas vermelhas... você acertou em cheio.' },
    bombons: { n: 'Caixa de bombons', p: 3000, tipo: 'comida', a: 2, t: 1, v: 8, en: 5, min: 30, f: '*Ana abre a caixa de coração e cora.* Uma caixa... em formato de coração? *Ela esconde o sorriso.*' },
    buque_roxo: { n: 'Buquê de rosas roxas', p: 3000, tipo: 'flor', a: 2.5, t: 1.5, v: 8, min: 35, f: '*Ana abraça o buquê.* Roxas... a minha cor favorita. Ninguém nunca me deu flores assim.' },
    buque_branco: { n: 'Buquê de rosas brancas', p: 3000, tipo: 'flor', a: 2.5, t: 1.8, v: 7, min: 35, f: '*Ana cheira as flores, emocionada.* São tão delicadas... vou colocar na janela.' },
    buque_misto: { n: 'Buquê roxo e branco', p: 4000, tipo: 'flor', a: 3, t: 2, v: 9, min: 40, f: '*Ana fica sem palavras, segurando o buquê com as duas mãos.* ...Obrigada. De verdade.' },
    buque_vermelho: { n: 'Buquê de rosas vermelhas', p: 5000, tipo: 'flor', a: 4, t: 2, v: 10, min: 60, f: '*Ana fica vermelha como as rosas.* V-vermelhas... você sabe o que isso significa, né? *Ela sorri, tímida.*' },
    caixa_rosas: { n: 'Caixa de rosas em coração', p: 12000, tipo: 'flor', a: 6, t: 3, v: 15, min: 75, f: '*Ana leva as mãos à boca.* Isso é... lindo demais. *Os olhos dela marejam.* Eu vou guardar pra sempre.' },
    baloes: { n: 'Balões de coração', p: 2000, tipo: 'mimo', a: 1.5, t: 0.8, v: 7, f: '*Ana segura os balões e ri.* Pareço criança... mas eu amei!' },
    vela: { n: 'Vela aromática', p: 2500, tipo: 'mimo', a: 1.5, t: 1, v: 6, f: '*Ana sente o cheiro.* Lavanda... vou acender antes de dormir.' },
    livro: { n: 'Livro de fantasia', p: 3000, tipo: 'mimo', a: 2, t: 1.5, v: 7, f: '*Ana abraça o livro.* Você lembrou que eu gosto... vou ler hoje à noite.' },
    almofada_gato: { n: 'Almofada de gatinho', p: 3500, tipo: 'mimo', a: 2, t: 1, v: 8, f: '*Ana aperta a almofada contra o rosto.* É fofinha demais! Vai morar na minha cama.' },
    urso: { n: 'Urso de pelúcia', p: 4000, tipo: 'mimo', a: 2.5, t: 1.2, v: 9, f: '*Ana abraça o urso com força.* Vou chamar ele de... segredo. *Ela ri.*' },
    almofada_coracao: { n: 'Almofada de coração', p: 4000, tipo: 'mimo', a: 2.5, t: 1.2, v: 8, min: 45, f: '*Ana segura a almofada e desvia o olhar.* Um coração... *(o meu está acelerado.)*' },
    caixa_surpresa: { n: 'Caixa surpresa', p: 5000, tipo: 'especial', f: '' },
    xuxinha: { n: 'Xuxinha preta', p: 1000, tipo: 'acessorio', a: 0.8, t: 0.6, v: 4, f: '*Ana prende o cabelo na hora.* Ficou bom? Combina comigo?' },
    chaveiro_gato: { n: 'Chaveiro de gatinho', p: 1500, tipo: 'acessorio', a: 1, t: 0.6, v: 5, f: '*Ana prende na mochila.* Agora ele vai comigo pra faculdade.' },
    chaveiro_borboleta: { n: 'Chaveiro de borboleta', p: 1500, tipo: 'acessorio', a: 1, t: 0.6, v: 5, f: '*Ana balança o chaveiro.* Uma borboleta roxa... é a minha cara.' },
    laco_preto: { n: 'Laço preto', p: 2000, tipo: 'acessorio', a: 1.2, t: 0.8, v: 5, f: '*Ana coloca o laço no cabelo.* Assim?' },
    laco_roxo: { n: 'Laço roxo', p: 2000, tipo: 'acessorio', a: 1.2, t: 0.8, v: 5, f: '*Ana amarra o laço e gira.* Roxo! Você me conhece mesmo.' },
    presilha: { n: 'Presilha de borboleta', p: 2000, tipo: 'acessorio', a: 1.2, t: 0.8, v: 5, f: '*Ana prende a presilha na franja.* Vou usar amanhã na aula.' },
    laco_grande: { n: 'Laço grande de veludo', p: 2500, tipo: 'acessorio', a: 1.4, t: 0.9, v: 6, f: '*Ana passa os dedos no veludo.* É macio... e elegante.' },
    tiara_gato: { n: 'Tiara de orelhinhas', p: 3000, tipo: 'acessorio', a: 1.5, t: 1, v: 7, f: '*Ana coloca a tiara e faz pose.* ...Miau? *Ela esconde o rosto, morrendo de vergonha.*' },
    choker: { n: 'Choker de coração', p: 5000, tipo: 'acessorio', a: 2.5, t: 1.5, v: 7, min: 45, f: '*Ana segura o choker diante do espelho.* Fica bem com as minhas roupas... obrigada.' },
    brincos: { n: 'Brincos de ametista', p: 6000, tipo: 'acessorio', a: 3, t: 2, v: 8, min: 45, f: '*Ana coloca os brincos e prende o cabelo atrás da orelha.* Estão brilhando... como estou?' },
    colar: { n: 'Colar de borboleta', p: 8000, tipo: 'acessorio', a: 4, t: 2.5, v: 10, min: 55, f: '*Ana vira de costas.* Coloca pra mim? *Ela segura o cabelo, vermelha.*' },
    relogio: { n: 'Relógio', p: 9000, tipo: 'acessorio', a: 3, t: 2.5, v: 8, min: 50, f: '*Ana coloca o relógio no pulso.* Agora não tenho desculpa pra me atrasar. *Ela ri.*' },
    anel_ametista: { n: 'Anel de ametista', p: 10000, tipo: 'acessorio', a: 5, t: 3, v: 12, min: 70, f: '*Ana olha o anel por um longo tempo.* É... para eu usar? *Ela coloca devagar.* Cabe direitinho.' },
    perfume: { n: 'Perfume', p: 6000, tipo: 'perfume', a: 2.5, t: 1.5, v: 8, min: 40, f: '*Ana borrifa no pulso e sorri.* Cheiro de flor... vou usar quando a gente sair.' },
    perfume_roxo: { n: 'Perfume de lavanda', p: 7000, tipo: 'perfume', a: 3, t: 1.8, v: 9, min: 45, f: '*Ana fecha os olhos sentindo o perfume.* Lavanda... me acalma. Você pensou em tudo.' },
    // especiais (têm função própria)
    chave: { n: 'Chave do quarto', p: 5000, tipo: 'especial', usa: 'Abre o quarto da Ana (ela ainda precisa aceitar você lá).' },
    carta: { n: 'Carta', p: 1000, tipo: 'especial', usa: 'Você escreve uma carta e entrega. Ela lê e responde.' },
    bilhete: { n: 'Bilhete', p: 1000, tipo: 'especial', usa: 'Deixe um recado quando ela estiver dormindo ou fora. Ela lê quando puder.' },
    cadeado: { n: 'Cadeado do amor', p: 6000, tipo: 'especial', usa: 'Num encontro, prendam juntos o cadeado. Precisa de afinidade 75.' },
    celular: { n: 'Celular novo', p: 15000, tipo: 'especial', usa: 'Presente: ela passa a te mandar mais mensagens.' },
    coracao_cristal: { n: 'Coração de cristal', p: 15000, tipo: 'especial', usa: 'Presente raro. Só aparece com 6 corações de amor.' },
    anel_compromisso: { n: 'Anel de compromisso', p: 30000, tipo: 'especial', usa: 'Pedir a Ana em namoro. Precisa de afinidade 85 e confiança 75.' },
    pocao: { n: 'Poção do amor', p: 2000, tipo: 'especial', usa: 'Brincadeira: ela ri de você. (Não funciona. Ou funciona?)' },
  };
  const CATS = [['comida', '🍬 Doces e bebidas'], ['flor', '💐 Flores'], ['mimo', '🧸 Mimos'], ['acessorio', '🎀 Acessórios'], ['perfume', '🌸 Perfumes'], ['especial', '🔑 Especiais']];
  const TRABALHOS = [['cafe', '☕ Cafeteria'], ['livraria', '📚 Livraria'], ['entregas', '🛵 Entregas'], ['aulas', '✏ Aulas particulares']];
  const POR_HORA = 1000;
  const INICIO = () => ({ dinheiro: 3000, mochila: {}, ganhou: [] });   // começa com 3.000 para os primeiros mimos
  let dados = INICIO();
  async function carregar() { dados = { ...INICIO(), ...((await DB.kv('loja')) || {}) }; }
  const salvar = () => DB.setKv('loja', dados);
  const fmt = n => n.toLocaleString('pt-BR');
  const tem = id => (dados.mochila[id] || 0) > 0;
  async function tirar(id) { dados.mochila[id]--; if (dados.mochila[id] <= 0) delete dados.mochila[id]; await salvar(); }

  async function comprar(id) {
    DB.marcarAlterado();
    const it = ITENS[id]; if (!it) return { erro: 'Item desconhecido' };
    if (id === 'coracao_cristal' && MUNDO.estado().affinity < 95) return { erro: 'O coração de cristal só aparece com 6 corações de amor.' };
    if (dados.dinheiro < it.p) return { erro: `Falta dinheiro: custa ${fmt(it.p)} e você tem ${fmt(dados.dinheiro)}.` };
    dados.dinheiro -= it.p; dados.mochila[id] = (dados.mochila[id] || 0) + 1; await salvar(); return { ok: true };
  }
  /** Trabalhar: o tempo passa e você ganha 1.000 por hora. */
  async function trabalhar(tipo, horas) {
    DB.marcarAlterado();
    horas = Math.max(1, Math.min(8, Math.round(horas)));
    const r = await MUNDO.pular(MUNDO.minAbs() + horas * 60); if (r.erro) return r;
    const ganho = horas * POR_HORA; dados.dinheiro += ganho; await salvar();
    const nome = (TRABALHOS.find(t => t[0] === tipo) || TRABALHOS[0])[1].replace(/^\S+\s/, '');
    await MEMORIA.evento(`O usuário passou ${horas} hora(s) trabalhando (${nome}).`);
    return { ok: true, ganho };
  }

  /** Itens que dá para entregar como presente agora. */
  const presentes = () => Object.keys(dados.mochila).filter(id => ITENS[id] && (ITENS[id].tipo !== 'especial' || ['caixa_surpresa', 'celular', 'coracao_cristal', 'anel_compromisso', 'pocao', 'carta'].includes(id)));
  /** Entrega um presente. Devolve {txt, emo, efeito} (ou {erro}). */
  async function dar(id, extra) {
    DB.marcarAlterado();
    if (!tem(id)) return { erro: 'Você não tem esse item.' };
    const st = MUNDO.estado(), it = ITENS[id];
    if (st.mood === 'Irritada' && id !== 'chocolate') return { txt: '*Ana cruza os braços.* Hoje não, tá? Guarda isso.', emo: 'irritada' };
    if (id === 'caixa_surpresa') {
      const opc = Object.keys(ITENS).filter(k => ITENS[k].tipo !== 'especial' && ITENS[k].p <= 6000);
      const sorteado = opc[Math.floor(Math.random() * opc.length)];
      await tirar(id); dados.mochila[sorteado] = (dados.mochila[sorteado] || 0) + 1; await salvar();
      const r = await dar(sorteado); return { ...r, txt: `*Ana abre a caixa surpresa...* Era: ${ITENS[sorteado].n}! ` + r.txt };
    }
    if (id === 'anel_compromisso') {
      if (dados.namorando != null) return { erro: 'Vocês já estão namorando 💜' };
      if (st.affinity < 85 || st.trust < 75) {
        await MUNDO.efeito(0.5, 0.5, 0, 'anel_cedo');
        return { txt: '*Ana olha o anel, e depois para você, com os olhos cheios.* Eu... ainda não estou pronta. Mas eu fiquei muito feliz que você pensou nisso. Guarda pra mim? 💜', emo: 'timida', manteve: true };
      }
      await tirar(id); await DB.setKv('namorando', MUNDO.hora().di); dados.namorando = MUNDO.hora().di; await MUNDO.efeito(8, 6, 25, 'namoro');
      await MEMORIA.adicionar('ana', 'relacionamento', 'O usuário me pediu em namoro com um anel de compromisso, e eu aceitei. Agora somos namorados.', 'permanente', 3, 'auto');
      await MEMORIA.evento('O usuário pediu a Ana em namoro com um anel de compromisso. Ela aceitou, chorando de felicidade.');
      dados.ganhou.push(id); await salvar();
      return { txt: '*Ana cobre a boca com as mãos e as lágrimas descem.* Sim... sim! Eu aceito! *Ela te abraça forte.* Agora a gente é... namorados. 💜', emo: 'carinhosa', grande: true };
    }
    if (id === 'pocao') { await tirar(id); await MUNDO.efeito(0.5, 0.3, 4, 'pocao'); return { txt: '*Ana lê o rótulo e cai na risada.* "Poção do amor"?! Bobo... *(Ela bebe mesmo assim.)* ...Não mudou nada. Eu já gostava de você antes.', emo: 'feliz' }; }
    if (id === 'carta') {
      await tirar(id); const texto = String(extra || '').trim().slice(0, 1500);
      await MEMORIA.evento(`O usuário entregou uma carta para a Ana. Na carta estava escrito: "${texto}"`);
      await MUNDO.efeito(2, 2, 8, 'carta'); dados.ganhou.push(id); await salvar();
      return { txt: null, carta: texto };
    }
    if (id === 'celular') { await tirar(id); await DB.setKv('celular_novo', true); await MUNDO.efeito(3, 2, 10, 'celular'); dados.ganhou.push(id); await salvar(); return { txt: '*Ana liga o celular e os olhos brilham.* Novo?! Agora vou te mandar mensagem toda hora, hein. Você pediu. 📱', emo: 'animada' }; }
    // presente comum
    const cedo = it.min && st.affinity < it.min;
    const k = 'presente_' + it.tipo;
    await tirar(id);
    await MUNDO.efeito((it.a || 1) * (cedo ? 0.4 : 1), (it.t || 0.5) * (cedo ? 0.4 : 1), (it.v || 4) * (cedo ? 0.5 : 1), k);
    if (it.en) { st.energy = MUNDO.clamp(st.energy + it.en); await MUNDO.salvar(); }
    if (it.tipo !== 'comida') dados.ganhou = [...dados.ganhou, id].slice(-40);
    await salvar();
    await MEMORIA.evento(`O usuário deu de presente à Ana: ${it.n}.`);
    if (['acessorio', 'perfume'].includes(it.tipo) || it.p >= 5000) await MEMORIA.adicionar('ana', 'relacionamento', `Ganhei do usuário: ${it.n}.`, 'permanente', it.p >= 8000 ? 3 : 2, 'auto');
    const txt = cedo ? `*Ana fica sem jeito com o presente.* É... muito, pra agora. Mas obrigada. *(Ela guarda com cuidado.)*` : it.f;
    return { txt, emo: cedo ? 'timida' : it.tipo === 'comida' ? 'feliz' : 'carinhosa', grande: !cedo && it.p >= 5000 };
  }
  /** Para a IA: o que ela já ganhou de você. */
  function textoPrompt() {
    const g = [...new Set(dados.ganhou)].map(id => ITENS[id]?.n).filter(Boolean);
    const nam = dados.namorando != null ? 'Vocês são NAMORADOS (ele te pediu em namoro com um anel e você aceitou).\n' : '';
    return nam + (g.length ? 'Presentes que você ganhou do usuário e guarda com carinho: ' + g.slice(-12).join(', ') + '.' : '');
  }

  return { namorando: () => dados.namorando != null, ITENS, CATS, TRABALHOS, POR_HORA, carregar, comprar, trabalhar, presentes, dar, tem, textoPrompt, fmt, icone: id => I(id),
    dinheiro: () => dados.dinheiro, mochila: () => ({ ...dados.mochila }), usarBilhete: async () => { if (!tem('bilhete')) return false; await tirar('bilhete'); return true; },
    usarCadeado: async () => { if (!tem('cadeado')) return false; await tirar('cadeado'); dados.ganhou.push('cadeado'); await salvar(); return true; } };
})();
