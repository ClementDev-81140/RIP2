// Bac à sable (cahier §8) : format de fichier, validation, terrain, zones, armée peinte -> blocs,
// rencontres (déblocage), stockage séparé de la sauvegarde de campagne.
import { describe, expect, it } from 'vitest';
import { BACASABLE, BACASABLE_STOCKAGE } from '../src/data/bacasable.ts';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { MODES_STOCKAGE } from '../src/data/modes.ts';
import { PREP } from '../src/data/prep.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../src/data/units.ts';
import { enemyFormation } from '../src/prep/battle.ts';
import { Formation } from '../src/prep/formation.ts';
import { SAVE_KEY } from '../src/progress/save.ts';
import {
  ATOUTS_JOUEUR,
  ATOUTS_ENNEMI,
  SandboxFileError,
  blockCounts,
  eraseTerrain,
  formationBlocks,
  kingAllowed,
  levelProblems,
  newLevel,
  paintTerrain,
  parseSandbox,
  parseSandboxText,
  placePlayer,
  resizeField,
  sandboxSetup,
  snapRect,
  snapZone,
  toFileObject,
  toFileText,
  type SandboxLevel,
} from '../src/sandbox/level.ts';
import { SandboxLevels } from '../src/sandbox/storage.ts';
import { loadEncounters, recordEncounters, setupShapes } from '../src/sandbox/unlock.ts';
import { runBattle } from '../src/sim/battle.ts';
import { wallCells } from '../src/sim/walls.ts';

const memStore = (init: [string, string][] = []): { map: Map<string, string>; getItem(k: string): string | null; setItem(k: string, v: string): void } => {
  const map = new Map<string, string>(init);
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
};

const all = (): number[] => new Array<number>(KIND_COUNT).fill(Infinity);

const cells = (f: Formation): string[] => {
  const out: string[] = [];
  for (let i = 0; i < f.count; i++) out.push(`${f.kinds[i]}:${f.col[i]}:${f.row[i]}`);
  return out.sort();
};

/** Erreur de fichier attendue (message en français contenant `part`). */
const fails = (raw: unknown, part: string): void => {
  let msg = '';
  try {
    parseSandbox(raw);
  } catch (err) {
    expect(err).toBeInstanceOf(SandboxFileError);
    msg = (err as Error).message;
  }
  expect(msg, `message attendu : ${part}`).toContain(part);
};

