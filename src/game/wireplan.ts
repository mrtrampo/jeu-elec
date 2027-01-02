/**
 * wireplan.ts — routage planaire des fils de maquettes (logique pure, sans Three.js).
 *
 * Utilisé par les maquettes du tutoriel (`view3d.ts`) comme par la révélation
 * du câblage caché en jeu (`scene3d.ts`) : si un schéma de circuit ne
 * comporte aucun croisement, son câblage physique peut aussi être tracé dans
 * un seul plan en contournant les composants. C'est exactement ce que fait ce
 * module : chaque composant est un rectangle (obstacle), chaque borne est un
 * broche (point de départ muni d'une direction de sortie), et chaque paire de
 * bornes est reliée par un chemin trouvé sur une grille (Dijkstra avec
 * pénalité de virage) qui passe entre les composants, sans jamais traverser
 * un composant ni un fil déjà posé.
 *
 * Le résultat est une polyligne par fil dans le plan (x, z) ; c'est au rendu
 * 3D (`view3d.ts`) de la convertir en câble avec montées verticales courtes
 * vers les ancres.
 */

export interface PlanRect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface PlanPin {
  x: number;
  z: number;
  /** Direction horizontale de sortie du fil (hors du composant, normalisée). */
  dir: readonly [number, number];
  /**
   * Couloir de sortie (facultatif) : rectangle le long de `dir`, percourant
   * la zone de sécurité au débouché de la broche. Utile quand l'empreinte
   * rectangulaire alignée d'une pièce pivotée avale sa propre borne : sans
   * couloir, aucun départ libre ne serait trouvable sur l'axe de la broche.
   */
  stub?: PlanRect;
}

export interface PlanPoint {
  x: number;
  z: number;
}

export interface PlanRouteOptions {
  /** Zone de routage (rectangle englobant les composants, largement étendu). */
  rect: PlanRect;
  /** Bornes à relier (position dans le plan + direction de sortie). */
  pins: PlanPin[];
  /** Rectangles des composants : les fils ne passent ni dedans ni dessus. */
  obstacles: PlanRect[];
  /** Paires d'indices de broches à relier ; chaque paire = un fil. */
  connections: Array<[number, number]>;
  /** Taille nominale d'une cellule de grille (défaut 0,055). */
  cell?: number;
  /** Distance de sécurité aux bords des obstacles, mesurée depuis le carré de
   *  cellule (défaut 0,16). Doit rester supérieure au rayon des câbles : une
   *  cellule libre est alors sûre pour toute la surface qu'elle recouvre. */
  clearance?: number;
  /** Pénalité d'un virage à 90°, en « longueur de cellule » (défaut 0,6). */
  turnCost?: number;
  /**
   * Retombée sur la dernière chance : si un fil ne peut pas être routé sans
   * croiser un fil déjà tracé, on le laisse enjamber les fils existants (on
   * l'autorise à passer dans leurs cellules) plutôt que de l'abandonner à une
   * arcade aérienne. L'appelant doit alors surélever ces câbles pour que le
   * croisement rende visuellement compte d'un fil passant au-dessus. Défaut
   * false : les fils ne se croisent jamais (cas du tutoriel à plat).
   */
  relaxCrossing?: boolean;
}

export interface PlanRouteResult {
  /** true si toutes les paires ont été reliées. */
  ok: boolean;
  /** Polyligne par connexion (points exacts, de broche à broche), ou null. */
  routes: Array<PlanPoint[] | null>;
  /** Connexion posée en enjambant des fils déjà tracés (repli `relaxCrossing`). */
  relaxed: boolean[];
}

/** Les 8 voisinages de la grille, avec la longueur du pas correspondant. */
const DIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
const DIR_LEN = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Distance d'un point à un rectangle (0 si le point est dedans). */

/** Index de la direction normale la plus proche (par produit scalaire). */
function closestDirIndex(dir: readonly [number, number]): number {
  const n = Math.hypot(dir[0], dir[1]) || 1;
  const ux = dir[0] / n;
  const uz = dir[1] / n;
  let best = 0;
  let bestDot = -Infinity;
  for (let d = 0; d < DIRS.length; d++) {
    const len = DIR_LEN[d];
    const dot = (DIRS[d][0] * ux + DIRS[d][1] * uz) / len;
    if (dot > bestDot) {
      bestDot = dot;
      best = d;
    }
  }
  return best;
}

