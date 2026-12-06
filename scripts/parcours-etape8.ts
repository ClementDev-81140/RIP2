/**
 * Parcours de l'étape 8 (finitions) dans un vrai navigateur (Playwright) : chaque mode joué de bout
 * en bout, avec les sons, les options et les succès.
 * 1. Campagne : niveau 1 gagné (armée de campagne, Roi) ; sons de bataille et de résultat joués
 *    (WebAudio, après un geste) ; succès « Premier pas », « Vive le Roi » annoncés et enregistrés sous
 *    leur propre clé ; « Arbre complet » rattrapé au chargement.
 * 2. Tactique et Rassemblement : solutions vérifiées gagnées ; succès « Tacticien », « Recruteur » ;
 *    sauvegarde de campagne identique.
 * 3. Commandement : bataille jouée jusqu'au résultat avec un ordre donné.
 * 4. Bac à sable : niveau enregistré (succès « Architecte »), bataille du niveau jouée ; sauvegarde
 *    de campagne identique.
 * 5. Bataille d'essai (?essai) et duel de test (?duel=…) jusqu'à la fin, salve et son du résultat.
 * 6. Options : volumes, muet (plus aucun son joué), qualité (résolution du canevas), particules
 *    (aucun éclat), secousses ; enregistrées et relues ; remplacements par l'adresse non enregistrés.
 * 7. Écran des succès : 21 succès, obtenus marqués, barres de progression ; console sans erreur.
 * Captures dans docs/captures/finitions-*.png.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-etape8.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { OPTIONS_STOCKAGE } from '../src/data/options.ts';
import { SKILLS } from '../src/data/skills.ts';
import { SUCCES, SUCCES_STOCKAGE } from '../src/data/succes.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { SAVE_KEY } from '../src/progress/save.ts';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface W {
  __RIP2__?: {
    ready: boolean;
    snapshots: number;
    mode: string;
    jeu: string;
    menu: boolean;
    placed: number[];
    king: boolean;
    result: string;
    phase: number;
    deaths: number;
    particles: number;
    scenario: string | null;
    level: string | null;
    commands: number;
    options: { volume: number; volumeBataille: number; volumeInterface: number; muet: boolean; qualite: string; particules: string; secousses: boolean };
    audio: { etat: string; joues: Record<string, number> };
    succes: string[];
    shake: number;
    kingFalls: number;
    canvas: [number, number];
    bacasable: { editor: boolean; levels: number; name: string };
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
const stored = (page: Page, k: string): Promise<Record<string, unknown> | null> =>
  page.evaluate((key) => {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as Record<string, unknown>) : null;
  }, k);
async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error('point hors écran');
  return p;
}
async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${outDir}/finitions-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/finitions-${name}.png`);
}
async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.waitForTimeout(400);
}
async function openModes(page: Page): Promise<void> {
  // Après un résultat : retour à la préparation d'abord (le menu n'est pas proposé en combat).
  if (await page.locator('#res-recommencer').isVisible()) {
    await page.locator('#res-recommencer').click();
    await page.waitForTimeout(300);
  }
  if (!(await page.locator('#btn-menu-principal').isVisible())) await page.locator('#btn-plus').click();
  await page.locator('#btn-menu-principal').click();
  await page.waitForTimeout(150);
}
async function chooseMode(page: Page, m: string): Promise<void> {
  await page.locator(`#menu-modes [data-jeu="${m}"]`).click();
  await page.waitForTimeout(300);
}
async function fightToEnd(page: Page, timeout = 240_000): Promise<string> {
  await page.locator('#btn-combattre').click();
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.result ?? '') !== '', null, { timeout });
  return (await st(page)).result;
}
/** Compteurs de sons (relus après quelques images : l'état exposé est rafraîchi toutes les 16 images). */
async function sounds(page: Page): Promise<Record<string, number>> {
  await page.waitForTimeout(400);
  return (await st(page)).audio.joues;
}
async function toast(page: Page, id: string): Promise<boolean> {
  try {
    // Annonce faite (l'élément garde l'identifiant du dernier succès annoncé, même une fois masqué).
    await page.waitForFunction(
      (x) => (globalThis as unknown as { document: { getElementById(i: string): { dataset: Record<string, string> } | null } }).document.getElementById('annonce-succes')?.dataset.succes === x,
      id,
      { timeout: 30_000 },
    );
    return true;
  } catch {
    return false;
  }
}
function watch(page: Page): void {
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleLines.push(`[${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => consoleLines.push(`[exception] ${e.message}`));
}

const browser = await launch();
try {
  const ctx: BrowserContext = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  ctx.setDefaultTimeout(120_000);
  const page = await ctx.newPage();
  watch(page);

  // ---------------------------------------------------------------- 1. Campagne
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  const army = new Array<number>(KIND_COUNT).fill(0);
  army[kindIndex('cercle')] = 80;
  army[kindIndex('carre')] = 40;
  army[kindIndex('triangle')] = 40;
  await page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [SAVE_KEY, save('n01', 50, army)]);
  await page.goto(`${base}?mode=campagne`);
  await ready(page);
  let s = await st(page);
  ok(s.jeu === 'campagne' && s.level === 'n01', 'Campagne : niveau 1 choisi', String(s.level));
  ok(s.audio.etat === 'aucun', 'aucun contexte audio avant le premier geste (pas d’avertissement « autoplay »)');
  ok(s.succes.includes('arbre-complet'), 'succès « Arbre complet » rattrapé au chargement (toutes les améliorations)', s.succes.join(', '));
  ok(await toast(page, 'arbre-complet'), 'annonce du succès rattrapé');
  ok((await page.locator('#btn-options').count()) === 1 && (await page.locator('#btn-succes').count()) === 1, 'boutons Options et Succès dans le bandeau');
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(300);
  s = await st(page);
  ok(sum(s.placed) === sum(army), 'armée de campagne placée', `${sum(s.placed)} unités`);
  s = await st(page);
  ok(s.audio.etat === 'running' || s.audio.etat === 'suspended', 'contexte audio créé au premier clic', s.audio.etat);
  const beforeCampaign = await savedCampaign(page);
  let res = await fightToEnd(page);
  ok(res.startsWith('VICTOIRE') && res.includes('Niveau 1'), 'Campagne : niveau 1 gagné', res);
  let snd = await sounds(page);
  ok((snd.combat ?? 0) >= 1 && (snd.choc ?? 0) >= 1 && (snd.victoire ?? 0) === 1, 'sons : début de bataille, chocs, victoire', JSON.stringify(snd));
  ok((snd.clic ?? 0) >= 1, 'son des boutons', `${snd.clic} clics`);
  s = await st(page);
  ok(s.succes.includes('premiere-victoire'), 'succès « Premier pas »', s.succes.join(', '));
  const succ = await stored(page, SUCCES_STOCKAGE.cle);
  ok(succ !== null && succ.version === 1 && (succ.ennemis as number) > 0 && (succ.batailles as number) === 1, 'succès enregistrés sous leur propre clé', `${SUCCES_STOCKAGE.cle} · ${String(succ?.ennemis)} ennemis`);
  const afterCampaign = await savedCampaign(page);
  ok(afterCampaign !== beforeCampaign && JSON.parse(afterCampaign!).niveaux.n01.victoires === 1, 'la Campagne seule écrit sa sauvegarde (niveau 1 gagné)');
  ok((s.particles > 0 || s.deaths > 0) && s.kingFalls >= 0, 'effets de bataille', `${s.deaths} morts`);
  await shot(page, 'campagne-victoire');
  const before = await savedCampaign(page);

  // Achat (son « achat ») : recrutement d'un Cercle.
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);
  const achatAvant = (await sounds(page)).achat ?? 0;
  const plus1 = page.locator('#palette .tuile[data-forme="cercle"] .tuile-achat button').first();
  if (await plus1.isVisible()) {
    await plus1.click();
    snd = await sounds(page);
    ok((snd.achat ?? 0) === achatAvant + 1, 'son d’achat au recrutement', `${snd.achat}`);
  }
  const before2 = await savedCampaign(page);

  // ---------------------------------------------------------------- 2. Tactique, Rassemblement
  await openModes(page);
  await chooseMode(page, 'tactique');
  await page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.loadSolution());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  res = await fightToEnd(page);
  ok(res.startsWith('VICTOIRE') && res.includes('Tactique 1'), 'Tactique 1 gagné', res);
  ok(await toast(page, 'tactique-1'), 'succès « Tacticien » annoncé');
  ok((await savedCampaign(page)) === before2, 'Tactique : sauvegarde de campagne identique');

  await openModes(page);
  await chooseMode(page, 'rassemblement');
  // Défi 1 : tout le budget en Triangles (son d'achat), puis la solution vérifiée.
  const achat0 = (await sounds(page)).achat ?? 0;
  await page.locator('#palette .tuile[data-forme="triangle"] .tuile-achat button').nth(2).click();
  await page.waitForTimeout(200);
  ok(((await sounds(page)).achat ?? 0) === achat0 + 1, 'Rassemblement : son d’achat (budget du défi)');
  await page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.loadSolution());
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  res = await fightToEnd(page);
  ok(res.startsWith('VICTOIRE') && res.includes('Rassemblement 1'), 'Rassemblement 1 gagné', res);
  ok(await toast(page, 'rassemblement-1'), 'succès « Recruteur » annoncé');
  ok((await savedCampaign(page)) === before2, 'Rassemblement : sauvegarde de campagne identique');
  await shot(page, 'annonce-succes');

  // ---------------------------------------------------------------- 3. Commandement
  await openModes(page);
  await chooseMode(page, 'commandement');
  await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(200);
  await page.locator('#btn-combattre').click();
  await page.waitForTimeout(400);
  await page.locator('#cmd-tenir').click();
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.result ?? '') !== '', null, { timeout: 240_000 });
  s = await st(page);
  ok(s.commands >= 1 && s.result.includes('Commandement'), 'Commandement joué jusqu’au résultat', s.result);
  ok((await savedCampaign(page)) === before2, 'Commandement : sauvegarde de campagne identique');

  // ---------------------------------------------------------------- 4. Bac à sable
  await openModes(page);
  await chooseMode(page, 'bacasable');
  await page.locator('#btn-niveaux').click();
  await page.waitForTimeout(200);
  await page.locator('#bac-nom').fill('Essai finitions');
  await page.locator('.bac-form button[type="submit"]').click();
  await page.waitForTimeout(300);
  ok(await toast(page, 'architecte'), 'succès « Architecte » au premier niveau enregistré');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  res = await fightToEnd(page);
  ok(res.includes('Bac à sable'), 'bataille du Bac à sable jouée', res);
  ok((await savedCampaign(page)) === before2, 'Bac à sable : sauvegarde de campagne identique');

  // ---------------------------------------------------------------- 6. Options
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);
  await page.locator('#btn-options').click();
  ok(await page.locator('#options').isVisible(), 'écran des options ouvert');
  await shot(page, 'options');
  const w0 = (await st(page)).canvas[0];
  await page.locator('#opt-qualite [data-valeur="basse"]').click();
  await page.waitForTimeout(400);
  const w1 = (await st(page)).canvas[0];
  ok(w1 < w0 * 0.7, 'qualité basse : résolution du canevas réduite', `${w0} → ${w1} px`);
  await page.locator('#opt-particules [data-valeur="aucune"]').click();
  await page.locator('#opt-secousses').uncheck();
  await page.locator('#opt-volume').fill('40');
  await page.locator('#opt-muet').check();
  s = await st(page);
  ok(s.options.qualite === 'basse' && s.options.particules === 'aucune' && !s.options.secousses && s.options.volume === 40 && s.options.muet, 'options appliquées', JSON.stringify(s.options));
  const opt = await stored(page, OPTIONS_STOCKAGE.cle);
  ok(opt !== null && opt.qualite === 'basse' && opt.volume === 40 && opt.muet === true, 'options enregistrées sous leur propre clé', OPTIONS_STOCKAGE.cle);
  await page.keyboard.press('Escape');
  ok(await page.locator('#options').isHidden(), 'Échap ferme les options');
  // Muet : plus aucun son ; aucune particule ; aucune secousse.
  const avant = await sounds(page);
  await page.goto(`${base}?duel=cercle:120/carre:40&graine=3`);
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 20_000 });
  await page.mouse.click(640, 360);
  s = await st(page);
  ok(s.options.qualite === 'basse' && s.options.muet, 'options relues au rechargement');
  await page.locator('[data-vitesse="4"]').click().catch(() => page.keyboard.press('Digit3'));
  let maxParticles = 0;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(250);
    s = await st(page);
    if (s.phase !== 0) break; // la salve de fin garde ses ondes (seuls les éclats disparaissent)
    maxParticles = Math.max(maxParticles, s.particles);
  }
  ok(s.deaths > 20 && maxParticles === 0, 'particules « aucune » : pas un éclat malgré les morts', `${s.deaths} morts`);
  snd = await sounds(page);
  ok(Object.values(snd).every((n) => n === 0) || Object.keys(snd).length === 0, 'muet : aucun son joué', JSON.stringify(snd));
  void avant;

  // Remplacements par l'adresse : appliqués, jamais enregistrés.
  await page.goto(`${base}?mode=campagne&qualite=haute&particules=abondantes`);
  await ready(page);
  s = await st(page);
  ok(s.options.qualite === 'haute' && s.options.particules === 'abondantes', 'adresse : ?qualite= et ?particules= appliqués');
  const opt2 = await stored(page, OPTIONS_STOCKAGE.cle);
  ok(opt2!.qualite === 'basse' && opt2!.particules === 'aucune', 'adresse : rien d’enregistré');
  await page.locator('#btn-options').click();
  await page.locator('#opt-muet').uncheck();
  await page.waitForTimeout(200);
  const opt3 = await stored(page, OPTIONS_STOCKAGE.cle);
  ok(opt3!.muet === false && opt3!.qualite === 'basse', 'changer une autre option n’enregistre pas les remplacements de l’adresse');
  await page.locator('#opt-qualite [data-valeur="haute"]').click();
  await page.locator('#opt-particules [data-valeur="normales"]').click();
  await page.locator('#opt-secousses').check();
  await page.waitForTimeout(200);
  ok((await stored(page, OPTIONS_STOCKAGE.cle))!.qualite === 'haute', 'choisie dans l’écran, la qualité est enregistrée');
  await page.keyboard.press('Escape');

  // ---------------------------------------------------------------- 7. Écran des succès
  await page.locator('#btn-succes').click();
  ok(await page.locator('#succes').isVisible(), 'écran des succès ouvert');
  const rows = await page.locator('#succes-liste .succes').count();
  const got = await page.locator('#succes-liste .succes.obtenu').count();
  s = await st(page);
  ok(rows === SUCCES.length && rows === 21, '21 succès listés', String(rows));
  ok(got === s.succes.length && got >= 5, 'succès obtenus marqués', `${got} : ${s.succes.join(', ')}`);
  ok((await page.locator('#succes-liste [data-succes="ennemis-1000"] .succes-barre').count()) === 1, 'barre de progression des succès chiffrés');
  ok(norm(await page.locator('#succes-compte').textContent()).includes(`${got} / 21`), 'compteur des succès', norm(await page.locator('#succes-compte').textContent()));
  await shot(page, 'succes');
  await page.keyboard.press('Escape');
  await page.close();

  // ---------------------------------------------------------------- 5. Bataille d'essai et duel (son, salve)
  const p2 = await ctx.newPage();
  watch(p2);
  await p2.goto(`${base}?essai`);
  await ready(p2);
  // Armée d'essai peinte au pinceau dans la zone magenta.
  const [ax, ay] = await css(p2, -32, -12);
  const [bx, by] = await css(p2, -22, 12);
  await p2.mouse.move(ax, ay);
  await p2.mouse.down();
  await p2.mouse.move(bx, by, { steps: 8 });
  await p2.mouse.up();
  await p2.waitForTimeout(300);
  ok(sum((await st(p2)).placed) > 0, 'bataille d’essai : armée peinte', `${sum((await st(p2)).placed)} unités`);
  res = await fightToEnd(p2);
  ok(res.includes('(essai)'), 'bataille d’essai jouée jusqu’au résultat', res);
  snd = await sounds(p2);
  ok((snd.victoire ?? 0) + (snd.defaite ?? 0) + (snd.egalite ?? 0) === 1, 'son du résultat (essai)', JSON.stringify(snd));
  await p2.goto(`${base}?duel=triangle:80,losange:20/cercle:150,carre:30&graine=11`);
  await p2.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 20_000 });
  await p2.mouse.click(640, 360);
  await p2.keyboard.press('Digit3');
  await p2.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.phase !== 0, null, { timeout: 240_000 });
  await p2.waitForTimeout(500);
  s = await st(p2);
  snd = await sounds(p2);
  ok(await p2.locator('#bandeau').isVisible(), 'duel joué jusqu’au bandeau de fin');
  ok((snd.victoire ?? 0) + (snd.defaite ?? 0) + (snd.egalite ?? 0) === 1 && (snd.choc ?? 0) > 0, 'duel : chocs et son du résultat', JSON.stringify(snd));
  ok(s.particles > 0, 'salve de victoire et éclats (particules normales)', `${s.particles} particules`);
  await shot(p2, 'duel-fin');
  await p2.close();

  void before;
  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\nParcours terminé : ${checks} contrôles réussis.`);
} finally {
  await browser.close();
}
