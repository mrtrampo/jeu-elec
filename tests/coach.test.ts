// Le didacticiel guidé : la machine à étapes est pure (aucun DOM), on
// vérifie qu'elle reconnaît exactement les gestes attendus, dans l'ordre,
// et ignore tout le reste — une fausse manipulation ne doit jamais la
// faire avancer ni la bloquer.
import { describe, expect, it } from 'vitest';
import { Coach, coachSteps, sceneCoachSteps, type CoachEvent } from '../src/game/coach';

const ev = (kind: CoachEvent['kind'], tool?: string): CoachEvent => ({ kind, tool });

/** La suite d'événements qui parcourt tout le didacticiel, étape par étape. */
const happyPath: CoachEvent[] = [
  ev('click-part'),
  ev('orbit'),
  ev('toggle-lamp'),
  ev('toggle-lamp'),
  ev('tool', 'lamp'),
  ev('place'),
  ev('tool', 'erase'),
  ev('erase'),
  ev('tool', 'wire'),
];

describe('coach : le parcours guidé', () => {
  it('les étapes ont toutes une consigne et se terminent', () => {
    const steps = coachSteps();
    expect(steps.length).toBeGreaterThanOrEqual(6);
    for (const s of steps) {
      expect(s.text.length).toBeGreaterThan(10);
      expect(s.accepts).toBeTypeOf('function');
    }
    // les zones à mettre en avant couvrent boîte, réserve, plan et outils
    const targets = new Set(steps.map((s) => s.target));
    for (const t of ['scene', 'palette', 'board', 'edit'] as const) {
      expect(targets.has(t), t).toBe(true);
    }
  });

  it('avance exactement sur le geste attendu, étape par étape', () => {
    const coach = new Coach(coachSteps());
    const steps = coachSteps();
    happyPath.slice(0, steps.length).forEach((e, i) => {
      expect(coach.index).toBe(i);
      expect(coach.feed(e), `étape ${i} : ${steps[i]!.text}`).toBe(true);
    });
    expect(coach.done).toBe(true);
    expect(coach.current()).toBeNull();
  });

  it('ignore les gestes hors séquence sans avancer', () => {
    const coach = new Coach(coachSteps());
    // À la première étape (cliquer une pièce), ni la rotation ni un outil n'y font rien.
    expect(coach.feed(ev('orbit'))).toBe(false);
    expect(coach.feed(ev('tool', 'wire'))).toBe(false);
    expect(coach.feed(ev('place'))).toBe(false);
    expect(coach.index).toBe(0);
    // Un outil non concerné n'ouvre pas l'étape « réserve ».
    for (const e of happyPath.slice(0, 4)) coach.feed(e);
    expect(coach.feed(ev('tool', 'select'))).toBe(false);
    expect(coach.index).toBe(4);
  });

  it('le bouton « Passer » termine le parcours sans événement', () => {
    const coach = new Coach(coachSteps());
    coach.feed(ev('click-part'));
    coach.skip();
    expect(coach.done).toBe(true);
    expect(coach.current()).toBeNull();
    // Et plus rien ne l'anime ensuite.
    expect(coach.feed(ev('tool', 'wire'))).toBe(false);
  });

  it('la progression affichée reflète l’avancement', () => {
    const coach = new Coach(coachSteps());
    expect(coach.total).toBe(coachSteps().length);
    expect(coach.index).toBe(0);
    happyPath.slice(0, 3).forEach((e) => coach.feed(e));
    expect(coach.index).toBe(3);
    expect(coach.done).toBe(false);
  });
});

describe('coach #08 : la séquence « scène 3D » du script d’ouverture', () => {
  /** Les six commandes vécues dans l’ordre du scénario. */
  const happy: CoachEvent[] = [
    ev('orbit'),
    ev('zoom'),
    ev('toggle-lamp'),
    ev('toggle-lamp'),
    ev('reset-view'),
    ev('backdrop'),
  ];

  it('six gestes, six commandes, avec leurs cibles à surligner', () => {
    const steps = sceneCoachSteps();
    expect(steps.length).toBe(6);
    for (const s of steps) expect(s.text.length).toBeGreaterThan(10);
    expect(steps.map((s) => s.target)).toEqual([
      'scene',
      'scene',
      'scene',
      'scene',
      'reset',
      'backdrop',
    ]);
  });

  it('chaque geste ferme exactement l’étape attendue', () => {
    const coach = new Coach(sceneCoachSteps());
    happy.forEach((e, i) => {
      expect(coach.index).toBe(i);
      expect(coach.feed(e), `étape ${i} : ${sceneCoachSteps()[i]!.text}`).toBe(true);
    });
    expect(coach.done).toBe(true);
    expect(coach.current()).toBeNull();
  });

  it('les gestes hors étape n’avancent rien (ni zoom avant orbite, ni clic)', () => {
    const coach = new Coach(sceneCoachSteps());
    expect(coach.feed(ev('zoom'))).toBe(false); // pas avant d'avoir pivoté
    expect(coach.feed(ev('toggle-lamp'))).toBe(false);
    expect(coach.feed(ev('orbit'))).toBe(true);
    expect(coach.feed(ev('click-part'))).toBe(false);
    happy.slice(1, 5).forEach((e) => coach.feed(e));
    expect(coach.index).toBe(5);
    // L'ambiance attend son sélecteur : tourner la vue ne suffit pas.
    expect(coach.feed(ev('orbit'))).toBe(false);
    expect(coach.feed(ev('backdrop'))).toBe(true);
    expect(coach.done).toBe(true);
  });

  it('« Passer » rend la main immédiatement', () => {
    const coach = new Coach(sceneCoachSteps());
    coach.feed(ev('orbit'));
    coach.skip();
    expect(coach.done).toBe(true);
    expect(coach.feed(ev('zoom'))).toBe(false);
  });
});
