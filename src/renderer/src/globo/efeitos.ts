import * as THREE from 'three'

/** Textura de brilho redondo (gerada em código, sem arquivo de imagem). */
export function texturaBrilho(): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.18, 'rgba(255,240,210,0.85)')
  grad.addColorStop(0.45, 'rgba(255,170,60,0.28)')
  grad.addColorStop(1, 'rgba(255,120,20,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const COR_QUENTE = new THREE.Color('#ffb347')
const COR_BRANCA = new THREE.Color('#fff6e6')

const easeIn = (t: number) => t * t * t
const easeOut = (t: number) => 1 - (1 - t) ** 3

/**
 * Um meteoro: voa do espaço até o ponto da venda, explode (clarão + onda de
 * choque + faíscas) e deixa uma marca brilhando por alguns segundos.
 * Tudo em coordenadas locais do globo (gira junto com ele).
 */
export class Meteoro {
  readonly grupo = new THREE.Group()
  private inicio: number
  private readonly duracaoVoo: number
  private readonly alvo: THREE.Vector3
  private readonly origem: THREE.Vector3
  private readonly controle: THREE.Vector3
  private readonly normal: THREE.Vector3

  private rastro: THREE.Points
  private rastroPos: Float32Array
  private cabeca: THREE.Sprite
  private clarao: THREE.Sprite
  private marca: THREE.Sprite
  private anel: THREE.Mesh
  private anel2: THREE.Mesh
  private faiscas: THREE.Points
  private faiscasVel: THREE.Vector3[] = []
  private faiscasPos: Float32Array

  impactou = false
  terminou = false

  private static readonly N_RASTRO = 36
  /** vetores reaproveitados a cada quadro (evita criar lixo para o coletor) */
  private static readonly direcao = new THREE.Vector3()
  private static readonly tmp = new THREE.Vector3()
  private static readonly N_FAISCAS = 46

  constructor(
    direcao: THREE.Vector3,
    agora: number,
    tex: THREE.Texture,
    /** 1 = venda normal; maior = venda grande (meteoro maior) */
    private escala: number,
    /** segundos do espaço até o chão (mais longo quando o globo precisa girar muito) */
    duracaoVoo: number,
    private aoImpactar: () => void
  ) {
    this.inicio = agora
    this.duracaoVoo = duracaoVoo
    this.normal = direcao.clone().normalize()
    this.alvo = this.normal.clone().multiplyScalar(1.004)

    // Vem do espaço, de lado, fazendo uma leve curva
    const lateral = new THREE.Vector3().crossVectors(this.normal, new THREE.Vector3(0, 1, 0))
    if (lateral.lengthSq() < 0.01) lateral.set(1, 0, 0)
    lateral.normalize().applyAxisAngle(this.normal, Math.random() * Math.PI * 2)
    this.origem = this.normal
      .clone()
      .multiplyScalar(2.4)
      .addScaledVector(lateral, 1.2)
    this.controle = this.normal.clone().multiplyScalar(1.7).addScaledVector(lateral, 0.35)

    // Rastro
    this.rastroPos = new Float32Array(Meteoro.N_RASTRO * 3)
    const fade = new Float32Array(Meteoro.N_RASTRO)
    for (let i = 0; i < Meteoro.N_RASTRO; i++) fade[i] = 1 - i / Meteoro.N_RASTRO
    const gRastro = new THREE.BufferGeometry()
    gRastro.setAttribute('position', new THREE.BufferAttribute(this.rastroPos, 3))
    gRastro.setAttribute('aFade', new THREE.BufferAttribute(fade, 1))
    this.rastro = new THREE.Points(
      gRastro,
      new THREE.ShaderMaterial({
        uniforms: { uMapa: { value: tex }, uEscala: { value: escala }, uOpacidade: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute float aFade;
          uniform float uEscala;
          varying float vFade;
          void main() {
            vFade = aFade;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = (14.0 + 34.0 * aFade) * uEscala * (2.4 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMapa;
          uniform float uOpacidade;
          varying float vFade;
          void main() {
            vec4 t = texture2D(uMapa, gl_PointCoord);
            vec3 cor = mix(vec3(1.0, 0.42, 0.1), vec3(1.0, 0.95, 0.85), vFade * vFade);
            gl_FragColor = vec4(cor * t.rgb, t.a * vFade * vFade * uOpacidade);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    )
    this.rastro.frustumCulled = false

    const spriteMat = (cor: THREE.Color) =>
      new THREE.SpriteMaterial({
        map: tex,
        color: cor,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })

    this.cabeca = new THREE.Sprite(spriteMat(COR_BRANCA))
    this.cabeca.scale.setScalar(0.11 * escala)

    this.clarao = new THREE.Sprite(spriteMat(COR_BRANCA))
    this.clarao.position.copy(this.alvo)
    this.clarao.visible = false

    this.marca = new THREE.Sprite(spriteMat(COR_QUENTE))
    this.marca.position.copy(this.normal).multiplyScalar(1.006)
    this.marca.visible = false

    const anelMat = () =>
      new THREE.MeshBasicMaterial({
        color: COR_QUENTE,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      })
    this.anel = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), anelMat())
    this.anel2 = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64), anelMat())
    for (const a of [this.anel, this.anel2]) {
      a.position.copy(this.normal).multiplyScalar(1.006)
      a.lookAt(this.normal.clone().multiplyScalar(2))
      a.visible = false
    }

    // Faíscas
    this.faiscasPos = new Float32Array(Meteoro.N_FAISCAS * 3)
    const gF = new THREE.BufferGeometry()
    gF.setAttribute('position', new THREE.BufferAttribute(this.faiscasPos, 3))
    this.faiscas = new THREE.Points(
      gF,
      new THREE.PointsMaterial({
        map: tex,
        color: COR_QUENTE,
        size: 0.035 * escala,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    )
    this.faiscas.visible = false
    this.faiscas.frustumCulled = false

    this.grupo.add(
      this.rastro,
      this.cabeca,
      this.clarao,
      this.marca,
      this.anel,
      this.anel2,
      this.faiscas
    )
  }

  private pontoNaCurva(t: number, alvo: THREE.Vector3): THREE.Vector3 {
    const u = 1 - t
    return alvo
      .copy(this.origem)
      .multiplyScalar(u * u)
      .addScaledVector(this.controle, 2 * u * t)
      .addScaledVector(this.alvo, t * t)
  }

  atualizar(agora: number, dt: number): void {
    const tVoo = (agora - this.inicio) / this.duracaoVoo
    const tmp = Meteoro.tmp

    if (tVoo < 1) {
      const p = easeIn(Math.max(0, tVoo))
      for (let i = 0; i < Meteoro.N_RASTRO; i++) {
        const s = Math.max(0, p - i * 0.011)
        this.pontoNaCurva(s, tmp).toArray(this.rastroPos, i * 3)
      }
      this.rastro.geometry.attributes.position.needsUpdate = true
      this.pontoNaCurva(p, this.cabeca.position)
      this.cabeca.material.opacity = Math.min(1, tVoo * 4)
      return
    }

    if (!this.impactou) {
      this.impactou = true
      this.cabeca.visible = false
      this.clarao.visible = this.marca.visible = true
      this.anel.visible = this.anel2.visible = this.faiscas.visible = true
      for (let i = 0; i < Meteoro.N_FAISCAS; i++) {
        const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
          .normalize()
          .multiplyScalar(0.35 + Math.random() * 0.6)
          .addScaledVector(this.normal, 0.45 + Math.random() * 0.5)
          .multiplyScalar(this.escala)
        this.faiscasVel.push(v)
        this.alvo.toArray(this.faiscasPos, i * 3)
      }
      this.aoImpactar()
    }

    const tImp = agora - this.inicio - this.duracaoVoo

    // Rastro se dissolve
    ;(this.rastro.material as THREE.ShaderMaterial).uniforms.uOpacidade.value = Math.max(
      0,
      1 - tImp * 2.5
    )
    this.rastro.visible = tImp < 0.4

    // Clarão
    const c = Math.min(1, tImp / 0.6)
    this.clarao.scale.setScalar((0.12 + 0.5 * easeOut(c)) * this.escala)
    this.clarao.material.opacity = 1 - c
    this.clarao.visible = c < 1

    // Ondas de choque
    const a1 = Math.min(1, tImp / 1.3)
    this.anel.scale.setScalar(0.01 + 0.28 * easeOut(a1) * this.escala)
    ;(this.anel.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - a1)
    this.anel.visible = a1 < 1
    const a2 = Math.min(1, Math.max(0, (tImp - 0.15) / 1.8))
    this.anel2.scale.setScalar(0.01 + 0.45 * easeOut(a2) * this.escala)
    ;(this.anel2.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - a2)
    this.anel2.visible = a2 > 0 && a2 < 1

    // Faíscas com "gravidade" puxando para o centro
    const tf = Math.min(1, tImp / 1.1)
    if (tf < 1) {
      for (let i = 0; i < this.faiscasVel.length; i++) {
        const v = this.faiscasVel[i]
        tmp.fromArray(this.faiscasPos, i * 3)
        v.addScaledVector(Meteoro.direcao.copy(tmp).normalize(), -2.2 * dt)
        tmp.addScaledVector(v, dt * 0.6)
        if (tmp.length() < 1.003) tmp.setLength(1.003)
        tmp.toArray(this.faiscasPos, i * 3)
      }
      this.faiscas.geometry.attributes.position.needsUpdate = true
    }
    ;(this.faiscas.material as THREE.PointsMaterial).opacity = 1 - tf
    this.faiscas.visible = tf < 1

    // Marca que fica brilhando onde caiu e some devagar
    const tm = Math.min(1, tImp / 9)
    this.marca.scale.setScalar((0.07 + 0.02 * Math.sin(tImp * 5)) * this.escala)
    this.marca.material.opacity = (1 - tm) * 0.9

    if (tm >= 1) this.terminou = true
  }

  descartar(): void {
    this.grupo.traverse((o) => {
      const m = o as THREE.Mesh
      // Sprites dividem a mesma geometria interna do three.js: não descartar
      if (!(o as THREE.Sprite).isSprite) m.geometry?.dispose()
      const mat = m.material as THREE.Material | undefined
      mat?.dispose()
    })
    this.grupo.removeFromParent()
  }
}
