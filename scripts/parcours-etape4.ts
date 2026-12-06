/**
 * Parcours de l'étape 4 (progression) dans un vrai navigateur (Playwright) :
 * campagne neuve (0 or, 5 Cercles) -> Roi refusé sans « Le Roi » -> niveau 1 gagné -> or, notes,
 * étoiles, niveau 2 déverrouillé -> arbre des améliorations (62 nœuds) et achat -> recrutement ->
 * export de la sauvegarde (fichier) -> import d'un fichier -> niveau 10 (ville) avec Roi et
 * renforts : murs, porte, ordre verrouillé pendant le combat -> ?essai -> non-régression du duel.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-etape4.ts [url] [dossier-captures]
 * Par défaut : http://localhost:4173/ et docs/captures. Lanceur personnalisé : RIP2_LANCEUR (voir
 * parcours-etape3.ts). Sort avec le code 1 au premier contrôle raté ou si la console contient une
 * erreur ou un avertissement.
 */
import { readFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from '@playwright/test';

/** Outil de préparation (pinceau, gomme, ordres, vue), avec sa taille en unités par coup. */
async function outil(page: Page, id: 'vue' | 'pinceau' | 'gomme' | 'ordres', taille?: number): Promise<void> {
  await page.locator(`[data-outil="${id}"]`).click();
  if (taille !== undefined) {
    await page.locator('#taille-valeur').fill(String(taille));
    await page.locator('#taille-valeur').press('Enter');
    await page.waitForTimeout(50);
  }
}


const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface State {
  ready: boolean;
  mode: string;
  phase: number;
  battleTime: number;
  units: number;
  snapshots: number;
  placed: number[];
  king: boolean;
  battle: string;
  result: string;
  gold: number;
  skills: number;
  level: string | null;
  stars: number;
  army: number[];
  walls: number;
  wallIntegrity: number;
  reserveLeft: number;
  magenta: number;
  lastGold: number | null;
  lastNotes: string;
}

interface W {
  __RIP2__?: State;
  __RIP2_TEST__?: { worldToCss(x: number, y: number): [number, number] | null };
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

async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error(`point (${x}, ${y}) hors de la vue`);
  return p;
}

async function click(page: Page, x: number, y: number): Promise<void> {
  const [px, py] = await css(page, x, y);
  await page.mouse.click(px, py);
  await page.waitForTimeout(60);
}

async function drag(page: Page, x0: number, y0: number, x1: number, y1: number, steps = 14): Promise<void> {
  const [ax, ay] = await css(page, x0, y0);
  const [bx, by] = await css(page, x1, y1);
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) await page.mouse.move(ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps);
  await page.mouse.up();
  await page.waitForTimeout(80);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}/etape4-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/etape4-${name}.png`);
}

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 30_000 });
  await page.waitForTimeout(300);
}

const resultShown = (page: Page, timeout: number): Promise<unknown> =>
  page.locator('#resultat').waitFor({ state: 'visible', timeout });

/** Sauvegarde « avancée » importée par fichier : niveaux 1-9 gagnés, Roi, Réserves. */
const advanced = {
  jeu: 'RIP2',
  version: 1,
  or: 4321,
  armee: [300, 100, 150, 70, 5, 0, 0, 0],
  competences: [
    'circles', 'ccap1', 'c_general', 'squares', 'scap1', 'triangles', 'tcap1', 'tcap2', 'diamonds', 'dcap1',
    'pentagons', 'pcap1', 'e_chest', 'a_arms', 'a_reserves',
  ],
  niveaux: Object.fromEntries(
    Array.from({ length: 9 }, (_, i) => [`n0${i + 1}`, { victoires: 1, defaites: 0, decisive: true, heroique: i < 2, meilleurTemps: 30 + i }]),
  ),
  niveauCourant: 'n10',
};

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  watch(page, 'campagne');
  await page.goto(`${base}?mode=campagne`);
  await ready(page);

  // ---------------------------------------------------------------- campagne neuve
  let s = await st(page);
  ok(s.mode === 'preparation' && s.level === 'n01', 'la campagne s’ouvre sur le niveau 1', s.battle);
  ok(s.gold === 0 && s.army.join() === '5,0,0,0,0,0,0,0', 'départ : 0 or et 5 Cercles', `armée ${s.army.join(' ')}`);
  ok((await page.locator('#dock #or-montant').textContent())?.includes('0 or') === true, 'l’or est affiché dans la barre du bas');
  ok(!(await page.locator('#btn-ameliorations').isDisabled()) && (await page.locator('#btn-sauvegarde').isVisible()), 'AMÉLIORATIONS actif, bouton SAUVEGARDE dans la barre');
  ok((await page.locator('#palette .tuile-choix:disabled').count()) === 7, 'seuls les Cercles sont disponibles dans la palette');

  // ---------------------------------------------------------------- disposition (captures de référence, docs/OBSERVATIONS.md)
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const dock = await box('#dock');
  const cams = await box('#cameras');
  const jauge = await box('#jauge');
  const menu = await box('#btn-duel');
  const etiquette = await box('#etiquette');
  const tuile = await box('#palette .tuile >> nth=0');
  const [, yMagenta] = await css(page, -28, 0);
  const [, yCyan] = await css(page, 28, 0);
  const [xA] = await css(page, 0, -30);
  const [xB] = await css(page, 0, 30);
  ok(yMagenta > yCyan + 100 && Math.abs(xA - xB) > 200, 'vue tournée : magenta en bas, cyan en haut, fronts en largeur', `y magenta ${yMagenta.toFixed(0)} / cyan ${yCyan.toFixed(0)}`);
  ok(
    Math.abs(dock.x + dock.width / 2 - 640) < 4 && dock.y + dock.height > 700 && dock.width > 0.6 * 1280 && dock.width <= 0.9 * 1280,
    'un seul bandeau centré en bas (outils | formes | actions)',
    `${dock.width.toFixed(0)}×${dock.height.toFixed(0)} px`,
  );
  ok(tuile.width >= 70 && tuile.width <= 110 && tuile.height <= 75, 'cases de forme compactes (4 × 2)', `${tuile.width.toFixed(0)}×${tuile.height.toFixed(0)} px`);
  ok(((await page.locator('#palette .tuile-choix').first().getAttribute('title')) ?? '').includes('Cercle') && ((await page.locator('#palette .tuile-prix').first().textContent()) ?? '').includes('or'), 'nom en infobulle, prix sur la case');
  ok(
    cams.y + cams.height <= dock.y && Math.abs(cams.x + cams.width / 2 - 640) < 4 && jauge.y + jauge.height <= dock.y && jauge.x > 640,
    'caméras centrées au-dessus du bandeau, jauge HÉROÏQUE à droite au-dessus',
  );
  ok(etiquette.x < 300 && etiquette.y < 60 && menu.x > 1100 && menu.y < 60, 'niveau en haut à gauche, Duel en haut à droite');
  ok(await page.locator('#compteur').isHidden(), 'pas de compteur en haut pendant la préparation');

  await click(page, -16, 0);
  s = await st(page);
  ok(s.placed[0] === 5, 'le pinceau ne pose que les 5 Cercles possédés', `${s.placed[0]}`);
  const [kx, ky] = await css(page, -16, 0);
  await page.mouse.dblclick(kx, ky);
  await page.waitForTimeout(120);
  s = await st(page);
  const refus = (await page.locator('#message').textContent()) ?? '';
  ok(!s.king && refus.includes('Roi'), 'Roi refusé sans l’amélioration « Le Roi »', refus);
  await shot(page, 'niveau1-preparation-1280x720');

  await page.locator('#btn-combattre').click();
  await page.locator('[data-vitesse="4"]').click();
  await resultShown(page, 120_000);
  s = await st(page);
  ok(s.result.includes('VICTOIRE'), 'niveau 1 gagné avec les 5 Cercles', s.result);
  ok((s.lastGold ?? 0) >= 30 && s.gold === s.lastGold, 'or gagné : prime de première victoire comprise', `+${s.lastGold} or, notes ${s.lastNotes || '-'}`);
  ok(s.stars >= 1 && (await page.locator('#resultat .etoiles svg').count()) === 3, 'étoiles affichées sur le résultat', `${s.stars} / 3`);
  ok(await page.locator('#res-suivant').isVisible(), 'bouton « Niveau suivant »');
  await shot(page, 'niveau1-resultat-1280x720');
  const goldAfter1 = s.gold;

  await page.locator('#res-suivant').click();
  await page.waitForTimeout(300);
  s = await st(page);
  ok(s.mode === 'preparation' && s.level === 'n02', 'Niveau suivant ouvre le niveau 2');

  // ---------------------------------------------------------------- sélection des niveaux
  await page.locator('#btn-niveaux').click();
  const levels = page.locator('#niveaux-liste .niveau:not(.essai)');
  // Étape 5 : la campagne compte 50 niveaux (seuls les 2 premiers sont ouverts ici).
  ok((await levels.count()) === 50, 'la sélection montre les 50 niveaux');
  ok((await page.locator('#niveaux-liste .niveau.verrouille').count()) === 48, 'niveaux 3 à 50 verrouillés');
  ok((await levels.nth(9).textContent())?.includes('ville') === true, 'le niveau 10 est une ville');
  await shot(page, 'niveaux-1280x720');
  ok((await levels.nth(5).isDisabled()) && (await st(page)).level === 'n02', 'un niveau verrouillé ne peut pas être choisi');
  await page.locator('[data-fermer="niveaux"]').click();

  // ---------------------------------------------------------------- améliorations
  await page.locator('#btn-ameliorations').click();
  ok((await page.locator('#ameliorations .noeud').count()) === 62, 'l’arbre montre les 62 améliorations');
  ok((await page.locator('#arbre-branches .branche').count()) >= 4, 'arbre en branches', `${await page.locator('#arbre-branches .branche').count()} branches`);
  await page.locator('.noeud[data-competence="c_blades"]').click();
  ok((await page.locator('#arbre-effet').textContent())?.includes('Cercles') === true, 'le détail de l’amélioration choisie s’affiche');
  await page.locator('.noeud[data-competence="ccap1"]').click();
  await page.locator('#arbre-acheter').click();
  await page.waitForTimeout(100);
  s = await st(page);
  ok(s.skills === 2 && s.gold === goldAfter1 - 40, 'achat de « Effectifs I » (40 or)', `${s.gold} or restants`);
  ok(await page.locator('.noeud[data-competence="ccap1"]').evaluate((e) => e.classList.contains('acquis')), 'le nœud passe à « acquis »');

  ok((await page.locator('#ameliorations #armee').count()) === 0, 'plus de colonne de recrutement dans les améliorations');
  await shot(page, 'ameliorations-1280x720');
  await page.locator('[data-fermer="ameliorations"]').click();

  // ---------------------------------------------------------------- recrutement depuis la barre du bas
  const cercles = page.locator('#palette .tuile[data-forme="cercle"]');
  ok((await cercles.getByRole('button', { name: '+10' }).getAttribute('aria-disabled')) === 'true', '+10 indisponible quand l’or manque', `${s.gold} or`);
  // Équilibrage : après le niveau 1 et « Effectifs I », il ne reste plus d'or (le recrutement payant
  // est vérifié par parcours-retours, avec 5 000 or) : +1 refuse et dit pourquoi.
  const plus1 = cercles.locator('.tuile-achat button').first();
  ok(s.gold === goldAfter1 - 40 && (await plus1.getAttribute('aria-disabled')) === 'true', '+1 indisponible aussi, sans or', `${s.gold} or`);
  await plus1.click({ force: true });
  await page.waitForTimeout(100);
  s = await st(page);
  ok(s.army[0] === 5 && ((await page.locator('#message').textContent()) ?? '').includes('Il manque'), 'toucher +1 sans or affiche la raison, rien n’est acheté', `${s.army[0]} Cercles`);
  ok((await page.locator('#palette .tuile.verrouille').count()) === 7, 'les formes non débloquées montrent leur déblocage');

  // ---------------------------------------------------------------- export / import (Sauvegarde)
  await page.locator('#btn-sauvegarde').click();
  ok(await page.locator('#sauvegarde').isVisible() && ((await page.locator('#save-resume').textContent()) ?? '').includes('niveaux gagnés'), 'le bouton SAUVEGARDE montre la sauvegarde');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save-exporter').click()]);
  const exported = JSON.parse(readFileSync((await download.path())!, 'utf8')) as { jeu: string; version: number; or: number; armee: number[] };
  ok(
    exported.jeu === 'RIP2' && exported.version === 1 && exported.or === s.gold && exported.armee[0] === 5,
    'Exporter télécharge la sauvegarde versionnée',
    download.suggestedFilename(),
  );
  await page.locator('#save-fichier').setInputFiles({ name: 'avancee.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(advanced)) });
  await page.waitForTimeout(400);
  s = await st(page);
  ok(s.gold === 4321 && s.skills === advanced.competences.length && s.level === 'n10', 'Importer un fichier remplace la campagne', `${s.gold} or, ${s.skills} améliorations`);
  await page.locator('[data-fermer="sauvegarde"]').click();

  // Sauvegarde automatique : retrouvée après rechargement.
  await page.reload();
  await ready(page);
  s = await st(page);
  ok(s.gold === 4321 && s.level === 'n10', 'sauvegarde automatique retrouvée après rechargement');

  // ---------------------------------------------------------------- niveau 10 : ville, Roi, renforts
  ok(s.walls > 20, 'le rempart et la porte sont affichés', `${s.walls} blocs`);
  await outil(page, 'pinceau', 64);
  for (const [k, x, y0, y1] of [
    [2, -16, -20, 20], // Carrés devant
    [3, -22, -26, 26], // Triangles
    [4, -28, -24, 24], // Losanges
    [5, -34, -4, 4], // Pentagones derrière
  ] as const) {
    await page.keyboard.press(`Digit${k}`);
    await drag(page, x, y0, x, y1);
  }
  await page.keyboard.press('Digit1');
  await outil(page, 'pinceau', 49);
  await click(page, -30, 0);
  s = await st(page);
  ok(s.placed[0]! > 0 && s.placed[0]! < 300, 'armée peinte, une partie des Cercles gardée en réserve', s.placed.join(' '));
  const [rx, ry] = await css(page, -30, 0);
  await page.mouse.dblclick(rx, ry);
  await page.waitForTimeout(120);
  s = await st(page);
  ok(s.king, 'avec « Le Roi », un double-clic couronne un Cercle');
  await page.locator('#btn-3d').click();
  await shot(page, 'ville-preparation-1280x720');

  await page.locator('#btn-combattre').click();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 20_000 });
  ok(await page.locator('#lancement').isHidden(), 'ordre verrouillé pendant le combat (MARCHE/TENIR masqués)');
  await page.locator('#btn-renforts').waitFor({ state: 'visible', timeout: 10_000 });
  const before = await st(page);
  ok(before.reserveLeft > 0, 'bouton Renforts pendant les premières secondes', `${before.reserveLeft} en réserve`);
  await page.locator('#btn-renforts').click();
  await click(page, -34, 10);
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.reserveLeft === 0, null, { timeout: 5_000 });
  await page.waitForTimeout(300);
  s = await st(page);
  ok(s.magenta >= before.magenta + before.reserveLeft * 0.9, 'renforts déployés sur le champ', `${before.magenta} -> ${s.magenta} unités magenta`);
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.battleTime > 40, null, { timeout: 90_000 });
  s = await st(page);
  ok(s.wallIntegrity < 1, 'les murs encaissent des dégâts', `intégrité ${(s.wallIntegrity * 100).toFixed(1)} %`);
  await shot(page, 'ville-combat-1280x720');
  await resultShown(page, 240_000);
  s = await st(page);
  ok(s.result.length > 0, 'résultat du niveau 10', `${s.result} · ${s.lastNotes || '-'} · +${s.lastGold ?? 0} or`);
  await shot(page, 'ville-resultat-1280x720');
  await page.close();
  await ctx.close();

  // ---------------------------------------------------------------- ?essai
  const ectx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ep = await ectx.newPage();
  watch(ep, 'essai');
  await ep.goto(`${base}?essai`);
  await ready(ep);
  s = await st(ep);
  ok(s.level === null && s.mode === 'preparation', '?essai ouvre une bataille d’essai', s.battle);
  ok(
    (await ep.locator('#palette .tuile-choix:disabled').count()) === 0 && (await ep.locator('#or').evaluate((e) => e.classList.contains('essai'))),
    'réserve d’essai (les 8 formes), sans or',
  );
  await ep.close();
  await ectx.close();

  // ---------------------------------------------------------------- non-régression : duel
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const dp = await dctx.newPage();
  watch(dp, 'duel');
  await dp.goto(`${base}?duel=cercle:60,carre:20/triangle:60,losange:10&graine=7`);
  await ready(dp);
  await dp.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 20_000 });
  s = await st(dp);
  ok(s.mode === 'duel' && s.units === 150, 'l’adresse ?duel= ouvre toujours le duel de test', `${s.units} unités`);
  await dp.close();
  await dctx.close();

  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\nParcours terminé : ${checks} contrôles réussis.`);
} finally {
  await browser.close();
}
