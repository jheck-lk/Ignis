// Sons sintetizados na hora (Web Audio) — nenhum arquivo de áudio.

let ctx: AudioContext | null = null
let mudo = localStorage.getItem('ignis.mudo') === '1'

function audio(): AudioContext {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

export function estaMudo(): boolean {
  return mudo
}

export function alternarMudo(): boolean {
  mudo = !mudo
  localStorage.setItem('ignis.mudo', mudo ? '1' : '0')
  return mudo
}

function ruido(a: AudioContext, segundos: number): AudioBuffer {
  const b = a.createBuffer(1, Math.floor(a.sampleRate * segundos), a.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}

/** Zumbido do meteoro caindo (dura ~ o voo) */
export function somVoo(duracao = 1.15, forca = 1): void {
  if (mudo) return
  const a = audio()
  const t = a.currentTime
  const src = a.createBufferSource()
  src.buffer = ruido(a, duracao)
  const filtro = a.createBiquadFilter()
  filtro.type = 'bandpass'
  filtro.Q.value = 1.2
  filtro.frequency.setValueAtTime(3200, t)
  filtro.frequency.exponentialRampToValueAtTime(350, t + duracao)
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.05 * forca, t + duracao * 0.9)
  g.gain.exponentialRampToValueAtTime(0.0001, t + duracao)
  src.connect(filtro).connect(g).connect(a.destination)
  src.start(t)
}

/** Pancada grave do impacto + brilho de "venda" */
export function somImpacto(forca = 1): void {
  if (mudo) return
  const a = audio()
  const t = a.currentTime

  const osc = a.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(120, t)
  osc.frequency.exponentialRampToValueAtTime(38, t + 0.45)
  const g = a.createGain()
  g.gain.setValueAtTime(0.32 * forca, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
  osc.connect(g).connect(a.destination)
  osc.start(t)
  osc.stop(t + 0.65)

  for (const [freq, atraso] of [
    [1318.5, 0.04],
    [1975.5, 0.11]
  ]) {
    const o = a.createOscillator()
    o.type = 'triangle'
    o.frequency.value = freq
    const gg = a.createGain()
    gg.gain.setValueAtTime(0.0001, t + atraso)
    gg.gain.exponentialRampToValueAtTime(0.045, t + atraso + 0.01)
    gg.gain.exponentialRampToValueAtTime(0.0001, t + atraso + 0.5)
    o.connect(gg).connect(a.destination)
    o.start(t + atraso)
    o.stop(t + atraso + 0.55)
  }
}
