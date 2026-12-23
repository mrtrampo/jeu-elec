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
  openingNext,
  openingTutorialPage,
  openingVitrineKind,
  type OpeningEvent,
  type OpeningStep,
} from '../src/game/opening';
import { TUTORIAL_PAGES } from '../src/tutorial/pages';

/** Ordre canonique du scénario, du premier écran jusqu'à la fin du script. */
const PATH: readonly OpeningStep[] = [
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

describe('script d’ouverture : machine à étapes', () => {
  it('démarre à la page « But du jeu »', () => {
    expect(OPENING_FIRST).toBe('tuto-objectif');
  });

  it('le parcours canonique complet se joue étape par étape', () => {
    const script: Array<[OpeningStep, OpeningEvent]> = [
      ['tuto-objectif', 'tutorial-closed'], // #01 fermée → vitrine pile
      ['vitrine-pile', 'vitrine-closed'], // #02 fermée → tuto pile
      ['tuto-pile', 'tutorial-closed'], // #03 fermée → vitrine ampoule
      ['vitrine-ampoule', 'vitrine-closed'], // #04 fermée → tuto ampoule
      ['tuto-ampoule', 'tutorial-closed'], // #05 fermée → montage
      ['montage', 'montage-done'], // #06 joué → tuto circuit
      ['tuto-circuit', 'tutorial-closed'], // #07 fermée → didacticiel scène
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
    expect(openingNext('vitrine-pile', 'tutorial-closed')).toBe('vitrine-pile');
    expect(openingNext('montage', 'tutorial-closed')).toBe('montage');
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

  it('les objets en vitrine collent aux étapes #02 et #04', () => {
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
    // objectif (#01), pile (#03), ampoule (#05), circuit (#07), scène 3D (#09),
    // schéma (#11).
    expect(pages).toEqual(['objectif', 'pile', 'lampe', 'circuit', 'scene3d', 'schema']);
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

  it('normalizeOpening n’accepte que des étapes connues', () => {
    for (const s of [...PATH, 'off'] as OpeningStep[]) expect(normalizeOpening(s)).toBe(s);
    expect(normalizeOpening('tuto-inconnu')).toBeUndefined();
    expect(normalizeOpening(undefined)).toBeUndefined();
    expect(normalizeOpening(42)).toBeUndefined();
  });
});
