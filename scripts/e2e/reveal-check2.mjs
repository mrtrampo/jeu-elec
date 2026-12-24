// Contrôle révélation à plat : pour chaque niveau, on révèle le câblage caché
// et on vérifie (via scene.lastReveal()) que tout est posé à plat SUR le
// plateau : zéro arc aérien, altitude unique des câbles, aucun fil ne survole
// un composant, et tout tient dans le plateau.
import { homedir } from 'node:os';
const { chromium } = await import(process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core')
  .then((m) => (m.chromium ? m : m.default));
const EXE = process.env.CHROME_BIN
  ?? homedir() + '/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell';
const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.evaluate(() => window.__unlockAll());

const N = await page.evaluate(() => document.querySelectorAll('#level-list button').length || window.__board ? 47 : 47);

const WIRE_Y = 0.065 + 0.01 + 0.001; // TRAY_TOP + WIRE_R + marge
const results = [];
for (let lvl = 0; lvl < 47; lvl++) {
  await page.evaluate((i) => window.__goto(i), lvl);
  await page.waitForTimeout(120);
  const r = await page.evaluate(() => {
    window.__reveal(0);
    return window.__lastReveal();
  });
  await page.waitForTimeout(80);
  if (!r) { results.push({ lvl, err: 'null' }); continue; }
  if (r.arcs > 0) (await import('node:fs')).writeFileSync('/tmp/opencode/reveal-fail-l' + (lvl + 1) + '.json', JSON.stringify(r, null, 1));
  const obs = r.obstacles;
  const wood = r.wood; // rives du bois par niveau (boîtier taillé au circuit)
  const distSegRect = (p, q, rc) => {
    // distance min segment/rectangle (approx : sous-échantillonne le segment).
    let best = Infinity;
    for (let t = 0; t <= 20; t++) {
      const x = p.x + (q.x - p.x) * (t / 20);
      const y = p.z + (q.z - p.z) * (t / 20);
      const dx = Math.max(rc.x0 - x, 0, x - rc.x1);
      const dy = Math.max(rc.z0 - y, 0, y - rc.z1);
      best = Math.min(best, Math.hypot(dx, dy));
    }
    return best;
  };
  let maxAlt = 0, minAlt = 99, outTray = 0, arcs = r.arcs, wires = r.cables.length;
  // recouvrement fil/composant : un segment ne doit pas passer À L'INTÉRIEUR
  // d'une empreinte, sauf au voisinage de ses propres extrémités (la pince est
  // posée sur le capot, au-dessus de lui).
  let overlaps = 0;
  const near = (rc, p) => Math.hypot((rc.x0 + rc.x1) / 2 - p.x, (rc.z0 + rc.z1) / 2 - p.z) < 0.16;
  for (const cable of r.cables) {
    const e0 = cable[0], e1 = cable[cable.length - 1];
    for (let i = 0; i < cable.length; i++) {
      const p = cable[i];
      maxAlt = Math.max(maxAlt, p.y); minAlt = Math.min(minAlt, p.y);
      if (p.x < wood.cx - wood.hx - 1e-6 || p.x > wood.cx + wood.hx + 1e-6
        || p.z < wood.cz - wood.hz - 1e-6 || p.z > wood.cz + wood.hz + 1e-6) outTray++;
      if (i === 0) continue;
      const q = cable[i - 1];
      for (const rc of obs) {
        if (near(rc, e0) || near(rc, e1)) continue;
        for (let t = 0; t <= 20; t++) {
          const x = p.x + (q.x - p.x) * (t / 20);
          const y = p.z + (q.z - p.z) * (t / 20);
          if (x > rc.x0 + 1e-4 && x < rc.x1 - 1e-4 && y > rc.z0 + 1e-4 && y < rc.z1 - 1e-4) {
            overlaps++;
            break;
          }
        }
      }
    }
  }
  results.push({ lvl, wires, arcs, maxAlt: +maxAlt.toFixed(4), minAlt: +minAlt.toFixed(4), outTray, overlaps });
}
const badArc = results.filter((r) => r.arcs > 0);
const badOut = results.filter((r) => r.outTray > 0);
const badOv = results.filter((r) => (r.overlaps || 0) > 0);
const maxA = Math.max(...results.map((r) => r.maxAlt || 0));
const minA = Math.min(...results.map((r) => r.minAlt || 99));
console.log('niveaux:', results.length, '| WIRE_Y attendue:', +WIRE_Y.toFixed(4));
console.log('altitude min/max (hors montées):', minA, maxA);
console.log('niveaux avec arcs aériens:', badArc.map((r) => r.lvl + ':w' + r.wires));
console.log('niveaux hors plateau:', badOut.map((r) => r.lvl + '×' + r.outTray));
console.log('niveaux recouvrant un composant:', badOv.map((r) => r.lvl + '×' + r.overlaps));
await browser.close();
