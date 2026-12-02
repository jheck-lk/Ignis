import { useEffect, useRef, useState } from 'react'

/** Número que "rola" suavemente até o valor novo. */
export function NumeroAnimado({
  valor,
  formatar,
  duracaoMs = 900
}: {
  valor: number
  formatar: (v: number) => string
  duracaoMs?: number
}) {
  const [mostrado, setMostrado] = useState(valor)
  const atual = useRef(valor)

  useEffect(() => {
    const de = atual.current
    const ate = valor
    if (de === ate) return
    const inicio = performance.now()
    let raf = 0
    const passo = (t: number) => {
      const p = Math.min(1, (t - inicio) / duracaoMs)
      const e = 1 - (1 - p) ** 3
      atual.current = de + (ate - de) * e
      setMostrado(atual.current)
      if (p < 1) raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
  }, [valor, duracaoMs])

  return <>{formatar(mostrado)}</>
}
