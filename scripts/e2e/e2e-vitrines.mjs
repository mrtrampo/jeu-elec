// Vérification navigateur des vitrines « première découverte » de l'entrée des
// niveaux (#17 : 2ᵉ ampoule au niveau 2 ; #22 : 1ᵉʳ interrupteur au niveau 4)
// et des enchaînements tuto #18/#20/#23 (docs/prise-en-main.md § 4, arbitre
// § 4.3-④). Sauvegarde du script (opening « done ») : vitrine d'abord, fiche
// pourvoyeuse et primes à la fermeture ; sauvegarde née avant le script
// (opening « off ») : aucune vitrine, l'ancien parcours en cartes reste.
//
// Prérequis : serveur dev (npx vite --port 5199 --strictPort) + chromium
// headless Playwright + playwright-core hors dépôt, comme e2e-smoke.mjs.
// Lancement : node scripts/e2e/e2e-vitrines.mjs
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

const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}'))
const seed = async (progress) => {
  await page.evaluate((p) => localStorage.setItem('jeu-elec.v1', JSON.stringify(p)), progress)
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 20000 })
}
const entryVitrine = () => page.evaluate(() => window.__entryVitrine())
const vitrineUp = () =>
  page.evaluate(() => {
    const v = document.getElementById('vitrine')
    return !v.hidden && getComputedStyle(v).display !== 'none'
  })
const vitrineTitle = () => page.evaluate(() => document.getElementById('vitrine-title')?.textContent?.trim() ?? '')
const tutorialOpen = () =>
  page.evaluate(() => document.getElementById('tutorial-modal')?.classList.contains('open') ?? false)
const activeChip = () =>
  page.evaluate(() => document.querySelector('#tutorial-modal .tutorial-chip.active span')?.textContent?.trim() ?? '')
const prizeUp = () =>
  page.evaluate(() => {
    const o = document.getElementById('prize-overlay')
    return !o.hidden && getComputedStyle(o).display !== 'none'
  })
const closePrizes = async () => {
  await page.evaluate(async () => {
    const open = () => {
      const o = document.getElementById('prize-overlay')
      return !o.hidden && getComputedStyle(o).display !== 'none'
    }
    for (let i = 0; i < 40 && open(); i++) {
      document.getElementById('prize-next').click()
      await new Promise((r) => setTimeout(r, 120))
    }
  })
}
const closeVitrine = () => page.click('#vitrine-continue')

await page.goto(APP, { waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 20000 })

// --- 1) #17/#18 — entrée du niveau 2, sauvegarde du script --------------------
await seed({ level: 1, solved: ['l1'], schemas: {}, opening: 'done', coach: true, collection: [] })
{
  const key = await entryVitrine()
  ok(key === 'ampoule-2', `vitrine réservée à l'entrée de l2 : « ${key} »`)
  await page.waitForFunction(
    () => !document.getElementById('vitrine')?.hidden && getComputedStyle(document.getElementById('vitrine')).display !== 'none',
    null,
    { timeout: 5000 },
  )
  const title = await vitrineTitle()
  ok(title.includes('nouvelle ampoule'), `carte de vitrine : « ${title} »`)
  await page.waitForTimeout(1400) // laisses le temps aux fiches/primes de MAL se déclencher
  ok(!(await stored()).collection.includes('ampoule-2'), 'la clé attend la fermeture (pas récoltée d’office)')
  ok(!(await tutorialOpen()), 'la fiche « série » attend la vitrine (#18 après #17)')
  ok(!(await prizeUp()), 'aucune carte de récompense pendant la vitrine')
  // Recharger sans fermer : la vitrine se rejoue (la clé n'est pas perdue).
  await page.reload({ waitUntil: 'load' })
  await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 20000 })
  ok((await entryVitrine()) === 'ampoule-2', 'rechargement sans fermer : la vitrine se rejoue')
  await page.waitForFunction(
    () => !document.getElementById('vitrine')?.hidden && getComputedStyle(document.getElementById('vitrine')).display !== 'none',
    null,
    { timeout: 5000 },
  )
  await closeVitrine()
  ok(!(await vitrineUp()), 'la vitrine se ferme au « Continuer »')
  const coll = (await stored()).collection
  ok(coll.includes('ampoule-2'), `clé récoltée à la fermeture : ${JSON.stringify(coll)}`)
  await page.waitForTimeout(300)
  ok((await tutorialOpen()) && (await activeChip()).includes('série'), `fiche « série » ouverte (#18) : « ${await activeChip()} »`)
  await page.evaluate(() => document.getElementById('tutorial-close')?.click())
  await closePrizes()
}

// --- 2) #20 — entrée du niveau 3 : la fiche « dérivation » s'ouvre seule ------
await seed({
  level: 2,
  solved: ['l1', 'l2'],
  schemas: {},
  opening: 'done',
  coach: true,
  collection: ['ampoule-2'],
})
{
  ok((await entryVitrine()) === null, 'aucune vitrine au niveau 3')
  await page.waitForFunction(() => document.getElementById('tutorial-modal')?.classList.contains('open'), null, { timeout: 5000 })
  ok((await activeChip()).includes('dérivation'), `fiche « dérivation » ouverte (#20) : « ${await activeChip()} »`)
  await page.evaluate(() => document.getElementById('tutorial-close')?.click())
  await closePrizes()
}

// --- 3) #22/#23 — entrée du niveau 4, sauvegarde du script --------------------
await seed({
  level: 3,
  solved: ['l1', 'l2', 'l3'],
  schemas: {},
  opening: 'done',
  coach: true,
  collection: ['ampoule-2'],
})
{
  ok((await entryVitrine()) === 'interrupteur-1', 'vitrine réservée à l’entrée de l4')
  await page.waitForFunction(
    () => !document.getElementById('vitrine')?.hidden && getComputedStyle(document.getElementById('vitrine')).display !== 'none',
    null,
    { timeout: 5000 },
  )
  const title = await vitrineTitle()
  ok(title.includes('interrupteur'), `carte de vitrine : « ${title} »`)
  await closeVitrine()
  const coll = (await stored()).collection
  ok(coll.includes('interrupteur-1'), `clé récoltée à la fermeture : ${JSON.stringify(coll)}`)
  await page.waitForTimeout(300)
  ok((await tutorialOpen()) && (await activeChip()).includes('interrupteur'), `fiche « interrupteur » ouverte (#23) : « ${await activeChip()} »`)
  await page.evaluate(() => document.getElementById('tutorial-close')?.click())
  await closePrizes()
}

// --- 4) sauvegarde née avant le script : aucune vitrine -----------------------
await seed({ level: 1, solved: ['l1'], schemas: {}, opening: 'off', coach: true, collection: [] })
{
  await page.waitForTimeout(2000) // au-delà du garde de ½ s et du flush des primes
  ok((await entryVitrine()) === null, 'opening « off » : pas de vitrine réservée')
  ok(!(await vitrineUp()), 'opening « off » : le calque de vitrine reste rangé')
  ok((await stored()).collection.includes('ampoule-2'), 'opening « off » : la moisson récolte sans vitrine')
  ok(await prizeUp(), 'opening « off » : l’ancien parcours en cartes reste (2ᵉ douille en carte)')
  await closePrizes()
  await page.evaluate(() => window.__goto(2)) // l3 au passage
  await page.waitForTimeout(600)
  ok((await entryVitrine()) === null, 'opening « off » : toujours rien au niveau 3')
}

await browser.close()
console.log(process.exitCode ? '— échec —' : '— tout est vert —')
