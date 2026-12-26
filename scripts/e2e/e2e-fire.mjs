// Vérification navigateur de la jauge d'incendie et des accomplissements.
//
// 1) jauge : descend pendant le court-circuit, remonte quand on le coupe,
//    incendie au bout de la jauge (état bloquant : plan verrouillé, indices
//    morts, flammes, « Recommencer » forcé) ; « Recommencer » éteint tout ;
// 2) accomplissements : fanfares Rookie / palier 50 / Diabolique (court-circuit
//    au 666) / Infernal + Pyromane (feu au 666), persistance localStorage et
//    section « Les accomplissements » de l'album.
//
// Prérequis : serveur dev (npx vite --port 5199 --strictPort) + chromium
// headless Playwright + playwright-core hors dépôt, comme scripts/e2e-smoke.mjs.
// Lancement : node scripts/e2e/e2e-fire.mjs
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
// L'écran plein écran des récompenses a remplacé la fanfare du bandeau.
const fanfare = async (needle) => {
  for (let i = 0; i < 8; i++) {
    try {
      await page.waitForFunction(() => !document.getElementById('prize-overlay')?.hidden, null, { timeout: 3500 })
    } catch {
      return false
    }
    if ((await page.textContent('#prize-name')).includes(needle)) {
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
const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}'))
const burn = () => page.evaluate(() => window.__burn())
const achievements = () => page.evaluate(() => window.__achievements())
const gauge = () =>
  page.evaluate(() => {
    const g = document.getElementById('burn-gauge')
    const fill = document.getElementById('burn-gauge-fill')
    return {
      hidden: g?.hidden ?? true,
      label: document.getElementById('burn-gauge-label')?.textContent ?? '',
      width: fill ? parseFloat(fill.style.width || '100') : NaN,
    }
  })
const fireUi = () =>
  page.evaluate(() => ({
    fire: document.documentElement.dataset.fire ?? '',
    overlay: !document.getElementById('fire-overlay')?.hidden,
    gaugeHidden: document.getElementById('burn-gauge')?.hidden ?? true,
    hintDisabled: document.getElementById('hint-btn')?.disabled ?? false,
    restartVisible: !document.getElementById('restart-level-btn')?.hidden,
    boardLocked: document.getElementById('board')?.dataset.locked === 'true',
  }))

// Ferme le court-circuit de la boîte et laisse refroidir un instant.
const cutShort = async () => {
  await page.evaluate(() => {
    const s = window.__sim()
    for (const k of Object.keys(s.closed)) s.closed[k] = false
    for (const k of Object.keys(s.present)) s.present[k] = true
    window.__refresh()
  })
}
// Cherche (parmi les états d'interrupteurs du niveau courant) de quoi faire
// débiter la pile en court-circuit, puis laisse la jauge démarrer.
const makeShort = () =>
  page.evaluate(() => {
    const s = window.__sim()
    const sw = Object.keys(s.closed)
    const lp = Object.keys(s.present)
    const n = sw.length + lp.length
    for (let m = 0; m < (1 << n); m++) {
      sw.forEach((k, i) => (s.closed[k] = !!((m >> i) & 1)))
      lp.forEach((k, i) => (s.present[k] = !!((m >> (sw.length + i)) & 1)))
      window.__refresh()
      if (window.__burn().short) return true
    }
    return false
  })

// l37 et l38 sont pourvoyeurs d'une page du tutoriel : l'auto-ouverture
// (mode découverte) recouvrirait le plan, on la ferme à chaque saut.
const closeModals = async () => {
  await page.evaluate(() => document.getElementById('tutorial-close')?.click())
  await page
    .waitForFunction(() => !document.getElementById('tutorial-modal')?.classList.contains('open'), null, { timeout: 3000 })
    .catch(() => {})
}

await page.goto(APP, { waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await closeModals()

// --- 1) jauge d'incendie, niveau « danger » ----------------------------------
await page.evaluate(() => window.__goto(36)) // l37 : premier niveau à court-circuit
await closeModals()
ok((await burn()).timeLeft === 12 && !(await burn()).burning, 'pile froide à l entrée du niveau')
ok((await gauge()).hidden, 'jauge invisible tant que rien ne chauffe')

ok(await makeShort(), 'un état de la boîte provoque un court-circuit')
await page.waitForTimeout(1200)
let b = await burn()
let g = await gauge()
ok(b.short && b.timeLeft < 12 && b.timeLeft > 10, `la jauge descend (${b.timeLeft.toFixed(1)} s)`)
g = await gauge()
ok(!g.hidden && /coupe le courant/.test(g.label), `jauge visible : « ${g.label} »`)
ok(g.width < 100 && g.width > 80, `remplissage à ${g.width}%`)

await cutShort()
await page.waitForTimeout(700)
b = await burn()
ok(!b.short && b.timeLeft > 11, `coupé : la pile refroidit (${b.timeLeft.toFixed(1)} s)`)
// Refroidissement complet : la jauge disparaît.
await page.waitForTimeout(700)
g = await gauge()
ok((await burn()).timeLeft === 12 && g.hidden, 'jauge pleine et rangée après refroidissement')

// On laisse le court-circuit duré : l'incendie doit prendre (jauge de 12 s).
ok(await makeShort(), 'court-circuit relancé')
await page
  .waitForFunction(() => window.__burn().burning, null, { timeout: 20000 })
  .then(() => ok(true, 'le circuit a pris feu jauge vide'))
  .catch(() => ok(false, 'incendie jamais déclenché (20 s)'))
let f = await fireUi()
ok(
  f.fire === 'on' && f.overlay && f.gaugeHidden && f.hintDisabled && f.restartVisible && f.boardLocked,
  `état bloquant : ${JSON.stringify(f)}`,
)
ok((await page.evaluate(() => document.getElementById('warning-text').textContent)).includes('Ça prend feu'), 'avertisseur incendie visible')
// Le plan ne doit plus rien dessiner malgré les clics. Le calque de feu et le
// verrou CSS détournent le vrai pointeur : on déclenche les gestes directement
// sur le SVG, ce qui est encore plus probant (l'interdiction vient du jeu).
const comps = await page.evaluate(() => {
  const before = window.__board.exportSchematic().components.length
  const svg = document.getElementById('board')
  for (const type of ['pointerdown', 'pointerup', 'click']) {
    for (const [x, y] of [[120, 120], [200, 160]]) {
      svg.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, pointerId: 1 }))
    }
  }
  return before
})
await page.waitForTimeout(100)
ok((await page.evaluate(() => window.__board.exportSchematic().components.length)) === comps, 'le plan verrouillé ignore les clics')

// « Recommencer » éteint tout (clic programmatif : le calque de feu
// couvrant le panneau détournerait un vrai pointeur).
await page.evaluate(() => document.getElementById('restart-level-btn').click())
await page.waitForTimeout(300)
f = await fireUi()
b = await burn()
ok(
  b.timeLeft === 12 && !b.burning && f.fire === '' && f.overlay === false && f.boardLocked === false &&
    f.hintDisabled === false,
  `recommencer éteint l incendie : ${JSON.stringify({ b, f })}`,
)

// --- 2) accomplissements ------------------------------------------------------
// Sauvegarde « un niveau déjà réussi » : la fanfare Rookie doit sonner au boot.
await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}')
  p.solved = ['l1']
  p.level = 0
  // Un joueur qui a déjà réussi l1 a fini le script d'ouverture et l'ancien
  // coach : les fanfares de primes ne sont plus tenues par la pédagogie.
  p.opening = 'done'
  p.coach = true
  localStorage.setItem('jeu-elec.v1', JSON.stringify(p))
})
await page.reload({ waitUntil: 'load' })
await page.waitForFunction(() => typeof window.__goto === 'function', null, { timeout: 15000 })
await closeModals()
ok(await fanfare('Rookie'), 'fanfare Rookie au boot (écran plein écran)')
ok((await achievements()).includes('rookie'), 'Rookie persisté')

