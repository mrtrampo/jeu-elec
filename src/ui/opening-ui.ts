/**
 * Script d'ouverture (machine à étapes pure : src/game/opening.ts, spec :
 * docs/prise-en-main.md § 4) : orchestration UI — la boîte se découvre
 * pièce par pièce sur la planche (beats 3D + cartes superposées), la fiche
 * « But du jeu », la lecture groupée du tutoriel, le choix « Commencer » /
 * « Me montrer comment jouer », les didacticiels guidés, l'invitation dorée,
 * et les vitrines « première découverte » d'entrée (#17/#22). Inclut les
 * sessions de didacticiel rejouées, tightly couplées aux étapes `didac-*`.
 * Dépendances injectées une fois par `initOpeningUi`.
 */
import type { Board } from '../game/board';
import { collectibleMeta } from '../game/collection';
import {
  openingActive,
  openingAtOrAfter,
  openingEntryVitrine,
  openingNext,
  openingTutorialPages,
  stepForSessionKind,
} from '../game/opening';
import type { OpeningEvent, OpeningStep } from '../game/opening';
import type { OpeningBeat, Scene3D } from '../game/scene3d';
import type { LevelDef } from '../game/types';
import { saveProgress } from '../state/persistence';
import type { Progress, TutorialSession } from '../state/persistence';
import {
  GOLD_GOAL,
  renderCoach,
  setCoachObjective,
  skipCoach,
  syncCoachSequence,
  syncGoldHint,
} from './coach-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// Références DOM locales (instances uniques partagées avec main.ts).
const schemaPanel = $('schema-panel');
const hintBtn = $('hint-btn') as HTMLButtonElement;

/** Carte de récompense : forme structurelle de l'interface `Prize` de main.ts
 *  (domaine des primes, extrait plus tard). */
export interface OpeningPrize {
  kind: string;
  icon: string;
  title: string;
  desc: string;
  collectible?: boolean;
  note?: string;
}

// --- Dépendances injectées par initOpeningUi ---------------------------------
let progress: Progress;
let board: Board;
let getScene: () => Scene3D | null;
let currentLevel: () => LevelDef;
let currentLevelIndex: () => number;
let setLevel: (next: number) => void;
let getTutorialSession: () => TutorialSession | null;
let setTutorialSession: (s: TutorialSession | null) => void;
let COLLECTIBLE_KEYS: readonly string[];
let updateAlbumBadge: () => void;
let maybeAutoOpenTutorial: () => void;
let openTutorial: (pageId?: string, intro?: boolean, introPages?: readonly string[]) => void;
let updateViewFocus: () => void;
let relayoutView: () => void;
let followPanelReturn: () => void;
let resultModalOpen: () => boolean;
let schedulePrizeFlush: (delayMs: number, force?: boolean) => void;
let takePrizeQueue: () => OpeningPrize[];
let pushPrizeQueue: (items: OpeningPrize[]) => void;
let flushGoldenCards: () => void;
let schemaCollapse: { setCollapsed: (v: boolean) => void };

// --- script d'ouverture (docs/prise-en-main.md § 4) ---------------------------
// Machine à étapes pure : src/game/opening.ts. Ici uniquement la mise en
// scène : la boîte se découvre **pièce par pièce** sur la planche — chaque
// beat 3D (pile, ampoule, fils, couvercle) anime sa pièce, puis une carte
// superposée à la vue 3D commente la trouvaille. Vient la fiche « But du jeu »
// (« Compris ») qui déplie le panneau avec le but en ombre dorée, la lecture
// groupée des quatre premières pages du tutoriel, puis le **choix** du joueur :
// « Commencer » ou « Me montrer comment jouer » (didacticiel scène 3D puis
// didacticiel du schéma). Les deux branches convergent vers l'acquisition des
// pages « Scène 3D » et « Tracer le schéma », puis le jeu du niveau. Chaque
// étape démarre à la fermeture (ou au choix) de la précédente : l'élève ne voit
// jamais deux pédagogies en même temps.

const vitrineEl = $('vitrine');
const vitrineKicker = $('vitrine-kicker');
const vitrineTitle = $('vitrine-title');
const vitrineDesc = $('vitrine-desc');
const vitrineNote = $('vitrine-note');
const vitrineHint = $('vitrine-hint');
const vitrineContinueBtn = $('vitrine-continue') as HTMLButtonElement;
const vitrineCommencerBtn = $('vitrine-commencer') as HTMLButtonElement;
const vitrineMontrerBtn = $('vitrine-montrer') as HTMLButtonElement;

