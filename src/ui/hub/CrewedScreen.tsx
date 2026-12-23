import { Suspense, lazy, useMemo, useState, type ComponentType } from 'react'
import { CONTRACTS } from '../../engine/campaign'
import type { CrewedReward } from '../../engine/crewed'
import { useGame } from '../../store/game'
import { Career, type Trip } from '../moon/career'

type Mission = ComponentType<{ onExit: () => void }>
const MISSIONS: Record<string, Mission> = {
  crew_launch: lazy(() => import('../moon/LiftGame')),
  crew_thread: lazy(() => import('../moon/ThreadGame')),
  crew_station: lazy(() => import('../moon/StationGame')),
  crew_moon: lazy(() => import('../moon/MoonGame')),
}

/** A crewed mission flown as a contract of the career. It fills the window: it does not live on the 16:9 stage. */
export function CrewedScreen() {
  const id = useGame((s) => s.contractId)!
  const seed = useGame((s) => s.seed)
  const out = useGame((s) => s.campaign!.crew.out)
  const best = useGame((s) => s.campaign!.completed[id]?.best ?? 0)
  const who = useGame((s) => s.campaign!.profile.who)
  const you = who && !out[who] ? who : undefined
  const { departCrew, finishCrew, abandonCrew, go } = useGame.getState()
  const [bill, setBill] = useState<CrewedReward | null>(null)
  const costM = CONTRACTS.find((k) => k.id === id)!.costM!
  const trip = useMemo<Trip>(() => ({ costM, seed, best, out, you, bill, depart: departCrew, report: (o) => setBill(finishCrew(o)), abandon: abandonCrew }), [costM, seed, best, out, you, bill, departCrew, finishCrew, abandonCrew])
  const Game = MISSIONS[id]
  return (
    <Career.Provider value={trip}>
      <Suspense fallback={null}>
        <Game onExit={() => go(bill ? 'next' : 'campaign')} />
      </Suspense>
    </Career.Provider>
  )
}
