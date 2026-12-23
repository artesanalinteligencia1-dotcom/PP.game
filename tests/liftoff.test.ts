import { describe, expect, it } from 'vitest'
import { INSIDE_AT, NERVE_PAY, ORBIT_PAY, PATH_R, autopilot, climbTo, dropStage, liftPhase, liftSkills, liftWarned, makeWeather, nerveOf, padBlast, pull, restoreLight, settleLift, startLift, stepLift, type Lift } from '../src/engine/liftoff'
import { CREW_IDS, type CrewId } from '../src/engine/moon'

const DT = 1 / 30
const pair: [CrewId, CrewId] = ['goicochea', 'chicho']
const plain = liftSkills([])
interface Plan {
  /** when they let go of the sick engine: at once, at the real warning, never */
  hot: 'shut' | 'warned' | 'ride'
  hands?: number
  /** seconds to find the switch */
  search?: number
  calm?: number
  sep?: 'clean' | 'late'
  /** with a mouse: it leans against the drift, or it just rests in the middle */
  mouse?: 'leans' | 'rests'
}
/** An ordinary player: sees the dot 0.28 s late and uses keys that are on or off. */
function fly(seed: number, plan: Plan, k = plain): Lift {
  const w = makeWeather(seed * 97, plan.calm ?? 1)
  const s = climbTo(w, k)
  const seen: [number, number][] = []
  const key = (v: number) => (Math.abs(v) < 0.2 ? 0 : Math.sign(v)) * (plan.hands ?? 1)
  let dark = 0
  let late = 0
  for (let i = 0; i < 9000 && !s.over; i++) {
    seen.push([s.dx + s.rx * 0.35, s.dy + s.ry * 0.35])
    const [x, y] = seen[Math.max(0, seen.length - 9)]
    const phase = liftPhase(s)
    if (phase === 'dark' && (dark += DT) > (plan.search ?? 5)) restoreLight(s)
    if (phase === 'drop' && s.dry > 0.8) dropStage(s, plan.sep ?? 'clean')
    if (liftWarned(w, s, k)) late += DT
    const at = plan.mouse && ((v: number, d: number) => -pull(d, plan.mouse === 'rests' ? 0 : -v * 1.6))
    stepLift(w, s, { x: at ? at(x, s.dx) : key(x), y: at ? at(y, s.dy) : key(y), hold: plan.hot === 'ride' || (plan.hot === 'warned' && late < 0.7) }, k, DT)
  }
  return s
}
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)
const share = (rs: Lift[], over: string) => rs.filter((s) => s.over === over).length / rs.length

