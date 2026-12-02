// Configurações do painel (salvas em dados/config.json).
// Segredos (chave do Stripe) NÃO ficam aqui: vão criptografados para
// dados/segredos.json e nunca voltam para a tela.

export type TipoFonte = 'simulador' | 'webhook' | 'stripe'
export type Qualidade = 'leve' | 'normal'

export interface Configuracao {
  nomePainel: string
  fonte: TipoFonte
  qualidade: Qualidade
  /** comemora com chuva de meteoros a cada X reais vendidos no dia */
  passoMarco: number
  simulador: {
    /** vendas por minuto no horário de pico (20h30); o resto do dia segue uma curva */
    vendasPorMinuto: number
  }
  webhook: {
    porta: number
    /** senha que a loja precisa mandar junto (cabeçalho ou ?token=) */
    token: string
  }
  stripe: {
    /** de quantos em quantos segundos consulta vendas novas */
    intervaloSeg: number
  }
}

export const CONFIG_PADRAO: Configuracao = {
  nomePainel: '',
  fonte: 'simulador',
  qualidade: 'leve',
  passoMarco: 10_000,
  // 15 no pico = um meteoro a cada ~8 s à tarde (6 deixava a tela parada demais)
  simulador: { vendasPorMinuto: 15 },
  webhook: { porta: 4747, token: '' },
  stripe: { intervaloSeg: 15 }
}

/** O que a tela recebe: a configuração + se já existe chave do Stripe salva. */
export interface ConfigParaTela {
  config: Configuracao
  stripeChaveSalva: boolean
  /** a criptografia do Windows está disponível? (se não, não aceita chave) */
  podeGuardarSegredo: boolean
}

export interface ResultadoTeste {
  ok: boolean
  mensagem: string
}
