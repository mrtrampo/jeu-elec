// Intégration complète de la campagne « exhaustive » :
//  1. trie la campagne finale (niveaux existants + nouveaux candidats) par
//     score de complexité croissant — clé de tri déterministe et figée :
//     score, taille d'inventaire, existant-avant-nouveau, clé canonique —
//     puis applique la réparation « danger avant détournement » (règle
//     didactique partagée avec check-ordre : scripts/campaign-order.ts) ;
//  2. renumérote tout en l1..lN (règle LEVELS[i].id === l{i+1}) ;
//  3. réécrit src/levels/*.json (contenu existant conservé,wireTarget inclus)
//     et src/levels/index.ts ;
//  4. écrit src/levels/migration.ts (ancien id → nouveau id) pour que la
//     progression en localStorage suive le renumérotage ;
//  5. remappe les clés de tests/fixtures/wire-targets.json ;
//  6. met à jour les références d'ids en dur (tutoriel, tests).
//
// Lancement : npx vite-node scripts/integrate-levels.ts
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEVELS } from '../src/levels';
import { complexityBreakdown, detectStrategies } from '../src/game/progression';
import type { LevelDef } from '../src/game/types';
import { dangerBeforeShunt } from './campaign-order';
import { buildNewLevels, type NewLevel } from './gen-levels';

const DIR = new URL('../src/levels/', import.meta.url).pathname;
const path = (name: string): string => join(DIR, name);

interface Entry {
  def: LevelDef;
  oldId?: string; // niveaux existants : contenu JSON conservé intégralement
  candidate?: NewLevel['candidate'];
  isNew: boolean;
}

// --- 1. campagne complète + tri -------------------------------------------------
const rawExisting = new Map<string, Record<string, unknown>>();
for (const l of LEVELS) {
  rawExisting.set(l.id, JSON.parse(readFileSync(path(`${l.id}.json`), 'utf8')) as Record<string, unknown>);
}
const newLevels = buildNewLevels();
console.log(`nouveaux niveaux générés : ${newLevels.length}`);

let entries: Entry[] = [
  ...LEVELS.map((l) => ({ def: l, oldId: l.id, isNew: false }) as Entry),
  ...newLevels.map((n) => ({ def: n.def, candidate: n.candidate, isNew: true }) as Entry),
];
// NB : le drapeau mayShortCircuit vit désormais dans les données JSON des
// niveaux (posé à la première intégration) — ne pas le re-ajouter par id, au
// risque de le coller sur de nouveaux niveaux portant ces numéros.
const scoreOf = (e: Entry): number => complexityBreakdown(e.def).total;
entries.sort((a, b) => {
  const d = scoreOf(a) - scoreOf(b);
  if (Math.abs(d) > 1e-9) return d;
  const nA = a.def.components.length;
  const nB = b.def.components.length;
  if (nA !== nB) return nA - nB;
  if (a.isNew !== b.isNew) return a.isNew ? 1 : -1;
  const kA = a.candidate?.key ?? a.oldId ?? '';
  const kB = b.candidate?.key ?? b.oldId ?? '';
  return kA.localeCompare(kB);
});

// Règle didactique « danger avant détournement » (scripts/campaign-order.ts) :
// les niveaux « lampe court-circuitée » (stratégie shunt) joués avant le
// premier vrai court-circuit de pile sont redescendus juste derrière lui — la
// notion de détournement suppose celles de pile et de court-circuit digérées.
const firstCcIdx = entries.findIndex((e) => detectStrategies(e.def).shortCircuit);
const viol = entries.slice(0, firstCcIdx).filter((e) => detectStrategies(e.def).shunt);
entries = dangerBeforeShunt(entries, (e) => e.def);
if (viol.length)
  console.log(
    `réparation « danger avant détournement » : ${viol
      .map((e) => `${e.oldId}«${e.def.title}»`)
      .join(', ')} déplacé(s) après le premier danger`,
  );

