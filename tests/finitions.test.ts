// Étape 8 (finitions) : options, sons (logique sans WebAudio), succès, particules.
import { describe, expect, it } from 'vitest';
import { OPTIONS_DEFAUT, OPTIONS_STOCKAGE, PARTICULES, QUALITES } from '../src/data/options.ts';
import { MIXAGE, SONS, type SoundDef } from '../src/data/sons.ts';
import { SUCCES, SUCCES_STOCKAGE } from '../src/data/succes.ts';
import { busGain, loadOptions, parseOptions, saveOptions, scaledCount, urlOverrides } from '../src/progress/options.ts';
import { Achievements, earned, parseAchievements, progressOf, type BattleFacts } from '../src/progress/succes.ts';
import { chocGain, snapshotSounds } from '../src/ui/audio.ts';
import { EVENT_FLOATS, EV_EXPLOSION, EV_MORT, EV_POUVOIR } from '../src/sim/events.ts';
import { H_EVENT_COUNT, H_EVENT_OFFSET, H_PROJ_COUNT } from '../src/sim/protocol.ts';

class MemStore {
  readonly data = new Map<string, string>();
  writes: string[] = [];
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.writes.push(k);
    this.data.set(k, v);
  }
}

const CAMPAGNE = 'rip2.sauvegarde.v1';

describe('options', () => {
  it('lit chaque champ indépendamment et reprend la valeur par défaut des champs invalides', () => {
    expect(parseOptions(null)).toEqual(OPTIONS_DEFAUT);
    expect(parseOptions([1, 2])).toEqual(OPTIONS_DEFAUT);
    const o = parseOptions({ volume: 140, volumeBataille: -3, volumeInterface: 33.4, muet: 'oui', qualite: 'ultra', particules: 'aucune', secousses: false });
    expect(o).toEqual({ ...OPTIONS_DEFAUT, volume: 100, volumeBataille: 0, volumeInterface: 33, particules: 'aucune', secousses: false });
  });

  it('enregistre sous sa propre clé, relit, tolère un stockage cassé', () => {
    const s = new MemStore();
    expect(loadOptions(s)).toEqual(OPTIONS_DEFAUT);
    saveOptions(s, { ...OPTIONS_DEFAUT, qualite: 'basse', muet: true });
    expect(s.writes).toEqual([OPTIONS_STOCKAGE.cle]);
    expect(JSON.parse(s.data.get(OPTIONS_STOCKAGE.cle)!).version).toBe(1);
    expect(loadOptions(s)).toEqual({ ...OPTIONS_DEFAUT, qualite: 'basse', muet: true });
    s.data.set(OPTIONS_STOCKAGE.cle, '{pas du json');
    expect(loadOptions(s)).toEqual(OPTIONS_DEFAUT);
    const broken = { getItem: () => null, setItem: () => { throw new Error('plein'); } };
    expect(() => saveOptions(broken, OPTIONS_DEFAUT)).not.toThrow();
    expect(loadOptions(null)).toEqual(OPTIONS_DEFAUT);
  });

  it("l'adresse remplace qualité, particules et son sans rien enregistrer", () => {
    const o = urlOverrides(OPTIONS_DEFAUT, '?bench=30000&qualite=basse&particules=aucune&son=0');
    expect(o).toEqual({ ...OPTIONS_DEFAUT, qualite: 'basse', particules: 'aucune', muet: true });
    expect(urlOverrides({ ...OPTIONS_DEFAUT, muet: true }, '?son=1').muet).toBe(false);
    expect(urlOverrides(OPTIONS_DEFAUT, '?qualite=ultra&particules=x')).toEqual(OPTIONS_DEFAUT);
  });

  it('volume des bus : général × bus, courbe perceptive, muet = 0', () => {
    const o = { ...OPTIONS_DEFAUT, volume: 50, volumeBataille: 100, volumeInterface: 50 };
    expect(busGain(o, 'bataille', 1)).toBeCloseTo(0.5);
    expect(busGain(o, 'interface', 2)).toBeCloseTo(0.0625);
    expect(busGain({ ...o, muet: true }, 'bataille', 2)).toBe(0);
    expect(busGain({ ...o, volume: 0 }, 'bataille', 2)).toBe(0);
  });

  it('qualités et particules : tables cohérentes', () => {
    expect(QUALITES.map((q) => q.id)).toEqual(['basse', 'moyenne', 'haute']);
    for (let i = 1; i < QUALITES.length; i++) {
      expect(QUALITES[i]!.densiteMax).toBeGreaterThan(QUALITES[i - 1]!.densiteMax);
      expect(QUALITES[i]!.echelle).toBeGreaterThanOrEqual(QUALITES[i - 1]!.echelle);
    }
    expect(PARTICULES.find((p) => p.id === 'aucune')!.mult).toBe(0);
    expect(PARTICULES.find((p) => p.id === 'normales')!.mult).toBe(1);
  });

  it('nombre d’éclats : multiplicateur, partie fractionnaire au hasard, zéro si aucune', () => {
    expect(scaledCount(10, 1, 0.99)).toBe(10);
    expect(scaledCount(10, 0, 0)).toBe(0);
    expect(scaledCount(10, 2, 0.5)).toBe(20);
    expect(scaledCount(10, 0.35, 0.4)).toBe(4); // 3,5 : 0,4 < 0,5 → 4
    expect(scaledCount(10, 0.35, 0.6)).toBe(3);
    let sum = 0;
    for (let i = 0; i < 1000; i++) sum += scaledCount(3, 0.35, i / 1000);
    expect(sum / 1000).toBeCloseTo(1.05, 2);
  });
});

