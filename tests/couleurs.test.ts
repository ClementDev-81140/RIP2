// Inversion des couleurs d'équipe (docs/RETOURS_COULEURS.md) : joueur magenta, ennemi cyan,
// interface cyan ; aucune couleur d'équipe en dur hors des données ; la simulation n'a pas bougé.
/// <reference types="node" />
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIELD, SIM } from '../src/data/battle.ts';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { COMMAND_COLORS, EDITOR_COLORS, PREP_COLORS, TEAM_COLORS, TEAM_ENEMY, TEAM_NAMES, TEAM_PLAYER, UI_COLORS, tint } from '../src/data/colors.ts';
import { maxArmySetup } from '../src/progress/maxarmy.ts';
import { SAVE_KEY, parseSave } from '../src/progress/save.ts';
import { parseAchievements } from '../src/progress/succes.ts';
import { parsePattern } from '../src/prep/storage.ts';
import { parseSandbox } from '../src/sandbox/level.ts';
import { winnerOf } from '../src/sim/battle.ts';
import { SimEngine } from '../src/sim/engine.ts';
import { type BattleSetup, demoSetup, duelSetup } from '../src/sim/setup.ts';
import { PHASE_VICTOIRE_ENNEMI, PHASE_VICTOIRE_JOUEUR } from '../src/sim/world.ts';
import { uiColorVars } from '../src/ui/theme.ts';

/** Sources lues telles quelles depuis le disque (chemin depuis la racine → texte), CSS compris. */
const SOURCES: Record<string, string> = {};
const lire = (p: string): void => {
  if (statSync(p).isDirectory()) for (const f of readdirSync(p)) lire(`${p}/${f}`);
  else if (/\.(ts|css|html)$/.test(p)) SOURCES[p] = readFileSync(p, 'utf8');
};
for (const p of ['src', 'scripts', 'index.html']) lire(p);
const source = (p: string): string => SOURCES[p] ?? '';

const MAGENTA = '#FF2BD6';
const CYAN = '#00E5FF';

