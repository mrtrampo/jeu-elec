// Contrôle E2E du lot « écran plein écran des récompenses + variantes +
// panneau ajustable » : (1) l'écran passe APRÈS la modale de résultat et
// occupe tout l'écran ; (2) la pièce du niveau suivant est présentée à la
// validation du niveau courant, avec la note qui l'annonce ; (3) à l'accès
// direct d'un niveau-jalon, l'écran attend la stabilisation ; (4) la poignée
// du bord libre redimensionne le panneau (colonnes et empilé) et survit au
// rechargement ; (5) captures des variantes 3D et de l'album.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core').then((m) => (m.chromium ? m : m.default));
import { readFileSync } from 'node:fs';

const APP = process.env.APP_URL ?? 'http://localhost:5199/';
const fx = JSON.parse(readFileSync('/projects/jeu-elec/tests/fixtures/wire-targets.json', 'utf8'));
let failed = 0;
const ok = (cond, msg) => {
  console.log((cond ? 'OK   ' : 'ÉCHEC ') + msg);
  if (!cond) failed++;
};

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN ?? undefined,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const newPage = async (vw, vh) => {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(APP, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  // Sauvegarde fraîche SANS le script d'ouverture (née avant lui : « off ») :
  // cette suite mesure les primes et la poignée, pas la pédagogie du niveau 1.
  // « off » garde l'ancien parcours en cartes (les vitrines #17/#22 sont
  // réservées aux sauvegardes « done » — voir e2e-vitrines.mjs).
  await page.evaluate(() =>
    localStorage.setItem('jeu-elec.v1', JSON.stringify({ level: 0, solved: [], schemas: {}, opening: 'off', coach: true })),
  );
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.keyboard.press('Escape'); // tuteur de découverte éventuel
  return page;
};
const prizeVisible = (page) =>
  page.evaluate(() => {
    const o = document.getElementById('prize-overlay');
    return !o.hidden && getComputedStyle(o).display !== 'none';
  });
/** Vider la file en cours (l'accès d'un niveau amène ses propres primes). */
const dismissPrizes = async (page) => {
  for (let i = 0; i < 30 && (await prizeVisible(page)); i++) {
    await page.click('#prize-next');
    await page.waitForTimeout(100);
  }
};

// --- 1) Validation → modale → écran plein écran (jamais l'inverse) -----------
{
  const page = await newPage(1280, 800);
  // L'entrée du niveau 1 amène sa propre prime (palier d'étapes) : on la
  // présente puis on la vide avant de mesurer la séquence de validation.
  await page.waitForTimeout(1500);
  await dismissPrizes(page);
  await page.evaluate(() => {
    window.__t = { modal: 0, prize: 0 };
    window.__watch = setInterval(() => {
      if (!window.__t.modal && document.getElementById('result-modal').classList.contains('open'))
        window.__t.modal = performance.now();
      const o = document.getElementById('prize-overlay');
      if (!window.__t.prize && !o.hidden) window.__t.prize = performance.now();
    }, 30);
  });
  await page.evaluate((sol) => {
    window.__board.load(sol);
    window.__check();
  }, fx.l1.solution);
  await page.waitForSelector('#result-modal.open', { timeout: 15000 });
  const t0 = Date.now();
  while (Date.now() - t0 < 8000 && !(await prizeVisible(page))) await page.waitForTimeout(60);
  // Laisser le moniteur (intervalle nourri à ~100 ms sur swiftshader chargé)
  // enregistrer l'instant : sans cette marge, la lecture peut le précéder.
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => window.__t);
  ok(t.modal > 0 && t.prize > 0, `écran et modale vus (modal=${Math.round(t.modal)}, prize=${Math.round(t.prize)})`);
  ok(t.prize >= t.modal, `écran AFTER la modale (+${Math.round(t.prize - t.modal)} ms)`);
  const geo = await page.evaluate(() => {
    const r = document.getElementById('prize-overlay').getBoundingClientRect();
    return { w: r.width, h: r.height, z: getComputedStyle(document.getElementById('prize-overlay')).zIndex };
  });
  ok(
    Math.abs(geo.w - 1280) < 2 && Math.abs(geo.h - 800) < 2 && Number(geo.z) >= 50,
    `écran plein format (z=${geo.z})`,
  );
  await page.screenshot({ path: '/tmp/opencode/prize-over-modal.png' });
  // Défiler les cartes : chercher la 2ᵉ douille annoncée pour le niveau 2.
  const seen = [];
  for (let i = 0; i < 8 && (await prizeVisible(page)); i++) {
    seen.push({
      kind: await page.textContent('#prize-kind'),
      name: await page.textContent('#prize-name'),
      // L'attribut « hidden » retiré = note visible : la lire, sinon vide.
      note: (await page.getAttribute('#prize-note', 'hidden')) === null ? await page.textContent('#prize-note') : '',
      icon: await page.getAttribute('#prize-use', 'href'),
    });
    await page.click('#prize-next');
    await page.waitForTimeout(150);
  }
  ok(!(await prizeVisible(page)), 'écran refermé après la dernière carte');
  const bulb = seen.find((s) => s.name.includes('2ᵉ douille'));
  ok(Boolean(bulb), `carte « 2ᵉ douille » présentée (${seen.map((s) => s.name).join(' / ')})`);
  ok(bulb && bulb.note.includes('À la suite') && bulb.note.includes('niveau suivant'), `note « sert au niveau suivant » : ${bulb ? bulb.note : ''}`);
  ok(bulb && bulb.icon === '#ic-bulb2', `icône variante de la pièce : ${bulb ? bulb.icon : ''}`);
  const owned = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('jeu-elec.v1')).collection,
  );
  ok(owned.includes('ampoule-2'), 'pièce déjà moissonnée à la validation');
  // Entrée dans le niveau 2 : plus rien à présenter.
  await page.click('#result-next');
  await page.waitForTimeout(1700);
  ok(!(await prizeVisible(page)), 'rien de neuf à l’entrée du niveau 2');
  await page.evaluate(() => localStorage.clear());
  await page.close();
}

