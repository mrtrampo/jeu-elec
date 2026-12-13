# AGENTS.md

## Projet
- `jeu-sacha` : jeu pédagogique de circuits électriques. Le joueur expérimente une **boîte noire 3D interactive** (interrupteurs à actionner, ampoules à visser/dévisser) dont le **câblage est caché** ; il doit **tracer le schéma électrique normalisé** (CEI 60617) correspondant au comportement observé. Le câblage n'est **révélé qu'à la fin** (animation d'ouverture de la base). Difficulté croissante, type programme collège 6e→3e.
- **Docs de référence** : `docs/concept.md` (concept de jeu, boucle, validation, architecture) et `docs/recherche.md` (état de l'art, cadre pédagogique, bonnes pratiques 3D). Lire avant toute conception.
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
- `node scripts/e2e-smoke.mjs` — test fumée navigateur headless (histogramme,
  badges, bascule de la modale) ; présuppose `npx vite --port 5199` et un
  chromium Playwright hors dépôt — en-tête du script pour la configuration

## Structure et conventions

- `src/game/` : logique **pure et testée sans DOM** — `solver.ts` (MNA, source de vérité),
  `graph.ts` (schéma ↔ graphe + isomorphisme), `validate.ts`, `unionfind.ts`, `types.ts`.
  Ne pas y importer Three.js ni toucher `document`.
- `src/game/scene3d.ts` (Three.js) et `src/game/board.ts` (SVG) : affichage et
  interactions uniquement ; l'état du jeu vit dans `src/main.ts`.
- `src/levels/*.json` : niveaux déclaratifs (composants + câblage + consigne + indices) ;
  le câblage est aussi la solution. Les importer dans `src/levels/index.ts`.
- L'**ordre des niveaux est canonique** (courbe « dents de scie », tri croissant
  du score de `complexityBreakdown` — composantes matérielles **et** stratégies
  pédagogiques détectées par simulation ; voir `docs/progression.md`) :
  `LEVELS[i].id === l{i+1}`. Déplacer un niveau = le renuméroter partout
  (fichiers, ids, fixture wire-targets, refs des tests).
- Conventions physiques : pile 6 V **réelle** (résistance interne 0,5 Ω ; en court-circuit la
  tension aux bornes s'effondre et les lampes s'éteignent), lampe 60 Ω (0,1 A nominal),
  luminosité ∝ (I/I_nom)², interrupteur fermé 0,01 Ω, court-circuit si I(pile) > 1 A.
  Dans le plan de schéma, deux fils qui partagent un point de grille sont connectés.
- Le dépôt est versionné en git (branche `main`) : committer des changements
  vérifiés (tsc + tests + build) au fil de l'avancement, messages en français.

## Règles de travail
- Le stack est validé (voir ci-dessus) ; ne pas l'échanger sans accord explicite de l'utilisateur.
- Le dessin du schéma se fait en 2D ; la 3D sert uniquement à représenter la situation physique.
- Le câblage des circuits est des **données** (fichiers de niveau), pas de la géométrie 3D ; le solveur DC embarqué est la source de vérité du comportement et de la réponse attendue.
- La validation du schéma tracé doit être topologique (graphe), pas pixel à pixel : l'ordre des symboles en série est sans importance.
- Dès que le stack et l'outillage sont choisis, mettre à jour ce fichier avec les commandes exactes (build, test, lint) et les conventions du projet.
