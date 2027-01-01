/**
 * Vue de l'application : détermination de la disposition (`data-ui` /
 * `data-flow` / `data-mini`), view-focus de la scène 3D dans la zone libre
 * (panneau de dessin, bandeau), célébration de fin de niveau (panneau effacé,
 * caméra recentrée, confettis) et retour en glisse du panneau.
 * Dépendances injectées une fois par `initViewUi`.
 */
import { burstConfetti } from '../game/confetti';
import type { Scene3D } from '../game/scene3d';
import { applyCoachLayout, coachReservesPanelActive, panelDockRect } from './coach-ui';
import { closeResultModal, setResultRevealedPhoto } from './result-ui';

const schemaPanel = document.getElementById('schema-panel')!;

/** Centre ET taille de la zone libre (fractions de fenêtre), pour la 3D. */
export type ViewFocus = { x: number; y: number; w: number; h: number };

/**
 * Bord bas du bandeau, mesuré sur la boîte de mise en page : l'animation
 * d'entrée des panneaux (transform) fausse getBoundingClientRect sans faire
 * varier la boîte, et une position posée en cours d'animation resterait
 * vieille de ces 10 px — le partage de la place sous le bandeau s'en
 * trouverait faux d'autant.
 */
function headBottom(): number {
  const el = document.querySelector<HTMLElement>('.hud-top')!;
  return el.offsetTop + el.offsetHeight;
}

/**
 * Détermination de l'interface, en trois marches simples — la même quel que
 * soit l'écran (aucune détection d'appareil, aucun point d'arrêt magic) :
 * 1. les dimensions de la fenêtre seules distinguent l'ordinateur du
 *    téléphone (petit côté ≤ 520 px ; petit côté ≤ 340 px = format « poche »,
 *    par ex. 812 × 264 en paysage avec barre de navigateur) : le téléphone
 *    réduit le chrome des panneaux (labels, titre, bandeau) pour libérer
 *    l'affichage → `data-ui` / `data-mini` ;
 * 2. la zone restante sous le bandeau décide de l'organisation : paysage →
 *    côte à côte (scène à gauche, schéma à droite), portrait → empilé (scène
 *    en haut, schéma en bas) → `data-flow` ;
 * 3. la zone de tracé, à proportions fixes, décide où tombent ses marges —
 *    donc les outils et la réserve — par requête de conteneur (CSS).
 * Les attributs sont posés sur <html> ; tout le reste est du CSS.
 */
export function applyUiLayout(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const root = document.documentElement;
  const phone = Math.min(w, h) <= 520;
  root.dataset['ui'] = phone ? 'phone' : 'desktop';
  // Format « poche » : téléphone de petit côté ≤ 340 px (paysage avec barre
  // de navigateur visible, ou portrait très étroit).
  if (phone && Math.min(w, h) <= 340) root.dataset['mini'] = 'pocket';
  else delete root.dataset['mini'];
  root.dataset['flow'] = w >= h - headBottom() - 12 ? 'columns' : 'stack';
}

function computeViewFocus(panelAway: boolean): ViewFocus {
  const r = schemaPanel.getBoundingClientRect();
  const headBottomPx = headBottom();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rightDock = document.documentElement.dataset['flow'] !== 'stack';
  if (
    coachReservesPanelActive() &&
    rightDock &&
    document.documentElement.dataset['ui'] !== 'phone'
  ) {
    // #08 : la scène se centre « panneau déployé » alors que le panneau reste
    // effacé — le texte du didacticiel occupe exactement cette zone réservée.
    const dock = panelDockRect();
    if (dock) return { x: dock.left / 2 / w - 0.5, y: 0, w: Math.max(0.15, dock.left / w), h: 1 };
  }
  if (panelAway) {
    const bandTop = rightDock ? 0 : headBottomPx; // sous le bandeau, sinon plein écran
    return { x: 0, y: 0.5 - (bandTop + h) / 2 / h, w: 1, h: Math.max(0.15, (h - bandTop) / h) };
  }
  if (rightDock) {
    // Zone libre = bande verticale à gauche du panneau, sous aucun bandeau.
    return { x: r.left / 2 / w - 0.5, y: 0, w: Math.max(0.15, r.left / w), h: 1 };
  }
  // Petit écran : bande horizontale entre le bandeau du haut et le panneau.
  const bandTop = headBottomPx;
  const bandBottom = r.top;
  const cy = (bandTop + bandBottom) / 2;
  return { x: 0, y: 0.5 - cy / h, w: 1, h: Math.max(0.15, (bandBottom - bandTop) / h) };
}

// --- Dépendances injectées par initViewUi ------------------------------------
let getScene: () => Scene3D | null;

/** Dernier centre de vue appliqué (sert de point de départ aux animations). */
let focusNow: ViewFocus = { x: 0, y: 0, w: 1, h: 1 };

export function updateViewFocus(): void {
  // Le panneau ancré à droite commence sous le bandeau, où qu'il s'arrête
  // (une ou plusieurs lignes) : d'où cette variable de position haute.
  document.documentElement.style.setProperty('--panel-top', `${headBottom() + 12}px`);
  const f = computeViewFocus(schemaPanel.classList.contains('tucked'));
  focusNow = f;
  getScene()?.setViewFocus(f.x, f.y, f.w, f.h);
}

/** Recadre immédiatement la vue « panneau effacé » (photo de victoire, avant
 *  la célébration et la modale de résultat). */
