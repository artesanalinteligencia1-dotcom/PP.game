// The start of a career: who you play, and the road with every mission on it.
import { describe, expect, it } from 'vitest'
import { CONTRACTS, contractStatus, newCampaign, profileName } from '../src/engine/campaign'
import { CREW_IDS } from '../src/engine/moon'
import { validateCampaign } from '../src/store/save'
import { STOPS, nextStop } from '../src/ui/hub/Journey'

describe('who you are', () => {
  it('is one of the four, and survives saving and loading', () => {
    for (const who of CREW_IDS) {
      const c = newCampaign({ name: who, title: 'Dr.', level: 'cadet', who })
      expect(validateCampaign(JSON.parse(JSON.stringify(c))).profile.who).toBe(who)
    }
  })
  it('an old save with a name written by hand still opens, and a stranger is dropped', () => {
    const c = newCampaign({ name: 'Ana', title: 'Eng.', level: 'cadet' })
    expect(profileName(validateCampaign(c).profile)).toBe('Ana')
    expect(validateCampaign({ ...c, profile: { ...c.profile, who: 'nobody' } }).profile.who).toBeUndefined()
  })
})

describe('the road', () => {
  it('has one stop for every mission, inside the stage and from left to right by place', () => {
    expect(STOPS.map(([id]) => id).sort()).toEqual(CONTRACTS.map((k) => k.id).sort())
    for (const [id, x, y] of STOPS) {
      expect(x, id).toBeGreaterThan(20)
      expect(x, id).toBeLessThan(1420)
      expect(y, id).toBeGreaterThan(200)
      expect(y, id).toBeLessThan(600)
    }
  })
  it('waits for a mission that can be flown', () => {
    const c = newCampaign({ name: 'Chicho', title: 'Dr.', level: 'cadet', who: 'chicho' })
    expect(nextStop(c)).toBe('first_light')
    const won = { best: 800, rank: 'Success' as const, seed: 1, runs: 1 }
    const later = { ...c, prestige: 100, completed: { first_light: won } }
    const next = CONTRACTS.find((k) => k.id === nextStop(later))!
    expect(next.id).not.toBe('first_light')
    expect(contractStatus(later, next)).toBe('available')
  })
  it('never goes back to the start: without the prestige, it waits at the first one not flown', () => {
    const won = { best: 800, rank: 'Success' as const, seed: 1, runs: 1 }
    const c = newCampaign({ name: 'chicho', title: 'Dr.', level: 'cadet', who: 'chicho' })
    const upTo = (last: string) => Object.fromEntries(STOPS.slice(0, STOPS.findIndex(([id]) => id === last) + 1).map(([id]) => [id, won]))
    expect(nextStop({ ...c, prestige: 0, completed: upTo('mars_orbiter') })).toBe('mars_stranded')
    expect(nextStop({ ...c, prestige: 9999, completed: upTo('mars_oxygen') })).toBe('mars_terraform')
  })
})
