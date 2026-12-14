# Progression de la campagne

Les 46 niveaux sont ordonnés **strictement par score de complexité croissant**
(plus de courbe « dents de scie » ni de crans volontaires). Deux contraintes
didactiques ont été **calibrées dans les poids** plutôt que par des entorses au
tri : la tête de campagne suit une séquence pédagogique imposée (circuits
 élémentaires puis interrupteurs), et le **premier court-circuit tombe pile au
milieu** (rang 23 sur 46).

## Séquence didactique de tête (niveaux 1 → 7)

| # | Niveau | Notion introduite | Page de tutoriel |
| --- | --- | --- | --- |
| 1 | l1 La lampe éternelle | circuit en boucle, pile, ampoule | circuit + pile + ampoule |
| 2 | l2 À la suite | série (même courant partout) | série |
| 3 | l3 Deux routes indépendantes | dérivation (branches indépendantes) | dérivation |
| 4 | l4 La première lampe | interrupteur | interrupteur |
| 5 | l5 Les jumelles | interrupteur général en série | — |
| 6 | l6 En dérivation | interrupteur général en dérivation | — |
| 7 | l7 Un interrupteur, une lampe | commande sélective sur une branche | — |

Ces scores sont strictement croissants (15 → 20,5 → 23,5 → 26,5 → 29 → 43 →
46) : la séquence didactique **est** cohérente avec le score, aucune
dérogation n'est nécessaire.

## Le score de complexité

Formule unique dans `src/game/progression.ts` (`complexityBreakdown`),
partagée par l'histogramme de la fenêtre des niveaux et le script de
classement (`npx vite-node scripts/score-levels.ts`). Les poids figés dans
`DEFAULT_SCORE_PARAMS` sont le **produit d'une calibration** (recherche
aléatoire 600 k tirages + raffinement) qui satisfait simultanément la séquence
de tête et le positionnement du court-circuit au milieu : ne pas y toucher à
la légère, les tests `tests/progression.test.ts` les figent.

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
| Économie de fils | × 1,5 | `wireTarget` (optimum du solveur de placement) |
| Indices | × 1 | longueur de l'accompagnement prévu |

Les **stratégies de câblage** sont détectées **par simulation** du solveur DC
sur les 2ⁿ combinaisons d'interrupteurs (n ≤ 3 sur la collection), jamais
devinées des métadonnées. La commande sélective est ce qui distingue un
interrupteur général d'une clé perchée sur une seule branche — matériellement
identiques, pédagogiquement différents.

## La campagne (ordre canonique, score, stratégies)

Stratégies : S série · P parallèle · M mixte · C court-circuit ·
D détournement · B multi-branches (≥ 2 branches parallèles).

| # | Niveau | Score | Strat. |
| --- | --- | --- | --- |
| 1 | l1 La lampe éternelle | 15 | S |
| 2 | l2 À la suite | 20,5 | S |
| 3 | l3 Deux routes indépendantes | 23,5 | P |
| 4 | l4 La première lampe | 26,5 | S |
| 5 | l5 Les jumelles | 29 | S |
| 6 | l6 En dérivation | 43 | S P M |
| 7 | l7 Un interrupteur, une lampe | 46 | S P M |
| 8 | l8 Deux fois une | 49 | S P M |
| 9 | l9 La lampe de tête | 49 | S P M |
| 10 | l10 Trois en chaîne | 49,5 | S |
| 11 | l11 Les deux interrupteurs | 57 | S |
| 12 | l12 La sentinelle | 57,5 | S P M |
| 13 | l13 Le triplett | 59 | P B |
| 14 | l14 Cache-cache | 59,5 | S P M D |
| 15 | l15 Chef et adjointe | 60,5 | S P M |
| 16 | l16 Double sécurité | 65,5 | S |
| 17 | l17 Le détour | 74 | S P M D |
| 18 | l18 Deux duos | 76 | S P M |
| 19 | l19 La branche dans la branche | 76 | S P M |
| 20 | l20 L'interrupteur général | 78,5 | S P M B |
| 21 | l21 Commandes séparées | 79,5 | S P M |
| 22 | l22 Général et spécialiste | 79,5 | S P M |
| 23 | l23 Le premier danger | 80,5 | P C |
| 24 | l24 La veilleuse | 81,5 | S P M B |
| 25 | l25 Deux paires | 86 | P B |
| 26 | l26 Le chef d'orchestre | 87,5 | S P M |
| 27 | l27 Le labyrinthe | 90,5 | S P M |
| 28 | l28 L'autoroute | 92 | S P M D B |
| 29 | l29 Le tandem à deux clés | 92,5 | S P M |
| 30 | l30 Deux montages secrets | 94 | S P M |
| 31 | l31 Poste de contrôle | 94,5 | P B |
| 32 | l32 Étage et bureau | 97 | S P M |
| 33 | l33 La pyramide | 102,5 | S P M B |
| 34 | l34 Triple verrou | 103,5 | S |
| 35 | l35 Le quatuor | 108 | P B |
| 36 | l36 Une libre, deux commandées | 115 | S P M B |
| 37 | l37 Le danger | 122,5 | S P M C |
| 38 | l38 Deux ponts | 125,5 | S P M D B |
| 39 | l39 La forteresse | 127 | S P M D B |
| 40 | l40 Quatuor commandé | 127,5 | S P M B |
| 41 | l41 La double ruse | 131,5 | S P M D B |
| 42 | l42 Le moulin | 148 | S P M B |
| 43 | l43 La planche de trois | 164,5 | S P M B |
| 44 | l44 Cascade | 179 | S P M D B |
| 45 | l45 Le grand tableau | 215 | S P M B |
| 46 | l46 Le défi final | 224 | S P M D B |

## Invariants de conception

- Le tri croissant du score est la **règle unique** ; il n'y a plus de
  dérogation. Les rares égalités (l8 = l9, l18 = l19, l21 = l22) départagées
  par id numérique, `tests/progression.test.ts` vérifie la monotonie.
- La tête 1 → 7 suit la séquence didactique (tableau ci-dessus) et reste
  strictement croissante en score — vérifié par `tests/tutorial.test.ts` pour
  le lien avec les pages de tutoriel.
- Le **premier court-circuit** est l23 « Le premier danger » (pile + lampe +
  interrupteur en pont), au **milieu** de la campagne (rang 23/46) ; le second
  (l37 « Le danger », deux états de court-circuit) n'arrive qu'ensuite. Ce
  sont les deux seuls niveaux avec l'indicateur `shortCircuit`
  (`SHORT_CIRCUIT_LEVELS` des tests).
- Les notions du tutoriel sont introduites **au niveau où elles deviennent
  nécessaires** : les pages se débloquent en réussissant leur niveau pourvoyeur
  (l1 × 3, l2, l3, l4, l23) — voir `docs/concept.md`, section Tutoriel.

## Reclassement et renumérotation

L'ordre **est** la numérotation : `LEVELS[i].id === « l(i+1) »` (test de
collection). Déplacer un niveau implique de renuméroter fichiers JSON, champ
`id`, fixture `tests/fixtures/wire-targets.json`, références nommées des tests
(`SHORT_CIRCUIT_LEVELS`, jeux de niveaux des tests solveur/graphe) et les
`levelId` des pages de tutoriel (`src/tutorial/pages.ts`). La progression du
joueur en `localStorage` est indexée par ids : un reclassement décale les
sauvegardes existantes (acceptable entre versions).
