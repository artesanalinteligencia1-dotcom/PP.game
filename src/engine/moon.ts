// "The Shadow": a crewed Moon mission played in first person (prototype). Two people land by hand near the lunar south
// pole, walk into a crater that never sees the Sun and decide how far to go for ice before the oxygen runs out.
// Pure rules (no React, no three.js): the scene only draws this state and feeds it the player's input.
// Inspired by real events: a landing flown by hand with little fuel left (1969) and water found in a shadowed crater (2009).
import { mulberry32 } from './rng'

export const MOON_G = 1.62
export type CrewId = 'goicochea' | 'chicho' | 'roberto' | 'franchesca'
export const CREW_IDS: CrewId[] = ['goicochea', 'chicho', 'roberto', 'franchesca']

/** What each person brings. Both people who go down count; the one who stays outside the crater can get hurt. */
export interface Skills {
  oxygen: number
  fuel: number
  detector: number
  work: number
}
const SKILL: Record<CrewId, Partial<Skills>> = {
  goicochea: { oxygen: 1.12 }, // breathes slowly under pressure
  chicho: { fuel: 1.2 }, // squeezes the engine
  roberto: { detector: 1.6 }, // reads the instrument from farther away
  franchesca: { work: 1.8 }, // collects samples faster
}
export function crewSkills(crew: CrewId[]): Skills {
  const s: Skills = { oxygen: 1, fuel: 1, detector: 1, work: 1 }
  for (const id of crew) for (const [k, v] of Object.entries(SKILL[id])) s[k as keyof Skills] *= v
  return s
}

// ---------------------------------------------------------------------------------------------- world

export type IceKind = 'frost' | 'ice' | 'blue'
export const ICE_VALUE: Record<IceKind, number> = { frost: 3, ice: 8, blue: 25 }
export interface Ice {
  id: number
  x: number
  z: number
  kind: IceKind
}
export interface Rock {
  x: number
  z: number
  s: number
}
export interface MoonWorld {
  seed: number
  height: (x: number, z: number) => number
  rocks: Rock[]
  ice: Ice[]
  /** where the companion falls */
  fall: { x: number; z: number }
}
/** The shadowed crater is centred on the origin; the lander comes from +z, over the plain. */
export const CRATER_R = 95
const CRATER_D = 30
export const WORLD_R = 330

export function makeMoonWorld(seed: number): MoonWorld {
  const rnd = mulberry32(seed)
  const grid = Array.from({ length: 256 }, () => rnd())
  const at = (i: number, j: number) => grid[(((i * 73856093) ^ (j * 19349663)) >>> 0) % 256]
  const noise = (x: number, z: number) => {
    const i = Math.floor(x)
    const j = Math.floor(z)
    const u = x - i
    const v = z - j
    const su = u * u * (3 - 2 * u)
    const sv = v * v * (3 - 2 * v)
    return (at(i, j) * (1 - su) + at(i + 1, j) * su) * (1 - sv) + (at(i, j + 1) * (1 - su) + at(i + 1, j + 1) * su) * sv - 0.5
  }
  const pits = Array.from({ length: 34 }, () => {
    const a = rnd() * Math.PI * 2
    const d = CRATER_R + 40 + rnd() * (WORLD_R - CRATER_R - 60)
    return { x: Math.cos(a) * d, z: Math.sin(a) * d, r: 5 + rnd() * 13 }
  })
  const bowl = (r: number, depth: number, rim: number) => (r < 1 ? depth * (r * r - 1) : 0) + rim * Math.exp(-(((r - 1) / 0.17) ** 2))
  const height = (x: number, z: number) => {
    let h = 7 * noise(x / 70, z / 70) + 2.2 * noise(x / 23 + 9, z / 23) + 0.5 * noise(x / 7, z / 7 + 5)
    h += bowl(Math.hypot(x, z) / CRATER_R, CRATER_D, 5)
    for (const p of pits) {
      const r = Math.hypot(x - p.x, z - p.z) / p.r
      if (r < 1.6) h += bowl(r, p.r * 0.22, p.r * 0.06)
    }
    return h
  }
  // boulders crowd the rim: landing close saves a walk but is dangerous
  const rocks: Rock[] = []
  for (let i = 0; i < 260; i++) {
    const near = i < 150
    const a = near ? Math.PI / 2 + (rnd() - 0.5) * 2.6 : rnd() * Math.PI * 2
    const d = near ? CRATER_R + 8 + rnd() ** 1.4 * 80 : CRATER_R * (0.25 + rnd() * 3)
    rocks.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.4 + rnd() ** 3 * (near ? 3.4 : 2) })
  }
  const ice: Ice[] = []
  const put = (kind: IceKind, n: number, r0: number, r1: number, spread: number) => {
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / n - 0.5) * spread + (rnd() - 0.5) * 0.4
      const d = CRATER_R * (r0 + rnd() * (r1 - r0))
      ice.push({ id: ice.length, x: Math.cos(a) * d, z: Math.sin(a) * d, kind })
    }
  }
  put('frost', 4, 0.8, 0.9, 2)
  put('ice', 4, 0.48, 0.64, 2.8)
  put('blue', 2, 0.08, 0.24, 5)
  const side = rnd() < 0.5 ? -1 : 1
  return { seed, height, rocks, ice, fall: { x: side * CRATER_R * 0.62, z: CRATER_R * 0.3 } }
}

