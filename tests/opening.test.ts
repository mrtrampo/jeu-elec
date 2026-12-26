// Machine à étapes du script d'ouverture (docs/prise-en-main.md § 4) : le
// parcours canonique #01→#13 se joue dans l'ordre, un événement mal placé ne
// fait jamais avancer le script, et les pages/objets que chaque étape réclame
// existent réellement (pages du tutoriel, kinds de vitrine). Ordre de l'arbitre
// du 25/12/2026 : les deux trouvailles d'affilée, l'assemblage, puis la
// fanfare #06 qui annonce les trois pages en colonne.
import { describe, expect, it } from 'vitest';
import {
  OPENING_FIRST,
  OPENING_TUTO_PAGES,
  TUTORIAL_REPLAY_PAGES,
  normalizeOpening,
  openingActive,
  openingAtOrAfter,
  openingEntryVitrine,
  openingNext,
  openingTutorialPage,
  openingVitrineKind,
  sessionKindForStep,
  stepForSessionKind,
  type OpeningEvent,
  type OpeningStep,
} from '../src/game/opening';
import { TUTORIAL_PAGES } from '../src/tutorial/pages';

/** Ordre canonique du scénario, du premier écran jusqu'à la fin du script. */
const PATH: readonly OpeningStep[] = [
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

describe('script d’ouverture : machine à étapes', () => {
  it('démarre sur la vitrine de la pile (la trouvaille avant la page)', () => {
    expect(OPENING_FIRST).toBe('vitrine-pile');
  });

  it('le parcours canonique complet se joue étape par étape', () => {
    const script: Array<[OpeningStep, OpeningEvent]> = [
      ['vitrine-pile', 'vitrine-closed'], // #01 fermée → vitrine ampoule (trouvailles d'affilée)
      ['vitrine-ampoule', 'vitrine-closed'], // #03 fermée → montage (les deux s'assemblent)
      ['montage', 'montage-done'], // #05 joué → fanfare #06, circuit câblé en scène
      ['tuto-pages', 'tutorial-closed'], // #06 fermée → cache + but du jeu
      ['tuto-objectif', 'tutorial-closed'], // #07 fermée → didacticiel scène
      ['didac-scene', 'didac-done'], // #08 fini (gestes ou passe) → tuto scène 3D
      ['tuto-scene3d', 'tutorial-closed'], // #09 fermée → didacticiel schéma
      ['didac-schema', 'didac-done'], // #10 fini (gestes ou passe) → tuto schéma
      ['tuto-schema', 'tutorial-closed'], // #11 fermée → invitation dorée (#13)
    ];
    let step: OpeningStep = OPENING_FIRST;
    script.forEach(([at, ev], i) => {
      expect(step, `attendu à l'étape ${at}`).toBe(at);
      const before = step; // l'étape d'avant : le panneau ne se déplie qu'à #10
      step = openingNext(step, ev);
      expect(step).toBe(PATH[i + 1]);
      expect(openingAtOrAfter(step, 'didac-schema'), `après ${before}`).toBe(
        openingAtOrAfter(step, 'didac-schema') && step !== 'tuto-scene3d',
      );
    });
    // La machine s'arrête sur l'invitation dorée #13 : c'est la réussite du
    // niveau (pas un événement) qui clôt le script.
    expect(step).toBe('golden');
    expect(openingNext('golden', 'tutorial-closed')).toBe('golden');
  });

  it('un événement mal placé ne fait rien ; off et done sont sourds', () => {
    expect(openingNext('tuto-objectif', 'vitrine-closed')).toBe('tuto-objectif');
    expect(openingNext('tuto-objectif', 'montage-done')).toBe('tuto-objectif');
    expect(openingNext('vitrine-pile', 'tutorial-closed')).toBe('vitrine-pile');
    expect(openingNext('vitrine-ampoule', 'tutorial-closed')).toBe('vitrine-ampoule');
    expect(openingNext('montage', 'tutorial-closed')).toBe('montage');
    expect(openingNext('montage', 'vitrine-closed')).toBe('montage');
    expect(openingNext('tuto-pages', 'vitrine-closed')).toBe('tuto-pages');
    // #08 et #10 n'écoutent que la fin (ou le passe) de leur didacticiel
    // guidé, jamais une fermeture de fenêtre parasite ; #06, #09 et #11
    // n'écoutent que cette fermeture ; #13 (golden) n'écoute aucun événement —
    // seule la réussite du niveau clôt le script.
    expect(openingNext('didac-scene', 'tutorial-closed')).toBe('didac-scene');
    expect(openingNext('tuto-pages', 'didac-done')).toBe('tuto-pages');
    expect(openingNext('tuto-scene3d', 'didac-done')).toBe('tuto-scene3d');
    expect(openingNext('didac-schema', 'tutorial-closed')).toBe('didac-schema');
    expect(openingNext('tuto-schema', 'didac-done')).toBe('tuto-schema');
    expect(openingNext('golden', 'tutorial-closed')).toBe('golden');
    expect(openingNext('golden', 'didac-done')).toBe('golden');
    expect(openingNext('off', 'tutorial-closed')).toBe('off');
    expect(openingNext('done', 'tutorial-closed')).toBe('done');
    expect(openingNext('done', 'montage-done')).toBe('done');
  });

  it('off et done sont les seules étapes où le script ne tient plus la main', () => {
    expect(openingActive('off')).toBe(false);
    expect(openingActive('done')).toBe(false);
    for (const s of PATH.slice(0, -1)) expect(openingActive(s)).toBe(true);
  });

  it('les objets en vitrine collent aux deux trouvailles #01 et #03', () => {
    expect(openingVitrineKind('vitrine-pile')).toBe('battery');
    expect(openingVitrineKind('vitrine-ampoule')).toBe('lamp');
    for (const s of PATH) {
      if (s === 'vitrine-pile' || s === 'vitrine-ampoule') continue;
      expect(openingVitrineKind(s), s).toBeNull();
    }
  });

  it('les pages du tutoriel demandées existent et sont pourvues par le niveau 1', () => {
    const pages: string[] = [];
    for (const s of PATH) {
      const page = openingTutorialPage(s);
      if (!page) continue;
      const p = TUTORIAL_PAGES.find((x) => x.id === page);
      expect(p, `page ${page} inconnue`).toBeDefined();
      expect(p!.levelId, page).toBe('l1');
      pages.push(page);
    }
    // fanfare #06 (atterrissage sur « La pile »), objectif (#07 — la fiche
    // « But du jeu » se débloque sur le circuit recouvert de son cache),
    // scène 3D (#09), schéma (#11).
    expect(pages).toEqual(['pile', 'objectif', 'scene3d', 'schema']);
    expect(openingTutorialPage('montage')).toBeNull();
    expect(openingTutorialPage('didac-scene')).toBeNull();
    expect(openingTutorialPage('didac-schema')).toBeNull();
    expect(openingTutorialPage('golden')).toBeNull();
    expect(openingTutorialPage('off')).toBeNull();
  });

  it('la fanfare #06 annonce les trois notions de la trouvaille, dans l’ordre', () => {
    // « La pile », « L'ampoule », « Le circuit électrique » : les trois pages
    // lues d'un trait après l'assemblage (arbitre du 25/12/2026).
    expect(OPENING_TUTO_PAGES).toEqual(['pile', 'lampe', 'circuit']);
    for (const id of OPENING_TUTO_PAGES) {
      const p = TUTORIAL_PAGES.find((x) => x.id === id);
      expect(p, `page ${id} inconnue`).toBeDefined();
      expect(p!.levelId, id).toBe('l1');
    }
    // La fenêtre de la fanfare atterrit sur la première de la liste.
    expect(openingTutorialPage('tuto-pages')).toBe(OPENING_TUTO_PAGES[0]);
  });

  it('l’ordre du scénario répond à la question « à partir de telle étape ? »', () => {
    // Le panneau de tracé reste déplié à partir du didacticiel schéma (#10).
    expect(openingAtOrAfter('didac-scene', 'didac-schema')).toBe(false);
    expect(openingAtOrAfter('tuto-scene3d', 'didac-schema')).toBe(false);
    expect(openingAtOrAfter('didac-schema', 'didac-schema')).toBe(true);
    expect(openingAtOrAfter('golden', 'didac-schema')).toBe(true);
    // Et jamais pour une sauvegarde née avant le script.
    expect(openingAtOrAfter('off', 'didac-schema')).toBe(false);
    // Les trouvailles précèdent l'assemblage, qui précède la lecture.
    expect(openingAtOrAfter('vitrine-ampoule', 'montage')).toBe(false);
    expect(openingAtOrAfter('tuto-pages', 'montage')).toBe(true);
  });

  it('la fiche « But du jeu » ne se débloque qu’à la fermeture des pages lues', () => {
    // Arbitre auteur du 23/12/2026 : le but (« tracer le schéma de ce que tu
    // as vu ») se pose au moment où le circuit câblé se recouvre de son cache,
    // jamais avant la découverte du circuit.
    expect(openingNext('tuto-pages', 'tutorial-closed')).toBe('tuto-objectif');
    expect(openingTutorialPage('tuto-objectif')).toBe('objectif');
    expect(openingAtOrAfter('tuto-objectif', 'tuto-pages')).toBe(true);
  });

  it('normalizeOpening n’accepte que des étapes connues', () => {
    for (const s of [...PATH, 'off'] as OpeningStep[]) expect(normalizeOpening(s)).toBe(s);
    expect(normalizeOpening('tuto-inconnu')).toBeUndefined();
    expect(normalizeOpening(undefined)).toBeUndefined();
    expect(normalizeOpening(42)).toBeUndefined();
  });

  it('les sauvegardes arrêtées aux étapes fusionnées reprennent chez leur voisine', () => {
    // Réorganisation du 25/12/2026 : #02/#04/#06 n'existent plus — une
    // sauvegarde arrêtée dessus reprend à l'étape suivante du nouvel ordre,
    // sans jamais revenir en arrière (pas de trouvaille rejouée).
    expect(normalizeOpening('tuto-pile')).toBe('vitrine-ampoule');
    expect(normalizeOpening('tuto-ampoule')).toBe('montage');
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
    for (const step of ['vitrine-pile', 'montage', 'tuto-pages', 'golden', 'done'] as const) {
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
