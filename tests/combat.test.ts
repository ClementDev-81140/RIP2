import { describe, expect, it } from 'vitest';
import { DUEL_PRESETS, FIELD, type DuelArmy } from '../src/data/battle.ts';
import { CHARGE, PROJ_CARREAU, PROJ_FLECHE, ROI } from '../src/data/combat.ts';
import { TEAM_ENEMY, TEAM_PLAYER } from '../src/data/colors.ts';
import { DAMAGE_MULT, KIND_COUNT, UNITS, kindIndex, type ShapeId } from '../src/data/units.ts';
import { runBattle } from '../src/sim/battle.ts';
import { interceptTime } from '../src/sim/combat.ts';
import { formatArmySpec, formatDuelQuery, parseArmySpec, parseDuelQuery } from '../src/sim/duelspec.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { EVENT_FLOATS, EV_EXPLOSION, EV_MORT } from '../src/sim/events.ts';
import { demoSetup, duelSetup } from '../src/sim/setup.ts';
import { PHASE_EN_COURS, PHASE_VICTOIRE_JOUEUR, PHASE_VICTOIRE_ENNEMI, type World } from '../src/sim/world.ts';
import { customEngine, stateHash } from './helpers.ts';

const k = (id: ShapeId): number => kindIndex(id);
const mult = (a: ShapeId, d: ShapeId): number => DAMAGE_MULT[k(a) * KIND_COUNT + k(d)]!;

/** Armée d'une seule forme pour `budget` or, en MARCHE, sans Roi. */
function army(id: ShapeId, budget: number): DuelArmy {
  const u = UNITS[k(id)]!;
  return { units: { [id]: Math.floor(budget / u.or) }, ordre: 'marche', roi: false };
}

/** Victoires de `a` contre `b` sur plusieurs graines, des deux côtés du champ. */
function wins(a: DuelArmy, b: DuelArmy, seeds: readonly number[]): { won: number; games: number } {
  let won = 0;
  let games = 0;
  for (const s of seeds) {
    if (runBattle(duelSetup(a, b, s)).winner === 'joueur') won++;
    if (runBattle(duelSetup(b, a, s)).winner === 'ennemi') won++;
    games += 2;
  }
  return { won, games };
}

function teamStats(w: World, team: number): { meanX: number; width: number; n: number; drift: number } {
  let sx = 0;
  let n = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let drift = 0;
  for (let i = 0; i < w.count; i++) {
    if (w.team[i] !== team) continue;
    sx += w.posX[i]!;
    n++;
    minY = Math.min(minY, w.posY[i]!);
    maxY = Math.max(maxY, w.posY[i]!);
    drift += Math.hypot(w.posX[i]! - w.anchorX[i]!, w.posY[i]! - w.anchorY[i]!);
  }
  return { meanX: sx / n, width: maxY - minY, n, drift: drift / n };
}

describe('Données des unités (cahier §3)', () => {
  it('reprend les multiplicateurs annoncés', () => {
    expect(mult('triangle', 'carre')).toBeCloseTo(1.75 * 0.7, 5);
    expect(mult('losange', 'triangle')).toBeCloseTo(1.5, 5);
    expect(mult('triangle', 'losange')).toBeCloseTo(0.55, 5);
    expect(mult('carre', 'losange')).toBeCloseTo(1.5, 5);
    expect(mult('losange', 'carre')).toBeCloseTo(0.35, 5);
    expect(mult('triangle', 'hexagone')).toBeCloseTo(0.3, 5);
    expect(mult('cercle', 'hexagone')).toBeCloseTo(0.8, 5);
    expect(mult('pentagone', 'hexagone')).toBeCloseTo(0.5, 5);
    expect(mult('chevron', 'hexagone')).toBeCloseTo(1.5 * 1.2, 5);
    expect(mult('chevron', 'cerfVolant')).toBeCloseTo(1.5 * 0.42, 5);
    expect(mult('triangle', 'cerfVolant')).toBeCloseTo(0.5, 5);
    expect(mult('cercle', 'cercle')).toBe(1);
  });
});

