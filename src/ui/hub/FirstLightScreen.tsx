// First Light: the rocket of the notebook on its rail, over the whole stage. One choice (what goes up) and one button.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { audio, useMusic } from '../../audio/audio'
import { getInstrument, getLauncher } from '../../engine/catalog'
import { flySounding } from '../../engine/sounding'
import { fmt } from '../../i18n/en'
import { useT, useTx } from '../../i18n'
import { randomSeed, useGame } from '../../store/game'
import { rich } from '../rich'
import { RealStoryButton } from '../video/RealStory'
import { SoundingSequence } from './SoundingSequence'
import './firstlight.css'

const OPTIONS = ['magnetometer', 'particle_detector']

export function FirstLightScreen() {
  const campaign = useGame((s) => s.campaign)
  const finishSounding = useGame((s) => s.finishSounding)
  const go = useGame((s) => s.go)
  const t = useT()
  const tx = useTx()
  const [picked, setPicked] = useState<string[]>(['magnetometer'])
  const [seed] = useState(randomSeed)
  const [phase, setPhase] = useState<'ready' | 'flying' | 'done'>('ready')
  const limit = getLauncher('paulet').suborbital!.payloadKg
  const result = useMemo(() => flySounding(picked, seed), [picked, seed])
  useMusic(phase === 'ready' ? 'design' : phase === 'done' && result.reachedSpace ? 'launch' : 'none')
  const onDone = useCallback(() => setPhase('done'), [])
  const mass = picked.reduce((acc, id) => acc + getInstrument(id).massKg, 0)
  useEffect(() => {
    if (phase === 'done') document.querySelector<HTMLElement>('.fl-end .btn-primary')?.focus({ preventScroll: true })
  }, [phase])

  return (
    <main className="fl" data-phase={phase}>
      <SoundingSequence result={result} running={phase !== 'ready'} onDone={onDone} />
      {phase === 'ready' && (
        <>
          <button type="button" onClick={() => go(campaign ? 'campaign' : 'home')} className="btn-secondary fl-back">
            {t('home.back')}
          </button>
          <section className="fl-start">
            <h1>{t('firstLight.title')}</h1>
            <p>{t('firstLight.desc')}</p>
            <h2>{t('firstLight.experimentTitle', { limit })}</h2>
            <div className="fl-load">
              {OPTIONS.map((id) => {
                const inst = getInstrument(id)
                const on = picked.includes(id)
                return (
                  <button
                    key={id}
                    type="button"
                    className="btn-secondary"
                    aria-pressed={on}
                    onClick={() => {
                      audio.play('switch')
                      setPicked(on ? picked.filter((x) => x !== id) : [...picked, id])
                    }}
                  >
                    {tx(`component.${inst.id}.name`, inst.name)}, {inst.massKg} kg
                  </button>
                )
              })}
            </div>
            <p className="fl-heavy" aria-live="polite">
              {mass > limit ? t('firstLight.tooHeavy') : '\u00a0'}
            </p>
            <button
              type="button"
              className="btn-primary fl-go"
              disabled={!result.ok}
              onClick={() => {
                audio.unlock()
                setPhase('flying')
              }}
            >
              {t('firstLight.launchBtn')}
            </button>
          </section>
        </>
      )}
      {phase === 'done' && (
        <section className="fl-end">
          <h1>{t(result.reachedSpace ? 'firstLight.result.space' : result.failed ? 'firstLight.result.failed' : 'firstLight.result.notQuite')}</h1>
          <p className="fl-facts">
            <b>{fmt(result.apogeeKm)} km</b> {t('firstLight.apogee')}
            {result.secondsInSpace > 0 && (
              <>
                <b>{fmt(result.secondsInSpace)} s</b> {t('firstLight.timeInSpace')}
              </>
            )}
          </p>
          <p>{rich(t('firstLight.lesson'))}</p>
          <div>
            <button type="button" className="btn-primary fl-go" onClick={() => (campaign ? finishSounding(result, seed) : go('home'))}>
              {campaign ? t(result.reachedSpace ? 'firstLight.reportToInvestors' : 'firstLight.backToWorkshop') : t('home.back')}
            </button>
            <RealStoryButton id="first_light" className="fl-film" />
          </div>
        </section>
      )}
    </main>
  )
}