export function focusViewAway(): void {
  const away = computeViewFocus(true);
  focusNow = away;
  getScene()?.setViewFocus(away.x, away.y, away.w, away.h);
}

/**
 * Tout changement de disposition redéfinit le centre et la taille de la zone
 * libre, pour que la scène occupe toujours le plus de place visible : resize
 * de l'écran, panneaux qu'on replie, texte du bandeau qui revient à la
 * ligne… Un ResizeObserver sur les deux habillages + les événements d'écran
 * s'en assure, au plus une fois par image.
 */
let relayoutQueued = false;
export function relayoutView(): void {
  if (relayoutQueued) return;
  relayoutQueued = true;
  requestAnimationFrame(() => {
    relayoutQueued = false;
    applyUiLayout();
    applyCoachLayout();
    updateViewFocus();
  });
}

/** Durée commune des animations simultanées (panneau, caméra, confettis). */
export const CELEBRATE_MS = 2000;
/** Minuteurs de célébration en cours (runCheck programme l'ouverture de la
 *  modale par-dessus) ; vidés par stopCelebration. */
export const celebrateTimers: number[] = [];
let celebrateRaf = 0;
let followRaf = 0;

/** Glissement doux du centre de vue 3D vers sa cible. */
function animateViewFocus(to: ViewFocus, ms: number): void {
  cancelAnimationFrame(celebrateRaf);
  const from = { ...focusNow };
  if (ms <= 0) {
    focusNow = to;
    getScene()?.setViewFocus(to.x, to.y, to.w, to.h);
    return;
  }
  const t0 = performance.now();
  const step = (now: number): void => {
    const k = Math.min(1, (now - t0) / ms);
    const s = k * k * (3 - 2 * k);
    focusNow = {
      x: from.x + (to.x - from.x) * s,
      y: from.y + (to.y - from.y) * s,
      w: from.w + (to.w - from.w) * s,
      h: from.h + (to.h - from.h) * s,
    };
    getScene()?.setViewFocus(focusNow.x, focusNow.y, focusNow.w, focusNow.h);
    if (k < 1) celebrateRaf = requestAnimationFrame(step);
  };
  celebrateRaf = requestAnimationFrame(step);
}

/**
 * Le niveau est réussi : le panneau de dessin s'efface (et reste effacé tant
 * que la modale de résultat est ouverte), la caméra se recentre sur l'écran
 * entier pour que le plateau occupé par le câblage révélé tienne toute la
 * place, et confettis et serpentins tombent à l'écran.
 */
export function celebrate(): void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  cancelAnimationFrame(followRaf); // un retour de panneau en cours laisserait la main
  schemaPanel.classList.add('tucked');
  burstConfetti(CELEBRATE_MS);
  animateViewFocus(computeViewFocus(true), reduced ? 0 : CELEBRATE_MS);
}

/** Durée (ms) de la glissade de retour du panneau : la transition CSS en
 *  cours sur `transform`, une fois la classe `tucked` retirée. */
function panelReturnMs(): number {
  const d = getComputedStyle(schemaPanel).transitionDuration || '0s';
  let ms = 0;
  for (const v of d.split(',')) {
    const t = v.trim();
    const n = parseFloat(t) || 0;
    ms = Math.max(ms, t.endsWith('ms') ? n : n * 1000);
  }
  return ms;
}

/**
 * Le panneau de dessin revient : il glisse (transform) sans jamais changer de
 * taille, donc ni le ResizeObserver ni `resize` ne le voient. On suit la
 * glissade image par image : la caméra épouse la zone libre en temps réel et
 * se pose quand le panneau se pose (et survit au renouvellement de la scène
 * si un changement de niveau a lieu pendant le trajet).
 */
export function followPanelReturn(): void {
  cancelAnimationFrame(followRaf);
  const t0 = performance.now();
  const dur = panelReturnMs() + 80; // +80 ms : finir posé, pas en route
  const step = (now: number): void => {
    updateViewFocus();
    if (now - t0 < dur) followRaf = requestAnimationFrame(step);
  };
  followRaf = requestAnimationFrame(step);
}

/** Coupe toute célébration en cours (changement de niveau, réinitialisation…). */
export function stopCelebration(): void {
  celebrateTimers.forEach((t) => window.clearTimeout(t));
  celebrateTimers.length = 0;
  cancelAnimationFrame(celebrateRaf);
  setResultRevealedPhoto(''); // une célébration interrompue n'aura pas de photo « boîte levée »
  closeResultModal(); // restaure panneau et caméra si la modale était ouverte
  if (schemaPanel.classList.contains('tucked')) {
    schemaPanel.classList.remove('tucked');
    followPanelReturn(); // la caméra revient d'office dans la zone libre
  }
  document.getElementById('confetti')?.remove();
}

/** Dépendances de la vue, injectées une fois par main.ts. */
export interface ViewUiDeps {
  getScene: () => Scene3D | null;
}

/** Injecte les dépendances et arme les observateurs de disposition. */
export function initViewUi(deps: ViewUiDeps): void {
  getScene = deps.getScene;
  window.addEventListener('resize', relayoutView);
  window.addEventListener('orientationchange', relayoutView);
  for (const el of [schemaPanel, document.querySelector('.hud-top')!]) {
    new ResizeObserver(relayoutView).observe(el);
  }
}
