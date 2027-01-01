// Garantit la cohérence des données du tutoriel avec la campagne : chaque page
// est liée à un niveau existant, l'ordre des pages suit l'ordre de la
// campagne, et les notions attendues sont bien pourvues par les niveaux attendus
// (tête didactique en tête de campagne, premier court-circuit au rang 37,
// détournement seulement derrière lui).
import { describe, expect, it } from 'vitest';
import { TUTORIAL_PAGES, type Tutorial3DView } from '../src/tutorial/pages';
import { LEVELS } from '../src/levels';
import { ID_MIGRATION } from '../src/levels/migration';
import { detectStrategies } from '../src/game/progression';

const levelIndex = (id: string): number => LEVELS.findIndex((l) => l.id === id);

describe('données du tutoriel', () => {
  it('ids de pages uniques et contenu complet', () => {
    const ids = TUTORIAL_PAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of TUTORIAL_PAGES) {
      expect(p.notion.length, p.id).toBeGreaterThan(0);
      expect(p.paragraphs.length, p.id).toBeGreaterThanOrEqual(2);
      expect(
        p.paragraphs.every((t) => t.length > 20),
        p.id,
      ).toBe(true);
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
    expect(['l1', 'l1', 'l1']).toEqual([
      byPage.get('circuit'),
      byPage.get('pile'),
      byPage.get('lampe'),
    ]);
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
    // L'ancien « Le premier danger » (l23 sur 46 niveaux) reste le premier
    // niveau à court-circuit après le renumérotage exhaustif et le tri par
    // score : rang 37 sur 788, immédiatement suivi du premier détournement
    // (calibrée dans les poids par `shuntSubtle`, plus de réparation après
    // tri — voir le test d'adjacence ci-dessous).
    expect(firstCc.id).toBe(ID_MIGRATION['l23']);
    expect(levelIndex(firstCc.id)).toBeGreaterThanOrEqual(36);
  });

  it('la lampe court-circuitée n’arrive qu’après le vrai court-circuit', () => {
    // Règle didactique calibrée dans les poids (surbonus « détournement
    // subtil », src/game/progression.ts) : le « détournement » (une lampe
    // court-circuitée, stratégie shunt) suppose la notion de danger vue —
    // aucun niveau shunt ne doit être joué avant le premier court-circuit de
    // pile, et la page dédiée est pourvue par le premier d'entre eux.
    const firstCcIdx = LEVELS.findIndex((l) => detectStrategies(l).shortCircuit);
    const firstShuntIdx = LEVELS.findIndex((l) => detectStrategies(l).shunt);
    expect(firstShuntIdx).toBe(firstCcIdx + 1); // adjacents : la succession est le tri canonique lui-même
    const page = TUTORIAL_PAGES.find((p) => p.id === 'lampe-court-circuitee')!;
    expect(page.levelId).toBe(LEVELS[firstShuntIdx]!.id);
    const fournisseur = detectStrategies(LEVELS[firstShuntIdx]!);
    expect(fournisseur.shortCircuit, 'le pourvoyeur doit montrer le détournement seul').toBe(false);
    // La page vient immédiatement après celle du court-circuit de pile.
    const ccIdx = TUTORIAL_PAGES.findIndex((p) => p.id === 'court-circuit');
    expect(TUTORIAL_PAGES.findIndex((p) => p.id === 'lampe-court-circuitee')).toBe(ccIdx + 1);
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
        expect(kinds, p.id).toContain(
          p.id === 'lampe' ? 'lamp' : p.id === 'pile' ? 'battery' : 'battery',
        );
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
        if (v.heat) {
          // Une pile qui rougit suppose un pont rouge à travers elle : la
          // chaleur d'une vue « danger » se manifeste toujours par des fils
          // « danger » (l'incandescence les suit dans le rendu).
          expect(kinds, p.id).toContain('battery');
          expect(
            v.links.some((l) => l.danger),
            p.id,
          ).toBe(true);
        }
        // L'inverse n'est PAS vrai : un fil « danger » sans chaleur désigne un
        // court-circuit partiel (une lampe détournée, pile saine) — la nuance
        // enseignée par la page « lampe-court-circuitee ».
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

  it('la dérivation colore chaque boucle d’une teinte unique', () => {
    // Lisibilité demandée : les deux fils d’une même boucle de dérivation
    // portent la même teinte, et les deux boucles des teintes distinctes —
    // le joueur démêle les boucles d’un coup d’œil.
    const d = TUTORIAL_PAGES.find((p) => p.id === 'derivation')!;
    for (const v of [d.view3d, d.alt!.view3d]) {
      for (const l of v.links) expect(l.color, 'fil sans couleur').toBeDefined();
      const colors = new Set(v.links.map((l) => l.color));
      expect(colors.size).toBe(2); // deux boucles, deux couleurs
      for (const c of colors) expect(v.links.filter((l) => l.color === c).length).toBe(2);
    }
    // Forme « boucles » : une couleur par lampe (les deux fils qui partent
    // de la même lampe), et les deux lampes de couleurs distinctes.
    const byLamp = [1, 2].map((lamp) => {
      const cs = new Set(
        d.view3d.links.filter((l) => l.a[0] === lamp || l.b[0] === lamp).map((l) => l.color),
      );
      expect(cs.size, `lampe ${lamp} câblée en plusieurs couleurs`).toBe(1);
      return [...cs][0];
    });
    expect(byLamp[0]).not.toBe(byLamp[1]);
    // Forme « échelle » : pile → lampe A → pile d’un côté, lampe A → lampe B
    // → lampe A de l’autre — soit les deux fils branchés sur la pile d’une
    // part, les deux fils branchés sur la lampe B de l’autre.
    const endColor = (v: Tutorial3DView, part: number) => {
      const cs = new Set(
        v.links.filter((l) => l.a[0] === part || l.b[0] === part).map((l) => l.color),
      );
      expect(cs.size, `pièce ${part} câblée en plusieurs couleurs`).toBe(1);
      return [...cs][0];
    };
    expect(endColor(d.alt!.view3d, 0)).not.toBe(endColor(d.alt!.view3d, 2));
  });

  it('la forme « boucles » pose la pile entre les deux fils (pivotée de −90°)', () => {
    // Le schéma CEI montre une pile verticale entre les rails du haut et du
    // bas ; la maquette 3D doit la miroiter : broches nord/sud, soit une
    // rotation de −90° autour de Y (borne « + » au nord).
    const d = TUTORIAL_PAGES.find((p) => p.id === 'derivation')!;
    expect(d.view3d.parts[0]!.kind).toBe('battery');
    expect(d.view3d.parts[0]!.rotY).toBeCloseTo(-Math.PI / 2);
  });
});