// --- 2. ids finaux + table de migration ------------------------------------------
const migration: Record<string, string> = {};
entries.forEach((e, i) => {
  const id = `l${i + 1}`;
  e.def = { ...e.def, id };
  if (e.oldId) migration[e.oldId] = id;
});
const firstCc = entries.findIndex((e) => e.def.mayShortCircuit);
const nCc = entries.filter((e) => e.def.mayShortCircuit).length;
console.log(
  `campagne finale : ${entries.length} niveaux ; mayShortCircuit : ${nCc} ; ` +
    `premier court-circuit : ${entries[firstCc]!.def.id} (rang ${firstCc + 1}) — ` +
    `ex-« ${Object.entries(migration).find(([, n]) => n === entries[firstCc]!.def.id)?.[0]} »`,
);

// --- 3. JSON de niveaux ------------------------------------------------------------
const KEEP_ORDER = ['id', 'title', 'prompt', 'goal', 'mayShortCircuit', 'components', 'links', 'wireTarget', 'hints'];
const written = new Set<string>();
for (const e of entries) {
  const id = e.def.id;
  written.add(`${id}.json`);
  let obj: Record<string, unknown>;
  if (!e.isNew) {
    obj = { ...rawExisting.get(e.oldId!)!, id };
  } else {
    obj = {
      id,
      title: e.def.title,
      prompt: e.def.prompt,
      ...(e.def.mayShortCircuit ? { mayShortCircuit: true } : {}),
      components: e.def.components,
      links: e.def.links,
      hints: e.def.hints,
    };
  }
  const ordered: Record<string, unknown> = {};
  for (const k of KEEP_ORDER) if (k in obj) ordered[k] = obj[k];
  for (const k of Object.keys(obj)) if (!(k in ordered)) ordered[k] = obj[k];
  writeFileSync(path(`${id}.json`), JSON.stringify(ordered, null, 2) + '\n', 'utf8');
}
for (const f of readdirSync(DIR)) {
  if (f.endsWith('.json') && !written.has(f)) rmSync(path(f));
}

// --- 4. index.ts -------------------------------------------------------------------
const imports = entries.map((_, i) => `import l${i + 1} from './l${i + 1}.json';`).join('\n');
const rows: string[] = [];
for (let i = 0; i < entries.length; i++) {
  const name = `l${i + 1}`;
  const last = rows.length ? rows[rows.length - 1]! : '';
  if (!last || last.length + name.length + 2 > 116) rows.push(name);
  else rows[rows.length - 1] = `${last}, ${name}`;
}
writeFileSync(
  path('index.ts'),
  `// Campagne triée par complexité croissante (scripts/integrate-levels.ts) :
// LEVELS[i].id === « l » + (i+1). Régénérer les deux d'un bloc.
import { parseTerminal, terminalsOf } from '../game/types';
import type { LevelDef } from '../game/types';

${imports}

/** Vérifie la cohérence d'un niveau (erreurs de fichier vue tout de suite). */
export function assertLevel(level: LevelDef): void {
  const where = \`Niveau \${level.id}\`;
  const batteries = level.components.filter((c) => c.kind === 'battery');
  if (batteries.length !== 1) {
    throw new Error(\`\${where} : il faut exactement une pile (trouvé : \${batteries.length}).\`);
  }
  const known = new Map<string, Set<string>>();
  for (const c of level.components) {
    if (known.has(c.id)) throw new Error(\`\${where} : id de composant dupliqué « \${c.id} ».\`);
    const expected = terminalsOf(c.kind);
    if (c.terms[0] !== expected[0] || c.terms[1] !== expected[1]) {
      throw new Error(\`\${where} : bornes de « \${c.id} » incohérentes (attendu : \${expected.join(', ')}).\`);
    }
    known.set(c.id, new Set(expected));
  }
  for (const link of level.links) {
    for (const ref of link) {
      const { id, terminal } = parseTerminal(ref);
      const terminals = known.get(id);
      if (!terminals || !terminals.has(terminal)) {
        throw new Error(\`\${where} : fil vers une borne inconnue « \${ref} ».\`);
      }
    }
  }
  if (level.hints.length === 0) throw new Error(\`\${where} : au moins un indice est requis.\`);
}

const LEVELS: LevelDef[] = [
  ${rows.join(',\n  ')},
] as unknown as LevelDef[];
for (const level of LEVELS) assertLevel(level);

export { LEVELS };
`,
  'utf8',
);

