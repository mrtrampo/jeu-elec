// ---------------------------------------------------------------------------
// Récompenses de fin de niveau : critères purs, sans DOM (l'affichage est
// fait par main.ts). Deux familles :
//  - les ampoules, fondées sur l'autonomie (réussite, indices) ;
//  - les badges, fondés sur la qualité du dessin (normes CEI, longueur).
// Règles de dessin vérifiables machine — R1 (orthogonal, symboles CEI, grille)
// et R2 (aucune borne libre) étant garanties par l'éditeur et la validation,
// il reste à contrôler :
//  R3 pas de croisement (point où 4 branches de fil se rejoignent — la norme
//     impose une jonction en T avec point de connection, pas un franchissement) ;
//  R4 pas de surcouche (une même arête-unité couverte par deux fils) ;
//  R5 pas de segment superflu (boucle de fils pure, sans composant, où deux
//     chemins relient les mêmes points : l'un des deux est un trait inutile).
// ---------------------------------------------------------------------------
import type { Schematic } from './graph';
import { ptKey, wireUnitSegments } from './graph';

/** Clé canonique d'une arête-unité (indépendante du sens a→b). */
function edgeKey(p: { x: number; y: number }, q: { x: number; y: number }): string {
  const a = ptKey(p);
  const b = ptKey(q);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/** Longueur totale des fils, en arêtes-unités de grille, doublons décomptés. */
export function wireLength(s: Schematic): number {
  const edges = new Set<string>();
  for (const [p, q] of wireUnitSegments(s)) edges.add(edgeKey(p, q));
  return edges.size;
}

/** R4 — une même arête-unité est couverte par deux segments distincts. */
export function hasOverlappingWires(s: Schematic): boolean {
  const seen = new Set<string>();
  for (const [p, q] of wireUnitSegments(s)) {
    const e = edgeKey(p, q);
    if (seen.has(e)) return true;
    seen.add(e);
  }
  return false;
}

/** R3 — un point de grille où quatre branches de fil se rejoignent (croix). */
export function hasCrossing(s: Schematic): boolean {
  const deg = new Map<string, number>();
  for (const [p, q] of wireUnitSegments(s)) {
    for (const p2 of [p, q]) deg.set(ptKey(p2), (deg.get(ptKey(p2)) ?? 0) + 1);
  }
  for (const n of deg.values()) if (n >= 4) return true;
  return false;
}

/**
 * R5 — un fil est superflu s'il forme une boucle de fils « pure » : le graphe
 * des fils seuls (composants non compris) contient un cycle, donc deux chemins
 * distincts relient les mêmes points et l'un d'eux n'apporte aucune connexion.
 */
export function hasRedundantWire(s: Schematic): boolean {
  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a)!.add(b);
  };
  for (const [p, q] of wireUnitSegments(s)) {
    link(ptKey(p), ptKey(q));
    link(ptKey(q), ptKey(p));
  }
  const visited = new Set<string>();
  const dfs = (u: string, parent: string | null): boolean => {
    visited.add(u);
    for (const v of adj.get(u) ?? []) {
      if (!visited.has(v)) {
        if (dfs(v, u)) return true;
      } else if (v !== parent) {
        return true;
      }
    }
    return false;
  };
  for (const node of adj.keys()) {
    if (!visited.has(node) && dfs(node, null)) return true;
  }
  return false;
}

/** État des trois règles de dessin encore variables (true = infraction). */
export interface NormsReport {
  overlap: boolean;
  crossing: boolean;
  redundant: boolean;
}

export function checkNorms(s: Schematic): NormsReport {
  return {
    overlap: hasOverlappingWires(s),
    crossing: hasCrossing(s),
    redundant: hasRedundantWire(s),
  };
}

/** Badge « Aux normes » : aucune infraction aux règles de dessin. */
export function meetsNorms(s: Schematic): boolean {
  const r = checkNorms(s);
  return !r.overlap && !r.crossing && !r.redundant;
}

/** Les quatre récompenses d'un niveau, dans l'ordre d'affichage. */
export interface Rewards {
  bulbSolved: boolean; // toujours accordée à la réussite
  bulbNoHint: boolean; // réussi sans avoir ouvert d'indice
  badgeNorms: boolean; // schéma conforme aux règles de dessin
  badgeEconomy: boolean; // longueur de fil <= objectif du niveau
}

export interface RewardInput {
  usedHint: boolean;
  schematic: Schematic;
  /** Objectif du niveau (absent ou nul => économie non évaluée). */
  wireTarget?: number;
}

/** Évaluation à la réussite (jamais pendant le brouillon). */
export function evaluateRewards(input: RewardInput): Rewards {
  return {
    bulbSolved: true,
    bulbNoHint: !input.usedHint,
    badgeNorms: meetsNorms(input.schematic),
    badgeEconomy:
      input.wireTarget !== undefined &&
      input.wireTarget > 0 &&
      wireLength(input.schematic) <= input.wireTarget,
  };
}

/** Union de deux évaluations : un acquis ne se perd jamais (« Recommencer »
 *  ne peut faire que mieux). */
export function mergeRewards(a: Rewards, b: Rewards): Rewards {
  return {
    bulbSolved: a.bulbSolved || b.bulbSolved,
    bulbNoHint: a.bulbNoHint || b.bulbNoHint,
    badgeNorms: a.badgeNorms || b.badgeNorms,
    badgeEconomy: a.badgeEconomy || b.badgeEconomy,
  };
}

/** Nombre de récompenses obtenues (0..4). */
export function rewardCount(r: Rewards): number {
  return (
    (r.bulbSolved ? 1 : 0) +
    (r.bulbNoHint ? 1 : 0) +
    (r.badgeNorms ? 1 : 0) +
    (r.badgeEconomy ? 1 : 0)
  );
}