/**
 * Textes des cartes de découverte. `note` est la promesse posée sous la
 * description ; `desc` peut manquer quand le titre porte seul le message ;
 * `button` remplace le libellé « Continuer » (« Compris » pour la fiche du
 * but) ; `noHint` retire la phrase « Fais glisser autour de l'objet » (la
 * fiche du but, dont l'attention est sur le plan qui se déplie). Les étapes
 * de pose ne commentent que ce que la scène montre : la pièce se pose, la
 * carte la nomme.
 */
const VITRINE_TEXTS: Record<
  'battery' | 'lamp' | 'lamp2' | 'switch1' | 'fils' | 'couvercle' | 'objectif',
  { kicker?: string; title: string; desc?: string; note?: string; button?: string; noHint?: boolean }
> = {
  battery: {
    title: 'Vous avez trouvé une pile',
    desc: 'Une pile stocke l’énergie qui fait vivre les circuits. Ses deux bornes, « + » et « − », attendent des fils : ce sera la première pièce de tes schémas.',
    note: 'Elle va servir dans un instant',
  },
  lamp: {
    title: 'Vous avez trouvé une ampoule',
    desc: 'Le courant qui traverse une ampoule porte son filament au rouge brillant. Dans la boîte, on la visse et on la dévisse à la main.',
    note: 'Elle va servir avec la pile',
  },
  lamp2: {
    title: 'Vous avez découvert une nouvelle ampoule',
    desc: 'La boîte en réclame une deuxième : une autre forme, mais le même métier — quand le courant la traverse, son filament rougit. Sur ton schéma, il faudra la montrer elle aussi.',
  },
  switch1: {
    title: 'Vous avez découvert un interrupteur',
    desc: 'Un interrupteur ! Il ferme et ouvre le circuit sans dévisser l’ampoule : fermé, le courant passe ; ouvert, il s’arrête. Ton schéma devra dire dans quel état il est.',
  },
  // Les fils relient les deux trouvailles : le circuit est né.
  fils: {
    kicker: 'Premier circuit',
    title: 'Les deux sont reliées par des fils pour former un circuit',
  },
  // Le couvercle descend : le câblage, montré une fois, se cache désormais.
  couvercle: {
    title: 'Dans chaque niveau, le câblage est masqué par un couvercle',
  },
  // Le but du jeu, posé sur le plan en ombre dorée pendant que la carte parle.
  objectif: {
    kicker: 'Objectif',
    title: 'Le but du jeu est d’interagir avec les éléments du circuit pour le comprendre et le dessiner',
    button: 'Compris',
    noHint: true,
  },
};

/**
 * Beat 3D et carte de chaque étape de pose : la pièce se pose (scene3d),
 * puis la carte commente. La table est le seul pont entre les deux noms —
 * les étapes de la machine et les beats de la chorégraphie.
 */
const POSE_CARDS: Partial<
  Record<OpeningStep, { beat: OpeningBeat; card: keyof typeof VITRINE_TEXTS }>
> = {
  'pose-pile': { beat: 'pile', card: 'battery' },
  'pose-ampoule': { beat: 'ampoule', card: 'lamp' },
  'pose-fils': { beat: 'fils', card: 'fils' },
  'pose-couvercle': { beat: 'couvercle', card: 'couvercle' },
};

/**
 * Ouvre une **session de didacticiel** : le jeu est suspendu (niveau courant,
 * son schéma en cours, étape du script, pli du panneau) et la séquence choisie
 * se joue sur la base du niveau 1 — planche, boîte et gestes authentiques.
 * La machine d'ouverture pilote la session comme si elle y était : les deux
 * étapes `didac-*` sont son terrain. À la fin (menée ou passée),
 * `endTutorialSession` repose le jeu à l'endroit exact du détachement.
 * Refusée si une session court déjà ou si le script d'ouverture tient la main.
 */
