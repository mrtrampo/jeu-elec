# Revue du projet — 2026-12-31

Revue minutieuse de l'organisation, du code, des choix technologiques et de la
conception pédagogique, comparée à l'état de l'art. Méthode : lecture complète
de `concept.md`, `recherche.md`, `prise-en-main.md`, `AGENTS.md`, de la logique
pure (`src/game/`), de l'orchestration (`src/main.ts`), des configs, des scripts
et des tests. Vérifications exécutées : `npm test` → **4119 tests, 16 fichiers,
tous verts** ; `npm run build` (tsc + Vite) → **OK**.

## 1. Synthèse exécutive

| Dimension | Appréciation |
|---|---|
| Conception pédagogique | **Très forte** — créneau identifié face à l'état de l'art, mécanique « boîte noire → schéma CEI » cohérente avec le programme 6e→3e |
| Architecture logique | **Excellente** — séparation stricte logique pure / DOM / Three.js, machines à états pures testées |
| Orchestration (`main.ts`) | **Point faible majeur** — 4548 lignes, ~130 fonctions, god object |
| Choix technologiques | **Sains et justifiés** (TS + Vite + Three.js + SVG), mais livrables incomplets (PWA absente, bundle 2 Mo, pas de lint/CI) |
| Tests & vérification | **Au-dessus de la moyenne** — 4119 tests dont validation de campagne entière (788 niveaux) |
| Dette technique | Modérée, concentrée sur l'orchestration et l'outillage |

Le projet est **sain, bien documenté, exceptionnellement testé pour sa taille**,
avec une dette principale : `main.ts` et l'outillage de livraison (hors-ligne,
bundle, CI).

## 2. Organisation du projet

```
jeu-elec/
├── docs/            concept.md, recherche.md (état de l'art concurrentiel !),
│                    prise-en-main.md, progression.md (généré)
├── src/
│   ├── game/        logique PURE testée sans DOM : solver (MNA), graph
│   │                (isomorphisme), validate, progression, rewards, coach,
│   │                opening, filet, fire, wireplan, planche, collection…
│   ├── tutorial/    pages.ts (contenu) + view3d.ts (maquettes 3D)
│   ├── levels/      788 JSON déclaratifs + index.ts (790 imports statiques)
│   ├── main.ts      4548 lignes — orchestration DOM + état + sauvegardes
│   ├── board.ts     1733 l. (SVG, classe Board)
│   ├── scene3d.ts   2540 l. (Three.js)
│   └── backdrops.ts 1238 l. (décors)
├── scripts/         solveurs hors-ligne (wire-solver 644 l., énumération
│   │                topologique), 20+ suites E2E Playwright
└── tests/           16 fichiers, 4119 tests
```

**Points forts :**
- La séparation `src/game/` (pur, testable node) vs `scene3d.ts`/`board.ts`
  (vues) vs `main.ts` (état) est une architecture **saine et conforme aux
  bonnes pratiques**. C'est la décision la plus importante du projet et elle
  est tenue.
- Les niveaux sont de vraies **données déclaratives** : le câblage est la
  solution, une seule source de vérité pour solveur/validateur/révélation 3D.
- Documentation remarquable : `recherche.md` compare **19 outils concurrents**
  (PhET, PhET-CC, DCACLab, EEduVista…) — travail d'état de l'art réel.

**Points faibles :**
- `main.ts` (4548 l., ~25 % du code source) concentre : persistence et
  migrations de sauvegarde, layout UI, coach, filet, tutoriel, script
  d'ouverture, album, primes, modale de résultat, panneaux. Seul vrai
  problème structurel.
- `src/levels/index.ts` fait **790 imports statiques** de JSON (3,2 Mo de
données) : chaque niveau alourdit le bundle initial.
- `wire-targets.json` (332 Ko, chunk séparé) est importé dynamiquement depuis
  `src/main.ts` mais **réside dans `tests/fixtures/`** — un fichier de
  production dépendant d'un répertoire de tests.

## 3. Revue de code détaillée

### 3.1 Logique pure — excellente

**`solver.ts` (MNA)** : analyse nodale modifiée avec pile réelle (fém +
résistance interne 0,5 Ω répartie en deux moitiés), élimination de Gauss avec
pivot partiel, conditionnement par fuite `LEAK = 1e-6` (îlots flottants),
seuil de courant observable 1e-4 A. Implémentation **correcte et bien
commentée**. Réserves mineures : `solveLinear` n'a pas de garde contre un
pivot nul (la fuite le prévient en pratique) ; le ratio de conditionnement
~10⁸ reste confortable en double précision mais mériterait un test de
non-régression numérique.

