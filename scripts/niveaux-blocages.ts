// Niveaux de campagne : unités bloquées et coût de la simulation, sans affichage.
// Usage : node scripts/niveaux-blocages.ts [--de 11] [--a 50] [--ordre marche|tenir] [--variante rangs]
//
// Chaque niveau est joué avec l'armée maximale (toutes les compétences, capacités pleines) en
// formation automatique. Toutes les 2 s de bataille, on relève la position de chaque unité (par
// identifiant stable). Une unité est « immobile » si, en MARCHE et hors attente, elle a bougé de
// moins de 1,5 en 20 s alors qu'il y a eu des ennemis sur le champ pendant ces 20 s, mais aucun à
// sa portée + 6.
// Une unité immobile est :
//  - « en file » si elle est serrée dans une foule de son camp (au moins 5 alliés dans le carré de
//    6 x 6 autour d'elle) : elle attend derrière un front qui combat, le long d'un mur vers une
//    porte, ou devant une brèche qu'on ouvre ;
//  - « bloquée » sinon (coincée seule contre un obstacle, ou sans but), ou si elle reste immobile
//    120 s d'affilée sans combattre, même dans une foule (bouchon qui ne se résorbe pas).
// La plus longue attente (immobile, sans combat) est relevée pour chaque niveau.
// « À portée » utilise la portée réelle de l'unité (améliorations comprises) : un tireur qui tire
// de loin n'est pas immobile.
// On relève aussi le temps de calcul par tick (moyenne et pire fenêtre de 2 s) et l'effectif
// simultané maximal. Sortie : un tableau par niveau ; code 1 si une unité reste bloquée.
import { CAMPAIGN } from '../src/data/campaign.ts';
import { ORDER_MARCHE, type OrderId } from '../src/data/combat.ts';
import { KIND_COUNT, UNITS } from '../src/data/units.ts';
import type { AutoVariant } from '../src/progress/autoformation.ts';
import { maxArmySetup } from '../src/progress/maxarmy.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { setupCapacity } from '../src/sim/setup.ts';
import { PHASE_EN_COURS } from '../src/sim/world.ts';
import { SIM } from '../src/data/battle.ts';

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const DE = Number(arg('--de') ?? 11);
const A = Number(arg('--a') ?? CAMPAIGN.length);
const ORDRE = (arg('--ordre') ?? 'marche') as OrderId;
const VARIANTE = (arg('--variante') ?? 'rangs') as AutoVariant;
const SAMPLE = 2; // s
const WINDOW = 20; // s
const MOVE = 1.5;
const LONG = 120; // s d'immobilité sans combat = bloquée même dans une foule
const PACK = 5; // alliés autour (carré de 6 x 6) = foule ou file d'attente
const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });


