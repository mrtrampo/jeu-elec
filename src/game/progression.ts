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
  /**
   * Commande sélective : une clé commande une seule lampe tandis qu'une autre
   * continue de briller (indépendance des dérivations). Distingue un
   * interrupteur général d'une clé perchée sur une seule branche — matériellement
   * identiques, pédagogiquement différents.
   */
  selective: boolean;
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
 * Nombre de branches parallèles du circuit (rang cyclomatique − 1) : 0 = maille
 * série unique, 1 = une route de dérivation, +1 par route supplémentaire.
 * Purement topologique (aucune simulation) : utilisé par l'album de collection.
 */
export function branchCount(level: LevelDef): number {
  return reducedGraph(level).branches;
}

/**
 * Détecte les stratégies de câblage en simulant le circuit sur TOUTES les
 * combinaisons d'interrupteurs (ampules vissées) : le court-circuit et le
 * détournement ne se lisent pas dans la topologie, seul le solveur DC les
 * révèle. Coût négligeable : ≤ 3 interrupteurs sur la collection (8 états).
 */
export function detectStrategies(level: LevelDef): Strategies {
  return analyzeStrategies(level).strategies;
}

/** Analyse interne : stratégies + amplitude du risque de court-circuit. */
function analyzeStrategies(level: LevelDef): { strategies: Strategies; ccStates: number } {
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
  let ccStates = 0;
  let shunt = false;
  let selective = false;
  const n = switches.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const closed: Record<string, boolean> = {};
    switches.forEach((s, i) => (closed[s.id] = (mask >> i) % 2 === 1));
    if (simulate(level, state(closed)).shortCircuit) {
      shortCircuit = true;
      ccStates++;
    }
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
  // Commande sélective : une clé qui change l'état d'exactement une lampe
  // pendant qu'au moins une autre lampe brille pareil avant et après — la
  // preuve par la simulation que les branches sont indépendantes. Les états
  // en court-circuit sont exclus (l'extinction y est un accident de cc).
  if (lamps.length > 1 && n > 0) {
    outer: for (let k = 0; k < n; k++) {
      const others = switches.filter((_, i) => i !== k);
      for (let mask = 0; mask < 1 << others.length; mask++) {
        const base: Record<string, boolean> = {};
        others.forEach((s, i) => (base[s.id] = (mask >> i) % 2 === 1));
        const s0 = state({ ...base, [switches[k]!.id]: false });
        const s1 = state({ ...base, [switches[k]!.id]: true });
        if (isShort(s0) || isShort(s1)) continue;
        const open = litSet(s0);
        const closed = litSet(s1);
        let changed = 0;
        for (const l of lamps) if (open.has(l.id) !== closed.has(l.id)) changed++;
        const common = [...open].filter((id) => closed.has(id)).length;
        if (changed === 1 && common >= 1) {
          selective = true;
          break outer;
        }
      }
    }
  }

  return {
    ccStates,
    strategies: {
      series: hasSeriesPair,
      parallel: branches >= 1,
      mixed: hasSeriesPair && branches >= 1,
      shortCircuit,
      shunt,
      multiBranch: branches >= 2,
      selective,
    },
  };
}

/**
 * Poids de la formule de complexité. Chaque famille d'éléments a un coût
 * MARGINAL strictement croissant (la 3e lampe coûte plus cher que la 2e…) :
 * la difficulté d'un circuit n'est pas linéaire dans le nombre de pièces, et
 * ces courbes raides gardent les niveaux riches en tête de campagne.
 */
export interface ScoreParams {
  /** Coût de la 1re, puis 2e, 3e, 4e lampe (strictement croissant). */
  lampMarginals: number[];
  /** Coût du 1er, puis 2e, 3e interrupteur. */
  switchMarginals: number[];
  /** Coût de la 1re, puis 2e, 3e branche parallèle. */
  branchMarginals: number[];
  /** Bonus stratégie : paire forcée en série. */
  series: number;
  /** Bonus stratégie : série + parallèle dans le même circuit. */
  mixed: number;
  /** Bonus stratégie : une clé commande une lampe, l'autre brille encore. */
  selective: number;
  /** Bonus stratégie : extinction par détournement (sans cc de pile). */
  shunt: number;
  /**
   * Surbonus « détournement subtil » : lampe court-circuitée pendant que la
   * pile reste saine. Le défaut y est **invisible** — rien ne chauffe, aucun
   * signal d'alarme, la lampe « grille mystérieusement » — alors que le
   * court-circuit, lui, s'annonce (consigne danger, pile qui chauffe). Cette
   * subtilité se découvre après le danger : le surbonus place le premier
   * détournement pur juste derrière le premier court-circuit, la règle
   * didactique « danger avant détournement » étant ainsi garantie par les
   * poids eux-mêmes (plus aucune réparation après tri).
   */
  shuntSubtle: number;
  /** Bonus court-circuit : base + prime par combinaison de clés débitant la pile. */
  ccBase: number;
  ccPerState: number;
  /** Coût par carreau d'objectif « Économie de fils ». */
  wire: number;
  /** Coût par indice (longueur de l'accompagnement prévu). */
  hint: number;
  /**
   * Bonus « clin d'œil du diable » (valeur à la main, pas une mesure de
   * complexité) : posé sur le niveau marqué `diable`, il le remonte pile dans
   * la grappe de score du rang 666, où sa clé de départage le fait atterrir
   * exactement en 666ᵉ position (voir `scripts/integrate-levels.ts`).
   */
  diable: number;
}

