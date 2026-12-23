// Contrôle E2E du didacticiel de la fenêtre de résultat (#16 du script
// d'ouverture, docs/prise-en-main.md § 4). Le joueur achève le niveau 1 juste
// après le script (sauvegarde posée à l'invitation dorée, réussite validée) :
// la fenêtre de résultat qui s'ouvre est guidée par six gestes — lever le
// couvercle sur la photo, basculer scène ↔ schéma, pointer les cartes
// « Nouveau ! », pointer les cartes restant à obtenir (ici : aucune, l'écran
// doit passer l'étape seul par son « nudge »), refermer la fenêtre au clic
// extérieur, partir par « Niveau suivant ». La variante « Passer » est jouée
// ensuite sur une partie neuve : la ligne d'objectif doit tenir jusqu'au
// départ. Présuppose le serveur de dev : npx vite --port 5199.
const { chromium } = await import(
  process.env.PLAYWRIGHT_CORE_URL ??
    'playwright-core'
).then((m) => (m.chromium ? m : m.default));

let failed = 0;
const ok = (cond, msg) => {
  console.log((cond ? 'OK   ' : 'ÉCHEC ') + msg);
  if (!cond) failed++;
};

const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_BIN ??
    `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});

// --- parties : même graine pour les deux variantes ---------------------------
// Sauvegarde posée à l'entrée de #13 (golden) : le joueur n'a plus qu'à
// reproduire la trace dorée, et sa réussite clôt le script (done) — c'est
// exactement cette fenêtre-là que le didacticiel #16 doit prendre en main.
async function partie() {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  p.on('pageerror', (e) => ok(false, 'PAGEERROR: ' + e.message));
  await p.goto('http://localhost:5199/', { waitUntil: 'load' });
  await p.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 30000 });
  await p.evaluate(() => {
    localStorage.clear();
    localStorage.setItem(
      'jeu-elec.v1',
      JSON.stringify({
        level: 0,
        solved: [],
        schemas: {},
        migratedIds: true,
        migrationStamp: 2,
        backdrop: 'atelier',
        rewards: {},
        tutorial: [],
        coach: true,
        opening: 'golden',
        collection: [],
        collectionSeen: 0,
        achievements: [],
        tally: {},
        ui: {},
      }),
    );
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.__opening?.() === 'golden', null, { timeout: 30000 });
  await p.evaluate(() => document.getElementById('coach-card-dismiss')?.click());
  // Le joueur reproduit le but : la validation clôt le script et ouvre la fenêtre.
  const sol = await p.evaluate(
    async () => (await fetch('/tests/fixtures/wire-targets.json').then((r) => r.json()))['l1'].solution,
  );
  await p.evaluate((b) => window.__setBoard(b), sol);
  await p
    .waitForFunction(() => document.getElementById('result-modal').classList.contains('open'), null,
      { timeout: 15000 });
  await p.waitForFunction(() => window.__opening() === 'done', null, { timeout: 8000 });
  // Les cartes (Rookie, pièces d'album…) recouvrent la modale : le joueur les
  // feuillette à l'Échap — jamais de temporisation — jusqu'à la dernière.
  await p
    .waitForFunction(() => !document.getElementById('prize-overlay').hidden, null, { timeout: 6000 })
    .catch(() => {});
  let closed = 0;
  for (let i = 0; i < 10; i++) {
    const up = await p.evaluate(() => !document.getElementById('prize-overlay').hidden);
    if (!up) break;
    await p.keyboard.press('Escape');
    closed++;
    await p.waitForTimeout(250);
  }
  return { p, closed };
}

// Le didacticiel survole la modale (z-50) et peut mordre sur le haut des
// éléments visés : cliquer un point de la cible qui n'est pas sous la bannière.
async function clickHorsBanniere(p, sel) {
  const pt = await p.evaluate(([s]) => {
    const r = document.querySelector(s).getBoundingClientRect();
    const c = document.getElementById('coach').getBoundingClientRect();
    const sous = (x, y) => x >= c.x && x <= c.right && y >= c.y && y <= c.bottom;
    let x = r.x + r.width / 2;
    let y = r.y + r.height / 2;
    if (sous(x, y)) {
      x = r.x + 8;
      y = r.bottom - 8;
    }
    return { x, y, blocked: sous(x, y) };
  }, [sel]);
  if (pt.blocked) await p.evaluate(([s]) => document.querySelector(s).click(), [sel]);
  else await p.mouse.click(pt.x, pt.y);
}

const coachText = (p) => p.evaluate(() => document.querySelector('#coach .coach-text')?.textContent ?? '');
const waitCoach = (p, frag, timeout = 8000) =>
  p.waitForFunction(([f]) => document.querySelector('#coach .coach-text')?.textContent?.includes(f) ?? false, [frag], {
    timeout,
  });
const objectiveText = (p) => p.evaluate(() => document.querySelector('#coach .coach-objective')?.textContent ?? '');

// --- variante 1 : les six gestes, dans l'ordre --------------------------------
{
  const { p, closed } = await partie();
  ok(closed > 0, `cartes de récompenses feuilletées avant d'agir (${closed})`);
  const bann = await p.evaluate(() => document.getElementById('coach').className);
  ok(bann.includes('coach--over-modal'), 'bannière #16 perchée au-dessus de la modale');
  ok(
    await p.evaluate(() => !document.getElementById('result-photo').hidden),
    'la photo de la boîte est là (geste 1 possible)',
  );
  ok(
    await p.evaluate(() => document.getElementById('result-photo').classList.contains('coach-target')),
    'geste 1 : la photo est surlignée comme cible',
  );
  ok((await coachText(p)).includes('couvercle'), `geste 1 : ${await coachText(p)}`);

  // Geste 1 : lever le couvercle.
  await clickHorsBanniere(p, '#result-photo');
  await waitCoach(p, 'compare');
  ok(!(await p.evaluate(() => document.getElementById('result-photo').classList.contains('coach-target'))),
    'geste fait : la photo n\'est plus la cible');
  ok(
    await p.evaluate(() => document.getElementById('result-view-toggle').classList.contains('coach-target')),
    'geste 2 : la bascule de vue est surlignée',
  );

  // Geste 2 : basculer scène ↔ schéma.
  await p.click('#result-view-toggle', { timeout: 8000 });
  await waitCoach(p, 'Nouveau');
  ok(true, 'geste 2 : la bascule emmène vers les cartes « Nouveau ! »');

  // Geste 3 : pointer une carte « Nouveau ! ».
  await p.hover('#result-rewards li.gain', { timeout: 8000 });
  await waitCoach(p, 'attendent encore');
  ok(true, 'geste 3 : pointer une carte « Nouveau ! » fait avancer');

  // Geste 4 : ici TOUTES les cartes sont nouvelles (première réussite propre)
  // — aucune carte « restant à obtenir » à pointer : c'est à l'écran de
  // passer l'étape seul (nudge), sans jamais retenir le joueur en otage.
  const rest = await p.evaluate(() => document.querySelectorAll('#result-rewards li:not(.earned):not(.gain)').length);
  const t0 = Date.now();
  await waitCoach(p, 'à côté de la fenêtre', 5000);
  const dt = Date.now() - t0;
  ok(rest === 0 && dt > 1000, `geste 4 sans carte à pointer : passé seul par l'écran (${dt} ms)`);

  // Geste 5 : cliquer à côté referme la fenêtre.
  await p.mouse.click(25, 420);
  await p.waitForFunction(() => !document.getElementById('result-modal').classList.contains('open'), null,
    { timeout: 5000 });
  await waitCoach(p, 'Niveau suivant');
  ok(true, 'geste 5 : le clic extérieur referme la fenêtre et rend la main');
  ok(
    await p.evaluate(() => {
      const b = document.getElementById('next-level-btn');
      return !b.hidden && b.classList.contains('coach-target');
    }),
    'geste 6 : le bouton « Niveau suivant » du HUD est montré du doigt',
  );

  // Geste 6 : partir pour le niveau 2 — la séquence s'éteint avec le niveau 1.
  await p.click('#next-level-btn', { timeout: 8000 });
  await p.waitForFunction(() => (document.getElementById('level-title')?.textContent ?? '').startsWith('2/'), null,
    { timeout: 10000 });
  ok(true, 'geste 6 : « Niveau suivant » emmène au niveau 2');
  await p.waitForFunction(() => document.getElementById('coach').hidden, null, { timeout: 5000 }).catch(() => {});
  ok(await p.evaluate(() => document.getElementById('coach').hidden), 'hors du niveau 1 : plus aucune consigne #16');
  await p.screenshot({ path: '/tmp/e2e-result-didac-l2.png' });
  await p.close();
}

