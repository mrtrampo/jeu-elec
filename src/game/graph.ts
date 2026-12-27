import type { ComponentDef, ComponentKind, LevelDef } from './types';
import { UnionFind } from './unionfind';

// ---------------------------------------------------------------------------
// Schéma tracé par le joueur (grille 2D) ↔ graphe électrique réduit, et
// comparaison topologique par isomorphisme de graphe (ancré sur la pile).
// Deux fils qui partagent un point de grille sont connectés ; deux bornes de
// composants différents posées sur le même point le sont aussi.
// ---------------------------------------------------------------------------

export interface Point {
  x: number;
  y: number;
}

export function ptKey(p: Point): string {
  return `${p.x},${p.y}`;
}

export function samePoint(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export interface PlacedComponent {
  id: string;
  kind: ComponentKind;
  /** case de la grille (centre du symbole) */
  x: number;
  y: number;
  /** rotation par pas de 90° (0 = horizontal) */
  rot: 0 | 1 | 2 | 3;
}

/** Segment de fil rectiligne (les chemins en L/Z sont stockés en plusieurs segments). */
export interface Wire {
  a: Point;
  b: Point;
}

export interface Schematic {
  components: PlacedComponent[];
  wires: Wire[];
}

/** Points de grille des deux bornes d'un composant posé. */
export function componentTerminals(c: PlacedComponent): { a: Point; b: Point } {
  const vertical = c.rot === 1 || c.rot === 3;
  return vertical
    ? { a: { x: c.x, y: c.y - 1 }, b: { x: c.x, y: c.y + 1 } }
    : { a: { x: c.x - 1, y: c.y }, b: { x: c.x + 1, y: c.y } };
}

/** Toutes les cases traversées par un segment droit (hors extrémités). */
export function segmentInterior(a: Point, b: Point): Point[] {
  const out: Point[] = [];
  if (a.x === b.x) {
    const [lo, hi] = a.y < b.y ? [a.y, b.y] : [b.y, a.y];
    for (let y = lo + 1; y < hi; y++) out.push({ x: a.x, y });
  } else if (a.y === b.y) {
    const [lo, hi] = a.x < b.x ? [a.x, b.x] : [b.x, a.x];
    for (let x = lo + 1; x < hi; x++) out.push({ x, y: a.y });
  }
  return out;
}

/** Segments unitaires de tous les fils (pour la connectivité et l'occupation). */
export function wireUnitSegments(s: Schematic): [Point, Point][] {
  const segs: [Point, Point][] = [];
  for (const w of s.wires) {
    if (samePoint(w.a, w.b)) continue;
    const dx = Math.sign(w.b.x - w.a.x);
    const dy = Math.sign(w.b.y - w.a.y);
    if (dx !== 0 && dy !== 0) continue; // hors grille : ignoré
    let p = { ...w.a };
    while (!samePoint(p, w.b)) {
      const q = { x: p.x + dx, y: p.y + dy };
      segs.push([p, q]);
      p = q;
    }
  }
  return segs;
}

// ---------------------------------------------------------------------------
// Graphes
// ---------------------------------------------------------------------------

export interface Edge {
  u: number;
  v: number;
  /**
   * Nature de l'élément (« lamp », « switch », « battery ») ou, après
   * réduction de série, multisette triée d'éléments bout à bout
   * (par ex. « lamp+switch ») : l'ordre dans la chaîne est oublié.
   */
  kind: string;
}

export interface NetGraph {
  nodeCount: number;
  edges: Edge[];
  /** Les deux nœuds aux bornes de la pile (ancre de l'isomorphisme). */
  batteryNodes: [number, number];
}

export function componentCounts(s: Schematic): Record<ComponentKind, number> {
  const counts: Record<ComponentKind, number> = { battery: 0, switch: 0, lamp: 0 };
  for (const c of s.components) counts[c.kind]++;
  return counts;
}

/**
 * Construit le graphe réduit d'un schéma : chaque composant est une arête ;
 * les nœuds sont les classes de points reliés par des fils. Une borne posée
 * sur le même point qu'une autre borne (ou un nœud de fil) appartient
 * d'office à la même classe — pas besoin de fil pour les relier.
 */
export function schematicToNetGraph(s: Schematic): NetGraph {
  const uf = new UnionFind();
  // Clé par indice de position, non par id : les schémas sauvegardés par les
  // premières versions pouvaient contenir des id en double (deux lampes « L1 »),
  // ce qui faisait fusionner leurs bornes dans la validation.
  const touch = new Map<number, [string, string]>(); // indice → clés des 2 bornes
  s.components.forEach((c, i) => {
    const t = componentTerminals(c);
    const ka = `c${i}:a`;
    const kb = `c${i}:b`;
    uf.add(ka);
    uf.add(kb);
    // ancrage géométrique : la clé de la borne est fusionnée avec le point
    uf.add(ptKey(t.a));
    uf.union(ka, ptKey(t.a));
    uf.add(ptKey(t.b));
    uf.union(kb, ptKey(t.b));
    touch.set(i, [ka, kb]);
  });
  for (const [p, q] of wireUnitSegments(s)) {
    uf.add(ptKey(p));
    uf.add(ptKey(q));
    uf.union(ptKey(p), ptKey(q));
  }

  const nodeOf = new Map<string, number>();
  const nodeId = (key: string): number => {
    const root = uf.find(key);
    let id = nodeOf.get(root);
    if (id === undefined) {
      id = nodeOf.size;
      nodeOf.set(root, id);
    }
    return id;
  };
  const edges: Edge[] = [];
  let batteryNodes: [number, number] = [-1, -1];
  s.components.forEach((c, i) => {
    const [ka, kb] = touch.get(i)!;
    const u = nodeId(ka);
    const v = nodeId(kb);
    edges.push({ u, v, kind: c.kind });
    if (c.kind === 'battery') batteryNodes = [u, v];
  });
  return { nodeCount: nodeOf.size, edges, batteryNodes };
}

/** Graphe cible du niveau (le câblage caché est la solution). */
export function levelToNetGraph(level: LevelDef): NetGraph {
  const uf = new UnionFind();
  const touch = new Map<string, [string, string]>();
  for (const c of level.components) {
    const [ta, tb] = c.terms;
    const ka = `${c.id}.${ta}`;
    const kb = `${c.id}.${tb}`;
    uf.add(ka);
    uf.add(kb);
    touch.set(c.id, [ka, kb]);
  }
  for (const [a, b] of level.links) {
    uf.add(a);
    uf.add(b);
    uf.union(a, b);
  }
  const nodeOf = new Map<string, number>();
  const nodeId = (key: string): number => {
    const root = uf.find(key);
    let id = nodeOf.get(root);
    if (id === undefined) {
      id = nodeOf.size;
      nodeOf.set(root, id);
    }
    return id;
  };
  const edges: Edge[] = [];
  let batteryNodes: [number, number] = [-1, -1];
  for (const c of level.components) {
    const [ka, kb] = touch.get(c.id)!;
    const u = nodeId(ka);
    const v = nodeId(kb);
    edges.push({ u, v, kind: c.kind });
    if (c.kind === 'battery') batteryNodes = [u, v];
  }
  return { nodeCount: nodeOf.size, edges, batteryNodes };
}

/**
 * Ordre de tracé de la révélation 3D, en **groupes simultanés** : les fils
 * d'un même groupe se dessinent ensembles (même départ, même fin) — ce sont
 * les branches d'une même dérivation — et les groupes se suivent l'un après
 * l'autre, dans l'ordre où le courant remonte le circuit depuis la pile.
 *
 * Profondeur d'une borne = nombre de pièces traversées depuis la première
 * borne de la pile, les fils pesant 0 (une borne reliée par fil est au même
 * étage) et les autres pièces pesant 1. Un fil appartient à l'étage de ses
 * bornes ; deux fils au même étage sont exactement les dérivations jumelles
 * (deux lampes en parallèle : leurs deux fils d'aller partagent un étage,
 * leurs deux fils de retour aussi). Les fils que la pile n'atteint pas
 * (boucle isolée) forment le dernier groupe. Sans pile, tout est un seul
 * groupe.
 *
 * Renvoie des indices de `links`, groupes en ordre de tracé croissant.
 */
export function revealGroups(
  components: readonly ComponentDef[],
  links: readonly [string, string][],
): number[][] {
  if (links.length === 0) return [];
  const battery = components.find((c) => c.kind === 'battery');
  if (!battery) return [links.map((_, i) => i)];
  // Grappe 0-1 : fils = 0, pièces (hors pile) = 1 ; on ne traverse jamais la
  // pile — c'est depuis sa première borne que le tracé part.
  const adj = new Map<string, { to: string; w: number }[]>();
  const addEdge = (u: string, v: string, w: number): void => {
    const list = adj.get(u) ?? [];
    list.push({ to: v, w });
    adj.set(u, list);
  };
  for (const c of components) {
    if (c.kind === 'battery') continue;
    const a = `${c.id}.${c.terms[0]}`;
    const b = `${c.id}.${c.terms[1]}`;
    addEdge(a, b, 1);
    addEdge(b, a, 1);
  }
  for (const [a, b] of links) {
    addEdge(a, b, 0);
    addEdge(b, a, 0);
  }
  const dist = new Map<string, number>();
  const start = `${battery.id}.${battery.terms[0]}`;
  dist.set(start, 0);
  // File 0-1 (Dijkstra dégénéré) : les graphes de niveaux sont minuscules.
  const deque: string[] = [start];
  while (deque.length > 0) {
    const u = deque.shift()!;
    const du = dist.get(u)!;
    for (const { to, w } of adj.get(u) ?? []) {
      const v = du + w;
      if (v < (dist.get(to) ?? Infinity)) {
        dist.set(to, v);
        if (w === 0) deque.unshift(to);
        else deque.push(to);
      }
    }
  }
  const byLayer = new Map<number, number[]>();
  links.forEach((link, i) => {
    // Les deux bouts d'un fil sont au même étage (le fil pèse 0) ; au pire
    // d'un seul côté accessible, on retient celui-là.
    const d = Math.min(dist.get(link[0]) ?? Infinity, dist.get(link[1]) ?? Infinity);
    const list = byLayer.get(d) ?? [];
    list.push(i);
    byLayer.set(d, list);
  });
  return [...byLayer.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([, idx]) => idx);
}

/** Bornes « libres » : ni fil, ni autre borne posée sur le même point. */
export function freeTerminalKeys(s: Schematic): Set<string> {
  const wired = new Set<string>();
  for (const [p, q] of wireUnitSegments(s)) {
    wired.add(ptKey(p));
    wired.add(ptKey(q));
  }
  const atPoint = new Map<string, number>();
  for (const c of s.components) {
    const t = componentTerminals(c);
    for (const p of [t.a, t.b]) atPoint.set(ptKey(p), (atPoint.get(ptKey(p)) ?? 0) + 1);
  }
  const free = new Set<string>();
  for (const c of s.components) {
    const t = componentTerminals(c);
    for (const [which, p] of [
      ['a', t.a],
      ['b', t.b],
    ] as const) {
      const k = ptKey(p);
      const touched = wired.has(k) || (atPoint.get(k) ?? 0) > 1; // borne voisine = connexion
      if (!touched) free.add(`${c.id}:${which}`);
    }
  }
  return free;
}

// ---------------------------------------------------------------------------
// Isomorphisme (petits graphes : raffinement de couleurs + backtracking)
// ---------------------------------------------------------------------------

type Adj = Map<number, Map<number, string[]>>;

function adjacency(g: NetGraph): Adj {
  const adj: Adj = new Map();
  const add = (u: number, v: number, kind: string): void => {
    if (!adj.has(u)) adj.set(u, new Map());
    const lst = adj.get(u)!.get(v) ?? [];
    lst.push(kind);
    adj.get(u)!.set(v, lst);
  };
  for (const e of g.edges) {
    add(e.u, e.v, e.kind);
    add(e.v, e.u, e.kind);
  }
  return adj;
}

function signature(adj: Adj): Map<number, string> {
  const sig = new Map<number, string>();
  for (const [u, nb] of adj) {
    let deg = 0;
    const kinds: string[] = [];
    for (const [, lst] of nb) {
      deg += lst.length;
      kinds.push(...lst);
    }
    kinds.sort();
    sig.set(u, `${deg}|${kinds.join(',')}`);
  }
  return sig;
}

/**
 * Réduction de série : un nœud où ne aboutent que deux éléments est un
 * simple passage — le courant les traverse dans un sens puis l'autre, peu
 * importe l'ordre. On le supprime et on remplace les deux éléments par un
 * seul libellé = multisette triée des éléments de la chaîne. Les deux nœuds
 * de la pile sont conservés (ancres). Ainsi, deux façon de dessiner la même
 * boucle série (interrupteurs joints ou séparés par une lampe…) deviennent
 * graphes identiques, tandis que série et dérivation restent distinctes
 * (une dérivation a un nœud de degré ≥ 3, jamais réduit).
 */
function reduceSeries(g: NetGraph): NetGraph {
  let edges = g.edges.map((e) => ({ ...e }));
  const [a1, a2] = g.batteryNodes;
  const suppressed = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (let n = 0; n < g.nodeCount; n++) {
      if (suppressed.has(n) || n === a1 || n === a2) continue;
      const inc = edges.filter((e) => e.u === n || e.v === n);
      if (inc.length !== 2) continue;
      const e1 = inc[0]!;
      const e2 = inc[1]!;
      if (e1.u === e1.v || e2.u === e2.v) continue; // boucle accrochée : on n'y touche pas
      const u = e1.u === n ? e1.v : e1.u;
      const v = e2.u === n ? e2.v : e2.u;
      const kinds = [...e1.kind.split('+'), ...e2.kind.split('+')].sort();
      edges = edges.filter((e) => e !== e1 && e !== e2);
      edges.push({ u, v, kind: kinds.join('+') });
      suppressed.add(n);
      changed = true;
      break;
    }
  }
  const idOf = new Map<number, number>();
  const keep = (n: number): number => {
    let id = idOf.get(n);
    if (id === undefined) {
      id = idOf.size;
      idOf.set(n, id);
    }
    return id;
  };
  const kept = edges.map((e) => ({ u: keep(e.u), v: keep(e.v), kind: e.kind }));
  const reduced: NetGraph = {
    nodeCount: idOf.size,
    edges: kept,
    batteryNodes: [keep(a1), keep(a2)],
  };
  return reduced;
}

