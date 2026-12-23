/** After "Show me": scroll to the section that fixes the problem and make it pulse, so the next step is obvious. */
export function pointAt(focus?: string) {
  if (!focus) return
  window.setTimeout(() => {
    const el = document.querySelector<HTMLElement>(`[data-focus="${focus}"]`)
    if (!el) return
    // a long section is read from its top, under the header; a short one goes to the middle
    const long = el.getBoundingClientRect().height > window.innerHeight * 0.7
    el.style.scrollMarginTop = '120px'
    el.scrollIntoView({ block: long ? 'start' : 'center', behavior: document.querySelector('.reduce-motion') ? 'auto' : 'smooth' })
    el.classList.remove('focus-pulse')
    void el.offsetWidth
    el.classList.add('focus-pulse')
    window.setTimeout(() => el.classList.remove('focus-pulse'), 3000)
  }, 550)
}
