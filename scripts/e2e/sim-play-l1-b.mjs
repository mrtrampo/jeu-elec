// Compléments de la simulation prise en main :
// A) joueur passif 15 s : le jeu prend-il la parole ? (historique #status)
// B) joueur compétent : résout le niveau sans suivre le coach (steps bloquées)
//    — le coach gêne-t-il ? que voit-il pendant la résolution ?
// C) clic sur « Indices » : ce que l'entraînement propose.
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core'
).then((m) => (m.chromium ? m : m.default));
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const EXE = process.env.CHROME_BIN ??
  `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`;
const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const T0 = Date.now();
const say = (m) => console.log(String(Date.now() - T0).padStart(5) + ' ms  ' + m);

const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
page.on('dialog', (d) => d.accept());
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });

// Sonde : historique de toutes les phrases du jeu (toasts, bannière, pastille).
await page.evaluate(() => {
  window.__log = [];
  const watch = (el, tag) => new MutationObserver(() => {
    const t = el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const last = window.__log[window.__log.length - 1];
    if (!last || last.tag !== tag || last.text !== t) window.__log.push({ t: Math.round(performance.now()), tag, text: t.slice(0, 110) });
  }).observe(el, { childList: true, subtree: true, characterData: true });
  watch(document.getElementById('status'), 'toast');
  watch(document.getElementById('coach'), 'coach');
  watch(document.getElementById('check-state'), 'puce');
});
await page.keyboard.press('Escape'); // ferme le tutoriel intro
say('A — profil vierge, tuteur fermé ; 15 s de silence…');
await page.waitForTimeout(15000);
say('A — le jeu a dit : ' + JSON.stringify(await page.evaluate(() => window.__log)));

// C) deux indices, coup sur coup.
await page.click('#hint-btn');
await page.waitForTimeout(400);
await page.click('#hint-btn');
await page.waitForTimeout(400);
say('C — indices affichés : ' + JSON.stringify(await page.evaluate(() =>
  [...document.querySelectorAll('#hint-list li')].map((li) => li.textContent.slice(0, 90)))));

// B) joueur compétent : pose directe sans écouter le coach.
const before = await page.evaluate(() => window.__log.filter((e) => e.tag === 'coach').length);
await page.evaluate(() => { window.__log.push({ tag: 'marque', text: '— début résolution directe —' }); });
const fx = JSON.parse(readFileSync('/projects/jeu-elec/tests/fixtures/wire-targets.json', 'utf8'));
// Gestes réels : outil Pile déjà pris au chargement → clic grille ; puis Lampe ;
// puis Fil + deux bornes. On passe par l'API du plan pour les coordonnées.
const cell = (x, y) => page.evaluate(([gx, gy]) => {
  const r = document.getElementById('board').getBoundingClientRect();
  const vx = 32 + gx * 44; // MARGIN=32, CELL=44 (viewBox 456×324 → échelle)
  const vy = 32 + gy * 44;
  return { x: Math.round(r.x + (vx / 456) * r.width), y: Math.round(r.y + (vy / 324) * r.height) };
}, [x, y]);
const click = async (x, y) => { const p = await cell(x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(250); };
await click(4, 3); // pile en (4,3) comme la solution
await clickToolClick('tools-palette', 'Lampe');
await click(4, 2);
await clickToolClick('tools-palette', 'Fil');
await click(3, 3); await click(3, 2);
await clickToolClick('tools-palette', 'Fil');
await click(5, 2); await click(5, 3);
await page.waitForSelector('#result-modal.open', { timeout: 15000 }).then(() => say('B — victoire sans suivre le coach')).catch(() => say('B — PAS de victoire'));
async function clickToolClick(where, label) {
  const pt = await page.evaluate(([w, txt]) => {
    const btn = [...document.querySelectorAll(`#${w} .tool-btn`)].find((b) => b.textContent.includes(txt));
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }, [where, label]);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(150);
}
const coachAtEnd = await page.evaluate(() => {
  const c = document.getElementById('coach');
  return c.hidden ? null : c.textContent.replace(/\s+/g, ' ').slice(0, 80);
});
say('B — bannière coach à la fin : ' + JSON.stringify(coachAtEnd));
const log = await page.evaluate(() => window.__log);
for (const e of log) if (e.tag !== 'marque') console.log('  ·', e.t, e.tag, '→', e.text);
await browser.close();
