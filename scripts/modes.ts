// Vérification des modes Tactique et Rassemblement sans affichage : chaque solution doit gagner, et
// (Tactique) aucune disposition automatique ne doit gagner avec l'armée imposée, en MARCHE comme en TENIR.
//
//   node scripts/modes.ts [tactique|rassemblement] [id…]
import { DEFIS } from '../src/data/rassemblement.ts';
import type { Scenario, ScenarioSolution } from '../src/data/scenario.ts';
import { TACTIQUE } from '../src/data/tactique.ts';
import { GRAINE_RASSEMBLEMENT, GRAINE_TACTIQUE, playSolution } from '../src/modes/battle.ts';
import { naiveResults, solutionCost, solutionIssues, solutionShapes } from '../src/modes/check.ts';

const which = process.argv[2] ?? 'tous';
const ids = process.argv.slice(3);
const fmt = (n: number): string => n.toFixed(1);

function report(sc: Scenario, sol: ScenarioSolution, seed: number, extra: string): boolean {
  const t0 = performance.now();
  const r = playSolution(sc, sol, seed);
  const ms = performance.now() - t0;
  const ok = r.winner === 'joueur';
  console.log(
    `${ok ? 'OK ' : 'NON'} ${sc.id} « ${sc.nom} » solution : ${r.winner} en ${fmt(r.time)} s · magenta ${r.alive[0]} / cyan ${r.alive[1]} · ${extra} · ${ms.toFixed(0)} ms`,
  );
  return ok;
}

let bad = 0;
if (which === 'tous' || which === 'tactique') {
  for (const p of TACTIQUE) {
    if (ids.length > 0 && !ids.includes(p.id)) continue;
    if (!report(p, p.solution, GRAINE_TACTIQUE + p.numero, `armée imposée ${Object.entries(p.armee).map(([k, n]) => `${n} ${k}`).join(', ')}`)) bad++;
    for (const i of solutionIssues(p, p.solution, p.armee)) {
      bad++;
      console.log(`    PLACEMENT ${i}`);
    }
    for (const n of naiveResults(p)) {
      const win = n.result.winner === 'joueur';
      if (win) bad++;
      console.log(`    ${win ? 'TROP FACILE' : 'ok'} ${n.label.padEnd(16)} ${n.result.winner} ${fmt(n.result.time)} s · magenta ${n.result.alive[0]} / cyan ${n.result.alive[1]}`);
    }
  }
}
if (which === 'tous' || which === 'rassemblement') {
  for (const d of DEFIS) {
    if (ids.length > 0 && !ids.includes(d.id)) continue;
    const cost = solutionCost(d.solution);
    const shapes = new Set(solutionShapes(d.solution));
    const allowed = [...shapes].every((s) => !d.formes || d.formes.includes(s));
    const ok = report(d, d.solution, GRAINE_RASSEMBLEMENT + d.numero, `coût ${cost} / ${d.budget} or${allowed ? '' : ' FORME INTERDITE'}`);
    if (!ok || cost > d.budget || !allowed) bad++;
    for (const i of solutionIssues(d, d.solution)) {
      bad++;
      console.log(`    PLACEMENT ${i}`);
    }
  }
}
console.log(bad === 0 ? 'Tout est bon.' : `${bad} problème(s).`);
process.exitCode = bad === 0 ? 0 : 1;
