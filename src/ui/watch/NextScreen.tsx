// The next page of the notebook: one picture and one sentence that make you want to go. Nothing to choose.
import { useEffect, useMemo, useRef } from 'react'
import { audio, useMusic } from '../../audio/audio'
import { CONTRACTS, contractStatus } from '../../engine/campaign'
import { canDepart } from '../../engine/crewed'
import { useT, useTx, type StringKey } from '../../i18n'
import { useGame } from '../../store/game'
import mars from '../../assets/story/mars.webp'
import pad from '../../assets/story/pad.webp'
import workshop from '../../assets/story/workshop.webp'
import { nextStop } from '../hub/Journey'
import { Ink, dread } from '../moon/quipu'
import { Living } from './Living'
import { art } from './places'
import '../moon/moon.css'
import './watch.css'
import './page.css'

/** What waits in each mission. */
const painted = (name: string): [string, string] => [name, art(name)]
export const NEXT_ART: Record<string, [name: string, src: string]> = {
  first_light: ['workshop', workshop],
  earth_watch: painted('limb_earth'),
  crew_launch: ['pad', pad],
  andean_eye: painted('view_lake'),
  station_resupply: painted('next_cargo'),
  crew_thread: painted('next_thread'),
  crew_station: painted('next_station'),
  storm_tracker: painted('view_hurricane'),
  lunar_pathfinder: painted('limb_moon'),
  crew_moon: painted('next_shadow'),
  lagrange_observatory: painted('view_supernova'),
  mars_orbiter: painted('limb_mars'),
  mars_stranded: painted('next_alone'),
  mars_oxygen: painted('next_breath'),
  mars_terraform: ['mars', mars],
}

export function NextScreen() {
  const c = useGame((s) => s.campaign)!
  const { go, startContract } = useGame.getState()
  const t = useT()
  const tx = useTx()
  const id = nextStop(c)
  const k = CONTRACTS.find((q) => q.id === id)!
  const ready = contractStatus(c, k) !== 'locked' && (k.kind !== 'crewed' || canDepart(c, k).ok)
  const fear = useMemo(() => dread(), [])
  const kick = useRef(0)
  useMusic(k.kind === 'crewed' ? 'none' : 'home')
  useEffect(() => {
    if (id !== 'crew_station') return () => fear.stop()
    // three knocks, and a while later three more
    const ids = [1800, 6200].map((ms) => window.setTimeout(() => fear.knock(3, 0.6), ms))
    // the wall answers each knock
    for (const ms of [1800, 6200]) for (let i = 0; i < 3; i++) ids.push(window.setTimeout(() => (kick.current = 1), ms + i * 600))
    return () => {
      ids.forEach((x) => window.clearTimeout(x))
      fear.stop()
    }
  }, [id, fear])
  return (
    <main className="moon next" data-crewed={k.kind === 'crewed' || undefined}>
      <Ink />
      <div className="next-art" style={{ backgroundImage: `url(${NEXT_ART[id][1]})` }}>
        <Living name={NEXT_ART[id][0]} src={NEXT_ART[id][1]} kick={kick} />
      </div>
      <div className="next-text">
        <h1>{t(`next.${id}` as StringKey)}</h1>
        <nav>
          <button
            type="button"
            className="moon-go"
            autoFocus
            onClick={() => {
              audio.unlock()
              if (ready) startContract(id)
              else go('campaign')
            }}
          >
            {ready ? tx(`contract.${id}.title`, k.title) : t('page.road')}
          </button>
          {ready && (
            <button type="button" className="moon-alt" onClick={() => go('campaign')}>
              {t('page.road')}
            </button>
          )}
        </nav>
      </div>
    </main>
  )
}
