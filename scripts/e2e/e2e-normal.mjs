// Suite E2E « parcours normal » : un élève qui n'a PAS besoin d'aide ne doit
// JAMAIS voir la carte conseil, et rien ne doit le bloquer. Même chronologie
// horodatée que e2e-accompaniment.mjs, côté niveau 2 après niveau 1 gagné.
const { chromium } = await import(
  'playwright-core'
).then((m) => (m.chromium ? m : m.default));
import { homedir } from 'node:os';

const log = [];
const cell = async (page, gx, gy) =>
  page.evaluate(([x, y]) => {
    const svg = document.getElementById('board');
    const p = new DOMPoint(32 + x * 44, 32 + y * 44).matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  }, [gx, gy]);
const clickCell = async (page, gx, gy) => {
  const p = await cell(page, gx, gy);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
};

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_BIN ??
    `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
const T0 = Date.now();
page.on('pageerror', (e) => log.push('PAGEERROR: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') log.push('CONSOLE: ' + m.text().slice(0, 120));
});
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
await page.evaluate(() => {
  const k = 'jeu-elec.v1';
  const p = JSON.parse(localStorage.getItem(k) ?? '{}');
  p.solved = ['l1']; // élève qui a déjà réussi le niveau 1 : coach terminé
  p.coach = true;
  localStorage.setItem(k, JSON.stringify(p));
});
await page.evaluate(() => window.__goto(1)); // niveau 2
await page.waitForFunction(() => document.getElementById('level-title')?.textContent.includes('/788'), null, { timeout: 20000, polling: 60 });
await page.waitForTimeout(2200);
const modal = await page.waitForSelector('#tutorial-modal.open', { timeout: 3000 }).catch(() => null);
if (modal) {
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
}

// Une seule erreur : la puce suffit, aucune carte ne doit s'imposer.
await clickCell(page, 4, 3); // la pile
await page.evaluate(() => window.__board.setTool('erase'));
await clickCell(page, 4, 3); // gomme
await page.waitForTimeout(600);
const cardShown = await page.locator('#coach-card:not([hidden])').count();
const status = await page.evaluate(() => document.getElementById('status').textContent.trim());
log.push(`t+${Date.now() - T0} ms · 1ʳᵉ erreur : carte conseil ${cardShown ? 'AFFICHÉE (anormal)' : 'absente (normal)'} — toast « ${status.slice(0, 52)} »`);

// Deuxième erreur du même genre : la carte doit venir. Impasse réaliste au
// niveau 2 : les bonnes pièces, un fil de la solution en moins (« boucle à
// fermer »), puis retour, puis encore la même impasse.
const sol = await page.evaluate(async () => {
  const f = await fetch('/tests/fixtures/wire-targets.json').then((r) => r.json());
  return f['l2'].solution;
});
const boards = [
  { components: sol.components, wires: sol.wires.slice(0, -1) }, // dangling
  { components: [sol.components[0]], wires: [] }, // « À compléter »
];
await page.evaluate((b) => window.__setBoard(b), boards[0]);
await page.waitForTimeout(500);
await page.evaluate((b) => window.__setBoard(b), boards[1]);
await page.waitForTimeout(500);
await page.evaluate((b) => window.__setBoard(b), boards[0]);
const card2 = (await page.waitForSelector('#coach-card:not([hidden])', { timeout: 8000 }).catch(() => null)) ? 1 : 0;
const txt2 = await page.evaluate(() => document.getElementById('coach-card')?.textContent.replace(/\s+/g, ' ').trim() ?? '');
log.push(`t+${Date.now() - T0} ms · récidive : carte ${card2 ? `conseil ✓ "${txt2.slice(0, 56)}"` : 'ABSENTÉ (anormal)'}`);
if (card2) await page.keyboard.press('Escape');
await page.screenshot({ path: '/tmp/opencode/niv2-conseil.png' });

console.log(log.join('\n'));
await browser.close();
