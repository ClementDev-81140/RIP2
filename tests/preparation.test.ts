// RETOURS_PREPARATION : pinceau et gomme de taille 1 à 1 000 (un coup = une annulation), aperçu
// identique à la pose, ordres d'un groupe re-sélectionné et modifié, flèche courbe suivie en combat,
// anciens trajets relus.
import { describe, expect, it } from 'vitest';
import { ORDER_MARCHE, ORDER_TENIR, ORDRES_GROUPE } from '../src/data/combat.ts';
import { PREP } from '../src/data/prep.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { Formation, History, arrowAt, arrowFromTrajet, arrowPoints, blockSide, rectFromCorners } from '../src/prep/formation.ts';
import { FormationStore, type KeyValueStore, parsePattern } from '../src/prep/storage.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { armyFromPlacements } from '../src/sim/setup.ts';
import { clampSize, sizeFromSlider, sliderFromSize, stepSize, tileTexts } from '../src/ui/prep.ts';

const CERCLE = kindIndex('cercle');
const TRIANGLE = kindIndex('triangle');
const HEXAGONE = kindIndex('hexagone');
const PENTAGONE = kindIndex('pentagone');
// Grande zone (3 200 cases) : un coup de 1 000 tient en entier.
const Z = { minX: -100, maxX: -20, minY: -40, maxY: 40 };

function stock(over: Partial<Record<number, number>>): number[] {
  const o = new Array<number>(KIND_COUNT).fill(0);
  for (const [k, v] of Object.entries(over)) o[Number(k)] = v!;
  return o;
}

/** Cases (forme, colonne, rangée) des unités peintes, triées. */
function cells(f: Formation): string[] {
  const out: string[] = [];
  for (let id = 0; id < f.count; id++) out.push(`${f.kinds[id]}:${f.col[id]}:${f.row[id]}`);
  return out.sort();
}

