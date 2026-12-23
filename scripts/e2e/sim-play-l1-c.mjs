// C) Joueur « presse-bouton » : ferme le tutoriel, PASSE le didacticiel, puis
// résout avec les outils réels. Vérifie que passer le coach n'empêche ni de
// jouer ni de gagner, et ce que le joueur entend pendant la résolution.
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core'
).then((m) => (m.chromium ? m : m.default));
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
await page.evaluate(() => {
  window.__log = [];
  const watch = (id, tag) => new MutationObserver(() => {
    const t = document.getElementById(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const last = window.__log[window.__log.length - 1];
    if (!last || last.tag !== tag || last.text !== t) window.__log.push({ t: Math.round(performance.now()), tag, text: t.slice(0, 110) });
  }).observe(document.getElementById(id), { childList: true, subtree: true, characterData: true });
  watch('status', 'toast'); watch('check-state', 'puce');
});
await page.keyboard.press('Escape'); // tutoriel intro
await page.evaluate(() => [...document.querySelectorAll('#coach button')].find((b) => b.textContent.includes('Passer'))?.click());
say('coach passé via le bouton : bannière = ' + JSON.stringify(await page.evaluate(() => document.getElementById('coach').hidden)));

const cell = (x, y) => page.evaluate(([gx, gy]) => {
  const el = document.getElementById('board');
  const r = el.getBoundingClientRect();
  const ctm = el.getScreenCTM();
  const p = new DOMPoint(32 + gx * 44, 32 + gy * 44).matrixTransform(ctm);
  return { x: Math.round(p.x), y: Math.round(p.y), sanity: { rect: [Math.round(r.x), Math.round(r.y)] } };
}, [x, y]);
const click = async (x, y) => { const p = await cell(x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(250); };
const tool = async (where, label) => {
  const pt = await page.evaluate(([w, txt]) => {
    const btn = [...document.querySelectorAll(`#${w} .tool-btn`)].find((b) => b.textContent.includes(txt));
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }, [where, label]);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(150);
};
await click(4, 3); // pile (outil par défaut)
await tool('tools-palette', 'Lampe');
await click(4, 2);
await tool('tools-palette', 'Fil');
await click(3, 2); await click(3, 3);
await click(5, 2); await click(5, 3);
const win = await page.waitForSelector('#result-modal.open', { timeout: 8000 })
  .then(() => true).catch(() => false);
say('victoire par gestes réels : ' + win);
say('puce : ' + JSON.stringify(await page.evaluate(() => document.getElementById('check-state')?.textContent.trim())));
for (const e of await page.evaluate(() => window.__log)) console.log('  ·', String(e.t).padStart(5), e.tag, '→', e.text);
await browser.close();
