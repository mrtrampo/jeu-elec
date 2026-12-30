// Contrôle E2E du lot « outil Fil dans la réserve + découverte objet trouvé » :
// (1) le Fil est un bouton de la réserve, pastille ∞, jamais masqué, absent de
// la rangée d'édition ; (2) le niveau qui précède un jonal matériel pose la
// planche de découverte, validé sans carte pour l'objet staged ; (3) « Niveau
// suivant » octroie la clé, affiche la caption, fait le vol puis enchaîne ;
// (4) ampoule-2 et interrupteur-1 restent exclus de la mise en scène ;
// (5) un clic pendant le vol le passe (non-régression).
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
const newPage = async (vw, vh, motion = 'reduce') => {
  const page = await browser.newPage({ viewport: { width: vw, height: vh }, reducedMotion: motion });
  page.on('pageerror', (e) => {
    page.__errors.push(e.message);
    console.log('PAGEERROR: ' + e.message);
  });
  page.on('dialog', (d) => d.accept());
  page.__errors = [];
  await page.goto(APP, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.keyboard.press('Escape'); // tuteur de découverte éventuel
  return page;
};
const levelIdx = (page) =>
  page.evaluate(() => Number(document.getElementById('level-title').textContent.split('/')[0]));
const collection = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{"collection":[]}').collection);
const prizeVisible = (page) =>
  page.evaluate(() => {
    const o = document.getElementById('prize-overlay');
    return !o.hidden && getComputedStyle(o).display !== 'none';
  });
const dismissPrizes = async (page) => {
  for (let i = 0; i < 30 && (await prizeVisible(page)); i++) {
    await page.click('#prize-next');
    await page.waitForTimeout(100);
  }
};
/** Réussir uniquement les niveaux d'avant l'indice `i` : le niveau courant
 *  reste à faire (sinon `runCheck` refuserait de valider), mais la modale
 *  offrira bien « Niveau suivant » à la validation. */
const unlockBefore = async (page, i) => {
  await page.evaluate((n) => {
    const p = JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}');
    p.solved = Array.from({ length: n - 1 }, (_, k) => `l${k + 1}`);
    localStorage.setItem('jeu-elec.v1', JSON.stringify(p));
  }, i);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
};
/** Premier indice (>=1) dont le niveau débloque un objet « trouvable ». */
const findStagedIdx = (page) =>
  page.evaluate(() => {
    for (let i = 1; i < 400; i++) {
      const k = window.__stagedAt(i);
      if (k.length) return { idx: i, keys: k };
    }
    return null;
  });
const noteVisible = (page) =>
  page.evaluate(() => {
    const n = document.getElementById('discovery-note');
    return !n.hidden && n.textContent.length > 0;
  });

// --- 1) L'outil Fil est dans la réserve -------------------------------------
{
  const page = await newPage(1280, 800);
  // La suite teste la réserve hors script d'ouverture (qui verrouille le plan
  // tant que la boîte se découvre) : sauvegarde « née avant le script », la
  // convention des autres suites E2E (cf. e2e-panel, e2e-prize).
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}');
    p.opening = 'off';
    p.coach = true;
    localStorage.setItem('jeu-elec.v1', JSON.stringify(p));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  const pal = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#tools-palette .tool-btn')];
    const wire = btns.find((b) => b.textContent.includes('Fil'));
    const badge = wire?.querySelector('.tool-badge--inf');
    return {
      n: btns.length,
      wire: Boolean(wire),
      wireHidden: wire ? wire.hidden : null,
      badgeText: badge ? badge.textContent : null,
      badgeHidden: badge ? badge.hidden : null,
      editHasWire: [...document.querySelectorAll('#tools-edit .tool-btn')].some((b) =>
        b.textContent.includes('Fil'),
      ),
    };
  });
  ok(pal.wire && !pal.wireHidden, `Fil présent dans la réserve (${pal.n} boutons)`);
  ok(pal.badgeText === '∞' && pal.badgeHidden === false, `pastille ∞ visible (${pal.badgeText})`);
  ok(!pal.editHasWire, 'plus de bouton Fil dans la rangée d\'édition');
  // Épuiser la réserve : le Fil ne bouge pas.
  await page.evaluate(() => window.__board.setComponentBudget({ battery: 0, lamp: 0, switch: 0 }));
  const after = await page.evaluate(() => {
    const btns = [...document.querySelectorAll('#tools-palette .tool-btn')];
    return {
      wireVisible: !btns.find((b) => b.textContent.includes('Fil')).hidden,
      othersVisible: btns.filter((b) => !b.textContent.includes('Fil') && !b.hidden).length,
    };
  });
  ok(after.wireVisible && after.othersVisible === 0, 'réserve épuisée : seul le Fil reste');
  // Sélection au clic : l'outil devient actif.
  await page.evaluate(() => window.__board.setComponentBudget({ battery: 1, lamp: 1, switch: 1 }));
  await page.evaluate(() =>
    [...document.querySelectorAll('#tools-palette .tool-btn')]
      .find((b) => b.textContent.includes('Fil'))
      .click(),
  );
  const pressed = await page.evaluate(() =>
    [...document.querySelectorAll('#tools-palette .tool-btn')]
      .find((b) => b.textContent.includes('Fil'))
      .getAttribute('aria-pressed'),
  );
  ok(pressed === 'true', 'clic : le Fil devient l\'outil actif');
  ok(page.__errors.length === 0, `aucune erreur page (${page.__errors.join(' | ')})`);
  await page.close();
}

