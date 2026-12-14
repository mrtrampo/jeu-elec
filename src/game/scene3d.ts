import * as THREE from 'three';
import type { ComponentDef } from './types';
import { terminalRef } from './types';
import { applyBackdrop, FLOOR_Y, type Backdrop, type BackdropName, type LightRig } from './backdrops';

/** Interface d'affichage 3D : la scène Three.js est pilotée depuis main.ts. */
export interface Scene3D {
  registerLamp(def: ComponentDef, pos: [number, number, number], onAction: () => void): void;
  registerSwitch(def: ComponentDef, pos: [number, number, number], onAction: () => void): void;
  registerBattery(
    def: ComponentDef,
    pos: [number, number, number],
    orientation: [number, number, number],
  ): void;
  /** Applique l'état logique (interrupteurs fermés, ampoules vissées, courants). */
  updateState(states: Record<string, { closed?: boolean; screwed?: boolean }>, currents: Record<string, number>): void;
  /** Fait clignoter les fils de la liaison révélée, puis met à jour l'état. */
  flashWire(a: string, b: string): void;
  /** Ouvre la boîte : les fils cachés sont posés SUR le plateau. */
  revealWires(links: [string, string][], durationMs?: number): void;
  /**
   * Photo JPEG (data URL) du plateau prise hors animation : vue plongeante du
   * dessus, le plateau entier visible, la vue à l'écran n'est pas modifiée.
   */
  capturePhoto(): string;
  /** Change le décor d'ambiance. */
  setBackdrop(name: BackdropName): void;
  /** Ramène doucement la caméra à sa vue initiale (face, légèrement plongée). */
  resetView(): void;
  /**
   * Recentre la boîte dans la zone visible et ajuste le zoom pour que la
   * scène entière y tienne. `x`/`y` : centre de la zone libre en fractions de
   * fenêtre (x vers la droite, y vers le haut) ; `w`/`h` : taille de cette
   * zone en fractions de fenêtre.
   */
  setViewFocus(x: number, y: number, w: number, h: number): void;
  /** État de la caméra (diagnostic/test) : distance, zone libre et empreinte écran du contenu. */
  debugView(): {
    radius: number;
    zoom: number;
    areaW: number;
    areaH: number;
    aspect: number;
    focus: { x: number; y: number };
    bounds: { x0: number; x1: number; y0: number; y1: number };
  };
  /** Composant sous le curseur (pour l'invite de clic), ou null. */
  pickInfo(clientX: number, clientY: number): { kind: string; id: string } | null;
  dispose(): void;
}

const NOMINAL_CURRENT = 0.1;
/** Luminosité perçue : puissance relative (I / I_nom)². */
function brightness(current: number): number {
  const r = Math.abs(current) / NOMINAL_CURRENT;
  return Math.min(1, r * r);
}

/** Teinte d'incandescence (rouge sombre) des pièces qui chauffent par effet
 * Joule ; l'intensité de l'émission porte la température. */
const HEAT_EMISSIVE = 0xff3208;

/**
 * Échauffement normalisé (0..1) d'une pièce traversée par un courant I : elle
 * commence à tiédir à 500 mA — le circuit le plus gourmand du jeu (quatre
 * lampes en parallèle) n'atteint que 0,4 A — et rougeoie à 1 A, le seuil de
 * court-circuit. Le rougissement visible signale donc exactement les situations
 * que le solveur déclare dangereuses.
 */
function heatLevel(current: number): number {
  const t = Math.min(1, Math.max(0, (Math.abs(current) - 0.5) / 0.5));
  return t * t * (3 - 2 * t);
}

const COLORS = {
  tray: 0x8a5a33,
  trayEdge: 0x5e3a1d,
  socket: 0xd8d2c6,
  brass: 0xc8a24a,
  copper: 0xb0673a,
  zinc: 0x8f969c,
  porcelain: 0xe9e3d5,
  wood: 0x6e4a26,
  glass: 0xcfe3e0,
  acid: 0xcfe0c0,
  wire: 0x9c2f24,
};

// Les ampoules se vissent verticalement : le bulbe est maintenu par un écrou.
export const BULB_Y_REST = 0.07;
export const BULB_Y_OUT = 0.34;

interface LampParts {
  kind: 'lamp';
  bulb: THREE.Group;
  filamentMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
  progress: number;
  target: number;
  onAction: () => void;
}

interface SwitchParts {
  kind: 'switch';
  pivot: THREE.Group;
  progress: number;
  target: number;
  onAction: () => void;
  /** Matériaux traversés par le courant (lame, mâchoires, contacts) : ils
   * rougissent sous un courant de court-circuit (effet Joule). */
  heatMats: THREE.MeshStandardMaterial[];
  heat: number;
  heatTarget: number;
}

interface BatteryParts {
  kind: 'battery';
  /** Électrodes et liaisons internes : la résistance interne de la pile est
   * la première chose qui chauffe quand elle débite en court-circuit. */
  heatMats: THREE.MeshStandardMaterial[];
  heat: number;
  heatTarget: number;
}

type ComponentParts = LampParts | SwitchParts | BatteryParts;

interface Animated {
  update(dt: number): void;
}

function makeCyl(
  rTop: number,
  rBottom: number,
  h: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, 24), mat);
  m.position.set(x, y, z);
  return m;
}

function makeBox(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

/** Borne de raccord : socle porcelaine + poteau laiton ; sert de cible de clic. */
function makeTerminal(
  id: string,
  dir: [number, number, number],
  polarity: '+' | '-' | null,
): THREE.Group {
  const g = new THREE.Group();
  const porcelain = new THREE.MeshStandardMaterial({ color: COLORS.porcelain, roughness: 0.55 });
  const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.85, roughness: 0.3 });
  g.add(makeCyl(0.034, 0.04, 0.035, porcelain, 0, 0.018, 0));
  g.add(makeCyl(0.013, 0.013, 0.05, brass, 0, 0.055, 0));
  g.add(makeCyl(0.02, 0.02, 0.012, brass, 0, 0.082, 0));
  if (polarity) {
    const sign = new THREE.Mesh(
      new THREE.TorusGeometry(0.028, 0.006, 10, 22),
      new THREE.MeshStandardMaterial({
        color: polarity === '+' ? 0xc23b2e : 0x263238,
        roughness: 0.5,
      }),
    );
    sign.rotation.x = Math.PI / 2;
    sign.position.y = 0.036;
    g.add(sign);
  }
  g.userData['terminal'] = id;
  g.userData['wireAnchor'] = new THREE.Vector3(dir[0] * 0.1, 0.09, dir[2] * 0.1);
  return g;
}

function makeLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(20,20,24,0.78)';
  ctx.beginPath();
  ctx.roundRect(6, 6, 84, 36, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 48, 25);
  const tex = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
  );
  sprite.scale.set(0.18, 0.09, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/** Ampoule à filament : douelle porcelaine, capot, bulbe en verre, stem, filament. */
function makeLamp(def: ComponentDef): { group: THREE.Group; parts: LampParts } {
  const group = new THREE.Group();
  const socket = new THREE.Group();
  const porcelain = new THREE.MeshStandardMaterial({ color: COLORS.socket, roughness: 0.45 });
  const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.9, roughness: 0.25 });
  const darkBrass = new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: 0.85, roughness: 0.45 });

  // douille : embase + collier fileté
  socket.add(makeCyl(0.09, 0.1, 0.05, porcelain, 0, 0.025, 0));
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.055, 20, 1, true), darkBrass);
  collar.position.y = 0.075;
  socket.add(collar);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.008, 10, 24), brass);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.103;
  socket.add(ring);

  // groupe « ampoule » (vis / dévisse) : capot + bulbe + filament
  const bulb = new THREE.Group();
  bulb.position.y = BULB_Y_REST;

  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.04, 0.06, 20), darkBrass);
  shell.position.y = 0.03;
  bulb.add(shell);
  // Filetage du capon : filet de laiton brillant roulé en spirale (les reliefs
  // accrochent la lumière, le fond de rainure reste sombre), visible quand
  // l'ampoule est dévissée ou en cours de révélation.
  const threadPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 132; i++) {
    const t = i / 132;
    const a = t * 6 * Math.PI * 2;
    threadPts.push(new THREE.Vector3(Math.cos(a) * 0.0425, 0.004 + t * 0.054, Math.sin(a) * 0.0425));
  }
  bulb.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(threadPts), 170, 0.0046, 6, false),
      brass,
    ),
  );
  // Couronne isolante noir + plot de contact sous le capon, comme sur une vraie ampoule.
  bulb.add(makeCyl(0.04, 0.04, 0.007, new THREE.MeshStandardMaterial({ color: 0x241f1a, roughness: 0.75 }), 0, -0.002, 0));
  bulb.add(makeCyl(0.015, 0.015, 0.009, brass, 0, -0.01, 0));
  const tip = makeCyl(0.016, 0.02, 0.014, brass, 0, 0.062, 0);
  bulb.add(tip);

  // Bulbe en verre (profil tourné) : col court, épaules, puis globe sphérique
  // au sommet arrondi — la silhouette des ampoules de lampe de poche.
  const profile = [
    new THREE.Vector2(0.03, 0.052),
    new THREE.Vector2(0.031, 0.066),
    new THREE.Vector2(0.037, 0.078),
    new THREE.Vector2(0.048, 0.09),
    new THREE.Vector2(0.058, 0.104),
    new THREE.Vector2(0.066, 0.12),
    new THREE.Vector2(0.071, 0.138),
    new THREE.Vector2(0.073, 0.155),
    new THREE.Vector2(0.0715, 0.172),
    new THREE.Vector2(0.0665, 0.188),
    new THREE.Vector2(0.0575, 0.202),
    new THREE.Vector2(0.045, 0.214),
    new THREE.Vector2(0.029, 0.223),
    new THREE.Vector2(0.013, 0.2285),
    new THREE.Vector2(0, 0.23),
  ];
  const glassMat = new THREE.MeshStandardMaterial({
    color: COLORS.glass,
    transparent: true,
    opacity: 0.24,
    roughness: 0.05,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.LatheGeometry(profile, 40), glassMat);
  bulb.add(glass);

  // tige de verre + plateaux, centrés dans le globe
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xe8f2ef, roughness: 0.2, transparent: true, opacity: 0.7 });
  bulb.add(makeCyl(0.008, 0.011, 0.08, stemMat, 0, 0.09, 0));
  bulb.add(makeCyl(0.026, 0.026, 0.006, stemMat, 0, 0.133, 0));

  // fils de support + filament en zigzag (source de lumière)
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x5a5a5a, metalness: 0.7, roughness: 0.4 });
  bulb.add(makeCyl(0.0025, 0.0025, 0.05, wireMat, -0.017, 0.158, 0));
  bulb.add(makeCyl(0.0025, 0.0025, 0.05, wireMat, 0.017, 0.158, 0));
  const filamentPts: THREE.Vector3[] = [];
  const nZig = 9;
  for (let i = 0; i <= nZig; i++) {
    const t = i / nZig;
    filamentPts.push(
      new THREE.Vector3(-0.017 + t * 0.034, 0.166 + (i % 2 === 0 ? 0.007 : 0.018), 0),
    );
  }
  const filamentCurve = new THREE.CatmullRomCurve3(filamentPts);
  // Filament éteint = simple fil sombre. S'il émettait un peu de lumière
  // (même 0,05), le joueur verrait une « pastille orange » dans une ampoule
  // hors circuit et croirait à un signal — quand une autre lampe, allumée
  // près d'elle, vient en plus réchauffer la scène.
  const filamentMat = new THREE.MeshStandardMaterial({
    color: 0x5c4a3e,
    emissive: 0xffa032,
    emissiveIntensity: 0,
    roughness: 0.6,
  });
  const filament = new THREE.Mesh(new THREE.TubeGeometry(filamentCurve, 40, 0.0032, 6, false), filamentMat);
  bulb.add(filament);

  // halo additif (légèrement au-dessus du filament)
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffc76b,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), glowMat);
  glow.position.y = 0.17;
  bulb.add(glow);

  const light = new THREE.PointLight(0xffc978, 0, 2.6, 1.6);
  light.position.y = 0.17;
  bulb.add(light);

  // étiquette L1 / L2, hors groupe animé, bien lisible au-dessus
  const label = makeLabel(def.label ?? def.id);
  label.position.set(0, BULB_Y_OUT + 0.3, 0);
  group.add(socket, bulb, label);

  const terminals = def.terms.map((t, i) =>
    makeTerminal(terminalRef(def.id, t), i === 0 ? [-1, 0, 0] : [1, 0, 0], null),
  );
  terminals[0]!.position.set(-0.1, 0.045, 0);
  terminals[1]!.position.set(0.1, 0.045, 0);
  group.add(...terminals);

  group.userData['interactive'] = { kind: 'lamp', id: def.id, action: 'toggle-screw' };

  return {
    group,
    parts: { kind: 'lamp', bulb, filamentMat, glowMat, light, progress: 1, target: 1, onAction: () => {} },
  };
}

/** Gros interrupteur à levier « à l'ancienne » sur socle céramique. */
function makeSwitch(def: ComponentDef): { group: THREE.Group; parts: SwitchParts } {
  const group = new THREE.Group();
  const porcelain = new THREE.MeshStandardMaterial({ color: COLORS.porcelain, roughness: 0.5 });
  const brass = new THREE.MeshStandardMaterial({ color: COLORS.brass, metalness: 0.9, roughness: 0.22 });
  const woodHandle = new THREE.MeshStandardMaterial({ color: COLORS.wood, roughness: 0.65 });
  // Le courant de court-circuit traverse toute la partie métallique : elle
  // porte l'émission thermique (intensité pilotée par l'état de jeu).
  brass.emissive.setHex(HEAT_EMISSIVE);
  brass.emissiveIntensity = 0;

  // deux socles céramique
  group.add(makeCyl(0.07, 0.08, 0.07, porcelain, -0.15, 0.035, 0));
  group.add(makeCyl(0.07, 0.08, 0.07, porcelain, 0.15, 0.035, 0));
  // plaque de montage entre les socles
  group.add(makeBox(0.42, 0.025, 0.14, woodHandle, 0, 0.013, 0));

  // plots de raccordement extérieurs
  const t0 = makeTerminal(terminalRef(def.id, def.terms[0]!), [-1, 0, 0], null);
  t0.position.set(-0.21, 0.07, 0);
  const t1 = makeTerminal(terminalRef(def.id, def.terms[1]!), [1, 0, 0], null);
  t1.position.set(0.21, 0.07, 0);
  group.add(t0, t1);
  // connexions internes courtes (plot → mécanisme)
  group.add(makeBox(0.09, 0.014, 0.016, brass, -0.155, 0.085, 0));
  group.add(makeBox(0.09, 0.014, 0.016, brass, 0.155, 0.085, 0));

  // charnière (lame pivotant autour de l'axe Z au-dessus du plot gauche)
  const pivot = new THREE.Group();
  pivot.position.set(-0.15, 0.108, 0);
  const jaws = new THREE.Group();
  for (const s of [-1, 1]) {
    jaws.add(makeBox(0.035, 0.07, 0.012, brass, -0.004, 0.035, s * 0.022));
  }
  pivot.add(jaws);
  // laison
  const lever = new THREE.Group();
  lever.add(makeBox(0.3, 0.024, 0.03, brass, 0.15, 0, 0));
  const handle = makeBox(0.085, 0.036, 0.044, woodHandle, 0.33, 0, 0);
  lever.add(handle);
  pivot.add(lever);
  group.add(pivot);

  // contact fixe (lame en cuivre à encoche) côté droit
  group.add(makeBox(0.03, 0.085, 0.05, brass, 0.15, 0.12, 0));
  const clipL = makeBox(0.03, 0.03, 0.012, brass, 0.15, 0.155, -0.028);
  const clipR = makeBox(0.03, 0.03, 0.012, brass, 0.15, 0.155, 0.028);
  group.add(clipL, clipR);

  group.userData['interactive'] = { kind: 'switch', id: def.id, action: 'toggle' };
  const parts: SwitchParts = {
    kind: 'switch',
    pivot,
    progress: 1,
    target: 1,
    onAction: () => {},
    heatMats: [brass],
    heat: 0,
    heatTarget: 0,
  };
  return { group, parts };
}

