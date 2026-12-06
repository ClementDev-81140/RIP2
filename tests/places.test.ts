// Place sur le champ (docs/RETOURS_EQUILIBRAGE.md, point 1) : on ne peut pas acheter ce qu'on ne
// peut pas poser ; toute armée achetable se pose en entier (« Tout placer ») ; anciennes sauvegardes.
import { describe, expect, it } from 'vitest';
import { CAMPAIGN, levelLayout } from '../src/data/campaign.ts';
import { PREP } from '../src/data/prep.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../src/data/units.ts';
import { Formation, footprint } from '../src/prep/formation.ts';
import { autoFormation } from '../src/progress/autoformation.ts';
import {
  RAISON_PLACE,
  armyCells,
  armyGold,
  enforcePlaceLimit,
  maxRecruit,
  placesDisponibles,
  recruit,
  recruitLimit,
  zoneCells,
} from '../src/progress/economy.ts';
import { perksOf } from '../src/progress/perks.ts';
import { EMPTY_RECORD, newSave, type SaveState } from '../src/progress/save.ts';

const k = kindIndex;
const ALL = SKILLS.map((s) => s.id);
const MAX_CAP = perksOf(ALL).capacite;

/** Sauvegarde : toutes les améliorations, beaucoup d'or, les `won` premiers niveaux gagnés. */
function save(won: number, armee: number[] = new Array<number>(KIND_COUNT).fill(0)): SaveState {
  const niveaux = Object.fromEntries(CAMPAIGN.slice(0, won).map((l) => [l.id, { ...EMPTY_RECORD, victoires: 1 }]));
  return { ...newSave(), or: 10_000_000, competences: ALL, armee, niveaux };
}

/** Graine fixe : mélanges pseudo-aléatoires reproductibles. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Recrute au hasard (formes et quantités) jusqu'à ce que plus rien ne passe : un mélange « au maximum ». */
function fillRandom(s: SaveState, seed: number): SaveState {
  const r = rng(seed);
  for (let guard = 0; guard < 10_000; guard++) {
    const open = Array.from({ length: KIND_COUNT }, (_, i) => i).filter((i) => maxRecruit(s, i) > 0);
    if (open.length === 0) break;
    const kind = open[Math.floor(r() * open.length)]!;
    const n = Math.max(1, Math.floor(r() * maxRecruit(s, kind)));
    const res = recruit(s, kind, n);
    if (!res.ok) throw new Error(res.raison);
    s = res.save;
  }
  return s;
}

