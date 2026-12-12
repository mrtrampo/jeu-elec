// Calcul hors dépôt des objectifs « Économie de fils » (wireTarget) par niveau.
//
// Stratégie : recherche aléatoire déterministe (même graine => mêmes résultats).
// Deux âmes de placement : « compacte » (chaque élément collé à un voisin le
// long d'un lien, bornes confondues — deux bornes qui se touchent sont reliées,
// donc ces liaisons coûtent 0 fil ; une boucle peut même se fermer sans aucun
// fil) et espacée (grille régulière ou hasard pur). Puis chaque lien restant
// est routé par un chemin à coût minimal :
//   - 0 : emprunter un segment déjà dessiné (les joueurs relient en parallèle
//     avec un bus et des dérivations en T — le routeur fait pareil) ;
//   - 1 : poser un segment neuf ;
//   - +4 : traverser une borne étrangère (crée une connexion suspecte ; seul
//     le validateur du jeu peut trancher, donc on la décourage sans l'interdire).
// Chaque candidat est validé par le code du jeu lui-même (validateSchematic :
// comptes, bornes libres, isomorphisme topologique) ; on distingue les
// candidats « propres » (conformes aux règles de dessin, cf. rewards.ts).
// L'objectif retenu est calculé sur les solutions propres (sinon sur toutes).
//
// Sortie : tests/fixtures/wire-targets.json = { wireTarget, solution } par
// niveau — la solution prouve par construction que l'objectif est atteignable,
// et un test Vitest le vérifie à chaque `npm test`.
//
// Exécution : npx vite-node scripts/compute-wire-targets.ts
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEVELS } from '../src/levels';
import { componentTerminals, ptKey } from '../src/game/graph';
import type { PlacedComponent, Point, Schematic, Wire } from '../src/game/graph';
import { validateSchematic } from '../src/game/validate';
import { meetsNorms, wireLength } from '../src/game/rewards';
import { parseTerminal, terminalsOf } from '../src/game/types';
import type { ComponentKind, LevelDef } from '../src/game/types';

// Grille de jeu : 10×7 cases, bordure « anneau » de 1 case pour les fils.
const X0 = -1;
const X1 = 10;
const Y0 = -1;
const Y1 = 7;
// Les composants restent à l'intérieur (les joueurs n'en posent pas dans l'anneau).
const CX0 = 1;
const CX1 = 8;
const CY0 = 1;
const CY1 = 5;

/** PRNG déterministe (mulberry32) pour des objectifs reproductibles. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clé canonique d'une arête-unité (indépendante du sens). */
function eKey(p: Point, q: Point): string {
  const a = ptKey(p);
  const b = ptKey(q);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

interface Candidate {
  length: number;
  clean: boolean;
  schematic: Schematic;
}

/** Emprise d'un composant posé : sa case + ses deux points de borne. */
function footprint(c: PlacedComponent): string[] {
  const t = componentTerminals(c);
  return [ptKey({ x: c.x, y: c.y }), ptKey(t.a), ptKey(t.b)];
}

/** Points d'attache nommés d'un composant posé (terms[0] -> a, terms[1] -> b). */
function terminalPoint(c: PlacedComponent, which: number): Point {
  const t = componentTerminals(c);
  return which === 0 ? t.a : t.b;
}

/**
 * Plus court chemin de A à B (coûts ci-dessus) ; renvoie la liste des points,
 * A et B inclus, ou null si B est inatteignable.
 */
function leastCostPath(
  from: Point,
  to: Point,
  blocked: Set<string>, // cases des composants (bornes exceptées)
  drawn: Set<string>, // arêtes-unités déjà dessinées (coût 0)
  soft: Set<string>, // bornes étrangères (coût majoré)
): Point[] | null {
  const dist = new Map<string, number>([[ptKey(from), 0]]);
  const prev = new Map<string, string>();
  // Grille minuscule (< 120 points) : sélection du min au lieu d'un tas.
  const remaining = new Set<string>([ptKey(from)]);
  const keyPt = (k: string): Point => {
    const [x, y] = k.split(',').map(Number);
    return { x: x!, y: y! };
  };
  while (remaining.size) {
    let curK: string | null = null;
    let best = Infinity;
    for (const k of remaining) {
      const d = dist.get(k)!;
      if (d < best) {
        best = d;
        curK = k;
      }
    }
    if (curK === null) break;
    if (curK === ptKey(to)) {
      const path: Point[] = [];
      let k = curK;
      for (;;) {
        path.push(keyPt(k));
        if (k === ptKey(from)) break;
        const p = prev.get(k);
        if (p === undefined) return null;
        k = p;
      }
      return path.reverse();
    }
    remaining.delete(curK);
    const cur = keyPt(curK);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < X0 || nx > X1 || ny < Y0 || ny > Y1) continue;
      const nk = ptKey({ x: nx, y: ny });
      const isTarget = nk === ptKey(to);
      if (blocked.has(nk) && !isTarget) continue;
      let cost = drawn.has(eKey(cur, { x: nx, y: ny })) ? 0 : 1;
      if (soft.has(nk) && !isTarget) cost += 4;
      const nd = best + cost;
      if (nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        prev.set(nk, curK);
        remaining.add(nk);
      }
    }
  }
  return null;
}

