import { useEffect, useMemo, useRef, useState } from 'react'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { audio, useMusic, type MusicStage } from '../../audio/audio'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import {
  COLD_SHIP,
  DOCK,
  HATCH_Z,
  HOME,
  LINES,
  PAY,
  PEOPLE,
  WARM_S,
  held,
  lit,
  makeStationWorld,
  missing,
  portAt,
  settleStation,
  startStation,
  stationSkills,
  stationValue,
  stepStation,
  type Station,
  type StationResult,
  type Trapped,
  type V3,
} from '../../engine/station'
import { useT, type StringKey } from '../../i18n'
import { useReducedMotion } from '../../store/settings'
import { Leave, useCareer, useSeed } from './career'
import { Act, EndPage, Quipu, Radio, dread, type Strand } from './quipu'
import { CrewPick, Touch, clamp, heart, useModels, usePrompt } from './shared'
import { createStationScene, type StationScene } from './stationScene'
import type { Pin } from './threadScene'
import win from '../../assets/story/win.webp'
import rain from '../../assets/story/rain.webp'
import './moon.css'

/** "Three Knocks": dock by hand to a dead station, and decide who (or what) you bring back before the cold does. */
export default function StationMission({ onExit }: { onExit: () => void }) {
  const t = useT()
  const { models, broken } = useModels()
  const [crew, setCrew] = useState<[CrewId, CrewId] | null>(null)
  const [run, setRun] = useState(0)
  const [end, setEnd] = useState<StationResult | null>(null)
  const seed = useSeed(run)
  const trip = useCareer()
  const again = (change: boolean) => {
    setEnd(null)
    setRun(run + 1)
    if (change) setCrew(null)
  }
  const finish = (r: StationResult) => {
    // with the ship lost, another one brings them all: nobody owes you that
    trip?.report({ ...r, rescued: r.stars > 0 ? (['nina', 'tito'] as const).filter((p) => !r.missing.includes(p)) : [] })
    setEnd(r)
  }
  return (
    <div className="moon">
      {!crew ? (
        <CrewPick title={t('station.title')} brief={t('station.brief')} skill="station.skill" go={t('station.go')} onGo={setCrew} />
      ) : end ? (
        <Ending r={end} mate={crew[1]} again={again} onBack={onExit} />
      ) : models ? (
        <Play key={run} models={models} seed={seed} crew={crew} onEnd={finish} />
      ) : (
        <p className="moon-wait">{t(broken ? 'moon.load.fail' : 'moon.load')}</p>
      )}
      <Leave flying={!!crew && !end} onExit={onExit} />
    </div>
  )
}

function Ending({ r, mate, again, onBack }: { r: StationResult; mate: CrewId; again: (change: boolean) => void; onBack: () => void }) {
  const t = useT()
  const good = !r.hurt && (r.ending === 'all' || r.ending === 'people')
  useMusic(good ? 'results' : 'failure')
  const name = t(`moon.crew.${mate}`)
  const who = r.missing.map((p) => t(`station.${p}`)).join(t('station.and'))
  const cold = !!r.hurt && r.ending !== 'frozen' && r.ending !== 'crash'
  const real: StringKey = r.ending === 'crash' ? 'station.end.real.progress' : good || r.ending === 'light' ? 'station.end.real.salyut' : 'station.end.real.cold'
  return (
    <EndPage
      onBack={onBack}
      ending={r.ending}
      art={good ? win : rain}
      fallen={r.hurt}
      stars={r.stars}
      title={t(`station.end.${r.ending}`, { who })}
      text={`${r.valueM > 0 ? `${t('thread.end.money', { v: r.valueM })} ` : ''}${t(`station.end.${r.ending}.text`, { who, name })}${cold ? ` ${t('station.end.hurt', { name })}` : ''}`}
      real={real}
      heard={r.opened ? 'station.end.heard.suit' : r.ending === 'crash' ? undefined : 'station.end.heard.knock'}
    >
      <button type="button" className="moon-go" onClick={() => again(false)}>
        {t('moon.end.again')}
      </button>
      <button type="button" className="moon-alt" onClick={() => again(true)}>
        {t('moon.end.crew')}
      </button>
    </EndPage>
  )
}

type Voice = 'base' | 'mate' | 'nina' | 'tito' | 'fifth'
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
  s: Station
  marks: Mark[]
  /** the point of the station you would touch */
  way: { pin: Pin; speed: number; fast: boolean } | null
  warn: StringKey | null
  night: boolean
}
const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

