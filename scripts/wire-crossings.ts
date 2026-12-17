// Compte les croisements (en vue de dessus) des fils révélés de la scène 3D
// de chaque niveau, puis cherche à les réduire en inversant les bornes des
// composants symétriques (lampes, interrupteurs).
//
// Les fils révélés coulent SOUS le plateau (buildRevealWires, scene3d.ts) :
// leurs couches Y distinctes sont trop minces (0,0038 < 2 × rayon 0,01) pour
// éviter un croisement, donc tout croisement de leurs projections XZ reste
// visible. On reconstruit donc ici exactement les mêmes courbes (mêmes
// positions, mêmes formules), mais en 2D, et on compte les intersections
// propres deux à deux.
//
// Inverser les bornes `a`↔`b` d'une lampe (ou d'un interrupteur) dans les
// `links` d'un niveau NE CHANGE PAS le comportement électrique : la pile est
// la seule borne polarisée, les validations (graphe, solveur, fixtures
// « Économie de fils ») sont symétriques. Seuls les piquages des pinces
// changent de côté — et donc le tracé des fils. La pile n'est JAMAIS inversée.
//
// Recherche : essais exhaustifs des 2^k combinaisons de k composants
// inversables (k ≤ 8 en pratique), critère (croisements, nombre d'inversions)
// — à croisements égaux on garde le moins d'inversions, donc le niveau
// d'origine quand il est déjà optimal.
//
// Exécution :
//   npx vite-node scripts/wire-crossings.ts                (rapport, sans écrire)
//   npx vite-node scripts/wire-crossings.ts l4 l7          (quelques niveaux)
//   npx vite-node scripts/wire-crossings.ts --apply        (réécrit les JSON)
// Après --apply : npx vitest run (fixtures et niveaux doivent rester verts).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CatmullRomCurve3, Vector3 } from 'three';
import { LEVELS } from '../src/levels';
import { parseTerminal } from '../src/game/types';
import type { ComponentDef, LevelDef } from '../src/game/types';

// ————————————————————————————————————————————— géométrie du plateau —————

/**
 * Emplacements sur le plateau : miroir EXACTE de `componentPos` (src/main.ts),
 * en XZ seulement (le Y des fils est traité à part). Dupliqué ici parce que
 * main.ts dépend du DOM et n'est pas importable hors navigateur.
 */
function componentPos(kindIndex: number, kindCount: number, kind: string): { x: number; z: number } {
  const spread = (step: number): number => {
    const s = kindCount > 1 ? Math.min(step, 1.6 / (kindCount - 1)) : step;
    return (kindIndex - (kindCount - 1) / 2) * s;
  };
  if (kind === 'battery') return { x: -0.55, z: -0.34 };
  if (kind === 'switch') return { x: spread(0.68), z: 0.34 };
  return { x: spread(0.56), z: 0.02 };
}

interface TermPoint {
  /** XZ du capot de la borne dans le repère du composant. */
  x: number;
  z: number;
  /** Axe horizontal de sortie du fil : ±X selon le côté du composant. */
  dir: number;
}

/** Borne d'un composante, en coordonnées locales XZ + axe de sortie. */
function terminalLocal(comp: ComponentDef, terminal: string): TermPoint {
  if (comp.kind === 'battery') {
    // (+) toujours à droite, (−) à gauche, quel que soit l'ordre des bornes.
    return terminal === 'pos' ? { x: 0.31, z: 0, dir: 1 } : { x: -0.31, z: 0, dir: -1 };
  }
  const off = comp.kind === 'lamp' ? 0.1 : 0.21;
  return comp.terms.indexOf(terminal) === 0 ? { x: -off, z: 0, dir: -1 } : { x: off, z: 0, dir: 1 };
}

// ——————————————————————————————————————————————————— fils révélés ———————

const WIRE_UNDER_Y = -0.0025; // même constante que scene3d.ts (inutilise en 2D)

interface P2 {
  x: number;
  z: number;
}

/**
 * Polyligne XZ (échantillons de la même Catmull-Rom que le tube 3D) d'un fil,
 * reprise point à point de `buildRevealWires` (scene3d.ts). `i` porte les
 * alternances de couche et de balancement.
 */
