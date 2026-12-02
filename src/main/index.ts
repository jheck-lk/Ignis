import {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  session,
  type Display,
  type IpcMainEvent,
  type IpcMainInvokeEvent
} from 'electron'
import { dirname, join } from 'node:path'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import {
  BALDES_POR_DIA,
  MINUTOS_POR_BALDE,
  type EstadoInicial,
  type Pedido,
  type StatusFonte
} from '../shared/tipos'
import type { Configuracao, ResultadoTeste } from '../shared/config'
import { Armazenamento } from './armazenamento'
import { Configuracoes, sanitizarConfig } from './config'
import { criarFonte } from './fontes'
import { Simulador } from './fontes/simulador'
import { testarChaveStripe } from './fontes/stripe'
import { chaveDoDia, exportarCsv, importarCsv, salvarNotaPdf } from './historico'
import type { FonteDeVendas } from './fontes/tipos'

// ---------------------------------------------------------------------------
// Onde ficam as coisas (precisa ser definido antes do app ficar "ready"):
// - Vendas e configurações (pasta "dados"):
//   * versão portátil (Ignis-Portatil.exe): ao lado do .exe (vai junto no pendrive);
//   * versão instalada: %APPDATA%\Ignis\dados (não some ao atualizar/desinstalar);
//   * desenvolvimento: dentro do projeto.
// - Arquivos internos do Chromium (cache de GPU, preferências...): pasta
//   temporária do Windows. O Chromium grava muito nela, e no pendrive lento
//   isso travava a abertura.
// ---------------------------------------------------------------------------
// Pasta do app descompactado com uma pasta "dados" ao lado do Ignis.exe:
// também é modo portátil (abre direto, sem a extração do Ignis-Portatil.exe).
const pastaDoExe = dirname(process.execPath)
const portatilDescompactado = app.isPackaged && existsSync(join(pastaDoExe, 'dados'))
const raiz = process.env.PORTABLE_EXECUTABLE_DIR
  ? process.env.PORTABLE_EXECUTABLE_DIR
  : portatilDescompactado
    ? pastaDoExe
    : app.isPackaged
      ? join(app.getPath('appData'), 'Ignis')
      : app.getAppPath()
const pastaDados = join(raiz, 'dados')
mkdirSync(pastaDados, { recursive: true })
const modoTeste = Boolean(process.env.IGNIS_CAPTURA)
// O modo de teste usa outra pasta para poder rodar junto com o app aberto
const pastaSessao = join(app.getPath('temp'), modoTeste ? 'ignis-sessao-teste' : 'ignis-sessao')
app.setPath('userData', pastaSessao)
app.setPath('sessionData', pastaSessao)
app.setPath('crashDumps', join(pastaSessao, 'crashes'))

// Só uma cópia aberta por vez (duas cópias derrubaram o notebook de 4 GB).
// Clicar no atalho de novo só traz a janela que já está aberta para a frente.
const primeiraCopia = modoTeste || app.requestSingleInstanceLock()
if (!primeiraCopia) app.quit()

const configuracoes = new Configuracoes(pastaDados)

// ----------------------------- fonte de vendas ------------------------------
let fonte: FonteDeVendas
let armazenamento: Armazenamento
let idsSalvos = new Set<string>()
let visitantes: number | null = null
let status: StatusFonte = { nivel: 'aviso', mensagem: 'Iniciando…' }

let janela: BrowserWindow | null = null
let diaAtual = new Date().toDateString()

function ontem(): Date {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return d
}

function acumularPorBalde(pedidos: Pedido[]): number[] {
  const baldes = new Array<number>(BALDES_POR_DIA).fill(0)
  for (const p of pedidos) {
    const d = new Date(p.criadoEm)
    const i = Math.floor((d.getHours() * 60 + d.getMinutes()) / MINUTOS_POR_BALDE)
    baldes[Math.min(BALDES_POR_DIA - 1, i)] += p.valor
  }
  for (let i = 1; i < baldes.length; i++) baldes[i] += baldes[i - 1]
  return baldes
}

