import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Pedido, StatusFonte } from '../../shared/tipos'
import type { ConfigParaTela } from '../../shared/config'
import { Globo } from './globo/Globo'
import { NumeroAnimado } from './componentes/NumeroAnimado'
import { Grafico } from './componentes/Grafico'
import { Feed } from './componentes/Feed'
import { TopPaises } from './componentes/TopPaises'
import { Configuracoes } from './componentes/Configuracoes'
import { Historico } from './componentes/Historico'
import { numero, reais, reaisCentavos, reaisCompacto, relogio } from './formatar'
import { alternarMudo, estaMudo, somImpacto, somVoo } from './som'

export function App() {
  const palco = useRef<HTMLDivElement>(null)
  const globo = useRef<Globo | null>(null)
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [ontem, setOntem] = useState<number[]>([])
  const [fonte, setFonte] = useState('')
  const [visitantes, setVisitantes] = useState<number | null>(null)
  const [status, setStatus] = useState<StatusFonte | null>(null)
  const [config, setConfig] = useState<ConfigParaTela | null>(null)
  const [abrirConfig, setAbrirConfig] = useState(false)
  const [abrirHistorico, setAbrirHistorico] = useState(false)
  const [hora, setHora] = useState(relogio())
  const [mudo, setMudo] = useState(estaMudo())
  const [marco, setMarco] = useState<string | null>(null)
  const ultimoMarco = useRef<number | null>(null)

  const qualidade = config?.config.qualidade
  const passoMarco = config?.config.passoMarco ?? 10_000

  // Globo 3D (criado depois de saber a qualidade escolhida)
  useEffect(() => {
    if (!palco.current || !qualidade) return
    const g = new Globo(palco.current, qualidade)
    globo.current = g
    return () => {
      globo.current = null
      g.destruir()
    }
  }, [qualidade])

  const adicionar = useCallback((p: Pedido) => {
    setPedidos((atual) =>
      atual.some((x) => x.id === p.id) ? atual : [...atual, { ...p, criadoEm: Date.now() }]
    )
  }, [])

  // Quando chega uma venda: lança o meteoro e só conta quando ele cai
  const receberPedido = useCallback(
    (p: Pedido) => {
      const g = globo.current
      if (!g) return adicionar(p)
      const forca = p.valor >= 900 ? 1.6 : p.valor >= 450 ? 1.25 : 1
      somVoo(1.15, forca)
      g.lancarMeteoro(p.lat, p.lon, forca, () => {
        somImpacto(forca)
        adicionar(p)
      })
    },
    [adicionar]
  )

  useEffect(() => {
    let vivo = true
    window.ignis.estadoInicial().then((e) => {
      if (!vivo) return
      // Junta com o que já caiu enquanto carregava, sem repetir pedidos
      setPedidos((atual) => {
        const ids = new Set(e.pedidosHoje.map((p) => p.id))
        return [...e.pedidosHoje, ...atual.filter((p) => !ids.has(p.id))].sort(
          (a, b) => a.criadoEm - b.criadoEm
        )
      })
      setOntem(e.ontemAcumulado)
      setFonte(e.fonte)
      setVisitantes(e.visitantes)
      setStatus(e.status)
      setConfig(e.config)
      // Ainda não configurou nada de real? Mostra as configurações uma vez
      if (e.config.config.fonte === 'stripe' && !e.config.stripeChaveSalva) setAbrirConfig(true)
    })
    const off1 = window.ignis.aoReceberPedido(receberPedido)
    const off2 = window.ignis.aoMudarVisitantes(setVisitantes)
    const off3 = window.ignis.aoMudarStatus(setStatus)
    return () => {
      vivo = false
      off1()
      off2()
      off3()
    }
  }, [receberPedido])

  // Relógio e atalhos
  useEffect(() => {
    const t = setInterval(() => setHora(relogio()), 1000)
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA') return
      if (e.key === 'm' || e.key === 'M') setMudo(alternarMudo())
      if (e.key === 'c' || e.key === 'C') setAbrirConfig((x) => !x)
      if (e.key === 'h' || e.key === 'H') setAbrirHistorico((x) => !x)
    }
    window.addEventListener('keydown', tecla)
    return () => {
      clearInterval(t)
      window.removeEventListener('keydown', tecla)
    }
  }, [])

  // Rodapé só aparece quando mexe o mouse (some depois de 3 s): TV limpa
  const [rodapeVisivel, setRodapeVisivel] = useState(false)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const mostrar = () => {
      setRodapeVisivel(true)
      clearTimeout(timer)
      timer = setTimeout(() => setRodapeVisivel(false), 3000)
    }
    window.addEventListener('mousemove', mostrar)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('mousemove', mostrar)
    }
  }, [])
  // ...a não ser que a conexão com a loja esteja com erro
  const mostrarRodape = rodapeVisivel || status?.nivel === 'erro'

  const total = useMemo(() => pedidos.reduce((s, p) => s + p.valor, 0), [pedidos])
  const ticket = pedidos.length ? total / pedidos.length : 0
  const maiorVenda = useMemo(() => pedidos.reduce((m, p) => Math.max(m, p.valor), 0), [pedidos])
  const ultimos5min = useMemo(() => {
    const limite = Date.now() - 5 * 60_000
    let n = 0
    for (let i = pedidos.length - 1; i >= 0 && pedidos[i].criadoEm >= limite; i--) n++
    return n
  }, [pedidos])
  const feed = useMemo(() => pedidos.slice(-40).reverse(), [pedidos])

  // Marcos: a cada X reais (configurável), comemoração com chuva de meteoros
  useEffect(() => {
    if (!pedidos.length) return
    const nivel = Math.floor(total / passoMarco)
    if (ultimoMarco.current === null) {
      ultimoMarco.current = nivel
      return
    }
    if (nivel > ultimoMarco.current) {
      ultimoMarco.current = nivel
      setMarco(`${reaisCompacto(nivel * passoMarco)} hoje`)
      const amostra = pedidos.slice(-60)
      for (let i = 0; i < 7; i++) {
        const p = amostra[Math.floor(Math.random() * amostra.length)]
        // chuva de comemoração: cai na hora, sem fila e sem mexer no globo
        setTimeout(() => globo.current?.lancarMeteoro(p.lat, p.lon, 0.8, undefined, false), i * 180)
      }
      setTimeout(() => setMarco(null), 4500)
    }
  }, [total, pedidos, passoMarco])

  return (
    <div className="app">
      <div className="palco" ref={palco} />

      <header className="topo">
        {/* nome só aparece se for definido nas configurações */}
        <div className="marca">{config?.config.nomePainel}</div>
        <div className="topo-direita">
          <span className="ao-vivo">
            <i /> Ao vivo
          </span>
          <span className="hora">{hora}</span>
        </div>
      </header>

      <section className="painel-esquerdo">
        <div className="faturamento">
          <span className="rotulo">Faturamento hoje</span>
          {/* o tamanho acompanha a largura da coluna e a quantidade de dígitos */}
          <div className="valor-grande" style={{ fontSize: `${Math.min(16, 150 / reais(total).length)}cqi` }}>
            <NumeroAnimado valor={total} formatar={reais} />
          </div>
        </div>

        <div className="kpis">
          <div className="cartao kpi">
            <span className="rotulo">Pedidos</span>
            <strong>
              <NumeroAnimado valor={pedidos.length} formatar={numero} duracaoMs={500} />
            </strong>
          </div>
          <div className="cartao kpi">
            <span className="rotulo">Ticket médio</span>
            <strong>{reaisCentavos(ticket)}</strong>
          </div>
          {visitantes !== null ? (
            <div className="cartao kpi">
              <span className="rotulo">Pessoas olhando a loja</span>
              <strong>
                <NumeroAnimado valor={visitantes} formatar={numero} />
              </strong>
            </div>
          ) : (
            <div className="cartao kpi">
              <span className="rotulo">Maior venda</span>
              <strong>{reais(maiorVenda)}</strong>
            </div>
          )}
          <div className="cartao kpi">
            <span className="rotulo">Últimos 5 min</span>
            <strong>{ultimos5min} pedidos</strong>
          </div>
        </div>

        <Grafico pedidos={pedidos} ontem={ontem} />
        <TopPaises pedidos={pedidos} />
      </section>

      <Feed pedidos={feed} total={pedidos.length} />

      {marco && (
        <div className="marco" key={marco}>
          <span>Marco batido</span>
          <strong>{marco}</strong>
        </div>
      )}

      <footer className={`rodape ${mostrarRodape ? '' : 'oculto'}`}>
        <span className={`status status-${status?.nivel ?? 'aviso'}`}>
          <i />
          <b>{fonte || 'Carregando'}</b>
          {/* o simulador não precisa explicar nada; as lojas reais mostram a situação */}
          {fonte !== 'Simulador' && status?.mensagem}
        </span>
        <span className="atalhos">
          <span>
            <kbd>F11</kbd>tela cheia
          </span>
          <span>
            <kbd>M</kbd>
            {mudo ? 'som desligado' : 'som ligado'}
          </span>
          <button className="botao-config" onClick={() => setAbrirHistorico(true)}>
            <kbd>H</kbd>histórico
          </button>
          <button className="botao-config" onClick={() => setAbrirConfig(true)}>
            <kbd>C</kbd>configurações
          </button>
        </span>
      </footer>

      {abrirHistorico && (
        <Historico loja={config?.config.nomePainel ?? ''} aoFechar={() => setAbrirHistorico(false)} />
      )}

      {abrirConfig && config && (
        <Configuracoes
          inicial={config}
          fonteAtiva={config.config.fonte}
          aoFechar={() => setAbrirConfig(false)}
        />
      )}
    </div>
  )
}
