/**
 * Tutoriel : orchestration UI de la fenêtre par pages de notion
 * (contenu : src/tutorial/pages.ts, maquettes 3D : src/tutorial/view3d.ts).
 * Déblocage par la pratique (pages pourvoyeuses), découverte juste-à-temps,
 * fanfare d'acquisition, mode consultation, et bouton « Rejouer le
 * didacticiel » (sessions pilotées par src/ui/opening-ui.ts).
 * Dépendances injectées une fois par `initTutorialUi`.
 */
import { LEVELS } from '../levels';
import { openingActive, TUTORIAL_REPLAY_PAGES } from '../game/opening';
import type { LevelDef } from '../game/types';
import { saveProgress } from '../state/persistence';
import type { Progress } from '../state/persistence';
import { TUTORIAL_PAGES } from '../tutorial/pages';
import type { TutorialPage } from '../tutorial/pages';
import { disposeTutorial3D, mountTutorial3D } from '../tutorial/view3d';
import { openingFeed, startTutorialSession } from './opening-ui';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// --- Dépendances injectées par initTutorialUi --------------------------------
let progress: Progress;
let currentLevel: () => LevelDef;
/** true pendant une session de didacticiel rejouée (état possédé par main.ts). */
let sessionActive: () => boolean;

// --- tutoriel (fenêtre par pages de notion, débloquées par les niveaux) -------

const tutorialModal = $('tutorial-modal');
const tutorialBtn = $('tutorial-btn') as HTMLButtonElement;
const tutorialChips = $('tutorial-chips');
const tutorialPageEl = $('tutorial-page');
const tutorialNote = $('tutorial-note');
const tutorialPrevBtn = $('tutorial-prev') as HTMLButtonElement;
const tutorialNextBtn = $('tutorial-next') as HTMLButtonElement;
let tutorialIdx = 0;
/**
 * Bascule de présentation sur les pages qui proposent deux formes du même
 * circuit (dérivation) : false = forme principale, true = variante « alt ».
 * La scène 3D et la figure basculent toujours ensemble — c'est la leçon.
 */
let tutorialAlt = false;
/**
 * Mode « découverte » : la fenêtre s'est ouverte toute seule au début d'un
 * niveau pourvoyeur jamais achevé. On ne présente alors QUE les pages de ce
 * niveau — un niveau peut pourvoir plusieurs notions d'affilée (l1 en porte
 * trois) ; les autres pages, même déjà débloquées, restent verrouillées le
 * temps de la découverte. Une fermeture suivie d'une réouverture depuis le
 * bouton « Tutoriel » rend la bibliothèque complète (mode consultation).
 */
let tutorialIntro = false;
/**
 * Pages accessibles pendant la découverte (fanfare #06, acquisition) : la
 * trouvaille vaut plusieurs notions d'un coup — la fenêtre les parcourt
 * toutes dans **l'ordre pédagogique annoncé** (celui de la liste, cf.
 * `OPENING_TUTO_PAGES`), les autres pages restent au cadenas comme en
 * découverte ordinaire. L'ordre compte : « Le but du jeu » ouvre la
 * bibliothèque mais clôt la découverte.
 */
let tutorialIntroPages: readonly string[] | null = null;
/** Auto-ouverture unique par session : réouvrir à chaque « Recommencer » serait lourd. */
const tutorialAutoShown = new Set<string>();

const TUTORIAL_LOCK_SVG = '<svg class="ic" aria-hidden="true"><use href="#ic-lock" /></svg>';

function levelNumber(id: string): number {
  return LEVELS.findIndex((l) => l.id === id) + 1;
}

/** Page lisible si elle a été présentée (ouverte en découverte ou poussée par
 *  la réussite de son niveau pourvoyeur) : plus aucune dérogation « niveau
 *  courant » — entrer dans un niveau pourvoyeur ouvre déjà sa première page
 *  inédite, qui se retrouve donc lisible. */
