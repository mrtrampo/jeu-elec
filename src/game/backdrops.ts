import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Décors d'ambiance de la zone 3D. Chaque décor remplace le fond de scène,
// ajoute un décor de plateau (cylindre ouvert + sol) et adapte l'éclairage.
// ---------------------------------------------------------------------------

export const BACKDROPS = [
  'atelier',
  'espace',
  'piscine',
  'escalade',
  'gymnase',
  'labo',
  'noir',
] as const;

/** Hauteur du sol de la scène : la boîte est posée sur une table au-dessus. */
export const FLOOR_Y = -1.35;

export type BackdropName = (typeof BACKDROPS)[number];

export const BACKDROP_LABELS: Record<BackdropName, string> = {
  atelier: 'Atelier',
  espace: 'Nuit étoilée',
  piscine: 'Piscine',
  escalade: 'Escalade',
  gymnase: 'Gymnase',
  labo: 'Laboratoire',
  noir: 'Noir',
};

/** Les deux lumières de la scène, dont le décor ajuste teinte et intensité. */
export interface LightRig {
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
}

export interface Backdrop {
  /** Petite animation (bulles, étoiles…), appelée à chaque frame. */
  animate?(elapsed: number, dt: number): void;
  dispose(): void;
}

function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function backgroundGradient(top: string, bottom: string): THREE.CanvasTexture {
  return canvasTexture(2, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    c.fillStyle = g;
    c.fillRect(0, 0, 2, 128);
  });
}

/**
 * Mur-cylindre sans plafond autour du plateau (faux décor de studio).
 * Rayon ≤ 7 : la caméra peut zoomer jusqu'à 5.2 et doit rester à l'intérieur.
 */
function cycWall(texture: THREE.Texture, radius = 7, height = 7): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 48, 1, true);
  const mat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide });
  const wall = new THREE.Mesh(geo, mat);
  wall.position.y = height / 2 + FLOOR_Y;
  return wall;
}

function floorDisc(material: THREE.Material, radius = 9): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 48);
  geo.rotateX(-Math.PI / 2);
  const disc = new THREE.Mesh(geo, material);
  disc.position.y = FLOOR_Y;
  disc.receiveShadow = true;
  return disc;
}

// --- Textures procédurales -------------------------------------------------

function workshopWall(): THREE.CanvasTexture {
  return canvasTexture(1024, 512, (c) => {
    c.fillStyle = '#5a4632';
    c.fillRect(0, 0, 1024, 512);
    const plank = 1024 / 8;
    for (let i = 0; i < 8; i++) {
      const light = 20 + ((i * 37) % 9);
      c.fillStyle = `hsl(26, 34%, ${light}%)`;
      c.fillRect(i * plank + 3, 0, plank - 6, 512);
      // veines du bois
      c.strokeStyle = `hsla(26, 30%, ${light - 6}%, 0.7)`;
      for (let v = 0; v < 5; v++) {
        c.beginPath();
        const vx = i * plank + 12 + v * (plank - 24) * 0.22;
        c.moveTo(vx, 0);
        c.bezierCurveTo(vx + 6, 170, vx - 6, 340, vx + 3, 512);
        c.stroke();
      }
    }
    // établi et outils accrochés (silhouettes sombres)
    c.fillStyle = 'rgba(30, 22, 14, 0.55)';
    c.fillRect(0, 380, 1024, 132);
    c.fillRect(180, 120, 14, 150); // scie (manche)
    c.beginPath();
    c.moveTo(174, 270);
    c.lineTo(300, 250);
    c.lineTo(174, 232);
    c.closePath();
    c.fill();
    for (let i = 0; i < 6; i++) {
      c.fillRect(560 + i * 60, 130, 10, 110 + ((i * 53) % 60)); // clés suspendues
    }
  });
}

function tilesTexture(bg: string, grout: string, size = 64): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = grout;
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = bg;
    for (let y = 0; y < 512; y += size) {
      for (let x = 0; x < 512; x += size) {
        c.fillRect(x + 2, y + 2, size - 4, size - 4);
      }
    }
  });
}

/** Petit générateur pseudo-aléatoire déterministe (textures reproductibles). */
function makeRnd(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

/** Herbe de nuit : brins denses verts sombre, un peu plus clairs par endroits. */
function grassTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#2c4620';
    c.fillRect(0, 0, 256, 256);
    const rnd = makeRnd(4242);
    for (let i = 0; i < 3200; i++) {
      const x = rnd() * 256;
      const y = rnd() * 256;
      const h = 80 + rnd() * 35;
      const l = 12 + rnd() * 26;
      c.strokeStyle = `hsl(${h}, ${36 + rnd() * 22}%, ${l}%)`;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (rnd() - 0.5) * 2.6, y - 2 - rnd() * 3.6);
      c.stroke();
    }
  });
}

/** Eau de piscine : fond turquoise strié de caustiques claires. */
function waterTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = '#2f9fc4';
    c.fillRect(0, 0, 256, 256);
    const rnd = makeRnd(999);
    for (let i = 0; i < 110; i++) {
      const x = rnd() * 256;
      const y = rnd() * 256;
      const light = 60 + rnd() * 30;
      c.strokeStyle = `hsla(192, 80%, ${light}%, ${0.25 + rnd() * 0.35})`;
      c.lineWidth = 1.2 + rnd() * 2.4;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + 14, y - 7, x + 30, y + 7, x + 44 + rnd() * 22, y);
      c.stroke();
    }
  });
}

/**
 * Panneaux de salle de bloc : grands panneaux de contreplaqué (veines, joints,
 * vis), grille de T-nuts, voies peintes en pastel et voies au scratch (gaffer).
 * Les volumes et prises sont, eux, de la vraie 3D (voir `gymRoom`).
 * Aléatoire déterministe (congruentiel).
 */
