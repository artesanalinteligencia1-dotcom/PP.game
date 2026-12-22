import { useEffect, useMemo, useRef, useState } from 'react'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { audio, useMusic, type MusicStage } from '../../audio/audio'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import {
  DAY_S,
  HATCH,
  LATCH,
  LINE_M,
  MEMORY,
  MEMORY_VALUE,
  STRAP,
  WING_S,
  dist3,
  makeThreadWorld,
  mateReach,
  restFrame,
  settleThread,
  startThread,
  stepThread,
  sunLeft,
  threadSkills,
  threadValue,
  type P3,
  type ThreadResult,
  type Walk3,
} from '../../engine/thread'
import { useT, type StringKey } from '../../i18n'
import { useReducedMotion } from '../../store/settings'
import { CrewPick, FACE, Fallen, Touch, clamp, heart, useModels, usePrompt } from './shared'
import { createThreadScene, type Pin, type ThreadScene } from './threadScene'
import win from '../../assets/story/win.webp'
import rain from '../../assets/story/rain.webp'
import './moon.css'

/** "The Thread": free the satellite's jammed wing by hand, and decide who or what you go after when it springs open. */
export default function SpacewalkMission({ onExit }: { onExit: () => void }) {
  const t = useT()
  const { models, broken } = useModels()
  const [crew, setCrew] = useState<[CrewId, CrewId] | null>(null)
  const [run, setRun] = useState(0)
  const [end, setEnd] = useState<ThreadResult | null>(null)
  // every walk is different; ?seed=… repeats one
  const seed = useMemo(() => {
    const fixed = new URLSearchParams(window.location.search).get('seed')
    return fixed ? Number(fixed) || 1 : 1 + Math.floor(Math.random() * 1e6 + run)
  }, [run])
  const again = (change: boolean) => {
    setEnd(null)
    setRun(run + 1)
    if (change) setCrew(null)
  }
  return (
    <div className="moon">
      {!crew ? (
        <CrewPick title={t('thread.title')} brief={t('thread.brief')} skill="thread.skill" go={t('thread.go')} onGo={setCrew} />
      ) : end ? (
        <Ending r={end} mate={crew[1]} again={again} />
      ) : models ? (
        <Play key={run} models={models} seed={seed} crew={crew} onEnd={setEnd} />
      ) : (
        <p className="moon-wait">{t(broken ? 'moon.load.fail' : 'moon.load')}</p>
      )}
      <button type="button" className="moon-exit" data-sound="back" onClick={onExit}>
        {t('moon.exit')}
      </button>
    </div>
  )
}

function Ending({ r, mate, again }: { r: ThreadResult; mate: CrewId; again: (change: boolean) => void }) {
  const t = useT()
  const good = !r.hurt && (r.ending === 'triumph' || r.ending === 'human')
  useMusic(good ? 'results' : 'failure')
  const name = t(`moon.crew.${mate}`)
  const cold = !!r.hurt && (r.ending === 'triumph' || r.ending === 'human')
  const real: StringKey = r.ending === 'adrift' ? 'thread.end.real.free' : good ? 'thread.end.real.skylab' : 'thread.end.real.hubble'
  return (
    <section className="moon-end" data-ending={r.ending} data-fallen={!!r.hurt || undefined} style={{ backgroundImage: `url(${good ? win : rain})` }}>
      {r.hurt && <Fallen id={r.hurt} />}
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
        <h1>{t(`thread.end.${r.ending}`, { name })}</h1>
        <p>
          {r.valueM > 0 && `${t('thread.end.money', { v: r.valueM })} `}
          {t(cold ? 'thread.end.cold' : `thread.end.${r.ending}.text`, { name })}
        </p>
        <small>{t(real)}</small>
        <nav>
          <button type="button" className="moon-go" onClick={() => again(false)}>
            {t('moon.end.again')}
          </button>
          <button type="button" className="moon-alt" onClick={() => again(true)}>
            {t('moon.end.crew')}
          </button>
        </nav>
      </div>
    </section>
  )
}

