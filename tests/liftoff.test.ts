import { describe, expect, it } from 'vitest'
import { COUNT_S, PATH_R, liftActions, liftSkills, makeWeather, settleLift, startLift, stepLift, type Cargo, type Lift } from '../src/engine/liftoff'
import { CREW_IDS, type CrewId } from '../src/engine/moon'

const DT = 1 / 30
const pair: [CrewId, CrewId] = ['roberto', 'franchesca']
interface Plan {
  /** eases the engines while the air pushes hard */
  careful: boolean
  /** nerve = full power while the engine holds, easing when it gets too hot */
  hot: 'ride' | 'ease' | 'nerve' | 'shut' | 'escape'
  /** seconds a person takes to notice and look at the right control */
  slow?: number
  hands?: number
}
/** A person at the stick: sees late, corrects in steps, looks for each control before using it. */
function fly(seed: number, cargo: Cargo, plan: Plan, crew = pair): Lift {
  const w = makeWeather(seed)
  const k = liftSkills(crew)
  const s = startLift()
  const slow = plan.slow ?? 1.2
  const hands = plan.hands ?? 1
  const since: Record<string, number> = {}
  let x = 0
  let y = 0
  for (let i = 0; i < 6000 && !s.over; i++) {
    const now = liftActions(s)
    for (const a of ['breaker', 'engine', 'stage']) since[a] = now.includes(a as never) ? (since[a] ?? 0) + DT : 0
    if (i % 8 === 0 && hands > 0) {
      x = Math.max(-1, Math.min(1, (s.dx * 2.6 + s.rx * 1.7) * hands))
      y = Math.max(-1, Math.min(1, (s.dy * 2.6 + s.ry * 1.7) * hands))
    }
    const at = since.breaker > slow ? 'breaker' : since.engine > slow && plan.hot === 'shut' ? 'engine' : now.includes('stage') && s.fuel <= 0 && s.dry > 0.35 ? 'stage' : null
    const ease = (plan.careful && s.q > 0.72) || (s.hot && s.engines === 3 && (plan.hot === 'ease' || (plan.hot === 'nerve' && s.heat > 0.66)))
    stepLift(w, s, { x, y, ease, at, hold: at !== null, escape: plan.hot === 'escape' && s.heat > 0.6 }, k, cargo, DT)
  }
  return s
}
/** An ordinary player: sees the dot 0.28 s late, uses keys, lets go of the stick to reach a control. Shuts the sick engine. */
function person(seed: number, cargo: Cargo): Lift {
  const w = makeWeather(seed * 97)
  const s = startLift()
  const seen: [number, number][] = []
  let busy = 0
  const key = (v: number) => (Math.abs(v) < 0.2 ? 0 : Math.sign(v))
  while (!s.over && s.t < 200) {
    seen.push([s.dx + s.rx * 0.35, s.dy + s.ry * 0.35])
    const [x, y] = seen[Math.max(0, seen.length - 9)]
    const need = s.dark ? 'breaker' : s.stage === 1 && s.fuel <= 0 ? 'stage' : s.hot && s.engines === 3 && s.stage === 1 ? 'engine' : null
    busy = need ? busy + DT : 0
    const away = busy > 0.6 && busy < 1.6
    stepLift(w, s, { x: away ? 0 : key(x), y: away ? 0 : key(y), ease: s.q > 0.72, at: busy > 1.3 ? need : null, hold: busy > 1.3, escape: false }, liftSkills(pair), cargo, DT)
  }
  return s
}
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)
const share = (rs: Lift[], over: string) => rs.filter((s) => s.over === over).length / rs.length

