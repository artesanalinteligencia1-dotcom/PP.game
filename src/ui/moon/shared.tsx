import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { audio, useMusic } from '../../audio/audio'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import { useT } from '../../i18n'
import { loadMoonModels } from './moonModels'
import { useCareer } from './career'
import { FACE } from './faces'
import { Ink, useDread } from './quipu'
import roof from '../../assets/story/roof.webp'

// What the crewed, first-person scenes share: who goes, where to look, touch controls, the heart you hear.

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

/** Who will not fly again: the lamp is out, and the thread to you is cut. */
export function Fallen({ id }: { id: CrewId }) {
  const t = useT()
  return (
    <div className="moon-fallen">
      <figure>
        <img src={FACE[id]} alt="" />
      </figure>
      <figcaption>
        <strong>{t(`moon.crew.${id}`)}</strong>
        {t(`moon.carry.${id}`)}
      </figcaption>
      <svg viewBox="0 0 200 60" className="moon-tie" style={{ height: 'auto' }} aria-hidden>
        <g>
          {['edge', 'body', 'twist'].map((c) => (
            <path key={c} className={c} d="M-40 6C10 4 40 8 66 26M66 26L78 24M66 26L76 32M66 26L70 38M118 30L106 25M118 30L105 34M118 30L112 42M118 30C140 40 170 30 196 14" />
          ))}
        </g>
      </svg>
    </div>
  )
}

/** Same test as the CSS that shows the touch buttons. */
export const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

/** t() for prompts that name a control: the key on a keyboard, the button you can see on a phone. */
export function usePrompt() {
  const t = useT()
  return (text: Parameters<typeof t>[0], params?: Parameters<typeof t>[1], key = 'E', button: Parameters<typeof t>[0] = 'moon.btn.act') =>
    t(text, { ...params, key: TOUCH ? t(button).toUpperCase() : key })
}

/** The models load while the player reads and chooses. */
export function useModels() {
  const [models, setModels] = useState<GLTF | null>(null)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    loadMoonModels().then(setModels, () => setBroken(true))
  }, [])
  return { models, broken }
}

/** Two soft beats, louder with fear. Silent without an audio device or when the game is muted. */
export function heart() {
  let ctx: AudioContext | null = null
  return {
    beat(gain: number) {
      if (audio.muted) return
      try {
        ctx ??= new AudioContext()
        for (const at of [0, 0.17]) {
          const o = ctx.createOscillator()
          const g = ctx.createGain()
          const t0 = ctx.currentTime + at
          o.frequency.setValueAtTime(68, t0)
          o.frequency.exponentialRampToValueAtTime(38, t0 + 0.12)
          g.gain.setValueAtTime(gain * (at ? 0.6 : 1) * audio.volumes.fx, t0)
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18)
          o.connect(g).connect(ctx.destination)
          o.start(t0)
          o.stop(t0 + 0.2)
        }
      } catch {
        // no audio device: the picture tells the same story
      }
    },
    stop: () => void ctx?.close(),
  }
}

/** The red thread between the two who go. */
function Tie({ from, to }: { from: number; to: number }) {
  const x = (i: number) => 125 + i * 250
  const [a, b] = [x(from), x(to)]
  const sag = 26 + Math.abs(to - from) * 7
  const d = `M${a} 6C${a + (b - a) * 0.25} ${sag} ${a + (b - a) * 0.75} ${sag + 10} ${b} 6`
  return (
    <svg key={d} className="moon-tie" viewBox="0 0 1000 62" preserveAspectRatio="none" aria-hidden>
      <g>
        {['edge', 'body', 'twist'].map((c) => (
          <path key={c} className={c} d={d} />
        ))}
      </g>
    </svg>
  )
}

