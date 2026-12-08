import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Décors d'ambiance de la zone 3D. Chaque décor remplace le fond de scène,
// ajoute un décor de plateau (cylindre ouvert + sol) et adapte l'éclairage.
// ---------------------------------------------------------------------------

export const BACKDROPS = ['atelier', 'espace', 'piscine', 'escalade', 'labo', 'noir'] as const;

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

/** Mur-cylindre sans plafond autour du plateau (faux décor de studio). */
function cycWall(texture: THREE.Texture, radius = 9, height = 7): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius, radius, height, 48, 1, true);
  const mat = new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide });
  const wall = new THREE.Mesh(geo, mat);
  wall.position.y = height / 2 - 0.2;
  return wall;
}

function floorDisc(material: THREE.Material, radius = 9): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 48);
  geo.rotateX(-Math.PI / 2);
  const disc = new THREE.Mesh(geo, material);
  disc.position.y = -0.2;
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

function climbingWall(): THREE.CanvasTexture {
  return canvasTexture(1024, 512, (c) => {
    c.fillStyle = '#d9d2c6';
    c.fillRect(0, 0, 1024, 512);
    // grands panneaux de prise pastels
    const panels = ['#e8e2d2', '#dfe8dd', '#e6dccb', '#dbe3ea'];
    for (let i = 0; i < 10; i++) {
      c.fillStyle = panels[(i * 3) % panels.length];
      const x = ((i * 197) % 880) - 40;
      const y = (i * 113) % 360;
      c.beginPath();
      c.roundRect(x, y, 220, 190, 26);
      c.fill();
    }
    // prises colorées
    const holds = ['#e53935', '#1e88e5', '#fdd835', '#43a047', '#8e24aa', '#fb8c00', '#00897b'];
    for (let i = 0; i < 130; i++) {
      const x = (i * 311) % 1024;
      const y = (i * 173) % 512;
      const r = 7 + ((i * 7) % 10);
      c.fillStyle = holds[i % holds.length];
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.arc(x + r * 0.9, y - r * 0.5, r * 0.65, 0, Math.PI * 2);
      c.fill();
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
        positions[i * 3 + 1] = Math.random() * 5.5 - 0.1;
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
      group.add(cycWall(wall, 9, 7.2));
      group.add(
        floorDisc(new THREE.MeshStandardMaterial({ color: 0x2f5d8a, roughness: 0.98 })),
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
          if (y > 5.6) y = -0.15;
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
