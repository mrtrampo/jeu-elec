// Filet en cours de partie (§ 5, docs/prise-en-main.md) : veille muette de
// l'élève passif (halo à 20 s, toast à 45 s, réservé aux 10 premiers rangs),
// fenêtre « Tu sembles bloqué » à la 3ᵉ occurrence d'erreurs — qui montre la
// sortie mais ne clique JAMAIS à la place du joueur —, case « Ne plus
// proposer », visite guidée sur impasse (4 échecs de suite ou 2 min de plan
// vide, une seule fois par niveau), et mutisme absolu pendant le script
// d'ouverture. Les horloges se rembobinent via __filetRewind (qui fait un
// tick aussitôt), les compteurs se posent via __filetErrs.
//
// Prérequis : serveur dev (npx vite --port 5199 --strictPort) + chromium
// headless Playwright + playwright-core hors dépôt, comme e2e-smoke.mjs.
// Lancement : node scripts/e2e/e2e-filet.mjs
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ??
    'playwright-core'
).then((m) => (m.chromium ? m : m.default))
import { homedir } from 'node:os'

const EXE = process.env.CHROME_BIN
  ?? `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`
const APP = process.env.APP_URL ?? 'http://localhost:5199/'
const TOAST = 'Tu peux commencer par poser pile et lampe sur le plan.'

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

const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1') || '{}'))
const seed = async (obj) => {
  await page.goto(APP, { waitUntil: 'domcontentloaded' })
  await page.evaluate((v) => {
    localStorage.clear()
    localStorage.setItem('jeu-elec.v1', JSON.stringify(v))
  }, obj)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 30000 })
}
// Le script d'ouverture est terminé (arbitrage § 4.3-① : le filet ne veille
// qu'hors script) et l'ancien coach est passé (sa bannière tairait la veille).
// migratedIds + migrationStamp : sans ces marques, la sauvegarde est prise
// pour une relique et la migration remappe les ids du seed (modalSeen…).
const SEED_DONE = { opening: 'done', coach: true, migratedIds: true, migrationStamp: 2 }

const hasClass = (sel, cls) =>
  page.evaluate(([s, c]) => {
    const el = document.querySelector(s)
    return !!el && el.classList.contains(c)
  }, [sel, cls])
const checkState = () => page.evaluate(() => document.getElementById('check-state')?.dataset.state)
const openSel = (sel) => page.evaluate((s) => !!document.querySelector(s + '.open'), sel)
// Un tour d'horloge immédiat (les clics JS ne produisent pas de pointerdown :
// l'horloge de veille ne court pas toute seule entre deux gestes simulés).
const tick = () => page.evaluate(() => window.__filetRewind(0))

// Ferme tout ce qui occupe l'écran après une navigation : fiche de tutoriel
// auto-ouverte (#18/#23), carte tenue en file d'attente, vitrine d'entrée.
const closeTuto = () =>
  page.evaluate(() => {
    if (document.getElementById('tutorial-modal')?.classList.contains('open'))
      document.getElementById('tutorial-close')?.click()
  })
const closePrizes = async () => {
  // Deux passes : le flush du chargement (~1,1 s après setLevel) peut tomber
  // juste APRÈS la boucle de la première — une carte restée ouverte rendrait
  // l'écran « occupé » et ferait patienter indéfiniment ce qui l'attend.
  for (let round = 0; round < 2; round++) {
    await page.waitForTimeout(700) // laisse s'ouvrir ce qui doit l'être (fiche, cartes)
    await closeTuto()
    for (let i = 0; i < 12; i++) {
      const gone = await page.evaluate(() => {
        const t = document.getElementById('coach-card-dismiss')
        if (t) t.click()
        const overlay = document.getElementById('prize-overlay')
        if (!overlay || overlay.hidden) return true
        document.getElementById('prize-next')?.click()
        return false
      })
      if (gone) break
      await page.waitForTimeout(150)
    }
    await closeTuto()
    await page.waitForTimeout(400)
    await closeTuto() // au cas où la fiche s'ouvrirait en retard (maybeAutoOpenTutorial)
  }
}

