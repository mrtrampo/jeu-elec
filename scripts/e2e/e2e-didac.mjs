// Contrôle E2E du didacticiel guidé scène 3D (#08) et du drill du schéma
// (#10), tronçon B du script d'ouverture (docs/prise-en-main.md § 4) :
// (1) #08 présente la bannière AU CENTRE de la vue 3D — le panneau est replié
//     contre le bord mais pas rangé (plus de zone panneau réservée) —, le seul
//     chemin de sortie est le geste complet OU un passe ;
// (2) les gestes hors étape n'avancent rien ; chaque commande vécue fait
//     avancer la consigne ;
// (3) le sixième geste (ou « Passer ») enchaîne DIRECTEMENT sur le drill du
//     schéma — plus de fiche intermédiaire : la bannière lui passe la main ;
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

// Sauvegarde neuve posée directement à l'étape #08 (didac-scene) : l1 pas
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
// La bannière reprend sa place centrale habituelle (top, centrée) : le panneau
// n'est PAS rangé pendant #08, donc aucune zone réservée ne l'aspire.
const coachCentered = (page) =>
  page.evaluate(() => {
    const r = document.getElementById('coach').getBoundingClientRect();
    return Math.abs(r.left + r.width / 2 - window.innerWidth / 2) < 40 && r.top >= 0 && r.width > 100;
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
const panelCollapsed = (page) => page.evaluate(() => document.getElementById('schema-panel').classList.contains('collapsed'));
const targetHighlighted = (page, sel) => page.evaluate((s) => !!document.querySelector(`${s}.coach-target`), sel);
const orbit = async (page) => {
  await page.mouse.move(320, 420);
  await page.mouse.down();
  await page.mouse.move(392, 452, { steps: 8 });
  await page.mouse.up();
};

// --- 1) #08 posé : bannière centrale, cible surlignée --------------------------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await seedAtDidac(page);
  ok((await step(page)) === 'didac-scene', 'étape #08 posée (didac-scene)');
  ok(!(await coachHidden(page)), '#08 : la bannière du didacticiel est visible');
  ok((await coachText(page)).includes('Pivote'), '#08 : la consigne demande de pivoter la vue');
  ok(!(await inPanelZone(page)), '#08 : pas de zone panneau — le panneau n’est pas rangé');
  await coachSettled(page);
  ok(await coachCentered(page), '#08 : la bannière reprend sa place centrale au-dessus de la 3D');
  ok(await targetHighlighted(page, '#scene'), '#08 : la scène 3D est mise en surbrillance');
  ok(
    !(await panelTucked(page)) && (await panelCollapsed(page)),
    '#08 : le panneau est replié contre le bord (chevron à l’écran), pas rangé',
  );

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
  // Sixième geste : la séquence est achevée et le script enchaîne DIRECTEMENT
  // sur le drill du schéma — plus de fiche intermédiaire (scénario du 30/12/2026).
  ok((await step(page)) === 'didac-schema', 'geste 6 (ambiance) → drill du schéma (enchaînement direct)');
  ok(!(await tutoOpen(page)), 'enchaînement : aucune fiche — la bannière passe la main au drill');
  ok((await coachText(page)).includes('Mon schéma'), 'drill du schéma : la bannière reprend sa première consigne');
  ok(!(await coachHidden(page)), 'drill du schéma : bannière visible');
  await page.close();
}

// --- 2) « Passer » enchaîne aussi directement, sans fuite de consigne ----------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await seedAtDidac(page);
  ok((await step(page)) === 'didac-scene', 'nouvelle page posée à #08');
  await page.click('#coach button'); // « Passer le didacticiel »
  ok((await step(page)) === 'didac-schema', '#08 passé → drill du schéma (enchaînement direct)');
  ok(!(await tutoOpen(page)), '« Passer » : aucune fiche — le drill prend la bannière');
  ok((await coachText(page)).includes('Mon schéma'), 'drill du schéma : première consigne (« Mon schéma »)');
  ok((await objectiveText(page)) === '', 'la consigne passée ne fuit pas dans la bannière du drill');
  ok(!(await panelTucked(page)), 'drill du schéma : le panneau est à l’écran (replié, pas rangé)');
  await orbit(page); // orbite : geste étranger à l’étape 1 du drill
  ok((await step(page)) === 'didac-schema', 'le drill ignore le geste d’à côté (l’orbite ne déplie rien)');
  await page.close();
}

// --- 3) #08 ne s'éteint que sur didac-done -----------------------------------
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await seedAtDidac(page);
  const stuck = await page.evaluate(() => window.__openingFeed('tutorial-closed'));
  ok(stuck === 'didac-scene', '#08 sourd à tutorial-closed : seul didac-done le fait avancer');
  const moved = await page.evaluate(() => window.__openingFeed('didac-done'));
  ok(moved === 'didac-schema', 'didac-done : on passe au drill du schéma');
  await page.close();
}

await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);