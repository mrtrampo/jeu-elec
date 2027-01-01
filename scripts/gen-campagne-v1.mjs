// Générateur des niveaux l5 → l44 (difficulté croissante).
// Exécution : node scripts/gen-campagne-v1.mjs — régénère src/levels/l*.json et index.ts.
// Chaque niveau = une pile + interrupteurs/lampes reliés par « links » (le câblage
// caché EST la solution). Pédagogie : série → dérivation → mixes → courts-circuits.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const B = { id: 'B1', kind: 'battery', terms: ['pos', 'neg'] };
const sw = (id, initialClosed = false) => ({
  id,
  kind: 'switch',
  terms: ['a', 'b'],
  initialClosed,
});
const LBL = ['A', 'B', 'C', 'D'];
const lamp = (id) => ({ id: `L${id}`, kind: 'lamp', label: id, terms: ['a', 'b'] });

// --- constructeurs de liens ---------------------------------------------------
// chaîne série depuis une borne : [liens, sortie]
function chain(from, items) {
  const links = [];
  let prev = from;
  for (const it of items) {
    links.push([prev, `${it}.a`]);
    prev = `${it}.b`;
  }
  return [links, prev];
}
// boucle unique : pile → éléments en série → pile
function series(items) {
  const [links, out] = chain('B1.pos', items);
  links.push([out, 'B1.neg']);
  return links;
}
// têtes en série puis branches en parallèle (chaque branche = chaîne série)
function network(heads, branches) {
  const [links, x] = chain('B1.pos', heads);
  for (const br of branches) {
    links.push([x, `${br[0]}.a`]);
    let p = `${br[0]}.b`;
    for (const it of br.slice(1)) {
      links.push([p, `${it}.a`]);
      p = `${it}.b`;
    }
    links.push([p, 'B1.neg']);
  }
  return links;
}
// deux groupes parallèles reliés en série ; mid = interrupteur « au milieu » optionnel
function pairs(gA, gB, mid) {
  const links = [];
  for (const it of gA) links.push(['B1.pos', `${it}.a`]);
  const m = `${gA[0]}.b`;
  for (const it of gA.slice(1)) links.push([`${it}.b`, m]);
  let z = m;
  if (mid) {
    links.push([m, `${mid}.a`]);
    z = `${mid}.b`;
  }
  for (const it of gB) links.push([z, `${it}.a`]);
  const y = `${gB[0]}.b`;
  for (const it of gB.slice(1)) links.push([`${it}.b`, y]);
  links.push([y, 'B1.neg']);
  return links;
}
// --- définitions ----------------------------------------------------------------
// { id, title, prompt, hints[3], sw: nombres/interrupteurs, lamps:lettres, links, closed?:{S1:true} }
const H3 = (a, b, c) => [{ text: a }, { text: b, reveal: 'wire' }, { text: c, reveal: 'all' }];

