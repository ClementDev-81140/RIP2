/**
 * Parcours des retours de l'étape 4 dans un vrai navigateur (Playwright), 1280x720 :
 * 1. achats depuis les cases de forme (or en bas, +1 / +10 / Max, raisons, déblocage avec les
 *    prérequis de l'arbre, or à jour partout, ANNULER n'annule pas un achat, pas d'achat en essai) ;
 * 2. ordres par groupe avec l'outil Sélection (ATTENDRE, TRAJET tracé, TENIR, armée entière sans
 *    sélection), ANNULER, copier / coller, formations enregistrées, brouillon après rechargement,
 *    ancienne formation sans ordres, combat (ordres verrouillés, compte à rebours), retour.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/parcours-retours.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts). Sort avec le code 1 au premier
 * contrôle raté ou si la console contient une erreur ou un avertissement.
 */
import { chromium, type Browser, type Page } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface State {
  ready: boolean;
  mode: string;
  battleTime: number;
  snapshots: number;
  placed: number[];
  gold: number;
  skills: number;
  army: number[];
  result: string;
  tool: string;
}

interface Orders {
  army: string;
  groups: { g: number; ordre: string; attente: number; trajet: number[]; n: number }[];
}

interface W {
  __RIP2__?: State;
  __RIP2_TEST__?: { worldToCss(x: number, y: number): [number, number] | null; importSave(t: string): boolean; orders(): Orders };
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
const orders = (page: Page): Promise<Orders> => page.evaluate(() => (globalThis as unknown as W).__RIP2_TEST__!.orders());
const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
const plain = (t: string | null): string => (t ?? '').replace(/\s/g, '');

async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error(`point (${x}, ${y}) hors de la vue`);
  return p;
}

async function click(page: Page, x: number, y: number): Promise<void> {
  const [px, py] = await css(page, x, y);
  await page.mouse.click(px, py);
  await page.waitForTimeout(80);
}

/** Glisse le long d'une ligne brisée (points monde). */
async function dragPath(page: Page, pts: readonly (readonly [number, number])[], steps = 12): Promise<void> {
  const px: [number, number][] = [];
  for (const [x, y] of pts) px.push(await css(page, x, y));
  await page.mouse.move(px[0]![0], px[0]![1]);
  await page.mouse.down();
  for (let s = 1; s < px.length; s++) {
    const [ax, ay] = px[s - 1]!;
    const [bx, by] = px[s]!;
    for (let i = 1; i <= steps; i++) await page.mouse.move(ax + ((bx - ax) * i) / steps, ay + ((by - ay) * i) / steps);
  }
  await page.mouse.up();
  await page.waitForTimeout(100);
}