/** Who goes. `extra` = one more decision before leaving; the button waits until it is made. */
export function CrewPick({ title, brief, skill, go, extra, ready = true, safe, onGo }: { title: string; brief: string; skill: 'moon.skill' | 'lift.skill' | 'thread.skill' | 'station.skill'; go: string; extra?: ReactNode; ready?: boolean; /** the escape tower works: what is at risk is the ship, not a person */ safe?: boolean; onGo: (c: [CrewId, CrewId]) => void }) {
  const t = useT()
  const trip = useCareer()
  useMusic('none')
  useDread(1)
  const [you, setYou] = useState<CrewId | null>(trip?.you ?? null)
  const [mate, setMate] = useState<CrewId | null>(null)
  const pick = (id: CrewId) => {
    if (id === you) {
      setYou(null)
      setMate(null)
    } else if (id === mate) setMate(null)
    else if (!you) setYou(id)
    else setMate(id)
  }
  return (
    <section className="moon-pick" style={{ backgroundImage: `url(${roof})` }}>
      <header>
        <h1>{title}</h1>
        <p>{brief}</p>
      </header>
      <Ink />
      <h2>{t(mate ? (safe ? 'lift.pick.thread' : 'moon.pick.cords') : you ? 'moon.pick.mate' : 'moon.pick.you')}</h2>
      <div className="moon-cards">
        {CREW_IDS.map((id) => (
          <button key={id} type="button" className="moon-card" disabled={!!trip?.out[id]} data-on={id === you ? 'you' : id === mate ? 'mate' : undefined} aria-pressed={id === you || id === mate} onClick={() => pick(id)}>
            <figure>
              <img src={FACE[id]} alt="" />
            </figure>
            {(id === you || id === mate) && <em>{t(id === you ? 'moon.pick.you.tag' : 'moon.pick.mate.tag')}</em>}
            <strong>{t(`moon.crew.${id}`)}</strong>
            {trip?.out[id] ? (
              <span className="moon-out">{t('career.pick.out')}</span>
            ) : (
              <>
                <span>{t(`${skill}.${id}`)}</span>
                <small>{t(`moon.carry.${id}`)}</small>
              </>
            )}
          </button>
        ))}
        {you && mate && <Tie from={CREW_IDS.indexOf(you)} to={CREW_IDS.indexOf(mate)} />}
      </div>
      {extra}
      <footer>
        <p aria-live="polite">{!mate ? '\u00a0' : safe ? t(trip ? 'lift.pick.pay' : 'lift.pick.safe', { cost: trip?.costM ?? 0 }) : trip ? t('career.pick.pay', { cost: trip.costM, name: t(`moon.crew.${mate}`) }) : t('moon.pick.warn', { name: t(`moon.crew.${mate}`) })}</p>
        <button
          type="button"
          className="moon-go"
          disabled={!you || !mate || !ready}
          onClick={() => {
            audio.unlock()
            if (!you || !mate) return
            trip?.depart([you, mate])
            onGo([you, mate])
          }}
        >
          {go}
        </button>
      </footer>
    </section>
  )
}

/** Where to look for the ship (or the person who fell): slides along the top of the visor. */
export function Marker({ bearing, label, kind }: { bearing: number; label: string; kind: 'ship' | 'mate' }) {
  const x = clamp(-bearing / 0.62, -1, 1)
  return (
    <div className="moon-marker" data-kind={kind} style={{ left: `${50 + x * 30}%` }}>
      <span>{x <= -1 ? '◀ ' : ''}{label}{x >= 1 ? ' ▶' : ''}</span>
    </div>
  )
}


/** Left thumb: stick. Right thumb: the buttons of the moment. */
export function Touch({ stick, buttons }: { stick: (x: number, y: number) => void; buttons: { label: string; big?: boolean; hold: (on: boolean) => void }[] }) {
  const pad = useRef<HTMLDivElement>(null)
  const move = useCallback(
    (e: React.PointerEvent, on: boolean) => {
      const el = pad.current!
      const r = el.getBoundingClientRect()
      if (on) el.setPointerCapture(e.pointerId)
      const x = on ? clamp(((e.clientX - r.left) / r.width - 0.5) * 2.4, -1, 1) : 0
      const y = on ? clamp(((e.clientY - r.top) / r.height - 0.5) * 2.4, -1, 1) : 0
      stick(x, y)
      el.style.setProperty('--jx', `${x * 30}px`)
      el.style.setProperty('--jy', `${y * 30}px`)
    },
    [stick],
  )
  return (
    <div className="moon-touch">
      <Ink />
      <div ref={pad} className="moon-stick" onPointerDown={(e) => move(e, true)} onPointerMove={(e) => e.buttons > 0 && move(e, true)} onPointerUp={(e) => move(e, false)} onPointerCancel={(e) => move(e, false)} />
      <div className="moon-buttons">
        {buttons.map((b) => (
          <button key={b.label} type="button" className={b.big ? 'big' : undefined} onPointerDown={() => b.hold(true)} onPointerUp={() => b.hold(false)} onPointerLeave={() => b.hold(false)}>
            {b.label}
          </button>
        ))}
      </div>
    </div>
  )
}
