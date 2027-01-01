import * as THREE from 'three';
import { BULB_Y_OUT, BULB_Y_REST, COLORS, makeBattery, makeLamp, makeSwitch } from '../game/models';
import type { BatteryParts, LampParts, SwitchParts } from '../game/models';
import type { ComponentDef } from '../game/types';
import type { Tutorial3DView } from './pages';
import { planWires } from '../game/wireplan';
import type { PlanPoint, PlanRect } from '../game/wireplan';

// ---------------------------------------------------------------------------
// Visualiseur 3D du tutoriel : mini-scène WebGL « en vrai » montrant la
// notion de la page avec les modèles exacts du jeu (game/models.ts). Vue
// orbitale à la souris/au doigt, rotation lente quand on n'y touche pas,
// animations pédagogiques (interrupteur qui manœuvre, ampoules qui se
// dévissent l'une après l'autre, pile qui rougit). Les pièces sont en outre
// manipulables : cliquer une ampoule la visse ou la dévisse (et arrête le
// cycle de démonstration de la page), cliquer un interrupteur manœuvre sa lame
// (et stoppe l'automatisme de cette page). Une seule instance à la fois :
// changer de page remplace la scène, fermer la modale libère le contexte WebGL.
// ---------------------------------------------------------------------------

const FOV = 32;
/** Vue initiale : la même famille d'angle que la scène de jeu. */
const DEFAULT_THETA = Math.PI / 2;
const DEFAULT_PHI = 0.92;
/** Amplitude totale de la lame d'interrupteur ouverte (comme dans le jeu). */
const BLADE_OPEN = 1.05;

interface Mounted {
  dispose(): void;
}

let mounted: Mounted | null = null;

/** État animé d'une lampe de la maquette (vissée ⇄ dévissée). */
interface LampState {
  parts: LampParts;
  /** Luminosité de base de la spec (0..1), multipliée par l'état du circuit. */
  lit: number;
  /** 1 = vissée, 0 = dévissée (cible de l'animation). */
  target: number;
  /** Luminosité réellement appliquée à la dernière frame (spec × circuit). */
  litK: number;
}

/** État animé d'un interrupteur de la maquette (lame fermée ⇄ ouverte). */
interface SwitchState {
  parts: SwitchParts;
  /** 0 = fermé, 1 = ouvert (cible de l'animation). */
  target: number;
  /** Le joueur a mis les mains dessus : plus d'automatisme sur cette pièce. */
  manual: boolean;
}

/**
 * Monte la vue 3D dans `container` (pleine largeur, hauteur fixée par le
 * CSS). Retourne false si WebGL est indisponible — l'appelant retire alors
 * le bloc et la figure SVG suffit.
 */