/** Pile de Volta : socle bois, trois bacques de verre (zinc + cuivre), barrettes. */
function makeBattery(def: ComponentDef): { group: THREE.Group; parts: BatteryParts } {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: COLORS.wood, roughness: 0.72 });
  const zinc = new THREE.MeshStandardMaterial({ color: COLORS.zinc, metalness: 0.85, roughness: 0.38 });
  const copper = new THREE.MeshStandardMaterial({ color: COLORS.copper, metalness: 0.9, roughness: 0.32 });
  // En court-circuit, la résistance interne de la pile dissipe l'essentiel de
  // la puissance : les électrodes (et leurs liaisons) sont ce qui rougeoie.
  zinc.emissive.setHex(HEAT_EMISSIVE);
  zinc.emissiveIntensity = 0;
  copper.emissive.setHex(HEAT_EMISSIVE);
  copper.emissiveIntensity = 0;
  const glassMat = new THREE.MeshStandardMaterial({
    color: COLORS.glass,
    transparent: true,
    opacity: 0.22,
    roughness: 0.05,
    metalness: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const acidMat = new THREE.MeshStandardMaterial({
    color: COLORS.acid,
    transparent: true,
    opacity: 0.55,
    roughness: 0.2,
  });

  group.add(makeBox(0.66, 0.05, 0.22, wood, 0, 0.025, 0));

  const cellX = [-0.2, 0, 0.2];
  for (let i = 0; i < cellX.length; i++) {
    const x = cellX[i]!;
    // bacque de verre + électrolyte
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.17, 22, 1, true), glassMat);
    jar.position.set(x, 0.135, 0);
    group.add(jar);
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.01, 22), glassMat);
    bottom.position.set(x, 0.055, 0);
    group.add(bottom);
    const acid = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.13, 20), acidMat);
    acid.position.set(x, 0.12, 0);
    group.add(acid);
    // électrodes
    group.add(makeBox(0.012, 0.23, 0.055, zinc, x - 0.026, 0.175, 0));
    group.add(makeBox(0.012, 0.23, 0.055, copper, x + 0.026, 0.175, 0));
    // barrette de liaison vers la bacque suivante (zinc(i+1) ← cuivre(i))
    if (i < cellX.length - 1) {
      const next = cellX[i + 1]!;
      const strap = makeBox(next - x - 0.05, 0.014, 0.02, copper, (x + next) / 2, 0.285, 0);
      group.add(strap);
    }
  }
  // liaisons bornes ← première/dernière électrode
  group.add(makeBox(0.06, 0.014, 0.02, zinc, -0.25, 0.285, 0));
  group.add(makeBox(0.06, 0.014, 0.02, copper, 0.25, 0.285, 0));

  // bornes extérieures : (−) côté zinc à gauche, (+) côté cuivre à droite,
  // quel que soit l'ordre des bornes dans la définition du composant.
  const tPlus = def.terms.find((t) => t === 'pos') ?? def.terms[1]!;
  const tMinus = def.terms.find((t) => t !== 'pos') ?? def.terms[0]!;
  const neg = makeTerminal(terminalRef(def.id, tMinus), [-1, 0, 0], '-');
  neg.position.set(-0.31, 0.05, 0);
  const pos = makeTerminal(terminalRef(def.id, tPlus), [1, 0, 0], '+');
  pos.position.set(0.31, 0.05, 0);
  group.add(neg, pos);

  group.userData['interactive'] = { kind: 'battery', id: def.id, action: 'none' };
  return { group, parts: { kind: 'battery', heatMats: [zinc, copper], heat: 0, heatTarget: 0 } };
}