export function slopeAt(w: MoonWorld, x: number, z: number, e = 1.5): { slope: number; dx: number; dz: number } {
  const dx = (w.height(x + e, z) - w.height(x - e, z)) / (2 * e)
  const dz = (w.height(x, z + e) - w.height(x, z - e)) / (2 * e)
  return { slope: Math.hypot(dx, dz), dx, dz }
}

// ---------------------------------------------------------------------------------------------- landing

export interface Lander {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** seconds of full thrust left */
  fuel: number
  tank: number
  throttle: number
  t: number
  down: Touchdown | null
}
export type Touchdown = 'soft' | 'hard' | 'crash'
export interface LanderInput {
  thrust: boolean
  /** sideways command in world axes, −1..1 */
  ax: number
  az: number
}
const THRUST = 3.7
export const FEET_M = 3.2 // from the landing pads to the pilot's eyes

export function startLander(w: MoonWorld, skills: Skills): Lander {
  const tank = 25 * skills.fuel
  return { x: 6, y: w.height(6, 320) + 175, z: 320, vx: 0, vy: -7, vz: -13, fuel: tank, tank, throttle: 0, t: 0, down: null }
}
export const altitude = (w: MoonWorld, l: Lander) => l.y - w.height(l.x, l.z)

/** How safe is this spot to put the legs down? */
export function siteQuality(w: MoonWorld, x: number, z: number): 'good' | 'risky' | 'bad' {
  const { slope } = slopeAt(w, x, z, 3)
  const gap = w.rocks.reduce((m, r) => (r.s < 0.7 ? m : Math.min(m, Math.hypot(r.x - x, r.z - z) - r.s)), 99)
  if (slope > 0.4 || gap < 1.6) return 'bad'
  return slope > 0.2 || gap < 3.6 ? 'risky' : 'good'
}

export function stepLander(w: MoonWorld, l: Lander, inp: LanderInput, dt: number): void {
  if (l.down) return
  l.t += dt
  const want = inp.thrust && l.fuel > 0 ? 1 : 0
  l.throttle += (want - l.throttle) * Math.min(1, dt * 5)
  if (l.fuel <= 0) l.throttle = 0
  const side = l.fuel > 0 ? 1 : 0
  const ax = inp.ax * 2.6 * side
  const az = inp.az * 2.6 * side
  // the autopilot keeps the ship level and, hands off, slowly kills the drift
  const hold = side * 0.22
  l.vx += (ax - (inp.ax ? 0 : l.vx * hold)) * dt
  l.vz += (az - (inp.az ? 0 : l.vz * hold)) * dt
  l.vy += (l.throttle * THRUST - MOON_G) * dt
  l.fuel = Math.max(0, l.fuel - (l.throttle + 0.12 * Math.min(1, Math.hypot(inp.ax, inp.az))) * dt)
  l.x += l.vx * dt
  l.y += l.vy * dt
  l.z += l.vz * dt
  const r = Math.hypot(l.x, l.z)
  if (r > WORLD_R) {
    l.x *= WORLD_R / r
    l.z *= WORLD_R / r
  }
  const ground = w.height(l.x, l.z)
  if (l.y > ground) return
  l.y = ground
  const vh = Math.hypot(l.vx, l.vz)
  const fall = -l.vy
  const site = siteQuality(w, l.x, l.z)
  l.down = fall > 5.2 || vh > 5 || (site === 'bad' && fall > 2.6) ? 'crash' : fall > 2.6 || vh > 2.4 || site !== 'good' ? 'hard' : 'soft'
  l.vx = l.vy = l.vz = l.throttle = 0
}

