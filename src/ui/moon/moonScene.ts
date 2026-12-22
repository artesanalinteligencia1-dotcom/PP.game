import * as THREE from 'three'
import { mulberry32 } from '../../engine/rng'
import { ICE_VALUE, siteQuality, slopeAt, type CrewId, type Lander, type MoonWorld, type Walker } from '../../engine/moon'
import { softTexture } from '../launch/three/common'
import earthUrl from '../../assets/textures/earth-day-1k.jpg'

// The Moon of "The Shadow", drawn like the project's illustrations: stepped (toon) light, ink outlines, a Sun that only
// skims the ground and a crater that is truly dark. It draws the engine's state (`src/engine/moon.ts`); no rules here.

const INK = 0x0c0a10
export const CREW_COLOR: Record<CrewId, number> = { goicochea: 0xe8e0cc, chicho: 0x7f8f5a, roberto: 0x5d7fa8, franchesca: 0xe0702f }

export interface MoonScene {
  /** one frame of the descent; the camera is at the pilot's eyes */
  drawLanding: (l: Lander, look: { yaw: number; pitch: number }, dt: number) => void
  /** one frame of the walk */
  drawWalk: (s: Walker, look: { yaw: number; pitch: number }, moving: number, dt: number) => void
  startWalk: (home: { x: number; z: number }) => void
  /** is this point inside the radio shadow of the rim? */
  mateAt: () => THREE.Vector3
  dispose: () => void
}

