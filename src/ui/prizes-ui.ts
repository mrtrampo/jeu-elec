/**
 * Écran plein écran des récompenses (`#prize-overlay`) : accomplissements
 * débloqués et pièces d'album, en cartes uniques, une à la fois, **sans
 * temporisation de page** — la carte ne tourne ou ne se ferme qu'à la demande
 * du joueur (clic, Échap, Entrée, Espace, →). L'écran avale Échap au-dessus
 * de toutes les fenêtres. File alimentée par `queuePrizes` /
 * `schedulePrizeFlush` ; les cartes tenues muettes du script sont servies à
 * l'invitation dorée (`force`). Dépendances injectées une fois par
 * `initPrizesUi`.
 */
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import { updateAlbumBadge } from './album-ui';
import { openingRunning } from './opening-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

/** Carte de récompense : accomplissement ou pièce d'album. */
export interface Prize {
  /** Bandeau au-dessus du médaillon : 'accomplissement' | 'pièce'. */
  kind: string;
  /** Sprite SVG (#ic-…), variante de collection incluse (bulb2, switch3…). */
  icon: string;
  title: string;
  desc: string;
  /** Gagnée « pour le niveau d'après » : marque la moisson comme vue. */
  collectible?: boolean;
  /** Ligne verte : à quoi sert la pièce, ou mode d'emploi de la carte. */
  note?: string;
}

// --- Dépendances injectées par initPrizesUi ----------------------------------
let progress: Progress;

const KIND_LABEL: Record<string, string> = {
  accomplissement: 'Accomplissement débloqué',
  pièce: 'Nouvelle pièce pour l’album',
};

const prizeOverlay = $('prize-overlay');
const prizeKindEl = $('prize-kind');
const prizeUse = $('prize-use') as unknown as SVGUseElement;
const prizeNameEl = $('prize-name');
const prizeDescEl = $('prize-desc');
const prizeNoteEl = $('prize-note');
const prizeDots = $('prize-dots');
const prizeNext = $('prize-next') as HTMLButtonElement;

/** File des cartes en attente ; `prizeTimer` ne cadence que l'ouverture. */
const prizeQueue: Prize[] = [];
let prizeTimer = 0;
let prizeCollectibleShown = false;

/**
 * Met des cartes en file. `delayMs` : l'écran s'ouvre après ce délai ;
 * -1 = « en file simple » : c'est l'appelant qui déclenchera le moment venu
 * (`schedulePrizeFlush`), par exemple à l'ouverture de la modale de résultat.
 */
function queuePrizes(prizes: Prize[], delayMs: number): void {
  if (!prizes.length) return;
  prizeQueue.push(...prizes);
  if (delayMs >= 0) schedulePrizeFlush(delayMs);
}

/** Programme l'ouverture (ou la poursuite) de l'écran ; la pile à gauche suit.
 *  `force` est l'exception du script (#12) : la carte du « Didacticiel
 *  terminé » se présente à l'invitation dorée malgré la muet de la file. */
function schedulePrizeFlush(delayMs: number, force = false): void {
  if (openingRunning() && !force) return; // aucune carte ne passe pendant le script d'ouverture
  window.clearTimeout(prizeTimer);
  prizeTimer = window.setTimeout(
    () => {
      if (!prizeOverlay.hidden || prizeQueue.length) nextPrizePage();
    },
    Math.max(delayMs, 0),
  );
}

/**
 * Carte suivante — uniquement sur demande du joueur (clic, Échap, Entrée, →) :
 * une prime se mérite des yeux, aucune carte ne tourne ni ne se ferme toute
 * seule. File épuisée, l'écran se referme.
 */
function nextPrizePage(): void {
  window.clearTimeout(prizeTimer);
  const p = prizeQueue.shift();
  if (!p) {
    hidePrizes();
    return;
  }
  showPrize(p);
}

function showPrize(p: Prize): void {
  prizeKindEl.textContent = KIND_LABEL[p.kind] ?? 'Récompense';
  prizeUse.setAttribute('href', `#ic-${p.icon}`);
  prizeNameEl.textContent = p.title;
  prizeDescEl.textContent = p.desc;
  prizeNoteEl.textContent = p.note ?? '';
  prizeNoteEl.hidden = !p.note;
  // Pastilles de pagination : la carte courante + ce qui reste derrière.
  const total = prizeQueue.length + 1;
  prizeDots.hidden = total <= 1;
  prizeDots.replaceChildren(
    ...Array.from({ length: total }, (_, i) => {
      const dot = document.createElement('i');
      if (i === 0) dot.className = 'now';
      return dot;
    }),
  );
  if (p.collectible) prizeCollectibleShown = true;
  prizeOverlay.hidden = false;
  prizeNext.focus({ preventScroll: true });
}

/** Ferme l'écran : les pièces présentées sont considérées « vues » (pastille). */
function hidePrizes(): void {
  window.clearTimeout(prizeTimer);
  prizeTimer = 0;
  if (!prizeOverlay.hidden) {
    prizeOverlay.hidden = true;
    if (prizeCollectibleShown && progress.collection.length > progress.collectionSeen) {
      progress.collectionSeen = progress.collection.length;
      saveProgress(progress);
      updateAlbumBadge();
    }
    prizeCollectibleShown = false;
  }
}

/** Changement de niveau : on repart d'une page nette (les file non jouées meurent). */
function resetPrizes(): void {
  window.clearTimeout(prizeTimer);
  prizeTimer = 0;
  prizeQueue.length = 0;
  hidePrizes();
}

// Un clic N'IMPORTE OÙ sur l'écran tourne la page (et referme la dernière

/** Dépendances des primes, injectées une fois par main.ts. */
export interface PrizesUiDeps {
  progress: Progress;
}

/** Injecte les dépendances et arme l'écran (une fois, au démarrage). */
export function initPrizesUi(deps: PrizesUiDeps): void {
  progress = deps.progress;
  // Un clic N'IMPORTE OÙ sur l'écran tourne la page (et referme la dernière
  // carte) : l'écran se ferme « par un clic », sans temporisation. Le bouton
  // « Continuer » n'est qu'un appui visuel — son clic remonte jusqu'à
  // l'overlay, d'où un seul gestionnaire pour ne pas avancer deux fois.
  prizeOverlay.addEventListener('click', nextPrizePage);
  window.addEventListener('keydown', (e) => {
    if (prizeOverlay.hidden) return;
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault();
      nextPrizePage();
    }
  });
}

/** L'écran des récompenses est-il visible ? (avale Échap au-dessus des modales) */
export function prizesOverlayVisible(): boolean {
  return !prizeOverlay.hidden;
}

/** Nombre de cartes en file (hooks E2E, invitation dorée). */
export function prizeQueueLength(): number {
  return prizeQueue.length;
}

/** Vide la file et la rend à l'appelant (sauvegarde de session, invitation). */
export function takePrizeQueue(): Prize[] {
  return prizeQueue.splice(0);
}

/** Remet des cartes en file (retour de session de didacticiel). */
export function pushPrizeQueue(items: Prize[]): void {
  prizeQueue.push(...items);
}

export { hidePrizes, queuePrizes, resetPrizes, schedulePrizeFlush };
