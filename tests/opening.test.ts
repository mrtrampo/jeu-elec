// Machine à étapes du script d'ouverture (docs/prise-en-main.md § 4) : le
// parcours canonique se joue dans l'ordre, un événement mal placé ne fait
// jamais avancer le script, et les pages que chaque étape réclame existent
// réellement dans le tutoriel. Scénario du 30/12/2026 : découverte pièce par
// pièce sur la planche (chaque pose commentée par une carte), fiche « But du
// jeu » fermée par « Compris », lecture groupée des quatre pages, puis le
// CHOIX du joueur — jouer directement (« Commencer ») ou être guidé
// (« Me montrer comment jouer ») — les deux branches convergent vers
// l'acquisition des pages « Scène 3D » et « Tracer le schéma ».
import { describe, expect, it } from 'vitest';
import {
  OPENING_ACQUISITION_PAGES,
  OPENING_FIRST,
  OPENING_PATH,
  OPENING_TUTO_PAGES,
  TUTORIAL_REPLAY_PAGES,
  normalizeOpening,
  openingActive,
  openingAtOrAfter,
  openingEntryVitrine,
  openingNext,
  openingShowsGoal,
  openingTutorialPages,
  sessionKindForStep,
  stepForSessionKind,
  type OpeningEvent,
  type OpeningStep,
} from '../src/game/opening';
import { TUTORIAL_PAGES } from '../src/tutorial/pages';

