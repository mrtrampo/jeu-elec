/**
 * Script d'ouverture du jeu (étapes #00-#07 du scénario auteur,
 * docs/prise-en-main.md § 4) — machine à étapes **pure**, testable sans DOM,
 * alimentée par les fermetures réelles du joueur. Chaque étape ne démarre
 * qu'à la fermeture de la précédente : l'élève ne voit jamais deux pédagogies
 * en même temps.
 *
 * Étapes réalisées ici (tronçon B) : #01 tutoriel « But du jeu », #02 vitrine
 * de la pile, #03 tutoriel « La pile », #04 vitrine de l'ampoule, #05
 * tutoriel « L'ampoule », #06 montage 3 s du premier circuit, #07 tutoriel
 * « Circuit électrique », #08 didacticiel guidé scène 3D (les six commandes,
 * voir coach.ts) et #09 tutoriel « Scène 3D ». Le didacticiel schéma #10+
 * prolongera `tuto-scene3d` (tronçons D-E) ; les niveaux 2-4 (#17-#24)
 * prolongeront la suite (tronçon F).
 */

export type OpeningStep =
  /** Sauvegarde antérieure au script ou script terminé pour ce joueur. */
  | 'off'
  /** #01 — page « But du jeu » (scène vide, panneau replié). */
  | 'tuto-objectif'
  /** #02 — vitrine 3D « Vous avez trouvé une pile ». */
  | 'vitrine-pile'
  /** #03 — page « La pile ». */
  | 'tuto-pile'
  /** #04 — vitrine 3D « Vous avez trouvé une ampoule ». */
  | 'vitrine-ampoule'
  /** #05 — page « L'ampoule ». */
  | 'tuto-ampoule'
  /** #06 — animation de montage (planche, puis pile + ampoule). */
  | 'montage'
  /** #07 — page « Le circuit électrique ». */
  | 'tuto-circuit'
  /** #08 — didacticiel guidé scène 3D : six gestes vécus (coach.ts). */
  | 'didac-scene'
  /** #09 — page « Scène 3D » : les commandes viennent d'être vécues. */
  | 'tuto-scene3d'
  /** #10 — didacticiel guidé schéma : treize gestes vécus (coach.ts). */
  | 'didac-schema'
  /** #11 — page « Tracer le schéma » : les gestes du plan viennent d'être faits. */
  | 'tuto-schema'
  /** #13 — invitation à finir le niveau : le but est tracé en doré sur le plan. */
  | 'golden'
  /** Script terminé (ne se rejoue pas, même après « Recommencer »). */
  | 'done';

/** Première étape pour toute sauvegarde neuve. */
export const OPENING_FIRST: OpeningStep = 'tuto-objectif';

const ALL_STEPS: readonly OpeningStep[] = [
  'off',
  'tuto-objectif',
  'vitrine-pile',
  'tuto-pile',
  'vitrine-ampoule',
  'tuto-ampoule',
  'montage',
  'tuto-circuit',
  'didac-scene',
  'tuto-scene3d',
  'didac-schema',
  'tuto-schema',
  'golden',
  'done',
];

/**
 * Ordre canonique du script, de la première étape à la dernière (`off` et
 * `done` compris en borne). Sert à l'écran pour savoir si une étape en suit
 * une autre — par exemple à partir de « didac-schema », le panneau de tracé
 * ne se replie plus jamais.
 */
export const OPENING_PATH: readonly OpeningStep[] = ALL_STEPS;

export type OpeningEvent =
  /** Le joueur ferme la fenêtre du tutoriel (quelle qu'en soit la cause). */
  | 'tutorial-closed'
  /** Le joueur ferme la vitrine (« Continuer »). */
  | 'vitrine-closed'
  /** L'animation de montage est terminée. */
  | 'montage-done'
  /** Le didacticiel guidé (#08 scène, #10 schéma) est terminé ou passé. */
  | 'didac-done';

/** Transitions canoniques : un événement qui ne colle pas à l'étape ne fait rien. */
const NEXT: Partial<Record<OpeningStep, Partial<Record<OpeningEvent, OpeningStep>>>> = {
  'tuto-objectif': { 'tutorial-closed': 'vitrine-pile' },
  'vitrine-pile': { 'vitrine-closed': 'tuto-pile' },
  'tuto-pile': { 'tutorial-closed': 'vitrine-ampoule' },
  'vitrine-ampoule': { 'vitrine-closed': 'tuto-ampoule' },
  'tuto-ampoule': { 'tutorial-closed': 'montage' },
  montage: { 'montage-done': 'tuto-circuit' },
  'tuto-circuit': { 'tutorial-closed': 'didac-scene' },
  'didac-scene': { 'didac-done': 'tuto-scene3d' },
  'tuto-scene3d': { 'tutorial-closed': 'didac-schema' },
  'didac-schema': { 'didac-done': 'tuto-schema' },
  'tuto-schema': { 'tutorial-closed': 'golden' },
  // #13 « golden » n'a pas d'événement : c'est la réussite du niveau qui
  // clôt le script (main.ts marque `done` à la validation).
};

/** L'étape `step` est-elle à `from` ou après elle dans le scénario ? */
export function openingAtOrAfter(step: OpeningStep, from: OpeningStep): boolean {
  return ALL_STEPS.indexOf(step) >= ALL_STEPS.indexOf(from);
}

/** Étape suivante si `event` claque à l'étape courante ; sinon l'étape inchangée. */
export function openingNext(step: OpeningStep, event: OpeningEvent): OpeningStep {
  return NEXT[step]?.[event] ?? step;
}

/** Le script tient-il encore le jeu (ni ancien joueur, ni script fini) ? */
export function openingActive(step: OpeningStep): boolean {
  return step !== 'off' && step !== 'done';
}

/** Objet à mettre en vitrine à cette étape (#02/#04), sinon null. */
export function openingVitrineKind(step: OpeningStep): 'battery' | 'lamp' | null {
  if (step === 'vitrine-pile') return 'battery';
  if (step === 'vitrine-ampoule') return 'lamp';
  return null;
}

/** Page du tutoriel que cette étape ouvre, sinon null. */
export function openingTutorialPage(step: OpeningStep): string | null {
  switch (step) {
    case 'tuto-objectif':
      return 'objectif';
    case 'tuto-pile':
      return 'pile';
    case 'tuto-ampoule':
      return 'lampe';
    case 'tuto-circuit':
      return 'circuit';
    case 'tuto-scene3d':
      return 'scene3d';
    case 'tuto-schema':
      return 'schema';
    default:
      return null;
  }
}

/** Valeur persistée lisible (le reset complet repart du début du script). */
export function normalizeOpening(raw: unknown): OpeningStep | undefined {
  return ALL_STEPS.includes(raw as OpeningStep) ? (raw as OpeningStep) : undefined;
}
