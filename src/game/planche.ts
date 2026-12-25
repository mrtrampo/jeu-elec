/**
 * planche.ts — géométrie de la planche taillée au circuit.
 *
 * Logique **pure** (aucune dépendance à Three.js ni au DOM) : à partir des
 * pièces posées d'un niveau (positions + rotations), on calcule
 * - l'**empreinte** de chaque pièce au sol,
 * - le **plancher** ajusté au circuit (la planche de bois est dimensionnée à
 *   ce qu'elle porte, pas l'inverse),
 * - les **ouvertures du couvercle** au-dessus de chaque pièce,
 * - le **contour arrondi** et les deux **vis de laiton** du couvercle.
 *
 * Le boîtier est un bloc de bois plein : une planche épaisse ajustée au
 * circuit, un couvercle plein qui se pose dessus (évidé d'une ouverture large
 * au-dessus de chaque pièce — les broches et le geste traversent ce trou, le
 * bois cache tout le reste) et deux vis en diagonale qui le retiennent. Les
 * fils révélés se posent sur le bois, sous le couvercle (routés par
 * `wireplan.ts`), et se soulèvent avec lui.
 */

import type { ComponentKind } from './types';

export interface Plancher {
  /** centre XZ de la planche */
  cx: number;
  cz: number;
  /** demi-largeurs (la planche n'est jamais tournée : axes monde) */
  hx: number;
  hz: number;
}

/** Une pièce posée dans la scène (position + orientation de pose). */
export interface PlacedPart {
  kind: ComponentKind;
  x: number;
  z: number;
  /** orientation de pose, par pas de 90° autour de Y (0 = face au joueur) */
  rotDeg: number;
}

/**
 * Une ouverture du couvercle (dans le plan XZ). Un rectangle, potentiellement
 * adouci (r = rayon de coin jusqu'à min(hx,hz), ce qui fait un « stadium »
 * pour la lampe), ou un cercle. La géométrie du couvercle découpe ces formes.
 */
export type CoverHole =
  | { kind: 'rect'; cx: number; cz: number; hx: number; hz: number; r: number }
  | { kind: 'circle'; cx: number; cz: number; r: number };

/** Demi-emprise d'une pièce au sol (x = axe longitudinal, z = profondeur). */
function footprint(kind: ComponentKind): { x: number; z: number } {
  switch (kind) {
    case 'battery':
      return { x: 0.3, z: 0.09 };
    case 'lamp':
      return { x: 0.12, z: 0.12 };
    case 'switch':
      return { x: 0.22, z: 0.07 };
    default:
      return { x: 0.12, z: 0.12 };
  }
}

/** Une pièce est posée par pas de 90° :pair/impair échange ses axes. */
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

/** Marge de bois entre une ouverture et la rive la plus proche. */
const COVER_RIVE = 0.01;

/** Marge de bois autour des empreintes (les pièces ne collent pas au bord). */
const MARGIN = 0.12;
/** Taille « au repos » minimale : une planche vide ou minuscule reste présentable. */
const MIN_W = 1.0;
const MIN_H = 0.72;
const MIN_HX = MIN_W / 2;
const MIN_HZ = MIN_H / 2;

