/**
 * Le tutoriel : une page par notion, chacune liée au niveau qui « pourvoit »
 * la notion (le terminer débloque la page de façon définitive ; tant que ce
 * niveau n'a jamais été achevé, sa page s'ouvre automatiquement à son début).
 *
 * Contenu purement statique : texte vulnarisé + figure didactique en SVG
 * inline (picto « en vrai » à gauche, schéma normalisé CEI à droite) + spec
 * déclarative de la vue 3D (rendue par tutorial/view3d.ts, jamais ici).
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
  `<text x="${x - 7}" y="35" font-size="12">+</text>` +
  `<text x="${x + 12}" y="35" font-size="12">−</text>`;

/** Lampe CEI : cercle + croix, centrée sur le fil (cx, 55). */
const ceiLamp = (cx: number): string =>
  `<circle cx="${cx}" cy="55" r="13" fill="none" stroke="currentColor" stroke-width="2"/>` +
  `<line x1="${cx - 9}" y1="46" x2="${cx + 9}" y2="64" stroke="currentColor" stroke-width="1.6"/>` +
  `<line x1="${cx - 9}" y1="64" x2="${cx + 9}" y2="46" stroke="currentColor" stroke-width="1.6"/>`;

/** Interrupteur CEI ouvert entre (x,55) et (x+34,55) : deux bornes, lame levée. */
const ceiSwitchOpen = (x: number): string =>
  dot(x, 55) + dot(x + 34, 55) +
  `<line x1="${x}" y1="55" x2="${x + 30}" y2="40" stroke="currentColor" stroke-width="2"/>`;

/** Les deux moitiés d'un montage en boucle rectangulaire (fils de retour). */
const loopReturn = (left: number, right: number, top: number, bottom: number): string =>
  wire(right, top, right, bottom) + wire(right, bottom, left, bottom) + wire(left, bottom, left, top);

/** Emballe une scène en SVG autonome et l'associe à sa légende. */
const fig = (inner: string, caption: string): TutorialFigure => ({
  svg: `<svg viewBox="0 0 460 180" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${inner}</svg>`,
  caption,
});

// --- pages -------------------------------------------------------------------

const FIG_CIRCUIT: TutorialFigure = fig(
  // en vrai : pile + ampoule sur le fil de gauche, boucle fermée
  physBattery(44) + physLamp(165) +
    wire(18, 55, 44, 55) + wire(106 + 1, 55, 150, 55) + wire(180, 55, 222, 55) +
    loopReturn(18, 222, 55, 145) +
  // schéma CEI
  ceiBattery(300) + ceiLamp(380) +
    wire(248, 55, 300, 55) + wire(309, 55, 367, 55) + wire(393, 55, 452, 55) +
    loopReturn(248, 452, 55, 145) +
  label(120, 172, 'en vrai') + label(350, 172, 'schéma normalisé (CEI)'),
  'Une pile et une lampe reliées par un fil, en boucle fermée : à gauche comme « en vrai », à droite en langage de schéma.',
);

const FIG_PILE: TutorialFigure = fig(
  // picto : grande pile avec flèches de « réservation » des charges
  `<rect x="60" y="35" width="100" height="46" rx="6" fill="none" stroke="currentColor" stroke-width="2.4"/>` +
  `<rect x="160" y="47" width="11" height="22" rx="2.5" fill="currentColor"/>` +
  `<text x="80" y="65" font-size="20" font-weight="700">+</text>` +
  `<text x="142" y="65" font-size="20" font-weight="700">−</text>` +
  label(118, 104, 'la pile stocke l’énergie') +
  // symbole CEI agrandi
  wire(260, 55, 330, 55) + wire(350, 55, 430, 55) +
  `<line x1="330" y1="25" x2="330" y2="85" stroke="currentColor" stroke-width="4"/>` +
  `<line x1="350" y1="38" x2="350" y2="72" stroke="currentColor" stroke-width="10"/>` +
  `<text x="320" y="18" font-size="14">+</text><text x="356" y="18" font-size="14">−</text>` +
  label(345, 104, 'symbole CEI de la pile') +
  label(120, 172, 'en vrai') + label(345, 172, 'schéma normalisé (CEI)'),
  'Le symbole de la pile : grand trait fin pour la borne « + », petit trait épais pour la borne « − ».',
);

