# Prise en main — chronologie vécue au niveau 1 et scénario d'évolution

Document de conception. Deux étages :

1. **la scénarisation d'ouverture** (§ 4) — version canonique dictée par
   l'auteur le 22/12/2026, en cours de codage ; les points litigieux sont
   arbitrés au § 4.3 ;
2. **le filet d'accompagnement** (§ 3 et § 5) — carte conseil et accomplissement
   « Malin » codés et vérifiés ; modale « bloqué » et veille spécifiées,
   codées et vérifiées (filet § 5, suite `scripts/e2e/e2e-filet.mjs`).

Chiffres mesurés le 21/12/2026 par simulations navigateur rejouables
(`scripts/e2e/` : `sim-play-l1*.mjs`, `e2e-accompaniment.mjs`,
`e2e-normal.mjs`), sur le niveau 1, élève de 6e le
premier jour, clavier/souris, écran 1280×800.

## 1. Ce que vit réellement l'élève (chronologie mesurée, état actuel du jeu)

| t (ms) | Événement | Ce que le jeu fait | Ce que l'élève apprend |
|---|---|---|---|
| 0 | Ouverture de la page | La boîte 3D se construit ; le plan est vide, l'outil Pile est déjà pris dans la réserve | rien — trois zones simultanées (3D, plan, réserve) sans hiérarchie |
| ~3 200 | **Deux pédagogies parlent en même temps** | la modale du tutoriel s'ouvre d'office (dérogation « niveau pourvoyeur ») **et** la bannière du didacticiel guidé est déjà active | conflit d'attention : lire ou agir ? Les deux consignes se marchent dessus |
| ~3 000 (dès le 1ᵉʳ clic) | Clic sur la pile | toast « examine-la sans crainte » : la **première phrase utile** du jeu n'arrive qu'au 1ᵉʳ geste | le jeu ne commente jamais de lui-même, il réagit |
| 3–8 000 | Les 9 étapes du coach | suite **strictement séquentielle** (cliquer la pile, tourner la vue, dévisser, revisser, prendre la lampe, poser, gomme, effacer, fil) ; **tout geste hors séquence est ignoré silencieusement** | l'élève qui déborde du script n'a aucun retour ; celui qui reste dedans est bien tenu |
| ~8 100 | Fin du coach | la bannière se masque. **Silence total ensuite** : 12-15 s d'inactivité ne déclenchent **rien** | à partir d'ici, l'élève est seul face à la traduction 3D → 2D |
| ~8 900 | 1ʳᵉ impasse (fil manquant) | puce « Boucle à fermer » + toast court (9 s) | diagnostic correct mais éphémère, sans « quoi faire » |
| ~9 400 (récidive) | 2ᵉ fois le même état d'erreur | **depuis la phase 0 : carte conseil** (fiche « série » + « Montre-moi un fil à poser » en pointillés dorés) | un vrai pas-à-pas arrive enfin — mais seulement à la 2ᵉ récidive |
| — | Bouton « Indices » | 1 indice texte, 1 indice « fil » (ne dessinait rien sur le plan **avant la réparation**, et ne flashait en 3D que boîte déjà ouverte), 1 indice « tout révéler » qui ouvre la boîte 3D mais **ne pose rien sur le plan** | l'élève doit quand même faire seul la traduction 3D → 2D, le vrai nœud du jeu |
| — | Abandon | pas de « Recommencer » avant réussite, navigation verrouillée tant que le niveau n'est pas réussi, aucun moyen de passer | l'élève bloqué est **coincé**, la seule soupape est l'écran |

Audit des 788 niveaux (filet existant) : chaque niveau a exactement 3 indices
(texte / `reveal:'wire'` / `reveal:'all'`) ; **788/788** ont plus de fils à
poser que de reveals « wire » — l'indice ne pouvait structurellement jamais
sauver l'élève seul.

## 2. Lecture : où est l'austérité

