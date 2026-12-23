// The career: the road with its missions, one of them open at the bottom. Money matters (investors, technology,
// launchers) wait in the institute, one button away: they are not what the game starts with.
import { useEffect, useState } from 'react'
import { useMusic } from '../../audio/audio'
import { CONTRACTS, INVESTORS, TECH, availableLaunchers, canBuyTech, contractStatus, pendingContracts, trustMultiplier, type InvestorId, type Level } from '../../engine/campaign'
import { canDepart } from '../../engine/crewed'
import { CREW_IDS } from '../../engine/moon'
import { getLauncher } from '../../engine/catalog'
import { fmt } from '../../i18n/en'
import { useMsg, useT, useTx, type StringKey } from '../../i18n'
import { useGame } from '../../store/game'
import { Disclaimer } from '../components'
import { FACE } from '../moon/faces'
import { CrewRow } from './CrewRow'
import { Journey, nextStop } from './Journey'

export function CampaignScreen() {
  const [institute, setInstitute] = useState(false)
  useMusic('design')
  return institute ? <Institute onBack={() => setInstitute(false)} /> : <Road onInstitute={() => setInstitute(true)} />
}

function Purse() {
  const c = useGame((s) => s.campaign)!
  const t = useT()
  return (
    <span className="way-purse">
      <b title={t('campaign.funds.tip')}>${fmt(c.fundsM, 1)} M</b>
      <span title={t('campaign.prestige.tip')}>
        <b>{c.prestige}</b> {t('career.bill.prestige')}
      </span>
    </span>
  )
}

function Road({ onInstitute }: { onInstitute: () => void }) {
  const c = useGame((s) => s.campaign)!
  const go = useGame((s) => s.go)
  const startContract = useGame((s) => s.startContract)
  const last = useGame((s) => s.lastReward)
  const [id, setId] = useState(() => nextStop(c))
  const t = useT()
  const tx = useTx()
  const msg = useMsg()
  const k = CONTRACTS.find((q) => q.id === id)!
  const status = contractStatus(c, k)
  const crewed = k.kind === 'crewed'
  const leave = crewed ? canDepart(c, k) : null
  const before = pendingContracts(c, k)
  const rec = c.completed[k.id]
  const canTech = TECH.some((x) => !c.unlocked.includes(x.id) && canBuyTech(c, x).ok)

  const locked = () => {
    if (k.kind === 'preview') return t('campaign.contract.comingLater')
    if (before.length) return t('campaign.contract.completePrevious', { names: before.map((b) => tx(`contract.${b.id}.title`, b.title)).join(', ') })
    if (k.requires.prestige && c.prestige < k.requires.prestige) return t('campaign.contract.needsPrestige', { prestige: k.requires.prestige })
    return t('campaign.contract.completeAct1', { count: k.requires.act1Completed ?? 0 })
  }
  const facts = [
    crewed && t('campaign.contract.ship', { cost: k.costM! }),
    // a crewed mission already paid once pays half
    k.paymentM > 0 && t(crewed ? 'campaign.contract.upTo' : 'campaign.contract.pays', { payment: crewed && rec && rec.best > 0 ? k.paymentM / 2 : k.paymentM }),
    rec && crewed && rec.best > 0 && t('campaign.contract.knots', { n: rec.best }),
    rec && !crewed && t('campaign.contract.best', { best: rec.best, rank: t(`results.rank.${rec.rank}` as StringKey) }),
  ].filter(Boolean)

  return (
    <Journey c={c} selected={id} onSelect={setId}>
      <nav className="way-top">
        <button type="button" className="btn-secondary" onClick={() => go('home')}>
          {t('way.menu')}
        </button>
        <ul className="way-crew" aria-label={t('campaign.crew.title')}>
          {CREW_IDS.map((who) => (
            <li key={who} data-you={c.profile.who === who || undefined} data-out={!!c.crew.out[who] || undefined} title={t(`moon.crew.${who}`)}>
              <img src={FACE[who]} alt={t(`moon.crew.${who}`)} />
            </li>
          ))}
        </ul>
        <Purse />
        <button type="button" className="btn-secondary" onClick={onInstitute} data-new={canTech || undefined}>
          {t('way.institute')}
        </button>
      </nav>
      <section className="way-stop-card" data-s={status}>
        <div>
          {last && (
            <p className="way-last" data-bad={last.fundsM < 0 || last.prestige < 0 || undefined}>
              {tx(`contract.${last.contractId}.title`, last.contractTitle)}: {last.fundsM >= 0 ? '+' : '−'}${fmt(Math.abs(last.fundsM), 1)} M, {last.prestige < 0 ? '−' : '+'}
              {Math.abs(last.prestige)} {t('career.bill.prestige')}. {last.notes.map((n) => msg(n)).join(' ')}
            </p>
          )}
          <h1>{tx(`contract.${k.id}.title`, k.title)}</h1>
          <p title={k.note && tx(`contract.${k.id}.note`, k.note)}>{tx(`contract.${k.id}.blurb`, k.blurb)}</p>
        </div>
        <div className="way-go">
          {status === 'locked' ? (
            <p>{locked()}</p>
          ) : (
            <>
              {facts.length > 0 && <small>{facts.join(', ')}</small>}
              <button type="button" className="btn-primary open-big" disabled={leave?.ok === false} onClick={() => startContract(k.id)}>
                {leave?.why ? msg(leave.why) : crewed ? t('campaign.contract.pickCrew') : status === 'completed' ? t('campaign.contract.flyAgain') : t('campaign.contract.accept')}
              </button>
            </>
          )}
        </div>
      </section>
    </Journey>
  )
}

