// Étape 5 : niveaux 11 à 50 (JSON), terrain (rivières, ponts, bâtiments, rochers), vagues, objectif « tenir ».
import { describe, expect, it } from 'vitest';
import { CAMPAIGN, hasCity, levelLayout } from '../src/data/campaign.ts';
import { ORDER_MARCHE, ORDER_TENIR, ORDRES_GROUPE } from '../src/data/combat.ts';
import { parseLevel } from '../src/data/levels/index.ts';
import { TERRAIN, TERRAIN_TYPES, WALL_TYPES, type WallRect } from '../src/data/terrain.ts';
import { UNITS, kindIndex } from '../src/data/units.ts';
import { enemyFormation, enemySummary, placedWaves, waveSetups } from '../src/prep/battle.ts';
import { footprint } from '../src/prep/formation.ts';
import { autoFormation } from '../src/progress/autoformation.ts';
import { campaignSetup } from '../src/progress/battle.ts';
import { perksOfSave } from '../src/progress/economy.ts';
import { newSave } from '../src/progress/save.ts';
import { runBattle } from '../src/sim/battle.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { type BattleSetup, armyFromPlacements, setupCapacity } from '../src/sim/setup.ts';
import { WALL_EAU, WALL_PONT, wallCells } from '../src/sim/walls.ts';
import { PHASE_EN_COURS, PHASE_VICTOIRE_JOUEUR } from '../src/sim/world.ts';

const k = kindIndex;
const FIELD = { minX: -40, minY: -30, maxX: 40, maxY: 30 };
const typeName = (code: number) => WALL_TYPES[code - 1]!;

function setup(magenta: number[], cyan: number[], orders: [number, number], rects: readonly WallRect[] = [], extra: Partial<BattleSetup> = {}): BattleSetup {
  return {
    seed: 7,
    maxTime: 0,
    field: FIELD,
    ...(rects.length > 0 ? { walls: { rects, owner: 1 } } : {}),
    armies: [armyFromPlacements(magenta, orders[0], -1), armyFromPlacements(cyan, orders[1], -1)],
    ...extra,
  };
}

