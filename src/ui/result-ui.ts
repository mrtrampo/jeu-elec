/**
 * Modale de résultat : titre du niveau, photo du plateau (bascule « lever /
 * baisser la boîte » entre les deux clichés), schéma tracé cloné depuis le
 * board recadré sur le dessin, ligne des récompenses avec médaillons, et
 * didacticiel #16 de la fenêtre. Dépendances injectées une fois par
 * `initResultUi`.
 */
import { LEVELS } from '../levels';
import type { Board } from '../game/board';
import { REWARD_NAMES, rewardSpecs } from '../game/rewards';
import type { RewardKey } from '../game/rewards';
import type { Scene3D } from '../game/scene3d';
import type { Progress } from '../state/persistence';
import { coachFeed, renderCoach, startResultCoachSequence } from './coach-ui';
import { schedulePrizeFlush } from './prizes-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// Références DOM locales (instances uniques partagées avec main.ts).
const resultModal = $('result-modal');
const resultTitle = $('result-title');
const resultPhoto = $('result-photo') as HTMLImageElement;
const resultPhotoHint = $('result-photo-hint');
const resultSchema = $('result-schema');
const resultViewToggle = $('result-view-toggle') as HTMLButtonElement;
const resultRewards = $('result-rewards');
const schemaPanel = $('schema-panel');

// --- Dépendances injectées par initResultUi ----------------------------------
let progress: Progress;
let board: Board;
let getScene: () => Scene3D | null;
let isUnlocked: (i: number) => boolean;
let followPanelReturn: () => void;
let restartLevel: () => void;
let gotoNextLevel: () => void;
/** Consomme le drapeau #16 : true si la réussite clôt le script d'ouverture. */
let consumeOpeningJustDone: () => boolean;

// --- modale de résultat du niveau --------------------------------------------

/** La modale de résultat affiche-t-elle une photo de la scène 3D ? */
let resultHasPhoto = false;

/**
 * Cliché du plan de dessin dans la modale : clone du SVG du board (états des
 * traits et symboles figés à l'instant de la victoire), recadré sur la portion
 * réellement dessinée — symboles et fils — pour que le circuit remplisse la
 * fenêtre même si le joueur a tracé dans un coin du plan. Les styles du
 * schéma viennent de classes globales et les variables d'encre de `:root` —
 * le clone se peint donc à l'identique hors de son panneau d'origine.
 */