describe('Déterminisme', () => {
  it('même graine = même bataille (empreinte de l’état complet, tick par tick)', () => {
    const setup = demoSetup(1500, 4242, FIELD.ecartBanc);
    const a = SimEngine.fromSetup(setup);
    const b = SimEngine.fromSetup(setup);
    for (let t = 0; t < 400; t++) {
      a.step();
      b.step();
      if (t % 25 === 0) expect(stateHash(a)).toBe(stateHash(b));
    }
    expect(stateHash(a)).toBe(stateHash(b));
    expect(a.world.deaths).toBeGreaterThan(100); // le combat a bien eu lieu
  });

  it('un duel joué deux fois donne le même résultat, une autre graine en change le détail', () => {
    const p = DUEL_PRESETS.find((d) => d.id === 'marche-tenir')!;
    const r1 = runBattle(duelSetup(p.armees[0], p.armees[1], 7));
    const r2 = runBattle(duelSetup(p.armees[0], p.armees[1], 7));
    expect(r2).toEqual(r1);
    const h1 = SimEngine.fromSetup(duelSetup(p.armees[0], p.armees[1], 7));
    const h2 = SimEngine.fromSetup(duelSetup(p.armees[0], p.armees[1], 8));
    for (let t = 0; t < 30; t++) {
      h1.step();
      h2.step();
    }
    expect(stateHash(h1)).not.toBe(stateHash(h2));
  });
});

describe('Contres à coût égal (3 graines × 2 côtés)', () => {
  const seeds = [1, 2, 3];
  it('Triangles battent Carrés', () => {
    const r = wins(army('triangle', 300), army('carre', 300), seeds);
    expect(r.won).toBe(r.games);
  });
  it('Losanges battent Triangles', () => {
    const r = wins(army('losange', 300), army('triangle', 300), seeds);
    expect(r.won).toBe(r.games);
  });
  it('Carrés battent Losanges', () => {
    const r = wins(army('carre', 300), army('losange', 300), seeds);
    expect(r.won).toBe(r.games);
  });
});

describe('Ordres MARCHE et TENIR (cahier §4)', () => {
  const p = DUEL_PRESETS.find((d) => d.id === 'marche-tenir')!;

  it('TENIR garde sa position, sa largeur et sa profondeur ; MARCHE avance', () => {
    const e = SimEngine.fromSetup(duelSetup(p.armees[0], p.armees[1], 3));
    const w = e.world;
    const m0 = teamStats(w, TEAM_PLAYER);
    const t0 = teamStats(w, TEAM_ENEMY);
    for (let t = 0; t < 10 * 30; t++) e.step();
    const m1 = teamStats(w, TEAM_PLAYER);
    const t1 = teamStats(w, TEAM_ENEMY);
    expect(m1.meanX - m0.meanX).toBeGreaterThan(15); // MARCHE a avancé
    expect(Math.abs(t1.meanX - t0.meanX)).toBeLessThan(0.2); // TENIR n'a pas bougé
    expect(t1.drift).toBeLessThan(0.1);
    expect(Math.abs(t1.width - t0.width)).toBeLessThan(0.5);
  });

  it('MARCHE resserre son front avant le contact ; TENIR reste en place pendant la mêlée', () => {
    const e = SimEngine.fromSetup(duelSetup(p.armees[0], p.armees[1], 3));
    const w = e.world;
    const m0 = teamStats(w, TEAM_PLAYER);
    const t0 = teamStats(w, TEAM_ENEMY);
    for (let t = 0; t < 15 * 30; t++) e.step();
    expect(teamStats(w, TEAM_PLAYER).width).toBeLessThan(m0.width * 0.92);
    // Mêlée en cours (~25 s) : les unités TENIR restent près de leur place peinte.
    for (let t = 0; t < 10 * 30; t++) e.step();
    expect(w.deaths).toBeGreaterThan(100);
    const t1 = teamStats(w, TEAM_ENEMY);
    expect(t1.drift).toBeLessThan(1);
    expect(t1.width).toBeGreaterThan(t0.width * 0.9);
  });

  it('MARCHE continue d’avancer après le contact', () => {
    // Cercles en MARCHE contre Carrés en TENIR : le front magenta gagne du terrain dans la mêlée.
    const e = SimEngine.fromSetup(
      duelSetup(
        { units: { cercle: 300 }, ordre: 'marche', roi: false },
        { units: { cercle: 150 }, ordre: 'tenir', roi: false },
        5,
      ),
    );
    const w = e.world;
    let contactTick = -1;
    while (contactTick < 0 && w.tick < 900) {
      e.step();
      if (w.deaths > 0) contactTick = w.tick;
    }
    expect(contactTick).toBeGreaterThan(0);
    const x0 = teamStats(w, TEAM_PLAYER).meanX;
    for (let t = 0; t < 4 * 30; t++) e.step();
    expect(teamStats(w, TEAM_PLAYER).meanX).toBeGreaterThan(x0 + 1);
  });
});

