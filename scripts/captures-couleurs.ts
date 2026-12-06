/**
 * Captures avant/après de l'inversion des couleurs (docs/RETOURS_COULEURS.md) : mêmes vues, mêmes
 * graines. Préparation de campagne (tuiles, zones, jauge, flèche d'ordre), combat, résultat, arbre
 * des améliorations, menu principal, options, éditeur du Bac à sable, Commandement (pouvoir
 * visé), duel.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/captures-couleurs.ts [url] [dossier] [préfixe]
 * (préfixe : « avant », « interface-cyan » ou « apres »). Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { SAVE_KEY } from '../src/progress/save.ts';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';
const prefix = process.argv[4] ?? 'apres';

interface W {
  __RIP2__?: { ready: boolean; result: string; bataille: number; phase: number; snapshots: number };
  __RIP2_TEST__?: { worldToCss(x: number, y: number): [number, number] | null; loadSolution(): boolean };
}

async function launch(): Promise<Browser> {
  const custom = process.env.RIP2_LANCEUR;
  if (custom) return ((await import(custom)) as { default: () => Promise<Browser> }).default();
  return chromium.launch();
}
const errors: string[] = [];
async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${outDir}/couleurs-${prefix}-${name}.png`, timeout: 180_000 });
  console.log(`capture ${outDir}/couleurs-${prefix}-${name}.png`);
}
async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
}
async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error('point hors écran');
  return p;
}

const army = new Array<number>(KIND_COUNT).fill(0);
army[kindIndex('cercle')] = 120;
army[kindIndex('carre')] = 40;
army[kindIndex('triangle')] = 60;
army[kindIndex('losange')] = 20;
const n = CAMPAIGN.findIndex((l) => l.id === 'n04');
const save = JSON.stringify({
  jeu: 'RIP2',
  version: 1,
  or: 420,
  armee: army,
  competences: SKILLS.filter((_, i) => i % 2 === 0).map((k) => k.id),
  niveaux: Object.fromEntries(CAMPAIGN.slice(0, n).map((l) => [l.id, { victoires: 1, defaites: 0, decisive: true, heroique: false, meilleurTemps: 60 }])),
  niveauCourant: 'n04',
});

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  ctx.setDefaultTimeout(120_000);
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.evaluate(([k, v]) => {
    localStorage.clear();
    localStorage.setItem(k!, v!);
  }, [SAVE_KEY, save]);

  // Préparation de campagne : armée placée, un groupe avec sa flèche, Roi.
  await page.goto(`${base}?mode=campagne`);
  await ready(page);
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyO');
  const [ax, ay] = await css(page, -40, -20);
  const [bx, by] = await css(page, -25, 20);
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  await page.mouse.move(bx, by, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyP');
  const [hx, hy] = await css(page, -20, 0);
  await page.mouse.move(hx, hy);
  await page.waitForTimeout(300);
  await shot(page, 'preparation');

  // Combat en cours puis résultat.
  await page.locator('#btn-combattre').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.snapshots ?? 0) > 60, null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.locator('[data-vitesse="1"]').click();
  await page.locator('#btn-pause').click().catch(() => page.keyboard.press('Space'));
  await page.waitForTimeout(400);
  await shot(page, 'combat');
  await page.keyboard.press('Space');
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.result ?? '') !== '', null, { timeout: 240_000 });
  await page.waitForTimeout(300);
  await shot(page, 'resultat');

  // Arbre des améliorations.
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);
  await page.locator('#btn-ameliorations').click();
  await page.waitForTimeout(400);
  await shot(page, 'ameliorations');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Menu principal et options (couleur de l'interface).
  await page.locator('#btn-menu-principal').click();
  await page.waitForTimeout(400);
  await shot(page, 'menu');
  await page.locator('#menu-modes [data-jeu="campagne"]').click().catch(() => page.keyboard.press('Escape'));
  await page.waitForTimeout(300);
  await page.locator('#btn-options').click();
  await page.waitForTimeout(300);
  await page.locator('#opt-volume').focus();
  await shot(page, 'options');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);

  // Bac à sable : éditeur ouvert (zones, pinceau ennemi).
  await page.goto(`${base}?mode=bacasable`);
  await ready(page);
  await page.locator('#btn-editeur').click();
  await page.waitForTimeout(400);
  await page.locator('#ed-outils [data-ed-outil="ennemi"]').click().catch(() => {});
  const [ex, ey] = await css(page, 25, 0);
  await page.mouse.move(ex, ey);
  await page.waitForTimeout(300);
  await shot(page, 'bacasable');

  // Commandement : panneau et pouvoir visé.
  await page.goto(`${base}?mode=commandement`);
  await ready(page);
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(200);
  await page.locator('#btn-combattre').click();
  await page.locator('[data-vitesse="2"]').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.bataille ?? 0) >= 45, null, { timeout: 90_000 });
  await page.locator('[data-vitesse="1"]').click();
  await page.locator('#cmd-pouvoirs [data-pouvoir="pluie"]').click();
  const [px, py] = await css(page, 15, 0);
  await page.mouse.move(px, py);
  await page.waitForTimeout(400);
  await shot(page, 'commandement');
  await page.close();

  // Duel : bandeau de fin.
  const dp = await ctx.newPage();
  dp.on('pageerror', (e) => errors.push(e.message));
  await dp.goto(`${base}?duel=triangle:60,carre:30/cercle:120,losange:10&graine=5`);
  await dp.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.snapshots ?? 0) > 5, null, { timeout: 30_000 });
  await dp.keyboard.press('Digit3');
  await dp.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.phase !== 0, null, { timeout: 240_000 });
  await dp.waitForTimeout(300);
  await shot(dp, 'duel');
  console.log(errors.length === 0 ? 'console sans erreur' : `ERREURS : ${errors.join(' | ')}`);
  if (errors.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
}
