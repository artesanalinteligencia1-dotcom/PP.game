// The five things a player does with their hands during a flight. Each one takes the wheel (`drive`) of the scene while it
// lasts and ends with a skill from 0 to 100. What will come and when is decided in src/engine/watch.ts.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { audio } from '../../audio/audio'
import * as W from '../../engine/watch'
import { useT, type StringKey } from '../../i18n'
import { dread } from '../moon/quipu'
import { TOUCH, clamp, heart } from '../moon/shared'
import { ether } from './ether'
import { useHands } from './hands'
import { Living } from './Living'
import { FRAME, VIEWS, art, type Shot } from './places'
import type { Frame, WatchScene } from './watchScene'

export type Drive = (dt: number) => Omit<Frame, 'dt' | 'night'>
export interface MomentProps {
  s: { seed: number; week: number }
  /** the player has read what to do */
  go: boolean
  calm: boolean
  drive: RefObject<Drive | null>
  scene: RefObject<WatchScene | null>
  onDone: (skill: number, shot?: Shot) => void
}

/** Runs once, a little later: what just happened has to be seen. */
function useEnd(onDone: MomentProps['onDone']) {
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (ms: number, skill: number, shot?: Shot) => {
    if (!timer.current) timer.current = window.setTimeout(() => onDone(skill, shot), ms)
  }
}

function useSounds() {
  const kit = useMemo(() => ({ fear: dread(), heart: heart(), ether: ether() }), [])
  useEffect(
    () => () => {
      kit.fear.stop()
      kit.heart.stop()
      kit.ether.stop()
    },
    [kit],
  )
  return kit
}

/** Snow of a camera that is being hit, or of a radio with nobody on it. */
export function Snow({ level, calm }: { level: RefObject<number>; calm: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!
    const g = c.getContext('2d')!
    const img = g.createImageData(c.width, c.height)
    let raf = 0
    let last = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      c.style.opacity = String(clamp(level.current, 0, 1))
      if (now - last < (calm ? 400 : 60) || level.current < 0.01) return
      last = now
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random()
        img.data[i] = 235
        img.data[i + 1] = 225
        img.data[i + 2] = 205
        img.data[i + 3] = v > 0.62 ? (v - 0.62) * 420 : 0
      }
      g.putImageData(img, 0, 0)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [level, calm])
  return <canvas ref={ref} className="watch-snow" width={320} height={180} aria-hidden />
}

/** Junk: turn until every red mark falls beside the wings. */
export function Turn({ s, go, drive, scene, onDone }: MomentProps) {
  const waves = useMemo(() => W.turnPlan(s), [s])
  const hands = useHands()
  const { heart: beat } = useSounds()
  const end = useEnd(onDone)
  const [passed, setPassed] = useState<boolean[]>([])
  const q = useRef({ t: 0, a: 0, w: 0, next: 0, hits: 0, shake: 0, beat: 0 }).current
  drive.current = (dt) => {
    const h = hands.current
    if (h.ptr) {
      // the wings follow the pointer: the closest of the two ways to get there
      const want = Math.atan2(h.py * window.innerHeight, h.px * window.innerWidth)
      let d = (want - q.a) % Math.PI
      if (d > Math.PI / 2) d -= Math.PI
      if (d < -Math.PI / 2) d += Math.PI
      if (Math.hypot(h.px, h.py) > 0.06) q.w += (d * 46 - q.w * 11) * dt
    } else q.w += (-h.x * 15 - q.w * 5) * dt
    q.w = clamp(q.w, -3.6, 3.6)
    q.a += q.w * dt
    q.shake = Math.max(0, q.shake - dt * 1.6)
    if (go) {
      q.t += dt
      q.beat -= dt
      const w = waves[q.next]
      if (w && q.beat <= 0) {
        beat.beat(0.25 + q.next * 0.08)
        q.beat = 0.75 - q.next * 0.07
      }
      if (w && q.t >= w.at) {
        const hit = W.isHit(w, q.a)
        q.next++
        if (hit) {
          q.hits++
          q.shake = 1
          audio.play('thud')
          scene.current?.wings(W.wingsLeft(W.turnSkill(q.hits)))
        } else audio.play('switch')
        setPassed((p) => [...p, !hit])
      }
      if (!w) end(1300, W.turnSkill(q.hits))
    }
    return { view: 'axis', roll: q.a, shake: q.shake, junk: { waves, t: q.t } }
  }
  return (
    <ul className="watch-waves" aria-hidden>
      {waves.map((_, i) => (
        <li key={i} data-s={passed[i] === undefined ? undefined : passed[i] ? 'ok' : 'hit'} />
      ))}
    </ul>
  )
}

