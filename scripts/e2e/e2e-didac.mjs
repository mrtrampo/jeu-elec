// Contrôle E2E du didacticiel guidé scène 3D (#08) et de la fiche « Scène 3D »
// (#09), tronçon C du script d'ouverture (docs/prise-en-main.md § 4) :
// (1) #08 présente la bannière dans la zone réservée du panneau (desktop), le
//     seul chemin de sortie est le geste complet OU un passe ;
// (2) les gestes hors étape n'avancent rien ; chaque commande vécue fait
//     avancer la consigne ;
// (3) « Passer » pose une ligne d'objectif tenue et enchaîne sur #09 (fiche
//     « Scène 3D ») ; venue de #10, la séquence schéma reprend la bannière et
//     la ligne ne suit pas cette nouvelle séquence ;
// (4) #08 ne s'éteint que sur didac-done, jamais sur une fermeture parasite.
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

// Sauvegarde neufve posée directement à l'étape #08 (didac-scene) : l1 pas
// réussi, script actif, ancien coach neutralisé, niveau courant = l1.
const seedAtDidac = async (page) => {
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
        migrationStamp: 2,
        backdrop: 'atelier',
        rewards: {},
        tutorial: [],
        coach: true,
        opening: 'didac-scene',
        collection: [],
        collectionSeen: 0,
        achievements: [],
        tally: {},
        // Panneau « ambiance et caméra » déplié exprès : cette suite teste la
        // machine à étapes, y compris un geste hors étape sur le sélecteur
        // d'ambiance — qui serait planqué derrière le pastillon (défaut :
        // replié, toutes tailles).
        ui: { sceneCollapsed: false },
      }),
    );
  });
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
  // Filet : on écarte la carte d'accompagnement si elle s'était levée.
  await page.evaluate(() => document.getElementById('coach-card-dismiss')?.click());
};

const step = (page) => page.evaluate(() => window.__opening());
const coachHidden = (page) => page.evaluate(() => document.getElementById('coach').hidden);
const coachText = (page) => page.evaluate(() => document.querySelector('#coach .coach-text')?.textContent ?? '');
const objectiveText = (page) => page.evaluate(() => document.querySelector('#coach .coach-objective')?.textContent ?? '');
const inPanelZone = (page) => page.evaluate(() => document.getElementById('coach').classList.contains('coach--panel-zone'));
const coachOnRight = (page) =>
  page.evaluate(() => {
    const r = document.getElementById('coach').getBoundingClientRect();
    return r.left > window.innerWidth / 2 && r.top > 0 && r.width > 100;
  });
// L'amarrage de la bannière se pose une fois la vue recalée (quelques frames
// après le chargement) : attendre qu'elle soit à l'écran avant de mesurer sa
// position, sinon le contrôle de géométrie court contre les premières frames.
const coachSettled = (page) =>
  page
    .waitForFunction(() => document.getElementById('coach').getBoundingClientRect().left >= 0, null, { timeout: 4000 })
    .catch(() => null);
const tutoOpen = (page) => page.evaluate(() => document.getElementById('tutorial-modal').classList.contains('open'));
const notion = (page) => page.evaluate(() => document.querySelector('#tutorial-modal h3')?.textContent ?? '');
const panelTucked = (page) => page.evaluate(() => document.getElementById('schema-panel').classList.contains('tucked'));
const targetHighlighted = (page, sel) => page.evaluate((s) => !!document.querySelector(`${s}.coach-target`), sel);
const orbit = async (page) => {
  await page.mouse.move(320, 420);
  await page.mouse.down();
  await page.mouse.move(392, 452, { steps: 8 });
  await page.mouse.up();
};

