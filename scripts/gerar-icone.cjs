// Gera build/icon.png (512x512, fundo transparente) a partir de build/icon.svg,
// usando o próprio Electron para desenhar o SVG. Nada é baixado.
// Uso: node_modules\electron\dist\electron.exe scripts\gerar-icone.cjs
const { app, BrowserWindow } = require('electron')
const { readFileSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const raiz = join(__dirname, '..')
app.setPath('userData', join(app.getPath('temp'), 'ignis-gerar-icone'))
app.disableHardwareAcceleration()

app.whenReady().then(async () => {
  const svg = readFileSync(join(raiz, 'build', 'icon.svg'), 'utf8')
  // 512 px: cabe em qualquer tela (a janela invisível não pode passar do tamanho do monitor)
  const L = 512
  const html = `<html><body style="margin:0;background:transparent">${svg.replace('width="1024" height="1024"', `width="${L}" height="${L}"`)}</body></html>`
  const w = new BrowserWindow({
    width: L,
    height: L,
    show: false,
    transparent: true,
    frame: false,
    useContentSize: true,
    webPreferences: { offscreen: true, sandbox: true }
  })
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
  await new Promise((r) => setTimeout(r, 400))
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: L, height: L })
  writeFileSync(join(raiz, 'build', 'icon.png'), img.toPNG())
  // versões pequenas só para conferir a leitura em tamanho de barra de tarefas
  for (const t of [256, 48, 16]) {
    writeFileSync(join(raiz, 'build', `previa-${t}.png`), img.resize({ width: t, height: t, quality: 'best' }).toPNG())
  }
  console.log('icone gerado')
  app.quit()
})