const FIG_LAMPE: TutorialFigure = fig(
  // picto : ampoule à vis
  `<circle cx="115" cy="58" r="34" fill="none" stroke="currentColor" stroke-width="2.4"/>` +
  `<path d="M103 68 L108 50 L115 68 L122 50 L127 68" fill="none" stroke="currentColor" stroke-width="1.6"/>` +
  `<path d="M103 90 L103 104 Q103 112 115 112 L115 112 Q127 112 127 104 L127 90" fill="none" stroke="currentColor" stroke-width="2.4"/>` +
  `<line x1="103" y1="95" x2="127" y2="95" stroke="currentColor" stroke-width="1.4"/>` +
  `<line x1="103" y1="101" x2="127" y2="101" stroke="currentColor" stroke-width="1.4"/>` +
  label(115, 132, 'le filament rougit') +
  // symbole CEI
  wire(268, 58, 324, 58) + wire(376, 58, 436, 58) + dot(268, 58) + dot(436, 58) +
  `<circle cx="350" cy="58" r="26" fill="none" stroke="currentColor" stroke-width="2.4"/>` +
  `<line x1="332" y1="40" x2="368" y2="76" stroke="currentColor" stroke-width="2.2"/>` +
  `<line x1="332" y1="76" x2="368" y2="40" stroke="currentColor" stroke-width="2.2"/>` +
  label(352, 132, 'symbole CEI de la lampe') +
  label(115, 172, 'en vrai') + label(352, 172, 'schéma normalisé (CEI)'),
  'Le courant chauffe le filament jusqu’à l’incandescence : plus il est fort, plus la lampe brille.',
);

const FIG_SERIE: TutorialFigure = fig(
  physBattery(30) + physLamp(140) + physLamp(195) +
    wire(18, 55, 30, 55) + wire(93, 55, 125, 55) + wire(155, 55, 180, 55) + wire(210, 55, 222, 55) +
    loopReturn(18, 222, 55, 145) +
  ceiBattery(285) + ceiLamp(345) + ceiLamp(400) +
    wire(248, 55, 285, 55) + wire(294, 55, 332, 55) + wire(358, 55, 387, 55) + wire(413, 55, 452, 55) +
    loopReturn(248, 452, 55, 145) +
  label(120, 172, 'en vrai') + label(350, 172, 'schéma normalisé (CEI)'),
  'Deux lampes en série : un seul chemin, le même courant les traverse l’une après l’autre.',
);

const FIG_DERIVATION: TutorialFigure = fig(
  // en vrai : pile sur la montée à gauche, deux lampes sur deux « barreaux »
  // entre les deux rails (chaque lampe a sa propre boucle vers les bornes).
  physBattery(24) +
    wire(18, 55, 24, 55) + wire(87, 55, 200, 55) +
    wire(18, 55, 18, 132) + wire(18, 132, 200, 132) +
    lampPicto(120, 95) + wire(120, 55, 120, 80) + wire(120, 110, 120, 132) +
    lampPicto(200, 95) + wire(200, 55, 200, 80) + wire(200, 110, 200, 132) +
    dot(120, 55) + dot(200, 55) + dot(120, 132) + dot(200, 132) +
  // schéma CEI : même échelle, symboles normalisés
  ceiBattery(288) +
    wire(250, 55, 288, 55) + wire(297, 55, 430, 55) +
    wire(250, 55, 250, 132) + wire(250, 132, 430, 132) +
    ceiLamp2(352, 95) + wire(352, 55, 352, 82) + wire(352, 108, 352, 132) +
    ceiLamp2(430, 95) + wire(430, 55, 430, 82) + wire(430, 108, 430, 132) +
    dot(352, 55) + dot(430, 55) + dot(352, 132) + dot(430, 132) +
  label(110, 172, 'en vrai') + label(350, 172, 'schéma normalisé (CEI)'),
  'Chaque lampe de la dérivation possède sa propre boucle entre les bornes de la pile.',
);

