/**
 * Test Playwright de mise en page : à 390x844, 600x535, 1280x720 et 3840x2160, les blocs de
 * l'interface ne se recouvrent pas, restent dans l'écran, et aucun texte n'est coupé.
 * Écrans vérifiés : préparation de campagne (avec un groupe sélectionné : panneau des ordres
 * visible), fenêtres (améliorations, niveaux, formations, sauvegarde), menu des petits écrans,
 * combat (compteur, caméras, contrôles).
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/chevauchements.ts [url] [dossier-captures]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts). RIP2_ECHELLE_4K=0.5 rend la 4K à
 * demi-résolution (même mise en page CSS) pour les machines sans GPU. Sort avec le code 1 au
 * premier contrôle raté ou si la console contient une erreur ou un avertissement.
 */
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
const SIZES: readonly (readonly [number, number])[] = [
  [390, 844],
  [600, 535],
  [1280, 720],
  [3840, 2160],
];

interface W {
  __RIP2__?: { ready: boolean; snapshots: number; mode: string };
  __RIP2_TEST__?: { worldToCss(x: number, y: number): [number, number] | null; importSave(t: string): boolean };
}

interface Box {
  sel: string;
  x: number;
  y: number;
  w: number;
  h: number;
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

// Le code exécuté dans la page est passé en texte : la configuration TypeScript des scripts Node
// n'inclut pas les types du DOM.

/** Boîtes des sélecteurs visibles (les absents ou masqués sont ignorés). */
async function boxes(page: Page, sels: readonly string[]): Promise<Box[]> {
  return page.evaluate(`(() => {
    const out = [];
    for (const sel of ${JSON.stringify(sels)}) {
      const e = document.querySelector(sel);
      if (!e) continue;
      const r = e.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || getComputedStyle(e).visibility === 'hidden') continue;
      out.push({ sel, x: r.left, y: r.top, w: r.width, h: r.height });
    }
    return out;
  })()`);
}

/** Paires de blocs qui se recouvrent (plus d'un pixel dans les deux sens). */
function overlaps(list: readonly Box[]): string[] {
  const bad: string[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!;
      const b = list[j]!;
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 1 && oy > 1) bad.push(`${a.sel} / ${b.sel} (${ox.toFixed(0)}×${oy.toFixed(0)} px)`);
    }
  }
  return bad;
}

function outside(list: readonly Box[], w: number, h: number): string[] {
  return list.filter((b) => b.x < -1 || b.y < -1 || b.x + b.w > w + 1 || b.y + b.h > h + 1).map((b) => `${b.sel} [${b.x.toFixed(0)},${b.y.toFixed(0)} ${b.w.toFixed(0)}×${b.h.toFixed(0)}]`);
}

/**
 * Textes coupés sous les racines données : élément qui déborde de sa propre boîte (bouton,
 * étiquette…), ou texte qui sort de l'écran sans être dans une zone défilante.
 */
async function clipped(page: Page, roots: readonly string[]): Promise<string[]> {
  return page.evaluate(`(() => {
    const bad = [];
    const vw = innerWidth;
    const vh = innerHeight;
    const name = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '');
    const inScroller = (e) => {
      for (let p = e.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p);
        if (['auto', 'scroll'].includes(o.overflowX) || ['auto', 'scroll'].includes(o.overflowY)) return true;
      }
      return false;
    };
    for (const sel of ${JSON.stringify(roots)}) {
      for (const root of document.querySelectorAll(sel)) {
        for (const e of [root, ...root.querySelectorAll('*')]) {
          const r = e.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) continue;
          const cs = getComputedStyle(e);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          const text = [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent || '').trim() !== '');
          if (!text) continue;
          const t = (e.textContent || '').trim().slice(0, 30);
          if (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) bad.push(name(e) + ' « ' + t + ' » ' + e.scrollWidth + '>' + e.clientWidth);
          if (!inScroller(e) && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)) bad.push(name(e) + ' « ' + t + ' » hors de l’écran');
        }
      }
    }
    return bad;
  })()`);
}