**`graph.ts` (validation topologique)** : réduction de série (nœuds de degré 2
fusionnés en multisettes triées) + isomorphisme ancré sur la pile avec
raffinement de couleurs et backtracking. **Correct et bien dimensionné** pour
≤ 12 arêtes. Limite théorique : la réduction d'un nœud de degré 2 portant
**deux arêtes parallèles** vers le même voisin serait fusionnée à tort ; cas
absent de la campagne (vérifié par les tests d'exhaustivité), un garde-fou
serait bon. Convention « deux fils partageant un point de grille sont
connectés » documentée et assumée.

**`progression.ts`** : ordre canonique par score de complexité, avec
**détection des stratégies pédagogiques par simulation** (court-circuit,
détournement détectés en simulant toutes les combinaisons d'interrupteurs —
jamais devinés des métadonnées). Difficulté **mesurée par le comportement**,
pas déclarée. Le « diable » au rang 666 est un pari fragile mais documenté et
verrouillé par les tests.

**`rewards.ts`, `wireplan.ts`, `planche.ts`, `opening.ts`, `coach.ts`,
`filet.ts`, `fire.ts`** : machines à états pures, fortement testées. Le badge
« Aux normes » (Dijkstra lexicographique coudes×longueur) est une belle
algorithmique appliquée à la normativité CEI. Le routeur planaire
`wireplan.ts` (Dijkstra à pénalité de virage, repli `relaxCrossing` avec
surélevation physique) est de qualité professionnelle.

### 3.2 `main.ts` — la dette principale

4548 lignes, ~130 fonctions, mélange de :
- persistence et migrations de sauvegarde (non idempotentes, stampées — bien
  pensé) ;
- orchestration de 6 machines à états simultanées (opening, coach, session
  tutoriel, filet, primes, feu) ;
- rendu DOM direct (`$()` + `getElementById` partout).

Risques concrets : tests unitaires impossibles sur cette partie (d'où les 20+
suites E2E Playwright en compensation — coûteuses, manuelles) ; tout
changement de layout UI risque des régressions croisées entre script
d'ouverture / session rejouée / filet.

### 3.3 Persistence

Tout l'état (y compris `schemas: Record<levelId, Schematic>` — le schéma de
chaque niveau joué) est sérialisé en **un seul `localStorage`** à chaque
sauvegarde. Avec 788 niveaux, le volume de schémas sauvegardés peut approcher
le quota typical de 5 Mo. Pas bloquant aujourd'hui, mais un garde-fou
(compression, purge des schémas anciens, ou IndexedDB) serait prudent.

### 3.4 Outillage

- **Pas de lint ni de formatter** (ni ESLint, ni Prettier, ni
  `.editorconfig`) alors qu'AGENTS.md mentionne une commande lint.
- **Pas de CI** (pas de `.github/workflows`) : vérification 100 % locale.
- Tests unitaires : **très bons** (4119 tests, dont 2368 tests de campagne :
  unicité inventaire+topologie des 788 niveaux ; 1552 tests sur les objectifs
  de fils).
- E2E : 20+ suites Playwright bien documentées (`scripts/e2e/README.md`), mais
  chromium hors dépôt, chemins en dur, exécution manuelle — fragile et non
  répété en CI.

## 4. Choix de langages et technologies vs état de l'art

| Choix | Verdict | Comparaison état de l'art |
|---|---|---|
| **TypeScript strict** | ✅ Excellent | Standard de l'industrie ; config stricte complète |
| **Vite 6** | ✅ Excellent | Standard de facto ; `base: './'` bien pensé pour clé USB/serveur d'école |
| **Three.js** | ✅ Justifié | Choix documenté face à Babylon.js/PlayCanvas/Godot — Godot export web (WASM + COOP/COEP) mauvais fit ; Three.js bon choix pour scène low-poly |
| **SVG pour le schéma** | ✅ Excellent | Hit-testing par élément, netteté, export PNG trivial — meilleur que canvas 2D pour l'accessibilité et l'édition |
| **Solveur DC maison (MNA)** | ✅ Approprié | Pas besoin de SPICE pour ≤ 12 branches ; PhET utilise aussi des solveurs nodaux allégés |
| **Validation par isomorphisme maison** | ✅ Approprié | Backtracking + réduction de série suffisent ; une lib ajouterait du poids pour zéro gain |
| **localStorage** | ⚠️ Acceptable | Suffisant pour la progression, limite atteinte pour les schémas (§ 3.3) ; PhET-CC fait de même |
| **Application statique + Vercel** | ✅ Cohérent | Zéro backend = parfait pour une cible classe ; anti-indexation `noindex` bien pensée |
| **PWA / hors-ligne** | ❌ **Non livré** | `concept.md` exige « idéalement hors-ligne (PWA) » ; **ni manifest, ni service worker** (`public/` ne contient que `robots.txt`) |
| **Bundle** | ⚠️ 2,0 Mo (303 Ko gzip) | Avertissement Vite > 500 Ko non traité ; three.js + 788 JSON statiques. Code-splitting (`import.meta.glob` paresseux, chunk three.js séparé) = état de l'art |

