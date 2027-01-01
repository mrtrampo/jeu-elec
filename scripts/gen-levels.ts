// Générateur des niveaux « exhaustifs » : transforme chaque topologie candidate
// (scripts/enum-lib.ts, saine et à signature comportementale inédite) en un
// LevelDef complet — composants, câblage solution, titre, consigne et indices
// rédigés à partir de la SIMULATION réelle du circuit (le texte décrit donc ce
// que le joueur observera vraiment dans la boîte).
//
// Aperçu sans écrire :  npx vite-node scripts/gen-levels.ts [n]
// Intégration réelle :  npx vite-node scripts/integrate-levels.ts
import { LEVELS } from '../src/levels';
import { simulate } from '../src/game/solver';
import type { LevelDef } from '../src/game/types';
import {
  enumerateClasses,
  markCoverage,
  groupCandidates,
  coveredBehaviorSet,
  healthy,
  type ClassInfo,
} from './enum-lib';

// ---------------------------------------------------------------------------
// Arbre série-parallèle (les candidats sont tous réductibles SP, cf. healthy).
// ---------------------------------------------------------------------------
type Expr = { t: 'leaf'; id: string } | { t: 'ser'; xs: Expr[] } | { t: 'par'; xs: Expr[] };

interface WEdge {
  u: number;
  v: number;
  e: Expr;
  bat: boolean;
}

/** Racine de l'arbre SP entre les bornes de la pile (feuilles = ids composants). */
export function spTree(c: ClassInfo): Expr {
  const name = new Map<string, string>(); // « L1 » -> « LA » (id du LevelDef)
  const compIds = c.level.components.map((x) => x.id);
  let li = 0;
  let si = 0;
  const rawIds = c.edges.map((ed) => {
    if (ed.kind === 'battery') return 'B1';
    return ed.kind === 'lamp' ? `L${++li}` : `S${++si}`;
  });
  // components = [B1, puis un composant par arête non pile dans l'ordre d'edges]
  rawIds.forEach((r, i) => {
    if (r !== 'B1') name.set(r, compIds[i]!);
  });
  let es: WEdge[] = c.edges.map((ed, i) => ({
    u: ed.u,
    v: ed.v,
    e: { t: 'leaf', id: name.get(rawIds[i]!) ?? 'B1' },
    bat: ed.kind === 'battery',
  }));
  const alive = new Set(Array.from({ length: c.nodeCount }, (_, n) => n));
  let changed = true;
  while (changed) {
    changed = false;
    const byPair = new Map<string, WEdge[]>();
    for (const ed of es) {
      const k = ed.u < ed.v ? `${ed.u},${ed.v}` : `${ed.v},${ed.u}`;
      const l = byPair.get(k) ?? [];
      l.push(ed);
      byPair.set(k, l);
    }
    for (const l of byPair.values()) {
      if (l.length >= 2 && !l.some((x) => x.bat)) {
        es = es.filter((x) => !l.includes(x));
        es.push({
          u: l[0]!.u,
          v: l[0]!.v,
          e: {
            t: 'par',
            xs: flat(
              l.map((x) => x.e),
              'par',
            ),
          },
          bat: false,
        });
        changed = true;
        break;
      }
    }
    if (changed) continue;
    for (const n of alive) {
      if (n === 0 || n === 1) continue;
      const inc = es.filter((x) => x.u === n || x.v === n);
      if (inc.length === 2) {
        const a = inc[0]!;
        const b = inc[1]!;
        es = es.filter((x) => x !== a && x !== b);
        es.push({
          u: a.u === n ? a.v : a.u,
          v: b.u === n ? b.v : b.u,
          e: { t: 'ser', xs: flat([a.e, b.e], 'ser') },
          bat: a.bat || b.bat,
        });
        alive.delete(n);
        changed = true;
        break;
      }
    }
  }
  const rest = es.filter((x) => !x.bat);
  if (rest.length === 1) return rest[0]!.e;
  return {
    t: 'par',
    xs: flat(
      rest.map((x) => x.e),
      'par',
    ),
  };
}

