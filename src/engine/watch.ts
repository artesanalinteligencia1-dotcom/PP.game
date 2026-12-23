// The moments of a flight that are played with your hands instead of being answered with a button. Pure rules: what will
// come, when, and how well it went (skill 0–100). `decide(s, playId(skill))` in simulate.ts turns that into consequences.
// Everything comes from the mission's seed and the week, never from its random stream: a played moment does not change
// what happens later, so the same decisions still give the same mission.
import type { Quality } from './simulate'
import { mixSeed, mulberry32 } from './rng'

export type MomentKind = 'photo' | 'turn' | 'steady' | 'hold' | 'signal'

/** Which hand skill answers each event. The ones that are missing (money, planned silence) are settled by the team. */
export const MOMENTS: Record<string, MomentKind> = {
  science_opportunity: 'photo',
  debris_conjunction: 'turn',
  chaotic_drift: 'steady',
  chaos_correction: 'steady',
  aerobrake_storm: 'steady',
  landing_storm: 'steady',
  solar_flare: 'hold',
  battery_anomaly: 'hold',
  lunar_eclipse: 'hold',
  dust_storm: 'hold',
  station_outage: 'signal',
}
/** Long missions would repeat themselves: after these, the team answers alone. */
export const MAX_PLAYED = 6
export const MAX_SAME = 2

interface Flight {
  seed: number
  week: number
  pending: { eventId: string } | null
  decisions: { eventId: string; optionId: string }[]
}

/** The moment to play now, or null when the team settles it. */
export function momentOf(s: Flight): MomentKind | null {
  const kind = s.pending && MOMENTS[s.pending.eventId]
  if (!kind) return null
  const played = s.decisions.filter((d) => skillOf(d.optionId) !== null)
  if (played.length >= MAX_PLAYED || played.filter((d) => MOMENTS[d.eventId] === kind).length >= MAX_SAME) return null
  return kind
}

export const playId = (skill: number) => `play~${Math.round(Math.max(0, Math.min(100, skill)))}`
/** The skill inside a decision, or null if it was an ordinary choice. */
export function skillOf(optionId: string): number | null {
  const m = /^play~(\d{1,3})$/.exec(optionId)
  return m ? Math.min(100, Number(m[1])) : null
}
export const skillQuality = (skill: number): Quality => (skill >= 60 ? 'good' : skill >= 25 ? 'ok' : 'poor')

const roll = (s: Pick<Flight, 'seed' | 'week'>, salt: number) => mulberry32(mixSeed((s.seed ^ Math.imul(s.week + 1, 7919) ^ Math.imul(salt, 104729)) >>> 0))

// ---- turn: pieces of junk cross where you are. There is no time to move away, only to turn edge-on.

/** Where a piece crosses, in half wingspans from the centre of the ship. */
export interface Piece {
  x: number
  y: number
  r: number
}
export interface Wave {
  /** seconds after the start */
  at: number
  pieces: Piece[]
  /** one angle (radians, 0..π) that lets everything through */
  clear: number
}
export const WAVES = 5
/** half the width of a wing */
export const WING_HALF = 0.13

/** Does a piece touch the wings when the ship is turned `angle`? */
export function touches(p: Piece, angle: number): boolean {
  const along = p.x * Math.cos(angle) + p.y * Math.sin(angle)
  const across = -p.x * Math.sin(angle) + p.y * Math.cos(angle)
  return Math.abs(along) < 1 + p.r && Math.abs(across) < WING_HALF + p.r
}
export const isHit = (w: Wave, angle: number) => w.pieces.some((p) => touches(p, angle))

export function turnPlan(s: Pick<Flight, 'seed' | 'week'>): Wave[] {
  const rnd = roll(s, 1)
  let clear = 0
  let at = 2.6
  return Array.from({ length: WAVES }, (_, i) => {
    // every wave asks for a real turn, and leaves a little less time
    const before = clear
    clear = (clear + (rnd() < 0.5 ? -1 : 1) * (0.7 + rnd() * 0.85) + 2 * Math.PI) % Math.PI
    if (i) at += 2.5 - i * 0.22
    const pieces: Piece[] = []
    for (let guard = 0; pieces.length < 3 + (i > 2 ? 1 : 0) && guard < 200; guard++) {
      // the first one is right where the wing was: standing still is never an answer
      const a = (pieces.length ? clear + 0.32 + rnd() * (Math.PI - 0.64) : before) + (rnd() < 0.5 ? Math.PI : 0)
      const d = pieces.length ? 0.5 + rnd() * 0.45 : 0.7 + rnd() * 0.25
      const p = { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.05 + rnd() * 0.05 }
      const room = Math.abs(-p.x * Math.sin(clear) + p.y * Math.cos(clear)) - WING_HALF - p.r
      if (room > 0.07 && pieces.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 0.3)) pieces.push(p)
    }
    return { at, pieces, clear }
  })
}
export const turnSkill = (hits: number) => 100 - (100 * Math.min(hits, WAVES)) / WAVES
/** What is left of the solar wings after so many hits. */
export const wingsLeft = (skill: number) => 1 - 0.09 * Math.round(((100 - skill) * WAVES) / 100)

