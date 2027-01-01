/** Types partagés : niveaux, simulation, schéma. */

export type ComponentKind = 'battery' | 'switch' | 'lamp';

export const COMPONENT_KINDS: readonly ComponentKind[] = ['battery', 'switch', 'lamp'];

/** Bornes normalisées : pile = pos/neg, interrupteur & lampe = a/b. */
export const TERMINALS: Record<ComponentKind, readonly [string, string]> = {
  battery: ['pos', 'neg'],
  switch: ['a', 'b'],
  lamp: ['a', 'b'],
};

export function terminalsOf(kind: ComponentKind): readonly [string, string] {
  return TERMINALS[kind];
}

/** État manipulable par le joueur : positions d'interrupteurs, ampoules vissées/dévissées. */
export interface SimState {
  /** id d'interrupteur -> true si fermé (appuyé). */
  closed: Record<string, boolean>;
  /** id d'ampoule -> true si vissée (présente). */
  present: Record<string, boolean>;
}

/** Composant monté sur le plateau (position gérée par la vue). */
export interface ComponentDef {
  id: string;
  kind: ComponentKind;
  label?: string;
  /** Identifiants des deux bornes, dans l'ordre [première, seconde]. */
  terms: [string, string];
  /** interrupteur : état initial (défaut : ouvert). */
  initialClosed?: boolean;
  /** lampe : état initial (défaut : vissée). */
  initialPresent?: boolean;
}

/** Indice progressif. `reveal` révèle du câblage dans la scène 3D. */
export interface Hint {
  text: string;
  reveal?: 'wire' | 'all';
}

/**
 * Niveau = une « boîte noire » : les composants accessibles au joueur et le
 * câblage caché sous le plateau. Le câblage (`links`) est aussi la solution :
 * chaque entrée relie deux bornes par un fil.
 */
export interface LevelDef {
  id: string;
  title: string;
  /** Consigne affichée au-dessus du plan de schéma. */
  prompt: string;
  goal?: string;
  /**
   * Court-circuit de pile = mécanique pédagogique de ce niveau (« le danger ») :
   * les tests tolèrent alors un court-circuit dans les états à interrupteurs fermés.
   */
  mayShortCircuit?: boolean;
  /**
   * Clin d'œil du diable : ce niveau (court-circuitable, voisin de 666) est
   * calibré dans les poids de complexité + la clé de départage du tri canonique
   * pour se ranger exactement au **rang 666** de la campagne. L'accomplissement
   * « Diabolique » (court-circuit au niveau 666) dépend de ce positionnement.
   */
  diable?: boolean;
  components: ComponentDef[];
  /** Câblage caché : paires de bornes « composant.terminal ». */
  links: string[][];
  hints: Hint[];
  /**
   * Longueur de fil (cases-unités, doublons décomptés) à ne pas dépasser pour
   * le badge « Économie de fils ». Calculée hors dépôt à la création du niveau
   * (longueur atteignable par construction), pas l'optimum absolu.
   */
  wireTarget?: number;
}

/** Références de bornes « composant.terminal ». */
export function parseTerminal(ref: string): { id: string; terminal: string } {
  const i = ref.indexOf('.');
  if (i < 0)
    throw new Error(`Référence de borne invalide : « ${ref} » (attendu : « id.terminal »).`);
  return { id: ref.slice(0, i), terminal: ref.slice(i + 1) };
}

export function terminalRef(id: string, terminal: string): string {
  return `${id}.${terminal}`;
}

export function componentById(level: LevelDef, id: string): ComponentDef {
  const c = level.components.find((x) => x.id === id);
  if (!c) throw new Error(`Composant inconnu : « ${id} ».`);
  return c;
}

export function initialSimState(level: LevelDef): SimState {
  const state: SimState = { closed: {}, present: {} };
  for (const c of level.components) {
    if (c.kind === 'switch') state.closed[c.id] = c.initialClosed ?? false;
    if (c.kind === 'lamp') state.present[c.id] = c.initialPresent ?? true;
  }
  return state;
}
