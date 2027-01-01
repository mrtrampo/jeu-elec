# Conventions détaillées du projet jeu-elec

Ce fichier porte le détail des conventions d'architecture et d'implémentation.
Il est référencé depuis `AGENTS.md` (version slim) pour ne pas surcharger les
sessions.

---

## Structure des sources

- `src/game/` : logique **pure et testée sans DOM** — `solver.ts` (MNA, source de vérité),
  `graph.ts` (schéma ↔ graphe + isomorphisme), `validate.ts`, `unionfind.ts`, `types.ts`,
  `coach.ts` (machine à étapes du didacticiel guidé), `fire.ts` (jauge d'incendie),
  `achievements.ts` (catalogue des accomplissements), `rewards.ts` (badges),
  `collection.ts` (jalons d'album), `opening.ts` (machine du script d'ouverture),
  `filet.ts` (filet § 5), `planche.ts` (géométrie du boîtier), `wireplan.ts` (routeur planaire),
  `backdrops.ts` (ambiances), `models.ts` (variantes visuelles des pièces).
  **Ne pas y importer Three.js ni toucher `document`.**
- `src/ui/` : modules d'orchestration UI par domaine, avec dependencies injectées
  une fois via `init<Domain>Ui(deps)` :
  `coach-ui.ts`, `filet-ui.ts`, `opening-ui.ts`, `tutorial-ui.ts`, `album-ui.ts`,
  `prizes-ui.ts`, `result-ui.ts`, `levels-ui.ts`, `panels-ui.ts`, `view-ui.ts`,
  `fire-ui.ts`, `tally-ui.ts`, `discovery-ui.ts`, `rewards-ui.ts`,
  `intervention-ui.ts`, `theme-ui.ts`.
  Pattern : module par domaine + init, `main.ts` reste l'orchestrateur et les
  points de contact.
- `src/state/persistence.ts` : forme persistée `Progress`, nettoyage localStorage,
  migrations.
- `src/levels/*.json` : niveaux déclaratifs (composants + câblage + consigne + indices) ;
  le câblage est aussi la solution. Importés dans `src/levels/index.ts`.
- `src/data/wire-targets.json` : objectifs « Économie de fils » calculés hors-ligne.
- `src/tutorial/pages.ts` : tutoriel (une page par notion, figures SVG « en vrai ↔ CEI »).

## Badge « Aux normes » (`rewards.ts`)

Superposition, segment superflu, **bout de fil qui pend** (extrémité de fil qui
n'est aucune borne) et **coude inutile** (chaînon plus coudé que le minimum
possible, Dijkstra lexicographique coudes×longueur). Le routage automatique
`findPath` (`board.ts`) est **minimal en coudes** par construction — ne pas le
dégrader. Le badge n'évalue que des schémas validés : `wire-solver.ts` offline
n'optimise que la longueur, ses solutions peuvent être marquées `clean: false`.

## Board (SVG) — interactions

- `Board.load()` remet la sélection par défaut : outil Pile pris dans la réserve,
  rotation de pose à 0°.
- La réserve contient aussi l'outil **Fil** (dernier bouton, pastille « ∞ », jamais
  masqué) ; les boucles de palette sautent l'entrée `infinite`.
- L'outil **Fil marche au clic** : un clic arme la première borne, un second pose
  le fil ; ressaisir la borne armée laisse le fil en attente. Le press-glisser-relâcher
  reste possible.
- La **gomme est douce** : effacer un composant n'emporte pas ses fils.

## Boîtier de bois (`planche.ts` + `scene3d.ts`)

- La **planche** est dimensionnée à l'empreinte du circuit (`plancherFor`, MARGIN 0,12,
  minimum 1,0×0,72) et **percée trou par trou** (`trayHole`).
- Un **couvercle plein** (bois opaque) est **ajouré** (`coverHole`) et **fermé par
  deux vis de laiton** en diagonale (`screwSpots`).
- `ComponentDef` **n'a pas de rotation** : pièces posées à `rotDeg 0`.
- `scene.sealLayout()` taille le bois, pose le couvercle, garde la référence du mesh
  de planche (la planche **entre dans le cadrage de zoom**, jamais dans le centrage ;
  le couvercle `userData.cover` **ne cadre jamais rien**).
