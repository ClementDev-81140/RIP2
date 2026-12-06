/**
 * Parcours de l'inversion des couleurs (docs/RETOURS_COULEURS.md).
 *
 *   node scripts/parcours-couleurs.ts vider <url> <fichier.json>
 *     Sur l'ANCIEN build : une bataille de campagne, le Bac à sable, puis tout le stockage
 *     « rip2.* » est recopié dans le fichier (sauvegarde, succès, brouillons…).
 *   node scripts/parcours-couleurs.ts verifier <url> <fichier.json>
 *     Sur le NOUVEAU build : recharge ce stockage (anciennes sauvegardes, sans couleur), vérifie
 *     qu'il se charge sans perte, que les couleurs affichées suivent les données (joueur magenta,
 *     ennemi cyan, interface cyan) et que la console reste sans erreur.
 *
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, type Browser, type Page } from '@playwright/test';
import { CAMPAIGN } from '../src/data/campaign.ts';
import { UI_COLORS, contrastRatio, hexToRgbList } from '../src/data/colors.ts';
import { SKILLS } from '../src/data/skills.ts';
import { KIND_COUNT, kindIndex } from '../src/data/units.ts';
import { SAVE_KEY } from '../src/progress/save.ts';

const [cmd = 'verifier', base = 'http://localhost:4173/', file = '/tmp/stockage-avant.json'] = process.argv.slice(2);

interface W {
  __RIP2__?: { ready: boolean; result: string; phase: number; snapshots: number };
}

async function launch(): Promise<Browser> {
  const custom = process.env.RIP2_LANCEUR;
  if (custom) return ((await import(custom)) as { default: () => Promise<Browser> }).default();
  return chromium.launch();
}

const errors: string[] = [];
let fails = 0;
let passes = 0;
function ok(cond: boolean, label: string, detail = ''): void {
  if (cond) passes++;
  else fails++;
  console.log(`${cond ? 'OK ' : 'NON'} ${label}${detail ? ` (${detail})` : ''}`);
}
async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
  await page.waitForTimeout(400);
}
async function dump(page: Page): Promise<Record<string, string>> {
  return page.evaluate(() => {
    const out: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith('rip2')) out[k] = localStorage.getItem(k)!;
    }
    return out;
  });
}
/** Couleur calculée d'une propriété CSS du premier élément trouvé. */
async function color(page: Page, sel: string, prop: string): Promise<string> {
  type G = { getComputedStyle(e: unknown): { getPropertyValue(p: string): string } };
  return page.locator(sel).first().evaluate((e, p) => (globalThis as unknown as G).getComputedStyle(e).getPropertyValue(p).trim(), prop);
}
async function battle(page: Page): Promise<void> {
  // Brouillon restauré : l'armée peut déjà être toute placée (TOUT PLACER désactivé).
  if (await page.locator('#btn-tout-placer').isEnabled()) await page.locator('#btn-tout-placer').click();
  await page.waitForTimeout(200);
  await page.locator('#btn-combattre').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.snapshots ?? 0) > 10, null, { timeout: 60_000 });
  await page.locator('[data-vitesse="4"]').click();
  await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.result ?? '') !== '', null, { timeout: 240_000 });
  await page.waitForTimeout(300);
}

// Couleurs attendues, tirées des données : joueur (magenta), ennemi (cyan), interface (= joueur).
const rgb = (hex: string): string => `rgb(${hexToRgbList(hex)})`;
const MAGENTA = rgb(UI_COLORS.joueur);
const CYAN = rgb(UI_COLORS.ennemi);
const ACCENT = rgb(UI_COLORS.accent);
const CLAIR = rgb('#EEF3F8'); // --texte-fort : bordure de la forme choisie
/** « rgb(r, g, b) » → « #RRGGBB » (pour contrastRatio). */
const hex = (c: string): string =>
  '#' + (c.match(/\d+/g) ?? []).slice(0, 3).map((v) => Number(v).toString(16).padStart(2, '0')).join('');