function Play({ models, seed, crew, onEnd }: { models: GLTF; seed: number; crew: [CrewId, CrewId]; onEnd: (r: StationResult) => void }) {
  const t = useT()
  const prompt = usePrompt()
  const calm = useReducedMotion()
  const host = useRef<HTMLDivElement>(null)
  const [hud, setHud] = useState<Hud | null>(null)
  const [say, setSay] = useState<Say | null>(null)
  const [music, setMusic] = useState<MusicStage>('none')
  useMusic(music)
  const skills = useMemo(() => stationSkills(crew), [crew])
  const base = useMemo(() => CREW_IDS.find((c) => !crew.includes(c))!, [crew])
  const name = t(`moon.crew.${crew[1]}`)
  const input = useRef({ keys: new Set<string>(), jx: 0, jy: 0, ahead: false, brake: false, act: false, flick: false })
  const words = useRef({ t })
  words.current = { t }
  const done = useRef(onEnd)
  done.current = onEnd

  useEffect(() => {
    const el = host.current!
    const world = makeStationWorld(seed)
    const scene: StationScene = createStationScene(el, models, crew, world, calm)
    const s = startStation()
    const look = { yaw: 0, pitch: 0 }
    const pulse = heart()
    const fear5 = dread()
    let raf = 0
    let prev = performance.now()
    let hudAt = 0
    let clock = 0
    let ending = 0
    let beat = 0
    let knock = Infinity
    let humAt = 0
    let window3 = 'none'
    let suit = 0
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

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - prev) / 1000)
      prev = now
      clock += dt * dev.speed
      const x = clamp((key('KeyD') ? 1 : 0) - (key('KeyA') ? 1 : 0) + K.jx, -1, 1)
      const y = clamp((key('KeyW') ? 1 : 0) - (key('KeyS') ? 1 : 0) - K.jy, -1, 1)
      look.yaw += ((key('ArrowLeft') ? 1 : 0) - (key('ArrowRight') ? 1 : 0)) * dt * 1.7
      look.pitch += ((key('ArrowUp') ? 1 : 0) - (key('ArrowDown') ? 1 : 0)) * dt * 1.4
      // strapped in the seat while you dock; free to turn once inside
      const max = s.phase === 'in' ? 1.45 : 0.6
      look.pitch = clamp(look.pitch, -max, max)
      if (s.phase !== 'in') look.yaw = clamp(look.yaw, -1.5, 1.5)
      if (K.flick) {
        K.flick = false
        s.lamp = !s.lamp
        audio.play('staging')
      }
      const act = key('KeyE', 'Enter') || K.act
      const was = { phase: s.phase, bumps: s.bumps, hatch: s.hatch, lines: s.lines.filter(Boolean).length, nina: s.people.nina.state, tito: s.people.tito.state, over: s.over }
      for (let i = 0; i < dev.speed; i++) stepStation(world, s, { x, y, yaw: look.yaw, pitch: look.pitch, ahead: key('Space') || K.ahead, brake: key('ShiftLeft', 'ShiftRight') || K.brake, act }, skills, dt)
      scene.draw(s, look, { x, y }, dt)

      // ---- docking
      if (s.phase === 'dock' && !s.over) {
        speak('base', 'station.say.start', 4.6)
        speak('mate', 'station.say.turn', 4)
        if (s.t > 11) speak('base', 'station.say.sun', 3.8)
        const w = scene.window()
        if (w !== window3) {
          window3 = w
          if (w === 'three') {
            fear5.crackle(1.2)
            speak('mate', 'station.say.three', 3.6, true)
            speak('base', 'station.say.two', 3)
          } else speak('mate', 'station.say.none', 3.2)
        }
        if (s.bumps > was.bumps) {
          audio.play('explosion')
          el.dataset.hit = 'hard'
          window.setTimeout(() => (el.dataset.hit = ''), 600)
          speak('mate', 'station.say.bump', 3.6, true)
        }
      }
      if (was.phase === 'dock' && s.phase === 'latch') {
        audio.play(s.hard ? 'explosion' : 'fairing')
        setMusic('none')
        if (s.hard) el.dataset.hit = 'hard'
        speak('mate', s.hard ? 'station.say.hard' : 'station.say.hook', 2.4, true)
        knock = clock + 2.6
      }
      if (clock > knock && !s.over) {
        // in the void there is no sound; through the hull there is
        fear5.knock(3, 0.62)
        if (!calm) {
          el.dataset.hit = 'knock'
          window.setTimeout(() => (el.dataset.hit = ''), 1900)
        }
        if (s.phase === 'latch') speak('mate', 'station.say.alive', 2.6)
        else speak('mate', 'station.say.again', 3.4)
        knock = s.phase === 'latch' ? clock + 11 : clock + 15
        if (s.people.tito.state === 'held' || lit(s)) knock = Infinity
      }
      if (s.phase === 'latch') el.dataset.cut = s.since > 5.5 ? 'in' : ''
      if (was.phase === 'latch' && s.phase === 'in') {
        look.yaw = look.pitch = 0
        el.dataset.cut = ''
        speak('mate', 'station.say.stay', 5, true)
      }

      // ---- inside
      if (s.phase === 'in' && !s.over) {
        if (clock > humAt) {
          humAt = clock + 1
          fear5.hum(lit(s) ? 0 : 0.35 + 0.5 * clamp(-s.z / 20, 0, 1))
        }
        if (s.people.nina.state === 'wait' && dist(s, PEOPLE.nina) < 5) speak('nina', 'station.say.nina', 3.2)
        if (was.nina === 'wait' && s.people.nina.state === 'held') {
          audio.play('success')
          speak('nina', 'station.say.nina.tito', 4.4, true)
        }
        if (was.nina === 'held' && s.people.nina.state === 'safe') {
          audio.play('success')
          speak('nina', 'station.say.nina.knock', 4.6, true)
        }
        if (!s.hatch && s.z < -10.4) speak('base', 'station.say.hatch', 3.8)
        if (!was.hatch && s.hatch) {
          audio.play('staging')
          suit = clock + (calm ? 0.3 : 1.25)
        }
        if (suit && clock > suit) {
          suit = 0
          if (!calm) {
            audio.play('explosion')
            el.dataset.hit = 'hard'
            window.setTimeout(() => (el.dataset.hit = ''), 600)
          }
          pulse.beat(0.6)
          beat = clock + 0.4
          speak('mate', 'station.say.suit', 2.4, true)
          speak('base', 'station.say.empty', 4)
        }
        if (s.people.tito.state === 'wait' && s.hatch && dist(s, PEOPLE.tito) < 3.6) speak('tito', 'station.say.tito', 4.4, true)
        if (was.tito === 'wait' && s.people.tito.state === 'held') {
          audio.play('success')
          speak('mate', 'station.say.tito.held', 3.4)
        }
        const lines = s.lines.filter(Boolean).length
        if (lines > was.lines) {
          audio.play(lines === 3 ? 'orbit' : 'success')
          if (lines === 1) speak('base', 'station.say.line1', 4)
          if (lines === 2) speak('base', 'station.say.line2', 3)
          if (lines === 3) {
            setMusic('flight')
            speak('base', 'station.say.lit', 4, true)
            speak(s.people.nina.state === 'lost' ? 'mate' : 'nina', s.people.nina.state === 'lost' ? 'station.say.lit.mate' : 'station.say.lit.nina', 4)
          }
        }
        for (const p of ['nina', 'tito'] as const)
          if (was[p] !== 'lost' && s.people[p].state === 'lost') {
            audio.play('failure')
            speak('base', `station.say.lost.${p}`, 5.4, true)
          }
        if (s.heat < 45 && !lit(s)) speak('mate', 'station.say.cold', 3.8)
        if (s.heat < COLD_SHIP && !lit(s)) speak('mate', 'station.say.freezing', 3.6, true)
      }
      const low = Math.min(...(['nina', 'tito'] as const).map((p) => (s.people[p].state === 'wait' || s.people[p].state === 'held' ? s.people[p].warm : 99)))
      const fear = s.over || lit(s) ? 0 : s.phase === 'dock' ? (s.z < 9 ? 0.6 : 0) : Math.max(low < 16 ? 0.72 : 0, s.heat < COLD_SHIP ? 0.86 : 0, clock - beat < 6 && s.hatch && s.z > -16 ? 0.7 : 0)
      if (fear > 0.55 && clock > beat) {
        pulse.beat(0.16 + (fear - 0.5) * 0.6)
        beat = clock + 1.2 - fear * 0.55
      }
      if (current && clock > current.until) current = null
      if (!current && queue.length) {
        const n = queue.shift()!
        current = { ...n, until: clock + n.until }
        if (n.voice === 'fifth') fear5.crackle(1.6)
        setSay(current)
      } else if (!current) setSay(null)

      if (s.over) {
        if (!was.over) {
          setMusic('none')
          fear5.hum(0)
          const back = s.over === 'home'
          ending = clock + (back ? 5.6 : 3.4)
          audio.play(back ? 'fairing' : s.over === 'crash' ? 'explosion' : 'failure')
          el.dataset.hit = 'blackout'
          // the door is shut and everybody is counted. Someone still knocks
          queue = []
          current = null
          if (back) {
            fear5.knock(3, 0.62)
            said.delete('station.echo.missing')
            speak('fifth', 'station.echo.missing', 4.4)
          }
        } else if (clock > ending) return done.current(settleStation(s, crew))
      }

      if (now - hudAt > 45) {
        hudAt = now
        const say = words.current.t
        const marks: Mark[] = []
        const here = s.phase === 'dock' ? { x: s.x, y: s.y, z: s.z } : s
        const mark = (id: string, kind: Mark['kind'], label: string, p: V3) => marks.push({ id, kind, label, metres: Math.max(0, dist(here, p)), pin: scene.pin(p) })
        let way: Hud['way'] = null
        let warn: StringKey | null = null
        const night = s.t > 15
        if (s.phase === 'dock') {
          const p = portAt(world, s.t)
          const off = Math.hypot(s.x - p.x, s.y - p.y)
          const speed = -s.vz
          // without light there is nothing to aim at
          if (s.lamp || !night) mark('port', 'job', say('station.mark.port'), { x: p.x, y: p.y, z: 0 })
          const fast = speed > Math.max(DOCK.soft, Math.sqrt(2 * 0.95 * Math.max(0, s.z - 0.6)))
          way = { pin: scene.pin({ x: s.x, y: s.y, z: 0 }), speed, fast }
          if (fast) warn = 'station.warn.fast'
          else if (night && !s.lamp) warn = 'station.warn.dark'
          else if (s.z < 5 && off > DOCK.catch * skills.steady && speed > 0) warn = 'station.warn.off'
        } else if (s.phase === 'in') {
          const who = held(s)
          for (const p of ['nina', 'tito'] as const) if (s.people[p].state === 'wait' && !who && !lit(s) && (p === 'nina' || s.hatch)) mark(p, 'mate', say(`station.${p}`), PEOPLE[p])
          if (!s.hatch && !who && s.z < -5) mark('hatch', 'job', say('station.mark.hatch'), { x: 0, y: 0, z: HATCH_Z })
          if (!who) s.lines.forEach((on, i) => !on && Math.abs(s.z - LINES[i].z) < 4.5 && (s.hatch || i < 2) && mark(`line${i}`, 'prize', say('station.mark.line'), LINES[i]))
          if (s.z < -3 && (who || lit(s) || s.heat < 40 || s.z < -13)) mark('home', 'ship', say('moon.hud.ship'), HOME)
          if (s.heat < COLD_SHIP && !lit(s)) warn = 'station.warn.cold'
        }
        setHud({ s: { ...s, lines: [...s.lines], people: { nina: { ...s.people.nina }, tito: { ...s.people.tito } } }, marks, way, warn, night })
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__station = { s, look, input: K, dev, skills, world, scene }
    setMusic('flight')

    const canvas = el.querySelector('canvas')!
    const down = (e: KeyboardEvent) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault()
      if (e.code === 'KeyF' && !e.repeat) K.flick = true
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
      look.pitch -= e.movementY * k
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
      fear5.stop()
      scene.dispose()
    }
  }, [models, skills, crew, calm, seed])

  const s = hud?.s
  const on = !!s && !s.over
  const inside = on && s.phase === 'in'
  const carried = s ? held(s) : null
  const left = s ? missing(s) : []
  const both = (l: Trapped[]) => l.map((p) => t(`station.${p}`)).join(t('station.and'))
  const acts = () => {
    if (!inside || !s.target) return null
    if (s.target.startsWith('line')) return t('station.act.line', { n: s.lines.filter(Boolean).length + 1 })
    if (s.target === 'home') return left.length ? t('station.act.home.leave', { who: both(left) }) : t('station.act.home')
    if (s.target === 'drop') return t('station.act.drop', { who: t(`station.${carried!}`) })
    return t(`station.act.${s.target as 'hatch' | 'nina' | 'tito'}`)
  }
  const act = acts()
  const strands: Strand[] = s
    ? [
        { id: 'heat', label: t('station.hud.heat'), value: s.heat / 100, low: s.heat < COLD_SHIP + 8 && !lit(s), read: `${Math.round(s.heat)}` },
        ...(s.phase === 'dock'
          ? [{ id: 'far', label: t('station.hud.far'), value: clamp(s.z / DOCK.start, 0, 1), dye: 'gold' as const, read: `${Math.max(0, Math.round(s.z))} m` }]
          : (['nina', 'tito'] as const)
              .filter((p) => s.people[p].state !== 'safe')
              .map((p) => {
                const q = s.people[p]
                return { id: p, label: t(q.state === 'lost' ? `station.hud.${p}.lost` : `station.${p}`), value: q.state === 'lost' ? 0 : lit(s) ? 1 : q.warm / WARM_S[p], dye: 'blue' as const, low: !lit(s) && q.warm < 16, read: lit(s) || q.state === 'lost' ? undefined : `${Math.ceil(q.warm)} s` }
              })),
      ]
    : []
  return (
    <div className="moon-play lift eva station" data-phase={s?.phase} style={{ '--air': s ? Math.min(1, s.heat / 60 + 0.12) : 1 } as React.CSSProperties}>
      <div ref={host} className="moon-canvas" />
      {inside && <div className="moon-visor" aria-hidden />}
      <div className="moon-frost" aria-hidden />
      {on && (
        <>
          {hud.way && (
            <div className="eva-way" data-fast={hud.way.fast || undefined} data-off={hud.way.pin.off || undefined} style={place(hud.way.pin)}>
              <i />
              <span>{Math.max(0, hud.way.speed).toFixed(1)} m/s</span>
            </div>
          )}
          {hud.marks.map((m) => (
            <div key={m.id} className="eva-pin" data-kind={m.kind} data-off={m.pin.off || undefined} data-near={(!m.pin.off && m.metres < 1.5) || undefined} style={place(m.pin)}>
              <i style={m.pin.off ? { transform: `rotate(${Math.atan2(-m.pin.y, m.pin.x)}rad)` } : undefined}>{m.pin.off ? '➤' : ''}</i>
              <span>
                {m.label} <b>{Math.round(m.metres)} m</b>
              </span>
            </div>
          ))}
          <Quipu strands={strands} />
          {s.phase === 'in' && (
            <div className="moon-bet" data-on>
              <span>{t('moon.hud.now')}</span>
              <b>{`+$${stationValue(s)} M`}</b>
              {left.length > 0 ? <em>{t('station.hud.without', { who: both(left) })}</em> : null}
              {!lit(s) && <small>{t('station.hud.light', { n: s.lines.filter(Boolean).length, v: PAY.light })}</small>}
            </div>
          )}
        </>
      )}
      {on && hud.warn && <p className="lift-warn">{prompt(hud.warn, {}, 'F', 'station.btn.lamp')}</p>}
      {act && s && <Act text={act} progress={s.work} leave={s.target === 'home' && left.length > 0} />}
      {say && (
        <Radio
          key={say.key}
          who={say.voice === 'mate' ? crew[1] : say.voice === 'base' ? base : null}
          stranger={say.voice === 'nina' || say.voice === 'tito' ? t(`station.${say.voice}`) : undefined}
          borrowed={crew[1]}
          voice={say.voice}
          place={say.voice === 'base' ? t('lift.radio.base') : say.voice === 'mate' ? t('station.radio.ship') : t('station.radio.inside')}
        >
          {t(say.key, { name })}
        </Radio>
      )}
      {on && ((s.phase === 'dock' && s.t < 15) || (s.phase === 'in' && s.since < 9)) && <p className="moon-help">{t(s.phase === 'dock' ? 'station.help.dock' : 'station.help.in')}</p>}
      <Touch
        stick={(x, y) => Object.assign(input.current, { jx: x, jy: y })}
        buttons={
          inside
            ? [
                { label: t('station.btn.lamp'), hold: (h) => h && (input.current.flick = true) },
                { label: t('moon.btn.act'), big: true, hold: (h) => (input.current.act = h) },
              ]
            : [
                { label: t('station.btn.lamp'), hold: (h) => h && (input.current.flick = true) },
                { label: t('thread.btn.brake'), hold: (h) => (input.current.brake = h) },
                { label: t('station.btn.ahead'), big: true, hold: (h) => (input.current.ahead = h) },
              ]
        }
      />
    </div>
  )
}

const place = (p: Pin): React.CSSProperties => ({ left: `${50 + p.x * 50}%`, top: `${50 - p.y * 50}%` })
