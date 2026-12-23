// Vérification navigateur des défis d'usure (compteurs cumulés) :
// Lucky (rang 13), Twister (1000 rotations : bouton/flèches du plan),
// Jour/nuit (1000 allumages/extinctions d'ampoules, cascades comprises) et
// Va-et-vient (500 activations d'interrupteur) ; persistance localStorage.
//
// Prérequis : serveur dev (npx vite --port 5199 --strictPort) + chromium
// headless Playwright + playwright-core hors dépôt, comme scripts/e2e-smoke.mjs.
// Lancement : node scripts/e2e/e2e-tally.mjs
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

const status = () => page.evaluate(() => document.getElementById('status')?.textContent?.trim() ?? '')
// L'écran plein écran des récompenses a remplacé la fanfare du bandeau :
// on feuillette les cartes (jusqu'à 8) à la recherche du nom attendu.
const fanfare = async (needle) => {
  for (let i = 0; i < 8; i++) {
    try {
      await page.waitForFunction(() => !document.getElementById('prize-overlay')?.hidden, null, { timeout: 3000 })
    } catch {
      return false
    }
    if ((await page.textContent('#prize-name')).includes(needle)) {
      // On vide le reste : l'overlay ne doit pas gêner la suite du scénario.
      for (let k = 0; k < 8; k++) {
        if ((await page.evaluate(() => document.getElementById('prize-overlay')?.hidden)) ?? true) break
        await page.evaluate(() => document.getElementById('prize-next')?.click())
        await page.waitForTimeout(120)
      }
      return true
    }
    await page.evaluate(() => document.getElementById('prize-next')?.click())
    await page.waitForTimeout(150)
  }
  return false
}
const achievements = () => page.evaluate(() => window.__achievements())
const tally = () => page.evaluate(() => window.__tally())
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}'))
const closeModals = async () => {
  await page.evaluate(() => document.getElementById('tutorial-close')?.click())
  await page
    .waitForFunction(() => !document.getElementById('tutorial-modal')?.classList.contains('open'), null, { timeout: 3000 })
    .catch(() => {})
}

await page.goto(APP, { waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await closeModals()

// --- Lucky : le rang 13 suffît (atteint, pas réussi) --------------------------
await page.evaluate(() => window.__goto(12))
await closeModals()
ok(await fanfare('Lucky'), 'fanfare Lucky au rang 13 (écran plein écran)')
ok((await achievements()).includes('lucky'), 'Lucky persisté')
await page.evaluate(() => window.__goto(11)) // le rang 12 ne l'enlève pas
ok((await achievements()).includes('lucky'), 'Lucky acquis pour toujours')

// --- Twister : 1000 rotations (bouton « Tourner » / flèches) ------------------
const rot = await page.evaluate(() => {
  const b = window.__board
  for (let i = 0; i < 1000; i++) b.rotateCurrent()
  return window.__tally().rotations
})
ok(rot === 1000, `rotations comptées : ${rot}`)
ok((await achievements()).includes('twister'), 'Twister débloqué à 1000 rotations')

// --- Jour/nuit et Va-et-vient : les gestes réels de la boîte -------------------
// On cherche un interrupteur dont chaque bascule fait basculer au moins une
// ampoule SANS provoquer de court-circuit (sinon la jauge d'incendie tournerait
// pendant la boucle). On sonde quelques niveaux équipés d'interrupteurs.
const probe = await page.evaluate(() => {
  for (let lvl = 0; lvl < 24; lvl++) {
    window.__goto(lvl)
    const ids = Object.keys(window.__sim().closed)
    for (const id of ids) {
      const t0 = window.__tally()
      window.__flipSwitch(id)
      const s1 = window.__burn().short
      const t1 = window.__tally()
      window.__flipSwitch(id)
      const s2 = window.__burn().short
      const t2 = window.__tally()
      const flips1 = t1.lampFlips - t0.lampFlips
      const flips2 = t2.lampFlips - t1.lampFlips
      if (!s1 && !s2 && flips1 > 0 && flips2 > 0) return { lvl, id, flips1, flips2 }
    }
  }
  return null
})
ok(probe !== null, `interrupteur « qui allume » trouvé : ${JSON.stringify(probe)}`)

const grind = await page.evaluate(
  ({ lvl, id }) => {
    window.__goto(lvl)
    let n = 0
    while (n < 1200) {
      const t = window.__tally()
      if (t.switchFlips >= 500 && t.lampFlips >= 1000) break
      if (window.__burn().burning) break // ne masquerait plus rien : échec visible
      window.__flipSwitch(id)
      n++
    }
    return window.__tally()
  },
  probe,
)
ok(grind.switchFlips >= 500, `Va-et-vient : ${grind.switchFlips} activations d'interrupteur`)
ok(grind.lampFlips >= 1000, `Jour/nuit : ${grind.lampFlips} ampoules allumées/éteintes`)
const ach = await achievements()
ok(ach.includes('actionneur'), 'Va-et-vient débloqué à 500 interrupteurs')
ok(ach.includes('daynight'), 'Jour/nuit débloqué à 1000 ampoules')
ok(ach.includes('twister') && ach.includes('lucky'), 'les quatre défis sont là : ' + JSON.stringify(ach))

// Les compteurs sont persistés et rechargés propres.
const p = await stored()
ok(
  p.tally && p.tally.rotations >= 1000 && p.tally.switchFlips >= 500 && p.tally.lampFlips >= 1000,
  `compteurs persistés : ${JSON.stringify(p.tally)}`,
)
await page.reload({ waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await closeModals()
const after = await page.evaluate(() => window.__tally())
ok(
  after.rotations === grind.rotations && after.switchFlips === grind.switchFlips && after.lampFlips === grind.lampFlips,
  `compteurs rechargés à l'identique : ${JSON.stringify(after)}`,
)
const ach2 = await achievements()
ok(
  ['lucky', 'twister', 'actionneur', 'daynight'].every((k) => ach2.includes(k)),
  `accomplissements toujours acquis après rechargement : ${JSON.stringify(ach2)}`,
)

// Les cartes apparaissent bien dans l'album.
await closeModals()
await page.evaluate(() => document.getElementById('album-btn').click())
await page.waitForFunction(() => document.getElementById('album-modal')?.classList.contains('open'))
const got = await page.evaluate(
  () => document.getElementById('album-achievements')?.querySelectorAll('.album-card.got').length ?? 0,
)
ok(got === ach2.length, `album : ${got} cartes accomplies sur ${ach2.length} acquises`)

await browser.close()
console.log(process.exitCode ? '— ÉCHECS —' : '— tout est vert —')
