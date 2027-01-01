/**
 * Le tutoriel : une page par notion, chacune liée au niveau qui « pourvoit »
 * la notion (le terminer débloque la page de façon définitive ; tant que ce
 * niveau n'a jamais été achevé, sa page s'ouvre automatiquement à son début).
 *
 * Contenu purement statique : texte vulnarisé + figure didactique en SVG
 * inline + spec déclarative de la vue 3D (rendue par tutorial/view3d.ts,
 * jamais ici). La page 1 met en regard le picto « en vrai » et le schéma
 * normalisé CEI (c'est la notion de traduction entre les deux) ; les autres
 * pages ne montrent QUE le schéma CEI — le « en vrai », c'est la maquette 3D,
 * et un deuxième picto non normalisé prêterait à confusion.
 * Les traits héritent de la couleur du thème (currentColor) ; la classe
 * `danger` est repeinte en rouge par la feuille de style.
 */

export interface TutorialFigure {
  /** SVG autonome (viewBox 0 0 460 180), sans texte essentiel hors caption. */
  svg: string;
  caption: string;
}

/**
 * Vue 3D « en vrai » : description déclarative d'une mini-scène montrée par
 * le visualiseur du tutoriel (tutorial/view3d.ts), qui réutilise les modèles
 * exacts du jeu. Les modèles font ~0,3–0,7 unité : positionner les pièces à
 * cette échelle sur le socle.
 */
export interface Tutorial3DPart {
  kind: 'battery' | 'lamp' | 'switch';
  /** Position sur le socle (axe X vers la droite, Z vers la caméra). */
  x: number;
  z: number;
  /** Rotation d'assiette autour de Y, en radians (défaut : face caméra). */
  rotY?: number;
  /** Lampe : luminosité 0..1 (défaut 1). Les autres pièces l'ignorent. */
  lit?: number;
  /** Lampe : vissée au départ (défaut : true ; false = déjà dévissée). */
  screwed?: boolean;
  /** Interrupteur : fermé au départ (défaut : true). */
  closed?: boolean;
}

export interface Tutorial3DLink {
  /** [index de pièce, index de borne] — pile : 0 = « − », 1 = « + ». */
  a: [number, number];
  b: [number, number];
  /** Fil rouge sans récepteur : le fil du court-circuit. */
  danger?: boolean;
  /**
   * Couleur du câble imposée : index dans la palette de `view3d.ts`
   * (0 = rouge brique, 1 = bleu nuit, 2 = noir, 3 = brun). Absence = palette
   * qui tourne ; à fixer quand deux fils appartiennent à la même boucle et
   * doivent se reconnaître à la même teinte.
   */
  color?: number;
}

export interface Tutorial3DView {
  parts: Tutorial3DPart[];
  links: Tutorial3DLink[];
  /** Interrupteur (index de pièce) animé ouvert/fermé en boucle ; les lampes suivent. */
  toggle?: number;
  /**
   * Ampoules : cycle de démonstration — each bulb is unscrewed and then screwed back
   * in sequence (A raised, A lowered, B raised, B lowered…), in a loop; the other
   * bulbs obey the circuit (in series everything goes out, in parallel nothing stays lit).
   * A click on a bulb gives control back to the player.
   */
  screwCycle?: boolean;
  /** Court-circuit : les électrodes de la pile rougeoient (effet Joule). */
  heat?: boolean;
  /** Légende posée sous la vue. */
  caption: string;
}

/**
 * Autre forme du MÊME circuit : un couple (schéma CEI, maquette 3D) qui se
 * ressemble, présenté par le bouton « Autre représentation ». La bascule
 * emmène toujours les deux visuels ensemble — c'est précisément la leçon :
 * deux dessins différents, deux câblages différents, une seule réalité.
 */
export interface TutorialVariant {
  figure: TutorialFigure;
  view3d: Tutorial3DView;
}

export interface TutorialPage {
  /** Identifiant stable, persisté dans la progression (ne pas renommer). */
  id: string;
  /** Titre court affiché en pastille de navigation. */
  notion: string;
  /** Niveau qui, une fois réussi, débloque cette page. */
  levelId: string;
  paragraphs: string[];
  figure: TutorialFigure;
  /** Scène 3D « en vrai » de la notion (null = pas de vue 3D sur cette page). */
  view3d: Tutorial3DView;
  /** Seconde présentation (même circuit, autre forme) ; absence = pas de bascule. */
  alt?: TutorialVariant;
}

// --- briques de figure -------------------------------------------------------

