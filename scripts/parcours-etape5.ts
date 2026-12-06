/**
 * Parcours de l'étape 5 (niveaux 11 à 50) dans un vrai navigateur (Playwright), 1280x720 :
 * 1. préparation de niveaux typés (rivière, ville, vagues, couloirs, le plus gros, la finale) :
 *    niveau choisi, champ et zones du niveau, terrain, effectif ennemi (vagues comprises dans le
 *    résumé), armée maximale peinte (brouillon de la taille de la zone), capture ;
 * 2. bataille du niveau 21 : les vagues entrent (compteur « vague dans … s », vagues restantes) ;
 * 3. bataille du plus gros niveau (48) : images par seconde pendant 20 s de mêlée, capture ;
 * 4. banc d'essai ?bench=n48 (armée maximale, mesure pendant la mêlée).
 * Les images par seconde mesurées ici dépendent de la machine (sans GPU : rendu logiciel).
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-etape5.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts). Sort avec le code 1 au premier
 * contrôle raté ou si la console contient une erreur ou un avertissement.
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import { CAMPAIGN, levelLayout } from '../src/data/campaign.ts';
import { PREP } from '../src/data/prep.ts';
import { SKILLS } from '../src/data/skills.ts';
import { enemySummary } from '../src/prep/battle.ts';
import { autoFormation } from '../src/progress/autoformation.ts';
import { perksOf } from '../src/progress/perks.ts';
import { SAVE_KEY } from '../src/progress/save.ts';
import { wallCells } from '../src/sim/walls.ts';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface State {
  ready: boolean;
  mode: string;
  frames: number;
  units: number;
  battleTime: number;
  phase: number;
  snapshots: number;
  placed: number[];
  enemy: number;
  level: string | null;
  walls: number;
  wavesLeft: number;
  magenta: number;
}

interface W {
  __RIP2__?: State;
  __RIP2_BENCH__?: Record<string, unknown>;
}

const consoleLines: string[] = [];
let checks = 0;

function ok(cond: boolean, what: string, detail = ''): void {
  checks++;
  if (!cond) {
    console.error(`ÉCHEC : ${what}${detail ? ` (${detail})` : ''}`);
    process.exit(1);
  }
  console.log(`ok ${String(checks).padStart(2)}  ${what}${detail ? ` · ${detail}` : ''}`);
}

async function launch(): Promise<Browser> {
  const custom = process.env.RIP2_LANCEUR;
  if (custom) {
    const mod = (await import(custom)) as { default: () => Promise<Browser> };
    return mod.default();
  }
  return chromium.launch();
}

function watch(page: Page, label: string): void {
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleLines.push(`[${label}] [${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleLines.push(`[${label}] [exception] ${e.message}`));
}

const st = (page: Page): Promise<State> => page.evaluate(() => (globalThis as unknown as W).__RIP2__!);
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(300);
  // Rendu logiciel sans GPU : une image de 27 000 unités peut prendre plusieurs secondes.
  await page.screenshot({ path: `${outDir}/etape5-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/etape5-${name}.png`);
}

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.waitForTimeout(400);
}

const perks = perksOf(SKILLS.map((s) => s.id));
const maxArmy = [...perks.capacite];

/** Sauvegarde : niveaux précédents gagnés, toutes les améliorations, armée pleine, niveau choisi. */
function saveFor(id: string): string {
  const n = CAMPAIGN.findIndex((l) => l.id === id);
  return JSON.stringify({
    jeu: 'RIP2',
    version: 1,
    or: 50_000,
    armee: maxArmy,
    competences: SKILLS.map((s) => s.id),
    niveaux: Object.fromEntries(CAMPAIGN.slice(0, n).map((l) => [l.id, { victoires: 1, defaites: 0, decisive: true, heroique: false, meilleurTemps: 60 }])),
    niveauCourant: id,
  });
}

