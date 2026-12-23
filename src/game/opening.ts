/**
 * Script d'ouverture du jeu (étapes #00-#07 du scénario auteur,
 * docs/prise-en-main.md § 4) — machine à étapes **pure**, testable sans DOM,
 * alimentée par les fermetures réelles du joueur. Chaque étape ne démarre
 * qu'à la fermeture de la précédente : l'élève ne voit jamais deux pédagogies
 * en même temps.
 *
 * Étapes réalisées ici (tronçon B) : #01 vitrine de la pile (dès ½ seconde
 * après l'entrée sur le plateau rangé), #02 tutoriel « La pile », #03 vitrine
 * de l'ampoule, #04 tutoriel « L'ampoule », #05 montage du premier circuit
 * (planche, pièces, puis fils), #06 tutoriel « Circuit électrique », #07
 * cache des fils + tutoriel « But du jeu », #08 didacticiel guidé scène 3D
 * (les six commandes, voir coach.ts) et #09 tutoriel « Scène 3D ». Le
 * didacticiel schéma #10+ prolonge `tuto-scene3d` (tronçons D-E).
 *
 * Ordre décidé par l'auteur (arbitres des 23/12/2026) : le jeu s'ouvre sur
 * la TROUVAILLE (la pile sur son socle), pas sur une page lue ; et le « But du
 * jeu » n'arrive qu'au moment où le circuit tout câblé se recouvre de son
 * cache — le but (« tracer le schéma de ce que tu as vu ») se pose juste
 * avant de devoir le faire.
 *
 * Les niveaux 2-4 (#17-#24, tronçon F) ne sont pas des étapes de la machine :
 * `progress.opening` s'arrête à `done` (réussite du niveau 1). Les vitrines
 * « première découverte » de l'entrée du niveau (#17 au l2, #22 au l4) sont
 * décidées par la fonction pure `openingEntryVitrine`, rejouables
 * silencieusement tant que l'objet n'est pas récolté ; les fiches #18/#20/#23
 * restent l'auto-ouverture des pages pourvoyeuses, différée à la fermeture
 * de la vitrine.
 */

export type OpeningStep =
  /** Sauvegarde antérieure au script ou script terminé pour ce joueur. */
  | 'off'
  /** #01 — vitrine 3D « Vous avez trouvé une pile » : la première étape. */
  | 'vitrine-pile'
  /** #02 — page « La pile ». */
  | 'tuto-pile'
  /** #03 — vitrine 3D « Vous avez trouvé une ampoule ». */
  | 'vitrine-ampoule'
  /** #04 — page « L'ampoule ». */
  | 'tuto-ampoule'
  /** #05 — animation de montage (planche, pile + ampoule, puis les fils). */
  | 'montage'
  /** #06 — page « Le circuit électrique », sur le circuit câblé. */
  | 'tuto-circuit'
  /** #07 — le cache recouvre les fils ; page « But du jeu ». */
  | 'tuto-objectif'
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

/** Première étape pour toute sauvegarde neuve : la trouvaille avant la page. */
export const OPENING_FIRST: OpeningStep = 'vitrine-pile';

const ALL_STEPS: readonly OpeningStep[] = [
  'off',
  'vitrine-pile',
  'tuto-pile',
  'vitrine-ampoule',
  'tuto-ampoule',
  'montage',
  'tuto-circuit',
  'tuto-objectif',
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
  'vitrine-pile': { 'vitrine-closed': 'tuto-pile' },
  'tuto-pile': { 'tutorial-closed': 'vitrine-ampoule' },
  'vitrine-ampoule': { 'vitrine-closed': 'tuto-ampoule' },
  'tuto-ampoule': { 'tutorial-closed': 'montage' },
  montage: { 'montage-done': 'tuto-circuit' },
  // #06 fermée → #07 : le cache descend sur le circuit (les fils de preview
  // disparaissent) et la fiche « But du jeu » s'ouvre sur le plateau recouvert.
  'tuto-circuit': { 'tutorial-closed': 'tuto-objectif' },
  'tuto-objectif': { 'tutorial-closed': 'didac-scene' },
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

/** Objet à mettre en vitrine à cette étape (#01/#03), sinon null. */
export function openingVitrineKind(step: OpeningStep): 'battery' | 'lamp' | null {
  if (step === 'vitrine-pile') return 'battery';
  if (step === 'vitrine-ampoule') return 'lamp';
  return null;
}

/**
 * Vitrines « première découverte » de l'entrée d'un niveau (#17 et #22,
 * arbitre § 4.3-④) : la clé de collection que la vitrine présente, par id de
 * niveau. Ces deux objets remplacent leur carte de récompense — mais
 * seulement pour les sauvegardes nées avec le script (le demandeur vérifie
 * `progress.opening !== 'off'` avant d'appeler).
 */
export const ENTRY_VITRINES: Readonly<Record<string, string>> = {
  l2: 'ampoule-2',
  l4: 'interrupteur-1',
};

/**
 * Clé de collection que l'entrée de ce niveau doit mettre en vitrine, ou
 * null : seulement si le niveau est concerné et que l'objet n'est pas encore
 * récolté. Tant que la vitrine n'est pas fermée, la clé reste absente de la
 * moisson (voir `harvestCollectibles`) : réentrer au niveau la rejoue, sans
 * jamais la doublesigner.
 */
export function openingEntryVitrine(levelId: string, owned: ReadonlySet<string>): string | null {
  const key = ENTRY_VITRINES[levelId];
  return key !== undefined && !owned.has(key) ? key : null;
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