describe('Campagne : 50 niveaux décrits en JSON (cahier §9)', () => {
  it('50 niveaux numérotés dans l’ordre, identifiants uniques', () => {
    expect(CAMPAIGN.length).toBe(50);
    CAMPAIGN.forEach((l, i) => {
      expect(l.numero).toBe(i + 1);
      expect(l.id).toBe(`n${String(i + 1).padStart(2, '0')}`);
    });
    expect(new Set(CAMPAIGN.map((l) => l.id)).size).toBe(50);
  });

  it('villes aux niveaux 10, 20, 30, 40 et 50 (et seulement là)', () => {
    const cities = CAMPAIGN.filter(hasCity).map((l) => l.numero);
    for (const n of [10, 20, 30, 40, 50]) expect(cities).toContain(n);
    // D'autres niveaux ont des redoutes (fortifications) : les villes complètes ont une enceinte et le Roi.
    for (const n of [20, 30, 40, 50]) expect(CAMPAIGN[n - 1]!.terrain!.filter((r) => r.type === 'porte').length).toBeGreaterThanOrEqual(2);
  });

  it('thèmes : rivières et flancs refusés (11-20), vagues (21-30), couloirs et fortifications (31-40)', () => {
    const band = (a: number, b: number) => CAMPAIGN.slice(a - 1, b);
    const hasType = (l: (typeof CAMPAIGN)[number], t: string) => (l.terrain ?? []).some((r) => r.type === t);
    expect(band(11, 20).filter((l) => hasType(l, 'eau') && hasType(l, 'pont')).length).toBeGreaterThanOrEqual(5);
    expect(band(11, 20).filter((l) => l.blocs.some((b) => b.ordre !== undefined || b.attente !== undefined || b.trajet !== undefined)).length).toBeGreaterThanOrEqual(3);
    expect(band(21, 30).filter((l) => (l.vagues?.length ?? 0) >= 2).length).toBeGreaterThanOrEqual(9);
    expect(band(21, 30).some((l) => l.objectif === 'survivre')).toBe(true);
    expect(band(31, 40).filter((l) => hasType(l, 'batiment') || hasType(l, 'roc') || hasType(l, 'mur')).length).toBeGreaterThanOrEqual(7);
  });

  it('valeurs ennemies : repères du cahier (15 : 4 620 ; 20 : 11 613 ; 25 : 24 012) à 5 % près, puis croissantes', () => {
    const v = (n: number) => enemySummary(CAMPAIGN[n - 1]!).value;
    expect(Math.abs(v(15) / 4620 - 1)).toBeLessThan(0.05);
    expect(Math.abs(v(20) / 11613 - 1)).toBeLessThan(0.05);
    expect(Math.abs(v(25) / 24012 - 1)).toBeLessThan(0.05);
    // Croissance d'un niveau « à anéantir » au suivant (les niveaux « tenir » ont leur propre dosage).
    const plain = CAMPAIGN.filter((l) => l.numero >= 10 && l.objectif !== 'survivre').map((l) => enemySummary(l).value);
    for (let i = 1; i < plain.length; i++) expect(plain[i]!).toBeGreaterThan(plain[i - 1]! * 0.9);
    // Les grandes batailles approchent 30 000 unités avec l'armée du joueur (≈ 4 000 au maximum).
    expect(Math.max(...CAMPAIGN.map((l) => enemySummary(l).count))).toBeGreaterThan(20_000);
  });

  it('primes : fixées aux niveaux 1 à 10, montantes jusqu’au niveau 20, puis descendantes', () => {
    // Niveaux 1 à 10 : primes fixées à la main (RETOURS_EQUILIBRAGE). Ensuite, l'or vient surtout des
    // ennemis tués : la prime monte jusqu'au niveau 20, puis redescend (part d'or, docs/PROGRESSION.md).
    expect(CAMPAIGN.slice(0, 10).map((l) => l.prime)).toEqual([30, 80, 100, 80, 100, 120, 140, 170, 200, 250]);
    for (let i = 10; i < 20; i++) expect(CAMPAIGN[i]!.prime, CAMPAIGN[i]!.id).toBeGreaterThan(CAMPAIGN[i - 1]!.prime);
    for (let i = 20; i < CAMPAIGN.length; i++) expect(CAMPAIGN[i]!.prime, CAMPAIGN[i]!.id).toBeLessThanOrEqual(CAMPAIGN[i - 1]!.prime);
    expect(Math.min(...CAMPAIGN.slice(10).map((l) => l.prime))).toBeGreaterThan(0);
  });

  it('chaque bloc ennemi est posé en entier, sur aucun obstacle, dans le champ ; le terrain laisse la zone du joueur libre', () => {
    for (const l of CAMPAIGN) {
      const lay = levelLayout(l);
      const c = lay.champ;
      const zj = lay.zoneJoueur;
      for (const z of [zj, lay.zoneEnnemie]) {
        expect(z.minX >= c.minX && z.maxX <= c.maxX && z.minY >= c.minY && z.maxY <= c.maxY, `${l.id} : zone dans le champ`).toBe(true);
      }
      const cells = wallCells(l.terrain ?? [], c.minX, c.minY, c.maxX, c.maxY);
      const h = TERRAIN.case / 2;
      const blocked = cells.filter((w) => TERRAIN_TYPES[typeName(w.type)].marche);
      for (const w of blocked) {
        const inZone = w.x + h > zj.minX && w.x - h < zj.maxX && w.y + h > zj.minY && w.y - h < zj.maxY;
        expect(inZone, `${l.id} : terrain dans la zone du joueur (${w.x}, ${w.y})`).toBe(false);
      }
      const wanted = l.blocs.reduce((a, b) => a + b.profondeur * b.largeur, 0);
      const f = enemyFormation(l);
      expect(f.count, `${l.id} : blocs posés en entier`).toBe(wanted);
      const placements = [...f.toPlacements().placements, ...placedWaves(l).flatMap((v) => v.formation.toPlacements().placements)];
      const waveWanted = (l.vagues ?? []).reduce((a, v) => a + v.blocs.reduce((s, b) => s + b.profondeur * b.largeur, 0), 0);
      expect(placements.length / 3, `${l.id} : vagues posées en entier`).toBe(wanted + waveWanted);
      for (let i = 0; i < placements.length; i += 3) {
        const r = UNITS[placements[i]!]!.rayon;
        const x = placements[i + 1]!;
        const y = placements[i + 2]!;
        expect(x - r >= c.minX && x + r <= c.maxX && y - r >= c.minY && y + r <= c.maxY, `${l.id} : unité dans le champ`).toBe(true);
        for (const w of blocked) {
          const apart = x + r <= w.x - h || x - r >= w.x + h || y + r <= w.y - h || y - r >= w.y + h;
          if (!apart) expect.fail(`${l.id} : unité (${x}, ${y}) sur un obstacle (${w.x}, ${w.y})`);
        }
      }
      const grouped = l.blocs.filter((b) => b.ordre !== undefined || b.attente !== undefined || b.trajet !== undefined).length;
      expect(grouped).toBeLessThanOrEqual(ORDRES_GROUPE.groupesMax);
    }
  });

  it('chaque bloc ennemi peut rejoindre la zone du joueur à pied (ponts, portes et murs destructibles compris)', () => {
    for (const l of CAMPAIGN) {
      if (!l.terrain) continue;
      const c = levelLayout(l).champ;
      const s = TERRAIN.case;
      const cols = Math.ceil((c.maxX - c.minX) / s);
      const rows = Math.ceil((c.maxY - c.minY) / s);
      const wall = new Uint8Array(cols * rows);
      for (const w of wallCells(l.terrain, c.minX, c.minY, c.maxX, c.maxY)) {
        const t = TERRAIN_TYPES[typeName(w.type)];
        if (t.marche && !t.destructible) wall[Math.floor((w.y - c.minY) / s) * cols + Math.floor((w.x - c.minX) / s)] = 1;
      }
      // Parcours en largeur depuis la zone du joueur.
      const zj = levelLayout(l).zoneJoueur;
      const seen = new Uint8Array(cols * rows);
      const queue: number[] = [];
      for (let cy = 0; cy < rows; cy++) {
        for (let cx = 0; cx < cols; cx++) {
          const x = c.minX + (cx + 0.5) * s;
          const y = c.minY + (cy + 0.5) * s;
          if (x > zj.minX && x < zj.maxX && y > zj.minY && y < zj.maxY && !wall[cy * cols + cx]) {
            seen[cy * cols + cx] = 1;
            queue.push(cy * cols + cx);
          }
        }
      }
      while (queue.length > 0) {
        const cell = queue.pop()!;
        const cx = cell % cols;
        const cy = Math.floor(cell / cols);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const n = ny * cols + nx;
          if (seen[n] || wall[n]) continue;
          seen[n] = 1;
          queue.push(n);
        }
      }
      for (const b of l.blocs) {
        const cell = Math.floor((b.y - c.minY) / s) * cols + Math.floor((b.x - c.minX) / s);
        expect(seen[cell], `${l.id} : bloc ${b.forme} (${b.x}, ${b.y}) inaccessible`).toBe(1);
      }
    }
  });

  it('un fichier de niveau incorrect est refusé avec un message clair', () => {
    expect(() => parseLevel({ numero: 1, id: 'x', nom: 'X', description: 'd', ordre: 'marche', prime: 1, dureeMax: 60, blocs: [{ forme: 'cercle', x: 0, y: 0, profondeur: 1, largeur: 1 }] })).toThrow(/plafondHeroique/);
    expect(() => parseLevel({ numero: 1, id: 'x', nom: 'X', description: 'd', ordre: 'charger', prime: 1, plafondHeroique: 1, dureeMax: 60, blocs: [] })).toThrow(/au moins un bloc/);
    expect(() =>
      parseLevel({ numero: 1, id: 'x', nom: 'X', description: 'd', ordre: 'marche', prime: 1, partOr: 1.5, plafondHeroique: 1, dureeMax: 60, blocs: [{ forme: 'cercle', x: 0, y: 0, profondeur: 1, largeur: 1 }] }),
    ).toThrow(/partOr/);
    expect(() =>
      parseLevel({ numero: 1, id: 'x', nom: 'X', description: 'd', ordre: 'charger', prime: 1, plafondHeroique: 1, dureeMax: 60, blocs: [{ forme: 'cercle', x: 0, y: 0, profondeur: 1, largeur: 1 }] }),
    ).toThrow(/ordre inconnu/);
    expect(() =>
      parseLevel({ numero: 1, id: 'x', nom: 'X', description: 'd', ordre: 'marche', prime: 1, plafondHeroique: 1, dureeMax: 60, blocs: [{ forme: 'etoile', x: 0, y: 0, profondeur: 1, largeur: 1 }] }),
    ).toThrow(/forme inconnue/);
    expect(() =>
      parseLevel({
        numero: 1, id: 'x', nom: 'X', description: 'd', ordre: 'marche', prime: 1, plafondHeroique: 1, dureeMax: 60,
        blocs: [{ forme: 'cercle', x: 0, y: 0, profondeur: 1, largeur: 1 }], terrain: [{ type: 'lave', x0: 0, y0: 0, x1: 1, y1: 1 }],
      }),
    ).toThrow(/terrain inconnu/);
  });
});

