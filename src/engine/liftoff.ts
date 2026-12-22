// "Flight 4": the launch seen from the seat (prototype). Three rockets were lost; this one carries two people. You fly by
// hand: keep the rocket on its path, ease the engines when the air pushes hardest, drop the first stage in time, and
// decide whether to go on or pull the escape handle. Pure rules, no React, no three.js.
// Inspired by real flights: lightning on Apollo 12 (1969), a private rocket's fourth try (2008), the Soyuz escape (2018).
import { mulberry32 } from './rng'
import type { CrewId } from './moon'

export type Cargo = 'light' | 'full'
export const CARGO_VALUE: Record<Cargo, number> = { light: 20, full: 45 }
export const ROCKET_COST = 40
export const ORBIT_KMS = 7.8

export interface LiftSkills {
  /** steadier hand on the stick */
  hand: number
  /** engines run cooler */
  cool: number
  /** wider window to drop the stage, and quicker repairs */
  sharp: number
  /** quicker on the handles */
  quick: number
}
const SKILL: Record<CrewId, Partial<LiftSkills>> = { goicochea: { hand: 1.35 }, chicho: { cool: 1.35 }, roberto: { sharp: 1.6 }, franchesca: { quick: 1.7 } }
export function liftSkills(crew: CrewId[]): LiftSkills {
  const s: LiftSkills = { hand: 1, cool: 1, sharp: 1, quick: 1 }
  for (const id of crew) for (const [k, v] of Object.entries(SKILL[id])) s[k as keyof LiftSkills] *= v
  return s
}

/** What will happen on this flight: fixed by the seed, so a friend can fly the same one. */
export interface Weather {
  gust: (t: number) => { x: number; y: number }
  boltAt: number
  hotAt: number
  hotEngine: 0 | 1 | 2
  /** temperature at which the sick engine really gives up (nobody on board knows it) */
  breakAt: number
}
export function makeWeather(seed: number): Weather {
  const r = mulberry32(seed)
  const w = Array.from({ length: 6 }, () => ({ f: 0.35 + r() * 1.5, p: r() * 6.28, a: 0.5 + r() * 0.8 }))
  const sum = (t: number, k: number) => w.slice(k, k + 3).reduce((s, q) => s + q.a * Math.sin(t * q.f + q.p), 0) / 2
  return { gust: (t) => ({ x: sum(t, 0), y: sum(t, 3) }), boltAt: 10 + r() * 3, hotAt: 27 + r() * 3, hotEngine: Math.floor(r() * 3) as 0 | 1 | 2, breakAt: RISK_HEAT + r() * (MAX_HEAT - RISK_HEAT) }
}

export type LiftOver = 'orbit' | 'escape' | 'late' | 'short'
export interface Lift {
  /** seconds since liftoff (negative = countdown) */
  t: number
  /** height (km) and speed (km/s), compressed in time but not in size */
  alt: number
  v: number
  stage: 1 | 2
  /** seconds of full thrust left in the burning stage, and its full tank */
  fuel: number
  tank: number
  throttle: number
  /** how far the nose is from the path, −1..1 on each axis, and how fast it is swinging */
  dx: number
  dy: number
  rx: number
  ry: number
  /** push of the air now (1 = the most the rocket was built for) */
  q: number
  /** wear of the structure: at 1 it breaks up */
  stress: number
  engines: number
  /** temperature of the sick engine; 0 = healthy */
  heat: number
  hot: boolean
  dark: boolean
  /** seconds since the first stage went dry (the moment to drop it) */
  dry: number
  sep: 'clean' | 'early' | 'late' | null
  target: LiftAction | null
  work: number
  escape: number
  over: LiftOver | null
}
export type LiftAction = 'breaker' | 'engine' | 'stage'
export interface LiftInput {
  /** stick, −1..1 */
  x: number
  y: number
  ease: boolean
  /** the control the player is looking at, and whether the action key is held */
  at: LiftAction | null
  hold: boolean
  escape: boolean
}

export const COUNT_S = 6
/** inside this circle the rocket is on its path and nothing is lost: what the player sees is the rule */
export const PATH_R = 0.48
/** an overheated engine can give up at any point between these two */
export const RISK_HEAT = 0.8
export const MAX_HEAT = 1.16
const TANK1 = 40
const TANK2 = 26
const EASY = 0.62
const LOAD: Record<Cargo, number> = { light: 1.02, full: 0.966 }

export function startLift(): Lift {
  return { t: -COUNT_S, alt: 0, v: 0, stage: 1, fuel: TANK1, tank: TANK1, throttle: 0, dx: 0, dy: 0, rx: 0, ry: 0, q: 0, stress: 0, engines: 3, heat: 0, hot: false, dark: false, dry: 0, sep: null, target: null, work: 0, escape: 0, over: null }
}

/** Which controls can be used at this moment. */
export function liftActions(s: Lift): LiftAction[] {
  const out: LiftAction[] = []
  if (s.dark) out.push('breaker')
  if (s.hot && s.stage === 1 && s.engines === 3) out.push('engine')
  if (s.stage === 1 && s.t > 0 && s.fuel < TANK1 * 0.14) out.push('stage')
  return out
}