function multisetOf<T>(items: T[]): Map<T, number> {
  const m = new Map<T, number>();
  for (const i of items) m.set(i, (m.get(i) ?? 0) + 1);
  return m;
}

function sameMultiset<T>(a: Map<T, number>, b: Map<T, number>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

/**
 * Comparaison topologique : réduction de série des deux graphes puis
 * isomorphisme ancré sur la pile (les deux nœuds de la pile correspondent,
 * dans l'un ou l'autre sens). L'ordre des éléments en série est donc ignoré,
 * la topologie (série vs dérivation) ne l'est pas.
 */
export function sameTopology(player: NetGraph, target: NetGraph): boolean {
  if (player.batteryNodes.some((n) => n < 0) || target.batteryNodes.some((n) => n < 0)) {
    return false;
  }
  const p = reduceSeries(player);
  const t = reduceSeries(target);
  if (p.nodeCount !== t.nodeCount || p.edges.length !== t.edges.length) {
    return false;
  }
  const adjP = adjacency(p);
  const adjT = adjacency(t);
  const sigP = signature(adjP);
  const sigT = signature(adjT);
  if (!sameMultiset(multisetOf([...sigP.values()]), multisetOf([...sigT.values()]))) {
    return false;
  }

  const nodesT = [...sigT.keys()].sort((a, b) => {
    const da = adjT.get(a)?.size ?? 0;
    const db = adjT.get(b)?.size ?? 0;
    return db - da;
  });

  for (const flip of [false, true]) {
    const map = new Map<number, number>();
    const used = new Set<number>();
    map.set(t.batteryNodes[0], p.batteryNodes[flip ? 1 : 0]);
    map.set(t.batteryNodes[1], p.batteryNodes[flip ? 0 : 1]);
    used.add(p.batteryNodes[flip ? 1 : 0]);
    used.add(p.batteryNodes[flip ? 0 : 1]);
    if (backtrack(0, nodesT, map, used, adjP, adjT, sigP, sigT)) return true;
  }
  return false;
}

function backtrack(
  i: number,
  nodesT: number[],
  map: Map<number, number>,
  used: Set<number>,
  adjP: Adj,
  adjT: Adj,
  sigP: Map<number, string>,
  sigT: Map<number, string>,
): boolean {
  while (i < nodesT.length && map.has(nodesT[i]!)) i++;
  if (i === nodesT.length) return map.size === adjT.size;
  const v = nodesT[i]!;
  for (const [u] of adjP) {
    if (used.has(u)) continue;
    if (sigT.get(v) !== sigP.get(u)) continue;
    // cohérence avec les voisins déjà mappés (multiset d'arêtes par paire)
    let ok = true;
    for (const [w, edgesW] of adjT.get(v) ?? []) {
      const wMapped = map.get(w);
      if (wMapped === undefined) continue;
      const want = edgesW.slice().sort();
      const have = (adjP.get(u)?.get(wMapped) ?? []).slice().sort();
      if (JSON.stringify(want) !== JSON.stringify(have)) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    map.set(v, u);
    used.add(u);
    if (backtrack(i + 1, nodesT, map, used, adjP, adjT, sigP, sigT)) return true;
    map.delete(v);
    used.delete(u);
  }
  return false;
}


