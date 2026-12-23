import { useEffect, useRef } from 'react'
import { clamp } from '../moon/shared'

/** What the player's hands do, whatever they hold: keys, a mouse or a finger. */
export interface Hands {
  /** keys: −1..1, up is positive */
  x: number
  y: number
  /** pointer: −1..1 from the centre of the window, up is positive */
  px: number
  py: number
  /** the pointer moved last, not the keys */
  ptr: boolean
  down: boolean
}
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] }

export function useHands(press?: () => void) {
  const hands = useRef<Hands>({ x: 0, y: 0, px: 0, py: 0, ptr: false, down: false })
  const onPress = useRef(press)
  onPress.current = press
  useEffect(() => {
    const h = hands.current
    const held = new Set<string>()
    const read = () => {
      h.x = clamp([...held].reduce((t, k) => t + KEYS[k][0], 0), -1, 1)
      h.y = clamp([...held].reduce((t, k) => t + KEYS[k][1], 0), -1, 1)
    }
    const key = (e: KeyboardEvent) => {
      const on = e.type === 'keydown'
      if (KEYS[e.code]) {
        e.preventDefault()
        if (on) held.add(e.code)
        else held.delete(e.code)
        h.ptr = false
        read()
      } else if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') {
        // a focused button keeps its own Space and Enter
        if (e.target instanceof HTMLButtonElement) return
        e.preventDefault()
        if (on && !e.repeat) onPress.current?.()
        h.down = on
      }
    }
    const move = (e: PointerEvent) => {
      h.px = clamp((e.clientX / window.innerWidth - 0.5) * 2, -1, 1)
      h.py = clamp((0.5 - e.clientY / window.innerHeight) * 2, -1, 1)
      h.ptr = true
    }
    const point = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('button')) return
      move(e)
      h.down = e.type === 'pointerdown'
      if (h.down) onPress.current?.()
    }
    const off = () => {
      held.clear()
      read()
      h.down = false
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerdown', point)
    window.addEventListener('pointerup', point)
    window.addEventListener('pointercancel', off)
    window.addEventListener('blur', off)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerdown', point)
      window.removeEventListener('pointerup', point)
      window.removeEventListener('pointercancel', off)
      window.removeEventListener('blur', off)
    }
  }, [])
  return hands
}
