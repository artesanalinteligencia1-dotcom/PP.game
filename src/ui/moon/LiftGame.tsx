import { useState } from 'react'
import { audio, useMusic } from '../../audio/audio'
import { settleLift, type Lift, type LiftResult } from '../../engine/liftoff'
import type { CrewId } from '../../engine/moon'
import { useT, type StringKey } from '../../i18n'
import { LiftInside } from './LiftInside'
import { LiftOutside } from './LiftOutside'
import MoonGame from './MoonGame'
import { Leave, useCareer, useSeed } from './career'
import { EndPage } from './quipu'
import { CrewPick } from './shared'
import { art } from '../watch/places'
import win from '../../assets/story/win.webp'
import './moon.css'
import '../watch/watch.css'
import './lift.css'

interface End {
  r: LiftResult
  bolt: boolean
}

/**
 * "Flight 4": the crewed trip. The launch is seen from the pad, like every other launch; if the rocket gets past the start,
 * the picture goes inside with the two of them (rules in `src/engine/liftoff.ts`). From orbit, the same two can go on to
 * the Moon.
 */
export default function CrewedMission({ onExit }: { onExit: () => void }) {
  const t = useT()
  const trip = useCareer()
  const [crew, setCrew] = useState<[CrewId, CrewId] | null>(null)
  const [run, setRun] = useState(0)
  const [flight, setFlight] = useState<Lift | null>(null)
  const [end, setEnd] = useState<End | null>(null)
  const [moon, setMoon] = useState(false)
  // until the first time in orbit the wind is softer and the pad never fails
  const [veteran, setVeteran] = useState((trip?.best ?? 0) > 0)
  const seed = useSeed(run)
  if (moon && crew && end) return <MoonGame onExit={onExit} arrive={{ crew, spare: end.r.spare }} />
  const again = (change: boolean) => {
    if (end?.r.ending === 'orbit') setVeteran(true)
    setEnd(null)
    setFlight(null)
    setRun(run + 1)
    if (change) setCrew(null)
  }
  const finish = (s: Lift) => {
    const r = settleLift(s)
    trip?.report(r)
    setEnd({ r, bolt: s.bolt })
  }
  return (
    <div className="moon">
      {!crew ? (
        <CrewPick title={t('lift.title')} brief={t('lift.brief')} skill="lift.skill" go={t('lift.go')} safe onGo={setCrew} />
      ) : end ? (
        <Ending end={end} onMoon={() => setMoon(true)} again={again} onBack={onExit} />
      ) : flight ? (
        <LiftInside key={run} seed={seed} crew={crew} veteran={veteran} from={flight} onEnd={finish} />
      ) : (
        <LiftOutside key={run} seed={seed} crew={crew} veteran={veteran} onInside={setFlight} onLost={finish} />
      )}
      <Leave flying={!!crew && !end} onExit={onExit} />
    </div>
  )
}

function Ending({ end: { r, bolt }, onMoon, again, onBack }: { end: End; onMoon: () => void; again: (change: boolean) => void; onBack: () => void }) {
  const t = useT()
  const good = r.ending === 'orbit'
  // in the career the fuel you saved does not go on to the Moon: the ship comes back
  const career = !!useCareer() && good
  useMusic(good ? 'results' : 'failure')
  const real: StringKey = good ? 'lift.end.heard' : r.ending === 'pad' ? 'lift.end.real.pad' : r.ending === 'short' && bolt ? 'lift.end.real.bolt' : 'lift.end.real.escape'
  return (
    <EndPage onBack={onBack} ending={r.ending} art={good ? win : art('lift_fall')} fallen={null} stars={r.stars} title={t(`lift.end.${r.ending}`)} text={t(career ? 'lift.end.orbit.career' : `lift.end.${r.ending}.text`, { v: r.valueM })} real={real}>
      {good && (
        <button type="button" className="moon-go" onClick={onMoon}>
          {t('lift.end.moon')}
        </button>
      )}
      <button type="button" className={good ? 'moon-alt' : 'moon-go'} onClick={() => again(false)}>
        {t('moon.end.again')}
      </button>
      <button type="button" className="moon-alt" onClick={() => again(true)}>
        {t('moon.end.crew')}
      </button>
    </EndPage>
  )
}

/** The engines, made of low noise: it follows the throttle and stops dead when they do. */
export function rumble() {
  let ctx: AudioContext | null = null
  let gain: GainNode | null = null
  return {
    set(level: number) {
      try {
        if (!ctx) {
          if (level <= 0 || audio.muted) return
          ctx = new AudioContext()
          const b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
          const d = b.getChannelData(0)
          let x = 0
          for (let i = 0; i < d.length; i++) {
            x = (x + (Math.random() * 2 - 1) * 0.02) / 1.02
            d[i] = x * 3.2
          }
          const src = ctx.createBufferSource()
          src.buffer = b
          src.loop = true
          const low = ctx.createBiquadFilter()
          low.type = 'lowpass'
          low.frequency.value = 130
          gain = ctx.createGain()
          gain.gain.value = 0
          src.connect(low).connect(gain).connect(ctx.destination)
          src.start()
        }
        gain!.gain.setTargetAtTime(audio.muted ? 0 : level * audio.volumes.fx, ctx.currentTime, 0.09)
      } catch {
        // no audio device
      }
    },
    stop: () => void ctx?.close().catch(() => {}),
  }
}
