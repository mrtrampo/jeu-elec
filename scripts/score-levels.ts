/**
 * Scorabilité des niveaux : métriques objectives + score de difficulté.
 *
 * Utilisé pour classer la campagne en courbe « dents de scie » (voir
 * docs/progression.md). Sortie : tableau trié par score, à consulter avant
 * d'ajouter ou déplacer un niveau.
 *
 * Lancement : npx vite-node scripts/score-levels.ts
 */
import { LEVELS } from '../src/levels';
import { parseTerminal } from '../src/game/types';
import type { LevelDef } from '../src/game/types';

interface Metrics {
  id: string;
  title: string;
  lamps: number;
  switches: number;
  links: number;
  /** Rang cyclmatique du graphe composants↔netpoints : 1 = série, +1 par branche. */
  loops: number;
  /** Branches excédentaires (vrai parallélisme). */
  parallel: number;
  states: number;
  hints: number;
  wire: number;
  score: number;
}

/** Graphe « composants ↔ netpoints » : un nœud par composant et par groupe de bornes reliées. */
function nodeGraph(level: LevelDef) {
  // union-find des bornes reliées par les liens
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let cur = x;
    while (parent.get(cur) !== cur) {
      const nxt = parent.get(cur)!;
      parent.set(cur, r);
      cur = nxt;
    }
    return r;
  };
  const union = (a: string, b: string): void => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const [a, b] of level.links) {
    const ta = parseTerminal(a);
    const tb = parseTerminal(b);
    union(`${ta.id}.${ta.terminal}`, `${tb.id}.${tb.terminal}`);
  }
  // nœuds : composants + netpoints (groupes de bornes)
  const compNodes = level.components.map((c) => `#${c.id}`);
  const netOf = new Map<string, string>();
  for (const c of level.components)
    for (const t of c.terms) {
      const r = find(`${c.id}.${t}`);
      netOf.set(`${c.id}.${t}`, `@${r}`);
    }
  const netNodes = [...new Set([...netOf.values()])];
  let edgeCount = 0;
  const seenEdges = new Set<string>();
  for (const c of level.components)
    for (const t of c.terms) {
      const k = `#${c.id}|${netOf.get(`${c.id}.${t}`)!}`;
      if (seenEdges.has(k)) continue; // borne reliée à plusieurs liens : même arête
      seenEdges.add(k);
      edgeCount++;
    }
  return { nodes: compNodes.length + netNodes.length, edges: edgeCount };
}

function metricsOf(level: LevelDef): Metrics {
  const lamps = level.components.filter((c) => c.kind === 'lamp').length;
  const switches = level.components.filter((c) => c.kind === 'switch').length;
  const g = nodeGraph(level);
  const loops = g.edges - g.nodes + 1; // 1 = boucle série unique ; +1 par branche parallèle
  const branches = Math.max(0, loops - 1); // branches excédentaires (vrai parallélisme)
  const hints = level.hints.length;
  const wire = level.wireTarget ?? 0;
  const score =
    lamps * 3 +
    switches * 6 +
    branches * 8 +
    wire * 0.5 +
    hints * 2 +
    (lamps >= 4 ? 5 : 0);
  return {
    id: level.id,
    title: level.title,
    lamps,
    switches,
    links: level.links.length,
    loops,
    parallel: branches,
    states: 2 ** switches,
    hints,
    wire,
    score: Math.round(score * 10) / 10,
  };
}

const rows = LEVELS.map(metricsOf).sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));
const fmt = (v: number | string): string => String(v).padStart(String(v).length < 2 ? 2 : 0);
console.log('id   L S liens bouc paral états indc  fil  score  titre');
for (const r of rows) {
  console.log(
    `${r.id.padEnd(4)} ${fmt(r.lamps)} ${fmt(r.switches)} ${fmt(r.links)}   ${fmt(r.loops)}    ${fmt(r.parallel)}` +
      ` ${String(r.states).padStart(5)} ${String(r.hints).padStart(4)} ${String(r.wire).padStart(4)}` +
      ` ${String(r.score).padStart(6)}  ${r.title}`,
  );
}
