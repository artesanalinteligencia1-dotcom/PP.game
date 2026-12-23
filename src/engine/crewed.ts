// The crewed missions inside the career. You pay for the ship when you leave, you are paid for what you bring back, and
// whoever is lost never flies again in that career. Pure functions over CampaignState.
import { CONTRACTS, INVESTORS, contractStatus, clampTrust, flyers, trustMultiplier, type CampaignState, type ContractDef, type InvestorId, type Reward } from './campaign'
import type { CrewId } from './moon'
import type { Rank } from './score'
import { M, ref, type Msg } from './text'

export interface CrewedOutcome {
  /** 0..3, as each mission counts them: people weigh more than money */
  stars: number
  valueM: number
  /** who will not fly again */
  hurt: CrewId | null
  /** strangers brought back alive */
  rescued?: string[]
  /** it never got past the start: the insurance pays the ship back and nobody is blamed */
  refund?: boolean
}

export interface CrewedReward extends Reward {
  costM: number
  payM: number
  /** the contract had already paid once: this flight earned half */
  half?: boolean
  /** `payM` is the insurance */
  refund?: boolean
}

const RANKS: Rank[] = ['Fail', 'Partial', 'Success', 'Outstanding']
/** Prestige by stars. A later flight only adds what it did better. */
export const CREWED_PRESTIGE = [0, 10, 50, 80]
export const LOST_PRESTIGE = 30
export const ABANDON_PRESTIGE = 10
/** Only the first flight that brings something back is paid in full: leaving people behind is not a way to earn twice. */
export const REPEAT_PAY = 0.5

const NAMES: Record<string, string> = { goicochea: 'Pedro Goicochea', chicho: 'Chicho', roberto: 'Roberto', franchesca: 'Franchesca', nina: 'Nina', tito: 'Tito' }
const crewName = (id: CrewId) => ref(`moon.crew.${id}`, NAMES[id])

const round1 = (x: number) => Math.round(x * 10) / 10
const contract = (id: string) => CONTRACTS.find((k) => k.id === id)!

export function canDepart(state: CampaignState, c: ContractDef): { ok: boolean; why?: Msg } {
  if (contractStatus(state, c) === 'locked') return { ok: false, why: M('campaign.why.contract') }
  if (flyers(state).length < 2) return { ok: false, why: M('campaign.why.crew') }
  if (state.fundsM < c.costM!) return { ok: false, why: M('campaign.why.ship', { missing: round1(c.costM! - state.fundsM) }) }
  return { ok: true }
}

/** The hatch closes: the ship is paid, whatever happens next. */
export function departCrewed(state: CampaignState, contractId: string, crew: [CrewId, CrewId]): CampaignState {
  const c = contract(contractId)
  if (state.crew.flying || crew[0] === crew[1] || crew.some((id) => state.crew.out[id]) || !canDepart(state, c).ok) return state
  return { ...state, fundsM: round1(state.fundsM - c.costM!), crew: { ...state.crew, flying: { contractId, crew } } }
}

function withTrust(state: CampaignState, delta: Partial<Record<InvestorId, number>>) {
  return Object.fromEntries((Object.keys(INVESTORS) as InvestorId[]).map((id) => [id, clampTrust(state.trust[id] + (delta[id] ?? 0))])) as CampaignState['trust']
}

export function applyCrewedResult(state: CampaignState, o: CrewedOutcome): { state: CampaignState; reward: CrewedReward } {
  const { contractId, crew } = state.crew.flying!
  const c = contract(contractId)
  const client = c.client as InvestorId
  const prev = state.completed[contractId]
  const best = Math.min(3, prev?.best ?? 0)
  const payM = o.refund ? c.costM! : round1(o.valueM * trustMultiplier(state.trust[client]) * (best > 0 ? REPEAT_PAY : 1))
  const earned = Math.max(0, CREWED_PRESTIGE[o.stars] - CREWED_PRESTIGE[best])
  const prestige = Math.max(-state.prestige, earned - (o.hurt ? LOST_PRESTIGE : 0))
  const saved = (o.rescued ?? []).filter((id) => !state.crew.rescued.includes(id))
  const trust: Partial<Record<InvestorId, number>> = {}
  const add = (id: InvestorId, n: number) => n && (trust[id] = (trust[id] ?? 0) + n)
  add(client, o.stars >= 2 ? 8 : o.stars === 0 && !o.refund ? -8 : 0)
  if (o.hurt) {
    add('agency', -10)
    add('foundation', -6)
  }
  add('foundation', saved.length * 5)
  const notes: Msg[] = []
  if (o.hurt) notes.push(M('campaign.note.lost', { name: crewName(o.hurt) }))
  for (const id of saved) notes.push(M('campaign.note.rescued', { name: NAMES[id] ?? id }))
  const flights = { ...state.crew.flights }
  for (const id of crew) if (id !== o.hurt) flights[id] = (flights[id] ?? 0) + 1
  const better = !prev || o.stars > best
  const fundsM = round1(payM - c.costM!)
  return {
    state: {
      ...state,
      fundsM: round1(state.fundsM + payM),
      prestige: state.prestige + prestige,
      trust: withTrust(state, trust),
      completed: { ...state.completed, [contractId]: { best: better ? o.stars : prev.best, rank: better ? RANKS[o.stars] : prev.rank, seed: 0, runs: (prev?.runs ?? 0) + 1 } },
      crew: { flights, out: o.hurt ? { ...state.crew.out, [o.hurt]: contractId } : state.crew.out, rescued: [...state.crew.rescued, ...saved], flying: null },
      history: [...state.history, { contractId, score: o.stars, rank: RANKS[o.stars], fundsM, prestige }],
    },
    reward: { fundsM, costM: c.costM!, payM, half: best > 0 && !o.refund, ...(o.refund && { refund: true }), prestige, trust, unlocked: [], notes },
  }
}

/** Walking out in the middle of a flight, or closing the game: the two come home, the ship and the good name do not. */
export function abandonCrewed(state: CampaignState): { state: CampaignState; reward: CrewedReward } {
  const { contractId } = state.crew.flying!
  const c = contract(contractId)
  const client = c.client as InvestorId
  const prestige = -Math.min(state.prestige, ABANDON_PRESTIGE)
  const trust = { [client]: -8 } as CrewedReward['trust']
  return {
    state: {
      ...state,
      prestige: state.prestige + prestige,
      trust: withTrust(state, trust),
      crew: { ...state.crew, flying: null },
      history: [...state.history, { contractId, score: 0, rank: 'Fail', fundsM: -c.costM!, prestige }],
    },
    reward: { fundsM: -c.costM!, costM: c.costM!, payM: 0, prestige, trust, unlocked: [], notes: [M('campaign.note.abandoned')] },
  }
}
