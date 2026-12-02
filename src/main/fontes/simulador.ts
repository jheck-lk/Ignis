import { randomUUID } from 'node:crypto'
import type { Pedido } from '../../shared/tipos'
import { CIDADES, type Cidade } from './cidades'
import type { ContextoFonte, FonteDeVendas } from './tipos'

/*
  Modelo do simulador (tudo sai de UM número: vendas por minuto no pico)

  - Ritmo ao longo do dia = pico × curva(hora) × humor do dia.
    A curva tem madrugada fraca, pico no almoço e pico maior à noite.
    O mesmo ritmo gera o histórico (o que "já vendeu" hoje/ontem) e as vendas
    ao vivo, então "últimos 5 min", o total do dia e o gráfico batem entre si.
  - Humor do dia: cada dia vende um pouco mais ou menos (±15%), por isso o
    "% vs ontem" varia de forma crível.
  - Produtos baratos saem muito mais que os caros (ticket médio ~R$ 230).
  - Visitantes no site = pessoas chegando por minuto × minutos no site.
    Chegam ≈ vendas/min ÷ conversão (2,5%) e ficam ~6 min.
*/

const PRODUTOS: { nome: string; preco: number; peso: number }[] = [
  { nome: 'Camiseta Cometa', preco: 89.9, peso: 24 },
  { nome: 'Boné Ignis', preco: 79.9, peso: 18 },
  { nome: 'Garrafa Eclipse', preco: 119.9, peso: 16 },
  { nome: 'Mochila Órbita', preco: 229.9, peso: 10 },
  { nome: 'Moletom Gravidade', preco: 279.9, peso: 10 },
  { nome: 'Tênis Aurora', preco: 349.9, peso: 9 },
  { nome: 'Jaqueta Nebulosa', preco: 459.9, peso: 6 },
  { nome: 'Kit Constelação', preco: 599.9, peso: 3 }
]
const CONVERSAO = 0.025
const MINUTOS_NO_SITE = 6

function sortear<T extends { peso: number }>(itens: T[]): T {
  let r = Math.random() * itens.reduce((s, i) => s + i.peso, 0)
  for (const i of itens) {
    r -= i.peso
    if (r <= 0) return i
  }
  return itens[0]
}

/** Intensidade relativa de vendas por hora do dia (0..1). */
function curvaDoDia(hora: number): number {
  const pico = (centro: number, largura: number) => Math.exp(-((hora - centro) ** 2) / (2 * largura ** 2))
  return Math.min(1, 0.08 + 0.55 * pico(12.5, 2) + 0.92 * pico(20.5, 2.3))
}

function horaDecimal(ms: number): number {
  const d = new Date(ms)
  return d.getHours() + d.getMinutes() / 60
}

/** "Humor" de um dia (0,85 a 1,15), sempre o mesmo para a mesma data. */
function humorDoDia(ms: number): number {
  const d = new Date(ms)
  let h = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate()
  h = Math.sin(h * 12.9898) * 43758.5453
  return 0.85 + (h - Math.floor(h)) * 0.3
}

export interface OpcoesSimulador {
  /** vendas por minuto no horário de pico (20h30) */
  vendasPorMinutoPico: number
}

export class Simulador implements FonteDeVendas {
  readonly id = 'simulador'
  readonly nome = 'Simulador'

  private proximoNumero = 10000
  private timer: NodeJS.Timeout | null = null
  private timerVisitantes: NodeJS.Timeout | null = null
  private visitantes = 0
  private ctx: ContextoFonte | null = null

  constructor(private opcoes: OpcoesSimulador = { vendasPorMinutoPico: 15 }) {}

  /** Vendas por minuto esperadas num instante. */
  private ritmo(ms: number): number {
    return this.opcoes.vendasPorMinutoPico * curvaDoDia(horaDecimal(ms)) * humorDoDia(ms)
  }

