import type { Pedido } from '../../shared/tipos'
import type { ResultadoTeste } from '../../shared/config'
import { localizar } from '../localizar'
import type { ContextoFonte, FonteDeVendas } from './tipos'

/**
 * Lê vendas (cobranças pagas) direto da conta Stripe, consultando a API de
 * tempos em tempos. Não precisa de túnel nem de servidor: só a chave.
 *
 * Recomendado: criar uma "chave restrita" no painel do Stripe com permissão
 * apenas de LEITURA em "Charges" (rk_live_... ou rk_test_...).
 */

const API = 'https://api.stripe.com/v1'

interface CobrancaStripe {
  id: string
  amount: number
  currency: string
  created: number
  paid: boolean
  refunded: boolean
  status: string
  description: string | null
  receipt_number: string | null
  billing_details?: { address?: { country?: string | null; city?: string | null } | null } | null
  payment_method_details?: { card?: { country?: string | null } | null } | null
}

interface ListaStripe {
  data: CobrancaStripe[]
  has_more: boolean
}

async function chamar(chave: string, caminho: string): Promise<Response> {
  return fetch(`${API}${caminho}`, {
    headers: { Authorization: `Bearer ${chave}` },
    signal: AbortSignal.timeout(20_000)
  })
}

function explicarErro(status: number): string {
  if (status === 401) return 'O Stripe recusou a chave (está errada ou foi apagada)'
  if (status === 403) return 'A chave não tem permissão de leitura em "Charges"'
  if (status === 429) return 'Muitas consultas ao Stripe — aumente o intervalo'
  return `O Stripe respondeu com erro ${status}`
}

export async function testarChaveStripe(chave: string): Promise<ResultadoTeste> {
  if (!/^(sk|rk)_(live|test)_/.test(chave)) {
    return { ok: false, mensagem: 'A chave deve começar com rk_live_, rk_test_, sk_live_ ou sk_test_' }
  }
  try {
    const r = await chamar(chave, '/charges?limit=1')
    if (!r.ok) return { ok: false, mensagem: explicarErro(r.status) }
    const modo = chave.includes('_test_') ? ' (modo de teste)' : ''
    return { ok: true, mensagem: `Conectado ao Stripe${modo}` }
  } catch (e) {
    return { ok: false, mensagem: `Sem conexão com o Stripe: ${(e as Error).message}` }
  }
}

export class FonteStripe implements FonteDeVendas {
  readonly id = 'stripe'
  readonly nome = 'Stripe'
  private timer: NodeJS.Timeout | null = null
  private vistos = new Set<string>()
  private ultimoCriado = 0
  private parado = false

  constructor(
    private chave: string | null,
    private intervaloSeg: number
  ) {}

  private paraPedido(c: CobrancaStripe): Pedido {
    const local = localizar({
      pais: c.billing_details?.address?.country ?? c.payment_method_details?.card?.country ?? null,
      cidade: c.billing_details?.address?.city ?? null
    })
    const moeda = c.currency.toUpperCase()
    return {
      id: `stripe-${c.id}`,
      numero: c.receipt_number ? `#${c.receipt_number}` : c.id.slice(-8).toUpperCase(),
      // Stripe manda em centavos. Valores em outra moeda aparecem sem conversão.
      valor: c.amount / 100,
      produto: (c.description || 'Pagamento') + (moeda !== 'BRL' ? ` (${moeda})` : ''),
      criadoEm: c.created * 1000,
      ...local
    }
  }

  /** Busca cobranças pagas criadas a partir de `desde` (segundos), com paginação. */
  private async buscar(desde: number): Promise<CobrancaStripe[]> {
    const todas: CobrancaStripe[] = []
    let depois: string | null = null
    for (let pagina = 0; pagina < 20; pagina++) {
      const q = `/charges?limit=100&created[gte]=${desde}` + (depois ? `&starting_after=${depois}` : '')
      const r = await chamar(this.chave!, q)
      if (!r.ok) throw new Error(explicarErro(r.status))
      const lista = (await r.json()) as ListaStripe
      todas.push(...lista.data)
      if (!lista.has_more || !lista.data.length) break
      depois = lista.data[lista.data.length - 1].id
    }
    return todas.filter((c) => c.status === 'succeeded' && c.paid && !c.refunded)
  }

  async iniciar(ctx: ContextoFonte): Promise<void> {
    if (!this.chave) {
      ctx.emitirStatus({ nivel: 'erro', mensagem: 'Falta a chave do Stripe — abra as configurações (tecla C)' })
      return
    }
    ctx.emitirStatus({ nivel: 'aviso', mensagem: 'Conectando ao Stripe…' })

    // 1) Histórico: o que já foi vendido ontem e hoje (só salva, sem meteoros)
    const meiaNoiteOntem = new Date()
    meiaNoiteOntem.setHours(0, 0, 0, 0)
    meiaNoiteOntem.setDate(meiaNoiteOntem.getDate() - 1)
    try {
      const antigas = await this.buscar(Math.floor(meiaNoiteOntem.getTime() / 1000))
      const novas = antigas.map((c) => this.paraPedido(c)).filter((p) => !ctx.jaExiste(p.id))
      ctx.registrarHistorico(novas)
      for (const c of antigas) {
        this.vistos.add(c.id)
        this.ultimoCriado = Math.max(this.ultimoCriado, c.created)
      }
      ctx.emitirStatus({ nivel: 'ok', mensagem: 'Conectado ao Stripe' })
    } catch (e) {
      ctx.emitirStatus({ nivel: 'erro', mensagem: (e as Error).message })
    }
    if (!this.ultimoCriado) this.ultimoCriado = Math.floor(Date.now() / 1000)

    // 2) Ao vivo: consulta de tempos em tempos
    const consultar = async () => {
      if (this.parado) return
      try {
        // volta 2 minutos por segurança (cobranças podem confirmar com atraso)
        const recentes = await this.buscar(this.ultimoCriado - 120)
        for (const c of recentes.sort((a, b) => a.created - b.created)) {
          if (this.vistos.has(c.id)) continue
          this.vistos.add(c.id)
          this.ultimoCriado = Math.max(this.ultimoCriado, c.created)
          const p = this.paraPedido(c)
          if (!ctx.jaExiste(p.id)) ctx.emitirPedido({ ...p, criadoEm: Date.now() })
        }
        ctx.emitirStatus({ nivel: 'ok', mensagem: `Conectado, última consulta às ${new Date().toLocaleTimeString('pt-BR')}` })
      } catch (e) {
        ctx.emitirStatus({ nivel: 'erro', mensagem: (e as Error).message })
      }
      if (!this.parado) this.timer = setTimeout(consultar, this.intervaloSeg * 1000)
    }
    this.timer = setTimeout(consultar, this.intervaloSeg * 1000)
  }

  parar(): void {
    this.parado = true
    if (this.timer) clearTimeout(this.timer)
  }
}
