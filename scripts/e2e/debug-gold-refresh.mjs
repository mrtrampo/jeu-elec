// Test de reproduction : la trace dorée doit rester visible après un
// rechargement de la page à l'étape « golden » du script d'ouverture.
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core'
).then((m) => (m.chromium ? m : m.default));
import { homedir } from 'node:os';

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_BIN ??
    `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });

const log = [];
const ok = (cond, msg) => {
  log.push(`${cond ? 'OK  ' : 'ÉCHEC'} ${msg}`);
  if (!cond) process.exitCode = 1;
};

// 1. Seed localStorage avec opening='golden' et level=0
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });

await page.evaluate(() => {
  const p = JSON.parse(localStorage.getItem('jeu-elec.v1') || '{}');
  p.opening = 'golden';
  p.level = 0;
  p.solved = [];
  p.schemas = {};
  p.migratedIds = true;
  p.migrationStamp = 2;
  p.coach = true;
  localStorage.setItem('jeu-elec.v1', JSON.stringify(p));
});

// 2. Recharger la page
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
await page.waitForTimeout(1000); // laisse le temps à l'init de se terminer

// 3. Vérifier l'état
const step = await page.evaluate(() => window.__opening?.());
ok(step === 'golden', `étape après rechargement : ${step} (attendu: golden)`);

const goldCount = await page.evaluate(
  () => document.querySelectorAll('#board .gold-trace, #board .gold-trace-wire').length,
);
ok(goldCount > 0, `trace dorée visible après rechargement (${goldCount} marques)`);

// 4. Debug info
const debug = await page.evaluate(() => {
  if (typeof window.__goldDebug !== 'function') return 'hook absent';
  return JSON.stringify(window.__goldDebug());
});
log.push(`debug: ${debug}`);

console.log(log.join('\n'));
await browser.close();
