// Garantit la cohérence des données du tutoriel avec la campagne : chaque page
// est liée à un niveau existant, l'ordre des pages suit l'ordre de la
// campagne, et les notions attendues sont bien pourvues par les niveaux attendus
// (tête didactique + premier court-circuit au milieu).
import { describe, expect, it } from 'vitest';
import { TUTORIAL_PAGES } from '../src/tutorial/pages';
import { LEVELS } from '../src/levels';
import { detectStrategies } from '../src/game/progression';

const levelIndex = (id: string): number => LEVELS.findIndex((l) => l.id === id);

describe('données du tutoriel', () => {
  it('ids de pages uniques et contenu complet', () => {
    const ids = TUTORIAL_PAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of TUTORIAL_PAGES) {
      expect(p.notion.length, p.id).toBeGreaterThan(0);
      expect(p.paragraphs.length, p.id).toBeGreaterThanOrEqual(2);
      expect(p.paragraphs.every((t) => t.length > 20), p.id).toBe(true);
      expect(p.figure.svg.startsWith('<svg'), p.id).toBe(true);
      expect(p.figure.caption.length, p.id).toBeGreaterThan(10);
      if (p.alt) {
        expect(p.alt.figure.svg.startsWith('<svg'), p.id).toBe(true);
        expect(p.alt.figure.caption.length, p.id).toBeGreaterThan(10);
        expect(p.alt.view3d.caption.length, p.id).toBeGreaterThan(10);
      }
    }
  });

  it('chaque page est liée à un niveau existant', () => {
    for (const p of TUTORIAL_PAGES) {
      expect(levelIndex(p.levelId), `page ${p.id} → ${p.levelId}`).toBeGreaterThanOrEqual(0);
    }
  });

  it('l’ordre des pages suit l’ordre de la campagne', () => {
    const idx = TUTORIAL_PAGES.map((p) => levelIndex(p.levelId));
    for (let i = 1; i < idx.length; i++) {
      expect(idx[i]!, `page ${TUTORIAL_PAGES[i]!.id}`).toBeGreaterThanOrEqual(idx[i - 1]!);
    }
  });

  it('la tête didactique couvre les cinq premières notions dès les premiers niveaux', () => {
    const byPage = new Map(TUTORIAL_PAGES.map((p) => [p.id, p.levelId]));
    // Niveau 1 : circuit + schéma normé, pile, ampoule.
    expect(['l1', 'l1', 'l1']).toEqual([byPage.get('circuit'), byPage.get('pile'), byPage.get('lampe')]);
    // Puis série (n°2), dérivation (n°3), interrupteur (n°4).
    expect(byPage.get('serie')).toBe('l2');
    expect(byPage.get('derivation')).toBe('l3');
    expect(byPage.get('interrupteur')).toBe('l4');
  });

  it('le court-circuit est pourvu par le premier niveau qui en contient', () => {
    // Le tutoriel du court-circuit doit arriver avec le PREMIER niveau dont la
    // simulation révèle un court-circuit de pile — jamais avant, jamais après.
    const firstCc = LEVELS.find((l) => detectStrategies(l).shortCircuit)!;
    const cc = TUTORIAL_PAGES.find((p) => p.id === 'court-circuit')!;
    expect(cc.levelId).toBe(firstCc.id);
    expect(firstCc.id).toBe('l23');
    expect(levelIndex('l23')).toBe(22); // rang 23/46 : en milieu de campagne
  });

  it('les vues 3D sont déclarées avec des références valides', () => {
    // La spec est consommée par tutorial/view3d.ts : un indice de pièce ou de
    // borne hors plage exploserait à l'ouverture de la page, sans test utile.
    // Les variantes « autre représentation » sont déclarées pareillement.
    for (const p of TUTORIAL_PAGES) {
      for (const v of [p.view3d, ...(p.alt ? [p.alt.view3d] : [])]) {
        expect(v.parts.length, p.id).toBeGreaterThanOrEqual(1);
        expect(v.caption.length, p.id).toBeGreaterThan(10);
        const kinds = v.parts.map((x) => x.kind);
        expect(kinds, p.id).toContain(p.id === 'lampe' ? 'lamp' : p.id === 'pile' ? 'battery' : 'battery');
        for (const link of v.links) {
          for (const end of [link.a, link.b]) {
            expect(end[0], `${p.id} lien → pièce ${end[0]}`).toBeGreaterThanOrEqual(0);
            expect(end[0], `${p.id} lien → pièce ${end[0]}`).toBeLessThan(v.parts.length);
            expect([0, 1], p.id).toContain(end[1]); // deux bornes par pièce
          }
        }
        if (v.toggle !== undefined) {
          expect(v.parts[v.toggle]!.kind, p.id).toBe('switch');
          expect(kinds, p.id).toContain('lamp'); // l'animation n'a de sens qu'avec une lampe à éteindre
        }
        if (v.heat) expect(kinds, p.id).toContain('battery');
        if (v.links.some((l) => l.danger)) expect(v.heat, p.id).toBe(true);
      }
    }
  });

  it('les pièces des vues 3D sont assez espacées pour le câblage à plat', () => {
    // Le routeur planaire (game/wireplan.ts) fait passer les câbles entre
    // les pièces : si deux pièces étaient trop proches, leurs zones de
    // sécurité fusionneraient et plus aucun chemin ne serait trouvable.
    for (const p of TUTORIAL_PAGES) {
      for (const v of [p.view3d, ...(p.alt ? [p.alt.view3d] : [])]) {
        for (let i = 0; i < v.parts.length; i++) {
          for (let j = i + 1; j < v.parts.length; j++) {
            const d = Math.hypot(v.parts[i]!.x - v.parts[j]!.x, v.parts[i]!.z - v.parts[j]!.z);
            expect(d, `${p.id} pièces ${i}/${j} trop proches`).toBeGreaterThanOrEqual(0.6);
          }
        }
      }
    }
  });

  it('la dérivation propose les deux formes du même circuit', () => {
    // Leçon demandée : une dérivation peut se câbler en deux boucles
    // séparées comme en échelle ; la page doit porter les deux présentations
    // (schéma + maquette 3D de chaque), prêtes à basculer ensemble.
    const d = TUTORIAL_PAGES.find((p) => p.id === 'derivation')!;
    expect(d.alt, 'page dérivation sans variante').toBeDefined();
    expect(d.alt!.figure.svg, 'schéma de la variante').toContain('<svg');
    expect(d.alt!.view3d.parts.length).toBe(3); // pile + 2 lampes, comme la forme principale
    // Même multigraphe sous les deux formes : chaque lampe raccordée aux deux
    // bornes de la pile (4 fils), quelle que soit la présentation.
    for (const v of [d.view3d, d.alt!.view3d]) {
      expect(v.links.length).toBe(4);
    }
  });
});
