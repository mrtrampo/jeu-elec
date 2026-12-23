// Suite E2E « accompagnement » : ce que VOIT et ENTEND un élève de 6e sur le
// niveau 1, script d'ouverture fait (opening « done ») — bannière du coach,
// puis carte conseil quand il butte en boucle (fiche « série » + « fil
// jumeau » en pointillés). Pendant le script, le filet est muet : c'est
// e2e-didac-schema.mjs qui vérifie ce mutisme.
// Chronologie horodatée côté navigateur ; screenshots dans ./shots/.
// Présuppose le serveur de dev sur le port 5199 (npx vite --port 5199) et le
// playwright-core local au dossier.
const { chromium } = await import(
  'playwright-core'
).then((m) => (m.chromium ? m : m.default));
import { homedir } from 'node:os';

const log = [];
process.on('unhandledRejection', (e) => {
  console.log(log.join('\n'));
  console.error('EXCEPTION :', e);
  process.exit(1);
});
const watch = async (page) => {
  await page.evaluate(() => {
    window.__log = [];
    const obs = new MutationObserver(() => window.__log.push(performance.now()));
    obs.observe(document.getElementById('status'), { childList: true, subtree: true, characterData: true });
  });
};
const statusLog = (page) => page.evaluate(() => window.__log.map((x) => Math.round(x)));
const cell = async (page, gx, gy) =>
  page.evaluate(([x, y]) => {
    const svg = document.getElementById('board');
    const p = new DOMPoint(32 + x * 44, 32 + y * 44).matrixTransform(svg.getScreenCTM());
    return { x: p.x, y: p.y };
  }, [gx, gy]);
const clickCell = async (page, gx, gy) => {
  const p = await cell(page, gx, gy);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(250);
};
const clickTool = async (page, where, label) => {
  const pt = await page.evaluate(([w, txt]) => {
    const btn = [...document.querySelectorAll(`#${w} .tool-btn`)].find((b) => b.textContent.includes(txt));
    const r = btn.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, [where, label]);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(200);
};
const pickScan = (page, kind) =>
  page.evaluate((wanted) => {
    const r = document.getElementById('scene').getBoundingClientRect();
    for (let fy = 0.15; fy < 0.9; fy += 0.05) {
      for (let fx = 0.1; fx < 0.95; fx += 0.04) {
        const cx = Math.round(r.x + r.width * fx);
        const cy = Math.round(r.y + r.height * fy);
        const info = window.__pick(cx, cy);
        if (info && info.kind === wanted) return { x: cx, y: cy };
      }
    }
    return null;
  }, kind);

// ————— Ouverture sur le niveau 1 —————
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_BIN ??
    `${homedir()}/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell`,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH: process.env.HOME + '/.local/lib/extra' },
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
const T0 = Date.now();
page.on('pageerror', (e) => log.push('PAGEERROR: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error') log.push('CONSOLE: ' + m.text().slice(0, 120));
});
await page.goto('http://localhost:5199/', { waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
// Arbitrage § 4.3-① : pendant le script d'ouverture, le filet § 5 se tait —
// cette suite joue donc l'accompagnement d'un élève dont le script est
// terminé (opening « done »), mais dont l'ancien coach est encore à faire.
// La mémoire du filet § 5 (modale « bloqué » et visite guidée) est réputée
// déjà servie dans ce niveau : ici on mesure la carte conseil § 3, et la
// 3ᵉ occurrence d'erreurs de la boucle ne doit pas faire tomber la modale.
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('jeu-elec.v1', JSON.stringify({
    opening: 'done',
    migratedIds: true,
    migrationStamp: 2,
    help: { errs: {}, modalSeen: ['l1'], impasseSeen: ['l1'], off: false },
  }));
});
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => typeof window.__board === 'object', null, { timeout: 20000 });
await watch(page);

const tutoShown = await page.waitForSelector('#tutorial-modal.open', { timeout: 4000 }).catch(() => null);
log.push(`t+${Date.now() - T0} ms · modal tutoriel : ${tutoShown ? 'ouvert (auto-ouverture pourvoyeur l1)' : 'absent (script fait : plus d’auto-ouverture)'}`);
if (tutoShown) {
  await page.keyboard.press('Escape'); // on garde la démo pour la fin du parcours
  await page.waitForTimeout(400);
}