function startTutorialSession(kind: 'scene' | 'schema'): void {
  if (getTutorialSession() || openingActive(progress.opening)) return;
  const savedL1 = progress.schemas['l1'] ?? null;
  const session: TutorialSession = {
    kind,
    level: currentLevelIndex(),
    opening: progress.opening,
    savedL1: savedL1 ? JSON.parse(JSON.stringify(savedL1)) : null,
    schemaCollapsed: progress.ui.schemaCollapsed,
  };
  setTutorialSession(session);
  progress.session = session;
  // Le brouillon de l1 est écarté le temps de la session (rendu à la fin) :
  // un drill ne doit jamais écrire par-dessus le travail d'un vrai niveau.
  delete progress.schemas['l1'];
  progress.opening = stepForSessionKind(kind);
  // Le drill du plan démarre toujours par la porte d'entrée : planche repliée
  // contre le bord (le repli « d'office » se rejoue pour cette session).
  didacSchemaPrimed = kind !== 'schema';
  saveProgress(progress);
  setLevel(0);
}

/**
 * Ferme la session en cours et **rend le jeu où il en était** : étape du
 * script, niveau, brouillon de l1, pli du panneau. Le brouillon tracé pendant
 * la session est jeté. Appelé par la fin du geste comme par « Passer » — la
 * seule différence (le badge) est tranchée par l'appelant avant l'effacement.
 */
function endTutorialSession(): void {
  const s = getTutorialSession();
  if (!s) return;
  setTutorialSession(null);
  progress.session = null;
  progress.opening = s.opening;
  if (s.savedL1) progress.schemas['l1'] = s.savedL1;
  else delete progress.schemas['l1'];
  progress.ui.schemaCollapsed = s.schemaCollapsed;
  saveProgress(progress);
  // Les cartes des badges gagnés pendant la session (tenues en file muette
  // jusqu'ici) sont sauvées de la purge : `setLevel` vide la file à chaque
  // changement de niveau. On les remet en file APRÈS la restauration, pour
  // qu'elles se présentent une fois le jeu rendu où il en était.
  const earned = takePrizeQueue();
  setLevel(s.level);
  // Le pli d'office est déjà reposé par applyOpeningStage (via schemaCollapsed) :
  // le rendre ici aussi garantit le « où tu l'avais laissé », toute route.
  schemaCollapse.setCollapsed(s.schemaCollapsed);
  if (earned.length) {
    pushPrizeQueue(earned);
    schedulePrizeFlush(400, true);
  }
}

/** Le script tient-il encore la partie — en personne ou par une session de
 *  didacticiel ? Une session pose `progress.opening` sur une étape `didac-*`
 *  et joue au niveau 1, donc ce prédicat est vrai pendant toute session :
 *  veille, indices, filets et cartes de primes restent muets.
 */
function openingRunning(): boolean {
  return openingActive(progress.opening) && currentLevel().id === 'l1';
}

/** Le script tenait-il la scène à la dernière mise à jour ? (détecte le rendu de main) */
let openingWasActive = false;
// Le repli d'office du plan à l'entrée de #10 ne se joue qu'une fois par
// chargement : le reste du didacticiel est justement de le déplier.
let didacSchemaPrimed = false;

/** Dresse une carte de découverte : superposée à la vue 3D, elle laisse
 *  orbiter autour de la scène ; le bouton porte le libellé de la carte
 *  (« Continuer », ou « Compris » pour la fiche du but). */
function showVitrineCard(textId: keyof typeof VITRINE_TEXTS): void {
  const t = VITRINE_TEXTS[textId];
  vitrineKicker.textContent = t.kicker ?? 'Découverte';
  vitrineTitle.textContent = t.title;
  vitrineDesc.textContent = t.desc ?? '';
  vitrineDesc.hidden = !t.desc;
  vitrineNote.textContent = t.note ?? '';
  vitrineNote.hidden = !t.note;
  vitrineHint.hidden = t.noHint ?? false;
  vitrineContinueBtn.hidden = false;
  vitrineContinueBtn.textContent = t.button ?? 'Continuer';
  vitrineCommencerBtn.hidden = true;
  vitrineMontrerBtn.hidden = true;
  vitrineEl.hidden = false;
  vitrineContinueBtn.focus();
}

/**
 * Écran de choix (étape `choix`), posé après la fermeture du tutoriel :
 * deux portes, aucune autre sortie — « Commencer » (on joue) ou « Me montrer
 * comment jouer » (didacticiel scène 3D puis didacticiel du schéma). Ni Échap
 * ni clic dehors ne le ferment : le joueur choisit, ou il n'avance pas.
 */