// --- 5. migration.ts -----------------------------------------------------------------
// Si une table de migration existe déjà (campagne déjà renumérotée une fois),
// il faut la COMPOSER et non la remplacer : la table finale ne doit contenir
// comme clés que des ids présents dans les sauvegardes localStorage (ceux de la
// campagne publiée), jamais les ids intermédiaires de la campagne, qui
// entreraient en collision avec les premiers.
const prevMigration: Record<string, string> = {};
for (const m of readFileSync(path('migration.ts'), 'utf8').matchAll(/^\s*"?(l\d+)"?:\s*"(l\d+)",/gm)) {
  prevMigration[m[1]!] = m[2]!;
}
const fromPrev: Record<string, string> = {}; // id courant → id de la sauvegarde
for (const [oldKey, cur] of Object.entries(prevMigration)) fromPrev[cur] = oldKey;
const finalMigration: Record<string, string> = {};
for (const [oldId, newId] of Object.entries(migration)) {
  const src = Object.keys(prevMigration).length ? fromPrev[oldId] : oldId;
  if (src) finalMigration[src] = newId;
}
if (Object.keys(prevMigration).length) {
  console.log(`migration : composée avec la table existante (${Object.keys(prevMigration).length} clés)`);
}
writeFileSync(
  path('migration.ts'),
  `// Table de renumérotation de la campagne (insertion exhaustive des topologies
// manquantes, ${entries.length} niveaux au total). La progression enregistrée en
// localStorage avant ces renumérotations stockait d'anciens ids : src/main.ts
// l'applique à la lecture pour ne rien perdre (table composée à chaque
// renumérotation, jamais remplacée).
export const ID_MIGRATION: Record<string, string> = {
${Object.entries(finalMigration)
  .map(([o, n]) => `  ${JSON.stringify(o)}: ${JSON.stringify(n)},`)
  .join('\n')}
};

/** Ancien id → nouveau id (identité si inconnu ou déjà post-migration). */
export function migrateLevelId(id: string): string {
  return ID_MIGRATION[id] ?? id;
}
`,
  'utf8',
);

// --- 6. fixture wire-targets ----------------------------------------------------------
const fixturePath = new URL('../tests/fixtures/wire-targets.json', import.meta.url).pathname;
const fixture = JSON.parse(readFileSync(fixturePath, 'utf8')) as Record<string, unknown>;
const remapped: Record<string, unknown> = {};
for (const [oldId, v] of Object.entries(fixture)) {
  const nid = migration[oldId];
  if (!nid) throw new Error(`fixture : niveau « ${oldId} » inconnu de la migration`);
  if (remapped[nid]) throw new Error(`fixture : collision sur ${nid}`);
  remapped[nid] = v;
}
const sortedFixture: Record<string, unknown> = {};
for (const id of Object.keys(remapped).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
  sortedFixture[id] = remapped[id];
}
writeFileSync(fixturePath, JSON.stringify(sortedFixture, null, 2) + '\n', 'utf8');
console.log(`fixture wire-targets : ${Object.keys(sortedFixture).length} clés remappées`);

// --- 7. références en dur -------------------------------------------------------------
// Le tutoriel référence des niveaux pourvoyeurs par leur id : remplacer chaque id
// présent par son nouveau numéro, en une seule passe (pas de double application).
const pagesUrl = new URL('../src/tutorial/pages.ts', import.meta.url);
const before = readFileSync(pagesUrl, 'utf8');
const after = before.replace(/levelId: '(l\d+)'/g, (_m, id: string) => `levelId: '${migration[id] ?? id}'`);
if (after !== before) writeFileSync(pagesUrl, after, 'utf8');
console.log(`tutoriel : ${before.split('levelId').length - 1} références balayées`);
console.log('références du tutoriel mises à jour ; ids de sauvegarde → ids finaux :');
for (const [o, n] of Object.entries(finalMigration)) if (o !== n) console.log(`  ${o} → ${n}`);
