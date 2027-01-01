// Rapport d'exhaustivité : énumère toutes les topologies possibles (lib
// partagée avec la génération de niveaux), les compare à la campagne existante
// et écrit scripts/out-topologies.json + out-candidates.json +
// out-candidates-sains.json (détail des candidats niveaux).
//
// Lancement : npx vite-node scripts/enum-topologies.ts
import { writeFileSync } from 'node:fs';
import { LEVELS } from '../src/levels';
import {
  enumerateClasses,
  markCoverage,
  groupCandidates,
  coveredBehaviorSet,
  healthy,
  type ClassInfo,
} from './enum-lib';

const classes = enumerateClasses();
markCoverage(classes, LEVELS);

// Jumeaux comportementaux (mêmes inventaires) : signatures partagées.
const byInv = new Map<string, ClassInfo[]>();
for (const c of classes.values()) {
  const inv = `${c.nL}L${c.mS}S`;
  const l = byInv.get(inv) ?? [];
  l.push(c);
  byInv.set(inv, l);
}
const twins = new Map<string, number>();
for (const l of byInv.values()) {
  const byBeh = new Map<string, number>();
  for (const c of l) byBeh.set(c.behavior, (byBeh.get(c.behavior) ?? 0) + 1);
  for (const [b, n] of byBeh) if (n > 1) twins.set(b, n);
}

// --- tableau par inventaire ----------------------------------------------------
interface InvRow {
  total: number;
  couvert: number;
  manque: number;
  spTotal: number;
  manqueSp: number;
  cand: number; // nouvelles signatures comportementales (candidates niveaux)
  candSp: number;
  sain: number; // sous-fonction : SP + tous composants vivants + cc non permanent
}
const table = new Map<string, InvRow>();
const row = (inv: string): InvRow => {
  let t = table.get(inv);
  if (!t) {
    t = { total: 0, couvert: 0, manque: 0, spTotal: 0, manqueSp: 0, cand: 0, candSp: 0, sain: 0 };
    table.set(inv, t);
  }
  return t;
};
for (const c of classes.values()) {
  const t = row(`${c.nL}L${c.mS}S`);
  t.total++;
  if (c.sp) t.spTotal++;
  if (c.coveredBy.length > 0) t.couvert++;
  else {
    t.manque++;
    if (c.sp) t.manqueSp++;
  }
}

// Signatures comportementales déjà observables dans la campagne existante :
// une topologie manquante à signature déjà couverte est un FAUX candidat
// (indiscernable en jeu d'un niveau existant → niveau déloyal ou doublon).
const coveredBeh = coveredBehaviorSet(classes);

const candGroups = groupCandidates(classes, coveredBeh, () => true);
const candHealthy = groupCandidates(classes, coveredBeh, healthy);
for (const { rep } of candGroups.values()) {
  const t = row(`${rep.nL}L${rep.mS}S`);
  t.cand++;
  if (rep.sp) t.candSp++;
}
for (const { rep } of candHealthy.values()) row(`${rep.nL}L${rep.mS}S`).sain++;

console.log('inventaire   total  couv.  manq.  manq.SP  candidats  cand.SP  sains');
const sortKey = (inv: string): [number, number] => {
  const m = /^(\d+)L(\d+)S$/.exec(inv);
  return m ? [Number(m[1]) + Number(m[2]), Number(m[1])] : [0, 0];
};
const sum = { total: 0, couvert: 0, manque: 0, manqueSp: 0, cand: 0, candSp: 0, sain: 0 };
for (const [inv, t] of [...table].sort(
  (a, b) => sortKey(a[0])[0] - sortKey(b[0])[0] || sortKey(a[0])[1] - sortKey(b[0])[1],
)) {
  console.log(
    `${inv.padEnd(12)} ${String(t.total).padStart(5)} ${String(t.couvert).padStart(5)} ${String(t.manque).padStart(6)} ` +
      `${String(t.manqueSp).padStart(7)} ${String(t.cand).padStart(10)} ${String(t.candSp).padStart(8)} ${String(t.sain).padStart(6)}`,
  );
  sum.total += t.total;
  sum.couvert += t.couvert;
  sum.manque += t.manque;
  sum.manqueSp += t.manqueSp;
  sum.cand += t.cand;
  sum.candSp += t.candSp;
  sum.sain += t.sain;
}
console.log(
  `TOTAL      ${String(sum.total).padStart(5)} ${String(sum.couvert).padStart(5)} ${String(sum.manque).padStart(6)} ` +
    `${String(sum.manqueSp).padStart(7)} ${String(sum.cand).padStart(10)} ${String(sum.candSp).padStart(8)} ${String(sum.sain).padStart(6)}`,
);
console.log(
  `(rappel : ${[...twins.values()].reduce((a, n) => a + n, 0)} topologies partagent leur signature avec une autre)`,
);

// Niveau existant non retrouvé dans l'énumération ? (sanity : attendu = hors périmètre)
const covered = new Set([...classes.values()].flatMap((c) => c.coveredBy));
const orphan = LEVELS.map((l) => l.id).filter((id) => !covered.has(id));
console.log(
  `niveaux existants hors énumération (attendu : inventaire hors borne) : ${orphan.join(',') || 'aucun'}`,
);

const dump = (c: ClassInfo) => ({
  key: c.key,
  nL: c.nL,
  mS: c.mS,
  score: Math.round(c.score * 10) / 10,
  sp: c.sp,
  quality: c.quality,
  strategies: Object.entries(c.strategies)
    .filter(([, v]) => v)
    .map(([k]) => k),
  behavior: c.behavior,
  coveredBy: c.coveredBy,
  edges: c.edges.map((e) => `${e.kind}:${e.u}-${e.v}`),
});
writeFileSync(
  new URL('./out-topologies.json', import.meta.url),
  JSON.stringify([...classes.values()].map(dump), null, 1),
);
writeFileSync(
  new URL('./out-candidates.json', import.meta.url),
  JSON.stringify(
    [...candGroups.values()]
      .map(({ rep, n }) => ({ ...dump(rep), behaviorTwins: n }))
      .sort((a, b) => a.score - b.score),
    null,
    1,
  ),
);
writeFileSync(
  new URL('./out-candidates-sains.json', import.meta.url),
  JSON.stringify(
    [...candHealthy.values()]
      .map(({ rep, n }) => ({ ...dump(rep), behaviorTwins: n }))
      .sort((a, b) => a.score - b.score),
    null,
    1,
  ),
);
console.log(
  'détail écrit : scripts/out-topologies.json + scripts/out-candidates.json + scripts/out-candidates-sains.json',
);
