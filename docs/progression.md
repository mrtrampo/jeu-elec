# Progression de la campagne

Les 44 niveaux sont ordonnés en **courbe « dents de scie »** : chaque cran
thématique monte en difficulté puis on retombe d'un cran pour introduire le
concept suivant sur des niveaux courts. La tendance de fond reste montante, et
le dernier cran (les « boss ») termine la campagne en apothéose.

## Le score de complexité

Formule unique dans `src/game/progression.ts` (`complexityBreakdown`),
partagée par l'histogramme de la fenêtre des niveaux et le script de
classement (`npx vite-node scripts/score-levels.ts`). Le score additionne :

| Composante | Poids | Détail |
| --- | --- | --- |
| Lampes | × 3 | charge de câblage et de raisonnement |
| Interrupteurs | × 6 | chaque clé multiplie les états à explorer |
| Branches parallèles | × 8 | rang cyclomatique − 1 : le vrai parallélisme |
| **Stratégies** | voir ci-dessous | la difficulté **pédagogique**, pas seulement matérielle |
| Économie de fils | × 0,5 | `wireTarget` (optimum du solveur de placement) |
| Indices | × 2 | longueur de l'accompagnement prévu |

Les **stratégies de câblage** sont détectées **par simulation** du solveur DC
sur les 2ⁿ combinaisons d'interrupteurs (n ≤ 3 sur la collection), jamais
devinées des métadonnées :

- **série** (+4) : une paire de composants forcée en série (netpoint de degré 2) ;
- **mixte série + parallèle** (+10) : les deux à la fois dans le même circuit ;
- **court-circuit possible** (+10) : un état des clés fait débiter la pile au-delà du seuil ;
- **détournement** (+10) : fermer une clé éteint une lampe qui brillait **sans**
  court-circuit de pile (le courant est dévié, le circuit continue de tourner) ;
- **4 lampes et plus** (+5) : topologies riches.

Rien de tout cela ne se lit dans un compteur de composants : un niveau « Le
détour » (3 lampes, 1 clé) est structurellement modeste mais exige de
comprendre qu'un fil fermé peut *éteindre* — le score le rend enfin.

## La campagne (ordre canonique, score, stratégies)

Stratégies : S série · P parallèle · M mixte · C court-circuit ·
D détournement · B multi-branches (≥ 2 branches parallèles).