// ---------------------------------------------------------------------------------------------- walking

export interface Walker {
  x: number
  z: number
  /** height above the ground (jumps) */
  up: number
  vup: number
  o2: number
  o2Max: number
  t: number
  bag: Ice[]
  /** progress 0..1 of what the hands are doing, and on what */
  work: number
  target: string | null
  mate: Mate
  over: 'home' | 'blackout' | null
}
export interface Mate {
  state: 'ok' | 'hurt' | 'saved' | 'lost'
  /** seconds of air left once the suit is torn */
  air: number
}
export interface WalkInput {
  /** world direction, length 0..1 */
  dx: number
  dz: number
  run: boolean
  jump: boolean
  hold: boolean
}
export const REACH_M = 3.4
export const HOME_M = 6.5
/** nobody walks through the ship */
const SHIP_R = 3.3
export const MATE_AIR_S = 85
const WALK_MS = 4.6

export function startWalk(l: Lander, skills: Skills): Walker {
  // a hard landing cracks an oxygen line: the walk starts with less air
  const o2Max = 165 * skills.oxygen
  // the hatch looks at the crater, so that is the first thing you see
  return { x: l.x, z: l.z - 5.2, up: 0, vup: 0, o2: o2Max * (l.down === 'hard' ? 0.8 : 1), o2Max, t: 0, bag: [], work: 0, target: null, mate: { state: 'ok', air: MATE_AIR_S }, over: null }
}

/** What the player could do right now with the action key. */
export function actionAt(w: MoonWorld, s: Walker, home: { x: number; z: number }): string | null {
  if (s.mate.state === 'hurt' && Math.hypot(w.fall.x - s.x, w.fall.z - s.z) < REACH_M) return 'mate'
  const ice = w.ice.find((i) => !s.bag.some((b) => b.id === i.id) && Math.hypot(i.x - s.x, i.z - s.z) < REACH_M)
  if (ice) return `ice${ice.id}`
  // leaving right after stepping out is never what the player meant
  if (Math.hypot(home.x - s.x, home.z - s.z) < HOME_M && (s.bag.length > 0 || s.t > 20)) return 'home'
  return null
}
const WORK_S: Record<string, number> = { mate: 3.2, home: 1.2 }

export function stepWalk(w: MoonWorld, s: Walker, inp: WalkInput, home: { x: number; z: number }, skills: Skills, dt: number): void {
  if (s.over) return
  s.t += dt
  const m = Math.min(1, Math.hypot(inp.dx, inp.dz))
  const { dx, dz } = slopeAt(w, s.x, s.z)
  const uphill = m > 0 ? (dx * inp.dx + dz * inp.dz) / (Math.hypot(inp.dx, inp.dz) || 1) : 0
  // going down is easy; coming back up is what kills
  const pace = WALK_MS * (inp.run ? 1.6 : 1) * (uphill > 0 ? Math.max(0.34, 1 - 1.05 * uphill) : Math.min(1.25, 1 - 0.4 * uphill))
  if (m > 0 && !(inp.hold && s.target)) {
    let nx = s.x + inp.dx * pace * dt
    let nz = s.z + inp.dz * pace * dt
    // boulders push the walker around them instead of stopping the walk (or can be jumped over)
    for (const r of w.rocks) {
      if (r.s <= 0.9 || s.up >= r.s) continue
      const d = Math.hypot(nx - r.x, nz - r.z)
      const min = r.s * 0.85 + 0.3
      if (d >= min) continue
      const ux = d > 0.01 ? (nx - r.x) / d : 1
      const uz = d > 0.01 ? (nz - r.z) / d : 0
      const turn = ux * inp.dz - uz * inp.dx > 0 ? 1 : -1
      nx = r.x + ux * min - uz * turn * pace * dt
      nz = r.z + uz * min + ux * turn * pace * dt
    }
    const hull = Math.hypot(nx - home.x, nz - home.z)
    if (hull < SHIP_R) {
      const ux = hull > 0.01 ? (nx - home.x) / hull : 0
      const uz = hull > 0.01 ? (nz - home.z) / hull : -1
      const turn = ux * inp.dz - uz * inp.dx > 0 ? 1 : -1
      nx = home.x + ux * SHIP_R - uz * turn * pace * dt
      nz = home.z + uz * SHIP_R + ux * turn * pace * dt
    }
    if (Math.hypot(nx, nz) < WORLD_R) {
      s.x = nx
      s.z = nz
    }
  }
  if (inp.jump && s.up === 0) s.vup = 2.6
  s.up += s.vup * dt
  s.vup -= MOON_G * dt
  if (s.up <= 0) s.up = s.vup = 0
  s.o2 -= (m === 0 ? 0.75 : inp.run ? 1.85 : 1) * dt

  const can = actionAt(w, s, home)
  if (can !== s.target) {
    s.target = can
    s.work = 0
  }
  if (inp.hold && can) {
    s.work += dt / ((WORK_S[can] ?? 2.4) / (can === 'home' ? 1 : skills.work))
    if (s.work >= 1) {
      s.work = 0
      s.target = null
      if (can === 'home') s.over = 'home'
      else if (can === 'mate') s.mate.state = 'saved'
      else s.bag.push(w.ice.find((i) => `ice${i.id}` === can)!)
    }
  } else s.work = Math.max(0, s.work - dt * 2)

  // the companion falls when you have something to lose
  if (s.mate.state === 'ok' && (s.bag.some((b) => b.kind === 'blue') || s.bag.length >= 3 || (s.bag.length > 0 && s.o2 < s.o2Max * 0.55))) s.mate.state = 'hurt'
  if (s.mate.state === 'hurt') {
    s.mate.air -= dt
    if (s.mate.air <= 0) s.mate.state = 'lost'
  }
  if (s.o2 <= 0) {
    s.o2 = 0
    s.over = 'blackout'
  }
}

