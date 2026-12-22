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
Une troisième règle, « **danger avant détournement** », est **elle aussi
calibrée dans les poids** : le surbonus « détournement subtil » (lampe
court-circuitée pendant que la pile reste saine — défaut invisible, rien ne
chauffe, contrairement au court-circuit qui s'annonce) place le premier
détournement (rang 38, « Cache-cache »)
immédiatement derrière le premier danger (rang 37). Le tri
canonique produit donc la séquence didactique **sans aucune entorse au score
croissant** ni réordonnancement après tri.

## Séquence didactique de tête (niveaux 1 → 8)

| # | Niveau | Notion introduite | Page de tutoriel |
| --- | --- | --- | --- |
| 1 | l1 La lampe éternelle | circuit en boucle, pile, ampoule | objectif + pile + lampe + circuit + scene3d + schema |
| 2 | l2 À la suite | série (même courant partout) | serie |
| 3 | l3 Deux routes indépendantes | dérivation (branches indépendantes) | derivation |
| 4 | l4 La première lampe | interrupteur | interrupteur |
| 5 | l5 Les jumelles | interrupteur général en série | — |
| 6 | l6 Série — 3 lampes | série à trois lampes | — |
| 7 | l7 En dérivation | interrupteur général en dérivation | — |
| 8 | l8 Un interrupteur, une lampe | commande sélective sur une branche | — |

Ces scores sont croissants (15 → … → 46) : la séquence didactique **est** cohérente avec le score, aucune dérogation n'est nécessaire. Les pages du tutoriel sont débloquées par les niveaux pourvoyeurs (l1 ×6, l2, l3, l4, l37, l38) — le dernier rang ajouté, « lampe court-circuitée », par le premier niveau de détournement, juste après le premier danger.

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
| 38 | l38 Cache-cache | 81 | SPM·D· |
| 39 | l39 La veilleuse | 81,5 | SPM··B |
| 40 | l40 Étages et Dérivation — 4 lampes, 1 interrupteur (bis) | 84,5 | SPM··· |
| 41 | l41 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 3) | 84,5 | SPM··· |
| 42 | l42 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 4) | 84,5 | SPM··· |
| 43 | l43 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 5) | 84,5 | SPM··· |
| 44 | l44 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 8) | 84,5 | SPM··· |
| 45 | l45 Dérivation et Multi-branches — 4 lampes | 86 | ·P···B |
| 46 | l46 Deux paires | 86 | ·P···B |
| 47 | l47 Étages et Dérivation — 4 lampes, 1 interrupteur | 86 | SPM··· |
| 48 | l48 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 6) | 86 | SPM··· |
| 49 | l49 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 7) | 86 | SPM··· |
| 50 | l50 Dérivation et Multi-branches — 2 lampes, 2 interrupteurs | 86,5 | ·P···B |
| 51 | l51 Commandes séparées et Étages — 4 lampes, 1 interrupteur | 87,5 | SPM··· |
| 52 | l52 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 3) | 87,5 | SPM··· |
| 53 | l53 Le chef d’orchestre | 87,5 | SPM··· |
| 54 | l54 Commandes séparées et Dérivation — 2 lampes, 2 interrupteurs | 89,5 | ·P···B |
| 55 | l55 Commandes séparées et Étages — 4 lampes, 1 interrupteur (bis) | 90,5 | SPM··· |
| 56 | l56 Le labyrinthe | 90,5 | SPM··· |
| 57 | l57 Étages et Dérivation — 3 lampes, 2 interrupteurs | 91 | SPM··· |
| 58 | l58 Étages et Dérivation — 3 lampes, 2 interrupteurs (bis) | 91 | SPM··· |
| 59 | l59 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 3) | 92,5 | SPM··· |
| 60 | l60 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 4) | 92,5 | SPM··· |
| 61 | l61 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 5) | 92,5 | SPM··· |
| 62 | l62 Le tandem à deux clés | 92,5 | SPM··· |
| 63 | l63 Court-circuit et Étages — 2 lampes, 1 interrupteur | 94 | SPMC·· |
| 64 | l64 Étages et Dérivation — 4 lampes (variante 4) | 94 | SPM··B |
| 65 | l65 Étages et Dérivation — 4 lampes (variante 5) | 94 | SPM··B |
| 66 | l66 Commandes séparées et Étages — 3 lampes, 2 interrupteurs | 94 | SPM··· |
| 67 | l67 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (bis) | 94 | SPM··· |
| 68 | l68 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 5) | 94 | SPM··· |
| 69 | l69 Deux montages secrets | 94 | SPM··· |
| 70 | l70 Poste de contrôle | 94,5 | ·P···B |
| 71 | l71 Détournement et Étages — 3 lampes, 1 interrupteur | 95,5 | SPM·D· |
| 72 | l72 Détournement et Commandes séparées — 3 lampes, 1 interrupteur | 95,5 | SPM·D· |
| 73 | l73 Le détour | 95,5 | SPM·D· |
| 74 | l74 Étage et bureau | 97 | SPM··· |
| 75 | l75 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 3) | 97 | SPM··· |
| 76 | l76 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 4) | 97 | SPM··· |
| 77 | l77 Dérivation et Multi-branches — 4 lampes, 1 interrupteur | 97,5 | ·P···B |
| 78 | l78 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 3) | 101 | ·P···B |
| 79 | l79 La pyramide | 102,5 | SPM··B |
| 80 | l80 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 9) | 102,5 | SPM··B |
| 81 | l81 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 11) | 102,5 | SPM··B |
| 82 | l82 Triple verrou | 103,5 | S····· |
| 83 | l83 Court-circuit et Dérivation — 2 lampes, 1 interrupteur | 104 | ·P·C·B |
| 84 | l84 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs | 104 | ·P···B |
| 85 | l85 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (bis) | 104 | ·P···B |
| 86 | l86 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 10) | 105,5 | SPM··B |
| 87 | l87 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 12) | 105,5 | SPM··B |
| 88 | l88 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 13) | 105,5 | SPM··B |
| 89 | l89 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 14) | 105,5 | SPM··B |
| 90 | l90 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 15) | 105,5 | SPM··B |
| 91 | l91 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 16) | 107 | SPM··B |
| 92 | l92 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 17) | 107 | SPM··B |
| 93 | l93 Le quatuor | 108 | ·P···B |
| 94 | l94 Court-circuit et Étages — 3 lampes, 1 interrupteur | 108,5 | SPMC·· |
| 95 | l95 Détournement et Commandes séparées — 3 lampes, 1 interrupteur (bis) | 108,5 | ·P··DB |
| 96 | l96 Détournement et Commandes séparées — 3 lampes, 1 interrupteur (variante 3) | 108,5 | ·P··DB |
| 97 | l97 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 6) | 108,5 | SPM··B |
| 98 | l98 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 7) | 108,5 | SPM··B |
| 99 | l99 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 8) | 108,5 | SPM··B |
| 100 | l100 Étages et Dérivation — 4 lampes, 1 interrupteur (variante 18) | 108,5 | SPM··B |
| 101 | l101 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 4) | 108,5 | SPM··B |
| 102 | l102 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 5) | 108,5 | SPM··B |
| 103 | l103 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 6) | 109 | SPM··B |
| 104 | l104 Série — 4 lampes, 2 interrupteurs | 110 | S····· |
| 105 | l105 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 10) | 110,5 | SPM··B |
| 106 | l106 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (bis) | 111,5 | SPM·D· |
| 107 | l107 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 4) | 111,5 | SPM·D· |
| 108 | l108 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 7) | 112 | SPM··B |
| 109 | l109 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 8) | 112 | SPM··B |
| 110 | l110 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 6) | 112 | SPM··B |
| 111 | l111 L’autoroute | 113,5 | SPM·DB |
| 112 | l112 Étages et Dérivation — 3 lampes, 2 interrupteurs (variante 9) | 113,5 | SPM··B |
| 113 | l113 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs | 114,5 | SPM·D· |
| 114 | l114 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 3) | 114,5 | SPM·D· |
| 115 | l115 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 7) | 115 | SPM··B |
| 116 | l116 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 8) | 115 | SPM··B |
| 117 | l117 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 9) | 115 | SPM··B |
| 118 | l118 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 10) | 115 | SPM··B |
| 119 | l119 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 12) | 115 | SPM··B |
| 120 | l120 Une libre, deux commandées | 115 | SPM··B |
| 121 | l121 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 115 | SPM··· |
| 122 | l122 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 115 | SPM··· |
| 123 | l123 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 13) | 115 | SPM··· |
| 124 | l124 Commandes séparées et Étages — 3 lampes, 2 interrupteurs (variante 11) | 116,5 | SPM··B |
| 125 | l125 Étages et Dérivation — 4 lampes, 2 interrupteurs | 118 | SPM··· |
| 126 | l126 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 10) | 118 | SPM··· |
| 127 | l127 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 11) | 118 | SPM··· |
| 128 | l128 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 12) | 118 | SPM··· |
| 129 | l129 Commandes séparées et Étages — 4 lampes, 2 interrupteurs | 118 | SPM··· |
| 130 | l130 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 8) | 118 | SPM··· |
| 131 | l131 Dérivation et Multi-branches — 4 lampes, 1 interrupteur (bis) | 119,5 | ·P···B |
| 132 | l132 Dérivation et Multi-branches — 4 lampes, 1 interrupteur (variante 3) | 119,5 | ·P···B |
| 133 | l133 Détournement et Étages — 4 lampes, 1 interrupteur (bis) | 119,5 | SPM·D· |
| 134 | l134 Détournement et Étages — 4 lampes, 1 interrupteur (variante 3) | 119,5 | SPM·D· |
| 135 | l135 Étages et Dérivation — 4 lampes, 2 interrupteurs (bis) | 119,5 | SPM··· |
| 136 | l136 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 119,5 | SPM··· |
| 137 | l137 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 119,5 | SPM··· |
| 138 | l138 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 15) | 119,5 | SPM··· |
| 139 | l139 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 121 | SPM··· |
| 140 | l140 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 121 | SPM··· |
| 141 | l141 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 9) | 121 | SPM··· |
| 142 | l142 Court-circuit et Dérivation — 3 lampes, 1 interrupteur | 121,5 | ·P·C·B |
| 143 | l143 Court-circuit et Étages — 1 lampe, 2 interrupteurs | 122 | SPMC·· |
| 144 | l144 Court-circuit et Étages — 1 lampe, 2 interrupteurs (bis) | 122 | SPMC·· |
| 145 | l145 Le danger | 122,5 | SPMC·· |
| 146 | l146 Détournement et Étages — 4 lampes, 1 interrupteur | 122,5 | SPM·D· |
| 147 | l147 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (bis) | 122,5 | SPM··· |
| 148 | l148 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 13) | 122,5 | SPM··· |
| 149 | l149 Détournement et Commandes séparées — 4 lampes, 1 interrupteur | 124 | SPM·D· |
| 150 | l150 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (bis) | 124 | SPM·D· |
| 151 | l151 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 7) | 124 | SPM··· |
| 152 | l152 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 10) | 124 | SPM··· |
| 153 | l153 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 11) | 124 | SPM··· |
| 154 | l154 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 12) | 124 | SPM··· |
| 155 | l155 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 3) | 125 | SPMC·· |
| 156 | l156 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 3) | 125,5 | SPM··· |
| 157 | l157 Détournement et Étages — 3 lampes, 2 interrupteurs (bis) | 126 | SPM·D· |
| 158 | l158 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 4) | 126 | ·P···B |
| 159 | l159 Dérivation et Multi-branches — 3 lampes, 2 interrupteurs (variante 5) | 126 | ·P···B |
| 160 | l160 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 4) | 126 | SPM·D· |
| 161 | l161 Détournement et Étages — 3 lampes, 2 interrupteurs | 126 | SPM·D· |
| 162 | l162 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 6) | 127 | SPM··· |
| 163 | l163 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 9) | 127 | SPM··· |
| 164 | l164 Court-circuit et Étages — 2 lampes, 2 interrupteurs | 127,5 | SPMC·· |
| 165 | l165 Court-circuit et Étages — 2 lampes, 2 interrupteurs (bis) | 127,5 | SPMC·· |
| 166 | l166 Quatuor commandé | 127,5 | SPM··B |
| 167 | l167 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 3) | 129 | SPM·D· |
| 168 | l168 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 3) | 129 | SPM·D· |
| 169 | l169 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 4) | 129 | SPM·D· |
| 170 | l170 Commandes séparées et Dérivation — 3 lampes, 2 interrupteurs | 129 | ·P···B |
| 171 | l171 Court-circuit et Étages — 3 lampes, 1 interrupteur (bis) | 129,5 | SPMC·B |
| 172 | l172 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 14) | 130 | SPM··· |
| 173 | l173 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 5) | 130 | SPM··· |
| 174 | l174 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 5) | 130,5 | SPM·D· |
| 175 | l175 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 6) | 130,5 | SPM·D· |
| 176 | l176 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 7) | 130,5 | SPM·D· |
| 177 | l177 Commandes séparées et Étages — 4 lampes, 1 interrupteur (variante 9) | 130,5 | SPM··B |
| 178 | l178 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs | 132 | SPM·D· |
| 179 | l179 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (bis) | 132 | SPM·D· |
| 180 | l180 Détournement et Commandes séparées — 2 lampes, 2 interrupteurs (variante 5) | 132,5 | SPM·DB |
| 181 | l181 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 4) | 132,5 | ·P··DB |
| 182 | l182 Court-circuit et Dérivation — 1 lampe, 2 interrupteurs | 133 | ·P·C·B |
| 183 | l183 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 4) | 133 | SPM··· |
| 184 | l184 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 25) | 133 | SPM··B |
| 185 | l185 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 3) | 135,5 | ·P··DB |
| 186 | l186 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 17) | 136 | SPM··B |
| 187 | l187 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 21) | 136 | SPM··B |
| 188 | l188 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 22) | 136 | SPM··B |
| 189 | l189 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 24) | 136 | SPM··B |
| 190 | l190 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 25) | 136 | SPM··B |
| 191 | l191 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 27) | 136 | SPM··B |
| 192 | l192 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 28) | 136 | SPM··B |
| 193 | l193 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 29) | 136 | SPM··B |
| 194 | l194 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 33) | 136 | SPM··B |
| 195 | l195 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 34) | 136 | SPM··B |
| 196 | l196 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 37) | 136 | SPM··B |
| 197 | l197 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 52) | 136 | SPM··B |
| 198 | l198 Court-circuit et Étages — 4 lampes, 1 interrupteur | 137 | SPMC·· |
| 199 | l199 Détournement et Étages — 4 lampes, 1 interrupteur (variante 10) | 137,5 | SPM·DB |
| 200 | l200 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 16) | 137,5 | SPM··B |
| 201 | l201 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 18) | 137,5 | SPM··B |
| 202 | l202 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 19) | 137,5 | SPM··B |
| 203 | l203 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 20) | 137,5 | SPM··B |
| 204 | l204 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 30) | 137,5 | SPM··B |
| 205 | l205 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 36) | 137,5 | SPM··B |
| 206 | l206 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 49) | 137,5 | SPM··B |
| 207 | l207 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 50) | 137,5 | SPM··B |
| 208 | l208 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 53) | 137,5 | SPM··B |
| 209 | l209 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 55) | 137,5 | SPM··B |
| 210 | l210 Court-circuit et Dérivation — 2 lampes, 2 interrupteurs | 138 | ·P·C·B |
| 211 | l211 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 9) | 139 | ·P··DB |
| 212 | l212 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 10) | 139 | ·P··DB |
| 213 | l213 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 23) | 139 | SPM··B |
| 214 | l214 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 26) | 139 | SPM··B |
| 215 | l215 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 32) | 139 | SPM··B |
| 216 | l216 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 39) | 139 | SPM··B |
| 217 | l217 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 40) | 139 | SPM··B |
| 218 | l218 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 42) | 139 | SPM··B |
| 219 | l219 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 45) | 139 | SPM··B |
| 220 | l220 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 46) | 139 | SPM··B |
| 221 | l221 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 47) | 139 | SPM··B |
| 222 | l222 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 48) | 139 | SPM··B |
| 223 | l223 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 51) | 139 | SPM··B |
| 224 | l224 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 14) | 139 | SPM··B |
| 225 | l225 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 15) | 139 | SPM··B |
| 226 | l226 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 16) | 139 | SPM··B |
| 227 | l227 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 17) | 139 | SPM··B |
| 228 | l228 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 21) | 139 | SPM··B |
| 229 | l229 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 23) | 139 | SPM··B |
| 230 | l230 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 27) | 139 | SPM··B |
| 231 | l231 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 28) | 139 | SPM··B |
| 232 | l232 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 35) | 139 | SPM··B |
| 233 | l233 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 37) | 139 | SPM··B |
| 234 | l234 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 45) | 139 | SPM··B |
| 235 | l235 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 51) | 139 | SPM··B |
| 236 | l236 Court-circuit et Commandes séparées — 2 lampes, 2 interrupteurs | 140,5 | ·P·C·B |
| 237 | l237 Détournement et Étages — 4 lampes, 1 interrupteur (variante 4) | 140,5 | SPM·DB |
| 238 | l238 Détournement et Étages — 4 lampes, 1 interrupteur (variante 5) | 140,5 | SPM·DB |
| 239 | l239 Détournement et Étages — 4 lampes, 1 interrupteur (variante 6) | 140,5 | SPM·DB |
| 240 | l240 Détournement et Étages — 4 lampes, 1 interrupteur (variante 9) | 140,5 | SPM·DB |
| 241 | l241 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 5) | 140,5 | SPM·DB |
| 242 | l242 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 7) | 140,5 | SPM·DB |
| 243 | l243 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 10) | 140,5 | SPM·DB |
| 244 | l244 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 43) | 140,5 | SPM··B |
| 245 | l245 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 44) | 140,5 | SPM··B |
| 246 | l246 Détournement et Étages — 4 lampes, 1 interrupteur (variante 7) | 142 | SPM·DB |
| 247 | l247 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 8) | 142 | ·P··DB |
| 248 | l248 Court-circuit et Étages — 3 lampes, 2 interrupteurs | 142 | SPMC·· |
| 249 | l249 Court-circuit et Étages — 3 lampes, 2 interrupteurs (bis) | 142 | SPMC·· |
| 250 | l250 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 31) | 142 | SPM··B |
| 251 | l251 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 38) | 142 | SPM··B |
| 252 | l252 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 18) | 142 | SPM··B |
| 253 | l253 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 22) | 142 | SPM··B |
| 254 | l254 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 24) | 142 | SPM··B |
| 255 | l255 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 29) | 142 | SPM··B |
| 256 | l256 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 32) | 142 | SPM··B |
| 257 | l257 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 33) | 142 | SPM··B |
| 258 | l258 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 34) | 142 | SPM··B |
| 259 | l259 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 36) | 142 | SPM··B |
| 260 | l260 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 43) | 142 | SPM··B |
| 261 | l261 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 46) | 142 | SPM··B |
| 262 | l262 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 47) | 142 | SPM··B |
| 263 | l263 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 48) | 142 | SPM··B |
| 264 | l264 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 49) | 142 | SPM··B |
| 265 | l265 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 50) | 142 | SPM··B |
| 266 | l266 Court-circuit et Dérivation — 3 lampes, 1 interrupteur (bis) | 143,5 | ·P·C·B |
| 267 | l267 Détournement et Étages — 4 lampes, 1 interrupteur (variante 8) | 143,5 | SPM·DB |
| 268 | l268 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 6) | 143,5 | SPM·DB |
| 269 | l269 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 8) | 143,5 | SPM·DB |
| 270 | l270 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 9) | 143,5 | SPM·DB |
| 271 | l271 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 26) | 143,5 | SPM··B |
| 272 | l272 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 42) | 143,5 | SPM··B |
| 273 | l273 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 10) | 144 | SPM·DB |
| 274 | l274 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 3) | 144 | SPMC·· |
| 275 | l275 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 11) | 145 | SPM·DB |
| 276 | l276 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 35) | 145 | SPM··B |
| 277 | l277 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 41) | 145 | SPM··B |
| 278 | l278 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 30) | 145 | SPM··B |
| 279 | l279 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 31) | 145 | SPM··B |
| 280 | l280 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 38) | 145 | SPM··B |
| 281 | l281 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 39) | 145 | SPM··B |
| 282 | l282 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 4) | 145,5 | SPMC·B |
| 283 | l283 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 5) | 145,5 | SPMC·B |
| 284 | l284 Court-circuit et Étages — 2 lampes, 2 interrupteurs (variante 6) | 146,5 | SPMC·B |
| 285 | l285 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 44) | 146,5 | SPM··B |
| 286 | l286 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 19) | 146,5 | SPM··B |
| 287 | l287 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 20) | 146,5 | SPM··B |
| 288 | l288 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 5) | 147 | SPM·DB |
| 289 | l289 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 6) | 147 | SPM·DB |
| 290 | l290 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 7) | 147 | SPM·DB |
| 291 | l291 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 13) | 147 | SPM·DB |
| 292 | l292 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 20) | 147 | SPM·DB |
| 293 | l293 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 25) | 147 | SPM·DB |
| 294 | l294 Deux ponts | 147 | SPM·DB |
| 295 | l295 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 54) | 148 | SPM··B |
| 296 | l296 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 40) | 148 | SPM··B |
| 297 | l297 Le moulin | 148 | SPM··B |
| 298 | l298 La forteresse | 148,5 | SPM·DB |
| 299 | l299 Court-circuit et Dérivation — 4 lampes, 1 interrupteur | 148,5 | ·P·C·B |
| 300 | l300 Court-circuit et Commandes séparées — 2 lampes, 2 interrupteurs (bis) | 149 | SPMC·B |
| 301 | l301 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 61) | 149 | SPM··B |
| 302 | l302 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 8) | 150 | SPM·DB |
| 303 | l303 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 9) | 150 | SPM·DB |
| 304 | l304 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 11) | 150 | SPM·DB |
| 305 | l305 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 12) | 150 | SPM·DB |
| 306 | l306 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 14) | 150 | SPM·DB |
| 307 | l307 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 15) | 150 | SPM·DB |
| 308 | l308 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 16) | 150 | SPM·DB |
| 309 | l309 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 17) | 150 | SPM·DB |
| 310 | l310 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 18) | 150 | SPM·DB |
| 311 | l311 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 19) | 150 | SPM·DB |
| 312 | l312 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 26) | 150 | SPM·DB |
| 313 | l313 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 6) | 150 | SPM·D· |
| 314 | l314 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 9) | 150 | SPM·D· |
| 315 | l315 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 6) | 150 | ·P···B |
| 316 | l316 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 21) | 151,5 | SPM·DB |
| 317 | l317 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 22) | 151,5 | SPM·DB |
| 318 | l318 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 23) | 151,5 | SPM·DB |
| 319 | l319 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 7) | 151,5 | ·P···B |
| 320 | l320 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 59) | 152 | SPM··B |
| 321 | l321 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 60) | 152 | SPM··B |
| 322 | l322 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 61) | 152 | SPM··B |
| 323 | l323 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 24) | 153 | SPM·DB |
| 324 | l324 La double ruse | 153 | SPM·DB |
| 325 | l325 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs | 153 | ·P···B |
| 326 | l326 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (bis) | 153 | ·P···B |
| 327 | l327 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 9) | 153 | ·P···B |
| 328 | l328 Court-circuit et Étages — 4 lampes, 1 interrupteur (bis) | 153,5 | SPMC·B |
| 329 | l329 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 5) | 153,5 | SPMC·B |
| 330 | l330 Court-circuit et Détournement — 2 lampes, 2 interrupteurs | 154 | ·P·CDB |
| 331 | l331 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 41) | 154 | SPM··B |
| 332 | l332 Court-circuit et Détournement — 2 lampes, 2 interrupteurs (bis) | 154,5 | ·P·CDB |
| 333 | l333 Détournement et Dérivation — 4 lampes, 1 interrupteur | 154,5 | ·P··DB |
| 334 | l334 Détournement et Dérivation — 4 lampes, 1 interrupteur (bis) | 154,5 | ·P··DB |
| 335 | l335 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 8) | 154,5 | SPM·D· |
| 336 | l336 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 10) | 154,5 | SPM·D· |
| 337 | l337 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 4) | 154,5 | ·P···B |
| 338 | l338 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 10) | 154,5 | ·P···B |
| 339 | l339 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 11) | 154,5 | ·P···B |
| 340 | l340 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs | 154,5 | ·P···B |
| 341 | l341 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 154,5 | ·P···B |
| 342 | l342 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 154,5 | ·P···B |
| 343 | l343 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs | 155,5 | ·P·C·B |
| 344 | l344 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 3) | 156 | SPM·D· |
| 345 | l345 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 5) | 156 | SPM·D· |
| 346 | l346 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 7) | 156 | SPM·D· |
| 347 | l347 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 5) | 156 | SPM·D· |
| 348 | l348 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 6) | 156 | SPM·D· |
| 349 | l349 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 3) | 156 | ·P···B |
| 350 | l350 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 5) | 156 | ·P···B |
| 351 | l351 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 8) | 156 | ·P···B |
| 352 | l352 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (bis) | 156 | ·P···B |
| 353 | l353 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 156 | ·P···B |
| 354 | l354 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 156 | ·P···B |
| 355 | l355 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 156 | ·P···B |
| 356 | l356 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 3) | 156,5 | SPMC·B |
| 357 | l357 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 4) | 156,5 | SPMC·B |
| 358 | l358 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 12) | 157,5 | ·P··DB |
| 359 | l359 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 13) | 157,5 | ·P··DB |
| 360 | l360 Détournement et Commandes séparées — 4 lampes, 1 interrupteur (variante 14) | 157,5 | ·P··DB |
| 361 | l361 Détournement et Étages — 4 lampes, 2 interrupteurs | 157,5 | SPM·D· |
| 362 | l362 Détournement et Étages — 4 lampes, 2 interrupteurs (bis) | 157,5 | SPM·D· |
| 363 | l363 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 3) | 157,5 | SPM·D· |
| 364 | l364 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 4) | 157,5 | SPM·D· |
| 365 | l365 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 4) | 159 | SPM·D· |
| 366 | l366 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 11) | 159 | SPM·D· |
| 367 | l367 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 7) | 159 | SPM·D· |
| 368 | l368 Court-circuit et Dérivation — 2 lampes, 2 interrupteurs (bis) | 160,5 | ·P·C·B |
| 369 | l369 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 10) | 160,5 | SPMC·B |
| 370 | l370 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 12) | 160,5 | SPMC·B |
| 371 | l371 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 13) | 161 | SPMC·B |
| 372 | l372 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 56) | 161 | SPM··B |
| 373 | l373 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 57) | 161 | SPM··B |
| 374 | l374 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 58) | 161 | SPM··B |
| 375 | l375 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 60) | 161 | SPM··B |
| 376 | l376 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs | 162 | SPM·D· |
| 377 | l377 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 64) | 162,5 | SPM··B |
| 378 | l378 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 4) | 163 | SPMC·B |
| 379 | l379 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 5) | 163 | SPMC·B |
| 380 | l380 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 6) | 163 | SPMC·B |
| 381 | l381 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 7) | 163 | SPMC·B |
| 382 | l382 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 8) | 163 | SPMC·B |
| 383 | l383 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 11) | 163,5 | SPMC·B |
| 384 | l384 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 27) | 164 | ·P··DB |
| 385 | l385 Détournement et Commandes séparées — 3 lampes, 2 interrupteurs (variante 28) | 164 | ·P··DB |
| 386 | l386 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 59) | 164 | SPM··B |
| 387 | l387 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 52) | 164 | SPM··B |
| 388 | l388 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 54) | 164 | SPM··B |
| 389 | l389 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 55) | 164 | SPM··B |
| 390 | l390 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 56) | 164 | SPM··B |
| 391 | l391 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 57) | 164 | SPM··B |
| 392 | l392 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 58) | 164 | SPM··B |
| 393 | l393 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 9) | 164,5 | SPMC·B |
| 394 | l394 La planche de trois | 164,5 | SPM··B |
| 395 | l395 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (bis) | 165 | SPM·D· |
| 396 | l396 Détournement et Étages — 4 lampes, 1 interrupteur (variante 11) | 165,5 | SPM·DB |
| 397 | l397 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 62) | 165,5 | SPM··B |
| 398 | l398 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs | 166 | SPMC·B |
| 399 | l399 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (bis) | 166,5 | SPMC·B |
| 400 | l400 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 3) | 166,5 | SPMC·B |
| 401 | l401 Commandes séparées et Étages — 4 lampes, 2 interrupteurs (variante 53) | 167 | SPM··B |
| 402 | l402 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 18) | 168 | SPM·DB |
| 403 | l403 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 24) | 168 | SPM·DB |
| 404 | l404 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 40) | 168 | SPM·DB |
| 405 | l405 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 75) | 168 | SPM·DB |
| 406 | l406 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 95) | 168 | SPM·DB |
| 407 | l407 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 3) | 169,5 | SPMC·· |
| 408 | l408 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 65) | 170 | SPM··B |
| 409 | l409 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 66) | 170 | SPM··B |
| 410 | l410 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (bis) | 170,5 | ·P·C·B |
| 411 | l411 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 3) | 170,5 | ·P·C·B |
| 412 | l412 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 4) | 170,5 | ·P·C·B |
| 413 | l413 Court-circuit et Étages — 4 lampes, 2 interrupteurs | 170,5 | SPMC·· |
| 414 | l414 Court-circuit et Étages — 4 lampes, 2 interrupteurs (bis) | 170,5 | SPMC·· |
| 415 | l415 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 13) | 171 | SPM·DB |
| 416 | l416 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 27) | 171 | SPM·DB |
| 417 | l417 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 29) | 171 | SPM·DB |
| 418 | l418 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 32) | 171 | SPM·DB |
| 419 | l419 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 33) | 171 | SPM·DB |
| 420 | l420 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 34) | 171 | SPM·DB |
| 421 | l421 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 37) | 171 | SPM·DB |
| 422 | l422 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 40) | 171 | SPM·DB |
| 423 | l423 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 41) | 171 | SPM·DB |
| 424 | l424 Détournement et Étages — 3 lampes, 2 interrupteurs (variante 11) | 172 | SPM·DB |
| 425 | l425 Court-circuit et Détournement — 3 lampes, 2 interrupteurs | 172 | ·P·CDB |
| 426 | l426 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 38) | 172,5 | SPM·DB |
| 427 | l427 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 42) | 172,5 | SPM·DB |
| 428 | l428 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 14) | 174 | SPM·DB |
| 429 | l429 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 15) | 174 | SPM·DB |
| 430 | l430 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 20) | 174 | SPM·DB |
| 431 | l431 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 21) | 174 | SPM·DB |
| 432 | l432 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 28) | 174 | SPM·DB |
| 433 | l433 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 30) | 174 | SPM·DB |
| 434 | l434 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 31) | 174 | SPM·DB |
| 435 | l435 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 36) | 174 | SPM·DB |
| 436 | l436 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 39) | 174 | SPM·DB |
| 437 | l437 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 11) | 174 | SPM·DB |
| 438 | l438 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 12) | 174 | SPM·DB |
| 439 | l439 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 15) | 174 | SPM·DB |
| 440 | l440 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 21) | 174 | SPM·DB |
| 441 | l441 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 22) | 174 | SPM·DB |
| 442 | l442 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 27) | 174 | SPM·DB |
| 443 | l443 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 32) | 174 | SPM·DB |
| 444 | l444 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 35) | 174 | SPM·DB |
| 445 | l445 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 37) | 174 | SPM·DB |
| 446 | l446 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 39) | 174 | SPM·DB |
| 447 | l447 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 41) | 174 | SPM·DB |
| 448 | l448 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 72) | 174 | SPM·DB |
| 449 | l449 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 80) | 174 | SPM·DB |
| 450 | l450 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 81) | 174 | SPM·DB |
| 451 | l451 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 83) | 174 | SPM·DB |
| 452 | l452 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 90) | 174 | SPM·DB |
| 453 | l453 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 22) | 175,5 | SPM·DB |
| 454 | l454 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 23) | 175,5 | SPM·DB |
| 455 | l455 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 25) | 175,5 | SPM·DB |
| 456 | l456 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 26) | 175,5 | SPM·DB |
| 457 | l457 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 35) | 175,5 | SPM·DB |
| 458 | l458 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 16) | 175,5 | SPM·DB |
| 459 | l459 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 17) | 175,5 | SPM·DB |
| 460 | l460 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 26) | 175,5 | SPM·DB |
| 461 | l461 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 30) | 175,5 | SPM·DB |
| 462 | l462 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 42) | 175,5 | SPM·DB |
| 463 | l463 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 45) | 175,5 | SPM·DB |
| 464 | l464 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 82) | 175,5 | SPM·DB |
| 465 | l465 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 84) | 175,5 | SPM·DB |
| 466 | l466 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 85) | 175,5 | SPM·DB |
| 467 | l467 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 87) | 175,5 | SPM·DB |
| 468 | l468 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 96) | 175,5 | SPM·DB |
| 469 | l469 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 97) | 175,5 | SPM·DB |
| 470 | l470 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 98) | 175,5 | SPM·DB |
| 471 | l471 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (bis) | 177 | ·P·C·B |
| 472 | l472 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (bis) | 177 | SPMCDB |
| 473 | l473 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 4) | 177 | SPMCDB |
| 474 | l474 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 16) | 177 | SPM·DB |
| 475 | l475 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 17) | 177 | SPM·DB |
| 476 | l476 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 18) | 177 | SPM·DB |
| 477 | l477 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 8) | 177 | SPM·DB |
| 478 | l478 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 9) | 177 | SPM·DB |
| 479 | l479 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 10) | 177 | SPM·DB |
| 480 | l480 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 13) | 177 | SPM·DB |
| 481 | l481 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 19) | 177 | SPM·DB |
| 482 | l482 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 20) | 177 | SPM·DB |
| 483 | l483 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 28) | 177 | SPM·DB |
| 484 | l484 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 29) | 177 | SPM·DB |
| 485 | l485 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 31) | 177 | SPM·DB |
| 486 | l486 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 33) | 177 | SPM·DB |
| 487 | l487 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 34) | 177 | SPM·DB |
| 488 | l488 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 38) | 177 | SPM·DB |
| 489 | l489 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 43) | 177 | SPM·DB |
| 490 | l490 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 44) | 177 | SPM·DB |
| 491 | l491 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 47) | 177 | SPM·DB |
| 492 | l492 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 48) | 177 | SPM·DB |
| 493 | l493 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 49) | 177 | SPM·DB |
| 494 | l494 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 52) | 177 | SPM·DB |
| 495 | l495 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 53) | 177 | SPM·DB |
| 496 | l496 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 55) | 177 | SPM·DB |
| 497 | l497 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 65) | 177 | SPM·DB |
| 498 | l498 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 66) | 177 | SPM·DB |
| 499 | l499 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 68) | 177 | SPM·DB |
| 500 | l500 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 69) | 177 | SPM·DB |
| 501 | l501 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 71) | 177 | SPM·DB |
| 502 | l502 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 73) | 177 | SPM·DB |
| 503 | l503 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 74) | 177 | SPM·DB |
| 504 | l504 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 76) | 177 | SPM·DB |
| 505 | l505 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 77) | 177 | SPM·DB |
| 506 | l506 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 78) | 177 | SPM·DB |
| 507 | l507 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 79) | 177 | SPM·DB |
| 508 | l508 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 88) | 177 | SPM·DB |
| 509 | l509 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 89) | 177 | SPM·DB |
| 510 | l510 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 93) | 177 | SPM·DB |
| 511 | l511 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 94) | 177 | SPM·DB |
| 512 | l512 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 3) | 177,5 | ·P·C·B |
| 513 | l513 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 4) | 177,5 | ·P·C·B |
| 514 | l514 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 5) | 178 | ·P·C·B |
| 515 | l515 Court-circuit et Étages — 4 lampes, 1 interrupteur (variante 6) | 178,5 | SPMC·B |
| 516 | l516 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 12) | 178,5 | SPM·DB |
| 517 | l517 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 14) | 178,5 | SPM·DB |
| 518 | l518 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 23) | 178,5 | SPM·DB |
| 519 | l519 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 59) | 178,5 | SPM·DB |
| 520 | l520 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 60) | 178,5 | SPM·DB |
| 521 | l521 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 117) | 179 | ·P··DB |
| 522 | l522 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 127) | 179 | ·P··DB |
| 523 | l523 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 12) | 179 | ·P···B |
| 524 | l524 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 13) | 179 | ·P···B |
| 525 | l525 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 3) | 179,5 | SPMCDB |
| 526 | l526 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 4) | 180 | ·P·C·B |
| 527 | l527 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 19) | 180 | SPM·DB |
| 528 | l528 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 36) | 180 | SPM·DB |
| 529 | l529 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 50) | 180 | SPM·DB |
| 530 | l530 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 51) | 180 | SPM·DB |
| 531 | l531 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 54) | 180 | SPM·DB |
| 532 | l532 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 56) | 180 | SPM·DB |
| 533 | l533 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 57) | 180 | SPM·DB |
| 534 | l534 Commandes séparées et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 182 | ·P···B |
| 535 | l535 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 58) | 183 | SPM·DB |
| 536 | l536 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 61) | 183 | SPM·DB |
| 537 | l537 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 63) | 183 | SPM·DB |
| 538 | l538 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 67) | 183 | SPM·DB |
| 539 | l539 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 49) | 184 | SPM·DB |
| 540 | l540 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 43) | 184,5 | SPM·DB |
| 541 | l541 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 64) | 184,5 | SPM·DB |
| 542 | l542 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 91) | 184,5 | SPM·DB |
| 543 | l543 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 14) | 185 | SPMC·B |
| 544 | l544 Détournement et Dérivation — 4 lampes, 2 interrupteurs | 185 | ·P··DB |
| 545 | l545 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 16) | 186 | SPMC·B |
| 546 | l546 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 24) | 186 | SPM·DB |
| 547 | l547 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 46) | 186 | SPM·DB |
| 548 | l548 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 62) | 186 | SPM·DB |
| 549 | l549 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 142) | 187 | SPM·DB |
| 550 | l550 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 148) | 187 | SPM·DB |
| 551 | l551 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 152) | 187 | SPM·DB |
| 552 | l552 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 153) | 187 | SPM·DB |
| 553 | l553 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 157) | 187 | SPM·DB |
| 554 | l554 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 4) | 187 | SPMC·B |
| 555 | l555 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 5) | 187 | SPMC·B |
| 556 | l556 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 10) | 187 | SPMC·B |
| 557 | l557 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 11) | 187 | SPMC·B |
| 558 | l558 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 86) | 187,5 | SPM·DB |
| 559 | l559 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 19) | 187,5 | SPMC·B |
| 560 | l560 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 20) | 187,5 | SPMC·B |
| 561 | l561 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 21) | 187,5 | SPMC·B |
| 562 | l562 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 26) | 187,5 | SPMC·B |
| 563 | l563 Court-circuit et Étages — 3 lampes, 2 interrupteurs (variante 15) | 188 | SPMC·B |
| 564 | l564 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 188 | ·P··DB |
| 565 | l565 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 106) | 188 | ·P··DB |
| 566 | l566 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 115) | 188 | ·P··DB |
| 567 | l567 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 116) | 188 | ·P··DB |
| 568 | l568 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 124) | 188 | ·P··DB |
| 569 | l569 Court-circuit et Commandes séparées — 3 lampes, 2 interrupteurs (variante 5) | 188,5 | SPMC·B |
| 570 | l570 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 18) | 189 | SPMC·B |
| 571 | l571 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 24) | 189 | SPMC·B |
| 572 | l572 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 25) | 189 | SPMC·B |
| 573 | l573 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 100) | 189,5 | ·P··DB |
| 574 | l574 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 101) | 189,5 | ·P··DB |
| 575 | l575 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 102) | 189,5 | ·P··DB |
| 576 | l576 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 103) | 189,5 | ·P··DB |
| 577 | l577 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 104) | 189,5 | ·P··DB |
| 578 | l578 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 105) | 189,5 | ·P··DB |
| 579 | l579 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 108) | 189,5 | ·P··DB |
| 580 | l580 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 27) | 189,5 | SPMC·B |
| 581 | l581 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 7) | 190 | SPMC·B |
| 582 | l582 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 8) | 190 | SPMC·B |
| 583 | l583 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 13) | 190 | SPMC·B |
| 584 | l584 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 17) | 190 | SPMC·B |
| 585 | l585 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs | 190 | SPMC·B |
| 586 | l586 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 23) | 190,5 | SPMC·B |
| 587 | l587 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (bis) | 190,5 | SPMC·B |
| 588 | l588 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 5) | 190,5 | SPMC·B |
| 589 | l589 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 5) | 191 | ·P·CDB |
| 590 | l590 Détournement et Dérivation — 4 lampes, 2 interrupteurs (bis) | 191 | ·P··DB |
| 591 | l591 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 99) | 191 | ·P··DB |
| 592 | l592 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 109) | 191 | ·P··DB |
| 593 | l593 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 110) | 191 | ·P··DB |
| 594 | l594 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 112) | 191 | ·P··DB |
| 595 | l595 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 118) | 191 | ·P··DB |
| 596 | l596 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 120) | 191 | ·P··DB |
| 597 | l597 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 121) | 191 | ·P··DB |
| 598 | l598 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 122) | 191 | ·P··DB |
| 599 | l599 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 123) | 191 | ·P··DB |
| 600 | l600 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 128) | 191 | ·P··DB |
| 601 | l601 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 130) | 191 | ·P··DB |
| 602 | l602 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 9) | 191,5 | SPMC·B |
| 603 | l603 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 22) | 192 | SPMC·B |
| 604 | l604 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 125) | 192,5 | ·P··DB |
| 605 | l605 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 129) | 192,5 | ·P··DB |
| 606 | l606 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 131) | 192,5 | ·P··DB |
| 607 | l607 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 12) | 193 | SPMC·B |
| 608 | l608 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 14) | 193 | SPMC·B |
| 609 | l609 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 16) | 193 | SPMC·B |
| 610 | l610 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 6) | 193,5 | ·P·CDB |
| 611 | l611 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 7) | 193,5 | ·P·CDB |
| 612 | l612 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 4) | 193,5 | SPMC·B |
| 613 | l613 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 8) | 194 | ·P·CDB |
| 614 | l614 Court-circuit et Détournement — 3 lampes, 2 interrupteurs (variante 9) | 194 | ·P·CDB |
| 615 | l615 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 107) | 194 | ·P··DB |
| 616 | l616 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 111) | 194 | ·P··DB |
| 617 | l617 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 113) | 194 | ·P··DB |
| 618 | l618 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 114) | 194 | ·P··DB |
| 619 | l619 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 119) | 194 | ·P··DB |
| 620 | l620 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 3) | 195 | SPMC·B |
| 621 | l621 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 44) | 196 | SPM·DB |
| 622 | l622 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 45) | 196 | SPM·DB |
| 623 | l623 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 58) | 196 | SPM·DB |
| 624 | l624 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 59) | 196 | SPM·DB |
| 625 | l625 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 60) | 196 | SPM·DB |
| 626 | l626 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 134) | 196 | SPM·DB |
| 627 | l627 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 139) | 196 | SPM·DB |
| 628 | l628 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 141) | 196 | SPM·DB |
| 629 | l629 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 6) | 196 | SPMC·B |
| 630 | l630 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 15) | 196 | SPMC·B |
| 631 | l631 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 50) | 197,5 | SPM·DB |
| 632 | l632 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 55) | 197,5 | SPM·DB |
| 633 | l633 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 47) | 199 | SPM·DB |
| 634 | l634 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 48) | 199 | SPM·DB |
| 635 | l635 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 51) | 199 | SPM·DB |
| 636 | l636 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 54) | 199 | SPM·DB |
| 637 | l637 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 132) | 199 | SPM·DB |
| 638 | l638 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 133) | 199 | SPM·DB |
| 639 | l639 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 135) | 199 | SPM·DB |
| 640 | l640 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 136) | 199 | SPM·DB |
| 641 | l641 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 137) | 199 | SPM·DB |
| 642 | l642 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 138) | 199 | SPM·DB |
| 643 | l643 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 140) | 199 | SPM·DB |
| 644 | l644 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 143) | 199 | SPM·DB |
| 645 | l645 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 144) | 199 | SPM·DB |
| 646 | l646 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 145) | 199 | SPM·DB |
| 647 | l647 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 146) | 199 | SPM·DB |
| 648 | l648 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 151) | 199 | SPM·DB |
| 649 | l649 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 160) | 199 | SPM·DB |
| 650 | l650 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 161) | 199 | SPM·DB |
| 651 | l651 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 162) | 199 | SPM·DB |
| 652 | l652 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 163) | 199 | SPM·DB |
| 653 | l653 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 164) | 199 | SPM·DB |
| 654 | l654 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 165) | 199 | SPM·DB |
| 655 | l655 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 175) | 199 | SPM·DB |
| 656 | l656 Court-circuit et Dérivation — 4 lampes, 1 interrupteur (variante 5) | 199,5 | ·P·C·B |
| 657 | l657 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 36) | 200 | SPMC·B |
| 658 | l658 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 154) | 200,5 | SPM·DB |
| 659 | l659 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 166) | 200,5 | SPM·DB |
| 660 | l660 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 168) | 200,5 | SPM·DB |
| 661 | l661 Cascade | 200,5 | SPM·DB |
| 662 | l662 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 3) | 201 | SPMCDB |
| 663 | l663 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 52) | 202 | SPM·DB |
| 664 | l664 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 56) | 202 | SPM·DB |
| 665 | l665 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 149) | 202 | SPM·DB |
| 666 | l666 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 4) | 202 | SPMCDB |
| 667 | l667 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 150) | 202 | SPM·DB |
| 668 | l668 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 159) | 202 | SPM·DB |
| 669 | l669 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 170) | 202 | SPM·DB |
| 670 | l670 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 171) | 202 | SPM·DB |
| 671 | l671 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 173) | 202 | SPM·DB |
| 672 | l672 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs | 202,5 | ·P·C·B |
| 673 | l673 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 156) | 203,5 | SPM·DB |
| 674 | l674 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 158) | 203,5 | SPM·DB |
| 675 | l675 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 169) | 203,5 | SPM·DB |
| 676 | l676 Court-circuit et Détournement — 4 lampes, 2 interrupteurs | 203,5 | SPMCDB |
| 677 | l677 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 5) | 203,5 | SPMCDB |
| 678 | l678 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 13) | 203,5 | SPMC·B |
| 679 | l679 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 7) | 204,5 | ·P·C·B |
| 680 | l680 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 8) | 204,5 | ·P·C·B |
| 681 | l681 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 53) | 205 | SPM·DB |
| 682 | l682 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 174) | 205 | SPM·DB |
| 683 | l683 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 10) | 205 | ·P·C·B |
| 684 | l684 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (bis) | 205,5 | SPMCDB |
| 685 | l685 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 6) | 205,5 | ·P·C·B |
| 686 | l686 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 7) | 205,5 | SPMCDB |
| 687 | l687 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 9) | 206 | ·P·C·B |
| 688 | l688 Court-circuit et Dérivation — 3 lampes, 2 interrupteurs (variante 6) | 207 | ·P·C·B |
| 689 | l689 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (bis) | 207 | ·P·C·B |
| 690 | l690 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 7) | 207 | ·P·C·B |
| 691 | l691 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 6) | 207 | SPMCDB |
| 692 | l692 Étages et Dérivation — 4 lampes, 2 interrupteurs (variante 63) | 207,5 | SPM··B |
| 693 | l693 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 3) | 207,5 | ·P·C·B |
| 694 | l694 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 207,5 | ·P·C·B |
| 695 | l695 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 172) | 208 | SPM·DB |
| 696 | l696 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 43) | 209,5 | SPMC·B |
| 697 | l697 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 46) | 209,5 | SPMC·B |
| 698 | l698 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 57) | 211 | SPM·DB |
| 699 | l699 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 28) | 212 | SPMC·B |
| 700 | l700 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 29) | 212 | SPMC·B |
| 701 | l701 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 30) | 212 | SPMC·B |
| 702 | l702 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 31) | 212 | SPMC·B |
| 703 | l703 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 32) | 212 | SPMC·B |
| 704 | l704 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 33) | 212 | SPMC·B |
| 705 | l705 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 34) | 212 | SPMC·B |
| 706 | l706 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 41) | 212,5 | SPMC·B |
| 707 | l707 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 42) | 212,5 | SPMC·B |
| 708 | l708 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 44) | 212,5 | SPMC·B |
| 709 | l709 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 47) | 213 | SPMC·B |
| 710 | l710 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 49) | 213 | SPMC·B |
| 711 | l711 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 37) | 213,5 | SPMC·B |
| 712 | l712 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 35) | 215 | SPMC·B |
| 713 | l713 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 8) | 215 | SPMC·B |
| 714 | l714 Le grand tableau | 215 | SPM··B |
| 715 | l715 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 215,5 | ·P··DB |
| 716 | l716 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 9) | 215,5 | SPMC·B |
| 717 | l717 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 10) | 215,5 | SPMC·B |
| 718 | l718 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 11) | 215,5 | SPMC·B |
| 719 | l719 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 18) | 216 | ·P·C·B |
| 720 | l720 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 38) | 216,5 | SPMC·B |
| 721 | l721 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 39) | 216,5 | SPMC·B |
| 722 | l722 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 40) | 216,5 | SPMC·B |
| 723 | l723 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 25) | 216,5 | SPMCDB |
| 724 | l724 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 176) | 217 | ·P··DB |
| 725 | l725 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 177) | 217 | ·P··DB |
| 726 | l726 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 28) | 217 | SPMCDB |
| 727 | l727 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 48) | 217,5 | SPMC·B |
| 728 | l728 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 14) | 218 | ·P·CDB |
| 729 | l729 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 10) | 219,5 | ·P·CDB |
| 730 | l730 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 16) | 219,5 | ·P·CDB |
| 731 | l731 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 12) | 220,5 | ·P·CDB |
| 732 | l732 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 9) | 221 | ·P·CDB |
| 733 | l733 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 17) | 221 | ·P·CDB |
| 734 | l734 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 18) | 221 | ·P·CDB |
| 735 | l735 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 23) | 223 | SPMCDB |
| 736 | l736 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 52) | 223 | SPMC·B |
| 737 | l737 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 11) | 223,5 | ·P·CDB |
| 738 | l738 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 13) | 224 | ·P·CDB |
| 739 | l739 Dérivation et Multi-branches — 4 lampes, 2 interrupteurs (variante 14) | 225,5 | ·P···B |
| 740 | l740 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 19) | 225,5 | SPMCDB |
| 741 | l741 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 20) | 226 | SPMCDB |
| 742 | l742 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 21) | 226 | SPMCDB |
| 743 | l743 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 27) | 226 | SPMCDB |
| 744 | l744 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 24) | 228,5 | SPMCDB |
| 745 | l745 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 26) | 228,5 | SPMCDB |
| 746 | l746 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 29) | 229 | SPMCDB |
| 747 | l747 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 11) | 230 | ·P·C·B |
| 748 | l748 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 13) | 230,5 | ·P·C·B |
| 749 | l749 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 14) | 230,5 | ·P·C·B |
| 750 | l750 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 16) | 231 | ·P·C·B |
| 751 | l751 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 12) | 231,5 | ·P·C·B |
| 752 | l752 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 14) | 233 | ·P·C·B |
| 753 | l753 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 70) | 240 | SPM·DB |
| 754 | l754 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 51) | 241 | SPMC·B |
| 755 | l755 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 53) | 242 | SPMC·B |
| 756 | l756 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 31) | 244 | ·P·CDB |
| 757 | l757 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 25) | 244,5 | SPM·DB |
| 758 | l758 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 15) | 244,5 | SPMC·B |
| 759 | l759 Le défi final | 245,5 | SPM·DB |
| 760 | l760 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 92) | 246 | SPM·DB |
| 761 | l761 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 6) | 246,5 | ·P·C·B |
| 762 | l762 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 34) | 246,5 | ·P·CDB |
| 763 | l763 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 35) | 246,5 | ·P·CDB |
| 764 | l764 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 37) | 247 | ·P·CDB |
| 765 | l765 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 38) | 247 | ·P·CDB |
| 766 | l766 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 46) | 248,5 | SPM·DB |
| 767 | l767 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 155) | 251,5 | SPM·DB |
| 768 | l768 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 167) | 254,5 | SPM·DB |
| 769 | l769 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 147) | 259 | SPM·DB |
| 770 | l770 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 8) | 261,5 | ·P·CDB |
| 771 | l771 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 178) | 262 | ·P··DB |
| 772 | l772 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 4) | 263 | ·P·C·B |
| 773 | l773 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 19) | 264 | ·P·C·B |
| 774 | l774 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 22) | 265 | SPMCDB |
| 775 | l775 Détournement et Commandes séparées — 4 lampes, 2 interrupteurs (variante 126) | 270,5 | ·P··DB |
| 776 | l776 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 50) | 271,5 | SPMC·B |
| 777 | l777 Détournement et Étages — 4 lampes, 2 interrupteurs (variante 61) | 274,5 | SPM·DB |
| 778 | l778 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 15) | 281 | ·P·CDB |
| 779 | l779 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 15) | 281,5 | ·P·C·B |
| 780 | l780 Détournement et Dérivation — 4 lampes, 2 interrupteurs (variante 5) | 283 | ·P··DB |
| 781 | l781 Court-circuit et Étages — 4 lampes, 2 interrupteurs (variante 45) | 287,5 | SPMC·B |
| 782 | l782 Court-circuit et Commandes séparées — 4 lampes, 2 interrupteurs (variante 12) | 290,5 | SPMC·B |
| 783 | l783 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 32) | 293,5 | ·P·CDB |
| 784 | l784 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 39) | 295 | ·P·CDB |
| 785 | l785 Court-circuit et Dérivation — 4 lampes, 2 interrupteurs (variante 17) | 295,5 | ·P·C·B |
| 786 | l786 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 30) | 297,5 | ·P·CDB |
| 787 | l787 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 36) | 297,5 | ·P·CDB |
| 788 | l788 Court-circuit et Détournement — 4 lampes, 2 interrupteurs (variante 33) | 299,5 | ·P·CDB |

