/* =====================================================================
   Telas: topo, abas, conversa, memórias, diário, sonhos, rotina, ajustes.
   ===================================================================== */
'use strict';
const TELAS = (() => {
  const $ = id => document.getElementById(id);
  let abaAtual = 'casa', toastT = null;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

  function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('show'), Math.max(2600, Math.min(8000, String(t).length * 70))); }

  /* ---------- topo ---------- */
  function atualizarTopo() {
    const st = MUNDO.estado(), t = MUNDO.hora(), rel = MUNDO.infoRelacao(st);
    $('pRelogio').textContent = `${MUNDO.pausado() ? '⏸ ' : ''}${t.diaSemana.slice(0, 3)} · ${t.txt}`;
    $('tPausa').textContent = MUNDO.pausadoManual() ? '▶ Continuar o tempo' : '⏸ Pausar o tempo';
    $('pRelogio').title = t.data;
    $('pLocal').textContent = st.sleeping ? '💤 Dormindo' : `${st.location} · ${st.activity}`;
    $('pHumor').innerHTML = ''; $('pHumor').append(el('b', null, st.mood), ` · ${Math.round(st.energy)}%`);
    $('relNome').textContent = LOJA.namorando() ? 'Namorados 💜' : rel.nome;
    $('pDinheiro').textContent = '💰 ' + LOJA.fmt(LOJA.dinheiro()); $('relBar').style.width = Math.round(rel.pct * 100) + '%';
    $('relDica').textContent = `Afinidade ${st.affinity.toFixed(0)} · Confiança ${st.trust.toFixed(0)} · ${rel.dica}`;
    const c = VIDA.clima(); $('pClima').textContent = `${c.icone} ${c.temp}°C`; $('pClima').title = `${c.nome} · ${c.estacao}`;
    // Corações: o nível de amor só aparece com afinidade 70 ou mais.
    const amor = $('pAmor'); amor.classList.toggle('oculto', st.affinity < 70);
    if (st.affinity >= 70) {
      const n = Math.max(1, Math.min(6, Math.round(((st.affinity - 70) / 30 * 0.7 + Math.max(0, st.trust - 60) / 40 * 0.3) * 6)));
      amor.innerHTML = ''; for (let i = 0; i < 6; i++) amor.append(el('span', 'c' + (i < n ? ' on' : ''), '❤'));
      amor.title = `Nível de amor: ${n}/6`;
    }
    if (!$('painelTeste').classList.contains('oculto')) sincronizarTeste();
  }
  async function atualizarIA(forcar) {
    const s = await IA.status(forcar);
    $('iaPonto').className = 'ponto ' + (s.online ? 'on' : 'off');
    $('iaTxt').textContent = !s.online ? 'sem IA' : s.onde === 'celular' ? 'IA do celular' : 'IA ligada';
    return s;
  }

  /* ---------- IA no celular ---------- */
  async function mostrarIALocal() {
    if (!(typeof IALOCAL !== 'undefined' && IALOCAL.disponivel())) return;
    $('ilCard').classList.remove('oculto');
    let i; try { i = await IALOCAL.obterInfo(); } catch (e) { $('ilAparelho').textContent = 'Não consegui ler o aparelho: ' + e.message; return; }
    const av = IALOCAL.avaliar(i), GB = IALOCAL.GB;
    $('ilAparelho').innerHTML = '';
    $('ilAparelho').append(el('span', null, `Seu aparelho: ${i.aparelho} · ${GB(i.ram)} de RAM · ${GB(i.espacoLivre)} livres · `),
      el('b', null, av.ok ? (i.i8mm ? '✓ compatível (processador rápido)' : '✓ compatível') : '✗ ' + av.motivo));
    $('ilModo').value = (await DB.kv('ia_modo')) || 'auto';
    const box = $('ilModelos'); box.innerHTML = '';
    if (!av.ok) return;
    const escolhido = (await IALOCAL.modeloAtual())?.id;
    for (const m of IALOCAL.MODELOS) {
      const tem = IALOCAL.baixado(m, i), parcial = i.modelos.find(x => x.arquivo === m.arquivo + '.part');
      const d = el('div', 'il-modelo' + (av.recomendado === m.id ? ' rec' : '')), inf = el('div', 'info');
      inf.append(el('b', null, `${m.nome} (${GB(m.tamanho)})` + (av.recomendado === m.id ? ' ⭐ recomendada para o seu aparelho' : '')), el('small', null, m.desc));
      if (i.ram < m.ramBoa) inf.append(el('small', null, '⚠ Pode ficar lenta ou fechar neste aparelho.'));
      if (tem) inf.append(el('small', null, escolhido === m.id ? '✓ Baixada · em uso' : '✓ Baixada'));
      else if (parcial) inf.append(el('small', null, `Download parado em ${GB(parcial.tamanho)}.`));
      d.append(inf);
      const bt = (txt, fn, cls) => { const b = el('button', cls, txt); b.onclick = fn; d.append(b); };
      if (tem) {
        if (escolhido !== m.id) bt('Usar', async () => { await DB.setKv('ialocal_modelo', m.id); await IALOCAL.desligar(); mostrarIALocal(); toast(`Usando a ${m.nome} ✓`); });
        bt('Apagar', async () => { if (!confirm(`Apagar a IA ${m.nome} do celular? Libera ${GB(m.tamanho)}. Dá para baixar de novo depois.`)) return; await IALOCAL.apagar(m.id); mostrarIALocal(); atualizarIA(true); }, 'perigo');
      } else if (i.baixando) bt('Pausar', () => IALOCAL.cancelar());
      else bt(parcial ? 'Continuar' : 'Baixar', async () => {
        if (!confirm(`Baixar a IA ${m.nome} (${GB(m.tamanho)})?\n\nÉ EXPERIMENTAL: pode dar erro, ser lenta, esquentar o celular e é menos esperta que a IA do PS4/PC.\n\nUse Wi-Fi: são ${GB(m.tamanho)} de internet.`)) return;
        try { await IALOCAL.baixar(m.id); await DB.setKv('ialocal_modelo', m.id); $('ilProgTxt').textContent = 'Começando o download…'; setTimeout(mostrarIALocal, 800); }
        catch (e) { toast(e.message); }
      }, 'principal');
      box.append(d);
    }
  }

  /* ---------- abas ---------- */
  function irPara(aba) {
    abaAtual = aba;
    document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('ativa', b.dataset.aba === aba));
    document.querySelectorAll('.aba').forEach(s => s.classList.toggle('oculto', s.id !== 'aba-' + aba));
    CASA.applyLayout();
    if (aba === 'casa') CASA.tique(); else SOM.ambiente({ chuva: 0, casa: false });
    if (aba === 'conversa') { naoLidas = 0; $('badgeConversa').classList.add('oculto'); }
    ({ loja: carregarLoja, agenda: carregarAgenda, conversa: carregarConversa, memorias: carregarMemorias, diario: carregarDiario, sonhos: carregarSonhos, rotina: carregarRotina, ajustes: carregarAjustes })[aba]?.();
  }

  /* ---------- conversa ---------- */
  /** Texto com *ações* em itálico (sem usar HTML vindo do texto). */
  function comAcoes(div, txt) {
    String(txt).split(/(\*[^*\n]+\*)/g).forEach(p => {
      if (/^\*[^*]+\*$/.test(p)) div.append(el('em', 'acao', p.slice(1, -1))); else if (p) div.append(document.createTextNode(p));
    });
    return div;
  }
  function bolha(papel, txt) {
    const log = $('chatlog'); log.append(comAcoes(el('div', 'bolha ' + papel), txt));
    if (abaAtual === 'conversa') log.lastChild.scrollIntoView({ block: 'end' });
  }
  /** Cartão da sincronização nas Configurações. */
  function atualizarSync() {
    const e = SYNC.estado(), pc = SYNC.ehPC();
    $('syEstado').textContent = e.txt || (pc ? 'No PC a sincronização é feita pelo celular: deixe a Ana aberta aqui.' : (CONFIG.get('sync') === false ? 'Desligada.' : 'Ainda não sincronizou nesta sessão.'));
    $('syAgora').classList.toggle('oculto', pc); $('syConflito').classList.toggle('oculto', !e.conflito || pc); $('sySenha').classList.toggle('oculto', !e.precisaSenha || pc);
    if (e.conflito) $('syEstado').textContent += ` (PC: ${e.conflito.msgsPC} mensagens · aqui: ${e.conflito.msgsAqui})`;
  }
  /** Sugestão da Ana na aba Conversa (um balão com botão). */
  function sugestaoNaConversa(texto, comodo, ir) {
    const b = el('div', 'bolha sistema'); const bt = el('button', 'principal', `Ir à ${comodo.toLowerCase()} com ela`);
    bt.onclick = () => { bt.disabled = true; ir(); };
    b.append(el('span', null, `💡 A Ana sugeriu: "${texto.replace(/^["“]|["”]$/g, '')}" `), bt); $('chatlog').append(b);
    if (abaAtual === 'conversa') b.scrollIntoView({ block: 'end' });
  }
  /** Balão que vai se enchendo enquanto a resposta chega. */
  function bolhaViva() {
    const log = $('chatlog'), b = el('div', 'bolha assistant digitando', 'Ana está digitando…'); log.append(b);
    if (abaAtual === 'conversa') b.scrollIntoView({ block: 'end' });
    return {
      atualizar(t) { if (!t) return; b.className = 'bolha assistant'; b.replaceChildren(...comAcoes(el('div'), t).childNodes); if (abaAtual === 'conversa') b.scrollIntoView({ block: 'end' }); },
      remover() { b.remove(); },
    };
  }
  /* mensagens que chegam sozinhas (iniciativa / respostas atrasadas) */
  let naoLidas = 0;
  function digitando(on) {
    const log = $('chatlog'), d = document.getElementById('bolhaDigitando');
    if (on && !d && abaAtual === 'conversa') { const b = el('div', 'bolha assistant digitando', 'Ana está digitando…'); b.id = 'bolhaDigitando'; log.append(b); b.scrollIntoView({ block: 'end' }); }
    if (!on && d) d.remove();
  }
  function novaMensagem(txt, semIA) {
    bolha('assistant', txt);
    if (semIA) bolha('sistema', 'sem IA: resposta pronta');
    if (abaAtual !== 'conversa') { naoLidas++; $('badgeConversa').textContent = naoLidas; $('badgeConversa').classList.remove('oculto'); }
    toast('💬 Ana: ' + (txt.length > 70 ? txt.slice(0, 70) + '…' : txt));
    SOM.mensagem(); NOTIF.agora(txt);
    CASA.mensagemDela?.(txt);
  }
  /** Corações voando (quando ela fica muito feliz com você). */
  function coracoes() {
    for (let i = 0; i < 6; i++) { const h = el('div', 'coracao-voa', i % 2 ? '💜' : '💗'); h.style.left = (40 + Math.random() * 20) + '%'; h.style.top = (45 + Math.random() * 15) + '%'; h.style.animationDelay = i * 0.12 + 's'; document.body.append(h); setTimeout(() => h.remove(), 2400); }
  }
  async function carregarConversa() {
    const log = $('chatlog'); log.innerHTML = '';
    const msgs = await DB.ultimos('messages', 150);
    if (!msgs.length) log.append(el('div', 'bolha sistema', 'Ainda não há conversas. Diga oi para a Ana!'));
    msgs.forEach(m => log.append(comAcoes(el('div', 'bolha ' + m.role), m.content)));
    log.lastChild?.scrollIntoView({ block: 'end' });
    setTimeout(() => $('msg2').focus(), 50);
  }

  /* ---------- memórias ---------- */
  async function carregarMemorias() {
    if (!$('mCat').options.length) MEMORIA.CATEGORIAS.filter(c => c !== 'diario' && c !== 'sonho').forEach(c => $('mCat').append(new Option(c, c)));
    const q = MEMORIA.norm($('mBusca').value).trim(), quem = $('mQuem').value;
    const lista = (await MEMORIA.todas()).sort((a, b) => b.id - a.id)
      .filter(m => (!quem || m.owner === quem) && (!q || MEMORIA.norm(m.content + ' ' + m.category).includes(q)));
    const box = $('mLista'); box.innerHTML = '';
    if (!lista.length) box.append(el('p', 'muted', 'Nenhuma memória ainda.'));
    for (const m of lista) {
      const c = el('div', 'card');
      c.append(el('p', null, `${m.owner === 'ana' ? 'Ana' : 'Você'} · ${m.category}: ${m.content}`));
      c.firstChild.style.margin = '0 0 6px';
      c.append(el('div', 'small', (m.source === 'auto' ? 'automática' : 'manual') + (m.kind === 'temporario' ? ' · temporária' : '') + (m.importance >= 3 ? ' · importante' : '')));
      const l = el('div', 'linha'); l.style.marginTop = '8px';
      const ed = el('button', null, 'Editar'), ap = el('button', 'perigo', 'Apagar');
      ed.onclick = () => {   // edição no próprio cartão
        const ta = el('textarea'); ta.value = m.content; c.firstChild.replaceWith(ta); ta.focus();
        ed.textContent = 'Salvar';
        ed.onclick = async () => {
          if (!ta.value.trim()) return toast('A memória não pode ficar vazia');
          const orig = await DB.get('memories', m.id); await DB.put('memories', { ...orig, content: ta.value.trim(), source: 'manual' });
          toast('Memória atualizada'); carregarMemorias();
        };
      };
      ap.onclick = async () => { if (confirm('Apagar esta memória?')) { await DB.del('memories', m.id); carregarMemorias(); } };
      l.append(ed, ap); c.append(l); box.append(c);
    }
  }
  async function salvarMemoria() {
    const txt = $('mTexto').value.trim(); if (!txt) return toast('Escreva a memória primeiro');
    await DB.add('memories', { owner: $('mDono').value, category: $('mCat').value, content: txt, created: Date.now() / 1000, importance: +$('mImp').value, kind: 'permanente', expires: null, source: 'manual' });
    $('mTexto').value = ''; toast('Memória salva'); carregarMemorias();
  }

  /* ---------- loja ---------- */
  function carregarLoja() {
    $('ljDinheiro').textContent = '💰 ' + LOJA.fmt(LOJA.dinheiro());
    const mo = $('ljMochila'); mo.innerHTML = '';
    const mochila = Object.entries(LOJA.mochila());
    if (!mochila.length) mo.append(el('p', 'muted', 'Vazia. Compre algo abaixo!'));
    for (const [id, q] of mochila) { const d = el('div', 'm'); const i = el('img'); i.src = LOJA.icone(id); d.append(i, el('span', null, `${LOJA.ITENS[id].n} ×${q}`)); mo.append(d); }
    const cat = $('ljCatalogo'); cat.innerHTML = '';
    for (const [tipo, nome] of LOJA.CATS) {
      const c = el('div', 'card'); c.append(el('h3', null, nome)); const g = el('div', 'lj-grade');
      for (const [id, it] of Object.entries(LOJA.ITENS).filter(([, x]) => x.tipo === tipo)) {
        const d = el('div', 'lj-item' + (it.p > LOJA.dinheiro() ? ' caro' : '')); const i = el('img'); i.src = LOJA.icone(id); i.loading = 'lazy';
        d.append(i, el('b', null, it.n), el('span', 'preco', '💰 ' + LOJA.fmt(it.p)));
        if (it.usa) d.append(el('span', 'usa', it.usa)); else if (it.min) d.append(el('span', 'usa', `Melhor com afinidade ${it.min}+`));
        const b = el('button', null, 'Comprar'); b.onclick = async () => { const r = await LOJA.comprar(id); if (r.erro) return toast(r.erro); toast(`🛍 Comprado: ${it.n}`); carregarLoja(); atualizarTopo(); };
        d.append(b); g.append(d);
      }
      c.append(g); cat.append(c);
    }
  }
  function ligarLoja() {
    for (const [k, n] of LOJA.TRABALHOS) $('ljTrab').append(new Option(n, k));
    for (let h = 1; h <= 8; h++) $('ljHoras').append(new Option(`${h} h  (+${LOJA.fmt(h * LOJA.POR_HORA)})`, h));
    $('ljTrabalhar').onclick = async () => {
      const h = +$('ljHoras').value, alvo = MUNDO.minAbs() + h * 60;
      const perde = AGENDA.lista().filter(e => e.status === 'confirmado' && (e.world_day * 1440 + e.hora * 60) < alvo);
      if (perde.length && !confirm(`Trabalhar ${h} h vai fazer você FALTAR ao encontro: ${perde[0].atividade} (${AGENDA.quando(perde[0])}). Trabalhar mesmo assim?`)) return;
      $('ljTrabalhar').disabled = true;
      const r = await LOJA.trabalhar($('ljTrab').value, h);
      $('ljTrabalhar').disabled = false;
      if (r.erro) return toast(r.erro);
      toast(`💼 Você trabalhou ${h} h e ganhou 💰 ${LOJA.fmt(r.ganho)}`); atualizarTopo(); CASA.tique(true); carregarLoja();
    };
  }
  /** Caixa para escrever (carta, bilhete). Devolve o texto ou null. */
  function escrever(titulo, dica) {
    return new Promise(res => {
      $('escTitulo').textContent = titulo; $('escTexto').value = ''; $('escTexto').placeholder = dica || 'Escreva aqui…'; $('escrever').classList.remove('oculto');
      setTimeout(() => $('escTexto').focus(), 50);
      const fim = v => { $('escrever').classList.add('oculto'); $('escOk').onclick = $('escCancelar').onclick = null; res(v); };
      $('escOk').onclick = () => { const t = $('escTexto').value.trim(); if (!t) return toast('Escreva alguma coisa'); fim(t); };
      $('escCancelar').onclick = () => fim(null);
    });
  }

  /* ---------- galeria (demonstração) ---------- */
  const GL = { aba: 'roupas', roupa: 'casa', pose: null, rosto: 'neutra', cen: null };
  function desenharPalco() {
    const sp = $('glSprite');
    sp.className = GL.pose ? CENARIOS.tipoPose(GL.pose) : '';
    sp.src = GL.pose ? `img/poses/${GL.pose}.webp` : CENARIOS.ROUPAS[GL.roupa][1];
    $('glRosto').src = CENARIOS.ROSTOS[GL.rosto][GL.rostoN || 0] || CENARIOS.ROSTOS.neutra[0];
    $('glPalco').style.backgroundImage = `url(${GL.cen || 'img/quarto.jpeg'})`;
    $('glNome').textContent = (GL.pose ? 'Pose: ' + GL.pose.replace(/_/g, ' ') : CENARIOS.ROUPAS[GL.roupa][0]) + ' · ' + GL.rosto;
  }
  function gradeGaleria() {
    const g = $('glGrade'); g.innerHTML = '';
    document.querySelectorAll('[data-gl]').forEach(b => b.classList.toggle('ativo', b.dataset.gl === GL.aba));
    const item = (src, nome, sel, fn, cen) => { const d = el('div', 'gl-item' + (sel ? ' sel' : '') + (cen ? ' cen' : '')); const i = el('img'); i.src = src; i.loading = 'lazy'; d.append(i, el('div', null, nome)); d.onclick = () => { fn(); desenharPalco(); gradeGaleria(); }; g.append(d); };
    if (GL.aba === 'roupas') for (const [k, r] of Object.entries(CENARIOS.ROUPAS)) item(r[1], r[0], !GL.pose && GL.roupa === k, () => { GL.roupa = k; GL.pose = null; });
    if (GL.aba === 'poses') for (const n of [...CENARIOS.POSES.sentada, ...CENARIOS.POSES.deitada]) item(`img/poses/${n}.webp`, n.replace(/_/g, ' '), GL.pose === n, () => { GL.pose = n; });
    if (GL.aba === 'rostos') for (const [k, l] of Object.entries(CENARIOS.ROSTOS)) l.forEach((src, i) => item(src, k, GL.rosto === k && (GL.rostoN || 0) === i, () => { GL.rosto = k; GL.rostoN = i; }));
    if (GL.aba === 'cenarios') { item('img/quarto.jpeg', 'quarto da Ana', !GL.cen, () => { GL.cen = null; }, true); for (const [k, l] of Object.entries(CENARIOS.FOTOS)) l.forEach((src, i) => item(src, k.replace('_', ' ') + ' ' + (i + 1), GL.cen === src, () => { GL.cen = src; }, true)); }
  }
  function ligarGaleria() {
    $('glAbrir').onclick = () => { $('galeria').classList.remove('oculto'); desenharPalco(); gradeGaleria(); };
    $('glFechar').onclick = () => $('galeria').classList.add('oculto');
    document.querySelectorAll('[data-gl]').forEach(b => b.onclick = () => { GL.aba = b.dataset.gl; gradeGaleria(); });
    $('glUsar').onclick = () => { CASA.teste('roupa', GL.roupa); CASA.teste('pose', GL.pose || 'em_pe'); toast('Aplicado na casa. Entre num cômodo para ver (Configurações → Galeria → Voltar ao automático desfaz).'); };
    $('glAuto').onclick = () => { CASA.teste('roupa', 'auto'); CASA.teste('pose', 'auto'); toast('Roupa e pose voltaram ao automático'); };
  }

  /* ---------- agenda ---------- */
  const NOME_STATUS = { confirmado: '✅ Confirmado', acontecendo: '⭐ Acontecendo agora', aconteceu: '💜 Vocês foram', furou: '💔 Você não foi', recusado: '✖ Ela recusou', cancelado: '— Cancelado' };
  function preencherDias() {
    const sel = $('agDia'), hoje = MUNDO.hora().di, atual = sel.value; sel.innerHTML = '';
    for (let d = hoje; d < hoje + 21; d++) {
      const t = MUNDO.hora(d * 1440);
      sel.append(new Option(`${d === hoje ? 'Hoje' : d === hoje + 1 ? 'Amanhã' : t.diaSemana} — dia ${t.dia}/${String(t.mes).padStart(2, '0')}${AGENDA.temProva(d) ? ' (prova)' : ''}`, d));
    }
    if (atual) sel.value = atual;
  }
  function avisoAgenda() {
    const di = +$('agDia').value, [h, m] = ($('agHora').value || '15:00').split(':').map(Number), hd = h + (m || 0) / 60;
    const d = AGENDA.disposicao(di, hd);
    $('agAviso').textContent = (d.falta ? '⚠ Nesse horário ela tem aula: seria faltar à faculdade. ' : '') + (AGENDA.temProva(di) ? '📝 Dia de prova. ' : '') +
      ({ sim: 'Ela deve topar.', hesita: 'Ela vai hesitar…', nao: 'Ela provavelmente vai recusar.' })[d.nivel];
  }
  async function carregarAgenda() {
    preencherDias(); avisoAgenda();
    const box = $('agLista'); box.innerHTML = '';
    const agora = MUNDO.minAbs(), lista = AGENDA.lista();
    const futuros = lista.filter(e => ['confirmado', 'acontecendo'].includes(e.status));
    const passados = lista.filter(e => !['confirmado', 'acontecendo'].includes(e.status)).reverse().slice(0, 30);
    const bloco = (titulo, itens, vazio) => {
      const c = el('div', 'card'); c.append(el('h3', null, titulo));
      if (!itens.length) c.append(el('p', 'muted', vazio));
      for (const e of itens) {
        const i = el('div', 'item');
        const esq = el('div'); esq.append(el('div', null, `${e.atividade}${e.lugar ? ' — ' + e.lugar : ''}`), el('div', 'small', `${AGENDA.quando(e)}${e.falta_aula ? ' · faltando à aula' : ''} · ${NOME_STATUS[e.status] || e.status}${e.origem === 'conversa' ? ' · marcado na conversa' : ''}`));
        i.append(esq);
        if (e.status === 'confirmado') { const b = el('button', 'perigo', 'Desmarcar'); b.onclick = async () => { if (confirm('Desmarcar? Se for em cima da hora, a Ana fica chateada.')) { await AGENDA.cancelar(e.id); toast('Desmarcado'); carregarAgenda(); atualizarTopo(); } }; i.append(b); }
        if (e.status === 'acontecendo' && !e.presente) { const b = el('button', 'principal', 'Estou indo!'); b.onclick = async () => { await AGENDA.chegar(); irPara('casa'); CASA.tique(); }; i.append(b); }
        c.append(i);
      }
      box.append(c);
    };
    bloco('Próximos', futuros, 'Nada marcado ainda.');
    bloco('Histórico', passados, 'Ainda não houve encontros.');
    const au = VIDA.anivUsuario(); if (au && document.activeElement !== $('agAniv')) $('agAniv').value = `${String(au.dia).padStart(2, '0')}/${String(au.mes).padStart(2, '0')}`;
    const hoje = MUNDO.hora().di, dbox = $('agDatas'); dbox.innerHTML = '';
    const datas = VIDA.proximasDatas(360).slice(0, 8);
    if (!datas.length) dbox.append(el('p', 'muted', 'Nenhuma data especial por perto.'));
    for (const d of datas) { const t = MUNDO.hora(d.di * 1440); dbox.append(el('div', 'item', `${d.nome} — ${d.di === hoje ? 'HOJE' : d.di === hoje + 1 ? 'amanhã' : `daqui a ${d.di - hoje} dias`} (dia ${t.dia}/${String(t.mes).padStart(2, '0')})`)); }
    const notas = (await VIDA.notas()).slice(-8).reverse(), nbox = $('agNotas'); nbox.innerHTML = '';
    if (!notas.length) nbox.append(el('p', 'muted', 'Ainda não saiu nenhuma nota. Os dias de prova aparecem com "(prova)" na lista de dias.'));
    for (const n of notas) { const t = MUNDO.hora(n.di * 1440); nbox.append(el('div', 'item', `${n.nota >= 8 ? '🌟' : n.nota >= 6 ? '✅' : '😔'} ${n.materia}: ${String(n.nota).replace('.', ',')} — ${t.diaSemana}, dia ${t.dia}/${String(t.mes).padStart(2, '0')}`)); }
  }
  function ligarAgenda() {
    $('agDia').onchange = avisoAgenda; $('agHora').oninput = avisoAgenda;
    $('agAnivOk').onclick = async () => {
      const m = $('agAniv').value.match(/(\d{1,2})\D+(\d{1,2})/);
      if (!m || !(await VIDA.definirAnivUsuario(m[1], m[2]))) return toast('Use o formato dia/mês, ex.: 25/03');
      toast('Aniversário salvo 🎉'); carregarAgenda();
    };
    $('agMarcar').onclick = async () => {
      const di = +$('agDia').value, [h, m] = ($('agHora').value || '15:00').split(':').map(Number), hd = h + (m || 0) / 60;
      if (di * 1440 + hd * 60 <= MUNDO.minAbs()) return toast('Esse horário já passou');
      const atv = $('agAtv').value.trim() || 'Sair juntos';
      const r = await AGENDA.marcar(di, hd, atv, $('agLugar').value.trim());
      const box = $('agResposta'); box.innerHTML = ''; box.classList.remove('oculto');
      box.append(el('div', 'small', r.aceita ? '✅ Ela aceitou' : '✖ Ela recusou'), comAcoes(el('p'), r.resposta));
      if (r.aceita) { $('agAtv').value = ''; $('agLugar').value = ''; }
      carregarAgenda(); atualizarTopo();
    };
  }

  /* ---------- diário e sonhos ---------- */
  async function carregarDiario() {
    const box = $('dLista'); box.innerHTML = '';
    const lista = (await DB.todos('diary')).sort((a, b) => b.world_day - a.world_day || b.id - a.id).slice(0, 60);
    // Anotações automáticas de hoje (viram a página do diário quando ela dormir)
    const t = MUNDO.hora(), hoje = t.di;
    const evs = (await DB.todos('events')).filter(e => e.world_day === hoje);
    const mems = (await DB.todos('memories')).filter(m => m.world_day === hoje && !['diario', 'sonho'].includes(m.category));
    const conv = (await DB.todos('messages', { cru: true })).filter(m => m.world_day === hoje && m.role === 'user').length;
    const c = el('div', 'card hoje'); c.append(el('h3', null, `📝 Hoje — ${t.diaSemana}, ${t.txt}`), el('div', 'small', 'Anotações automáticas. A Ana sabe disso e, quando dormir, transforma em uma página do diário.'));
    const ul = el('ul');
    if (conv) ul.append(el('li', null, `Conversamos (${conv} mensage${conv > 1 ? 'ns' : 'm'} suas).`));
    evs.slice(-15).forEach(e => ul.append(el('li', null, `${e.hhmm} — ${e.content}`)));
    mems.forEach(m => ul.append(el('li', null, `Aprendi: ${m.content}`)));
    if (!ul.children.length) ul.append(el('li', 'muted', 'Nada ainda hoje.'));
    c.append(ul); box.append(c);
    if (!lista.length) box.append(el('p', 'muted', 'A primeira página aparece quando a Ana for dormir.'));
    for (const d of lista) { const c = el('div', 'card'); c.append(el('h3', null, d.title), el('div', 'small', 'Humor ao dormir: ' + d.mood)); const p = el('p', null, d.content); p.style.whiteSpace = 'pre-wrap'; c.append(p); box.append(c); }
    if (TAREFAS.pendentes()) box.prepend(el('p', 'small', '✍ A Ana está escrevendo…'));
  }
  async function carregarSonhos() {
    const box = $('sLista'); box.innerHTML = '';
    const lista = (await DB.todos('dreams')).sort((a, b) => b.world_day - a.world_day || b.id - a.id).slice(0, 60);
    if (!lista.length) box.append(el('p', 'muted', 'Ainda não há sonhos. Eles só aparecem quando a IA está ligada na hora em que a Ana dorme.'));
    for (const d of lista) { const c = el('div', 'card'); c.append(el('div', 'small', `Sonho ${d.tipo || ''} · dia ${d.world_day + 1}`)); const p = el('p', null, d.content); p.style.whiteSpace = 'pre-wrap'; c.append(p); box.append(c); }
  }

  /* ---------- rotina ---------- */
  async function carregarRotina() {
    await MUNDO.avancar();
    const t = MUNDO.hora(), st = MUNDO.estado();
    const plano = $('rPlano'); plano.innerHTML = '';
    plano.append(el('h3', null, `${t.diaSemana} — ${t.data} · ${t.txt}`), el('p', 'small', 'Plano de hoje'));
    for (const p of MUNDO.plano()) { const i = el('div', 'item'); i.append(el('span', null, `${p.hora} · ${p.atividade}`), el('span', 'small', p.local)); plano.append(i); }
    const ac = $('rAcoes'); ac.innerHTML = '';
    ac.append(el('h3', null, 'Fazer algo com a Ana'));
    const l = el('div', 'linha');
    for (const [txt, tipo] of [['Passear', 'walk'], ['Estudar juntos', 'study'], ['Assistir anime', 'watch'], ['Descansar', 'rest'], ['Desejar boa noite', 'sleep']]) {
      const b = el('button', null, txt);
      b.onclick = async () => { const r = await MUNDO.acao(tipo); toast(r.erro || r.msg); if (!r.erro && tipo !== 'sleep') MEMORIA.evento(`O usuário e a Ana: ${txt.toLowerCase()}.`); atualizarTopo(); CASA.tique(); carregarRotina(); };
      if (st.sleeping) b.disabled = true;
      l.append(b);
    }
    ac.append(l);
    const reg = $('rRegistro'); reg.innerHTML = ''; reg.append(el('h3', null, 'Últimas atividades'));
    for (const a of (await DB.ultimos('activity_log', 15)).reverse()) { const i = el('div', 'item'); i.append(el('span', null, `dia ${a.world_day + 1} · ${a.hhmm} · ${a.activity}`), el('span', 'small', a.location)); reg.append(i); }
  }

  /* ---------- configurações ---------- */
  function partesUrl(url) { const m = String(url).match(/^https?:\/\/([^/:]+)(?::(\d+))?/i); return { ip: m?.[1] || '', porta: m?.[2] || '8080' }; }
  async function mostrarConexao(forcar) {
    $('cxTexto').textContent = 'Verificando…'; $('cxPonto').className = 'ponto';
    const s = await atualizarIA(forcar), c = IA.config(), { ip, porta } = partesUrl(c.url);
    $('cxPonto').className = 'ponto ' + (s.online ? 'on' : 'off');
    if (s.online) {
      const certo = !s.modelos?.length || s.modelos.includes(c.modelo);
      $('cxTexto').textContent = `Conectada: ${IA.nomeServidor(porta, { data: (s.modelos || []).map(id => ({ id })) })} em ${ip}:${porta} · modelo ${c.modelo}` + (certo ? '' : ` — atenção: esse servidor oferece ${s.modelos.join(', ')}`);
    } else $('cxTexto').textContent = `Sem conexão com ${ip}:${porta}. Abra o seu programa de IA (Garlic no PS4, LM Studio, Ollama…) e toque em "Procurar a IA". Veja o passo a passo abaixo.`;
    const dl = $('ajModelos'); dl.innerHTML = ''; (s.modelos || []).forEach(m => dl.append(new Option(m, m)));
    $('ajIP').value = ip; $('ajPorta').value = porta; $('ajModelo').value = c.modelo; $('ajUrlFull').textContent = c.url;
    return s;
  }
  async function conectar(ip, porta, modelos, modeloPreferido) {
    const atual = modeloPreferido || IA.config().modelo;
    const modelo = !modelos?.length || modelos.includes(atual) ? atual : (modelos.find(m => m.toLowerCase() === atual.toLowerCase()) || modelos[0]);
    await IA.salvar(`http://${ip}:${porta}/v1/chat/completions`, modelo);
    const s = await mostrarConexao(true);
    toast(s.online ? 'Conectada à IA ✓' : 'A IA não respondeu');
  }
  async function carregarAjustes() {
    $('ajChave').classList.add('oculto'); $('ajMostrar').textContent = 'Ver a chave'; $('sgUsuarioAtual').textContent = await SEG.usuario();
    $('pfNome').value = NOME.atual();
    mostrarIALocal();
    $('cfgTokens').value = CONFIG.get('resp_tokens'); $('cfgTemp').value = CONFIG.get('temperatura'); $('cfgTempV').textContent = CONFIG.get('temperatura');
    $('cfgTimeout').value = CONFIG.get('timeout'); $('cfgAnalise').checked = CONFIG.get('analise');
    $('cfgLayout').value = CASA.layout(); $('cfgVel').value = CONFIG.get('vel_texto'); $('cfgFonte').value = CONFIG.get('fonte');
    $('cfgNotif').checked = CONFIG.get('notificacoes') !== false; $('cfgSons').checked = CONFIG.get('sons') !== false; $('cfgMusica').checked = CONFIG.get('musica') !== false; $('cfgSync').checked = CONFIG.get('sync') !== false; atualizarSync();
    $('cfgConvites').checked = CONFIG.get('convites'); $('cfgIniciativa').checked = CONFIG.get('iniciativa') !== false; $('cfgRealista').checked = CONFIG.get('resposta_realista') !== false; $('cfgPausaResp').checked = CONFIG.get('pausa_resposta') !== false; $('cfgTempoFechado').checked = CONFIG.get('tempo_fechado') !== false; $('cfgTranca').value = CONFIG.get('auto_tranca');
    $('ajSobre').textContent = `Sui no Life 1.9.0 · ${window.anaNativo?.plataforma === 'pc' ? 'programa do PC' : 'app'} · dados ${DB.temCripto() ? 'criptografados' : 'sem criptografia'} neste aparelho · ${await DB.contar('messages')} mensagens, ${await DB.contar('memories')} memórias.`;
    await mostrarConexao(false);
  }
  function ligarAjustes() {
    // conexão com a IA
    $('cxTestar').onclick = () => mostrarConexao(true);
    $('cxProcurar').onclick = async () => {
      const b = $('cxProcurar'), prog = $('cxProg'), box = $('cxAchados');
      b.disabled = true; b.textContent = 'Procurando…'; prog.classList.remove('oculto'); box.innerHTML = '';
      const achados = await IA.procurarIA((fr, n) => { prog.firstChild.style.width = Math.round(fr * 100) + '%'; b.textContent = `Procurando… ${Math.round(fr * 100)}%` + (n ? ` · ${n} achada(s)` : ''); });
      b.disabled = false; b.textContent = '🔍 Procurar a IA'; prog.classList.add('oculto');
      if (!achados.length) { box.append(el('p', 'erro', 'Não achei nenhuma IA. Confira se o programa de IA está aberto (com um modelo carregado) e no mesmo Wi-Fi. Veja o passo a passo logo abaixo.')); return; }
      if (achados.length === 1 && await IA.confiavel(achados[0].ip, achados[0].porta)) { await conectar(achados[0].ip, achados[0].porta, achados[0].modelos); return; }
      box.append(el('p', 'small', 'Conecte só se esse aparelho for seu (ou de alguém de confiança): as conversas vão para ele.'));
      for (const a of achados) {
        const d = el('div', 'achado'); d.append(el('span', null, `${a.nome} · ${a.ip}:${a.porta} · ${a.modelos.join(', ')}`));
        const bt = el('button', 'principal', 'Conectar'); bt.onclick = () => { box.innerHTML = ''; conectar(a.ip, a.porta, a.modelos); }; d.append(bt); box.append(d);
      }
    };
    $('ajSalvarIA').onclick = async () => {
      const ip = $('ajIP').value.trim().replace(/^https?:\/\//, '').replace(/[:/].*$/, '');
      if (!/^[\w.-]+$/.test(ip)) return toast('Digite o IP da IA, ex.: 192.168.0.100 (ou 127.0.0.1 se estiver neste aparelho)');
      await IA.salvar(`http://${ip}:${+$('ajPorta').value || 8080}/v1/chat/completions`, $('ajModelo').value);
      const s = await mostrarConexao(true); toast(s.online ? 'Conectada ✓' : 'Não respondeu');
    };
    $('pIA').onclick = () => irPara('ajustes');
    // IA no celular
    if ((typeof IALOCAL !== 'undefined' && IALOCAL.disponivel())) {
      IALOCAL.aoProgresso(p => {
        const m = IALOCAL.MODELOS.find(x => x.arquivo === p.arquivo), bar = $('ilProg');
        if (p.estado === 'baixando') {
          bar.classList.remove('oculto'); const pc = p.total ? Math.floor(p.baixado / p.total * 100) : 0; bar.firstChild.style.width = pc + '%';
          $('ilProgTxt').textContent = `Baixando ${m?.nome || ''}: ${IALOCAL.GB(p.baixado)} de ${IALOCAL.GB(p.total)} (${pc}%)`;
        } else {
          bar.classList.add('oculto');
          $('ilProgTxt').textContent = p.estado === 'pronto' ? `✓ ${m?.nome} baixada! Toque em "Testar".` : p.estado === 'pausado' ? 'Download pausado. Toque em "Baixar" para continuar de onde parou.' : `Erro no download: ${p.erro || ''}. Toque em "Baixar" para tentar de novo (continua de onde parou).`;
          mostrarIALocal(); atualizarIA(true);
        }
      });
      $('ilModo').onchange = async e => { await DB.setKv('ia_modo', e.target.value); atualizarIA(true); toast('Pronto ✓'); };
      $('ilDesligar').onclick = async () => { await IALOCAL.desligar(); $('ilEstado').textContent = 'Motor desligado (ele liga sozinho na próxima mensagem).'; };
      $('ilTestar').onclick = async () => {
        const b = $('ilTestar'); b.disabled = true; const t0 = Date.now();
        try {
          $('ilEstado').textContent = 'Ligando o motor… (pode levar alguns segundos)';
          await IALOCAL.ligar();
          $('ilEstado').textContent = 'Motor ligado. Pedindo uma frase…';
          const a = IALOCAL.alvo(), t1 = Date.now();
          const r = await IA.http(a.url, 'POST', { model: 'local', messages: [{ role: 'user', content: 'Diga só "Oi! Estou funcionando." em português.' }], max_tokens: 30, temperature: 0.3, chat_template_kwargs: { enable_thinking: false } }, 120000, { Authorization: 'Bearer ' + a.chave });
          if (!r.ok) throw new Error('HTTP ' + r.status);
          const txt = (JSON.parse(r.texto)?.choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
          $('ilEstado').textContent = `✓ Funcionou em ${((Date.now() - t1) / 1000).toFixed(1)} s (motor ligou em ${((t1 - t0) / 1000).toFixed(1)} s): "${txt.slice(0, 80)}"`;
        } catch (e) { $('ilEstado').textContent = '✗ ' + e.message; }
        finally { b.disabled = false; }
      };
    }
    // perfil e nome
    $('pfSalvarNome').onclick = async () => { try { const n = await SEG.mudarNome($('pfNome').value); $('pfNome').value = n; toast(`Agora ela se chama ${n} 💜`); } catch (e) { toast(e.message); } };
    $('pfTrocar').onclick = () => { if (!MEMORIA.ocupada()) location.reload(); };
    $('pfApagar').onclick = async () => {
      if ($('pfConf').value.trim().toUpperCase() !== 'APAGAR') return toast('Digite APAGAR para confirmar');
      if (!confirm('Apagar este perfil e tudo dele neste aparelho? Não dá para desfazer.')) return;
      try { await SEG.apagarPerfil($('pfSenha').value); } catch (e) { toast(e.message); }
    };
    // respostas
    $('cfgTokens').onchange = e => CONFIG.set('resp_tokens', +e.target.value);
    $('cfgTemp').oninput = e => { $('cfgTempV').textContent = e.target.value; CONFIG.set('temperatura', +e.target.value); };
    $('cfgTimeout').onchange = e => CONFIG.set('timeout', +e.target.value);
    $('cfgAnalise').onchange = e => CONFIG.set('analise', e.target.checked);
    // casa e aparência
    $('cfgLayout').onchange = e => CASA.mudarLayout(e.target.value);
    $('cfgVel').onchange = e => CONFIG.set('vel_texto', e.target.value);
    $('cfgFonte').onchange = e => CONFIG.set('fonte', e.target.value);
    $('cfgConvites').onchange = e => CONFIG.set('convites', e.target.checked);
    $('cfgIniciativa').onchange = e => CONFIG.set('iniciativa', e.target.checked);
    $('cfgNotif').onchange = e => CONFIG.set('notificacoes', e.target.checked);
    $('cfgSons').onchange = async e => { await CONFIG.set('sons', e.target.checked); SOM.atualizar(); };
    $('cfgMusica').onchange = async e => { await CONFIG.set('musica', e.target.checked); SOM.atualizar(); };
    $('cfgSync').onchange = async e => { await CONFIG.set('sync', e.target.checked); await SYNC.ligarServidor(); atualizarSync(); if (e.target.checked) SYNC.sincronizar('manual'); };
    const syRodar = async modo => { $('syEstado').textContent = '📡 Procurando o outro aparelho…'; await SYNC.sincronizar(modo); atualizarSync(); };
    $('syAgora').onclick = () => syRodar('manual');
    $('syTrazer').onclick = () => confirm('Substituir a Ana DESTE aparelho pela do PC? (Fica uma cópia para desfazer.)') && syRodar('trazer');
    $('syLevar').onclick = () => confirm('Substituir a Ana do PC pela DESTE aparelho? (O PC guarda uma cópia para desfazer.)') && syRodar('levar');
    $('sySalvar').onclick = async () => { if (!$('syU').value.trim() || !$('syS').value) return toast('Preencha usuário e senha do PC'); await SYNC.definirSenhaDoPar($('syU').value, $('syS').value); $('syS').value = ''; syRodar('manual'); };
    $('syDesfazer').onclick = async () => { if (!confirm('Voltar a Ana deste aparelho para como estava antes da última sincronização?')) return; try { await SYNC.desfazer(); } catch (e) { toast(e.message); } };
    $('cfgRealista').onchange = e => CONFIG.set('resposta_realista', e.target.checked);
    $('cfgPausaResp').onchange = e => CONFIG.set('pausa_resposta', e.target.checked);
    $('cfgTempoFechado').onchange = e => CONFIG.set('tempo_fechado', e.target.checked);
    $('cfgTranca').onchange = e => CONFIG.set('auto_tranca', +e.target.value);
    $('cfgPadrao').onclick = async () => { if (!confirm('Voltar as configurações ao padrão?')) return; await CONFIG.restaurar(); CASA.mudarLayout('auto'); carregarAjustes(); toast('Configurações restauradas'); };
    // segurança
    const tentar = async (fn, ok) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(e.message); } };
    $('cfTrocarSenha').onclick = () => tentar(async () => {
      await SEG.trocarSenha($('cfS0').value, $('cfS1').value, $('cfS2').value); ['cfS0', 'cfS1', 'cfS2'].forEach(i => { $(i).value = ''; });
    }, 'Senha trocada ✓');
    $('cfTrocarUser').onclick = () => tentar(async () => {
      await SEG.trocarUsuario($('cfUS').value, $('cfU').value); $('cfUS').value = ''; $('cfU').value = ''; $('sgUsuarioAtual').textContent = await SEG.usuario();
    }, 'Usuário trocado ✓');
    $('ajMostrar').onclick = () => tentar(async () => {
      const box = $('ajChave');
      if (!box.classList.contains('oculto')) { box.classList.add('oculto'); $('ajMostrar').textContent = 'Ver a chave'; return; }
      box.textContent = await SEG.verChaveRecuperacao($('cfRS').value); $('cfRS').value = '';
      box.classList.remove('oculto'); $('ajMostrar').textContent = 'Esconder a chave';
    });
    $('ajGerar').onclick = () => tentar(async () => {
      if (!confirm('Gerar uma chave de recuperação nova? A antiga deixa de funcionar.')) return;
      const k = await SEG.novaChaveRecuperacao($('cfRS').value); $('cfRS').value = '';
      $('ajChave').textContent = k; $('ajChave').classList.remove('oculto'); $('ajMostrar').textContent = 'Esconder a chave';
      toast('Chave nova criada. Anote!');
    });
    $('ajTrancar').onclick = () => SEG.trancar();
    // recomeçar
    $('rsBotao').onclick = () => tentar(async () => {
      const o = { conversas: $('rsConversas').checked, memorias: $('rsMemorias').checked, diario: $('rsDiario').checked, relacao: $('rsRelacao').checked };
      if (!Object.values(o).some(Boolean)) throw new Error('Marque pelo menos uma opção.');
      await SEG.confirmarSenha($('rsSenha').value); $('rsSenha').value = '';
      if (!confirm('Tem certeza? O que foi marcado será apagado para sempre.')) return;
      await DB.recomecar(o);
      toast('A Ana recomeçou. Recarregando…'); setTimeout(() => location.reload(), 900);
    });
    $('ajExportar').onclick = async () => {
      let dados; try { dados = await SEG.cifrarBackup(await DB.exportar(), $('bkSenha').value); } catch (e) { return toast(e.message === 'Digite a sua senha.' ? 'Digite a sua senha para proteger o backup.' : e.message); }
      $('bkSenha').value = ''; const t = MUNDO.hora();
      const blob = new Blob([JSON.stringify(dados)], { type: 'application/json' });
      const a = el('a'); a.href = URL.createObjectURL(blob); a.download = `backup_ana_dia${t.di + 1}.json`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    $('ajImportar').onclick = () => $('ajArquivo').click();
    $('ajArquivo').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      if (!confirm('Importar substitui TUDO o que está neste app (conversas, memórias, diário). Continuar?')) return;
      try {
        let d = JSON.parse(await f.text());
        if (SEG.ehBackupCifrado(d)) { d = await SEG.abrirBackup(d, $('bkSenha').value); $('bkSenha').value = ''; }
        await DB.importar(d); toast('Backup importado. Recarregando…'); setTimeout(() => location.reload(), 900);
      } catch (err) { alert('Não consegui importar: ' + err.message); }
    };
    // modo de teste
    $('ajTeste').onchange = e => { $('painelTeste').classList.toggle('oculto', !e.target.checked); sincronizarTeste(); };
    const mudar = (id, campo) => $(id).oninput = async e => { await MUNDO.ajustarTeste({ [campo]: +e.target.value }); atualizarTopo(); CASA.tique(); };
    mudar('sAff', 'affinity'); mudar('sTrust', 'trust'); mudar('sEn', 'energy');
    for (const [k, r] of Object.entries(CENARIOS.ROUPAS)) $('sOut').append(new Option(r[0], k));
    for (const n of [...CENARIOS.POSES.sentada, ...CENARIOS.POSES.deitada]) $('sPose').append(new Option(n.replace(/_/g, ' '), n));
    $('sOut').onchange = e => CASA.teste('roupa', e.target.value);
    $('sPose').onchange = e => CASA.teste('pose', e.target.value);
    $('sSit').onchange = e => CASA.teste('sit', e.target.value);
    $('bInvite').onclick = () => { irPara('casa'); CASA.sendInvite(true); };
    $('bAcordar').onclick = async () => { await MUNDO.acordar(); atualizarTopo(); CASA.tique(); toast('A Ana acordou'); };
  }
  function sincronizarTeste() {
    const st = MUNDO.estado();
    for (const [id, v, k] of [['sAff', st.affinity, 'vAff'], ['sTrust', st.trust, 'vTrust'], ['sEn', st.energy, 'vEn']]) { if (document.activeElement !== $(id)) $(id).value = v; $(k).textContent = Math.round(v); }
  }

  /* ---------- tempo ---------- */
  function ligarTempo() {
    const sels = document.querySelectorAll('.selVel');
    const sinc = () => sels.forEach(s => { s.value = String(MUNDO.velocidade()); });
    sels.forEach(s => {
      for (const [v, n] of Object.entries(MUNDO.VELOCIDADES)) s.append(new Option(n, v));
      s.onchange = async e => { await MUNDO.mudarVelocidade(+e.target.value); sinc(); toast('Velocidade: ' + MUNDO.VELOCIDADES[MUNDO.velocidade()]); };
    });
    sinc();
    $('tPausa').onclick = async () => {
      if (MUNDO.pausadoManual()) { await MUNDO.retomar('manual'); toast('▶ O tempo voltou a correr'); } else { await MUNDO.pausar('manual'); toast('⏸ Tempo pausado'); }
      atualizarTopo();
    };
    const pular = async (alvo, nome) => {
      if (alvo == null) return;
      const perde = AGENDA.lista().filter(e => e.status === 'confirmado' && (e.world_day * 1440 + e.hora * 60) < alvo);
      if (perde.length && !confirm(`Pular o tempo vai fazer você FALTAR ao encontro: ${perde[0].atividade} (${AGENDA.quando(perde[0])}). A Ana vai ficar te esperando. Pular mesmo assim?`)) return;
      const de = MUNDO.hora();
      document.querySelectorAll('#tPulos button, #tIr').forEach(b => b.disabled = true);
      const r = await MUNDO.pular(alvo);
      document.querySelectorAll('#tPulos button, #tIr').forEach(b => b.disabled = false);
      if (r.erro) return toast(r.erro);
      const para = MUNDO.hora(), dias = para.di - de.di;
      toast(`⏩ ${nome}: ${para.diaSemana} ${para.txt}` + (dias > 0 ? ` (+${dias} dia${dias > 1 ? 's' : ''})` : ''));
      MEMORIA.evento(`O tempo passou até ${para.txt}${dias > 0 ? ` de ${para.diaSemana}` : ''}.`);
      atualizarTopo(); CASA.tique(true); carregarRotina();
    };
    document.querySelectorAll('#tPulos button').forEach(b => b.onclick = () => pular(MUNDO.proximo(b.dataset.pulo), b.textContent.replace(/^\S+\s/, '')));
    $('tIr').onclick = () => { const [h, m] = ($('tHora').value || '15:00').split(':').map(Number); pular(MUNDO.proximo('hora', h + (m || 0) / 60), $('tHora').value); };
    $('pRelogio').onclick = () => irPara('rotina');
  }

  function iniciar() {
    ligarTempo(); ligarAgenda(); ligarGaleria(); ligarLoja();
    document.querySelectorAll('#abas button').forEach(b => b.onclick = () => irPara(b.dataset.aba));
    $('mAdd').onclick = salvarMemoria;
    let bt; $('mBusca').oninput = () => { clearTimeout(bt); bt = setTimeout(carregarMemorias, 250); };
    $('mQuem').onchange = carregarMemorias;
    ligarAjustes();
  }
  return { sugestaoNaConversa, atualizarSync, recarregarConversa: () => carregarConversa(), bolhaViva, escrever, digitando, novaMensagem, coracoes, iniciar, toast, atualizarTopo, atualizarIA, bolha, irPara, casaVisivel: () => abaAtual === 'casa', aba: () => abaAtual,
    recarregarAbaSeVisivel: () => { if (abaAtual === 'agenda' && document.activeElement?.closest?.('#aba-agenda .card') == null) carregarAgenda(); if (abaAtual === 'diario') carregarDiario(); if (abaAtual === 'sonhos') carregarSonhos(); } };
})();
