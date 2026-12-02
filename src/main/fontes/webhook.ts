import { createServer, type Server } from 'node:http'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import type { Pedido } from '../../shared/tipos'
import { localizar } from '../localizar'
import type { ContextoFonte, FonteDeVendas } from './tipos'

/**
 * Recebe vendas por HTTP: a loja (ou qualquer sistema) faz um POST em
 *   http://localhost:<porta>/pedido
 * com o token no cabeçalho `Authorization: Bearer <token>` (ou `X-Ignis-Token`,
 * ou `?token=`) e um JSON como:
 *   { "valor": 199.9, "pais": "BR", "cidade": "Recife", "produto": "Curso X", "id": "abc" }
 * Também aceita nomes em inglês: amount/value, country, city, product, order_id.
 *
 * Só escuta no próprio computador (127.0.0.1). Para uma loja na internet
 * chegar aqui é preciso um túnel (ex.: Cloudflare Tunnel) — ver README.
 */
export class FonteWebhook implements FonteDeVendas {
  readonly id = 'webhook'
  readonly nome = 'Webhook'
  private servidor: Server | null = null
  private contador = 0
  private recentes: number[] = []

  constructor(
    private porta: number,
    private token: string
  ) {}

  iniciar(ctx: ContextoFonte): void {
    this.contador = ctx.pedidosHoje.length
    this.servidor = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const responder = (status: number, corpo: object) => {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(corpo))
      }

      if (req.method === 'GET' && url.pathname === '/saude') return responder(200, { ok: true })
      if (req.method !== 'POST' || url.pathname !== '/pedido') {
        return responder(404, { erro: 'use POST /pedido' })
      }
      const recebido =
        req.headers.authorization?.replace(/^Bearer\s+/i, '') ??
        (req.headers['x-ignis-token'] as string | undefined) ??
        url.searchParams.get('token') ??
        ''
      if (!tokenConfere(recebido, this.token)) return responder(401, { erro: 'token inválido' })

      // Limite: no máximo 30 vendas a cada 10 s (protege contra enxurrada,
      // mesmo que alguém descubra o token)
      const agora = Date.now()
      this.recentes = this.recentes.filter((t) => agora - t < 10_000)
      if (this.recentes.length >= 30) return responder(429, { erro: 'muitas vendas seguidas, tente de novo em instantes' })
      this.recentes.push(agora)

      let corpo = ''
      req.setEncoding('utf8')
      req.on('error', () => res.destroy())
      req.on('data', (c: string) => {
        corpo += c
        if (corpo.length > 20_000) req.destroy() // um pedido real tem bem menos que 20 KB
      })
      req.on('end', () => {
        let dados: Record<string, unknown>
        try {
          dados = JSON.parse(corpo || '{}')
        } catch {
          return responder(400, { erro: 'JSON inválido' })
        }
        if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
          return responder(400, { erro: 'mande um objeto JSON' })
        }
        const pedido = this.paraPedido(dados)
        if (!pedido) return responder(400, { erro: 'faltou o valor (campo "valor" ou "amount")' })
        if (ctx.jaExiste(pedido.id)) return responder(200, { ok: true, repetido: true })
        this.contador++
        ctx.emitirPedido(pedido)
        ctx.emitirStatus({ nivel: 'ok', mensagem: `Última venda recebida às ${new Date().toLocaleTimeString('pt-BR')}` })
        responder(201, { ok: true, numero: pedido.numero })
      })
    })

    // conexões lentas/penduradas não ficam abertas para sempre
    this.servidor.requestTimeout = 10_000
    this.servidor.headersTimeout = 5_000

    this.servidor.on('error', (e: NodeJS.ErrnoException) => {
      ctx.emitirStatus({
        nivel: 'erro',
        mensagem:
          e.code === 'EADDRINUSE'
            ? `A porta ${this.porta} já está em uso — escolha outra nas configurações`
            : `Erro no webhook: ${e.message}`
      })
    })
    this.servidor.listen(this.porta, '127.0.0.1', () => {
      ctx.emitirStatus({ nivel: 'aviso', mensagem: `Esperando vendas em http://localhost:${this.porta}/pedido` })
    })
  }

  private paraPedido(d: Record<string, unknown>): Pedido | null {
    const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN)
    // textos: tira caracteres de controle e corta no tamanho (nada de texto gigante na tela)
    const txt = (...vs: unknown[]) => {
      const v = vs.find((x) => typeof x === 'string' && x.trim()) as string | undefined
      return v?.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80)
    }
    const valor = num(d.valor ?? d.amount ?? d.value ?? d.total)
    // recusa valores sem sentido (negativo, zero ou acima de R$ 10 milhões)
    if (!Number.isFinite(valor) || valor <= 0 || valor > 10_000_000) return null
    const local = localizar({
      pais: txt(d.pais, d.country, d.country_code),
      cidade: txt(d.cidade, d.city),
      lat: typeof d.lat === 'number' && Math.abs(d.lat) <= 90 ? d.lat : null,
      lon: typeof d.lon === 'number' && Math.abs(d.lon) <= 180 ? d.lon : null
    })
    const idExterno = txt(d.id, d.order_id, d.pedido)
    return {
      id: idExterno ? `webhook-${idExterno}` : randomUUID(),
      // o contador só avança quando a venda é aceita (repetidas não pulam número)
      numero: txt(d.numero, d.order_number) ?? `#${this.contador + 1}`,
      valor: Math.round(valor * 100) / 100,
      produto: txt(d.produto, d.product, d.descricao, d.description) ?? 'Venda',
      criadoEm: Date.now(),
      ...local
    }
  }

  parar(): void {
    this.servidor?.close()
    this.servidor = null
  }
}

function tokenConfere(a: string, b: string): boolean {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}
