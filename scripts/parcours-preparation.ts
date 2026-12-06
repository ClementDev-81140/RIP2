/**
 * Parcours des retours sur la préparation dans un vrai navigateur (Playwright) :
 * 1. pinceau de taille 1, 10, 1 000 : l'aperçu montre exactement les unités posées, un coup
 *    s'annule en une fois ; taille au clavier et à Ctrl+molette, retenue après rechargement ;
 * 2. gomme de taille 1, 10, 1 000 : l'aperçu montre exactement les unités retirées ;
 * 3. collage et formation chargée : aperçu exact avant de poser ;
 * 4. cases de forme : « possédées / capacité », « À placer : N » / « Tout est placé » ;
 * 5. HÉROÏQUE : plafond du niveau sur la jauge et dans l'écran des niveaux ;
 * 6. tactile (390x844) : appui = aperçu, glisser = déplacer l'aperçu, relâcher = poser.
 * Captures dans docs/captures/preparation-*.png ; console sans erreur.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-preparation.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { perksOf } from '../src/progress/perks.ts';
import { SAVE_KEY } from '../src/progress/save.ts';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface Plan {
  ok: number[];
  bad: number[];
  gomme: number[];
}
interface W {
  __RIP2__?: { ready: boolean; placed: number[]; tool: string };
  __RIP2_TEST__?: {
    worldToCss(x: number, y: number): [number, number] | null;
    preview(): Plan;
    cells(): number[];
  };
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
const CERCLE = kindIndex('cercle');
const TRIANGLE = kindIndex('triangle');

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

async function open(page: Page, s: string, clear = true): Promise<void> {
  await page.evaluate(
    ([k, v, c]) => {
      if (c === '1') localStorage.clear();
      localStorage.setItem(k!, v!);
    },
    [SAVE_KEY, s, clear ? '1' : '0'],
  );
  await page.reload();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.waitForTimeout(400);
  if (await page.locator('#btn-effacer').isEnabled()) await page.locator('#btn-effacer').click();
  await page.waitForTimeout(200);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${outDir}/preparation-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/preparation-${name}.png`);
}

const placed = (page: Page): Promise<number[]> => page.evaluate(() => (globalThis as unknown as W).__RIP2__!.placed);
const preview = (page: Page): Promise<Plan> => page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.preview());
const allCells = (page: Page): Promise<number[]> => page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.cells());
async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error('point hors écran');
  return p;
}
function keys(t: readonly number[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + 2 < t.length; i += 3) out.push(`${t[i]}:${t[i + 1]}:${t[i + 2]}`);
  return out.sort();
}
/** Cases ajoutées / retirées entre deux relevés. */
function diff(a: readonly number[], b: readonly number[]): { added: string[]; removed: string[] } {
  const ka = keys(a);
  const kb = keys(b);
  const sa = new Set(ka);
  const sb = new Set(kb);
  return { added: kb.filter((k) => !sa.has(k)), removed: ka.filter((k) => !sb.has(k)) };
}
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((v, i) => v === b[i]);