// --- 2) Les exclusions restent des cartes (pas de planche) -------------------
{
  const page = await newPage(1280, 800);
  const st = await page.evaluate(() => ({
    at1: window.__stagedAt(1),
    has1: window.__hasProp(),
    disc: window.__discovery(),
  }));
  ok(st.at1.length === 0 && !st.has1 && st.disc === null, 'l1→l2 : aucune planche (ampoule-2 exempté)');
  await page.evaluate(() => window.__goto(0));
  await page.keyboard.press('Escape');
  const t0 = Date.now();
  await page.evaluate(() => window.__nextLevel());
  await page.waitForFunction((i) => document.getElementById('level-title').textContent.startsWith(i + '/'), 2, {
    timeout: 5000, polling: 60,
  });
  const dt = Date.now() - t0;
  ok(dt < 1500, `sans planche, l'enchaînement est immédiat (${dt} ms)`);
  ok(page.__errors.length === 0, `aucune erreur page (${page.__errors.join(' | ')})`);
  await page.close();
}

// --- 3) Planche posée, validation sans carte, vol au « Niveau suivant » ------
{
  const page = await newPage(1280, 800);
  const staged = await findStagedIdx(page);
  ok(Boolean(staged), `jonal trouvable trouvé (${staged ? 'niveau ' + (staged.idx + 1) : 'aucun'})`);
  if (!staged) {
    await browser.close();
    console.log(failed ? `\n${failed} échec(s)` : '\nTout est vert.');
    process.exit(failed ? 1 : 0);
  }
  const N = staged.idx; // le niveau d'indice N débloque l'objet ; on est en N-1
  // Réussir tout ce qui précède : la modale n'offre « Niveau suivant » que si
  // le niveau d'après est réellement débloqué.
  await unlockBefore(page, N);
  await page.evaluate((i) => window.__goto(i - 1), N);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1600);
  await dismissPrizes(page);
  const stg = await page.evaluate(() => window.__discovery());
  ok(Boolean(stg) && JSON.stringify(stg.keys) === JSON.stringify(staged.keys), `planche posée en N-1 : ${JSON.stringify(stg?.keys)}`);
  ok(await page.evaluate(() => window.__hasProp()), 'réplique présente dans la scène');
  const rBefore = await page.evaluate(() => window.__debugView().radius);
  ok(rBefore > 1.4, `caméra encore à la vue de jeu avant le clic (radius=${rBefore.toFixed(2)})`);
  // Validation du niveau N-1 : l'objet staged ne doit PAS faire de carte.
  const levelId = 'l' + N; // LEVELS[N-1].id === 'l' + N
  await page.evaluate((sol) => {
    window.__board.load(sol);
    window.__check();
  }, fx[levelId].solution);
  await page.waitForSelector('#result-modal.open', { timeout: 15000 });
  await page.waitForTimeout(1400); // la file de primes se vide d'elle-même après 800 ms
  const expected = stg.names.split(' et ');
  const cards = [];
  for (let i = 0; i < 8 && (await prizeVisible(page)); i++) {
    cards.push((await page.textContent('#prize-name')).trim());
    await page.click('#prize-next');
    await page.waitForTimeout(120);
  }
  const leaked = cards.filter((c) => expected.includes(c));
  ok(leaked.length === 0, `aucune carte pour l'objet staged (cartes : ${cards.join(' / ') || 'aucune'})`);
  const ownedBefore = await collection(page);
  ok(staged.keys.every((k) => !ownedBefore.includes(k)), 'clé pas encore octroyée à la validation');
  // « Niveau suivant » : octroi + caption + vol (motion réduite = pose immédiate).
  await page.click('#result-next');
  await page.waitForTimeout(200);
  ok(await noteVisible(page), 'caption « Tu as trouvé » pendant la pose');
  const owned = await collection(page);
  ok(staged.keys.every((k) => owned.includes(k)), `clé octroyée au départ du vol (${staged.keys})`);
  await page.waitForFunction((i) => document.getElementById('level-title').textContent.startsWith(i + '/'), N + 1, {
    timeout: 8000, polling: 60,
  });
  await page.waitForTimeout(400);
  ok(!(await noteVisible(page)), 'caption effacée à l\'arrivée');
  ok((await page.evaluate(() => window.__discovery())) === null, 'plus de découverte en attente');
  await page.keyboard.press('Escape'); // tutoriel éventuel du niveau-jalon
  await dismissPrizes(page);
  ok(page.__errors.length === 0, `aucune erreur page (${page.__errors.join(' | ')})`);
  await page.close();
}

