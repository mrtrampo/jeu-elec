// Compare les longueurs de fils révélés pour les niveaux donnés.
// Usage : node scripts/e2e/wire-lengths.mjs [NIVEAUX]
import { homedir } from 'node:os';
const PW = process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core';
const { chromium } = await import(PW);
const EXE = process.env.CHROME_BIN
  ?? homedir() + '/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell';

const ARG = process.argv[2];
const TARGETS = ARG
  ? ARG.split(',').map(Number)
  : [1, 2, 3, 4, 5];

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, reducedMotion: 'reduce' });
const page = await ctx.newPage();
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.evaluate(() => window.__unlockAll());

console.log('Niveau | Nb fils | Longueur tot. | Croisements | Échecs');
console.log('-------|---------|---------------|-------------|-------');

for (const lvl of TARGETS) {
  await page.evaluate((n) => window.__goto(n), lvl - 1);
  await page.waitForTimeout(800);
  // Déclenche la révélation et récupère le résultat
  const info = await page.evaluate(() => {
    window.__reveal(0);
    return window.__lastReveal();
  });
  await page.waitForTimeout(100);
  if (!info) {
    console.log(`L${lvl} | pas de reveal`);
    continue;
  }
  let totalLen = 0;
  let wireCount = 0;
  for (const cable of info.cables ?? []) {
    wireCount++;
    for (let i = 1; i < cable.length; i++) {
      const dx = cable[i].x - cable[i - 1].x;
      const dz = cable[i].z - cable[i - 1].z;
      totalLen += Math.hypot(dx, dz);
    }
  }
  const crossings = (info.relaxed ?? []).filter(Boolean).length;
  const nulls = info.nulls ?? 0;
  console.log(`L${lvl} | ${wireCount} | ${totalLen.toFixed(3)} | ${crossings} | ${nulls}`);
}

await browser.close();
