/**
 * Incendie de la pile (logique pure : src/game/fire.ts) : jauge de chauffe,
 * avertisseur de court-circuit et feu absorbant. L'horloge est portée par
 * requestAnimationFrame tant que ça chauffe ; le pas de temps est plafonné :
 * un onglet laissé en arrière-plan ne doit offrir ni incendie gratuit ni
 * immunité au retour. Dépendances injectées une fois par `initFireUi`.
 */
import type { AchievementContext } from '../game/achievements';
import type { Board } from '../game/board';
import { burnRatio, initialBurn, isHeating, stepBurn } from '../game/fire';
import type { BurnState } from '../game/fire';
import { wireLength } from '../game/rewards';
import type { SimResult } from '../game/solver';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// Références DOM locales (instances uniques partagées avec main.ts).
const warningEl = $('warning');
const warningText = $('warning-text');
const burnGauge = $('burn-gauge');
const burnGaugeFill = $('burn-gauge-fill');
const burnGaugeLabel = $('burn-gauge-label');
const fireOverlay = $('fire-overlay');
const hintBtn = $('hint-btn') as HTMLButtonElement;
const restartBtn = $('restart-level-btn') as HTMLButtonElement;

// --- Dépendances injectées par initFireUi ------------------------------------
let board: Board;
let checkAchievements: (
  extra?: Partial<AchievementContext>,
  when?: 'now' | 'hold',
) => string[];
let setStatus: (text: string, cls: 'ok' | 'warn' | '') => void;
let andList: (names: string[]) => string;

/** Jauge d'incendie de la pile. L'horloge est portée par requestAnimationFrame
 *  tant que ça chauffe ; `shortNow` est l'état du court-circuit lu à chaque
 *  refresh de la simulation. */
let burn: BurnState = initialBurn();
let shortNow = false;
let burnRaf = 0;
let burnLast = 0;

/** Jauge et avertisseur à l'état courant de la chauffe. */
function renderBurnUi(): void {
  if (burn.burning) {
    burnGauge.hidden = true; // l'incendie lui-même est plus parlant que la jauge
    return;
  }
  const active = shortNow || isHeating(burn);
  burnGauge.hidden = !active;
  if (!active) return;
  burnGaugeFill.style.width = `${Math.round(100 * (1 - burnRatio(burn)))}%`;
  burnGaugeLabel.textContent = shortNow
    ? `Départ de feu dans ${Math.max(1, Math.ceil(burn.timeLeft))} s — coupe le courant !`
    : 'La pile refroidit…';
}

/**
 * Horloge de la jauge : elle tourne tant que le court-circuit dure ou que la
 * pile est encore chaude, et s'arrête quand tout est rentré dans l'ordre.
 */
function syncFireClock(): void {
  if (burnRaf) {
    cancelAnimationFrame(burnRaf);
    burnRaf = 0;
  }
  if (burn.burning || (!shortNow && !isHeating(burn))) {
    renderBurnUi();
    return;
  }
  burnLast = performance.now();
  const tick = (now: number): void => {
    const dt = Math.min(0.25, Math.max(0, (now - burnLast) / 1000));
    burnLast = now;
    const step = stepBurn(burn, shortNow, dt);
    burn = step.state;
    if (step.ignited) onFireTaken();
    renderBurnUi();
    if (!burn.burning && (shortNow || isHeating(burn))) burnRaf = requestAnimationFrame(tick);
    else burnRaf = 0;
  };
  burnRaf = requestAnimationFrame(tick);
}

/**
 * Le feu a pris : état bloquant, le plus pédagogique du jeu. Le plan est
 * verrouillé, les indices sont morts, les flammes envahissent la zone de
 * schéma — seule issue « Recommencer » (ou changer de niveau par le bandeau).
 */
function onFireTaken(): void {
  document.documentElement.dataset['fire'] = 'on';
  fireOverlay.hidden = false;
  board.setLocked(true);
  warningEl.hidden = false;
  warningText.textContent =
    'Ça prend feu ! À force de laisser le court-circuit débiter la pile sans lampe pour freiner le courant, fils et isolant ont pris feu : plus rien n’est récupérable.';
  hintBtn.disabled = true;
  restartBtn.hidden = false;
  const gained = checkAchievements({ fireCurrent: true }, 'now');
  if (gained.length) warningText.textContent += ` Accomplissement : ${andList(gained)} !`;
  setStatus('Incendie ! Seule issue : recommencer le niveau, ou en changer.', 'warn');
}

/** Niveau neuf = pile froide : jauge pleine, feu éteint, plan déverrouillé. */
export function clearFire(): void {
  if (burnRaf) {
    cancelAnimationFrame(burnRaf);
    burnRaf = 0;
  }
  burn = initialBurn();
  shortNow = false;
  delete document.documentElement.dataset['fire'];
  fireOverlay.hidden = true;
  board.setLocked(false);
  hintBtn.disabled = false;
  warningEl.hidden = true;
  renderBurnUi();
}

/** Met le feu à l'heure d'un résultat de simulation : avertisseur de
 *  court-circuit, accomplissements « Diabolique »/« Radiateur » à l'apparition
 *  du défaut, puis horloge de la jauge. */
export function updateFireFromResult(result: SimResult): void {
  // Seul un vrai court-circuit (I(pile) > 1 A) déclenche cet avertisseur —
  // textuel, pour ne pas prêter à confusion avec un composant de la boîte.
  const shortWas = shortNow;
  shortNow = result.shortCircuit;
  if (!burn.burning) {
    warningEl.hidden = !shortNow;
    if (shortNow) {
      warningText.textContent =
        'Court-circuit ! Le courant part du + au − sans rencontrer de lampe : il devient énorme, la tension de la pile s’effondre et tes lampes s’éteignent. La pile et l’interrupteur traversés par ce courant rougissent : ils chauffent, c’est ce qui déclenche les départs de feu. Rouvre un interrupteur ou dévisse une lampe pour faire disparaître.';
    }
  }
  // Diabolique et Radiateur se jouent maintenant : instantané du court-circuit
  // (longueur des fils comprise), à la seule apparition du défaut — pas à
  // chaque frame de la chauffe.
  if (shortNow && !shortWas) {
    checkAchievements({ shortCurrent: true, wireLength: wireLength(board.exportSchematic()) });
  }
  syncFireClock();
}

/** L'incendie est-il pris (état bloquant) ? */
export function isBurning(): boolean {
  return burn.burning;
}

/** État de la jauge pour les hooks de test E2E. */
export function fireDebugState(): { timeLeft: number; burning: boolean; short: boolean } {
  return { timeLeft: burn.timeLeft, burning: burn.burning, short: shortNow };
}

/** Force l'incendie (hook E2E). */
export function forceFire(): void {
  if (burn.burning) return;
  burn = { timeLeft: 0, burning: true };
  onFireTaken();
}

/** Dépendances du feu, injectées une fois par main.ts. */
export interface FireUiDeps {
  board: Board;
  checkAchievements: (
    extra?: Partial<AchievementContext>,
    when?: 'now' | 'hold',
  ) => string[];
  setStatus: (text: string, cls: 'ok' | 'warn' | '') => void;
  andList: (names: string[]) => string;
}

/** Injecte les dépendances (une fois, au démarrage). */
export function initFireUi(deps: FireUiDeps): void {
  board = deps.board;
  checkAchievements = deps.checkAchievements;
  setStatus = deps.setStatus;
  andList = deps.andList;
}
