// Table de renumérotation de la campagne (insertion exhaustive des topologies
// manquantes, 788 niveaux au total). La progression enregistrée en
// localStorage avant cette version stockait les anciens ids : src/main.ts
// l'applique à la lecture pour ne rien perdre.
export const ID_MIGRATION: Record<string, string> = {
  "l1": "l1",
  "l2": "l2",
  "l3": "l3",
  "l4": "l4",
  "l5": "l5",
  "l6": "l7",
  "l7": "l8",
  "l8": "l9",
  "l9": "l10",
  "l10": "l11",
  "l11": "l14",
  "l12": "l15",
  "l13": "l18",
  "l14": "l19",
  "l15": "l20",
  "l16": "l24",
  "l17": "l34",
  "l18": "l35",
  "l19": "l36",
  "l20": "l41",
  "l21": "l42",
  "l22": "l43",
  "l23": "l45",
  "l24": "l47",
  "l25": "l61",
  "l26": "l66",
  "l27": "l74",
  "l28": "l80",
  "l29": "l81",
  "l30": "l82",
  "l31": "l83",
  "l32": "l101",
  "l33": "l114",
  "l34": "l120",
  "l35": "l141",
  "l36": "l162",
  "l37": "l223",
  "l38": "l228",
  "l39": "l229",
  "l40": "l230",
  "l41": "l288",
  "l42": "l492",
  "l43": "l588",
  "l44": "l653",
  "l45": "l759",
  "l46": "l776",
};

/** Ancien id → nouveau id (identité si inconnu ou déjà post-migration). */
export function migrateLevelId(id: string): string {
  return ID_MIGRATION[id] ?? id;
}