/** Gusts push you off the path: keep the wings on the line. */
export function Steady({ s, go, drive, onDone }: MomentProps) {
  const kicks = useMemo(() => W.steadyPlan(s), [s])
  const hands = useHands()
  const end = useEnd(onDone)
  const bar = useRef<HTMLElement>(null)
  const q = useRef({ t: 0, a: 0.5, w: 0, next: 0, good: 0, shake: 0 }).current
  drive.current = (dt) => {
    const h = hands.current
    const push = h.ptr ? clamp(h.px * 1.7, -1, 1) : h.x
    W.steadyStep(q, push, dt)
    const on = Math.abs(q.a) < W.STEADY_OK
    q.shake = Math.max(0.05, q.shake - dt * 1.8)
    if (go && q.t < W.STEADY_S) {
      q.t += dt
      if (on) q.good += dt
      if (kicks[q.next] && q.t >= kicks[q.next].at) {
        q.w += kicks[q.next++].spin
        q.shake = 0.6
        audio.play('thud')
      }
      bar.current?.style.setProperty('--v', String(q.good / W.STEADY_S))
      if (import.meta.env.DEV && bar.current) bar.current.dataset.a = (q.a + q.w * 0.3).toFixed(2)
      if (q.t >= W.STEADY_S) end(700, W.steadySkill(q.good))
    }
    return { view: 'axis', roll: q.a, shake: q.shake, path: on ? 1 : 0 }
  }
  return (
    <div className="taut watch-taut" aria-hidden>
      <i ref={bar} data-risk>
        <u />
      </i>
    </div>
  )
}

/** Stay as long as you dare. Something is coming, and it does not say when. */
export function Hold({ s, go, calm, drive, onDone, tough, worth }: MomentProps & { tough: boolean; worth: number }) {
  const t = useT()
  const plan = useMemo(() => W.holdPlan(s, tough), [s, tough])
  const hands = useHands()
  const { fear, heart: beat } = useSounds()
  const end = useEnd(onDone)
  const [phase, setPhase] = useState<'wait' | 'on' | 'out' | 'past' | 'burn'>('wait')
  const snow = useRef(0)
  const num = useRef<HTMLElement>(null)
  const q = useRef({ t: 0, held: 0, armed: false, flick: 0, fakes: [...plan.fakes], warned: false, shake: 0, beat: 0, hum: 0, phase: 'wait' }).current
  const to = (p: typeof phase) => {
    q.phase = p
    setPhase(p)
  }
  drive.current = (dt) => {
    const down = hands.current.down
    if (go && !down) q.armed = true
    if (go && q.phase === 'wait' && down && q.armed) to('on')
    const live = q.phase === 'on' || q.phase === 'out'
    if (live) {
      q.t += dt
      if ((q.hum -= dt) <= 0) {
        fear.hum(0.4 + q.t * 0.14)
        q.hum = 0.5
      }
      if (q.fakes[0] !== undefined && q.t >= q.fakes[0]) {
        q.fakes.shift()
        q.flick = 0.4
        fear.crackle(0.35)
      }
      if (!q.warned && q.t >= plan.warn) {
        q.warned = true
        q.flick = 1
        fear.crackle(1)
        if (q.phase === 'on') audio.play('alert')
      }
    }
    if (q.phase === 'on') {
      q.held = q.t
      if ((q.beat -= dt) <= 0) {
        beat.beat(0.3 + q.t * 0.05)
        q.beat = Math.max(0.34, 0.95 - q.t * 0.06)
      }
      if (num.current) num.current.textContent = `+${Math.round((worth * Math.min(q.t, plan.end)) / plan.end)}`
      if (q.t >= plan.end) {
        to('burn')
        q.shake = 1
        q.flick = 2
        audio.play('drop')
        end(2300, 0)
      } else if (!down) {
        to('out')
        audio.play('switch')
      }
    } else if (q.phase === 'out' && q.t >= plan.end) {
      to('past')
      q.shake = 0.7
      q.flick = 0.8
      audio.play('thud')
      end(2100, W.holdSkill(q.held, plan))
    }
    q.flick = Math.max(0, q.flick - dt)
    q.shake = Math.max(0, q.shake - dt * 0.8)
    const near = live ? Math.min(1, q.t / 13) : 0
    const flicker = q.flick > 0 && Math.sin(q.t * 47 + q.flick * 60) > -0.2 ? Math.min(1, q.flick * 2) : 0
    snow.current = near * 0.35 + flicker * 0.5 + (q.phase === 'burn' ? 0.5 : 0)
    return { view: 'close', beam: q.phase === 'on' ? 1 - flicker * 0.6 : 0, storm: near + flicker * 0.4, shake: q.shake + near * 0.05, dead: q.phase === 'burn' }
  }
  const left = Math.max(0.1, plan.end - q.held).toFixed(1)
  return (
    <>
      <Snow level={snow} calm={calm} />
      {phase !== 'burn' && (
        <b ref={num} className="watch-worth" data-phase={phase} aria-hidden>
          +0
        </b>
      )}
      {go && (
        <p className="watch-word" data-bad={phase === 'burn' || undefined} aria-live="polite">
          {phase === 'wait' ? t(TOUCH ? 'watch.hold.touch' : 'watch.hold.key') : phase === 'on' ? t('watch.hold.on') : phase === 'burn' ? t('watch.hold.late') : phase === 'past' ? t('watch.hold.left', { s: left }) : '\u00a0'}
        </p>
      )}
    </>
  )
}

