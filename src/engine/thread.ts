// "The Thread": a spacewalk seen from the helmet (prototype). A wing of the Earth Watch satellite is jammed and the Sun is
// going down. You fly with small gas jets, hold a safety line that does not reach everywhere, and when the wing springs
// open it throws your companion into the dark. Pure rules, no React, no three.js.
// Inspired by Skylab, 1973: two astronauts cut the strap that held a wing shut; it threw them off, and their lines held.
import { mulberry32 } from './rng'
import type { CrewId } from './moon'

export interface P3 {
  x: number
  y: number
  z: number
}
const p3 = (x: number, y: number, z: number): P3 => ({ x, y, z })
export const dist3 = (a: P3, b: P3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** metres; x right, y up, z back. The hatch is the origin, the satellite waits ahead (−z), the Earth is below. */
export const HATCH = p3(0, 0, 0)
export const SAT = p3(0, 0, -15)
export const STRAP = p3(1.95, 0.3, -14.0)
export const LATCH = p3(1.55, -1.25, -13.4)
export const MEMORY = p3(0, 1.15, -20.6)
export const WING = { panels: 6, width: 1.6, root: 1.35, low: -1, high: 1.6 }
/** how far the safety line reaches */
export const LINE_M = 17.5
export const WING_VALUE = 15
export const MEMORY_VALUE = 10
/** seconds of sunlight left when you come out */
export const DAY_S = 100
/** after dark, seconds until the cold wins */
export const COLD_S = 34
const AIR_S = 250
const GAS_S = 25
/** a loose wing tears itself off after this long */
export const WING_S = 18
const ACC = 1.15
/** pushing two people */
const HEAVY = 0.64
/** share of the push that straightens your path */
const HELP = 0.6

export interface ThreadSkills {
  brake: number
  tools: number
  gas: number
  reach: number
}
const SKILL: Record<CrewId, Partial<ThreadSkills>> = { goicochea: { brake: 1.7 }, chicho: { tools: 1.9 }, roberto: { gas: 1.25 }, franchesca: { reach: 1.6 } }
export function threadSkills(crew: CrewId[]): ThreadSkills {
  const s: ThreadSkills = { brake: 1, tools: 1, gas: 1, reach: 1 }
  for (const id of crew) for (const [k, v] of Object.entries(SKILL[id])) s[k as keyof ThreadSkills] *= v
  return s
}

/** How hard the wing kicks this time, and where it throws your companion. */
export interface ThreadWorld {
  fling: P3
  kick: P3
}
export function makeThreadWorld(seed: number): ThreadWorld {
  const r = mulberry32(seed)
  const speed = 1.8 + r() * 0.45
  const a = 0.35 + r() * 0.5
  const b = 0.1 + r() * 0.5
  return {
    fling: p3(Math.cos(a) * Math.cos(b) * speed, Math.sin(a) * Math.cos(b) * speed, Math.sin(b) * speed),
    kick: p3(0.7 + r() * 0.5, -1.7 - r() * 0.5, 0.7 + r() * 0.4),
  }
}

export type MateState = 'work' | 'drift' | 'held' | 'gone'
export type ThreadAct = 'strap' | 'latch' | 'memory' | 'mate' | 'home' | 'reel'
export type ThreadOver = 'home' | 'adrift'
export interface Walk3 extends P3 {
  t: number
  vx: number
  vy: number
  vz: number
  gas: number
  gasMax: number
  air: number
  clipped: boolean
  /** seconds since the wing sprang open; null = still tied */
  open: number | null
  latched: boolean
  memory: boolean
  /** the loose wing tore itself off, or the Sun went down before it opened: the satellite is gone */
  dead: boolean
  mate: P3 & { vx: number; vy: number; vz: number; state: MateState; cold: number }
  target: ThreadAct | null
  work: number
  /** strength of the last knock, for the picture and the sound (falls to 0) */
  knock: number
  taut: boolean
  adrift: number
  over: ThreadOver | null
}
export interface ThreadInput {
  /** right and forward, −1..1, along the look */
  x: number
  y: number
  yaw: number
  pitch: number
  brake: boolean
  act: boolean
  unclip: boolean
}

export function startThread(skills: ThreadSkills): Walk3 {
  const gas = GAS_S * skills.gas
  return {
    x: 0, y: 0, z: -1.2, t: 0, vx: 0, vy: 0, vz: 0, gas, gasMax: gas, air: AIR_S, clipped: true, open: null, latched: false, memory: false, dead: false,
    mate: { x: 2.75, y: 0.75, z: -15, vx: 0, vy: 0, vz: 0, state: 'work', cold: 0 }, target: null, work: 0, knock: 0, taut: false, adrift: 0, over: null,
  }
}

export const sunLeft = (s: Walk3) => Math.max(0, DAY_S - s.t)
export const mateReach = (skills: ThreadSkills) => 2.1 * skills.reach

/** What the hands can do right here. */
export function threadAct(s: Walk3, skills: ThreadSkills): ThreadAct | null {
  // nobody grabs anything in the first second after the blow
  if (s.mate.state === 'drift' && (s.open ?? 0) > 1 && dist3(s, s.mate) < mateReach(skills)) return 'mate'
  if (s.open === null && dist3(s, STRAP) < 2.1) return 'strap'
  if (s.open !== null && !s.latched && !s.dead && dist3(s, LATCH) < 2.1) return 'latch'
  if (!s.memory && dist3(s, MEMORY) < 2.1) return 'memory'
  if (s.t > 8 && dist3(s, HATCH) < 2.2) return 'home'
  if (s.clipped && s.gas <= 0) return 'reel'
  return null
}

/** What the brake holds you still against: the drifting companion while you look at them, otherwise the satellite. */
export function restFrame(s: Walk3, yaw: number, pitch: number): P3 {
  const d = dist3(s, s.mate)
  if (s.mate.state === 'drift' && d < 16) {
    const cp = Math.cos(pitch)
    const see = (-Math.sin(yaw) * cp * (s.mate.x - s.x) + Math.sin(pitch) * (s.mate.y - s.y) - Math.cos(yaw) * cp * (s.mate.z - s.z)) / Math.max(0.1, d)
    if (see > 0.86) return p3(s.mate.vx, s.mate.vy, s.mate.vz)
  }
  return p3(0, 0, 0)
}

const BOXES: { lo: P3; hi: P3; when?: (s: Walk3) => boolean }[] = [
  { lo: p3(-1.35, -1.9, -16.5), hi: p3(1.35, 1.9, -13.5) },
  { lo: p3(-1.1, -4.7, -16.1), hi: p3(1.1, -1.9, -13.9) },
  { lo: p3(-10.95, -1, -15.1), hi: p3(-1.35, 1.6, -14.9) },
  { lo: p3(1.35, -1, -15.8), hi: p3(1.9, 1.6, -14.2), when: (s) => s.open === null },
  { lo: p3(1.35, -1, -15.1), hi: p3(10.95, 1.6, -14.9), when: (s) => s.open !== null },
  { lo: p3(-1.5, -1.5, 1.2), hi: p3(1.5, 1.5, 7) },
]
const PAD = 0.5

export function stepThread(w: ThreadWorld, s: Walk3, inp: ThreadInput, skills: ThreadSkills, dt: number): void {
  if (s.over) return
  s.t += dt
  s.air -= dt
  s.knock = Math.max(0, s.knock - dt * 1.6)
  if (inp.unclip && s.clipped) s.clipped = false
  const held = s.mate.state === 'held'

  // ---- hands first: whoever holds on to something does not drift
  const at = threadAct(s, skills)
  if (at !== s.target) {
    s.target = at
    s.work = 0
  }
  const rest = restFrame(s, inp.yaw, inp.pitch)
  const working = inp.act && at !== null && at !== 'mate' && at !== 'reel'
  if (working) {
    const k = Math.min(1, dt * 5)
    s.vx -= s.vx * k
    s.vy -= s.vy * k
    s.vz -= s.vz * k
    s.work += dt / { strap: 3.6 / skills.tools, latch: 5 / skills.tools, memory: 3 / skills.tools, home: s.mate.state === 'drift' ? 1.8 : 1 }[at as 'strap']
    if (s.work >= 1) {
      s.work = 0
      s.target = null
      if (at === 'strap') spring(w, s)
      else if (at === 'latch') s.latched = true
      else if (at === 'memory') s.memory = true
      else s.over = 'home'
    }
  } else if (inp.act && at === 'mate') {
    const rel = Math.hypot(s.vx - s.mate.vx, s.vy - s.mate.vy, s.vz - s.mate.vz)
    if (rel < 3) {
      s.mate.state = 'held'
      for (const k of ['vx', 'vy', 'vz'] as const) s[k] = (s[k] + s.mate[k]) / 2
      s.target = null
    }
  } else if (inp.act && at === 'reel') {
    // no gas left, but the line is still there: pull
    const d = dist3(s, HATCH)
    for (const [v, c] of [['vx', 'x'], ['vy', 'y'], ['vz', 'z']] as const) s[v] += ((-s[c] / d) * 1.5 - s[v]) * Math.min(1, dt * 1.4)
  } else s.work = 0

  // ---- jets
  if (!working && s.gas > 0) {
    const cp = Math.cos(inp.pitch)
    const f = p3(-Math.sin(inp.yaw) * cp, Math.sin(inp.pitch), -Math.cos(inp.yaw) * cp)
    const r = p3(Math.cos(inp.yaw), 0, -Math.sin(inp.yaw))
    let ax = f.x * inp.y + r.x * inp.x
    let ay = f.y * inp.y
    let az = f.z * inp.y + r.z * inp.x
    const m = Math.hypot(ax, ay, az)
    const a = ACC * (held ? HEAVY : 1)
    if (inp.brake) {
      const bx = rest.x - s.vx
      const by = rest.y - s.vy
      const bz = rest.z - s.vz
      const b = Math.hypot(bx, by, bz)
      if (b > 0.02) {
        const dv = Math.min(b, a * 1.35 * dt)
        s.vx += (bx / b) * dv
        s.vy += (by / b) * dv
        s.vz += (bz / b) * dv
        s.gas -= dv / a / skills.brake
      }
    } else if (m > 0.05) {
      const k = Math.min(1, m) / m
      ax *= k
      ay *= k
      az *= k
      s.vx += ax * a * dt
      s.vy += ay * a * dt
      s.vz += az * a * dt
      s.gas -= Math.min(1, m) * dt
      // the pack helps: while you push ahead it wears away the drift to the sides, so you go where you look
      if (inp.y > 0.3) {
        const rx = s.vx - rest.x
        const ry = s.vy - rest.y
        const rz = s.vz - rest.z
        const along = rx * f.x + ry * f.y + rz * f.z
        const side = Math.abs(inp.x) > 0.1 ? rx * r.x + rz * r.z : 0
        const px = rx - f.x * along - r.x * side
        const py = ry - f.y * along
        const pz = rz - f.z * along - r.z * side
        const p = Math.hypot(px, py, pz)
        if (p > 0.05) {
          const dv = Math.min(p, a * HELP * dt)
          s.vx -= (px / p) * dv
          s.vy -= (py / p) * dv
          s.vz -= (pz / p) * dv
        }
      }
    }
    s.gas = Math.max(0, s.gas)
  }
  s.x += s.vx * dt
  s.y += s.vy * dt
  s.z += s.vz * dt

  // ---- the line: it holds you, and it will not let you go further
  const d = Math.hypot(s.x, s.y, s.z)
  s.taut = s.clipped && d > LINE_M
  if (s.taut) {
    const nx = s.x / d
    const ny = s.y / d
    const nz = s.z / d
    const out = s.vx * nx + s.vy * ny + s.vz * nz
    if (out > 0) {
      if (out > 0.9) s.knock = Math.max(s.knock, Math.min(1, out / 2.5))
      s.vx -= nx * out * 1.12
      s.vy -= ny * out * 1.12
      s.vz -= nz * out * 1.12
    }
    const back = d - LINE_M
    s.x -= nx * back
    s.y -= ny * back
    s.z -= nz * back
  }

  // ---- hard things
  for (const b of BOXES) {
    if (b.when && !b.when(s)) continue
    const lo = p3(b.lo.x - PAD, b.lo.y - PAD, b.lo.z - PAD)
    const hi = p3(b.hi.x + PAD, b.hi.y + PAD, b.hi.z + PAD)
    if (s.x <= lo.x || s.x >= hi.x || s.y <= lo.y || s.y >= hi.y || s.z <= lo.z || s.z >= hi.z) continue
    const outs = [
      ['x', 'vx', lo.x - s.x], ['x', 'vx', hi.x - s.x], ['y', 'vy', lo.y - s.y], ['y', 'vy', hi.y - s.y], ['z', 'vz', lo.z - s.z], ['z', 'vz', hi.z - s.z],
    ] as const
    const [c, v, push] = outs.reduce((m, o) => (Math.abs(o[2]) < Math.abs(m[2]) ? o : m))
    s[c] += push
    if (s[v] * push < 0) {
      const hit = Math.abs(s[v])
      if (hit > 1.6) {
        s.knock = Math.min(1, hit / 3)
        s.air -= (hit - 1.6) * 7
      }
      s[v] *= -0.15
    }
  }

  // ---- your companion
  const c = s.mate
  if (s.open !== null) {
    s.open += dt
    if (s.open > WING_S && !s.latched) s.dead = true
  }
  if (c.state === 'drift') {
    c.x += c.vx * dt
    c.y += c.vy * dt
    c.z += c.vz * dt
    if (dist3(c, HATCH) > 170) c.state = 'gone'
  } else if (held) {
    c.x = s.x
    c.y = s.y
    c.z = s.z
  }
  if (s.t > DAY_S) {
    if (s.open === null) s.dead = true
    if (c.state === 'drift' || c.state === 'held') c.cold = Math.min(1, c.cold + dt / (COLD_S * (c.state === 'held' ? 3 : 1)))
  }

  // ---- how it ends
  if (!s.clipped && s.gas <= 0 && d > 2.2) {
    // nothing left to push with: only a lucky heading brings you in
    const homing = -(s.x * s.vx + s.y * s.vy + s.z * s.vz) / Math.max(0.1, d) / Math.max(0.05, Math.hypot(s.vx, s.vy, s.vz))
    if (homing < 0.985 || Math.hypot(s.vx, s.vy, s.vz) < 0.25) s.adrift += dt
    if (s.adrift > 5) s.over = 'adrift'
  }
  if (s.air <= 0) s.over = 'adrift'
}

function spring(w: ThreadWorld, s: Walk3) {
  s.open = 0
  s.knock = 1
  s.vx = w.kick.x
  s.vy = w.kick.y
  s.vz = w.kick.z
  if (s.mate.state === 'work') {
    s.mate.state = 'drift'
    s.mate.vx = w.fling.x
    s.mate.vy = w.fling.y
    s.mate.vz = w.fling.z
  }
}

/** Money in hand if you went back now. */
export const threadValue = (s: Walk3) => (s.latched ? WING_VALUE : 0) + (s.memory ? MEMORY_VALUE : 0)

export type ThreadEnding = 'triumph' | 'human' | 'left' | 'empty' | 'adrift'
export interface ThreadResult {
  ending: ThreadEnding
  valueM: number
  hurt: CrewId | null
  stars: number
}
/** Stars: a person who comes back well counts double; the photos are only money. */
export function settleThread(s: Walk3, crew: [CrewId, CrewId]): ThreadResult {
  const mate = crew[1]
  if (s.over === 'adrift') return { ending: 'adrift', valueM: 0, hurt: mate, stars: 0 }
  const valueM = threadValue(s)
  if (s.mate.state === 'held') {
    const well = s.mate.cold < 1
    return { ending: s.latched ? 'triumph' : 'human', valueM, hurt: well ? null : mate, stars: (well ? 2 : 0) + (s.latched ? 1 : 0) }
  }
  if (s.open === null) return { ending: 'empty', valueM, hurt: null, stars: 0 }
  return { ending: 'left', valueM, hurt: mate, stars: s.latched ? 1 : 0 }
}