describe('sons', () => {
  const snapWith = (events: number[][], proj: number): Float32Array => {
    const base = 64;
    const s = new Float32Array(base + events.length * EVENT_FLOATS + 8);
    s[H_EVENT_COUNT] = events.length;
    s[H_EVENT_OFFSET] = base;
    s[H_PROJ_COUNT] = proj;
    events.forEach((e, i) => s.set(e, base + i * EVENT_FLOATS));
    return s;
  };

  it('lit morts, chute de Roi, explosions, pouvoirs et volées dans un instantané', () => {
    const s = snapWith(
      [
        [EV_MORT, 1, 2, 0, 0, 0],
        [EV_MORT, 1, 2, 1, 0, 1],
        [EV_EXPLOSION, 3, 3, 0, 4, 0],
        [EV_POUVOIR, 0, 0, 0, 9, 0],
        [EV_MORT, 0, 0, 1, 2, 0],
      ],
      20,
    );
    expect(snapshotSounds(s, 10)).toEqual({ morts: 3, explosions: 1, rois: 1, pouvoirs: 1, volee: true });
    expect(snapshotSounds(s, 20 - MIXAGE.voleeSeuil + 1).volee).toBe(false);
    expect(snapshotSounds(snapWith([], 0), 0)).toEqual({ morts: 0, explosions: 0, rois: 0, pouvoirs: 0, volee: false });
  });

  it('gain du choc : croît avec les morts, plafonné à 1', () => {
    expect(chocGain(0)).toBe(0);
    expect(chocGain(1)).toBeGreaterThan(0);
    expect(chocGain(50)).toBeGreaterThan(chocGain(5));
    expect(chocGain(1e9)).toBe(1);
  });

  it('chaque son a un bus, au moins une note ou un bruit, des durées courtes', () => {
    for (const [id, d] of Object.entries(SONS) as [string, SoundDef][]) {
      expect(['bataille', 'interface'], id).toContain(d.bus);
      const parts = [...(d.notes ?? []), ...(d.bruits ?? [])];
      expect(parts.length, id).toBeGreaterThan(0);
      for (const p of parts) {
        expect(p.duree, id).toBeGreaterThan(0);
        expect(p.debut + p.duree, id).toBeLessThan(3);
        expect(p.gain, id).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('succès', () => {
  const sansNiveau = (b: BattleFacts): BattleFacts => {
    const c: { -readonly [K in keyof BattleFacts]?: BattleFacts[K] } = { ...b };
    delete c.niveau;
    return c as BattleFacts;
  };
  const win: BattleFacts = { jeu: 'campagne', victoire: true, ennemisVaincus: 30, departJoueur: 40, pertes: 0, unites: 70, roiVivant: true, niveau: 12, decisive: true, heroique: false };

  it('identifiants uniques, descriptions en français', () => {
    expect(new Set(SUCCES.map((s) => s.id)).size).toBe(SUCCES.length);
    for (const s of SUCCES) expect(s.description.length).toBeGreaterThan(5);
  });

  it('mérités selon la bataille et la progression', () => {
    const e = earned(win, {}, { ennemis: 30 });
    expect(e).toEqual(expect.arrayContaining(['premiere-victoire', 'decisive', 'niveau-10', 'roi-vivant', 'sans-perte']));
    expect(e).not.toContain('heroique');
    expect(e).not.toContain('niveau-25');
    // Bataille d'essai (pas de niveau) : pas de succès de Campagne.
    expect(earned(sansNiveau(win), {}, { ennemis: 0 })).not.toContain('premiere-victoire');
    // Défaite : rien de la bataille.
    expect(earned({ ...win, victoire: false }, {}, { ennemis: 0 })).toEqual([]);
    expect(earned(null, { tactiqueResolus: 15, rassemblementResolus: 1, etoiles: 50 }, { ennemis: 1000 })).toEqual(
      expect.arrayContaining(['tactique-1', 'tactique-15', 'rassemblement-1', 'etoiles-50', 'ennemis-1000']),
    );
    expect(earned({ ...sansNiveau(win), jeu: 'commandement', commandes: 99 }, {}, { ennemis: 0 })).toContain('commandement');
  });

  it('enregistrés sous leur propre clé, une seule fois, sans toucher la sauvegarde de campagne', () => {
    const s = new MemStore();
    s.data.set(CAMPAGNE, '{"version":1,"or":5}');
    const a = new Achievements(s);
    const t = new Date('2026-12-05T10:00:00Z');
    const fresh = a.record(win, {}, t);
    expect(fresh).toContain('premiere-victoire');
    expect(a.record(win, {}, t)).toEqual([]);
    expect(a.state.ennemis).toBe(60);
    expect(a.state.batailles).toBe(2);
    expect(a.grant('architecte', t)).toBe(true);
    expect(a.grant('architecte', t)).toBe(false);
    expect(new Set(s.writes)).toEqual(new Set([SUCCES_STOCKAGE.cle]));
    expect(s.data.get(CAMPAGNE)).toBe('{"version":1,"or":5}');
    // Relu à l'identique.
    const b = new Achievements(s);
    expect(b.count).toBe(a.count);
    expect(b.has('architecte')).toBe(true);
    expect(b.state.obtenus['premiere-victoire']).toBe(t.toISOString());
  });

  it('lecture tolérante : version inconnue, identifiants inconnus, compteurs invalides', () => {
    expect(parseAchievements({ version: 2, obtenus: { decisive: 'x' } }).obtenus).toEqual({});
    const st = parseAchievements({ version: 1, obtenus: { decisive: '2026', inconnu: '2026', heroique: 3 }, ennemis: -4, batailles: 2.7 });
    expect(st).toEqual({ obtenus: { decisive: '2026' }, ennemis: 0, batailles: 2 });
    const s = new MemStore();
    s.data.set(SUCCES_STOCKAGE.cle, 'cassé');
    expect(new Achievements(s).count).toBe(0);
  });

  it('progression chiffrée pour les barres', () => {
    const st = parseAchievements({ version: 1, obtenus: {}, ennemis: 420, batailles: 3 });
    expect(progressOf('ennemis-1000', st, {})).toBe(420);
    expect(progressOf('tactique-15', st, { tactiqueResolus: 4 })).toBe(4);
    expect(progressOf('decisive', st, {})).toBeNull();
  });
});
