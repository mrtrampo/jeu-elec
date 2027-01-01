/**
 * Le didacticiel guidé : une machine à étapes **pure** (aucun DOM — testée
 * sans navigateur) qui transforme la première venue au niveau 1 en apprentissage
 * par le geste réel. Chaque étape attend un événement d'interface (cliquer une
 * pièce de la boîte, tourner la vue, prendre un outil, poser, gommer…) : le
 * joueur ne lit pas comment faire, il **le fait**, et la consigne suivante
 * arrive seule. main.ts fabrique les événements et affiche la bannière ;
 * l'écran sait tout, ici on ne fait que reconnaître le geste attendu.
 *
 * Les événements hors séquence sont ignorés : rien n'oblige à suivre l'ordre
 * des doigts près, la machine attend son geste et « Passer » termine tout.
 */

export type CoachEventKind =
  | 'click-part'
  | 'orbit'
  | 'zoom'
  | 'reset-view'
  | 'backdrop'
  | 'toggle-lamp'
  | 'place'
  | 'erase'
  | 'tool'
  /** Panneau de tracé déplié par son bouton de repli (#10, étape 1). */
  | 'panel'
  /** Panneau redimensionné à la poignée ou au clavier (#10, étape 2). */
  | 'resize'
  /** Élément désigné avec l'outil Sélection (le board qualifie `subject`). */
  | 'select'
  /** Composant déplacé par la Sélection (arrive en `x`,`y`). */
  | 'move'
  /** Composant tourné — clic sur « Tourner » ou flèches, rotation réussie. */
  | 'rotate-piece'
  /** Fil tracé avec succès. */
  | 'wire'
  /** « Tout effacer » a vidé un plan qui n'était pas vide. */
  | 'clear'
  /* --- Gestes de la fenêtre de résultat (#16 du script d'ouverture). --- */
  /** Clic sur la photo : le couvercle se lève, le câblage révélé apparaît. */
  | 'photo'
  /** Bascule « scène 3D ↔ schéma » en bas de la fenêtre. */
  | 'view'
  /** Pointe (ou clique) une carte de récompense marquée « Nouveau ! ». */
  | 'badge-new'
  /** Pointe une carte de récompense encore à obtenir. */
  | 'badge-rest'
  /** Clic en dehors de la fenêtre : elle se referme. */
  | 'modal-outside'
  /** Le bouton « Niveau suivant » — dans la fenêtre ou dans le HUD. */
  | 'next-level';

export interface CoachEvent {
  kind: CoachEventKind;
  /** Outil choisi, pour les événements « tool » (battery, lamp, wire, erase…). */
  tool?: string;
  /** Genre de ce que le geste a touché (piece posée, sélectionnée, bougée). */
  subject?: string;
  /** Ce que la gomme a effacé (événement « erase »). */
  erased?: 'component' | 'wire';
  /** Case d'arrivée d'un déplacement, orientation après une rotation. */
  x?: number;
  y?: number;
  rot?: number;
}

export type CoachTarget =
  | 'scene'
  | 'palette'
  | 'board'
  | 'edit'
  /** Bouton d'un outil précis de la réserve (surbrillance du geste exact). */
  | 'tool-select'
  | 'tool-lamp'
  | 'tool-wire'
  | 'tool-erase'
  /** Boutons d'action de la rangée d'édition (pas des outils à proprement parler). */
  | 'btn-rotate'
  | 'btn-clear'
  | 'reset'
  | 'backdrop'
  /** Languette flottante qui déplie le panneau de tracé (#10). */
  | 'toggle'
  /** Poignée de redimensionnement du panneau (#10). */
  | 'grip'
  /** Photo de la boîte, dans la fenêtre de résultat (#16). */
  | 'photo'
  /** Bouton de bascule scène ↔ schéma (#16). */
  | 'view'
  /** Première carte de récompense « Nouveau ! » (#16, résolue à la volée). */
  | 'badge-new'
  /** Première carte de récompense encore à obtenir (#16, résolue à la volée). */
  | 'badge-rest'
  /** Bouton « Niveau suivant » du HUD (#16). */
  | 'hud-next'
  | null;

/**
 * Invitation visuelle d'une étape (#10) : ce que le plan doit dessiner en
 * pointillés dorés pendant que la consigne court. Pure donnée, sans DOM.
 */
export interface CoachHint {
  /** Symbole fantais à poser sur la grille (l'empreinte à reproduire). */
  ghost?: { kind: 'battery' | 'lamp' | 'switch'; x: number; y: number; rot?: number };
  /** Points à cercler d'un anneau (borne à cliquer, case d'arrivée…). */
  rings?: { x: number; y: number }[];
  /** Fil à tracer, de borne à borne. */
  wire?: [{ x: number; y: number }, { x: number; y: number }];
}