function tutorialViewable(i: number): boolean {
  const p = TUTORIAL_PAGES[i]!;
  // En découverte (ouverture automatique), **seules les pages neuves sont
  // accessibles** : la fenêtre d'acquisition se lit comme une carte unique
  // (ou comme le trio annoncé par la fanfare #06, cf. `tutorialIntroPages`).
  // Les pages déjà présentées (et celles qui viendront) se retrouvent en
  // consultation, par le bouton « Tutoriel » de l'espace de jeu.
  if (tutorialIntro)
    return tutorialIntroPages ? tutorialIntroPages.includes(p.id) : i === tutorialIdx;
  // Consultation : les pages eues, rien de plus. (`i === tutorialIdx` ne fait
  // que déverrouiller la page d'atterrissage quand aucune notion n'est encore
  // eue — le joueur démarre et « But du jeu » s'affiche sans clic préalable.)
  return progress.tutorial.includes(p.id) || i === tutorialIdx;
}

function tutorialNeighbor(from: number, dir: 1 | -1): number {
  if (tutorialIntro && tutorialIntroPages) {
    // Découverte multi-pages : on marche dans l'ordre pédagogique annoncé
    // (celui de la liste de la fanfare), pas dans l'ordre de la bibliothèque —
    // sinon « Le but du jeu » (première page de la bibliothèque, dernière de
    // la découverte) serait inatteignable vers l'avant.
    const order = tutorialIntroPages
      .map((id) => TUTORIAL_PAGES.findIndex((p) => p.id === id))
      .filter((i) => i >= 0);
    const to = order[order.indexOf(from) + dir];
    return to === undefined ? -1 : to;
  }
  for (let i = from + dir; i >= 0 && i < TUTORIAL_PAGES.length; i += dir) {
    if (tutorialViewable(i)) return i;
  }
  return -1;
}