function showChoiceCard(): void {
  vitrineKicker.textContent = 'À toi de jouer';
  vitrineTitle.textContent = 'Et maintenant ?';
  vitrineDesc.textContent =
    'Tu peux commencer à jouer directement, ou être guidé pas à pas à chaque geste.';
  vitrineDesc.hidden = false;
  vitrineNote.hidden = true;
  vitrineHint.hidden = true;
  vitrineContinueBtn.hidden = true;
  vitrineCommencerBtn.hidden = false;
  vitrineMontrerBtn.hidden = false;
  vitrineEl.hidden = false;
  vitrineCommencerBtn.focus();
}

// --- vitrines « première découverte » de l'entrée d'un niveau (#17/#22) -------
// Arbitre § 4.3-④ : la 2ᵉ douille (l2) et le 1ᵉʳ interrupteur (l4) ne reçoivent
// plus de carte de récompense quand la sauvegarde a vécu le script — ils se
// présentent comme les trouvailles #01/#04 : plateau rangé, objet sur son
// socle, fiche pourvoyeuse ouverte à la fermeture. Les sauvegardes nées avant
// le script (`opening: 'off'`) gardent l'ancien parcours en cartes.

interface EntryVitrine {
  /** Clé de collection présentée (récoltée à la fermeture, jamais avant). */
  key: string;
  kind: 'lamp' | 'switch';
  variant: number;
  text: keyof typeof VITRINE_TEXTS;
}

/** La clé en vitrine vaut son texte ; le visuel 3D est celui de la pièce. */
const ENTRY_VITRINE_TEXTS: Record<string, keyof typeof VITRINE_TEXTS> = {
  'ampoule-2': 'lamp2',
  'interrupteur-1': 'switch1',
};

/** Vitrine en attente (fermeture = récolte + fiche + primes) et son garde de ½ s. */
let pendingEntryVitrine: EntryVitrine | null = null;
let entryVitrineTimer = 0;

/** Vitrine réclame-t-elle l'entrée du niveau courant (sauvegarde du script) ?
 *  Seules les sauvegardes dont le script est **achevé** (`done`) la reçoivent :
 *  `off` (née avant le script) garde l'ancien parcours en cartes, et une
 *  sauvegarde en cours de script n'armerait jamais rien — le script tient la
 *  main et la clé resterait réservée pour rien. */
function pickEntryVitrine(): EntryVitrine | null {
  if (progress.opening !== 'done') return null;
  const key = openingEntryVitrine(currentLevel().id, new Set(progress.collection));
  if (!key) return null;
  const text = ENTRY_VITRINE_TEXTS[key];
  if (!text) return null;
  const meta = collectibleMeta(key);
  return {
    key,
    kind: key.startsWith('ampoule') ? 'lamp' : 'switch',
    variant: meta.variant,
    text,
  };
}

/** Comme les vitrines #01/#04 : l'objet se dresse une ½ seconde après l'entrée. */
function armEntryVitrine(): void {
  window.clearTimeout(entryVitrineTimer);
  entryVitrineTimer = window.setTimeout(() => {
    entryVitrineTimer = 0;
    // L'étape (ou le niveau) a pu changer pendant la demi-seconde.
    const v = pickEntryVitrine();
    pendingEntryVitrine = v;
    if (!v) return;
    showVitrineCard(v.text);
    getScene()?.setOpeningVoid(true);
    getScene()?.showOpeningVitrine(v.kind, v.variant);
  }, 500);
}

/** « Continuer » : la trouvaille est à toi en silence (la vitrine était la
 *  présentation), puis la fiche du niveau s'ouvre et les primes reprennent. */
function closeEntryVitrine(): void {
  const v = pendingEntryVitrine;
  if (!v) return;
  pendingEntryVitrine = null;
  window.clearTimeout(entryVitrineTimer);
  entryVitrineTimer = 0;
  vitrineEl.hidden = true;
  getScene()?.showOpeningVitrine(null);
  getScene()?.setOpeningVoid(false);
  if (!progress.collection.includes(v.key)) {
    progress.collection = COLLECTIBLE_KEYS.filter((k) => progress.collection.includes(k) || k === v.key);
    // La vitrine vient de la montrer : pas de pastille « neuve » pour autant.
    if (progress.collectionSeen < progress.collection.length) progress.collectionSeen = progress.collection.length;
    saveProgress(progress);
  }
  updateAlbumBadge();
  maybeAutoOpenTutorial();
  schedulePrizeFlush(600);
}

