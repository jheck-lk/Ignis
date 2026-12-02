import { contextBridge, ipcRenderer } from 'electron'
import type { ApiIgnis, Pedido, StatusFonte } from '../shared/tipos'

function ouvir<T>(canal: string, cb: (v: T) => void): () => void {
  const f = (_: unknown, v: T) => cb(v)
  ipcRenderer.on(canal, f)
  return () => ipcRenderer.off(canal, f)
}

const api: ApiIgnis = {
  estadoInicial: () => ipcRenderer.invoke('estado-inicial'),
  aoReceberPedido: (cb) => ouvir<Pedido>('pedido', cb),
  aoMudarVisitantes: (cb) => ouvir<number>('visitantes', cb),
  aoMudarStatus: (cb) => ouvir<StatusFonte>('status', cb),
  alternarTelaCheia: () => ipcRenderer.send('tela-cheia'),
  salvarConfig: (c) => ipcRenderer.invoke('salvar-config', c),
  salvarChaveStripe: (chave) => ipcRenderer.invoke('salvar-chave-stripe', chave),
  testarStripe: (chave) => ipcRenderer.invoke('testar-stripe', chave),
  enviarPedidoTesteWebhook: () => ipcRenderer.invoke('webhook-teste'),
  historicoDias: () => ipcRenderer.invoke('historico-dias'),
  historicoDia: (dia) => ipcRenderer.invoke('historico-dia', dia),
  exportarCsv: (dia) => ipcRenderer.invoke('exportar-csv', dia),
  importarCsv: () => ipcRenderer.invoke('importar-csv'),
  salvarNotaPdf: (dia, id) => ipcRenderer.invoke('nota-pdf', dia, id)
}

// Chegou histórico novo (ex.: Stripe terminou de baixar as vendas do dia): recarrega
ipcRenderer.on('recarregar', () => location.reload())

contextBridge.exposeInMainWorld('ignis', api)
