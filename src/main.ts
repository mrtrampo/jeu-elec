import './style.css';
import { LEVELS } from './levels';
import { Board } from './game/board';
import { createScene3D } from './game/scene3d';
import type { Scene3D } from './game/scene3d';
import { BACKDROPS, BACKDROP_LABELS, type BackdropName } from './game/backdrops';
import { simulate } from './game/solver';
import { initialSimState, parseTerminal } from './game/types';
import type { SimState } from './game/types';
import type { Schematic } from './game/graph';
import { validateSchematic } from './game/validate';

interface Progress {
  level: number;
  solved: string[];
  schemas: Record<string, Schematic>;
  backdrop?: BackdropName;
}

const STORAGE_KEY = 'jeu-sacha.v1';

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
      };
    }
  } catch {
    // Progression corrompue : on repart de zéro.
  }
  return { level: 0, solved: [], schemas: {}, backdrop: 'atelier' };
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
const validateBtn = $('validate-btn') as HTMLButtonElement;
const schemaPanel = $('schema-panel');

let idx = Math.min(Math.max(progress.level, 0), LEVELS.length - 1);
let scene: Scene3D | null = null;
let simState: SimState = { closed: {}, present: {} };
let hintsShown = 0;
let solved = false;
let messageTimer = 0;

const board = new Board(
  $('board') as unknown as SVGSVGElement,
  { edit: $('tools-edit'), palette: $('tools-palette') },
  {
    onChange: () => {
      progress.schemas[currentLevel().id] = board.exportSchematic();
      saveProgress();
      setStatus('', '');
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
      if (!solved) setStatus('Continue à observer : quand ton schéma est prêt, clique « Vérifier le schéma ».', '');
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

function setLevel(next: number): void {
  idx = Math.min(Math.max(next, 0), LEVELS.length - 1);
  progress.level = idx;
  saveProgress();

  const level = currentLevel();
  solved = progress.solved.includes(level.id);
  hintsShown = 0;
  titleEl.textContent = `${idx + 1}/${LEVELS.length} — ${level.title}`;
  promptEl.textContent = level.prompt;
  hintList.replaceChildren();
  hintCountEl.textContent = String(level.hints.length);
  hintBtn.hidden = false;
  validateBtn.hidden = solved;
  ($('level-prev') as HTMLButtonElement).disabled = idx === 0;
  ($('level-next') as HTMLButtonElement).disabled = idx === LEVELS.length - 1;

  simState = initialSimState(level);
  board.load(progress.schemas[level.id] ?? null);
  // La palette est limitée aux composants réellement présents dans la boîte.
  const budget: Partial<Record<'battery' | 'lamp' | 'switch', number>> = {};
  for (const c of level.components) budget[c.kind] = (budget[c.kind] ?? 0) + 1;
  board.setComponentBudget(budget);
  buildScene();

  if (solved) {
    setStatus('Défi réussi : compare le câblage révélé avec ton schéma.', 'ok');
    nextBtn.hidden = idx === LEVELS.length - 1;
    restartBtn.hidden = false;
  } else {
    setStatus('', '');
    nextBtn.hidden = true;
    restartBtn.hidden = true;
  }
}

/** Recommencer le niveau courant : schema vidé, boîte refermée, succes retiré
 *  jusqu'à une nouvelle validation. */
function restartLevel(): void {
  const level = currentLevel();
  delete progress.schemas[level.id];
  progress.solved = progress.solved.filter((id) => id !== level.id);
  saveProgress();
  setLevel(idx);
  setStatus('Niveau relancé : la boîte est refermée, à toi de rejouer !', '');
}

function validate(): void {
  if (solved) return;
  const level = currentLevel();
  const schematic = board.exportSchematic();
  if (schematic.components.length === 0) {
    setStatus('Trace d’abord un schéma : pose une pile, des lampes, puis relie-les.', 'warn');
    return;
  }
  const status = validateSchematic(schematic, level);
  if (status === 'ok') {
    solved = true;
    if (!progress.solved.includes(level.id)) progress.solved.push(level.id);
    saveProgress();
    validateBtn.hidden = true;
    nextBtn.hidden = idx === LEVELS.length - 1;
    restartBtn.hidden = false;
    setStatus('Bravo, c’est le bon schéma ! La boîte s’ouvre : le câblage apparaît sous le plateau.', 'ok');
    scene?.revealWires(level.links.map(([a, b]) => [a, b] as [string, string]));
    return;
  }
  if (status === 'count') {
    setStatus('Les composants ne correspondent pas : compte les piles, interrupteurs et lampes de la boîte.', 'warn');
  } else if (status === 'dangling') {
    setStatus('Ton schéma n’est pas une boucle fermée : une borne n’est reliée à rien. Deux bornes qui se touchent sont déjà reliées.', 'warn');
  } else {
    setStatus('Pas encore ça : compare les cheminements du courant (série ou branchements) avec tes observations.', 'warn');
  }
  window.clearTimeout(messageTimer);
}

function showHint(): void {
  const level = currentLevel();
  if (hintsShown >= level.hints.length) return;
  const hint = level.hints[hintsShown]!;
  hintsShown++;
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
validateBtn.addEventListener('click', validate);
hintBtn.addEventListener('click', showHint);
nextBtn.addEventListener('click', () => setLevel(idx + 1));
restartBtn.addEventListener('click', restartLevel);
$('reset-view-btn').addEventListener('click', () => scene?.resetView());

setLevel(idx);
