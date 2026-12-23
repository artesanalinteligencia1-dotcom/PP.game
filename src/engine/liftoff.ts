// "Flight 4": the launch with people on board. Outside, the rocket lights and climbs by itself (LaunchScene3D). Inside,
// one thing at a time: hold the course, find a switch in the dark, decide how long to trust a sick engine, drop the empty
// stage. Whoever is beside you holds the course while your hands are busy. Pure rules, no React, no three.js.
// Inspired by real flights: lightning on Apollo 12 (1969), the escape towers of Soyuz (1983, 2018), a private rocket's
// fourth try (2008). The tower works: nobody is lost here. What you can lose is the ship.
import { mixSeed, mulberry32 } from './rng'
import type { CrewId } from './moon'

/** what reaching orbit pays, and what the sick engine can add */
export const ORBIT_PAY = 20
export const NERVE_PAY = 25
export const ORBIT_KMS = 7.8
/** the picture goes inside the ship this long after liftoff */
export const INSIDE_AT = 8.5

export interface LiftSkills {
  /** steadier hand on the stick */
  hand: number
  /** engines run cooler */
  cool: number
  /** a wider beam in the dark, and a wider moment to drop the stage */
  sharp: number
  /** hears that an engine is going before it goes */
  quick: number
}
const SKILL: Record<CrewId, Partial<LiftSkills>> = { goicochea: { hand: 1.35 }, chicho: { cool: 1.35 }, roberto: { sharp: 1.5 }, franchesca: { quick: 1.7 } }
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
  /** heat at which the sick engine really gives up (nobody on board knows it) */
  breakAt: number
  /** heats at which it only sounds bad */
  fakes: number[]
  /** where the red switch is on the wall */
  mirror: boolean
}
/** `calm` < 1 softens the wind: the first time up has to be learned, not suffered. */
export function makeWeather(seed: number, calm = 1): Weather {
  const r = mulberry32(seed)
  const w = Array.from({ length: 6 }, () => ({ f: 0.35 + r() * 1.5, p: r() * 6.28, a: 0.5 + r() * 0.8 }))
  const sum = (t: number, k: number) => (calm * w.slice(k, k + 3).reduce((s, q) => s + q.a * Math.sin(t * q.f + q.p), 0)) / 2
  const breakAt = RISK_HEAT + r() * (MAX_HEAT - RISK_HEAT)
  return {
    gust: (t) => ({ x: sum(t, 0), y: sum(t, 3) }),
    boltAt: 16 + r() * 2.5,
    hotAt: 27 + r() * 2,
    breakAt,
    fakes: [0.42 + r() * 0.1, 0.58 + r() * 0.1].filter((h) => h < breakAt - 0.2),
    mirror: r() < 0.5,
  }
}

/** Some rockets do not get past the start. Seconds after liftoff, or null. Never before the first time in orbit. */
export function padBlast(seed: number, veteran: boolean): number | null {
  const r = mulberry32(mixSeed(seed ^ 0x51f7))
  return veteran && r() < 0.12 ? 2.4 + r() * 3 : null
}

export type LiftOver = 'orbit' | 'late' | 'short' | 'pad'
export type LiftPhase = 'climb' | 'dark' | 'hot' | 'drop' | 'space'
export interface Lift {
  /** seconds since liftoff */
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
  /** seconds you stayed with the sick engine */
  nerve: number
  bolt: boolean
  dark: boolean
  /** seconds since the first stage went dry */
  dry: number
  sep: 'clean' | 'early' | 'late' | null
  over: LiftOver | null
}
export interface LiftInput {
  /** stick, −1..1: it brings the nose back */
  x: number
  y: number
  /** staying with the sick engine */
  hold: boolean
}

/** inside this circle the rocket is on its path and nothing is lost: what the player sees is the rule */
export const PATH_R = 0.48
/** an overheated engine can give up at any point between these two */
export const RISK_HEAT = 0.8
export const MAX_HEAT = 1.16
const HEAT_RATE = 0.055
/** seconds between the real warning and the end */
export const WARN_S = 1.7
/** the longest anyone can stay */
export const NERVE_S = (MAX_HEAT - 0.3) / HEAT_RATE
const TANK1 = 40
const TANK2 = 26

export function startLift(): Lift {
  return { t: 0, alt: 0, v: 0, stage: 1, fuel: TANK1, tank: TANK1, throttle: 0.55, dx: 0, dy: 0, rx: 0, ry: 0, q: 0, stress: 0, engines: 3, heat: 0, hot: false, nerve: 0, bolt: false, dark: false, dry: 0, sep: null, over: null }
}

export const liftPhase = (s: Lift): LiftPhase => (s.dark ? 'dark' : s.stage === 2 ? 'space' : s.fuel <= 0 ? 'drop' : s.hot && s.engines === 3 ? 'hot' : 'climb')

const heatRate = (k: LiftSkills) => HEAT_RATE / k.cool
/** The engine is really going: this is the last moment to let go. */
export const liftWarned = (w: Weather, s: Lift, k: LiftSkills) => liftPhase(s) === 'hot' && s.heat >= w.breakAt - WARN_S * k.quick * heatRate(k)

const unit = (x: number) => Math.max(-1, Math.min(1, x))
/** The hands of whoever is beside you. */
export const autopilot = (s: Lift): LiftInput => ({ x: unit(s.dx * 2.2 + s.rx * 1.5), y: unit(s.dy * 2.2 + s.ry * 1.5), hold: false })

/**
 * A pointer pulls the nose towards itself, softly: resting it in the middle is not enough against the wind, leaning it
 * to the other side is. `p` is where it points, in the same units as the nose.
 */
