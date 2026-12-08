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
 * Mur d'escalade : grands panneaux de contreplaqué (veines + vis dans les
 * joints), grille de T-nuts, volumes pastel ombrés, prises colorées avec boulon,
 * et voies repérées au scratch (gaffer). Aléatoire déterministe (congruentiel).
 */
function climbingWall(): THREE.CanvasTexture {
  return canvasTexture(2048, 1024, (c) => {
    let seed = 20260107;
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

    // --- volumes pastel inclinés, ombrés, vissés aux angles ------------------
    const volumes = [
      { x: 120, y: 90, w: 480, h: 420, rot: -0.05, color: '#7fa9c4' },
      { x: 900, y: 340, w: 430, h: 480, rot: 0.06, color: '#d98d5f' },
      { x: 1520, y: 70, w: 450, h: 390, rot: -0.04, color: '#9fb877' },
      { x: 1650, y: 680, w: 390, h: 300, rot: 0.05, color: '#b58ac6' },
      { x: 300, y: 700, w: 380, h: 280, rot: 0.04, color: '#d9c05f' },
    ];
    for (const v of volumes) {
      c.save();
      c.globalAlpha = 0.72;
      c.translate(v.x + v.w / 2, v.y + v.h / 2);
      c.rotate(v.rot);
      // ombre portée du volume sur le mur
      c.fillStyle = 'rgba(40, 24, 8, 0.35)';
      c.beginPath();
      c.roundRect(-v.w / 2 + 16, -v.h / 2 + 18, v.w, v.h, 30);
      c.fill();
      // panneau
      c.fillStyle = v.color;
      c.beginPath();
      c.roundRect(-v.w / 2, -v.h / 2, v.w, v.h, 30);
      c.fill();
      // clair en haut, foncé en bas (panneau incliné vers le joueur)
      const shade = c.createLinearGradient(0, -v.h / 2, 0, v.h / 2);
      shade.addColorStop(0, 'rgba(255,255,255,0.22)');
      shade.addColorStop(0.55, 'rgba(255,255,255,0)');
      shade.addColorStop(1, 'rgba(20,12,4,0.28)');
      c.fillStyle = shade;
      c.fill();
      // T-nuts aux angles du volume
      c.fillStyle = 'rgba(30, 18, 6, 0.55)';
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          c.beginPath();
          c.arc(sx * (v.w / 2 - 22), sy * (v.h / 2 - 22), 5, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.restore();
    }

    // --- prises colorées : ombre + bombé + boulon ----------------------------
    const holdColors = ['#e64a3b', '#2f80c3', '#f2c33c', '#4caf6d', '#8e44ad', '#f57c1f', '#009688', '#d81b8c'];
    for (let i = 0; i < 210; i++) {
      const x = 24 + rnd() * (2048 - 48);
      const y = 24 + rnd() * (1024 - 48);
      const r = 9 + rnd() * 15;
      const rot = rnd() * Math.PI;
      const elong = 0.75 + rnd() * 0.55; // prise ronde ou allongée (pince)
      const color = holdColors[i % holdColors.length]!;
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      // ombre portée
      c.fillStyle = 'rgba(28, 16, 5, 0.38)';
      c.beginPath();
      c.ellipse(3.5, 5, r * elong, r, 0, 0, Math.PI * 2);
      c.fill();
      // corps avec dégradé bombé (lumière en haut-gauche)
      const g = c.createRadialGradient(-r * 0.35 * elong, -r * 0.4, r * 0.15, 0, 0, r * 1.15);
      g.addColorStop(0, 'rgba(255,255,255,0.85)');
      g.addColorStop(0.25, color);
      g.addColorStop(1, 'rgba(0,0,0,0.5)');
      c.save();
      c.scale(elong, 1);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      // ergot asymétrique : petite bosse qui « accroche »
      c.arc(r * 0.55, -r * 0.55, r * 0.55, 0, Math.PI * 2);
      c.fill();
      c.restore();
      // boulon d'acier au centre
      c.fillStyle = '#57554f';
      c.beginPath();
      c.arc(0, 0, Math.max(1.8, r * 0.18), 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#c9c6bd';
      c.beginPath();
      c.arc(-r * 0.05, -r * 0.05, Math.max(0.8, r * 0.08), 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    // --- voies au scratch (gaffer) : deux couleurs, tracés sinueux -----------
    const routes = [
      { base: 430, color: '#d3312f', wobble: 90 },
      { base: 1330, color: '#1e66c8', wobble: 120 },
    ];
    for (const route of routes) {
      for (let y = 1000; y > 16; y -= 46) {
        const x = route.base + Math.sin(y * 0.011) * route.wobble + (rnd() - 0.5) * 14;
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
    ao.addColorStop(0, 'rgba(18, 12, 6, 0.38)');
    ao.addColorStop(0.16, 'rgba(18, 12, 6, 0)');
    ao.addColorStop(0.8, 'rgba(18, 12, 6, 0)');
    ao.addColorStop(1, 'rgba(18, 12, 6, 0.45)');
    c.fillStyle = ao;
    c.fillRect(0, 0, 2048, 1024);
  });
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
      scene.background = new THREE.Color(0x93a1a9);
      const wall = climbingWall();
      textures.push(wall);
      group.add(cycWall(wall, 6, 8.2));
      const pads = padsTexture();
      pads.wrapS = pads.wrapT = THREE.RepeatWrapping;
      pads.repeat.set(4, 4);
      textures.push(pads);
      group.add(
        floorDisc(new THREE.MeshStandardMaterial({ map: pads, roughness: 0.98 })),
      );
      rig.hemi.color.set(0xf4f8fa);
      rig.hemi.groundColor.set(0x5c7484);
      rig.hemi.intensity = 1.1;
      rig.sun.color.set(0xffffff);
      rig.sun.intensity = 1.35;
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
      });
      for (const t of textures) t.dispose();
      if (scene.background instanceof THREE.Texture) scene.background.dispose();
      scene.background = null;
      scene.fog = null;
    },
  };
}
