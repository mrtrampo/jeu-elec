// Liste rapide : id, inventaire, titre, consigne. Lancement : npx vite-node scripts/list-levels.ts
import { LEVELS } from '../src/levels';

for (const l of LEVELS) {
  const lamps = l.components.filter((c) => c.kind === 'lamp').length;
  const sw = l.components.filter((c) => c.kind === 'switch').length;
  const sockets = l.components.filter((c) => c.kind === 'socket').length;
  console.log(
    `${l.id.padEnd(4)} ${lamps}L ${sw}S${sockets ? ` ${sockets}X` : ''}  ${l.title.padEnd(28)} | ${l.prompt.slice(0, 100)}`,
  );
}