// --- 2) Accès direct à un niveau-jalon : attendre la stabilisation ------------
{
  const page = await newPage(1280, 800);
  await page.evaluate(() => window.__goto(5)); // l6 : 3 lampes = 3ᵉ douille
  const t0 = Date.now();
  while (Date.now() - t0 < 3000 && !(await prizeVisible(page))) await page.waitForTimeout(50);
  const delay = Date.now() - t0;
  ok(delay > 700 && delay < 2600, `écran à l'accès après stabilisation (${delay} ms)`);
  await page.screenshot({ path: '/tmp/opencode/prize-fullscreen.png' });
  // Aucune temporisation : la carte posée ne tourne ni ne se ferme seule.
  const held0 = await page.textContent('#prize-name');
  await page.waitForTimeout(6500); // jadis PRIZE_PAGE_MS = 5200
  const stillThere = await prizeVisible(page);
  const held1 = stillThere ? await page.textContent('#prize-name') : '';
  ok(stillThere && held0 === held1, `carte tenue sans geste 6,5 s (${held0} → ${held1})`);
  const seen = [];
  for (let i = 0; i < 5 && (await prizeVisible(page)); i++) {
    seen.push(await page.textContent('#prize-name'));
    await page.click('#prize-next');
    await page.waitForTimeout(120);
  }
  ok(seen.some((n) => n.includes('3ᵉ douille')), `pièce du niveau présenté (${seen.join(' / ')})`);
  await page.evaluate(() => localStorage.clear());
  await page.close();
}

