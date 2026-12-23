import { audio } from '../../audio/audio'

/** The noise of an open radio, and the note of whoever is behind it. Silent when the game is muted. */
export function ether() {
  let ctx: AudioContext | null = null
  let hiss: GainNode | null = null
  let note: GainNode | null = null
  const start = () => {
    if (audio.muted) return false
    if (ctx) return true
    try {
      ctx = new AudioContext()
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = buf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.loop = true
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.value = 1500
      band.Q.value = 0.6
      hiss = ctx.createGain()
      hiss.gain.value = 0
      src.connect(band).connect(hiss).connect(ctx.destination)
      src.start()
      note = ctx.createGain()
      note.gain.value = 0
      note.connect(ctx.destination)
      for (const hz of [392, 588]) {
        const o = ctx.createOscillator()
        o.frequency.value = hz
        o.connect(note)
        o.start()
      }
      return true
    } catch {
      ctx = null
      return false
    }
  }
  return {
    /** both 0..1 */
    set(noise: number, voice: number) {
      if (!start()) return ctx && hiss!.gain.setTargetAtTime(0, ctx.currentTime, 0.05)
      const v = audio.volumes.fx
      hiss!.gain.setTargetAtTime(noise * 0.11 * v, ctx!.currentTime, 0.05)
      note!.gain.setTargetAtTime(voice * 0.035 * v, ctx!.currentTime, 0.06)
    },
    stop: () => void ctx?.close().catch(() => {}),
  }
}
