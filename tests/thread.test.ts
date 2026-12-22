import { mulberry32 } from '../src/engine/rng'
import { describe, expect, it } from 'vitest'
import { DAY_S, HATCH, LATCH, LINE_M, MEMORY, MEMORY_VALUE, STRAP, WING_S, WING_VALUE, dist3, makeThreadWorld, restFrame, settleThread, startThread, stepThread, threadAct, threadSkills, type P3, type ThreadEnding, type ThreadInput, type Walk3 } from '../src/engine/thread'
import type { CrewId } from '../src/engine/moon'

const DT = 1 / 30
type Job = 'memory' | 'strap' | 'latch' | 'mate'
interface Hands {
  /** seconds between seeing and pushing */
  late: number
  /** speed error the player does not bother to correct (m/s) */
  loose: number
  /** cruising speed (m/s) */
  pace: number
  /** seconds looking around when the goal changes */
  doubt: number
  /** how crooked they aim (radians) */
  skew: number
  /** shortest time a key stays down */
  press: number
}
const GOOD: Hands = { late: 0.2, loose: 0.35, pace: 2.6, doubt: 1, skew: 0.1, press: 0.2 }
const NORMAL: Hands = { late: 0.3, loose: 0.5, pace: 2.4, doubt: 2.2, skew: 0.2, press: 0.35 }
const CLUMSY: Hands = { late: 0.45, loose: 0.7, pace: 2.2, doubt: 3.5, skew: 0.3, press: 0.5 }
const CREWS: [CrewId, CrewId][] = [['roberto', 'franchesca'], ['goicochea', 'chicho'], ['chicho', 'roberto'], ['franchesca', 'goicochea']]

