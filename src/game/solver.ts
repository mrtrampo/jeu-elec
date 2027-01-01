import type { LevelDef, SimState } from './types';
import { parseTerminal } from './types';
import { UnionFind } from './unionfind';

// ---- Conventions de simulation (v1, 6e-5e) ----

/** Tension de la pile, idéale (V). */
export const BATTERY_VOLTAGE = 6;
/** Courant nominal d'une lampe : pleine lumière à 6 V (A). */
export const LAMP_NOMINAL_CURRENT = 0.1;
/** Résistance d'une lampe : 6 V / 0,1 A = 60 Ω. */
export const LAMP_RESISTANCE = BATTERY_VOLTAGE / LAMP_NOMINAL_CURRENT;
/** Interrupteur fermé : quasi fil, mais une pincée de résistance pour voir les courts-circuits (Ω). */
export const SWITCH_RESISTANCE = 0.01;
/**
 * Résistance interne de la pile (Ω). Une pile réelle n'est PAS idéale :
 * sans elle, un court-circuit laisse 6 V aux bornes et les lampes continueraient
 * de briller à fond, ce qu'on n'observe jamais en vrai (la tension s'effondre,
 * toutes les lampes s'éteignent, la pile et les fils chauffent). 0,5 Ω :
 * négligeable en usage normal (lampe unique : 0,0992 A pour 0,1 A nominal,
 * luminosité 0,98) mais un court-circuit à ~12 A bien réel.
 */
export const BATTERY_INTERNAL_RESISTANCE = 0.5;
/** Au-delà de ce courant de pile : court-circuit (A). */
export const SHORT_CIRCUIT_CURRENT = 10 * LAMP_NOMINAL_CURRENT;
/** Fuite minuscule vers la masse : évite les matrices singulières (îlots flottants). */
const LEAK = 1e-6;

export interface SimResult {
  /** id d'ampoule -> luminosité 0..1, proportionnelle à P/P_nominal = (I/I_nominal)².
   * Deux lampes identiques en série sur 6 V : ~0,25 chacune (pédagogiquement voulu). */
  brightness: Record<string, number>;
  /** id de composant -> courant qui le traverse (A, signe = sens terminal a→b). */
  currents: Record<string, number>;
  /** La pile est court-circuitée (boucle sans lampe). */
  shortCircuit: boolean;
  /** Courant débité par la pile (A). */
  batteryCurrent: number;
}

interface Branch {
  /** clé de borne « compId.term » */
  a: string;
  b: string;
  /** conductance (siemens) ; null = branche hors circuit (ouverte) */
  g: number | null;
  kind: 'battery' | 'lamp' | 'switch';
  id: string;
}

/** Élimination de Gauss avec pivot partiel. */
export function solveLinear(A: number[][], y: number[]): number[] {
  const n = y.length;
  const M = A.map((row, i) => [...row, y[i]!]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[piv]![col]!)) piv = r;
    if (piv !== col) [M[col], M[piv]] = [M[piv]!, M[col]!];
    const d = M[col]![col]!;
    // Garde-fou : pivot nul → matrice singulière (nœud flottant, boucle de
    // sources de tension). On lève une erreur explicite plutôt que de
    // propager NaN/Infinity silencieusement.
    if (Math.abs(d) < 1e-12) {
      throw new Error(`Matrice singulière : pivot nul à la colonne ${col}.`);
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r]![col]! / d;
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r]![c]! -= f * M[col]![c]!;
    }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}

/**
 * Résout le circuit : analyse nodale modifiée (MNA) sur le graphe réduit
 * (fils fusionnés en nœuds via union-find). Les graphes de niveau sont
 * minuscules (≤ ~12 branches) : une élimination de Gauss suffit.
 *
 * Modèle : pile idéale (nœuds imposés) ; lampe = résistance ; interrupteur
 * fermé = (presque) fil ; interrupteur ouvert et ampoule dévissée = coupure.
 */