// Fixtures : la « bute » = la solution du rang amputée d'un fil (une borne
// pend, état dangling = occurrence d'erreur) ; le « chantier » = un seul
// composant (état count, NOT counted as an error). En alternant les deux,
// chaque bute est un état nouveau — donc une occurrence comptée.
const fix = async (id, nWires) => {
  const loaded = await page.evaluate(
    async ([wid, nw]) => {
      const all = await import('/tests/fixtures/wire-targets.json')
      const sol = all.default[wid]?.solution
      if (!sol) return false
      window.__setBoard(
        nw === null
          ? { components: [sol.components[0]], wires: [] }
          : { components: sol.components, wires: sol.wires.slice(0, nw) },
      )
      return true
    },
    [id, nWires],
  )
  if (!loaded) throw new Error(`fixture ${id} absente`)
  await page.waitForTimeout(300)
}
const closeCard = () =>
  page.evaluate(() => document.getElementById('coach-card-dismiss')?.click())
// bump = un « chantier » (count, non compté) puis une « bute » (dangling,
// occurrence comptée). keep=true laisse la carte conseil affichée (pour
// l'observer) ; sinon on la range pour garder l'écran calme.
const bump = async (id, keep = false) => {
  await fix(id, null)
  await fix(id, 1)
  // La carte conseil (§ 3) s'affiche après un import asynchrome (fil jumeau) :
  // on l'attend un instant. keep=true → on la laisse affichée (pour observer
  // l'ordre carte-puis-fenêtre) ; sinon on la range pour garder l'écran calme.
  const shown = await page
    .waitForSelector('#coach-card:not([hidden])', { timeout: 2500 })
    .then(() => true)
    .catch(() => false)
  if (!keep && shown) {
    await closeCard()
    await page.waitForTimeout(150)
  }
}

// ————— 1. Script d'ouverture : le filet reste coit (rang 1) —————
console.log('— mutisme du filet pendant le script d’ouverture —')
await seed({ ...SEED_DONE, opening: 'pose-pile', level: 0 })
// Les pièces se posent une à une sur la planche (beats animés), chacune
// commentée par une carte superposée à la vue 3D ; le filet ne montre rien.
await page.waitForSelector('#vitrine:not([hidden])', { timeout: 30000 })
await page.evaluate(() => document.getElementById('vitrine-continue')?.click())
await page.waitForFunction(() => window.__opening() === 'pose-ampoule', null, { timeout: 5000 })
await page.waitForSelector('#vitrine:not([hidden])', { timeout: 30000 })
await page.evaluate(() => document.getElementById('vitrine-continue')?.click())
await page.waitForFunction(() => window.__opening() === 'pose-fils', null, { timeout: 5000 })
await page.waitForTimeout(300)
// 50 s d'inactivité remontées à l'horloge : ni halo, ni toast de veille.
await tick()
await page.evaluate(() => window.__filetRewind(50000))
await page.waitForTimeout(300)
ok(!(await hasClass('#tools-palette', 'coach-target')), 'script en cours : aucun halo muet')
ok(!(await page.locator('#status').textContent())?.includes('commencer par poser'),
  'script en cours : aucun toast de veille')

// ————— 2. Veille d’inactivité (rang 1, plan vide) —————
console.log('— veille d’inactivité : halo à 20 s, toast à 45 s —')
await seed({ ...SEED_DONE, level: 0 })
await closePrizes()
await tick()
await page.evaluate(() => window.__filetRewind(21000))
ok(await hasClass('#tools-palette', 'coach-target'),
  'à 21 s sans geste : halo muet sur la réserve (signal rendu au tick, < 25 s)')
await page.evaluate(() => window.__filetRewind(25000))
await page.waitForTimeout(200)
ok((await page.locator('#status').textContent())?.includes(TOAST),
  'à 46 s : le toast exact « commencer par poser pile et lampe »')
ok(await hasClass('#tools-palette', 'coach-target'), 'et la réserve reste désignée (flèche)')
await page.keyboard.press('Escape') // un geste = keydown : le halo se range
await page.waitForTimeout(150)
ok(!(await hasClass('#tools-palette', 'coach-target')), 'un geste range le halo muet')
const s2 = await page.evaluate(() => window.__filetState())
ok(s2.errs === 0 && s2.idleMs < 4000, 'l’horloge repart au geste ; aucune erreur comptée')

