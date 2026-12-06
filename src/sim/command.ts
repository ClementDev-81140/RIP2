// Mode Commandement : ordres en temps réel et pouvoirs de l'armée magenta.
// Les commandes arrivent du thread principal à n'importe quel moment ; le moteur les applique au début
// du tick suivant (SimEngine.step), toujours dans l'ordre d'arrivée, et les note avec leur tick :
// rejouer le même journal sur la même bataille redonne exactement le même résultat.
import { SIM } from '../data/battle.ts';
import { ORDER_MARCHE, ORDER_TENIR, PROJECTILES, PROJ_FLECHE } from '../data/combat.ts';
import { TEAM_PLAYER } from '../data/colors.ts';
import { CIBLE_ARMEE, CIBLE_FORME, COMMANDEMENT, POUVOIRS_IDS, type PouvoirId, cibleSlot } from '../data/commandement.ts';
import { kindIndex } from '../data/units.ts';
import type { EventBuffer } from './events.ts';
import type { Projectiles } from './projectiles.ts';
import type { Rng } from './rng.ts';
import type { Walls } from './walls.ts';
import { NO_PATH, PATH_POINTS, type World } from './world.ts';

/** Une commande du joueur (objet simple, transmissible au worker). */
export type Command =
  /** CHARGER (marche sur l'ennemi) ou TENIR (garde la place actuelle) pour la cible. */
  | { readonly type: 'ordre'; readonly cible: number; readonly ordre: 'charger' | 'tenir' }
  /** ALLER ICI : la cible marche jusqu'au point (en gardant sa forme), puis y tient. */
  | { readonly type: 'aller'; readonly cible: number; readonly x: number; readonly y: number }
  /** Pouvoir lancé sur la zone centrée en (x, y), payé en points de Bataille. */
  | { readonly type: 'pouvoir'; readonly pouvoir: PouvoirId; readonly x: number; readonly y: number };

/** Commande appliquée, avec son tick (journal de la bataille). */
export interface CommandRecord {
  readonly tick: number;
  readonly command: Command;
}

/** Ce dont les commandes ont besoin dans le moteur. */
export interface CommandContext {
  readonly world: World;
  readonly projectiles: Projectiles;
  readonly events: EventBuffer;
  readonly walls: Walls;
  readonly rng: Rng;
  /** Trajet réservé pour chaque cible (cibleSlot), NO_PATH si absent. */
  readonly commandPaths: Uint8Array;
  /** Points de Bataille de l'armée magenta. */
  bataille: number;
}

const TRIANGLE = kindIndex('triangle');

/** L'unité i (magenta) fait-elle partie de la cible ? */
function inTarget(w: World, i: number, cible: number): boolean {
  if (w.team[i] !== TEAM_PLAYER) return false;
  if (cible === CIBLE_ARMEE) return true;
  if (cible >= CIBLE_FORME) return w.kind[i] === cible - CIBLE_FORME;
  return w.uGroup[i] === cible;
}

/** Prix d'une commande en points de Bataille (0 pour un ordre). */
export function commandCost(c: Command): number {
  return c.type === 'pouvoir' ? COMMANDEMENT.pouvoirs[c.pouvoir].cout : 0;
}

/**
 * Applique la commande au tick courant. Renvoie faux si elle est refusée (cible vide, Bataille
 * insuffisante, commande invalide) : rien n'a changé dans ce cas.
 */
export function applyCommand(ctx: CommandContext, c: Command): boolean {
  const w = ctx.world;
  if (w.phase !== 0) return false;
  switch (c.type) {
    case 'ordre':
      return order(ctx, c.cible, c.ordre);
    case 'aller':
      return moveTo(ctx, c.cible, c.x, c.y);
    case 'pouvoir':
      return power(ctx, c.pouvoir, c.x, c.y);
    default:
      return false;
  }
}

