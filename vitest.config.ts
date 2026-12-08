import { defineConfig } from 'vitest/config';

// Les modules de logique pure (solveur, graphe, validation) se testent sans DOM.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
