import './style.css';
import { LEVELS } from './levels';
import { Board } from './game/board';
import { createScene3D } from './game/scene3d';
import type { Scene3D } from './game/scene3d';
import { BACKDROPS, BACKDROP_LABELS, type BackdropName } from './game/backdrops';
import { simulate } from './game/solver';
import { initialSimState, parseTerminal } from './game/types';
import type { ComponentKind, SimState } from './game/types';
import { componentCounts, type Schematic } from './game/graph';
import { validateSchematic } from './game/validate';
import {
  evaluateRewards,
  mergeRewards,
  rewardCount,
  type RewardKey,
  type StoredRewards,
} from './game/rewards';
import type { LevelDef } from './game/types';

interface Progress {
  level: number;
  solved: string[];
  schemas: Record<string, Schematic>;
  backdrop?: BackdropName;
  /** Récompenses acquises par niveau (définitives, même après « Recommencer »). */
  rewards: Record<string, StoredRewards>;
  /** Panneaux repliés (utile sur téléphone, où l'espace est compté). */
  ui: UiState;
}

interface UiState {
  topCollapsed: boolean;
  schemaCollapsed: boolean;
}

const STORAGE_KEY = 'jeu-sacha.v1';

const REWARD_KEYS: RewardKey[] = ['success', 'no-help', 'wire', 'norms'];

/** Nettoie des récompenses venant de localStorage : clés connues, valeurs vraies. */
function sanitizeRewards(raw: unknown): Record<string, StoredRewards> {
  const out: Record<string, StoredRewards> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const r: StoredRewards = {};
    for (const k of REWARD_KEYS) if ((v as Record<string, unknown>)[k] === true) r[k] = true;
    out[id] = r;
  }
  return out;
}

/** État de repli venant de localStorage : booléens connus, sinon déplié. */
function sanitizeUi(raw: unknown): UiState {
  const v = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    topCollapsed: v['topCollapsed'] === true,
    schemaCollapsed: v['schemaCollapsed'] === true,
  };
}

function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      return {
        level: typeof p.level === 'number' ? p.level : 0,
        solved: Array.isArray(p.solved) ? p.solved : [],
        schemas: p.schemas && typeof p.schemas === 'object' ? p.schemas : {},
        backdrop: BACKDROPS.includes(p.backdrop as BackdropName) ? (p.backdrop as BackdropName) : 'atelier',
        rewards: sanitizeRewards(p.rewards),
        ui: sanitizeUi(p.ui),
      };
    }
  } catch {
    // Progression corrompue : on repart de zéro.
  }
  return { level: 0, solved: [], schemas: {}, backdrop: 'atelier', rewards: {}, ui: sanitizeUi(null) };
}

function saveProgress(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
}

const progress = loadProgress();

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const scenePane = $('scene');
const titleEl = $('level-title');
const promptEl = $('prompt');
const statusEl = $('status');
const warningEl = $('warning');
const hintBtn = $('hint-btn') as HTMLButtonElement;
const hintCountEl = $('hint-count');
const hintList = $('hint-list');
const nextBtn = $('next-level-btn') as HTMLButtonElement;
const restartBtn = $('restart-level-btn') as HTMLButtonElement;
const checkChip = $('check-state');
const checkLabel = $('check-state-label');
const schemaPanel = $('schema-panel');
const rewardCounterN = $('reward-counter-n');
const rewardSlots = $('reward-slots');
const rewardToast = $('reward-toast');

let idx = Math.min(Math.max(progress.level, 0), LEVELS.length - 1);
let scene: Scene3D | null = null;
let simState: SimState = { closed: {}, present: {} };
let hintsShown = 0;
let solved = false;
let messageTimer = 0;
/** Un indice a été ouvert pendant l'essai courant (ampoule « Sans aide »). */
let aidUsed = false;
let celebrationTimer = 0;
let rewardToastTimer = 0;

/** Nombre de composants de chaque sorte présents dans la boîte (= la solution). */
let required: Record<ComponentKind, number> = { battery: 0, switch: 0, lamp: 0 };

/** État affiché en continu par la pastille de vérification automatique. */
type CheckState = 'count' | 'dangling' | 'topology' | 'ok';
let checkState: CheckState = 'count';

