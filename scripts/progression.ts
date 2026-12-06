// Progression simulée d'un joueur sur les 50 niveaux de la campagne, sans affichage.
// Usage : npm run progression [-- --detail] [-- --de 11 --a 30] [-- --etat fichier.json]
//
// Le joueur simulé suit une règle simple et fixe :
//  1. avant chaque bataille, il achète les compétences d'une liste de priorités tant que la suivante
//     coûte au plus 35 % de son or, puis recrute avec le reste (répartition fixe par forme) ;
//  2. il essaie des formations automatiques (rangs, ailes, ligne, colonne) en MARCHE puis TENIR
//     et s'arrête à la première victoire. Chaque essai est une vraie bataille qui rapporte
//     son or (part d'or du niveau des ennemis tués tant qu'il n'est pas gagné : 35 % aux niveaux 1 à 10,
//     puis `partOr` du niveau) ;
//  3. au-delà de MAX_ESSAIS défaites, le niveau est déclaré IMPOSSIBLE.
// Contrôle « pas gratuit » : la même armée réduite à 40 % de la valeur ennemie ne doit gagner
// nulle part (toutes les formations et les deux ordres jusqu'à SEUIL_GROS unités ennemies ; au-delà,
// pour gagner du temps de calcul, dans la formation et l'ordre gagnants seulement).
// Armée minimale gagnante : recherche par dichotomie (ESSAIS_MIN batailles, formation et ordre
// gagnants) de la plus petite part de l'armée qui gagne encore ; HÉROÏQUE possible si elle tient
// sous le plafond HÉROÏQUE du niveau (`plafondHeroique`) et gagne.
//
// --de N : commence au niveau N, avec l'état enregistré par --etat (sinon une nouvelle partie).
// --a M : s'arrête après le niveau M. --etat : fichier où l'état est écrit après chaque niveau.
import { readFileSync, writeFileSync } from 'node:fs';
import { CAMPAIGN, type CampaignLevel, levelLayout } from '../src/data/campaign.ts';
import type { OrderId } from '../src/data/combat.ts';
import { skillById } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { enemyFormation, enemySummary, placedWaves } from '../src/prep/battle.ts';
import { AUTO_VARIANTS, type AutoVariant, autoFormation, scaleCounts } from '../src/progress/autoformation.ts';
import { campaignSetup, outcomeFromResult } from '../src/progress/battle.ts';
import { applyBattle, armyCells, armyGold, battleReward, buySkill, maxRecruit, notesOf, perksOfSave, placesDisponibles, recruit, type BattleOutcome } from '../src/progress/economy.ts';
import { footprint } from '../src/prep/formation.ts';
import { EMPTY_RECORD } from '../src/progress/save.ts';
import { SKILLS } from '../src/data/skills.ts';
import { type SaveState, newSave } from '../src/progress/save.ts';
import { perksOf } from '../src/progress/perks.ts';
import { runBattle } from '../src/sim/battle.ts';

const MAX_ESSAIS = 16;
const SEUIL_GRATUIT = 0.4;
const SEUIL_GROS = 3000;
const ESSAIS_MIN = 3;
const DETAIL = process.argv.includes('--detail');
const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const DE = Number(arg('--de') ?? 1);
const A = Number(arg('--a') ?? CAMPAIGN.length);
const ETAT = arg('--etat');

/** Compétences, dans l'ordre où le joueur simulé les achète (les 29 premières : étape 4). */
const PRIORITES: readonly string[] = [
  'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes',
  'd_sabres', 'dcap1', 'e_chest', 'tcap2', 'scap2', 'c_voice', 'pentagons', 'dcap2', 'kites', 'ccap2', 's_wall',
  't_barbed', 'hexagons', 'd_blooded', 't_longbows', 'c_kingsarmor', 'pcap1', 'e_mastery', 's_mail',
  // Étape 5 : la suite, pour les niveaux 11 à 50 (le joueur finit par tout acheter).
  'ccap3', 'scap3', 'tcap3', 'dcap3', 'c_blades2', 't_rapid2', 'd_sabres2', 'hcap1', 'kcap1', 'h_plate', 's_thorns',
  't_pierce', 't_fire', 'd_lance', 'e_bounties', 'a_arms', 'a_reserves', 's_pavise', 'c_latch', 'c_mitosis', 'c_kegs',
  's_pavise2', 'h_wide', 'k_mounts', 'hcap2', 'kcap2', 'pcap2', 'p_longguns', 'p_splash', 'h_bastion', 'k_dread', 'chevrons',
];