// ---- steady: gusts push the nose off the path. Bring it back every time.

export const STEADY_S = 11
/** radians off the path that still count as on it */
export const STEADY_OK = 0.26
/** The ship falls off the path by itself, like a broom on a finger. `push` −1..1 brings it back. */
export function steadyStep(q: { a: number; w: number }, push: number, dt: number) {
  q.w += (q.a - push * 6 - q.w * 2) * dt
  q.a += q.w * dt
  if (Math.abs(q.a) > 1.35) {
    q.a = 1.35 * Math.sign(q.a)
    q.w = 0
  }
}
export const steadySkill = (good: number) => Math.min(100, Math.round((108 * good) / STEADY_S))
export interface Kick {
  at: number
  spin: number
}
export function steadyPlan(s: Pick<Flight, 'seed' | 'week'>): Kick[] {
  const rnd = roll(s, 2)
  const kicks: Kick[] = []
  for (let at = 1.2; at < STEADY_S - 0.8; at += 1.15 + rnd() * 0.75) kicks.push({ at, spin: (rnd() < 0.5 ? -1 : 1) * (0.9 + rnd() * 0.9 + at * 0.05) })
  return kicks
}

// ---- hold: every second you stay is worth more, and one of them is the last.

export interface HoldPlan {
  /** when it arrives. Never shown. */
  end: number
  /** the true warning */
  warn: number
  /** warnings that mean nothing */
  fakes: number[]
}
/** `tough` = a computer or a battery made for this: it lasts longer. */
export function holdPlan(s: Pick<Flight, 'seed' | 'week'>, tough = false): HoldPlan {
  const rnd = roll(s, 3)
  const end = (5 + rnd() * 6) * (tough ? 1.3 : 1)
  const fakes = [0.25, 0.55].map((k) => end * (k + rnd() * 0.18)).filter(() => rnd() < 0.6)
  return { end, warn: end - 0.85 - rnd() * 0.5, fakes }
}
/** Zero = you stayed too long. */
export const holdSkill = (held: number, p: HoldPlan) => (held >= p.end ? 0 : Math.max(5, Math.round((100 * held) / p.end)))

// ---- signal: somewhere in the noise there is a voice. And something else.

export const SIGNAL_S = 22
export const SIGNAL_HOLD_S = 2
/** how close the antenna has to be (the dial goes from −1 to 1) */
export const SIGNAL_WIDTH = 0.05
export interface SignalPlan {
  voice: number
  /** where something knocks, that is not your station */
  other: number
}
export function signalPlan(s: Pick<Flight, 'seed' | 'week'>): SignalPlan {
  const rnd = roll(s, 4)
  const side = rnd() < 0.5 ? -1 : 1
  return { voice: side * (0.4 + rnd() * 0.5), other: -side * (0.3 + rnd() * 0.5) }
}
/** 0 = noise, 1 = clear */
export const clarity = (dial: number, at: number) => Math.exp(-(((dial - at) / 0.11) ** 2))
export const signalSkill = (foundAt: number | null) => (foundAt === null ? 0 : Math.round(40 + 60 * Math.max(0, 1 - foundAt / SIGNAL_S)))

// ---- photo: one pass, one plate.

export const PASS_S = 11
/** Off-centre in half frames, and how fast the camera was still moving (frames per second). */
export function photoSkill(dx: number, dy: number, speed: number): number {
  const off = Math.hypot(dx, dy)
  if (off >= 1.25) return 0
  return Math.round(100 * Math.min(1, 1.12 - off * 0.85) * Math.max(0.35, 1 - Math.max(0, speed - 0.12) * 0.9))
}
