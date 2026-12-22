// "Three Knocks": a station has been dead for nine days, dark, frozen and slowly turning. Two people wait inside.
// First you dock by hand to a port that goes round and round; then you float in with a lamp.
// One battery feeds everything: your lamp, and the warmth of the crewmate who keeps the ship alive for you.
// Pure rules, no drawing: metres, seconds, z grows towards you.
import { mulberry32 } from './rng'
import type { CrewId } from './moon'

export type Trapped = 'nina' | 'tito'
export interface V3 {
  x: number
  y: number
  z: number
}

/** docking: how far you start, how centred and how gently you must touch */
export const DOCK = { start: 46, catch: 0.62, soft: 0.95, hard: 1.9 }
/** the station turns around its middle, so its port draws a circle */
export const TURN = { r: 1.7, s: 40 }
/** seconds while the pressure settles and the door opens: long enough to hear them */
export const LATCH_S = 6
/** inside: a corridor, a node, a stuck hatch and the far module */
export const NODE = { from: -8, to: -12 }
export const HATCH_Z = -12.2
export const END_Z = -22.6
export const LINES: V3[] = [
  { x: -0.95, y: 0.1, z: -4.5 },
  { x: 0.35, y: 1.3, z: -10 },
  { x: 0.95, y: -0.05, z: -17.4 },
]
export const PEOPLE: Record<Trapped, V3> = { nina: { x: 0.95, y: -0.35, z: -9.4 }, tito: { x: -0.35, y: -0.2, z: -21.4 } }
export const HOME: V3 = { x: 0, y: 0, z: -0.2 }
export const REACH = 1.45
/** seconds each one can still take the cold, from the moment you dock */
export const WARM_S: Record<Trapped, number> = { nina: 38, tito: 58 }
/** below this the ship is too cold for the person who waits in it */
export const COLD_SHIP = 20
export const PAY = { dock: 10, light: 30 }

export interface StationWorld {
  seed: number
  /** where the port is at the start, and which way it goes round */
  a0: number
  dir: 1 | -1
}
export function makeStationWorld(seed: number): StationWorld {
  const r = mulberry32(seed + 303)
  return { seed, a0: r() * Math.PI * 2, dir: r() < 0.5 ? 1 : -1 }
}
export const portAngle = (w: StationWorld, t: number) => w.a0 + (w.dir * t * Math.PI * 2) / TURN.s
export function portAt(w: StationWorld, t: number) {
  const a = portAngle(w, t)
  const k = (w.dir * Math.PI * 2) / TURN.s
  return { x: Math.cos(a) * TURN.r, y: Math.sin(a) * TURN.r, vx: -Math.sin(a) * TURN.r * k, vy: Math.cos(a) * TURN.r * k }
}

export interface StationSkills {
  /** wider catch */
  steady: number
  /** hatch and cables */
  iron: number
  /** the battery lasts */
  watts: number
  /** moves and grabs */
  hands: number
}
export function stationSkills(crew: readonly CrewId[]): StationSkills {
  const has = (c: CrewId) => crew.includes(c)
  return { steady: has('goicochea') ? 1.3 : 1, iron: has('chicho') ? 1.35 : 1, watts: has('roberto') ? 1.2 : 1, hands: has('franchesca') ? 1.15 : 1 }
}

export type StationAct = 'line0' | 'line1' | 'line2' | 'hatch' | 'nina' | 'tito' | 'drop' | 'home'
export interface Station extends V3 {
  phase: 'dock' | 'latch' | 'in'
  t: number
  /** seconds in the present phase */
  since: number
  vx: number
  vy: number
  vz: number
  /** 0–100 */
  heat: number
  lamp: boolean
  /** times you hit the ring and bounced */
  bumps: number
  hard: boolean
  lines: [boolean, boolean, boolean]
  hatch: boolean
  people: Record<Trapped, { state: 'wait' | 'held' | 'safe' | 'lost'; warm: number }>
  target: StationAct | null
  work: number
  over: 'home' | 'frozen' | 'crash' | null
}
export function startStation(): Station {
  return {
    phase: 'dock', t: 0, since: 0, x: -5.5, y: 2.6, z: DOCK.start, vx: 0, vy: 0, vz: -0.8, heat: 100, lamp: true, bumps: 0, hard: false,
    lines: [false, false, false], hatch: false,
    people: { nina: { state: 'wait', warm: WARM_S.nina }, tito: { state: 'wait', warm: WARM_S.tito } },
    target: null, work: 0, over: null,
  }
}
export const lit = (s: Station) => s.lines.every(Boolean)
export const held = (s: Station): Trapped | null => (s.people.nina.state === 'held' ? 'nina' : s.people.tito.state === 'held' ? 'tito' : null)