/** Répartition de l'or de recrutement (formes de base), le reste allant aux lourds débloqués. */
const PARTS: Readonly<Partial<Record<ShapeId, number>>> = { cercle: 0.3, carre: 0.25, triangle: 0.3, losange: 0.15 };
const LOURDS: readonly ShapeId[] = ['pentagone', 'cerfVolant', 'hexagone', 'chevron'];

const ORDRES: readonly OrderId[] = ['marche', 'tenir'];
const ESSAIS: readonly { variant: AutoVariant; ordre: OrderId }[] = ORDRES.flatMap((ordre) =>
  AUTO_VARIANTS.map((variant) => ({ variant, ordre })),
);

const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

function spend(s: SaveState): { save: SaveState; achats: string[] } {
  const achats: string[] = [];
  for (const id of PRIORITES) {
    if (s.competences.includes(id)) continue;
    const sk = skillById(id)!;
    if (sk.prerequis && !s.competences.includes(sk.prerequis)) continue;
    if (sk.cout > s.or * 0.35) break;
    const r = buySkill(s, id);
    if (!r.ok) break;
    s = r.save;
    achats.push(id);
  }
  // Une unité lourde débloquée quand elle coûte au plus la moitié de l'or.
  const p = perksOfSave(s);
  for (const id of LOURDS) {
    const k = kindIndex(id);
    if (p.debloque[k] && UNITS[k]!.or <= s.or * 0.5) {
      const r = recruit(s, k, 1);
      if (r.ok) s = r.save;
    }
  }
  // Formes de base : répartition de l'or disponible, puis le reste en Cercles.
  const budget = s.or;
  for (const [id, part] of Object.entries(PARTS) as [ShapeId, number][]) {
    const k = kindIndex(id);
    if (!p.debloque[k]) continue;
    const want = Math.floor((budget * part) / UNITS[k]!.or);
    // maxRecruit : capacité, or et place sur le champ.
    const n = Math.min(want, maxRecruit(s, k));
    if (n > 0) {
      const r = recruit(s, k, n);
      if (r.ok) s = r.save;
    }
  }
  for (const id of ['cercle', 'carre', 'triangle', 'losange'] as ShapeId[]) {
    const k = kindIndex(id);
    if (!p.debloque[k]) continue;
    const n = maxRecruit(s, k);
    if (n > 0) {
      const r = recruit(s, k, n);
      if (r.ok) s = r.save;
    }
  }
  return { save: s, achats };
}

let battles = 0;
let simSeconds = 0;

function fight(s: SaveState, level: CampaignLevel, counts: readonly number[], variant: AutoVariant, ordre: OrderId): BattleOutcome {
  const perks = perksOfSave(s);
  const player = autoFormation(counts, variant, perks.roi, levelLayout(level).zoneJoueur);
  const t0 = performance.now();
  const o = outcomeFromResult(runBattle(campaignSetup(player, enemyFormation(level), level, ordre, perks, [], placedWaves(level))));
  battles++;
  simSeconds += (performance.now() - t0) / 1000;
  return o;
}

function composition(counts: readonly number[]): string {
  const parts: string[] = [];
  for (let k = 0; k < KIND_COUNT; k++) if ((counts[k] ?? 0) > 0) parts.push(`${UNITS[k]!.id}:${counts[k]}`);
  return parts.join(' ');
}

let save: SaveState = newSave();
if (DE > 1) {
  if (!ETAT) throw new Error('--de demande --etat (état enregistré après le niveau précédent)');
  save = JSON.parse(readFileSync(ETAT, 'utf8')) as SaveState;
}
let problemes = 0;
let heroiques = 0;

