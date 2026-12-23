// Save file format (versioned). The campaign lives in localStorage; players can also export it to a file and
// import it back (offline backups, moving between the web and desktop builds). Pure: no DOM, testable.
import { t } from '../i18n'
import { CONTRACTS, newRoster, type CampaignState, type CrewRoster } from '../engine/campaign'
import { CREW_IDS, type CrewId } from '../engine/moon'
import { GAME_NAME } from '../brand'

export const SAVE_FORMAT = 'ppgame-save'
export const SAVE_VERSION = 1

export interface SaveFile {
  format: typeof SAVE_FORMAT
  saveVersion: number
  savedAt: string
  campaign: CampaignState
}

export function toSaveFile(c: CampaignState, now = new Date()): SaveFile {
  return { format: SAVE_FORMAT, saveVersion: SAVE_VERSION, savedAt: now.toISOString(), campaign: c }
}

export function saveFileName(c: CampaignState, now = new Date()) {
  const who = c.profile.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'player'
  return `ppgame-${who}-${now.toISOString().slice(0, 10)}.json`
}

const RANKS = ['Fail', 'Partial', 'Success', 'Outstanding']
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const KNOWN_CONTRACTS = new Set(CONTRACTS.map((c) => c.id))

/**
 * Careers saved before the crewed missions have no roster: everyone can fly.
 * Flight 4 used to take people for good; its escape tower works now, so whoever was lost there comes back.
 */
function readRoster(raw: unknown): CrewRoster {
  const out = newRoster()
  const r = raw as Partial<CrewRoster> | undefined
  if (!r || typeof r !== 'object') return out
  for (const id of CREW_IDS) {
    if (num(r.flights?.[id])) out.flights[id] = r.flights![id]
    if (typeof r.out?.[id] === 'string' && r.out[id] !== 'crew_launch') out.out[id] = r.out[id]
  }
  if (Array.isArray(r.rescued)) out.rescued = r.rescued.filter((x) => x === 'nina' || x === 'tito')
  const f = r.flying
  const crewed = f && CONTRACTS.some((c) => c.id === f.contractId && c.kind === 'crewed')
  if (f && crewed && Array.isArray(f.crew) && f.crew.length === 2 && f.crew.every((id) => CREW_IDS.includes(id))) out.flying = { contractId: f.contractId, crew: [f.crew[0], f.crew[1]] as [CrewId, CrewId] }
  return out
}

/** Validates (and migrates, when the format grows) a campaign. Throws an Error with a player-readable message. */
export function validateCampaign(raw: unknown): CampaignState {
  const c = raw as CampaignState
  const fail = (why: string): never => {
    throw new Error(t('save.damaged', { why }))
  }
  if (!c || typeof c !== 'object') fail('no campaign')
  if (c.version !== 1) fail(`unknown campaign version ${String(c.version)}`)
  const p = c.profile
  if (!p || typeof p.name !== 'string' || !['Dr.', 'Eng.'].includes(p.title) || !['cadet', 'researcher', 'director'].includes(p.level)) fail('profile')
  if (!num(c.fundsM) || !num(c.prestige) || !num(c.boostersLanded)) fail('numbers')
  if (!c.trust || !['agency', 'commercial', 'foundation'].every((k) => num(c.trust[k as keyof typeof c.trust]))) fail('investor trust')
  if (!c.completed || typeof c.completed !== 'object') fail('contracts')
  const completed: CampaignState['completed'] = {}
  for (const [id, r] of Object.entries(c.completed)) {
    if (!r || !num(r.best) || !num(r.seed) || !num(r.runs) || !RANKS.includes(r.rank)) fail(`contract ${id}`)
    if (KNOWN_CONTRACTS.has(id)) completed[id] = { best: r.best, rank: r.rank, seed: r.seed, runs: r.runs } // retired contracts are dropped
  }
  if (!Array.isArray(c.unlocked) || !c.unlocked.every((u) => typeof u === 'string')) fail('unlocked technology')
  if (!Array.isArray(c.history)) fail('history')
  return {
    version: 1,
    profile: { name: p.name.slice(0, 40), title: p.title, level: p.level, ...(CREW_IDS.includes(p.who as CrewId) && { who: p.who }) },
    fundsM: c.fundsM,
    prestige: c.prestige,
    trust: { agency: c.trust.agency, commercial: c.trust.commercial, foundation: c.trust.foundation },
    completed,
    unlocked: c.unlocked,
    boostersLanded: c.boostersLanded,
    crew: readRoster(c.crew),
    history: c.history,
  }
}

/** Parses an exported save file (or a bare campaign object from older builds). */
export function parseSaveFile(text: string): CampaignState {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(t('save.notJson', { game: GAME_NAME }))
  }
  const f = data as Partial<SaveFile>
  if (f && f.format === SAVE_FORMAT) {
    if (!num(f.saveVersion) || f.saveVersion! > SAVE_VERSION) throw new Error(t('save.newer', { game: GAME_NAME }))
    return validateCampaign(f.campaign)
  }
  return validateCampaign(data)
}
