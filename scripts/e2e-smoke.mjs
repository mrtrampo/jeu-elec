// Test fumée E2E (navigateur headless) des interactions non couvertes par
// les tests unitaires sans DOM : histogramme empilé + infobulles de survol,
// badge « Fils = 0 », bascule scène 3D ↔ schéma de la modale de résultat.
//
// Prérequis (hors dépôt, non installés par npm) :
//   - serveur de dev : npx vite --port 5199 --strictPort
//   - chromium headless du cache Playwright (~/.cache/ms-playwright/*) ;
//     l'exécutoire et sa version peuvent s'ajuster ci-dessous ;
//   - playwright-core installé hors dépôt (npm i playwright-core) ;
//   - LD_LIBRARY_PATH incluant libasound.so.2 si l'hôte ne l'a pas.
//
// Lancement : node scripts/e2e-smoke.mjs — en ESM, NODE_PATH ne marche pas :
// si playwright-core n'est pas dans un node_modules du dépôt, le désigner par
// PLAYWRIGHT_CORE_URL=file:///chemin/playwright-core/index.js.
// S'appuie sur les hooks de test de main.ts (dev uniquement) : __board,
// __goto, __check, __unlockAll.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core').then((m) =>
  m.chromium ? m : m.default,
);
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const EXE =
  process.env.CHROME_BIN ??
  `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`;
const APP = process.env.APP_URL ?? 'http://localhost:5199/';

const ok = (cond, msg) => {
  console.log((cond ? 'OK   ' : 'ÉCHEC ') + msg);
  if (!cond) process.exitCode = 1;
};

const browser = await chromium.launch({
  executablePath: EXE,
  args: [
    '--no-sandbox',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
});
const page = await browser.newPage({
  viewport: { width: 1280, height: 800 },
  reducedMotion: 'reduce',
});
page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
page.on('dialog', (d) => d.accept());
await page.goto(APP, { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 15000 });
// Sur sauvegarde vierge, la page de tutoriel du niveau courant s'ouvre toute
// seule : on la ferme (Échap ne casse rien si aucune fenêtre n'est ouverte).
await page.keyboard.press('Escape');

// L'écran plein écran des récompenses (z-index 60) passe au-dessus de tout :
// il faut le vider avant de cliquer ailleurs. Les files s'ouvrent d'elles-mêmes
// ~0,8–1,1 s après l'entrée dans un niveau ou l'ouverture de la modale.
const dismissPrizes = async () => {
  await page.waitForTimeout(1300);
  for (let i = 0; i < 30; i++) {
    const vis = await page.evaluate(() => {
      const o = document.getElementById('prize-overlay');
      return !o.hidden && getComputedStyle(o).display !== 'none';
    });
    if (!vis) return;
    await page.click('#prize-next');
    await page.waitForTimeout(100);
  }
};

// --- 1) Histogramme : barres empilées, segments avec infobulle, légende -----
await page.evaluate(() => window.__unlockAll());
await page.click('#levels-btn');
await page.click('#level-view-hist');
const hist = await page.evaluate(() => {
  const segs = document.querySelectorAll('#level-hist .hist-seg');
  return {
    cols: document.querySelectorAll('#level-hist .hist-col').length,
    segs: segs.length,
    segTitle: segs[0]?.getAttribute('title') ?? '',
    segKeys: [...new Set([...segs].map((s) => s.className.replace('hist-seg k-', '')))].sort(),
    firstBarTall:
      document.querySelector('#level-hist .hist-bar')?.getBoundingClientRect().height > 4,
    legend: document.querySelectorAll('.hist-legend .sw').length,
  };
});
ok(hist.cols === 788, `histogramme : ${hist.cols} barres`);
ok(hist.segs > 100, `histogramme : ${hist.segs} segments de score (survolables)`);
ok(/=/.test(hist.segTitle), `infobulle segment : « ${hist.segTitle} »`);
ok(hist.segKeys.length >= 5, `composantes représentées : ${hist.segKeys.join(', ')}`);
ok(hist.firstBarTall, 'les barres ont une hauteur rendue');
ok(hist.legend === 6, `légende : ${hist.legend} couleurs`);
await page.click('#level-modal-close');

// --- 2) Badge « Économie de fils » avec cible à 0 carreau ---------------------
await page.evaluate(() => window.__goto(4)); // l5 « Les jumelles » (cible 0)
await page.waitForTimeout(300);
const badge = await page.textContent('#reward-slots');
ok(/Fils = 0/.test(badge ?? ''), `badge « Fils = 0 » affiché sur l5`);
await dismissPrizes(); // l'entrée dans un niveau débloque des primes (file plein écran)

// --- 3) Victoire → modale → bascule scène 3D ↔ schéma ------------------------
// Un niveau déjà réussi ne se « regagne » pas (runCheck ignore, par design) :
// on repart d'une progression vierge via le bouton de réinitialisation.
await page.click('#levels-btn');
await page.click('#reset-progress-btn');
await page.waitForTimeout(300);
await page.evaluate(() => window.__goto(2));
// l3 est pourvoyeur de la page « La dérivation » : sa page se rouvre après
// la réinitialisation (progression vierge), on la referme avant de gagner.
await page.keyboard.press('Escape');
const fx = JSON.parse(
  readFileSync(new URL('../tests/fixtures/wire-targets.json', import.meta.url), 'utf8'),
);
await page.evaluate((sol) => {
  window.__board.load(sol);
  window.__check();
}, fx.l3.solution);
await page.waitForSelector('#result-modal.open', { timeout: 10000 });
const open1 = await page.evaluate(() => ({
  photoShown: !document.getElementById('result-photo').hidden,
  schemaShown: !document.getElementById('result-schema').hidden,
  toggleShown: !document.getElementById('result-view-toggle').hidden,
  label: document.getElementById('result-view-toggle').textContent.trim(),
}));
ok(
  open1.photoShown && !open1.schemaShown && open1.toggleShown,
  `modale ouverte sur la photo, bouton « ${open1.label} »`,
);
await dismissPrizes(); // la victoire enfile cartes et accomplissements
await page.click('#result-view-toggle');
const open2 = await page.evaluate(() => ({
  photoShown: !document.getElementById('result-photo').hidden,
  schemaShown: !document.getElementById('result-schema').hidden,
  label: document.getElementById('result-view-toggle').textContent.trim(),
  syms: document.querySelectorAll('#result-schema .sym').length,
}));
ok(
  !open2.photoShown && open2.schemaShown && open2.syms > 0,
  `schéma visible (${open2.syms} symboles)`,
);
ok(/3D/.test(open2.label), `le bouton propose « ${open2.label} »`);
await page.click('#result-view-toggle');
const open3 = await page.evaluate(() => !document.getElementById('result-photo').hidden);
ok(open3, 'retour à la scène 3D');

await browser.close();
console.log(process.exitCode ? '— FUMÉE EN ÉCHEC —' : '— FUMÉE COMPLÈTE —');