function prepararHistoricoDoSimulador(): void {
  if (!(fonte instanceof Simulador)) return
  // Para o painel não abrir zerado, o simulador "inventa" o que teria vendido
  // ontem e hoje até agora (só na primeira vez em cada dia).
  const meiaNoiteHoje = new Date()
  meiaNoiteHoje.setHours(0, 0, 0, 0)
  const meiaNoiteOntem = new Date(meiaNoiteHoje)
  meiaNoiteOntem.setDate(meiaNoiteOntem.getDate() - 1)

  if (armazenamento.ler(ontem()).length === 0) {
    armazenamento.salvarVarios(ontem(), fonte.gerarHistorico(meiaNoiteOntem.getTime(), meiaNoiteHoje.getTime()))
  }
  if (armazenamento.ler(new Date()).length === 0) {
    fonte.ajustarProximoNumero(armazenamento.ler(ontem()))
    armazenamento.salvarVarios(new Date(), fonte.gerarHistorico(meiaNoiteHoje.getTime(), Date.now()))
  }
}

function enviarParaTela(canal: string, dado: unknown): void {
  if (janela && !janela.isDestroyed()) janela.webContents.send(canal, dado)
}

/** Liga a fonte escolhida nas configurações (desligando a anterior, se houver). */
async function ligarFonte(): Promise<void> {
  fonte?.parar()
  const config = configuracoes.ler()
  fonte = criarFonte(config, configuracoes)
  armazenamento = new Armazenamento(pastaDados, fonte.id)
  visitantes = null
  status = { nivel: 'aviso', mensagem: 'Iniciando…' }
  prepararHistoricoDoSimulador()

  const hoje = armazenamento.ler(new Date())
  const antes = armazenamento.ler(ontem())
  idsSalvos = new Set([...hoje, ...antes].map((p) => p.id))

  const esta = fonte
  // sem await: a janela abre na hora, mesmo que o Stripe demore para responder
  void fonte.iniciar({
    pedidosHoje: hoje,
    pedidosOntem: antes,
    jaExiste: (id) => idsSalvos.has(id),
    emitirPedido(p) {
      if (esta !== fonte || idsSalvos.has(p.id)) return
      idsSalvos.add(p.id)
      armazenamento.salvar(p)
      enviarParaTela('pedido', p)
    },
    registrarHistorico(pedidos) {
      if (esta !== fonte) return
      const novos = pedidos.filter((p) => !idsSalvos.has(p.id))
      for (const p of novos) {
        idsSalvos.add(p.id)
        armazenamento.salvar(p)
      }
      // a tela recarrega os totais se chegou histórico depois de abrir
      if (novos.length) enviarParaTela('recarregar', null)
    },
    emitirVisitantes(n) {
      if (esta !== fonte) return
      visitantes = n
      enviarParaTela('visitantes', n)
    },
    emitirStatus(s) {
      if (esta !== fonte) return
      status = s
      enviarParaTela('status', s)
    }
  })
}

function estadoInicial(): EstadoInicial {
  return {
    fonte: fonte.nome,
    pedidosHoje: armazenamento.ler(new Date()),
    ontemAcumulado: acumularPorBalde(armazenamento.ler(ontem())),
    visitantes,
    status,
    config: {
      config: configuracoes.ler(),
      stripeChaveSalva: configuracoes.lerSegredo('stripe') !== null,
      podeGuardarSegredo: configuracoes.podeGuardarSegredo()
    }
  }
}

// --------------------------------- janela -----------------------------------
/** A TV é qualquer tela que não seja a principal (projeção no modo "Estender"). */
function telaDaTV(): Display | undefined {
  const principal = screen.getPrimaryDisplay()
  return screen.getAllDisplays().find((d) => d.id !== principal.id)
}

/** Leva a janela para uma tela e deixa em tela cheia nela. */
function irParaTela(d: Display): void {
  if (!janela) return
  const w = janela
  w.setFullScreen(false)
  // dá um tempo para o Windows sair da tela cheia antes de mover
  setTimeout(() => {
    w.setBounds(d.workArea)
    setTimeout(() => w.setFullScreen(true), 150)
  }, 250)
}

