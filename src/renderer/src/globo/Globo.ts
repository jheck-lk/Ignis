import * as THREE from 'three'
import { gerarMapaTerra, latLonParaVetor, type MapaTerra } from './terra'
import { Meteoro, texturaBrilho } from './efeitos'

const MAX_IMPACTOS = 8

/** Leve: para notebooks com placa de vídeo integrada. Normal: PCs mais fortes. */
const PERFIS = {
  leve: { fps: 30, amostras: 80_000, densidade: 1, antialias: false },
  normal: { fps: 60, amostras: 140_000, densidade: 2, antialias: true }
} as const
export type QualidadeGlobo = keyof typeof PERFIS

/** segundos do meteoro, do espaço até o chão */
const DURACAO_VOO = 1.2
/** distância da nebulosa atrás da câmera */
const PROF_NEBULOSA = 95
/** "rigidez" da mola do giro: maior = chega mais rápido (4,2 ≈ 1,1 s) */
const RIGIDEZ_GIRO = 4.2

interface AlvoNaFila {
  dir: THREE.Vector3
  lat: number
  lon: number
  /** hora marcada do impacto (segundos do relógio do globo) */
  impacto: number
}

/**
 * A cena 3D: globo de pontinhos, atmosfera, estrelas e meteoros.
 * Não depende de React — o componente só cria e chama `lancarMeteoro`.
 */