const board = new Board(
  $('board') as unknown as SVGSVGElement,
  { edit: $('tools-edit'), palette: $('tools-palette') },
  {
    onChange: (schematic) => {
      progress.schemas[currentLevel().id] = schematic;
      saveProgress();
      runCheck(schematic);
    },
    onMessage: (msg) => setStatus(msg, 'warn'),
    onToolChange: (tool) => {
      const names: Record<string, string> = {
        battery: 'Outil Pile : clique la grille pour poser la pile.',
        lamp: 'Outil Lampe : clique la grille pour poser une lampe.',
        switch: 'Outil Interrupteur : clique la grille pour le poser.',
        wire: 'Outil Fil : clique une borne, puis une autre.',
        erase: 'Outil Gomme : clique un élément pour l’effacer.',
        select: 'Outil Sélection : fais glisser un élément, ou clique-le puis clique sa destination.',
      };
      if (names[tool]) setStatus(names[tool]!, '');
    },
  },
);
if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
  // Hook de test (dev uniquement, élagué au build) : piloter le plan en E2E.
  (window as unknown as Record<string, unknown>)['__board'] = board;
}

function currentLevel() {
  return LEVELS[idx];
}

function setStatus(text: string, cls: 'ok' | 'warn' | ''): void {
  statusEl.textContent = text;
  statusEl.className = cls ? `hud-toast ${cls}` : 'hud-toast';
  // Barre de temps du toast : reflow forcé pour relancer l'animation à chaque
  // message (sinon elle continuerait là où elle s'était arrêtée).
  void statusEl.offsetWidth;
  // Toast de jeu : le message d'aide s'efface tout seul, mais les succès
  // (« ok ») restent affichés le temps de regarder la boîte s'ouvrir.
  window.clearTimeout(messageTimer);
  if (text && cls !== 'ok') {
    messageTimer = window.setTimeout(() => {
      if (statusEl.textContent === text) setStatus('', '');
    }, 9000);
  }
}

/** Emplacements sur le plateau : interrupteurs à l'avant (les plus manipulés),
 *  lampes au centre, pile au fond. La face « avant » est celle tournée vers la caméra. */
function componentPos(kindIndex: number, kindCount: number, kind: string): [number, number, number] {
  // le pas se resserre si les éléments sont trop nombreux pour la largeur du plateau
  const spread = (step: number): number => {
    const s = kindCount > 1 ? Math.min(step, 1.6 / (kindCount - 1)) : step;
    return (kindIndex - (kindCount - 1) / 2) * s;
  };
  if (kind === 'battery') return [-0.55, 0, -0.34];
  if (kind === 'switch') return [spread(0.68), 0, 0.34];
  return [spread(0.56), 0, 0.02];
}

/** Le panneau du schéma recouvre une partie de l'écran (à droite sur grand
 *  écran, en bas sur petit écran) et le bandeau titre le haut : on recentre la
 *  boîte 3D dans la zone réellement visible. */
function updateViewFocus(): void {
  const r = schemaPanel.getBoundingClientRect();
  const head = document.querySelector('.hud-top')!.getBoundingClientRect();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const rightDock = r.height > h * 0.75; // panneau plein cadre → collé à droite
  const bandTop = rightDock ? 0 : head.bottom; // sur petit écran, sous le bandeau
  const bandBottom = rightDock ? h : r.top;
  const cx = rightDock ? r.left / 2 : w / 2;
  const cy = (bandTop + bandBottom) / 2;
  scene?.setViewFocus(cx / w - 0.5, 0.5 - cy / h);
}
window.addEventListener('resize', updateViewFocus);

function refresh(): void {
  const level = currentLevel();
  const result = simulate(level, simState);
  const states: Record<string, { closed?: boolean; screwed?: boolean }> = {};
  for (const c of level.components) {
    if (c.kind === 'switch') states[c.id] = { closed: simState.closed[c.id] ?? false };
    if (c.kind === 'lamp') states[c.id] = { screwed: simState.present[c.id] ?? true };
  }
  scene?.updateState(states, result.currents);
  warningEl.hidden = !result.shortCircuit;
}