describe('Roi', () => {
  it('10x PV et dégâts, un seul par armée', () => {
    const e = customEngine([
      ['cercle', TEAM_PLAYER, 0, 0],
      ['cercle', TEAM_PLAYER, 0, 3],
      ['carre', TEAM_PLAYER, 0, 6],
    ]);
    const w = e.world;
    w.crown(0);
    expect(w.hp[0]).toBe(UNITS[k('cercle')]!.pv * ROI.multPv);
    expect(w.dmgMult[0]).toBe(ROI.multDegats);
    w.crown(1);
    expect(w.king[0]).toBe(0);
    expect(w.hp[0]).toBe(UNITS[k('cercle')]!.pv);
    expect(w.king[1]).toBe(1);
    expect(w.kingIndex[TEAM_PLAYER]).toBe(1);
    expect(() => w.crown(2)).toThrow();
  });

  it('au combat, les alliés dans l’aura vont 30 % plus vite', () => {
    const e = customEngine(
      [
        ['cercle', TEAM_PLAYER, -100, 0], // Roi
        ['cercle', TEAM_PLAYER, -100, 3], // dans l'aura
        ['cercle', TEAM_PLAYER, -100, 40], // hors de l'aura
        ['cercle', TEAM_ENEMY, -88, 3], // ennemis à 12 : les deux alliés sont engagés
        ['cercle', TEAM_ENEMY, -88, 40],
      ],
      200,
    );
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1); // TENIR : les ennemis attendent
    w.crown(0);
    for (let t = 0; t < 30; t++) e.step();
    expect(w.target[1]).toBeGreaterThanOrEqual(0);
    expect(w.target[2]).toBeGreaterThanOrEqual(0);
    const near = w.posX[1]! + 100;
    const far = w.posX[2]! + 100;
    expect(near / far).toBeGreaterThan(1 + ROI.bonusVitesse - 0.05);
    expect(near / far).toBeLessThan(1 + ROI.bonusVitesse + 0.05);
  });

  it('hors combat, l’aura ne joue pas : la formation reste groupée', () => {
    expect(ROI.auraSeulementAuCombat).toBe(true);
    const e = customEngine(
      [
        ['cercle', TEAM_PLAYER, -100, 0], // Roi
        ['cercle', TEAM_PLAYER, -100, 3], // dans l'aura
        ['cercle', TEAM_PLAYER, -100, 40], // hors de l'aura
        ['cercle', TEAM_ENEMY, 100, 20], // ennemi lointain : personne n'est engagé
      ],
      200,
    );
    const w = e.world;
    w.crown(0);
    for (let t = 0; t < 30; t++) e.step();
    const near = w.posX[1]! + 100;
    const far = w.posX[2]! + 100;
    expect(far).toBeGreaterThan(1);
    expect(near / far).toBeGreaterThan(0.95);
    expect(near / far).toBeLessThan(1.05);
  });

  it('une armée de Cercles avec Roi bat la même armée sans Roi', () => {
    const p = DUEL_PRESETS.find((d) => d.id === 'roi')!;
    for (const s of [1, 2, 3]) expect(runBattle(duelSetup(p.armees[0], p.armees[1], s)).winner).toBe('joueur');
  });
});

