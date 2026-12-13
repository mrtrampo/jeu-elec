/**
 * Déblocage séquentiel des niveaux : la campagne est linéaire, on ne peut
 * accéder qu'aux niveaux déjà réussis et au premier des non réussis
 * (le niveau « à jouer »).
 *
 * Contient aussi la formule de complexité des niveaux (histogramme de la
 * fenêtre des niveaux et script de classement) : score = composantes
 * matérielles (lampes, interrupteurs, branches parallèles, fil, indices)
 * + bonus pédagogiques (strategies de câblage : série, mixte série +
 * parallèle, court-circuit, détournement), ces derniers DETECTÉS PAR
 * SIMULATION du solveur sur toutes les combinaisons d'interrupteurs —
 * jamais devinés à partir des métadonnées du niveau.
 */
import { simulate } from './solver';
import { UnionFind } from './unionfind';
import type { LevelDef, SimState } from './types';

/** Index du premier niveau non réussi ; `levelIds.length` si tout est réussi. */
export function firstUnsolvedIndex(levelIds: string[], solved: string[]): number {
  for (let i = 0; i < levelIds.length; i++) {
    if (!solved.includes(levelIds[i]!)) return i;
  }
  return levelIds.length;
}

/** Le niveau d'index `i` est-il accessible (réussi, ou level « à jouer ») ? */
export function isAccessible(levelIds: string[], solved: string[], i: number): boolean {
  if (i < 0 || i >= levelIds.length) return false;
  return solved.includes(levelIds[i]!) || i === firstUnsolvedIndex(levelIds, solved);
}

/** Stratégies de câblage présentes ou possibles dans un niveau. */
export interface Strategies {
  /** Deux composants au moins en série (nœud de degré 2 dans le graphe réduit). */
  series: boolean;
  /** Au moins une branche parallèle (rang cyclomatique > 1). */
  parallel: boolean;
  /** Série ET parallèle dans le même circuit. */
  mixed: boolean;
  /** Un état des clés met la pile en court-circuit. */
  shortCircuit: boolean;
  /** Fermer une clé éteint une lampe allumée sans court-circuit de pile (détournement). */
  shunt: boolean;
  /** Deux branches parallèles ou plus (« plusieurs parties en parallèle »). */
  multiBranch: boolean;
}

/** Une partie additive du score, affichable en segment de l'histogramme. */
export interface ScorePart {
  key: string;
  label: string;
  /** Détail lisible (survol) : « 2 × 6 = 12 » ou « mixte +10, cc +10 ». */
  detail: string;
  value: number;
}

export interface ComplexityBreakdown {
  total: number;
  parts: ScorePart[];
  strategies: Strategies;
}

/** Lampes allumées au seuil pédagogique (lumière visible). */
const LIT = 0.01;

/**
 * Graphe réduit « composants ↔ netpoints » : un nœud par composant et par
 * groupe de bornes reliées ; le rang cyclomatique donne le nombre de boucles
 * (1 = maille série unique, +1 par branche parallèle).
 */
function reducedGraph(level: LevelDef) {
  const uf = new UnionFind();
  for (const [a, b] of level.links) uf.union(a, b);
  const nets = new Set<string>();
  const edges = new Set<string>();
  /** netpoint -> ids des composants qui y relient une borne. */
  const compsByNet = new Map<string, Set<string>>();
  for (const c of level.components) {
    for (const t of c.terms) {
      const net = uf.find(`${c.id}.${t}`);
      nets.add(net);
      edges.add(`${c.id}|${net}`); // borne reliée à plusieurs liens : même arête
      let s = compsByNet.get(net);
      if (!s) compsByNet.set(net, (s = new Set()));
      s.add(c.id);
    }
  }
  const loops = edges.size - (level.components.length + nets.size) + 1;
  const branches = Math.max(0, loops - 1);
  // Degré d'un netpoint = nombre de composants distincts qui s'y rejoignent ;
  // degré 2 => les deux composants sont en série (courant identique forcé).
  const hasSeriesPair = [...compsByNet.values()].some((s) => s.size === 2);
  return { branches, hasSeriesPair };
}

/**
 * Détecte les stratégies de câblage en simulant le circuit sur TOUTES les
 * combinaisons d'interrupteurs (ampules vissées) : le court-circuit et le
 * détournement ne se lisent pas dans la topologie, seul le solveur DC les
 * révèle. Coût négligeable : ≤ 3 interrupteurs sur la collection (8 états).
 */