async function shot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${outDir}/retours-${name}.png` });
  console.log(`     capture ${outDir}/retours-${name}.png`);
}

async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 30_000 });
  await page.waitForTimeout(300);
}

async function setWait(page: Page, s: number): Promise<void> {
  // Curseur ATTENDRE : on règle la valeur puis on envoie les événements du navigateur (pas de DOM côté Node).
  await page.locator('#ordres-attente').fill(String(s));
  await page.locator('#ordres-attente').dispatchEvent('change');
  await page.waitForTimeout(80);
}

/** Campagne en cours : niveau 1 gagné, 5 000 or, Carrés / Triangles / Losanges débloqués, Pentagones achetables. */
const save = {
  jeu: 'RIP2',
  version: 1,
  or: 5000,
  armee: [400, 40, 50, 20, 0, 0, 0, 0],
  competences: ['circles', 'ccap1', 'squares', 'triangles', 'tcap1', 'tcap2', 'diamonds'],
  niveaux: { n01: { victoires: 1, defaites: 0, decisive: true, heroique: false, meilleurTemps: 20 } },
  niveauCourant: 'n02',
};

const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  watch(page, 'campagne');
  await page.goto(base);
  await ready(page);
  ok(await page.evaluate((t) => (globalThis as unknown as W).__RIP2_TEST__!.importSave(t), JSON.stringify(save)), 'sauvegarde de test importée');
  await page.waitForTimeout(300);
  let s = await st(page);
  const tile = (id: string) => page.locator(`#palette .tuile[data-forme="${id}"]`);

  // ================================================================ 1. barre du bas et recrutement
  ok(plain(await page.locator('#dock #or-montant').textContent()) === '5000or', 'l’or est affiché en grand dans la barre du bas', (await page.locator('#or-montant').textContent()) ?? '');
  ok((await page.locator('#haut #or').count()) === 0, 'plus d’or dans la barre du haut');
  ok(
    plain(await tile('cercle').locator('.tuile-compte').textContent()) === '0/400' &&
      plain(await tile('cercle').locator('.tuile-cap').textContent()) === 'max400' &&
      plain(await tile('cercle').locator('.tuile-prix').textContent()) === '1or',
    'case : placées / possédées, capacité, prix',
  );
  await tile('triangle').locator('.tuile-choix').click();
  const placedBefore = sum(s.placed);
  const goldBefore = s.gold;
  await tile('carre').getByRole('button', { name: '+10' }).click();
  await page.waitForTimeout(120);
  s = await st(page);
  const prixCarre = (goldBefore - s.gold) / 10;
  ok(s.army[1] === 50 && prixCarre > 0, '+10 Carrés achetés depuis leur case', `${s.army[1]} Carrés, -${goldBefore - s.gold} or`);
  ok(
    (await page.locator('#palette .tuile.actif').getAttribute('data-forme')) === 'triangle' && sum(s.placed) === placedBefore && s.tool === 'petit',
    'acheter ne change pas la forme choisie et ne peint rien',
  );
  ok(plain(await page.locator('#or-montant').textContent()) === `${s.gold}or`, 'l’or de la barre se met à jour aussitôt', `${s.gold} or`);
  const max = tile('carre').getByRole('button', { name: 'Max' });
  ok((await max.getAttribute('aria-disabled')) === 'true' && ((await max.getAttribute('title')) ?? '').includes('Capacité'), 'Max indisponible à capacité atteinte, avec la raison');
  await max.click({ force: true }); // un bouton indisponible reste touchable pour donner sa raison
  ok(((await page.locator('#message').textContent()) ?? '').includes('Capacité'), 'toucher un bouton indisponible affiche la raison');
  s = await st(page);
  ok(s.army[1] === 50, 'aucun achat au-delà de la capacité');
  // Triangles : Max = tout ce que la capacité permet (l'or suffit).
  const capTri = Number(plain(await tile('triangle').locator('.tuile-cap').textContent()).replace('max', ''));
  await tile('triangle').getByRole('button', { name: 'Max' }).click();
  await page.waitForTimeout(100);
  s = await st(page);
  ok(capTri > 50 && s.army[2] === capTri && (await tile('triangle').getByRole('button', { name: 'Max' }).getAttribute('aria-disabled')) === 'true', 'Max recrute jusqu’à la capacité', `${s.army[2]} Triangles`);

  // Déblocage depuis la barre : mêmes prérequis que l'arbre.
  ok(await tile('pentagone').evaluate((e) => e.classList.contains('verrouille')), 'Pentagones verrouillés');
  const unlock = tile('pentagone').locator('.tuile-debloquer');
  ok((await unlock.getAttribute('aria-disabled')) === 'false' && plain(await unlock.textContent()).includes('350or'), 'le prix du déblocage est affiché sur la case');
  const hexa = tile('hexagone').locator('.tuile-debloquer');
  ok((await hexa.getAttribute('aria-disabled')) === 'true' && ((await hexa.getAttribute('title')) ?? '').includes('nécessite'), 'Hexagones : prérequis de l’arbre manquant, déblocage refusé avec la raison');
  const goldUnlock = s.gold;
  await unlock.click();
  await page.waitForTimeout(150);
  s = await st(page);
  ok(s.skills === save.competences.length + 1 && s.gold === goldUnlock - 350, 'déblocage des Pentagones acheté depuis la barre', `${s.gold} or`);
  ok(!(await tile('pentagone').evaluate((e) => e.classList.contains('verrouille'))) && (await tile('pentagone').locator('.tuile-achat').isVisible()), 'la case passe en recrutement');
  await shot(page, 'achats-1280x720');
  await page.locator('#btn-ameliorations').click();
  ok(plain(await page.locator('#arbre-or').textContent()) === `${s.gold}or` && (await page.locator('.noeud[data-competence="pentagons"]').evaluate((e) => e.classList.contains('acquis'))), 'l’arbre montre le même or et le déblocage acquis');
  ok((await page.locator('#armee').count()) === 0, 'plus de colonne de recrutement dans les améliorations');
  await page.locator('[data-fermer="ameliorations"]').click();
  await page.locator('#btn-sauvegarde').click();
  ok(await page.locator('#sauvegarde').isVisible() && (await page.locator('#save-exporter').isVisible()), 'bouton SAUVEGARDE : exporter, importer, nouvelle campagne');
  await page.locator('[data-fermer="sauvegarde"]').click();

  // ANNULER n'annule pas un achat.
  await tile('triangle').locator('.tuile-choix').click();
  await click(page, -30, 0);
  s = await st(page);
  const tri = s.placed[2]!;
  const pentaBefore = s.army[4]!;
  await tile('pentagone').getByRole('button', { name: '+1', exact: true }).click();
  await page.waitForTimeout(100);
  const armyAfterBuy = (await st(page)).army.join();
  ok((await st(page)).army[4] === pentaBefore + 1, '+1 Pentagone acheté');
  await page.locator('#btn-annuler').click();
  await page.waitForTimeout(100);
  s = await st(page);
  ok(tri > 0 && s.placed[2] === 0 && s.army.join() === armyAfterBuy, 'ANNULER retire la peinture mais garde l’achat', `${tri} Triangles peints puis annulés`);

  // ================================================================ 2. ordres par groupe
  await tile('cercle').locator('.tuile-choix').click();
  await click(page, -16, -10);
  await click(page, -16, 10);
  await tile('triangle').locator('.tuile-choix').click();
  await click(page, -30, 0);
  s = await st(page);
  ok(s.placed[0]! > 60 && s.placed[2]! > 10, 'armée peinte : Cercles devant, Triangles derrière', s.placed.join(' '));
  ok(await page.locator('#ordres').isHidden(), 'pas de panneau d’ordres sans sélection');
  await page.locator('[data-outil="selection"]').click();
  await dragPath(page, [[-12.4, -14.4], [-19.6, 14.4]], 6);
  ok(await page.locator('#ordres').isVisible(), 'outil Sélection : le panneau des ordres apparaît');
  ok(((await page.locator('#ordres-titre').textContent()) ?? '').includes(`${s.placed[0]}`), 'la sélection compte les Cercles du front', (await page.locator('#ordres-titre').textContent()) ?? '');
  await setWait(page, 5);
  let o = await orders(page);
  ok(o.groups.length === 1 && o.groups[0]!.attente === 5 && o.groups[0]!.ordre === 'marche' && o.groups[0]!.n === s.placed[0], 'ATTENDRE 5 s : groupe 1 créé', JSON.stringify(o.groups[0]));
  await page.locator('#ordres-tracer').click();
  ok(await page.locator('#ordres-tracer').evaluate((e) => e.classList.contains('actif')), 'TRAJET : mode tracé');
  await dragPath(page, [[-16, 0], [-2, -24], [26, -24]]);
  o = await orders(page);
  const tr = o.groups[0]!.trajet;
  ok(tr.length === 4 && tr[0]! > -8 && tr[0]! < 4 && tr[1]! < -18 && tr[2]! > 20, 'le tracé à main levée donne 2 points de passage (coin + arrivée)', tr.map((v) => v.toFixed(1)).join(' '));
  ok(o.groups[0]!.attente === 5, 'attente et trajet combinés');
  ok(plain(await page.locator('#ordres-tracer').textContent()).includes('2pts'), 'le bouton TRAJET indique les points');
  await page.locator('#btn-annuler').click();
  await page.waitForTimeout(100);
  o = await orders(page);
  ok(o.groups.length === 1 && o.groups[0]!.trajet.length === 0 && o.groups[0]!.attente === 5, 'ANNULER retire le trajet, garde l’attente');
  await page.locator('#ordres-tracer').click();
  for (const [x, y] of [[-2, -24], [26, -24]] as const) await click(page, x, y);
  await page.keyboard.press('Escape');
  o = await orders(page);
  ok(o.groups[0]!.trajet.length === 4, 'trajet par appuis successifs (2 points)', o.groups[0]!.trajet.map((v) => v.toFixed(0)).join(' '));
  // Sans sélection : MARCHE / TENIR pour toute l'armée.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  await page.locator('#btn-tenir').click();
  o = await orders(page);
  ok(o.army === 'tenir' && o.groups[0]!.ordre === 'marche', 'sans sélection, TENIR s’applique à l’armée (le groupe garde son ordre)');
  await page.locator('#btn-marche').click();
  // Triangles en TENIR (groupe 2).
  await dragPath(page, [[-26, -6], [-34, 6]], 6);
  await page.locator('#btn-tenir').click();
  o = await orders(page);
  ok(o.groups.length === 2 && o.groups[1]!.ordre === 'tenir' && o.army === 'marche', 'avec une sélection, TENIR crée le groupe 2', JSON.stringify(o.groups.map((g) => g.ordre)));
  ok(await page.locator('#ordres-attente').isDisabled(), 'ATTENDRE indisponible pour un groupe en TENIR');
  // Copier / coller le groupe 1 : le collage garde l'ordre et décale le trajet.
  const tr1 = o.groups[0]!.trajet;
  await dragPath(page, [[-12.4, -14.4], [-19.6, 14.4]], 6);
  await page.locator('#btn-copier').click();
  await page.locator('#btn-coller').click();
  await click(page, -39, 0);
  o = await orders(page);
  const g3 = o.groups.find((g) => g.g === 2);
  ok(o.groups.length === 3 && !!g3 && g3.attente === 5 && g3.trajet.length === 4 && Math.abs(g3.trajet[0]! - tr1[0]! + 23) < 3, 'copier / coller garde l’ordre (trajet décalé)', JSON.stringify(g3));
  await page.keyboard.press('Escape');
  await shot(page, 'ordres-preparation-1280x720');

  // Formations enregistrées et ancienne formation sans ordres.
  await page.locator('#btn-formations').click();
  await page.locator('#formations-nom').fill('Ordres');
  await page.locator('#formations-form button[type="submit"]').click();
  await page.locator('[data-fermer="formations"]').click();
  await page.locator('#btn-effacer').click();
  ok((await orders(page)).groups.length === 0, 'EFFACER retire aussi les ordres');
  await page.locator('#btn-formations').click();
  await page.locator('#formations-liste .formation', { hasText: 'Ordres' }).getByRole('button', { name: 'Charger' }).click();
  o = await orders(page);
  ok(o.groups.length === 3 && o.groups.some((g) => g.ordre === 'tenir') && o.groups.filter((g) => g.trajet.length === 4).length === 2, 'une formation enregistrée garde ses ordres');

  await page.reload();
  await ready(page);
  o = await orders(page);
  ok(o.groups.length === 3, 'le brouillon garde les ordres après rechargement');
  await page.evaluate(() => {
    const key = 'rip2.formations.v1';
    const data = JSON.parse(localStorage.getItem(key) ?? '{"version":1,"formations":[]}') as { formations: unknown[] };
    data.formations.push({ nom: 'Ancienne', date: 1, motif: { cells: [0, 0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 1], width: 3, height: 2, king: -1 } });
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.locator('#btn-formations').click();
  await page.locator('#formations-liste .formation', { hasText: 'Ancienne' }).getByRole('button', { name: 'Charger' }).click();
  s = await st(page);
  o = await orders(page);
  ok(s.placed[0] === 4 && o.groups.length === 0, 'une formation enregistrée avant les ordres se charge encore', s.placed.join(' '));
  await page.locator('#btn-annuler').click();
  await page.waitForTimeout(100);
  ok((await orders(page)).groups.length === 3, 'ANNULER après chargement rend les groupes');

  // Combat : ordres verrouillés, compte à rebours.
  await page.locator('#btn-combattre').click();
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 20_000 });
  ok(((await page.locator('#ctrl-ordre').textContent()) ?? '').includes('3 groupes'), 'contrôles du combat : « MARCHE · 3 groupes »', (await page.locator('#ctrl-ordre').textContent()) ?? '');
  ok((await page.locator('#ordres').isHidden()) && (await page.locator('#dock').isHidden()), 'ordres verrouillés après COMBATTRE (panneaux masqués)');
  await page.keyboard.press('KeyM');
  ok((await orders(page)).army === 'marche', 'la touche M ne change rien pendant le combat');
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.battleTime > 1.5, null, { timeout: 20_000 });
  await shot(page, 'ordres-combat-1280x720');
  await page.locator('[data-vitesse="4"]').click();
  await page.locator('#resultat').waitFor({ state: 'visible', timeout: 240_000 });
  s = await st(page);
  ok(s.result.length > 0, 'combat terminé', s.result);
  await page.locator('#res-recommencer').click();
  await page.waitForTimeout(300);
  ok((await st(page)).mode === 'preparation' && (await orders(page)).groups.length === 3, 'Recommencer : retour à la préparation, ordres conservés');
  await page.close();
  await ctx.close();

  // ================================================================ essai et duel : pas d'achat
  const ectx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const ep = await ectx.newPage();
  watch(ep, 'essai');
  await ep.goto(`${base}?essai`);
  await ready(ep);
  ok(
    (await ep.locator('#palette .tuile-achat:visible').count()) === 0 &&
      (await ep.locator('#palette .tuile-debloquer:visible').count()) === 0 &&
      ((await ep.locator('#or-montant').textContent()) ?? '').includes('Essai'),
    'bataille d’essai : aucun bouton d’achat',
  );
  await ep.goto(`${base}?duel=cercle:30/triangle:30&graine=3`);
  await ready(ep);
  ok((await ep.locator('#dock').isHidden()) && (await ep.locator('.tuile-achat:visible').count()) === 0, 'duel : pas de barre ni d’achat');
  await ep.close();
  await ectx.close();
} finally {
  await browser.close();
}

ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
console.log(`\n${checks} contrôles réussis.`);