function order(ctx: CommandContext, cible: number, o: 'charger' | 'tenir'): boolean {
  const w = ctx.world;
  if (cibleSlot(cible) < 0) return false;
  const code = o === 'tenir' ? ORDER_TENIR : ORDER_MARCHE;
  let n = 0;
  for (let i = 0; i < w.count; i++) {
    if (!inTarget(w, i, cible)) continue;
    w.uOrder[i] = code;
    w.waitUntil[i] = 0;
    w.pathId[i] = NO_PATH;
    w.pathStep[i] = 0;
    // TENIR : la place à garder est celle où l'on se trouve (et non la position peinte).
    if (code === ORDER_TENIR) {
      w.anchorX[i] = w.posX[i]!;
      w.anchorY[i] = w.posY[i]!;
    }
    n++;
  }
  // Toute l'armée : les unités à venir (renforts, mitose) suivent aussi l'ordre.
  if (cible === CIBLE_ARMEE) w.order[TEAM_PLAYER] = code;
  return n > 0;
}

function moveTo(ctx: CommandContext, cible: number, x: number, y: number): boolean {
  const w = ctx.world;
  const slot = cibleSlot(cible);
  if (slot < 0 || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const p = ctx.commandPaths[slot]!;
  if (p === NO_PATH) return false;
  // Centre (positions de garde) de la cible : chaque unité vise le point + son décalage dans le groupe.
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let i = 0; i < w.count; i++) {
    if (!inTarget(w, i, cible)) continue;
    sx += w.anchorX[i]!;
    sy += w.anchorY[i]!;
    n++;
  }
  if (n === 0) return false;
  const px = Math.min(w.maxX - 1, Math.max(w.minX + 1, x));
  const py = Math.min(w.maxY - 1, Math.max(w.minY + 1, y));
  w.pathX[p * PATH_POINTS] = px;
  w.pathY[p * PATH_POINTS] = py;
  w.pathLen[p] = 1;
  w.pathCX[p] = sx / n;
  w.pathCY[p] = sy / n;
  for (let i = 0; i < w.count; i++) {
    if (!inTarget(w, i, cible)) continue;
    w.uOrder[i] = ORDER_MARCHE;
    w.waitUntil[i] = 0;
    w.pathId[i] = p;
    w.pathStep[i] = 0;
    w.pathBlocked[i] = 0;
  }
  // Murs : champ de navigation vers le nouveau point, calculé tout de suite (même tick pour tous).
  if (ctx.walls.any) ctx.walls.buildFlowTo(w.pathFlow[p]!, TEAM_PLAYER, px, py);
  return true;
}

function power(ctx: CommandContext, id: PouvoirId, x: number, y: number): boolean {
  const w = ctx.world;
  const def = COMMANDEMENT.pouvoirs[id];
  if (!def || !Number.isFinite(x) || !Number.isFinite(y) || ctx.bataille < def.cout) return false;
  ctx.bataille -= def.cout;
  const r2 = def.rayon * def.rayon;
  if (id === 'pluie') {
    const p = COMMANDEMENT.pouvoirs.pluie;
    const rng = ctx.rng;
    for (let a = 0; a < p.fleches; a++) {
      // Point d'impact tiré au sort dans le disque (graine de la bataille : déterministe).
      const ang = rng.next() * Math.PI * 2;
      const rad = p.rayon * Math.sqrt(rng.next());
      const ex = x + Math.cos(ang) * rad;
      const ey = y + Math.sin(ang) * rad;
      // Lancée depuis l'arrière (côté magenta), à des distances variées : la pluie tombe en un peu plus d'une seconde.
      const sx = ex - p.recul - rng.next() * p.recul * 0.5;
      const sy = ey + (rng.next() - 0.5) * p.rayon;
      ctx.projectiles.spawnArc(PROJ_FLECHE, TEAM_PLAYER, TRIANGLE, p.degats, sx, sy, ex, ey, PROJECTILES.fleche.vitesse);
    }
  } else {
    const until = w.tick + Math.round((id === 'ralliement' ? COMMANDEMENT.pouvoirs.ralliement.duree : COMMANDEMENT.pouvoirs.rempart.duree) * SIM.tickHz);
    const arr = id === 'ralliement' ? w.rallyUntil : w.shieldUntil;
    for (let i = 0; i < w.count; i++) {
      if (w.team[i] !== TEAM_PLAYER) continue;
      const dx = w.posX[i]! - x;
      const dy = w.posY[i]! - y;
      if (dx * dx + dy * dy <= r2 && arr[i]! < until) arr[i] = until;
    }
  }
  ctx.events.power(x, y, TEAM_PLAYER, def.rayon, POUVOIRS_IDS.indexOf(id));
  return true;
}
