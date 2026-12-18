# Progression de la campagne

Les 788 niveaux sont ordonnés **par score de complexité croissant**
(plus de courbe « dents de scie » ni de crans volontaires ; à score égal, les
inventaires les plus légers d'abord, puis les niveaux historiques avant les
générés, puis la clé topologique). La campagne est **exhaustive en topologies** :
une pile, 1 à 4 lampes, 0 à 2 interrupteurs, toutes les combinaisons de montages
série et parallèle — y compris les courts-circuits commandés par un
interrupteur — sans deux niveaux de même comportement. Les circuits exclus
(doublons comportementaux, composants morts, courts-circuits permanents, ponts
non réductibles) sont justifiés par `scripts/enum-topologies.ts`. Deux
contraintes didactiques ont été **calibrées dans les poids** plutôt que par des
entorses au tri : la tête de campagne suit une séquence pédagogique imposée
(circuits élémentaires puis interrupteurs), et le **premier court-circuit**
n'arrive qu'après la maîtrise des montages simples (rang 45 sur 788, « Le premier danger »).

## Séquence didactique de tête (niveaux 1 → 8)

| # | Niveau | Notion introduite | Page de tutoriel |
| --- | --- | --- | --- |
| 1 | l1 La lampe éternelle | circuit en boucle, pile, ampoule | interface + circuit + pile + lampe |
| 2 | l2 À la suite | série (même courant partout) | serie |
| 3 | l3 Deux routes indépendantes | dérivation (branches indépendantes) | derivation |
| 4 | l4 La première lampe | interrupteur | interrupteur |
| 5 | l5 Les jumelles | interrupteur général en série | — |
| 6 | l6 Série — 3 lampes | série à trois lampes | — |
| 7 | l7 En dérivation | interrupteur général en dérivation | — |
| 8 | l8 Un interrupteur, une lampe | commande sélective sur une branche | — |

Ces scores sont croissants (15 → … → 46) : la séquence didactique **est** cohérente avec le score, aucune dérogation n'est nécessaire. Les pages du tutoriel sont débloquées par les niveaux pourvoyeurs (l1 ×4, l2, l3, l4, l45).

## Le score de complexité

Formule unique dans `src/game/progression.ts` (`complexityBreakdown`),
partagée par l'histogramme de la fenêtre des niveaux et le script de
classement (`npx vite-node scripts/score-levels.ts`). Les poids figés dans
`DEFAULT_SCORE_PARAMS` sont le **produit d'une calibration** (recherche
aléatoire 600 k tirages + raffinement) qui satisfait la séquence de tête :
ne pas y toucher à la légère, les tests `tests/progression.test.ts` les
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
| Économie de fils | × 1,5 | `wireTarget` (optimum du solveur de placement) |
| Indices | × 1 | longueur de l'accompagnement prévu |

Les **stratégies de câblage** sont détectées **par simulation** du solveur DC
sur les 2ⁿ combinaisons d'interrupteurs (n ≤ 2 sur la campagne générée),
jamais devinées des métadonnées. La commande sélective est ce qui distingue un
interrupteur général d'une clé perchée sur une seule branche — matériellement
identiques, pédagogiquement différents.

## Générer et ordonner la campagne