describe('Flight 4: the launch', () => {
  it('the same seed always brings the same trouble', () => {
    expect(fly(4, { hot: 'shut' })).toEqual(fly(4, { hot: 'shut' }))
    expect(startLift().t).toBe(0)
  })
  it('goes inside with the ship on its path and whole', () => {
    for (const n of SEEDS) {
      const s = climbTo(makeWeather(n), plain)
      expect(s.t).toBeCloseTo(INSIDE_AT, 1)
      expect(Math.hypot(s.dx, s.dy)).toBeLessThan(PATH_R)
      expect(s.stress).toBeLessThan(0.05)
    }
  })
  it('one thing at a time: course, switch, engine, stage, course', () => {
    const w = makeWeather(5)
    const s = climbTo(w, plain)
    const seen: string[] = []
    while (!s.over) {
      const p = liftPhase(s)
      if (seen.at(-1) !== p) seen.push(p)
      if (p === 'dark') restoreLight(s)
      if (p === 'drop') dropStage(s, 'clean')
      stepLift(w, s, { ...autopilot(s), hold: s.nerve < 3 }, plain, DT)
    }
    expect(seen).toEqual(['climb', 'dark', 'climb', 'hot', 'climb', 'drop', 'space'])
  })
  it('ordinary hands are enough, on any flight', () => {
    expect(share(SEEDS.map((n) => fly(n, { hot: 'shut' })), 'orbit')).toBeGreaterThan(0.9)
  })
  it('the first time up forgives slow hands and a long search', () => {
    expect(share(SEEDS.map((n) => fly(n, { hot: 'shut', hands: 0.7, search: 12, calm: 0.55, sep: 'late' })), 'orbit')).toBeGreaterThan(0.9)
  })
  it('a mouse is as good as the keys, but it has to be used', () => {
    expect(share(SEEDS.map((n) => fly(n, { hot: 'shut', mouse: 'leans' })), 'orbit')).toBeGreaterThan(0.9)
    const rest = SEEDS.map((n) => fly(n, { hot: 'shut', mouse: 'rests' }))
    const lean = SEEDS.map((n) => fly(n, { hot: 'shut', mouse: 'leans' }))
    const worn = (rs: Lift[]) => rs.reduce((t, s) => t + s.stress, 0) / rs.length
    expect(worn(rest)).toBeGreaterThan(worn(lean) + 0.1)
  })
  it('nobody at the stick: the ship is lost', () => {
    expect(share(SEEDS.map((n) => fly(n, { hot: 'shut', hands: 0 })), 'orbit')).toBeLessThan(0.1)
  })
  it('the engine always goes in the end: what nobody knows is when', () => {
    const rs = SEEDS.map((n) => fly(n, { hot: 'ride' }))
    expect(share(rs, 'late')).toBe(1)
    const stays = rs.map((s) => s.nerve).sort((a, b) => a - b)
    expect(stays[0]).toBeGreaterThan(8)
    expect(stays.at(-1)! - stays[0]).toBeGreaterThan(4)
  })
  it('whoever listens for the real warning always gets out in time, and is paid for it', () => {
    const rs = SEEDS.map((n) => fly(n, { hot: 'warned' }))
    expect(share(rs, 'late')).toBe(0)
    const pay = (s: Lift) => settleLift(s).valueM
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
    expect(mean(rs.map(pay))).toBeGreaterThan(mean(SEEDS.map((n) => pay(fly(n, { hot: 'shut' })))) + 8)
  })
  it('inside the circle nothing is lost', () => {
    const run = (dx: number) => {
      const s = { ...startLift(), t: 20, v: 1, alt: 15, throttle: 1, bolt: true, dx }
      stepLift(makeWeather(3), s, { x: 0, y: 0, hold: false }, plain, DT)
      return s
    }
    expect(run(PATH_R - 0.05).v).toBeCloseTo(run(0).v, 9)
    expect(run(PATH_R - 0.05).stress).toBeCloseTo(run(0).stress, 9)
    expect(run(0.9).v).toBeLessThan(run(0).v)
  })
  it('nobody is lost on this flight, whatever happens', () => {
    for (const over of ['late', 'short', 'pad'] as const) expect(settleLift({ ...startLift(), over })).toMatchObject({ hurt: null, valueM: 0, stars: 0 })
    expect(settleLift({ ...startLift(), over: 'pad' }).refund).toBe(true)
    expect(settleLift({ ...startLift(), over: 'late' }).refund).toBeUndefined()
  })
  it('the pad never fails before the first time in orbit, and rarely after', () => {
    const many = Array.from({ length: 500 }, (_, i) => i)
    expect(many.every((n) => padBlast(n, false) === null)).toBe(true)
    const n = many.filter((i) => padBlast(i, true) !== null).length / 500
    expect(n).toBeGreaterThan(0.06)
    expect(n).toBeLessThan(0.18)
  })
  it('pays orbit, and more for nerve', () => {
    const s = { ...startLift(), over: 'orbit' as const, stage: 2 as const, fuel: 5, tank: 26, stress: 0.2 }
    expect(settleLift(s)).toMatchObject({ stars: 2, valueM: ORBIT_PAY })
    expect(settleLift({ ...s, nerve: 99 })).toMatchObject({ stars: 3, valueM: ORBIT_PAY + NERVE_PAY })
    expect(nerveOf({ nerve: 0 })).toBe(0)
    expect(settleLift(s).spare).toBeCloseTo(0.25, 1)
  })
  it('each person helps in a different way', () => {
    const keys = CREW_IDS.map((id) => Object.entries(liftSkills([id])).filter(([, v]) => v !== 1).map(([k]) => k).join())
    expect(new Set(keys).size).toBe(4)
    expect(liftSkills(pair)).toMatchObject({ hand: 1.35, cool: 1.35 })
  })
})