/** The valves of the jet pack, felt through the suit: a dry knock for each push (outside there is no sound). */
function valves() {
  let ctx: AudioContext | null = null
  return {
    knock(gain: number, hz: number) {
      if (audio.muted) return
      try {
        ctx ??= new AudioContext()
        const o = ctx.createOscillator()
        const g = ctx.createGain()
        const t0 = ctx.currentTime
        o.type = 'triangle'
        o.frequency.setValueAtTime(hz, t0)
        o.frequency.exponentialRampToValueAtTime(hz * 0.5, t0 + 0.04)
        g.gain.setValueAtTime(gain * audio.volumes.fx, t0)
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.05)
        o.connect(g).connect(ctx.destination)
        o.start(t0)
        o.stop(t0 + 0.06)
      } catch {
        // no audio device
      }
    },
    stop: () => void ctx?.close(),
  }
}

type Voice = 'base' | 'mate'
interface Say {
  voice: Voice
  key: StringKey
  until: number
}
interface Mark {
  id: string
  kind: 'ship' | 'job' | 'mate' | 'prize'
  label: string
  metres: number
  pin: Pin
}
interface Hud {
  s: Walk3
  marks: Mark[]
  /** where you are really going, seen from what the brake holds you against */
  way: { pin: Pin; speed: number; fast: boolean } | null
  let: number
  fastCatch: boolean
}
const LET_GO_S = 0.6