// Sauvegarde de départ au format v1 (aucune couleur stockée), niveau 4 débloqué.
const army = new Array<number>(KIND_COUNT).fill(0);
army[kindIndex('cercle')] = 120;
army[kindIndex('carre')] = 40;
army[kindIndex('triangle')] = 60;
const n = CAMPAIGN.findIndex((l) => l.id === 'n04');
const startSave = JSON.stringify({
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

  if (cmd === 'vider') {
    await page.evaluate(([k, v]) => {
      localStorage.clear();
      localStorage.setItem(k!, v!);
    }, [SAVE_KEY, startSave]);
    await page.goto(`${base}?mode=campagne`);
    await ready(page);
    await battle(page);
    await page.locator('#res-recommencer').click();
    await page.waitForTimeout(300);
    await page.goto(`${base}?mode=bacasable`);
    await ready(page);
    await page.waitForTimeout(1500);
    const store = await dump(page);
    writeFileSync(file, JSON.stringify(store, null, 1));
    console.log(`stockage recopié : ${Object.keys(store).join(', ')} -> ${file}`);
  } else {
    const before = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
    await page.evaluate((s) => {
      localStorage.clear();
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    }, before);

    // 1. Anciennes sauvegardes : chargées telles quelles.
    await page.goto(`${base}?mode=campagne`);
    await ready(page);
    const after = await dump(page);
    const s0 = JSON.parse(before[SAVE_KEY]!) as { or: number; niveaux: Record<string, unknown>; competences: string[]; armee: number[] };
    const s1 = JSON.parse(after[SAVE_KEY] ?? '{}') as typeof s0;
    ok(s1.or === s0.or && Object.keys(s1.niveaux).length === Object.keys(s0.niveaux).length, 'ancienne sauvegarde chargée sans perte (or, niveaux)', `${s1.or} or, ${Object.keys(s1.niveaux).length} niveaux`);
    ok(JSON.stringify(s1.competences) === JSON.stringify(s0.competences) && JSON.stringify(s1.armee) === JSON.stringify(s0.armee), 'compétences et armée conservées');
    ok(Object.keys(before).every((k) => k in after), 'toutes les clés de l’ancien stockage sont encore là', Object.keys(before).join(', '));
    ok(!Object.values(before).some((v) => /cyan|magenta/i.test(v)), 'l’ancien stockage ne contient aucune couleur');
    const gold = (await page.locator('#or').textContent().catch(() => '')) ?? '';
    ok(gold.replace(/\s/g, '').includes(String(s0.or)), 'or affiché = or de la sauvegarde', gold.trim());

    // 2. Préparation : couleurs du joueur (magenta) et de l'interface (cyan).
    ok((await color(page, 'html', '--joueur')).toLowerCase() === UI_COLORS.joueur.toLowerCase(), 'variable --joueur posée depuis les données');
    const fondC = await color(page, '#btn-combattre', 'background-color');
    const texteC = await color(page, '#btn-combattre', 'color');
    ok(fondC === ACCENT && ACCENT === MAGENTA, 'COMBATTRE : interface magenta (comme le joueur)', fondC);
    const ratio = contrastRatio(hex(texteC), hex(fondC));
    ok(ratio >= 4.5, 'COMBATTRE : contraste du texte WCAG AA', `${ratio.toFixed(2)}:1`);
    // Tuile disponible (une tuile épuisée, toute placée, est grisée exprès) : classe retirée le temps de la mesure.
    const tile = page.locator('#palette .tuile:not(.verrouille)').first();
    const tileStroke = await tile.evaluate((e) => {
      const was = e.classList.contains('epuise');
      e.classList.remove('epuise');
      const icon = e.querySelector('.icone-forme')!;
      const v = (globalThis as unknown as { getComputedStyle(x: unknown): { stroke: string } }).getComputedStyle(icon).stroke;
      if (was) e.classList.add('epuise');
      return v;
    });
    ok(tileStroke === MAGENTA, 'icône des tuiles disponibles : magenta (armée du joueur)', tileStroke);
    const bordT = await color(page, '.tuile.actif', 'border-color');
    const ombreT = await color(page, '.tuile.actif', 'box-shadow');
    ok(bordT === CLAIR && ombreT.includes(ACCENT), 'tuile choisie : bordure claire contre l’icône magenta, anneau magenta', `${bordT} · ${ombreT.slice(0, 40)}`);
    ok((await color(page, '.titre', 'color')) === ACCENT || (await page.locator('.titre').count()) === 0, 'titres de panneau : magenta');
    // Focus clavier : contour magenta.
    await page.locator('#btn-combattre').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const focus = await page.evaluate(() => {
      const e = (globalThis as unknown as { document: { activeElement: unknown } }).document.activeElement;
      const g = globalThis as unknown as { getComputedStyle(x: unknown): { outlineColor: string; outlineStyle: string } };
      const st = g.getComputedStyle(e);
      return `${st.outlineStyle} ${st.outlineColor}`;
    });
    ok(focus.includes('solid') && focus.includes(ACCENT), 'focus clavier : contour magenta', focus);
    // Survol d'un bouton : bordure magenta.
    await page.locator('#btn-ameliorations').hover();
    await page.waitForTimeout(150);
    const survol = await color(page, '#btn-ameliorations', 'border-color');
    ok(survol.startsWith(`rgba(${hexToRgbList(UI_COLORS.accent)}`), 'survol : bordure magenta', survol);
    await page.mouse.move(5, 400);
    ok((await color(page, '#cpt-barre-joueur', 'background-color')) === MAGENTA, 'mini-barre du joueur : magenta');
    ok((await color(page, '#cpt-barre-ennemi', 'background-color')) === CYAN, 'mini-barre de l’ennemi : cyan');

    // 3. Combat et résultat : textes et couleurs inversés.
    await battle(page);
    const cpt = (await page.locator('#cpt-joueur').textContent()) ?? '';
    ok(cpt.startsWith('Magenta'), 'compteur du joueur : « Magenta : … »', cpt);
    ok(((await page.locator('#cpt-ennemi').textContent()) ?? '').startsWith('Cyan'), 'compteur de l’ennemi : « Cyan : … »');
    ok((await color(page, '#cpt-joueur', 'color')) === MAGENTA, 'compteur du joueur en magenta');
    const res = await page.evaluate(() => (globalThis as unknown as W).__RIP2__!.phase);
    const title = page.locator('.resultat-titre');
    const cls = (await title.getAttribute('class')) ?? '';
    const tc = await color(page, '.resultat-titre', 'color');
    ok(res === 1 ? cls.includes('joueur') && tc === MAGENTA : res === 2 ? cls.includes('ennemi') && tc === CYAN : true, 'titre du résultat dans la couleur du vainqueur', `phase ${res}, ${cls}, ${tc}`);
    const surv = (await page.locator('#resultat').textContent()) ?? '';
    ok(/\d+ magenta · \d+ cyan/.test(surv), 'survivants : « N magenta · N cyan »');
    await page.locator('#res-recommencer').click();
    await page.waitForTimeout(300);

    // 4. Bac à sable : outils et pinceau de l'armée ennemie en cyan.
    await page.goto(`${base}?mode=bacasable`);
    await ready(page);
    await page.locator('#btn-editeur').click();
    await page.waitForTimeout(300);
    const outils = (await page.locator('#ed-outils').textContent()) ?? '';
    ok(outils.includes('Zone magenta') && outils.includes('Zone cyan') && outils.includes('Pinceau cyan'), 'outils : zone magenta (joueur), zone cyan et pinceau cyan (ennemi)');
    ok((await color(page, '.ed-forme .icone-forme', 'fill')) === CYAN, 'formes du pinceau ennemi : cyan');
    const bordF = await color(page, '.ed-forme.actif', 'border-color');
    const ombreF = await color(page, '.ed-forme.actif', 'box-shadow');
    ok(bordF === CLAIR && ombreF.includes(ACCENT) && bordF !== CYAN, 'forme choisie du pinceau ennemi : icône cyan, bordure claire, anneau magenta', `${bordF} · ${ombreF}`);
    // Outil « Zone cyan » (ennemie) ≠ interface : l'aperçu de l'éditeur reste cyan, l'interface magenta.
    ok(CYAN !== ACCENT, 'zone et pinceau de l’ennemi (cyan) distincts de l’interface (magenta)');
    ok(((await page.locator('#atouts-joueur-tout').textContent()) ?? '').includes('magenta'), 'atouts : « Tout magenta » pour le joueur');
    const store = await dump(page);
    ok(Object.keys(before).every((k) => k in store), 'stockage intact après le Bac à sable');

    // 5. Options, succès et menu principal : interface magenta.
    await page.goto(`${base}?mode=campagne`);
    await ready(page);
    await page.locator('#btn-options').click();
    await page.waitForTimeout(200);
    ok((await color(page, '#options-titre', 'color')) === ACCENT, 'options : titre magenta');
    ok((await color(page, '#opt-volume', 'accent-color')) === ACCENT, 'options : curseurs magenta');
    await page.keyboard.press('Escape');
    await page.locator('#btn-succes').click();
    await page.waitForTimeout(200);
    ok((await color(page, '#succes .titre', 'color')) === ACCENT, 'succès : titre magenta');
    if ((await page.locator('.succes-barre > span').count()) > 0) ok((await color(page, '.succes-barre > span', 'background-color')) === ACCENT, 'succès : jauges magenta');
    await page.keyboard.press('Escape');
    await page.locator('#btn-menu-principal').click();
    await page.waitForTimeout(300);
    ok((await color(page, '#menu-titre', 'color')) === ACCENT, 'menu principal : titre magenta');
    const nom = page.locator('.menu-mode.actif .menu-mode-nom');
    const cn = await color(page, '.menu-mode.actif .menu-mode-nom', 'color');
    const fn = await nom.evaluate((e) => {
      const g = globalThis as unknown as { getComputedStyle(x: unknown): { backgroundColor: string } };
      return g.getComputedStyle((e as unknown as { parentElement: unknown }).parentElement).backgroundColor;
    });
    const rn = contrastRatio(hex(cn), hex(fn));
    ok(cn === rgb(UI_COLORS.accentClair) && rn >= 4.5, 'menu principal : mode choisi en magenta clair, contraste AA', `${cn} sur ${fn} : ${rn.toFixed(2)}:1`);
  }
  ok(errors.length === 0, 'console sans erreur', errors.join(' | '));
  console.log(`${passes} OK, ${fails} NON`);
  if (fails > 0) process.exitCode = 1;
} finally {
  await browser.close();
}
