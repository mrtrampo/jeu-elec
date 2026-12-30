// Contrôle E2E du script d'ouverture (docs/prise-en-main.md § 4, scénario du
// 30/12/2026) : (1) à la première ouverture, la machine démarre à `pose-pile`
// — la planche est le décor dès le départ, les pièces se posent une à une sur
// elle (beats 3D immédiats en mouvement réduit), chacune commentée par une
// carte superposée à la vue 3D : « Vous avez trouvé une pile », puis l'ampoule
// à côté d'elle, puis les fils qui relient les deux en un circuit, puis le
// couvercle qui masque le câblage ; (2) la fiche « But du jeu » (« Compris »)
// se pose SANS beat 3D — le plan se déplie derrière elle avec le but en ombre
// dorée ; (3) vient la lecture groupée des quatre pages (« La pile »,
// « L'ampoule », « Le circuit électrique », « But du jeu »), puis le CHOIX :
// « Commencer » (branche A) ou « Me montrer comment jouer » (branche B —
// didacticiel scène 3D puis didacticiel du schéma, passés ici par « Passer ») ;
// les deux branches convergent vers l'acquisition des pages « Scène 3D » et
// « Tracer le schéma », puis l'invitation dorée ; (4) une sauvegarde « done »
// ne rejoue rien, une sauvegarde née avant le script est « off », les étapes
// migrées reprennent à leur voisine neuve, les événements mal placés ne font
// rien. La fin vécue du script (réussite → done) se teste dans
// e2e-opening-success.mjs, les treize gestes du didacticiel du schéma dans
// e2e-didac-schema.mjs, les six gestes du didacticiel scène 3D dans
// e2e-didac.mjs. Présuppose le serveur de dev : npx vite --port 5199.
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
const freshPage = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  await page.goto(APP, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
  return page;
};
const step = (page) => page.evaluate(() => window.__opening());
const tutoOpen = (page) => page.evaluate(() => document.getElementById('tutorial-modal').classList.contains('open'));
const notion = (page) => page.evaluate(() => document.querySelector('#tutorial-modal h3')?.textContent ?? '');
const vitrineVisible = (page) => page.evaluate(() => !document.getElementById('vitrine').hidden);
const vitrineTitle = (page) => page.evaluate(() => document.getElementById('vitrine-title').textContent);
const hintHidden = (page) => page.evaluate(() => document.getElementById('hint-btn').hidden);
const panelTucked = (page) => page.evaluate(() => document.getElementById('schema-panel').classList.contains('tucked'));
const panelCollapsed = (page) => page.evaluate(() => document.getElementById('schema-panel').classList.contains('collapsed'));
// Éléments dorés du plan (but fantôme : symboles + fils pointillés dorés).
const goldCount = (page) => page.evaluate(() => document.querySelectorAll('#board .gold-trace, #board .gold-trace-wire').length);
// La carte de découverte est-elle levée (le beat 3D étant immédiat en
// mouvement réduit, elle arrive dans la micro-tâche qui suit le changement
// d'étape) ?
const waitCard = async (page, fragment) => {
  await page.waitForFunction(
    (f) =>
      !document.getElementById('vitrine').hidden &&
      document.getElementById('vitrine-title').textContent.includes(f),
    fragment,
    { timeout: 8000 },
  );
};
// Pixels du panneau encore peints sur l'écran : `tucked` doit donner **zéro**,
// y compris replié (un rail de 46 px glissé de 115 % de lui-même ne sortait
// que de 53 px et laissait une lamelle au bord). Fonction côté page, réutilisée
// par `waitForFunction`.
const pixelsOnScreen = () => {
  const p = document.getElementById('schema-panel');
  const cs = getComputedStyle(p);
  if (cs.visibility === 'hidden' || cs.display === 'none' || cs.opacity === '0') return 0;
  const r = p.getBoundingClientRect();
  const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
  const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  return Math.max(0, Math.round(w)) * Math.max(0, Math.round(h));
};
const panelPixels = (page) => page.evaluate(pixelsOnScreen);
// Le chevron est-il réellement à l'écran ET sous le pointeur ? (pas seulement
// « existant » : un panneau rangé hors écran garde des rectangles non nuls).
// Fonction côté page, réutilisée par `waitForFunction`.
const toggleReachablePage = () => {
  const t = document.getElementById('schema-toggle');
  const r = t.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return false;
  const hit = document.elementFromPoint(cx, cy);
  return !!hit && (hit === t || t.contains(hit));
};
// Le panneau revient en glissant (0,6 s) : on laisse la glissade se poser avant
// de jurer que la porte est sous la main. Renvoie ce qui bloquait (diagnostic).
const waitToggleReachable = async (page, timeout = 5000) => {
  try {
    await page.waitForFunction(toggleReachablePage, null, { timeout });
    return '';
  } catch {
    return page.evaluate(() => {
      const t = document.getElementById('schema-toggle');
      const r = t.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return `chevron ${Math.round(r.left)},${Math.round(r.width)}px sous ${
        hit ? `${hit.tagName}${hit.id ? '#' + hit.id : ''}` : 'rien'
      }`;
    });
  }
};
const panelOnScreen = (page) =>
  page.evaluate(() => {
    const r = document.getElementById('schema-panel').getBoundingClientRect();
    return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
  });
