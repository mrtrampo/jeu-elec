import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import type { LevelDef } from '../src/game/types';
import { collectibleCatalog, collectibleMeta, milestonesByLevel } from '../src/game/collection';

/** Chaîne série pile → interrupteurs → lampes → pile. */
function seriesLevel(id: string, lamps: number, switches: number): LevelDef {
  const components: LevelDef['components'] = [{ id: 'P', kind: 'battery', terms: ['pos', 'neg'] }];
  for (let i = 1; i <= switches; i++) components.push({ id: `I${i}`, kind: 'switch', terms: ['a', 'b'] });
  for (let i = 1; i <= lamps; i++) components.push({ id: `L${i}`, kind: 'lamp', terms: ['a', 'b'] });
  const links: [string, string][] = [];
  let prev = 'P.pos';
  for (const c of components.slice(1)) {
    links.push([prev, `${c.id}.a`]);
    prev = `${c.id}.b`;
  }
  links.push([prev, 'P.neg']);
  return { id, title: id, prompt: '', components, links, hints: [] };
}

/** n lampes toutes en parallèle sur la pile : n−1 branches de dérivation. */
function parallelLevel(id: string, lamps: number): LevelDef {
  const components: LevelDef['components'] = [{ id: 'P', kind: 'battery', terms: ['pos', 'neg'] }];
  const links: [string, string][] = [];
  for (let i = 1; i <= lamps; i++) {
    components.push({ id: `L${i}`, kind: 'lamp', terms: ['a', 'b'] });
    links.push(['P.pos', `L${i}.a`], ['P.neg', `L${i}.b`]);
  }
  return { id, title: id, prompt: '', components, links, hints: [] };
}

const by = (levels: LevelDef[], id: string): string[] => milestonesByLevel(levels).get(id)!;

describe('milestonesByLevel (campagne canonique)', () => {
  const dist = milestonesByLevel(LEVELS);
  const rank = (id: string): number => LEVELS.findIndex((l) => l.id === id) + 1;
  const levelWith = (key: string): string => LEVELS.find((l) => dist.get(l.id)!.includes(key))!.id;

  it('place les jalons matériels aux niveaux attendus', () => {
    expect(levelWith('ampoule-2')).toBe('l2'); // rang 2
    expect(levelWith('derivation-1')).toBe('l3');
    expect(levelWith('interrupteur-1')).toBe('l4');
    expect(levelWith('ampoule-3')).toBe('l6');
    expect(levelWith('interrupteur-2')).toBe('l12');
    expect(levelWith('derivation-2')).toBe('l16');
    expect(levelWith('ampoule-4')).toBe('l20');
    expect(levelWith('interrupteur-3')).toBe('l82');
  });

  it('ne distribue aucune carte au premier niveau (1ʳᵉ douille = équipement de départ)', () => {
    expect(dist.get(LEVELS[0]!.id)).toEqual([]);
    expect([...dist.values()].flat()).not.toContain('ampoule-1');
  });

  it('chaque clé est distribuée exactement une fois', () => {
    const all = [...dist.values()].flat();
    expect(new Set(all).size).toBe(all.length);
  });

  it('une carte exige que le niveau possède réellement la richesse', () => {
    const KIND: Record<string, 'lamp' | 'switch'> = { ampoule: 'lamp', interrupteur: 'switch' };
    for (const level of LEVELS) {
      for (const key of dist.get(level.id)!) {
        const dash = key.lastIndexOf('-');
        const family = key.slice(0, dash);
        const n = Number(key.slice(dash + 1));
        const kind = KIND[family];
        if (!kind) continue; // derivation-* : branches, vérifiées par les rangs ci-dessus
        const count = level.components.filter((c) => c.kind === kind).length;
        expect(count, `${key} distribué hors d'un niveau à ${n} ${kind}s`).toBeGreaterThanOrEqual(n);
      }
    }
  });

  it('la collecte se poursuit loin derrière les douilles : bifurcations 3, 4 et 5', () => {
    expect(rank(levelWith('derivation-3'))).toBeGreaterThan(rank('l20'));
    expect(rank(levelWith('derivation-5'))).toBeGreaterThan(500);
  });

  it('le catalogue suit l’ordre de récolte (rang strictement croissant)', () => {
    const ranks = collectibleCatalog(LEVELS).map((k) => rank(levelWith(k)));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });
});

describe('milestonesByLevel (règles générales)', () => {
  it('un bond d’inventaire distribue toutes les cartes sautées', () => {
    const levels = [seriesLevel('a', 1, 0), seriesLevel('b', 4, 0)];
    expect(by(levels, 'b')).toEqual(['ampoule-2', 'ampoule-3', 'ampoule-4']);
  });

  it('un niveau plus simple que le maximum atteint ne dé-collecte rien', () => {
    const levels = [seriesLevel('a', 4, 2), seriesLevel('b', 1, 0), seriesLevel('c', 4, 2)];
    expect(by(levels, 'a')).toEqual([
      'ampoule-2',
      'ampoule-3',
      'ampoule-4',
      'interrupteur-1',
      'interrupteur-2',
    ]);
    expect(by(levels, 'b')).toEqual([]);
    expect(by(levels, 'c')).toEqual([]);
  });

  it('les branches de dérivation s’ajoutent route par route (n lampes parallèles = n−1)', () => {
    const levels = [parallelLevel('p1', 2), parallelLevel('p2', 3), parallelLevel('p3', 5)];
    expect(by(levels, 'p1')).toEqual(['ampoule-2', 'derivation-1']);
    expect(by(levels, 'p2')).toEqual(['ampoule-3', 'derivation-2']);
    expect(by(levels, 'p3')).toEqual(['ampoule-4', 'ampoule-5', 'derivation-3', 'derivation-4']);
  });
});

describe('collectibleMeta', () => {
  it('nomme les cartes avec l’ordinal qui convient au genre', () => {
    expect(collectibleMeta('ampoule-3').name).toBe('3ᵉ douille');
    expect(collectibleMeta('interrupteur-1').name).toBe('1ᵉʳ interrupteur');
    expect(collectibleMeta('derivation-2').name).toBe('2ᵉ bifurcation');
  });
  it('donne à chaque carte son icône variante (ampoules 1-4, interrupteurs 1-3, cyclique)', () => {
    expect(collectibleMeta('ampoule-1').icon).toBe('bulb1');
    expect(collectibleMeta('ampoule-2').icon).toBe('bulb2');
    expect(collectibleMeta('ampoule-4').icon).toBe('bulb4');
    expect(collectibleMeta('ampoule-5').icon).toBe('bulb1');
    expect(collectibleMeta('interrupteur-1').icon).toBe('switch1');
    expect(collectibleMeta('interrupteur-3').icon).toBe('switch3');
    expect(collectibleMeta('interrupteur-4').icon).toBe('switch1');
    expect(collectibleMeta('derivation-1').icon).toBe('branch');
  });
  it('accorde les descriptions au singulier (1 interrupteur, 1 route)', () => {
    expect(collectibleMeta('interrupteur-1').desc).toContain('1 interrupteur ');
    expect(collectibleMeta('interrupteur-2').desc).toContain('2 interrupteurs');
    expect(collectibleMeta('derivation-1').desc).toContain('1 route ');
    expect(collectibleMeta('derivation-2').desc).toContain('2 routes');
  });
});
