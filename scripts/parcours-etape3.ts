/**
 * Parcours complet de l'étape 3 dans un vrai navigateur (Playwright) :
 * peinture -> Roi -> copier/coller/déplacer -> ANNULER/gomme -> enregistrer/charger -> COMBATTRE
 * -> vitesses/pause -> SURVOL -> résultat -> Recommencer -> 4K -> tactile -> non-régression du duel.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-etape3.ts [url] [dossier-captures]
 * Par défaut : http://localhost:4173/ et docs/captures.
 * Navigateur : Chromium de Playwright (`npx playwright install chromium`), ou un lanceur personnalisé :
 * RIP2_LANCEUR=/chemin/lanceur.mjs (module dont l'export par défaut renvoie un `Browser` Playwright).
 * Sort avec le code 1 au premier contrôle raté ou si la console contient une erreur ou un avertissement.
 */
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';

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
  units: number;
  camera: string;
  phase: number;
  battleTime: number;
  paused: boolean;
  speed: number;
  placed: number[];
  king: boolean;
  kingAt: [number, number] | null;
  enemy: number;
  tool: string;
  battle: string;
  result: string;
  snapshots: number;
}

/** Ce que la page expose pour les tests (voir src/main.ts). */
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
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);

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

async function drag(page: Page, x0: number, y0: number, x1: number, y1: number, steps = 12): Promise<void> {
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
  await page.screenshot({ path: `${outDir}/etape3-${name}.png`, timeout: 180_000 });
  console.log(`     capture ${outDir}/etape3-${name}.png`);
}

async function open(ctx: BrowserContext, label: string, query = ''): Promise<Page> {
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(base + query);
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 30_000 });
  await page.waitForTimeout(300);
  return page;
}

/** Glisser au doigt via le protocole DevTools (les évènements tactiles de Playwright ne savent que taper). */
async function touchDrag(page: Page, pts: [number, number][]): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number): Promise<unknown> =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }],
    });
  const [x0, y0] = pts[0]!;
  await send('touchStart', x0, y0);
  for (const [x, y] of pts.slice(1)) {
    await send('touchMove', x, y);
    await page.waitForTimeout(16);
  }
  const [xe, ye] = pts[pts.length - 1]!;
  await send('touchEnd', xe, ye);
  await cdp.detach();
  await page.waitForTimeout(100);
}

