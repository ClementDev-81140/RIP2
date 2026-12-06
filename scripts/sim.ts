// Simulateur sans affichage.
//
//   npm run sim -- --magenta triangle:100 --cyan carre:100 [--ordres marche,tenir] [--roi 1,0]
//                  [--graine 1] [--repetitions 5]
//   npm run sim -- --rapport [--budget 3000] [--graines 2] [--sortie fichier.md]
//
// Le rapport joue chaque forme contre chaque autre à coût égal, des deux côtés du champ et
// avec plusieurs graines, puis signale les formes dont le taux de victoire est extrême.
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import type { DuelArmy } from '../src/data/battle.ts';
import { ORDER_NAMES } from '../src/data/combat.ts';
import { UNITS, type ShapeId } from '../src/data/units.ts';
import { type BattleResult, runBattle } from '../src/sim/battle.ts';
import { formatArmySpec, parseArmySpec, parseOrder } from '../src/sim/duelspec.ts';
import { duelSetup } from '../src/sim/setup.ts';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const has = (name: string): boolean => process.argv.includes(`--${name}`);
const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const WINNER = { joueur: 'victoire magenta (joueur)', ennemi: 'victoire cyan (ennemi)', egalite: 'égalité' } as const;

function describe(r: BattleResult): string {
  return (
    `${WINNER[r.winner]} en ${fr(r.time, 1)} s · ` +
    `magenta ${r.alive[0]} survivants (${fr(r.value[0])}/${fr(r.startValue[0])} or) · ` +
    `cyan ${r.alive[1]} survivants (${fr(r.value[1])}/${fr(r.startValue[1])} or)`
  );
}

function duel(): void {
  const magenta = arg('joueur');
  const cyan = arg('ennemi');
  if (!magenta || !cyan) {
    console.log(
      [
        'Simulateur RIP2 sans affichage',
        '  npm run sim -- --joueur triangle:100 --ennemi carre:100 [--ordres marche,tenir] [--roi 1,0] [--graine 1] [--repetitions 5]',
        '  npm run sim -- --rapport [--budget 3000] [--graines 2] [--sortie docs/EQUILIBRE.md]',
        `Formes : ${UNITS.map((u) => u.id).join(', ')}`,
      ].join('\n'),
    );
    return;
  }
  const orders = (arg('ordres') ?? 'marche,marche').split(',');
  const kings = (arg('roi') ?? '0,0').split(',');
  const a: DuelArmy = { units: parseArmySpec(magenta), ordre: parseOrder(orders[0]), roi: kings[0] === '1' };
  const b: DuelArmy = { units: parseArmySpec(cyan), ordre: parseOrder(orders[1]), roi: kings[1] === '1' };
  const seed0 = Number(arg('graine') ?? 1);
  const reps = Math.max(1, Number(arg('repetitions') ?? 1));
  console.log(
    `Magenta (${ORDER_NAMES[a.ordre]}${a.roi ? ', Roi' : ''}) : ${formatArmySpec(a.units)}\n` +
      `Cyan (${ORDER_NAMES[b.ordre]}${b.roi ? ', Roi' : ''}) : ${formatArmySpec(b.units)}`,
  );
  for (let s = 0; s < reps; s++) {
    const t0 = performance.now();
    const r = runBattle(duelSetup(a, b, seed0 + s));
    console.log(`graine ${seed0 + s} : ${describe(r)} [${fr(performance.now() - t0)} ms de calcul]`);
  }
}

interface Cell {
  /** Taux de victoire de la ligne (égalité = 1/2). */
  win: number;
  /** Fraction moyenne de sa valeur conservée par la ligne. */
  kept: number;
  /** Fraction moyenne de sa valeur conservée par la colonne. */
  keptOther: number;
}

