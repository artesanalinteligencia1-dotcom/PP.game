import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mulberry32 } from '../../engine/rng'
import type { CrewId } from '../../engine/moon'
import { HATCH_Z, LINES, NODE, PEOPLE, TURN, lit, portAngle, portAt, roomAt, type Station, type StationWorld, type Trapped } from '../../engine/station'
import { SITE, geoVec, headingAt, makeRealEarth } from '../launch/three/earth3d'
import { softTexture } from '../launch/three/common'
import dayUrl from '../../assets/textures/earth-day-4k.jpg'
import nightUrl from '../../assets/textures/earth-night-4k.jpg'
import { CREW_COLOR, makeDresser, type Person } from './moonModels'
import type { Pin } from './threadScene'

// "Three Knocks". Up to three pictures, one over the other: the Earth and the stars (kilometres), the station from
// outside (metres) and your cabin; once you are in, the Earth again and the corridor. It only draws `src/engine/station.ts`.

export interface StationScene {
  draw: (s: Station, look: { yaw: number; pitch: number }, inp: { x: number; y: number }, dt: number) => void
  pin: (p: { x: number; y: number; z: number }) => Pin
  /** how many shapes your lamp has found in the window: nobody yet, three, or nobody any more */
  window: () => 'none' | 'three' | 'gone'
  dispose: () => void
}