describe('Bac à sable : format de fichier', () => {
  it('export -> import redonne le même niveau (aller-retour exact)', () => {
    const l: SandboxLevel = {
      ...newLevel('Pont du nord'),
      ordre: 'tenir',
      roi: true,
      dureeMax: 240,
      objectif: 'survivre',
      terrain: [
        { type: 'eau', x0: -4, y0: -38, x1: 4, y1: 38 },
        { type: 'pont', x0: -4, y0: -4, x1: 4, y1: 4 },
      ],
      vagues: [{ temps: 20, blocs: [{ forme: 'carre', x: 40, y: 20, profondeur: 2, largeur: 4 }] }],
      ameliorations: ['c_blades', 's_mail'],
      joueur: { ordre: 'tenir', blocs: [{ forme: 'cercle', x: -26, y: 0, profondeur: 4, largeur: 8 }], roi: [-26.5, 0.5], ameliorations: ['c_general'] },
    };
    const back = parseSandboxText(toFileText(l));
    expect(toFileObject(back)).toEqual(toFileObject(l));
    expect(toFileObject(l).format).toBe('rip2-niveau');
    expect(toFileObject(l).version).toBe(1);
  });

  it('un niveau de campagne (docs/NIVEAUX.md) s’importe tel quel, sans armée magenta', () => {
    for (const id of ['n01', 'n12', 'n20', 'n30']) {
      const src = CAMPAIGN.find((c) => c.id === id)!;
      const l = parseSandbox(JSON.parse(JSON.stringify(src)));
      expect(l.nom).toBe(src.nom);
      expect(l.blocs).toEqual(src.blocs);
      expect(l.terrain).toEqual(src.terrain ?? []);
      expect(l.joueur.blocs).toEqual([]);
    }
  });

  it('fichiers refusés avec un message clair', () => {
    const ok = toFileObject(newLevel());
    expect(() => parseSandboxText('{ pas du json')).toThrow(/Fichier illisible : ce n’est pas du JSON valide/);
    expect(() => parseSandboxText('')).toThrow(/Fichier vide/);
    expect(() => parseSandboxText('x'.repeat(BACASABLE.fichierMax + 1))).toThrow(/Fichier trop gros/);
    fails([1, 2], 'un objet JSON');
    fails({ format: 'autre-jeu', version: 1 }, 'n’est pas un niveau RIP2');
    fails({ bonjour: 1 }, 'ni « format », ni « blocs »');
    fails({ ...ok, version: 7 }, 'version plus récente (7)');
    fails({ ...ok, ordre: 'courir' }, 'ordre inconnu : courir');
    fails({ ...ok, blocs: [{ forme: 'octogone', x: 0, y: 0, profondeur: 1, largeur: 1 }] }, 'armée cyan, bloc 1 : forme inconnue : octogone');
    fails({ ...ok, joueur: { blocs: [{ forme: 'cercle', x: 0, y: 0, profondeur: 1.5, largeur: 1 }] } }, 'armée magenta, bloc 1 : profondeur et largeur entières');
    fails({ ...ok, terrain: [{ type: 'lave', x0: 0, y0: 0, x1: 2, y1: 2 }] }, 'terrain inconnu : lave');
    fails({ ...ok, terrain: [{ type: 'mur', x0: 0, y0: 0, x1: 200, y1: 2 }] }, 'terrain 1 : hors du champ');
    fails({ ...ok, terrain: [{ type: 'mur', x0: 4, y0: 0, x1: 2, y1: 2 }] }, 'terrain 1 : rectangle vide');
    fails({ ...ok, champ: { minX: -500, minY: -38, maxX: 500, maxY: 38 } }, 'champ : largeur 1');
    fails({ ...ok, zoneEnnemie: { minX: -20, minY: -32, maxX: 44, maxY: 32 } }, 'se chevauchent');
    fails({ ...ok, zoneJoueur: { minX: -80, minY: -32, maxX: -12, maxY: 32 } }, 'zone magenta : elle doit tenir dans le champ');
    fails({ ...ok, dureeMax: 5 }, '« dureeMax » doit être entre 10 et 3600');
    fails({ ...ok, ameliorations: ['e_chest'] }, 'amélioration sans objet pour l’ennemi : e_chest');
    fails({ ...ok, ameliorations: ['inconnue'] }, 'amélioration inconnue : inconnue');
    fails({ ...ok, joueur: { ameliorations: ['e_chest'] } }, 'ne change rien en bataille');
    fails({ ...ok, joueur: { roi: 'au centre' } }, '« roi » doit être une position [x, y]');
    fails({ ...ok, blocs: [{ forme: 'cercle', x: 26, y: 0, profondeur: 400, largeur: 400 }] }, 'armée cyan : 160');
    fails({ ...ok, vagues: [{ temps: 30, blocs: [] }] }, 'une vague a au moins un bloc');
  });

  it('un niveau sans armée cyan reste lisible (brouillon), mais reste vide', () => {
    const l = parseSandbox({ ...toFileObject(newLevel()), blocs: [] });
    expect(l.blocs).toEqual([]);
    expect(enemyFormation(l).count).toBe(0);
  });
});