  /** Gera pedidos de um intervalo passado (para o painel não começar zerado). */
  gerarHistorico(de: number, ate: number): Pedido[] {
    // Processo de Poisson com ritmo variável (método do "afinamento")
    const maximo = this.opcoes.vendasPorMinutoPico * 1.15
    const pedidos: Pedido[] = []
    let t = de
    for (;;) {
      t += (-Math.log(1 - Math.random()) / maximo) * 60_000
      if (t >= ate) break
      if (Math.random() < this.ritmo(t) / maximo) pedidos.push(this.criarPedido(t))
    }
    return pedidos
  }

  criarPedido(quando = Date.now(), cidade?: Cidade): Pedido {
    const c = cidade ?? sortear(CIDADES)
    // 82% levam 1 item, 14% levam 2, 4% levam 3 (itens podem ser diferentes)
    const r = Math.random()
    const qtd = r < 0.82 ? 1 : r < 0.96 ? 2 : 3
    const itens = Array.from({ length: qtd }, () => sortear(PRODUTOS))
    const valor = itens.reduce((s, p) => s + p.preco, 0)
    const produto =
      qtd === 1 ? itens[0].nome : `${itens[0].nome} e mais ${qtd - 1} ${qtd - 1 === 1 ? 'item' : 'itens'}`
    // Espalha um pouco em volta da cidade (~até 50 km)
    return {
      id: randomUUID(),
      numero: `IGN-${this.proximoNumero++}`,
      valor: Math.round(valor * 100) / 100,
      pais: c.pais,
      paisNome: c.paisNome,
      cidade: c.cidade,
      lat: c.lat + (Math.random() - 0.5) * 0.8,
      lon: c.lon + (Math.random() - 0.5) * 0.8,
      produto,
      criadoEm: quando
    }
  }

  ajustarProximoNumero(existentes: Pedido[]): void {
    for (const p of existentes) {
      const n = Number(p.numero.replace(/\D/g, ''))
      if (n >= this.proximoNumero) this.proximoNumero = n + 1
    }
  }

  iniciar(ctx: ContextoFonte): void {
    this.ctx = ctx
    this.ajustarProximoNumero([...ctx.pedidosOntem, ...ctx.pedidosHoje])
    ctx.emitirStatus({ nivel: 'ok', mensagem: '' })
    this.agendarProximo()

    const atualizarVisitantes = () => {
      const alvo = (this.ritmo(Date.now()) / CONVERSAO) * MINUTOS_NO_SITE
      if (!this.visitantes) this.visitantes = alvo
      // anda devagar até o alvo, com um pouco de ruído
      // muda devagar e com pouco ruído: o dono achou que "subia demais" sem meteoros
      this.visitantes += (alvo - this.visitantes) * 0.03 + (Math.random() - 0.5) * alvo * 0.008
      ctx.emitirVisitantes(Math.max(3, Math.round(this.visitantes)))
    }
    atualizarVisitantes()
    this.timerVisitantes = setInterval(atualizarVisitantes, 5000)
  }

  private agendarProximo(): void {
    const porMinuto = Math.max(0.05, this.ritmo(Date.now()))
    const espera = (-Math.log(1 - Math.random()) / porMinuto) * 60_000
    this.timer = setTimeout(() => {
      const p = this.criarPedido()
      this.ctx?.emitirPedido(p)
      // Raramente (3%): post de influenciador — mais 1 a 3 vendas da mesma cidade em seguida
      if (Math.random() < 0.03) {
        const cidade = CIDADES.find((c) => c.cidade === p.cidade)
        const extras = 1 + Math.floor(Math.random() * 3)
        for (let i = 1; i <= extras; i++) {
          setTimeout(() => this.ctx?.emitirPedido(this.criarPedido(Date.now(), cidade)), i * (600 + Math.random() * 900))
        }
      }
      this.agendarProximo()
    }, Math.min(espera, 10 * 60_000))
  }

  parar(): void {
    if (this.timer) clearTimeout(this.timer)
    if (this.timerVisitantes) clearInterval(this.timerVisitantes)
    this.timer = this.timerVisitantes = null
    this.ctx = null
  }
}