let browser = await launch();
try {
  // ---------------------------------------------------------------- 1280x720, souris
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  // Étape 4 : la campagne (5 Cercles au départ) est l'écran par défaut ; ce parcours peint une
  // grande armée, il passe donc par les batailles d'essai (?essai, réserve d'essai, sans or).
  const page = await open(ctx, '720p', '?essai');
  let s = await st(page);
  ok(s.mode === 'preparation', "l'écran de préparation s'ouvre par défaut", s.battle);
  ok(sum(s.placed) === 0 && s.enemy > 0, 'champ vide côté magenta, armée ennemie en place', `${s.enemy} ennemis`);
  ok(await page.locator('#palette .tuile').count() === 8, 'la palette montre les 8 formes');
  ok(!(await page.locator('#btn-ameliorations').isDisabled()), 'AMÉLIORATIONS disponible (étape 4)');
  ok(await page.locator('#btn-combattre').isDisabled(), 'COMBATTRE désactivé tant que rien n’est peint');
  await shot(page, 'preparation-vide-1280x720');

  // Peinture : un coup de pinceau de 49 unités (bloc 7x7) en Cercles.
  await outil(page, 'pinceau', 49);
  await click(page, -30, 0);
  s = await st(page);
  ok(s.placed[0] === 49, 'un clic au pinceau de taille 49 pose 7x7 = 49 Cercles', `${s.placed[0]}`);

  // Sélection, copier, coller.
  await page.keyboard.press('v');
  await drag(page, -34.5, -4.5, -25.5, 4.5);
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await page.waitForTimeout(80);
  await click(page, -30, 14);
  s = await st(page);
  ok(s.placed[0] === 98, 'copier puis coller double le bloc', `${s.placed[0]} Cercles`);

  // Déplacer la sélection (le bloc collé reste sélectionné).
  const before = await page.locator('#cpt-joueur').textContent();
  await drag(page, -30, 14, -30, 21, 8);
  s = await st(page);
  ok(s.placed[0] === 98 && (await page.locator('#cpt-joueur').textContent()) === before, 'déplacer la sélection garde l’effectif');

  // Carrés au pinceau grand, en glissant.
  await page.keyboard.press('Escape');
  await page.keyboard.press('2');
  await outil(page, 'pinceau', 64);
  await drag(page, -18, -20, -18, 20, 20);
  s = await st(page);
  ok(s.placed[1] === 50, 'glisser au pinceau (64) pose des Carrés, sans dépasser la réserve', `${s.placed[1]} / 50`);

  // Triangles, puis ANNULER (Ctrl+Z), puis à nouveau.
  await page.keyboard.press('3');
  await outil(page, 'pinceau', 49);
  await drag(page, -40, -12, -40, 12, 16);
  s = await st(page);
  const tri = s.placed[2]!;
  ok(tri > 0, 'Triangles peints', `${tri}`);
  await page.keyboard.press('Control+z');
  s = await st(page);
  ok(s.placed[2] === 0 && s.placed[1] === 50, 'ANNULER retire seulement le dernier coup de pinceau');
  await drag(page, -40, -12, -40, 12, 16);
  s = await st(page);
  ok(s.placed[2] === tri, 'le même geste repeint les mêmes Triangles', `${s.placed[2]}`);

  // Gomme de taille 1 : une unité à la fois.
  await outil(page, 'gomme', 1);
  await click(page, -40, -12); // premier coup du geste : la réserve (50) s'épuise avant la fin du trait
  s = await st(page);
  ok(s.placed[2] === tri - 1, 'la gomme retire une seule unité', `${tri} -> ${s.placed[2]}`);

  // Peindre hors zone : refusé.
  await outil(page, 'pinceau', 49);
  await page.keyboard.press('4');
  await click(page, 0, 0);
  s = await st(page);
  ok(s.placed[3] === 0, 'peindre hors de la zone magenta ne pose rien');
  await click(page, -24, -24);
  s = await st(page);
  ok(s.placed[3]! > 0, 'Losanges posés dans la zone', `${s.placed[3]}`);

  // Roi : double-clic sur un Cercle.
  await page.keyboard.press('1');
  const [kx, ky] = await css(page, -30, 0);
  await page.mouse.dblclick(kx, ky);
  await page.waitForTimeout(100);
  s = await st(page);
  ok(s.king, 'double-clic sur un Cercle : il devient le Roi');
  ok(s.placed[0] === 98, 'le double-clic ne peint rien de plus', `${s.placed[0]}`);
  const [k2x, k2y] = await css(page, -30, 21);
  await page.mouse.dblclick(k2x, k2y);
  await page.waitForTimeout(100);
  s = await st(page);
  ok(s.king && (await page.locator('#cpt-roi').textContent())!.includes('Roi'), 'un seul Roi par armée (le Roi change de Cercle)');
  ok(!(await page.locator('#btn-combattre').isDisabled()), 'COMBATTRE disponible');
  const painted = s.placed.slice();
  const kingAt = JSON.stringify(s.kingAt);
  await shot(page, 'preparation-peinte-1280x720');

  // Enregistrer, EFFACER, charger.
  await page.locator('#btn-formations').click();
  await page.locator('#formations-nom').fill('Essai parcours');
  await page.locator('#formations-form button[type="submit"]').click();
  await page.waitForTimeout(100);
  ok((await page.locator('#formations-liste .formation').count()) === 1, 'formation enregistrée dans la liste');
  await shot(page, 'formations-1280x720');
  await page.locator('[data-fermer="formations"]').click();
  await page.locator('#btn-effacer').click();
  s = await st(page);
  ok(sum(s.placed) === 0 && !s.king, 'EFFACER vide le champ');
  await page.locator('#btn-formations').click();
  await page.locator('#formations-liste .formation button', { hasText: 'Charger' }).click();
  await page.keyboard.press('Enter'); // aperçu de la formation : Entrée la pose
  await page.waitForTimeout(150);
  await page.waitForTimeout(100);
  s = await st(page);
  ok(
    s.placed.join() === painted.join() && JSON.stringify(s.kingAt) === kingAt,
    'charger la formation rend les mêmes unités et le Roi à sa place',
    s.placed.join(' '),
  );
  ok(await page.locator('#formations').isHidden(), 'le panneau se referme après le chargement');

  // Niveaux (batailles d'essai), MARCHE/TENIR.
  await page.locator('#btn-niveaux').click();
  ok((await page.locator('#niveaux-liste .niveau.essai').count()) >= 3, 'le panneau NIVEAUX propose les batailles d’essai');
  await shot(page, 'niveaux-1280x720');
  await page.locator('[data-fermer="niveaux"]').click();
  await page.locator('#btn-tenir').click();
  ok((await page.locator('#btn-tenir').getAttribute('aria-pressed')) === 'true', 'TENIR sélectionnable');
  await page.locator('#btn-marche').click();
  ok((await page.locator('#btn-marche').getAttribute('aria-pressed')) === 'true', 'retour à MARCHE');

  // COMBATTRE.
  await page.locator('#btn-combattre').click();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 20_000 });
  s = await st(page);
  ok(s.mode === 'combat', 'COMBATTRE lance le combat', `${s.units} unités`);
  ok(await page.locator('#palette').isHidden(), 'la palette disparaît pendant le combat');
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.battleTime > 4, null, { timeout: 30_000 });
  await shot(page, 'combat-1280x720');

  // Pause et vitesses.
  await page.locator('#btn-pause').click();
  await page.waitForTimeout(400);
  const t0 = (await st(page)).battleTime;
  await page.waitForTimeout(800);
  const t1 = (await st(page)).battleTime;
  ok(t1 === t0 && (await st(page)).paused, 'Pause fige la bataille', `${t0.toFixed(2)} s`);
  await page.locator('[data-vitesse="1"]').click();
  const a0 = (await st(page)).battleTime;
  await page.waitForTimeout(2000);
  const a1 = (await st(page)).battleTime;
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForTimeout(300);
  const b0 = (await st(page)).battleTime;
  await page.waitForTimeout(2000);
  const b1 = (await st(page)).battleTime;
  s = await st(page);
  ok(s.speed === 4 && !s.paused, 'x4 reprend la partie');
  ok(b1 - b0 > (a1 - a0) * 2.2, 'x4 avance nettement plus vite que x1', `${(a1 - a0).toFixed(2)} s contre ${(b1 - b0).toFixed(2)} s en 2 s réelles`);

  // SURVOL.
  await page.locator('#btn-survol').click();
  await page.waitForTimeout(1500);
  ok((await st(page)).camera === 'survol', 'caméra SURVOL active');
  await shot(page, 'survol-1280x720');

  // Résultat.
  await page.locator('#resultat').waitFor({ state: 'visible', timeout: 180_000 });
  s = await st(page);
  ok(s.phase !== 0 && s.result.length > 0, 'écran de résultat', s.result);
  await shot(page, 'resultat-1280x720');

  // Recommencer : retour à la préparation, formation conservée.
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);
  s = await st(page);
  ok(
    s.mode === 'preparation' && s.placed.join() === painted.join() && JSON.stringify(s.kingAt) === kingAt,
    'Recommencer revient à la préparation avec la formation',
  );
  await page.locator('#btn-2d').click();
  await page.locator('#btn-cadrer').click();

  // Brouillon : la formation survit au rechargement de la page.
  await page.reload();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 30_000 });
  await page.waitForTimeout(300);
  s = await st(page);
  ok(
    s.placed.join() === painted.join() && JSON.stringify(s.kingAt) === kingAt,
    'la formation en cours (Roi compris) est retrouvée après rechargement',
    `Roi en ${kingAt}`,
  );
  await page.close();
  const storage = await ctx.storageState();
  await ctx.close();

  // ---------------------------------------------------------------- 4K (même stockage, navigateur neuf)
  // Mise en page d'un écran 3840x2160 à 100 %. RIP2_ECHELLE_4K=0.5 rend la page à demi-résolution
  // (même mise en page, image 1920x1080) pour les machines sans GPU où le rendu logiciel 4K plante.
  await browser.close();
  browser = await launch();
  const scale4k = Number(process.env.RIP2_ECHELLE_4K ?? 1);
  const ctx4k = await browser.newContext({ viewport: { width: 3840, height: 2160 }, deviceScaleFactor: scale4k, storageState: storage });
  const page4k = await ctx4k.newPage();
  watch(page4k, '4K');
  await page4k.goto(`${base}?essai`);
  await page4k.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 30_000 });
  await page4k.waitForTimeout(600);
  const fs = Number(await page4k.evaluate('parseFloat(getComputedStyle(document.documentElement).fontSize)'));
  ok(fs >= 26, 'en 4K, le texte grandit avec l’écran', `${fs.toFixed(1)} px de base`);
  await shot(page4k, 'preparation-3840x2160');
  await page4k.locator('#btn-combattre').click();
  await page4k.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.battleTime > 5, null, { timeout: 60_000 });
  await shot(page4k, 'combat-3840x2160');
  await page4k.close();
  await ctx4k.close();

  // ---------------------------------------------------------------- tactile
  const tctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: false });
  const tp = await open(tctx, 'tactile', '?essai');
  await tp.locator('#palette .tuile-choix').nth(1).tap();
  const pts: [number, number][] = [];
  for (let i = 0; i <= 12; i++) pts.push(await css(tp, -20, -15 + (30 * i) / 12));
  await touchDrag(tp, pts);
  s = await st(tp);
  ok(s.placed[1]! > 0, 'au doigt : taper une tuile puis glisser peint des Carrés', `${s.placed[1]}`);
  const [cx, cy] = await css(tp, -20, 0);
  await tp.touchscreen.tap(cx, cy);
  await tp.waitForTimeout(60);
  await tp.locator('#palette .tuile-choix').nth(0).tap();
  await tp.touchscreen.tap(...(await css(tp, -34, 0)));
  await tp.waitForTimeout(300);
  const [rx, ry] = await css(tp, -34, 0);
  // Double tape envoyée depuis la page (deux appuis tactiles à 90 ms) : sans GPU, chaque événement
  // envoyé par DevTools attend une image (plus d'une seconde ici), bien au-delà du délai du double
  // clic (PREP.doubleClicMs) ; le geste lui-même est mesuré avec l'heure des événements.
  await tp.evaluate(`(async () => {
    const cv = document.querySelector('#scene');
    const tapAt = (id) => {
      const o = { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: ${rx}, clientY: ${ry}, button: 0, buttons: 1, bubbles: true };
      cv.dispatchEvent(new PointerEvent('pointerdown', o));
      cv.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 }));
    };
    tapAt(101);
    await new Promise((r) => setTimeout(r, 90));
    tapAt(102);
  })()`);
  await tp.waitForTimeout(300);
  s = await st(tp);
  ok(s.king, 'au doigt : double tape sur un Cercle couronne le Roi');
  await tp.locator('#btn-combattre').tap();
  await tp.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.mode === 'combat', null, { timeout: 10_000 });
  ok(true, 'au doigt : COMBATTRE');
  await tp.close();
  await tctx.close();

  // ---------------------------------------------------------------- non-régression : duel et démo
  const dctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const dp = await open(dctx, 'duel', '?duel=cercle:60,carre:20/triangle:60,losange:10&graine=7');
  await dp.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 20_000 });
  s = await st(dp);
  ok(s.mode === 'duel' && s.units === 150 && (await dp.locator('#duel').isVisible()), 'l’adresse ?duel= ouvre toujours le duel de test', `${s.units} unités`);
  await dp.close();
  await dctx.close();

  ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
  console.log(`\nParcours terminé : ${checks} contrôles réussis.`);
} finally {
  await browser.close();
}
