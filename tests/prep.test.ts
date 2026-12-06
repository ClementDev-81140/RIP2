// Étape 3 : logique de l'écran de préparation (peinture, Roi, copier/coller, enregistrement)
// et passage à la simulation.
import { describe, expect, it } from 'vitest';
import { SIM } from '../src/data/battle.ts';
import { ORDER_MARCHE } from '../src/data/combat.ts';
import { PRACTICE_BATTLES, PREP, RESERVE_ESSAI } from '../src/data/prep.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { enemyFormation, ownedArray, playerFormation, prepSetup } from '../src/prep/battle.ts';
import { Formation, History, footprint, rectFromCorners } from '../src/prep/formation.ts';
import { packFormations } from '../src/prep/snapshot.ts';
import { FormationStore, parsePattern, type KeyValueStore } from '../src/prep/storage.ts';
import { FixedClock } from '../src/sim/clock.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { H_COUNT, H_KIND_COUNTS, H_TEAM0, H_TEAM1, HEADER_FLOATS, INSTANCE_FLOATS } from '../src/sim/protocol.ts';
import { armyFromPlacements } from '../src/sim/setup.ts';
import { stateHash } from './helpers.ts';

const CERCLE = kindIndex('cercle');
const CARRE = kindIndex('carre');
const TRIANGLE = kindIndex('triangle');
const HEXAGONE = kindIndex('hexagone');
const Z = PREP.zoneJoueur;
const midX = (Z.minX + Z.maxX) / 2;
const midY = (Z.minY + Z.maxY) / 2;

function owned(partial: Partial<Record<number, number>>): number[] {
  const o = new Array<number>(KIND_COUNT).fill(0);
  for (const [k, v] of Object.entries(partial)) o[Number(k)] = v!;
  return o;
}

/** Positions (monde) de toutes les unités, triées : pour comparer deux formations. */
function layout(f: Formation): string {
  const out: string[] = [];
  for (let i = 0; i < f.count; i++) out.push(`${f.kinds[i]}:${f.col[i]}:${f.row[i]}`);
  return out.sort().join(' ');
}

