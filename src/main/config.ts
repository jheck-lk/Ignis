import { safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { CONFIG_PADRAO, type Configuracao } from '../shared/config'

const numeroEntre = (v: unknown, min: number, max: number, padrao: number): number => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : padrao
}
const objeto = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}

/**
 * Transforma qualquer coisa (vinda da tela ou do arquivo) numa configuração
 * válida: tipos certos, números dentro dos limites, textos curtos e limpos.
 */
export function sanitizarConfig(entrada: unknown): Configuracao {
  const e = objeto(entrada)
  const sim = objeto(e.simulador)
  const wh = objeto(e.webhook)
  const st = objeto(e.stripe)
  const P = CONFIG_PADRAO
  const fonte = (['simulador', 'webhook', 'stripe'] as const).find((f) => f === e.fonte) ?? P.fonte
  const qualidade = (['leve', 'normal'] as const).find((q) => q === e.qualidade) ?? P.qualidade
  // nome: só texto visível, sem caracteres de controle, até 40 letras
  const nome = typeof e.nomePainel === 'string' ? e.nomePainel.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) : P.nomePainel
  // token: só letras/números (vai em cabeçalho HTTP), 16 a 128 caracteres
  const token = typeof wh.token === 'string' && /^[A-Za-z0-9_-]{16,128}$/.test(wh.token) ? wh.token : ''
  return {
    nomePainel: nome,
    fonte,
    qualidade,
    passoMarco: numeroEntre(e.passoMarco, 100, 100_000_000, P.passoMarco),
    simulador: { vendasPorMinuto: numeroEntre(sim.vendasPorMinuto, 1, 60, P.simulador.vendasPorMinuto) },
    webhook: { porta: numeroEntre(wh.porta, 1024, 65535, P.webhook.porta), token },
    stripe: { intervaloSeg: numeroEntre(st.intervaloSeg, 5, 300, P.stripe.intervaloSeg) }
  }
}

/**
 * Configuração em dados/config.json e segredos em dados/segredos.json.
 * Os segredos são criptografados com o cofre do Windows (DPAPI, via
 * safeStorage do Electron): só abrem no mesmo usuário do mesmo computador.
 * Em outro computador é preciso digitar a chave de novo — é de propósito.
 */
export class Configuracoes {
  private arqConfig: string
  private arqSegredos: string

  constructor(pastaDados: string) {
    this.arqConfig = join(pastaDados, 'config.json')
    this.arqSegredos = join(pastaDados, 'segredos.json')
  }

  ler(): Configuracao {
    let salva: Partial<Configuracao> = {}
    try {
      // remove o BOM que o Bloco de Notas/PowerShell às vezes coloca no início
      if (existsSync(this.arqConfig)) {
        salva = JSON.parse(readFileSync(this.arqConfig, 'utf8').replace(/^﻿/, ''))
      }
    } catch {
      // arquivo corrompido: volta ao padrão
    }
    // também valida o arquivo (alguém pode ter editado à mão)
    const c = sanitizarConfig(salva)
    if (!c.webhook.token) {
      // 24 bytes aleatórios = 48 caracteres: impossível de adivinhar
      c.webhook.token = randomBytes(24).toString('hex')
      this.salvar(c)
    }
    return c
  }

  salvar(c: Configuracao): void {
    writeFileSync(this.arqConfig, JSON.stringify(c, null, 2))
  }

  podeGuardarSegredo(): boolean {
    return safeStorage.isEncryptionAvailable()
  }

  private lerSegredos(): Record<string, string> {
    try {
      return existsSync(this.arqSegredos) ? JSON.parse(readFileSync(this.arqSegredos, 'utf8')) : {}
    } catch {
      return {}
    }
  }

  lerSegredo(nome: string): string | null {
    const s = this.lerSegredos()[nome]
    if (!s) return null
    try {
      return safeStorage.decryptString(Buffer.from(s, 'base64'))
    } catch {
      return null // criptografado em outro computador/usuário
    }
  }

  guardarSegredo(nome: string, valor: string | null): void {
    const s = this.lerSegredos()
    if (valor === null) delete s[nome]
    else s[nome] = safeStorage.encryptString(valor).toString('base64')
    writeFileSync(this.arqSegredos, JSON.stringify(s, null, 2))
  }
}
