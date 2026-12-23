import { createContext, useContext, useMemo, useState } from 'react'
import { INVESTORS, type InvestorId } from '../../engine/campaign'
import type { CrewedOutcome, CrewedReward } from '../../engine/crewed'
import type { CrewId } from '../../engine/moon'
import { useT, useTx } from '../../i18n'

/**
 * A crewed mission can be flown two ways: for practice (from the menu, nothing is kept) or inside the career, where the
 * ship is paid when you leave and whoever is lost stays lost. The missions only know this trip; `null` = practice.
 */
export interface Trip {
  costM: number
  seed: number
  /** the most stars this contract has had */
  best: number
  /** who never flies again */
  out: Partial<Record<CrewId, string>>
  /** the character the player chose, while they can still fly */
  you?: CrewId
  depart: (crew: [CrewId, CrewId]) => void
  report: (o: CrewedOutcome) => void
  abandon: () => void
  /** what the flight cost and brought, once it is over */
  bill: CrewedReward | null
}
export const Career = createContext<Trip | null>(null)
export const useCareer = () => useContext(Career)

/** Every flight is different; ?seed=… repeats one, and a career flight has its own. */
export function useSeed(run: number) {
  const trip = useCareer()
  const own = trip?.seed
  return useMemo(() => {
    const fixed = new URLSearchParams(window.location.search).get('seed')
    return fixed ? Number(fixed) || 1 : (own ?? 1 + Math.floor(Math.random() * 1e6 + run))
  }, [run, own])
}

const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)}`
const money = (n: number) => `${n < 0 ? '−' : '+'}$${Math.abs(n)} M`

/** The account of the flight, on its last page. */
export function Bill({ bill }: { bill: CrewedReward }) {
  const t = useT()
  const tx = useTx()
  const rows: [string, string, boolean][] = [[money(-bill.costM), t('career.bill.ship'), false]]
  if (bill.payM > 0) rows.push([money(bill.payM), t(bill.refund ? 'career.bill.refund' : bill.half ? 'career.bill.half' : 'career.bill.pay'), true])
  if (bill.prestige) rows.push([signed(bill.prestige), t('career.bill.prestige'), bill.prestige > 0])
  for (const [id, n] of Object.entries(bill.trust) as [InvestorId, number][]) if (n) rows.push([signed(n), t('career.bill.trust', { who: tx(`investor.${id}.name`, INVESTORS[id].name) }), n > 0])
  return (
    <ul className="career-bill">
      {rows.map(([n, what, good]) => (
        <li key={what} data-good={good || undefined}>
          <b>{n}</b> {what}
        </li>
      ))}
    </ul>
  )
}

/** The way out. In the career, leaving in the middle of a flight has a price, and it says so first. */
export function Leave({ flying, onExit }: { flying: boolean; onExit: () => void }) {
  const t = useT()
  const trip = useCareer()
  const [ask, setAsk] = useState(false)
  if (ask && flying && trip)
    return (
      <div className="moon-leave" role="alertdialog" aria-label={t('moon.exit')}>
        <p>{t('career.leave', { cost: trip.costM })}</p>
        <button type="button" className="moon-go" autoFocus onClick={() => setAsk(false)}>
          {t('career.leave.no')}
        </button>
        <button
          type="button"
          className="moon-alt"
          onClick={() => {
            trip.abandon()
            onExit()
          }}
        >
          {t('career.leave.yes')}
        </button>
      </div>
    )
  return (
    <button
      type="button"
      className="moon-exit"
      data-sound="back"
      onClick={(e) => {
        // the space bar flies the ship: it must not press this button again
        e.currentTarget.blur()
        if (trip && flying) setAsk(true)
        else onExit()
      }}
    >
      {t('moon.exit')}
    </button>
  )
}
