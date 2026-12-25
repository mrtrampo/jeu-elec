// Test E2E « fenêtre » : la fanfare « Nouvelle page de tutoriel » ANNONCE et
// attend. Elle doit rester affichée indéfiniment (aucune fermeture
// automatique) et s'effacer seulement quand le joueur le demande, avec **deux
// paroles** : « Voir » (ou clic hors bouton, Entrée, Espace) lève le voile et
// laisse lire la page ; « Fermer » éteint aussi la fenêtre — la page reste
// acquise (poussée à l'ouverture) et le jeu reprend sans interruption.
//
// La règle est gardée par `isTrusted` : un événement synthétique (dispatchEvent
// ou .click() en JS, trusted=false) ne doit PAS effacer la fanfare — un clic
// programmé posé sur un bouton sous la fanfare lui volerait son annonce.
// Les clics « joueur » de Playwright (mouse/keyboard) sont de confiance.
//
// Lancement : npx vite --port 5199 &  puis  node scripts/e2e/e2e-splash.mjs
// (variables d'env CHROME_BIN / LD_LIBRARY_PATH : voir scripts/e2e/README.md)
import { chromium } from 'playwright-core';

const URL = process.env.E2E_URL ?? 'http://localhost:5199/';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => console.error('PAGEERROR', e.message));
page.on('console', (m) => {
  if (m.type() === 'error') console.error('CONSOLE', m.text());
});

const ok = (label) => console.log(`  ✓ ${label}`);
const fail = (label) => {
  console.error(`  ✗ ${label}`);
  process.exitCode = 1;
};

// Un profil « né avant le script » mais sans aucune page de tutoriel : à
// l'entrée du niveau 1 (pourvoyeur), la page suivante inédite déclenche la
// fanfare d'acquisition, fenêtre du tutoriel ouverte dessous.
await page.goto(URL, { waitUntil: 'load' });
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
      opening: 'off',
      collection: [],
      collectionSeen: 0,
      achievements: [],
      tally: {},
      ui: {},
    }),
  );
});
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__opening === 'function', null, { timeout: 20000 });
// La carte d'intervention (§3) est passée : le jeu respire.
await page.evaluate(() => document.getElementById('coach-card-dismiss')?.click());

// La fanfare apparaît (fenêtre du tutoriel ouverte en dessous) : c'est bien
// le mode découverte d'une page inédite.
await page.waitForSelector('#tutorial-modal.open', { timeout: 20000 });
await page.waitForSelector('.tutorial-splash', { timeout: 20000 });
ok('fanfare en place');

// Les deux paroles de la fanfare sont bien posées dès l'annonce.
if ((await page.locator('.tutorial-splash-btn--voir').count()) === 1 &&
    (await page.locator('.tutorial-splash-fermer').count()) === 1) ok('la fanfare offre « Voir » et « Fermer »');
else fail('boutons « Voir »/« Fermer » absents de la fanfare');

// --- 1) Elle ne meurt jamais d'elle-même. ----------------------------------
await page.waitForTimeout(2600);
let present = await page.evaluate(() => !!document.querySelector('.tutorial-splash'));
if (present) ok('aucune fermeture automatique (2,6 s)');
else fail('fanfare disparue sans interaction');

if (present) {
  present = await page.waitForTimeout(1500).then(() =>
    page.evaluate(() => !!document.querySelector('.tutorial-splash')));
  if (present) ok('toujours là après 4,1 s — elle attend le joueur');
  else fail('fanfare disparue toute seule après 4 s');
}

// --- 2) Les événements synthétiques ne la volent pas. -----------------------
if (present) {
  await page.evaluate(() => {
    // Le cas réel du bug : un .click() JS sur un bouton sous la fanfare
    // remonte (capture) jusqu'au listener global et l'effaçait.
    document.querySelector('.tutorial-splash')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.querySelector('.modal-backdrop')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    document.querySelector('#validate-btn')?.click();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  });
  const still = await page.evaluate(() => !!document.querySelector('.tutorial-splash'));
  if (still) ok('clics/clavier JS (non fiables) ignorés — seule la main du joueur compte');
  else fail('un événement synthétique a effacé la fanfare');
}

// --- 3) Un vrai geste (fausse touche) la laisse en place. -------------------
if (present) {
  await page.keyboard.press('KeyA');
  await page.waitForTimeout(150);
  const still = await page.evaluate(() => !!document.querySelector('.tutorial-splash'));
  if (still) ok('touche sans effet (A) : toujours là');
  else fail('fanfare effacée par une touche sans effet');
}

// --- 4) Entrée (vraie pression) = voile sortant, puis départ. ---------------
if (present) {
  await page.keyboard.press('Enter');
  let voilee = await page.evaluate(() =>
    document.querySelector('.tutorial-splash')?.classList.contains('tutorial-splash--out') ?? false);
  if (!voilee) {
    await page.waitForTimeout(120);
    voilee = await page.evaluate(() =>
      document.querySelector('.tutorial-splash')?.classList.contains('tutorial-splash--out') ?? false);
  }
  if (voilee) ok('Entrée → voile sortant');
  else fail('Entrée n\'a pas lancé le voile sortant');

  await page.waitForFunction(() => !document.querySelector('.tutorial-splash'), { timeout: 3000 });
  ok('fanfare retirée du DOM');
  const modal = await page.evaluate(() => document.getElementById('tutorial-modal')?.className ?? '');
  if (modal.includes('open')) ok('fenêtre du tutoriel reste ouverte dessous');
  else fail(`fenêtre fermée par le geste (${modal})`);
}