function buildScene(): void {
  const level = currentLevel();
  scene?.dispose();
  scene = createScene3D(scenePane as HTMLElement, {
    backdrop: progress.backdrop ?? 'atelier',
    onToggleSwitch: (id) => {
      simState.closed[id] = !simState.closed[id];
      refresh();
    },
    onToggleLamp: (id) => {
      simState.present[id] = !simState.present[id];
      refresh();
    },
    onComponentClick: () => {
      if (!solved) setStatus('Continue à observer : ton schéma se vérifie tout seul dès qu’il est complet.', '');
    },
  });
  const counts: Record<string, number> = {};
  for (const c of level.components) counts[c.kind] = (counts[c.kind] ?? 0) + 1;
  const seen: Record<string, number> = {};
  for (const c of level.components) {
    const i = seen[c.kind] ?? 0;
    seen[c.kind] = i + 1;
    const pos = componentPos(i, counts[c.kind] ?? 1, c.kind);
    if (c.kind === 'lamp') scene.registerLamp(c, pos, () => {});
    else if (c.kind === 'switch') scene.registerSwitch(c, pos, () => {});
    else scene.registerBattery(c, pos, [1, 0, 0]);
  }
  if (solved) scene.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]));
  refresh();
  updateViewFocus(); // la nouvelle scène doit connaître la zone libre de l'écran
}

/**
 * Récompenses du niveau : quatre emplacements toujours visibles dans le
 * panneau (critères annoncés à l'avance, état vide neutre — jamais rouge).
 */
interface RewardSpec {
  key: RewardKey;
  icon: 'bulb' | 'medal';
  label: string;
  /** Critère, affiché tant que la récompense n'est pas obtenue. */
  criterion: string;
}

const REWARD_NAMES: Record<RewardKey, string> = {
  success: 'Ampoule « Réussi »',
  'no-help': 'Ampoule « Sans aide »',
  wire: 'Badge « Économie de fils »',
  norms: 'Badge « Aux normes »',
};

function rewardSpecs(level: LevelDef): RewardSpec[] {
  const specs: RewardSpec[] = [
    { key: 'success', icon: 'bulb', label: 'Réussi', criterion: 'Ampoule : trouve le bon schéma.' },
    { key: 'no-help', icon: 'bulb', label: 'Sans aide', criterion: 'Ampoule : réussis sans ouvrir d’indice.' },
  ];
  if (level.wireTarget !== undefined) {
    specs.push({
      key: 'wire',
      icon: 'medal',
      label: `Fils ≤ ${level.wireTarget}`,
      criterion: `Badge : termine avec au plus ${level.wireTarget} carreaux de fil. Astuce : fais coïncider tes traits avec ceux du copain invisible.`,
    });
  }
  specs.push({
    key: 'norms',
    icon: 'medal',
    label: 'Aux normes',
    criterion: 'Badge : un tracé sans faute — pas de superposition, pas de segment en trop. La longueur ne compte pas.',
  });
  return specs;
}

function renderRewardSlots(): void {
  const earned = progress.rewards[currentLevel().id] ?? {};
  rewardSlots.replaceChildren();
  for (const spec of rewardSpecs(currentLevel())) {
    const got = earned[spec.key] === true;
    const chip = document.createElement('span');
    chip.className = got ? 'reward-chip earned' : 'reward-chip';
    chip.title = got ? `Obtenu : ${REWARD_NAMES[spec.key]}.` : spec.criterion;
    chip.innerHTML =
      `<svg class="ic" aria-hidden="true"><use href="#ic-${spec.icon}" /></svg>` +
      `<span>${spec.label}</span>` +
      `<span class="reward-chip-state">${got ? 'obtenu' : 'à gagner'}</span>`;
    rewardSlots.appendChild(chip);
  }
}

function updateRewardCounter(): void {
  rewardCounterN.textContent = String(rewardCount(Object.values(progress.rewards)));
}

function hideRewardToast(): void {
  window.clearTimeout(rewardToastTimer);
  rewardToast.hidden = true;
  rewardToast.replaceChildren();
}

/** Célébration différée : le temps de profiter de l'ouverture de la boîte. */
function celebrateRewards(keys: RewardKey[]): void {
  window.clearTimeout(celebrationTimer);
  celebrationTimer = window.setTimeout(() => {
    rewardToast.replaceChildren();
    for (const k of keys) {
      const item = document.createElement('span');
      item.className = 'reward-toast-item';
      item.innerHTML =
        `<svg class="ic" aria-hidden="true"><use href="#ic-${k === 'success' || k === 'no-help' ? 'bulb' : 'medal'}" /></svg>` +
        `<span>${REWARD_NAMES[k]}</span>`;
      rewardToast.appendChild(item);
    }
    const hint = document.createElement('span');
    hint.className = 'reward-toast-hint';
    hint.textContent = keys.length > 1 ? 'Nouvelles récompenses débloquées !' : 'Récompense débloquée !';
    rewardToast.insertBefore(hint, rewardToast.firstChild);
    rewardToast.hidden = false;
    rewardToastTimer = window.setTimeout(hideRewardToast, 6000);
  }, 1800);
}

