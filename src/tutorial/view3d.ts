import * as THREE from 'three';
import { COLORS, makeBattery, makeLamp, makeSwitch } from '../game/models';
import type { BatteryParts, LampParts, SwitchParts } from '../game/models';
import type { ComponentDef } from '../game/types';
import type { Tutorial3DView } from './pages';

// ---------------------------------------------------------------------------
// Visualiseur 3D du tutoriel : mini-scène WebGL « en vrai » montrant la
// notion de la page avec les modèles exacts du jeu (game/models.ts). Vue
// orbitale à la souris/au doigt, rotation lente quand on n'y touche pas,
// animations pédagogiques (interrupteur qui manœuvre, pile qui rougit).
// Une seule instance à la fois : changer de page remplace la scène, fermer
// la modale libère le contexte WebGL.
// ---------------------------------------------------------------------------

const FOV = 32;
/** Vue initiale : la même famille d'angle que la scène de jeu. */
const DEFAULT_THETA = Math.PI / 2;
const DEFAULT_PHI = 0.92;

interface Mounted {
  dispose(): void;
}

let mounted: Mounted | null = null;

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
  const lamps: { parts: LampParts; lit: number }[] = [];
  const switches: SwitchParts[] = [];
  const batteries: BatteryParts[] = [];

  view.parts.forEach((p, i) => {
    const def: ComponentDef = {
      id: `v${i}`,
      kind: p.kind,
      terms: p.kind === 'battery' ? ['neg', 'pos'] : ['a', 'b'],
    };
    const made =
      p.kind === 'battery' ? makeBattery(def) : p.kind === 'switch' ? makeSwitch(def) : makeLamp(def);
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
      lamps.push({ parts: made.parts, lit: p.lit ?? 1 });
    } else if (made.parts.kind === 'switch') {
      made.parts.progress = made.parts.target = p.closed === false ? 1 : 0;
      made.parts.pivot.rotation.z = made.parts.progress * 1.05;
      switches.push(made.parts);
    } else {
      batteries.push(made.parts);
    }
  });
  // Interrupteur animé et pile « qui chauffe » : ciblés après coup, pour que
  // l'analyse de types sache qu'ils peuvent rester absents.
  const toggled: SwitchParts | null =
    view.toggle === undefined ? null : (switches[view.toggle] ?? null);
  const heat: BatteryParts | null = view.heat ? (batteries[0] ?? null) : null;

  // --- socle en bois : ancre les pièces comme le plateau du jeu ----------
  const partsBox = new THREE.Box3().setFromObject(content);
  const pw = Math.max(0.55, partsBox.max.x - partsBox.min.x + 0.34);
  const pd = Math.max(0.55, partsBox.max.z - partsBox.min.z + 0.34);
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(pw, 0.035, pd),
    new THREE.MeshStandardMaterial({ color: COLORS.tray, roughness: 0.62 }),
  );
  plate.position.set((partsBox.min.x + partsBox.max.x) / 2, -0.019, (partsBox.min.z + partsBox.max.z) / 2);
  const plateEdge = new THREE.Mesh(
    new THREE.BoxGeometry(pw + 0.05, 0.022, pd + 0.05),
    new THREE.MeshStandardMaterial({ color: COLORS.trayEdge, roughness: 0.7 }),
  );
  plateEdge.position.set(plate.position.x, -0.047, plate.position.z);
  content.add(plate, plateEdge);

  // --- fils : arcs entre bornes (userData posé par makeTerminal) ---------
  scene.updateMatrixWorld(true);
  const anchorOf = (partIdx: number, termIdx: number): THREE.Vector3 => {
    const group = content.children[partIdx];
    if (!group) throw new Error(`vue 3D du tutoriel : pièce ${partIdx} absente`);
    let n = -1;
    let pos: THREE.Vector3 | null = null;
    group.traverse((o) => {
      if (o.userData['terminal'] === undefined) return;
      n++;
      if (n === termIdx && !pos) {
        pos = o.localToWorld((o.userData['wireAnchor'] as THREE.Vector3).clone());
      }
    });
    if (!pos) throw new Error(`vue 3D du tutoriel : borne ${termIdx} introuvable`);
    return pos;
  };
  // Les fils reprennent la palette du jeu (rouge, bleu, noir, brun) : sur le
  // bois, un gris uniforme serait illisible et les boucles se démêlent mieux
  // avec des teintes alternées.
  const WIRE_COLORS = [0x9c2f24, 0x27405e, 0x2c2c30, 0x6b4a1e];
  let plainWire = 0;
  for (const link of view.links) {
    const a = anchorOf(link.a[0], link.a[1]);
    const b = anchorOf(link.b[0], link.b[1]);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const lift = 0.1 + a.distanceTo(b) * 0.18 + (link.danger ? 0.18 : 0);
    mid.y = Math.max(a.y, b.y) + lift;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const mat = link.danger
      ? new THREE.MeshStandardMaterial({
          color: 0xd32f2f,
          roughness: 0.4,
          emissive: 0xd32f2f,
          emissiveIntensity: 0.45,
        })
      : new THREE.MeshStandardMaterial({
          color: WIRE_COLORS[plainWire++ % WIRE_COLORS.length],
          roughness: 0.5,
          metalness: 0.05,
        });
    content.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 28, link.danger ? 0.016 : 0.013, 8), mat));
  }

  // Boîte englobante finale (pièces + socle + fils) : sert au cadrage.
  const box = new THREE.Box3().setFromObject(content);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // --- caméra -------------------------------------------------------------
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

  // --- interactions orbitales ---------------------------------------------
  let dragging = false;
  let px = 0;
  let py = 0;
  let lastInteract = 0;
  const onDown = (e: PointerEvent) => {
    dragging = true;
    px = e.clientX;
    py = e.clientY;
    lastInteract = clock.elapsedTime;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (!dragging) return;
    theta -= (e.clientX - px) * 0.008;
    phi = Math.min(1.5, Math.max(0.25, phi - (e.clientY - py) * 0.006));
    px = e.clientX;
    py = e.clientY;
    lastInteract = clock.elapsedTime;
  };
  const onUp = () => {
    dragging = false;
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

  // --- boucle d'animation ---------------------------------------------------
  const clock = new THREE.Clock();
  let flipTarget = toggled ? toggled.progress : 0;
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

    if (toggled) {
      const k = Math.min(1, dt * 9);
      toggled.progress += (flipTarget - toggled.progress) * k;
      if (Math.abs(flipTarget - toggled.progress) < 0.005) {
        toggled.progress = flipTarget;
        if (t > nextFlip) {
          flipTarget = flipTarget === 0 ? 1 : 0;
          nextFlip = t + 1.8;
        }
      }
      toggled.pivot.rotation.z = toggled.progress * 1.05;
    }
    // Les lampes suivent l'interrupteur animé (page « interrupteur »).
    const gate = toggled ? Math.min(1, Math.max(0, (0.45 - toggled.progress) / 0.35)) : 1;
    for (const l of lamps) setLampLit(l.parts, l.lit * gate);
    if (heat) {
      // Le court-circuit fait osciller l'incandescence des électrodes : assez
      // fort pour que l'effet Joule se voie à travers le verre des bacques.
      const h = 0.55 + 0.3 * Math.sin(t * 3.1);
      for (const m of heat.heatMats) m.emissiveIntensity = h;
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