/**
 * La planche ajustée au circuit : plus petite boîte englobant toutes les
 * empreintes + marge **et toutes les ouvertures du couvercle** (un trou qui
 * mordrait sur la rive n'est pas un trou : c'est une encoche), bornée par une
 * taille au repos. Une planche vide est une planche au repos (centrée, taille
 * minimale).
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
    // Le bois doit aussi entourer chaque ouverture du couvercle.
    const h = coverHole(p);
    const hx = h.kind === 'rect' ? h.hx : h.r;
    const hz = h.kind === 'rect' ? h.hz : h.r;
    x0 = Math.min(x0, h.cx - hx - COVER_RIVE);
    x1 = Math.max(x1, h.cx + hx + COVER_RIVE);
    z0 = Math.min(z0, h.cz - hz - COVER_RIVE);
    z1 = Math.max(z1, h.cz + hz + COVER_RIVE);
  }
  // Un peu de marge tout autour pour que les pièces ne collent pas au bord.
  x0 -= MARGIN;
  x1 += MARGIN;
  z0 -= MARGIN;
  z1 += MARGIN;
  // Taille au repos minimale : une toute petite boîte reste présentable.
  const w = Math.max(MIN_W, x1 - x0);
  const h = Math.max(MIN_H, z1 - z0);
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  return { cx, cz, hx: w / 2, hz: h / 2 };
}

/**
 * L'ouverture qu'une pièce impose au **couvercle**. Règle physique mesurée
 * (sonde par maille sur les modèles réels, décembre 2026) : le couvercle
 * occupe la bande y ∈ [0,02 ; 0,088] et se lève à la verticale — son trou doit
 * laisser passer la plus large section de la pièce dans cette bande, jeu
 * compris. En coupe, cette bande contient :
 * - lampe (4 variantes identiques) : le socle porcelaine (r 0,10, y ≤ 0,05),
 *   le collier fileté (r 0,062) et les deux bornes (cylindres x ±0,14,
 *   y ≤ 0,081) — raquette 0,15 × 0,10 ; à 4 lampes espacés au minimum
 *   (pas 0,383), les raquettes ne se touchent pas ;
 * - pile Volta : le plateau de bois (0,33 × 0,11), les pots (r 0,062 à
 *   x ±0,20) et les cosses des bornes (jusqu'à x ±0,344, y ≥ 0,05) —
 *   0,36 × 0,115 ;
 * - interrupteur : pots céramique (0,23 × 0,08 de part et d'autre), planche
 *   et plaque d'acier (±0,22), poteaux de pivot (x ±0,25, y 0,07) —
 *   0,255 × 0,09. La lame relevée reste dans cette emprise (elle pivote au
 *   poteau, sa projection ne fuit pas vers l'est).
 * L'axe long suit la rotation de la pièce (les pièces ne tournent jamais à ce
 * jour, la règle reste pour l'avenir).
 */
export function coverHole(part: PlacedPart): CoverHole {
  const turned = isTurned(part.rotDeg);
  if (part.kind === 'lamp') {
    // Stadium : bouts ronds aux bornes, bois gardé entre les douilles voisines.
    const hx = turned ? 0.1 : 0.15;
    const hz = turned ? 0.15 : 0.1;
    return { kind: 'rect', cx: part.x, cz: part.z, hx, hz, r: 0.09 };
  }
  if (part.kind === 'battery') {
    const hx = turned ? 0.115 : 0.36;
    const hz = turned ? 0.36 : 0.115;
    return { kind: 'rect', cx: part.x, cz: part.z, hx, hz, r: 0.05 };
  }
  const hx = turned ? 0.09 : 0.255;
  const hz = turned ? 0.255 : 0.09;
  return { kind: 'rect', cx: part.x, cz: part.z, hx, hz, r: 0.045 };
}

/**
 * Vis de laiton du couvercle : deux coins en diagonale du plancher. L'inset
 * (0,09) garde la tête de vis sur le bois, à l'écart de toute ouverture : la
 * plus grande demi-emprise de trou (pile, 0,36) centrée laisse les coins vides.
 */
export function screwSpots(p: Plancher): Array<{ x: number; z: number }> {
  const inset = 0.09;
  return [
    { x: p.cx - p.hx + inset, z: p.cz - p.hz + inset },
    { x: p.cx + p.hx - inset, z: p.cz + p.hz - inset },
  ];
}

/**
 * Contour arrondi pour `THREE.Shape` (dans le plan XY du shape, à mapper en XZ).
 * Appelle beginPath/moveTo/lineTo/absarc/absarc… sur l'objet passé.
 */
export function roundedRectPath(
  shape: {
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    absarc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean): void;
  },
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  r: number,
): void {
  const rr = Math.max(0.0001, Math.min(r, Math.min(hx, hz)));
  const x0 = cx - hx;
  const x1 = cx + hx;
  const y0 = cz - hz;
  const y1 = cz + hz;
  shape.moveTo(x0 + rr, y0);
  shape.lineTo(x1 - rr, y0);
  shape.absarc(x1 - rr, y0 + rr, rr, -Math.PI / 2, 0, false);
  shape.lineTo(x1, y1 - rr);
  shape.absarc(x1 - rr, y1 - rr, rr, 0, Math.PI / 2, false);
  shape.lineTo(x0 + rr, y1);
  shape.absarc(x0 + rr, y1 - rr, rr, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, y0 + rr);
  shape.absarc(x0 + rr, y0 + rr, rr, Math.PI, Math.PI * 1.5, false);
}