function gymPanelTexture(): THREE.CanvasTexture {
  return canvasTexture(2048, 1024, (c) => {
    let seed = 20261208;
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // --- base contreplaqué, grands panneaux avec joints et vis ---------------
    c.fillStyle = '#b99667';
    c.fillRect(0, 0, 2048, 1024);
    const panelW = 2048 / 4;
    for (let p = 0; p < 4; p++) {
      const light = 57 + ((p * 29) % 8);
      c.fillStyle = `hsl(33, 42%, ${light}%)`;
      c.fillRect(p * panelW + 4, 0, panelW - 8, 1024);
      // veines du bois
      c.strokeStyle = `hsla(33, 36%, ${light - 9}%, 0.4)`;
      c.lineWidth = 2;
      for (let v = 0; v < 11; v++) {
        const vx = p * panelW + 18 + ((v * 47 + p * 13) % (panelW - 36));
        c.beginPath();
        c.moveTo(vx, 0);
        c.bezierCurveTo(vx + 14, 300, vx - 14, 680, vx + 6, 1024);
        c.stroke();
      }
      // joint sombre + vis le long du joint
      c.fillStyle = 'rgba(64, 40, 16, 0.65)';
      c.fillRect(p * panelW, 0, 4, 1024);
      c.fillStyle = 'rgba(46, 28, 10, 0.7)';
      for (let y = 46; y < 1024; y += 118) {
        c.beginPath();
        c.arc(p * panelW + 12, y, 4, 0, Math.PI * 2);
        c.arc(p * panelW + panelW - 12, y, 4, 0, Math.PI * 2);
        c.fill();
      }
    }

    // --- grille de T-nuts (trous filetés où se vissent les volumes) ----------
    for (let y = 56; y < 1024; y += 92) {
      for (let x = 56; x < 2048; x += 92) {
        c.fillStyle = 'rgba(40, 24, 8, 0.3)';
        c.beginPath();
        c.arc(x, y, 3.1, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(255, 240, 214, 0.28)';
        c.beginPath();
        c.arc(x - 0.9, y - 1.1, 1.1, 0, Math.PI * 2);
        c.fill();
      }
    }

    // --- voies peintes en pastel (zones de couleur sur le bois) --------------
    const lanes = [
      { x: 20, w: 380, hue: 'rgba(127, 169, 196,' },
      { x: 470, w: 300, hue: 'rgba(217, 141, 95,' },
      { x: 850, w: 380, hue: 'rgba(159, 184, 119,' },
      { x: 1310, w: 330, hue: 'rgba(181, 138, 198,' },
      { x: 1720, w: 300, hue: 'rgba(217, 192, 95,' },
    ];
    for (const l of lanes) {
      const g = c.createLinearGradient(0, 0, 0, 1024);
      g.addColorStop(0, `${l.hue} 0.16)`);
      g.addColorStop(0.5, `${l.hue} 0.34)`);
      g.addColorStop(1, `${l.hue} 0.12)`);
      c.fillStyle = g;
      c.fillRect(l.x, 0, l.w, 1024);
      // liseré peint délimitant la voie
      c.fillStyle = 'rgba(255,255,255,0.18)';
      c.fillRect(l.x, 0, 4, 1024);
      c.fillRect(l.x + l.w - 4, 0, 4, 1024);
    }

    // --- voies au scratch (gaffer) : tracés sinueux ---------------------------
    const routes = [
      { base: 210, color: '#d3312f' },
      { base: 1040, color: '#1e66c8' },
      { base: 1860, color: '#2f9e44' },
    ];
    for (const route of routes) {
      for (let y = 1000; y > 84; y -= 46) {
        const x = route.base + Math.sin(y * 0.011) * 70 + (rnd() - 0.5) * 14;
        c.save();
        c.translate(x, y);
        c.rotate((rnd() - 0.5) * 0.5);
        c.fillStyle = 'rgba(0,0,0,0.3)';
        c.fillRect(-6.5, -9, 13, 24);
        c.fillStyle = route.color;
        c.fillRect(-6.5, -11, 13, 24);
        c.restore();
      }
    }

    // --- ombrage d'ambiance : plafond sombre en haut, sol assombri en bas ----
    const ao = c.createLinearGradient(0, 0, 0, 1024);
    ao.addColorStop(0, 'rgba(18, 12, 6, 0.42)');
    ao.addColorStop(0.16, 'rgba(18, 12, 6, 0)');
    ao.addColorStop(0.8, 'rgba(18, 12, 6, 0)');
    ao.addColorStop(1, 'rgba(18, 12, 6, 0.5)');
    c.fillStyle = ao;
    c.fillRect(0, 0, 2048, 1024);
  });
}

/** Ajoute une boîte (w×h×d) au groupe et la retourne. */
function addBox(
  group: THREE.Group,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

/**
 * Salle d'escalade immersive : pièce close (quatre murs de panneaux, plafond
 * sombre à poutrelles et rampes LED), volumes pastel vissés sur les murs dont
 * un auto-bevant traversant, retombée en retrait en haut du mur principal,
 * kick noir au pied, et ~190 prises colorées boulonnées (un seul
 * InstancedMesh). La caméra (rayon max 5.2, y max ≈ 5.3) reste dans la pièce.
 */
function gymRoom(group: THREE.Group, textures: THREE.Texture[]): void {
  let seed = 7717;
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  const HALF = 5.9; // demi-largeur de la salle
  const CEIL = 5.6; // plafond : au-dessus de la portée max de la caméra

  // --- murs fermés (panneaux texturés, simple face vers l'intérieur) ---------
  const panelTex = gymPanelTexture();
  textures.push(panelTex);
  const wallMat = new THREE.MeshStandardMaterial({
    map: panelTex,
    // Les murs « s'éclairent eux-mêmes » : sous une lumière hémisphérique,
    // un plan vertical reçoit peu de lumière et vire au bleu froid sinon.
    emissiveMap: panelTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.42,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const wallH = CEIL - FLOOR_Y;
  const addWall = (x: number, z: number, ry: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, wallH), wallMat);
    m.position.set(x, FLOOR_Y + wallH / 2, z);
    m.rotation.y = ry;
    group.add(m);
  };
  addWall(0, -HALF, 0);
  addWall(0, HALF, Math.PI);
  addWall(-HALF, 0, Math.PI / 2);
  addWall(HALF, 0, -Math.PI / 2);

  // --- plafond industriel : dalle sombre, poutrelles, rampes LED ------------
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshStandardMaterial({ color: 0x272c34, roughness: 0.95, side: THREE.DoubleSide }),
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = CEIL;
  group.add(ceil);
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x40474f,
    roughness: 0.55,
    metalness: 0.5,
  });
  for (const bx of [-4.4, -1.5, 1.5, 4.4]) {
    addBox(group, HALF * 2, 0.16, 0.16, beamMat, bx, CEIL - 0.16, 0);
  }
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xeef5ff });
  for (const lx of [-2.95, 0, 2.95]) {
    addBox(group, 9.6, 0.035, 0.2, ledMat, lx, CEIL - 0.3, 0);
  }
  // Lumière indirecte des rampes : sans elles, les murs verticaux restent
  // noirs (hemi + soleil n'éclairent que les surfaces horizontales).
  for (const px of [-2.8, 2.8]) {
    const fill = new THREE.PointLight(0xeaf2ff, 20, 16, 1.7);
    fill.position.set(px, CEIL - 0.55, 0);
    group.add(fill);
  }

  // --- kick noir au pied des murs (transition sol ↔ mur) ---------------------
  const kickMat = new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.9 });
  addBox(group, HALF * 2, 0.55, 0.26, kickMat, 0, FLOOR_Y + 0.27, -HALF + 0.2);
  addBox(group, 0.26, 0.55, HALF * 2, kickMat, -HALF + 0.2, FLOOR_Y + 0.27, 0);
  addBox(group, 0.26, 0.55, HALF * 2, kickMat, HALF - 0.2, FLOOR_Y + 0.27, 0);

  // --- volumes pastel vissés sur les murs ------------------------------------
  const volumes: { mesh: THREE.Mesh; hw: number; hh: number; hd: number }[] = [];
  const addVolume = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    color: number,
  ): void => {
    const m = addBox(
      group,
      w,
      h,
      d,
      new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
      x,
      y,
      z,
    );
    m.rotation.set(rx, ry, 0);
    m.updateMatrix();
    volumes.push({ mesh: m, hw: w / 2, hh: h / 2, hd: d / 2 });
  };
  // rx > 0 : le haut du volume s'écarte du mur (pris dans le mur par sa base)
  addVolume(6.6, 1.35, 0.55, -1.3, 3.4, -5.33, 0.5, 0.02, 0xd98d5f); // auto-bevant
  addVolume(1.6, 1.7, 0.6, 2.5, 1.55, -5.55, 0.14, 0.3, 0x7fa9c4);
  addVolume(1.2, 2.3, 0.55, -3.6, 1.1, -5.55, 0, -0.26, 0x9fb877);
  addVolume(1.35, 1.35, 0.5, 0.1, 0.75, -5.58, 0.18, 0.12, 0xd9c05f);
  addVolume(1.4, 1.9, 0.55, -5.55, 1.45, -1.9, 0, Math.PI / 2 - 0.2, 0xb58ac6);
  addVolume(1.5, 1.4, 0.5, 5.55, 1.2, 1.4, 0, -Math.PI / 2 + 0.15, 0xd98d5f);

  // --- retombée (soffit) : le haut du mur principal plombe sur la salle ------
  const soffit = addBox(
    group,
    HALF * 2,
    0.28,
    2.1,
    new THREE.MeshStandardMaterial({ color: 0x6f5438, roughness: 0.9 }),
    0,
    4.86,
    -HALF + 1.06,
  );
  soffit.rotation.x = -0.42; // bas vers la salle, haut contre le mur

  // --- prises boulonnées : un seul InstancedMesh -----------------------------
  const holdGeo = new THREE.IcosahedronGeometry(1, 0);
  const holdMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 });
  const palette = [
    '#e64a3b',
    '#2f80c3',
    '#f2c33c',
    '#4caf6d',
    '#8e44ad',
    '#f57c1f',
    '#009688',
    '#d81b8c',
    '#e8e4da',
    '#2a2f36',
  ].map((s) => new THREE.Color(s));
  const mats: THREE.Matrix4[] = [];
  const cols: THREE.Color[] = [];
  const translation = (x: number, y: number, z: number): THREE.Matrix4 =>
    new THREE.Matrix4().makeTranslation(x, y, z);
  /** Pose une prise sur la surface `surf` (repère où +z est la normale). */
  const pushHold = (surf: THREE.Matrix4, u: number, v: number, halfDepth: number): void => {
    const s = 0.045 + rnd() * 0.04;
    const crimp = rnd() < 0.4; // arête (aplatie) ou goutte d'eau (ronde)
    const local = new THREE.Matrix4().makeRotationZ(rnd() * Math.PI * 2);
    local.scale(new THREE.Vector3(s * (crimp ? 1.35 : 1), s * (crimp ? 0.75 : 1), s * 0.55));
    const at = translation(u, v, halfDepth + s * 0.28).multiply(local);
    mats.push(new THREE.Matrix4().multiplyMatrices(surf, at));
    cols.push(palette[Math.floor(rnd() * palette.length)]!);
  };
  // mur principal : 5 voies qui serpentent du tapis au soffit
  for (let lane = 0; lane < 5; lane++) {
    const cx = -4.9 + lane * 2.45;
    const phase = rnd() * 6.28;
    for (let i = 0; i < 15; i++) {
      const y = -0.55 + i * 0.36 + (rnd() - 0.5) * 0.14;
      const x = cx + Math.sin(y * 0.9 + phase) * 0.62 + (rnd() - 0.5) * 0.3;
      pushHold(translation(x, y, -HALF + 0.02), 0, 0, 0.02);
    }
  }
  // murs latéraux : semis lâche
  for (const side of [-1, 1]) {
    const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const surf0 = translation(side * (HALF - 0.02), 0, 0).multiply(
      new THREE.Matrix4().makeRotationY(ry),
    );
    for (let i = 0; i < 26; i++) {
      const y = -0.5 + rnd() * 4.4;
      const z = -4.6 + rnd() * 9.2;
      pushHold(translation(0, y, z).premultiply(surf0), 0, 0, 0.02);
    }
  }
  // faces des volumes (l'auto-bevant, plus grand, est plus équipé)
  for (const v of volumes) {
    const n = v.hw > 3 ? 24 : 11;
    for (let i = 0; i < n; i++) {
      pushHold(v.mesh.matrix, (rnd() * 2 - 1) * v.hw * 0.86, (rnd() * 2 - 1) * v.hh * 0.8, v.hd);
    }
  }
  const holds = new THREE.InstancedMesh(holdGeo, holdMat, mats.length);
  for (let i = 0; i < mats.length; i++) {
    holds.setMatrixAt(i, mats[i]!);
    holds.setColorAt(i, cols[i]!);
  }
  holds.instanceMatrix.needsUpdate = true;
  if (holds.instanceColor) holds.instanceColor.needsUpdate = true;
  group.add(holds);
}