/** Pénalité de rotation entre deux directions (0 pour tout droit, max pour demi-tour). */
function turnPenalty(a: number, b: number, turnCost: number): number {
  const dot = (DIRS[a][0] * DIRS[b][0] + DIRS[a][1] * DIRS[b][1]) / (DIR_LEN[a] * DIR_LEN[b]);
  const angle = Math.acos(clamp(dot, -1, 1)); // 0..π
  return turnCost * (angle / (Math.PI / 4)); // 0..4 « quarts de tour »
}

/** tas binaire minimal (clé → état). */
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, val: number): void {
    this.keys.push(key);
    this.vals.push(val);
    let i = this.keys.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= this.keys[i]) break;
      this.swap(i, p);
      i = p;
    }
  }

  pop(): [number, number] | undefined {
    const n = this.keys.length;
    if (n === 0) return undefined;
    const key = this.keys[0];
    const val = this.vals[0];
    const lastKey = this.keys.pop()!;
    const lastVal = this.vals.pop()!;
    if (this.keys.length > 0) {
      this.keys[0] = lastKey;
      this.vals[0] = lastVal;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.keys.length && this.keys[l] < this.keys[m]) m = l;
        if (r < this.keys.length && this.keys[r] < this.keys[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return [key, val];
  }

  private swap(a: number, b: number): void {
    const k = this.keys[a];
    this.keys[a] = this.keys[b];
    this.keys[b] = k;
    const v = this.vals[a];
    this.vals[a] = this.vals[b];
    this.vals[b] = v;
  }
}

/**
 * Relie toutes les paires de broches par des chemins plans qui contournent
 * les obstacles, sans jamais croiser un fil déjà posé (les cellules d'un fil
 * posé deviennent des obstacles pour les fils suivants).
 */
export function planWires(opts: PlanRouteOptions): PlanRouteResult {
  const clearance = opts.clearance ?? 0.1;
  const turnCost = opts.turnCost ?? 0.6;
  const { rect, pins, obstacles } = opts;
  // Route les connexions du plus court au plus long : les fils courts se
  // placent d'abord sans être bloqués par des fils longs, ce qui réduit les
  // détours et améliore la lisibilité globale du câblage.
  const connections = [...opts.connections].sort((a, b) => {
    const pa = pins[a[0]]!;
    const pb = pins[a[1]]!;
    const qa = pins[b[0]]!;
    const qb = pins[b[1]]!;
    const distA = Math.hypot(pa.x - pb.x, pa.z - pb.z);
    const distB = Math.hypot(qa.x - qb.x, qa.z - qb.z);
    return distA - distB;
  });

  const nx = Math.max(3, Math.round((rect.x1 - rect.x0) / (opts.cell ?? 0.055)));
  const nz = Math.max(3, Math.round((rect.z1 - rect.z0) / (opts.cell ?? 0.055)));
  const sx = (rect.x1 - rect.x0) / nx;
  const sz = (rect.z1 - rect.z0) / nz;
  const cellX = (i: number) => rect.x0 + (i + 0.5) * sx;
  const cellZ = (j: number) => rect.z0 + (j + 0.5) * sz;
  const idx = (i: number, j: number) => j * nx + i;
  const cellI = (c: number) => c % nx;
  const cellJ = (c: number) => Math.floor(c / nx);

  // --- obstacles → grille -------------------------------------------------
  /** Cellules à l'intérieur d'un obstacle lui-même (jamais franchissables). */
  const inObstacle = new Uint8Array(nx * nz);
  /** Cellules dans la zone de sécurité autour des obstacles (franchissables
   * uniquement par le couloir de sortie de la broche qui les pose). */
  const inClearance = new Uint8Array(nx * nz);
  // Distance mesurée entre le CARRÉ de la cellule et l'empreinte (et non plus
  // le seul centre) : les segments entre centres de cellules consécutives
  // restant dans l'union des carrés, la gaine (rayon 0,01) ne peut plus
  // mordre une empreinte en passant « entre » deux centres libres. La garde
  // (0,012) reste strictement supérieure au rayon du câble.
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = cellX(i);
      const z = cellZ(j);
      for (const o of obstacles) {
        const dx = Math.max(o.x0 - (x + sx / 2), x - sx / 2 - o.x1, 0);
        const dz = Math.max(o.z0 - (z + sz / 2), z - sz / 2 - o.z1, 0);
        const d = Math.hypot(dx, dz);
        if (d === 0) {
          inObstacle[idx(i, j)] = 1;
          break;
        }
        if (d < clearance) inClearance[idx(i, j)] = 1;
      }
    }
  }
  /** Cellules occupées par un fil déjà posé (infranchissables). */
  const used = new Uint8Array(nx * nz);

  // Franchissabilité du couloir de sortie testée dans le MÊME référentiel que
  // le blocage : distance du carré de cellule au couloir < garde. Exiger le
  // centre dans le couloir condamnait la sortie — le disque d'un capot, un
  // peu plus large que le stub, étend sa bande de sécurité au-delà du couloir
  // et scellait la poche de la propre broche du fil (régression du routage
  // niveau 1).
  const inStub = (s: PlanRect | undefined, x: number, z: number): boolean =>
    !!s &&
    Math.hypot(
      Math.max(s.x0 - (x + sx / 2), x - sx / 2 - s.x1, 0),
      Math.max(s.z0 - (z + sz / 2), z - sz / 2 - s.z1, 0),
    ) < clearance;

  /** Obstacle franchissable pour un fil donné = zone de sécurité hors de ses couloirs. */
  const blockedFor = (stubA?: PlanRect, stubB?: PlanRect) => {
    return (c: number): boolean => {
      if (inObstacle[c]) return true;
      if (inClearance[c]) {
        const x = cellX(cellI(c));
        const z = cellZ(cellJ(c));
        if (!inStub(stubA, x, z) && !inStub(stubB, x, z)) return true;
      }
      return false;
    };
  };

  /** Trouve la cellule libre la plus proche (BFS au travers du bloqué). */
  const freeCellNear = (x: number, z: number, blocked: (c: number) => boolean): number => {
    const start = idx(
      clamp(Math.floor((x - rect.x0) / sx), 0, nx - 1),
      clamp(Math.floor((z - rect.z0) / sz), 0, nz - 1),
    );
    if (!blocked(start)) return start;
    const seen = new Set<number>([start]);
    const queue: number[] = [start];
    for (let head = 0; head < queue.length; head++) {
      const c = queue[head];
      const ci = cellI(c);
      const cj = cellJ(c);
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
        const n = idx(ni, nj);
        if (seen.has(n)) continue;
        seen.add(n);
        if (!blocked(n)) return n;
        queue.push(n);
      }
    }
    return -1;
  };

  /** Point de départ d'un fil : décalé hors de la zone de sécurité du composant. */
  const pushedPin = (p: PlanPin): PlanPoint => {
    const n = Math.hypot(p.dir[0], p.dir[1]) || 1;
    const dist = clearance + 0.3 * Math.max(sx, sz);
    return { x: p.x + (p.dir[0] / n) * dist, z: p.z + (p.dir[1] / n) * dist };
  };

  const routes: Array<PlanPoint[] | null> = [];
  const relaxed: boolean[] = [];
  let ok = true;

  for (const [ia, ib] of connections) {
    const pinA = pins[ia];
    const pinB = pins[ib];
    const effA = pushedPin(pinA);
    const effB = pushedPin(pinB);
    // Pour ce fil, la zone de sécurité n'est franchissable que dans le
    // couloir de sortie de ses deux broches (l'intérieur des pièces reste
    // toujours infranchissable).
    const blocked = blockedFor(pinA.stub, pinB.stub);
    // Dans le couloir de sortie de SES propres broches, un fil déjà posé peut
    // être chevauché : plusieurs fils vissés sur la même borne sortent par le
    // même couloir (comme sous une vraie cosse) et ne peuvent pas s'en
    // interdire l'accès. Ailleurs, les fils posés restent infranchissables.
    const inOwnStubCell = (c: number): boolean => {
      const x = cellX(cellI(c));
      const z = cellZ(cellJ(c));
      return inStub(pinA.stub, x, z) || inStub(pinB.stub, x, z);
    };
    const seed = freeCellNear(effA.x, effA.z, blocked);
    const goal = freeCellNear(effB.x, effB.z, blocked);
    if (seed < 0 || goal < 0) {
      routes.push(null);
      relaxed.push(false);
      ok = false;
      continue;
    }
    if (seed === goal) {
      // broches très proches : segment direct (sans obstacle entre elles).
      routes.push([
        { x: pinA.x, z: pinA.z },
        { x: pinB.x, z: pinB.z },
      ]);
      relaxed.push(false);
      continue;
    }

    // --- Dijkstra sur les états (cellule, direction d'arrivée) -------------
    // Un état = (cellule, direction de provenance) ; 8 slots par cellule, un
    // par direction de DIRS (4 suffisaient aux 4 droites mais les diagonales
    // débordaient sur la cellule suivante et corrompaient la reconstruction).
    const search = (ignoreUsed: boolean): { goalState: number; parent: Int32Array } => {
      const states = nx * nz * 8;
      const dist = new Float64Array(states).fill(Infinity);
      const parent = new Int32Array(states).fill(-1);
      const heap = new MinHeap();
      const seedDir = closestDirIndex(pinA.dir);
      const s0 = seed * 8 + seedDir;
      dist[s0] = 0;
      heap.push(0, s0);

      let goalState = -1;
      // Cellule franchissable par ce fil : libre, bout de son propre chemin,
      // dans le couloir de sortie d'une de ses broches (fils empilés sur une
      // même borne), ou — repli `relaxCrossing` — occupée par un fil posé.
      const freeOf = (c: number): boolean =>
        ignoreUsed || !used[c] || c === seed || c === goal || inOwnStubCell(c);
      while (heap.size > 0) {
        const [d, s] = heap.pop()!;
        if (d > dist[s] + 1e-9) continue;
        const cell = s >> 3;
        if (cell === goal) {
          goalState = s;
          break;
        }
        const dir = s & 7;
        const ci = cellI(cell);
        const cj = cellJ(cell);
        for (let nd = 0; nd < 8; nd++) {
          const ni = ci + DIRS[nd][0];
          const nj = cj + DIRS[nd][1];
          if (ni < 0 || nj < 0 || ni >= nx || nj >= nz) continue;
          const nc = idx(ni, nj);
          if (blocked(nc)) continue;
          if (!freeOf(nc)) continue;
          if (nd >= 4) {
            // Les diagonales ne coupent pas les coins d'une cellule bloquée ou
            // occupée : deux câbles ne peuvent ainsi se croiser sur un coin.
            const o1 = idx(ni, cj);
            const o2 = idx(ci, nj);
            if (blocked(o1) || blocked(o2) || !freeOf(o1) || !freeOf(o2)) continue;
          }
          const ns = nc * 8 + nd;
          const ndist = d + DIR_LEN[nd] * sx + turnPenalty(dir, nd, turnCost);
          if (ndist < dist[ns] - 1e-9) {
            dist[ns] = ndist;
            parent[ns] = s;
            heap.push(ndist, ns);
          }
        }
      }
      return { goalState, parent };
    };
    let found = search(false);
    let relaxedWire = false;
    if (found.goalState < 0 && opts.relaxCrossing) {
      // Derrière cette porte : le croisement plutôt que l'abandon. Ce fil
      // enjambrera des fils déjà posés (l'appelant les surélève).
      found = search(true);
      relaxedWire = found.goalState >= 0;
    }
    const goalState = found.goalState;
    const parent = found.parent;

    if (goalState < 0) {
      routes.push(null);
      relaxed.push(false);
      ok = false;
      continue;
    }

    // --- reconstruction + occupation des cellules --------------------------
    const chain: number[] = [];
    for (let s = goalState; s !== -1; s = parent[s]) {
      chain.push(s >> 3);
    }
    chain.reverse();
    for (const c of chain) {
      if (c !== seed && c !== goal) used[c] = 1;
    }

    const pts: PlanPoint[] = [{ x: pinA.x, z: pinA.z }];
    for (const c of chain) pts.push({ x: cellX(cellI(c)), z: cellZ(cellJ(c)) });
    pts.push({ x: pinB.x, z: pinB.z });

    // Points intermédiaires alignés supprimés.
    const route: PlanPoint[] = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const a = route[route.length - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const cross = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
      if (Math.abs(cross) > 1e-9) route.push(b);
    }
    route.push(pts[pts.length - 1]);
    routes.push(route);
    relaxed.push(relaxedWire);
  }

  return { ok, routes, relaxed };
}
