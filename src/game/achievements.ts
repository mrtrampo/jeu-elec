// ---------------------------------------------------------------------------
// Accomplissements — logique pure, testée sans DOM.
//
// L'échelle de progression « bisous » du jeu : une poignée de défis au-delà
// des niveaux, du premier succès au circuit qui part en flammes. Comme les
// pièces de l'album, les clés sont **stables et indépendantes des ids de
// niveaux** (elles survivent aux renumérotations de la campagne) ; seuls les
// clin d'œil « 666 » regardent un rang — garanti par le calibrage du tri
// canonique (drapeau `diable`, voir scripts/integrate-levels.ts).
//
// Le module ne fait que décider, selon un instantané du monde, ce qui vient
// d'être débloqué ; c'est main.ts qui déclenche l'évaluation aux moments
// utiles (niveau atteint, validation, court-circuit, incendie, récoltes).
// ---------------------------------------------------------------------------

/** Rang du niveau « clin d'œil du diable » (court-circuitable, voir types.ts). */
export const DIABLE_RANK = 666;

/** Rang porte-bonheur de l'accomplissement « Lucky ». */
export const LUCKY_RANK = 13;

/** Compteurs cumulés (persistés dans progress.tally) déclenchant les défis d'usure. */
export const LAMP_FLIPS_GOAL = 1000;
export const ROTATIONS_GOAL = 1000;
export const SWITCH_FLIPS_GOAL = 500;

/** Seuil « nid de fils » : surface de la grille saturée (70 points, pile + 1
 *  composant occupés) — les badges Économe inverse et Spaghetti/Radiateur. */
export const SPAGHETTI_WIRES = 66;

/** Instantané du monde au moment d'une évaluation (frais ou persisté). */
export interface AchievementContext {
  /** Rang (1-based) du niveau courant : « atteint », pas forcément réussi. */
  rank: number;
  /** Niveaux réussis au total. */
  solvedCount: number;
  /** Taille de la campagne. */
  solvedTotal: number;
  /** Le niveau courant vient juste d'être validé (clic de vérification). */
  solvedCurrent: boolean;
  /** Le niveau courant a eu recours à une aide : indice du bouton « Indices »
   *  ou conseil accepté (fiche du tutoriel ouverte depuis la carte conseil,
   *  fil jumeau affiché). La demande d'aide est un geste de jeu valorisé, pas
   *  une faute : voir l'accomplissement « Malin ». */
  aidUsed: boolean;
  /** Longueur des fils de la copie (segments-unités de la grille). */
  wireLength: number;
  /** Un court-circuit dangereux court en ce moment dans la boîte 3D. */
  shortCurrent: boolean;
  /** Le feu vient de prendre dans le niveau courant. */
  fireCurrent: boolean;
  /** Toutes les pages du tutoriel sont débloquées. */
  tutorialAll: boolean;
  /** Toutes les pièces matérielles de l'album sont récoltées. */
  collectionAll: boolean;
  /** Ampoules allumées ou éteintes au total, depuis toujours (cumul persisté) :
   *  chaque geste est compté ampoule par ampoule — dévisser en série éteint
   *  toutes les lampes de la série, ça compte autant d'extinctions. */
  lampFlips: number;
  /** Rotations d'outil ou de symbole effectuées depuis toujours. */
  rotations: number;
  /** Activations d'interrupteurs effectuées depuis toujours. */
  switchFlips: number;
  /** La session de didacticiel « scène 3D » a-t-elle été menée jusqu'à son
   *  dernier geste ? (`true` après les six commandes, jamais après « Passer ») */
  didacSceneFinished: boolean;
  /** La session de didacticiel « schéma » a-t-elle été menée jusqu'à son
   *  dernier geste ? (`true` après le drill entier, jamais après « Passer ») */
  didacSchemaFinished: boolean;
}

export interface AchievementDef {
  /** Clé stable, persistée dans progress.achievements. */
  id: string;
  name: string;
  /** Critère, tel qu'affiché dans l'album (déjà gagnée ou cadenas). */
  desc: string;
  /** Identifiant de l'icône SVG (#ic-…). */
  icon: string;
  test: (c: AchievementContext) => boolean;
}

