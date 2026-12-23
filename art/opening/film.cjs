// Draws the shot of the red thread (thread.html) as numbered frames. Run: node art/opening/film.cjs <out folder> <puppeteer-core> <chrome> [from to]
const path = require('path')
const fs = require('fs')
const { pathToFileURL } = require('url')

const [out, puppeteerPath, chrome, from = 27.6, to = 36.4] = process.argv.slice(2)
const FPS = 24
;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await require(puppeteerPath).launch({ executablePath: chrome, headless: 'new', args: ['--allow-file-access-from-files'] })
  const page = await browser.newPage()
  await page.setViewport({ width: 1280, height: 720 })
  await page.goto(pathToFileURL(path.join(__dirname, 'thread.html')).href, { waitUntil: 'networkidle0' })
  const n = Math.round((to - from) * FPS)
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.draw(t), +from + i / FPS)
    await page.screenshot({ path: path.join(out, `f${String(i).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 94 })
  }
  await browser.close()
  console.log(n, 'frames')
})()
