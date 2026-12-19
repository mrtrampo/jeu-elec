// Table de renumérotation de la campagne (insertion exhaustive des topologies
// manquantes, 788 niveaux au total). La progression enregistrée en
// localStorage avant ces renumérotations stockait d'anciens ids : src/main.ts
// l'applique à la lecture pour ne rien perdre (table composée à chaque
// renumérotation, jamais remplacée).
export const ID_MIGRATION: Record<string, string> = {
  "l1": "l1",
  "l2": "l2",
  "l3": "l3",
  "l4": "l4",
  "l5": "l5",
  "l6": "l7",
  "l7": "l8",
  "l9": "l9",
  "l8": "l10",
  "l10": "l11",
  "l11": "l12",
  "l12": "l15",
  "l13": "l16",
  "l15": "l17",
  "l16": "l21",
  "l18": "l30",
  "l19": "l31",
  "l20": "l33",
  "l21": "l34",
  "l22": "l35",
  "l23": "l37",
  "l14": "l38",
  "l24": "l39",
  "l25": "l46",
  "l26": "l53",
  "l27": "l56",
  "l29": "l62",
  "l30": "l69",
  "l31": "l70",
  "l17": "l73",
  "l32": "l74",
  "l33": "l79",
  "l34": "l82",
  "l35": "l93",
  "l28": "l111",
  "l36": "l120",
  "l37": "l145",
  "l40": "l166",
  "l38": "l294",
  "l42": "l297",
  "l39": "l298",
  "l41": "l324",
  "l43": "l394",
  "l44": "l661",
  "l45": "l714",
  "l46": "l759",
};

/** Ancien id → nouveau id (identité si inconnu ou déjà post-migration). */
export function migrateLevelId(id: string): string {
  return ID_MIGRATION[id] ?? id;
}
