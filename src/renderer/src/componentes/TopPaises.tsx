import { useMemo } from 'react'
import type { Pedido } from '../../../shared/tipos'
import { reais } from '../formatar'

export function TopPaises({ pedidos }: { pedidos: Pedido[] }) {
  const top = useMemo(() => {
    const m = new Map<string, { nome: string; sigla: string; valor: number }>()
    for (const p of pedidos) {
      const e = m.get(p.pais) ?? { nome: p.paisNome, sigla: p.pais, valor: 0 }
      e.valor += p.valor
      m.set(p.pais, e)
    }
    return [...m.values()].sort((a, b) => b.valor - a.valor).slice(0, 5)
  }, [pedidos])

  const max = top[0]?.valor ?? 1
  return (
    <div className="cartao top-paises">
      <div className="cartao-topo">
        <span className="rotulo">Onde mais vende</span>
      </div>
      {top.map((t) => (
        <div key={t.sigla} className="pais-linha">
          <span className="pais-sigla">{t.sigla}</span>
          <div className="pais-barra-wrap">
            <div className="pais-nome">{t.nome}</div>
            <div className="pais-barra" style={{ width: `${(t.valor / max) * 100}%` }} />
          </div>
          <span className="pais-valor">{reais(t.valor)}</span>
        </div>
      ))}
    </div>
  )
}