describe('Place sur le champ', () => {
  it('emprise : 1 case (formes de base), 4 (Pentagone, Cerf-volant, Chevron), 9 (Hexagone)', () => {
    expect(UNITS.map((u, i) => [u.id, footprint(i) ** 2])).toEqual([
      ['cercle', 1], ['carre', 1], ['triangle', 1], ['losange', 1], ['pentagone', 4], ['hexagone', 9], ['cerfVolant', 4], ['chevron', 4],
    ]);
    expect(armyCells([10, 0, 0, 0, 1, 1, 0, 1])).toBe(10 + 4 + 9 + 4);
  });

  it('place disponible = surface (calculée) de la plus grande zone des niveaux débloqués', () => {
    const z = PREP.zoneJoueur;
    expect(zoneCells(z)).toBe((z.maxX - z.minX) * (z.maxY - z.minY));
    expect(placesDisponibles(newSave())).toBe(2048);
    // Niveau 10 gagné : le niveau 11 (zone plus grande) est débloqué.
    const z11 = zoneCells(levelLayout(CAMPAIGN[10]!).zoneJoueur);
    expect(z11).toBeGreaterThan(2048);
    expect(placesDisponibles(save(10))).toBe(z11);
    const biggest = Math.max(...CAMPAIGN.map((l) => zoneCells(levelLayout(l).zoneJoueur)));
    expect(placesDisponibles(save(50))).toBe(biggest);
    // Toute l'armée maximale tient dans la plus grande zone.
    expect(armyCells(MAX_CAP)).toBeLessThanOrEqual(biggest);
  });

  it('on ne peut pas acheter au-delà de la place : raison « Plus de place sur le champ », Max borné', () => {
    let s = save(0);
    const cercle = k('cercle');
    expect(maxRecruit(s, cercle)).toBe(Math.min(MAX_CAP[cercle]!, 2048));
    s = (recruit(s, cercle, 2000) as { save: SaveState }).save;
    expect(maxRecruit(s, cercle)).toBe(48);
    expect(maxRecruit(s, k('hexagone'))).toBe(5); // 48 cases / 9
    const r = recruit(s, cercle, 49);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.raison).toContain(RAISON_PLACE);
    s = (recruit(s, cercle, 48) as { save: SaveState }).save;
    expect(armyCells(s.armee)).toBe(2048);
    expect(recruitLimit(s, k('carre'))).toBe('place');
    expect(maxRecruit(s, k('carre'))).toBe(0);
  });

  for (const [won, label] of [[0, 'zone de départ (2 048 cases)'], [50, 'plus grande zone']] as const) {
    it(`toute armée achetable se pose en entier (mélanges au maximum, ${label})`, () => {
      const zone = won === 0 ? PREP.zoneJoueur : CAMPAIGN.map((l) => levelLayout(l).zoneJoueur).sort((a, b) => zoneCells(b) - zoneCells(a))[0]!;
      for (let seed = 1; seed <= 12; seed++) {
        const s = fillRandom(save(won), seed);
        expect(armyCells(s.armee)).toBeLessThanOrEqual(placesDisponibles(s));
        // Formation vide : Tout placer.
        const f = new Formation(zone, s.armee);
        expect(f.placeAll(), `graine ${seed}`).toBe('pose');
        expect(f.allPlaced()).toBe(true);
        // Formation automatique (joueur simulé) : tout est posé aussi.
        const a = autoFormation(s.armee, 'rangs', true, zone);
        for (let i = 0; i < KIND_COUNT; i++) expect(a.placed[i], `graine ${seed}, ${UNITS[i]!.id}`).toBe(s.armee[i]);
      }
    });
  }

  it('lourds au maximum, puis des Cercles jusqu’à la dernière case : tout se pose', () => {
    let s = save(0);
    const all = (id: Parameters<typeof k>[0]): void => {
      const n = maxRecruit(s, k(id));
      if (n > 0) s = (recruit(s, k(id), n) as { save: SaveState }).save;
    };
    for (const id of ['hexagone', 'pentagone', 'cerfVolant', 'chevron', 'losange', 'triangle', 'carre', 'cercle'] as const) all(id);
    expect(armyCells(s.armee)).toBe(2048);
    const f = new Formation(PREP.zoneJoueur, s.armee);
    expect(f.placeAll()).toBe('pose');
    expect(f.count).toBe(s.armee.reduce((a, b) => a + b, 0));
  });

  it('Tout placer sur une place morcelée : l’armée est reposée en bloc, Roi compris', () => {
    const owned = [1900, 0, 0, 0, 0, 16, 0, 0]; // 1 900 + 144 = 2 044 cases sur 2 048
    const f = new Formation(PREP.zoneJoueur, owned);
    // Un Cercle sur deux en damier : plus aucun carré 3 × 3 libre.
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if ((r + c) % 2 === 0) f.place(k('cercle'), c, r);
    f.toggleKing(f.centerX(0), f.centerY(0));
    expect(f.king).toBeGreaterThanOrEqual(0);
    expect(f.placeAll()).toBe('repose');
    expect(f.allPlaced()).toBe(true);
    expect(f.king).toBeGreaterThanOrEqual(0);
    // Déjà tout posé : rien ne bouge.
    const v = f.version;
    expect(f.placeAll()).toBe('pose');
    expect(f.version).toBe(v);
  });

  it('Tout placer garde les unités déjà peintes quand la place suffit', () => {
    const f = new Formation(PREP.zoneJoueur, [100, 10, 0, 0, 0, 2, 0, 0]);
    f.paint(k('cercle'), -20, 0, 7);
    const kept = f.count;
    const c0 = f.col.slice(0, kept);
    expect(f.placeAll()).toBe('pose');
    expect(f.col.slice(0, kept)).toEqual(c0);
    expect(f.count).toBe(112);
  });

  it('sauvegarde au-dessus de la limite : excédent retiré (le moins d’or par case d’abord) et remboursé', () => {
    const s = save(0, [...MAX_CAP]);
    const before = armyCells(s.armee);
    expect(before).toBeGreaterThan(2048);
    const r = enforcePlaceLimit(s);
    expect(armyCells(r.save.armee)).toBeLessThanOrEqual(2048);
    expect(armyCells(r.save.armee)).toBeGreaterThan(2048 - 9);
    expect(r.rembourse).toBe(armyGold(s.armee) - armyGold(r.save.armee));
    expect(r.save.or).toBe(s.or + r.rembourse);
    // Les Cercles partent les premiers ; les lourds sont gardés.
    expect(r.retires[k('cercle')]).toBeGreaterThan(0);
    expect(r.save.armee[k('chevron')]).toBe(MAX_CAP[k('chevron')]);
    // Sous la limite : rien ne change.
    expect(enforcePlaceLimit(r.save).rembourse).toBe(0);
    expect(enforcePlaceLimit(save(50, [...MAX_CAP])).rembourse).toBe(0);
  });

  it('une formation enregistrée plus grande que l’armée possédée reste chargeable', () => {
    const big = autoFormation(MAX_CAP, 'rangs', true, PREP.zoneJoueur).toPattern();
    const f = new Formation(PREP.zoneJoueur, [500, 100, 100, 50, 0, 0, 0, 0]);
    const res = f.load(big);
    expect(res).toBeTruthy();
    for (let i = 0; i < KIND_COUNT; i++) expect(f.placed[i]).toBeLessThanOrEqual(f.owned[i]!);
    expect(f.count).toBeGreaterThan(0);
  });
});