describe('Couleurs d’équipe inversées', () => {
  it('joueur magenta, ennemi cyan, index d’équipe inchangés', () => {
    expect(TEAM_PLAYER).toBe(0);
    expect(TEAM_ENEMY).toBe(1);
    expect(TEAM_COLORS[TEAM_PLAYER]).toBe(MAGENTA);
    expect(TEAM_COLORS[TEAM_ENEMY]).toBe(CYAN);
    expect(TEAM_NAMES).toEqual(['Magenta', 'Cyan']);
  });

  it('interface cyan ; calques de pose et d’ordres dérivés de la couleur du joueur', () => {
    expect(UI_COLORS.accent).toBe(CYAN);
    expect(UI_COLORS.joueur).toBe(MAGENTA);
    expect(UI_COLORS.ennemi).toBe(CYAN);
    expect(PREP_COLORS.pinceau).toBe('rgba(255, 43, 214, 0.9)');
    expect(PREP_COLORS.fantome).toBe('rgba(255, 43, 214, 0.45)');
    expect(EDITOR_COLORS.zoneJoueur).toBe('rgba(255, 43, 214, 0.95)');
    expect(EDITOR_COLORS.zoneEnnemie).toBe('rgba(0, 229, 255, 0.95)');
    expect(EDITOR_COLORS.pinceau).toBe('rgba(0, 229, 255, 0.55)');
    // Flèches d'ordres et groupes du Commandement : magenta éclairci, jamais cyan.
    expect(PREP_COLORS.groupe).toBe(tint(MAGENTA, 0.4, 0.95));
    expect(COMMAND_COLORS.groupe).toBe(tint(MAGENTA, 0.45, 0.95));
    expect(tint(MAGENTA, 1, 1)).toBe('rgba(255, 255, 255, 1)');
  });

  it('les valeurs par défaut du CSS sont celles des données (premier affichage)', () => {
    const css = source('src/ui/style.css');
    expect(css.length).toBeGreaterThan(1000);
    const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    for (const [k, v] of Object.entries(uiColorVars())) {
      const m = new RegExp(`${k}:\\s*([^;]+);`).exec(root);
      expect(m?.[1]?.trim().toLowerCase(), k).toBe(v.toLowerCase());
    }
  });

  it('aucune couleur d’équipe en dur hors des données (TS, shaders, CSS hors :root, HTML)', () => {
    const files = Object.keys(SOURCES);
    expect(files.length).toBeGreaterThan(50);
    expect(files).toContain('index.html');
    expect(files).toContain('src/ui/style.css');
    expect(files).toContain('src/render/shaders.ts');
    const team = /00e5ff|ff2bd6|0,\s*229,\s*255|255,\s*43,\s*214|5ff0ff|150,\s*242,\s*255|120,\s*240,\s*255/i;
    const bad: string[] = [];
    for (const f of files) {
      if (f.startsWith('src/data/')) continue;
      let text = source(f);
      if (f.endsWith('.css')) text = text.replace(/:root\s*\{[^}]*\}/, '');
      text.split('\n').forEach((l: string, i: number) => {
        if (team.test(l)) bad.push(`${f}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });

  it('les classes et identifiants du HTML ne nomment plus de couleur d’équipe', () => {
    const html = source('index.html');
    expect(html).not.toMatch(/(class|id)="[^"]*\b(cyan|magenta)\b/);
    expect(html).toContain('id="cpt-barre-joueur"');
    expect(html).toContain('id="hud-joueur"');
  });
});

/** FNV-1a 32 bits sur les octets d'un tableau typé (même hachage que scripts/empreinte-sim.ts). */
function fnv(h: number, a: ArrayBufferView): number {
  const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (let i = 0; i < b.length; i++) {
    h ^= b[i]!;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** Bataille jusqu'à son issue (ou `max` ticks) : phase, durée, survivants, hachage de l'état final. */
function issue(setup: BattleSetup, max: number): { phase: number; ticks: number; alive: number[]; hash: string } {
  const e = SimEngine.fromSetup(setup);
  let t = 0;
  while (e.world.phase === 0 && t < max) {
    e.step();
    t++;
  }
  const w = e.world;
  const n = w.count;
  let h = 2166136261;
  h = fnv(h, w.posX.subarray(0, n));
  h = fnv(h, w.posY.subarray(0, n));
  h = fnv(h, w.hp.subarray(0, n));
  return { phase: w.phase, ticks: t, alive: [w.alive[0]!, w.alive[1]!], hash: h.toString(16).padStart(8, '0') };
}

describe('Simulation inchangée par l’inversion des couleurs', () => {
  // Issues relevées sur le commit a514e08 (avant l'inversion), mêmes graines : la simulation ne
  // connaît que des index d'équipe, l'inversion ne doit rien changer, au bit près.
  const duel = (s: number): BattleSetup =>
    duelSetup({ units: { triangle: 120, cercle: 80 }, ordre: 'tenir', roi: false }, { units: { carre: 120, losange: 30, cercle: 40 }, ordre: 'marche', roi: true }, s);
  const cas: [string, () => BattleSetup, ReturnType<typeof issue>][] = [
    ['duel graine 1', () => duel(1), { phase: 2, ticks: 762, alive: [0, 60], hash: 'b185b8cc' }],
    ['duel graine 2', () => duel(2), { phase: 2, ticks: 766, alive: [0, 63], hash: '29d16f27' }],
    ['duel graine 3', () => duel(3), { phase: 2, ticks: 759, alive: [0, 64], hash: 'f46ca67f' }],
    ['démo 2 000', () => demoSetup(2000, SIM.defaultSeed, FIELD.ecartBanc), { phase: 1, ticks: 1792, alive: [7, 0], hash: 'a358ba92' }],
    ['n03 armée max.', () => maxArmySetup(CAMPAIGN.find((l) => l.id === 'n03')!), { phase: 1, ticks: 457, alive: [1795, 0], hash: '90e552ad' }],
  ];
  for (const [nom, setup, attendu] of cas) {
    it(`${nom} : même issue qu’avant`, () => {
      expect(issue(setup(), 5400)).toEqual(attendu);
    }, 30_000);
  }

  it('phases de victoire : mêmes valeurs, noms neutres', () => {
    expect(PHASE_VICTOIRE_JOUEUR).toBe(1);
    expect(PHASE_VICTOIRE_ENNEMI).toBe(2);
    expect(winnerOf(PHASE_VICTOIRE_JOUEUR)).toBe('joueur');
    expect(winnerOf(PHASE_VICTOIRE_ENNEMI)).toBe('ennemi');
  });
});

describe('Anciennes sauvegardes (avant l’inversion)', () => {
  // Stockage complet recopié du navigateur sur le build a514e08 (scripts/parcours-couleurs.ts vider) :
  // sauvegarde, succès, brouillons de préparation et du Bac à sable. Aucun ne stocke de couleur.
  const store = JSON.parse(readFileSync('tests/fixtures/stockage-a514e08.json', 'utf8')) as Record<string, string>;

  it('ne contiennent aucune couleur', () => {
    expect(Object.keys(store).length).toBeGreaterThanOrEqual(5);
    for (const v of Object.values(store)) expect(v).not.toMatch(/cyan|magenta|#[0-9a-f]{6}/i);
  });

  it('se relisent avec le code actuel', () => {
    const save = parseSave(store[SAVE_KEY]!);
    expect(save.ok).toBe(true);
    if (save.ok) expect(save.save.or).toBe(464);
    expect(parseAchievements(JSON.parse(store['rip2.succes.v1']!)).batailles).toBe(1);
    for (const k of ['rip2.preparation.campagne.v1', 'rip2.preparation.bacasable.v1', 'rip2.preparation.v1']) expect(parsePattern(store[k]!), k).not.toBeNull();
    const draft = parseSandbox(JSON.parse(store['rip2.bacasable.brouillon.v1']!));
    expect(draft.blocs.length).toBeGreaterThan(0);
  });
});