function criarJanela(): void {
  const tv = telaDaTV()
  const destino = tv ?? screen.getPrimaryDisplay()
  // Modo de teste: IGNIS_TAMANHO=1280x720 simula a área útil de uma TV
  const tamanhoTeste = modoTeste ? process.env.IGNIS_TAMANHO?.match(/^(\d+)x(\d+)$/) : null
  janela = new BrowserWindow({
    x: tamanhoTeste ? 0 : destino.workArea.x + 40,
    y: tamanhoTeste ? 0 : destino.workArea.y + 40,
    width: tamanhoTeste ? Number(tamanhoTeste[1]) : Math.min(1600, destino.workArea.width - 80),
    height: tamanhoTeste ? Number(tamanhoTeste[2]) : Math.min(900, destino.workArea.height - 80),
    useContentSize: Boolean(tamanhoTeste),
    minWidth: 1000,
    minHeight: 600,
    backgroundColor: '#05070d',
    title: 'Ignis',
    // no .exe o ícone vem embutido; em desenvolvimento usa o PNG do projeto
    ...(app.isPackaged ? {} : { icon: join(app.getAppPath(), 'build', 'icon.png') }),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Segurança: a tela roda isolada, sem acesso ao Node/Windows.
      // Só fala com o app pela ponte do preload (lista fechada de funções).
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false
    }
  })

  // Segurança: a janela nunca navega para fora do app nem abre outras janelas
  janela.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  janela.webContents.on('will-navigate', (e, url) => {
    if (!ehOrigemDoApp(url)) e.preventDefault()
  })

  janela.once('ready-to-show', () => {
    if (!janela) return
    janela.show()
    // Aberto pelo .exe (atalho) ou com a TV ligada: já abre em tela cheia.
    // No modo de teste (print automático) fica em janela.
    if ((app.isPackaged || tv) && !modoTeste) {
      janela.setBounds(destino.workArea)
      janela.setFullScreen(true)
    }
  })

  // Modo de teste: IGNIS_CAPTURA=<arquivo.png> tira um print da janela e fecha.
  // Também repassa mensagens/erros da tela para o terminal (ajuda a depurar).
  if (!app.isPackaged) {
    janela.webContents.on('console-message', (e) => console.log(`[tela:${e.level}] ${e.message}`))
  }
  // Gravação de quadros para o GIF do README (só fora do .exe):
  // IGNIS_GRAVAR=<pasta>, IGNIS_GRAVAR_QUADROS=<qtd>, IGNIS_GRAVAR_INICIO=<ms>
  const pastaGravar = !app.isPackaged ? process.env.IGNIS_GRAVAR : undefined
  if (pastaGravar) {
    const total = Number(process.env.IGNIS_GRAVAR_QUADROS ?? 60)
    const largura = 720
    setTimeout(async () => {
      mkdirSync(pastaGravar, { recursive: true })
      let tamanho = { width: 0, height: 0 }
      for (let i = 0; i < total; i++) {
        const t0 = Date.now()
        const img = (await janela!.webContents.capturePage()).resize({ width: largura, quality: 'good' })
        tamanho = img.getSize()
        writeFileSync(join(pastaGravar, `q${String(i).padStart(3, '0')}.raw`), img.toBitmap())
        await new Promise((r) => setTimeout(r, Math.max(0, 100 - (Date.now() - t0))))
      }
      writeFileSync(join(pastaGravar, 'info.json'), JSON.stringify({ ...tamanho, total }))
      console.log('gravacao pronta')
      app.quit()
    }, Number(process.env.IGNIS_GRAVAR_INICIO ?? 9000))
  }

  const captura = process.env.IGNIS_CAPTURA
  if (captura) {
    const atraso = Number(process.env.IGNIS_CAPTURA_ATRASO ?? 14000)
    setTimeout(async () => {
      const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
      // IGNIS_CAPTURA_CONFIG=1: fotografa com a tela de configurações aberta
      // IGNIS_CAPTURA_TECLAS=h : aperta essas teclas antes (ex.: h = histórico)
      const teclas = (process.env.IGNIS_CAPTURA_CONFIG ? 'c' : '') + (process.env.IGNIS_CAPTURA_TECLAS ?? '')
      for (const t of teclas.replace(/[^a-z]/gi, '')) {
        await janela!.webContents.executeJavaScript(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '${t}' }))`)
        await espera(900)
      }
      // IGNIS_CAPTURA_CLICAR=<seletor CSS>: clica num elemento antes (só fora do .exe)
      const seletor = process.env.IGNIS_CAPTURA_CLICAR
      if (seletor && !app.isPackaged) {
        await janela!.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(seletor)})?.click()`)
        await espera(900)
      }
      // IGNIS_CAPTURA_JS=<código>: roda um teste na tela e mostra o resultado (só fora do .exe)
      const js = process.env.IGNIS_CAPTURA_JS
      if (js && !app.isPackaged) {
        const r = await janela!.webContents.executeJavaScript(`(async () => { ${js} })()`)
        console.log(`[teste] ${JSON.stringify(r)}`)
        await espera(900)
      }
      const img = await janela!.webContents.capturePage()
      writeFileSync(captura, img.toPNG())
      console.log(`captura salva em ${captura}`)
      app.quit()
    }, atraso)
  }

  // F11 = tela cheia (para a TV), Esc sai da tela cheia
  janela.webContents.on('before-input-event', (_e, input) => {
    if (input.type !== 'keyDown' || !janela) return
    if (input.key === 'F11') janela.setFullScreen(!janela.isFullScreen())
    if (input.key === 'Escape' && janela.isFullScreen()) janela.setFullScreen(false)
  })

  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    janela.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    janela.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// ------------------------------ segurança -----------------------------------
