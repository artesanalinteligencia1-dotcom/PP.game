import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { audio, useMusic, type MusicStage } from '../../audio/audio'
import {
  CREW_IDS,
  CRATER_R,
  airToGetHome,
  altitude,
  bagValue,
  crewSkills,
  detector,
  makeMoonWorld,
  settleMoon,
  siteQuality,
  startLander,
  startWalk,
  stepLander,
  stepWalk,
  ICE_VALUE,
  type CrewId,
  type Lander,
  type MoonResult,
  type Walker,
} from '../../engine/moon'
import { useT, type StringKey } from '../../i18n'
import { useReducedMotion } from '../../store/settings'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { loadMoonModels } from './moonModels'
import { createMoonScene } from './moonScene'
import goicochea from '../../assets/story/goicochea.webp'
import chicho from '../../assets/story/chicho.webp'
import roberto from '../../assets/story/roberto.webp'
import franchesca from '../../assets/story/franchesca.webp'
import roof from '../../assets/story/roof.webp'
import win from '../../assets/story/win.webp'
import rain from '../../assets/story/rain.webp'
import landerArt from '../../assets/story/lander.webp'
import './moon.css'

/**
 * "The Shadow": first-person prototype of a crewed mission. You choose who you are and who goes with you, land by hand,
 * walk into the dark crater and decide how much to risk. Rules in `src/engine/moon.ts`, picture in `moonScene.ts`.
 */
const FACE: Record<CrewId, string> = { goicochea, chicho, roberto, franchesca }
type Voice = 'base' | 'orbit' | 'mate'
interface Say {
  voice: Voice
  key: StringKey
  until: number
}
interface Hud {
  phase: 'land' | 'walk'
  alt: number
  fall: number
  fuel: number
  site: 'good' | 'risky' | 'bad'
  air: number
  value: number
  reading: number
  home: number
  bearing: number
  act: string | null
  work: number
  mate: Walker['mate']['state']
  mateAir: number
  mateBearing: number
  noReturn: boolean
  dark: boolean
  help: boolean
}

export default function MoonGame({ onExit }: { onExit: () => void }) {
  const t = useT()
  const [crew, setCrew] = useState<[CrewId, CrewId] | null>(null)
  const [run, setRun] = useState(0)
  const [end, setEnd] = useState<MoonResult | null>(null)
  const [models, setModels] = useState<GLTF | null>(null)
  const [broken, setBroken] = useState(false)
  // the models load while you choose who goes
  useEffect(() => {
    loadMoonModels().then(setModels, () => setBroken(true))
  }, [])
  const name = (id: CrewId) => t(`moon.crew.${id}`)
  return (
    <div className="moon">
      {!crew ? (
        <CrewPick onGo={setCrew} />
      ) : end ? (
        <Ending
          r={end}
          name={name}
          again={() => {
            setEnd(null)
            setRun(run + 1)
          }}
          change={() => {
            setEnd(null)
            setRun(run + 1)
            setCrew(null)
          }}
        />
      ) : models ? (
        <Play key={run} models={models} seed={1969 + run * 7} crew={crew} onEnd={setEnd} />
      ) : (
        <p className="moon-wait">{t(broken ? 'moon.load.fail' : 'moon.load')}</p>
      )}
      <button type="button" className="moon-exit" data-sound="back" onClick={onExit}>
        {t('moon.exit')}
      </button>
    </div>
  )
}

function CrewPick({ onGo }: { onGo: (c: [CrewId, CrewId]) => void }) {
  const t = useT()
  useMusic('home')
  const [you, setYou] = useState<CrewId | null>(null)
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
        <h1>{t('moon.title')}</h1>
        <p>{t('moon.brief')}</p>
      </header>
      <h2>{t(you ? 'moon.pick.mate' : 'moon.pick.you')}</h2>
      <div className="moon-cards">
        {CREW_IDS.map((id) => (
          <button key={id} type="button" className="moon-card" data-on={id === you ? 'you' : id === mate ? 'mate' : undefined} aria-pressed={id === you || id === mate} onClick={() => pick(id)}>
            <img src={FACE[id]} alt="" />
            {(id === you || id === mate) && <em>{t(id === you ? 'moon.pick.you.tag' : 'moon.pick.mate.tag')}</em>}
            <strong>{t(`moon.crew.${id}`)}</strong>
            <span>{t(`moon.skill.${id}`)}</span>
            <small>{t(`moon.carry.${id}`)}</small>
          </button>
        ))}
      </div>
      <footer>
        <p aria-live="polite">{mate ? t('moon.pick.warn', { name: t(`moon.crew.${mate}`) }) : '\u00a0'}</p>
        <button
          type="button"
          className="moon-go"
          disabled={!you || !mate}
          onClick={() => {
            audio.unlock()
            if (you && mate) onGo([you, mate])
          }}
        >
          {t('moon.pick.go')}
        </button>
      </footer>
    </section>
  )
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

