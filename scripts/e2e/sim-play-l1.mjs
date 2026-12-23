// Chronologie de la prise en main du niveau 1 (profil vierge) : on ouvre le
// jeu, on observe ce qui s'affiche tout seul, puis on joue le parcours guidé
// (didacticiel + 9 étapes du coach) avec de VRAIS gestes, en horodatant chaque
// changement d'écran. Sert à mesurer le « vide » entre les interventions du
// jeu. Lancement : node scripts/e2e/sim-play-l1.mjs
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core'
).then((m) => (m.chromium ? m : m.default));
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const EXE = process.env.CHROME_BIN ??
  `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`;
const APP = process.env.APP_URL ?? 'http://localhost:5199/';
const T0 = Date.now();

const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
page.on('dialog', (d) => d.accept());

// Horloge + sonde d'état : ce que le joueur voit à l'instant t.
const stamp = () => String(Date.now() - T0).padStart(5, ' ') + ' ms';
const say = (label, detail = '') => console.log(`${stamp()}  ${label}${detail ? '  — ' + detail : ''}`);
const screen = () =>
  page.evaluate(() => {
    const vis = (id) => {
      const e = document.getElementById(id);
      return e && !e.hidden && getComputedStyle(e).display !== 'none';
    };
    const txt = (id) => document.getElementById(id)?.textContent?.trim() ?? '';
    return {
      coach: vis('coach') ? txt('coach').replace(/\s+/g, ' ').slice(0, 90) : null,
      status: txt('status').replace(/\s+/g, ' ').slice(0, 80) || null,
      check: txt('check-state').replace(/\s+/g, ' ').slice(0, 30) || null,
      tutorial: document.getElementById('tutorial-modal')?.classList.contains('open') ?? false,
      result: document.getElementById('result-modal')?.classList.contains('open') ?? false,
      prize: vis('prize-overlay'),
      warning: vis('warning'),
      prompt: txt('prompt').replace(/\s+/g, ' ').slice(0, 70),
    };
  });
const show = (label) =>
  screen().then((s) => {
    say(label, JSON.stringify(s));
    return s;
  });

// --- Ouverture, profil vierge ------------------------------------------------
await page.goto(APP, { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
await show('ouverture (profil vierge)');

// Le tutoriel « interface » s'ouvre tout seul : combien de temps ?
const tutoOpen0 = await page.evaluate(() => document.getElementById('tutorial-modal')?.classList.contains('open'));
say('tutoriel auto-ouvert ?', String(tutoOpen0));
if (tutoOpen0) {
  await page.screenshot({ path: '/tmp/opencode/l1-a-tuto.png' });
  await page.keyboard.press('Escape');
}
await show('après fermeture du tutoriel');

// --- Repérer les cibles à l'écran -------------------------------------------
const geom = await page.evaluate(() => {
  const b = (id) => {
    const r = document.getElementById(id)?.getBoundingClientRect();
    return r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null;
  };
  return { scene: b('scene'), board: b('board'), coach: b('coach'), palette: b('tools-palette') };
});
say('géométrie', JSON.stringify(geom));
await page.screenshot({ path: '/tmp/opencode/l1-b-board.png' });

// Où cliquer dans la scène 3D pour toucher la pile / la lampe ? (pickInfo)
const pickScan = async (kind) => {
  const p = await page.evaluate((wanted) => {
    const r = document.getElementById('scene').getBoundingClientRect();
    for (let fy = 0.15; fy < 0.9; fy += 0.05) {
      for (let fx = 0.1; fx < 0.95; fx += 0.04) {
        const cx = Math.round(r.x + r.width * fx);
        const cy = Math.round(r.y + r.height * fy);
        const info = window.__pick(cx, cy);
        if (info && info.kind === wanted) return { x: cx, y: cy };
      }
    }
    return null;
  }, kind);
  return p;
};

const t0 = Date.now();
// --- Le parcours guidé, avec gestes réels ------------------------------------
const battery = await pickScan('battery');
say('pile trouvée à l\'écran', JSON.stringify(battery));
if (battery) { await page.mouse.click(battery.x, battery.y); await page.waitForTimeout(300); }
await show('1 · clic sur la pile');

// Orbit : glisser sur le fond de la scène.
if (geom.scene) {
  const sx = geom.scene.x + geom.scene.w * 0.5;
  const sy = geom.scene.y + geom.scene.h * 0.2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 160, sy + 40, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(400);
}
await show('2 · orbit caméra');

const lamp = await pickScan('lamp');
say('lampe trouvée à l\'écran', JSON.stringify(lamp));
if (lamp) { await page.mouse.click(lamp.x, lamp.y); await page.waitForTimeout(300); }
await show('3 · clic ampoule (dévisser)');
if (lamp) { await page.mouse.click(lamp.x, lamp.y); await page.waitForTimeout(300); }
await show('4 · revisser');

// Outils de la palette : vrais clics sur les boutons.
const clickTool = async (where, label) => {
  const pt = await page.evaluate(([w, txt]) => {
    const btn = [...document.querySelectorAll(`#${w} .tool-btn`)].find((b) => b.textContent.includes(txt));
    if (!btn) return null;
    const r = btn.getBoundingClientRect();
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) };
  }, [where, label]);
  if (pt) { await page.mouse.click(pt.x, pt.y); await page.waitForTimeout(200); }
  return pt;
};
await clickTool('tools-palette', 'Lampe');
await show('5 · outil Lampe pris');

