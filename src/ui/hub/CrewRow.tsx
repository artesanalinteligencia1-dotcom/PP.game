import { CONTRACTS, type CampaignState } from '../../engine/campaign'
import { CREW_IDS } from '../../engine/moon'
import { useT, useTx, type StringKey } from '../../i18n'
import { FACE } from '../moon/faces'

/** The four who fly, and how many times each came back. Whoever is lost has the lamp out for the rest of the career. */
export function CrewRow({ c }: { c: CampaignState }) {
  const t = useT()
  const tx = useTx()
  const { flights, out, rescued } = c.crew
  return (
    <section className="crew-row" aria-label={t('campaign.crew.title')}>
      <h2 className="hud-label">{t('campaign.crew.title')}</h2>
      <ul>
        {CREW_IDS.map((id) => {
          const n = flights[id] ?? 0
          const lost = out[id]
          const where = lost && CONTRACTS.find((k) => k.id === lost)
          return (
            <li key={id} data-out={!!lost || undefined}>
              <figure>
                <img src={FACE[id]} alt="" />
              </figure>
              <div>
                <strong>{t(`moon.crew.${id}`)}</strong>
                {lost ? (
                  <em>
                    {t('campaign.crew.out')}
                    {where && <small>{tx(`contract.${where.id}.title`, where.title)}</small>}
                  </em>
                ) : (
                  <span>{n === 0 ? t('campaign.crew.none') : n === 1 ? t('campaign.crew.one') : t('campaign.crew.many', { n })}</span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <p>
        {rescued.length > 0 && (
          <b>
            {t('campaign.crew.alive')}: {rescued.map((p) => t(`station.${p}` as StringKey)).join(t('station.and'))}.{' '}
          </b>
        )}
        {t('campaign.crew.rule')}
      </p>
    </section>
  )
}
