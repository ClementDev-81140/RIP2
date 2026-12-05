// Plafonds HÉROÏQUE : pour chaque niveau, l'armée la moins chère trouvée qui gagne vraiment, avec
// seulement les améliorations que le joueur simulé a à ce moment (journal de
// `npm run progression -- --detail`), et le plafond proposé (avec marge).
//
//   node scripts/plafonds.ts journal.log [--de 1] [--a 10] [--marge 1.25] [--json sortie.json]
//
// Armées essayées : l'armée du joueur simulé réduite (dichotomie sur la part gardée), et chaque forme
// de base débloquée seule (jusqu'à sa capacité), pour chaque disposition automatique et chaque ordre ; on garde la moins chère qui
// gagne. Plafond proposé = valeur × marge, arrondi au-dessus (unité, 5 ou 10 or selon la taille).
import { readFileSync, writeFileSync } from 'node:fs';
import { CAMPAIGN, type CampaignLevel, levelLayout } from '../src/data/campaign.ts';
import type { OrderId } from '../src/data/combat.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { enemyFormation, enemySummary, placedWaves } from '../src/prep/battle.ts';
import { AUTO_VARIANTS, type AutoVariant, autoFormation, scaleCounts } from '../src/progress/autoformation.ts';
import { campaignSetup, outcomeFromResult } from '../src/progress/battle.ts';
import { armyGold } from '../src/progress/economy.ts';
import { perksOf } from '../src/progress/perks.ts';
import { runBattle } from '../src/sim/battle.ts';

const file = process.argv[2];
if (!file || file.startsWith('--')) throw new Error('usage : node scripts/plafonds.ts journal.log [--de 1] [--a 10] [--marge 1.25] [--json f]');
const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const DE = Number(arg('--de') ?? 1);
const A = Number(arg('--a') ?? 10);
const MARGE = Number(arg('--marge') ?? 1.25);
const JSON_OUT = arg('--json');
const fr = (v: number): string => Math.round(v).toLocaleString('fr-FR');
const SKILL_IDS = new Set(SKILLS.map((s) => s.id));

/** Compétences (cumulées) et armée du joueur simulé quand il gagne chaque niveau. */
function readLog(): Map<number, { skills: string[]; armee: number[] }> {
  const out = new Map<number, { skills: string[]; armee: number[] }>();
  const skills = new Set<string>(['circles']);
  let level = 0;
  for (const line of readFileSync(file!, 'utf8').split('\n')) {
    const m = /^\s*(\d+) \|/.exec(line);
    if (m) {
      level = Number(m[1]);
      continue;
    }
    const a = /achats : (.*) · armée : (.*)$/.exec(line);
    if (!a || level === 0) continue;
    for (const id of a[1]!.split(',').map((x) => x.trim())) if (SKILL_IDS.has(id)) skills.add(id);
    const armee = new Array<number>(KIND_COUNT).fill(0);
    for (const part of a[2]!.trim().split(/\s+/)) {
      const [id, n] = part.split(':');
      if (id && n) armee[kindIndex(id as ShapeId)] = Number(n);
    }
    out.set(level, { skills: [...skills], armee });
    level = 0;
  }
  return out;
}

const ESSAIS: readonly { variant: AutoVariant; ordre: OrderId }[] = (['marche', 'tenir'] as const).flatMap((ordre) =>
  AUTO_VARIANTS.map((variant) => ({ variant, ordre })),
);

function fight(level: CampaignLevel, skills: readonly string[], counts: readonly number[], variant: AutoVariant, ordre: OrderId): boolean {
  const perks = perksOf(skills);
  const player = autoFormation(counts, variant, perks.roi, levelLayout(level).zoneJoueur);
  return outcomeFromResult(runBattle(campaignSetup(player, enemyFormation(level), level, ordre, perks, [], placedWaves(level)))).victoire;
}

function roundCap(v: number): number {
  const step = v < 50 ? 1 : v < 500 ? 5 : 10;
  return Math.ceil(v / step) * step;
}

export interface Plafond {
  niveau: number;
  id: string;
  valeurEnnemie: number;
  plafond: number;
  armee: number[];
  valeur: number;
  variante: AutoVariant;
  ordre: OrderId;
  competences: string[];
}

const log = readLog();
const results: Plafond[] = [];
console.log('| Niveau | Valeur ennemie | Plafond HÉROÏQUE | Armée gagnante trouvée | Valeur | Disposition | Marge |');
console.log('|---|---|---|---|---|---|---|');
for (const level of CAMPAIGN) {
  if (level.numero < DE || level.numero > A) continue;
  const st = log.get(level.numero);
  if (!st) throw new Error(`niveau ${level.numero} absent du journal`);
  const enemy = enemySummary(level).value;
  // L'armée du joueur simulé, puis chaque forme de base débloquée seule, jusqu'à sa capacité à ce
  // moment (ce qu'un joueur aurait pu acheter au lieu du mélange), sans dépasser 1,5 × la valeur ennemie.
  const candidates: number[][] = [st.armee];
  const perks = perksOf(st.skills);
  for (let k = 0; k < 4; k++) {
    if (!perks.debloque[k]) continue;
    const only = new Array<number>(KIND_COUNT).fill(0);
    only[k] = Math.max(st.armee[k] ?? 0, Math.min(perks.capacite[k]!, Math.floor((1.5 * enemy) / UNITS[k]!.or)));
    if (only[k]! > 0) candidates.push(only);
  }
  let best: { counts: number[]; value: number; variant: AutoVariant; ordre: OrderId } | null = null;
  for (const base of candidates) {
    for (const e of ESSAIS) {
      // Bornes : 0 (perd) et 1 (l'armée entière, à vérifier).
      const full = armyGold(base);
      if (best && full * 0.05 >= best.value) continue;
      if (!fight(level, st.skills, base, e.variant, e.ordre)) continue;
      let lo = 0;
      let hi = 1;
      let win = base;
      for (let i = 0; i < 9 && hi - lo > 0.004; i++) {
        const mid = (lo + hi) / 2;
        const c = scaleCounts(base, mid);
        if (armyGold(c) <= 0) {
          lo = mid;
          continue;
        }
        if (fight(level, st.skills, c, e.variant, e.ordre)) {
          hi = mid;
          win = c;
        } else {
          lo = mid;
        }
      }
      const v = armyGold(win);
      if (!best || v < best.value) best = { counts: [...win], value: v, variant: e.variant, ordre: e.ordre };
    }
  }
  if (!best) throw new Error(`niveau ${level.numero} : aucune armée gagnante`);
  const plafond = roundCap(best.value * MARGE);
  const comp = best.counts.flatMap((n, k) => (n > 0 ? [`${n} ${UNITS[k]!.nom}`] : [])).join(' + ');
  console.log(
    `| ${level.numero} | ${fr(enemy)} | ${fr(plafond)} | ${comp} | ${fr(best.value)} | ${best.variant} / ${best.ordre} | ${(plafond / best.value).toFixed(2)} |`,
  );
  results.push({
    niveau: level.numero,
    id: level.id,
    valeurEnnemie: enemy,
    plafond,
    armee: best.counts,
    valeur: best.value,
    variante: best.variant,
    ordre: best.ordre,
    competences: st.skills,
  });
}
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
