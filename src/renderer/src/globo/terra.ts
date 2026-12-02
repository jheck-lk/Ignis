// Gera os "pontinhos" dos continentes a partir do mapa do Natural Earth
// (pacote world-atlas, embutido no app — funciona offline).
//
// Técnica: desenha os países num canvas em projeção equirretangular, cada país
// com uma cor que codifica seu índice. Depois espalha pontos uniformemente na
// esfera (espiral de Fibonacci) e consulta o pixel de cada um: se tem país, vira
// pontinho e guarda o índice do país (usado para acender o país no impacto).

import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import paisesTopo from 'world-atlas/countries-110m.json'

const LARGURA = 2048
const ALTURA = 1024

export interface MapaTerra {
  /** posições xyz (raio 1) dos pontos de terra */
  posicoes: Float32Array
  /** índice do país de cada ponto (0 = desconhecido) */
  paises: Float32Array
  /** descobre o índice do país numa coordenada (0 = mar) */
  paisEm(lat: number, lon: number): number
}

/** Converte lat/lon (graus) para um ponto na esfera de raio r. lon 0 fica de frente para +Z. */
export function latLonParaVetor(lat: number, lon: number, r = 1): [number, number, number] {
  const la = (lat * Math.PI) / 180
  const lo = (lon * Math.PI) / 180
  return [r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)]
}

type Anel = [number, number][]

function desenharAnel(ctx: CanvasRenderingContext2D, anel: Anel): void {
  // "Desenrola" a longitude para o anel ficar contínuo mesmo cruzando o antimeridiano
  const pts: [number, number][] = []
  let lonAnt = anel[0][0]
  let desloc = 0
  for (const [lon, lat] of anel) {
    const d = lon - lonAnt
    if (d > 180) desloc -= 360
    else if (d < -180) desloc += 360
    lonAnt = lon
    pts.push([lon + desloc, lat])
  }
  // Anel que dá a volta no globo (Antártida): fecha passando pelo polo
  const voltaCompleta = Math.abs(pts[pts.length - 1][0] - pts[0][0]) > 300
  if (voltaCompleta) {
    const ultimo = pts[pts.length - 1][0]
    const polo = pts[0][1] < 0 ? -90 : 90
    pts.push([ultimo, polo], [pts[0][0], polo])
  }
  for (const k of [-360, 0, 360]) {
    ctx.moveTo(((pts[0][0] + k + 180) / 360) * LARGURA, ((90 - pts[0][1]) / 180) * ALTURA)
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(((pts[i][0] + k + 180) / 360) * LARGURA, ((90 - pts[i][1]) / 180) * ALTURA)
    }
    ctx.closePath()
  }
}

export function gerarMapaTerra(totalAmostras = 140_000): MapaTerra {
  const canvas = document.createElement('canvas')
  canvas.width = LARGURA
  canvas.height = ALTURA
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = false

  const topo = paisesTopo as unknown as Topology<{ countries: GeometryCollection }>
  const geo = feature(topo, topo.objects.countries)

  geo.features.forEach((f, i) => {
    const idx = i + 1
    ctx.fillStyle = `rgb(${idx & 255}, ${(idx >> 8) & 255}, 0)`
    ctx.beginPath()
    const g = f.geometry
    if (!g) return
    const poligonos =
      g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
    for (const poli of poligonos) for (const anel of poli) desenharAnel(ctx, anel as Anel)
    ctx.fill('evenodd')
  })

  const pixels = ctx.getImageData(0, 0, LARGURA, ALTURA).data
  const paisEm = (lat: number, lon: number): number => {
    const x = Math.min(LARGURA - 1, Math.max(0, Math.floor(((lon + 180) / 360) * LARGURA)))
    const y = Math.min(ALTURA - 1, Math.max(0, Math.floor(((90 - lat) / 180) * ALTURA)))
    const o = (y * LARGURA + x) * 4
    if (pixels[o + 3] < 250) return 0
    return pixels[o] + pixels[o + 1] * 256
  }

  const posicoes: number[] = []
  const paises: number[] = []
  const ouro = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < totalAmostras; i++) {
    const y = 1 - (i / (totalAmostras - 1)) * 2
    const theta = ouro * i
    const lat = (Math.asin(y) * 180) / Math.PI
    let lon = ((theta * 180) / Math.PI) % 360
    if (lon > 180) lon -= 360
    const p = paisEm(lat, lon)
    if (!p) continue
    posicoes.push(...latLonParaVetor(lat, lon, 1.003))
    paises.push(p)
  }

  return {
    posicoes: new Float32Array(posicoes),
    paises: new Float32Array(paises),
    paisEm
  }
}