describe('Flight 4: the launch', () => {
  it('starts with a countdown and the same seed always brings the same trouble', () => {
    const s = startLift()
    expect(s.t).toBe(-COUNT_S)
    expect(makeWeather(9).boltAt).toBe(makeWeather(9).boltAt)
    expect(fly(4, 'light', { careful: true, hot: 'shut' })).toEqual(fly(4, 'light', { careful: true, hot: 'shut' }))
  })
  it('nobody at the stick: the rocket is lost', () => {
    const rs = SEEDS.map((n) => fly(n, 'light', { careful: false, hot: 'ride', hands: 0 }))
    expect(share(rs, 'orbit')).toBeLessThan(0.1)
  })
  it('a careful flight with the light cargo gets there', () => {
    const rs = SEEDS.map((n) => fly(n, 'light', { careful: true, hot: 'shut' }))
    expect(share(rs, 'orbit')).toBeGreaterThan(0.85)
  })
  it('ordinary hands on a keyboard are enough: late eyes, keys that are on or off', () => {
    const light = SEEDS.map((n) => person(n, 'light'))
    expect(share(light, 'orbit')).toBeGreaterThan(0.9)
    expect(share(SEEDS.map((n) => person(n, 'full')), 'orbit')).toBeLessThan(0.1)
  })
  it('inside the circle nothing is lost', () => {
    const run = (dx: number) => {
      const s = startLift()
      s.t = 20
      s.v = 1
      s.alt = 15
      s.throttle = 1
      s.dx = dx
      stepLift(makeWeather(3), s, { x: 0, y: 0, ease: false, at: null, hold: false, escape: false }, liftSkills(pair), 'light', DT)
      return s
    }
    expect(run(PATH_R - 0.05).v).toBeCloseTo(run(0).v, 9)
    expect(run(PATH_R - 0.05).stress).toBeCloseTo(run(0).stress, 9)
    expect(run(0.9).v).toBeLessThan(run(0).v)
  })
  it('with the full cargo, playing it safe is not enough: that is the bet', () => {
    const safe = SEEDS.map((n) => fly(n, 'full', { careful: true, hot: 'shut' }))
    const nerve = SEEDS.map((n) => fly(n, 'full', { careful: true, hot: 'nerve' }))
    expect(share(safe, 'orbit')).toBeLessThan(0.35)
    expect(share(nerve, 'orbit')).toBeGreaterThan(0.35)
    expect(share(nerve, 'orbit')).toBeLessThan(0.8)
  })
  it('a steady hand has another way: full power through the worst air, then shut the sick engine', () => {
    const brave = { careful: false, hot: 'shut' } as const
    const good = SEEDS.map((n) => fly(n, 'full', brave))
    const clumsy = SEEDS.map((n) => fly(n, 'full', { ...brave, hands: 0.3 }))
    expect(share(good, 'orbit')).toBeGreaterThan(0.6)
    expect(share(clumsy, 'orbit')).toBeLessThan(share(good, 'orbit') * 0.6)
  })
  it('ignoring the sick engine is a coin toss, and losing it costs a person', () => {
    const rs = SEEDS.map((n) => fly(n, 'full', { careful: false, hot: 'ride' }))
    expect(share(rs, 'late')).toBeGreaterThan(0.3)
    expect(share(rs, 'late')).toBeLessThan(0.8)
    const lost = rs.find((s) => s.over === 'late')!
    expect(settleLift(lost, pair, 'full')).toMatchObject({ hurt: 'franchesca', valueM: 0 })
  })
  it('the escape handle always saves both, and earns nothing', () => {
    const rs = SEEDS.map((n) => fly(n, 'full', { careful: true, hot: 'escape' }))
    expect(share(rs, 'escape')).toBe(1)
    expect(settleLift(rs[0], pair, 'full')).toMatchObject({ ending: 'escape', hurt: null, valueM: 0, stars: 0 })
  })
  it('lasts about a minute and a half', () => {
    const s = fly(3, 'light', { careful: true, hot: 'shut' })
    expect(s.t).toBeGreaterThan(55)
    expect(s.t).toBeLessThan(95)
  })
  it('what is left in the tanks helps the Moon landing', () => {
    const s = { ...startLift(), over: 'orbit' as const, stage: 2 as const, fuel: 5, tank: 26, stress: 0.2 }
    expect(settleLift(s, pair, 'light')).toMatchObject({ stars: 2, valueM: 20 })
    expect(settleLift(s, pair, 'light').spare).toBeCloseTo(0.25, 1)
  })
  it('each person helps in a different way', () => {
    const keys = CREW_IDS.map((id) => Object.entries(liftSkills([id])).filter(([, v]) => v !== 1).map(([k]) => k).join())
    expect(new Set(keys).size).toBe(4)
  })
})
export { fly, SEEDS, share }