const SPECS = [
  // ---------- palier 1 : une seule boucle (série) ----------
  {
    id: 'l5',
    title: 'La lampe éternelle',
    prompt:
      'Dans cette boîte, aucun interrupteur… et pourtant la lampe est allumée en permanence. Trouve et dessine le schéma de ce circuit tout simple.',
    sw: 0,
    lamps: ['A'],
    links: series(['LA']),
    hints: H3(
      "Pas besoin d'appuyer quoi que ce soit : le courant sort de la pile, traverse la lampe, puis revient à la pile par un seul chemin.",
      'Une boucle fermée suffit : un fil entre une borne de la pile et la lampe. Voici ce fil.',
      'Câblage révélé : la pile reliée directement à la lampe, en une seule boucle fermée. C’est le circuit le plus simple qui existe.',
    ),
  },
  {
    id: 'l6',
    title: 'Trois en chaîne',
    prompt:
      'Appuie sur l’interrupteur : les TROIS lampes s’allument, mais bien faiblement. Dévisse n’importe quelle ampoule : toutes s’éteignent. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C'],
    links: series(['S1', 'LA', 'LB', 'LC']),
    hints: H3(
      'Dévisse une ampoule : les deux autres s’éteignent. Le courant n’a qu’un seul chemin qui traverse les trois lampes l’une après l’autre.',
      'Pile, interrupteur et les trois lampes sont sur la même boucle, bout à bout. Voici un premier fil.',
      'Câblage révélé : pile → interrupteur → A → B → C → pile. En série, le courant traverse tout le monde et chaque lampe reçoit moins : elles sont faibles.',
    ),
  },
  {
    id: 'l7',
    title: 'Double sécurité',
    prompt:
      'Deux lampes et deux interrupteurs ! Les lampes ne brillent (faiblement) que si les DEUX interrupteurs sont fermés. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B'],
    links: series(['S1', 'S2', 'LA', 'LB']),
    hints: H3(
      'Un seul interrupteur fermé : rien. Les deux fermés : les deux lampes s’allument faiblement. Dévisse une lampe : l’autre s’éteint.',
      'Tout est sur une seule boucle : les deux interrupteurs et les deux lampes, bout à bout. Voici un premier fil.',
      'Câblage révélé : une grande boucle en série. Un seul interrupteur ouvert suffit à tout couper, et les deux lampes se partagent le courant.',
    ),
  },
  {
    id: 'l8',
    title: 'Triple verrou',
    prompt:
      'Cette lampe rechigne à s’allumer : il faut fermer les TROIS interrupteurs pour la faire briller. Ouvre-en un seul : elle s’éteint. Trace le schéma.',
    sw: 3,
    lamps: ['A'],
    links: series(['S1', 'S2', 'S3', 'LA']),
    hints: H3(
      'Teste les combinaisons : la lampe brille seulement quand les trois verrous sont fermés. Un chemin unique, trois portes.',
      'Les trois interrupteurs sont en série avec la lampe : chacun est un verrou sur le même chemin. Voici un premier fil.',
      'Câblage révélé : pile → trois interrupteurs en série → lampe → pile. En série, l’ordre des interrupteurs ne change rien au fonctionnement.',
    ),
  },

  // ---------- palier 2 : premières dérivations ----------
  {
    id: 'l9',
    title: 'Deux routes indépendantes',
    prompt:
      'Deux lampes brillent à pleine lumière. Dévisse-en une : l’autre continue d’éclairer aussi fort. Trace le schéma du circuit caché.',
    sw: 0,
    lamps: ['A', 'B'],
    links: network([], [['LA'], ['LB']]),
    hints: H3(
      'Dévisse A : B reste à pleine lumière, et inversement. Chacune reçoit le courant complet de la pile.',
      'Le courant se sépare en deux routes parallèles entre les mêmes deux points. Voici un premier fil.',
      'Câblage révélé : les deux lampes sont en dérivation entre les bornes de la pile. Chacune possède sa propre boucle.',
    ),
  },
  {
    id: 'l10',
    title: 'Un interrupteur, une lampe',
    prompt:
      'Un seul interrupteur dans cette boîte… et il n’éteint qu’UNE des deux lampes : l’autre reste allumée en permanence. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B'],
    links: network([], [['LA', 'S1'], ['LB']]),
    hints: H3(
      'L’interrupteur n’éteint que la lampe A. Pour commander une seule lampe, il doit se trouver sur SON chemin, pas sur le chemin commun.',
      'A et B sont en dérivation, et l’interrupteur est en série uniquement dans la branche de A. Voici un premier fil.',
      'Câblage révélé : deux branches parallèles ; l’interrupteur est dans la branche de A, donc seul A lui obéit. B est reliée directement à la pile.',
    ),
  },
  {
    id: 'l11',
    title: 'Commandes séparées',
    prompt:
      'Deux interrupteurs, deux lampes : chaque interrupteur commande SA lampe, sans jamais toucher l’autre. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B'],
    links: network(
      [],
      [
        ['LA', 'S1'],
        ['LB', 'S2'],
      ],
    ),
    hints: H3(
      'S1 fermé : seule A. S2 fermé : seule B. Les deux fermés : les deux brillent à pleine lumière. Deux montages identiques côte à côte.',
      'Chaque lampe possède sa branche ET son interrupteur dans cette même branche. Voici un premier fil.',
      'Câblage révélé : deux branches en dérivation, chacune avec sa lampe et son interrupteur en série.',
    ),
  },
  {
    id: 'l12',
    title: 'Le triplett',
    prompt:
      'Trois lampes brillent à pleine lumière. Dévisse-en une : les deux autres continuent. Trace le schéma.',
    sw: 0,
    lamps: ['A', 'B', 'C'],
    links: network([], [['LA'], ['LB'], ['LC']]),
    hints: H3(
      'Encore plus d’indépendance : dévisse une à une les trois ampoules, les autres ne bronchent pas.',
      'Trois routes séparées entre les deux bornes de la pile : trois branches en dérivation. Voici un premier fil.',
      'Câblage révélé : trois branches parallèles. C’est le montage des lampes de la maison : indépendantes et à pleine tension.',
    ),
  },
  {
    id: 'l13',
    title: 'L’interrupteur général',
    prompt:
      'Un seul interrupteur commande les TROIS lampes à la fois ; fermées, elles brillent toutes à pleine lumière. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C'],
    links: network(['S1'], [['LA'], ['LB'], ['LC']]),
    hints: H3(
      'L’interrupteur est général : il coupe tout. Il se trouve donc sur le chemin COMMUN, avant la séparation des branches.',
      'S1 en série sur la boucle principale, près de la pile, puis trois branches parallèles. Voici un premier fil.',
      'Câblage révélé : les trois lampes en dérivation, l’interrupteur sur le chemin principal. Comme le disjoncteur d’une maison.',
    ),
  },

  // ---------- palier 3 : même inventaire, montages différents ----------
  {
    id: 'l14',
    title: 'Deux fois une',
    prompt:
      'Trois lampes : A et B forment un tandem qui brille faiblement, C brille fortement toute seule. Dévisse A : B s’éteint, mais C continue à pleine lumière. Trace le schéma.',
    sw: 0,
    lamps: ['A', 'B', 'C'],
    links: network([], [['LA', 'LB'], ['LC']]),
    hints: H3(
      'Deux groupes indépendants : le tandem A-B (faible, car il se partage la tension) et C toute seule (forte).',
      'Une branche contient deux lampes en série, l’autre branche une seule lampe ; les deux branches sont en dérivation. Voici un premier fil.',
      'Câblage révélé : (A en série B) en dérivation avec C. Le tandem se partage la tension : chacun est plus faible que C toute seule.',
    ),
  },
  {
    id: 'l15',
    title: 'Chef et adjointe',
    prompt:
      'S1 commande tout le monde. En se fermant, il révèle deux mondes : le tandem A-B, faible, et C toute seule, brillante. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C'],
    links: network(['S1'], [['LA', 'LB'], ['LC']]),
    hints: H3(
      'S1 fermé : les trois lampes s’allument, mais pas pareil ! Le tandem A-B est nettement plus faible que C, qui se partage la tension avec personne.',
      'S1 est sur le chemin principal ; après lui, deux branches : A en série avec B, et C toute seule. Voici un premier fil.',
      'Câblage révélé : S1 général, puis dérivation (A en série B) ∥ C. Le tandem se partage la tension, C l’a pour elle seule.',
    ),
  },
  {
    id: 'l16',
    title: 'La lampe de tête',
    prompt:
      'Les trois lampes n’ont pas la même force : A est la plus brillante, B et C sont faibles mais indépendantes. Trace le schéma.',
    sw: 0,
    lamps: ['A', 'B', 'C'],
    links: network(['LA'], [['LB'], ['LC']]),
    hints: H3(
      'Dévisse B : C reste allumée mais leur intensité à toutes change. Tout le courant de la pile passe par A avant de se séparer entre B et C.',
      'A est sur le chemin principal, en série ; ensuite le courant se sépare entre B et C en dérivation. Voici un premier fil.',
      'Câblage révélé : A en série avant la dérivation de B et C. A reçoit tout le courant du circuit : elle brille plus que ses deux sœurs.',
    ),
  },
  {
    id: 'l17',
    title: 'La sentinelle',
    prompt:
      'Un interrupteur et trois lampes : S1 commande tout. Quand il est fermé, A brille fortement pendant que B et C restent faibles. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C'],
    links: network(['S1', 'LA'], [['LB'], ['LC']]),
    hints: H3(
      'S1 fermé, compare les lampes : A est nettement plus brillante que B et C, qui sont faibles mais indépendantes.',
      'S1 ET A sont tous les deux sur le chemin commun, puis vient la séparation entre B et C. Voici un premier fil.',
      'Câblage révélé : pile → S1 → A, puis B et C en dérivation, puis retour à la pile.',
    ),
  },
  {
    id: 'l18',
    title: 'Général et spécialiste',
    prompt:
      'S1 commande tout le monde. S2 ne commande que A. B, elle, brille dès que S1 est fermé, sans bouton à elle. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B'],
    links: network(['S1'], [['LA', 'S2'], ['LB']]),
    hints: H3(
      'S1 fermé seul : B allumée, A éteinte. S2 ajoute alors A. S2 seul, sans S1 : rien du tout.',
      'S1 est général ; après lui deux branches : A avec son interrupteur S2, et B sans interrupteur. Voici un premier fil.',
      'Câblage révélé : S1 sur le chemin principal, puis dérivation (A + S2) ∥ (B seule).',
    ),
  },

  // ---------- palier 4 : la commande ----------
  {
    id: 'l19',
    title: 'La planche de trois',
    prompt:
      'Trois lampes, trois interrupteurs : chaque interrupteur commande sa lampe, parfaitement indépendamment des autres. Trace le schéma.',
    sw: 3,
    lamps: ['A', 'B', 'C'],
    links: network(
      [],
      [
        ['LA', 'S1'],
        ['LB', 'S2'],
        ['LC', 'S3'],
      ],
    ),
    hints: H3(
      'Chaque interrupteur n’allume qu’une lampe, jamais les voisines. Trois montages complets et séparés.',
      'Trois branches en dérivation, chacune avec SA lampe et SON interrupteur en série. Voici un premier fil.',
      'Câblage révélé : trois branches parallèles (A+S1) ∥ (B+S2) ∥ (C+S3). Comme trois lampes de chevet avec leurs boutons.',
    ),
  },
  {
    id: 'l20',
    title: 'Le tandem à deux clés',
    prompt:
      'La lampe C brille en permanence. Pour allumer le tandem A-B, il faut fermer les DEUX interrupteurs — un seul ne suffit pas. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C'],
    links: network([], [['LA', 'LB', 'S1', 'S2'], ['LC']]),
    hints: H3(
      'Deux groupes séparés : C, libre, toujours allumée ; et un tandem A-B dont les deux interrupteurs sont sur le même chemin — les deux clés verrouillent la même porte.',
      'Deux branches en dérivation : dans la première, A, B, S1 et S2 tous en série ; dans la seconde, C toute seule. Voici un premier fil.',
      'Câblage révélé : (A + B + S1 + S2 en série) en dérivation avec C. En série, l’ordre n’a pas d’importance : les deux boutons commandent le tandem.',
    ),
  },
  {
    id: 'l21',
    title: 'Étage et bureau',
    prompt:
      'S1 commande tout. Le tandem A-B s’allume toujours ensemble, faiblement ; C, toute seule, s’allume fortement mais seulement avec S2. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C'],
    links: network(
      ['S1'],
      [
        ['LA', 'LB'],
        ['LC', 'S2'],
      ],
    ),
    hints: H3(
      'S1 fermé seul : le tandem A-B, faible. S2 ajoute C à pleine lumière. S2 ne peut rien sans S1.',
      'S1 sur le chemin principal, puis deux branches : A en série avec B, et C en série avec S2. Voici un premier fil.',
      'Câblage révélé : S1 général, puis dérivation (A + B) ∥ (C + S2). Le tandem se partage la tension : plus faible que C seule.',
    ),
  },
  {
    id: 'l22',
    title: 'Une libre, deux commandées',
    prompt:
      'Trois lampes : C est toujours allumée ; A et B s’allument séparément, chacune avec son interrupteur. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C'],
    links: network([], [['LA', 'S1'], ['LB', 'S2'], ['LC']]),
    hints: H3(
      'Repère la lampe sauvage : C ne s’éteint jamais. A et B ont chacune leur bouton, sans se gêner.',
      'Trois branches en dérivation : (A + S1), (B + S2) et C toute seule. Voici un premier fil.',
      'Câblage révélé : dérivation triple — deux branches commandées par leur interrupteur, une branche libre.',
    ),
  },
  {
    id: 'l23',
    title: 'La veilleuse',
    prompt:
      'Deux lampes sont allumées en permanence ; la troisième s’allume avec un interrupteur. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C'],
    links: network([], [['LA', 'S1'], ['LB'], ['LC']]),
    hints: H3(
      'B et C ne s’éteignent jamais : chacune sur sa branche directe. A seule possède un bouton.',
      'Trois branches en dérivation, mais une seule contient un interrupteur, en série avec SA lampe. Voici un premier fil.',
      'Câblage révélé : (A + S1) ∥ B ∥ C. L’interrupteur ne commande que sa lampe.',
    ),
  },

  // ---------- palier 5 : quatre lampes ----------
  {
    id: 'l24',
    title: 'Le quatuor',
    prompt: 'Quatre lampes à pleine lumière, indépendantes les unes des autres. Trace le schéma.',
    sw: 0,
    lamps: ['A', 'B', 'C', 'D'],
    links: network([], [['LA'], ['LB'], ['LC'], ['LD']]),
    hints: H3(
      'Toujours des dérivations : quatre branches parallèles, chaque lampe reçoit la tension complète.',
      'Quatre routes séparées entre les deux bornes de la pile. Voici un premier fil.',
      'Câblage révélé : quatre branches en dérivation. Beaucoup de lampes, mais toujours le même principe.',
    ),
  },
  {
    id: 'l25',
    title: 'Quatuor commandé',
    prompt:
      'Un interrupteur général et quatre lampes qui brillent à pleine lumière quand il est fermé. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C', 'D'],
    links: network(['S1'], [['LA'], ['LB'], ['LC'], ['LD']]),
    hints: H3(
      'Le même quatuor que le niveau précédent, mais avec un chef : l’interrupteur est avant la séparation des branches.',
      'S1 sur le chemin principal, puis quatre branches parallèles. Voici un premier fil.',
      'Câblage révélé : S1 en série sur la boucle principale, quatre lampes en dérivation.',
    ),
  },
  {
    id: 'l26',
    title: 'Deux paires',
    prompt:
      'Quatre lampes, deux groupes de deux. Elles brillent toutes d’une même luminosité moyenne — ni pleine, ni très faible. Dévisse A : les autres restent allumées mais changent d’intensité. Trace le schéma.',
    sw: 0,
    lamps: ['A', 'B', 'C', 'D'],
    links: pairs(['LA', 'LB'], ['LC', 'LD']),
    hints: H3(
      'Tout le courant traverse le groupe 1 PUIS le groupe 2 ; dans chaque groupe il se partage entre deux lampes. Résultat : du moyen partout.',
      'Deux paires en dérivation, reliées en série l’une à l’autre. Voici un premier fil.',
      'Câblage révélé : (A ∥ B) en série avec (C ∥ D). Chaque lampe reçoit la moitié du courant principal : luminosité moyenne.',
    ),
  },
  {
    id: 'l27',
    title: 'Deux duos',
    prompt:
      'Deux tandems de lampes. Dévisse une ampoule : sa partenaire s’éteint avec elle, mais l’autre tandem continue. Trace le schéma.',
    sw: 0,
    lamps: ['A', 'B', 'C', 'D'],
    links: network(
      [],
      [
        ['LA', 'LB'],
        ['LC', 'LD'],
      ],
    ),
    hints: H3(
      'Dévisse A : B s’éteint (même branche), mais C et D restent allumées. Deux groupes série, les groupes en parallèle.',
      'Chaque branche contient deux lampes en série ; les deux branches sont en dérivation. Voici un premier fil.',
      'Câblage révélé : (A en série B) en dérivation avec (C en série D). Chaque tandem se partage la tension : il est faible.',
    ),
  },
  {
    id: 'l28',
    title: 'Le chef d’orchestre',
    prompt: 'Un interrupteur général commande deux tandems de lampes. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C', 'D'],
    links: network(
      ['S1'],
      [
        ['LA', 'LB'],
        ['LC', 'LD'],
      ],
    ),
    hints: H3(
      'S1 fermé : deux tandems faibles s’allument. Un tandem démonté (ampoule dévissée), l’autre continue de briller.',
      'S1 d’abord sur le chemin principal, puis la séparation en deux branches-série. Voici un premier fil.',
      'Câblage révélé : S1 général, puis (A en série B) ∥ (C en série D).',
    ),
  },

  // ---------- palier 6 : nichés, à observer de près ----------
  {
    id: 'l29',
    title: 'La branche dans la branche',
    prompt:
      'Dévisse A : tout le monde s’éteint. Dévisse C : D s’éteint, mais B continue. Dévisse B : C et D restent allumées, plus faibles. Trace le schéma.',
    sw: 0,
    lamps: ['A', 'B', 'C', 'D'],
    links: network(['LA'], [['LB'], ['LC', 'LD']]),
    hints: H3(
      'A est la patronne : tout le courant passe par elle. Puis le courant choisit entre B toute seule et le tandem C-D.',
      'Après A, une dérivation : une branche pour B, une branche pour le tandem C en série D. Voici un premier fil.',
      'Câblage révélé : A en série, puis B en parallèle avec (C en série D). Un montage en poupées russes.',
    ),
  },
  {
    id: 'l30',
    title: 'La pyramide',
    prompt:
      'S1 commande tout. Quand il est fermé, A est nettement plus brillante, pendant que B, C et D restent faibles. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C', 'D'],
    links: network(['S1', 'LA'], [['LB'], ['LC'], ['LD']]),
    hints: H3(
      'Tout le courant traverse S1 puis A avant de se séparer en trois branches faibles.',
      'S1 et A sur le chemin principal, puis trois branches : B, C et D en parallèle. Voici un premier fil.',
      'Câblage révélé : pile → S1 → A, puis dérivation triple B ∥ C ∥ D. A reçoit tout le courant : elle brille plus fort.',
    ),
  },
  {
    id: 'l31',
    title: 'Poste de contrôle',
    prompt:
      'S1 commande les QUATRE lampes… mais il ne touche à aucune pile ni à aucune lampe : il se trouve ENTRE les deux groupes de lampes. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C', 'D'],
    links: pairs(['LA', 'LB'], ['LC', 'LD'], 'S1'),
    hints: H3(
      'S1 ouvert : rien ne brille. Il est donc sur le chemin UNIQUE que tout le courant parcourt entre le groupe 1 et le groupe 2.',
      'Groupe 1 : A ∥ B. Groupe 2 : C ∥ D. S1 relie les deux groupes, en série au milieu du couloir. Voici un premier fil.',
      'Câblage révélé : (A ∥ B) — S1 — (C ∥ D). Un interrupteur en série peut se placer n’importe où sur le chemin principal : ici, au centre.',
    ),
  },
  {
    id: 'l32',
    title: 'Le labyrinthe',
    prompt:
      'A brille en permanence, comme le tandem C-D. B, elle, attend son interrupteur. Dévisse A : plus rien ne brille. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C', 'D'],
    links: network(
      ['LA'],
      [
        ['LB', 'S1'],
        ['LC', 'LD'],
      ],
    ),
    hints: H3(
      'Deux branches après A : le tandem C-D, et B avec son interrupteur S1. A domine : tout le courant passe par elle.',
      'A en série, puis dérivation : (B + S1) d’un côté, (C en série D) de l’autre. Voici un premier fil.',
      'Câblage révélé : A — [ (B + S1) ∥ (C + D) ]. La poupée russe, avec un interrupteur dans une branche.',
    ),
  },
  {
    id: 'l33',
    title: 'Le grand tableau',
    prompt:
      'Quatre lampes, trois interrupteurs : trois sont commandées séparément, une est libre comme l’air. Trace le schéma.',
    sw: 3,
    lamps: ['A', 'B', 'C', 'D'],
    links: network([], [['LA', 'S1'], ['LB', 'S2'], ['LC', 'S3'], ['LD']]),
    hints: H3(
      'Quatre branches en parallèle ; l’une d’elles n’a pas d’interrupteur : c’est la lampe toujours allumée.',
      'Quatre branches dérivées : (A + S1), (B + S2), (C + S3) et D toute seule. Voici un premier fil.',
      'Câblage révélé : quatre branches parallèles, dont trois commandées par leur propre interrupteur.',
    ),
  },

  // ---------- palier 7 : le court-circuit ----------
  {
    id: 'l34',
    title: 'Le danger',
    prompt:
      'La lampe est allumée : S1 est fermé. Mais S2 relie DIRECTEMENT les deux bornes de la pile par un fil. Ouvre et ferme S2 avec précaution, observe le voyant d’alerte… puis trace le schéma.',
    sw: 2,
    lamps: ['A'],
    closed: { S1: true },
    links: [...series(['S1', 'LA']), ['S2.a', 'B1.pos'], ['S2.b', 'B1.neg']],
    hints: H3(
      'Ferme S2 une seconde : la lampe s’éteint et l’alerte de court-circuit s’allume. Le courant choisit le chemin sans résistance — c’est dangereux et interdit.',
      'Deux boucles indépendantes : la normale (pile — S1 — lampe) et le fil de secours maudit : S2 tout seul, relié aux deux bornes de la pile. Voici un premier fil.',
      'Câblage révélé : la boucle pile-S1-lampe, et S2 « en court-circuit » directement sur la pile. Ne fais jamais ça avec une vraie pile !',
    ),
  },
  {
    id: 'l35',
    title: 'Cache-cache',
    prompt:
      'Étrange : fermer l’interrupteur ÉTEINT la lampe B… et A se met à briller beaucoup plus fort. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B'],
    links: network(['LA'], [['LB'], ['S1']]),
    hints: H3(
      'L’interrupteur est « à côté » de B : le courant peut l’éviter. Une lampe court-circuitée n’est pas détruite — elle n’est simplement plus traversée.',
      'A est sur le chemin principal ; ensuite B et S1 sont en parallèle. Fermer S1 crée un détour sans résistance. Voici un premier fil.',
      'Câblage révélé : A en série, puis B ∥ S1. Fermé, S1 court-circuite B : tout le courant passe par lui, A brille davantage.',
    ),
  },
  {
    id: 'l36',
    title: 'L’autoroute',
    prompt:
      'Ferme l’interrupteur : B et C s’éteignent d’un coup, et A devient très brillante. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C'],
    links: network(['LA'], [['LB'], ['LC'], ['S1']]),
    hints: H3(
      'L’interrupteur offre à tout le courant une autoroute qui évite à la fois B et C.',
      'Après A, trois branches parallèles : B, C… et un simple fil commandé par S1. Voici un premier fil.',
      'Câblage révélé : A en série, puis B ∥ C ∥ S1. Fermé, S1 court-circuite les deux lampes à la fois.',
    ),
  },
  {
    id: 'l37',
    title: 'Le détour',
    prompt:
      'Fermer l’interrupteur éteint B, tandis que A et C brillent davantage. Trace le schéma.',
    sw: 1,
    lamps: ['A', 'B', 'C'],
    links: [...series(['LA', 'LB', 'LC']), ['S1.a', 'LB.a'], ['S1.b', 'LB.b']],
    hints: H3(
      'Les trois lampes sont sur le même chemin — mais l’interrupteur forme un pont au-dessus de B : fermé, le courant l’emprunte et évite B.',
      'A, B, C en série sur la boucle ; et S1 monté en parallèle SUR B uniquement, comme un pont qui l’enjambe. Voici un premier fil.',
      'Câblage révélé : A — B — C en série, avec S1 en parallèle sur B. Fermé, il court-circuite B : elle s’éteint, et A et C reçoivent un courant plus fort.',
    ),
  },
  {
    id: 'l38',
    title: 'Deux ponts',
    prompt:
      'Deux interrupteurs indépendants : l’un éteint B, l’autre éteint C — chacun rend les autres plus fortes. Fermés ensemble, il ne reste que A, à pleine puissance. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C'],
    links: [
      ...series(['LA', 'LB', 'LC']),
      ['S1.a', 'LB.a'],
      ['S1.b', 'LB.b'],
      ['S2.a', 'LC.a'],
      ['S2.b', 'LC.b'],
    ],
    hints: H3(
      'Deux ponts séparés sur la même chaîne de lampes : S1 enjambe B, S2 enjambe C. Fermés tous les deux, plus aucune lampe sur le chemin… sauf A.',
      'A, B, C en série ; S1 en parallèle sur B, S2 en parallèle sur C. Voici un premier fil.',
      'Câblage révélé : A — B — C en série, un pont S1 sur B et un pont S2 sur C. Chaque pont fermé retire SA lampe du chemin et muscle les autres.',
    ),
  },
  {
    id: 'l39',
    title: 'La double ruse',
    prompt:
      'S1 éteint seulement C. S2, lui, éteint B et C en même temps, laissant A toute brillante. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C'],
    links: network(['LA'], [['LB'], ['LC', 'S1'], ['S2']]),
    hints: H3(
      'S1 est le compagnon de C dans sa branche. S2, lui, enjambe TOUT le bloc des branches : fermé, il récupère tout le courant.',
      'Après A : trois branches parallèles — B, (C + S1), et un simple fil avec S2. Voici un premier fil.',
      'Câblage révélé : A — [ B ∥ (C + S1) ∥ S2 ]. S2 fermé, plus aucun courant ne traverse B ni C.',
    ),
  },

  // ---------- palier 8 : défis finaux ----------
  {
    id: 'l40',
    title: 'Le moulin',
    prompt:
      'Trois branches : A et D ont chacune leur bouton ; le tandem B-C, lui, s’allume toujours en entier, sans interrupteur. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C', 'D'],
    links: network(
      [],
      [
        ['LA', 'S1'],
        ['LB', 'LC'],
        ['LD', 'S2'],
      ],
    ),
    hints: H3(
      'Repère le tandem solidaire : B et C s’allument et s’éteignent ensemble, faiblement. A et D obéissent chacune à leur bouton.',
      'Trois branches en dérivation : (A + S1), le tandem (B en série C), et (D + S2). Voici un premier fil.',
      'Câblage révélé : (A + S1) ∥ (B + C) ∥ (D + S2). Trois mondes différents sous le même toit.',
    ),
  },
  {
    id: 'l41',
    title: 'Cascade',
    prompt:
      'Un interrupteur éteint C sans éteindre D ; l’autre éteint TOUT, sauf la lampe A. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C', 'D'],
    links: [
      ...network(['LA'], [['LB'], ['LC', 'LD']]),
      ['S1.a', 'LC.a'],
      ['S1.b', 'LC.b'],
      ['S2.a', 'LC.a'],
      ['S2.b', 'LD.b'],
    ],
    hints: H3(
      'Deux détours à deux échelles : l’un enjambe seulement C (D continue), l’autre enjambe tout le bloc après A (B comprise).',
      'Après A : B d’un côté, le tandem C-D de l’autre. S1 est en parallèle sur C ; S2 est en parallèle sur le bloc entier. Voici un premier fil.',
      'Câblage révélé : A — [ B ∥ (C + D) ], avec S1 sur C et S2 sur tout le bloc. Deux niveaux de court-circuit !',
    ),
  },
  {
    id: 'l42',
    title: 'La forteresse',
    prompt:
      'S1 est le patron : ouvert, rien ne brille. Fermé, A brille plutôt fort pendant que B et C restent faibles. Et S2 ? Ferme-le : A s’éteint… mais B et C se mettent à briller ! Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C'],
    links: [...network(['S1', 'LA'], [['LB'], ['LC']]), ['S2.a', 'LA.a'], ['S2.b', 'LA.b']],
    hints: H3(
      'Deux phénomènes distincts : S2 est « assis » sur A, qu’il peut court-circuiter ; et B et C, elles, forment un duo qui se partage le courant.',
      'S1 sur le chemin principal, puis la lampe A enjambée par S2, et enfin B et C en parallèle. Voici un premier fil.',
      'Câblage révélé : S1 — (A avec S2 en parallèle sur elle) — puis B ∥ C. Fermé, S2 détourne le courant : A s’éteint et toute la tension profite à B et C.',
    ),
  },
  {
    id: 'l43',
    title: 'Deux montages secrets',
    prompt:
      'Pas d’interrupteur général ici : A a son bouton ; le tandem B-C possède un bouton commun. Trace le schéma.',
    sw: 2,
    lamps: ['A', 'B', 'C'],
    links: network(
      [],
      [
        ['LA', 'S1'],
        ['LB', 'LC', 'S2'],
      ],
    ),
    hints: H3(
      'S1 fermé : A seule, à pleine lumière. S2 fermé : B et C ensemble, faibles. Les deux mondes sont indépendants.',
      'Deux branches en dérivation : (A + S1) d’un côté, (B en série C en série S2) de l’autre. Voici un premier fil.',
      'Câblage révélé : (A + S1) ∥ (B + C + S2). Dans une branche en série, l’ordre des éléments ne change rien.',
    ),
  },
  {
    id: 'l44',
    title: 'Le défi final',
    prompt:
      'Le boss ! S3 éteint A seulement — et les autres brillent alors encore plus. S1 commande C, S2 commande D, et B reste allumée en permanence. Trace le schéma complet.',
    sw: 3,
    lamps: ['A', 'B', 'C', 'D'],
    links: [
      ...network(['LA'], [['LB'], ['LC', 'S1'], ['LD', 'S2']]),
      ['S3.a', 'B1.pos'],
      ['S3.b', 'LA.b'],
    ],
    hints: H3(
      'S3 est en parallèle SUR A : fermé, il prend tout le courant et vide A, qui s’éteint. Derrière, trois branches indépendantes : B, (C + S1) et (D + S2).',
      'Chemin principal : A, enjambée par S3. Puis la grande dérivation : B, C + S1, D + S2. Voici un premier fil.',
      'Câblage révélé : [A ∥ S3] — puis [ B ∥ (C + S1) ∥ (D + S2) ]. Bravo : série, dérivation et court-circuit n’ont plus de secret pour toi !',
    ),
  },
];

