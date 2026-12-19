/* =====================================================================
   Nome da companheira (escolhido por cada perfil; o padrão é "Ana").
   O app inteiro foi escrito com "Ana": aqui o nome é trocado na tela
   (inclusive no que aparece depois), nos avisos e no que vai para a IA.
   ===================================================================== */
'use strict';
const NOME = (() => {
  let nome = 'Ana';
  const RE = /\bAna\b|\bANA\b/g;
  const ultimo = new WeakMap();      // texto que nós mesmos colocamos (evita repetir a troca)
  const original = new WeakMap();    // texto original, para poder trocar de novo se o nome mudar
  const trocar = t => t.replace(RE, m => (m === 'ANA' ? nome.toUpperCase() : nome));
  /** Troca "Ana" pelo nome escolhido num texto qualquer. */
  function aplicar(t) { if (t == null || nome === 'Ana') return t; RE.lastIndex = 0; return String(t).replace(RE, m => (m === 'ANA' ? nome.toUpperCase() : nome)); }

  function noTexto(n) {
    const atual = n.nodeValue;
    if (ultimo.get(n) === atual) return;                     // já trocado por nós
    RE.lastIndex = 0;
    const base = atual;
    if (!/\bAna\b|\bANA\b/.test(base)) return;
    original.set(n, base);
    const novo = nome === 'Ana' ? base : trocar(base);
    ultimo.set(n, novo);
    if (novo !== atual) n.nodeValue = novo;
  }
  const ATRIBUTOS = ['placeholder', 'title', 'aria-label'];
  function noElemento(el) {
    for (const a of ATRIBUTOS) {
      const v = el.getAttribute?.(a); if (!v) continue;
      const chave = 'nomeOrig_' + a.replace('-', '_');
      if (el.dataset && !(chave in el.dataset) && /\bAna\b/.test(v)) el.dataset[chave] = v;
      if (el.dataset?.[chave]) { const novo = nome === 'Ana' ? el.dataset[chave] : trocar(el.dataset[chave]); if (v !== novo) el.setAttribute(a, novo); }
    }
  }
  function percorrer(raiz) {
    if (!raiz) return;
    if (raiz.nodeType === 3) return noTexto(raiz);
    if (raiz.nodeType !== 1) return;
    if (raiz.tagName === 'SCRIPT' || raiz.tagName === 'STYLE' || raiz.tagName === 'TEXTAREA') return;
    noElemento(raiz);
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeType === 3 ? noTexto(n) : noElemento(n);
  }
  function tituloJanela() { document.title = nome; }
  // Tudo o que aparecer depois na tela também passa pela troca.
  new MutationObserver(lista => {
    if (nome === 'Ana') return;
    for (const m of lista) {
      if (m.type === 'characterData') noTexto(m.target);
      else if (m.type === 'attributes') noElemento(m.target);
      else m.addedNodes.forEach(percorrer);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
  // Caixas de confirmação do sistema também.
  const conf0 = window.confirm.bind(window), alerta0 = window.alert.bind(window);
  window.confirm = t => conf0(aplicar(t)); window.alert = t => alerta0(aplicar(t));

  /** Valida um nome digitado. Devolve o nome arrumado ou lança erro. */
  function validar(t) {
    t = String(t || '').trim().replace(/\s+/g, ' ');
    if (!t) throw new Error('Escolha um nome.');
    if (t.length > 20) throw new Error('Use no máximo 20 letras.');
    if (!/^[\p{L}][\p{L}' .-]*$/u.test(t)) throw new Error('Use só letras (pode ter espaço, hífen ou apóstrofo).');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  /** Define o nome e atualiza a tela inteira na hora. */
  function definir(n) {
    nome = n || 'Ana';
    // volta cada texto ao original e troca de novo com o nome novo
    const w = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      const o = original.get(t); if (o != null && ultimo.get(t) === t.nodeValue) { ultimo.delete(t); t.nodeValue = o; }
    }
    percorrer(document.body); tituloJanela();
  }
  return { aplicar, definir, validar, atual: () => nome };
})();
