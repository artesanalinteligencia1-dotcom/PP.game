// The road, drawn over the four places it goes through: Arequipa, orbit, the Moon, Mars. The same picture introduces the
// journey (`intro`) and is the career itself, where every stop is a mission. The road is a pen line: the red thread is
// only ever the one between two people.
import type { ReactNode } from 'react'
import { CONTRACTS, contractStatus, type CampaignState } from '../../engine/campaign'
import { useT, useTx } from '../../i18n'
import { audio } from '../../audio/audio'
import { ACT_FILMS, RealStoryButton } from '../video/RealStory'
import pad from '../../assets/story/pad.webp'
import orbit from '../../assets/story/orbit.webp'
import lander from '../../assets/story/lander.webp'
import mars from '../../assets/story/mars.webp'
import './journey.css'

const PLACES = [
  { art: pad, at: '51% 40%', size: '1720px auto', film: 0 },
  { art: orbit, at: '46% 50%', size: 'auto 104%', film: 1 },
  { art: lander, at: '78% 50%', size: 'auto 112%', film: 2 },
  { art: mars, at: '62% 50%', size: 'auto 104%', film: 3 },
] as const

/** Every mission on the 1440 × 810 stage, in the order of the road. */
export const STOPS: [string, number, number][] = [
  ['first_light', 140, 455],
  ['earth_watch', 325, 505],
  ['crew_launch', 405, 335],
  ['andean_eye', 480, 470],
  ['station_resupply', 545, 300],
  ['crew_thread', 612, 440],
  ['crew_station', 700, 315],
  ['storm_tracker', 712, 520],
  ['lunar_pathfinder', 850, 430],
  ['crew_moon', 940, 300],
  ['lagrange_observatory', 1005, 490],
  ['mars_orbiter', 1135, 350],
  ['mars_stranded', 1210, 505],
  ['mars_oxygen', 1300, 340],
  ['mars_terraform', 1378, 490],
]

/** A line through the points that never turns sharply. */
function curve(p: [number, number][]) {
  let d = `M${p[0][0]} ${p[0][1]}`
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[i - 1] ?? p[i], p[i], p[i + 1], p[i + 2] ?? p[i + 1]]
    d += `C${b[0] + (c[0] - a[0]) / 6} ${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6} ${c[1] - (e[1] - b[1]) / 6} ${c[0]} ${c[1]}`
  }
  return d
}
const ROAD = curve([[-20, 520], ...STOPS.map(([, x, y]) => [x, y] as [number, number])])

/** The mission the road is waiting for: the first one open, or else the first one not flown yet (what it lacks is told on the road). */
export function nextStop(c: CampaignState): string {
  const status = ([id]: (typeof STOPS)[number]) => contractStatus(c, CONTRACTS.find((k) => k.id === id)!)
  return (STOPS.find((s) => status(s) === 'available') ?? STOPS.find((s) => status(s) !== 'completed') ?? STOPS[STOPS.length - 1])[0]
}

export function Journey({ intro, c, selected, onSelect, children }: { intro?: boolean; c?: CampaignState; selected?: string; onSelect?: (id: string) => void; children: ReactNode }) {
  const t = useT()
  const tx = useTx()
  const status = (id: string) => (c ? contractStatus(c, CONTRACTS.find((k) => k.id === id)!) : 'locked')
  const reached = (act: number) => !c || CONTRACTS.some((k) => k.act === act && contractStatus(c, k) !== 'locked')
  return (
    <div className="way" data-intro={intro || undefined}>
      {PLACES.map((p, i) => (
        <div key={i} className="way-place" data-dark={!reached(i) || undefined} style={{ backgroundImage: `url(${p.art})`, backgroundPosition: p.at, backgroundSize: p.size }} />
      ))}
      <div className="way-shade" />
      {PLACES.map((p, i) => (
        <header key={i} className="way-name" data-i={i}>
          <h2>{t(`way.${i as 0 | 1 | 2 | 3}`)}</h2>
          {intro && <p>{t(`way.${i as 0 | 1 | 2 | 3}.line`)}</p>}
          {c && reached(i) && <RealStoryButton id={ACT_FILMS[p.film]} label={t('way.film')} className="way-film" />}
        </header>
      ))}
      <svg viewBox="0 0 1440 810" className="way-road" aria-hidden="true">
        <path d={ROAD} className="under" />
        <path d={ROAD} className="ink" pathLength={intro ? 1 : undefined} />
      </svg>
      {intro ? (
        STOPS.map(([id, x, y], i) => <i key={id} className="way-dot" style={{ left: x, top: y, animationDelay: `${0.5 + i * 0.16}s` }} />)
      ) : (
        <ol className="way-stops">
          {STOPS.map(([id, x, y]) => {
            const k = CONTRACTS.find((q) => q.id === id)!
            const s = status(id)
            const name = tx(`contract.${id}.title`, k.title)
            return (
              <li key={id} style={{ left: x, top: y }}>
                <button
                  type="button"
                  className="way-stop"
                  data-s={s}
                  data-crew={k.kind === 'crewed' || undefined}
                  aria-current={selected === id || undefined}
                  aria-label={`${name}: ${t(`way.${s}`)}`}
                  onClick={() => {
                    audio.play('typewriter')
                    onSelect?.(id)
                  }}
                >
                  <i aria-hidden="true" />
                  <span>{name}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
      {children}
    </div>
  )
}
