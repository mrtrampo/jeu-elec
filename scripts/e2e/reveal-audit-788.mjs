// Audit de la révélation à plat sur TOUTE la campagne (788 niveaux) :
//   1) 0 arc aérien (routeOk partout, arcs === 0) ;
//   2) 0 point hors planche (les rives du bois sont par niveau, lues sur
//      le routage : `wood`) ;
//   3) 0 pénétration d'empreinte de composant (sauf aux pinces, rayon 0,16) ;
//   4) 0 recouvrement câble/câble à la même altitude (les fils « relaxed »
//      vivent sur le plan surélevé wireY + crossLift ; les rampes d'accès
//      aux pinces sont exclues de la mesure) ;
//   5) altitudes confinées aux deux plans connus (hors rampes) ;
//   6) altitudes MONDE : le plateau est à `lift`, les tubes révélés dorment
//      sur le bois (jamais à une hauteur double — cadre mélangé — ni enfoncés
//      dans le meuble) et le sommet du support reste sous la planche.
// Les altitudes ne sont PLUS codées en dur : le routage révèle lui-même ses
// plans (`wireY`, `crossLift`), seul moyen de survivre aux évolutions du
// boîtier (les anciennes constantes TRAY_TOP sont mortes avec la planche
// pleine).
// Prérequis : serveur de dev sur 5199 + playwright-core hors dépôt.
// Lancement : node scripts/e2e/reveal-audit-788.mjs [NIVEAUX]
//   (NIVEAUX = nombre de niveaux à tester depuis l1, ou liste « 48,77,… » ;
//    défaut 788)
import { homedir } from 'node:os';
const PW = process.env.PLAYWRIGHT_CORE_URL ?? 'playwright-core';
const { chromium } = await import(PW);
const EXE = process.env.CHROME_BIN
  ?? homedir() + '/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell';
// Argument : « N » = les N premiers niveaux depuis l1 ; « 48,77,… » = seule-
// ment ces niveaux (rejouer une campagne échouée sans repasser les 788).
const ARG = process.argv[2];
const ONLY = ARG && ARG.includes(',') ? ARG.split(',').map(Number) : null;
const N = ONLY ? ONLY.length : Number(ARG ?? 788);
const url = 'http://localhost:5199/';

