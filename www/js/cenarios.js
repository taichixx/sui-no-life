/* =====================================================================
   Visual da Ana: cenários, roupas, poses e rostos.
   Para adicionar um item novo: coloque a imagem na pasta e registre aqui.
   ===================================================================== */
'use strict';
const CENARIOS = (() => {
  const rnd = seed => { const x = Math.sin(seed) * 10000; return x - Math.floor(x); };
  const um = (lista, seed) => lista[Math.floor(rnd(seed) * lista.length) % lista.length];
  const sem = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const C = n => `img/cenarios/${n}.jpg`;

  /* ---------- cenários (fora de casa) ---------- */
  const FOTOS = {
    faculdade: ['faculdade1', 'faculdade2', 'faculdade3'].map(C),
    faculdade_noite: ['faculdade_noite1', 'faculdade_noite2'].map(C),
    sala: ['sala1', 'sala2', 'sala3'].map(C),
    corredor: ['corredor1', 'corredor2', 'corredor3'].map(C),
    refeitorio: ['refeitorio1', 'refeitorio2', 'refeitorio3'].map(C),
    biblioteca: ['biblioteca1', 'biblioteca2', 'biblioteca3'].map(C),
    parque: ['parque1', 'parque2', 'parque3'].map(C),
    terraco: ['terraco1', 'terraco2', 'terraco3'].map(C),
    quarto: ['quarto1', 'quarto2', 'quarto3'].map(C),
    banheiro: ['banheiro1'].map(C),
  };
  /** Palavras do lugar de um encontro → cenário. */
  const PALAVRAS = [
    [/parque|praca|jardim|lago|piquenique|passear|caminhar|sorvete|flor/, 'parque'],
    [/terraco|telhado|cobertura|por do sol|estrela|ceu/, 'terraco'],
    [/biblioteca|livraria|livro|estudar/, 'biblioteca'],
    [/refeitorio|cantina|lanchonete|cafe|cafeteria|restaurante|almoc|jantar|lanche|comer|pizza|hamburg|ramen|sushi/, 'refeitorio'],
    [/sala de aula|aula|classe/, 'sala'],
    [/corredor/, 'corredor'],
    [/faculdade|universidade|campus|escola/, 'faculdade'],
    [/minha casa|meu quarto|sua casa|seu quarto|apartamento|quarto|jogar|game|filme em casa/, 'quarto'],
    [/cidade|shopping|cinema|show|festa|feira|loja|centro/, 'parque'],
  ];
  /** Imagem do lugar onde a Ana está (null = em casa: usa o mapa da casa). */
  function imagem(st, encontro, minAbs, noite) {
    const di = Math.floor(minAbs / 1440);
    if (st.sleeping) return null;
    if (encontro) {
      const s = sem(`${encontro.lugar} ${encontro.atividade}`);
      const tipo = (PALAVRAS.find(([re]) => re.test(s)) || [null, 'parque'])[1];
      if (tipo === 'faculdade' && noite) return um(FOTOS.faculdade_noite, encontro.id || di);
      return um(FOTOS[tipo], (encontro.id || 1) * 7 + di);
    }
    if (st.location === 'Casa') return null;
    if (st.location === 'Faculdade') {
      if (noite) return um(FOTOS.faculdade_noite, di);
      if (st.activity === 'Aula') return um(FOTOS.sala, di);
      return um([...FOTOS.faculdade, ...FOTOS.corredor], di);
    }
    if (st.location === 'Refeitório') return um(FOTOS.refeitorio, di);
    if (st.location === 'Biblioteca') return um(FOTOS.biblioteca, di);
    if (st.location === 'Caminho') return noite ? um(FOTOS.faculdade_noite, di) : um(FOTOS.faculdade, di + 3);
    if (st.location === 'Cidade') return um([...FOTOS.parque, ...FOTOS.terraco], di * 3 + Math.floor((minAbs % 1440) / 180));
    return um(FOTOS.parque, di);
  }

  /* ---------- roupas ---------- */
  // chave → [nome, arquivo, grupo]. As antigas continuam com os nomes de antes.
  const R = (n, g) => [`img/roupas/${n}.webp`, g];
  const ROUPAS = {
    casa: ['Roupa casual (regata)', 'img/sprites_casa.webp', 'casa'],
    uniforme: ['Uniforme da faculdade', 'img/sprites_uniforme.webp', 'faculdade'],
    moletom: ['Moletom', 'img/sprites_moletom.webp', 'casa'],
    gotico: ['Vestido gótico', 'img/sprites_gotico.webp', 'passeio'],
    vestido: ['Vestido longo', 'img/sprites_vestido.webp', 'festa'],
    casaco: ['Casaco', 'img/sprites_casaco.webp', 'passeio'],
    intima: ['Roupa íntima', 'img/sprites_intima.webp', 'oculto'],
    // novas
    blusa_branca: ['Blusa branca e saia', ...R('blusa_branca', 'faculdade')],
    colegial: ['Camisa e saia xadrez', ...R('colegial', 'faculdade')],
    marinheira: ['Uniforme de marinheira', ...R('marinheira', 'faculdade')],
    blazer: ['Blazer com gravata', ...R('blazer', 'faculdade')],
    camisa_social: ['Camisa social e saia preta', ...R('camisa_social', 'faculdade')],
    xadrez_roxo: ['Saia xadrez roxa', ...R('xadrez_roxo', 'faculdade')],
    moletom_preto: ['Moletom preto grandão', ...R('moletom_preto', 'casa')],
    moletom_branco: ['Moletom branco de gatinho', ...R('moletom_branco', 'casa')],
    moletom_gatinho: ['Moletom com orelhinhas (preto)', ...R('moletom_gatinho', 'casa')],
    moletom_orelhas: ['Moletom com orelhinhas (branco)', ...R('moletom_orelhas', 'casa')],
    sueter_lilas: ['Suéter lilás', ...R('sueter_lilas', 'casa')],
    cardiga: ['Cardigã lilás', ...R('cardiga', 'casa')],
    fantasminha: ['Capuz de fantasminha', ...R('fantasminha', 'casa')],
    cropped: ['Cropped e saia', ...R('cropped', 'passeio')],
    top_preto: ['Top preto e saia', ...R('top_preto', 'passeio')],
    cargo: ['Calça cargo', ...R('cargo', 'passeio')],
    jaqueta_preta: ['Jaqueta preta', ...R('jaqueta_preta', 'passeio')],
    jaqueta_branca: ['Jaqueta branca', ...R('jaqueta_branca', 'passeio')],
    ombros_roxo: ['Ombro a ombro (laços roxos)', ...R('ombros_roxo', 'passeio')],
    ombros_preto: ['Ombro a ombro preto', ...R('ombros_preto', 'passeio')],
    ombro_bolsa: ['Vestido preto com bolsa', ...R('ombro_bolsa', 'passeio')],
    guarda_chuva: ['Vestido com guarda-chuva', ...R('guarda_chuva', 'passeio')],
    corset: ['Corset gótico', ...R('corset', 'festa')],
    vestido_fenda: ['Vestido longo com fenda', ...R('vestido_fenda', 'festa')],
    vestido_alcinha: ['Vestido de alcinha', ...R('vestido_alcinha', 'festa')],
    kimono: ['Kimono gótico', ...R('kimono', 'festa')],
    maid: ['Maid', ...R('maid', 'fantasia')],
    maid_classica: ['Maid clássica', ...R('maid_classica', 'fantasia')],
    maid_tiara: ['Maid com tiara', ...R('maid_tiara', 'fantasia')],
    maid_bandeja: ['Maid com bandeja', ...R('maid_bandeja', 'fantasia')],
  };
  const GRUPOS = { casa: '🏠 Em casa', faculdade: '🎓 Faculdade', passeio: '🚶 Passeio', festa: '✨ Festa e encontro', fantasia: '🎀 Fantasia' };
  const doGrupo = g => Object.keys(ROUPAS).filter(k => ROUPAS[k][2] === g);
  /** Roupa automática: muda conforme o lugar e varia de dia para dia. */
  function roupaPara(st, di, noite, encontro, clima, datas = []) {
    if (st.sleeping) return 'casa';
    const tipos = datas.map(d => d.tipo + ':' + (d.f?.nome || ''));
    if (tipos.some(t => t.startsWith('aniv_ana'))) return um(['vestido', 'vestido_fenda', 'vestido_alcinha', 'corset'], di);
    if (tipos.includes('feriado:Halloween')) return um(['moletom_gatinho', 'moletom_orelhas', 'gotico', 'kimono'], di);
    if (tipos.some(t => /Natal/.test(t))) return um(['vestido', 'sueter_lilas', 'vestido_alcinha'], di);
    const fora = st.location !== 'Casa';
    if (clima && fora && clima.molhado && !['Faculdade', 'Refeitório'].includes(st.location)) return 'guarda_chuva';
    if (clima && clima.frio && !encontro) return fora ? um(['casaco', 'jaqueta_preta', 'jaqueta_branca', 'cardiga'], di * 3) : um(['moletom', 'moletom_preto', 'sueter_lilas', 'moletom_branco', 'fantasminha'], di * 3);
    if (clima && clima.calor && !fora && !noite) return um(['casa', 'cropped', 'top_preto'], di * 5);
    if (encontro) return um([...doGrupo('festa'), 'gotico', 'ombros_roxo', 'ombro_bolsa', 'cropped'], (encontro.id || 1) * 13);
    if (['Faculdade', 'Refeitório'].includes(st.location) || st.activity === 'Preparando-se') return um(doGrupo('faculdade'), di * 5);
    if (st.location === 'Cidade') return um(doGrupo('passeio'), di * 7);
    if (st.location === 'Biblioteca' || st.location === 'Caminho') return um(['casaco', 'cardiga', 'jaqueta_preta', 'jaqueta_branca', 'blazer'], di * 11);
    return noite ? um(['casa', 'moletom', 'fantasminha', 'moletom_branco'], di * 3) : um(doGrupo('casa'), di * 17);
  }

  /* ---------- poses ---------- */
  const P = n => `img/poses/${n}.webp`;
  const POSES = {
    sentada: ['sentada_joelhos', 'abraca_joelhos', 'sentada_chao', 'sentada_tenis', 'sentada_gato', 'maos_rosto', 'pelucia', 'ajoelhada', 'de_quatro', 'banquinho'],
    deitada: ['deitada', 'deitada_bracos', 'deitada_mini'],
  };
  const tipoPose = n => POSES.deitada.includes(n) ? 'deitada' : 'sentada';
  /** Pose automática pelo que ela está fazendo em casa (null = em pé). */
  function posePara(st, di, h) {
    if (st.sleeping || st.location !== 'Casa') return null;
    const bloco = Math.floor(h * 2);           // muda a cada meia hora
    if (st.activity === 'Descansando') return um(POSES.deitada, di * 3 + bloco);
    if (['Lendo', 'Assistindo anime'].includes(st.activity)) return um(POSES.sentada, di * 5 + bloco);
    return null;
  }

  /* ---------- rostos (vários para cada emoção) ---------- */
  const NOVOS = {
    neutra: ['a00', 'b04', 'c01', 'd00'], irritada: ['a01', 'a04', 'b00', 'b03', 'c03', 'd01', 'd04', 'd05'], preocupada: ['a02', 'c00', 'c06'],
    cansada: ['a03', 'b07', 'c09', 'd03', 'e00'], reservada: ['a05', 'a07', 'b01', 'c04'], timida: ['a06', 'b08', 'c10', 'd06'], feliz: ['a08'],
    triste: ['b02', 'c11'], surpresa: ['b05', 'c07', 'd02'], chocada: ['b06'], carinhosa: ['c02', 'c05'], animada: ['c08', 'd08'], feliz1: ['d07'], dormindo: ['e01'],
  };
  const ROSTOS = {};
  for (const k of ['surpresa', 'timida', 'preocupada', 'feliz1', 'neutra', 'feliz', 'carinhosa', 'chocada', 'triste', 'animada', 'reservada', 'irritada', 'cansada']) ROSTOS[k] = [`img/faces_${k}.webp`];
  for (const [k, l] of Object.entries(NOVOS)) ROSTOS[k] = [...(ROSTOS[k] || []), ...l.map(c => `img/rostos/${k}_${c}.webp`)];
  ROSTOS.feliz = [...ROSTOS.feliz, ...ROSTOS.feliz1];
  ROSTOS.animada = [...ROSTOS.animada, ...ROSTOS.feliz1];
  let sorteio = 0;
  /** Um rosto da emoção (sorteia entre as variações a cada mudança). */
  const rosto = emo => { const l = ROSTOS[emo] || ROSTOS.neutra; return l[(sorteio++ * 7 + Math.floor(Math.random() * 97)) % l.length]; };

  return { imagem, FOTOS, ROUPAS, GRUPOS, doGrupo, roupaPara, POSES, tipoPose, posePara, ROSTOS, rosto };
})();
