import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Décors d'ambiance de la zone 3D. Chaque décor remplace le fond de scène,
// ajoute un décor de plateau (cylindre ouvert + sol) et adapte l'éclairage.
// ---------------------------------------------------------------------------

export const BACKDROPS = ['atelier', 'espace', 'piscine', 'escalade', 'labo', 'noir'] as const;

/** Hauteur du sol de la scène : la boîte est posée sur une table au-dessus. */
export const FLOOR_Y = -1.35;

export type BackdropName = (typeof BACKDROPS)[number];

export const BACKDROP_LABELS: Record<BackdropName, string> = {
  atelier: 'Atelier',
  espace: 'Espace',
  piscine: 'Piscine',
  escalade: 'Escalade',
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
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x40474f, roughness: 0.55, metalness: 0.5 });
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
      group, w, h, d,
      new THREE.MeshStandardMaterial({ color, roughness: 0.85 }),
      x, y, z,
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
    group, HALF * 2, 0.28, 2.1,
    new THREE.MeshStandardMaterial({ color: 0x6f5438, roughness: 0.9 }),
    0, 4.86, -HALF + 1.06,
  );
  soffit.rotation.x = -0.42; // bas vers la salle, haut contre le mur

  // --- prises boulonnées : un seul InstancedMesh -----------------------------
  const holdGeo = new THREE.IcosahedronGeometry(1, 0);
  const holdMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05 });
  const palette = [
    '#e64a3b', '#2f80c3', '#f2c33c', '#4caf6d', '#8e44ad',
    '#f57c1f', '#009688', '#d81b8c', '#e8e4da', '#2a2f36',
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
      pushHold(
        translation(0, y, z).premultiply(surf0),
        0, 0, 0.02,
      );
    }
  }
  // faces des volumes (l'auto-bevant, plus grand, est plus équipé)
  for (const v of volumes) {
    const n = v.hw > 3 ? 24 : 11;
    for (let i = 0; i < n; i++) {
      pushHold(
        v.mesh.matrix,
        (rnd() * 2 - 1) * v.hw * 0.86,
        (rnd() * 2 - 1) * v.hh * 0.8,
        v.hd,
      );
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
  let bubbles: THREE.Points | null = null;
  let bubbleSpeed: number[] = [];

  switch (name) {
    case 'atelier': {
      scene.background = backgroundGradient('#d9cbb4', '#b1936f');
      const wall = workshopWall();
      textures.push(wall);
      group.add(cycWall(wall));
      group.add(
        floorDisc(new THREE.MeshStandardMaterial({ color: 0x4d3b28, roughness: 0.92 })),
      );
      rig.hemi.color.set(0xfff3e0);
      rig.hemi.groundColor.set(0x8d7a63);
      rig.hemi.intensity = 1.05;
      rig.sun.color.set(0xfff1dc);
      rig.sun.intensity = 1.5;
      break;
    }
    case 'espace': {
      scene.background = new THREE.Color(0x04060d);
      group.add(floorDisc(new THREE.MeshStandardMaterial({ color: 0x0b0e16, roughness: 1 })));
      const positions = new Float32Array(700 * 3);
      for (let i = 0; i < 700; i++) {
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
        new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.055, sizeAttenuation: true }),
      );
      group.add(stars);
      rig.hemi.color.set(0x9fb4ff);
      rig.hemi.groundColor.set(0x10131f);
      rig.hemi.intensity = 0.75;
      rig.sun.color.set(0xdfe9ff);
      rig.sun.intensity = 1.6;
      break;
    }
    case 'piscine': {
      scene.background = backgroundGradient('#8fdcf5', '#2196c8');
      scene.fog = new THREE.Fog(0x4db6d9, 8, 22);
      group.add(
        floorDisc(new THREE.MeshStandardMaterial({ color: 0x9fd9ec, roughness: 0.35 })),
      );
      const n = 140;
      const positions = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 11;
        positions[i * 3 + 1] = FLOOR_Y + Math.random() * 5.8;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 11;
        bubbleSpeed.push(0.12 + Math.random() * 0.4);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      bubbles = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color: 0xffffff,
          size: 0.07,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.55,
        }),
      );
      group.add(bubbles);
      rig.hemi.color.set(0xe6f9ff);
      rig.hemi.groundColor.set(0x6fb9d8);
      rig.hemi.intensity = 1.25;
      rig.sun.color.set(0xeafcff);
      rig.sun.intensity = 1.4;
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
      group.add(
        floorDisc(new THREE.MeshStandardMaterial({ map: pads, roughness: 0.98 })),
      );
      rig.hemi.color.set(0xf4f8fa);
      rig.hemi.groundColor.set(0x5c7484);
      rig.hemi.intensity = 1.0;
      rig.sun.color.set(0xf3f7ff);
      rig.sun.intensity = 1.3;
      break;
    }
    case 'labo': {
      scene.background = new THREE.Color(0xe8f2ee);
      const wall = tilesTexture('#f4f8f6', '#c4d4cd', 64);
      textures.push(wall);
      group.add(cycWall(wall));
      const floorTex = tilesTexture('#e2e8e6', '#b7c4c0', 85);
      textures.push(floorTex);
      group.add(
        floorDisc(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.6 })),
      );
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
    animate(_elapsed: number, dt: number): void {
      if (stars) stars.rotation.y += dt * 0.012;
      if (bubbles) {
        const pos = bubbles.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) + bubbleSpeed[i] * dt;
          if (y > 5.6) y = FLOOR_Y + 0.1;
          pos.setY(i, y);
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