describe('Projectiles simulés', () => {
  it('une flèche met du temps à arriver et peut être esquivée', () => {
    const e = customEngine([
      ['triangle', TEAM_PLAYER, -8, 0],
      ['cercle', TEAM_ENEMY, 8, 0],
    ]);
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1); // TENIR : la cible ne bouge pas d'elle-même
    w.setTeamOrder(TEAM_PLAYER, 1);
    let fired = -1;
    for (let t = 0; t < 120 && fired < 0; t++) {
      e.step();
      if (e.projectiles.count > 0) fired = t;
    }
    expect(fired).toBeGreaterThanOrEqual(0);
    expect(e.projectiles.type[0]).toBe(PROJ_FLECHE);
    expect(w.hp[1]).toBe(UNITS[k('cercle')]!.pv); // pas encore touché
    // La cible fait un pas de côté : la flèche tombe dans le vide.
    w.posY[1] = 5;
    w.anchorY[1] = 5;
    w.cooldown[0] = 99;
    for (let t = 0; t < 60; t++) e.step();
    expect(e.projectiles.count).toBe(0);
    expect(w.hp[1]).toBe(UNITS[k('cercle')]!.pv);
  });

  it('une flèche non esquivée touche après son temps de vol', () => {
    // Cible large (Hexagone) : la dispersion du tir ne la fait pas manquer.
    const e = customEngine([
      ['triangle', TEAM_PLAYER, -8, 0],
      ['hexagone', TEAM_ENEMY, 8, 0],
    ]);
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1);
    w.setTeamOrder(TEAM_PLAYER, 1);
    w.cooldown[1] = 999;
    const hp0 = w.hp[1]!;
    let fired = -1;
    let hitAt = -1;
    for (let t = 0; t < 200 && hitAt < 0; t++) {
      e.step();
      if (fired < 0 && e.projectiles.count > 0) fired = t;
      if (w.hp[1]! < hp0) hitAt = t;
    }
    expect(fired).toBeGreaterThanOrEqual(0);
    // ~15 unités à 16 u/s : un peu moins d'une seconde de vol.
    expect(hitAt - fired).toBeGreaterThanOrEqual(20);
    expect(hp0 - w.hp[1]!).toBeCloseTo(UNITS[k('triangle')]!.degats * mult('triangle', 'hexagone'), 4);
  });

  it('le carreau du Chevron traverse jusqu’à 6 ennemis alignés', () => {
    const units: [ShapeId, number, number, number][] = [['chevron', TEAM_PLAYER, -20, 0]];
    for (let i = 0; i < 9; i++) units.push(['cercle', TEAM_ENEMY, -4 + i * 1.0, 0]);
    const e = customEngine(units);
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1);
    w.setTeamOrder(TEAM_PLAYER, 1);
    w.cooldown[0] = 0;
    let shots = 0;
    for (let t = 0; t < 30; t++) {
      e.step();
      if (e.projectiles.count > 0 && e.projectiles.type[0] === PROJ_CARREAU) shots = 1;
    }
    expect(shots).toBe(1);
    expect(UNITS[k('chevron')]!.perforation).toBe(6);
    expect(w.alive[TEAM_ENEMY]).toBe(9 - 6); // 400 dégâts : chaque Cercle traversé meurt
  });

  it('le boulet du Pentagone fait des dégâts de zone et une explosion', () => {
    const units: [ShapeId, number, number, number][] = [['pentagone', TEAM_PLAYER, -30, 0]];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) units.push(['carre', TEAM_ENEMY, 6 + i * 1.0, -2 + j * 1.0]);
    const e = customEngine(units);
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1);
    w.setTeamOrder(TEAM_PLAYER, 1);
    w.cooldown[0] = 0;
    let explosions = 0;
    for (let t = 0; t < 120 && explosions === 0; t++) {
      e.step();
      for (let v = 0; v < e.events.count; v++) if (e.events.data[v * EVENT_FLOATS] === EV_EXPLOSION) explosions++;
      e.events.clear();
    }
    expect(explosions).toBe(1);
    let damaged = 0;
    for (let i = 0; i < w.count; i++) if (w.team[i] === TEAM_ENEMY && w.hp[i]! < UNITS[k('carre')]!.pv) damaged++;
    expect(damaged + (25 - w.alive[TEAM_ENEMY]!)).toBeGreaterThanOrEqual(5);
  });

  it('l’Hexagone frappe en zone au corps à corps', () => {
    const units: [ShapeId, number, number, number][] = [['hexagone', TEAM_PLAYER, 0, 0]];
    for (let j = 0; j < 4; j++) units.push(['cercle', TEAM_ENEMY, 1.6, -1.5 + j * 1.0]);
    const e = customEngine(units);
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1);
    w.setTeamOrder(TEAM_PLAYER, 1);
    w.cooldown[0] = 0;
    for (let i = 1; i < w.count; i++) w.cooldown[i] = 99; // les Cercles ne ripostent pas
    e.step();
    expect(w.alive[TEAM_ENEMY]).toBeLessThanOrEqual(2); // 14 dégâts : au moins 2 Cercles tués d'un coup
  });

  it('les flèches réservées sont toutes libérées (aucune fuite de « dégâts en vol »)', () => {
    const e = SimEngine.fromSetup(duelSetup(army('triangle', 300), army('carre', 300), 2));
    const w = e.world;
    while (w.phase === PHASE_EN_COURS && w.tick < 9000) e.step();
    for (let t = 0; t < 90; t++) e.step();
    expect(e.projectiles.count).toBe(0);
    for (let i = 0; i < w.count; i++) expect(w.incoming[i]).toBe(0);
  });
});