- énumération + filtrage : `npx vite-node scripts/enum-topologies.ts`
  (1 820 classes de circuits, 742 candidates saines et inédites retenues lors de l'intégration) ;
- génération des niveaux : `npx vite-node scripts/gen-levels.ts --preview 6` ;
- intégration + renumérotation + table de migration : `npx vite-node scripts/integrate-levels.ts` ;
- contrôle d'exhaustivité (0 candidat restant) : `npx vite-node scripts/check-exhaustif.ts`.

## La campagne (ordre canonique, score, stratégies)

Stratégies : S série · P parallèle · M mixte · C court-circuit ·
D détournement · B multi-branches (≥ 2 branches parallèles).

| # | Niveau | Score | Strat. |
| --- | --- | --- | --- |
| 1 | l1 La lampe éternelle | 15 | S····· |
| 2 | l2 À la suite | 20,5 | S····· |
| 3 | l3 Deux routes indépendantes | 23,5 | ·P···· |
| 4 | l4 La première lampe | 26,5 | S····· |
| 5 | l5 Les jumelles | 29 | S····· |
| 6 | l6 Série — 3 lampes | 35 | S····· |
| 7 | l7 En dérivation | 43 | SPM··· |
| 8 | l8 Un interrupteur, une lampe | 46 | SPM··· |
| 9 | l9 Deux fois une | 49 | SPM··· |
| 10 | l10 La lampe de tête | 49 | SPM··· |
| 11 | l11 Trois en chaîne | 49,5 | S····· |
| 12 | l12 Étages et Dérivation — 3 lampes, 1 interrupteur | 54,5 | SPM··· |
| 13 | l13 Étages et Dérivation — 3 lampes, 1 interrupteur (bis) | 54,5 | SPM··· |
| 14 | l14 Les deux interrupteurs | 57 | S····· |
| 15 | l15 La sentinelle | 57,5 | SPM··· |
| 16 | l16 Commandes séparées et Étages — 3 lampes, 1 interrupteur | 57,5 | SPM··· |
| 17 | l17 Commandes séparées et Étages — 3 lampes, 1 interrupteur (bis) | 57,5 | SPM··· |
| 18 | l18 Le triplett | 59 | ·P···B |
| 19 | l19 Cache-cache | 59,5 | SPM·D· |
| 20 | l20 Chef et adjointe | 60,5 | SPM··· |
| 21 | l21 Dérivation et Multi-branches — 3 lampes, 1 interrupteur | 61,5 | ·P···B |
| 22 | l22 Série — 4 lampes | 62 | S····· |
| 23 | l23 Étages et Dérivation — 1 lampe, 2 interrupteurs | 65 | SPM··· |
| 24 | l24 Double sécurité | 65,5 | S····· |
| 25 | l25 Détournement et Étages — 3 lampes, 1 interrupteur | 68 | SPM·D· |
| 26 | l26 Étages et Dérivation — 4 lampes | 70 | SPM··· |
| 27 | l27 Étages et Dérivation — 4 lampes (bis) | 70 | SPM··· |
| 28 | l28 Étages et Dérivation — 4 lampes (variante 3) | 70 | SPM··· |
| 29 | l29 Étages et Dérivation — 2 lampes, 2 interrupteurs | 70,5 | SPM··· |
| 30 | l30 Étages et Dérivation — 2 lampes, 2 interrupteurs (bis) | 70,5 | SPM··· |
| 31 | l31 Détournement et Commandes séparées — 3 lampes, 1 interrupteur | 71 | SPM·D· |
| 32 | l32 Commandes séparées et Étages — 2 lampes, 2 interrupteurs | 73,5 | SPM··· |
| 33 | l33 Série — 4 lampes, 1 interrupteur | 73,5 | S····· |
| 34 | l34 Le détour | 74 | SPM·D· |
| 35 | l35 Deux duos | 76 | SPM··· |
| 36 | l36 La branche dans la branche | 76 | SPM··· |
| 37 | l37 Dérivation et Multi-branches — 4 lampes | 77 | ·P···B |
| 38 | l38 Dérivation et Multi-branches — 2 lampes, 2 interrupteurs | 77,5 | ·P···B |
| 39 | l39 Détournement et Commandes séparées — 3 lampes, 1 interrupteur (bis) | 78 | ·P··DB |
| 40 | l40 Détournement et Commandes séparées — 3 lampes, 1 interrupteur (variante 3) | 78 | ·P··DB |
| 41 | l41 L’interrupteur général | 78,5 | SPM··B |
| 42 | l42 Commandes séparées | 79,5 | SPM··· |
| 43 | l43 Général et spécialiste | 79,5 | SPM··· |
| 44 | l44 Série — 3 lampes, 2 interrupteurs | 80 | S····· |
| 45 | l45 Le premier danger | 80,5 | ·P·C·· |
| 46 | l46 Commandes séparées et Dérivation — 2 lampes, 2 interrupteurs | 80,5 | ·P···B |
| 47 | l47 La veilleuse | 81,5 | SPM··B |
| 48 | l48 Étages et Dérivation — 4 lampes, 1 interrupteur | 81,5 | SPM··· |
| 49 | l49 Étages et Dérivation — 4 lampes, 1 interrupteur (bis) | 81,5 | SPM··· |
| 50 | l50 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 3) | 81,5 | SPM··· |
| 51 | l51 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 4) | 81,5 | SPM··· |
| 52 | l52 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 5) | 81,5 | SPM··· |
| 53 | l53 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 6) | 81,5 | SPM··· |
| 54 | l54 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 7) | 81,5 | SPM··· |
| 55 | l55 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 8) | 81,5 | SPM··· |
| 56 | l56 Commandes séparées et Étages — 4 lampes, 1 interrupteur | 84,5 | SPM··· |
| 57 | l57 Commandes séparées et Étages — 4 lampes, 1 interrupteur (bis) | 84,5 | SPM··· |
| 58 | l58 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 3) | 84,5 | SPM··· |
| 59 | l59 Étages et Dérivation — 4 lampes (variante 4) | 85 | SPM··B |
| 60 | l60 Étages et Dérivation — 4 lampes (variante 5) | 85 | SPM··B |
| 61 | l61 Deux paires | 86 | ·P···B |
| 62 | l62 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs | 87 | SPM·D· |
| 63 | l63 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (bis) | 87 | SPM·D· |
| 64 | l64 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 3) | 87 | SPM·D· |
| 65 | l65 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 4) | 87 | SPM·D· |
| 66 | l66 Le chef d’orchestre | 87,5 | SPM··· |
| 67 | l67 Court-circuit et Étages — 2 lampes, 1 interrupteur | 88 | SPMC·· |
| 68 | l68 Étages et Dérivation — 3 lampes, 2 interrupteurs | 88 | SPM··· |
| 69 | l69 Étages et Dérivation — 3 lampes, 2 interrupteurs (bis) | 88 | SPM··· |
| 70 | l70 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 3) | 88 | SPM··· |
| 71 | l71 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 4) | 88 | SPM··· |
| 72 | l72 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 5) | 88 | SPM··· |
| 73 | l73 Dérivation et Multi-branches — 4 lampes, 1 interrupteur | 88,5 | ·P···B |
| 74 | l74 Le labyrinthe | 90,5 | SPM··· |
| 75 | l75 Commandes séparées et Étages — 3 lampes, 2 interrupteurs | 91 | SPM··· |
| 76 | l76 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (bis) | 91 | SPM··· |
| 77 | l77 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 3) | 91 | SPM··· |
| 78 | l78 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 4) | 91 | SPM··· |
| 79 | l79 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 5) | 91 | SPM··· |
| 80 | l80 L’autoroute | 92 | SPM·DB |
| 81 | l81 Le tandem à deux clés | 92,5 | SPM··· |
| 82 | l82 Deux montages secrets | 94 | SPM··· |
| 83 | l83 Poste de contrôle | 94,5 | ·P···B |
| 84 | l84 Court-circuit et Dérivation — 2 lampes, 1 interrupteur | 95 | ·P·C·B |
| 85 | l85 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs | 95 | ·P···B |
| 86 | l86 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (bis) | 95 | ·P···B |
| 87 | l87 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 3) | 95 | ·P···B |
| 88 | l88 Détournement et Étages — 4 lampes, 1 interrupteur | 95 | SPM·D· |
| 89 | l89 Détournement et Étages — 4 lampes, 1 interrupteur (bis) | 95 | SPM·D· |
| 90 | l90 Détournement et Étages — 4 lampes, 1 interrupteur (variante 3) | 95 | SPM·D· |
| 91 | l91 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 9) | 96,5 | SPM··B |
| 92 | l92 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 10) | 96,5 | SPM··B |
| 93 | l93 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 11) | 96,5 | SPM··B |
| 94 | l94 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 12) | 96,5 | SPM··B |
| 95 | l95 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 13) | 96,5 | SPM··B |
| 96 | l96 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 14) | 96,5 | SPM··B |
| 97 | l97 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 15) | 96,5 | SPM··B |
| 98 | l98 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 16) | 96,5 | SPM··B |
| 99 | l99 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 17) | 96,5 | SPM··B |
| 100 | l100 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 18) | 96,5 | SPM··B |
| 101 | l101 Étage et bureau | 97 | SPM··· |
| 102 | l102 Détournement et Commandes séparées — 4 lampes, 1 interrupteur | 98 | SPM·D· |
| 103 | l103 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (bis) | 98 | SPM·D· |
| 104 | l104 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 4) | 99,5 | SPM··B |
| 105 | l105 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 5) | 99,5 | SPM··B |
| 106 | l106 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 6) | 99,5 | SPM··B |
| 107 | l107 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 7) | 99,5 | SPM··B |
| 108 | l108 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 8) | 99,5 | SPM··B |
| 109 | l109 Détournement et Étages — 3 lampes, 2 interrupteurs | 101,5 | SPM·D· |
| 110 | l110 Détournement et Étages — 3 lampes, 2 interrupteurs (bis) | 101,5 | SPM·D· |
| 111 | l111 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 3) | 101,5 | SPM·D· |
| 112 | l112 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 4) | 101,5 | SPM·D· |
| 113 | l113 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 5) | 102 | SPM·DB |
| 114 | l114 La pyramide | 102,5 | SPM··B |
| 115 | l115 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 6) | 103 | SPM··B |
| 116 | l116 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 7) | 103 | SPM··B |
| 117 | l117 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 8) | 103 | SPM··B |
| 118 | l118 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 9) | 103 | SPM··B |
| 119 | l119 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 10) | 103 | SPM··B |
| 120 | l120 Triple verrou | 103,5 | S····· |
| 121 | l121 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs | 104,5 | SPM·D· |
| 122 | l122 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (bis) | 104,5 | SPM·D· |
| 123 | l123 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 3) | 104,5 | SPM·D· |
| 124 | l124 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 4) | 104,5 | SPM·D· |
| 125 | l125 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 5) | 104,5 | SPM·D· |
| 126 | l126 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 6) | 104,5 | SPM·D· |
| 127 | l127 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 7) | 104,5 | SPM·D· |
| 128 | l128 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 3) | 105 | ·P··DB |
| 129 | l129 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 4) | 105 | ·P··DB |
| 130 | l130 Court-circuit et Étages — 3 lampes, 1 interrupteur | 105,5 | SPMC·· |
| 131 | l131 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 6) | 106 | SPM··B |
| 132 | l132 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 7) | 106 | SPM··B |
| 133 | l133 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 8) | 106 | SPM··B |
| 134 | l134 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 9) | 106 | SPM··B |
| 135 | l135 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 10) | 106 | SPM··B |
| 136 | l136 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 11) | 106 | SPM··B |
| 137 | l137 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 12) | 106 | SPM··B |
| 138 | l138 Série — 4 lampes, 2 interrupteurs | 107 | S····· |
| 139 | l139 Dérivation et Multi-branches — 4 lampes, 1 interrupteur (bis) | 107,5 | ·P···B |
| 140 | l140 Dérivation et Multi-branches — 4 lampes, 1 interrupteur (variante 3) | 107,5 | ·P···B |
| 141 | l141 Le quatuor | 108 | ·P···B |
| 142 | l142 Détournement et Étages — 4 lampes, 1 interrupteur (variante 4) | 110 | SPM·DB |
| 143 | l143 Détournement et Étages — 4 lampes, 1 interrupteur (variante 5) | 110 | SPM·DB |
| 144 | l144 Détournement et Étages — 4 lampes, 1 interrupteur (variante 6) | 110 | SPM·DB |
| 145 | l145 Détournement et Étages — 4 lampes, 1 interrupteur (variante 7) | 110 | SPM·DB |
| 146 | l146 Détournement et Étages — 4 lampes, 1 interrupteur (variante 8) | 110 | SPM·DB |
| 147 | l147 Détournement et Étages — 4 lampes, 1 interrupteur (variante 9) | 110 | SPM·DB |
| 148 | l148 Détournement et Étages — 4 lampes, 1 interrupteur (variante 10) | 110 | SPM·DB |
| 149 | l149 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 8) | 111,5 | ·P··DB |
| 150 | l150 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 9) | 111,5 | ·P··DB |
| 151 | l151 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 10) | 111,5 | ·P··DB |
| 152 | l152 Court-circuit et Dérivation — 3 lampes, 1 interrupteur | 112,5 | ·P·C·B |
| 153 | l153 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 5) | 113 | SPM·DB |
| 154 | l154 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 6) | 113 | SPM·DB |
| 155 | l155 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 7) | 113 | SPM·DB |
| 156 | l156 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 8) | 113 | SPM·DB |
| 157 | l157 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 9) | 113 | SPM·DB |
| 158 | l158 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 10) | 113 | SPM·DB |
| 159 | l159 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 11) | 113 | SPM·DB |
| 160 | l160 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 4) | 114 | ·P···B |
| 161 | l161 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 5) | 114 | ·P···B |
| 162 | l162 Une libre, deux commandées | 115 | SPM··B |
| 163 | l163 Étages et Dérivation — 4 lampes, 2 interrupteurs | 115 | SPM··· |
| 164 | l164 Étages et Dérivation — 4 lampes, 2 interrupteurs (bis) | 115 | SPM··· |
| 165 | l165 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 115 | SPM··· |
| 166 | l166 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 115 | SPM··· |
| 167 | l167 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 115 | SPM··· |
| 168 | l168 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 115 | SPM··· |
| 169 | l169 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 115 | SPM··· |
| 170 | l170 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 115 | SPM··· |
| 171 | l171 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 9) | 115 | SPM··· |
| 172 | l172 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 10) | 115 | SPM··· |
| 173 | l173 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 11) | 115 | SPM··· |
| 174 | l174 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 12) | 115 | SPM··· |
| 175 | l175 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 13) | 115 | SPM··· |
| 176 | l176 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 14) | 115 | SPM··· |
| 177 | l177 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 15) | 115 | SPM··· |
| 178 | l178 Court-circuit et Étages — 1 lampe, 2 interrupteurs | 116 | SPMC·· |
| 179 | l179 Court-circuit et Étages — 1 lampe, 2 interrupteurs (bis) | 116 | SPMC·· |
| 180 | l180 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 5) | 116,5 | SPM·DB |
| 181 | l181 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 6) | 116,5 | SPM·DB |
| 182 | l182 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 7) | 116,5 | SPM·DB |
| 183 | l183 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 8) | 116,5 | SPM·DB |
| 184 | l184 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 9) | 116,5 | SPM·DB |
| 185 | l185 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 10) | 116,5 | SPM·DB |
| 186 | l186 Commandes séparées et Dérivation — 3 lampes, 2 interrupteurs | 117 | ·P···B |
| 187 | l187 Commandes séparées et Étages — 4 lampes, 2 interrupteurs | 118 | SPM··· |
| 188 | l188 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (bis) | 118 | SPM··· |
| 189 | l189 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 3) | 118 | SPM··· |
| 190 | l190 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 4) | 118 | SPM··· |
| 191 | l191 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 5) | 118 | SPM··· |
| 192 | l192 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 6) | 118 | SPM··· |
| 193 | l193 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 7) | 118 | SPM··· |
| 194 | l194 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 8) | 118 | SPM··· |
| 195 | l195 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 9) | 118 | SPM··· |
| 196 | l196 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 10) | 118 | SPM··· |
| 197 | l197 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 11) | 118 | SPM··· |
| 198 | l198 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 12) | 118 | SPM··· |
| 199 | l199 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 13) | 118 | SPM··· |
| 200 | l200 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 9) | 118,5 | SPM··B |
| 201 | l201 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 11) | 119,5 | SPM·DB |
| 202 | l202 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 12) | 119,5 | SPM·DB |
| 203 | l203 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 13) | 119,5 | SPM·DB |
| 204 | l204 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 14) | 119,5 | SPM·DB |
| 205 | l205 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 15) | 119,5 | SPM·DB |
| 206 | l206 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 16) | 119,5 | SPM·DB |
| 207 | l207 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 17) | 119,5 | SPM·DB |
| 208 | l208 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 18) | 119,5 | SPM·DB |
| 209 | l209 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 19) | 119,5 | SPM·DB |
| 210 | l210 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 20) | 119,5 | SPM·DB |
| 211 | l211 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 21) | 119,5 | SPM·DB |
| 212 | l212 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 22) | 119,5 | SPM·DB |
| 213 | l213 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 23) | 119,5 | SPM·DB |
| 214 | l214 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 24) | 119,5 | SPM·DB |
| 215 | l215 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 25) | 119,5 | SPM·DB |
| 216 | l216 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 26) | 119,5 | SPM·DB |
| 217 | l217 Court-circuit et Étages — 3 lampes, 1 interrupteur (bis) | 120,5 | SPMC·B |
| 218 | l218 Détournement et Dérivation — 4 lampes, 1 interrupteur | 121 | ·P··DB |
| 219 | l219 Détournement et Dérivation — 4 lampes, 1 interrupteur (bis) | 121 | ·P··DB |
| 220 | l220 Court-circuit et Étages — 2 lampes, 2 interrupteurs | 121,5 | SPMC·· |
| 221 | l221 Court-circuit et Étages — 2 lampes, 2 interrupteurs (bis) | 121,5 | SPMC·· |
| 222 | l222 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 3) | 122 | SPMC·· |
| 223 | l223 Le danger | 122,5 | SPMC·· |
| 224 | l224 Court-circuit et Dérivation — 1 lampe, 2 interrupteurs | 124 | ·P·C·B |
| 225 | l225 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 12) | 124 | ·P··DB |
| 226 | l226 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 13) | 124 | ·P··DB |
| 227 | l227 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 14) | 124 | ·P··DB |
| 228 | l228 Deux ponts | 125,5 | SPM·DB |
| 229 | l229 La forteresse | 127 | SPM·DB |
| 230 | l230 Quatuor commandé | 127,5 | SPM··B |
| 231 | l231 Détournement et Étages — 4 lampes, 2 interrupteurs | 128,5 | SPM·D· |
| 232 | l232 Détournement et Étages — 4 lampes, 2 interrupteurs (bis) | 128,5 | SPM·D· |
| 233 | l233 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 3) | 128,5 | SPM·D· |
| 234 | l234 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 4) | 128,5 | SPM·D· |
| 235 | l235 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 5) | 128,5 | SPM·D· |
| 236 | l236 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 6) | 128,5 | SPM·D· |
| 237 | l237 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 7) | 128,5 | SPM·D· |
| 238 | l238 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 8) | 128,5 | SPM·D· |
| 239 | l239 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 9) | 128,5 | SPM·D· |
| 240 | l240 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 10) | 128,5 | SPM·D· |
| 241 | l241 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 11) | 128,5 | SPM·D· |
| 242 | l242 Court-circuit et Dérivation — 2 lampes, 2 interrupteurs | 129 | ·P·C·B |
| 243 | l243 Détournement et Étages — 4 lampes, 1 interrupteur (variante 11) | 129 | SPM·DB |
| 244 | l244 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 16) | 130 | SPM··B |
| 245 | l245 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 17) | 130 | SPM··B |
| 246 | l246 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 18) | 130 | SPM··B |
| 247 | l247 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 19) | 130 | SPM··B |
| 248 | l248 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 20) | 130 | SPM··B |
| 249 | l249 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 21) | 130 | SPM··B |
| 250 | l250 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 22) | 130 | SPM··B |
| 251 | l251 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 23) | 130 | SPM··B |
| 252 | l252 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 24) | 130 | SPM··B |
| 253 | l253 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 25) | 130 | SPM··B |
| 254 | l254 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 26) | 130 | SPM··B |
| 255 | l255 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 27) | 130 | SPM··B |
| 256 | l256 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 28) | 130 | SPM··B |
| 257 | l257 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 29) | 130 | SPM··B |
| 258 | l258 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 30) | 130 | SPM··B |
| 259 | l259 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 31) | 130 | SPM··B |
| 260 | l260 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 32) | 130 | SPM··B |
| 261 | l261 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 33) | 130 | SPM··B |
| 262 | l262 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 34) | 130 | SPM··B |
| 263 | l263 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 35) | 130 | SPM··B |
| 264 | l264 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 36) | 130 | SPM··B |
| 265 | l265 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 37) | 130 | SPM··B |
| 266 | l266 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 38) | 130 | SPM··B |
| 267 | l267 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 39) | 130 | SPM··B |
| 268 | l268 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 40) | 130 | SPM··B |
| 269 | l269 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 41) | 130 | SPM··B |
| 270 | l270 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 42) | 130 | SPM··B |
| 271 | l271 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 43) | 130 | SPM··B |
| 272 | l272 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 44) | 130 | SPM··B |
| 273 | l273 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 45) | 130 | SPM··B |
| 274 | l274 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 46) | 130 | SPM··B |
| 275 | l275 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 47) | 130 | SPM··B |
| 276 | l276 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 48) | 130 | SPM··B |
| 277 | l277 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 49) | 130 | SPM··B |
| 278 | l278 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 50) | 130 | SPM··B |
| 279 | l279 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 51) | 130 | SPM··B |
| 280 | l280 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 52) | 130 | SPM··B |
| 281 | l281 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 53) | 130 | SPM··B |
| 282 | l282 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 54) | 130 | SPM··B |
| 283 | l283 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 55) | 130 | SPM··B |
| 284 | l284 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 27) | 130,5 | ·P··DB |
| 285 | l285 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 28) | 130,5 | ·P··DB |
| 286 | l286 Court-circuit et Dérivation — 3 lampes, 1 interrupteur (bis) | 131,5 | ·P·C·B |
| 287 | l287 Court-circuit et Commandes séparées — 2 lampes, 2 interrupteurs | 131,5 | ·P·C·B |
| 288 | l288 La double ruse | 131,5 | SPM·DB |
| 289 | l289 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs | 131,5 | SPM·D· |
| 290 | l290 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (bis) | 131,5 | SPM·D· |
| 291 | l291 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 3) | 131,5 | SPM·D· |
| 292 | l292 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 4) | 131,5 | SPM·D· |
| 293 | l293 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 5) | 131,5 | SPM·D· |
| 294 | l294 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 6) | 131,5 | SPM·D· |
| 295 | l295 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 7) | 131,5 | SPM·D· |
| 296 | l296 Court-circuit et Étages — 4 lampes, 1 interrupteur | 132,5 | SPMC·· |
| 297 | l297 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 14) | 133 | SPM··B |
| 298 | l298 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 15) | 133 | SPM··B |
| 299 | l299 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 16) | 133 | SPM··B |
| 300 | l300 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 17) | 133 | SPM··B |
| 301 | l301 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 18) | 133 | SPM··B |
| 302 | l302 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 19) | 133 | SPM··B |
| 303 | l303 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 20) | 133 | SPM··B |
| 304 | l304 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 21) | 133 | SPM··B |
| 305 | l305 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 22) | 133 | SPM··B |
| 306 | l306 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 23) | 133 | SPM··B |
| 307 | l307 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 24) | 133 | SPM··B |
| 308 | l308 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 25) | 133 | SPM··B |
| 309 | l309 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 26) | 133 | SPM··B |
| 310 | l310 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 27) | 133 | SPM··B |
| 311 | l311 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 28) | 133 | SPM··B |
| 312 | l312 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 29) | 133 | SPM··B |
| 313 | l313 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 30) | 133 | SPM··B |
| 314 | l314 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 31) | 133 | SPM··B |
| 315 | l315 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 32) | 133 | SPM··B |
| 316 | l316 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 33) | 133 | SPM··B |
| 317 | l317 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 34) | 133 | SPM··B |
| 318 | l318 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 35) | 133 | SPM··B |
| 319 | l319 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 36) | 133 | SPM··B |
| 320 | l320 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 37) | 133 | SPM··B |
| 321 | l321 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 38) | 133 | SPM··B |
| 322 | l322 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 39) | 133 | SPM··B |
| 323 | l323 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 40) | 133 | SPM··B |
| 324 | l324 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 41) | 133 | SPM··B |
| 325 | l325 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 42) | 133 | SPM··B |
| 326 | l326 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 43) | 133 | SPM··B |
| 327 | l327 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 44) | 133 | SPM··B |
| 328 | l328 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 45) | 133 | SPM··B |
| 329 | l329 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 46) | 133 | SPM··B |
| 330 | l330 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 47) | 133 | SPM··B |
| 331 | l331 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 48) | 133 | SPM··B |
| 332 | l332 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 49) | 133 | SPM··B |
| 333 | l333 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 50) | 133 | SPM··B |
| 334 | l334 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 51) | 133 | SPM··B |
| 335 | l335 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 11) | 135,5 | SPM·DB |
| 336 | l336 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 4) | 136,5 | SPMC·B |
| 337 | l337 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 5) | 136,5 | SPMC·B |
| 338 | l338 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 6) | 137,5 | SPMC·B |
| 339 | l339 Court-circuit et Étages — 3 lampes, 2 interrupteurs | 139 | SPMC·· |
| 340 | l340 Court-circuit et Étages — 3 lampes, 2 interrupteurs (bis) | 139 | SPMC·· |
| 341 | l341 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 3) | 139,5 | SPMC·· |
| 342 | l342 Court-circuit et Dérivation — 4 lampes, 1 interrupteur | 139,5 | ·P·C·B |
| 343 | l343 Court-circuit et Commandes séparées — 2 lampes, 2 interrupteurs (bis) | 140 | SPMC·B |
| 344 | l344 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs | 141 | ·P···B |
| 345 | l345 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (bis) | 141 | ·P···B |
| 346 | l346 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 3) | 141 | ·P···B |
| 347 | l347 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 4) | 141 | ·P···B |
| 348 | l348 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 5) | 141 | ·P···B |
| 349 | l349 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 6) | 141 | ·P···B |
| 350 | l350 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 7) | 141 | ·P···B |
| 351 | l351 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 8) | 141 | ·P···B |
| 352 | l352 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 9) | 141 | ·P···B |
| 353 | l353 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 10) | 141 | ·P···B |
| 354 | l354 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 11) | 141 | ·P···B |
| 355 | l355 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 12) | 143,5 | SPM·DB |
| 356 | l356 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 13) | 143,5 | SPM·DB |
| 357 | l357 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 14) | 143,5 | SPM·DB |
| 358 | l358 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 15) | 143,5 | SPM·DB |
| 359 | l359 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 16) | 143,5 | SPM·DB |
| 360 | l360 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 17) | 143,5 | SPM·DB |
| 361 | l361 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 18) | 143,5 | SPM·DB |
| 362 | l362 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 19) | 143,5 | SPM·DB |
| 363 | l363 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 20) | 143,5 | SPM·DB |
| 364 | l364 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 21) | 143,5 | SPM·DB |
| 365 | l365 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 22) | 143,5 | SPM·DB |
| 366 | l366 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 23) | 143,5 | SPM·DB |
| 367 | l367 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 24) | 143,5 | SPM·DB |
| 368 | l368 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 25) | 143,5 | SPM·DB |
| 369 | l369 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 26) | 143,5 | SPM·DB |
| 370 | l370 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 27) | 143,5 | SPM·DB |
| 371 | l371 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 28) | 143,5 | SPM·DB |
| 372 | l372 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 29) | 143,5 | SPM·DB |
| 373 | l373 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 30) | 143,5 | SPM·DB |
| 374 | l374 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 31) | 143,5 | SPM·DB |
| 375 | l375 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 32) | 143,5 | SPM·DB |
| 376 | l376 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 33) | 143,5 | SPM·DB |
| 377 | l377 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 34) | 143,5 | SPM·DB |
| 378 | l378 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 35) | 143,5 | SPM·DB |
| 379 | l379 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 36) | 143,5 | SPM·DB |
| 380 | l380 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 37) | 143,5 | SPM·DB |
| 381 | l381 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 38) | 143,5 | SPM·DB |
| 382 | l382 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 39) | 143,5 | SPM·DB |
| 383 | l383 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 40) | 143,5 | SPM·DB |
| 384 | l384 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 41) | 143,5 | SPM·DB |
| 385 | l385 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 42) | 143,5 | SPM·DB |
| 386 | l386 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 43) | 143,5 | SPM·DB |
| 387 | l387 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs | 144 | ·P···B |
| 388 | l388 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (bis) | 144 | ·P···B |
| 389 | l389 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 144 | ·P···B |
| 390 | l390 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 144 | ·P···B |
| 391 | l391 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 144 | ·P···B |
| 392 | l392 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 144 | ·P···B |
| 393 | l393 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 144 | ·P···B |
| 394 | l394 Court-circuit et Détournement — 2 lampes, 2 interrupteurs | 145 | ·P·CDB |
| 395 | l395 Court-circuit et Détournement — 2 lampes, 2 interrupteurs (bis) | 145,5 | ·P·CDB |
| 396 | l396 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs | 146,5 | ·P·C·B |
| 397 | l397 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 8) | 146,5 | SPM·DB |
| 398 | l398 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 9) | 146,5 | SPM·DB |
| 399 | l399 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 10) | 146,5 | SPM·DB |
| 400 | l400 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 11) | 146,5 | SPM·DB |
| 401 | l401 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 12) | 146,5 | SPM·DB |
| 402 | l402 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 13) | 146,5 | SPM·DB |
| 403 | l403 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 14) | 146,5 | SPM·DB |
| 404 | l404 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 15) | 146,5 | SPM·DB |
| 405 | l405 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 16) | 146,5 | SPM·DB |
| 406 | l406 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 17) | 146,5 | SPM·DB |
| 407 | l407 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 18) | 146,5 | SPM·DB |
| 408 | l408 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 19) | 146,5 | SPM·DB |
| 409 | l409 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 20) | 146,5 | SPM·DB |
| 410 | l410 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 21) | 146,5 | SPM·DB |
| 411 | l411 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 22) | 146,5 | SPM·DB |
| 412 | l412 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 23) | 146,5 | SPM·DB |
| 413 | l413 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 24) | 146,5 | SPM·DB |
| 414 | l414 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 25) | 146,5 | SPM·DB |
| 415 | l415 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 26) | 146,5 | SPM·DB |
| 416 | l416 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 27) | 146,5 | SPM·DB |
| 417 | l417 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 28) | 146,5 | SPM·DB |
| 418 | l418 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 29) | 146,5 | SPM·DB |
| 419 | l419 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 30) | 146,5 | SPM·DB |
| 420 | l420 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 31) | 146,5 | SPM·DB |
| 421 | l421 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 32) | 146,5 | SPM·DB |
| 422 | l422 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 33) | 146,5 | SPM·DB |
| 423 | l423 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 34) | 146,5 | SPM·DB |
| 424 | l424 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 35) | 146,5 | SPM·DB |
| 425 | l425 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 36) | 146,5 | SPM·DB |
| 426 | l426 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 37) | 146,5 | SPM·DB |
| 427 | l427 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 38) | 146,5 | SPM·DB |
| 428 | l428 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 39) | 146,5 | SPM·DB |
| 429 | l429 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 40) | 146,5 | SPM·DB |
| 430 | l430 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 41) | 146,5 | SPM·DB |
| 431 | l431 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 42) | 146,5 | SPM·DB |
| 432 | l432 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 43) | 146,5 | SPM·DB |
| 433 | l433 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 44) | 146,5 | SPM·DB |
| 434 | l434 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 45) | 146,5 | SPM·DB |
| 435 | l435 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 46) | 146,5 | SPM·DB |
| 436 | l436 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 47) | 146,5 | SPM·DB |
| 437 | l437 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 48) | 146,5 | SPM·DB |
| 438 | l438 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 49) | 146,5 | SPM·DB |
| 439 | l439 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 50) | 146,5 | SPM·DB |
| 440 | l440 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 51) | 146,5 | SPM·DB |
| 441 | l441 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 52) | 146,5 | SPM·DB |
| 442 | l442 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 53) | 146,5 | SPM·DB |
| 443 | l443 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 54) | 146,5 | SPM·DB |
| 444 | l444 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 55) | 146,5 | SPM·DB |
| 445 | l445 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 56) | 146,5 | SPM·DB |
| 446 | l446 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 57) | 146,5 | SPM·DB |
| 447 | l447 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 58) | 146,5 | SPM·DB |
| 448 | l448 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 59) | 146,5 | SPM·DB |
| 449 | l449 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 60) | 146,5 | SPM·DB |
| 450 | l450 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 61) | 146,5 | SPM·DB |
| 451 | l451 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 62) | 146,5 | SPM·DB |
| 452 | l452 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 63) | 146,5 | SPM·DB |
| 453 | l453 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 64) | 146,5 | SPM·DB |
| 454 | l454 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 65) | 146,5 | SPM·DB |
| 455 | l455 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 66) | 146,5 | SPM·DB |
| 456 | l456 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 67) | 146,5 | SPM·DB |
| 457 | l457 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 68) | 146,5 | SPM·DB |
| 458 | l458 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 69) | 146,5 | SPM·DB |
| 459 | l459 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 70) | 146,5 | SPM·DB |
| 460 | l460 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 71) | 146,5 | SPM·DB |
| 461 | l461 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 72) | 146,5 | SPM·DB |
| 462 | l462 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 73) | 146,5 | SPM·DB |
| 463 | l463 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 74) | 146,5 | SPM·DB |
| 464 | l464 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 75) | 146,5 | SPM·DB |
| 465 | l465 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 76) | 146,5 | SPM·DB |
| 466 | l466 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 77) | 146,5 | SPM·DB |
| 467 | l467 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 78) | 146,5 | SPM·DB |
| 468 | l468 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 79) | 146,5 | SPM·DB |
| 469 | l469 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 80) | 146,5 | SPM·DB |
| 470 | l470 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 81) | 146,5 | SPM·DB |
| 471 | l471 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 82) | 146,5 | SPM·DB |
| 472 | l472 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 83) | 146,5 | SPM·DB |
| 473 | l473 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 84) | 146,5 | SPM·DB |
| 474 | l474 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 85) | 146,5 | SPM·DB |
| 475 | l475 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 86) | 146,5 | SPM·DB |
| 476 | l476 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 87) | 146,5 | SPM·DB |
| 477 | l477 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 88) | 146,5 | SPM·DB |
| 478 | l478 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 89) | 146,5 | SPM·DB |
| 479 | l479 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 90) | 146,5 | SPM·DB |
| 480 | l480 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 91) | 146,5 | SPM·DB |
| 481 | l481 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 92) | 146,5 | SPM·DB |
| 482 | l482 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 93) | 146,5 | SPM·DB |
| 483 | l483 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 94) | 146,5 | SPM·DB |
| 484 | l484 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 95) | 146,5 | SPM·DB |
| 485 | l485 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 96) | 146,5 | SPM·DB |
| 486 | l486 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 97) | 146,5 | SPM·DB |
| 487 | l487 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 98) | 146,5 | SPM·DB |
| 488 | l488 Court-circuit et Étages — 4 lampes, 1 interrupteur (bis) | 147,5 | SPMC·B |
| 489 | l489 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 3) | 147,5 | SPMC·B |
| 490 | l490 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 4) | 147,5 | SPMC·B |
| 491 | l491 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 5) | 147,5 | SPMC·B |
| 492 | l492 Le moulin | 148 | SPM··B |
| 493 | l493 Court-circuit et Dérivation — 2 lampes, 2 interrupteurs (bis) | 148,5 | ·P·C·B |
| 494 | l494 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 56) | 149 | SPM··B |
| 495 | l495 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 57) | 149 | SPM··B |
| 496 | l496 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 58) | 149 | SPM··B |
| 497 | l497 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 59) | 149 | SPM··B |
| 498 | l498 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 60) | 149 | SPM··B |
| 499 | l499 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 61) | 149 | SPM··B |
| 500 | l500 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 62) | 149 | SPM··B |
| 501 | l501 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 63) | 149 | SPM··B |
| 502 | l502 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 64) | 149 | SPM··B |
| 503 | l503 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 65) | 149 | SPM··B |
| 504 | l504 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 66) | 149 | SPM··B |
| 505 | l505 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 52) | 152 | SPM··B |
| 506 | l506 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 53) | 152 | SPM··B |
| 507 | l507 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 54) | 152 | SPM··B |
| 508 | l508 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 55) | 152 | SPM··B |
| 509 | l509 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 56) | 152 | SPM··B |
| 510 | l510 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 57) | 152 | SPM··B |
| 511 | l511 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 58) | 152 | SPM··B |
| 512 | l512 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 59) | 152 | SPM··B |
| 513 | l513 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 60) | 152 | SPM··B |
| 514 | l514 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 61) | 152 | SPM··B |
| 515 | l515 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 4) | 154 | SPMC·B |
| 516 | l516 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 5) | 154 | SPMC·B |
| 517 | l517 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 6) | 154 | SPMC·B |
| 518 | l518 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 7) | 154 | SPMC·B |
| 519 | l519 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 8) | 154 | SPMC·B |
| 520 | l520 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 9) | 154 | SPMC·B |
| 521 | l521 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 10) | 154,5 | SPMC·B |
| 522 | l522 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 11) | 154,5 | SPMC·B |
| 523 | l523 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 12) | 154,5 | SPMC·B |
| 524 | l524 Détournement et Dérivation — 4 lampes, 2 interrupteurs | 154,5 | ·P··DB |
| 525 | l525 Détournement et Dérivation — 4 lampes, 2 interrupteurs (bis) | 154,5 | ·P··DB |
| 526 | l526 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 154,5 | ·P··DB |
| 527 | l527 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 13) | 155 | SPMC·B |
| 528 | l528 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs | 157 | SPMC·B |
| 529 | l529 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (bis) | 157,5 | SPMC·B |
| 530 | l530 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 3) | 157,5 | SPMC·B |
| 531 | l531 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 99) | 157,5 | ·P··DB |
| 532 | l532 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 100) | 157,5 | ·P··DB |
| 533 | l533 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 101) | 157,5 | ·P··DB |
| 534 | l534 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 102) | 157,5 | ·P··DB |
| 535 | l535 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 103) | 157,5 | ·P··DB |
| 536 | l536 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 104) | 157,5 | ·P··DB |
| 537 | l537 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 105) | 157,5 | ·P··DB |
| 538 | l538 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 106) | 157,5 | ·P··DB |
| 539 | l539 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 107) | 157,5 | ·P··DB |
| 540 | l540 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 108) | 157,5 | ·P··DB |
| 541 | l541 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 109) | 157,5 | ·P··DB |
| 542 | l542 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 110) | 157,5 | ·P··DB |
| 543 | l543 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 111) | 157,5 | ·P··DB |
| 544 | l544 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 112) | 157,5 | ·P··DB |
| 545 | l545 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 113) | 157,5 | ·P··DB |
| 546 | l546 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 114) | 157,5 | ·P··DB |
| 547 | l547 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 115) | 157,5 | ·P··DB |
| 548 | l548 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 116) | 157,5 | ·P··DB |
| 549 | l549 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 117) | 157,5 | ·P··DB |
| 550 | l550 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 118) | 157,5 | ·P··DB |
| 551 | l551 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 119) | 157,5 | ·P··DB |
| 552 | l552 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 120) | 157,5 | ·P··DB |
| 553 | l553 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 121) | 157,5 | ·P··DB |
| 554 | l554 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 122) | 157,5 | ·P··DB |
| 555 | l555 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 123) | 157,5 | ·P··DB |
| 556 | l556 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 124) | 157,5 | ·P··DB |
| 557 | l557 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 125) | 157,5 | ·P··DB |
| 558 | l558 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 126) | 157,5 | ·P··DB |
| 559 | l559 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 127) | 157,5 | ·P··DB |
| 560 | l560 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 128) | 157,5 | ·P··DB |
| 561 | l561 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 129) | 157,5 | ·P··DB |
| 562 | l562 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 130) | 157,5 | ·P··DB |
| 563 | l563 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 131) | 157,5 | ·P··DB |
| 564 | l564 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (bis) | 158,5 | ·P·C·B |
| 565 | l565 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 3) | 158,5 | ·P·C·B |
| 566 | l566 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 4) | 158,5 | ·P·C·B |
| 567 | l567 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 44) | 162,5 | SPM·DB |
| 568 | l568 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 45) | 162,5 | SPM·DB |
| 569 | l569 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 46) | 162,5 | SPM·DB |
| 570 | l570 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 47) | 162,5 | SPM·DB |
| 571 | l571 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 48) | 162,5 | SPM·DB |
| 572 | l572 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 49) | 162,5 | SPM·DB |
| 573 | l573 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 50) | 162,5 | SPM·DB |
| 574 | l574 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 51) | 162,5 | SPM·DB |
| 575 | l575 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 52) | 162,5 | SPM·DB |
| 576 | l576 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 53) | 162,5 | SPM·DB |
| 577 | l577 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 54) | 162,5 | SPM·DB |
| 578 | l578 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 55) | 162,5 | SPM·DB |
| 579 | l579 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 56) | 162,5 | SPM·DB |
| 580 | l580 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 57) | 162,5 | SPM·DB |
| 581 | l581 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 58) | 162,5 | SPM·DB |
| 582 | l582 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 59) | 162,5 | SPM·DB |
| 583 | l583 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 60) | 162,5 | SPM·DB |
| 584 | l584 Court-circuit et Détournement — 3 lampes, 2 interrupteurs | 163 | ·P·CDB |
| 585 | l585 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 12) | 164 | ·P···B |
| 586 | l586 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 13) | 164 | ·P···B |
| 587 | l587 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 14) | 164 | ·P···B |
| 588 | l588 La planche de trois | 164,5 | SPM··B |
| 589 | l589 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (bis) | 165 | ·P·C·B |
| 590 | l590 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 3) | 165,5 | ·P·C·B |
| 591 | l591 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 4) | 165,5 | ·P·C·B |
| 592 | l592 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 132) | 165,5 | SPM·DB |
| 593 | l593 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 133) | 165,5 | SPM·DB |
| 594 | l594 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 134) | 165,5 | SPM·DB |
| 595 | l595 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 135) | 165,5 | SPM·DB |
| 596 | l596 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 136) | 165,5 | SPM·DB |
| 597 | l597 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 137) | 165,5 | SPM·DB |
| 598 | l598 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 138) | 165,5 | SPM·DB |
| 599 | l599 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 139) | 165,5 | SPM·DB |
| 600 | l600 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 140) | 165,5 | SPM·DB |
| 601 | l601 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 141) | 165,5 | SPM·DB |
| 602 | l602 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 142) | 165,5 | SPM·DB |
| 603 | l603 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 143) | 165,5 | SPM·DB |
| 604 | l604 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 144) | 165,5 | SPM·DB |
| 605 | l605 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 145) | 165,5 | SPM·DB |
| 606 | l606 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 146) | 165,5 | SPM·DB |
| 607 | l607 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 147) | 165,5 | SPM·DB |
| 608 | l608 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 148) | 165,5 | SPM·DB |
| 609 | l609 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 149) | 165,5 | SPM·DB |
| 610 | l610 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 150) | 165,5 | SPM·DB |
| 611 | l611 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 151) | 165,5 | SPM·DB |
| 612 | l612 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 152) | 165,5 | SPM·DB |
| 613 | l613 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 153) | 165,5 | SPM·DB |
| 614 | l614 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 154) | 165,5 | SPM·DB |
| 615 | l615 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 155) | 165,5 | SPM·DB |
| 616 | l616 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 156) | 165,5 | SPM·DB |
| 617 | l617 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 157) | 165,5 | SPM·DB |
| 618 | l618 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 158) | 165,5 | SPM·DB |
| 619 | l619 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 159) | 165,5 | SPM·DB |
| 620 | l620 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 160) | 165,5 | SPM·DB |
| 621 | l621 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 161) | 165,5 | SPM·DB |
| 622 | l622 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 162) | 165,5 | SPM·DB |
| 623 | l623 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 163) | 165,5 | SPM·DB |
| 624 | l624 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 164) | 165,5 | SPM·DB |
| 625 | l625 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 165) | 165,5 | SPM·DB |
| 626 | l626 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 166) | 165,5 | SPM·DB |
| 627 | l627 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 167) | 165,5 | SPM·DB |
| 628 | l628 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 168) | 165,5 | SPM·DB |
| 629 | l629 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 169) | 165,5 | SPM·DB |
| 630 | l630 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 170) | 165,5 | SPM·DB |
| 631 | l631 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 171) | 165,5 | SPM·DB |
| 632 | l632 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 172) | 165,5 | SPM·DB |
| 633 | l633 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 173) | 165,5 | SPM·DB |
| 634 | l634 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 174) | 165,5 | SPM·DB |
| 635 | l635 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 175) | 165,5 | SPM·DB |
| 636 | l636 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 5) | 166 | ·P·C·B |
| 637 | l637 Court-circuit et Étages — 4 lampes, 2 interrupteurs | 166 | SPMC·· |
| 638 | l638 Court-circuit et Étages — 4 lampes, 2 interrupteurs (bis) | 166 | SPMC·· |
| 639 | l639 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 6) | 166,5 | SPMC·B |
| 640 | l640 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 3) | 166,5 | SPMC·· |
| 641 | l641 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 167 | ·P···B |
| 642 | l642 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 4) | 168 | ·P·C·B |
| 643 | l643 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (bis) | 168 | SPMCDB |
| 644 | l644 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 3) | 170,5 | SPMCDB |
| 645 | l645 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 4) | 171 | SPMCDB |
| 646 | l646 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 14) | 173 | SPMC·B |
| 647 | l647 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 15) | 173 | SPMC·B |
| 648 | l648 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 16) | 174 | SPMC·B |
| 649 | l649 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 5) | 176,5 | SPMC·B |
| 650 | l650 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 177,5 | ·P··DB |
| 651 | l651 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 177,5 | ·P··DB |
| 652 | l652 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 5) | 179 | ·P·CDB |
| 653 | l653 Cascade | 179 | SPM·DB |
| 654 | l654 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 176) | 180,5 | ·P··DB |
| 655 | l655 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 177) | 180,5 | ·P··DB |
| 656 | l656 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 178) | 180,5 | ·P··DB |
| 657 | l657 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 4) | 181 | SPMC·B |
| 658 | l658 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 5) | 181 | SPMC·B |
| 659 | l659 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 6) | 181 | SPMC·B |
| 660 | l660 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 7) | 181 | SPMC·B |
| 661 | l661 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 8) | 181 | SPMC·B |
| 662 | l662 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 9) | 181 | SPMC·B |
| 663 | l663 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 10) | 181 | SPMC·B |
| 664 | l664 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 11) | 181 | SPMC·B |
| 665 | l665 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 12) | 181 | SPMC·B |
| 666 | l666 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 13) | 181 | SPMC·B |
| 667 | l667 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 14) | 181 | SPMC·B |
| 668 | l668 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 15) | 181 | SPMC·B |
| 669 | l669 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 16) | 181 | SPMC·B |
| 670 | l670 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 17) | 181 | SPMC·B |
| 671 | l671 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 5) | 181,5 | ·P·C·B |
| 672 | l672 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 6) | 181,5 | ·P·CDB |
| 673 | l673 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 7) | 181,5 | ·P·CDB |
| 674 | l674 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 18) | 181,5 | SPMC·B |
| 675 | l675 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 19) | 181,5 | SPMC·B |
| 676 | l676 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 20) | 181,5 | SPMC·B |
| 677 | l677 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 21) | 181,5 | SPMC·B |
| 678 | l678 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 22) | 181,5 | SPMC·B |
| 679 | l679 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 23) | 181,5 | SPMC·B |
| 680 | l680 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 24) | 181,5 | SPMC·B |
| 681 | l681 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 25) | 181,5 | SPMC·B |
| 682 | l682 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 26) | 181,5 | SPMC·B |
| 683 | l683 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 8) | 182 | ·P·CDB |
| 684 | l684 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 9) | 182 | ·P·CDB |
| 685 | l685 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 27) | 182 | SPMC·B |
| 686 | l686 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs | 184 | SPMC·B |
| 687 | l687 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (bis) | 184,5 | SPMC·B |
| 688 | l688 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 3) | 184,5 | SPMC·B |
| 689 | l689 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 4) | 184,5 | SPMC·B |
| 690 | l690 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 5) | 184,5 | SPMC·B |
| 691 | l691 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 61) | 185,5 | SPM·DB |
| 692 | l692 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 6) | 189 | ·P·C·B |
| 693 | l693 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs | 192 | ·P·C·B |
| 694 | l694 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (bis) | 192 | ·P·C·B |
| 695 | l695 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 192,5 | ·P·C·B |
| 696 | l696 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 192,5 | ·P·C·B |
| 697 | l697 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 192,5 | ·P·C·B |
| 698 | l698 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 192,5 | ·P·C·B |
| 699 | l699 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 192,5 | ·P·C·B |
| 700 | l700 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 192,5 | ·P·C·B |
| 701 | l701 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 9) | 192,5 | ·P·C·B |
| 702 | l702 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 10) | 193 | ·P·C·B |
| 703 | l703 Court-circuit et Détournement — 4 lampes, 2 interrupteurs | 194,5 | SPMCDB |
| 704 | l704 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (bis) | 195 | SPMCDB |
| 705 | l705 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 3) | 195 | SPMCDB |
| 706 | l706 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 4) | 195 | SPMCDB |
| 707 | l707 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 6) | 195 | ·P·C·B |
| 708 | l708 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 7) | 195 | ·P·C·B |
| 709 | l709 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 5) | 197,5 | SPMCDB |
| 710 | l710 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 6) | 198 | SPMCDB |
| 711 | l711 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 7) | 198 | SPMCDB |
| 712 | l712 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 28) | 200 | SPMC·B |
| 713 | l713 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 29) | 200 | SPMC·B |
| 714 | l714 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 30) | 200 | SPMC·B |
| 715 | l715 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 31) | 200 | SPMC·B |
| 716 | l716 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 32) | 200 | SPMC·B |
| 717 | l717 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 33) | 200 | SPMC·B |
| 718 | l718 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 34) | 200 | SPMC·B |
| 719 | l719 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 35) | 200 | SPMC·B |
| 720 | l720 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 36) | 200 | SPMC·B |
| 721 | l721 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 37) | 200 | SPMC·B |
| 722 | l722 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 38) | 200 | SPMC·B |
| 723 | l723 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 39) | 200 | SPMC·B |
| 724 | l724 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 40) | 200 | SPMC·B |
| 725 | l725 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 41) | 200,5 | SPMC·B |
| 726 | l726 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 42) | 200,5 | SPMC·B |
| 727 | l727 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 43) | 200,5 | SPMC·B |
| 728 | l728 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 44) | 200,5 | SPMC·B |
| 729 | l729 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 45) | 200,5 | SPMC·B |
| 730 | l730 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 46) | 200,5 | SPMC·B |
| 731 | l731 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 47) | 201 | SPMC·B |
| 732 | l732 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 48) | 201 | SPMC·B |
| 733 | l733 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 49) | 201 | SPMC·B |
| 734 | l734 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 50) | 201 | SPMC·B |
| 735 | l735 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 8) | 203 | SPMC·B |
| 736 | l736 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 9) | 203,5 | SPMC·B |
| 737 | l737 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 10) | 203,5 | SPMC·B |
| 738 | l738 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 11) | 203,5 | SPMC·B |
| 739 | l739 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 12) | 203,5 | SPMC·B |
| 740 | l740 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 13) | 203,5 | SPMC·B |
| 741 | l741 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 8) | 206 | ·P·CDB |
| 742 | l742 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 9) | 206 | ·P·CDB |
| 743 | l743 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 10) | 206 | ·P·CDB |
| 744 | l744 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 11) | 208,5 | ·P·CDB |
| 745 | l745 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 12) | 208,5 | ·P·CDB |
| 746 | l746 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 13) | 209 | ·P·CDB |
| 747 | l747 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 14) | 209 | ·P·CDB |
| 748 | l748 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 15) | 209 | ·P·CDB |
| 749 | l749 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 16) | 209 | ·P·CDB |
| 750 | l750 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 17) | 209 | ·P·CDB |
| 751 | l751 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 18) | 209 | ·P·CDB |
| 752 | l752 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 19) | 213,5 | SPMCDB |
| 753 | l753 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 20) | 214 | SPMCDB |
| 754 | l754 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 21) | 214 | SPMCDB |
| 755 | l755 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 22) | 214 | SPMCDB |
| 756 | l756 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 23) | 214 | SPMCDB |
| 757 | l757 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 11) | 215 | ·P·C·B |
| 758 | l758 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 12) | 215 | ·P·C·B |
| 759 | l759 Le grand tableau | 215 | SPM··B |
| 760 | l760 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 13) | 215,5 | ·P·C·B |
| 761 | l761 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 14) | 215,5 | ·P·C·B |
| 762 | l762 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 15) | 215,5 | ·P·C·B |
| 763 | l763 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 16) | 216 | ·P·C·B |
| 764 | l764 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 17) | 216 | ·P·C·B |
| 765 | l765 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 18) | 216 | ·P·C·B |
| 766 | l766 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 24) | 216,5 | SPMCDB |
| 767 | l767 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 25) | 216,5 | SPMCDB |
| 768 | l768 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 26) | 216,5 | SPMCDB |
| 769 | l769 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 27) | 217 | SPMCDB |
| 770 | l770 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 28) | 217 | SPMCDB |
| 771 | l771 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 29) | 217 | SPMCDB |
| 772 | l772 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 14) | 218 | ·P·C·B |
| 773 | l773 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 51) | 223 | SPMC·B |
| 774 | l774 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 52) | 223 | SPMC·B |
| 775 | l775 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 53) | 224 | SPMC·B |
| 776 | l776 Le défi final | 224 | SPM·DB |
| 777 | l777 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 15) | 226,5 | SPMC·B |
| 778 | l778 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 30) | 228,5 | ·P·CDB |
| 779 | l779 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 31) | 229 | ·P·CDB |
| 780 | l780 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 32) | 229 | ·P·CDB |
| 781 | l781 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 33) | 229 | ·P·CDB |
| 782 | l782 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 34) | 231,5 | ·P·CDB |
| 783 | l783 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 35) | 231,5 | ·P·CDB |
| 784 | l784 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 36) | 231,5 | ·P·CDB |
| 785 | l785 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 37) | 232 | ·P·CDB |
| 786 | l786 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 38) | 232 | ·P·CDB |
| 787 | l787 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 39) | 232 | ·P·CDB |
| 788 | l788 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 19) | 243 | ·P·C·B |

