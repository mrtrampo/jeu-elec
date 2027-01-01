/**
 * Système de récompenses et normes de schéma — logique pure, testable sans DOM.
 *
 * Récompenses (le badge est acquis au premier succès qui le remplit ; les
 * critères portent sur l'AUTONOMIE de l'élève, jamais sur la difficulté du
 * niveau ; le bouton « Recommencer » n'enlève jamais une récompense, cf. la
 * fusion par union dans `mergeRewards`) :
 * - « Réussi » (success)      : schéma validé ;
 * - « Sans aide » (no-help)   : validé sans avoir consulté d'indice pendant l'essai ;
 * - « Économie de fils » (wire) : longueur totale de fil ≤ objectif du niveau
 *   (longueur = segments-unités de la grille ; objectif calculé hors ligne,
 *   toujours atteignable ; bonus purement récréatif) ;
 * - « Aux normes » (norms)    : tracé sans faute normative, sans critère de
 *   longueur.
 *
 * Normes vérifiées (repères CEI/IEC de dessin de schémas — cf. docs/recherche.md) :
 * - pas de superposition : deux segments ne partagent plus d'un point de
 *   grille (déjà interdit à l'édition, revérifié ici) ;
 * - pas de segment superflu : retirer n'importe quelle arête-unité doit
 *   changer la connectivité (tracé minimal, pas de cycle de fils) ;
 * - pas de bout de fil qui pend : toute extrémité de fil est une borne — un
 *   fil oublié en l'air ne porte aucun courant, il est invisible du solveur
 *   mais reste une faute de dessin classique ;
 * - pas de coude inutile : entre deux points notables (borne ou jonction),
 *   le tracé ne doit pas compter plus de coudes que le MINIMUM possible avec
 *   les obstacles en place. Sur la grille, tous les cheminements entre deux
 *   points ont la même longueur (distance de Manhattan) : l'escalier est donc
 *   invisible du badge « Économie de fils » — le nombre de coudes est la
 *   seule mesure de la propreté du tracé que les autres badges ne voient pas.
 *   Le routage automatique du jeu (`findPath` dans board.ts) est lui-même
 *   minimal en coudes : cette règle ne peut jamais incriminer un fil que le
 *   jeu a tracé tout seul, uniquement des chaînons posés par le joueur.
 *
 * Règle écartée — les croisements : sur la grille du jeu, deux fils qui
 * partagent un point de grille sont CONNECTÉS (règle moteur, documentée). Un
 * croisement non connecté ne peut donc pas être dessiné, et une croix à
 * 4 branches est un bus licite (ex. quatre lampes en parallèle sur une borne
 * de pile) : la signaler serait une faute du jeu, pas du joueur.
 * Jonction à ≥3 branches : la grille impose le point de jonction, règle
 * toujours satisfaite. Terminaux tous reliés : redondant avec la validation.
 */
import { componentTerminals } from './graph';
import type { Schematic } from './graph';
import type { LevelDef } from './types';

export type NormViolation = 'overlap' | 'extra-segment' | 'loose-end' | 'needless-corner';

const key = (x: number, y: number): string => `${x},${y}`;

/**
 * Longueur totale des fils, en segments-unités de la grille (chaque arête
 * unité n'est comptée qu'une fois : deux fils superposés ne « consomment »
 * pas deux fois de fil — la superposition est de toute façon interdite).
 */
export function wireLength(s: Schematic): number {
  return unitEdges(s).size;
}

type Seg = { a: { x: number; y: number }; b: { x: number; y: number } };

/** Ensemble des points de grille parcourus par un segment (axe aligné). */
function unitPoints(seg: Seg): string[] {
  const { x, y } = seg.a;
  const dx = Math.sign(seg.b.x - x);
  const dy = Math.sign(seg.b.y - y);
  const n = Math.abs(seg.b.x - x) + Math.abs(seg.b.y - y);
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) pts.push(key(x + i * dx, y + i * dy));
  return pts;
}

