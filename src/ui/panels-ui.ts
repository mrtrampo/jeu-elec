/**
 * Panneaux repliables (bandeau du haut, panneau de dessin, ambiance et
 * caméra) et ajustement de la taille du panneau de dessin à la poignée
 * (souris, doigt, clavier). L'état est persisté dans progress.ui.
 * Dépendances injectées une fois par `initPanelsUi`, qui retourne aussi les
 * contrôleurs de pli (injectés dans le coach, le filet et le script).
 */
import type { LevelDef } from '../game/types';
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import { coachFeed, renderCoach } from './coach-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// Références DOM locales (instances uniques partagées avec main.ts).
const schemaPanel = $('schema-panel');
const panelGrip = $('panel-grip');

// --- Dépendances injectées par initPanelsUi ----------------------------------
let progress: Progress;
let updateViewFocus: () => void;
let currentLevel: () => LevelDef;

/** Panneaux repliables (les tailles réglées, panelH/panelW, ne le sont pas). */
export type CollapsibleKey = 'topCollapsed' | 'schemaCollapsed' | 'sceneCollapsed';

export interface CollapseController {
  setCollapsed: (v: boolean) => void;
}

/**
 * Bouton qui replie/déplie un panneau (bandeau du haut, panneau de dessin,
 * ambiance). L'état est persisté comme le reste de la progression, et la 3D
 * se recentre dans la zone libérée. Le panneau de dessin et le panneau
 * « ambiance et caméra » se replient sur toutes les dimensions d'écran ; le
 * bandeau du haut reste un réglage de téléphone.
 */