export function createScene3D(
  container: HTMLElement,
  opts: {
    onToggleSwitch(id: string): void;
    onToggleLamp(id: string): void;
    onComponentClick(id: string): void;
    render?: (elapsed: number, dt: number) => void;
    backdrop: BackdropName;
  },
): Scene3D {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Rendu « cinéma » : tones mapping filmique, plus de relief dans les lumières.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  // Le canvas est en position absolute : il ne contribue pas à la mise en page,
  // sinon sa hauteur « portée » par le contenu déclenche une boucle ResizeObserver.
  Object.assign(renderer.domElement.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    cursor: 'default',
    // Fondu d'ouverture : la scène apparaît une fois le premier rendu prêt.
    opacity: '0',
    transition: 'opacity 0.7s ease-out',
  } as Partial<CSSStyleDeclaration>);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
    // Hook de test (dev uniquement, élagué au build) : inspecter la scène en E2E.
    (window as unknown as Record<string, unknown>)['__scene'] = scene;
  }
  const rig: LightRig = {
    hemi: new THREE.HemisphereLight(0xfff3e0, 0x8d7a63, 1.0),
    sun: new THREE.DirectionalLight(0xfff1dc, 1.5),
  };
  rig.sun.position.set(2.4, 3.4, 1.6);
  rig.sun.castShadow = true;
  rig.sun.shadow.mapSize.set(2048, 2048);
  rig.sun.shadow.camera.near = 0.5;
  rig.sun.shadow.camera.far = 12;
  rig.sun.shadow.camera.left = -1.8;
  rig.sun.shadow.camera.right = 1.8;
  rig.sun.shadow.camera.top = 1.8;
  rig.sun.shadow.camera.bottom = -1.8;
  scene.add(rig.hemi, rig.sun);

  let backdrop: Backdrop | null = null;

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  const DEFAULT_ORBIT = { theta: Math.PI / 2, phi: 0.92, radius: 3.1 };
  const orbit = { ...DEFAULT_ORBIT };
  const target = new THREE.Vector3(0, 0.12, 0);
  // Décalage d'écran de la boîte, en fractions de la fenêtre : le panneau du
  // schéma recouvre une partie de l'écran, main.ts recentre la boîte dans la
  // zone visible. x > 0 pousse l'image vers la droite, y > 0 vers le haut.
  const focus = { x: 0, y: 0 };
  // Correction de recentrage, en unités monde sur les axes locaux de la
  // caméra : la projection en perspective déplace la boîte englobante du
  // contenu loin du point visé par l'orbite. `center` recentre non pas la
  // cible de l'orbite, mais l'empreinte écran réelle du contenu, recalculée à
  // chaque cadrage (voir `ensureFit`).
  const center = { x: 0, y: 0 };
  // Taille de la zone libre (non recouverte par l'interface), en fractions de
  // fenêtre : la distance de la caméra est calculée pour que la scène entière
  // y tienne, quelle que soit la taille de l'écran.
  const viewArea = { w: 1, h: 1 };
  // Zoom appliqué par la molette, en multiplicateur de la distance de cadrage.
  let zoom = 1;

  /**
   * Cadrage : on mesure la boîte englobante réelle du contenu du plateau
   * (support + composants) et on cherche par dichotomie la distance caméra à
   * laquelle son empreinte écran tient dans la zone libre. Rien ne dépasse du
   * cadre quelle que soit la taille de l'écran, sans constants à recalibrer.
   */
  const contentBox = new THREE.Box3();
  let fitDist = DEFAULT_ORBIT.radius;
  let fitDirty = true;

  /**
   * Remplit `box` avec la boîte englobante du contenu (plateau + composants) :
   * les objets invisibles ou « fantôme » (le plateau qui s'envole à la
   * révélation, entièrement transparent) ne comptent pas.
   */
  function collectContentBox(box: THREE.Box3): void {
    box.makeEmpty();
    const leaf = new THREE.Box3();
    const walk = (obj: THREE.Object3D): void => {
      if (!obj.visible) return;
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        // Les halos lumineux (blend additif) sont des effets optiques, pas de
        // la géométrie physique : ils ne comptent pas dans le cadrage.
        const halo = mats.every((m) => m.blending === THREE.AdditiveBlending);
        // Les objets « fantôme » (le plateau qui s'envole à la révélation) non
        // plus, une fois entièrement transparents.
        const ghosted = mats.every((m) => m.transparent && m.opacity < 0.05);
        if (!halo && !ghosted) {
          // On compte la géométrie PROPRE du mesh (matrice monde appliquée) :
          // les enfants décoratifs (arêtes du plateau) ni ne l'élargissent, ni
          // ne le font disparaître.
          const geo = mesh.geometry;
          if (!geo.boundingBox) geo.computeBoundingBox();
          const bb = geo.boundingBox;
          if (bb) {
            leaf.copy(bb).applyMatrix4(mesh.matrixWorld);
            box.union(leaf);
          }
        }
      }
      for (const c of obj.children) walk(c);
    };
    trayGroup.updateWorldMatrix(true, true);
    walk(trayGroup);
  }

  /** Reconstruit la boîte englobante du contenu et redemande le cadrage. */
  function refreshContentBox(): void {
    collectContentBox(contentBox);
    fitDirty = true;
  }

  /** Place la caméra à la distance `R` et applique l'orbite/cadrage courants. */
  function applyCamera(): void {
    camera.position.set(
      target.x + orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta),
      target.y + orbit.radius * Math.cos(orbit.phi),
      target.z + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    );
    camera.lookAt(target);
    // Translation latérale : la caméra se déplace à l'opposé pour que la boîte
    // reste centrée dans la zone libre de l'écran (fraction d'écran visée par
    // la cible : `focus`, invariante sous le zoom ; recentrage fin de
    // l'empreinte réelle : `center`, en unités monde — voir `ensureFit`).
    if (focus.x !== 0 || focus.y !== 0 || center.x !== 0 || center.y !== 0) {
      const visH = 2 * orbit.radius * Math.tan((camera.fov * Math.PI) / 360);
      camera.translateX(-focus.x * visH * camera.aspect - center.x);
      camera.translateY(-focus.y * visH - center.y);
    }
    camera.updateMatrixWorld();
  }

  /**
   * Empreinte écran (NDC) des 8 coins de la boîte `box` si la caméra recule à
   * la distance `R`, décalage de cadrage courant inclus.
   */
  function bboxAt(R: number, box: THREE.Box3): { x0: number; x1: number; y0: number; y1: number } {
    const saved = orbit.radius;
    orbit.radius = R;
    applyCamera();
    const v = new THREE.Vector3();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      v.set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      );
      v.project(camera);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
      y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
    orbit.radius = saved;
    applyCamera();
    return { x0, x1, y0, y1 };
  }

  /**
   * Pire rapport (demi-largeur ou demi-hauteur de l'empreinte écran ÷ zone
   * libre — la zone est une demi-emprise, l'empreinte NDC entière valant 2)
   * si la caméra recule à la distance `R` : 1 = ça rentre tout juste.
   */
  function fitScaleAt(R: number, box: THREE.Box3): number {
    const b = bboxAt(R, box);
    return Math.max(
      (b.x1 - b.x0) / (2 * Math.max(0.1, viewArea.w)),
      (b.y1 - b.y0) / (2 * Math.max(0.1, viewArea.h)),
    );
  }

  /**
   * Plus petite distance caméra dans [lo, 14] où la boîte `box` tient dans la
   * zone libre courante (marge de confort de 4 %) — recherche par dichotomie
   * sur l'empreinte écran réelle, sans constante à recalibrer.
   */
  function solveFit(box: THREE.Box3, lo: number): number {
    const MARGIN = 0.96; // le contenu occupe au plus 96 % de la zone
    let hi = 14;
    if (fitScaleAt(lo, box) <= MARGIN) return lo;
    if (fitScaleAt(hi, box) > MARGIN) return hi;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (fitScaleAt(mid, box) <= MARGIN) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  /**
   * Recalcule distance ET recentrage si besoin (zone, aspect ou contenu).
   * Passes alternées : à la distance trouvée, on mesure l'écart entre le
   * centre de l'empreinte écran du contenu et celui de la zone libre (la
   * perspective déplace l'un par rapport à l'autre), on corrige, on recadre.
   * La conversion écran→monde n'étant exacte qu'au point focal, chaque passe
   * n'en réabsorbe qu'une fraction : d'où la boucle, dont trois tours
   * suffisent à converger même de très près.
   */
  function ensureFit(): void {
    if (!fitDirty) return;
    fitDirty = false;
    center.x = 0;
    center.y = 0;
    if (contentBox.isEmpty()) {
      fitDist = DEFAULT_ORBIT.radius;
      return;
    }
    fitDist = solveFit(contentBox, 2.2);
    const visH = 2 * fitDist * Math.tan((camera.fov * Math.PI) / 360);
    for (let pass = 0; pass < 3; pass++) {
      const b = bboxAt(fitDist, contentBox);
      // Centre visé : centre de la zone libre en NDC, soit (2·focus).
      const dx = 2 * focus.x - (b.x0 + b.x1) / 2;
      const dy = 2 * focus.y - (b.y0 + b.y1) / 2;
      if (Math.abs(dx) < 0.003 && Math.abs(dy) < 0.003) break;
      center.x += dx * ((visH * camera.aspect) / 2);
      center.y += dy * (visH / 2);
      fitDist = solveFit(contentBox, 2.2);
    }
  }

  /** Animation maison « vue initiale » (la boucle rAF s'arrête au repos). */
  let viewAnim: {
    t: number;
    dur: number;
    from: { theta: number; phi: number; zoom: number; dTheta: number };
  } | null = null;

  function updateCamera(): void {
    ensureFit();
    orbit.radius = fitDist * zoom;
    applyCamera();
  }

  /** Ramène l'orbite à la vue initiale en tournant par le chemin le plus court. */
  function resetView(): void {
    let dTheta = DEFAULT_ORBIT.theta - orbit.theta;
    dTheta = ((((dTheta + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
    viewAnim = {
      t: 0,
      dur: 0.7,
      from: { theta: orbit.theta, phi: orbit.phi, zoom, dTheta },
    };
    ensureRunning();
  }

  const trayGroup = new THREE.Group();
  scene.add(trayGroup);
  const trayMat = new THREE.MeshStandardMaterial({ color: COLORS.tray, roughness: 0.6 });
  const tray = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 1.15), trayMat);
  tray.position.y = 0.02;
  tray.receiveShadow = true;
  trayGroup.add(tray);
  const edgeMat = new THREE.LineBasicMaterial({ color: COLORS.trayEdge });
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(tray.geometry), edgeMat);
  // Enfant du plateau : le liseré suit le plateau quand il s'envole à la révélation.
  tray.add(edge);

  // --- table en bois sur laquelle repose la boîte noire -----------------------
  // --- support sous la boîte ------------------------------------------------
  // Dépend du décor : table en bois (atelier, noir), paillasse de labo, pile
  // de tapis de bloc, bouée sur l'eau… ou rien du tout (à même le sol, vue
  // nuit étoilée). Son dessus affleure toujours le dessous du plateau.
  const SUPPORT_TOP = -0.025;

  function woodTable(): THREE.Group {
    const g = new THREE.Group();
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.1, 1.75),
      new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.68 }),
    );
    tableTop.position.y = SUPPORT_TOP - 0.05;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    g.add(tableTop);
    const legTop = SUPPORT_TOP - 0.1; // sous le plateau de la table
    const legH = legTop - FLOOR_Y;
    const legGeo = new THREE.BoxGeometry(0.09, legH, 0.09);
    const legMat = new THREE.MeshStandardMaterial({ color: COLORS.wood, roughness: 0.82 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(sx * 1.15, (legTop + FLOOR_Y) / 2, sz * 0.72);
        leg.castShadow = true;
        g.add(leg);
      }
    }
    return g;
  }

  function labBench(): THREE.Group {
    const g = new THREE.Group();
    // plateau supérieur : plan de travail stratifié noir, résistant aux produits
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.06, 1.75),
      new THREE.MeshStandardMaterial({ color: 0x2f3437, roughness: 0.55 }),
    );
    top.position.y = SUPPORT_TOP - 0.03;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);
    // caisse façon meuble technique : corps clair, plinthe sombre, portes
    const bodyBottom = FLOOR_Y + 0.1;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, top.position.y - 0.03 - bodyBottom, 1.6),
      new THREE.MeshStandardMaterial({ color: 0xd7d8d0, roughness: 0.75 }),
    );
    body.position.y = (top.position.y - 0.03 + bodyBottom) / 2;
    body.castShadow = true;
    g.add(body);
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(2.25, 0.1, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.85 }),
    );
    plinth.position.y = FLOOR_Y + 0.05;
    g.add(plinth);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0xc9ccc4, roughness: 0.65 });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x8d9296, roughness: 0.4, metalness: 0.6 });
    for (const rowY of [SUPPORT_TOP - 0.35, SUPPORT_TOP - 0.92]) {
      for (const sx of [-1, 1]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.02), doorMat);
        door.position.set(sx * 0.58, rowY, 0.81);
        g.add(door);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.025), handleMat);
        handle.position.set(sx * 0.58, rowY + 0.16, 0.83);
        g.add(handle);
      }
    }
    return g;
  }

  function padPile(): THREE.Group {
    // Empilement de tapis de chute stockés : cinq matelas colorés, légèrement
    // décalés et tournés, du sol jusqu'au dessous du plateau.
    const g = new THREE.Group();
    const h = (SUPPORT_TOP - FLOOR_Y) / 5;
    const colors = [0x35566f, 0x9b3a2b, 0x43744f, 0x3f4f63, 0x9b4a2b];
    for (let i = 0; i < 5; i++) {
      const w = 2.4 - i * 0.09;
      const d = 1.58 - i * 0.06;
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: colors[i]!, roughness: 0.98 }),
      );
      pad.position.set(((i * 7919) % 7) * 0.006 - 0.02, FLOOR_Y + h * (i + 0.5), ((i * 104729) % 5) * 0.008 - 0.016);
      pad.rotation.y = (((i * 6151) % 11) - 5) * 0.007;
      pad.castShadow = true;
      pad.receiveShadow = true;
      g.add(pad);
    }
    return g;
  }

  function buoy(): THREE.Group {
    // Bouée de piscine gonflée, cerclée rouge et blanc : la boîte flotte dessus,
    // le boudin est à moitié enfoncé dans l'eau (surface vers -0.06).
    const g = new THREE.Group();
    const RING = 1.05;
    const TUBE = 0.3;
    const tex = new THREE.CanvasTexture(
      (() => {
        const c = document.createElement('canvas');
        c.width = 768;
        c.height = 96;
        const ctx = c.getContext('2d')!;
        const bands = 12;
        for (let i = 0; i < bands; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#c8352b' : '#f4f1ea';
          ctx.fillRect((i * 768) / bands, 0, 768 / bands, 96);
        }
        // ombrage bas du boudin pour donner du volume au gonflé
        const shade = ctx.createLinearGradient(0, 0, 0, 96);
        shade.addColorStop(0, 'rgba(255,255,255,0.25)');
        shade.addColorStop(0.5, 'rgba(0,0,0,0)');
        shade.addColorStop(1, 'rgba(0,0,0,0.3)');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, 768, 96);
        return c;
      })(),
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(RING, TUBE, 16, 56),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.05 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = SUPPORT_TOP - TUBE; // le dessus du boudin porte la boîte
    ring.castShadow = true;
    g.add(ring);
    return g;
  }

  function buildSupport(name: BackdropName): THREE.Group {
    switch (name) {
      case 'labo':
        return labBench();
      case 'escalade':
        return padPile();
      case 'piscine':
        return buoy();
      case 'espace':
        return new THREE.Group(); // à même le sol (herbe du décor)
      default:
        return woodTable();
    }
  }

  let supportGroup: THREE.Group | null = null;
  function applySupport(name: BackdropName): void {
    if (supportGroup) {
      scene.remove(supportGroup);
      supportGroup.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m instanceof THREE.MeshStandardMaterial && m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
    supportGroup = buildSupport(name);
    scene.add(supportGroup);
  }
  applySupport(opts.backdrop);

  const pickables: THREE.Object3D[] = [];
  const components = new Map<string, ComponentParts>();
  const animated = new Set<Animated>();

  function push(list: THREE.Object3D[], obj: THREE.Object3D, recursive = false): void {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) list.push(obj);
    if (recursive) {
      for (const c of obj.children) push(list, c, true);
    }
  }

  /** Les composants projettent une ombre sur le plateau (pas les verre/halo transparents). */
  function castShadows(obj: THREE.Object3D): void {
    obj.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.some((m) => m.transparent)) return;
      o.castShadow = true;
    });
  }

  function registerLamp(def: ComponentDef, pos: [number, number, number], onAction: () => void): void {
    const { group, parts } = makeLamp(def);
    group.position.set(...pos);
    parts.onAction = onAction;
    castShadows(group);
    trayGroup.add(group);
    push(pickables, group, true);
    components.set(def.id, parts);
    refreshContentBox(); // le cadrage doit compter ce nouveau composant
  }

  function registerSwitch(def: ComponentDef, pos: [number, number, number], onAction: () => void): void {
    const { group, parts } = makeSwitch(def);
    group.position.set(...pos);
    parts.onAction = onAction;
    castShadows(group);
    trayGroup.add(group);
    push(pickables, group, true);
    components.set(def.id, parts);
    refreshContentBox(); // le cadrage doit compter ce nouveau composant
  }

  function registerBattery(
    def: ComponentDef,
    pos: [number, number, number],
    _orientation: [number, number, number],
  ): void {
    const { group, parts } = makeBattery(def);
    group.position.set(...pos);
    castShadows(group);
    trayGroup.add(group);
    push(pickables, group, true);
    components.set(def.id, parts);
    refreshContentBox(); // le cadrage doit compter ce nouveau composant
  }

  const revealGroup = new THREE.Group();
  revealGroup.name = 'revealed-wires';
  scene.add(revealGroup);
  const revealWireMats = new Map<string, THREE.MeshStandardMaterial>();
  const wireKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  // Les fils révélés coulent SOUS le plateau : piqués droit depuis chaque
  // borne, ils longent le dessous de la base, à peine au-dessus du support,
  // puis remontent à l'autre borne. Le plateau s'envole pendant l'animation
  // d'ouverture et les dévoile. Pour limiter les croisements et éviter
  // qu'ils se traversent, chaque fil a sa « couche » (léger décalage en Y),
  // ses descentes restent près de ses propres bornes et ses ondulations
  // s'écartent alternativement d'un côté et de l'autre.
  const WIRE_UNDER_Y = -0.0025; // axe de la couche du haut
  const WIRE_R = 0.01; // rayon des tubes

  /**
   * Point de l'espace local d'une borne (défaut : l'ancre d'attache du fil)
   * exprimé en coordonnées monde.
   */
  function terminalPoint(id: string, local?: THREE.Vector3): THREE.Vector3 | null {
    scene.updateMatrixWorld(true);
    for (const o of pickables) {
      let cur: THREE.Object3D | null = o;
      while (cur) {
        if (cur.userData['terminal'] === id) {
          const p =
            local?.clone() ??
            (cur.userData['wireAnchor'] as THREE.Vector3 | undefined)?.clone() ??
            new THREE.Vector3();
          return cur.localToWorld(p);
        }
        cur = cur.parent;
      }
    }
    return null;
  }

  // Pinces crocodile qui terminent chaque fil : les mâchoires mordent la
  // tête de la borne (le capot laiton), le corps manchonné à la couleur du
  // fil part dans l'axe vers le point de piqué. `pos` = centre du capot de la
  // borne, `toward` = direction horizontale sortie du fil (opposée à la borne).
  const jawMat = new THREE.MeshStandardMaterial({ color: 0xc6cad0, roughness: 0.35, metalness: 0.85 });
  const jawGeo = new THREE.BoxGeometry(0.03, 0.005, 0.021);
  const clipGeo = new THREE.BoxGeometry(0.048, 0.024, 0.027);
  function addClip(wireMat: THREE.Material, pos: THREE.Vector3, toward: THREE.Vector3): void {
    const clip = new THREE.Group();
    const body = new THREE.Mesh(clipGeo, wireMat);
    body.position.x = 0.026;
    clip.add(body);
    for (const s of [1, -1]) {
      const jaw = new THREE.Mesh(jawGeo, jawMat);
      jaw.position.set(-0.006, s * 0.009, 0);
      jaw.rotation.z = -s * 0.25; // mâchoires entrouvertes, englobant le capot
      clip.add(jaw);
    }
    const dir = toward.clone().normalize();
    clip.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    // mors côté -X local sur le capot, corps et fil fuyant côté +X
    clip.position.copy(pos).addScaledVector(dir, 0.02);
    revealGroup.add(clip);
  }

  const CAP_TOP = 0.082; // hauteur du capot d'une borne, dans son repère local

  function buildRevealWires(links: [string, string][]): void {
    const WIRE_COLORS = [0x9c2f24, 0x27405e, 0x2c2c30, 0x6b4a1e];
    links.forEach(([a, b], i) => {
      // Le fil naît et meurt sur les pinces elles-mêmes : pince accrochée au
      // capot de chaque borne, tube partant du talon de la pince.
      const capA = terminalPoint(a, new THREE.Vector3(0, CAP_TOP, 0));
      const capB = terminalPoint(b, new THREE.Vector3(0, CAP_TOP, 0));
      const anchorA = terminalPoint(a);
      const anchorB = terminalPoint(b);
      if (!capA || !capB || !anchorA || !anchorB) return;
      const dirA = anchorA.clone().sub(capA).setY(0);
      if (dirA.lengthSq() < 1e-9) dirA.set(1, 0, 0);
      dirA.normalize();
      const dirB = anchorB.clone().sub(capB).setY(0);
      if (dirB.lengthSq() < 1e-9) dirB.set(1, 0, 0);
      dirB.normalize();
      const pa = capA.clone().addScaledVector(dirA, 0.072);
      const pb = capB.clone().addScaledVector(dirB, 0.072);
      const dir = pb.clone().sub(pa);
      const len = Math.hypot(dir.x, dir.z);
      const layerY = WIRE_UNDER_Y - (i % 3) * 0.0038;
      // Les points de piqué restent près de leur borne (≈ 6 cm) : les
      // descentes restent dans le quartier de leurs composants et ne balaient
      // pas le milieu du plateau où passent les autres fils.
      const drop = Math.min(0.14, 0.06 / Math.max(len, 0.001));
      const dropA = pa.clone().lerp(pb, drop).setY(layerY);
      const dropB = pb.clone().lerp(pa, drop).setY(layerY);
      // Le fil gonfle vers l'extérieur pour les numéros pairs, vers
      // l'intérieur pour les impairs : deux fils qui se frôlent passent l'un
      // à côté de l'autre plutôt l'un sur l'autre.
      const midFlat = new THREE.Vector3((pa.x + pb.x) / 2, 0, (pa.z + pb.z) / 2);
      let lateral = new THREE.Vector3(-dir.z, 0, dir.x).normalize();
      const outward = new THREE.Vector3(midFlat.x, 0, midFlat.z);
      if (outward.lengthSq() > 1e-6) {
        outward.normalize();
        if (outward.dot(lateral) < 0) lateral.multiplyScalar(-1);
        lateral = outward;
      }
      const sway = (0.04 + len * 0.11 + (i % 3) * 0.014) * (i % 2 === 0 ? 1 : -1);
      const mid = pa.clone().lerp(pb, 0.5).add(lateral.multiplyScalar(sway)).setY(layerY);
      const pts = [pa.clone(), dropA.clone(), mid.clone(), dropB.clone(), pb.clone()];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
      const mat = new THREE.MeshStandardMaterial({
        color: WIRE_COLORS[i % WIRE_COLORS.length],
        roughness: 0.75,
        metalness: 0.1,
        emissive: 0xffffff,
        emissiveIntensity: 0,
      });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 56, WIRE_R, 10, false), mat);
      tube.renderOrder = 5;
      revealGroup.add(tube);
      addClip(mat, capA, dirA);
      addClip(mat, capB, dirB);
      revealWireMats.set(wireKey(a, b), mat);
    });
  }

  function flashWire(a: string, b: string): void {
    updateStateImpl(lastStates, lastCurrents);
    const mat = revealWireMats.get(wireKey(a, b));
    if (mat) {
      const t0 = performance.now();
      const flash = () => {
        const k = (performance.now() - t0) / 500;
        mat.emissiveIntensity = k < 1 ? 0.7 * (1 - k) : 0;
        renderer.render(scene, camera);
        if (k < 1) requestAnimationFrame(flash);
      };
      requestAnimationFrame(flash);
    }
  }

  function revealWires(links: [string, string][], durationMs = 1100): void {
    buildRevealWires(links);
    // Le plateau se soulève, bascule, puis devient fantôme : les fils roulés
    // dessous restent apparents au-dessus de la table.
    const mat = tray.material as THREE.MeshStandardMaterial;
    const t0 = performance.now();
    const startY = tray.position.y;
    const open = () => {
      const k = Math.min(1, (performance.now() - t0) / durationMs);
      const s = k * k * (3 - 2 * k);
      // D'abord le plateau quitte les fils, ensuite il s'efface.
      const lift = Math.min(1, s / 0.8);
      tray.position.y = startY + lift * (0.5 + 0.3 * s);
      // Le couvercle glisse vers l'ARRIÈRE (la caméra est côté +z) en se
      // soulevant : on dirait un clapot qui s'efface au fond du banc.
      tray.position.z = -lift * 0.28;
      tray.rotation.x = -lift * 0.75;
      if (s > 0.4) {
        // Le plateau finit par disparaître entièrement : il « s'envole ».
        const o = Math.max(0, 1 - (s - 0.4) * 1.8);
        mat.transparent = true;
        mat.opacity = o;
        edgeMat.transparent = true;
        edgeMat.opacity = o;
      }
      // La boucle principale (tick) est peut-être à l'arrêt (scène au repos) :
      // c'est cette animation qui dessine ses propres images — et qui recadre
      // la caméra à chaque image (le plateau monte, puis devient fantôme).
      refreshContentBox();
      updateCamera();
      renderer.render(scene, camera);
      if (k < 1) requestAnimationFrame(open);
    };
    requestAnimationFrame(open);
  }

  let lastStates: Record<string, { closed?: boolean; screwed?: boolean }> = {};
  let lastCurrents: Record<string, number> = {};

  function updateStateImpl(
    states: Record<string, { closed?: boolean; screwed?: boolean }>,
    currents: Record<string, number>,
  ): void {
    lastStates = states;
    lastCurrents = currents;
    for (const [id, parts] of components) {
      const st = states[id] ?? {};
      if (parts.kind === 'switch') {
        parts.target = st.closed ? 0 : 1;
        // L'interrupteur qui court-circuite les bornes laisse passer tout le
        // courant de débit : sa lame est la partie du circuit qui rougeoie.
        parts.heatTarget = heatLevel(currents[id] ?? 0);
      } else if (parts.kind === 'battery') {
        // La pile débitant le courant de court-circuit, sa résistance interne
        // (et ses électrodes) est ce qui chauffe le plus.
        parts.heatTarget = heatLevel(currents[id] ?? 0);
      } else if (parts.kind === 'lamp') {
        parts.target = st.screwed === false ? 0 : 1;
        const p = currents[id] ?? 0;
        const bright = brightness(p);
        // Le filament ne rougit qu'au-delà de ~10 mA (1 % de la puissance
        // nominale). Important en court-circuit : l'effondrement de tension
        // laisse quelques milliampères résiduels dans les lampes — insuffisant
        // pour les allumer, et qui ne doit surtout pas les faire luire.
        const lit = (st.screwed ?? true) && Math.abs(p) > 0.01;
        parts.light.intensity = lit ? 3.2 * bright + 0.1 : 0;
        parts.filamentMat.emissiveIntensity = lit ? 0.4 + 3 * bright : 0;
        parts.glowMat.opacity = lit ? 0.65 * bright : 0;
      }
    }
  }

  const clock = new THREE.Clock();
  let raf = 0;
  let prevTime = 0;
  function tick(): void {
    const dt = Math.min(0.05, clock.getDelta());
    const elapsed = clock.elapsedTime;
    let animating = false;
    for (const parts of components.values()) {
      const k = Math.min(1, dt * 9);
      if (parts.kind !== 'battery') {
        parts.progress += (parts.target - parts.progress) * k;
        if (Math.abs(parts.target - parts.progress) > 0.001) animating = true;
        else parts.progress = parts.target;
        if (parts.kind === 'lamp') {
          parts.bulb.position.y = BULB_Y_REST + (1 - parts.progress) * (BULB_Y_OUT - BULB_Y_REST);
          parts.bulb.rotation.y = (1 - parts.progress) * Math.PI * 4;
        } else {
          parts.pivot.rotation.z = parts.progress * 1.05;
        }
      }
      // Échauffement Joule : le courant de court-circuit qui traverse la pile
      // et l'interrupteur fautif les fait rougir lentement. La lampe n'est pas
      // concernée : court-circuitée, c'est justement ce qui l'éteint.
      if (parts.kind !== 'lamp') {
        parts.heat += (parts.heatTarget - parts.heat) * k;
        if (Math.abs(parts.heatTarget - parts.heat) > 0.001) animating = true;
        else parts.heat = parts.heatTarget;
        for (const m of parts.heatMats) m.emissiveIntensity = parts.heat;
      }
    }
    for (const a of animated) a.update(dt);
    // Si du contenu bouge (interrupteur, ampoule qu'on visse, remise en
    // place au premier rendu) : la boîte englobante entre dans le cadrage.
    refreshContentBox();
    // Le canvas suit le conteneur : l'aspect doit être à jour AVANT de poser
    // la caméra (sinon le cadrage se fait sur l'ancienne forme d'écran).
    if (Math.abs(elapsed - prevTime) > 1) {
      prevTime = elapsed;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0 && resizeTo(w, h)) animating = true;
    }
    backdrop?.animate?.(elapsed, dt);
    if (viewAnim) {
      viewAnim.t += dt;
      const p = Math.min(1, viewAnim.t / viewAnim.dur);
      const e = p * p * (3 - 2 * p); // lissage entrée-sortie
      orbit.theta = viewAnim.from.theta + viewAnim.from.dTheta * e;
      orbit.phi = viewAnim.from.phi + (DEFAULT_ORBIT.phi - viewAnim.from.phi) * e;
      zoom = viewAnim.from.zoom + (1 - viewAnim.from.zoom) * e;
      fitDirty = true; // l'angle change d'empreinte à chaque image
      if (p >= 1) viewAnim = null;
      else animating = true;
    }
    opts.render?.(elapsed, dt);
    updateCamera(); // consomme la zone, l'aspect et l'angle courants
    renderer.render(scene, camera);
    if (!revealed) {
      revealed = true;
      renderer.domElement.style.opacity = '1'; // fondu d'ouverture
    }
    if (!animating && !opts.render) return;
    raf = requestAnimationFrame(tick);
  }
  let revealed = false;
  function ensureRunning(): void {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function resizeTo(w: number, h: number): boolean {
    if (w === 0 || h === 0) return false;
    const cw = Math.floor(w);
    const ch = Math.floor(h);
    if (cw === lastW && ch === lastH) return false;
    lastW = cw;
    lastH = ch;
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    fitDirty = true; // l'aspect change : la distance de cadrage aussi
    return true;
  }
  let lastW = 0;
  let lastH = 0;
  resizeTo(container.clientWidth, container.clientHeight);
  const ro = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const { width, height } = entry.contentRect;
      // setSize vide le tampon de dessin : sans nouvelle frame, le canvas
      // resterait transparent (le fond CSS de #scene apparaîtrait à nu).
      if (resizeTo(width, height)) {
        // L'aspect vient de changer : la distance de cadrage aussi.
        updateCamera();
        ensureRunning();
      }
    }
  });
  ro.observe(container);

  const raycaster = new THREE.Raycaster();
  function pick(clientX: number, clientY: number): THREE.Object3D | null {
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pickables, false);
    if (hits.length === 0) return null;
    let obj: THREE.Object3D | null = hits[0]!.object;
    while (obj && !obj.userData['interactive']) obj = obj.parent;
    return obj;
  }

  let dragging: { mode: 'orbit'; x: number; y: number } | null = null;
  const downPos = { x: 0, y: 0 };
  let moved = false;

  function onPointerDown(e: PointerEvent): void {
    viewAnim = null; // la main du joueur reprend le dessus
    dragging = { mode: 'orbit', x: e.clientX, y: e.clientY };
    downPos.x = e.clientX;
    downPos.y = e.clientY;
    moved = false;
    renderer.domElement.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent): void {
    if (!dragging) {
      const hit = pick(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit && hit.userData['interactive'] ? 'pointer' : 'default';
      return;
    }
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    if (Math.abs(e.clientX - downPos.x) + Math.abs(e.clientY - downPos.y) > 6) moved = true;
    orbit.theta -= dx * 0.006;
    orbit.phi = Math.max(0.12, Math.min(1.5, orbit.phi - dy * 0.006));
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    updateCamera();
    ensureRunning();
  }
  function onPointerUp(e: PointerEvent): void {
    if (dragging && !moved) {
      const hit = pick(e.clientX, e.clientY);
      if (hit) {
        const info = hit.userData['interactive'] as { kind: string; id: string };
        if (info.kind === 'switch') opts.onToggleSwitch(info.id);
        else if (info.kind === 'lamp') opts.onToggleLamp(info.id);
        else opts.onComponentClick(info.id);
      }
    }
    dragging = null;
    renderer.domElement.releasePointerCapture(e.pointerId);
  }
  function onWheel(e: WheelEvent): void {
    e.preventDefault();
    viewAnim = null;
    // La molette zoome relativement à la distance de cadrage (qui dépend de
    // la zone libre) : on reste dans des bornes raisonnables quelle que soit
    // la taille de l'écran.
    zoom = Math.max(0.7, Math.min(1.5, zoom * (1 + e.deltaY * 0.0012)));
    updateCamera();
    ensureRunning();
  }

  updateCamera();
  // Le décor d'ambiance doit être posé dès la création de la scène (pas
  // seulement quand le joueur change de décor) : sinon fond noir et sol absent.
  backdrop = applyBackdrop(scene, rig, opts.backdrop);
  ensureRunning();

  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('wheel', onWheel, { passive: false });

  return {
    registerLamp,
    registerSwitch,
    registerBattery,
    updateState(states, currents) {
      updateStateImpl(states, currents);
      ensureRunning();
    },
    flashWire,
    revealWires,
    capturePhoto() {
      // Photo « souvenir » du niveau réussi : le plateau vu d'en haut (vue
      // plongeante), chaque composant bien identifiable — pas la table ni la
      // vue de biais du jeu. L'angle gauche/droite reste celui de la vue
      // initiale, pour qu'on reconnaisse l'orientation du circuit.
      const box = new THREE.Box3();
      collectContentBox(box); // plateau inclus : c'est lui qu'on veut entier
      box.expandByScalar(0.06); // un peu d'air autour du plateau
      const PW = 960;
      const PH = 720;
      const savedFocus = { ...focus };
      const savedArea = { ...viewArea };
      const savedCenter = { ...center };
      const savedR = orbit.radius;
      const savedTheta = orbit.theta;
      const savedPhi = orbit.phi;
      const savedTarget = target.clone();
      box.getCenter(target);
      focus.x = 0;
      focus.y = 0;
      center.x = 0;
      center.y = 0;
      viewArea.w = 1;
      viewArea.h = 1;
      orbit.theta = DEFAULT_ORBIT.theta;
      orbit.phi = 0.26; // quasi à la verticale (à 0, la caméra regarde « à pic » et perd ses repères)
      renderer.setSize(PW, PH, false);
      camera.aspect = PW / PH;
      camera.updateProjectionMatrix();
      orbit.radius = box.isEmpty() ? orbit.radius : solveFit(box, 1.0);
      if (!box.isEmpty()) {
        // Même ancrage itéré que dans le jeu : sur l'empreinte écran réelle,
        // que la perspective décale de la cible (unités monde photo).
        for (let pass = 0; pass < 3; pass++) {
          const b = bboxAt(orbit.radius, box);
          const dx = -(b.x0 + b.x1) / 2;
          const dy = -(b.y0 + b.y1) / 2;
          if (Math.abs(dx) < 0.003 && Math.abs(dy) < 0.003) break;
          const visH = 2 * orbit.radius * Math.tan((camera.fov * Math.PI) / 360);
          center.x += dx * ((visH * camera.aspect) / 2);
          center.y += dy * (visH / 2);
          orbit.radius = solveFit(box, 1.0);
        }
      }
      applyCamera();
      // Rendu d'une image fraîche lue AVANT que le compositeur ne vide le
      // buffer : pas besoin de preserveDrawingBuffer (coûteux en GPU).
      renderer.render(scene, camera);
      const url = dom.toDataURL('image/jpeg', 0.88);
      // Retour à la vue vivante : le rendu reprend dès l'image suivante.
      renderer.setSize(lastW || PW, lastH || PH, false);
      camera.aspect = lastW && lastH ? lastW / lastH : PW / PH;
      camera.updateProjectionMatrix();
      focus.x = savedFocus.x;
      focus.y = savedFocus.y;
      center.x = savedCenter.x;
      center.y = savedCenter.y;
      viewArea.w = savedArea.w;
      viewArea.h = savedArea.h;
      orbit.radius = savedR;
      orbit.theta = savedTheta;
      orbit.phi = savedPhi;
      target.copy(savedTarget);
      applyCamera();
      return url;
    },
    setBackdrop(name) {
      backdrop?.dispose();
      backdrop = applyBackdrop(scene, rig, name);
      applySupport(name); // le support change avec le décor
      ensureRunning();
    },
    resetView,
    setViewFocus(x, y, w, h) {
      focus.x = x;
      focus.y = y;
      viewArea.w = w;
      viewArea.h = h;
      fitDirty = true;
      updateCamera();
      ensureRunning();
    },
    debugView() {
      // Empreinte écran réellement occupée par le contenu de la boîte (plateau
      // + composants), en fractions de viewport (x vers la droite, y vers le
      // bas) : sert aux tests à vérifier que rien ne dépasse de la zone libre.
      refreshContentBox();
      applyCamera();
      const box = contentBox;
      const v = new THREE.Vector3();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
        v.project(camera);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      return {
        radius: orbit.radius,
        zoom,
        areaW: viewArea.w,
        areaH: viewArea.h,
        aspect: camera.aspect,
        focus: { ...focus },
        bounds: {
          x0: (x0 + 1) / 2, x1: (x1 + 1) / 2, y0: (1 - y1) / 2, y1: (1 - y0) / 2,
        },
      };
    },
    pickInfo(clientX, clientY) {
      const obj = pick(clientX, clientY);
      if (!obj) return null;
      const info = obj.userData['interactive'] as { kind: string; id: string } | undefined;
      if (!info || info.kind === 'battery') return null;
      return { kind: info.kind, id: info.id };
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      backdrop?.dispose();
      renderer.dispose();
      container.removeChild(dom);
    },
  } as Scene3D;
}
