import * as THREE from 'three';
import type { ComponentDef } from './types';
import { terminalRef } from './types';

// ---------------------------------------------------------------------------
// Modèles 3D des composants « en vrai » : douille, interrupteur à lame, pile
// de Volta. Fabriques pures (géométrie + matériaux, aucune interaction) par-
// tagées entre la scène de jeu (scene3d.ts) et le visualiseur 3D du tutoriel
// (tutorial/view3d.ts) : l'enfant manipule exactement les objets du jeu.
// ---------------------------------------------------------------------------

/** Teinte d'incandescence (rouge sombre) des pièces qui chauffent par effet
 * Joule ; l'intensité de l'émission porte la température. */
const HEAT_EMISSIVE = 0xff3208;

export const COLORS = {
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

export interface LampParts {
  kind: 'lamp';
  bulb: THREE.Group;
  filamentMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
  light: THREE.PointLight;
  progress: number;
  target: number;
  onAction: () => void;
}

export interface SwitchParts {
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

export interface BatteryParts {
  kind: 'battery';
  /** Électrodes et liaisons internes : la résistance interne de la pile est
   * la première chose qui chauffe quand elle débite en court-circuit. */
  heatMats: THREE.MeshStandardMaterial[];
  heat: number;
  heatTarget: number;
}

export type ComponentParts = LampParts | SwitchParts | BatteryParts;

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

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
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
  const brass = new THREE.MeshStandardMaterial({
    color: COLORS.brass,
    metalness: 0.85,
    roughness: 0.3,
  });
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

/**
 * Ampoule à filament : douelle porcelaine, capot, bulbe en verre, stem, filament.
 * `variant` (1-4, cyclique) change la silhouette du bulbe et l'intérieur —
 * chaque douille de collection a son look, le même dans la boîte et l'album :
 * 1 = bulbe classique, 2 = ampoule allongée, 3 = grosse torsade, 4 = ampoule boule.
 * Le capon, les bornes et le groupe animé restent communs (filetage, visser,
 * révélation : rien côté interactions ne change).
 */
export function makeLamp(def: ComponentDef, variant = 1): { group: THREE.Group; parts: LampParts } {
  const v = ((variant - 1) % 4) + 1;
  const group = new THREE.Group();
  const socket = new THREE.Group();
  const porcelain = new THREE.MeshStandardMaterial({ color: COLORS.socket, roughness: 0.45 });
  const brass = new THREE.MeshStandardMaterial({
    color: COLORS.brass,
    metalness: 0.9,
    roughness: 0.25,
  });
  const darkBrass = new THREE.MeshStandardMaterial({
    color: 0x8a6a2a,
    metalness: 0.85,
    roughness: 0.45,
  });

  // douille : embase + collier fileté
  socket.add(makeCyl(0.09, 0.1, 0.05, porcelain, 0, 0.025, 0));
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.062, 0.055, 20, 1, true),
    darkBrass,
  );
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
    threadPts.push(
      new THREE.Vector3(Math.cos(a) * 0.0425, 0.004 + t * 0.054, Math.sin(a) * 0.0425),
    );
  }
  bulb.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(threadPts), 170, 0.0046, 6, false),
      brass,
    ),
  );
  // Couronne isolante noir + plot de contact sous le capon, comme sur une vraie ampoule.
  bulb.add(
    makeCyl(
      0.04,
      0.04,
      0.007,
      new THREE.MeshStandardMaterial({ color: 0x241f1a, roughness: 0.75 }),
      0,
      -0.002,
      0,
    ),
  );
  bulb.add(makeCyl(0.015, 0.015, 0.009, brass, 0, -0.01, 0));
  const tip = makeCyl(0.016, 0.02, 0.014, brass, 0, 0.062, 0);
  bulb.add(tip);

  // Bulbe en verre (profil tourné) : un galbe par variante — col court,
  // épaules, puis globe (1 : lampe de poche, 2 : tube allongé,
  // 3 : gros globe, 4 : boule large).
  const P = (pts: [number, number][]): THREE.Vector2[] =>
    pts.map(([x, y]) => new THREE.Vector2(x, y));
  const globe = P([
    [0.03, 0.052],
    [0.031, 0.066],
    [0.037, 0.078],
    [0.048, 0.09],
    [0.058, 0.104],
    [0.066, 0.12],
    [0.071, 0.138],
    [0.073, 0.155],
    [0.0715, 0.172],
    [0.0665, 0.188],
    [0.0575, 0.202],
    [0.045, 0.214],
    [0.029, 0.223],
    [0.013, 0.2285],
    [0, 0.23],
  ]);
  const profile =
    v === 2
      ? P([
          [0.03, 0.052],
          [0.0305, 0.07],
          [0.032, 0.092],
          [0.033, 0.12],
          [0.0325, 0.155],
          [0.03, 0.19],
          [0.025, 0.218],
          [0.016, 0.24],
          [0.008, 0.25],
          [0, 0.253],
        ])
      : v === 3
        ? globe.map((p) => new THREE.Vector2(p.x * 1.07, p.y * 1.02))
        : v === 4
          ? P([
              [0.03, 0.05],
              [0.033, 0.062],
              [0.042, 0.074],
              [0.056, 0.09],
              [0.068, 0.108],
              [0.076, 0.13],
              [0.078, 0.152],
              [0.073, 0.176],
              [0.061, 0.197],
              [0.043, 0.213],
              [0.024, 0.223],
              [0, 0.227],
            ])
          : globe;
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

  // tige de verre + plateaux, centrés dans le globe (la 3ᵉ douille a une
  // grosse torsade : plateau plus large, fil plus épais)
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0xe8f2ef,
    roughness: 0.2,
    transparent: true,
    opacity: 0.7,
  });
  bulb.add(makeCyl(0.008, 0.011, 0.08, stemMat, 0, 0.09, 0));
  bulb.add(makeCyl(v === 3 ? 0.032 : 0.026, v === 3 ? 0.032 : 0.026, 0.006, stemMat, 0, 0.133, 0));

  // fils de support + filament (source de lumière) — une signature par variante
  const wireMat = new THREE.MeshStandardMaterial({
    color: 0x5a5a5a,
    metalness: 0.7,
    roughness: 0.4,
  });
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
  let filY = 0.166;
  if (v === 3) {
    // Grosse torsade : spire épaisse enroulée sur la tige.
    bulb.add(makeCyl(0.004, 0.004, 0.055, wireMat, 0, 0.16, 0));
    const coilPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const t = i / 96;
      const a = t * 5 * Math.PI * 2;
      coilPts.push(new THREE.Vector3(Math.cos(a) * 0.024, 0.152 + t * 0.052, Math.sin(a) * 0.024));
    }
    bulb.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 96, 0.0075, 8, false),
        filamentMat,
      ),
    );
    filY = 0.178;
  } else {
    const half = v === 2 ? 0.012 : 0.017;
    const nZig = v === 2 ? 11 : 9;
    const zigzag = (z: number): THREE.Mesh => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= nZig; i++) {
        const t = i / nZig;
        pts.push(new THREE.Vector3(-half + t * half * 2, 0.166 + (i % 2 === 0 ? 0.007 : 0.018), z));
      }
      return new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3(pts),
          40,
          v === 2 ? 0.0026 : 0.0032,
          6,
          false,
        ),
        filamentMat,
      );
    };
    bulb.add(makeCyl(0.0025, 0.0025, 0.05, wireMat, -half, 0.158, 0));
    bulb.add(makeCyl(0.0025, 0.0025, 0.05, wireMat, half, 0.158, 0));
    if (v === 4) {
      // Ampoule boule : double filament, un plan de chaque côté du stem.
      bulb.add(zigzag(-0.012), zigzag(0.012));
      bulb.add(makeCyl(0.0025, 0.0025, 0.05, wireMat, 0, 0.158, -0.012));
      bulb.add(makeCyl(0.0025, 0.0025, 0.05, wireMat, 0, 0.158, 0.012));
    } else {
      bulb.add(zigzag(0));
    }
    if (v === 2) filY = 0.172;
  }

  // halo additif (légèrement au-dessus du filament)
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xffc76b,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(new THREE.SphereGeometry(v === 4 ? 0.056 : 0.05, 14, 10), glowMat);
  glow.position.y = filY;
  bulb.add(glow);

  const light = new THREE.PointLight(0xffc978, 0, 2.6, 1.6);
  light.position.y = filY;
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
    parts: {
      kind: 'lamp',
      bulb,
      filamentMat,
      glowMat,
      light,
      progress: 1,
      target: 1,
      onAction: () => {},
    },
  };
}

