// La planche et son couvercle : la boîte noire n'est plus un plateau muet,
// c'est un socle de bois **ajusté au circuit**, percé d'un trou par pièce —
// douille traversante (l'ampoule se visse et s'en dévisse à travers son trou),
// fente pour la lame de l'interrupteur, trou large pour le corps de la pile
// (les bornes dépassent et restent branchables). Un couvercle de bois plein,
// percé des mêmes ouvertures, masque le câblage ; à la révélation, deux vis de
// laiton tournent et le couvercle se lève, droit, hors champ.
//
// Ce module est **pur** (aucun import Three.js) : les formes exactes des trous
// et des évidements sont décidées ici, à partir des géométries réelles de
// `models.ts`, et testées sans DOM. La scène 3D ne fait que les exécuter.

/** Espèce d'une pièce posée. */
export type PlacedKind = 'lamp' | 'switch' | 'battery';

/** Position d'une pièce sur la scène (grille de `componentPos`, main.ts). */
export interface PlacedPart {
  kind: PlacedKind;
  x: number;
  z: number;
  /** Rotation du modèle autour de Y, en degrés (multiples de 90). */
  rotDeg: number;
}

/** Demi-emprise au sol d'un composant, non tourné (x le long, z en travers). */
export interface Footprint {
  x: number;
  z: number;
}

/**
 * Emprises mesurées sur les modèles (`models.ts`), bornes comprises :
 * - lampe : douille centrée (embase r 0,10) + bornes céramique à x ±0,1 ;
 * - pile : socle 0,66 × 0,22 + bornes et cosses à ±0,35 ;
 * - interrupteur : la plus large des trois variantes — pots céramique à
 *   ±0,15 (r 0,08) pour le levier, planche 0,44 du couteau.
 */
export function footprint(kind: PlacedKind): Footprint {
  if (kind === 'battery') return { x: 0.35, z: 0.12 };
  if (kind === 'switch') return { x: 0.245, z: 0.095 };
  return { x: 0.145, z: 0.105 };
}

/** Le périmètre de la planche : centre et demi-extentions (axes monde). */
export interface Plancher {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
}

/** Marge de bois autour de l'empreinte des pièces (le câble passe à l'aise). */
const MARGIN = 0.12;
/** Le socle ne devient jamais une assiette : taille au repos (demi-x, demi-z). */
const MIN_HX = 0.5;
const MIN_HZ = 0.36;

/** Rotation d'un nombre impair de quarts de tour ? (l'emprise tourne avec). */
export function isTurned(rotDeg: number): boolean {
  return Math.round(((((rotDeg % 360) + 360) % 360) / 90)) % 2 !== 0;
}

/** Empreinte au sol d'une pièce posée (l'emprise tourne avec la pièce). */
export function partBox(part: PlacedPart): { x0: number; x1: number; z0: number; z1: number } {
  const f = footprint(part.kind);
  const turned = isTurned(part.rotDeg);
  const hx = turned ? f.z : f.x;
  const hz = turned ? f.x : f.z;
  return { x0: part.x - hx, x1: part.x + hx, z0: part.z - hz, z1: part.z + hz };
}

/**
 * La planche ajustée au circuit : plus petite boîte englobant toutes les
 * empreintes + marge, bornée par une taille au repos. Une planche vide est
 * une planche au repos (centrée, taille minimale).
 */
export function plancherFor(parts: readonly PlacedPart[]): Plancher {
  if (parts.length === 0) return { cx: 0, cz: 0, hx: MIN_HX, hz: MIN_HZ };
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const p of parts) {
    const b = partBox(p);
    x0 = Math.min(x0, b.x0);
    x1 = Math.max(x1, b.x1);
    z0 = Math.min(z0, b.z0);
    z1 = Math.max(z1, b.z1);
  }
  return {
    cx: (x0 + x1) / 2,
    cz: (z0 + z1) / 2,
    hx: Math.max(MIN_HX, (x1 - x0) / 2 + MARGIN),
    hz: Math.max(MIN_HZ, (z1 - z0) / 2 + MARGIN),
  };
}

