/* =====================================================================
   Casa da Ana: mapa, cômodos, menus (carinho, presentes, dormir, roupa),
   cenas fechadas e convites. Agora usa o estado REAL da Ana (MUNDO).
   ===================================================================== */
'use strict';
const CASA = (() => {
  const $ = id => document.getElementById(id);
  const IMG = {
    house: 'img/house.jpeg', quarto: 'img/quarto.jpeg',
    rooms: { musica: 'img/rooms_musica.jpeg', cozinha: 'img/rooms_cozinha.jpeg', biblioteca: 'img/rooms_biblioteca.jpeg', hall: 'img/rooms_hall.jpeg' },
    sprites: Object.fromEntries(Object.entries(CENARIOS.ROUPAS).map(([k, r]) => [k, r[1]])),
  };
  // Estado só da tela (o estado da Ana vem do MUNDO)
  const S = { loc: 'mapa', menu: 'root', first: {}, convitesDia: -1, convites: 0, busy: false, emo: null, roupa: null, roupaDia: -1, pose: null, testePose: 'auto', testeRoupa: 'auto', testeSit: 'auto', rotulo: '' };
  const A = () => MUNDO.estado();
  const ROOMS = {
    musica: { nome: 'Sala de música', hot: [3, 6, 45, 41] }, cozinha: { nome: 'Cozinha', hot: [52, 6, 45, 41] },
    biblioteca: { nome: 'Biblioteca', hot: [3, 52, 45, 43] }, hall: { nome: 'Hall e escada', hot: [52, 52, 45, 43] }, quarto: { nome: 'Quarto da Ana' },
  };
  const tone = () => A().trust < 25 ? 'shy' : (A().trust < 55 ? 'mid' : 'open');
  const pick = o => typeof o === 'string' ? o : (o[tone()] || o.mid || Object.values(o)[0]);
  const noite = () => MUNDO.ehNoite();
  const emCasa = () => A().location === 'Casa' && !A().sleeping;

  /* ---------- cena / imagens ---------- */
  /** Imagem do lugar onde a Ana está, se existir um cenário para ele. */
  const cenaFora = () => CENARIOS.imagem(A(), AGENDA.ativo(), MUNDO.minAbs(), noite());
  let mapaFora = null;
  function showMap() {
    S.loc = 'mapa';
    mapaFora = cenaFora();
    $('stage').classList.toggle('map', !mapaFora);
    $('view').style.backgroundImage = `url(${mapaFora || IMG.house})`;
    $('hots').innerHTML = '';
    if (!mapaFora) Object.entries(ROOMS).forEach(([k, r]) => {
      if (!r.hot) return; const h = document.createElement('div'); h.className = 'hot';
      h.style.cssText = `left:${r.hot[0]}%;top:${r.hot[1]}%;width:${r.hot[2]}%;height:${r.hot[3]}%`; h.textContent = r.nome; h.onclick = () => enter(k); $('hots').appendChild(h);
    });
    atualizarMapa(); applyTint(); refreshAna();
  }
  /** Aviso sobre o mapa: dormindo, em aula ou fora de casa. */
  function atualizarMapa() {
    const st = A(), lk = $('lock');
    if (S.loc !== 'mapa') { lk.style.display = 'none'; return; }
    let txt = '';
    if (st.sleeping) txt = '💤 A Ana está dormindo.<span class="small">A casa está em silêncio. Ela acorda pela manhã (6h nos dias de semana, 8h no fim de semana).</span>';
    else if (st.activity === 'Aula' && !mapaFora) txt = `📚 A Ana está na aula (${st.location}).<span class="small">Dá para mandar mensagem baixinho. Ela volta para casa por volta das 17h.</span>`;
    lk.innerHTML = txt; lk.style.display = txt ? 'grid' : 'none';
    $('place').textContent = st.sleeping ? 'Casa — noite' : (emCasa() ? 'Mapa da casa — toque num cômodo' : mapaFora ? `${st.location} — ${st.activity}` : `Ana está fora: ${st.location} (${st.activity})`);
  }
  function showRoom(k) {
    if (S.loc !== k) S.pose = null;
    S.loc = k; S.menu = 'root'; $('stage').classList.remove('map'); $('hots').innerHTML = ''; $('lock').style.display = 'none';
    $('view').style.backgroundImage = `url(${k === 'quarto' ? IMG.quarto : IMG.rooms[k]})`;
    $('place').textContent = ROOMS[k].nome; applyTint(); refreshAna();
  }
  function applyTint() {
    const c = VIDA.clima(), fora = S.loc === 'mapa' && !!mapaFora;
    $('tint').style.background = noite() ? (c.molhado ? 'rgba(6,8,40,.5)' : 'rgba(8,8,48,.38)')
      : c.tipo === 'tempestade' ? 'rgba(30,35,70,.42)' : c.tipo === 'chuva' ? 'rgba(40,50,90,.32)' : c.tipo === 'nublado' ? 'rgba(80,85,110,.2)' : 'rgba(255,150,60,.10)';
    // Chuva: forte lá fora; nos cômodos, só um pouco (pela janela).
    const ch = $('chuva'); ch.classList.toggle('on', c.molhado); ch.classList.toggle('forte', c.tipo === 'tempestade' && fora);
    ch.style.opacity = c.molhado ? (fora || S.loc === 'mapa' ? '' : '.25') : '';
    const vis = TELAS.casaVisivel();
    SOM.ambiente({ chuva: vis && c.molhado ? (c.tipo === 'tempestade' && (fora || S.loc === 'mapa') ? 2 : 1) : 0, casa: vis && !A().sleeping });
  }
  function fadeTo(fn) { const v = $('view'); v.style.opacity = 0; setTimeout(() => { fn(); v.style.opacity = 1; }, 320); }

  /* ---------- diálogo ---------- */
  let typer = null, full = '', typing = false;
  /** Mostra a fala enquanto ela chega da IA (sem efeito de digitação); o rosto acompanha o trecho mais recente. */
  function falaAoVivo(t) {
    clearInterval(typer); typing = false; full = String(t || ''); $('text').textContent = full; $('hint').textContent = '';
    $('spw').classList.add('talking');
    const partes = full.split(/(\*[^*\n]+\*|[^*]*?[.!?…]+(?:\s|$))/g).filter(Boolean);
    for (let i = partes.length - 1; i >= 0; i--) { const e = emoFromText(partes[i]); if (e) { if (e !== S.emo) { S.emo = e; refreshAna(); const s = $('spw'); s.classList.remove('pulo'); void s.offsetWidth; s.classList.add('pulo'); } break; } }
  }
  function say(t, done, emo, instantaneo) {
    clearInterval(typer); full = String(t || ''); typing = true; $('text').textContent = instantaneo ? full : ''; $('hint').textContent = instantaneo ? '' : 'toque para pular';
    // Divide a fala em trechos (ações e frases); cada trecho pode ter a sua expressão.
    const trechos = []; let pos = 0;
    for (const p of full.split(/(\*[^*\n]+\*|[^*]*?[.!?…]+(?:\s|$))/g)) { if (!p) continue; const e = emoFromText(p); if (e) trechos.push([pos, e]); pos += p.length; }
    S.emo = emo || (instantaneo ? (trechos.length ? trechos[trechos.length - 1][1] : S.emo) : (trechos[0] && trechos[0][1])) || emoFromText(full); refreshAna(); $('spw').classList.add('talking');
    let i = 0, tr = 0; const passo = full.length > 400 ? 3 : 1, ms = instantaneo ? 0 : CONFIG.msPorLetra();
    const trocar = () => {
      while (tr < trechos.length && trechos[tr][0] <= i) {
        const e = trechos[tr++][1];
        if (e !== S.emo && !(emo && tr === 1)) { S.emo = e; refreshAna(); const s = $('spw'); s.classList.remove('pulo'); void s.offsetWidth; s.classList.add('pulo'); }
      }
    };
    if (!ms) { setTimeout(finish, 0); } else typer = setInterval(() => { i += passo; $('text').textContent = full.slice(0, i); trocar(); if (i >= full.length) finish(); }, ms);
    function finish() { clearInterval(typer); typing = false; $('spw').classList.remove('talking'); $('text').textContent = full; $('hint').textContent = ''; $('dialog').onclick = null; done && done(); }
    $('dialog').onclick = () => { if (typing) finish(); };
  }
  function setChoices(list) {
    const c = $('choices'); c.innerHTML = '';
    list.forEach(o => { const b = document.createElement('button'); b.textContent = o.t; if (o.locked) b.classList.add('locked');
      b.onclick = () => { if (MEMORIA.ocupada()) return; S.rotulo = o.t.replace(/^🔒\s*/, ''); o.run(); }; c.appendChild(b); });
  }
  const toast = t => TELAS.toast(t);
  /** Ganho/perda com teto diário (no MUNDO). Mostra o resultado. */
  async function fx(a = 0, t = 0, e = 0, key) {
    DB.marcarAlterado();
    const r = await MUNDO.efeito(a, t, e, key);
    const parts = []; if (r.da) parts.push((r.da > 0 ? '+' : '') + r.da + ' afinidade'); if (r.dt) parts.push((r.dt > 0 ? '+' : '') + r.dt + ' confiança');
    if (r.da > 0 && A().affinity >= 70) TELAS.coracoes();
    if (parts.length) toast(parts.join(' · ')); else if (r.teto) toast('A Ana já se aproximou bastante hoje. Amanhã rende mais.');
    TELAS.atualizarTopo();
  }
  /** Guarda o momento para a IA e o diário lembrarem. */
  function lembrar(txt) { MEMORIA.evento(txt || `${ROOMS[S.loc]?.nome || 'Casa'}: ${S.rotulo}`); }

  /* ---------- conteúdo dos cômodos ---------- */
  const OPTS = {
    musica: () => [
      { t: 'Pedir para ela tocar uma música', run: () => act('mu1', 2, 1, 0, { shy: '*Ana mexe nos dedos, sem jeito.* E-eu só sei coisas simples... mas tudo bem. *Ela toca baixinho, de olhos fechados.*', mid: '*Ana sorri de canto e ajeita a partitura.* Vou tocar a que mais gosto. Não ri se eu errar, tá? *Uma melodia suave enche a sala.*', open: '*Ana toca com um sorriso tranquilo e olha para você no meio da música.* Essa eu toquei pensando em você... ah, esquece, falei demais! (Será que percebeu?)' }) },
      { t: 'Sentar ao lado dela no banco', run: () => A().trust < 20 ? act('mu2', 0, 1, 0, '*Ana se afasta um pouquinho, vermelha.* D-desculpa... é que não estou acostumada. *Depois de um instante, volta a sorrir de leve.*') : act('mu2', 1, 1.5, 0, { mid: '*Ana abre espaço no banco.* Pode sentar... *Os ombros dela relaxam aos poucos.*', open: '*Ana encosta o ombro no seu sem pensar e fica um instante em silêncio.* ...Gosto quando você fica por perto.' }) },
      { t: 'Olhar o vitral da janela', run: () => act('mu3', 0.5, 0, 0, '*Ana acompanha o seu olhar.* Quando chove, as cores caem no chão em manchinhas roxas. É a minha parte favorita da casa.') },
    ],
    cozinha: () => [
      { t: 'Pedir um sorvete', run: () => act('co1', 2, 0.5, 1, { shy: '*Os olhos dela brilham.* Tem de uva... é o meu favorito. *Ela estende uma colher, evitando olhar.*', mid: '*Ana ri baixinho.* Você acertou o ponto fraco. Divide comigo?', open: '*Ana pega duas colheres sem perguntar.* Só você me faz comer sorvete antes do jantar. *Ela sorri.*' }) },
      { t: 'Ajudar a fazer um chá', run: () => act('co2', 1.5, 1, 1, '*Ana põe a água no fogão a lenha e pega duas xícaras roxas.* Camomila com um pouquinho de mel. (Esse cheirinho me acalma.)') },
      { t: 'Perguntar o que ela gosta de cozinhar', run: () => act('co3', 1, 1, 0, { shy: '*Ana pensa um pouco.* Coisas fáceis... pão, às vezes. Aprendi sozinha.', mid: '*Ana aponta o pão em cima da mesa.* Fiz hoje de manhã. Ficou meio torto, mas está bom.', open: '*Ana te puxa pela manga até a mesa.* Eu estava querendo te mostrar esse pão. Prova?' }) },
    ],
    biblioteca: () => [
      { t: 'Ler um livro juntos', run: () => act('bi1', 2, 1, 2, { shy: '*Ana segura o livro com cuidado.* É um romance de fantasia... posso ler só um pedacinho em voz alta?', mid: '*Ana se acomoda no sofá e abre espaço.* Esse é o meu favorito. Lê comigo?', open: '*Ana apoia a cabeça no encosto, perto de você.* Continua lendo... gosto da sua voz.' }) },
      { t: 'Assistir um anime', run: () => act('bi2', 2, 1, 1, '*Ana liga o projetor pequeno e puxa uma manta roxa.* Tem um novo que eu estava esperando para ver com alguém. *Ela fica com os olhos grudados na tela, mas sorri toda hora.*') },
      { t: 'Perguntar do violoncelo', run: () => act('bi3', 0.5, 1, 0, '*Ana olha para o violoncelo no canto.* Era de uma pessoa que... gostava de mim, quando eu era pequena. *Ela pisca devagar.* Um dia eu conto direito.') },
      { t: 'Perguntar sobre o passado dela', run: () => A().trust < 50 ? act('bi4', 0, -0.5, 0, '*Ana abraça os joelhos e desvia o olhar.* Ainda não... desculpa. Não é que eu não confie em você, é que... é difícil. *Ela força um sorriso.*') : act('bi4', 1, 3, -2, '*Ana respira fundo.* Na escola... eu era a esquisita. Riam do meu cabelo, das minhas coisas. *Ela aperta as mãos.* Mas aqui, com você, parece que não preciso me esconder tanto.') },
    ],
    hall: () => [
      { t: 'Olhar o relógio de pêndulo', run: () => act('ha1', 0.5, 0, 0, '*Ana olha para o relógio.* Ele atrasa cinco minutos todo dia e eu nunca conserto. Acho que me acostumei com a hora dele.') },
      { t: 'Subir a escada para o quarto dela', run: () => tryBedroom() },
    ],
    quarto: () => [
      { t: 'Sentar na poltrona perto da janela', run: () => act('qu1', 1.5, 1.5, 0, { mid: '*Ana senta na beira da cama, de frente para você, sem saber onde pôr as mãos.* É... estranho ter alguém aqui. Mas é bom estranho.', open: '*Ana se acomoda na cama com as pernas cruzadas.* Eu nunca deixei ninguém entrar aqui. Fico feliz que seja você.', shy: '*Ana se encolhe um pouco.* P-pode sentar...' }) },
      { t: 'Olhar a estante', run: () => act('qu2', 1, 1, 0, '*Ana aponta para uma fileira.* Esses são os que li mais de uma vez. *Ela hesita.* Se quiser, pode pegar um emprestado.') },
      { t: 'Olhar a lanterna na cabeceira', run: () => act('qu3', 1.5, 1, 0, '*Os olhos de Ana brilham.* Eu coleciono lanternas. Esta acende uma luz roxa bem fraquinha, quando está escuro. (Reparou...)') },
      { t: 'Olhar a janela com ela', run: () => act('qu4', 1, 1.5, 0, { mid: '*Ana vem para perto da janela, em silêncio.* À noite dá para ver as luzes da cidade. É o meu lugar de pensar.', open: '*Ana fica ao seu lado, sem dizer nada por um tempo.* ...Obrigada por ficar.', shy: '*Ana olha o vidro, não você.* É bonito, né...' }) },
      { t: 'Descer para o hall', run: () => enter('hall', true) },
    ],
  };
  function act(key, a, t, e, resp, emo) { fx(a, t, e, key); lembrar(); say(pick(resp), showOpts, emo); setChoices([]); }

  /* ---------- regras de acesso ---------- */
  async function enter(k, silent) {
    const st = A();
    if (S.loc === 'mapa' && !silent) {
      if (st.sleeping) { say('*A casa está escura e silenciosa. A Ana está dormindo.*', null, 'cansada'); return; }
      if (st.activity === 'Aula') { say('*A Ana está na aula agora.* (Manda uma mensagem baixinho, ou volta mais tarde.)', null, 'reservada'); return; }
      if (st.affinity < 50) {
        say(pick({ shy: '*Ana para na porta, segurando a maçaneta.* Hoje... não, desculpa. Outro dia, tá? (Ainda não estou pronta pra isso.)', mid: '*Ana abre só um pouco a porta.* Hoje a casa está bagunçada... outro dia eu te convido, prometo.', open: '*Ana sorri sem graça.* Ainda não... mas quero que um dia você entre.' }), null, 'reservada');
        toast('Afinidade 50 desbloqueia a visita'); setChoices([]); return;
      }
      if (st.energy < 25 && st.mood === 'Cansada') { say('*Ana boceja.* Estou exausta... hoje não dá. Amanhã, tá?', null, 'cansada'); return; }
      const fora = st.location !== 'Casa';
      const r = await MUNDO.acao('visit');
      if (r.erro) { say(r.erro); return; }
      if (fora) toast('A Ana voltou para casa para te receber');
      lembrar('O usuário foi visitar a Ana na casa dela.');
      TELAS.atualizarTopo();
    }
    fadeTo(() => showRoom(k));
    setTimeout(() => { say(pick(INTRO[k]), showOpts); setChoices([]); }, 360);
  }
  const INTRO = {
    musica: { shy: '*Ana alisa a saia perto do piano.* Esse é o meu cantinho... p-pode ficar à vontade.', mid: '*Ana senta ao piano.* Costumo vir aqui quando estou ansiosa. Hoje fico mais calma com você aqui.', open: '*Ana te recebe com um sorriso largo.* Você veio! Estava mesmo querendo tocar para alguém.' },
    cozinha: { shy: '*Ana mexe numa xícara.* Quer... alguma coisa? Tenho chá e sorvete.', mid: '*Ana abre a geladeira.* Está com fome? Eu sempre tenho sorvete escondido.', open: '*Ana apoia o queixo na mão, no balcão.* Sabia que ia passar aqui. Já pus a água no fogo.' },
    biblioteca: { shy: '*Ana olha para os livros.* Esse é o lugar onde eu me sinto mais segura...', mid: '*Ana se joga no sofá.* A lareira deixa tudo mais aconchegante, né?', open: '*Ana bate no sofá ao lado dela.* Guardei seu lugar.' },
    hall: { shy: '*Ana espera ao pé da escada.* Aqui é o hall... lá em cima ficam as coisas mais pessoais.', mid: '*Ana olha para a escada e depois para você.* O quarto é lá em cima. É um pouco... pessoal.', open: '*Ana sorri para a escada.* Lá em cima é o meu lugar favorito. Quer subir?' },
    quarto: { shy: '*Ana entra devagar, de cabeça baixa.* É aqui... (meu coração está acelerado.)', mid: '*Ana acende uma vela na cabeceira.* Pronto... é aqui que eu fico quando quero estar sozinha.', open: '*Ana fecha a porta com cuidado.* Bem-vindo ao meu mundinho.' },
  };
  function tryBedroom() {
    const st = A();
    if (!LOJA.tem('chave')) return say('*A porta do quarto está trancada. Ana olha para a fechadura e depois para você.* ...Eu perdi a chave reserva. (Compre a 🔑 Chave do quarto na loja.)', showOpts, 'timida');
    if (st.energy < 25) return say('*Ana esfrega os olhos.* Hoje não... estou sem energia nenhuma. Amanhã a gente sobe, tá? *Ela dá um sorriso cansado.*', showOpts);
    if (st.affinity < 70) return say('*Ana olha para o alto da escada e vira o rosto.* Ainda... não. Desculpa. (Meu coração dispara só de pensar.)', showOpts);
    if (st.trust < 60) return say('*Ana cora e segura a barra da blusa.* É meio pessoal, sabe? Eu preciso de mais um tempinho com você... mas obrigada por não insistir.', showOpts);
    if (st.mood === 'Tímida' || st.mood === 'Envergonhada') return say('*Ana abaixa a cabeça.* Hoje estou meio envergonhada... outro dia, prometo.', showOpts);
    lembrar('A Ana levou o usuário até o quarto dela pela primeira vez neste dia.');
    say('*Ana respira fundo e segura a sua mão por um segundo.* ...Vem.', () => { fadeTo(() => showRoom('quarto')); setTimeout(() => { say(pick(INTRO.quarto), showOpts); setChoices([]); }, 360); });
    setChoices([]);
  }
  /** Ana vai dormir de verdade (relógio, diário e sonho). */
  async function irDormir(forcar, cena) {
    const r = await MUNDO.dormir(forcar);
    if (r.erro) return say('*Ana olha pela janela.* Ainda não é hora de dormir... fica mais um pouquinho?', showOpts, 'timida');
    TELAS.atualizarTopo();
    cena();
  }
  function goodnight() {
    if (!(MUNDO.hora().hd >= 20 || MUNDO.hora().hd < 6) && A().energy > 25) return say('*Ana olha pela janela.* Ainda não é hora de dormir... mas fica mais um pouquinho?', showOpts);
    fx(2, 2, 0, 'boanoite'); lembrar('O usuário desejou boa noite à Ana no quarto dela.');
    irDormir(false, () => {
      say('*Ana sorri com os olhos meio fechados.* Boa noite... Foi um dia bom. *Ela apaga a vela.* (Vou sonhar com isso.)', () => {
        setChoices([{ t: 'Ir embora em silêncio', run: () => { fadeTo(showMap); say('*A casa fica em silêncio. A Ana dorme.*', null, 'cansada'); setChoices([]); } }]);
      });
      setChoices([]);
    });
  }

  /* ---------- convites espontâneos ---------- */
  const INVITES = [
    { room: 'biblioteca', text: 'Estava pensando em acender a lareira da biblioteca... quer ir comigo?' },
    { room: 'cozinha', text: 'Acho que vou fazer um chá agora. Você quer vir? (Tô com vontade de sorvete também...)' },
    { room: 'musica', text: 'Aprendi uma música nova no piano. Você quer ouvir?' },
    { room: 'hall', text: 'O relógio do hall parou outra vez... vem comigo ver?' },
  ];
  const CHAT_INVITES = ['Ei... você tá aí? Queria te mostrar um livro que comecei a ler hoje.', 'Estava pensando em você. Como foi o seu dia?'];
  function sendInvite(force) {
    const st = A(), dia = MUNDO.hora().di;
    if (S.convitesDia !== dia) { S.convitesDia = dia; S.convites = 0; }
    if (!force) {
      if (!CONFIG.get('convites') || S.busy || typing || MEMORIA.ocupada() || MEMORIA.emConversa() || S.convites >= 3) return;
      if (st.sleeping || st.activity === 'Aula' || st.mood === 'Cansada' || st.mood === 'Irritada') return;
      if (S.loc !== 'mapa' || !TELAS.casaVisivel()) return;     // só convida quando você está "de fora"
    }
    const house = st.affinity >= 50 && st.location === 'Casa' && !st.sleeping;
    let inv = null, txt;
    if (house) { inv = INVITES[Math.floor(Math.random() * INVITES.length)]; txt = inv.text; }
    else txt = CHAT_INVITES[Math.floor(Math.random() * CHAT_INVITES.length)];
    S.convites++; S.busy = true;
    $('inviteText').textContent = '"' + txt + '"'; $('invite').style.display = 'block';
    const b = $('inviteBtns'); b.innerHTML = '';
    const add = (t, fn) => { const e = document.createElement('button'); e.textContent = t; e.onclick = () => { closeInvite(); fn(); }; b.appendChild(e); };
    add(house ? 'Aceitar' : 'Responder', () => {
      if (inv) { fx(1, 0.5, 0, 'inv'); S.loc = 'mapa'; lembrar(`A Ana convidou o usuário para a ${ROOMS[inv.room].nome.toLowerCase()} e ele aceitou.`); enter(inv.room, true); }
      else { fx(1, 1, 0, 'inv'); $('msg').focus(); document.body.classList.add('chat-open'); say('*Ana sorri, aliviada.* Que bom que você respondeu! Me conta, vai.'); setChoices([]); }
    });
    add('Agora não', () => { fx(-0.5, 0, 0, 'invno'); say(pick({ shy: '*Ana abaixa os olhos.* Ah... tudo bem. Não precisa se preocupar. (Será que eu incomodei?)', mid: '*Ana dá um sorriso meio sem jeito.* Tudo bem, fica pra outra vez.', open: '*Ana faz um bico de brincadeira.* Hmm. Você me deve uma, então. *Ela ri.*' })); setChoices([]); });
    if (house) add('Sugerir outro lugar', () => { say('*Ana inclina a cabeça.* Hm? Onde você quer ir? (Toque num cômodo.)'); S.loc = 'mapa'; fadeTo(showMap); setChoices([]); });
    toast('Ana te enviou um convite');
  }
  function closeInvite() { $('invite').style.display = 'none'; S.busy = false; }

  /* ---------- conversa livre ---------- */
  let avisouSemIA = false;
  async function sendMsg(inputId = 'msg') {
    const i = $(inputId), m = i.value.trim(); if (!m || MEMORIA.ocupada()) return;
    i.value = ''; say('…'); setChoices([]); TELAS.bolha('user', m);
    $('send').disabled = $('send2').disabled = true;
    let viva = null, chegou = false;
    try {
      const r = await MEMORIA.conversar(m, { aoParcial: t => { if (!t) return; chegou = true; if (!viva) viva = TELAS.bolhaViva(); viva.atualizar(t); falaAoVivo(t); } });
      if (viva && (r.semIA || r.erro || r.pendente)) { viva.remover(); viva = null; chegou = false; }
      if (r.pendente) { TELAS.bolha('sistema', r.aviso); say('*(' + r.aviso.replace('✓ ', '') + ')*', () => { if (OPTS[S.loc]) showOpts(); }, A().sleeping ? 'dormindo' : 'neutra'); return; }
      if (r.semIA) {
        if (!avisouSemIA) { toast('Sem conexão com a IA: a Ana responde com frases prontas.'); avisouSemIA = true; }
        TELAS.bolha('sistema', 'sem IA: resposta pronta, não entra no histórico');
      } else avisouSemIA = false;
      const txt = r.resposta || r.erro || '…';
      if (viva) viva.atualizar(txt); else TELAS.bolha('assistant', txt);
      say(txt + (r.semIA ? '\n(resposta pronta, sem IA)' : ''), () => { if (OPTS[S.loc]) showOpts(); }, undefined, chegou);
      if (!r.semIA && !r.erro) { SOM.mensagem(); NOTIF.agora(txt); }
      TELAS.atualizarTopo();
    } finally { $('send').disabled = $('send2').disabled = false; if (viva && !chegou) viva.remover(); }
  }

  /* ---------- Ana: rosto por humor, roupa por situação ---------- */
  const MOOD_FACE = { Tranquila: 'neutra', Feliz: 'feliz', Animada: 'animada', 'Tímida': 'timida', Envergonhada: 'timida', Cansada: 'cansada', Carinhosa: 'carinhosa',
    Triste: 'triste', 'Solitária': 'triste', Irritada: 'irritada', Surpresa: 'surpresa', Ansiosa: 'preocupada' };
  function emoFromText(t) {
    t = (t || '').toLowerCase();
    if (/arregala|leva a mão à boca|o-o quê|\?!/.test(t)) return 'surpresa';
    if (/boceja|exausta|sonolenta|esfrega os olhos|sem energia|dormindo/.test(t)) return 'cansada';
    if (/\bcora\b|envergonh|vermelh|sem jeito|ajeita|mexe nos dedos|abaixa a cabeça|mexe no cabelo|rosad/.test(t)) return 'timida';
    if (/incomod|desculpa|abaixa os olhos|não precisa se preocupar/.test(t)) return 'triste';
    if (/respira fundo|aperta as mãos|abraça os joelhos|força um sorriso|hesita|difícil|pisca devagar/.test(t)) return 'preocupada';
    if (/ainda não|hoje não|outro dia|desvia/.test(t)) return 'reservada';
    if (/brilham|palminhas|sério\?!|adorei/.test(t)) return 'animada';
    if (/encosta o ombro|segura a sua mão|gosto da sua voz|fica ao seu lado|ternura|obrigada por ficar|gosto quando/.test(t)) return 'carinhosa';
    if (/sorri|ri baixinho|\bri\b|sorvete|hehe|haha/.test(t)) return 'feliz';
    if (/bufa|cruza os braços|hmpf|emburrad|bravo|brava/.test(t)) return 'irritada';
    if (/chora|lágrima|soluça|olhos úmidos|triste/.test(t)) return 'triste';
    if (/pisca|piscadinha|brincadeira|provoca/.test(t)) return 'carinhosa';
    return null;
  }
  function outfitFor() {
    const st = A(), dia = MUNDO.hora().di;
    if (S.testeRoupa !== 'auto') return S.testeRoupa;
    if (S.roupa && S.roupaDia === dia) return S.roupa;          // roupa escolhida vale até o fim do dia
    if (S.testeSit === 'frio') return 'casaco';
    if (S.testeSit === 'evento') return 'vestido';
    return CENARIOS.roupaPara(st, dia, noite(), AGENDA.ativo(), VIDA.clima(), VIDA.datasDoDia(dia));
  }
  /** Pose: escolhida por você ("sentar junto") ou automática pelo que ela faz. */
  function poseFor() {
    if (S.testePose !== 'auto') return S.testePose === 'em_pe' ? null : S.testePose;
    if (S.pose && S.loc !== 'mapa') return S.pose;
    if (S.loc === 'mapa' && mapaFora) return null;
    return CENARIOS.posePara(A(), MUNDO.hora().di, MUNDO.hora().h);
  }
  let curOut = null, curFace = null;
  function refreshAna() {
    const pose = poseFor(), o = pose ? 'pose:' + pose : outfitFor(), img = $('spImg');
    if (o !== curOut) {
      curOut = o; img.style.opacity = 0;
      setTimeout(() => {
        img.src = pose ? `img/poses/${pose}.webp` : (IMG.sprites[o] || IMG.sprites.casa);
        const spw = $('spw'); spw.classList.remove('pose-sentada', 'pose-deitada');
        if (pose) spw.classList.add('pose-' + CENARIOS.tipoPose(pose));
        img.style.opacity = 1;
      }, img.getAttribute('src') ? 230 : 0);
    }
    const f = A().sleeping && !S.emo ? 'dormindo' : (S.emo || MOOD_FACE[A().mood] || 'neutra');
    if (f !== curFace) { curFace = f; const fe = $('face'); fe.style.opacity = .2; setTimeout(() => { fe.src = CENARIOS.rosto(f); fe.style.opacity = 1; }, fe.getAttribute('src') ? 120 : 0); }
  }

  /* ---------- layout: auto / normal / tela cheia / PC ---------- */
  const LAYS = ['auto', 'normal', 'full', 'pc'], LNAME = { auto: 'Auto', normal: 'Normal', full: 'Tela cheia', pc: 'PC' };
  let layPref = 'auto';
  function applyLayout() {
    let l = layPref; if (l === 'auto') l = innerWidth >= 1000 ? 'pc' : 'normal';
    if (!TELAS.casaVisivel() && l === 'full') l = 'normal';
    document.body.classList.remove('lay-normal', 'lay-full', 'lay-pc'); document.body.classList.add('lay-' + l);
    $('layName').textContent = LNAME[layPref] + (layPref === 'auto' ? ' (' + LNAME[l] + ')' : '');
  }
  function mudarLayout(p) { layPref = p; DB.setKv('layout', p); applyLayout(); }

  /* ================= MENUS, CARINHO, PRESENTES, DORMIR, ROUPA, CENAS FECHADAS ================= */
  const GATE = { mao: [40, 0], abraco: [50, 35], ombro: [60, 45], bochecha: [65, 50], beijo: [80, 70], deitar: [90, 85], trocar: [45, 30], trocarJunto: [95, 95] };
  const ok = k => A().affinity >= GATE[k][0] && A().trust >= GATE[k][1];
  const moodNo = () => A().mood === 'Irritada' || A().mood === 'Triste' || A().energy < 12;
  const lockHint = k => `afinidade ${GATE[k][0]}${GATE[k][1] ? ' · confiança ' + GATE[k][1] : ''}`;
  const btn = (t, run, locked) => ({ t: (locked ? '🔒 ' : '') + t, run, locked });
  function goMenu(m) { S.menu = m; showOpts(); }
  const BACK = () => btn('← Menu', () => goMenu('root'));
  async function nope(k, txt, pen) {   // recusa gentil; só cai confiança se insistir muito antes da hora
    const gap = GATE[k] ? Math.max(GATE[k][0] - A().affinity, GATE[k][1] - A().trust) : 0;
    if (pen && gap > 20) { A().trust = MUNDO.clamp(A().trust - 1); await MUNDO.salvar(); TELAS.atualizarTopo(); }
    toast('Desbloqueia com ' + lockHint(k));
    say(txt, showOpts, 'reservada'); setChoices([]);
  }
  function hearts(n = 6) {
    const st = $('stage');
    for (let i = 0; i < n; i++) { const h = document.createElement('span'); h.className = 'heart'; h.textContent = ['♥', '✦', '♡'][i % 3];
      h.style.left = (35 + Math.random() * 40) + '%'; h.style.animationDelay = (i * 0.15) + 's'; st.appendChild(h); setTimeout(() => h.remove(), 2600); }
  }
  function seq(lines, done) {
    let i = 0;
    (function next() { if (i >= lines.length) return done && done(); const l = lines[i++]; say(l[0], null, l[1]); setChoices([{ t: i >= lines.length ? 'Continuar ▸' : '▸', run: next }]); })();
  }
  function closedScene(icon, lines, after) {
    $('curtainIcon').textContent = icon; $('curtain').classList.add('on'); setChoices([]);
    setTimeout(() => seq(lines, () => { $('curtain').classList.remove('on'); setTimeout(() => after && after(), 500); }), 700);
  }
  const first = k => { const f = !S.first[k]; S.first[k] = 1; DB.setKv('casa_first', S.first); return f; };

  const CONV = () => [
    btn('Perguntar como foi o dia dela', () => act('cv1', 1, 1, 0, { shy: '*Ana pensa um pouco.* Foi... normal. Teve prova de manhã. (Perguntou do meu dia...)', mid: '*Ana conta nos dedos.* Aula, café, um gato novo no pátio! Quer ver a foto?', open: '*Ana sorri e se aproxima.* Melhor agora. Me conta o seu primeiro, depois eu conto o meu.' })),
    btn('Perguntar o que ela sonha para o futuro', () => act('cv2', 1, 1.5, 0, { shy: '*Ana abraça o caderno.* Quero... trabalhar com algo que ajude pessoas. Só isso.', mid: '*Ana olha para o teto.* Ter uma casinha com biblioteca. Ah, eu já tenho... então talvez um jardim.', open: '*Ana te olha nos olhos.* Quero um futuro em que eu não precise me esconder. E que você esteja nele.' })),
    btn('Elogiar o cabelo dela', () => act('cv3', 1.5, 0.5, 0, { shy: '*Ana segura uma mecha, vermelha.* O-obrigada... eu só lavo e deixo solto. *Ela desvia o rosto.*', mid: '*Ana ri sem jeito.* Sempre acho que está bagunçado... mas fico feliz que goste.', open: '*Ana gira uma mecha no dedo e sorri.* Ninguém nunca reparou tanto. Gosto que seja você.' }, 'timida')),
    btn('Contar um segredo meu', () => act('cv4', 0.5, 2, 0, { shy: '*Ana arregala os olhos.* V-você confia assim em mim? Prometo guardar.', mid: '*Ana se aproxima.* Obrigada por me contar. Eu também tenho um... depois eu conto.', open: '*Ana segura a sua mão por um instante.* Guardo com todo o cuidado. Vem, eu conto um meu também.' })),
    btn('Conversar por escrito (digitar)', () => { document.body.classList.add('chat-open'); $('msg').focus(); say('*Ana espera, atenta.* Pode falar.'); setChoices([BACK()]); }),
    BACK(),
  ];
  function care(key, gk, a, t, txt, emo) {
    if (moodNo()) return say(pick({ shy: '*Ana se encolhe.* Hoje... não, desculpa. Não é você, é que não estou bem. (Preciso de um tempo.)', mid: '*Ana suspira.* Hoje não estou num bom dia pra isso. Me desculpa?', open: '*Ana apoia a testa no seu ombro rapidamente.* Hoje eu preciso só de silêncio. Fica comigo assim, tá?' }), showOpts, 'triste');
    if (!ok(gk)) return nope(gk, pick({ shy: '*Ana recua um passo, sem graça.* Ainda... é cedo pra mim. Desculpa. (Meu coração está acelerado.)', mid: '*Ana desvia o olhar e sorri sem jeito.* Calma... a gente chega lá, tá?', open: '*Ana sorri meio tímida.* Eu quero... mas ainda não sinto que é a hora.' }), true);
    fx(a, t, -1, key); lembrar(); hearts(5); say(pick(txt), showOpts, emo); setChoices([]);
  }
  const CARINHO = () => [
    btn('Segurar a mão dela', () => care('ca_mao', 'mao', 1.5, 1.5, { shy: '*Ana hesita e deixa os dedos tocarem os seus.* ...Tá quente. A sua mão. *Ela olha para o outro lado, sorrindo.*', mid: '*Ana entrelaça os dedos nos seus.* Gosto disso. É simples e... bom.', open: '*Ana aperta a sua mão de leve e não solta.* Fica assim um pouquinho.' }, 'timida'), !ok('mao')),
    btn('Abraçar', () => care('ca_abraco', 'abraco', 2, 2, { shy: '*Ana congela, depois relaxa aos poucos no abraço.* ...Obrigada. Eu precisava disso e não sabia.', mid: '*Ana afunda o rosto no seu peito.* Seu abraço é quentinho.', open: '*Ana te abraça forte, de olhos fechados.* Fica mais um pouco, por favor.' }, 'carinhosa'), !ok('abraco')),
    btn('Deixar ela encostar a cabeça no seu ombro', () => care('ca_ombro', 'ombro', 2, 2.5, { mid: '*Ana apoia a cabeça no seu ombro e suspira.* Ouvir o seu coração me acalma.', open: '*Ana fecha os olhos no seu ombro.* ...Posso ficar assim até dormir?', shy: '*Ana encosta devagar.* D-desculpa... só um minutinho.' }, 'carinhosa'), !ok('ombro')),
    btn('Beijo na bochecha', () => care('ca_bochecha', 'bochecha', 2.5, 2, { shy: '*Ana leva a mão ao rosto, vermelhíssima.* V-você... *Ela esconde o sorriso no cabelo.*', mid: '*Ana fica rosada até as orelhas.* Eu... não esperava. Mas gostei.', open: '*Ana ri, de olhos brilhando.* Se continuar assim eu vou ficar sem graça o dia todo.' }, 'timida'), !ok('bochecha')),
    btn('Beijar', () => kiss(), !ok('beijo')),
    BACK(),
  ];
  const RECUSA_HUMOR = { shy: '*Ana se encolhe.* Hoje... não, desculpa. Não é você, é que não estou bem.', mid: '*Ana suspira.* Hoje não estou num bom dia pra isso. Me desculpa?', open: '*Ana apoia a testa no seu ombro.* Hoje eu preciso só de silêncio. Fica comigo assim, tá?' };
  function kiss() {
    if (moodNo()) return say(pick(RECUSA_HUMOR), showOpts, 'triste');
    if (A().mood === 'Cansada' && A().energy < 30) return say('*Ana boceja e sorri, com os olhos pesados.* Estou caindo de sono... amanhã, tá? Prometo.', showOpts, 'cansada');
    if (!ok('beijo')) return nope('beijo', pick({ shy: '*Ana cobre a boca com as mãos.* Ainda não... eu não consigo. Desculpa. (Mas eu pensei nisso.)', mid: '*Ana segura a sua manga.* Eu quero me sentir pronta. Posso te pedir um tempo?', open: '*Ana sorri, cheia de carinho.* Ainda não... mas já falta pouco, eu acho.' }), true);
    const primeiro = first('beijo'); fx(primeiro ? 4 : 2.5, primeiro ? 4 : 2, -2, 'ca_beijo');
    lembrar(primeiro ? 'A Ana e o usuário deram o primeiro beijo.' : 'A Ana e o usuário se beijaram.');
    const l = primeiro ? [
      ['*A sala fica em silêncio. Ana te olha, respira fundo e fecha os olhos.*', 'timida'],
      ['*Vocês se aproximam devagar... e o primeiro beijo acontece, curto e tímido.*', 'carinhosa'],
      ['*Ana abre os olhos, com o rosto todo rosado.* ...Eu nunca tinha feito isso. *Ela ri baixinho e encosta a testa na sua.* Foi bom. Foi muito bom.', 'feliz'],
    ] : [
      ['*Ana te puxa pela gola de leve e sorri.*', 'carinhosa'],
      ['*Um beijo demorado. Os dedos dela encontram os seus.*', 'carinhosa'],
      ['*Ana respira devagar, sem soltar a sua mão.* ...De novo? *Ela ri, corada.*', 'feliz'],
    ];
    closedScene('♥', l, () => { showOpts(); hearts(8); });
  }
  /** Presentes: só o que você comprou na loja (fica na mochila). */
  const PRESENTES = () => {
    const l = LOJA.presentes().map(id => btn(`${LOJA.ITENS[id].n} ×${LOJA.mochila()[id]}`, () => darPresente(id)));
    if (!l.length) l.push(btn('🛍 Sua mochila está vazia: ir à loja', () => TELAS.irPara('loja')));
    return [...l, BACK()];
  };
  async function darPresente(id) {
    let extra;
    if (id === 'carta') { extra = await TELAS.escrever('💌 Escrever uma carta para a Ana', 'Escreva o que quiser dizer a ela…'); if (!extra) return showOpts(); }
    const r = await LOJA.dar(id, extra); TELAS.atualizarTopo();
    if (r.erro) return say(r.erro, showOpts);
    if (r.carta != null) {
      say('*Ana abre a carta devagar e lê em silêncio. O rosto dela vai ficando vermelho.*', null, 'timida'); setChoices([]);
      await MEMORIA.falarPrimeiro(`Ele acabou de te entregar uma carta escrita à mão, pessoalmente. Na carta: "${r.carta}". Reaja ao que ele escreveu, com emoção e sinceridade.`,
        '*Ana dobra a carta com cuidado e aperta contra o peito.* ...Eu vou guardar isso pra sempre. Obrigada por escrever pra mim. 💜');
      return showOpts();
    }
    if (r.grande) { TELAS.coracoes(); hearts(6); } else hearts(3);
    say(r.txt, showOpts, r.emo); setChoices([]);
  }
  const DORMIR = () => [
    btn(noite() ? 'Desejar boa noite' : 'Já está ficando tarde…', () => goodnight()),
    btn('Deitar ao lado dela, só abraçados', () => sleepTogether(), !ok('deitar')),
    BACK(),
  ];
  function sleepTogether() {
    if (!noite()) return say('*Ana olha pela janela.* Ainda é cedo... fica mais um pouquinho? Depois eu vou deitar.', showOpts, 'timida');
    if (moodNo()) return say(pick(RECUSA_HUMOR), showOpts, 'triste');
    if (!ok('deitar')) return nope('deitar', pick({ shy: '*Ana arregala os olhos.* D-dormir... junto?! Ainda não consigo, desculpa. (Meu coração vai explodir.)', mid: '*Ana fica sem graça.* É muita coisa pra mim agora... mas guardo esse pedido com carinho.', open: '*Ana te olha, rosada.* Ainda não... mas eu quero que isso aconteça um dia.' }), true);
    const primeiro = first('dormir'); fx(primeiro ? 4 : 2.5, primeiro ? 4 : 2, 0, 'ca_dormir');
    lembrar('A Ana adormeceu abraçada ao usuário, no quarto dela.');
    irDormir(true, () => closedScene('☾', [
      ['*Ana apaga a vela e deita na ponta da cama, de costas. Depois de um instante, vira para você.*', 'timida'],
      ['*Vocês ficam abraçados, em silêncio. A respiração dela desacelera, a mão dela fica presa na sua blusa.*', 'carinhosa'],
      ['*Ana, quase dormindo.* ...Boa noite. Obrigada por ficar.', 'cansada'],
      ['*Ela pega no sono. A luz roxa da lanterna fica acesa bem fraquinha.* (Ela acorda pela manhã.)', 'cansada'],
    ], () => { fadeTo(showMap); setChoices([]); }));
  }
  function dressUp(o, label) {
    say('*Ana segura a porta do armário.* Já volto... não olha, tá? *Ela some atrás do biombo.*', () => {
      $('spw').style.opacity = 0;
      setTimeout(() => {
        S.roupa = o; S.roupaDia = MUNDO.hora().di; refreshAna(); $('spw').style.opacity = 1;
        fx(0.5, 0.5, 0, 'troca_' + o); lembrar(`A Ana trocou de roupa: ${label}.`);
        say('*Ana volta, ajeitando a roupa.* E então? Fica bem? (' + label + ')', showOpts, 'timida'); setChoices([]);
      }, 1400);
      setChoices([]);
    }, 'timida');
    setChoices([]);
  }
  let grupoRoupa = null;
  /** Botões de roupa: primeiro os grupos, depois as roupas do grupo. */
  function botoesRoupa(voltar) {
    if (!grupoRoupa) return [...Object.entries(CENARIOS.GRUPOS).map(([g, n]) => btn(n, () => { grupoRoupa = g; setChoices(botoesRoupa(voltar)); })), voltar];
    return [...CENARIOS.doGrupo(grupoRoupa).map(o => btn(CENARIOS.ROUPAS[o][0], () => { grupoRoupa = null; dressUp(o, CENARIOS.ROUPAS[o][0]); })),
      btn('← Outras roupas', () => { grupoRoupa = null; setChoices(botoesRoupa(voltar)); })];
  }
  const ROUPA = () => [
    btn('Pedir para ela se trocar', () => ok('trocar') ? goMenu('roupaLista') : nope('trocar', '*Ana segura a barra da blusa.* Eu gosto dessa... deixa assim hoje, tá?', false), !ok('trocar')),
    btn('Pedir para ela se trocar na sua frente', () => changeTogether(), !ok('trocarJunto')),
    BACK(),
  ];
  const ROUPA_LISTA = () => botoesRoupa(btn('← Voltar', () => { grupoRoupa = null; goMenu('roupa'); }));
  function changeTogether() {
    if (moodNo()) return say(pick(RECUSA_HUMOR), showOpts, 'triste');
    if (!ok('trocarJunto')) return nope('trocarJunto', pick({ shy: '*Ana cobre o rosto.* N-na minha frente?! Nem pensar... desculpa!', mid: '*Ana fica vermelha.* Isso é... íntimo demais pra agora. Desculpa.', open: '*Ana ri, sem graça.* Ainda não... mas talvez um dia.' }), true);
    say('*Ana segura a barra da blusa, o rosto em chamas.* ...Você pode ficar. Mas promete que não vai olhar até eu falar, tá? (Eu confio em você. Eu confio.)', null, 'timida');
    setChoices([btn('Virar de costas e esperar', () => trocaFlow('costas')), btn('Esperar do lado de fora', () => trocaFlow('fora')), btn('Dar uma espiada', () => peek())]);
  }
  async function peek() {
    await MUNDO.magoar(8, 12, 45); lembrar('O usuário espiou a Ana trocando de roupa depois de prometer que não ia olhar. Ela ficou muito chateada.');
    TELAS.atualizarTopo(); refreshAna();
    say('*Ana percebe e se cobre com a manta.* V-VOCÊ!! *Ela joga um travesseiro em você.* Eu tinha confiado... Sai! Hoje não quero ver o seu rosto!', () => {
      setChoices([
        btn('Pedir desculpa de verdade', () => { fx(1, 2, 0, 'desc'); lembrar('O usuário pediu desculpas sinceras por ter espiado.'); say('*Ana respira fundo, ainda rosada.* ...Tá. Eu sei que você errou, mas estou vendo que se arrependeu. Não faz mais isso.', showOpts, 'reservada'); setChoices([]); }),
        btn('Sair do quarto', () => enter('hall', true)),
      ]);
    }, 'irritada');
    setChoices([]);
  }
  function trocaFlow(modo) {
    S.menu = 'roupa';
    fx(modo === 'fora' ? 3 : 2, modo === 'fora' ? 4 : 3, 0, 'troca_alta');
    lembrar(modo === 'fora' ? 'O usuário esperou do lado de fora enquanto a Ana se trocava.' : 'O usuário ficou de costas, respeitando a Ana enquanto ela se trocava.');
    closedScene('✦', [
      [modo === 'fora' ? '*Você sai e fecha a porta. Do outro lado, ouve o tecido, o armário, passos leves...*' : '*Você vira de costas. O quarto fica em silêncio, só se ouve o tecido e a respiração dela.*', 'timida'],
      ['*Ana, baixinho.* ...Pode olhar.', 'timida'],
    ], () => {
      say('*Ana tem as mãos juntas, tímida, olhando para o chão.* ...Qual você prefere que eu vista? Não precisa responder... bom, precisa.', null, 'timida');
      grupoRoupa = null; setChoices(botoesRoupa(btn('🌙 Deixar ela escolher (confia em você)', () => intima())));
    });
  }
  function intima() {
    S.roupa = 'intima'; S.roupaDia = MUNDO.hora().di; refreshAna(); setChoices([]);
    say('*Ana, vermelha até as orelhas, tenta se cobrir com os braços.* ...C-como eu estou? Não, não responde! (Eu nunca tinha mostrado isso a ninguém.)', () => {
      setChoices([
        btn('Elogiar com carinho', () => { fx(2, 3, 0, 'elog'); say('*Ana esconde o rosto nas mãos, rindo.* Você é bobo... mas obrigada. Eu me senti segura com você. *Ela pega uma manta.*', () => afterIntima(), 'carinhosa'); setChoices([]); }),
        btn('Desviar o olhar com respeito', () => { fx(1.5, 4, 0, 'resp'); say('*Ana abaixa os braços, aliviada.* ...Obrigada por me respeitar. Isso significa muito. *Ela sorri, com os olhos úmidos.*', () => afterIntima(), 'feliz'); setChoices([]); }),
      ]);
    }, 'timida');
  }
  function afterIntima() { closedScene('☾', [['*Ana se envolve na manta e some atrás do biombo.* Já volto...', 'timida']], () => { S.roupa = 'casa'; refreshAna(); showOpts(); }); }

  function sentarJunto() {
    const st = A(), deitar = S.loc === 'quarto' && st.affinity >= 60;
    const lista = deitar ? [...CENARIOS.POSES.sentada, ...CENARIOS.POSES.deitada] : CENARIOS.POSES.sentada;
    S.pose = lista[Math.floor(Math.random() * lista.length)];
    fx(0.5, 0.5, 0, 'sentar'); lembrar(`O usuário sentou junto com a Ana (${ROOMS[S.loc].nome.toLowerCase()}).`); refreshAna();
    say(CENARIOS.tipoPose(S.pose) === 'deitada' ? '*Ana se deita, abraçando o travesseiro, e olha para você de lado.* ...Fica aqui um pouquinho.'
      : pick({ shy: '*Ana se senta, encolhida, a uma distância educada.* ...Tá confortável?', mid: '*Ana se senta perto de você, ajeitando a saia.* Assim fica melhor pra conversar.', open: '*Ana se senta bem pertinho, encostando de leve em você.* Hehe... gosto assim.' }), showOpts, 'timida');
    setChoices([]);
  }

  const MENU = {
    root: () => {
      const l = [btn('📍 Atividades aqui', () => goMenu('ativ')), btn('💬 Conversar', () => goMenu('conv')), btn('🤝 Carinho', () => goMenu('carinho')), btn('🎁 Presentes', () => goMenu('presentes'))];
      if (S.loc === 'quarto') { l.push(btn('🌙 Dormir', () => goMenu('dormir'))); l.push(btn('👗 Roupa', () => goMenu('roupa'))); }
      l.push(S.pose ? btn('🧍 Levantar', () => { S.pose = null; refreshAna(); say('*Ana se levanta e ajeita a roupa.*', showOpts); setChoices([]); })
        : btn('🛋 Sentar junto com ela', () => sentarJunto()));
      l.push(btn('↩ Voltar ao mapa', () => { fadeTo(showMap); say('*Ana espera, curiosa, para ver onde você vai.*'); setChoices([]); }));
      return l;
    },
    ativ: () => [...(OPTS[S.loc] ? OPTS[S.loc]() : []), BACK()],
    conv: CONV, carinho: CARINHO, presentes: PRESENTES, dormir: DORMIR, roupa: ROUPA, roupaLista: ROUPA_LISTA,
  };
  function showOpts() { if (S.loc === 'mapa') { setChoices(opcoesMapa()); return; } const m = MENU[S.menu] || MENU.root; setChoices(m()); }
  /** Chamado quando um encontro marcado começa. */
  function chamarEncontro(e) {
    fadeTo(showMap);
    S.busy = true;
    $('inviteText').textContent = `"Está na hora! Estou te esperando${e.lugar ? ' no ' + e.lugar : ''}... você vem, né?" (${e.atividade})`;
    $('invite').style.display = 'block';
    const b = $('inviteBtns'); b.innerHTML = '';
    const add = (t, fn) => { const x = document.createElement('button'); x.textContent = t; x.onclick = () => { closeInvite(); fn(); }; b.appendChild(x); };
    add('Estou indo!', async () => { await AGENDA.chegar(); TELAS.atualizarTopo(); say(`*Ana acena de longe quando te vê e sorri, aliviada.* Você veio! ${e.falta_aula ? '(Matei aula por isso... não conta pra ninguém.)' : ''}`, showOpts, 'feliz'); });
    add('Não vou poder', async () => { await AGENDA.cancelar(e.id); TELAS.atualizarTopo(); say('*Ana lê a mensagem e fica um tempo olhando para o celular.* ...Ah. Tudo bem. A gente marca outro dia.', showOpts, 'triste'); });
  }
  /** No mapa: atividades fora de casa (como no app antigo). */
  function opcoesMapa() {
    const st = A();
    const enc = AGENDA.ativo();
    if (enc) {
      if (!enc.presente) return [btn(`📍 Ir ao encontro: ${enc.atividade}`, async () => { await AGENDA.chegar(); TELAS.atualizarTopo(); say(`*Ana te vê chegando e ajeita o cabelo, sem graça.* Oi... ${enc.falta_aula ? 'Eu realmente faltei à aula... ' : ''}Vamos?`, showOpts, 'timida'); })];
      return [
        btn('💜 Aproveitar o momento juntos', () => { fx(1.5, 1, -1, 'enc_mom'); lembrar(`Durante o encontro (${enc.atividade}), vocês aproveitaram o momento juntos.`); say(pick({ shy: '*Ana anda do seu lado, olhando para o chão, mas sorrindo.* ...Tá sendo legal.', mid: '*Ana ri de alguma coisa boba que você disse.* Eu precisava disso.', open: '*Ana segura a sua mão por um instante.* Queria que esse dia não acabasse.' }), showOpts); }),
        btn('💬 Conversar (digitar)', () => { document.body.classList.add('chat-open'); $('msg').focus(); }),
        btn('🎁 Dar um presente', () => setChoices([...LOJA.presentes().map(id => btn(`${LOJA.ITENS[id].n} ×${LOJA.mochila()[id]}`, async () => { await darPresente(id); setChoices(opcoesMapa()); })), btn('← Voltar', () => setChoices(opcoesMapa()))])),
        ...(LOJA.tem('cadeado') ? [btn('🔒 Prender o cadeado do amor', async () => {
          if (A().affinity < 75) return say('*Ana olha o cadeado e fica vermelha.* Isso é... sério demais pra gente agora. Guarda, tá? Um dia.', () => setChoices(opcoesMapa()), 'timida');
          await LOJA.usarCadeado(); await MUNDO.efeito(5, 4, 15, 'cadeado');
          await MEMORIA.adicionar('ana', 'relacionamento', `Prendemos juntos um cadeado do amor (${enc.atividade}).`, 'permanente', 3, 'auto');
          lembrar('O usuário e a Ana prenderam juntos um cadeado do amor e jogaram a chave fora.'); TELAS.coracoes(); TELAS.atualizarTopo();
          say('*Vocês prendem o cadeado juntos. Ana segura a chave, olha para você e a joga longe.* ...Pronto. Agora não tem mais volta. 💜', () => setChoices(opcoesMapa()), 'carinhosa');
        })] : []),
        btn('👋 Encerrar o encontro', async () => { await AGENDA.encerrarAgora(); TELAS.atualizarTopo(); refreshAna(); atualizarMapa(); say('*Ana acena, ainda sorrindo.* Obrigada por hoje... foi muito bom. (Vou escrever isso no diário.)', showOpts, 'carinhosa'); }),
      ];
    }
    if (st.sleeping || st.activity === 'Aula' || mapaFora) return LOJA.tem('bilhete') ? [btn('📝 Deixar um bilhete para ela', async () => {
      const t = await TELAS.escrever('📝 Bilhete para a Ana', 'Ela vai ler quando acordar ou voltar…'); if (!t) return;
      await LOJA.usarBilhete(); await DB.setKv('bilhete', { texto: t, di: MUNDO.hora().di }); lembrar('O usuário deixou um bilhete para a Ana.');
      say('*Você deixa o bilhete dobrado onde ela vai encontrar.*', () => setChoices(opcoesMapa())); setChoices([]);
    })] : [];
    const ac = (t, tipo) => btn(t, async () => { const r = await MUNDO.acao(tipo); if (r.erro) return say(r.erro, showOpts); lembrar(`O usuário e a Ana foram fazer algo juntos: ${t.replace(/^\S+\s/, '').toLowerCase()}.`); TELAS.atualizarTopo(); refreshAna(); atualizarMapa(); say(`*${r.msg}*`, showOpts); });
    return [ac('🚶 Passear juntos', 'walk'), ac('📚 Estudar juntos', 'study'), ac('📺 Assistir anime', 'watch'), ac('🛋 Descansar', 'rest')];
  }

  /** Chamado a cada atualização do mundo. */
  function tique() {
    const st = A();
    applyTint();
    if (S.loc !== 'mapa' && !$('curtain').classList.contains('on')) {
      const voltar = () => { showMap(); S.chaveMapa = null; setChoices(opcoesMapa()); };
      if (st.sleeping) { fadeTo(voltar); say('*A Ana pegou no sono.* (Ela acorda pela manhã.)', null, 'cansada'); }
      else if (st.location !== 'Casa') { fadeTo(voltar); say(`*A Ana precisou sair: ${st.activity.toLowerCase()} (${st.location}).* (Mande uma mensagem ou espere ela voltar.)`, null, 'reservada'); }
    }
    applyTint();
    if (S.loc === 'mapa') {
      if (cenaFora() !== mapaFora) showMap(); else atualizarMapa();
      // Os botões do mapa mudam quando ela dorme, sai, volta ou um encontro começa.
      const enc = AGENDA.ativo(), chave = [st.sleeping, st.activity, st.location, enc?.id, enc?.presente, LOJA.tem('bilhete')].join('|');
      if (chave !== S.chaveMapa && !S.busy) { S.chaveMapa = chave; setChoices(opcoesMapa()); }
    }
    if (!typing) refreshAna();
  }
  function saudacao() {
    const st = A();
    if (st.sleeping) return say('*A casa está escura. A Ana está dormindo.* (Você pode olhar o diário ou voltar mais tarde.)', null, 'cansada');
    if (st.activity === 'Aula') return say('*A Ana está na aula.* (Dá pra mandar mensagem baixinho.)', null, 'reservada');
    if (st.location !== 'Casa') return say(`*A Ana está fora agora: ${st.activity.toLowerCase()} (${st.location}).* (Mande uma mensagem, ou toque num cômodo para chamá-la para casa.)`);
    say(st.affinity >= 50 ? '*Ana abre a porta da frente com um sorriso tímido.* Ah... oi. Entra, fica à vontade. (Toque em um cômodo do mapa.)'
      : '*Ana aparece na janela e acena, sem graça.* Oi... (Converse com ela para se aproximarem. A visita libera com afinidade 50.)');
  }

  async function iniciar() {
    S.first = await DB.kv('casa_first', {}) || {};
    layPref = await DB.kv('layout', 'auto');
    $('send').onclick = () => sendMsg('msg'); $('msg').addEventListener('keydown', e => { if (e.key === 'Enter') sendMsg('msg'); });
    $('send2').onclick = () => sendMsg('msg2'); $('msg2').addEventListener('keydown', e => { if (e.key === 'Enter') sendMsg('msg2'); });
    $('bLay').onclick = () => {
      const p = LAYS[(LAYS.indexOf(layPref) + 1) % LAYS.length]; mudarLayout(p);
      try { if (p === 'full' && document.documentElement.requestFullscreen && innerWidth < 1000) document.documentElement.requestFullscreen(); else if (p !== 'full' && document.fullscreenElement) document.exitFullscreen(); } catch {}
    };
    $('bSair').onclick = () => { mudarLayout('auto'); try { if (document.fullscreenElement) document.exitFullscreen(); } catch {} };
    $('bChat').onclick = () => document.body.classList.toggle('chat-open');
    addEventListener('resize', applyLayout);
    applyLayout(); showMap(); saudacao(); setChoices(opcoesMapa());
    setInterval(() => { if (appAcordado() && Math.random() < 0.35) sendInvite(false); }, 25000);
  }
  /* painel de teste */
  function teste(campo, v) { if (campo === 'roupa') S.testeRoupa = v; if (campo === 'sit') S.testeSit = v; if (campo === 'pose') S.testePose = v; refreshAna(); }

  /** Para a IA: onde o usuário está em relação à Ana. */
  function contexto() {
    const enc = AGENDA.ativo();
    if (enc && enc.presente) return `Vocês estão JUNTOS, PESSOALMENTE, no encontro marcado: ${enc.atividade}${enc.lugar ? ' em ' + enc.lugar : ''}${enc.falta_aula ? ' (você faltou à aula para isso)' : ''}.`;
    if (enc) return `Agora é a hora do encontro marcado (${enc.atividade}${enc.lugar ? ' em ' + enc.lugar : ''}) e você está esperando o usuário chegar.`;
    if (S.loc !== 'mapa' && ROOMS[S.loc]) return `O usuário está com você PESSOALMENTE, na ${ROOMS[S.loc].nome.toLowerCase()} da sua casa.`;
    return 'O usuário não está com você pessoalmente agora: vocês conversam por mensagem, a menos que ele descreva com *asteriscos* que chegou até você.';
  }
  /** Mensagem que ela mandou sozinha: aparece no quadro de fala (no celular, se não estiver com você). */
  function mensagemDela(txt) {
    if (typing || S.busy || MEMORIA.emConversa(1)) return;     // não apaga a fala que está na tela
    const junto = S.loc !== 'mapa' && ROOMS[S.loc];
    say(junto ? txt : '📱 ' + txt, () => { if (S.loc === 'mapa') setChoices(opcoesMapa()); else showOpts(); });
  }
  /** Sugestão ligada ao assunto da conversa: um botão discreto, que não corta nada. */
  let ultSug = 0, sugDia = -1, sugQtd = 0;
  function sugerir(comodo, texto) {
    const st = A(), dia = MUNDO.hora().di;
    if (sugDia !== dia) { sugDia = dia; sugQtd = 0; }
    if (!['musica', 'cozinha', 'biblioteca', 'hall'].includes(comodo) || !texto.trim()) return;
    if (st.location !== 'Casa' || st.sleeping || st.affinity < 50 || S.loc === comodo || AGENDA.ativo()) return;
    if (Date.now() - ultSug < 8 * 60000 || sugQtd >= 5 || !CONFIG.get('convites')) return;
    ultSug = Date.now(); sugQtd++;
    const ir = () => { document.getElementById('sugestaoAna')?.remove(); TELAS.irPara('casa'); lembrar(`Conversando, a Ana sugeriu irem à ${ROOMS[comodo].nome.toLowerCase()} e o usuário topou.`); fx(1, 0.5, 0, 'sug'); S.loc = 'mapa'; enter(comodo, true); };
    const b = document.createElement('button'); b.id = 'sugestaoAna'; b.className = 'sugestao';
    b.textContent = `💡 "${texto.replace(/^["“]|["”]$/g, '').slice(0, 110)}" → ir à ${ROOMS[comodo].nome.toLowerCase()}`;
    b.onclick = ir;
    document.getElementById('sugestaoAna')?.remove(); $('choices').prepend(b);
    TELAS.sugestaoNaConversa?.(texto, ROOMS[comodo].nome, ir);
  }
  /** Para a IA: a roupa e a pose que aparecem na tela. */
  function visual() {
    const p = poseFor(), r = CENARIOS.ROUPAS[outfitFor()];
    return `Você está vestindo: ${r ? r[0].toLowerCase() : 'roupa de casa'}${p ? ` (agora ${CENARIOS.tipoPose(p)})` : ''}.`;
  }
  return { sugerir, mensagemDela, visual, chamarEncontro, contexto, iniciar, tique, applyLayout, sendInvite, teste, refreshAna, mudarLayout, layout: () => layPref };
})();
