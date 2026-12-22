import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mulberry32 } from '../../engine/rng'
import type { CrewId } from '../../engine/moon'
import type { Lift, LiftAction, Weather } from '../../engine/liftoff'
import { SITE, geoVec, headingAt, makeRealEarth } from '../launch/three/earth3d'
import { softTexture } from '../launch/three/common'
import dayUrl from '../../assets/textures/earth-day-4k.jpg'
import nightUrl from '../../assets/textures/earth-night-4k.jpg'
import { CREW_COLOR, inkMaterial, inkNormals, makeDresser } from './moonModels'

// "Flight 4" from the seat. Two pictures drawn one over the other: outside (kilometres: dawn over Arequipa, clouds, the
// real Earth) and the capsule (metres). It only draws the state of `src/engine/liftoff.ts`.

export type Control = LiftAction | 'escape'
export interface LiftScene {
  draw: (s: Lift, look: { yaw: number; pitch: number }, inp: { x: number; y: number }, dt: number) => void
  /** where to look for a control: angles from straight ahead (yaw to the left, pitch up) */
  where: (c: Control) => { yaw: number; pitch: number }
  /** the control under the player's eyes */
  aim: (look: { yaw: number; pitch: number }, from: LiftAction[]) => LiftAction | null
  dispose: () => void
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const FOV = 72

/** A cloud as a comic draws it: ink outline, clean edges, a shadow underneath. */
function inkCloud(rnd: () => number) {
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 176
  const x = c.getContext('2d')!
  const n = 10
  const puffs = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    return { x: 44 + t * 296, y: 122 - Math.sin(t * Math.PI) * (20 + rnd() * 34), r: 22 + Math.sin(t * Math.PI) * (16 + rnd() * 24) }
  })
  const blob = (color: string, grow: number, dy = 0) => {
    x.fillStyle = color
    x.beginPath()
    for (const p of puffs) {
      x.moveTo(p.x + p.r + grow, p.y + dy)
      x.arc(p.x, p.y + dy, p.r + grow, 0, 6.29)
    }
    x.fill()
  }
  x.save()
  x.beginPath()
  x.rect(0, 0, 384, 138)
  x.clip()
  blob('#2a2338', 4)
  x.restore()
  x.save()
  x.beginPath()
  x.rect(0, 0, 384, 134)
  x.clip()
  blob('#b9a4c4', 0)
  x.globalCompositeOperation = 'source-atop'
  blob('#ffffff', -3, -15)
  x.restore()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** One lightning bolt, drawn by hand. */