/**
 * Une ouverture du bois : rectangle à coins arrondis (rayon r) ou cercle,
 * en coordonnées monde.
 */
export type CoverHole =
  | { kind: 'rect'; cx: number; cz: number; hx: number; hz: number; r: number }
  | { kind: 'circle'; cx: number; cz: number; r: number };

/**
 * L'ouverture qu'une pièce impose au **couvercle** (bande y ∈ [0,09 ; 0,11]) :
 * le couvercle se pose par-dessus les pièces et se lève à la verticale — son
 * trou doit passer la plus large section balayée entre le bois et le haut des
 * broches.
 * - lampe : raquette passant le collier fileté (r 0,062) ET les deux bornes
 *   à ±0,1, dont les fûts traversent la bande du couvercle ;
 * - pile : grand trou passant les vases (r 0,062 à x ±0,17) et laissant les
 *   bornes à ±0,31 traverser par leurs trous ;
 * - interrupteur : pots et planche (±0,235) + la lame qui bascule entre les
 *   potences ; l'axe long suit la rotation de la pièce (rotation Y).
 */
export function coverHole(part: PlacedPart): CoverHole {
  const turned = isTurned(part.rotDeg);
  if (part.kind === 'lamp') {
    const hx = turned ? 0.085 : 0.145;
    const hz = turned ? 0.145 : 0.085;
    return { kind: 'rect', cx: part.x, cz: part.z, hx, hz, r: 0.08 };
  }
  if (part.kind === 'battery') {
    const hx = turned ? 0.095 : 0.35;
    const hz = turned ? 0.35 : 0.095;
    return { kind: 'rect', cx: part.x, cz: part.z, hx, hz, r: 0.05 };
  }
  const th = (part.rotDeg * Math.PI) / 180;
  const dx = Math.cos(th);
  const dz = -Math.sin(th); // direction locale +x dans le monde
  const along = 0.015; // la fente glisse vers le côté de la lame
  const hx = turned ? 0.105 : 0.28;
  const hz = turned ? 0.28 : 0.105;
  return { kind: 'rect', cx: part.x + dx * along, cz: part.z + dz * along, hx, hz, r: 0.05 };
}

/**
 * L'évidement d'une pièce dans le **bois de la planche** : la douille
 * traverse (cercle un peu plus large que le collier, l'embase porcelaine
 * repose sur le bois), le socle de la pile et le socle de l'interrupteur
 * s'y logent à jeu — l'interrupteur, lui, est évidé largement (pots compris)
 * pour qu'on voie la planche posée dans son lit.
 */
export function trayHole(part: PlacedPart): CoverHole {
  const turned = isTurned(part.rotDeg);
  if (part.kind === 'lamp') {
    return { kind: 'circle', cx: part.x, cz: part.z, r: 0.072 };
  }
  if (part.kind === 'battery') {
    const hx = turned ? 0.122 : 0.345;
    const hz = turned ? 0.345 : 0.122;
    return { kind: 'rect', cx: part.x, cz: part.z, hx, hz, r: 0.02 };
  }
  const hx = turned ? 0.095 : 0.245;
  const hz = turned ? 0.245 : 0.095;
  return { kind: 'rect', cx: part.x, cz: part.z, hx, hz, r: 0.03 };
}

/**
 * Vis de laiton du couvercle : deux coins en diagonale du plancher. L'inset
 * (0,09) garde la tête de vis sur le bois, à l'écart de toute ouverture : la
 * plus grande demi-emprise (pile, 0,38) centrée reste à un angle vide.
 */
export function screwSpots(p: Plancher): Array<{ x: number; z: number }> {
  const inset = 0.09;
  return [
    { x: p.cx - p.hx + inset, z: p.cz - p.hz + inset },
    { x: p.cx + p.hx - inset, z: p.cz + p.hz - inset },
  ];
}