/**
 * Salle de gymnase artistique (agrès féminins) : pièce close comme la salle
 * de bloc, mais ici le tapis de sol occupe le centre et les quatre agrès
 * gravitent autour — poutre, barres asymétriques, table de saut (piste,
 * tremplin, tapis de réception) — avec échelles de mur et guirlandes de
 * fanions. La caméra (rayon max 5.2, y max ≈ 5.3) reste dans la pièce ; les
 * agrès hauts (barres : sommet à ≈ 2,7 au-dessus du sol) sont près des murs.
 */

/** Mur de salle des sports : plâtrière claire, bandeau bas bleu, liserés. */
function gymWallTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 512, (c) => {
    c.fillStyle = '#e8e3d7'; // plâtrière claire
    c.fillRect(0, 0, 1024, 512);
    const bandTop = 288; // bandeau bas : 44 % de la hauteur du mur
    c.fillStyle = '#2f4f78';
    c.fillRect(0, bandTop, 1024, 512 - bandTop);
    c.fillStyle = '#f5f2ea'; // liseré clair au sommet du bandeau
    c.fillRect(0, bandTop - 7, 1024, 9);
    c.fillStyle = '#c0453a'; // fin liseré rouge
    c.fillRect(0, bandTop + 11, 1024, 6);
    c.strokeStyle = 'rgba(18, 32, 54, 0.45)'; // joints des panneaux du bandeau
    c.lineWidth = 2;
    for (let x = 64; x < 1024; x += 128) {
      c.beginPath();
      c.moveTo(x, bandTop + 22);
      c.lineTo(x, 512);
      c.stroke();
    }
    c.fillStyle = 'rgba(24, 30, 42, 0.5)'; // plinthe
    c.fillRect(0, 468, 1024, 44);
  });
}