/**
 * Interrupteur sur socle — trois familles selon `variant` (1-3, cyclique),
 * chacune reconnaissable d'un coup d'œil et fidèle à l'icône de l'album :
 * 1 = vieux levier en bois sur pots céramique, 2 = couteau de Frankenstein
 * (lame d'acier à boule de bakélite, bridée entre deux potences de laiton sur
 * planche sombre), 3 = commutateur rotatif bakélite. Le pivot (rotation Z,
 * 0 fermé) et l'empreinte au sol restent communs — interactions inchangées.
 */
export function makeSwitch(
  def: ComponentDef,
  variant = 1,
): { group: THREE.Group; parts: SwitchParts } {
  const v = ((variant - 1) % 3) + 1;
  const group = new THREE.Group();
  const porcelain = new THREE.MeshStandardMaterial({ color: COLORS.porcelain, roughness: 0.5 });
  const brass = new THREE.MeshStandardMaterial({
    color: COLORS.brass,
    metalness: 0.9,
    roughness: 0.22,
  });
  const woodHandle = new THREE.MeshStandardMaterial({ color: COLORS.wood, roughness: 0.65 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x38241d, roughness: 0.78 });
  const steel = new THREE.MeshStandardMaterial({
    color: 0x9aa4ac,
    metalness: 0.85,
    roughness: 0.35,
  });
  const bakelite = new THREE.MeshStandardMaterial({ color: 0x2e1c16, roughness: 0.4 });
  // Le courant de court-circuit traverse toute la partie métallique : elle
  // porte l'émission thermique (intensité pilotée par l'état de jeu).
  brass.emissive.setHex(HEAT_EMISSIVE);
  brass.emissiveIntensity = 0;

  // socle commun : deux pots céramique + plaque de montage (l'3 a un bâti
  // bakélite, même empreinte au sol)
  if (v === 3) {
    group.add(makeBox(0.34, 0.055, 0.16, bakelite, 0, 0.028, 0));
    group.add(makeBox(0.42, 0.014, 0.14, steel, 0, 0.062, 0));
  } else if (v === 2) {
    // Couteau de Frankenstein : planche de bois sombre et deux potences
    // d'acier boulonnées en équerre — les deux points d'appui de la lame.
    group.add(makeBox(0.44, 0.022, 0.15, darkWood, 0, 0.011, 0));
    for (const s of [-1, 1]) {
      const x = s * 0.15;
      group.add(makeBox(0.03, 0.085, 0.05, brass, x, 0.064, 0));
      group.add(makeBox(0.052, 0.012, 0.062, darkWood, x, 0.112, 0));
      const bolt = makeCyl(0.009, 0.009, 0.064, steel, x, 0.078, 0);
      bolt.rotation.x = Math.PI / 2;
      group.add(bolt);
    }
  } else {
    group.add(makeCyl(0.07, 0.08, 0.07, porcelain, -0.15, 0.035, 0));
    group.add(makeCyl(0.07, 0.08, 0.07, porcelain, 0.15, 0.035, 0));
    // plaque de montage entre les socles
    group.add(makeBox(0.42, 0.025, 0.14, woodHandle, 0, 0.013, 0));
  }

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
  pivot.position.set(-0.15, v === 3 ? 0.115 : v === 2 ? 0.118 : 0.108, 0);
  if (v === 3) {
    // Commutateur rotatif : tambour bakélite ailé, le doigt montre l'état.
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 18), bakelite);
    drum.rotation.x = Math.PI / 2;
    drum.position.x = 0.012;
    pivot.add(drum);
    pivot.add(makeBox(0.09, 0.014, 0.018, brass, 0.055, 0, 0));
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.055, 14), bakelite);
    knob.rotation.z = -Math.PI / 5;
    knob.position.set(0.105, 0.018, 0);
    pivot.add(knob);
    pivot.add(makeCyl(0.013, 0.013, 0.016, brass, 0, 0, 0));
  } else {
    const jaws = new THREE.Group();
    for (const s of [-1, 1]) {
      jaws.add(makeBox(0.035, 0.07, 0.012, brass, -0.004, 0.035, s * 0.022));
    }
    pivot.add(jaws);
    if (v === 2) {
      // Couteau de Frankenstein : large lame d'acier plate, bout replié, et
      // boule de bakélite au manche — la silhouette des laboratoires.
      pivot.add(makeBox(0.3, 0.01, 0.042, steel, 0.15, 0, 0));
      pivot.add(makeBox(0.022, 0.03, 0.042, steel, 0.305, -0.012, 0));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14), bakelite);
      knob.position.set(0.345, -0.008, 0);
      pivot.add(knob);
    } else {
      // laison
      const lever = new THREE.Group();
      lever.add(makeBox(0.3, 0.024, 0.03, brass, 0.15, 0, 0));
      const handle = makeBox(0.085, 0.036, 0.044, woodHandle, 0.33, 0, 0);
      lever.add(handle);
      pivot.add(lever);
    }
  }
  group.add(pivot);

  // contact fixe côté droit (à encoche pour la lame, en griffe pour le rotor)
  if (v === 3) {
    const claw = makeBox(0.026, 0.06, 0.05, steel, 0.15, 0.115, 0);
    group.add(claw);
    group.add(makeBox(0.026, 0.02, 0.014, steel, 0.15, 0.15, -0.024));
    group.add(makeBox(0.026, 0.02, 0.014, steel, 0.15, 0.15, 0.024));
  } else if (v === 2) {
    // Second appui : la lame s'encastre dans une fourchette d'acier haute,
    // boulée sur la potence (les cornes serrent la lame à plat).
    const hornL = makeBox(0.016, 0.08, 0.012, steel, 0.15, 0.152, -0.026);
    const hornR = makeBox(0.016, 0.08, 0.012, steel, 0.15, 0.152, 0.026);
    group.add(hornL, hornR);
  } else {
    group.add(makeBox(0.03, 0.085, 0.05, brass, 0.15, 0.12, 0));
    const clipL = makeBox(0.03, 0.03, 0.012, brass, 0.15, 0.155, -0.028);
    const clipR = makeBox(0.03, 0.03, 0.012, brass, 0.15, 0.155, 0.028);
    group.add(clipL, clipR);
  }

  group.userData['interactive'] = { kind: 'switch', id: def.id, action: 'toggle' };
  const parts: SwitchParts = {
    kind: 'switch',
    pivot,
    progress: 1,
    target: 1,
    onAction: () => {},
    heatMats: [brass, steel],
    heat: 0,
    heatTarget: 0,
  };
  return { group, parts };
}

