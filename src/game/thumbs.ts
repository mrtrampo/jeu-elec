import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Vignettes 3D de la palette d'outils : chaque outil du schéma est rendu une
// seule fois dans une mini-scène three.js (hors écran), puis converti en PNG
// transparent. Fondu en mode « screen » sur les boutons : les vignettes
// s'accordent au thème quelle que soit l'ambiance.
// ---------------------------------------------------------------------------

const W = 72;
const H = 72;

let renderer: THREE.WebGLRenderer | null = null;

function getRenderer(): THREE.WebGLRenderer | null {
  if (renderer) return renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
    });
  } catch {
    return null; // WebGL indisponible : la vignette SVG suffira.
  }
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

function mat(
  color: number,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2, ...opts });
}

function cyl(r: number, h: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 22), material);
  m.position.set(x, y, z);
  return m;
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  return m;
}

function cord(
  from: THREE.Vector3,
  to: THREE.Vector3,
  material: THREE.Material,
  r = 0.018,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(to, from);
  const geo = new THREE.CylinderGeometry(r, r, dir.length(), 10);
  const m = new THREE.Mesh(geo, material);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}

function addLights(scene: THREE.Scene): void {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x66737d, 1.5));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(1.2, 2.2, 2.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xbfd4e0, 0.9);
  fill.position.set(-1.8, 0.8, -1.4);
  scene.add(fill);
}

/** Groupe centré sur l'origine, cadré par la caméra. */
function frameCamera(scene: THREE.Scene, camera: THREE.PerspectiveCamera, radius: number): void {
  camera.position.set(radius * 0.78, radius * 0.8, radius * 1.45);
  camera.lookAt(0, 0, 0);
  scene.add(camera);
}

function buildBattery(): THREE.Group {
  const g = new THREE.Group();
  const body = mat(0x27333c, { roughness: 0.55, metalness: 0.5 });
  const brass = mat(0xc9a227, { metalness: 0.85, roughness: 0.3 });
  const dark = mat(0x15191c);
  const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.6, 18);
  const gap = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.09, 18), dark);
  g.add(new THREE.Mesh(cylGeo, body));
  g.add(box(0.16, 0.62, 0.16, body, 0.52, 0, 0));
  g.add(box(0.16, 0.62, 0.16, body, -0.52, 0, 0));
  g.add(gap);
  g.add(cyl(0.13, 0.12, brass, 0, 0.36, 0));
  g.add(cyl(0.5, 0.04, brass, 0, -0.32, 0));
  return g;
}

function buildLamp(): THREE.Group {
  const g = new THREE.Group();
  const socket = mat(0xd8dee3, { roughness: 0.5, metalness: 0.1 });
  const brass = mat(0xc9a227, { metalness: 0.85, roughness: 0.3 });
  g.add(cyl(0.11, 0.1, brass, 0, 0.42, 0));
  g.add(cyl(0.24, 0.26, socket, 0, 0.22, 0));
  g.add(cyl(0.1, 0.09, brass, 0, 0.06, 0));
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff2cc,
    roughness: 0.05,
    metalness: 0,
    emissive: 0xffc23d,
    emissiveIntensity: 1.4,
  });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16), bulbMat).translateY(0.42));
  return g;
}

function buildSwitch(): THREE.Group {
  const g = new THREE.Group();
  const body = mat(0x37474f, { roughness: 0.6, metalness: 0.3 });
  const brass = mat(0xc9a227, { metalness: 0.85, roughness: 0.3 });
  const red = mat(0xd32f2f, { roughness: 0.4, metalness: 0.1 });
  g.add(box(0.8, 0.24, 0.5, body, 0, -0.1, 0));
  g.add(cyl(0.05, 0.24, brass, -0.3, 0.14, 0));
  g.add(box(0.34, 0.1, 0.16, red, 0.16, 0.26, 0));
  return g;
}

