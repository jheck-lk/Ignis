import { app, BrowserWindow, dialog, type SaveDialogOptions } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ResultadoTeste } from '../shared/config'
import type { Pedido } from '../shared/tipos'
import { localizar } from './localizar'

/*
  Histórico de vendas: exportar/importar planilha (CSV) e "notinha" em PDF.

  Formato do CSV (o mesmo para exportar e importar), pensado para abrir no
  Excel em português: separador ";", vírgula nos centavos, UTF-8 com BOM.
    id;numero;data;hora;valor;produto;cidade;pais;pais_nome;lat;lon
  Na importação só "valor" e "data" são obrigatórios; o resto é opcional.
*/

const COLUNAS = ['id', 'numero', 'data', 'hora', 'valor', 'produto', 'cidade', 'pais', 'pais_nome', 'lat', 'lon']
const LIMITE_ARQUIVO = 20 * 1024 * 1024 // 20 MB
const LIMITE_LINHAS = 200_000

// Janelas de salvar/abrir. Em desenvolvimento, os testes automáticos podem
// responder por elas (IGNIS_TESTE_SALVAR_EM=<pasta>, IGNIS_TESTE_ABRIR=<arquivo>).
// No .exe isso não existe.
async function escolherOndeSalvar(janela: BrowserWindow, op: SaveDialogOptions & { defaultPath: string }) {
  const pasta = !app.isPackaged ? process.env.IGNIS_TESTE_SALVAR_EM : undefined
  if (pasta) return join(pasta, op.defaultPath)
  const r = await dialog.showSaveDialog(janela, op)
  return r.canceled ? null : (r.filePath ?? null)
}
async function escolherArquivo(janela: BrowserWindow) {
  const teste = !app.isPackaged ? process.env.IGNIS_TESTE_ABRIR : undefined
  if (teste) return teste
  const r = await dialog.showOpenDialog(janela, {
    title: 'Importar vendas',
    properties: ['openFile'],
    filters: [{ name: 'Planilha CSV', extensions: ['csv', 'txt'] }]
  })
  return r.canceled ? null : (r.filePaths[0] ?? null)
}