function planCells(ok: readonly number[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + 2 < ok.length; i += 3) out.push(`${ok[i]}:${ok[i + 1]}:${ok[i + 2]}`);
  return out.sort();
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

describe('taille du pinceau et de la gomme', () => {
  it('bornes 1-1 000, curseur logarithmique, tailles rapides, pas suivant / précédent', () => {
    expect([clampSize(0), clampSize(1), clampSize(37.4), clampSize(5000), clampSize(NaN)]).toEqual([1, 1, 37, 1000, PREP.tailleMin]);
    expect(sizeFromSlider(0)).toBe(1);
    expect(sizeFromSlider(1000)).toBe(1000);
    for (const n of PREP.taillesRapides) expect(sizeFromSlider(sliderFromSize(n))).toBe(n);
    expect(PREP.taillesRapides).toEqual([1, 10, 50, 100, 500, 1000]);
    expect(stepSize(50, 1)).toBe(100);
    expect(stepSize(50, -1)).toBe(10);
    expect(stepSize(1, -1)).toBe(1);
    expect(stepSize(1000, 1)).toBe(1000);
    expect(stepSize(37, 1)).toBe(50);
    expect(stepSize(37, -1)).toBe(10);
  });

  for (const n of [1, 10, 1000]) {
    it(`pinceau ${n} : exactement ${n} unités en un coup, bloc à peu près carré, une seule annulation`, () => {
      const f = new Formation(Z, stock({ [CERCLE]: 2000 }));
      const h = new History();
      const plan = f.brushPlan(CERCLE, -60, 0, n);
      h.begin(f);
      expect(f.stamp(CERCLE, -60, 0, n)).toBe(n);
      h.end(f);
      expect(f.count).toBe(n);
      // L'aperçu montrait exactement les cases posées.
      expect(planCells(plan.ok)).toEqual(cells(f));
      expect(plan.bad).toEqual([]);
      const cols = new Set<number>();
      const rows = new Set<number>();
      for (let id = 0; id < f.count; id++) {
        cols.add(f.col[id]!);
        rows.add(f.row[id]!);
      }
      expect(cols.size).toBeLessThanOrEqual(blockSide(n));
      expect(rows.size).toBeLessThanOrEqual(blockSide(n));
      expect(h.size).toBe(1);
      h.undo(f);
      expect(f.count).toBe(0);
    });

    it(`gomme ${n} : retire exactement ${n} unités (aperçu identique), une seule annulation`, () => {
      const f = new Formation(Z, stock({ [CERCLE]: 3000 }));
      f.stamp(CERCLE, -60, 0, 1000);
      f.stamp(CERCLE, -90, 20, 1000);
      const total = f.count;
      expect(total).toBeGreaterThan(1500);
      const before = cells(f);
      const h = new History();
      const target = f.erasePlan(-60, 0, n);
      expect(target.length).toBe(n);
      const targetCells = target.map((id) => `${f.kinds[id]}:${f.col[id]}:${f.row[id]}`).sort();
      h.begin(f);
      expect(f.eraseN(-60, 0, n)).toBe(n);
      h.end(f);
      expect(f.count).toBe(total - n);
      const after = new Set(cells(f));
      // Ce sont bien les unités montrées par l'aperçu qui ont disparu.
      expect(before.filter((c) => !after.has(c)).sort()).toEqual(targetCells);
      h.undo(f);
      expect(cells(f)).toEqual(before);
    });
  }

  it('un glissement entier (plusieurs coups) s’annule en une fois', () => {
    const f = new Formation(Z, stock({ [CERCLE]: 3000 }));
    const h = new History();
    h.begin(f);
    f.stamp(CERCLE, -90, -30, 50);
    f.stampLine(CERCLE, -90, -30, -30, 30, 50);
    h.end(f);
    expect(f.count).toBeGreaterThan(500);
    expect(h.size).toBe(1);
    h.undo(f);
    expect(f.count).toBe(0);
  });

  it('réserve ou place insuffisantes : moins d’unités, le reste est montré refusé (gris)', () => {
    const f = new Formation(Z, stock({ [CERCLE]: 30 }));
    const plan = f.brushPlan(CERCLE, -60, 0, 50);
    expect(plan.ok.length / 3).toBe(30);
    expect(plan.bad.length / 3).toBe(20);
    expect(f.stamp(CERCLE, -60, 0, 50)).toBe(30);
    // Au bord de la zone : seules les cases dedans sont acceptées.
    const g = new Formation(Z, stock({ [CERCLE]: 200 }));
    const edge = g.brushPlan(CERCLE, Z.minX, 0, 100);
    expect(edge.ok.length / 3).toBeLessThan(100);
    expect(edge.bad.length / 3).toBeGreaterThan(0);
    expect(g.stamp(CERCLE, Z.minX, 0, 100)).toBe(edge.ok.length / 3);
  });

  it('une grosse forme compte pour 1 : pinceau 10 Hexagones = 10 Hexagones (3×3 cases chacun)', () => {
    const f = new Formation(Z, stock({ [HEXAGONE]: 20, [PENTAGONE]: 20 }));
    expect(f.stamp(HEXAGONE, -60, 0, 10)).toBe(10);
    expect(f.placed[HEXAGONE]).toBe(10);
    expect(f.stamp(PENTAGONE, -40, 20, 10)).toBe(10);
    expect(f.eraseN(-60, 0, 4)).toBe(4);
    expect(f.placed[HEXAGONE]).toBe(6);
  });
});

describe('aperçu identique à la pose (collage, déplacement)', () => {
  it('collage et déplacement : les cases montrées sont celles qui sont posées', () => {
    const f = new Formation(Z, stock({ [CERCLE]: 400, [TRIANGLE]: 400 }));
    f.stamp(CERCLE, -80, -20, 100);
    f.stamp(TRIANGLE, -80, 0, 100);
    const ids = f.idsInRect(rectFromCorners(0, 0, 80, 80));
    const p = f.copyIds(ids)!;
    const plan = f.pastePlan(p, 40, 10);
    const before = new Set(cells(f));
    f.paste(p, 40, 10);
    const added = cells(f).filter((c) => !before.has(c));
    expect(added).toEqual(planCells(plan.ok));
    // Déplacement de 3 colonnes.
    const tri: number[] = [];
    for (let id = 0; id < f.count; id++) if (f.kinds[id] === TRIANGLE && f.col[id]! < 40) tri.push(id);
    const mp = f.movePlan(tri, 3, 0);
    const moved = tri.length;
    f.moveIds(tri, 3, 0);
    const now = new Set(cells(f));
    for (const c of planCells(mp.ok)) expect(now.has(c)).toBe(true);
    expect(mp.ok.length / 3).toBe(moved);
  });
});

describe('ordres : re-sélectionner un groupe et le modifier', () => {
  it('le groupe garde son numéro ; ordre, attente et flèche modifiables ; Supprimer l’ordre', () => {
    const f = new Formation(Z, stock({ [CERCLE]: 400 }));
    f.stamp(CERCLE, -80, 0, 100);
    f.stamp(CERCLE, -40, 0, 100);
    const front = f.idsInRect(rectFromCorners(50, 0, 79, 79));
    expect(front.length).toBe(100);
    const g = f.setGroupOrder(front, { ordre: 'marche', attente: 5, trajet: [], fleche: [-10, 10, 10, 0] });
    expect(g).toBe(0);
    // Plus tard : un clic sur une unité du groupe le re-sélectionne en entier.
    const again = f.groupIds(f.grp[front[7]!]!);
    expect(again.sort((a, b) => a - b)).toEqual([...front].sort((a, b) => a - b));
    expect(f.groupOf(again)).toEqual({ g: 0, whole: true });
    // Modifier : TENIR, puis MARCHE avec une autre attente et une flèche courbée autrement.
    expect(f.setGroupOrder(again, { ...f.groups[0]!, ordre: 'tenir' })).toBe(0);
    expect(f.groups[0]!.ordre).toBe('tenir');
    expect(f.setGroupOrder(again, { ordre: 'marche', attente: 20, trajet: [], fleche: [0, -20, 20, 0] })).toBe(0);
    expect(f.groups[0]).toEqual({ ordre: 'marche', attente: 20, trajet: [], fleche: [0, -20, 20, 0] });
    // Sans flèche : le groupe garde ordre et attente.
    expect(f.setGroupOrder(again, { ordre: 'marche', attente: 20, trajet: [], fleche: undefined })).toBe(0);
    expect(f.groups[0]!.fleche).toBeUndefined();
    expect(f.activeGroups()).toEqual([0]);
    // Supprimer l'ordre : les unités reprennent l'ordre de l'armée.
    f.clearGroupOrder(again);
    expect(f.activeGroups()).toEqual([]);
    expect(f.toPlacements().unitGroups.every((v) => v === -1)).toBe(true);
  });

  it('déplacer le groupe déplace sa flèche ; copier / coller la garde ; enregistrée et relue', () => {
    const f = new Formation(Z, stock({ [CERCLE]: 400 }));
    f.stamp(CERCLE, -80, 0, 100);
    const ids = f.idsInRect(rectFromCorners(0, 0, 79, 79));
    f.setGroupOrder(ids, { ordre: 'marche', attente: 0, trajet: [], fleche: [-30, 20, 10, 0] });
    f.moveIds(ids, 4, 0);
    expect(f.groups[0]!.fleche).toEqual([-30 + 4 * f.cell, 20, 10 + 4 * f.cell, 0]);
    const store = new FormationStore(new MemoryStore());
    store.save('courbe', f.toPattern(), 1);
    const back = store.list().find((x) => x.nom === 'courbe')!.motif;
    expect(back.groupes?.[0]?.fleche).toBeDefined();
    const g = new Formation(Z, stock({ [CERCLE]: 400 }));
    g.load(back);
    expect(g.groups[0]!.fleche).toEqual(f.groups[0]!.fleche);
  });
});

describe('flèche courbe', () => {
  it('passe par la poignée à mi-parcours ; plus elle est courbée, plus il y a de points (6 au plus)', () => {
    const pt = [0, 0];
    arrowAt(0, 0, [10, 8, 20, 0], 0.5, pt);
    expect(pt[0]).toBeCloseTo(10);
    expect(pt[1]).toBeCloseTo(8);
    arrowAt(0, 0, [10, 8, 20, 0], 1, pt);
    expect(pt).toEqual([20, 0]);
    expect(arrowPoints(0, 0, [10, 0, 20, 0])).toEqual([20, 0]);
    const bent = arrowPoints(0, 0, [10, 30, 20, 0]);
    expect(bent.length / 2).toBe(ORDRES_GROUPE.pointsMax);
    expect(bent.slice(-2)).toEqual([20, 0]);
  });

  it('suivie en combat : le groupe passe au large par la poignée, puis attaque au bout', () => {
    const FIELD = { minX: -60, minY: -45, maxX: 60, maxY: 45 };
    const start: [number, number] = [-40, 0];
    const fleche = [0, 30, 40, 0];
    const path = arrowPoints(start[0], start[1], fleche);
    const e = SimEngine.fromSetup({
      seed: 3,
      maxTime: 0,
      field: FIELD,
      armies: [
        {
          ...armyFromPlacements([CERCLE, start[0], start[1], CERCLE, start[0] - 1.5, start[1], CERCLE, start[0], start[1] - 1.5], ORDER_MARCHE, -1),
          groups: [{ order: ORDER_MARCHE, wait: 0, path }],
          unitGroups: [0, 0, 0],
        },
        armyFromPlacements([CERCLE, 44, 0], ORDER_TENIR, -1),
      ],
    });
    const w = e.world;
    let maxY = -Infinity;
    let nearHandle = Infinity;
    for (let t = 0; t < 30 * 90 && w.phase === 0; t++) {
      e.step();
      maxY = Math.max(maxY, w.posY[0] ?? -Infinity);
      nearHandle = Math.min(nearHandle, Math.hypot(w.posX[0]! - 0, w.posY[0]! - 30));
    }
    // Une marche droite resterait sur y = 0 ; la flèche l'emmène jusqu'à la poignée (y = 30).
    expect(maxY).toBeGreaterThan(25);
    expect(nearHandle).toBeLessThan(4);
    expect(w.phase).toBe(1); // victoire magenta
  });

  it('flèche d’un groupe de la préparation transmise à la simulation (toPlacements)', () => {
    const f = new Formation(Z, stock({ [CERCLE]: 400 }));
    f.stamp(CERCLE, -80, 0, 100);
    const ids = f.idsInRect(rectFromCorners(0, 0, 79, 79));
    f.setGroupOrder(ids, { ordre: 'marche', attente: 3, trajet: [], fleche: [-40, 30, 0, 0] });
    const c = f.groupCenter(0)!;
    const p = f.toPlacements();
    expect(p.groups[0]!.path).toEqual(arrowPoints(c[0], c[1], [-40, 30, 0, 0]));
    expect(p.groups[0]!.wait).toBe(3);
  });
});

describe('anciens trajets', () => {
  it('un ancien trajet à 3 points enregistré est relu et suivi tel quel ; sa flèche équivalente le résume', () => {
    // Fichier enregistré avant la flèche : groupes avec « trajet » seulement.
    const old = {
      cells: [CERCLE, 0, 0, CERCLE, 1, 0, CERCLE, 0, 1, CERCLE, 1, 1],
      width: 2,
      height: 2,
      king: -1,
      groupes: [{ ordre: 'marche', attente: 4, trajet: [-50, 20, -30, 30, 0, 0] }],
      groupeCases: [0, 0, 0, 0],
    };
    const p = parsePattern(JSON.stringify(old));
    expect(p).not.toBeNull();
    const f = new Formation(Z, stock({ [CERCLE]: 10 }));
    f.paste(p!, 10, 10);
    // Les trajets d'un motif sont relatifs à son coin : collé en (10, 10), décalé d'autant.
    const ox = f.cellToWorldX(10);
    const oy = f.cellToWorldY(10);
    const abs = [-50 + ox, 20 + oy, -30 + ox, 30 + oy, ox, oy];
    expect(f.groups[0]!.trajet).toEqual(abs);
    expect(f.groups[0]!.fleche).toBeUndefined();
    // Suivi tel quel par la simulation (3 points), comme avant.
    expect(f.pathOf(0)).toEqual(abs);
    expect(f.toPlacements().groups[0]!.path).toEqual(abs);
    const c = f.groupCenter(0)!;
    const fl = arrowFromTrajet(c[0], c[1], abs);
    expect(fl.slice(2)).toEqual([ox, oy]);
    // Toucher une poignée remplace le trajet par une flèche.
    const ids = f.groupIds(0);
    f.setGroupOrder(ids, { ...f.groups[0]!, trajet: [], fleche: fl });
    expect(f.groups[0]!.trajet).toEqual([]);
    expect(f.groups[0]!.fleche).toEqual(fl);
  });
});

describe('case de forme', () => {
  it('50 possédées sur 100 : grand « 50 / 100 », et à côté « À placer : N » ou « Tout est placé »', () => {
    const sp = (s: string): string => s.replace(/\s/g, ' ');
    const t = tileTexts('Cercle', 50, 100, 20);
    expect(sp(t.count)).toBe('50 / 100');
    expect(sp(t.toPlace)).toBe('À placer : 30');
    expect(sp(tileTexts('Cercle', 50, 100, 50).toPlace)).toBe('Tout est placé');
    expect(tileTexts('Cercle', 0, 100, 0).toPlace).toBe('Aucune');
    expect(sp(tileTexts('Cercle', 1500, 2000, 0).count)).toBe('1 500 / 2 000');
    expect(sp(tileTexts('Cercle', 50, null, 0).count)).toBe('50');
    expect(sp(t.label)).toContain('armée 50 sur 100');
  });
});

describe('gomme sur un coup de pinceau', () => {
  it('gomme 1 000 au centre d’un coup de pinceau 1 000 : tout le bloc, coins compris', () => {
    const f = new Formation(Z, stock({ [CERCLE]: 1000 }));
    expect(f.stamp(CERCLE, -60, 0, 1000)).toBe(1000);
    expect(f.erasePlan(-60, 0, 1000).length).toBe(1000);
  });
});
