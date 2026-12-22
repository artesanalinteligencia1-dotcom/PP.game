// Main menu: the launch site at rest behind a vertical, keyboard-friendly menu.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useMusic } from '../../audio/audio'
import { GAME_NAME, GAME_SUBTITLE } from '../../brand'
import { getScenario } from '../../engine/catalog'
import { PROTAGONIST } from '../../i18n/en'
import { useT } from '../../i18n'
import { canQuit, quitGame } from '../../platform/desktop'
import { useGame } from '../../store/game'
import { AndesBackdrop, LaunchPad, SceneryLight, SkyBackdrop, Stars } from '../launch/LaunchScenery'
import { Rocket, makeTimeline } from '../launch/LaunchSequence'
import { spacecraftVisual } from '../spacecraft/visual'
import { ProfileDialog } from './ProfileDialog'
import { PauletLogo } from '../brand/PauletLogo'
import { OnlineLobby } from '../online/OnlinePanel'
import { Ink } from '../moon/quipu'
import './home.css'
import { RealStoryPlayer, TEASER } from '../video/RealStory'

/** The pad on a night with fog. Someone may be standing under the lamp. */
export function MenuBackdrop() {
  const v = useMemo(() => spacecraftVisual(getScenario('earth_watch').baseDesign), [])
  const T = useMemo(() => makeTimeline(10), [])
  return (
    <>
      <svg viewBox="0 0 800 480" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <SceneryLight style="night">
          <SkyBackdrop space={0} />
          <Stars space={0.25} />
          <AndesBackdrop />
          <g transform="translate(140 0)">
            <LaunchPad towerHeight={170} />
          </g>
        </SceneryLight>
        {/* the night here is brown and violet, not blue */}
        <rect width="800" height="480" fill="#3a2430" style={{ mixBlendMode: 'color' }} opacity="0.62" />
        <rect width="800" height="480" fill="#07050b" opacity="0.16" />
        <g transform="translate(540 430)">
          <Rocket launcherId="light" t={0} failAt={null} v={v} T={T} />
        </g>
        <rect width="800" height="480" fill="#07050b" opacity="0.18" />
        <g className="home-lamp">
          <radialGradient id="lamp-pool">
            <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffb060" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lamp-cone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffe2b0" stopOpacity="0.5" />
            <stop offset="1" stopColor="#ffb060" stopOpacity="0.04" />
          </linearGradient>
          <path d="M489 330v100" stroke="#0a0810" strokeWidth="2" />
          <path d="M478 331h12" stroke="#0a0810" strokeWidth="2" />
          <path d="M476 333 L436 431 L520 431 L483 333Z" fill="url(#lamp-cone)" />
          <ellipse cx="478" cy="430" rx="52" ry="9" fill="url(#lamp-pool)" />
          <circle cx="479" cy="333" r="2.6" fill="#fff0cf" />
        </g>
        <g className="home-figure" transform="translate(468 431) scale(0.92)">
          <path d="M-3 0 L-2.6 -9 L-4.4 -9.5 L-4 -17 Q-3.6 -20 -1.4 -20.6 Q-2.6 -22 -2.3 -23.9 Q-1.9 -26 0 -26 Q1.9 -26 2.3 -23.9 Q2.6 -22 1.4 -20.6 Q3.6 -20 4 -17 L4.4 -9.5 L2.6 -9 L3 0 L0.7 0 L0 -8 L-0.7 0Z" fill="#050308" />
        </g>
      </svg>
      <div className="home-fog" />
      <div className="home-fog" />
    </>
  )
}

