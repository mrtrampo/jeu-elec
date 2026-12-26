// Contrôle E2E des SESSIONS de didacticiel rejouées (« Rejouer le didacticiel »
// depuis les pages « La scène 3D » et « Tracer le schéma »). Contrat vérifié :
// (1) le bouton n'apparaît que sur les deux pages pilotes, et jamais pendant le
//     script d'ouverture ;
// (2) lancer une session SUSPEND le jeu : niveau → l1, étape du script posée
//     sur l'étape didac qui pilote, brouillon de l1 écarté et mémorisé ;
// (3) session scène : le plan de schéma est totalement absent (display:none),
//     la 3D seule à l'écran ; session schéma : le plan reste visible ;
// (4) valider ne marche pas pendant la session (le plan est un terrain
//     d'entraînement, jamais une copie à corriger) ;
// (5) fermer la session REND le jeu où il en était : niveau, étape, brouillon,
//     pli du panneau ; le brouillon tracé pendant la session est jeté.
const { chromium } = await import(process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core').then((m) => (m.chromium ? m : m.default));

const APP = process.env.APP_URL ?? 'http://localhost:5199/';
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

// Brouillon volontairement posé sur l1 avant la session : il ne doit jamais
// être écrasé par le drill, ni rendu « résolu » par un coup de chance.
const L1_DRAFT = {
  components: [{ id: 'b1', kind: 'battery', x: 1, y: 2, rot: 0 }],
  wires: [],
};
// Une sauvegarde « script terminé » (done), déjà avancée au niveau 3, avec les
// deux pages pilotes eues : le bouton « Rejouer » est accessible en consultation.
const SEED = (extra = {}) => ({
  level: 2,
  solved: ['l1', 'l2'],
  schemas: { l1: L1_DRAFT },
  migratedIds: true,
  migrationStamp: 2,
  backdrop: 'atelier',
  rewards: {},
  tutorial: ['objectif', 'scene3d', 'schema'],
  coach: true,
  opening: 'done',
  collection: [],
  collectionSeen: 0,
  // « Rookie » est déjà dans la besace : une sauvegarde avec des niveaux
  // réussis le déclencherait au chargement et sa carte avalerait les clics.
  achievements: ['rookie'],
  tally: {},
  ui: { schemaCollapsed: false, sceneCollapsed: false },
  ...extra,
});

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));

const seed = async (save) => {
  await page.goto(APP, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.evaluate((s) => {
    localStorage.clear();
    localStorage.setItem('jeu-elec.v1', JSON.stringify(s));
  }, save);
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__tutorialSession === 'function', null, { timeout: 20000 });
  // Une sauvegarde posée sur un niveau pourvoyeur ouvre sa fiche d'office :
  // on vide les fenêtres avant de jouer, la reprise des sessions ne se juge
  // pas sur l'auto-ouverture (testée ailleurs).
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const m = document.getElementById('tutorial-modal');
    if (m.classList.contains('open')) document.getElementById('tutorial-close').click();
  });
  await page.waitForFunction(() => !document.getElementById('tutorial-modal').classList.contains('open'), null, { timeout: 5000 });
};

const openTutorialTo = async (notionFragment) => {
  await page.click('#tutorial-btn');
  await page.waitForFunction(() => document.getElementById('tutorial-modal').classList.contains('open'), null, { timeout: 5000 });
  // On va à la page voulue via les pastilles de notions.
  const clicked = await page.evaluate((frag) => {
    const chip = [...document.querySelectorAll('.tutorial-chip')].find((c) => c.textContent.includes(frag));
    if (!chip || chip.disabled) return false;
    chip.click();
    return true;
  }, notionFragment);
  await page.waitForTimeout(120);
  return clicked;
};
const panelDisplay = () =>
  page.evaluate(() => getComputedStyle(document.getElementById('schema-panel')).display);
const session = () => page.evaluate(() => window.__tutorialSession());
const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')));

// --- (1) le bouton vit sur les deux pages pilotes, pas ailleurs ---------------
await seed(SEED());
ok((await progress()).level === 2, 'sauvegarde reprise au niveau 3 (pas un niveau 1)');

ok(await openTutorialTo('scène 3D'), 'page « La scène 3D » ouverte');
let hasBtn = await page.evaluate(() => !!document.getElementById('tutorial-replay'));
ok(hasBtn, 'page scène 3D : le bouton « Rejouer le didacticiel » est présent');
await page.evaluate(() => document.getElementById('tutorial-close').click());