/** Le catalogue, dans l'ordre d'affichage de l'album. */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'rookie',
    name: 'Rookie',
    desc: 'Réussis ton tout premier niveau.',
    icon: 'bolt',
    test: (c) => c.solvedCount >= 1,
  },
  {
    id: 'didac-scene',
    name: 'Aux commandes !',
    desc: 'As joué tout le didacticiel de la scène 3D, geste après geste, jusqu’au bout.',
    icon: 'book',
    test: (c) => c.didacSceneFinished,
  },
  {
    id: 'didac-schema',
    name: 'Bon coup de crayon !',
    desc: 'As joué tout le didacticiel du schéma, geste après geste, jusqu’au bout.',
    icon: 'book',
    test: (c) => c.didacSchemaFinished,
  },
  {
    id: 'malin',
    name: 'Malin',
    desc: "Réussis un niveau après avoir demandé de l’aide (indice ou conseil).",
    icon: 'book',
    test: (c) => c.solvedCurrent && c.aidUsed,
  },
  {
    id: 'lucky',
    name: 'Lucky',
    desc: `Atteins le niveau ${LUCKY_RANK}. Ça, c’est un numéro qui porte chance.`,
    icon: 'clover',
    test: (c) => c.rank >= LUCKY_RANK,
  },
  {
    id: 'range-50',
    name: 'Montée en tension',
    desc: 'Atteins le niveau 50.',
    icon: 'bulb',
    test: (c) => c.rank >= 50,
  },
  {
    id: 'range-100',
    name: 'Cent allumées',
    desc: 'Atteins le niveau 100.',
    icon: 'bulb',
    test: (c) => c.rank >= 100,
  },
  {
    id: 'range-250',
    name: 'Haute tension',
    desc: 'Atteins le niveau 250.',
    icon: 'bolt',
    test: (c) => c.rank >= 250,
  },
  {
    id: 'range-500',
    name: 'Très haute tension',
    desc: 'Atteins le niveau 500.',
    icon: 'bolt',
    test: (c) => c.rank >= 500,
  },
  {
    id: 'range-750',
    name: 'Tension extrême',
    desc: 'Atteins le niveau 750.',
    icon: 'bolt',
    test: (c) => c.rank >= 750,
  },
  {
    id: 'major',
    name: 'Major de promo',
    desc: 'Termine le tout dernier niveau de la campagne.',
    icon: 'medal',
    test: (c) => c.solvedTotal >= 1 && c.solvedCount >= c.solvedTotal,
  },
  {
    id: 'archiviste',
    name: 'Archiviste',
    desc: 'Débloque toutes les pages du tutoriel.',
    icon: 'book',
    test: (c) => c.tutorialAll,
  },
  {
    id: 'magasinier',
    name: 'Magasinier',
    desc: 'Récolte toutes les pièces de matériel de l’album.',
    icon: 'medal',
    test: (c) => c.collectionAll,
  },
  {
    id: 'econome',
    name: 'Économe',
    desc: 'Réussis un niveau sans poser le moindre carreau de fil.',
    icon: 'target',
    test: (c) => c.solvedCurrent && c.wireLength === 0,
  },
  {
    id: 'spaghetti',
    name: 'Spaghetti',
    desc: `Réussis un niveau avec ${SPAGHETTI_WIRES} carreaux de fil ou plus : un vrai nid !`,
    icon: 'branch',
    test: (c) => c.solvedCurrent && c.wireLength >= SPAGHETTI_WIRES,
  },
  {
    id: 'daynight',
    name: 'Jour/nuit',
    desc: `Allume ou éteins ${LAMP_FLIPS_GOAL} ampoules. Les cascades comptent : dévisser en série, c’est toute la série qui bascule.`,
    icon: 'sun-moon',
    test: (c) => c.lampFlips >= LAMP_FLIPS_GOAL,
  },
  {
    id: 'twister',
    name: 'Twister',
    desc: `Effectue ${ROTATIONS_GOAL} rotations d’outil ou de symbole. Tourne, tourne, tourne…`,
    icon: 'spiral',
    test: (c) => c.rotations >= ROTATIONS_GOAL,
  },
  {
    id: 'actionneur',
    name: 'Va-et-vient',
    desc: `Actionne ${SWITCH_FLIPS_GOAL} interrupteurs. Ouvrir, fermer, ouvrir, fermer…`,
    icon: 'switch',
    test: (c) => c.switchFlips >= SWITCH_FLIPS_GOAL,
  },
  {
    id: 'diabolique',
    name: 'Diabolique',
    desc: `Déclenche un court-circuit au niveau ${DIABLE_RANK}… le nombre du diable t’attend.`,
    icon: 'fire',
    test: (c) => c.shortCurrent && c.rank === DIABLE_RANK,
  },
  {
    id: 'infernal',
    name: 'Infernal',
    desc: `Laisse le feu prendre au niveau ${DIABLE_RANK}. Tu l’as voulu.`,
    icon: 'fire',
    test: (c) => c.fireCurrent && c.rank === DIABLE_RANK,
  },
  {
    id: 'radiateur',
    name: 'Radiateur',
    desc: `Maintiens un court-circuit avec un schéma de ${SPAGHETTI_WIRES} carreaux de fil ou plus : ça chauffe partout.`,
    icon: 'temp',
    test: (c) => c.shortCurrent && c.wireLength >= SPAGHETTI_WIRES,
  },
  {
    id: 'pyromane',
    name: 'Pyromane',
    desc: 'Laisse un de tes circuits partir en feu. Il ne sera pas récupérable.',
    icon: 'fire',
    test: (c) => c.fireCurrent,
  },
];

export const ACHIEVEMENT_IDS: readonly string[] = ACHIEVEMENTS.map((a) => a.id);

/** Accomplissements du catalogue présents dans `earned` (ordre du catalogue). */
export function normalizeEarned(earned: Iterable<string>): string[] {
  const set = new Set(earned);
  // Le badge unique « Didacticiel terminé » a été scindé en deux (session
  // scène 3D + session schéma) : la clé ancienne vaut le badge du schéma,
  // puisque seule la séquence du plan menait à l'ancienne carte.
  if (set.has('didacticiel')) {
    set.delete('didacticiel');
    set.add('didac-schema');
  }
  return ACHIEVEMENT_IDS.filter((id) => set.has(id));
}

/**
 * Ce qui vient d'être débloqué à l'instant décrit par `ctx` : les définitions
 * dont le test passe, hors celles déjà gagnées — dans l'ordre du catalogue.
 */
export function evaluateAchievements(ctx: AchievementContext, earned: Iterable<string>): string[] {
  const have = new Set(earned);
  return ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.test(ctx)).map((a) => a.id);
}