function MenuItem({ label, hint, onClick, primary }: { label: string; hint?: string; onClick: () => void; primary?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  // the red thread is as long as the word
  useEffect(() => ref.current?.parentElement?.style.setProperty('--w', `${ref.current.offsetWidth + 4}px`), [label])
  return (
    <button type="button" onClick={onClick} className="home-knot" data-primary={primary || undefined}>
      <i />
      <span ref={ref}>{label}</span>
      {hint && <small>{hint}</small>}
    </button>
  )
}

const CREWED = [
  ['lift', 'despegue'],
  ['thread', 'hilo'],
  ['station', 'estacion'],
  ['moon', 'luna'],
] as const

export function HomeScreen() {
  const campaign = useGame((s) => s.campaign)
  const go = useGame((s) => s.go)
  const openLearn = useGame((s) => s.openLearn)
  const startCampaign = useGame((s) => s.startCampaign)
  const startScenario = useGame((s) => s.startScenario)
  const openSettings = useGame((s) => s.openSettings)
  const [newCareer, setNewCareer] = useState(false)
  const [menu, setMenu] = useState<'main' | 'crew' | 'extras'>('main')
  const [online, setOnline] = useState(false)
  const [teaser, setTeaser] = useState(false)
  const navRef = useRef<HTMLElement>(null)
  const t = useT()
  useMusic('home')
  const who = campaign ? `${campaign.profile.title} ${campaign.profile.name}` : `${PROTAGONIST.title} ${PROTAGONIST.name}`

  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
  }, [menu])

  // Up/down arrows move between menu items (keyboard and gamepad-mapped keys).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const items = [...(navRef.current?.querySelectorAll<HTMLElement>('button') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLElement)
    const next = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]
    next?.focus()
    e.preventDefault()
  }

  const rows = menu === 'crew' ? CREWED.length + 1 : menu === 'extras' ? 8 : 7 + (campaign ? 1 : 0) + (canQuit ? 1 : 0)
  const item = (label: string, onClick: () => void, hint?: string, primary?: boolean) => <MenuItem key={label} label={label} hint={hint} onClick={onClick} primary={primary} />

  return (
    <main className="home">
      <MenuBackdrop />
      <div className="home-shade" />
      <Ink />
      <header className="home-name">
        <h1 aria-label={GAME_NAME}>
          <PauletLogo height={86} />
        </h1>
        <p>{GAME_SUBTITLE}</p>
      </header>
      {/* the cord ends below the last knot */}
      <div className="home-cord" style={{ height: 262 + (menu === 'crew' ? 88 : 0) + rows * (menu === 'main' ? 50 : 54) }} />
      <nav ref={navRef} onKeyDown={onKey} className="home-nav" data-many={menu === 'main' || undefined} aria-label={t('home.menuLabel')}>
        {menu === 'crew' && <h2>{t('home.crew')}</h2>}
          {menu === 'main' ? (
            <>
              {campaign ? item(t('home.continue'), () => go('campaign'), `${campaign.profile.title} ${campaign.profile.name}`, true) : item(t('home.newCareer'), () => setNewCareer(true), t('home.newCareer.first'), true)}
              {campaign && item(t('home.newCareer'), () => setNewCareer(true), t('home.newCareer.replace'))}
              {item(t('home.crew'), () => setMenu('crew'), t('home.crew.hint'))}
              {item(t('home.free'), () => go('free'), t('home.free.hint'))}
              {item(t('home.online'), () => setOnline(true), t('home.online.hint'))}
              {item(t('home.learn'), () => openLearn('orbit'), t('home.learn.hint'))}
              {item(t('home.extras'), () => setMenu('extras'), t('home.extras.hint'))}
              {item(t('home.settings'), () => openSettings(true), t('home.settings.hint'))}
              {canQuit && item(t('home.quit'), () => void quitGame())}
            </>
          ) : menu === 'crew' ? (
            <>
              {CREWED.map(([id, proto]) => item(t(`home.${id}`), () => window.location.assign(`?proto=${proto}`), t(`home.${id}.hint`)))}
              {item(t('home.back'), () => setMenu('main'))}
            </>
          ) : (
            <>
              {item(t('home.rocket'), () => go('rocket'), t('home.rocket.hint'))}
              {item(t('home.astro'), () => go('astro'), t('home.astro.hint'))}
              {item(t('home.intro'), () => go('intro'), t('home.intro.hint'))}
              {item(t('home.teaser'), () => setTeaser(true), t('home.teaser.hint'))}
              {item(t('home.nasa'), () => openLearn('nasa'), t('home.nasa.hint'))}
              {item(t('home.legacy'), () => openLearn('paulet'), t('home.legacy.hint'))}
              {item(t('home.sandbox'), () => startScenario('sandbox'), t('home.sandbox.hint'))}
              {item(t('home.back'), () => setMenu('main'))}
            </>
          )}
        </nav>
      <aside className="home-program">
        {campaign && (
          <dl>
            {[
              [t('home.funds'), `$${campaign.fundsM} M`],
              [t('home.prestige'), String(campaign.prestige)],
              [t('home.contracts'), String(Object.keys(campaign.completed).length)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <p>{campaign ? `${who}, ${t('home.director')}` : t('home.pitch')}</p>
        <p>{t('home.fictional')}</p>
      </aside>
      <p className="home-note">{t('home.disclaimer')}</p>
      {online && <OnlineLobby onClose={() => setOnline(false)} />}
      {teaser && <RealStoryPlayer id={TEASER} onClose={() => setTeaser(false)} />}
      {newCareer && (
        <ProfileDialog
          title={t('home.newCareer')}
          confirm={t('home.newCareer.confirm')}
          initial={{ name: PROTAGONIST.name, title: 'Dr.', level: 'cadet' }}
          onCancel={() => setNewCareer(false)}
          onConfirm={(p) => {
            setNewCareer(false)
            startCampaign(p)
          }}
        />
      )}
    </main>
  )
}
