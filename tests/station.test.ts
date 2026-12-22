import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../src/engine/rng'
import type { CrewId } from '../src/engine/moon'
import { COLD_SHIP, DOCK, HATCH_Z, HOME, LINES, PEOPLE, held, lit, makeStationWorld, portAt, settleStation, startStation, stationSkills, stepStation, type Station, type StationAct, type StationEnding, type StationInput, type V3 } from '../src/engine/station'

const DT = 1 / 30
interface Hands {
  /** seconds between seeing and doing */
  late: number
  /** how far off centre they stop correcting (m) */
  loose: number
  /** closing speed they dare (m/s) */
  pace: number
  /** seconds looking around in the dark when the goal changes */
  doubt: number
  /** how crooked they aim (radians) */
  skew: number
}
const GOOD: Hands = { late: 0.2, loose: 0.15, pace: 2, doubt: 1.2, skew: 0.1 }
const NORMAL: Hands = { late: 0.3, loose: 0.25, pace: 1.7, doubt: 2.8, skew: 0.2 }
const CLUMSY: Hands = { late: 0.45, loose: 0.4, pace: 1.5, doubt: 4.5, skew: 0.32 }
const CREWS: [CrewId, CrewId][] = [['roberto', 'franchesca'], ['goicochea', 'chicho'], ['chicho', 'roberto'], ['franchesca', 'goicochea']]
type Job = Exclude<StationAct, 'drop' | 'home'>
const idle: StationInput = { x: 0, y: 0, yaw: 0, pitch: 0, ahead: false, brake: false, act: false }

/** A person with four keys and two buttons, who sees everything late and gets lost in the dark. */
function play(seed: number, crew: [CrewId, CrewId], jobs: Job[], h: Hands, until: 'end' | 'docked' = 'end'): Station {
  const w = makeStationWorld(seed)
  const k = stationSkills(crew)
  const s = startStation()
  const r = mulberry32(seed * 91 + 7)
  const seen: { x: number; y: number; z: number; vz: number; t: number }[] = []
  let last = ''
  let pause = 0
  let sy = 0
  let sp = 0
  for (let n = 0; n < 15000 && !s.over; n++) {
    if (until === 'docked' && s.phase !== 'dock') break
    if (s.phase === 'dock') {
      seen.push({ x: s.x, y: s.y, z: s.z, vz: s.vz, t: s.t })
      const e = seen[Math.max(0, seen.length - 1 - Math.round(h.late / DT))]
      const p = portAt(w, e.t)
      const dx = p.x - e.x
      const dy = p.y - e.y
      const off = Math.hypot(dx, dy)
      // off centre near the ring: wait for it. Otherwise slower and slower
      const pace = e.z < 7 && off > 0.6 ? 0 : Math.min(h.pace, 0.45 + e.z * 0.09)
      const push = (d: number) => (Math.abs(d) > h.loose ? Math.max(-1, Math.min(1, Math.sign(d) * (Math.abs(d) > 0.9 ? 1 : 0.45))) : 0)
      stepStation(w, s, { ...idle, x: push(dx), y: push(dy), ahead: -e.vz < pace - 0.12, brake: -e.vz > pace + 0.12 }, k, DT)
      continue
    }
    const who = held(s)
    const done = (j: Job) => (j === 'hatch' ? s.hatch : j === 'nina' || j === 'tito' ? s.people[j].state === 'safe' || s.people[j].state === 'lost' : s.lines[Number(j.slice(4))])
    const job = who ? 'home' : jobs.find((j) => !done(j)) ?? 'home'
    const goal: V3 = job === 'home' ? HOME : job === 'hatch' ? { x: 0, y: 0, z: HATCH_Z } : job === 'nina' || job === 'tito' ? PEOPLE[job] : LINES[Number(job.slice(4))]
    if (job !== last) {
      last = job
      pause = h.doubt * (0.6 + r() * 0.8)
    }
    if (n % 40 === 0) {
      sy = (r() * 2 - 1) * h.skew
      sp = (r() * 2 - 1) * h.skew
    }
    // through the middle of the hatch
    const via = (s.z - HATCH_Z) * (goal.z - HATCH_Z) < 0 && Math.abs(s.z - HATCH_Z) > 0.5 ? { x: 0, y: 0, z: HATCH_Z } : goal
    const d = { x: via.x - s.x, y: via.y - s.y, z: via.z - s.z }
    const yaw = Math.atan2(-d.x, -d.z) + sy
    const pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) + sp
    pause -= DT
    const ready = s.target !== null && (s.target === job || s.target === 'drop' || (s.target === 'home' && job === 'home'))
    stepStation(w, s, { ...idle, yaw, pitch, y: pause > 0 || ready ? 0 : 1, act: ready && pause < h.doubt * 0.5 }, k, DT)
  }
  return s
}
const RUNS = 60
function rate(jobs: Job[], h: Hands, ok: (e: StationEnding, s: Station) => boolean) {
  let n = 0
  for (let i = 0; i < RUNS; i++) {
    const crew = CREWS[i % 4]
    const s = play(i + 1, crew, jobs, h)
    if (ok(settleStation(s, crew).ending, s)) n++
  }
  return Math.round((n / RUNS) * 100)
}
const EVERYTHING: Job[] = ['line0', 'line1', 'nina', 'hatch', 'line2', 'tito']
const PEOPLE_FIRST: Job[] = ['nina', 'hatch', 'tito']
const LIGHT_FIRST: Job[] = ['line0', 'line1', 'hatch', 'line2', 'nina', 'tito']
const MONEY: Job[] = ['line0', 'line1', 'hatch', 'line2']

