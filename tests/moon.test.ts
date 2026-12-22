import { describe, expect, it } from 'vitest'
import {
  CREW_IDS,
  actionAt,
  airToGetHome,
  altitude,
  bagValue,
  crewSkills,
  makeMoonWorld,
  settleMoon,
  siteQuality,
  startLander,
  startWalk,
  stepLander,
  stepWalk,
  type CrewId,
  type Lander,
  type MoonWorld,
  type Walker,
} from '../src/engine/moon'

const DT = 1 / 20
const pair: [CrewId, CrewId] = ['goicochea', 'roberto']

/** A steady pilot: flies to a clear spot at distance `goal` from the crater and comes down slowly. */
function pilot(w: MoonWorld, goal: number, crew = pair): Lander {
  const l = startLander(w, crewSkills(crew))
  let tx = 6
  let tz = goal
  search: for (let r = 0; r < 30; r += 3) for (let a = 0; a < 6.28; a += 0.7) {
    const x = 6 + Math.cos(a) * r
    const z = goal + Math.sin(a) * r
    if (siteQuality(w, x, z) === 'good') {
      tx = x
      tz = z
      break search
    }
  }
  const cmd = (e: number, v: number) => Math.max(-1, Math.min(1, (Math.max(-13, Math.min(13, e * 0.22)) - v) * 0.8))
  for (let i = 0; i < 6000 && !l.down; i++) {
    const h = altitude(w, l)
    const far = Math.hypot(tx - l.x, tz - l.z)
    const sink = far > 14 ? -Math.max(1.5, Math.min(9, h * 0.07)) : -Math.max(1.5, Math.min(11, h * 0.16))
    stepLander(w, l, { thrust: l.vy < sink, ax: cmd(tx - l.x, l.vx), az: cmd(tz - l.z, l.vz) }, DT)
  }
  return l
}

/** Walks to targets in order; `margin` = seconds of air kept on top of the way home before turning back. */
function explorer(w: MoonWorld, l: Lander, plan: { kinds: string[]; margin: number; rescue: boolean }, crew = pair): Walker {
  const k = crewSkills(crew)
  const s = startWalk(l, k)
  const home = { x: l.x, z: l.z }
  for (let i = 0; i < 12000 && !s.over; i++) {
    const left = w.ice.filter((x) => plan.kinds.includes(x.kind) && !s.bag.some((b) => b.id === x.id)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]
    const back = airToGetHome(w, s, home) + plan.margin
    const goal = s.mate.state === 'hurt' && plan.rescue ? w.fall : s.o2 < back || !left ? home : left
    const d = Math.hypot(goal.x - s.x, goal.z - s.z) || 1
    const pause = i % 100 < 20 // people stop and look around
    const act = actionAt(w, s, home)
    const wants = act !== null && (goal === home ? act === 'home' : goal === w.fall ? act === 'mate' : act === `ice${(goal as unknown as { id: number }).id}`)
    const dx = pause ? 0 : (goal.x - s.x) / d
    const dz = pause ? 0 : (goal.z - s.z) / d
    stepWalk(w, s, { dx, dz, run: s.mate.state === 'hurt' && plan.rescue, jump: false, hold: wants }, home, k, DT)
  }
  return s
}

const SEEDS = Array.from({ length: 16 }, (_, i) => i + 1)

describe('The Shadow: landing', () => {
  it('the world is the same for the same seed, and the crater is deep', () => {
    const a = makeMoonWorld(7)
    const b = makeMoonWorld(7)
    expect(a.height(40, 12)).toBe(b.height(40, 12))
    expect(a.ice).toEqual(b.ice)
    expect(a.height(0, 0)).toBeLessThan(a.height(0, 200) - 18)
  })
  it('hands off, the ship is lost', () => {
    const w = makeMoonWorld(3)
    const l = startLander(w, crewSkills(pair))
    for (let i = 0; i < 3000 && !l.down; i++) stepLander(w, l, { thrust: false, ax: 0, az: 0 }, DT)
    expect(l.down).toBe('crash')
    expect(settleMoon(l, null, pair)).toMatchObject({ ending: 'crash', valueM: 0 })
  })
  it('a steady pilot lands on the plain, with little fuel to spare', () => {
    const runs = SEEDS.map((s) => pilot(makeMoonWorld(s), 200))
    expect(runs.filter((l) => l.down !== 'crash').length).toBeGreaterThanOrEqual(15)
    const spare = runs.reduce((t, l) => t + l.fuel / l.tank, 0) / runs.length
    expect(spare).toBeGreaterThan(0.08)
    expect(spare).toBeLessThan(0.45)
  })
  it('near the crater there are fewer safe places', () => {
    const share = (z0: number, z1: number) => {
      let good = 0
      let n = 0
      for (const s of SEEDS.slice(0, 8)) {
        const w = makeMoonWorld(s)
        for (let x = -30; x <= 30; x += 6) for (let z = z0; z <= z1; z += 6) {
          n++
          if (siteQuality(w, x, z) === 'good') good++
        }
      }
      return good / n
    }
    expect(share(112, 142)).toBeLessThan(share(190, 230) * 0.75)
  })
})