export function detectStrategies(level: LevelDef): Strategies {
  const { branches, hasSeriesPair } = reducedGraph(level);
  const switches = level.components.filter((c) => c.kind === 'switch');
  const lamps = level.components.filter((c) => c.kind === 'lamp');

  const litSet = (s: SimState): Set<string> => {
    const res = simulate(level, s);
    return new Set(lamps.filter((l) => (res.brightness[l.id] ?? 0) >= LIT).map((l) => l.id));
  };
  const isShort = (s: SimState): boolean => simulate(level, s).shortCircuit;
  const state = (closed: Record<string, boolean>): SimState => ({
    closed,
    present: Object.fromEntries(lamps.map((l) => [l.id, true])),
  });

  let shortCircuit = false;
  let shunt = false;
  const n = switches.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const closed: Record<string, boolean> = {};
    switches.forEach((s, i) => (closed[s.id] = (mask >> i) % 2 === 1));
    if (simulate(level, state(closed)).shortCircuit) shortCircuit = true;
  }
  // Détournement : passer d'une clé ouverte à fermée éteint une lampe qui
  // brillait, SANS provoquer le court-circuit de la pile (le courant est
  // détourné par la clé, la suite du circuit continue de tourner).
  if (lamps.length > 0 && n > 0) {
    for (let k = 0; k < n; k++) {
      const others = switches.filter((_, i) => i !== k);
      for (let mask = 0; mask < 1 << others.length; mask++) {
        const base: Record<string, boolean> = {};
        others.forEach((s, i) => (base[s.id] = (mask >> i) % 2 === 1));
        const s0 = state({ ...base, [switches[k]!.id]: false });
        const s1 = state({ ...base, [switches[k]!.id]: true });
        if (isShort(s1)) continue; // extinction par court-circuit : déjà comptée « cc »
        const before = litSet(s0);
        const after = litSet(s1);
        if (before.size > 0 && before.size > after.size) {
          shunt = true;
          break;
        }
      }
      if (shunt) break;
    }
  }

  return {
    series: hasSeriesPair,
    parallel: branches >= 1,
    mixed: hasSeriesPair && branches >= 1,
    shortCircuit,
    shunt,
    multiBranch: branches >= 2,
  };
}

/**
 * Détail du score de complexité d'un niveau (voir `levelComplexity`) :
 * chaque partie est affichable telle quelle (segment d'histogramme,
 * infobulle). Formule unique, partagée avec `scripts/score-levels.ts`.
 */
export function complexityBreakdown(level: LevelDef): ComplexityBreakdown {
  const lamps = level.components.filter((c) => c.kind === 'lamp').length;
  const switches = level.components.filter((c) => c.kind === 'switch').length;
  const { branches } = reducedGraph(level);
  const strategies = detectStrategies(level);
  const wire = level.wireTarget ?? 0;
  const hints = level.hints.length;

  const strategyBits: string[] = [];
  let strategyPoints = 0;
  if (strategies.series) {
    strategyPoints += 4;
    strategyBits.push('série +4');
  }
  if (strategies.mixed) {
    strategyPoints += 10;
    strategyBits.push('mixte série+parallèle +10');
  }
  if (strategies.shortCircuit) {
    strategyPoints += 10;
    strategyBits.push('court-circuit possible +10');
  }
  if (strategies.shunt) {
    strategyPoints += 10;
    strategyBits.push('détournement possible +10');
  }
  if (lamps >= 4) {
    strategyPoints += 5;
    strategyBits.push(`${lamps} lampes +5`);
  }

  const parts: ScorePart[] = [];
  const push = (key: string, label: string, detail: string, value: number): void => {
    if (value > 0) parts.push({ key, label, detail, value });
  };
  push('lampes', 'Lampes', `${lamps} × 3 = ${lamps * 3}`, lamps * 3);
  push('interrupteurs', 'Interrupteurs', `${switches} × 6 = ${switches * 6}`, switches * 6);
  push(
    'branches',
    'Branches parallèles',
    branches > 0 ? `${branches} × 8 = ${branches * 8}` : 'circuit à maille unique',
    branches * 8,
  );
  push('strategies', 'Stratégies', strategyBits.join(', ') || 'aucune', strategyPoints);
  push('fil', 'Économie de fils', `${wire} × 0,5 = ${(wire * 0.5).toFixed(1)}`, wire * 0.5);
  push('indices', 'Indices', `${hints} × 2 = ${hints * 2}`, hints * 2);

  const total = Math.round(parts.reduce((s, p) => s + p.value, 0) * 10) / 10;
  return { total, parts, strategies };
}

/**
 * Score de complexité d'un niveau (détail : `complexityBreakdown`). Sert à
 * l'histogramme de la fenêtre des niveaux et au classement du script ;
 * `scripts/score-levels.ts` importe cette formule — plus rien n'est dupliqué.
 */
export function levelComplexity(level: LevelDef): number {
  return complexityBreakdown(level).total;
}
