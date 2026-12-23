import type { Design, DesignReport, Role, Scenario } from '../../engine/types'
import { TeamPanel } from '../team/TeamPanel'
import { TeamScene } from '../team/TeamTalk'
import { loadBoard } from '../../store/leaderboard'
import { REQUIREMENT_LABEL, requirementAmount } from '../../i18n/en'
import { Pill, Section } from '../components'
import { useT, useTx, type StringKey } from '../../i18n'
import { useGame } from '../../store/game'

export const ROLE_ICON: Record<Role, string> = { lead: '★', engineer: '⚙', astrophysicist: '✦', astrobiologist: '❋' }

export function RequirementsList({ report }: { report: DesignReport }) {
  const t = useT()
  return (
    <ul className="space-y-1.5 text-sm">
      {report.requirements.map((r) => {
        return (
          <li key={r.id} className="flex items-start gap-2">
            <span className={r.met ? 'text-emerald-400' : r.optional ? 'text-slate-500' : 'text-rose-400'}>{r.met ? '✔' : r.optional ? '○' : '✘'}</span>
            <span className="flex-1">
              {r.optional && <Pill tone="violet">{t('mission.bonus')}</Pill>} <span className="text-slate-300">{REQUIREMENT_LABEL[r.kind]}</span>{' '}
              <span className="text-slate-100">{requirementAmount(r.kind, r.target)}</span>
              {typeof r.actual === 'number' && <span className="text-slate-500">{t('mission.req.now', { actual: requirementAmount(r.kind, r.actual) })}</span>}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function MissionTab({ scenario, report, design }: { scenario: Scenario; report: DesignReport; design: Design }) {
  const t = useT()
  const tx = useTx()
  const challenge = useGame((s) => (s.challenge?.scenarioId === scenario.id ? s.challenge : null))
  const board = loadBoard()[scenario.id] ?? []
  return (
    <div>
      {challenge && (
        <p className="mb-4 rounded-lg border border-violet-400/50 p-3 text-sm text-violet-200">{t('challenge.active', { name: challenge.name || t('challenge.anon'), score: challenge.score })}</p>
      )}
      <TeamScene report={report} />
      <Section title={t('mission.requirements')}>
        <p className="mb-3 text-slate-200" title={tx(`scenario.${scenario.id}.whyItMatters`, scenario.whyItMatters)}>
          {tx(`scenario.${scenario.id}.objective`, scenario.objective)}
        </p>
        <RequirementsList report={report} />
      </Section>
      {board.length > 0 && (
        <Section title={t('ranking.title')}>
          <ol className="space-y-1 text-xs">
            {board.map((e, i) => (
              <li key={`${e.seed}-${e.score}-${i}`} className="flex flex-wrap gap-x-3 text-slate-300">
                <span className="w-5 text-slate-500">{i + 1}.</span>
                <span className="font-mono text-slate-100">{e.score}</span>
                <span>{t(`results.rank.${e.rank}` as StringKey)}</span>
                <span className="text-violet-300">{e.who ? (e.who.startsWith('team:') ? t('ranking.team', { n: e.who.slice(5) }) : e.who) : t('ranking.solo')}</span>
                <span className="text-slate-500">{e.date}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}
      <TeamPanel design={design} report={report} scenario={scenario} />
    </div>
  )
}
