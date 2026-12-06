/**
 * Parcours de l'étape 6 dans un vrai navigateur (Playwright) : menu principal et modes.
 * 1. Menu principal à l'ouverture : Campagne, Tactique, Commandement, Rassemblement.
 * 2. Tactique : armée imposée, ni or ni Roi, 15 puzzles ; la solution vérifiée du puzzle 1 gagne
 *    dans le navigateur ; le progrès des modes est noté, la sauvegarde de campagne est identique.
 * 3. Rassemblement : budget du défi, formes interdites refusées, achat, victoire, armée rendue ;
 *    la sauvegarde de campagne est identique.
 * 4. Commandement : armée de campagne (toutes les améliorations, pour les trois formes), ordres en temps réel (cible, TENIR, ALLER ICI), pouvoir payé
 *    en points de Bataille et visé sur le champ ; ni or ni étoiles (sauvegarde identique).
 * 5. Retour en Campagne : niveau, or et améliorations de la sauvegarde ; menu sur petit écran.
 * Captures dans docs/captures/modes-*.png ; console sans erreur.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-modes.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { chromium, type Browser, type Page } from '@playwright/test';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { MODES_STOCKAGE } from '../src/data/modes.ts';
import { DEFIS } from '../src/data/rassemblement.ts';
import { SKILLS } from '../src/data/skills.ts';
import { TACTIQUE } from '../src/data/tactique.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { SAVE_KEY } from '../src/progress/save.ts';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface W {
  __RIP2__?: {
    ready: boolean;
    mode: string;
    jeu: string;
    scenario: string | null;
    menu: boolean;
    placed: number[];
    king: boolean;
    result: string;
    battleTime: number;
    phase: number;
    bataille: number;
    commands: number;
    target: number;
    solved: { tactique: number; rassemblement: number };
    gold: number;
    level: string | null;
  };
  __RIP2_TEST__?: {
    worldToCss(x: number, y: number): [number, number] | null;
    loadSolution(): boolean;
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

const norm = (s: string | null): string => (s ?? '').replace(/\s/g, ' ');
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);

function save(id: string, or: number, armee: number[]): string {
  const n = CAMPAIGN.findIndex((l) => l.id === id);
  return JSON.stringify({
    jeu: 'RIP2',
    version: 1,
    or,
    armee,
    competences: SKILLS.map((k) => k.id),
    niveaux: Object.fromEntries(CAMPAIGN.slice(0, n).map((l) => [l.id, { victoires: 1, defaites: 0, decisive: true, heroique: false, meilleurTemps: 60 }])),
    niveauCourant: id,
  });
}

const st = (page: Page): Promise<NonNullable<W['__RIP2__']>> => page.evaluate(() => (globalThis as unknown as W).__RIP2__!);
const savedCampaign = (page: Page): Promise<string | null> => page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error('point hors écran');
  return p;
}
async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${outDir}/modes-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/modes-${name}.png`);
}
async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.waitForTimeout(400);
}
async function openModes(page: Page): Promise<void> {
  if (!(await page.locator('#btn-menu-principal').isVisible())) await page.locator('#btn-plus').click();
  await page.locator('#btn-menu-principal').click();
  await page.waitForTimeout(150);
}
async function chooseMode(page: Page, m: string): Promise<void> {
  await page.locator(`#menu-modes [data-jeu="${m}"]`).click();
  await page.waitForTimeout(300);
}
/** Combat jusqu'au résultat (x4). */
async function fightToEnd(page: Page, timeout = 240_000): Promise<string> {
  await page.locator('#btn-combattre').click();
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.result ?? '') !== '', null, { timeout });
  return (await st(page)).result;
}

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  ctx.setDefaultTimeout(120_000);
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleLines.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleLines.push(`[exception] ${e.message}`));

  // ---------------------------------------------------------------- 1. menu principal
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  const army = new Array<number>(KIND_COUNT).fill(0);
  army[kindIndex('cercle')] = 60;
  army[kindIndex('carre')] = 30;
  army[kindIndex('triangle')] = 40;
  await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [SAVE_KEY, save('n04', 321, army)]);
  await page.goto(base);
  await ready(page);
  let s = await st(page);
  ok(s.menu && (await page.locator('#menu-principal').isVisible()), 'menu principal affiché à l’ouverture');
  const names = await page.locator('#menu-modes .menu-mode-nom').allTextContents();
  ok(names.join(',') === 'CAMPAGNE,TACTIQUE,COMMANDEMENT,RASSEMBLEMENT,BAC À SABLE', 'cinq modes au menu (Bac à sable depuis l’étape 7)', names.join(' · '));
  await shot(page, 'menu');
  const before = await savedCampaign(page);
  ok(before !== null && JSON.parse(before).or === 321, 'sauvegarde de campagne chargée (321 or, niveau 4)');

  // ---------------------------------------------------------------- 2. Tactique
  await chooseMode(page, 'tactique');
  s = await st(page);
  ok(s.jeu === 'tactique' && s.scenario === 't01' && !s.menu, 'Tactique : premier puzzle choisi', `${s.jeu} ${s.scenario}`);
  ok(norm(await page.locator('#or-montant').textContent()) === 'Armée imposée', 'Tactique : ni or (« Armée imposée »)');
  ok(!(await page.locator('#btn-ameliorations').isVisible()) && !(await page.locator('#btn-sauvegarde').isVisible()), 'Tactique : ni améliorations ni sauvegarde dans le bandeau');
  ok(!(await page.locator('#palette .tuile[data-forme="cercle"] .tuile-achat').isVisible()), 'Tactique : pas d’achat dans les cases de forme');
  await page.locator('#btn-niveaux').click();
  await page.waitForTimeout(200);
  const items = await page.locator('#niveaux-liste .niveau').count();
  ok(items === TACTIQUE.length && items === 15, 'Tactique : 15 puzzles dans la liste', String(items));
  ok(norm(await page.locator('#niveaux-titre').textContent()) === 'Tactique', 'liste titrée « Tactique »');
  await shot(page, 'tactique-liste');
  await page.locator('#niveaux-liste .niveau[data-niveau="t01"]').click();
  await page.waitForTimeout(200);
  // Roi refusé : clic droit sur une case de la zone (couronner) sans effet.
  ok(!(await st(page)).king, 'Tactique : pas de Roi');
  await page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.loadSolution());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  const t01 = TACTIQUE[0]!;
  const imposed = Object.values(t01.armee).reduce((a, b) => a + (b ?? 0), 0);
  s = await st(page);
  ok(sum(s.placed) === imposed, 'solution du puzzle 1 posée avec l’armée imposée', `${sum(s.placed)} / ${imposed} unités`);
  await shot(page, 'tactique-solution');
  let res = await fightToEnd(page);
  ok(res.startsWith('VICTOIRE') && res.includes('Tactique 1'), 'Tactique 1 : la solution gagne dans le navigateur', res);
  const resText = norm(await page.locator('#resultat').textContent());
  ok(resText.includes('sauvegarde non modifiée') && resText.includes('réussi pour la première fois'), 'résultat : puzzle réussi, sauvegarde non modifiée');
  await shot(page, 'tactique-victoire');
  s = await st(page);
  ok(s.solved.tactique === 1, 'progrès des modes : 1 puzzle réussi');
  ok((await savedCampaign(page)) === before, 'Tactique : sauvegarde de campagne identique, octet pour octet');
  const prog = await page.evaluate((k) => localStorage.getItem(k), MODES_STOCKAGE.cleProgres);
  ok(prog !== null && JSON.parse(prog).fiches.t01.victoires === 1, 'progrès noté sous sa propre clé', MODES_STOCKAGE.cleProgres);
  ok(norm(await page.locator('#res-suivant').textContent()).startsWith('Tactique 2'), 'bouton « Tactique 2 » proposé');
  await page.locator('#res-suivant').click();
  await page.waitForTimeout(300);
  ok((await st(page)).scenario === 't02', 'puzzle suivant choisi');

  // ---------------------------------------------------------------- 3. Rassemblement
  await openModes(page);
  await chooseMode(page, 'rassemblement');
  s = await st(page);
  ok(s.jeu === 'rassemblement' && s.scenario === 'r01', 'Rassemblement : premier défi choisi');
  ok(norm(await page.locator('#or-montant').textContent()) === '60 / 60 or', 'budget du défi affiché', norm(await page.locator('#or-montant').textContent()));
  ok(sum(s.placed) === 0, 'armée vide au départ (rien n’est conservé)');
  const tri = page.locator('#palette .tuile[data-forme="triangle"]');
  await tri.locator('.tuile-achat button').nth(2).click(); // Max
  await page.waitForTimeout(200);
  ok(norm(await page.locator('#or-montant').textContent()) === '0 / 60 or', 'Max : tout le budget dépensé en Triangles (20 × 3 or)');
  ok(norm(await page.locator('#jauge-texte').textContent()) === 'Dépensé : 60 / 60 or', 'jauge du budget', norm(await page.locator('#jauge-texte').textContent()));
  await page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.loadSolution());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  ok(sum((await st(page)).placed) === 20, 'solution du défi 1 posée (20 Triangles, TENIR)');
  await shot(page, 'rassemblement-achat');
  res = await fightToEnd(page);
  ok(res.startsWith('VICTOIRE') && res.includes('Rassemblement 1'), 'Rassemblement 1 : victoire avec le budget', res);
  ok((await savedCampaign(page)) === before, 'Rassemblement : sauvegarde de campagne identique');
  ok((await st(page)).solved.rassemblement === 1, 'progrès : 1 défi réussi');
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);
  await page.locator('#btn-rendre').click();
  await page.waitForTimeout(200);
  ok(norm(await page.locator('#or-montant').textContent()) === '60 / 60 or' && sum((await st(page)).placed) === 0, '« Rendre l’armée » : budget plein, champ vide');
  // Défi 4 : seuls les Cercles sont en vente.
  await page.locator('#btn-niveaux').click();
  await page.waitForTimeout(150);
  ok((await page.locator('#niveaux-liste .niveau').count()) === DEFIS.length, 'Rassemblement : 15 défis dans la liste');
  await shot(page, 'rassemblement-liste');
  await page.locator('#niveaux-liste .niveau[data-niveau="r04"]').click();
  await page.waitForTimeout(200);
  ok(
    (await page.locator('#palette .tuile[data-forme="carre"]').getAttribute('class'))!.includes('interdite') &&
      !(await page.locator('#palette .tuile[data-forme="carre"] .tuile-achat').isVisible()),
    'défi 4 : Carré interdit (ni achat ni déblocage)',
  );
  ok((await savedCampaign(page)) === before, 'sauvegarde de campagne toujours identique');

  // ---------------------------------------------------------------- 4. Commandement
  await openModes(page);
  await chooseMode(page, 'commandement');
  s = await st(page);
  ok(s.jeu === 'commandement' && s.level === 'n04', 'Commandement : niveau de campagne en cours', String(s.level));
  ok(norm(await page.locator('#or-montant').textContent()) === 'Sans or', 'Commandement : sans or');
  ok(norm(await page.locator('#etiquette').textContent()).startsWith('Commandement · Niveau 4'), 'étiquette du mode');
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(200);
  ok(sum((await st(page)).placed) === sum(army), 'armée de campagne placée', `${sum((await st(page)).placed)} unités`);
  await page.locator('#btn-combattre').click();
  await page.locator('[data-vitesse="1"]').click();
  await page.waitForTimeout(400);
  ok(await page.locator('#commandement').isVisible(), 'panneau de Commandement en combat');
  const targets = await page.locator('#cmd-cibles button').allTextContents();
  ok(targets[0] === 'Armée' && targets.length === 4, 'cibles : armée et chaque forme', targets.join(' · '));
  await page.locator('#cmd-cibles button', { hasText: 'Triangle' }).click();
  await page.locator('#cmd-tenir').click();
  await page.waitForTimeout(200);
  s = await st(page);
  ok(s.commands === 1 && s.target === 100 + kindIndex('triangle'), 'TENIR envoyé aux Triangles');
  await page.locator('#cmd-cibles button', { hasText: 'Carré' }).click();
  await page.locator('#cmd-aller').click();
  const [ax, ay] = await css(page, -6, -14);
  await page.mouse.click(ax, ay);
  await page.waitForTimeout(200);
  ok((await st(page)).commands === 2, 'ALLER ICI : destination touchée sur le champ');
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.bataille ?? 0) >= 45, null, { timeout: 60_000 });
  await page.locator('#cmd-pouvoirs [data-pouvoir="pluie"]').click();
  const [px, py] = await css(page, 18, 0);
  await page.mouse.move(px, py);
  await page.waitForTimeout(100);
  await shot(page, 'commandement-viser');
  const b0 = (await st(page)).bataille;
  await page.mouse.click(px, py);
  await page.waitForTimeout(250);
  s = await st(page);
  ok(s.commands === 3 && s.bataille < b0, 'Pluie de flèches lancée : points de Bataille dépensés', `${Math.floor(b0)} → ${Math.floor(s.bataille)}, ${s.commands} commandes, aide « ${norm(await page.locator('#cmd-aide').textContent())} »`);
  await page.waitForTimeout(500);
  await shot(page, 'commandement-pluie');
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.result ?? '') !== '', null, { timeout: 240_000 });
  res = (await st(page)).result;
  ok(res.includes('Commandement · Niveau 4'), 'résultat du Commandement', res);
  ok(norm(await page.locator('#resultat').textContent()).includes('ni or ni étoiles'), 'Commandement : ni or ni étoiles');
  ok((await savedCampaign(page)) === before, 'Commandement : sauvegarde de campagne identique');
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);

  // ---------------------------------------------------------------- 5. retour en Campagne, rechargement
  await openModes(page);
  await chooseMode(page, 'campagne');
  s = await st(page);
  ok(s.jeu === 'campagne' && s.level === 'n04' && s.gold === 321, 'retour en Campagne : niveau 4, 321 or');
  ok(norm(await page.locator('#or-montant').textContent()) === '321 or' && (await page.locator('#btn-ameliorations').isVisible()), 'or et améliorations de retour');
  await openModes(page);
  await chooseMode(page, 'tactique');
  await page.reload();
  await ready(page);
  s = await st(page);
  ok(s.jeu === 'tactique' && s.scenario === 't02' && !s.menu, 'rechargement : on reste dans le mode et le puzzle', `${s.jeu} ${s.scenario}`);

  // Petit écran : le menu tient dans la largeur.
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const mp = await mctx.newPage();
  mp.on('pageerror', (e) => consoleLines.push(`[exception] ${e.message}`));
  await mp.goto(base);
  await ready(mp);
  const box = await mp.locator('#menu-principal .carte-menu').boundingBox();
  ok(box !== null && box.x >= 0 && box.x + box.width <= 390, 'menu principal sur 390 px de large', box ? `${Math.round(box.width)} px` : '');
  await mp.screenshot({ path: `${outDir}/modes-menu-mobile.png` });
  console.log(`     capture ${outDir}/modes-menu-mobile.png`);
  await mctx.close();

  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\n${checks} vérifications réussies.`);
} finally {
  await browser.close();
}