function wirePolyline(
  links: [string, string][],
  i: number,
  world: (ref: string) => TermPoint & { cx: number; cz: number },
): P2[] {
  const [a, b] = links[i];
  const ta = world(a);
  const tb = world(b);
  const pa = { x: ta.cx + ta.x + ta.dir * 0.072, z: ta.cz + ta.z };
  const pb = { x: tb.cx + tb.x + tb.dir * 0.072, z: tb.cz + tb.z };
  const dx = pb.x - pa.x;
  const dz = pb.z - pa.z;
  const len = Math.hypot(dx, dz);
  const layerY = WIRE_UNDER_Y - (i % 3) * 0.0038;
  const drop = Math.min(0.14, 0.06 / Math.max(len, 0.001));
  const lerp = (t: number): P2 => ({ x: pa.x + dx * t, z: pa.z + dz * t });
  const dropA = lerp(drop);
  const dropB = lerp(1 - drop);
  const midFlat = { x: (pa.x + pb.x) / 2, z: (pa.z + pb.z) / 2 };
  let latX = -dz;
  let latZ = dx;
  const latLen = Math.hypot(latX, latZ) || 1;
  latX /= latLen;
  latZ /= latLen;
  let outX = midFlat.x;
  let outZ = midFlat.z;
  if (outX * outX + outZ * outZ > 1e-6) {
    const outLen = Math.hypot(outX, outZ);
    outX /= outLen;
    outZ /= outLen;
    if (outX * latX + outZ * latZ < 0) {
      latX = -latX;
      latZ = -latZ;
    }
    latX = outX;
    latZ = outZ;
  }
  const sway = (0.04 + len * 0.11 + (i % 3) * 0.014) * (i % 2 === 0 ? 1 : -1);
  const mid = { x: midFlat.x + latX * sway, z: midFlat.z + latZ * sway };
  const v = (p: P2): Vector3 => new Vector3(p.x, layerY, p.z);
  const curve = new CatmullRomCurve3(
    [pa, dropA, mid, dropB, pb].map(v),
    false,
    'catmullrom',
    0.5,
  );
  return curve.getPoints(40).map((p) => ({ x: p.x, z: p.z }));
}

/** Intersection propre de deux segments (paramètres strictement intérieurs). */
function crosses(a1: P2, a2: P2, b1: P2, b2: P2): boolean {
  const s1x = a2.x - a1.x;
  const s1z = a2.z - a1.z;
  const s2x = b2.x - b1.x;
  const s2z = b2.z - b1.z;
  const denom = s1x * s2z - s1z * s2x;
  if (Math.abs(denom) < 1e-12) return false;
  const qpx = b1.x - a1.x;
  const qpz = b1.z - a1.z;
  const t = (qpx * s2z - qpz * s2x) / denom; // (C−A)∧s2 / (s1∧s2)
  const u = (qpx * s1z - qpz * s1x) / denom; // (C−A)∧s1 / (s1∧s2)
  const E = 1e-6;
  return t > E && t < 1 - E && u > E && u < 1 - E;
}

/** Nombre de croisements deux à deux des fils d'un câblage. */
function countCrossings(
  links: [string, string][],
  world: (ref: string) => TermPoint & { cx: number; cz: number },
): number {
  const polys = links.map((_, i) => wirePolyline(links, i, world));
  let total = 0;
  for (let i = 0; i < polys.length; i++) {
    for (let j = i + 1; j < polys.length; j++) {
      for (let a = 0; a + 1 < polys[i].length; a++) {
        for (let b = 0; b + 1 < polys[j].length; b++) {
          if (crosses(polys[i][a]!, polys[i][a + 1]!, polys[j][b]!, polys[j][b + 1]!)) total++;
        }
      }
    }
  }
  return total;
}

// ————————————————————————————————————————————————— recherche 2^k ————————

/** Composants dont on peut permuter les deux bornes sans rien changer. */
function flippable(level: LevelDef): ComponentDef[] {
  return level.components.filter((c) => c.kind !== 'battery' && c.terms.length === 2);
}

/** Applique un masque d'inversions aux références de bornes d'un câblage. */
function renamedLinks(level: LevelDef, mask: number): [string, string][] {
  const flips = new Map<string, readonly [string, string]>();
  flippable(level).forEach((c, i) => {
    if (mask & (1 << i)) flips.set(c.id, c.terms);
  });
  const rename = (ref: string): string => {
    const { id, terminal } = parseTerminal(ref);
    const terms = flips.get(id);
    if (!terms) return ref;
    return `${id}.${terms[0] === terminal ? terms[1] : terms[0]}`;
  };
  return level.links.map(([a, b]) => [rename(a), rename(b)] as [string, string]);
}

