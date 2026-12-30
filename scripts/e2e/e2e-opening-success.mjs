// Fumée du chemin « réussite pendant le script » : le joueur finit le script
// enValidant le niveau 1 (runCheck → done avec panelReturn:false → célébration
// qui range le panneau → modale de résultat → niveau suivant). Le panneau doit
// rester effacé jusque derrière la modale, puis revenir au niveau 2 sans erreur
// JS. À l'étape des pages lues, le plan est déjà chez lui (déplié depuis la
// fiche « But du jeu ») : c'est la célébration qui le range pour la révélation.
import { homedir } from 'node:os';
const { chromium } = await import('playwright-core').then((m) => (m.chromium ? m : m.default));
const EXE = process.env.CHROME_BIN
  ?? homedir() + '/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell';
let failed = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'ÉCHEC ') + m); if (!c) failed++; };
const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
page.on('pageerror', (e) => { ok(false, 'PAGEERROR: ' + e.message); });
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
// Le joueur ferme les quatre cartes de pose d'affilée (pile, ampoule, fils,
// couvercle — beats immédiats en mouvement réduit), puis la fiche « But du jeu »
// → lecture groupée des quatre pages du tutoriel.
for (let i = 0; i < 5; i++) {
  await page.evaluate(() => window.__openingFeed('card-closed'));
}
ok((await page.evaluate(() => window.__opening())) === 'tuto-pages', 'script avancé jusqu’à la lecture des pages (fenêtre ouverte, étapes actives)');
// Il ne ferme PAS la fenêtre : il trace et valide le bon schéma par-dessus.
const sol = await page.evaluate(async () => (await fetch('/tests/fixtures/wire-targets.json').then((r) => r.json()))['l1'].solution);
await page.evaluate((b) => window.__setBoard(b), sol);
await page.waitForFunction(() => document.getElementById('result-modal').classList.contains('open'), null, { timeout: 10000 });
ok((await page.evaluate(() => window.__opening())) === 'done', 'réussite pendant le script → done');
ok(await page.evaluate(() => document.getElementById('schema-panel').classList.contains('tucked')), 'panneau rangé par la célébration, resté effacé sous la modale de résultat');
ok(await page.evaluate(() => !document.getElementById('hint-btn').hidden), 'indices rendus dès done');
// La réussite clot le script : l'écran des primes appartient au jeu normal
// (spéc. #15 — « aucune carte pendant le script » ne survit pas au done).
// Ses cartes couvrent la modale et ne se ferment qu'à la demande : le test
// joue le joueur qui les feuillette (Échap = carte suivante, jamais de
// temporisation) avant d'atteindre « Niveau suivant ».
// La première carte peut mettre quelques secondes (célébration, puis flush).
const firstCard = await page
  .waitForFunction(() => !document.getElementById('prize-overlay').hidden, null, { timeout: 15000 })
  .catch(() => null);
ok(!!firstCard, 'première carte de prime présentée après la fin du script');
let cards = 0;
for (let i = 0; i < 12; i++) {
  const up = await page.evaluate(() => !document.getElementById('prize-overlay').hidden);
  if (!up) break;
  await page.keyboard.press('Escape'); // carte suivante, ou fermeture
  cards++;
  await page.waitForTimeout(250);
}
ok(cards > 0, `cartes de prime de la fin de script tournent à la demande (${cards} fermée(s))`);
await page.click('#result-next');
await page.waitForFunction(() => window.__opening() === 'done' && !document.getElementById('schema-panel').classList.contains('tucked'), null, { timeout: 8000 });
const l2 = await page.evaluate(() => document.getElementById('level-title')?.textContent ?? document.querySelector('#hud-top h1')?.textContent ?? '');
ok(String(l2).startsWith('2/'), `niveau 2 chargé (${String(l2).slice(0, 24)})`);
// Le retour en glisse est animé : attendre la position, pas la classe.
const back = await page
  .waitForFunction(() => {
    const r = document.getElementById('schema-panel').getBoundingClientRect();
    return r.right > 0 && r.left < window.innerWidth;
  }, null, { timeout: 8000 })
  .catch(() => null);
ok(!!back, 'panneau revenu à l’écran au niveau 2');
await page.waitForTimeout(600);
await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);
