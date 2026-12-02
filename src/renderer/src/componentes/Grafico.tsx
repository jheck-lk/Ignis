import { useMemo } from 'react'
import { BALDES_POR_DIA, MINUTOS_POR_BALDE, type Pedido } from '../../../shared/tipos'

const L = 320
const A = 110

/** Faturamento acumulado de hoje (linha cheia) contra ontem (tracejada). */
export function Grafico({ pedidos, ontem }: { pedidos: Pedido[]; ontem: number[] }) {
  const { hoje, baldeAgora } = useMemo(() => {
    const b = new Array<number>(BALDES_POR_DIA).fill(0)
    for (const p of pedidos) {
      const d = new Date(p.criadoEm)
      b[Math.min(BALDES_POR_DIA - 1, Math.floor((d.getHours() * 60 + d.getMinutes()) / MINUTOS_POR_BALDE))] += p.valor
    }
    for (let i = 1; i < b.length; i++) b[i] += b[i - 1]
    const agora = new Date()
    const baldeAgora = Math.floor((agora.getHours() * 60 + agora.getMinutes()) / MINUTOS_POR_BALDE)
    return { hoje: b.slice(0, baldeAgora + 1), baldeAgora }
  }, [pedidos])

  const max = Math.max(1, ontem[ontem.length - 1] ?? 0, hoje[hoje.length - 1] ?? 0) * 1.08
  const x = (i: number) => (i / (BALDES_POR_DIA - 1)) * L
  const y = (v: number) => A - (v / max) * A
  const linha = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')

  const ontemAgora = ontem[Math.min(baldeAgora, ontem.length - 1)] ?? 0
  const hojeAgora = hoje[hoje.length - 1] ?? 0
  const variacao = ontemAgora > 0 ? ((hojeAgora - ontemAgora) / ontemAgora) * 100 : null

  const area = hoje.length > 1 ? `${linha(hoje)} L${x(hoje.length - 1)},${A} L0,${A} Z` : ''

  return (
    <div className="cartao grafico">
      <div className="cartao-topo">
        <span className="rotulo">Ritmo do dia</span>
        {variacao !== null &&
          (Math.abs(variacao) < 0.5 ? (
            <span className="variacao">igual a ontem neste horário</span>
          ) : (
            <span className={`variacao ${variacao > 0 ? 'positiva' : 'negativa'}`}>
              {variacao > 0 ? '+' : '−'}
              {Math.abs(Math.round(variacao))}% vs ontem neste horário
            </span>
          ))}
      </div>
      <svg viewBox={`0 0 ${L} ${A + 16}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id="gradHoje" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#ffb347" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#ffb347" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={0} x2={L} y1={A * f} y2={A * f} className="grade" />
        ))}
        <path d={linha(ontem)} className="linha-ontem" />
        {area && <path d={area} fill="url(#gradHoje)" />}
        <path d={linha(hoje)} className="linha-hoje" />
        <circle cx={x(hoje.length - 1)} cy={y(hojeAgora)} r={3.5} className="ponto-agora" />
        {['00h', '06h', '12h', '18h', '24h'].map((r, i) => (
          <text key={r} x={(i / 4) * L} y={A + 13} className="eixo" textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}>
            {r}
          </text>
        ))}
      </svg>
      <div className="legenda">
        <span><i className="leg-hoje" /> hoje</span>
        <span><i className="leg-ontem" /> ontem</span>
      </div>
    </div>
  )
}
