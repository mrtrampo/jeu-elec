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
  "l8": "l9",
  "l9": "l10",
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
  "l17": "l41",
  "l24": "l42",
  "l25": "l49",
  "l26": "l58",
  "l27": "l63",
  "l28": "l66",
  "l29": "l70",
  "l30": "l79",
  "l31": "l80",
  "l32": "l81",
  "l33": "l91",
  "l34": "l94",
  "l35": "l111",
  "l36": "l139",
  "l37": "l178",
  "l38": "l194",
  "l39": "l198",
  "l40": "l203",
  "l41": "l226",
  "l42": "l345",
  "l43": "l520",
  "l44": "l618",
  "l45": "l717",
  "l46": "l741",
};

/** Ancien id → nouveau id (identité si inconnu ou déjà post-migration). */
export function migrateLevelId(id: string): string {
  return ID_MIGRATION[id] ?? id;
}