| # | Niveau | Score | Strat. | Cran |
| --- | --- | --- | --- | --- |
| 1 | l1 La première lampe | 20 | S | 1. Série |
| 2 | l2 La lampe éternelle | 14 | S | 1. Série (respiration) |
| 3 | l3 Les jumelles | 22 | S | 1. Série |
| 4 | l4 Deux routes indépendantes | 22 | P | 2. Parallèle (amorçage) |
| 5 | l5 Les deux interrupteurs | 25 | S | 1. Série (rappel) |
| 6 | l6 Trois en chaîne | 26 | S | 1. Série |
| 7 | l7 Double sécurité | 29 | S | 1. Série |
| 8 | l8 Triple verrou | 32 | S | 1. Série |
| 9 | l9 Le triplett | 34 | P B | 2. Parallèle |
| 10 | l10 Deux fois une | 39 | S P M | 3. Mixte |
| 11 | l11 La lampe de tête | 39 | S P M | 3. Mixte |
| 12 | l12 Un interrupteur, une lampe | 42 | S P M | 2. Parallèle |
| 13 | l13 Deux paires | 42 | P B | 2. Parallèle |
| 14 | l14 En dérivation | 42 | S P M | 2. Parallèle (rappel) |
| 15 | l15 La sentinelle | 44 | S P M | 3. Mixte |
| 16 | l16 Chef et adjointe | 45 | S P M | 3. Mixte |
| 17 | l17 Deux duos | 47 | S P M | 3. Mixte |
| 18 | l18 La branche dans la branche | 47 | S P M | 3. Mixte |
| 19 | l19 Poste de contrôle | 47 | P B | 3. Mixte |
| 20 | l20 Commandes séparées | 48 | S P M | 2. Parallèle (rappel) |
| 21 | l21 Général et spécialiste | 48 | S P M | 5. Imbriqués |
| 22 | l22 Deux montages secrets | 50 | S P M | 5. Imbriqués |
| 23 | l23 Le tandem à deux clés | 50,5 | S P M | 5. Imbriqués |
| 24 | l24 Étage et bureau | 51 | S P M | 5. Imbriqués |
| 25 | l25 Le quatuor | 51 | P B | 6. Quatre lampes |
| 26 | l26 Cache-cache | 52 | S P M D | 4. Danger (amorçage) |
| 27 | l27 Le chef d'orchestre | 53 | S P M | 5. Imbriqués |
| 28 | l28 Le labyrinthe | 53 | S P M | 5. Imbriqués |
| 29 | l29 L'interrupteur général | 54 | S P M B | 2. Parallèle (rappel) |
| 30 | l30 Le détour | 54 | S P M D | 4. Danger |
| 31 | l31 La veilleuse | 54 | S P M B | 5. Imbriqués |
| 32 | l32 Le danger | 55 | S P M C | 4. Danger (leçon) |
| 33 | l33 Une libre, deux commandées | 60 | S P M B | 5. Imbriqués |
| 34 | l34 La pyramide | 61 | S P M B | 6. Quatre lampes |
| 35 | l35 L'autoroute | 64 | S P M D B | 7. Courts-circuits avancés |
| 36 | l36 La planche de trois | 68 | S P M B | 8. Boss |
| 37 | l37 Deux ponts | 69 | S P M D B | 7. Courts-circuits avancés |
| 38 | l38 La forteresse | 69,5 | S P M D B | 6. Quatre lampes (rappel) |
| 39 | l39 Le moulin | 70 | S P M B | 6. Quatre lampes |
| 40 | l40 Quatuor commandé | 71 | S P M B | 6. Quatre lampes |
| 41 | l41 La double ruse | 71 | S P M D B | 7. Courts-circuits avancés |
| 42 | l42 Le grand tableau | 85,5 | S P M B | 8. Boss |
| 43 | l43 Cascade | 87,5 | S P M D B | 8. Boss |
| 44 | l44 Le défi final | 94 | S P M D B | 8. Boss |

## Invariants de conception

- `l1` « La première lampe » ouvre toujours la campagne ; `l44` « Le défi
  final » la clôt (malgré des scores voisins, l1 > l2 : on apprend le geste
  complet avant de le répéter).
- Le tri croissant du score est la **règle** ; les seules dérogations sont
  l1 en position 1 et l44 en position 44.
- Chaque dent commence par un niveau **plus simple que la fin de la
  précédente** (respiration + concept neuf) : chutes aux rangs 2, 4, 12, 20,
  26 et 38 — par ex. l26 « Cache-cache » ramène 3 lampes et 1 clé avant
  d'affronter le détournement, l38 « La forteresse » respire avant les boss.
- Les concepts neufs sont **amorcés** avant d'être enseignés : dérivation dès
  l4 (sans interrupteur), extinction par clé dès l26, avant la leçon
  explicite du court-circuit en l32.
- Les suites de niveaux d'un même concept restent voisines (pas de zigzag
  conceptuel) : les rappels (columella « rappel ») sont courts et bas en score.

## Reclassement et renumérotation

L'ordre **est** la numérotation : `LEVELS[i].id === « l(i+1) »` (test de
collection). Déplacer un niveau implique de renuméroter fichiers JSON, champ
`id`, fixture `tests/fixtures/wire-targets.json` et les références nommées des
tests (`SHORT_CIRCUIT_LEVELS`, jeux de niveaux des tests solveur/graphe). La
progression du joueur en `localStorage` est indexée par ids : un reclassement
décale les sauvegardes existantes (acceptable entre versions).
