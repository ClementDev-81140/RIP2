/**
 * Recrée les captures des étapes 1 et 2 (grande bataille, banc d'essai, duels, Roi) avec le jeu
 * actuel, après l'inversion des couleurs (docs/RETOURS_COULEURS.md). Mêmes noms de fichiers.
 *
 * Usage : npm run build && npm run preview, puis
 *   node scripts/captures-etapes12.ts [url] [dossier]
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { chromium, type Browser, type Page } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4173/';
const outDir = process.argv[3] ?? 'docs/captures';

interface W {
  __RIP2__?: { snapshots: number; phase: number };
}
interface Vue {
  nom: string;
  adresse: string;
  /** Instantanés reçus avant la capture, ou 'fin' pour attendre l'issue. */
  attendre: number | 'fin';
  camera3d?: boolean;
  zoom?: boolean;
}

const VUES: Vue[] = [
  { nom: 'etape1-2d', adresse: '?demo', attendre: 60 },
  { nom: 'etape1-3d', adresse: '?demo', attendre: 60, camera3d: true },
  { nom: 'etape1-2d-zoom', adresse: '?demo', attendre: 150, zoom: true },
  { nom: 'etape1-banc-30000', adresse: '?bench=30000', attendre: 40 },
  { nom: 'etape2-banc-30000-3d', adresse: '?bench=30000&camera=3d', attendre: 40 },
  { nom: 'etape2-grande-bataille', adresse: '?demo&graine=3', attendre: 400 },
  { nom: 'etape2-duel-tirs', adresse: '?duel=triangle:100/carre:100&ordres=tenir,marche&graine=42', attendre: 150 },
  { nom: 'etape2-duel-victoire', adresse: '?duel=triangle:100/carre:100&ordres=tenir,marche&graine=42', attendre: 'fin' },
  { nom: 'etape2-lourds', adresse: '?duel=pentagone:2,hexagone:3/cercle:600,carre:300&ordres=marche,marche&graine=42', attendre: 450 },
  { nom: 'etape2-roi', adresse: '?duel=cercle:300/cercle:300&ordres=marche,tenir&roi=1,0&graine=42', attendre: 90 },
  { nom: 'etape2-roi-combat', adresse: '?duel=cercle:300/cercle:300&ordres=marche,tenir&roi=1,0&graine=42', attendre: 330 },
];

async function launch(): Promise<Browser> {
  const custom = process.env.RIP2_LANCEUR;
  if (custom) return ((await import(custom)) as { default: () => Promise<Browser> }).default();
  return chromium.launch();
}

const errors: string[] = [];
const browser = await launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  ctx.setDefaultTimeout(240_000);
  for (const v of VUES) {
    const page: Page = await ctx.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`${v.nom} : ${m.text()}`);
    });
    page.on('pageerror', (e) => errors.push(`${v.nom} : ${e.message}`));
    await page.goto(`${base}${v.adresse}`);
    await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.snapshots ?? 0) > 2, null, { timeout: 60_000 });
    if (v.camera3d) await page.getByRole('button', { name: '3D', exact: true }).first().click();
    if (v.attendre === 'fin') await page.waitForFunction(() => ((globalThis as unknown as W).__RIP2__?.phase ?? 0) !== 0, null, { timeout: 240_000 });
    else await page.waitForFunction((n) => ((globalThis as unknown as W).__RIP2__?.snapshots ?? 0) > n, v.attendre, { timeout: 240_000 });
    if (v.zoom) {
      await page.mouse.move(640, 360);
      for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240);
    }
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${outDir}/${v.nom}.png`, timeout: 180_000 });
    console.log(`capture ${outDir}/${v.nom}.png`);
    await page.close();
  }
  console.log(errors.length === 0 ? 'console sans erreur' : `ERREURS : ${errors.join(' | ')}`);
  if (errors.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
}
