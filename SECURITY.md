# Segurança no Ignis

Este guia é para quem **usa** o Ignis com uma loja de verdade e para quem
**contribui** com o código.

## Para quem usa

### Suas chaves nunca vão no código

O Ignis foi feito para que você **nunca** precise colocar uma chave de API num
arquivo do projeto.

- A chave do Stripe é colada na **tela de configurações** do app (tecla **C**).
- Ela é testada na hora e guardada **criptografada pelo Windows** (DPAPI). Só o
  seu usuário, neste computador, consegue abrir.
- Depois de salva, ela **nunca mais aparece na tela**. Dá para trocar ou apagar,
  mas não dá para ver.
- Se você levar o Ignis para outro computador, vai precisar colar a chave de
  novo. Isso é de propósito: quem copiar seus arquivos não leva a chave junto.

### Use a chave com o mínimo de poder

No Stripe, crie uma **chave restrita** (`rk_live_…`) com permissão só de
**leitura em Charges**. Mesmo que alguém a descubra, ela só serve para ver
vendas: não cobra, não reembolsa e não mexe na conta.

Para testar antes, use uma chave de **modo de teste** (`rk_test_…`).

### O token do webhook

- É gerado sozinho, com 48 caracteres aleatórios, e fica nas configurações.
- Trate como senha. Se vazar, clique em **Gerar outro** e atualize na sua loja.
- O webhook só escuta **neste computador** (`127.0.0.1`). Se você abrir um
  túnel para a internet (ex.: Cloudflare Tunnel), qualquer pessoa com o
  endereço **e** o token consegue mandar vendas falsas para o painel. O Ignis
  limita a 30 vendas a cada 10 segundos, mas o token continua sendo a proteção
  principal.

### Onde ficam seus dados

| Versão | Pasta |
|---|---|
| Instalada | `%APPDATA%\Ignis\dados` |
| Portátil | pasta `dados` ao lado do `Ignis-Portatil.exe` |

Lá ficam as vendas, as configurações, o token e a chave criptografada. Faça
backup dessa pasta se quiser guardar o histórico, mas **não publique** nem
mande para ninguém.

### Baixe só do lugar certo

Baixe o Ignis apenas da página de **Releases** do repositório oficial e confira
a "impressão digital" do arquivo com o `SHA256SUMS.txt` (veja o README).

## Para quem contribui

- **Nunca** escreva uma chave, token ou senha no código, em testes, em
  *issues* ou em *pull requests*. Nem de modo de teste.
- Antes de publicar, rode:

  ```powershell
  npm run verificar-segredos
  ```

  Ele procura chaves do Stripe, GitHub, AWS, OpenAI, Google, Slack, chaves
  privadas e senhas escritas no código, e confere se `dados/` está no
  `.gitignore`. Se achar algo, ele para com erro.
- Arquivos como `.env`, `*.pem`, `*.key` e `segredos.json` estão bloqueados no
  `.gitignore`.
- Não afrouxe as proteções do Electron (`sandbox`, `contextIsolation`, CSP,
  validação do IPC, *fuses*) sem discutir antes numa *issue*.
- Se uma chave vazar num commit, **apague-a na hora no painel do serviço**
  (Stripe, GitHub etc.) e gere outra. Apagar do histórico do git não basta:
  considere a chave comprometida.

## Encontrou uma falha?

Não abra uma *issue* pública com os detalhes. Use **Security → Report a
vulnerability** na página do repositório no GitHub (aviso privado) ou fale
direto com o dono do projeto.