- Chorégraphie : `removeCover` fait tourner les vis (~55 %) puis lève le couvercle
  **droit hors champ** (~45 %) ; `placeCover` le redescend (le couvercle **reste posé**).
- `buildRevealWires` efface d'office un couvercle encore posé.
- Hooks dev : `__plancher`, `__cover`.

## Révélation 3D à plat

- Le câblage révélé est **posé sur le bois de la planche**. `revealGroup` est
  **enfant de `trayGroup`** ; `terminalPoint` rend les broches en local plateau.
  Le `SUPPORT_LIFT` du décor hérite par le graphe de scène, jamais par les altitudes
  de broches.
- Le boîtier repose **sur** le meuble : `supportTop = lift + PLANCHE_Y0 − PLANCHE_T`.
- Le routeur planaire `wireplan.ts` trouve pour chaque fil un chemin entre les
  empreintes des pièces (AABB XZ) et les fils déjà posés ; le blocage des cellules
  s'évalue **au carré de cellule** (garde 0,012 > rayon du câble 0,01) dans **le
  même référentiel** que la franchise des couloirs de sortie (`stub`).
- Le **rectangle de routage est la planche rentrée du rayon d'un câble**
  (`routeRect()`, dérivé de `plancher`) ; les broches collées au bord sont rentrées
  à `plancher ± (hx/hz − 0,005)`.
- Le câble 3D suit ce chemin en traits droits aux coins rayonnés (`WirePath`) ;
  un fil enjambant d'autres fils (`relaxCrossing`) est posé sur un plan **surélevé**
  (`CROSS_LIFT`).
- Contrôle par campagne : `scripts/e2e/reveal-audit-788.mjs` (0 arc aérien, 0
  hors-planche, 0 recouvrement). Hooks dev : `__reveal`, `__lastReveal`.

## Tracé groupé de la révélation

`revealGroups` (`graph.ts`, logique pure testée) : les fils se dessinent **groupe
par groupe** — un groupe = les branches jumelles d'une même dérivation, même étage
(profondeur 0-1 depuis la borne + de la pile) et donc même départ, même fin.
Budget `durationMs` partagé avec un plancher de 280 ms par groupe (**c'est le tracé
qui commande**). `revealWires` exige `components` pour démêler les étages ; sans eux,
repli : tout ensemble. La fenêtre de résultat est libérée par le `onDone` de
`revealWires` après un battement de 400 ms (250 ms en `prefers-reduced-motion`).

## Tutoriel (`tutorial/pages.ts` + `tutorial-ui.ts`)

- Une page par notion, figure SVG « en vrai ↔ CEI » ; chaque page est liée à un
  niveau **pourvoyeur** dont la réussite débloque la page (`progress.tutorial`).
- Pourvoyeurs : l1 (× 6 pages : pile, lampe, circuit, objectif, scene3d, schema),
  l2, l3, l4, l37 (premier « danger »), l38 (première « lampe court-circuitée »).
- Deux modes d'ouverture (`openTutorial`) :
  - **Découverte** : auto-ouverture au premier passage sur un pourvoyeur — seule
    la page neuve est accessible ; la fanfare « Nouvelle page de tutoriel »
    (`playTutorialSplash`) attend le joueur avec deux boutons « Voir » / « Fermer ».
  - **Consultation** : bouton « Tutoriel » — toutes les pages présentées sont
    parcourables.
- Pendant la découverte, le clic dehors ne ferme pas (Fermer/Suivant/Échap seules
  sorties).

## Didacticiel guidé (`coach.ts` + `coach-ui.ts`)

- Parcours par le geste présenté par la bannière `#coach` au premier passage au
  niveau 1 (`progress.coach`).
- **Parcours restrictif** : toutes les étapes portent `lock: true` — des
  intercepteurs capture ne laissent passer que la cible surlignée, les cibles
  `allow`, la bannière, les cartes-conseil et toute fenêtre ouverte ; un geste
  refusé tressaille la cible (`coach-deny`). « Passer » et Échap restent
  atteignables.
- Les consignes désignent le **bouton précis** (`tool-lamp`, `tool-select`,
  `tool-wire`, `tool-erase`, `btn-rotate`, `btn-clear`) ; les infobulles natives
  sont retirées tant que la bannière court.
- Un geste réussi joue **deux temps** : flash « c'est validé » (~430 ms) puis
  entrée animée de la consigne suivante.