/** Jeu d'arêtes dessinées -> segments droits maximaux (fusion des alignements). */
function drawnToWires(drawn: Set<string>): Wire[] {
  const remaining = new Set(drawn);
  const parse = (e: string): [Point, Point] => {
    const [ax, ay, bx, by] = e.split(/[,|]/).map(Number);
    return [{ x: ax!, y: ay! }, { x: bx!, y: by! }];
  };
  const wires: Wire[] = [];
  while (remaining.size) {
    const e = remaining.values().next().value as string;
    remaining.delete(e);
    let [a, b] = parse(e);
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    for (;;) {
      const na = { x: a.x - dx, y: a.y - dy };
      const k = eKey(na, a);
      if (!remaining.has(k)) break;
      remaining.delete(k);
      a = na;
    }
    for (;;) {
      const nb = { x: b.x + dx, y: b.y + dy };
      const k = eKey(b, nb);
      if (!remaining.has(k)) break;
      remaining.delete(k);
      b = nb;
    }
    wires.push({ a, b });
  }
  return wires;
}

const manhattan = (a: Point, b: Point): number =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** Direction d'une borne par rapport à la case du composant (rot 0/2 horizontal, 1/3 vertical). */
function terminalOffset(rot: 0 | 1 | 2 | 3, termIdx: number): [number, number] {
  if (rot === 1 || rot === 3) return termIdx === 0 ? [0, -1] : [0, 1];
  return termIdx === 0 ? [-1, 0] : [1, 0];
}

interface PlacementState {
  placed: PlacedComponent[];
  anchors: Set<string>;
  terms: Set<string>;
}

/**
 * Règle d'acceptation identique au jeu (board.placementFree) : une case
 * d'ancrage ne partage jamais une case (ni une borne) ; en revanche deux
 * bornes posées sur le même point sont LICITES et comptent comme reliées —
 * c'est toute l'économie de fils que le générateur doit exploiter.
 */
function placementOk(state: PlacementState, c: PlacedComponent): boolean {
  if (c.x < CX0 || c.x > CX1 || c.y < CY0 || c.y > CY1) return false;
  const t = componentTerminals(c);
  const cell = ptKey({ x: c.x, y: c.y });
  if (state.anchors.has(cell) || state.anchors.has(ptKey(t.a)) || state.anchors.has(ptKey(t.b)))
    return false;
  if (state.terms.has(cell)) return false;
  return true; // bornes ∩ bornes existantes : jonction admise
}

function commitPlacement(state: PlacementState, c: PlacedComponent): void {
  const t = componentTerminals(c);
  state.anchors.add(ptKey({ x: c.x, y: c.y }));
  state.terms.add(ptKey(t.a));
  state.terms.add(ptKey(t.b));
  state.placed.push(c);
}

/**
 * Placement « compact » : chaque composant est collé à un voisin déjà posé le
 * long d'un lien du niveau, leurs bornes confondues (borne partagée = connexion
 * sans fil). Les boucles se referment parfois sans aucun fil (le carré
 * pile + interrupteur + 2 lampes). Quand aucune colle n'est possible, on pose
 * le composant au hasard, comme le faisait l'ancien générateur.
 */