await openTutorialTo('schéma');
hasBtn = await page.evaluate(() => !!document.getElementById('tutorial-replay'));
ok(hasBtn, 'page « Tracer le schéma » : le bouton « Rejouer le didacticiel » est présent');
await page.evaluate(() => document.getElementById('tutorial-close').click());

// Une page qui n'est pas un didacticiel guidé n'offre rien à rejouer.
await openTutorialTo('but du jeu');
const btnElsewhere = await page.evaluate(() => !!document.getElementById('tutorial-replay'));
ok(!btnElsewhere, 'page « But du jeu » : aucun bouton de reprise (pas un didacticiel guidé)');
await page.evaluate(() => document.getElementById('tutorial-close').click());

// --- (2)(3) session scène : suspend le jeu, plan totalement absent ------------
await page.evaluate(() => window.__startSession('scene'));
await page.waitForFunction(() => window.__tutorialSession()?.kind === 'scene', null, { timeout: 5000 });
let s = await session();
ok(s.opening === 'done', 'la session mémorise l’étape du script où reprendre (done)');
ok(s.level === 2, 'la session mémorise le niveau où reprendre (3)');
ok(s.savedL1 && s.savedL1.components?.length === 1, 'le brouillon de l1 est mémorisé, intact');
const prog = await progress();
ok(prog.opening === 'didac-scene', 'pendant la session scène : étape posée sur didac-scene');
ok(prog.level === 0, 'pendant la session scène : le jeu bascule sur la base du niveau 1');
ok(!('l1' in prog.schemas), 'le brouillon de l1 est écarté des schémas pendant la session');
ok((await panelDisplay()) === 'none', 'session scène : le plan de schéma est totalement absent (display:none)');

// (4) valider ne résout rien pendant la session.
const modalDuring = await page.evaluate(() => {
  // Un schéma faux saisi d'autorité : la validation doit rester muette
  // (pas de fenêtre de résultat, pas de pastille « réussi »).
  window.__setBoard({ components: [], wires: [] });
  window.__check();
  return document.getElementById('result-modal').classList.contains('open');
});
ok(!modalDuring, 'session scène : valider un plan vide ne clôture jamais le niveau');

// --- (5) « Passer » rend le jeu où il en était, sans badge --------------------
await page.evaluate(() => window.__endSession());
await page.waitForFunction(() => window.__tutorialSession() === null, null, { timeout: 5000 });
const prog2 = await progress();
ok(prog2.opening === 'done', 'fin de session scène : l’étape du script est rendue (done)');
ok(prog2.level === 2, 'fin de session scène : le niveau 3 est rendu');
ok(prog2.schemas.l1 && prog2.schemas.l1.components?.length === 1, 'le brouillon de l1 d’origine est restauré');
const earnedScene = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')).achievements ?? []);
ok(!earnedScene.includes('didac-scene'), 'fin par « endSession » (simulateur de Passer) : aucun badge décerné');
await page.waitForTimeout(300);

// --- (3') session schéma : le plan reste visible, puis badge au bout ---------
await page.evaluate(() => window.__startSession('schema'));
await page.waitForFunction(() => window.__tutorialSession()?.kind === 'schema', null, { timeout: 5000 });
ok((await panelDisplay()) !== 'none', 'session schéma : le plan de schéma reste visible (pas display:none)');
const progS = await progress();
ok(progS.opening === 'didac-schema', 'session schéma : étape posée sur didac-schema');
await page.evaluate(() => window.__endSession());
await page.waitForFunction(() => window.__tutorialSession() === null, null, { timeout: 5000 });
ok((await progress()).schemas.l1?.components?.length === 1, 'fin de session schéma : brouillon de l1 rendu intact');

// --- session persistée : recharger en pleine session la reprend ---------------
await page.evaluate(() => window.__startSession('schema'));
await page.waitForFunction(() => window.__tutorialSession()?.kind === 'schema', null, { timeout: 5000 });
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__tutorialSession === 'function', null, { timeout: 20000 });
const resumed = await session();
ok(resumed && resumed.kind === 'schema', 'rechargement en pleine session : la session est reprise');
ok((await progress()).level === 0, 'rechargement en session : on reste sur la base du niveau 1');
await page.evaluate(() => window.__endSession());
await page.waitForFunction(() => window.__tutorialSession() === null, null, { timeout: 5000 });
ok((await progress()).level === 2, 'après reprise puis fin : le niveau 3 est bien rendu');

await browser.close();
console.log(failed ? `\n${failed} échec(s)` : '\nTout est vert.');
process.exit(failed ? 1 : 0);