// --- écriture des fichiers -------------------------------------------------------
const ids = SPECS.map((s) => s.id);
if (new Set(ids).size !== ids.length) throw new Error('Ids de niveau dupliqués.');
if (ids[0] !== 'l5' || ids[ids.length - 1] !== 'l44' || ids.length !== 40) {
  throw new Error(
    `Attendu 40 niveaux l5..l44, obtenu ${ids.length} (${ids[0]}..${ids[ids.length - 1]}).`,
  );
}

for (const spec of SPECS) {
  const components = [
    B,
    ...Array.from({ length: spec.sw }, (_, i) =>
      sw(`S${i + 1}`, spec.closed?.[`S${i + 1}`] ?? false),
    ),
    ...spec.lamps.map(lamp),
  ];
  const level = {
    id: spec.id,
    title: spec.title,
    prompt: spec.prompt,
    components,
    links: spec.links,
    hints: spec.hints,
  };
  writeFileSync(join(root, 'src/levels', `${spec.id}.json`), `${JSON.stringify(level, null, 2)}\n`);
}

const importLines = ['l1', 'l2', 'l3', 'l4', ...ids]
  .map((id) => `import ${id} from './${id}.json';`)
  .join('\n');
const indexTs = `import { parseTerminal, terminalsOf } from '../game/types';
import type { LevelDef } from '../game/types';

${importLines}

/** Vérifie la cohérence d'un niveau (erreurs de fichier vue tout de suite). */
export function assertLevel(level: LevelDef): void {
  const where = \`Niveau \${level.id}\`;
  const batteries = level.components.filter((c) => c.kind === 'battery');
  if (batteries.length !== 1) {
    throw new Error(\`\${where} : il faut exactement une pile (trouvé : \${batteries.length}).\`);
  }
  const known = new Map<string, Set<string>>();
  for (const c of level.components) {
    if (known.has(c.id)) throw new Error(\`\${where} : id de composant dupliqué « \${c.id} ».\`);
    const expected = terminalsOf(c.kind);
    if (c.terms[0] !== expected[0] || c.terms[1] !== expected[1]) {
      throw new Error(\`\${where} : bornes de « \${c.id} » incohérentes (attendu : \${expected.join(', ')}).\`);
    }
    known.set(c.id, new Set(expected));
  }
  for (const link of level.links) {
    for (const ref of link) {
      const { id, terminal } = parseTerminal(ref);
      const terminals = known.get(id);
      if (!terminals || !terminals.has(terminal)) {
        throw new Error(\`\${where} : fil vers une borne inconnue « \${ref} ».\`);
      }
    }
  }
  if (level.hints.length === 0) throw new Error(\`\${where} : au moins un indice est requis.\`);
}

const LEVELS: LevelDef[] = [${['l1', 'l2', 'l3', 'l4', ...ids].join(', ')}] as unknown as LevelDef[];
for (const level of LEVELS) assertLevel(level);

export { LEVELS };
`;
writeFileSync(join(root, 'src/levels/index.ts'), indexTs);
console.log(`Écrit ${ids.length} niveaux + index.ts.`);
