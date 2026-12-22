import { useEffect, useMemo, useRef, useState } from 'react'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { audio, useMusic, type MusicStage } from '../../audio/audio'
import { CARGO_VALUE, MAX_HEAT, ORBIT_KMS, PATH_R, RISK_HEAT, liftActions, liftSkills, makeWeather, settleLift, startLift, stepLift, type Cargo, type Lift, type LiftAction, type LiftResult } from '../../engine/liftoff'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import { useT, type StringKey } from '../../i18n'
import { useReducedMotion } from '../../store/settings'
import { createLiftScene } from './liftScene'
import MoonGame from './MoonGame'
import { Leave, useCareer, useSeed } from './career'
import { Act, EndPage, Quipu, Radio, Taut, dread } from './quipu'
import { CrewPick, Marker, Touch, clamp, heart, useModels } from './shared'
import win from '../../assets/story/win.webp'
import rain from '../../assets/story/rain.webp'
import './moon.css'

/**
 * "Flight 4": the crewed trip. Launch from Arequipa in first person (rules in `src/engine/liftoff.ts`), and if you reach
 * orbit, the same two people go on to the Moon.
 */
export default function CrewedMission({ onExit }: { onExit: () => void }) {
  const t = useT()
  const { models, broken } = useModels()
  const [cargo, setCargo] = useState<Cargo | null>(null)
  const [crew, setCrew] = useState<[CrewId, CrewId] | null>(null)
  const [run, setRun] = useState(0)
  const [end, setEnd] = useState<{ r: LiftResult; speed: number; bolt: boolean } | null>(null)
  const [moon, setMoon] = useState(false)
  const seed = useSeed(run)
  const trip = useCareer()
  if (moon && crew && end) return <MoonGame onExit={onExit} arrive={{ crew, spare: end.r.spare }} />
  const again = (change: boolean) => {
    setEnd(null)
    setRun(run + 1)
    if (change) setCrew(null)
  }
  const finish = (e: NonNullable<typeof end>) => {
    trip?.report(e.r)
    setEnd(e)
  }
  return (
    <div className="moon">
      {!crew ? (
        <CrewPick
          title={t('lift.title')}
          brief={t('lift.brief')}
          skill="lift.skill"
          go={t('lift.go')}
          ready={cargo !== null}
          onGo={setCrew}
          extra={
            <div className="lift-cargo" role="group" aria-label={t('lift.cargo')}>
              <strong>{t('lift.cargo')}</strong>
              {(['light', 'full'] as const).map((c) => (
                <button key={c} type="button" aria-pressed={cargo === c} onClick={() => setCargo(c)}>
                  <b>{t(`lift.cargo.${c}`)}</b>
                  <span>{t(`lift.cargo.${c}.text`)}</span>
                </button>
              ))}
            </div>
          }
        />
      ) : end ? (
        <Ending
          end={end}
          name={end.r.hurt ? t(`moon.crew.${end.r.hurt}`) : ''}
          onMoon={() => setMoon(true)}
          again={again}
          onBack={onExit}
        />
      ) : models ? (
        <Play key={run} models={models} seed={seed} crew={crew} cargo={cargo!} onEnd={finish} />
      ) : (
        <p className="moon-wait">{t(broken ? 'moon.load.fail' : 'moon.load')}</p>
      )}
      <Leave flying={!!crew && !end} onExit={onExit} />
    </div>
  )
}

