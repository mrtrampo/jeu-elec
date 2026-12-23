// Vérification navigateur de la page de tutoriel « lampe-court-circuitee » :
// la maquette 3D doit se câbler à plat (flatWires), ne JAMAIS court-circuiter
// la pile (short = 0, fils du pont froids), éteindre la lampe détournée quand
// le pont est fermé et la rallumer quand il s'ouvre, pendant que l'autre
// lampe reste allumée.
//
// Prérequis : serveur dev (npx vite --port 5199 --strictPort) + chromium
// headless Playwright + playwright-core hors dépôt, comme scripts/e2e-smoke.mjs.
// Lancement : node scripts/e2e/e2e-lampecc.mjs
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ??
    'playwright-core'
).then((m) => (m.chromium ? m : m.default))
import { homedir } from 'node:os'

const EXE = process.env.CHROME_BIN
  ?? `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`
const APP = process.env.APP_URL ?? 'http://localhost:5199/'

const ok = (cond, msg) => {
  console.log((cond ? 'OK   ' : 'ÉCHEC ') + msg)
  if (!cond) process.exitCode = 1
}

const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' })
page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message))
page.on('dialog', (d) => d.accept())
await page.goto(APP, { waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 15000 })
await page.keyboard.press('Escape') // ferme l'auto-tutoriel du niveau courant
await page.evaluate(() => window.__unlockAll())
// Rang 38 (index 37) : l38 « Cache-cache », pourvoyeur de la page découverte.
await page.evaluate(() => window.__goto(37))
await page.waitForFunction(() => typeof window.__tut3dState === 'function', null, { timeout: 15000 })

// La page affichée est bien « La lampe court-circuitée ».
const notion = await page.evaluate(() => document.querySelector('#tutorial-page h3')?.textContent?.trim() ?? '')
ok(notion === 'La lampe court-circuitée', `page affichée : « ${notion || 'introuvable'} »`)

// Échantillonne ~6 s d'animation (le pont s'ouvre et se ferme tout seul).
const samples = await page.evaluate(async () => {
  const out = []
  for (let i = 0; i < 60; i++) {
    out.push(window.__tut3dState())
    await new Promise((r) => setTimeout(r, 100))
  }
  return out
})
ok(samples.every((s) => s.flatWires), `câblage à plat (flatWires) sur tous les échantillons`)
const maxShort = Math.max(...samples.map((s) => s.short))
ok(maxShort < 0.02, `pile jamais court-circuitée (short max = ${maxShort.toFixed(3)})`)
const maxGlow = Math.max(...samples.map((s) => s.dangerGlow))
ok(maxGlow < 0.12, `fils du pont restent froids (lueur max = ${maxGlow.toFixed(3)})`)
// lamps[0] = pièce 1 (lampe du centre), lamps[1] = pièce 2 (lampe détournée).
const lampA = samples.map((s) => s.lamps[0].lit)
const lampB = samples.map((s) => s.lamps[1].lit)
// switches[0].progress : 0 = fermé (poids 1), 1 = ouvert (lame levée). Donc le
// pont est fermé quand la progression est basse.
const swClosed = samples.map((s) => s.switches[0].progress < 0.5)
const closedSeen = swClosed.some(Boolean), openSeen = swClosed.some((c) => !c)
ok(closedSeen && openSeen, `le pont oscillant est passé par fermé et ouvert`)
const aOn = Math.max(...lampA)
const bOffWhenClosed = swClosed.some((c, i) => c && lampB[i] < 0.15)
const bOnWhenOpen = swClosed.some((c, i) => !c && lampB[i] > 0.5)
const aAlwaysOn = lampA.every((k) => k > 0.8)
ok(aOn > 0.8 && aAlwaysOn, `lampe du centre toujours allumée (min = ${Math.min(...lampA).toFixed(2)})`)
ok(bOffWhenClosed, `lampe détournée éteinte pont fermé (lit = ${Math.min(...lampB).toFixed(2)})`)
ok(bOnWhenOpen, `lampe détournée rallumée pont ouvert (max = ${Math.max(...lampB).toFixed(2)})`)

await browser.close()
console.log(process.exitCode ? '— ÉCHECS —' : '— tout est vert —')