const coachHidden = (page) => page.evaluate(() => document.getElementById('coach').hidden);
const coachText = (page) => page.evaluate(() => document.querySelector('#coach .coach-text')?.textContent ?? '');
// Le boîtier (planche + pièces + couvercle) est-il peint en scène ? La planche
// est le décor de TOUT le script : visible dès la première étape.
const trayVisible = (page) =>
  page.evaluate(() => !!window.__scene?.children.find((o) => o.name === 'tray')?.visible);
// Fermer la fenêtre du tutoriel : la machine enchaîne sur l'étape suivante
// (mouvement réduit : tout est instantané).
const closeTuto = async (page) => {
  const before = await page.evaluate(() => window.__opening());
  await page.click('#tutorial-close');
  await page.waitForFunction(
    (prev) => !document.getElementById('tutorial-modal').classList.contains('open') || window.__opening() !== prev,
    before,
    { timeout: 8000 },
  );
};

// --- 1) Première ouverture : `pose-pile`, la planche est le décor ------------
{
  const page = await freshPage();
  ok((await step(page)) === 'pose-pile', 'première ouverture : étape pose-pile');
  ok(await trayVisible(page), 'la planche est visible dès le départ — elle est le décor des poses');
  ok(!(await tutoOpen(page)), 'aucune page de tutoriel ouverte avant la découverte');
  ok(await hintHidden(page), 'bouton « Indices » masqué pendant le script');
  ok(await panelTucked(page), 'étapes de pose : plan rangé');
  ok(await coachHidden(page), 'ancien didacticiel guidé neutralisé');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')));
  ok(stored.coach === true, 'progress.coach marqué fait (l’ancien coach ne démarrera pas)');
  ok(stored.opening === 'pose-pile', 'progress.opening persistée à chaque étape');

  // La pile se pose (beat immédiat en mouvement réduit), puis la carte la nomme.
  await waitCard(page, 'trouvé une pile');
  ok((await vitrineTitle(page)) === 'Vous avez trouvé une pile', 'carte : « Vous avez trouvé une pile »');
  ok(
    (await page.evaluate(() => document.getElementById('vitrine-note').textContent)) ===
      'Elle va servir dans un instant',
    'carte : promesse « Elle va servir dans un instant »',
  );
  ok(
    await page.evaluate(() => !document.getElementById('vitrine-hint').hidden),
    'carte de pose : indication d’orbite présente',
  );
  ok(!(await tutoOpen(page)), 'jamais deux pédagogies : pas de fenêtre tuto sur la carte');

  // --- 2) L'ampoule à côté de la pile, puis les fils, puis le couvercle ------
  await page.click('#vitrine-continue');
  await waitCard(page, 'trouvé une ampoule');
  ok((await vitrineTitle(page)) === 'Vous avez trouvé une ampoule', 'carte : « Vous avez trouvé une ampoule »');
  ok(
    (await page.evaluate(() => document.getElementById('vitrine-note').textContent)) ===
      'Elle va servir avec la pile',
    'carte : promesse « Elle va servir avec la pile »',
  );

  await page.click('#vitrine-continue');
  await page.waitForFunction(() => window.__openingWires(), null, { timeout: 8000 });
  await waitCard(page, 'former un circuit');
  const filsCard = await page.evaluate(() => ({
    kicker: document.getElementById('vitrine-kicker').textContent,
    title: document.getElementById('vitrine-title').textContent,
  }));
  ok(filsCard.kicker === 'Premier circuit', 'carte : kicker « Premier circuit »');
  ok(
    filsCard.title === 'Les deux sont reliées par des fils pour former un circuit',
    'carte : « Les deux sont reliées par des fils pour former un circuit »',
  );

  await page.click('#vitrine-continue');
  await page.waitForFunction(() => !window.__openingWires(), null, { timeout: 8000 });
  await waitCard(page, 'couvercle');
  ok(
    (await vitrineTitle(page)) === 'Dans chaque niveau, le câblage est masqué par un couvercle',
    'carte : « Dans chaque niveau, le câblage est masqué par un couvercle »',
  );
  ok(await page.evaluate(() => window.__cover()?.visible), 'le couvercle est posé — la boîte est fermée');

  // --- 3) Fiche « But du jeu » : sans beat 3D, le plan se déplie en doré -----
  await page.click('#vitrine-continue');
  ok((await step(page)) === 'objectif', 'carte couvercle fermée → étape objectif');
  await waitCard(page, 'Le but du jeu');
  const objCard = await page.evaluate(() => ({
    kicker: document.getElementById('vitrine-kicker').textContent,
    title: document.getElementById('vitrine-title').textContent,
    button: document.getElementById('vitrine-continue').textContent,
    hintHidden: document.getElementById('vitrine-hint').hidden,
  }));
  ok(objCard.kicker === 'Objectif', 'fiche : kicker « Objectif »');
  ok(
    objCard.title.includes('Le but du jeu est d’interagir avec les éléments du circuit'),
    'fiche : « Le but du jeu est d’interagir avec les éléments du circuit pour le comprendre et le dessiner »',
  );
  ok(objCard.button === 'Compris', 'fiche : bouton « Compris »');
  ok(objCard.hintHidden, 'fiche du but : pas d’indication d’orbite (l’attention est sur le plan)');
  await page.waitForFunction(
    () => {
      const p = document.getElementById('schema-panel');
      return !p.classList.contains('tucked') && !p.classList.contains('collapsed');
    },
    null,
    { timeout: 5000 },
  );
  await page.waitForTimeout(700); // la glissade de dépliage (0,6 s) se pose
  ok(await panelOnScreen(page), 'à partir de « objectif » : le plan est chez lui, déplié');
  ok((await goldCount(page)) > 0, 'fiche du but : le but en ombre dorée sur le plan');
  ok(await page.evaluate(() => window.__cover()?.visible), 'le couvercle reste posé pendant la fiche du but');

  // --- 4) Lecture groupée des quatre pages, puis le choix --------------------
  await page.click('#vitrine-continue'); // « Compris »
  await page.waitForSelector('#tutorial-modal.open', { timeout: 8000 });
  ok((await step(page)) === 'tuto-pages', '« Compris » → étape tuto-pages');
  ok((await notion(page)) === 'La pile', 'la fenêtre s’ouvre sur « La pile », première de la liste');
  await page.click('#tutorial-next');
  ok((await notion(page)) === 'L’ampoule', '« Suivant » → « L’ampoule »');
  await page.click('#tutorial-next');
  ok((await notion(page)) === 'Le circuit électrique', '« Suivant » → « Le circuit électrique »');
  await page.click('#tutorial-next');
  ok((await notion(page)) === 'Le but du jeu', '« Suivant » → « Le but du jeu »');
  const storedTuto = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')).tutorial);
  ok(
    ['pile', 'lampe', 'circuit', 'objectif'].every((id) => storedTuto.includes(id)),
    'les quatre pages sont tenues pour vues dès l’ouverture',
  );
  await closeTuto(page);
  ok((await step(page)) === 'choix', 'fenêtre du tutoriel fermée → étape choix');
  await page.waitForFunction(() => !document.getElementById('vitrine').hidden, null, { timeout: 8000 });
  const choice = await page.evaluate(() => ({
    kicker: document.getElementById('vitrine-kicker').textContent,
    title: document.getElementById('vitrine-title').textContent,
    cont: document.getElementById('vitrine-continue').hidden,
    com: document.getElementById('vitrine-commencer').hidden,
    mon: document.getElementById('vitrine-montrer').hidden,
  }));
  ok(
    choice.kicker === 'À toi de jouer' && choice.title === 'Et maintenant ?',
    'carte de choix : « À toi de jouer — Et maintenant ? »',
  );
  ok(choice.cont && !choice.com && !choice.mon, 'carte de choix : « Commencer » et « Me montrer comment jouer », pas de « Continuer »');
  await page.keyboard.press('Escape');
  ok(
    (await step(page)) === 'choix' && (await vitrineVisible(page)),
    'carte de choix : ni Échap ni clic dehors ne la ferment',
  );

  // --- 5) Branche A « Commencer » → acquisition → invitation dorée -----------
  await page.click('#vitrine-commencer');
  await page.waitForSelector('#tutorial-modal.open', { timeout: 8000 });
  ok((await step(page)) === 'acquisition', '« Commencer » → étape acquisition');
  ok((await notion(page)) === 'La scène 3D', 'l’acquisition s’ouvre sur « La scène 3D »');
  await page.click('#tutorial-next');
  ok((await notion(page)) === 'Tracer le schéma', '« Suivant » → « Tracer le schéma »');
  const storedTuto2 = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')).tutorial);
  ok(
    storedTuto2.includes('scene3d') && storedTuto2.includes('schema'),
    'pages « La scène 3D » et « Tracer le schéma » acquises',
  );
  await closeTuto(page);
  ok((await step(page)) === 'golden', 'acquisition fermée → étape golden');
  ok((await goldCount(page)) > 0, 'invitation dorée : le but tracé en doré sur le plan');
  const objective = await page.evaluate(
    () => document.querySelector('#coach .coach-objective')?.textContent ?? '',
  );
  ok(objective.includes('À toi de finir le niveau'), 'invitation dorée : ligne d’objectif sur la bannière');
  ok(await hintHidden(page), 'indices toujours masqués à golden');

  // --- 6) Sauvegarde « done » : rien ne se rejoue, le jeu revient -------------
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('jeu-elec.v1'));
    p.opening = 'done';
    localStorage.setItem('jeu-elec.v1', JSON.stringify(p));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
  ok((await step(page)) === 'done', 'une sauvegarde « done » ne rejoue pas le script');
  ok(!(await hintHidden(page)), 'bouton « Indices » revenu');
  ok(!(await panelTucked(page)), 'le plan de tracé revient déplié');
  await page.waitForFunction(
    () => {
      const r = document.getElementById('schema-panel').getBoundingClientRect();
      return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
    },
    null,
    { timeout: 5000 },
  );
  ok(await panelOnScreen(page), 'panneau revenu à l’écran après le script');
  ok(!(await vitrineVisible(page)), 'aucune carte sur une sauvegarde « done »');
  ok(!(await tutoOpen(page)), 'aucune fenêtre de tutoriel sur une sauvegarde « done »');
  await page.close();
}

