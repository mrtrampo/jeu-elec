// Bibliothèque d'énumération EXHAUSTIVE des circuits distincts (à la topologie
// du jeu près : réduction de série + isomorphisme ancré pile, cf.
// src/game/graph.ts) réalisables avec 1 pile, 1 à 4 lampes et 0 à 2
// interrupteurs, câblage complet inclus (court-circuit par interrupteur =
// simple arête parallèle entre les bornes de la pile).
//
// Utilisée par scripts/enum-topologies.ts (rapport de couverture) et
// scripts/gen-levels.ts (génération des nouveaux niveaux). Les deux partagent
// DONC exactement la même équivalence et la même sélection de candidats.
import { levelToNetGraph, sameTopology } from '../src/game/graph';
import { simulate } from '../src/game/solver';
import { detectStrategies, complexityBreakdown } from '../src/game/progression';
import type { ComponentDef, LevelDef } from '../src/game/types';

export type Kind = 'battery' | 'lamp' | 'switch';

export interface RawEdge {
  u: number;
  v: number;
  kind: Kind;
}

export interface ClassInfo {
  key: string;
  nL: number;
  mS: number;
  nodeCount: number;
  edges: RawEdge[];
  level: LevelDef;
  strategies: ReturnType<typeof detectStrategies>;
  score: number;
  sp: boolean;
  quality: Quality;
  behavior: string;
  coveredBy: string[];
}

