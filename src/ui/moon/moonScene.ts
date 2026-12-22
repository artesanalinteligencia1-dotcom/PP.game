import * as THREE from 'three'
import { mulberry32 } from '../../engine/rng'
import { CRATER_R, ICE_VALUE, siteQuality, slopeAt, type CrewId, type Lander, type MoonWorld, type Walker } from '../../engine/moon'
import { softTexture } from '../launch/three/common'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CREW_COLOR, inkMaterial, makeDresser } from './moonModels'
import earthUrl from '../../assets/textures/earth-day-1k.jpg'

// The Moon of "The Shadow", drawn like the project's illustrations: stepped (toon) light, ink outlines, a Sun that only
// skims the ground and a crater that is truly dark. It draws the engine's state (`src/engine/moon.ts`); no rules here.

export interface MoonScene {
  /** one frame of the descent; the camera is at the pilot's eyes */
  drawLanding: (l: Lander, look: { yaw: number; pitch: number }, dt: number) => void
  /** one frame of the walk */
  drawWalk: (s: Walker, look: { yaw: number; pitch: number }, moving: number, dt: number) => void
  startWalk: (home: { x: number; z: number }) => void
  /** is this point inside the radio shadow of the rim? */
  mateAt: () => THREE.Vector3
  /** the one nobody brought: stands at the edge of your lamp, and is not there when you arrive.
   *  Call it every frame while it may appear; says 'seen' once you have had time to look at it, then 'gone' */
  fourth: (s: Walker, look: { yaw: number }, dt: number) => 'none' | 'here' | 'seen' | 'gone'
  dispose: () => void
}

