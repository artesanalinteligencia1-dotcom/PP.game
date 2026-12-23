import { describe, expect, it } from 'vitest'
import { CONTRACTS } from '../src/engine/campaign'
import en from '../src/i18n/strings/en.json'
import { NEXT_ART } from '../src/ui/watch/NextScreen'
import { PLACES, VIEWS, art } from '../src/ui/watch/places'
import { RECIPES } from '../src/ui/watch/recipes'

describe('the pages of the notebook', () => {
  it('every contract has its picture and its sentence', () => {
    for (const k of CONTRACTS) {
      expect(NEXT_ART[k.id]?.[1], k.id).toBeTruthy()
      expect((en as Record<string, string>)[`next.${k.id}`], k.id).toBeTruthy()
    }
  })
  it('every subject to photograph is painted, has a title and can be framed', () => {
    for (const p of Object.values(PLACES))
      for (const v of [p.first, p.chance]) {
        expect(art(`view_${v}`), v).toBeTruthy()
        expect((en as Record<string, string>)[`watch.view.${v}`], v).toBeTruthy()
        // the frame has to reach it without leaving the painting, give or take a tenth
        expect(Math.min(VIEWS[v].x, 1 - VIEWS[v].x), v).toBeGreaterThan(0.1)
        expect(Math.min(VIEWS[v].y, 1 - VIEWS[v].y), v).toBeGreaterThan(0.1)
      }
  })
  it('a painting moves in six places at most: that is what the shader reads', () => {
    for (const [name, r] of Object.entries(RECIPES)) expect(r.moves.length, name).toBeLessThanOrEqual(6)
  })
})