function wireCollapse(opts: {
  toggleId: string;
  panel: HTMLElement;
  key: CollapsibleKey;
  label: string;
}): CollapseController {
  const btn = $(opts.toggleId) as HTMLButtonElement;
  const apply = (): void => {
    const collapsed = progress.ui[opts.key];
    opts.panel.classList.toggle('collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    const hint = `${collapsed ? 'Déplier' : 'Replier'} ${opts.label}`;
    btn.setAttribute('aria-label', hint);
    btn.title = hint;
  };
  apply();
  const setCollapsed = (v: boolean): void => {
    if (progress.ui[opts.key] === v) return;
    progress.ui[opts.key] = v;
    saveProgress(progress);
    apply();
    updateViewFocus();
  };
  btn.addEventListener('click', () => setCollapsed(!progress.ui[opts.key]));
  // Rebond immédiat sous le didacticiel : re-rendre la bannière re-résout la
  // cible de l'étape (coachResolveTarget), qui déplie d'office un panneau
  // replié devant elle — un parcours guidé ne laisse jamais sans atelier.
  btn.addEventListener('click', () => renderCoach());
  return { setCollapsed };
}

/** Contrôleurs de pli, créés par initPanelsUi. */
let schemaCollapse: CollapseController;
let sceneToolsCollapse: CollapseController;

/**
 * Le bord libre du panneau se saisit (souris, doigt, clavier) pour régler sa
 * taille : hauteur quand le panneau est empilé sous la scène, largeur quand
 * il occupe la colonne de droite. La valeur réglée s'écrite en style interne
 * sur <html> (--panel-h / --panel-w) et survit à la session ; le
 * double-clic remet la valeur par défaut.
 */
function setPanelSize(mode: 'h' | 'w', px: number): void {
  const root = document.documentElement;
  if (mode === 'h') {
    const v = Math.round(Math.min(Math.max(px, 170), window.innerHeight - 80));
    root.style.setProperty('--panel-h', `${v}px`);
  } else {
    const v = Math.round(Math.min(Math.max(px, 240), window.innerWidth - 120));
    root.style.setProperty('--panel-w', `${v}px`);
  }
  updateViewFocus(); // la 3D recadre la zone libre en suivant la poignée
  // #10, étape 2 : le geste d'à côté — donner sa taille à l'atelier.
  if (progress.opening === 'didac-schema' && currentLevel().id === 'l1')
    coachFeed({ kind: 'resize' });
}

function panelMode(): 'h' | 'w' {
  return document.documentElement.dataset['flow'] === 'stack' ? 'h' : 'w';
}

function persistPanelSize(): void {
  const root = document.documentElement;
  const h = root.style.getPropertyValue('--panel-h');
  const w = root.style.getPropertyValue('--panel-w');
  if (h) progress.ui.panelH = parseInt(h, 10);
  if (w) progress.ui.panelW = parseInt(w, 10);
  saveProgress(progress);
}

let gripDrag: { mode: 'h' | 'w'; start: number; base: number } | null = null;

const endGripDrag = (): void => {
  if (!gripDrag) return;
  gripDrag = null;
  panelGrip.classList.remove('dragging');
  persistPanelSize();
};

/** Tailles réglées aux sessions précédentes : à poser avant le premier rendu. */
export function applyPanelSize(): void {
  if (progress.ui.panelH !== undefined) setPanelSizeSilent('h', progress.ui.panelH);
  if (progress.ui.panelW !== undefined) setPanelSizeSilent('w', progress.ui.panelW);
}

function setPanelSizeSilent(mode: 'h' | 'w', px: number): void {
  const root = document.documentElement;
  if (mode === 'h') root.style.setProperty('--panel-h', `${Math.round(px)}px`);
  else root.style.setProperty('--panel-w', `${Math.round(px)}px`);
}

/** Dépendances des panneaux, injectées une fois par main.ts. */
export interface PanelsUiDeps {
  progress: Progress;
  updateViewFocus: () => void;
  currentLevel: () => LevelDef;
}

/** Arme les panneaux repliables et la poignée de taille, et retourne les
 *  contrôleurs de pli du panneau de dessin et de l'ambiance. */
export function initPanelsUi(deps: PanelsUiDeps): {
  schemaCollapse: CollapseController;
  sceneToolsCollapse: CollapseController;
} {
  progress = deps.progress;
  updateViewFocus = deps.updateViewFocus;
  currentLevel = deps.currentLevel;
  wireCollapse({
    toggleId: 'hud-top-toggle',
    panel: $('hud-top'),
    key: 'topCollapsed',
    label: 'le bandeau du haut',
  });
  schemaCollapse = wireCollapse({
    toggleId: 'schema-toggle',
    panel: schemaPanel,
    key: 'schemaCollapsed',
    label: 'le panneau de dessin',
  });
  /** #10, étape 1 : le clic sur le bouton de repli **est** le geste attendu —
   *  déplier le panneau replié contre le bord. Branché après `wireCollapse`, il court
   *  donc une fois le panneau déplié et la bannière re-rendue : le flash de
   *  validation termine la séquence. Sans condition d'étape : le geste compte
   *  aussi pour la ligne d'objectif laissée par un « Passer » (coachFeed est
   *  inerte hors parcours — une consigne ne peut pas être volée deux fois). */
  $('schema-toggle').addEventListener('click', () => coachFeed({ kind: 'panel' }));
  /** Ambiance + vue initiale : le panneau se replie par défaut sur toutes les
   *  tailles en un pastillon (chevron seul, replié ; caché déplié hors du coin
   *  haut droit) pour ne jamais manger la scène 3D. */
  sceneToolsCollapse = wireCollapse({
    toggleId: 'scene-tools-toggle',
    panel: $('scene-tools'),
    key: 'sceneCollapsed',
    label: 'le panneau ambiance et caméra',
  });
  panelGrip.addEventListener('pointerdown', (e) => {
    if (progress.ui.schemaCollapsed) schemaCollapse.setCollapsed(false); // bord introuvable replié : on déplie d'abord
    const mode = panelMode();
    const rect = schemaPanel.getBoundingClientRect();
    gripDrag = {
      mode,
      start: mode === 'h' ? e.clientY : e.clientX,
      base: mode === 'h' ? rect.height : rect.width,
    };
    panelGrip.setPointerCapture(e.pointerId);
    panelGrip.classList.add('dragging');
    e.preventDefault();
  });
  panelGrip.addEventListener('pointermove', (e) => {
    if (!gripDrag) return;
    const delta = gripDrag.mode === 'h' ? gripDrag.start - e.clientY : gripDrag.start - e.clientX;
    setPanelSize(gripDrag.mode, gripDrag.base + delta);
  });
  panelGrip.addEventListener('pointerup', endGripDrag);
  panelGrip.addEventListener('pointercancel', endGripDrag);
  panelGrip.addEventListener('dblclick', () => {
    const root = document.documentElement;
    root.style.removeProperty('--panel-h');
    root.style.removeProperty('--panel-w');
    progress.ui.panelH = undefined;
    progress.ui.panelW = undefined;
    saveProgress(progress);
    updateViewFocus();
    // Le double-clic remet la taille par défaut sans passer par setPanelSize :
    // #10 doit le compter comme un redimensionnement.
    if (progress.opening === 'didac-schema' && currentLevel().id === 'l1')
      coachFeed({ kind: 'resize' });
  });
  panelGrip.addEventListener('keydown', (e) => {
    const mode = panelMode();
    const back = mode === 'h' ? e.key === 'ArrowUp' : e.key === 'ArrowLeft';
    const forth = mode === 'h' ? e.key === 'ArrowDown' : e.key === 'ArrowRight';
    if (!back && !forth) return;
    e.preventDefault();
    const rect = schemaPanel.getBoundingClientRect();
    setPanelSize(mode, (mode === 'h' ? rect.height : rect.width) + (back ? 24 : -24));
    persistPanelSize();
  });
  return { schemaCollapse, sceneToolsCollapse };
}
