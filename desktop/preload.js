const { contextBridge, ipcRenderer } = require('electron');
// Única ponte exposta à página: fazer um pedido HTTP para a IA.
contextBridge.exposeInMainWorld('anaNativo', {
  http: (req) => ipcRenderer.invoke('ana:http', req),
  redes: () => ipcRenderer.invoke('ana:redes'),
  /** Pedido com resposta aos pedaços: aoPedaco(texto) é chamado a cada pedaço. */
  stream: async (req, aoPedaco) => {
    const id = Math.random().toString(36).slice(2);
    const f = (_e, qual, s) => { if (qual === id) aoPedaco(s); };
    ipcRenderer.on('ana:parte', f);
    try { return await ipcRenderer.invoke('ana:stream', id, req); } finally { ipcRenderer.removeListener('ana:parte', f); }
  },
  focar: () => ipcRenderer.invoke('ana:focar'),
  notificar: (aviso) => ipcRenderer.invoke('ana:notificar', aviso),
  aoAbrirConversa: (fn) => { ipcRenderer.removeAllListeners('ana:abrir-conversa'); ipcRenderer.on('ana:abrir-conversa', () => fn()); },
  /** Sincronização com o celular: liga/desliga a porta e responde aos pedidos. */
  syncLigar: (ligar) => ipcRenderer.invoke('ana:sync-ligar', !!ligar),
  aoPedidoSync: (fn) => {
    ipcRenderer.removeAllListeners('ana:sync-pedido');
    ipcRenderer.on('ana:sync-pedido', async (_e, id, pedido) => {
      let r; try { r = await fn(pedido); } catch (err) { r = { status: 500, corpo: { erro: String(err?.message || err) } }; }
      ipcRenderer.invoke('ana:sync-resposta', id, r);
    });
  },
  plataforma: 'pc',
});