describe('Bac à sable : terrain et zones', () => {
  const champ = newLevel().champ;

  it('les rectangles sont collés à la grille du terrain (blocs de 2) et restent dans le champ', () => {
    expect(snapRect(champ, -3.2, 1.1, 5.4, 2.2)).toEqual({ minX: -4, minY: 0, maxX: 6, maxY: 4 });
    expect(snapRect(champ, 2.5, 2.5, 2.5, 2.5)).toEqual({ minX: 2, minY: 2, maxX: 4, maxY: 4 });
    expect(snapRect(champ, -80, -80, 80, 80)).toEqual(champ);
  });

  it('peindre remplace le terrain recouvert ; le pont se pose sur l’eau ; la gomme découpe', () => {
    let t = paintTerrain([], 'eau', { minX: -4, minY: -38, maxX: 4, maxY: 38 });
    t = paintTerrain(t, 'pont', { minX: -4, minY: -4, maxX: 4, maxY: 4 });
    expect(t.map((r) => r.type)).toEqual(['eau', 'pont']);
    const cellsOf = (rects: typeof t): Map<string, string> => new Map(wallCells(rects, champ.minX, champ.minY, champ.maxX, champ.maxY).map((c) => [`${c.x},${c.y}`, String(c.type)]));
    expect(cellsOf(t).size).toBe(4 * 38);
    // Un roc sur la rivière la coupe en deux.
    const r = paintTerrain(t, 'roc', { minX: -4, minY: 20, maxX: 4, maxY: 24 });
    expect(r.filter((x) => x.type === 'eau')).toHaveLength(2);
    // La gomme retire tout sous le rectangle (pont compris).
    const g = eraseTerrain(r, { minX: -4, minY: -10, maxX: 4, maxY: 10 });
    expect(g.some((x) => x.type === 'pont')).toBe(false);
    const after = cellsOf(g);
    expect(after.size).toBe(4 * 38 - 4 * 10);
  });

  it('zones : entières, dans le champ, assez grandes, sans chevauchement', () => {
    const l = newLevel();
    expect(snapZone(champ, l.zoneEnnemie, -40.4, -10.2, -20.5, 10.7)).toEqual({ minX: -41, minY: -11, maxX: -20, maxY: 11 });
    expect(snapZone(champ, l.zoneEnnemie, -40, 0, -39, 1)).toMatch(/Zone trop petite/);
    expect(snapZone(champ, l.zoneEnnemie, -20, -10, 20, 10)).toMatch(/chevaucher/);
  });

  it('changer la taille du champ rogne le terrain et ramène les zones dans le champ', () => {
    const l: SandboxLevel = { ...newLevel(), terrain: [{ type: 'mur', x0: 30, y0: -30, x1: 48, y1: 30 }] };
    const s = resizeField(l, 61, 47);
    expect(s.champ).toEqual({ minX: -30, minY: -24, maxX: 30, maxY: 24 });
    expect(levelProblems(s)).toEqual([]);
    expect(s.terrain).toEqual([]);
    expect(resizeField(l, 80, 60).terrain).toEqual([{ type: 'mur', x0: 30, y0: -30, x1: 40, y1: 30 }]);
    const big = resizeField(l, 1000, 1000);
    expect(big.champ.maxX - big.champ.minX).toBe(BACASABLE.champMax.largeur);
    expect(big.zoneJoueur).toEqual(l.zoneJoueur);
  });
});

describe('Bac à sable : armée peinte -> blocs', () => {
  it('une armée peinte au hasard (8 formes) redevient exactement la même après blocs', () => {
    const zone = { minX: 12, minY: -32, maxX: 44, maxY: 32 };
    const f = new Formation(zone, all());
    let seed = 7;
    const rnd = (): number => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
    for (let i = 0; i < 400; i++) f.place(Math.floor(rnd() * KIND_COUNT), Math.floor(rnd() * 32), Math.floor(rnd() * 64));
    for (let i = 0; i < 6; i++) f.placeBlock(kindIndex('cercle'), 20 + i, -20 + 7 * i, 5, 9);
    const { blocs } = formationBlocks(f);
    expect(blocs.length).toBeLessThan(f.count);
    const g = new Formation(zone, all());
    for (const b of blocs) g.placeBlock(kindIndex(b.forme), b.x, b.y, b.profondeur, b.largeur);
    expect(cells(g)).toEqual(cells(f));
    expect(blockCounts(blocs).reduce((a, b) => a + b, 0)).toBe(f.count);
  });

  it('un rectangle plein donne un seul bloc ; les ordres de groupe suivent les blocs', () => {
    const zone = PREP.zoneEnnemie;
    const f = new Formation(zone, all());
    f.placeBlock(kindIndex('carre'), 26, 0, 4, 10);
    expect(formationBlocks(f).blocs).toEqual([{ forme: 'carre', x: 26, y: 0, profondeur: 4, largeur: 10 }]);
    const ids = Array.from({ length: f.count }, (_, i) => i);
    f.setGroupOrder(ids, { ordre: 'tenir', attente: 0, trajet: [] });
    expect(formationBlocks(f).blocs[0]!.ordre).toBe('tenir');
  });

  it('l’armée magenta se pose avec son Roi ; le Roi n’est permis qu’avec l’atout qui le donne', () => {
    const l = newLevel();
    const f = new Formation(l.zoneJoueur, all());
    const lost = placePlayer(f, { ...l.joueur, roi: [-26.5, 0.5] });
    expect(lost).toBe(0);
    expect(f.count).toBe(120);
    expect(f.king).toBeGreaterThanOrEqual(0);
    expect(kingAllowed(l)).toBe(false);
    const roi = SKILLS.find((s) => s.effets.some((e) => e.type === 'roi'))!;
    expect(kingAllowed({ ...l, joueur: { ...l.joueur, ameliorations: [roi.id] } })).toBe(true);
    expect(placePlayer(f, { ...l.joueur, blocs: [{ forme: 'cercle', x: 0, y: 0, profondeur: 4, largeur: 4 }] })).toBe(16);
  });
});

