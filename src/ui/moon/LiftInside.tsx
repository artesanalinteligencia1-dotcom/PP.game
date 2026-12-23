// Flight 4 from inside, beside the two who fly. The pictures are painted; the sky moves behind the windows. One thing to do
// at a time: time stops, one line says what, and only then your hands count. The rules live in src/engine/liftoff.ts.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { audio, useMusic, type MusicStage } from '../../audio/audio'
import * as L from '../../engine/liftoff'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import { useT, type StringKey } from '../../i18n'
import { useReducedMotion } from '../../store/settings'
import { Living } from '../watch/Living'
import { useHands } from '../watch/hands'
import { art } from '../watch/places'
import { rumble } from './LiftGame'
import { FACE } from './faces'
import { Ink, Radio, dread } from './quipu'
import { TOUCH, clamp, heart } from './shared'

type Scene = 'faces' | 'cabin' | 'switch' | 'engine' | 'lever' | 'drop' | 'orbit' | 'fall'
type Cue = 'steer' | 'dark' | 'hot' | 'drop'
type Sky = 'dawn' | 'storm' | 'high' | 'space'
interface Line {
  who: 'mate' | 'base'
  key: StringKey
  /** seconds */
  s: number
}
interface View {
  scene: Scene
  sky: Sky
  cue: Cue | null
  word: { key: StringKey; v?: number; bad?: boolean } | null
  /** the sick engine: waiting for your hand, or in it */
  hand: 'wait' | 'on' | null
}

/** the red button on the painted wall, in picture coordinates */
const SWITCH = { x: 0.203, y: 0.294 }
const PICTURE = 1920 / 1088
/** the circle on the screen, in window heights: its middle and its radius (the same numbers as in lift.css) */
const RING_Y = 0.33
const RING_R = 0.16
/** seconds for the ring to close on the lever */
const RING_S = 1.75
const SKY: Record<Sky, string> = { dawn: 'lift_sky', storm: 'lift_storm', high: 'lift_sky', space: 'limb_earth' }