export const bagValue = (bag: Ice[]) => bag.reduce((t, i) => t + ICE_VALUE[i.kind], 0)

/** Seconds of air a straight walk home would take from here (what a careful explorer keeps in mind). */
export function airToGetHome(w: MoonWorld, s: { x: number; z: number }, home: { x: number; z: number }): number {
  const d = Math.hypot(home.x - s.x, home.z - s.z)
  const n = Math.max(1, Math.ceil(d / 4))
  let t = 0
  for (let i = 0; i < n; i++) {
    const a = i / n
    const b = (i + 1) / n
    const ha = w.height(s.x + (home.x - s.x) * a, s.z + (home.z - s.z) * a)
    const hb = w.height(s.x + (home.x - s.x) * b, s.z + (home.z - s.z) * b)
    const up = (hb - ha) / (d / n || 1)
    t += d / n / (WALK_MS * (up > 0 ? Math.max(0.34, 1 - 1.05 * up) : Math.min(1.25, 1 - 0.4 * up)))
  }
  return t
}

/** Reading of the neutron detector, 0..1: fewer neutrons = hydrogen nearby. The richest ice reads from farther away. */
export function detector(w: MoonWorld, s: Walker, skills: Skills): number {
  let best = 0
  for (const i of w.ice) {
    if (s.bag.some((b) => b.id === i.id)) continue
    const range = (i.kind === 'blue' ? 46 : 30) * skills.detector
    best = Math.max(best, 1 - Math.hypot(i.x - s.x, i.z - s.z) / range)
  }
  return best
}

// ---------------------------------------------------------------------------------------------- ending

export interface MoonResult {
  ending: 'triumph' | 'price' | 'empty' | 'blackout' | 'crash'
  valueM: number
  /** the person who will not fly again */
  hurt: CrewId | null
  stars: number
}
export function settleMoon(l: Lander, s: Walker | null, crew: [CrewId, CrewId]): MoonResult {
  if (l.down === 'crash' || !s) return { ending: 'crash', valueM: 0, hurt: null, stars: 0 }
  const hurt = s.mate.state === 'lost' || (s.over === 'home' && s.mate.state === 'hurt') ? crew[1] : null
  if (s.over !== 'home') return { ending: 'blackout', valueM: 0, hurt: hurt ?? crew[0], stars: 0 }
  const valueM = bagValue(s.bag)
  if (hurt) return { ending: 'price', valueM, hurt, stars: valueM >= 25 ? 1 : 0 }
  if (valueM === 0) return { ending: 'empty', valueM, hurt, stars: 0 }
  return { ending: 'triumph', valueM, hurt, stars: 1 + (valueM >= 20 ? 1 : 0) + (valueM >= 40 ? 1 : 0) }
}