const glyphs = '·/\\|–:¦'
/** Letters come out of the noise as it clears. */
const through = (text: string, clear: number, beat: number) =>
  [...text].map((c, i) => (c === ' ' || ((i * 37 + 11) % 97) / 97 < clear * 1.15 - 0.08 ? c : glyphs[(i * 7 + beat) % glyphs.length])).join('')

/** Turn the antenna until the noise becomes a voice. */
export function Signal({ s, go, calm, drive, onDone }: MomentProps) {
  const t = useT()
  const plan = useMemo(() => W.signalPlan(s), [s])
  const hands = useHands()
  const { fear, ether: radio } = useSounds()
  const end = useEnd(onDone)
  const snow = useRef(0.6)
  const wave = useRef<HTMLCanvasElement>(null)
  const dish = useRef<SVGGElement>(null)
  const line = useRef<HTMLParagraphElement>(null)
  const cord = useRef<HTMLElement>(null)
  const [state, setState] = useState<'seek' | 'found' | 'lost'>('seek')
  const q = useRef({ t: 0, dial: 0, held: 0, knock: 0, time: 0, over: false }).current
  const [voice, other] = [t('watch.signal.voice'), t('watch.signal.other')]
  drive.current = (dt) => {
    const h = hands.current
    q.time += dt
    if (!q.over) q.dial = clamp(h.ptr ? q.dial + clamp(h.px * 1.1 - q.dial, -1, 1) * Math.min(1, dt * 3.4) : q.dial + h.x * dt * 0.75, -1, 1)
    const at = plan.voice + Math.sin(q.time * 0.5) * 0.015
    const a = q.over && state === 'found' ? 1 : W.clarity(q.dial, at)
    const b = W.clarity(q.dial, plan.other)
    if (go && !q.over) {
      q.t += dt
      q.held = Math.max(0, q.held + (Math.abs(q.dial - at) < W.SIGNAL_WIDTH ? dt : -dt * 0.6))
      if (b > 0.45 && (q.knock -= dt) <= 0) {
        fear.knock(3, 0.42)
        q.knock = 2.6
      }
      if (q.held >= W.SIGNAL_HOLD_S) {
        q.over = true
        setState('found')
        audio.play('success')
        end(2200, W.signalSkill(q.t))
      } else if (q.t >= W.SIGNAL_S) {
        q.over = true
        setState('lost')
        audio.play('drop')
        end(1800, 0)
      }
    }
    const clear = Math.max(a, b * 0.92)
    radio.set(go ? 1 - clear * 0.85 : 0, go && !q.over ? a : 0)
    snow.current = 0.62 * (1 - clear * 0.75)
    cord.current?.style.setProperty('--v', String(clamp(1 - q.t / W.SIGNAL_S, 0, 1)))
    dish.current?.setAttribute('transform', `rotate(${q.dial * 62} 100 100)`)
    if (line.current) {
      line.current.textContent = through(a >= b ? voice : other, clear, Math.floor(q.time * (calm ? 2 : 11)))
      line.current.dataset.who = clear < 0.25 ? 'none' : a >= b ? 'voice' : 'other'
    }
    const c = wave.current
    const g = c?.getContext('2d')
    if (c && g) {
      g.clearRect(0, 0, c.width, c.height)
      g.lineWidth = 3
      g.strokeStyle = a >= b ? '#f0dcae' : '#d9384a'
      g.beginPath()
      for (let x = 0; x <= c.width; x += 4) {
        const k = x / c.width
        const env = Math.sin(k * Math.PI)
        const clean = Math.sin(k * 40 + q.time * 7) * Math.sin(k * 9 + q.time * 2.2)
        const y = c.height / 2 + env * c.height * 0.42 * (clean * clear + (Math.random() * 2 - 1) * (1 - clear) * 0.8)
        if (x) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
    }
    return { view: 'close', roll: q.dial * -0.35, beam: 0 }
  }
  return (
    <>
      <Snow level={snow} calm={calm} />
      <div className="watch-ether" data-state={state}>
        <p ref={line} aria-hidden />
        <canvas ref={wave} width={900} height={150} aria-hidden />
        <svg viewBox="0 0 200 112" aria-hidden>
          <path d="M14 100a86 86 0 0 1 172 0" className="arc" />
          <g ref={dish}>
            <path d="M100 100V44" className="mast" />
            <path d="M72 34q28 30 56 0M100 49V22" className="dish" />
          </g>
        </svg>
      </div>
      <div className="taut watch-taut" aria-hidden>
        <i ref={cord} data-risk>
          <u />
        </i>
      </div>
    </>
  )
}

/** One pass over the place, one plate. */
export function Photo({ s, go, calm, drive, onDone, view }: MomentProps & { view: string }) {
  const t = useT()
  const aim = VIEWS[view]
  const end = useEnd(onDone)
  const [shot, setShot] = useState<Shot | null>(null)
  const [missed, setMissed] = useState(false)
  const pic = useRef<HTMLDivElement>(null)
  const cord = useRef<HTMLElement>(null)
  const edge = FRAME / 2
  // you come from the far side of the picture
  const q = useRef({ t: 0, x: aim.x > 0.5 ? edge + 0.02 : 1 - edge - 0.02, y: aim.y > 0.5 ? edge + 0.03 : 1 - edge - 0.03, vx: 0, vy: 0, over: false, time: s.week }).current
  const shoot = () => {
    if (!go || q.over || q.t < 0.4) return
    q.over = true
    const speed = Math.hypot(q.vx, q.vy) / FRAME
    const skill = W.photoSkill((q.x - aim.x) / edge, (q.y - aim.y) / edge, speed)
    const taken = { view, x: q.x, y: q.y, blur: Math.max(0, speed - 0.12), skill }
    setShot(taken)
    audio.play('shutter')
    end(2100, skill, taken)
  }
  const hands = useHands(TOUCH ? undefined : shoot)
  drive.current = (dt) => {
    const h = hands.current
    q.time += dt
    if (!q.over) {
      const soft = (v: number) => (Math.abs(v) < 0.08 ? 0 : v)
      const [ix, iy] = h.ptr ? (TOUCH && !h.down ? [0, 0] : [soft(h.px) * 1.15, soft(h.py) * 1.15]) : [h.x, h.y]
      q.vx += (ix * 0.62 - q.vx) * Math.min(1, dt * 2.6)
      q.vy += (-iy * 0.62 - q.vy) * Math.min(1, dt * 2.6)
      const wind = go ? 0.018 : 0
      q.x = clamp(q.x + (q.vx + Math.sin(q.time * 1.3) * wind) * dt, edge, 1 - edge)
      q.y = clamp(q.y + (q.vy + Math.cos(q.time * 1.7) * wind) * dt, edge, 1 - edge)
      if (go) {
        q.t += dt
        cord.current?.style.setProperty('--v', String(clamp(1 - q.t / W.PASS_S, 0, 1)))
        if (q.t >= W.PASS_S) {
          q.over = true
          setMissed(true)
          audio.play('drop')
          end(1500, 0)
        }
      }
    }
    if (pic.current) {
      pic.current.style.setProperty('--cx', String(q.x))
      pic.current.style.setProperty('--cy', String(q.y))
    }
    return { view: 'far' }
  }
  const word: StringKey | null = missed ? 'watch.photo.late' : shot ? (shot.skill >= 60 ? 'watch.photo.good' : shot.skill >= 20 ? 'watch.photo.near' : 'watch.photo.empty') : null
  return (
    <div className="watch-photo" data-shot={!!shot || undefined} data-calm={calm || undefined}>
      {/* the world goes on past the painting */}
      <div className="watch-beyond" style={{ backgroundImage: `url(${art(`view_${view}`)})` }} />
      <div ref={pic} className="watch-ground" style={{ '--frame': FRAME, backgroundImage: `url(${art(`view_${view}`)})` } as React.CSSProperties}>
        <Living name={`view_${view}`} src={art(`view_${view}`)} fill />
      </div>
      <div className="watch-finder">
        <i />
      </div>
      <div className="taut watch-taut" aria-hidden>
        <i ref={cord} data-risk>
          <u />
        </i>
      </div>
      {word && (
        <p className="watch-word" data-bad={missed || shot!.skill < 20 || undefined} aria-live="polite">
          {t(word)}
        </p>
      )}
      {TOUCH && go && !shot && !missed && (
        <button type="button" className="watch-shutter" onPointerDown={shoot}>
          {t('watch.photo.shoot')}
        </button>
      )}
    </div>
  )
}
