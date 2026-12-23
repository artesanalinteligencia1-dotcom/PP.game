import { useEffect, useRef, type MutableRefObject } from 'react'
import { useReducedMotion } from '../../store/settings'
import { createAlive, type Alive } from './alive'
import { RECIPES } from './recipes'

/** A painting that breathes. It draws over its parent's still picture, which stays if there is no WebGL or motion is reduced. */
export function Living({ name, src, fill, kick }: { name: string; src: string; fill?: boolean; kick?: MutableRefObject<number> }) {
  const box = useRef<HTMLDivElement>(null)
  const calm = useReducedMotion()
  useEffect(() => {
    const recipe = RECIPES[name]
    const host = box.current
    if (!recipe || calm || !host) return
    let living: Alive | null = null
    let raf = 0
    let off = false
    const canvas = document.createElement('canvas')
    const image = new Image()
    image.onload = () => {
      if (off) return
      const size = () => {
        const k = Math.min(1.5, devicePixelRatio || 1)
        canvas.width = fill ? image.width : Math.max(2, Math.round(host.clientWidth * k))
        canvas.height = fill ? image.height : Math.max(2, Math.round(host.clientHeight * k))
      }
      size()
      living = createAlive(canvas, image, recipe, fill)
      if (!living) return
      host.append(canvas)
      const watch = new ResizeObserver(size)
      watch.observe(host)
      let start = 0
      const loop = (now: number) => {
        start ||= now
        if (kick) kick.current *= 0.86
        living!.draw((now - start) / 1000, kick?.current ?? 0)
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
      stop = () => watch.disconnect()
    }
    let stop = () => {}
    image.src = src
    return () => {
      off = true
      cancelAnimationFrame(raf)
      stop()
      living?.dispose()
      canvas.remove()
    }
  }, [name, src, fill, calm, kick])
  return <div ref={box} className="alive" aria-hidden />
}