export function LiftInside({ seed, crew, veteran, from, onEnd }: { seed: number; crew: [CrewId, CrewId]; veteran: boolean; from: L.Lift; onEnd: (s: L.Lift) => void }) {
  const t = useT()
  const calm = useReducedMotion()
  const weather = useMemo(() => L.makeWeather(seed, veteran ? 1 : 0.55), [seed, veteran])
  const skills = useMemo(() => L.liftSkills(crew), [crew])
  const base = CREW_IDS.find((c) => !crew.includes(c))!
  const [v, setV] = useState<View>({ scene: 'faces', sky: 'dawn', cue: null, word: null, hand: null })
  const [say, setSay] = useState<Line | null>(null)
  const [music, setMusic] = useState<MusicStage>('launch')
  useMusic(music)
  const root = useRef<HTMLDivElement>(null)
  const wall = useRef<HTMLDivElement>(null)
  const dot = useRef<HTMLElement>(null)
  const alt = useRef<HTMLSpanElement>(null)
  const pay = useRef<HTMLElement>(null)
  const kick = useRef(0)
  const done = useRef(onEnd)
  done.current = onEnd
  const live = useRef<{ press: () => void }>({ press: () => {} })
  const hands = useHands(() => live.current.press())

  useEffect(() => {
    const s: L.Lift = { ...from }
    const el = root.current!
    const pulse = heart()
    const engines = rumble()
    const fear = dread()
    const dev = { speed: 1 }
    let view: View = { scene: 'faces', sky: 'dawn', cue: null, word: null, hand: null }
    const show = (p: Partial<View>) => setV((view = { ...view, ...p }))
    let queue: Line[] = []
    let line: (Line & { until: number }) | null = null
    let clock = 0
    const said = new Set<string>()
    const speak = (who: Line['who'], key: StringKey, seconds: number, now = false) => {
      if (said.has(key)) return
      said.add(key)
      if (now) {
        queue = []
        line = null
      }
      queue.push({ who, key, s: seconds })
    }
    // `then` runs when the pause is over; the ship does not move meanwhile
    let pause: { left: number; then: () => void } | null = null
    const after = (seconds: number, then: () => void) => (pause = { left: seconds, then })
    let phase = L.liftPhase(s)
    let armed = false
    let mine = 0
    let cueAt = 0
    let ring = 0
    let work = 0
    let shake = 0.3
    let flick = 0
    let warned = false
    let fakes = [...weather.fakes]
    let beat = 0
    let knock = 0
    let glow = 0
    const lamp = { x: weather.mirror ? 0.3 : 0.7, y: 0.72 }
    let raf = 0
    let prev = performance.now()

    const cue = (c: Cue, scene: Scene) => {
      cueAt = clock
      show({ cue: c, scene, word: null })
      setMusic('decision')
    }
    speak('mate', 'lift.say.inside', 3.2)
    after(3, () => cue('steer', 'cabin'))

    const begin = () => {
      const c = view.cue
      // whoever was already pressing something has not read it yet
      if (!c || clock - cueAt < 0.7) return
      armed = false
      mine = 0
      show({ cue: null, hand: c === 'hot' ? 'wait' : null })
      if (c === 'steer') {
        setMusic('launch')
        speak('mate', 'lift.say.misti', 3.5)
      }
      if (c === 'dark') speak('mate', 'lift.say.bolt', 4, true)
    }
    const tap = () => {
      if (view.cue) return begin()
      if (phase !== 'drop' || pause || view.scene !== 'lever') return
      const size = ringAt(ring)
      const off = Math.abs(size - 1)
      const sep = off < 0.24 * skills.sharp ? 'clean' : size > 1 ? 'early' : 'late'
      release(sep)
    }
    const release = (sep: 'clean' | 'early' | 'late') => {
      if (s.stage === 1) L.dropStage(s, sep)
      shake = 1
      audio.play('staging')
      show({ scene: 'drop', word: { key: `lift.word.${sep}`, bad: sep !== 'clean' } })
      after(3.4, () => {
        phase = L.liftPhase(s)
        mine = 0
        show({ scene: 'cabin', sky: 'space', word: null })
        setMusic('flight')
        speak('mate', 'lift.say.quiet', 3.6, true)
        knock = clock + 5.2
      })
    }
    live.current.press = tap

    const frame = (time: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.max(0, Math.min(0.05, (time - prev) / 1000)) * dev.speed
      prev = time
      clock += dt
      const h = hands.current
      const down = h.down
      if (!down) armed = true
      if (line && clock > line.until) line = null
      if (!line && queue.length && !view.cue) {
        const n = queue.shift()!
        line = { ...n, until: clock + n.s }
        setSay(n)
      } else if (!line) setSay(null)

      // ---- the ship moves only while your hands have something to do
      const was = phase
      if (pause) {
        if ((pause.left -= dt) <= 0) {
          const { then } = pause
          pause = null
          then()
        }
      } else if (!view.cue && !s.over) {
        const holding = phase === 'hot' && down && armed
        if (phase === 'hot' && view.hand === 'wait') {
          // it waits for you: nothing burns until you take it
          if (holding) show({ hand: 'on' })
        } else {
          // keys push; a mouse or a finger pulls the dot towards itself. Whoever is beside you lets go little by little
          const unitPx = (window.innerHeight * RING_R) / L.PATH_R
          const lean = { x: h.x, y: h.y }
          if (h.ptr) {
            const free = TOUCH && !down
            lean.x = free ? 0 : L.pull(s.dx, (h.px * window.innerWidth) / 2 / unitPx)
            lean.y = free ? 0 : L.pull(s.dy, ((h.py / 2 - 0.5 + RING_Y) * window.innerHeight) / unitPx)
          }
          mine = Math.min(1, mine + dt / 1.4)
          const auto = L.autopilot(s)
          lean.x = lean.x * mine - auto.x * (1 - mine)
          lean.y = lean.y * mine - auto.y * (1 - mine)
          const pace = phase === 'space' ? 1.7 : phase === 'climb' ? 1.1 : 1
          const steps = Math.max(1, Math.ceil(dt * 60))
          for (let i = 0; i < steps; i++) L.stepLift(weather, s, { x: -lean.x, y: -lean.y, hold: holding }, skills, (dt * pace) / steps)
          phase = L.liftPhase(s)
        }

        if (was === 'dark' && phase === 'dark') {
          // the torch
          if (h.ptr) {
            const r = wall.current?.getBoundingClientRect()
            if (r) {
              lamp.x += (((h.px + 1) / 2) * window.innerWidth - r.left - lamp.x * r.width) / r.width
              lamp.y += (((1 - h.py) / 2) * window.innerHeight - r.top - lamp.y * r.height) / r.height
            }
          } else {
            // the torch slows down over what you are looking for
            const grip = 0.8 - glow * 0.5
            lamp.x = clamp(lamp.x + (h.x * dt * grip) / PICTURE, 0.02, 0.98)
            lamp.y = clamp(lamp.y - h.y * dt * grip, 0.04, 0.96)
          }
          const sx = weather.mirror ? 1 - SWITCH.x : SWITCH.x
          const near = Math.hypot((lamp.x - sx) * PICTURE, lamp.y - SWITCH.y)
          glow = clamp(1.3 - near / 0.2, 0, 1)
          const on = near < 0.13 * skills.sharp
          if (on && !view.word) show({ word: { key: 'lift.word.found' } })
          else if (!on && view.word) show({ word: null })
          work = on && down && armed ? work + dt / 0.75 : 0
          if (work >= 1) {
            work = 0
            L.restoreLight(s)
            phase = L.liftPhase(s)
            audio.play('switch')
            audio.play('success')
            show({ word: null })
            after(0.9, () => {
              mine = 0
              show({ scene: 'cabin', sky: 'high' })
              setMusic('launch')
              speak('mate', 'lift.say.back', 3.2, true)
            })
          }
        } else if (was === 'climb' && phase === 'dark') {
          // lightning: white, then nothing
          flick = 1
          shake = 1
          audio.play('explosion')
          show({ sky: 'storm', word: null })
          after(1.5, () => cue('dark', 'switch'))
          audio.play('alert')
        } else if (was === 'climb' && phase === 'hot') {
          audio.play('alert')
          shake = 0.8
          cue('hot', 'engine')
        } else if (was === 'hot') {
          if (phase === 'hot' && !s.over) {
            if (pay.current) pay.current.textContent = `+$${L.nervePay(s)} M`
            if (fakes[0] !== undefined && s.heat >= fakes[0]) {
              fakes = fakes.slice(1)
              flick = 0.35
              shake = 0.5
              fear.crackle(0.4)
            }
            if (!warned && L.liftWarned(weather, s, skills)) {
              warned = true
              flick = 0.4
              shake = 1
              audio.play('alert')
              fear.crackle(1)
              // the first time, somebody tells you; later, you have to hear it
              if (!veteran) show({ word: { key: 'lift.word.now', bad: true } })
            }
          } else if (!s.over) {
            audio.play('switch')
            show({ hand: null, word: { key: 'lift.word.off', v: L.nervePay(s) } })
            after(1.9, () => {
              mine = 0
              show({ scene: 'cabin', word: null })
              setMusic('launch')
            })
          }
        }
        if (was !== 'drop' && phase === 'drop' && !s.over) {
          const next = () => cue('drop', 'lever')
          if (pause) after(1.6, next)
          else next()
        } else if (was === 'drop' && phase === 'space' && !pause) release('late')
        if (phase === 'drop') ring += dt / RING_S

        // the engines are quiet now, and someone knocks on the hull: three times, from outside
        if (knock && clock > knock) {
          knock = 0
          fear.knock()
          shake = 0.35
          speak('mate', 'lift.echo.knock', 2.4, true)
          speak('base', 'lift.echo.outside', 2.8)
        }
        if (s.v > 6.9 && phase === 'space') speak('base', 'lift.say.close', 3.2)

        if (s.over) {
          setMusic('none')
          if (s.over === 'orbit') {
            audio.play('orbit')
            show({ scene: 'orbit', word: null })
            speak('base', 'lift.say.orbit', 3.4, true)
            speak('mate', 'lift.say.float', 4)
            after(8, () => done.current(s))
          } else {
            const fire = s.over === 'late'
            if (fire) flick = 1
            shake = 1
            audio.play(fire ? 'explosion' : 'failure')
            show({ word: null, hand: null })
            after(fire ? 0.7 : 0.4, () => {
              show({ scene: 'fall' })
              speak('mate', fire ? 'lift.word.fire' : 'lift.say.short', 4.5, true)
              after(5, () => done.current(s))
            })
          }
        }
      }

      // ---- what is heard and felt
      const off = Math.hypot(s.dx, s.dy)
      const steering = !view.cue && !pause && (phase === 'climb' || phase === 'space')
      const afraid = Math.max(s.stress, phase === 'hot' && view.hand === 'on' ? s.heat : 0, phase === 'dark' ? 0.65 : 0)
      if (afraid > 0.5 && !s.over && !view.cue && clock > beat) {
        pulse.beat(0.2 + (afraid - 0.45) * 0.6)
        beat = clock + 1.15 - afraid * 0.55
      }
      engines.set(s.over || phase === 'drop' ? 0 : (view.cue ? 0.4 : 1) * (s.stage === 1 ? 0.5 : 0.14))
      shake = Math.max(0, shake - dt * 1.5)
      flick = Math.max(0, flick - dt * 1.3)
      const rough = calm ? 0 : (view.cue ? 0.3 : 1) * ((s.stage === 1 && phase !== 'drop' ? 0.22 : 0.03) + shake + (steering ? Math.max(0, off - L.PATH_R) * 0.9 : 0) + (view.hand === 'on' ? s.heat * 0.35 : 0))
      kick.current = Math.max(kick.current, shake * 0.8)
      const css = (k: string, x: number | string) => el.style.setProperty(k, String(x))
      css('--jx', `${(Math.sin(clock * 71) * rough * 5).toFixed(2)}px`)
      css('--jy', `${(Math.cos(clock * 59) * rough * 6).toFixed(2)}px`)
      css('--dx', s.dx.toFixed(3))
      css('--dy', s.dy.toFixed(3))
      css('--flash', calm ? 0 : (flick * (0.6 + 0.4 * Math.sin(clock * 60))).toFixed(3))
      css('--hurt', s.stress.toFixed(3))
      css('--heat', view.hand === 'on' ? s.heat.toFixed(3) : 0)
      if (view.scene === 'switch') {
        css('--lx', `${(lamp.x * 100).toFixed(2)}%`)
        css('--ly', `${(lamp.y * 100).toFixed(2)}%`)
        css('--glow', glow.toFixed(2))
        css('--work', work.toFixed(3))
      }
      if (view.scene === 'lever') css('--ring', view.cue ? 1.9 : ringAt(ring).toFixed(3))
      if (dot.current) {
        dot.current.style.transform = `translate(calc(var(--r) * ${(s.dx / L.PATH_R).toFixed(3)}), calc(var(--r) * ${(-s.dy / L.PATH_R).toFixed(3)}))`
        const bad = off > L.PATH_R
        el.dataset.off = steering && bad ? 'bad' : ''
        if (steering && off > 0.66 !== !!view.word) show({ word: off > 0.66 ? { key: 'lift.word.path', bad: true } : null })
      }
      if (alt.current) alt.current.textContent = s.alt < 10 ? s.alt.toFixed(1) : String(Math.round(s.alt))
    }
    raf = requestAnimationFrame(frame)
    if (import.meta.env.DEV)
      (window as unknown as Record<string, unknown>).__lift = {
        s,
        weather,
        dev,
        lamp,
        get phase() {
          return phase
        },
        get view() {
          return view
        },
        get ring() {
          return ringAt(ring)
        },
      }
    return () => {
      cancelAnimationFrame(raf)
      pulse.stop()
      engines.stop()
      fear.stop()
    }
    // a flight is one run: everything it needs is fixed when it starts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const { scene, cue } = v
  return (
    <div ref={root} className="lift4" data-scene={scene} data-sky={v.sky} data-cue={cue || undefined} data-hand={v.hand || undefined}>
      <Ink />
      {scene === 'faces' && (
        <Shot name="lift_faces" kick={kick}>
          <Visor id={crew[0]} x={31.5} y={30.8} />
          <Visor id={crew[1]} x={68.3} y={30.8} />
        </Shot>
      )}
      {scene === 'cabin' && (
        <>
          <div className="lift-sky">
            <Shot key={v.sky} name={SKY[v.sky]} />
          </div>
          <div className="lift-shot lift-cabin">
            <img src={art('lift_cabin')} alt="" />
            <Cracks />
          </div>
          <div className="lift-path" aria-hidden>
            <svg viewBox="-60 -60 120 120">
              <path d="M2-50C31-50 51-28 50 1 49 31 27 51-2 50-31 49-51 27-50-2-49-30-28-51 4-49" className="edge" />
              <path d="M2-50C31-50 51-28 50 1 49 31 27 51-2 50-31 49-51 27-50-2-49-30-28-51 4-49" className="body" />
            </svg>
            <b ref={dot} />
          </div>
        </>
      )}
      {scene === 'switch' && (
        <>
          <div ref={wall} className="lift-shot lift-wall" style={{ '--fx': weather.mirror ? 1 : 0 } as CSSProperties}>
            <div className="lift-paint" data-mirror={weather.mirror || undefined} style={{ backgroundImage: `url(${art('lift_switch')})` }} />
            <div className="lift-torch" style={{ '--beam': skills.sharp } as CSSProperties} />
            <i className="lift-red" style={{ left: `${(weather.mirror ? 1 - SWITCH.x : SWITCH.x) * 100}%`, top: `${SWITCH.y * 100}%` }}>
              <svg viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="44" pathLength="1" />
              </svg>
            </i>
          </div>
        </>
      )}
      {scene === 'engine' && <Shot name="lift_engine" kick={kick} fx={0.75} />}
      {scene === 'lever' && (
        <Shot name="lift_lever" kick={kick} fx={0.7}>
          <span className="lift-ring" aria-hidden />
        </Shot>
      )}
      {scene === 'drop' && <Shot name="lift_drop" kick={kick} fx={0.55} />}
      {scene === 'orbit' && <Shot name="lift_orbit" fx={0.35} />}
      {scene === 'fall' && <Shot name="lift_fall" fx={0.65} />}
      <div className="lift-dusk" />
      <div className="lift-heat" />
      <div className="lift-flash" />

      {scene !== 'faces' && scene !== 'orbit' && scene !== 'fall' && !cue && (
        <p className="lift-alt">
          <span ref={alt} /> <small>km</small>
        </p>
      )}
      {v.hand && (
        <b ref={pay} className="watch-worth" data-phase={v.hand} aria-hidden>
          +$0 M
        </b>
      )}
      {v.word ? (
        <p className="watch-word" data-bad={v.word.bad || undefined} aria-live="polite">
          {t(v.word.key, { v: v.word.v ?? 0 })}
        </p>
      ) : (
        v.hand && <p className="watch-word">{t(v.hand === 'on' ? 'watch.hold.on' : TOUCH ? 'watch.hold.touch' : 'watch.hold.key')}</p>
      )}
      {cue && (
        <div className="watch-cue">
          <h1>{t(`lift.cue.${cue}`)}</h1>
          <p>{t(`lift.cue.${cue}.text`)}</p>
          <button type="button" className="moon-go" onClick={() => live.current.press()}>
            {t('watch.start')}
          </button>
          {!TOUCH && (
            <p className="watch-keys" aria-hidden>
              {(cue === 'steer' || cue === 'dark') && (
                <span>
                  {['←', '↑', '↓', '→'].map((k) => (
                    <kbd key={k}>{k}</kbd>
                  ))}
                </span>
              )}
              {cue !== 'steer' && (
                <span>
                  <kbd data-wide>{t('watch.space')}</kbd>
                </span>
              )}
              <small>{t('watch.mouse')}</small>
            </p>
          )}
        </div>
      )}
      {say && !cue && !v.hand && (
        <Radio key={say.key} who={say.who === 'mate' ? crew[1] : base} borrowed={crew[1]} voice={say.who} place={t(say.who === 'base' ? 'lift.radio.base' : 'lift.radio.mate')}>
          {t(say.key)}
        </Radio>
      )}
    </div>
  )
}

/** The outer ring closes on the lever, passes it, and starts again. */
const ringAt = (k: number) => 2.7 - 2.25 * (k % 1)

/** A whole painting that covers the window and keeps its proportions, so that things can be placed on it. */
function Shot({ name, kick, fx = 0.5, children }: { name: string; kick?: React.MutableRefObject<number>; fx?: number; children?: ReactNode }) {
  return (
    <div className="lift-shot" style={{ '--fx': fx } as CSSProperties}>
      <div className="lift-paint" style={{ backgroundImage: `url(${art(name)})` }}>
        <Living name={name} src={art(name)} fill kick={kick} />
      </div>
      {children}
    </div>
  )
}

/** where each face is in its portrait, and how wide: fractions of the picture */
const HEAD: Record<CrewId, [x: number, y: number, w: number]> = { roberto: [0.5, 0.235, 0.36], franchesca: [0.5, 0.31, 0.4], goicochea: [0.53, 0.25, 0.36], chicho: [0.51, 0.24, 0.38] }

/** Whoever you chose, behind the glass, lit by the lamps of the helmet. */
function Visor({ id, x, y }: { id: CrewId; x: number; y: number }) {
  const t = useT()
  const [hx, hy, hw] = HEAD[id]
  return (
    <figure className="lift-visor" style={{ left: `${x}%`, top: `${y}%`, '--hx': hx, '--hy': hy, '--hw': hw } as CSSProperties}>
      <span>
        <img src={FACE[id]} alt="" />
      </span>
      <figcaption>{t(`moon.crew.${id}`)}</figcaption>
    </figure>
  )
}

/** Stars of broken glass: rays that fork, and a web around where it was hit. */
const CRACKS = ([
  [250, 210, 5, 150],
  [1610, 250, 11, 170],
  [700, 330, 23, 210],
  [1190, 220, 37, 230],
] as const).map(([x, y, seed, r]) => {
  let k: number = seed
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647)
  const at = (a: number, d: number) => `${Math.round(x + Math.cos(a) * d)} ${Math.round(y + Math.sin(a) * d * 0.8)}`
  const rays = Array.from({ length: 8 }, (_, i) => (i / 8) * 6.283 + rnd() * 0.5)
  const web = [0.28, 0.55].map((q) => rays.filter(() => rnd() < 0.7).map((a, i) => `M${at(a, r * q)}L${at(a + 0.5 + rnd() * 0.3, r * q * (0.9 + (i % 3) * 0.08))}`).join('')).join('')
  return rays.map((a) => `M${x} ${y}L${at(a + 0.06, r * 0.4)}L${at(a - 0.08, r * (0.75 + rnd() * 0.3))}L${at(a + 0.05, r * (1.1 + rnd() * 0.6))}`).join('') + web
})

/** The glass tells how much the ship has suffered. */
function Cracks() {
  return (
    <svg className="lift-cracks" viewBox="0 0 1920 1088" aria-hidden>
      {CRACKS.map((d, i) => (
        <g key={d} style={{ '--from': 0.3 + i * 0.17 } as CSSProperties}>
          <path d={d} className="edge" />
          <path d={d} />
        </g>
      ))}
    </svg>
  )
}
