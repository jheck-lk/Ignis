// Transforma "país + cidade" (o que lojas reais costumam mandar) em
// coordenadas para o meteoro. Ordem: lat/lon recebidos > cidade conhecida >
// centro aproximado do país > Brasil.

import { CIDADES } from './fontes/cidades'

const normalizar = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

/** Centro aproximado (onde mora mais gente) e nome em português. */
const PAISES: Record<string, [string, number, number]> = {
  BR: ['Brasil', -15.8, -47.9], AR: ['Argentina', -34.6, -58.4], CL: ['Chile', -33.4, -70.6],
  UY: ['Uruguai', -34.9, -56.2], PY: ['Paraguai', -25.3, -57.6], BO: ['Bolívia', -16.5, -68.1],
  PE: ['Peru', -12.0, -77.0], EC: ['Equador', -0.2, -78.5], CO: ['Colômbia', 4.7, -74.1],
  VE: ['Venezuela', 10.5, -66.9], MX: ['México', 19.4, -99.1], GT: ['Guatemala', 14.6, -90.5],
  CR: ['Costa Rica', 9.9, -84.1], PA: ['Panamá', 9.0, -79.5], DO: ['República Dominicana', 18.5, -69.9],
  CU: ['Cuba', 23.1, -82.4], PR: ['Porto Rico', 18.4, -66.1], US: ['Estados Unidos', 39.8, -98.6],
  CA: ['Canadá', 45.4, -75.7], PT: ['Portugal', 38.7, -9.1], ES: ['Espanha', 40.4, -3.7],
  FR: ['França', 48.9, 2.4], GB: ['Reino Unido', 51.5, -0.1], IE: ['Irlanda', 53.3, -6.3],
  DE: ['Alemanha', 51.2, 10.4], NL: ['Países Baixos', 52.4, 4.9], BE: ['Bélgica', 50.8, 4.4],
  LU: ['Luxemburgo', 49.6, 6.1], CH: ['Suíça', 47.0, 8.0], AT: ['Áustria', 48.2, 16.4],
  IT: ['Itália', 42.5, 12.5], GR: ['Grécia', 38.0, 23.7], PL: ['Polônia', 52.2, 21.0],
  CZ: ['Tchéquia', 50.1, 14.4], HU: ['Hungria', 47.5, 19.0], RO: ['Romênia', 44.4, 26.1],
  SE: ['Suécia', 59.3, 18.1], NO: ['Noruega', 59.9, 10.8], DK: ['Dinamarca', 55.7, 12.6],
  FI: ['Finlândia', 60.2, 24.9], UA: ['Ucrânia', 50.4, 30.5], RU: ['Rússia', 55.8, 37.6],
  TR: ['Turquia', 41.0, 29.0], IL: ['Israel', 32.1, 34.8], AE: ['Emirados Árabes', 25.2, 55.3],
  SA: ['Arábia Saudita', 24.7, 46.7], QA: ['Catar', 25.3, 51.5], EG: ['Egito', 30.0, 31.2],
  MA: ['Marrocos', 33.6, -7.6], NG: ['Nigéria', 6.5, 3.4], GH: ['Gana', 5.6, -0.2],
  KE: ['Quênia', -1.3, 36.8], ZA: ['África do Sul', -26.2, 28.0], AO: ['Angola', -8.8, 13.2],
  MZ: ['Moçambique', -25.97, 32.6], CV: ['Cabo Verde', 14.9, -23.5], IN: ['Índia', 19.1, 72.9],
  PK: ['Paquistão', 24.9, 67.0], CN: ['China', 31.2, 121.5], HK: ['Hong Kong', 22.3, 114.2],
  TW: ['Taiwan', 25.0, 121.6], JP: ['Japão', 35.7, 139.7], KR: ['Coreia do Sul', 37.6, 127.0],
  SG: ['Singapura', 1.35, 103.8], MY: ['Malásia', 3.1, 101.7], TH: ['Tailândia', 13.8, 100.5],
  VN: ['Vietnã', 10.8, 106.7], PH: ['Filipinas', 14.6, 121.0], ID: ['Indonésia', -6.2, 106.8],
  AU: ['Austrália', -33.9, 151.2], NZ: ['Nova Zelândia', -36.8, 174.8]
}

export interface Local {
  pais: string
  paisNome: string
  cidade: string
  lat: number
  lon: number
}

export function localizar(entrada: {
  pais?: string | null
  cidade?: string | null
  lat?: number | null
  lon?: number | null
}): Local {
  const pais = (entrada.pais ?? 'BR').toUpperCase().slice(0, 2)
  const infoPais = PAISES[pais]
  const paisNome = infoPais?.[0] ?? pais
  const cidade = entrada.cidade?.trim() || ''

  if (typeof entrada.lat === 'number' && typeof entrada.lon === 'number') {
    return { pais, paisNome, cidade, lat: entrada.lat, lon: entrada.lon }
  }
  if (cidade) {
    const alvo = normalizar(cidade)
    const c = CIDADES.find((x) => normalizar(x.cidade) === alvo && x.pais === pais)
    if (c) {
      return { pais, paisNome, cidade: c.cidade, lat: c.lat + (Math.random() - 0.5) * 0.4, lon: c.lon + (Math.random() - 0.5) * 0.4 }
    }
  }
  if (infoPais) {
    // espalha um pouco para vendas do mesmo país não caírem no mesmo pixel
    return {
      pais,
      paisNome,
      cidade,
      lat: infoPais[1] + (Math.random() - 0.5) * 2,
      lon: infoPais[2] + (Math.random() - 0.5) * 2
    }
  }
  const br = PAISES.BR
  return { pais: 'BR', paisNome: br[0], cidade, lat: br[1], lon: br[2] }
}
