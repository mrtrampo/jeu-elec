// Tests du routeur planaire (game/wireplan.ts) : scénarios synthétiques
// de base + contrôle que le câblage des maquettes du tutoriel — y compris les
// variantes « autre représentation » — se pose à plat sans jamais traverser
// une pièce ni croiser un autre câble.
import { describe, expect, it } from 'vitest';
import { planWires } from '../src/game/wireplan';
import type { PlanPin, PlanPoint, PlanRect } from '../src/game/wireplan';
import { TUTORIAL_PAGES } from '../src/tutorial/pages';
import type { Tutorial3DPart, Tutorial3DView } from '../src/tutorial/pages';

// --- géométrie de base -------------------------------------------------------

function distToRect(x: number, z: number, r: PlanRect): number {
  const dx = Math.max(r.x0 - x, 0, x - r.x1);
  const dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
}

function inflate(r: PlanRect, m: number): PlanRect {
  return { x0: r.x0 - m, z0: r.z0 - m, x1: r.x1 + m, z1: r.z1 + m };
}

/** Échantillonne la polyligne tous les ~step. */
function sample(pts: PlanPoint[], step = 0.02): PlanPoint[] {
  const out: PlanPoint[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k++) {
      out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

/** Intersection stricte de deux segments (les touches aux extrémités comptent). */
function crossSeg(p1: PlanPoint, p2: PlanPoint, p3: PlanPoint, p4: PlanPoint): boolean {
  const orient = (a: PlanPoint, b: PlanPoint, c: PlanPoint): number =>
    (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  const o1 = orient(p1, p2, p3);
  const o2 = orient(p1, p2, p4);
  const o3 = orient(p3, p4, p1);
  const o4 = orient(p3, p4, p2);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function routesCross(a: PlanPoint[], b: PlanPoint[]): boolean {
  for (let i = 0; i < a.length - 1; i++) {
    for (let j = 0; j < b.length - 1; j++) {
      if (crossSeg(a[i]!, a[i + 1]!, b[j]!, b[j + 1]!)) return true;
    }
  }
  return false;
}

// --- scénarios synthétiques ----------------------------------------------------

describe('routeur planaire (scénarios)', () => {
  it('relie en ligne droite quand le corridor est libre', () => {
    const res = planWires({
      rect: { x0: -1.5, z0: -0.8, x1: 1.5, z1: 0.8 },
      obstacles: [
        { x0: -1.4, z0: -0.25, x1: -0.8, z1: 0.25 },
        { x0: 0.8, z0: -0.25, x1: 1.4, z1: 0.25 },
      ],
      pins: [
        { x: -0.75, z: 0, dir: [1, 0] },
        { x: 0.75, z: 0, dir: [-1, 0] },
      ],
      connections: [[0, 1]],
    });
    expect(res.ok).toBe(true);
    const route = res.routes[0]!;
    expect(route).not.toBeNull();
    for (const p of sample(route)) expect(Math.abs(p.z), `déviation en ${p.x}`).toBeLessThan(0.12);
  });

  it('contourne un obstacle planté entre les deux bornes', () => {
    const obstacle: PlanRect = { x0: -0.25, z0: -0.3, x1: 0.25, z1: 0.3 };
    const res = planWires({
      rect: { x0: -1.6, z0: -1.0, x1: 1.6, z1: 1.0 },
      obstacles: [obstacle],
      pins: [
        { x: -0.8, z: 0, dir: [1, 0] },
        { x: 0.8, z: 0, dir: [-1, 0] },
      ],
      connections: [[0, 1]],
    });
    expect(res.ok).toBe(true);
    const route = res.routes[0]!;
    // Le tracé passe au large de l'obstacle…
    for (const p of sample(route)) expect(distToRect(p.x, p.z, obstacle)).toBeGreaterThan(0.004);
    // …et il quitte bien la ligne directe.
    let maxZ = 0;
    for (const p of route) maxZ = Math.max(maxZ, Math.abs(p.z));
    expect(maxZ).toBeGreaterThan(0.3);
  });

  it('deux câbles parallèles restent séparés', () => {
    const res = planWires({
      rect: { x0: -1.6, z0: -1.2, x1: 1.6, z1: 1.2 },
      obstacles: [
        { x0: -1.3, z0: -0.15, x1: -0.8, z1: 0.15 },
        { x0: 0.8, z0: -0.15, x1: 1.3, z1: 0.15 },
      ],
      pins: [
        { x: -0.75, z: 0.02, dir: [1, 0] },
        { x: 0.75, z: 0.02, dir: [-1, 0] },
        { x: -0.75, z: -0.02, dir: [1, 0] },
        { x: 0.75, z: -0.02, dir: [-1, 0] },
      ],
      connections: [
        [0, 1],
        [2, 3],
      ],
    });
    expect(res.ok).toBe(true);
    const [r1, r2] = res.routes as [PlanPoint[], PlanPoint[]];
    // Aucun point d'une ligne à moins de 3 cm de l'autre ligne.
    for (const a of sample(r1!, 0.01)) {
      for (const b of sample(r2!, 0.01)) {
        expect(
          Math.hypot(a.x - b.x, a.z - b.z),
          ` (${a.x},${a.z}) vs (${b.x},${b.z})`,
        ).toBeGreaterThan(0.03);
      }
    }
  });

  it('échoue proprement quand une borne est ensevelie', () => {
    const res = planWires({
      rect: { x0: -1, z0: -1, x1: 1, z1: 1 },
      obstacles: [{ x0: -0.9, z0: -0.9, x1: 0.9, z1: 0.9 }],
      pins: [
        { x: 0, z: 0, dir: [1, 0] },
        { x: 0.5, z: 0, dir: [-1, 0] },
      ],
      connections: [[0, 1]],
    });
    expect(res.ok).toBe(false);
    expect(res.routes[0]).toBeNull();
  });
});

// --- câblage des maquettes du tutoriel ----------------------------------------

/**
 * Reproduit (approximation fidèle) les empreintes et ancres de bornes des
 * modèles de game/models.ts, pour router les pages sans Three.js ni DOM.
 * [demi-emprise x, demi-emprise z, abcisses locales des deux ancres].
 */
const KIND_GEOM: Record<string, [number, number, number]> = {
  battery: [0.38, 0.13, 0.41],
  lamp: [0.14, 0.1, 0.2],
  switch: [0.26, 0.08, 0.31],
};

function partRect(p: Tutorial3DPart): PlanRect {
  const [hx, hz] = KIND_GEOM[p.kind]!;
  const c = Math.cos(p.rotY ?? 0);
  const s = Math.sin(p.rotY ?? 0);
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const [lx, lz] of [
    [hx, hz],
    [hx, -hz],
    [-hx, hz],
    [-hx, -hz],
  ] as const) {
    // Rotation de Three.js autour de Y : (x, z) → (x·cos + z·sin, −x·sin + z·cos).
    const wx = p.x + lx * c + lz * s;
    const wz = p.z - lx * s + lz * c;
    x0 = Math.min(x0, wx);
    z0 = Math.min(z0, wz);
    x1 = Math.max(x1, wx);
    z1 = Math.max(z1, wz);
  }
  return inflate({ x0, z0, x1, z1 }, 0.015); // même marge que view3d.ts
}

/**
 * Distance à la pièce réelle (rectangle orienté), non à sa boîte alignée :
 * un câble peut frôler la boîte vide d'une pièce pivotée, jamais la pièce.
 */
function obbDist(x: number, z: number, p: Tutorial3DPart): number {
  const [hx, hz] = KIND_GEOM[p.kind]!;
  const c = Math.cos(p.rotY ?? 0);
  const s = Math.sin(p.rotY ?? 0);
  const dx = x - p.x;
  const dz = z - p.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return distToRect(lx, lz, { x0: -hx, z0: -hz, x1: hx, z1: hz });
}

function pinFor(parts: Tutorial3DPart[], partIdx: number, termIdx: number): PlanPin {
  const p = parts[partIdx]!;
  const a = KIND_GEOM[p.kind]![2]!;
  const lx = termIdx === 0 ? -a : a;
  const c = Math.cos(p.rotY ?? 0);
  const s = Math.sin(p.rotY ?? 0);
  const dir: [number, number] = [termIdx === 0 ? -c : c, termIdx === 0 ? s : -s];
  const px = p.x + lx * c;
  const pz = p.z - lx * s;
  // Couloir de sortie : mêmes cotes que stubRect() dans view3d.ts.
  const bx = px + dir[0] * 0.52;
  const bz = pz + dir[1] * 0.52;
  const ax = px - dir[0] * 0.03;
  const az = pz - dir[1] * 0.03;
  const stub = {
    x0: Math.min(ax, bx) - 0.08,
    z0: Math.min(az, bz) - 0.08,
    x1: Math.max(ax, bx) + 0.08,
    z1: Math.max(az, bz) + 0.08,
  };
  return { x: px, z: pz, dir, stub };
}

describe('câblage planaire des maquettes du tutoriel', () => {
  const pages = TUTORIAL_PAGES.filter((p) => p.view3d.links.length > 0);
  it('toutes les pages câblées sont testées', () => {
    expect(pages.length).toBe(8); // objectif n'est pas câblé ; circuit, scène 3D, schéma, série, dérivation, interrupteur, court-circuit, lampe-court-circuitee
  });
  for (const p of pages) {
    const views: Array<{ label: string; v: Tutorial3DView }> = [{ label: p.id, v: p.view3d }];
    if (p.alt) views.push({ label: `${p.id} (autre représentation)`, v: p.alt.view3d });
    for (const { label, v: view } of views) {
      it(`${label} : routage possible, sans traversée ni croisement`, () => {
        const v = view;
        const obstacles = v.parts.map(partRect);
        const pins: PlanPin[] = [];
        for (const link of v.links) {
          pins.push(pinFor(v.parts, link.a[0], link.a[1]), pinFor(v.parts, link.b[0], link.b[1]));
        }
        const x0 = Math.min(...obstacles.map((o) => o.x0));
        const z0 = Math.min(...obstacles.map((o) => o.z0));
        const x1 = Math.max(...obstacles.map((o) => o.x1));
        const z1 = Math.max(...obstacles.map((o) => o.z1));
        const m = 0.42;
        const res = planWires({
          rect: { x0: x0 - m, z0: z0 - m, x1: x1 + m, z1: z1 + m },
          obstacles,
          pins,
          connections: v.links.map((_, i) => [2 * i, 2 * i + 1] as [number, number]),
          cell: 0.03, // même grille que view3d.ts
        });
        expect(res.ok, `${label} : routage incomplet`).toBe(true);
        const routes = res.routes as PlanPoint[][];
        // Aucun câble ne traverse une pièce (forme réelle orientée, pas boîte
        // alignée : frôler la boîte vide d'une pièce pivotée est permis).
        routes.forEach((route, ri) => {
          for (const pt of sample(route)) {
            for (const part of v.parts) {
              expect(obbDist(pt.x, pt.z, part), `${label} fil ${ri}`).toBeGreaterThanOrEqual(0);
            }
          }
        });
        // Les câbles ne se croisent pas entre eux.
        for (let i = 0; i < routes.length; i++) {
          for (let j = i + 1; j < routes.length; j++) {
            expect(routesCross(routes[i]!, routes[j]!), `${label} fils ${i}/${j} croisés`).toBe(
              false,
            );
          }
        }
      });
    }
  }
});