function Play({ models, seed, crew, onEnd }: { models: GLTF; seed: number; crew: [CrewId, CrewId]; onEnd: (r: MoonResult) => void }) {
  const t = useT()
  const calm = useReducedMotion()
  const host = useRef<HTMLDivElement>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  const [say, setSay] = useState<Say | null>(null)
  const [music, setMusic] = useState<MusicStage>('flight')
  useMusic(music)
  const world = useMemo(() => makeMoonWorld(seed), [seed])
  const skills = useMemo(() => crewSkills(crew), [crew])
  const [base, orbit] = useMemo(() => CREW_IDS.filter((c) => !crew.includes(c)), [crew])
  const input = useRef({ keys: new Set<string>(), jx: 0, jy: 0, engine: false, act: false, jump: false, run: false })
  const look = useRef({ yaw: 0, pitch: 0 })
  const done = useRef(onEnd)
  done.current = onEnd

  useEffect(() => {
    const el = host.current!
    const scene = createMoonScene(el, world, models, crew, calm)
    const l: Lander = startLander(world, skills)
    let s: Walker | null = null
    let home = { x: 0, z: 0 }
    let raf = 0
    let prev = performance.now()
    let hudAt = 0
    let clock = 0
    let ending = 0
    let beat = 0
    const said = new Set<string>()
    let current: Say | null = null
    const speak = (voice: Voice, key: StringKey, seconds = 5) => {
      if (said.has(key)) return
      said.add(key)
      current = { voice, key, until: clock + seconds }
      setSay(current)
    }
    // a heart you hear when the air runs low
    let ctx: AudioContext | null = null
    const thump = (gain: number) => {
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
        // no audio device: the frost on the visor tells the same story
      }
    }
    const K = input.current
    /** automated checks play faster; always 1 for people */
    const dev = { speed: 1 }
    const key = (...names: string[]) => names.some((n) => K.keys.has(n))
    speak('base', 'moon.say.start', 6)

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      clock += dt * dev.speed
      const f = (key('KeyW', 'ArrowUp') ? 1 : 0) - (key('KeyS', 'ArrowDown') ? 1 : 0) - K.jy
      const side = (key('KeyD') ? 1 : 0) - (key('KeyA') ? 1 : 0) + K.jx
      const turn = (key('ArrowRight') ? 1 : 0) - (key('ArrowLeft') ? 1 : 0)
      if (current && clock > current.until) {
        current = null
        setSay(null)
      }
      if (!s) {
        for (let i = 0; i < dev.speed; i++) stepLander(world, l, { thrust: key('Space') || K.engine, ax: clamp(side + turn, -1, 1), az: clamp(-f, -1, 1) }, dt)
        look.current.yaw = clamp(look.current.yaw, -0.7, 0.7)
        look.current.pitch = clamp(look.current.pitch, -0.35, 0.5)
        scene.drawLanding(l, look.current, dt)
        const alt = altitude(world, l)
        if (alt < 60) speak('orbit', 'moon.say.low', 3.5)
        if (l.fuel < l.tank * 0.2) speak('base', 'moon.say.fuel', 3)
        if (l.down) {
          if (!ending) {
            ending = clock + (l.down === 'crash' ? 1.6 : 2.2)
            audio.play(l.down === 'crash' ? 'explosion' : l.down === 'hard' ? 'staging' : 'success')
            if (l.down !== 'crash') speak(l.down === 'soft' ? 'base' : 'mate', l.down === 'soft' ? 'moon.say.soft' : 'moon.say.hard', 6)
            el.dataset.hit = l.down
          } else if (clock > ending) {
            if (l.down === 'crash') return done.current(settleMoon(l, null, crew))
            s = startWalk(l, skills)
            home = { x: l.x, z: l.z }
            scene.startWalk(home)
            look.current.yaw = 0
            look.current.pitch = -0.05
            delete el.dataset.hit
            ending = 0
          }
        }
      } else {
        look.current.yaw -= turn * dt * 1.9
        look.current.pitch = clamp(look.current.pitch, -1.25, 1.1)
        const y = look.current.yaw
        let dx = -Math.sin(y) * f + Math.cos(y) * side
        let dz = -Math.cos(y) * f - Math.sin(y) * side
        const m = Math.hypot(dx, dz)
        if (m > 1) [dx, dz] = [dx / m, dz / m]
        const before = { bag: s.bag.length, mate: s.mate.state }
        const running = key('ShiftLeft', 'ShiftRight') || K.run
        for (let i = 0; i < dev.speed; i++) stepWalk(world, s, { dx, dz, run: running, jump: key('Space') || K.jump, hold: key('KeyE', 'Enter') || K.act }, home, skills, dt)
        scene.drawWalk(s, look.current, Math.min(1, m) * (running ? 1.5 : 1), dt)
        const r = Math.hypot(s.x, s.z) / CRATER_R
        const o2 = s.o2 / s.o2Max
        if (r < 1.12) speak('base', 'moon.say.rim', 5)
        if (r < 0.92) speak('orbit', 'moon.say.dark', 5.5)
        if (s.bag.length > before.bag) {
          audio.play('success')
          speak('mate', s.bag[s.bag.length - 1].kind === 'blue' ? 'moon.say.blue' : 'moon.say.first', 4.5)
        }
        if (before.mate !== s.mate.state) {
          if (s.mate.state === 'hurt') {
            audio.play('alert')
            setMusic('decision')
            speak('mate', 'moon.say.hurt', 6)
          } else if (s.mate.state === 'saved') {
            audio.play('deploy')
            setMusic('flight')
            speak('mate', 'moon.say.saved', 6)
          } else {
            setMusic('none')
            speak('base', 'moon.say.lostbase', 5)
          }
        }
        if (s.mate.state === 'hurt' && s.mate.air < 38) speak('mate', 'moon.say.hurry', 4)
        if (o2 < 0.5 && s.bag.length > 0 && s.mate.state !== 'hurt') speak('orbit', 'moon.say.half', 5)
        if (o2 < 0.27) speak('base', 'moon.say.thin', 5)
        if (o2 < 0.4 && clock > beat) {
          thump(0.25 + (0.4 - o2) * 1.3)
          beat = clock + 0.45 + o2 * 1.5
        }
        if (s.over) {
          if (!ending) {
            ending = clock + (s.over === 'home' ? 0.8 : 2.6)
            el.dataset.hit = s.over
            audio.play(s.over === 'home' ? 'liftoff' : 'failure')
          } else if (clock > ending) return done.current(settleMoon(l, s, crew))
        }
      }
      if (now - hudAt > 80) {
        hudAt = now
        const rel = (x: number, z: number) => (s ? Math.atan2(Math.sin(Math.atan2(-(x - s.x), -(z - s.z)) - look.current.yaw), Math.cos(Math.atan2(-(x - s.x), -(z - s.z)) - look.current.yaw)) : 0)
        setHud({
          phase: s ? 'walk' : 'land',
          alt: altitude(world, l),
          fall: Math.max(0, -l.vy),
          fuel: l.fuel / l.tank,
          site: siteQuality(world, l.x + l.vx * 1.5, l.z + l.vz * 1.5),
          air: s ? s.o2 / s.o2Max : 1,
          value: s ? bagValue(s.bag) : 0,
          reading: s ? detector(world, s, skills) : 0,
          home: s ? Math.hypot(home.x - s.x, home.z - s.z) : 0,
          bearing: rel(home.x, home.z),
          act: s ? s.target : null,
          work: s ? s.work : 0,
          mate: s ? s.mate.state : 'ok',
          mateAir: s ? s.mate.air : 0,
          mateBearing: rel(world.fall.x, world.fall.z),
          noReturn: s ? s.o2 < airToGetHome(world, s, home) * 1.05 : false,
          dark: s ? Math.hypot(s.x, s.z) < CRATER_R * 0.9 : false,
          help: s ? s.t < 14 : l.t < 14,
        })
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__moon = { world, lander: l, walker: () => s, look: look.current, input: K, dev }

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
      const locked = document.pointerLockElement === canvas
      if (!locked && !drag) return
      const k = e.pointerType === 'touch' ? 0.006 : 0.0024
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
      void ctx?.close()
      scene.dispose()
    }
  }, [world, skills, crew, calm, models])

  const who = say ? (say.voice === 'mate' ? crew[1] : say.voice === 'base' ? base : orbit) : null
  const actText = (h: Hud) => {
    if (!h.act) return null
    if (h.act === 'mate') return t('moon.act.mate')
    if (h.act === 'home') return h.mate === 'hurt' ? t('moon.act.home.leave', { name: t(`moon.crew.${crew[1]}`) }) : t('moon.act.home')
    const ice = world.ice.find((i) => `ice${i.id}` === h.act)
    return ice ? t('moon.act.ice', { v: ICE_VALUE[ice.kind] }) : null
  }
  const act = hud ? actText(hud) : null
  return (
    <div className="moon-play" data-phase={hud?.phase} data-dark={hud?.dark || undefined} style={{ '--air': hud?.air ?? 1 } as React.CSSProperties}>
      <div ref={host} className="moon-canvas" />
      <div className="moon-visor" aria-hidden />
      <div className="moon-frost" aria-hidden />
      {hud?.phase === 'land' && (
        <div className="moon-dash">
          <Dial label={t('moon.hud.alt')} value={`${Math.max(0, Math.round(hud.alt))}`} unit="m" />
          <Dial label={t('moon.hud.fall')} value={hud.fall.toFixed(1)} unit="m/s" tone={hud.alt < 45 && hud.fall > 5 ? 'bad' : hud.fall < 2.6 ? 'good' : undefined} />
          <div className="moon-fuel" data-low={hud.fuel < 0.25 || undefined}>
            <span>{t('moon.hud.fuel')}</span>
            <i style={{ transform: `scaleX(${hud.fuel})` }} />
          </div>
          <strong className="moon-site" data-q={hud.site}>
            {t(`moon.site.${hud.site}`)}
          </strong>
        </div>
      )}
      {hud?.phase === 'walk' && (
        <>
          <div className="moon-air" data-low={hud.air < 0.3 || undefined}>
            <svg viewBox="0 0 120 120" aria-hidden>
              <circle cx="60" cy="60" r="50" pathLength="100" />
              <circle cx="60" cy="60" r="50" pathLength="100" strokeDasharray={`${hud.air * 100} 100`} />
            </svg>
            <b>{Math.round(hud.air * 100)}</b>
            <span>{t('moon.hud.air')}</span>
          </div>
          <div className="moon-bet" data-on={hud.value > 0 || undefined}>
            <span>{t('moon.hud.now')}</span>
            <b>{hud.value > 0 ? `+$${hud.value} M` : t('moon.hud.nothing')}</b>
            {hud.noReturn && <em>{t('moon.hud.noreturn')}</em>}
          </div>
          <div className="moon-detector">
            <span>{t('moon.hud.detector')}</span>
            <div>
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} data-on={hud.reading * 10 > i || undefined} />
              ))}
            </div>
          </div>
          <Marker bearing={hud.bearing} label={`${t('moon.hud.ship')} ${Math.round(hud.home)} m`} kind="ship" />
          {hud.mate === 'hurt' && <Marker bearing={hud.mateBearing} label={t('moon.hud.mate', { name: t(`moon.crew.${crew[1]}`), s: Math.ceil(hud.mateAir) })} kind="mate" />}
          {act && (
            <div className="moon-act" data-kind={hud.act === 'home' && hud.mate === 'hurt' ? 'leave' : undefined}>
              <i style={{ transform: `scaleX(${hud.work})` }} />
              <span>{act}</span>
            </div>
          )}
        </>
      )}
      {say && who && (say.voice === 'mate' || !hud?.dark || say.key === 'moon.say.dark') && (
        <div className="moon-radio" key={say.key} data-voice={say.voice}>
          <img src={FACE[who]} alt="" />
          <p>
            <small>
              {t(`moon.crew.${who}`)} · {t(`moon.radio.${say.voice}`)}
            </small>
            {t(say.key)}
          </p>
        </div>
      )}
      {hud?.help && <p className="moon-help">{t(hud.phase === 'land' ? 'moon.help.land' : 'moon.help.walk')}</p>}
      <Touch input={input.current} phase={hud?.phase ?? 'land'} />
    </div>
  )
}

