import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneRig } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { CrewId } from '../../engine/moon'
import url from '../../assets/models/moon.glb?url'

// The Blender models of "The Shadow" (source: `art/blender/`, one file) dressed in the drawn style: stepped light, ink
// outline that also follows the animated suit, and long flat shadows for people (the real shadow map stays still).

export const CREW_COLOR: Record<CrewId, number> = { goicochea: 0xd9b46a, chicho: 0x6f8a4a, roberto: 0x4f7db3, franchesca: 0xe0602b }

let pending: Promise<GLTF> | null = null
/** Loads once; every later game reuses it. */
export function loadMoonModels(): Promise<GLTF> {
  pending ??= new GLTFLoader().loadAsync(url).catch((e) => {
    pending = null
    throw e
  })
  return pending
}

const COLOR: Record<string, number> = { SUIT: 0xf3ede1, METAL: 0x8f95a6, GOLD: 0xe6a02e, DARK: 0x2b2833, PALE: 0xd6cbb4, RED: 0xcf3a2c, CELL: 0x2f4fa8, LEATHER: 0x7a4220, SCARF: 0xe8702a, ROCK: 0x9a99a6, ICE: 0x86d6ff, FROST: 0xdbe9f2 }

/** Outward direction shared by all the copies of a corner, so the ink shell has no gaps at hard edges. */
export function inkNormals(geo: THREE.BufferGeometry) {
  if (geo.attributes.aInk) return
  const p = geo.attributes.position
  const n = geo.attributes.normal
  const at = new Map<string, THREE.Vector3>()
  const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`
  for (let i = 0; i < p.count; i++) {
    const k = key(i)
    const v = at.get(k) ?? new THREE.Vector3()
    at.set(k, v.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))))
  }
  at.forEach((v) => v.normalize())
  const out = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) at.get(key(i))!.toArray(out, i * 3)
  geo.setAttribute('aInk', new THREE.BufferAttribute(out, 3))
}

/** Black shell around a model. It grows with distance so the line keeps its weight on screen. */
export function inkMaterial(width: number) {
  const m = new THREE.MeshBasicMaterial({ color: 0x0c0a10, side: THREE.BackSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aInk;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec4 inkAt = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        inkAt = instanceMatrix * inkAt;
      #endif
      float inkFar = length((modelViewMatrix * inkAt).xyz);
      transformed += aInk * ${width.toFixed(4)} * clamp(inkFar * 0.16, 0.7, 5.0);`,
    )
  }
  m.customProgramCacheKey = () => `ink${width}`
  return m
}