/** Aplatit les nœuds du même type que le parent (série⊂série, dérivation⊂dérivation). */
function flat(xs: Expr[], kind: 'ser' | 'par'): Expr[] {
  const out: Expr[] = [];
  for (const x of xs) {
    if (x.t === kind) out.push(...flat(x.xs, kind));
    else out.push(x);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Phrases en français.
// ---------------------------------------------------------------------------
const LAMP_LABELS = ['A', 'B', 'C', 'D'];

function compName(level: LevelDef, id: string): string {
  const c = level.components.find((x) => x.id === id);
  if (!c) return id;
  if (c.kind === 'lamp') return `la lampe ${c.label ?? id}`;
  return `l’interrupteur ${id}`;
}

function joinFr(parts: string[]): string {
  if (parts.length === 1) return parts[0]!;
  return `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`;
}

/** Phrase du groupe, récursive : « A puis (B et C en dérivation) en série ». */
function phrase(level: LevelDef, x: Expr, depth: number): string {
  switch (x.t) {
    case 'leaf':
      return compName(level, x.id);
    case 'ser': {
      const s = x.xs.map((y) => phrase(level, y, depth + 1)).join(' puis ');
      return depth === 0 ? `${s} en série` : `(${s})`;
    }
    case 'par': {
      const s = `${joinFr(x.xs.map((y) => phrase(level, y, depth + 1)))} en dérivation`;
      return depth === 0 ? s : `(${s})`;
    }
  }
}

/** Structure complète du circuit en une phrase lisible. */
export function describeTopology(level: LevelDef, root: Expr): string {
  const branches = root.t === 'par' ? root.xs : [root];
  if (branches.length === 1) return `une seule boucle : ${phrase(level, branches[0]!, 0)}`;
  const parts = branches.map((b, i) => `${i + 1}) ${phrase(level, b, 0)}`);
  return `${branches.length} branches entre les bornes de la pile : ${parts.join(' ; ')}`;
}

// ---------------------------------------------------------------------------
// Description comportementale par simulation.
// ---------------------------------------------------------------------------
function brightnessWord(level: LevelDef, b: number): string {
  if (b >= 0.99) return 'brille à pleine lumière';
  if (b >= 0.5) return 'brille normalement';
  if (b >= 0.1) return 'brille faiblement';
  if (b > 0.01) return 'luit à peine';
  return 'reste éteinte';
}

/** Observations triées : « A brille à pleine lumière, B reste éteinte ». */
function observe(
  level: LevelDef,
  closed: Record<string, boolean>,
): { text: string; shorted: boolean } {
  const res = simulate(level, {
    closed,
    present: Object.fromEntries(level.components.map((c) => [c.id, true])),
  });
  const lamps = level.components.filter((c) => c.kind === 'lamp');
  const texts = lamps.map((l) => `${l.label} ${brightnessWord(level, res.brightness[l.id] ?? 0)}`);
  return { text: joinFr(texts), shorted: res.shortCircuit };
}

function closedMap(level: LevelDef, closedIds: string[]): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const c of level.components) if (c.kind === 'switch') out[c.id] = closedIds.includes(c.id);
  return out;
}

/** Effet du dévissage de chaque lampe (dans l'état initial), s'il est instructif. */
function unscrewSentences(level: LevelDef): string[] {
  const lamps = level.components.filter((c) => c.kind === 'lamp');
  const base = simulate(level, { closed: closedMap(level, []), present: lampStates(level, null) });
  const out: string[] = [];
  for (const l of lamps) {
    const res = simulate(level, { closed: closedMap(level, []), present: lampStates(level, l.id) });
    if (res.shortCircuit) continue;
    const changes = lamps
      .filter((o) => o.id !== l.id)
      .map((o) => {
        const d = Math.abs((res.brightness[o.id] ?? 0) - (base.brightness[o.id] ?? 0));
        return d > 0.05
          ? `${o.label} ${res.brightness[o.id]! < base.brightness[o.id]! ? 's’éteint ou faiblit' : 'brille davantage'}`
          : null;
      })
      .filter((x): x is string => x !== null);
    if (changes.length > 0) out.push(`Dévissez ${l.label} : ${joinFr(changes)}`);
    if (out.length >= 2) break;
  }
  return out;
}

function lampStates(level: LevelDef, removed: string | null): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const c of level.components) if (c.kind === 'lamp') out[c.id] = c.id !== removed;
  return out;
}

