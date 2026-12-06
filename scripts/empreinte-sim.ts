// Empreinte de la simulation : rejoue quelques batailles et hache l'état complet (positions, PV,
// cibles, instantané envoyé au rendu) tous les 30 ticks. Sert à vérifier qu'une optimisation ne
// change rien au résultat, au bit près : même empreinte avant et après.
// Usage : npm run sim:empreinte            (affiche les empreintes)
//         npm run sim:empreinte -- --court (batailles plus courtes)
import { FIELD, SIM } from '../src/data/battle.ts';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { maxArmySetup } from '../src/progress/maxarmy.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { snapshotFloats } from '../src/sim/protocol.ts';
import { type BattleSetup, demoSetup, duelSetup, setupUnitCount } from '../src/sim/setup.ts';

const court = process.argv.includes('--court');

/** FNV-1a 32 bits sur les octets d'un tableau typé, enchaîné. */
function fnv(h: number, a: ArrayBufferView): number {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (let i = 0; i < b.length; i++) {
    h ^= b[i]!;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function run(name: string, setup: BattleSetup, ticks: number): string {
  const e = SimEngine.fromSetup(setup);
  const out = new Float32Array(snapshotFloats(setupUnitCount(setup) * 2 + 64));
  let h = 2166136261;
  const t0 = performance.now();
  for (let t = 0; t < ticks; t++) {
    e.step();
    if (t % 30 === 29) {
      e.pack(out, 0, 1, 0, 1);
      const w = e.world;
      const n = w.count;
      h = fnv(h, w.posX.subarray(0, n));
      h = fnv(h, w.posY.subarray(0, n));
      h = fnv(h, w.hp.subarray(0, n));
      h = fnv(h, w.target.subarray(0, n));
      h = fnv(h, out);
    }
  }
  const ms = performance.now() - t0;
  const line = `${name.padEnd(34)} ${h.toString(16).padStart(8, '0')}  (${e.world.count} en vie, phase ${e.world.phase}, ${Math.round(ms)} ms)`;
  console.log(line);
  return line;
}

const f = court ? 0.4 : 1;
const lvl = (id: string) => CAMPAIGN.find((l) => l.id === id)!;
run('démo 5 000', demoSetup(5000, SIM.defaultSeed, FIELD.ecartBanc), Math.round(900 * f));
run('démo 30 000', demoSetup(30000, SIM.defaultSeed, FIELD.ecartBanc), Math.round(300 * f));
run('duel triangles / carrés', duelSetup({ units: { triangle: 300, cercle: 200 }, ordre: 'tenir', roi: false }, { units: { carre: 300, losange: 60, cercle: 100 }, ordre: 'marche', roi: true }, 7), Math.round(1200 * f));
run('n10 (ville, armée max.)', maxArmySetup(lvl('n10')), Math.round(1200 * f));
run('n25 (vagues, armée max.)', maxArmySetup(lvl('n25')), Math.round(900 * f));
run('n40 (ville, armée max.)', maxArmySetup(lvl('n40')), Math.round(600 * f));