// --- 7) Branche B « Me montrer comment jouer » : les didacticiels, puis « Passer
//        » enchaîne jusqu'à l'acquisition (convergence des deux branches) ------
{
  const page = await freshPage();
  await page.evaluate(() => {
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
        opening: 'choix',
        collection: [],
        collectionSeen: 0,
        achievements: [],
        tally: {},
        ui: {},
      }),
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__opening?.() === 'choix', null, { timeout: 20000 });
  await page.waitForFunction(() => !document.getElementById('vitrine').hidden, null, { timeout: 8000 });
  ok((await vitrineTitle(page)) === 'Et maintenant ?', 'sauvegarde reprise à « choix » : carte de choix');
  await page.click('#vitrine-montrer');
  await page.waitForFunction(() => window.__opening() === 'didac-scene', null, { timeout: 8000 });
  ok(!(await tutoOpen(page)), '« Me montrer » n’ouvre aucune fenêtre : le didacticiel se vit');
  ok(!(await coachHidden(page)), 'didacticiel : la bannière est affichée');
  ok((await coachText(page)).includes('Pivote'), 'didacticiel scène 3D : la première commande demande de pivoter la vue');
  ok(
    !(await page.evaluate(() => document.getElementById('coach').classList.contains('coach--panel-zone'))),
    'didacticiel scène 3D : bannière centrale — pas épinglée en zone panneau (le panneau n’est pas rangé)',
  );
  ok(
    !(await panelTucked(page)) && (await panelCollapsed(page)),
    'didacticiel scène 3D : panneau replié contre le bord, chevron à l’écran',
  );
  ok(await hintHidden(page), 'indices toujours masqués pendant le didacticiel');
  // « Passer » enchaîne DIRECTEMENT sur le didacticiel du schéma — plus de
  // fiche intermédiaire, plus de tempo (le scénario du 30/12/2026 les a supprimés).
  await page.click('#coach button');
  await page.waitForFunction(() => window.__opening() === 'didac-schema', null, { timeout: 8000 });
  ok(!(await tutoOpen(page)), '« Passer » à la scène 3D : directement le didacticiel du schéma (aucune fenêtre)');
  ok((await coachText(page)).includes('Mon schéma'), 'didacticiel schéma : la première commande demande de déplier le panneau');
  ok(
    !(await panelTucked(page)) && (await panelCollapsed(page)),
    'didacticiel schéma : le plan se présente replié contre le bord, visible',
  );
  const blocB = await waitToggleReachable(page);
  ok(
    blocB === '',
    `didacticiel schéma : chevron à l’écran et sous le pointeur${blocB ? ' — ' + blocB : ''}`,
  );
  await page.click('#coach button');
  await page.waitForSelector('#tutorial-modal.open', { timeout: 8000 });
  ok((await step(page)) === 'acquisition', '« Passer » au schéma → acquisition (les deux branches convergent)');
  ok((await notion(page)) === 'La scène 3D', 'acquisition : page « La scène 3D »');
  await closeTuto(page);
  ok((await step(page)) === 'golden', 'acquisition fermée → golden');
  ok((await goldCount(page)) > 0, 'invitation dorée : le but en doré sur le plan');
  await page.close();
}