// --- réduction de série (fidèle à graph.ts, non exportée là-bas) -------------
export function reduceSeries(
  edges: RawEdge[],
  nodeCount: number,
  bat: [number, number],
): { edges: { u: number; v: number; kind: string }[]; nodeCount: number; bat: [number, number] } {
  let es = edges.map((e) => ({ ...e, kind: e.kind as string }));
  const suppressed = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (let n = 0; n < nodeCount; n++) {
      if (suppressed.has(n) || n === bat[0] || n === bat[1]) continue;
      const inc = es.filter((e) => e.u === n || e.v === n);
      if (inc.length !== 2) continue;
      const e1 = inc[0]!;
      const e2 = inc[1]!;
      if (e1.u === e1.v || e2.u === e2.v) continue;
      const u = e1.u === n ? e1.v : e1.u;
      const v = e2.u === n ? e2.v : e2.u;
      const kinds = [...e1.kind.split('+'), ...e2.kind.split('+')].sort();
      es = es.filter((e) => e !== e1 && e !== e2);
      es.push({ u, v, kind: kinds.join('+') });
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
  return {
    edges: es.map((e) => ({ u: keep(e.u), v: keep(e.v), kind: e.kind })),
    nodeCount: idOf.size,
    bat: [keep(bat[0]), keep(bat[1])],
  };
}

// --- forme canonique (réduite, ancrée pile, orientable) -----------------------
function permute<T>(arr: T[], f: (p: T[]) => void): void {
  const a = [...arr];
  const go = (k: number): void => {
    if (k === a.length) {
      f([...a]);
      return;
    }
    for (let i = k; i < a.length; i++) {
      [a[k]!, a[i]!] = [a[i]!, a[k]!];
      go(k + 1);
      [a[k]!, a[i]!] = [a[i]!, a[k]!];
    }
  };
  go(0);
}

export function canonKey(edges: RawEdge[], nodeCount: number, bat: [number, number]): string {
  const r = reduceSeries(edges, nodeCount, bat);
  const others: number[] = [];
  for (let n = 0; n < r.nodeCount; n++) if (n !== r.bat[0] && n !== r.bat[1]) others.push(n);
  let best = '';
  for (const flip of [false, true]) {
    const a = flip ? r.bat[1] : r.bat[0];
    const b = flip ? r.bat[0] : r.bat[1];
    permute(others, (p) => {
      const map = new Map<number, number>();
      map.set(a, 0);
      map.set(b, 1);
      p.forEach((n, i) => map.set(n, i + 2));
      const s = r.edges
        .map((e) => {
          const u = map.get(e.u)!;
          const v = map.get(e.v)!;
          return u <= v ? `${u}-${v}:${e.kind}` : `${v}-${u}:${e.kind}`;
        })
        .sort()
        .join(';');
      if (best === '' || s < best) best = s;
    });
  }
  return best;
}

// --- construction d'un LevelDef synthétique ----------------------------------
// Composants dans l'ordre d'apparition des arêtes : pile B1, lampes LA..LD
// (libellés A..D), interrupteurs S1, S2. Jonctions = étoile depuis la première
// borne rencontrée au nœud (même convention que les niveaux écrits à la main).
export function syntheticLevel(edges: RawEdge[], nodeCount: number): LevelDef {
  const byNode: string[][] = Array.from({ length: nodeCount }, () => []);
  const components: ComponentDef[] = [{ id: 'B1', kind: 'battery', terms: ['pos', 'neg'] }];
  let li = 0;
  let si = 0;
  const raw: { a: string; b: string }[] = [];
  for (const e of edges) {
    if (e.kind === 'battery') {
      raw.push({ a: 'B1.pos', b: 'B1.neg' });
      continue;
    }
    const id = e.kind === 'lamp' ? `L${++li}` : `S${++si}`;
    components.push({
      id,
      kind: e.kind,
      ...(e.kind === 'lamp' ? { label: String.fromCharCode(64 + li) } : {}),
      // (libellés A..D affichés sur les douilles 3D et cités dans les consignes)
      terms: ['a', 'b'],
      ...(e.kind === 'switch' ? { initialClosed: false } : {}),
    });
    raw.push({ a: `${id}.a`, b: `${id}.b` });
  }
  raw.forEach((r, i) => {
    byNode[edges[i]!.u]!.push(r.a);
    byNode[edges[i]!.v]!.push(r.b);
  });
  const links: string[][] = [];
  for (const grp of byNode) for (let i = 1; i < grp.length; i++) links.push([grp[0]!, grp[i]!]);
  return {
    id: 'synth',
    title: 'synth',
    prompt: '',
    components,
    links,
    hints: [],
  };
}

// --- signature comportementale (solveur) --------------------------------------
// Ce que le joueur observe : pour chaque combinaison de clés, les luminosités
// (quantifiées) triées des lampes + l'alerte court-circuit ; et l'effet du
// dévissage de chaque ampoule. Deux topologies de même inventaire à signature
// identique sont INDISTINGUABLES par le joueur → un seul niveau possible.
function q(b: number): string {
  if (b < 0.01) return '0';
  if (b >= 0.99) return 'X';
  if (b >= 0.5) return 'H';
  if (b >= 0.1) return 'h';
  return 'l';
}
export function behaviorSignature(level: LevelDef): string {
  const lamps = level.components.filter((c) => c.kind === 'lamp').map((c) => c.id);
  const sws = level.components.filter((c) => c.kind === 'switch').map((c) => c.id);
  const parts: string[] = [];
  for (let remove = -1; remove < lamps.length; remove++) {
    for (let mask = 0; mask < 1 << sws.length; mask++) {
      const state = {
        closed: Object.fromEntries(sws.map((id, i) => [id, ((mask >> i) & 1) === 1])),
        present: Object.fromEntries(lamps.map((id, i) => [id, i !== remove])),
      };
      try {
        const res = simulate(level, state);
        const bs = lamps.map((id) => q(res.brightness[id] ?? 0));
        bs.sort();
        parts.push(`${remove}:${bs.join('')}${res.shortCircuit ? '!' : ''}`);
      } catch {
        parts.push(`${remove}:ERR`);
      }
    }
  }
  return parts.join('|');
}

// --- réductible série-parallèle ? (détection des ponts type Wheatstone) ------
export function isSeriesParallel(
  edges: RawEdge[],
  nodeCount: number,
  bat: [number, number],
): boolean {
  // Réduction bi-terminale : supprimer sommets de degré 2 (sauf bornes pile),
  // fusionner arêtes parallèles entre mêmes bornes (toutes deux réductibles).
  type E = { u: number; v: number; kind: string };
  let es: E[] = edges.map((e) => ({ u: e.u, v: e.v, kind: e.kind }));
  const alive = new Set(Array.from({ length: nodeCount }, (_, i) => i));
  let changed = true;
  while (changed) {
    changed = false;
    // fusion d'arêtes parallèles (deux arêtes entre mêmes nœuds) : une
    // dérivation réductible, fusionnée en une arête « P ».
    const byPair = new Map<string, E[]>();
    for (const e of es) {
      const k = e.u < e.v ? `${e.u},${e.v}` : `${e.v},${e.u}`;
      const l = byPair.get(k) ?? [];
      l.push(e);
      byPair.set(k, l);
    }
    for (const l of byPair.values()) {
      if (l.length >= 2 && !l.some((e) => e.kind.includes('battery'))) {
        es = es.filter((e) => !l.includes(e));
        es.push({ u: l[0]!.u, v: l[0]!.v, kind: 'P' });
        changed = true;
        break;
      }
    }
    if (changed) continue;
    for (const n of alive) {
      if (n === bat[0] || n === bat[1]) continue;
      const inc = es.filter((e) => e.u === n || e.v === n);
      if (inc.length === 2) {
        const e1 = inc[0]!;
        const e2 = inc[1]!;
        const u = e1.u === n ? e1.v : e1.u;
        const v = e2.u === n ? e2.v : e2.u;
        es = es.filter((e) => e !== e1 && e !== e2);
        es.push({ u, v, kind: 'S' });
        alive.delete(n);
        changed = true;
        break;
      }
    }
  }
  // Réussi si tout est réduit en un faisceau d'arêtes entre les bornes de pile.
  return (
    es.length >= 1 &&
    es.every((e) => (e.u === bat[0] && e.v === bat[1]) || (e.u === bat[1] && e.v === bat[0]))
  );
}

// --- qualité pédagogique : composants tous « vivants », pile pas toujours en cc
export interface Quality {
  lampsAllLit: boolean; // chaque lampe brille dans au moins un état
  switchesActive: boolean; // chaque clé change une observation en au moins un contexte
  notAlwaysShort: boolean; // au moins un état sans court-circuit
}
export function qualityCheck(level: LevelDef): Quality {
  const lamps = level.components.filter((c) => c.kind === 'lamp').map((c) => c.id);
  const sws = level.components.filter((c) => c.kind === 'switch').map((c) => c.id);
  const sim = (presentMask: number, closedMask: number) => {
    const state = {
      closed: Object.fromEntries(sws.map((id, i) => [id, ((closedMask >> i) & 1) === 1])),
      present: Object.fromEntries(lamps.map((id, i) => [id, ((presentMask >> i) & 1) === 1])),
    };
    try {
      return simulate(level, state);
    } catch {
      return null;
    }
  };
  const obs = (presentMask: number, closedMask: number): string => {
    const res = sim(presentMask, closedMask);
    if (!res) return 'ERR';
    return (
      lamps.map((id) => Math.round((res.brightness[id] ?? 0) * 1e3)).join(',') +
      (res.shortCircuit ? '!' : '')
    );
  };
  const litLamp = new Set<number>();
  let notAlwaysShort = false;
  // Balayer tous les contextes (sous-ensembles de lampes vissées × positions de clés).
  for (let pm = 0; pm < 1 << lamps.length; pm++) {
    if (pm === 0) continue; // tout dévissé : rien à observer
    for (let cm = 0; cm < 1 << sws.length; cm++) {
      const res = sim(pm, cm);
      if (!res) continue;
      if (!res.shortCircuit) notAlwaysShort = true;
      lamps.forEach((id, i) => {
        if (((pm >> i) & 1) === 1 && (res.brightness[id] ?? 0) >= 0.01) litLamp.add(i);
      });
    }
  }
  const lampsAllLit = litLamp.size === lamps.length;
  // Une clé est « active » si, dans un contexte donné (mêmes autres clés, mêmes
  // lampes vissées), la changer modifie l'observation.
  let switchesActive = true;
  for (let si = 0; si < sws.length; si++) {
    let active = false;
    for (let pm = 1; pm < 1 << lamps.length && !active; pm++)
      for (let cm = 0; cm < 1 << sws.length; cm++) {
        if (((cm >> si) & 1) === 1) continue;
        if (obs(pm, cm) !== obs(pm, cm | (1 << si))) {
          active = true;
          break;
        }
      }
    if (!active) switchesActive = false;
  }
  return { lampsAllLit, switchesActive, notAlwaysShort };
}

// --- énumération brute par multiensembles d'arêtes ----------------------------
function* multisets(
  pairs: [number, number][],
  size: number,
  from = 0,
): Generator<[number, number][]> {
  if (size === 0) {
    yield [];
    return;
  }
  for (let i = from; i < pairs.length; i++) {
    for (const rest of multisets(pairs, size - 1, i)) yield [pairs[i]!, ...rest];
  }
}

/** Toutes les classes distinctes pour 1 pile, 1..maxL lampes, 0..maxS interrupteurs. */
export function enumerateClasses(maxL = 4, maxS = 2): Map<string, ClassInfo> {
  const classes = new Map<string, ClassInfo>();
  for (let nL = 1; nL <= maxL; nL++) {
    for (let mS = 0; mS <= maxS; mS++) {
      const totalEdges = nL + mS + 1;
      for (let k = 2; k <= totalEdges; k++) {
        const pairs: [number, number][] = [];
        for (let u = 0; u < k; u++) for (let v = u + 1; v < k; v++) pairs.push([u, v]);
        const battDeg = [1, 1, ...Array.from({ length: k - 2 }, () => 0)];
        for (const lamps of multisets(pairs, nL)) {
          const deg = [...battDeg];
          for (const [u, v] of lamps) {
            deg[u]!++;
            deg[v]!++;
          }
          // Les interrupteurs peuvent sauver au plus 2×mS endpoints : les nœuds
          // de degré 0 après lampes doivent être ≤ 2·mS, et leur degré final ≥ 2.
          let zeros = 0;
          for (let i = 0; i < k; i++) if (deg[i] === 0) zeros++;
          if (zeros > 2 * mS) continue;
          for (const sws of multisets(pairs, mS)) {
            const d2 = [...deg];
            for (const [u, v] of sws) {
              d2[u]!++;
              d2[v]!++;
            }
            if (d2.some((d) => d < 2)) continue;
            // connexité (union-find simple)
            const par = Array.from({ length: k }, (_, i) => i);
            const find = (x: number): number => (par[x] === x ? x : (par[x] = find(par[x]!)));
            const uni = (a: number, b: number): void => {
              par[find(a)] = find(b);
            };
            uni(0, 1);
            for (const [u, v] of lamps) uni(u, v);
            for (const [u, v] of sws) uni(u, v);
            if (new Set(Array.from({ length: k }, (_, i) => find(i))).size !== 1) continue;
            const edges: RawEdge[] = [
              { u: 0, v: 1, kind: 'battery' },
              ...lamps.map(([u, v]) => ({ u, v, kind: 'lamp' as Kind })),
              ...sws.map(([u, v]) => ({ u, v, kind: 'switch' as Kind })),
            ];
            const key = canonKey(edges, k, [0, 1]);
            if (classes.has(key)) continue;
            const level = syntheticLevel(edges, k);
            classes.set(key, {
              key,
              nL,
              mS,
              nodeCount: k,
              edges,
              level,
              strategies: detectStrategies(level),
              score: complexityBreakdown(level).total,
              sp: isSeriesParallel(edges, k, [0, 1]),
              quality: qualityCheck(level),
              behavior: behaviorSignature(level),
              coveredBy: [],
            });
          }
        }
      }
    }
  }
  return classes;
}

/** Marque pour chaque classe les niveaux existants qui la réalisent (sameTopology). */
export function markCoverage(classes: Map<string, ClassInfo>, existing: LevelDef[]): void {
  const levelGraphs = existing.map((l) => ({ id: l.id, g: levelToNetGraph(l) }));
  for (const c of classes.values()) {
    const cg = levelToNetGraph(c.level);
    for (const { id, g } of levelGraphs) {
      if (sameTopology(cg, g)) c.coveredBy.push(id);
    }
  }
}

/** Classe « saine » : série-parallèle, tous composants utiles, cc non permanent. */
export function healthy(c: ClassInfo): boolean {
  return c.sp && c.quality.lampsAllLit && c.quality.switchesActive && c.quality.notAlwaysShort;
}

/**
 * Candidats niveaux : classes manquantes portant une signature comportementale
 * inédite (absente des classes couvertes) ; UN représentant par signature —
 * prédicat `pred` d'abord, puis plus petit graphe, puis série-parallèle, puis
 * score minimal, puis clé canonique (déterminisme total).
 */
export function groupCandidates(
  classes: Map<string, ClassInfo>,
  coveredBehaviors: Set<string>,
  pred: (c: ClassInfo) => boolean,
): Map<string, { rep: ClassInfo; n: number }> {
  const groups = new Map<string, { rep: ClassInfo; n: number }>();
  for (const c of classes.values()) {
    if (c.coveredBy.length || !pred(c) || coveredBehaviors.has(c.behavior)) continue;
    const g = `${c.nL}L${c.mS}S|${c.behavior}`;
    const cur = groups.get(g);
    if (!cur) {
      groups.set(g, { rep: c, n: 1 });
      continue;
    }
    cur.n++;
    const better =
      (c.sp === cur.rep.sp && c.nodeCount < cur.rep.nodeCount) ||
      (c.sp && !cur.rep.sp) ||
      (c.sp === cur.rep.sp &&
        c.nodeCount === cur.rep.nodeCount &&
        (c.score < cur.rep.score || (c.score === cur.rep.score && c.key < cur.rep.key)));
    if (better) cur.rep = c;
  }
  return groups;
}

/** Signatures comportementales observables dans la campagne existante. */
export function coveredBehaviorSet(classes: Map<string, ClassInfo>): Set<string> {
  const s = new Set<string>();
  for (const c of classes.values()) if (c.coveredBy.length) s.add(c.behavior);
  return s;
}