let stuckTotal = 0;
console.log(`Unités bloquées et coût de simulation, niveaux ${DE} à ${A} (armée maximale, ${VARIANTE}/${ORDRE})\n`);
console.log('Niv. | Unités (départ + vagues) | Max simultanées | Issue         | ms/tick moyen | ms/tick pire (2 s) | En file (max) | Plus longue attente | Bloquées');
console.log('-----|--------------------------|-----------------|---------------|---------------|--------------------|---------------|---------------------|---------');
for (const level of CAMPAIGN) {
  if (level.numero < DE || level.numero > A) continue;
  const setup = maxArmySetup(level, VARIANTE, ORDRE);
  const e = SimEngine.fromSetup(setup);
  const w = e.world;
  const cap = setupCapacity(setup);
  const slots = WINDOW / SAMPLE + 1;
  const hist = Array.from({ length: slots }, () => new Float32Array(cap * 2).fill(NaN));
  const stuck = new Set<number>();
  // Dernier instant où l'unité bougeait, combattait, tenait ou attendait (NaN = pas encore vue).
  const busy = new Float32Array(cap).fill(NaN);
  let longest = 0;
  let queueMax = 0;
  // Dernier instant où le camp adverse n'avait plus personne sur le champ (attente de vague).
  const lastEmpty = [-Infinity, -Infinity];
  const examples: string[] = [];
  const every = SAMPLE * SIM.tickHz;
  const maxTicks = Math.ceil(level.dureeMax * SIM.tickHz) + 1;
  let maxUnits = w.count;
  let worst = 0;
  let total = 0;
  let windowMs = 0;
  let sample = 0;
  // Grille grossière de présence ennemie (cases de 4) pour « un ennemi est-il à portée ? ».
  const G = 4;
  const gx = Math.ceil((w.maxX - w.minX) / G) + 1;
  const gy = Math.ceil((w.maxY - w.minY) / G) + 1;
  const near = [new Uint8Array(gx * gy), new Uint8Array(gx * gy)];
  // Grille fine (cases de 2) : nombre d'unités par camp, pour « serrée dans une foule ».
  const F = 2;
  const fx = Math.ceil((w.maxX - w.minX) / F) + 1;
  const fy = Math.ceil((w.maxY - w.minY) / F) + 1;
  const dens = [new Uint16Array(fx * fy), new Uint16Array(fx * fy)];
  while (w.phase === PHASE_EN_COURS && w.tick < maxTicks) {
    const t0 = performance.now();
    e.step();
    const dt = performance.now() - t0;
    e.events.clear();
    total += dt;
    windowMs += dt;
    maxUnits = Math.max(maxUnits, w.count);
    for (let t = 0; t < 2; t++) if (w.alive[1 - t] === 0) lastEmpty[t] = w.time;
    if (w.tick % every !== 0) continue;
    worst = Math.max(worst, windowMs / every);
    windowMs = 0;
    for (const g of near) g.fill(0);
    for (const g of dens) g.fill(0);
    for (let i = 0; i < w.count; i++) {
      const cx = Math.floor((w.posX[i]! - w.minX) / G);
      const cy = Math.floor((w.posY[i]! - w.minY) / G);
      near[w.team[i]!]![cy * gx + cx] = 1;
      const d = dens[w.team[i]!]!;
      const c = Math.floor((w.posY[i]! - w.minY) / F) * fx + Math.floor((w.posX[i]! - w.minX) / F);
      d[c] = d[c]! + 1;
    }
    let queue = 0;
    const cur = hist[sample % slots]!;
    const old = hist[(sample + 1) % slots]!; // il y a WINDOW secondes
    cur.fill(NaN);
    for (let i = 0; i < w.count; i++) {
      const id = w.uid[i]!;
      const x = w.posX[i]!;
      const y = w.posY[i]!;
      cur[id * 2] = x;
      cur[id * 2 + 1] = y;
      if (Number.isNaN(busy[id]!)) busy[id] = w.time; // vient d'apparaître
      const marching = w.uOrder[i] === ORDER_MARCHE && w.tick >= w.waitUntil[i]!;
      const ox = old[id * 2]!;
      const oy = old[id * 2 + 1]!;
      if (!marching || w.time - lastEmpty[w.team[i]!]! < WINDOW || Number.isNaN(ox) || Math.hypot(x - ox, y - oy) >= MOVE) {
        busy[id] = w.time;
        continue;
      }
      // Un ennemi à portée + 6 ? (sa cible, ou les cases voisines dans la grille grossière)
      const reach = w.tRange[w.team[i]! * KIND_COUNT + w.kind[i]!]! + 6;
      const tg = w.target[i]!;
      let engaged = tg >= 0 && Math.hypot(w.posX[tg]! - x, w.posY[tg]! - y) <= reach + w.radius[i]! + w.radius[tg]!;
      const r = Math.ceil(reach / G);
      const cx = Math.floor((x - w.minX) / G);
      const cy = Math.floor((y - w.minY) / G);
      const foe = near[1 - w.team[i]!]!;
      for (let yy = Math.max(0, cy - r); yy <= Math.min(gy - 1, cy + r) && !engaged; yy++) {
        for (let xx = Math.max(0, cx - r); xx <= Math.min(gx - 1, cx + r); xx++) {
          if (foe[yy * gx + xx]) {
            engaged = true;
            break;
          }
        }
      }
      if (engaged) {
        busy[id] = w.time;
        continue;
      }
      // Immobile et sans combat depuis au moins WINDOW secondes ?
      const idle = w.time - busy[id]!;
      if (idle < WINDOW) continue;
      longest = Math.max(longest, idle);
      // Serrée dans une foule de son camp ?
      const own = dens[w.team[i]!]!;
      const ix = Math.floor((x - w.minX) / F);
      const iy = Math.floor((y - w.minY) / F);
      let allies = -1;
      for (let yy = Math.max(0, iy - 1); yy <= Math.min(fy - 1, iy + 1); yy++) {
        for (let xx = Math.max(0, ix - 1); xx <= Math.min(fx - 1, ix + 1); xx++) allies += own[yy * fx + xx]!;
      }
      const long = idle >= LONG;
      if (allies >= PACK && !long) {
        queue++;
        continue;
      }
      const why = long ? `bouchon de ${fr(idle, 0)} s` : 'seule';
      if (!stuck.has(id) && examples.length < 4) examples.push(`${w.team[i] === 0 ? 'joueur' : 'ennemi'} ${UNITS[w.kind[i]!]!.id} (${fr(x, 1)}, ${fr(y, 1)}) à ${fr(w.time, 0)} s, ${why}`);
      stuck.add(id);
    }
    queueMax = Math.max(queueMax, queue);
    sample++;
  }
  const phase = w.phase === PHASE_EN_COURS ? 3 : w.phase;
  const issue = ['en cours', 'victoire magenta', 'victoire cyan', 'égalité'][phase]!;
  const totalUnits = setup.armies.reduce((a, b) => a + b.counts.reduce((x, y) => x + y, 0), 0);
  const waves = e.waveUnits;
  stuckTotal += stuck.size;
  console.log(
    [
      String(level.numero).padStart(4),
      `${fr(totalUnits)}${waves > 0 ? ` + ${fr(waves)}` : ''}`.padStart(24),
      fr(maxUnits).padStart(15),
      `${issue} ${fr(w.time, 0)} s`.padEnd(13),
      fr(total / Math.max(1, w.tick), 2).padStart(13),
      fr(worst, 2).padStart(18),
      fr(queueMax).padStart(13),
      (longest > 0 ? `${fr(longest, 0)} s` : '-').padStart(19),
      String(stuck.size),
    ].join(' | '),
  );
  if (examples.length > 0) console.log(`       ex. : ${examples.join(' ; ')}`);
}
console.log(stuckTotal === 0 ? '\nAucune unité bloquée.' : `\n${stuckTotal} unité(s) bloquée(s) au total.`);
process.exitCode = stuckTotal === 0 ? 0 : 1;