describe('Terrain : rivières, ponts, bâtiments', () => {
  const river: WallRect[] = [
    { type: 'eau', x0: -2, y0: -30, x1: 2, y1: 30 },
    { type: 'pont', x0: -2, y0: 14, x1: 2, y1: 20 },
  ];

  it('améliorations ennemies : appliquées à l’ennemi seul dès le niveau 21, identifiants contrôlés', () => {
    for (const l of CAMPAIGN) {
      if (l.numero <= 20) expect(l.ameliorations ?? []).toEqual([]);
      else expect(l.ameliorations?.length ?? 0).toBeGreaterThan(0);
    }
    const lvl = CAMPAIGN[44]!;
    const perks = perksOfSave(newSave());
    const s = campaignSetup(autoFormation([50, 0, 0, 0, 0, 0, 0, 0], 'rangs', false, levelLayout(lvl).zoneJoueur), enemyFormation(lvl), lvl, 'marche', perks, []);
    expect(s.mods?.[1]).not.toBeNull();
    expect(s.mods?.[1]?.forme.cadence[kindIndex('triangle')]).toBeGreaterThan(1);
    const base = { numero: 1, id: 'x', nom: 'X', description: 'd', ordre: 'marche', prime: 1, plafondHeroique: 1, dureeMax: 60, blocs: [{ forme: 'cercle', x: 0, y: 0, profondeur: 1, largeur: 1 }] };
    expect(() => parseLevel({ ...base, ameliorations: ['inconnue'] })).toThrow(/amélioration inconnue/);
    expect(() => parseLevel({ ...base, ameliorations: ['ccap1'] })).toThrow(/sans objet/);
    expect(() => parseLevel({ ...base, ameliorations: ['c_mitosis'] })).toThrow(/sans objet/);
    expect(parseLevel({ ...base, ameliorations: ['t_rapid'] }).ameliorations).toEqual(['t_rapid']);
  });

  it('le pont posé sur l’eau l’emporte ; l’eau arrête la marche mais pas les tirs', () => {
    const cells = wallCells(river, FIELD.minX, FIELD.minY, FIELD.maxX, FIELD.maxY);
    expect(cells.some((c) => c.type === WALL_PONT)).toBe(true);
    const e = SimEngine.fromSetup(setup([k('cercle'), -20, 0], [k('cercle'), 20, 0], [ORDER_TENIR, ORDER_TENIR], river));
    const wl = e.walls;
    const water = wl.cellAt(0, 0);
    const bridge = wl.cellAt(0, 17);
    expect(wl.type[water]).toBe(WALL_EAU);
    expect(wl.solidFor(0, water) && wl.solidFor(1, water)).toBe(true);
    expect(wl.blocksShot(0, water)).toBe(false);
    expect(wl.solidFor(0, bridge)).toBe(false);
    expect(wl.attackableBy(0, water)).toBe(false);
    expect(wl.lineClear(0, -10, 0, 10, 0)).toBe(true); // tir par-dessus l'eau
    expect(wl.lineClear(0, -10, 0, 10, 0, true)).toBe(false); // mais pas à pied
  });

  it('une unité traverse la rivière par le pont, sans jamais marcher dans l’eau', () => {
    const e = SimEngine.fromSetup(setup([k('losange'), -14, -10], [k('cercle'), 14, -10], [ORDER_MARCHE, ORDER_TENIR], river));
    const w = e.world;
    let wet = 0;
    let maxY = -Infinity;
    for (let t = 0; t < 60 * 30 && w.phase === PHASE_EN_COURS; t++) {
      e.step();
      for (let i = 0; i < w.count; i++) {
        if (e.walls.solidFor(w.team[i]!, e.walls.cellAt(w.posX[i]!, w.posY[i]!))) wet++;
        if (w.team[i] === 0) maxY = Math.max(maxY, w.posY[i]!);
      }
    }
    expect(wet).toBe(0);
    expect(maxY).toBeGreaterThan(12); // passée par le pont (y 14..20)
    expect(w.alive[1]).toBe(0);
  });

  it('un bâtiment arrête les carreaux d’arbalète sans être abîmé', () => {
    // Un bâtiment entre deux lignes : les tireurs (Triangles) ne voient pas leur cible derrière.
    const rects: WallRect[] = [{ type: 'batiment', x0: -2, y0: -10, x1: 2, y1: 10 }];
    const e = SimEngine.fromSetup(setup([k('triangle'), -8, 0], [k('carre'), 8, 0], [ORDER_TENIR, ORDER_TENIR], rects, { maxTime: 10 }));
    for (let t = 0; t < 10 * 30; t++) e.step();
    expect(e.world.hp[e.world.team[0] === 1 ? 0 : 1]).toBeGreaterThan(0);
    const wl = e.walls;
    for (const c of wl.list) expect(wl.hp[c]).toBe(wl.maxHp[c]);
    expect(wl.attackableBy(0, wl.cellAt(0, 0))).toBe(false);
  });
});