describe('Charge de cavalerie', () => {
  /** Dégâts du premier coup d'un Losange sur un Carré immobile, lancé de loin ou non. */
  function firstHit(startX: number): number {
    const e = customEngine([
      ['losange', TEAM_PLAYER, startX, 0],
      ['carre', TEAM_ENEMY, 0, 0],
    ]);
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1);
    w.cooldown[1] = 999; // le Carré ne frappe pas
    w.cooldown[0] = 0;
    const hp0 = w.hp[1]!;
    for (let t = 0; t < 300; t++) {
      e.step();
      if (w.hp[1]! < hp0) return hp0 - w.hp[1]!;
    }
    return 0;
  }

  it('un Losange lancé frappe CHARGE.degats fois plus fort', () => {
    const base = UNITS[k('losange')]!.degats * mult('losange', 'carre');
    expect(firstHit(-1.2)).toBeCloseTo(base, 4);
    expect(firstHit(-20)).toBeCloseTo(base * CHARGE.degats, 4);
  });

  it('la charge repousse la cible', () => {
    const e = customEngine([
      ['losange', TEAM_PLAYER, -12, 0],
      ['cercle', TEAM_ENEMY, 0, 0],
    ]);
    const w = e.world;
    w.setTeamOrder(TEAM_ENEMY, 1);
    w.cooldown[1] = 999;
    w.hp[1] = 1000; // survit au choc pour qu'on mesure le recul
    let maxPush = 0;
    for (let t = 0; t < 200; t++) {
      e.step();
      maxPush = Math.max(maxPush, w.posX[1]!);
    }
    expect(maxPush).toBeGreaterThan(0.3);
  });
});

describe('Fin de bataille', () => {
  it('déclare le vainqueur et tient les comptes de valeur', () => {
    const e = SimEngine.fromSetup(duelSetup(army('carre', 300), army('losange', 300), 1));
    const w = e.world;
    let deathsEv = 0;
    while (w.phase === PHASE_EN_COURS && w.tick < 9000) {
      e.step();
      for (let v = 0; v < e.events.count; v++) if (e.events.data[v * EVENT_FLOATS] === EV_MORT) deathsEv++;
      e.events.clear();
    }
    expect([PHASE_VICTOIRE_JOUEUR, PHASE_VICTOIRE_ENNEMI]).toContain(w.phase);
    let v0 = 0;
    for (let i = 0; i < w.count; i++) if (w.team[i] === TEAM_PLAYER) v0 += UNITS[w.kind[i]!]!.or;
    expect(w.value[TEAM_PLAYER]).toBe(v0);
    expect(w.startValue[TEAM_PLAYER]).toBe(300);
    expect(deathsEv).toBe(w.deaths);
    expect(w.alive[w.phase === PHASE_VICTOIRE_JOUEUR ? TEAM_ENEMY : TEAM_PLAYER]).toBe(0);
  });

  it('égalité à la limite de temps', () => {
    const r = runBattle({ ...duelSetup(army('cercle', 50), army('cercle', 50), 1), maxTime: 2 });
    expect(r.winner).toBe('egalite');
    expect(r.time).toBeLessThanOrEqual(2.05);
  });
});

describe('Visée', () => {
  it('interceptTime rejoint une cible en mouvement', () => {
    const dx = 14;
    const dy = 3;
    const vx = -2;
    const vy = 1;
    const s = 16;
    const t = interceptTime(dx, dy, vx, vy, s);
    expect(Math.hypot(dx + vx * t, dy + vy * t)).toBeCloseTo(s * t, 4);
    expect(interceptTime(10, 0, 0, 0, 5)).toBeCloseTo(2, 6);
  });
});

describe('Description des duels (adresse et npm run sim)', () => {
  it('lit et réécrit une composition', () => {
    expect(parseArmySpec('triangle:100,carre:20')).toEqual({ triangle: 100, carre: 20 });
    expect(formatArmySpec({ carre: 20, triangle: 100 })).toBe('carre:20,triangle:100');
    expect(() => parseArmySpec('dodecagone:3')).toThrow(/Forme inconnue/);
  });

  it('aller-retour de l’adresse ?duel=', () => {
    const armies: [DuelArmy, DuelArmy] = [
      { units: { cercle: 50, losange: 10 }, ordre: 'tenir', roi: true },
      { units: { triangle: 30 }, ordre: 'marche', roi: false },
    ];
    const q = formatDuelQuery(armies, 99);
    const back = parseDuelQuery(q)!;
    expect(back.seed).toBe(99);
    expect(back.armies[0]).toEqual(armies[0]);
    expect(back.armies[1]).toEqual(armies[1]);
    expect(parseDuelQuery('?bench=100')).toBeNull();
  });
});