export function simulate(level: LevelDef, state: SimState): SimResult {
  const battery = level.components.find((c) => c.kind === 'battery');
  if (!battery) throw new Error(`Niveau ${level.id} sans pile.`);

  const branches: Branch[] = [];
  for (const c of level.components) {
    const [ta, tb] = c.terms;
    if (c.kind === 'battery') {
      branches.push({ a: `${c.id}.${ta}`, b: `${c.id}.${tb}`, g: null, kind: 'battery', id: c.id });
    } else if (c.kind === 'lamp') {
      const present = state.present[c.id] ?? c.initialPresent ?? true;
      branches.push({
        a: `${c.id}.${ta}`,
        b: `${c.id}.${tb}`,
        g: present ? 1 / LAMP_RESISTANCE : null,
        kind: 'lamp',
        id: c.id,
      });
    } else {
      const closed = state.closed[c.id] ?? c.initialClosed ?? false;
      branches.push({
        a: `${c.id}.${ta}`,
        b: `${c.id}.${tb}`,
        g: closed ? 1 / SWITCH_RESISTANCE : null,
        kind: 'switch',
        id: c.id,
      });
    }
  }

  // Fusion des bornes reliées par les fils cachés.
  const uf = new UnionFind();
  for (const br of branches) {
    uf.add(br.a);
    uf.add(br.b);
  }
  for (const link of level.links) {
    const [a, b] = link;
    parseTerminal(a!);
    parseTerminal(b!);
    uf.add(a!);
    uf.add(b!);
    uf.union(a!, b!);
  }

  const nodeOf = new Map<string, number>();
  const nodeOfKey = (key: string): number => {
    const root = uf.find(key);
    let n = nodeOf.get(root);
    if (n === undefined) {
      n = nodeOf.size;
      nodeOf.set(root, n);
    }
    return n;
  };
  for (const br of branches) {
    nodeOfKey(br.a);
    nodeOfKey(br.b);
  }

  const batt = branches.find((b) => b.kind === 'battery')!;
  const posNode = nodeOfKey(batt.a); // borne « pos » (+) de la pile
  const negNode = nodeOfKey(batt.b); // borne « neg » (−) de la pile

  // Pile réelle = électromotrice idéale (6 V entre ses électrodes) + résistance
  // interne r répartie par moitiés de chaque côté. Les BORNES de la pile sont
  // donc des nœuds libres : c'est leur tension qui s'effondre en court-circuit,
  // éteignant les lampes comme sur une vraie pile.
  const emfPosKey = `${battery.id}\u0000emf+`;
  const emfNegKey = `${battery.id}\u0000emf-`;
  uf.add(emfPosKey);
  uf.add(emfNegKey);
  const emfPosNode = nodeOfKey(emfPosKey);
  const emfNegNode = nodeOfKey(emfNegKey);
  const gInternal = 2 / BATTERY_INTERNAL_RESISTANCE;
  const internal: Array<[number, number, number]> = [
    [emfPosNode, posNode, gInternal],
    [emfNegNode, negNode, gInternal],
  ];

  // Nœuds à tension imposée : les deux électrodes internes (0 V et −6 V).
  const fixed = new Map<number, number>();
  fixed.set(emfPosNode, 0);
  fixed.set(emfNegNode, -BATTERY_VOLTAGE);

  const freeList = [...nodeOf.values()].filter((n) => !fixed.has(n));
  const freeIndex = new Map<number, number>();
  freeList.forEach((n, i) => freeIndex.set(n, i));
  const n = freeList.length;

  const A: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const rhs = new Array<number>(n).fill(0);
  // Assemblage KCL : Σ (Vn − Vvoisin)·g = 0 sur chaque nœud libre.
  for (let i = 0; i < n; i++) {
    A[i]![i]! += LEAK; // fuite de chaque nœud libre vers la masse
  }
  for (const br of branches) {
    if (br.g === null) continue;
    const p = nodeOfKey(br.a);
    const q = nodeOfKey(br.b);
    if (p === q) continue;
    const ip = freeIndex.get(p);
    const iq = freeIndex.get(q);
    const fp = fixed.get(p);
    const fq = fixed.get(q);
    // KCL sur chaque nœud libre : Σ (Vn − Vvoisin)·g = 0
    if (ip !== undefined) {
      A[ip]![ip]! += br.g;
      if (iq !== undefined) A[ip]![iq]! -= br.g;
      else if (fq !== undefined) rhs[ip]! += br.g * fq;
    }
    if (iq !== undefined) {
      A[iq]![iq]! += br.g;
      if (ip !== undefined) A[iq]![ip]! -= br.g;
      else if (fp !== undefined) rhs[iq]! += br.g * fp;
    }
  }
  // Résistance interne de la pile : électromotrice (imposée) → bornes (libres).
  for (const [p, q, g] of internal) {
    const ip = freeIndex.get(p);
    const iq = freeIndex.get(q);
    const fp = fixed.get(p);
    const fq = fixed.get(q);
    if (ip !== undefined) {
      A[ip]![ip]! += g;
      if (iq !== undefined) A[ip]![iq]! -= g;
      else if (fq !== undefined) rhs[ip]! += g * fq;
    }
    if (iq !== undefined) {
      A[iq]![iq]! += g;
      if (ip !== undefined) A[iq]![ip]! -= g;
      else if (fp !== undefined) rhs[iq]! += g * fp;
    }
  }
  const vFree = n > 0 ? solveLinear(A, rhs) : [];
  const voltage = (node: number): number => fixed.get(node) ?? vFree[freeIndex.get(node)!] ?? 0;

  // Courants par branche (sens a → b).
  const currents: Record<string, number> = {};
  for (const br of branches) {
    if (br.g === null) {
      currents[br.id] = 0;
      continue;
    }
    const va = voltage(nodeOfKey(br.a));
    const vb = voltage(nodeOfKey(br.b));
    const i = (va - vb) * br.g;
    // La fuite qui assure le conditionnement de la matrice ne doit produire
    // aucun courant observable : sous le seuil, le circuit est coupé.
    currents[br.id] = Math.abs(i) < 1e-4 ? 0 : i;
  }

  // Courant de pile = courant traversant la résistance interne (seul chemin
  // entre l'électromotrice et le circuit extérieur). Il est fini même en
  // court-circuit direct : 6 V / 0,5 Ω = 12 A, pas l'infini du modèle idéal.
  let batteryCurrent = Math.abs((0 - voltage(posNode)) * gInternal);
  if (batteryCurrent < 1e-4) batteryCurrent = 0; // la fuite de conditionnement reste invisible
  // Le courant de la pile est consigné comme les autres : la 3D s'en sert pour
  // faire rougir la pile quand elle débite un courant de court-circuit.
  currents[batt.id] = batteryCurrent;

  const brightness: Record<string, number> = {};
  for (const c of level.components) {
    if (c.kind !== 'lamp') continue;
    const present = state.present[c.id] ?? c.initialPresent ?? true;
    const i = Math.abs(currents[c.id] ?? 0);
    const r = i / LAMP_NOMINAL_CURRENT;
    brightness[c.id] = present ? Math.min(1, r * r) : 0;
  }

  return {
    brightness,
    currents,
    shortCircuit: batteryCurrent > SHORT_CIRCUIT_CURRENT,
    batteryCurrent,
  };
}