// --- 5) En consultation (rouverte par le bouton), plus de fanfare. ----------
await page.evaluate(() => document.getElementById('tutorial-btn')?.click());
await page.waitForTimeout(500);
const replay = await page.evaluate(() => !!document.querySelector('.tutorial-splash'));
if (!replay) ok('consultation : la fanfare ne se rejoue pas');
else fail('fanfare rejouée en consultation');
await page.evaluate(() => document.getElementById('tutorial-close')?.click());

// --- 6) Espace efface (deuxième niveau pourvoyeur, l2). ---------------------
await page.evaluate(() => window.__goto(1));
await page.waitForSelector('.tutorial-splash', { timeout: 20000 });
await page.waitForTimeout(700);
await page.keyboard.press('Space');
await page.waitForTimeout(120);
const espaceOut = await page.evaluate(() =>
  document.querySelector('.tutorial-splash')?.classList.contains('tutorial-splash--out') ?? false);
if (espaceOut) ok('Espace → voile sortant');
else fail('Espace n\'a pas effacé la fanfare');
await page.waitForFunction(() => !document.querySelector('.tutorial-splash'), { timeout: 3000 }).catch(() => {});
await page.evaluate(() => document.getElementById('tutorial-close')?.click());

// --- 7) Clic de la souris (à côté de la carte) efface. ----------------------
await page.evaluate(() => window.__goto(3));
await page.waitForSelector('.tutorial-splash', { timeout: 20000 });
await page.waitForTimeout(700);
await page.mouse.click(300, 650); // le fond, pas la carte
await page.waitForTimeout(120);
const mouseOut = await page.evaluate(() =>
  document.querySelector('.tutorial-splash')?.classList.contains('tutorial-splash--out') ?? false);
if (mouseOut) ok('clic souris n\'importe où → voile sortant');
else fail('un vrai clic à côté de la carte n\'a rien fait');
await page.waitForFunction(() => !document.querySelector('.tutorial-splash'), { timeout: 3000 }).catch(() => {});
await page.evaluate(() => document.getElementById('tutorial-close')?.click());

// --- 8) Le bouton « Voir » lève le voile et laisse lire. ---------------------
const clickCenter = async (selector) => {
  const b = await page.locator(selector).boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
};
await page.evaluate(() => window.__goto(2));
await page.waitForSelector('.tutorial-splash', { timeout: 20000 });
await page.waitForTimeout(700);
await clickCenter('.tutorial-splash-btn--voir');
await page.waitForFunction(() => !document.querySelector('.tutorial-splash'), { timeout: 3000 }).catch(() => {});
{
  const modal = await page.evaluate(() => document.getElementById('tutorial-modal')?.className ?? '');
  if (modal.includes('open')) ok('« Voir » : la fanfare s\'efface, la page reste lisible dessous');
  else fail(`« Voir » a fermé la fenêtre (${modal})`);
}
await page.evaluate(() => document.getElementById('tutorial-close')?.click());

// --- 9) Le bouton « Fermer » éteint tout — la page reste gagnée. -------------
// Retour au niveau 1 : une page est encore inédite. « Fermer » doit rendre la
// fanfare ET la fenêtre, sans jamais dédire l'acquisition (la page est poussée
// à l'ouverture, pas à la lecture). On ne suppose pas l'ordre des pages du
// tableau : on compare l'état sauvegardé avant/après le geste.
await page.evaluate(() => window.__goto(0));
await page.waitForSelector('.tutorial-splash', { timeout: 20000 });
await page.waitForTimeout(700);
const notion9 = (await page.locator('.tutorial-splash-page').textContent()) ?? '';
const vues9 = await page.evaluate(() =>
  JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}').tutorial ?? []);
await clickCenter('.tutorial-splash-fermer');
await page.waitForTimeout(350);
{
  const etat = await page.evaluate(() => ({
    modal: document.getElementById('tutorial-modal')?.className ?? '',
    splash: !!document.querySelector('.tutorial-splash'),
    vues: JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}').tutorial ?? [],
  }));
  if (!etat.modal.includes('open') && !etat.splash) ok('« Fermer » : fanfare et fenêtre éteintes d\'un geste');
  else fail(`« Fermer » : modal=${etat.modal} splash=${etat.splash}`);
  if (etat.vues.length === vues9.length && etat.vues.every((v, i) => v === vues9[i]))
    ok(`${notion9.trim()} toujours acquise après la lecture refusée`);
  else fail(`« Fermer » a changé l'acquisition (${JSON.stringify(vues9)} → ${JSON.stringify(etat.vues)})`);
}

// --- 10) Échap ferme la fenêtre tout entière. --------------------------------
// Retour au niveau 1 : la page suivante est inédite — et surtout PAS celle
// refusée à l'étape précédente (« Fermer » ne redemande pas sa lecture).
await page.evaluate(() => window.__goto(0));
await page.waitForSelector('.tutorial-splash', { timeout: 20000 });
await page.waitForTimeout(400);
{
  const notion10 = (await page.locator('.tutorial-splash-page').textContent()) ?? '';
  if (notion10 !== notion9) ok('la page refusée par « Fermer » ne revient pas en redite');
  else fail(`« Fermer » a fait revenir la même page (${notion10})`);
}
await page.waitForSelector('.tutorial-splash', { timeout: 20000 });
await page.waitForTimeout(400);
await page.keyboard.press('Escape');
await page.waitForTimeout(350);
const closed = await page.evaluate(() => {
  const modal = document.getElementById('tutorial-modal');
  return { modal: modal?.className, splash: !!document.querySelector('.tutorial-splash') };
});
if (!closed.modal.includes('open') && !closed.splash) ok('Échap ferme la fenêtre et emporte la fanfare');
else fail(`Échap : modal=${closed.modal} splash=${closed.splash}`);

await browser.close();
console.log(process.exitCode ? '\nÉCHECS' : '\nOK — la fanfare attend le joueur et n\'obéit qu\'à lui');
