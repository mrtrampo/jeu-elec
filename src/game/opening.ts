/**
 * Script d'ouverture du jeu (prise en main progressive, docs/prise-en-main.md
 * § 4) — machine à étapes **pure**, testable sans DOM, alimentée par les
 * fermetures réelles du joueur et par les deux choix qu'il fait. Chaque étape
 * ne démarre qu'à la fermeture (ou au choix) de la précédente : l'élève ne voit
 * jamais deux pédagogies en même temps.
 *
 * Scénario (arbitre auteur du 30/12/2026) : la boîte se découvre **pièce par
 * pièce**, chaque trouvaille posée sur la planche commentée par une carte
 * superposée à la vue 3D — « Vous avez trouvé une pile », puis l'ampoule à
 * côté, puis les fils qui relient les deux en un circuit, puis le couvercle
 * qui masque le câblage. Vient la fiche « But du jeu » (« Compris »), la
 * lecture groupée des quatre premières pages du tutoriel, puis un **choix** :
 * jouer directement (« Commencer ») ou être guidé pas à pas (« Me montrer
 * comment jouer » — didacticiel scène 3D puis didacticiel du schéma). Les deux
 * branches convergent vers l'acquisition des pages « Scène 3D » et « Tracer le
 * schéma », puis l'invitation dorée à finir le niveau.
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
  /** La planche accueille la pile : pose animée, puis carte « Vous avez trouvé
   *  une pile ». */
  | 'pose-pile'
  /** L'ampoule se pose à côté de la pile (encore visible), puis sa carte. */
  | 'pose-ampoule'
  /** Les fils relient les deux pièces en un circuit, puis la carte « …forment
   *  un circuit ». */
  | 'pose-fils'
  /** Le couvercle descend et masque le câblage, puis sa carte. */
  | 'pose-couvercle'
  /** Le panneau se déplie avec le but en ombre dorée ; carte « Le but du jeu
   *  est d'interagir… » fermée par « Compris ». */
  | 'objectif'
  /** Lecture groupée des quatre pages « La pile », « L'ampoule », « Le circuit
   *  électrique », « But du jeu » (cf. `OPENING_TUTO_PAGES`). */
  | 'tuto-pages'
  /** Choix du joueur : « Commencer » ou « Me montrer comment jouer ». */
  | 'choix'
  /** Didacticiel guidé scène 3D : six gestes vécus (coach.ts). */
  | 'didac-scene'
  /** Didacticiel guidé schéma : treize gestes vécus (coach.ts). */
  | 'didac-schema'
  /** Acquisition des pages « Scène 3D » et « Tracer le schéma » — les deux
   *  branches du choix y convergent ; depuis ces pages on rejoue les
   *  didacticiels. */
  | 'acquisition'
  /** Invitation à finir le niveau : le but est tracé en doré sur le plan. */
  | 'golden'
  /** Script terminé (ne se rejoue pas, même après « Recommencer »). */
  | 'done';

/** Première étape pour toute sauvegarde neuve : la planche, puis la pile. */
export const OPENING_FIRST: OpeningStep = 'pose-pile';

const ALL_STEPS: readonly OpeningStep[] = [
  'off',
  'pose-pile',
  'pose-ampoule',
  'pose-fils',
  'pose-couvercle',
  'objectif',
  'tuto-pages',
  'choix',
  'didac-scene',
  'didac-schema',
  'acquisition',
  'golden',
  'done',
];

/**
 * Ordre canonique du script, de la première étape à la dernière (`off` et
 * `done` compris en borne). Sert à l'écran pour savoir si une étape en suit
 * une autre — par exemple à partir de « objectif », le panneau de tracé se
 * déplie et le but reste posé en doré.
 */
export const OPENING_PATH: readonly OpeningStep[] = ALL_STEPS;

export type OpeningEvent =
  /** Le joueur ferme une carte de découverte (« Continuer », ou « Compris »
   *  pour la fiche du but). */
  | 'card-closed'
  /** Le joueur ferme la fenêtre du tutoriel (quelle qu'en soit la cause). */
  | 'tutorial-closed'
  /** Choix « Commencer » : on joue directement. */
  | 'commencer'
  /** Choix « Me montrer comment jouer » : on enchaîne les didacticiels. */
  | 'me-montrer'
  /** Le didacticiel guidé (scène ou schéma) est terminé ou passé. */
  | 'didac-done';