// --- 4) Un clic passe le vol (motion complète) + capture ---------------------
{
  const page = await newPage(1280, 800, 'no-preference');
  const staged = await findStagedIdx(page);
  if (!staged) {
    console.log('ÉCHEC aucun niveau avec découverte');
    failed++;
  } else {
    const N = staged.idx;
    await unlockBefore(page, N);
    await page.evaluate((i) => window.__goto(i - 1), N);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(1600);
    await dismissPrizes(page);
    await page.evaluate(() => window.__nextLevel());
    // Vol de 2 600 ms terminé : pose tenue. Ne pas se fier au temps réel —
    // l'animation borne dt à 50 ms par frame, donc un rendu lent (headless)
    // étire le trajet. Attendre que la caméra TOUCHER la pose d'arrivée.
    await page.waitForFunction(
      () => (window.__debugView()?.radius ?? 99) < 0.85, // pose d'arrivée : 0,78
      null,
      { timeout: 12000, polling: 100 },
    );
    // Snapshot atomique : la pose est tenue ~1,9 s avant l'enchaînement
    // automatique — une capture d'écran sous la charge de la campagne peut
    // avaler cette fenêtre tout entière et mesurer la vue de jeu d'après.
    const snap = await page.evaluate(() => ({
      idx: Number(document.getElementById('level-title').textContent.split('/')[0]),
      radius: window.__debugView().radius,
    }));
    ok(snap.idx === N, `pose tenue avant le clic (niveau ${snap.idx})`);
    ok(snap.radius < 1.2, `caméra en pose découverte (radius=${snap.radius.toFixed(2)})`);
    await page.screenshot({ path: '/tmp/opencode/discovery-flight.png' });
    const t0 = Date.now();
    await page.mouse.click(400, 700); // un clic n'importe où passe la mise en scène
    await page.waitForFunction((i) => document.getElementById('level-title').textContent.startsWith(i + '/'), N + 1, {
      timeout: 5000, polling: 60,
    });
    const dt = Date.now() - t0;
    ok(dt < 1500, `clic : vol passé immédiatement (${dt} ms)`);
    ok(!(await noteVisible(page)), 'caption effacée par le clic');
    // La vue de jeu est rendue : le cadrage a été recalé après le saut.
    const view = await page.evaluate(() => window.__debugView());
    ok(view.radius > 1.4, `caméra revenue à la vue de jeu (radius=${view.radius.toFixed(2)})`);
    ok(page.__errors.length === 0, `aucune erreur page (${page.__errors.join(' | ')})`);
  }
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} échec(s)` : '\nTout est vert.');
process.exit(failed ? 1 : 0);
