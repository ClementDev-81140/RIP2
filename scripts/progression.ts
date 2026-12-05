// Progression simulée d'un joueur sur les niveaux 1 à 10, sans affichage.
// Usage : npm run progression [-- --detail]
//
// Le joueur simulé suit une règle simple et fixe :
//  1. avant chaque bataille, il achète les compétences d'une liste de priorités tant que la suivante
//     coûte au plus 35 % de son or, puis recrute avec le reste (répartition fixe par forme) ;
//  2. il essaie des formations automatiques (rangs, ailes, ligne, colonne) en MARCHE puis TENIR
//     et s'arrête à la première victoire. Chaque essai est une vraie bataille qui rapporte
//     son or (40 % des ennemis tués tant que le niveau n'est pas gagné) ;
//  3. au-delà de MAX_ESSAIS défaites, le niveau est déclaré IMPOSSIBLE.
// Contrôle « pas gratuit » : la même armée réduite à 40 % de la valeur ennemie, dans toutes les
// formations et les deux ordres, ne doit gagner nulle part.
// Information « HÉROÏQUE » : la même armée réduite à 79 % de la valeur ennemie (seuil de la note)
// gagne-t-elle dans au moins une formation ? (non bloquant : la note demande de bien jouer)
import { CAMPAIGN, type CampaignLevel } from '../src/data/campaign.ts';
import type { OrderId } from '../src/data/combat.ts';
import { skillById } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { enemyFormation } from '../src/prep/battle.ts';
import { AUTO_VARIANTS, type AutoVariant, autoFormation, scaleCounts } from '../src/progress/autoformation.ts';
import { campaignSetup, outcomeFromResult } from '../src/progress/battle.ts';
import { applyBattle, armyGold, buySkill, notesOf, perksOfSave, recruit, type BattleOutcome } from '../src/progress/economy.ts';
import { type SaveState, newSave } from '../src/progress/save.ts';
import { runBattle } from '../src/sim/battle.ts';

const MAX_ESSAIS = 16;
const SEUIL_GRATUIT = 0.4;
const ESSAI_HEROIQUE = 0.79;
const DETAIL = process.argv.includes('--detail');

/** Compétences, dans l'ordre où le joueur simulé les achète. */
const PRIORITES: readonly string[] = [
  'squares', 'triangles', 'diamonds', 'ccap1', 'scap1', 'tcap1', 'c_general', 'c_blades', 't_rapid', 's_pikes',
  'd_sabres', 'dcap1', 'e_chest', 'tcap2', 'scap2', 'c_voice', 'pentagons', 'dcap2', 'kites', 'ccap2', 's_wall',
  't_barbed', 'hexagons', 'd_blooded', 't_longbows', 'c_kingsarmor', 'pcap1', 'e_mastery', 's_mail',
];

/** Répartition de l'or de recrutement (formes de base), le reste allant aux lourds débloqués. */
const PARTS: Readonly<Partial<Record<ShapeId, number>>> = { cercle: 0.3, carre: 0.25, triangle: 0.3, losange: 0.15 };
const LOURDS: readonly ShapeId[] = ['pentagone', 'cerfVolant', 'hexagone'];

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
    const room = p.capacite[k]! - s.armee[k]!;
    const n = Math.min(want, room, Math.floor(s.or / UNITS[k]!.or));
    if (n > 0) {
      const r = recruit(s, k, n);
      if (r.ok) s = r.save;
    }
  }
  for (const id of ['cercle', 'carre', 'triangle', 'losange'] as ShapeId[]) {
    const k = kindIndex(id);
    if (!p.debloque[k]) continue;
    const n = Math.min(p.capacite[k]! - s.armee[k]!, Math.floor(s.or / UNITS[k]!.or));
    if (n > 0) {
      const r = recruit(s, k, n);
      if (r.ok) s = r.save;
    }
  }
  return { save: s, achats };
}

function fight(s: SaveState, level: CampaignLevel, counts: readonly number[], variant: AutoVariant, ordre: OrderId): BattleOutcome {
  const perks = perksOfSave(s);
  const player = autoFormation(counts, variant, perks.roi);
  const enemy = enemyFormation(level);
  return outcomeFromResult(runBattle(campaignSetup(player, enemy, level, ordre, perks)));
}