/** Ouvre un niveau : sauvegarde + brouillon (armée maximale en rangs, à la taille de la zone du niveau). */
async function openLevel(page: Page, id: string): Promise<void> {
  const level = CAMPAIGN.find((l) => l.id === id)!;
  const z = levelLayout(level).zoneJoueur;
  const d = PREP.zoneJoueur;
  const same = z.minX === d.minX && z.minY === d.minY && z.maxX === d.maxX && z.maxY === d.maxY;
  const key = same ? PREP.cleBrouillonCampagne : `${PREP.cleBrouillonCampagne}.${z.maxX - z.minX}x${z.maxY - z.minY}`;
  const draft = JSON.stringify(autoFormation(maxArmy, 'rangs', perks.roi, z).toPattern());
  await page.evaluate(
    ([sk, save, dk, dv]) => {
      localStorage.clear();
      localStorage.setItem(sk!, save!);
      localStorage.setItem(dk!, dv!);
    },
    [SAVE_KEY, saveFor(id), key, draft],
  );
  await page.reload();
  await ready(page);
}

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  // Rendu logiciel : les pages des gros niveaux répondent lentement (rechargement, captures).
  ctx.setDefaultTimeout(180_000);
  ctx.setDefaultNavigationTimeout(180_000);
  const page = await ctx.newPage();
  watch(page, 'niveaux');
  await page.goto(`${base}?mode=campagne`);
  await ready(page);

  // ------------------------------------------------------------- préparation de niveaux typés
  const typed: readonly [string, string][] = [
    ['n11', 'rivière et ponts'],
    ['n20', 'ville'],
    ['n21', 'vagues'],
    ['n33', 'couloirs et fortifications'],
    ['n48', 'plus gros niveau'],
    ['n50', 'finale (ville)'],
  ];
  for (const [id, what] of typed) {
    const level = CAMPAIGN.find((l) => l.id === id)!;
    await openLevel(page, id);
    const s = await st(page);
    const lay = levelLayout(level);
    const c = lay.champ;
    const cells = level.terrain ? wallCells(level.terrain, c.minX, c.minY, c.maxX, c.maxY).length : 0;
    const summ = enemySummary(level);
    const z = lay.zoneJoueur;
    const capacity = (z.maxX - z.minX) * (z.maxY - z.minY);
    ok(s.level === id && s.mode === 'preparation', `${id} (${what}) : niveau ouvert en préparation`, level.nom);
    ok(s.walls === cells, `${id} : terrain affiché`, `${fr(s.walls)} cases`);
    ok(s.enemy === summ.count - summ.waveCount, `${id} : armée ennemie de départ`, `${fr(s.enemy)} unités${summ.waveCount > 0 ? ` + ${fr(summ.waveCount)} en vagues` : ''}`);
    ok(sum(s.placed) > 0 && sum(s.placed) <= sum(maxArmy), `${id} : armée peinte dans la zone du niveau`, `${fr(sum(s.placed))} unités, zone ${z.maxX - z.minX}×${z.maxY - z.minY} (${fr(capacity)} cases)`);
    await shot(page, `prep-${id}`);
  }

  // ------------------------------------------------------------- bataille avec vagues (n21)
  {
    const level = CAMPAIGN.find((l) => l.id === 'n21')!;
    await openLevel(page, 'n21');
    const total = level.vagues?.length ?? 0;
    await page.locator('#btn-combattre').click();
    await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.battleTime > 3, null, { timeout: 60_000 });
    let s = await st(page);
    const title = (await page.locator('#cpt-titre').textContent()) ?? '';
    ok(s.mode === 'combat' && s.wavesLeft === total && /vague dans \d+ s/.test(title), 'n21 : compte à rebours de la prochaine vague', title.trim());
    const t1 = level.vagues![0]!.temps;
    // Attente sur la vague elle-même (l'instantané du combat peut arriver en retard sur une machine lente).
    await page.waitForFunction(
      ([t, n]) => {
        const r = (globalThis as unknown as W).__RIP2__!;
        return r.wavesLeft === n! - 1 || r.battleTime > t! + 5;
      },
      [t1, total],
      { timeout: 120_000 },
    );
    s = await st(page);
    ok(s.wavesLeft === total - 1 && s.battleTime >= t1, 'n21 : la première vague est entrée', `${s.wavesLeft} à venir à ${fr(s.battleTime, 1)} s`);
    await shot(page, 'vague-n21');
  }

  // ------------------------------------------------------------- plus gros niveau (n48) : images/s
  {
    await openLevel(page, 'n48');
    await page.locator('#btn-combattre').click();
    await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.battleTime > 15, null, { timeout: 240_000 });
    const a = await st(page);
    const t0 = Date.now();
    await page.waitForTimeout(20_000);
    const b = await st(page);
    const dt = (Date.now() - t0) / 1000;
    const fps = (b.frames - a.frames) / dt;
    const sim = (b.battleTime - a.battleTime) / dt;
    ok(b.phase === 0 || b.battleTime > a.battleTime, 'n48 : la bataille avance', `${fr(b.units)} unités au départ, ${fr(b.battleTime, 1)} s de bataille`);
    console.log(`     n48 : ${fr(fps, 1)} images/s, ${fr(sim, 2)} s de bataille par seconde réelle (mesure sur ${fr(dt, 1)} s)`);
    await shot(page, 'combat-n48');
  }

  // ------------------------------------------------------------- banc d'essai ?bench=n48
  {
    const bench = await ctx.newPage();
    watch(bench, 'banc n48');
    await bench.goto(`${base}?bench=n48`);
    await bench.waitForFunction(() => (globalThis as unknown as W).__RIP2_BENCH__ !== undefined, null, { timeout: 300_000, polling: 1000 });
    const r = await bench.evaluate(() => (globalThis as unknown as W).__RIP2_BENCH__!);
    ok(r['niveau'] === 'n48' && Number(r['unites']) > 20_000, '?bench=n48 : mesure terminée', JSON.stringify(r));
    await bench.screenshot({ path: `${outDir}/etape5-banc-n48.png`, timeout: 180_000 });
    console.log(`     capture ${outDir}/etape5-banc-n48.png`);
    await bench.close();
  }

  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\n${checks} contrôles réussis.`);
} finally {
  await browser.close();
}
