import { useEffect, useRef, useState } from 'react'
import { audio } from '../../audio/audio'
import { clamp } from '../moon/shared'

const HOLD_S = 1.5

/** You do not click a rocket: you hold until it lights. Letting go backs out. */
export function HoldGo({ label, onGo }: { label: string; onGo: () => void }) {
  const el = useRef<HTMLButtonElement>(null)
  const [held, setHeld] = useState(false)
  const v = useRef(0)
  const go = useRef(onGo)
  go.current = onGo
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let beat = 0
    const loop = (now: number) => {
      const dt = clamp((now - last) / 1000, 0, 0.05)
      last = now
      v.current = Math.max(0, Math.min(1, v.current + (held ? dt / HOLD_S : -dt * 2)))
      el.current?.style.setProperty('--v', String(v.current))
      if (held && v.current * 4 >= beat + 1) {
        beat++
        audio.play('switch')
      }
      if (v.current >= 1) return go.current()
      if (held || v.current > 0) raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [held])
  useEffect(() => {
    if (!held) return
    const off = () => setHeld(false)
    window.addEventListener('pointerup', off)
    window.addEventListener('pointercancel', off)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('pointerup', off)
      window.removeEventListener('pointercancel', off)
      window.removeEventListener('blur', off)
    }
  }, [held])
  return (
    <button
      ref={el}
      type="button"
      autoFocus
      className="moon-go hold-go"
      data-held={held || undefined}
      onPointerDown={() => {
        audio.unlock()
        setHeld(true)
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return
        e.preventDefault()
        if (!e.repeat) setHeld(true)
      }}
      onKeyUp={() => setHeld(false)}
      // a screen reader presses without holding
      onClick={(e) => e.detail === 0 && !held && v.current === 0 && onGo()}
    >
      {label}
    </button>
  )
}