// ---------------------------------------------------------------- joueur adroit
// Gagne chaque niveau au premier essai, avec DÉCISIVE (sans HÉROÏQUE), en tuant tout : or reçu =
// (part × valeur ennemie + prime) × (1 + bonus DÉCISIVE) × compétences d'or + primes des lourds,
// avec les compétences d'or du joueur simulé au même niveau (approximation). Il ne doit jamais
// pouvoir tout acheter : arbre complet + armée maximale (capacités et place) coûtent plus que son or.
let orAdroit = 0;
const COUT_ARBRE = SKILLS.reduce((a, sk) => a + sk.cout, 0);
function enemyKills(level: CampaignLevel): number[] {
  const out = new Array<number>(KIND_COUNT).fill(0);
  for (const b of [...level.blocs, ...(level.vagues ?? []).flatMap((v) => v.blocs)]) out[kindIndex(b.forme)]! += b.profondeur * b.largeur;
  return out;
}
/** Or de l'armée la plus chère qui tient à la fois dans les capacités maximales et dans la place disponible. */
function armeeMaxPermise(s: SaveState): number {
  const cap = perksOf(SKILLS.map((x) => x.id)).capacite;
  let room = placesDisponibles(s);
  let gold = 0;
  // Les plus chères par case d'abord.
  const ks = Array.from({ length: KIND_COUNT }, (_, k) => k).sort((a, b) => UNITS[b]!.or / footprint(b) ** 2 - UNITS[a]!.or / footprint(a) ** 2);
  for (const k of ks) {
    const n = Math.min(cap[k]!, Math.floor(room / footprint(k) ** 2));
    gold += n * UNITS[k]!.or;
    room -= n * footprint(k) ** 2;
  }
  return gold;
}
const t0 = performance.now();
console.log(`Progression simulée, niveaux ${DE} à ${A} (joueur à règle fixe, voir l’en-tête du script)\n`);
console.log('Niv. | Unités ennemies | Valeur ennemie | Prime | Essais | Armée (or) | Rapport | Gagné avec       | Temps   | Notes      | Or après | Armée min. gagnante | HÉROÏQUE possible | Verdict');
console.log('-----|-----------------|----------------|-------|--------|------------|---------|------------------|---------|------------|----------|---------------------|-------------------|--------');
for (const level of CAMPAIGN) {
  if (level.numero < DE || level.numero > A) continue;
  const tl = performance.now();
  const sum = enemySummary(level);
  const enemyValue = sum.value;
  let won: { variant: AutoVariant; ordre: OrderId; o: BattleOutcome; army: number } | null = null;
  let essais = 0;
  const achatsNiveau: string[] = [];
  while (!won && essais < MAX_ESSAIS) {
    const sp = spend(save);
    save = sp.save;
    achatsNiveau.push(...sp.achats);
    for (const e of ESSAIS) {
      essais++;
      const o = fight(save, level, save.armee, e.variant, e.ordre);
      save = applyBattle(save, level, o).save;
      if (DETAIL) {
        console.log(`   essai ${essais} ${e.variant}/${e.ordre} : ${o.victoire ? 'victoire' : 'défaite'} en ${fr(o.temps, 1)} s, armée ${fr(o.valeurDepart)} or, survivants ${fr(o.valeurFin)} or`);
      }
      if (o.victoire) {
        won = { ...e, o, army: armyGold(save.armee) };
        break;
      }
      if (essais >= MAX_ESSAIS) break;
    }
  }
  const own = armyGold(save.armee);
  // Contrôle « gratuit » : l'armée réduite à 40 % de la valeur ennemie.
  const scaled = scaleCounts(save.armee, Math.min(1, (SEUIL_GRATUIT * enemyValue) / Math.max(1, own)));
  let gratuit = '';
  if (armyGold(scaled) > 0) {
    const essaisGratuit = sum.count <= SEUIL_GROS || !won ? ESSAIS : [{ variant: won.variant, ordre: won.ordre }];
    for (const e of essaisGratuit) {
      const o = fight(save, level, scaled, e.variant, e.ordre);
      if (o.victoire) {
        gratuit = `${e.variant}/${e.ordre} avec ${fr(armyGold(scaled))} or`;
        break;
      }
    }
  }
  // Armée minimale gagnante : dichotomie sur la part de l'armée (formation et ordre gagnants).
  let minArmy = won ? won.o.valeurDepart : 0;
  let heroique = '-';
  if (won && !gratuit) {
    let lo = Math.min(1, (SEUIL_GRATUIT * enemyValue) / Math.max(1, own)); // perd (contrôle « gratuit »)
    let hi = 1;
    let heroWin = notesOf(won.o, level.plafondHeroique).heroique;
    for (let i = 0; i < ESSAIS_MIN && hi - lo > 0.02; i++) {
      const mid = (lo + hi) / 2;
      const c = scaleCounts(save.armee, mid);
      const o = fight(save, level, c, won.variant, won.ordre);
      if (o.victoire) {
        hi = mid;
        minArmy = Math.min(minArmy, o.valeurDepart);
        if (notesOf(o, level.plafondHeroique).heroique) heroWin = true;
      } else {
        lo = mid;
      }
    }
    heroique = heroWin ? 'oui' : 'non';
    if (heroWin) heroiques++;
  }
  let verdict = 'ok';
  if (!won) {
    verdict = 'IMPOSSIBLE';
    problemes++;
  } else if (gratuit) {
    verdict = `GRATUIT (${gratuit})`;
    problemes++;
  }
  const n = won ? notesOf(won.o, level.plafondHeroique) : null;
  const notes = n ? [n.decisive ? 'DÉCISIVE' : '', n.heroique ? 'HÉROÏQUE' : ''].filter(Boolean).join('+') || '-' : '-';
  console.log(
    [
      String(level.numero).padStart(4),
      `${fr(sum.count)}${sum.waveCount > 0 ? ` (${fr(sum.waveCount)} v.)` : ''}`.padStart(15),
      fr(enemyValue).padStart(14),
      fr(level.prime).padStart(5),
      String(essais).padStart(6),
      fr(won ? won.o.valeurDepart : own).padStart(10),
      won ? `${fr(won.o.valeurDepart / enemyValue, 2)}`.padStart(7) : '      -',
      (won ? `${won.variant}/${won.ordre}` : '-').padEnd(16),
      (won ? `${fr(won.o.temps, 1)} s` : '-').padStart(7),
      notes.padEnd(10),
      fr(save.or).padStart(8),
      (won ? `${fr(minArmy)} (${fr(minArmy / enemyValue, 2)})` : '-').padStart(19),
      heroique.padEnd(17),
      verdict,
    ].join(' | '),
  );
  {
    const kills = enemyKills(level);
    // Armée juste au-dessus du plafond : jamais HÉROÏQUE (donc jamais MAÎTRISÉ) ; aucune perte : DÉCISIVE.
    const o: BattleOutcome = { victoire: true, temps: 60, valeurDepart: level.plafondHeroique + 1, valeurFin: level.plafondHeroique + 1, valeurEnnemie: 0, pertesEnnemies: kills };
    orAdroit += battleReward(EMPTY_RECORD, level, o, perksOfSave(save)).total;
    const tout = COUT_ARBRE + armeeMaxPermise(save);
    console.log(
      `       joueur adroit : ${fr(orAdroit)} or gagnés en tout · tout acheter (arbre ${fr(COUT_ARBRE)} + armée max. ${fr(tout - COUT_ARBRE)}) : ${fr(tout)} or · ${orAdroit < tout ? `il lui manque ${fr(tout - orAdroit)} or : il doit choisir` : 'PEUT TOUT ACHETER'} · place ${fr(armyCells(save.armee))} / ${fr(placesDisponibles(save))} cases`,
    );
  }
  if (DETAIL || achatsNiveau.length > 0) console.log(`       achats : ${achatsNiveau.join(', ') || 'aucun'} · armée : ${composition(save.armee)}`);
  if (DETAIL) console.log(`       calcul : ${fr((performance.now() - tl) / 1000, 0)} s`);
  if (ETAT) writeFileSync(ETAT, JSON.stringify(save));
  if (!won) break;
}
console.log(`\nCompétences acquises : ${save.competences.length} / 62 · or restant : ${fr(save.or)} · armée : ${fr(armyGold(save.armee))} or`);
console.log(`HÉROÏQUE atteignable (armée minimale trouvée sous le plafond du niveau) : ${heroiques} niveaux.`);
console.log(`${battles} batailles simulées en ${fr(simSeconds, 0)} s (total ${fr((performance.now() - t0) / 1000, 0)} s).`);
console.log(problemes === 0 ? 'Aucun niveau impossible ni gratuit.' : `${problemes} niveau(x) à revoir.`);
process.exitCode = problemes === 0 ? 0 : 1;