function setLevel(next: number): void {
  idx = Math.min(Math.max(next, 0), LEVELS.length - 1);
  progress.level = idx;
  saveProgress();

  const level = currentLevel();
  solved = progress.solved.includes(level.id);
  hintsShown = 0;
  aidUsed = false;
  window.clearTimeout(celebrationTimer);
  hideRewardToast();
  renderRewardSlots();
  updateRewardCounter();
  titleEl.textContent = `${idx + 1}/${LEVELS.length} — ${level.title}`;
  promptEl.textContent = level.prompt;
  hintList.replaceChildren();
  hintCountEl.textContent = String(level.hints.length);
  hintBtn.hidden = false;
  ($('level-prev') as HTMLButtonElement).disabled = idx === 0;
  ($('level-next') as HTMLButtonElement).disabled = idx === LEVELS.length - 1;

  simState = initialSimState(level);
  board.load(progress.schemas[level.id] ?? null);
  // La palette est limitée aux composants réellement présents dans la boîte.
  required = { battery: 0, switch: 0, lamp: 0 };
  for (const c of level.components) required[c.kind]++;
  board.setComponentBudget(required);
  buildScene();

  if (solved) {
    setStatus('Défi réussi : compare le câblage révélé avec ton schéma.', 'ok');
    nextBtn.hidden = idx === LEVELS.length - 1;
    restartBtn.hidden = false;
    setCheckState('ok', true);
  } else {
    setStatus('', '');
    nextBtn.hidden = true;
    restartBtn.hidden = true;
    // Reprendre un schéma en cours : la pastille reflète l'état sans toast.
    checkState = 'count';
    runCheck(board.exportSchematic(), true);
  }
}

/** Recommencer le niveau courant : schéma vidé, boîte refermée, succès retiré
 *  jusqu'à une nouvelle validation. Les récompenses déjà obtenues restent
 *  acquises (acquisition définitive, motivation de maîtrise). */
function restartLevel(): void {
  const level = currentLevel();
  delete progress.schemas[level.id];
  progress.solved = progress.solved.filter((id) => id !== level.id);
  saveProgress();
  setLevel(idx);
  setStatus('Niveau relancé : la boîte est refermée, à toi de rejouer !', '');
}

/** Libellé court de la pastille + message explicatif (toast) par état. */
const CHECK_UI: Record<CheckState, { label: string; toast: string }> = {
  count: {
    label: 'À compléter',
    toast: 'Compte les composants de la boîte et pose-les tous sur la grille : le schéma se vérifie dès qu’il est complet.',
  },
  dangling: {
    label: 'Boucle à fermer',
    toast: 'Ton schéma n’est pas une boucle fermée : une borne n’est reliée à rien. Deux bornes qui se touchent sont déjà reliées.',
  },
  topology: {
    label: 'Branchement à revoir',
    toast: 'Pas encore ça : compare les cheminements du courant (série ou branchements) avec tes observations.',
  },
  ok: { label: 'Bon schéma !', toast: '' },
};

function setCheckState(next: CheckState, silent: boolean): void {
  const changed = next !== checkState;
  checkState = next;
  checkChip.dataset['state'] = next;
  checkLabel.textContent = CHECK_UI[next].label;
  if (!changed || silent) return;
  // Toast uniquement quand l'état *change* : le joueur n'est pas répété
  // à chaque coup de fil alors que rien de nouveau n'est appris. Différé d'un
  // tour de boucle : le message propre au geste (palette épuisée…) passe
  // d'abord, l'explication du schéma — plus utile — a le dernier mot.
  const toast = CHECK_UI[next].toast;
  if (toast) {
    window.setTimeout(() => {
      if (checkState === next) setStatus(toast, 'warn');
    }, 0);
  }
}

/**
 * Vérification automatique : appelée à chaque trait du plan.
 * Tant que les composants de la boîte ne sont pas tous posés, rien n'est
 * invalidé (« incomplet » silencieux) ; dès qu'ils y sont, chaque changement
 * est confronté au comportement observé (validation topologique).
 */
