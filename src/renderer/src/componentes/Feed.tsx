import { useEffect, useState } from 'react'
import type { Pedido } from '../../../shared/tipos'
import { reaisCentavos, tempoRelativo } from '../formatar'

/** Lista de pedidos ao vivo, o mais novo em cima e destacado. */
export function Feed({ pedidos, total }: { pedidos: Pedido[]; total: number }) {
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  return (
    <aside className="feed">
      <div className="feed-topo">
        <span className="rotulo">Pedidos</span>
        <span className="contagem">{total.toLocaleString('pt-BR')} hoje</span>
      </div>
      <ol>
        {pedidos.map((p) => {
          const novo = agora - p.criadoEm < 9000
          return (
            <li key={p.id} className={novo ? 'novo' : ''}>
              <span className="pais-sigla">{p.pais}</span>
              <div className="pedido-info">
                <div className="pedido-linha1">
                  <span className="pedido-num">{p.numero}</span>
                  <span className="pedido-local">
                    {[p.cidade, p.paisNome].filter(Boolean).join(', ')}
                  </span>
                </div>
                <div className="pedido-linha2">
                  <span className="pedido-prod">{p.produto}</span>
                  <span className="pedido-tempo">{tempoRelativo(p.criadoEm, agora)}</span>
                </div>
              </div>
              <span className="pedido-valor">{reaisCentavos(p.valor)}</span>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
