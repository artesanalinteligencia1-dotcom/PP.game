// Flight 4 seen from the pad: the same launch zone as every other launch. You light it with your own hand and watch it go.
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { audio, useMusic } from '../../audio/audio'
import { INSIDE_AT, autopilot, liftSkills, makeWeather, padBlast, startLift, stepLift, type Lift } from '../../engine/liftoff'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import { getScenario } from '../../engine/catalog'
import { useT, type StringKey } from '../../i18n'
import { useReducedMotion } from '../../store/settings'
import { HoldGo } from '../flight/HoldGo'
import { makeTimeline } from '../launch/LaunchSequence'
import { webglAvailable } from '../launch/three/support'
import { spacecraftVisual } from '../spacecraft/visual'
import { Living } from '../watch/Living'
import { art } from '../watch/places'
import { rumble } from './LiftGame'
import { Ink, Radio } from './quipu'
import pad from '../../assets/story/pad.webp'
import '../flight/ascent.css'

const LaunchScene3D = lazy(() => import('../launch/three/LaunchScene3D'))
const COUNT = 5
/** after the fire: the capsule leaves, then the parachutes */
const CHUTES_AT = 3.6
const LOST_AT = 8.2

export function LiftOutside({ seed, crew, veteran, onInside, onLost }: { seed: number; crew: [CrewId, CrewId]; veteran: boolean; onInside: (s: Lift) => void; onLost: (s: Lift) => void }) {
  const t = useT()
  const calm = useReducedMotion()
  const can3D = useMemo(() => !calm && webglAvailable(), [calm])
  const T = useMemo(() => makeTimeline(COUNT, 2.8), [])
  const visual = useMemo(() => spacecraftVisual(getScenario('earth_watch').baseDesign), [])
  const blast = useMemo(() => padBlast(seed, veteran), [seed, veteran])
  const failAt = blast === null ? null : T.liftoff + blast
  const base = CREW_IDS.find((c) => !crew.includes(c))!
  const tRef = useRef(0)
  const [lit, setLit] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  const [state, setState] = useState<'pad' | 'up' | 'fire' | 'chutes'>('pad')
  const [say, setSay] = useState<StringKey | null>(null)
  const alt = useRef<HTMLSpanElement>(null)
  const done = useRef({ onInside, onLost })
  done.current = { onInside, onLost }
  useMusic(state === 'up' ? 'launch' : 'none')

  useEffect(() => {
    if (!lit) return
    const cues: Parameters<typeof audio.schedule>[0] = Array.from({ length: COUNT }, (_, k) => ({ at: k, voice: `count_${COUNT - k}` }))
    cues.push({ at: T.ignition, voice: 'ignition' }, { at: T.ignition, sfx: 'liftoff' }, { at: T.liftoff, voice: 'liftoff' })
    const cancel = audio.schedule(failAt === null ? cues : [...cues.filter((c) => c.at <= failAt), { at: failAt, sfx: 'explosion' }])
    const w = makeWeather(seed, veteran ? 1 : 0.55)
    const skills = liftSkills(crew)
    const s = startLift()
    const engines = rumble()
    const dev = { speed: 1 }
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__lift = { s, tRef, failAt, dev }
    let raf = 0
    let last = performance.now()
    let now: typeof state = 'pad'
    const to = (n: typeof state, line: StringKey | null = null) => {
      now = n
      setState(n)
      setSay(line)
    }
    setSay('lift.say.count')
    const loop = (time: number) => {
      const dt = Math.max(0, Math.min(0.1, (time - last) / 1000)) * dev.speed
      last = time
      const c = (tRef.current += dt)
      setCount(c < T.ignition ? Math.ceil(T.ignition - c) : null)
      const up = c - T.liftoff
      if (now === 'pad' && up >= 0) to('up', 'lift.say.up')
      if (failAt !== null && c >= failAt) {
        engines.set(0)
        if (now === 'up') to('fire', 'lift.word.fire')
        if (now === 'fire' && c >= failAt + CHUTES_AT) to('chutes', 'lift.word.fire')
        if (c >= failAt + LOST_AT) return done.current.onLost({ ...s, over: 'pad' })
      } else {
        engines.set(c < T.ignition ? 0 : 0.6)
        while (up > 0 && s.t < up) stepLift(w, s, autopilot(s), skills, 1 / 60)
        // the scene is slower than the numbers at first: they meet when the picture goes inside
        if (alt.current) alt.current.textContent = (s.alt * Math.min(1, up / INSIDE_AT) ** 2).toFixed(1)
        if (up >= INSIDE_AT) return done.current.onInside(s)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      cancel()
      engines.stop()
    }
  }, [lit, T, failAt, seed, veteran, crew])

  return (
    <div className="lift4" data-state={state}>
      <Ink />
      <div className="lift-pad" style={{ backgroundImage: `url(${pad})` }}>
        {!can3D && <Living name="pad" src={pad} />}
        {can3D && state !== 'chutes' && (
          <Suspense fallback={null}>
            <LaunchScene3D launcherId="medium" light="dawn" T={T} tRef={tRef} failAt={failAt} visual={visual} crewed />
          </Suspense>
        )}
      </div>
      {state === 'chutes' && (
        <div className="lift-full" style={{ backgroundImage: `url(${art('lift_fall')})` }}>
          <Living name="lift_fall" src={art('lift_fall')} />
        </div>
      )}
      <div className="lift-dusk" />
      {!lit && (
        <div className="lift-ready">
          <h1>{t('lift.title')}</h1>
          <HoldGo label={t('launch.hold')} onGo={() => setLit(true)} />
        </div>
      )}
      {count !== null && (
        <strong key={count} className="lift-count">
          {count}
        </strong>
      )}
      {state === 'up' && (
        <p className="lift-alt">
          <span ref={alt}>0.0</span> <small>km</small>
        </p>
      )}
      {say && (
        <Radio key={say} who={say === 'lift.word.fire' ? crew[1] : base} borrowed={crew[1]} voice={say === 'lift.word.fire' ? 'mate' : 'base'} place={t(say === 'lift.word.fire' ? 'lift.radio.mate' : 'lift.radio.base')}>
          {t(say)}
        </Radio>
      )}
    </div>
  )
}