/** Reflections drawn by hand: gold sky, a dark horizon and a tiny blue Earth. */
function visorMap() {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  const sky = g.createLinearGradient(0, 0, 0, 256)
  ;[[0, '#fff3c4'], [0.22, '#ffc24a'], [0.5, '#d97a12'], [0.56, '#5a2606'], [0.6, '#8a5a34'], [1, '#e8b778']].forEach(([a, b]) => sky.addColorStop(a as number, b as string))
  g.fillStyle = sky
  g.fillRect(0, 0, 256, 256)
  g.fillStyle = '#fffdf0'
  g.beginPath()
  g.ellipse(82, 66, 30, 15, -0.7, 0, 7)
  g.fill()
  g.fillStyle = '#4aa0ff'
  g.beginPath()
  g.arc(172, 88, 8, 0, 7)
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export interface Dresser {
  /** gives a model its drawn materials; `ink` = outline width in metres (0 = none) */
  dress: (root: THREE.Object3D, opts?: { mark?: number; ink?: number; ice?: { color: number; glow: number }; shadows?: boolean }) => THREE.Object3D
  part: (name: string) => THREE.Object3D
  /** pack = life-support backpack (nobody wears it inside a cabin) */
  person: (id: CrewId, keepsake: boolean, pack?: boolean, mark?: number) => Person
  /** recolours the lamps or the screens of everything this dresser made */
  glow: (name: 'LIGHT' | 'SCREEN', color: number) => void
  dispose: () => void
}

export type Move = 'Idle' | 'Walk' | 'Hurt' | 'Still' | 'Rise' | 'Sit' | 'Brace' | 'Float' | 'Fix' | 'Tumble' | 'Hold'
export interface Person {
  root: THREE.Group
  play: (move: Move, speed?: number) => void
  /** seconds a one-time move lasts */
  length: (move: Move) => number
  update: (dt: number) => void
  /** draws only the long shadow (the player's own body) */
  shadowOnly: () => void
  /** plane the shadow falls on; null = standing in the dark */
  ground: (at: THREE.Vector3, normal: THREE.Vector3, lit: boolean) => void
}

export function makeDresser(gltf: GLTF, steps: THREE.Texture, sunDir: THREE.Vector3): Dresser {
  const made: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(x: T) => (made.push(x), x)
  const visor = keep(visorMap())
  const cache = new Map<string, THREE.Material>()
  const paint = (name: string, mark: number, ice?: { color: number; glow: number }): THREE.Material => {
    const key = `${name}/${name === 'MARK' ? mark : name === 'ICE' ? ice?.color : ''}`
    let m = cache.get(key)
    if (m) return m
    if (name === 'VISOR') m = new THREE.MeshMatcapMaterial({ matcap: visor })
    else if (name === 'LIGHT') m = new THREE.MeshBasicMaterial({ color: 0xffe3a3 })
    else if (name === 'SCREEN') m = new THREE.MeshBasicMaterial({ color: 0x74f0bd, vertexColors: true })
    else {
      const color = name === 'MARK' ? mark : name === 'ICE' && ice ? ice.color : (COLOR[name] ?? 0xffffff)
      m = new THREE.MeshToonMaterial({ color, gradientMap: steps, vertexColors: true, ...(name === 'ICE' && ice ? { emissive: ice.color, emissiveIntensity: ice.glow } : {}) })
    }
    cache.set(key, keep(m))
    return m
  }
  const inks = new Map<number, THREE.Material>()
  const inkOf = (w: number) => inks.get(w) ?? inks.set(w, keep(inkMaterial(w))).get(w)!

  const dress: Dresser['dress'] = (root, { mark = 0xe0602b, ink = 0.012, ice, shadows = true } = {}) => {
    const meshes: THREE.Mesh[] = []
    root.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh))
    for (const m of meshes) {
      const name = (m.material as THREE.Material).name
      m.material = paint(name, mark, ice)
      m.castShadow = m.receiveShadow = shadows
      if (!ink || name === 'LIGHT' || name === 'SCREEN') continue
      inkNormals(m.geometry)
      const skinned = m as THREE.SkinnedMesh
      let shell: THREE.Mesh
      if (skinned.isSkinnedMesh) {
        const s = new THREE.SkinnedMesh(m.geometry, inkOf(ink))
        s.bind(skinned.skeleton, skinned.bindMatrix)
        s.frustumCulled = m.frustumCulled = false
        shell = s
      } else shell = new THREE.Mesh(m.geometry, inkOf(ink))
      shell.position.copy(m.position)
      shell.quaternion.copy(m.quaternion)
      shell.scale.copy(m.scale)
      shell.name = 'ink'
      m.parent!.add(shell)
    }
    return root
  }
  // always inside a group: a single-mesh part has no parent of its own to hold its outline
  const part = (name: string) => new THREE.Group().add(gltf.scene.getObjectByName(name)!.clone(true))

  const person: Dresser['person'] = (id, keepsake, pack = true, mark = CREW_COLOR[id]) => {
    const root = new THREE.Group()
    const rig = cloneRig(gltf.scene.getObjectByName('Astronaut')!)
    const drop: THREE.Object3D[] = []
    rig.traverse((o) => o.name.startsWith('keep_') && (!keepsake || !o.name.startsWith(`keep_${id}`)) && drop.push(o))
    if (!pack) rig.traverse((o) => o.name.startsWith('pack') && drop.push(o))
    drop.forEach((o) => o.removeFromParent())
    dress(rig, { mark, ink: 0.0085, shadows: false })
    root.add(rig)
    // the same body flattened on the ground, away from the Sun
    const plane = { uAt: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: sunDir } }
    const flat = keep(new THREE.MeshBasicMaterial({ color: 0x0a0913, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }))
    flat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, plane)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uAt; uniform vec3 uN; uniform vec3 uSun;').replace(
        '#include <project_vertex>',
        `vec4 wp = modelMatrix * vec4(transformed, 1.0);
        float high = max(0.0, dot(wp.xyz - uAt, uN));
        wp.xyz -= uSun * (high / max(0.06, dot(uSun, uN)));
        wp.xyz += uN * 0.05;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;`,
      )
    }
    const shades: THREE.SkinnedMesh[] = []
    rig.traverse((o) => {
      const m = o as THREE.SkinnedMesh
      if (m.isSkinnedMesh && m.name !== 'ink') shades.push(m)
    })
    const drawn: THREE.Object3D[] = []
    rig.traverse((o) => (o as THREE.Mesh).isMesh && drawn.push(o))
    const flats = shades.map((m) => {
      const s = new THREE.SkinnedMesh(m.geometry, flat)
      s.bind(m.skeleton, m.bindMatrix)
      s.frustumCulled = false
      m.parent!.add(s)
      return s
    })
    const mixer = new THREE.AnimationMixer(rig)
    const clip = (n: Move) => gltf.animations.find((a) => a.name === n)!
    let now: { name: Move; a: THREE.AnimationAction } | null = null
    return {
      root,
      length: (n) => clip(n).duration,
      play(name, speed = 1) {
        if (now?.name === name) {
          now.a.timeScale = speed
          return
        }
        const a = mixer.clipAction(clip(name))
        a.reset()
        a.timeScale = speed
        if (name === 'Rise' || name === 'Still') {
          a.setLoop(THREE.LoopOnce, 1)
          a.clampWhenFinished = true
        }
        a.play()
        if (now) a.crossFadeFrom(now.a, 0.3, false)
        now = { name, a }
      },
      update: (dt) => void mixer.update(dt),
      shadowOnly: () => drawn.forEach((o) => (o.visible = false)),
      ground(at, normal, lit) {
        plane.uAt.value.copy(at)
        plane.uN.value.copy(normal)
        flats.forEach((s) => (s.visible = lit && normal.dot(sunDir) > 0.05))
      },
    }
  }
  const glow: Dresser['glow'] = (name, color) => {
    cache.forEach((m, k) => k.startsWith(`${name}/`) && (m as THREE.MeshBasicMaterial).color.setHex(color))
  }
  return { dress, part, person, glow, dispose: () => made.forEach((x) => x.dispose()) }
}