// --- 3) Poignée du panneau : colonnes (largeur) puis empilé (hauteur) --------
{
  const page = await newPage(1280, 800);
  // La prime d'entrée du niveau voile le plan de travail : on la vide avant
  // de saisir la poignée (l'écran des primes est volontairement au-dessus).
  await page.waitForTimeout(1400);
  await dismissPrizes(page);
  const flow = await page.evaluate(() => document.documentElement.dataset.flow);
  const w0 = await page.evaluate(() => document.querySelector('.hud-schema').getBoundingClientRect().width);
  const g = await page.evaluate(() => {
    const r = document.getElementById('panel-grip').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(g.x, g.y);
  await page.mouse.down();
  await page.mouse.move(g.x - 150, g.y, { steps: 12 });
  await page.mouse.up();
  const w1 = await page.evaluate(() => document.querySelector('.hud-schema').getBoundingClientRect().width);
  ok(w1 > w0 + 120, `poignée : largeur ${Math.round(w0)} → ${Math.round(w1)} px (flow=${flow})`);
  const scene = await page.evaluate(() => window.__debugView());
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.keyboard.press('Escape');
  const w2 = await page.evaluate(() => document.querySelector('.hud-schema').getBoundingClientRect().width);
  ok(Math.abs(w2 - w1) < 4, `largeur conservée après rechargement (${Math.round(w2)})`);
  const g2 = await page.evaluate(() => {
    const r = document.getElementById('panel-grip').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.dblclick(g2.x, g2.y);
  const w3 = await page.evaluate(() => ({
    px: document.querySelector('.hud-schema').getBoundingClientRect().width,
    css: document.documentElement.style.getPropertyValue('--panel-w'),
  }));
  ok(w3.css === '' && Math.abs(w3.px - w0) < 4, `double-clic : retour au défaut (${Math.round(w3.px)})`);

  // Empilé (téléphone portrait) : le bord libre est le bord du haut.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const h0 = await page.evaluate(() => document.querySelector('.hud-schema').getBoundingClientRect().height);
  const g3 = await page.evaluate(() => {
    const r = document.getElementById('panel-grip').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(g3.x, g3.y);
  await page.mouse.down();
  await page.mouse.move(g3.x, g3.y - 100, { steps: 10 });
  await page.mouse.up();
  const sizes = await page.evaluate(() => ({
    h: document.querySelector('.hud-schema').getBoundingClientRect().height,
    board: document.getElementById('board-cell').getBoundingClientRect().height,
  }));
  ok(sizes.h > h0 + 70, `poignée empilée : hauteur ${Math.round(h0)} → ${Math.round(sizes.h)} px`);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const h2 = await page.evaluate(() => document.querySelector('.hud-schema').getBoundingClientRect().height);
  ok(Math.abs(h2 - sizes.h) < 4, `hauteur conservée après rechargement (${Math.round(h2)})`);
  await page.screenshot({ path: '/tmp/opencode/prize-panel-stack.png' });
  await page.evaluate(() => localStorage.clear());
  await page.close();
}

// --- 4) Captures : variantes 3D et album -------------------------------------
{
  const page = await newPage(1280, 800);
  await page.evaluate(() => window.__unlockAll());
  await page.evaluate(() => window.__goto(19)); // l20 : 4 lampes
  await page.waitForTimeout(1200);
  await dismissPrizes(page);
  await page.waitForTimeout(600);
  await page.locator('#scene').screenshot({ path: '/tmp/opencode/variant-4-lamps.png' });
  await page.evaluate(() => window.__goto(81)); // l82 : 3 interrupteurs
  await page.waitForTimeout(1500);
  await dismissPrizes(page);
  await page.waitForTimeout(500);
  await page.locator('#scene').screenshot({ path: '/tmp/opencode/variant-3-switches.png' });
  // Album : cartes matérielles avec les icônes variantes.
  await page.click('#album-btn');
  await page.waitForTimeout(400);
  const icons = await page.evaluate(() =>
    [...document.querySelectorAll('#album-hardware .album-card.got')].map((c) => ({
      name: c.textContent.trim().slice(0, 22),
      ic: c.querySelector('use').getAttribute('href'),
    })),
  );
  ok(icons.some((i) => i.ic === '#ic-bulb2') && icons.some((i) => i.ic === '#ic-switch3'),
    `album : icônes variantes (${icons.map((i) => i.ic).join(' ')})`);
  await page.locator('#album-hardware').screenshot({ path: '/tmp/opencode/variant-album.png' });
  await page.evaluate(() => localStorage.clear());
  await page.close();
}

console.log(failed ? `\n${failed} ÉCHEC(S)` : '\nTout est vert');
await browser.close();
process.exit(failed ? 1 : 0);