function compactPlacement(level: LevelDef, rand: () => number): PlacementState | null {
  const state: PlacementState = { placed: [], anchors: new Set(), terms: new Set() };
  const byId = new Map<string, PlacedComponent>();
  const put = (c: PlacedComponent): void => {
    commitPlacement(state, c);
    byId.set(c.id, c);
  };
  const ends = level.links.map(([ra, rb]) => ({ a: parseTerminal(ra), b: parseTerminal(rb) }));

  // Racine posée au hasard.
  const rootDef = level.components[Math.floor(rand() * level.components.length)]!;
  for (let attempt = 0; attempt < 40; attempt++) {
    const c: PlacedComponent = {
      id: rootDef.id,
      kind: rootDef.kind,
      x: CX0 + Math.floor(rand() * (CX1 - CX0 + 1)),
      y: CY0 + Math.floor(rand() * (CY1 - CY0 + 1)),
      rot: Math.floor(rand() * 2) as 0 | 1,
    };
    if (placementOk(state, c)) {
      put(c);
      break;
    }
  }
  if (byId.size === 0) return null;

  while (byId.size < level.components.length) {
    // Composants non posés voisins du posé, avec toutes leurs attaches.
    interface Anchor {
      def: LevelDef['components'][number];
      via: Array<{ p: PlacedComponent; iP: number; iMe: number }>;
    }
    const frontier = new Map<string, Anchor>();
    for (const e of ends) {
      for (const [x, y] of [
        [e.a, e.b],
        [e.b, e.a],
      ] as const) {
        if (!byId.has(x.id) || byId.has(y.id)) continue;
        const def = level.components.find((d) => d.id === y.id)!;
        let f = frontier.get(y.id);
        if (!f) frontier.set(y.id, (f = { def, via: [] }));
        f.via.push({
          p: byId.get(x.id)!,
          iP: terminalsOf(byId.get(x.id)!.kind).indexOf(x.terminal),
          iMe: terminalsOf(def.kind).indexOf(y.terminal),
        });
      }
    }
    // On préfère le plus ancré : c'est ainsi que les anneaux se ferment gratuitement.
    const pick = [...frontier.values()].sort((u, v) => v.via.length - u.via.length)[0];
    if (!pick) return null; // composant isolé dans le graphe du niveau

    const candidates: PlacedComponent[] = [];
    for (const first of pick.via) {
      const pt = terminalPoint(first.p, first.iP);
      for (const rot of [0, 1] as const) {
        const [dx, dy] = terminalOffset(rot, first.iMe);
        const c: PlacedComponent = {
          id: pick.def.id,
          kind: pick.def.kind,
          x: pt.x - dx,
          y: pt.y - dy,
          rot,
        };
        if (!placementOk(state, c)) continue;
        // Les autres liens vers du déjà posé doivent, eux aussi, tomber pile.
        const t = componentTerminals(c);
        const closed = pick.via.every((v, i) => {
          if (i === pick.via.indexOf(first)) return true;
          const vp = terminalPoint(v.p, v.iP);
          const mine = v.iMe === 0 ? t.a : t.b;
          return mine.x === vp.x && mine.y === vp.y;
        });
        if (closed && !candidates.some((q) => q.x === c.x && q.y === c.y)) candidates.push(c);
      }
    }
    // Sans colle possible : pose aléatoire classique (le fil paiera la liaison).
    const fallback = candidates.length === 0;
    let done = false;
    for (let attempt = 0; attempt < (fallback ? 40 : 1) && !done; attempt++) {
      const c: PlacedComponent | undefined = fallback
        ? {
            id: pick.def.id,
            kind: pick.def.kind,
            x: CX0 + Math.floor(rand() * (CX1 - CX0 + 1)),
            y: CY0 + Math.floor(rand() * (CY1 - CY0 + 1)),
            rot: Math.floor(rand() * 2) as 0 | 1,
          }
        : candidates[Math.floor(rand() * candidates.length)]!;
      if (placementOk(state, c)) {
        put(c);
        done = true;
      }
    }
    if (!done) return null;
  }
  return state;
}