const save = {
  jeu: 'RIP2',
  version: 1,
  or: 5000,
  armee: [400, 50, 50, 20, 0, 0, 0, 0],
  competences: ['circles', 'ccap1', 'squares', 'triangles', 'diamonds'],
  niveaux: { n01: { victoires: 1, defaites: 0, decisive: true, heroique: false, meilleurTemps: 20 } },
  niveauCourant: 'n02',
};

async function css(page: Page, x: number, y: number): Promise<[number, number]> {
  const p = await page.evaluate(([wx, wy]) => (globalThis as unknown as W).__RIP2_TEST__!.worldToCss(wx!, wy!), [x, y]);
  if (!p) throw new Error(`point (${x}, ${y}) hors de la vue`);
  return p;
}

const PREP_BLOCKS = ['#haut .haut-gauche', '#haut .haut-droite', '#cameras', '#jauge', '#ordres', '#dock'];
const DOCK_PARTS = ['#outils', '#palette', '.dock-actions', '#lancement'];
const COMBAT_BLOCKS = ['#haut .haut-gauche', '#haut .haut-droite', '#compteur', '#cameras', '#controle'];
const PANELS: readonly (readonly [string, string])[] = [
  ['#btn-ameliorations', 'ameliorations'],
  ['#btn-niveaux', 'niveaux'],
  ['#btn-formations', 'formations'],
  ['#btn-sauvegarde', 'sauvegarde'],
];

