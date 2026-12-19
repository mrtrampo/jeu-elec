/**
 * Album de collection : les « premières fois » matérielles de la campagne.
 *
 * Un niveau-jalon est un niveau où le joueur voit pour la première fois une
 * richesse d'inventaire strictement supérieure à tout ce qu'il a rencontré
 * depuis le début : sa 2ᵉ douille, son 1ᵍʳ interrupteur, sa 2ᵉ bifurcation…
 * Ces jalons ne sont jamais écrits à la main : ils sont **calculés depuis la
 * campagne** (fonction pure, testée), donc ils survivent à tout
 * réordonnancement ou renumérotage des niveaux.
 *
 * Les clés collectées sont stables et indépendantes des ids de niveaux
 * (`ampoule-3`, `interrupteur-2`, `derivation-1`) : elles peuvent être
 * persistées dans la progression sans jamais devenir obsolètes.
 *
 * Logique pure : rien ici ne touche le DOM ni Three.js.
 */
import type { LevelDef } from './types';
import { branchCount } from './progression';

/** Famille d'objet collectionnable (détermine l'icône de la carte). */
export type CollectibleFamily = 'ampoule' | 'interrupteur' | 'derivation';

export interface CollectibleMeta {
  /** Nom de la carte, par ex. « 3ᵉ douille ». */
  name: string;
  /** Identifiant du sprite SVG sans préfixe : 'bulb2' | 'switch1' | 'branch'. */
  icon: string;
  /**
   * Index de variante visuelle (ampoules 1-4, interrupteurs 1-3, cyclique
   * au-delà) : la même géométrie 3D dans la boîte que l'icône de la carte —
   * le lien objet acquis ↔ pièce utilisée est immédiat.
   */
  variant: number;
  /** Mot d'accompagnement affiché sous le nom (carte retournée). */
  desc: string;
}

/** Le catalogue visuel connaît quatre bulbes et trois actionneurs. */
const LAMP_VARIANTS = 4;
const SWITCH_VARIANTS = 3;

/** Ordinaux français du catalogue (au-delà : forme « Nᵉ » générique). */
const ORDINAUX = ['', '1ʳᵉ', '2ᵉ', '3ᵉ', '4ᵉ', '5ᵉ', '6ᵉ', '7ᵉ', '8ᵉ', '9ᵉ'];
/** « 1ᵉʳ interrupteur » est masculin ; les autres cartes sont féminines. */
const ORDINAUX_MASC = ['', '1ᵉʳ', '2ᵉ', '3ᵉ', '4ᵉ', '5ᵉ', '6ᵉ', '7ᵉ', '8ᵉ', '9ᵉ'];

const ordinal = (n: number, masc = false): string =>
  (masc ? ORDINAUX_MASC[n] : ORDINAUX[n]) ?? `${n}ᵉ`;

/**
 * Métadonnées d'une clé de collecte (`famille-N`). La table est ouverte :
 * une campagne plus riche (5 douilles ?) produirait des cartes valides.
 */
export function collectibleMeta(key: string): CollectibleMeta {
  const dash = key.lastIndexOf('-');
  const family = key.slice(0, dash) as CollectibleFamily;
  const n = Number(key.slice(dash + 1));
  switch (family) {
    case 'ampoule': {
      // Le catalogue dessine quatre bulbes distincts ; au-delà on recycle.
      const variant = ((n - 1) % LAMP_VARIANTS) + 1;
      return {
        name: `${ordinal(n)} douille`,
        icon: `bulb${variant}`,
        variant,
        desc: `Un circuit a réclamé ${n} ampoules à la fois : la ${ordinal(n)} est à toi.`,
      };
    }
    case 'interrupteur': {
      const variant = ((n - 1) % SWITCH_VARIANTS) + 1;
      return {
        name: `${ordinal(n, true)} interrupteur`,
        icon: `switch${variant}`,
        variant,
        desc: `Un circuit a posé ${n} interrupteur${n > 1 ? 's' : ''} d'affilée : la ${ordinal(n)} commande est à toi.`,
      };
    }
    case 'derivation':
      return {
        name: `${ordinal(n)} bifurcation`,
        icon: 'branch',
        variant: 1,
        desc: `Le courant a trouvé ${n} route${n > 1 ? 's' : ''} de dérivation : le circuit se sépare.`,
      };
  }
}

/** Libellé court pour les messages (fanfare de collecte). */
export function collectibleLabel(key: string): string {
  return collectibleMeta(key).name;
}

const countKind = (level: LevelDef, kind: 'lamp' | 'switch'): number =>
  level.components.filter((c) => c.kind === kind).length;

/**
 * Répartition des jalons : pour chaque niveau (par id), les clés « premières
 * fois » que le joueur récolte **en entrant** dans ce niveau. La richesse
 * acquise ne redescend jamais (un niveau plus simple ne « dé-collecte » rien),
 * et un bond (2 → 4 lampes d'un coup) distribue toutes les cartes sautées.
 *
 * La 1ʳᵉ douille n'est pas une carte : elle est l'équipement de départ du
 * joueur, dès le niveau 1.
 */
export function milestonesByLevel(levels: readonly LevelDef[]): Map<string, string[]> {
  const byLevel = new Map<string, string[]>();
  const max = { lamp: 1, switch: 0, branch: 0 };
  for (const level of levels) {
    const fresh: string[] = [];
    const lamps = countKind(level, 'lamp');
    for (let n = max.lamp + 1; n <= lamps; n++) fresh.push(`ampoule-${n}`);
    max.lamp = Math.max(max.lamp, lamps);
    const switches = countKind(level, 'switch');
    for (let n = max.switch + 1; n <= switches; n++) fresh.push(`interrupteur-${n}`);
    max.switch = Math.max(max.switch, switches);
    const branches = branchCount(level);
    for (let n = max.branch + 1; n <= branches; n++) fresh.push(`derivation-${n}`);
    max.branch = Math.max(max.branch, branches);
    byLevel.set(level.id, fresh);
  }
  return byLevel;
}

/** Toutes les clés distribuables par une campagne, dans son ordre de récolte. */
export function collectibleCatalog(levels: readonly LevelDef[]): string[] {
  const keys: string[] = [];
  for (const fresh of milestonesByLevel(levels).values()) keys.push(...fresh);
  return keys;
}
