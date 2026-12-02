// Tipos compartilhados entre o processo principal (Electron) e a tela (React).

export interface Pedido {
  id: string
  /** Número exibido no feed, ex.: IGN-10234 */
  numero: string
  /** Valor em reais */
  valor: number
  /** Código ISO de 2 letras, ex.: BR */
  pais: string
  paisNome: string
  cidade: string
  lat: number
  lon: number
  produto: string
  /** Epoch em ms */
  criadoEm: number
}

import type { Configuracao, ConfigParaTela, ResultadoTeste } from './config'

export interface StatusFonte {
  /** 'ok' = conectado/recebendo, 'aviso' = esperando algo, 'erro' = falhou */
  nivel: 'ok' | 'aviso' | 'erro'
  mensagem: string
}

export interface EstadoInicial {
  fonte: string
  pedidosHoje: Pedido[]
  /**
   * Faturamento de ontem acumulado em baldes de 15 minutos (96 posições).
   * Serve para a linha de comparação do gráfico.
   */
  ontemAcumulado: number[]
  /** null quando a fonte não sabe quantas pessoas estão no site */
  visitantes: number | null
  config: ConfigParaTela
  status: StatusFonte
}

export interface ApiIgnis {
  estadoInicial(): Promise<EstadoInicial>
  aoReceberPedido(cb: (p: Pedido) => void): () => void
  aoMudarVisitantes(cb: (n: number) => void): () => void
  aoMudarStatus(cb: (s: StatusFonte) => void): () => void
  alternarTelaCheia(): void
  /** Salva e aplica (o painel recarrega) */
  salvarConfig(c: Configuracao): Promise<void>
  /** Guarda a chave do Stripe criptografada; null apaga */
  salvarChaveStripe(chave: string | null): Promise<ResultadoTeste>
  /** Testa uma chave (a digitada, ou a salva se vier vazia) */
  testarStripe(chave?: string): Promise<ResultadoTeste>
  /** Manda um pedido de mentira para o próprio webhook, com a config salva (testa de ponta a ponta) */
  enviarPedidoTesteWebhook(): Promise<ResultadoTeste>

  // Histórico
  /** Dias com vendas (mais recente primeiro), com quantidade e total */
  historicoDias(): Promise<ResumoDia[]>
  /** Vendas de um dia "AAAA-MM-DD" (mais recente primeiro) */
  historicoDia(dia: string): Promise<Pedido[]>
  /** Exporta um dia (ou tudo, com null) para CSV — abre a janela de salvar */
  exportarCsv(dia: string | null): Promise<ResultadoTeste>
  /** Importa vendas de um CSV — abre a janela de escolher arquivo */
  importarCsv(): Promise<ResultadoTeste>
  /** Salva a notinha de uma venda em PDF */
  salvarNotaPdf(dia: string, id: string): Promise<ResultadoTeste>
}

export interface ResumoDia {
  dia: string
  quantidade: number
  total: number
}

export const BALDES_POR_DIA = 96
export const MINUTOS_POR_BALDE = 15