/** Une tentative : placement (compact ou espacé) + routage à bus partagé ; null si échec. */
function tryCandidate(level: LevelDef, rand: () => number): Candidate | null {
  // 1. Placement : « compact » (éléments collés par leurs bornes — zéro fil
  //    par colle) avec 70 % de probabilité, sinon placement espacé (grille
  //    régulière ou hasard pur), comme avant.
  let placed: PlacedComponent[] | null = null;
  let occupied = new Set<string>();
  let cellsOnly = new Set<string>();
  if (rand() < 0.7) {
    const st = compactPlacement(level, rand);
    if (st && st.placed.length === level.components.length) {
      placed = st.placed;
      occupied = new Set([...st.anchors, ...st.terms]);
      cellsOnly = new Set(st.anchors);
    }
  }
  if (!placed) {
    const kinds: Array<{ id: string; kind: ComponentKind }> = [...level.components];
    // Mélange : l'ordre d'insertion influe sur les placements possibles.
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [kinds[i]!, kinds[j]!] = [kinds[j]!, kinds[i]!];
    }
    // Deux stratégies : placement entièrement aléatoire, ou grille régulière
    // (composants espacés) avec jitter — la grille réussit souvent là où le
    // hasard pur n'arrive jamais à caser tout le monde.
    const rowsPool = [1, 3, 5];
    const useLattice = kinds.length >= 4 && rand() < 0.6;
    const rowBase = rowsPool[Math.floor(rand() * rowsPool.length)]!;
    const flat: PlacedComponent[] = [];
    const occ = new Set<string>();
    const cells = new Set<string>();
    for (let idx = 0; idx < kinds.length; idx++) {
      const comp = kinds[idx]!;
      let done = false;
      for (let attempt = 0; attempt < 60 && !done; attempt++) {
        const rot = useLattice && rand() < 0.7 ? 0 : ((Math.floor(rand() * 4) as 0 | 1 | 2 | 3));
        let x: number;
        let y: number;
        if (useLattice) {
          const col = Math.floor(idx / 3);
          const row = idx % 3;
          x = 1 + 3 * col + (Math.floor(rand() * 3) - 1);
          y = ((rowBase - 1 + 2 * row) % 5) + 1 + (Math.floor(rand() * 3) - 1);
          y = Math.max(CY0, Math.min(CY1, y));
        } else {
          x = CX0 + Math.floor(rand() * (CX1 - CX0 + 1));
          y = CY0 + Math.floor(rand() * (CY1 - CY0 + 1));
        }
        const c: PlacedComponent = { id: comp.id, kind: comp.kind, x, y, rot };
        const fp = footprint(c);
        if (fp.some((k) => occ.has(k))) continue;
        for (const k of fp) occ.add(k);
        cells.add(ptKey({ x: c.x, y: c.y }));
        flat.push(c);
        done = true;
      }
      if (!done) return null;
    }
    placed = flat;
    occupied = occ;
    cellsOnly = cells;
  }

  // 2. Routage : liens les plus longs d'abord ; plusieurs ordres par placement.
  const byId = new Map(placed.map((c) => [c.id, c]));
  const links = level.links
    .map(([ra, rb]) => {
      const ca = byId.get(parseTerminal(ra).id)!;
      const cb = byId.get(parseTerminal(rb).id)!;
      const ia = terminalsOf(ca.kind).indexOf(parseTerminal(ra).terminal);
      const ib = terminalsOf(cb.kind).indexOf(parseTerminal(rb).terminal);
      return { a: terminalPoint(ca, ia), b: terminalPoint(cb, ib) };
    })
    // Bornes déjà accolées = liaison faite, aucun fil à tracer.
    .filter((l) => ptKey(l.a) !== ptKey(l.b));
  const sorted = [...links].sort((p, q) => manhattan(q.a, q.b) - manhattan(p.a, p.b));
  const orders: Array<typeof links> = [sorted];
  for (let k = 0; k < 7; k++) {
    const shuffled = [...links];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [shuffled[i]!, shuffled[j]!] = [shuffled[j]!, shuffled[i]!];
    }
    orders.push(shuffled);
  }

  let candidate: Candidate | null = null;
  for (const order of orders) {
    const drawn = new Set<string>();
    let ok = true;
    for (const link of order) {
      const soft = new Set(occupied);
      soft.delete(ptKey(link.a));
      soft.delete(ptKey(link.b));
      const path = leastCostPath(link.a, link.b, cellsOnly, drawn, soft);
      if (!path) {
        ok = false;
        break;
      }
      for (let i = 0; i + 1 < path.length; i++) drawn.add(eKey(path[i]!, path[i + 1]!));
    }
    if (!ok) continue;
    // 3. Validation par le code du jeu ; propreté du dessin en bonus.
    const schematic: Schematic = { components: placed, wires: drawnToWires(drawn) };
    if (validateSchematic(schematic, level) !== 'ok') continue;
    const clean = meetsNorms(schematic);
    const cand: Candidate = { length: wireLength(schematic), clean, schematic };
    if (
      !candidate ||
      (clean && !candidate.clean) ||
      (clean === candidate.clean && cand.length < candidate.length)
    ) {
      candidate = cand;
    }
  }
  return candidate;
}