export interface CoachStep {
  /** Consigne affichée à la bannière. */
  text: string;
  /** Zone de l'interface à faire clignoter (résolue côté écran). */
  target: CoachTarget;
  /** L'événement reçu termine-t-il l'étape ? */
  accepts: (e: CoachEvent) => boolean;
  /** Tracé doré qui accompagne l'étape (voir CoachHint). */
  hint?: CoachHint;
  /**
   * #16 : geste que l'écran **fabrique** quand la cible de l'étape n'existe
   * pas à l'écran (vitrine de récompenses vide, photo absente…). Une vitrine
   * qu'on ne peut pas pointer ne doit jamais faire attendre le joueur.
   */
  nudge?: CoachEventKind;
  /**
   * Didacticiel **très restrictif** : pendant cette étape, l'écran avale tout
   * geste pointé hors des cibles autorisées (un halo le rappelle sur la cible)
   * — le joueur ne peut faire que ce que la consigne demande. « Passer »
   * reste toujours cliquable : personne n'est retenu en otage.
   */
  lock?: boolean;
  /**
   * Éléments qui restent permises en plus de `target` quand `lock` court :
   * à poser quand le geste attendu se déroule ailleurs que la cible surlignée
   * (prendre la Lampe dans la réserve, puis la poser **sur le plan**).
   */
  allow?: CoachTarget[];
}

const toolIs = (e: CoachEvent, ...tools: string[]): boolean =>
  e.kind === 'tool' && !!e.tool && tools.includes(e.tool);

/** Le parcours complet, dans l'ordre du geste : la boîte d'abord (observer,
 *  tourner, visser), le plan ensuite (réserve, pose, gomme, fil).
 *
 *  Toutes les étapes sont **restrictives** (`lock`) : le joueur ne peut
 *  interagir qu'avec ce que la consigne demande (plus la zone où se déroule
 *  le geste quand il diffère de la cible surlignée, cf. `allow`).
 *  « Passer » reste cliquable partout. */
export function coachSteps(): CoachStep[] {
  return [
    {
      text: 'Clique la pile, au fond de la boîte : examine-la sans crainte.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'click-part',
    },
    {
      text: 'Fais glisser le doigt ou la souris autour de la boîte : la caméra tourne.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'orbit',
    },
    {
      text: 'Clique l’ampoule : dévissée, elle s’éteint.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      text: 'Revisse-la d’un clic : la lampe repart.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      // La consigne laisse le choix de la pièce : on éclaire la réserve entière.
      text: 'Sous le plan, la réserve : prends l’outil Lampe.',
      target: 'palette',
      lock: true,
      accepts: (e) => toolIs(e, 'battery', 'lamp', 'switch'),
    },
    {
      text: 'Clique une case du plan : le symbole se pose sur la grille.',
      target: 'board',
      lock: true,
      accepts: (e) => e.kind === 'place',
    },
    {
      text: 'Prends maintenant la Gomme, dans la rangée du haut.',
      target: 'tool-erase',
      lock: true,
      accepts: (e) => toolIs(e, 'erase'),
    },
    {
      text: 'Clique ton symbole : la gomme l’efface d’un coup.',
      target: 'board',
      lock: true,
      accepts: (e) => e.kind === 'erase',
    },
    {
      text: 'Ne reste qu’à câbler : prends le Fil et relie les bornes. À toi de jouer !',
      target: 'tool-wire',
      lock: true,
      accepts: (e) => toolIs(e, 'wire'),
    },
  ];
}

/**
 * #08 du script d'ouverture : le didacticiel **scène 3D**, piloté par la
 * machine d'ouverture (docs/prise-en-main.md § 4). Les six commandes du
 * monde physique, vécues du premier coup : pivoter, zoomer, dévisser,
 * revisser, recentrer la vue, changer l'ambiance. Comme pour le parcours
 * historique, le joueur fait le geste au lieu de le lire ; « Passer » reste
 * disponible (une ligne d'objectif prend alors le relais, côté main.ts).
 */
export function sceneCoachSteps(): CoachStep[] {
  return [
    {
      text: 'Pivote la vue : fais glisser la souris (ou un doigt) sur la scène.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'orbit',
    },
    {
      text: 'Zoom et dézoome : molette de la souris, ou deux doigts pincés.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'zoom',
    },
    {
      text: 'Clique l’ampoule : dévissée, elle s’éteint.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      text: 'Clique-la encore : revisserie, elle repart.',
      target: 'scene',
      lock: true,
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      text: 'Besoin de souffler ? Le bouton « Vue initiale » recentre la caméra.',
      target: 'reset',
      lock: true,
      accepts: (e) => e.kind === 'reset-view',
    },
    {
      text: 'Et pour le plaisir, change l’ambiance de l’atelier.',
      target: 'backdrop',
      lock: true,
      accepts: (e) => e.kind === 'backdrop',
    },
  ];
}

