/**
 * Album de collection : pièces matérielles des niveaux-jalons, notions du
 * tutoriel et accomplissements, dans un écran unique. Pastille « nouveauté »
 * pilotée par progress.collectionSeen. Dépendances injectées une fois par
 * `initAlbumUi`.
 */
import { ACHIEVEMENTS } from '../game/achievements';
import { collectibleMeta } from '../game/collection';
import { LEVELS } from '../levels';
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import { TUTORIAL_PAGES } from '../tutorial/pages';
import { levelNumber, openTutorial } from './tutorial-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// --- Dépendances injectées par initAlbumUi -----------------------------------
let progress: Progress;
let COLLECTIBLE_KEYS: readonly string[];
let MILESTONES: Map<string, string[]>;

const albumBtn = $('album-btn') as HTMLButtonElement;
const albumDot = $('album-dot');
const albumModal = $('album-modal');
const albumHardware = $('album-hardware');
const albumNotions = $('album-notions');
const albumAchievements = $('album-achievements');

/** Pastille « nouveauté » sur le bouton : tant que la dernière carte récoltée n'a pas été vue. */
function updateAlbumBadge(): void {
  albumDot.hidden = progress.collection.length <= progress.collectionSeen;
}

/** Vignette de l'album : icône (ou cadenas), nom de la carte et où on l'a gagnée. */
function albumCard(o: {
  icon: string;
  name: string;
  desc: string;
  got: boolean;
  click?: () => void;
}): HTMLButtonElement {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = `album-card${o.got ? ' got' : ' locked'}`;
  card.disabled = !o.got;
  card.title = o.desc;
  card.innerHTML =
    `<span class="album-ic" aria-hidden="true"><svg class="ic"><use href="#ic-${o.got ? o.icon : 'lock'}" /></svg></span>` +
    `<span class="album-name"></span><span class="album-desc"></span>`;
  card.querySelector('.album-name')!.textContent = o.name;
  card.querySelector('.album-desc')!.textContent = o.desc;
  if (o.click) card.addEventListener('click', o.click);
  return card;
}

function renderAlbum(): void {
  const owned = new Set(progress.collection);
  // Matériel : une carte par clé du catalogue, dans l'ordre de récolte.
  albumHardware.replaceChildren();
  for (const key of COLLECTIBLE_KEYS) {
    const meta = collectibleMeta(key);
    const source = LEVELS.find((l) => MILESTONES.get(l.id)!.includes(key))!;
    const got = owned.has(key);
    albumHardware.appendChild(
      albumCard({
        icon: meta.icon,
        name: meta.name,
        got,
        desc: got
          ? `${meta.desc} Gagnée au niveau ${levelNumber(source.id)} — ${source.title}.`
          : 'Une pièce à gagner plus loin dans la campagne.',
      }),
    );
  }
  // Notions : les pages du tutoriel déjà débloquées ; une carte menée ouvre la page.
  albumNotions.replaceChildren();
  for (const p of TUTORIAL_PAGES) {
    const got = progress.tutorial.includes(p.id);
    albumNotions.appendChild(
      albumCard({
        icon: 'book',
        name: p.notion,
        got,
        desc: got
          ? 'Page du tutoriel débloquée : clique pour la relire.'
          : `Termine le niveau ${levelNumber(p.levelId)} pour débloquer cette page.`,
        click: got
          ? () => {
              closeAlbum();
              openTutorial(p.id);
            }
          : undefined,
      }),
    );
  }
  // Accomplissements : les défis secrets de la campagne (catalogue pur,
  // achievements.ts) ; même gabarit que les cartes, sans action au clic.
  albumAchievements.replaceChildren();
  const gotAch = new Set(progress.achievements);
  for (const a of ACHIEVEMENTS) {
    albumAchievements.appendChild(
      albumCard({
        icon: a.icon,
        name: a.name,
        got: gotAch.has(a.id),
        desc: gotAch.has(a.id) ? `Obtenu ! ${a.desc}` : a.desc,
      }),
    );
  }
  const total = COLLECTIBLE_KEYS.length + TUTORIAL_PAGES.length + ACHIEVEMENTS.length;
  const count =
    owned.size +
    TUTORIAL_PAGES.filter((p) => progress.tutorial.includes(p.id)).length +
    progress.achievements.length;
  $('album-modal-progress').textContent =
    count === 0
      ? 'Album vide : les premières cartes se gagnent dès les tout prochains niveaux.'
      : `${count} carte${count > 1 ? 's' : ''} sur ${total} — le matériel se gagne aux niveaux « première fois », les notions se lisent dans le tutoriel, les accomplissements se cachent dans la campagne.`;
}

function openAlbum(): void {
  renderAlbum();
  albumModal.classList.add('open');
  albumModal.setAttribute('aria-hidden', 'false');
  ($('album-modal-close') as HTMLButtonElement).focus();
}

function closeAlbum(): void {
  if (!albumModal.classList.contains('open')) return;
  albumModal.classList.remove('open');
  albumModal.setAttribute('aria-hidden', 'true');
  // Les cartes vues deviennent « vues » : la pastille nouveauté s'éteint.
  if (progress.collectionSeen !== progress.collection.length) {
    progress.collectionSeen = progress.collection.length;
    saveProgress(progress);
  }
  updateAlbumBadge();
  albumBtn.focus();
}

/** Dépendances de l'album, injectées une fois par main.ts. */
export interface AlbumUiDeps {
  progress: Progress;
  collectibleKeys: readonly string[];
  milestones: Map<string, string[]>;
}

/** Injecte les dépendances et arme la fenêtre (une fois, au démarrage). */
export function initAlbumUi(deps: AlbumUiDeps): void {
  progress = deps.progress;
  COLLECTIBLE_KEYS = deps.collectibleKeys;
  MILESTONES = deps.milestones;
  albumBtn.addEventListener('click', openAlbum);
  $('album-modal-close').addEventListener('click', closeAlbum);
  albumModal.addEventListener('click', (e) => {
    if (e.target === albumModal) closeAlbum();
  });
  albumModal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !albumModal.classList.contains('open')) return;
    const focusables = albumModal.querySelectorAll<HTMLElement>('button:not(:disabled)');
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (!albumModal.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  });
}

/** La fenêtre de l'album est-elle ouverte ? */
export function albumModalOpen(): boolean {
  return albumModal.classList.contains('open');
}

export { closeAlbum, openAlbum, updateAlbumBadge };