describe('Three Knocks', () => {
  it('is the same station for the same seed', () => {
    expect(play(4, CREWS[0], EVERYTHING, NORMAL)).toEqual(play(4, CREWS[0], EVERYTHING, NORMAL))
  })
  it('most people manage to dock by hand, and it costs them time', () => {
    const t = [GOOD, NORMAL, CLUMSY].map((h) => {
      const all = Array.from({ length: RUNS }, (_, i) => play(i + 1, CREWS[i % 4], [], h, 'docked'))
      const ok = all.filter((s) => s.phase === 'latch')
      return { ok: ok.length / RUNS, s: ok.reduce((a, s) => a + s.t, 0) / ok.length, heat: ok.reduce((a, s) => a + s.heat, 0) / ok.length, bumps: all.reduce((a, s) => a + s.bumps, 0) / RUNS }
    })
    if (process.env.SHOW) console.log(t)
    expect(t[1].ok).toBeGreaterThan(0.95)
    expect(t[2].ok).toBeGreaterThan(0.85)
    expect(t[1].s).toBeGreaterThan(25)
    expect(t[2].s).toBeLessThan(95)
  })
  it('balance: people first is within reach, everything is for the best', () => {
    const none = (s: Station) => s.over === 'home' && s.heat >= COLD_SHIP
    const table = Object.fromEntries(
      ([['good', GOOD], ['normal', NORMAL], ['clumsy', CLUMSY]] as const).map(([n, h]) => [
        n,
        {
          people: rate(PEOPLE_FIRST, h, (e) => e === 'people' || e === 'all'),
          peopleWarm: rate(PEOPLE_FIRST, h, (e, s) => e === 'people' && none(s)),
          all: rate(EVERYTHING, h, (e) => e === 'all'),
          allWarm: rate(EVERYTHING, h, (e, s) => e === 'all' && none(s)),
          light: rate(MONEY, h, (e) => e === 'light' || e === 'all'),
          nina: rate(['nina'], h, (e) => e === 'left'),
          gamble: rate(LIGHT_FIRST, h, (e) => e === 'all'),
          gambleNina: rate(LIGHT_FIRST, h, (_, s) => s.people.nina.state === 'safe'),
        },
      ]),
    )
    if (process.env.SHOW) {
      console.log(JSON.stringify(table))
      for (const h of [GOOD, NORMAL, CLUMSY]) for (const j of [PEOPLE_FIRST, EVERYTHING]) {
        const all = Array.from({ length: 24 }, (_, i) => play(i + 1, CREWS[i % 4], j, h))
        const dock = Array.from({ length: 24 }, (_, i) => play(i + 1, CREWS[i % 4], [], h, 'docked'))
        const av = (f: (s: Station) => number, l = all) => +(l.reduce((a, s) => a + f(s), 0) / l.length).toFixed(1)
        console.log('dock', av((s) => s.t, dock), 'bumps', av((s) => s.bumps), 'hard', av((s) => +s.hard), 'inside', av((s) => s.since), 'heat', av((s) => s.heat), 'nina', av((s) => s.people.nina.warm), 'tito', av((s) => s.people.tito.warm))
      }
    }
    expect(table.good.people).toBeGreaterThan(85)
    expect(table.normal.people).toBeGreaterThan(65)
    expect(table.clumsy.people).toBeLessThan(table.normal.people)
    expect(table.normal.nina).toBeGreaterThan(85)
    expect(table.good.all).toBeGreaterThan(35)
    expect(table.normal.all).toBeLessThan(table.good.all)
    expect(table.normal.all).toBeLessThan(50)
    // light first is the most profitable bet, and Nina is what you bet
    expect(table.normal.light).toBeGreaterThan(85)
    expect(table.normal.gambleNina).toBeLessThan(45)
  })
  it('hitting too fast ends it, a bit too fast hurts, off centre bounces', () => {
    const w = makeStationWorld(2)
    const k = stationSkills(['roberto', 'chicho'])
    const hit = (vz: number, off = 0) => {
      const s = startStation()
      const p = portAt(w, DT)
      Object.assign(s, { x: p.x + off, y: p.y, z: 0.01, vz: -vz })
      stepStation(w, s, idle, k, DT)
      return s
    }
    expect(hit(0.6)).toMatchObject({ phase: 'latch', hard: false })
    expect(hit(1.4)).toMatchObject({ phase: 'latch', hard: true })
    expect(hit(1.4).heat).toBeLessThan(hit(0.6).heat - 10)
    expect(hit(DOCK.hard + 0.1).over).toBe('crash')
    const b = hit(0.6, 1.5)
    expect(b).toMatchObject({ phase: 'dock', bumps: 1 })
    expect(b.vz).toBeGreaterThan(0)
  })
  it('bringing the light back stops the cold for everyone', () => {
    const w = makeStationWorld(5)
    const k = stationSkills(['roberto', 'chicho'])
    const s = startStation()
    Object.assign(s, { phase: 'in', z: -5, lines: [true, true, true] })
    const warm = s.people.tito.warm
    for (let i = 0; i < 3000; i++) stepStation(w, s, idle, k, DT)
    expect(lit(s)).toBe(true)
    expect(s.people.tito.warm).toBe(warm)
    expect(s.heat).toBeGreaterThan(70)
  })
  it('waiting is not safe: the cold takes them one by one, then the ship', () => {
    const w = makeStationWorld(5)
    const s = startStation()
    Object.assign(s, { phase: 'in', z: -5 })
    let first = 0
    let second = 0
    for (let i = 0; i < 20000 && !s.over; i++) {
      stepStation(w, s, idle, stationSkills(['franchesca', 'chicho']), DT)
      if (!first && s.people.nina.state === 'lost') first = s.t
      if (!second && s.people.tito.state === 'lost') second = s.t
    }
    expect(first).toBeLessThan(second)
    expect(s.over).toBe('frozen')
    expect(settleStation(s, ['franchesca', 'chicho'])).toMatchObject({ ending: 'frozen', stars: 0, hurt: 'chicho', valueM: 0 })
  })
  it('you cannot reach through a shut hatch, nor work with someone in your arms', () => {
    const w = makeStationWorld(5)
    const k = stationSkills(['roberto', 'chicho'])
    const s = startStation()
    Object.assign(s, { phase: 'in', z: -11 })
    for (let i = 0; i < 200; i++) stepStation(w, s, { ...idle, y: 1 }, k, DT)
    expect(s.z).toBeGreaterThan(HATCH_Z)
    expect(s.target).toBe('hatch')
    s.people.nina.state = 'held'
    stepStation(w, s, idle, k, DT)
    expect(s.target).toBeNull()
  })
  it('the most profitable ending is not the one with the most people', () => {
    const crew: [CrewId, CrewId] = ['roberto', 'chicho']
    const end = (o: Partial<Station>, nina: 'safe' | 'lost', tito: 'safe' | 'lost') => {
      const s = { ...startStation(), phase: 'in' as const, over: 'home' as const, ...o }
      s.people = { nina: { state: nina, warm: 9 }, tito: { state: tito, warm: 9 } }
      return settleStation(s, crew)
    }
    const money = end({ lines: [true, true, true] }, 'lost', 'lost')
    const kind = end({}, 'safe', 'safe')
    expect(money).toMatchObject({ ending: 'light', stars: 1, missing: ['nina', 'tito'] })
    expect(kind).toMatchObject({ ending: 'people', stars: 2, hurt: null })
    expect(money.valueM).toBeGreaterThan(kind.valueM)
    expect(end({ heat: 10 }, 'safe', 'safe').hurt).toBe('chicho')
    expect(end({ lines: [true, true, true] }, 'safe', 'safe')).toMatchObject({ ending: 'all', stars: 3, valueM: 40 })
    expect(end({}, 'lost', 'lost').ending).toBe('empty')
    const warm = { ...startStation(), phase: 'in' as const, over: 'home' as const, lines: [true, true, true] as [boolean, boolean, boolean] }
    expect(settleStation(warm, crew)).toMatchObject({ ending: 'all', missing: [] })
    expect(end({}, 'safe', 'lost')).toMatchObject({ ending: 'left', missing: ['tito'] })
  })
})