/**
 * #10 du script d'ouverture : le **didacticiel schéma**, les treize gestes
 * dictés par docs/prise-en-main.md § 4 — déplier le panneau, lui donner sa
 * taille, poser pile et ampoule sur leurs empreintes dorées, sélectionner,
 * déplacer, tourner, câbler, puis gommer l'ampoule, un fil, tout le reste.
 *
 * La géométrie (`SCHEMA_DRILL`) est figée pour que les étapes se tiennent :
 * après le déplacement et la rotation, les bornes de l'ampoule restent loin
 * de celles de la pile, et le fil à tracer est un « grand fil » plutôt à
 * gauche du plan. Les invites dorées (`hint`) montrent l'empreinte, la case
 * d'arrivée ou les bornes à relier — sans jamais bloquer un autre geste.
 */
export const SCHEMA_DRILL = {
  /** Case de pose de la pile (horizontale, bornes à gauche et à droite). */
  battery: { x: 1, y: 2, rot: 0 },
  /** Case de pose de l'ampoule : loin de la pile, en bas à droite. */
  lamp: { x: 5, y: 5, rot: 0 },
  /** Case d'arrivée du déplacement, puis de la rotation (bornes verticales). */
  moved: { x: 6, y: 2, rot: 1 },
  /** Borne de départ du grand fil (pile) et bute visuelle (ampoule). */
  wire: [
    { x: 2, y: 2 },
    { x: 6, y: 3 },
  ] as const,
};

export function schemaCoachSteps(): CoachStep[] {
  const d = SCHEMA_DRILL;
  return [
    {
      text: 'Le panneau « Mon schéma » est replié contre le bord : clique son chevron pour le déplier.',
      target: 'toggle',
      lock: true,
      accepts: (e) => e.kind === 'panel',
    },
    {
      text: 'Attrape le bord du panneau et fais-le glisser : donne-lui ta taille.',
      target: 'grip',
      lock: true,
      accepts: (e) => e.kind === 'resize',
    },
    {
      text: 'Pose la pile sur l’empreinte dorée : l’outil Pile est déjà pris, clique la case.',
      target: 'board',
      lock: true,
      accepts: (e) =>
        e.kind === 'place' && e.subject === 'battery' && e.x === d.battery.x && e.y === d.battery.y,
      hint: { ghost: { kind: 'battery', x: d.battery.x, y: d.battery.y, rot: d.battery.rot } },
    },
    {
      // La cible est le bouton de la réserve, mais le geste se finit sur le plan.
      text: 'Éloigne-toi de la pile : prends la Lampe et pose-la sur sa propre empreinte.',
      target: 'tool-lamp',
      allow: ['board'],
      lock: true,
      accepts: (e) =>
        e.kind === 'place' && e.subject === 'lamp' && e.x === d.lamp.x && e.y === d.lamp.y,
      hint: { ghost: { kind: 'lamp', x: d.lamp.x, y: d.lamp.y, rot: d.lamp.rot } },
    },
    {
      text: 'Voici l’outil Sélection — le curseur devient une main. Prends-le.',
      target: 'tool-select',
      lock: true,
      accepts: (e) => toolIs(e, 'select'),
    },
    {
      text: 'Désigne l’ampoule que tu viens de poser.',
      target: 'board',
      lock: true,
      accepts: (e) => e.kind === 'select' && e.subject === 'lamp',
    },
    {
      text: 'Fais-la glisser jusqu’à la case cerclée.',
      target: 'board',
      lock: true,
      accepts: (e) =>
        e.kind === 'move' && e.subject === 'lamp' && e.x === d.moved.x && e.y === d.moved.y,
      hint: { rings: [{ x: d.moved.x, y: d.moved.y }] },
    },
    {
      // Le quart de tour se vit aussi au clavier (flèches) ou en tournant la
      // lampe sur le plan : le plan reste donc permis sous ce verrou.
      text: 'Tourne-la d’un quart de tour avec le bouton « Tourner » du haut du plan.',
      target: 'btn-rotate',
      allow: ['board'],
      lock: true,
      accepts: (e) => e.kind === 'rotate-piece' && e.subject === 'lamp' && e.rot === d.moved.rot,
      hint: {
        rings: [
          { x: d.moved.x, y: d.moved.y - 1 },
          { x: d.moved.x, y: d.moved.y + 1 },
        ],
      },
    },
    {
      text: 'Prends le Fil et relie une borne de la pile à une borne de l’ampoule.',
      target: 'tool-wire',
      allow: ['board'],
      lock: true,
      accepts: (e) => e.kind === 'wire',
      hint: {
        rings: [
          { x: d.wire[0].x, y: d.wire[0].y },
          { x: d.wire[1].x, y: d.wire[1].y },
        ],
        wire: [{ ...d.wire[0] }, { ...d.wire[1] }],
      },
    },
    {
      text: 'Pour corriger, il y a la gomme : prends-la dans la rangée du haut.',
      target: 'tool-erase',
      lock: true,
      accepts: (e) => toolIs(e, 'erase'),
    },
    {
      text: 'Clique l’ampoule : la gomme l’efface.',
      target: 'board',
      lock: true,
      accepts: (e) => e.kind === 'erase' && e.erased === 'component',
    },
    {
      text: 'Efface maintenant un fil.',
      target: 'board',
      lock: true,
      accepts: (e) => e.kind === 'erase' && e.erased === 'wire',
    },
    {
      text: 'Et « Tout effacer » remet le plan à zéro. À toi : vide tout !',
      target: 'btn-clear',
      lock: true,
      accepts: (e) => e.kind === 'clear',
    },
  ];
}