**Verdict stack** : les choix sont les bons et bien justifiés. Ce qui manque
n'est pas un choix mais des **livrables d'outillage** (PWA, code-splitting,
lint, CI).

## 5. Conception pédagogique vs état de l'art

**Forces face aux concurrents :**
- Le créneau « 3D interactif + schéma CEI à tracer + progression structurée »
  est peu occupé — positionnement réel.
- Validation **topologique** (ordre en série sans importance), pedagogiquement
  correcte et conforme au programme de 5e.
- **Pile réelle** (résistance interne → effondrement de tension en
  court-circuit) reproduit un comportement physique observable, là où beaucoup
  de sims-jouets utilisent une pile idéale.
- Le **filet de sécurité** (§ 5) répond à une bonne pratique : ne jamais
  bloquer l'élève, ne jamais cliquer à sa place.
- Script d'ouverture « pièce par pièce » avec didacticiels guidés par les
  gestes réels — comparable aux meilleures pratiques PhET.

**Axes d'amélioration pédagogiques :**
1. **Accessibilité orale** : bouton audio sur les consignes (pattern EEduVista)
   — absent, utile pour des élèves de 6e.
2. **Export/partage** : PNG/JSON/QR (pattern PhET-CC) — absent, utile pour les
   copies d'élèves.
3. **Mode enseignant** : affectation/notation (pattern DCACLab) — hors
   périmètre v1 assumé.

## 6. Propositions d'amélioration priorisées

| # | Proposition | Effort | Impact |
|---|---|---|---|
| 1 | **Décomposer `main.ts`** en modules d'orchestration par domaine (`progress store`, `prizes`, `tutorial controller`, `opening controller`, `filet controller`, `result modal`, `layout`) avec un pattern store/événements | Élevé | **Critique** |
| 2 | **Livrer la PWA** (`vite-plugin-pwa`) : manifest + service worker — tenir la promesse « hors-ligne en classe » | Faible | **Élevé** (fonctionnel) |
| 3 | **Code-splitting** : chunk three.js séparé, niveaux via `import.meta.glob` paresseux → bundle initial réduit | Moyen | Élevé (Chromebooks) |
| 4 | **Outillage** : ESLint (typescript-eslint) + Prettier + CI GitHub Actions (tsc + tests + build) | Faible | Moyen |
| 5 | **CI E2E** avec l'image Docker Playwright officielle | Moyen | Moyen |
| 6 | Garde-fou de volume localStorage (compression/purge des schémas anciens) | Faible | Moyen |
| 7 | Déplacer `wire-targets.json` de `tests/fixtures/` vers `src/data/` | Trivial | Faible |
| 8 | Tests de robustesse : garde pivot nul dans `solveLinear`, cas degré-2 à arêtes parallèles dans `reduceSeries`, propriétés avec `fast-check` | Faible | Faible |
| 9 | Accessibilité : audit clavier des interactions 3D, bouton audio des consignes | Moyen | Pédagogique |
| 10 | Alléger `AGENTS.md` (400+ lignes injectées à chaque session) en le renvoyant vers `docs/` | Faible | Organisation |

## 7. Conclusion

Projet **conceptuellement mûr et techniquement sain** : logique métier de
qualité rare (pure, testée, validée sur campagne entière), choix
technologiques les bons et documentés contre l'état de l'art, pédagogie au
niveau ou au-dessus de la moyenne des concurrents. Trois chantiers pour la
prochaine étape : **la décomposition de `main.ts`**, **la livraison effective
du hors-ligne (PWA)**, **l'industrialisation (lint + CI + code-splitting)**.
