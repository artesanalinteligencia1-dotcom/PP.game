// The end of a flight is a page of the notebook: the pictures you took, one sentence from the one who saw it, the stamp.
// Turning the page pays the mission and shows what waits. The full report is behind "Data".
import { useEffect, useMemo, useState } from 'react'
import { audio, useMusic } from '../../audio/audio'
import { applyOrbitalResult, type Reward } from '../../engine/campaign'
import { getScenario } from '../../engine/catalog'
import { CREW_IDS, type CrewId } from '../../engine/moon'
import { scoreMission, type Rank } from '../../engine/score'
import type { EndReason } from '../../engine/simulate'
import { useT, type StringKey } from '../../i18n'
import { REQUIREMENT_LABEL, fmt } from '../../i18n/en'
import { useGame } from '../../store/game'
import { saveEntry } from '../../store/leaderboard'
import { challengeVerdict } from '../../store/share'
import blast from '../../assets/story/blast.webp'
import { FACE } from '../moon/faces'
import { Ink } from '../moon/quipu'
import { Print } from './WatchScreen'
import { art, sky } from './places'
import '../moon/moon.css'
import './watch.css'
import './page.css'

/** Who says it. */
const SAYS: Record<EndReason, CrewId> = { completed: 'franchesca', launch_failure: 'chicho', landing_failure: 'roberto', battery: 'chicho', power: 'chicho', radiation: 'roberto', orbit: 'roberto', funding: 'goicochea', collision: 'roberto', eclipse: 'franchesca' }
export const isGood = (r: Rank) => r === 'Success' || r === 'Outstanding'

export function PageScreen() {
  const mission = useGame((s) => s.mission)!
  const shots = useGame((s) => s.shots)
  const career = useGame((s) => (s.mode === 'campaign' ? s.campaign : null))
  const contractId = useGame((s) => s.contractId)
  const challenge = useGame((s) => s.challenge)
  const { collectReward, flyAgain, backToDesign, openPanels, exit } = useGame.getState()
  const t = useT()
  const scenario = getScenario(mission.scenarioId)
  const score = useMemo(() => scoreMission(mission, scenario), [mission, scenario])
  const reward = useMemo<Reward | null>(() => (career && contractId ? applyOrbitalResult(career, contractId, score, mission).reward : null), [career, contractId, score, mission])
  const verdict = challenge ? challengeVerdict(challenge, mission.scenarioId, mission.seed, score.total) : null
  const [turning, setTurning] = useState(false)
  const good = isGood(score.rank)
  const why = mission.endReason ?? 'completed'
  useMusic(score.rank === 'Fail' ? 'failure' : 'results')
  useEffect(() => {
    saveEntry(mission, score, scenario)
    audio.schedule([{ at: 1.15, sfx: 'stamp' }])
  }, [mission, score, scenario])

  // the best two pictures; without any, what everybody saw
  const prints = [...shots].filter((s) => s.skill > 0).sort((a, b) => b.skill - a.skill).slice(0, 2).reverse()
  const seen = why === 'launch_failure' ? blast : sky(mission).src
  const out = career?.crew.out
  const who = out?.[SAYS[why]] ? (CREW_IDS.find((c) => !out[c]) ?? SAYS[why]) : SAYS[why]
  const missing = why === 'completed' && !good ? score.requirements.find((r) => !r.met && !r.optional) : undefined
  const turn = () => {
    setTurning(true)
    audio.play('switch')
    window.setTimeout(collectReward, 820)
  }
  return (
    <main className="moon page" data-turning={turning || undefined} data-good={good || undefined} style={{ backgroundImage: `url(${art('page_open')})` }}>
      <Ink />
      <section className="page-left">
        {prints.length ? prints.map((s, i) => <Print key={i} shot={s} className={`page-photo n${prints.length - i}`} />) : <div className="watch-print page-photo n1"><div style={{ backgroundImage: `url(${seen})`, backgroundSize: 'cover', backgroundPosition: '50% 50%' }} /></div>}
        <strong className="page-stamp">{t(`page.stamp.${score.rank}` as StringKey)}</strong>
      </section>
      <section className="page-right">
        <blockquote>
          <img src={FACE[who]} alt="" />
          <p>
            {t((why === 'completed' ? `page.said.${score.rank}` : `page.end.${why}`) as StringKey)}
            <cite>{t(`moon.crew.${who}`)}</cite>
          </p>
        </blockquote>
        {missing && <p className="page-missing">{t('page.missing', { what: REQUIREMENT_LABEL[missing.id] ?? missing.id })}</p>}
        {verdict && <p className="page-missing">{t(`challenge.${verdict}` as StringKey)}</p>}
        {reward && (reward.fundsM !== 0 || reward.prestige !== 0) && (
          <p className="page-won">
            {reward.fundsM !== 0 && <b>{reward.fundsM > 0 ? '+' : '−'}${fmt(Math.abs(reward.fundsM), 1)} M</b>}
            {reward.prestige !== 0 && (
              <b>
                {reward.prestige > 0 ? '+' : '−'}
                {Math.abs(reward.prestige)} <small>{t('career.bill.prestige')}</small>
              </b>
            )}
          </p>
        )}
        <nav>
          {career && good ? (
            <button type="button" className="moon-go" onClick={turn}>
              {t('page.turn')}
            </button>
          ) : (
            <button type="button" className="moon-go" onClick={why === 'launch_failure' || !career ? () => flyAgain(false) : backToDesign}>
              {t(why === 'launch_failure' || !career ? 'page.again' : 'page.fix')}
            </button>
          )}
          {career && !good && (
            <button type="button" className="moon-alt" onClick={turn}>
              {t('page.turn')}
            </button>
          )}
          {career && good && (
            <button type="button" className="moon-alt" onClick={() => flyAgain(false)}>
              {t('page.again')}
            </button>
          )}
          {!career && (
            <button type="button" className="moon-alt" onClick={exit}>
              {t('page.leave')}
            </button>
          )}
          <button type="button" className="moon-alt" onClick={() => openPanels(true)}>
            {t('watch.data')}
          </button>
        </nav>
      </section>
      {turning && <div className="page-leaf" style={{ backgroundImage: `url(${art('page_open')})` }} />}
    </main>
  )
}
