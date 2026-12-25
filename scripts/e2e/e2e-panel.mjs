// Suite E2E du repli des panneaux : le chevron #schema-toggle doit fonctionner
// à TOUTES les dimensions d'écran (plus seulement téléphone) et le repli prend
// **la forme du bord qu'il occupe** — en colonnes (paysage), une bande
// verticale collée au bord droit, haute comme la colonne et large comme son
// chevron ; en empilé (portrait), une ligne ancrée en bas, réduite à sa barre
// de titre. L'état est persisté (rechargement) et le dépli rend sa taille au
// panneau. Le panneau « Ambiance et caméra » (#scene-tools) a les mêmes droits
// partout : **replié en pastillon par défaut**, mais **toujours calé dans le
// coin bas gauche de la scène 3D** — y compris en empilé quand le panneau de
// dessin est replié sur sa barre (le pastillon se pose contre son chant, sans
// laisser le vide de deux hauteurs de panneau).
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
      toggleInside: (() => {
        const t = document.getElementById('schema-toggle').getBoundingClientRect();
        return t.left >= 0 && t.right <= window.innerWidth && t.top >= 0 && t.bottom <= window.innerHeight;
      })(),
      boardShown: document.getElementById('board-outer').getBoundingClientRect().height > 0,
      validateShown: document.getElementById('validate-row').getBoundingClientRect().width > 0,
      h: r.height,
      w: r.width,
      right: r.right,
      bottom: r.bottom,
      vh: window.innerHeight,
      vw: window.innerWidth,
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
  ok(
    g.w < 70 && g.h > 400 && g.right >= g.vw - 14 && g.toggleInside,
    `replié en colonnes : une bande verticale collée au bord droit (large = ${Math.round(g.w)}, haute = ${Math.round(g.h)}, chevron dans l'écran)`,
  );
  ok(!g.validateShown, 'dans la bande de droite : pastille d’état et Indices attendront l’atelier ouvert');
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
  ok(
    g.w > 400 && g.validateShown && g.toggleInside,
    'en empilé, le repli reste une ligne en bas qui garde ses commandes',
  );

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
  ok(g.validateShown, 'la ligne en bas du téléphone garde la pastille d’état et les indices');
  await page.click('#schema-toggle');

  // Téléphone paysage (colonnes) : le repli devient une bande verticale à droite
  // (avant la correction, top+bottom verrouillaient la hauteur et le « repli »
  // laissait un grand panneau vide).
  await setViewport(page, 740, 420);
  g = await geom(page);
  ok(g.ui === 'phone' && g.flow === 'columns', `téléphone 740×420 = phone/colonnes (${g.ui}/${g.flow})`);
  await page.click('#schema-toggle');
  await page.waitForTimeout(150);
  g = await geom(page);
  ok(
    g.collapsed && g.w < 70 && g.h > 200 && g.right >= g.vw - 14 && g.toggleInside,
    `téléphone paysage : bande verticale à droite, large comme son chevron (large = ${Math.round(g.w)}, haute = ${Math.round(g.h)})`,
  );
  await page.close();
}

// --- 4) pastillon « Ambiance et caméra » : replié par défaut, coin bas gauche
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  await seedNormal(page); // sauvegarde sans clé ui → nouveau défaut : replié
  const pill = () =>
    page.evaluate(() => {
      const el = document.getElementById('scene-tools');
      const r = el.getBoundingClientRect();
      return {
        collapsed: el.classList.contains('collapsed'),
        x: r.left,
        gap: window.innerHeight - r.bottom,
        selectShown: document.getElementById('backdrop-select').getBoundingClientRect().width > 0,
        stored: JSON.parse(localStorage.getItem('jeu-elec.v1')).ui?.sceneCollapsed,
      };
    });
  let p = await pill();
  ok(p.collapsed && !p.selectShown, 'desktop, sauvegarde neuve : « Ambiance et caméra » replié en pastillon');
  ok(
    Math.abs(p.x - 12) < 2 && Math.abs(p.gap - 12) < 2,
    `pastillon collé au coin bas gauche de la scène (x = ${Math.round(p.x)}, marge = ${Math.round(p.gap)})`,
  );
  await page.click('#scene-tools-toggle');
  await page.waitForTimeout(200);
  p = await pill();
  ok(!p.collapsed && p.selectShown, 'clic sur le pastillon → panneau déplié, ambiance accessible');
  ok(p.stored === false, 'choix « déplié » persisté (le geste du joueur prime sur le défaut)');
  ok(
    Math.abs(p.x - 12) < 2 && Math.abs(p.gap - 12) < 2,
    'déplié aussi : toujours dans le coin bas gauche (x = 12, marge = 12)',
  );
  // Rechargement : le choix explicite « déplié » survit (le défaut ne s'applique
  // qu'en l'absence de clé).
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await dismissModals(page);
  p = await pill();
  ok(!p.collapsed, 'rechargement : « déplié » explicite respecté (pas de retour au défaut)');
  await page.close();
}

// --- 5) empilé, panneau de dessin replié : le pastillon colle la barre -------
{
  // L'ancien trou : en portrait, le pastillon restait calé à deux hauteurs de
  // panneau au-dessus de la barre de titre repliée (376 px de vide mesurés).
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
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
        opening: 'off',
        coach: true,
        ui: { schemaCollapsed: true },
      }),
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await dismissModals(page);
  await page.waitForTimeout(700);
  const g = await page.evaluate(() => {
    const r = document.getElementById('scene-tools').getBoundingClientRect();
    const bar = document.getElementById('schema-panel').getBoundingClientRect();
    return {
      x: r.left,
      gap: bar.top - r.bottom,
      collapsedBar: document.getElementById('schema-panel').classList.contains('collapsed'),
    };
  });
  ok(g.collapsedBar, 'téléphone portrait : panneau de dessin replié sur sa barre (seed)');
  ok(Math.abs(g.x - 12) < 2, `pastillon toujours collé au bord gauche (x = ${Math.round(g.x)})`);
  ok(
    g.gap > 6 && g.gap < 30,
    `le pastillon se pose contre le chant de la barre repliée, sans vide (écart = ${Math.round(g.gap)} px)`,
  );
  await page.close();
}

// --- 4 bis) Téléphone portrait, script d'ouverture : panneau de dessin **rangé** ---
{
  // Début du niveau 1 : le calque `tucked` efface le plan de tracé — la zone
  // 3D descend jusqu'au bas de l'écran. Le pastillon « Ambiance » ne doit pas
  // rester à la hauteur d'un panneau absent (mesuré flottant à y = 358/844
  // avant correction) : il retrouve le coin bas gauche de la scène, 12 px.
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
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
        opening: 'vitrine-pile',
        coach: true,
        ui: {},
      }),
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__opening?.() === 'vitrine-pile', null, { timeout: 20000 });
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => {
    const r = document.getElementById('scene-tools').getBoundingClientRect();
    return {
      tucked: document.getElementById('schema-panel').classList.contains('tucked'),
      x: r.left,
      gapBottom: innerHeight - r.bottom,
      visible: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    };
  });
  ok(t.tucked, 'script d’ouverture : le panneau de tracé est rangé (hors écran)');
  ok(t.visible && Math.abs(t.x - 12) < 2 && Math.abs(t.gapBottom - 12) < 2,
    `pastillon dans le coin bas gauche de la 3D (x = ${Math.round(t.x)}, marge basse = ${Math.round(t.gapBottom)})`);
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);
