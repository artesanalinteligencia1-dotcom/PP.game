import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mulberry32 } from '../../engine/rng'
import type { CrewId } from '../../engine/moon'
import { DAY_S, HATCH, LATCH, LINE_M, SAT, STRAP, WING, WING_S, dist3, type P3, type Walk3 } from '../../engine/thread'
import { SITE, geoVec, headingAt, makeRealEarth } from '../launch/three/earth3d'
import { softTexture } from '../launch/three/common'
import dayUrl from '../../assets/textures/earth-day-4k.jpg'
import nightUrl from '../../assets/textures/earth-night-4k.jpg'
import { CREW_COLOR, makeDresser } from './moonModels'

// "The Thread" from inside the helmet. Two pictures, one over the other: the real Earth, the Sun and the stars
// (kilometres) and the satellite, the ship and the crew (metres). It only draws the state of `src/engine/thread.ts`.

export interface Pin {
  /** −1..1 across and up the window; `off` = outside the view, kept at the edge */
  x: number
  y: number
  off: boolean
}
export interface ThreadScene {
  draw: (s: Walk3, look: { yaw: number; pitch: number }, inp: { x: number; y: number; brake: boolean }, dt: number) => void
  pin: (p: P3, direction?: boolean) => Pin
  dispose: () => void
}

