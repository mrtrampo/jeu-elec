import { describe, expect, it } from 'vitest';
import {
  coverHole,
  plancherFor,
  screwSpots,
  trayHole,
  type PlacedPart,
} from '../src/game/planche';
import level01 from '../src/levels/l1.json';
import level36 from '../src/levels/l36.json';
import type { LevelDef } from '../src/game/types';

/** Les pièces d'un niveau, posées comme les pose `main.ts` (componentPos). */
function placed(level: unknown): PlacedPart[] {
  const comps = (level as LevelDef).components;
  const counts: Record<string, number> = {};
  for (const c of comps) counts[c.kind] = (counts[c.kind] ?? 0) + 1;
  const seen: Record<string, number> = {};
  return comps.map((c) => {
    const i = seen[c.kind] ?? 0;
    seen[c.kind] = i + 1;
    const spread = (step: number): number => {
      const s = counts[c.kind] > 1 ? Math.min(step, 1.6 / (counts[c.kind] - 1)) : step;
      return (i - (counts[c.kind] - 1) / 2) * s;
    };
    const pos =
      c.kind === 'battery'
        ? [-0.55, -0.34]
        : c.kind === 'switch'
          ? [spread(0.68), 0.34]
          : [spread(0.56), 0.02];
    return { kind: c.kind, x: pos[0], z: pos[1], rotDeg: 0 };
  });
}

const box = (p: PlacedPart) => {
  const f = p.kind === 'battery' ? { x: 0.35, z: 0.12 } : p.kind === 'switch' ? { x: 0.245, z: 0.095 } : { x: 0.145, z: 0.105 };
  const turned = (Math.round(p.rotDeg / 90) % 2) !== 0;
  const hx = turned ? f.z : f.x;
  const hz = turned ? f.x : f.z;
  return { x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz };
};

describe('planche ajustée au circuit', () => {
  it('level-01 (une pile, une lampe) : la planche habille le circuit, pas l\'ancien plateau', () => {
    const parts = placed(level01);
    const p = plancherFor(parts);
    // Étroite : elle épouse la pile et la lampe (+ marge), bien loin du
    // vieux plateau fixe de 1,9 × 1,15.
    expect(2 * p.hx).toBeLessThan(1.6);
    expect(2 * p.hz).toBeLessThan(1.0);
    // Chaque pièce est entièrement sur le bois, avec la marge réglementaire.
    for (const part of parts) {
      const b = box(part);
      expect(p.cx - p.hx).toBeLessThanOrEqual(b.x0 - 0.119);
      expect(p.cx + p.hx).toBeGreaterThanOrEqual(b.x1 + 0.119);
      expect(p.cz - p.hz).toBeLessThanOrEqual(b.z0 - 0.119);
      expect(p.cz + p.hz).toBeGreaterThanOrEqual(b.z1 + 0.119);
    }
  });

  it('level-36 (quatre lampes, deux interrupteurs) : tout tient, rien ne flotte', () => {
    const parts = placed(level36);
    const p = plancherFor(parts);
    for (const part of parts) {
      const b = box(part);
      expect(p.cx - p.hx).toBeLessThanOrEqual(b.x0);
      expect(p.cx + p.hx).toBeGreaterThanOrEqual(b.x1);
      expect(p.cz - p.hz).toBeLessThanOrEqual(b.z0);
      expect(p.cz + p.hz).toBeGreaterThanOrEqual(b.z1);
    }
    // Agrandie au plus de l'étalement réel des broches : la vieille planche
    // fixe laissait flotter dans le vide les broches des lampes du bord.
    expect(p.hx).toBeLessThanOrEqual(0.95 + 0.12);
    expect(p.hz).toBeLessThanOrEqual(0.575 + 0.02);
  });

  it('garde une taille de repos quand le circuit est tout petit', () => {
    const tiny = plancherFor([{ kind: 'lamp', x: 0, z: 0, rotDeg: 0 }]);
    expect(2 * tiny.hx).toBeGreaterThanOrEqual(0.9);
    expect(2 * tiny.hz).toBeGreaterThanOrEqual(0.7);
    expect(plancherFor([])).toEqual({ cx: 0, cz: 0, hx: 0.5, hz: 0.36 });
  });
});

