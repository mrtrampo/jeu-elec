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
  | 'tool';

export interface CoachEvent {
  kind: CoachEventKind;
  /** Outil choisi, pour les événements « tool » (battery, lamp, wire, erase…). */
  tool?: string;
}

export type CoachTarget = 'scene' | 'palette' | 'board' | 'edit' | 'reset' | 'backdrop' | null;

export interface CoachStep {
  /** Consigne affichée à la bannière. */
  text: string;
  /** Zone de l'interface à faire clignoter (résolue en élément par main.ts). */
  target: CoachTarget;
  /** Le geste qui clôt cette étape. */
  accepts(e: CoachEvent): boolean;
}

const toolIs = (e: CoachEvent, ...tools: string[]): boolean =>
  e.kind === 'tool' && !!e.tool && tools.includes(e.tool);

/** Le parcours complet, dans l'ordre du geste : la boîte d'abord (observer,
 *  tourner, visser), le plan ensuite (réserve, pose, gomme, fil). */
export function coachSteps(): CoachStep[] {
  return [
    {
      text: 'Clique la pile, au fond de la boîte : examine-la sans crainte.',
      target: 'scene',
      accepts: (e) => e.kind === 'click-part',
    },
    {
      text: 'Fais glisser le doigt ou la souris autour de la boîte : la caméra tourne.',
      target: 'scene',
      accepts: (e) => e.kind === 'orbit',
    },
    {
      text: 'Clique l’ampoule : dévissée, elle s’éteint.',
      target: 'scene',
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      text: 'Revisse-la d’un clic : la lampe repart.',
      target: 'scene',
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      text: 'Sous le plan, la réserve : prends l’outil Lampe.',
      target: 'palette',
      accepts: (e) => toolIs(e, 'battery', 'lamp', 'switch'),
    },
    {
      text: 'Clique une case du plan : le symbole se pose sur la grille.',
      target: 'board',
      accepts: (e) => e.kind === 'place',
    },
    {
      text: 'Prends maintenant la Gomme, dans la rangée du haut.',
      target: 'edit',
      accepts: (e) => toolIs(e, 'erase'),
    },
    {
      text: 'Clique ton symbole : la gomme l’efface d’un coup.',
      target: 'board',
      accepts: (e) => e.kind === 'erase',
    },
    {
      text: 'Ne reste qu’à câbler : prends le Fil et relie les bornes. À toi de jouer !',
      target: 'edit',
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
      accepts: (e) => e.kind === 'orbit',
    },
    {
      text: 'Zoom et dézoome : molette de la souris, ou deux doigts pincés.',
      target: 'scene',
      accepts: (e) => e.kind === 'zoom',
    },
    {
      text: 'Clique l’ampoule : dévissée, elle s’éteint.',
      target: 'scene',
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      text: 'Clique-la encore : revisserie, elle repart.',
      target: 'scene',
      accepts: (e) => e.kind === 'toggle-lamp',
    },
    {
      text: 'Besoin de souffler ? Le bouton « Vue initiale » recentre la caméra.',
      target: 'reset',
      accepts: (e) => e.kind === 'reset-view',
    },
    {
      text: 'Et pour le plaisir, change l’ambiance de l’atelier.',
      target: 'backdrop',
      accepts: (e) => e.kind === 'backdrop',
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