/** A person with four keys and a brake: looks at the goal, pushes in eight directions, sees everything late. */
function walk(seed: number, crew: [CrewId, CrewId], jobs: Job[], h: Hands): Walk3 {
  const w = makeThreadWorld(seed)
  const k = threadSkills(crew)
  const s = startThread(k)
  const seen: { p: P3; v: P3 }[] = []
  const r = mulberry32(seed * 77 + 5)
  let pause = h.doubt
  let last: Job | 'home' | null = null
  let keys: ThreadInput | null = null
  let hold = 0
  let sy = 0
  let sp = 0
  for (let i = 0; i < 12000 && !s.over; i++) {
    const done = { memory: s.memory, strap: s.open !== null, latch: s.latched || s.dead, mate: s.mate.state === 'held' || s.mate.state === 'gone' }
    const job = jobs.find((j) => !done[j]) ?? 'home'
    const goal = { memory: MEMORY, strap: STRAP, latch: LATCH, mate: s.mate, home: HATCH }[job]
    const ref = job === 'mate' && s.mate.state === 'drift' ? { x: s.mate.vx, y: s.mate.vy, z: s.mate.vz } : { x: 0, y: 0, z: 0 }
    seen.push({ p: { x: s.x, y: s.y, z: s.z }, v: { x: s.vx, y: s.vy, z: s.vz } })
    const e = seen[Math.max(0, seen.length - 1 - Math.round(h.late / DT))]
    // the satellite is in the way of the memory: go over it
    const via = job === 'memory' && s.z > -17 ? { x: 0, y: 3.4, z: s.z > -13 && s.y < 2.5 ? -11 : -18 } : (job === 'strap' || job === 'latch' || job === 'home') && s.z < -16.6 ? { x: 0, y: 3.4, z: -13 } : goal
    const dx = via.x - e.p.x
    const dy = via.y - e.p.y
    const dz = via.z - e.p.z
    const d = Math.max(0.01, Math.hypot(dx, dy, dz))
    const pace = Math.min(job === 'mate' ? h.pace * 1.5 : h.pace, 0.35 + d * 0.32)
    const want = { x: (dx / d) * pace + ref.x, y: (dy / d) * pace + ref.y, z: (dz / d) * pace + ref.z }
    const ex = want.x - e.v.x
    const ey = want.y - e.v.y
    const ez = want.z - e.v.z
    const miss = Math.hypot(ex, ey, ez)
    if (i % 45 === 0) {
      sy = (r() * 2 - 1) * h.skew
      sp = (r() * 2 - 1) * h.skew
    }
    const yaw = Math.atan2(-dx, -dz) + sy
    const pitch = Math.max(-1.5, Math.min(1.5, Math.asin(dy / d) + sp))
    const inp: ThreadInput = { x: 0, y: 0, yaw, pitch, brake: false, act: false, unclip: false }
    if (job !== last) {
      last = job
      pause = h.doubt * (0.6 + r() * 0.8)
    }
    pause -= DT
    hold -= DT
    const act = threadAct(s, k)
    if (pause > 0) inp.brake = pause < h.doubt * 0.5 // finds the brake while looking around
    else if (act === job && (job !== 'mate' || s.mate.state === 'drift')) inp.act = true
    else if (act === 'reel') inp.act = true
    else if (hold > 0 && keys) Object.assign(inp, { x: keys.x, y: keys.y, brake: keys.brake })
    else if (miss > h.loose) {
      // turn the correction into keys: forward and sideways of the look, or the brake when it is mostly "too fast"
      const f = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) }
      const r = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) }
      const rel = { x: e.v.x - ref.x, y: e.v.y - ref.y, z: e.v.z - ref.z }
      const fwd = ex * f.x + ey * f.y + ez * f.z
      const side = ex * r.x + ez * r.z
      const stray = Math.hypot(rel.x, rel.y, rel.z) - (rel.x * f.x + rel.y * f.y + rel.z * f.z)
      const rest = restFrame(s, yaw, pitch)
      if ((fwd < -h.loose || stray > 1) && (job !== 'mate' || rest.x !== 0)) inp.brake = true
      else {
        inp.y = Math.abs(fwd) > h.loose * 0.6 ? Math.sign(fwd) : 0
        inp.x = Math.abs(side) > h.loose * 0.6 ? Math.sign(side) : 0
        if (!inp.x && !inp.y) inp.brake = stray > 0.3
      }
      keys = inp
      hold = h.press
    }
    if (job === 'memory' && s.clipped && dist3(s, HATCH) > LINE_M - 1.2) inp.unclip = true
    if (job === 'mate' && s.clipped && dist3(s, HATCH) > LINE_M - 2.5) inp.unclip = true
    stepThread(w, s, inp, k, DT)
  }
  return s
}
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1)
/** share of flights (all crews, 40 different blows) that end like this */
const share = (jobs: Job[], h: Hands, crews = CREWS) => {
  const ends = crews.flatMap((crew) => SEEDS.map((seed) => settleThread(walk(seed, crew, jobs, h), crew).ending))
  return (e: ThreadEnding) => ends.filter((x) => x === e).length / ends.length
}
const still: ThreadInput = { x: 0, y: 0, yaw: 0, pitch: 0, brake: false, act: false, unclip: false }

describe('The Thread: the spacewalk, with human hands', () => {
  it('saves one of the two every time: the wing or the person', () => {
    for (const h of [GOOD, NORMAL, CLUMSY]) {
      expect(share(['strap', 'latch'], h)('left')).toBe(1)
      expect(share(['strap', 'mate'], h)('human')).toBeGreaterThan(0.98)
    }
  }, 20000)

  it('saving both is a bet that depends on the hands', () => {
    const [good, normal, clumsy] = [GOOD, NORMAL, CLUMSY].map((h) => share(['strap', 'latch', 'mate'], h)('triumph'))
    expect(good).toBeGreaterThan(0.95)
    expect(normal).toBeGreaterThan(0.7)
    expect(normal).toBeLessThan(0.95)
    expect(clumsy).toBeGreaterThan(0.35)
    expect(clumsy).toBeLessThan(0.65)
  }, 20000)

  it('going for the person first costs the wing', () => {
    expect(share(['strap', 'mate', 'latch'], NORMAL)('human')).toBeGreaterThan(0.95)
  }, 20000)

  it('wanting the photos too is for the best', () => {
    const all: Job[] = ['memory', 'strap', 'latch', 'mate']
    expect(share(all, GOOD)('triumph')).toBeGreaterThan(0.4)
    expect(share(all, NORMAL)('triumph')).toBeLessThan(0.25)
  }, 20000)

  it('who goes matters when the hands are poor', () => {
    const both: Job[] = ['strap', 'latch', 'mate']
    const results = CREWS.map((c) => share(both, CLUMSY, [c])('triumph'))
    expect(Math.max(...results) - Math.min(...results)).toBeGreaterThan(0.1)
  }, 20000)
})