1. **Double pédagogie simultanée au départ** (modale de lecture + bannière
   d'action) : la plus grosse friction de la première minute.
2. **Le jeu ne reprend jamais la parole** : après le coach, ni inactivité, ni
   errance, ni hésitation ne déclenchent quoi que ce soit. Tout le reste est
   réactif (puce + toast qui s'efface en 9 s).
3. **La difficulté spécifique du jeu — traduire la boîte 3D en schéma CEI —
   n'est accompagnée nulle part** : ni les indices (avant réparation), ni la
   fin du coach ne préparent ce geste ; la bascule 3D ↔ schéma n'existe qu'en
   *résultat*, jamais en *cours de niveau*.
4. **Pas d'échéancier de l'aide** : le premier accompagnement structuré
   (aujourd'hui la carte conseil) n'arrive qu'à la 2ᵉ récidive, et le bouton
   « Indices » est la seule initiative laissée à l'élève — un enfant de 6e en
   difficulté **ne demande pas**, il décroche.
5. **Aucune échappatoire douce** : ni reprise du geste raté, ni niveau
   d'entraînement, ni « montrer un exemple » ; le tout-ou-rien (réussir ou
   écran) transforme un doute en impasse.

## 3. Filet déjà en place (codé, vérifié, commit `027e615`)

- **Carte conseil** (`#coach-card`, `main.ts`) : à la **2ᵉ occurrence** du
  même état d'erreur par niveau, propose ① la fiche du tutoriel concernée
  (« série » pour une boucle ouverte, « dérivation » pour un branchement
  faux), débloquée à la volée, ② le **fil jumeau** : pointillés dorés animés
  sur le plan pour le premier fil manquant de la solution de référence
  (`tests/fixtures/wire-targets.json`, chargée en faisceau séparé à la
  demande). La 1ʳᵉ erreur garde le régime actuel (puce + toast) : on ne gronde
  pas au premier faux pas.
- **Indice 2 réparé** : il dessine désormais son fil jumeau sur le plan (le
  flash 3D était un no-op avant résolution) ; texte du 3ᵉ indice corrigé
  (« Reproduis-le sur le plan »).
- **Accomplissement « Malin »** (commit `b04b691`) : réussir un niveau où l'on
  a demandé de l'aide (indice consommé ou conseil accepté). La demande d'aide
  est un geste de jeu valorisé, en plus de la prime « Autonomie » gardée pour
  la victoire sans aide. *(Nota 22/12/2026 : l'aide « il manque 1 fil » —
  compter ce qui reste à tirer — a été proposée puis **écartée** par l'auteur
  du jeu.)*
- Vérifié par `e2e-accompaniment.mjs` (carte aux récidives, ghost, fiche
  débloquée, victoire ensuite possible) et `e2e-normal.mjs` (jamais de carte
  au premier faux pas) ; suites de phase inchangées.

## 4. Scénarisation attendue à la première ouverture *(version auteur,
22/12/2026 — canonique, à coder)*

> Remplace toute proposition antérieure pour l'ouverture du jeu (l'ancien
> « escabeau » phases 1 et 4 est caduc ; le filet § 5 survit et est visé par
> l'étape #21). Chaque étape commence **à la fermeture de la précédente**
> (sauf indication contraire) ; l'élève ne voit jamais deux pédagogies en
> même temps. Numérotation `#NN` à reprendre dans le code (machine à étapes,
> testable sans DOM comme `coach.ts`).
> Les didacticiels guidés (#08, #10, #16) gardent un bouton **« Passer »** :
> après un skip, une **ligne d'objectif** reste affichée tant que l'étape
> n'est pas faite, et le filet § 5 peut prendre le relais.
>
> **Réorganisation du 25/12/2026 (numérotation stable)** : les deux trouvailles
> (#01, #03) se suivent **sans page lue interposée** ; les pages « La pile »
> et « L'ampoule » (#02, #04) sont **fondues dans la fanfare #06**, qui
> annonce les trois notions d'un coup et les fait parcourir dans la fenêtre.

- **#00 — Ouverture à vide.** La scène 3D est vide, le panneau de tracé est
  replié.
- **#01 — Découverte de la pile.** ½ seconde après l'ouverture à vide,
  animation **« Vous avez trouvé une pile »** : introduction de la pile comme
  nouvel élément utilisable sur le circuit. La pile est au centre en 3D, on
  peut la faire bouger ; mise en valeur dans le même esprit que les badges de
  réussite. La carte porte en plus la promesse **« Elle va servir dans un
  instant »** (ligne dorée sous la description). *(Arbitre auteur du 23/12/2026 :
  le jeu s'ouvre sur la trouvaille, pas sur une page lue — la fiche « But du
  jeu » ne vient qu'après.)*
- **#02 — (fondu le 25/12/2026)** La page « La pile » ne s'ouvre plus seule :
  elle est la première des trois pages annoncées par la fanfare #06.
- **#03 — Découverte de l'ampoule 1.** Animation **« Vous avez trouvé une
  ampoule »** : introduction de l'ampoule comme nouvel élément de circuit. La
  carte porte la promesse **« Elle va servir avec la pile »**. La 2ᵉ trouvaille
  **suit la 1ʳᵉ immédiatement**, sans page lue entre les deux (arbitre du
  25/12/2026).
- **#04 — (fondu le 25/12/2026)** La page « L'ampoule » rejoint la fanfare #06.
- **#05 — Découverte du premier circuit.** En **4 secondes**, la **planche de
  bois taillée au circuit** (trou percé par pièce) apparaît dans la scène 3D,
  la pile et l'ampoule viennent se loger dans leurs trousses pour constituer
  le 1ᵉʳ circuit du jeu, **puis les fils électriques se tracent à la surface
  du bois** : les deux trouvailles ne font plus qu'un circuit, **planche
  ouverte** (le couvercle n'existe pas encore à ce stade du spectacle). Une
  fois l'animation terminée, **1 seconde de plan fixe** laisse voir le circuit
  né, puis arrive une carte **au style vitrine** — kicker « Premier circuit »,
  titre : *« Une pile et une ampoule reliées par des fils électriques forment
  un circuit électrique »* — que **« Continuer »** ferme : c'est ce clic qui
  ouvre la fanfare #06 (le circuit reste visible au-dessus de la carte).
  *(Arbitre auteur du 24/12/2026 : un spectacle se regarde, il ne s'écrase pas.)*
- **#06 — Fanfare « Nouvelles pages de tutoriel ».** L'écran d'acquisition
  annonce les **trois notions gagnées d'un coup**, listées **en colonne**
  (« La pile », « L'ampoule », « Le circuit électrique »), sur le circuit
  monté **et câblé** (les fils restent visibles sous la fenêtre). « Voir »
  lève le voile et la fenêtre les **parcourt toutes les trois** ; les trois
  pages sont tenues pour vues dès l'ouverture. *(Arbitre du 25/12/2026 : la
  trouvaille d'un seul geste vaut trois notions — lecture groupée après le
  spectacle, pas trois allers-retours page ↔ vitrine.)*
- **#07 — Cache et tuto « But du jeu ».** À la fermeture des pages lues,
  le **couvercle de bois descend sur la planche** et dérobe le câblage aux
  regards — il ne reste que les pièces dépassant par leurs trous ; les fils
  de preview s'évanouissent à l'atterrissage. Le couvercle, lui, **reste
  posé** : c'est la boîte fermée du jeu, pas un artifice de mise en scène.
  La page tuto **« But du jeu »** ne s'ouvre qu'une fois **le couvercle
  reposé puis 1 seconde de silence** : la boîte qui se referme doit se voir
  en entier, sans fenêtre par-dessus. *(Arbitre auteur du 23/12/2026 : la
  fiche « But du jeu » est décrochée de l'ouverture et recalée ici ; le
  couvercle est le geste visuel qui referme le spectacle du circuit. Tempo
  du 24/12/2026 : le cache se termine avant la fiche, puis 1 s.)*
- **#08 — Didacticiel scène 3D.** La scène 3D reste plein écran mais se
  centre comme quand le panneau est déployé (sans le déployer) ; le texte du
  didacticiel s'affiche dans la zone habituellement occupée par le panneau.
  À chaque étape, la commande d'interface ou l'élément de circuit à utiliser
  est **mis en surbrillance**. Le didacticiel invite à :
  1. pivoter la vue (souris/doigt ou bouton) ;
  2. zoomer/dézoomer (molette, doigts ou bouton) ;
  3. dévisser l'ampoule ;
  4. revisser l'ampoule ;
  5. réinitialiser la vue ;
  6. changer l'ambiance.
- **#09 — Tuto « Scène 3D ».** À la fin du didacticiel, recentrage normal de
  la vue 3D et affichage de la page tuto qui reprend les commandes vues dans
  le didacticiel (existe en morceaux dans la page « interface » ; **à créer
  de façon isolée**). Lorsque le didacticiel s'achève sur le **changement
  d'ambiance** (geste 6), **1 seconde** s'écoule avant l'ouverture de la
  page : le nouvel atelier allumé doit être vu. *(Arbitre auteur du
  24/12/2026 ; « Passer » et la reprise de sauvegarde ouvrent la page sans
  attendre — aucun spectacle à montrer.)*
- **#10 — Didacticiel schéma.** À la fermeture du tuto, la scène 3D est
  toujours plein écran ; le texte du didacticiel s'affiche **au centre de la
  vue** (et doit s'y maintenir quand le panneau schéma sera déployé). À
  chaque étape, la commande d'interface concernée est mise en surbrillance ;
  lorsqu'il s'agit de placer des éléments sur le schéma, **leur empreinte
  apparaît en trace dorée**. Le didacticiel invite à :
  1. déployer le panneau de tracé du schéma *(jusque-là rangé hors écran,
     **sans un pixel qui dépasse** ; à l'entrée de #10 le panneau revient,
     visible, **replié contre le bord**, et se déplie par son bouton de repli —
     le même qu'en jeu normal, aucune languette flottante. Le repli prend la
     forme du bord qu'il occupe : **bande verticale collée à droite** en
     paysage, **ligne ancrée en bas** en portrait. Le chevron doit être à
     l'écran **et sous le pointeur** : contrôle E2E à l'appui, une fenêtre
     ouverte ou un rangé tardif ne doit jamais laisser la consigne pointer
     le vide)* ;
  2. redimensionner le panneau ;
  3. placer la pile sur le tracé ;
  4. placer l'ampoule sur le tracé (à un endroit éloigné de la pile) ;
  5. sélectionner le gant — l'outil Sélection, actuellement représenté par
     une flèche ; une fois l'outil sélectionné, **le curseur doit prendre la
     forme d'une main** ;
  6. sélectionner l'ampoule tracée ;
  7. déplacer l'ampoule (l'emplacement de destination est indiqué) ;
  8. tourner l'ampoule (la position de destination est indiquée) — à la fin
     des étapes 7 et 8, **les bornes de l'ampoule ne doivent pas toucher
     celles de la pile** ;
  9. tracer un fil entre la pile et l'ampoule — le début de schéma réalisé
     doit être **plutôt à gauche, les éléments écartés, reliés par un grand
     fil** ;
  10. sélectionner la gomme ;
  11. effacer l'ampoule ;
  12. effacer un fil ;
  13. effacer tout le schéma.
  Le texte du didacticiel se pose **au centre de la vue 3D** (pas au-dessus
  du plan) : l'attention est sur le schéma, le texte peut donc rester sur la
  zone 3D même quand le panneau de tracé est déployé *(décision du
  22/12/2026)*.
- **#11 — Tuto « Schéma ».** À la fin du didacticiel, affichage de la page
  tuto qui reprend les commandes du schéma (existe en morceaux dans la page
  « interface » ; **à créer de façon isolée**).
- **#12 — Réussite « Didacticiel terminé ».** À la fermeture de la page de
  tuto, animation de réussite **« Didacticiel terminé »** (**récompense à
  créer**).
- **#13 — Terminer le niveau 1.** Invitation à terminer le niveau ; le schéma
  à réaliser est tracé **en trace dorée** sur le plan : pile horizontale,
  ampoule 2 rangs sous la pile, deux fils verticaux d'une longueur de 2
  chacun. Il n'y a pas d'aide dans ce niveau **puisque le joueur a été guidé
  pas à pas** *(fin dictée par l'auteur le 22/12/2026)*. Le retrait des aides
  vaut **pendant le script d'ouverture** : bouton « Indices » masqué et filet
  § 5 désactivé au niveau 1 tant que le script tourne ; un joueur qui rejoue
  l1 (ou un ancien joueur qui n'a pas vu le script) retrouve indices et filet.
- **#14 — Réussite « Niveau 1 terminé ».** Animation de la réussite, puis la
  boîte s'ouvre **vraiment** : les **deux vis de laiton tournent** (~0,8 s),
  le **couvercle se lève droit et sort du champ** (~0,8 s), et seulement
  alors les **fils cachés se tracent à plat sur la planche**. La modale de
  résultat garde le cliché « boîte fermée » (couvercle encore posé) et le
  cliché « câblage révélé » pour la bascule au clic. *(Même chorégraphie à
  l'indice « tout révéler » et à la visite guidée du filet.)*
- **#15 — Modale du niveau 1 terminé.** Animation des badges.
- **#16 — Didacticiel de fin de niveau.** Fenêtre de résultat ouverte, le
  didacticiel invite successivement à :
  1. cliquer sur la scène 3D pour afficher/cacher les fils ;
  2. basculer entre la vue 3D et la vue schéma ;
  3. pointer les badges nouvellement obtenus ;
  4. pointer les badges restant à acquérir ;
  5. cliquer en dehors de la modale pour la fermer ;
  6. cliquer sur le bouton « Niveau suivant ».
- **#17 — Découverte de l'ampoule 2.** Au début du niveau 2, **avant** que la
  scène 3D soit visible, animation « Vous avez découvert une nouvelle
  ampoule » avec le visuel 3D de la 2ᵉ ampoule, de forme différente de la
  première.
- **#18 — Tuto « Montage en série ».** À la fermeture de l'animation, page
  de tuto du montage en série (déjà existante).
- **#19 — Niveau 2.** Le joueur joue le niveau 2 et le termine.
- **#20 — Tuto « Montage en dérivation ».** Au début du niveau 3, la page de
  tuto de la dérivation (déjà existante) s'affiche.
- **#21 — Niveau 3.** Le joueur joue le niveau 3 et le termine. S'il met du
  temps à trouver, l'invitation à utiliser les indices se propose d'elle-même
  → c'est le **filet du § 5**.
- **#22 — Découverte de l'interrupteur.** Animation de découverte de
  l'interrupteur. *(Pas de découverte animée de la série ni de la dérivation
  ; les badges série et dérivation sont supprimés — arbitre 22/12/2026 : il
  s'agit des jalons de bifurcation de l'album, `derivation-1/2/3` ; il n'a
  jamais existé de badge « série », les cartes « notions » du tutoriel
  restent.)*
- **#23 — Tuto « Interrupteur ».** La page de tuto de l'interrupteur (déjà
  existante) s'affiche.
- **#24 — Niveau 4.** Le joueur joue le niveau 4 et le termine.
- **Suite du jeu** : hors périmètre de ce document (les étapes #22-#24
  concernent le niveau où l'interrupteur apparaît, l4 dans l'ordre
  canonique actuel).

**Sessions de didacticiel rejouées (« Rejouer le didacticiel », arbitre
auteur du 26/12/2026).** Les deux didacticiels guidés vécus (#08 scène 3D,
#10 schéma) se rejouent **indépendamment du niveau courant** : les pages
« La scène 3D » et « Tracer le schéma » du tutoriel portent un bouton
« Rejouer le didacticiel » (jamais pendant le script d'ouverture ni pendant
une autre session). Lancer une session **suspend** le jeu : niveau, schéma en
cours sur l1, pli du panneau et étape du script sont mémorisés
(`progress.session`, reprise après rechargement), puis le jeu se pose sur la
base du niveau 1 et l'étape du script est poussée sur `didac-scene` ou
`didac-schema` — la machine tient donc la main « gratuitement » (filet § 5,
indices et cartes de primes restent muets ; validation du plan jamais
payante). La session scène rend le plan de schéma **totalement absent**
(`panel-hidden`), seule la 3D compte. **Terminer** la session par le geste
décerne le badge correspondant (« Aux commandes ! » pour la scène, « Bon
coup de crayon ! » pour le schéma — la carte se présente à la fermeture de la
session ; le badge du schéma ouvre en outre la **trace dorée gratuite** du
circuit-but sur le plan vide de l1, récompense consultable sans prime ni
impact sur « Malin ») ; « Passer » ne décerne rien. Dans les deux cas, la
fin **rend le jeu exactement où il en était** : niveau, brouillon de l1
(le drill n'écrit jamais par-dessus le vrai travail), pli du panneau, étape
du script.

### 4.1 Inventaire : ce qui existe, ce qui manque

| Étape | Brique | Statut |
|---|---|---|
| #00 | Scène sans planche, panneau replié au 1ᵉʳ lancement | **à créer** (`buildScene`, `wireCollapse`) |
| #01 #03 #17 #22 | Vitrine interactive 3D d'un objet (« Vous avez trouvé… ») | **à créer** — esprit `#prize-overlay`, réplique `models.ts` manipulable ; remplace la planche clouée + vol caméra pour les débuts de partie |
| #06 | Fanfare « Nouvelles pages de tutoriel » : liste en colonne de `pile`, `lampe`, `circuit`, parcourables dans la fenêtre (fonction de #02/#04, fondus le 25/12/2026) | **existante** (`playTutorialSplash`, variante multi-pages) |
| #18 #20 #23 | Pages `serie`, `derivation`, `interrupteur` | **existantes** |
| #05 | Animation de montage ~4 s sur **planche taillée au circuit** (trou par pièce), puis pile + ampoule dans leurs trousses, **puis les fils** tracés sur le bois | **existante** (`scene3d.playMontage`, `sealLayout`) |
| #07 | Page tuto « But du jeu » + **couvercle de bois descendant sur la planche** (les fils de preview disparaissent, le couvercle reste posé : c'est la boîte du jeu) | page **existante** (`pages.ts`) ; couvercle **existant** (`scene3d.closeOpeningWires` → `placeCover`) |
| #08 | Didacticiel scène 3D (6 gestes) | **séquence à réécrire** (`coach.ts`) ; cibles existantes : orbite, molette/pincement, clic ampoule, `#reset-view-btn`, `#backdrop-select` ; surbrillance `coach-target` |
| #09 | Page « commandes de la scène 3D » | **à créer** — isolée de la page « interface » actuelle |
| #10 | Didacticiel schéma (13 gestes) | **séquence à réécrire** ; cibles existantes : `#schema-toggle`, `#panel-grip`, palette, `#tools-edit` ; **empreintes en trace dorée** (généralisation du ghost `showSuggestedWire`) ; **curseur main** quand Sélection est actif (CSS) |
| #11 | Page « commandes du schéma » | **à créer** — isolée de la page « interface » actuelle |
| #12 | Récompense « Didacticiel terminé » | **à créer** (accomplissement + carte de prime) |
| #13 | Invitation à finir l1 avec solution complète en trace dorée | trace dorée = brique de #10 ; solution et validation de l1 existent |
| #14 #15 | Animation de réussite, **ouverture de la boîte** (vis + couvercle levé, puis tracé des fils), modale de résultat | **existantes** (célébration, `scene3d.removeCover` + `revealWires`, `#result-modal`) |
| #16 | Didacticiel dans la modale de résultat (6 gestes) | **séquence à créer** ; commandes existantes : clic photo (révélation fils), `#result-view-toggle`, `#reward-slots`, fermeture au clic extérieur, `#next-level-btn` |
| #19 #21 | Jouer et terminer l2, l3 | **existant** ; l'aide spontanée de #21 est le § 5 |

### 4.2 Conséquences sur les systèmes voisins

- **Tutoriel** : la page « interface » est scindée en deux fiches
  isolées (« scène 3D », « schéma ») et une page « But du jeu » s'ajoute ;
  le script d'ouverture déverrouille les pages au fil de l'eau (le déblocage
  « niveau pourvoyeur » reste la garantie tous chemins pour les anciens
  joueurs).
- **Coach actuel** : les 9 étapes du coach l1 sont **remplacées** par les
  trois séquences #08, #10 et #16 (même logique pure testable, machine à
  étapes alimentée par les gestes réels).
- **Album** : **arbitré le 22/12/2026** — la suppression (#22) vise les
  jalons de **bifurcation** (`derivation-1/2/3`) ; les cartes « notions »
  (pages série/dérivation du tutoriel) restent. `collection.ts`, jalons
  calculés, clés déjà persistées (à écarter à la lecture, comme
  `normalizeEarned`) et E2E album à retoucher.
- **Découvertes matérielles** : **arbitré le 22/12/2026** — pendant le
  script d'ouverture, des vitrines remplacent le vol caméra vers la planche
  clouée (`ampoule-2` au niveau 2, `interrupteur-1` au niveau 4) ; **après
  le niveau 4, le vol caméra reste la règle** pour les objets suivants
  (ampoules 3-4, interrupteurs 2-3).
- **Persistance** : l'avancement du script d'ouverture (on en est à #06, pas
  #02) doit être sauvegardé pour qu'un rechargement ne rejoue pas toute
  l'ouverture ; les joueurs ayant déjà progressé avant cette version ne
  voient pas le script (clé `progress` à définir).
- L'ordre canonique des niveaux n'est pas touché : le script se greffe sur
  l1→l4 tels qu'ils sont.

### 4.3 Points arbitrés *(réponses de l'auteur, 22/12/2026)*

1. **#13** : « Il n'y a pas d'aide dans ce niveau **puisque le joueur a été
   guidé pas à pas**. » Le retrait des aides vaut **pendant le script** :
   bouton « Indices » masqué et filet § 5 désactivé au niveau 1 tant que le
   script tourne ; rejouer l1 (ou un ancien joueur sans script) rend indices
   et filet normalement.
2. **Badges** : supprimer les jalons de bifurcation de l'album
   (`derivation-1/2/3`) ; les cartes « notions » restent.
3. **« Passer »** : conservé sur #08, #10 et #16 ; après un skip, une ligne
   d'objectif reste affichée tant que l'étape n'est pas faite, et le filet
   § 5 peut prendre le relais.
4. **Après le niveau 4** : vitrines uniquement pendant le script ; ensuite
   le vol caméra vers la planche clouée garde la main.
5. **Texte du didacticiel #10** : posé **au centre de la vue 3D**, y compris
   une fois le panneau schéma déployé — l'attention est sur le schéma, le
   texte peut rester sur la zone 3D.

## 5. Filet en cours de partie *(niveaux suivants, hors script d'ouverture)*

> Visé par l'étape #21 : « l'invitation à utiliser les indices se propose
> d'elle-même si le joueur met du temps à trouver ». S'appuie sur la carte
> conseil déjà codée (§ 3) et la complète.

- **Veille d'inactivité** : après ~20 s sans geste sur les 10 premiers
  niveaux, une **indication muette** clignote sur la prochaine action utile
  (surlignage de cible, pas de texte), réutilisant les cibles du coach ;
  après ~45 s, le toast « Tu peux commencer par poser pile et lampe sur le
  plan » + flèche vers la réserve.
- **Proposer l'indice, jamais l'ouvrir à sa place** *(décisions des
  21-22/12/2026)* : à la 3ᵉ occurrence d'erreurs dans un même niveau
  (`interventionSeen` existe déjà), une **modale** s'affiche : « Tu sembles
  bloqué. Le bouton d'indice est là pour t'aider. Tu peux aussi effacer ton
  schéma et recommencer. » avec trois boutons d'action :
  - **« Découvrir les indices »** : ferme la modale puis met le **focus du
    didacticiel** (surlignage façon coach) sur le bouton « Indices » ;
  - **« Tout effacer »** : ferme la modale puis met le focus du didacticiel
    sur le bouton « Tout effacer » (rangée d'édition) ;
  - **« Merci, je continue seul »** : ferme la modale sans rien d'autre.
  La modale **montre** la sortie, c'est l'élève qui appuie : le jeu ne clique
  jamais « Indices » ni « Tout effacer » à sa place.
- **Pas de harcèlement** *(décision du 22/12/2026)* : la modale tombe **au
  plus une fois par niveau**, « Recommencer » compris (mémorisé par niveau,
  comme les occurrences d'erreur). En pied de modale, une case **« Ne plus
  proposer cette fenêtre »** : si elle est cochée à la fermeture, la question
  ne réapparaît plus jamais, quels que soient les niveaux et les blocages
  (drapeau global persisté avec le reste de la progression ; seul le reset
  complet la ramène — les boutons « Indices » et « Tout effacer » restent de
  toute façon disponibles en clair).
- **Halte à l'impasse silencieuse** : si le plan est vide depuis 2 minutes ou
  4 échecs de suite, proposer la **« visite guidée »** : révélation 3D +
  ghost des fils à poser (briques existantes : `revealWires`,
  `showSuggestedWire`) avec remise à zéro du plan.
- Critères : l'élève passif (sim sans geste) reçoit un signal < 25 s ;
  l'élève actif (e2e-normal) ne voit toujours **aucune** aide non sollicitée ;
  aucun parcours où le jeu clique « Indices » ou « Tout effacer » à la place
  du joueur — la modale se contente de mettre le focus du didacticiel sur le
  bouton choisi ; au plus une modale « bloqué » par niveau, plus aucune si la
  case « Ne plus proposer » a été cochée.

## 6. Ce qu'on ne fait pas

- Pas de personnage-assistant bavard ni de voix : les signaux restent
  spatiaux (surlignage, ghost, puce, vitrines 3D) — fidèles à l'esprit
  « apprendre par le geste » du coach.
- Pas d'auto-tracé du schéma par le jeu (l'élève tient toujours le crayon) ;
  la trace dorée et la visite guidée **montrent**, ne font pas.
- Pas d'aide non sollicitée pour l'élève qui avance (exigence portée par
  `e2e-normal.mjs`) — le script d'ouverture lui est réservé : il ne tourne
  qu'à la première ouverture.
- Rien qui casse l'ordre canonique des niveaux ; les évolutions de
  `progress.*` et les suppressions d'album décidées par le script sont
  outillées (migration à la lecture, comme `migration.ts`). Chaque étape
  respecte `prefers-reduced-motion` (comme la découverte « objet trouvé »).
