import { describe, expect, it } from 'vitest'
import { CONTRACTS, abandonCrewed, applyCrewedResult, canDepart, contractStatus, departCrewed, flyers, newCampaign, pendingContracts, type CampaignState } from '../src/engine'
import type { CrewId } from '../src/engine/moon'
import { parseSaveFile, toSaveFile } from '../src/store/save'

const def = (id: string) => CONTRACTS.find((k) => k.id === id)!
const won = { best: 800, rank: 'Success' as const, seed: 1, runs: 1 }
const pair: [CrewId, CrewId] = ['roberto', 'chicho']
const base = newCampaign({ name: 'Goicochea', title: 'Dr.', level: 'cadet' })
/** every satellite contract done, and the first crewed flight too */
const ready: CampaignState = { ...base, fundsM: 100, prestige: 200, completed: Object.fromEntries(['first_light', 'earth_watch', 'station_resupply', 'lunar_pathfinder', 'crew_launch'].map((id) => [id, won])) }
const fly = (s: CampaignState, id: string, o: Parameters<typeof applyCrewedResult>[1], crew = pair) => applyCrewedResult(departCrewed(s, id, crew), o)

describe('crewed missions in the career', () => {
  it('each one grows out of a contract of yours, and Flight 4 opens the rest', () => {
    const c = { ...base, completed: { first_light: won, earth_watch: won } }
    expect(contractStatus(base, def('crew_launch'))).toBe('locked')
    expect(contractStatus(c, def('crew_launch'))).toBe('available')
    expect(pendingContracts(c, def('crew_station')).map((k) => k.id)).toEqual(['crew_launch', 'station_resupply'])
    for (const id of ['crew_thread', 'crew_station', 'crew_moon']) {
      expect(contractStatus(c, def(id))).toBe('locked')
      expect(contractStatus(ready, def(id))).toBe('available')
    }
  })

  it('the ship is paid when you leave; without the money there is no flight', () => {
    expect(departCrewed(ready, 'crew_launch', pair).fundsM).toBe(85)
    const poor = { ...ready, fundsM: 14 }
    expect(canDepart(poor, def('crew_launch')).why).toMatchObject({ key: 'campaign.why.ship', params: { missing: 1 } })
    expect(departCrewed(poor, 'crew_launch', pair)).toBe(poor)
    // nobody leaves twice at once, and nobody goes alone
    const up = departCrewed(ready, 'crew_launch', pair)
    expect(departCrewed(up, 'crew_thread', pair)).toBe(up)
    expect(departCrewed(ready, 'crew_launch', ['chicho', 'chicho'])).toBe(ready)
  })

  it('bringing everyone home is what builds the name; the money is for what you carry', () => {
    const people = fly(ready, 'crew_station', { stars: 2, valueM: 10, hurt: null, rescued: ['nina', 'tito'] })
    const greedy = fly(ready, 'crew_station', { stars: 1, valueM: 40, hurt: null, rescued: [] })
    expect(greedy.reward.fundsM).toBeGreaterThan(people.reward.fundsM + 20)
    expect(people.reward.prestige).toBeGreaterThan(greedy.reward.prestige + 30)
    expect(people.state.crew.rescued).toEqual(['nina', 'tito'])
    expect(people.state.crew.flights).toEqual({ roberto: 1, chicho: 1 })
    expect(people.state.trust.foundation).toBeGreaterThan(greedy.state.trust.foundation)
    expect(contractStatus(people.state, def('crew_station'))).toBe('completed')
    expect(contractStatus(greedy.state, def('crew_station'))).toBe('available')
  })

  it('whoever is lost never flies again, whatever comes later', () => {
    const { state, reward } = fly(ready, 'crew_thread', { stars: 1, valueM: 25, hurt: 'chicho' })
    expect(flyers(state)).toEqual(['goicochea', 'roberto', 'franchesca'])
    expect(state.crew.out).toEqual({ chicho: 'crew_thread' })
    expect(state.crew.flights).toEqual({ roberto: 1 })
    expect(reward.prestige).toBeLessThan(0)
    expect(state.trust.agency).toBeLessThan(ready.trust.agency)
    expect(departCrewed(state, 'crew_thread', pair)).toBe(state)
    const later = fly(state, 'crew_thread', { stars: 3, valueM: 25, hurt: null }, ['roberto', 'franchesca'])
    expect(later.state.crew.out.chicho).toBe('crew_thread')
  })

  it('with fewer than two left the crewed missions close, but the career goes on', () => {
    const alone: CampaignState = { ...ready, crew: { ...ready.crew, out: { chicho: 'crew_thread', roberto: 'crew_moon', franchesca: 'crew_moon' } } }
    expect(canDepart(alone, def('crew_moon')).why).toMatchObject({ key: 'campaign.why.crew' })
    expect(contractStatus({ ...alone, prestige: 400 }, def('mars_orbiter'))).toBe('available')
  })

  it('a rocket that never got past the start is paid back, and nobody is blamed', () => {
    const { state, reward } = fly(ready, 'crew_launch', { stars: 0, valueM: 0, hurt: null, refund: true })
    expect(state.fundsM).toBe(ready.fundsM)
    expect(state.trust).toEqual(ready.trust)
    expect(state.prestige).toBe(ready.prestige)
    expect(reward).toMatchObject({ refund: true, payM: 15, fundsM: 0 })
  })

  it('walking out costs the ship and the good name, and never pays better than flying', () => {
    const up = departCrewed(ready, 'crew_moon', pair)
    const { state, reward } = abandonCrewed(up)
    expect(state.crew.flying).toBeNull()
    expect(state.fundsM).toBe(85)
    expect(state.prestige).toBe(190)
    expect(state.crew.flights).toEqual({})
    expect(state.trust.agency).toBe(42)
    const failed = applyCrewedResult(up, { stars: 0, valueM: 0, hurt: null })
    expect(reward.prestige).toBeLessThan(failed.reward.prestige)
  })

  it('prestige never goes below zero, and what is shown is what was taken', () => {
    const { state, reward } = fly({ ...ready, prestige: 12 }, 'crew_thread', { stars: 0, valueM: 0, hurt: 'chicho' })
    expect(state.prestige).toBe(0)
    expect(reward.prestige).toBe(-12)
  })

  it('repeating pays half and keeps the best', () => {
    const one = fly(ready, 'crew_thread', { stars: 2, valueM: 20, hurt: null })
    const flat = { ...one.state, trust: ready.trust }
    const two = fly(flat, 'crew_thread', { stars: 2, valueM: 20, hurt: null })
    expect(two.reward.payM).toBeCloseTo(one.reward.payM / 2, 1)
    expect(two.reward.prestige).toBe(0)
    const worse = fly(flat, 'crew_thread', { stars: 1, valueM: 15, hurt: null })
    expect(worse.state.completed.crew_thread).toMatchObject({ best: 2, rank: 'Success', runs: 2 })
    expect(fly(flat, 'crew_thread', { stars: 3, valueM: 25, hurt: null }).reward.prestige).toBe(30)
  })

  it('leaving people behind is not a business: the second time it pays half and adds no name', () => {
    const greedy = { stars: 1, valueM: 40, hurt: null, rescued: [] }
    const one = fly(ready, 'crew_station', greedy)
    const two = fly({ ...one.state, trust: ready.trust }, 'crew_station', greedy)
    expect(two.reward.payM).toBeCloseTo(one.reward.payM / 2, 1)
    expect(two.reward.prestige).toBe(0)
    expect([one.reward.half, two.reward.half]).toEqual([false, true])
    // going back for them still counts
    expect(fly(one.state, 'crew_station', { stars: 2, valueM: 10, hurt: null, rescued: ['nina', 'tito'] }).reward.prestige).toBe(40)
    // and a flight that brought nothing does not spoil the next one
    const nothing = fly(ready, 'crew_moon', { stars: 0, valueM: 0, hurt: null })
    const next = fly({ ...nothing.state, trust: ready.trust }, 'crew_moon', { stars: 2, valueM: 50, hurt: null })
    expect(next.reward.payM).toBeCloseTo(50, 0)
    expect(next.reward.prestige).toBe(50)
  })

  it('the roster survives the save file; a career from before it starts with everyone', () => {
    const { state } = fly(ready, 'crew_station', { stars: 2, valueM: 10, hurt: 'chicho', rescued: ['nina'] })
    expect(parseSaveFile(JSON.stringify(toSaveFile(state)))).toEqual(state)
    const mid = departCrewed(ready, 'crew_moon', pair)
    expect(parseSaveFile(JSON.stringify(mid)).crew.flying).toEqual({ contractId: 'crew_moon', crew: pair })
    const { crew: _, ...old } = ready
    expect(flyers(parseSaveFile(JSON.stringify(old)))).toHaveLength(4)
    const junk = parseSaveFile(JSON.stringify({ ...ready, crew: { out: { chicho: 3, nobody: 'x' }, flights: 'many', rescued: ['ghost'], flying: { contractId: 'earth_watch', crew: pair } } }))
    expect(junk.crew).toEqual({ flights: {}, out: {}, rescued: [], flying: null })
  })
})
