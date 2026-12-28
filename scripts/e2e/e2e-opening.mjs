// Contrôle E2E du script d'ouverture (docs/prise-en-main.md § 4, tronçons
// B–D) : (1) à la première ouverture, la machine démarre à #01 (vitrine de la
// pile, plateau rangé, panneau replié, indices remisés, ancien coach
// neutralisé) ; (2) chaque étape ne démarre qu'à la fermeture de la précédente
// — les deux vitrines #01/#03 se suivent sans page lue interposée (arbitre du
// 25/12/2026), le montage #05 assemble les deux trouvailles en un circuit câblé
// (immédiat en mouvement réduit) tenu 1 s, puis la carte « Premier circuit »
// (style vitrine, « Continuer ») ouvre la fanfare #06 qui donne la fenêtre sur
// les trois pages parcourables (« La pile », « L'ampoule », « Le circuit
// électrique ») ; à sa fermeture, le cache #07 dérobe les fils : la fiche
// « But du jeu » n'arrive qu'après le cache posé + 1 s de tempo ; la fiche
// #09 s'ouvre 1 s après le geste d'ambiance qui clôt #08 ; (3) #09
// fermé, le relais est passé au #10 (bandeau replié + bouton de repli
// surlignés) et une sauvegarde
// « done » ne rejoue rien, indices et plan revenant au joueur ; (4) une
// sauvegarde née avant le script est « off » (indices intacts). La fin vécue
// du script (réussite → done) se teste dans e2e-opening-success.mjs, le
// didacticiel schéma #10-#13 dans e2e-didac-schema.mjs.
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
// Le boîtier de la boîte (planche + pièces + couvercle) est-il peint en scène ?
// Avant le montage il doit être rangé ; dès que le circuit est né il ne doit
// plus jamais se dérober, didacticiel du schéma (#10-#13) compris.
const trayVisible = (page) =>
  page.evaluate(() => !!window.__scene?.children.find((o) => o.name === 'tray')?.visible);
// Fermer la fenêtre : soit elle reste fermée (étape vitrine), soit la machine
// enchaîne (mouvement réduit : le montage #05 se pose dans la même tâche JS
// que la fermeture des vitrines, puis 1 s de tempo, la carte « Premier
// circuit » et sa fanfare #06).
const closeTuto = async (page) => {
  const before = await page.evaluate(() => window.__opening());
  await page.click('#tutorial-close');
  await page.waitForFunction(
    (prev) => !document.getElementById('tutorial-modal').classList.contains('open') || window.__opening() !== prev,
    before,
    { timeout: 8000 },
  );
};