function report(): void {
  const budget = Number(arg('budget') ?? 3000);
  const seeds = Math.max(1, Number(arg('graines') ?? 2));
  const ids = UNITS.map((u) => u.id);
  const army = (id: ShapeId): DuelArmy => ({
    units: { [id]: Math.floor(budget / UNITS.find((u) => u.id === id)!.or) },
    ordre: 'marche',
    roi: false,
  });
  const cells = new Map<string, Cell>();
  const t0 = performance.now();
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const A = ids[i]!;
      const B = ids[j]!;
      let winA = 0;
      let keptA = 0;
      let keptB = 0;
      let games = 0;
      for (let s = 1; s <= seeds; s++) {
        // Les deux côtés du champ, pour annuler l'avantage éventuel d'un côté.
        for (const swap of [false, true]) {
          const r = swap ? runBattle(duelSetup(army(B), army(A), s)) : runBattle(duelSetup(army(A), army(B), s));
          const ia = swap ? 1 : 0;
          const ib = 1 - ia;
          const aWins = r.winner === (ia === 0 ? 'joueur' : 'ennemi');
          const draw = r.winner === 'egalite';
          winA += aWins ? 1 : draw ? 0.5 : 0;
          keptA += r.value[ia]! / r.startValue[ia]!;
          keptB += r.value[ib]! / r.startValue[ib]!;
          games++;
        }
      }
      cells.set(`${A}|${B}`, { win: winA / games, kept: keptA / games, keptOther: keptB / games });
      cells.set(`${B}|${A}`, { win: 1 - winA / games, kept: keptB / games, keptOther: keptA / games });
      process.stderr.write('.');
    }
  }
  process.stderr.write('\n');
  const name = (id: string): string => UNITS.find((u) => u.id === id)!.nom;
  const lines: string[] = [];
  lines.push(`# Équilibre à coût égal (${fr(budget)} or par armée)`);
  lines.push('');
  lines.push(
    `Généré par \`npm run sim -- --rapport --budget ${budget} --graines ${seeds}\`. Chaque case : ` +
      `**taux de victoire de la ligne** contre la colonne, puis la part de sa valeur que la ligne garde en moyenne. ` +
      `${seeds * 2} batailles par paire (${seeds} graine(s) × 2 côtés), MARCHE contre MARCHE, ` +
      `sans Roi ni compétence. Effectifs : ${ids.map((id) => `${name(id)} ${Math.floor(budget / UNITS.find((u) => u.id === id)!.or)}`).join(', ')}.`,
  );
  lines.push('');
  lines.push(
    "Les améliorations ne sont pas mesurées ici : ni celles du joueur, ni celles que l'ennemi reçoit " +
      'à partir du niveau 21 (`AMEL_1`, `AMEL_2`, `AMEL_3`, voir `docs/PROGRESSION.md`). ' +
      "Elles changent la force d'une armée sans changer sa valeur en or.",
  );
  lines.push('');
  lines.push(`| ligne \\ colonne | ${ids.map(name).join(' | ')} | **moyenne** |`);
  lines.push(`|---|${ids.map(() => '---').join('|')}|---|`);
  const avg: Record<string, number> = {};
  for (const A of ids) {
    let sum = 0;
    const row = ids.map((B) => {
      if (A === B) return '–';
      const c = cells.get(`${A}|${B}`)!;
      sum += c.win;
      return `${fr(c.win * 100)} % · ${fr(c.kept * 100)} %`;
    });
    avg[A] = sum / (ids.length - 1);
    lines.push(`| **${name(A)}** | ${row.join(' | ')} | **${fr(avg[A]! * 100)} %** |`);
  }
  lines.push('');
  lines.push('## Contres annoncés par le cahier des charges');
  const counters: [ShapeId, ShapeId, string][] = [
    ['triangle', 'carre', 'Triangle x1,75 contre Carré ; Carré subit x0,70 des flèches'],
    ['losange', 'triangle', 'Losange x1,5 contre Triangle ; Losange subit x0,55 des flèches'],
    ['carre', 'losange', 'Carré x1,5 contre Losange ; Carré subit x0,35 de la cavalerie'],
    ['chevron', 'hexagone', 'Chevron x1,5 contre les grosses unités ; Hexagone subit x1,20 des carreaux'],
    ['chevron', 'cerfVolant', 'Chevron x1,5 contre les grosses unités ; Cerf-volant subit x0,42 des carreaux'],
    ['hexagone', 'triangle', 'Hexagone subit x0,30 des flèches'],
  ];
  lines.push('');
  lines.push('| Contre | Règle | Victoires | Valeur gardée | Tenu ? |');
  lines.push('|---|---|---|---|---|');
  for (const [a, b, rule] of counters) {
    const c = cells.get(`${a}|${b}`)!;
    lines.push(`| ${name(a)} → ${name(b)} | ${rule} | ${fr(c.win * 100)} % | ${fr(c.kept * 100)} % | ${c.win > 0.5 ? 'oui' : '**non**'} |`);
  }
  lines.push('');
  lines.push('## Formes signalées');
  const flagged = ids.filter((id) => avg[id]! >= 0.8 || avg[id]! <= 0.2);
  if (flagged.length === 0) lines.push('Aucune forme hors de la plage 20 % – 80 % de victoires moyennes.');
  for (const id of flagged) {
    lines.push(`- **${name(id)}** : ${fr(avg[id]! * 100)} % de victoires moyennes à coût égal (${avg[id]! >= 0.8 ? 'trop forte ?' : 'trop faible ?'}).`);
  }
  lines.push('');
  lines.push(
    `Machine : ${os.cpus()[0]?.model ?? '?'}, Node ${process.version}. Calcul : ${fr((performance.now() - t0) / 1000, 1)} s.`,
  );
  const text = lines.join('\n');
  console.log(text);
  const out = arg('sortie');
  if (out) writeFileSync(out, `${text}\n`);
}

if (has('rapport')) report();
else duel();
