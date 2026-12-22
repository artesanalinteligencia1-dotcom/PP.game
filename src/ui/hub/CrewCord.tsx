import { CONTRACTS, type CampaignState } from '../../engine/campaign'
import { CREW_IDS } from '../../engine/moon'
import { useT, useTx, type StringKey } from '../../i18n'
import { FACE } from '../moon/faces'

/**
 * The four who fly hang from the same cord: a knot for each time they came back. Whoever is lost hangs from a cord that
 * was cut, with the lamp out, for the rest of the career.
 */
export function CrewCord({ c }: { c: CampaignState }) {
  const t = useT()
  const tx = useTx()
  const { flights, out, rescued } = c.crew
  return (
    <section className="crew-cord" aria-label={t('campaign.crew.title')}>
      <h2 className="hud-label">{t('campaign.crew.title')}</h2>
      <ul>
        {CREW_IDS.map((id) => {
          const n = flights[id] ?? 0
          const lost = out[id]
          const where = lost && CONTRACTS.find((k) => k.id === lost)
          return (
            <li key={id} data-out={!!lost || undefined}>
              <i className="crew-line" aria-hidden />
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
                {n > 0 && (
                  <span className="crew-knots" aria-hidden>
                    {Array.from({ length: Math.min(n, 6) }, (_, i) => (
                      <i key={i} />
                    ))}
                  </span>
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
