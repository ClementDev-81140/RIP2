// Banc d'essai de la simulation seule (sans affichage), dans Node.
// Usage : npm run bench:sim -- 5000 30000
// Mesure le temps CPU d'un tick sur 20 s de bataille simulée (marche puis contact).
import os from 'node:os';
import { SIM } from '../src/data/battle.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { snapshotFloats } from '../src/sim/protocol.ts';

const sizes = process.argv.slice(2).map(Number).filter((n) => n > 0);
if (sizes.length === 0) sizes.push(5000, 30000);
const ticks = 20 * SIM.tickHz;

console.log(`Machine : ${os.cpus()[0]?.model ?? '?'} · ${os.cpus().length} cœurs logiques · Node ${process.version}`);
for (const n of sizes) {
  const e = new SimEngine(n);
  e.reset(n, SIM.defaultSeed);
  const out = new Float32Array(snapshotFloats(n));
  const times = new Float64Array(ticks);
  for (let t = 0; t < ticks; t++) {
    const t0 = performance.now();
    e.step();
    e.pack(out, 0, 1, 0, 1);
    times[t] = performance.now() - t0;
  }
  const sorted = times.slice().sort();
  const mean = times.reduce((a, b) => a + b, 0) / ticks;
  const p95 = sorted[Math.floor(0.95 * (ticks - 1))]!;
  const budget = 1000 / SIM.tickHz;
  console.log(
    `${n.toLocaleString('fr-FR')} unités : ${mean.toFixed(2)} ms/tick en moyenne, ` +
      `95e centile ${p95.toFixed(2)} ms (budget ${budget.toFixed(1)} ms à ${SIM.tickHz} Hz, ` +
      `${((mean / budget) * 100).toFixed(0)} % utilisé)`,
  );
}