/**
 * Met la scène à l'heure de l'étape courante : la planche est le décor de
 * tout le script — les pièces se dévoilent une à une (beats 3D puis cartes
 * superposées), le plan est verrouillé tant que la boîte se découvre (sauf
 * pendant le didacticiel du schéma, qui vit sur le plan), la fenêtre du
 * tutoriel s'ouvre sur `tuto-pages`/`acquisition`, l'écran de choix sur
 * `choix`, le but se pose en doré dès la fiche « But du jeu ». Idempotent :
 * appelé à l'entrée du niveau comme à chaque avancée du script.
 * `panelReturn: false` dispense de faire revenir le panneau : la réussite
 * célèbre et rend la main elle-même (panneau effacé jusqu'à la modale).
 */
function applyOpeningStage(opts: { panelReturn?: boolean } = {}): void {
  const step = progress.opening;
  const active = openingActive(step) && currentLevel().id === 'l1';
  const ts = getTutorialSession();
  if (active && !progress.coach) {
    // L'ancien didacticiel guidé est remplacé par le script : il ne démarrera pas.
    progress.coach = true;
    skipCoach();
    saveProgress(progress);
  }
  // La séquence « scène 3D » occupe la bannière le temps de son étape.
  syncCoachSequence();
  renderCoach();
  // La planche est en scène dès la première étape : c'est le décor où chaque
  // pièce vient se poser, et la boîte fermée reste l'objet à tracer jusqu'au
  // bout du script. Le vide de scène (et la vitrine sur socle) est réservé
  // aux vitrines d'entrée des niveaux (#17/#22) — le script ne montre jamais
  // d'objet seul.
  getScene()?.setOpeningVoid(false);
  getScene()?.showOpeningVitrine(null);
  vitrineEl.hidden = true;
  // Le plan est verrouillé tant que la boîte se découvre — personne ne dessine
  // encore —, sauf pendant le didacticiel du schéma (il vit sur le plan) et
  // l'invitation finale (c'est déjà le jeu). Une session rejouée est un terrain
  // d'entraînement libre : le script ne la verrouille jamais.
  board.setLocked(!getTutorialSession() && active && step !== 'didac-schema' && step !== 'golden');
  const links = currentLevel().links.map(([a, b]) => [a, b] as [string, string]);
  const pose = active ? POSE_CARDS[step] : undefined;
  if (pose) {
    // Chaque étape de pose : la pièce vient se poser sur la planche (beat 3D),
    // puis la carte commente ce que la scène vient de montrer. Le beat est
    // idempotent — une reprise de sauvegarde ne rejoue que le manque, et la
    // carte revient une fois l'animation terminée.
    const show = (): void => {
      // L'étape (ou le niveau) a pu changer pendant l'animation.
      if (progress.opening !== step || !openingRunning()) return;
      showVitrineCard(pose.card);
    };
    const scene = getScene();
    if (scene) void scene.openingBeat(pose.beat, links).then(show);
    else show();
  } else if (active && step === 'objectif') {
    // La fiche « But du jeu » se pose **sans beat 3D** : le couvercle est déjà
    // scellé, et le plan se déplie derrière la carte avec le but en ombre dorée
    // (syncGoldHint, branche `invited`).
    showVitrineCard('objectif');
  }
  const pages = active ? openingTutorialPages(step) : null;
  if (pages) {
    // Lecture groupée : la fanfare annonce les notions et la fenêtre les fait
    // parcourir — les autres pages restent au cadenas pendant la découverte.
    openTutorial(pages[0], true, pages);
  }
  if (active && step === 'choix') showChoiceCard();
  // #13 : pas d'indices tant que le guide pas à pas tient la main (un joueur
  // qui rejoue l1, script terminé, les retrouve).
  hintBtn.hidden = active;
  // Le panneau de tracé suit les étapes : pendant les poses la planche est le
  // décor (plan rangé, même mécanisme que la célébration), à partir de la fiche
  // « But du jeu » le plan est chez lui (déplié, le but en ombre dorée), et les
  // deux didacticiels ont chacun leur régime. Le réglage persisté de repliage
  // n'est touché que là où le chevron doit rester visible.
  // Session « scène 3D » rejouée : le plan de schéma est **totalement absent**
  // (pas seulement rangé) — la scène 3D est seule à l'écran, cadrée plein écran.
  schemaPanel.classList.toggle('panel-hidden', !!ts && ts.kind === 'scene');
  if (active && step === 'didac-schema') {
    // Drill du schéma : le plan est à l'écran (une consigne ne pointe jamais un
    // élément rangé hors écran, quelle que soit la route qui l'y avait mis) et
    // replié contre le bord — bande verticale à droite en paysage, ligne ancrée
    // en bas en portrait — avec sa tête « Mon schéma » et son bouton, l'état que
    // le joueur retrouve en jeu normal ; l'étape 1 du drill est justement de le
    // déplier avec ce bouton. Le pli d'office, lui, ne se décide qu'une fois par
    // chargement (reprise de sauvegarde en plein drill) : le joueur qui l'a déjà
    // déplié ne se le fait pas remettre.
    schemaPanel.classList.remove('tucked');
    if (!didacSchemaPrimed) {
      schemaCollapse.setCollapsed(true);
      didacSchemaPrimed = true;
    }
  } else if (active && step === 'didac-scene') {
    // « Me montrer comment jouer » : le panneau de schéma se replie contre le
    // bord — la scène 3D prend la scène, le chevron reste à l'écran (le panneau
    // se dépliera tout de suite pour le drill du schéma). En session rejouée, le
    // plan est totalement absent (`panel-hidden`) : on le range pour que la scène
    // soit cadrée plein écran (`panelAway`).
    if (ts) schemaPanel.classList.add('tucked');
    else {
      schemaPanel.classList.remove('tucked');
      schemaCollapse.setCollapsed(true);
    }
    updateViewFocus();
  } else if (active && openingAtOrAfter(step, 'objectif')) {
    // De la fiche « But du jeu » jusqu'au bout du script, le plan est chez lui :
    // déplié avec le but en ombre dorée, il ne se replie plus, sinon un « Passer »
    // fait pendant un drill laisserait le joueur sans atelier.
    schemaPanel.classList.remove('tucked');
    schemaCollapse.setCollapsed(false);
    updateViewFocus();
  } else if (active) {
    // Étapes de pose : personne ne dessine encore — le plan est rangé (il glisse
    // hors écran, desktop y compris), sans toucher au réglage persisté.
    schemaPanel.classList.add('tucked');
    updateViewFocus();
  } else if (openingWasActive && opts.panelReturn !== false && !resultModalOpen()) {
    // Le script rend la main : le panneau revient en glissant, sauf si la
    // modale de résultat (ouverte par la réussite) en a déjà pris le contrôle.
    schemaPanel.classList.remove('tucked');
    followPanelReturn();
  }
  // #13 : le but est posé en doré sur le plan vierge dès la fiche « But du jeu »
  // (invitation dorée du script, ou badge du drill en jeu libre) — syncGoldHint
  // le calcule. RenderCoach ne l'appelle que quand la bannière a une consigne,
  // or le script neutralise l'ancien coach : sans cet appel, le but ne serait
  // posé qu'à `golden`, pas pendant la lecture ni le choix.
  syncGoldHint();
  // #13 : le but est posé en doré sur le plan vierge, et la ligne d'objectif
  // reste affichée jusqu'à la réussite — premier geste de tracé, effacement.
  if (active && step === 'golden') {
    board.showGoldTrace(GOLD_GOAL);
    setCoachObjective({
      text: 'À toi de finir le niveau : reproduis le schéma en pointillés dorés, puis vérifie.',
      target: null,
      accepts: () => false,
    });
    renderCoach();
    // #12 : le script tient les cartes muettes — celle du « Didacticiel
    // terminé », jouée en file depuis la fin du drill, attendait cette porte.
    flushGoldenCards();
  }
  openingWasActive = active;
  // La zone réservée (focus 3D, texte épinglé) suit l'étape, pas que le panneau.
  relayoutView();
}