- `resultCoachSteps` (#16) est volontairement **non verrouillée**.

## Sessions de didacticiel rejouées

- Les pages `scene3d` et `schema` portent un bouton « Rejouer le didacticiel »
  (`TUTORIAL_REPLAY_PAGES`) qui lance une session autonome — `startTutorialSession`
  **suspend** le jeu dans l'état plat `TutorialSession` (`progress.session`).
- La session **scène** rend le panneau `panel-hidden` (3D plein écran).
- Achever **par le geste** décerne le badge de la séquence ; `didac-schema` ouvre
  la **trace dorée gratuite** sur le plan vide de l1.
- « Passer » en session ne décerne rien. `endTutorialSession` rend
  niveau/brouillon/pli/étape en préservant les cartes gagnées.
- Hooks dev : `__tutorialSession`, `__startSession`, `__endSession`.

## Script d'ouverture (`opening.ts` + `opening-ui.ts`)

Machine pure ; spec canonique : `docs/prise-en-main.md` § 4.

- Étapes : `off` → `pose-pile` → `pose-ampoule` → `pose-fils` → `pose-couvercle` →
  `objectif` → `tuto-pages` → `choix` → branche A `commencer` → `acquisition` /
  branche B `me-montrer` → `didac-scene` → `didac-schema` → `acquisition` →
  `golden` → `done`.
- Chaque beat 3D (`scene.openingBeat`) est **idempotent** ; une carte superposée
  (`showVitrineCard`) commente la trouvaille — la scène reste orbitable.
- `objectif` n'a **pas de beat 3D** : la carte se pose pendant que le plan se
  déplie derrière avec le but en ombre dorée.
- À `tuto-pages`, la fanfare annonce **quatre** notions (`pile`, `lampe`,
  `circuit`, `objectif`) poussées à `progress.tutorial` **dès l'ouverture**.
- À `choix`, `showChoiceCard` offre **deux portes, aucune autre sortie**.
- « Passer » = `coach.skip()` + `openingFeed('didac-done')`.
- Achever **par le geste** décerne le badge de la séquence.
- À `golden` : `board.showGoldTrace(GOLD_GOAL)` + ligne d'objectif + **flush
  forcé** des cartes tenues. `golden` n'a **aucun événement** : c'est la réussite
  de l1 qui clôt le script.
- Panneau par étape (`applyOpeningStage`, idempotent) : poses = `tucked` ;
  `didac-schema` = dé-rangé + replié une fois par chargement ; de `objectif` à
  `golden` = dé-rangé + déplié.
- Le plan est verrouillé tant que la boîte se découvre ; bouton Indices masqué.
- Pendant le script : filet § 5 muet, cartes de récompense muettes, ancien coach
  neutralisé.
- Migration : `MOVED_STEPS` (**non idempotente**, appliquée une seule fois via
  `normalizeOpening`).
- **Vitrines d'entrée** (#17/#22) : la 2ᵉ douille (l2) et le 1ᵉʳ interrupteur (l4)
  se présentent comme des trouvailles **seulement pour les sauvegardes `done`** ;
  la clé est **réservée** tant que la vitrine n'est pas fermée.
- Hooks dev : `__opening`, `__openingFeed`, `__openingWires`, `__setBoard`,
  `__entryVitrine`.

## Album de collection (`collection.ts` + `album-ui.ts`)

- Jalons = « premières fois » matérielles de la campagne (2ᵉ…4ᵉ douille,
  1ᵉʳ…3ᵉ interrupteur) — **calculés** par fonction pure sur l'ordre canonique
  (`milestonesByLevel`, testée ; jamais de liste d'ids en dur).
- Clés persistées stables et indépendantes des ids (`ampoule-3`,
  `interrupteur-1`) dans `progress.collection` ; les clés `derivation-*` sont
  écartées à la lecture.
- Deux mises en scène, jamais l'une et l'autre : objets **trouvés à la caméra**
  (octroyés en silence au départ du vol) vs objets présentés **à la validation du
  niveau précédent** (ou en vitrine d'entrée pour les sauvegardes `done`).
- Pastille neuve sur `#album-btn` pilotée par `progress.collectionSeen`.
- Les cartes notions sont les pages du tutoriel déjà débloquées.

## Découverte « objet trouvé »

- Quand le niveau N+1 débloque un objet matériel (sauf `ampoule-2` et
  `interrupteur-1` — ensemble `DISCOVERY_EXEMPT`), une planche clouée sur le flanc
  du plateau porte la réplique + lanterne.
- Le vol caméra ne part qu'au clic sur **« Niveau suivant »** ; clic/touche = passe
  le vol ; `prefers-reduced-motion` = pose immédiate.
- La planche est **hors de `componentGroups`** (jamais comptée dans le cadrage ni
  la photo) ; le vol **suspend le fit**.
- Hooks dev : `__discovery`, `__stagedAt`, `__hasProp`, `__nextLevel`.

## Variantes visuelles des pièces (`models.ts`)

- L'ordinal du composant **dans le niveau** choisit la géométrie 3D :
  `makeLamp` 1-4 (classique, allongée, grosse torsade, boule) ;
  `makeSwitch` 1-3 (levier bois, couteau de Frankenstein, rotatif bakélite).
- `collectibleMeta` expose le même index (`variant`) et l'icône SVG indexée
  (`bulb1..4`, `switch1..3`) : **la carte de l'album et la pièce vissée dans la
  boîte sont les mêmes**. Ne pas faire diverger les deux énumérations.

## Écran plein écran des récompenses (`prizes-ui.ts`)

- `#prize-overlay` (z-index 60) : accomplissements et pièces d'album en cartes
  uniques, une à la fois ; **aucune temporisation de page** — la carte tourne ou
  se ferme uniquement à la demande du joueur.
- Cet écran **avale Échap** (ne ferme pas dans son dos la modale de résultat).
- File d'attente alimentée par `checkAchievements(extra, when)` (`'now'` : flush
  à 400 ms ; `'hold'` : l'appelant cadence) et par la moisson de collection.
- `resetPrizes()` en début de `setLevel` purge la file.
- Hooks dev : `__prize`, `__prizes`.

## Accomplissements (`achievements.ts`, logique pure)

- Catalogue figé de défis (paliers de rang, complétudes d'album/tutoriel, nids de
  fils, « 666 », **défis d'usure** cumulés, « Malin », « Aux commandes ! »,
  « Bon coup de crayon ! »).
- Clés stables persistées dans `progress.achievements` (jamais d'ids de niveaux en
  dur ; `normalizeEarned` écarte l'inconnu).
- Seuls « Diabolique » et « Infernal » regardent un rang — `DIABLE_RANK = 666`,
  garanti par le calibrage du drapeau `diable`.
- L'état du monde est rassemblé par `main.ts` (`checkAchievements`) : le module
  ne fait que décider.

## Défis d'usure

- `progress.tally` (`{ lampFlips, rotations, switchFlips }`, entiers ≥ 0) :
  trois compteurs **cumulés hors niveau**, alimentés par `main.ts` (`addTally`).
- Les ampoules sont comptées par **diff d'état lumineux** à chaque geste
  (`tallyLampFlips`, fenêtre ouverte par `openLampWindow`) ; les rotations par le
  callback `onRotate` du `Board` ; les interrupteurs par `flipSwitch`.
- Paliers dans `achievements.ts`. Hooks dev : `__tally`, `__flipSwitch`,
  `__flipLamp`.

## Incendie de la pile (`fire.ts` + `fire-ui.ts`)

- Pendant un court-circuit la jauge descend, coupe = refroidissement symétrique,
  jauge vide = **feu absorbant** — plan verrouillé, calque `#fire-overlay`, seule
  issue recommencer/changer de niveau (`clearFire()` à chaque `setLevel`).
- La jauge ne regarde que `result.shortCircuit` de la boîte 3D.
- Hooks dev : `__burn`, `__forceFire`, `__achievements`.

## Filet en cours de partie (`filet.ts` + `filet-ui.ts`)

- Veille d'inactivité (halo muet à 20 s, toast à 45 s, réservés aux 10 premiers
  rangs), fenêtre « Tu sembles bloqué » à la **3ᵉ occurrence d'erreurs**, case
  « Ne plus proposer », **visite guidée sur impasse** (4 échecs ou 2 min de plan
  vide : plan remis à zéro, câblage révélé, premier fil en fantôme doré — une
  seule fois par niveau).
- **Le filet ne clique jamais à la place du joueur** : il met le focus sur
  « Indices » ou « Tout effacer ».
- **Muet pendant le script d'ouverture** et derrière l'ancien coach.
- Cohabitation avec la carte conseil § 3 : `intervention()` réserve
  `interventionOpen` synchroniquement ; jamais carte et fenêtre ensemble.
- Mémoire survit à « Recommencer » et au rechargement :
  `progress.help = { errs, modalSeen, impasseSeen, off }`.
- Hooks dev : `__filetState`, `__filetRewind`, `__filetErrs`.

## Ordre des niveaux canonique

- Tri croissant du score de `complexityBreakdown` (composantes matérielles **et**
  stratégies pédagogiques détectées par simulation) ; `LEVELS[i].id === l{i+1}`,
  **sans aucune entorse**.
- Règle « **danger avant détournement** » calibrée dans les poids (`shuntSubtle`).
- Déplacer un niveau = le renuméroter partout — c'est ce que fait
  `scripts/integrate-levels.ts`.

## Campagne exhaustive (788 niveaux)

- 1 pile, 1-4 lampes, 0-2 interrupteurs, toutes les topologies série/parallèle
  sans doublon comportemental, y compris les courts-circuits commandés.
- Premier niveau « danger » = l37 ; première « lampe court-circuitée » = l38.
- Un niveau autorise le court-circuit par le drapeau `mayShortCircuit` de son JSON.
- Renumérotation : `src/levels/migration.ts` (anciens ids → nouveaux), appliquée
  **une seule fois** à la lecture (`progress.migratedIds`) — la table n'est pas
  idempotente.
- **Clin d'œil du diable** : le drapeau `diable` place un niveau
  court-circuitable **exactement au rang 666** (`MIGRATION_STAMP = 2`).

## Détermination de l'interface

- Pas de media queries de disposition. `applyUiLayout()` pose trois attributs sur
  `<html>` — `data-ui` (desktop/phone : petit côté ≤ 520 px), `data-flow`
  (columns/stack), `data-mini='pocket'` (petit côté ≤ 340 px) — et le CSS réagit
  par sélecteurs `html[data-*]`.
- Le plan a des proportions fixes (456×324) : la requête de conteneur `boardzone`
  (rapport ≥ 1,4074) décide si outils et réserve occupent les marges
  gauche/droite ou haut/bas.
- En empilé téléphone, le panneau vaut 60 % de la hauteur sous le bandeau ; la
  réserve se compacte ; bandeau de récompenses + titre « Mon schéma » s'effacent.
- Le panneau « Ambiance et caméra » (`#scene-tools`) vit **toujours dans le coin
  bas gauche de la scène 3D**, **défaut : replié partout** (`sceneCollapsed !==
  false`), état persisté dans `progress.ui.sceneCollapsed`.
- Quand le panneau est **rangé** (`tucked`), une règle `:has(#schema-panel.tucked)`
  rend le coin bas gauche de l'écran (`bottom: 12px`).

## Panneau de dessin ajustable et repliable

- `#panel-grip` : le bord libre se saisit à la souris, au doigt ou au clavier ;
  double-clic = taille par défaut. Taille bornée (h ∈ [170, vh−80], w ∈ [240,
  vw−120]), persistée dans `progress.ui.panelH/panelW`.
- Le chevron `#schema-toggle` replie/déplie sur **toutes** les dimensions
  d'écran, état persisté dans `progress.ui.schemaCollapsed`.
- Replié en empilé : ligne en bas gardant la pastille d'état et « Indices » ;
  en colonnes : bande verticale collée au bord droit (titre à la verticale).
- Un repli ne doit **jamais planquer une cible** : `coachResolveTarget` comme
  `filetHighlight` déplient le panneau.
- **Rangé (`tucked`)** = rien à voir : `visibility: hidden` après la glissade.

## Conventions physiques

- Pile 6 V **réelle** (résistance interne 0,5 Ω ; en court-circuit la tension aux
  bornes s'effondre et les lampes s'éteignent), lampe 60 Ω (0,1 A nominal),
  luminosité ∝ (I/I_nom)², interrupteur fermé 0,01 Ω, court-circuit si I(pile) > 1 A.
- Dans le plan de schéma, deux fils qui partagent un point de grille sont connectés.
