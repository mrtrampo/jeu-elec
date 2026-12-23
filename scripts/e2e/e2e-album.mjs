// Vérification navigateur de l'album de collection : fanfare « nouvelle pièce »
// à l'entrée des niveaux-jalons, pastille nouveauté sur le bouton, contenu de
// la modale (cartes matériel + notions), collecte rétroactive silencieuse pour
// les sauvegardes déjà passées.
//
// Prérequis : serveur dev (npx vite --port 5199 --strictPort) + chromium
// headless Playwright + playwright-core hors dépôt, comme scripts/e2e-smoke.mjs.
// Lancement : node scripts/e2e/e2e-album.mjs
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
const stored = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}'))
const dotVisible = () => page.evaluate(() => !document.getElementById('album-dot')?.hidden)
const waitOpen = () =>
  page.evaluate(async () => {
    const open = () => {
      const o = document.getElementById('prize-overlay')
      return !o.hidden && getComputedStyle(o).display !== 'none'
    }
    for (let i = 0; i < 40 && !open(); i++) await new Promise((r) => setTimeout(r, 150))
    return open()
  })
const prizeOpen = () =>
  page.evaluate(() => {
    const o = document.getElementById('prize-overlay')
    return !o.hidden && getComputedStyle(o).display !== 'none'
  })
// Fanfare actuelle = cartes de l'écran plein écran (les toasts à nom ne sont
// plus). Ferme l'auto-tutoriel (sans toucher un écran déjà ouvert : Échap le
// fermerait), attend l'ouverture, égrène les cartes.
const fanfare = async (close = true) => {
  if (!(await prizeOpen())) await page.keyboard.press('Escape') // tuteur des niveaux pourvoyeurs
  await waitOpen()
  const names = await page.evaluate(async () => {
    const open = () => {
      const o = document.getElementById('prize-overlay')
      return !o.hidden && getComputedStyle(o).display !== 'none'
    }
    const out = []
    for (let k = 0; k < 10 && open(); k++) {
      out.push(document.getElementById('prize-name')?.textContent?.trim() ?? '')
      document.getElementById('prize-next').click() // dernière carte → ferme
      await new Promise((r) => setTimeout(r, 140))
    }
    return out
  })
  if (close) await page.keyboard.press('Escape')
  return names
}