describe('Bac à sable : écran des atouts et bataille', () => {
  it('atouts : seules les améliorations qui changent une bataille ; cyan = règles des niveaux', () => {
    expect(ATOUTS_JOUEUR.length).toBeGreaterThan(10);
    expect(ATOUTS_JOUEUR.some((s) => s.id === 'e_chest')).toBe(false);
    expect(ATOUTS_JOUEUR.some((s) => s.effets.some((e) => e.type === 'roi'))).toBe(true);
    for (const s of ATOUTS_ENNEMI) expect(() => parseSandbox({ ...toFileObject(newLevel()), ameliorations: [s.id] })).not.toThrow();
    expect(ATOUTS_ENNEMI.length).toBeLessThanOrEqual(ATOUTS_JOUEUR.length);
  });

  it('la bataille d’essai est déterministe et suit les atouts, le terrain et l’objectif', () => {
    const l: SandboxLevel = { ...newLevel(), terrain: [{ type: 'roc', x0: -2, y0: -10, x1: 2, y1: 10 }], objectif: 'aneantir' };
    const magenta = new Formation(l.zoneJoueur, all());
    placePlayer(magenta, l.joueur);
    const run = (lv: SandboxLevel): ReturnType<typeof runBattle> => runBattle(sandboxSetup(magenta, enemyFormation(lv), lv, 'marche'));
    const a = run(l);
    const b = run(l);
    expect(a.time).toBe(b.time);
    expect(a.winner).toBe(b.winner);
    expect(sandboxSetup(magenta, enemyFormation(l), l, 'marche').walls?.rects).toHaveLength(1);
    // Des atouts cyan (armure, cadence…) font pencher une bataille égale.
    const strong = { ...l, ameliorations: ATOUTS_ENNEMI.filter((s) => s.branche === 'cercle').map((s) => s.id) };
    const c = run(strong);
    expect(c.winner).toBe('ennemi');
    const survive = runBattle(sandboxSetup(magenta, enemyFormation(l), { ...l, objectif: 'survivre', dureeMax: 10 }, 'tenir'));
    expect(survive.time).toBeLessThanOrEqual(10.1);
  });
});

describe('Bac à sable : déblocage par rencontre', () => {
  it('au départ, seul le Cercle ; une bataille d’un autre mode débloque les formes vues (vagues comprises)', () => {
    const store = memStore();
    expect(loadEncounters(store).map((v, k) => (v ? UNITS[k]!.id : '')).filter(Boolean)).toEqual(['cercle']);
    const lvl = CAMPAIGN.find((l) => (l.vagues ?? []).length > 0)!;
    const s = sandboxSetup(new Formation(PREP.zoneJoueur, all()), enemyFormation(lvl), { ...newLevel(), ...lvl, joueur: newLevel().joueur, ameliorations: [], terrain: lvl.terrain ?? [], vagues: lvl.vagues ?? [] } as SandboxLevel, 'marche');
    const seen = setupShapes(s);
    const fresh = recordEncounters(store, seen);
    expect(fresh.length).toBeGreaterThan(0);
    const now = loadEncounters(store);
    for (let k = 0; k < KIND_COUNT; k++) if (seen[k]) expect(now[k]).toBe(true);
    expect(recordEncounters(store, seen)).toEqual([]);
    expect([...store.map.keys()]).toEqual([BACASABLE_STOCKAGE.cleRencontres]);
  });
});

