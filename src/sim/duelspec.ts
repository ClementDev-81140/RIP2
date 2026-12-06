// Description textuelle d'une armée de duel, partagée par l'adresse (?duel=) et `npm run sim`.
// Format : « triangle:100,carre:20 » (noms des formes de src/data/units.ts).
// Adresse : ?duel=<armée magenta>/<armée cyan>&ordres=marche,tenir&roi=1,0&graine=42
import type { DuelArmy } from '../data/battle.ts';
import { ORDER_IDS, type OrderId } from '../data/combat.ts';
import { UNITS, type ShapeId } from '../data/units.ts';

const IDS = new Set<string>(UNITS.map((u) => u.id));

export function parseArmySpec(spec: string): Partial<Record<ShapeId, number>> {
  const out: Partial<Record<ShapeId, number>> = {};
  for (const part of spec.split(',')) {
    const p = part.trim();
    if (!p) continue;
    const [name, num] = p.split(':');
    const id = (name ?? '').trim();
    if (!IDS.has(id)) throw new Error(`Forme inconnue : « ${id} » (attendu : ${[...IDS].join(', ')})`);
    const n = Math.floor(Number(num));
    if (!Number.isFinite(n) || n < 0) throw new Error(`Nombre invalide pour ${id} : « ${num ?? ''} »`);
    out[id as ShapeId] = (out[id as ShapeId] ?? 0) + n;
  }
  return out;
}

export function formatArmySpec(units: Readonly<Partial<Record<ShapeId, number>>>): string {
  return UNITS.filter((u) => (units[u.id] ?? 0) > 0)
    .map((u) => `${u.id}:${units[u.id]}`)
    .join(',');
}

export function parseOrder(s: string | undefined): OrderId {
  const o = (s ?? 'marche').trim().toLowerCase();
  if (!(ORDER_IDS as readonly string[]).includes(o)) throw new Error(`Ordre inconnu : « ${o} » (marche ou tenir)`);
  return o as OrderId;
}

export interface DuelSpec {
  readonly armies: readonly [DuelArmy, DuelArmy];
  readonly seed: number | null;
}

/** Lit ?duel=…&ordres=…&roi=…&graine=… ; renvoie null si absent, lève une erreur si invalide. */
export function parseDuelQuery(search: string): DuelSpec | null {
  const q = new URLSearchParams(search);
  const duel = q.get('duel');
  if (duel === null) return null;
  const [a, b] = duel.split('/');
  if (a === undefined || b === undefined) throw new Error('?duel= attend deux armées séparées par « / »');
  const orders = (q.get('ordres') ?? 'marche,marche').split(',');
  const kings = (q.get('roi') ?? '0,0').split(',');
  const seedRaw = q.get('graine');
  const seed = seedRaw === null ? null : Math.floor(Number(seedRaw));
  return {
    armies: [
      { units: parseArmySpec(a), ordre: parseOrder(orders[0]), roi: kings[0] === '1' },
      { units: parseArmySpec(b), ordre: parseOrder(orders[1]), roi: kings[1] === '1' },
    ],
    seed: seed !== null && Number.isFinite(seed) ? seed : null,
  };
}

export function formatDuelQuery(armies: readonly [DuelArmy, DuelArmy], seed: number): string {
  const q = new URLSearchParams();
  q.set('duel', `${formatArmySpec(armies[0].units)}/${formatArmySpec(armies[1].units)}`);
  q.set('ordres', `${armies[0].ordre},${armies[1].ordre}`);
  q.set('roi', `${armies[0].roi ? 1 : 0},${armies[1].roi ? 1 : 0}`);
  q.set('graine', String(seed));
  return `?${q.toString().replace(/%2C/g, ',').replace(/%3A/g, ':').replace(/%2F/g, '/')}`;
}
