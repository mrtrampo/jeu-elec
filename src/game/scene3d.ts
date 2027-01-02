import * as THREE from 'three';
import type { ComponentDef } from './types';
import {
  applyBackdrop,
  FLOOR_Y,
  type Backdrop,
  type BackdropName,
  type LightRig,
} from './backdrops';
import { COLORS, BULB_Y_OUT, BULB_Y_REST, makeBattery, makeLamp, makeSwitch } from './models';
import type { ComponentParts } from './models';
import { planWires } from './wireplan';
import type { PlanPin, PlanPoint, PlanRect } from './wireplan';
import { coverHole, plancherFor, screwSpots } from './planche';
import type { CoverHole, PlacedPart, Plancher } from './planche';
import { revealGroups } from './graph';

/**
 * Surface de la planche — altitude commune des pièces vissées dessus.
 * Les niveaux posent leurs composants à cette cote (cf. `componentPos`).
 */
export const PARTS_Y = 0;

/**
 * Beats de la chorégraphie d'ouverture (scénario du 30/12/2026) : chaque
 * trouvaille se pose sur la planche dans son propre temps, commentée par une
 * carte superposée à la vue 3D (main.ts). « pile » (la planche arrive, la
 * pile s'y pose), « ampoule » (l'ampoule vient s'asseoir à côté), « fils »
 * (le circuit se câble sur le bois), « couvercle » (le couvercle descend et
 * masque le câblage).
 */
export type OpeningBeat = 'pile' | 'ampoule' | 'fils' | 'couvercle';

/** Interface d'affichage 3D : la scène Three.js est pilotée depuis main.ts. */
export interface Scene3D {
  registerLamp(
    def: ComponentDef,
    pos: [number, number, number],
    onAction: () => void,
    variant?: number,
  ): void;
  registerSwitch(
    def: ComponentDef,
    pos: [number, number, number],
    onAction: () => void,
    variant?: number,
  ): void;
  registerBattery(
    def: ComponentDef,
    pos: [number, number, number],
    orientation: [number, number, number],
  ): void;
  /** Applique l'état logique (interrupteurs fermés, ampoules vissées, courants). */
  updateState(
    states: Record<string, { closed?: boolean; screwed?: boolean }>,
    currents: Record<string, number>,
  ): void;
  /** Fait clignoter les fils de la liaison révélée, puis met à jour l'état. */
  flashWire(a: string, b: string): void;
  /**
   * Ouvre la boîte : les fils cachés sont posés SUR la planche (routage
   * planaire contournant les pièces) et se tracent **groupe par groupe** :
   * les dérivations jumelles se dessinent ensembles (même départ, même fin),
   * les groupes se suivent. Passer `components` (les pièces du niveau) est ce
   * qui permet de démêler les dérivations ; sans elles, tout se trace
   * ensemble. `onDone` est appelé une fois, quand tout est tracé (utile pour
   * photographier l'état révélé, et pour ne ouvrir la modale qu'après).
   * `startDelayMs` diffère le tracé — c'est le temps de laisser le couvercle
   * se lever avant que les fils paraissent.
   * Le couvercle en place est retiré d'office (les fils ne se dessinent
   * jamais sous bois), sauf si la chorégraphie de levée est déjà lancée.
   */
  revealWires(
    links: [string, string][],
    durationMs?: number,
    onDone?: () => void,
    startDelayMs?: number,
    components?: ComponentDef[],
  ): void;
  /**
   * Taille et perce le bois : à appeler une fois toutes les pièces inscrites
   * (`register*`). La planche est ajustée au circuit, le couvercle percé des
   * ouvertures est posé par-dessus, deux vis de laiton ferment l'ensemble.
   */
  sealLayout(): void;
  /**
   * Dévisse et lève le couvercle droit hors champ : les vis de laiton
   * tournent d'abord (~55 % du temps), puis tout monte. Résout une fois le
   * champ dégagé. Déjà levé (ou mouvement réduit) : immédiat.
   */
  removeCover(durationMs?: number): Promise<void>;
  /** État du couvercle (diagnostic/test) : posé, levé, en cours d'animation. */
  coverState(): { visible: boolean; y: number; animating: 'off' | 'on' | null };
  /** Empreinte de la planche en place (diagnostic/test). */
  plancherInfo(): { cx: number; cz: number; hx: number; hz: number };
  /** Support courant (diagnostic/test) : hauteur du boîtier, altitude des câbles révélés. */
  supportInfo(): { lift: number; supportTop: number; revealY: number };
  /**
   * Photo JPEG (data URL) du plateau prise hors animation : toujours le même
   * point de vue — angle de la vue de jeu, plateau cadré entier — que la vue
   * à l'écran ne soit modifiée ni entre les deux clichés de la modale
   * (couvercle baissé / câblage révélé, cadrage identique pour qu'on les
   * compare sans que la boîte semble bouger).
   */
  capturePhoto(): string;
  /** Change le décor d'ambiance. */
  setBackdrop(name: BackdropName): void;
  /** Ramène doucement la caméra à sa vue initiale (face, légèrement plongée). */
  resetView(): void;
  /**
   * Mise en scène « objet trouvé » : pose une étagère de bois clouée sur le
   * flanc du plateau — hors de portée du circuit — avec la réplique des
   * objets débloqués au niveau suivant et une lanterne éteinte. Jamais
   * interactive, jamais comptée dans le cadrage.
   */
  stageDiscovery(items: Array<{ kind: 'lamp' | 'switch'; variant: number }>): void;
  /**
   * Vol de la caméra vers l'étagère (l'angle, la distance et le regard
   * voyagent ensemble), la lanterne s'allume pendant le trajet. Résout quand
   * le vol est terminé — ou sauté (`skipDiscovery`, geste du joueur).
   * `prefers-reduced-motion` : la pose finale est prise sans trajet.
   */
  flyToDiscovery(durationMs: number): Promise<void>;
  /** Vol en cours ou posé : rend la main au joueur (vue de jeu recalée). */
  skipDiscovery(): void;
  /** Diagnostic (test) : une étagère de découverte est-elle posée ? */
  hasDiscoveryProp(): boolean;
  /**
   * Décor des vitrines d'entrée (#17/#22, `docs/prise-en-main.md` § 4.3-④) :
   * `true` range plateau et pièces — scène vide, la vue retombe sur le cadrage
   * par défaut ; `false` remet la boîte en place (et annule les restes d'une
   * vitrine).
   */
  setOpeningVoid(on: boolean): void;
  /**
   * Vitrine d'entrée : réplique de l'objet découvert dressée sur un socle au
   * centre de la scène, seul sujet du cadrage le temps de la présentation
   * (orbite libre, rien de cliquable) ; `null` la range. `variant` choisit la
   * géométrie (vitrine #17 : la 2ᵉ ampoule, pas la 1ʳᵉ).
   */
  showOpeningVitrine(kind: 'battery' | 'lamp' | 'switch' | null, variant?: number): void;
  /**
   * Beat de la chorégraphie d'ouverture (scénario du 30/12/2026) : assure
   * l'état antérieur instantanément (pièces posées, fils tracés, couvercle
   * rangé ou posé selon le beat) puis anime SA pièce — la planche arrive avec
   * un rebond au beat « pile », les pièces viennent se poser, les fils se
   * tracent sur le bois, le couvercle descend en masquant le câblage.
   * Idempotent : un beat déjà atteint ne rejoue rien (reprise de sauvegarde :
   * la chorégraphie rattrape ce qu'elle n'a pas vu). Résout quand l'animation
   * est finie — `prefers-reduced-motion` ou durée nulle : pose immédiate.
   */
  openingBeat(beat: OpeningBeat, links?: [string, string][]): Promise<void>;
  /**
   * Fils de preview de l'ouverture déjà en place ? (diagnostic/test)
   */
  hasOpeningWires(): boolean;
  /**
   * Repose d'office les fils du montage (#06) : reprise de sauvegarde en
   * plein page « circuit électrique », ils ne doivent pas manquer. Idempotent
   * — s'ils sont déjà là, rien ne se passe.
   */
  showOpeningWires(links: [string, string][]): void;
  /**
   * Cache de fin d'ouverture (#07) : le couvercle de bois descend sur la
   * planche, par-dessus le circuit monté, et les fils de preview disparaissent
   * dessous — le câblage était un spectacle, le schéma reste à tracer. Le
   * couvercle, lui, RESTE posé : c'est la boîte fermée du jeu. Immédiat en
   * mouvement réduit ou durée nulle (fils effacés, couvercle posé net).
   */
  closeOpeningWires(durationMs: number): Promise<void>;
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
  /** Composant interactif sous le curseur (pile comprise), ou null (diagnostic/test). */
  pickInfo(clientX: number, clientY: number): { kind: string; id: string } | null;
  /**
   * Diagnostic (tests) : le dernier routage révélé — axes des câbles
   * échantillonnés en coordonnées locales du boîtier (le plateau est à
   * `lift` : monde = local + (0, lift, 0)), empreintes-obstacles et nombre
   * de retombées en arcade.
   */
  lastReveal(): {
    cables: Array<Array<{ x: number; y: number; z: number }>>;
    obstacles: PlanRect[];
    arcs: number;
    pins: Array<{ x: number; z: number; dx: number; dz: number }>;
    routeOk: boolean[];
    relaxed: boolean[];
    /** Rectangle de routage effectivement utilisé (bords du bois rentrés). */
    rect: PlanRect;
    /** Empreinte du bois de la planche à ce routage. */
    wood: { cx: number; cz: number; hx: number; hz: number };
    /** Altitude (repère local du boîtier) de l'axe des câbles posés sur bois. */
    wireY: number;
    /** Surtélévation des fils « relaxed » qui enjambent d'autres fils. */
    crossLift: number;
    /** Rayon des tubes (garde d'altitude monde : la bbox déborde du axe). */
    wireR: number;
  };
  dispose(): void;
}

const NOMINAL_CURRENT = 0.1;
/** Luminosité perçue : puissance relative (I / I_nom)². */
function brightness(current: number): number {
  const r = Math.abs(current) / NOMINAL_CURRENT;
  return Math.min(1, r * r);
}

/**
 * Courbe « fils câblés » : polyligne à angles arrondis, qui passe par toutes
 * les cellules de la route et ne sort jamais du triangle d'un virage. Une
 * splines interpolante (CatmullRom) « flaire » entre ses points et peut
 * mordre hors du couloir de routage — jusqu'à mordre l'empreinte d'une pièce
 * voisine ou dépasser du plateau ; ici les traits sont droits et les coins rayonnés
 * comme une vraie gaine. Le plan d'altitude est respecté par construction
 * (segments et arcs de raccord sont coplanaires à leurs points).
 */
class WirePath extends THREE.Curve<THREE.Vector3> {
  private path: THREE.CurvePath<THREE.Vector3>;