function buildResultSchema(): void {
  resultSchema.replaceChildren();
  const svg = document.getElementById('board');
  if (!svg) return;
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute('id'); // éviter les doublons d'id (curseurs outillés)
  clone.removeAttribute('data-tool');
  clone.removeAttribute('class');
  clone.removeAttribute('width'); // la CSS de .result-schema dimensionne
  clone.removeAttribute('height');
  const bounds = board.contentBounds();
  // Ratio du contenu recadré, porté en style : le CSS dimensionne le SVG
  // dessus (« contain ») — aucune marge de letterbox ne peut donc laisser
  // passer des points de grille hors du recadrage.
  let ratio: string;
  if (bounds) {
    clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`);
    ratio = `${bounds.w} / ${bounds.h}`;
  } else {
    const vb = (svg.getAttribute('viewBox') ?? '0 0 456 324').trim().split(/\s+/).map(Number);
    ratio = `${vb[2]!} / ${vb[3]!}`;
  }
  clone.style.aspectRatio = ratio;
  clone.setAttribute('role', 'img');
  clone.setAttribute('aria-label', 'Le schéma que j’ai tracé pour ce niveau');
  resultSchema.appendChild(clone);
}

/**
 * Bascule de la modale de résultat entre la scène 3D (photo du plateau avant
 * l’ouverture de la boîte) et le schéma tracé par le joueur.
 */
function setResultView(showSchema: boolean): void {
  const hasSchema = resultSchema.childElementCount > 0;
  const show = showSchema && hasSchema;
  resultSchema.hidden = !show;
  resultPhoto.hidden = show || !resultHasPhoto;
  resultPhotoHint.hidden = resultPhoto.hidden;
  resultViewToggle.hidden = !resultHasPhoto || !hasSchema;
  const label = resultViewToggle.querySelector('span');
  const use = resultViewToggle.querySelector('use');
  if (label) label.textContent = show ? 'Voir la scène 3D' : 'Voir mon schéma';
  if (use) use.setAttribute('href', show ? '#ic-target' : '#ic-grid');
}

// --- bascule « lever / baisser la boîte » au clic sur la photo --------------------

/** Photo de la boîte fermée, prise à la victoire : on la remet en baissant le couvercle. */
let resultPhotoClosedSrc = '';
/** Photo du couvercle entièrement levé (câblage visible), prise à la fin de la révélation. */
let resultRevealedPhoto = '';
/** La photo de la modale montre-t-elle le couvercle levé (câblage révélé) ? */
let resultPhotoOpen = false;

/** Met l'état de bascule dans les textes : mot d'accessibilité de la photo et consigne. */
function syncResultPhotoState(): void {
  resultPhoto.setAttribute('aria-pressed', String(resultPhotoOpen));
  resultPhoto.alt = resultPhotoOpen
    ? 'Le couvercle soulevé laisse voir le câblage caché de la boîte'
    : 'Le circuit avant l’ouverture de la boîte';
  resultPhotoHint.textContent = resultPhotoOpen
    ? 'Clique encore sur la boîte : le couvercle redescend et cache de nouveau les fils.'
    : 'Clique sur la boîte : le couvercle se soulève et laisse voir le câblage caché.';
}

/**
 * Lève ou baisse le couvercle sur la photo de la modale, en basculant entre la
 * photo de la boîte fermée et celle prise une fois le câblage révélé. Si
 * l'animation de révélation n'est pas encore terminée (clic très précoce en
 * animations réduites), la scène est photographiée sur le moment — sans mise
 * en cache — et un clic suivant prendra la photo finie.
 */
function toggleResultPhoto(): void {
  if (!resultHasPhoto) return;
  const open = !resultPhotoOpen;
  const src = open
    ? resultRevealedPhoto || (getScene()?.capturePhoto() ?? '')
    : resultPhotoClosedSrc;
  if (!src) return;
  resultPhotoOpen = open;
  resultPhoto.src = src;
  syncResultPhotoState();
  coachFeed({ kind: 'photo' }); // #16 : lever le couvercle est le premier geste de la fenêtre
  // Petit fondu : le couvercle semble coulisser plutôt que clignoter.
  resultPhoto.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 280, easing: 'ease-out' });
}

/**
 * Fenêtre de résultat ouverte après l'animation de fin de niveau : titre,
 * photo du plateau prise avant la révélation du câblage, ligne des récompenses
 * (les nouveautés s'animent l'une après l'autre), puis « Recommencer » et
 * « Niveau suivant ».
 */
function showResultModal(
  levelIdx: number,
  photo: string,
  gained: RewardKey[],
  wireScore?: number,
): void {
  const level = LEVELS[levelIdx]!;
  resultTitle.textContent = `Niveau ${levelIdx + 1} — ${level.title}`;
  if (photo) {
    resultPhoto.src = photo;
    resultPhoto.hidden = false;
  } else {
    // Aucune capture possible (scène absente) : on masque l'image plutôt
    // que d'afficher une photo cassée.
    resultPhoto.removeAttribute('src');
    resultPhoto.hidden = true;
  }
  // La bascule « lever / baisser la boîte » repart couvercle baissé.
  resultPhotoClosedSrc = photo;
  resultPhotoOpen = false;
  syncResultPhotoState();
  // Bascule « scène 3D ↔ schéma » : cliché du plan de dessin (qui porte
  // encore le schéma vainqueur, le panneau n'est que glissé hors écran).
  resultHasPhoto = !resultPhoto.hidden;
  buildResultSchema();
  setResultView(!resultHasPhoto);
  const got = progress.rewards[level.id] ?? {};
  resultRewards.replaceChildren();
  let rank = 0;
  let lastAnimatedBadge: HTMLElement | null = null;
  for (const spec of rewardSpecs(level)) {
    const li = document.createElement('li');
    const isNew = gained.includes(spec.key);
    li.className = `rr-item rr-kind-${spec.icon}${got[spec.key] ? ' earned' : ''}${isNew ? ' gain' : ''}`;
    // Le badge « Économie de fils » s'affiche chiffré : carreaux posés vs
    // objectif. Le score tient lieu de vérification — il remplace la coche
    // (et la rainure latérale, qui faisait déborder la fenêtre).
    const wirePill =
      spec.key === 'wire' && level.wireTarget !== undefined && wireScore !== undefined
        ? `${wireScore} / ${level.wireTarget}`
        : null;
    if (wirePill) {
      li.title = `Fils posés : ${wireScore} carreau${wireScore! > 1 ? 'x' : ''} — objectif ${level.wireTarget}.`;
    }
    // Médaillon façon médaille (pièce pour les ampoules, rosette pour les
    // badges). Pastille centrale : coche si obtenu, cadenas sinon — l'état se
    // lit sans la couleur. Trois régimes bien distincts : « À obtenir » (gris
    // verrouillé), « Obtenu » (doré calme, sans halo ni animation) et
    // « Nouveau ! » (halo de rayons pulsants, cf. style.css).
    const medal = document.createElement('span');
    medal.className = 'rr-medal';
    medal.innerHTML =
      '<span class="rr-rays" aria-hidden="true"></span>' +
      `<span class="rr-coin"><svg class="ic" aria-hidden="true"><use href="#ic-${spec.icon}" /></svg></span>` +
      (wirePill
        ? `<span class="rr-pip rr-pip-score">${wirePill}</span>`
        : `<span class="rr-pip" aria-hidden="true">${
            got[spec.key]
              ? '<svg viewBox="0 0 24 24"><path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
              : '<svg viewBox="0 0 24 24"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" fill="currentColor"/><path d="M8.4 10.5V8a3.6 3.6 0 0 1 7.2 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>'
          }</span>`);
    li.appendChild(medal);
    const label = document.createElement('span');
    label.className = 'rr-name';
    // Dans la fenêtre, le nom court suffit : la silhouette du médaillon (ronde
    // ou rosette) dit déjà ampoule ou badge ; le nom complet reste en infobulle.
    label.textContent = spec.label;
    li.appendChild(label);
    const state = document.createElement('span');
    state.className = `rr-state${isNew ? ' new' : ''}`;
    state.textContent = isNew ? 'Nouveau !' : got[spec.key] ? 'Obtenu' : 'À obtenir';
    li.appendChild(state);
    if (!li.title)
      li.title = got[spec.key] ? `Obtenu : ${REWARD_NAMES[spec.key]}.` : spec.criterion;
    if (isNew) {
      // Animations successives : chaque nouveauté part 0,55 s après la
      // précédente ; la brillante balaie le médaillon une fois le pop fini.
      const delay = `${0.2 + rank * 0.55}s`;
      li.style.animationDelay = delay;
      li.style.setProperty('--rr-delay', delay);
      lastAnimatedBadge = li; // le dernier badge animé commande le flush
      rank++;
    }
    // #16 : les cartes se découvrent au doigt — pointer (ou toucher) une
    // carte « Nouveau ! » ou une carte encore à obtenir est un geste reconnu
    // par le didacticiel de la fenêtre.
    if (isNew) {
      const ping = () => coachFeed({ kind: 'badge-new' });
      li.addEventListener('pointerenter', ping);
      li.addEventListener('click', ping);
    } else if (!got[spec.key]) {
      const ping = () => coachFeed({ kind: 'badge-rest' });
      li.addEventListener('pointerenter', ping);
      li.addEventListener('click', ping);
    }
    resultRewards.appendChild(li);
  }
  ($('result-next') as HTMLButtonElement).hidden = !isUnlocked(levelIdx + 1);
  resultModal.classList.add('open');
  resultModal.setAttribute('aria-hidden', 'false');
  // L'écran plein écran des récompenses prend le relais **quand l'animation
  // du dernier badge de la modale est terminée** — pas avec une temporisation
  // fixe : c'est le trigger « animation terminée » qui commande.
  if (lastAnimatedBadge) {
    lastAnimatedBadge.addEventListener(
      'animationend',
      (e) => {
        if (e.target !== lastAnimatedBadge) return; // ignore les animations des enfants
        schedulePrizeFlush(300);
      },
      { once: true },
    );
  } else {
    // Aucun badge animé : flush immédiat (léger délai pour la frame).
    schedulePrizeFlush(300);
  }
  // #16 : quand c'est cette réussite qui clôt le script d'ouverture, le
  // didacticiel continue ici — six gestes pour apprivoiser la fenêtre.
  if (consumeOpeningJustDone()) startResultCoachSequence();
}

function closeResultModal(): void {
  if (!resultModal.classList.contains('open')) return;
  // #16 : refermer la fenêtre est un geste du didacticiel (clic à côté,
  // Échap, bouton de la fenêtre — tous passent par ici).
  coachFeed({ kind: 'modal-outside' });
  resultModal.classList.remove('open');
  resultModal.setAttribute('aria-hidden', 'true');
  // La modale se referme : le panneau de dessin revient en glissant et la
  // caméra recadre la scène dans la zone libre en suivant cette glissade.
  schemaPanel.classList.remove('tucked');
  followPanelReturn();
  renderCoach(); // la bannière #16 quitte son perchoir au-dessus de la modale
}

/** Dépendances de la modale de résultat, injectées une fois par main.ts. */
export interface ResultUiDeps {
  progress: Progress;
  board: Board;
  getScene: () => Scene3D | null;
  isUnlocked: (i: number) => boolean;
  followPanelReturn: () => void;
  restartLevel: () => void;
  gotoNextLevel: () => void;
  consumeOpeningJustDone: () => boolean;
}

/** Injecte les dépendances et arme la modale (une fois, au démarrage). */
export function initResultUi(deps: ResultUiDeps): void {
  progress = deps.progress;
  board = deps.board;
  getScene = deps.getScene;
  isUnlocked = deps.isUnlocked;
  followPanelReturn = deps.followPanelReturn;
  restartLevel = deps.restartLevel;
  gotoNextLevel = deps.gotoNextLevel;
  consumeOpeningJustDone = deps.consumeOpeningJustDone;
  // Le bouton n'est cliquable que si les deux vues existent : la photo visible
  // ⇔ le schéma est caché, et réciproquement.
  resultViewToggle.addEventListener('click', () => {
    setResultView(!resultPhoto.hidden);
    coachFeed({ kind: 'view' }); // #16 : comparer scène et schéma est le deuxième geste
  });
  resultPhoto.addEventListener('click', toggleResultPhoto);
  resultPhoto.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleResultPhoto();
    }
  });
  $('result-restart').addEventListener('click', () => {
    closeResultModal();
    restartLevel();
  });
  $('result-next').addEventListener('click', () => {
    coachFeed({ kind: 'next-level' }); // #16 : partir est le dernier geste appris
    closeResultModal();
    gotoNextLevel();
  });
  resultModal.addEventListener('click', (e) => {
    if (e.target === resultModal) closeResultModal();
  });
}

/** La modale de résultat est-elle ouverte ? */
export function resultModalOpen(): boolean {
  return resultModal.classList.contains('open');
}

/** Photo « boîte levée » prise en fin de révélation (flux de runCheck). */
export function setResultRevealedPhoto(src: string): void {
  resultRevealedPhoto = src;
}

export { closeResultModal, showResultModal };
