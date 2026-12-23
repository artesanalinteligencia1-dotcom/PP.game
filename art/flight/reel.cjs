// Draws the moving paintings frame by frame, one mp4 per shot (no AI, no screen recording: the same shader as the game).
// The dev server has to be running. Run: node art/flight/reel.cjs <paintings folder> <out folder> <puppeteer-core> <chrome> [shot ...]
const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')
const [from, out, lib, chrome, ...only] = process.argv.slice(2)
const FPS = 30
// painting, seconds, where its own clock starts, knocks (seconds)
const SHOTS = [
  ['limb_earth', 4, 2],
  ['view_hurricane', 4.5, 3],
  ['view_fire', 4.5, 2],
  ['next_thread', 5, 2],
  ['next_shadow', 6, 3],
  ['next_alone', 5, 3],
  ['next_station', 6.5, 3, [2.2, 2.8, 3.4]],
]
async function film(i) {
  const [name, secs, start, hits = []] = SHOTS[i]
  const b = await require(lib).launch({ executablePath: chrome, headless: 'new', args: ['--enable-gpu', '--mute-audio'] })
  try {
    const p = await b.newPage()
    await p.goto('http://localhost:5173/', { waitUntil: 'domcontentloaded' })
    const png = 'data:image/png;base64,' + fs.readFileSync(path.join(from, `${name}.png`)).toString('base64')
    await p.evaluate(
      async (name, src) => {
        const { createAlive } = await import('/src/ui/watch/alive.ts')
        const { RECIPES } = await import('/src/ui/watch/recipes.ts')
        const image = new Image()
        image.src = src
        await image.decode()
        const c = Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 })
        const a = createAlive(c, image, RECIPES[name])
        window.frame = (t, k) => (a.draw(t, k), c.toDataURL('image/jpeg', 0.94).split(',')[1])
      },
      name,
      png,
    )
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', `${FPS}`, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', path.join(out, `r_${i}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] })
    for (let f = 0; f < Math.round(secs * FPS); f++) {
      const t = f / FPS
      const kick = Math.max(0, ...hits.map((h) => (t >= h ? Math.exp(-(t - h) * 9) : 0)))
      const jpg = Buffer.from(await p.evaluate((t, k) => window.frame(t, k), start + t, kick), 'base64')
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once('drain', r))
    }
    ff.stdin.end()
    await new Promise((r) => ff.on('close', r))
    console.log(name)
  } finally {
    await b.close()
  }
}
;(async () => {
  for (const i of only.length ? only.map(Number) : SHOTS.keys()) await film(i)
})()
