/**
 * Calcul « par le calcul » de la longueur de fil minimale d'un niveau —
 * remplace l'estimation Monte-Carlo (tirages aléatoires) par une recherche
 * déterministe avec élagage.
 *
 * Modèle : celui du jeu lui-même (graph.ts, board.ts, validate.ts) :
 * - un composant posé occupe trois cases alignées : l'ancre et deux bornes
 *   distantes de 2 ; deux bornes posées sur la MÊME case sont reliées (0
 *   fil) ; un fil est une suite d'arêtes-unités de la grille ;
 * - un réseau (groupe de bornes reliées du niveau) doit former une région
 *   connexe de bornes et de fils ; deux réseaux ne peuvent pas partager un
 *   point (sinon ils ne feraient qu'un) ;
 * - la longueur de fil d'un schéma = nombre d'arêtes-unités tracées.
 *
 * Méthode : parcours en profondeur DÉTERMINISTE des placements légaux (pile
 * fixée au centre de la grille, chaque composant posé collé à une borne déjà
 * posée ou à proximité immédiate), routage de chaque réseau par arbre de
 * Steiner glouton (BFS au plus court depuis la région déjà reliée), élagage
 * par borne inférieure — la somme des MST Manhattan des réseaux posés,
 * minoration valide car les régions de réseaux différents sont disjointes.
 * Chaque solution candidate est validée par `validateSchematic` (le code du
 * jeu) : l'objectif retenu est donc ATTEIGNABLE par construction, contrairement
 * à une borne théorique.
 *
 * Si l'espace de recherche est épuisé sans heurter les budgets (`exhaustive`),
 * la valeur est le minimum du modèle (placement restreint aux configurations
 * connexes à gap ≤ 3, ce qui couvre toutes les dispositions compactes).
 */
import { componentTerminals } from '../src/game/graph';
import type { PlacedComponent, Point, Schematic, Wire } from '../src/game/graph';
import type { ComponentDef, LevelDef } from '../src/game/types';
import { validateSchematic } from '../src/game/validate';
import { meetsNorms, wireLength } from '../src/game/rewards';
import { UnionFind } from '../src/game/unionfind';

// Constats du plateau de dessin (miroir de board.ts).
const COLS = 10;
const ROWS = 7;
const RING = 1; // les fils peuvent déborder d'un cran
const X0 = -RING;
const X1 = COLS - 1 + RING;
const Y0 = -RING;
const Y1 = ROWS - 1 + RING;
/** Écart max (cases) entre un composant posé et son voisin posé le plus proche. */
const MAX_GAP = 3;
/** Pile fixée au centre : les symétries de la grille rendent ce choix sans perte. */
const BATTERY_AT: Point = { x: 4, y: 3 };

const pk = (x: number, y: number): string => `${x},${y}`;
const inGrid = (p: Point): boolean => p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < ROWS;
const inRing = (x: number, y: number): boolean => x >= X0 && x <= X1 && y >= Y0 && y <= Y1;
const manhattan = (a: Point, b: Point): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const edgeKey = (ax: number, ay: number, bx: number, by: number): string => {
  const ka = pk(ax, ay);
  const kb = pk(bx, by);
  return ka < kb ? `${ka}~${kb}` : `${kb}~${ka}`;
};

export interface WireSolution {
  /** Longueur de fil de la meilleure solution validée (objectif du badge). */
  wireTarget: number;
  /** La solution respecte les normes de dessin (rewards.ts). */
  clean: boolean;
  /** La recherche a épuisé son espace sans heurter les budgets. */
  exhaustive: boolean;
  solution: Schematic;
  /** Nombre de nœuds de placement explorés. */
  nodes: number;
}

export interface SolveOptions {
  /** Nombre max de nœuds de placement explorés (défaut 300 000). */
  nodeBudget?: number;
}

/** MST en distance de Manhattan (minoration du fil nécessaire à un réseau). */
function mstManhattan(points: Point[]): number {
  if (points.length < 2) return 0;
  const inTree = new Set<number>([0]);
  let total = 0;
  while (inTree.size < points.length) {
    let best = Infinity;
    let bestIdx = -1;
    for (let i = 0; i < points.length; i++) {
      if (inTree.has(i)) continue;
      for (const j of inTree) {
        const d = manhattan(points[i]!, points[j]!);
        if (d < best) {
          best = d;
          bestIdx = i;
        }
      }
    }
    total += best;
    inTree.add(bestIdx);
  }
  return total;
}

