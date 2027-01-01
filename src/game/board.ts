import type { ComponentKind } from './types';
import { componentTerminals, ptKey, samePoint, wireUnitSegments } from './graph';
import type { PlacedComponent, Point, Schematic, Wire } from './graph';
import { renderToolThumb } from './thumbs';
import { UnionFind } from './unionfind';

// ---------------------------------------------------------------------------
// Éditeur de schéma (SVG). Outils : poser un composant, tracer un fil
// (sans jamais le faire passer sur un fil ou un symbole existants), gomme
// avec surbrillance de la cible, et sélection pour déplacer un composant.
// Deux bornes posées sur la même case sont considérées comme reliées.
// Un fil ne peut jamais relier deux points déjà reliés par des fils
// (jamais deux fils l'un sur l'autre). Un symbole posé sur un fil le
// remplace ; faire mine de poser un symbole sur un symbole identique le
// saisit (le geste en cours le déplace, « Suppr » l'efface) ; au
// déplacement comme à la rotation, si les fils ne peuvent pas tous suivre
// sans chevaucher, le geste est refusé et rien ne bouge.
// ---------------------------------------------------------------------------

const COLS = 10;
const ROWS = 7;
const CELL = 44;
const MARGIN = 30;
const WIDTH = MARGIN * 2 + (COLS - 1) * CELL;
const HEIGHT = MARGIN * 2 + (ROWS - 1) * CELL;
/** L'espace de routage déborde d'un cran autour de la grille. */
const RING = 1;

export type Tool = ComponentKind | 'wire' | 'erase' | 'select';

/** Composants à poser depuis la palette (quantités limitées par niveau).
 *  L'ordre est canonique : pile, interrupteurs, lampes. L'outil Fil rejoint la
 *  palette juste après (quantité infinie, construit à part). */
const PALETTE_TOOLS: Array<{ tool: ComponentKind; label: string; hint: string }> = [
  { tool: 'battery', label: 'Pile', hint: 'Poser une pile' },
  { tool: 'switch', label: 'Interrupteur', hint: 'Poser un interrupteur' },
  { tool: 'lamp', label: 'Lampe', hint: 'Poser une lampe' },
];

/**
 * Invitation du didacticiel schéma : un avant-projet **non modifiable** qui
 * flotte sur la grille. `components` = symboles fantais en pointillés gris
 * doré (l'empreinte à reproduire) ; `wires` = segments à tracer, même
 * fantôme pointillé que les symboles (le « fil jumeau » jaune animé de
 * l'accompagnement est un autre mécanisme, `.suggested-wire` seul) ;
 * `rings` = anneaux sur des points précis (borne à cliquer, case d'arrivée
 * d'un déplacement…). Purement décoratif : rien de tout cela ne se connecte,
 * ne se dessine sous le curseur ni ne se valide.
 */
export interface GoldTrace {
  components?: PlacedComponent[];
  wires?: [Point, Point][];
  rings?: Point[];
}

interface Options {
  onChange(s: Schematic): void;
  onMessage?(msg: string): void;
  /** Informé du changement d'outil (panneau qui se replie, HUD…). */
  onToolChange?(tool: string): void;
  /**
   * Geste sur le plan (machine du didacticiel, coach.ts) : `kind` qualifie
   * l'action, `detail` porte ce que le geste a touché — ce qu'a saisi la
   * gomme, l'élément sélectionné ou déplacé (avec son id et son genre), la
   * case d'arrivée d'un déplacement, l'orientation après une rotation.
   */
  onAction?(
    action: 'place' | 'erase' | 'wire' | 'select' | 'move' | 'rotate-piece' | 'clear',
    detail?: {
      erased?: 'component' | 'wire';
      subject?: 'lamp' | 'battery' | 'switch' | 'wire';
      id?: string;
      x?: number;
      y?: number;
      rot?: number;
    },
  ): void;
  /** Rotation effectuée (bouton « Tourner », flèches ou r) : compteur Twister. */
  onRotate?(): void;
}

interface Hover {
  kind: 'component' | 'wire';
  /** id du composant, ou index du segment de fil */
  ref: string | number;
}

export class Board {
  private svg: SVGSVGElement;
  private opts: Options;
  private tool: Tool = 'battery';
  private rot: 0 | 1 | 2 | 3 = 0;
  private components: PlacedComponent[] = [];
  private wires: Wire[] = [];
  private nextIds: Record<ComponentKind, number> = { battery: 1, lamp: 1, switch: 1 };

  private selId: string | null = null;
  private hover: Hover | null = null;
  private wireStart: Point | null = null;
  private suggestedWire: [Point, Point] | null = null;
  /** Invité du didacticiel schéma (#10, #13) : symboles en pointillés dorés,
   *  fils à tracer et anneaux sur les bornes concernées (voir showGoldTrace). */
  private goldTrace: GoldTrace | null = null;
  private cursor: Point | null = null;
  /** Run de fils sélectionné par l'outil Sélection (indices des segments). */
  private selWire: number[] | null = null;
  /** Élément en cours de glissement (outil Sélection, bouton maintenu). */
  private dragId: string | null = null;
  private dragWire = false;
  /** La sélection visait déjà cet élément au moment de l'appui (second clic). */
  private wasSelOnPress = false;
  /** Nombre autorisé de chaque sorte de composant (niveau courant). */
  private budget: Partial<Record<ComponentKind, number>> = {};
  private budgetSet = false;
  /** Verrou d'incendie : plus aucun geste n'est accepté sur le plan (l'état
   *  bloquant du jeu n'offre que « Recommencer » ou changer de niveau). */
  private locked = false;
  private paletteBtns = new Map<
    string,
    { btn: HTMLButtonElement; badge: HTMLSpanElement | null; sym: HTMLElement; infinite?: boolean }
  >();

  private gGrid!: SVGGElement;
  private gGold!: SVGGElement;
  private gWires!: SVGGElement;
  private gComps!: SVGGElement;
  private gOverlay!: SVGGElement;
  private buttons = new Map<Tool, HTMLButtonElement>();
  /** Boutons d'action de la rangée d'édition (non outils) : « Tourner »,
   *  « Tout effacer » — désignés par le didacticiel pour la surbrillance. */
  private actionBtns = new Map<'rotate' | 'clear', HTMLButtonElement>();

  constructor(
    svg: SVGSVGElement,
    toolbars: { edit: HTMLElement; palette: HTMLElement },
    opts: Options,
  ) {
    this.svg = svg;
    this.opts = opts;
    // Taille fixe en pixels CSS : si le SVG « portait » la hauteur de la
    // colonne, chaque redimensionnement déclencherait le ResizeObserver
    // suivant (→ boucle infinie qui rend la page inactive, surtout en HiDPI).
    svg.classList.add('fixed');
    svg.setAttribute('width', String(WIDTH));
    svg.setAttribute('height', String(HEIGHT));
    svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
    for (const [name, cls] of [
      ['grid', 'g-grid'],
      ['gold', 'g-gold'],
      ['wires', 'g-wires'],
      ['comps', 'g-comps'],
      ['overlay', 'g-overlay'],
    ] as const) {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', cls);
      svg.appendChild(g);
      if (name === 'grid') this.gGrid = g;
      if (name === 'gold') this.gGold = g;
      if (name === 'wires') this.gWires = g;
      if (name === 'comps') this.gComps = g;
      if (name === 'overlay') this.gOverlay = g;
    }
    this.drawGrid();
    this.buildToolbars(toolbars);
    this.bindEvents();
    this.render();
  }

  // --- API publique ---------------------------------------------------------

  /**
   * Verrouille (ou déverrouille) toute interaction sur le plan : les gestes,
   * les outils et le clavier sont ignorés tant que le verrou est posé.
   */
  setLocked(locked: boolean): void {
    this.locked = locked;
    if (locked) this.svg.dataset['locked'] = 'true';
    else delete this.svg.dataset['locked'];
  }

  /**
   * « Fil jumeau » : un fil **suggestion** tiré en pointillés animés entre
   * deux cases, pour l'élève bloqué (bouton « Indices » ou carte
   * d'accompagnement de main.ts). Ce n'est pas un fil du schéma : rien ne
   * valide et rien n'empêche, l'élève doit le reproduire lui-même. `null`
   * l'efface ; il s'efface aussi à chaque chargement de niveau.
   */
  showSuggestedWire(link: [Point, Point] | null): void {
    this.suggestedWire = link ? [{ ...link[0] }, { ...link[1] }] : null;
    this.render();
  }

  /** L'invitation dorée du didacticiel (voir GoldTrace) ; `null` la range. */
  showGoldTrace(trace: GoldTrace | null): void {
    this.goldTrace = trace;
    this.render();
  }

  /** État actuel de la trace dorée (debug E2E). */
  getGoldTrace(): GoldTrace | null {
    return this.goldTrace;
  }

