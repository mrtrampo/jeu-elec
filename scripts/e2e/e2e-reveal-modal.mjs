// Révélation de fin de niveau : les fils se tracent groupe par groupe (les
// dérivations ensemble, même départ même fin) et la fenêtre de résultat n'a
// droit de se poser qu'une fois le dernier trait fini. L'ancien bug posait la
// modale à ~2,3 s alors que le tracé courait jusqu'à ~4 s : cette suite fige
// le contrat — modale fermée pendant tout le tracé (repère : l'heure de
// l'ancien bug), ouverte juste après sa fin réelle.
//
// Prérequis : serveur dev (npx vite --port 5199 --strictPort) + chromium
// headless Playwright, comme les autres suites de scripts/e2e/.
// Lancement : node scripts/e2e/e2e-reveal-modal.mjs
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core'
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
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1360, height: 850 } })
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)))
page.on('console', (m) => {
  if (m.type() === 'error') console.log('CONSOLE', m.text())
})

const modalOpen = () =>
  page.evaluate(() => document.getElementById('result-modal').classList.contains('open'))

// ————— Séquence : un niveau se termine, la modale attend la fin du tracé —————
async function choreography(levelId, idx) {
  // Sauvegarde « script fini » (pas de vitrine, pas de fanfare) ; on seede
  // aussi Rookie pour éviter le bruit des cartes sur ce niveau.
  await page.goto(APP, { waitUntil: 'domcontentloaded' })
  await page.evaluate(
    (v) => {
      localStorage.clear()
      localStorage.setItem('jeu-elec.v1', JSON.stringify(v))
    },
    {
      ...v_stub,
      level: idx - 1,
      solved: Array.from({ length: idx - 1 }, (_, i) => `l${i + 1}`),
    },
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 30000 })
  // Fiche de tutoriel éventuelle (l3 est pourvoyeur) + cartes de bienvenue.
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(500)
    await page.evaluate(() => {
      if (document.getElementById('tutorial-modal')?.classList.contains('open'))
        document.getElementById('tutorial-close')?.click()
      const overlay = document.getElementById('prize-overlay')
      if (overlay && !overlay.hidden) document.getElementById('prize-next')?.click()
    })
  }
  // Le joueur reproduit la solution : la validation lance la chorégraphie.
  const sol = await page.evaluate(
    async (id) =>
      (await fetch('/tests/fixtures/wire-targets.json').then((r) => r.json()))[id].solution,
    levelId,
  )
  const t0 = await page.evaluate(
    (b) => {
      window.__setBoard(b)
      return performance.now()
    },
    sol,
  )
  // Repères : couvercle ~1,6 s, puis tracé = groupes × max(280, 2400/groupes).
  // L'ancien bug ouvrait la modale à ~2,3 s ; le tracé finit à 1,6 + 2,4 =
  // 4,0 s, la modale est libre à partir de là (+ un battement de 0,4 s).
  const waitTo = async (ms) => {
    const left = ms - (await page.evaluate((t) => performance.now() - t, t0))
    if (left > 0) await page.waitForTimeout(left)
  }
  await waitTo(2300)
  ok(!(await modalOpen()), `${levelId} : pas de modale à l’heure de l’ancien bug (2,3 s)`)
  await waitTo(4050)
  ok(!(await modalOpen()), `${levelId} : le tracé n’est pas fini, la modale attend`)
  await page
    .waitForFunction(() => document.getElementById('result-modal').classList.contains('open'), null,
      { timeout: 4000 })
  const dt = await page.evaluate((t) => performance.now() - t, t0)
  // Plancher confortable : sous la charge de la campagne, timers et rAF
  // s'étirent — le contrat vérifié est « la modale vient APRÈS le tracé »
  // (contrôles à 2,3 s et 4,05 s), la borne haute n'est qu'un garde-fou.
  ok(dt < 10000, `${levelId} : modale posée après la fin du tracé (${Math.round(dt)} ms)`)
  // La photo « câblage révélé » doit exister : c'est bien onDone (fin du
  // tracé) qui l'a rechargée, pas l'ouverture de la modale.
  const revealed = await page.evaluate(() => {
    const img = document.querySelector('#result-modal img')
    return !!img && img.src.startsWith('data:image')
  })
  ok(revealed, `${levelId} : la fenêtre montre une photo du plateau`)
}

const v_stub = {
  opening: 'done',
  coach: true,
  migratedIds: true,
  migrationStamp: 2,
  achievements: ['rookie'],
  tutorial: [],
  collection: [],
  collectionSeen: 0,
  rewards: {},
}

// l3 = pile ‖ lampe A ‖ lampe B : deux groupes (les dérivations ensemble).
await choreography('l3', 3)
// l2 = série pure : un fil par groupe, la modale n'est jamais pressée non plus.
await choreography('l2', 2)

await browser.close()
console.log(process.exitCode ? '— ÉCHECS —' : '\nRévélation : la modale attend bien la fin du tracé.')
