/* =====================================================================
   IA dentro do celular (experimental, só no app Android).
   O app baixa um modelo uma vez e roda o motor (llama.cpp) no próprio
   aparelho, sem internet, sem PS4 e sem PC. Quando a IA de casa está por
   perto, ela continua sendo a preferida (é mais esperta e não esquenta o celular).
   ===================================================================== */
'use strict';
const IALOCAL = (() => {
  const P = () => window.Capacitor?.Plugins?.IALocal;
  const PORTA = 8090;
  const HF = 'https://huggingface.co/unsloth';
  const MODELOS = [
    { id: 'leve', nome: 'Leve', arquivo: 'Qwen3.5-2B-Q4_0.gguf', url: `${HF}/Qwen3.5-2B-GGUF/resolve/main/Qwen3.5-2B-Q4_0.gguf`,
      tamanho: 1.21e9, ramMin: 3.5e9, ramBoa: 5.5e9, desc: 'Responde mais rápido, mas é menos esperta.' },
    { id: 'recomendada', nome: 'Melhor', arquivo: 'Qwen3.5-4B-Q4_0.gguf', url: `${HF}/Qwen3.5-4B-GGUF/resolve/main/Qwen3.5-4B-Q4_0.gguf`,
      tamanho: 2.58e9, ramMin: 5.5e9, ramBoa: 7.5e9, desc: 'Mais esperta, porém mais lenta. Para celulares com 8 GB de RAM ou mais.' },
  ];
  let chave = sessionStorage.getItem('ialocal_chave');
  if (!chave) { chave = Array.from(crypto.getRandomValues(new Uint8Array(24)), b => 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 56]).join(''); sessionStorage.setItem('ialocal_chave', chave); }
  let ligando = null, ligado = false, info = null;

  const disponivel = () => !!P() && window.Capacitor?.isNativePlatform?.();
  const GB = b => (b / 1e9).toFixed(b >= 10e9 ? 0 : 1).replace('.', ',') + ' GB';

  async function obterInfo() { if (!disponivel()) return null; info = await P().info(); ligado = !!info.rodando; return info; }

  /** O aparelho aguenta? Devolve {ok, motivo, recomendado}. */
  function avaliar(i = info) {
    if (!i) return { ok: false, motivo: 'Disponível só no app de Android.' };
    if (!i.motor) return { ok: false, motivo: 'Este APK veio sem o motor de IA.' };
    if (!/arm64/.test(i.abi)) return { ok: false, motivo: `Processador não compatível (${i.abi}).` };
    if (!i.dotprod) return { ok: false, motivo: 'O processador deste celular é antigo demais para rodar a IA.' };
    if (i.ram < MODELOS[0].ramMin) return { ok: false, motivo: `Pouca memória (${GB(i.ram)} de RAM). Precisa de pelo menos 4 GB.` };
    return { ok: true, recomendado: i.ram >= MODELOS[1].ramBoa ? 'recomendada' : 'leve' };
  }
  const baixado = (m, i = info) => !!i?.modelos?.some(x => x.arquivo === m.arquivo);
  /** O modelo em uso: o escolhido (se baixado) ou qualquer um baixado. */
  async function modeloAtual() {
    if (!disponivel()) return null;
    const i = info || await obterInfo();
    const escolhido = await DB.kv('ialocal_modelo');
    return MODELOS.find(m => m.id === escolhido && baixado(m, i)) || MODELOS.slice().reverse().find(m => baixado(m, i)) || null;
  }
  /** Tem IA no celular pronta para usar (e o aparelho aguenta)? */
  async function pronta() { return disponivel() && avaliar(info || await obterInfo()).ok && !!(await modeloAtual()); }

  /** Liga o motor (se ainda não estiver ligado). */
  async function ligar() {
    if (ligado) return true;
    if (ligando) return ligando;
    ligando = (async () => {
      const m = await modeloAtual(); if (!m) throw new Error('Nenhum modelo baixado.');
      const threads = Math.max(2, Math.min(4, (info?.nucleos || 4) - 2));
      await P().iniciar({ arquivo: m.arquivo, chave, porta: PORTA, ctx: 12288, threads });
      ligado = true; return true;
    })();
    try { return await ligando; } catch (e) { ligado = false; throw e; } finally { ligando = null; }
  }
  async function desligar() { if (disponivel()) await P().parar(); ligado = false; }
  /** Confere se o motor ainda está vivo; se não, liga de novo. */
  async function reiniciar() { const i = await obterInfo(); if (!i?.rodando) { ligado = false; await ligar(); return 'religado'; } return 'vivo'; }

  async function baixar(id) {
    const m = MODELOS.find(x => x.id === id);
    const i = await obterInfo();
    if (i.espacoLivre < m.tamanho * 1.1 - (i.modelos.find(x => x.arquivo === m.arquivo + '.part')?.tamanho || 0)) throw new Error(`Falta espaço: precisa de ${GB(m.tamanho)} livres (tem ${GB(i.espacoLivre)}).`);
    await P().baixar({ url: m.url, arquivo: m.arquivo });
  }
  const cancelar = () => P().cancelar();
  async function apagar(id) { const m = MODELOS.find(x => x.id === id); ligado = false; await P().apagar({ arquivo: m.arquivo }); await obterInfo(); }
  const aoProgresso = fn => disponivel() && P().addListener('progresso', fn);
  /** Endereço do motor no próprio celular (só este app tem a chave). */
  const alvo = () => ({ url: `http://127.0.0.1:${PORTA}/v1/chat/completions`, modelo: 'local', chave, local: true });

  return { reiniciar, MODELOS, GB, disponivel, obterInfo, avaliar, baixado, modeloAtual, pronta, ligar, desligar, baixar, cancelar, apagar, aoProgresso, alvo,
    ligado: () => ligado, info: () => info };
})();
