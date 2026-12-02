// Procura chaves de API, tokens e senhas esquecidas nos arquivos do projeto.
// Roda antes de publicar (e no GitHub Actions). Se achar algo, termina com erro.
//   npm run verificar-segredos
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, relative, extname } from 'node:path'

const RAIZ = process.cwd()
// pastas que nunca vão para o repositório (ou são de terceiros)
const IGNORAR = new Set(['node_modules', 'node_modules_velho', 'out', 'dist', 'dados', 'ferramentas', 'cache', 'tmp', '.git'])
const BINARIOS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2', '.exe', '.zip', '.pdf', '.webm', '.mp4'])

const PADROES = [
  ['Chave secreta do Stripe', /\b(sk|rk)_(live|test)_[A-Za-z0-9]{10,}/],
  ['Token do GitHub', /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}/],
  ['Chave da AWS', /\bAKIA[0-9A-Z]{16}\b/],
  ['Chave da OpenAI/Anthropic', /\bsk-(proj-|ant-)?[A-Za-z0-9_-]{30,}/],
  ['Chave do Google', /\bAIza[0-9A-Za-z_-]{35}\b/],
  ['Token do Slack', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ['Chave privada', /-----BEGIN (RSA |EC |OPENSSH |)PRIVATE KEY-----/],
  ['Senha/segredo escrito no código', /\b(password|senha|secret|segredo|api[_-]?key|token)\s*[:=]\s*['"][^'"\s]{12,}['"]/i]
]

// arquivos que nem deveriam existir fora de dados/
const PROIBIDOS = [/^\.env(\..+)?$/, /\.pem$/, /\.key$/, /^segredos\.json$/]

const achados = []
function varrer(pasta) {
  for (const nome of readdirSync(pasta)) {
    if (IGNORAR.has(nome)) continue
    const caminho = join(pasta, nome)
    const st = statSync(caminho)
    if (st.isDirectory()) {
      varrer(caminho)
      continue
    }
    const rel = relative(RAIZ, caminho)
    if (PROIBIDOS.some((p) => p.test(nome)) && nome !== '.env.exemplo') {
      achados.push(`${rel}: arquivo de segredo fora da pasta dados/`)
      continue
    }
    if (BINARIOS.has(extname(nome).toLowerCase()) || st.size > 2_000_000) continue
    const linhas = readFileSync(caminho, 'utf8').split('\n')
    linhas.forEach((linha, i) => {
      for (const [tipo, re] of PADROES) {
        if (re.test(linha)) achados.push(`${rel}:${i + 1}: possível ${tipo}`)
      }
    })
  }
}

varrer(RAIZ)

// a pasta dados/ (onde ficam config, token e chave criptografada) precisa estar no .gitignore
const gitignore = existsSync(join(RAIZ, '.gitignore')) ? readFileSync(join(RAIZ, '.gitignore'), 'utf8') : ''
if (!/^dados\/?\s*$/m.test(gitignore)) achados.push('.gitignore: falta a linha "dados/" (vendas, token e chaves iriam para o repositório)')

if (achados.length) {
  console.error('\nATENÇÃO: possíveis segredos encontrados. Não publique antes de resolver:\n')
  for (const a of achados) console.error('  - ' + a)
  console.error('\nChaves de API devem ser coladas só na tela de configurações do Ignis (tecla C).')
  process.exit(1)
}
console.log('Nenhum segredo encontrado nos arquivos do projeto.')