const LEVELS: Level[] = ['cadet', 'researcher', 'director']

function Institute({ onBack }: { onBack: () => void }) {
  const c = useGame((s) => s.campaign)!
  const buyTech = useGame((s) => s.buyTech)
  const setProfile = useGame((s) => s.setProfile)
  const resetCampaign = useGame((s) => s.resetCampaign)
  const t = useT()
  const msg = useMsg()
  const tx = useTx()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('[role="dialog"]')) return
      e.stopPropagation()
      onBack()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onBack])

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <header className="flex items-center gap-4">
        <button type="button" onClick={onBack} className="btn-secondary px-6 py-2">
          {t('way.back')}
        </button>
        <h1 className="mr-auto text-3xl font-semibold">{t('way.institute')}</h1>
        <Purse />
      </header>

      <CrewRow c={c} />

      <section className="mt-7">
        <h2 className="hud-label">{t('way.investors')}</h2>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          {(Object.keys(INVESTORS) as InvestorId[]).map((id) => (
            <div key={id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <div className="flex justify-between text-lg">
                <strong>{tx(`investor.${id}.name`, INVESTORS[id].name)}</strong>
                <span className="text-slate-400">{t('campaign.investor.pays', { mult: trustMultiplier(c.trust[id]).toFixed(2) })}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden bg-slate-800" title={t('campaign.investor.trust', { trust: c.trust[id] })}>
                <div className="h-full bg-amber-400" style={{ width: `${c.trust[id]}%` }} />
              </div>
              <p className="mt-1.5 text-sm text-slate-400">{tx(`investor.${id}.wants`, INVESTORS[id].wants)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-7">
        <h2 className="hud-label">{t('campaign.tech.title')}</h2>
        <ul className="mt-2 grid gap-4 sm:grid-cols-2">
          {TECH.map((x) => {
            const owned = c.unlocked.includes(x.id)
            const check = canBuyTech(c, x)
            return (
              <li key={x.id} className={`flex items-center gap-3 rounded-lg border p-3 ${owned ? 'border-emerald-500/40' : 'border-slate-700'} ${x.available || owned ? '' : 'opacity-60'}`}>
                <div className="min-w-0 flex-1">
                  <strong className="text-lg">{tx(`tech.${x.id}.name`, x.name)}</strong>
                  <p className="text-sm text-slate-400">{tx(`tech.${x.id}.description`, x.description)}</p>
                </div>
                {owned ? (
                  <span className="text-amber-300">{t('campaign.tech.owned')}</span>
                ) : check.ok ? (
                  <button type="button" onClick={() => buyTech(x.id)} className="btn-primary shrink-0 px-5 py-2">
                    {t('campaign.tech.unlockFor', { cost: x.costM })}
                  </button>
                ) : (
                  <span className="max-w-40 text-right text-sm text-slate-400">{check.why && msg(check.why)}</span>
                )}
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-slate-400">
          {t('campaign.launchers.title')}: {availableLaunchers(c).map((id) => tx(`component.${id}.name`, getLauncher(id).name)).join(', ')}.
        </p>
      </section>

      <section className="mt-7 flex flex-wrap items-center gap-2">
        <h2 className="hud-label mr-2">{t('way.level')}</h2>
        {LEVELS.map((l) => (
          <button key={l} type="button" aria-pressed={c.profile.level === l} title={t(`profile.level.${l}.hint`)} onClick={() => setProfile({ ...c.profile, level: l })} className="btn-secondary px-5 py-2">
            {t(`profile.level.${l}`)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            if (window.confirm(t('campaign.resetConfirm'))) resetCampaign()
          }}
          className="ml-auto mr-28 text-sm text-slate-400 hover:text-rose-300"
        >
          {t('campaign.resetBtn')}
        </button>
      </section>
      <div className="mt-6 pb-10">
        <Disclaimer />
      </div>
    </main>
  )
}
