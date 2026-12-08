# Recherche — jeu-sacha (2026-12-07)

**Concept retenu** : présenter des situations de circuits électriques simples sous forme de
**scène 3D** (le circuit physique, tel qu'on le verrait sur une table) dont le joueur doit
**représenter le schéma électrique** (symboles normalisés), avec une difficulté croissante.
Pas de navigation 3D : la 3D est une « vitrine » de la situation, le gameplay est 2D (dessin du schéma).

## 1. État de l'art : jeux et outils pédagogiques électricité / circuits

| Outil | Mécanique | Progression | Lien |
|---|---|---|---|
| **PhET Circuit Construction Kit** (DC/AC, Univ. Colorado, licence CC BY-NC 4.0) | Simulation : monter des circuits, mesurer U et I, lampes, fusibles, interrupteurs | Exploration libre | https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc |
| **PhET-CC Collège** (adaptation française, Joël Boudin, v1.6.7, 29/11/2026, sources libres sur la Forge des CNE, CC BY-NC 4.0) | PhET DC adapté aux programmes de collège français : 3 niveaux (5e/4e/3e), pile 6 V par défaut (+ à gauche), lampes étalonnées 50–350 mA, résistances TP 47/68/100/220 Ω, DEL, buzzer, moteur avec surchauffe, 4 voltmètres, ohmmètre, export JSON/PNG, partage QR, sauvegarde localStorage, mode hors-ligne, ergonomie iPad | Niveaux 5e → 4e → 3e | https://phet-cc.forge.apps.education.fr/ |
| **Learning Circuits** (gratuit depuis 2004, 8–10 ans) | Tutoriels + quiz + « Circuit Builder » dont un **mode sketch** : dessiner les fils sur grille, placer les composants par tap (pas de drag) | 6 tutoriels progressifs + quiz + builder libre | https://www.learningcircuits.co.uk/ |
| **EEduVista « Circuit Diagrams »** (grades 4–10, gratuit avec compte parent) | Quiz : **lire** le schéma et prédire (allumage, série/dérivation, loi d'Ohm). 6 niveaux : 1) l'ampoule s'allume-t-elle ? 2) nommer le symbole 3) circuit ouvert/fermé 4) série ou dérivation 5) loi d'Ohm 6) valeurs série/dérivation. 5 bonnes réponses débloquent le niveau suivant ; bouton audio ; brève explication après chaque réponse | 6 niveaux verrouillés les uns des autres | https://eduvistahq.com/games/circuit-diagrams |
| **Coding Marble** (leçons « Basic Electronics ») | **Scènes 3D interactives de composants** (glisser pour pivoter, pincer pour zoomer) + tableau des symboles + quiz | Leçon guidée, 6 étapes + free play | https://learn.codingmarble.com/learn/physics/electronics-basics |
| **Tinkercad Circuits** (Autodesk, gratuit) | **Banc de travail 3D virtuel** (breadboard), simulation, curriculum électronique, badges | Progression par modules | https://www.tinkercad.com/learn/circuits |
| **EveryCircuit** (web + iOS/Android) | **Saisie de schéma** (on dessine le circuit) + simulation temps réel avec animation du courant sur le schéma | Libre | https://everycircuit.com/ |
| **DCACLab** (web) | 10 défis « facile → difficile » dans un simulateur : allumer l'ampoule, code des interrupteurs (série/dérivation), circuit cassé, diode, polarité du moteur, court-circuit, série vs dérivation, protéger une LED (choix du résistor), double allumage (escalier), relais + bonus breadboard. Mode enseignant : affecter, noter. « Try it here » gratuit sans compte | 10 défis classés easy/medium/hard + bonus | https://dcaclab.com/en/electric-circuit-games |
| **Electric Joint** (CoolMath) | Puzzle : relier les nœuds, respecter la polarité, ne pas croiser les fils | Puzzle unique | https://coolmathgames.com/0-electric-joint |
| **Circuit Builder** (Science Buddy, grades 3–5) | Drag & drop : piles, ampoules, fils, 8 défis progressifs (de l'ampoule seule à l'alarme) | 8 défis | https://science-buddy.com/articles/circuit-builder-electricity-game |
| **Circuit Builder** (Success Tutoring) | **Dessiner les fils** entre des points + placer composants (pile, interrupteur, ampoule, buzzer, moteur) pour atteindre un objectif | De l'ampoule unique à l'alarme anti-intrusion | https://games.successtutoring.com/sg/circuit-builder |
| **Crack the Circuit** (Science Game Center) | Puzzles progressifs : connecter, modifier, réparer des circuits | Progressif | https://sciencegamecenter.org/games/crack-the-circuit |
| **Escape game « Circuits électriques »** (Académie de Montpellier) | Activité papier : l'élève **réalise le schéma** du circuit qui allume correctement les ampoules (série, dérivation) | Cycle 4 | https://pedagogie.ac-montpellier.fr/sites/default/files/ressources/Document%20accompagnement_1.pdf |
| **Circuit Mania** (Genially) | Jeu de plateau : grille = schéma vierge, placer les composants | Classe | https://view.genially.com/6a3502b93140844e9963a80f |
| **jeux_electricite** (Académie de Versailles) | Jeu d'association : grandeur, unité, symbole | Mémorisation | https://eed.ac-versailles.fr/IMG/docx/jeux_electricite.docx |
| **« L'Électricité »** (Outils pour la classe, CP–CM2) | Mini-jeu : reconnaître les composants (pile, ampoule, interrupteur, fils), comprendre le circuit fermé | Primaire | https://outilspourlaclasse.fr/jeux-sciences/electricite |
| **revisemaths.fr** | Cours interactif circuits série/dérivation, 13 activités corrigées, **atelier 3D optionnel** | Collège | https://revisemaths.fr/classe/physique-circuits |
| **Circuits: VLSI** (Steam) | Puzzle : dessiner les couches d'une puce (domaine VLSI, hors programme collège) | Progressif | https://store.steampowered.com/app/5481550/Circuits_VLSI |

## 2. Constat : le créneau

Aucun des outils ci-dessus ne combine les trois piliers du concept :

1. **Scène 3D de la situation physique** → Tinkercad (breadboard 3D) et Coding Marble (3D de composants) s'en rapprochent, mais sans jeu de schématisation.
2. **Le joueur trace le schéma électrique normalisé** → Learning Circuits (mode sketch, circuit libre), EveryCircuit (saisie de schéma), Success Tutoring (fils entre points) ; mais aucun ne part d'une situation 3D et n'exige les symboles normalisés CEI.
3. **Difficulté croissante structurée** → EEduVista (6 niveaux verrouillés), DCACLab (easy→hard), PhET-CC (5e/4e/3e).

L'escape game de Montpellier est la seule version « jeu » de la mécanique exacte (situation → schéma à réaliser), mais papier.
**Le créneau « 3D + schéma normalisé à tracer + progression » semble libre.**

## 3. Cadre pédagogique français (pour caler la progression)

- **Symboles normalisés** : fixés par la norme internationale **CEI 60617**, identiques dans tous les pays (sources : physiquechimie-college.fr, pccl.fr).
- **Règles de tracé du schéma normalisé** (cours de collège, 5e) : traits droits (règle + crayon), chaque dipôle remplacé par son symbole, tracé à partir de la source.
- **Point clé pour la validation** : « Dans le schéma électrique d'un circuit en série, **l'ordre des symboles normalisés est sans importance** » (pass-education.fr) → la validation du schéma tracé doit être **topologique** (graphe : nœuds de connexion + arêtes), pas pixel à pixel.
- **Progression du programme collège** (cohérente avec PhET-CC et les ressources académiques) :
  - **6e** : circuit en série simple (pile, interrupteur, lampe), « schématiser et réaliser un circuit en série ».
  - **5e** : schématisation série/dérivation, influence du nombre de dipôles, conventions de la pile.
  - **4e** : grandeurs U et I, loi d'Ohm, placement d'ampèremètre/voltmètre.
  - **3e** : puissance, énergie, composants étalonnés (W).
- **Conventions françaises utiles** (PhET-CC) : pile 6 V par défaut avec + à gauche, lampes étalonnées (50/100/300/350 mA en 5e-4e ; 0,3/0,6/1,8/2,1 W en 3e), résistances TP (47/68/100/220 Ω).
- **Base existante réutilisable** : le code source de PhET-CC est libre (CC BY-NC 4.0) sur la Forge des Communs Numériques Éducatifs : https://forge.apps.education.fr/phet-cc/phet-cc.forge.apps.education.fr

## 4. Bonnes pratiques 3D (scène représentée, sans navigation)

- **La 3D n'est pas un moteur de jeu** : pas de contrôleur de personnage, pas de physique de mouvement. C'est un rendu de scène avec une **caméra fixe ou orbitale à angles bornés** (ex. pitch/azimut min-max). Patterns vérifiés : caméra fixe en Godot (Camera2D), isométrique 45-45, orbit controls bornés en Three.js/Babylon.js.
- **Lisibilité avant réalisme** : le but est que l'élève **lise la topologie du circuit physique** (quel fil va où, bornes +/−, interrupteur ouvert/fermé) pour la convertir en schéma. Modèles low-poly stylisés, éclairage simple (1 lumière principale + ambiant), pas de post-processing.
- **Cible matériel = école** : Chromebooks, iPad, PC anciens → viser **WebGL 2** comme socle, draw calls limités, matériaux simples. (PhET-CC et DCACLab visent exactement ces machines et fonctionnent.)
- **Deux surfaces de rendu distinctes** : la vitrine 3D (scène) et le canvas 2D de dessin du schéma (DOM/SVG/canvas 2D). Ne pas mélanger : le dessin se fait en 2D, la 3D sert uniquement à la consultation de la situation.

### Options techniques vérifiées (web)

| Option | Nature | Points vérifiés |
|---|---|---|
| **Three.js** | Bibliothèque de rendu (graphe de scènes, caméras, matériaux, loaders) | Libre et flexible, forte communauté ; peu d'opinion intégrée → il faut définir soi-même ses pratiques (comparaisons : petercsipkay.com, rottenwifi.com, blog.logrocket.com) |
| **Babylon.js** | Moteur plus complet (physique, GUI, navigation, outils d'auteur, backends WebGL/WebGPU) | Plus « opinionated », orienté applications/XR (forum.babylonjs.com, eztoolset.com) |
| **PlayCanvas** | Moteur avec éditeur | Benchmarké face aux deux premiers : https://github.com/mvaligursky/web-engines-compare |
| **Godot 4** | Moteur complet, export web | Export web = **WebGL 2 uniquement via le renderer Compatibility** (pas de Vulkan stable sur web) ; threads : 4.0–4.2 exigent SharedArrayBuffer + en-têtes COOP/COEP, 4.3+ propose le mode mono-thread (docs.godotengine.org « Exporting for the Web ») |

## 5. Bonnes pratiques de gameplay / pédagogie (observées chez les concurrents)

- **Progression verrouillée** : N bonnes réponses débloquent le niveau suivant (EEduVista : 5 bonnes réponses + timer).
- **Feedback immédiat et explicatif** : brève explication après chaque bonne réponse ; « try again » sans pénalité sur l'erreur (EEduVista).
- **Accessibilité orale** : bouton audio sur chaque question (EEduVista) — utile pour la lecture des consignes.
- **Auto-évaluation ou enseignant** : DCACLab ne corrige pas : la carte indique le résultat attendu, l'élève ou l'enseignant vérifie ; mode classe avec affectation et notation.
- **Export et partage** : QR code + lien condensé + PNG + JSON (PhET-CC) — utile pour le travail en classe et les copies.
- **Persistance et hors-ligne** : sauvegarde continue en localStorage, fonctionne sans réseau (PhET-CC).
- **Grille de dessin** : snap à une grille, placement par tap/clic plutôt que drag (Learning Circuits « sketch lab ») — plus fiable au tactile.
- **Échelle de difficulté suggérée** (croisement programme 6e→3e + DCACLab + EEduVista) :
  1. 1 dipôle : pile + lampe
  2. + interrupteur (fermé, puis ouvert)
  3. série à 2 lampes
  4. dérivation à 2 lampes
  5. interrupteur en dérivation / en série, plusieurs lampes
  6. situations du quotidien (lampe de poche, sonnette, escalier)
  7. + ampèremètre / voltmètre à placer (4e)
  8. + grandeurs et loi d'Ohm (4e/3e, option)

## 6. Décision technique à prendre (non tranchée)

Le stack n'est pas encore choisi (voir AGENTS.md). Points qui conditionnent le choix :
1. Web pur (Three.js/Babylon.js/PlayCanvas) ou Godot 4 export web (renderer Compatibility obligatoire, contraintes threads/headers) ?
2. Dessin du schéma : canvas 2D vs SVG (SVG = plus simple pour l'export PNG et l'accessibilité).
3. Validation du schéma : **isomorphisme de graphe** (nœuds = points de connexion, arêtes = fils/dipôles), tolérant à la rotation, à la déformation et à l'ordre des symboles en série. C'est le noyau algorithmique du jeu.
4. Réutiliser les conventions/physique de PhET-CC (CC BY-NC 4.0, sources sur la Forge) plutôt que les réinventer.
