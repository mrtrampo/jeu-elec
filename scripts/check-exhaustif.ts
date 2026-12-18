// Contrôle : l'énumération ne propose plus aucun candidat sain inédit face à
// la campagne actuelle (exhaustivité atteinte). Usage après intégration.
import { buildNewLevels } from './gen-levels';
const n = buildNewLevels();
console.log(`candidats restants face à la campagne : ${n.length}`);
for (const nl of n.slice(0, 10)) console.log(`  ${nl.candidate.key} — ${nl.def.title}`);
