// The flight: your spacecraft over a painted sky, months going by in seconds, and now and then something that needs your
// hands. No panels: they are behind "Data". Online rooms keep the detailed screen (FlightScreen).
import { useEffect, useRef, useState } from 'react'
import { audio, useMusic } from '../../audio/audio'
import { getObc } from '../../engine/catalog'
import type { CrewId } from '../../engine/moon'
import { CREW_IDS } from '../../engine/moon'
import type { Role } from '../../engine/types'
import { momentOf, playId, type MomentKind } from '../../engine/watch'
import { useMsg, useT, type StringKey } from '../../i18n'
import { useGame } from '../../store/game'
import { useReducedMotion } from '../../store/settings'
import { Ink, Radio } from '../moon/quipu'
import { TOUCH, useModels } from '../moon/shared'
import { useHands } from './hands'
import { Hold, Photo, Signal, Steady, Turn, type Drive } from './moments'
import { PLACES, art, sky, type Shot } from './places'
import { Living } from './Living'
import { createWatchScene, type WatchScene } from './watchScene'
import '../moon/moon.css'
import './watch.css'

const VOICE: Record<Role, CrewId> = { lead: 'goicochea', engineer: 'chicho', astrophysicist: 'roberto', astrobiologist: 'franchesca' }
/** the calm between moments lasts this long in all, whatever the years of the mission */
const CALM_S = 36
/** one turn around the world, for the light */
const ORBIT_S = 11

type Now = { kind: MomentKind; event: string; view?: string; role: Role }

