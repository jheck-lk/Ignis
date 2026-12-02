<p align="center"><img src="build/icon.png" width="120" alt="Ícone do Ignis"></p>

# Ignis

*Ignis* é "fogo" em latim: o brilho de um meteoro entrando na atmosfera.

Painel de vendas ao vivo para deixar numa TV. Um globo 3D gira na tela e, a cada
venda, um meteoro cai na região de onde ela veio. Ao lado ficam o faturamento do
dia, os pedidos, o ticket médio, o gráfico de hoje contra ontem e o feed de pedidos.

![Ignis funcionando](docs/imagens/demo.gif)

## O que ele faz

- **Globo ao vivo:** cada venda vira um meteoro, com clarão, onda de choque e o país aceso. O globo gira sozinho até o lugar da venda.
- **Números do dia:** faturamento, pedidos, ticket médio, pessoas no site, ritmo comparado com ontem e países que mais compram.
- **Abre direto na TV:** com uma TV ligada como segunda tela, o Ignis abre nela em tela cheia.
- **Histórico com notinha:** veja as vendas de cada dia, abra qualquer uma como cupom e salve em PDF.
- **Exportar e importar:** leve as vendas para o Excel (CSV) ou traga vendas de uma planilha.
- **Loja de verdade ou simulador:** use o simulador para demonstrar, ou conecte por **Webhook** (Hotmart, Kiwify, Shopify, sistema próprio) ou **Stripe**.
- **Leve:** o modo "Leve" roda bem até em notebook com placa de vídeo integrada.

| Painel | Configurações |
|---|---|
| ![Painel](docs/imagens/painel.png) | ![Configurações](docs/imagens/configuracoes.png) |
| **Histórico** | **Notinha** |
| ![Histórico](docs/imagens/historico.png) | ![Notinha](docs/imagens/nota.png) |

## Instalar (Windows)

Baixe na página de **[Releases](../../releases)**. Há três formas, escolha a que preferir.

### 1. Instalador (recomendado)

1. Baixe `Ignis-Instalador-<versão>.exe`.
2. Abra e siga os passos. Não precisa ser administrador.
3. Pronto: o atalho "Ignis" aparece na área de trabalho e no menu Iniciar.

> O Windows pode mostrar "O Windows protegeu o computador" porque o instalador
> não tem assinatura paga. Clique em **Mais informações → Executar assim mesmo**.
> Se preferir conferir antes, veja "Conferir o download" logo abaixo.

### 2. Portátil (sem instalar nada)

Baixe `Ignis-Portatil-<versão>.exe` e dê dois cliques. Funciona até de um
pendrive: as vendas ficam na pasta `dados`, ao lado do arquivo.

> Ao abrir, a versão portátil mostra por alguns segundos uma barra de
> "extraindo": ela descompacta o app numa pasta temporária. É normal.
> Para abrir direto, sem essa etapa, use o instalador.

### 3. Compilar você mesmo (para quem não quer confiar em executável)