export interface StationInput {
  /** −1..1: docking = right and up; inside = right and forward */
  x: number
  y: number
  yaw: number
  pitch: number
  /** docking only */
  ahead: boolean
  brake: boolean
  act: boolean
}

export const roomAt = (z: number) => (z < NODE.from && z > NODE.to ? 1.4 : 0.95)
const WORK_S: Record<StationAct, number> = { line0: 3.8, line1: 3.8, line2: 3.8, hatch: 6, nina: 1.2, tito: 1.2, drop: 0.7, home: 1.5 }

/** what your hands can do from here: the closest thing you are looking at */
export function stationAct(s: Station, yaw: number, pitch: number): StationAct | null {
  if (s.phase !== 'in' || s.over) return null
  const who = held(s)
  if (s.z > -1.3) return who ? 'drop' : s.since > 4 ? 'home' : null
  if (who) return null
  const at: [StationAct, V3][] = []
  s.lines.forEach((on, i) => !on && at.push([`line${i}` as StationAct, LINES[i]]))
  for (const p of ['nina', 'tito'] as const) if (s.people[p].state === 'wait') at.push([p, PEOPLE[p]])
  if (!s.hatch) at.push(['hatch', { x: 0, y: 0, z: HATCH_Z }])
  const eye = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) }
  let best: StationAct | null = null
  let score = 9
  for (const [id, p] of at) {
    const d = { x: p.x - s.x, y: p.y - s.y, z: p.z - s.z }
    const m = Math.hypot(d.x, d.y, d.z)
    if (m > REACH || (p.z < HATCH_Z && !s.hatch)) continue
    const face = (d.x * eye.x + d.y * eye.y + d.z * eye.z) / Math.max(0.01, m)
    if (face < 0.45 && m > 0.6) continue
    const k = m + (1 - face) * 1.2
    if (k < score) [best, score] = [id, k]
  }
  return best
}