function composition(counts: readonly number[]): string {
  const parts: string[] = [];
  for (let k = 0; k < KIND_COUNT; k++) if ((counts[k] ?? 0) > 0) parts.push(`${UNITS[k]!.id}:${counts[k]}`);
  return parts.join(' ');
}

let save = newSave();
let problemes = 0;
let heroiques = 0;
console.log('Progression simulée, niveaux 1 à 10 (joueur à règle fixe, voir l’en-tête du script)\n');
console.log('Niv. | Valeur ennemie | Prime | Essais | Armée (or) | Rapport | Gagné avec       | Temps  | Notes      | Or après | HÉROÏQUE possible | Verdict');
console.log('-----|----------------|-------|--------|------------|---------|------------------|--------|------------|----------|-------------------|--------');
for (const level of CAMPAIGN) {
  const enemyValue = enemyFormation(level).value();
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
  // Contrôle « gratuit » : l'armée réduite à 40 % de la valeur ennemie.
  const own = armyGold(save.armee);
  const scaled = scaleCounts(save.armee, Math.min(1, (SEUIL_GRATUIT * enemyValue) / Math.max(1, own)));
  let gratuit = '';
  if (armyGold(scaled) > 0) {
    for (const e of ESSAIS) {
      const o = fight(save, level, scaled, e.variant, e.ordre);
      if (o.victoire) {
        gratuit = `${e.variant}/${e.ordre} avec ${fr(armyGold(scaled))} or`;
        break;
      }
    }
  }
  // HÉROÏQUE possible ? Armée réduite à 79 % de la valeur ennemie (bataille sans gain).
  let heroique = '-';
  if (won) {
    const h = scaleCounts(save.armee, Math.min(1, (ESSAI_HEROIQUE * enemyValue) / Math.max(1, own)));
    heroique = 'non';
    if (armyGold(h) > 0 && armyGold(h) < 0.8 * enemyValue) {
      for (const e of ESSAIS) {
        const o = fight(save, level, h, e.variant, e.ordre);
        if (o.victoire && notesOf(o).heroique) {
          heroique = `oui (${e.variant}/${e.ordre})`;
          heroiques++;
          break;
        }
      }
    }
  }
  let verdict = 'ok';
  if (!won) {
    verdict = 'IMPOSSIBLE';
    problemes++;
  } else if (gratuit) {
    verdict = `GRATUIT (${gratuit})`;
    problemes++;
  }
  const n = won ? notesOf(won.o) : null;
  const notes = n ? [n.decisive ? 'DÉCISIVE' : '', n.heroique ? 'HÉROÏQUE' : ''].filter(Boolean).join('+') || '-' : '-';
  console.log(
    [
      String(level.numero).padStart(4),
      fr(enemyValue).padStart(14),
      fr(level.prime).padStart(5),
      String(essais).padStart(6),
      fr(won ? won.o.valeurDepart : own).padStart(10),
      won ? `${fr(won.o.valeurDepart / enemyValue, 2)}`.padStart(7) : '      -',
      (won ? `${won.variant}/${won.ordre}` : '-').padEnd(16),
      (won ? `${fr(won.o.temps, 1)} s` : '-').padStart(6),
      notes.padEnd(10),
      fr(save.or).padStart(8),
      heroique.padEnd(17),
      verdict,
    ].join(' | '),
  );
  if (DETAIL || achatsNiveau.length > 0) console.log(`       achats : ${achatsNiveau.join(', ') || 'aucun'} · armée : ${composition(save.armee)}`);
  if (!won) break;
}
console.log(`\nCompétences acquises : ${save.competences.length} / 62 · or restant : ${fr(save.or)}`);
console.log(`HÉROÏQUE atteignable (armée à 79 % de l'ennemie, formations automatiques) : ${heroiques} / ${CAMPAIGN.length} niveaux.`);
console.log(problemes === 0 ? 'Aucun niveau impossible ni gratuit.' : `${problemes} niveau(x) à revoir.`);
process.exitCode = problemes === 0 ? 0 : 1;