// ————— Les 9 étapes du coach, gestes réels —————
await page.evaluate(() => {
  const f = (el) =>
    new Promise((r) => {
      if (el.getScreenCTM()) return r();
      el.addEventListener('load', r, { once: true });
    });
  // L'aperçu du fil (getScreenCTM) a besoin de la mise à jour dimensionnelle
  // du SVG que le navigateur ne fait qu'au resize (fenêtre jamais passée en
  // premier plan en headless) : on prépare le tracé en deux temps.
  window.__useWire = async () => {
    // Le titre natif est retiré pendant le didacticiel (plus d'infobulle qui
    // promet trop) : on reconnaît le bouton Fil par son libellé.
    const btn = [...document.querySelectorAll('#tools-palette .tool-btn')].find((b) =>
      b.textContent.includes('Fil'),
    );
    btn.click();
    const svg = document.getElementById('board');
    await f(svg);
    window.dispatchEvent(new Event('resize'));
    await new Promise((r) => setTimeout(r, 250));
    const c = (gx, gy) => {
      const m = svg.getScreenCTM();
      const p = new DOMPoint(32 + gx * 44, 32 + gy * 44).matrixTransform(m);
      return { x: p.x, y: p.y };
    };
    window.__pt = { a: c(5, 5), b: c(4, 5) };
  };
});
const mouseAt = async (pt) => {
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.down();
  await page.mouse.move(pt.x + 1, pt.y + 1, { steps: 3 });
  await page.mouse.up();
  await page.waitForTimeout(250);
};