interface NetSpec {
  key: string;
  /** Références « composant.terminal » des bornes du réseau. */
  terminals: string[];
}

interface PlacementState {
  placed: PlacedComponent[];
  /** Toutes les cases des symboles posés (ancres + bornes). */
  cells: Set<string>;
  /** Cases des bornes posées → clé du réseau (coïncidence licite intra-réseau). */
  termNets: Map<string, string>;
  /** Points distincts posés par réseau (pour la borne inférieure et le routage). */
  ptsByNet: Map<string, Point[]>;
  /**
   * Points des régions de fil déjà posées (réseaux routés dès que leur
   * dernière borne est posée) : une région de fil complète est une frontière
   * du plan — ni un symbole, ni le fil d'un autre réseau ne doit la
   * traverser. Routera tard était le piège de la version précédente : la
   * plupart des feuilles étaient des configurations où deux réseaux
   * s'emprisonnaient mutuellement, échec indétectable jusqu'à la feuille.
   */
  wirePts: Set<string>;
  /** Arêtes-unités de fil posées (réseaux routés). */
  edges: Set<string>;
  /** Réseaux déjà routés (complétés en cours de pose). */
  routed: Set<string>;
}

/**
 * Longueur de fil minimale (au sens du modèle) pour reproduire le circuit du
 * niveau, avec un schéma de référence validé par le code du jeu.
 */
