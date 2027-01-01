import { describe, expect, it } from 'vitest';
import { solveLinear } from '../src/game/solver';
import { reduceSeries } from '../src/game/graph';
import type { NetGraph } from '../src/game/graph';

describe('robustesse du solveur', () => {
  it('solveLinear : matrice singulière lève une erreur explicite', () => {
    // Matrice avec une ligne de zéros → pivot nul.
    const A = [
      [1, 0],
      [0, 0],
    ];
    const y = [1, 0];
    expect(() => solveLinear(A, y)).toThrow('Matrice singulière');
  });

  it('solveLinear : matrice inversible résout correctement', () => {
    const A = [
      [2, 0],
      [0, 4],
    ];
    const y = [4, 8];
    const x = solveLinear(A, y);
    expect(x[0]).toBeCloseTo(2);
    expect(x[1]).toBeCloseTo(2);
  });

  it('solveLinear : pivot partiel gère les matrices non diagonales', () => {
    // Nécessite un échange de lignes pour éviter un pivot nul.
    const A = [
      [0, 1],
      [1, 0],
    ];
    const y = [3, 5];
    const x = solveLinear(A, y);
    expect(x[0]).toBeCloseTo(5);
    expect(x[1]).toBeCloseTo(3);
  });
});

describe('robustesse de reduceSeries', () => {
  it('nœud de degré 2 avec arêtes parallèles : ne crée pas de boucle', () => {
    // Deux arêtes parallèles entre les mêmes nœuds, connectées à un nœud
    // de degré 2. La réduction ne doit pas produire d'arête auto-référente.
    const g: NetGraph = {
      nodeCount: 4,
      edges: [
        { u: 0, v: 1, kind: 'lamp' },
        { u: 0, v: 1, kind: 'lamp' }, // parallèle
        { u: 1, v: 2, kind: 'wire' },
        { u: 2, v: 3, kind: 'wire' },
      ],
      batteryNodes: [0, 3],
    };
    const reduced = reduceSeries(g);
    // Aucune arête ne doit être une self-loop (u === v).
    for (const e of reduced.edges) {
      expect(e.u).not.toBe(e.v);
    }
  });

  it('nœud de degré 2 normal : fusionne les deux arêtes', () => {
    const g: NetGraph = {
      nodeCount: 3,
      edges: [
        { u: 0, v: 1, kind: 'lamp' },
        { u: 1, v: 2, kind: 'switch' },
      ],
      batteryNodes: [0, 2],
    };
    const reduced = reduceSeries(g);
    // Le nœud 1 (degré 2) est supprimé, les deux arêtes fusionnent.
    expect(reduced.edges.length).toBe(1);
    expect(reduced.edges[0]!.kind).toBe('lamp+switch');
  });

  it('nœud de degré 3 : n’est pas réduit', () => {
    const g: NetGraph = {
      nodeCount: 4,
      edges: [
        { u: 0, v: 1, kind: 'lamp' },
        { u: 1, v: 2, kind: 'wire' },
        { u: 1, v: 3, kind: 'wire' },
      ],
      batteryNodes: [0, 2],
    };
    const reduced = reduceSeries(g);
    // Le nœud 1 a degré 3 : il reste.
    expect(reduced.edges.length).toBe(3);
  });
});
