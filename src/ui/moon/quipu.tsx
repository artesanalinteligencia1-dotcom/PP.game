import { useEffect, type ReactNode } from 'react'
import { audio } from '../../audio/audio'
import { useT, type StringKey } from '../../i18n'
import type { CrewId } from '../../engine/moon'
import { Bill, useCareer } from './career'
import { FACE } from './faces'
import { Fallen, TOUCH, clamp } from './shared'

/**
 * The interface of the crewed scenes speaks in quipu, the knotted cords of the Andes that nobody can fully read any more:
 * what you have left is a cord that burns from its tip, an action is a loop you pull tight, a person is the other end of
 * a red thread. No boxes. The cords themselves are drawn by `art/ui/cords.py`.
 */

const LEN = 150
/** One hanging cord: its path, and the diagonal strands that make it look twisted. */
function strand(seed: number) {
  const at = (y: number) => 20 + 2.6 * Math.sin(y / 24 + seed) + 1.1 * Math.sin(y / 9 + seed * 2.3)
  let d = `M${at(0).toFixed(1)} 0`
  let twist = ''
  for (let y = 4; y <= LEN; y += 4) d += `L${at(y).toFixed(1)} ${y}`
  for (let y = 5; y < LEN; y += 6) twist += `M${(at(y) - 3).toFixed(1)} ${y + 2.6}L${(at(y) + 3).toFixed(1)} ${y - 2.6}`
  return { d, twist, at }
}
const SHAPES = [0.4, 2.1, 3.7, 5.2, 6.6].map(strand)
const KNOTS = [0.2, 0.4, 0.6, 0.8, 0.985]

export interface Strand {
  id: string
  label: string
  /** 0–1 of cord left (or, with `grow`, knotted so far) */
  value: number
  dye?: 'cotton' | 'gold' | 'red' | 'blue'
  read?: ReactNode
  low?: boolean
  /** this one is good news as it gets longer: it does not burn */
  grow?: boolean
}

export function Quipu({ strands }: { strands: Strand[] }) {
  return (
    <div className="quipu">
      {strands.map((c, n) => {
        const { d, twist, at } = SHAPES[n % SHAPES.length]
        const v = clamp(c.value, 0, 1)
        const y = v * LEN
        const clip = `quipu-${c.id}`
        return (
          <div key={c.id} className="quipu-cord" data-dye={c.low ? 'red' : (c.dye ?? 'cotton')} data-low={c.low || undefined} role="meter" aria-label={c.label} aria-valuenow={Math.round(v * 100)}>
            <svg viewBox={`0 0 40 ${LEN + 12}`} aria-hidden>
              <clipPath id={clip}>
                <rect x="0" y="-4" width="40" height={y + 4} />
              </clipPath>
              <path d={d} className="ash" />
              <g clipPath={`url(#${clip})`}>
                <path d={d} className="edge" />
                <path d={d} className="body" />
                <path d={twist} className="twist" />
                {KNOTS.map((k) => (
                  <g key={k} transform={`translate(${at(k * LEN)} ${k * LEN}) rotate(${k * 90 - 40})`}>
                    <ellipse rx="7.5" ry="4.6" className="knot" />
                    <path d="M-5 -2.4C-1 -4 3 -1 5 2.6M-4 2.8C-1 .6 1 .2 4 -2.6" className="twist" />
                  </g>
                ))}
              </g>
              {!c.grow && v > 0.004 && v < 0.996 && (
                <g className="ember" transform={`translate(${at(y)} ${y})`}>
                  <circle r="11" />
                  <circle r="3.4" />
                </g>
              )}
            </svg>
            {c.read !== undefined && <b style={{ top: `${(clamp(v, 0.1, 0.8) * LEN * 100) / (LEN + 12)}%` }}>{c.read}</b>}
            <span>{c.label}</span>
          </div>
        )
      })}
    </div>
  )
}

/** A cord stretched to breaking: it frays from both ends towards the middle. */
export function Taut({ label, read, value, dye = 'gold', over, note, risk }: { label: string; read?: ReactNode; value: number; dye?: 'gold' | 'blue' | 'red'; over?: boolean; note?: string; risk?: number }) {
  return (
    <div className="taut" data-dye={over ? 'red' : dye} data-over={over || undefined}>
      <p>
        {label} {read !== undefined && <b>{read}</b>}
      </p>
      <i style={{ '--v': clamp(value, 0, 1), '--risk': risk } as React.CSSProperties} data-risk={risk !== undefined || undefined}>
        <u />
      </i>
      {note && <small>{note}</small>}
    </div>
  )
}

/** What your hands can do now: hold, and the loop closes around it. */
export function Act({ text, progress, leave, letter = 'E' }: { text: string; progress: number; leave?: boolean; letter?: string }) {
  const t = useT()
  const p = clamp(progress, 0, 1)
  return (
    <div className="act" data-leave={leave || undefined}>
      <svg viewBox="0 0 84 84" aria-hidden>
        <mask id="act-loop">
          <circle cx="42" cy="42" r="32" pathLength="100" strokeDasharray={`${p * 100} 100`} transform="rotate(115 42 42)" stroke="#fff" strokeWidth="14" fill="none" />
        </mask>
        <circle cx="42" cy="42" r="32" className="slack" />
        <g mask="url(#act-loop)">
          <circle cx="42" cy="42" r="32" className="edge" />
          <circle cx="42" cy="42" r="32" className="body" />
          <circle cx="42" cy="42" r="32" className="twist" pathLength="96" strokeDasharray="1.1 2.9" />
        </g>
      </svg>
      <kbd>{TOUCH ? '' : letter}</kbd>
      <p>
        <small>{t('moon.hold', { key: TOUCH ? t('moon.btn.act') : '' }).trim()}</small>
        {text}
      </p>
    </div>
  )
}