// ---------------------------------------------------------------------------
// Titre, consigne, indices.
// ---------------------------------------------------------------------------
const MOTIFS: Array<[keyof ClassInfo['strategies'], string]> = [
  ['shortCircuit', 'Court-circuit'],
  ['shunt', 'Détournement'],
  ['selective', 'Commandes séparées'],
  ['mixed', 'Étages'],
  ['parallel', 'Dérivation'],
  ['series', 'Série'],
  ['multiBranch', 'Multi-branches'],
];

export function buildTitle(c: ClassInfo): string {
  const motifs = MOTIFS.filter(([k]) => c.strategies[k])
    .map(([, fr]) => fr)
    .slice(0, 2);
  const inv = `${c.nL} lampe${c.nL > 1 ? 's' : ''}${c.mS ? `, ${c.mS} interrupteur${c.mS > 1 ? 's' : ''}` : ''}`;
  return `${joinFr(motifs.length ? motifs : ['Circuit'])} — ${inv}`;
}

export function buildPrompt(c: ClassInfo): string {
  const level = c.level;
  const sws = level.components.filter((x) => x.kind === 'switch').map((x) => x.id);
  const inv = `${c.nL} lampe${c.nL > 1 ? 's' : ''}${c.mS ? ` et ${c.mS} interrupteur${c.mS > 1 ? 's' : ''}` : ''}`;
  const parts: string[] = [`Dans cette boîte se cachent ${inv}`];
  const init = observe(level, closedMap(level, []));
  if (!sws.length) {
    parts.push(`${init.text.charAt(0).toUpperCase()}${init.text.slice(1)}`);
  } else if (sws.length === 1) {
    parts.push(`Interrupteur ouvert, ${init.text}`);
  } else {
    parts.push(`Interrupteurs ouverts, ${init.text}`);
  }
  for (const s of sws) {
    const obs = observe(level, closedMap(level, [s]));
    parts.push(
      obs.shorted
        ? `Fermez ${s} : court-circuit, la pile chauffe et tout s’éteint`
        : `Fermez ${s} : ${obs.text}`,
    );
  }
  if (sws.length === 2) {
    const both = observe(level, closedMap(level, sws));
    const base1 = observe(level, closedMap(level, [sws[0]!]));
    const base2 = observe(level, closedMap(level, [sws[1]!]));
    if (both.text !== base1.text || both.text !== base2.text || both.shorted) {
      parts.push(
        both.shorted
          ? `Fermez-les tous les deux : court-circuit, la pile chauffe et tout s’éteint`
          : `Fermez-les tous les deux : ${both.text}`,
      );
    }
  }
  const unscrew = unscrewSentences(level);
  if (unscrew.length) parts.push(`${unscrew[0]}`);
  let text = parts.map((p) => `${p.charAt(0).toUpperCase()}${p.slice(1)}.`).join(' ');
  text += ' Trace le schéma du circuit caché.';
  return text;
}

const LESSON: Array<[keyof ClassInfo['strategies'], string]> = [
  [
    'shortCircuit',
    'Attention : fermé, l’un des interrupteurs offre un chemin sans aucune lampe — la pile est court-circuitée et les lampes s’éteignent.',
  ],
  [
    'shunt',
    'Fermer un interrupteur peut détourner le courant d’une lampe : éteinte alors même que le courant passe, mais par un autre chemin.',
  ],
  [
    'selective',
    'Chaque interrupteur commande sa propre branche : les lampes s’allument et s’éteignent indépendamment.',
  ],
  [
    'mixed',
    'Ce circuit mélange les deux montages : des lampes se partagent un même chemin, d’autres suivent leur propre branche.',
  ],
  [
    'parallel',
    'Chaque lampe possède son propre chemin direct entre les bornes de la pile : ce sont des branches en dérivation.',
  ],
  [
    'series',
    'Le courant n’a qu’un seul chemin : toutes les lampes sont en série sur la même boucle.',
  ],
];