/** Lampe CEI centrée sur un fil vertical en (cx), entre (cy−13) et (cy+13). */
function ceiLamp2(cx: number, cy: number): string {
  return (
    `<circle cx="${cx}" cy="${cy}" r="13" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<line x1="${cx - 9}" y1="${cy - 9}" x2="${cx + 9}" y2="${cy + 9}" stroke="currentColor" stroke-width="1.6"/>` +
    `<line x1="${cx - 9}" y1="${cy + 9}" x2="${cx + 9}" y2="${cy - 9}" stroke="currentColor" stroke-width="1.6"/>`
  );
}

const FIG_INTERRUPTEUR: TutorialFigure = fig(
  // en vrai : interrupteur fermé (levier posé), lampe allumée (traits de lumière)
  physBattery(40) +
    `<line x1="135" y1="55" x2="169" y2="55" stroke="currentColor" stroke-width="2.4"/>` + dot(135, 55) + dot(169, 55) +
    physLamp(195) +
    wire(18, 55, 40, 55) + wire(103, 55, 135, 55) + wire(169, 55, 180, 55) + wire(210, 55, 222, 55) +
    loopReturn(18, 222, 55, 145) +
  // schéma CEI : interrupteur ouvert, lampe éteinte
  ceiBattery(290) + ceiSwitchOpen(360) + ceiLamp(430) +
    wire(248, 55, 290, 55) + wire(299, 55, 360, 55) + wire(394, 55, 417, 55) + wire(443, 55, 452, 55) +
    loopReturn(248, 452, 55, 145) +
  label(120, 172, 'fermé : le courant passe') + label(350, 172, 'ouvert : rien ne passe'),
  'Fermé, l’interrupteur fait pont : le courant passe. Ouvert, la lame est levée : la boucle est coupée.',
);

const FIG_COURT_CIRCUIT: TutorialFigure = fig(
  // en vrai : pile + lampe en boucle, un fil rouge en pont court-circuite la pile
  physBattery(40) +
    `<path class="danger" d="M40 55 L40 26 L103 26 L103 55" fill="none" stroke-width="2.6"/>` +
    `<text class="danger-txt" x="71" y="19" font-size="15" text-anchor="middle">⚡</text>` +
    physLamp(178, false) +
    wire(18, 55, 40, 55) + wire(103, 55, 163, 55) + wire(193, 55, 222, 55) +
    loopReturn(18, 222, 55, 145) +
    `<text class="danger-txt" x="120" y="172" font-size="11" text-anchor="middle">le pont rouge saute la lampe</text>` +
  // schéma CEI : boucle rectangulaire, pile à gauche, lampe à droite, pont rouge médian
  //   pile verticale (grand plat + en haut, petit plat − en bas)
  wire(268, 55, 268, 92) +
    `<line x1="256" y1="92" x2="280" y2="92" stroke="currentColor" stroke-width="2.4"/>` +
    `<line x1="261" y1="102" x2="275" y2="102" stroke="currentColor" stroke-width="6"/>` +
    `<text x="286" y="90" font-size="12">+</text><text x="282" y="106" font-size="12">−</text>` +
    wire(268, 102, 268, 145) +
  //   top / bottom rails
  wire(268, 55, 438, 55) + wire(268, 145, 438, 145) +
  //   lampe verticale à droite (éteinte)
  wire(438, 55, 438, 87) + wire(438, 113, 438, 145) +
    `<circle cx="438" cy="100" r="13" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<line x1="429" y1="91" x2="447" y2="109" stroke="currentColor" stroke-width="1.6"/>` +
    `<line x1="429" y1="109" x2="447" y2="91" stroke="currentColor" stroke-width="1.6"/>` +
  //   pont rouge médian : raccorde directement les deux rails → court-circuite la pile
  `<line class="danger" x1="356" y1="55" x2="356" y2="145" stroke-width="2.6"/>` +
    dot(356, 55) + dot(356, 145) +
    `<text class="danger-txt" x="356" y="82" font-size="15" text-anchor="middle">⚡</text>` +
  label(350, 172, 'le pont rouge court-circuite la pile'),
  'Un pont sans récepteur entre les deux bornes de la pile : tout le courant y passe, ça chauffe et les lampes s’éteignent.',
);

// --- contenu -----------------------------------------------------------------

