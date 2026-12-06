/**
 * Parcours des retours d'équilibrage dans un vrai navigateur (Playwright), 1280x720 :
 * 1. niveau 3, armée en réserve : « Places : occupées / disponibles », TOUT PLACER pose tout
 *    (et s'annule d'un coup), capture ;
 * 2. armée qui remplit presque la zone (2 048 cases) : « Places » pleines, achat refusé
 *    « Plus de place sur le champ » (bouton grisé), Max limité par la place, capture ;
 * 3. sauvegarde au-dessus de la limite : excédent retiré, remboursé au prix d'achat, annoncé.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-equilibrage.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { PREP } from '../src/data/prep.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../src/data/units.ts';
import { footprint } from '../src/prep/formation.ts';
import { RAISON_PLACE, armyCells, zoneCells } from '../src/progress/economy.ts';
import { perksOf } from '../src/progress/perks.ts';
import { SAVE_KEY } from '../src/progress/save.ts';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface W {
  __RIP2__?: { ready: boolean; placed: number[] };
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
  if (custom) return ((await import(custom)) as { default: () => Promise<Browser> }).default();
  return chromium.launch();
}

const fr = (v: number): string => v.toLocaleString('fr-FR').replace(/\s/g, ' ');
const norm = (s: string | null): string => (s ?? '').replace(/\s/g, ' ');
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const ALL = SKILLS.map((s) => s.id);
const ZONE = zoneCells(PREP.zoneJoueur);

function save(id: string, or: number, armee: number[], competences: string[]): string {
  const n = CAMPAIGN.findIndex((l) => l.id === id);
  return JSON.stringify({
    jeu: 'RIP2',
    version: 1,
    or,
    armee,
    competences,
    niveaux: Object.fromEntries(CAMPAIGN.slice(0, n).map((l) => [l.id, { victoires: 1, defaites: 0, decisive: true, heroique: false, meilleurTemps: 60 }])),
    niveauCourant: id,
  });
}

async function open(page: Page, s: string): Promise<void> {
  await page.evaluate(
    ([k, v]) => {
      localStorage.clear();
      localStorage.setItem(k!, v!);
    },
    [SAVE_KEY, s],
  );
  await page.reload();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.waitForTimeout(400);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${outDir}/equilibrage-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/equilibrage-${name}.png`);
}

const placesText = (page: Page): Promise<string> => page.locator('#places-montant').textContent().then(norm);
const placed = (page: Page): Promise<number[]> => page.evaluate(() => (globalThis as unknown as W).__RIP2__!.placed);
const message = (page: Page): Promise<string> => page.locator('#message').textContent().then(norm);

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  ctx.setDefaultTimeout(120_000);
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleLines.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleLines.push(`[exception] ${e.message}`));
  await page.goto(`${base}?mode=campagne`);

  // 1. Niveau 3, armée achetée mais pas placée.
  const army1 = new Array<number>(KIND_COUNT).fill(0);
  army1[kindIndex('cercle')] = 60;
  army1[kindIndex('carre')] = 12;
  army1[kindIndex('triangle')] = 14;
  army1[kindIndex('losange')] = 3;
  const skills1 = ['circles', 'squares', 'triangles', 'diamonds', 'ccap1'];
  await open(page, save('n03', 40, army1, skills1));
  if (await page.locator('#btn-effacer').isEnabled()) await page.locator('#btn-effacer').click();
  await page.waitForTimeout(300);
  ok(sum(await placed(page)) === 0, 'champ vide au départ');
  ok(await page.locator('#places').isVisible(), '« Places » affiché en campagne');
  ok((await placesText(page)) === `${armyCells(army1)} / ${fr(ZONE)}`, '« Places : occupées / disponibles »', await placesText(page));
  ok(await page.locator('#btn-tout-placer').isEnabled(), 'TOUT PLACER actif (réserve non vide)');
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(400);
  ok(sum(await placed(page)) === sum(army1), 'TOUT PLACER pose toute la réserve', `${sum(await placed(page))} unités`);
  ok(await page.locator('#btn-tout-placer').isDisabled(), 'TOUT PLACER grisé quand tout est placé');
  await shot(page, 'tout-placer');
  await page.locator('#btn-annuler').click();
  await page.waitForTimeout(300);
  ok(sum(await placed(page)) === 0, 'ANNULER défait TOUT PLACER en un coup');

  // 2. Armée qui remplit presque la zone (toutes les améliorations, or illimité).
  const cap = perksOf(ALL).capacite;
  const army2 = new Array<number>(KIND_COUNT).fill(0);
  let room = ZONE - 4;
  for (const id of ['hexagone', 'chevron', 'cerfVolant', 'pentagone', 'losange', 'triangle', 'carre'] as const) {
    const k = kindIndex(id);
    army2[k] = Math.min(cap[k]!, Math.floor(room / footprint(k) ** 2));
    room -= army2[k]! * footprint(k) ** 2;
  }
  const c = kindIndex('cercle');
  army2[c] = Math.min(cap[c]!, room);
  const cells2 = armyCells(army2);
  await open(page, save('n02', 1_000_000, army2, ALL));
  ok((await placesText(page)) === `${fr(cells2)} / ${fr(ZONE)}`, 'places presque pleines', await placesText(page));
  const tile = page.locator('#palette .tuile[data-forme="cercle"]');
  const free = ZONE - cells2;
  const plus10 = tile.locator('.tuile-achat button').nth(1);
  ok(norm(await plus10.getAttribute('data-raison')) .startsWith(RAISON_PLACE), '+10 Cercles refusé : « Plus de place sur le champ »', norm(await plus10.getAttribute('data-raison')));
  ok((await plus10.getAttribute('aria-disabled')) === 'true', '+10 grisé');
  await plus10.click({ force: true });
  await page.waitForTimeout(200);
  ok((await message(page)).includes('Plus de place'), 'message à l\u2019appui sur le bouton grisé', await message(page));
  const max = tile.locator('.tuile-achat button').nth(2);
  await max.click({ force: true });
  await page.waitForTimeout(300);
  ok((await placesText(page)) === `${fr(ZONE)} / ${fr(ZONE)}`, `Max limité par la place (+${free} Cercles)`, await placesText(page));
  ok(await page.locator('#places').evaluate((e) => e.classList.contains('plein')), '« Places » marqué plein');
  const plus1 = tile.locator('.tuile-achat button').nth(0);
  ok(norm(await plus1.getAttribute('data-raison')) .startsWith(RAISON_PLACE), '+1 refusé une fois la zone pleine');
  const hex = page.locator('#palette .tuile[data-forme="hexagone"] .tuile-achat button').nth(0);
  ok((await hex.getAttribute('aria-disabled')) === 'true', 'Hexagone (9 cases) refusé aussi');
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(1500);
  const p2 = await placed(page);
  ok(sum(p2) === sum(army2) + free, 'TOUT PLACER pose toute l\u2019armée maximale mélangée', `${fr(sum(p2))} unités`);
  await tile.hover();
  await page.waitForTimeout(200);
  await shot(page, 'places-pleines');

  // 3. Sauvegarde au-dessus de la limite (ancienne sauvegarde) : excédent remboursé.
  const army3 = [...army2];
  army3[c] = army2[c]! + free + 50;
  const or3 = 100;
  await open(page, save('n02', or3, army3, ALL));
  const msg = await message(page);
  ok(msg.includes('50 Cercles retirés') && msg.includes('or remboursés'), 'excédent annoncé au chargement', msg);
  ok((await placesText(page)) === `${fr(ZONE)} / ${fr(ZONE)}`, 'armée ramenée dans la place', await placesText(page));
  const or = Number(norm(await page.locator('#or-montant').textContent()).replace(/\D/g, ''));
  ok(or === or3 + 50 * UNITS[c]!.or, 'excédent remboursé au prix d\u2019achat', `${fr(or)} or`);
  await shot(page, 'remboursement');

  // 4. Part d'or par niveau (niveaux 11 à 50) : affichée dans NIVEAUX (1re victoire et rejoué).
  await open(page, save('n30', 0, [5, 0, 0, 0, 0, 0, 0, 0], ALL));
  await page.locator('#btn-niveaux').click();
  await page.waitForTimeout(300);
  const pct = (v: number): string => (v * 100).toLocaleString('fr-FR', { minimumFractionDigits: v < 0.1 ? 1 : 0, maximumFractionDigits: v < 0.1 ? 1 : 0 });
  const info = async (id: string): Promise<string> => norm(await page.locator(`#niveaux-liste .niveau[data-niveau="${id}"] .niveau-valeur`).textContent());
  const n30 = CAMPAIGN.find((l) => l.id === 'n30')!;
  const n29 = CAMPAIGN.find((l) => l.id === 'n29')!;
  const t30 = await info('n30');
  ok(t30.includes(`prime ${fr(n30.prime)} or + ${pct(n30.partOr!)} % des ennemis tués`), 'niveau 30 (pas encore gagné) : prime et part d’or du niveau', t30);
  const t29 = await info('n29');
  ok(t29.includes(`rejouer : ${pct((n29.partOr! * 0.1) / 0.35)} % des ennemis tués`), 'niveau 29 (gagné) : part rejouée du niveau', t29);
  const t5 = await info('n05');
  ok(t5.includes('rejouer : 10 % des ennemis tués'), 'niveaux 1 à 10 : 10 % en rejouant, inchangé', t5);
  await page.locator('#niveaux-liste .niveau[data-niveau="n30"]').scrollIntoViewIfNeeded();
  await shot(page, 'part-or-niveaux');
  await page.locator('[data-fermer="niveaux"]').click();

  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\n${checks} contrôles réussis.`);
} finally {
  await browser.close();
}