/**
 * #16 du script d'ouverture : le **didacticiel de la fenêtre de résultat**
 * (docs/prise-en-main.md § 4) — six gestes pour apprivoiser la fenêtre qui
 * s'ouvre après la victoire : lever le couvercle sur la photo, basculer de la
 * scène au schéma, pointer les cartes « Nouveau ! » puis celles restant à
 * obtenir, refermer la fenêtre en cliquant à côté, repartir par « Niveau
 * suivant ». Les deux cartes se **pointent** : à défaut de souris, un simple
 * clic compte ; et faute de carte à pointer, l'écran fabrique le geste
 * (`nudge`) — la vitrine ne retient jamais personne en otage.
 */
export function resultCoachSteps(): CoachStep[] {
  return [
    {
      text: 'Clique sur la boîte : le couvercle se soulève et montre le câblage caché.',
      target: 'photo',
      accepts: (e) => e.kind === 'photo',
      nudge: 'photo',
    },
    {
      text: 'En bas de la fenêtre, compare : la scène 3D d’un côté, ton schéma de l’autre.',
      target: 'view',
      accepts: (e) => e.kind === 'view',
      nudge: 'view',
    },
    {
      text: 'Voici tes récompenses, marquées « Nouveau ! » — passe le doigt dessus.',
      target: 'badge-new',
      accepts: (e) => e.kind === 'badge-new',
      nudge: 'badge-new',
    },
    {
      text: 'Et celles-ci t’attendent encore : la prochaine fois seront à toi.',
      target: 'badge-rest',
      accepts: (e) => e.kind === 'badge-rest',
      nudge: 'badge-rest',
    },
    {
      text: 'Clique à côté de la fenêtre pour la refermer.',
      target: null,
      accepts: (e) => e.kind === 'modal-outside',
    },
    {
      text: '« Niveau suivant » quand tu veux. Le jeu est à toi !',
      target: 'hud-next',
      accepts: (e) => e.kind === 'next-level',
      nudge: 'next-level',
    },
  ];
}

/** Avance d'une étape quand le geste attendu arrive ; ignore tout le reste. */
export class Coach {
  private idx = 0;

  constructor(private readonly steps: readonly CoachStep[]) {}

  get done(): boolean {
    return this.idx >= this.steps.length;
  }

  get index(): number {
    return this.idx;
  }

  get total(): number {
    return this.steps.length;
  }

  current(): CoachStep | null {
    return this.done ? null : this.steps[this.idx]!;
  }

  /** Renvoie vrai si l'événement a fait avancer la machine. */
  feed(e: CoachEvent): boolean {
    const step = this.current();
    if (!step || !step.accepts(e)) return false;
    this.idx++;
    return true;
  }

  /** « Passer le didacticiel » : fin immédiate, sans frustration. */
  skip(): void {
    this.idx = this.steps.length;
  }

  /** Remet le parcours à zéro (après une réinitialisation complète). */
  reset(): void {
    this.idx = 0;
  }
}

/**
 * Vers quelle page du tutoriel renvoyer quand l'élève **butte en boucle** sur
 * un état de validation (accompagnement de `main.ts`) : « boucle à fermer »
 * est une série sans boucle → fiche « série » ; un branchement faux → fiche
 * « dérivation ». La fiche proposée peut être encore verrouillée : l'appelant
 * la débloque à la volée — un élève qui demande de l'aide mérite qu'on la lui
 * donne, même s'il n'a pas encore croisé le niveau pourvoyeur.
 */
export const TUTORIAL_LINK_ICONS: Record<string, string> = {
  dangling: 'serie',
  topology: 'derivation',
};