  /**
   * Recalcule la trace dorée à partir des composants déjà posés par le joueur.
   * Chaque composant cible est remplacé par le composant du joueur de même
   * kind (s'il existe), en tenant compte de la **position ET de la rotation**.
   * Les extrémités de fils sont recalculées depuis les bornes réelles des
   * composants posés. Il n'y a pas de « bonne » position imposée.
   */
  private adaptGoldTrace(gold: GoldTrace): GoldTrace {
    const playerComps = this.components;
    // Pour chaque composant cible présent chez le joueur, précalcule la
    // correspondance entre les bornes cible et les bornes joueur.
    // Map : id composant cible → { targetA, targetB, playerA, playerB }
    const terminalMap = new Map<string, { ta: Point; tb: Point; pa: Point; pb: Point }>();
    for (const gc of gold.components ?? []) {
      const pc = playerComps.find((p) => p.kind === gc.kind);
      if (!pc) continue;
      const gt = componentTerminals(gc);
      const pt = componentTerminals(pc);
      terminalMap.set(gc.id, { ta: gt.a, tb: gt.b, pa: pt.a, pb: pt.b });
    }
    // Transforme un point d'extrémité de fil : s'il correspond à une borne
    // d'un composant cible présent chez le joueur, le remplace par la borne
    // correspondante du composant joueur.
    const adaptPoint = (p: Point): Point => {
      for (const gc of gold.components ?? []) {
        const map = terminalMap.get(gc.id);
        if (!map) continue;
        if (samePoint(p, map.ta)) return map.pa;
        if (samePoint(p, map.tb)) return map.pb;
      }
      return p;
    };
    // Composants : replaced par la position ET la rotation du joueur.
    const components = (gold.components ?? []).map((gc) => {
      const pc = playerComps.find((p) => p.kind === gc.kind);
      if (!pc) return gc;
      return { ...gc, x: pc.x, y: pc.y, rot: pc.rot };
    });
    // Fils : extrémités recalculées depuis les bornes réelles.
    const wires = (gold.wires ?? []).map(
      ([a, b]) => [adaptPoint(a), adaptPoint(b)] as [Point, Point],
    );
    return { components, wires, rings: gold.rings ?? [] };
  }

  /** Bouton de la réserve ou de la rangée d'édition pour un outil (surbrillance
   *  du didacticiel : on éclaire le bouton précis que la consigne désigne). */
  toolButton(tool: Tool): HTMLButtonElement | null {
    return this.buttons.get(tool) ?? null;
  }

  /** Bouton d'action « Tourner » ou « Tout effacer » (même usage). */
  actionButton(which: 'rotate' | 'clear'): HTMLButtonElement | null {
    return this.actionBtns.get(which) ?? null;
  }

  exportSchematic(): Schematic {
    return {
      components: this.components.map((c) => ({ ...c })),
      wires: this.wires.map((w) => ({ a: { ...w.a }, b: { ...w.b } })),
    };
  }