function inkBolt(rnd: () => number) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const x = c.getContext('2d')!
  x.lineJoin = 'miter'
  const line = (px: number, py: number, end: number, w: number) => {
    const pts = [[px, py]]
    while (py < end) {
      py += 26 + rnd() * 34
      px += (rnd() - 0.5) * 78
      pts.push([Math.max(20, Math.min(236, px)), py])
    }
    for (const [color, k] of [['#2a2338', 2.6], ['#ffd45e', 1.7], ['#ffffff', 0.8]] as const) {
      x.strokeStyle = color
      x.lineWidth = w * k
      x.beginPath()
      pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)))
      x.stroke()
    }
    return pts
  }
  const main = line(128, 0, 500, 9)
  for (const i of [3, 6]) if (main[i]) line(main[i][0], main[i][1], main[i][1] + 130, 5)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function createLiftScene(el: HTMLElement, models: GLTF, crew: [CrewId, CrewId], weather: Weather, seed: number, calm: boolean): LiftScene {
  const [youId, mateId] = crew
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.autoClear = false
  el.appendChild(renderer.domElement)
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' })
  const rnd = mulberry32(seed + 5)
  const trash: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (trash.push(x), x)

  const steps = keep(new THREE.DataTexture(new Uint8Array([46, 124, 198, 255]), 4, 1, THREE.RedFormat))
  steps.minFilter = steps.magFilter = THREE.NearestFilter
  steps.needsUpdate = true

  // ============================================================ outside, in kilometres
  const out = new THREE.Scene()
  const camOut = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.004, 9000)
  // the Sun comes up straight ahead: the rocket flies east
  const sunDir = new THREE.Vector3(0.22, 0.035, -1).normalize()
  const sky = keep(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { uAir: { value: 1 }, uDip: { value: 0 }, uSun: { value: sunDir }, uFlash: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vDir; uniform float uAir, uDip, uFlash; uniform vec3 uSun;
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(asin(clamp(d.y,-1.,1.)) + uDip, 0., 1.6);
          float band = mix(h, floor(h * 15.) / 15., .45);           // soft steps, as painted
          float toSun = pow(max(0., dot(normalize(vec3(d.x,0.,d.z)), normalize(vec3(uSun.x,0.,uSun.z)))), 2.);
          vec3 low = mix(vec3(.62,.36,.44), vec3(1.25,.56,.2), toSun);
          vec3 mid = mix(vec3(.24,.24,.46), vec3(.78,.42,.4), toSun);
          vec3 top = vec3(.045,.085,.24);
          vec3 c = mix(low, mid, smoothstep(0., .3, band));
          c = mix(c, top, smoothstep(.18, 1.05, band));
          float thin = mix(26., 1., uAir);
          c *= mix(exp(-h * thin), 1., uAir) * mix(.9, 1., uAir);
          gl_FragColor = vec4(c + uFlash * vec3(.8,.85,1.), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  )
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 32), sky)
  dome.renderOrder = -10
  out.add(dome)
  const starPos: number[] = []
  for (let i = 0; i < 1700; i++) {
    const a = rnd() * 6.28
    const e = Math.asin(rnd() * 1.3 - 0.3)
    starPos.push(Math.cos(a) * Math.cos(e) * 4500, Math.sin(e) * 4500, Math.sin(a) * Math.cos(e) * 4500)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3))
  const starMat = new THREE.PointsMaterial({ color: 0xf3e9d8, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.2, depthWrite: false })
  const stars = new THREE.Points(starGeo, starMat)
  stars.renderOrder = -9
  out.add(stars)
  const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('255,214,150'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  glare.position.copy(sunDir).multiplyScalar(4200)
  glare.scale.setScalar(1900)
  const disc = new THREE.Mesh(new THREE.SphereGeometry(52, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6e0, toneMapped: false }))
  disc.position.copy(sunDir).multiplyScalar(4300)
  out.add(glare, disc)
  const day = new THREE.DirectionalLight(0xffc98f, 3)
  day.position.copy(sunDir).setY(0.35)
  out.add(day, new THREE.HemisphereLight(0x7f86c8, 0x5a4038, 1.1))

  // ---- the ground near Arequipa: it sinks as you climb
  const land = new THREE.Group()
  out.add(land)
  const toonLand = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps, transparent: true })
  const plain = new THREE.RingGeometry(0.02, 150, 110, 64).rotateX(-Math.PI / 2)
  {
    // fine near the pad, coarse far away; the Andes rise beyond the city
    const p = plain.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i))
      const k = (r / 150) ** 0.9
      const x = p.getX(i) * k
      const z = p.getZ(i) * k
      const a = 1 - Math.abs(Math.sin(x * 0.23 + Math.sin(z * 0.15) * 2.1))
      const b = 1 - Math.abs(Math.sin(z * 0.19 + Math.sin(x * 0.21) * 1.8 + 1))
      const c = 1 - Math.abs(Math.sin((x + z) * 0.47 + Math.sin(x * 0.4)))
      p.setXYZ(i, x, smooth(11, 34, r * k) * (a * a * 1.5 + b * b * 1.1 + c * 0.45), z)
    }
    plain.computeVertexNormals()
  }
  const paint = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number, c: THREE.Color) => void) => {
    const p = g.attributes.position
    const a = new Float32Array(p.count * 3)
    const c = new THREE.Color()
    for (let i = 0; i < p.count; i++) {
      f(p.getX(i), p.getY(i), p.getZ(i), c)
      c.toArray(a, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  }
  paint(plain, (x, y, z, c) => {
    const d = Math.hypot(x, z)
    const green = d < 13 && Math.sin(x * 1.3 + Math.sin(z * 0.9) * 2) * Math.sin(z * 0.8 + x * 0.3) > 0.25
    c.setHex(y > 2 ? 0xfbe9e4 : y > 1.35 ? 0x7a5a6c : y > 0.6 ? 0x8c5f58 : green ? 0x7d8a52 : 0xa5745a)
  })
  land.add(new THREE.Mesh(plain, toonLand))
  const ink = keep(inkMaterial(0.013))
  ink.transparent = true
  const volcano = (x: number, z: number, h: number, r: number, snow: number) => {
    const pts = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14
      return new THREE.Vector2(r * (1 - t) ** 1.45 + 0.09 * h * (1 - (1 - t) ** 9), h * t)
    })
    const g = new THREE.LatheGeometry(pts, 40)
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i)
      const pz = p.getZ(i)
      const a = Math.atan2(pz, px)
      const k = 1 + 0.09 * Math.sin(a * 7 + x) + 0.06 * Math.sin(a * 13 + z) * (1 - p.getY(i) / h)
      p.setXYZ(i, px * k, p.getY(i), pz * k)
    }
    paint(g, (px, py, pz, c) => {
      const a = Math.atan2(pz, px)
      const line = snow * h + 0.1 * h * Math.sin(a * 9) + 0.05 * h * Math.sin(a * 23)
      c.setHex(py > line ? 0xfff1ea : py > h * 0.3 ? 0x6d5168 : 0x7d5a5a)
    })
    g.computeVertexNormals()
    inkNormals(g)
    const m = new THREE.Group()
    m.add(new THREE.Mesh(g, toonLand), new THREE.Mesh(g, ink))
    m.position.set(x, 0, z)
    land.add(m)
  }
  volcano(-6.5, -15, 3.9, 9.5, 0.66) // Misti
  volcano(9, -22, 3.7, 13, 0.72) // Chachani
  volcano(-24, -24, 3, 10, 0.86) // Pichu Pichu
  for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.28
    const d = 30 + rnd() * 60
    volcano(Math.cos(a) * d, Math.sin(a) * d, 0.8 + rnd() * 2, 5 + rnd() * 7, 0.9 + rnd() * 0.4)
  }
  const lights: number[] = []
  for (let i = 0; i < 900; i++) {
    const d = 1.6 + rnd() ** 0.7 * 7.5
    const a = -1.2 + rnd() * 3.4
    lights.push(Math.cos(a) * d - 3, 0.012, -Math.sin(a) * d + 2)
  }
  const cityGeo = new THREE.BufferGeometry()
  cityGeo.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3))
  const cityMat = new THREE.PointsMaterial({ color: 0xffc46b, size: 2.2, sizeAttenuation: false, transparent: true })
  land.add(new THREE.Points(cityGeo, cityMat))
  // the service tower, close to the left window
  const tower = new THREE.Group()
  const steel = new THREE.MeshToonMaterial({ color: 0xb0492f, gradientMap: steps })
  const beam = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), steel)
    m.position.set(x, y, z)
    m.rotation.x = rx
    tower.add(m)
  }
  for (const x of [-9, -14]) for (const z of [-3, 3]) beam(x, 32, z, 0.5, 64, 0.5)
  for (let y = 2; y < 64; y += 4) {
    beam(-9, y, 0, 0.3, 0.3, 6)
    beam(-9, y + 2, 0, 0.25, 0.25, 7.2, y % 8 ? 0.58 : -0.58)
    beam(-11.5, y, -3, 5, 0.3, 0.3)
  }
  tower.scale.setScalar(0.001)
  land.add(tower)

  // ---- clouds at fixed heights: they rush down past the windows
  const cloudTex = Array.from({ length: 5 }, () => keep(inkCloud(rnd)))
  const clouds = Array.from({ length: 64 }, (_, i) => {
    const a = i % 4 ? -Math.PI / 2 + (rnd() - 0.5) * 2.4 : rnd() * 6.28
    const d = 2.2 + rnd() * 24
    const size = (0.5 + rnd() * 1.1) * (1 + d * 0.13)
    // nothing in front of the Misti until you climb
    const h = 4 + rnd() * 7
    // rosy at dawn below, a storm brewing where the lightning waits
    const storm = smooth(4.6, 6.4, h) * (1 - smooth(8.6, 10, h))
    const color = new THREE.Color(0xffd9c4).lerp(new THREE.Color(0x77709c), storm * 0.85)
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex[i % 5], transparent: true, depthWrite: false, color }))
    m.scale.set(size * 2.18 * (rnd() < 0.5 ? 1 : 0.8), size, 1)
    out.add(m)
    return { m, x: Math.cos(a) * d, z: Math.sin(a) * d, h, k: 1 }
  })
  const strike = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(inkBolt(rnd)), transparent: true, depthWrite: false, depthTest: false, toneMapped: false }))
  strike.position.set(-0.7, 0.62, -3)
  strike.scale.set(1.3, 2.9, 1)
  strike.visible = false
  out.add(strike)
  // ice and mist torn off by the air: speed you can see
  const N = 110
  const streaks = Array.from({ length: N }, () => ({ x: (rnd() - 0.5) * 0.1, z: (rnd() - 0.5) * 0.1, y: rnd() }))
  const streakGeo = new THREE.BufferGeometry()
  streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3))
  const streakMat = new THREE.LineBasicMaterial({ color: 0xfff0e4, transparent: true, opacity: 0, depthWrite: false })
  const streak = new THREE.LineSegments(streakGeo, streakMat)
  streak.frustumCulled = false
  out.add(streak)

  // ---- the real Earth takes over above the haze
  const load = (u: string) => {
    const t = keep(new THREE.TextureLoader().load(u))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const earth = keep(makeRealEarth({ day: load(dayUrl), night: load(nightUrl) }, 6371, { atmosphere: 0.013, cloudScale: 9 }))
  const upSite = geoVec(SITE.lat, SITE.lon)
  const east = headingAt(upSite, 90)
  const toSite = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(upSite, east).negate().normalize(), upSite.clone().normalize(), east.clone().normalize().negate())).invert()
  out.add(earth.group)

  // ============================================================ the capsule, in metres
  const inside = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.03, 30)
  cam.rotation.order = 'YXZ'
  inside.add(cam)
  const kit = keep(makeDresser(models, steps, sunDir))
  const cabin = kit.dress(kit.part('Capsule'), { mark: CREW_COLOR[mateId], ink: 0.0042, shadows: false })
  inside.add(cabin)
  const find = (n: string) => cabin.getObjectByName(n)!
  const mate = kit.person(mateId, true, false)
  mate.root.position.set(0.96, -1.735, 0.05)
  mate.root.rotation.y = Math.PI
  mate.ground(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), false)
  inside.add(mate.root)
  const hands = (['hand_R', 'hand_L'] as const).map((n) => {
    const pivot = new THREE.Group()
    const h = kit.dress(kit.part(n), { mark: CREW_COLOR[youId], ink: 0.003, shadows: false })
    h.rotation.y = Math.PI
    pivot.add(h)
    inside.add(pivot)
    return pivot
  })
  const charm = kit.dress(kit.part('Charm'), { ink: 0.0014, shadows: false })
  charm.scale.setScalar(0.85)
  const hook = new THREE.Vector3(0.2, 0.52, -0.98)
  charm.position.copy(hook)
  inside.add(charm)
  const sunIn = new THREE.DirectionalLight(0xffcf9c, 2.2)
  const fillIn = new THREE.HemisphereLight(0xaab0e0, 0x3a2c30, 0.9)
  const bulb = new THREE.PointLight(0xffe2b4, 5, 5, 1.1)
  bulb.position.set(0.48, 0.7, -0.1)
  const fire = new THREE.PointLight(0xff8a3c, 0, 5, 1)
  fire.position.set(-1.2, 0.1, -0.4)
  const alarm = new THREE.PointLight(0xff3326, 0, 4, 1)
  alarm.position.set(0.3, 0.2, -0.5)
  inside.add(sunIn, fillIn, bulb, fire, alarm)
  // cracks on the glass when the structure gives in
  const cc = document.createElement('canvas')
  cc.width = cc.height = 512
  const g = cc.getContext('2d')!
  g.strokeStyle = 'rgba(255,255,255,0.95)'
  for (let i = 0; i < 17; i++) {
    let a = (i / 17) * 6.28 + rnd() * 0.3
    let x = 256
    let y = 256
    g.lineWidth = 3.2
    g.beginPath()
    g.moveTo(x, y)
    for (let k = 0; k < 6; k++) {
      a += (rnd() - 0.5) * 0.7
      x += Math.cos(a) * (18 + rnd() * 26)
      y += Math.sin(a) * (18 + rnd() * 26)
      g.lineTo(x, y)
    }
    g.stroke()
  }
  const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map: keep(new THREE.CanvasTexture(cc)), transparent: true, opacity: 0, depthWrite: false }))
  crack.position.set(-0.22, 0.12, -1.06)
  inside.add(crack)

  const spots: Record<Control, THREE.Vector3> = { breaker: new THREE.Vector3(), engine: new THREE.Vector3(), stage: new THREE.Vector3(), escape: new THREE.Vector3() }
  cabin.updateWorldMatrix(true, true)
  find('Cap_breaker').getWorldPosition(spots.breaker)
  find(`Cap_engine${weather.hotEngine}`).getWorldPosition(spots.engine)
  find('Cap_stage').getWorldPosition(spots.stage)
  find('Cap_escape').getWorldPosition(spots.escape)
  const where = (c: Control) => {
    const p = spots[c]
    return { yaw: Math.atan2(-p.x, -p.z), pitch: Math.atan2(p.y, Math.hypot(p.x, p.z)) }
  }
  // a ring of light on the control that needs you
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('255,196,80'), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
  halo.visible = false
  inside.add(halo)

  const resize = () => {
    const W = el.clientWidth
    const H = el.clientHeight
    if (!W || !H) return
    renderer.setSize(W, H, false)
    for (const c of [cam, camOut]) {
      c.aspect = W / H
      c.updateProjectionMatrix()
    }
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(el)

  let time = 0
  let range = 0
  let jolt = 0
  let bolt = 0
  let wasDark = false
  let wasStage = 1
  let free = 0
  let tumble = 0
  const X = new THREE.Vector3(1, 0, 0)
  const Y = new THREE.Vector3(0, 1, 0)
  const Z = new THREE.Vector3(0, 0, 1)
  const ship = new THREE.Quaternion()
  const q = new THREE.Quaternion()
  const v = new THREE.Vector3()
  const lookQ = new THREE.Quaternion()
  const eul = new THREE.Euler(0, 0, 0, 'YXZ')

  return {
    where,
    aim(look, from) {
      let best: LiftAction | null = null
      let near = 0.27
      for (const c of from) {
        const w = where(c)
        const d = Math.hypot((w.yaw - look.yaw) * Math.cos(w.pitch), w.pitch - look.pitch)
        if (d < near) {
          near = d
          best = c
        }
      }
      return best
    },
    draw(s, look, inp, dt) {
      time += dt
      const orbit = s.over === 'orbit'
      const away = s.over === 'escape'
      if (orbit) free += dt
      if (away) tumble += dt
      if (s.dark && !wasDark) bolt = 1
      wasDark = s.dark
      if (s.stage !== wasStage) {
        jolt = 1
        wasStage = s.stage
      }
      bolt = Math.max(0, bolt - dt * 2.6)
      jolt = Math.max(0, jolt - dt * 1.4)
      const thrust = orbit || away ? 0 : s.throttle
      const rough = calm ? 0 : Math.min(1.3, thrust * (s.stage === 1 ? 0.3 : 0.1) + Math.min(1, s.q) * 0.55 + s.stress * 0.35 * thrust)
      const n1 = Math.sin(time * 71) * 0.6 + Math.sin(time * 113 + 1) * 0.4
      const n2 = Math.sin(time * 83 + 2) * 0.6 + Math.sin(time * 131) * 0.4

      // ---- which way the ship points: from the dawn sky to the edge of the Earth
      const alt = s.alt + 0.052
      const lean = ((82 + 9 * smooth(0.1, 1, s.v) + 10 * smooth(1.4, 6.4, s.v)) * Math.PI) / 180
      ship.setFromAxisAngle(X, Math.PI / 2 - lean)
      ship.multiply(q.setFromAxisAngle(Y, -s.dx * 0.3)).multiply(q.setFromAxisAngle(X, s.dy * 0.24)).multiply(q.setFromAxisAngle(Z, s.dx * 0.34))
      if (away && !calm) ship.multiply(q.setFromAxisAngle(Z, Math.sin(tumble * 2.2) * 0.7 * Math.exp(-tumble * 0.5))).multiply(q.setFromAxisAngle(X, 0.5 * (1 - Math.exp(-tumble))))
      eul.set(look.pitch + n1 * rough * 0.006 - jolt * 0.09, look.yaw + n2 * rough * 0.005, n1 * rough * 0.004)
      lookQ.setFromEuler(eul)
      camOut.quaternion.copy(ship).multiply(lookQ)
      cam.quaternion.copy(lookQ)
      cam.position.set(n2 * rough * 0.005, n1 * rough * 0.006, -jolt * 0.05)

      // ---- outside
      const air = Math.exp(-alt / 13)
      sky.uniforms.uAir.value = air
      sky.uniforms.uDip.value = Math.acos(6371 / (6371 + alt))
      sky.uniforms.uFlash.value = bolt * 0.9
      strike.visible = bolt > 0.3 && Math.sin(bolt * 46) > -0.5
      starMat.opacity = 0.05 + 0.95 * (1 - air) ** 2
      ;(glare.material as THREE.SpriteMaterial).opacity = 0.35 + 0.5 * (1 - air)
      land.position.y = -alt
      const near = 1 - smooth(22, 48, alt)
      land.visible = near > 0
      toonLand.opacity = ink.opacity = near
      cityMat.opacity = near * 0.9
      for (const c of clouds) {
        const y = c.h - alt
        c.m.position.set(c.x, y, c.z)
        ;(c.m.material as THREE.SpriteMaterial).opacity = c.k * near * smooth(0.6, 2.4, Math.hypot(c.x, y, c.z))
      }
      range += s.v * dt * 7
      earth.group.position.set(0, -6371 - alt, 0)
      earth.group.quaternion.setFromAxisAngle(X, range / 6371).multiply(toSite)
      earth.setSun(sunDir)
      earth.setOpacity(smooth(13, 40, alt))
      earth.update(time)
      // mist lines run from the nose to the tail
      v.set(0, 1, 0).applyQuaternion(q.setFromAxisAngle(X, -(lean - (82 * Math.PI) / 180) * 1.7))
      const p = streakGeo.attributes.position as THREE.BufferAttribute
      const fast = 1.2 + s.v * 2.6
      streaks.forEach((u, i) => {
        u.y = (u.y - dt * fast * 0.9 + 1) % 1
        const h = (u.y - 0.5) * 0.09
        const far = Math.hypot(u.x, u.z) < 0.012 ? 5 : 1
        const x = u.x * far
        const z = u.z * far - 0.02
        p.setXYZ(i * 2, x + v.x * h, v.y * h, z + v.z * h)
        p.setXYZ(i * 2 + 1, x + v.x * (h + 0.012 * s.v), v.y * (h + 0.012 * s.v), z + v.z * (h + 0.012 * s.v))
      })
      p.needsUpdate = true
      streakMat.opacity = Math.min(0.6, s.q * 0.5) * (s.t > 0 ? 1 : 0)

      // ---- cabin light: Sun through the glass, fire below, darkness after the bolt
      sunIn.position.copy(sunDir).applyQuaternion(q.copy(ship).invert())
      sunIn.intensity = 0.7 + 2.1 * (1 - air) + bolt * 3
      const glow = s.stage === 1 ? thrust * Math.exp(-alt / 6) : 0
      fire.intensity = glow * (5 + 2.5 * Math.sin(time * 31) * Math.sin(time * 19))
      const lit = s.dark ? 0 : 1
      bulb.intensity += (lit * 2.7 - bulb.intensity) * Math.min(1, dt * 14)
      fillIn.intensity = s.dark ? 0.28 : 0.62
      kit.glow('SCREEN', s.dark ? 0x0c1a17 : s.hot && s.engines === 3 && Math.sin(time * 9) > 0 ? 0xffa04a : 0x74f0bd)
      kit.glow('LIGHT', s.dark ? 0x1a1512 : 0xffe3a3)
      const danger = Math.max(s.dark ? 0.8 : 0, s.hot && s.engines === 3 && s.stage === 1 ? s.heat : 0, s.stress > 0.6 ? s.stress : 0)
      alarm.intensity = orbit || away ? 0 : danger * 6 * Math.max(0, Math.sin(time * 7.5))
      ;(crack.material as THREE.MeshBasicMaterial).opacity = smooth(0.5, 0.92, s.stress) * 0.95

      // ---- moving parts
      find('Cap_lever').rotation.x = s.dark ? 0.75 - s.work * 1.4 * (s.target === 'breaker' ? 1 : 0) : -0.65
      find('Cap_stick').rotation.set(-inp.y * 0.24, 0, -inp.x * 0.26)
      find('Cap_throttle').rotation.x = 0.45 - s.throttle * 0.95
      find('Cap_escape').position.y = spots.escape.y + s.escape * 0.07
      const call: Control | null = s.escape > 0 ? 'escape' : s.dark ? 'breaker' : s.stage === 1 && s.fuel <= 0 ? 'stage' : s.hot && s.engines === 3 && s.stage === 1 ? 'engine' : null
      halo.visible = call !== null && !s.over
      if (call) {
        halo.position.copy(spots[call]).multiplyScalar(0.94)
        halo.scale.setScalar(0.16 + 0.12 * Math.max(0, Math.sin(time * 6)))
      }
      const drift = Math.min(1, free / 2.5)
      hands[0].position.set(0.4 + inp.x * 0.03, -0.37 + drift * 0.09, -0.47 - inp.y * 0.03)
      hands[0].rotation.set(0.15 + drift * 0.3, 0.1, -0.5 - inp.x * 0.2)
      hands[1].position.set(-0.4, -0.37 + drift * 0.12, -0.4 - s.throttle * 0.1)
      hands[1].rotation.set(-0.1 + drift * 0.5, -0.05, 0.25)
      // the condor hangs, swings, and one day floats
      if (orbit) {
        charm.position.set(hook.x - drift * 0.24, hook.y - 0.36 * drift + Math.sin(time * 0.7) * 0.03, hook.z + drift * 0.36)
        charm.rotation.set(Math.sin(time * 0.5) * 0.8 * drift, time * 0.5 * drift, 1.9 * drift + Math.sin(time * 0.6) * 0.4)
      } else {
        const k = calm ? 0 : 1
        charm.rotation.z += ((s.dx * 0.7 + s.rx * 0.5 + n1 * rough * 0.12) * k - charm.rotation.z) * Math.min(1, dt * 6)
        charm.rotation.x += ((s.dy * 0.5 - jolt * 0.9 + n2 * rough * 0.1) * k - charm.rotation.x) * Math.min(1, dt * 6)
      }
      mate.play(orbit ? 'Float' : (rough > 0.42 || danger > 0.5 || away) && s.t > 0 ? 'Brace' : 'Sit', 1)
      mate.root.position.y = -1.735 + drift * 0.05
      mate.update(dt)

      renderer.clear()
      // above the air the limb of the Earth is blinding: close the eye a little
      renderer.toneMappingExposure = 0.62 + 0.5 * air
      renderer.render(out, camOut)
      renderer.toneMappingExposure = 1.12
      renderer.clearDepth()
      renderer.render(inside, cam)
    },
    dispose() {
      ro.disconnect()
      for (const root of [out, inside])
        root.traverse((o) => {
          const m = o as THREE.Mesh
          m.geometry?.dispose?.()
          const mat = m.material as THREE.Material | undefined
          mat?.dispose?.()
        })
      trash.forEach((x) => x.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
