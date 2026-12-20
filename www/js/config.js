/* Modo "dormindo": no celular, com o app em segundo plano, nada roda (nem relógio, nem rede, nem IA),
   para não esquentar nem gastar bateria. Ao voltar, o tempo que passou é calculado de uma vez.
   No PC o app continua acordado (ele avisa as mensagens e responde à sincronização do celular). */
window.appAcordado = () => !document.hidden || window.anaNativo?.plataforma === 'pc';
/** Espera o app voltar para a tela (resolve na hora se já está acordado). */
window.esperarAcordar = () => new Promise(ok => {
  if (appAcordado()) return ok();
  const f = () => { if (appAcordado()) { document.removeEventListener('visibilitychange', f); ok(); } };
  document.addEventListener('visibilitychange', f);
});
/* =====================================================================
   Configurações gerais (guardadas no aparelho).
   ===================================================================== */
'use strict';
const CONFIG = (() => {
  const PADRAO = {
    resp_tokens: 500,        // tamanho máximo das respostas da Ana
    temperatura: 0.7,        // criatividade (mais baixa = inventa menos)
    timeout: 180,            // segundos esperando a IA
    vel_texto: 'normal',     // rapida | normal | lenta | instantanea
    fonte: 'm',              // p | m | g
    convites: true,          // convites espontâneos da Ana
    iniciativa: true,        // ela manda mensagem primeiro (bom dia, saudade, novidades)
    resposta_realista: true, // dormindo ou em aula, ela responde depois
    auto_tranca: 0,          // minutos sem uso até trancar (0 = nunca)
    analise: true,           // a Ana aprende memórias sozinha depois de cada conversa
    tempo_fechado: true,     // o tempo da Ana passa mesmo com o app fechado
    pausa_resposta: true,    // o relógio para enquanto a Ana pensa na resposta
    notificacoes: true,      // avisa quando ela manda mensagem (PC e celular)
    sons: true,              // aviso de mensagem e chuva
    musica: true,            // música calma de fundo na casa
    sync: true,              // sincronizar PC ⇄ celular pela rede de casa
  };
  let c = { ...PADRAO };
  async function carregar() { c = { ...PADRAO, ...(await DB.kv('config', {})) }; aplicar(); }
  function get(k) { return c[k]; }
  async function set(k, v) { c[k] = v; await DB.setKv('config', c); aplicar(); }
  async function restaurar() { c = { ...PADRAO }; await DB.setKv('config', c); aplicar(); }
  function aplicar() { document.body.style.zoom = { p: 0.88, m: 1, g: 1.15 }[c.fonte] || 1; }
  const msPorLetra = () => ({ rapida: 7, normal: 18, lenta: 32, instantanea: 0 })[c.vel_texto] ?? 18;
  return { carregar, get, set, restaurar, msPorLetra, PADRAO };
})();
