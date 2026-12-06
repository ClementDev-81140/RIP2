// Joueur adroit, recalculé sans combat à partir d'un journal de `npm run progression`
// (compétences achetées et armée à chaque niveau) : utile pour revoir l'économie sans relancer
// les 1 h 30 de simulation. Même calcul que dans scripts/progression.ts.
//
//   node scripts/adroit.ts journal.log
//
// Le joueur adroit gagne chaque niveau au premier essai avec DÉCISIVE (jamais HÉROÏQUE, donc jamais
// MAÎTRISÉ), en tuant tous les ennemis, avec les compétences d'or du joueur simulé à ce niveau.
import { readFileSync } from 'node:fs';
import { CAMPAIGN, type CampaignLevel } from '../src/data/campaign.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { footprint } from '../src/prep/formation.ts';
import { type BattleOutcome, armyCells, battleReward, perksOfSave, placesDisponibles } from '../src/progress/economy.ts';
import { perksOf } from '../src/progress/perks.ts';
import { EMPTY_RECORD, type LevelRecord, type SaveState, newSave } from '../src/progress/save.ts';

const file = process.argv[2];
if (!file) throw new Error('usage : node scripts/adroit.ts journal.log');
const lines = readFileSync(file, 'utf8').split('\n');

const fr = (v: number): string => Math.round(v).toLocaleString('fr-FR');
const COUT_ARBRE = SKILLS.reduce((a, sk) => a + sk.cout, 0);
const SKILL_IDS = new Set(SKILLS.map((s) => s.id));

function enemyKills(level: CampaignLevel): number[] {
  const out = new Array<number>(KIND_COUNT).fill(0);
  for (const b of [...level.blocs, ...(level.vagues ?? []).flatMap((v) => v.blocs)]) out[kindIndex(b.forme)]! += b.profondeur * b.largeur;
  return out;
}

function armeeMaxPermise(s: SaveState): number {
  const cap = perksOf(SKILLS.map((x) => x.id)).capacite;
  let room = placesDisponibles(s);
  let gold = 0;
  const ks = Array.from({ length: KIND_COUNT }, (_, k) => k).sort((a, b) => UNITS[b]!.or / footprint(b) ** 2 - UNITS[a]!.or / footprint(a) ** 2);
  for (const k of ks) {
    const n = Math.min(cap[k]!, Math.floor(room / footprint(k) ** 2));
    gold += n * UNITS[k]!.or;
    room -= n * footprint(k) ** 2;
  }
  return gold;
}

let save: SaveState = newSave();
const skills = new Set(save.competences);
const won: Record<string, LevelRecord> = {};
let orAdroit = 0;
let current: CampaignLevel | null = null;
const flush = (armee: number[]): void => {
  const level = current;
  if (!level) return;
  current = null;
  won[level.id] = { ...EMPTY_RECORD, victoires: 1 };
  save = { ...save, competences: [...skills], niveaux: { ...won }, armee };
  const o: BattleOutcome = { victoire: true, temps: 60, valeurDepart: level.plafondHeroique + 1, valeurFin: level.plafondHeroique + 1, valeurEnnemie: 0, pertesEnnemies: enemyKills(level) };
  orAdroit += battleReward(EMPTY_RECORD, level, o, perksOfSave(save)).total;
  const tout = COUT_ARBRE + armeeMaxPermise(save);
  console.log(
    `| ${level.numero} | ${fr(orAdroit)} | ${fr(tout)} | ${orAdroit < tout ? fr(tout - orAdroit) : 'PEUT TOUT ACHETER'} | ${Math.round((100 * orAdroit) / tout)} % | ${fr(armyCells(save.armee))} / ${fr(placesDisponibles(save))} |`,
  );
};

console.log('| Niveau | Or gagné en tout (adroit) | Tout acheter (arbre + armée max.) | Il lui manque | Part payable | Place (joueur simulé) |');
console.log('|---|---|---|---|---|---|');
// Sans --detail, un niveau sans achat n'a pas de ligne « achats » : il garde l'armée précédente.
let lastArmee: number[] = [...save.armee];
for (const line of lines) {
  const m = /^\s*(\d+) \|/.exec(line);
  if (m) {
    if (current) flush(lastArmee);
    current = CAMPAIGN.find((l) => l.numero === Number(m[1])) ?? null;
    continue;
  }
  const a = /achats : (.*) · armée : (.*)$/.exec(line);
  if (a && current) {
    for (const id of a[1]!.split(',').map((x) => x.trim())) if (SKILL_IDS.has(id)) skills.add(id);
    const armee = new Array<number>(KIND_COUNT).fill(0);
    for (const part of a[2]!.trim().split(/\s+/)) {
      const [id, n] = part.split(':');
      if (id && n) armee[kindIndex(id as ShapeId)] = Number(n);
    }
    lastArmee = armee;
    flush(armee);
  }
}
if (current) flush(lastArmee);