const dois = (n: number) => String(n).padStart(2, '0')
export const chaveDoDia = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`

// ------------------------------- exportar -----------------------------------
/**
 * Célula de CSV segura: aspas quando precisa e, em TEXTO, sem "fórmulas"
 * (proteção contra CSV injection: texto vindo de loja/webhook começando com
 * = + - @ viraria fórmula no Excel). Números negativos legítimos passam.
 */
function celula(v: string, texto: boolean): string {
  let s = v
  if (texto && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function paraCsv(pedidos: Pedido[]): string {
  const linhas = pedidos.map((p) => {
    const d = new Date(p.criadoEm)
    const txt = (s: string) => celula(s, true)
    const num = (n: number, casas: number) => celula(n.toFixed(casas).replace('.', ','), false)
    return [
      txt(p.id),
      txt(p.numero),
      celula(chaveDoDia(d), false),
      celula(`${dois(d.getHours())}:${dois(d.getMinutes())}:${dois(d.getSeconds())}`, false),
      num(p.valor, 2),
      txt(p.produto),
      txt(p.cidade),
      txt(p.pais),
      txt(p.paisNome),
      num(p.lat, 4),
      num(p.lon, 4)
    ].join(';')
  })
  return '﻿' + [COLUNAS.join(';'), ...linhas].join('\r\n') + '\r\n'
}

export async function exportarCsv(janela: BrowserWindow, pedidos: Pedido[], nomeSugerido: string): Promise<ResultadoTeste> {
  if (!pedidos.length) return { ok: false, mensagem: 'Não há vendas para exportar' }
  const destino = await escolherOndeSalvar(janela, {
    title: 'Exportar vendas',
    defaultPath: nomeSugerido,
    filters: [{ name: 'Planilha CSV', extensions: ['csv'] }]
  })
  if (!destino) return { ok: false, mensagem: 'Exportação cancelada' }
  writeFileSync(destino, paraCsv(pedidos), 'utf8')
  return { ok: true, mensagem: `${pedidos.length.toLocaleString('pt-BR')} vendas exportadas` }
}

// ------------------------------- importar -----------------------------------
/** Divide uma linha de CSV respeitando aspas. */
function dividir(linha: string, sep: string): string[] {
  const campos: string[] = []
  let atual = ''
  let aspas = false
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i]
    if (aspas) {
      if (c === '"' && linha[i + 1] === '"') {
        atual += '"'
        i++
      } else if (c === '"') aspas = false
      else atual += c
    } else if (c === '"') aspas = true
    else if (c === sep) {
      campos.push(atual)
      atual = ''
    } else atual += c
  }
  campos.push(atual)
  return campos.map((s) => s.trim())
}

const limpar = (s: string | undefined, max: number) =>
  (s ?? '').replace(/^'(?=[=+\-@])/, '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max)

const numero = (s: string | undefined) => {
  if (!s) return NaN
  // aceita "1.234,56", "1234,56" e "1234.56"
  const t = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  return Number(t.replace(/[^\d.\-]/g, ''))
}

function data(dataTxt: string, horaTxt: string): number | null {
  let a: number, m: number, d: number
  let r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataTxt)
  if (r) [a, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])]
  else if ((r = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dataTxt))) [d, m, a] = [Number(r[1]), Number(r[2]), Number(r[3])]
  else return null
  const h = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(horaTxt) ?? ['', '12', '00', '00']
  const t = new Date(a, m - 1, d, Number(h[1]), Number(h[2]), Number(h[3] ?? 0)).getTime()
  // datas absurdas (antes de 2000 ou no futuro) não entram
  return Number.isFinite(t) && t > Date.UTC(2000, 0, 1) && t < Date.now() + 86_400_000 ? t : null
}

export interface ResultadoImportacao extends ResultadoTeste {
  pedidos: Pedido[]
}

/** Abre a janela de escolher arquivo e transforma o CSV em pedidos válidos. */
export async function importarCsv(
  janela: BrowserWindow,
  jaExiste: (id: string) => boolean
): Promise<ResultadoImportacao> {
  const arquivo = await escolherArquivo(janela)
  if (!arquivo) return { ok: false, mensagem: 'Importação cancelada', pedidos: [] }
  if (statSync(arquivo).size > LIMITE_ARQUIVO) {
    return { ok: false, mensagem: 'Arquivo grande demais (máximo 20 MB)', pedidos: [] }
  }
  const linhas = readFileSync(arquivo, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  if (linhas.length < 2) return { ok: false, mensagem: 'A planilha está vazia', pedidos: [] }
  if (linhas.length > LIMITE_LINHAS + 1) {
    return { ok: false, mensagem: `Linhas demais (máximo ${LIMITE_LINHAS.toLocaleString('pt-BR')})`, pedidos: [] }
  }

  const sep = linhas[0].split(';').length >= linhas[0].split(',').length ? ';' : ','
  const cab = dividir(linhas[0], sep).map((c) => c.toLowerCase())
  const col = (nome: string) => cab.indexOf(nome)
  if (col('valor') < 0 || col('data') < 0) {
    return { ok: false, mensagem: 'A planilha precisa ter pelo menos as colunas "valor" e "data"', pedidos: [] }
  }

  const pedidos: Pedido[] = []
  const vistos = new Set<string>()
  let invalidas = 0
  let repetidas = 0
  for (const linha of linhas.slice(1)) {
    const c = dividir(linha, sep)
    const pega = (nome: string) => (col(nome) >= 0 ? c[col(nome)] : undefined)
    const valor = numero(pega('valor'))
    const quando = data(limpar(pega('data'), 10), limpar(pega('hora'), 8))
    if (!Number.isFinite(valor) || valor <= 0 || valor > 10_000_000 || quando === null) {
      invalidas++
      continue
    }
    const idOriginal = limpar(pega('id'), 100)
    const id = idOriginal || randomUUID()
    if (jaExiste(id) || vistos.has(id)) {
      repetidas++
      continue
    }
    vistos.add(id)
    const lat = numero(pega('lat'))
    const lon = numero(pega('lon'))
    const local = localizar({
      pais: limpar(pega('pais'), 2) || null,
      cidade: limpar(pega('cidade'), 60) || null,
      lat: Number.isFinite(lat) && Math.abs(lat) <= 90 ? lat : null,
      lon: Number.isFinite(lon) && Math.abs(lon) <= 180 ? lon : null
    })
    pedidos.push({
      id,
      numero: limpar(pega('numero'), 30) || `#${pedidos.length + 1}`,
      valor: Math.round(valor * 100) / 100,
      produto: limpar(pega('produto'), 80) || 'Venda',
      criadoEm: quando,
      ...local,
      paisNome: limpar(pega('pais_nome'), 40) || local.paisNome
    })
  }

  const n = pedidos.length
  const partes = [n === 1 ? '1 venda importada' : `${n.toLocaleString('pt-BR')} vendas importadas`]
  if (repetidas) partes.push(repetidas === 1 ? '1 já existia' : `${repetidas} já existiam`)
  if (invalidas) partes.push(invalidas === 1 ? '1 linha ignorada por dados inválidos' : `${invalidas} linhas ignoradas por dados inválidos`)
  return { ok: pedidos.length > 0, mensagem: partes.join(', '), pedidos }
}

