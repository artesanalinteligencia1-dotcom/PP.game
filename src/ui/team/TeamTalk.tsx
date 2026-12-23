// What is still pending is said by the people who will fly it, not by a list. The mission tab is a picture of the four:
// in the workshop, in the rain, while something is missing (the light goes to whoever has it, and they say it); on the
// roof, under a clear sky, when nothing is. On the other tabs the one who looks after that part says the same in a line.
import { useState, type CSSProperties } from 'react'
import type { CrewId } from '../../engine/moon'
import type { DesignReport, ReviewItem, Role } from '../../engine/types'
import { message } from '../../i18n/en'
import { useT, type StringKey } from '../../i18n'
import { useGame, type TabId } from '../../store/game'
import { REQUIREMENT_TAB, focusFor, orderedIssues, requirementLine, tabFor } from '../guide/lines'
import { pointAt } from '../guide/pointAt'
import { FACE } from '../moon/faces'
import rain from '../../assets/story/rain.webp'
import roof from '../../assets/story/roof.webp'
import './talk.css'

export const ROLE_CREW: Record<Role, CrewId> = { lead: 'goicochea', engineer: 'chicho', astrophysicist: 'roberto', astrobiologist: 'franchesca' }
const ROLES = Object.keys(ROLE_CREW) as Role[]
/** Where each face is in the two pictures, in % of their width and height. */
const IN_RAIN: Record<Role, [number, number]> = { engineer: [21.5, 48], astrobiologist: [36, 29], lead: [64.5, 44], astrophysicist: [82, 49] }
const ON_ROOF: Record<Role, [number, number]> = { lead: [38.5, 36], engineer: [47.5, 40], astrophysicist: [60, 39], astrobiologist: [70.5, 41] }
/** Who looks after each tab while it has no problem of its own. */
const TAB_ROLE: Record<TabId, Role> = { mission: 'lead', payload: 'astrobiologist', spacecraft: 'engineer', orbit: 'astrophysicist', comms: 'astrophysicist', review: 'lead' }

function Say({ item, tab }: { item: ReviewItem; tab: TabId }) {
  const t = useT()
  const setTab = useGame((s) => s.setTab)
  const m = message(item)
  const [lever] = m.levers ?? []
  const to = tabFor(item)
  const focus = focusFor(item.code)
  return (
    <>
      <p className="talk-line">{m.title}.</p>
      {lever && <p className="talk-try">{t('guide.hint.try', { lever })}</p>}
      {(to !== tab || focus) && (
        <button
          type="button"
          className="btn-primary talk-show"
          onClick={() => {
            setTab(to)
            pointAt(focus)
          }}
        >
          {t('talk.show')}
        </button>
      )}
    </>
  )
}

export function TeamScene({ report }: { report: DesignReport }) {
  const t = useT()
  const setTab = useGame((s) => s.setTab)
  const you = useGame((s) => s.campaign?.profile.who)
  const issues = orderedIssues(report, 'mission')
  const of = (r: Role) => issues.find((i) => i.role === r)
  const [asked, setAsked] = useState<Role | null>(null)
  const role = asked ?? issues[0]?.role ?? 'lead'
  const item = of(role)
  const at = issues.length ? IN_RAIN : ON_ROOF
  return (
    <section
      className="talk"
      data-calm={!issues.length || undefined}
      style={{ backgroundImage: `url(${issues.length ? rain : roof})`, '--x': `${at[role][0]}%`, '--y': `${at[role][1]}%` } as CSSProperties}
      aria-label={t('mission.team')}
    >
      <div className="talk-faces" role="group" aria-label={t('mission.team')}>
        {ROLES.map((r) => {
          const bad = of(r)
          const name = t(`character.${r}.name` as StringKey)
          return (
            <button
              key={r}
              type="button"
              aria-pressed={r === role}
              data-bad={bad ? (bad.blocking ? 'stop' : 'warn') : undefined}
              style={{ left: `${at[r][0]}%`, top: `${at[r][1]}%` }}
              onClick={() => setAsked(r)}
            >
              <span>{ROLE_CREW[r] === you ? t('talk.you', { name }) : name}</span>
              {bad && <span className="sr-only">{t('talk.pending')}</span>}
            </button>
          )
        })}
      </div>
      <div className="talk-words" key={role} aria-live="polite">
        {item ? (
          <Say item={item} tab="mission" />
        ) : issues.length ? (
          <p className="talk-line">{t('talk.fine')}</p>
        ) : (
          <>
            <p className="talk-line">{t('talk.ready')}</p>
            <button type="button" className="btn-primary talk-show" onClick={() => setTab('review')}>
              {t('talk.review')}
            </button>
          </>
        )}
      </div>
    </section>
  )
}

/** The strip on top of the other tabs: one face, one line, and what the mission asks of this part. */
export function TabVoice({ tab, report }: { tab: TabId; report: DesignReport }) {
  const t = useT()
  const item = orderedIssues(report, tab).find((i) => tabFor(i) === tab)
  const role = item?.role ?? TAB_ROLE[tab]
  const asks = report.requirements.filter((q) => REQUIREMENT_TAB[q.kind] === tab)
  return (
    <section className="talk-strip" data-bad={item ? (item.blocking ? 'stop' : 'warn') : undefined}>
      <figure>
        <img src={FACE[ROLE_CREW[role]]} alt={t(`character.${role}.name` as StringKey)} />
      </figure>
      <div>{item ? <Say item={item} tab={tab} /> : <p className="talk-line">{t(`tabctx.${tab}.what` as StringKey)}</p>}</div>
      {asks.length > 0 && (
        <ul>
          {asks.map((q) => (
            <li key={q.id} data-met={q.met || undefined} data-bonus={q.optional || undefined}>
              {requirementLine(q)}
              {q.optional ? `, ${t('tabctx.bonus')}` : ''}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