describe('Bac à sable : stockage séparé de la sauvegarde de campagne', () => {
  it('enregistrer, lister, remplacer, supprimer, brouillon : clés propres au Bac à sable', () => {
    const store = memStore([[SAVE_KEY, '{"campagne":"intacte"}']]);
    const lv = new SandboxLevels(store);
    expect(lv.save(newLevel('Alpha'), 1000)).toEqual({ ok: true, remplace: false });
    expect(lv.save({ ...newLevel('Bêta'), ordre: 'tenir' }, 2000)).toEqual({ ok: true, remplace: false });
    expect(lv.save({ ...newLevel('Alpha'), dureeMax: 99 }, 3000)).toEqual({ ok: true, remplace: true });
    const list = lv.list();
    expect(list.map((e) => e.nom)).toEqual(['Alpha', 'Bêta']);
    expect(list[0]!.niveau!.dureeMax).toBe(99);
    lv.remove('Bêta');
    expect(lv.list().map((e) => e.nom)).toEqual(['Alpha']);
    lv.saveDraft({ ...newLevel('Brouillon'), roi: true });
    expect(lv.loadDraft()!.nom).toBe('Brouillon');
    expect(store.map.get(SAVE_KEY)).toBe('{"campagne":"intacte"}');
    expect([...store.map.keys()].sort()).toEqual([BACASABLE_STOCKAGE.cleBrouillon, BACASABLE_STOCKAGE.cleNiveaux, SAVE_KEY].sort());
  });

  it('un niveau enregistré abîmé est signalé, sans empêcher les autres', () => {
    const store = memStore([[BACASABLE_STOCKAGE.cleNiveaux, JSON.stringify({ version: 1, niveaux: [{ nom: 'Cassé', date: 1, niveau: { format: 'rip2-niveau', version: 1, blocs: 'non' } }] })]]);
    const lv = new SandboxLevels(store);
    lv.save(newLevel('Sain'), 5);
    const l = lv.list();
    expect(l.map((e) => [e.nom, e.niveau !== null])).toEqual([
      ['Sain', true],
      ['Cassé', false],
    ]);
    expect(l[1]!.erreur).toMatch(/blocs/);
  });

  it('au plus BACASABLE.niveauxMax niveaux', () => {
    const lv = new SandboxLevels(memStore());
    for (let i = 0; i < BACASABLE.niveauxMax; i++) expect(lv.save(newLevel(`N${i}`), i).ok).toBe(true);
    expect(lv.save(newLevel('Encore'), 999)).toEqual({ ok: false, raison: expect.stringMatching(/au plus/) });
  });

  it('clés distinctes de la sauvegarde, des brouillons de campagne et du progrès des modes ; sources sans accès à la sauvegarde', () => {
    for (const key of Object.values(BACASABLE_STOCKAGE)) {
      expect(key.startsWith(SAVE_KEY)).toBe(false);
      expect(key).not.toBe(PREP.cleBrouillonCampagne);
      expect(key).not.toBe(PREP.cleBrouillon);
      expect(key).not.toBe(MODES_STOCKAGE.cleProgres);
    }
    const sources = {
      ...import.meta.glob('../src/sandbox/*.ts', { query: '?raw', import: 'default', eager: true }),
      ...import.meta.glob(['../src/data/bacasable.ts', '../src/ui/sandbox.ts'], { query: '?raw', import: 'default', eager: true }),
    } as Record<string, string>;
    expect(Object.keys(sources).length).toBeGreaterThanOrEqual(5);
    for (const [f, text] of Object.entries(sources)) expect(text, f).not.toMatch(/progress\/save|writeSave|SAVE_KEY|campaign\.save|recordBattle|cleProgres/);
  });
});