  constructor(raw: THREE.Vector3[], radius: number) {
    super();
    const v = raw.filter((q, i) => i === 0 || q.distanceToSquared(raw[i - 1]!) > 1e-12);
    const path = new THREE.CurvePath<THREE.Vector3>();
    let prev = v[0]!;
    for (let i = 1; i < v.length - 1; i++) {
      const a = v[i - 1]!;
      const b = v[i]!;
      const c = v[i + 1]!;
      const dIn = b.clone().sub(a);
      const lIn = dIn.length();
      dIn.divideScalar(lIn);
      const dOut = c.clone().sub(b);
      const lOut = dOut.length();
      dOut.divideScalar(lOut);
      if (dIn.dot(dOut) > 0.999) continue; // alignés : pas de coin à rayer
      const r = Math.min(radius, lIn / 2, lOut / 2);
      const entry = b.clone().addScaledVector(dIn, -r);
      const exit = b.clone().addScaledVector(dOut, r);
      if (prev.distanceToSquared(entry) > 1e-12) path.add(new THREE.LineCurve3(prev, entry));
      path.add(new THREE.QuadraticBezierCurve3(entry, b, exit));
      prev = exit;
    }
    const last = v[v.length - 1]!;
    if (path.curves.length === 0 || prev.distanceToSquared(last) > 1e-12)
      path.add(new THREE.LineCurve3(prev, last));
    this.path = path;
  }

  getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    return this.path.getPoint(t, target);
  }
}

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

interface Animated {
  update(dt: number): void;
}