/** Un événement du script claque : on avance — ou rien, si l'étape l'ignore. */
function openingFeed(ev: OpeningEvent): void {
  // Une session de didacticiel rejouée occupe les étapes `didac-*` : le geste
  // final (comme « Passer ») clôt la session et rend le jeu où il en était,
  // au lieu de faire avancer le script d'ouverture.
  if (getTutorialSession() && ev === 'didac-done') {
    endTutorialSession();
    return;
  }
  const next = openingNext(progress.opening, ev);
  if (next === progress.opening) return;
  progress.opening = next;
  saveProgress(progress);
  applyOpeningStage();
}

/** Dépendances du script d'ouverture, injectées une fois par main.ts. */
export interface OpeningUiDeps {
  progress: Progress;
  board: Board;
  getScene: () => Scene3D | null;
  currentLevel: () => LevelDef;
  currentLevelIndex: () => number;
  setLevel: (next: number) => void;
  getTutorialSession: () => TutorialSession | null;
  setTutorialSession: (s: TutorialSession | null) => void;
  collectibleKeys: readonly string[];
  updateAlbumBadge: () => void;
  maybeAutoOpenTutorial: () => void;
  openTutorial: (pageId?: string, intro?: boolean, introPages?: readonly string[]) => void;
  updateViewFocus: () => void;
  relayoutView: () => void;
  followPanelReturn: () => void;
  resultModalOpen: () => boolean;
  schedulePrizeFlush: (delayMs: number, force?: boolean) => void;
  takePrizeQueue: () => OpeningPrize[];
  pushPrizeQueue: (items: OpeningPrize[]) => void;
  flushGoldenCards: () => void;
  schemaCollapse: { setCollapsed: (v: boolean) => void };
}

