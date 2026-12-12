/**
 * Déblocage séquentiel des niveaux : la campagne est linéaire, on ne peut
 * accéder qu'aux niveaux déjà réussis et au premier des non réussis
 * (le niveau « à jouer »).
 */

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