let browser = await launch();
try {
  for (const [w, h] of SIZES) {
    const label = `${w}x${h}`;
    const big = w > 2000;
    if (big) {
      // Navigateur neuf pour la 4K (rendu logiciel lourd).
      await browser.close();
      browser = await launch();
    }
    const scale = big ? Number(process.env.RIP2_ECHELLE_4K ?? 1) : 1;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') consoleLines.push(`[${label}] [${m.type()}] ${m.text()}`);
    });
    page.on('pageerror', (e) => consoleLines.push(`[${label}] [exception] ${e.message}`));
    await page.goto(`${base}?mode=campagne`);
    await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__?.ready === true, null, { timeout: 60_000 });
    await page.evaluate((t) => (globalThis as unknown as W).__RIP2_TEST__!.importSave(t), JSON.stringify(save));
    await page.waitForTimeout(300);

    // Préparation : un groupe sélectionné (panneau des ordres visible).
    await page.locator('#palette .tuile[data-forme="cercle"] .tuile-choix').click();
    const [ax, ay] = await css(page, -16, 0);
    await page.mouse.click(ax, ay);
    await outil(page, 'ordres');
    const [sx, sy] = await css(page, -12.4, -4.4);
    const [ex, ey] = await css(page, -19.6, 4.4);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move((sx + ex) / 2, (sy + ey) / 2, { steps: 4 });
    await page.mouse.move(ex, ey, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    ok(await page.locator('#ordres').isVisible(), `${label} · préparation : panneau des ordres affiché`);
    let b = await boxes(page, PREP_BLOCKS);
    ok(b.length === PREP_BLOCKS.length, `${label} · préparation : les ${PREP_BLOCKS.length} blocs sont visibles`, b.map((x) => x.sel).join(' '));
    let bad = overlaps(b);
    ok(bad.length === 0, `${label} · préparation : aucun chevauchement entre haut, caméras, jauge, ordres et bandeau`, bad.join(' ; '));
    bad = outside(b, w, h);
    ok(bad.length === 0, `${label} · préparation : tous les blocs dans l’écran`, bad.join(' ; '));
    const parts = await boxes(page, DOCK_PARTS);
    bad = overlaps(parts);
    ok(parts.length === DOCK_PARTS.length && bad.length === 0, `${label} · bandeau : outils, formes, actions et COMBATTRE séparés`, bad.join(' ; '));
    const lanc = parts.find((p) => p.sel === '#lancement')!;
    ok(lanc.x >= -1 && lanc.x + lanc.w <= w + 1, `${label} · COMBATTRE toujours visible (hors zone défilante)`);
    const scroll = await page.evaluate<{ sw: number; cw: number; ox: string }>(
      `(() => { const e = document.getElementById('dock-defile'); return { sw: e.scrollWidth, cw: e.clientWidth, ox: getComputedStyle(e).overflowX }; })()`,
    );
    ok(scroll.sw <= scroll.cw + 1 || scroll.ox === 'auto', `${label} · bandeau entier, ou défilant s’il est plus large que l’écran`, `${scroll.sw} / ${scroll.cw} px, ${scroll.ox}`);
    const jauge = await page.evaluate<{ w: number; t: string }>(
      `(() => { const e = document.getElementById('jauge-texte'); return { w: e.getBoundingClientRect().width, t: e.textContent }; })()`,
    );
    ok(jauge.w > 0 && jauge.t.includes('HÉROÏQUE'), `${label} · texte de la jauge HÉROÏQUE affiché`, `« ${jauge.t} », ${Math.round(jauge.w)} px`);
    bad = await clipped(page, ['#haut', '#bas']);
    ok(bad.length === 0, `${label} · préparation : aucun texte coupé`, bad.slice(0, 6).join(' ; '));
    await page.screenshot({ path: `${outDir}/retours-${label}-preparation.png`, timeout: 180_000 });
    console.log(`     capture ${outDir}/retours-${label}-preparation.png`);

    // Petits écrans : boutons secondaires repliés dans un menu.
    if (await page.locator('#btn-plus').isVisible()) {
      ok(await page.locator('#btn-cadrer').isHidden(), `${label} · boutons secondaires repliés dans « Menu »`);
      await page.locator('#btn-plus').click();
      const menu = await boxes(page, ['#secondaires']);
      bad = [...outside(menu, w, h), ...(await clipped(page, ['#secondaires']))];
      ok(menu.length === 1 && bad.length === 0 && (await page.locator('#btn-duel').isVisible()), `${label} · le menu s’ouvre dans l’écran (Cadrer, Infos, Duel)`, bad.join(' ; '));
      await page.locator('#btn-plus').click();
      ok(await page.locator('#btn-duel').isHidden(), `${label} · le menu se referme`);
    } else {
      ok((await page.locator('#btn-cadrer').isVisible()) && (await page.locator('#btn-duel').isVisible()), `${label} · grand écran : boutons secondaires visibles`);
    }

    // Fenêtres : dans l'écran, sans texte coupé.
    await page.keyboard.press('Escape');
    for (const [btn, id] of PANELS) {
      await page.locator(btn).scrollIntoViewIfNeeded();
      await page.locator(btn).click();
      await page.waitForTimeout(150);
      const pb = await boxes(page, [`#${id}`]);
      bad = [...outside(pb, w, h), ...(await clipped(page, [`#${id} .titre-ligne`]))];
      ok(pb.length === 1 && bad.length === 0, `${label} · fenêtre ${id} dans l’écran`, bad.join(' ; '));
      await page.locator(`[data-fermer="${id}"]`).click();
    }

    // Combat.
    await page.locator('#btn-combattre').click();
    await page.waitForFunction(() => (globalThis as unknown as W).__RIP2__!.snapshots > 5, null, { timeout: 60_000 });
    await page.waitForTimeout(400);
    b = await boxes(page, COMBAT_BLOCKS);
    ok(b.length === COMBAT_BLOCKS.length, `${label} · combat : les ${COMBAT_BLOCKS.length} blocs sont visibles`, b.map((x) => x.sel).join(' '));
    bad = overlaps(b);
    ok(bad.length === 0, `${label} · combat : aucun chevauchement (haut, compteur, caméras, contrôles)`, bad.join(' ; '));
    bad = outside(b, w, h);
    ok(bad.length === 0, `${label} · combat : tous les blocs dans l’écran`, bad.join(' ; '));
    bad = await clipped(page, ['#haut', '#bas', '#controle']);
    ok(bad.length === 0, `${label} · combat : aucun texte coupé`, bad.slice(0, 6).join(' ; '));
    await page.screenshot({ path: `${outDir}/retours-${label}-combat.png`, timeout: 180_000 });
    console.log(`     capture ${outDir}/retours-${label}-combat.png`);
    await page.close();
    await ctx.close();
  }
} finally {
  await browser.close();
}

ok(consoleLines.length === 0, 'console sans erreur ni avertissement', consoleLines.join(' | '));
console.log(`\n${checks} contrôles réussis.`);