await page.goto(APP, { waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
// Sauvegarde « née avant le script » (opening off) : cette suite mesure la
// machinerie carte/album, pas les vitrines du parcours script.
await page.evaluate(() =>
  localStorage.setItem('jeu-elec.v1', JSON.stringify({ level: 0, solved: [], schemas: {}, opening: 'off', coach: true })),
)
await page.reload({ waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await page.keyboard.press('Escape') // ferme l'auto-tutoriel du niveau 1

// --- 1) Fanfare à l'entrée des niveaux-jalons --------------------------------
await page.evaluate(() => window.__goto(1)) // l2 : 2ᵉ douille
await page.keyboard.press('Escape') // tuteur du niveau pourvoyeur
await waitOpen()
ok(await dotVisible(), 'pastille nouveauté visible après la 1ʳᵉ collecte')
let names = await fanfare()
ok(names.some((n) => n.includes('2ᵉ douille')), `fanfare l2 : ${JSON.stringify(names)}`)

await page.evaluate(() => window.__goto(3)) // l4 : 1ᵉʳ interrupteur
names = await fanfare()
ok(names.some((n) => n.includes('1ᵉʳ interrupteur')), `fanfare l4 : ${JSON.stringify(names)}`)
// Entrer dans un niveau sans jalon : aucune carte « pièce », tout est déjà vu.
await page.evaluate(() => window.__goto(4)) // l5
await page.keyboard.press('Escape')
await page.waitForTimeout(2600)
names = await page.evaluate(async () => {
  const open = () => {
    const o = document.getElementById('prize-overlay')
    return !o.hidden && getComputedStyle(o).display !== 'none'
  }
  const out = []
  for (let k = 0; k < 10 && open(); k++) {
    out.push(`${document.getElementById('prize-kind')?.textContent}·${document.getElementById('prize-name')?.textContent}`)
    document.getElementById('prize-next').click()
    await new Promise((r) => setTimeout(r, 140))
  }
  return out
})
ok(!names.some((n) => n.startsWith('pièce') || n.includes('Nouvelle pièce')), `aucune pièce au niveau 5 : ${JSON.stringify(names)}`)

let s = await stored()
ok(JSON.stringify(s.collection) === '["ampoule-2","interrupteur-1"]', `collection persistée : ${JSON.stringify(s.collection)}`)
// Fermer les cartes primes a déjà marqué les pièces « vues » (hidePrizes) :
// remettre le compteur à zéro pour tester le marquage par l'album lui-même.
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('jeu-elec.v1'))
  p.collectionSeen = 0
  localStorage.setItem('jeu-elec.v1', JSON.stringify(p))
})
await page.reload({ waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await page.keyboard.press('Escape')
ok(await dotVisible(), 'pastille rallumée après remise à zéro de collectionSeen')

// --- 2) Modale de l'album ----------------------------------------------------
await page.keyboard.press('Escape') // ferme l'auto-tutoriel ouvert par les niveaux pourvoyeurs
await page.click('#album-btn')
await page.waitForFunction(() => document.getElementById('album-modal')?.classList.contains('open'))
const album = await page.evaluate(() => ({
  hwTotal: document.querySelectorAll('#album-hardware .album-card').length,
  hwGot: document.querySelectorAll('#album-hardware .album-card.got').length,
  hwLocked: document.querySelectorAll('#album-hardware .album-card.locked').length,
  noTotal: document.querySelectorAll('#album-notions .album-card').length,
  noGot: document.querySelectorAll('#album-notions .album-card.got').length,
  sub: document.getElementById('album-modal-progress')?.textContent ?? '',
  cardTotal: document.querySelectorAll('#album-modal .album-card').length,
  cardGot: document.querySelectorAll('#album-modal .album-card.got').length,
  firstName: document.querySelector('#album-hardware .album-card.got .album-name')?.textContent ?? '',
}))
ok(album.hwTotal === 6, `6 cartes matériel au catalogue, bifurcations retirées (trouvé ${album.hwTotal})`)
ok(album.hwGot === 2 && album.hwLocked === 4, `2 cartes retournées, 4 verrouillées (trouvé ${album.hwGot}/${album.hwLocked})`)
ok(album.noTotal === 11, `11 cartes notions (trouvé ${album.noTotal})`)
// Les notions retenues « eues » sont les pages **ouvertes** (déverrouillage au
// fil de l'eau, docs/prise-en-main.md § 4.2) : la fraction de campagne a vu
// passer exactement la moisson de progress.tutorial — rien de plus.
const tutSoFar = (await stored()).tutorial ?? []
ok(
  album.noGot === tutSoFar.length && album.noGot > 0 && album.noGot < album.noTotal,
  `notions au compteur = pages ouvertes (${album.noGot} sur ${tutSoFar.length} eues, ${album.noTotal} au total)`,
)
ok(
  (() => {
    const m = album.sub.match(/(\d+) cartes sur (\d+)/)
    return Boolean(m) && Number(m[2]) === album.cardTotal && Number(m[1]) === album.cardGot
  })(),
  `compteur cohérent avec les cartes (${album.cardGot}/${album.cardTotal}) : « ${album.sub.slice(0, 40)} »`,
)
ok(album.firstName === '2ᵉ douille', `première carte retournée : « ${album.firstName} »`)

// Fermer marque les cartes comme vues : la pastille s'éteint, puis reload.
await page.click('#album-modal-close')
ok(!(await dotVisible()), 'pastille éteinte après ouverture de l’album')
ok((await stored()).collectionSeen === 2, 'collectionSeen = 2 après fermeture')
await page.reload({ waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
ok(!(await dotVisible()), 'pastille toujours éteinte après rechargement')

// --- 3) Collecte rétroactive silencieuse (sauvegarde déjà avancée) -----------
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('jeu-elec.v1'))
  p.collection = []
  p.collectionSeen = 0
  p.solved = Array.from({ length: 89 }, (_, i) => `l${i + 1}`)
  localStorage.setItem('jeu-elec.v1', JSON.stringify(p))
})
await page.reload({ waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await page.keyboard.press('Escape')
await page.evaluate(() => window.__goto(89)) // niveau 90 (pas un jalon), après l82
ok(!(await status()).includes('Nouvelle pièce'), `rétrocollecte silencieuse : « ${await status()} »`)
s = await stored()
ok(
  JSON.stringify(s.collection) ===
    JSON.stringify(['ampoule-2', 'interrupteur-1', 'ampoule-3', 'interrupteur-2', 'ampoule-4', 'interrupteur-3']),
  `les 6 jalons ≤ rang 82 récoltés sans fanfare : ${JSON.stringify(s.collection)}`,
)
// Le niveau-jalon atteint « pour de vrai » garde sa fanfare : depuis l'écran
// plein écran des récompenses, la pièce est annoncée en carte, plus en toast.
// Sauvegarde arrêtée juste avant l20 (« 4ᵉ douille »), album vidé.
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('jeu-elec.v1'))
  p.collection = []
  p.collectionSeen = 0
  p.level = 18 // démarrer au niveau 19 : la moisson de boot ne « dévorera » pas le jalon l20
  p.solved = Array.from({ length: 19 }, (_, i) => `l${i + 1}`)
  localStorage.setItem('jeu-elec.v1', JSON.stringify(p))
})
await page.reload({ waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await page.evaluate(() => window.__goto(19)) // l20 : 4ᵉ douille
const fanfareName = await page.evaluate(async () => {
  // Attendre l'ouverture de l'écran (flush 1 100 ms après stabilisation)…
  const open = () => {
    const o = document.getElementById('prize-overlay')
    return !o.hidden && getComputedStyle(o).display !== 'none'
  }
  for (let i = 0; i < 40 && !open(); i++) await new Promise((r) => setTimeout(r, 150))
  if (!open()) return ''
  // …puis parcourir la file : la pièce peut suivre un accomplissement d'accès.
  for (let k = 0; k < 10; k++) {
    const name = document.getElementById('prize-name')?.textContent?.trim() ?? ''
    if (name.includes('4ᵉ douille')) return name
    const next = document.getElementById('prize-next')
    if (next.hidden) break
    next.click()
    await new Promise((r) => setTimeout(r, 160))
  }
  return ''
})
ok(fanfareName.includes('4ᵉ douille'), `fanfare au jalon suivant : « ${fanfareName} »`)

await browser.close()
console.log(process.exitCode ? '— échec —' : '— tout est vert —')
