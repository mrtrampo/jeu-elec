/**
 * Déblocage séquentiel des niveaux : la campagne est linéaire, on ne peut
 * accéder qu'aux niveaux déjà réussis et au premier des non réussis
 * (le niveau « à jouer »).
 */
import { UnionFind } from './unionfind';
import type { LevelDef } from './types';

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

/**
 * Score de complexité d'un niveau, même formule que le scorer hors dépôt
 * (`scripts/score-levels.ts`) : lampes, interrupteurs, branches parallèles,
 * longueur de fil cible et indices. Sert à l'histogramme de la fenêtre des
 * niveaux ; garder les deux formules synchronisées.
 */
export function levelComplexity(level: LevelDef): number {
  const lamps = level.components.filter((c) => c.kind === 'lamp').length;
  const switches = level.components.filter((c) => c.kind === 'switch').length;
  // Graphe « composants ↔ netpoints » : un nœud par composant et par groupe
  // de bornes reliées ; le rang cyclomatique donne le nombre de boucles.
  const uf = new UnionFind();
  for (const [a, b] of level.links) uf.union(a, b);
  const nets = new Set<string>();
  const edges = new Set<string>();
  for (const c of level.components) {
    for (const t of c.terms) {
      const net = uf.find(`${c.id}.${t}`);
      nets.add(net);
      edges.add(`${c.id}|${net}`); // borne reliée à plusieurs liens : même arête
    }
  }
  const loops = edges.size - (level.components.length + nets.size) + 1;
  const branches = Math.max(0, loops - 1);
  const score =
    lamps * 3 +
    switches * 6 +
    branches * 8 +
    (level.wireTarget ?? 0) * 0.5 +
    level.hints.length * 2 +
    (lamps >= 4 ? 5 : 0);
  return Math.round(score * 10) / 10;
}