const cellPt = await page.evaluate(() => {
  const r = document.getElementById('board').getBoundingClientRect();
  // case (1,1) environ, dans le tiers haut-gauche du plan.
  return { x: Math.round(r.x + r.width * 0.35), y: Math.round(r.y + r.height * 0.4) };
});
await page.mouse.click(cellPt.x, cellPt.y);
await page.waitForTimeout(300);
await show('6 · lampe posée');

await clickTool('tools-edit', 'Gomme');
await show('7 · gomme prise');
await page.mouse.click(cellPt.x, cellPt.y);
await page.waitForTimeout(300);
await show('8 · gomme utilisée');

await clickTool('tools-palette', 'Fil');
await show('9 · fil pris (fin du coach ?)');

const coachLeft = await page.evaluate(() => {
  const c = document.getElementById('coach');
  return !c.hidden ? c.textContent.replace(/\s+/g, ' ').trim() : null;
});
say('bannière coach restante', coachLeft ?? '(plus rien)');
await page.screenshot({ path: '/tmp/opencode/l1-c-post-coach.png' });

// --- Le joueur est lâché : que reste-t-il pour le guider ? --------------------
// Phase 1 : on ne touche à rien 12 s (le jeu parle-t-il de lui-même ?).
say('— lâcher le joueur : attente 12 s sans geste —');
const idle = await page.evaluate(async () => {
  const before = document.getElementById('status')?.textContent?.trim() ?? '';
  const coachBefore = document.getElementById('coach')?.hidden;
  await new Promise((r) => setTimeout(r, 12000));
  const after = document.getElementById('status')?.textContent?.trim() ?? '';
  const coachAfter = document.getElementById('coach')?.hidden;
  return { statusChanged: before !== after, coachChanged: coachBefore !== coachAfter };
});
say('pendant 12 s d\'inactivité', JSON.stringify(idle));

// Phase 2 : schéma complet mais INCOMPLET (la pile et la lampe, un seul fil :
// la boucle n'est pas fermée) pour voir la qualité du feedback d'erreur.
const wrong = {
  components: [
    { id: 'B1', kind: 'battery', x: 4, y: 3, rot: 0 },
    { id: 'LA', kind: 'lamp', x: 4, y: 2, rot: 0 },
  ],
  wires: [{ a: { x: 3, y: 2 }, b: { x: 3, y: 3 } }],
};
await page.evaluate((s) => { window.__board.load(s); window.__check(); }, wrong);
await page.waitForTimeout(600);
await show('un seul fil posé (feedback d\'erreur)');
await page.screenshot({ path: '/tmp/opencode/l1-c2-erreur.png' });

// Phase 3 : la solution.
await page.evaluate((sol) => { window.__board.load(sol); window.__check(); },
  JSON.parse(readFileSync('/projects/jeu-elec/tests/fixtures/wire-targets.json', 'utf8')).l1.solution);
await page.waitForSelector('#result-modal.open', { timeout: 15000 });
await page.waitForTimeout(1500);
await show('validation (modale ouverte)');
await page.screenshot({ path: '/tmp/opencode/l1-d-result.png' });

const total = Date.now() - t0;
say('durée du parcours guidé (hors ouverture)', `${total} ms`);
await browser.close();