describe('Vagues et objectif « tenir »', () => {
  it('une vague entre à son instant ; la victoire attend la dernière vague', () => {
    const s = setup([k('losange'), -6, 0, k('losange'), -6, 2], [k('cercle'), 6, 0], [ORDER_MARCHE, ORDER_MARCHE], [], {
      waves: [{ time: 20, team: 1, order: ORDER_MARCHE, placements: [k('cercle'), 30, 0, k('cercle'), 30, 2] }],
    });
    expect(setupCapacity(s)).toBeGreaterThanOrEqual(5);
    const e = SimEngine.fromSetup(s);
    const w = e.world;
    expect(e.wavesLeft()).toBe(1);
    // Le Cercle de départ tombe vite, mais la bataille continue : la vague n'est pas encore arrivée.
    for (let t = 0; t < 19 * 30; t++) e.step();
    expect(w.alive[1]).toBe(0);
    expect(w.phase).toBe(PHASE_EN_COURS);
    expect(e.nextWaveIn()).toBeGreaterThan(0);
    for (let t = 0; t < 2 * 30; t++) e.step();
    expect(e.wavesLeft()).toBe(0);
    expect(e.waveUnits).toBe(2);
    expect(w.alive[1]! + (w.phase === PHASE_VICTOIRE_JOUEUR ? 2 : 0)).toBeGreaterThan(0);
    for (let t = 0; t < 40 * 30 && w.phase === PHASE_EN_COURS; t++) e.step();
    expect(w.phase).toBe(PHASE_VICTOIRE_JOUEUR);
    expect(w.startValue[1]).toBe(3); // la valeur des vagues entrées compte
  });

  it('objectif « tenir » : le chronomètre écoulé donne la victoire si le joueur a encore des unités', () => {
    const s = setup([k('hexagone'), -30, 0], [k('cercle'), 30, 20], [ORDER_TENIR, ORDER_TENIR], [], { maxTime: 8, survive: true });
    const r = runBattle(s);
    expect(r.winner).toBe('joueur');
    expect(r.time).toBeGreaterThanOrEqual(8);
    const same = runBattle({ ...s, survive: false });
    expect(same.winner).toBe('egalite');
  });

  it('les vagues d’un niveau partent avec la bataille de campagne, en ordre d’arrivée', () => {
    const lvl = CAMPAIGN.find((l) => (l.vagues?.length ?? 0) >= 3)!;
    const waves = placedWaves(lvl);
    const ws = waveSetups(waves);
    expect(ws.length).toBe(lvl.vagues!.length);
    for (let i = 1; i < ws.length; i++) expect(ws[i]!.time).toBeGreaterThanOrEqual(ws[i - 1]!.time);
    const perks = perksOfSave(newSave());
    const s = campaignSetup(autoFormation([10, 0, 0, 0, 0, 0, 0, 0], 'rangs', false, levelLayout(lvl).zoneJoueur), enemyFormation(lvl), lvl, 'marche', perks);
    expect(s.waves?.length).toBe(ws.length);
    expect(s.field).toEqual(levelLayout(lvl).champ);
    expect(setupCapacity(s)).toBeGreaterThanOrEqual(enemySummary(lvl).count + 10);
  });

  it('les blocs ennemis à ordre propre deviennent des groupes (attente, trajet)', () => {
    const lvl = CAMPAIGN.find((l) => l.blocs.some((b) => b.trajet !== undefined))!;
    const p = enemyFormation(lvl).toPlacements();
    expect(p.groups.length).toBeGreaterThan(0);
    expect(p.groups.some((g) => g.path.length >= 2)).toBe(true);
    const waiting = CAMPAIGN.find((l) => l.blocs.some((b) => (b.attente ?? 0) > 0))!;
    expect(enemyFormation(waiting).toPlacements().groups.some((g) => g.wait > 0)).toBe(true);
  });

  it('empreinte des formes : un bloc de lourds occupe bien ses cases', () => {
    expect(footprint(k('hexagone'))).toBe(3);
  });
});