export const pull = (d: number, p: number) => unit((p - d) * 0.8)

export function stepLift(w: Weather, s: Lift, inp: LiftInput, skills: LiftSkills, dt: number): void {
  if (s.over) return
  const phase = liftPhase(s)
  // in the dark nobody measures anything: the ship suffers, and the climb almost stops
  if (phase === 'dark') {
    s.stress += 0.024 * dt
    dt *= 0.25
  }
  s.t += dt
  const steer = phase === 'climb' || phase === 'space' ? inp : autopilot(s)

  // ---- engines: they ease by themselves where the air is worst
  const want = s.fuel > 0 ? (s.q > 0.72 ? 0.62 : 1) : 0
  s.throttle += (want - s.throttle) * Math.min(1, dt * 4)
  const share = s.stage === 1 ? s.engines / 3 : 1
  s.fuel = Math.max(0, s.fuel - s.throttle * share * dt)
  const off = Math.min(1, Math.hypot(s.dx, s.dy))
  const astray = Math.max(0, off - PATH_R) / (1 - PATH_R)
  const push = (s.stage === 1 ? 0.097 : 0.218) * s.throttle * share * (1 - 0.5 * astray)
  // gravity takes its part until the rocket is moving sideways fast enough
  const pull = 0.021 * Math.max(0, 1 - s.v / 6.4)
  s.v = Math.max(0, s.v + (push - pull) * dt)
  s.alt += Math.max(0, s.v * (s.stage === 1 ? 0.92 : 0.3) * dt * (s.stage === 1 ? 1.35 : 2.4))

  // ---- air: thin up high, dense down low, worst in between
  s.q = Math.exp(-s.alt / 10.5) * (s.v / 0.86) ** 2 * 2.2
  s.stress += (Math.max(0, s.q * (0.55 + 0.45 * s.throttle) * (1.2 + 1.4 * astray) - 0.72) * 0.05 + astray * 0.085) * dt

  // ---- the nose wants to wander; hands bring it back
  const g = w.gust(s.t)
  const windy = s.stage === 1 ? Math.min(1, s.t / 5) * (0.45 + 0.65 * Math.min(1.2, s.q)) : 0.3
  const swing = (d: number, v: number, wind: number, stick: number) => v + (d * 0.75 + wind * 0.8 * windy - stick * 1.75 * skills.hand - v * 0.9) * dt
  s.rx = swing(s.dx, s.rx, g.x, steer.x)
  s.ry = swing(s.dy, s.ry, g.y, steer.y)
  s.dx = unit(s.dx + s.rx * dt)
  s.dy = unit(s.dy + s.ry * dt)
  if (Math.abs(s.dx) === 1) s.rx = 0
  if (Math.abs(s.dy) === 1) s.ry = 0

  // ---- what goes wrong
  if (!s.bolt && s.t >= w.boltAt) s.bolt = s.dark = true
  if (!s.dark && s.stage === 1 && !s.hot && s.t >= w.hotAt) {
    s.hot = true
    s.heat = 0.3
  } else if (phase === 'hot') {
    if (inp.hold) {
      s.heat += heatRate(skills) * dt
      s.nerve += dt
    } else s.engines = 2
  }

  // ---- an empty stage is dead weight, and in the end somebody drops it
  if (phase === 'drop') {
    s.dry += dt
    if (s.dry > 7) dropStage(s, 'late')
  }

  // ---- how it ends
  if (s.stress >= 1 || (phase === 'hot' && s.engines === 3 && s.heat >= w.breakAt)) s.over = 'late'
  else if (s.v >= ORBIT_KMS) s.over = 'orbit'
  else if (s.stage === 2 && s.fuel <= 0) s.over = 'short'
}

/** The red switch: the light comes back. */
export function restoreLight(s: Lift) {
  s.dark = false
  s.rx = s.ry = 0
}
export function dropStage(s: Lift, sep: 'clean' | 'early' | 'late') {
  s.sep = sep
  if (sep === 'clean') s.v += 0.08
  else s.stress = Math.min(0.97, s.stress + 0.1)
  s.stage = 2
  s.fuel = s.tank = TANK2
  s.throttle = 0
  s.hot = false
  s.heat = s.dry = 0
}

/** From the pad to the moment the picture goes inside. */
export function climbTo(w: Weather, skills: LiftSkills, until = INSIDE_AT): Lift {
  const s = startLift()
  while (s.t < until) stepLift(w, s, autopilot(s), skills, 1 / 60)
  return s
}

/** 0..1: how much of the longest stay you dared. */
export const nerveOf = (s: Pick<Lift, 'nerve'>) => Math.min(1, s.nerve / NERVE_S)
export const nervePay = (s: Pick<Lift, 'nerve'>) => Math.round(NERVE_PAY * nerveOf(s))

export interface LiftResult {
  ending: LiftOver
  valueM: number
  /** the escape tower works: nobody */
  hurt: null
  stars: number
  /** what is left in the tanks goes down to the Moon with you: extra fuel for the landing, 0..0.25 */
  spare: number
  /** it never got past the start: the ship is paid back */
  refund?: boolean
}
export function settleLift(s: Lift): LiftResult {
  if (s.over !== 'orbit') return { ending: s.over ?? 'short', valueM: 0, hurt: null, stars: 0, spare: 0, ...(s.over === 'pad' && { refund: true }) }
  const spare = Math.min(0.25, (s.fuel / s.tank) * 1.4)
  return { ending: 'orbit', valueM: ORBIT_PAY + nervePay(s), hurt: null, stars: 1 + (s.stress < 0.45 ? 1 : 0) + (nerveOf(s) >= 0.45 ? 1 : 0), spare }
}