function renderTutorial(): void {
  // La vue 3D de la page précédente rendait dans un canvas qui va être jeté :
  // on libère son contexte WebGL avant de reconstruire.
  disposeTutorial3D();
  // Pastilles d'accès direct ; les notions verrouillées restent visibles, cadenas.
  tutorialChips.replaceChildren();
  TUTORIAL_PAGES.forEach((p, i) => {
    const viewable = tutorialViewable(i);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `tutorial-chip${i === tutorialIdx ? ' active' : ''}${viewable ? '' : ' locked'}`;
    chip.disabled = !viewable;
    chip.innerHTML = viewable ? '' : TUTORIAL_LOCK_SVG;
    const name = document.createElement('span');
    name.textContent = p.notion;
    chip.appendChild(name);
    chip.title = viewable
      ? p.notion
      : tutorialIntro
        ? tutorialIntroPages
          ? 'Les pages de ta découverte sont dans cette fenêtre ; la suite arrive en jouant. Tu les retrouveras toutes avec le bouton « Tutoriel ».'
          : 'Une notion à la fois : tu retrouveras toutes tes pages avec le bouton « Tutoriel ».'
        : `Tu la découvriras en jouant le niveau ${levelNumber(p.levelId)}.`;
    chip.addEventListener('click', () => {
      tutorialIdx = i;
      tutorialAlt = false;
      renderTutorial();
    });
    tutorialChips.appendChild(chip);
  });
  // Contenu de la page courante. Sur les pages qui connaissent deux formes
  // du même circuit, `showing` est le couple (schéma, maquette 3D) de la
  // présentation affichée ; la bascule les emmène toujours ensemble.
  const page = TUTORIAL_PAGES[tutorialIdx]!;
  const showing = tutorialAlt && page.alt ? page.alt : page;
  tutorialPageEl.replaceChildren();
  const h3 = document.createElement('h3');
  h3.textContent = page.notion;
  tutorialPageEl.appendChild(h3);
  for (const text of page.paragraphs) {
    const el = document.createElement('p');
    el.textContent = text;
    tutorialPageEl.appendChild(el);
  }
  if (page.alt) {
    const bar = document.createElement('div');
    bar.className = 'tutorial-altbar';
    const altBtn = document.createElement('button');
    altBtn.type = 'button';
    altBtn.className = 'tutorial-altbtn';
    altBtn.textContent = '⇄ Autre représentation';
    altBtn.setAttribute('aria-pressed', String(tutorialAlt));
    altBtn.title =
      'Le même circuit dans une autre forme : la scène 3D et le schéma changent ensemble. Les deux présentations sont valables.';
    altBtn.addEventListener('click', () => {
      tutorialAlt = !tutorialAlt;
      renderTutorial();
      // Le rendu a recréé le bouton : le clavier garde la main dessus.
      (tutorialPageEl.querySelector('.tutorial-altbtn') as HTMLButtonElement | null)?.focus();
    });
    bar.appendChild(altBtn);
    tutorialPageEl.appendChild(bar);
  }
  // Les deux visuels de la page (maquette 3D + figure) sont posés dans une
  // rangée flex à wrapping : côte à côte sur écran ample (assez de place pour
  // deux bases de 300 px), l'un sous l'autre sur écran étroit. Le concret
  // (volume) se lit d'abord, la mise en relation schématique en regard.
  const visuals = document.createElement('div');
  visuals.className = 'tutorial-visuals';
  tutorialPageEl.appendChild(visuals);
  let fig3d: HTMLElement | null = null;
  if (showing.view3d) {
    fig3d = document.createElement('figure');
    fig3d.className = 'tutorial-fig3d';
    const holder = document.createElement('div');
    holder.className = 'tutorial-fig3d-holder';
    const cap3d = document.createElement('figcaption');
    cap3d.textContent = showing.view3d.caption;
    fig3d.append(holder, cap3d);
    visuals.appendChild(fig3d);
  }
  const figure = document.createElement('figure');
  const box = document.createElement('div');
  box.className = 'tutorial-fig';
  box.innerHTML = showing.figure.svg;
  const cap = document.createElement('figcaption');
  cap.textContent = showing.figure.caption;
  figure.append(box, cap);
  visuals.appendChild(figure);
  if (fig3d && showing.view3d) {
    const holder = fig3d.querySelector('.tutorial-fig3d-holder') as HTMLElement;
    if (!mountTutorial3D(holder, showing.view3d)) fig3d.remove(); // pas de WebGL : le SVG suffit
  }
  // « Rejouer le didacticiel » : les deux pages pilotes (scène 3D, schéma)
  // ouvrent une session autonome — le jeu est suspendu, la séquence se joue
  // sur la base du niveau 1, sa fin rend le jeu où il en était. Jamais pendant
  // le script d'ouverture ni une session déjà en vol (ces pages s'offrent
  // déjà d'elles-mêmes, et on ne niche pas une session dans l'autre).
  const replayKind = TUTORIAL_REPLAY_PAGES[page.id];
  if (replayKind && !openingActive(progress.opening) && !sessionActive()) {
    const bar = document.createElement('div');
    bar.className = 'tutorial-replaybar';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tutorial-replaybtn';
    btn.id = 'tutorial-replay';
    btn.innerHTML =
      '<svg class="ic" aria-hidden="true"><use href="#ic-restart" /></svg>' +
      '<span>Rejouer le didacticiel</span>';
    btn.title =
      replayKind === 'scene'
        ? 'Rejouer la visite guidée de la scène 3D. Ton jeu est mis de côté et reprend où tu l’as laissé.'
        : 'Rejouer la visite guidée du schéma. Ton dessin et ton niveau sont mis de côté et reviennent intacts.';
    btn.addEventListener('click', () => {
      closeTutorial();
      startTutorialSession(replayKind);
    });
    bar.appendChild(btn);
    tutorialPageEl.appendChild(bar);
  }
  // Pied : pagination entre pages lisibles, annonce de la suite verrouillée.
  const prev = tutorialNeighbor(tutorialIdx, -1);
  const next = tutorialNeighbor(tutorialIdx, 1);
  tutorialPrevBtn.disabled = prev < 0;
  // La dernière page n'est pas un cul-de-sac : quand il n'y a plus de vue à
  // défiler, le bouton devient « Fermer » (le laisser grisé piégerait le
  // joueur dans la fenêtre, surtout en ouverture automatique).
  const nextLabel = tutorialNextBtn.querySelector('span');
  const nextIcon = tutorialNextBtn.querySelector('use');
  // onclick (et non addEventListener) : renderTutorial relance sans accumulation.
  tutorialPrevBtn.onclick = () => {
    tutorialIdx = prev;
    tutorialAlt = false;
    renderTutorial();
  };
  if (next < 0) {
    if (nextLabel) nextLabel.textContent = 'Fermer';
    if (nextIcon) nextIcon.setAttribute('href', '#ic-x');
    tutorialNextBtn.disabled = false;
    tutorialNextBtn.onclick = closeTutorial;
  } else {
    if (nextLabel) nextLabel.textContent = 'Suivant';
    if (nextIcon) nextIcon.setAttribute('href', '#ic-right');
    tutorialNextBtn.onclick = () => {
      tutorialIdx = next;
      tutorialAlt = false;
      renderTutorial();
    };
  }
  const lockedAhead = next < 0 && tutorialIdx < TUTORIAL_PAGES.length - 1;
  tutorialNote.textContent = tutorialIntro
    ? `${tutorialIntroPages ? 'Nouvelles notions' : 'Nouvelle notion'} — page ${tutorialIdx + 1}/${TUTORIAL_PAGES.length}. Une fois cette fenêtre fermée, le bouton « Tutoriel » parcourt toutes tes pages débloquées.`
    : lockedAhead
      ? `Page ${tutorialIdx + 1}/${TUTORIAL_PAGES.length} — la suite se découvre en jouant le niveau ${levelNumber(TUTORIAL_PAGES[tutorialIdx + 1]!.levelId)}.`
      : `Page ${tutorialIdx + 1} sur ${TUTORIAL_PAGES.length}.`;
}