function buildWire(): THREE.Group {
  const g = new THREE.Group();
  const copper = mat(0xc98a4b, { metalness: 0.8, roughness: 0.35 });
  const insul = mat(0x4a8fd6, { roughness: 0.5, metalness: 0.1 });
  g.add(cord(new THREE.Vector3(-0.7, 0.3, 0), new THREE.Vector3(0.1, -0.05, 0), insul, 0.07));
  g.add(cord(new THREE.Vector3(0.1, -0.05, 0), new THREE.Vector3(0.68, 0.34, 0.05), insul, 0.07));
  g.add(cyl(0.06, 0.16, copper, -0.74, 0.4, 0).rotateZ(Math.PI / 2.6));
  g.add(cyl(0.06, 0.16, copper, 0.7, 0.44, 0.05).rotateZ(-Math.PI / 2.6));
  return g;
}

function buildSelect(): THREE.Group {
  const g = new THREE.Group();
  const pointer = new THREE.Mesh(
    new THREE.ExtrudeGeometry(
      new THREE.Shape()
        .moveTo(0, 0)
        .lineTo(0.62, 0.62)
        .lineTo(0.3, 0.68)
        .lineTo(0.42, 1.05)
        .lineTo(0.22, 1.12)
        .lineTo(0.1, 0.74)
        .lineTo(-0.1, 0.92)
        .closePath(),
      { depth: 0.08, bevelEnabled: false },
    ),
    mat(0xf5f7f8, { roughness: 0.35, metalness: 0.15 }),
  );
  pointer.position.set(-0.3, -0.55, 0);
  g.add(pointer);
  return g;
}

function buildRotate(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.TorusGeometry(0.55, 0.075, 12, 40, Math.PI * 1.5);
  const ring = new THREE.Mesh(geo, mat(0xffb300, { roughness: 0.35, metalness: 0.2 }));
  const head = new THREE.Mesh(
    new THREE.ConeGeometry(0.17, 0.3, 16),
    mat(0xffb300, { roughness: 0.35 }),
  );
  head.position.set(0.55, 0.07, 0);
  head.rotation.z = -Math.PI / 2;
  g.add(ring);
  g.add(head);
  return g;
}

function buildErase(): THREE.Group {
  const g = new THREE.Group();
  const pink = mat(0xff8f86, { roughness: 0.55, metalness: 0.05 });
  const cream = mat(0xfff3e0, { roughness: 0.65, metalness: 0 });
  // Gomme d'écolier tenue en main : caoutchouc rose + bande de protection claire.
  const body = new THREE.Group();
  body.add(box(0.62, 0.42, 0.42, pink, 0.26, 0, 0));
  body.add(box(0.42, 0.44, 0.44, cream, -0.36, 0, 0));
  body.rotation.z = -Math.PI / 7;
  g.add(body);
  return g;
}

function buildClear(): THREE.Group {
  const g = new THREE.Group();
  const steel = mat(0xb9c4cb, { metalness: 0.65, roughness: 0.32 });
  const dark = mat(0x5c7480, { metalness: 0.4, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.7, 20), steel);
  body.position.y = -0.14;
  g.add(body);
  g.add(cyl(0.38, 0.09, dark, 0, 0.26, 0));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 10, 20, Math.PI), dark);
  handle.position.y = 0.33;
  g.add(handle);
  return g;
}

const BUILDERS: Record<string, () => THREE.Group> = {
  battery: buildBattery,
  lamp: buildLamp,
  switch: buildSwitch,
  wire: buildWire,
  select: buildSelect,
  rotate: buildRotate,
  erase: buildErase,
  clear: buildClear,
};

/**
 * Rendu PNG (data URL, fond transparent) d'un outil ; null si WebGL indisponible.
 * Appelé une fois par outil au démarrage (mise en cache par l'appelant).
 */
export function renderToolThumb(kind: keyof typeof BUILDERS | string): string | null {
  const build = BUILDERS[kind];
  const r = getRenderer();
  if (!build || !r) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 12);
  addLights(scene);
  const group = build();
  scene.add(group);
  frameCamera(scene, camera, 1.45);
  r.render(scene, camera);
  const url = r.domElement.toDataURL('image/png');
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mm = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mm)) mm.forEach((x) => x.dispose());
    else mm?.dispose();
  });
  return url;
}
