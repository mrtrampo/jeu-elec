// Machine à étapes du script d'ouverture (docs/prise-en-main.md § 4) : le
// parcours canonique #01→#13 se joue dans l'ordre, un événement mal placé ne
// fait jamais avancer le script, et les pages/objets que chaque étape réclame
// existent réellement (pages du tutoriel, kinds de vitrine).
import { describe, expect, it } from 'vitest';
import {
  OPENING_FIRST,
  normalizeOpening,
  openingActive,
  openingAtOrAfter,
  openingEntryVitrine,
  openingNext,
  openingTutorialPage,
  openingVitrineKind,
  type OpeningEvent,
  type OpeningStep,
} from '../src/game/opening';
import { TUTORIAL_PAGES } from '../src/tutorial/pages';

/** Ordre canonique du scénario, du premier écran jusqu'à la fin du script. */
const PATH: readonly OpeningStep[] = [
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

describe('script d’ouverture : machine à étapes', () => {
  it('démarre sur la vitrine de la pile (la trouvaille avant la page)', () => {
    expect(OPENING_FIRST).toBe('vitrine-pile');
  });

  it('le parcours canonique complet se joue étape par étape', () => {
    const script: Array<[OpeningStep, OpeningEvent]> = [
      ['vitrine-pile', 'vitrine-closed'], // #01 fermée → page « La pile »
      ['tuto-pile', 'tutorial-closed'], // #02 fermée → vitrine ampoule
      ['vitrine-ampoule', 'vitrine-closed'], // #03 fermée → page « L'ampoule »
      ['tuto-ampoule', 'tutorial-closed'], // #04 fermée → montage (avec fils)
      ['montage', 'montage-done'], // #05 joué → tuto circuit, circuit câblé
      ['tuto-circuit', 'tutorial-closed'], // #06 fermée → cache + but du jeu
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
    expect(openingNext('montage', 'tutorial-closed')).toBe('montage');
    expect(openingNext('tuto-circuit', 'vitrine-closed')).toBe('tuto-circuit');
    // #08 et #10 n'écoutent que la fin (ou le passe) de leur didacticiel
    // guidé, jamais une fermeture de fenêtre parasite ; #09 et #11 n'écoutent
    // que cette fermeture ; #13 (golden) n'écoute aucun événement — seule la
    // réussite du niveau clôt le script.
    expect(openingNext('didac-scene', 'tutorial-closed')).toBe('didac-scene');
    expect(openingNext('tuto-circuit', 'didac-done')).toBe('tuto-circuit');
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

  it('les objets en vitrine collent aux étapes #01 et #03', () => {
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
    // pile (#02), ampoule (#04), circuit (#06), objectif (#07 — la fiche « But
    // du jeu » se débloque sur le circuit recouvert de son cache), scène 3D
    // (#09), schéma (#11).
    expect(pages).toEqual(['pile', 'lampe', 'circuit', 'objectif', 'scene3d', 'schema']);
    expect(openingTutorialPage('montage')).toBeNull();
    expect(openingTutorialPage('didac-scene')).toBeNull();
    expect(openingTutorialPage('didac-schema')).toBeNull();
    expect(openingTutorialPage('golden')).toBeNull();
    expect(openingTutorialPage('off')).toBeNull();
  });

  it('l’ordre du scénario répond à la question « à partir de telle étape ? »', () => {
    // Le panneau de tracé reste déplié à partir du didacticiel schéma (#10).
    expect(openingAtOrAfter('didac-scene', 'didac-schema')).toBe(false);
    expect(openingAtOrAfter('tuto-scene3d', 'didac-schema')).toBe(false);
    expect(openingAtOrAfter('didac-schema', 'didac-schema')).toBe(true);
    expect(openingAtOrAfter('golden', 'didac-schema')).toBe(true);
    // Et jamais pour une sauvegarde née avant le script.
    expect(openingAtOrAfter('off', 'didac-schema')).toBe(false);
  });

  it('la fiche « But du jeu » ne se débloque qu’à la fermeture de la page circuit', () => {
    // Arbitre auteur du 23/12/2026 : le but (« tracer le schéma de ce que tu
    // as vu ») se pose au moment où le circuit câblé se recouvre de son cache,
    // jamais avant la découverte du circuit.
    expect(openingNext('tuto-circuit', 'tutorial-closed')).toBe('tuto-objectif');
    expect(openingTutorialPage('tuto-objectif')).toBe('objectif');
    expect(openingAtOrAfter('tuto-objectif', 'tuto-circuit')).toBe(true);
  });

  it('normalizeOpening n’accepte que des étapes connues', () => {
    for (const s of [...PATH, 'off'] as OpeningStep[]) expect(normalizeOpening(s)).toBe(s);
    expect(normalizeOpening('tuto-inconnu')).toBeUndefined();
    expect(normalizeOpening(undefined)).toBeUndefined();
    expect(normalizeOpening(42)).toBeUndefined();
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