export function stepLift(w: Weather, s: Lift, inp: LiftInput, skills: LiftSkills, cargo: Cargo, dt: number): void {
  if (s.over) return
  s.t += dt
  if (s.t < 0) {
    s.throttle += ((s.t > -1.6 ? 0.55 : 0) - s.throttle) * Math.min(1, dt * 3)
    return
  }
  // ---- engines
  const want = s.fuel > 0 ? (inp.ease ? EASY : 1) : 0
  s.throttle += (want - s.throttle) * Math.min(1, dt * 4)
  const share = s.stage === 1 ? s.engines / 3 : 1
  s.fuel = Math.max(0, s.fuel - s.throttle * share * dt)
  const off = Math.min(1, Math.hypot(s.dx, s.dy))
  const astray = Math.max(0, off - PATH_R) / (1 - PATH_R)
  const push = (s.stage === 1 ? 0.092 : 0.208) * LOAD[cargo] * s.throttle * share * (1 - 0.5 * astray) * (s.dark ? 0.8 : 1) * (s.stage === 1 && s.engines === 2 ? 0.88 : 1)
  // gravity takes its part until the rocket is moving sideways fast enough
  const pull = 0.021 * Math.max(0, 1 - s.v / 6.4)
  s.v = Math.max(0, s.v + (push - pull) * dt)
  s.alt += Math.max(0, s.v * (s.stage === 1 ? 0.92 : 0.3) * dt * (s.stage === 1 ? 1.35 : 2.4))

  // ---- air: thin air up high, dense air down low, worst in between
  s.q = Math.exp(-s.alt / 10.5) * (s.v / 0.86) ** 2 * 2.2
  const load = s.q * (0.55 + 0.45 * s.throttle) * (1.2 + 1.4 * astray)
  s.stress += Math.max(0, load - 0.72) * 0.062 * dt + Math.max(0, off - 0.75) * 0.07 * dt

  // ---- the nose wants to wander; the pilot brings it back
  const g = w.gust(s.t)
  const windy = s.stage === 1 ? Math.min(1, s.t / 5) * (0.35 + 0.75 * Math.min(1.2, s.q)) * (s.dark ? 1.35 : 1) : 0.16
  const swing = (d: number, v: number, wind: number, stick: number) => v + (d * 0.75 + wind * 0.8 * windy - stick * 1.75 * skills.hand - v * 0.9) * dt
  s.rx = swing(s.dx, s.rx, g.x, inp.x)
  s.ry = swing(s.dy, s.ry, g.y, inp.y)
  s.dx = Math.max(-1, Math.min(1, s.dx + s.rx * dt))
  s.dy = Math.max(-1, Math.min(1, s.dy + s.ry * dt))
  if (Math.abs(s.dx) === 1) s.rx = 0
  if (Math.abs(s.dy) === 1) s.ry = 0

  // ---- what goes wrong
  if (!s.dark && s.t >= w.boltAt && s.t - dt < w.boltAt) s.dark = true
  if (s.stage === 1 && !s.hot && s.t >= w.hotAt) {
    s.hot = true
    s.heat = 0.3
  }
  if (s.hot && s.stage === 1) {
    if (s.engines === 3) s.heat += ((s.throttle > 0.8 ? 0.055 : 0.02) / skills.cool) * Math.min(1, s.throttle * 1.4) * dt
    else s.heat = Math.max(0, s.heat - 0.12 * dt)
  }

  // ---- hands
  const can = inp.at && liftActions(s).includes(inp.at) ? inp.at : null
  if (can !== s.target) {
    s.target = can
    s.work = 0
  }
  if (can && inp.hold) {
    s.work += dt / ({ breaker: 1 / skills.sharp, engine: 0.9 / skills.quick, stage: 0.18 }[can])
    if (s.work >= 1) {
      s.work = 0
      s.target = null
      if (can === 'breaker') s.dark = false
      else if (can === 'engine') s.engines = 2
      else dropStage(s, skills)
    }
  } else s.work = 0
  s.escape = inp.escape ? s.escape + (dt / 0.7) * skills.quick : Math.max(0, s.escape - dt * 3)

  // ---- a dry first stage is dead weight: every second counts
  if (s.stage === 1 && s.fuel <= 0) {
    s.dry += dt
    if (s.dry > 1.3 * skills.sharp) s.rx += Math.sign(s.dx || 1) * 0.5 * dt
  }

  // ---- how it ends
  if (s.escape >= 1) s.over = 'escape'
  else if (s.stress >= 1 || (s.hot && s.stage === 1 && s.engines === 3 && s.heat >= w.breakAt)) s.over = 'late'
  else if (s.v >= ORBIT_KMS) s.over = 'orbit'
  else if ((s.stage === 2 && s.fuel <= 0) || s.dry > 9) s.over = 'short'
}

function dropStage(s: Lift, skills: LiftSkills) {
  s.sep = s.fuel > TANK1 * 0.035 ? 'early' : s.dry > 1.3 * skills.sharp ? 'late' : 'clean'
  if (s.sep === 'late') s.stress += 0.08
  if (s.sep === 'clean') s.v += 0.06
  s.stage = 2
  s.fuel = s.tank = TANK2
  s.throttle = 0
  s.hot = false
  s.heat = 0
  s.dry = 0
}

export interface LiftResult {
  ending: LiftOver
  valueM: number
  hurt: CrewId | null
  stars: number
  /** what is left in the tanks goes down to the Moon with you: extra fuel for the landing, 0..0.25 */
  spare: number
}
export function settleLift(s: Lift, crew: [CrewId, CrewId], cargo: Cargo): LiftResult {
  if (s.over !== 'orbit') return { ending: s.over ?? 'short', valueM: 0, hurt: s.over === 'late' ? crew[1] : null, stars: 0, spare: 0 }
  const spare = Math.min(0.25, (s.fuel / s.tank) * 1.4)
  return { ending: 'orbit', valueM: CARGO_VALUE[cargo], hurt: null, stars: 1 + (s.stress < 0.45 ? 1 : 0) + (cargo === 'full' ? 1 : 0), spare }
}
