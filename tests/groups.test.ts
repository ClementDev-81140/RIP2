// Retours de l'étape 4 : ordres par groupe côté préparation (formation, annulation, copier / coller,
// déplacement, enregistrement, anciens motifs sans ordres) et passage à la simulation.
import { describe, expect, it } from 'vitest';
import { ORDER_MARCHE, ORDER_TENIR, ORDRES_GROUPE } from '../src/data/combat.ts';
import { PREP } from '../src/data/prep.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { enemyFormation, prepSetup } from '../src/prep/battle.ts';
import { Formation, History, clampWait, rectFromCorners, simplifyTrace } from '../src/prep/formation.ts';
import { FormationStore, type KeyValueStore, parsePattern } from '../src/prep/storage.ts';
import { PRACTICE_BATTLES } from '../src/data/prep.ts';

const CERCLE = kindIndex('cercle');
const TRIANGLE = kindIndex('triangle');
const Z = PREP.zoneJoueur;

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

function army(): Formation {
  const o = new Array<number>(KIND_COUNT).fill(0);
  o[CERCLE] = 500;
  o[TRIANGLE] = 200;
  const f = new Formation(Z, o);
  // Deux blocs : Cercles colonnes 26-29, Triangles colonnes 10-13 (rangées 20-39).
  for (let c = 26; c < 30; c++) for (let r = 20; r < 40; r++) f.place(CERCLE, c, r);
  for (let c = 10; c < 14; c++) for (let r = 20; r < 40; r++) f.place(TRIANGLE, c, r);
  return f;
}

const front = rectFromCorners(26, 20, 29, 39);
const back = rectFromCorners(10, 20, 13, 39);
const groupsOf = (f: Formation) => f.activeGroups().map((g) => ({ g, ...f.groups[g]!, n: f.groupSize(g) }));