// --- 1) #08 posé : bannière en zone panneau, cible surlignée ------------------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await seedAtDidac(page);
  ok((await step(page)) === 'didac-scene', 'étape #08 posée (didac-scene)');
  ok(!(await coachHidden(page)), '#08 : la bannière du didacticiel est visible');
  ok((await coachText(page)).includes('Pivote'), '#08 : la consigne demande de pivoter la vue');
  ok(await inPanelZone(page), '#08 : la bannière occupe la zone réservée du panneau');
  await coachSettled(page);
  ok(await coachOnRight(page), '#08 : la bannière est calée à droite (zone du schéma)');
  ok(await targetHighlighted(page, '#scene'), '#08 : la scène 3D est mise en surbrillance');
  ok(await panelTucked(page), '#08 : le panneau reste effacé (la zone est réservée, pas déployée)');

  // --- hors étape : changer l'ambiance ne fait PAS avancer la consigne orbite --
  await page.selectOption('#backdrop-select', 'espace');
  ok((await coachText(page)).includes('Pivote'), '#08 : un geste hors étape laisse la consigne en place');

  // --- les six commandes, vécues ------------------------------------------------
  await orbit(page);
  ok((await coachText(page)).includes('Zoom'), 'geste 1 (orbite) → consigne zoom');
  await page.mouse.wheel(0, -180);
  ok((await coachText(page)).includes('ampoule'), 'geste 2 (molette) → consigne ampoule');
  await page.evaluate(() => window.__flipLamp('LA'));
  ok((await coachText(page)).includes('revisserie'), 'geste 3 (dévisser) → consigne revisser');
  await page.evaluate(() => window.__flipLamp('LA'));
  ok((await coachText(page)).includes('Vue initiale'), 'geste 4 (revisser) → bouton « Vue initiale »');
  ok(await targetHighlighted(page, '#reset-view-btn'), 'étape 5 : le bouton « Vue initiale » est surligné');
  await page.click('#reset-view-btn');
  ok((await coachText(page)).includes('ambiance'), 'geste 5 (recentrer) → consigne ambiance');
  ok(await targetHighlighted(page, '#backdrop-select'), 'étape 6 : le sélecteur d’ambiance est surligné');
  await page.selectOption('#backdrop-select', 'piscine');
  // Sixième geste : la machine rend la main et le script enchaîne sur #09.
  ok((await step(page)) === 'tuto-scene3d', 'geste 6 (ambiance) → étape #09 (tuto-scene3d)');
  // Achevé par le geste, #08 s'ouvre sur un spectacle : la fiche attend 1 s que
  // la nouvelle ambiance se regarde (arbitre auteur du 24/12/2026).
  ok(!(await tutoOpen(page)), '#09 : tempo — la fiche attend que l’ambiance se regarde');
  await page.waitForSelector('#tutorial-modal.open', { timeout: 8000 });
  ok(await tutoOpen(page) && (await notion(page)) === 'La scène 3D', '#09 : fiche « La scène 3D » ouverte');
  ok(!(await inPanelZone(page)), '#09 : la bannière quitte la zone panneau');
  ok(await coachHidden(page), '#09 : bannière remisée (séquence achevée)');
  await page.close();
}

// --- 2) Passe + ligne d'objectif tenue, effacée par le geste attendu ----------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await seedAtDidac(page);
  ok((await step(page)) === 'didac-scene', 'nouvelle page posée à #08');
  await page.click('#coach button'); // « Passer le didacticiel »
  ok((await step(page)) === 'tuto-scene3d', '#08 passé → on enchaîne sur #09');
  ok((await objectiveText(page)).includes('Pivote'), '#08 passé : une ligne d’objectif reste affichée');
  ok(await tutoOpen(page), '#09 ouvert après le passe');
  await page.click('#tutorial-close');
  await page.waitForFunction(() => window.__opening() === 'didac-schema', null, { timeout: 8000 });
  ok((await coachText(page)).includes('Mon schéma'), '#10 : la séquence schéma prend la bannière');
  ok((await objectiveText(page)) === '', '#10 : la ligne d’objectif du #08 ne suit pas la nouvelle séquence');
  await orbit(page); // orbite : geste étranger à l’étape 1 du #10
  ok((await step(page)) === 'didac-schema', '#10 ignore le geste d’à côté (l’orbite ne déplie rien)');
  await page.close();
}

// --- 3) #08 ne s'éteint que sur didac-done -----------------------------------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await seedAtDidac(page);
  const stuck = await page.evaluate(() => window.__openingFeed('tutorial-closed'));
  ok(stuck === 'didac-scene', '#08 sourd à tutorial-closed : seul didac-done le fait avancer');
  const moved = await page.evaluate(() => window.__openingFeed('didac-done'));
  ok(moved === 'tuto-scene3d', 'didac-done : on passe bien à #09');
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);