describe('trous du couvercle', () => {
  it('la douille traverse et les deux bornes passent dans la raquette', () => {
    const hole = coverHole({ kind: 'lamp', x: 0.25, z: 0.02, rotDeg: 0 });
    if (hole.kind !== 'rect') throw new Error('raquette attendue rect');
    // Collier r 0,062 + bornes à ±0,1 dont le chapeau (r ≈ 0,025) dépasse.
    expect(hole.hx).toBeGreaterThanOrEqual(0.1 + 0.025);
    expect(hole.hz).toBeGreaterThanOrEqual(0.062);
    // Tournée d'un quart de tour : la raquette tourne avec la lampe.
    const t = coverHole({ kind: 'lamp', x: 0, z: 0, rotDeg: 90 });
    if (t.kind !== 'rect') throw new Error('raquette attendue rect');
    expect(t.hx).toBeLessThan(t.hz);
  });

  it('la pile passe au large et ses bornes restent libres', () => {
    const hole = coverHole({ kind: 'battery', x: -0.55, z: -0.34, rotDeg: 0 });
    if (hole.kind !== 'rect') throw new Error('trou de pile attendu rect');
    // Vases r 0,062 à x ±0,17, bornes et cosses à ±0,33.
    expect(hole.hx).toBeGreaterThanOrEqual(0.33 + 0.015);
    expect(hole.hz).toBeGreaterThanOrEqual(0.062);
  });

  it("la fente de l'interrupteur passe pots, planche et lame", () => {
    const hole = coverHole({ kind: 'switch', x: 0.34, z: 0.34, rotDeg: 0 });
    if (hole.kind !== 'rect') throw new Error('fente attendue rect');
    // Pots céramique à ±0,15 (r 0,08) et planche du couteau : ±0,235.
    expect(hole.cx - hole.hx).toBeLessThanOrEqual(0.34 - 0.235);
    expect(hole.cx + hole.hx).toBeGreaterThanOrEqual(0.34 + 0.235);
    expect(hole.hz).toBeGreaterThanOrEqual(0.08);
  });

  it("les fentes suivent la rotation de la pièce (pivot du balai à l'ouest)", () => {
    const ouest = coverHole({ kind: 'switch', x: 0, z: 0, rotDeg: 180 });
    const est = coverHole({ kind: 'switch', x: 0, z: 0, rotDeg: 0 });
    if (ouest.kind !== 'rect' || est.kind !== 'rect') throw new Error('rect attendu');
    // À 180°, le balai de la lame pointe vers -x : la fente est symétrique.
    expect(ouest.cx).toBeCloseTo(-est.cx);
  });

  it('les évidements de la planche épousent les pièces (douille traversante)', () => {
    const douille = trayHole({ kind: 'lamp', x: 0, z: 0, rotDeg: 0 });
    expect(douille).toEqual({ kind: 'circle', cx: 0, cz: 0, r: 0.072 });
    const pile = trayHole({ kind: 'battery', x: 0, z: 0, rotDeg: 90 });
    if (pile.kind !== 'rect') throw new Error('rect attendu');
    // Tournée d\'un quart de tour : le trou tourne avec elle.
    expect(pile.hx).toBeLessThan(pile.hz);
  });
});

describe('vis de laiton', () => {
  it('deux vis aux coins en diagonale, toujours sur le bois', () => {
    const p = plancherFor(placed(level01));
    const spots = screwSpots(p);
    expect(spots).toHaveLength(2);
    for (const s of spots) {
      expect(s.x).toBeGreaterThan(p.cx - p.hx);
      expect(s.x).toBeLessThan(p.cx + p.hx);
      expect(s.z).toBeGreaterThan(p.cz - p.hz);
      expect(s.z).toBeLessThan(p.cz + p.hz);
    }
    // Diagonale : les deux vis ne partagent ni le même x ni le même z.
    expect(spots[0]!.x).not.toBeCloseTo(spots[1]!.x);
    expect(spots[0]!.z).not.toBeCloseTo(spots[1]!.z);
  });
});
