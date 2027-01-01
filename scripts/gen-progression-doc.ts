// Régénère docs/progression.md à partir de la campagne vivante : en-têtes
// narratifs figés dans ce script, tableaux générés (ordre canonique réel,
// score, stratégies, séquence de tête avec pages du tutoriel).
// Lancement : npx vite-node scripts/gen-progression-doc.ts > docs/progression.md
import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/levels';
import { ID_MIGRATION } from '../src/levels/migration';
import { TUTORIAL_PAGES } from '../src/tutorial/pages';
import { complexityBreakdown, type Strategies } from '../src/game/progression';

const flags = (s: Strategies): string =>
  (s.series ? 'S' : '·') +
  (s.parallel ? 'P' : '·') +
  (s.mixed ? 'M' : '·') +
  (s.shortCircuit ? 'C' : '·') +
  (s.shunt ? 'D' : '·') +
  (s.multiBranch ? 'B' : '·');

const score = (n: number): string => String(n).replace('.', ',');

const firstCc = LEVELS.findIndex((l) => l.mayShortCircuit);
const provider = new Map<string, string[]>();
for (const p of TUTORIAL_PAGES) provider.set(p.levelId, [...(provider.get(p.levelId) ?? []), p.id]);
// Liste des niveaux pourvoyeurs avec leur nombre de pages (« l1 ×4, l2, … »),
// dans l'ordre des pages — cohérence vérifiée par tests/tutorial.test.ts.
const providerCounts = new Map<string, number>();
for (const p of TUTORIAL_PAGES)
  providerCounts.set(p.levelId, (providerCounts.get(p.levelId) ?? 0) + 1);
const providerList = [...providerCounts.entries()]
  .map(([id, n]) => (n > 1 ? `${id} ×${n}` : id))
  .join(', ');

// Notions introduites par les niveaux de tête (relire la séquence si les
// niveaux de tête bougent ; la table est vérifiée par tests/tutorial.test.ts).
const tete: Record<string, string> = {
  l1: 'circuit en boucle, pile, ampoule',
  l2: 'série (même courant partout)',
  l3: 'dérivation (branches indépendantes)',
  l4: 'interrupteur',
  l5: 'interrupteur général en série',
  l6: 'série à trois lampes',
  l7: 'interrupteur général en dérivation',
  l8: 'commande sélective sur une branche',
};

