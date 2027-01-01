// Contrôle E2E du drill schéma #10 et de la fin du script d'ouverture
// (docs/prise-en-main.md § 4, tronçon D). Posée directement à l'entrée de
// #10 (didac-schema), la suite joue les treize gestes réels — bouton de
// repli, poignée, poses, sélection, déplacement, rotation, fil, gomme, Tout
// effacer — puis la fenêtre d'acquisition (« La scène 3D », « Tracer le
// schéma ») et l'invitation dorée (golden) : la trace dorée montre le but et
// reste visible tant que le niveau n'est pas réussi, aucune carte du filet ne
// passe, et c'est la réussite du niveau qui clôt le script (done + modale de
// résultat).
// Présuppose le serveur de dev : npx vite --port 5199.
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
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
page.on('pageerror', (e) => console.log('PAGEERROR: ' + e.message));

// --- seed : sauvegarde neufve posée à l'entrée de #10 -------------------------
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 30000 });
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
      opening: 'didac-schema',
      collection: [],
      collectionSeen: 0,
      achievements: [],
      tally: {},
      ui: {},
    }),
  );
});
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.__opening?.() === 'didac-schema', null, { timeout: 30000 });
// Filet : on écarte la carte d'accompagnement si elle s'était levée.
await page.evaluate(() => document.getElementById('coach-card-dismiss')?.click());

// --- helpers -----------------------------------------------------------------
// Le SVG du plan projette les cases par sa matrice d'affichage.
const cellPt = (gx, gy) =>
  page.evaluate(([x, y]) => {
    const svg = document.getElementById('board');
    const p = new DOMPoint(32 + x * 44, 32 + y * 44).matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  }, [gx, gy]);
const clickCell = async (gx, gy) => {
  const p = await cellPt(gx, gy);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(150);
};
const clickTool = async (where, label) => {
  const pt = await page.evaluate(([w, txt]) => {
    const btn = [...document.querySelectorAll(`#${w} .tool-btn`)].find((b) => b.textContent.includes(txt));
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, [where, label]);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(150);
};
const step = () => page.evaluate(() => window.__opening());
const coachText = () => page.evaluate(() => document.querySelector('#coach .coach-text')?.textContent ?? '');
const waitCoachText = (frag, timeout = 8000) =>
  page.waitForFunction(([f]) => document.querySelector('#coach .coach-text')?.textContent?.includes(f) ?? false, [frag], { timeout });
const panelTucked = () => page.evaluate(() => document.getElementById('schema-panel').classList.contains('tucked'));
const panelCollapsed = () => page.evaluate(() => document.getElementById('schema-panel').classList.contains('collapsed'));
const coachTargetId = () => page.evaluate(() => document.querySelector('.coach-target')?.id ?? '');
const hintHidden = () => page.evaluate(() => document.getElementById('hint-btn').hidden);
const bannerClass = () => page.evaluate(() => document.getElementById('coach').className);
const goldCount = () => page.evaluate(() => document.querySelectorAll('#board .gold-trace, #board .gold-trace-wire').length);

// --- reprise de sauvegarde : le plan se présente replié contre le bord --------
ok((await step()) === 'didac-schema', 'sauvegarde reprise à l’entrée de #10');
ok(!(await panelTucked()), 'reprise de #10 : plus de plan hors écran — rien ne se cache');
ok(await panelCollapsed(), 'le plan se replie d’office contre le bord (l’étape 1 est de le déplier)');
ok(
  await page.evaluate(() => {
    const t = document.getElementById('schema-toggle');
    const r = t.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) return false;
    const hit = document.elementFromPoint(cx, cy);
    return !!hit && (hit === t || t.contains(hit));
  }),
  'le bouton de repli, seul et vrai bouton, est la porte : à l’écran et sous le pointeur',
);
ok((await coachTargetId()) === 'schema-toggle', 'étape 1 : la surbrillance entoure le bouton de repli');
ok((await coachText()).includes('replié'), 'étape 1 : la consigne parle du bandeau à déplier');
ok((await bannerClass()).includes('coach--view-center'), 'desktop : consigne centrée sur la vue 3D');
ok(await hintHidden(), 'indices toujours remisés pendant le didacticiel schéma');

// --- étapes 1-2 : le bouton de repli, puis la poignée --------------------------
await page.click('#schema-toggle');
await waitCoachText('Attrape le bord');
await page.waitForTimeout(600); // le glissement de retour doit être posé avant de saisir la poignée
ok(!(await panelCollapsed()), 'étape 1 : le bouton a déplié le panneau');
const grip = await page.locator('#panel-grip').boundingBox();
await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
await page.mouse.down();
await page.mouse.move(grip.x - 150, grip.y + grip.height / 2, { steps: 10 });
await page.mouse.up();
await waitCoachText('Pose la pile');
ok(true, 'étape 2 : la poignée saisie donne la taille et clôt l’étape');

