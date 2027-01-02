// Le didacticiel guidé : la machine à étapes est pure (aucun DOM), on
// vérifie qu'elle reconnaît exactement les gestes attendus, dans l'ordre,
// et ignore tout le reste — une fausse manipulation ne doit jamais la
// faire avancer ni la bloquer.
import { describe, expect, it } from 'vitest';
import {
  Coach,
  SCHEMA_DRILL,
  coachSteps,
  resultCoachSteps,
  schemaCoachSteps,
  sceneCoachSteps,
  type CoachEvent,
} from '../src/game/coach';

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
    // les zones à mettre en avant couvrent boîte, réserve, plan et boutons
    // précis des rangées (plus la rangée entière : l'étape désigne le bouton).
    const targets = new Set(steps.map((s) => s.target));
    for (const t of ['scene', 'palette', 'board', 'tool-erase', 'tool-wire'] as const) {
      expect(targets.has(t), t).toBe(true);
    }
    // Le parcours est restrictif : chaque étape verrouille le plateau.
    for (const s of steps) expect(s.lock, s.text).toBe(true);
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
    for (const s of steps) {
      expect(s.text.length).toBeGreaterThan(10);
      expect(s.lock, s.text).toBe(true); // la séquence vécue est restrictive
    }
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

describe('coach #10 : le didacticiel schéma du script d’ouverture', () => {
  /** Les treize gestes dictés, dans l'ordre du scénario. */
  const d = SCHEMA_DRILL;
  const happy: CoachEvent[] = [
    { kind: 'panel' },
    { kind: 'resize' },
    { kind: 'place', subject: 'battery', x: d.battery.x, y: d.battery.y },
    { kind: 'place', subject: 'lamp', x: d.lamp.x, y: d.lamp.y },
    { kind: 'tool', tool: 'select' },
    { kind: 'select', subject: 'lamp' },
    { kind: 'move', subject: 'lamp', x: d.moved.x, y: d.moved.y },
    { kind: 'rotate-piece', subject: 'lamp', rot: d.moved.rot },
    { kind: 'wire' },
    { kind: 'tool', tool: 'erase' },
    { kind: 'erase', erased: 'component' },
    { kind: 'erase', erased: 'wire' },
    { kind: 'clear' },
  ];

  it('les treize gestes dictés se jouent tous, dans l’ordre exact', () => {
    const coach = new Coach(schemaCoachSteps());
    for (const [i, e] of happy.entries()) {
      expect(coach.feed(e), `étape ${i + 1} : ${JSON.stringify(e)}`).toBe(true);
    }
    expect(coach.done).toBe(true);
  });

  it('treize étapes, chacune avec sa consigne', () => {
    const steps = schemaCoachSteps();
    expect(steps.length).toBe(13);
    for (const s of steps) {
      expect(s.text.length).toBeGreaterThan(10);
      expect(s.accepts).toBeTypeOf('function');
    }
  });

  it('les cibles surlignées désignent le bouton précis, pas la rangée entière', () => {
    const targets = new Set(schemaCoachSteps().map((s) => s.target));
    for (const t of [
      'toggle',
      'grip',
      'board',
      'tool-lamp',
      'tool-select',
      'btn-rotate',
      'tool-wire',
      'tool-erase',
      'btn-clear',
    ] as const) {
      expect(targets.has(t), t).toBe(true);
    }
    expect(targets.has('edit'), 'la rangée entière ne se surligne plus').toBe(false);
  });

  it('le drill est restrictif : chaque étape verrouille, et le plan reste permis quand le geste s’y vit', () => {
    for (const s of schemaCoachSteps()) expect(s.lock, s.text).toBe(true);
    // Étapes « bouton » dont le geste se finit sur le plan : le plan doit
    // rester autorisé, sinon le verrou enfermerait le joueur hors de son geste.
    const buttonThenBoard = ['tool-lamp', 'btn-rotate', 'tool-wire'];
    for (const s of schemaCoachSteps()) {
      if (s.target && buttonThenBoard.includes(s.target)) {
        expect((s.allow ?? []).includes('board'), s.text).toBe(true);
      }
    }
  });

  it('les gestes hors étape ou hors géométrie n’avancent rien', () => {
    const coach = new Coach(schemaCoachSteps());
    // Avant de déplier le panneau, un redimensionnement ne fait rien.
    expect(coach.feed({ kind: 'resize' })).toBe(false);
    expect(coach.feed({ kind: 'panel' })).toBe(true);
    expect(coach.feed({ kind: 'resize' })).toBe(true);
    // Toute position de pose de la pile est acceptée (position-indépendant).
    expect(
      coach.feed({ kind: 'place', subject: 'battery', x: d.battery.x, y: d.battery.y + 1 }),
    ).toBe(true);
    expect(coach.feed({ kind: 'place', subject: 'battery', x: d.battery.x, y: d.battery.y })).toBe(
      false,
    ); // déjà posée : l'étape est close
    // Un outil Sélection pris d'avance ne saute pas l'étape 4 : la pose de
    // l'ampoule reste le seul geste qui la ferme. (Étapes 1 et 2 déjà closes.)
    expect(coach.feed({ kind: 'tool', tool: 'select' })).toBe(false);
    expect(coach.feed({ kind: 'place', subject: 'lamp', x: d.lamp.x, y: d.lamp.y })).toBe(true);
    // L'étape 5 attend l'outil Sélection — un geste sur le plan n'est pas lui.
    expect(coach.feed({ kind: 'select', subject: 'lamp' })).toBe(false);
    expect(coach.feed({ kind: 'tool', tool: 'select' })).toBe(true);
    // Un fil désigné n'est pas l'ampoule.
    expect(coach.feed({ kind: 'select', subject: 'wire' })).toBe(false);
    expect(coach.feed({ kind: 'select', subject: 'lamp' })).toBe(true);
    // Un quart de tour tenté avant d'avoir déplacé l'ampoule ne compte pas.
    expect(coach.feed({ kind: 'rotate-piece', subject: 'lamp', rot: d.moved.rot })).toBe(false);
    // Un déplacement qui n'atteint pas la case cerclée ne compte pas.
    expect(coach.feed({ kind: 'move', subject: 'lamp', x: d.moved.x + 1, y: d.moved.y })).toBe(
      false,
    );
    expect(coach.feed({ kind: 'move', subject: 'lamp', x: d.moved.x, y: d.moved.y })).toBe(true);
    // Ni une rotation qui ne vise pas la borne indiquée.
    expect(coach.feed({ kind: 'rotate-piece', subject: 'lamp', rot: 2 })).toBe(false);
    expect(coach.feed({ kind: 'rotate-piece', subject: 'lamp', rot: d.moved.rot })).toBe(true);
    // Le fil se dessine avec l'outil Fil ; la gomme attend son outil.
    expect(coach.feed({ kind: 'erase', erased: 'component' })).toBe(false);
    expect(coach.feed({ kind: 'wire' })).toBe(true);
    // L'ampoule attend la gomme, le fil attend l'ampoule, l'effacement total
    // attend qu'il reste encore de quoi vider le plan.
    expect(coach.feed({ kind: 'erase', erased: 'wire' })).toBe(false);
    expect(coach.feed({ kind: 'tool', tool: 'erase' })).toBe(true);
    expect(coach.feed({ kind: 'erase', erased: 'wire' })).toBe(false);
    expect(coach.feed({ kind: 'erase', erased: 'component' })).toBe(true);
    expect(coach.feed({ kind: 'clear' })).toBe(false);
    expect(coach.feed({ kind: 'erase', erased: 'wire' })).toBe(true);
    expect(coach.feed({ kind: 'clear' })).toBe(true);
    expect(coach.done).toBe(true);
  });

  it('après déplacer et tourner, les bornes de l’ampoule ne touchent pas celles de la pile', () => {
    // Bornes de la pile posée (horizontale) : à gauche et à droite.
    const bat = [
      { x: d.battery.x - 1, y: d.battery.y },
      { x: d.battery.x + 1, y: d.battery.y },
    ];
    // Ampoule déplacée puis tournée d'un quart de tour : bornes en haut/bas.
    const lamp = [
      { x: d.moved.x, y: d.moved.y - 1 },
      { x: d.moved.x, y: d.moved.y + 1 },
    ];
    for (const a of bat) for (const b of lamp) expect(a).not.toEqual(b);
    // Le fil du didacticiel part bien d'une borne de la pile…
    expect(bat).toContainEqual({ x: d.wire[0].x, y: d.wire[0].y });
    // …et bute sur la borne atteinte par l'anneau après rotation.
    expect(lamp).toContainEqual({ x: d.wire[1].x, y: d.wire[1].y });
  });

  it('les invites dorées jalonnent les étapes de pose, déplacement et câblage', () => {
    const steps = schemaCoachSteps();
    expect(steps[2]!.hint?.ghost).toEqual({
      kind: 'battery',
      x: d.battery.x,
      y: d.battery.y,
      rot: d.battery.rot,
    });
    expect(steps[3]!.hint?.ghost).toEqual({
      kind: 'lamp',
      x: d.lamp.x,
      y: d.lamp.y,
      rot: d.lamp.rot,
    });
    expect(steps[6]!.hint?.rings).toEqual([{ x: d.moved.x, y: d.moved.y }]);
    expect(steps[7]!.hint?.rings).toEqual([
      { x: d.moved.x, y: d.moved.y - 1 },
      { x: d.moved.x, y: d.moved.y + 1 },
    ]);
    expect(steps[8]!.hint?.wire).toEqual([
      { x: d.wire[0].x, y: d.wire[0].y },
      { x: d.wire[1].x, y: d.wire[1].y },
    ]);
    // Les étapes d'interface pure n'affichent rien sur le plan.
    expect(steps[0]!.hint).toBeUndefined();
    expect(steps[1]!.hint).toBeUndefined();
  });

  it('« Passer » rend la main immédiatement', () => {
    const coach = new Coach(schemaCoachSteps());
    coach.feed({ kind: 'panel' });
    coach.skip();
    expect(coach.done).toBe(true);
    expect(coach.feed({ kind: 'resize' })).toBe(false);
  });
});