/** Paires de segments qui se superposent (partagent plus d'un point). */
export function overlappingPairs(s: Schematic): [number, number][] {
  // nb de points partagés par paire de fils ; un seul point partagé est une
  // jonction licite (bout à bout, coude, T, croix), deux ou plus est une
  // superposition.
  const shared = new Map<string, number>();
  const pointMap = new Map<string, Set<number>>();
  s.wires.forEach((w, wi) => {
    const pts = new Set(unitPoints(w));
    for (const p of pts) {
      let set = pointMap.get(p);
      if (!set) pointMap.set(p, (set = new Set()));
      set.add(wi);
    }
  });
  for (const set of pointMap.values()) {
    if (set.size < 2) continue;
    const arr = [...set].sort((i, j) => i - j);
    for (let i = 0; i < arr.length; i++)
      for (let j = i + 1; j < arr.length; j++) {
        const k = `${arr[i]}|${arr[j]}`;
        shared.set(k, (shared.get(k) ?? 0) + 1);
      }
  }
  return [...shared]
    .filter(([, n]) => n >= 2)
    .map(([k]) => k.split('|').map(Number) as [number, number]);
}

/** Toutes les arêtes-unités du tracé, sous la forme `point~voisin` triés. */
function unitEdges(s: Schematic): Set<string> {
  const edges = new Set<string>();
  for (const w of s.wires) {
    const pts = unitPoints(w);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      edges.add(a < b ? `${a}~${b}` : `${b}~${a}`);
    }
  }
  return edges;
}

/** Vrai si un chemin existe entre a et b dans le graphe des arêtes sauf `skip`. */
function pathExists(edges: Set<string>, a: string, b: string, skip: string): boolean {
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    if (e === skip) continue;
    const [u, v] = e.split('~');
    if (!adj.has(u)) adj.set(u, []);
    if (!adj.has(v)) adj.set(v, []);
    adj.get(u)!.push(v);
    adj.get(v)!.push(u);
  }
  const seen = new Set<string>([a]);
  const stack = [a];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === b) return true;
    for (const n of adj.get(cur) ?? []) {
      if (seen.has(n)) continue;
      seen.add(n);
      stack.push(n);
    }
  }
  return false;
}

/**
 * Segment superflu : au moins une arête-unité dont les deux extrémités restent
 * reliées par un autre chemin (cycle dans le graphe des fils seuls). Un arc
 * fermé = un fil de trop : le retirer ne change aucun branchement.
 */
export function hasExtraSegment(s: Schematic): boolean {
  const edges = unitEdges(s);
  for (const e of edges) {
    const [a, b] = e.split('~');
    if (pathExists(edges, a!, b!, e)) return true;
  }
  return false;
}

// --- bouts qui pendent et coudes inutiles -------------------------------------------

const parsePt = (k: string): { x: number; y: number } => {
  const [x, y] = k.split(',').map(Number);
  return { x: x!, y: y! };
};

/** Voisins de chaque point de grille dans le graphe des fils seuls. */
function wireAdjacency(s: Schematic): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>();
  const link = (p: string, q: string): void => {
    let set = adj.get(p);
    if (!set) adj.set(p, (set = new Set()));
    set.add(q);
  };
  for (const e of unitEdges(s)) {
    const [a, b] = e.split('~');
    link(a!, b!);
    link(b!, a!);
  }
  return adj;
}

/** Points de grille qui sont des bornes de composant. */
function terminalKeys(s: Schematic): Set<string> {
  const out = new Set<string>();
  for (const c of s.components) {
    const t = componentTerminals(c);
    out.add(key(t.a.x, t.a.y));
    out.add(key(t.b.x, t.b.y));
  }
  return out;
}

/**
 * Extrémités de fil qui ne sont aucune borne : le courant n'y va pas, le
 * solveur ne les voit pas, la validation les ignore — mais « un fil qui pend
 * au milieu de la planche » est une faute de dessin bien réelle.
 */
