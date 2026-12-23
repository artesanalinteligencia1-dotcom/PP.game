import type { MissionState } from '../../engine/simulate'
import { getOrbit } from '../../engine/catalog'
import mars from '../../assets/story/mars.webp'

// Painted on this PC with art/flight/paint.py. What the spacecraft sees, and what it flies over.
const ART = import.meta.glob('../../assets/flight/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
export const art = (name: string) => ART[`../../assets/flight/${name}.webp`]

/** Where the subject is in the painting, 0..1 from the top left. */
export interface View {
  x: number
  y: number
}
export const VIEWS: Record<string, View> = {
  amazon: { x: 0.36, y: 0.38 },
  fire: { x: 0.28, y: 0.66 },
  andes: { x: 0.68, y: 0.47 },
  lake: { x: 0.51, y: 0.52 },
  coast: { x: 0.62, y: 0.36 },
  hurricane: { x: 0.49, y: 0.46 },
  craters: { x: 0.52, y: 0.3 },
  impact: { x: 0.42, y: 0.51 },
  nebula: { x: 0.55, y: 0.46 },
  supernova: { x: 0.69, y: 0.39 },
  valles: { x: 0.46, y: 0.52 },
  dust: { x: 0.57, y: 0.25 },
}
/** The first picture of every mission, and the one that happens once. */
export const PLACES: Record<string, { first: string; chance: string }> = {
  earth_watch: { first: 'amazon', chance: 'fire' },
  andean_eye: { first: 'andes', chance: 'lake' },
  storm_tracker: { first: 'coast', chance: 'hurricane' },
  lunar_pathfinder: { first: 'craters', chance: 'impact' },
  lagrange_observatory: { first: 'nebula', chance: 'supernova' },
  mars_orbiter: { first: 'valles', chance: 'dust' },
}
/** how much of the painting fits in the frame */
export const FRAME = 0.4

/** A picture the player took: a piece of the painting. */
export interface Shot {
  view: string
  x: number
  y: number
  /** 0 = sharp */
  blur: number
  skill: number
}

/** Behind the spacecraft now: another place after every night. `ground` = it has landed, the painting shows it. */
export function sky(s: MissionState, turn = 0): { name: string; src: string; ground: boolean } {
  const orbit = getOrbit(s.design.orbitId)
  const over = (...names: string[]) => ({ name: names[turn % names.length], src: art(names[turn % names.length]), ground: false })
  if (s.phase === 'transfer' && s.transferWeeks > 2) return over('limb_deep')
  if (orbit.surface) return { name: 'mars', src: mars, ground: true }
  if (s.scenarioId === 'station_resupply') return { ...over('next_cargo'), ground: true }
  if (orbit.body === 'mars') return over('limb_mars', 'view_valles')
  // the halo orbit is so far that the Moon is a dot
  if (orbit.body === 'moon') return orbit.altitudeKm[0] > 20000 ? over('limb_deep') : over('limb_moon', 'view_craters')
  return over('limb_earth', 'view_amazon', 'view_andes', 'view_coast')
}