export function WatchScreen() {
  const mission = useGame((s) => s.mission)!
  const tick = useGame((s) => s.tick)
  const out = useGame((s) => (s.mode === 'campaign' ? s.campaign?.crew.out : undefined))
  const { stepWeeks, choose, addShot, showResults, openPanels } = useGame.getState()
  const shots = useGame((s) => s.shots)
  const calm = useReducedMotion()
  const t = useT()
  const msg = useMsg()
  const { models, broken } = useModels()
  const box = useRef<HTMLDivElement>(null)
  const dark = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLDivElement>(null)
  const scene = useRef<WatchScene | null>(null)
  const drive = useRef<Drive | null>(null)
  const place = PLACES[mission.scenarioId]
  const [turn, setTurn] = useState(0)
  const landed = sky(mission, turn)
  const [now, setNow] = useState<Now | null>(null)
  const [go, setGo] = useState(false)
  const [fast, setFast] = useState(false)
  const over = mission.phase === 'ended'
  useMusic(over && mission.endReason !== 'completed' ? 'failure' : now ? 'decision' : 'flight')

  const speaker = (role: Role): CrewId => {
    const id = VOICE[role]
    return out?.[id] ? (CREW_IDS.find((c) => !out[c]) ?? id) : id
  }
  const nameOf = (role: Role) => t(`moon.crew.${speaker(role)}`)

  // ---- one loop for everything: weeks, light, the scene
  const state = useRef({ now, go, fast, over, weeks: 0, clock: 0.12 * ORBIT_S, wait: 1.6 })
  Object.assign(state.current, { now, go, fast, over })
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const total = Math.max(30, mission.transferWeeks + mission.plannedOpsWeeks)
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.max(0, Math.min(0.05, (time - last) / 1000))
      last = time
      const q = state.current
      const m = useGame.getState().mission
      if (!m || document.hidden) return
      const running = !q.now && !q.over && !m.pending
      const pace = running ? (q.fast ? 3 : 1) : 0.25
      q.clock += dt * pace
      if (running) {
        // after every moment, a breath before time runs again
        if (q.wait > 0) q.wait -= dt
        else {
          q.weeks += (dt * total * (q.fast ? 3 : 1)) / CALM_S
          const n = Math.floor(q.weeks)
          if (n) {
            q.weeks -= n
            stepWeeks(n)
          }
        }
      }
      const night = Math.min(1, Math.max(0, 0.5 - 1.6 * Math.cos((q.clock / ORBIT_S) * 6.283)))
      // places change in the dark
      setTurn(Math.floor(q.clock / ORBIT_S + 0.5))
      dark.current?.style.setProperty('--night', String(q.now ? night * 0.5 : night))
      back.current?.style.setProperty('--drift', String(q.clock))
      const f = q.now && drive.current ? drive.current(dt) : { view: 'far' as const, beam: running && night < 0.4 ? 0.7 : 0, dead: q.over && m.endReason !== 'completed' }
      scene.current?.draw({ ...f, dt, night: q.now ? night * 0.5 : night })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [mission, stepWeeks])

  useEffect(() => {
    if (!models || !box.current) return
    const s = createWatchScene(box.current, models, mission.seed, calm, mission.scenarioId === 'earth_watch')
    s.wings(Math.min(1, mission.panelFactor))
    scene.current = s
    return () => {
      s.dispose()
      scene.current = null
    }
  }, [models, mission, calm])

  // ---- what happens next
  const pending = mission.pending
  useEffect(() => {
    if (now || over) return
    if (pending) {
      const kind = momentOf(mission)
      if (kind) {
        setNow({ kind, event: pending.eventId, role: pending.role, view: kind === 'photo' ? place?.chance : undefined })
        audio.play('alert')
        return
      }
      const id = window.setTimeout(() => choose('', true, nameOf(pending.role)), 900)
      return () => window.clearTimeout(id)
    }
    // the first picture: nobody asks for it, everybody waits for it
    if (place && mission.phase === 'operations' && !shots.length && mission.opsWeeks < 2 && mission.report.data.generatedGbDay > 0) setNow({ kind: 'photo', event: 'first', role: 'astrobiologist', view: place.first })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, now, over, shots.length])

  const done = (skill: number, shot?: Shot) => {
    const event = state.current.now
    if (!event) return
    drive.current = null
    state.current.wait = 2.4
    setNow(null)
    setGo(false)
    if (shot) addShot(shot)
    else if (event.event === 'first') addShot({ view: event.view!, x: 0.2, y: 0.2, blur: 1, skill: 0 })
    if (event.event !== 'first') choose(playId(skill), false, nameOf(event.role))
    scene.current?.wings(Math.min(1, mission.panelFactor))
  }

  // ---- how it ends
  useEffect(() => {
    if (!over) return
    audio.play(mission.endReason === 'completed' ? 'success' : 'failure')
    const id = window.setTimeout(showResults, 5200)
    return () => window.clearTimeout(id)
  }, [over, mission, showResults])

  const begin = () => {
    if (state.current.over) showResults()
    else if (state.current.now && !state.current.go) setGo(true)
  }
  useHands(begin)

  const line = mission.log[mission.log.length - 1]
  const who = line ? speaker(line.role) : null
  // the voice already has a name and a face
  const text = line && who ? msg(line.msg).replace(`${t(`moon.crew.${who}`)}: `, '') : ''
  const said = text.charAt(0).toUpperCase() + text.slice(1)
  const total = mission.transferWeeks + mission.plannedOpsWeeks
  const months = Math.max(0, Math.round((total - mission.week) / 4.345))
  const props = { s: { seed: mission.seed, week: now?.event === 'first' ? 0 : mission.week }, go, calm, drive, scene, onDone: done }
  const key = `${now?.event}-${mission.week}`
  const title = now && (now.kind === 'photo' ? `watch.view.${now.view}` : `watch.${now.event}`)
  return (
    <main className="moon watch" data-now={now?.kind} data-over={over ? (mission.endReason === 'completed' ? 'good' : 'bad') : undefined} data-calm={calm || undefined}>
      <Ink />
      <div ref={back} className="watch-sky" key={landed.src} data-ground={landed.ground || undefined} style={{ backgroundImage: `url(${landed.src})` }}>
        <Living name={landed.name} src={landed.src} />
      </div>
      <div ref={dark} className="watch-night" />
      <div ref={box} className="watch-ship" hidden={landed.ground && !now} />
      {broken && <p className="watch-word">{t('moon.load.fail')}</p>}

      {now && (
        <Moment key={key} now={now} props={props} tough={mission.scenarioId !== '' && getObc(mission.design.obcId).radToleranceKrad >= 100 && now.event === 'solar_flare'} />
      )}
      {now && !go && (
        <div className="watch-cue">
          <h1>{t(title as StringKey)}</h1>
          <p>{t(`watch.how.${now.event === 'dust_storm' ? 'dust' : now.kind}` as StringKey)}</p>
          <button type="button" className="moon-go" onClick={begin}>
            {t('watch.start')}
          </button>
          {!TOUCH && <Keys kind={now.kind} />}
        </div>
      )}

      {!now && (
        <>
          <header className="watch-life">
            <div className="taut">
              <i style={{ '--v': Math.max(0, 1 - mission.week / total) } as React.CSSProperties} data-risk>
                <u />
              </i>
            </div>
            <p>
              <b>{t(months === 1 ? 'watch.month' : 'watch.months', { n: months })}</b>
              <b className="watch-score">
                {Math.round(mission.science)} <small>{t('watch.science')}</small>
              </b>
            </p>
          </header>
          {said && who && (
            <Radio key={mission.log.length} who={who} borrowed={who} place={t('watch.place')} voice="base">
              {said}
            </Radio>
          )}
          {!over && (
            <nav className="watch-nav">
              <button type="button" className="moon-alt" onClick={() => openPanels(true)}>
                {t('watch.data')}
              </button>
              <button type="button" className="moon-alt" aria-pressed={fast} onClick={() => setFast(!fast)}>
                {t(fast ? 'watch.slower' : 'watch.faster')}
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  )
}

function Moment({ now, props, tough }: { now: Now; props: React.ComponentProps<typeof Turn>; tough: boolean }) {
  // the place and the week do not change while it lasts
  const [s] = useState(props.s)
  const p = { ...props, s }
  switch (now.kind) {
    case 'turn':
      return <Turn {...p} />
    case 'steady':
      return <Steady {...p} />
    case 'signal':
      return <Signal {...p} />
    case 'photo':
      return <Photo {...p} view={now.view!} />
    case 'hold':
      return <Hold {...p} tough={tough} worth={now.event === 'solar_flare' ? 8 : now.event === 'lunar_eclipse' ? 6 : 5} />
  }
}

/** The keys of the moment, drawn. The mouse does the same. */
function Keys({ kind }: { kind: MomentKind }) {
  const t = useT()
  return (
    <p className="watch-keys" aria-hidden>
      {kind === 'photo' && (
        <span>
          <kbd>←</kbd>
          <kbd>↑</kbd>
          <kbd>↓</kbd>
          <kbd>→</kbd>
        </span>
      )}
      {(kind === 'turn' || kind === 'steady' || kind === 'signal') && (
        <span>
          <kbd>←</kbd>
          <kbd>→</kbd>
        </span>
      )}
      {(kind === 'photo' || kind === 'hold') && (
        <span>
          <kbd data-wide>{t('watch.space')}</kbd>
        </span>
      )}
      <small>{t('watch.mouse')}</small>
    </p>
  )
}

/** The picture itself, as it came out: the same piece of the painting. */
export function Print({ shot, className }: { shot: Shot; className?: string }) {
  return (
    <div className={`watch-print ${className ?? ''}`}>
      <div style={{ '--cx': shot.x, '--cy': shot.y, '--blur': `${Math.min(6, shot.blur * 9)}px`, backgroundImage: `url(${art(`view_${shot.view}`)})` } as React.CSSProperties} />
    </div>
  )
}
