# Concept du jeu — jeu-sacha (v1, 2026-12-07)

## Pitch

Le joueur découvre des **boîtes noires** contenant des circuits électriques simples. Il peut
**actionner les interrupteurs** et **visser/dévisser les ampoules** pour observer comment le
circuit se comporte. À partir de ces expériences, il doit **tracer le schéma électrique
normalisé** (symboles CEI 60617) du circuit caché. Quand le schéma est trouvé, la boîte
s'ouvre : le **câblage réel est révélé en 3D** et mis en regard du schéma du joueur.

La 3D sert de vitrine interactive de la situation physique (pas de navigation 3D).
Le dessin du schéma se fait en 2D.

## Boucle de jeu (par défi)

1. **Situation** : scène 3D d'une « base » (panneau/boîte) sur laquelle sont montés les
   composants : porte-piles, interrupteurs, porte-ampoules avec ampoules. **Le câblage est
   caché sous la base** — seuls les composants et leurs bornes sont visibles.
2. **Expérimentation** : le joueur teste le circuit :
   - actionner chaque interrupteur (et leurs combinaisons),
   - visser/dévisser des ampoules,
   - observer : qui s'allume, qui s'éteint, la luminosité (une lampe en série est plus
     faible qu'en dérivation).
3. **Tracé** : le joueur dessine le schéma normalisé correspondant au comportement observé.
4. **Validation** : vérification **topologique** du schéma contre le circuit caché
   (graphe, pas pixel à pixel). Réussite → ouverture de la base. Échec → essai libre +
   indices progressifs (voir plus bas).
5. **Révélation** : animation 3D — la base s'ouvre (ou devient transparente), le câblage
   apparaît (fils 3D tracés depuis les données du niveau), éventuellement le courant est
   animé le long des fils. Comparaison : schéma du joueur / schéma vrai / câblage 3D.

## Interactions dans la scène

| Interaction | Effet | Feedback visuel |
|---|---|---|
| Clic/tap sur un interrupteur | bascule ouvert ↔ fermé | animation du levier/bouton |
| Clic/tap (ou drag) sur une ampoule | visser / dévisser | animation de vissage, ampoule absente du porte-ampoule |
| — | le solveur recalcule l'état du circuit | ampoules allumées/éteintes, **luminosité proportionnelle au courant**, éventuellement fumée si grillée (v2) |

- Batterie : visible, non modifiable en v1 (tension fixe, ex. 6 V).
- La topologie du circuit **ne change jamais** pendant un défi : seules les états des
  composants changent. Le câblage est défini par les données du niveau.

## Le solveur de circuit (cœur technique n°1)

Petit solveur DC embarqué, en temps réel :

- Entrées : **topologie** (graphe : nœuds de connexion, arêtes = fils/dipôles) + **états**
  (interrupteurs ouverts/fermés, ampoules présentes/absentes, pile).
- Modèle : pile réelle (fém 6 V + résistance interne 0,5 Ω → un court-circuit effondre la
  tension et éteint les lampes en parallèle), lampes = résistances (valeurs nominales),
  interrupteur fermé = court-circuit, ouvert = interruption, ampoule dévissée = interruption.
- Sortie : courant dans chaque branche → allumage/extinction et **luminosité** des lampes.
- Ce solveur est la **source de vérité** : il pilote le feedback 3D et le circuit qu'il
  décrit (les données du niveau) est la réponse attendue du défi.
- Pas besoin de SPICE : les graphes sont minuscules (≤ ~12 arêtes), une résolution
  nodale simple suffit.

## Architecture clé : le câblage est des DONNÉES, pas de la géométrie

Chaque niveau = un fichier déclaratif (ex. JSON) contenant :
- les composants (type, position 3D sur la base, état initial),
- le câblage (arêtes entre bornes),
- la consigne (texte de la situation),
- les indices progressifs,
- la solution (c'est le câblage lui-même).

Conséquences :
- la scène 3D, la révélation du câbalage, le solveur et le validateur partagent
  **une seule source de vérité** ;
- créer un niveau = écrire un petit fichier, pas de modélisation du câblage ;
- un éditeur de niveaux pour les enseignants devient trivial plus tard.

## Défis types (v1, croissante — exemples verrouillés)

| N° | Situation | Comportement à découvrir | Schéma attendu |
|---|---|---|---|
| L1 « La première lampe » | pile + interrupteur + 1 lampe | s'allume si interrupteur fermé | 1 boucle simple |
| L2 « Les deux interrupteurs » | pile + 2 interrupteurs en série + 1 lampe | **allumée seulement si les DEUX interrupteurs sont activés ; éteinte si un seul** (exemple utilisateur) | série de 2 interrupteurs |
| L3 « Les jumelles » | pile + interrupteur + 2 lampes en série | **dévisser une ampoule éteint les deux** (exemple utilisateur) | série de 2 lampes |
| L4 « La dérivation » | pile + interrupteur + 2 lampes en dérivation | **dévisser une ampoule n'éteint que celle-ci** (exemple utilisateur) | dérivation de 2 lampes |
| L5 « Qui commande qui ? » | interrupteur général + interrupteur en dérivation (court-circuite une lampe) | un interrupteur éteint tout, l'autre une seule lampe | série + court-circuit en dérivation |
| L6 « Trois lampes » | série avec une branche en dérivation | comportements mixtes à explorer | série/dérivation mixte |
| L7 « L'objet du quotidien » | situation réelle (lanterne, sonnette, escalier) | décrire le comportement puis schématiser | schéma de la situation |
| L8+ (v2) | + ampèremètre/voltmètre, grandeurs | placement des instruments, loi d'Ohm | 4e/3e |

Chaque défi a une **consigne courte** (le comportement attendu est énoncé), la scène
interactive sert à la **vérifier et la comprendre**, pas à la deviner à l'aveugle.

## Feedback et indices

- **Essais libres** (pas de pénalité) — pattern vérifié chez EEduVista.
- **Indices progressifs** (3 paliers) :
  1. manipulation suggérée (« essaie de dévisser la lampe A ») ;
  2. révélation partielle (un segment du câblage visible) ;
  3. révélation complète + schéma vrai.
- **Explication courte** après chaque validation (pourquoi c'est une série/dérivation).
- **Son coupé par défaut** (confort de classe — pattern PhET-CC), optionnel.

## Tutoriel intégré (décision 2026-12-14)

- Bouton « Le tutoriel de l'électricité » (livre) dans le bandeau de niveaux ;
  ouvre une modale à **une page par notion** (7 pages : circuit, pile, ampoule,
  série, dérivation, interrupteur, court-circuit), chacune avec texte court +
  figure SVG « en vrai ↔ schéma normalisé CEI ».
- **Déblocage par la pratique** : chaque page est liée à un niveau *pourvoyeur*
  (circuit/pile/ampoule → l1, série → l2, dérivation → l3, interrupteur → l4,
  court-circuit → l23, le premier niveau avec court-circuit). Terminer le
  niveau pourvoyeur débloque la page **définitivement** (`progress.tutorial`,
  survit à « Recommencer »).
- **Juste-à-temps** : au début d'un niveau pourvoyeur jamais achevé, sa page
  s'ouvre automatiquement (une seule fois par session, sans marquer la page
  « vue ») — l'élève rencontre la notion au moment où le niveau l'exige.
- Contenu statique dans `src/tutorial/pages.ts` (données + figures), logique
  d'ouverture dans `src/main.ts` ; test des liens niveau ↔ page dans
  `tests/tutorial.test.ts`.

## Validation du schéma tracé (cœur technique n°2)

- Le schéma du joueur est un **graphe** : nœuds = points de connexion, arêtes = fils et
  dipôles (chacun typé).
- **Pré-checks peu coûteux** avant l'isomorphisme :
  - multiset des composants identique (même nombre de piles/interrupteurs/lampes) ;
  - le circuit est une boucle fermée (pas de fil qui ne se termine pas).
- **Isomorphisme de graphe** entre le graphe du joueur et le graphe du niveau :
  - tolère la rotation, la déformation, la mise en page différente ;
  - **l'ordre des dipôles en série est sans importance** (règle pédagogique vérifiée) ;
  - la **polarité** de la pile (et des DEL, v2) est importante (+/−).
- Graphes minuscules : un algorithme de backtrack simple suffit (pas de lib externe
  nécessaire, mais une petite lib de graphes est acceptable).

## Hors périmètre v1

- Construction du circuit par le joueur (v2 possible : mode « reconstruire le câblage »).
- Courant alternatif, semi-conducteurs, valeurs numériques (loi d'Ohm → v2 avec 4e/3e).
- Multiplayer, comptes, note.
- Ammètmètre/voltmètre (v2, niveaux 4e).

## Décisions confirmées (2026-12-07)

- **Cible** : classe — navigateur (Chromebook/iPad/PC), **sans installation**, idéalement
  **hors-ligne** (PWA ou site statique), pas de compte, pas de backend.
- **Périmètre v1** : **6e-5e uniquement** — schématisation série/dérivation, comportement
  seul (allumage/extinction + luminosité). Pas de valeurs numériques, pas d'ampèremètre/
  voltmètre, pas de loi d'Ohm (→ v2, niveaux 4e/3e).
- **Dessin du schéma** : le joueur **place les symboles normalisés** (CEI 60617) et relie
  les bornes par des **fils droits snapped à une grille** (démarche « traits à la règle »).

## Architecture validée (2026-12-07)

- **Application web statique** : TypeScript + Vite → build statique (zéro
  infrastructure ; PWA pour le hors-ligne ; progression en localStorage).
- **3D : Three.js** — scène low-poly stylisée (base + ~6 composants), picking au
  clic/tap, caméra orbitale à angles bornés, matériaux émissifs pour l'allumage.
  Choisi plutôt que Babylon.js (moteur complet GUI/physique/XR inutile ici), PlayCanvas
  (écosystème plus petit) et Godot 4 export web (payload WASM de dizaines de Mo +
  en-têtes COOP/COEP, et mauvais fit pour le dessin SVG qui est le cœur du jeu).
- **Dessin du schéma : SVG** — hit-testing par élément (placer/déplacer un symbole,
  éditer un fil), netteté à toute résolution, export PNG trivial (SVG → canvas → PNG).
- **Solveur DC et validateur topologique** : modules TS purs, **unit-testables sans 3D ni
  DOM** (Vitest). C'est là que vit la logique de jeu.
- **Niveaux** : fichiers `levels/*.json` (composants + câblage + consigne + indices).
- **Assets 3D** : low-poly stylisé (Blender ou géométrie procédurale simple).

## Exigences techniques dérivées du concept (→ choix de techno)

1. **Scène 3D interactive** : picking (clic/tap sur composants), animations d'état
   (levier, vissage), matériaux émissifs pour l'allumage. Baseline **WebGL 2**.
2. **Solveur DC temps réel** embarqué (voir ci-dessus) — indépendant du moteur 3D.
3. **Dessin 2D du schéma** : grille, symboles normalisés CEI 60617, fils droits.
   Décision ouverte : **SVG** (net, export PNG facile, hit-testing par élément) vs
   canvas 2D.
4. **Validation topologique** (graphe) — petite routine dédiée.
5. **Niveaux déclaratifs** (JSON) + éditeur de niveaux ultérieur.
6. **Cible école** : Chromebook/iPad/PC modestes, **sans installation**, idéalement
   **hors-ligne** en classe → plaide pour une **application web statique** (aucune
   infrastructure), persistance en localStorage, pas de compte obligatoire.
7. **Touch + souris** pour toutes les interactions.
8. Export du schéma du joueur (PNG/JSON) et partage éventuel (QR, pattern PhET-CC).