const wire = (x1: number, y1: number, x2: number, y2: number): string =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="2"/>`;

const dot = (x: number, y: number): string =>
  `<circle cx="${x}" cy="${y}" r="2.6" fill="currentColor"/>`;

const label = (x: number, y: number, text: string): string =>
  `<text x="${x}" y="${y}" font-size="11" opacity="0.65" text-anchor="middle">${text}</text>`;

/** Pile « en vrai » sur un fil horizontal en y=55 : corps + cosse, bornes aux extrémités. */
const physBattery = (x: number): string =>
  `<rect x="${x}" y="42" width="56" height="26" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>` +
  `<rect x="${x + 56}" y="48" width="7" height="14" rx="2" fill="currentColor"/>` +
  `<text x="${x + 12}" y="60" font-size="14" font-weight="700">+</text>` +
  `<text x="${x + 44}" y="60" font-size="14" font-weight="700">−</text>`;

/**
 * Ampoule « en vrai » centrée sur le fil (cx, cy) : globe + point lumineux.
 * `lit` ajoute les trois rayons ; éteinte (court-circuit), on les retire.
 */
function lampPicto(cx: number, cy: number, lit = true): string {
  return (
    `<circle cx="${cx}" cy="${cy}" r="15" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<circle cx="${cx}" cy="${cy}" r="3.2" fill="currentColor"/>` +
    (lit
      ? `<g stroke="currentColor" stroke-width="1.6" stroke-linecap="round">` +
        `<line x1="${cx}" y1="${cy - 18}" x2="${cx}" y2="${cy - 23}"/>` +
        `<line x1="${cx - 12}" y1="${cy - 13}" x2="${cx - 16}" y2="${cy - 17}"/>` +
        `<line x1="${cx + 12}" y1="${cy - 13}" x2="${cx + 16}" y2="${cy - 17}"/>` +
        `</g>`
      : '')
  );
}

/** Lampe « en vrai » posée sur un fil horizontal en y=55. */
const physLamp = (cx: number, lit = true): string => lampPicto(cx, 55, lit);

/** Pile CEI : le fil s'arrête à x (grand plat, +), repart de x+9 (petit plat, −). */
const ceiBattery = (x: number): string =>
  `<line x1="${x}" y1="39" x2="${x}" y2="71" stroke="currentColor" stroke-width="2.4"/>` +
  `<line x1="${x + 9}" y1="46" x2="${x + 9}" y2="64" stroke="currentColor" stroke-width="6"/>` +
  `<text x="${x - 8}" y="35" font-size="16" font-weight="700">+</text>` +
  `<text x="${x + 12}" y="35" font-size="14" font-weight="700">−</text>`;

/** Pile CEI verticale : le fil descend de (x, yTop) au grand plat (+), et
 *  repart de yTop+9 (petit plat, −) vers le fil du bas. Bornes à droite. */
const ceiBatteryV = (x: number, yTop: number): string =>
  `<line x1="${x - 15}" y1="${yTop}" x2="${x + 15}" y2="${yTop}" stroke="currentColor" stroke-width="2.4"/>` +
  `<line x1="${x - 9}" y1="${yTop + 9}" x2="${x + 9}" y2="${yTop + 9}" stroke="currentColor" stroke-width="6"/>` +
  `<text x="${x + 20}" y="${yTop + 5}" font-size="16" font-weight="700">+</text>` +
  `<text x="${x + 20}" y="${yTop + 16}" font-size="14" font-weight="700">−</text>`;

/** Lampe CEI : cercle + croix, centrée sur le fil (cx, 55). */
const ceiLamp = (cx: number): string =>
  `<circle cx="${cx}" cy="55" r="13" fill="none" stroke="currentColor" stroke-width="2"/>` +
  `<line x1="${cx - 9}" y1="46" x2="${cx + 9}" y2="64" stroke="currentColor" stroke-width="1.6"/>` +
  `<line x1="${cx - 9}" y1="64" x2="${cx + 9}" y2="46" stroke="currentColor" stroke-width="1.6"/>`;

/** Interrupteur CEI ouvert entre (x,55) et (x+34,55) : deux bornes, lame levée. */
const ceiSwitchOpen = (x: number): string =>
  dot(x, 55) +
  dot(x + 34, 55) +
  `<line x1="${x}" y1="55" x2="${x + 30}" y2="40" stroke="currentColor" stroke-width="2"/>`;

/** Les deux moitiés d'un montage en boucle rectangulaire (fils de retour). */
const loopReturn = (left: number, right: number, top: number, bottom: number): string =>
  wire(right, top, right, bottom) +
  wire(right, bottom, left, bottom) +
  wire(left, bottom, left, top);

/** Emballe une scène en SVG autonome et l'associe à sa légende. */
const fig = (inner: string, caption: string): TutorialFigure => ({
  svg: `<svg viewBox="0 0 460 180" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${inner}</svg>`,
  caption,
});

/**
 * Figure « schéma CEI seul » (toutes les pages sauf la première, où le « en
 * vrai » est déjà fourni en volume par la maquette 3D). Les scènes ci-dessous
 * ayant été dessinées dans la moitié droite du grand viewBox (x de 236 à 460),
 * on la translate vers la gauche et on resserre la largeur : les symboles
 * occupent tout l'espace au lieu de traîner un grand vide.
 */
const figCEI = (inner: string, caption: string): TutorialFigure => ({
  svg: `<svg viewBox="0 0 232 180" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><g transform="translate(-236 0)">${inner}</g></svg>`,
  caption,
});

// --- pages -------------------------------------------------------------------

const FIG_CIRCUIT: TutorialFigure = fig(
  // en vrai : pile + ampoule sur le fil de gauche, boucle fermée
  physBattery(44) +
    physLamp(165) +
    wire(18, 55, 44, 55) +
    wire(106 + 1, 55, 150, 55) +
    wire(180, 55, 222, 55) +
    loopReturn(18, 222, 55, 145) +
    // schéma CEI
    ceiBattery(300) +
    ceiLamp(380) +
    wire(248, 55, 300, 55) +
    wire(309, 55, 367, 55) +
    wire(393, 55, 452, 55) +
    loopReturn(248, 452, 55, 145) +
    label(120, 172, 'en vrai') +
    label(350, 172, 'schéma normalisé (CEI)'),
  'Une pile et une lampe reliées par un fil, en boucle fermée : à gauche comme « en vrai », à droite en langage de schéma.',
);

const FIG_PILE: TutorialFigure = figCEI(
  // symbole CEI agrandi
  wire(260, 55, 330, 55) +
    wire(350, 55, 430, 55) +
    `<line x1="330" y1="25" x2="330" y2="85" stroke="currentColor" stroke-width="4"/>` +
    `<line x1="350" y1="38" x2="350" y2="72" stroke="currentColor" stroke-width="10"/>` +
    `<text x="318" y="18" font-size="20" font-weight="700">+</text><text x="356" y="18" font-size="16" font-weight="700">−</text>` +
    label(345, 104, 'symbole CEI de la pile'),
  'Le symbole de la pile : grand trait fin pour la borne « + », petit trait épais pour la borne « − ».',
);

const FIG_LAMPE: TutorialFigure = figCEI(
  // symbole CEI
  wire(268, 58, 324, 58) +
    wire(376, 58, 436, 58) +
    dot(268, 58) +
    dot(436, 58) +
    `<circle cx="350" cy="58" r="26" fill="none" stroke="currentColor" stroke-width="2.4"/>` +
    `<line x1="332" y1="40" x2="368" y2="76" stroke="currentColor" stroke-width="2.2"/>` +
    `<line x1="332" y1="76" x2="368" y2="40" stroke="currentColor" stroke-width="2.2"/>` +
    label(352, 132, 'symbole CEI de la lampe'),
  'Le courant chauffe le filament jusqu’à l’incandescence : plus il est fort, plus la lampe brille.',
);

const FIG_SERIE: TutorialFigure = figCEI(
  ceiBattery(285) +
    ceiLamp(345) +
    ceiLamp(400) +
    wire(248, 55, 285, 55) +
    wire(294, 55, 332, 55) +
    wire(358, 55, 387, 55) +
    wire(413, 55, 452, 55) +
    loopReturn(248, 452, 55, 145),
  'Deux lampes en série : un seul chemin, le même courant les traverse l’une après l’autre.',
);

const FIG_DERIVATION: TutorialFigure = figCEI(
  // schéma CEI « en échelle » : pile sur le rail du haut, deux lampes en travers entre les rails
  ceiBattery(288) +
    wire(250, 55, 288, 55) +
    wire(297, 55, 430, 55) +
    wire(250, 55, 250, 132) +
    wire(250, 132, 430, 132) +
    ceiLamp2(352, 95) +
    wire(352, 55, 352, 82) +
    wire(352, 108, 352, 132) +
    ceiLamp2(430, 95) +
    wire(430, 55, 430, 82) +
    wire(430, 108, 430, 132) +
    dot(352, 55) +
    dot(430, 55) +
    dot(352, 132) +
    dot(430, 132),
  'Deux lampes posées en travers des deux rails qui partent de la pile : la forme classique de la dérivation.',
);

/** Lampe CEI centrée sur un fil vertical en (cx), entre (cy−13) et (cy+13). */
function ceiLamp2(cx: number, cy: number): string {
  return (
    `<circle cx="${cx}" cy="${cy}" r="13" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<line x1="${cx - 9}" y1="${cy - 9}" x2="${cx + 9}" y2="${cy + 9}" stroke="currentColor" stroke-width="1.6"/>` +
    `<line x1="${cx - 9}" y1="${cy + 9}" x2="${cx + 9}" y2="${cy - 9}" stroke="currentColor" stroke-width="1.6"/>`
  );
}

const FIG_DERIVATION_BOUCLES: TutorialFigure = figCEI(
  // même circuit, vu en deux boucles : pile verticale à gauche, raccordée
  // entre les deux fils horizontaux (le « montant » de la maquette 3D), et
  // deux lampes en travers, une par fenêtre. Chaque fenêtre — pile + lampe —
  // est une boucle indépendante sur la pile : lecture immédiate de la
  // dérivation, impossible à confondre avec une série.
  ceiBatteryV(254, 84) +
    wire(254, 55, 254, 84) +
    wire(254, 93, 254, 132) +
    wire(254, 55, 424, 55) +
    wire(254, 132, 424, 132) +
    ceiLamp2(337, 95) +
    wire(337, 55, 337, 82) +
    wire(337, 108, 337, 132) +
    ceiLamp2(424, 95) +
    wire(424, 55, 424, 82) +
    wire(424, 108, 424, 132) +
    dot(337, 55) +
    dot(424, 55) +
    dot(337, 132) +
    dot(424, 132),
  'La même dérivation, en deux boucles : la pile verticale à gauche, une lampe par fenêtre — chaque fenêtre est une boucle branchée sur la pile.',
);

const FIG_INTERRUPTEUR: TutorialFigure = figCEI(
  // schéma CEI : interrupteur ouvert, lampe éteinte
  ceiBattery(290) +
    ceiSwitchOpen(360) +
    ceiLamp(430) +
    wire(248, 55, 290, 55) +
    wire(299, 55, 360, 55) +
    wire(394, 55, 417, 55) +
    wire(443, 55, 452, 55) +
    loopReturn(248, 452, 55, 145) +
    label(350, 172, 'ouvert : rien ne passe'),
  'Fermé, l’interrupteur fait pont : le courant passe. Ouvert, la lame est levée : la boucle est coupée.',
);

const FIG_COURT_CIRCUIT: TutorialFigure = figCEI(
  // boucle rectangulaire, pile à gauche, lampe à droite, pont rouge médian
  //   pile verticale (grand plat + en haut, petit plat − en bas)
  wire(268, 55, 268, 92) +
    `<line x1="256" y1="92" x2="280" y2="92" stroke="currentColor" stroke-width="2.4"/>` +
    `<line x1="261" y1="102" x2="275" y2="102" stroke="currentColor" stroke-width="6"/>` +
    `<text x="286" y="90" font-size="12">+</text><text x="282" y="106" font-size="12">−</text>` +
    wire(268, 102, 268, 145) +
    //   top / bottom rails
    wire(268, 55, 438, 55) +
    wire(268, 145, 438, 145) +
    //   lampe verticale à droite (éteinte)
    wire(438, 55, 438, 87) +
    wire(438, 113, 438, 145) +
    `<circle cx="438" cy="100" r="13" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<line x1="429" y1="91" x2="447" y2="109" stroke="currentColor" stroke-width="1.6"/>` +
    `<line x1="429" y1="109" x2="447" y2="91" stroke="currentColor" stroke-width="1.6"/>` +
    //   pont rouge médian : un interrupteur fermé raccorde les deux rails →
    //   court-circuit de la pile (lame posée = pont, cf. page « interrupteur »)
    `<line class="danger" x1="356" y1="55" x2="356" y2="97" stroke-width="2.6"/>` +
    `<line class="danger" x1="356" y1="113" x2="356" y2="145" stroke-width="2.6"/>` +
    `<line class="danger" x1="356" y1="97" x2="356" y2="113" stroke-width="3.4"/>` +
    `<circle class="danger-txt" cx="356" cy="97" r="2.6"/>` +
    `<circle class="danger-txt" cx="356" cy="113" r="2.6"/>` +
    dot(356, 55) +
    dot(356, 145) +
    `<text class="danger-txt" x="339" y="90" font-size="15" text-anchor="middle">⚡</text>` +
    label(350, 172, 'interrupteur fermé : le pont court-circuite la pile'),
  'Un pont sans récepteur entre les deux bornes de la pile : tout le courant y passe, ça chauffe et les lampes s’éteignent.',
);

const FIG_LAMPE_CC: TutorialFigure = figCEI(
  // même cadre que la page « court-circuit » (pile verticale à gauche, rails
  // horizontaux), mais le pont rouge ne relie plus les deux rails : fermé en
  // travers d'UNE seule lampe, il la court-circuite elle — pas la pile, que
  // la lampe du haut protège en restant sur le chemin.
  wire(268, 55, 268, 92) +
    `<line x1="256" y1="92" x2="280" y2="92" stroke="currentColor" stroke-width="2.4"/>` +
    `<line x1="261" y1="102" x2="275" y2="102" stroke="currentColor" stroke-width="6"/>` +
    `<text x="286" y="90" font-size="12">+</text><text x="282" y="106" font-size="12">−</text>` +
    wire(268, 102, 268, 145) +
    //   rails du haut et du bas
    wire(268, 55, 327, 55) +
    wire(353, 55, 452, 55) +
    wire(268, 145, 452, 145) +
    //   lampe du haut, sur le chemin unique : elle brille (le courant y passe)
    ceiLamp(340) +
    //   lampe de droite, en travers des rails : le pont l'a abandonnée au raccourci
    wire(430, 55, 430, 87) +
    wire(430, 113, 430, 145) +
    `<circle cx="430" cy="100" r="13" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<line x1="421" y1="91" x2="439" y2="109" stroke="currentColor" stroke-width="1.6"/>` +
    `<line x1="421" y1="109" x2="439" y2="91" stroke="currentColor" stroke-width="1.6"/>` +
    dot(430, 55) +
    dot(430, 145) +
    //   pont rouge à droite : interrupteur fermé en travers de la lampe de droite
    `<line class="danger" x1="452" y1="55" x2="452" y2="87" stroke-width="2.6"/>` +
    `<line class="danger" x1="452" y1="113" x2="452" y2="145" stroke-width="2.6"/>` +
    `<circle class="danger-txt" cx="452" cy="87" r="2.6"/>` +
    `<circle class="danger-txt" cx="452" cy="113" r="2.6"/>` +
    `<line class="danger" x1="452" y1="87" x2="452" y2="113" stroke-width="2.2"/>` +
    label(356, 172, 'le pont rouge ferme en travers de la lampe de droite'),
  'Un fil refermé en travers d’une seule lampe : le courant l’abandonne, elle s’éteint — mais la boucle reste saine, l’autre lampe brille et la pile ne chauffe pas.',
);

// --- contenu -----------------------------------------------------------------

const FIG_INTERFACE: TutorialFigure = fig(
  // À gauche, la boîte 3D : un boîtier, un circuit dedans, et par-dessus
  // l'arc de rotation de la caméra (le geste « glisser »).
  `<rect x="14" y="36" width="176" height="108" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>` +
    wire(26, 55, 44, 55) +
    physBattery(44) +
    wire(107, 55, 135, 55) +
    lampPicto(150, 55) +
    wire(165, 55, 178, 55) +
    `<path d="M48 30 Q102 8 156 30" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<path d="M156 30 l-9 -5 M156 30 l-2 9" fill="none" stroke="currentColor" stroke-width="2"/>` +
    label(102, 160, 'glisser autour : la caméra tourne') +
    // Au centre, la flèche : on traduit ce qu'on a observé en schéma.
    wire(200, 90, 228, 90) +
    `<path d="M228 84 l8 6 l-8 6" fill="none" stroke="currentColor" stroke-width="2"/>` +
    // À droite, le plan quadrillé avec une lampe CEI posée dessus.
    `<rect x="246" y="24" width="132" height="98" rx="8" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<g stroke="currentColor" stroke-width="1" opacity="0.25">` +
    `<line x1="279" y1="24" x2="279" y2="122"/><line x1="312" y1="24" x2="312" y2="122"/><line x1="345" y1="24" x2="345" y2="122"/>` +
    `<line x1="246" y1="48" x2="378" y2="48"/><line x1="246" y1="73" x2="378" y2="73"/><line x1="246" y1="98" x2="378" y2="98"/>` +
    `</g>` +
    wire(246, 73, 300, 73) +
    wire(324, 73, 378, 73) +
    `<circle cx="312" cy="73" r="12" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<line x1="303" y1="64" x2="321" y2="82" stroke="currentColor" stroke-width="1.6"/>` +
    `<line x1="303" y1="82" x2="321" y2="64" stroke="currentColor" stroke-width="1.6"/>` +
    label(312, 18, 'plan de schéma') +
    // En bas, la réserve : pile, lampe, interrupteur, gomme ; une flèche
    // montre qu'on « monte » la pièce choisie sur le plan.
    `<g fill="none" stroke="currentColor" stroke-width="2">` +
    `<rect x="246" y="134" width="30" height="24" rx="6"/><rect x="282" y="134" width="30" height="24" rx="6"/>` +
    `<rect x="318" y="134" width="30" height="24" rx="6"/><rect x="354" y="134" width="30" height="24" rx="6"/>` +
    `</g>` +
    `<line x1="257" y1="140" x2="257" y2="152" stroke="currentColor" stroke-width="2"/><line x1="263" y1="143" x2="263" y2="149" stroke="currentColor" stroke-width="5"/>` +
    `<circle cx="297" cy="146" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><line x1="293" y1="142" x2="301" y2="150" stroke="currentColor" stroke-width="1.2"/><line x1="293" y1="150" x2="301" y2="142" stroke="currentColor" stroke-width="1.2"/>` +
    `<circle cx="325" cy="148" r="2" fill="currentColor"/><line x1="325" y1="148" x2="333" y2="140" stroke="currentColor" stroke-width="2"/><circle cx="337" cy="148" r="2" fill="currentColor"/>` +
    `<rect x="361" y="141" width="16" height="10" rx="2" fill="currentColor" opacity="0.8"/>` +
    `<path d="M261 130 v-6 m-4 4 l4 -4 l4 4" fill="none" stroke="currentColor" stroke-width="1.6"/>` +
    label(312, 174, 'réserve : pile, lampe, interrupteur, gomme'),
  'Deux temps : à gauche on observe la boîte — on la fait tourner, on manœuvre interrupteurs et ampoules ; à droite on reproduit le circuit sur la grille, en prenant dans la réserve les symboles à poser, et la gomme efface les erreurs.',
);

// Demi-figure « scène 3D » (scission de FIG_INTERFACE, script d'ouverture
// #09) : le boîtier avec son arc de rotation de caméra.
const FIG_SCENE3D: TutorialFigure = fig(
  `<rect x="14" y="36" width="176" height="108" rx="10" fill="none" stroke="currentColor" stroke-width="2"/>` +
    wire(26, 55, 44, 55) +
    physBattery(44) +
    wire(107, 55, 135, 55) +
    lampPicto(150, 55) +
    wire(165, 55, 178, 55) +
    `<path d="M48 30 Q102 8 156 30" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<path d="M156 30 l-9 -5 M156 30 l-2 9" fill="none" stroke="currentColor" stroke-width="2"/>` +
    label(102, 160, 'glisser autour : la caméra tourne'),
  'Le boîtier se regarde sous tous les angles : glisse pour tourner la caméra, pince ou molette pour zoomer, « Recentrer » redresse la vue, et le sélecteur change l’ambiance de l’atelier.',
);

// Demi-figure « schéma » (même scission, script d'ouverture #11) : le plan
// quadrillé et la réserve, décalés au centre pour tenir seuls dans la page.
const FIG_SCHEMA: TutorialFigure = fig(
  `<rect x="206" y="24" width="132" height="98" rx="8" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<g stroke="currentColor" stroke-width="1" opacity="0.25">` +
    `<line x1="239" y1="24" x2="239" y2="122"/><line x1="272" y1="24" x2="272" y2="122"/><line x1="305" y1="24" x2="305" y2="122"/>` +
    `<line x1="206" y1="48" x2="338" y2="48"/><line x1="206" y1="73" x2="338" y2="73"/><line x1="206" y1="98" x2="338" y2="98"/>` +
    `</g>` +
    wire(206, 73, 260, 73) +
    wire(284, 73, 338, 73) +
    `<circle cx="272" cy="73" r="12" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<line x1="263" y1="64" x2="281" y2="82" stroke="currentColor" stroke-width="1.6"/>` +
    `<line x1="263" y1="82" x2="281" y2="64" stroke="currentColor" stroke-width="1.6"/>` +
    label(272, 18, 'plan de schéma') +
    `<g fill="none" stroke="currentColor" stroke-width="2">` +
    `<rect x="206" y="134" width="30" height="24" rx="6"/><rect x="242" y="134" width="30" height="24" rx="6"/>` +
    `<rect x="278" y="134" width="30" height="24" rx="6"/><rect x="314" y="134" width="30" height="24" rx="6"/>` +
    `</g>` +
    `<line x1="217" y1="140" x2="217" y2="152" stroke="currentColor" stroke-width="2"/><line x1="223" y1="143" x2="223" y2="149" stroke="currentColor" stroke-width="5"/>` +
    `<circle cx="257" cy="146" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><line x1="253" y1="142" x2="261" y2="150" stroke="currentColor" stroke-width="1.2"/><line x1="253" y1="150" x2="261" y2="142" stroke="currentColor" stroke-width="1.2"/>` +
    `<circle cx="285" cy="148" r="2" fill="currentColor"/><line x1="285" y1="148" x2="293" y2="140" stroke="currentColor" stroke-width="2"/><circle cx="297" cy="148" r="2" fill="currentColor"/>` +
    `<rect x="321" y="141" width="16" height="10" rx="2" fill="currentColor" opacity="0.8"/>` +
    `<path d="M221 130 v-6 m-4 4 l4 -4 l4 4" fill="none" stroke="currentColor" stroke-width="1.6"/>` +
    label(272, 174, 'réserve : pile, lampe, interrupteur, gomme'),
  'Le schéma se trace sur la grille : on prend un symbole dans la réserve, on le pose d’un clic, on corrige avec la gomme — deux cases qui se touchent, deux fils qui se touchent : c’est connecté.',
);

export const TUTORIAL_PAGES: readonly TutorialPage[] = [
  {
    id: 'objectif',
    notion: 'Le but du jeu',
    levelId: 'l1',
    paragraphs: [
      'Derrière toi se cache une boîte électrique : son câblage intérieur reste secret. Pour le découvrir, tu as le droit de tout manipuler — cliquer une ampoule pour la dévisser, un interrupteur pour le basculer — et observer ce qui s’allume ou s’éteint.',
      'Ton travail : traduire ce que tu observes en schéma normalisé, le langage des électriciens (norme CEI). Prends les symboles dans la réserve et relie-les par des traits droits sur la grille.',
      'Quand ton schéma est juste, la boîte s’ouvre et le vrai câblage se révèle : tu peux comparer. Les niveaux montent peu à peu en difficulté — chaque découverte t’en prépare une autre.',
    ],
    figure: FIG_INTERFACE,
    view3d: {
      parts: [
        { kind: 'battery', x: -0.34, z: 0, rotY: -0.35 },
        { kind: 'lamp', x: 0.34, z: 0, lit: 1 },
      ],
      links: [],
      caption:
        'Dans la boîte se cache un circuit : des piles, des ampoules, des fils que tu ne vois pas. Observe, manipule, puis traduis le tout en schéma.',
    },
  },
  {
    id: 'pile',
    notion: 'La pile',
    levelId: 'l1',
    paragraphs: [
      'La pile stocke de l’énergie. À l’intérieur, elle sépare des charges électriques : chacune de ses bornes, « + » ou « − », en rassemble une sorte. Tant que rien ne relie les bornes, les charges attendent.',
      'Relie les deux bornes par un chemin conducteur et les charges se rejoignent enfin : c’est le courant. La pile se vide doucement en le distribuant.',
    ],
    figure: FIG_PILE,
    view3d: {
      // rotY 0 : la pile est montrée **telle qu'elle se dresse dans la boîte**
      // (le monde pose les piles face caméra, sans orientation).
      parts: [{ kind: 'battery', x: 0, z: 0, rotY: 0 }],
      links: [],
      caption:
        'Une vraie pile de Volta : trois bacques de verre reliées en série ; borne « + » cerclée de rouge, borne « − » cerclée de noir.',
    },
  },
  {
    id: 'lampe',
    notion: 'L’ampoule',
    levelId: 'l1',
    paragraphs: [
      'Dans une ampoule à incandescence, un fin filament métallique laisse passer le courant. Il chauffe tellement qu’il devient rouge, puis blanc : c’est l’incandescence. Plus le courant est fort, plus le filament brille — c’est comme ça que tu devineras, à l’œil, si une lampe reçoit beaucoup ou peu de courant.',
      'Son symbole est un cercle marqué d’une croix, avec deux bornes où viennent se raccorder les fils.',
    ],
    figure: FIG_LAMPE,
    view3d: {
      parts: [{ kind: 'lamp', x: 0, z: 0, lit: 1 }],
      links: [],
      caption:
        'L’ampoule à vis et sa douille : dans le globe de verre, le filament porte jusqu’à l’incandescence.',
    },
  },
  {
    id: 'circuit',
    notion: 'Le circuit électrique',
    levelId: 'l1',
    paragraphs: [
      'Pour que le courant circule, il faut une boucle fermée : il quitte une borne de la pile, traverse la lampe (qui s’allume en chemin) et revient à l’autre borne de la pile. Dès que la boucle est coupée — un fil débranché, une ampoule dévissée — plus rien ne circule nulle part.',
      'Pour noter un circuit sans le dessiner « en photo », les électriciens utilisent un langage commun : le schéma normalisé. Chaque objet devient un symbole (norme CEI) et les fils deviennent des traits droits. C’est exactement ce que tu traces dans le panneau « Mon schéma ».',
    ],
    figure: FIG_CIRCUIT,
    view3d: {
      parts: [
        { kind: 'battery', x: -0.56, z: 0.16, rotY: 0.35 },
        { kind: 'lamp', x: 0.54, z: -0.14, rotY: -0.5, lit: 1 },
      ],
      links: [
        // La boucle s'ourle toute seule : le routeur planaire envoie chaque
        // fil contourner les pièces, les deux brins ne se croisent jamais.
        { a: [0, 1], b: [1, 0] },
        { a: [1, 1], b: [0, 0] },
      ],
      caption:
        'La boucle du circuit en volume : pile, lampe et fils. Fais tourner la scène avec le doigt ou la souris.',
    },
  },
  {
    id: 'scene3d',
    notion: 'La scène 3D',
    levelId: 'l1',
    paragraphs: [
      'Fais glisser le doigt ou la souris autour de la boîte pour la regarder sous tous les angles ; la molette ou un pincement de doigts zooment. Le bouton « Recentrer » redresse la vue, le sélecteur change l’ambiance de l’atelier — aucun de ces réglages ne change le courant.',
      'Clique une ampoule pour la dévisser, puis la revisser ; clique un interrupteur pour le basculer. Ces gestes sont ta seule prise sur le câblage caché : c’est en manipulant la boîte que tu découvriras comment elle est montée.',
    ],
    figure: FIG_SCENE3D,
    view3d: {
      parts: [
        // Triangle du niveau 1 : pile, interrupteur, lampe, câblés le long
        // des arêtes — les trois pièces cliquables illustrées d’un coup.
        { kind: 'battery', x: -0.5, z: 0, rotY: Math.PI / 2 },
        { kind: 'switch', x: 0.25, z: -0.433, rotY: -Math.PI / 6, closed: true },
        { kind: 'lamp', x: 0.25, z: 0.433, rotY: (-5 * Math.PI) / 6, lit: 1 },
      ],
      links: [
        { a: [0, 1], b: [1, 0] },
        { a: [1, 1], b: [2, 0] },
        { a: [2, 1], b: [0, 0] },
      ],
      screwCycle: true,
      toggle: 1,
      caption:
        'Entraîne-toi ici : glisse pour faire tourner la boîte, molette ou pincement pour zoomer, clique l’ampoule pour la dévisser et l’interrupteur pour le basculer. Tu as le droit de tout toucher, c’est fait pour ça.',
    },
  },
  {
    id: 'schema',
    notion: 'Tracer le schéma',
    levelId: 'l1',
    paragraphs: [
      'Le schéma se trace dans le panneau « Mon schéma » : la réserve contient les composants présents dans la boîte — et l’outil Fil, lui, en quantité infinie. Prends un outil puis clique une case pour poser son symbole ou relier deux bornes ; « Tourner » (touche r) oriente le symbole avant de le poser.',
      'Le panneau s’adapte à toi : attrape son bord à la poignée pour lui donner ta taille (double-clic pour la remise par défaut), ou replie-le pour regarder la boîte. La rangée du haut sert à corriger : « Gomme » efface un symbole ou un fil, « Tout effacer » vide le plan. Avec « Sélection », fais glisser un élément pour le déplacer, et « Tourner » le fait pivoter sur place.',
      'Deux repères pour ne pas te perdre : sur la grille, deux fils qui partagent un point sont connectés ; et le message au-dessus du plan te dit où tu en es — compte des composants, connexions à vérifier, ou schéma juste.',
    ],
    figure: FIG_SCHEMA,
    view3d: {
      parts: [
        { kind: 'battery', x: -0.34, z: 0, rotY: 0.35 },
        { kind: 'lamp', x: 0.34, z: 0, lit: 1 },
      ],
      links: [
        { a: [0, 1], b: [1, 0] },
        { a: [1, 1], b: [0, 0] },
      ],
      caption:
        'Ces pièces, posées sur le plateau, deviennent deux symboles et deux traits droits sur la grille : le schéma est la traduction du circuit.',
    },
  },
  {
    id: 'serie',
    notion: 'Le montage en série',
    levelId: 'l2',
    paragraphs: [
      'En série, les lampes sont sur le même chemin, l’une après l’autre. Le courant n’a qu’une seule route : il traverse toutes les lampes, et il est partout le même dans la boucle.',
      'Comme chaque lampe récupère une partie de l’énergie de la pile, deux lampes en série brillent moins fort qu’une seule. Et si le chemin est coupé quelque part — une lampe dévissée — tout le circuit s’éteint.',
    ],
    figure: FIG_SERIE,
    view3d: {
      parts: [
        // Triangle équilatéral (rayon 0,5) : chaque pièce regarde la suivante
        // selon la tangente, les trois maillons sont des segments droits le
        // long des arêtes et le montage reste compact — la caméra dézoome
        // beaucoup moins qu'avec la rangée étirée.
        { kind: 'battery', x: -0.5, z: 0, rotY: Math.PI / 2 },
        { kind: 'lamp', x: 0.25, z: -0.433, rotY: -Math.PI / 6, lit: 0.4 },
        { kind: 'lamp', x: 0.25, z: 0.433, rotY: (-5 * Math.PI) / 6, lit: 0.4 },
      ],
      links: [
        { a: [0, 1], b: [1, 0] },
        { a: [1, 1], b: [2, 0] },
        { a: [2, 1], b: [0, 0] },
      ],
      screwCycle: true,
      caption:
        'En série : un seul chemin — le même courant traverse les deux lampes l’une après l’autre, et elles brillent plus faiblement. Regarde : une ampoule dévissée, tout le circuit s’éteint.',
    },
  },
  {
    id: 'derivation',
    notion: 'La dérivation',
    levelId: 'l3',
    paragraphs: [
      'En dérivation, le courant se sépare en plusieurs branches et chaque branche relie directement les deux bornes de la pile. Chaque lampe reçoit donc l’énergie de la pile comme si elle était seule : elles brillent toutes normalement.',
      'Les branches sont indépendantes : une lampe dévissée dans une branche laisse les autres allumées. En contrepartie, la pile doit débiter le courant de toutes les branches additionné — elle se vide plus vite.',
      'La dérivation peut prendre plusieurs formes. Ici, deux boucles séparées : chaque lampe revient à la pile par son propre chemin. Avec le bouton « Autre représentation », tout se range en échelle : deux fils sortent de la pile et les lampes s’accrochent en travers dessus, comme les marches d’une échelle.',
      'Bascule entre les deux : la scène 3D et le schéma changent ensemble pour se ressembler. Ce sont les mêmes pièces reliées entre les mêmes bornes — les deux versions décrivent la même réalité ! Les deux schémas sont donc valables pour les deux présentations : seule la forme change, le circuit ne change pas.',
    ],
    figure: FIG_DERIVATION_BOUCLES,
    view3d: {
      parts: [
        // La pile est au centre, sa face « broches » regardant nord et sud
        // (rotY −π/2 : borne « + » au nord, « − » au sud) — le miroir de la
        // pile verticale du schéma, posée entre les deux fils horizontaux.
        // Une lampe de chaque côté (est et ouest), broches également
        // nord/sud : les quatre fils s'ourlent en deux couloirs parallèles,
        // rien ne contourne rien, l'empreinte reste petite et la caméra
        // dézoome peu.
        { kind: 'battery', x: 0, z: 0, rotY: -Math.PI / 2 },
        { kind: 'lamp', x: 0.95, z: 0, rotY: Math.PI / 2, lit: 1 },
        { kind: 'lamp', x: -0.95, z: 0, rotY: Math.PI / 2, lit: 1 },
      ],
      // Dérivation en boucles (comme le câblage révélé du niveau 3) : la
      // borne « + » de la pile reçoit la face nord des deux lampes (couloir
      // du haut), la borne « − » leur face sud (couloir du bas). Les deux
      // fils d'une même boucle portent la même couleur (rouge pour la lampe
      // de l'ouest, bleu pour celle de l'est) : les deux boucles se démêlent
      // d'un coup d'œil. L'ordre compte ( chaque fil posé devient obstacle )
      // : le brin court d'une borne se pose avant son brin long.
      links: [
        { a: [0, 1], b: [1, 0], color: 1 },
        { a: [0, 1], b: [2, 0], color: 0 },
        { a: [0, 0], b: [2, 1], color: 0 },
        { a: [0, 0], b: [1, 1], color: 1 },
      ],
      screwCycle: true,
      caption:
        'En dérivation, forme « boucles » : chaque lampe possède sa propre paire de fils, branchée directement sur les bornes de la pile — exactement le câblage révélé du niveau 3. Regarde : une ampoule dévissée, l’autre branche reste allumée.',
    },
    alt: {
      // Autre forme du MÊME circuit (schéma « en échelle ») : la pile dresse
      // un montant à l'ouest (rotY π/2 : borne « −» au nord, « + » au sud),
      // et deux rails courent vers l'est le long desquels les lampes posent
      // leurs douilles comme des marches. Le fil de chaque borne pique d'abord
      // sur la lampe proche puis repart vers la lointaine : les deux lampes
      // se retrouvent raccordées aux mêmes bornes que dans la forme
      // « boucles » — topologiquement identique.
      figure: FIG_DERIVATION,
      view3d: {
        parts: [
          { kind: 'battery', x: -0.8, z: 0, rotY: Math.PI / 2 },
          { kind: 'lamp', x: 0, z: 0, rotY: Math.PI / 2, lit: 1 },
          { kind: 'lamp', x: 0.8, z: 0, rotY: Math.PI / 2, lit: 1 },
        ],
        links: [
          // Rail du nord : la borne « −» traverse la douille de la lampe
          // proche puis court jusqu'à la lointaine ; le fil qui repart vers
          // la seconde lampe se pose après le premier arrivé sur la borne.
          // Couleurs par boucle : pile → lampe A → pile en bleu, lampe A →
          // lampe B → lampe A en rouge — chaque boucle se suit du regard.
          { a: [0, 0], b: [1, 0], color: 1 },
          { a: [1, 0], b: [2, 0], color: 0 },
          // Rail du sud, pareil depuis la borne « + ».
          { a: [0, 1], b: [1, 1], color: 1 },
          { a: [1, 1], b: [2, 1], color: 0 },
        ],
        screwCycle: true,
        caption:
          'La même boîte rangée en échelle : les deux fils qui sortent de la pile longent les lampes et piquent sur leurs douilles, comme les rails du schéma. Dévisse une ampoule : l’autre marche reste allumée.',
      },
    },
  },
  {
    id: 'interrupteur',
    notion: 'L’interrupteur',
    levelId: 'l4',
    paragraphs: [
      'Un interrupteur ferme ou ouvre la boucle électrique. Fermé, il fait pont et le courant passe ; ouvert, la lame est levée, le chemin est coupé et tout s’arrête. Il ne fabrique rien du tout : il laisse passer ou non.',
      'Sur le schéma, c’est un trait coupé avec une lame. Placé sur le chemin unique juste après la pile, il commande tout le circuit depuis cet emplacement : on l’appelle un interrupteur général.',
    ],
    figure: FIG_INTERRUPTEUR,
    view3d: {
      parts: [
        // Même triangle équilatéral qu'en série : pile → interrupteur → lampe
        // le long des arêtes, câble au ras du plateau ; le retour de la lampe
        // rejoint « − » par l'arête de gauche, sous la garde de la lame.
        { kind: 'battery', x: -0.5, z: 0, rotY: Math.PI / 2 },
        { kind: 'switch', x: 0.25, z: -0.433, rotY: -Math.PI / 6, closed: true },
        { kind: 'lamp', x: 0.25, z: 0.433, rotY: (-5 * Math.PI) / 6, lit: 1 },
      ],
      links: [
        // Chaîne pile → interrupteur → lampe câblée au ras du plateau : le
        // retour contourne la rangée par l'arrière, sous la garde de la lame.
        { a: [0, 1], b: [1, 0] },
        { a: [1, 1], b: [2, 0] },
        { a: [2, 1], b: [0, 0] },
      ],
      toggle: 1,
      caption:
        'Le levier s’ouvre et se ferme tout seul : fermé, la lampe brille ; ouvert, la boucle est coupée, tout s’éteint. Clique dessus pour le manœuvrer toi-même.',
    },
  },
  {
    id: 'court-circuit',
    notion: 'Le court-circuit',
    levelId: 'l37',
    paragraphs: [
      'Attention : si un simple fil — ou un interrupteur fermé — relie directement les deux bornes de la pile sans traverser de récepteur, tout le courant passe par ce chemin très facile. C’est un court-circuit de pile.',
      'Le courant y devient énorme, bien plus que la normale : le fil chauffe, la pile s’abîme, et les lampes court-circuitées s’éteignent faute de tension. Dans le jeu, un avertissement rouge t’alerte quand la pile débite trop : repère où part le courant de travers et corrige ton schéma !',
    ],
    figure: FIG_COURT_CIRCUIT,
    view3d: {
      parts: [
        // Comme en dérivation : pile au centre, une branche de chaque côté —
        // la lampe à l'est, l'interrupteur du pont rouge à l'ouest, broches
        // perpendiculaires à l'axe. Les quatre fils s'ourlent en deux
        // couloirs parallèles au nord et au sud de la pile, un noir et un
        // rouge par couloir : rien ne se croise, rien ne contourne rien.
        { kind: 'battery', x: 0, z: 0, rotY: 0 },
        { kind: 'lamp', x: 0.95, z: 0, rotY: Math.PI / 2, lit: 1 },
        { kind: 'switch', x: -0.95, z: 0, rotY: Math.PI / 2, closed: true },
      ],
      links: [
        // Même appariement que la dérivation : la borne « + » reçoit la face
        // nord des deux branches (couloir du haut), la borne « − » leur face
        // sud (couloir du bas) ; le brin court d'une borne se pose avant son
        // brin long. Les deux brins de l'interrupteur sont « danger » : avec
        // la lame posée, ils forment le pont qui court-circuite la pile.
        { a: [0, 1], b: [1, 0] },
        { a: [0, 1], b: [2, 0], danger: true },
        { a: [0, 0], b: [2, 1], danger: true },
        { a: [0, 0], b: [1, 1] },
      ],
      toggle: 2,
      heat: true,
      caption:
        'Le pont rouge est commandé par un interrupteur : fermé, tout le courant s’y précipite, les fils du pont et les électrodes de la pile rougissent de chaleur et la lampe s’éteint ; ouvert, le pont est coupé, les fils refroidissent et la lampe rallume. Clique l’interrupteur pour le manœuvrer toi-même.',
    },
  },
  {
    id: 'lampe-court-circuitee',
    notion: 'La lampe court-circuitée',
    levelId: 'l38',
    paragraphs: [
      'Il arrive qu’une lampe s’éteigne alors que le courant circule encore : un fil lui passe en travers, relié à ses deux bornes, et le courant, toujours pressé, prend ce raccourci sans traverser son filament. On dit que la lampe est court-circuitée — faute de tension à ses bornes, elle ne brille pas, alors qu’elle n’est pas cassée.',
      'C’est un court-circuit partiel, et non un court-circuit de pile : le fil de détournement ne relie pas les deux bornes de la pile directement, une autre lampe reste debout sur le chemin. Le courant reste normal — rien ne chauffe, la pile va bien, et l’autre lampe continue de briller, souvent même plus fort puisqu’elle récupère toute la tension.',
      'Repère ce montage à sa lampe éteinte « en travers » d’un pont de fil : ouvre l’interrupteur du pont, le raccourci se coupe et la lampe rallume. Retiens la nuance : court-circuitée ne veut pas dire morte — et un danger (la pile qui chauffe) n’est pas l’autre (une lampe détournée).',
    ],
    figure: FIG_LAMPE_CC,
    view3d: {
      parts: [
        // Une rangée le long de l'axe, broches face à face : pile à l'ouest,
        // lampe protégée au centre, lampe détournée à l'est ; l'interrupteur
        // du pont rouge pose au nord, juste derrière la lampe détournée, sa
        // lame « en travers » de ses deux bornes. Le fil de retour de la
        // chaîne passe au sud, loin du pont : rien ne se croise à plat.
        { kind: 'battery', x: -1.0, z: 0, rotY: 0 },
        { kind: 'lamp', x: -0.05, z: 0, rotY: 0, lit: 1 },
        { kind: 'lamp', x: 0.95, z: 0, rotY: 0, lit: 1 },
        { kind: 'switch', x: 0.95, z: -0.85, rotY: Math.PI / 2, closed: true },
      ],
      links: [
        // Chaîne pile « + » → lampe du centre → lampe de droite → pile « − » ;
        // le pont rouge ferme en travers de la lampe de droite seulement : le
        // courant l'abandonne sans jamais court-circuiter la pile. Fils « danger »
        // (épais, rouges) mais SANS chaleur ici : la pile saine ne rougit rien —
        // c'est exactement la nuance avec la page « court-circuit ».
        { a: [0, 1], b: [1, 0], color: 1 },
        { a: [1, 1], b: [2, 0], color: 3 },
        { a: [2, 1], b: [0, 0], color: 2 },
        { a: [3, 0], b: [2, 0], danger: true },
        { a: [3, 1], b: [2, 1], danger: true },
      ],
      toggle: 3,
      caption:
        'Le pont rouge ferme en travers de la lampe de droite : fermé, le courant déserte cette lampe, qui s’éteint, tandis que la lampe du centre continue de briller et que la pile reste tiède ; ouvert, le raccourci se coupe et la lampe du pont rallume. Clique l’interrupteur pour le manœuvrer toi-même.',
    },
  },
];
