/**
 * Script d'ouverture du jeu (étapes #00-#07 du scénario auteur,
 * docs/prise-en-main.md § 4) — machine à étapes **pure**, testable sans DOM,
 * alimentée par les fermetures réelles du joueur. Chaque étape ne démarre
 * qu'à la fermeture de la précédente : l'élève ne voit jamais deux pédagogies
 * en même temps.
 *
 * Étapes réalisées ici (tronçon B) : #01 vitrine de la pile (dès ½ seconde
 * après l'entrée sur le plateau rangé), #03 vitrine de l'ampoule, #05 montage
 * du premier circuit — les deux trouvailles s'assemblent (planche, pièces,
 * puis fils) —, #06 fanfare « Nouvelles pages de tutoriel » : la liste des
 * trois notions vues, posée en colonne (« La pile », « L'ampoule », « Le
 * circuit électrique ») et lisible dans la fenêtre, #07 cache des fils +
 * tutoriel « But du jeu », #08 didacticiel guidé scène 3D (les six commandes,
 * voir coach.ts) et #09 tutoriel « Scène 3D ». Le didacticiel schéma #10+
 * prolonge `tuto-scene3d` (tronçons D-E).
 *
 * Ordre décidé par l'auteur (arbitre du 25/12/2026) : les DEUX trouvailles
 * d'abord (pile puis ampoule, sans page lue interposée), puis l'assemblage
 * des deux en un circuit (#05), puis la lecture groupée — la fanfare #06
 * annonce les trois pages et la fenêtre les fait parcourir (les anciennes
 * étapes #02/#04/#06, une page chacune, sont fusionnées dans ce moment).
 * Le « But du jeu » n'arrive qu'au moment où le circuit tout câblé se
 * recouvre de son cache — le but (« tracer le schéma de ce que tu as vu »)
 * se pose juste avant de devoir le faire.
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
  /** #03 — vitrine 3D « Vous avez trouvé une ampoule » : la 2ᵉ trouvaille
   *  suit la première sans page lue interposée (arbitre du 25/12/2026). */
  | 'vitrine-ampoule'
  /** #05 — animation de montage : les deux trouvailles s'assemblent en un
   *  circuit (planche, pile + ampoule, puis les fils). */
  | 'montage'
  /** #06 — fanfare « Nouvelles pages de tutoriel » : la liste en colonne des
   *  trois notions montrées (cf. `OPENING_TUTO_PAGES`), lisibles dans la
   *  fenêtre, sur le circuit assemblé et câblé. */
  | 'tuto-pages'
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
  'vitrine-ampoule',
  'montage',
  'tuto-pages',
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
  /** La carte « Premier circuit » qui lit le circuit né est fermée (« Continuer »). */
  | 'montage-done'
  /** Le didacticiel guidé (#08 scène, #10 schéma) est terminé ou passé. */
  | 'didac-done';

/** Transitions canoniques : un événement qui ne colle pas à l'étape ne fait rien. */
const NEXT: Partial<Record<OpeningStep, Partial<Record<OpeningEvent, OpeningStep>>>> = {
  'vitrine-pile': { 'vitrine-closed': 'vitrine-ampoule' },
  'vitrine-ampoule': { 'vitrine-closed': 'montage' },
  montage: { 'montage-done': 'tuto-pages' },
  // #06 fermée → #07 : le cache descend sur le circuit (les fils de preview
  // disparaissent) et la fiche « But du jeu » s'ouvre sur le plateau recouvert.
  'tuto-pages': { 'tutorial-closed': 'tuto-objectif' },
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

/**
 * Les trois notions que la fanfare #06 annonce en colonne et que la fenêtre
 * fait parcourir : « La pile », « L'ampoule », « Le circuit électrique ».
 * La consultation (bouton « Tutoriel ») les retrouve toutes, comme toujours.
 */
export const OPENING_TUTO_PAGES: readonly string[] = ['pile', 'lampe', 'circuit'];

/** Page du tutoriel où cette étape ouvre la fenêtre, sinon null
 *  (la fanfare #06 atterrit sur « La pile », première de sa liste). */
export function openingTutorialPage(step: OpeningStep): string | null {
  switch (step) {
    case 'tuto-objectif':
      return 'objectif';
    case 'tuto-pages':
      return OPENING_TUTO_PAGES[0]!;
    case 'tuto-scene3d':
      return 'scene3d';
    case 'tuto-schema':
      return 'schema';
    default:
      return null;
  }
}

/**
 * Réorganisation du 25/12/2026 : les trois pages de tête (#02 « La pile »,
 * #04 « L'ampoule », #06 « Circuit électrique ») sont fondues dans la
 * fanfare #06 et les vitrines se suivent. Une sauvegarde arrêtée sur une
 * étape disparue reprend à sa voisine neuve (jamais un retour en arrière).
 */
const MOVED_STEPS: Readonly<Record<string, OpeningStep>> = {
  'tuto-pile': 'vitrine-ampoule',
  'tuto-ampoule': 'montage',
  'tuto-circuit': 'tuto-pages',
};

/** Valeur persistée lisible (le reset complet repart du début du script). */
export function normalizeOpening(raw: unknown): OpeningStep | undefined {
  const value = typeof raw === 'string' ? MOVED_STEPS[raw] ?? raw : raw;
  return ALL_STEPS.includes(value as OpeningStep) ? (value as OpeningStep) : undefined;
}

/* --- didacticiels autonomes (séquences rejouables hors du script) ------------

   Les deux didacticiels guidés — « scène 3D » et « schéma » — sont des
   **sessions** : une séquence de gestes vécue sur la base du niveau 1,
   indépendante des niveaux. On les joue une première fois dans le script
   d'ouverture, on les rejoue ensuite à volonté depuis leur page du tutoriel
   (bouton « Rejouer le didacticiel ») : l'état du jeu est suspendu, la
   machine ci-dessous les pilote, et la fin (ou le saut) de la session rend
   le jeu à l'endroit exact où il l'avait pris. Ces helpers sont purs ;
   c'est main.ts qui suspend, restaure et décerne les badges. */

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