async function setSize(page: Page, n: number): Promise<void> {
  await page.locator('#taille-valeur').fill(String(n));
  await page.locator('#taille-valeur').press('Enter');
  await page.waitForTimeout(60);
}
const sizeValue = async (page: Page): Promise<number> => Number(await page.locator('#taille-valeur').inputValue());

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

  // Niveau 3, grande réserve (toutes les améliorations) : 1 500 Cercles, 40 Triangles.
  const army = new Array<number>(KIND_COUNT).fill(0);
  army[CERCLE] = 1500;
  army[TRIANGLE] = 40;
  await open(page, save('n03', 0, army, ALL));
  ok(sum(await placed(page)) === 0, 'champ vide au départ');

  // ------------------------------------------------------------ 1. pinceau
  ok((await page.evaluate(() => (globalThis as unknown as W).__RIP2__!.tool)) === 'pinceau', 'outil Pinceau par défaut');
  ok(await page.locator('#taille').isVisible(), 'panneau de taille visible avec le pinceau');
  ok((await page.locator('#taille-rapides button').allTextContents()).map(norm).join(',') === '1,10,50,100,500,1 000', 'tailles rapides 1 / 10 / 50 / 100 / 500 / 1 000');
  await page.locator('#palette .tuile[data-forme="cercle"] .tuile-choix').click();
  const spots: [number, number][] = [
    [-40, -26],
    [-40, -18],
    [-28, 10],
  ];
  for (const [i, n] of [1, 10, 1000].entries()) {
    if (n === 1 || n === 10) await page.locator(`#taille-rapides button[data-taille="${n}"]`).click();
    else await setSize(page, n);
    ok((await sizeValue(page)) === n, `taille ${fr(n)} choisie`);
    const [x, y] = spots[i]!;
    const [px, py] = await css(page, x, y);
    await page.mouse.move(px, py);
    await page.waitForTimeout(120);
    const plan = await preview(page);
    ok(plan.ok.length / 3 === n && plan.bad.length === 0, `aperçu du pinceau ${fr(n)} : ${fr(n)} unités en surbrillance`, `${plan.ok.length / 3} ok, ${plan.bad.length / 3} refusées`);
    if (n === 1000) await shot(page, 'apercu-pinceau-1000');
    const before = await allCells(page);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(150);
    const d = diff(before, await allCells(page));
    ok(d.added.length === n && same(d.added, keys(plan.ok)), `pinceau ${fr(n)} : exactement les ${fr(n)} unités montrées sont posées`);
  }
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  ok(sum(await placed(page)) === 11, 'ANNULER retire le coup de 1 000 en une fois', `${sum(await placed(page))} restantes`);

  // Taille au clavier et à Ctrl+molette ; retenue après rechargement.
  await setSize(page, 50);
  await page.keyboard.press('BracketRight');
  ok((await sizeValue(page)) === 100, 'touche ] : taille suivante (100)');
  await page.keyboard.press('BracketLeft');
  await page.keyboard.press('BracketLeft');
  ok((await sizeValue(page)) === 10, 'touche [ : taille précédente (10)');
  const [hx, hy] = await css(page, -28, 20);
  await page.mouse.move(hx, hy);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await page.waitForTimeout(100);
  ok((await sizeValue(page)) === 50, 'Ctrl+molette : taille suivante (50)');
  // Partiellement hors zone : les unités refusées sont montrées en gris.
  await setSize(page, 100);
  const [ex, ey] = await css(page, -12, 20);
  await page.mouse.move(ex, ey);
  await page.waitForTimeout(120);
  const edge = await preview(page);
  ok(edge.bad.length > 0 && edge.ok.length > 0, 'au bord de la zone : unités acceptées (magenta) et refusées (gris)', `${edge.ok.length / 3} / ${edge.bad.length / 3}`);
  await shot(page, 'apercu-bord');

  // ------------------------------------------------------------ 2. gomme
  await page.locator('[data-outil="gomme"]').click();
  ok(norm(await page.locator('#taille-titre').textContent()) === 'Gomme' && (await sizeValue(page)) === 10, 'gomme : sa propre taille (10 par défaut)');
  await page.locator('[data-outil="pinceau"]').click();
  await setSize(page, 1000);
  const [fx, fy] = await css(page, -28, 10);
  await page.mouse.click(fx, fy);
  await page.waitForTimeout(150);
  await page.locator('[data-outil="gomme"]').click();
  for (const n of [1, 10, 1000]) {
    await setSize(page, n);
    const [gx, gy] = await css(page, -28, 10);
    await page.mouse.move(gx, gy);
    await page.waitForTimeout(150);
    const plan = await preview(page);
    // Le bloc de 1 000 a déjà perdu 11 unités (gommes 1 et 10) ; les 11 unités posées plus haut sont
    // hors de portée : la gomme 1 000 prend tout le bloc restant.
    const expected = n === 1000 ? sum(await placed(page)) - 11 : n;
    ok(plan.gomme.length === expected, `aperçu de la gomme ${fr(n)} : ${fr(expected)} unités marquées`, `${plan.gomme.length}`);
    if (n === 10) await shot(page, 'apercu-gomme');
    const before = await allCells(page);
    const p0 = sum(await placed(page));
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(150);
    const p1 = sum(await placed(page));
    ok(p0 - p1 === expected, `gomme ${fr(n)} : exactement les ${fr(expected)} unités marquées sont retirées`, `${p0} -> ${p1}`);
    if (n === 1000) {
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(150);
      ok(same(keys(await allCells(page)), keys(before)), 'ANNULER rend les 1 000 unités gommées en une fois');
    }
  }
  await page.reload();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.locator('[data-outil="gomme"]').click();
  const g = await sizeValue(page);
  await page.locator('[data-outil="pinceau"]').click();
  ok(g === 1000 && (await sizeValue(page)) === 1000, 'tailles du pinceau et de la gomme retenues après rechargement', `gomme ${g}`);

  // ------------------------------------------------------------ 3. collage et formation : aperçu exact
  await page.locator('#btn-effacer').click();
  await setSize(page, 100);
  await page.mouse.click(...(await css(page, -36, -20)));
  await page.waitForTimeout(150);
  await page.locator('[data-outil="ordres"]').click();
  const a0 = await css(page, -44, -32);
  const a1 = await css(page, -26, -8);
  await page.mouse.move(a0[0], a0[1]);
  await page.mouse.down();
  await page.mouse.move(a1[0], a1[1], { steps: 6 });
  await page.mouse.up();
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  const [qx, qy] = await css(page, -24, 16);
  await page.mouse.move(qx, qy);
  await page.waitForTimeout(150);
  let plan = await preview(page);
  ok(plan.ok.length / 3 === 100, 'coller : aperçu des 100 unités à leur place exacte', `${plan.ok.length / 3}`);
  await shot(page, 'apercu-collage');
  let before = await allCells(page);
  await page.mouse.click(qx, qy);
  await page.waitForTimeout(150);
  ok(same(diff(before, await allCells(page)).added, keys(plan.ok)), 'coller : les unités posées sont celles de l’aperçu');

  await page.locator('#btn-formations').click();
  await page.locator('#formations-nom').fill('Deux blocs');
  await page.locator('#formations-form button[type="submit"]').click();
  await page.locator('[data-fermer="formations"]').click();
  await page.locator('#btn-effacer').click();
  await page.locator('#btn-formations').click();
  await page.locator('#formations-liste .formation', { hasText: 'Deux blocs' }).getByRole('button', { name: 'Charger' }).click();
  await page.waitForTimeout(200);
  plan = await preview(page);
  ok(sum(await placed(page)) === 0 && plan.ok.length / 3 === 200, 'formation chargée : aperçu de ses 200 unités, rien posé avant confirmation', `${plan.ok.length / 3}`);
  await shot(page, 'apercu-formation');
  before = await allCells(page);
  await page.mouse.click(...(await css(page, 0, 0)));
  await page.waitForTimeout(200);
  ok(sum(await placed(page)) === 200 && same(diff(before, await allCells(page)).added, keys(plan.ok)), 'un appui confirme : la formation posée est celle de l’aperçu');

  // ------------------------------------------------------------ 4. cases de forme
  const cap = perksOf(ALL).capacite;
  const tile = page.locator('#palette .tuile[data-forme="triangle"]');
  ok(norm(await tile.locator('.tuile-compte').textContent()) === `${fr(40)} / ${fr(cap[TRIANGLE]!)}`, 'case : grand « possédées / capacité »', norm(await tile.locator('.tuile-compte').textContent()));
  ok(norm(await tile.locator('.tuile-mot').textContent()) === 'Armée', 'case : le mot « Armée »');
  ok(norm(await tile.locator('.tuile-placer').textContent()) === 'À placer : 40', 'case : « À placer : 40 » à part', norm(await tile.locator('.tuile-placer').textContent()));
  ok(norm(await tile.locator('.tuile-prix').textContent()) === '3 or/u', 'case : prix à l’unité');
  ok(norm(await tile.locator('.tuile-achat button').first().getAttribute('title')).startsWith('+1 : acheter 1 Triangle pour 3 or'), 'case : boutons d’achat expliqués (infobulle)');
  ok(norm(await page.locator('#palette-legende').textContent()).includes('possédées / capacité'), 'légende sous les cases');
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(250);
  ok(norm(await tile.locator('.tuile-placer').textContent()) === 'Tout est placé', 'case : « Tout est placé »');

  // ------------------------------------------------------------ 5. HÉROÏQUE
  const n01 = CAMPAIGN[0]!;
  const army1 = new Array<number>(KIND_COUNT).fill(0);
  army1[CERCLE] = 5;
  await open(page, save('n01', 0, army1, ['circles']));
  ok(norm(await page.locator('#jauge-texte').textContent()) === `0 / ${fr(n01.plafondHeroique)} or HÉROÏQUE`, 'jauge : « valeur / plafond or HÉROÏQUE »', norm(await page.locator('#jauge-texte').textContent()));
  ok(norm(await page.locator('#jauge').getAttribute('title')).includes(`gagner avec une armée de ${fr(n01.plafondHeroique)} or au maximum`), 'jauge : « HÉROÏQUE : gagner avec une armée de N or au maximum »');
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(200);
  ok(await page.locator('#jauge').evaluate((e) => e.classList.contains('depasse')), 'niveau 1 : toute l’armée (5 or) dépasse le plafond, la jauge le montre');
  await page.locator('[data-outil="gomme"]').click();
  await setSize(page, 1);
  await shot(page, 'heroique-niveau1');
  await page.locator('#btn-niveaux').click();
  await page.waitForTimeout(200);
  const item = page.locator('#niveaux-liste .niveau[data-niveau="n01"] .niveau-heroique');
  ok(norm(await item.textContent()).startsWith(`HÉROÏQUE : gagner avec une armée de ${fr(n01.plafondHeroique)} or au maximum`), 'écran des niveaux : plafond HÉROÏQUE de chaque niveau', norm(await item.textContent()));
  ok((await page.locator('#niveaux-liste .niveau-heroique').count()) === CAMPAIGN.length, 'les 50 niveaux affichent leur plafond');
  await shot(page, 'heroique-niveaux');
  await page.locator('[data-fermer="niveaux"]').click();
  await ctx.close();

  // ------------------------------------------------------------ 6. tactile (390x844)
  const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  tctx.setDefaultTimeout(120_000);
  const tp = await tctx.newPage();
  tp.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleLines.push(`[${m.type()}] ${m.text()}`);
  });
  tp.on('pageerror', (e) => consoleLines.push(`[exception] ${e.message}`));
  await tp.goto(`${base}?mode=campagne`);
  await open(tp, save('n03', 0, army, ALL));
  await tp.locator('#palette .tuile[data-forme="cercle"] .tuile-choix').click();
  await tp.locator('#taille-rapides button[data-taille="50"]').click();
  const cdp = await tctx.newCDPSession(tp);
  const t0 = await css(tp, -30, -10);
  const t1 = await css(tp, -26, 12);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p: [number, number] | null): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] });
  await touch('touchStart', t0);
  await tp.waitForTimeout(200);
  const pv0 = await preview(tp);
  ok(sum(await placed(tp)) === 0 && pv0.ok.length / 3 === 50, 'tactile : l’appui montre l’aperçu (50 unités), rien n’est posé', `${pv0.ok.length / 3}`);
  for (let i = 1; i <= 6; i++) await touch('touchMove', [t0[0] + ((t1[0] - t0[0]) * i) / 6, t0[1] + ((t1[1] - t0[1]) * i) / 6]);
  await tp.waitForTimeout(200);
  const pv1 = await preview(tp);
  ok(sum(await placed(tp)) === 0 && !same(keys(pv1.ok), keys(pv0.ok)), 'tactile : glisser déplace l’aperçu, toujours rien de posé');
  await shot(tp, 'tactile-apercu-390x844');
  // Aperçu relevé juste avant de lever le doigt (la caméra a pu finir son cadrage pendant la capture).
  const pv2 = await preview(tp);
  const tb = await allCells(tp);
  await touch('touchEnd', null);
  await tp.waitForTimeout(250);
  const tAdded = diff(tb, await allCells(tp)).added;
  ok(sum(await placed(tp)) === 50 && same(tAdded, keys(pv2.ok)), 'tactile : relâcher pose exactement l’aperçu', `${sum(await placed(tp))} · posé ${tAdded.slice(0, 2).join(' ')} · aperçu ${keys(pv2.ok).slice(0, 2).join(' ')}`);
  await tctx.close();

  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\n${checks} vérifications réussies.`);
} finally {
  await browser.close();
}