function Dial({ label, value, unit, tone }: { label: string; value: string; unit: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="moon-dial" data-tone={tone}>
      <span>{label}</span>
      <b>
        {value}
        <small>{unit}</small>
      </b>
    </div>
  )
}

/** Where to look for the ship (or the person who fell): slides along the top of the visor. */
function Marker({ bearing, label, kind }: { bearing: number; label: string; kind: 'ship' | 'mate' }) {
  const x = clamp(-bearing / 0.62, -1, 1)
  return (
    <div className="moon-marker" data-kind={kind} style={{ left: `${50 + x * 30}%` }}>
      <span>{x <= -1 ? '◀ ' : ''}{label}{x >= 1 ? ' ▶' : ''}</span>
    </div>
  )
}

type Input = { jx: number; jy: number; engine: boolean; act: boolean; jump: boolean; run: boolean }
function Touch({ input, phase }: { input: Input; phase: 'land' | 'walk' }) {
  const t = useT()
  const pad = useRef<HTMLDivElement>(null)
  const stick = useCallback(
    (e: React.PointerEvent, on: boolean) => {
      const r = pad.current!.getBoundingClientRect()
      if (on) pad.current!.setPointerCapture(e.pointerId)
      input.jx = on ? clamp(((e.clientX - r.left) / r.width - 0.5) * 2.4, -1, 1) : 0
      input.jy = on ? clamp(((e.clientY - r.top) / r.height - 0.5) * 2.4, -1, 1) : 0
      pad.current!.style.setProperty('--jx', `${input.jx * 30}px`)
      pad.current!.style.setProperty('--jy', `${input.jy * 30}px`)
    },
    [input],
  )
  const hold = (k: 'engine' | 'act' | 'jump' | 'run') => ({
    onPointerDown: () => (input[k] = true),
    onPointerUp: () => (input[k] = false),
    onPointerLeave: () => (input[k] = false),
  })
  return (
    <div className="moon-touch">
      <div ref={pad} className="moon-stick" onPointerDown={(e) => stick(e, true)} onPointerMove={(e) => e.buttons > 0 && stick(e, true)} onPointerUp={(e) => stick(e, false)} onPointerCancel={(e) => stick(e, false)} />
      <div className="moon-buttons">
        {phase === 'land' ? (
          <button type="button" className="big" {...hold('engine')}>
            {t('moon.btn.engine')}
          </button>
        ) : (
          <>
            <button type="button" {...hold('run')}>
              {t('moon.btn.run')}
            </button>
            <button type="button" {...hold('jump')}>
              {t('moon.btn.jump')}
            </button>
            <button type="button" className="big" {...hold('act')}>
              {t('moon.btn.act')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function Ending({ r, name, again, change }: { r: MoonResult; name: (id: CrewId) => string; again: () => void; change: () => void }) {
  const t = useT()
  useMusic(r.ending === 'triumph' ? 'results' : 'failure')
  const art = r.ending === 'triumph' ? win : r.ending === 'empty' ? landerArt : rain
  return (
    <section className="moon-end" data-ending={r.ending} style={{ backgroundImage: `url(${art})` }}>
      <div>
        {r.stars > 0 && (
          <p className="moon-stars" aria-label={`${r.stars}/3`}>
            {[1, 2, 3].map((n) => (
              <i key={n} data-on={n <= r.stars || undefined}>
                ★
              </i>
            ))}
          </p>
        )}
        <h1>{t(`moon.end.${r.ending}`)}</h1>
        <p>{t(`moon.end.${r.ending}.text`, { v: r.valueM, name: r.hurt ? name(r.hurt) : '' })}</p>
        <small>{t(r.ending === 'crash' ? 'moon.end.real.land' : 'moon.end.real.ice')}</small>
        <nav>
          <button type="button" className="moon-go" onClick={again}>
            {t('moon.end.again')}
          </button>
          <button type="button" className="moon-alt" onClick={change}>
            {t('moon.end.crew')}
          </button>
        </nav>
      </div>
    </section>
  )
}