export function buildHints(c: ClassInfo): LevelDef['hints'] {
  const lesson = LESSON.find(([k]) => c.strategies[k])?.[1];
  const structure = describeTopology(c.level, spTree(c));
  const shortNote = c.strategies.shortCircuit
    ? ' Fermé en travers de la pile, l’interrupteur court-circuite tout le montage.'
    : '';
  return [
    {
      text: `${lesson ?? 'Observe bien chaque combinaison d’interrupteurs avant de tracer le schéma.'} Compare avec ce que tu observes dans la boîte.`,
    },
    {
      text: 'Voici un premier fil du câblage caché.',
      reveal: 'wire',
    },
    {
      text: `Câblage révélé : ${structure}.${shortNote}`,
      reveal: 'all',
    },
  ];
}

// ---------------------------------------------------------------------------
// Assemblage.
// ---------------------------------------------------------------------------
export interface NewLevel {
  candidate: ClassInfo;
  def: LevelDef;
}

/** Les 742 candidats sains, en LevelDef complets (hors id final et wireTarget). */
export function buildNewLevels(): NewLevel[] {
  const classes = enumerateClasses();
  markCoverage(classes, LEVELS);
  const cands = [...groupCandidates(classes, coveredBehaviorSet(classes), healthy).values()];
  const out: NewLevel[] = cands.map(({ rep }) => {
    const level = rep.level;
    const def: LevelDef = {
      id: level.id,
      title: buildTitle(rep),
      prompt: buildPrompt(rep),
      ...(rep.strategies.shortCircuit ? { mayShortCircuit: true } : {}),
      components: level.components,
      links: level.links,
      hints: buildHints(rep),
    };
    return { candidate: rep, def };
  });
  out.sort(
    (a, b) =>
      a.candidate.score - b.candidate.score || a.candidate.key.localeCompare(b.candidate.key),
  );
  // Contrôle structurel : l'arbre SP de chaque candidat doit contenir exactement
  // les composants non-pile du niveau (aucune feuille perdue ou inventée).
  for (const nl of out) {
    const leaves: string[] = [];
    const walk = (x: Expr): void => {
      if (x.t === 'leaf') leaves.push(x.id);
      else x.xs.forEach(walk);
    };
    walk(spTree(nl.candidate));
    const comps = nl.candidate.level.components
      .filter((c) => c.kind !== 'battery')
      .map((c) => c.id);
    const same = JSON.stringify([...leaves].sort()) === JSON.stringify([...comps].sort());
    if (!same)
      throw new Error(
        `arbre SP incohérent pour ${nl.candidate.key} : feuilles ${leaves.join(',')} vs ${comps.join(',')}`,
      );
  }
  // Les familles « en série » ou « en dérivation » comptent des dizaines de
  // membres de titre identique : numéroter les variantes (ordre = tri).
  const seen = new Map<string, number>();
  for (const nl of out) {
    const n = (seen.get(nl.def.title) ?? 0) + 1;
    seen.set(nl.def.title, n);
    if (n > 1) nl.def.title = `${nl.def.title} (${n > 2 ? `variante ${n}` : 'bis'})`;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Aperçu en mode script : npx vite-node scripts/gen-levels.ts [n]
// (vite-node ne laisse dans process.argv que les arguments situés après « -- »,
// cf. scripts/compute-wire-targets.ts)
// ---------------------------------------------------------------------------
if (process.argv.includes('--preview') || process.env['GEN_LEVELS_PREVIEW']) {
  const rest = process.argv.slice(process.argv.indexOf('--preview') + 1);
  const n = Number(rest[0] ?? process.env['GEN_LEVELS_PREVIEW'] ?? 3);
  const levels = buildNewLevels();
  console.log(`${levels.length} niveaux candidats.\n`);
  const tailIdx = process.argv.indexOf('--tail');
  const samples = levels.slice(0, n);
  if (tailIdx >= 0) samples.push(...levels.slice(-Number(process.argv[tailIdx + 1] ?? 2)));
  for (const { candidate, def } of samples) {
    console.log(
      `── ${candidate.nL}L${candidate.mS}S  score ${candidate.score.toFixed(1)}  ${candidate.key}`,
    );
    console.log(`titre : ${def.title}`);
    console.log(`consigne : ${def.prompt}`);
    console.log(`indice 1 : ${def.hints[0]!.text}`);
    console.log(`révélé : ${def.hints[2]!.text}\n`);
  }
}