/** A página é do próprio app? (arquivo empacotado, ou o servidor de desenvolvimento) */
function ehOrigemDoApp(url: string): boolean {
  if (url.startsWith('file://')) return true
  const dev = process.env['ELECTRON_RENDERER_URL']
  return !app.isPackaged && !!dev && url.startsWith(dev)
}

/** Só aceita pedidos (IPC) vindos da janela do próprio app. */
function confiavel(e: IpcMainInvokeEvent | IpcMainEvent): boolean {
  const url = e.senderFrame?.url ?? ''
  return e.sender === janela?.webContents && ehOrigemDoApp(url)
}

const NEGADO: ResultadoTeste = { ok: false, mensagem: 'Pedido recusado' }

// ------------------------------ configurações -------------------------------
function registrarIpc(): void {
  ipcMain.handle('estado-inicial', (e) => {
    if (!confiavel(e)) throw new Error('recusado')
    return estadoInicial()
  })
  ipcMain.on('tela-cheia', (e) => {
    if (confiavel(e)) janela?.setFullScreen(!janela.isFullScreen())
  })

  ipcMain.handle('salvar-config', async (e, entrada: unknown) => {
    if (!confiavel(e)) return
    // nunca confia no que vem da tela: valida tipos, limites e textos
    const c = sanitizarConfig(entrada)
    const antes = configuracoes.ler()
    configuracoes.salvar(c)
    const mudouFonte =
      antes.fonte !== c.fonte ||
      JSON.stringify(antes.simulador) !== JSON.stringify(c.simulador) ||
      JSON.stringify(antes.webhook) !== JSON.stringify(c.webhook) ||
      JSON.stringify(antes.stripe) !== JSON.stringify(c.stripe)
    if (mudouFonte) await ligarFonte()
    janela?.webContents.reload()
  })

  ipcMain.handle('salvar-chave-stripe', async (e, chave: unknown): Promise<ResultadoTeste> => {
    if (!confiavel(e)) return NEGADO
    if (chave !== null && (typeof chave !== 'string' || chave.length > 300)) return NEGADO
    if (chave === null) {
      configuracoes.guardarSegredo('stripe', null)
      return { ok: true, mensagem: 'Chave apagada' }
    }
    if (!configuracoes.podeGuardarSegredo()) {
      return { ok: false, mensagem: 'O Windows não liberou a criptografia — não dá para guardar a chave' }
    }
    const teste = await testarChaveStripe((chave as string).trim())
    if (!teste.ok) return teste
    configuracoes.guardarSegredo('stripe', (chave as string).trim())
    if (configuracoes.ler().fonte === 'stripe') await ligarFonte()
    return { ok: true, mensagem: `${teste.mensagem}. Chave guardada com criptografia do Windows.` }
  })

  ipcMain.handle('testar-stripe', async (e, chave: unknown): Promise<ResultadoTeste> => {
    if (!confiavel(e)) return NEGADO
    if (chave !== undefined && (typeof chave !== 'string' || chave.length > 300)) return NEGADO
    const k = (typeof chave === 'string' ? chave.trim() : '') || configuracoes.lerSegredo('stripe')
    if (!k) return { ok: false, mensagem: 'Nenhuma chave salva' }
    return testarChaveStripe(k)
  })

  ipcMain.handle('webhook-teste', async (e): Promise<ResultadoTeste> => {
    if (!confiavel(e)) return NEGADO
    // usa a configuração SALVA (porta e token), não o que a tela mandar
    const c = configuracoes.ler()
    if (c.fonte !== 'webhook') {
      return { ok: false, mensagem: 'Salve com a fonte "Webhook" escolhida antes de testar' }
    }
    try {
      const r = await fetch(`http://127.0.0.1:${c.webhook.porta}/pedido`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.webhook.token}` },
        body: JSON.stringify({ valor: 149.9, pais: 'BR', cidade: 'São Paulo', produto: 'Pedido de teste' }),
        signal: AbortSignal.timeout(5000)
      })
      const corpo = (await r.json()) as { erro?: string }
      return r.ok
        ? { ok: true, mensagem: 'Pedido de teste recebido — olhe o meteoro caindo em São Paulo!' }
        : { ok: false, mensagem: corpo.erro ?? `Erro ${r.status}` }
    } catch (e) {
      return { ok: false, mensagem: `O webhook não respondeu: ${(e as Error).message}` }
    }
  })
}

// ------------------------------- histórico ----------------------------------
const ehChaveDia = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

function registrarIpcHistorico(): void {
  // dias com vendas + quantidade e total de cada um (até 120 dias para não pesar)
  ipcMain.handle('historico-dias', (e) => {
    if (!confiavel(e)) return []
    return armazenamento
      .listarDias()
      .slice(0, 120)
      .map((dia) => {
        const ps = armazenamento.lerChave(dia)
        return { dia, quantidade: ps.length, total: ps.reduce((s, p) => s + p.valor, 0) }
      })
  })

  ipcMain.handle('historico-dia', (e, dia: unknown) => {
    if (!confiavel(e) || !ehChaveDia(dia)) return []
    return armazenamento.lerChave(dia).sort((a, b) => b.criadoEm - a.criadoEm)
  })

  ipcMain.handle('exportar-csv', async (e, dia: unknown): Promise<ResultadoTeste> => {
    if (!confiavel(e) || !janela) return NEGADO
    if (dia !== null && !ehChaveDia(dia)) return NEGADO
    const dias = dia ? [dia] : armazenamento.listarDias().reverse()
    const pedidos = dias.flatMap((d) => armazenamento.lerChave(d)).sort((a, b) => a.criadoEm - b.criadoEm)
    const nome = dia ? `vendas-${dia}.csv` : `vendas-ate-${chaveDoDia(new Date())}.csv`
    return exportarCsv(janela, pedidos, nome)
  })

  ipcMain.handle('importar-csv', async (e): Promise<ResultadoTeste> => {
    if (!confiavel(e) || !janela) return NEGADO
    const r = await importarCsv(janela, (id) => idsSalvos.has(id))
    if (r.pedidos.length) {
      armazenamento.salvarEspalhados(r.pedidos)
      for (const p of r.pedidos) idsSalvos.add(p.id)
    }
    return { ok: r.ok, mensagem: r.mensagem }
  })

  ipcMain.handle('nota-pdf', async (e, dia: unknown, id: unknown): Promise<ResultadoTeste> => {
    if (!confiavel(e) || !janela || !ehChaveDia(dia) || typeof id !== 'string') return NEGADO
    const p = armazenamento.lerChave(dia).find((x) => x.id === id)
    if (!p) return { ok: false, mensagem: 'Venda não encontrada' }
    return salvarNotaPdf(janela, p, configuracoes.ler().nomePainel, fonte.nome)
  })
}

// --------------------------------- início -----------------------------------
app.on('second-instance', () => {
  if (!janela) return
  if (janela.isMinimized()) janela.restore()
  janela.focus()
})

app.whenReady().then(async () => {
  if (!primeiraCopia) return
  // Segurança: a tela não pode pedir câmera, microfone, localização etc.
  // Única exceção: copiar texto (botão "Copiar" do token do webhook).
  const permitidas = new Set(['clipboard-sanitized-write'])
  session.defaultSession.setPermissionRequestHandler((_wc, permissao, responder) =>
    responder(permitidas.has(permissao))
  )
  session.defaultSession.setPermissionCheckHandler((_wc, permissao) => permitidas.has(permissao))
  registrarIpc()
  registrarIpcHistorico()
  await ligarFonte()

  // Virada do dia: a tela recarrega os números (hoje vira ontem).
  setInterval(() => {
    const hoje = new Date().toDateString()
    if (hoje !== diaAtual) {
      diaAtual = hoje
      janela?.webContents.reload()
    }
  }, 30_000)

  criarJanela()

  // TV conectada com o app já aberto: muda para ela sozinho.
  screen.on('display-added', (_e, d) => irParaTela(d))
  // TV desconectada: volta para a tela do notebook.
  screen.on('display-removed', () => {
    if (!janela) return
    const principal = screen.getPrimaryDisplay()
    const b = janela.getBounds()
    const dentro =
      b.x >= principal.bounds.x &&
      b.x < principal.bounds.x + principal.bounds.width &&
      b.y >= principal.bounds.y &&
      b.y < principal.bounds.y + principal.bounds.height
    if (!dentro) irParaTela(principal)
  })
})

app.on('window-all-closed', () => {
  fonte?.parar()
  app.quit()
})