export class Globo {
  private renderer: THREE.WebGLRenderer
  private cena = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200)
  private terra = new THREE.Group()
  /** fundo: nebulosa + estrelas, preso à câmera */
  private ceu = new THREE.Group()
  private nebulosa: THREE.Mesh | null = null
  private estrelas: THREE.Points | null = null
  private relogio = new THREE.Timer()
  private mapa: MapaTerra
  private tex = texturaBrilho()
  private meteoros: Meteoro[] = []
  private uniformsPontos: Record<string, THREE.IUniform>
  private proximoSlot = 0
  private quadro = 0
  private observador: ResizeObserver

  // Rotação: gira sozinho e, quando cai uma venda, vira suavemente para ela
  private rotY = -0.8
  private rotX = 0.3
  private alvoY: number | null = null
  private alvoX = 0.3
  private velY = 0
  private velX = 0
  /** até quando o globo fica parado mostrando a última venda */
  private pausaAte = 0
  /** impactos com hora marcada, em ordem (o globo mira no primeiro) */
  private fila: AlvoNaFila[] = []
  private alvoAtual: AlvoNaFila | null = null
  private ultimoImpactoMarcado = -100
  private ultimaDirecao: THREE.Vector3 | null = null

  private fpsMaximo: number

  constructor(
    private container: HTMLElement,
    qualidade: QualidadeGlobo = 'leve'
  ) {
    const perfil = PERFIS[qualidade]
    this.fpsMaximo = perfil.fps
    this.renderer = new THREE.WebGLRenderer({
      antialias: perfil.antialias,
      alpha: false,
      powerPreference: 'high-performance'
    })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, perfil.densidade))
    this.renderer.setClearColor('#05070d')
    container.appendChild(this.renderer.domElement)

    this.camera.position.set(0, 0, 4.6)
    this.cena.add(this.terra)

    this.mapa = gerarMapaTerra(perfil.amostras)
    this.uniformsPontos = this.criarPontos()
    this.criarEsfera()
    this.criarAtmosfera()
    this.criarCeu()

    this.observador = new ResizeObserver(() => this.redimensionar())
    this.observador.observe(container)
    this.redimensionar()
    this.renderer.setAnimationLoop(() => this.animar())
  }

  private criarPontos(): Record<string, THREE.IUniform> {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.mapa.posicoes, 3))
    g.setAttribute('aPais', new THREE.BufferAttribute(this.mapa.paises, 1))
    const aleat = new Float32Array(this.mapa.paises.length)
    for (let i = 0; i < aleat.length; i++) aleat[i] = Math.random()
    g.setAttribute('aAleat', new THREE.BufferAttribute(aleat, 1))

    const uniforms = {
      uTempo: { value: 0 },
      uEscalaPx: { value: 1 },
      uImpactos: { value: Array.from({ length: MAX_IMPACTOS }, () => new THREE.Vector4(0, 0, 0, -100)) },
      uPaises: { value: Array.from({ length: MAX_IMPACTOS }, () => new THREE.Vector2(-1, -100)) }
    }

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        #define MAX ${MAX_IMPACTOS}
        attribute float aPais;
        attribute float aAleat;
        uniform float uTempo;
        uniform float uEscalaPx;
        uniform vec4 uImpactos[MAX];
        uniform vec2 uPaises[MAX];
        varying vec3 vCor;
        varying float vAlfa;

        void main() {
          vec3 n = normalize(position);
          float brilho = 0.0;
          float pais = 0.0;
          for (int i = 0; i < MAX; i++) {
            float idade = uTempo - uImpactos[i].w;
            if (idade >= 0.0 && idade < 4.0) {
              float d = acos(clamp(dot(n, uImpactos[i].xyz), -1.0, 1.0));
              float frente = idade * 0.32;
              float onda = exp(-pow((d - frente) / 0.025, 2.0)) * (1.0 - idade / 4.0);
              float perto = exp(-d * d / 0.0015) * exp(-idade * 0.9);
              brilho += onda * 0.9 + perto * 1.6;
            }
            float ip = uTempo - uPaises[i].y;
            if (abs(aPais - uPaises[i].x) < 0.5 && ip >= 0.0 && ip < 7.0) {
              pais = max(pais, exp(-ip * 0.45) * (0.55 + 0.45 * smoothstep(0.0, 0.25, ip)));
            }
          }
          float pisca = 0.82 + 0.18 * sin(uTempo * (0.6 + aAleat * 1.4) + aAleat * 40.0);

          vec3 base = vec3(0.36, 0.43, 0.6) * pisca;
          vec3 quente = vec3(1.0, 0.68, 0.26);
          float calor = clamp(brilho + pais * 0.85, 0.0, 1.6);
          vCor = mix(base, quente, clamp(calor, 0.0, 1.0)) + quente * max(0.0, calor - 1.0) * 0.6;

          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 normalVista = normalize(normalMatrix * n);
          float face = dot(normalVista, normalize(-mv.xyz));
          vAlfa = smoothstep(-0.05, 0.4, face) * (0.75 + 0.25 * pisca);

          gl_PointSize = (2.1 + calor * 1.8) * uEscalaPx * (4.6 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCor;
        varying float vAlfa;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          if (r > 0.5) discard;
          gl_FragColor = vec4(vCor, vAlfa * smoothstep(0.5, 0.25, r));
        }`
    })
    this.terra.add(new THREE.Points(g, mat))
    return uniforms
  }

  private criarEsfera(): void {
    const mat = new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          float f = 1.0 - max(dot(vN, vV), 0.0);
          vec3 cor = mix(vec3(0.02, 0.03, 0.06), vec3(0.09, 0.13, 0.24), pow(f, 2.2));
          // luz suave vindo de cima/esquerda
          cor += vec3(0.03, 0.04, 0.07) * max(dot(vN, normalize(vec3(-0.5, 0.6, 0.6))), 0.0);
          gl_FragColor = vec4(cor, 1.0);
        }`
    })
    this.terra.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), mat))
  }

  private criarAtmosfera(): void {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV;
        void main() {
          float i = pow(clamp(0.72 + dot(vN, vV), 0.0, 1.0), 5.0);
          gl_FragColor = vec4(vec3(0.35, 0.5, 1.0) * i, i);
        }`
    })
    // A atmosfera não gira com a Terra
    this.cena.add(new THREE.Mesh(new THREE.SphereGeometry(1.16, 64, 48), mat))
  }

  /**
   * Céu, preso atrás da câmera (sempre enquadrado, em qualquer tela):
   * - nebulosa discreta desenhada uma vez num canvas, deslizando bem devagar;
   * - estrelas de tamanhos e brilhos variados que cintilam e giram quase nada.
   * Custo: um retângulo texturizado e ~1.400 pontos — praticamente nada.
   */
  private criarCeu(): void {
    this.cena.add(this.camera)
    this.camera.add(this.ceu)

    this.nebulosa = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.materialNebulosa())
    this.nebulosa.position.z = -PROF_NEBULOSA
    this.nebulosa.renderOrder = -2
    this.ceu.add(this.nebulosa)

    const n = 1400
    const pos = new Float32Array(n * 3)
    const tam = new Float32Array(n)
    const fase = new Float32Array(n)
    const cor = new Float32Array(n * 3)
    const fria = new THREE.Color('#b9c8ff')
    const neutra = new THREE.Color('#e8eeff')
    const quente = new THREE.Color('#ffe2c0')
    for (let i = 0; i < n; i++) {
      // num disco atrás do globo, largo o bastante para cobrir telas bem largas
      const prof = 70 + Math.random() * 20
      const ang = Math.random() * Math.PI * 2
      const raio = Math.sqrt(Math.random()) * 0.75 * prof
      pos[i * 3] = Math.cos(ang) * raio
      pos[i * 3 + 1] = Math.sin(ang) * raio
      pos[i * 3 + 2] = -prof
      // a maioria é minúscula; poucas são grandes e brilhantes
      const r = Math.random()
      tam[i] = r < 0.85 ? 0.6 + Math.random() * 0.8 : r < 0.98 ? 1.4 + Math.random() * 1.2 : 2.6 + Math.random() * 1.6
      fase[i] = Math.random() * 100
      const c = Math.random()
      ;(c < 0.55 ? neutra : c < 0.85 ? fria : quente).toArray(cor, i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aTamanho', new THREE.BufferAttribute(tam, 1))
    g.setAttribute('aFase', new THREE.BufferAttribute(fase, 1))
    g.setAttribute('aCor', new THREE.BufferAttribute(cor, 3))
    const estrelas = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uTempo: this.uniformsPontos.uTempo, uEscalaPx: this.uniformsPontos.uEscalaPx },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aTamanho;
          attribute float aFase;
          attribute vec3 aCor;
          uniform float uTempo;
          uniform float uEscalaPx;
          varying vec3 vCor;
          varying float vBrilho;
          void main() {
            // cintilar lento e diferente para cada estrela
            float cint = 0.65 + 0.35 * sin(uTempo * (0.4 + fract(aFase) * 1.1) + aFase);
            vBrilho = cint * min(1.0, 0.45 + 0.22 * aTamanho);
            vCor = aCor;
            gl_PointSize = (1.2 + aTamanho * 1.5) * uEscalaPx;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vCor;
          varying float vBrilho;
          void main() {
            float r = length(gl_PointCoord - 0.5);
            // núcleo firme + halo suave (estrela, não borrão)
            float a = smoothstep(0.5, 0.15, r) * 0.55 + smoothstep(0.2, 0.0, r) * 0.45;
            // (mistura aditiva já multiplica pela transparência: não aplicar o brilho duas vezes)
            gl_FragColor = vec4(vCor * vBrilho, a);
          }`
      })
    )
    estrelas.renderOrder = -1
    this.estrelas = estrelas
    this.ceu.add(estrelas)
  }

  /** Nebulosa: manchas de luz bem fracas num canvas equirretangular (emenda sem costura). */
  private materialNebulosa(): THREE.MeshBasicMaterial {
    const L = 1024
    const A = 512
    const c = document.createElement('canvas')
    c.width = L
    c.height = A
    const g = c.getContext('2d')!
    g.fillStyle = '#000'
    g.fillRect(0, 0, L, A)
    g.globalCompositeOperation = 'lighter'
    const mancha = (x: number, y: number, raio: number, rgb: string, alfa: number) => {
      for (const dx of [-L, 0, L]) {
        const grad = g.createRadialGradient(x + dx, y, 0, x + dx, y, raio)
        grad.addColorStop(0, `rgba(${rgb},${alfa})`)
        grad.addColorStop(0.45, `rgba(${rgb},${alfa * 0.45})`)
        grad.addColorStop(1, `rgba(${rgb},0)`)
        g.fillStyle = grad
        g.fillRect(x + dx - raio, y - raio, raio * 2, raio * 2)
      }
    }
    // Uma "faixa" (como a Via Láctea) feita de aglomerados soltos, com
    // buracos entre eles — não uma névoa uniforme
    for (let i = 0; i < 22; i++) {
      const t = Math.random()
      const x = t * L
      const y = A * 0.5 + Math.sin(t * Math.PI * 2) * A * 0.16 + (Math.random() - 0.5) * 40
      const tom = Math.random() < 0.6 ? '60,85,175' : '105,60,165'
      mancha(x, y, 30 + Math.random() * 60, tom, 0.1 + Math.random() * 0.08)
      // núcleo mais claro em alguns
      if (Math.random() < 0.35) mancha(x, y, 12 + Math.random() * 18, '150,170,230', 0.08)
    }
    // poucas nuvens grandes, fraquinhas
    const tons = ['35,60,140', '80,45,140', '25,90,120']
    for (let i = 0; i < 5; i++) {
      mancha(Math.random() * L, A * (0.25 + Math.random() * 0.5), 110 + Math.random() * 120, tons[i % tons.length], 0.06)
    }
    // Ruído fino: quebra os "degraus" de cor que aparecem em gradientes escuros
    const img = g.getImageData(0, 0, L, A)
    const px = img.data
    for (let i = 0; i < px.length; i += 4) {
      const ruido = (Math.random() - 0.5) * 3
      px[i] = Math.max(0, px[i] + ruido)
      px[i + 1] = Math.max(0, px[i + 1] + ruido)
      px[i + 2] = Math.max(0, px[i + 2] + ruido)
    }
    g.putImageData(img, 0, 0)

    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.wrapS = THREE.RepeatWrapping
    tex.repeat.x = 0.6 // mostra ~60% da largura: a faixa cruza a tela na diagonal
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  }

  /**
   * Lança um meteoro na coordenada da venda. `forca` ~1 para vendas normais.
   *
   * Para o globo conseguir mostrar todos, os impactos entram numa fila com hora
   * marcada: o próximo só cai depois de um intervalo que cresce com a distância
   * até o anterior (do outro lado do mundo = mais tempo para girar). O globo
   * sempre mira no próximo da fila. `seguir = false` (chuva de comemoração)
   * cai na hora, sem fila e sem mexer no globo.
   */
  lancarMeteoro(lat: number, lon: number, forca = 1, aoImpactar?: () => void, seguir = true): void {
    const agora = this.relogio.getElapsed()
    const dir = new THREE.Vector3(...latLonParaVetor(lat, lon))
    const pais = this.mapa.paisEm(lat, lon)

    if (!seguir) {
      this.criarMeteoro(dir, pais, agora, forca, aoImpactar)
      return
    }

    let impacto = agora + DURACAO_VOO
    if (this.ultimaDirecao) {
      const intervalo = 0.45 + 1.5 * (this.ultimaDirecao.angleTo(dir) / Math.PI)
      impacto = Math.max(impacto, this.ultimoImpactoMarcado + intervalo)
    }
    // Fila longa demais (rajada enorme): não atrasa mais, cai como der
    if (impacto - agora > 8) impacto = agora + DURACAO_VOO
    this.ultimoImpactoMarcado = Math.max(this.ultimoImpactoMarcado, impacto)
    this.ultimaDirecao = dir

    this.fila.push({ dir, lat, lon, impacto })
    this.fila.sort((a, b) => a.impacto - b.impacto)

    const espera = impacto - DURACAO_VOO - agora
    const lancar = () => this.criarMeteoro(dir, pais, this.relogio.getElapsed(), forca, aoImpactar)
    if (espera > 0.02) setTimeout(lancar, espera * 1000)
    else lancar()
  }

  private criarMeteoro(
    dir: THREE.Vector3,
    pais: number,
    agora: number,
    forca: number,
    aoImpactar?: () => void
  ): void {
    const m = new Meteoro(dir, agora, this.tex, forca, DURACAO_VOO, () => {
      const t = this.relogio.getElapsed()
      const slot = this.proximoSlot++ % MAX_IMPACTOS
      this.uniformsPontos.uImpactos.value[slot].set(dir.x, dir.y, dir.z, t)
      this.uniformsPontos.uPaises.value[slot].set(pais || -1, t)
      aoImpactar?.()
    })
    this.terra.add(m.grupo)
    this.meteoros.push(m)
  }

  /** Mira o globo no próximo impacto da fila. */
  private mirarNoProximo(agora: number): void {
    // tira da fila o que já caiu (segura um instante depois do impacto)
    while (this.fila.length && this.fila[0].impacto < agora - 0.15) this.fila.shift()
    const proximo = this.fila[0]
    if (!proximo || proximo === this.alvoAtual) return
    this.alvoAtual = proximo
    let delta = (-(proximo.lon * Math.PI) / 180 - this.rotY) % (Math.PI * 2)
    if (delta > Math.PI) delta -= Math.PI * 2
    if (delta < -Math.PI) delta += Math.PI * 2
    this.alvoY = this.rotY + delta
    this.alvoX = THREE.MathUtils.clamp(((proximo.lat * Math.PI) / 180) * 0.8, -0.6, 0.7)
    this.pausaAte = proximo.impacto + 2.5
  }

  private redimensionar(): void {
    const w = this.container.clientWidth
    const h = this.container.clientHeight
    if (!w || !h) return
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    // Globo ocupa ~78% da altura (ou cabe na largura em telas estreitas)
    const fovV = THREE.MathUtils.degToRad(this.camera.fov)
    const raioVisivel = 1.16
    const distAltura = raioVisivel / Math.tan(fovV / 2) / 0.8
    const fovH = 2 * Math.atan(Math.tan(fovV / 2) * this.camera.aspect)
    const distLargura = raioVisivel / Math.tan(fovH / 2) / 0.42
    this.camera.position.z = Math.max(distAltura, distLargura)
    this.camera.updateProjectionMatrix()
    // nebulosa cobre a tela inteira, com folga
    if (this.nebulosa) {
      const alt = 2 * PROF_NEBULOSA * Math.tan(fovV / 2) * 1.05
      this.nebulosa.scale.set(alt * this.camera.aspect * 1.05, alt, 1)
    }
    this.uniformsPontos.uEscalaPx.value = (this.renderer.getPixelRatio() * h) / 900
  }

  private ultimoQuadroMs = 0

  private animar(): void {
    // Limita os quadros por segundo (30 no modo leve: metade do trabalho)
    const agoraMs = performance.now()
    if (agoraMs - this.ultimoQuadroMs < 1000 / this.fpsMaximo - 2) return
    this.ultimoQuadroMs = agoraMs

    this.relogio.update()
    const dt = Math.min(0.05, this.relogio.getDelta())
    const agora = this.relogio.getElapsed()
    this.quadro++

    this.mirarNoProximo(agora)
    // Giro como uma câmera de verdade: mola "criticamente amortecida". Parte da
    // velocidade que já tinha, acelera, e desacelera chegando no alvo sem
    // passar do ponto (~95% do caminho em ~1,1 s). Nada de arrancada seca.
    const w = RIGIDEZ_GIRO
    if (this.alvoY !== null) {
      this.velY += (w * w * (this.alvoY - this.rotY) - 2 * w * this.velY) * dt
      if (Math.abs(this.alvoY - this.rotY) < 0.003 && Math.abs(this.velY) < 0.02) this.alvoY = null
    } else {
      // sem venda recente: volta devagar ao giro lento e contínuo
      const vAlvo = agora > this.pausaAte ? -0.045 : 0
      this.velY += (vAlvo - this.velY) * (1 - Math.exp(-dt * 1.5))
    }
    this.rotY += this.velY * dt
    this.velX += (w * w * (this.alvoX - this.rotX) - 2 * w * this.velX) * dt
    this.rotX += this.velX * dt
    this.terra.rotation.set(this.rotX, this.rotY, 0)

    this.uniformsPontos.uTempo.value = agora
    // céu vivo, mas quase parado: nebulosa desliza e estrelas giram bem devagar
    if (this.nebulosa) (this.nebulosa.material as THREE.MeshBasicMaterial).map!.offset.x = agora * 0.0012
    if (this.estrelas) this.estrelas.rotation.z = agora * 0.0025

    for (const m of this.meteoros) m.atualizar(agora, dt)
    if (this.quadro % 30 === 0) {
      this.meteoros = this.meteoros.filter((m) => {
        if (m.terminou) m.descartar()
        return !m.terminou
      })
    }

    this.renderer.render(this.cena, this.camera)
  }

  destruir(): void {
    this.renderer.setAnimationLoop(null)
    this.observador.disconnect()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}