export function mountTutorial3D(container: HTMLElement, view: Tutorial3DView): boolean {
  disposeTutorial3D();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return false; // WebGL indisponible : la figure SVG suffira.
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const canvas = renderer.domElement;
  canvas.className = 'tutorial-fig3d-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', view.caption);
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x66737d, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(1.2, 2.2, 2.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xbfd4e0, 0.9);
  fill.position.set(-1.8, 0.8, -1.4);
  scene.add(fill);

  const content = new THREE.Group();
  scene.add(content);

  // --- pièces ------------------------------------------------------------
  const lampStates: LampState[] = [];
  const switchStates: SwitchState[] = [];
  const batteries: BatteryParts[] = [];
  /** Groupes cliquables → leur état animé (ampoule ou interrupteur). */
  const clickable = new Map<THREE.Object3D, LampState | SwitchState>();
  /** Index de pièce (séquentiel) → interrupteur correspondant. */
  const switchByPartIdx = new Map<number, SwitchState>();
  /** Index de pièce (séquentiel) → ampoule correspondante. */
  const lampByPartIdx = new Map<number, LampState>();

  view.parts.forEach((p, i) => {
    const def: ComponentDef = {
      id: `v${i}`,
      kind: p.kind,
      terms: p.kind === 'battery' ? ['neg', 'pos'] : ['a', 'b'],
    };
    const made =
      p.kind === 'battery'
        ? makeBattery(def)
        : p.kind === 'switch'
          ? makeSwitch(def)
          : makeLamp(def);
    const group = made.group;
    // Pas d'étiquette L1/B1 ici : elles servent à repérer les composants de
    // la boîte noire, pas à légender une illustration. À noter : retirer un
    // enfant PENDANT `traverse` fait lire à three.js un index devenu hors
    // plage (la longueur est figée avant la boucle) — on collecte d'abord.
    const sprites: THREE.Object3D[] = [];
    group.traverse((o) => {
      if ((o as THREE.Sprite).isSprite) sprites.push(o);
    });
    for (const s of sprites) s.parent?.remove(s);
    group.position.set(p.x, 0, p.z);
    group.rotation.y = p.rotY ?? 0;
    content.add(group);
    if (made.parts.kind === 'lamp') {
      const st: LampState = {
        parts: made.parts,
        lit: p.lit ?? 1,
        target: p.screwed === false ? 0 : 1,
        litK: p.lit ?? 1,
      };
      made.parts.progress = st.target;
      made.parts.bulb.position.y = BULB_Y_REST + (1 - st.target) * (BULB_Y_OUT - BULB_Y_REST);
      lampStates.push(st);
      lampByPartIdx.set(i, st);
      clickable.set(group, st);
    } else if (made.parts.kind === 'switch') {
      const closed = p.closed !== false;
      const st: SwitchState = { parts: made.parts, target: closed ? 0 : 1, manual: false };
      made.parts.progress = made.parts.target = st.target;
      made.parts.pivot.rotation.z = st.target * BLADE_OPEN;
      switchStates.push(st);
      switchByPartIdx.set(i, st);
      clickable.set(group, st);
    } else {
      batteries.push(made.parts);
    }
  });
  // Interrupteur animé et pile « qui chauffe » : ciblés après coup, pour que
  // l'analyse de types sache qu'ils peuvent rester absents. `toggle` est un
  // index de PIÈCE (comme la spec l'écrit), pas un rang parmi les interrupteurs.
  const toggled: SwitchState | null =
    view.toggle === undefined ? null : (switchByPartIdx.get(view.toggle) ?? null);
  const heat: BatteryParts | null = view.heat ? (batteries[0] ?? null) : null;
  /** Conductance du pont de court-circuit, recadrée chaque frame (voir tick). */
  let shortK = 0;

  // --- lumière : le courant suit les fils ---------------------------------
  // Une ampoule n'éclaire que si un chemin, des bornes de la pile jusqu'à
  // elle, passe par son filament sans croiser de coupure : un autre globe
  // dévissé, une lame levée. Tous les chemins sont énumérés une fois pour
  // toutes (les maquettes comptent au plus quatre liaisons) ; leur
  // conductance, entre 0 et 1 et continue dans l'animation, est recalculée
  // chaque frame — la lumière s'éteint en fondu, pas à coups. En série, le
  // chemin de chaque lampe traverse l'autre : retirer une ampoule éteint
  // tout le circuit. En dérivation, chaque branche a son chemin propre :
  // rien ne s'éteint à côté.
  const kindByPart = view.parts.map((p) => p.kind);
  /** Graphe des fils : sommet = borne (pièce × 2 + index), arête = liaison. */
  const adj = new Map<number, number[]>();
  const addWire = (a: number, b: number): void => {
    const la = adj.get(a);
    if (la) la.push(b);
    else adj.set(a, [b]);
  };
  for (const l of view.links) {
    const a = l.a[0] * 2 + l.a[1];
    const b = l.b[0] * 2 + l.b[1];
    addWire(a, b);
    addWire(b, a);
  }
  const hasBattery = kindByPart.includes('battery');
  /** Conductance (0..1, lisse) d'un composant traversé, selon son animation. */
  const weightOf = (pi: number): number => {
    const l = lampByPartIdx.get(pi);
    if (l) return THREE.MathUtils.clamp((l.parts.progress - 0.1) / 0.55, 0, 1);
    const s = switchByPartIdx.get(pi);
    if (s) return THREE.MathUtils.clamp((0.45 - s.parts.progress) / 0.35, 0, 1);
    return 1; // pile : la source, toujours « passante »
  };
  /** Pour chaque ampoule, ses chemins possible (listes de pièces traversées). */
  const lampPaths = new Map<number, number[][]>();
  lampByPartIdx.forEach((_st, li) => {
    const paths: number[][] = [];
    if (hasBattery) {
      const target = li * 2 + 1;
      const visited = new Set<number>([li * 2]);
      // Descente de la borne « a » vers la borne « b » en empruntant fils et
      // composants (traversés de borne à borne) ; le chemin doit franchir la
      // pile pour compter — c'est elle qui fait la différence de potentiel.
      const dfs = (node: number, onPath: number[], usedBat: boolean): void => {
        for (const m of adj.get(node) ?? []) {
          const mp = m >> 1;
          if (m === target) {
            if (usedBat) paths.push([...onPath, li]);
            continue;
          }
          if (mp === li || visited.has(m)) continue;
          const other = m ^ 1;
          if (visited.has(other)) continue;
          visited.add(m);
          visited.add(other);
          const isBat = kindByPart[mp] === 'battery';
          dfs(other, isBat ? onPath : [...onPath, mp], usedBat || isBat);
          visited.delete(m);
          visited.delete(other);
        }
      };
      dfs(li * 2, [], false);
    }
    // Vitrine (page sans pile) ou ampoule non reliée : la spec commande seule.
    if (paths.length === 0) paths.push([li]);
    lampPaths.set(li, paths);
  });

  // --- court-circuit : le pont sans récepteur qui vide la pile -------------
  // Un chemin entre les deux bornes de la pile qui ne traverse AUCUNE lampe
  // est un court-circuit : tout le courant y précipite, les lampes faute de
  // tension s'éteignent et les électrodes de la pile rougissent. Comme pour
  // les lampes, la conductance du pont suit l'animation des interrupteurs
  // qu'il franchit — lame à mi-course, le pont n'est qu'à moitié établi.
  const shortPaths: number[][] = [];
  const batIdx = kindByPart.indexOf('battery');
  if (batIdx >= 0) {
    const target = batIdx * 2 + 1;
    const visited = new Set<number>([batIdx * 2]);
    // Comme pour les lampes, on saute de borne en borne en traversant les
    // pièces — mais JAMAIS une lampe : un chemin qui traverse un récepteur
    // n'est pas un pont, c'est le circuit normal.
    const dfsShort = (node: number, onPath: number[]): void => {
      for (const m of adj.get(node) ?? []) {
        const mp = m >> 1;
        if (m === target) {
          shortPaths.push([...onPath]);
          continue;
        }
        if (mp === batIdx || kindByPart[mp] === 'lamp') continue;
        if (visited.has(m)) continue;
        const other = m ^ 1;
        if (visited.has(other)) continue;
        visited.add(m);
        visited.add(other);
        dfsShort(other, [...onPath, mp]);
        visited.delete(m);
        visited.delete(other);
      }
    };
    dfsShort(batIdx * 2, []);
  }

  // --- court-circuit partiel : le pont qui détourne UNE lampe ---------------
  // Un chemin qui contourne une lampe SANS traverser aucun récepteur ni la
  // pile est un court-circuit de cette lampe (court-circuit « partiel ») : le
  // courant prend le raccourci, la lampe détournée s'éteint faute de tension
  // à ses bornes — mais la boucle principale reste saine, aucune lampe ne
  // chauffe et les autres lampes brillent (les deux phénomènes se distinguent
  // exactement ainsi dans le solveur du jeu, stratégies `shunt` et
  // `shortCircuit`). Comme pour le pont de pile, la conductance du détour
  // suit l'animation des interrupteurs qu'il franchit.
  const lampShunts = new Map<number, number[][]>();
  for (const [li] of lampByPartIdx) {
    const paths: number[][] = [];
    const target = li * 2 + 1;
    const visited = new Set<number>([li * 2]);
    const dfsShunt = (node: number, onPath: number[]): void => {
      for (const m of adj.get(node) ?? []) {
        const mp = m >> 1;
        if (m === target) {
          paths.push([...onPath]);
          continue;
        }
        // Ni la lampe protégée, ni une autre lampe, ni la pile : un chemin
        // qui traverse l'un de ces éléments n'est pas un détour franc.
        if (mp === li || kindByPart[mp] === 'lamp' || kindByPart[mp] === 'battery') continue;
        if (visited.has(m)) continue;
        const other = m ^ 1;
        if (visited.has(other)) continue;
        visited.add(m);
        visited.add(other);
        dfsShunt(other, [...onPath, mp]);
        visited.delete(m);
        visited.delete(other);
      }
    };
    dfsShunt(li * 2, []);
    if (paths.length) lampShunts.set(li, paths);
  }

  // Socle en bois : ancre les pièces comme le plateau du jeu. Il s'étend
  // aussi sous les ventres des câbles (calculés juste après), pour qu'aucun
  // fil ne flotte hors du bois.
  const partsBox = new THREE.Box3().setFromObject(content);

  // --- fils : câbles de maquette posés à plat, en contournant les pièces ----
  // Un schéma sans croisement se câble à plat : `planWires` trouve pour chaque
  // fil un chemin dans le plan qui passe entre les pièces sans jamais les
  // survoler, chaque câble posé devenant obstacle pour les suivants (les
  // câbles ne se croisent donc jamais non plus). Le câble 3D suit ce chemin à
  // une altitude unique, avec de courtes descentes vers les bornes. Si le
  // routage échouait (configuration impossible à plat), on retombe sur un arc
  // aérien — visible et signalé, plutôt qu'un câble traversant les pièces.
  scene.updateMatrixWorld(true);
  /** Altitude unique de tous les câbles (les ancres de borne sont vers 0,14). */
  const WIRE_Y = 0.12;
  interface End {
    pos: THREE.Vector3;
    dir: [number, number];
    /** Dessus du capot de borne (là où la cosse du fil vient se visser). */
    cap: THREE.Vector3;
    /** Rang d'empilement quand plusieurs fils partagent la même borne. */
    stack: number;
  }
  const endOf = (partIdx: number, termIdx: number): End => {
    const group = content.children[partIdx];
    if (!group) throw new Error(`vue 3D du tutoriel : pièce ${partIdx} absente`);
    let n = -1;
    let found: { pos: THREE.Vector3; dir: [number, number]; cap: THREE.Vector3 } | null = null;
    group.traverse((o) => {
      if (o.userData['terminal'] === undefined) return;
      n++;
      if (n === termIdx && !found) {
        const pos = o.localToWorld((o.userData['wireAnchor'] as THREE.Vector3).clone());
        // La sortie du fil est l'horizontale « borne → ancre ».
        const d = pos.clone().sub(o.getWorldPosition(new THREE.Vector3()));
        d.y = 0;
        if (d.lengthSq() < 1e-9) d.set(1, 0, 0);
        else d.normalize();
        // Capot de la borne (makeTerminal) : galette laiton centrée en y 0,082.
        found = { pos, dir: [d.x, d.z], cap: o.localToWorld(new THREE.Vector3(0, 0.088, 0)) };
      }
    });
    if (!found) throw new Error(`vue 3D du tutoriel : borne ${termIdx} introuvable`);
    return found;
  };
  const ends: End[] = [];
  const stackByTerminal = new Map<string, number>();
  for (const link of view.links) {
    // Deux fils sur la même borne (dérivation) : chacun aura sa cosse, la
    // seconde posée sur la première, comme une vraie pile de cosses sous un
    // capot. On numérote les rangs au fil des extrémités rencontrées.
    const mkEnd = (p: number, t: number): End => {
      const key = `${p}:${t}`;
      const stack = stackByTerminal.get(key) ?? 0;
      stackByTerminal.set(key, stack + 1);
      return { ...endOf(p, t), stack };
    };
    ends.push(mkEnd(link.a[0]!, link.a[1]!), mkEnd(link.b[0]!, link.b[1]!));
  }
  // Empreintes au sol des pièces = obstacles du routage ; la zone de routage
  // est l'empreinte de tout le monde, largement étendue pour laisser aux
  // câbles la place de passer derrière les pièces.
  const obstacles: PlanRect[] = [];
  const partsBounds = new THREE.Box3();
  for (const child of content.children) {
    const b = new THREE.Box3().setFromObject(child);
    if (b.isEmpty()) continue;
    partsBounds.union(b);
    obstacles.push({
      x0: b.min.x - 0.015,
      z0: b.min.z - 0.015,
      x1: b.max.x + 0.015,
      z1: b.max.z + 0.015,
    });
  }
  /**
   * Couloir de sortie percé le long de la broche : une pièce pivotée a une
   * empreinte alignée plus large qu'elle, qui avale parfois ses propres
   * ancres ; sans couloir, le routeur ne trouverait aucun départ libre sur
   * l'axe de sortie du fil.
   */
  const stubRect = (e: End): PlanRect => {
    const bx = e.pos.x + e.dir[0] * 0.52;
    const bz = e.pos.z + e.dir[1] * 0.52;
    const ax = e.pos.x - e.dir[0] * 0.03;
    const az = e.pos.z - e.dir[1] * 0.03;
    return {
      x0: Math.min(ax, bx) - 0.08,
      z0: Math.min(az, bz) - 0.08,
      x1: Math.max(ax, bx) + 0.08,
      z1: Math.max(az, bz) + 0.08,
    };
  };
  let routes: Array<PlanPoint[] | null> = view.links.map(() => null);
  if (view.links.length > 0 && !partsBounds.isEmpty()) {
    const m = 0.42;
    const res = planWires({
      rect: {
        x0: partsBounds.min.x - m,
        z0: partsBounds.min.z - m,
        x1: partsBounds.max.x + m,
        z1: partsBounds.max.z + m,
      },
      pins: ends.map((e) => ({
        x: e.pos.x,
        z: e.pos.z,
        dir: e.dir as readonly [number, number],
        stub: stubRect(e),
      })),
      obstacles,
      connections: view.links.map((_, i) => [2 * i, 2 * i + 1] as [number, number]),
      // Grille fine : le blocage des cellules se mesure au carré de cellule
      // (pas au seul centre) — à 0,055 cette marge écrasait les couloirs
      // serrés des maquettes.
      cell: 0.03,
    });
    routes = res.routes;
    if (!res.ok) {
      console.warn('tutoriel 3D : routage planaire incomplet, un câble passera par un arc aérien');
    }
  }
  /** Câble à plat : ancre A → chemin plan (alt. WIRE_Y) → ancre B, coins doux. */
  const flatCurve = (a: End, b: End, route: PlanPoint[]) => {
    const pts: THREE.Vector3[] = [a.pos.clone()];
    for (let i = 1; i < route.length - 1; i++)
      pts.push(new THREE.Vector3(route[i]!.x, WIRE_Y, route[i]!.z));
    pts.push(b.pos.clone());
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const shadow = new THREE.Box3();
    for (const p of route) shadow.expandByPoint(new THREE.Vector3(p.x, 0, p.z));
    return { curve, shadow };
  };
  /** Retombée si le routage à plat échoue : arc aérien au-dessus du plateau. */
  const arcCurve = (a: THREE.Vector3, b: THREE.Vector3, lift: number) => {
    const ra = a.clone();
    const rb = b.clone();
    ra.y = Math.max(lift, a.y + 0.05);
    rb.y = Math.max(lift, b.y + 0.05);
    const curve = new THREE.CatmullRomCurve3([a, ra, rb, b], false, 'catmullrom', 0.4);
    const shadow = new THREE.Box3();
    for (const p of curve.getPoints(16)) shadow.expandByPoint(new THREE.Vector3(p.x, 0, p.z));
    return { curve, shadow };
  };
  // Les fils reprennent la palette du jeu (rouge, bleu, noir, brun) : sur le
  // bois, un gris uniforme serait illisible et les boucles se démêlent mieux
  // avec des teintes alternées.
  const WIRE_COLORS = [0x9c2f24, 0x27405e, 0x2c2c30, 0x6b4a1e];
  // Gamme des fils du pont de court-circuit : rouge sombre d'avertissement
  // (froid) → orange rouge incandescent (chaud), portée par tick.
  const WIRE_COLD = new THREE.Color(0x6d1414);
  const WIRE_HOT = new THREE.Color(0xff5a32);
  let plainWire = 0;
  /** false si au moins un câble a dû passer par un arc (routage incomplet). */
  let flatWires = true;
  const wires: {
    curve: THREE.Curve<THREE.Vector3>;
    mat: THREE.MeshStandardMaterial;
    danger: boolean;
  }[] = [];
  const deckBox = partsBox.clone();
  view.links.forEach((link, wi) => {
    const a = ends[2 * wi]!;
    const b = ends[2 * wi + 1]!;
    const route = routes[wi];
    let made: { curve: THREE.Curve<THREE.Vector3>; shadow: THREE.Box3 };
    if (route) {
      made = flatCurve(a, b, route);
    } else {
      flatWires = false;
      made = arcCurve(a.pos, b.pos, 0.17 + 0.08 * wi);
    }
    deckBox.union(made.shadow);
    // Couleur : celle imposée par la spec (les deux fils d'une même boucle
    // de dérivation portent la même teinte), sinon la palette qui tourne.
    const ci = link.color ?? plainWire++;
    const mat = link.danger
      ? new THREE.MeshStandardMaterial({
          color: 0xd32f2f,
          roughness: 0.4,
          emissive: 0xd32f2f,
          emissiveIntensity: 0.45,
        })
      : new THREE.MeshStandardMaterial({
          color: WIRE_COLORS[ci % WIRE_COLORS.length],
          roughness: 0.5,
          metalness: 0.05,
        });
    wires.push({ curve: made.curve, mat, danger: !!link.danger });
  });

  const pw = Math.max(0.55, deckBox.max.x - deckBox.min.x + 0.34);
  const pd = Math.max(0.55, deckBox.max.z - deckBox.min.z + 0.34);
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(pw, 0.035, pd),
    new THREE.MeshStandardMaterial({ color: COLORS.tray, roughness: 0.62 }),
  );
  plate.position.set(
    (deckBox.min.x + deckBox.max.x) / 2,
    -0.019,
    (deckBox.min.z + deckBox.max.z) / 2,
  );
  const plateEdge = new THREE.Mesh(
    new THREE.BoxGeometry(pw + 0.05, 0.022, pd + 0.05),
    new THREE.MeshStandardMaterial({ color: COLORS.trayEdge, roughness: 0.7 }),
  );
  plateEdge.position.set(plate.position.x, -0.047, plate.position.z);
  content.add(plate, plateEdge);
  for (const w of wires) {
    const radius = w.danger ? 0.016 : 0.013;
    content.add(new THREE.Mesh(new THREE.TubeGeometry(w.curve, 40, radius, 8), w.mat));
  }

  // --- cosses : chaque extrémité de fil est vissée sous le capot de sa borne --
  // Anneau laiton plat enserrant le capot + languette sur laquelle le fil
  // vient se poser, orientée selon la sortie du fil. Quand plusieurs fils
  // partagent la même borne, leurs cosses s'empilent sous le capot.
  const cosseRingGeo = new THREE.TorusGeometry(0.028, 0.005, 8, 22);
  cosseRingGeo.rotateX(-Math.PI / 2); // à plat, collée au capot
  const cosseTabGeo = new THREE.BoxGeometry(0.075, 0.005, 0.022);
  const cosseMat = new THREE.MeshStandardMaterial({
    color: COLORS.brass,
    metalness: 0.85,
    roughness: 0.3,
  });
  for (const e of ends) {
    const g = new THREE.Group();
    const tab = new THREE.Mesh(cosseTabGeo, cosseMat);
    tab.position.set(0.06, 0.001, 0);
    g.add(new THREE.Mesh(cosseRingGeo, cosseMat), tab);
    // Langue pointant vers la sortie du fil (+X local après rotation Y).
    g.rotation.y = -Math.atan2(e.dir[1], e.dir[0]);
    g.position.copy(e.cap);
    g.position.y += 0.003 + e.stack * 0.0065;
    content.add(g);
  }

  // --- caméra -------------------------------------------------------------
  // Boîte englobante finale : pièces + socle + fils, mesurée à l'enveloppe
  // des animations (ampoule dévissée, lame levée, lame à mi-course) pour que
  // visser une ampoule ou manœuvrer un interrupteur ne change jamais le
  // cadrage — comme dans la scène de jeu.
  const measure = (): THREE.Box3 => {
    content.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(content);
  };
  const posePoses = (bulbY: number, bladeZ: number): void => {
    for (const l of lampStates) l.parts.bulb.position.y = bulbY;
    for (const s of switchStates) s.parts.pivot.rotation.z = bladeZ;
  };
  const box = measure();
  posePoses(BULB_Y_OUT, BLADE_OPEN);
  box.union(measure());
  posePoses(BULB_Y_REST, BLADE_OPEN / 2); // la rotation d'une lame n'est pas convexe
  box.union(measure());
  posePoses(BULB_Y_REST, 0);
  box.union(measure());
  // Retour à la pose réelle des pièces (état de départ de la spec).
  for (const l of lampStates) {
    l.parts.bulb.position.y = BULB_Y_REST + (1 - l.parts.progress) * (BULB_Y_OUT - BULB_Y_REST);
  }
  for (const s of switchStates) s.parts.pivot.rotation.z = s.parts.progress * BLADE_OPEN;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 20);
  const target = center.clone();
  let theta = DEFAULT_THETA;
  let phi = DEFAULT_PHI;
  let fitDist = 2;
  let userZoom = 1;

  // Cadrage « tout contenu visible » : on projette la demi-boîte englobante
  // sur les axes de l'image pour l'angle de vue COURANT, recalculé à chaque
  // image — pendant la rotation lente la caméra avance et recule en douceur,
  // sans jamais rien rogner. La caméra plonge sous un angle : l'empreinte au
  // sol occupe aussi de la hauteur d'image (facteur cos phi).
  const refit = () => {
    const vFov = (camera.fov * Math.PI) / 180;
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const sx = size.x / 2;
    const sy = size.y / 2;
    const sz = size.z / 2;
    const ct = Math.abs(Math.cos(theta));
    const st = Math.abs(Math.sin(theta));
    const hHalf = st * sx + ct * sz;
    const vHalf = Math.sin(phi) * sy + Math.cos(phi) * (ct * sx + st * sz);
    fitDist = Math.max(vHalf / Math.tan(vFov / 2), hHalf / Math.tan(hFov / 2)) * 1.12 + 0.22;
  };

  let needsResize = true;
  let lastW = 0;
  let lastH = 0;
  const resize = (): boolean => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return false;
    if (w === lastW && h === lastH) return false;
    lastW = w;
    lastH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    refit();
    return true;
  };
  const ro = new ResizeObserver(() => {
    needsResize = true;
  });
  ro.observe(container);

  // --- interactions orbitales + clics sur les pièces ------------------------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  /** Pièce manipulable (ampoule ou interrupteur) sous le pointeur, ou null. */
  const pickPiece = (clientX: number, clientY: number): LampState | SwitchState | null => {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const hit of ray.intersectObjects(content.children, true)) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj && !obj.userData['interactive']) obj = obj.parent;
      if (!obj) continue; // plateau, câble : ça ne mange pas de pain
      const info = obj.userData['interactive'] as { kind: string };
      if (info.kind !== 'lamp' && info.kind !== 'switch') return null; // la pile s'observe
      return clickable.get(obj) ?? null;
    }
    return null;
  };

  let dragging = false;
  let px = 0;
  let py = 0;
  let downX = 0;
  let downY = 0;
  let downAt = 0;
  let lastInteract = 0;
  // Cycle de démonstration des ampoules (pages série et dérivation) :
  // A levée, A baissée, B levée, B baissée… ; le premier clic sur une ampoule
  // rend la main au joueur, comme pour la lame de l'interrupteur.
  const screwDemo = view.screwCycle === true && lampStates.length > 0;
  let demoStopped = false;
  let demoIdx = 0;
  const onDown = (e: PointerEvent) => {
    dragging = true;
    px = downX = e.clientX;
    py = downY = e.clientY;
    downAt = performance.now();
    lastInteract = clock.elapsedTime;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) {
      // Le survol d'une pièce manipulable se voit (comme dans le jeu).
      canvas.style.cursor = pickPiece(e.clientX, e.clientY) ? 'pointer' : '';
      return;
    }
    theta -= (e.clientX - px) * 0.008;
    phi = Math.min(1.5, Math.max(0.25, phi - (e.clientY - py) * 0.006));
    px = e.clientX;
    py = e.clientY;
    lastInteract = clock.elapsedTime;
  };
  const onUp = (e: PointerEvent) => {
    dragging = false;
    // Un « clic » (peu bougé, court) sur une ampoule ou un interrupteur le
    // manœuvre ; tout le reste du temps le geste tire la caméra.
    const movedPx = Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY);
    if (movedPx > 6 || performance.now() - downAt > 600) return;
    const piece = pickPiece(e.clientX, e.clientY);
    if (!piece) return;
    lastInteract = clock.elapsedTime;
    if ('lit' in piece) {
      piece.target = piece.target === 1 ? 0 : 1;
      demoStopped = true; // le joueur prend la main sur le cycle des ampoules
    } else {
      piece.target = piece.target === 0 ? 1 : 0;
      piece.manual = true; // le joueur a pris la main : plus d'automatisme
    }
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    userZoom = Math.min(1.8, Math.max(0.55, userZoom * Math.exp(e.deltaY * 0.0012)));
    lastInteract = clock.elapsedTime;
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // Pont de debug pour les scripts de fumée (comme __pick/__goto dans le jeu)
  // : état interne des pièces manipulables, sans dépendre des pixels.
  (window as unknown as { __tut3dState?: unknown })['__tut3dState'] = (): {
    lamps: { progress: number; target: number; lit: number }[];
    switches: { progress: number; target: number; manual: boolean }[];
    /** Centre écran de chaque pièce cliquable (pour viser un clic réel). */
    pieces: { kind: 'lamp' | 'switch'; x: number; y: number }[];
    /** true si tous les câbles suivent un tracé planaire (aucun arc). */
    flatWires: boolean;
    /** Couleur (0xRRGGBB) de chaque câble, dans l'ordre des liens de la vue. */
    wireColors: number[];
    /** Distance de la caméra donnée par le cadrage automatique. */
    fit: number;
    /** Conductance du pont de court-circuit (0 = pas de pont, 1 = pont établi). */
    short: number;
    /** Lueur du premier fil « danger » (0 = froid, ~0,9 = incandescent). */
    dangerGlow: number;
  } => {
    const rect = canvas.getBoundingClientRect();
    const pieces: { kind: 'lamp' | 'switch'; x: number; y: number }[] = [];
    for (const [group, st] of clickable) {
      const c = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3());
      c.project(camera);
      pieces.push({
        kind: 'lit' in st ? 'lamp' : 'switch',
        x: rect.left + ((c.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - c.y) / 2) * rect.height,
      });
    }
    return {
      lamps: lampStates.map((l) => ({ progress: l.parts.progress, target: l.target, lit: l.litK })),
      switches: switchStates.map((s) => ({
        progress: s.parts.progress,
        target: s.target,
        manual: s.manual,
      })),
      pieces,
      flatWires,
      wireColors: wires.map((w) => w.mat.color.getHex()),
      // Distance caméra recalculée par le cadrage automatique : plus elle est
      // petite, moins la scène « dézoome » (comparaison de dispositions).
      fit: fitDist,
      short: shortK,
      dangerGlow: wires.find((w) => w.danger)?.mat.emissiveIntensity ?? 0,
    };
  };

  // Petit liseré qui dit ce qu'on peut toucher dans cette maquette.
  let hint: HTMLElement | null = null;
  if (lampStates.length || switchStates.length) {
    hint = document.createElement('div');
    hint.className = 'tutorial-fig3d-hint';
    hint.textContent = screwDemo
      ? 'La démo dévisse les ampoules l’une après l’autre — clique une ampoule pour prendre la main.'
      : lampStates.length && switchStates.length
        ? 'Clique sur l’ampoule pour la dévisser, sur l’interrupteur pour manœuvrer la lame.'
        : lampStates.length
          ? 'Clique sur l’ampoule pour la dévisser et la revisser.'
          : 'Clique sur l’interrupteur pour manœuvrer la lame.';
    container.appendChild(hint);
  }

  // --- boucle d'animation ---------------------------------------------------
  const clock = new THREE.Clock();
  let nextFlip = 2.4;
  let raf = 0;
  let running = true;

  const setLampLit = (parts: LampParts, k: number) => {
    if (k > 0.004) {
      parts.light.intensity = 3.2 * k + 0.1;
      parts.filamentMat.emissiveIntensity = 0.4 + 3 * k;
      parts.glowMat.opacity = 0.65 * k;
    } else {
      parts.light.intensity = 0;
      parts.filamentMat.emissiveIntensity = 0;
      parts.glowMat.opacity = 0;
    }
  };

  const tick = () => {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, clock.getDelta());
    const t = clock.elapsedTime;
    if (needsResize && resize()) needsResize = false;
    if (lastW === 0 || document.hidden) return; // pas encore de taille utile

    const k = Math.min(1, dt * 9);
    // Interrupteur automatique de la page : bascule en boucle tant que le
    // joueur ne l'a pas pris en main.
    if (toggled && !toggled.manual) {
      if (Math.abs(toggled.target - toggled.parts.progress) < 0.005 && t > nextFlip) {
        toggled.target = toggled.target === 0 ? 1 : 0;
        nextFlip = t + 1.8;
      }
    }
    // Cycle des ampoules : la lampe courante se dévisse puis se revisse, on
    // passe à la suivante, et on recommence — l'équivalent ampoule par
    // ampoule de la lame qui manœuvre sur la page « interrupteur ».
    if (screwDemo && !demoStopped) {
      const l = lampStates[demoIdx]!;
      if (Math.abs(l.target - l.parts.progress) < 0.005 && t > nextFlip) {
        l.target = l.target === 1 ? 0 : 1;
        if (l.target === 1) demoIdx = (demoIdx + 1) % lampStates.length;
        nextFlip = t + 1.8;
      }
    }
    for (const s of switchStates) {
      s.parts.progress += (s.target - s.parts.progress) * k;
      s.parts.pivot.rotation.z = s.parts.progress * BLADE_OPEN;
    }
    for (const l of lampStates) {
      l.parts.progress += (l.target - l.parts.progress) * k;
      l.parts.bulb.position.y = BULB_Y_REST + (1 - l.parts.progress) * (BULB_Y_OUT - BULB_Y_REST);
    }
    // Conductance du pont de court-circuit (0 = rien ne shunte la pile,
    // 1 = pont entièrement conducteur) : le max des chemins sans récepteur
    // énumérés à la construction, pondéré par l'ouverture des lames.
    shortK = 0;
    for (const path of shortPaths) {
      let w = 1;
      for (const pi of path) w *= weightOf(pi);
      if (w > shortK) shortK = w;
    }
    // Les lampes obéissent au circuit : chacune s'éteint quand son chemin
    // jusqu'à la pile est coupé — son propre globe ou celui d'une lampe en
    // série dévissée, une lame levée sur son passage ; en dérivation, les
    // branches restent indépendantes. Et si un pont sans récepteur shunte
    // la pile, le courant ne passe plus dans les lampes : elles s'éteignent.
    // Une lampe peut aussi être court-circuitée SANS shunter la pile : le
    // détour franc qui contourne ses bornes (lampShunts) l'éteint, elle, et
    // elle seule — les autres lampes et la pile vont bien.
    for (const [li, st] of lampByPartIdx) {
      let best = 0;
      for (const path of lampPaths.get(li)!) {
        let w = 1;
        for (const pi of path) w *= weightOf(pi);
        if (w > best) best = w;
      }
      let shuntK = 0;
      for (const path of lampShunts.get(li) ?? []) {
        let w = 1;
        for (const pi of path) w *= weightOf(pi);
        if (w > shuntK) shuntK = w;
      }
      st.litK = st.lit * best * (1 - shortK) * (1 - shuntK);
      setLampLit(st.parts, st.litK);
    }
    if (heat) {
      // Le court-circuit fait osciller l'incandescence des électrodes : assez
      // fort pour que l'effet Joule se voie à travers le verre des bacques.
      // Pont ouvert = plus rien ne chauffe ; la rampe suit la lame qui tombe.
      const h = shortK * (0.55 + 0.3 * Math.sin(t * 3.1));
      for (const m of heat.heatMats) m.emissiveIntensity = h;
    }
    // Les fils du pont chauffent avec lui : l'énorme courant qui les traverse
    // les porte au rouge (effet Joule dans les fils), au rythme des électrodes
    // de la pile — teinte comprise, sinon la lueur diffuse suffirait à masquer
    // la nuance sous la lumière de la lampe. Pont coupé par la lame levée, le
    // pont retrouve un rouge sombre de simple avertissement — et l'interrupteur
    // fermé, lui, ne chauffe pas : sa résistance est si faible qu'il ne
    // dissipe presque rien.
    for (const w of wires) {
      if (!w.danger) continue;
      const heat = Math.min(1, shortK * (0.8 + 0.3 * Math.sin(t * 3.1)));
      w.mat.emissiveIntensity = 0.05 + heat * 0.85;
      w.mat.color.copy(WIRE_COLD).lerp(WIRE_HOT, heat);
    }
    if (!dragging && t - lastInteract > 2.5) theta += dt * 0.22;

    // Cadrage continu : suit l'angle courant (rotation, orbite utilisateur).
    refit();
    const r = fitDist * userZoom;
    camera.position.set(
      target.x + r * Math.sin(phi) * Math.cos(theta),
      target.y + r * Math.cos(phi),
      target.z + r * Math.sin(phi) * Math.sin(theta),
    );
    camera.lookAt(target);
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(tick);

  mounted = {
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      delete (window as unknown as { __tut3dState?: unknown })['__tut3dState'];
      hint?.remove();
      canvas.parentElement?.removeChild(canvas);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
        for (const one of list) {
          const tex = (one as THREE.MeshStandardMaterial).map;
          if (tex) tex.dispose();
          one.dispose();
        }
      });
      renderer.dispose();
    },
  };
  return true;
}

/** Libère la vue 3D courante (changement de page, fermeture de la modale). */
export function disposeTutorial3D(): void {
  mounted?.dispose();
  mounted = null;
}