function Ending({ end, name, onMoon, again, onBack }: { end: { r: LiftResult; speed: number; bolt: boolean }; name: string; onMoon: () => void; again: (change: boolean) => void; onBack: () => void }) {
  const t = useT()
  const { r } = end
  const good = r.ending === 'orbit'
  // in the career the fuel you saved does not go on to the Moon: the ship comes back
  const career = !!useCareer() && good
  useMusic(good ? 'results' : 'failure')
  const real: StringKey = good ? 'lift.end.real.orbit' : r.ending === 'short' && end.bolt ? 'lift.end.real.bolt' : 'lift.end.real.escape'
  return (
    <EndPage onBack={onBack} ending={r.ending} art={good ? win : rain} fallen={r.hurt} stars={r.stars} title={t(`lift.end.${r.ending}`)} text={t(career ? 'lift.end.orbit.career' : `lift.end.${r.ending}.text`, { v: r.valueM, name, s: end.speed.toFixed(1) })} real={real} heard="lift.end.heard">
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
function rumble() {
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
    stop: () => void ctx?.close(),
  }
}

type Voice = 'base' | 'mate' | 'fifth'
interface Say {
  voice: Voice
  key: StringKey
  until: number
}
interface Hud {
  s: Lift
  look: { yaw: number; pitch: number }
  call: LiftAction | null
  help: boolean
}

function Play({ models, seed, crew, cargo, onEnd }: { models: GLTF; seed: number; crew: [CrewId, CrewId]; cargo: Cargo; onEnd: (e: { r: LiftResult; speed: number; bolt: boolean }) => void }) {
  const t = useT()
  const calm = useReducedMotion()
  const host = useRef<HTMLDivElement>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  const [say, setSay] = useState<Say | null>(null)
  const [music, setMusic] = useState<MusicStage>('none')
  useMusic(music)
  const weather = useMemo(() => makeWeather(seed), [seed])
  const skills = useMemo(() => liftSkills(crew), [crew])
  const base = useMemo(() => CREW_IDS.find((c) => !crew.includes(c))!, [crew])
  const engineNo = weather.hotEngine + 1
  const input = useRef({ keys: new Set<string>(), jx: 0, jy: 0, ease: false, act: false, eject: false })
  const look = useRef({ yaw: 0, pitch: -0.06 })
  const where = useRef<ReturnType<typeof createLiftScene>['where'] | null>(null)
  const done = useRef(onEnd)
  done.current = onEnd

  useEffect(() => {
    const el = host.current!
    const scene = createLiftScene(el, models, crew, weather, seed, calm)
    where.current = scene.where
    const s = startLift()
    const pulse = heart()
    const engines = rumble()
    const fear5 = dread()
    let knocked = 0
    let raf = 0
    let prev = performance.now()
    let hudAt = 0
    let clock = 0
    let ending = 0
    let beat = 0
    let counted = 99
    let bolt = false
    const said = new Set<string>()
    let queue: Say[] = []
    let current: Say | null = null
    const speak = (voice: Voice, key: StringKey, seconds = 4, now = false) => {
      if (said.has(key)) return
      said.add(key)
      const line = { voice, key, until: seconds }
      if (now) queue = [line]
      else queue.push(line)
      if (now) current = null
    }
    const K = input.current
    const key = (...n: string[]) => n.some((k) => K.keys.has(k))
    /** automated checks play faster; always 1 for people */
    const dev = { speed: 1 }

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      clock += dt * dev.speed
      const x = clamp((key('KeyD') ? 1 : 0) - (key('KeyA') ? 1 : 0) + K.jx, -1, 1)
      const y = clamp((key('KeyW') ? 1 : 0) - (key('KeyS') ? 1 : 0) - K.jy, -1, 1)
      look.current.yaw = clamp(look.current.yaw + ((key('ArrowLeft') ? 1 : 0) - (key('ArrowRight') ? 1 : 0)) * dt * 1.7, -1.5, 1.6)
      look.current.pitch = clamp(look.current.pitch + ((key('ArrowUp') ? 1 : 0) - (key('ArrowDown') ? 1 : 0)) * dt * 1.4, -0.95, 0.8)
      const was = { dark: s.dark, stage: s.stage, hot: s.hot, t: s.t, over: s.over, engines: s.engines }
      const open = liftActions(s)
      const at = scene.aim(look.current, open)
      // the stick moves the dot: pushing right takes the nose right, which is where the player sees it go
      const cmd = { x: -x, y: -y, ease: key('Space') || K.ease, at, hold: key('KeyE', 'Enter') || K.act, escape: (key('KeyF') || K.eject) && s.t > 0 }
      for (let i = 0; i < dev.speed; i++) stepLift(weather, s, cmd, skills, cargo, dt)
      scene.draw(s, look.current, { x, y }, dt)

      // ---- what is heard
      if (s.t < 0) {
        const n = Math.ceil(-s.t)
        if (n !== counted && n <= 5) audio.say(`count_${n}`)
        counted = n
        speak('base', 'lift.say.count', 4)
      }
      if (was.t < -1.4 && s.t >= -1.4) audio.play('liftoff')
      if (was.t < 0 && s.t >= 0) {
        setMusic('launch')
        audio.say('liftoff')
        speak('base', 'lift.say.up', 3.5, true)
      }
      if (s.t > 5.5) speak('mate', 'lift.say.misti', 3.5)
      if (!was.dark && s.dark) {
        bolt = true
        audio.play('explosion')
        audio.play('alert')
        speak('mate', 'lift.say.bolt', 5, true)
      }
      if (was.dark && !s.dark) {
        audio.play('success')
        speak('mate', 'lift.say.back', 3, true)
      }
      if (s.q > 0.7 && !s.dark) speak('base', 'lift.say.air', 4)
      if (!was.hot && s.hot) {
        audio.play('alert')
        setMusic('decision')
        speak('base', 'lift.say.hot', 4, true)
        speak('mate', cargo === 'full' ? 'lift.say.hot.full' : 'lift.say.hot.light', 4)
      }
      if (s.hot && s.engines === 3 && s.stage === 1) {
        if (s.heat > 0.62) speak('mate', 'lift.say.burn', 2.6)
        if (s.heat > 0.76) speak('base', 'lift.say.out', 3, true)
      }
      if (was.engines === 3 && s.engines === 2) audio.play('fairing')
      if (s.stage === 1 && s.dry > 0) speak('base', 'lift.say.dry', 3, true)
      if (was.stage === 1 && s.stage === 2) {
        audio.play('staging')
        setMusic('flight')
        if (s.sep === 'clean') speak('base', 'lift.say.clean', 3, true)
        speak('mate', 'lift.say.quiet', 4)
      }
      // the engines are quiet now, and someone knocks on the hull: three times, from outside
      if (s.stage === 2 && !s.over) {
        if (!knocked) knocked = clock + 5
        else if (clock > knocked && !said.has('lift.echo.knock')) {
          fear5.knock()
          el.dataset.hit = 'knock'
          speak('mate', 'lift.echo.knock', 2.4, true)
          speak('base', 'lift.echo.outside', 2.8)
        }
      }
      if (s.v > 6.9 && s.stage === 2) speak('base', 'lift.say.close', 3.5)
      if (s.stage === 2 && s.fuel < s.tank * 0.13) speak('mate', 'lift.say.thin', 3)
      const fear = Math.max(s.stress, s.hot && s.engines === 3 && s.stage === 1 ? s.heat : 0, s.dark ? 0.7 : 0)
      if (fear > 0.55 && !s.over && clock > beat) {
        pulse.beat(0.2 + (fear - 0.5) * 0.7)
        beat = clock + 1.15 - fear * 0.55
      }
      engines.set(s.over ? 0 : s.throttle * (s.stage === 1 ? 0.55 : 0.16) + Math.min(1, s.q) * 0.2 * (s.t > 0 ? 1 : 0))
      if (current && clock > current.until) current = null
      if (!current && queue.length) {
        const n = queue.shift()!
        current = { ...n, until: clock + n.until }
        setSay(current)
      } else if (!current) setSay(null)

      // ---- the end, seen from the seat before the last page
      if (s.over) {
        if (!was.over) {
          ending = clock + { orbit: 9, escape: 4.6, late: 1.5, short: 3 }[s.over]
          setMusic('none')
          audio.play(({ orbit: 'orbit', escape: 'staging', late: 'explosion', short: 'failure' } as const)[s.over])
          if (s.over === 'orbit') {
            speak('base', 'lift.say.orbit', 4, true)
            speak('mate', 'lift.say.float', 4.5)
          } else if (s.over === 'escape') speak('mate', 'lift.say.escape', 4.5, true)
          el.dataset.hit = s.over
        } else if (clock > ending) return done.current({ r: settleLift(s, crew, cargo), speed: s.v, bolt })
      } else if (s.dark !== was.dark) el.dataset.hit = s.dark ? 'bolt' : ''
      if (now - hudAt > 60) {
        hudAt = now
        const call = s.over ? null : s.dark ? 'breaker' : s.stage === 1 && s.fuel <= 0 ? 'stage' : open.includes('engine') ? 'engine' : null
        setHud({ s: { ...s }, look: { ...look.current }, call, help: s.t < 7 })
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__lift = { s, look: look.current, input: K, where: scene.where, weather, dev }

    const canvas = el.querySelector('canvas')!
    const down = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
      K.keys.add(e.code)
    }
    const up = (e: KeyboardEvent) => K.keys.delete(e.code)
    const blur = () => K.keys.clear()
    let drag = false
    const press = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') canvas.requestPointerLock?.()?.catch?.(() => undefined)
      drag = true
    }
    const move = (e: PointerEvent) => {
      if (document.pointerLockElement !== canvas && !drag) return
      const k = e.pointerType === 'touch' ? 0.006 : 0.0022
      look.current.yaw -= e.movementX * k
      look.current.pitch -= e.movementY * k
    }
    const lift = () => (drag = false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    canvas.addEventListener('pointerdown', press)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', lift)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      canvas.removeEventListener('pointerdown', press)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', lift)
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      pulse.stop()
      engines.stop()
      fear5.stop()
      scene.dispose()
    }
  }, [models, weather, skills, crew, cargo, calm, seed])

  const s = hud?.s
  const who = !say || say.voice === 'fifth' ? null : say.voice === 'mate' ? crew[1] : base
  const off = s ? Math.hypot(s.dx, s.dy) : 0
  const flying = !!s && s.t > 0 && !s.over
  const warn: StringKey | null = !flying ? null : s.dark ? 'lift.warn.dark' : off > 0.62 ? 'lift.warn.path' : s.q * (0.55 + 0.45 * s.throttle) > 0.8 ? 'lift.warn.air' : null
  const act = !flying ? null : s.escape > 0 ? t('lift.act.escape') : s.target ? t(`lift.act.${s.target}`, { n: engineNo }) : null
  const mark = (c: LiftAction) => {
    const w = where.current?.(c)
    return w && hud ? { bearing: Math.atan2(Math.sin(w.yaw - hud.look.yaw), Math.cos(w.yaw - hud.look.yaw)), drop: w.pitch - hud.look.pitch } : null
  }
  const call = hud?.call ?? null
  const m = call && s?.target !== call ? mark(call) : null
  const degrees = s ? Math.round(620 + s.heat * 900) : 0
  return (
    <div className="moon-play lift" data-dark={s?.dark || undefined} style={{ '--air': s ? 1 - Math.max(0, s.stress - 0.35) * 0.9 : 1 } as React.CSSProperties}>
      <div ref={host} className="moon-canvas" />
      <div className="moon-frost" aria-hidden />
      {s && s.t < 0 && <strong className="lift-count">{Math.ceil(-s.t)}</strong>}
      {s && !s.over && !s.dark && (
        <>
          {s.t > 0 && (
            <div className="lift-path" data-off={off > 0.72 ? 'bad' : off > PATH_R ? 'warn' : undefined} aria-hidden>
              <i />
              <b style={{ transform: `translate(${(s.dx * 46) / PATH_R}px, ${(s.dy * -46) / PATH_R}px)` }} />
            </div>
          )}
          <Quipu
            strands={[
              { id: 'orbit', label: t('lift.hud.orbit'), value: s.v / ORBIT_KMS, dye: 'gold', grow: true, read: `${s.v.toFixed(1)} km/s` },
              { id: 'fuel', label: t('moon.hud.fuel'), value: s.fuel / s.tank, low: s.fuel / s.tank < 0.14 },
              { id: 'hull', label: t('lift.hud.stress'), value: 1 - s.stress, dye: 'blue', low: s.stress > 0.6 },
            ]}
          />
          {s.t > 0 && (
            <div className="moon-dash">
              <div className="moon-dial">
                <span>{t('lift.hud.alt')}</span>
                <b>
                  {Math.round(s.alt)}
                  <small>km</small>
                </b>
              </div>
            </div>
          )}
        </>
      )}
      {flying && (
        <div className="moon-bet" data-on>
          <span>{t('lift.hud.win')}</span>
          <b>+${CARGO_VALUE[cargo]} M</b>
          {s.stage === 1 && <small>{t('lift.hud.lose')}</small>}
        </div>
      )}
      {flying && call === 'engine' && <Taut label={t('lift.hud.heat', { n: engineNo })} read={`${degrees} °C`} value={s.heat / MAX_HEAT} risk={RISK_HEAT / MAX_HEAT} over={s.heat > RISK_HEAT} note={t('lift.hud.heat.risk')} />}
      {warn && !act && <p className="lift-warn">{t(warn)}</p>}
      {m && call && (
        <Marker
          bearing={m.bearing}
          kind={call === 'stage' ? 'ship' : 'mate'}
          label={`${t(`lift.mark.${call}`, { n: engineNo })}${m.drop < -0.3 ? ' ▼' : m.drop > 0.25 ? ' ▲' : ''}`}
        />
      )}
      {act && s && <Act text={act} letter={s.escape > 0 ? 'F' : 'E'} progress={s.escape > 0 ? s.escape : s.work} leave={s.escape > 0} />}
      {say && (
        <Radio key={say.key} who={who} borrowed={crew[1]} voice={say.voice} place={t(say.voice === 'base' ? 'lift.radio.base' : 'lift.radio.mate')}>
          {t(say.key, { n: engineNo })}
        </Radio>
      )}
      {hud?.help && <p className="moon-help">{t('lift.help')}</p>}
      <Touch
        stick={(x, y) => Object.assign(input.current, { jx: x, jy: y })}
        buttons={[
          { label: t('lift.btn.eject'), hold: (on) => (input.current.eject = on) },
          { label: t('lift.btn.ease'), hold: (on) => (input.current.ease = on) },
          { label: t('moon.btn.act'), big: true, hold: (on) => (input.current.act = on) },
        ]}
      />
    </div>
  )
}