/** Pile de Volta : socle bois, trois bacques de verre (zinc + cuivre), barrettes. */
export function makeBattery(def: ComponentDef): { group: THREE.Group; parts: BatteryParts } {
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: COLORS.wood, roughness: 0.72 });
  const zinc = new THREE.MeshStandardMaterial({
    color: COLORS.zinc,
    metalness: 0.85,
    roughness: 0.38,
  });
  const copper = new THREE.MeshStandardMaterial({
    color: COLORS.copper,
    metalness: 0.9,
    roughness: 0.32,
  });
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
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.058, 0.17, 22, 1, true),
      glassMat,
    );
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
  group.add(makeBox(0.06, 0.014, 0.02, copper, -0.25, 0.285, 0));
  group.add(makeBox(0.06, 0.014, 0.02, zinc, 0.25, 0.285, 0));

  // bornes extérieures : alignées sur `componentTerminals` (2D) — pos à
  // gauche (x−1), neg à droite (x+1). Ainsi la révélation 3D suit le même
  // câblage que le schéma 2D, sans contourner la pile.
  const tPlus = def.terms.find((t) => t === 'pos') ?? def.terms[1]!;
  const tMinus = def.terms.find((t) => t !== 'pos') ?? def.terms[0]!;
  const neg = makeTerminal(terminalRef(def.id, tMinus), [1, 0, 0], '-');
  neg.position.set(0.31, 0.05, 0);
  const pos = makeTerminal(terminalRef(def.id, tPlus), [-1, 0, 0], '+');
  pos.position.set(-0.31, 0.05, 0);
  group.add(neg, pos);

  group.userData['interactive'] = { kind: 'battery', id: def.id, action: 'none' };
  return { group, parts: { kind: 'battery', heatMats: [zinc, copper], heat: 0, heatTarget: 0 } };
}