await page.evaluate(() => window.__goto(49)) // rang 50
await closeModals()
ok(await fanfare('Montée en tension'), 'palier 50 (écran plein écran)')

await page.evaluate(() => window.__goto(665)) // rang 666 : le niveau du diable
await closeModals()
ok(await makeShort(), 'court-circuit au niveau 666')
await page.waitForTimeout(200)
let ach = await achievements()
ok(ach.includes('diabolique'), `Diabolique au 666 : ${JSON.stringify(ach)}`)

await page.evaluate(() => window.__forceFire())
await page.waitForTimeout(200)
ach = await achievements()
ok(ach.includes('infernal') && ach.includes('pyromane'), `Infernal + Pyromane : ${JSON.stringify(ach)}`)
ok((await page.evaluate(() => document.getElementById('warning-text').textContent)).includes('Infernal'), 'l avertisseur cite l accomplissement')
ok(JSON.stringify((await stored()).achievements) === JSON.stringify(ach), 'accomplissements persistés')

// --- 3) section « Les accomplissements » de l'album ---------------------------
await closeModals()
await page.evaluate(() => document.getElementById('album-btn').click())
await page.waitForFunction(() => document.getElementById('album-modal')?.classList.contains('open'))
const album = await page.evaluate(() => {
  const grid = document.getElementById('album-achievements')
  return {
    cards: grid?.children.length ?? 0,
    got: grid?.querySelectorAll('.album-card.got').length ?? 0,
    locked: grid?.querySelectorAll('.album-card.locked').length ?? 0,
  }
})
ok(album.cards === 22, `22 cartes accomplissement (20 + « Aux commandes ! » + « Bon coup de crayon ! ») : ${JSON.stringify(album)}`)
ok(album.got === ach.length, `cartes obtenues = ${ach.length}`)
const p = await stored()
const expectCount = p.collection.length + (p.tutorial?.length ?? 0) + ach.length
ok((await page.evaluate(() => document.getElementById('album-modal-progress').textContent)).includes(`${expectCount} cartes sur`), `compteur global = ${expectCount} (collection + notions + accomplissements)`)

await browser.close()
console.log(process.exitCode ? '— ÉCHECS —' : '— tout est vert —')
