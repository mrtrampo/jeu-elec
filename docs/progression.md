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
n'arrive qu'après la maîtrise des montages simples (rang 37 sur 788, « Le premier danger »).
Une troisième règle, « **danger avant détournement** », est appliquée par une
réparation déterministe minimale après le tri (`scripts/campaign-order.ts`) :
les niveaux où une lampe est court-circuitée (stratégie « détournement ») ne
peuvent pas être joués avant le premier vrai court-circuit de pile et sont
redescendus juste derrière lui — la seule entorse au score croissant, à la
frontière des rangs 37 et 38.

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

Ces scores sont croissants (15 → … → 46) : la séquence didactique **est** cohérente avec le score, aucune dérogation n'est nécessaire. Les pages du tutoriel sont débloquées par les niveaux pourvoyeurs (l1 ×4, l2, l3, l4, l37, l38) — le dernier rang ajouté, « lampe court-circuitée », par le premier niveau de détournement, juste après le premier danger.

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
| 12 | l12 Les deux interrupteurs | 57 | S····· |
| 13 | l13 Étages et Dérivation — 3 lampes, 1 interrupteur | 57,5 | SPM··· |
| 14 | l14 Étages et Dérivation — 3 lampes, 1 interrupteur (bis) | 57,5 | SPM··· |
| 15 | l15 La sentinelle | 57,5 | SPM··· |
| 16 | l16 Le triplett | 59 | ·P···B |
| 17 | l17 Chef et adjointe | 60,5 | SPM··· |
| 18 | l18 Commandes séparées et Étages — 3 lampes, 1 interrupteur | 63,5 | SPM··· |
| 19 | l19 Commandes séparées et Étages — 3 lampes, 1 interrupteur (bis) | 63,5 | SPM··· |
| 20 | l20 Série — 4 lampes | 65 | S····· |
| 21 | l21 Double sécurité | 65,5 | S····· |
| 22 | l22 Dérivation et Multi-branches — 3 lampes, 1 interrupteur | 70,5 | ·P···B |
| 23 | l23 Étages et Dérivation — 1 lampe, 2 interrupteurs | 71 | SPM··· |
| 24 | l24 Étages et Dérivation — 4 lampes | 73 | SPM··· |
| 25 | l25 Étages et Dérivation — 4 lampes (variante 3) | 73 | SPM··· |
| 26 | l26 Étages et Dérivation — 2 lampes, 2 interrupteurs | 73,5 | SPM··· |
| 27 | l27 Étages et Dérivation — 2 lampes, 2 interrupteurs (bis) | 73,5 | SPM··· |
| 28 | l28 Série — 4 lampes, 1 interrupteur | 73,5 | S····· |
| 29 | l29 Étages et Dérivation — 4 lampes (bis) | 76 | SPM··· |
| 30 | l30 Deux duos | 76 | SPM··· |
| 31 | l31 La branche dans la branche | 76 | SPM··· |
| 32 | l32 Commandes séparées et Étages — 2 lampes, 2 interrupteurs | 76,5 | SPM··· |
| 33 | l33 L’interrupteur général | 78,5 | SPM··B |
| 34 | l34 Commandes séparées | 79,5 | SPM··· |
| 35 | l35 Général et spécialiste | 79,5 | SPM··· |
| 36 | l36 Série — 3 lampes, 2 interrupteurs | 80 | S····· |
| 37 | l37 Le premier danger | 80,5 | ·P·C·· |
| 38 | l38 Cache-cache | 59,5 | SPM·D· |
| 39 | l39 Détournement et Étages — 3 lampes, 1 interrupteur | 74 | SPM·D· |
| 40 | l40 Détournement et Commandes séparées — 3 lampes, 1 interrupteur | 74 | SPM·D· |
| 41 | l41 Le détour | 74 | SPM·D· |
| 42 | l42 La veilleuse | 81,5 | SPM··B |
| 43 | l43 Étages et Dérivation — 4 lampes, 1 interrupteur (bis) | 84,5 | SPM··· |
| 44 | l44 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 3) | 84,5 | SPM··· |
| 45 | l45 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 4) | 84,5 | SPM··· |
| 46 | l46 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 5) | 84,5 | SPM··· |
| 47 | l47 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 8) | 84,5 | SPM··· |
| 48 | l48 Dérivation et Multi-branches — 4 lampes | 86 | ·P···B |
| 49 | l49 Deux paires | 86 | ·P···B |
| 50 | l50 Étages et Dérivation — 4 lampes, 1 interrupteur | 86 | SPM··· |
| 51 | l51 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 6) | 86 | SPM··· |
| 52 | l52 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 7) | 86 | SPM··· |
| 53 | l53 Dérivation et Multi-branches — 2 lampes, 2 interrupteurs | 86,5 | ·P···B |
| 54 | l54 Détournement et Commandes séparées — 3 lampes, 1 interrupteur (bis) | 87 | ·P··DB |
| 55 | l55 Détournement et Commandes séparées — 3 lampes, 1 interrupteur (variante 3) | 87 | ·P··DB |
| 56 | l56 Commandes séparées et Étages — 4 lampes, 1 interrupteur | 87,5 | SPM··· |
| 57 | l57 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 3) | 87,5 | SPM··· |
| 58 | l58 Le chef d’orchestre | 87,5 | SPM··· |
| 59 | l59 Commandes séparées et Dérivation — 2 lampes, 2 interrupteurs | 89,5 | ·P···B |
| 60 | l60 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (bis) | 90 | SPM·D· |
| 61 | l61 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 4) | 90 | SPM·D· |
| 62 | l62 Commandes séparées et Étages — 4 lampes, 1 interrupteur (bis) | 90,5 | SPM··· |
| 63 | l63 Le labyrinthe | 90,5 | SPM··· |
| 64 | l64 Étages et Dérivation — 3 lampes, 2 interrupteurs | 91 | SPM··· |
| 65 | l65 Étages et Dérivation — 3 lampes, 2 interrupteurs (bis) | 91 | SPM··· |
| 66 | l66 L’autoroute | 92 | SPM·DB |
| 67 | l67 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 3) | 92,5 | SPM··· |
| 68 | l68 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 4) | 92,5 | SPM··· |
| 69 | l69 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 5) | 92,5 | SPM··· |
| 70 | l70 Le tandem à deux clés | 92,5 | SPM··· |
| 71 | l71 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs | 93 | SPM·D· |
| 72 | l72 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 3) | 93 | SPM·D· |
| 73 | l73 Court-circuit et Étages — 2 lampes, 1 interrupteur | 94 | SPMC·· |
| 74 | l74 Étages et Dérivation — 4 lampes (variante 4) | 94 | SPM··B |
| 75 | l75 Étages et Dérivation — 4 lampes (variante 5) | 94 | SPM··B |
| 76 | l76 Commandes séparées et Étages — 3 lampes, 2 interrupteurs | 94 | SPM··· |
| 77 | l77 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (bis) | 94 | SPM··· |
| 78 | l78 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 5) | 94 | SPM··· |
| 79 | l79 Deux montages secrets | 94 | SPM··· |
| 80 | l80 Poste de contrôle | 94,5 | ·P···B |
| 81 | l81 Étage et bureau | 97 | SPM··· |
| 82 | l82 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 3) | 97 | SPM··· |
| 83 | l83 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 4) | 97 | SPM··· |
| 84 | l84 Dérivation et Multi-branches — 4 lampes, 1 interrupteur | 97,5 | ·P···B |
| 85 | l85 Détournement et Étages — 4 lampes, 1 interrupteur (bis) | 98 | SPM·D· |
| 86 | l86 Détournement et Étages — 4 lampes, 1 interrupteur (variante 3) | 98 | SPM·D· |
| 87 | l87 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 3) | 101 | ·P···B |
| 88 | l88 Détournement et Étages — 4 lampes, 1 interrupteur | 101 | SPM·D· |
| 89 | l89 Détournement et Commandes séparées — 4 lampes, 1 interrupteur | 102,5 | SPM·D· |
| 90 | l90 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (bis) | 102,5 | SPM·D· |
| 91 | l91 La pyramide | 102,5 | SPM··B |
| 92 | l92 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 9) | 102,5 | SPM··B |
| 93 | l93 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 11) | 102,5 | SPM··B |
| 94 | l94 Triple verrou | 103,5 | S····· |
| 95 | l95 Court-circuit et Dérivation — 2 lampes, 1 interrupteur | 104 | ·P·C·B |
| 96 | l96 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs | 104 | ·P···B |
| 97 | l97 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (bis) | 104 | ·P···B |
| 98 | l98 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 4) | 104,5 | SPM·D· |
| 99 | l99 Détournement et Étages — 3 lampes, 2 interrupteurs | 104,5 | SPM·D· |
| 100 | l100 Détournement et Étages — 3 lampes, 2 interrupteurs (bis) | 104,5 | SPM·D· |
| 101 | l101 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 10) | 105,5 | SPM··B |
| 102 | l102 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 12) | 105,5 | SPM··B |
| 103 | l103 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 13) | 105,5 | SPM··B |
| 104 | l104 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 14) | 105,5 | SPM··B |
| 105 | l105 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 15) | 105,5 | SPM··B |
| 106 | l106 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 16) | 107 | SPM··B |
| 107 | l107 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 17) | 107 | SPM··B |
| 108 | l108 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 3) | 107,5 | SPM·D· |
| 109 | l109 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 3) | 107,5 | SPM·D· |
| 110 | l110 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 4) | 107,5 | SPM·D· |
| 111 | l111 Le quatuor | 108 | ·P···B |
| 112 | l112 Court-circuit et Étages — 3 lampes, 1 interrupteur | 108,5 | SPMC·· |
| 113 | l113 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 18) | 108,5 | SPM··B |
| 114 | l114 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 4) | 108,5 | SPM··B |
| 115 | l115 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 5) | 108,5 | SPM··B |
| 116 | l116 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 6) | 108,5 | SPM··B |
| 117 | l117 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 7) | 108,5 | SPM··B |
| 118 | l118 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 8) | 108,5 | SPM··B |
| 119 | l119 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 6) | 109 | SPM··B |
| 120 | l120 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 5) | 109 | SPM·D· |
| 121 | l121 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 6) | 109 | SPM·D· |
| 122 | l122 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 7) | 109 | SPM·D· |
| 123 | l123 Série — 4 lampes, 2 interrupteurs | 110 | S····· |
| 124 | l124 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 10) | 110,5 | SPM··B |
| 125 | l125 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs | 110,5 | SPM·D· |
| 126 | l126 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (bis) | 110,5 | SPM·D· |
| 127 | l127 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 5) | 111 | SPM·DB |
| 128 | l128 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 4) | 111 | ·P··DB |
| 129 | l129 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 7) | 112 | SPM··B |
| 130 | l130 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 8) | 112 | SPM··B |
| 131 | l131 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 6) | 112 | SPM··B |
| 132 | l132 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 9) | 113,5 | SPM··B |
| 133 | l133 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 3) | 114 | ·P··DB |
| 134 | l134 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 7) | 115 | SPM··B |
| 135 | l135 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 8) | 115 | SPM··B |
| 136 | l136 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 9) | 115 | SPM··B |
| 137 | l137 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 10) | 115 | SPM··B |
| 138 | l138 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 12) | 115 | SPM··B |
| 139 | l139 Une libre, deux commandées | 115 | SPM··B |
| 140 | l140 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 115 | SPM··· |
| 141 | l141 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 115 | SPM··· |
| 142 | l142 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 13) | 115 | SPM··· |
| 143 | l143 Détournement et Étages — 4 lampes, 1 interrupteur (variante 10) | 116 | SPM·DB |
| 144 | l144 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 11) | 116,5 | SPM··B |
| 145 | l145 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 9) | 117,5 | ·P··DB |
| 146 | l146 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 10) | 117,5 | ·P··DB |
| 147 | l147 Étages et Dérivation — 4 lampes, 2 interrupteurs | 118 | SPM··· |
| 148 | l148 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 10) | 118 | SPM··· |
| 149 | l149 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 11) | 118 | SPM··· |
| 150 | l150 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 12) | 118 | SPM··· |
| 151 | l151 Commandes séparées et Étages — 4 lampes, 2 interrupteurs | 118 | SPM··· |
| 152 | l152 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 8) | 118 | SPM··· |
| 153 | l153 Détournement et Étages — 4 lampes, 1 interrupteur (variante 4) | 119 | SPM·DB |
| 154 | l154 Détournement et Étages — 4 lampes, 1 interrupteur (variante 5) | 119 | SPM·DB |
| 155 | l155 Détournement et Étages — 4 lampes, 1 interrupteur (variante 6) | 119 | SPM·DB |
| 156 | l156 Détournement et Étages — 4 lampes, 1 interrupteur (variante 9) | 119 | SPM·DB |
| 157 | l157 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 5) | 119 | SPM·DB |
| 158 | l158 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 7) | 119 | SPM·DB |
| 159 | l159 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 10) | 119 | SPM·DB |
| 160 | l160 Dérivation et Multi-branches — 4 lampes, 1 interrupteur (bis) | 119,5 | ·P···B |
| 161 | l161 Dérivation et Multi-branches — 4 lampes, 1 interrupteur (variante 3) | 119,5 | ·P···B |
| 162 | l162 Étages et Dérivation — 4 lampes, 2 interrupteurs (bis) | 119,5 | SPM··· |
| 163 | l163 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 119,5 | SPM··· |
| 164 | l164 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 119,5 | SPM··· |
| 165 | l165 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 15) | 119,5 | SPM··· |
| 166 | l166 Détournement et Étages — 4 lampes, 1 interrupteur (variante 7) | 120,5 | SPM·DB |
| 167 | l167 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 8) | 120,5 | ·P··DB |
| 168 | l168 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 121 | SPM··· |
| 169 | l169 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 121 | SPM··· |
| 170 | l170 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 9) | 121 | SPM··· |
| 171 | l171 Court-circuit et Dérivation — 3 lampes, 1 interrupteur | 121,5 | ·P·C·B |
| 172 | l172 Court-circuit et Étages — 1 lampe, 2 interrupteurs | 122 | SPMC·· |
| 173 | l173 Court-circuit et Étages — 1 lampe, 2 interrupteurs (bis) | 122 | SPMC·· |
| 174 | l174 Détournement et Étages — 4 lampes, 1 interrupteur (variante 8) | 122 | SPM·DB |
| 175 | l175 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 6) | 122 | SPM·DB |
| 176 | l176 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 8) | 122 | SPM·DB |
| 177 | l177 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 9) | 122 | SPM·DB |
| 178 | l178 Le danger | 122,5 | SPMC·· |
| 179 | l179 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 10) | 122,5 | SPM·DB |
| 180 | l180 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (bis) | 122,5 | SPM··· |
| 181 | l181 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 13) | 122,5 | SPM··· |
| 182 | l182 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 11) | 123,5 | SPM·DB |
| 183 | l183 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 7) | 124 | SPM··· |
| 184 | l184 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 10) | 124 | SPM··· |
| 185 | l185 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 11) | 124 | SPM··· |
| 186 | l186 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 12) | 124 | SPM··· |
| 187 | l187 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 3) | 125 | SPMC·· |
| 188 | l188 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 5) | 125,5 | SPM·DB |
| 189 | l189 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 6) | 125,5 | SPM·DB |
| 190 | l190 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 7) | 125,5 | SPM·DB |
| 191 | l191 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 13) | 125,5 | SPM·DB |
| 192 | l192 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 20) | 125,5 | SPM·DB |
| 193 | l193 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 25) | 125,5 | SPM·DB |
| 194 | l194 Deux ponts | 125,5 | SPM·DB |
| 195 | l195 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 3) | 125,5 | SPM··· |
| 196 | l196 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 4) | 126 | ·P···B |
| 197 | l197 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 5) | 126 | ·P···B |
| 198 | l198 La forteresse | 127 | SPM·DB |
| 199 | l199 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 6) | 127 | SPM··· |
| 200 | l200 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 9) | 127 | SPM··· |
| 201 | l201 Court-circuit et Étages — 2 lampes, 2 interrupteurs | 127,5 | SPMC·· |
| 202 | l202 Court-circuit et Étages — 2 lampes, 2 interrupteurs (bis) | 127,5 | SPMC·· |
| 203 | l203 Quatuor commandé | 127,5 | SPM··B |
| 204 | l204 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 8) | 128,5 | SPM·DB |
| 205 | l205 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 9) | 128,5 | SPM·DB |
| 206 | l206 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 11) | 128,5 | SPM·DB |
| 207 | l207 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 12) | 128,5 | SPM·DB |
| 208 | l208 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 14) | 128,5 | SPM·DB |
| 209 | l209 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 15) | 128,5 | SPM·DB |
| 210 | l210 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 16) | 128,5 | SPM·DB |
| 211 | l211 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 17) | 128,5 | SPM·DB |
| 212 | l212 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 18) | 128,5 | SPM·DB |
| 213 | l213 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 19) | 128,5 | SPM·DB |
| 214 | l214 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 26) | 128,5 | SPM·DB |
| 215 | l215 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 6) | 128,5 | SPM·D· |
| 216 | l216 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 9) | 128,5 | SPM·D· |
| 217 | l217 Commandes séparées et Dérivation — 3 lampes, 2 interrupteurs | 129 | ·P···B |
| 218 | l218 Court-circuit et Étages — 3 lampes, 1 interrupteur (bis) | 129,5 | SPMC·B |
| 219 | l219 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 21) | 130 | SPM·DB |
| 220 | l220 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 22) | 130 | SPM·DB |
| 221 | l221 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 23) | 130 | SPM·DB |
| 222 | l222 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 14) | 130 | SPM··· |
| 223 | l223 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 5) | 130 | SPM··· |
| 224 | l224 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 9) | 130,5 | SPM··B |
| 225 | l225 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 24) | 131,5 | SPM·DB |
| 226 | l226 La double ruse | 131,5 | SPM·DB |
| 227 | l227 Court-circuit et Dérivation — 1 lampe, 2 interrupteurs | 133 | ·P·C·B |
| 228 | l228 Détournement et Dérivation — 4 lampes, 1 interrupteur | 133 | ·P··DB |
| 229 | l229 Détournement et Dérivation — 4 lampes, 1 interrupteur (bis) | 133 | ·P··DB |
| 230 | l230 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 4) | 133 | SPM··· |
| 231 | l231 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 8) | 133 | SPM·D· |
| 232 | l232 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 10) | 133 | SPM·D· |
| 233 | l233 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 25) | 133 | SPM··B |
| 234 | l234 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 3) | 134,5 | SPM·D· |
| 235 | l235 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 5) | 134,5 | SPM·D· |
| 236 | l236 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 7) | 134,5 | SPM·D· |
| 237 | l237 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 5) | 134,5 | SPM·D· |
| 238 | l238 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 6) | 134,5 | SPM·D· |
| 239 | l239 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 12) | 136 | ·P··DB |
| 240 | l240 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 13) | 136 | ·P··DB |
| 241 | l241 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 14) | 136 | ·P··DB |
| 242 | l242 Détournement et Étages — 4 lampes, 2 interrupteurs | 136 | SPM·D· |
| 243 | l243 Détournement et Étages — 4 lampes, 2 interrupteurs (bis) | 136 | SPM·D· |
| 244 | l244 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 17) | 136 | SPM··B |
| 245 | l245 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 21) | 136 | SPM··B |
| 246 | l246 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 22) | 136 | SPM··B |
| 247 | l247 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 24) | 136 | SPM··B |
| 248 | l248 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 25) | 136 | SPM··B |
| 249 | l249 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 27) | 136 | SPM··B |
| 250 | l250 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 28) | 136 | SPM··B |
| 251 | l251 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 29) | 136 | SPM··B |
| 252 | l252 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 33) | 136 | SPM··B |
| 253 | l253 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 34) | 136 | SPM··B |
| 254 | l254 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 37) | 136 | SPM··B |
| 255 | l255 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 52) | 136 | SPM··B |
| 256 | l256 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 3) | 136 | SPM·D· |
| 257 | l257 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 4) | 136 | SPM·D· |
| 258 | l258 Court-circuit et Étages — 4 lampes, 1 interrupteur | 137 | SPMC·· |
| 259 | l259 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 4) | 137,5 | SPM·D· |
| 260 | l260 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 11) | 137,5 | SPM·D· |
| 261 | l261 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 16) | 137,5 | SPM··B |
| 262 | l262 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 18) | 137,5 | SPM··B |
| 263 | l263 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 19) | 137,5 | SPM··B |
| 264 | l264 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 20) | 137,5 | SPM··B |
| 265 | l265 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 30) | 137,5 | SPM··B |
| 266 | l266 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 36) | 137,5 | SPM··B |
| 267 | l267 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 49) | 137,5 | SPM··B |
| 268 | l268 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 50) | 137,5 | SPM··B |
| 269 | l269 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 53) | 137,5 | SPM··B |
| 270 | l270 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 55) | 137,5 | SPM··B |
| 271 | l271 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 7) | 137,5 | SPM·D· |
| 272 | l272 Court-circuit et Dérivation — 2 lampes, 2 interrupteurs | 138 | ·P·C·B |
| 273 | l273 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 23) | 139 | SPM··B |
| 274 | l274 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 26) | 139 | SPM··B |
| 275 | l275 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 32) | 139 | SPM··B |
| 276 | l276 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 39) | 139 | SPM··B |
| 277 | l277 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 40) | 139 | SPM··B |
| 278 | l278 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 42) | 139 | SPM··B |
| 279 | l279 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 45) | 139 | SPM··B |
| 280 | l280 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 46) | 139 | SPM··B |
| 281 | l281 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 47) | 139 | SPM··B |
| 282 | l282 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 48) | 139 | SPM··B |
| 283 | l283 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 51) | 139 | SPM··B |
| 284 | l284 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 14) | 139 | SPM··B |
| 285 | l285 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 15) | 139 | SPM··B |
| 286 | l286 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 16) | 139 | SPM··B |
| 287 | l287 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 17) | 139 | SPM··B |
| 288 | l288 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 21) | 139 | SPM··B |
| 289 | l289 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 23) | 139 | SPM··B |
| 290 | l290 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 27) | 139 | SPM··B |
| 291 | l291 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 28) | 139 | SPM··B |
| 292 | l292 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 35) | 139 | SPM··B |
| 293 | l293 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 37) | 139 | SPM··B |
| 294 | l294 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 45) | 139 | SPM··B |
| 295 | l295 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 51) | 139 | SPM··B |
| 296 | l296 Court-circuit et Commandes séparées — 2 lampes, 2 interrupteurs | 140,5 | ·P·C·B |
| 297 | l297 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 43) | 140,5 | SPM··B |
| 298 | l298 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs | 140,5 | SPM·D· |
| 299 | l299 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 44) | 140,5 | SPM··B |
| 300 | l300 Court-circuit et Étages — 3 lampes, 2 interrupteurs | 142 | SPMC·· |
| 301 | l301 Court-circuit et Étages — 3 lampes, 2 interrupteurs (bis) | 142 | SPMC·· |
| 302 | l302 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 31) | 142 | SPM··B |
| 303 | l303 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 38) | 142 | SPM··B |
| 304 | l304 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 18) | 142 | SPM··B |
| 305 | l305 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 22) | 142 | SPM··B |
| 306 | l306 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 24) | 142 | SPM··B |
| 307 | l307 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 29) | 142 | SPM··B |
| 308 | l308 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 32) | 142 | SPM··B |
| 309 | l309 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 33) | 142 | SPM··B |
| 310 | l310 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 34) | 142 | SPM··B |
| 311 | l311 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 36) | 142 | SPM··B |
| 312 | l312 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 43) | 142 | SPM··B |
| 313 | l313 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 46) | 142 | SPM··B |
| 314 | l314 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 47) | 142 | SPM··B |
| 315 | l315 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 48) | 142 | SPM··B |
| 316 | l316 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 49) | 142 | SPM··B |
| 317 | l317 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 50) | 142 | SPM··B |
| 318 | l318 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 27) | 142,5 | ·P··DB |
| 319 | l319 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 28) | 142,5 | ·P··DB |
| 320 | l320 Court-circuit et Dérivation — 3 lampes, 1 interrupteur (bis) | 143,5 | ·P·C·B |
| 321 | l321 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (bis) | 143,5 | SPM·D· |
| 322 | l322 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 26) | 143,5 | SPM··B |
| 323 | l323 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 42) | 143,5 | SPM··B |
| 324 | l324 Détournement et Étages — 4 lampes, 1 interrupteur (variante 11) | 144 | SPM·DB |
| 325 | l325 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 3) | 144 | SPMC·· |
| 326 | l326 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 35) | 145 | SPM··B |
| 327 | l327 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 41) | 145 | SPM··B |
| 328 | l328 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 30) | 145 | SPM··B |
| 329 | l329 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 31) | 145 | SPM··B |
| 330 | l330 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 38) | 145 | SPM··B |
| 331 | l331 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 39) | 145 | SPM··B |
| 332 | l332 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 4) | 145,5 | SPMC·B |
| 333 | l333 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 5) | 145,5 | SPMC·B |
| 334 | l334 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 6) | 146,5 | SPMC·B |
| 335 | l335 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 44) | 146,5 | SPM··B |
| 336 | l336 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 19) | 146,5 | SPM··B |
| 337 | l337 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 20) | 146,5 | SPM··B |
| 338 | l338 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 18) | 146,5 | SPM·DB |
| 339 | l339 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 24) | 146,5 | SPM·DB |
| 340 | l340 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 40) | 146,5 | SPM·DB |
| 341 | l341 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 75) | 146,5 | SPM·DB |
| 342 | l342 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 95) | 146,5 | SPM·DB |
| 343 | l343 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 54) | 148 | SPM··B |
| 344 | l344 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 40) | 148 | SPM··B |
| 345 | l345 Le moulin | 148 | SPM··B |
| 346 | l346 Court-circuit et Dérivation — 4 lampes, 1 interrupteur | 148,5 | ·P·C·B |
| 347 | l347 Court-circuit et Commandes séparées — 2 lampes, 2 interrupteurs (bis) | 149 | SPMC·B |
| 348 | l348 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 61) | 149 | SPM··B |
| 349 | l349 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 13) | 149,5 | SPM·DB |
| 350 | l350 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 27) | 149,5 | SPM·DB |
| 351 | l351 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 29) | 149,5 | SPM·DB |
| 352 | l352 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 32) | 149,5 | SPM·DB |
| 353 | l353 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 33) | 149,5 | SPM·DB |
| 354 | l354 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 34) | 149,5 | SPM·DB |
| 355 | l355 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 37) | 149,5 | SPM·DB |
| 356 | l356 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 40) | 149,5 | SPM·DB |
| 357 | l357 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 41) | 149,5 | SPM·DB |
| 358 | l358 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 6) | 150 | ·P···B |
| 359 | l359 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 11) | 150,5 | SPM·DB |
| 360 | l360 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 38) | 151 | SPM·DB |
| 361 | l361 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 42) | 151 | SPM·DB |
| 362 | l362 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 7) | 151,5 | ·P···B |
| 363 | l363 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 59) | 152 | SPM··B |
| 364 | l364 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 60) | 152 | SPM··B |
| 365 | l365 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 61) | 152 | SPM··B |
| 366 | l366 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 14) | 152,5 | SPM·DB |
| 367 | l367 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 15) | 152,5 | SPM·DB |
| 368 | l368 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 20) | 152,5 | SPM·DB |
| 369 | l369 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 21) | 152,5 | SPM·DB |
| 370 | l370 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 28) | 152,5 | SPM·DB |
| 371 | l371 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 30) | 152,5 | SPM·DB |
| 372 | l372 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 31) | 152,5 | SPM·DB |
| 373 | l373 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 36) | 152,5 | SPM·DB |
| 374 | l374 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 39) | 152,5 | SPM·DB |
| 375 | l375 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 11) | 152,5 | SPM·DB |
| 376 | l376 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 12) | 152,5 | SPM·DB |
| 377 | l377 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 15) | 152,5 | SPM·DB |
| 378 | l378 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 21) | 152,5 | SPM·DB |
| 379 | l379 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 22) | 152,5 | SPM·DB |
| 380 | l380 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 27) | 152,5 | SPM·DB |
| 381 | l381 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 32) | 152,5 | SPM·DB |
| 382 | l382 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 35) | 152,5 | SPM·DB |
| 383 | l383 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 37) | 152,5 | SPM·DB |
| 384 | l384 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 39) | 152,5 | SPM·DB |
| 385 | l385 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 41) | 152,5 | SPM·DB |
| 386 | l386 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 72) | 152,5 | SPM·DB |
| 387 | l387 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 80) | 152,5 | SPM·DB |
| 388 | l388 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 81) | 152,5 | SPM·DB |
| 389 | l389 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 83) | 152,5 | SPM·DB |
| 390 | l390 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 90) | 152,5 | SPM·DB |
| 391 | l391 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs | 153 | ·P···B |
| 392 | l392 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (bis) | 153 | ·P···B |
| 393 | l393 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 9) | 153 | ·P···B |
| 394 | l394 Court-circuit et Étages — 4 lampes, 1 interrupteur (bis) | 153,5 | SPMC·B |
| 395 | l395 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 5) | 153,5 | SPMC·B |
| 396 | l396 Court-circuit et Détournement — 2 lampes, 2 interrupteurs | 154 | ·P·CDB |
| 397 | l397 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 41) | 154 | SPM··B |
| 398 | l398 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 22) | 154 | SPM·DB |
| 399 | l399 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 23) | 154 | SPM·DB |
| 400 | l400 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 25) | 154 | SPM·DB |
| 401 | l401 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 26) | 154 | SPM·DB |
| 402 | l402 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 35) | 154 | SPM·DB |
| 403 | l403 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 16) | 154 | SPM·DB |
| 404 | l404 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 17) | 154 | SPM·DB |
| 405 | l405 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 26) | 154 | SPM·DB |
| 406 | l406 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 30) | 154 | SPM·DB |
| 407 | l407 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 42) | 154 | SPM·DB |
| 408 | l408 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 45) | 154 | SPM·DB |
| 409 | l409 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 82) | 154 | SPM·DB |
| 410 | l410 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 84) | 154 | SPM·DB |
| 411 | l411 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 85) | 154 | SPM·DB |
| 412 | l412 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 87) | 154 | SPM·DB |
| 413 | l413 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 96) | 154 | SPM·DB |
| 414 | l414 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 97) | 154 | SPM·DB |
| 415 | l415 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 98) | 154 | SPM·DB |
| 416 | l416 Court-circuit et Détournement — 2 lampes, 2 interrupteurs (bis) | 154,5 | ·P·CDB |
| 417 | l417 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 4) | 154,5 | ·P···B |
| 418 | l418 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 10) | 154,5 | ·P···B |
| 419 | l419 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 11) | 154,5 | ·P···B |
| 420 | l420 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs | 154,5 | ·P···B |
| 421 | l421 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 154,5 | ·P···B |
| 422 | l422 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 154,5 | ·P···B |
| 423 | l423 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs | 155,5 | ·P·C·B |
| 424 | l424 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 16) | 155,5 | SPM·DB |
| 425 | l425 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 17) | 155,5 | SPM·DB |
| 426 | l426 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 18) | 155,5 | SPM·DB |
| 427 | l427 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 8) | 155,5 | SPM·DB |
| 428 | l428 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 9) | 155,5 | SPM·DB |
| 429 | l429 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 10) | 155,5 | SPM·DB |
| 430 | l430 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 13) | 155,5 | SPM·DB |
| 431 | l431 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 19) | 155,5 | SPM·DB |
| 432 | l432 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 20) | 155,5 | SPM·DB |
| 433 | l433 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 28) | 155,5 | SPM·DB |
| 434 | l434 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 29) | 155,5 | SPM·DB |
| 435 | l435 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 31) | 155,5 | SPM·DB |
| 436 | l436 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 33) | 155,5 | SPM·DB |
| 437 | l437 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 34) | 155,5 | SPM·DB |
| 438 | l438 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 38) | 155,5 | SPM·DB |
| 439 | l439 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 43) | 155,5 | SPM·DB |
| 440 | l440 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 44) | 155,5 | SPM·DB |
| 441 | l441 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 47) | 155,5 | SPM·DB |
| 442 | l442 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 48) | 155,5 | SPM·DB |
| 443 | l443 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 49) | 155,5 | SPM·DB |
| 444 | l444 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 52) | 155,5 | SPM·DB |
| 445 | l445 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 53) | 155,5 | SPM·DB |
| 446 | l446 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 55) | 155,5 | SPM·DB |
| 447 | l447 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 65) | 155,5 | SPM·DB |
| 448 | l448 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 66) | 155,5 | SPM·DB |
| 449 | l449 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 68) | 155,5 | SPM·DB |
| 450 | l450 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 69) | 155,5 | SPM·DB |
| 451 | l451 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 71) | 155,5 | SPM·DB |
| 452 | l452 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 73) | 155,5 | SPM·DB |
| 453 | l453 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 74) | 155,5 | SPM·DB |
| 454 | l454 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 76) | 155,5 | SPM·DB |
| 455 | l455 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 77) | 155,5 | SPM·DB |
| 456 | l456 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 78) | 155,5 | SPM·DB |
| 457 | l457 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 79) | 155,5 | SPM·DB |
| 458 | l458 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 88) | 155,5 | SPM·DB |
| 459 | l459 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 89) | 155,5 | SPM·DB |
| 460 | l460 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 93) | 155,5 | SPM·DB |
| 461 | l461 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 94) | 155,5 | SPM·DB |
| 462 | l462 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 3) | 156 | ·P···B |
| 463 | l463 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 5) | 156 | ·P···B |
| 464 | l464 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 8) | 156 | ·P···B |
| 465 | l465 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (bis) | 156 | ·P···B |
| 466 | l466 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 156 | ·P···B |
| 467 | l467 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 156 | ·P···B |
| 468 | l468 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 156 | ·P···B |
| 469 | l469 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 3) | 156,5 | SPMC·B |
| 470 | l470 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 4) | 156,5 | SPMC·B |
| 471 | l471 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 12) | 157 | SPM·DB |
| 472 | l472 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 14) | 157 | SPM·DB |
| 473 | l473 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 23) | 157 | SPM·DB |
| 474 | l474 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 59) | 157 | SPM·DB |
| 475 | l475 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 60) | 157 | SPM·DB |
| 476 | l476 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 117) | 157,5 | ·P··DB |
| 477 | l477 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 127) | 157,5 | ·P··DB |
| 478 | l478 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 19) | 158,5 | SPM·DB |
| 479 | l479 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 36) | 158,5 | SPM·DB |
| 480 | l480 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 50) | 158,5 | SPM·DB |
| 481 | l481 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 51) | 158,5 | SPM·DB |
| 482 | l482 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 54) | 158,5 | SPM·DB |
| 483 | l483 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 56) | 158,5 | SPM·DB |
| 484 | l484 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 57) | 158,5 | SPM·DB |
| 485 | l485 Court-circuit et Dérivation — 2 lampes, 2 interrupteurs (bis) | 160,5 | ·P·C·B |
| 486 | l486 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 10) | 160,5 | SPMC·B |
| 487 | l487 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 12) | 160,5 | SPMC·B |
| 488 | l488 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 13) | 161 | SPMC·B |
| 489 | l489 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 56) | 161 | SPM··B |
| 490 | l490 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 57) | 161 | SPM··B |
| 491 | l491 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 58) | 161 | SPM··B |
| 492 | l492 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 60) | 161 | SPM··B |
| 493 | l493 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 58) | 161,5 | SPM·DB |
| 494 | l494 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 61) | 161,5 | SPM·DB |
| 495 | l495 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 63) | 161,5 | SPM·DB |
| 496 | l496 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 67) | 161,5 | SPM·DB |
| 497 | l497 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 64) | 162,5 | SPM··B |
| 498 | l498 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 49) | 162,5 | SPM·DB |
| 499 | l499 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 4) | 163 | SPMC·B |
| 500 | l500 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 5) | 163 | SPMC·B |
| 501 | l501 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 6) | 163 | SPMC·B |
| 502 | l502 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 7) | 163 | SPMC·B |
| 503 | l503 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 8) | 163 | SPMC·B |
| 504 | l504 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 43) | 163 | SPM·DB |
| 505 | l505 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 64) | 163 | SPM·DB |
| 506 | l506 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 91) | 163 | SPM·DB |
| 507 | l507 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 11) | 163,5 | SPMC·B |
| 508 | l508 Détournement et Dérivation — 4 lampes, 2 interrupteurs | 163,5 | ·P··DB |
| 509 | l509 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 59) | 164 | SPM··B |
| 510 | l510 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 52) | 164 | SPM··B |
| 511 | l511 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 54) | 164 | SPM··B |
| 512 | l512 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 55) | 164 | SPM··B |
| 513 | l513 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 56) | 164 | SPM··B |
| 514 | l514 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 57) | 164 | SPM··B |
| 515 | l515 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 58) | 164 | SPM··B |
| 516 | l516 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 9) | 164,5 | SPMC·B |
| 517 | l517 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 24) | 164,5 | SPM·DB |
| 518 | l518 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 46) | 164,5 | SPM·DB |
| 519 | l519 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 62) | 164,5 | SPM·DB |
| 520 | l520 La planche de trois | 164,5 | SPM··B |
| 521 | l521 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 62) | 165,5 | SPM··B |
| 522 | l522 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 142) | 165,5 | SPM·DB |
| 523 | l523 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 148) | 165,5 | SPM·DB |
| 524 | l524 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 152) | 165,5 | SPM·DB |
| 525 | l525 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 153) | 165,5 | SPM·DB |
| 526 | l526 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 157) | 165,5 | SPM·DB |
| 527 | l527 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs | 166 | SPMC·B |
| 528 | l528 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 86) | 166 | SPM·DB |
| 529 | l529 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (bis) | 166,5 | SPMC·B |
| 530 | l530 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 3) | 166,5 | SPMC·B |
| 531 | l531 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 166,5 | ·P··DB |
| 532 | l532 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 106) | 166,5 | ·P··DB |
| 533 | l533 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 115) | 166,5 | ·P··DB |
| 534 | l534 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 116) | 166,5 | ·P··DB |
| 535 | l535 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 124) | 166,5 | ·P··DB |
| 536 | l536 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 53) | 167 | SPM··B |
| 537 | l537 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 100) | 168 | ·P··DB |
| 538 | l538 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 101) | 168 | ·P··DB |
| 539 | l539 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 102) | 168 | ·P··DB |
| 540 | l540 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 103) | 168 | ·P··DB |
| 541 | l541 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 104) | 168 | ·P··DB |
| 542 | l542 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 105) | 168 | ·P··DB |
| 543 | l543 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 108) | 168 | ·P··DB |
| 544 | l544 Détournement et Dérivation — 4 lampes, 2 interrupteurs (bis) | 169,5 | ·P··DB |
| 545 | l545 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 99) | 169,5 | ·P··DB |
| 546 | l546 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 109) | 169,5 | ·P··DB |
| 547 | l547 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 110) | 169,5 | ·P··DB |
| 548 | l548 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 112) | 169,5 | ·P··DB |
| 549 | l549 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 118) | 169,5 | ·P··DB |
| 550 | l550 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 120) | 169,5 | ·P··DB |
| 551 | l551 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 121) | 169,5 | ·P··DB |
| 552 | l552 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 122) | 169,5 | ·P··DB |
| 553 | l553 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 123) | 169,5 | ·P··DB |
| 554 | l554 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 128) | 169,5 | ·P··DB |
| 555 | l555 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 130) | 169,5 | ·P··DB |
| 556 | l556 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 3) | 169,5 | SPMC·· |
| 557 | l557 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 65) | 170 | SPM··B |
| 558 | l558 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 66) | 170 | SPM··B |
| 559 | l559 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (bis) | 170,5 | ·P·C·B |
| 560 | l560 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 3) | 170,5 | ·P·C·B |
| 561 | l561 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 4) | 170,5 | ·P·C·B |
| 562 | l562 Court-circuit et Étages — 4 lampes, 2 interrupteurs | 170,5 | SPMC·· |
| 563 | l563 Court-circuit et Étages — 4 lampes, 2 interrupteurs (bis) | 170,5 | SPMC·· |
| 564 | l564 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 125) | 171 | ·P··DB |
| 565 | l565 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 129) | 171 | ·P··DB |
| 566 | l566 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 131) | 171 | ·P··DB |
| 567 | l567 Court-circuit et Détournement — 3 lampes, 2 interrupteurs | 172 | ·P·CDB |
| 568 | l568 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 107) | 172,5 | ·P··DB |
| 569 | l569 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 111) | 172,5 | ·P··DB |
| 570 | l570 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 113) | 172,5 | ·P··DB |
| 571 | l571 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 114) | 172,5 | ·P··DB |
| 572 | l572 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 119) | 172,5 | ·P··DB |
| 573 | l573 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 44) | 174,5 | SPM·DB |
| 574 | l574 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 45) | 174,5 | SPM·DB |
| 575 | l575 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 58) | 174,5 | SPM·DB |
| 576 | l576 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 59) | 174,5 | SPM·DB |
| 577 | l577 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 60) | 174,5 | SPM·DB |
| 578 | l578 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 134) | 174,5 | SPM·DB |
| 579 | l579 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 139) | 174,5 | SPM·DB |
| 580 | l580 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 141) | 174,5 | SPM·DB |
| 581 | l581 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 50) | 176 | SPM·DB |
| 582 | l582 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 55) | 176 | SPM·DB |
| 583 | l583 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (bis) | 177 | ·P·C·B |
| 584 | l584 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (bis) | 177 | SPMCDB |
| 585 | l585 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 4) | 177 | SPMCDB |
| 586 | l586 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 3) | 177,5 | ·P·C·B |
| 587 | l587 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 4) | 177,5 | ·P·C·B |
| 588 | l588 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 47) | 177,5 | SPM·DB |
| 589 | l589 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 48) | 177,5 | SPM·DB |
| 590 | l590 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 51) | 177,5 | SPM·DB |
| 591 | l591 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 54) | 177,5 | SPM·DB |
| 592 | l592 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 132) | 177,5 | SPM·DB |
| 593 | l593 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 133) | 177,5 | SPM·DB |
| 594 | l594 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 135) | 177,5 | SPM·DB |
| 595 | l595 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 136) | 177,5 | SPM·DB |
| 596 | l596 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 137) | 177,5 | SPM·DB |
| 597 | l597 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 138) | 177,5 | SPM·DB |
| 598 | l598 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 140) | 177,5 | SPM·DB |
| 599 | l599 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 143) | 177,5 | SPM·DB |
| 600 | l600 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 144) | 177,5 | SPM·DB |
| 601 | l601 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 145) | 177,5 | SPM·DB |
| 602 | l602 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 146) | 177,5 | SPM·DB |
| 603 | l603 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 151) | 177,5 | SPM·DB |
| 604 | l604 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 160) | 177,5 | SPM·DB |
| 605 | l605 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 161) | 177,5 | SPM·DB |
| 606 | l606 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 162) | 177,5 | SPM·DB |
| 607 | l607 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 163) | 177,5 | SPM·DB |
| 608 | l608 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 164) | 177,5 | SPM·DB |
| 609 | l609 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 165) | 177,5 | SPM·DB |
| 610 | l610 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 175) | 177,5 | SPM·DB |
| 611 | l611 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 5) | 178 | ·P·C·B |
| 612 | l612 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 6) | 178,5 | SPMC·B |
| 613 | l613 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 12) | 179 | ·P···B |
| 614 | l614 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 13) | 179 | ·P···B |
| 615 | l615 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 154) | 179 | SPM·DB |
| 616 | l616 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 166) | 179 | SPM·DB |
| 617 | l617 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 168) | 179 | SPM·DB |
| 618 | l618 Cascade | 179 | SPM·DB |
| 619 | l619 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 3) | 179,5 | SPMCDB |
| 620 | l620 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 4) | 180 | ·P·C·B |
| 621 | l621 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 52) | 180,5 | SPM·DB |
| 622 | l622 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 56) | 180,5 | SPM·DB |
| 623 | l623 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 149) | 180,5 | SPM·DB |
| 624 | l624 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 150) | 180,5 | SPM·DB |
| 625 | l625 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 159) | 180,5 | SPM·DB |
| 626 | l626 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 170) | 180,5 | SPM·DB |
| 627 | l627 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 171) | 180,5 | SPM·DB |
| 628 | l628 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 173) | 180,5 | SPM·DB |
| 629 | l629 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 156) | 182 | SPM·DB |
| 630 | l630 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 158) | 182 | SPM·DB |
| 631 | l631 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 169) | 182 | SPM·DB |
| 632 | l632 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 182 | ·P···B |
| 633 | l633 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 53) | 183,5 | SPM·DB |
| 634 | l634 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 174) | 183,5 | SPM·DB |
| 635 | l635 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 14) | 185 | SPMC·B |
| 636 | l636 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 16) | 186 | SPMC·B |
| 637 | l637 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 172) | 186,5 | SPM·DB |
| 638 | l638 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 4) | 187 | SPMC·B |
| 639 | l639 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 5) | 187 | SPMC·B |
| 640 | l640 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 10) | 187 | SPMC·B |
| 641 | l641 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 11) | 187 | SPMC·B |
| 642 | l642 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 19) | 187,5 | SPMC·B |
| 643 | l643 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 20) | 187,5 | SPMC·B |
| 644 | l644 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 21) | 187,5 | SPMC·B |
| 645 | l645 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 26) | 187,5 | SPMC·B |
| 646 | l646 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 15) | 188 | SPMC·B |
| 647 | l647 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 5) | 188,5 | SPMC·B |
| 648 | l648 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 18) | 189 | SPMC·B |
| 649 | l649 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 24) | 189 | SPMC·B |
| 650 | l650 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 25) | 189 | SPMC·B |
| 651 | l651 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 57) | 189,5 | SPM·DB |
| 652 | l652 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 27) | 189,5 | SPMC·B |
| 653 | l653 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 7) | 190 | SPMC·B |
| 654 | l654 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 8) | 190 | SPMC·B |
| 655 | l655 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 13) | 190 | SPMC·B |
| 656 | l656 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 17) | 190 | SPMC·B |
| 657 | l657 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs | 190 | SPMC·B |
| 658 | l658 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 23) | 190,5 | SPMC·B |
| 659 | l659 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (bis) | 190,5 | SPMC·B |
| 660 | l660 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 5) | 190,5 | SPMC·B |
| 661 | l661 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 5) | 191 | ·P·CDB |
| 662 | l662 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 9) | 191,5 | SPMC·B |
| 663 | l663 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 22) | 192 | SPMC·B |
| 664 | l664 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 12) | 193 | SPMC·B |
| 665 | l665 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 14) | 193 | SPMC·B |
| 666 | l666 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 16) | 193 | SPMC·B |
| 667 | l667 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 6) | 193,5 | ·P·CDB |
| 668 | l668 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 7) | 193,5 | ·P·CDB |
| 669 | l669 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 4) | 193,5 | SPMC·B |
| 670 | l670 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 8) | 194 | ·P·CDB |
| 671 | l671 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 9) | 194 | ·P·CDB |
| 672 | l672 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 194 | ·P··DB |
| 673 | l673 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 3) | 195 | SPMC·B |
| 674 | l674 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 176) | 195,5 | ·P··DB |
| 675 | l675 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 177) | 195,5 | ·P··DB |
| 676 | l676 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 6) | 196 | SPMC·B |
| 677 | l677 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 15) | 196 | SPMC·B |
| 678 | l678 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 5) | 199,5 | ·P·C·B |
| 679 | l679 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 36) | 200 | SPMC·B |
| 680 | l680 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 3) | 201 | SPMCDB |
| 681 | l681 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 4) | 201 | SPMCDB |
| 682 | l682 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs | 202,5 | ·P·C·B |
| 683 | l683 Court-circuit et Détournement — 4 lampes, 2 interrupteurs | 203,5 | SPMCDB |
| 684 | l684 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 5) | 203,5 | SPMCDB |
| 685 | l685 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 13) | 203,5 | SPMC·B |
| 686 | l686 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 204,5 | ·P·C·B |
| 687 | l687 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 204,5 | ·P·C·B |
| 688 | l688 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 10) | 205 | ·P·C·B |
| 689 | l689 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (bis) | 205,5 | SPMCDB |
| 690 | l690 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 6) | 205,5 | ·P·C·B |
| 691 | l691 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 7) | 205,5 | SPMCDB |
| 692 | l692 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 9) | 206 | ·P·C·B |
| 693 | l693 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 6) | 207 | ·P·C·B |
| 694 | l694 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (bis) | 207 | ·P·C·B |
| 695 | l695 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 7) | 207 | ·P·C·B |
| 696 | l696 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 6) | 207 | SPMCDB |
| 697 | l697 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 63) | 207,5 | SPM··B |
| 698 | l698 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 207,5 | ·P·C·B |
| 699 | l699 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 207,5 | ·P·C·B |
| 700 | l700 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 43) | 209,5 | SPMC·B |
| 701 | l701 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 46) | 209,5 | SPMC·B |
| 702 | l702 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 28) | 212 | SPMC·B |
| 703 | l703 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 29) | 212 | SPMC·B |
| 704 | l704 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 30) | 212 | SPMC·B |
| 705 | l705 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 31) | 212 | SPMC·B |
| 706 | l706 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 32) | 212 | SPMC·B |
| 707 | l707 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 33) | 212 | SPMC·B |
| 708 | l708 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 34) | 212 | SPMC·B |
| 709 | l709 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 41) | 212,5 | SPMC·B |
| 710 | l710 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 42) | 212,5 | SPMC·B |
| 711 | l711 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 44) | 212,5 | SPMC·B |
| 712 | l712 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 47) | 213 | SPMC·B |
| 713 | l713 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 49) | 213 | SPMC·B |
| 714 | l714 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 37) | 213,5 | SPMC·B |
| 715 | l715 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 35) | 215 | SPMC·B |
| 716 | l716 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 8) | 215 | SPMC·B |
| 717 | l717 Le grand tableau | 215 | SPM··B |
| 718 | l718 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 9) | 215,5 | SPMC·B |
| 719 | l719 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 10) | 215,5 | SPMC·B |
| 720 | l720 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 11) | 215,5 | SPMC·B |
| 721 | l721 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 18) | 216 | ·P·C·B |
| 722 | l722 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 38) | 216,5 | SPMC·B |
| 723 | l723 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 39) | 216,5 | SPMC·B |
| 724 | l724 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 40) | 216,5 | SPMC·B |
| 725 | l725 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 25) | 216,5 | SPMCDB |
| 726 | l726 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 28) | 217 | SPMCDB |
| 727 | l727 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 48) | 217,5 | SPMC·B |
| 728 | l728 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 14) | 218 | ·P·CDB |
| 729 | l729 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 70) | 218,5 | SPM·DB |
| 730 | l730 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 10) | 219,5 | ·P·CDB |
| 731 | l731 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 16) | 219,5 | ·P·CDB |
| 732 | l732 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 12) | 220,5 | ·P·CDB |
| 733 | l733 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 9) | 221 | ·P·CDB |
| 734 | l734 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 17) | 221 | ·P·CDB |
| 735 | l735 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 18) | 221 | ·P·CDB |
| 736 | l736 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 25) | 223 | SPM·DB |
| 737 | l737 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 23) | 223 | SPMCDB |
| 738 | l738 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 52) | 223 | SPMC·B |
| 739 | l739 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 11) | 223,5 | ·P·CDB |
| 740 | l740 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 13) | 224 | ·P·CDB |
| 741 | l741 Le défi final | 224 | SPM·DB |
| 742 | l742 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 92) | 224,5 | SPM·DB |
| 743 | l743 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 14) | 225,5 | ·P···B |
| 744 | l744 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 19) | 225,5 | SPMCDB |
| 745 | l745 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 20) | 226 | SPMCDB |
| 746 | l746 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 21) | 226 | SPMCDB |
| 747 | l747 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 27) | 226 | SPMCDB |
| 748 | l748 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 46) | 227 | SPM·DB |
| 749 | l749 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 24) | 228,5 | SPMCDB |
| 750 | l750 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 26) | 228,5 | SPMCDB |
| 751 | l751 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 29) | 229 | SPMCDB |
| 752 | l752 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 155) | 230 | SPM·DB |
| 753 | l753 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 11) | 230 | ·P·C·B |
| 754 | l754 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 13) | 230,5 | ·P·C·B |
| 755 | l755 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 14) | 230,5 | ·P·C·B |
| 756 | l756 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 16) | 231 | ·P·C·B |
| 757 | l757 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 12) | 231,5 | ·P·C·B |
| 758 | l758 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 167) | 233 | SPM·DB |
| 759 | l759 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 14) | 233 | ·P·C·B |
| 760 | l760 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 147) | 237,5 | SPM·DB |
| 761 | l761 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 178) | 240,5 | ·P··DB |
| 762 | l762 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 51) | 241 | SPMC·B |
| 763 | l763 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 53) | 242 | SPMC·B |
| 764 | l764 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 31) | 244 | ·P·CDB |
| 765 | l765 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 15) | 244,5 | SPMC·B |
| 766 | l766 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 246,5 | ·P·C·B |
| 767 | l767 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 34) | 246,5 | ·P·CDB |
| 768 | l768 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 35) | 246,5 | ·P·CDB |
| 769 | l769 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 37) | 247 | ·P·CDB |
| 770 | l770 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 38) | 247 | ·P·CDB |
| 771 | l771 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 126) | 249 | ·P··DB |
| 772 | l772 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 61) | 253 | SPM·DB |
| 773 | l773 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 261,5 | ·P··DB |
| 774 | l774 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 8) | 261,5 | ·P·CDB |
| 775 | l775 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 263 | ·P·C·B |
| 776 | l776 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 19) | 264 | ·P·C·B |
| 777 | l777 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 22) | 265 | SPMCDB |
| 778 | l778 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 50) | 271,5 | SPMC·B |
| 779 | l779 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 15) | 281 | ·P·CDB |
| 780 | l780 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 15) | 281,5 | ·P·C·B |
| 781 | l781 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 45) | 287,5 | SPMC·B |
| 782 | l782 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 12) | 290,5 | SPMC·B |
| 783 | l783 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 32) | 293,5 | ·P·CDB |
| 784 | l784 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 39) | 295 | ·P·CDB |
| 785 | l785 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 17) | 295,5 | ·P·C·B |
| 786 | l786 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 30) | 297,5 | ·P·CDB |
| 787 | l787 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 36) | 297,5 | ·P·CDB |
| 788 | l788 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 33) | 299,5 | ·P·CDB |