describe('coach #16 : le didacticiel de la fenêtre de résultat', () => {
  /** Les six gestes dictés, dans l'ordre du scénario. */
  const happy: CoachEvent[] = [
    { kind: 'photo' },
    { kind: 'view' },
    { kind: 'badge-new' },
    { kind: 'badge-rest' },
    { kind: 'modal-outside' },
    { kind: 'next-level' },
  ];

  it('les six gestes dictés se jouent tous, dans l’ordre exact', () => {
    const coach = new Coach(resultCoachSteps());
    for (const [i, e] of happy.entries()) {
      expect(coach.feed(e), `étape ${i + 1} : ${JSON.stringify(e)}`).toBe(true);
    }
    expect(coach.done).toBe(true);
    expect(coach.current()).toBeNull();
  });

  it('six étapes, chacune avec sa consigne et son geste exclusif', () => {
    const steps = resultCoachSteps();
    expect(steps.length).toBe(6);
    for (const [i, s] of steps.entries()) {
      expect(s.text.length, `étape ${i}`).toBeGreaterThan(10);
      // Volontairement **non verrouillée** : la fenêtre de résultat reste
      // manipulable librement (fermer au clic dehors est l'un des gestes).
      expect(s.lock, `étape ${i} ne doit pas verrouiller`).toBeFalsy();
      // Chaque étape n'accepte que SON geste, et refuse les autres.
      expect(s.accepts(happy[i]!), `étape ${i}`).toBe(true);
      for (const [j, e] of happy.entries()) {
        if (j !== i) expect(s.accepts(e), `étape ${i} doit refuser ${e.kind}`).toBe(false);
      }
    }
  });

  it('les vitrines sans cible possible se passent seules (nudge)', () => {
    // Les deux cartes se « pointent » : faute de carte à l'écran, l'écran
    // fabrique le geste — les quatre premières étapes portent leur nudge.
    const steps = resultCoachSteps();
    for (const s of steps.slice(0, 4)) expect(s.nudge, s.text).toBeTruthy();
    // Fermer la fenêtre et partir sont des gestes qu'on peut toujours faire.
    expect(steps[4]!.nudge).toBeUndefined();
    expect(steps[5]!.nudge).toBeTruthy(); // « Niveau suivant » peut manquer (dernier niveau)
  });

  it('les gestes hors étape n’avancent rien', () => {
    const coach = new Coach(resultCoachSteps());
    expect(coach.feed({ kind: 'view' })).toBe(false);
    expect(coach.feed({ kind: 'badge-new' })).toBe(false);
    expect(coach.feed({ kind: 'modal-outside' })).toBe(false);
    expect(coach.feed({ kind: 'photo' })).toBe(true);
    // Pointer les cartes avant d'avoir basculé la vue : trop tôt.
    expect(coach.feed({ kind: 'badge-new' })).toBe(false);
    expect(coach.feed({ kind: 'view' })).toBe(true);
    coach.skip();
    expect(coach.done).toBe(true);
  });
});
