# Suites E2E de phase

Scénarios navigateur complets (Playwright + chromium headless) qui rejouent
des prises en main vécues — distincts des tests unitaires Vitest (logique
pure, sans DOM) et du test fumée historique `scripts/e2e-smoke.mjs`.

## Lancement (identique pour toutes)

```sh
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(git rev-parse --show-toplevel)"        # racine du dépôt
npx vite --port 5199 --strictPort            # serveur de dev (autre terminal)

export CHROME_BIN="$HOME/.cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell"
export LD_LIBRARY_PATH="$HOME/.local/lib/extra:$LD_LIBRARY_PATH"  # si libasound.so.2 absente

node scripts/e2e/e2e-album.mjs
```

- Campagne complète (toutes les suites, une par une, logs dans
  `/tmp/opencode/e2e-<suite>.log`) : `scripts/e2e/run-all.sh`.

- `playwright-core` est une **devDependency** du dépôt : l'import fonctionne
  par défaut. Sur une machine où il vit ailleurs, surcharger par
  `PLAYWRIGHT_CORE_URL=file:///chemin/playwright-core/index.mjs`.
- `CHROME_BIN` localise l'exécutoire chromium du cache Playwright (exit 127
  sinon). Le chemin par défaut des scripts pointe la version 1259 ; ajuster
  par la variable d'environnement.
- Les captures et JSON d'échec s'écrivent dans `/tmp/opencode` (volatil).

## Embûches connues (à lire avant d'écrire une nouvelle suite)

- **Seed localStorage (`jeu-elec.v1`)** : toujours poser `migratedIds: true`
  ET `migrationStamp: 2` dans l'objet gravé, sinon la lecture prend la
  sauvegarde pour une relique et **remappe les ids** fournis (un
  `modalSeen: ['l7']` devient `l8`…).
- Un `level: N` semé ramène au premier niveau non réussi au démarrage
  (déblocage séquentiel) : appeler `__goto(N)` après le seed/rechargement
  pour aller vraiment au rang.
- Les `.click()` JS ne produisent pas de `pointerdown` : les horloges de
  veille (filet § 5) ne courent pas entre gestes simulés — d'où
  `__filetRewind(ms)` qui rembobine et fait un tick synchrone.
- Après toute navigation : vitrine d'entrée, cartes de primes en file et
  fiche de tutoriel auto-ouverte se rangent avant de mesurer (voir
  `closePrizes` dans `e2e-filet.mjs`).

## Contenu

| fichier | rôle |
| --- | --- |
| `e2e-discovery.mjs` | fil infini en réserve + découverte « objet trouvé » (vol caméra) |
| `e2e-prize.mjs` | écran plein écran des récompenses + poignée du panneau — seede `opening:'off'` |
| `e2e-panel.mjs` | repli du panneau de dessin sur **toutes** les dimensions (desktop colonnes et empilé, téléphone empilé et paysage) + persistance ; pastillon « Ambiance et caméra » (replié par défaut, coin bas gauche déplié comme replié, collé à la barre repliée en empilé) |
| `e2e-album.mjs` | album de collection (fanfares = cartes, pastille, rétrocollecte) |
| `e2e-tally.mjs` | défis d'usure (compteurs cumulés, accomplissements) |
| `e2e-fire.mjs` | incendie de la pile + cartes d'accomplissements |
| `e2e-lampecc.mjs` | lampe court-circuitée (pont oscillant, l38) |
| `e2e-accompaniment.mjs` | filet d'accompagnement § 3 (carte conseil en boucle, fil fantôme, fiche depuis le conseil) — seede `opening:'done'` + `help` tenu pour que seul § 3 se manifeste |
| `e2e-filet.mjs` | filet § 5 (veille muette halo 20 s/toast 45 s, fenêtre « bloqué » à la 3ᵉ occurrence sans jamais cliquer à la place du joueur, opt-out, visite guidée sur impasse, mutisme au script) — horloges remontées via `__filetRewind`, plans « qui butent » construits depuis `tests/fixtures/wire-targets.json` |
| `e2e-normal.mjs` | parcours normal du niveau 1 hors script (outils, gomme, validation) |
| `e2e-opening.mjs` | script d'ouverture (machine, poses sur la planche + cartes superposées, fiche « But du jeu », choix, les deux branches convergent, sauvegardes anciennes et migrations) |
| `e2e-didac.mjs` | didacticiel guidé scène 3D #08 (bannière au centre, six gestes, passe + ligne d'objectif) |
| `e2e-didac-schema.mjs` | didacticiel du schéma #10 (13 gestes) + acquisition + invitation dorée (badges servis, trace, `done` à la réussite) |
| `e2e-splash.mjs` | fanfare « Nouvelle page de tutoriel » : annonce et attend le joueur, « Voir »/« Fermer », garde `isTrusted` |
| `e2e-result-didac.mjs` | didacticiel de la fenêtre de résultat #16 (6 gestes + variante « Passer ») |
| `e2e-reveal-modal.mjs` | révélation de fin de niveau : les dérivations se tracent ensemble et la modale ne se pose qu'une fois le dernier trait fini (repère : l'heure de l'ancien bug, 2,3 s) |
| `e2e-replay-session.mjs` | sessions « Rejouer le didacticiel » depuis les pages scène 3D/schéma : bouton sur les deux pages pilotes seulement, suspension du jeu (niveau, étape, brouillon l1, plan absent en scène), session persistée au rechargement, rendu à l'identique à la fin |
| `e2e-opening-success.mjs` | réussite du niveau 1 pendant le script (célébration → primes → modale → niveau 2) |
| `e2e-vitrines.mjs` | vitrines d'entrée #17/#22 (2ᵉ douille au l2, 1ᵉʳ interrupteur au l4) : clé réservée, fiche et primes différées, sauvegarde `off` sans vitrine |
| `reveal-audit-788.mjs` | contrôle campagne de la révélation à plat (0 arc, 0 hors-plateau, 0 recouvrement) |
| `reveal-check.mjs`, `reveal-check2.mjs` | sondes de révélation sur quelques niveaux |
| `sim-play-l1*.mjs` | chronologie horodatée de la prise en main vécue du niveau 1 (mesure le « vide » entre interventions) |

Ces suites présupposent les hooks dev de `main.ts` (`__goto`, `__setBoard`,
`__filet*`, `__lastReveal`, `__opening`…) — hooks réservés au mode dev.
