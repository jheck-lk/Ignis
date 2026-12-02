const brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const brl2 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const inteiro = new Intl.NumberFormat('pt-BR')

export const reais = (v: number) => brl0.format(v)
export const reaisCentavos = (v: number) => brl2.format(v)
export const numero = (v: number) => inteiro.format(Math.round(v))

export function tempoRelativo(ms: number, agora = Date.now()): string {
  const s = Math.max(0, Math.round((agora - ms) / 1000))
  if (s < 10) return 'agora'
  if (s < 60) return `há ${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `há ${m} min`
  const h = Math.floor(m / 60)
  return `há ${h} h`
}

export function relogio(d = new Date()): string {
  return d.toLocaleTimeString('pt-BR', { hour12: false })
}

/** Valor "compacto" para marcos: 10000 -> "R$ 10 mil" */
export function reaisCompacto(v: number): string {
  if (v >= 1_000_000) return `R$ ${(v / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
  if (v >= 1000) return `R$ ${Math.round(v / 1000)} mil`
  return reais(v)
}
