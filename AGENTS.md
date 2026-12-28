# AGENTS.md

## Projet
- `jeu-elec` : jeu pédagogique de circuits électriques. Le joueur expérimente une **boîte noire 3D interactive** (interrupteurs à actionner, ampoules à visser/dévisser) dont le **câblage est caché** ; il doit **tracer le schéma électrique normalisé** (CEI 60617) correspondant au comportement observé. Le câblage n'est **révélé qu'à la fin** (animation d'ouverture de la base). Difficulté croissante, type programme collège 6e→3e.
- **Docs de référence** : `docs/concept.md` (concept de jeu, boucle, validation, architecture) et `docs/recherche.md` (état de l'art, cadre pédagogique, bonnes pratiques 3D). Lire avant toute conception. `docs/prise-en-main.md` (chronologie vécue au niveau 1, filet d'accompagnement et scénarios d'évolution — à faire valider avant de coder les phases proposées).
- **Décisions confirmées (2026-12-07)** : cible = classe (navigateur, sans installation, hors-ligne) ; v1 = 6e-5e uniquement (pas de valeurs, pas d'instruments de mesure) ; dessin = symboles CEI + fils droits snapped à la grille.
- **Stack validé (2026-12-07)** : app web statique — TypeScript + Vite (PWA) + Three.js (3D) + SVG (schéma) + solveur DC en TS + niveaux en JSON. Détails et justification : `docs/concept.md`.

## Commandes (depuis la racine du dépôt)

Node.js est installé hors dépôt : `export PATH="$HOME/.local/node/bin:$PATH"` si besoin.

- `npm install` — dépendances (three, vite, vitest, typescript)
- `npm run dev` — serveur de développement
- `npm test` — tests Vitest (solveur DC + validation topologique ; sans DOM)
- `npm run build` — `tsc --noEmit` puis build Vite statique dans `dist/`
- `npm run preview` — sert le build de production
- `npx vite-node scripts/compute-wire-targets.ts` — recalcule les objectifs
  « Économie de fils » (`wireTarget`) de tous les niveaux par le solveur de
  placement déterministe (`scripts/wire-solver.ts`, ~18 min au total, puis
  `scripts/apply-wire-targets.ts` pour les injecter dans les JSON)
- `npx vite-node scripts/compute-missing-wire-targets.ts [N]` — même solveur
  mais seulement pour les niveaux **sans** objectif, avec points d'arrêt toutes
  les N solutions (une exécution de plusieurs heures est reprenable)
- `npx vite-node scripts/enum-topologies.ts` — bilan d'exhaustivité des
  topologies (1 pile, 1-4 lampes, 0-2 interrupteurs) : classes énumérées,
  couvertes, candidates saines restantes (0 = campagne exhaustive) ;
  `scripts/check-exhaustif.ts` vérifie ce zéro, `scripts/gen-levels.ts
  --preview 6` montre des candidats, `scripts/integrate-levels.ts` régénère et
  renumérote toute la campagne (à ne relancer qu'en connaissance de cause :
  elle redéfinit la table de migration des ids)
- `npx vite-node scripts/gen-progression-doc.ts > docs/progression.md` —
  régénère le tableau canonique des niveaux (après un réordonnancement)
- `node scripts/e2e-smoke.mjs` — test fumée navigateur headless (histogramme,
  badges, bascule de la modale) ; présuppose `npx vite --port 5199` et un
  chromium Playwright hors dépôt — en-tête du script pour la configuration
- Les suites E2E de phase (découverte, primes, repli du panneau, album, usure,
  incendie, lampe court-circuitée, accompagnement, filet § 5, parcours normal, script
  d'ouverture, vitrines, sessions de didacticiel rejouées, audit de révélation
  des 788 niveaux) vivent dans
  **`scripts/e2e/`** — `playwright-core` est devDependency, mais le binaire
  chromium reste hors dépôt (`CHROME_BIN`) : lancement, seed du localStorage
  et embûches documentés dans `scripts/e2e/README.md`

## Déploiement (Vercel)

- Production : **`https://jeu-elec.alexandredomange.fr`** — projet Vercel
  `jeu-elec` (`prj_IfQK2yzeGKKnwaxpybDBi5aPngJO`), **auto-déploiement GitHub** :
  chaque push sur `main` construit (`npm run build` → `dist`) et publie.
- Anti-indexation : `vercel.json` pose `X-Robots-Tag: noindex, nofollow` et
  `public/robots.txt` interdit tout le site (jeu de classe, non public).
- DNS chez OVH : CNAME `jeu-elec` → `4b9f88dcf7eb112e.vercel-dns-017.com`
  (cible propre au projet, rang 1 de `GET /v6/domains/<domaine>/config`) ;
  certificat HTTPS émis automatiquement par Vercel.
- Token d'API Vercel scopé sur le projet : `/etc/ia/secrets/vercel/jeu-elec/token`
  (convention machine : README de `/etc/ia/secrets/vercel/`). Utile pour
  domaine, alias et statut des déploiements ; ne jamais écrire le token dans
  les logs ni dans le dépôt.
- Authentification Vercel sur les URLs de déploiement **désactivée**
  (`ssoProtection: null`) — sinon la classe verrait un login.

## Structure et conventions

- `src/game/` : logique **pure et testée sans DOM** — `solver.ts` (MNA, source de vérité),
  `graph.ts` (schéma ↔ graphe + isomorphisme), `validate.ts`, `unionfind.ts`, `types.ts`,
  `coach.ts` (machine à étapes du didacticiel guidé, alimentée par les gestes réels),
  `fire.ts` (jauge d'incendie), `achievements.ts` (catalogue des accomplissements).
  Ne pas y importer Three.js ni toucher `document`.
- Badge « Aux normes » (`rewards.ts`) : superposition, segment superflu, **bout de fil
  qui pend** (extrémité de fil qui n'est aucune borne) et **coude inutile** (chaînon plus
  coudé que le minimum possible obstacles en place, Dijkstra lexicographique coudes×
  longueur). Le routage automatique `findPath` (`board.ts`) est **minimal en coudes** par
  construction — ne pas le dégrader, sinon le jeu punirait ses propres tracés. Le badge
  n'évalue que des schémas validés : `wire-solver.ts` offline n'optimise que la longueur,
  ses solutions peuvent donc être marquées `clean: false` (ou être retouchées à la main à
  longueur égale, comme ce fut fait pour quelques niveaux historiques).
- `src/game/scene3d.ts` (Three.js) et `src/game/board.ts` (SVG) : affichage et
  interactions uniquement ; l'état du jeu vit dans `src/main.ts`. `Board.load()`
  (appelé à chaque début de niveau) remet la sélection par défaut : outil Pile
  pris dans la réserve, rotation de pose à 0°. **La réserve contient aussi
  l'outil Fil** (dernier bouton de la palette, pastille « ∞ », jamais masqué ni
  recamé — la rangée d'édition ne fait que corriger : Sélection, Tourner,
  Gomme, Tout effacer) ; les boucles de palette (`updatePalette`,
  `nextToolAfter`) sautent l'entrée `infinite`. **L'outil Fil marche au clic**
  (comme le promet la barre de statut) : un clic **arme** la première borne, un
  second clic **pose** le fil ; ressaisir la borne armée laisse le fil en
  attente (« clique une autre borne… ou Échap ») ; le press-glisser-relâcher
  reste possible. La **gomme est douce** : effacer un composant n'emporte pas
  ses fils (pendre à une borne disparue est un état normal que la validation
  signale déjà ; le didacticiel #10 gomme ampoule puis fil séparément).
- **Boîtier de bois taillé au circuit** (`src/game/planche.ts`, **logique pure**
  testée ; géométrie dans `scene3d.ts`) : la **planche** d'un niveau est
  dimensionnée à l'empreinte de son circuit (`plancherFor`, MARGIN 0,12, planchers
  minimum 1,0×0,72) et **percée trou par trou** (`trayHole` : chaque pièce a sa
  trousse arrondie). Par-dessus, un **couvercle plein** (bois opaque, rien ne se
  devine) est **ajouré d'ouvertures larges** (`coverHole` : douille traversante,
  bornes et levier accessibles) et **fermé par deux vis de laiton** en diagonale
  (`screwSpots`). `ComponentDef` **n'a pas de rotation** : les pièces sont posées
  à rotDeg 0. L'appel **`scene.sealLayout()`** (dans `main.ts`, une fois toutes
  les pièces inscrites) taille le bois, pose le couvercle et garde la référence
  du mesh de planche (la planche **entre dans le cadrage de zoom**, jamais dans
  le centrage ; le couvercle est marqué `userData.cover` et **ne cadre jamais
  rien**, sinon sa levée déformerait le zoom). Chorégraphie : **`removeCover`**
  fait tourner les vis (~55 % du temps) puis lève le couvercle **droit hors
  champ** (~45 %) ; **`placeCover`** le redescend (cache #07 — le couvercle
  **reste posé**, c'est la boîte du jeu). `closeOpeningWires` = `placeCover` +
  effacement des fils de preview. Hooks dev : `__plancher` (empreinte),
  `__cover` (visible/y/animating). **Rappel** : `buildRevealWires` efface
  d'office un couvercle encore posé (les fils ne se dessinent jamais sous bois),
  sauf si une levée est déjà en vol.
- **Révélation 3D à plat** : le câblage révélé est **posé sur le bois de la
  planche** (plus de fils sous le plateau ni d'arcs). Tout vit dans le
  **repère du boîtier** : `revealGroup` est **enfant de `trayGroup`** et
  `terminalPoint` rend les broches en local plateau — le `SUPPORT_LIFT` propre
  au décor hérite par le graphe de scène, jamais par les altitudes de broches
  (bug du 25/12/2026 : double lift, câbles invisibles au-dessus du bois). Le
  boîtier repose **sur** le meuble : `supportTop = lift + PLANCHE_Y0 −
  PLANCHE_T` (sommet du support affleurant la face **inférieure** de la planche
  — à la face haute, le chant de 6 cm avalse le circuit : « encastré dans la
  table »). Le routeur planaire
  `src/game/wireplan.ts` (partagé avec les maquettes du tutoriel, logique pure
  testée) trouve pour chaque fil un chemin entre les empreintes des pièces
  (AABB XZ par mesh) et les fils déjà posés ; le blocage des cellules s'évalue
  **au carré de cellule** (garde 0,012 > rayon du câble 0,01) dans **le même
  référentiel** que la franchise des couloirs de sortie (`stub`) — les deux
  référentiels doivent rester assortis, sinon des poches de broche se
  condamnent et le routage s'effondre. Le **rectangle de routage est la
  planche rentrée du rayon d'un câble** (`routeRect()`, dérivé de `plancher`,
  plus de constantes `ROUTE_X/Z` en dur) et les broches collées au bord sont
  rentrées à `plancher ± (hx/hz − 0,005)` — **même référentiel bois partout**.
  Le câble 3D suit ce chemin en traits droits aux coins rayonnés (`WirePath`) ;
  un fil que le routeur ne peut poser qu'en enjambant d'autres fils
  (`relaxCrossing`) est posé sur un plan **surélevé** (`CROSS_LIFT`), le
  croisement devient physique. Un contrôle par campagne (0 arc aérien,
  0 hors-planche — les **rives du bois sont lues par niveau** sur
  `lastReveal().wood`, plus de `TRAY_X/Z` en dur —, 0 recouvrement sur toute la
  campagne) se fait avec `scripts/e2e/reveal-audit-788.mjs` (et les sondes
  `reveal-check*.mjs`) et les hooks dev `__reveal`/`__lastReveal`.
- **Tracé groupé de la révélation** (`revealGroups` dans `graph.ts`, logique
  pure testée ; animation dans `revealWires`) : les fils se dessinent **groupe
  par groupe** — un groupe = les branches jumelles d'une même dérivation, qui
  partagent étage (profondeur 0-1 depuis la borne + de la pile : fils pèsent 0,
  pièces pèsent 1) et donc **même départ, même fin** ; les groupes se suivent
  dans l'ordre du courant. Budget `durationMs` partagé entre groupes avec un
  plancher de 280 ms par groupe (la durée totale peut dépasser le budget :
  **c'est le tracé qui commande**). `revealWires` exige `components` pour
  démêler les étages ; sans eux (ou si des fils ont été sautés au routage),
  repli : tout ensemble. **Conséquence d'orchestration** : dans `runCheck`
  (`main.ts`), la fenêtre de résultat n'est plus cadencée par un minuteur au
  petit bonheur (l'ancien posait la modale à ~2,3 s sur un tracé de ~4 s) —
  c'est le `onDone` de `revealWires` qui photographie puis libère la modale
  après un battement de 400 ms (250 ms en `prefers-reduced-motion`, tracé
  instantané dans ce cas) ; suite E2E dédiée : `e2e-reveal-modal.mjs`.
- `src/levels/*.json` : niveaux déclaratifs (composants + câblage + consigne + indices) ;
  le câblage est aussi la solution. Les importer dans `src/levels/index.ts`.
- `src/tutorial/pages.ts` : le tutoriel (une page par notion, figure SVG
  « en vrai ↔ CEI ») ; chaque page est liée à un niveau **pourvoyeur** dont la
  réussite débloque la page (`progress.tutorial` persisté). Les niveaux
  pourvoyeurs sont l1 (× 6 pages, dans l'ordre didactique du script : pile,
  lampe, circuit, objectif, scene3d, schema), l2, l3,
  l4, l37 (le premier niveau « danger ») et l38 (la première « lampe
  court-circuitée », court-circuit partiel sans pile qui chauffe) — à garder
  cohérents avec l'ordre canonique si les niveaux bougent.
  Deux modes d'ouverture
  (`openTutorial(pageId?, intro)`, `src/main.ts`) : **découverte** (auto-ouverture
  au premier passage sur un niveau pourvoyeur — **seule la page neuve est
  accessible** (chips cadenas, « Précédent » grisé, bouton de droite « Fermer ») ;
  son acquisition est **annoncée par un écran de fanfare** « Nouvelle page de
  tutoriel » (`playTutorialSplash`, posé sur la page déjà rendue, hors
  `prefers-reduced-motion`) — la fanfare **attend le joueur** (aucune
  temporisation) avec **deux boutons** : « Voir » lève le voile et laisse lire
  (clic hors boutons, Entrée et Espace valent « Voir »), « Fermer » éteint
  aussi la fenêtre (Échap est son raccourci) — la page reste acquise, poussée
  dès l'ouverture, le joueur repart jouer sans lire ; les deux gestes nourrissent
  `openingFeed('tutorial-closed')`, la chaîne du script s'enchaîne dans les
  deux cas. Les gestes ne comptent que `isTrusted` (un `.click()` JS ne vole
  jamais l'annonce) ; l'ouverture la pousse dans `progress.tutorial` —
  garantie tous chemins au solve-ok) et **consultation** (bouton « Tutoriel » —
  toutes les pages **présentées** sont parcourables : tenues pour vues à leur
  ouverture en découverte, plus celles poussées par la réussite du pourvoyeur ;
  plus de dérogation « niveau courant » — l'auto-ouverture à l'entrée du
  pourvoyeur rend déjà sa première page inédite lisible). **Pendant la
  découverte, le
  clic dehors ne ferme pas** la fenêtre
  (Fermer/Suivant/Échap seules sorties) ; la fermeture par réussite du niveau
  pourvoyeur (`main.ts`, push des pages au solve-ok) reste la garantie tous
  chemins.
- **Didacticiel guidé** (`coach.ts`) : parcours par le geste (cliquer une pièce,
  tourner la vue, prendre un outil, poser, gommer) présenté par la bannière
  `#coach` au premier passage au niveau 1, jusqu'à « terminé ou passé »
  (`progress.coach` ; réussir l1 le marque terminé, le reset complet le remet à
  zéro). main.ts fabrique les événements (`onAction` du board, `onOrbit`/`onZoom`
  de la scène 3D — le zoom 3D accepte désormais la molette **et** le pincement
  deux doigts, callback `onZoom` commun —, callbacks de clic) et surligne la
  cible ; la machine, pure, ne fait que reconnaître le geste attendu. **Le
  parcours est restrictif** : toute étape de `coachSteps()`, `sceneCoachSteps()`
  et `schemaCoachSteps()` porte `lock: true` — sous ce verrou, des intercepteurs
  **capture** (`pointerdown`, `wheel`, `contextmenu`, `keydown` sur
  `document`/`window`, `src/main.ts`) ne laissent passer que la cible surlignée,
  les cibles `allow` de l'étape (ex. le plan quand le geste s'y vit après un clic
  de bouton), la bannière, les cartes-conseil et toute fenêtre ouverte ; un geste
  refusé tressaille la cible (`coach-deny`, aucune punition) — « Passer » et
  Échap restent atteignables (Tab n'est pas bloqué, sinon le clavier serait
  séquestré). Les consignes désignent le **bouton précis** (cibles
  `tool-lamp`/`tool-select`/`tool-wire`/`tool-erase`/`btn-rotate`/`btn-clear`,
  résolues par `board.toolButton/actionButton`) et le menu contenant reçoit une
  surbrillance douce (`coach-target-menu`) ; **les infobulles natives des boutons
  sont retirées tant que la bannière court** (elles promettent des raccourcis que
  le verrou interdit). Un geste réussi joue **deux temps** : flash « c'est
  validé » (coche + liseré, ~430 ms) puis entrée animée de la consigne suivante
  (les enfants de `#coach` uniquement — jamais le conteneur, centré par sa
  transform) ; « Passer » et `prefers-reduced-motion` restent instantanés.
  `resultCoachSteps` (#16) volontairement **non verrouillée** (fermer au clic
  dehors est l'un des gestes). Les pages
  « scène 3D » et « Tracer le schéma » du tutoriel sont le mode d'emploi écrit
  de ce parcours. **Pendant
  l'étape `didac-scene` du script d'ouverture**, la bannière est occupée par la
  séquence `sceneCoachSteps()` (six commandes vécues : orbite, zoom, dévisser,
  revisser, « Vue initiale », ambiance — cibles `reset`/`backdrop`) ; « Passer »
  y reste permis mais laisse une **ligne d'objectif** (`coach-objective`, tenue
  jusqu'au geste attendu, `CoachStep.accepts` la reconnaît) et le script
  enchaîne quand même (`didac-done`).
- **Sessions de didacticiel rejouées** (« Rejouer le didacticiel », spec :
  `docs/prise-en-main.md` § 4) : les pages tutoriel `scene3d` et `schema`
  portent un bouton (`TUTORIAL_REPLAY_PAGES`, `renderTutorial`) qui lance une
  session autonome — `startTutorialSession(kind)` (`main.ts`) **suspend** le
  jeu (niveau, brouillon l1, pli du panneau, étape du script) dans l'état plat
  persistable `TutorialSession`, posé dans `progress.session` (`sanitizeSession`
  à la lecture, vidé au reset complet ; redémarrage : `tutorialSession =
  progress.session ?? null`, la session se **recharge donc en cours**), écarte
  le brouillon de l1 et pousse `progress.opening` sur `didac-scene`/
  `didac-schema` (`stepForSessionKind`) : la machine d'ouverture tient la main
  gratuitement (filet, indices, primes muets ; `runCheck` sort tôt, la
  validation n'est jamais payante). La session **scène** rend le panneau
  `panel-hidden` (`display:none` → `panelDockRect()` nul : 3D plein écran et
  bannière en cascade par défaut, aucun calcul à changer). Achever **par le
  geste** décerne le badge de sa séquence — `didac-scene` « Aux commandes ! » /
  `didac-schema` « Bon coup de crayon ! » (l'ancien `didacticiel` migre vers
  `didac-schema` dans `normalizeEarned`) — et `didac-schema` ouvre la **trace
  dorée gratuite** sur le plan vide de l1 (`syncGoldHint`, variante `earned` :
  jamais de carte, aucun effet sur « Malin »/« Sans aide »/les compteurs
  d'indices). « Passer » en session ne décerne rien ni ne laisse de ligne
  d'objectif. `endTutorialSession` rend niveau/brouillon/pli/étape, **préserve
  les cartes gagnées de la purge de `setLevel`** (`prizeQueue.splice` avant,
  repoussées après + flush forcé) — la session rejouée ne repasse jamais par le
  script : `openingEntryVitrine` exige `done`, `progress.opening` revient
  exactement à sa valeur d'avant. Hooks dev E2E : `__tutorialSession`,
  `__startSession`, `__endSession` ; suite `e2e-replay-session.mjs`.
- **Script d'ouverture** (`src/game/opening.ts`, machine pure ; spec canonique :
  `docs/prise-en-main.md` § 4) : avant le premier circuit, l1 se découvre —
  plateau rangé (#00), vitrines 3D « objet trouvé » (#01/#03, socle
  de laiton au centre, `showOpeningVitrine`, seul sujet du cadrage ; la vitrine
  de la pile **ouvre** le script, ½ s après le plateau rangé — arbitre auteur
  du 23/12/2026, la trouvaille avant la page lue ; les **deux vitrines se
  suivent sans page lue interposée** — arbitre du 25/12/2026 ; la carte porte
  une promesse dorée, « Elle va servir dans un instant » (#01) et « Elle va
  servir avec la pile » (#03)), montage du
  premier circuit **avec ses fils** (#05, les deux trouvailles s'assemblent,
  `playMontage(MONTAGE_MS, links)` :
  planche, pièces, puis tracé des fils dans le dernier tiers), **tenu 1 s de
  plan fixe** (`MONTAGE_TEMPO_MS`), puis la carte **« Premier circuit »** au
  style vitrine (`showVitrineCard('circuit')`, titre = « Une pile et une
  ampoule reliées par des fils électriques forment un circuit électrique »)
  que **« Continuer »** ferme — ce clic envoie `montage-done` et ouvre la
  **fanfare #06** — les anciennes
  pages #02/#04/#06 sont fondues dans ce moment : `playTutorialSplash` en
  variante **multi-pages** (liste en colonne des trois notions, étape
  `tuto-pages`) et `openTutorial(page, true, OPENING_TUTO_PAGES)` fait
  parcourir les trois pages (`pile`, `lampe`, `circuit`) dans la fenêtre,
  toutes trois poussées à `progress.tutorial` dès l'ouverture
  (`tutorialIntroPages` tient le cadenas en dehors du trio) ; à la fermeture
  de celle-ci, **cache** qui recouvre le circuit et dérobe les fils de
  preview (`closeOpeningWires`, `CACHE_MS`), **posé + 1 s de silence**
  (`CACHE_TEMPO_MS`) avant que la fiche « But du jeu » (#07) se débloque —
  arbitre auteur du 23/12/2026 : le but se pose au moment où le spectacle du
  câblage se referme ; tempos du 24/12/2026 : un spectacle se regarde,
  aucune fenêtre ne doit l'écraser ; les deux tempos sont des
  `openingTempo()` gardées (l'étape et le niveau sont revalidés à l'échéance,
  un changement d'étape ou de niveau éteint le tempo), didacticiel
  guidé scène 3D (#08, `didac-scene`, les six commandes vécues — le circuit
  monté reste visible de #05 à #13 — flag `circuitMounted = openingAtOrAfter(step,
'montage')` : la boîte fermée est l'objet à tracer, elle ne se dérobe jamais
avant `done` ; achevé **par le
  geste** de l'ambiance, la fiche #09 attend 1 s avant de s'ouvrir — le
  nouvel atelier allumé doit être vu : `AMBIANCE_TEMPO_MS`, drapeau
  `ambianceJustShown` posé par `coachFeed` et consommé par
  `applyOpeningStage` ; « Passer » et la reprise de sauvegarde ouvrent la
  page sans attendre), **didacticiel du
  schéma** (#10, `didac-schema` : 13 gestes réels sur le plan — déplier le
  panneau, poignée, poser pile et lampe, sélectionner puis déplacer, tourner,
  tracer un fil, gommer l'ampoule puis un fil, « Tout effacer »), fiche
  « Tracer le schéma » (#11, `tuto-schema`) et **invitation dorée** (#13,
  `golden` : trace `GoldTrace` du circuit-but **en fantôme pointillé
  gris doré foncé** (`--gold-ghost` #5c5339, à peine plus clair que le fond
  du plan — une empreinte à reproduire, jamais un dessin posé : symboles
  **et** fils au même vocabulaire, avec léger halo chaud et marche lente des
  pointillés (`gold-ghost-march`, 4 s ; écrasée par le reduced-motion
  global) ; la règle `.gold-trace-wire` prend le pas
  sur `.suggested-wire` (même élément, règle postérieure), la pastille dorée
  animée ne restant qu'au fil jumeau du filet/conseil ; verrouillé par
  assertions E2E dans `e2e-didac-schema.mjs`), effacée au premier trait du
  joueur), récompense **#12** (« Didacticiel terminé », voir
  la puce des accomplissements) et **didacticiel de la fenêtre de résultat**
  (#16, `resultCoachSteps` : six gestes — couvercle de la photo, bascule
  scène ↔ schéma, pointe des cartes « Nouveau ! », pointe des cartes restantes,
  fermeture au clic extérieur, « Niveau suivant »). #16 démarre dans
  `showResultModal` quand `runCheck` vient de clore le script (flag de session
  `openingJustDone`, purgé au `setLevel`) ; la bannière se perche au-dessus de
  la modale (`coach--over-modal`, z-50, sous les cartes z-60). Quand la cible
  d'une étape n'existe pas à l'écran (aucune carte « restant à obtenir » —
  toutes nouvelles à la première réussite propre —, photo absente…), l'écran
  fabrique le geste après 1,6 s (`CoachStep.nudge`, `armNudge`) : une vitrine
  ne retient jamais le joueur en otage. « Passer » y laisse la ligne
  d'objectif jusqu'au départ. L'étape vit
  `progress.opening` (`off` pour une sauvegarde née avant le script, `done`
  uniquement à la réussite de l1 — `golden` n'a pas d'événement, `runCheck`
  clôt le script) ; chaque étape démarre **à la
  fermeture de la précédente** (`openingFeed('tutorial-closed' |
  'vitrine-closed' | 'montage-done' | 'didac-done')`, les événements mal placés
  sont ignorés — testés). Pendant le script : calque `#vitrine` (z-index 25, le
  plan de schéma laisse orbiter), panneau de tracé **`tucked`** (même mécanisme
  que la célébration, desktop compris ; retour en glisse au `done`, sauf si la
  modale de résultat reprend — `applyOpeningStage({ panelReturn: false })` dans
  `runCheck`), bouton Indices masqué (#13), aucune carte de récompense
  (`schedulePrizeFlush` muet), **filet § 5 muet** (`setCheckState` force
  `silent` tant qu'`openingRunning()`, la pastille d'état reste véridique),
  ancien coach neutralisé (`progress.coach = true`). À `didac-schema`, le
  panneau ne se range plus hors écran : la règle « **non rangé + replié** » est
  tenue à **chaque** `applyOpeningStage` (une consigne ne pointe jamais un
  élément sorti de l'écran, quelle que soit la route qui l'y avait mis), le pli
  d'office ne se décidant qu'une fois par chargement (drapeau
  `didacSchemaPrimed`) pour ne pas remettre dans son pli le joueur qui l'a déjà
  déplié. Le repli prend la forme du bord : bande verticale à droite en paysage,
  ligne en bas en portrait — et l'étape 1 du didacticiel pointe son **bouton
  de repli** `#schema-toggle` — le même qu'en jeu normal (la vieille languette
  flottante `#panel-deploy`, qui ressemblait à du texte cliquable, a été
  supprimée). Le clic sur ce bouton envoie `coachFeed({ kind: 'panel' })`
  (écouteur branché après `wireCollapse`, donc le flash de validation termine
  la séquence, et la ligne d'objectif d'un « Passer » se range au même
  geste — écouteur non conditionné) ; **garde** : `coachResolveTarget` ne
  déplie jamais un panneau replié quand la cible est `#schema-toggle`
  lui-même, sinon l'étape se volerait son propre geste — mais il **ramène
  toujours un panneau rangé hors écran** (`remove('tucked')` sans toucher au
  pli), faute de quoi l'étape 1 demanderait un clic sur une porte invisible.
  Les E2E mesurent ces deux
  vérités (« pas un pixel du panneau » avant #10, « chevron à l'écran **et sous
  le pointeur** » à #10, repli venu de la sauvegarde compris) : `isVisible` ne
  voyait pas la lamelle, un panneau rangé hors écran garde des rectangles
  non nuls. Dès `tuto-schema` le
  panneau est déplié
  d'office. À #08 la bannière s'épingle dans la **zone réservée du panneau**
  (desktop +
  colonnes seulement, `panelDockRect` : rect du panneau `tucked` dont on annule
  le `translateX(115%)` — `#schema-panel` est fixe et frère de `#scene`,
  jamais d'`offsetParent` ici) et la 3D se cadre « panneau déployé »
  (`coachReservesPanel`) ; à #10 la consigne du didacticiel se centre sur la
  vue 3D (`coach--view-center`, arbitrage auteur 2026-12-22). Les E2E qui
  mesurent primes et poignée au niveau 1
  seedent `opening: 'off', coach: true` (sauvegarde née avant le script :
  aucune vitrine d'entrée, l'ancien parcours en cartes reste). Hooks dev E2E :
  `__opening`,
  `__openingFeed`, `__openingWires` (fils de preview en place) ; suites
  `e2e-opening.mjs`, `e2e-didac.mjs`, `e2e-didac-schema.mjs` +
  `e2e-opening-success.mjs`.
  **Vitrines d'entrée #17/#22** (arbitre § 4.3-④) : la 2ᵉ douille (l2) et le
  1ᵉʳ interrupteur (l4) se présentent comme les trouvailles #01/#03 — plateau
  rangé, objet sur son socle — **seulement pour les sauvegardes `done`** ;
  ce ne sont pas des étapes de la machine (`progress.opening` reste `done`) :
  la fonction pure `openingEntryVitrine(levelId, owned)` et la table
  `ENTRY_VITRINES` (`opening.ts`) désignent la clé de collection, que
  `armEntryVitrine` (`main.ts`) met en scène ½ s après l'entrée (garde
  revalidé à l'échéance) via `showOpeningVitrine(kind, variant)` — variante
  3D = celle de la pièce réelle et de la carte d'album (`collectibleMeta`).
  La clé est **réservée** tant que la vitrine n'est pas fermée
  (`harvestCollectibles(reserveKey)`, `presentNextMilestones` la saute) :
  recharger sans fermer la rejoue, sans jamais la double-signer. À la
  fermeture : récolte silencieuse (`collectionSeen` tenu à jour — pas de
  pastille neuve), puis fiche pourvoyeuse (#18/#23, `maybeAutoOpenTutorial`)
  et primes (`schedulePrizeFlush(600)`) qui étaient tenues. Sauvegardes `off`
  ou script en cours : aucune vitrine. Hook dev `__entryVitrine` ; suite
  `e2e-vitrines.mjs`.
- L'**album de collection** (`src/game/collection.ts`, UI dans `src/main.ts`) : les
  jalons sont les « premières fois » matérielles de la campagne (2ᵉ…4ᵉ douille,
  1ᵉʳ…3ᵉ interrupteur) — **calculés** par fonction pure sur
  l'ordre canonique (`milestonesByLevel`, testée ; jamais de liste d'ids en dur,
  compatible renumérotation), la 1ʳᵉ douille étant l'équipement de départ. Les
  clés persistées sont stables et indépendantes des ids (`ampoule-3`,
  `interrupteur-1`) dans `progress.collection` ; les anciennes clés
  `derivation-*` (jalons de bifurcation, retirés par l'arbitre du 22/12/2026,
  § 4.3-② : une bifurcation n'est pas un objet matériel) sont écartées à la
  lecture par `sanitizeCollection`, comme toute clé inconnue. Deux mises en
  scène, jamais l'une et l'autre : les objets **trouvés à la caméra** (voir la
  flèche « découverte » ci-dessous — ampoule-3/4, interrupteur-2/3) sont
  octroyés en silence au départ du vol ; les autres (2ᵉ douille, 1ᵉʳ
  interrupteur) sont présentés **à la validation du niveau
  précédent** (`presentNextMilestones` + note « tu t'en serviras dès le niveau
  suivant ») — sauf pour les sauvegardes `done`, où ces deux clés font la
  vitrine d'entrée #17/#22 (voir la puce du script) au lieu d'une carte ;
  `harvestCollectibles()` à
  l'entrée du niveau-jalon est l'assurance tous chemins (accès direct → écran ;
  jalons déjà derrière soi → **rétroactif silencieux**). Pastille neuve sur
  `#album-btn` pilotée par `progress.collectionSeen` (marquée « vues » à la
  fermeture de l'écran des primes). Les cartes notions
  sont les pages du tutoriel déjà débloquées (`progress.tutorial`, aucune logique
  nouvelle) ; le compteur global est matériel + notions + accomplissements.
  `branchCount` est exposée par `progression.ts` (le graphe réduit reste privé).
- **Découverte « objet trouvé »** (scène : `stageDiscovery`/`flyToDiscovery`/
  `skipDiscovery` dans `scene3d.ts` ; orchestration : `stagePendingDiscovery` +
  `gotoNextLevel` dans `main.ts`) : quand le niveau N+1 débloque un objet
  matériel de la réserve (sauf `ampoule-2` et `interrupteur-1`, trop tôt pour
  le voyage — ensemble `DISCOVERY_EXEMPT`), une planche clouée sur le flanc du
  plateau porte la réplique (même variante visuelle que la pièce) + lanterne,
  posée dès `buildScene` (`pendingDiscovery`) ; le vol caméra ne part qu'au
  clic sur **« Niveau suivant »** (`result-next`, `next-level-btn` — jamais la
  navigation libre), octroie la clé par avance, tient la pose ~1,9 s puis
  enchaîne. Clic/touche = passe le vol ; `prefers-reduced-motion` = pose
  immédiate. La planche est **hors de `componentGroups`** (jamais comptée dans
  le cadrage ni la photo) et le vol **suspend le fit** (`discoveryActive` dans
  `updateCamera`) ; `presentNextMilestones` ne fait alors PAS de carte de ces
  clés. Hooks dev E2E : `__discovery`, `__stagedAt`, `__hasProp`, `__nextLevel`.
- **Variantes visuelles des pièces** (`models.ts`) : l'ordinal du composant **dans
  le niveau** (1ʳᵉ ampoule = variante 1…) choisit la géométrie 3D (`makeLamp`
  1-4 : classique, allongée, grosse torsade, boule ; `makeSwitch` 1-3 : levier
  bois, couteau de Frankenstein — lame plate à boule de bakélite bridée entre
  deux potences boulonnées sur planche sombre —, rotatif bakélite ; cyclique
  au-delà) — `buildScene`
  passe l'ordinal, `registerLamp/registerSwitch` le transmettent. `collectibleMeta`
  expose le même index (`variant`) et l'icône SVG indexée (`bulb1..4`, `switch1..3`)
  : **la carte de l'album et la pièce vissée dans la boîte sont les mêmes** (lien
  objet acquis ↔ pièce utilisée). Ne pas faire diverger les deux énumérations.
- **Écran plein écran des récompenses** (`#prize-overlay`, z-index 60 — au-dessus
  des modales 30/45 et du feu 40, moteur dans `main.ts`) : les accomplissements
  débloqués et les pièces d'album s'affichent en cartes uniques, une à la fois ;
  **aucune temporisation de page** — la carte tourne ou se ferme uniquement à la
  demande du joueur (clic sur la carte/« Continuer », Échap, Entrée, →). Cet
  écran est au-dessus de toutes les fenêtres : il **avale Échap** (le gestionnaire
  `document` qui ferme la fenêtre du dessus ignore l'appui tant que l'overlay est
  visible — sinon Échap fermerait dans son dos la modale de résultat). File
  d'attente alimentée par `checkAchievements(extra, when)` (`when='now'` : flush
  à 400 ms ; `'hold'` : l'appelant cadence — modale de résultat
  `schedulePrizeFlush(800)` dans `showResultModal`, fin de chargement
  `schedulePrizeFlush(1100)` en fin de `setLevel`) et par la moisson de
  collection ; le second paramètre `force` de `schedulePrizeFlush` est
  l'exception du script — la carte #12 se présente à l'invitation dorée alors
  que la file y est d'ordinaire muette (one-shot `goldenCardFlushed`).
  `resetPrizes()` en début de `setLevel` purge la file (la 1ʳᵉ carte
  d'un niveau quitté ne suit pas ; `stopCelebration` ne touche pas à la file).
  Le toast Bravo ne fusionne plus les noms d'accomplissements (`andList` reste
  utilisé par l'avertisseur d'incendie). Hooks dev E2E : `__prize`, `__prizes`.
- Les **accomplissements** (`src/game/achievements.ts`, logique pure) sont un
  catalogue figé de défis (paliers de rang, complétudes d'album/tutoriel,
  nids de fils, « 666 », **défis d'usure** cumulés, « Malin » = réussir un
  niveau où l'on a demandé de l'aide, « Didacticiel terminé » = le drill #10
  joué jusqu'à son dernier geste — `AchievementContext.didacFinished`, posé
  par `coachFeed` sur l'achèvement **par le geste** de la séquence schéma du
  script, jamais après « Passer » ; sa carte tenue par le script est servie à
  l'entrée de `golden`) ; clés stables persistées
  dans `progress.achievements` (jamais d'ids de niveaux en dur, `normalizeEarned`
  écarte l'inconnu). Seuls
  « Diabolique » et « Infernal » regardent un rang — `DIABLE_RANK = 666`,
  garanti par le calibrage du drapeau `diable` (voir Campagne exhaustive). L'état du
  monde (`rank`, `solvedCurrent`, `wireLength`, `shortCurrent`, `fireCurrent`…)
  est rassemblé par `main.ts` (`checkAchievements`) : le module ne fait que
  décider.
- Les **défis d'usure** (Jour/nuit 1000 ampoules, Twister 1000 rotations,
  Va-et-vient 500 interrupteurs) s'appuient sur `progress.tally` (`{ lampFlips,
  rotations, switchFlips }`, entiers ≥ 0, remis à zéro avec le reste) : trois
  compteurs **cumulés hors niveau**, alimentés par `main.ts` (`addTally`) — les
  ampoules sont comptées par **diff d'état lumineux** à chaque geste de la boîte
  (`tallyLampFlips`, fenêtre ouverte par `openLampWindow` : une cascade en série
  compte donc ampoule par ampoule), les rotations par le callback `onRotate` du
  `Board`, les interrupteurs par le geste `flipSwitch`. Les paliers
  (`LAMP_FLIPS_GOAL`/`ROTATIONS_GOAL`/`SWITCH_FLIPS_GOAL`) vivent dans
  `achievements.ts`. Hooks dev E2E dédiés : `__tally`, `__flipSwitch`,
  `__flipLamp`.
- L'incendie de la pile (`src/game/fire.ts`) : pendant un court-circuit
  la jauge descend, coupe = refroidissement symétrique, jauge vide = **feu
  absorbant** — plan verrouillé (`Board.setLocked`), calque `#fire-overlay`,
  seule issue recommencer/changer de niveau (`clearFire()` à chaque
  `setLevel`). La jauge ne regarde que `result.shortCircuit` de la boîte 3D.
  Hooks dev E2E dédiés : `__burn`, `__forceFire`, `__achievements`.
- Le **filet en cours de partie** (§ 5 de `docs/prise-en-main.md` ; logique
  pure `src/game/filet.ts`, plomberie dans `main.ts`) veille sur l'élève
  passif sans jamais parler à sa place : **veille d'inactivité** (halo muet
  sur la réserve à 20 s, toast « poser pile et lampe » à 45 s, réservés aux
  10 premiers rangs, remise à l'heure au moindre geste), fenêtre
  « Tu sembles bloqué » à la **3ᵉ occurrence d'erreurs** du niveau (occurrence
  = état d'erreur qui vient de se manifester, « À compléter » ne compte pas),
  case « Ne plus proposer » et **visite guidée sur impasse** (4 échecs de
  suite ou 2 min de plan vide : plan remis à zéro, câblage révélé, premier fil
  de la solution en fantôme doré — une seule fois par niveau). **Le filet ne
  clique jamais à la place du joueur** : il met le focus du didacticiel
  (`coach-target`) sur « Indices » ou « Tout effacer » et l'élève appuie. **Muet
  pendant le script d'ouverture** (`openingRunning()`) et derrière l'ancien
  coach. Cohabitation avec la carte conseil § 3 : `intervention()` **réserve
  `interventionOpen` synchroniquement** avant la moindre attente, donc le filet
  consulté dans la même seconde voit l'écran occupé (`screenBusy()`) et met sa
  fenêtre en attente (`stuckPending`/`impassePending`, resservies au tick
  suivant **si la condition tient toujours**) — jamais carte et fenêtre
  ensemble, et le conseil § 3 (2ᵉ occurrence du même type) garde toujours la
  main sur la fenêtre § 5 (3ᵉ occurrence totale). La mémoire survit à
  « Recommencer » et au rechargement : `progress.help = { errs, modalSeen,
  impasseSeen, off }` (clés migrées par `remap` comme le reste). Le fil
  fantôme de la visite est tenu en vie par le flag `filetGuideOn` (purgé sur
  réussite et changement de niveau, `filetLevelReset()` dans `setLevel`).
  Hooks dev E2E dédiés : `__filetState`, `__filetRewind` (rembobine veille ET
  plan vide puis fait un tick synchrone — les clics JS ne produisent pas de
  `pointerdown`, l'horloge ne court donc pas toute seule entre deux gestes
  simulés), `__filetErrs`.
- L'**ordre des niveaux est canonique** (tri croissant du score de
  `complexityBreakdown` — composantes matérielles **et** stratégies
  pédagogiques détectées par simulation, égalités départagées par inventaire,
  ancienneté puis clé topologique ; plus de courbe « dents de scie », la
  séquence didactique de tête est calibrée dans les poids figés ; voir
  `docs/progression.md`) : `LEVELS[i].id === l{i+1}`, **sans aucune entorse**.
  La règle « **danger avant détournement** » est elle aussi calibrée dans les
  poids : le surbonus `shuntSubtle` (détournement « subtil » = shunt sans cc
  de pile, défaut invisible alors que le court-circuit s'annonce) place le
  premier niveau `shunt` immédiatement derrière le premier `shortCircuit` ;
  `integrate-levels` vérifie la règle après le tri (erreur si la calibration
  casse) et `check-ordre` exige un score strictement croissant partout.
  Déplacer un niveau = le
  renuméroter partout (fichiers, ids, fixture wire-targets, refs des tests,
  levelId du tutoriel) — c'est ce que fait `scripts/integrate-levels.ts`.
- **Campagne exhaustive** (788 niveaux) : 1 pile, 1-4 lampes, 0-2 interrupteurs,
  toutes les topologies série/parallèle sans doublon comportemental, y compris
  les courts-circuits commandés. Le premier niveau « danger » est l37 sur 788,
  la première « lampe court-circuitée » (détournement) immédiatement derrière,
  l38 ;
  un niveau autorise le court-circuit par le drapeau `mayShortCircuit` de son
  JSON (plus de liste d'ids en dur dans les tests). Renumérotation :
  `src/levels/migration.ts` (anciens ids → nouveaux), appliquée **une seule
  fois** à la lecture du localStorage (`progress.migratedIds`, `src/main.ts`) —
  la table n'est pas idempotente, ne pas l'appliquer deux fois.
  **Clin d'œil du diable** : le drapeau `diable` + son poids de tri +
  `DIABLE_TIE_KEY` placent un niveau court-circuitable **exactement au rang
  666** (migration versionnée `MIGRATION_STAMP = 2`, `LATEST_SHIFT` ; ne pas
  réordonner la campagne sans recalibrer ce rang, sinon `DIABLE_RANK` de
  `achievements.ts` ment).
- **Détermination de l'interface** : pas de media queries de disposition.
  `applyUiLayout()` (`src/main.ts`) pose trois attributs sur `<html>` —
  `data-ui` (desktop/phone : petit côté ≤ 520 px), `data-flow` (columns/stack :
  largeur vs hauteur restante sous le bandeau) et `data-mini='pocket'` (petit
  côté ≤ 340 px) — et le CSS réagit par sélecteurs `html[data-*]`. Le plan a
  des proportions fixes (456×324) : la requête de conteneur `boardzone`
  (rapport ≥ 1,4074) décide si outils et réserve occupent les marges
  gauche/droite (colonnes) ou haut/bas (rangées). **Priorité à la zone à
  dessiner** : en empilé téléphone (`phone` + `stack`), le panneau vaut 60 %
  de la hauteur sous le bandeau (`--panel-h` surchargé, la 3D rend sa part),
  la réserve se compacte (vignette 42 px, carte ≥ 64 px) et bandeau de
  récompenses + titre « Mon schéma » s'effacent — le plan est dimensionné
  d'abord, les outils se répartissent autour. Le panneau « Ambiance et caméra »
  (`#scene-tools`) vit **toujours dans le coin bas gauche de la scène 3D**,
  déplié comme replié, sur **toutes** les dimensions d'écran : son chevron
  `.hud-toggle` (en haut à droite du panneau déplié) le replie en pastillon —
  **défaut : replié partout** (`sanitizeUi` renvoie `sceneCollapsed !== false`,
  un choix explicite du joueur, y compris « déplié », prime sur le défaut),
  état persisté dans `progress.ui.sceneCollapsed` via `wireCollapse`. En
  empilé, sa position haute suit le panneau de dessin (`bottom: calc(var(--panel-h) + 24px)`) ;
  quand le panneau est **replié sur sa barre** (empilé), une règle
  `html[data-flow='stack']:has(#schema-panel.collapsed)` ramène le pastillon
  contre le chant de la barre (`bottom: 76px`) — jamais le vide de deux
  hauteurs de panneau (mesuré 376 px avant correction) ; quand le panneau est
  **rangé** (`tucked` — script d'ouverture, célébration : le plan ne laisse
  aucune barre à longer), une règle `:has(#schema-panel.tucked)` rend le coin
  bas gauche de l'écran (`bottom: 12px`) — sinon la pastille flotterait au
  milieu de la scène, à la hauteur d'un panneau pourtant absent (mesuré au
  niveau 1) ; le coach **déplie
  d'office** le panneau quand une cible d'étape s'y trouve
  (`coachResolveTarget` — les gestes #08 « Vue initiale » et ambiance restent
  faisables, défaut replié compris ; les E2E qui jouent ces gestes **hors
  étape** seedent `ui.sceneCollapsed: false`).
- **Panneau de dessin ajustable et repliable** (`#panel-grip` dans `index.html`,
  logique dans `main.ts`) : le bord libre du panneau (bord du haut en empilé,
  bord gauche en colonnes) se saisit à la souris, au doigt ou au clavier
  (flèches) ; double-clic = taille par défaut. La taille réglée est bornée
  (h ∈ [170, vh−80],
  w ∈ [240, vw−120]), posée en style interne sur `<html>` (`--panel-h`/`--panel-w`)
  et persistée dans `progress.ui.panelH/panelW` (`sanitizeUi` filtre les valeurs
  farfelues ; `applyPanelSize` les rejoue avant le premier rendu). Saisir la
  poignée déplie le panneau s'il était replié (`wireCollapse` renvoie un
  contrôleur `setCollapsed`). **Le chevron `#schema-toggle` replie/déplie le
  panneau sur toutes les dimensions d'écran** (pas seulement téléphone,
  contrairement au bandeau et à l'ambiance), état persisté dans
  `progress.ui.schemaCollapsed` ; replié, il ne reste que `.schema-head` et
  **le repli prend la forme du bord qu'il occupe** : en empilé (portrait),
  `height: auto` réduit le panneau à sa barre ancrée en bas → une **ligne en
  bas** qui garde la pastille d'état et « Indices » ; en colonnes (paysage), il
  devient une **bande verticale collée au bord droit** — large comme son
  chevron, titre lu à la verticale (`writing-mode: vertical-rl`),
  `#validate-row` caché faute de place — et la 3D reprend toute la largeur. Le
  chevron indique toujours le sens où l'atelier se rouvre (vers le haut en
  empilé, vers la gauche sur la bande, vers la droite une fois déplié). Un
  repli ne doit **jamais planquer une cible** : `coachResolveTarget` **comme
  `filetHighlight`** déplient le panneau comme pour l'ambiance, et le clic de
  repliage re-rend la bannière (`renderCoach`) pour que ce rebond soit
  immédiat. **Rangé (`tucked`) = rien à voir, quel que soit le pli** : le
  glissement se mesure à la largeur *propre* du panneau, donc un rail de 46 px
  poussé de `translateX(115 %)` ne sortait que de 53 px et **laissait une
  lamelle de 5 px au bord de l'écran** ; `tucked` pose donc aussi
  `visibility: hidden` (transition `visibility 0s 2s` : la lamelle s'éteint à la
  fin de la glissade de 2 s, le retour est immédiat puisque la règle de base ne
  transitionne pas cette propriété).
- Conventions physiques : pile 6 V **réelle** (résistance interne 0,5 Ω ; en court-circuit la
  tension aux bornes s'effondre et les lampes s'éteignent), lampe 60 Ω (0,1 A nominal),
  luminosité ∝ (I/I_nom)², interrupteur fermé 0,01 Ω, court-circuit si I(pile) > 1 A.
  Dans le plan de schéma, deux fils qui partagent un point de grille sont connectés.
- Le dépôt est versionné en git (branche `main`) : committer des changements
  vérifiés (tsc + tests + build) au fil de l'avancement, messages en français.
- **En fin de session, commit et push en autonomie** vers `origin/main` :
  pousser dès que les garde-fous sont verts (tsc + tests + build, plus les
  suites E2E du domaine), **sans attendre un « push » explicite** de
  l'utilisateur. Le déploiement Vercel suit le push sur `main`. Ne jamais
  pousser un changement non vérifié.

## Règles de travail
- Le stack est validé (voir ci-dessus) ; ne pas l'échanger sans accord explicite de l'utilisateur.
- Le dessin du schéma se fait en 2D ; la 3D sert uniquement à représenter la situation physique.
- Le câblage des circuits est des **données** (fichiers de niveau), pas de la géométrie 3D ; le solveur DC embarqué est la source de vérité du comportement et de la réponse attendue.
- La validation du schéma tracé doit être topologique (graphe), pas pixel à pixel : l'ordre des symboles en série est sans importance.
- Dès que le stack et l'outillage sont choisis, mettre à jour ce fichier avec les commandes exactes (build, test, lint) et les conventions du projet.
