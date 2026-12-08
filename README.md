# Jeu Sacha — La boîte noire de l'électricité

Jeu pédagogique de circuits électriques pour le collège (6e–5e en v1) : le joueur
expérimente une **boîte noire 3D interactive** (interrupteurs à actionner, ampoules à
visser/dévisser) dont le **câblage est caché**, et doit tracer le **schéma électrique
normalisé** (symboles CEI 60617) correspondant au comportement observé. Le câblage réel
est révélé à la fin, quand le schéma est trouvé.

- Concept et architecture : `docs/concept.md`
- État de l'art et cadre pédagogique : `docs/recherche.md`

## Démarrage

Prérequis : Node.js ≥ 20 (sans installation système : le tarball officiel dans
`~/.local/node`, puis `export PATH="$HOME/.local/node/bin:$PATH"`).

```bash
npm install        # dépendances
npm run dev        # serveur de développement (http://localhost:5173)
npm test           # tests unitaires (solveur + validation topologique)
npm run build      # vérification des types + build statique dans dist/
npm run preview    # sert le build de production
```

Le build est une **application web statique** : `dist/` se déploie sur n'importe quel
hébergement statique (ou s'ouvre en local). Aucune base de données, aucun compte.
(La couche PWA hors-ligne est prévue mais pas encore activée.)

## Structure

```
index.html            squelette de la page (scène 3D + plan de schéma)
src/
  main.ts             assemblage : niveaux, état, indices, sauvegarde localStorage
  game/
    types.ts          types niveaux/état (le câblage est un fichier de niveau)
    solver.ts         solveur DC (analyse nodale MNA) — source de vérité
    graph.ts          schéma ↔ graphe de nœuds + isomorphisme (validation)
    validate.ts       pré-checks (composants, boucle fermée) + verdict
    unionfind.ts      fusion des bornes reliées par fils
    scene3d.ts        scène Three.js (base, composants cliquables, révélation)
    board.ts          éditeur SVG du schéma (grille, symboles CEI, fils)
  levels/
    l1.json … l4.json niveaux (composants + câblage + consigne + indices)
    index.ts          chargement + validation de cohérence des niveaux
tests/                tests Vitest du solveur et de la validation
docs/                 concept et recherche (à lire avant de concevoir)
```

## Conventions de simulation (v1)

- Pile idéale **6 V**, borne + appelée `pos`.
- Lampe = résistance de 60 Ω (nominale 0,1 A sous 6 V) ; luminosité ∝ (I/I_nominal)².
  Deux lampes identiques en série → ~0,25 de luminosité chacune (effet voulu).
- Interrupteur fermé ≈ 0,01 Ω ; ouvert = circuit interrompu. Ampoule dévissée = interruption.
- Court-circuit détecté si le courant de pile dépasse 1 A (10× nominal).
- Règle du plan de schéma : deux fils qui se touchent sur un point de grille sont
  **connectés** (pour éviter une connexion involontaire, faire un détour).

## Créer un niveau

Un niveau est un JSON dans `src/levels/` : `components` (type, `position` [x, y, z] sur
la base, état initial), `wires` (paires de bornes `id.terminal`), `prompt`, `hints`
(3 paliers, `reveal: "wire" | "all"` autorisé). Le câblage est à la fois le circuit
simulé et la réponse attendue. Ajouter le fichier et l'importer dans `src/levels/index.ts`.

## Choix structurants (rappel)

- Le câblage est un **données** (JSON), jamais de la géométrie : la scène 3D, le solveur
  et le validateur partagent la même source de vérité.
- Validation **topologique** : isomorphisme de graphe ancré sur la pile ; l'ordre des
  dipôles en série et la mise en page sont ignorés ; les deux orientations globales sont
  acceptées.
- La logique (`game/solver.ts`, `game/graph.ts`, `game/validate.ts`) est pure et testée
  sans DOM ; le DOM (Three.js, SVG) ne fait qu'afficher et collecter les interactions.

## À faire ensuite

- PWA : manifest + service worker (hors-ligne classe).
- Niveaux L5–L7 (interrupteur sélectif, série/dérivation mixte, objet du quotidien).
- Export du schéma (PNG), réglages (son, indices automatiques).
- Émiettement du bundle (Three.js à la demande) si besoin sur Chromebook modestes.