// -------------------------------- notinha -----------------------------------
const escapar = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** HTML da notinha (estilo cupom de mercado), usado para gerar o PDF. */
export function htmlDaNota(p: Pedido, loja: string, fonte: string): string {
  const d = new Date(p.criadoEm)
  const linha = (a: string, b: string) => `<div class="l"><span>${escapar(a)}</span><span>${escapar(b)}</span></div>`
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
  @page { size: 80mm 112mm; margin: 0 }
  body { margin: 0; padding: 7mm 6mm; font: 11px/1.45 'Consolas', 'Courier New', monospace; color: #111; }
  h1 { font-size: 15px; text-align: center; margin: 0 0 2px; letter-spacing: .08em; }
  .c { text-align: center; color: #444; }
  .sep { border-top: 1px dashed #777; margin: 8px 0; }
  .l { display: flex; justify-content: space-between; gap: 8px; }
  .l span:last-child { text-align: right; }
  .total { font-size: 15px; font-weight: bold; }
  .prod { margin: 4px 0; }
</style></head><body>
  <h1>${escapar(loja || 'IGNIS')}</h1>
  <div class="c">comprovante de venda</div>
  <div class="sep"></div>
  ${linha('Pedido', p.numero)}
  ${linha('Data', d.toLocaleDateString('pt-BR'))}
  ${linha('Hora', d.toLocaleTimeString('pt-BR'))}
  <div class="sep"></div>
  <div class="prod">${escapar(p.produto)}</div>
  ${linha('Local', [p.cidade, p.paisNome].filter(Boolean).join(', '))}
  <div class="sep"></div>
  <div class="l total"><span>TOTAL</span><span>${escapar(brl(p.valor))}</span></div>
  <div class="sep"></div>
  ${linha('Origem', fonte)}
  <div class="c" style="margin-top:10px">${escapar(p.id)}</div>
</body></html>`
}

export async function salvarNotaPdf(
  janela: BrowserWindow,
  p: Pedido,
  loja: string,
  fonte: string
): Promise<ResultadoTeste> {
  const destino = await escolherOndeSalvar(janela, {
    title: 'Salvar nota em PDF',
    defaultPath: `nota-${p.numero.replace(/[^\w-]/g, '')}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  })
  if (!destino) return { ok: false, mensagem: 'Cancelado' }
  // janela invisível, isolada e sem acesso a nada: só desenha a nota
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(htmlDaNota(p, loja, fonte)))
    const pdf = await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true })
    writeFileSync(destino, pdf)
    return { ok: true, mensagem: 'Nota salva em PDF' }
  } finally {
    w.destroy()
  }
}