const FOV = 70
const ALT_KM = 430
/** the ship flies nose down: the Earth fills the lower half of the window */
const NOSE = 0.3
const rad = Math.PI / 180
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** A gas puff as a comic draws it: white, with an ink edge. */
function inkPuff() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  for (const [color, grow] of [['#1a1622', 4], ['#ffffff', 0]] as const) {
    g.fillStyle = color
    g.beginPath()
    for (const [x, y, r] of [[24, 34, 14], [40, 30, 15], [32, 22, 12], [34, 42, 11]]) {
      g.moveTo(x + r + grow, y)
      g.arc(x, y, r + grow, 0, 6.29)
    }
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function createThreadScene(el: HTMLElement, models: GLTF, crew: [CrewId, CrewId], seed: number, calm: boolean): ThreadScene {
  const [youId, mateId] = crew
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = true
  renderer.autoClear = false
  el.appendChild(renderer.domElement)
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' })
  const rnd = mulberry32(seed + 11)
  const trash: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (trash.push(x), x)
  const steps = keep(new THREE.DataTexture(new Uint8Array([46, 124, 198, 255]), 4, 1, THREE.RedFormat))
  steps.minFilter = steps.magFilter = THREE.NearestFilter
  steps.needsUpdate = true
  const sunDir = new THREE.Vector3(0.7, 0.6, 0.6).normalize()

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
  const starMat = new THREE.PointsMaterial({ color: 0xf3e9d8, size: 2.4, sizeAttenuation: false, transparent: true, depthWrite: false })
  out.add(new THREE.Points(starGeo, starMat))
  const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,226,170')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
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
  const toward = headingAt(up, 60) // over the Andes and on to the Amazon
  const toSite = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, toward).negate().normalize(), up.clone().normalize(), toward.clone().normalize().negate())).invert()
  earth.group.position.set(0, -6371 - ALT_KM, 0)
  out.add(earth.group)

  // ============================================================ within reach, in metres
  const near = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.04, 400)
  cam.rotation.order = 'YXZ'
  near.add(cam)
  const kit = keep(makeDresser(models, steps, sunDir))
  const put = (name: string, x: number, y: number, z: number, parent: THREE.Object3D, ink = 0.013) => {
    const o = kit.dress(kit.part(name), { ink })
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  put('Eva_ship', 0, 0, 0, near)
  const sat = new THREE.Group()
  sat.position.set(SAT.x, SAT.y, SAT.z)
  near.add(sat)
  put('Eva_body', 0, 0, 0, sat)
  put('Eva_name', 0, 0, 0, sat, 0)
  put('Eva_latch', 1.5, LATCH.y, 1.47, sat, 0.008)
  const lever = put('Eva_lever', 1.62, LATCH.y, 1.62, sat, 0.007)
  const memory = put('Eva_memory', 0, 1.15, -5.6, sat, 0.009)
  const straps = [put('Eva_strap0', 1.84, STRAP.y, 0, sat, 0.009), put('Eva_strap1', 1.84, STRAP.y, 0, sat, 0.009)]
  const wing = (side: 1 | -1) => {
    const root = new THREE.Group()
    root.position.set(side * 1.42, 0, 0)
    root.scale.x = side
    sat.add(root)
    const leaves = Array.from({ length: WING.panels }, () => put('Eva_panel', 0, 0, 0, root, 0.01))
    return {
      root,
      /** 0 = folded like an accordion, 1 = flat; `bend` = how much it whips */
      open(k: number, bend: number) {
        const a = (88 - 84 * k) * rad
        let x = 0
        let z = 0.8 * Math.sin(a)
        leaves.forEach((p, i) => {
          const f = (i % 2 ? -a : a) + bend * (i + 1) * 0.35
          p.position.set(x, 0, z)
          p.rotation.y = f
          x += Math.cos(f) * WING.width
          z -= Math.sin(f) * WING.width
        })
      },
    }
  }
  const good = wing(-1)
  good.open(1, 0)
  const stuck = wing(1)

  // ---- light: the Sun, the blue glow of the Earth, your lamp, the door of the ship
  const sun = new THREE.DirectionalLight(0xffffff, 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 70 })
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.03
  sun.target.position.set(0, 0, -11)
  const sky = new THREE.HemisphereLight(0x59608c, 0x8fb8ff, 1)
  const lamp = new THREE.SpotLight(0xffecc8, 0, 40, 0.5, 0.55, 0.5)
  lamp.position.set(0.12, 0.16, 0)
  lamp.target.position.set(0, -0.03, -4)
  cam.add(lamp, lamp.target)
  const door = new THREE.PointLight(0xffc87a, 4, 9, 1.4)
  door.position.set(0, 0, 0.7)
  near.add(sun, sun.target, sky, door)
  const doorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,200,110')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  doorGlow.position.set(0, 0, 1.1)
  near.add(doorGlow)

  // ---- your companion
  const holder = new THREE.Group()
  const mate = kit.person(mateId, true)
  mate.root.position.y = -1.05
  mate.ground(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), false)
  holder.add(mate.root)
  near.add(holder)
  // the lamp on the helmet: all you see of them at night
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,120,80')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
  beacon.position.set(0, 0.85, 0)
  holder.add(beacon)
  const spin = new THREE.Vector3(0.5 + rnd() * 0.4, 0.3 + rnd() * 0.4, 0.6 + rnd() * 0.3)

  // ---- the lines: one tube each, redrawn as they float
  const cord = (color: number, r: number, n = 34) => {
    const sides = 6
    const make = (k: number, mat: THREE.Material) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * sides * 3), 3))
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n + 1) * sides * 3), 3))
      const idx: number[] = []
      for (let i = 0; i < n; i++)
        for (let j = 0; j < sides; j++) {
          const a = i * sides + j
          const b = i * sides + ((j + 1) % sides)
          idx.push(a, b, a + sides, b, b + sides, a + sides)
        }
      g.setIndex(idx)
      const m = new THREE.Mesh(g, mat)
      m.frustumCulled = false
      near.add(m)
      return { m, g, k }
    }
    const both = [make(1, new THREE.MeshToonMaterial({ color, gradientMap: steps, side: THREE.DoubleSide })), make(1.75, new THREE.MeshBasicMaterial({ color: 0x0c0a10, side: THREE.BackSide }))]
    const pts = Array.from({ length: n + 1 }, () => new THREE.Vector3())
    const tan = new THREE.Vector3()
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    return {
      show: (on: boolean) => both.forEach((x) => (x.m.visible = on)),
      /** from A to B with `loose` metres of slack floating around the straight way */
      lay(A: THREE.Vector3, B: THREE.Vector3, loose: number, time: number) {
        const amp = Math.min(2.4, Math.sqrt(Math.max(0, loose)) * 0.5)
        tan.copy(B).sub(A).normalize()
        a.set(0, 1, 0).cross(tan)
        if (a.lengthSq() < 0.01) a.set(1, 0, 0)
        a.normalize()
        b.crossVectors(tan, a)
        pts.forEach((p, i) => {
          const t = i / n
          const w = Math.sin(t * Math.PI) * amp
          p.lerpVectors(A, B, t)
          p.addScaledVector(a, w * (Math.sin(t * 7 + time * 0.35) * 0.7 + 0.35))
          p.addScaledVector(b, w * (Math.sin(t * 10 + 1 - time * 0.28) * 0.5 - 0.5))
        })
        for (const { g, k } of both) {
          const pos = g.attributes.position as THREE.BufferAttribute
          const nor = g.attributes.normal as THREE.BufferAttribute
          pts.forEach((p, i) => {
            tan.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize()
            a.set(0.13, 1, 0.07).cross(tan).normalize()
            b.crossVectors(tan, a)
            for (let j = 0; j < sides; j++) {
              const c = Math.cos((j / sides) * 6.283)
              const s = Math.sin((j / sides) * 6.283)
              const nx = a.x * c + b.x * s
              const ny = a.y * c + b.y * s
              const nz = a.z * c + b.z * s
              pos.setXYZ(i * sides + j, p.x + nx * r * k, p.y + ny * r * k, p.z + nz * r * k)
              nor.setXYZ(i * sides + j, nx, ny, nz)
            }
          })
          pos.needsUpdate = nor.needsUpdate = true
        }
      },
    }
  }
  const mine = cord(0xf2b134, 0.022, 60)
  const theirs = cord(CREW_COLOR[mateId], 0.022)
  const hook = new THREE.Vector3(-0.82, 0.02, 1.05)
  const hookMate = new THREE.Vector3(1.12, 0.95, -13.4)
  const freeEnd = new THREE.Vector3()

  // ---- your hands on the jet pack
  const hands = ([['hand_R', 'Eva_arm_R', 1], ['hand_L', 'Eva_arm_L', -1]] as const).map(([h, a, side]) => {
    const pivot = new THREE.Group()
    const hand = kit.dress(kit.part(h), { mark: CREW_COLOR[youId], ink: 0.003, shadows: false })
    hand.rotation.y = Math.PI
    pivot.add(hand)
    const rest = kit.dress(kit.part(a), { mark: CREW_COLOR[youId], ink: 0.003, shadows: false })
    rest.rotation.y = Math.PI
    rest.position.set(side * 0.37, -0.42, -0.5)
    cam.add(pivot, rest)
    return { pivot, rest, side }
  })
  const cutter = kit.dress(kit.part('Eva_cutter'), { mark: CREW_COLOR[youId], ink: 0.0025, shadows: false })
  cutter.rotation.y = Math.PI
  cutter.position.y = 0.01
  hands[0].pivot.add(cutter)

  // ---- small things that make emptiness readable: ice flakes, gas, chips of metal
  const FLAKES = 260
  const BOX = 26
  const flakes = Array.from({ length: FLAKES }, () => new THREE.Vector3(rnd() * BOX, rnd() * BOX, rnd() * BOX))
  const flakeGeo = new THREE.BufferGeometry()
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FLAKES * 3), 3))
  const flakeMat = new THREE.PointsMaterial({ color: 0xfff4e0, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false })
  const flake = new THREE.Points(flakeGeo, flakeMat)
  flake.frustumCulled = false
  near.add(flake)
  const puffTex = keep(inkPuff())
  const puffs = Array.from({ length: 26 }, () => {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false }))
    m.visible = false
    near.add(m)
    return { m, v: new THREE.Vector3(), age: 9 }
  })
  let nextPuff = 0
  let puffAt = 0
  const CHIPS = 46
  const chips = Array.from({ length: CHIPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3() }))
  const chipGeo = new THREE.BufferGeometry()
  chipGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CHIPS * 3), 3))
  const chip = new THREE.Points(chipGeo, new THREE.PointsMaterial({ color: 0xffd27a, size: 3.4, sizeAttenuation: false }))
  chip.visible = false
  chip.frustumCulled = false
  near.add(chip)
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,220,140')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  spark.position.set(STRAP.x + 0.02, STRAP.y, STRAP.z - 0.1)
  near.add(spark)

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
  let reach = 0
  let grab = 0
  let opened = 0
  let snapped = false
  let torn = 0
  let turned = 0
  const X = new THREE.Vector3(1, 0, 0)
  const nose = new THREE.Quaternion().setFromAxisAngle(X, -NOSE)
  const noseBack = nose.clone().invert()
  const sunFar = new THREE.Vector3()
  const v = new THREE.Vector3()
  const w = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const waist = new THREE.Vector3()
  const warm = new THREE.Color(0xff9a4a)
  const white = new THREE.Color(0xfff4e2)

  return {
    pin(p, direction = false) {
      v.set(p.x, p.y, p.z)
      if (!direction) v.sub(cam.position)
      v.applyQuaternion(q.copy(cam.quaternion).invert())
      const h = Math.tan((FOV * rad) / 2)
      const z = Math.max(0.001, Math.abs(v.z))
      let x = v.x / (z * h * cam.aspect)
      let y = v.y / (z * h)
      const behind = v.z > 0
      if (behind && Math.hypot(x, y) < 0.02) y = -1 // exactly behind: either way will do
      // behind you: push it to the edge on the side you should turn to
      const over = Math.max(Math.abs(x) / 0.84, y > 0 ? y / 0.7 : -y / 0.58)
      const off = behind || over > 1
      if (off && over > 0) {
        x /= over
        y /= over
      }
      return { x, y, off }
    },
    draw(s, look, inp, dt) {
      time += dt
      const shake = calm ? 0 : s.knock
      const n1 = Math.sin(time * 61) * 0.6 + Math.sin(time * 97 + 1) * 0.4
      const n2 = Math.sin(time * 73 + 2) * 0.6 + Math.sin(time * 109) * 0.4
      cam.position.set(s.x, s.y, s.z)
      cam.rotation.set(look.pitch + n1 * shake * 0.05, look.yaw + n2 * shake * 0.05, (calm ? 0 : Math.sin(time * 0.35) * 0.022) + shake * shake * 0.35)
      cam.updateMatrixWorld()
      camOut.quaternion.copy(nose).multiply(cam.quaternion)

      // ---- the Sun goes down on your right
      const k = Math.min(1.2, s.t / DAY_S)
      const e = (44 - 65.5 * k) * rad
      const a = (28 + 70 * k) * rad
      sunFar.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
      sunDir.copy(sunFar).applyQuaternion(noseBack)
      const high = e / rad
      const light = smooth(-21.2, -17.5, high)
      const dusk = 1 - smooth(-19, 6, high)
      sun.position.copy(sun.target.position).addScaledVector(sunDir, 34)
      sun.color.copy(white).lerp(warm, dusk)
      sun.intensity = 3.3 * light
      sky.intensity = 0.34 + 0.95 * smooth(-16, 14, high)
      lamp.intensity = 4.4 * (1 - smooth(-19, -4, high))
      door.intensity = 3 + 5 * (1 - light)
      disc.position.copy(sunFar).multiplyScalar(6000)
      glare.position.copy(sunFar).multiplyScalar(5900)
      glare.scale.setScalar(4600 - dusk * 1400)
      ;(glare.material as THREE.SpriteMaterial).opacity = 0.95 * light
      ;(glare.material as THREE.SpriteMaterial).color.copy(white).lerp(warm, dusk)
      starMat.opacity = 0.6 + 0.4 * (1 - light)
      doorGlow.scale.setScalar(2.6 + (1 - light) * 1.8)
      ;(doorGlow.material as THREE.SpriteMaterial).opacity = 0.16 + 0.4 * (1 - light)
      earth.group.quaternion.setFromAxisAngle(X, (s.t * 7.6 * 1.6) / 6371 + 0.05).multiply(toSite)
      earth.setSun(sunFar)
      earth.update(time)

      // ---- the satellite and its jammed wing
      if (s.open !== null && !snapped) {
        snapped = true
        chip.visible = true
        for (const c of chips) {
          c.p.set(STRAP.x, STRAP.y + (rnd() - 0.5) * 0.4, STRAP.z - rnd() * 1.4)
          c.v.set(rnd() * 3, (rnd() - 0.5) * 3, (rnd() - 0.3) * 3)
        }
      }
      const o = s.open ?? 0
      if (s.open === null) opened = 0
      else opened = 1 - Math.exp(-o * 4.2) * Math.cos(o * 6.5)
      const loose = s.open !== null && !s.latched && !s.dead ? smooth(0.4, 2, o) * (0.35 + (o / WING_S) ** 1.6) : 0
      stuck.open(opened, loose * (0.1 * Math.sin(time * 3.4) + 0.05 * Math.sin(time * 7.3)))
      if (s.open !== null && s.dead && !s.latched) {
        torn += dt
        stuck.root.position.x = 1.42 + torn * 0.9
        stuck.root.position.y = torn * 0.45
        stuck.root.position.z = -torn * 0.6
        stuck.root.rotation.set(torn * 0.16, torn * 0.1, torn * 0.24)
      } else stuck.root.rotation.set(loose * 0.05 * Math.sin(time * 5.1), 0, loose * 0.16 * Math.sin(time * 2.9))
      sat.rotation.z = loose * 0.012 * Math.sin(time * 5.7)
      straps.forEach((x, i) => {
        const f = snapped ? o : 0
        x.visible = f < 14
        const d = i ? -1 : 1
        x.position.set(1.84 + f * 0.9, STRAP.y + f * 0.24 * d, f * 0.8 * d + (s.target === 'strap' && s.work > 0 ? Math.sin(time * 50) * 0.008 : 0))
        x.rotation.set(f * 0.9, f * 1.3 * d, f * 0.5)
      })
      if (chip.visible) {
        const p = chipGeo.attributes.position as THREE.BufferAttribute
        chips.forEach((c, i) => {
          c.p.addScaledVector(c.v, dt)
          p.setXYZ(i, c.p.x, c.p.y, c.p.z)
        })
        p.needsUpdate = true
      }
      turned += ((s.latched ? 1 : s.target === 'latch' ? s.work * 0.85 : 0) - turned) * Math.min(1, dt * 9)
      lever.rotation.z = 0.7 - turned * 2.1
      memory.visible = !s.memory
      const cutting = s.target === 'strap' && s.work > 0
      ;(spark.material as THREE.SpriteMaterial).opacity = cutting ? 0.5 + 0.5 * Math.sin(time * 47) : 0
      spark.scale.setScalar(cutting ? 0.25 + 0.25 * Math.abs(Math.sin(time * 31)) : 0.01)

      // ---- your companion
      const c = s.mate
      if (c.state === 'work') {
        holder.position.set(c.x, c.y + Math.sin(time * 0.8) * 0.03, c.z)
        holder.rotation.set(0, -Math.PI / 2 + Math.sin(time * 0.3) * 0.08, 0.14)
        mate.play('Fix')
      } else if (c.state === 'held') {
        // face to face, holding your arm
        grab = Math.min(1, grab + dt * 1.8)
        v.set(-1.02, -0.5, -1.3).applyQuaternion(cam.quaternion).add(cam.position)
        holder.position.lerp(v, grab >= 1 ? 1 : Math.min(1, dt * 7))
        w.set(0, 0, 0)
        q.setFromEuler(new THREE.Euler(look.pitch * 0.6, look.yaw + 0.55, 0.08 + Math.sin(time * 0.6) * 0.04, 'YXZ'))
        holder.quaternion.slerp(q, grab >= 1 ? 1 : Math.min(1, dt * 6))
        mate.play('Hold', 1 - c.cold * 0.8)
      } else {
        holder.position.set(c.x, c.y, c.z)
        holder.rotation.x += spin.x * dt
        holder.rotation.y += spin.y * dt
        holder.rotation.z += spin.z * dt
        mate.play('Tumble', 1 - c.cold * 0.9)
      }
      mate.update(dt)
      const away = dist3(s, c)
      const blink = Math.sin(time * 5) > 0.2 ? 1 : 0.15
      ;(beacon.material as THREE.SpriteMaterial).opacity = c.state === 'drift' || c.state === 'gone' ? blink * smooth(3, 12, away) : 0
      beacon.scale.setScalar(0.4 + away * 0.05)

      // ---- lines
      waist.set(-0.26, -0.62, 0.1).applyAxisAngle(w.set(0, 1, 0), look.yaw).add(cam.position)
      if (s.clipped) {
        freeEnd.copy(waist)
        mine.lay(hook, waist, LINE_M - dist3(s, HATCH), time)
      } else {
        freeEnd.addScaledVector(v.copy(hook).sub(freeEnd).normalize(), dt * 0.12)
        mine.lay(hook, freeEnd, 5, time * 1.4)
      }
      v.set(0, -0.12, -0.18).applyQuaternion(holder.quaternion).add(holder.position)
      if (c.state === 'work') theirs.lay(hookMate, v, 0.8, time)
      else {
        w.set(Math.sin(time * 0.7) * 0.5, -0.9, -1.4).applyQuaternion(holder.quaternion).add(v)
        theirs.lay(v, w, 1.2, time * 2)
      }
      theirs.show(c.state !== 'held')

      // ---- hands
      const busy = s.work > 0 || (s.target === 'reel' && s.taut === false && inp.brake === false && s.gas <= 0)
      reach += ((busy ? 1 : 0) - reach) * Math.min(1, dt * 7)
      const cut = s.open === null && dist3(s, STRAP) < 5
      cutter.visible = cut
      hands.forEach(({ pivot, rest, side }) => {
        const tug = busy ? Math.sin(time * 10 + side) * 0.013 : 0
        const r = side > 0 && cut ? Math.max(reach, 0.35) : reach
        const hold = side < 0 ? grab : 0
        const jx = side > 0 ? inp.x * 0.018 : 0
        const jy = side > 0 ? inp.y * 0.02 : inp.brake ? 0.02 : 0
        pivot.position.set(side * (0.37 - r * 0.2) + jx - hold * 0.05, -0.36 + r * 0.14 + tug + hold * 0.05, -0.5 - r * 0.12 - jy - hold * 0.16)
        pivot.rotation.set(0.05 + r * 0.22 + hold * 0.1, side * (0.05 + r * 0.24) + hold * 0.1, side * (0.12 + r * 0.3))
        rest.visible = r < 0.5 && hold < 0.5
      })

      // ---- jets: the gas goes the other way
      const pushing = !busy && s.gas > 0 && !s.over && (inp.brake || Math.hypot(inp.x, inp.y) > 0.1)
      if (pushing && time > puffAt) {
        puffAt = time + 0.07
        const p = puffs[nextPuff++ % puffs.length]
        const side = nextPuff % 2 ? 1 : -1
        const dir = inp.brake ? v.set(side * 0.7, 0.25, -0.7) : v.set(-inp.x, 0, inp.y || 0.15)
        p.v.copy(dir).normalize().multiplyScalar(3.2).applyQuaternion(cam.quaternion).add(w.set(s.vx, s.vy, s.vz))
        p.m.position.set(side * 0.62, -0.42, -0.75).applyQuaternion(cam.quaternion).add(cam.position)
        p.m.material.rotation = rnd() * 6
        p.age = 0
      }
      for (const p of puffs) {
        p.age += dt
        p.m.visible = p.age < 0.42
        if (!p.m.visible) continue
        p.m.position.addScaledVector(p.v, dt)
        p.m.scale.setScalar(0.05 + p.age * 0.5)
        ;(p.m.material as THREE.SpriteMaterial).opacity = 0.85 * (1 - p.age / 0.42)
      }
      const fp = flakeGeo.attributes.position as THREE.BufferAttribute
      const wrap = (n: number, c0: number) => c0 + ((((n - c0) % BOX) + BOX * 1.5) % BOX) - BOX / 2
      flakes.forEach((f, i) => fp.setXYZ(i, wrap(f.x, s.x), wrap(f.y, s.y), wrap(f.z, s.z)))
      fp.needsUpdate = true
      flakeMat.opacity = 0.2 + 0.4 * light

      renderer.clear()
      renderer.toneMappingExposure = 0.72 + 0.4 * (1 - light)
      renderer.render(out, camOut)
      renderer.toneMappingExposure = 1.12
      renderer.clearDepth()
      renderer.render(near, cam)
    },
    dispose() {
      ro.disconnect()
      for (const root of [out, near])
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
