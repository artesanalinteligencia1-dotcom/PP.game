// Ranking on this device: the five best flights of each mission (localStorage).
import type { MissionScore, Rank } from '../engine/score'
import type { MissionState } from '../engine/simulate'
import type { Scenario } from '../engine/types'

export interface BoardEntry {
  score: number
  rank: Rank
  seed: number
  date: string
  summary: string
  /** Who flew it: empty = solo; otherwise the team (player names online, "Team of n" on one device). */
  who?: string
}
export const BOARD_KEY = 'ppgame.leaderboard.v1'

export function loadBoard(): Record<string, BoardEntry[]> {
  try {
    return JSON.parse(localStorage.getItem(BOARD_KEY) ?? '{}') as Record<string, BoardEntry[]>
  } catch {
    return {}
  }
}

/** Puts a flight in the ranking (once) and returns the five best of that mission. */
export function saveEntry(mission: MissionState, score: MissionScore, scenario: Scenario, who = mission.team ? `team:${new Set(Object.values(mission.team.holders).filter((h) => h > 0)).size}` : ''): BoardEntry[] {
  const all = loadBoard()
  const summary = mission.design.instruments.map((i) => i.id).join('+') + ` · ${mission.design.orbitId} · ${mission.design.launcherId}`
  const entry: BoardEntry = { score: score.total, rank: score.rank, seed: mission.seed, date: new Date().toISOString().slice(0, 10), summary, who }
  const list = [...(all[scenario.id] ?? []).filter((e) => !(e.seed === entry.seed && e.summary === entry.summary && e.score === entry.score)), entry].sort((a, b) => b.score - a.score).slice(0, 5)
  all[scenario.id] = list
  try {
    localStorage.setItem(BOARD_KEY, JSON.stringify(all))
  } catch {
    /* storage unavailable: keep in memory only */
  }
  return list
}