const FOV = 72
/** at the controls you lean towards the glass */
const FOV_DOCK = 50
const rad = Math.PI / 180
/** your eyes sit this far behind the ship's own port */
const EYE = 2.5
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function createStationScene(el: HTMLElement, models: GLTF, crew: [CrewId, CrewId], world: StationWorld, calm: boolean): StationScene {
  const [youId, mateId] = crew
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  renderer.shadowMap.enabled = true
  renderer.autoClear = false
  el.appendChild(renderer.domElement)
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' })
  const rnd = mulberry32(world.seed + 21)
  const trash: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (trash.push(x), x)
  const steps = keep(new THREE.DataTexture(new Uint8Array([46, 124, 198, 255]), 4, 1, THREE.RedFormat))
  steps.minFilter = steps.magFilter = THREE.NearestFilter
  steps.needsUpdate = true
  const sunDir = new THREE.Vector3(0.6, 0.2, 0.7).normalize()

  // ============================================================ far away, in kilometres
  const out = new THREE.Scene()
  const camOut = new THREE.PerspectiveCamera(FOV, 16 / 9, 1, 12000)
  const starPos: number[] = []
  for (let i = 0; i < 2200; i++) {
    const a = rnd() * 6.283
    const e = Math.asin(rnd() * 2 - 1)
    starPos.push(Math.cos(a) * Math.cos(e) * 9000, Math.sin(e) * 9000, Math.sin(a) * Math.cos(e) * 9000)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3))
  const starMat = new THREE.PointsMaterial({ color: 0xf3e9d8, size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false })
  out.add(new THREE.Points(starGeo, starMat))
  const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,214,150')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  const disc = new THREE.Mesh(new THREE.SphereGeometry(105, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfffbea, toneMapped: false }))
  out.add(glare, disc)
  const load = (u: string) => {
    const t = keep(new THREE.TextureLoader().load(u))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const earth = keep(makeRealEarth({ day: load(dayUrl), night: load(nightUrl) }, 6371, { atmosphere: 0.014, cloudScale: 9 }))
  const up = geoVec(SITE.lat, SITE.lon)
  const toward = headingAt(up, 60)
  const toSite = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, toward).negate().normalize(), up.clone().normalize(), toward.clone().normalize().negate())).invert()
  earth.group.position.set(0, -6801, 0)
  out.add(earth.group)

  // ============================================================ the station from outside, in metres
  const near = new THREE.Scene()
  const camNear = new THREE.PerspectiveCamera(FOV_DOCK, 16 / 9, 0.1, 400)
  near.add(camNear)
  const kit = keep(makeDresser(models, steps, sunDir))
  const put = (name: string, parent: THREE.Object3D, ink = 0.013, x = 0, y = 0, z = 0) => {
    const o = kit.dress(kit.part(name), { ink })
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  const hub = new THREE.Group() // turns around its middle; the port is not in the middle
  const hull = new THREE.Group()
  hull.position.x = TURN.r
  hub.add(hull)
  near.add(hub)
  put('Sta_out', hull, 0.018)
  put('Sta_name', hull, 0)
  /** one wing whole, the other torn: three leaves missing, the rest hanging */
  const wings = (parent: THREE.Object3D) => {
    for (const side of [1, -1]) {
      const root = new THREE.Group()
      root.position.set(side * 3.1, 0, -10.2)
      root.scale.x = side
      root.rotation.x = 0.35
      parent.add(root)
      let x = 0
      let y = 0
      let bend = 0
      for (let i = 0; i < (side > 0 ? 7 : 4); i++) {
        const p = put('Eva_panel', root, 0.012, x, y, 0)
        if (side < 0) bend -= [0.02, 0.1, 0.42, 0.55][i]
        p.rotation.z = bend
        x += Math.cos(bend) * 1.6
        y += Math.sin(bend) * 1.6
      }
    }
  }
  wings(hull)
  // the three shapes behind the window
  const faces = new THREE.Group()
  faces.position.set(-0.98, 0.76, -0.4)
  hull.add(faces)
  const headMat = keep(new THREE.MeshToonMaterial({ color: 0xb9b2a4, gradientMap: steps }))
  const edgeMat = keep(new THREE.MeshBasicMaterial({ color: 0x07050b, side: THREE.BackSide }))
  const visorMat = keep(new THREE.MeshToonMaterial({ color: 0xb8741e, gradientMap: steps }))
  const blackMat = keep(new THREE.MeshBasicMaterial({ color: 0x050308 }))
  const ball = keep(new THREE.SphereGeometry(0.175, 24, 18))
  const heads = ([[-0.2, -0.13, 0], [0.2, -0.16, 0], [0.01, 0.17, 1]] as const).map(([x, y, third]) => {
    const g = new THREE.Group()
    const v = new THREE.Mesh(ball, third ? blackMat : visorMat)
    v.scale.set(0.76, 0.62, 0.7)
    v.position.set(0, -0.01, 0.08)
    const e = new THREE.Mesh(ball, edgeMat)
    e.scale.setScalar(1.1)
    g.add(e, new THREE.Mesh(ball, headMat), v)
    g.position.set(x, y, 0)
    faces.add(g)
    return g
  })
  const sun = new THREE.DirectionalLight(0xffc48a, 3)
  const skyNear = new THREE.HemisphereLight(0x4a5480, 0x6f93d8, 0.5)
  const beam = new THREE.SpotLight(0xffecc8, 0, 70, 0.3, 0.7, 0.55)
  beam.position.set(0.3, -0.5, 0)
  beam.target.position.set(0, 0, -30)
  camNear.add(beam, beam.target)
  near.add(sun, skyNear)

  // ============================================================ your cabin while you dock
  const cabin = new THREE.Scene()
  const camIn = new THREE.PerspectiveCamera(FOV_DOCK, 16 / 9, 0.03, 30)
  cabin.add(camIn)
  const cabinKit = keep(makeDresser(models, steps, sunDir))
  cabin.add(cabinKit.dress(cabinKit.part('Capsule'), { mark: CREW_COLOR[mateId], ink: 0.0042, shadows: false }))
  const pilot = cabinKit.person(mateId, true, false)
  pilot.root.position.set(0.96, -1.735, 0.05)
  pilot.root.rotation.y = Math.PI
  pilot.ground(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), false)
  pilot.play('Sit')
  cabin.add(pilot.root)
  const cabinHands = (['hand_R', 'hand_L'] as const).map((n) => {
    const pivot = new THREE.Group()
    const h = cabinKit.dress(cabinKit.part(n), { mark: CREW_COLOR[youId], ink: 0.003, shadows: false })
    h.rotation.y = Math.PI
    pivot.add(h)
    cabin.add(pivot)
    return pivot
  })
  const cabinSun = new THREE.DirectionalLight(0xffb070, 0)
  cabinSun.position.set(-0.5, 0.3, -1)
  const cabinFill = new THREE.HemisphereLight(0x8d95c8, 0x2a2028, 0.4)
  const bulb = new THREE.PointLight(0xffb469, 1.4, 4, 1.2)
  bulb.position.set(0.5, 0.5, -0.4)
  cabin.add(cabinSun, cabinFill, bulb)

  // ============================================================ the corridor
  const inside = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.04, 60)
  cam.rotation.order = 'YXZ'
  inside.add(cam)
  put('Sta_in', inside, 0.008)
  const lampMat = keep(new THREE.MeshBasicMaterial({ color: 0x14121a }))
  put('Sta_lamps', inside, 0).traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material = lampMat) : null))
  wings(inside)
  const door = put('Sta_hatch', inside, 0.007, -0.66, 0, NODE.to + 0.09)
  const plugs = LINES.map((p, i) => {
    const g = new THREE.Group()
    const push = [1.24, 1.68, 1.24][i]
    g.position.set(i === 0 ? -push : i === 2 ? push : p.x, i === 1 ? push : p.y, p.z)
    if (i === 1) g.rotation.x = Math.PI / 2
    else g.rotation.y = (i ? -1 : 1) * (Math.PI / 2)
    inside.add(g)
    put('Sta_plug', g, 0.006)
    const led = new THREE.MeshBasicMaterial({ color: 0xff2f3f, toneMapped: false })
    keep(led)
    put('Sta_led', g, 0).traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material = led) : null))
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,120,90')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    glow.position.set(0, 0.1, 0.16)
    g.add(glow)
    return { led, glow, loose: put('Sta_loose', g, 0.005), joined: put('Sta_joined', g, 0.005) }
  })
  const lamp = new THREE.SpotLight(0xffe9c4, 0, 17, 0.5, 0.6, 0.75)
  lamp.position.set(0.24, 0.2, 0)
  lamp.target.position.set(0, -0.02, -4)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.camera.near = 0.3
  lamp.shadow.bias = -0.002
  lamp.shadow.normalBias = 0.015
  cam.add(lamp, lamp.target)
  const dark = new THREE.HemisphereLight(0x3b4670, 0x20202e, 0.2)
  const home = new THREE.PointLight(0xffa552, 3, 6, 1.3)
  home.position.set(0, 0, 0.9)
  const pane = new THREE.PointLight(0x86a8ff, 1, 5.5, 1.2)
  pane.position.set(-1.5, 0, -10)
  const tubes = [-3, -10, -17].map((z) => {
    const l = new THREE.PointLight(0xfff1d6, 0, 9, 0.9)
    l.position.set(0, 0.8, z)
    inside.add(l)
    return l
  })
  // dawn through the window of the node
  const dawn = new THREE.SpotLight(0xffb566, 0, 20, 0.16, 0.25, 0.2)
  dawn.position.set(-9, 1.2, -10.8)
  dawn.target.position.set(1.4, -0.3, -9.7)
  inside.add(dark, home, pane, dawn, dawn.target)
  const homeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,176,92')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  homeGlow.position.set(0, 0, 1.3)
  inside.add(homeGlow)
  const cabinWall = new THREE.Mesh(new THREE.CircleGeometry(0.62, 28), new THREE.MeshBasicMaterial({ color: 0x6b3f1c }))
  cabinWall.position.z = 1.48
  cabinWall.rotation.y = Math.PI
  inside.add(cabinWall)

  // ---- people. Everybody floats in a holder whose origin is the middle of the body
  const body = (p: Person, x: number, y: number, z: number, ry: number, rx = 0, rz = 0) => {
    const h = new THREE.Group()
    p.root.position.y = -1.02
    p.ground(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), false)
    h.add(p.root)
    h.position.set(x, y, z)
    h.rotation.set(rx, ry, rz)
    inside.add(h)
    return h
  }
  const waiting = kit.person(mateId, true, false) // in the mouth of the ship, watching you
  const waitingAt = body(waiting, 0.1, 0.32, 1.35, Math.PI)
  const nina = kit.person('chicho', false, false, 0xb3122a)
  const tito = kit.person('roberto', false, false, 0x2b3a8c)
  const trapped = {
    nina: { p: nina, h: body(nina, PEOPLE.nina.x, PEOPLE.nina.y, PEOPLE.nina.z, -Math.PI / 2 - 0.5, 0.1, 0.12) },
    tito: { p: tito, h: body(tito, PEOPLE.tito.x, PEOPLE.tito.y, PEOPLE.tito.z, 0.4, 0.5, 0.3) },
  }
  // a lamp still alive on Nina's chest: the only light in the node
  const ember = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,190,90')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  ember.position.set(0, 0.42, 0.3)
  trapped.nina.h.add(ember)
  const emberLight = new THREE.PointLight(0xffb75a, 0.8, 2.2, 1.4)
  emberLight.position.set(0, 0.42, 0.45)
  trapped.nina.h.add(emberLight)
  // the third shape: a suit with nobody in it
  const suit = kit.person(youId, false, true, 0x3a3640)
  suit.root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && m.material instanceof THREE.MeshMatcapMaterial) m.material = blackMat
  })
  suit.play('Hold')
  const suitAt = body(suit, 0, 0, -14.4, 0)

  // ---- what floats in a house nobody tidies
  const junk = Array.from({ length: 15 }, (_, i) => {
    const kind = i % 5
    const g = new THREE.Group()
    const o = kind === 4 ? kit.dress(kit.part('hand_L'), { mark: 0x6f8a4a, ink: 0.004 }) : kit.dress(kit.part(`Sta_junk${kind}`), { ink: 0.005, mark: [0xe8b04a, 0xb3122a, 0x3f5aa8][i % 3] })
    g.add(o)
    const z = -1.6 - (i / 15) * 19.6
    const r = roomAt(z) * (0.35 + rnd() * 0.5)
    const a = rnd() * 6.283
    g.position.set(Math.cos(a) * r, Math.sin(a) * r, Math.abs(z - HATCH_Z) < 0.9 ? z - 1.2 : z)
    g.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6)
    inside.add(g)
    return { g, v: new THREE.Vector3((rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.06), w: new THREE.Vector3((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.4) }
  })
  // ice in the air: your lamp finds every grain
  const BOX = 4.4
  const flakes = Array.from({ length: 260 }, () => new THREE.Vector3(rnd() * BOX, rnd() * BOX, rnd() * BOX))
  const flakeGeo = new THREE.BufferGeometry()
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flakes.length * 3), 3))
  const flakeMat = new THREE.PointsMaterial({ color: 0xe8f0ff, size: 0.012, transparent: true, opacity: 0.6, depthWrite: false, map: keep(softTexture('255,255,255')) })
  const dust = new THREE.Points(flakeGeo, flakeMat)
  dust.frustumCulled = false
  inside.add(dust)

  const hands = (['hand_R', 'hand_L'] as const).map((n) => {
    const pivot = new THREE.Group()
    const h = kit.dress(kit.part(n), { mark: CREW_COLOR[youId], ink: 0.003, shadows: false })
    h.rotation.y = Math.PI
    pivot.add(h)
    cam.add(pivot)
    return pivot
  })

  const cams = [camOut, camNear, camIn, cam]
  const resize = () => {
    const W = el.clientWidth
    const H = el.clientHeight
    if (!W || !H) return
    renderer.setSize(W, H, false)
    for (const c of cams) {
      c.aspect = W / H
      c.updateProjectionMatrix()
    }
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(el)

  let time = 0
  let view = camNear
  let docked: number | null = null
  let jolt = 0
  let bumps = 0
  let seen = 0
  let found: 'none' | 'three' | 'gone' = 'none'
  let opened = 0
  let awake = 0
  let reach = 0
  let sunUp = 0
  let suitT = 0
  const eul = new THREE.Euler(0, 0, 0, 'YXZ')
  const lookQ = new THREE.Quaternion()
  const roll = new THREE.Quaternion()
  const nose = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.22)
  const X = new THREE.Vector3(1, 0, 0)
  const Y = new THREE.Vector3(0, 1, 0)
  const Z = new THREE.Vector3(0, 0, 1)
  const q = new THREE.Quaternion()
  const v = new THREE.Vector3()
  const sunFar = new THREE.Vector3()
  const warmSun = new THREE.Color(0xff9a4a)
  const bright = new THREE.Color(0xfff2da)
  const off = new THREE.Color(0x14121a)

  return {
    window: () => found,
    pin(p) {
      v.set(p.x, p.y, p.z).applyMatrix4(view.matrixWorldInverse)
      const h = Math.tan((view.fov * rad) / 2)
      const z = Math.max(0.001, Math.abs(v.z))
      let x = v.x / (z * h * view.aspect)
      let y = v.y / (z * h)
      const behind = v.z > 0
      if (behind && Math.hypot(x, y) < 0.02) y = -1
      const over = Math.max(Math.abs(x) / 0.84, y > 0 ? y / 0.7 : -y / (x < 0.3 * Math.abs(y) ? 0.38 : 0.58)) // the radio speaks at the bottom left
      const out = behind || over > 1
      if (out && over > 0) {
        x /= over
        y /= over
      }
      return { x, y, off: out }
    },
    draw(s, look, inp, dt) {
      time += dt
      const angle = portAngle(world, s.t)
      if (s.phase !== 'dock' && docked === null) {
        docked = angle
        jolt = s.hard ? 1 : 0.45
      }
      if (s.bumps > bumps) {
        bumps = s.bumps
        jolt = 0.8
      }
      if (s.over === 'crash') jolt = Math.max(jolt, 0.9)
      jolt = Math.max(0, jolt - dt * 1.3)
      const shake = calm ? 0 : jolt
      const n1 = Math.sin(time * 61) * 0.6 + Math.sin(time * 97 + 1) * 0.4
      const n2 = Math.sin(time * 73 + 2) * 0.6 + Math.sin(time * 109) * 0.4
      eul.set(look.pitch + n1 * shake * 0.04, look.yaw + n2 * shake * 0.04, calm ? 0 : Math.sin(time * 0.4) * 0.012)
      lookQ.setFromEuler(eul)
      // once you are hooked, the whole sky turns around you
      roll.setFromAxisAngle(Z, docked === null ? 0 : angle - docked)
      camOut.quaternion.copy(nose).multiply(roll).multiply(lookQ)
      earth.group.quaternion.setFromAxisAngle(X, (s.t * 9) / 6371 + 0.06).multiply(toSite)

      // ---- the Sun sets while you arrive; if you bring the light back, it rises
      const alive = lit(s)
      sunUp += ((alive ? 1 : 0) - sunUp) * Math.min(1, dt * 0.22)
      const day = 1 - smooth(4, 17, s.t)
      const e = (alive ? -24 + 36 * sunUp : 9 - 33 * smooth(0, 20, s.t)) * rad
      if (alive) sunFar.set(-Math.cos(e), Math.sin(e), -0.12)
      else sunFar.set(Math.sin(0.8) * Math.cos(e), Math.sin(e), Math.cos(0.8) * Math.cos(e))
      sunFar.normalize()
      disc.position.copy(sunFar).multiplyScalar(6000)
      glare.position.copy(sunFar).multiplyScalar(5900)
      glare.scale.setScalar(3600)
      const glow = alive ? smooth(0.35, 0.75, sunUp) : day
      ;(glare.material as THREE.SpriteMaterial).opacity = glow
      disc.visible = glow > 0.02
      earth.setSun(sunFar)
      earth.update(time)

      const lens = s.phase === 'in' ? FOV : FOV_DOCK
      if (camOut.fov !== lens) {
        camOut.fov = lens
        camOut.updateProjectionMatrix()
      }
      renderer.clear()
      if (s.phase !== 'in') {
        // ============================== at the controls
        view = camNear
        const p = portAt(world, s.t)
        hub.rotation.z = angle
        const contact = docked !== null
        camNear.position.set(contact ? p.x : s.x, contact ? p.y : s.y, (contact ? 0 : Math.max(0, s.z)) + EYE - shake * 0.1)
        camNear.quaternion.copy(roll).multiply(lookQ)
        camNear.updateMatrixWorld()
        sun.position.set(0.75, 0.25, 0.6)
        sun.color.copy(warmSun).lerp(bright, day * 0.5)
        sun.intensity = 3.4 * day
        skyNear.intensity = 0.2 + 0.75 * day
        beam.intensity = s.lamp ? 8 : 0
        beam.angle = 0.26 + 0.6 * smooth(13, 0, contact ? 0 : s.z)
        // three heads in the window while your lamp is on them; then none
        const m = s.z
        const shown = s.lamp && day < 0.5 && m < 11
        const away = found === 'gone' || contact || seen > 4.4 || (seen > 1.6 && m < 4.6)
        if (shown && !away) {
          seen += dt
          if (seen > 0.7) found = 'three'
        } else if (found === 'three' && away) found = 'gone'
        faces.visible = found !== 'gone' && !contact && s.lamp && day < 0.5 && m < 14
        heads.forEach((h, i) => (h.rotation.y = Math.sin(time * 0.3 + i) * 0.12))
        faces.position.z = -0.4 - smooth(3.7, 4.4, seen) * 0.4

        camIn.quaternion.copy(lookQ)
        camIn.position.set(n2 * shake * 0.02, n1 * shake * 0.02, -shake * 0.06)
        cabinSun.intensity = 1.5 * day
        cabinFill.intensity = 0.16 + 0.4 * day
        const w = 0.35 + 0.65 * (s.heat / 100)
        bulb.intensity = 1.5 * w * (Math.sin(time * 23) * Math.sin(time * 7.3) > 0.86 ? 0.5 : 1)
        cabinKit.glow('LIGHT', s.phase === 'latch' ? 0x4a2f1c : 0xb0804a)
        cabinHands[0].position.set(0.4 + inp.x * 0.03, -0.37, -0.47 - inp.y * 0.03)
        cabinHands[0].rotation.set(0.15, 0.1, -0.5 - inp.x * 0.2)
        cabinHands[1].position.set(-0.4, -0.37, -0.45)
        cabinHands[1].rotation.set(-0.1, -0.05, 0.25)
        pilot.update(dt)
        renderer.toneMappingExposure = 0.9
        renderer.render(out, camOut)
        renderer.toneMappingExposure = 1.12
        renderer.clearDepth()
        renderer.render(near, camNear)
        renderer.clearDepth()
        renderer.render(cabin, camIn)
        return
      }

      // ============================== inside
      view = cam
      cam.position.set(s.x, s.y, s.z)
      cam.rotation.copy(eul)
      cam.updateMatrixWorld()
      awake = alive ? awake + dt : 0
      // the lights try, fail, and stay
      const on = !alive ? 0 : awake < 1.6 ? (Math.sin(awake * 31) + Math.sin(awake * 13) > 0.7 ? 0.8 : 0.05) : 1
      lampMat.color.copy(off).lerp(bright, on)
      tubes.forEach((l) => (l.intensity = on * 3.4))
      dark.intensity = 0.13 + on * 0.75
      // your lamp is as tired as you are
      const tired = s.heat < 30 && Math.sin(time * 17) * Math.sin(time * 5.1) > 0.72 ? 0.35 : 1
      lamp.intensity = s.lamp ? 5.2 * tired * (1 - on * 0.6) : 0
      home.intensity = 1 + 3.2 * (s.heat / 100)
      ;(homeGlow.material as THREE.SpriteMaterial).opacity = 0.16 + 0.34 * (s.heat / 100)
      homeGlow.scale.setScalar(1.9)
      pane.intensity = 0.9
      dawn.intensity = 9 * smooth(0.4, 0.9, sunUp)
      flakeMat.opacity = s.lamp || on ? 0.55 : 0.12

      opened += ((s.hatch ? 1 : 0) - opened) * Math.min(1, dt * 2.6)
      const pry = s.target === 'hatch' && s.work > 0
      door.rotation.set(0, -2.4 * opened, pry && !calm ? Math.sin(time * 34) * 0.006 : 0)

      plugs.forEach((p, i) => {
        const done = s.lines[i]
        p.loose.visible = !done
        p.joined.visible = done
        const blink = Math.sin(time * 2.4 + i * 2) > 0.3 ? 1 : 0.16
        p.led.color.setHex(done ? 0xffd27a : 0xff2f3f).multiplyScalar(done ? 1 : blink)
        const m = p.glow.material as THREE.SpriteMaterial
        m.color.setHex(done ? 0xffe2a0 : 0xff5a5a)
        m.opacity = done ? 0.5 : 0.5 * blink
        p.glow.scale.setScalar(0.34)
        p.loose.rotation.z = Math.sin(time * 0.6 + i) * 0.1
      })

      // ---- people
      waiting.play(s.heat < 40 ? 'Brace' : 'Float', s.heat < 40 ? 1.3 : 0.6)
      waiting.update(dt)
      waitingAt.visible = s.z < -1.2
      for (const id of ['nina', 'tito'] as Trapped[]) {
        const { p, h } = trapped[id]
        const st = s.people[id].state
        h.visible = st !== 'safe'
        if (st === 'held') {
          // pushed ahead of you, looking back at you
          v.set(-0.34, -0.64, -1.3).applyQuaternion(q.setFromAxisAngle(Y, look.yaw)).add(cam.position)
          const r = Math.hypot(v.x, v.y)
          const room = roomAt(v.z) - 0.1
          if (r > room) v.set((v.x * room) / r, (v.y * room) / r, v.z)
          h.position.lerp(v, Math.min(1, dt * 5))
          h.rotation.order = 'YXZ'
          h.rotation.set(-1.18 + Math.sin(time * 0.8) * 0.04, look.yaw + 0.12, 0.25 + Math.sin(time * 0.6) * 0.05)
          p.play('Hold', 0.6)
        } else {
          const at = PEOPLE[id]
          h.position.set(at.x, at.y + Math.sin(time * 0.5 + at.z) * 0.03, at.z)
          // whoever is awake turns towards your light
          if (st === 'wait') p.play(id === 'nina' ? 'Sit' : 'Float', id === 'nina' ? 1 : 0.35)
          else p.play('Still')
        }
        p.update(dt)
      }
      const breath = s.people.nina.state === 'lost' ? 0.12 : 0.62 + 0.38 * Math.sin(time * 1.6)
      ;(ember.material as THREE.SpriteMaterial).opacity = breath
      ember.scale.setScalar(0.42)
      emberLight.intensity = breath

      // ---- the suit: it comes out when the door opens, stops at your face, and drifts away
      suitAt.visible = opened > 0.02
      if (suitAt.visible) {
        suitT += dt
        const k = calm ? 1 : smooth(0.1, 1.5, suitT)
        const back = calm ? 1 : smooth(2.7, 7.5, suitT)
        suitAt.position.set(0.02 + back * 0.56, -0.12 + back * 0.42, -14.6 + k * 1.75 - back * 2.1 - (s.z < -12.6 ? smooth(-13.2, -15, s.z) * 0.4 : 0))
        // it is weightless: your body pushes it aside
        v.copy(suitAt.position).sub(cam.position)
        const m = v.length()
        if (m < 1 && suitT > 2) suitAt.position.addScaledVector(v.setZ(0).normalize(), 1 - m)
        suitAt.rotation.set(0.16 - back * 0.5 + Math.sin(time * 0.4) * 0.05, back * 0.7, back * 0.8 + Math.sin(time * 0.3) * 0.06)
        suit.update(dt)
      }

      // ---- things float, and your body pushes them
      for (const { g, v: vel, w } of junk) {
        const d = v.copy(g.position).sub(cam.position)
        const m = d.length()
        if (m < 0.62) vel.addScaledVector(d.divideScalar(Math.max(0.1, m)), dt * 1.8)
        g.position.addScaledVector(vel, dt)
        const r = Math.hypot(g.position.x, g.position.y)
        const room = roomAt(g.position.z) + 0.12
        if (r > room) {
          v.set(g.position.x / r, g.position.y / r, 0)
          const n = vel.dot(v)
          if (n > 0) vel.addScaledVector(v, -1.5 * n)
          g.position.x *= room / r
          g.position.y *= room / r
        }
        if ((g.position.z > -0.6 && vel.z > 0) || (g.position.z < -22 && vel.z < 0) || (Math.abs(g.position.z - HATCH_Z) < 0.6 && (g.position.z - HATCH_Z) * vel.z < 0)) vel.z *= -0.6
        if (vel.length() > 0.6) vel.multiplyScalar(0.97)
        g.rotation.x += w.x * dt
        g.rotation.y += w.y * dt
        g.rotation.z += w.z * dt
      }
      const fp = flakeGeo.attributes.position as THREE.BufferAttribute
      const wrap = (n: number, c0: number) => c0 + ((((n - c0) % BOX) + BOX * 1.5) % BOX) - BOX / 2
      flakes.forEach((f, i) => {
        f.x += dt * 0.03 * Math.sin(i)
        f.y += dt * 0.03 * Math.cos(i * 1.7)
        fp.setXYZ(i, wrap(f.x, s.x), wrap(f.y, s.y), wrap(f.z, s.z))
      })
      fp.needsUpdate = true

      // ---- hands
      const busy = s.work > 0
      reach += ((busy ? 1 : 0) - reach) * Math.min(1, dt * 7)
      hands.forEach((h, i) => {
        const side = i ? -1 : 1
        const carry = i === 1 && (s.people.nina.state === 'held' || s.people.tito.state === 'held') ? 1 : 0
        const tug = busy ? Math.sin(time * 9 + side) * 0.014 : Math.sin(time * 1.1 + side) * 0.006
        h.position.set(side * (0.36 - reach * 0.2) - carry * 0.02, -0.37 + reach * 0.15 + tug, -0.52 - reach * 0.12 - inp.y * 0.02 - carry * 0.12)
        h.rotation.set(0.1 + reach * 0.25, side * (0.08 + reach * 0.24), side * (0.2 + reach * 0.3))
      })

      renderer.toneMappingExposure = 0.95
      renderer.render(out, camOut)
      renderer.toneMappingExposure = 1.12
      renderer.clearDepth()
      renderer.render(inside, cam)
    },
    dispose() {
      ro.disconnect()
      for (const root of [out, near, cabin, inside])
        root.traverse((o) => {
          const m = o as THREE.Mesh
          m.geometry?.dispose?.()
          ;(m.material as THREE.Material | undefined)?.dispose?.()
        })
      trash.forEach((x) => x.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