/**
 * miroir de salle : faux reflet stylisé (dégradé froid + coulées de lumière),
 * auto-éclairé comme les murs — un vrai Reflector coûterait un rendu
 * supplémentaires par frame pour des écrans d'élève modestes.
 */
function mirrorTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 384, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 384);
    g.addColorStop(0, '#e9f0f4'); // le haut reflète le mur clair
    g.addColorStop(0.55, '#bccdd8');
    g.addColorStop(0.8, '#93a7b4');
    g.addColorStop(1, '#7c8f9c'); // le bas reflète le sol/tapis
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 384);
    // ligne d'horizon reflétée, à peine marquée
    c.fillStyle = 'rgba(58, 78, 96, 0.35)';
    c.fillRect(0, 300, 256, 3);
    // coulées de lumière en biais
    c.fillStyle = 'rgba(255, 255, 255, 0.34)';
    c.beginPath();
    c.moveTo(30, 0);
    c.lineTo(86, 0);
    c.lineTo(6, 384);
    c.lineTo(-30, 384);
    c.closePath();
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.18)';
    c.beginPath();
    c.moveTo(150, 0);
    c.lineTo(178, 0);
    c.lineTo(112, 384);
    c.lineTo(92, 384);
    c.closePath();
    c.fill();
    // joint entre deux modules de miroir
    c.fillStyle = 'rgba(40, 54, 68, 0.4)';
    c.fillRect(126, 0, 3, 384);
  });
}