let pt = await pickScan(page, 'battery');
if (!pt) log.push('ALERT · pile introuvable à l’écran — étape 1 du coach non jouable');
else {
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(300);
}
const g = await page.evaluate(() => {
  const r = document.getElementById('scene').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
// Le glisser doit partir d'un point où elementFromPoint tombe sur le canvas :
// la poignée #panel-grip et la bannière du coach recouvrent le centre de la
// scène et mangeraient le pointerdown avant lui.
const grip = await page.evaluate(([gx, gy, gw, gh]) => {
  for (let fy = 0.1; fy < 0.95; fy += 0.05)
    for (let fx = 0.15; fx < 0.9; fx += 0.06) {
      const x = Math.round(gx + gw * fx), y = Math.round(gy + gh * fy);
      const el = document.elementFromPoint(x, y);
      if (el && el.tagName === 'CANVAS') return { x, y };
    }
  return null;
}, [g.x, g.y, g.w, g.h]);
const sx = grip ? grip.x : g.x + g.w * 0.5;
const sy = grip ? grip.y : g.y + g.h * 0.55;
await page.mouse.move(sx, sy);
await page.mouse.down();
await page.mouse.move(sx + 160, sy + 40, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(400);
pt = await pickScan(page, 'lamp');
if (pt) {
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(300);
  await page.mouse.click(pt.x, pt.y); // dévisser puis revisser
  await page.waitForTimeout(300);
}
await clickTool(page, 'tools-palette', 'Lampe');
await clickCell(page, 5, 5);
await clickTool(page, 'tools-edit', 'Gomme');
await clickCell(page, 5, 5);
await page.evaluate(() => window.__useWire());
const pts = await page.evaluate(() => window.__pt);
await mouseAt(pts.a);
await mouseAt(pts.b);
await page.waitForTimeout(1200);
const coachDone = await page.evaluate(() => JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}').coach === true);
const coachTxt = await page.evaluate(() =>
  document.getElementById('coach').hidden ? '(bannière masquée)' : document.getElementById('coach').textContent.replace(/\s+/g, ' ').trim(),
);
log.push(`t+${Date.now() - T0} ms · coach terminé : ${coachDone ? 'oui' : 'NON'} — bannière "${coachTxt.slice(0, 60)}"`);
log.push(`t+${Date.now() - T0} ms · 1ʳᵉ phrase du jeu (1ᵉʳ clic sur une pièce) : t+${(await statusLog(page))[0] ?? '?'} ms`);
await page.screenshot({ path: '/tmp/opencode/acco-1-board.png' });

// ————— Il bute en boucle : la carte conseil doit venir au 2ᵉ « boucle à fermer » —————
const FIXTURE = {
  components: [
    { id: 'B1', kind: 'battery', x: 4, y: 3, rot: 0 },
    { id: 'LA', kind: 'lamp', x: 4, y: 2, rot: 0 },
  ],
  wires: [{ a: { x: 3, y: 2 }, b: { x: 3, y: 3 } }],
};
const HALF = { components: [{ id: 'B1', kind: 'battery', x: 4, y: 3, rot: 0 }], wires: [] };
const cardSel = '#coach-card:not([hidden])';
await page.evaluate((b) => window.__setBoard(b), FIXTURE);
await page.waitForTimeout(700);
log.push(`t+${Date.now() - T0} ms · 1ᵉʳ « boucle à fermer » : carte conseil ${await page.locator(cardSel).count() ? 'AFFICHÉE (trop tôt !)' : 'absente (normal)'}`);
await page.evaluate((b) => window.__setBoard(b), HALF); // repasse par « À compléter »
await page.waitForTimeout(400);
await page.evaluate((b) => window.__setBoard(b), FIXTURE); // 2ᵉ « boucle à fermer »
const card = await page.waitForSelector(cardSel, { timeout: 8000 }).catch(() => null);
if (!card) {
  log.push('ALERT · aucune carte conseil après deux impasses identiques — accompagnement HS');
} else {
  const txt = await page.evaluate(() => document.getElementById('coach-card')?.textContent.replace(/\s+/g, ' ').trim() ?? '');
  const btns = await page.evaluate(() => [...document.querySelectorAll('#coach-card-actions .coach-card-action')].map((b) => b.textContent.trim()));
  log.push(`t+${Date.now() - T0} ms · CARTE CONSEIL : "${txt.slice(0, 70)}" — boutons ${JSON.stringify(btns)}`);
  await page.screenshot({ path: '/tmp/opencode/acco-2-card.png' });
  // Le fil jumeau : un seul fil manque (fixture l1) → l'action « Montre-moi » existe.
  const wireBtn = page.locator('#coach-card-actions .coach-card-action', { hasText: 'Montre-moi' });
  if ((await wireBtn.count()) === 1) {
    await wireBtn.click();
    await page.waitForTimeout(300);
    const ghost = await page.evaluate(() => document.querySelectorAll('#board .suggested-wire').length);
    log.push(`t+${Date.now() - T0} ms · fil jumeau demandé : ${ghost === 1 ? 'pointillés dorés sur le plan ✓' : `ABSENT (${ghost})`}`);
    log.push(`   carte fermée après l'action : ${await page.locator(cardSel).count() ? 'NON (anormal)' : 'oui'}`);
    await page.screenshot({ path: '/tmp/opencode/acco-3-ghost.png' });
  } else {
    log.push('ALERT · action « Montre-moi un fil » absente alors que le câblage colle à la fixture');
  }
}

// ————— La fiche « série » est proposée et s'ouvre (même verrouillée) —————
await page.evaluate((b) => window.__setBoard(b), HALF);
await page.waitForTimeout(400);
await page.evaluate((b) => window.__setBoard(b), FIXTURE);
await page.waitForSelector(cardSel, { timeout: 8000 }).catch(() => null);
const tutoBtn = page.locator('#coach-card-actions .coach-card-action', { hasText: 'Ouvrir la fiche' });
if ((await tutoBtn.count()) === 1) {
  await tutoBtn.click();
  const modal = await page.waitForSelector('#tutorial-modal.open', { timeout: 5000 }).catch(() => null);
  const pageTxt = await page.evaluate(() => document.getElementById('tutorial-page')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) ?? '');
  log.push(`t+${Date.now() - T0} ms · fiche depuis le conseil : ${modal ? `modale ouverte sur « ${pageTxt} » ✓` : 'modale absente — anomalie'}`);
  if (modal) await page.click('#tutorial-close');
  await page.waitForTimeout(300);
} else {
  log.push('ALERT · pas de bouton fiche dans la carte conseil');
}
const tutoUnlocked = await page.evaluate(() => (JSON.parse(localStorage.getItem('jeu-elec.v1') ?? '{}').tutorial ?? []).includes('serie'));
log.push(`t+${Date.now() - T0} ms · fiche « série » débloquée par la demande d'aide : ${tutoUnlocked ? 'oui' : 'NON'}`);

// ————— Se referme à la demande (×) et ne revient pas sans raison —————
await page.evaluate((b) => window.__setBoard(b), HALF);
await page.waitForTimeout(400);
await page.evaluate((b) => window.__setBoard(b), FIXTURE);
await page.waitForSelector(cardSel, { timeout: 8000 }).catch(() => null);
await page.click('#coach-card-dismiss');
await page.waitForTimeout(300);
log.push(`t+${Date.now() - T0} ms · carte fermée par × : ${await page.locator(cardSel).count() ? 'ENCHEVÊTRÉE' : 'discrète'} — le fil fantôme reste-t-il ? ${await page.evaluate(() => document.querySelectorAll('#board .suggested-wire').length) ? 'oui (volontaire : la suggestion reste tant que la boucle n’est pas fermée)' : 'non'}`);

// ————— La victoire reste possible : schéma complet —————
await page.evaluate((b) => window.__setBoard(b), {
  ...FIXTURE,
  wires: [
    { a: { x: 3, y: 2 }, b: { x: 3, y: 3 } },
    { a: { x: 5, y: 2 }, b: { x: 5, y: 3 } },
  ],
});
const win = await page.waitForSelector('#result-modal.open', { timeout: 8000 }).catch(() => null);
log.push(`t+${Date.now() - T0} ms · victoire atteinte après le conseil : ${win ? 'oui' : 'NON — bloqué'}`);
if (win) await page.click('#result-next');
await page.waitForTimeout(1500);
await page.screenshot({ path: '/tmp/opencode/acco-4-win.png' });

console.log(log.join('\n'));
await browser.close();
process.on('unhandledRejection', (e) => {
  console.log(log.join('\n'));
  console.error('EXCEPTION :', e);
  process.exit(1);
});