/** Écran d'acquisition d'une ou plusieurs notions : la page est rendue sous
 *  une carte de fanfare « Nouvelle page de tutoriel — « La pile » » (ou
 *  « Nouvelles pages de tutoriel » suivie de la **liste en colonne** quand
 *  la fanfare #06 annonce trois pages d'un coup), avec **deux boutons,
 *  « Voir » et « Fermer »** : « Voir » lève le voile et laisse lire la page ;
 *  « Fermer » éteint aussi la fenêtre — la page est déjà tenue pour gagnée
 *  (poussée à l'ouverture, cf. openTutorial), le joueur repart jouer sans
 *  être tenu de lire. Un clic hors des boutons vaut « Voir » ; Entrée/Espace
 *  aussi ; Échap ferme la fenêtre (le raccourci de « Fermer »). La fanfare
 *  attend toujours le joueur, jamais d'elle-même. */
let tutorialSplashTimer = 0;
function clearTutorialSplash(): void {
  window.clearTimeout(tutorialSplashTimer);
  tutorialSplashTimer = 0;
  document.removeEventListener('keydown', splashKeys, true);
  document.removeEventListener('click', splashBackdropClick, true);
  tutorialModal.querySelector('.tutorial-splash')?.remove();
}
/** Entrée/Espace pendant la fanfare : équivalent de « Voir » (capturé avant
 *  les boutons — l'activation native d'un bouton sous le voile ne doit pas
 *  passer devant le voile). Échap, lui, reste la fenêtre qui se ferme
 *  (raccourci de « Fermer », filet de sortie de la découverte). */
function splashKeys(e: KeyboardEvent): void {
  if (!e.isTrusted) return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  e.stopPropagation();
  dismissTutorialSplash();
}
/** Clic **sur la carte** de fanfare : le bouton « Fermer » éteint la fenêtre
 *  tout entière (la notion reste acquise), ailleurs le clic vaut « Voir ».
 *  Seule la **main du joueur** (événement de confiance) compte : un
 *  `.click()` JS — ou toute synthèse de script — aurait volé son annonce. */
function splashCardClick(e: MouseEvent): void {
  if (!e.isTrusted) return;
  if ((e.target as Element | null)?.closest?.('.tutorial-splash-fermer')) {
    closeTutorial(); // emporte la fanfare (clearTutorialSplash) et la fenêtre
    return;
  }
  dismissTutorialSplash();
}
/** Clic **hors de la carte** (le fond sombre autour de la fenêtre) : vaut
 *  « Voir ». Capture : les clics touchant la carte sont rendus là-bas, où le
 *  bouton « Fermer » garde sa parole (la capture verrait le bouton avant lui). */
