import { audio, useMuted } from '../audio/audio'
import { useT } from '../i18n'

export function SoundToggle() {
  const muted = useMuted()
  const t = useT()
  return (
    <button
      type="button"
      onClick={() => audio.setMuted(!muted)}
      className="corner"
      aria-pressed={!muted}
      aria-label={muted ? t('sound.unmute') : t('sound.mute')}
      title={muted ? t('sound.off') : t('sound.on')}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3.5 9.4 7.6 9 12.4 4.8 12.1 19.4 7.4 15.2 3.4 14.8Z" fill="currentColor" />
        {muted ? <path d="M16 9.2 21 14.9M21.2 9 15.8 15" /> : <path d="M15.6 9.2c1.5 1.6 1.5 4 0 5.8M18.4 6.8c3 3 3 7.6-.2 10.6" />}
      </svg>
    </button>
  )
}