/** A voice on the radio. Nobody (`who` null) = the fifth voice: it uses the face of the person beside you, in negative. */
export function Radio({ who, stranger, borrowed, place, voice, children }: { who: CrewId | null; stranger?: string; borrowed: CrewId; place: string; voice: string; children: ReactNode }) {
  const t = useT()
  return (
    <div className="radio" data-voice={voice}>
      <figure>
        {stranger ? (
          // a helmet with frost on it: you do not know this face yet
          <svg viewBox="0 0 100 106" aria-hidden>
            <path d="M14 106c2-16 12-22 22-25a36 38 0 1 1 28 0c10 3 20 9 22 25z" className="shell" />
            <ellipse cx="50" cy="46" rx="26" ry="25" className="glass" />
            <path d="M27 38c6-14 20-19 32-14M70 62c-5 6-11 9-18 9M26 56l7-4m-5 12 8-7m36-22-8 4m5-13-8 7" className="rime" />
          </svg>
        ) : (
          <img src={FACE[who ?? borrowed]} alt="" />
        )}
      </figure>
      <p>
        <small>{stranger ? `${stranger}, ${place}` : who ? `${t(`moon.crew.${who}`)}, ${place}` : t('moon.fifth')}</small>
        {children}
      </p>
    </div>
  )
}

export function EndPage({ onBack, ending, art, fallen, stars, title, text, real, heard, children }: { onBack: () => void; ending: string; art: string; fallen: CrewId | null; stars: number; title: string; text: string; real: StringKey; heard?: StringKey; children: ReactNode }) {
  const t = useT()
  const trip = useCareer()
  return (
    <section className="moon-end" data-ending={ending} data-fallen={!!fallen || undefined} data-bill={!!trip || undefined} style={{ backgroundImage: `url(${art})` }}>
      <Ink />
      {fallen && <Fallen id={fallen} />}
      <div>
        {stars > 0 && (
          <p className="moon-knots" aria-label={t('moon.knots', { n: stars })}>
            {[1, 2, 3].map((n) => (
              <i key={n} data-on={n <= stars || undefined} />
            ))}
          </p>
        )}
        <h1>{title}</h1>
        <p>{text}</p>
        <small>{t(real)}</small>
        {heard && <small className="moon-heard">{t(heard)}</small>}
        {trip?.bill && <Bill bill={trip.bill} />}
        {trip ? (
          // no second try in the career
          <nav>
            <button type="button" className="moon-go" onClick={onBack}>
              {t('career.back')}
            </button>
          </nav>
        ) : (
          <nav>{children}</nav>
        )}
      </div>
    </section>
  )
}

/** Rough ink: letters printed with a worn block. One filter for everything that does not change every frame. */
export function Ink() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <filter id="ink" x="-4%" y="-8%" width="108%" height="116%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035 0.06" numOctaves="3" seed="4" result="wave" />
        <feDisplacementMap in="SourceGraphic" in2="wave" scale="4" xChannelSelector="R" yChannelSelector="G" result="bent" />
        <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="9" result="grain" />
        <feColorMatrix in="grain" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 5.25" result="holes" />
        <feComposite in="bent" in2="holes" operator="in" />
      </filter>
    </svg>
  )
}

/**
 * The room tone of fear: two low notes almost in tune, never rising, and now and then the crackle of a radio with nobody
 * on it. Also the knocks. Silent when the game is muted.
 */
export function dread() {
  let ctx: AudioContext | null = null
  let out: GainNode | null = null
  const open = () => {
    if (audio.muted) return null
    ctx ??= new AudioContext()
    return ctx
  }
  return {
    hum(level: number) {
      try {
        const c = open()
        if (!c) return out?.gain.setTargetAtTime(0, ctx!.currentTime, 0.2)
        if (!out) {
          out = c.createGain()
          out.gain.value = 0
          out.connect(c.destination)
          for (const [hz, g] of [
            [55, 0.5],
            [56.3, 0.5],
            [82.7, 0.16],
          ]) {
            const o = c.createOscillator()
            const v = c.createGain()
            o.frequency.value = hz
            v.gain.value = g
            o.connect(v).connect(out)
            o.start()
          }
        }
        out.gain.setTargetAtTime(level * 0.16 * audio.volumes.fx, c.currentTime, 0.8)
      } catch {
        // no audio device
      }
    },
    /** dry clicks, as if someone were about to speak */
    crackle(seconds = 0.7) {
      try {
        const c = open()
        if (!c) return
        for (let at = 0; at < seconds; at += 0.02 + Math.random() * 0.09) {
          const o = c.createOscillator()
          const g = c.createGain()
          const t0 = c.currentTime + at
          o.type = 'square'
          o.frequency.value = 900 + Math.random() * 1900
          g.gain.setValueAtTime(0.03 * Math.random() * audio.volumes.fx, t0)
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.006)
          o.connect(g).connect(c.destination)
          o.start(t0)
          o.stop(t0 + 0.008)
        }
      } catch {
        // no audio device
      }
    },
    /** someone knocks on the hull, from outside */
    knock(times = 3, every = 0.55) {
      audio.schedule(Array.from({ length: times }, (_, i) => ({ at: i * every, sfx: 'knock' as const })))
    },
    stop: () => void ctx?.close().catch(() => {}),
  }
}

/** The hum of a screen where nothing moves. */
export function useDread(level: number) {
  useEffect(() => {
    const d = dread()
    d.hum(level)
    const id = window.setInterval(() => d.hum(level), 1500)
    return () => {
      window.clearInterval(id)
      d.stop()
    }
  }, [level])
}