/** Ordre canonique du scénario (branche guidée, la plus longue). */
const PATH: readonly OpeningStep[] = [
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

describe('script d’ouverture : machine à étapes', () => {
  it('démarre sur la pose de la pile (la planche, puis la trouvaille)', () => {
    expect(OPENING_FIRST).toBe('pose-pile');
    expect(OPENING_PATH[0]).toBe('off');
    expect(OPENING_PATH[1]).toBe('pose-pile');
  });

  it('le parcours canonique complet se joue étape par étape', () => {
    const script: Array<[OpeningStep, OpeningEvent]> = [
      ['pose-pile', 'card-closed'], // carte « Vous avez trouvé une pile » fermée
      ['pose-ampoule', 'card-closed'], // carte « …une ampoule » fermée
      ['pose-fils', 'card-closed'], // carte « …reliées par des fils… » fermée
      ['pose-couvercle', 'card-closed'], // carte « …masqué par un couvercle » fermée
      ['objectif', 'card-closed'], // fiche « Le but du jeu… » fermée par « Compris »
      ['tuto-pages', 'tutorial-closed'], // les 4 pages fermées → le choix
      ['choix', 'me-montrer'], // branche guidée : didacticiel scène 3D
      ['didac-scene', 'didac-done'], // fini (gestes ou passe) → didacticiel schéma
      ['didac-schema', 'didac-done'], // fini (gestes ou passe) → acquisition
      ['acquisition', 'tutorial-closed'], // pages « Scène 3D »/« Tracer le schéma » fermées
    ];
    let step: OpeningStep = OPENING_FIRST;
    script.forEach(([at, ev], i) => {
      expect(step, `attendu à l'étape ${at}`).toBe(at);
      step = openingNext(step, ev);
      expect(step).toBe(PATH[i + 1]);
    });
    // La machine s'arrête sur l'invitation dorée : c'est la réussite du
    // niveau (pas un événement) qui clôt le script.
    expect(step).toBe('golden');
    expect(openingNext('golden', 'tutorial-closed')).toBe('golden');
  });

  it('la branche « Commencer » court-circuite les didacticiels', () => {
    let step: OpeningStep = OPENING_FIRST;
    for (const ev of [
      'card-closed',
      'card-closed',
      'card-closed',
      'card-closed',
      'card-closed',
      'tutorial-closed',
    ] as const) {
      step = openingNext(step, ev);
    }
    expect(step).toBe('choix');
    step = openingNext(step, 'commencer');
    expect(step).toBe('acquisition');
    step = openingNext(step, 'tutorial-closed');
    expect(step).toBe('golden');
    // Les deux branches convergent : le choix est le seul point de partage.
    expect(openingNext('choix', 'me-montrer')).toBe('didac-scene');
  });

  it('un événement mal placé ne fait rien ; off et done sont sourds', () => {
    expect(openingNext('pose-pile', 'tutorial-closed')).toBe('pose-pile');
    expect(openingNext('pose-pile', 'card-closed')).toBe('pose-ampoule');
    expect(openingNext('objectif', 'tutorial-closed')).toBe('objectif');
    expect(openingNext('tuto-pages', 'card-closed')).toBe('tuto-pages');
    expect(openingNext('tuto-pages', 'commencer')).toBe('tuto-pages');
    // Le choix n'écoute que ses deux boutons.
    expect(openingNext('choix', 'card-closed')).toBe('choix');
    expect(openingNext('choix', 'tutorial-closed')).toBe('choix');
    // Les didacticiels n'écoutent que la fin (ou le passe) de leur séquence.
    expect(openingNext('didac-scene', 'tutorial-closed')).toBe('didac-scene');
    expect(openingNext('didac-schema', 'card-closed')).toBe('didac-schema');
    expect(openingNext('acquisition', 'didac-done')).toBe('acquisition');
    // L'invitation dorée n'écoute aucun événement — seule la réussite du
    // niveau clôt le script.
    expect(openingNext('golden', 'tutorial-closed')).toBe('golden');
    expect(openingNext('golden', 'didac-done')).toBe('golden');
    expect(openingNext('off', 'tutorial-closed')).toBe('off');
    expect(openingNext('done', 'card-closed')).toBe('done');
    expect(openingNext('done', 'commencer')).toBe('done');
  });

  it('off et done sont les seules étapes où le script ne tient plus la main', () => {
    expect(openingActive('off')).toBe(false);
    expect(openingActive('done')).toBe(false);
    for (const s of PATH.slice(0, -1)) expect(openingActive(s)).toBe(true);
    expect(openingActive('choix')).toBe(true);
  });

  it('le but reste en ombre dorée de la fiche « Compris » à l’invitation', () => {
    // L'ombre dorée accompagne la lecture du tutoriel, le choix, les
    // didacticiels et le jeu du niveau — jamais avant la fiche « But du jeu »
    // ni après la fin du script.
    for (const s of PATH) {
      expect(openingShowsGoal(s), s).toBe(openingAtOrAfter(s, 'objectif') && s !== 'done');
    }
    expect(openingShowsGoal('off')).toBe(false);
    expect(openingShowsGoal('pose-couvercle')).toBe(false);
    expect(openingShowsGoal('golden')).toBe(true);
    expect(openingShowsGoal('done')).toBe(false);
  });

  it('les pages du tutoriel demandées existent et sont pourvues par le niveau 1', () => {
    const pages: string[] = [];
    for (const s of OPENING_PATH) {
      for (const page of openingTutorialPages(s) ?? []) {
        const p = TUTORIAL_PAGES.find((x) => x.id === page);
        expect(p, `page ${page} inconnue`).toBeDefined();
        expect(p!.levelId, page).toBe('l1');
        pages.push(`${s}:${page}`);
      }
    }
    expect(pages).toEqual([
      'tuto-pages:pile',
      'tuto-pages:lampe',
      'tuto-pages:circuit',
      'tuto-pages:objectif',
      'acquisition:scene3d',
      'acquisition:schema',
    ]);
    expect(openingTutorialPages('pose-pile')).toBeNull();
    expect(openingTutorialPages('choix')).toBeNull();
    expect(openingTutorialPages('didac-scene')).toBeNull();
    expect(openingTutorialPages('golden')).toBeNull();
    expect(openingTutorialPages('off')).toBeNull();
    expect(openingTutorialPages('done')).toBeNull();
  });

  it('la fanfare annonce les quatre notions, et l’acquisition les deux pages de jeu', () => {
    // « La pile », « L'ampoule », « Le circuit électrique », « But du jeu » :
    // les quatre pages lues d'un trait après la découverte (arbitre du
    // 30/12/2026). L'acquisition réunit les pages qui portent le bouton
    // « Rejouer le didacticiel ».
    expect(OPENING_TUTO_PAGES).toEqual(['pile', 'lampe', 'circuit', 'objectif']);
    expect(OPENING_ACQUISITION_PAGES).toEqual(['scene3d', 'schema']);
    expect(openingTutorialPages('tuto-pages')).toBe(OPENING_TUTO_PAGES);
    expect(openingTutorialPages('acquisition')).toBe(OPENING_ACQUISITION_PAGES);
    for (const id of [...OPENING_TUTO_PAGES, ...OPENING_ACQUISITION_PAGES]) {
      const p = TUTORIAL_PAGES.find((x) => x.id === id);
      expect(p, `page ${id} inconnue`).toBeDefined();
      expect(p!.levelId, id).toBe('l1');
    }
  });

  it('l’ordre du scénario répond à la question « à partir de telle étape ? »', () => {
    // Le panneau de tracé se déplie à partir de la fiche « But du jeu ».
    expect(openingAtOrAfter('pose-couvercle', 'objectif')).toBe(false);
    expect(openingAtOrAfter('objectif', 'objectif')).toBe(true);
    expect(openingAtOrAfter('golden', 'objectif')).toBe(true);
    // Et jamais pour une sauvegarde née avant le script.
    expect(openingAtOrAfter('off', 'objectif')).toBe(false);
    // Les poses précèdent l'objectif, qui précède la lecture.
    expect(openingAtOrAfter('pose-fils', 'pose-couvercle')).toBe(false);
    expect(openingAtOrAfter('pose-couvercle', 'pose-fils')).toBe(true);
    expect(openingAtOrAfter('tuto-pages', 'objectif')).toBe(true);
  });

  it('normalizeOpening n’accepte que des étapes connues', () => {
    for (const s of [...PATH, 'off'] as OpeningStep[]) expect(normalizeOpening(s)).toBe(s);
    expect(normalizeOpening('tuto-inconnu')).toBeUndefined();
    expect(normalizeOpening(undefined)).toBeUndefined();
    expect(normalizeOpening(42)).toBeUndefined();
  });

  it('les sauvegardes arrêtées aux étapes disparues reprennent chez leur voisine', () => {
    // Réorganisation du 30/12/2026 : vitrines sur socle et montage tout-en-un
    // remplacés par des beats — une sauvegarde arrêtée dessus reprend sans
    // jamais revenir en arrière.
    expect(normalizeOpening('vitrine-pile')).toBe('pose-pile');
    expect(normalizeOpening('vitrine-ampoule')).toBe('pose-ampoule');
    expect(normalizeOpening('montage')).toBe('pose-fils');
    expect(normalizeOpening('tuto-objectif')).toBe('objectif');
    expect(normalizeOpening('tuto-scene3d')).toBe('didac-schema');
    expect(normalizeOpening('tuto-schema')).toBe('acquisition');
    // Traces de la réorganisation du 25/12/2026 (un seul saut).
    expect(normalizeOpening('tuto-pile')).toBe('pose-ampoule');
    expect(normalizeOpening('tuto-ampoule')).toBe('pose-fils');
    expect(normalizeOpening('tuto-circuit')).toBe('tuto-pages');
  });
});

describe('vitrines d’entrée #17/#22 (openingEntryVitrine)', () => {
  it('réserve la 2ᵉ douille à l’entrée du niveau 2, le 1ᵉʳ interrupteur au niveau 4', () => {
    expect(openingEntryVitrine('l2', new Set())).toBe('ampoule-2');
    expect(openingEntryVitrine('l4', new Set(['ampoule-2']))).toBe('interrupteur-1');
  });

  it('ne se rejoue pas une fois l’objet récolté', () => {
    expect(openingEntryVitrine('l2', new Set(['ampoule-2']))).toBeNull();
    expect(openingEntryVitrine('l4', new Set(['ampoule-2', 'interrupteur-1']))).toBeNull();
  });

  it('ignore les autres niveaux et les clés inconnues', () => {
    expect(openingEntryVitrine('l1', new Set())).toBeNull();
    expect(openingEntryVitrine('l3', new Set())).toBeNull();
    expect(openingEntryVitrine('l20', new Set())).toBeNull();
    // L'entrée du niveau 4 ne ressuscite pas la vitrine du niveau 2 :
    // chaque niveau ne présente que SA première fois.
    expect(openingEntryVitrine('l4', new Set())).toBe('interrupteur-1');
  });
});

describe('sessions de didacticiel rejouées (rejouer depuis une page du tuto)', () => {
  it('les deux pages pilotes lancent chacune leur session', () => {
    expect(TUTORIAL_REPLAY_PAGES['scene3d']).toBe('scene');
    expect(TUTORIAL_REPLAY_PAGES['schema']).toBe('schema');
    // Une page qui n'est pas un didacticiel guidé n'offre rien à rejouer.
    expect(TUTORIAL_REPLAY_PAGES['pile']).toBeUndefined();
    expect(TUTORIAL_REPLAY_PAGES['circuit']).toBeUndefined();
  });

  it('chaque session pilote l’étape didac qui lui correspond, et réciproquement', () => {
    expect(stepForSessionKind('scene')).toBe('didac-scene');
    expect(stepForSessionKind('schema')).toBe('didac-schema');
    // Boucle aller-retour : la session se suspend sur l'étape du script, qui
    // désigne en retour la séquence à jouer (syncCoachSequence s'y fie).
    for (const kind of ['scene', 'schema'] as const) {
      expect(sessionKindForStep(stepForSessionKind(kind))).toBe(kind);
    }
  });

  it('aucune autre étape du script ne pilote un didacticiel autonome', () => {
    // Le script passe par des étapes où l'élève ne fait aucun geste guidé :
    // une session ne doit jamais s'y déclencher, ni y confisquer la bannière.
    for (const step of [
      'pose-pile',
      'pose-fils',
      'tuto-pages',
      'choix',
      'acquisition',
      'golden',
      'done',
    ] as const) {
      expect(sessionKindForStep(step)).toBeNull();
    }
  });

  it('les deux étapes de session sont des étapes actives du script (le filet reste muet)', () => {
    // Une session pose `progress.opening` sur ces étapes pour que le script
    // tienne la main « gratuitement » : elles doivent donc être actives.
    expect(openingActive('didac-scene')).toBe(true);
    expect(openingActive('didac-schema')).toBe(true);
  });
});
