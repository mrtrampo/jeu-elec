// Suite E2E du repli du panneau de dessin : le chevron #schema-toggle doit
// fonctionner à TOUTES les dimensions d'écran (plus seulement téléphone) et
// dans les deux organisations — en colonnes, replié, la barre de titre se
// pose en haut de la colonne (le `bottom: auto` libère la hauteur que
// top+bottom verrouillaient : c'était aussi le bug du téléphone paysage) ; en
// empilé, elle reste ancrée en bas. L'état est persisté (rechargement) et le
// dépli rend sa taille au panneau.
//
// Lancement : node scripts/e2e/e2e-panel.mjs (voir en-tête des autres suites :
// serveur dev sur 5199 + chromium Playwright hors dépôt, CHROME_BIN).
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core'
).then((m) => (m.chromium ? m : m.default));
import { homedir } from 'node:os';

const EXE =
  process.env.CHROME_BIN ??
  `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`;
const APP = process.env.APP_URL ?? 'http://localhost:5199/';

let failed = 0;
const ok = (cond, msg) => {
  console.log((cond ? 'OK   ' : 'ÉCHEC ') + msg);
  if (!cond) failed++;
};

const browser = await chromium.launch({
  executablePath: EXE,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: `${homedir()}/.local/lib/extra` },
});

// --- aides -------------------------------------------------------------------
// l1 est un niveau pourvoyeur : à l'entrée (et au rechargement tant que la
// page n'est pas tenue pour vue), la fiche du tutoriel s'auto-ouvre et
// recouvre le panneau. Échap est une sortie licite même en découverte.
const dismissModals = async (page) => {
  for (let i = 0; i < 4; i++) {
    const open = await page.evaluate(
      () => document.getElementById('tutorial-modal')?.classList.contains('open') ?? false,
    );
    if (!open) return;
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
  }
};
const seedNormal = async (page) => {
  await page.goto(APP, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'jeu-elec.v1',
      JSON.stringify({
        level: 0,
        solved: [],
        schemas: {},
        migratedIds: true,
        opening: 'off', // sauvegarde née avant le script : pas de vitrine, pas de verrou
        coach: true,
      }),
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await dismissModals(page);
  await page.waitForTimeout(700); // le hud-in et le cadrage se posent
};
const geom = (page) =>
  page.evaluate(() => {
    const p = document.getElementById('schema-panel');
    const r = p.getBoundingClientRect();
    return {
      collapsed: p.classList.contains('collapsed'),
      aria: document.getElementById('schema-toggle').getAttribute('aria-expanded'),
      toggleVisible: document.getElementById('schema-toggle').getBoundingClientRect().width > 0,
      boardShown: document.getElementById('board-outer').getBoundingClientRect().height > 0,
      h: r.height,
      bottom: r.bottom,
      vh: window.innerHeight,
      flow: document.documentElement.dataset.flow,
      ui: document.documentElement.dataset.ui,
    };
  });
const setViewport = async (page, w, h) => {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForTimeout(500); // applyUiLayout + relayout (au plus une image)
};

// --- 1) desktop en colonnes : le chevron est visible, le repli se joue -------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  await seedNormal(page);
  let g = await geom(page);
  ok(g.ui === 'desktop' && g.flow === 'columns', `desktop 1280×800 = desktop/colonnes (${g.ui}/${g.flow})`);
  ok(g.toggleVisible, 'desktop : le chevron de repli est visible');
  ok(!g.collapsed && g.h > 400, `panneau déplié par défaut (h = ${Math.round(g.h)})`);

  await page.click('#schema-toggle');
  await page.waitForTimeout(150);
  g = await geom(page);
  ok(g.collapsed, 'clic sur le chevron → panneau replié');
  ok(g.aria === 'false' && !g.boardShown, 'replié : aria-expanded=false, plan et outils effacés');
  ok(g.h < 140, `replié en colonnes : il ne reste que la barre de titre (h = ${Math.round(g.h)})`);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')).ui?.schemaCollapsed);
  ok(stored === true, 'repli persisté dans progress.ui.schemaCollapsed');

  // Rechargement : le repli revient avec la sauvegarde.
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await dismissModals(page);
  g = await geom(page);
  ok(g.collapsed, 'rechargement : le panneau revient replié (état persisté)');

  await page.click('#schema-toggle');
  await page.waitForTimeout(150);
  g = await geom(page);
  ok(!g.collapsed && g.h > 400 && g.boardShown, `dépli rendu : le panneau reprend sa taille (h = ${Math.round(g.h)})`);
  await page.close();
}

// --- 2) desktop empilé (fenêtre haute et étroite) : barre ancrée en bas ------
{
  const page = await browser.newPage({ viewport: { width: 600, height: 900 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  await seedNormal(page);
  let g = await geom(page);
  ok(g.ui === 'desktop' && g.flow === 'stack', `desktop 600×900 = desktop/empilé (${g.ui}/${g.flow})`);
  ok(g.toggleVisible && !g.collapsed, 'empilé desktop : chevron visible, panneau déplié');

  await page.click('#schema-toggle');
  await page.waitForTimeout(150);
  g = await geom(page);
  ok(g.collapsed && g.h < 140, `replié en empilé : hauteur réduite à la barre (h = ${Math.round(g.h)})`);
  ok(Math.abs(g.bottom - (g.vh - 12)) < 2, `la barre reste ancrée en bas (bottom = ${Math.round(g.bottom)})`);

  await page.click('#schema-toggle');
  await page.waitForTimeout(150);
  g = await geom(page);
  ok(!g.collapsed && g.h > 200, `déplié, l'empilé reprend sa hauteur réglée (h = ${Math.round(g.h)})`);
  await page.close();
}

// --- 3) téléphone : régression (empilé) + le paysage colonnes qui se replie ---
{
  const page = await browser.newPage({ viewport: { width: 420, height: 740 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  await seedNormal(page);
  let g = await geom(page);
  ok(g.ui === 'phone' && g.flow === 'stack', `téléphone 420×740 = phone/empilé (${g.ui}/${g.flow})`);
  await page.click('#schema-toggle');
  await page.waitForTimeout(150);
  g = await geom(page);
  ok(g.collapsed && g.h < 140, 'régression téléphone empilé : le repli fonctionne toujours');
  await page.click('#schema-toggle');

  // Téléphone paysage (colonnes) : avant la correction, top+bottom verrouillaient
  // la hauteur et le « repli » laissait un grand panneau vide.
  await setViewport(page, 740, 420);
  g = await geom(page);
  ok(g.ui === 'phone' && g.flow === 'columns', `téléphone 740×420 = phone/colonnes (${g.ui}/${g.flow})`);
  await page.click('#schema-toggle');
  await page.waitForTimeout(150);
  g = await geom(page);
  ok(g.collapsed && g.h < 140, `téléphone paysage : le repli se réduit enfin à la barre (h = ${Math.round(g.h)})`);
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);
