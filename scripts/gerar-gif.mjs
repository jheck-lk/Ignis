// Monta o GIF de demonstração do README a partir dos quadros gravados pelo app.
//   1) grave:  IGNIS_GRAVAR=tmp\quadros  (veja CLAUDE.md / tmp\gravar-gif.ps1)
//   2) monte:  node scripts/gerar-gif.mjs tmp/quadros docs/imagens/demo.gif
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import gifenc from 'gifenc'

const { GIFEncoder, quantize, applyPalette } = gifenc

const [pasta = 'tmp/quadros', saida = 'docs/imagens/demo.gif'] = process.argv.slice(2)
const { width, height, total } = JSON.parse(readFileSync(join(pasta, 'info.json'), 'utf8'))

// o Electron entrega BGRA; o gifenc quer RGBA
function lerQuadro(i) {
  const bgra = readFileSync(join(pasta, `q${String(i).padStart(3, '0')}.raw`))
  const rgba = new Uint8Array(bgra.length)
  for (let p = 0; p < bgra.length; p += 4) {
    rgba[p] = bgra[p + 2]
    rgba[p + 1] = bgra[p + 1]
    rgba[p + 2] = bgra[p]
    rgba[p + 3] = 255
  }
  return rgba
}

// Uma paleta só para o GIF todo (evita "piscar" de cores entre quadros):
// calculada a partir de vários quadros espalhados
const amostras = []
for (let i = 0; i < total; i += Math.max(1, Math.floor(total / 8))) amostras.push(lerQuadro(i))
const junto = new Uint8Array(amostras.reduce((s, a) => s + a.length, 0))
let o = 0
for (const a of amostras) {
  junto.set(a, o)
  o += a.length
}
const paleta = quantize(junto, 256)

const gif = GIFEncoder()
for (let i = 0; i < total; i++) {
  const indices = applyPalette(lerQuadro(i), paleta)
  gif.writeFrame(indices, width, height, { palette: i === 0 ? paleta : undefined, delay: 100 })
}
gif.finish()
writeFileSync(saida, gif.bytes())
console.log(`${saida}: ${total} quadros, ${width}x${height}, ${(gif.bytes().length / 1024 / 1024).toFixed(1)} MB`)