function runCheck(schematic: Schematic, silent = false): void {
  if (solved) return;
  const level = currentLevel();
  const counts = componentCounts(schematic);
  for (const kind of ['battery', 'switch', 'lamp'] as const) {
    if (counts[kind] !== required[kind]) {
      setCheckState('count', silent);
      return;
    }
  }
  const status = validateSchematic(schematic, level);
  if (status === 'ok') {
    solved = true;
    if (!progress.solved.includes(level.id)) progress.solved.push(level.id);
    // Récompenses : union avec celles déjà acquises (un « Recommencer » ne
    // les retire jamais), puis célébration de ce qui vient d'être débloqué.
    const fresh = evaluateRewards(schematic, {
      validated: true,
      aidUsed,
      wireTarget: level.wireTarget,
    });
    const before = progress.rewards[level.id] ?? {};
    progress.rewards[level.id] = mergeRewards(before, fresh);
    saveProgress();
    const gained = [...fresh].filter((k) => !before[k]);
    renderRewardSlots();
    updateRewardCounter();
    if (gained.length > 0) celebrateRewards(gained);
    nextBtn.hidden = idx === LEVELS.length - 1;
    restartBtn.hidden = false;
    setStatus('Bravo, c’est le bon schéma ! La boîte s’ouvre : le câblage apparaît sous le plateau.', 'ok');
    scene?.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]));
    setCheckState('ok', true); // le toast « Bravo » suffit, pas de doublon
    return;
  }
  setCheckState(status === 'count' ? 'count' : status, silent);
}

function showHint(): void {
  const level = currentLevel();
  if (hintsShown >= level.hints.length) return;
  const hint = level.hints[hintsShown]!;
  hintsShown++;
  aidUsed = true;
  hintCountEl.textContent = String(level.hints.length - hintsShown);
  const li = document.createElement('li');
  li.textContent = hint.text;
  hintList.appendChild(li);
  if (hint.reveal === 'wire') {
    const link = level.links[hintsShown - 1] ?? level.links[0];
    if (link) {
      parseTerminal(link[0]!);
      scene?.flashWire(link[0]!, link[1]!);
    }
  } else if (hint.reveal === 'all' && !solved) {
    setStatus('Indice : voici un début de câblage. À toi de finir le schéma !', '');
    scene?.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]));
  }
  if (hintsShown >= level.hints.length) hintBtn.hidden = true;
}

// --- décor ------------------------------------------------------------------

const backdropSelect = $('backdrop-select') as HTMLSelectElement;
for (const name of BACKDROPS) {
  const opt = document.createElement('option');
  opt.value = name;
  opt.textContent = BACKDROP_LABELS[name];
  backdropSelect.appendChild(opt);
}

/** Le thème CSS (couleurs du HUD et du schéma) suit l'ambiance 3D. */
function applyTheme(name: BackdropName): void {
  document.documentElement.dataset['backdrop'] = name;
}

backdropSelect.value = progress.backdrop ?? 'atelier';
applyTheme(backdropSelect.value as BackdropName);
backdropSelect.addEventListener('change', () => {
  const name = backdropSelect.value as BackdropName;
  progress.backdrop = name;
  saveProgress();
  scene?.setBackdrop(name);
  applyTheme(name);
});

// --- fils des boutons ---------------------------------------------------------

$('level-prev').addEventListener('click', () => setLevel(idx - 1));
$('level-next').addEventListener('click', () => setLevel(idx + 1));
hintBtn.addEventListener('click', showHint);
nextBtn.addEventListener('click', () => setLevel(idx + 1));
restartBtn.addEventListener('click', restartLevel);
$('reset-view-btn').addEventListener('click', () => scene?.resetView());
rewardToast.addEventListener('click', hideRewardToast);

// --- repliage téléphone -------------------------------------------------------

/**
 * Bouton qui replie/déplie un panneau (bandeau ou schéma). L'état est persisté
 * comme le reste de la progression, et la 3D se recentre dans la zone libérée.
 */
function wireCollapse(opts: { toggleId: string; panel: HTMLElement; key: keyof UiState; label: string }): void {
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
  btn.addEventListener('click', () => {
    progress.ui[opts.key] = !progress.ui[opts.key];
    saveProgress();
    apply();
    updateViewFocus();
  });
}

wireCollapse({ toggleId: 'hud-top-toggle', panel: $('hud-top'), key: 'topCollapsed', label: 'le bandeau du haut' });
wireCollapse({
  toggleId: 'schema-toggle',
  panel: schemaPanel,
  key: 'schemaCollapsed',
  label: 'le panneau de dessin',
});

setLevel(idx);
