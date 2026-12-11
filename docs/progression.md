# Progression de la campagne

Les 44 niveaux sont ordonnés en **courbe « dents de scie »** : chaque cran
thématique monte en difficulté puis on retombe d'un cran pour introduire le
concept suivant sur des niveaux courts. La tendance de fond reste montante, et
le dernier cran (les « boss ») termine la campagne en apothéose.

Le **score** indiqué est celui du scorer objectif (`npx vite-node
scripts/score-levels.ts`) : lampes, interrupteurs, branches parallèles,
longueur de fil cible, indices. Il ne remplace pas le jugement pédagogique
(concept nouveau ≠ difficulté structurelle) mais évite les sauts brutaux.

## Les huit crans

| Cran | Concept | Niveaux (score) |
| --- | --- | --- |
| **1. Série** | boucle simple, interrupteurs et lampes en chaîne | l1 La première lampe (22) · l2 La lampe éternelle (13) · l3 Les jumelles (27) · l4 Les deux interrupteurs (30) · l5 Trois en chaîne (33) · l6 Double sécurité (36) · l7 Triple verrou (39) |
| **2. Parallèle** | branchements indépendants, interrupteur général ou de branche | l8 Deux routes indépendantes (29) · l9 En dérivation (38) · l10 Un interrupteur, une lampe (38) · l11 Le triplett (44) · l12 Commandes séparées (48) · l13 L'interrupteur général (55) |
| **3. Mixte / tandems** | séries dans des branches parallèles, luminosités différentes | l14 Deux fois une (35) · l15 La lampe de tête (36) · l16 Chef et adjointe (44) · l17 La sentinelle (44) · l18 Deux duos (46) · l19 Deux paires (56) · l20 La forteresse (61) |
| **4. Danger court-circuit** | la route directe qui shunte ; concept neuf, structures simples | l21 Le danger (41) · l22 Cache-cache (38) · l23 Le détour (43) |
| **5. Interrupteurs imbriqués** | boutons généraux + boutons de sous-branches | l24 Général et spécialiste (47) · l25 Le tandem à deux clés (51) · l26 Deux montages secrets (52) · l27 Étage et bureau (53) · l28 La veilleuse (53) · l29 Une libre, deux commandées (54) · l30 Le chef d'orchestre (55) |
| **6. Monde des 4 lampes** | topologies riches, lampe ou interrupteur « au milieu des fils » | l31 La branche dans la branche (46) · l32 Le quatuor (56) · l33 Poste de contrôle (63) · l34 Le labyrinthe (63) · l35 La pyramide (64) · l36 Quatuor commandé (66) · l37 Le moulin (72) |
| **7. Courts-circuits avancés** | plusieurs shunts commandés, lampes qui s'éteignent sans ouvrir de branche | l38 L'autoroute (54) · l39 Deux ponts (61) · l40 La double ruse (64) |
| **8. Boss** | grands tableaux et courts-circuits en cascade | l41 La planche de trois (75) · l42 Le grand tableau (82) · l43 Cascade (84) · l44 Le défi final (88) |

## Invariants de conception

- `l1` « La première lampe » ouvre toujours la campagne ; `l44` « Le défi
  final » la clôt.
- Chaque dent commence par un niveau **plus simple que la fin de la
  précédente** (respiration + concept neuf) : chutes aux rangs 2, 8, 14, 21,
  31 et 38.
- « Le danger » (l21) arrive à mi-campagne : le court-circuit ne peut être
  compris qu'après la maîtrise des branchements (cran 2) et du mixte (cran 3).
- Les suites de niveaux d'un même concept restent voisines (pas de zigzag
  conceptuel).

## Reclassement et renumérotation

L'ordre **est** la numérotation : `LEVELS[i].id === « l(i+1) »` (test de
collection). Déplacer un niveau implique de renuméroter fichiers JSON, champ
`id`, fixture `tests/fixtures/wire-targets.json` et les références nommées des
tests (`SHORT_CIRCUIT_LEVELS`, jeux de niveaux des tests solveur/graphe).