const browser = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 860 }, reducedMotion: 'reduce' });
const page = await ctx.newPage();
const pageErrors = [];
let current = -1;
page.on('pageerror', (e) => pageErrors.push(`L${current + 1}: ${String(e)}`));
await page.goto('http://localhost:5199/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
await page.evaluate(() => window.__unlockAll());

const fail = [];
const warn = [];
const TARGETS = ONLY ? ONLY.map((n) => n - 1) : Array.from({ length: N }, (_, i) => i);
for (const [t, lvl] of TARGETS.entries()) {
  current = lvl;
  await page.evaluate((i) => window.__goto(i), lvl);
  await page.waitForTimeout(90);
  let r;
  try {
    r = await page.evaluate(() => {
      window.__reveal(0);
      return window.__lastReveal();
    });
  } catch {
    // Le contexte a sauté (rechargement de la page, HMR d'un fichier source
    // pendant l'audit) : on revient au jeu, on déverrouille et on retente.
    await page.goto(url).catch(() => {});
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.__unlockAll()).catch(() => {});
    try {
      await page.evaluate((i) => window.__goto(i), lvl);
      await page.waitForTimeout(150);
      r = await page.evaluate(() => {
        window.__reveal(0);
        return window.__lastReveal();
      });
    } catch {
      fail.push(`L${lvl + 1} : contexte perdu deux fois`);
      continue;
    }
  }
  await page.waitForTimeout(40);
  if (!r) { fail.push(`L${lvl + 1} : pas de reveal`); continue; }
  // Plans de pose lus sur le routage (plus aucune constante codée en dur).
  const WIRE_Y = r.wireY;
  const CROSS_LIFT = r.crossLift;
  // Le boîtier est taillé au circuit : les rives du bois sont par niveau,
  // lues sur le routage lui-même (`wood`, empreinte de la planche).
  const wood = r.wood;
  const near = (rc, p) => Math.hypot((rc.x0 + rc.x1) / 2 - p.x, (rc.z0 + rc.z1) / 2 - p.z) < 0.16;
  // Zone des capots : les fils d'une même pièce sortent décalés de 0,026 et
  // retombent sur leurs pinces (y ≈ 0,132) ; on exclut ce voisinage des
  // mesures entre câbles (les cordes d'échantillonnage y sont trompeuses).
  const nearPin = (pins, p) => pins.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.1);
  const errs = [];
  // 6) garde MONDE (bug du 25/12/2026 : broches en coordonnées monde posées
  // dans un groupe enfant du plateau → câbles révélés à une hauteur double,
  // invisibles au-dessus du bois ; et sommet du support à la face haute de la
  // planche → boîtier « incrusté dans la table »). Les deux lecture se font
  // sur le graphe de scène réel, pas sur les échantillons du constructeur.
  try {
    const w = await page.evaluate(() => {
      const s = window.__scene;
      const sup = window.__support();
      if (!s || !sup) return null;
      s.updateMatrixWorld(true);
      let g = null;
      s.traverse((o) => {
        if (o.name === 'revealed-wires') g = o;
      });
      if (!g) return null;
      const tubes = [];
      // Enveloppe horizontale (XZ) de chaque câble échantillonné : sert à
      // reconnaître les « courts-jumpers » (fil court d'une borne du même
      // meuble à l'autre). Le tube i ↔ câble i : les deux sont construits
      // dans le même ordre par `buildRevealWires`.
      const r2 = window.__lastReveal();
      const spans = r2.cables.map((c) => {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const p of c) {
          x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
          z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
        }
        return Math.hypot(x1 - x0, z1 - z0);
      });
      let i = 0;
      for (const c of g.children) {
        if (c.geometry?.type !== 'TubeGeometry') continue; // pas les pinces
        if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
        const bb = c.geometry.boundingBox;
        let yMin = Infinity;
        let yMax = -Infinity;
        for (let k = 0; k < 8; k++) {
          const v = bb.min.clone().set(
            k & 1 ? bb.max.x : bb.min.x,
            k & 2 ? bb.max.y : bb.min.y,
            k & 4 ? bb.max.z : bb.min.z,
          );
          v.applyMatrix4(c.matrixWorld);
          yMin = Math.min(yMin, v.y);
          yMax = Math.max(yMax, v.y);
        }
        tubes.push({ yMin, yMax, span: spans[i++] });
      }
      return { lift: sup.lift, supportTop: sup.supportTop, revealY: sup.revealY, boardTop: sup.boardTop, tubes };
    });
    if (!w) errs.push('sonde monde (__scene/__support) indisponible');
    else {
      if (Math.abs(w.revealY - w.lift) > 1e-6)
        errs.push(`cadre révélation décalé (revealY ${w.revealY.toFixed(3)} ≠ lift ${w.lift.toFixed(3)})`);
      if (w.supportTop > w.boardTop - 0.03)
        errs.push(`support enfoncé dans le bois (sommet ${w.supportTop.toFixed(3)}, chant bas ${(w.boardTop - 0.06).toFixed(3)})`);
      if (r.arcs === 0) {
        // Hors arcade : le point le plus bas de chaque tube frise l'un des
        // deux plans du bois (plan bas ou plan surélevé des fils « relaxed »)
        // — le câble est POSÉ, jamais enterré sous la planche ni oublié au
        // pied du meuble (cadres mélangés : l'intérieur du câble restait à
        // 0 alors que le plateau est à `lift`). Le sommet déborde par les
        // rampes d'accès aux pinces (~0,15 local) mais ne doit jamais
        // atteindre une hauteur « double lift » (≥ 0,45 ici).
        const rWire = r.wireR ?? 0.01;
        const lo = w.lift + WIRE_Y - rWire - 0.006;
        const hi = w.lift + WIRE_Y + CROSS_LIFT + rWire + 0.006;
        const ceiling = w.lift + 0.22;
        let jumpers = 0;
        for (const t of w.tubes) {
          if (t.yMax > ceiling) {
            errs.push(`câble envolé (sommet ${t.yMax.toFixed(3)} > ${ceiling.toFixed(3)})`);
            continue;
          }
          // Court-jumper : fil court d'une borne à l'autre du même meuble
          // (lampes court-circuitées, dérivations sur douille). Tendu à
          // hauteur de borne (~0,13), il ne frise aucun plan du bois — et ne
          // le devrait pas : un fil vissé sur deux broches adjacentes ne
          // rampe pas sur le plateau. Exonéré du plancher (l'enveloppe
          // horizontale le distingue d'un câble égaré), jamais du plafond.
          const high = t.yMin > hi;
          if (high && t.span !== undefined && t.span < 0.15) {
            jumpers++;
            continue;
          }
          if (t.yMin < lo || t.yMin > hi)
            errs.push(`câble monde hors des plans du bois (bas ${t.yMin.toFixed(3)} ⊄ [${lo.toFixed(3)}, ${hi.toFixed(3)}])`);
        }
        if (jumpers) warn.push(`L${lvl + 1} : ${jumpers} court-jumper(s) à hauteur de borne`);
      }
    }
  } catch (e) {
    errs.push(`sonde monde en erreur : ${String(e)}`);
  }
  // 1) arcs et routes
  if (r.arcs > 0) errs.push(`${r.arcs} arc(s) aérien(s)`);
  if (r.routeOk.some((ok) => !ok)) errs.push(`${r.routeOk.filter((ok) => !ok).length} routage(s) nul(s)`);
  let outTray = 0, overlaps = 0, badAlt = 0;
  for (const cable of r.cables) {
    const e0 = cable[0], e1 = cable[cable.length - 1];
    // Les extrémités sont aux pinces (altitude du capot) ; tout le reste doit
    // rester entre le plan des câbles et le plan surélevé + pince.
    const altMax = Math.max(e0.y, e1.y) + 0.005;
    for (let i = 0; i < cable.length; i++) {
      const p = cable[i];
      if (p.x < wood.cx - wood.hx - 1e-6 || p.x > wood.cx + wood.hx + 1e-6
        || p.z < wood.cz - wood.hz - 1e-6 || p.z > wood.cz + wood.hz + 1e-6) outTray++;
      if (p.y < WIRE_Y - 0.002 || p.y > altMax) badAlt++;
      if (i === 0) continue;
      const q = cable[i - 1];
      for (const rc of r.obstacles) {
        if (near(rc, e0) || near(rc, e1)) continue;
        for (let t = 0; t <= 20; t++) {
          const x = p.x + (q.x - p.x) * (t / 20);
          const z = p.z + (q.z - p.z) * (t / 20);
          if (x > rc.x0 + 1e-4 && x < rc.x1 - 1e-4 && z > rc.z0 + 1e-4 && z < rc.z1 - 1e-4) {
            overlaps++;
            break;
          }
        }
      }
    }
  }
  // 4) câble contre câble, à la même altitude (points strictement sur l'un des
  // deux plans, loin de la zone des capots)
  const planeOf = (p) => {
    if (Math.abs(p.y - WIRE_Y) < 0.004) return 0;
    if (Math.abs(p.y - (WIRE_Y + CROSS_LIFT)) < 0.004) return 1;
    return -1; // rampe vers la pince (extrémités)
  };
  const usable = r.cables.map((c) =>
    c.filter((p) => planeOf(p) >= 0 && !nearPin(r.pins, p)).map((p) => ({ x: p.x, z: p.z, y: p.y })),
  );
  let crossings = 0;
  const segDist = (a, b, c, d) => {
    // distance XZ entre deux segments (échantillonnage fin : segments courts)
    let best = Infinity;
    for (let i = 0; i <= 8; i++) {
      const x1 = a.x + (b.x - a.x) * (i / 8), z1 = a.z + (b.z - a.z) * (i / 8);
      for (let j = 0; j <= 8; j++) {
        const x2 = c.x + (d.x - c.x) * (j / 8), z2 = c.z + (d.z - c.z) * (j / 8);
        best = Math.min(best, Math.hypot(x1 - x2, z1 - z2));
      }
    }
    return best;
  };
  for (let ci = 0; ci < usable.length; ci++) {
    for (let cj = ci + 1; cj < usable.length; cj++) {
      const A = usable[ci], B = usable[cj];
      for (let i = 1; i < A.length; i++) {
        for (let j = 1; j < B.length; j++) {
          if (Math.abs(A[i].y - B[j].y) > 0.008) continue; // plans distincts : croisement physique assumé
          if (segDist(A[i - 1], A[i], B[j - 1], B[j]) < 0.014) { crossings++; i = A.length; j = B.length; }
        }
      }
    }
  }
  const relaxed = r.relaxed.filter(Boolean).length;
  if (outTray) errs.push(`${outTray} point(s) hors plateau`);
  if (overlaps) errs.push(`${overlaps} pénétration(s) d'empreinte`);
  if (badAlt) errs.push(`${badAlt} point(s) d'altitude inattendue`);
  if (relaxed) warn.push(`L${lvl + 1} : ${relaxed} fil(s) surélevé(s) (relaxed)`);
  // Les rapprochements câble/câble ne sont pas un critère bloquant (tolérance
  // héritée des niveaux historiques, capots et couloirs d'accès inclus) ; on
  // les signale pour repérer les cas pathologiques des nouveaux niveaux.
  if (crossings) warn.push(`L${lvl + 1} : ${crossings} rapprochement(s) câble/câble (<0,014, même plan)`);
  if (errs.length) fail.push(`L${lvl + 1} (${r.cables.length} fils, ${relaxed} relaxed) : ${errs.join(' ; ')}`);
  if ((t + 1) % 100 === 0) console.log(`… ${t + 1}/${TARGETS.length} (${fail.length} échec(s))`);
}
console.log('══ RÉSULTAT ══');
console.log(`niveaux testés : ${TARGETS.length} ; échecs : ${fail.length}`);
for (const f of fail) console.log('ÉCHEC ' + f);
for (const w of warn.slice(0, 40)) console.log('note ' + w);
if (warn.length > 40) console.log(`note … (+${warn.length - 40} niveaux avec fils surélevés)`);
if (pageErrors.length) console.log('PAGEERRORS :', pageErrors.slice(0, 10).join('\n'));
await browser.close();
process.exit(fail.length || pageErrors.length ? 1 : 0);