export function looseEndKeys(s: Schematic): string[] {
  const adj = wireAdjacency(s);
  const terms = terminalKeys(s);
  const out: string[] = [];
  for (const [p, nbs] of adj) if (nbs.size === 1 && !terms.has(p)) out.push(p);
  return out;
}

/** Cases des composants (ancre + deux bornes) : obstacles au routage, comme le plateau. */
function componentCells(s: Schematic): Set<string> {
  const out = new Set<string>();
  for (const c of s.components) {
    out.add(key(c.x, c.y));
    const t = componentTerminals(c);
    out.add(key(t.a.x, t.a.y));
    out.add(key(t.b.x, t.b.y));
  }
  return out;
}

/**
 * Chaîne maximale de fils entre deux points notables — borne ou jonction
 * (point de degré ≠ 2). Les points de degré 2 intermédiaires sont le tracé
 * lui-même, ses coudes compris.
 */
function wireChains(s: Schematic): string[][] {
  const adj = wireAdjacency(s);
  const terms = terminalKeys(s);
  const isKey = (p: string): boolean => terms.has(p) || (adj.get(p)?.size ?? 0) !== 2;
  const edgeKey = (a: string, b: string): string => (a < b ? `${a}~${b}` : `${b}~${a}`);
  const used = new Set<string>();
  const chains: string[][] = [];
  for (const start of adj.keys()) {
    if (!isKey(start)) continue;
    for (const first of adj.get(start) ?? []) {
      if (used.has(edgeKey(start, first))) continue;
      const pts = [start, first];
      used.add(edgeKey(start, first));
      let cur = first;
      while (!isKey(cur)) {
        const prevPt = pts[pts.length - 2]!;
        let nxt: string | undefined;
        for (const q of adj.get(cur) ?? []) if (q !== prevPt) nxt = q;
        if (nxt === undefined || used.has(edgeKey(cur, nxt))) break;
        used.add(edgeKey(cur, nxt));
        pts.push(nxt);
        cur = nxt;
      }
      chains.push(pts);
    }
  }
  return chains;
}

/** Nombre de changements de direction (coudes) le long d'une suite de pas unité. */
function countCorners(pts: string[]): number {
  let n = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = parsePt(pts[i - 1]!);
    const b = parsePt(pts[i]!);
    const c = parsePt(pts[i + 1]!);
    if (c.x - b.x !== b.x - a.x || c.y - b.y !== b.y - a.y) n++;
  }
  return n;
}

// Coût encodé « coudes × BIG + longueur » : BIG dépasse toute longueur de
// chemin simple sur la grille, donc minimiser ce coût = minimiser les coudes,
// puis la longueur à coudes égaux.
const CORNER_COST = 10000;

/**
 * Plus petit nombre de coudes d'un chemin à angles droits rejoignant `from` à
 * `to` : Dijkstra lexicographique (coudes, longueur) sur l'état
 * (point, direction d'arrivée). `own` (les points de la chaîne comparée) est
 * toujours franchissable — le tracé actuel est donc toujours une solution
 * admissible et le retour ne peut jamais dépasser le nombre de coudes actuel ;
 * `blocked` (composants et autres fils) est infranchissable, comme au plateau.
 * `null` si aucun chemin — ne peut arriver que si la chaîne est coupée.
 */