// --- 8) Événements mal placés : la machine ne recule ni n'avance en sautant ---
{
  const page = await freshPage();
  ok((await step(page)) === 'pose-pile', 'reset pour le test des événements');
  ok(
    (await page.evaluate(() => window.__openingFeed('tutorial-closed'))) === 'pose-pile',
    'tutorial-closed hors étape : rien ne se passe',
  );
  ok(
    (await page.evaluate(() => window.__openingFeed('commencer'))) === 'pose-pile',
    'commencer hors étape : rien ne se passe',
  );
  ok(
    (await page.evaluate(() => window.__openingFeed('card-closed'))) === 'pose-ampoule',
    'card-closed attendu : on avance',
  );
  ok(
    (await page.evaluate(() => window.__openingFeed('me-montrer'))) === 'pose-ampoule',
    'me-montrer hors étape : rien ne se passe',
  );
  ok(
    (await page.evaluate(() => window.__openingFeed('didac-done'))) === 'pose-ampoule',
    'didac-done hors étape : rien ne se passe',
  );
  await page.close();
}

// --- 9) Sauvegarde sur une étape disparue : migration vers la voisine neuve ---
{
  const page = await freshPage();
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('jeu-elec.v1'));
    p.opening = 'vitrine-pile'; // étape de l'ancien scénario (vitrines sur socle)
    localStorage.setItem('jeu-elec.v1', JSON.stringify(p));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
  ok((await step(page)) === 'pose-pile', 'sauvegarde « vitrine-pile » : reprend à « pose-pile »');
  await page.close();
}