// --- variante 2 : « Passer » laisse la ligne d'objectif ----------------------
{
  const { p } = await partie();
  await waitCoach(p, 'couvercle');
  await p.evaluate(() => {
    const b = [...document.querySelectorAll('#coach button')].find((x) => x.textContent.includes('Passer'));
    b?.click();
  });
  const goal = await objectiveText(p);
  ok(goal.includes('Niveau suivant'), `« Passer » rend la main mais tient l'objectif : ${goal.slice(0, 60)}`);
  ok(
    !(await p.evaluate(() => !!document.querySelector('#coach .coach-text'))),
    'passée, la séquence n\'a plus de consigne active',
  );
  // Refermer la fenêtre ne doit pas effacer la ligne d'objectif.
  await p.mouse.click(25, 420);
  await p.waitForFunction(() => !document.getElementById('result-modal').classList.contains('open'), null,
    { timeout: 5000 });
  ok((await objectiveText(p)).includes('Niveau suivant'), 'fermer la fenêtre ne fait pas disparaître l\'objectif');
  await p.click('#next-level-btn', { timeout: 8000 });
  await p.waitForFunction(() => (document.getElementById('level-title')?.textContent ?? '').startsWith('2/'), null,
    { timeout: 10000 });
  await p.waitForFunction(() => document.getElementById('coach').hidden, null, { timeout: 5000 }).catch(() => {});
  ok(
    await p.evaluate(() => document.getElementById('coach').hidden),
    'le geste attendu range la ligne : niveau 2 sans consigne fantôme',
  );
  await p.close();
}

await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);