function splashBackdropClick(e: MouseEvent): void {
  if (!e.isTrusted) return;
  if ((e.target as Element | null)?.closest?.('.tutorial-splash')) return;
  dismissTutorialSplash();
}
function dismissTutorialSplash(): void {
  const splash = tutorialModal.querySelector('.tutorial-splash');
  if (!splash || splash.classList.contains('tutorial-splash--out')) return;
  splash.classList.add('tutorial-splash--out');
  tutorialSplashTimer = window.setTimeout(clearTutorialSplash, 240);
}
function playTutorialSplash(pages: TutorialPage[]): void {
  clearTutorialSplash();
  const multi = pages.length > 1;
  const splash = document.createElement('div');
  splash.className = 'tutorial-splash';
  splash.setAttribute('aria-hidden', 'true');
  const badge = document.createElement('span');
  badge.className = 'tutorial-splash-badge';
  badge.textContent = '📖';
  const line = document.createElement('strong');
  line.textContent = multi ? 'Nouvelles pages de tutoriel' : 'Nouvelle page de tutoriel';
  // Le ou les noms des notions gagnées : la fanfare dit ce qu'on vient d'avoir.
  // En multi (#06), la liste s'empile en colonne, dans l'ordre de lecture.
  let nameBlock: HTMLElement;
  if (multi) {
    const list = document.createElement('div');
    list.className = 'tutorial-splash-list';
    for (const p of pages) {
      const item = document.createElement('span');
      item.className = 'tutorial-splash-page';
      item.textContent = `« ${p.notion} »`;
      list.appendChild(item);
    }
    nameBlock = list;
  } else {
    const name = document.createElement('span');
    name.className = 'tutorial-splash-page';
    name.textContent = `« ${pages[0]!.notion} »`;
    nameBlock = name;
  }
  // Deux sorties explicites : lire maintenant, ou repartir sans lire — la
  // page est déjà gagnée, « Fermer » ne punit personne.
  const actions = document.createElement('div');
  actions.className = 'tutorial-splash-actions';
  const voir = document.createElement('button');
  voir.type = 'button';
  voir.className = 'tutorial-splash-btn tutorial-splash-btn--voir';
  voir.textContent = 'Voir';
  voir.tabIndex = -1; // le clavier a ses raccourcis directs : Entrée = voir
  const fermer = document.createElement('button');
  fermer.type = 'button';
  fermer.className = 'tutorial-splash-btn tutorial-splash-fermer';
  fermer.textContent = 'Fermer';
  fermer.tabIndex = -1; // Échap ferme la fenêtre, le doigt n'a pas à chercher
  actions.append(voir, fermer);
  const hint = document.createElement('span');
  hint.className = 'tutorial-splash-hint';
  hint.textContent = multi
    ? 'tu les retrouveras quand tu veux dans le tutoriel'
    : 'tu la retrouveras quand tu veux dans le tutoriel';
  splash.append(badge, line, nameBlock, actions, hint);
  splash.addEventListener('click', splashCardClick);
  // « Voir » vaut aussi sur le fond sombre, hors de la fenêtre : un clic
  // (de confiance) hors de la carte lève le voile sans rien d'autre.
  document.addEventListener('click', splashBackdropClick, true);
  tutorialModal.querySelector('.modal-tutorial')?.appendChild(splash);
  document.addEventListener('keydown', splashKeys, true);
}

/**
 * Ouvre la fenêtre du tutoriel. En mode consultation (défaut, bouton
 * « Tutoriel »), seules les pages **présentées** sont parcourables : celles
 * tenues pour vues à leur ouverture en découverte, plus celles poussées par
 * la réussite d'un niveau pourvoyeur. En mode découverte (`intro`,
 * auto-ouverture au premier passage sur un niveau pourvoyeur), **seule la
 * page neuve est accessible** : elle est annoncée par l'écran d'acquisition
 * (cf. playTutorialSplash), tout le reste derrière son cadenas. Exception :
 * la fanfare #06 passe `introPages` — trois notions gagnées d'un coup, la
 * fenêtre les parcourt toutes les trois et la fanfare en donne la liste.
 */
