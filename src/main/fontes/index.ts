import type { Configuracao } from '../../shared/config'
import type { Configuracoes } from '../config'
import { Simulador } from './simulador'
import { FonteStripe } from './stripe'
import type { FonteDeVendas } from './tipos'
import { FonteWebhook } from './webhook'

/** Cria a fonte de vendas escolhida nas configurações. */
export function criarFonte(c: Configuracao, cfg: Configuracoes): FonteDeVendas {
  switch (c.fonte) {
    case 'webhook':
      return new FonteWebhook(c.webhook.porta, c.webhook.token)
    case 'stripe':
      return new FonteStripe(cfg.lerSegredo('stripe'), c.stripe.intervaloSeg)
    default: {
      const pico = Math.min(60, Math.max(1, c.simulador.vendasPorMinuto))
      return new Simulador({ vendasPorMinutoPico: pico })
    }
  }
}
