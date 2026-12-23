import { describe, expect, it } from 'vitest'
import { getScenario } from '../src/engine/catalog'
import { advanceWeek, createMission, decide, EVENT_RATES, type MissionState, type PendingDecision } from '../src/engine/simulate'
import * as W from '../src/engine/watch'

const at = (seed: number, week = 10) => ({ seed, week })
const flying = (id = 'earth_watch', seed = 7): MissionState => {
  for (let k = seed; ; k++) {
    const s = createMission(getScenario(id).baseDesign, getScenario(id), k)
    if (s.phase !== 'ended') return s
  }
}
const ask = (s: MissionState, eventId: string, meta?: PendingDecision['meta']) => {
  const o = { id: 'a', label: { key: 'x' }, hint: { key: 'x' }, quality: 'ok' as const }
  s.pending = { eventId, week: s.week, role: 'engineer', title: { key: 'x' }, text: { key: 'x' }, options: [o], meta }
  return s
}

describe('moments played by hand', () => {
  it('every wave of junk can be let through by turning, and never by standing still', () => {
    for (let seed = 1; seed < 400; seed++) {
      const waves = W.turnPlan(at(seed))
      expect(waves).toHaveLength(W.WAVES)
      waves.forEach((w, i) => {
        expect(w.pieces.length).toBeGreaterThanOrEqual(2)
        expect(W.isHit(w, w.clear)).toBe(false)
        // turning a little too much or too little is forgiven
        expect(W.isHit(w, w.clear + 0.05)).toBe(false)
        if (i) expect(w.at - waves[i - 1].at).toBeGreaterThan(1.3)
        expect(W.isHit(w, i ? waves[i - 1].clear : 0)).toBe(true)
      })
    }
  })

  it('keeping the path is possible with human reflexes, and impossible without hands', () => {
    const fly = (seed: number, delay: number, gain: number) => {
      const kicks = W.steadyPlan(at(seed))
      const q = { a: 0.5, w: 0 }
      const seen: [number, number][] = []
      const dt = 1 / 60
      let good = 0
      let next = 0
      for (let t = 0; t < W.STEADY_S; t += dt) {
        seen.push([q.a, q.w])
        const [a, w] = seen[Math.max(0, seen.length - 1 - Math.round(delay / dt))]
        W.steadyStep(q, Math.max(-1, Math.min(1, gain * (a + w * 0.35))), dt)
        if (kicks[next] && t >= kicks[next].at) q.w += kicks[next++].spin
        if (Math.abs(q.a) < W.STEADY_OK) good += dt
      }
      return W.steadySkill(good)
    }
    for (let seed = 1; seed < 80; seed++) {
      expect(fly(seed, 0.2, 2.5)).toBeGreaterThan(60)
      expect(fly(seed, 0.2, 0)).toBeLessThan(25)
    }
  })

  it('the wave arrives at a hidden time, always after a true warning', () => {
    const ends = new Set<number>()
    for (let seed = 1; seed < 300; seed++) {
      const p = W.holdPlan(at(seed))
      ends.add(Math.round(p.end))
      expect(p.end).toBeGreaterThan(4.9)
      expect(p.end).toBeLessThan(11.1)
      expect(p.end - p.warn).toBeGreaterThan(0.8)
      for (const f of p.fakes) expect(f).toBeLessThan(p.warn)
      expect(W.holdSkill(p.end - 0.01, p)).toBe(100)
      expect(W.holdSkill(p.end, p)).toBe(0)
      expect(W.holdPlan(at(seed), true).end).toBeGreaterThan(p.end)
    }
    expect(ends.size).toBeGreaterThan(5)
  })

  it('the voice and the knocking are never in the same place, and both are away from the middle', () => {
    for (let seed = 1; seed < 300; seed++) {
      const p = W.signalPlan(at(seed))
      expect(Math.abs(p.voice - p.other)).toBeGreaterThan(0.6)
      expect(Math.min(Math.abs(p.voice), Math.abs(p.other))).toBeGreaterThan(0.25)
      expect(W.clarity(p.voice, p.voice)).toBe(1)
      expect(W.clarity(0, p.voice)).toBeLessThan(0.01)
    }
    expect(W.signalSkill(null)).toBe(0)
    expect(W.signalSkill(2)).toBeGreaterThan(W.signalSkill(20))
  })

  it('a photo is judged by where the subject is and how still the camera was', () => {
    expect(W.photoSkill(0, 0, 0)).toBe(100)
    expect(W.photoSkill(0.5, 0, 0)).toBeLessThan(W.photoSkill(0.2, 0, 0))
    expect(W.photoSkill(0, 0, 0.8)).toBeLessThan(W.photoSkill(0, 0, 0.1))
    expect(W.photoSkill(2, 0, 0)).toBe(0)
  })

  it('the same mission brings the same moments, and another week brings others', () => {
    expect(W.turnPlan(at(5))).toEqual(W.turnPlan(at(5)))
    expect(W.steadyPlan(at(5))).toEqual(W.steadyPlan(at(5)))
    expect(W.turnPlan(at(5))).not.toEqual(W.turnPlan(at(5, 11)))
  })
})