// --- 1) Première ouverture : #00 + vitrine de la pile au bout de ½ s ---------
{
  const page = await freshPage();
  ok((await step(page)) === 'vitrine-pile', 'première ouverture : étape #01 (vitrine-pile)');
  ok(!(await tutoOpen(page)), '#01 : aucune page de tutoriel ouverte avant la découverte');
  ok(!(await vitrineVisible(page)), '#01 : la vitrine ne colle pas au chargement (délai en cours)');
  ok(await hintHidden(page), '#13 (pendant le script) : bouton « Indices » masqué');
  ok(await panelTucked(page), '#00 : panneau de tracé effacé');
  ok(await coachHidden(page), 'ancien didacticiel guidé neutralisé');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')));
  ok(stored.coach === true, 'progress.coach marqué fait (l’ancien coach ne démarrera pas)');
  ok(stored.opening === 'vitrine-pile', 'progress.opening persistée à chaque étape');
  await page.waitForTimeout(700);
  ok(await vitrineVisible(page), '#01 : la vitrine « pile » s’est levée au bout d’une demi-seconde');
  ok(!(await trayVisible(page)), '#01 : plateau rangé — la table ne porte que la vitrine');
  ok((await vitrineTitle(page)).includes('pile'), '#01 : titre « Vous avez trouvé une pile »');
  ok(
    (await page.evaluate(() => document.getElementById('vitrine-note').textContent)) ===
      'Elle va servir dans un instant',
    '#01 : promesse « Elle va servir dans un instant »',
  );
  ok(!(await tutoOpen(page)), 'jamais deux pédagogies : pas de fenêtre tuto sur la vitrine');

// --- 2) #03 : vitrine « ampoule », la 2ᵉ trouvaille suit la 1ʳᵉ sans lire ----
  const openingWires = (p) => p.evaluate(() => window.__openingWires());
  await page.click('#vitrine-continue');
  await page.waitForFunction(() => window.__opening() === 'vitrine-ampoule', null, { timeout: 8000 });
  await page.waitForTimeout(700);
  ok(await vitrineVisible(page) && (await vitrineTitle(page)).includes('ampoule'), '#03 : vitrine « ampoule »');
  ok(
    (await page.evaluate(() => document.getElementById('vitrine-note').textContent)) ===
      'Elle va servir avec la pile',
    '#03 : promesse « Elle va servir avec la pile »',
  );
  ok(!(await tutoOpen(page)), '#03 : aucune page lue entre les deux trouvailles');
  ok(!(await trayVisible(page)), '#03 : plateau toujours rangé — la table ne porte que la vitrine');

  // --- 3) #05 assemblage → #06 fanfare (trois pages) → #07 -------------------
  await page.click('#vitrine-continue');
  // Tempo #05 (1 s d'arbitre du 24/12/2026) : en mouvement réduit le montage
  // est déjà posé, mais la fanfare #06 doit attendre — le circuit fraîchement
  // câblé se regarde avant de se lire.
  const montageHold = await page.evaluate(() => ({
    step: window.__opening(),
    modal: document.getElementById('tutorial-modal').classList.contains('open'),
    wires: window.__openingWires(),
  }));
  ok(montageHold.step === 'montage' && !montageHold.modal, '#05 : tempo — la fanfare n’écrase pas le montage');
  ok(montageHold.wires, '#05 : tempo sur le circuit câblé, fils en place');
  // Après le plan fixe : carte « style vitrine » qui lit le circuit né ; c'est
  // « Continuer » qui ouvre la fanfare #06 (la machine ne bouge pas sans lui).
  await page.waitForFunction(
    () =>
      !document.getElementById('vitrine').hidden &&
      document.getElementById('vitrine-title').textContent.includes('circuit électrique'),
    null,
    { timeout: 8000 },
  );
  const circuitCard = await page.evaluate(() => ({
    kicker: document.getElementById('vitrine-kicker').textContent,
    title: document.getElementById('vitrine-title').textContent,
    note: document.getElementById('vitrine-note').hidden,
  }));
  ok(
    circuitCard.kicker === 'Premier circuit' &&
      circuitCard.title.includes('forment un circuit électrique') &&
      circuitCard.note,
    '#05 : carte « Premier circuit » au style vitrine après le plan fixe',
  );
  await page.click('#vitrine-continue');
  await page.waitForFunction(() => window.__opening() === 'tuto-pages', null, { timeout: 8000 });
  ok((await notion(page)) === 'La pile', '#06 : la fenêtre s’ouvre sur « La pile », première de la liste');
  ok(await openingWires(page), '#05-#06 : le montage a posé les fils, visibles sous la page');
  ok(await trayVisible(page), '#06 : le boîtier monté est bien en scène');
  // La fanfare annonce trois notions : la fenêtre les parcourt toutes les
  // trois (« Suivant » emporte le joueur de page en page, plus de cadenas).
  await page.click('#tutorial-next');
  ok((await notion(page)) === 'L’ampoule', '#06 : « Suivant » → « L’ampoule »');
  await page.click('#tutorial-next');
  ok((await notion(page)) === 'Le circuit électrique', '#06 : « Suivant » → « Le circuit électrique »');
  // Les trois notions sont gagnées dès l'ouverture de la fenêtre (fermer ne
  // punit personne : la consultation les retrouvera toutes).
  const storedTuto = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')).tutorial);
  ok(['pile', 'lampe', 'circuit'].every((id) => storedTuto.includes(id)),
    '#06 : les trois pages sont tenues pour vues dès l’ouverture');
  await closeTuto(page);
  // #07 : la machine prend l'étape et pose le cache (muet en mouvement
  // réduit) — mais la fiche « But du jeu » attend son tour : rien ne doit
  // masquer la boîte qui se referme sur le circuit.
  const cacheHold = await page.evaluate(() => ({
    step: window.__opening(),
    modal: document.getElementById('tutorial-modal').classList.contains('open'),
    wires: window.__openingWires(),
  }));
  ok(cacheHold.step === 'tuto-objectif' && !cacheHold.modal, '#07 : tempo — la fiche attend que le cache se pose');
  ok(!cacheHold.wires, '#07 : le cache a emporté les fils de preview');
  await page.waitForFunction(
    () => window.__opening() === 'tuto-objectif' && document.getElementById('tutorial-modal').classList.contains('open'),
    null,
    { timeout: 8000 },
  );
  ok((await notion(page)) === 'Le but du jeu', '#07 : page « Le but du jeu » ouverte sur le circuit recouvert');

  // --- 4) #08 didacticiel guidé scène 3D, joué par de vrais gestes -----------
  await closeTuto(page);
  ok((await step(page)) === 'didac-scene', 'fermeture #07 → étape #08 (didac-scene)');
  ok((await coachText(page)).includes('Pivote'), '#08 : la bannière demande de pivoter la vue');
  ok(await hintHidden(page), '#13 : indices toujours masqués pendant #08');
  // Les six commandes, vécues : orbite, zoom, dévisser, revisser, Vue initiale, ambiance.
  await page.mouse.move(320, 420);
  await page.mouse.down();
  await page.mouse.move(380, 450, { steps: 6 });
  await page.mouse.up();
  ok((await coachText(page)).includes('Zoom'), '#08 geste 1 : pivoté → consigne zoom');
  await page.mouse.wheel(0, -180);
  ok((await coachText(page)).includes('ampoule'), '#08 geste 2 : zoomé → consigne ampoule');
  await page.evaluate(() => window.__flipLamp('LA'));
  await page.evaluate(() => window.__flipLamp('LA'));
  await page.waitForFunction(() => document.querySelector('#coach .coach-text')?.textContent.includes('Vue initiale'), null, { timeout: 4000 });
  ok((await coachText(page)).includes('Vue initiale'), '#08 gestes 3-4 : dévissée-revissée → bouton Vue initiale');
  await page.click('#reset-view-btn');
  ok((await coachText(page)).includes('ambiance'), '#08 geste 5 : recentré → consigne ambiance');
  await page.selectOption('#backdrop-select', 'espace');
  // Sixième geste fait : la machine rend la main au script (#09). Mais la
  // fiche attend son tour — 1 s de nouvel atelier à l'écran avant la fenêtre
  // (arbitre auteur du 24/12/2026).
  ok((await step(page)) === 'tuto-scene3d', '#08 achevé par le geste → étape #09 (tuto-scene3d)');
  ok(!(await tutoOpen(page)), '#09 : tempo — la fiche attend que la nouvelle ambiance se regarde');

  // --- 5) #09 fiche « Scène 3D » : la fermeture passe le relais au #10 -------
  await page.waitForSelector('#tutorial-modal.open', { timeout: 8000 });
  ok((await notion(page)) === 'La scène 3D', '#09 : page « La scène 3D » ouverte');
  ok(await coachHidden(page), '#09 : bannière du didacticiel remisée');
  ok((await panelPixels(page)) === 0, 'avant #10 : pas un pixel du panneau « Mon schéma »');
  await closeTuto(page);
  ok((await step(page)) === 'didac-schema', 'fermeture #09 → étape #10 (didac-schema)');
  ok(await trayVisible(page), '#10 : le circuit monté reste en scène sous le didacticiel du schéma');
  ok(await hintHidden(page), '#13 toujours levé : le script continue après #09');
  ok(!(await vitrineVisible(page)), 'vitrine rangée');
  ok(await page.evaluate(() => !document.getElementById('schema-panel').classList.contains('tucked') && document.getElementById('schema-panel').classList.contains('collapsed')), '#10 : le plan se présente replié contre le bord, visible');
  ok((await panelPixels(page)) > 1500, '#10 : le panneau réduit est peint à l’écran');
  const bloc10 = await waitToggleReachable(page);
  ok(bloc10 === '', `#10 : le chevron est à l’écran et sous le pointeur (la porte)${bloc10 ? ' — ' + bloc10 : ''}`);
  ok((await coachText(page)).includes('Mon schéma'), '#10 : la consigne demande de déplier le panneau');
  // La fin du script est la réussite du niveau (e2e-opening-success.mjs) ;
  // ici une sauvegarde « done » vérifie qu'aucun redémarrage ne rejoue rien
  // et que le jeu rend indices et liberté.
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('jeu-elec.v1'));
    p.opening = 'done';
    localStorage.setItem('jeu-elec.v1', JSON.stringify(p));
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
  ok((await step(page)) === 'done', 'une sauvegarde « done » ne rejoue pas le script');
  ok(!(await hintHidden(page)), '#13 levé : bouton « Indices » revenu');
  ok(!(await panelTucked(page)), '#00 levé : le panneau de tracé revient');
  // La vitrine a rendu le plateau : le plan revient à l'écran et redevient utilisable.
  await page.waitForFunction(
    () => {
      const r = document.getElementById('schema-panel').getBoundingClientRect();
      return r.right > 0 && r.left < window.innerWidth && r.bottom > 0 && r.top < window.innerHeight;
    },
    null,
    { timeout: 5000 },
  );
  ok(await panelOnScreen(page), 'panneau revenu à l’écran après le script');
  await page.close();
}

