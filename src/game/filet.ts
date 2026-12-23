/**
 * Filet en cours de partie (docs/prise-en-main.md § 5) : la logique pure des
 * filet de sécurité qui viennent au-devant de l'élève bloqué ou passif,
 * hors script d'ouverture. Les horloges, le DOM et les fenêtres vivent dans
 * main.ts ; ce fichier ne fait que décider **quand quoi se propose** — et ne
 * clique jamais à la place du joueur.
 */

/** Veille d'inactivité : indication muette (surlignage façon coach) après 20 s. */
export const IDLE_TARGET_MS = 20_000;
/** Veille d'inactivité : toast d'amorce + flèche vers la réserve après 45 s. */
export const IDLE_TOAST_MS = 45_000;
/** La veille d'inactivité ne s'exerce que sur les 10 premiers rangs. */
export const IDLE_LEVELS = 10;
/** Texte exact du toast des 45 s (dicté par la spec § 5). */
export const IDLE_TOAST_TEXT = 'Tu peux commencer par poser pile et lampe sur le plan.';

/** Modale « bloqué » : à la 3ᵉ occurrence d'erreurs dans le même niveau. */
export const MODAL_OCCURRENCES = 3;
/** Impasse : visite guidée proposée après 4 échecs de suite… */
export const IMPASSE_FAILS = 4;
/** …ou après 2 minutes de plan vide. */
export const IMPASSE_EMPTY_MS = 120_000;

/**
 * Cible muette de l'inactivité : plan vide → la réserve (d'où l'on tire pile
 * et lampe), plan déjà engagé → le plan lui-même. Réutilise les cibles du
 * coach (`palette` / `board`), sans jamais inventer de guidage nouveau.
 */
export function idleTarget(planEmpty: boolean): 'palette' | 'board' {
  return planEmpty ? 'palette' : 'board';
}

/** La veille d'inactivité regarde-t-elle ce rang (0 = niveau 1) ? */
export function idleWatchEnabled(levelIndex: number): boolean {
  return levelIndex < IDLE_LEVELS;
}

/**
 * La modale « Tu sembles bloqué » se propose-t-elle ? À la 3ᵉ occurrence
 * d'erreurs du niveau, **une seule fois par niveau**, et jamais si l'élève a
 * coché « Ne plus proposer cette fenêtre ».
 */
export function wantsStuckModal(o: { count: number; modalSeen: boolean; off: boolean }): boolean {
  return !o.off && !o.modalSeen && o.count >= MODAL_OCCURRENCES;
}

/**
 * La « visite guidée » se propose-t-elle ? Après 4 échecs de suite ou 2 min
 * de plan vide — une seule fois par niveau (mémorisé même après « Recommencer »).
 */
export function wantsImpasseVisit(o: { fails: number; emptyMs: number; seen: boolean }): boolean {
  if (o.seen) return false;
  return o.fails >= IMPASSE_FAILS || o.emptyMs >= IMPASSE_EMPTY_MS;
}