describe('The Shadow: the walk is a bet', () => {
  const landed = SEEDS.map((seed) => ({ w: makeMoonWorld(seed), l: null as Lander | null }))
  const memo = new Map<string, { r: ReturnType<typeof settleMoon>; s: Walker }[]>()
  const play = (plan: Parameters<typeof explorer>[2]) => {
    const key = JSON.stringify(plan)
    if (!memo.has(key))
      memo.set(
        key,
        landed.flatMap((x) => {
          x.l ??= pilot(x.w, 200)
          if (x.l.down === 'crash') return []
          const s = explorer(x.w, x.l, plan)
          return [{ r: settleMoon(x.l, s, pair), s }]
        }),
      )
    return memo.get(key)!
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

  it('playing it safe always comes home, with little', () => {
    const runs = play({ kinds: ['frost'], margin: 25, rescue: true })
    expect(runs.filter((x) => x.s.over === 'home').length / runs.length).toBeGreaterThan(0.95)
    expect(mean(runs.map((x) => x.r.valueM))).toBeLessThan(14)
  })
  it('going deep pays several times more, and leaves almost no air', () => {
    const runs = play({ kinds: ['blue'], margin: 6, rescue: true })
    const home = runs.filter((x) => x.s.over === 'home')
    expect(mean(home.map((x) => x.r.valueM))).toBeGreaterThan(22)
    expect(mean(home.map((x) => x.s.o2 / x.s.o2Max))).toBeLessThan(0.25)
  })
  it('taking everything and saving the companion fails more often than not', () => {
    const runs = play({ kinds: ['frost', 'ice', 'blue'], margin: 8, rescue: true })
    expect(runs.filter((x) => x.r.ending === 'blackout').length / runs.length).toBeGreaterThan(0.4)
    expect(runs.every((x) => x.r.ending !== 'blackout' || x.r.valueM === 0)).toBe(true)
  })
  it('with the same plan, leaving someone behind brings more money home: that is the dilemma', () => {
    const all = { kinds: ['frost', 'ice', 'blue'], margin: 8 }
    const greedy = play({ ...all, rescue: false })
    const loyal = play({ ...all, rescue: true })
    expect(mean(greedy.map((x) => x.r.valueM))).toBeGreaterThan(mean(loyal.map((x) => x.r.valueM)))
    expect(greedy.filter((x) => x.r.hurt !== null).length / greedy.length).toBeGreaterThan(0.9)
  })
  it('leaving the companion behind keeps the ice and costs a person', () => {
    const runs = play({ kinds: ['blue'], margin: 6, rescue: false }).filter((x) => x.r.ending === 'price')
    expect(runs.length).toBeGreaterThan(8)
    expect(runs.every((x) => x.r.hurt === 'roberto' && x.r.stars <= 1)).toBe(true)
  })
  it('greed without looking at the air loses everything', () => {
    const runs = play({ kinds: ['frost', 'ice', 'blue'], margin: -60, rescue: false })
    expect(runs.filter((x) => x.r.ending === 'blackout').length / runs.length).toBeGreaterThan(0.6)
  })
  it('the companion can be reached in time', () => {
    const runs = play({ kinds: ['blue'], margin: 6, rescue: true })
    expect(runs.filter((x) => x.s.mate.state === 'saved').length / runs.length).toBeGreaterThan(0.7)
  })
})

describe('The Shadow: crew', () => {
  it('every person helps with something different', () => {
    const keys = CREW_IDS.map((id) => Object.entries(crewSkills([id])).filter(([, v]) => v !== 1).map(([k]) => k).join())
    expect(new Set(keys).size).toBe(4)
  })
  it('a hard landing costs air; empty hands earn nothing', () => {
    const w = makeMoonWorld(5)
    const l = pilot(w, 200)
    const soft = startWalk({ ...l, down: 'soft' }, crewSkills(pair))
    const hard = startWalk({ ...l, down: 'hard' }, crewSkills(pair))
    expect(hard.o2).toBeCloseTo(soft.o2 * 0.8, 6)
    soft.over = 'home'
    expect(settleMoon({ ...l, down: 'soft' }, soft, pair)).toMatchObject({ ending: 'empty', stars: 0 })
    expect(bagValue([])).toBe(0)
  })
})