/** Position monde XZ de chaque borne, pour un niveau donné. */
function worldOf(level: LevelDef): (ref: string) => TermPoint & { cx: number; cz: number } {
  const counts = new Map<string, number>();
  for (const c of level.components) counts.set(c.kind, (counts.get(c.kind) ?? 0) + 1);
  const seen = new Map<string, number>();
  const place = new Map<string, { cx: number; cz: number }>();
  for (const c of level.components) {
    const i = seen.get(c.kind) ?? 0;
    seen.set(c.kind, i + 1);
    place.set(c.id, componentPos(i, counts.get(c.kind) ?? 1, c.kind));
  }
  const byId = new Map(level.components.map((c) => [c.id, c]));
  return (ref) => {
    const { id, terminal } = parseTerminal(ref);
    const comp = byId.get(id);
    const pos = comp && place.get(id);
    if (!comp || !pos) throw new Error(`borne inconnue : ${ref}`);
    return { ...terminalLocal(comp, terminal), cx: pos.x, cz: pos.z };
  };
}

interface Best {
  mask: number;
  crossings: number;
}

/** Meilleure combinaison : moins de croisements, puis moins d'inversions. */
function search(level: LevelDef): Best {
  const world = worldOf(level);
  const k = flippable(level).length;
  const rank = (c: number, mask: number): number => c * 1000 + popcount(mask);
  let best: Best = { mask: 0, crossings: countCrossings(renamedLinks(level, 0), world) };
  if (k >= 14) throw new Error(`${level.id} : ${k} composants inversables, énumération impossible`);
  for (let mask = 1; mask < 1 << k; mask++) {
    const crossings = countCrossings(renamedLinks(level, mask), world);
    if (rank(crossings, mask) < rank(best.crossings, best.mask)) best = { mask, crossings };
  }
  return best;
}

function popcount(n: number): number {
  let c = 0;
  for (; n; n >>= 1) c += n & 1;
  return c;
}

// ——————————————————————————————————————————————————————————— rapport ————

const argv = process.argv.slice(2);
const apply = argv.includes('--apply');
const only = argv.filter((a) => !a.startsWith('--'));

let improved = 0;
for (const level of LEVELS) {
  if (only.length > 0 && !only.includes(level.id)) continue;
  const world = worldOf(level);
  const before = countCrossings(level.links.map(([a, b]) => [a, b] as [string, string]), world);
  const best = search(level);
  const tags = flippable(level)
    .filter((_, i) => best.mask & (1 << i))
    .map((c) => c.id);
  const line = `${level.id}: ${before} → ${best.crossings} croisement(s)${tags.length ? ` (inverser ${tags.join(', ')})` : ''}`;
  if (best.mask === 0) {
    // Masque 0 toujours gagnant à croisements égaux : un mask non nul est
    // nécessairement strictement meilleur, sinon il n'aurait pas été retenu.
    console.log(`${line} — déjà optimal`);
    continue;
  }
  improved++;
  console.log(`✚ ${line}`);
  if (!apply) continue;
  // Réécriture minimale du JSON source : on permute les références complètes
  // "ID.terme" dans le texte brut (elles n'apparaissent que dans `links`),
  // ce qui préserve le formatage, l'ordre des liens et tout le reste.
  const file = resolve(import.meta.dirname, `../src/levels/${level.id}.json`);
  let raw = readFileSync(file, 'utf8');
  for (const comp of flippable(level)) {
    if (!(best.mask & (1 << flippable(level).indexOf(comp)))) continue;
    const [t0, t1] = comp.terms;
    const r0 = `"${comp.id}.${t0}"`;
    const r1 = `"${comp.id}.${t1}"`;
    if (!raw.includes(r0) && !raw.includes(r1)) throw new Error(`${level.id} : ${r0}/${r1} absent du JSON`);
    raw = raw.replaceAll(r0, '\u0000').replaceAll(r1, r0).replaceAll('\u0000', r1);
  }
  JSON.parse(raw); // garde-fou : JSON toujours valide
  writeFileSync(file, raw);
}
console.log(apply ? `\n${improved} niveau(x) réécrit(s).` : `\n${improved} niveau(x) améliorable(s).`);