class MemoryStore implements KeyValueStore {
  readonly data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

describe('Formation : peinture', () => {
  it('un coup de pinceau petit pose 7x7 petites unités, le grand 8x8', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 500 }));
    expect(f.paint(CERCLE, midX, midY, PREP.pinceauPetit)).toBe(49);
    const g = new Formation(Z, owned({ [CERCLE]: 500 }));
    expect(g.paint(CERCLE, midX, midY, PREP.pinceauGrand)).toBe(64);
    // Repasser au même endroit ne pose rien de plus.
    expect(f.paint(CERCLE, midX, midY, PREP.pinceauPetit)).toBe(0);
  });

  it('respecte la réserve possédée', () => {
    const f = new Formation(Z, owned({ [CARRE]: 30 }));
    expect(f.paint(CARRE, midX, midY, PREP.pinceauGrand)).toBe(30);
    expect(f.remaining(CARRE)).toBe(0);
    expect(f.paintLine(CARRE, midX, midY - 10, midX, midY + 10, PREP.pinceauGrand)).toBe(0);
    expect(f.paint(TRIANGLE, midX, midY - 15, PREP.pinceauPetit)).toBe(0); // aucune réserve
    expect(f.placed[CARRE]).toBe(30);
  });

  it('ne peint que dans la zone de déploiement', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100 }));
    expect(f.paint(CERCLE, 0, 0, PREP.pinceauPetit)).toBe(0);
    expect(f.paint(CERCLE, Z.maxX + 20, midY, PREP.pinceauPetit)).toBe(0);
    // Au bord : seules les cases dans la zone sont prises.
    const n = f.paint(CERCLE, Z.maxX, midY, PREP.pinceauPetit);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(49);
    for (let i = 0; i < f.count; i++) {
      expect(f.centerX(i)).toBeLessThanOrEqual(Z.maxX);
      expect(f.centerX(i)).toBeGreaterThanOrEqual(Z.minX);
    }
  });

  it('les grandes formes occupent plusieurs cases sans se chevaucher', () => {
    const f = new Formation(Z, owned({ [HEXAGONE]: 50, [CERCLE]: 100 }));
    const fp = footprint(HEXAGONE);
    expect(fp).toBeGreaterThan(1);
    const n = f.paint(HEXAGONE, midX, midY, PREP.pinceauGrand);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(Math.floor(PREP.pinceauGrand / fp) ** 2 + 2 * PREP.pinceauGrand);
    // Les Cercles ne peuvent pas se poser sur les Hexagones.
    const before = f.count;
    f.paint(CERCLE, midX, midY, 1);
    expect(f.count).toBe(before);
    // Pas deux unités sur la même case : chaque case occupée renvoie une seule unité.
    const seen = new Set<string>();
    for (let i = 0; i < f.count; i++) {
      const key = `${f.col[i]}:${f.row[i]}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('la gomme retire une unité à la fois ; EFFACER vide tout', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    expect(f.eraseAt(midX, midY)).toBe(true);
    expect(f.count).toBe(48);
    expect(f.eraseAt(midX, midY)).toBe(false); // déjà vide
    expect(f.eraseLine(midX - 3, midY, midX + 3, midY)).toBe(6);
    f.clear();
    expect(f.count).toBe(0);
    expect(f.remaining(CERCLE)).toBe(100);
  });
});

describe('Formation : Roi', () => {
  it('un seul Roi par armée, uniquement sur un Cercle', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100, [CARRE]: 50 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    f.paint(CARRE, midX, midY + 12, PREP.pinceauPetit);
    expect(f.toggleKing(midX, midY + 12)).toBe(null); // un Carré ne peut pas être Roi
    expect(f.toggleKing(0, 0)).toBe(null); // rien là
    expect(f.toggleKing(midX, midY)).toBe('roi');
    const first = f.king;
    expect(f.toggleKing(midX + 2, midY)).toBe('roi'); // un autre Cercle : le Roi change de tête
    expect(f.king).not.toBe(first);
    expect(f.toggleKing(midX + 2, midY)).toBe('retire'); // deuxième double-clic : retiré
    expect(f.king).toBe(-1);
  });

  it('effacer le Roi le retire', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    f.toggleKing(midX, midY);
    f.eraseAt(midX, midY);
    expect(f.king).toBe(-1);
  });
});

describe('Formation : copier, coller, déplacer, enregistrer', () => {
  it('copier puis coller reproduit le bloc, dans la limite de la réserve', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 80 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    const c = f.cellX(midX);
    const r = f.cellY(midY);
    const p = f.copy(rectFromCorners(c - 3, r - 3, c + 3, r + 3))!;
    expect(p.cells.length / 3).toBe(49);
    const res = f.paste(p, c - 3, r + 10);
    expect(res.placed).toBe(31); // 80 - 49
    expect(res.skipped).toBe(18);
    expect(f.placed[CERCLE]).toBe(80);
  });

  it('déplacer garde les unités et leur disposition relative', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100, [CARRE]: 50 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    f.paint(CARRE, midX + 7, midY, PREP.pinceauPetit);
    const before = layout(f);
    const c = f.cellX(midX);
    const r = f.cellY(midY);
    const rect = rectFromCorners(c - 3, r - 3, c + 10, r + 3);
    const res = f.move(rect, 0, 5);
    expect(res.moved).toBe(98);
    expect(res.kept + res.dropped).toBe(0);
    expect(f.count).toBe(98);
    const back = f.move({ c0: rect.c0, r0: rect.r0 + 5, c1: rect.c1, r1: rect.r1 + 5 }, 0, -5);
    expect(back.moved).toBe(98);
    expect(layout(f)).toBe(before);
  });

  it('un déplacement hors zone laisse les unités en place', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    const before = layout(f);
    const c = f.cellX(midX);
    const r = f.cellY(midY);
    const res = f.move(rectFromCorners(c - 3, r - 3, c + 3, r + 3), 500, 0);
    expect(res.moved).toBe(0);
    expect(f.count).toBe(49);
    expect(layout(f)).toBe(before);
  });

  it('serialize/restore et toPattern/load rendent la même formation, Roi compris', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100, [TRIANGLE]: 50 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    f.paintLine(TRIANGLE, midX - 10, midY - 10, midX - 10, midY + 10, PREP.pinceauPetit);
    f.toggleKing(midX, midY);
    const g = new Formation(Z, owned({ [CERCLE]: 100, [TRIANGLE]: 50 }));
    g.restore(f.serialize());
    expect(layout(g)).toBe(layout(f));
    expect(g.king).toBeGreaterThanOrEqual(0);
    const h = new Formation(Z, owned({ [CERCLE]: 100, [TRIANGLE]: 50 }));
    h.load(f.toPattern());
    expect(layout(h)).toBe(layout(f));
    expect(h.kinds[h.king]).toBe(CERCLE);
    expect(h.centerX(h.king)).toBe(f.centerX(f.king));
    // Une réserve plus petite tronque le chargement sans erreur.
    const small = new Formation(Z, owned({ [CERCLE]: 10 }));
    const res = small.load(f.toPattern());
    expect(small.placed[CERCLE]).toBe(10);
    expect(small.placed[TRIANGLE]).toBe(0);
    expect(res.skipped).toBe(f.count - 10);
  });

  it('placeBlock et toPlacements', () => {
    const f = new Formation(PREP.zoneEnnemie, new Array<number>(KIND_COUNT).fill(Infinity));
    expect(f.placeBlock(CERCLE, 30, 0, 4, 10)).toBe(40);
    const { placements, king } = f.toPlacements();
    expect(placements.length).toBe(120);
    expect(king).toBe(-1);
    for (let i = 0; i < placements.length; i += 3) {
      expect(placements[i]).toBe(CERCLE);
      expect(placements[i + 1]).toBeGreaterThanOrEqual(PREP.zoneEnnemie.minX);
      expect(placements[i + 1]).toBeLessThanOrEqual(PREP.zoneEnnemie.maxX);
    }
  });
});

describe('History (ANNULER)', () => {
  it('annule le dernier coup de pinceau, puis le précédent', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 100, [CARRE]: 50 }));
    const h = new History();
    h.begin(f);
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    h.end(f);
    const afterFirst = layout(f);
    h.begin(f);
    f.paintLine(CARRE, midX + 8, midY - 5, midX + 8, midY + 5, PREP.pinceauPetit);
    h.end(f);
    expect(h.size).toBe(2);
    expect(h.undo(f)).toBe(true);
    expect(layout(f)).toBe(afterFirst);
    expect(h.undo(f)).toBe(true);
    expect(f.count).toBe(0);
    expect(h.undo(f)).toBe(false);
  });

  it('un geste sans effet ne crée pas d’étape ; la pile est bornée', () => {
    const f = new Formation(Z, owned({ [CERCLE]: 1000 }));
    const h = new History(3);
    h.begin(f);
    f.paint(CERCLE, 0, 0, PREP.pinceauPetit); // hors zone
    h.end(f);
    expect(h.size).toBe(0);
    for (let i = 0; i < 5; i++) h.record(f, () => f.paint(CERCLE, Z.minX + 4 + i * 7, midY, PREP.pinceauPetit));
    expect(h.size).toBe(3);
  });
});

describe('Enregistrement des formations', () => {
  const pattern = (): ReturnType<Formation['toPattern']> => {
    const f = new Formation(Z, owned({ [CERCLE]: 100 }));
    f.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    f.toggleKing(midX, midY);
    return f.toPattern();
  };

  it('enregistre, remplace à nom égal, supprime', () => {
    const kv = new MemoryStore();
    const s = new FormationStore(kv);
    expect(s.list()).toEqual([]);
    expect(s.save('Mur', pattern(), 1)).toBe(true);
    expect(s.save('Coin', pattern(), 2)).toBe(true);
    expect(s.save('Mur', pattern(), 3)).toBe(true);
    const l = new FormationStore(kv).list(); // relu depuis le stockage
    expect(l.map((f) => f.nom).sort()).toEqual(['Coin', 'Mur']);
    expect(l.find((f) => f.nom === 'Mur')!.date).toBe(3);
    expect(l[0]!.motif.cells.length).toBe(49 * 3);
    expect(s.remove('Coin')).toBe(true);
    expect(s.list().length).toBe(1);
  });

  it('borne le nombre de formations', () => {
    const s = new FormationStore(new MemoryStore());
    for (let i = 0; i < PREP.formationsMax + 5; i++) s.save(`F${i}`, pattern(), i);
    expect(s.list().length).toBe(PREP.formationsMax);
  });

  it('ignore les données corrompues sans planter', () => {
    const kv = new MemoryStore();
    kv.setItem(PREP.cleFormations, '{pas du json');
    expect(new FormationStore(kv).list()).toEqual([]);
    kv.setItem(PREP.cleFormations, JSON.stringify({ version: 99, formations: [] }));
    expect(new FormationStore(kv).list()).toEqual([]);
    kv.setItem(
      PREP.cleFormations,
      JSON.stringify({
        version: 1,
        formations: [
          { nom: 'ok', date: 1, motif: pattern() },
          { nom: 'forme inconnue', date: 1, motif: { cells: [99, 0, 0], width: 1, height: 1, king: -1 } },
          { nom: 'tronqué', date: 1, motif: { cells: [0, 0], width: 1, height: 1, king: -1 } },
          { nom: 42, date: 1, motif: pattern() },
        ],
      }),
    );
    expect(new FormationStore(kv).list().map((f) => f.nom)).toEqual(['ok']);
    expect(parsePattern('null')).toBe(null);
    expect(parsePattern('')).toBe(null);
    expect(parsePattern(JSON.stringify(pattern()))!.king).toBeGreaterThanOrEqual(0);
  });

  it('sans stockage disponible, rien ne plante', () => {
    const s = new FormationStore(null);
    expect(s.list()).toEqual([]);
    expect(s.save('X', pattern(), 1)).toBe(false);
  });

  it('un stockage qui refuse l’écriture (quota) renvoie false', () => {
    const kv = new MemoryStore();
    kv.setItem = (): void => {
      throw new Error('QuotaExceededError');
    };
    expect(new FormationStore(kv).save('X', pattern(), 1)).toBe(false);
  });
});

describe('Préparation -> simulation', () => {
  function painted(): Formation {
    const f = playerFormation();
    f.paint(CERCLE, midX, midY, PREP.pinceauGrand);
    f.paintLine(CARRE, Z.maxX - 4, midY - 10, Z.maxX - 4, midY + 10, PREP.pinceauPetit);
    f.toggleKing(midX, midY);
    return f;
  }

  it('armyFromPlacements compte les formes et garde le Roi', () => {
    const a = armyFromPlacements([CERCLE, 0, 0, CERCLE, 1, 0, CARRE, 2, 0], ORDER_MARCHE, 1);
    expect(a.counts[CERCLE]).toBe(2);
    expect(a.counts[CARRE]).toBe(1);
    expect(a.king).toBe(true);
    expect(() => armyFromPlacements([99, 0, 0], ORDER_MARCHE, -1)).toThrow();
  });

  it('les unités apparaissent exactement où elles ont été peintes', () => {
    const p = painted();
    const e = enemyFormation(PRACTICE_BATTLES[0]!);
    const engine = SimEngine.fromSetup(prepSetup(p, e, 'marche', 'marche'));
    const w = engine.world;
    expect(w.count).toBe(p.count + e.count);
    const want = new Set<string>();
    for (let i = 0; i < p.count; i++) want.add(`${p.kinds[i]}:${p.centerX(i).toFixed(3)}:${p.centerY(i).toFixed(3)}:0`);
    for (let i = 0; i < e.count; i++) want.add(`${e.kinds[i]}:${e.centerX(i).toFixed(3)}:${e.centerY(i).toFixed(3)}:1`);
    for (let i = 0; i < w.count; i++) {
      expect(want.has(`${w.kind[i]}:${w.posX[i]!.toFixed(3)}:${w.posY[i]!.toFixed(3)}:${w.team[i]}`)).toBe(true);
    }
    // Un seul Roi, magenta, sur un Cercle.
    let kings = 0;
    for (let i = 0; i < w.count; i++) {
      if (w.king[i]) {
        kings++;
        expect(w.team[i]).toBe(0);
        expect(w.kind[i]).toBe(CERCLE);
      }
    }
    expect(kings).toBe(1);
  });

  it('la même formation donne le même combat, au bit près', () => {
    const run = (): number => {
      const e = SimEngine.fromSetup(prepSetup(painted(), enemyFormation(PRACTICE_BATTLES[1]!), 'marche', 'tenir'));
      for (let t = 0; t < 300; t++) e.step();
      return stateHash(e);
    };
    expect(run()).toBe(run());
  });

  it('la vitesse x1/x2/x4 ne change que le rythme : même nombre de ticks, même résultat', () => {
    // Le worker multiplie le temps écoulé par la vitesse ; l'horloge en déduit un nombre de ticks entier.
    const ticksAt = (speed: number, realMs: number): number => {
      const c = new FixedClock(SIM.tickHz, Math.ceil(SIM.maxStepsPerUpdate * speed));
      let n = 0;
      for (let t = 0; t < realMs; t += 16) n += c.advance(16 * speed);
      return n;
    };
    expect(ticksAt(2, 3000)).toBeCloseTo(2 * ticksAt(1, 3000), -1);
    expect(ticksAt(4, 3000)).toBeCloseTo(4 * ticksAt(1, 3000), -1);
    // Grouper les ticks par 1, 2 ou 4 ne change pas l'état final.
    const hashGrouped = (group: number): number => {
      const e = SimEngine.fromSetup(prepSetup(painted(), enemyFormation(PRACTICE_BATTLES[0]!), 'marche', 'marche'));
      for (let t = 0; t < 240; t += group) for (let s = 0; s < group; s++) e.step();
      return stateHash(e);
    };
    const h1 = hashGrouped(1);
    expect(hashGrouped(2)).toBe(h1);
    expect(hashGrouped(4)).toBe(h1);
  });

  it('toutes les batailles d’essai tiennent dans la zone cyan', () => {
    for (const b of PRACTICE_BATTLES) {
      const e = enemyFormation(b);
      const want = b.blocs.reduce((s, x) => s + x.profondeur * x.largeur, 0);
      expect(e.count, b.id).toBe(want);
      expect(e.king >= 0, b.id).toBe(Boolean(b.roi));
    }
  });

  it('la réserve d’essai vient de src/data', () => {
    const o = ownedArray(RESERVE_ESSAI);
    expect(o[CERCLE]).toBe(RESERVE_ESSAI.cercle);
    expect(playerFormation().owned).toEqual(o);
  });
});

describe('Instantané de préparation', () => {
  it('packFormations : effectifs, équipes, Roi', () => {
    const p = playerFormation();
    p.paint(CERCLE, midX, midY, PREP.pinceauPetit);
    p.paint(CARRE, midX + 8, midY, PREP.pinceauPetit);
    p.toggleKing(midX, midY);
    const e = enemyFormation(PRACTICE_BATTLES[0]!);
    const snap = packFormations(p, e);
    const n = p.count + e.count;
    expect(snap[H_COUNT]).toBe(n);
    expect(snap[H_TEAM0]).toBe(p.count);
    expect(snap[H_TEAM1]).toBe(e.count);
    let total = 0;
    for (let k = 0; k < KIND_COUNT; k++) total += snap[H_KIND_COUNTS + k]!;
    expect(total).toBe(n);
    expect(snap[H_KIND_COUNTS + CERCLE]).toBe(p.placed[CERCLE]! + e.placed[CERCLE]!);
    let kings = 0;
    for (let i = 0; i < n; i++) if (snap[HEADER_FLOATS + i * INSTANCE_FLOATS + 5]! >= 2) kings++;
    expect(kings).toBe(1);
    // Réutilisation du tampon.
    expect(packFormations(p, e, snap)).toBe(snap);
  });
});
