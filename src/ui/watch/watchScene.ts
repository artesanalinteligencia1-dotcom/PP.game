import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mulberry32 } from '../../engine/rng'
import type { Wave } from '../../engine/watch'
import { softTexture } from '../launch/three/common'
import { inkMaterial, inkNormals, makeDresser } from '../moon/moonModels'

// Your spacecraft, drawn over a painted sky (the canvas is transparent). It is the one of "The Thread": the same wings
// you will have to go out and free one day. It only draws: the rules of each moment live in src/engine/watch.ts.

export interface Frame {
  dt: number
  /** far = the calm between moments · axis = seen from behind, for turning · close = its instruments */
  view: 'far' | 'axis' | 'close'
  roll?: number
  /** 0 day, 1 night */
  night: number
  /** 0..1, the camera shakes */
  shake?: number
  /** 0..1, the light of the instruments looking down */
  beam?: number
  /** 0..1, how close the wave is */
  storm?: number
  junk?: { waves: Wave[]; t: number }
  /** the path to keep, drawn behind the wings: 0 = off it, 1 = on it */
  path?: number
  /** nothing works any more */
  dead?: boolean
}
export interface WatchScene {
  draw: (f: Frame) => void
  /** how much of the wings is left, 0..1; what breaks flies away */
  wings: (left: number) => void
  dispose: () => void
}

const PANELS = 5
const PANEL_W = 1.6
/** half a wingspan, in metres: the unit of the junk's coordinates */
const SPAN = 1.42 + PANELS * PANEL_W
const VIEWS = {
  far: { at: new THREE.Vector3(-13, 8, 27), look: new THREE.Vector3(-5.2, 1.6, 0) },
  axis: { at: new THREE.Vector3(0, 0, 33), look: new THREE.Vector3(0, 0, 0) },
  close: { at: new THREE.Vector3(-9, 6.5, 14), look: new THREE.Vector3(-3.4, 1, 0) },
}