Precisa do [Node.js LTS](https://nodejs.org) e do [Git](https://git-scm.com).

```powershell
git clone https://github.com/jheck-lk/ignis.git
cd ignis
npm ci
npm run dev
```

Para gerar os seus próprios `.exe` a partir do código: `npm run dist` (saem na pasta `dist`).

### Conferir o download

Cada versão publica um `SHA256SUMS.txt` com a "impressão digital" de cada arquivo.
No PowerShell, na pasta do download:

```powershell
Get-FileHash .\Ignis-Instalador-0.1.0.exe -Algorithm SHA256
```

O código que aparecer tem que ser igual ao do `SHA256SUMS.txt`. Os arquivos da
página de Releases são gerados pelo próprio GitHub a partir deste código
(veja `.github/workflows/lancamento.yml`).

## Usar

| Tecla | O que faz |
|---|---|
| **F11** | Tela cheia (Esc sai) |
| **M** | Liga ou desliga o som |
| **H** | Histórico de vendas |
| **C** | Configurações |

O rodapé com os atalhos aparece quando você mexe o mouse e some sozinho.

**Na TV:** aperte `Win + K`, escolha a TV e depois `Win + P` → **Estender**.
O Ignis abre nela em tela cheia, e se a TV for conectada com o app já aberto, ele muda sozinho.

## Conectar sua loja

Abra as configurações (tecla **C**) e escolha de onde vêm as vendas.

### Webhook

A cada venda, sua loja faz um `POST` para o Ignis:

```
POST http://localhost:4747/pedido
Authorization: Bearer <token que aparece nas configurações>
Content-Type: application/json

{ "valor": 197.00, "pais": "BR", "cidade": "Recife", "produto": "Curso X", "id": "pedido-123" }
```

- Só `valor` é obrigatório. Também aceita os nomes em inglês (`amount`, `country`, `city`, `product`, `order_id`).
- O `id` evita contar a mesma venda duas vezes.
- O endereço só funciona neste computador. Para uma loja na internet chamar, use um túnel (ex.: Cloudflare Tunnel) apontando para a porta.
- Use o botão **Enviar pedido de teste** para ver um meteoro cair em São Paulo.

### Stripe

1. No Stripe: **Desenvolvedores → Chaves de API → Criar chave restrita**, com permissão só de **leitura em Charges**.
2. Cole a chave nas configurações do Ignis e clique em **Testar e guardar**.

O Ignis busca as vendas pagas de hoje e de ontem, e depois consulta as novas a cada 15 segundos.

## Exportar e importar vendas

No histórico (tecla **H**):

- **Exportar este dia / Exportar tudo:** gera um CSV que abre direto no Excel.
- **Importar planilha:** traz vendas de um CSV no mesmo formato. Vendas repetidas e linhas com dados inválidos são ignoradas, e no fim ele mostra quantas entraram.

Formato (separado por `;`, vírgula nos centavos):

```
id;numero;data;hora;valor;produto;cidade;pais;pais_nome;lat;lon
pedido-1;#1;2026-12-02;14:30:00;197,00;Curso X;Recife;BR;Brasil;;
```

Na importação só `data` e `valor` são obrigatórios. A data pode ser `2026-12-02` ou `02/12/2026`.

## Segurança

Resumo do que protege você. O guia completo está no **[SECURITY.md](SECURITY.md)**.

- **Nenhuma chave vai no código.** A chave do Stripe é colada na tela de configurações e fica **criptografada pelo Windows**. Depois de salva, nunca mais aparece.
- **Seus dados ficam com você.** Vendas, configurações e chaves ficam na pasta `dados` (fora do repositório). Nada é enviado para nenhum servidor do Ignis, porque esse servidor não existe.
- **App isolado:** a tela não acessa o Windows, não navega para sites e não pede câmera nem microfone. Tudo que ela pede é validado.
- **Webhook protegido:** token aleatório de 48 caracteres, só escuta neste computador, limite de 30 vendas a cada 10 s e recusa dados malformados.
- **Executável travado** contra uso para rodar outro código (*Electron fuses*).
- **Antes de publicar código:** `npm run verificar-segredos` procura chaves esquecidas. O GitHub Actions roda isso em todo envio.

## Gravar um vídeo para mostrar

O GIF lá em cima foi gerado pelo próprio app. Para um vídeo com som:

1. Abra o Ignis e aperte **`Win + Shift + R`** (Ferramenta de Captura do Windows 11).
2. Selecione a área e clique em **Iniciar**. Grave uns 20 segundos e clique em **Parar**.
3. Salve o vídeo (`.mp4`).
4. No GitHub, edite este README e **arraste o vídeo** para dentro do texto. O GitHub sobe o arquivo e cria o link sozinho.

## Para quem desenvolve

| Comando | O que faz |
|---|---|
| `npm run dev` | Abre o app em modo de desenvolvimento |
| `npm run typecheck` | Confere os tipos do TypeScript |
| `npm run dist` | Gera instalador, portátil e `SHA256SUMS.txt` em `dist/` |
| `npm run icone` | Gera `build/icon.png` a partir de `build/icon.svg` |
| `npm run verificar-segredos` | Procura chaves e senhas esquecidas |

Para criar uma nova fonte de vendas, implemente `FonteDeVendas`
(`src/main/fontes/tipos.ts`) e registre em `src/main/fontes/index.ts`.

**Stack:** Electron, electron-vite, React, Three.js e TypeScript. Fonte Archivo
(via Fontsource). Mapa do [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth).