// ————— 3. Fenêtre « bloqué » + focus « Indices » (rang 1) —————
console.log('— fenêtre « Tu sembles bloqué » et focus « Indices » —')
await page.evaluate(() => window.__filetErrs(1))
await bump('l1') // 2ᵈᵉ occurrence : puce + toast seulement
ok(!(await openSel('#filet-modal')), 'avant la 3ᵉ occurrence : aucune fenêtre')
await bump('l1', true) // 3ᵉ occurrence (2ᵈᵘ type dans le niveau) : la carte passe devant
ok(await page.evaluate(() => !document.getElementById('coach-card')?.hidden),
  'la carte conseil (§ 3) a la main avant la fenêtre')
ok(!(await openSel('#filet-modal')), 'la fenêtre attend derrière la carte (jamais les deux)')
await closeCard()
await page.waitForTimeout(250)
await tick() // l'écran est calme : le filet ressert la fenêtre attendue
await page.waitForSelector('#filet-modal.open', { timeout: 3000 })
ok((await page.locator('#filet-modal-title').textContent())?.includes('bloqué'),
  'carte fermée : fenêtre « Tu sembles bloqué »')
{
  const s3 = await stored()
  ok(s3.help.modalSeen.includes('l1') && (await page.evaluate(() => window.__filetState())).errs === 3,
    'fenêtre servie à la 3ᵉ occurrence et mémorisée pour le niveau')
}
await page.evaluate(() => document.getElementById('filet-hint-action')?.click())
await page.waitForTimeout(200)
ok(!(await openSel('#filet-modal')), '« Découvrir les indices » ferme la fenêtre')
ok(await hasClass('#hint-btn', 'coach-target'), 'et met le focus du didacticiel sur « Indices »')
ok(await page.evaluate(() => document.getElementById('hint-list')?.hidden === true),
  'les indices ne s’ouvrent pas d’eux-mêmes (jamais au place du joueur)')
const hb = await page.evaluate(() => {
  const r = document.getElementById('hint-btn').getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
})
await page.mouse.click(hb.x, hb.y) // c'est l'élève qui appuie
await page.waitForTimeout(300)
ok(await page.evaluate(() => document.getElementById('hint-list')?.hidden === false),
  'clic du joueur sur « Indices » : la liste s’ouvre')
ok(!(await hasClass('#hint-btn', 'coach-target')), 'son geste range le focus du didacticiel')
// Plus jamais de fenêtre dans ce niveau, même à la 4ᵉ puis 5ᵉ occurrence.
await bump('l1')
await bump('l1')
await tick()
await page.waitForTimeout(300)
ok(!(await openSel('#filet-modal')), 'une occurrence de plus ne rouvre jamais la fenêtre du niveau')

// ————— 4. Focus « Tout effacer » (rang 9) —————
console.log('— focus « Tout effacer » : le jeu ne gomme pas —')
await page.evaluate(() => window.__goto(8))
await page.waitForTimeout(600)
await closePrizes()
await page.evaluate(() => window.__filetErrs(1))
await bump('l9')
await bump('l9')
await tick()
await page.waitForSelector('#filet-modal.open', { timeout: 3000 })
await page.evaluate(() => document.getElementById('filet-clear-action')?.click())
await page.waitForTimeout(200)
const del = '#tools-edit .tool-danger'
ok(await hasClass(del, 'coach-target'), 'focus du didacticiel sur le bouton « Tout effacer »')
ok((await checkState()) === 'dangling', 'le plan n’est PAS effacé par le jeu (copie intacte)')
const cb = await page.evaluate((sel) => {
  const r = document.querySelector(sel).getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
}, del)
await page.mouse.click(cb.x, cb.y) // là, l'élève appuie
await page.waitForTimeout(500)
ok((await checkState()) === 'count', 'clic du joueur : le plan se vide')

// ————— 5. Case « Ne plus proposer cette fenêtre » (rang 7) —————
console.log('— case « Ne plus proposer cette fenêtre » —')
await page.evaluate(() => window.__goto(6))
await page.waitForTimeout(600)
await closePrizes()
await page.evaluate(() => window.__filetErrs(2))
await bump('l7') // 3ᵉ occurrence, carte jamais déclenchée (1ʳᵉ du type) : fenêtre directe
await page.waitForSelector('#filet-modal.open', { timeout: 3000 })
await page.locator('#filet-optout').check()
await page.evaluate(() => document.getElementById('filet-alone-action')?.click())
await page.waitForTimeout(200)
ok((await stored()).help.off === true, '« Merci, je continue seul » + case cochée = opt-out persisté')
await page.evaluate(() => window.__filetErrs(9))
await bump('l7')
await bump('l7')
await tick()
await page.waitForTimeout(300)
ok(!(await openSel('#filet-modal')) && !(await openSel('#impasse-modal')),
  'plus aucune fenêtre ne se propose, même à la 10ᵉ occurrence')