/** Injecte les dépendances et arme les cartes (une fois, au démarrage). */
export function initOpeningUi(deps: OpeningUiDeps): void {
  progress = deps.progress;
  board = deps.board;
  getScene = deps.getScene;
  currentLevel = deps.currentLevel;
  currentLevelIndex = deps.currentLevelIndex;
  setLevel = deps.setLevel;
  getTutorialSession = deps.getTutorialSession;
  setTutorialSession = deps.setTutorialSession;
  COLLECTIBLE_KEYS = deps.collectibleKeys;
  updateAlbumBadge = deps.updateAlbumBadge;
  maybeAutoOpenTutorial = deps.maybeAutoOpenTutorial;
  openTutorial = deps.openTutorial;
  updateViewFocus = deps.updateViewFocus;
  relayoutView = deps.relayoutView;
  followPanelReturn = deps.followPanelReturn;
  resultModalOpen = deps.resultModalOpen;
  schedulePrizeFlush = deps.schedulePrizeFlush;
  takePrizeQueue = deps.takePrizeQueue;
  pushPrizeQueue = deps.pushPrizeQueue;
  flushGoldenCards = deps.flushGoldenCards;
  schemaCollapse = deps.schemaCollapse;
  // La carte de découverte se ferme par son bouton (« Continuer », ou
  // « Compris » pour la fiche du but) : la machine avance d'une étape. La
  // vitrine d'entrée (l2/l4) passe devant — sa fermeture est une récolte,
  // pas une étape du script.
  vitrineContinueBtn.addEventListener('click', () => {
    if (pendingEntryVitrine) closeEntryVitrine();
    else if (!vitrineEl.hidden) openingFeed('card-closed');
  });
  // Les deux portes du choix (étape `choix`) : jouer directement, ou être guidé.
  vitrineCommencerBtn.addEventListener('click', () => openingFeed('commencer'));
  vitrineMontrerBtn.addEventListener('click', () => openingFeed('me-montrer'));
}

/** Réserve la vitrine d'entrée du niveau courant ; renvoie sa clé de collecte
 *  (récoltée par main.ts à la moisson, jamais avant la fermeture). */
export function pickPendingEntryVitrine(): string | null {
  pendingEntryVitrine = pickEntryVitrine();
  return pendingEntryVitrine?.key ?? null;
}

/** Une vitrine d'entrée est-elle en attente de présentation ? */
export function hasPendingEntryVitrine(): boolean {
  return pendingEntryVitrine !== null;
}

/** Clé en vitrine (hook E2E). */
export function pendingEntryVitrineKey(): string | null {
  return pendingEntryVitrine?.key ?? null;
}

/** Annule le garde de ½ s de la vitrine d'entrée (changement de niveau). */
export function resetEntryVitrineTimer(): void {
  window.clearTimeout(entryVitrineTimer);
  entryVitrineTimer = 0;
}

/** La carte ou la vitrine de découverte est-elle à l'écran ? */
export function vitrineVisible(): boolean {
  return !vitrineEl.hidden;
}

export {
  applyOpeningStage,
  armEntryVitrine,
  endTutorialSession,
  openingFeed,
  openingRunning,
  startTutorialSession,
};