function minCorners(
  from: { x: number; y: number },
  to: { x: number; y: number },
  own: Set<string>,
  blocked: Set<string>,
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): number | null {
  const allowed = (p: { x: number; y: number }): boolean =>
    (p.x === from.x && p.y === from.y) ||
    (p.x === to.x && p.y === to.y) ||
    own.has(key(p.x, p.y)) ||
    (p.x >= bounds.minX &&
      p.x <= bounds.maxX &&
      p.y >= bounds.minY &&
      p.y <= bounds.maxY &&
      !blocked.has(key(p.x, p.y)));
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const skey = (p: { x: number; y: number }, d: number): string => `${p.x},${p.y},${d}`;
  const dist = new Map<string, number>();
  const seen = new Set<string>();
  for (let d = 0; d < 4; d++) dist.set(skey(from, d), 0);
  for (;;) {
    let bestK: string | null = null;
    let bestV = Infinity;
    for (const [k, v] of dist) {
      if (v < bestV && !seen.has(k)) {
        bestV = v;
        bestK = k;
      }
    }
    if (bestK === null) return null;
    if (bestK.startsWith(`${to.x},${to.y},`)) return Math.floor(bestV / CORNER_COST);
    seen.add(bestK);
    const [x, y, d] = bestK.split(',').map(Number);
    for (let nd = 0; nd < 4; nd++) {
      if (nd === (d! ^ 1)) continue; // on ne repart jamais en arrière
      const np = { x: x! + dirs[nd]![0], y: y! + dirs[nd]![1] };
      if (!allowed(np)) continue;
      const nk = skey(np, nd);
      if (seen.has(nk)) continue;
      const nv = bestV + (nd === d ? 0 : CORNER_COST) + 1;
      if ((dist.get(nk) ?? Infinity) > nv) dist.set(nk, nv);
    }
  }
}

/**
 * Chaînes dont le tracé compte plus de coudes que le strict nécessaire :
 * l'escalier est une faute seulement si un tracé moins coudé passait avec les
 * composants et les autres fils EN PLACE — un détour forcé n'est jamais puni.
 */
export function needlessCornerChains(s: Schematic): string[][] {
  if (s.wires.length === 0) return [];
  const compCells = componentCells(s);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const grow = (x: number, y: number): void => {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  };
  const allWirePts = new Set<string>();
  for (const w of s.wires)
    for (const p of unitPoints(w)) {
      allWirePts.add(p);
      const { x, y } = parsePt(p);
      grow(x, y);
    }
  for (const c of s.components) {
    grow(c.x, c.y);
    const t = componentTerminals(c);
    grow(t.a.x, t.a.y);
    grow(t.b.x, t.b.y);
  }
  // Marge d'un corridor autour du contenu : c'est exactement ce que le
  // routage du plateau a le droit d'emprunter au-delà des pièces.
  const bounds = { minX: minX - 1, maxX: maxX + 1, minY: minY - 1, maxY: maxY + 1 };
  const bad: string[][] = [];
  for (const pts of wireChains(s)) {
    const corners = countCorners(pts);
    if (corners === 0) continue;
    const own = new Set(pts);
    const blocked = new Set<string>(compCells);
    for (const p of allWirePts) if (!own.has(p)) blocked.add(p);
    const min = minCorners(parsePt(pts[0]!), parsePt(pts[pts.length - 1]!), own, blocked, bounds);
    if (min !== null && corners > min) bad.push(pts);
  }
  return bad;
}

export interface NormReport {
  violations: NormViolation[];
  overlaps: [number, number][];
}

/** Rapport normatif complet d'un schéma. */
export function checkNorms(s: Schematic): NormReport {
  const violations: NormViolation[] = [];
  const overlaps = overlappingPairs(s);
  if (overlaps.length > 0) violations.push('overlap');
  if (hasExtraSegment(s)) violations.push('extra-segment');
  if (looseEndKeys(s).length > 0) violations.push('loose-end');
  if (needlessCornerChains(s).length > 0) violations.push('needless-corner');
  return { violations, overlaps };
}

/** Vrai si le schéma est conforme aux normes applicables. */
export function meetsNorms(s: Schematic): boolean {
  return checkNorms(s).violations.length === 0;
}

export type RewardKey = 'success' | 'no-help' | 'wire' | 'norms';

export interface RewardContext {
  validated: boolean;
  /** Un indice a été consulté pendant cet essai. */
  aidUsed: boolean;
  /** Objectif « Économie de fils » du niveau (absent = pas de badge possible). */
  wireTarget?: number;
}