/**
 * Calibrage retenu par les essais (recherche aléatoire + raffinement sur les
 * 46 niveaux, classement vérifié par `scripts/score-levels.ts`). Contraintes
 * pédagogiques satisfaites : la tête didactique (circuit simple → série →
 * dérivation → interrupteur général → commande sélective) est les 7 premiers
 * scores strictement croissants ; le premier court-circuit tombe pile au
 * milieu de la campagne (rang 23/46) ; scores tous distincts (écarts ≥ 0,5,
 * sauf trois paires matériellement identiques) ; le niveau final reste le plus
 * dur. Chaque famille a des coûts marginaux strictement croissants. Sur la
 * campagne exhaustive (788 niveaux), le surbonus `shuntSubtle` est calibré
 * pour que le premier « détournement pur » suive immédiatement le premier
 * court-circuit (rang 37 → 38) : le tri canonique seul produit la séquence
 * didactique, sans réordonnancement après tri.
 */
export const DEFAULT_SCORE_PARAMS: ScoreParams = {
  lampMarginals: [3.5, 5.5, 17.5, 27],
  switchMarginals: [11.5, 33.5, 43.5],
  branchMarginals: [5.5, 15, 19],
  series: 5.5,
  mixed: 2.5,
  selective: 3,
  shunt: 13.5,
  shuntSubtle: 21.5,
  ccBase: 50.5,
  ccPerState: 0.5,
  wire: 1.5,
  hint: 1,
  diable: 1,
};

/** Somme des `count` premiers coûts marginaux (extrapolation raide au-delà). */
function marginalSum(marginals: number[], count: number): number {
  let v = 0;
  for (let i = 0; i < count; i++) {
    v +=
      i < marginals.length
        ? marginals[i]!
        : marginals[marginals.length - 1]! + 4 * (i - marginals.length + 1);
  }
  return v;
}

/**
 * Détail du score de complexité d'un niveau (voir `levelComplexity`) :
 * chaque partie est affichable telle quelle (segment d'histogramme,
 * infobulle). Formule unique, partagée avec `scripts/score-levels.ts`.
 */
export function complexityBreakdown(
  level: LevelDef,
  params: ScoreParams = DEFAULT_SCORE_PARAMS,
): ComplexityBreakdown {
  const lampCount = level.components.filter((c) => c.kind === 'lamp').length;
  const switchCount = level.components.filter((c) => c.kind === 'switch').length;
  const { branches } = reducedGraph(level);
  const { strategies, ccStates } = analyzeStrategies(level);
  const wire = level.wireTarget ?? 0;
  const hints = level.hints.length;

  const lamps = marginalSum(params.lampMarginals, lampCount);
  const switches = marginalSum(params.switchMarginals, switchCount);
  const branchPts = marginalSum(params.branchMarginals, branches);

  const strategyBits: string[] = [];
  let strategyPoints = 0;
  if (strategies.series) {
    strategyPoints += params.series;
    strategyBits.push(`série +${params.series}`);
  }
  if (strategies.mixed) {
    strategyPoints += params.mixed;
    strategyBits.push(`mixte série+parallèle +${params.mixed}`);
  }
  if (strategies.selective) {
    strategyPoints += params.selective;
    strategyBits.push(`commande sélective +${params.selective}`);
  }
  if (strategies.shunt) {
    strategyPoints += params.shunt;
    strategyBits.push(`détournement possible +${params.shunt}`);
    if (!strategies.shortCircuit) {
      strategyPoints += params.shuntSubtle;
      strategyBits.push(`détournement subtil (pile saine) +${params.shuntSubtle}`);
    }
  }
  if (strategies.shortCircuit) {
    const cc = params.ccBase + params.ccPerState * ccStates;
    strategyPoints += cc;
    strategyBits.push(`court-circuit possible +${cc}`);
  }

  const marginalDetail = (
    name: string,
    marginals: number[],
    count: number,
    total: number,
  ): string =>
    count === 0
      ? 'aucun'
      : count === 1
        ? `${name} ${marginals[0]} = ${total}`
        : `${count} ${name}s : ${marginals.slice(0, Math.min(count, marginals.length)).join(' + ')} = ${total}`;

  const parts: ScorePart[] = [];
  const push = (key: string, label: string, detail: string, value: number): void => {
    if (value > 0) parts.push({ key, label, detail, value });
  };
  push('lampes', 'Lampes', marginalDetail('lampe', params.lampMarginals, lampCount, lamps), lamps);
  push(
    'interrupteurs',
    'Interrupteurs',
    marginalDetail('interrupteur', params.switchMarginals, switchCount, switches),
    switches,
  );
  push(
    'branches',
    'Branches parallèles',
    branches > 0
      ? marginalDetail('branche', params.branchMarginals, branches, branchPts)
      : 'circuit à maille unique',
    branchPts,
  );
  push('strategies', 'Stratégies', strategyBits.join(', ') || 'aucune', strategyPoints);
  if (level.diable) {
    push(
      'diable',
      'Clin d’œil du diable',
      `calibrage du rang 666 +${params.diable}`,
      params.diable,
    );
  }
  push(
    'fil',
    'Économie de fils',
    `${wire} × ${params.wire} = ${(wire * params.wire).toFixed(1)}`,
    wire * params.wire,
  );
  push(
    'indices',
    'Indices',
    `${hints} × ${params.hint} = ${hints * params.hint}`,
    hints * params.hint,
  );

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