  /**
   * Cadre de ce qui est réellement posé — symboles et fils — en unités du
   * viewBox, hors d'eau comprise : sert à recadrer le cliché du schéma (fenêtre
   * de résultat) sur le circuit dessiné, où qu'il soit sur le plan.
   * `null` si le plan est vide.
   */
  contentBounds(pad = 16): { x: number; y: number; w: number; h: number } | null {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const grow = (x: number, y: number): void => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    };
    for (const w of this.wires) {
      const [ax, ay] = this.px(w.a);
      const [bx, by] = this.px(w.b);
      grow(ax, ay);
      grow(bx, by);
    }
    for (const c of this.components) {
      // Le symbole occupe ±1 case dans le sens de sa longueur, ±une demi-case
      // en travers (bornes comprises).
      const [cx, cy] = this.px({ x: c.x, y: c.y });
      const along = c.rot % 2 === 0 ? CELL : CELL / 2;
      const across = c.rot % 2 === 0 ? CELL / 2 : CELL;
      grow(cx - along, cy - across);
      grow(cx + along, cy + across);
    }
    if (minX === Infinity) return null;
    return {
      x: minX - pad,
      y: minY - pad,
      w: maxX - minX + 2 * pad,
      h: maxY - minY + 2 * pad,
    };
  }

  load(s: Schematic | null): void {
    this.components = s ? s.components.map((c) => ({ ...c })) : [];
    this.wires = s ? s.wires.map((w) => ({ a: { ...w.a }, b: { ...w.b } })) : [];
    this.selId = null;
    this.selWire = null;
    this.hover = null;
    this.wireStart = null;
    this.suggestedWire = null;
    this.goldTrace = null;
    // À chaque début de niveau, la sélection repart des réglages par défaut :
    // la pile est prise dans la réserve, prête à être posée, symbole non
    // tourné. (setTool doit rester après la vidange des sélections ci-dessus ;
    // applyTool : le rechargement d'un niveau déverrouillé doit fonctionner
    // même si le plan est encore verrouillé, l'appelant déverrouille autour.)
    this.rot = 0;
    this.syncPaletteOrientation();
    this.applyTool('battery');
    for (const c of this.components) {
      this.nextIds[c.kind] = Math.max(this.nextIds[c.kind], this.maxIdOf(c.kind) + 1);
    }
    this.render();
  }

  private maxIdOf(kind: ComponentKind): number {
    let max = 0;
    for (const c of this.components) {
      if (c.kind !== kind) continue;
      const m = /(\d+)$/.exec(c.id);
      if (m) max = Math.max(max, Number(m[1]));
    }
    return max;
  }

  // --- barre d'outils --------------------------------------------------------

  /** Vignettes 3D des outils, rendues une seule fois (null = échec WebGL). */
  private static thumbs = new Map<string, string | null>();
  private static thumbFor(kind: string): string | null {
    if (!Board.thumbs.has(kind)) Board.thumbs.set(kind, renderToolThumb(kind));
    return Board.thumbs.get(kind) ?? null;
  }

  /** Vignette du symbole CEI, posée à côté de la vignette 3D. */
  private static symThumb(kind: string): string {
    const inner =
      kind === 'battery'
        ? // CEI 60617 : un seul élément — grand trait fin (borne +),
          // petit trait épais (borne −).
          '<line x1="23" y1="13" x2="23" y2="51"/>' +
          '<line x1="37" y1="24" x2="37" y2="40" stroke-width="9" stroke-linecap="butt"/>' +
          '<line x1="2" y1="32" x2="23" y2="32"/><line x1="37" y1="32" x2="58" y2="32"/>'
        : kind === 'lamp'
          ? '<circle cx="30" cy="32" r="12"/><line x1="21.5" y1="23.5" x2="38.5" y2="40.5"/>' +
            '<line x1="38.5" y1="23.5" x2="21.5" y2="40.5"/>' +
            '<line x1="2" y1="32" x2="18" y2="32"/><line x1="42" y1="32" x2="58" y2="32"/>'
          : kind === 'switch'
            ? '<circle cx="18" cy="32" r="2.4"/><circle cx="44" cy="32" r="2.4"/>' +
              '<line x1="18" y1="32" x2="41" y2="19"/><line x1="2" y1="32" x2="18" y2="32"/>' +
              '<line x1="44" y1="32" x2="58" y2="32"/>'
            : '<line x1="4" y1="44" x2="26" y2="26"/><line x1="26" y1="26" x2="54" y2="40"/>';
    return (
      '<svg width="100%" height="100%" viewBox="0 0 60 64" aria-hidden="true" class="cei">' +
      inner +
      '</svg>'
    );
  }

  private toolBtn(opts: {
    cls?: string;
    thumb?: string | null;
    sym?: string;
    label: string;
    title: string;
    onClick: () => void;
  }): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `tool-btn${opts.cls ? ` ${opts.cls}` : ''}`;
    btn.title = opts.title;
    const icons = document.createElement('span');
    icons.className = 'tool-icons';
    if (opts.thumb) {
      const icon = document.createElement('span');
      icon.className = 'tool-icon';
      const img = document.createElement('img');
      img.src = opts.thumb;
      img.alt = '';
      icon.appendChild(img);
      icons.appendChild(icon);
    }
    if (opts.sym) {
      const sym = document.createElement('span');
      sym.className = 'tool-icon tool-icon--symbol';
      sym.innerHTML = opts.sym;
      icons.appendChild(sym);
    }
    const label = document.createElement('span');
    label.className = 'tool-label';
    label.textContent = opts.label;
    btn.append(icons, label);
    btn.addEventListener('click', opts.onClick);
    return btn;
  }

  /** Deux rangées d'outils : édition (au-dessus du plan) et palette (au-dessous). */
  private buildToolbars(toolbars: { edit: HTMLElement; palette: HTMLElement }): void {
    toolbars.palette.replaceChildren();
    toolbars.edit.replaceChildren();
    // Palette de pose : un seul grand symbole CEI par bouton, lisible d'un coup
    // d'œil (les quantités sont limitées par niveau, d'où la pastille).
    for (const { tool, label, hint } of PALETTE_TOOLS) {
      const btn = this.toolBtn({
        cls: 'tool-place',
        sym: Board.symThumb(tool),
        label,
        title: hint,
        onClick: () => this.setTool(tool),
      });
      toolbars.palette.appendChild(btn);
      this.buttons.set(tool, btn);
      // Pastille du nombre restant à poser pour le niveau courant.
      const badge = document.createElement('span');
      badge.className = 'tool-badge';
      badge.hidden = true;
      btn.appendChild(badge);
      const sym = btn.querySelector('.tool-icon--symbol');
      if (!sym) throw new Error('vignette CEI absente de la palette');
      this.paletteBtns.set(tool, { btn, badge, sym: sym as HTMLElement });
    }
    // L'outil Fil vit lui aussi dans la réserve : câbler n'est pas un acte de
    // correction mais l'acte même de faire un schéma, et il n'a jamais de
    // quota — sa pastille « ∞ » le dit d'un coup d'œil.
    const wireBtn = this.toolBtn({
      cls: 'tool-place',
      sym: Board.symThumb('wire'),
      label: 'Fil',
      title: 'Relier deux bornes — sans limite',
      onClick: () => this.setTool('wire'),
    });
    toolbars.palette.appendChild(wireBtn);
    this.buttons.set('wire', wireBtn);
    const wireBadge = document.createElement('span');
    wireBadge.className = 'tool-badge tool-badge--inf';
    wireBadge.textContent = '∞';
    wireBtn.appendChild(wireBadge);
    const wireSym = wireBtn.querySelector('.tool-icon--symbol');
    if (!wireSym) throw new Error('vignette Fil absente de la palette');
    this.paletteBtns.set('wire', {
      btn: wireBtn,
      badge: wireBadge,
      sym: wireSym as HTMLElement,
      infinite: true,
    });
    // Outils d'édition, dans l'ordre du geste : choisir → tourner →
    // gommer → tout effacer.
    const edits: Array<{
      thumb: string;
      label: string;
      hint: string;
      tool?: Tool;
      cls?: string;
      act?: () => void;
      action?: 'rotate' | 'clear';
    }> = [
      {
        thumb: 'select',
        label: 'Sélection',
        hint: 'Déplacer un fil ou un symbole (glisser, ou clic puis clic)',
        tool: 'select',
      },
      {
        thumb: 'rotate',
        label: 'Tourner',
        hint: 'Tourner le symbole (r, ou les flèches ← →)',
        act: () => this.rotate(),
        action: 'rotate',
      },
      { thumb: 'erase', label: 'Gomme', hint: 'Effacer un élément', tool: 'erase' },
      {
        thumb: 'clear',
        label: 'Tout effacer',
        hint: 'Effacer tout le schéma',
        cls: 'tool-danger',
        action: 'clear',
        act: () => {
          const had = this.components.length > 0 || this.wires.length > 0;
          this.components = [];
          this.wires = [];
          this.selId = null;
          this.selWire = null;
          if (had) this.opts.onAction?.('clear');
          this.emit();
        },
      },
    ];
    for (const e of edits) {
      const btn = this.toolBtn({
        cls: e.cls,
        thumb: Board.thumbFor(e.thumb),
        label: e.label,
        title: e.hint,
        onClick: e.act ?? (() => this.setTool(e.tool!)),
      });
      toolbars.edit.appendChild(btn);
      if (e.tool) this.buttons.set(e.tool, btn);
      if (e.action) this.actionBtns.set(e.action, btn);
    }
    this.setTool(this.tool);
    this.syncPaletteOrientation();
  }

  /**
   * Les vignettes de la réserve pivotent comme la prévisualisation de pose :
   * l'orientation choisie par « Tourner » est visible avant de déposer le
   * symbole, pas seulement après.
   */
  private syncPaletteOrientation(): void {
    const deg = this.rot * 90;
    for (const { sym } of this.paletteBtns.values()) {
      sym.style.transform = deg ? `rotate(${deg}deg)` : '';
    }
  }

  /**
   * Nombre de chaque sorte de composant autorisé par le niveau. Les boutons
   * de la palette disparaissent quand tout est posé, reparaissent à la
   * suppression. `null` = sans limite (tests).
   */
  setComponentBudget(counts: Partial<Record<ComponentKind, number>> | null): void {
    this.budgetSet = counts !== null;
    this.budget = counts ?? {};
    if (!this.budgetSet) {
      // Fin de la limite (test ou niveau sans contrainte) : tout est reposé.
      for (const { btn, badge } of this.paletteBtns.values()) {
        btn.hidden = false;
        if (badge) badge.hidden = true;
      }
    }
    this.updatePalette();
    this.flushMsgs(); // un changement de niveau n'est pas un événement de la souris
  }

  /** État des boutons de pose : masqués épuisés, pastille du nombre restant.
   *  L'outil Fil (quantité infinie) n'est jamais masqué ni recamé. */
  private updatePalette(): void {
    if (!this.budgetSet) return;
    for (const [kind, { btn, badge, infinite }] of this.paletteBtns) {
      if (infinite) continue;
      const k = kind as ComponentKind;
      const total = this.budget[k] ?? 0;
      const placed = this.components.filter((c) => c.kind === k).length;
      const left = total - placed;
      btn.hidden = left <= 0;
      if (badge) {
        badge.hidden = !(total > 1);
        badge.textContent = String(left);
      }
      if (left <= 0 && this.tool === k) {
        // Plus rien de ce type en réserve : on enchaîne sans re-sélectionner,
        // vers le type suivant en réserve, ou vers les fils si tout est posé.
        const next = this.nextToolAfter(k);
        this.setTool(next);
        if (next === 'wire') this.report('Plus rien à poser : à toi de relier les bornes !');
      }
    }
  }

  /**
   * Outil de pose qui prend la suite de `kind` quand sa réserve est épuisée :
   * le prochain type encore en réserve dans l'ordre de la palette (pile →
   * interrupteurs → lampes, en bouclant), les fils quand il ne reste plus
   * rien. Le joueur enchaîne ainsi ses poses sans jamais re-sélectionner.
   */
  private nextToolAfter(kind: ComponentKind): Tool {
    // Seuls les types à quantité limitée entrent dans la rotation (Fil,
    // infini, reste hors course).
    const kinds = [...this.paletteBtns.keys()].filter(
      (k) => !this.paletteBtns.get(k)?.infinite,
    ) as ComponentKind[];
    const from = kinds.indexOf(kind);
    for (let i = 1; i < kinds.length; i++) {
      const k = kinds[(from + i) % kinds.length]!;
      const left = (this.budget[k] ?? 0) - this.components.filter((c) => c.kind === k).length;
      if (left > 0) return k;
    }
    return 'wire';
  }

  setTool(tool: Tool): void {
    if (this.locked) return;
    this.applyTool(tool);
  }

  /** Application de l'outil sans égard au verrou (utilisé par `load`). */
  private applyTool(tool: Tool): void {
    this.tool = tool;
    this.wireStart = null;
    this.dragId = null;
    this.dragWire = false;
    if (tool !== 'select') {
      this.selId = null;
      this.selWire = null;
    }
    this.hover = null;
    for (const [t, btn] of this.buttons) {
      const on = t === tool;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    this.svg.dataset['tool'] = tool;
    this.opts.onToolChange?.(tool);
    this.render();
  }

  /** Outil courant (pour le HUD). */
  get currentTool(): string {
    return this.tool;
  }

  /** Tourne l'élément en cours (bouton du panneau) : sélection ou prévisualisation. */
  rotateCurrent(): void {
    if (this.locked) return;
    this.rotate(1);
  }

  /** Index du premier segment de fil dont la case `p` fait partie. */
  private wireAtPoint(p: Point): number | null {
    for (let i = 0; i < this.wires.length; i++) {
      const w = this.wires[i]!;
      if (
        w.a.y === w.b.y &&
        w.a.y === p.y &&
        p.x >= Math.min(w.a.x, w.b.x) &&
        p.x <= Math.max(w.a.x, w.b.x)
      ) {
        return i;
      }
      if (
        w.a.x === w.b.x &&
        w.a.x === p.x &&
        p.y >= Math.min(w.a.y, w.b.y) &&
        p.y <= Math.max(w.a.y, w.b.y)
      ) {
        return i;
      }
    }
    return null;
  }

  private rotate(step: 1 | -1 = 1): void {
    // Garde d'incendie centralisée : le bouton de la barre d'outils arrive ici
    // sans passer par rotateCurrent() ni par le keydown (tous deux gardés).
    if (this.locked) return;
    this.opts.onRotate?.();
    if (this.selId) {
      this.rotateComponent(this.selId, step);
      return;
    }
    this.rot = ((((this.rot + step) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
    this.syncPaletteOrientation();
    this.render();
  }

  // --- coordonnées ------------------------------------------------------------

  private cellOf(evt: PointerEvent | MouseEvent): Point {
    // Mapping exacte par la matrice de rendu : la boîte peut être plus large
    // que le dessin (mise à l'échelle du « papier ») sans déformer la grille.
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(evt.clientX, evt.clientY).matrixTransform(ctm.inverse());
    const gx = Math.round((p.x - MARGIN) / CELL);
    const gy = Math.round((p.y - MARGIN) / CELL);
    return {
      x: Math.max(-RING, Math.min(COLS - 1 + RING, gx)),
      y: Math.max(-RING, Math.min(ROWS - 1 + RING, gy)),
    };
  }

  private inGrid(p: Point): boolean {
    return p.x >= 0 && p.y >= 0 && p.x < COLS && p.y < ROWS;
  }

  private px(p: Point): [number, number] {
    return [MARGIN + p.x * CELL, MARGIN + p.y * CELL];
  }

  // --- occupation -------------------------------------------------------------

  /** Cases d'un composant : ancre + deux bornes. */
  private compCells(c: PlacedComponent): Point[] {
    const t = componentTerminals(c);
    return [{ x: c.x, y: c.y }, t.a, t.b];
  }

  /** Cases interdites au routage : symboles et fils existants. */
  private occupiedCells(excludeWiresAt?: Point[]): Set<string> {
    const occ = new Set<string>();
    const except = new Set((excludeWiresAt ?? []).map(ptKey));
    for (const c of this.components) {
      for (const p of this.compCells(c)) occ.add(ptKey(p));
    }
    for (const [p, q] of wireUnitSegments({ components: [], wires: this.wires })) {
      if (!except.has(ptKey(p))) occ.add(ptKey(p));
      if (!except.has(ptKey(q))) occ.add(ptKey(q));
    }
    return occ;
  }

  /**
   * Un emplacement est libre si aucune case ne chevauche un autre symbole —
   * SAUF deux bornes posées sur la même case : accolées, elles sont reliées
   * (comme un vrai branchement où deux cosses partagent un connecteur).
   * Les ancres (centres des symboles) ne partagent jamais une case.
   */
  private placementFree(comp: PlacedComponent, ignoreId?: string): boolean {
    const t = componentTerminals(comp);
    const anchors = new Set<string>();
    const terminals = new Set<string>();
    for (const c of this.components) {
      if (c.id === ignoreId) continue;
      anchors.add(ptKey({ x: c.x, y: c.y }));
      const ct = componentTerminals(c);
      terminals.add(ptKey(ct.a));
      terminals.add(ptKey(ct.b));
    }
    return this.compCells(comp).every((p) => {
      if (!this.inGrid(p)) return false;
      const k = ptKey(p);
      if (anchors.has(k)) return false;
      if (terminals.has(k)) return samePoint(p, t.a) || samePoint(p, t.b);
      return true;
    });
  }

  // --- recherche de chemin de fil (sans superposition) -------------------------

  /**
   * Chemin horizontal/vertical entre deux points, évitant fils et symboles.
   * Retourne la suite de sommets (début et fin inclus), ou null si tout chemin
   * passe sur quelque chose — le fil n'est alors pas tracé.
   */
  /**
   * Deux points sont-ils déjà reliés par des fils (hors traversée de
   * composants) ? Sert à refuser tout fil qui ne ferait que doublonner un
   * chemin existant — la règle « jamais deux fils l'un sur l'autre ».
   */
  private wiresConnected(wires: Wire[], a: Point, b: Point): boolean {
    const uf = new UnionFind();
    for (const [p, q] of wireUnitSegments({ components: [], wires })) {
      uf.union(ptKey(p), ptKey(q));
    }
    return uf.connected(ptKey(a), ptKey(b));
  }

  private findPath(start: Point, end: Point): Point[] | null {
    if (samePoint(start, end)) return null;
    const occ = this.occupiedCells([start, end]);
    const allowed = (p: Point): boolean =>
      p.x >= -RING &&
      p.y >= -RING &&
      p.x <= COLS - 1 + RING &&
      p.y <= ROWS - 1 + RING &&
      (!occ.has(ptKey(p)) || samePoint(p, start) || samePoint(p, end));

    // tout droit d'abord
    if ((start.x === end.x || start.y === end.y) && this.pathClear(start, end, allowed)) {
      return [start, end];
    }
    // Dijkstra lexicographique « coudes d'abord, longueur ensuite » (coût
    // encodé coudes × BIG + longueur, BIG dépasse toute longueur de chemin
    // simple) sur l'état (point, direction d'arrivée). Le tracé posé a donc
    // TOUJOURS le minimum de coudes possible avec les obstacles en place :
    // la règle « pas de coude inutile » des normes ne peut jamais incriminer
    // un fil que le jeu a routé lui-même, uniquement des chaînons posés par
    // le joueur.
    const BIG = 10000;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const skey = (x: number, y: number, d: number): string => `${x},${y},${d}`;
    const dist = new Map<string, number>();
    const seen = new Set<string>();
    const prev = new Map<string, string>();
    for (let d = 0; d < 4; d++) dist.set(skey(start.x, start.y, d), 0);
    for (;;) {
      let bestK: string | null = null;
      let bestV = Infinity;
      for (const [k, v] of dist) {
        if (v < bestV && !seen.has(k)) {
          bestV = v;
          bestK = k;
        }
      }
      if (bestK === null) return null;
      const [bx, by, bd] = bestK.split(',').map(Number);
      seen.add(bestK);
      if (bx === end.x && by === end.y) {
        const pts: Point[] = [];
        let k: string | undefined = bestK;
        while (k !== undefined) {
          const [x, y] = k.split(',').map(Number);
          pts.push({ x: x!, y: y! });
          k = prev.get(k);
        }
        pts.reverse();
        return this.simplify(pts);
      }
      for (let nd = 0; nd < 4; nd++) {
        if (nd === (bd! ^ 1)) continue; // on ne repart jamais en arrière
        const np = { x: bx! + dirs[nd]![0], y: by! + dirs[nd]![1] };
        if (!allowed(np)) continue;
        const nk = skey(np.x, np.y, nd);
        if (seen.has(nk)) continue;
        const nv = bestV + (nd === bd ? 0 : BIG) + 1;
        if ((dist.get(nk) ?? Infinity) > nv) {
          dist.set(nk, nv);
          prev.set(nk, bestK);
        }
      }
    }
  }

  /** Tous les points intéremédiaires d'un segment droit sont-ils autorisés ? */
  private pathClear(a: Point, b: Point, allowed: (p: Point) => boolean): boolean {
    if (a.x !== b.x && a.y !== b.y) return false;
    const dx = Math.sign(b.x - a.x);
    const dy = Math.sign(b.y - a.y);
    let p = { x: a.x + dx, y: a.y + dy };
    while (!(p.x === b.x && p.y === b.y)) {
      if (!allowed(p)) return false;
      p = { x: p.x + dx, y: p.y + dy };
      if (Math.abs(p.x - b.x) + Math.abs(p.y - b.y) > 500) return false;
    }
    return true;
  }

  /** Fusionne les alignements pour stocker des segments droits. */
  private simplify(path: Point[]): Point[] {
    if (path.length <= 2) return path;
    const out: Point[] = [path[0]!];
    for (let i = 1; i < path.length - 1; i++) {
      const a = out[out.length - 1]!;
      const b = path[i]!;
      const c = path[i + 1]!;
      const col = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
      if (col !== 0) out.push(b);
    }
    out.push(path[path.length - 1]!);
    return out;
  }

  /**
   * Route un fil de la trace dorée entre deux points, en évitant les
   * obstacles (composants du joueur, fils posés, composants dorés, fils
   * dorés déjà routés). Renvoie le chemin simplifié ou `null` si impossible.
   */
  private routeGoldWire(start: Point, end: Point, occupied: Set<string>): Point[] | null {
    if (samePoint(start, end)) return [start, end];
    const allowed = (p: Point): boolean =>
      p.x >= -RING &&
      p.y >= -RING &&
      p.x <= COLS - 1 + RING &&
      p.y <= ROWS - 1 + RING &&
      (!occupied.has(ptKey(p)) || samePoint(p, start) || samePoint(p, end));
    // BFS : plus court chemin en nombre de cases.
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const queue: Point[] = [start];
    const prev = new Map<string, Point | null>();
    prev.set(ptKey(start), null);
    let found = false;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (samePoint(cur, end)) {
        found = true;
        break;
      }
      for (const [dx, dy] of dirs) {
        const np = { x: cur.x + dx!, y: cur.y + dy! };
        const key = ptKey(np);
        if (prev.has(key)) continue;
        if (!allowed(np)) continue;
        prev.set(key, cur);
        queue.push(np);
      }
    }
    if (!found) return null;
    // Reconstruction du chemin.
    const path: Point[] = [];
    let cur: Point | null = end;
    while (cur) {
      path.unshift(cur);
      cur = prev.get(ptKey(cur)) ?? null;
    }
    return this.simplify(path);
  }

  // --- édition -------------------------------------------------------------

  private terminalsAt(p: Point): { comp: PlacedComponent; which: 'a' | 'b' }[] {
    const out: { comp: PlacedComponent; which: 'a' | 'b' }[] = [];
    for (const c of this.components) {
      const t = componentTerminals(c);
      if (samePoint(t.a, p)) out.push({ comp: c, which: 'a' });
      if (samePoint(t.b, p)) out.push({ comp: c, which: 'b' });
    }
    return out;
  }

  private componentAt(p: Point): PlacedComponent | null {
    for (const c of this.components) {
      if (this.compCells(c).some((q) => samePoint(q, p))) return c;
    }
    return null;
  }

  /** Segment de fil dont une unité contient le point (pour la gomme). */
  private wireAt(p: Point): number {
    for (let i = 0; i < this.wires.length; i++) {
      const w = this.wires[i]!;
      if (w.a.x === w.b.x && w.a.x === p.x) {
        const [lo, hi] = w.a.y < w.b.y ? [w.a.y, w.b.y] : [w.b.y, w.a.y];
        if (p.y >= lo && p.y <= hi) return i;
      }
      if (w.a.y === w.b.y && w.a.y === p.y) {
        const [lo, hi] = w.a.x < w.b.x ? [w.a.x, w.b.x] : [w.b.x, w.a.x];
        if (p.x >= lo && p.x <= hi) return i;
      }
    }
    return -1;
  }

  private eraseTarget(p: Point): Hover | null {
    const comp = this.componentAt(p);
    if (comp) return { kind: 'component', ref: comp.id };
    const wi = this.wireAt(p);
    if (wi >= 0) return { kind: 'wire', ref: wi };
    return null;
  }

  /**
   * Gomme. Les composants s'effacent **sans emporter les fils** : pendre à
   * une borne disparue est un état normal, que la validation signale déjà
   * (« fil qui pend »), et le didacticiel du schéma (#10) doit pouvoir
   * effacer l'ampoule **puis** le fil pour les montrer séparément. Les fils
   * effacés, eux, disparaissent d'un seul coup (un run sélectionné comme une
   * segment isolé).
   */
  private erase(target: Hover): void {
    if (target.kind === 'component') {
      const id = target.ref as string;
      const comp = this.components.find((c) => c.id === id);
      if (!comp) return;
      this.components = this.components.filter((c) => c.id !== id);
      if (this.selId === id) this.selId = null;
      this.opts.onAction?.('erase', { erased: 'component' });
    } else {
      this.wires.splice(target.ref as number, 1);
      this.opts.onAction?.('erase', { erased: 'wire' });
    }
    this.selWire = null;
    this.hover = null;
    this.emit();
  }

  /** Symbole candidat (même orientation que la prévisualisation) que l'outil
   * `kind` poserait en `at`. */
  private candidateAt(kind: ComponentKind, at: Point): PlacedComponent {
    return {
      id: `${kind === 'battery' ? 'B' : kind === 'lamp' ? 'L' : 'S'}${this.nextIds[kind]}`,
      kind,
      x: at.x,
      y: at.y,
      rot: this.rot,
    };
  }

  private placeComponent(kind: ComponentKind, at: Point): void {
    const candidate = this.candidateAt(kind, at);
    if (!this.placementFree(candidate)) {
      this.report('Emplacement occupé : laisse de la place pour le symbole.');
      return;
    }
    this.selId = null;
    this.components.push(candidate);
    // Le symbole posé sur un fil le remplace : la portion cachée disparaît.
    this.wires = this.cutWiresUnder(candidate, this.wires);
    // maxIdOf après le push : l'id du composant qui vient d'être posé compte
    // aussi, sinon le suivant porterait le même identifiant.
    this.nextIds[kind] = this.maxIdOf(kind) + 1;
    this.opts.onAction?.('place', {
      subject: kind,
      x: candidate.x,
      y: candidate.y,
      rot: candidate.rot,
    });
    this.emit();
  }

  /**
   * Faire mine de poser un symbole à cheval sur un symbole identique déjà
   * dessiné se lit comme une volonté de le saisir : le geste en cours devient
   * un déplacement, comme avec l'outil Déplacer (et « Suppr » l'efface). Le
   * candidat touche-t-il deux symboles identiques, la cible est ambiguë et le
   * geste est annulé. Un candidat libre se pose normalement — y compris accolé
   * borne contre borne à un symbole identique.
   */
  private tryGrabIdentical(kind: ComponentKind, at: Point): boolean {
    const candidate = this.candidateAt(kind, at);
    if (this.placementFree(candidate)) return false;
    const candKeys = new Set(this.compCells(candidate).map(ptKey));
    const over = this.components.filter((c) =>
      c.kind === kind ? this.compCells(c).some((q) => candKeys.has(ptKey(q))) : false,
    );
    if (over.length === 0) return false;
    if (over.length > 1) {
      this.report('Deux symboles identiques se chevauchent : lequel voulais-tu saisir ?');
      return true;
    }
    const comp = over[0]!;
    // L'outil Sélection prend le relais : la saisie est collante, on peut
    // relâcher le clic puis cliquer ailleurs pour déplacer le symbole.
    this.setTool('select');
    this.selId = comp.id;
    this.selWire = null;
    this.report(
      'Symbole saisi : clique une case libre pour le déplacer, « Suppr » pour l’effacer.',
    );
    this.render();
    return true;
  }

  // --- sélection et déplacement de fils (outil Sélection) --------------------

  /**
   * Run de fils contiguë contenant le segment `idx` : segments alignés
   * d'un pas consécutifs, chaînés tant qu'un point n'est pas une borne de
   * composant (les extrémités libres et les nœuds entre fils comptent).
   */
  private selWireRun(idx: number): number[] {
    const wireAt = new Map<string, number[]>();
    const push = (k: string, i: number) => {
      const l = wireAt.get(k);
      if (l) l.push(i);
      else wireAt.set(k, [i]);
    };
    this.wires.forEach((w, i) => {
      push(ptKey(w.a), i);
      push(ptKey(w.b), i);
    });
    const term = new Set<string>();
    for (const c of this.components) {
      const t = componentTerminals(c);
      term.add(ptKey(t.a));
      term.add(ptKey(t.b));
    }
    const seg = this.wires[idx]!;
    const horiz = seg.a.y === seg.b.y;
    const fixed = (p: Point) => term.has(ptKey(p));
    const group = new Set<number>([idx]);
    const grow = (from: Point) => {
      let cur = { ...from };
      for (;;) {
        if (fixed(cur)) break;
        const through = (wireAt.get(ptKey(cur)) ?? []).filter((i) => {
          if (group.has(i)) return false;
          const w = this.wires[i]!;
          const h = w.a.y === w.b.y;
          return h === horiz && (horiz ? w.a.y === cur.y : w.a.x === cur.x);
        });
        if (through.length !== 1) break;
        const other = through[0]!;
        const w = this.wires[other]!;
        group.add(other);
        cur = samePoint(w.a, cur) ? { ...w.b } : { ...w.a };
      }
    };
    grow(seg.a);
    grow(seg.b);
    return [...group].sort((p, q) => p - q);
  }

  /** Nombre d'extrémités de ce run branchées sur une borne de composant. */
  private wireEndStatus(group: number[]): { n: number } {
    const counts = new Map<string, number>();
    const add = (p: Point) => {
      const k = ptKey(p);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    };
    for (const i of group) {
      const w = this.wires[i]!;
      add(w.a);
      add(w.b);
    }
    const term = new Set<string>();
    for (const c of this.components) {
      const t = componentTerminals(c);
      term.add(ptKey(t.a));
      term.add(ptKey(t.b));
    }
    let n = 0;
    for (const [k, cnt] of counts) {
      if (cnt === 1 && term.has(k)) n++;
    }
    return { n };
  }

  /** Translation d'un run de fils ; false si la destination est occupée. */
  private moveWireRun(group: number[], dx: number, dy: number): boolean {
    if (dx === 0 && dy === 0) return true;
    const horiz = (() => {
      const seg = this.wires[group[0]!]!;
      return seg.a.y === seg.b.y;
    })();
    const moved = new Set(group);
    const blocked = new Set<string>();
    this.wires.forEach((w, i) => {
      if (moved.has(i)) return;
      const unit: Array<[Point, Point]> = [];
      const sx = Math.sign(w.b.x - w.a.x);
      const sy = Math.sign(w.b.y - w.a.y);
      if (sx !== 0 || sy !== 0) {
        let p = { ...w.a };
        while (!samePoint(p, w.b)) {
          const q = { x: p.x + sx, y: p.y + sy };
          unit.push([p, q]);
          p = q;
        }
      }
      for (const [ua, ub] of unit) {
        blocked.add(ptKey(ua));
        blocked.add(ptKey({ x: (ua.x + ub.x) / 2, y: (ua.y + ub.y) / 2 }));
      }
    });
    for (const c of this.components) for (const q of this.compCells(c)) blocked.add(ptKey(q));
    for (const i of group) {
      const w = this.wires[i]!;
      const a = { x: w.a.x + dx, y: w.a.y + dy };
      const b = { x: w.b.x + dx, y: w.b.y + dy };
      const lo = horiz ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
      const hi = horiz ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
      for (let t = lo; t <= hi; t++) {
        const p = horiz ? { x: t, y: a.y } : { x: a.x, y: t };
        if (blocked.has(ptKey(p))) return false;
      }
    }
    for (const i of group) {
      const w = this.wires[i]!;
      w.a = { x: w.a.x + dx, y: w.a.y + dy };
      w.b = { x: w.b.x + dx, y: w.b.y + dy };
    }
    return true;
  }

  /** Deuxième clic de l'outil Sélection sur un fil sélectionné. */
  private tryWireMove(p: Point): void {
    const group = this.selWire;
    if (!group) return;
    const seg = this.wires[group[0]!]!;
    const horiz = seg.a.y === seg.b.y;
    const st = this.wireEndStatus(group);
    // Un fil branché sur une borne de composant ne se déplace pas tout seul :
    // c'est le composant (ou le re-rout) qui le ferait bouger.
    if (st.n > 0) {
      this.report(
        'Ce fil est branché sur un composant : déplace le composant pour le faire suivre.',
      );
      return;
    }
    // Fil libre : translation perpendiculaire vers la case cliquée (le fil
    // garde sa longueur). Sur sa propre ligne, il glisse le long de celle-ci.
    const ends = this.runEnds(group, horiz);
    const anchor = ends.min ?? ends.max;
    if (!anchor) return;
    let dx = 0;
    let dy = 0;
    if (horiz) {
      dy = p.y - anchor.y;
      if (dy === 0) dx = p.x - anchor.x;
    } else {
      dx = p.x - anchor.x;
      if (dx === 0) dy = p.y - anchor.y;
    }
    if (dx === 0 && dy === 0) return;
    if (!this.moveWireRun(group, dx, dy)) {
      this.report('Impossible de déplacer ce fil : la place manque à cet endroit.');
      return;
    }
    this.emit();
  }

  /** Extérieurs (premier/dernier point) d'un run aligné. */
  private runEnds(group: number[], horiz: boolean): { min: Point | null; max: Point | null } {
    let min: Point | null = null;
    let max: Point | null = null;
    for (const i of group) {
      const w = this.wires[i]!;
      for (const p of [w.a, w.b]) {
        const v = horiz ? p.x : p.y;
        if (!min || v < (horiz ? min.x : min.y)) min = { ...p };
        if (!max || v > (horiz ? max.x : max.y)) max = { ...p };
      }
    }
    return { min, max };
  }

  private rotateComponent(id: string, step: 1 | -1 = 1): void {
    const comp = this.components.find((c) => c.id === id);
    if (!comp) return;
    const rotated: PlacedComponent = {
      ...comp,
      rot: ((((comp.rot + step) % 4) + 4) % 4) as 0 | 1 | 2 | 3,
    };
    if (!this.placementFree(rotated, id)) {
      this.report('Impossible de tourner ici : la place manque.');
      return;
    }
    if (!this.tryMoveComponent(comp, { x: comp.x, y: comp.y, rot: rotated.rot })) {
      this.report('Impossible de tourner ici : un fil devrait passer sur un autre.');
      return;
    }
    this.opts.onAction?.('rotate-piece', { subject: comp.kind, id, rot: rotated.rot });
    this.emit();
  }

  private deleteSelected(): void {
    if (this.selWire) {
      const drop = new Set(this.selWire);
      this.wires = this.wires.filter((_, i) => !drop.has(i));
      this.selWire = null;
      this.opts.onAction?.('erase', { erased: 'wire' });
      this.emit();
      return;
    }
    if (!this.selId) return;
    this.erase({ kind: 'component', ref: this.selId });
    this.selId = null;
  }

  private dropWire(start: Point, end: Point): void {
    if (samePoint(start, end)) {
      this.report('Ces deux bornes se touchent : elles sont déjà reliées !');
      return;
    }
    if (this.wiresConnected(this.wires, start, end)) {
      this.report('Ces deux points sont déjà reliés par un fil : inutile d’en tracer un second.');
      return;
    }
    const path = this.findPath(start, end);
    if (!path) {
      this.report(
        'Impossible de tracer ce fil sans le faire passer sur un autre élément : déplace des symboles ou efface un fil.',
      );
      return;
    }
    for (let i = 0; i < path.length - 1; i++) {
      this.wires.push({ a: { ...path[i]! }, b: { ...path[i + 1]! } });
    }
    this.opts.onAction?.('wire');
    this.emit();
  }

  private emit(): void {
    this.render();
    this.opts.onChange(this.exportSchematic());
    this.flushMsgs();
  }

  /**
   * Messages destinés à la barre de statut. Ils sont mis en file puis libérés
   * après tout changement d'état : le callback onChange vide la barre, un
   * message envoyé juste avant serait aussitôt effacé.
   */
  private pendingMsgs: string[] = [];

  private report(msg: string): void {
    this.pendingMsgs.push(msg);
  }

  private flushMsgs(): void {
    const msgs = this.pendingMsgs;
    this.pendingMsgs = [];
    for (const m of msgs) this.opts.onMessage?.(m);
  }

  // --- événements ------------------------------------------------------------

  private bindEvents(): void {
    const el = this.svg;
    // Chromium démarre un drag natif (la SVG est « image » pour lui) dès que le
    // curseur bouge après un pointerdown : cela déclenche un pointercancel et
    // avale le pointerup, ce qui plantait le traçage de fils. On l'interdit.
    el.setAttribute('draggable', 'false');
    el.addEventListener('dragstart', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (this.locked) return;
      el.setPointerCapture(e.pointerId);
      const p = this.cellOf(e);
      if (this.tool === 'erase') {
        const target = this.eraseTarget(p);
        if (target) this.erase(target);
        return;
      }
      if (this.tool === 'select') {
        // Sélection « clic → clic » ou glisser : un appui choisit l'élément ;
        // soit on le fait glisser jusqu'à une case libre, soit on relâche et
        // un second clic sur la destination le déplace.
        const comp = this.componentAt(p);
        if (comp) {
          const already = this.selId === comp.id;
          this.selId = comp.id;
          this.selWire = null;
          this.dragId = comp.id;
          this.report(
            already
              ? 'Fais-le glisser, ou clique une case libre pour le déplacer.'
              : `Symbole ${comp.id} sélectionné.`,
          );
          this.opts.onAction?.('select', { subject: comp.kind, id: comp.id });
          this.render();
          this.flushMsgs();
          return;
        }
        const widx = this.wireAtPoint(p);
        if (widx !== null) {
          this.wasSelOnPress = !!this.selWire && this.selWire.includes(widx);
          this.selWire = this.selWireRun(widx);
          this.selId = null;
          this.dragWire = true;
          this.report('Fil sélectionné : fais-le glisser, « Suppr » pour l’effacer.');
          this.opts.onAction?.('select', { subject: 'wire' });
          this.render();
          this.flushMsgs();
          return;
        }
        // Case libre : destination du déplacement en attente.
        if (this.selId) {
          const moving = this.components.find((c) => c.id === this.selId);
          if (moving && this.inGrid(p)) this.moveSelectedTo(p);
          else {
            this.selId = null;
            this.render();
          }
        } else if (this.selWire) {
          this.tryWireMove(p);
          this.render();
        } else {
          this.render();
        }
        this.flushMsgs();
        return;
      }
      if (this.tool === 'wire') {
        if (!this.inGrid(p)) return;
        const anchor = this.normalizeJunction(p);
        if (!anchor) return;
        const start = this.wireStart;
        if (start) {
          if (samePoint(start, anchor)) {
            // Comme pour « Sélection », ressaisir la cible armée ne défait
            // rien : le fil attend toujours sa seconde borne.
            this.report('Clique une autre borne pour relier, ou « Échap » pour annuler.');
            this.flushMsgs();
            return;
          }
          // Second clic promis par la barre de statut : le fil se pose ici.
          this.wireStart = null;
          this.dropWire(start, anchor);
          this.render();
          this.flushMsgs();
          return;
        }
        this.wireStart = anchor;
        this.render();
        return;
      }
      // outils de pose : saisir un symbole identique chevauché passe avant la pose
      if (this.inGrid(p)) {
        if (this.tryGrabIdentical(this.tool, p)) this.render();
        else this.placeComponent(this.tool, p);
      }
      this.flushMsgs();
    });
    el.addEventListener('pointermove', (e) => {
      if (this.locked) return;
      const p = this.cellOf(e);
      this.cursor = p;
      if (this.tool === 'erase') {
        const target = this.eraseTarget(p);
        const changed =
          (target === null) !== (this.hover === null) ||
          (target !== null &&
            this.hover !== null &&
            (target.kind !== this.hover.kind || target.ref !== this.hover.ref));
        this.hover = target;
        if (changed) this.render();
        return;
      }
      this.render();
    });
    el.addEventListener('pointerup', (e) => {
      if (this.locked) return;
      const p = this.cellOf(e);
      // Fin d'un glisser (outil Sélection) : on relâche sur la destination.
      if (this.dragId !== null || this.dragWire) {
        const id = this.dragId;
        const wasSel = this.wasSelOnPress;
        this.dragId = null;
        this.dragWire = false;
        if (id) {
          const moving = this.components.find((c) => c.id === id);
          if (moving && this.inGrid(p) && !(p.x === moving.x && p.y === moving.y)) {
            this.moveSelectedTo(p);
          }
        } else if (this.selWire) {
          const at = this.wireAtPoint(p);
          const onRun = at !== null && this.selWire.includes(at);
          // Glissé hors du tracé, ou second clic sur un fil déjà choisi : décalage.
          if (!onRun || wasSel) this.tryWireMove(p);
        }
        this.render();
        this.flushMsgs();
        return;
      }
      if (this.wireStart) {
        const start = this.wireStart;
        const end = this.normalizeJunction(p) ?? p;
        // Relâcher sur la borne armée = simple clic : le fil reste en attente
        // de la seconde borne (posée au clic suivant). Un vrai glisser pose.
        if (this.inGrid(p) && !samePoint(start, end)) {
          this.wireStart = null;
          this.dropWire(start, end);
        }
        this.render();
      }
      this.flushMsgs();
    });
    // Un geste annulé ne doit pas laisser de départ de fil ou de glissement en suspens.
    el.addEventListener('pointercancel', () => {
      this.dragId = null;
      this.dragWire = false;
      if (this.wireStart) {
        this.wireStart = null;
        this.render();
      }
    });
    el.addEventListener('pointerleave', () => {
      if (this.hover) {
        this.hover = null;
        this.render();
      }
      this.cursor = null;
      if (this.tool !== 'wire') this.render();
    });
    window.addEventListener('keydown', (e) => {
      if (this.locked) return;
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select')) return;
      if (e.key === 'r' || e.key === 'R') {
        this.rotate();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault(); // sinon la page déroulante bouge au lieu de tourner
        this.rotate(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.rotate(1);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.selId || this.selWire) {
          e.preventDefault();
          this.deleteSelected();
        }
      } else if (e.key === 'Escape') {
        this.dragId = null;
        this.dragWire = false;
        if (this.wireStart) this.wireStart = null;
        else if (this.selWire) this.selWire = null;
        else this.selId = null;
        this.render();
      }
      this.flushMsgs();
    });
  }

  /** Déplace le symbole sélectionné vers `p` (second clic ou fin de glisser). */
  private moveSelectedTo(p: Point): void {
    const moving = this.selId ? this.components.find((c) => c.id === this.selId) : undefined;
    if (!moving) return;
    if (this.placementFree({ ...moving, x: p.x, y: p.y }, moving.id)) {
      if (!this.tryMoveComponent(moving, { x: p.x, y: p.y, rot: moving.rot })) {
        this.report('Impossible de déplacer ici : un fil devrait passer sur un autre.');
      } else {
        this.opts.onAction?.('move', { subject: moving.kind, id: moving.id, x: p.x, y: p.y });
      }
      this.selWire = null;
      this.emit();
    } else {
      this.report('Cette case est occupée : choisis une case libre.');
      this.render();
    }
  }

  /**
   * Déplace ou tourne un composant et redessine les fils accrochés à ses
   * bornes : chaque fil concerné est recalculé à angle droit par findPath —
   * jamais tendu en diagonale. L'opération est **atomique** : si un seul fil
   * ne peut pas suivre sans chevaucher un autre, le composant ne bouge pas
   * d'une case et les fils restent intacts (règle : jamais deux fils l'un
   * sur l'autre, jamais de bout de fil abandonné en rase campagne).
   */
  private tryMoveComponent(
    comp: PlacedComponent,
    to: { x: number; y: number; rot: 0 | 1 | 2 | 3 },
  ): boolean {
    const savedWires = this.wires;
    const { x: savedX, y: savedY, rot: savedRot } = comp;
    const rollback = (): boolean => {
      comp.x = savedX;
      comp.y = savedY;
      comp.rot = savedRot;
      this.wires = savedWires;
      return false;
    };
    const oldT = componentTerminals(comp);
    const moved: PlacedComponent = { ...comp, x: to.x, y: to.y, rot: to.rot };
    const newT = componentTerminals(moved);
    // Une borne partagée avec un autre composant ne « déménage » pas :
    // les fils qui y restent relient toujours l'autre composant.
    const shared = (p: Point): boolean =>
      this.components.some(
        (c) => c.id !== comp.id && this.compCells(c).some((q) => samePoint(q, p)),
      );
    const moveA = !samePoint(oldT.a, newT.a) && !shared(oldT.a);
    const moveB = !samePoint(oldT.b, newT.b) && !shared(oldT.b);
    comp.x = to.x;
    comp.y = to.y;
    comp.rot = to.rot;
    if (!moveA && !moveB) {
      this.wires = this.cutWiresUnder(comp, this.wires);
      return true;
    }
    const remap = (p: Point): Point => {
      if (moveA && samePoint(p, oldT.a)) return newT.a;
      if (moveB && samePoint(p, oldT.b)) return newT.b;
      return p;
    };
    const detached: { a: Point; b: Point }[] = [];
    const kept = this.wires.filter((w) => {
      const hit =
        (moveA && (samePoint(w.a, oldT.a) || samePoint(w.b, oldT.a))) ||
        (moveB && (samePoint(w.a, oldT.b) || samePoint(w.b, oldT.b)));
      if (hit) detached.push({ a: remap(w.a), b: remap(w.b) });
      return !hit;
    });
    // Le composant est déjà posé à sa nouvelle place : findPath le voit là où
    // il arrive, et les fils cachés sous son nouvel empreinte sont remplacés.
    this.wires = this.cutWiresUnder(comp, kept);
    for (const d of detached) {
      const path = this.findPath(d.a, d.b);
      if (!path) return rollback();
      for (let i = 0; i < path.length - 1; i++) {
        this.wires.push({ a: { ...path[i]! }, b: { ...path[i + 1]! } });
      }
    }
    return true;
  }

  /**
   * Un symbole posé sur des fils les remplace : les portions cachées sous son
   * empreinte (ancre + bornes) disparaissent, les segments longs sont coupés
   * aux bords de l'empreinte. Restent les amorces venues de l'extérieur
   * aboutir sur l'une de ses bornes — c'est ainsi que le symbole se branche
   * au câblage existant.
   */
  private cutWiresUnder(comp: PlacedComponent, wires: Wire[]): Wire[] {
    const t = componentTerminals(comp);
    const cells = new Set(this.compCells(comp).map(ptKey));
    const isTerminal = (p: Point): boolean => samePoint(p, t.a) || samePoint(p, t.b);
    // Un pas d'une case est conservé s'il est hors empreinte, ou s'il y entre
    // précisément par une borne du symbole (amorce de branchement).
    const unitKept = (p: Point, q: Point): boolean => {
      const pIn = cells.has(ptKey(p));
      const qIn = cells.has(ptKey(q));
      if (!pIn && !qIn) return true;
      if (pIn && qIn) return false;
      return isTerminal(pIn ? p : q);
    };
    const out: Wire[] = [];
    for (const w of wires) {
      if ((w.a.x === w.b.x && w.a.y === w.b.y) || (w.a.x !== w.b.x && w.a.y !== w.b.y)) {
        out.push(w);
        continue;
      }
      const dx = Math.sign(w.b.x - w.a.x);
      const dy = Math.sign(w.b.y - w.a.y);
      let runStart = w.a;
      let cur = w.a;
      let open = false;
      const close = (end: Point): void => {
        if (!samePoint(runStart, end)) out.push({ a: { ...runStart }, b: { ...end } });
        open = false;
      };
      while (!samePoint(cur, w.b)) {
        const nxt = { x: cur.x + dx, y: cur.y + dy };
        if (unitKept(cur, nxt)) {
          if (!open) {
            runStart = cur;
            open = true;
          }
        } else if (open) {
          close(cur);
        }
        cur = nxt;
      }
      if (open) close(w.b);
    }
    return out;
  }

  /** Un point de départ de fil doit être une borne ou un point déjà connecté (nœud). */
  private normalizeJunction(p: Point): Point | null {
    if (this.terminalsAt(p).length > 0) return p;
    for (const [a, b] of wireUnitSegments({ components: [], wires: this.wires })) {
      if (samePoint(a, p) || samePoint(b, p)) return p;
    }
    if (this.inGrid(p)) return p;
    return null;
  }

  // --- rendu -------------------------------------------------------------------

  private drawGrid(): void {
    for (let x = 0; x < COLS; x++) {
      for (let y = 0; y < ROWS; y++) {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        const [cx, cy] = this.px({ x, y });
        dot.setAttribute('cx', String(cx));
        dot.setAttribute('cy', String(cy));
        dot.setAttribute('r', '1.6');
        dot.setAttribute('class', 'grid-dot');
        this.gGrid.appendChild(dot);
      }
    }
  }

  private render(): void {
    this.updatePalette();
    this.gGold.replaceChildren();
    this.gWires.replaceChildren();
    this.gComps.replaceChildren();
    this.gOverlay.replaceChildren();

    this.wires.forEach((w, i) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      const [x1, y1] = this.px(w.a);
      const [x2, y2] = this.px(w.b);
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      line.setAttribute(
        'class',
        `wire${this.hover?.kind === 'wire' && this.hover.ref === i ? ' erase-hover' : ''}`,
      );
      this.gWires.appendChild(line);
    });

    for (const c of this.components)
      this.drawComponent(this.gComps, c, false, this.dragId === c.id ? 'dragging' : '');

    // « fil jumeau » suggéré à l'élève bloqué : pointillés animés au-dessus des fils.
    if (this.suggestedWire) {
      const [sa, sb] = this.suggestedWire;
      const [x1, y1] = this.px(sa);
      const [x2, y2] = this.px(sb);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(x2));
      line.setAttribute('y2', String(y2));
      line.setAttribute('class', 'suggested-wire');
      this.gOverlay.appendChild(line);
    }
    // Invitation dorée du didacticiel (#10, #13) : dessinée **derrière** le
    // schéma du joueur (couche `gGold`, sous `gWires`/`gComps`). La trace est
    // **recalculée** à partir des composants posés : chaque composant cible
    // est remplacé par celui du joueur de même kind, et les fils sont
    // translatés en conséquence. Il n'y a pas de « bonne » position imposée —
    // la trace suit le placement réel de l'utilisateur.
    const gold = this.goldTrace;
    if (gold) {
      const adapted = this.adaptGoldTrace(gold);
      const playerComps = this.components;
      const playerWires = this.wires;
      const compMatches = (gc: PlacedComponent): boolean =>
        playerComps.some(
          (pc) => pc.kind === gc.kind && pc.x === gc.x && pc.y === gc.y && pc.rot === gc.rot,
        );
      const wireMatches = (a: Point, b: Point): boolean =>
        playerWires.some(
          (w) =>
            (samePoint(w.a, a) && samePoint(w.b, b)) || (samePoint(w.a, b) && samePoint(w.b, a)),
        );
      for (const c of adapted.components ?? []) {
        if (!compMatches(c)) this.drawComponent(this.gGold, c, false, 'gold-trace');
      }
      // Routage des fils dorés : évite les composants du joueur, les fils
      // déjà posés, les composants dorés et les fils dorés déjà routés.
      const goldOccupied = this.occupiedCells();
      // Ajoute les cases occupées par les composants dorés.
      for (const c of adapted.components ?? []) {
        for (const p of this.compCells(c)) goldOccupied.add(ptKey(p));
      }
      for (const [a, b] of adapted.wires ?? []) {
        // Ne pas dessiner un fil doré si les deux bornes sont déjà reliées
        // par un fil du joueur (même chemin exact ou connexion indirecte).
        if (wireMatches(a, b) || this.wiresConnected(this.wires, a, b)) continue;
        const routed = this.routeGoldWire(a, b, goldOccupied);
        if (!routed) continue; // pas de chemin possible : on saute ce fil
        // Marque les cases du chemin routé comme occupées pour les fils
        // suivants (les fils dorés ne se chevauchent pas entre eux).
        for (let i = 0; i < routed.length - 1; i++) {
          const seg = routed[i]!;
          const segEnd = routed[i + 1]!;
          const dx = Math.sign(segEnd.x - seg.x);
          const dy = Math.sign(segEnd.y - seg.y);
          let p = { x: seg.x + dx, y: seg.y + dy };
          while (!(p.x === segEnd.x && p.y === segEnd.y)) {
            goldOccupied.add(ptKey(p));
            p = { x: p.x + dx, y: p.y + dy };
          }
        }
        // Dessine le chemin routé comme un polyline orthogonal.
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const d = routed
          .map((p, i) => {
            const [px, py] = this.px(p);
            return i === 0 ? `M ${px} ${py}` : `L ${px} ${py}`;
          })
          .join(' ');
        path.setAttribute('d', d);
        path.setAttribute('class', 'suggested-wire gold-trace-wire');
        path.setAttribute('fill', 'none');
        this.gGold.appendChild(path);
      }
      for (const p of adapted.rings ?? []) this.drawMarker(this.gGold, p, 'gold-ring');
    }

    // surbrillance gomme
    if (this.hover?.kind === 'component') {
      const comp = this.components.find((x) => x.id === this.hover!.ref);
      if (comp) this.drawComponent(this.gOverlay, comp, true);
    }
    // sélection + fil sélectionné (outil Sélection)
    if (this.selId) {
      const comp = this.components.find((x) => x.id === this.selId);
      if (comp) {
        for (const p of this.compCells(comp)) this.drawMarker(this.gOverlay, p, 'sel-ring');
      }
    }
    if (this.selWire) {
      for (const i of this.selWire) {
        const w = this.wires[i];
        if (!w) continue;
        const [x1, y1] = this.px(w.a);
        const [x2, y2] = this.px(w.b);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', String(x1));
        line.setAttribute('y1', String(y1));
        line.setAttribute('x2', String(x2));
        line.setAttribute('y2', String(y2));
        line.setAttribute('class', 'sel-ring wire-sel');
        this.gOverlay.appendChild(line);
      }
    }
    // dépôt d'un fil en cours de glisser : anneau sur la case visée
    if (
      this.tool === 'select' &&
      this.cursor &&
      this.inGrid(this.cursor) &&
      (this.dragWire || (this.dragId === null && this.selWire))
    ) {
      this.drawMarker(this.gOverlay, this.cursor, 'sel-ring drop-target');
    }
    // Aperçu translucide « ce que le clic produirait » : pose d'un composant,
    // ou déplacement du symbole saisi (glisser maintenu comme clic-clic).
    // Vert = case libre, rouge = impossible, bleu = symbole en cours de saisie.
    if (this.cursor && this.inGrid(this.cursor) && !this.wireStart) {
      const p = this.cursor;
      if (this.tool === 'battery' || this.tool === 'lamp' || this.tool === 'switch') {
        const prev: PlacedComponent = { id: '', kind: this.tool, x: p.x, y: p.y, rot: this.rot };
        this.drawComponent(
          this.gOverlay,
          prev,
          false,
          this.placementFree(prev) ? 'ghost ghost-ok' : 'ghost ghost-bad',
        );
      } else if (this.tool === 'select') {
        const moving = this.components.find((c) => c.id === (this.dragId ?? this.selId));
        if (moving) {
          const target: PlacedComponent = { ...moving, x: p.x, y: p.y };
          const free = this.placementFree(target, moving.id);
          this.drawComponent(
            this.gOverlay,
            target,
            false,
            free ? 'ghost ghost-move' : 'ghost ghost-bad',
          );
        }
      }
    }
    // départ de fil + aperçu du chemin
    if (this.wireStart && this.cursor) {
      this.drawMarker(this.gOverlay, this.wireStart, 'sel-ring');
      const end = this.normalizeJunction(this.cursor) ?? this.cursor;
      const path = this.findPath(this.wireStart, end);
      if (path && !samePoint(path[0]!, path[path.length - 1]!)) {
        for (let i = 0; i < path.length - 1; i++) {
          const [x1, y1] = this.px(path[i]!);
          const [x2, y2] = this.px(path[i + 1]!);
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', String(x1));
          line.setAttribute('y1', String(y1));
          line.setAttribute('x2', String(x2));
          line.setAttribute('y2', String(y2));
          line.setAttribute('class', 'wire-preview');
          this.gOverlay.appendChild(line);
        }
      }
    }
  }

  private drawMarker(g: SVGGElement, p: Point, cls: string): void {
    const [cx, cy] = this.px(p);
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', String(cx));
    c.setAttribute('cy', String(cy));
    c.setAttribute('r', '9');
    c.setAttribute('class', cls);
    g.appendChild(c);
  }

  private drawComponent(
    g: SVGGElement,
    c: PlacedComponent,
    highlight: boolean,
    extraCls = '',
  ): void {
    const grp = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    const [cx, cy] = this.px({ x: c.x, y: c.y });
    grp.setAttribute('transform', `translate(${cx} ${cy}) rotate(${c.rot * 90})`);
    grp.setAttribute(
      'class',
      `sym sym-${c.kind}${highlight ? ' erase-hover' : ''}${extraCls ? ` ${extraCls}` : ''}`,
    );
    const line = (x1: number, y1: number, x2: number, y2: number, cls = 'lead'): void => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      el.setAttribute('x1', String(x1 * CELL));
      el.setAttribute('y1', String(y1 * CELL));
      el.setAttribute('x2', String(x2 * CELL));
      el.setAttribute('y2', String(y2 * CELL));
      el.setAttribute('class', cls);
      grp.appendChild(el);
    };
    const HALF = CELL; // distance borne ↔ centre
    if (c.kind === 'battery') {
      line(-1, 0, -0.22, 0);
      line(0.22, 0, 1, 0);
      line(-0.22, -0.42, -0.22, 0.42, 'plate-long'); // pôle +
      line(0.22, -0.22, 0.22, 0.22, 'plate-short');
      const plus = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      plus.setAttribute('x', String(-0.42 * CELL));
      plus.setAttribute('y', String(-0.34 * CELL));
      plus.setAttribute('class', 'pole');
      plus.textContent = '+';
      grp.appendChild(plus);
    } else if (c.kind === 'lamp') {
      line(-1, 0, -0.34, 0);
      line(0.34, 0, 1, 0);
      const circ = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circ.setAttribute('r', String(0.34 * CELL));
      circ.setAttribute('class', 'lamp-circle');
      grp.appendChild(circ);
      line(-0.24, -0.24, 0.24, 0.24, 'lamp-cross');
      line(-0.24, 0.24, 0.24, -0.24, 'lamp-cross');
    } else {
      line(-1, 0, -0.34, 0);
      line(0.34, 0, 1, 0);
      const pivot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      pivot.setAttribute('cx', String(-0.34 * CELL));
      pivot.setAttribute('cy', '0');
      pivot.setAttribute('r', '3.4');
      pivot.setAttribute('class', 'pivot');
      grp.appendChild(pivot);
      line(-0.34, 0, 0.3, -0.5, 'knife');
      const contact = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      contact.setAttribute('cx', String(0.34 * CELL));
      contact.setAttribute('cy', '0');
      contact.setAttribute('r', '3.4');
      contact.setAttribute('class', 'pivot');
      grp.appendChild(contact);
    }
    void HALF;
    // bornes
    for (const dx of [-1, 1]) {
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', String(dx * CELL));
      dot.setAttribute('cy', '0');
      dot.setAttribute('r', '3.6');
      dot.setAttribute('class', 'terminal');
      grp.appendChild(dot);
    }
    g.appendChild(grp);
  }
}