/** Évalue les récompenses au moment du succès (« Réussi » requise pour les autres). */
export function evaluateRewards(s: Schematic, ctx: RewardContext): Set<RewardKey> {
  const earned = new Set<RewardKey>();
  if (!ctx.validated) return earned;
  earned.add('success');
  if (!ctx.aidUsed) earned.add('no-help');
  if (ctx.wireTarget !== undefined && wireLength(s) <= ctx.wireTarget) earned.add('wire');
  if (meetsNorms(s)) earned.add('norms');
  return earned;
}

export type StoredRewards = Partial<Record<RewardKey, boolean>>;

/**
 * Fusion « acquisition définitive » (union) : recommande au recommencement —
 * une récompense obtenue une fois reste acquise (motivation de maîtrise).
 */
export function mergeRewards(old: StoredRewards, fresh: Iterable<RewardKey>): StoredRewards {
  const merged: StoredRewards = { ...old };
  for (const k of fresh) merged[k] = true;
  return merged;
}

/** Nombre total d'ampoules/badges acquis (pour le compteur du HUD). */
export function rewardCount(all: Iterable<StoredRewards>): number {
  let n = 0;
  for (const r of all) for (const k of Object.keys(r) as RewardKey[]) if (r[k]) n += 1;
  return n;
}

/** Spécification d'une récompense de niveau : critère affiché dans le HUD,
 *  la grille des niveaux et la modale de résultat. */
export interface RewardSpec {
  key: RewardKey;
  icon: 'bulb' | 'medal';
  label: string;
  /** Critère, affiché tant que la récompense n'est pas obtenue. */
  criterion: string;
}

/** Noms courts des récompenses, affichés dans le HUD, la grille et la modale. */
export const REWARD_NAMES: Record<RewardKey, string> = {
  success: 'Ampoule « Réussi »',
  'no-help': 'Ampoule « Sans aide »',
  wire: 'Badge « Économie de fils »',
  norms: 'Badge « Aux normes »',
};

/**
 * Récompenses du niveau : quatre emplacements toujours visibles dans le
 * panneau (critères annoncés à l'avance, état vide neutre — jamais rouge).
 * Logique pure : le badge « Économie de fils » n'apparaît que si le niveau
 * porte un objectif de fil.
 */
export function rewardSpecs(level: LevelDef): RewardSpec[] {
  const specs: RewardSpec[] = [
    { key: 'success', icon: 'bulb', label: 'Réussi', criterion: 'Ampoule : trouve le bon schéma.' },
    {
      key: 'no-help',
      icon: 'bulb',
      label: 'Sans aide',
      criterion: 'Ampoule : réussis sans ouvrir d’indice.',
    },
  ];
  if (level.wireTarget !== undefined) {
    const t = level.wireTarget;
    // Objectif « 0 fil » atteignable (bornes qui se touchent) : le critère
    // s'écrit en positif, sinon le badge annoncerait « au plus 0 » bizarrement.
    const zero = t <= 0;
    specs.push({
      key: 'wire',
      icon: 'medal',
      label: zero ? 'Fils = 0' : `Fils ≤ ${t}`,
      criterion: zero
        ? 'Badge : termine sans poser le moindre carreau de fil — toutes les bornes doivent se toucher. Astuce : fais coïncider tes traits avec ceux du copain invisible.'
        : `Badge : termine avec au plus ${t} carreau${t > 1 ? 'x' : ''} de fil. Astuce : fais coïncider tes traits avec ceux du copain invisible.`,
    });
  }
  specs.push({
    key: 'norms',
    icon: 'medal',
    label: 'Aux normes',
    criterion:
      'Badge : un tracé sans faute — pas de superposition, pas de segment en trop, aucun bout de fil qui pend, aucun coude évitable. La longueur ne compte pas.',
  });
  return specs;
}
