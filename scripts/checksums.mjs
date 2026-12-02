// Gera dist/SHA256SUMS.txt com a "impressão digital" (SHA-256) de cada .exe.
// Quem baixar do GitHub pode conferir que o arquivo é exatamente o publicado:
//   PowerShell:  Get-FileHash .\Ignis-Instalador-0.1.0.exe -Algorithm SHA256
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const pasta = 'dist'
const exes = readdirSync(pasta).filter((f) => f.toLowerCase().endsWith('.exe')).sort()
const linhas = exes.map((f) => {
  const hash = createHash('sha256').update(readFileSync(join(pasta, f))).digest('hex')
  return `${hash}  ${f}`
})
writeFileSync(join(pasta, 'SHA256SUMS.txt'), linhas.join('\n') + '\n')
console.log(linhas.join('\n'))
