# Prise en main — chronologie vécue au niveau 1 et scénario d'évolution

Document de conception **en attente de validation** : la phase 0 (filet de
sécurité) et la phase 3 (accomplissement « Malin ») sont déjà codées et
vérifiées ; le reste est proposé.
Chiffres mesurés le 21/12/2026 par simulations navigateur rejouables
(`/home/alexandre/.local/e2e-jeu-elec/` : `sim-play-l1*.mjs`,
`e2e-accompaniment.mjs`, `e2e-normal.mjs`), sur le niveau 1, élève de 6e le
premier jour, clavier/souris, écran 1280×800.

## 1. Ce que vit réellement l'élève (chronologie mesurée)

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

## 3. Filet déjà en place (phase 0 — codée, vérifiée, commit `027e615`)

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
- Vérifié par `e2e-accompaniment.mjs` (carte aux récidives, ghost, fiche
  débloquée, victoire ensuite possible) et `e2e-normal.mjs` (jamais de carte
  au premier faux pas) ; suites de phase inchangées.

## 4. Scénario d'évolution — « l'escabeau » : chaque palier répond à un
signal mesurable, du plus doux au plus engagé

> Principe directeur : **le jeu parle quand l'élève hésite, jamais quand il
> agit.** Chaque palier est indépendant, activable par drapeau, et testable
> sans DOM pour la logique (comme `coach.ts`).

### Phase 1 — La première minute sans conflit *(coût : quelques heures ; impact : fort)*
- **Séquencer l'ouverture** : la modale du tutoriel ne s'ouvre plus d'office
  en parallèle du coach ; elle est proposée **après** le coach (bandeau discret
  « Une fiche t'attend : le circuit en série »), ou remplacée par une page
  d'accueil unique de 3 lignes max. Le coach (geste) garde la main seul.
- **Baliser l'objectif avant le geste** : pendant chaque étape du coach, la
  cible (pièce de la boîte, bouton de palette, case) est surlignée (le
  surlignage existe pour le coach : le rendre un peu plus présent — halo
  animé — et l'étendre, hors coach, aux 2 premières actions libres de l1 :
  « poser la pile », « poser la lampe »).
- Critères d'acceptation : à t < 10 s, jamais deux surfaces pédagogiques
  ouvertes simultanément ; l1 rejoué sans lire atteint la victoire.

### Phase 2 — Le jeu reprend la parole *(coût : 1-2 jours ; impact : le plus fort sur le décrochage)*
- **Veille d'inactivité** : après ~20 s sans geste sur les 10 premiers
  niveaux, une **indice muet** clignote sur la prochaine action utile
  (surlignage de cible, pas de texte), réutilisant les cibles du coach ;
  après ~45 s, le toast « Tu peux commencer par poser pile et lampe sur le
  plan » + flèche vers la réserve.
- **Proposer l'indice, jamais l'ouvrir à sa place** *(décisions des 21-22/12/2026)* :
  à la 3ᵉ occurrence d'erreurs dans un même niveau (`interventionSeen` existe
  déjà), une **modale** s'affiche : « Tu sembles bloqué. Le bouton d'indice
  est là pour t'aider. Tu peux aussi effacer ton schéma et recommencer. »
  avec trois boutons d'action :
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

### Phase 3 — Dédramatiser l'aide *(coût : fait)*
- ✅ **L'aide rapporte** *(codé le 21/12/2026)* : accomplissement **« Malin »** — réussir
  un niveau où l'on a demandé de l'aide (indice consommé ou conseil accepté :
  fiche ouverte depuis la carte conseil, fil jumeau affiché). La demande d'aide
  devient un geste de jeu valorisé, en plus de la prime « Autonomie » gardée
  pour la victoire sans aide.
- Critères : `achievements.ts` (clé stable, jamais d'id de niveau) — remplis.
- *Nota (22/12/2026)* : l'aide « il manque 1 fil » (compter ce qui reste à
  tirer) a été proposée puis **écartée** par l'auteur du jeu ; « plan propre »
  était sans objet (le bouton « Tout effacer » existe déjà) — l'échappatoire
  par l'effacement vit désormais dans la modale de la phase 2.

### Phase 4 — Règler la sortie du coach *(coût : quelques heures)*
- **Après un « Passer le didacticiel », ne pas laisser l'élève sans cap** :
  une ligne d'objectif reste affichée en bas de l'écran tant que le niveau
  n'est pas réussi — au niveau 1 : « Objectif : poser la pile et la lampe,
  puis les relier par 2 fils pour que la lampe s'allume. »
- **Ne pas ignorer l'élève qui déborde du script** : s'il fait à l'avance un
  geste que le coach allait demander (révisser la lampe avant l'étape dite),
  ce geste **compte** : l'étape concernée est validée et la consigne suivante
  s'affiche, au lieu du silence actuel.

## 5. Ce qu'on ne fait pas

- Pas de personnage-assistant bavard ni de voix : les signaux restent
  spatiaux (surlignage, ghost, puce) — fidèles à l'esprit « apprendre par le
  geste » du coach.
- Pas d'auto-tracé du schéma par le jeu (l'élève tient toujours le crayon) ;
  la visite guidée montre, ne fait pas.
- Pas d'aide non sollicitée pour l'élève qui avance (exigence portée par
  `e2e-normal.mjs`).
- Rien qui casse l'ordre canonique des niveaux, les clés de `progress.*` ou
  la sémantique des primes existantes ; chaque palier respecte
  `prefers-reduced-motion` (comme la découverte « objet trouvé »).