const out: string[] = [];
out.push(`# Progression de la campagne

Les ${LEVELS.length} niveaux sont ordonnés **par score de complexité croissant**
(plus de courbe « dents de scie » ni de crans volontaires ; à score égal, les
inventaires les plus légers d'abord, puis les niveaux historiques avant les
générés, puis la clé topologique). La campagne est **exhaustive en topologies** :
une pile, 1 à 4 lampes, 0 à 2 interrupteurs, toutes les combinaisons de montages
série et parallèle — y compris les courts-circuits commandés par un
interrupteur — sans deux niveaux de même comportement. Les circuits exclus
(doublons comportementaux, composants morts, courts-circuits permanents, ponts
non réductibles) sont justifiés par \`scripts/enum-topologies.ts\`. Deux
contraintes didactiques ont été **calibrées dans les poids** plutôt que par des
entorses au tri : la tête de campagne suit une séquence pédagogique imposée
(circuits élémentaires puis interrupteurs), et le **premier court-circuit**
n'arrive qu'après la maîtrise des montages simples (rang ${firstCc + 1} sur ${LEVELS.length}, « ${LEVELS[firstCc]!.title} »).
Une troisième règle, « **danger avant détournement** », est **elle aussi
calibrée dans les poids** : le surbonus « détournement subtil » (lampe
court-circuitée pendant que la pile reste saine — défaut invisible, rien ne
chauffe, contrairement au court-circuit qui s'annonce) place le premier
détournement (rang ${firstCc + 2}, « ${LEVELS[firstCc + 1]!.title} »)
immédiatement derrière le premier danger (rang ${firstCc + 1}). Le tri
canonique produit donc la séquence didactique **sans aucune entorse au score
croissant** ni réordonnancement après tri.

## Séquence didactique de tête (niveaux 1 → 8)

| # | Niveau | Notion introduite | Page de tutoriel |
| --- | --- | --- | --- |`);
for (let i = 0; i < 8; i++) {
  const l = LEVELS[i]!;
  out.push(
    `| ${i + 1} | ${l.id} ${l.title} | ${tete[l.id] ?? '—'} | ${(provider.get(l.id) ?? ['—']).join(' + ')} |`,
  );
}
out.push(`
Ces scores sont croissants (${score(complexityBreakdown(LEVELS[0]!).total)} → … → ${score(complexityBreakdown(LEVELS[7]!).total)}) : la séquence didactique **est** cohérente avec le score, aucune dérogation n'est nécessaire. Les pages du tutoriel sont débloquées par les niveaux pourvoyeurs (${providerList}) — le dernier rang ajouté, « lampe court-circuitée », par le premier niveau de détournement, juste après le premier danger.

## Le score de complexité

Formule unique dans \`src/game/progression.ts\` (\`complexityBreakdown\`),
partagée par l'histogramme de la fenêtre des niveaux et le script de
classement (\`npx vite-node scripts/score-levels.ts\`). Les poids figés dans
\`DEFAULT_SCORE_PARAMS\` sont le **produit d'une calibration** (recherche
aléatoire 600 k tirages + raffinement) qui satisfait la séquence de tête :
ne pas y toucher à la légère, les tests \`tests/progression.test.ts\` les
figent.

| Composante | Poids (coûts marginaux) | Détail |
| --- | --- | --- |
| Lampes | 3,5 · 5,5 · 17,5 · 27 | la 3ᵉ lampe est le vrai saut (topologies riches) ; au-delà +4/passant |
| Interrupteurs | 11,5 · 33,5 · 43,5 | chaque clé multiplie les états à explorer |
| Branches parallèles | 5,5 · 15 · 19 | rang cyclomatique − 1 : le vrai parallélisme |
| Série | +5,5 | paire forcée en série (netpoint de degré 2) |
| Mixte série + parallèle | +2,5 | les deux à la fois dans le même circuit |
| Commande sélective | +3 | une clé n'éteint qu'une lampe, les autres continuent |
| Détournement | +13,5 | fermer une clé éteint une lampe **sans** court-circuit de pile |
| Court-circuit possible | +50,5 + 0,5/état | le poids lourd : rien d'autre n'atteint ce palier |
| Économie de fils | × 1,5 | \`wireTarget\` (optimum du solveur de placement) |
| Indices | × 1 | longueur de l'accompagnement prévu |

Les **stratégies de câblage** sont détectées **par simulation** du solveur DC
sur les 2ⁿ combinaisons d'interrupteurs (n ≤ 2 sur la campagne générée),
jamais devinées des métadonnées. La commande sélective est ce qui distingue un
interrupteur général d'une clé perchée sur une seule branche — matériellement
identiques, pédagogiquement différents.

## Générer et ordonner la campagne

- énumération + filtrage : \`npx vite-node scripts/enum-topologies.ts\`
  (1 820 classes de circuits, ${LEVELS.length - 46} candidates saines et inédites retenues lors de l'intégration) ;
- génération des niveaux : \`npx vite-node scripts/gen-levels.ts --preview 6\` ;
- intégration + renumérotation + table de migration : \`npx vite-node scripts/integrate-levels.ts\` ;
- contrôle d'exhaustivité (0 candidat restant) : \`npx vite-node scripts/check-exhaustif.ts\`.

## La campagne (ordre canonique, score, stratégies)

Stratégies : S série · P parallèle · M mixte · C court-circuit ·
D détournement · B multi-branches (≥ 2 branches parallèles).

| # | Niveau | Score | Strat. |
| --- | --- | --- | --- |`);
LEVELS.forEach((l, i) => {
  const b = complexityBreakdown(l);
  out.push(`| ${i + 1} | ${l.id} ${l.title} | ${score(b.total)} | ${flags(b.strategies)} |`);
});
out.push('');
console.log(out.join('\n'));
void ID_MIGRATION;
void readFileSync;