interface LevelResult {
  wireTarget: number;
  best: number;
  p25: number;
  /** La solution de référence est-elle conforme aux règles de dessin ? */
  clean: boolean;
  successes: number;
  trials: number;
  solution: Schematic;
}

// Objectif = max(meilleur machine + 2, vingtième centile des solutions
// propres trouvées). Le meilleur machine reste un optimum qu'aucun élève ne
// visera ; le p25 représente un dessin soigné mais sans exploits. L'objectif
// est calculé sur les solutions CONFORMES aux règles de dessin quand on en a
// assez, pour qu'un schéma « Aux normes » puisse aussi viser l'économie.
const TARGET_FLOOR = 2;

const results: Record<string, LevelResult> = {};
let failures = 0;
console.log('niveau       comp liens   cible  meilleur    p25  essais réussis');
for (const level of LEVELS) {
  const rand = rng(0x5eed ^ (level.id.charCodeAt(1) * 7919 + level.id.length * 104729));
  let bestClean: Candidate | null = null;
  let bestAny: Candidate | null = null;
  const cleanLengths: number[] = [];
  let trials = 0;
  for (let i = 0; i < 25000; i++) {
    trials++;
    const cand = tryCandidate(level, rand);
    if (cand) {
      if (cand.clean) cleanLengths.push(cand.length);
      if (!bestAny || cand.length < bestAny.length) bestAny = cand;
      if (cand.clean && (!bestClean || cand.length < bestClean.length)) bestClean = cand;
      if (bestClean && cleanLengths.length >= 400 && trials >= 4000) break;
    }
  }
  const best = bestClean ?? bestAny;
  if (!best) {
    failures++;
    console.log(`${level.id.padEnd(12)} ECHEC de routage après ${trials} essais`);
    continue;
  }
  const lengths = cleanLengths.length >= 10 ? [...cleanLengths].sort((a, b) => a - b) : [];
  const p25 = lengths.length ? lengths[Math.floor(lengths.length * 0.25)]! : best.length;
  const wireTarget = Math.max(best.length + TARGET_FLOOR, p25);
  results[level.id] = {
    wireTarget,
    best: best.length,
    p25,
    clean: best.clean,
    successes: bestClean ? cleanLengths.length : 0,
    trials,
    solution: best.schematic,
  };
  console.log(
    `${level.id.padEnd(12)} ${String(level.components.length).padStart(3)} ${String(
      level.links.length,
    ).padStart(5)}  ${String(wireTarget).padStart(6)}  ${String(best.length).padStart(8)}  ${String(
      p25,
    ).padStart(5)}  ${String(cleanLengths.length).padStart(6)}/${trials}${best.clean ? '' : ' NON CONFORME'}`,
  );
}

const out = resolve(import.meta.dirname, '../tests/fixtures/wire-targets.json');
writeFileSync(out, JSON.stringify(results, null, 2) + '\n');
console.log(`\n${Object.keys(results).length} niveaux écrits dans ${out}${failures ? ` — ${failures} ÉCHEC(S)` : ''}`);
