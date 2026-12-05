// Banc d'essai de la simulation seule (sans affichage), dans Node, combat compris.
// Usage : npm run bench:sim -- 5000 30000
// Même bataille que ?bench=N (fronts à FIELD.ecartBanc) ; deux fenêtres de mesure :
//   - « mêlée » : de 3 à 13 s, comme le banc d'essai du navigateur ;
//   - « mêlée + tirs » : de 30 à 45 s, quand les archers des derniers rangs sont à portée.
import os from 'node:os';
import { FIELD, SIM } from '../src/data/battle.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { snapshotFloats } from '../src/sim/protocol.ts';
import { demoSetup } from '../src/sim/setup.ts';

const sizes = process.argv.slice(2).map(Number).filter((n) => n > 0);
if (sizes.length === 0) sizes.push(5000, 30000);
const windows = [
  { nom: 'mêlée (3-13 s)', from: 3, to: 13 },
  { nom: 'mêlée + tirs (30-45 s)', from: 30, to: 45 },
] as const;
const totalTicks = windows[windows.length - 1]!.to * SIM.tickHz;
const budget = 1000 / SIM.tickHz;
const fr = (v: number, d = 2): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

console.log(`Machine : ${os.cpus()[0]?.model ?? '?'} · ${os.cpus().length} cœurs logiques · Node ${process.version}`);
for (const n of sizes) {
  const e = SimEngine.fromSetup(demoSetup(n, SIM.defaultSeed, FIELD.ecartBanc));
  const out = new Float32Array(snapshotFloats(n));
  const times = new Float64Array(totalTicks);
  const proj = new Float64Array(totalTicks);
  const alive = new Float64Array(totalTicks);
  for (let t = 0; t < totalTicks; t++) {
    const t0 = performance.now();
    e.step();
    e.pack(out, 0, 1, 0, 1);
    times[t] = performance.now() - t0;
    proj[t] = e.projectiles.count;
    alive[t] = e.world.count;
  }
  for (const w of windows) {
    const a = w.from * SIM.tickHz;
    const b = w.to * SIM.tickHz;
    const slice = times.slice(a, b);
    const sorted = slice.slice().sort();
    const mean = slice.reduce((x, y) => x + y, 0) / slice.length;
    const p95 = sorted[Math.floor(0.95 * (sorted.length - 1))]!;
    let maxProj = 0;
    for (let t = a; t < b; t++) maxProj = Math.max(maxProj, proj[t]!);
    console.log(
      `${n.toLocaleString('fr-FR')} unités, ${w.nom} : ${fr(mean)} ms/tick en moyenne, ` +
        `95e centile ${fr(p95)} ms (budget ${fr(budget, 1)} ms, ${fr((mean / budget) * 100, 0)} % utilisé) · ` +
        `${fr(alive[a]!, 0)} → ${fr(alive[b - 1]!, 0)} unités en vie · jusqu'à ${fr(maxProj, 0)} projectiles`,
    );
  }
}