function openTutorial(pageId?: string, intro = false, introPages?: readonly string[]): void {
  tutorialIntro = intro;
  tutorialIntroPages = intro && introPages ? [...introPages] : null;
  tutorialAlt = false;
  let splashPages: TutorialPage[] | null = null;
  const wanted = pageId ? TUTORIAL_PAGES.findIndex((p) => p.id === pageId) : -1;
  if (wanted >= 0) {
    tutorialIdx = wanted;
    // Les pages se déverrouillent au fil de l'eau (§ 4.2) : ouvrir une page
    // neuve en découverte la tient pour « vue » — la consultation la
    // retrouve sans attendre que le niveau soit gagné.
    const opened = TUTORIAL_PAGES[tutorialIdx]!;
    const freshIds = intro
      ? (introPages ?? [opened.id]).filter((id) => !progress.tutorial.includes(id))
      : [];
    if (freshIds.length) {
      for (const id of freshIds) progress.tutorial.push(id);
      saveProgress(progress);
      splashPages = (introPages ?? [opened.id])
        .map((id) => TUTORIAL_PAGES.find((p) => p.id === id))
        .filter((p): p is TutorialPage => !!p);
    }
  } else {
    // Par défaut : la dernière page débloquée (la plus récente des notions vues).
    let last = 0;
    TUTORIAL_PAGES.forEach((p, i) => {
      if (progress.tutorial.includes(p.id)) last = i;
    });
    tutorialIdx = last;
  }
  renderTutorial();
  tutorialModal.classList.add('open');
  tutorialModal.setAttribute('aria-hidden', 'false');
  // Acquisition d'une ou plusieurs notions : un écran de fanfare l'annonce
  // avant la page. « prefers-reduced-motion » : pas de fanfare, la page
  // arrive directement.
  if (splashPages && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    playTutorialSplash(splashPages);
  } else {
    clearTutorialSplash();
  }
  ($('tutorial-close') as HTMLButtonElement).focus();
}

function closeTutorial(): void {
  if (!tutorialModal.classList.contains('open')) return;
  clearTutorialSplash(); // une fanfare non jouée ne suit pas la fenêtre fermée
  tutorialModal.classList.remove('open');
  tutorialModal.setAttribute('aria-hidden', 'true');
  disposeTutorial3D(); // le canvas est masqué : inutile de continuer à rendre
  tutorialBtn.focus();
  // Le script d'ouverture enchaîne sur l'étape suivante (les événements hors
  // séquence sont ignorés par la machine, cf. src/game/opening.ts).
  openingFeed('tutorial-closed');
}

/** Au début d'un niveau pourvoyeur jamais achevé : ses pages s'ouvrent d'elles-mêmes. */
function maybeAutoOpenTutorial(): void {
  // La première page **encore jamais vue** du niveau (elles se déverrouillent
  // une à la fois : rejouer le niveau après une ouverture partielle poursuit la
  // découverte là où elle s'est arrêtée).
  const page = TUTORIAL_PAGES.find(
    (p) => p.levelId === currentLevel().id && !progress.tutorial.includes(p.id),
  );
  if (!page) return;
  if (tutorialAutoShown.has(page.id)) return;
  tutorialAutoShown.add(page.id);
  openTutorial(page.id, true);
}

/** Dépendances du tutoriel, injectées une fois par main.ts. */
export interface TutorialUiDeps {
  progress: Progress;
  currentLevel: () => LevelDef;
  sessionActive: () => boolean;
}

/** Injecte les dépendances et arme la fenêtre (une fois, au démarrage). */
export function initTutorialUi(deps: TutorialUiDeps): void {
  progress = deps.progress;
  currentLevel = deps.currentLevel;
  sessionActive = deps.sessionActive;
  tutorialBtn.addEventListener('click', () => openTutorial());
  $('tutorial-close').addEventListener('click', closeTutorial);
  tutorialModal.addEventListener('click', (e) => {
    // En découverte guidée, clic dehors = RIEN : la leçon en cours ne s'efface
    // pas d'un effleurement (boutons « Fermer »/« Suivant » et barre d'échap
    // restent les seules sorties, comme la page l'annonce).
    if (e.target === tutorialModal && !tutorialIntro) closeTutorial();
  });
  tutorialModal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || !tutorialModal.classList.contains('open')) return;
    const focusables = tutorialModal.querySelectorAll<HTMLElement>('button:not(:disabled)');
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (!tutorialModal.contains(active)) {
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

/** La fenêtre du tutoriel est-elle ouverte ? */
export function tutorialModalOpen(): boolean {
  return tutorialModal.classList.contains('open');
}

/** Reset complet : l'auto-ouverture de session repartera de zéro. */
export function clearTutorialAutoShown(): void {
  tutorialAutoShown.clear();
}

export { closeTutorial, levelNumber, maybeAutoOpenTutorial, openTutorial };