describe('ordres par groupe dans la formation', () => {
  it('une sélection devient un groupe ; le même groupe choisi en entier est modifié, pas recréé', () => {
    const f = army();
    const ids = f.idsInRect(front);
    expect(f.setGroupOrder(ids, { ordre: 'marche', attente: 5, trajet: [] })).toBe(0);
    expect(f.setGroupOrder(ids, { ordre: 'marche', attente: 12, trajet: [0, 0] })).toBe(0);
    expect(groupsOf(f)).toEqual([{ g: 0, ordre: 'marche', attente: 12, trajet: [0, 0], n: 80 }]);
    // Une partie du groupe forme un nouveau groupe.
    const part = f.idsInRect(rectFromCorners(26, 20, 29, 29));
    expect(f.setGroupOrder(part, { ordre: 'tenir', attente: 0, trajet: [] })).toBe(1);
    expect(groupsOf(f).map((g) => g.n)).toEqual([40, 40]);
    f.clearGroupOrder(part);
    expect(groupsOf(f).map((g) => g.g)).toEqual([0]);
  });

  it('bornes : attente 1-60 s (0 = aucune), pointsMax points au plus, 16 groupes au plus', () => {
    expect([clampWait(-3), clampWait(0), clampWait(0.4), clampWait(7.6), clampWait(600)]).toEqual([0, 0, 1, 8, ORDRES_GROUPE.attenteMax]);
    const f = army();
    const long = Array.from({ length: 2 * ORDRES_GROUPE.pointsMax + 4 }, (_, i) => i);
    f.setGroupOrder(f.idsInRect(front), { ordre: 'marche', attente: 99, trajet: long });
    expect(f.groups[0]!.attente).toBe(60);
    expect(f.groups[0]!.trajet).toEqual(long.slice(0, 2 * ORDRES_GROUPE.pointsMax));
    let made = 0;
    for (let r = 20; r < 40; r++) if (f.setGroupOrder(f.idsInRect(rectFromCorners(10, r, 13, r)), { ordre: 'tenir', attente: 0, trajet: [] }) >= 0) made++;
    expect(made).toBe(ORDRES_GROUPE.groupesMax - 1);
    expect(f.activeGroups().length).toBe(ORDRES_GROUPE.groupesMax);
  });

  it('ANNULER rend l’état d’avant l’ordre (History)', () => {
    const f = army();
    const h = new History();
    h.record(f, () => f.setGroupOrder(f.idsInRect(front), { ordre: 'marche', attente: 5, trajet: [] }));
    h.record(f, () => f.setGroupOrder(f.idsInRect(front), { ordre: 'marche', attente: 5, trajet: [-20, -10] }));
    expect(f.groups[0]!.trajet).toEqual([-20, -10]);
    h.undo(f);
    expect(groupsOf(f)).toEqual([{ g: 0, ordre: 'marche', attente: 5, trajet: [], n: 80 }]);
    h.undo(f);
    expect(f.activeGroups()).toEqual([]);
  });

  it('retirer une unité (échange avec la dernière) garde le groupe des autres', () => {
    const f = army();
    f.setGroupOrder(f.idsInRect(back), { ordre: 'tenir', attente: 0, trajet: [] });
    f.deleteRect(rectFromCorners(26, 20, 29, 25));
    const ids = f.idsInRect(back);
    expect(ids.length).toBe(80);
    expect(f.groupOf(ids)).toEqual({ g: 0, whole: true });
  });

  it('déplacer un groupe entier déplace son trajet ; copier / coller crée un nouveau groupe décalé', () => {
    const f = army();
    const x = Z.minX + 30;
    f.setGroupOrder(f.idsInRect(front), { ordre: 'marche', attente: 3, trajet: [x, 0] });
    f.move(front, 0, -10);
    expect(f.groups[0]!.trajet).toEqual([x, -10]);
    const moved = rectFromCorners(26, 10, 29, 29);
    const p = f.copy(moved)!;
    expect(p.groupes).toEqual([{ ordre: 'marche', attente: 3, trajet: [4, -10 - Z.minY - 10] }]);
    const res = f.paste(p, 18, 10);
    expect(res.skipped).toBe(0);
    const gs = groupsOf(f);
    expect(gs.length).toBe(2);
    expect(gs[1]!.trajet[0]).toBeCloseTo(x - 8);
    expect(gs[1]!.attente).toBe(3);
  });

  it('toPattern / load et l’enregistrement gardent les ordres ; un ancien motif sans ordres se charge', () => {
    const f = army();
    f.setGroupOrder(f.idsInRect(front), { ordre: 'marche', attente: 8, trajet: [-20, 5, 10, 5] });
    f.setGroupOrder(f.idsInRect(back), { ordre: 'tenir', attente: 0, trajet: [] });
    const kv = new MemoryStore();
    new FormationStore(kv).save('Ordres', f.toPattern(), 1);
    const loaded = new FormationStore(kv).list()[0]!.motif;
    const g = army();
    g.clear();
    g.load(loaded);
    expect(groupsOf(g)).toEqual(groupsOf(f));
    // Brouillon (même format, lu par parsePattern).
    const h = army();
    h.clear();
    h.load(parsePattern(JSON.stringify(f.toPattern()))!);
    expect(groupsOf(h).map((x) => [x.ordre, x.attente, x.n])).toEqual([
      ['marche', 8, 80],
      ['tenir', 0, 80],
    ]);
    // Ancien motif (avant les ordres) : pas de champ groupes.
    const old = parsePattern(JSON.stringify({ cells: [CERCLE, 0, 0, CERCLE, 1, 0], width: 2, height: 1, king: -1 }));
    expect(old).not.toBeNull();
    const o = army();
    o.clear();
    expect(o.load(old!).placed).toBe(2);
    expect(o.activeGroups()).toEqual([]);
    // Ordres abîmés : ignorés, le motif reste lisible.
    const broken = parsePattern(JSON.stringify({ cells: [CERCLE, 0, 0], width: 1, height: 1, king: -1, groupes: [{ ordre: 'danse' }], groupeCases: [0] }));
    expect(broken).toEqual({ cells: [CERCLE, 0, 0], width: 1, height: 1, king: -1 });
  });

  it('ancienne liste de formations (fichier v1 sans ordres) relue telle quelle', () => {
    const kv = new MemoryStore();
    kv.setItem(PREP.cleFormations, JSON.stringify({ version: 1, formations: [{ nom: 'Vieille', date: 3, motif: { cells: [CERCLE, 0, 0], width: 1, height: 1, king: -1 } }] }));
    const l = new FormationStore(kv).list();
    expect(l.map((x) => x.nom)).toEqual(['Vieille']);
    expect(l[0]!.motif.groupes).toBeUndefined();
  });

  it('toPlacements / prepSetup transmettent groupes et appartenance', () => {
    const f = army();
    f.setGroupOrder(f.idsInRect(back), { ordre: 'tenir', attente: 0, trajet: [] });
    f.setGroupOrder(f.idsInRect(front), { ordre: 'marche', attente: 10, trajet: [0, 0] });
    const s = prepSetup(f, enemyFormation(PRACTICE_BATTLES[0]!), 'marche', 'marche');
    const a = s.armies[0];
    expect(a.order).toBe(ORDER_MARCHE);
    // Ordre d'apparition des unités : les Cercles (groupe MARCHE) ont été peints en premier.
    expect(a.groups).toEqual([
      { order: ORDER_MARCHE, wait: 10, path: [0, 0] },
      { order: ORDER_TENIR, wait: 0, path: [] },
    ]);
    expect(a.unitGroups!.length).toBe(f.count);
    expect(new Set(a.unitGroups)).toEqual(new Set([0, 1]));
    // Sans groupe : -1 partout, aucun groupe.
    const g = army();
    const p = g.toPlacements();
    expect(p.groups).toEqual([]);
    expect(p.unitGroups.every((v) => v === -1)).toBe(true);
  });
});

describe('tracé du trajet', () => {
  it('ligne droite : seulement l’arrivée', () => {
    const pts: number[] = [];
    for (let i = 0; i <= 20; i++) pts.push(i, 0);
    expect(simplifyTrace(pts, 3, 1)).toEqual([20, 0]);
  });

  it('un coude : le coin puis l’arrivée ; jamais plus de 3 points', () => {
    const pts: number[] = [];
    for (let i = 0; i <= 10; i++) pts.push(i, 0);
    for (let i = 1; i <= 10; i++) pts.push(10, i);
    expect(simplifyTrace(pts, 3, 1)).toEqual([10, 0, 10, 10]);
    const zig: number[] = [];
    for (let i = 0; i <= 40; i++) zig.push(i, i % 2 === 0 ? 0 : 5);
    expect(simplifyTrace(zig, 3, 1).length).toBe(6);
  });
});

describe('fenêtre des réserves', () => {
  it('les renforts se déploient pendant les 30 premières secondes', async () => {
    const { EFFETS, SKILLS } = await import('../src/data/skills.ts');
    expect(EFFETS.reserves.duree).toBe(30);
    expect(SKILLS.find((s) => s.id === 'a_reserves')!.effet).toContain('30 premières secondes');
  });
});
