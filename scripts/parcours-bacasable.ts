/**
 * Parcours de l'étape 7 dans un vrai navigateur (Playwright) : Bac à sable et éditeur de niveaux.
 * 1. Menu : cinq modes ; Bac à sable : ni or ni étoiles, ATOUTS et ÉDITEUR dans le bandeau ; formes
 *    débloquées = formes de l'armée de campagne (rencontrées), les autres verrouillées.
 * 2. Éditeur : rivière, pont, bâtiment peints à la souris, gomme du terrain, zone cyan tracée,
 *    chevauchement refusé, armée cyan au pinceau (forme verrouillée refusée), taille du champ,
 *    annulation.
 * 3. Armée magenta peinte avec les outils de la préparation ; atouts des deux armées (Roi magenta permis
 *    par « Général »).
 * 4. Enregistrer, exporter (fichier téléchargé et relu), import refusé (message clair), import
 *    accepté, charger un niveau enregistré, brouillon gardé au rechargement.
 * 5. Tester : la bataille du niveau se joue ; la sauvegarde de campagne reste identique.
 * 6. Déblocage par rencontre : une bataille de Tactique débloque ses formes dans le Bac à sable.
 * 7. Éditeur sur petit écran ; console sans erreur.
 * Captures dans docs/captures/bacasable-*.png.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-bacasable.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { readFile } from 'node:fs/promises';
import { chromium, type Browser, type Page } from '@playwright/test';
import { BACASABLE_STOCKAGE } from '../src/data/bacasable.ts';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { TACTIQUE } from '../src/data/tactique.ts';
import { KIND_COUNT, UNITS, kindIndex } from '../src/data/units.ts';
import { SAVE_KEY } from '../src/progress/save.ts';
import { SKILLS } from '../src/data/skills.ts';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface Lvl {
  nom: string;
  format: string;
  version: number;
  champ: { minX: number; minY: number; maxX: number; maxY: number };
  zoneEnnemie: { minX: number; minY: number; maxX: number; maxY: number };
  terrain: { type: string }[];
  blocs: { forme: string; profondeur: number; largeur: number }[];
  ameliorations?: string[];
  joueur: { blocs: { profondeur: number; largeur: number }[]; ameliorations?: string[]; roi?: number[] };
}

interface W {
  __RIP2__?: {
    ready: boolean;
    mode: string;
    jeu: string;
    menu: boolean;
    placed: number[];
    king: boolean;
    result: string;
    walls: number;
    enemy: number;
    bacasable: { editor: boolean; tool: string; terrain: number; enemy: number; levels: number; unlocked: string[]; name: string };
  };
  __RIP2_TEST__?: {
    worldToCss(x: number, y: number): [number, number] | null;
    loadSolution(): boolean;
    sandboxLevel(): Lvl | null;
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
const units = (b: { profondeur: number; largeur: number }[]): number => b.reduce((a, x) => a + x.profondeur * x.largeur, 0);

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
const lvl = (page: Page): Promise<Lvl> => page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.sandboxLevel()!);
const savedCampaign = (page: Page): Promise<string | null> => page.evaluate((k) => localStorage.getItem(k), SAVE_KEY);
async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error('point hors écran');
  return p;
}
async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${outDir}/bacasable-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/bacasable-${name}.png`);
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
/** Glisser sur le champ d'un point du monde à un autre. */
async function drag(page: Page, x0: number, y0: number, x1: number, y1: number): Promise<void> {
  const [ax, ay] = await css(page, x0, y0);
  const [bx, by] = await css(page, x1, y1);
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 4 });
  await page.mouse.move(bx, by, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(120);
}
async function tool(page: Page, id: string): Promise<void> {
  await page.locator(`#ed-outils [data-ed-outil="${id}"]`).click();
}
const lastMessage = (page: Page): Promise<string> => page.locator('#message').textContent().then(norm);

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, acceptDownloads: true });
  ctx.setDefaultTimeout(120_000);
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleLines.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleLines.push(`[exception] ${e.message}`));

  // ---------------------------------------------------------------- 1. menu et entrée dans le Bac à sable
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  const army = new Array<number>(KIND_COUNT).fill(0);
  army[kindIndex('cercle')] = 60;
  army[kindIndex('carre')] = 30;
  await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [SAVE_KEY, save('n03', 222, army)]);
  await page.goto(base);
  await ready(page);
  const before = await savedCampaign(page);
  const names = await page.locator('#menu-modes .menu-mode-nom').allTextContents();
  ok(names.join(',') === 'CAMPAGNE,TACTIQUE,COMMANDEMENT,RASSEMBLEMENT,BAC À SABLE', 'cinq modes au menu', names.join(' · '));
  ok(norm(await page.locator('#menu-modes [data-jeu="bacasable"] .menu-mode-etat').textContent()).includes('0 niveaux enregistrés'), 'état du Bac à sable au menu');
  await chooseMode(page, 'bacasable');
  let s = await st(page);
  ok(s.jeu === 'bacasable' && !s.menu, 'Bac à sable ouvert');
  ok(norm(await page.locator('#or-montant').textContent()) === 'Bac à sable', 'ni or (« Bac à sable » à la place)');
  ok((await page.locator('#btn-atouts').isVisible()) && (await page.locator('#btn-editeur').isVisible()), 'ATOUTS et ÉDITEUR dans le bandeau');
  ok(!(await page.locator('#btn-ameliorations').isVisible()) && !(await page.locator('#btn-sauvegarde').isVisible()) && !(await page.locator('#btn-tout-placer').isVisible()), 'ni AMÉLIORATIONS, ni SAUVEGARDE, ni TOUT PLACER');
  ok(s.bacasable.unlocked.join(',') === 'cercle,carre', 'formes débloquées : celles de l’armée de campagne (rencontrées)', s.bacasable.unlocked.join(', '));
  ok(await page.locator('#palette .tuile[data-forme="losange"]').evaluate((e) => e.classList.contains('interdite')), 'forme jamais rencontrée verrouillée dans la palette magenta');
  ok(norm(await page.locator('#palette .tuile[data-forme="cercle"]').textContent()).includes('Sans limite'), 'armée magenta sans limite pour les formes débloquées');
  ok(s.enemy > 0 && sum(s.placed) > 0, 'niveau de départ : deux petites armées', `${sum(s.placed)} magenta, ${s.enemy} cyan`);

  // ---------------------------------------------------------------- 2. éditeur
  await page.locator('#btn-editeur').click();
  await page.waitForTimeout(400);
  ok(await page.locator('#editeur').isVisible(), 'éditeur ouvert (panneau latéral)');
  ok((await page.locator('#ed-outils button').count()) === 12, 'douze outils : vue, six terrains, gomme, deux zones, pinceau et gomme cyan');
  await tool(page, 'eau');
  await drag(page, -3, -37, 3, 37);
  s = await st(page);
  ok(s.bacasable.terrain === 1 && s.walls > 0, 'rivière peinte à la souris', `${s.walls} blocs de terrain`);
  await tool(page, 'pont');
  await drag(page, -3, -3, 3, 3);
  await tool(page, 'batiment');
  await drag(page, -30, 22, -22, 30);
  s = await st(page);
  ok(s.bacasable.terrain === 3, 'pont sur la rivière et bâtiment', `${s.bacasable.terrain} rectangles`);
  let L = await lvl(page);
  ok(L.terrain.map((t) => t.type).join(',') === 'eau,pont,batiment', 'terrain du niveau : eau, pont, bâtiment');
  const wallsBefore = s.walls;
  await tool(page, 'gommeTerrain');
  await drag(page, -3, 20, 3, 30);
  s = await st(page);
  ok(s.walls < wallsBefore, 'gomme du terrain : la rivière est coupée', `${wallsBefore} → ${s.walls} blocs`);
  await tool(page, 'zoneEnnemie');
  await drag(page, 16, -20, 44, 20);
  L = await lvl(page);
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 2;
  ok(near(L.zoneEnnemie.minX, 16) && near(L.zoneEnnemie.minY, -20) && near(L.zoneEnnemie.maxX, 44) && near(L.zoneEnnemie.maxY, 20), 'zone cyan tracée', JSON.stringify(L.zoneEnnemie));
  await tool(page, 'zoneJoueur');
  await drag(page, -20, -10, 30, 10);
  ok((await lastMessage(page)).includes('chevaucher'), 'zone magenta sur la zone cyan : refusée avec un message', await lastMessage(page));
  await tool(page, 'ennemi');
  await page.locator('#ed-formes [data-ed-forme="losange"]').click({ force: true });
  ok((await lastMessage(page)).includes('Verrouillée'), 'forme verrouillée refusée au pinceau cyan', await lastMessage(page));
  await page.locator('#ed-formes [data-ed-forme="carre"]').click();
  await page.locator('#ed-taille').fill('12');
  await page.locator('#ed-taille').dispatchEvent('change');
  const e0 = (await st(page)).enemy;
  const [cx, cy] = await css(page, 36, -15);
  await page.mouse.move(cx, cy);
  await page.waitForTimeout(150);
  await shot(page, 'editeur');
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(200);
  s = await st(page);
  ok(s.enemy === e0 + 12, 'pinceau cyan : 12 Carrés posés d’un coup', `${e0} → ${s.enemy}`);
  await page.locator('#ed-largeur').fill('120');
  await page.locator('#ed-hauteur').fill('84');
  await page.locator('#ed-champ').click();
  await page.waitForTimeout(300);
  L = await lvl(page);
  ok(L.champ.maxX - L.champ.minX === 120 && L.champ.maxY - L.champ.minY === 84, 'taille du champ : 120 × 84', JSON.stringify(L.champ));
  await page.locator('#ed-annuler').click();
  await page.waitForTimeout(300);
  L = await lvl(page);
  ok(L.champ.maxX - L.champ.minX === 100, 'Annuler : champ de 100 de large de retour');
  ok(L.blocs.some((b) => b.forme === 'carre') && units(L.blocs) === (await st(page)).enemy, 'armée cyan du niveau = armée peinte (blocs)', `${L.blocs.length} blocs, ${units(L.blocs)} unités`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  ok(!(await page.locator('#editeur').isVisible()) && !(await st(page)).bacasable.editor, 'Échap ferme l’éditeur');

  // ---------------------------------------------------------------- 3. armée magenta et atouts
  const c0 = sum((await st(page)).placed);
  const [px, py] = await css(page, -30, -14);
  await page.mouse.click(px, py);
  await page.waitForTimeout(200);
  s = await st(page);
  ok(sum(s.placed) > c0, 'armée magenta peinte avec le pinceau de la préparation', `${c0} → ${sum(s.placed)}`);
  await page.locator('#btn-atouts').click();
  await page.waitForTimeout(200);
  ok(await page.locator('#atouts').isVisible(), 'écran des atouts ouvert');
  const rows = await page.locator('#atouts-liste .atout').count();
  ok(rows > 20, 'atouts regroupés par branche', `${rows} améliorations`);
  ok(await page.locator('#atouts-liste .atout[data-atout="e_chest"]').count() === 0, 'pas d’atout d’or (sans objet en bataille)');
  await page.locator('#atouts-liste .atout[data-atout="c_general"] input[data-camp="joueur"]').check();
  await page.locator('#atouts-liste .atout[data-atout="c_blades"] input[data-camp="ennemi"]').check();
  ok(await page.locator('#atouts-liste .atout[data-atout="c_general"] input[data-camp="ennemi"]').isDisabled(), 'Général : sans objet pour l’armée cyan (case grisée)');
  await shot(page, 'atouts');
  await page.locator('#atouts [data-fermer="atouts"]').click();
  // Roi magenta : double-clic sur un Cercle peint (permis par « Général »).
  const [kx, ky] = await css(page, -30, -14);
  await page.mouse.dblclick(kx, ky);
  await page.waitForTimeout(200);
  ok((await st(page)).king, 'Roi magenta couronné (atout « Général »)');
  L = await lvl(page);
  ok(L.joueur.ameliorations?.includes('c_general') === true && L.ameliorations?.includes('c_blades') === true && Array.isArray(L.joueur.roi), 'atouts et Roi dans le niveau');

  // ---------------------------------------------------------------- 4. enregistrer, exporter, importer
  await page.locator('#btn-niveaux').click();
  await page.waitForTimeout(200);
  ok(norm(await page.locator('#niveaux-titre').textContent()) === 'Bac à sable', 'fenêtre des niveaux du Bac à sable');
  ok(norm(await page.locator('#bac-formes').textContent()).includes('Formes débloquées (2 / 8)'), 'formes débloquées listées', norm(await page.locator('#bac-formes').textContent()));
  await page.locator('#bac-nom').fill('Pont du parcours');
  await page.locator('.bac-form button[type="submit"]').click();
  await page.waitForTimeout(200);
  ok((await page.locator('#niveaux-liste .bac-niveau').count()) === 1 && (await st(page)).bacasable.name === 'Pont du parcours', 'niveau enregistré sous son nom', `${await page.locator('#niveaux-liste .bac-niveau').count()} · ${(await st(page)).bacasable.name} · ${await lastMessage(page)}`);
  await shot(page, 'niveaux');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#bac-exporter').click()]);
  const path = await download.path();
  const text = await readFile(path!, 'utf8');
  const exported = JSON.parse(text) as Lvl;
  ok(download.suggestedFilename() === 'rip2-niveau-pont-du-parcours.json', 'export : fichier téléchargé', download.suggestedFilename());
  ok(exported.format === 'rip2-niveau' && exported.version === 1 && exported.terrain.length === L.terrain.length && units(exported.blocs) === units(L.blocs), 'fichier exporté relu : format, terrain, armées', `${exported.terrain.length} terrains, ${units(exported.blocs)} cyan, ${units(exported.joueur.blocs)} magenta`);
  const fichier = page.locator('#bac-fichier');
  await fichier.setInputFiles({ name: 'casse.json', mimeType: 'application/json', buffer: Buffer.from('{ "format": "rip2-niveau", "version": 1, "blocs": [{ "forme": "octogone" }] }') });
  await page.waitForTimeout(300);
  const err = norm(await page.locator('#bac-erreur').textContent());
  ok(err.includes('Import refusé') && err.includes('forme inconnue : octogone'), 'import refusé : message clair', err);
  ok((await st(page)).bacasable.name === 'Pont du parcours', 'niveau en cours intact après un import refusé');
  await fichier.setInputFiles({ name: 'pasjson.json', mimeType: 'application/json', buffer: Buffer.from('bonjour') });
  await page.waitForTimeout(300);
  ok(norm(await page.locator('#bac-erreur').textContent()).includes('pas du JSON valide'), 'fichier qui n’est pas du JSON refusé');
  const other = { ...exported, nom: 'Copie importée', terrain: [] };
  await fichier.setInputFiles({ name: 'copie.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(other)) });
  await page.waitForTimeout(400);
  s = await st(page);
  ok(s.bacasable.name === 'Copie importée' && s.bacasable.terrain === 0 && s.walls === 0, 'import accepté : niveau remplacé', `${s.bacasable.name}, ${s.bacasable.terrain} terrain`);
  await page.locator('#btn-niveaux').click();
  await page.waitForTimeout(200);
  await page.locator('#niveaux-liste .bac-niveau[data-niveau="Pont du parcours"] button', { hasText: 'Charger' }).click();
  await page.waitForTimeout(400);
  s = await st(page);
  ok(s.bacasable.name === 'Pont du parcours' && s.bacasable.terrain === L.terrain.length && s.king, 'niveau enregistré rechargé (terrain, Roi)');

  // ---------------------------------------------------------------- 5. tester le niveau
  await page.locator('#btn-combattre').click();
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForTimeout(1500);
  await shot(page, 'combat');
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.result ?? '') !== '', null, { timeout: 240_000 });
  const res = (await st(page)).result;
  ok(res.includes('Bac à sable · Pont du parcours'), 'Tester : la bataille du niveau se joue jusqu’au résultat', res);
  const resText = norm(await page.locator('#resultat').textContent());
  ok(resText.includes('ni or, ni étoiles') && resText.includes('sauvegarde non modifiée'), 'résultat : ni or ni étoiles, sauvegarde non modifiée');
  ok((await savedCampaign(page)) === before, 'sauvegarde de campagne identique, octet pour octet');
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  ok(keys.includes(BACASABLE_STOCKAGE.cleNiveaux) && keys.includes(BACASABLE_STOCKAGE.cleBrouillon), 'niveaux et brouillon sous leurs propres clés', keys.filter((k) => k.includes('bacasable')).join(', '));
  await page.reload();
  await ready(page);
  s = await st(page);
  ok(s.jeu === 'bacasable' && s.bacasable.name === 'Pont du parcours' && s.bacasable.terrain === L.terrain.length, 'rechargement : Bac à sable et niveau en cours gardés');

  // ---------------------------------------------------------------- 6. déblocage par rencontre
  const t01 = TACTIQUE[0]!;
  const shapes = new Set<string>([...Object.keys(t01.armee), ...t01.blocs.map((b) => b.forme)]);
  const fresh = UNITS.filter((u) => shapes.has(u.id) && !s.bacasable.unlocked.includes(u.id)).map((u) => u.id);
  ok(fresh.length > 0, 'Tactique 1 contient une forme encore verrouillée', fresh.join(', '));
  await openModes(page);
  await chooseMode(page, 'tactique');
  await page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.loadSolution());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  await page.locator('#btn-combattre').click();
  await page.waitForTimeout(800);
  await page.locator('#btn-recommencer').click();
  await page.waitForTimeout(300);
  await openModes(page);
  await chooseMode(page, 'bacasable');
  s = await st(page);
  ok(fresh.every((id) => s.bacasable.unlocked.includes(id)), 'une bataille de Tactique débloque ses formes dans le Bac à sable', s.bacasable.unlocked.join(', '));
  ok(!(await page.locator(`#palette .tuile[data-forme="${fresh[0]}"]`).evaluate((e) => e.classList.contains('interdite'))), 'la forme rencontrée se peint maintenant');
  ok((await savedCampaign(page)) === before, 'sauvegarde de campagne toujours identique');

  // ---------------------------------------------------------------- 7. petit écran
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const mp = await mctx.newPage();
  mp.on('pageerror', (e) => consoleLines.push(`[exception] ${e.message}`));
  await mp.goto(`${base}?mode=bacasable`);
  await ready(mp);
  await mp.locator('#btn-editeur').click();
  await mp.waitForTimeout(400);
  const box = await mp.locator('#editeur').boundingBox();
  ok(box !== null && box.x >= 0 && box.x + box.width <= 390 && box.width >= 360 && box.height <= 844 * 0.46, 'éditeur sur 390 px : toute la largeur en haut, le champ reste visible dessous', box ? `${Math.round(box.width)} × ${Math.round(box.height)} px` : '');
  await mp.screenshot({ path: `${outDir}/bacasable-mobile.png` });
  console.log(`     capture ${outDir}/bacasable-mobile.png`);
  await mctx.close();

  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\n${checks} vérifications réussies.`);
} finally {
  await browser.close();
}
