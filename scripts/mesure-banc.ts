/**
 * Banc d'essai du navigateur, lancé par Playwright : ouvre ?bench=N pour chaque taille demandée et
 * affiche le résultat (images/s, temps d'image, simulation par tick).
 * Usage : npm run build && npm run preview, puis
 *   node scripts/mesure-banc.ts [url] [tailles…]      (défaut : 5000 30000)
 * Options d'affichage passées dans l'adresse : RIP2_BANC_PARAMS="qualite=basse&particules=aucune".
 * Lanceur personnalisé : RIP2_LANCEUR (voir parcours-etape3.ts).
 */
import { chromium, type Browser } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:4173/';
const sizes = process.argv.slice(3).filter((s) => /^(\d+|n\d\d)$/.test(s));
if (sizes.length === 0) sizes.push('5000', '30000');
const extra = process.env.RIP2_BANC_PARAMS ? `&${process.env.RIP2_BANC_PARAMS}` : '';

async function launch(): Promise<Browser> {
  const custom = process.env.RIP2_LANCEUR;
  if (custom) return ((await import(custom)) as { default: () => Promise<Browser> }).default();
  return chromium.launch();
}

const browser = await launch();
try {
  for (const n of sizes) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}?bench=${n}${extra}`);
    await page.waitForFunction(() => (globalThis as { __RIP2_BENCH__?: unknown }).__RIP2_BENCH__ !== undefined, null, { timeout: 300_000 });
    const r = (await page.evaluate(() => (globalThis as { __RIP2_BENCH__?: unknown }).__RIP2_BENCH__)) as Record<string, number | string>;
    console.log(
      `?bench=${n}${extra} : ${r.imagesParSeconde} images/s · image médiane ${r.imageMedianeMs} ms · 95e centile ${r.image95eCentileMs} ms · ` +
        `simulation ${r.simulationMsParTick} ms/tick · ${r.ticksParSeconde} ticks/s · ${r.unites} unités · GPU ${r.gpu}`,
    );
    if (errors.length > 0) console.log(`  erreurs : ${errors.join(' | ')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
}