// --- 10) Sauvegarde « tuto-scene3d » (migrée en « didac-schema ») : régime drill
{
  const page = await freshPage();
  await page.evaluate(() => {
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
        tutorial: ['scene3d'],
        coach: true,
        opening: 'tuto-scene3d',
        collection: [],
        collectionSeen: 0,
        achievements: [],
        tally: {},
        ui: { schemaCollapsed: true },
      }),
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__opening?.() === 'didac-schema', null, { timeout: 20000 });
  ok(!(await tutoOpen(page)), 'drill repris : aucune fenêtre, le plan est le décor');
  let range = true;
  try {
    await page.waitForFunction(pixelsOnScreen, null, { timeout: 5000 }); // la glissade se termine
  } catch {
    range = false;
  }
  ok(range, 'didacticiel schéma (reprise) : le panneau replié est peint');
  ok((await panelPixels(page)) > 1500, 'didacticiel schéma (reprise) : le panneau réduit tient à l’écran');
  const bloc = await waitToggleReachable(page);
  ok(
    bloc === '',
    `didacticiel schéma (reprise) : chevron à l’écran et sous le pointeur${bloc ? ' — ' + bloc : ''}`,
  );
  ok((await coachText(page)).includes('Mon schéma'), 'didacticiel schéma : la première commande demande de déplier le panneau');
  await page.close();
}

// --- 11) Sauvegarde née avant le script : « off », indices intacts ------------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));
  await page.goto(APP, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
  await page.evaluate(() => {
    localStorage.clear();
    // Ancienne sauvegarde (aucun champ opening) avec un peu de progression.
    localStorage.setItem(
      'jeu-elec.v1',
      JSON.stringify({ level: 0, solved: ['l1'], schemas: {}, migratedIds: true, migrationStamp: 2, backdrop: 'atelier', rewards: {}, tutorial: [], coach: true, collection: [], collectionSeen: 0, achievements: [], tally: {}, ui: {} }),
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
  ok((await step(page)) === 'off', 'sauvegarde ancienne : opening = off');
  ok(!(await hintHidden(page)), 'ancien joueur : bouton « Indices » visible');
  ok(!(await vitrineVisible(page)), 'ancien joueur : aucune carte de découverte');
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);