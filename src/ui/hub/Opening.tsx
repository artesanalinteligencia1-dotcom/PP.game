// How a career starts: a short film (the story, the job, the thread), who you are, the road ahead, and straight into the
// first flight. Nothing to type and nothing to read that the film does not already say. The film can always be skipped.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { audio, useMusic } from '../../audio/audio'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import { useT } from '../../i18n'
import { useGame } from '../../store/game'
import { useReducedMotion, useSettings } from '../../store/settings'
import { FACE } from '../moon/faces'
import { parseVtt, videoUrl, type Cue } from '../video/RealStory'
import { Journey } from './Journey'
import workshop from '../../assets/story/workshop.webp'
import './opening.css'

/** `replay` = only the film, from Extras. */
export function Opening({ replay = false }: { replay?: boolean }) {
  const go = useGame((s) => s.go)
  const seen = useSettings((s) => s.openingSeen)
  const setSetting = useSettings((s) => s.set)
  // whoever has seen it goes straight to the faces; it is still one button away
  const [step, setStep] = useState<'film' | 'who' | 'way'>(replay || !seen ? 'film' : 'who')
  const [who, setWho] = useState<CrewId | null>(null)
  const filmOver = useCallback(() => {
    setSetting('openingSeen', true)
    if (replay) go('home')
    else setStep('who')
  }, [replay, go, setSetting])

  return (
    <main className="open">
      {step === 'film' && <Film onEnd={filmOver} />}
      {step === 'who' && <Who who={who} onPick={setWho} onDone={() => setStep('way')} onFilm={() => setStep('film')} />}
      {step === 'way' && who && <Way who={who} onBack={() => setStep('who')} />}
    </main>
  )
}

function Film({ onEnd }: { onEnd: () => void }) {
  const t = useT()
  const language = useSettings((s) => s.language)
  const reduce = useReducedMotion()
  const video = useRef<HTMLVideoElement>(null)
  // nothing starts moving on its own for whoever asked for less motion, or when the browser will not let it
  const [waiting, setWaiting] = useState(reduce)
  const [cues, setCues] = useState<Cue[]>([])
  const [line, setLine] = useState('')
  useMusic('none')

  useEffect(() => {
    let alive = true
    fetch(videoUrl(`opening.${language}.vtt`))
      .then((r) => (r.ok ? r.text() : ''))
      .then((s) => alive && setCues(parseVtt(s)), () => undefined)
    return () => {
      alive = false
    }
  }, [language])

  useEffect(() => {
    const v = video.current
    if (!v) return
    v.muted = audio.muted
    v.volume = audio.volumes.voice
    if (!waiting) v.play().catch(() => setWaiting(true))
  }, [waiting])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!['Escape', 'Enter', ' '].includes(e.key) || e.repeat) return
      e.preventDefault()
      e.stopPropagation()
      if (waiting && e.key !== 'Escape') setWaiting(false)
      else onEnd()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [waiting, onEnd])

  // over the whole window, not on the 16:9 stage
  return createPortal(
    <section className="open-film" aria-label={t('open.film')}>
      <video
        ref={video}
        src={videoUrl(`opening.${language}.mp4`)}
        poster={waiting ? workshop : undefined}
        playsInline
        preload="auto"
        onEnded={onEnd}
        onError={onEnd}
        onTimeUpdate={(e) => {
          const now = e.currentTarget.currentTime
          setLine(cues.find((c) => now >= c.start && now < c.end)?.text ?? '')
        }}
      />
      <p className="open-line" aria-live="polite">
        {line}
      </p>
      {waiting && (
        <button type="button" className="btn-primary open-play" onClick={() => setWaiting(false)}>
          {t('open.play')}
        </button>
      )}
      <button type="button" className="btn-secondary open-skip" onClick={onEnd}>
        {t('open.skip')}
      </button>
    </section>,
    document.body,
  )
}

function Who({ who, onPick, onDone, onFilm }: { who: CrewId | null; onPick: (id: CrewId) => void; onDone: () => void; onFilm: () => void }) {
  const t = useT()
  const go = useGame((s) => s.go)
  const old = useGame((s) => s.campaign !== null)
  const first = useRef<HTMLButtonElement>(null)
  useMusic('home')
  useEffect(() => first.current?.focus({ preventScroll: true }), [])
  return (
    <section className="open-who">
      <h1>{t('open.who')}</h1>
      <div className="open-faces" role="group" aria-label={t('open.who')}>
        {CREW_IDS.map((id, i) => (
          <button
            key={id}
            ref={i === 0 ? first : undefined}
            type="button"
            aria-pressed={who === id}
            onClick={() => {
              audio.play('switch')
              onPick(id)
            }}
          >
            <figure>
              <img src={FACE[id]} alt="" />
            </figure>
            <strong>{t(`moon.crew.${id}`)}</strong>
            <span>{t(`open.who.${id}`)}</span>
          </button>
        ))}
      </div>
      <footer>
        <button type="button" className="btn-secondary" onClick={() => go('home')}>
          {t('home.back')}
        </button>
        <button type="button" className="btn-primary open-big" disabled={!who} onClick={onDone}>
          {who ? t('open.me', { name: t(`moon.crew.${who}`) }) : t('open.choose')}
        </button>
        <button type="button" className="btn-secondary" onClick={onFilm}>
          {t('open.film')}
        </button>
      </footer>
      {old && <p className="open-warn">{t('open.replace')}</p>}
    </section>
  )
}

function Way({ who, onBack }: { who: CrewId; onBack: () => void }) {
  const t = useT()
  const startCampaign = useGame((s) => s.startCampaign)
  const startContract = useGame((s) => s.startContract)
  const start = useRef<HTMLButtonElement>(null)
  useMusic('home')
  useEffect(() => start.current?.focus({ preventScroll: true }), [])
  return (
    <section className="open-way">
      <Journey intro>
        <footer>
          <button type="button" className="btn-secondary" onClick={onBack}>
            {t('home.back')}
          </button>
          <button
            ref={start}
            type="button"
            className="btn-primary open-big"
            onClick={() => {
              audio.play('thud')
              startCampaign({ name: t(`moon.crew.${who}`), title: 'Dr.', level: 'cadet', who })
              startContract('first_light')
            }}
          >
            {t('open.start')}
          </button>
        </footer>
      </Journey>
    </section>
  )
}