// --- 5 bis) Le repli vient de la sauvegarde : rien avant #10, la porte à #10 --
{
  // Un joueur qui a déjà vécu #10 y a laissé `ui.schemaCollapsed = true`. Replié,
  // le panneau ne fait plus que ~46 px : rangé hors écran, il ne doit PAS laisser
  // une lamelle de quelques pixels au bord — et arrivé à #10, son chevron doit
  // être peint ET sous le pointeur (la consigne ne pointe jamais le vide).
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
  await page.waitForFunction(() => window.__opening?.() === 'tuto-scene3d', null, { timeout: 20000 });
  await page.waitForSelector('#tutorial-modal.open', { timeout: 8000 });
  let range = true;
  try {
    await page.waitForFunction(pixelsOnScreen, null, { timeout: 5000 }); // la glissade se termine
  } catch {
    range = false;
  }
  ok(range, 'repli en sauvegarde : avant #10, pas un pixel du panneau ne dépasse');
  await closeTuto(page);
  await page.waitForFunction(() => window.__opening?.() === 'didac-schema', null, { timeout: 8000 });
  ok((await panelPixels(page)) > 1500, '#10 (repli en sauvegarde) : le panneau réduit est peint');
  const blocBis = await waitToggleReachable(page);
  ok(
    blocBis === '',
    `#10 (repli en sauvegarde) : chevron à l’écran et sous le pointeur${blocBis ? ' — ' + blocBis : ''}`,
  );
  await page.close();
}

// --- 6) Événements mal placés : la machine ne recule ni n'avance en sautant --
{
  const page = await freshPage();
  ok((await step(page)) === 'vitrine-pile', 'reset pour le test des événements');
  ok(
    (await page.evaluate(() => window.__openingFeed('tutorial-closed'))) === 'vitrine-pile',
    'tutorial-closed hors étape : rien ne se passe',
  );
  ok((await page.evaluate(() => window.__openingFeed('vitrine-closed'))) === 'vitrine-ampoule', 'événement attendu : on avance');
  ok(
    (await page.evaluate(() => window.__openingFeed('montage-done'))) === 'vitrine-ampoule',
    'montage-done hors étape : rien ne se passe',
  );
  await page.close();
}

// --- 7) Sauvegarde née avant le script : « off », indices intacts -------------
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
  ok(!(await vitrineVisible(page)), 'ancien joueur : aucune vitrine');
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);