// --- étapes 3-4 : la pile (1,2), la lampe (5,5) sur leurs empreintes ----------
await clickCell(1, 2); // l'outil Pile est déjà pris dans la réserve
await waitCoachText('Lampe');
await clickTool('tools-palette', 'Lampe');
await clickCell(5, 5);
await waitCoachText('l’outil Sélection');
ok(true, 'étapes 3-4 : pile et lampe posées sur les empreintes dorées');

// --- étapes 5-7 : Sélection, ampoule désignée, glisser en (6,2) ---------------
await clickTool('tools-edit', 'Sélection');
await clickCell(5, 5);
await waitCoachText('glisser');
const dest = await cellPt(6, 2);
await page.mouse.down();
await page.mouse.move(dest.x, dest.y, { steps: 8 });
await page.mouse.up();
await waitCoachText('quart de tour');
ok(true, 'étapes 5-7 : ampoule sélectionnée puis posée sur la case cerclée');

// --- étape 8 : « Tourner » d'un quart de tour ---------------------------------
await clickTool('tools-edit', 'Tourner');
await waitCoachText('Fil');
ok(true, 'étape 8 : quart de tour avec le bouton « Tourner »');

// --- étape 9 : le grand fil (2,2) → (6,3) ------------------------------------
await clickTool('tools-palette', 'Fil');
// En headless, la matrice écran du SVG ne se recalcule qu'au resize (aspérité
// déjà notée dans e2e-accompaniment) : sans ce coup de pouce, les clics de
// borne tombent à plat.
await page.evaluate(() => window.dispatchEvent(new Event('resize')));
await page.waitForTimeout(300);
const w1 = await cellPt(2, 2);
const w2 = await cellPt(6, 3);
await page.mouse.click(w1.x, w1.y);
await page.waitForTimeout(150);
await page.mouse.click(w2.x, w2.y);
await waitCoachText('gomme');
ok(true, 'étape 9 : fil tracé entre les bornes cerclées');

// --- étapes 10-12 : gomme ampoule, gomme fil ----------------------------------
await clickTool('tools-edit', 'Gomme');
await clickCell(6, 2);
await waitCoachText('un fil');
ok(true, 'étapes 10-11 : ampoule gommée (les fils restent : suppression douce)');
// Le chemin du fil est laissé au routage : on balaie les cases candidates.
let wireErased = false;
for (const [gx, gy] of [[4, 3], [3, 3], [5, 3], [2, 3], [3, 2], [4, 2], [5, 2]]) {
  await clickCell(gx, gy);
  wireErased = await page.evaluate(() => document.querySelector('#coach .coach-text')?.textContent?.includes('Tout effacer') ?? false);
  if (wireErased) break;
}
ok(wireErased, 'étape 12 : un fil gommé');

// --- étape 13 : « Tout effacer » clôt le drill → fenêtre d'acquisition ----------
await clickTool('tools-edit', 'Tout effacer');
await page.waitForFunction(() => window.__opening() === 'acquisition', null, { timeout: 8000 });
ok(true, 'étape 13 : « Tout effacer » achève le drill → acquisition des pages');
const notion = await page.evaluate(() => document.querySelector('#tutorial-modal h3')?.textContent ?? '');
ok(notion.includes('scène 3D'), `fenêtre d'acquisition ouverte (${notion})`);
ok(!(await panelTucked()), 'le panneau reste à l’écran derrière la fenêtre');
await page.click('#tutorial-close');
await page.waitForFunction(() => window.__opening() === 'golden', null, { timeout: 8000 });
ok(true, 'fermeture de la fenêtre → invitation dorée #13 (golden)');
// Le boîtier doit être resté en scène tout du long : à #13, c'est lui qu'on trace.
const trayOn = await page.evaluate(() => !!window.__scene?.children.find((o) => o.name === 'tray')?.visible);
ok(trayOn, '#13 : le circuit monté est toujours en scène sous l’invitation dorée');

// --- #12 : la carte « Didacticiel terminé » se présente à l'invitation --------
// Le drill joué jusqu'à son dernier geste (et non « Passé ») vaut réussite :
// tenue muette par le script depuis le treizième geste, la carte est servie
// ici, à l'entrée de #13, et ne se ferme qu'à la demande du joueur.
await page
  .waitForFunction(() => !document.getElementById('prize-overlay').hidden, null, { timeout: 4000 })
  .catch(() => {});