export function createWatchScene(el: HTMLElement, models: GLTF, seed: number, calm: boolean, named: boolean): WatchScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio))
  renderer.setClearColor(0, 0)
  el.appendChild(renderer.domElement)
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' })
  const rnd = mulberry32(seed + 5)
  const trash: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (trash.push(x), x)
  const steps = keep(new THREE.DataTexture(new Uint8Array([46, 124, 198, 255]), 4, 1, THREE.RedFormat))
  steps.minFilter = steps.magFilter = THREE.NearestFilter
  steps.needsUpdate = true

  const scene = new THREE.Scene()
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400)
  cam.position.copy(VIEWS.far.at)
  const look = VIEWS.far.look.clone()
  const kit = keep(makeDresser(models, steps, new THREE.Vector3(0.7, 0.6, 0.6).normalize()))
  const sat = new THREE.Group()
  scene.add(sat)
  const put = (name: string, x: number, y: number, z: number, parent: THREE.Object3D, ink = 0.035) => {
    const o = kit.dress(kit.part(name), { ink, shadows: false })
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  put('Eva_body', 0, 0, 0, sat)
  if (named) put('Eva_name', 0, 0, 0, sat, 0)
  put('Eva_memory', 0, 1.15, -5.6 + 4.4, sat, 0.02)
  const wings = [1, -1].map((side) => {
    const root = new THREE.Group()
    root.position.set(side * 1.42, -0.3, 0)
    root.scale.x = side
    sat.add(root)
    return Array.from({ length: PANELS }, (_, i) => {
      const p = put('Eva_panel', i * PANEL_W, 0, 0.05, root, 0.03)
      p.rotation.y = i % 2 ? -0.06 : 0.06
      return p
    })
  })
  // broken pieces of wing, flying away
  const loose: { o: THREE.Object3D; v: THREE.Vector3; w: THREE.Vector3; age: number }[] = []

  const sun = new THREE.DirectionalLight(0xffffff, 3)
  const sky = new THREE.HemisphereLight(0x59608c, 0x8fb8ff, 1.2)
  scene.add(sun, sky)
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: keep(softTexture('255,214,140')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  glow.position.set(0, -1.6, 1.2)
  scene.add(glow)
  // the look of the instruments: a cone of light towards the ground
  const beam = new THREE.Mesh(
    keep(new THREE.ConeGeometry(4.6, 26, 28, 1, true).translate(0, -13, 0)),
    keep(new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })),
  )
  beam.position.set(0, -1, 0)
  sat.add(beam)

  // ---- junk: what comes, and the red mark where it will cross
  const shardGeo = [0, 1, 2].map((k) => {
    const g = keep(new THREE.IcosahedronGeometry(1, 0))
    const p = g.attributes.position
    const r = mulberry32(seed + 90 + k)
    const at = new Map<string, number>()
    for (let i = 0; i < p.count; i++) {
      const key = `${p.getX(i).toFixed(2)}${p.getY(i).toFixed(2)}${p.getZ(i).toFixed(2)}`
      const f = at.get(key) ?? at.set(key, 0.55 + r() * 0.75).get(key)!
      p.setXYZ(i, p.getX(i) * f * 1.3, p.getY(i) * f * 0.7, p.getZ(i) * f)
    }
    g.computeVertexNormals()
    inkNormals(g)
    return g
  })
  const shardMat = keep(new THREE.MeshToonMaterial({ color: 0xb9ad9a, gradientMap: steps }))
  const shardInk = keep(inkMaterial(0.06))
  const ringGeo = keep(new THREE.RingGeometry(0.86, 1, 40))
  const crossGeo = keep(new THREE.PlaneGeometry(1.7, 0.2))
  const markMat = () => keep(new THREE.MeshBasicMaterial({ color: 0xff3b4e, transparent: true, depthTest: false, depthWrite: false }))
  const junk = Array.from({ length: 22 }, (_, i) => {
    const o = new THREE.Group()
    o.add(new THREE.Mesh(shardGeo[i % 3], shardMat), new THREE.Mesh(shardGeo[i % 3], shardInk))
    const mark = new THREE.Group()
    const mat = markMat()
    const ring = new THREE.Mesh(ringGeo, mat)
    const a = new THREE.Mesh(crossGeo, mat)
    const b = new THREE.Mesh(crossGeo, mat)
    a.rotation.z = 0.8
    b.rotation.z = -0.76
    mark.add(ring, a, b)
    mark.renderOrder = 5
    mark.children.forEach((c) => (c.renderOrder = 5))
    o.visible = mark.visible = false
    scene.add(o, mark)
    return { o, mark, ring, a, b, mat, spin: new THREE.Vector3(rnd() * 5, rnd() * 5, rnd() * 5) }
  })

  // ---- the path: two long rails behind the wings, and the wind that comes along them
  const railMat = keep(new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, depthWrite: false }))
  const rails = new THREE.Group()
  for (const y of [-1, 1]) {
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(SPAN * 3, 0.14)), railMat)
    m.position.set(0, y * SPAN * 0.27, -3)
    rails.add(m)
  }
  scene.add(rails)
  const STREAKS = 90
  const streak = Array.from({ length: STREAKS }, () => new THREE.Vector3((rnd() - 0.5) * 60, (rnd() - 0.5) * 34, -rnd() * 160))
  const streakGeo = keep(new THREE.BufferGeometry())
  streakGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STREAKS * 6), 3))
  const streakMat = keep(new THREE.LineBasicMaterial({ color: 0xf3e3c4, transparent: true, opacity: 0 }))
  const streaks = new THREE.LineSegments(streakGeo, streakMat)
  streaks.frustumCulled = false
  scene.add(streaks)

  const resize = () => {
    const W = el.clientWidth
    const H = el.clientHeight
    if (!W || !H) return
    renderer.setSize(W, H, false)
    cam.aspect = W / H
    cam.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(el)

  let time = 0
  let roll = 0
  let tumble = 0
  let gone = 0
  const at = new THREE.Vector3()
  const to = new THREE.Vector3()
  return {
    wings(left) {
      const lost = Math.min(PANELS * 2, Math.round((1 - left) * PANELS * 2))
      for (; gone < lost; gone++) {
        const side = gone % 2
        const p = wings[side][PANELS - 1 - Math.floor(gone / 2)]
        const where = p.getWorldPosition(new THREE.Vector3())
        const turn = p.getWorldQuaternion(new THREE.Quaternion())
        p.removeFromParent()
        p.position.copy(where)
        p.quaternion.copy(turn)
        scene.add(p)
        loose.push({ o: p, v: where.clone().multiplyScalar(0.25).add(new THREE.Vector3(0, 0, 5)), w: new THREE.Vector3(rnd() * 4 - 2, rnd() * 4 - 2, rnd() * 4 - 2), age: 0 })
      }
    },
    draw(f) {
      time += f.dt
      const view = VIEWS[f.view]
      const k = 1 - Math.exp(-f.dt * (f.view === 'axis' ? 5 : 2.4))
      at.copy(view.at)
      // narrow windows: stand further back
      if (cam.aspect < 1.5) at.multiplyScalar(1.5 / Math.max(0.6, cam.aspect))
      cam.position.lerp(at, k)
      look.lerp(view.look, k)
      const sh = (calm ? 0.15 : 1) * (f.shake ?? 0)
      to.copy(look).add(new THREE.Vector3(Math.sin(time * 61) * sh, Math.cos(time * 47) * sh, 0))
      cam.lookAt(to)

      roll += ((f.roll ?? 0) - roll) * (f.view === 'axis' ? 1 : k)
      tumble = f.dead ? tumble + f.dt : tumble * Math.exp(-f.dt * 1.6)
      const idle = f.view === 'axis' ? 0 : 1
      const sway = calm ? 0.3 : 1
      sat.rotation.set(idle * (0.12 + Math.sin(time * 0.31) * 0.06 * sway) + tumble * 0.35, idle * (-0.25 + Math.sin(time * 0.23) * 0.12 * sway) + tumble * 0.21, roll + idle * Math.sin(time * 0.19) * 0.08 * sway + tumble * 0.16)

      const day = 1 - f.night
      sun.position.set(20 * Math.cos(f.night * 2.2), 14, 20)
      sun.intensity = f.dead ? 0.35 : 0.35 + 3 * day + (f.storm ?? 0) * 4
      sun.color.setRGB(1, 0.72 + 0.28 * day, 0.5 + 0.46 * day)
      sky.intensity = f.dead ? 0.25 : 0.45 + 0.8 * day
      beam.material.opacity = (f.beam ?? 0) * (0.1 + 0.03 * Math.sin(time * 9))
      beam.visible = beam.material.opacity > 0.001
      glow.material.opacity = f.dead ? 0 : 0.25 + 0.5 * f.night
      glow.scale.setScalar(1.6 + (f.beam ?? 0) * 2)

      // ---- junk
      let n = 0
      if (f.junk)
        for (const w of f.junk.waves) {
          const left = w.at - f.junk.t
          for (const p of w.pieces) {
            const j = junk[n++]
            if (!j) break
            j.o.visible = left < 2.4 && left > -0.6
            j.mark.visible = left < 1.9 && left > -0.12
            if (!j.o.visible) continue
            const size = p.r * SPAN
            j.o.position.set(p.x * SPAN, p.y * SPAN, -left * 62)
            j.o.scale.setScalar(size)
            j.o.rotation.set(j.spin.x + time * 2, j.spin.y + time * 3, j.spin.z)
            const near = Math.min(1, Math.max(0, 1 - left / 1.9))
            j.mark.position.set(p.x * SPAN, p.y * SPAN, 0.6)
            j.ring.scale.setScalar(size * (1.1 + (1 - near) * 5))
            j.a.scale.setScalar(size)
            j.b.scale.setScalar(size)
            j.mat.opacity = 0.25 + 0.75 * near
          }
        }
      for (; n < junk.length; n++) junk[n].o.visible = junk[n].mark.visible = false

      // ---- path and wind
      rails.visible = f.path !== undefined
      const windy = f.path !== undefined || !!f.junk
      if (rails.visible) {
        railMat.color.setHex(f.path! > 0.5 ? 0xffd27a : 0xff3b4e)
        railMat.opacity = 0.65 + 0.35 * f.path!
      }
      streakMat.opacity += ((windy ? 0.5 : 0) - streakMat.opacity) * k
      if (streakMat.opacity > 0.01) {
        const pos = streakGeo.attributes.position as THREE.BufferAttribute
        streak.forEach((s, i) => {
          s.z += f.dt * (calm ? 30 : 95)
          if (s.z > 30) s.z -= 190
          pos.setXYZ(i * 2, s.x, s.y, s.z)
          pos.setXYZ(i * 2 + 1, s.x, s.y, s.z - 5)
        })
        pos.needsUpdate = true
      }
      streaks.visible = streakMat.opacity > 0.01

      for (const l of loose) {
        l.age += f.dt
        l.o.position.addScaledVector(l.v, f.dt)
        l.o.rotation.x += l.w.x * f.dt
        l.o.rotation.y += l.w.y * f.dt
        l.o.visible = l.age < 7
      }
      renderer.render(scene, cam)
    },
    dispose() {
      ro.disconnect()
      trash.forEach((x) => x.dispose())
      glow.material.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
