# AGENTS.md

## Projet
- `jeu-elec` : jeu pédagogique de circuits électriques. Le joueur expérimente une **boîte noire 3D interactive** (interrupteurs à actionner, ampoules à visser/dévisser) dont le **câblage est caché** ; il doit **tracer le schéma électrique normalisé** (CEI 60617). Difficulté croissante, type programme collège 6e→3e.
- **Docs de référence** : `docs/concept.md` (concept, boucle, validation, architecture), `docs/recherche.md` (état de l'art), `docs/prise-en-main.md` (chronologie niveau 1, filet, scénarios), `docs/conventions.md` (conventions détaillées d'implémentation).
- **Décisions confirmées (2026-12-07)** : cible = classe (navigateur, sans installation, hors-ligne) ; v1 = 6e-5e uniquement ; dessin = symboles CEI + fils droits snapped à la grille.
- **Stack validé** : TypeScript + Vite (PWA) + Three.js (3D) + SVG (schéma) + solveur DC en TS + niveaux en JSON.

## Commandes (depuis la racine du dépôt)

Node.js : `export PATH="$HOME/.local/node/bin:$PATH"` si besoin.

- `npm install` — dépendances
- `npm run dev` — serveur de développement
- `npm test` — tests Vitest (sans DOM)
- `npm run build` — `tsc --noEmit` puis build Vite statique dans `dist/`
- `npm run lint` / `npm run lint:fix` — ESLint
- `npm run format` / `npm run format:check` — Prettier
- `npm run preview` — sert le build de production
- E2E : `scripts/e2e/` (Playwright + chromium hors dépôt, voir `scripts/e2e/README.md`)
- Scripts de campagne : `npx vite-node scripts/<name>.ts` (voir `docs/conventions.md`)

## Déploiement (Vercel)

- Production : **`https://jeu-elec.alexandredomange.fr`** — auto-déploiement GitHub
  (chaque push sur `main` construit et publie).
- Anti-indexation : `vercel.json` + `public/robots.txt`.
- CI : `.github/workflows/ci.yml` (lint + format + tsc + tests + build).

## Structure

- `src/game/` : logique **pure et testée sans DOM** (solver, graph, validate, etc.).
  Ne pas y importer Three.js ni toucher `document`.
- `src/ui/` : modules d'orchestration UI par domaine, dependencies injectées via
  `init<Domain>Ui(deps)`. `main.ts` reste l'orchestrateur.
- `src/state/persistence.ts` : forme persistée `Progress`, migrations.
- `src/levels/*.json` : niveaux déclaratifs (788 niveaux, campagne exhaustive).
- `src/data/wire-targets.json` : objectifs « Économie de fils ».
- Détail complet : **`docs/conventions.md`**.

## Règles de travail
- Le stack est validé ; ne pas l'échanger sans accord explicite.
- Le dessin du schéma se fait en 2D ; la 3D sert uniquement à représenter la situation physique.
- Le câblage des circuits est des **données** (fichiers de niveau), pas de la géométrie 3D.
- La validation du schéma tracé doit être topologique (graphe), pas pixel à pixel.
- Committer des changements vérifiés (lint + format + tsc + tests + build) au fil de
  l'avancement, messages en français. Push en autonomie vers `origin/main` dès que
  les garde-fous sont verts.