// ————— 6. Visite guidée : 4 échecs de suite (rang 7) —————
console.log('— visite guidée après 4 échecs de suite —')
await seed({
  ...SEED_DONE,
  level: 6,
  help: { errs: {}, modalSeen: ['l7'], impasseSeen: [], off: false },
})
// Le niveau sauvegardé dans la clé est ramené au premier non réussi au
// démarrage (déblocage séquentiel) : c'est __goto qui pose le joueur à l7.
await page.evaluate(() => window.__goto(6))
await closePrizes()
await bump('l7')
await bump('l7')
await bump('l7') // la modale « bloqué » est tenue en mémoire : place à l'impasse
await tick()
ok(!(await openSel('#impasse-modal')), 'trois échecs : rien ne se propose encore')
await bump('l7') // 4ᵉ échec : l'impasse se tient derrière la carte conseil
await tick()
await page.waitForSelector('#impasse-modal.open', { timeout: 3000 })
ok((await page.locator('#impasse-modal-title').textContent())?.includes('refait'),
  'au 4ᵉ échec de suite : « On la refait ensemble ? »')
await page.evaluate(() => document.getElementById('impasse-yes')?.click())
await page.waitForFunction(() => document.querySelectorAll('#board .suggested-wire').length >= 1,
  null, { timeout: 5000 })
ok(true, 'la visite guidée pose un fil fantôme à reproduire')
const revealed = await page.evaluate(() => window.__lastReveal())
ok(Array.isArray(revealed?.cables) && revealed.cables.length > 0, 'la boîte est ouverte sur son câblage')
ok((await stored()).help.impasseSeen.includes('l7'), 'la visite est mémorisée pour le niveau')
await tick()
await page.waitForTimeout(300)
ok(!(await openSel('#impasse-modal')), 'une seule visite par niveau : le plan vide ne la relance pas')

// ————— 7. La mémoire survit au rechargement (rang 7) —————
console.log('— un rechargement ne remet pas les propositions à zéro —')
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 30000 })
await page.evaluate(() => window.__goto(6)) // idem : revenir vraiment à l7
await closePrizes()
for (let i = 0; i < 4; i++) await bump('l7') // encore quatre échecs
await tick()
await page.waitForTimeout(300)
ok(!(await openSel('#impasse-modal')) && !(await openSel('#filet-modal')),
  'après rechargement : jamais reprisée')

// ————— 8. Deux minutes de plan vide (rang 16, hors veille) —————
console.log('— impasse de silence : 2 min de plan vide —')
await seed({
  ...SEED_DONE,
  level: 15,
  // Rang 16 : « Lucky » se débloque à l'entrée et sa carte, flushée ~1,1 s
  // après le chargement, arriverait juste après closePrizes — écran occupé,
  // l'impasse (à juste titre) attendrait. On la met dans la besace du seed.
  achievements: ['lucky'],
  help: { errs: {}, modalSeen: ['l16'], impasseSeen: [], off: false },
})
await page.evaluate(() => window.__goto(15)) // idem : revenir vraiment à l16
await closePrizes()
await tick()
await page.evaluate(() => window.__filetRewind(21000))
ok(!(await hasClass('#tools-palette', 'coach-target')),
  'rang 16 : la veille d’inactivité s’arrête aux 10 premiers rangs')
await page.evaluate(() => window.__filetRewind(115000))
await page.waitForSelector('#impasse-modal.open', { timeout: 3000 })
ok(true, 'le plan vide de 2 minutes propose la visite guidée')
await page.evaluate(() => document.getElementById('impasse-no')?.click())
await page.waitForTimeout(200)
ok((await stored()).help.impasseSeen.includes('l16'), 'refusée, elle est mémorisée')

await browser.close()
if (process.exitCode) {
  console.log('\nSUITE EN ÉCHEC')
} else {
  console.log('\nFilet § 5 : veille, fenêtre, opt-out, impasse — tout est conforme.')
}