export function solveWireTarget(level: LevelDef, opts: SolveOptions = {}): WireSolution {
  const nodeBudget = opts.nodeBudget ?? 300_000;

  // --- réseaux du niveau : classes de bornes reliées par les liens ---------
  const uf = new UnionFind();
  for (const [a, b] of level.links) {
    uf.add(a);
    uf.add(b);
    uf.union(a, b);
  }
  const netMap = new Map<string, NetSpec>();
  const netOfTerminal = new Map<string, string>();
  for (const c of level.components) {
    for (const t of c.terms) {
      const ref = `${c.id}.${t}`;
      const key = uf.find(ref);
      let net = netMap.get(key);
      if (!net) {
        net = { key, terminals: [] };
        netMap.set(key, net);
      }
      net.terminals.push(ref);
      netOfTerminal.set(ref, key);
    }
  }
  const nets = [...netMap.values()];
  const byId = new Map(level.components.map((c) => [c.id, c]));

  // --- ordre de pose : pile d'abord, puis au plus proche des réseaux posés --
  const order = placementOrder();
  const battery = order[0]!;

  let bestLength = Infinity;
  let bestSolution: Schematic | null = null;
  let bestClean = false;
  let nodes = 0;
  let exhausted = true;
  /** Compteurs de diagnostic : où meurent les feuilles (routage, validation). */
  const stats = {
    leaves: 0,
    routeFail: 0,
    validateFail: {} as Record<string, number>,
  };

  function placementOrder(): ComponentDef[] {
    const netKeysOf = (c: ComponentDef): Set<string> =>
      new Set(c.terms.map((t) => netOfTerminal.get(`${c.id}.${t}`)!));
    const start = level.components.find((c) => c.kind === 'battery');
    if (!start) throw new Error(`Niveau sans pile : ${level.id}`);
    const out: ComponentDef[] = [start];
    const done = new Set<string>([start.id]);
    while (done.size < level.components.length) {
      let best: ComponentDef | null = null;
      let bestScore = -1;
      for (const c of level.components) {
        if (done.has(c.id)) continue;
        const keys = netKeysOf(c);
        let score = 0;
        for (const other of out) {
          if (other.id === c.id) continue;
          if (other.terms.some((t) => keys.has(netOfTerminal.get(`${other.id}.${t}`)!))) score++;
        }
        if (score > bestScore) {
          best = c;
          bestScore = score;
        }
      }
      if (!best) best = level.components.find((c) => !done.has(c.id))!;
      out.push(best);
      done.add(best.id);
    }
    return out;
  }

  // --- placements ------------------------------------------------------------

  /**
   * Pose licite ? Retourne le nouvel état, sinon null (état inchangé).
   * `swap` : les bornes physiques d'un composant (gauche/haut vs droite/bas)
   * sont INTERCHANGEABLES — un validateur topologique ne distingue pas la
   * borne « a » de la borne « b » d'une lampe ou d'un interrupteur (la pile
   * non plus, l'isomorphisme autorisant le retournement). On teste donc les
   * deux affectations réseau/position ; les deux licites donnent deux branches.
   * `shallow` : état de fil partagé (lecture seule) — pour le simple classement
   * des candidats, l'état produit ne vit que le temps du classement.
   */
  function place(
    state: PlacementState,
    def: ComponentDef,
    rot: 0 | 1 | 2 | 3,
    x: number,
    y: number,
    swap: boolean,
    shallow = false,
  ): PlacementState | null {
    const comp: PlacedComponent = { id: def.id, kind: def.kind, x, y, rot };
    const t = componentTerminals(comp);
    const spots = [comp, t.a, t.b];
    if (!spots.every(inGrid)) return null;
    const kAnchor = pk(x, y);
    if (state.cells.has(kAnchor)) return null;
    // Un fil déjà posé est une frontière : aucun nouveau symbole ne doit s'y
    // poser (il la court-circuiterait ou se poserait sur le cuivre).
    for (const p of spots) if (state.wirePts.has(pk(p.x, p.y))) return null;
    const net0 = netOfTerminal.get(`${def.id}.${def.terms[0]}`)!;
    const net1 = netOfTerminal.get(`${def.id}.${def.terms[1]}`)!;
    const touch = swap ? [net1, net0] : [net0, net1];
    for (let i = 0; i < 2; i++) {
      const p = i === 0 ? t.a : t.b;
      const k = pk(p.x, p.y);
      const existing = state.termNets.get(k);
      if (existing !== undefined) {
        // Coïncidence de bornes licite seulement entre bornes d'un même réseau.
        if (existing !== touch[i]) return null;
      } else if (state.cells.has(k)) {
        return null; // case d'un symbole (ancre ou borne)
      }
    }
    const cells = new Set(state.cells);
    const termNets = new Map(state.termNets);
    const ptsByNet = new Map(state.ptsByNet);
    for (const p of spots) cells.add(pk(p.x, p.y));
    for (let i = 0; i < 2; i++) {
      const p = i === 0 ? t.a : t.b;
      termNets.set(pk(p.x, p.y), touch[i]!);
      const list = ptsByNet.get(touch[i]!) ?? [];
      if (!list.some((q) => q.x === p.x && q.y === p.y)) ptsByNet.set(touch[i]!, [...list, p]);
      else ptsByNet.set(touch[i]!, list);
    }
    return {
      placed: [...state.placed, comp],
      cells,
      termNets,
      ptsByNet,
      // En mode shallow, l'état ne sert qu'au classement des candidats (lecture
      // seule : jamais de completeAndRoute dessus) → les structures de fil
      // peuvent être partagées au lieu d'être recopiées.
      wirePts: shallow ? state.wirePts : new Set(state.wirePts),
      edges: shallow ? state.edges : new Set(state.edges),
      routed: shallow ? state.routed : new Set(state.routed),
    };
  }

  /**
   * Borne inférieure : fil déjà posé + somme des MST Manhattan des réseaux
   * pas encore routés (les points futurs d'un réseau ne peuvent que
   * l'allonger — minoration valide, les régions de réseaux différents étant
   * disjointes).
   */
  function lowerBound(state: PlacementState): number {
    let lb = state.edges.size;
    for (const [net, pts] of state.ptsByNet) {
      if (state.routed.has(net)) continue;
      if (pts.length >= 2) lb += mstManhattan(pts);
    }
    return lb;
  }

  /**
   * Routage incrémental : dès qu'un réseau a toutes ses bornes posées, on le
   * route maintenant — si c'est impossible (réseaux déjà posés qui
   * s'emprisonnent), la branche entière est élaguée, bien avant la feuille.
   * Retourne false si l'état est mort.
   */
  function completeAndRoute(state: PlacementState): boolean {
    const placedIds = new Set(state.placed.map((c) => c.id));
    for (const net of nets) {
      if (state.routed.has(net.key)) continue;
      if (!net.terminals.every((ref) => placedIds.has(ref.slice(0, ref.indexOf('.'))))) continue;
      state.routed.add(net.key);
      const pts = state.ptsByNet.get(net.key) ?? [];
      if (pts.length < 2) continue; // déjà connecté (bornes co-localisées)
      const r = routeNet(pts, state.cells, state.wirePts);
      if (!r) {
        stats.routeFail++;
        return false;
      }
      for (const e of r.edges) state.edges.add(e);
      for (const p of r.pts) state.wirePts.add(p);
      if (state.edges.size >= bestLength) return false; // promis, plus court impossible
    }
    return true;
  }

  /**
   * Positions licites : celles qui minimisent la borne inférieure de fil
   * (somme des MST des réseaux après pose — récompense donc naturellement les
   * coïncidences de bornes et les voisinages), à distance bornée quand même.
   */
  function candidates(
    state: PlacementState,
    def: ComponentDef,
  ): Array<{ rot: 0 | 1 | 2 | 3; x: number; y: number }> {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const k of state.cells) {
      const i = k.indexOf(',');
      const x = Number(k.slice(0, i));
      const y = Number(k.slice(i + 1));
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const baseLb = lowerBound(state);
    const out: Array<{ rot: 0 | 1 | 2 | 3; x: number; y: number; rank: number }> = [];
    const loX = Math.max(1, minX - MAX_GAP);
    const hiX = Math.min(COLS - 2, maxX + MAX_GAP);
    const loY = Math.max(1, minY - MAX_GAP);
    const hiY = Math.min(ROWS - 2, maxY + MAX_GAP);
    for (let y = loY; y <= hiY; y++) {
      for (let x = loX; x <= hiX; x++) {
        for (const rot of [0, 1, 2, 3] as const) {
          const comp: PlacedComponent = { id: def.id, kind: def.kind, x, y, rot };
          const t = componentTerminals(comp);
          if (![comp, t.a, t.b].every(inGrid)) continue;
          // meilleur coût de réseau après pose, sur les deux affectations des
          // rôles (a↔b) ; place() rejette déjà l'illégal.
          let lbAfter = Infinity;
          let touches = false;
          for (const swap of [false, true]) {
            const next = place(state, def, rot, x, y, swap, true);
            if (!next) continue;
            const lb = lowerBound(next);
            if (lb < lbAfter) lbAfter = lb;
            if (lb < baseLb) touches = true; // coïncidence : un réseau se raccourcit
          }
          if (lbAfter === Infinity) continue;
          const nearest = manhattanOf(comp, state);
          if (!touches && nearest > MAX_GAP) continue;
          out.push({ rot, x, y, rank: -lbAfter * 100 - nearest });
        }
      }
    }
    out.sort((p, q) => q.rank - p.rank || p.y - q.y || p.x - q.x || p.rot - q.rot);
    return out;
  }

  /** Distance de Manhattan au plus proche case déjà posée (départage). */
  function manhattanOf(comp: PlacedComponent, state: PlacementState): number {
    let best = Infinity;
    const cellPts: Point[] = [];
    const t = componentTerminals(comp);
    for (const p of [comp, t.a, t.b]) cellPts.push(p);
    for (const k of state.cells) {
      const j = k.indexOf(',');
      const p = { x: Number(k.slice(0, j)), y: Number(k.slice(j + 1)) };
      for (const q of cellPts) best = Math.min(best, manhattan(q, p));
    }
    return best;
  }

  // --- routage ---------------------------------------------------------------

  /**
   * Arbre de Steiner glouton d'un réseau : BFS le plus court depuis la région
   * déjà reliée vers un point manquant, en évitant symboles, bornes étrangères
   * et fils des autres réseaux. Retourne les arêtes-unités posées et les
   * points couverts, null si le réseau est bloqué.
   */
  function routeNet(
    points: Point[],
    symbolCells: Set<string>,
    foreignWire: Set<string>,
  ): { edges: Set<string>; pts: Set<string> } | null {
    // Une région = un ensemble de points reliés entre eux (borne seule compte
    // comme région ; deux bornes co-localisées sont un même point donc déjà
    // une seule région).
    interface Region {
      pts: Set<string>;
      idxs: number[];
    }
    const regions: Region[] = points.map((p, i) => ({ pts: new Set([pk(p.x, p.y)]), idxs: [i] }));
    const edges = new Set<string>();
    while (regions.length > 1) {
      // source : la région au plus petit nombre de points indices ; cibles :
      // les points des autres régions
      let si = 0;
      for (let i = 1; i < regions.length; i++) {
        if (regions[i]!.idxs.length < regions[si]!.idxs.length) si = i;
      }
      const source = regions[si]!;
      const targets = new Set<string>();
      for (let i = 0; i < regions.length; i++) {
        if (i === si) continue;
        for (const idx of regions[i]!.idxs) targets.add(pk(points[idx]!.x, points[idx]!.y));
      }
      const path = bfsPath(source.pts, targets, symbolCells, foreignWire);
      if (!path) return null;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1]!;
        const b = path[i]!;
        edges.add(edgeKey(a.x, a.y, b.x, b.y));
        source.pts.add(pk(a.x, a.y));
        source.pts.add(pk(b.x, b.y));
      }
      // fusion avec la (les) région(s) touchée(s) par le chemin
      const hit = path[path.length - 1]!;
      const hitKey = pk(hit.x, hit.y);
      for (let i = regions.length - 1; i >= 0; i--) {
        if (i === si) continue;
        const r = regions[i]!;
        if (r.idxs.some((idx) => pk(points[idx]!.x, points[idx]!.y) === hitKey)) {
          for (const p of r.pts) source.pts.add(p);
          source.idxs.push(...r.idxs);
          regions.splice(i, 1);
        }
      }
    }
    return { edges, pts: regions[0]!.pts };
  }

  /** Plus court chemin BFS depuis toute la région source vers une cible. */
  function bfsPath(
    sources: Set<string>,
    targets: Set<string>,
    symbolCells: Set<string>,
    foreignWire: Set<string>,
  ): Point[] | null {
    const prev = new Map<string, string | null>();
    const queue: Point[] = [];
    for (const k of sources) {
      const i = k.indexOf(',');
      const p = { x: Number(k.slice(0, i)), y: Number(k.slice(i + 1)) };
      prev.set(k, null);
      queue.push(p);
    }
    let head = 0;
    while (head < queue.length) {
      const p = queue[head++]!;
      const k = pk(p.x, p.y);
      if (targets.has(k) && !sources.has(k)) {
        const path: Point[] = [];
        let cur: string | null = k;
        while (cur) {
          const i = cur.indexOf(',');
          path.unshift({ x: Number(cur.slice(0, i)), y: Number(cur.slice(i + 1)) });
          cur = prev.get(cur) ?? null;
        }
        return path;
      }
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (!inRing(nx, ny)) continue;
        const nk = pk(nx, ny);
        if (prev.has(nk)) continue;
        if (foreignWire.has(nk)) continue;
        if (symbolCells.has(nk) && !sources.has(nk) && !targets.has(nk)) continue;
        prev.set(nk, k);
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  /** Fusionne les arêtes-unités en segments maximaux (fixture compacte). */
  function mergeEdges(edges: Set<string>): Wire[] {
    const remaining = new Set(edges);
    const out: Wire[] = [];
    for (const e of [...remaining].sort()) {
      if (!remaining.has(e)) continue;
      remaining.delete(e);
      const [ka, kb] = e.split('~') as [string, string];
      const at = ka.split(',').map(Number);
      const bt = kb.split(',').map(Number);
      const dx = Math.sign(bt[0]! - at[0]!);
      const dy = Math.sign(bt[1]! - at[1]!);
      let ax = at[0]!;
      let ay = at[1]!;
      let bx = bt[0]!;
      let by = bt[1]!;
      // étendre b vers l'avant, a vers l'arrière
      for (;;) {
        const ek = edgeKey(bx, by, bx + dx, by + dy);
        if (!remaining.delete(ek)) break;
        bx += dx;
        by += dy;
      }
      for (;;) {
        const ek = edgeKey(ax - dx, ay - dy, ax, ay);
        if (!remaining.delete(ek)) break;
        ax -= dx;
        ay -= dy;
      }
      out.push({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
    }
    return out;
  }

  // --- recherche -------------------------------------------------------------

  function consider(state: PlacementState): void {
    stats.leaves++;
    const length = state.edges.size;
    if (length >= bestLength) return;
    const schematic: Schematic = {
      components: state.placed.map((c) => ({ ...c })),
      wires: mergeEdges(state.edges),
    };
    const v = validateSchematic(schematic, level);
    if (v !== 'ok') {
      stats.validateFail[v] = (stats.validateFail[v] ?? 0) + 1;
      return;
    }
    if (wireLength(schematic) !== length) return; // garde-fou
    bestLength = length;
    bestSolution = schematic;
    bestClean = meetsNorms(schematic);
  }

  function dfs(depth: number, state: PlacementState): void {
    if (bestLength === 0) return;
    if (nodes++ >= nodeBudget) {
      exhausted = false;
      return;
    }
    if (lowerBound(state) >= bestLength) return;
    if (depth === order.length) {
      consider(state);
      return;
    }
    const def = order[depth]!;
    const n0 = netOfTerminal.get(`${def.id}.${def.terms[0]}`)!;
    const n1 = netOfTerminal.get(`${def.id}.${def.terms[1]}`)!;
    for (const cand of candidates(state, def)) {
      for (const swap of [false, true]) {
        const next = place(state, def, cand.rot, cand.x, cand.y, swap);
        if (!next || !completeAndRoute(next)) continue;
        dfs(depth + 1, next);
        if (bestLength === 0 || !exhausted) return;
        if (n0 === n1) break; // rétro-compatible : un seul rôle possible
      }
    }
  }

  /**
   * Graine d'après-minimum : un composant par emplacement bien espacé (les
   * fils ont de la place partout), réseaux routés ensuite. Donne en un clin
   * d'œil une solution VALIDÉE (longueur de fil généreuse) qui rend la
   * borne inférieure de la DFS opérationnelle dès le premier nœud — sans
   * elle, la recherche explore des milliers de feuilles sans pouvoir
   * élaguer, et une longueur connue borne aussi les placements candidats.
   */
  function buildSeed(): void {
    const spots: Array<{ x: number; y: number; rot: 0 | 1 }> = [
      { x: 1, y: 1, rot: 0 },
      { x: 7, y: 1, rot: 0 },
      { x: 1, y: 5, rot: 0 },
      { x: 7, y: 5, rot: 0 },
      { x: 4, y: 1, rot: 1 },
      { x: 4, y: 5, rot: 1 },
      { x: 1, y: 3, rot: 1 },
      { x: 7, y: 3, rot: 1 },
      { x: 4, y: 0, rot: 0 },
      { x: 4, y: 6, rot: 0 },
      { x: 2, y: 0, rot: 0 },
      { x: 6, y: 6, rot: 0 },
    ];
    const start: PlacementState = {
      placed: [],
      cells: new Set(),
      termNets: new Map(),
      ptsByNet: new Map(),
      wirePts: new Set(),
      edges: new Set(),
      routed: new Set(),
    };
    let state = place(start, battery, 0, BATTERY_AT.x, BATTERY_AT.y, false) ?? null;
    if (!state) return;
    for (let i = 1; i < order.length; i++) {
      const def = order[i]!;
      let next: PlacementState | null = null;
      for (const spot of spots) {
        for (const swap of [false, true]) {
          const tried = place(state, def, spot.rot, spot.x, spot.y, swap);
          if (tried && completeAndRoute(tried)) {
            next = tried;
            break;
          }
        }
        if (next) break;
      }
      if (!next) return; // pas assez de places libres : la DFS se débrouillera
      state = next;
    }
    consider(state);
  }
  buildSeed();

  for (const batteryRot of [0, 1] as const) {
    if (bestLength === 0) break;
    const start: PlacementState = {
      placed: [],
      cells: new Set(),
      termNets: new Map(),
      ptsByNet: new Map(),
      wirePts: new Set(),
      edges: new Set(),
      routed: new Set(),
    };
    const first = place(start, battery, batteryRot, BATTERY_AT.x, BATTERY_AT.y, false);
    if (first) dfs(1, first);
    const firstSwap = place(start, battery, batteryRot, BATTERY_AT.x, BATTERY_AT.y, true);
    if (firstSwap) dfs(1, firstSwap);
  }

  if (!bestSolution) {
    throw new Error(
      `${level.id} : aucune solution trouvée (nœuds=${nodes}, feuilles=${stats.leaves}, ` +
        `routages échoués=${stats.routeFail}, validations=${JSON.stringify(stats.validateFail)})`,
    );
  }
  return {
    wireTarget: bestLength,
    clean: bestClean,
    exhaustive: exhausted,
    solution: bestSolution,
    nodes,
  };
}