export function stepStation(w: StationWorld, s: Station, i: StationInput, k: StationSkills, dt: number) {
  if (s.over) return
  s.t += dt
  s.since += dt
  // the battery: a door open to a frozen station costs more than the lamp
  const drain = (s.phase === 'dock' ? 0.22 : lit(s) ? 0.04 : 0.46) + (s.lamp ? 0.28 : 0)
  s.heat = Math.max(0, s.heat - (drain / k.watts) * dt)
  if (s.heat <= 0) {
    s.over = 'frozen'
    return
  }
  if (s.phase !== 'dock') for (const p of Object.values(s.people)) {
    if ((p.state !== 'wait' && p.state !== 'held') || lit(s)) continue
    p.warm -= dt * (p.state === 'held' ? 0.35 : 1)
    if (p.warm <= 0) p.state = 'lost'
  }

  if (s.phase === 'dock') {
    const ease = 1 - Math.exp(-dt / 0.75)
    s.vx += (i.x * 1.5 - s.vx) * ease
    s.vy += (i.y * 1.5 - s.vy) * ease
    s.vz += (i.ahead ? -0.75 : 0) * dt + (i.brake ? 1.05 : 0) * dt
    s.vz = Math.min(1, Math.max(-3.2, s.vz))
    s.x += s.vx * dt
    s.y += s.vy * dt
    s.z += s.vz * dt
    if (s.z > DOCK.start + 6) [s.z, s.vz] = [DOCK.start + 6, 0]
    if (s.z > 0) return
    const p = portAt(w, s.t)
    const off = Math.hypot(s.x - p.x, s.y - p.y)
    const speed = -s.vz
    if (speed >= DOCK.hard) {
      s.over = 'crash'
    } else if (off <= DOCK.catch * k.steady) {
      s.hard = speed > DOCK.soft
      if (s.hard) {
        s.heat = Math.max(1, s.heat - 14)
        s.people.nina.warm -= 6
        s.people.tito.warm -= 6
      }
      Object.assign(s, { phase: 'latch', since: 0, x: 0, y: 0, z: -0.5, vx: 0, vy: 0, vz: 0 })
    } else {
      s.bumps++
      s.heat = Math.max(1, s.heat - 4)
      s.z = 0.05
      s.vz = 0.7
    }
    return
  }
  if (s.phase === 'latch') {
    if (s.since >= LATCH_S) Object.assign(s, { phase: 'in', since: 0 })
    return
  }

  // ---- inside: you push off the walls, and nothing stops at once
  const who = held(s)
  const pace = (who ? 1.05 : 1.8) * k.hands
  const m = Math.max(1, Math.hypot(i.x, i.y))
  const cp = Math.cos(i.pitch)
  const want = {
    x: ((-Math.sin(i.yaw) * cp * i.y + Math.cos(i.yaw) * i.x) / m) * pace,
    y: ((Math.sin(i.pitch) * i.y) / m) * pace,
    z: ((-Math.cos(i.yaw) * cp * i.y - Math.sin(i.yaw) * i.x) / m) * pace,
  }
  s.target = stationAct(s, i.yaw, i.pitch)
  const busy = i.act && s.target !== null
  const ease = 1 - Math.exp(-dt / (busy ? 0.15 : 0.5))
  s.vx += ((busy ? 0 : want.x) - s.vx) * ease
  s.vy += ((busy ? 0 : want.y) - s.vy) * ease
  s.vz += ((busy ? 0 : want.z) - s.vz) * ease
  s.x += s.vx * dt
  s.y += s.vy * dt
  s.z += s.vz * dt
  const far = s.hatch ? END_Z + 0.5 : HATCH_Z + 0.55
  if (s.z < far) [s.z, s.vz] = [far, 0]
  if (s.z > -0.1) [s.z, s.vz] = [-0.1, 0]
  // the hatch is a hole you pass through the middle of
  const room = Math.abs(s.z - HATCH_Z) < 0.35 ? 0.35 : roomAt(s.z) - 0.35
  const r = Math.hypot(s.x, s.y)
  if (r > room) {
    s.x *= room / r
    s.y *= room / r
  }
  if (!busy) {
    s.work = 0
    return
  }
  const quick = s.target === 'nina' || s.target === 'tito' ? k.hands : s.target === 'hatch' || s.target!.startsWith('line') ? k.iron : 1
  s.work += (dt * quick) / WORK_S[s.target!]
  if (s.work < 1) return
  s.work = 0
  switch (s.target) {
    case 'hatch':
      s.hatch = true
      break
    case 'nina':
    case 'tito':
      s.people[s.target].state = 'held'
      break
    case 'drop':
      s.people[who!].state = 'safe'
      break
    case 'home':
      s.over = 'home'
      break
    default:
      s.lines[Number(s.target!.slice(4))] = true
  }
  s.target = null
}

export const stationValue = (s: Station) => (s.phase === 'dock' ? 0 : PAY.dock + (lit(s) ? PAY.light : 0))
/** who stays in the cold. In a station with light and heat, whoever is still awake can wait for the next ship */
export const missing = (s: Station) => (['nina', 'tito'] as const).filter((p) => s.people[p].state !== 'safe' && !(lit(s) && s.people[p].state !== 'lost'))

export type StationEnding = 'all' | 'people' | 'light' | 'left' | 'empty' | 'frozen' | 'crash'
export interface StationResult {
  ending: StationEnding
  valueM: number
  stars: number
  missing: Trapped[]
  /** your crewmate, if the ship got too cold (or crashed) */
  hurt: CrewId | null
  /** the far hatch was opened */
  opened: boolean
}
export function settleStation(s: Station, crew: readonly [CrewId, CrewId]): StationResult {
  const gone = missing(s)
  const light = lit(s)
  const lost = s.over === 'frozen' || s.over === 'crash'
  const ending: StationEnding = s.over === 'frozen' ? 'frozen' : s.over === 'crash' ? 'crash' : !gone.length ? (light ? 'all' : 'people') : light ? 'light' : gone.length === 2 ? 'empty' : 'left'
  return {
    ending,
    valueM: lost ? 0 : stationValue(s),
    stars: lost ? 0 : 2 - gone.length + (light ? 1 : 0),
    missing: gone,
    hurt: lost || s.heat < COLD_SHIP ? crew[1] : null,
    opened: s.hatch,
  }
}