export const TUTORIAL_PAGES: readonly TutorialPage[] = [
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
    id: 'pile',
    notion: 'La pile',
    levelId: 'l1',
    paragraphs: [
      'La pile stocke de l’énergie. À l’intérieur, elle sépare des charges électriques : chacune de ses bornes, « + » ou « − », en rassemble une sorte. Tant que rien ne relie les bornes, les charges attendent.',
      'Relie les deux bornes par un chemin conducteur et les charges se rejoignent enfin : c’est le courant. La pile se vide doucement en le distribuant.',
    ],
    figure: FIG_PILE,
    view3d: {
      parts: [{ kind: 'battery', x: 0, z: 0, rotY: -0.4 }],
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
        // Le chapelet est câblé à plat et de façon lisible : pile et lampes
        // alignées, broches dans l'axe — chaque maillon est un segment droit
        // et le retour de la dernière lampe longe la rangée par l'arrière,
        // sans jamais couper la chaîne.
        { kind: 'battery', x: -0.82, z: 0.14, rotY: 0 },
        { kind: 'lamp', x: 0.05, z: 0.14, rotY: 0, lit: 0.4 },
        { kind: 'lamp', x: 0.85, z: 0.14, rotY: 0, lit: 0.4 },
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
    ],
    figure: FIG_DERIVATION,
    view3d: {
      parts: [
        // Disposition en éventail : la pile présente ses deux bornes aux
        // lampes (broches dans l'axe, sans biais), chaque lampe est de
        // l'autre côté de la médiane et regarde la borne « + » de son entrée ;
        // les retours contournent leur lampe par l'extérieur (l'un par le
        // haut, l'autre par le bas) et rejoignent « − » par-derrière la pile.
        // Les quatre brins restent ainsi dans leur quadrant.
        { kind: 'battery', x: -0.84, z: 0, rotY: 0 },
        { kind: 'lamp', x: 0.55, z: -0.48, rotY: 0.4, lit: 1 },
        { kind: 'lamp', x: 0.55, z: 0.48, rotY: -0.4, lit: 1 },
      ],
      links: [
        { a: [0, 1], b: [1, 0] },
        { a: [0, 1], b: [2, 0] },
        { a: [1, 1], b: [0, 0] },
        { a: [2, 1], b: [0, 0] },
      ],
      screwCycle: true,
      caption:
        'En dérivation : chaque lampe possède sa propre paire de fils, branchée directement sur les bornes de la pile. Regarde : une ampoule dévissée, l’autre branche reste allumée.',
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
        { kind: 'battery', x: -0.88, z: 0.24, rotY: 0.45 },
        { kind: 'switch', x: 0, z: -0.26, rotY: 0, closed: true },
        { kind: 'lamp', x: 0.85, z: 0.28, rotY: -0.6, lit: 1 },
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
    levelId: 'l23',
    paragraphs: [
      'Attention : si un simple fil — ou un interrupteur fermé — relie directement les deux bornes de la pile sans traverser de récepteur, tout le courant passe par ce chemin très facile. C’est un court-circuit de pile.',
      'Le courant y devient énorme, bien plus que la normale : le fil chauffe, la pile s’abîme, et les lampes court-circuitées s’éteignent faute de tension. Dans le jeu, un avertissement rouge t’alerte quand la pile débite trop : repère où part le courant de travers et corrige ton schéma !',
    ],
    figure: FIG_COURT_CIRCUIT,
    view3d: {
      parts: [
        // Pile et lampe alignées, broches dans l'axe : la boucle normale va à
        // la lampe en ligne droite et lui revient par l'arrière du plateau ;
        // le fil rouge, lui, est un anneau qui court d'une borne à l'autre par
        // l'avant de la pile, sans jamais toucher la lampe.
        { kind: 'battery', x: -0.62, z: 0.06, rotY: 0 },
        { kind: 'lamp', x: 0.62, z: 0.06, rotY: 0, lit: 0 },
      ],
      links: [
        { a: [0, 1], b: [1, 0] },
        { a: [1, 1], b: [0, 0] },
        { a: [0, 0], b: [0, 1], danger: true },
      ],
      heat: true,
      caption:
        'Le fil rouge saute d’une borne à l’autre par-dessus le plateau : le courant énorme fait rougir les électrodes de la pile, et la lampe s’éteint faute de tension.',
    },
  },
];
