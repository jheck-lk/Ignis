import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Pedido } from '../shared/tipos'

/**
 * Guarda os pedidos em arquivos JSON Lines, um por dia e por fonte:
 *   dados/vendas/<fonte>/AAAA-MM-DD.jsonl
 * Simples, legível e sem dependência nativa (bom para rodar do pendrive).
 */
export class Armazenamento {
  constructor(
    private pastaDados: string,
    private fonte: string
  ) {}

  private arquivoDoDia(dia: Date): string {
    const pasta = join(this.pastaDados, 'vendas', this.fonte)
    mkdirSync(pasta, { recursive: true })
    const y = dia.getFullYear()
    const m = String(dia.getMonth() + 1).padStart(2, '0')
    const d = String(dia.getDate()).padStart(2, '0')
    return join(pasta, `${y}-${m}-${d}.jsonl`)
  }

  ler(dia: Date): Pedido[] {
    const arq = this.arquivoDoDia(dia)
    if (!existsSync(arq)) return []
    const pedidos: Pedido[] = []
    for (const linha of readFileSync(arq, 'utf8').split('\n')) {
      if (!linha.trim()) continue
      try {
        pedidos.push(JSON.parse(linha))
      } catch {
        // linha corrompida (ex.: pendrive removido no meio da escrita) — ignora
      }
    }
    return pedidos
  }

  salvar(p: Pedido): void {
    appendFileSync(this.arquivoDoDia(new Date(p.criadoEm)), JSON.stringify(p) + '\n')
  }

  salvarVarios(dia: Date, pedidos: Pedido[]): void {
    if (!pedidos.length) return
    writeFileSync(
      this.arquivoDoDia(dia),
      pedidos.map((p) => JSON.stringify(p)).join('\n') + '\n',
      { flag: 'a' }
    )
  }

  /** Dias que têm vendas salvas, do mais recente para o mais antigo ("AAAA-MM-DD"). */
  listarDias(): string[] {
    const pasta = join(this.pastaDados, 'vendas', this.fonte)
    if (!existsSync(pasta)) return []
    return readdirSync(pasta)
      .map((f) => /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f)?.[1])
      .filter((d): d is string => !!d)
      .sort()
      .reverse()
  }

  /**
   * Lê um dia pela chave "AAAA-MM-DD". A chave é validada com rigor: como ela
   * vem da tela, isso impede pedir arquivos fora da pasta de vendas.
   */
  lerChave(chave: string): Pedido[] {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(chave)
    if (!m) return []
    return this.ler(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  }

  /** Salva pedidos de datas variadas (ex.: importados), cada um no arquivo do seu dia. */
  salvarEspalhados(pedidos: Pedido[]): void {
    const porDia = new Map<string, Pedido[]>()
    for (const p of pedidos) {
      const arq = this.arquivoDoDia(new Date(p.criadoEm))
      porDia.set(arq, [...(porDia.get(arq) ?? []), p])
    }
    for (const [arq, lista] of porDia) {
      appendFileSync(arq, lista.map((p) => JSON.stringify(p)).join('\n') + '\n')
    }
  }
}