describe('The Thread: rules', () => {
  const crew: [CrewId, CrewId] = ['roberto', 'chicho']
  const k = threadSkills(crew)
  const go = (s: Walk3, inp: Partial<ThreadInput>, seconds: number) => {
    const w = makeThreadWorld(1)
    for (let i = 0; i < seconds / DT && !s.over; i++) stepThread(w, s, { ...still, ...inp }, k, DT)
    return s
  }

  it('is deterministic', () => expect(walk(7, crew, ['strap', 'latch', 'mate'], NORMAL)).toEqual(walk(7, crew, ['strap', 'latch', 'mate'], NORMAL)))

  it('the line holds: nobody passes its end while tied, and with no gas it brings you home', () => {
    const s = startThread(k)
    s.x = 4
    const w = makeThreadWorld(1)
    for (let i = 0; i < 60 / DT; i++) {
      stepThread(w, s, { ...still, y: 1, pitch: 0.9 }, k, DT)
      expect(dist3(s, HATCH)).toBeLessThanOrEqual(LINE_M + 1e-6)
    }
    expect(s.gas).toBe(0)
    go(s, { act: true }, 60)
    expect(s.over).toBe('home')
  })

  it('untied and without gas there is no way back', () => {
    const s = go(startThread(k), { unclip: true }, DT)
    s.gas = 0
    s.vx = 1
    s.z = -6
    expect(go(s, {}, 20).over).toBe('adrift')
    expect(settleThread(s, crew)).toMatchObject({ ending: 'adrift', valueM: 0, hurt: 'chicho', stars: 0 })
  })

  it('the photos are beyond the line', () => expect(dist3(MEMORY, HATCH)).toBeGreaterThan(LINE_M + 2.1))

  it('cutting the strap throws the companion, and a loose wing tears off', () => {
    const s = startThread(k)
    Object.assign(s, { x: STRAP.x + 0.6, y: STRAP.y, z: STRAP.z + 1.2 })
    go(s, { act: true }, 4)
    expect(s.open).not.toBeNull()
    expect(s.mate.state).toBe('drift')
    go(s, { brake: true }, WING_S)
    expect(s.dead).toBe(true)
    expect(threadAct({ ...s, ...LATCH }, k)).not.toBe('latch')
  })

  it('without cutting, night leaves the satellite without power', () => {
    const s = go(startThread(k), { brake: true }, DAY_S + 1)
    expect(s.dead).toBe(true)
  })

  it('pays what you bring and remembers who you left', () => {
    const base = { ...startThread(k), open: 5, over: 'home' as const }
    const left = settleThread({ ...base, latched: true, memory: true, mate: { ...base.mate, state: 'drift' } }, crew)
    expect(left).toEqual({ ending: 'left', valueM: WING_VALUE + MEMORY_VALUE, hurt: 'chicho', stars: 1 })
    const both = settleThread({ ...base, latched: true, memory: true, mate: { ...base.mate, state: 'held' } }, crew)
    expect(both).toEqual({ ending: 'triumph', valueM: WING_VALUE + MEMORY_VALUE, hurt: null, stars: 3 })
    expect(settleThread({ ...base, mate: { ...base.mate, state: 'held', cold: 1 } }, crew)).toMatchObject({ ending: 'human', hurt: 'chicho', stars: 0 })
    expect(settleThread({ ...base, mate: { ...base.mate, state: 'held' } }, crew)).toMatchObject({ ending: 'human', hurt: null, stars: 2 })
    expect(settleThread({ ...base, open: null }, crew).ending).toBe('empty')
  })
})
