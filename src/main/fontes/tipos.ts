import type { Pedido, StatusFonte } from '../../shared/tipos'

/**
 * Uma "fonte de vendas" é qualquer coisa que produz pedidos: o simulador,
 * um webhook (Hotmart, Kiwify, Shopify, sistema próprio...) ou o Stripe.
 *
 * Para criar uma nova: implemente esta interface nesta pasta e registre em
 * `fontes/index.ts`.
 */
export interface FonteDeVendas {
  /** Identificador curto, usado também como pasta em dados/vendas/ */
  readonly id: string
  /** Nome exibido no rodapé do painel */
  readonly nome: string

  iniciar(ctx: ContextoFonte): void | Promise<void>
  parar(): void
}

export interface ContextoFonte {
  /** Venda nova ao vivo: salva e cai um meteoro */
  emitirPedido(p: Pedido): void
  /** Vendas passadas (ex.: o que já foi vendido hoje antes de abrir o app): só salva */
  registrarHistorico(pedidos: Pedido[]): void
  /** Pessoas no site agora (se a fonte souber) */
  emitirVisitantes(n: number): void
  /** Situação da conexão, mostrada no rodapé */
  emitirStatus(s: StatusFonte): void
  /** Já existe um pedido com esse id salvo? (evita duplicar) */
  jaExiste(id: string): boolean
  pedidosHoje: Pedido[]
  pedidosOntem: Pedido[]
}