const cardName = await page.evaluate(() => document.getElementById('prize-name')?.textContent ?? '');
ok(cardName.includes('Bon coup de crayon'), `carte #12 servie à l’invitation dorée : « ${cardName} »`);
const earned = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1')).achievements ?? []);
ok(earned.includes('didac-schema'), 'accomplissement « didac-schema » persisté dès la carte');
await page.keyboard.press('Escape'); // la carte se feuillette, elle ne se referme pas seule
await page
  .waitForFunction(() => document.getElementById('prize-overlay').hidden, null, { timeout: 4000 })
  .catch(() => {});
ok(
  await page.evaluate(() => document.getElementById('prize-overlay').hidden),
  'carte #12 refermée à l’Échap : le joueur retrouve son tracé',
);

// --- #13 : la trace dorée rend le but visible, puis s'efface ------------------
ok((await goldCount()) > 0, `trace dorée posée sur le plan (${await goldCount()} marques)`);
// Contrat visuel du fantôme (réclamé trois fois, verrouillé ici) : ni les
// symboles ni les fils de l'invitation ne doivent ressembler à un dessin
// posé — pointillé gris doré foncé (#5c5339) pour tous, halo ténu et marche
// lente, ni l'encre crème, ni le trait plein, ni la pastille dorée animée
// du joueur ou du filet.
const ghostStyle = await page.evaluate(() => {
  const el = document.querySelector('#board .sym.gold-trace');
  const wire = document.querySelector('#board .gold-trace-wire');
  const cs = el && getComputedStyle(el);
  const ws = wire && getComputedStyle(wire);
  return {
    stroke: cs?.stroke,
    dash: cs?.strokeDasharray,
    anim: cs?.animationName,
    filter: cs?.filter,
    wireStroke: ws?.stroke,
    wireDash: ws?.strokeDasharray,
    wireAnim: ws?.animationName,
    wireFilter: ws?.filter,
  };
});
ok(
  !!ghostStyle && ghostStyle.dash !== 'none' && ghostStyle.dash !== '',
  `fantômes en pointillés (${ghostStyle?.dash})`,
);
ok(
  ghostStyle?.stroke === 'rgb(92, 83, 57)',
  `fantômes en gris doré foncé, pas l'encre du joueur (${ghostStyle?.stroke})`,
);
ok(
  ghostStyle?.anim === 'gold-ghost-march' && ghostStyle?.wireAnim === 'gold-ghost-march',
  `marche lente des pointillés (${ghostStyle?.anim} / ${ghostStyle?.wireAnim})`,
);
ok(
  /drop-shadow/.test(ghostStyle?.filter ?? '') && /drop-shadow/.test(ghostStyle?.wireFilter ?? ''),
  'léger halo sur symboles et fils',
);
ok(
  ghostStyle?.wireStroke === 'rgb(92, 83, 57)' && ghostStyle?.wireDash === '5px, 4px',
  `fils fantômes au même vocabulaire que les symboles (${ghostStyle?.wireStroke}, ${ghostStyle?.wireDash})`,
);
const goal = await page.evaluate(
  () => document.querySelector('#coach .coach-objective')?.textContent ?? '',
);
ok(/dor/s.test(goal), `ligne d'objectif tenue : ${goal.slice(0, 60)}`);
ok(await hintHidden(), 'indices toujours remisés à l’étape dorée');
// Prendre un outil n'est pas encore dessiner : la trace reste.
await clickTool('tools-palette', 'Lampe');
ok((await goldCount()) > 0, 'prendre un outil ne fait pas tomber la trace dorée');
// La pose du premier élément ne fait pas disparaître la trace dorée :
// l'invitation dorée reste visible tant que le niveau n'est pas réussi.
await clickCell(1, 4);
await page.waitForTimeout(250);
ok((await goldCount()) > 0, 'pose du premier élément : la trace dorée reste visible');
// Filet muet : le script tient encore la main.
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
ok(await hintHidden(), 'toujours aucune porte d’indice ouverte d’office');

// --- la réussite du niveau clôt le script -------------------------------------
const sol = await page.evaluate(
  async () => (await fetch('/src/data/wire-targets.json').then((r) => r.json()))['l1'].solution,
);
await page.evaluate((b) => window.__setBoard(b), sol);
await page.waitForFunction(() => document.getElementById('result-modal').classList.contains('open'), null, { timeout: 10000 });
ok((await step()) === 'done', 'réussite par-dessus la dorure → done (modale de résultat)');
await page.close();
await browser.close();
console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles passent');
process.exit(failed ? 1 : 0);