/** Transitions canoniques : un événement qui ne colle pas à l'étape ne fait rien. */
const NEXT: Partial<Record<OpeningStep, Partial<Record<OpeningEvent, OpeningStep>>>> = {
  'pose-pile': { 'card-closed': 'pose-ampoule' },
  'pose-ampoule': { 'card-closed': 'pose-fils' },
  'pose-fils': { 'card-closed': 'pose-couvercle' },
  'pose-couvercle': { 'card-closed': 'objectif' },
  objectif: { 'card-closed': 'tuto-pages' },
  'tuto-pages': { 'tutorial-closed': 'choix' },
  choix: { commencer: 'acquisition', 'me-montrer': 'didac-scene' },
  'didac-scene': { 'didac-done': 'didac-schema' },
  'didac-schema': { 'didac-done': 'acquisition' },
  acquisition: { 'tutorial-closed': 'golden' },
  // « golden » n'a pas d'événement : c'est la réussite du niveau qui clôt le
  // script (main.ts marque `done` à la validation).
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

/**
 * Le script pose-t-il déjà le but en doré sur le plan ? Vrai de la fiche
 * « Compris » jusqu'à l'invitation finale — le circuit en ombre dorée accompagne
 * la lecture du tutoriel, les didacticiels et le jeu du niveau. (Pendant le
 * didacticiel du schéma, c'est le fantôme de l'étape qui prend le relais ;
 * main.ts tranche.)
 */
export function openingShowsGoal(step: OpeningStep): boolean {
  return (
    ALL_STEPS.indexOf(step) >= ALL_STEPS.indexOf('objectif') &&
    ALL_STEPS.indexOf(step) <= ALL_STEPS.indexOf('golden')
  );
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

/**
 * Les quatre notions que la fanfare annonce en colonne et que la fenêtre fait
 * parcourir après la découverte : « La pile », « L'ampoule », « Le circuit
 * électrique », « But du jeu ». La consultation (bouton « Tutoriel ») les
 * retrouve toutes, comme toujours.
 */
export const OPENING_TUTO_PAGES: readonly string[] = ['pile', 'lampe', 'circuit', 'objectif'];

/**
 * Les deux pages acquises quand les branches du choix convergent : « Scène 3D »
 * et « Tracer le schéma ». Ce sont les pages qui portent le bouton « Rejouer le
 * didacticiel » — d'où leur acquisition, même pour qui n'a pas joué les
 * didacticiels (branche « Commencer »).
 */
export const OPENING_ACQUISITION_PAGES: readonly string[] = ['scene3d', 'schema'];

/** Les pages du tutoriel où cette étape ouvre la fenêtre (liste, sinon null —
 *  la fanfare atterrit sur la première de sa liste). */
export function openingTutorialPages(step: OpeningStep): readonly string[] | null {
  switch (step) {
    case 'tuto-pages':
      return OPENING_TUTO_PAGES;
    case 'acquisition':
      return OPENING_ACQUISITION_PAGES;
    default:
      return null;
  }
}

/**
 * Réorganisations successives : chaque table a fusionné ou renommé des étapes.
 * Une sauvegarde arrêtée sur une étape disparue reprend à sa voisine neuve
 * (jamais un retour en arrière), en **un seul saut** — la table n'est pas
 * idempotente, ses clés sont d'anciennes valeurs que le chargement ne peut
 * plus rencontrer une fois migrées.
 */
const MOVED_STEPS: Readonly<Record<string, OpeningStep>> = {
  // Scénario du 30/12/2026 : vitrines sur socle → pose sur la planche ; le
  // montage tout-en-un se débite en beats (la sauvegarde repart des fils).
  'vitrine-pile': 'pose-pile',
  'vitrine-ampoule': 'pose-ampoule',
  montage: 'pose-fils',
  'tuto-objectif': 'objectif',
  'tuto-scene3d': 'didac-schema',
  'tuto-schema': 'acquisition',
  // Traces de la réorganisation du 25/12/2026 (anciennes → anciennes → nouvelles).
  'tuto-pile': 'pose-ampoule',
  'tuto-ampoule': 'pose-fils',
  'tuto-circuit': 'tuto-pages',
};

/** Valeur persistée lisible (le reset complet repart du début du script). */
export function normalizeOpening(raw: unknown): OpeningStep | undefined {
  const value = typeof raw === 'string' ? (MOVED_STEPS[raw] ?? raw) : raw;
  return ALL_STEPS.includes(value as OpeningStep) ? (value as OpeningStep) : undefined;
}

/* --- didacticiels autonomes (séquences rejouables hors du script) ------------

   Les deux didacticiels guidés — « scène 3D » et « schéma » — sont des
   **sessions** : une séquence de gestes vécue sur la base du niveau 1,
   indépendante des niveaux. On les joue une première fois dans le script
   d'ouverture (branche « Me montrer comment jouer »), on les rejoue ensuite à
   volonté depuis leur page du tutoriel (bouton « Rejouer le didacticiel ») :
   l'état du jeu est suspendu, la machine ci-dessous les pilote, et la fin (ou
   le saut) de la session rend le jeu à l'endroit exact où il l'avait pris. Ces
   helpers sont purs ; c'est main.ts qui suspend, restaure et décerne les badges. */

/** Quel didacticiel autonome pilote une étape du script (null hors session). */
export function sessionKindForStep(step: OpeningStep): 'scene' | 'schema' | null {
  if (step === 'didac-scene') return 'scene';
  if (step === 'didac-schema') return 'schema';
  return null;
}

/** L'étape où chaque didacticiel autonome se déroule (le script passe par là). */
export function stepForSessionKind(kind: 'scene' | 'schema'): OpeningStep {
  return kind === 'scene' ? 'didac-scene' : 'didac-schema';
}

/**
 * Les pages du tutoriel qui portent un didacticiel rejouable : la page
 * « La scène 3D » rejoue la séquence des six commandes, « Tracer le schéma »
 * rejoue le drill du plan. Clé = id de page, valeur = session lancée.
 */
export const TUTORIAL_REPLAY_PAGES: Readonly<Record<string, 'scene' | 'schema'>> = {
  scene3d: 'scene',
  schema: 'schema',
};
