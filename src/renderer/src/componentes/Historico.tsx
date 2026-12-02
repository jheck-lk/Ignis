import { useEffect, useMemo, useState } from 'react'
import type { Pedido, ResumoDia } from '../../../shared/tipos'
import type { ResultadoTeste } from '../../../shared/config'
import { reais, reaisCentavos } from '../formatar'

const MAX_LINHAS = 500

function nomeDoDia(chave: string): string {
  const [a, m, d] = chave.split('-').map(Number)
  const data = new Date(a, m - 1, d)
  const hoje = new Date()
  const ontem = new Date()
  ontem.setDate(hoje.getDate() - 1)
  if (data.toDateString() === hoje.toDateString()) return 'Hoje'
  if (data.toDateString() === ontem.toDateString()) return 'Ontem'
  return data.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })
}

const hora = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

function IconeFechar() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </svg>
  )
}

/** A "notinha" de uma venda, com cara de cupom de mercado. */
function Nota({ p, loja, aoFechar, aoSalvar }: { p: Pedido; loja: string; aoFechar: () => void; aoSalvar: () => void }) {
  const d = new Date(p.criadoEm)
  return (
    <div className="nota-fundo" onClick={aoFechar}>
      <div className="nota-area" onClick={(e) => e.stopPropagation()}>
        <div className="nota">
          <div className="nota-loja">{loja || 'IGNIS'}</div>
          <div className="nota-sub">comprovante de venda</div>
          <div className="nota-sep" />
          <div className="nota-l"><span>Pedido</span><span>{p.numero}</span></div>
          <div className="nota-l"><span>Data</span><span>{d.toLocaleDateString('pt-BR')}</span></div>
          <div className="nota-l"><span>Hora</span><span>{d.toLocaleTimeString('pt-BR')}</span></div>
          <div className="nota-sep" />
          <div className="nota-prod">{p.produto}</div>
          <div className="nota-l"><span>Local</span><span>{[p.cidade, p.paisNome].filter(Boolean).join(', ')}</span></div>
          <div className="nota-sep" />
          <div className="nota-l nota-total"><span>TOTAL</span><span>{reaisCentavos(p.valor)}</span></div>
          <div className="nota-sep" />
          <div className="nota-id">{p.id}</div>
        </div>
        <div className="linha nota-acoes">
          <button onClick={aoFechar}>Fechar</button>
          <button className="botao" onClick={aoSalvar}>Salvar nota em PDF</button>
        </div>
      </div>
    </div>
  )
}

export function Historico({ loja, aoFechar }: { loja: string; aoFechar: () => void }) {
  const [dias, setDias] = useState<ResumoDia[]>([])
  const [dia, setDia] = useState<string | null>(null)
  const [vendas, setVendas] = useState<Pedido[]>([])
  const [nota, setNota] = useState<Pedido | null>(null)
  const [aviso, setAviso] = useState<ResultadoTeste | null>(null)
  const [importou, setImportou] = useState(false)
  const [ocupado, setOcupado] = useState(false)

  const carregarDias = () =>
    window.ignis.historicoDias().then((d) => {
      setDias(d)
      setDia((atual) => atual ?? d[0]?.dia ?? null)
    })

  useEffect(() => {
    void carregarDias()
  }, [])

  useEffect(() => {
    if (dia) window.ignis.historicoDia(dia).then(setVendas)
  }, [dia])

  const resumo = useMemo(() => dias.find((d) => d.dia === dia), [dias, dia])

  const fechar = () => {
    // vendas importadas podem mudar os números de hoje: recarrega o painel
    if (importou) location.reload()
    else aoFechar()
  }

  const executar = async (f: () => Promise<ResultadoTeste>) => {
    setOcupado(true)
    try {
      const r = await f()
      if (r.mensagem !== 'Cancelado' && !r.mensagem.endsWith('cancelada')) setAviso(r)
      return r
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="config-fundo" onClick={fechar}>
      <div className="historico" onClick={(e) => e.stopPropagation()}>
        <header className="config-topo">
          <h2>Histórico de vendas</h2>
          <div className="linha">
            <button
              disabled={ocupado}
              onClick={() =>
                executar(async () => {
                  const r = await window.ignis.importarCsv()
                  if (r.ok) {
                    setImportou(true)
                    await carregarDias()
                    if (dia) setVendas(await window.ignis.historicoDia(dia))
                  }
                  return r
                })
              }
            >
              Importar planilha
            </button>
            <button disabled={ocupado || !dias.length} onClick={() => executar(() => window.ignis.exportarCsv(null))}>
              Exportar tudo
            </button>
            <button className="botao-fechar" onClick={fechar} aria-label="Fechar histórico">
              <IconeFechar />
            </button>
          </div>
        </header>

        {aviso && (
          <div className={`aviso historico-aviso ${aviso.ok ? 'aviso-ok' : 'aviso-erro'}`} onClick={() => setAviso(null)}>
            {aviso.mensagem}
          </div>
        )}

        <div className="historico-corpo">
          <nav className="historico-dias">
            {dias.length === 0 && <p className="explica">Nenhuma venda salva ainda.</p>}
            {dias.map((d) => (
              <button key={d.dia} className={`dia ${d.dia === dia ? 'ativo' : ''}`} onClick={() => setDia(d.dia)}>
                <span className="dia-nome">{nomeDoDia(d.dia)}</span>
                <span className="dia-info">
                  {d.quantidade.toLocaleString('pt-BR')} vendas, {reais(d.total)}
                </span>
              </button>
            ))}
          </nav>

          <section className="historico-vendas">
            {resumo && (
              <div className="historico-resumo">
                <div>
                  <div className="rotulo">{nomeDoDia(resumo.dia)}</div>
                  <strong>{reaisCentavos(resumo.total)}</strong>
                  <span className="explica">
                    {resumo.quantidade.toLocaleString('pt-BR')} vendas, ticket médio{' '}
                    {reaisCentavos(resumo.quantidade ? resumo.total / resumo.quantidade : 0)}
                  </span>
                </div>
                <button disabled={ocupado} onClick={() => executar(() => window.ignis.exportarCsv(resumo.dia))}>
                  Exportar este dia
                </button>
              </div>
            )}
            <div className="tabela">
              {vendas.slice(0, MAX_LINHAS).map((p) => (
                <button key={p.id} className="tabela-linha" onClick={() => setNota(p)}>
                  <span className="t-hora">{hora(p.criadoEm)}</span>
                  <span className="t-num">{p.numero}</span>
                  <span className="t-prod">{p.produto}</span>
                  <span className="t-local">{[p.cidade, p.paisNome].filter(Boolean).join(', ')}</span>
                  <span className="t-valor">{reaisCentavos(p.valor)}</span>
                </button>
              ))}
              {vendas.length > MAX_LINHAS && (
                <p className="explica tabela-mais">
                  Mostrando as {MAX_LINHAS} mais recentes de {vendas.length.toLocaleString('pt-BR')}. Exporte o dia
                  para ver todas na planilha.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>

      {nota && dia && (
        <Nota
          p={nota}
          loja={loja}
          aoFechar={() => setNota(null)}
          aoSalvar={() => executar(() => window.ignis.salvarNotaPdf(dia, nota.id))}
        />
      )}
    </div>
  )
}