/** Prairie de lattes (sol en bois clair), pour le tour du tapis. */
function mapleFloorTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = '#c9a26b';
    c.fillRect(0, 0, 512, 512);
    const rnd = makeRnd(2718);
    for (let i = 0; i < 8; i++) {
      const light = 56 + ((i * 29) % 10);
      c.fillStyle = `hsl(35, 40%, ${light}%)`;
      c.fillRect(0, i * 64 + 2, 512, 60);
      c.strokeStyle = `hsla(32, 34%, ${light - 10}%, 0.5)`; // veines
      c.lineWidth = 1.4;
      for (let v = 0; v < 4; v++) {
        const vy = i * 64 + 10 + v * 14;
        c.beginPath();
        c.moveTo(0, vy);
        c.bezierCurveTo(170, vy + 6, 340, vy - 6, 512, vy + 3);
        c.stroke();
      }
      c.fillStyle = 'rgba(96, 66, 30, 0.35)'; // joint de latte
      c.fillRect(0, i * 64, 512, 2);
    }
    // quelques marques de pas / scotch usé, discrètes
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(70, 50, 25, ${0.05 + rnd() * 0.08})`;
      c.fillRect(rnd() * 512, rnd() * 512, 3 + rnd() * 8, 2 + rnd() * 4);
    }
  });
}

/** Tapis de sol (sol de gymnastique) : bleu, ligne blanche de bord. */
function carpetTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = '#2e5e9e';
    c.fillRect(0, 0, 512, 512);
    const rnd = makeRnd(31415);
    for (let i = 0; i < 2800; i++) {
      // grain du tapis
      c.fillStyle = `rgba(255, 255, 255, ${0.015 + rnd() * 0.03})`;
      c.fillRect(rnd() * 512, rnd() * 512, 2, 1);
      c.fillStyle = `rgba(10, 25, 55, ${0.02 + rnd() * 0.04})`;
      c.fillRect(rnd() * 512, rnd() * 512, 2, 1);
    }
    c.strokeStyle = '#f2efe6'; // ligne blanche de délimitation
    c.lineWidth = 9;
    c.strokeRect(26, 26, 460, 460);
  });
}

/** Guirlande de fanions triangulaires le long d'un mur (axe X ou Z). */
function pennantGarland(
  group: THREE.Group,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  y: number,
  alongZ: boolean,
): void {
  const colors = [0xe0483c, 0xf2c33c, 0x3f7fbf, 0xe8e2d4];
  const n = 13;
  const w = 0.085;
  const h = 0.22;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const cx = x1 + (x2 - x1) * t;
    const cz = z1 + (z2 - z1) * t;
    const sag = Math.sin(t * Math.PI) * 0.16; // la guirlande pend entre deux murs
    const geo = new THREE.BufferGeometry();
    if (alongZ) {
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [cx, y - sag, cz - w, cx, y - sag, cz + w, cx, y - sag - h, cz],
          3,
        ),
      );
    } else {
      geo.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [cx - w, y - sag, cz, cx + w, y - sag, cz, cx, y - sag - h, cz],
          3,
        ),
      );
    }
    geo.computeVertexNormals();
    group.add(
      new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: colors[i % colors.length]!,
          side: THREE.DoubleSide,
        }),
      ),
    );
  }
  // le fil tendu
  const len = Math.hypot(x2 - x1, z2 - z1);
  const string = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.016, 0.016),
    new THREE.MeshBasicMaterial({ color: 0x55483a }),
  );
  string.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
  // rotation de +X vers la direction (dx, dz) du fil
  string.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
  group.add(string);
}

/**
 * Échelle de mur (barres russes / espalyr) : deux montants + barreaux.
 * `half` = demi-largeur entre montants, `rungLen` = longueur des barreaux —
 * le gymnase en double deux et les élargis (0.45 / 0.9).
 */
function wallLadder(
  group: THREE.Group,
  x: number,
  z: number,
  ry: number,
  half = 0.32,
  rungLen = 0.64,
): void {
  const wood = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.75 });
  const railH = 3.0;
  for (const dx of [-half, half]) {
    const rail = addBox(
      group,
      0.07,
      railH,
      0.07,
      wood,
      x + dx * Math.cos(ry),
      FLOOR_Y + railH / 2 + 0.15,
      z - dx * Math.sin(ry),
    );
    rail.rotation.y = ry;
  }
  const rungGeo = new THREE.CylinderGeometry(0.022, 0.022, rungLen, 8);
  for (let i = 0; i < 8; i++) {
    const rung = new THREE.Mesh(rungGeo, wood);
    const ly = FLOOR_Y + 0.45 + i * 0.33;
    rung.position.set(x, ly, z);
    rung.rotation.z = Math.PI / 2;
    rung.rotation.y = ry;
    group.add(rung);
  }
}

function gymnaseRoom(group: THREE.Group, textures: THREE.Texture[]): void {
  const HALF = 5.9;
  const CEIL = 5.6;

  // --- murs fermés (plâtrière + bandeau bleu, self-éclairés comme l'escalade)
  const wallTex = gymWallTexture();
  textures.push(wallTex);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    emissiveMap: wallTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.42,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  const wallH = CEIL - FLOOR_Y;
  const addWall = (x: number, z: number, ry: number): void => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, wallH), wallMat);
    m.position.set(x, FLOOR_Y + wallH / 2, z);
    m.rotation.y = ry;
    group.add(m);
  };
  addWall(0, -HALF, 0);
  addWall(0, HALF, Math.PI);
  addWall(-HALF, 0, Math.PI / 2);
  addWall(HALF, 0, -Math.PI / 2);

  // --- plafond industriel : dalle sombre, poutrelles, rampes LED ------------
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF * 2, HALF * 2),
    new THREE.MeshStandardMaterial({ color: 0x272c34, roughness: 0.95, side: THREE.DoubleSide }),
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = CEIL;
  group.add(ceil);
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x40474f,
    roughness: 0.55,
    metalness: 0.5,
  });
  for (const bx of [-4.4, -1.5, 1.5, 4.4]) {
    addBox(group, HALF * 2, 0.16, 0.16, beamMat, bx, CEIL - 0.16, 0);
  }
  const ledMat = new THREE.MeshBasicMaterial({ color: 0xeef5ff });
  for (const lx of [-2.95, 0, 2.95]) {
    addBox(group, 9.6, 0.035, 0.2, ledMat, lx, CEIL - 0.3, 0);
  }
  for (const px of [-2.8, 2.8]) {
    const fill = new THREE.PointLight(0xeaf2ff, 20, 16, 1.7);
    fill.position.set(px, CEIL - 0.55, 0);
    group.add(fill);
  }

  // --- guirlandes de fanions en haut des murs ------------------------------
  pennantGarland(group, -HALF + 0.3, -HALF + 0.25, HALF - 0.3, -HALF + 0.25, 3.55, false);
  pennantGarland(group, -HALF + 0.25, -HALF + 0.3, -HALF + 0.25, HALF - 0.3, 3.55, true);
  pennantGarland(group, HALF - 0.25, -HALF + 0.3, HALF - 0.25, HALF - 0.3, 3.55, true);

  // --- sol : parquet clair, tapis de sol central, modules de tapis ----------
  const maple = mapleFloorTexture();
  maple.wrapS = maple.wrapT = THREE.RepeatWrapping;
  maple.repeat.set(6, 6);
  textures.push(maple);
  group.add(floorDisc(new THREE.MeshStandardMaterial({ map: maple, roughness: 0.8 })));
  const carpet = carpetTexture();
  textures.push(carpet);
  const carpetMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6.6, 6.6),
    new THREE.MeshStandardMaterial({ map: carpet, roughness: 0.98 }),
  );
  carpetMesh.rotation.x = -Math.PI / 2;
  carpetMesh.position.y = FLOOR_Y + 0.015;
  carpetMesh.receiveShadow = true;
  group.add(carpetMesh);
  // modules de tapis (rouge/bleu comme en salle) : 4 côtés + 4 coins.
  // Le praticable est reculé (bords à ±4.1) : la couronne libre jusqu'aux
  // murs (±5.9) reçoit les agrès — disposés AUTOUR de lui, jamais dessus.
  const matRed = new THREE.MeshStandardMaterial({ color: 0xa63d33, roughness: 0.95 });
  const matBlue = new THREE.MeshStandardMaterial({ color: 0x28538f, roughness: 0.95 });
  const matH = 0.14;
  const addMat = (w: number, d: number, x: number, z: number, mat: THREE.Material): void => {
    addBox(group, w, matH, d, mat, x, FLOOR_Y + matH / 2, z);
  };
  addMat(6.6, 0.8, 0, -3.7, matRed);
  addMat(6.6, 0.8, 0, 3.7, matRed);
  addMat(0.8, 6.6, -3.7, 0, matBlue);
  addMat(0.8, 6.6, 3.7, 0, matBlue);
  addMat(0.8, 0.8, -3.7, -3.7, matBlue);
  addMat(0.8, 0.8, 3.7, -3.7, matBlue);
  addMat(0.8, 0.8, -3.7, 3.7, matBlue);
  addMat(0.8, 0.8, 3.7, 3.7, matBlue);

  // --- poutre : au nord, dans la largeur (X), sur sa protection -------------
  // Dimensions FIG : 5 m de long, 10 cm de large, haut 1,25 m ; corps beige
  // sangle comme les poutres de compétition récentes (et non le vieux bleu).
  // Entourée de ses tapis : dessous, sortie (est) et tremplin d'entrée (ouest).
  {
    const beamMatP = new THREE.MeshStandardMaterial({ color: 0xd2bc92, roughness: 0.85 });
    const steel = new THREE.MeshStandardMaterial({
      color: 0x6a7480,
      roughness: 0.4,
      metalness: 0.6,
    });
    // tapis de protection sous la poutre (bleu, comme en salle)
    addBox(group, 6.2, matH, 1.7, matBlue, -0.5, FLOOR_Y + matH / 2, -5.0);
    // tapis de réception en sortie (est) : plus épais, rouge sur bleu
    addBox(group, 1.4, 0.2, 1.7, matRed, 3.3, FLOOR_Y + 0.1, -5.0);
    addBox(group, 1.42, 0.05, 1.72, matBlue, 3.3, FLOOR_Y + 0.2 + 0.025, -5.0);
    const g = new THREE.Group();
    const top = addBox(g, 0.1, 0.09, 5.0, beamMatP, 0, 1.205, 0);
    top.castShadow = true;
    for (const lz of [-1.8, 1.8]) {
      addBox(g, 0.08, 1.16, 0.08, steel, 0, 0.58, lz); // pied
      addBox(g, 0.5, 0.05, 0.16, steel, 0, 0.025, lz); // platine
    }
    addBox(g, 0.06, 0.06, 3.6, steel, 0, 0.35, 0); // traverse
    g.position.set(-0.5, FLOOR_Y + matH, -5.0);
    g.rotation.y = Math.PI / 2; // la poutre court dans X
    group.add(g);
    // tremplin d'entrée : cale au sol, haute côté poutre (FIG : ≤ 3 cm côté
    // prise, 20 cm côté appareil) — posé sur le tapis, à l'ouest de la poutre.
    const wood = new THREE.MeshStandardMaterial({ color: 0xd9cbb4, roughness: 0.7 });
    addBox(group, 0.56, 0.04, 0.94, steel, -3.3, FLOOR_Y + matH + 0.02, -4.62);
    const board = addBox(group, 0.5, 0.06, 0.9, wood, -3.3, FLOOR_Y + matH + 0.11, -4.62);
    board.rotation.x = 0.17; // le bord −Z (côté poutre) se relève
  }

  // --- barres asymétriques : à l'est, pivotées de 90° (dans la profondeur) ---
  // Modèle récent (FIG) : montants en tube carré galvanisé, barres aluminium
  // de 2,4 m (Ø 4 cm) à 2,5 m / 1,75 m, colliers d'extrémité sombres et
  // câbles de tension ancrés au sol — plus les quatre rondins d'autrefois.
  // Le tapis de protection couvre tout le dessous, entrées et sorties compris.
  {
    const post = new THREE.MeshStandardMaterial({
      color: 0x8d979f,
      roughness: 0.42,
      metalness: 0.6,
    });
    const bar = new THREE.MeshStandardMaterial({
      color: 0xb9c0c6,
      roughness: 0.35,
      metalness: 0.55,
    });
    const clamp = new THREE.MeshStandardMaterial({
      color: 0x4a5158,
      roughness: 0.5,
      metalness: 0.4,
    });
    const cable = new THREE.MeshStandardMaterial({
      color: 0x7d858c,
      roughness: 0.5,
      metalness: 0.6,
    });
    // tapis : sous les barres et jusqu'aux ancres de câbles (z ±2.05)
    addBox(group, 1.7, matH, 4.6, matBlue, 5.0, FLOOR_Y + matH / 2, 0);
    const g = new THREE.Group();
    const HIGH = 2.5; // hauteurs FIG au-dessus du tapis
    const LOW = 1.75;
    const OFF = 0.6; // écart entre les deux plans de barres
    const barGeo = new THREE.CylinderGeometry(0.02, 0.02, 2.4, 10);
    for (const sx of [-1, 1]) {
      for (const [z, h] of [
        [-OFF, HIGH],
        [OFF, LOW],
      ] as const) {
        addBox(g, 0.18, 0.05, 0.18, clamp, sx * 1.2, 0.025, z); // platine
        addBox(g, 0.07, h, 0.07, post, sx * 1.2, h / 2, z); // montant carré
        addBox(g, 0.1, 0.1, 0.1, clamp, sx * 1.2, h, z); // collier d'extrémité
        // câble de tension : du sommet du montant vers une ancre au sol
        const a = new THREE.Vector3(sx * 1.2, h, z);
        const b = new THREE.Vector3(sx * 2.05, 0.02, z);
        const dir = b.clone().sub(a);
        const wire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.006, 0.006, dir.length(), 6),
          cable,
        );
        wire.position.copy(a).addScaledVector(dir, 0.5);
        wire.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        g.add(wire);
      }
    }
    const hi = new THREE.Mesh(barGeo, bar);
    hi.rotation.z = Math.PI / 2;
    hi.position.set(0, HIGH, -OFF);
    g.add(hi);
    const lo = new THREE.Mesh(barGeo, bar);
    lo.rotation.z = Math.PI / 2;
    lo.position.set(0, LOW, OFF);
    g.add(lo);
    g.position.set(5.0, FLOOR_Y + matH, 0);
    g.rotation.y = Math.PI / 2; // pivotées de 90° : les barres courent en Z
    group.add(g);
  }

  // --- saut : au sud, parallèle au mur (piste → tremplin → table → réception)
  {
    const base = new THREE.MeshStandardMaterial({
      color: 0x3a4450,
      roughness: 0.6,
      metalness: 0.25,
    });
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x2e5e9e, roughness: 0.8 });
    const runwayMat = new THREE.MeshStandardMaterial({ color: 0x55606e, roughness: 0.85 });
    const matRed = new THREE.MeshStandardMaterial({ color: 0xa63d33, roughness: 0.95 });
    const g = new THREE.Group();
    addBox(g, 0.85, 0.05, 2.2, runwayMat, 0, 0.025, 1.9); // piste
    // Tremplin : caleiforme qui s'élève vers la table (FIG : côté piste
    // ≤ 3 cm, côté appareil 20 cm) — l'inverse de l'ancien modèle penché.
    const board = addBox(
      g,
      0.5,
      0.06,
      0.9,
      new THREE.MeshStandardMaterial({ color: 0xd9cbb4, roughness: 0.7 }),
      0,
      0.13,
      0.85,
    );
    board.rotation.x = 0.17;
    addBox(g, 0.6, 0.95, 0.75, base, 0, 0.475, 0); // socle
    const table = addBox(g, 0.9, 0.09, 1.25, tableMat, 0, 1.06, -0.05);
    table.rotation.x = 0.22; // plateau incliné
    table.castShadow = true;
    addBox(g, 1.7, 0.5, 1.5, matRed, 0, 0.25, -1.5); // tapis de réception
    addBox(
      g,
      1.72,
      0.08,
      1.52,
      new THREE.MeshStandardMaterial({ color: 0x28538f, roughness: 0.9 }),
      0,
      0.52,
      -1.5,
    );
    g.position.set(0.4, FLOOR_Y, 5.0);
    g.rotation.y = -Math.PI / 2; // la piste court dans X, réception vers l'est
    group.add(g);
  }

  // --- espalyr doublé + miroirs : au mur ouest --------------------------------
  // Deux escalades de mur élargies (montants à ±0.45, barreaux de 0.9 m),
  // encadrées de deux miroirs de salle — le quatrième côté du carré des
  // agrès, en face des barres pivotées.
  {
    const mirrorTex = mirrorTexture();
    textures.push(mirrorTex);
    const mirrorMat = new THREE.MeshStandardMaterial({
      map: mirrorTex,
      emissiveMap: mirrorTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.5,
      roughness: 0.12,
      metalness: 0.3,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x555c63,
      roughness: 0.45,
      metalness: 0.55,
    });
    for (const mz of [-1.95, 1.95]) {
      addBox(group, 0.05, 2.42, 1.62, frameMat, -HALF + 0.03, FLOOR_Y + 1.35, mz); // cadre
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.3), mirrorMat);
      pane.position.set(-HALF + 0.065, FLOOR_Y + 1.35, mz);
      pane.rotation.y = Math.PI / 2; // face vers l'intérieur de la salle
      group.add(pane);
    }
    wallLadder(group, -HALF + 0.12, -0.55, Math.PI / 2, 0.45, 0.9);
    wallLadder(group, -HALF + 0.12, 0.55, Math.PI / 2, 0.45, 0.9);
  }

  // --- pile de tapis : coin avant droit --------------------------------------
  {
    const matRed = new THREE.MeshStandardMaterial({ color: 0xa63d33, roughness: 0.95 });
    const matBlue = new THREE.MeshStandardMaterial({ color: 0x28538f, roughness: 0.95 });
    const slabs: [THREE.Material, number, number][] = [
      [matRed, 0.11, 0.1],
      [matBlue, 0.33, -0.06],
      [matRed, 0.55, 0.04],
    ];
    for (const [mat, y, rot] of slabs) {
      const m = addBox(group, 1.5, 0.22, 0.75, mat, 4.7, FLOOR_Y + y, 4.55);
      m.rotation.y = rot;
    }
  }
}

/**
 * Tapis de réception de bloc (crash pads) : modules bleu foncé avec coutures,
 * léger dégradé de volume et variations de teinte.
 */
function padsTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = '#1d4265';
    c.fillRect(0, 0, 512, 512);
    const cell = 256;
    for (let py = 0; py < 2; py++) {
      for (let px = 0; px < 2; px++) {
        const hueShift = ((px * 7 + py * 13) % 5) - 2;
        const x = px * cell;
        const y = py * cell;
        // corps du tapis, léger bombé
        const g = c.createLinearGradient(x, y, x, y + cell);
        g.addColorStop(0, `hsl(${207 + hueShift}, 44%, 30%)`);
        g.addColorStop(0.5, `hsl(${207 + hueShift}, 46%, 26%)`);
        g.addColorStop(1, `hsl(${207 + hueShift}, 48%, 21%)`);
        c.fillStyle = g;
        c.fillRect(x + 4, y + 4, cell - 8, cell - 8);
        // coulure (creux de couture)
        c.strokeStyle = 'rgba(8, 20, 34, 0.85)';
        c.lineWidth = 6;
        c.strokeRect(x + 4, y + 4, cell - 8, cell - 8);
        // bourrelet clair au-dessus de la couture
        c.strokeStyle = 'rgba(150, 185, 215, 0.16)';
        c.lineWidth = 2;
        c.strokeRect(x + 8, y + 8, cell - 16, cell - 16);
        // grain du tissu
        c.fillStyle = 'rgba(255,255,255,0.03)';
        for (let i = 0; i < 420; i++) {
          const gx = x + 8 + Math.random() * (cell - 16);
          const gy = y + 8 + Math.random() * (cell - 16);
          c.fillRect(gx, gy, 2, 1);
        }
        // marque de scotch de voie sur quelques tapis
        if ((px + py) % 2 === 0) {
          c.save();
          c.translate(x + cell * 0.72, y + cell * 0.3);
          c.rotate(-0.35);
          c.fillStyle = 'rgba(211, 49, 47, 0.8)';
          c.fillRect(-22, -6, 44, 12);
          c.restore();
        }
      }
    }
  });
}

// --- Fabrique des décors ----------------------------------------------------

export function applyBackdrop(scene: THREE.Scene, rig: LightRig, name: BackdropName): Backdrop {
  const group = new THREE.Group();
  const textures: THREE.Texture[] = [];
  let stars: THREE.Points | null = null;
  let waterTex: THREE.Texture | null = null;
  let flies: THREE.Points | null = null;
  let fireflyPhase: Float32Array | null = null;
  let fireflyBase: Float32Array | null = null;

  switch (name) {
    case 'atelier': {
      scene.background = backgroundGradient('#d9cbb4', '#b1936f');
      const wall = workshopWall();
      textures.push(wall);
      group.add(cycWall(wall));
      group.add(floorDisc(new THREE.MeshStandardMaterial({ color: 0x4d3b28, roughness: 0.92 })));
      rig.hemi.color.set(0xfff3e0);
      rig.hemi.groundColor.set(0x8d7a63);
      rig.hemi.intensity = 1.05;
      rig.sun.color.set(0xfff1dc);
      rig.sun.intensity = 1.5;
      break;
    }
    case 'espace': {
      // Nuit étoilée : un champ herbeux sous le ciel, la boîte posée à même
      // le sol (support vide côté scène).
      scene.background = new THREE.Color(0x030510);
      scene.fog = new THREE.Fog(0x05080f, 9, 24);
      const grass = grassTexture();
      grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
      grass.repeat.set(9, 9);
      textures.push(grass);
      // Teinte bleutée : une prairie de nuit, éclairée par la lune.
      const ground = floorDisc(
        new THREE.MeshStandardMaterial({ map: grass, color: 0x7d90bd, roughness: 1 }),
        9,
      );
      ground.position.y = -0.027; // sous la boîte : l'herbe tient lieu de support
      group.add(ground);
      const positions = new Float32Array(900 * 3);
      for (let i = 0; i < 900; i++) {
        const r = 11 + Math.random() * 7;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * 0.9;
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      stars = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color: 0xd6e4ff,
          size: 0.11,
          sizeAttenuation: true,
          fog: false,
        }),
      );
      group.add(stars);
      // Lune basse, près de l'horizon, visible quand on relève la caméra
      const moonPos = new THREE.Vector3(-2.6, 1.5, -9.5);
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.5, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }),
      );
      moon.position.copy(moonPos);
      group.add(moon);
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 24, 24),
        new THREE.MeshBasicMaterial({
          color: 0xfff4d6,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      halo.position.copy(moonPos);
      group.add(halo);
      // Lucioles qui flottent au-dessus de l'herbe
      const nFire = 26;
      const fireflies = new Float32Array(nFire * 3);
      fireflyPhase = new Float32Array(nFire * 3);
      for (let i = 0; i < nFire; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 0.8 + Math.random() * 2.2;
        fireflies[i * 3] = Math.cos(a) * r;
        fireflies[i * 3 + 1] = 0.15 + Math.random() * 1.0;
        fireflies[i * 3 + 2] = Math.sin(a) * r;
        for (let k = 0; k < 3; k++) fireflyPhase[i * 3 + k] = Math.random() * Math.PI * 2;
      }
      fireflyBase = fireflies.slice();
      const fireGeo = new THREE.BufferGeometry();
      fireGeo.setAttribute('position', new THREE.BufferAttribute(fireflies, 3));
      flies = new THREE.Points(
        fireGeo,
        new THREE.PointsMaterial({
          color: 0xd8ff8a,
          size: 0.05,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      group.add(flies);
      rig.hemi.color.set(0x9fb6e6);
      rig.hemi.groundColor.set(0x0a1222);
      rig.hemi.intensity = 0.55;
      rig.sun.color.set(0xcfe0ff);
      rig.sun.intensity = 0.85;
      break;
    }
    case 'piscine': {
      // Sur l'eau, pas dedans : la boîte flotte sur une bouée (support côté
      // scène), sous un ciel clair au-dessus du bassin.
      scene.background = backgroundGradient('#cdeffd', '#8ed8f2');
      scene.fog = new THREE.Fog(0xbfe6f6, 12, 30);
      const water = waterTexture();
      water.wrapS = water.wrapT = THREE.RepeatWrapping;
      water.repeat.set(5, 5);
      textures.push(water);
      const sea = floorDisc(
        new THREE.MeshStandardMaterial({ map: water, roughness: 0.18, metalness: 0.3 }),
        11,
      );
      // Surface à peu près au centre du boudin de la bouée (rayon 0,3,
      // dessus à -0,025) : la bouée semble à moitié enfoncée dans l'eau.
      sea.position.y = -0.3;
      group.add(sea);
      // Tour de plage : dalle claire qui ceinture le bassin à hauteur d'eau.
      const deck = new THREE.Mesh(
        new THREE.RingGeometry(10.4, 14, 48),
        new THREE.MeshStandardMaterial({ color: 0xe6dfcd, roughness: 0.9 }),
      );
      deck.rotation.x = -Math.PI / 2;
      deck.position.y = -0.285; // la dalle affleure la surface
      deck.receiveShadow = true;
      group.add(deck);
      waterTex = water;
      rig.hemi.color.set(0xf2fbff);
      rig.hemi.groundColor.set(0x7fc4de);
      rig.hemi.intensity = 1.35;
      rig.sun.color.set(0xfff8e8);
      rig.sun.intensity = 1.6;
      break;
    }
    case 'escalade': {
      // Pièce close : la salle elle-même remplace fond + mur cyclorama.
      scene.background = new THREE.Color(0x2a3238);
      scene.fog = new THREE.Fog(0x9fb2bd, 11, 30);
      gymRoom(group, textures);
      const pads = padsTexture();
      pads.wrapS = pads.wrapT = THREE.RepeatWrapping;
      pads.repeat.set(4, 4);
      textures.push(pads);
      group.add(floorDisc(new THREE.MeshStandardMaterial({ map: pads, roughness: 0.98 })));
      rig.hemi.color.set(0xf4f8fa);
      rig.hemi.groundColor.set(0x5c7484);
      rig.hemi.intensity = 1.0;
      rig.sun.color.set(0xf3f7ff);
      rig.sun.intensity = 1.3;
      break;
    }
    case 'gymnase': {
      // Salle des sports close : le décor gravite autour de la table (boîte au
      // centre du tapis de sol), agrès féminins autour — poutre, barres, saut.
      scene.background = new THREE.Color(0xdde4ea);
      scene.fog = new THREE.Fog(0xcfd8e0, 13, 34);
      gymnaseRoom(group, textures);
      rig.hemi.color.set(0xfdfbf4);
      rig.hemi.groundColor.set(0x8a7a5e); // rebond du parquet clair
      rig.hemi.intensity = 1.15;
      rig.sun.color.set(0xfff6e8);
      rig.sun.intensity = 1.45;
      break;
    }
    case 'labo': {
      scene.background = new THREE.Color(0xe8f2ee);
      const wall = tilesTexture('#f4f8f6', '#c4d4cd', 64);
      textures.push(wall);
      group.add(cycWall(wall));
      const floorTex = tilesTexture('#e2e8e6', '#b7c4c0', 85);
      textures.push(floorTex);
      group.add(floorDisc(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6 })));
      rig.hemi.color.set(0xf6fffb);
      rig.hemi.groundColor.set(0x9fb3ad);
      rig.hemi.intensity = 1.3;
      rig.sun.color.set(0xffffff);
      rig.sun.intensity = 1.5;
      break;
    }
    case 'noir': {
      scene.background = new THREE.Color(0x050505);
      group.add(floorDisc(new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 1 })));
      rig.hemi.color.set(0xbfc4cc);
      rig.hemi.groundColor.set(0x000000);
      rig.hemi.intensity = 0.5;
      rig.sun.color.set(0xffffff);
      rig.sun.intensity = 1.8;
      break;
    }
  }

  scene.add(group);

  return {
    animate(elapsed: number, dt: number): void {
      if (stars) stars.rotation.y += dt * 0.012;
      if (waterTex) {
        // reflection des caustiques qui glisse doucement sur le bassin
        waterTex.offset.x += dt * 0.015;
        waterTex.offset.y += dt * 0.006;
      }
      if (flies && fireflyPhase && fireflyBase) {
        // lucioles : dérive lente autour de leur position de repos
        const pos = flies.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        for (let i = 0; i < pos.count; i++) {
          for (let k = 0; k < 3; k++) {
            const phase = fireflyPhase[i * 3 + k] ?? 0;
            const amp = k === 1 ? 0.05 : 0.09;
            arr[i * 3 + k] =
              (fireflyBase[i * 3 + k] ?? 0) + Math.sin(elapsed * (0.4 + 0.13 * k) + phase) * amp;
          }
        }
        pos.needsUpdate = true;
      }
    },
    dispose(): void {
      scene.remove(group);
      group.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) m.dispose();
        }
        if (o instanceof THREE.Light) o.dispose();
      });
      for (const t of textures) t.dispose();
      if (scene.background instanceof THREE.Texture) scene.background.dispose();
      scene.background = null;
      scene.fog = null;
    },
  };
}