describe('what a moment costs or earns', () => {
  it('reads the skill inside the decision, and nothing else', () => {
    expect(W.skillOf(W.playId(83.4))).toBe(83)
    expect(W.skillOf(W.playId(400))).toBe(100)
    for (const id of ['maneuver', 'play', 'play~', 'play~abc', 'play~1000']) expect(W.skillOf(id)).toBeNull()
  })

  it('junk that touches the wings takes power away; edge-on it takes nothing', () => {
    const clean = ask(flying(), 'debris_conjunction')
    decide(clean, W.playId(W.turnSkill(0)))
    expect(clean.panelFactor).toBe(1)
    const hit = ask(flying(), 'debris_conjunction')
    decide(hit, W.playId(W.turnSkill(2)))
    expect(hit.panelFactor).toBeCloseTo(0.82)
    expect(hit.decisions[0]).toMatchObject({ optionId: 'play~60', quality: 'good', byBot: false })
  })

  it('all five hits leave too little power to live', () => {
    const s = ask(flying(), 'debris_conjunction')
    decide(s, W.playId(0))
    expect(s.panelFactor).toBeLessThan(0.6)
    s.report.power.avgGenBolW = s.report.power.requiredAvgW ?? s.report.power.avgLoadW * 1.1
    advanceWeek(s)
    expect(s.endReason).toBe('power')
  })

  it('holding on earns science; one second too many loses the data and three weeks', () => {
    const s = ask(flying(), 'solar_flare')
    s.backlogGb = 12
    const before = s.science
    decide(s, W.playId(90))
    expect(s.science).toBeGreaterThan(before)
    expect(s.safeModeUntil).toBe(-1)
    ask(s, 'solar_flare')
    decide(s, W.playId(0))
    expect(s.backlogGb).toBe(0)
    expect(s.safeModeUntil).toBe(s.week + 3)
  })

  it('a good photo is worth more than pressing a button, an empty one is a missed chance', () => {
    const bonus = getScenario('earth_watch').opportunity.bonusScience
    const s = ask(flying(), 'science_opportunity')
    decide(s, W.playId(100))
    expect(s.bonusScience).toBeGreaterThan(bonus)
    ask(s, 'science_opportunity')
    decide(s, W.playId(0))
    expect(s.missedOpportunities).toBe(1)
  })

  it('finding the voice brings the station back for free', () => {
    const s = ask(flying(), 'station_outage', { station: 'x', weeks: 4 })
    s.stationsDown = [{ id: 'x', untilWeek: 99 }]
    const money = s.reserveM
    decide(s, W.playId(70))
    expect(s.stationsDown).toHaveLength(0)
    expect(s.reserveM).toBe(money)
  })

  it('every playable event is settled by every skill, without touching the random stream', () => {
    for (const eventId of Object.keys(W.MOMENTS))
      for (const skill of [0, 20, 60, 100]) {
        const s = ask(flying(), eventId, { station: 'x', weeks: 2, deficit: 4 })
        const rng = s.rng
        const lines = s.log.length
        decide(s, W.playId(skill))
        expect(s.pending).toBeNull()
        expect(s.rng).toBe(rng)
        expect(s.log.length).toBe(lines + 1)
      }
    // what the team settles alone is known
    expect(Object.keys(EVENT_RATES).filter((id) => !W.MOMENTS[id]).sort()).toEqual(['budget_cut', 'cleaning_gust', 'micrometeoroid'])
  })

  it('long missions do not repeat themselves', () => {
    const s = flying()
    let played = 0
    for (let i = 0; i < 40; i++) {
      ask(s, ['solar_flare', 'debris_conjunction', 'station_outage', 'science_opportunity'][i % 4])
      if (W.momentOf(s)) {
        played++
        decide(s, W.playId(80))
      } else decide(s, 'a')
    }
    expect(played).toBe(W.MAX_PLAYED)
  })
})