export function createMoonScene(el: HTMLElement, w: MoonWorld, models: GLTF, crew: [CrewId, CrewId], calm: boolean): MoonScene {
  const [youId, mateId] = crew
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
  // ---- light
  const sun = new THREE.DirectionalLight(0xffedd2, 3.1)
  const sunDir = new THREE.Vector3(-1, 0.17, 0.42).normalize()
  sun.position.copy(sunDir).multiplyScalar(900)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 120, bottom: -120, near: 100, far: 1700 })
  sun.shadow.normalBias = 0.9
  const kit = makeDresser(models, steps, sunDir)
  const fill = new THREE.HemisphereLight(0x4a4f86, 0x1a1420, 0.5)
  scene.add(sun, sun.target, fill)
  const lamp = new THREE.SpotLight(0xfff1d6, 0, 80, 0.62, 0.75, 0.55)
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

  // ---- boulders: five shapes, many sizes
  const d = new THREE.Object3D()
  const rockInk = inkMaterial(0.02)
  for (let kind = 0; kind < 5; kind++) {
    const list = w.rocks.filter((_, i) => i % 5 === kind)
    const src = kit.dress(kit.part(`Rock${kind}`), { ink: 0.02 })
    const mesh = (src as THREE.Mesh).isMesh ? (src as THREE.Mesh) : (src.children[0] as THREE.Mesh)
    const body = new THREE.InstancedMesh(mesh.geometry, mesh.material, list.length)
    const line = new THREE.InstancedMesh(mesh.geometry, rockInk, list.length)
    list.forEach((r, i) => {
      d.position.set(r.x, w.height(r.x, r.z) + r.s * 0.22, r.z)
      d.rotation.set((rnd() - 0.5) * 0.7, rnd() * 6.28, (rnd() - 0.5) * 0.7)
      d.scale.setScalar(r.s)
      d.updateMatrix()
      body.setMatrixAt(i, d.matrix)
      line.setMatrixAt(i, d.matrix)
    })
    body.castShadow = body.receiveShadow = true
    scene.add(body, line)
  }

  // ---- ice: crystals that answer the lamp
  const glow = softTexture('150,215,255')
  const ICE_LOOK = { frost: { color: 0xd6efff, h: 0.4, glow: 0.8, lit: 0.12 }, ice: { color: 0x86d6ff, h: 0.8, glow: 1.6, lit: 0.18 }, blue: { color: 0x2560f5, h: 1.6, glow: 4.4, lit: 0.34 } }
  const crystals = w.ice.map((i) => {
    const look = ICE_LOOK[i.kind]
    const grp = new THREE.Group()
    const m = kit.dress(kit.part(`Ice_${i.kind}`), { ink: 0.008, ice: { color: look.color, glow: look.lit } })
    m.rotation.y = rnd() * 6.28
    grp.add(m)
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

  // ---- the ship: its hatch and ladder look at the crater
  const ship = new THREE.Group()
  const hull = kit.dress(kit.part('Lander'), { mark: 0xe0602b, ink: 0.016 })
  hull.rotation.y = Math.PI
  ship.add(hull)
  // the beacon is what you look for from inside the dark
  const beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('255,190,90'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
  beacon.position.y = 6.7
  const door = new THREE.PointLight(0xffb657, 26, 24, 1.3)
  door.position.set(0, 4.4, -4.6)
  ship.add(beacon, door)
  ship.visible = false
  scene.add(ship)

  // ---- the crew: your companion, and you (only your shadow and your hands)
  const mate = kit.person(mateId, true)
  const you = kit.person(youId, false)
  you.shadowOnly()
  const help = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture('255,70,60'), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }))
  help.position.y = 2.1
  mate.root.add(help)
  mate.root.visible = you.root.visible = false
  scene.add(mate.root, you.root)
  // the fourth walker: your own suit, standing still
  const other = kit.person(youId, false)
  other.root.visible = false
  // nothing is reflected in that visor
  const blind = new THREE.MeshBasicMaterial({ color: 0x050308 })
  other.root.traverse((o) => (o as THREE.Mesh).material instanceof THREE.MeshMatcapMaterial && ((o as THREE.Mesh).material = blind))
  other.play('Idle', 0)
  other.update(0.4)
  scene.add(other.root)
  const watch = { state: 'none' as 'none' | 'here' | 'seen' | 'gone', x: 0, z: 0, seen: 0, away: 0 }
  // the soft dark patch that puts a body on the ground, in light or in darkness
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softTexture('6,5,14'), transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2.5, polygonOffsetUnits: -2.5 }))
  patch.visible = false
  scene.add(patch)
  const hands = (['hand_R', 'hand_L'] as const).map((n, i) => {
    const pivot = new THREE.Group()
    const h = kit.dress(kit.part(n), { mark: CREW_COLOR[youId], ink: 0.0035, shadows: false })
    h.rotation.y = Math.PI
    pivot.add(h)
    pivot.visible = false
    camera.add(pivot)
    return { pivot, side: i === 0 ? 1 : -1 }
  })
  // inside the ship while you land
  const cabin = new THREE.Group()
  cabin.add(kit.dress(kit.part('Cockpit'), { ink: 0.003, shadows: false }))
  const charm = kit.dress(kit.part('Charm'), { ink: 0.0016, shadows: false })
  charm.position.set(0.3, 0.55, -0.74)
  cabin.add(charm)
  camera.add(cabin)

  // ---- footprints that stay
  const boot = document.createElement('canvas')
  boot.width = 64
  boot.height = 128
  const bg = boot.getContext('2d')!
  bg.fillStyle = '#fff'
  bg.beginPath()
  bg.ellipse(32, 40, 22, 36, 0, 0, 7)
  bg.ellipse(32, 98, 17, 24, 0, 0, 7)
  bg.fill()
  bg.globalCompositeOperation = 'destination-out'
  for (let y = 8; y < 124; y += 11) bg.fillRect(0, y, 64, 4)
  const bootTex = new THREE.CanvasTexture(boot)
  const PRINTS = 420
  const prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.52).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: bootTex, color: 0x25222c, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), PRINTS)
  prints.frustumCulled = false
  prints.count = 0
  scene.add(prints)
  let printAt = 0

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
  let reach = 0
  const mp = new THREE.Vector3()
  const UP = new THREE.Vector3(0, 1, 0)
  const normal = new THREE.Vector3()
  const quat = new THREE.Quaternion()
  const turn = new THREE.Quaternion()
  const at = new THREE.Vector3()
  let mateYaw = Math.PI
  let rising = 0
  /** is the Sun hidden here by the rim or a hill? */
  const inShade = (x: number, z: number) => {
    const y = w.height(x, z) + 0.9
    for (let k = 3; k < 190; k += 5) if (w.height(x + sunDir.x * k, z + sunDir.z * k) > y + sunDir.y * k) return true
    return false
  }
  const normalAt = (x: number, z: number) => {
    const g = slopeAt(w, x, z, 0.8)
    return normal.set(-g.dx, 1, -g.dz).normalize()
  }
  /** each walker leaves prints, left and right */
  const track = { you: { x: 0, z: 0, foot: 1 }, mate: { x: 0, z: 0, foot: 1 } }
  const stamp = (who: 'you' | 'mate', x: number, z: number) => {
    const q = track[who]
    const dx = x - q.x
    const dz = z - q.z
    const r = Math.hypot(dx, dz)
    if (r < 0.95) return
    if (r < 4) {
      const px = x - (dz / r) * 0.17 * q.foot
      const pz = z + (dx / r) * 0.17 * q.foot
      quat.setFromUnitVectors(UP, normalAt(px, pz)).multiply(turn.setFromAxisAngle(UP, Math.atan2(-dx, -dz)))
      d.position.set(px, w.height(px, pz) + 0.05, pz)
      d.quaternion.copy(quat)
      d.scale.setScalar(1)
      d.updateMatrix()
      prints.setMatrixAt(printAt % PRINTS, d.matrix)
      prints.count = Math.min(PRINTS, ++printAt)
      prints.instanceMatrix.needsUpdate = true
      q.foot *= -1
    }
    q.x = x
    q.z = z
  }
  const goTo = (x: number, z: number, speed: number, dt: number) => {
    const dx = x - mp.x
    const dz = z - mp.z
    const r = Math.hypot(dx, dz)
    if (r < 0.3) return mate.play('Idle')
    const k = Math.min(r, speed * dt) / r
    mp.x += dx * k
    mp.z += dz * k
    mateYaw = Math.atan2(dx, dz)
    mate.play('Walk', (r > 2 ? 1 : 0.8) * (speed / 5.2))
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
      // the cabin hangs back a little when the ship moves, and the charm swings
      cabin.rotation.set(-look.pitch * 0.55, -look.yaw * 0.7, 0)
      cabin.position.set(-l.vx * 0.0012, calm ? 0 : Math.sin(time * 47) * l.throttle * 0.0022, 0)
      const push = calm ? 0 : 1
      charm.rotation.z += ((l.vx * 0.03 + Math.sin(time * 2.1) * 0.05) * push - charm.rotation.z) * Math.min(1, dt * 3)
      charm.rotation.x = -(auto + look.pitch) * 0.85 + Math.sin(time * 1.7) * 0.04 * push
      hands.forEach(({ pivot, side }) => {
        pivot.visible = true
        pivot.position.set(side * 0.63 - l.vx * 0.0012, -0.375, -0.55)
        pivot.rotation.set(0.25 - (side > 0 ? l.throttle * 0.12 : 0), -side * 0.28, -side * 0.35)
      })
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
      ship.visible = mate.root.visible = you.root.visible = true
      cabin.visible = false
      ring.visible = puff.visible = false
      mp.set(h.x - 2.6, 0, h.z - 9)
      Object.assign(track.mate, { x: mp.x, z: mp.z })
      Object.assign(track.you, { x: h.x, z: h.z - 5.2 })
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
      // the lamp dims when something is close, like eyes getting used to it: ice stays blue, faces keep their lines
      let near = Math.hypot(mp.x - s.x, mp.z - s.z)
      for (const i of w.ice) if (!s.bag.some((b) => b.id === i.id)) near = Math.min(near, Math.hypot(i.x - s.x, i.z - s.z))
      const glare = 0.2 + 0.8 * Math.min(1, Math.max(0, (near - 2) / 13))
      lamp.intensity += ((r < 100 ? 12.5 * glare : 0) - lamp.intensity) * Math.min(1, dt * 2.5)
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
          mate.play('Idle')
          mateYaw = Math.atan2(s.x - mp.x, s.z - mp.z)
        }
      } else if (mateState === 'saved') {
        if (rising < mate.length('Rise')) {
          rising += dt
          mate.play('Rise')
        } else goTo(home.x + 3, home.z - 4.5, 4.4, dt)
      }
      const down = mateState === 'hurt' || mateState === 'lost'
      if (down) mate.play(mateState === 'hurt' ? 'Hurt' : 'Still')
      // hurt, they look for you and hold out a hand
      if (mateState === 'hurt') mateYaw = Math.atan2(s.x - mp.x, s.z - mp.z)
      // lying on the slope, not floating over it
      const n = normalAt(mp.x, mp.z)
      quat.setFromUnitVectors(UP, down || (mateState === 'saved' && rising < 1) ? n : UP)
      mate.root.quaternion.slerp(quat.multiply(turn.setFromAxisAngle(UP, mateYaw)), Math.min(1, dt * 9))
      help.visible = mateState === 'hurt'
      help.scale.setScalar(1 + 1.7 * Math.max(0, Math.sin(time * 5)))
      mate.root.position.set(mp.x, w.height(mp.x, mp.z), mp.z)
      mate.update(dt)
      mate.ground(mate.root.position, n, !inShade(mp.x, mp.z))
      patch.visible = true
      patch.position.copy(mate.root.position).addScaledVector(n, 0.06)
      patch.quaternion.setFromUnitVectors(UP, n).multiply(turn.setFromAxisAngle(UP, mateYaw))
      patch.scale.set(down ? 2.1 : 1.25, 1, down ? 3 : 1.25)
      if (!down) stamp('mate', mp.x, mp.z)
      // your own body: a long shadow ahead or behind, prints, and two hands
      at.set(s.x, w.height(s.x, s.z), s.z)
      you.root.position.copy(at)
      you.root.position.y += s.up
      you.root.rotation.y = look.yaw + Math.PI
      you.play(moving > 0.1 ? 'Walk' : 'Idle', moving)
      you.update(dt)
      you.ground(at, normalAt(s.x, s.z), !inShade(s.x, s.z))
      if (s.up === 0) stamp('you', s.x, s.z)
      const busy = s.work > 0 ? 1 : 0
      reach += (busy - reach) * Math.min(1, dt * 7)
      hands.forEach(({ pivot, side }) => {
        const swing = calm ? 0 : Math.sin(step + (side > 0 ? 0 : Math.PI)) * moving
        const tug = busy * Math.sin(time * 9 + side) * 0.012
        pivot.position.set(side * (0.33 - reach * 0.17), -0.375 + swing * 0.045 + reach * 0.135 + tug, -0.4 - swing * 0.05 - reach * 0.12)
        pivot.rotation.set(0.3 + swing * 0.18 + reach * 0.1, side * (0.12 + reach * 0.24), side * (0.25 + reach * 0.35))
      })
      twinkle()
      renderer.render(scene, camera)
    },
    mateAt: () => mp,
    fourth(s, look, dt) {
      if (watch.state === 'gone') return 'gone'
      if (watch.state === 'none') {
        // just inside the light, off to the side you are not walking to
        for (const off of [0.4, -0.4, 0.3, -0.3]) {
          const a = look.yaw + off
          const x = s.x - Math.sin(a) * 18
          const z = s.z - Math.cos(a) * 18
          const clear = (o: { x: number; z: number }, m: number) => Math.hypot(o.x - x, o.z - z) > m
          if (Math.hypot(x, z) > CRATER_R * 0.8 || !clear(mp, 9) || !w.ice.every((i) => clear(i, 6)) || !w.rocks.every((r) => clear(r, r.s + 1))) continue
          Object.assign(watch, { state: 'here', x, z })
          other.root.position.set(x, w.height(x, z), z)
          other.root.rotation.y = Math.atan2(s.x - x, s.z - z)
          other.ground(other.root.position, normalAt(x, z), false)
          other.root.visible = true
          break
        }
        return watch.state
      }
      const dx = watch.x - s.x
      const dz = watch.z - s.z
      const off = Math.atan2(-dx, -dz) - look.yaw
      const looking = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.72
      if (looking) watch.seen += dt
      watch.away = looking ? 0 : watch.away + dt
      if (watch.seen > 1.1) watch.state = 'seen'
      // come closer, or look away for a moment: nobody. Two footprints, and no trail that leads to them
      if (Math.hypot(dx, dz) < 11 || (watch.state === 'seen' && watch.away > 0.5)) {
        watch.state = 'gone'
        other.root.visible = false
        for (const foot of [-1, 1]) {
          const yaw = other.root.rotation.y
          const px = watch.x + Math.cos(yaw) * 0.2 * foot
          const pz = watch.z - Math.sin(yaw) * 0.2 * foot
          d.position.set(px, w.height(px, pz) + 0.05, pz)
          d.quaternion.setFromUnitVectors(UP, normalAt(px, pz)).multiply(turn.setFromAxisAngle(UP, yaw + Math.PI))
          d.scale.setScalar(1)
          d.updateMatrix()
          prints.setMatrixAt(printAt % PRINTS, d.matrix)
          prints.count = Math.min(PRINTS, ++printAt)
          prints.instanceMatrix.needsUpdate = true
        }
      }
      return watch.state
    },
    dispose() {
      ro.disconnect()
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        const mat = m.material as THREE.Material | undefined
        mat?.dispose?.()
      })
      for (const t of [steps, dust, glow, earthTex, bootTex, rockInk]) t.dispose()
      kit.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}