export function createMoonScene(el: HTMLElement, w: MoonWorld, mateId: CrewId, calm: boolean): MoonScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  el.appendChild(renderer.domElement)
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', display: 'block' })
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x05040a)
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 6000)
  camera.rotation.order = 'YXZ'
  scene.add(camera)
  const rnd = mulberry32(w.seed + 99)

  // four steps of light instead of a smooth ramp: the hand-drawn look
  const steps = new THREE.DataTexture(new Uint8Array([40, 120, 195, 255]), 4, 1, THREE.RedFormat)
  steps.minFilter = steps.magFilter = THREE.NearestFilter
  steps.needsUpdate = true
  const toon = (color: number, extra: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ color, gradientMap: steps, ...extra })
  const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide })
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, line = 0.05) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    if (line > 0) {
      // inverted hull: a slightly bigger black copy seen from inside
      geo.computeBoundingSphere()
      const o = new THREE.Mesh(geo, ink)
      o.scale.setScalar(1 + line / (geo.boundingSphere?.radius || 1))
      m.add(o)
    }
    return m
  }

  // ---- light
  const sun = new THREE.DirectionalLight(0xffedd2, 3.1)
  const sunDir = new THREE.Vector3(-1, 0.17, 0.42).normalize()
  sun.position.copy(sunDir).multiplyScalar(900)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 120, bottom: -120, near: 100, far: 1700 })
  sun.shadow.normalBias = 0.9
  const fill = new THREE.HemisphereLight(0x4a4f86, 0x1a1420, 0.5)
  scene.add(sun, sun.target, fill)
  const lamp = new THREE.SpotLight(0xfff1d6, 0, 70, 0.62, 0.7, 0.75)
  lamp.position.set(0.18, 0.12, 0)
  lamp.target.position.set(0, -0.12, -1)
  camera.add(lamp, lamp.target)

  // ---- ground: ink strokes on dust
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 512
    const y = rnd() * 512
    const len = 3 + rnd() ** 3 * 26
    g.strokeStyle = `rgba(30,22,34,${0.05 + rnd() * 0.22})`
    g.lineWidth = 0.6 + rnd() * 1.6
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + len * 0.5, y - len * 0.25, x + len, y + (rnd() - 0.5) * 5)
    g.stroke()
  }
  for (let i = 0; i < 90; i++) {
    const r = 2 + rnd() * 9
    g.strokeStyle = 'rgba(30,22,34,0.3)'
    g.lineWidth = 1.4
    g.beginPath()
    g.ellipse(rnd() * 512, rnd() * 512, r, r * 0.55, 0, 0.2, Math.PI + 0.4)
    g.stroke()
  }
  const dust = new THREE.CanvasTexture(c)
  dust.wrapS = dust.wrapT = THREE.RepeatWrapping
  dust.repeat.set(62, 62)
  dust.anisotropy = 8
  dust.colorSpace = THREE.SRGBColorSpace
  const SIZE = 760
  const ground = new THREE.PlaneGeometry(SIZE, SIZE, 340, 340).rotateX(-Math.PI / 2)
  const pos = ground.attributes.position as THREE.BufferAttribute
  const col = new Float32Array(pos.count * 3)
  const tint = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    // the last metres sink under the far plain, so no edge shows
    const edge = Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - 335) / 45)
    pos.setY(i, w.height(x, z) * (1 - edge) - edge * edge * 16)
    const k = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.sin(z * 0.03) * 2)
    tint.setHex(0xa7a7b0).lerp(new THREE.Color(0x7d7c8c), k * 0.6)
    col.set([tint.r, tint.g, tint.b], i * 3)
  }
  ground.setAttribute('color', new THREE.BufferAttribute(col, 3))
  ground.computeVertexNormals()
  const land = new THREE.Mesh(ground, new THREE.MeshToonMaterial({ vertexColors: true, map: dust, gradientMap: steps }))
  land.castShadow = land.receiveShadow = true
  scene.add(land)

  const far = new THREE.PlaneGeometry(9000, 9000, 150, 150).rotateX(-Math.PI / 2)
  const fp = far.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i)
    const z = fp.getZ(i)
    const r = Math.max(Math.abs(x), Math.abs(z))
    const hills = 90 * Math.max(0, Math.sin(x * 0.0021 + 1) * Math.cos(z * 0.0026)) ** 2 + 26 * Math.sin(x * 0.011) * Math.sin(z * 0.009 + 2)
    fp.setY(i, r < 400 ? -9 : -3 + hills * Math.min(1, (r - 400) / 700))
  }
  // a hole under the playable ground: the crater is deeper than this plain
  const inside = (i: number) => Math.max(Math.abs(fp.getX(i)), Math.abs(fp.getZ(i))) <= 301
  const tris = Array.from(far.index!.array)
  const kept: number[] = []
  for (let i = 0; i < tris.length; i += 3) if (!(inside(tris[i]) && inside(tris[i + 1]) && inside(tris[i + 2]))) kept.push(tris[i], tris[i + 1], tris[i + 2])
  far.setIndex(kept)
  far.computeVertexNormals()
  const farTint = new THREE.Color(0xa7a7b0).lerp(new THREE.Color(0x7d7c8c), 0.3)
  scene.add(new THREE.Mesh(far, toon(farTint.getHex())))

  // ---- boulders
  const rockGeo = new THREE.IcosahedronGeometry(1, 1)
  const rp = rockGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < rp.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(rp, i)
    const k = 0.82 + 0.32 * Math.abs(Math.sin(v.x * 5.1 + v.y * 3.7 + v.z * 7.3))
    rp.setXYZ(i, v.x * k, v.y * k * 0.8, v.z * k)
  }
  rockGeo.computeVertexNormals()
  const rocks = new THREE.InstancedMesh(rockGeo, toon(0x9695a0), w.rocks.length)
  const rockInk = new THREE.InstancedMesh(rockGeo, ink, w.rocks.length)
  const d = new THREE.Object3D()
  w.rocks.forEach((r, i) => {
    d.position.set(r.x, w.height(r.x, r.z) + r.s * 0.25, r.z)
    d.rotation.set(rnd() * 0.6, rnd() * 6.28, rnd() * 0.6)
    d.scale.setScalar(r.s)
    d.updateMatrix()
    rocks.setMatrixAt(i, d.matrix)
    d.scale.setScalar(r.s + 0.045 + r.s * 0.02)
    d.updateMatrix()
    rockInk.setMatrixAt(i, d.matrix)
  })
  rocks.castShadow = rocks.receiveShadow = true
  scene.add(rocks, rockInk)

  // ---- ice: crystals that answer the lamp
  const glow = softTexture('150,215,255')
  const ICE_LOOK = { frost: { color: 0xd6efff, h: 0.45, n: 4, glow: 0.8 }, ice: { color: 0x86d6ff, h: 0.85, n: 6, glow: 1.5 }, blue: { color: 0x2f74ff, h: 1.7, n: 9, glow: 4.2 } }
  const crystals = w.ice.map((i) => {
    const look = ICE_LOOK[i.kind]
    const grp = new THREE.Group()
    const m = toon(look.color, { emissive: look.color, emissiveIntensity: i.kind === 'blue' ? 0.5 : 0.16 })
    for (let k = 0; k < look.n; k++) {
      const a = rnd() * 6.28
      const r = (k === 0 ? 0 : 0.25 + rnd() * 0.55) * (look.h + 0.3)
      const h = look.h * (k === 0 ? 1.25 : 0.5 + rnd() * 0.6)
      const s = add(grp, new THREE.CylinderGeometry(0, h * 0.2 + 0.05, h, 5), m, Math.cos(a) * r, h * 0.42, Math.sin(a) * r, 0.02)
      s.rotation.set((rnd() - 0.5) * 0.8, rnd() * 3, (rnd() - 0.5) * 0.8)
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.25 }))
    halo.scale.setScalar(look.glow)
    halo.position.y = look.h * 0.5
    grp.add(halo)
    grp.position.set(i.x, w.height(i.x, i.z) - 0.05, i.z)
    scene.add(grp)
    return { id: i.id, grp, halo, kind: i.kind }
  })
  for (const i of w.ice.filter((x) => ICE_VALUE[x.kind] >= 20)) {
    const p = new THREE.PointLight(0x3f86ff, 14, 16, 1.4)
    p.position.set(i.x, w.height(i.x, i.z) + 1.4, i.z)
    scene.add(p)
  }

  // ---- the ship
  const ship = new THREE.Group()
  const gold = toon(0xe0a63a)
  const pale = toon(0xe8e0cc)
  const dark = toon(0x3a3640)
  add(ship, new THREE.CylinderGeometry(2.1, 2.3, 1.5, 8), gold, 0, 2.1, 0, 0.07)
  add(ship, new THREE.CylinderGeometry(1.2, 1.7, 1.9, 8), pale, 0, 3.8, 0, 0.07)
  add(ship, new THREE.SphereGeometry(0.55, 12, 8), dark, 0.9, 4, 1.1, 0.04)
  add(ship, new THREE.CylinderGeometry(0.4, 0.85, 0.9, 12), dark, 0, 0.95, 0, 0.05)
  add(ship, new THREE.CylinderGeometry(0.9, 0.12, 0.35, 14), pale, -0.7, 5.3, 0, 0.04)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const leg = add(ship, new THREE.CylinderGeometry(0.09, 0.09, 3.1, 6), dark, Math.cos(a) * 2.6, 1.25, Math.sin(a) * 2.6, 0.04)
    leg.rotation.set(-Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62, 'YXZ')
    add(ship, new THREE.CylinderGeometry(0.5, 0.6, 0.14, 12), gold, Math.cos(a) * 3.4, 0.08, Math.sin(a) * 3.4, 0.04)
  }
  for (let i = 0; i < 6; i++) add(ship, new THREE.BoxGeometry(0.9, 0.07, 0.1), pale, 0, 0.35 + i * 0.4, -2.55 + i * 0.06, 0.02)
  // the beacon is what you look for from inside the dark
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('255,190,90'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  beacon.position.y = 6.4
  const door = new THREE.PointLight(0xffb657, 30, 26, 1.3)
  door.position.set(0, 3.4, -3.4)
  ship.add(beacon, door)
  ship.visible = false
  scene.add(ship)

  // ---- the companion
  const suit = toon(0xf1ece0)
  const mark = toon(CREW_COLOR[mateId])
  const mate = new THREE.Group()
  const body = new THREE.Group()
  add(body, new THREE.CapsuleGeometry(0.34, 0.5, 4, 10), suit, 0, 1.12, 0)
  add(body, new THREE.SphereGeometry(0.31, 16, 12), suit, 0, 1.78, 0)
  add(body, new THREE.SphereGeometry(0.25, 16, 12), toon(0xf0a840, { emissive: 0x5a3000, emissiveIntensity: 0.6 }), 0, 1.79, 0.1, 0.02)
  add(body, new THREE.BoxGeometry(0.52, 0.74, 0.28), mark, 0, 1.28, -0.38)
  add(body, new THREE.TorusGeometry(0.27, 0.06, 6, 16).rotateX(Math.PI / 2), mark, 0, 1.52, 0, 0.02)
  const limbs = [-1, 1].flatMap((s) => {
    const arm = new THREE.Group()
    arm.position.set(s * 0.42, 1.42, 0)
    add(arm, new THREE.CapsuleGeometry(0.12, 0.48, 3, 8), suit, 0, -0.3, 0, 0.035)
    const leg = new THREE.Group()
    leg.position.set(s * 0.17, 0.8, 0)
    add(leg, new THREE.CapsuleGeometry(0.15, 0.46, 3, 8), suit, 0, -0.36, 0, 0.035)
    add(leg, new THREE.BoxGeometry(0.24, 0.16, 0.36), mark, 0, -0.72, 0.05, 0.03)
    body.add(arm, leg)
    return [{ o: arm, k: s }, { o: leg, k: -s }]
  })
  const help = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('255,70,60'), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
  help.position.y = 1.4
  mate.add(body, help)
  mate.visible = false
  scene.add(mate)

  // ---- sky
  const starPos: number[] = []
  for (let i = 0; i < 1800; i++) {
    const a = rnd() * 6.28
    const e = Math.asin(rnd())
    starPos.push(Math.cos(a) * Math.cos(e) * 4000, Math.sin(e) * 4000 - 60, Math.sin(a) * Math.cos(e) * 4000)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3))
  scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xf3e9d8, size: 2.1, sizeAttenuation: false })))
  const earthTex = new THREE.TextureLoader().load(earthUrl)
  earthTex.colorSpace = THREE.SRGBColorSpace
  const earth = new THREE.Mesh(new THREE.SphereGeometry(230, 48, 32), new THREE.MeshToonMaterial({ map: earthTex, gradientMap: steps }))
  earth.position.set(700, 560, -2900)
  earth.rotation.set(0.3, 2.6, 0.1)
  scene.add(earth)
  const air = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('90,150,255'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }))
  air.position.copy(earth.position).multiplyScalar(1.02)
  air.scale.setScalar(760)
  scene.add(air)
  const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('255,235,200'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  flare.position.copy(sunDir).multiplyScalar(3500)
  flare.scale.setScalar(1100)
  const disc = new THREE.Mesh(new THREE.SphereGeometry(62, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }))
  disc.position.copy(sunDir).multiplyScalar(3600)
  scene.add(flare, disc)

  // ---- landing aids: where the ship is going to touch, and the dust it raises
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.1, 3.7, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7dffa0, transparent: true, opacity: 0.9, depthTest: false }))
  ring.renderOrder = 5
  scene.add(ring)
  const N = 160
  const puffs = Array.from({ length: N }, () => ({ a: rnd() * 6.28, r: rnd() * 30, v: 9 + rnd() * 16 }))
  const puffGeo = new THREE.BufferGeometry()
  puffGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  const puffMat = new THREE.PointsMaterial({ map: softTexture('225,210,195'), size: 7, transparent: true, opacity: 0, depthWrite: false })
  const puff = new THREE.Points(puffGeo, puffMat)
  puff.frustumCulled = false
  scene.add(puff)

  const resize = () => {
    const W = el.clientWidth
    const H = el.clientHeight
    if (!W || !H) return
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(el)
  renderer.shadowMap.needsUpdate = true

  let time = 0
  let step = 0
  let home = { x: 0, z: 0 }
  let mateState: Walker['mate']['state'] = 'ok'
  const mp = new THREE.Vector3()
  const UP = new THREE.Vector3(0, 1, 0)
  const normal = new THREE.Vector3()
  const pose = (swing: number) => limbs.forEach(({ o, k }) => (o.rotation.x = Math.sin(swing) * 0.6 * k))
  const goTo = (x: number, z: number, speed: number, dt: number) => {
    const dx = x - mp.x
    const dz = z - mp.z
    const r = Math.hypot(dx, dz)
    if (r < 0.3) return pose(0)
    const k = Math.min(r, speed * dt) / r
    mp.x += dx * k
    mp.z += dz * k
    body.rotation.y = Math.atan2(dx, dz)
    pose(time * 7)
  }
  const twinkle = () => {
    beacon.scale.setScalar(5 + 3 * Math.max(0, Math.sin(time * 3)))
    crystals.forEach((x, i) => ((x.halo.material as THREE.SpriteMaterial).opacity = 0.16 + 0.14 * Math.sin(time * 2 + i * 1.7)))
  }

  return {
    drawLanding(l, look, dt) {
      time += dt
      const alt = Math.max(0, l.y - w.height(l.x, l.z))
      const shake = calm ? 0 : l.throttle * 0.035
      camera.position.set(l.x + Math.sin(time * 61) * shake, l.y + 3.4 + Math.cos(time * 53) * shake, l.z)
      // the closer the ground, the more the pilot looks down
      const auto = -0.42 - 0.86 * Math.max(0, 1 - alt / 130) ** 0.8
      camera.rotation.set(auto + look.pitch, look.yaw, calm ? 0 : -l.vx * 0.006)
      lamp.intensity = alt < 40 ? 7 * (1 - alt / 40) : 0
      const lead = Math.min(2.2, alt / 14)
      const rx = l.x + l.vx * lead
      const rz = l.z + l.vz * lead
      ring.position.set(rx, w.height(rx, rz) + 0.4, rz)
      ring.scale.setScalar(1 + alt / 70)
      const q = siteQuality(w, rx, rz)
      ;(ring.material as THREE.MeshBasicMaterial).color.setHex(q === 'good' ? 0x7dffa0 : q === 'risky' ? 0xffc04d : 0xff5247)
      const blow = Math.max(0, 1 - alt / 34) * l.throttle
      puffMat.opacity += (blow * 0.5 - puffMat.opacity) * Math.min(1, dt * 4)
      const p = puffGeo.attributes.position as THREE.BufferAttribute
      puffs.forEach((u, i) => {
        u.r += u.v * dt * (0.3 + blow)
        if (u.r > 42) u.r = 3
        const x = l.x + Math.cos(u.a) * u.r
        const z = l.z + Math.sin(u.a) * u.r
        p.setXYZ(i, x, w.height(x, z) + 0.5 + u.r * 0.05, z)
      })
      p.needsUpdate = true
      twinkle()
      renderer.render(scene, camera)
    },
    startWalk(h) {
      home = h
      ship.position.set(h.x, w.height(h.x, h.z), h.z)
      ship.visible = mate.visible = true
      ring.visible = puff.visible = false
      mp.set(h.x - 2.6, 0, h.z - 9)
      camera.fov = 72
      camera.updateProjectionMatrix()
      renderer.shadowMap.needsUpdate = true
    },
    drawWalk(s, look, moving, dt) {
      time += dt
      step += moving * dt * 5.2
      const bob = calm ? 0 : Math.abs(Math.sin(step)) * 0.09 * moving
      camera.position.set(s.x, w.height(s.x, s.z) + 1.72 + s.up + bob, s.z)
      camera.rotation.set(look.pitch, look.yaw, calm ? 0 : Math.sin(step) * 0.007 * moving)
      const r = Math.hypot(s.x, s.z)
      lamp.intensity += ((r < 100 ? 20 : 0) - lamp.intensity) * Math.min(1, dt * 2)
      crystals.forEach((x) => (x.grp.visible = !s.bag.some((b) => b.id === x.id)))
      // companion: walks with you to the rim, falls, is patched up and goes home
      if (s.mate.state !== mateState) {
        mateState = s.mate.state
        if (mateState === 'hurt') mp.set(w.fall.x, 0, w.fall.z)
      }
      if (mateState === 'ok') {
        const mr = Math.hypot(mp.x, mp.z)
        // a few steps ahead, at the edge of your view: you walk together, so losing them matters
        const side = look.yaw + Math.PI + 0.52
        const back = { x: s.x + Math.sin(side) * 5.4, z: s.z + Math.cos(side) * 5.4 }
        if (Math.hypot(back.x, back.z) > 101 && Math.hypot(back.x - mp.x, back.z - mp.z) > 1.2) goTo(back.x, back.z, 5.6, dt)
        else if (mr > 106 && Math.hypot(s.x, s.z) < 101) goTo((mp.x / mr) * 103, (mp.z / mr) * 103, 5.2, dt)
        else {
          pose(0)
          body.rotation.y = Math.atan2(s.x - mp.x, s.z - mp.z)
        }
      } else if (mateState === 'saved') goTo(home.x + 3, home.z - 4.5, 4.4, dt)
      const down = mateState === 'hurt' || mateState === 'lost'
      body.rotation.x = down ? -1.35 : 0
      body.position.y = down ? 0.2 : 0
      // lying on the slope, not floating over it
      const g = slopeAt(w, mp.x, mp.z)
      mate.quaternion.setFromUnitVectors(UP, down ? normal.set(-g.dx, 1, -g.dz).normalize() : UP)
      if (down) pose(mateState === 'hurt' ? Math.sin(time * 1.6) : 0)
      help.visible = mateState === 'hurt'
      help.scale.setScalar(1.5 + 2.6 * Math.max(0, Math.sin(time * 5)))
      mate.position.set(mp.x, w.height(mp.x, mp.z), mp.z)
      twinkle()
      renderer.render(scene, camera)
    },
    mateAt: () => mp,
    dispose() {
      ro.disconnect()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        const mat = m.material as THREE.Material | undefined
        mat?.dispose?.()
      })
      for (const t of [steps, dust, glow, earthTex]) t.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
