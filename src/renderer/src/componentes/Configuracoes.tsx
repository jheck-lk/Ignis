import { useState } from 'react'
import type { Configuracao, ConfigParaTela, ResultadoTeste, TipoFonte } from '../../../shared/config'

const FONTES: { id: TipoFonte; titulo: string; descricao: string }[] = [
  { id: 'simulador', titulo: 'Simulador', descricao: 'Vendas de mentira para demonstrar e testar o painel.' },
  {
    id: 'webhook',
    titulo: 'Webhook',
    descricao: 'Qualquer loja ou sistema avisa o painel a cada venda (Hotmart, Kiwify, Shopify, sistema próprio…).'
  },
  { id: 'stripe', titulo: 'Stripe', descricao: 'Lê as vendas pagas direto da sua conta Stripe. Só precisa de uma chave.' }
]

function novoToken(): string {
  const b = new Uint8Array(12)
  crypto.getRandomValues(b)
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

function Aviso({ r }: { r: ResultadoTeste | null }) {
  if (!r) return null
  return <div className={`aviso ${r.ok ? 'aviso-ok' : 'aviso-erro'}`}>{r.mensagem}</div>
}

export function Configuracoes({
  inicial,
  fonteAtiva,
  aoFechar
}: {
  inicial: ConfigParaTela
  /** fonte que está rodando agora (a salva) */
  fonteAtiva: TipoFonte
  aoFechar: () => void
}) {
  const [c, setC] = useState<Configuracao>(structuredClone(inicial.config))
  const [chave, setChave] = useState('')
  const [chaveSalva, setChaveSalva] = useState(inicial.stripeChaveSalva)
  const [resultado, setResultado] = useState<ResultadoTeste | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const mudar = <K extends keyof Configuracao>(k: K, v: Configuracao[K]) => setC((x) => ({ ...x, [k]: v }))
  const executar = async (f: () => Promise<ResultadoTeste>) => {
    setOcupado(true)
    setResultado(null)
    try {
      setResultado(await f())
    } finally {
      setOcupado(false)
    }
  }

  const urlWebhook = `http://localhost:${c.webhook.porta}/pedido`
  const exemplo = JSON.stringify({ valor: 197.0, pais: 'BR', cidade: 'Recife', produto: 'Curso X', id: 'pedido-123' }, null, 2)

  return (
    <div className="config-fundo" onClick={aoFechar}>
      <div className="config" onClick={(e) => e.stopPropagation()}>
        <header className="config-topo">
          <h2>Configurações</h2>
          <button className="botao-fechar" onClick={aoFechar} aria-label="Fechar configurações">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
            </svg>
          </button>
        </header>

        <div className="config-corpo">
          <section>
            <h3>Painel</h3>
            <label className="campo">
              <span>Nome no topo</span>
              <input
                value={c.nomePainel}
                maxLength={40}
                placeholder="Vazio: não mostra nome"
                onChange={(e) => mudar('nomePainel', e.target.value)}
              />
            </label>
            <label className="campo">
              <span>Comemorar a cada (R$)</span>
              <input
                type="number"
                min={100}
                step={1000}
                value={c.passoMarco}
                onChange={(e) => mudar('passoMarco', Math.max(100, Number(e.target.value) || 0))}
              />
            </label>
            <div className="campo">
              <span>Qualidade gráfica</span>
              <div className="segmentado">
                {(['leve', 'normal'] as const).map((q) => (
                  <button key={q} className={c.qualidade === q ? 'ativo' : ''} onClick={() => mudar('qualidade', q)}>
                    {q === 'leve' ? 'Leve (notebook)' : 'Normal (PC forte)'}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section>
            <h3>De onde vêm as vendas</h3>
            <div className="fontes">
              {FONTES.map((f) => (
                <button
                  key={f.id}
                  className={`fonte-opcao ${c.fonte === f.id ? 'ativo' : ''}`}
                  onClick={() => {
                    mudar('fonte', f.id)
                    setResultado(null)
                  }}
                >
                  <strong>{f.titulo}</strong>
                  <span>{f.descricao}</span>
                </button>
              ))}
            </div>

            {c.fonte === 'simulador' && (
              <label className="campo">
                <span>
                  Vendas por minuto no horário de pico: {c.simulador.vendasPorMinuto}. De madrugada vende
                  bem menos, no almoço e à noite mais.
                </span>
                <input
                  type="range"
                  min={1}
                  max={60}
                  value={c.simulador.vendasPorMinuto}
                  onChange={(e) => mudar('simulador', { vendasPorMinuto: Number(e.target.value) })}
                />
              </label>
            )}

            {c.fonte === 'webhook' && (
              <div className="detalhe-fonte">
                <label className="campo">
                  <span>Porta</span>
                  <input
                    type="number"
                    min={1024}
                    max={65535}
                    value={c.webhook.porta}
                    onChange={(e) => mudar('webhook', { ...c.webhook, porta: Number(e.target.value) || 4747 })}
                  />
                </label>
                <div className="campo">
                  <span>Endereço</span>
                  <code className="copiavel">{urlWebhook}</code>
                </div>
                <div className="campo">
                  <span>Token (senha do webhook)</span>
                  <div className="linha">
                    <code className="copiavel">{c.webhook.token}</code>
                    <button onClick={() => navigator.clipboard.writeText(c.webhook.token)}>Copiar</button>
                    <button onClick={() => mudar('webhook', { ...c.webhook, token: novoToken() })}>Gerar outro</button>
                  </div>
                </div>
                <p className="explica">
                  A cada venda, a loja faz um <b>POST</b> nesse endereço com o cabeçalho{' '}
                  <code>Authorization: Bearer &lt;token&gt;</code> e um JSON assim:
                </p>
                <pre>{exemplo}</pre>
                <p className="explica">
                  O endereço só funciona neste computador. Para uma loja na internet (Hotmart, Kiwify,
                  Shopify) conseguir chamar, é preciso um túnel, por exemplo o Cloudflare Tunnel, apontando
                  para essa porta.
                </p>
                <button
                  className="botao"
                  disabled={ocupado || fonteAtiva !== 'webhook'}
                  title={fonteAtiva !== 'webhook' ? 'Salve primeiro com Webhook escolhido' : ''}
                  onClick={() => executar(() => window.ignis.enviarPedidoTesteWebhook())}
                >
                  Enviar pedido de teste
                </button>
                {fonteAtiva !== 'webhook' && <p className="explica">Salve primeiro para poder testar.</p>}
              </div>
            )}

            {c.fonte === 'stripe' && (
              <div className="detalhe-fonte">
                <p className="explica">
                  No painel do Stripe, vá em <b>Desenvolvedores → Chaves de API → Criar chave restrita</b> e dê
                  só permissão de <b>Leitura</b> em <b>Charges</b>. Cole a chave aqui (começa com{' '}
                  <code>rk_live_</code>, ou <code>rk_test_</code> para testar).
                </p>
                {!inicial.podeGuardarSegredo && (
                  <div className="aviso aviso-erro">Este Windows não liberou a criptografia: não dá para guardar a chave.</div>
                )}
                <div className="campo">
                  <span>{chaveSalva ? 'Chave já guardada. Cole outra para trocar.' : 'Chave do Stripe'}</span>
                  <div className="linha">
                    <input
                      type="password"
                      autoComplete="off"
                      spellCheck={false}
                      placeholder="rk_live_..."
                      value={chave}
                      onChange={(e) => setChave(e.target.value)}
                    />
                    <button
                      className="botao"
                      disabled={ocupado || !chave.trim()}
                      onClick={() =>
                        executar(async () => {
                          const r = await window.ignis.salvarChaveStripe(chave)
                          if (r.ok) {
                            setChaveSalva(true)
                            setChave('')
                          }
                          return r
                        })
                      }
                    >
                      Testar e guardar
                    </button>
                  </div>
                </div>
                {chaveSalva && (
                  <div className="linha">
                    <button disabled={ocupado} onClick={() => executar(() => window.ignis.testarStripe())}>
                      Testar chave salva
                    </button>
                    <button
                      disabled={ocupado}
                      onClick={() =>
                        executar(async () => {
                          const r = await window.ignis.salvarChaveStripe(null)
                          setChaveSalva(false)
                          return r
                        })
                      }
                    >
                      Apagar chave
                    </button>
                  </div>
                )}
                <label className="campo">
                  <span>Consultar a cada (segundos)</span>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={c.stripe.intervaloSeg}
                    onChange={(e) => mudar('stripe', { intervaloSeg: Math.min(300, Math.max(5, Number(e.target.value) || 15)) })}
                  />
                </label>
                <p className="explica">
                  A chave fica guardada criptografada pelo Windows. Em outro computador é preciso colar de novo.
                </p>
              </div>
            )}

            <Aviso r={resultado} />
          </section>
        </div>

        <footer className="config-rodape">
          <span className="explica">Atalho: tecla C abre e fecha esta tela</span>
          <div className="linha">
            <button onClick={aoFechar}>Cancelar</button>
            <button className="botao" onClick={() => window.ignis.salvarConfig(c)}>
              Salvar e aplicar
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}