function Play({ models, seed, crew, onEnd }: { models: GLTF; seed: number; crew: [CrewId, CrewId]; onEnd: (r: ThreadResult) => void }) {
  const t = useT()
  const prompt = usePrompt()
  const calm = useReducedMotion()
  const host = useRef<HTMLDivElement>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  const [say, setSay] = useState<Say | null>(null)
  const [music, setMusic] = useState<MusicStage>('none')
  useMusic(music)
  const skills = useMemo(() => threadSkills(crew), [crew])
  const base = useMemo(() => CREW_IDS.find((c) => !crew.includes(c))!, [crew])
  const name = t(`moon.crew.${crew[1]}`)
  const input = useRef({ keys: new Set<string>(), jx: 0, jy: 0, brake: false, act: false, free: false })
  const words = useRef({ t, name })
  words.current = { t, name }
  const done = useRef(onEnd)
  done.current = onEnd

  useEffect(() => {
    const el = host.current!
    const scene: ThreadScene = createThreadScene(el, models, crew, seed, calm)
    const world = makeThreadWorld(seed)
    const s = startThread(skills)
    const look = { yaw: 0, pitch: 0 }
    const pulse = heart()
    const jets = valves()
    let raf = 0
    let prev = performance.now()
    let hudAt = 0
    let clock = 0
    let ending = 0
    let beat = 0
    let push = 0
    let freeing = 0
    let sinceOpen = false
    const said = new Set<string>()
    let queue: Say[] = []
    let current: Say | null = null
    const speak = (voice: Voice, key: StringKey, seconds = 4, now = false) => {
      if (said.has(key)) return
      said.add(key)
      const line = { voice, key, until: seconds }
      if (now) {
        queue = [line]
        current = null
      } else queue.push(line)
    }
    const K = input.current
    const key = (...n: string[]) => n.some((k) => K.keys.has(k))
    /** automated checks play faster; always 1 for people */
    const dev = { speed: 1 }
    const brakeRest = () => restFrame(s, look.yaw, look.pitch)

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      clock += dt * dev.speed
      const x = clamp((key('KeyD') ? 1 : 0) - (key('KeyA') ? 1 : 0) + K.jx, -1, 1)
      const y = clamp((key('KeyW') ? 1 : 0) - (key('KeyS') ? 1 : 0) - K.jy, -1, 1)
      look.yaw += ((key('ArrowLeft') ? 1 : 0) - (key('ArrowRight') ? 1 : 0)) * dt * 1.7
      look.pitch = clamp(look.pitch + ((key('ArrowUp') ? 1 : 0) - (key('ArrowDown') ? 1 : 0)) * dt * 1.4, -1.45, 1.45)
      const brake = key('Space') || K.brake
      const act = key('KeyE', 'Enter') || K.act
      freeing = s.clipped && (key('KeyF') || K.free) ? freeing + dt : 0
      const was = { open: s.open, latched: s.latched, memory: s.memory, dead: s.dead, mate: s.mate.state, clipped: s.clipped, gas: s.gas, over: s.over, knock: s.knock, t: s.t }
      for (let i = 0; i < dev.speed; i++) stepThread(world, s, { x, y, yaw: look.yaw, pitch: look.pitch, brake, act, unclip: freeing > LET_GO_S }, skills, dt)
      scene.draw(s, look, { x, y, brake }, dt)

      // ---- what is felt and heard
      if (!s.over && s.gas > 0 && s.work === 0 && (brake ? s.gas < was.gas : Math.hypot(x, y) > 0.1) && clock > push) {
        push = clock + (brake ? 0.1 : 0.16)
        jets.knock(brake ? 0.1 : 0.14, brake ? 150 : 105)
      }
      if (s.knock > was.knock + 0.2 && s.open === was.open) audio.play('staging')
      speak('base', 'thread.say.out', 4.5)
      speak('mate', 'thread.say.mate', 5)
      speak('base', 'thread.say.sun', 4.5)
      if (s.target === 'strap') speak('mate', 'thread.say.cut', 3, true)
      if (was.open === null && s.open !== null) {
        audio.play('explosion')
        audio.play('alert')
        setMusic('decision')
        el.dataset.hit = 'spring'
        speak('mate', 'thread.say.gone', 3.6, true)
        speak('base', 'thread.say.loose', 4.2)
        speak('mate', 'thread.say.spin', 3.4)
      }
      if (!sinceOpen && (s.open ?? 0) > 1.5) {
        sinceOpen = true
        el.dataset.hit = ''
      }
      if (!was.latched && s.latched) {
        audio.play('success')
        speak('base', 'thread.say.latched', 3.4, true)
        if (s.mate.state === 'drift') speak('mate', 'thread.say.still', 3)
      }
      if (!was.dead && s.dead) {
        audio.play('failure')
        speak('base', s.open === null ? 'thread.say.dark' : 'thread.say.torn', 4, true)
      }
      if (!was.memory && s.memory) {
        audio.play('success')
        speak('base', 'thread.say.photos', 3.4, true)
      }
      if (s.taut && s.mate.state === 'drift') speak('base', 'thread.say.taut', 5, true)
      if (was.clipped && !s.clipped) {
        audio.play('fairing')
        speak('base', s.mate.state === 'drift' ? 'thread.say.free' : 'thread.say.free.alone', 4, true)
      }
      if (was.mate === 'drift' && s.mate.state === 'held') {
        audio.play('success')
        setMusic('flight')
        speak('mate', 'thread.say.held', 4, true)
      }
      if (s.gas < s.gasMax * 0.22 && s.gas > 0) speak('base', 'thread.say.gas', 3.6)
      if (s.gas <= 0) speak('base', s.clipped ? 'thread.say.reel' : 'thread.say.nogas', 4, true)
      if (was.t < DAY_S && s.t >= DAY_S && s.mate.state === 'drift') speak('base', 'thread.say.lamp', 4, true)
      if (s.mate.cold > 0.35 && s.mate.state !== 'work') speak('mate', 'thread.say.cold', 3.6)
      const home = dist3(s, HATCH)
      if (s.mate.state === 'held' && home < 9) speak('mate', 'thread.say.door', 3.6)
      if (s.mate.state === 'drift' && (s.open ?? 0) > 6 && home < 5) speak('mate', 'thread.say.there', 3.6, true)
      const fear = s.over ? 0 : Math.max(s.mate.state === 'drift' ? 0.68 : 0, !s.clipped && s.gas < s.gasMax * 0.25 ? 0.9 : 0, s.mate.cold > 0 ? 0.6 + s.mate.cold * 0.3 : 0)
      if (fear > 0.55 && clock > beat) {
        pulse.beat(0.16 + (fear - 0.5) * 0.6)
        beat = clock + 1.2 - fear * 0.55
      }
      if (current && clock > current.until) current = null
      if (!current && queue.length) {
        const n = queue.shift()!
        current = { ...n, until: clock + n.until }
        setSay(current)
      } else if (!current) setSay(null)

      if (s.over) {
        if (!was.over) {
          ending = clock + (s.over === 'home' ? 1.2 : 3.4)
          setMusic('none')
          audio.play(s.over === 'home' ? 'orbit' : 'failure')
          el.dataset.hit = s.over === 'home' ? 'inside' : 'blackout'
        } else if (clock > ending) return done.current(settleThread(s, crew))
      }

      if (now - hudAt > 45) {
        hudAt = now
        const { t: say, name: who } = words.current
        const marks: Mark[] = []
        const mark = (id: string, kind: Mark['kind'], label: string, p: P3) => marks.push({ id, kind, label, metres: Math.max(0, dist3(s, p)), pin: scene.pin(p) })
        const crisis = s.mate.state === 'drift' || (s.open !== null && !s.latched && !s.dead)
        if (dist3(s, HATCH) > 2.2) mark('home', 'ship', say('moon.hud.ship'), HATCH)
        if (s.open === null) mark('strap', 'job', say('thread.mark.strap'), STRAP)
        else if (!s.latched && !s.dead) mark('latch', 'job', say('thread.mark.latch'), LATCH)
        if (!s.memory && !crisis) mark('memory', 'prize', say('thread.mark.memory', { v: MEMORY_VALUE }), MEMORY)
        if (s.mate.state === 'drift') mark('mate', 'mate', who, s.mate)
        // the closest thing ahead decides whether you arrive too fast
        const rest = brakeRest()
        const rel = { x: s.vx - rest.x, y: s.vy - rest.y, z: s.vz - rest.z }
        const speed = Math.hypot(rel.x, rel.y, rel.z)
        const room = Math.min(...marks.map((m) => (m.pin.off ? 99 : m.metres)))
        setHud({
          s: { ...s, mate: { ...s.mate } },
          marks,
          way: speed > 0.35 ? { pin: scene.pin(rel, true), speed, fast: speed * speed > 2 * 1.4 * Math.max(0.6, room - 1.2) } : null,
          let: freeing / LET_GO_S,
          fastCatch: act && s.target === 'mate' && speed >= 3,
        })
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__thread = { s, look, input: K, dev, skills }
    setMusic('flight')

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
      look.yaw -= e.movementX * k
      look.pitch = clamp(look.pitch - e.movementY * k, -1.45, 1.45)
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
      jets.stop()
      scene.dispose()
    }
  }, [models, skills, crew, calm, seed])

  const s = hud?.s
  const on = !!s && !s.over
  const who = say ? (say.voice === 'mate' ? crew[1] : base) : null
  const lost = !!s && s.mate.state === 'drift'
  const wingLeft = on && s.open !== null && !s.latched && !s.dead ? Math.max(0, WING_S - s.open) : null
  const act = !on || !s.target ? null : s.target === 'home' && lost ? prompt('thread.act.home.leave', { name }) : prompt(`thread.act.${s.target}`, { name, v: MEMORY_VALUE })
  const near = s ? dist3(s, s.mate) : 0
  const warn: StringKey | null = !on
    ? null
    : hud.fastCatch
      ? 'thread.warn.fast'
      : s.taut
        ? 'thread.warn.taut'
        : s.gas <= 0 && !s.clipped
          ? 'thread.warn.nogas'
          : s.air < 45
            ? 'thread.warn.air'
            : null
  return (
    <div className="moon-play lift eva" style={{ '--air': s ? 1 - s.mate.cold * 0.75 : 1 } as React.CSSProperties}>
      <div ref={host} className="moon-canvas" />
      <div className="moon-visor" aria-hidden />
      <div className="moon-frost" aria-hidden />
      {on && (
        <>
          {hud.way && (
            <div className="eva-way" data-fast={hud.way.fast || undefined} data-off={hud.way.pin.off || undefined} style={place(hud.way.pin)}>
              <i />
              <span>{hud.way.speed.toFixed(1)} m/s</span>
            </div>
          )}
          {hud.marks.map((m) => (
            <div key={m.id} className="eva-pin" data-kind={m.kind} data-off={m.pin.off || undefined} data-near={(!m.pin.off && m.metres < (m.id === 'mate' ? mateReach(skills) : 2.1)) || undefined} style={place(m.pin)}>
              <i style={m.pin.off ? { transform: `rotate(${Math.atan2(-m.pin.y, m.pin.x)}rad)` } : undefined}>{m.pin.off ? '➤' : ''}</i>
              <span>
                {m.label} <b>{Math.round(m.metres)} m</b>
              </span>
            </div>
          ))}
          <div className="lift-dash">
            <div className="moon-fuel" data-low={s.gas / s.gasMax < 0.22 || undefined}>
              <span>{t('thread.hud.gas')}</span>
              <i style={{ transform: `scaleX(${s.gas / s.gasMax})` }} />
            </div>
            <div className="moon-fuel eva-sun" data-low={sunLeft(s) < 20 || undefined}>
              <span>{sunLeft(s) > 0 ? t('thread.hud.sun', { s: Math.ceil(sunLeft(s)) }) : t('thread.hud.night')}</span>
              <i style={{ transform: `scaleX(${sunLeft(s) / DAY_S})` }} />
            </div>
            <div className="moon-fuel eva-line" data-low={!s.clipped || s.taut || undefined}>
              <span>{s.clipped ? t('thread.hud.line', { a: Math.min(LINE_M, dist3(s, HATCH)).toFixed(0), b: LINE_M.toFixed(0) }) : t('thread.hud.untied')}</span>
              <i style={{ transform: `scaleX(${s.clipped ? 1 - clamp(dist3(s, HATCH) / LINE_M, 0, 1) : 0})` }} />
            </div>
          </div>
          <div className="moon-bet" data-on={threadValue(s) > 0 || undefined}>
            <span>{t('moon.hud.now')}</span>
            <b>{threadValue(s) > 0 ? `+$${threadValue(s)} M` : t('moon.hud.nothing')}</b>
            {lost && <em>{t('thread.hud.without', { name })}</em>}
          </div>
          {wingLeft !== null && (
            <div className="lift-heat" data-over={wingLeft < 8 || undefined}>
              <span>
                {t('thread.hud.wing')} <b>{Math.ceil(wingLeft)} s</b>
              </span>
              <i>
                <u style={{ transform: `scaleX(${wingLeft / WING_S})` }} />
              </i>
            </div>
          )}
          {s.mate.cold > 0 && s.mate.state !== 'work' && wingLeft === null && (
            <div className="lift-heat eva-cold" data-over={s.mate.cold > 0.6 || undefined}>
              <span>{t('thread.hud.cold', { name })}</span>
              <i>
                <u style={{ transform: `scaleX(${1 - s.mate.cold})` }} />
              </i>
            </div>
          )}
        </>
      )}
      {warn && <p className="lift-warn">{prompt(warn, {}, 'F', 'thread.btn.free')}</p>}
      {(act || (hud && hud.let > 0 && on)) && s && (
        <div className="moon-act" data-kind={(!act || hud!.let > 0 || (s.target === 'home' && lost)) ? 'leave' : undefined}>
          <i style={{ transform: `scaleX(${clamp(hud!.let > 0 ? hud!.let : s.work, 0, 1)})` }} />
          <span>{hud!.let > 0 ? t('thread.act.free') : act}</span>
        </div>
      )}
      {say && who && (
        <div className="moon-radio" key={say.key} data-voice={say.voice}>
          <img src={FACE[who]} alt="" />
          <p>
            <small>
              {t(`moon.crew.${who}`)} · {say.voice === 'base' ? t('lift.radio.base') : lost ? t('thread.radio.far', { m: Math.round(near) }) : t('thread.radio.mate')}
            </small>
            {t(say.key, { name })}
          </p>
        </div>
      )}
      {on && s.t < 13 && s.open === null && <p className="moon-help">{t('thread.help')}</p>}
      <Touch
        stick={(x, y) => Object.assign(input.current, { jx: x, jy: y })}
        buttons={[
          { label: t('thread.btn.free'), hold: (h) => (input.current.free = h) },
          { label: t('thread.btn.brake'), hold: (h) => (input.current.brake = h) },
          { label: t('moon.btn.act'), big: true, hold: (h) => (input.current.act = h) },
        ]}
      />
    </div>
  )
}

const place = (p: Pin): React.CSSProperties => ({ left: `${50 + p.x * 50}%`, top: `${50 - p.y * 50}%` })