export function createScene3D(
  container: HTMLElement,
  opts: {
    onToggleSwitch(id: string): void;
    onToggleLamp(id: string): void;
    onComponentClick(id: string): void;
    /** Le joueur a réellement fait tourner ou zoomer la vue (didacticiel). */
    onOrbit?(): void;
    /** Le joueur a zoomé/dézoomé (molette ou pincement) : didacticiel #08. */
    onZoom?(): void;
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
  // cible de l'orbite, mais l'empreinte écran réelle du contenu interactif
  // (hors pile), recalculée à chaque cadrage (voir `ensureFit`).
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
  const components = new Map<string, ComponentParts>();
  /** Groupes des composants montés au plateau : le sujet du cadrage. */
  const componentGroups: THREE.Group[] = [];
  /** Sous-ensemble des groupes qui ne sont pas des piles (le sujet du centrage). */
  const interactiveGroups: THREE.Group[] = [];
  /** Boîte englobante des seuls composants interactifs : sur elle qu'on centre. */
  const interactiveBox = new THREE.Box3();

  /**
   * Remplit `box` avec la boîte englobante du contenu.
   *
   * Par défaut (caméra de jeu) : les SEULS composants, plus les fils révélés
   * — plateau et décors en sont exclus, pour que le cadrage reste serré sur la
   * zone du circuit ; le plateau peut donc déborder de l'image, c'est voulu.
   * Avec `includeTray` (photo « souvenir ») : le plateau entier, lui, compte.
   *
   * Dans les deux cas, les objets invisibles ne comptent pas, et les pièces
   * animées sont englobées à leurs deux positions extrêmes (ampoule
   * vissée ↔ dévissée, lame fermée ↔ ouverte, plus une lame à mi-course que
   * les deux poses seules ne couvriraient pas), et JAMAIS à leur pose courante
   * seule : sans cette enveloppe d'animation, actionner un interrupteur ou
   * visser une ampoule modifierait la boîte, donc recalerait distance et
   * centrage de la caméra à chaque image.
   *
   * Avec `centerBox` (caméra de jeu) : remplie en plus de `box`, mais avec le
   * seul sujet du centrage — les composants interactifs. La pile, jamais
   * manipulée, compte pour le zoom (elle reste dans l'image) mais pas pour le
   * centrage (la vue se centre sur ce que le joueur observe et actionne).
   */
  function collectContentBox(box: THREE.Box3, includeTray = false, centerBox?: THREE.Box3): void {
    box.makeEmpty();
    if (centerBox) centerBox.makeEmpty();
    const leaf = new THREE.Box3();
    const walk = (obj: THREE.Object3D, into: THREE.Box3[]): void => {
      if (!obj.visible) return;
      if (obj.userData['cover']) return; // le couvercle ne cadre jamais rien
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        // Les halos lumineux (blend additif) sont des effets optiques, pas de
        // la géométrie physique : ils ne comptent pas dans le cadrage.
        const halo = mats.every((m) => m.blending === THREE.AdditiveBlending);
        if (!halo) {
          // On compte la géométrie PROPRE du mesh (matrice monde appliquée) :
          // les enfants décoratifs (arêtes du plateau) ni ne l'élargissent, ni
          // ne le font disparaître.
          const geo = mesh.geometry;
          if (!geo.boundingBox) geo.computeBoundingBox();
          const bb = geo.boundingBox;
          if (bb) {
            leaf.copy(bb).applyMatrix4(mesh.matrixWorld);
            for (const t of into) t.union(leaf);
          }
        }
      }
      for (const c of obj.children) walk(c, into);
    };
    // Le sujet du cadrage : tout le plateau (photo) ou les composants seuls
    // (jeu), ces derniers augmentés des fils révélés, qui restent dans leur
    // quartier mais débordent un peu des broches. La pile et les fils ne sont
    // pas centrés : eux ne font qu'entrer dans le zoom.
    const walkAll = (): void => {
      const zoomOnly: THREE.Box3[] = [box];
      const framed: THREE.Box3[] = centerBox ? [box, centerBox] : [box];
      // Vitrine du script d'ouverture : l'objet exposé est LE sujet du cadrage.
      if (vitrineGroup && !includeTray) {
        walk(vitrineGroup, framed);
        return;
      }
      if (includeTray) {
        walk(trayGroup, zoomOnly);
      } else if (trayGroup.visible) {
        // Plateau rangé (#00-#05 du script) : rien à cadrer.
        for (const g of componentGroups)
          walk(g, centerBox && !interactiveGroups.includes(g) ? zoomOnly : framed);
        // La planche est le boîtier : elle entre dans le zoom (jamais dans le
        // centrage — la vue reste centrée sur les pièces manipulables).
        if (plancheMesh) walk(plancheMesh, zoomOnly);
        if (revealGroup.children.length > 0) {
          revealGroup.updateWorldMatrix(true, true);
          walk(revealGroup, zoomOnly);
        }
      }
    };
    const lamps = [...components.values()].filter((p) => p.kind === 'lamp');
    const switches = [...components.values()].filter((p) => p.kind === 'switch');
    // Repos d'abord, poses extrêmes ensuite, repos enfin : la scène ne doit
    // jamais rester dans une pose d'inventaire.
    const savedBulb = lamps.map((p) => p.bulb.position.y);
    const savedBlade = switches.map((p) => p.pivot.rotation.z);
    const restore = (): void => {
      lamps.forEach((p, i) => (p.bulb.position.y = savedBulb[i] ?? BULB_Y_REST));
      switches.forEach((p, i) => (p.pivot.rotation.z = savedBlade[i] ?? 0));
      trayGroup.updateWorldMatrix(true, true);
    };
    const setPoses = (bulbY: number, bladeZ: number): void => {
      for (const p of lamps) p.bulb.position.y = bulbY;
      for (const p of switches) p.pivot.rotation.z = bladeZ;
      trayGroup.updateWorldMatrix(true, true);
      walkAll();
    };
    trayGroup.updateWorldMatrix(true, true);
    walkAll(); // plateau et pièces à la pose courante
    if (lamps.length || switches.length) {
      setPoses(BULB_Y_OUT, 1.05); // ampoule dévissée, lame ouverte
      setPoses(BULB_Y_REST, 0); // ampoule vissée, lame fermée
      setPoses(BULB_Y_REST, 0.52); // mi-lame : la rotation n'est pas convexe
    }
    restore();
    if (!includeTray) box.expandByScalar(0.08); // marge fine autour du circuit
  }

  /** Reconstruit la boîte englobante du contenu et redemande le cadrage. */
  function refreshContentBox(): void {
    collectContentBox(contentBox, false, interactiveBox);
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
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      v.set(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      );
      v.project(camera);
      x0 = Math.min(x0, v.x);
      x1 = Math.max(x1, v.x);
      y0 = Math.min(y0, v.y);
      y1 = Math.max(y1, v.y);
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
    // On centre sur la part interactive (sans la pile, qui ne sert qu'au
    // zoom) ; s'il n'y a rien d'autre qu'une pile, on retombe sur le contenu.
    const centerBox = interactiveBox.isEmpty() ? contentBox : interactiveBox;
    const visH = 2 * fitDist * Math.tan((camera.fov * Math.PI) / 360);
    for (let pass = 0; pass < 3; pass++) {
      const b = bboxAt(fitDist, centerBox);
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
    if (discoveryActive) {
      // Pendant la découverte, le cadrage de jeu (fit + recentrage HUD) est
      // suspendu : la pose est pilotée image par image par le vol.
      orbit.radius = discRadius;
      applyCamera();
      return;
    }
    ensureFit();
    orbit.radius = fitDist * zoom;
    applyCamera();
  }

  /** Ramène l'orbite à la vue initiale en tournant par le chemin le plus court. */
  function resetView(): void {
    skipDiscovery(); // « Recentrer » met fin à la découverte en cours
    let dTheta = DEFAULT_ORBIT.theta - orbit.theta;
    dTheta = ((((dTheta + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
    viewAnim = {
      t: 0,
      dur: 0.7,
      from: { theta: orbit.theta, phi: orbit.phi, zoom, dTheta },
    };
    ensureRunning();
  }

  // --- la planche ajustée au circuit -----------------------------------------
  // Le socle n'est plus un plateau fixe : c'est une planche de bois percée à
  // chaque pièce (douille traversante, trou de pile, fente d'interrupteur),
  // dimensionnée au ras du câblage par `planche.ts`. Un couvercle de bois
  // plein, percé des mêmes ouvertures, masque les fils ; deux vis de laiton
  // le ferment. Rien n'est construit à la création : les pièces s'inscrivent
  // d'abord (`register*`), puis `sealLayout()` taille et perce le bois.
  const trayGroup = new THREE.Group();
  trayGroup.name = 'tray'; // repère les E2E pour vérifier le plateau rangé/visible
  scene.add(trayGroup);
  const partsList: PlacedPart[] = [];
  /** Le bois, taillé par sealLayout() (tant que vide : planche au repos). */
  let plancher: Plancher = { cx: 0, cz: 0, hx: 0.5, hz: 0.36 };
  /** Le mesh du bois (cadrage de jeu : la planche ENTREE dans le zoom). */
  let plancheMesh: THREE.Mesh | null = null;

  /** Surface de la planche = altitude des pièces (elles sont vissées dessus). */
  const PLANCHE_TOP = PARTS_Y;
  const PLANCHE_T = 0.06; // épaisseur du bois
  /**
   * Altitude d'affectation des meshes de bois : le bois s'extrude vers le BAS
   * (convention `extrudeWood`), la position du mesh est donc sa FACE
   * SUPÉRIEURE. Le dessous du bois (PLANCHE_TOP − PLANCHE_T) est ce que le
   * support du décor atteint par en dessous.
   */
  const PLANCHE_Y0 = PLANCHE_TOP;
  /** Couvercle : dalle PLEINE posée à un doigt AU-DESSUS du bois — l'espace
   *  (0 → 0,02) est celui où dorment les câbles, posés sur la planche (face
   *  haute 0,021). La dalle perce au-dessus de chaque pièce et se lève à la
   *  verticale : les câbles passent dessous sans friser le bois. */
  const COVER_Y0 = 0.02;
  const COVER_THICK = 0.068;
  /** Distance de la sortie de champ (le couvercle monte droit, loin). */
  const COVER_LIFT = 1.45;

  const plancheMat = new THREE.MeshStandardMaterial({ color: COLORS.tray, roughness: 0.6 });
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.55 });
  const screwBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a44c,
    metalness: 0.9,
    roughness: 0.3,
  });
  const screwSteelMat = new THREE.MeshStandardMaterial({
    color: 0x8b929c,
    metalness: 0.85,
    roughness: 0.35,
  });

  /** Contour de bois `p` (ZX à plat) percé des trous `holes` (monde). */
  function roundedRectPath(cx: number, cz: number, hx: number, hz: number, r: number): THREE.Path {
    const path = new THREE.Path();
    const rr = Math.max(0.002, Math.min(r, hx * 0.98, hz * 0.98));
    const x0 = cx - hx;
    const x1 = cx + hx;
    const y0 = cz - hz;
    const y1 = cz + hz;
    path.moveTo(x0 + rr, y0);
    path.lineTo(x1 - rr, y0);
    path.absarc(x1 - rr, y0 + rr, rr, -Math.PI / 2, 0, false);
    path.lineTo(x1, y1 - rr);
    path.absarc(x1 - rr, y1 - rr, rr, 0, Math.PI / 2, false);
    path.lineTo(x0 + rr, y1);
    path.absarc(x0 + rr, y1 - rr, rr, Math.PI / 2, Math.PI, false);
    path.lineTo(x0, y0 + rr);
    path.absarc(x0 + rr, y0 + rr, rr, Math.PI, Math.PI * 1.5, false);
    path.closePath();
    return path;
  }

  function woodShape(p: Plancher, holes: readonly CoverHole[]): THREE.Shape {
    const s = new THREE.Shape();
    const x0 = p.cx - p.hx;
    const x1 = p.cx + p.hx;
    const z0 = p.cz - p.hz;
    const z1 = p.cz + p.hz;
    s.moveTo(x0, z0);
    s.lineTo(x1, z0);
    s.lineTo(x1, z1);
    s.lineTo(x0, z1);
    s.closePath();
    for (const h of holes) {
      if (h.kind === 'circle') {
        const path = new THREE.Path();
        path.absarc(h.cx, h.cz, h.r, 0, Math.PI * 2, true);
        s.holes.push(path);
      } else {
        s.holes.push(roundedRectPath(h.cx, h.cz, h.hx, h.hz, h.r));
      }
    }
    return s;
  }

  /** Épaisseur de bois : le contour `holes` extrudé à plat (épaisseur +y). */
  function extrudeWood(holes: readonly CoverHole[], thickness: number): THREE.ExtrudeGeometry {
    const geo = new THREE.ExtrudeGeometry(woodShape(plancher, holes), {
      depth: thickness,
      bevelEnabled: false,
      curveSegments: 24,
    });
    geo.rotateX(Math.PI / 2); // l'épaisseur +z devient la hauteur +y
    return geo;
  }

  /**
   * Taille et perce le bois : planche percée des évidements de pièces,
   * couvercle percé des ouvertures de dépassement, deux vis de laiton aux
   * coins. Idempotent (reconstruit par-dessus l'ancien), appelé une fois
   * toutes les pièces inscrites.
   */
  function sealLayout(): void {
    plancher = plancherFor(partsList);
    for (const child of [...trayGroup.children]) {
      if ((child as THREE.Object3D & { userData?: { wood?: boolean } }).userData?.wood) {
        trayGroup.remove(child);
        child.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) mesh.geometry.dispose();
        });
      }
    }
    const flag = (o: THREE.Object3D): THREE.Object3D => {
      o.userData['wood'] = true;
      return o;
    };
    // Planche PLEINE : rien ne la traverse, les pièces sont vissées dessus et
    // les câbles dorment sous le couvercle, posés sur son bois.
    const planche = new THREE.Mesh(extrudeWood([], PLANCHE_T), plancheMat);
    planche.position.y = PLANCHE_Y0;
    planche.receiveShadow = true;
    planche.castShadow = true;
    plancheMesh = planche;
    const plancheEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(planche.geometry, 40),
      new THREE.LineBasicMaterial({ color: COLORS.trayEdge }),
    );
    plancheEdge.position.y = PLANCHE_Y0;
    trayGroup.add(flag(planche), flag(plancheEdge));
    buildCover();
  }

  /** Le couvercle (avec ses vis) posé sur la planche, par-dessus les pièces. */
  const coverGroup = new THREE.Group();
  coverGroup.userData['wood'] = true;
  // Propositoire : le couvercle ne doit JAMAIS être pris pour sujet du
  // cadrage — pendant sa levée de révélation, il traverserait la scène et
  // déformerait le zoom image après image.
  coverGroup.userData['cover'] = true;
  function buildCover(): void {
    for (const child of [...coverGroup.children]) {
      coverGroup.remove(child);
      child.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.geometry.dispose();
      });
    }
    // Le couvercle est une **dalle pleine** (rien ne se devine en dessous),
    // simplement plus petite que la planche d'un cheveu pour qu'on lise deux
    // bois distincts, et percée d'une ouverture au-dessus de chaque pièce.
    const lidGeo = new THREE.ExtrudeGeometry(
      woodShape(
        { ...plancher, hx: plancher.hx - 0.006, hz: plancher.hz - 0.006 },
        partsList.map(coverHole),
      ),
      { depth: COVER_THICK, bevelEnabled: false, curveSegments: 24 },
    );
    lidGeo.rotateX(Math.PI / 2); // extrusion vers le BAS : position = face haute
    const lid = new THREE.Mesh(lidGeo, coverMat);
    lid.position.y = COVER_Y0 + COVER_THICK; // dalle surélevée d'un doigt : [0,02 ; 0,088]
    lid.castShadow = true;
    const lidEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(lid.geometry, 40),
      new THREE.LineBasicMaterial({ color: 0x4a3524 }),
    );
    lidEdge.position.y = COVER_Y0 + COVER_THICK;
    coverGroup.add(lid, lidEdge);
    // Vis de laiton : tête fendue posée sur le couvercle, tige qui plonge
    // jusqu'à la planche. Elles appartiennent au couvercle : elles tournent
    // avec lui et quittent le décor avec lui.
    for (const s of screwSpots(plancher)) {
      const screw = new THREE.Group();
      const head = new THREE.Mesh(
        new THREE.CylinderGeometry(0.017, 0.019, 0.012, 18),
        screwBrassMat,
      );
      head.position.y = COVER_Y0 + COVER_THICK + 0.006;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.006), screwSteelMat);
      slot.position.y = COVER_Y0 + COVER_THICK + 0.0125;
      const shank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, COVER_Y0 - PLANCHE_Y0 + COVER_THICK, 10),
        screwSteelMat,
      );
      shank.position.y = (COVER_Y0 + COVER_THICK + PLANCHE_Y0) / 2;
      screw.add(head, slot, shank);
      screw.position.set(s.x, 0, s.z);
      screw.userData['screw'] = true;
      coverGroup.add(screw);
    }
    coverGroup.position.y = 0;
    coverGroup.visible = true;
    trayGroup.add(coverGroup);
  }

  // --- chorégraphie du couvercle ---------------------------------------------
  // Deux temps au dévissage : les vis de laiton tournent sur place (~55 % du
  // temps), puis le couvercle monte droit, hors champ. Le vissage (cache du
  // script d'ouverture) est la descente symétrique. Le câblage n'existe à
  // voir qu'entre les deux.
  type CoverAnim = {
    t: number;
    dur: number;
    mode: 'off' | 'on';
    resolve: () => void;
  };
  let coverAnim: CoverAnim | null = null;

  function driveCover(p: number): void {
    if (!coverAnim) return;
    const turn = Math.min(1, p / 0.55); // les vis tournent d'abord…
    const lift = Math.max(0, (p - 0.55) / 0.45); // …puis tout monte
    const spin = (1 - Math.pow(1 - turn, 2)) * Math.PI * 4; // deux tours
    for (const child of coverGroup.children) {
      if (child.userData['screw']) child.rotation.y = coverAnim.mode === 'off' ? -spin : spin;
    }
    const e = 1 - (1 - lift) * (1 - lift);
    coverGroup.position.y = coverAnim.mode === 'off' ? e * COVER_LIFT : (1 - e) * COVER_LIFT;
  }

  function stepCover(dt: number): void {
    if (!coverAnim) return;
    coverAnim.t += dt;
    const p = Math.min(1, coverAnim.t / coverAnim.dur);
    driveCover(p);
    if (p >= 1) {
      const { mode, resolve } = coverAnim;
      if (mode === 'off') coverGroup.visible = false;
      coverGroup.position.y = 0;
      coverAnim = null;
      refreshContentBox();
      resolve();
    }
  }

  /** Dévisser + lever le couvercle (résout une fois le champ dégagé). */
  function removeCover(durationMs = 1600): Promise<void> {
    if (!coverGroup.visible) return Promise.resolve();
    if (coverAnim && coverAnim.mode === 'off') return Promise.resolve();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce || durationMs <= 0) {
      coverGroup.visible = false;
      coverGroup.position.y = 0;
      return Promise.resolve();
    }
    coverGroup.visible = true;
    return new Promise<void>((resolve) => {
      coverAnim = { t: 0, dur: Math.max(0.05, durationMs / 1000), mode: 'off', resolve };
      ensureRunning();
    });
  }

  /** Poser le couvercle par-dessus le circuit (cache du script, #07). */
  function placeCover(durationMs = 1600): Promise<void> {
    if (coverGroup.visible && coverGroup.position.y < 0.01) {
      coverGroup.position.y = 0;
      return Promise.resolve();
    }
    if (coverAnim && coverAnim.mode === 'on') return Promise.resolve();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce || durationMs <= 0) {
      coverGroup.visible = true;
      coverGroup.position.y = 0;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      coverGroup.visible = true;
      coverAnim = { t: 0, dur: Math.max(0.05, durationMs / 1000), mode: 'on', resolve };
      driveCover(0);
      ensureRunning();
    });
  }

  function clearCoverAnim(): void {
    if (!coverAnim) return;
    const { mode, resolve } = coverAnim;
    coverGroup.position.y = mode === 'off' ? 0 : 0;
    coverGroup.visible = mode === 'on';
    coverAnim = null;
    resolve();
  }

  // Les câbles révélés dorment SUR la planche, dans le repère du boîtier :
  // enfant de `trayGroup`, ils héritent de la hauteur du support et suivent
  // la planche comme une pièce de plus. Tous les plans de pose (`WIRE_Y`,
  // `CROSS_LIFT`, `CAP_TOP`) sont des altitudes locales à la boîte ; posé
  // dans le repère monde, un support haut enterrait les câbles sous la table
  // (bug du 25/12/2026 : « à la révélation on ne voit pas les câbles »).
  const revealGroup = new THREE.Group();
  revealGroup.name = 'revealed-wires';
  trayGroup.add(revealGroup);

  // --- support sous la boîte ------------------------------------------------
  // Dépend du décor : table en bois (atelier, noir), paillasse de labo, pile
  // de tapis de bloc, bouée sur l'eau, pilier de pierre… Chaque décor porte
  // la boîte à sa hauteur (amplitude modérée) : le support monte depuis son
  // sol jusqu'au dessous de la planche et le boîtier entier est monté d'autant.
  const SUPPORT_LIFT: Record<BackdropName, number> = {
    atelier: 0.45, // table d'atelier, à hauteur d'homme debout
    espace: 0.5, // pilier de pierre au centre du cratère
    piscine: 0.1, // la boîte flotte, tout près de l'eau
    escalade: 0.2, // à ras des tapis, presque au sol
    gymnase: 0.25, // posée sur une pile de tapis, au ras du tapis de sol
    labo: 0.55, // paillasse de laboratoire, la plus haute
    noir: 0.4, // table dans la pénombre
  };
  /** Sommet du support courant = dessous de la planche (bois de 6 cm inclus). */
  let supportTop = SUPPORT_LIFT[opts.backdrop] + PLANCHE_Y0 - PLANCHE_T;
  /** De combien le boîtier entier est monté sur son support. */
  let lift = SUPPORT_LIFT[opts.backdrop];

  function woodTable(): THREE.Group {
    const g = new THREE.Group();
    const tableTop = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.1, 1.75),
      new THREE.MeshStandardMaterial({ color: 0x9a6b3f, roughness: 0.68 }),
    );
    tableTop.position.y = supportTop - 0.05;
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    g.add(tableTop);
    const legTop = supportTop - 0.1; // sous le plateau de la table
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
    top.position.y = supportTop - 0.03;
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
    const handleMat = new THREE.MeshStandardMaterial({
      color: 0x8d9296,
      roughness: 0.4,
      metalness: 0.6,
    });
    for (const rowY of [supportTop - 0.35, supportTop - 0.92]) {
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
    const h = (supportTop - FLOOR_Y) / 5;
    const colors = [0x35566f, 0x9b3a2b, 0x43744f, 0x3f4f63, 0x9b4a2b];
    for (let i = 0; i < 5; i++) {
      const w = 2.4 - i * 0.09;
      const d = 1.58 - i * 0.06;
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: colors[i]!, roughness: 0.98 }),
      );
      pad.position.set(
        ((i * 7919) % 7) * 0.006 - 0.02,
        FLOOR_Y + h * (i + 0.5),
        ((i * 104729) % 5) * 0.008 - 0.016,
      );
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
    ring.position.y = supportTop - TUBE; // le dessus du boudin porte la boîte
    ring.castShadow = true;
    g.add(ring);
    return g;
  }

  function moonPlinth(): THREE.Group {
    // Pilier de pierre taillée au centre du cratère : socle large, fût un peu
    // tors, dalle d'attente — la boîte est posée dessus comme sur un autel.
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x8f97a3, roughness: 0.9 });
    const stoneDark = new THREE.MeshStandardMaterial({ color: 0x7a828e, roughness: 0.95 });
    const GRASS = -0.027; // herbe locale du décor « espace »
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.98, 0.1, 10), stoneDark);
    base.position.y = GRASS + 0.05;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.64, supportTop - GRASS - 0.16, 8),
      stone,
    );
    shaft.position.y = GRASS + 0.1 + (supportTop - GRASS - 0.16) / 2;
    shaft.rotation.y = 0.22;
    shaft.castShadow = true;
    g.add(shaft);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 1.0), stoneDark);
    slab.position.y = supportTop - 0.03;
    slab.rotation.y = -0.12;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);
    return g;
  }

  function gymMatStack(): THREE.Group {
    // Pile de tapis de gym (bleu/rouge/crème) : la boîte est posée dessus,
    // à ras du tapis de sol — comme un matelas de sol retourné en estrade.
    const g = new THREE.Group();
    const h = (supportTop - FLOOR_Y) / 4;
    const colors = [0x28538f, 0xa63d33, 0x2e5e9e, 0xf2efe6];
    for (let i = 0; i < 4; i++) {
      const w = 2.35 - i * 0.08;
      const d = 1.55 - i * 0.05;
      const mat = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: colors[i]!, roughness: 0.98 }),
      );
      mat.position.set(
        ((i * 7919) % 7) * 0.006 - 0.02,
        FLOOR_Y + h * (i + 0.5),
        ((i * 104729) % 5) * 0.008 - 0.016,
      );
      mat.rotation.y = (((i * 6151) % 11) - 5) * 0.008;
      mat.castShadow = true;
      mat.receiveShadow = true;
      g.add(mat);
    }
    return g;
  }

  function buildSupport(name: BackdropName): THREE.Group {
    switch (name) {
      case 'labo':
        return labBench();
      case 'escalade':
        return padPile();
      case 'gymnase':
        return gymMatStack();
      case 'piscine':
        return buoy();
      case 'espace':
        return moonPlinth();
      default:
        return woodTable();
    }
  }

  let supportGroup: THREE.Group | null = null;
  function applySupport(name: BackdropName): void {
    // Le boîtier tout entier (pièces, planche, couvercle, câbles révélés) est
    // monté sur le support : un seul décalage vertical, hérité par les enfants.
    lift = SUPPORT_LIFT[name];
    // Le sommet du support se pose pile sous la face inférieure de la planche :
    // le boîtier repose SUR le meuble, il n'y est pas enfoncé jusqu'au chant
    // (bug du 25/12/2026 : « le circuit semble incrusté dans la table »).
    supportTop = lift + PLANCHE_Y0 - PLANCHE_T;
    trayGroup.position.y = lift;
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
  const animated = new Set<Animated>();

  function push(list: THREE.Object3D[], obj: THREE.Object3D, recursive = false): void {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) list.push(obj);
    if (recursive) {
      for (const c of obj.children) push(list, c, true);
    }
  }

  /**
   * Zone de clic invisible et agrandie autour d'un élément interactif.
   * Sur téléphone, les petites pièces (ampoule 2, interrupteur…) sont
   * difficiles à atteindre au doigt : cette sphère transparente (opacité 0,
   * mais visible pour le raycasting) capte les taps à proximité.
   */
  function addHitArea(group: THREE.Group, radius = 0.22): void {
    const geo = new THREE.SphereGeometry(radius, 8, 8);
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = true; // indispensable pour le raycasting
    group.add(mesh);
    push(pickables, mesh, false);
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

  // Le rang du composant dans le niveau décide de sa variante visuelle (les
  // pièces 1-4 sont distinctes de la boîte à l'album — voir models.ts).
  function registerLamp(
    def: ComponentDef,
    pos: [number, number, number],
    onAction: () => void,
    variant = 1,
  ): void {
    const { group, parts } = makeLamp(def, variant);
    group.position.set(...pos);
    parts.onAction = onAction;
    castShadows(group);
    addHitArea(group); // zone de clic agrandie pour le tactile
    trayGroup.add(group);
    partsList.push({ kind: 'lamp', x: pos[0], z: pos[2], rotDeg: 0 });
    push(pickables, group, true);
    components.set(def.id, parts);
    componentGroups.push(group); // le cadrage serré ne compte que ces groupes
    interactiveGroups.push(group); // et l'ampoule est manipulable : elle centre
    refreshContentBox(); // le cadrage doit compter ce nouveau composant
  }

  function registerSwitch(
    def: ComponentDef,
    pos: [number, number, number],
    onAction: () => void,
    variant = 1,
  ): void {
    const { group, parts } = makeSwitch(def, variant);
    group.position.set(...pos);
    parts.onAction = onAction;
    castShadows(group);
    addHitArea(group); // zone de clic agrandie pour le tactile
    trayGroup.add(group);
    partsList.push({ kind: 'switch', x: pos[0], z: pos[2], rotDeg: 0 });
    push(pickables, group, true);
    components.set(def.id, parts);
    componentGroups.push(group); // le cadrage serré ne compte que ces groupes
    interactiveGroups.push(group); // et la lame est manipulable : elle centre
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
    partsList.push({ kind: 'battery', x: pos[0], z: pos[2], rotDeg: 0 });
    push(pickables, group, true);
    components.set(def.id, parts);
    componentGroups.push(group); // la pile entre dans le zoom…
    // …mais pas dans interactiveGroups : jamais manipulée, elle ne centre pas.
    refreshContentBox(); // le cadrage doit compter ce nouveau composant
  }

  // --- découverte « objet trouvé » -------------------------------------------
  // Quand le niveau suivant débloque un nouvel objet matériel, une planche de
  // bois clouée sur le flanc du plateau l'attend hors de portée, lanterne
  // comprise. Elle n'est jamais interactive et reste hors de `componentGroups`
  // : elle ne changera jamais le cadrage ni la photo souvenir. Le vol caméra
  // (déclenché par « Niveau suivant » depuis main.ts) vient la chercher.
  const DISCOVERY = {
    theta: -0.72, // caméra au-delà de l'angle droit du plateau
    phi: 0.78,
    radius: 0.78,
  };
  /** Regard du vol : posé sur l'étagère, que `stageDiscovery` cloue au bord
   *  réel de la planche (le boîtier étant taillé au circuit, ce bord bouge). */
  const discoveryLook = new THREE.Vector3(1.14, 0.1, -0.3);
  let discoveryGroup: THREE.Group | null = null;
  let discoveryLamp: THREE.PointLight | null = null;
  /** Vol en cours, ou pose finale tenue : le cadrage de jeu est suspendu. */
  let discoveryActive = false;
  let discRadius = 0;
  let flyAnim: {
    t: number;
    dur: number;
    from: { theta: number; phi: number; radius: number; t: THREE.Vector3 };
    dTheta: number;
    resolve: () => void;
  } | null = null;

  function stageDiscovery(items: Array<{ kind: 'lamp' | 'switch'; variant: number }>): void {
    if (!discoveryGroup) {
      // L'étagère se cloue sur le bord réel de la planche (le boîtier est
      // taillé au circuit : ce bord change à chaque niveau). Elle reste hors
      // de portée du circuit, à droite.
      const ex = plancher.cx + plancher.hx;
      const cz = plancher.cz;
      discoveryLook.set(ex + 0.19, 0.1 + lift, cz);
      discoveryGroup = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: 0x4a3324, roughness: 0.82 });
      const brass = new THREE.MeshStandardMaterial({
        color: COLORS.brass,
        metalness: 0.85,
        roughness: 0.3,
      });
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.34), wood);
      shelf.position.set(ex + 0.18, 0.03, cz);
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      discoveryGroup.add(shelf);
      // clous : la planche tient au boîtier, elle ne flotte pas
      for (const z of [-0.13, 0.13]) {
        const hook = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.022, 0.045), brass);
        hook.position.set(ex - 0.005, 0.05, cz + z);
        discoveryGroup.add(hook);
      }
      // lanterne : cage de laiton et veilleuse, allumée par le vol
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.06, 10), brass);
      body.position.set(ex + 0.32, 0.085, cz - 0.13);
      discoveryGroup.add(body);
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffc069 }),
      );
      glow.position.set(ex + 0.32, 0.095, cz - 0.13);
      discoveryGroup.add(glow);
      discoveryLamp = new THREE.PointLight(0xffb45a, 0, 0.9, 2);
      discoveryLamp.position.set(ex + 0.32, 0.12, cz - 0.13);
      discoveryGroup.add(discoveryLamp);
      trayGroup.add(discoveryGroup); // clouée au flanc du boîtier, lift compris
    }
    // répliques des objets trouvés, posées sur la planche : mêmes variantes
    // visuelles que les pièces vissées dans la boîte (lien carte ↔ objet)
    const ex = plancher.cx + plancher.hx;
    items.forEach((item, i) => {
      const fake: ComponentDef = { id: `trouvaille-${i}`, kind: item.kind, terms: ['t1', 't2'] };
      const built =
        item.kind === 'lamp' ? makeLamp(fake, item.variant) : makeSwitch(fake, item.variant);
      built.group.position.set(ex + 0.07 + i * 0.11, 0.046, plancher.cz + 0.02);
      discoveryGroup!.add(built.group);
    });
  }

  /** Applique la pose d'arrivée du vol (`p` de 0 à 1) et allume la lanterne. */
  function stepFly(p: number): void {
    if (!flyAnim) return;
    const e = p * p * (3 - 2 * p); // lissage entrée-sortie
    const { from, dTheta } = flyAnim;
    orbit.theta = from.theta + dTheta * e;
    orbit.phi = from.phi + (DISCOVERY.phi - from.phi) * e;
    discRadius = from.radius + (DISCOVERY.radius - from.radius) * e;
    target.lerpVectors(from.t, discoveryLook, e);
    if (discoveryLamp) discoveryLamp.intensity = 2.6 * e;
    if (p >= 1) {
      const done = flyAnim.resolve;
      flyAnim = null;
      done();
    }
  }

  function flyToDiscovery(durationMs: number): Promise<void> {
    if (!discoveryGroup) return Promise.resolve();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const from = { theta: orbit.theta, phi: orbit.phi, radius: orbit.radius, t: target.clone() };
    let dTheta = DISCOVERY.theta - from.theta;
    dTheta = ((((dTheta + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
    // Le vol se moque du recentrage HUD : repart de zéro, le cadrage de jeu
    // sera recalculé intégralement au retour (`fitDirty`).
    center.x = 0;
    center.y = 0;
    discoveryActive = true;
    discRadius = from.radius;
    if (reduce || durationMs <= 0) {
      // Mobilité réduite : pas de trajet, la pose d'arrivée immédiatement.
      flyAnim = { t: 0, dur: 0, from, dTheta, resolve: () => {} };
      stepFly(1);
      updateCamera();
      ensureRunning();
      return Promise.resolve();
    }
    const flight = new Promise<void>((resolve) => {
      flyAnim = { t: 0, dur: Math.max(0.05, durationMs / 1000), from, dTheta, resolve };
    });
    ensureRunning();
    return flight;
  }

  function skipDiscovery(): void {
    if (!discoveryActive) return;
    flyAnim = null;
    discoveryActive = false;
    target.set(0, 0.12, 0);
    zoom = 1;
    fitDirty = true;
    updateCamera();
    ensureRunning();
  }

  // --- vitrines d'entrée (#17/#22) et décor de réserve -------------------------
  // Les deux vitrines « première découverte » (2ᵉ douille au niveau 2, 1ᵉʳ
  // interrupteur au niveau 4) rangent le plateau et dressent la réplique de
  // l'objet sur son socle ; la découverte du niveau 1, elle, se joue en beats
  // granulaires sur la planche (plus bas, `openingBeat`). Rien n'y est
  // cliquable : l'élève orbite avec les gestes du jeu.

  function setOpeningVoid(on: boolean): void {
    trayGroup.visible = !on;
    if (!on) {
      // sortie de vitrine ou retour au jeu : rien ne doit rester décalé
      // (sauf la hauteur du support, qui est l'état normal du boîtier).
      trayGroup.scale.setScalar(1);
      trayGroup.position.set(0, lift, 0);
    }
    refreshContentBox();
    ensureRunning();
  }

  let vitrineGroup: THREE.Group | null = null;

  function showOpeningVitrine(kind: 'battery' | 'lamp' | 'switch' | null, variant = 1): void {
    if (vitrineGroup) {
      scene.remove(vitrineGroup);
      vitrineGroup = null;
    }
    if (kind) {
      const g = new THREE.Group();
      const brass = new THREE.MeshStandardMaterial({
        color: COLORS.brass,
        metalness: 0.85,
        roughness: 0.3,
      });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.05, 36), brass);
      base.position.y = 0.025;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);
      // même fabrique que les pièces de la boîte : la vitrine montre la VRAIE pièce.
      const fake: ComponentDef = { id: 'vitrine', kind, terms: ['v1', 'v2'] };
      const built =
        kind === 'battery'
          ? makeBattery(fake)
          : kind === 'lamp'
            ? makeLamp(fake, variant)
            : makeSwitch(fake, variant);
      castShadows(built.group);
      built.group.position.y = 0.05;
      g.add(built.group);
      // Le socle se dresse SUR le support (la table de l'atelier est haute) :
      // sans ce rappel, il serait enterré dans le bois de la table.
      g.position.y = supportTop;
      scene.add(g);
      vitrineGroup = g;
    }
    refreshContentBox();
    ensureRunning();
  }

  // --- script d'ouverture : beats granulaires (scénario du 30/12/2026) ---------
  // La boîte se découvre pièce par pièce : chaque beat assure l'état antérieur
  // instantanément puis anime SA pièce, commenté par une carte superposée à la
  // vue 3D (main.ts attend la fin du beat avant de la poser). La planche est
  // visible dès le départ — son arrivée en rebond se joue au beat « pile ».
  // Rien n'y est cliquable : l'élève orbite avec les gestes du jeu.

  /** Jalon de chorégraphie atteint (`'idle'` : hors script, tout est à jouer). */
  let openingPhase: OpeningBeat | 'idle' = 'idle';

  /** Ordre canonique des beats — sert à rattraper l'antérieur d'un saut. */
  const BEAT_ORDER: readonly OpeningBeat[] = ['pile', 'ampoule', 'fils', 'couvercle'];

  /** Durée de chaque beat (ms) ; le couvercle descend par placeCover. */
  const BEAT_MS: Record<OpeningBeat, number> = {
    pile: 2400,
    ampoule: 1400,
    fils: 2000,
    couvercle: 1600,
  };

  let openingAnim: {
    beat: OpeningBeat;
    t: number;
    dur: number;
    /** Le beat « pile » fait aussi arriver la planche (rebond). */
    tray: boolean;
    /** Pièce qui vient se poser (null pour « fils »). */
    part: { g: THREE.Group; y0: number } | null;
    /** Fils tracés au fur et à mesure (portée de tracé, beat « fils »). */
    wires: RevealWire[];
    resolve: () => void;
  } | null = null;

  /** Révèle (et, sans animation, trace d'un coup) les fils de preview posés. */
  function showMontageWires(wires: RevealWire[]): void {
    for (const c of revealGroup.children) c.visible = true;
    for (const w of wires) w.tube.geometry.setDrawRange(0, w.indices);
  }

  /** Retour exagéré : la planche arrive avec un petit rebond. */
  function backOut(x: number): number {
    const c = 1.70158;
    const p = x - 1;
    return 1 + (c + 1) * p * p * p + c * p * p;
  }

  /** Le groupe 3D d'une pièce par nature (« pile », « ampoule »), ou null. */
  function openingPieceGroup(kind: 'battery' | 'lamp'): THREE.Group | null {
    for (let i = 0; i < componentGroups.length; i++) {
      if (partsList[i]?.kind === kind) return componentGroups[i]!;
    }
    return null;
  }

  /**
   * Pose nette de l'état qui précède `beat` : la planche est en place, les
   * pièces qui la précèdent sont posées (les autres rangées), les fils suivent
   * le beat (tracés d'un coup pour le « couvercle », absents avant), le
   * couvercle est rangé tant qu'il n'a pas son tour. C'est ce qui rattrape
   * d'un saut une reprise de sauvegarde, sans rejouer le passé.
   */
  function settleOpeningBefore(beat: OpeningBeat, links?: [string, string][]): void {
    const target = BEAT_ORDER.indexOf(beat);
    trayGroup.visible = true;
    trayGroup.scale.setScalar(1);
    trayGroup.position.set(0, lift, 0);
    const battery = openingPieceGroup('battery');
    const lamp = openingPieceGroup('lamp');
    for (const g of componentGroups) {
      const placed = (g === battery && target > 0) || (g === lamp && target > 1);
      g.visible = placed;
      if (placed) g.scale.setScalar(1);
    }
    if (target >= BEAT_ORDER.indexOf('couvercle')) {
      // Les fils existent déjà (beat « fils » joué) ou se construisent ici :
      // ils s'évanouiront sous le bois à l'atterrissage du couvercle.
      if (revealGroup.children.length === 0 && links && links.length > 0) {
        showMontageWires(buildRevealWires(links));
      }
    } else if (revealGroup.children.length > 0) {
      clearRevealWires();
    }
    if (target < BEAT_ORDER.indexOf('couvercle')) {
      if (coverAnim) clearCoverAnim();
      coverGroup.visible = false;
      coverGroup.position.y = 0;
    }
    refreshContentBox();
  }

  /** Pose du beat à l'instant normalisé `p` (0 → 1). */
  function stepOpening(p: number): void {
    if (!openingAnim) return;
    const { tray, part, wires } = openingAnim;
    if (tray) {
      // D'abord la planche (0 → 30 % du beat). Le rebond d'arrivée se joue
      // PAR-DESSUS la hauteur du support : sans ce rappel, la planche
      // atterrirait à y = 0, dans le bois de la table.
      const k = Math.min(1, p / 0.3);
      trayGroup.scale.setScalar(0.55 + 0.45 * backOut(k));
      trayGroup.position.y = lift + (1 - backOut(k)) * 0.22;
    }
    if (part) {
      // …puis la pièce vient se poser (la pile après l'arrivée du bois,
      // l'ampoule seule : sa fenêtre occupe tout le beat).
      const t0 = tray ? 0.35 : 0;
      const k = Math.min(1, Math.max(0, (p - t0) / (1 - t0)));
      const e = Math.min(1, (1 - (1 - k) * (1 - k)) * 1.12); // sortie douce
      part.g.position.y = part.y0 + 0.55 * (1 - e);
      part.g.scale.setScalar(0.9 + 0.1 * e);
    }
    if (wires.length > 0) {
      // Comme à la révélation : chaque fil se dessine pendant ~60 % de la
      // fenêtre, les départs s'échelonnent sur le reste.
      const draw = 0.62;
      const delay = wires.length > 1 ? (1 - draw) / (wires.length - 1) : 0;
      wires.forEach((w, i) => {
        const k = Math.min(1, Math.max(0, (p - i * delay) / draw));
        w.tube.geometry.setDrawRange(0, Math.round(w.indices * (k * k * (3 - 2 * k))));
      });
    }
    if (p >= 1) {
      if (tray) {
        trayGroup.scale.setScalar(1);
        trayGroup.position.set(0, lift, 0);
      }
      if (part) {
        part.g.position.y = part.y0;
        part.g.scale.setScalar(1);
      }
      for (const w of wires) w.tube.geometry.setDrawRange(0, w.indices);
      const { beat, resolve } = openingAnim;
      openingAnim = null;
      openingPhase = beat;
      refreshContentBox();
      resolve();
    }
  }

  function openingBeat(beat: OpeningBeat, links?: [string, string][]): Promise<void> {
    const target = BEAT_ORDER.indexOf(beat);
    if (openingPhase !== 'idle' && BEAT_ORDER.indexOf(openingPhase) >= target) {
      return Promise.resolve(); // beat déjà garanti (rejeté, ou reprise après)
    }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const dur = reduce ? 0 : BEAT_MS[beat];
    settleOpeningBefore(beat, links);

    if (beat === 'couvercle') {
      // Pas de driver propre : le couvercle descend (vis puis chute) et les
      // fils s'évanouissent à l'atterrissage — closeOpeningWires porte déjà
      // tout, le couvercle RESTE posé (la boîte fermée est celle du jeu).
      const flight = closeOpeningWires(dur);
      void flight.then(() => {
        openingPhase = 'couvercle';
      });
      return flight;
    }

    const g = beat === 'pile' ? openingPieceGroup('battery') : openingPieceGroup('lamp');
    if (dur <= 0) {
      // Mouvement réduit : l'état du beat est posé d'un coup.
      if (beat === 'pile') {
        trayGroup.scale.setScalar(1);
        trayGroup.position.set(0, lift, 0);
      }
      if (g) {
        g.visible = true;
        g.scale.setScalar(1);
      }
      if (beat === 'fils' && links && links.length > 0) {
        showMontageWires(buildRevealWires(links));
      }
      openingPhase = beat;
      refreshContentBox();
      ensureRunning();
      return Promise.resolve();
    }

    // Les fils se routent maintenant, pièces au repos : leurs extrémités
    // suivent les broches telles qu'elles seront posées.
    const wires = beat === 'fils' && links && links.length > 0 ? buildRevealWires(links) : [];
    // La pièce du beat revient à l'écran (settle l'avait rangée : ce beat la
    // pose, les beats suivants la tiennent pour posée). Pour le beat « fils »,
    // il n'y a PAS de pièce à animer : seulement les fils se dessinent.
    if (g) g.visible = true;
    const part = beat !== 'fils' && g ? { g, y0: g.position.y } : null;
    const flight = new Promise<void>((resolve) => {
      openingAnim = {
        beat,
        t: 0,
        dur: Math.max(0.05, dur / 1000),
        tray: beat === 'pile',
        part,
        wires,
        resolve,
      };
    });
    stepOpening(0);
    refreshContentBox();
    ensureRunning();
    return flight;
  }

  /**
   * Repose d'office les fils de la découverte : une reprise de sauvegarde ne
   * doit pas montrer un circuit oublié de câbler. Idempotent — la pièce est
   * déjà posée si le groupe a des fils.
   */
  function showOpeningWires(links: [string, string][]): void {
    if (revealGroup.children.length > 0 || links.length === 0) return;
    coverGroup.visible = false; // reprise de sauvegarde : le spectacle est ouvert
    showMontageWires(buildRevealWires(links));
    refreshContentBox();
    ensureRunning();
  }

  function hasOpeningWires(): boolean {
    return revealGroup.children.some((c) => c.visible);
  }

  /** Retire les fils révélés (géométries dispose ; pinces et matériaux sont
   *  reconstruits à chaque `buildRevealWires`). */
  function clearRevealWires(): void {
    for (const child of [...revealGroup.children]) {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
      revealGroup.remove(child);
    }
    revealWireMats.clear();
    refreshContentBox();
  }

  /**
   * Beat « couvercle » : le couvercle de bois descend sur la planche — le
   * circuit monté (pièces et fils de preview) disparaît sous le bois plein, ne
   * laissant voir que les pièces qui dépassent par leurs trous. Les fils
   * s'évanouissent à l'atterrissage et le couvercle RESTE posé : la boîte
   * fermée est celle du jeu. Muet et instantané en mouvement réduit.
   */
  function closeOpeningWires(durationMs: number): Promise<void> {
    return placeCover(durationMs).then(() => {
      clearRevealWires();
      ensureRunning();
    });
  }
  const revealWireMats = new Map<string, THREE.MeshStandardMaterial>();
  const wireKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  // Les fils révélés sont posés À PLAT SUR le plateau : un schéma sans
  // croisement se câble à plat, et `planWires` (src/game/wireplan) trouve pour
  // chaque fil un chemin dans le plan du plateau qui passe entre les pièces
  // sans jamais les survoler. Chaque fil posé devient obstacle pour les
  // suivants : les câbles ne se croisent pas non plus. Le câble 3D suit ce
  // chemin à altitude unique, posé sur le plateau ; seules les dernières
  // dizaines de centimètres remontent en pente douce vers les capots de
  // broche. Si le routage échouait (configuration théoriquement impossible,
  // testée sur toute la campagne), on retombe sur une arcade aérienne
  // par-dessus tout — visible et nette plutôt qu'un câble traversant les
  // pièces.
  const WIRE_R = 0.01; // rayon des tubes
  const WIRE_Y = PLANCHE_TOP + WIRE_R + 0.001; // altitude de l'axe des câbles
  // Câbles que le routeur n'a pas pu poser sans chevaucher un fil déjà tracé
  // (repli `relaxCrossing`) : on les pose sur un plan surélevé — garde
  // strictement supérieure au diamètre d'un câble, le croisement rendu est
  // physique (un fil passe au-dessus de l'autre).
  const CROSS_LIFT = 0.024;
  const ROUTE_CELL = 0.022; // pas de la grille de routage
  // Marge de sécurité à peine supérieure au rayon du fil : les couloirs entre
  // pièces serrées (lampes espacées de 0,42) doivent rester franchissables.
  const ROUTE_CLEAR = 0.012;
  // Le câblage reste sur le bois : le rectangle de routage est la planche
  // rentrée du rayon d'un câble (0,01) — l'axe d'un câble posé contre un bord
  // tangent exactement la planche. Rentrer davantage supprimait le seul
  // couloir entre la base d'une pile collée au bord et la rive : le blocage
  // « au carré de cellule » (garde 0,012) ne laissait aucune cellule libre le
  // long de la pile. La planche étant taillée au circuit, le cadre suit le
  // bois — même référentiel que le blocage des broches (`stubRect`).
  const routeRect = (): PlanRect => ({
    x0: plancher.cx - plancher.hx + WIRE_R,
    x1: plancher.cx + plancher.hx - WIRE_R,
    z0: plancher.cz - plancher.hz + WIRE_R,
    z1: plancher.cz + plancher.hz - WIRE_R,
  });

  /**
   * L'ancre d'attache du fil d'une borne (ou un point local donné) exprimée
   * dans le REPÈRE DU PLATEAU — le même que le groupe des câbles révélés, qui
   * en est enfant. Les broches vivent ainsi à altitude fixe (indépendante du
   * support) et le routeur planaire lit XZ sans ambiguïté.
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
          cur.localToWorld(p);
          return trayGroup.worldToLocal(p);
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
  const jawMat = new THREE.MeshStandardMaterial({
    color: 0xc6cad0,
    roughness: 0.35,
    metalness: 0.85,
  });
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

  /**
   * Empreintes XZ de chaque SOLIDE des composants montés : les obstacles du
   * routage. On prend chaque mesh séparément — l'englobante du groupe entier
   * fusionnerait broches et corps, et boucherait les couloirs entre pièces
   * voisines. Les matériaux transparents (verre, halos) ne sont pas des
   * solides.
   */
  function partFootprints(): PlanRect[] {
    const rects: PlanRect[] = [];
    const b = new THREE.Box3();
    const m = 0.004;
    for (const g of componentGroups) {
      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        if (mats.some((mm) => mm.transparent)) return;
        b.setFromObject(mesh);
        if (b.isEmpty()) return;
        rects.push({ x0: b.min.x - m, z0: b.min.z - m, x1: b.max.x + m, z1: b.max.z + m });
      });
    }
    return rects;
  }

  /**
   * Couloir de sortie percé le long de la broche : l'ancre d'attache d'un fil
   * est à l'intérieur de l'empreinte de sa propre borne ; sans couloir, le
   * routeur ne trouverait aucun départ libre sur l'axe de sortie. Court pour
   * ne jamais percer l'empreinte d'une pièce voisine.
   */
  function stubRect(x: number, z: number, dx: number, dz: number): PlanRect {
    const len = 0.12;
    const w = 0.03;
    const ax = x - dx * 0.03;
    const az = z - dz * 0.03;
    const bx = x + dx * len;
    const bz = z + dz * len;
    return {
      x0: Math.min(ax, bx) - w,
      z0: Math.min(az, bz) - w,
      x1: Math.max(ax, bx) + w,
      z1: Math.max(az, bz) + w,
    };
  }

  /** Câble à plat : extrémités aux pinces (altitude des capots), reste du
   *  chemin posé sur le plateau à `y`, en traits droits aux coins rayonnés
   *  (`WirePath`) : la gaine suit exactement le couloir tracé par
   *  `planWires`, sans jamais mordre sur une pièce ou sortir du plateau. Un
   *  câble qui enjambe d'autres fils (`y` = plan surélevé) garde ses
   *  extrémités aux pinces : la remontée se fait sur les premières cellules. */
  function flatCurve(
    pa: THREE.Vector3,
    pb: THREE.Vector3,
    route: PlanPoint[],
    y: number,
  ): THREE.Curve<THREE.Vector3> {
    const pts: THREE.Vector3[] = [pa.clone()];
    for (let k = 1; k < route.length - 1; k++)
      pts.push(new THREE.Vector3(route[k]!.x, y, route[k]!.z));
    pts.push(pb.clone());
    // Rayon des coins : l'arrondi creuse au plus r(1−cos45°) ≈ 0,29r vers le
    // sommet du coin ; à 0,025 cela reste très inférieur à la garde de
    // routage (0,012 autour des empreintes), donc la gaine ne touche jamais
    // une pièce voisine du coude.
    return new WirePath(pts, 0.025);
  }

  /** Retombée si le routage à plat échoue : arcade par-dessus toutes les pièces. */
  function arcCurve(
    pa: THREE.Vector3,
    pb: THREE.Vector3,
    lift: number,
  ): THREE.Curve<THREE.Vector3> {
    return new THREE.CatmullRomCurve3(
      [
        pa.clone(),
        new THREE.Vector3(pa.x, lift, pa.z),
        new THREE.Vector3(pb.x, lift, pb.z),
        pb.clone(),
      ],
      false,
      'catmullrom',
      0.4,
    );
  }

  /** Un fil révélé : son tube (à dessiner progressivement) et son material. */
  interface RevealWire {
    tube: THREE.Mesh<THREE.TubeGeometry, THREE.MeshStandardMaterial>;
    indices: number;
    curve: THREE.Curve<THREE.Vector3>;
  }

  /** Dernier routage posé, échantillonné pour les tests (voir lastReveal()). */
  let lastRevealDbg: {
    cables: Array<Array<{ x: number; y: number; z: number }>>;
    obstacles: PlanRect[];
    arcs: number;
    pins: Array<{ x: number; z: number; dx: number; dz: number }>;
    routeOk: boolean[];
    relaxed: boolean[];
    rect: PlanRect;
    wood: Plancher;
    wireY: number;
    crossLift: number;
    wireR: number;
  } = {
    cables: [],
    obstacles: [],
    arcs: 0,
    pins: [],
    routeOk: [],
    relaxed: [],
    rect: { x0: -0.51, z0: -0.37, x1: 0.51, z1: 0.37 },
    wood: { cx: 0, cz: 0, hx: 0.5, hz: 0.36 },
    wireY: WIRE_Y,
    crossLift: CROSS_LIFT,
    wireR: WIRE_R,
  };
  let lastRevealOk = true;
  let lastRevealNulls = 0;

  /**
   * Construit tous les fils révélés d'un coup : routage planaire de l'ensemble
   * (chaque fil posé bloque la grille pour les suivants), puis tubes. Le
   * plateau ne bouge pas : les câbles naissent posés dessus.
   */
  // --- Routage des fils révélés ------------------------------------------------
  // Les interfaces et la fonction de routage sont extraites de
  // `buildRevealWires` pour pouvoir essayer les deux orientations de la pile
  // (normale / tournée de 180°) et garder celle qui minimise la longueur totale
  // des câbles et les croisements.
  interface End {
    cap: THREE.Vector3;
    dir: THREE.Vector3;
    term: string;
    start: THREE.Vector3; // talon de la pince, pointe de départ du tube
  }
  interface Pair {
    a: End;
    b: End;
    link: [string, string];
  }
  interface RoutingResult {
    pairs: Pair[];
    pins: PlanPin[];
    routes: Array<PlanPoint[] | null>;
    crossed: boolean[];
    score: number;
  }

  /** Construit les paires de bornes et route les fils pour l'orientation
   *  courante de la pile. Le score combine longueur totale et croisements. */
  function computeRouting(links: [string, string][]): RoutingResult {
    const pairs: Pair[] = [];
    for (const link of links) {
      const capA = terminalPoint(link[0], new THREE.Vector3(0, CAP_TOP, 0));
      const capB = terminalPoint(link[1], new THREE.Vector3(0, CAP_TOP, 0));
      const anchorA = terminalPoint(link[0]);
      const anchorB = terminalPoint(link[1]);
      if (!capA || !capB || !anchorA || !anchorB) continue;
      const mk = (cap: THREE.Vector3, anchor: THREE.Vector3, term: string): End => {
        const dir = anchor.clone().sub(cap).setY(0);
        if (dir.lengthSq() < 1e-9) dir.set(1, 0, 0);
        dir.normalize();
        return { cap, dir, term, start: cap.clone().addScaledVector(dir, 0.072) };
      };
      pairs.push({ a: mk(capA, anchorA, link[0]), b: mk(capB, anchorB, link[1]), link });
    }
    // Plusieurs fils vissés sur la même borne : leurs talons s'écartent de
    // part et d'autre de l'axe (comme des filous sertis côte à côte sous une
    // même cosse). Chaque fil obtient ainsi son propre couloir de sortie ;
    // sinon ils se disputeraient les mêmes cellules et se bloqueraient.
    const byTerm = new Map<string, End[]>();
    for (const p of pairs) {
      for (const e of [p.a, p.b]) {
        const list = byTerm.get(e.term) ?? [];
        list.push(e);
        byTerm.set(e.term, list);
      }
    }
    for (const list of byTerm.values()) {
      if (list.length < 2) continue;
      const d0 = list[0]!.dir; // même borne ⇒ même axe de sortie
      for (let i = 0; i < list.length; i++) {
        const off = (i - (list.length - 1) / 2) * 0.026;
        list[i]!.start.x += -d0.z * off;
        list[i]!.start.z += d0.x * off;
      }
    }
    // Broche collée au bord (borne extérieure de la pile) : le talon de la
    // pince, calculé plein axe, dépasserait du bois. On le rentre à
    // l'intérieur de la planche — le câble démarre alors un peu plus près du
    // capot, la pince reste dessus.
    const inX = plancher.hx - 0.005;
    const inZ = plancher.hz - 0.005;
    for (const p of pairs) {
      for (const e of [p.a, p.b]) {
        e.start.x = Math.min(plancher.cx + inX, Math.max(plancher.cx - inX, e.start.x));
        e.start.z = Math.min(plancher.cz + inZ, Math.max(plancher.cz - inZ, e.start.z));
      }
    }
    // Routage planaire de l'ensemble, dans le rectangle du plateau.
    const pins: PlanPin[] = [];
    for (const p of pairs) {
      for (const e of [p.a, p.b]) {
        pins.push({
          x: e.start.x,
          z: e.start.z,
          dir: [e.dir.x, e.dir.z],
          stub: stubRect(e.start.x, e.start.z, e.dir.x, e.dir.z),
        });
      }
    }
    const connections = pairs.map((_, i) => [2 * i, 2 * i + 1] as [number, number]);
    let routes: Array<PlanPoint[] | null> = connections.map(() => null);
    let crossed: boolean[] = connections.map(() => false);
    const obstacles = partFootprints();
    const rect = routeRect();
    if (connections.length > 0) {
      const res = planWires({
        rect,
        pins,
        obstacles,
        connections,
        cell: ROUTE_CELL,
        clearance: ROUTE_CLEAR,
        relaxCrossing: true,
      });
      routes = res.routes;
      crossed = res.relaxed;
      lastRevealOk = res.ok;
      lastRevealNulls = routes.filter((r) => r === null).length;
      if (!res.ok)
        console.warn('révélation 3D : câblage à plat incomplet, un fil passera en arcade');
    }
    // Score : longueur totale des fils + pénalité par croisement.
    let totalLength = 0;
    for (const route of routes) {
      if (!route) continue;
      for (let i = 1; i < route.length; i++) {
        totalLength += Math.hypot(route[i]!.x - route[i - 1]!.x, route[i]!.z - route[i - 1]!.z);
      }
    }
    const crossingPenalty = crossed.filter(Boolean).length * 0.5;
    const nullPenalty = routes.filter((r) => r === null).length * 10;
    const score = totalLength + crossingPenalty + nullPenalty;
    return { pairs, pins, routes, crossed, score };
  }

  function buildRevealWires(links: [string, string][]): RevealWire[] {
    // Les fils ne se dessinent jamais sous le bois : si le couvercle est
    // encore posé (et qu'on ne lève pas déjà), il s'efface sans façon.
    if (coverAnim && coverAnim.mode === 'on') clearCoverAnim();
    if (!(coverAnim && coverAnim.mode === 'off')) coverGroup.visible = false;
    // Reconstruction (indice « tout révéler » après une révélation) : on
    // repart de zéro pour ne pas doubner les tubes ni les pinces.
    for (const child of [...revealGroup.children]) {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry.dispose();
      revealGroup.remove(child);
    }
    revealWireMats.clear();

    const WIRE_COLORS = [
      0xd94f4f, // rouge corail
      0x4f7fd9, // bleu
      0x4fd97a, // vert
      0xd9a94f, // orange
      0xa94fd9, // violet
      0x4fd9c9, // turquoise
      0xd94f9a, // rose
      0x8fd94f, // citron vert
    ];
    // 1) routage : on essaie l'orientation courante de la pile, puis — si une
    // pile est présente — on la tourne de 180° et on compare les deux scores.
    // La meilleure orientation est conservée (la pile reste tournée si elle
    // donne un câblage plus court et moins croisé).
    let result = computeRouting(links);
    const batteryGroup = componentGroups.find(
      (g) => (g.userData as { interactive?: { kind?: string } })?.interactive?.kind === 'battery',
    );
    if (batteryGroup && links.length > 0) {
      const savedOk = lastRevealOk;
      const savedNulls = lastRevealNulls;
      batteryGroup.rotation.y += Math.PI;
      scene.updateMatrixWorld(true);
      const flipped = computeRouting(links);
      if (flipped.score < result.score) {
        result = flipped; // on garde la pile tournée
        // lastRevealOk/lastRevealNulls gardent les valeurs du routage flipped
      } else {
        batteryGroup.rotation.y -= Math.PI; // on remet la pile à l'original
        scene.updateMatrixWorld(true);
        lastRevealOk = savedOk;
        lastRevealNulls = savedNulls;
      }
    }
    const { pairs, pins, routes, crossed } = result;
    const obstacles = partFootprints();
    const rect = routeRect();
    // 2) tubes + pinces.
    const built: RevealWire[] = [];
    let arcs = 0;
    pairs.forEach(({ a, b, link }, ci) => {
      const route = routes[ci];
      // Câble « relaxed » : il chevauche des fils déjà posés (repli du
      // routeur), on le pose sur un plan surélevé pour que le croisement se
      // lise comme un fil passant au-dessus (garde > diamètre du câble).
      const y = crossed[ci] ? WIRE_Y + CROSS_LIFT : WIRE_Y;
      const curve = route
        ? flatCurve(a.start, b.start, route, y)
        : (arcs++, arcCurve(a.start, b.start, PLANCHE_TOP + 0.34 + ci * 0.02));
      const mat = new THREE.MeshStandardMaterial({
        color: WIRE_COLORS[ci % WIRE_COLORS.length],
        roughness: 0.75,
        metalness: 0.1,
        emissive: 0xffffff,
        emissiveIntensity: 0,
      });
      // Segments du tube : assez fins pour que chaque coin rayonné soit rond
      // (les tubes révélés font au plus une vingtaine de points de route).
      const segs = Math.min(360, Math.max(96, (route?.length ?? 4) * 12));
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segs, WIRE_R, 10, false), mat);
      tube.renderOrder = 5;
      // Posé mais caché : le tracé s'anime par la portée de tracé (voir
      // `revealWires`). Caché ne veut pas dire absent : la géométrie compte
      // déjà dans la boîte englobante, donc dans le cadrage des photos.
      tube.geometry.setDrawRange(0, 0);
      revealGroup.add(tube);
      addClip(mat, a.cap, a.dir);
      addClip(mat, b.cap, b.dir);
      revealWireMats.set(wireKey(link[0], link[1]), mat);
      built.push({ tube, indices: tube.geometry.index?.count ?? 0, curve });
    });
    lastRevealDbg = {
      cables: built.map((w) => w.curve.getSpacedPoints(28)),
      obstacles,
      arcs,
      pins: pins.map((p) => ({ x: p.x, z: p.z, dx: p.dir[0], dz: p.dir[1] })),
      routeOk: routes.map((r) => r !== null),
      relaxed: crossed,
      rect,
      wood: { ...plancher },
      wireY: WIRE_Y,
      crossLift: CROSS_LIFT,
      wireR: WIRE_R,
    };
    return built;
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

  /**
   * Révélation : le plateau reste posé sur sa table, les câbles se tracent
   * **groupe par groupe** (`revealGroups`) : les fils d'une même dérivation se
   * dessinent ensembles — même départ, même arrivée — puis le groupe suivant
   * part quand le précédent a fini. `onDone` prévient quand tout est tracé :
   * c'est seulement là que la fenêtre de résultat a droit de se poser.
   */
  function revealWires(
    links: [string, string][],
    durationMs = 1500,
    onDone?: () => void,
    startDelayMs = 0,
    components?: ComponentDef[],
  ): void {
    const built = buildRevealWires(links);
    if (built.length === 0) {
      onDone?.();
      return;
    }
    // Groupes simultanés (dérivations ensemble, le reste à la suite). Sans
    // description des pièces, impossible de démêler les étages : tout part
    // ensemble, tracé et finis ensemble.
    let groups = components ? revealGroups(components, links) : [links.map((_, i) => i)];
    if (
      groups.length === 0 ||
      groups.flat().length !== built.length || // fils sautés (borne absente) : repli
      new Set(groups.flat()).size !== built.length
    ) {
      groups = [built.map((_, i) => i)];
    }
    // Couleur par groupe de dérivation : chaque branche jumelle reçoit sa
    // propre teinte pour mieux se représenter visuellement.
    const GROUP_COLORS = [
      0xd94f4f, // rouge corail
      0x4f7fd9, // bleu
      0x4fd97a, // vert
      0xd9a94f, // orange
      0xa94fd9, // violet
      0x4fd9c9, // turquoise
    ];
    groups.forEach((group, gi) => {
      const color = GROUP_COLORS[gi % GROUP_COLORS.length]!;
      for (const i of group) {
        const w = built[i];
        if (w) (w.tube.material as THREE.MeshStandardMaterial).color.setHex(color);
      }
    });
    // Budget global partagé entre groupes, avec un plancher pour que chaque
    // trait reste lisible ; la durée totale peut donc dépasser `durationMs`
    // sur les gros circuits — c'est le tracé qui commande, pas l'horloge.
    const per = durationMs > 0 ? Math.max(280, Math.floor(durationMs / groups.length)) : 0;
    const t0 = performance.now() + startDelayMs;
    const open = () => {
      const t = performance.now() - t0;
      let done = true;
      groups.forEach((group, g) => {
        const k = per > 0 ? Math.min(1, Math.max(0, (t - g * per) / per)) : 1;
        if (k < 1) done = false;
        const s = k * k * (3 - 2 * k); // même portée pour tous les fils du groupe
        for (const i of group) {
          const w = built[i];
          if (w) w.tube.geometry.setDrawRange(0, Math.round(w.indices * s));
        }
      });
      // La boucle principale (tick) est peut-être à l'arrêt (scène au repos) :
      // c'est cette animation qui dessine ses propres images — et qui recadre
      // la caméra à chaque image (les fils qui apparaissent agrandissent la
      // boîte englobante).
      refreshContentBox();
      updateCamera();
      renderer.render(scene, camera);
      if (!done) requestAnimationFrame(open);
      else onDone?.();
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
    if (flyAnim) {
      flyAnim.t += dt;
      stepFly(Math.min(1, flyAnim.t / flyAnim.dur));
      animating = true;
    }
    if (openingAnim) {
      openingAnim.t += dt;
      stepOpening(Math.min(1, openingAnim.t / openingAnim.dur));
      animating = true;
    }
    if (coverAnim) {
      stepCover(dt);
      animating = true;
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

  let dragging: { mode: 'orbit'; x: number; y: number } | { mode: 'pinch'; dist: number } | null =
    null;
  const downPos = { x: 0, y: 0 };
  let moved = false;
  /** Doigts actifs : au-delà d'un seul, l'orbite cède la place au pincement. */
  const touches = new Map<number, { x: number; y: number }>();

  function onPointerDown(e: PointerEvent): void {
    skipDiscovery(); // la main du joueur passe avant la mise en scène
    viewAnim = null; // la main du joueur reprend le dessus
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    renderer.domElement.setPointerCapture(e.pointerId);
    if (touches.size === 2) {
      // Second doigt : on lâche l'orbite et on passe au zoom (pincement).
      const [a, b] = [...touches.values()];
      dragging = { mode: 'pinch', dist: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
      return;
    }
    if (touches.size > 2) return; // un troisième doigt ne doit rien casser
    dragging = { mode: 'orbit', x: e.clientX, y: e.clientY };
    downPos.x = e.clientX;
    downPos.y = e.clientY;
    moved = false;
  }
  function onPointerMove(e: PointerEvent): void {
    if (!dragging) {
      const hit = pick(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit && hit.userData['interactive'] ? 'pointer' : 'default';
      return;
    }
    if (dragging.mode === 'pinch') {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...touches.values()];
      if (!a || !b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (dist > 0 && dragging.dist > 0) {
        const ratio = dist / dragging.dist;
        if (Math.abs(ratio - 1) > 0.004) {
          zoom = Math.max(0.7, Math.min(1.5, zoom * ratio));
          opts.onZoom?.(); // le pincement zoome : même titre que la molette
          updateCamera();
          ensureRunning();
        }
        dragging.dist = dist;
      }
      return;
    }
    const dx = e.clientX - dragging.x;
    const dy = e.clientY - dragging.y;
    if (!moved && Math.abs(e.clientX - downPos.x) + Math.abs(e.clientY - downPos.y) > 6) {
      moved = true;
      opts.onOrbit?.(); // seuil franchi : le joueur a bien tourné la vue
    }
    orbit.theta -= dx * 0.006;
    orbit.phi = Math.max(0.12, Math.min(1.5, orbit.phi - dy * 0.006));
    dragging.x = e.clientX;
    dragging.y = e.clientY;
    updateCamera();
    ensureRunning();
  }
  function onPointerUp(e: PointerEvent): void {
    touches.delete(e.pointerId);
    if (dragging && dragging.mode === 'pinch') {
      // Un doigt levé clôt le pincement ; aucun clic ne doit en sortir.
      dragging = null;
      renderer.domElement.releasePointerCapture(e.pointerId);
      return;
    }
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
  function onPointerCancel(e: PointerEvent): void {
    // Doigt qui glisse hors de la zone, appel entrant… : on range proprement.
    touches.delete(e.pointerId);
    dragging = null;
  }
  function onWheel(e: WheelEvent): void {
    e.preventDefault();
    skipDiscovery();
    viewAnim = null;
    // La molette zoome relativement à la distance de cadrage (qui dépend de
    // la zone libre) : on reste dans des bornes raisonnables quelle que soit
    // la taille de l'écran.
    zoom = Math.max(0.7, Math.min(1.5, zoom * (1 + e.deltaY * 0.0012)));
    opts.onZoom?.(); // le joueur a bien zoomé (même geste que le pincement)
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
  dom.addEventListener('pointercancel', onPointerCancel);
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
      // Photo « souvenir » du niveau réussi : le sujet est le CIRCUIT (pile,
      // lampes, câblage révélé), pas la table — le plateau peut déborder du
      // cadre. Les deux clichés de la modale (câblage caché puis révélé) se
      // cabrent à l'identique : le premier est pris APRÈS que `revealWires`
      // a posé les câbles cachés (portée de tracé 0), et la géométrie des
      // fils compte dans la boîte englobante même invisible.
      const box = new THREE.Box3();
      collectContentBox(box, false);
      box.expandByScalar(0.1); // un peu d'air autour du circuit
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
      orbit.phi = DEFAULT_ORBIT.phi; // l'angle de la vue de jeu, pour les deux clichés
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
    stageDiscovery,
    flyToDiscovery,
    skipDiscovery,
    hasDiscoveryProp: (): boolean => discoveryGroup !== null,
    setOpeningVoid,
    showOpeningVitrine,
    openingBeat,
    hasOpeningWires,
    showOpeningWires,
    closeOpeningWires,
    sealLayout,
    removeCover,
    coverState: (): { visible: boolean; y: number; animating: 'off' | 'on' | null } => ({
      visible: coverGroup.visible,
      y: coverGroup.position.y,
      animating: coverAnim?.mode ?? null,
    }),
    plancherInfo: (): { cx: number; cz: number; hx: number; hz: number } => ({ ...plancher }),
    supportInfo: (): { lift: number; supportTop: number; revealY: number; boardTop: number } => ({
      lift,
      supportTop,
      // Y monde du groupe des câbles révélés (il est enfant du plateau, à
      // altitude locale fixe).
      revealY: lift + revealGroup.position.y,
      // Face haute monde de la planche : le support doit rester SOUS le bois.
      boardTop: lift + PLANCHE_Y0,
    }),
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
      // Empreinte écran réellement occupée par le contenu de la boîte
      // (composants, fils révélés), en fractions de viewport (x vers la droite,
      // y vers le bas) : sert aux tests à vérifier que rien ne dépasse.
      refreshContentBox();
      applyCamera();
      const box = contentBox;
      const v = new THREE.Vector3();
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        v.set(
          i & 1 ? box.max.x : box.min.x,
          i & 2 ? box.max.y : box.min.y,
          i & 4 ? box.max.z : box.min.z,
        );
        v.project(camera);
        x0 = Math.min(x0, v.x);
        x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y);
        y1 = Math.max(y1, v.y);
      }
      return {
        radius: orbit.radius,
        zoom,
        areaW: viewArea.w,
        areaH: viewArea.h,
        aspect: camera.aspect,
        focus: { ...focus },
        bounds: {
          x0: (x0 + 1) / 2,
          x1: (x1 + 1) / 2,
          y0: (1 - y1) / 2,
          y1: (1 - y0) / 2,
        },
      };
    },
    pickInfo(clientX, clientY) {
      const obj = pick(clientX, clientY);
      if (!obj) return null;
      const info = obj.userData['interactive'] as { kind: string; id: string } | undefined;
      if (!info) return null;
      return { kind: info.kind, id: info.id };
    },
    lastReveal() {
      return { ...lastRevealDbg, ok: lastRevealOk, nulls: lastRevealNulls };
    },
    dispose() {
      cancelAnimationFrame(raf);
      if (flyAnim) {
        // Un vol attendant son promise ne doit jamais rester pendu.
        const done = flyAnim.resolve;
        flyAnim = null;
        discoveryActive = false;
        done();
      }
      ro.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerCancel);
      dom.removeEventListener('wheel', onWheel);
      backdrop?.dispose();
      renderer.dispose();
      container.removeChild(dom);
    },
  } as Scene3D;
}
