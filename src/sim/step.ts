import { CHARGE, COMBAT, ORDER_MARCHE, ROI } from '../data/combat.ts';
import { TEAM_COUNT } from '../data/colors.ts';
import { MOVEMENT } from '../data/units.ts';
import {
  type CombatScratch,
  K_CHARGE,
  K_INTERVAL,
  K_RANGE,
  K_RANGED,
  attack,
  findTarget,
  K_SPREAD_FIRE,
  updateProjectiles,
} from './combat.ts';
import type { EventBuffer } from './events.ts';
import type { SpatialGrid } from './grid.ts';
import type { Projectiles } from './projectiles.ts';
import type { Rng } from './rng.ts';
import type { TeamGrid } from './teamgrid.ts';
import {
  PHASE_EGALITE,
  PHASE_EN_COURS,
  PHASE_VICTOIRE_CYAN,
  PHASE_VICTOIRE_MAGENTA,
  type World,
} from './world.ts';

/** Tout ce dont un tick a besoin (alloué une fois par le moteur). */
export interface StepContext {
  readonly world: World;
  readonly grid: SpatialGrid;
  readonly teamGrid: TeamGrid;
  readonly projectiles: Projectiles;
  readonly events: EventBuffer;
  readonly scratch: CombatScratch;
  readonly rng: Rng;
}

const kingX = new Float64Array(TEAM_COUNT);
const axisY = new Float64Array(TEAM_COUNT);
const axisN = new Float64Array(TEAM_COUNT);
const kingY = new Float64Array(TEAM_COUNT);

/**
 * Un tick de bataille :
 * 1. grille de ciblage (positions du début du tick) ;
 * 2. pour chaque unité, dans l'ordre des index : cible, ordre (MARCHE / TENIR), attaque, déplacement ;
 * 3. vol et impacts des projectiles ;
 * 4. séparation (poussée entre unités, 2 passes Jacobi) et reculs de charge ;
 * 5. retrait des morts (compactage stable), fin de bataille.
 *
 * Les dégâts sont appliqués immédiatement mais les morts ne sont retirées qu'en fin de tick :
 * deux unités qui se frappent au même tick se touchent toutes les deux.
 * Seules des opérations IEEE exactes (+ - * / sqrt) influencent l'état, et tout l'aléatoire vient
 * de la graine : même bataille + même graine = même résultat. Aucune allocation.
 */
export function stepWorld(ctx: StepContext, dt: number): void {
  const w = ctx.world;
  const n = w.count;
  const posX = w.posX;
  const posY = w.posY;
  const velX = w.velX;
  const velY = w.velY;
  const prevX = w.prevX;
  const prevY = w.prevY;
  const team = w.team;
  const kind = w.kind;
  const radius = w.radius;
  const maxSpeed = w.maxSpeed;
  const cooldown = w.cooldown;
  const target = w.target;
  const tg = ctx.teamGrid;

  tg.build(posX, posY, team, n);

  // Position des Rois (aura de vitesse).
  for (let t = 0; t < TEAM_COUNT; t++) {
    const k = w.kingIndex[t]!;
    kingX[t] = k >= 0 ? posX[k]! : NaN;
    kingY[t] = k >= 0 ? posY[k]! : NaN;
  }
  // Axe de chaque armée (ordonnée moyenne) : le front d'une armée en MARCHE s'y resserre.
  axisY.fill(0);
  axisN.fill(0);
  for (let i = 0; i < n; i++) {
    const t = team[i]!;
    axisY[t] = axisY[t]! + posY[i]!;
    axisN[t] = axisN[t]! + 1;
  }
  for (let t = 0; t < TEAM_COUNT; t++) axisY[t] = axisN[t]! > 0 ? axisY[t]! / axisN[t]! : 0;
  const tighten = COMBAT.gainResserrement;
  const tightenMax = COMBAT.maxResserrement;
  const aura2 = ROI.rayonAura * ROI.rayonAura;
  const auraMult = 1 + ROI.bonusVitesse;
  const auraCombat = ROI.auraSeulementAuCombat;

  const blend = Math.min(1, MOVEMENT.acceleration * dt);
  const retarget = COMBAT.ticksCiblage;
  const tick = w.tick;
  const pressure = COMBAT.pressionMarche;
  const leash = COMBAT.laisseTenir;
  const recall = COMBAT.rappelTenir;
  const stopFrac = COMBAT.margeTir;

  for (let i = 0; i < n; i++) {
    const x = posX[i]!;
    const y = posY[i]!;
    prevX[i] = x;
    prevY[i] = y;
    const tm = team[i]!;
    const k = kind[i]!;
    const ranged = K_RANGED[k] === 1;
    const range = K_RANGE[k]!;

    // --- Cible. ---
    let t = target[i]!;
    if (t >= 0 && w.hp[t]! <= 0) t = -1;
    // Un archer abandonne une cible que les flèches déjà en vol suffiront à tuer.
    if (t >= 0 && K_SPREAD_FIRE[k] === 1 && w.hp[t]! - w.incoming[t]! <= 0) t = -1;
    // Sans cible ni point d'approche (cible tuée, début de bataille) : recherche immédiate.
    // Une unité loin de l'ennemi garde son point d'approche jusqu'à son tour (échelonné).
    if ((t < 0 && w.hasApproach[i] === 0) || (tick + i) % retarget === 0) t = findTarget(w, tg, i, ctx.scratch);
    target[i] = t;

    let ux = 0;
    let uy = 0;
    let dist = 0;
    let edge = Infinity;
    if (t >= 0) {
      const dx = posX[t]! - x;
      const dy = posY[t]! - y;
      dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 1e-6) {
        ux = dx / dist;
        uy = dy / dist;
      } else {
        ux = tm === 0 ? 1 : -1;
      }
      edge = dist - radius[i]! - radius[t]!;
    }
    const inRange = edge <= range;

    // --- Vitesse (aura du Roi, seulement pour un allié engagé si auraCombat). ---
    let speed = maxSpeed[i]!;
    if (w.king[i] === 0 && (t >= 0 || !auraCombat)) {
      const kx = kingX[tm]!;
      if (kx === kx) {
        const ddx = kx - x;
        const ddy = kingY[tm]! - y;
        if (ddx * ddx + ddy * ddy <= aura2) speed *= auraMult;
      }
    }

    // --- Ordre : vitesse voulue. ---
    let desX = 0;
    let desY = 0;
    let braced = 0;
    if (w.order[tm] === ORDER_MARCHE) {
      if (t >= 0) {
        if (ranged) {
          if (edge > range * stopFrac) {
            desX = ux * speed;
            desY = uy * speed;
          } else {
            braced = 1;
          }
        } else if (inRange) {
          // Au contact : on continue de pousser, le front se resserre.
          desX = ux * speed * pressure;
          desY = uy * speed * pressure;
        } else {
          desX = ux * speed;
          desY = uy * speed;
        }
      } else if (w.hasApproach[i]) {
        const ax = w.approachX[i]! - x;
        const ay = w.approachY[i]! - y;
        const al = Math.sqrt(ax * ax + ay * ay);
        if (al > 1e-6) {
          desX = (ax / al) * speed;
          desY = (ay / al) * speed;
        }
      }
      // Resserrement du front : dérive latérale vers l'axe de l'armée (unités en mouvement).
      if (desX !== 0 || desY !== 0) {
        if (!inRange) {
          let lat = (axisY[tm]! - y) * tighten;
          const cap = tightenMax * speed;
          if (lat > cap) lat = cap;
          else if (lat < -cap) lat = -cap;
          desY += lat;
          const dl = Math.sqrt(desX * desX + desY * desY);
          if (dl > speed) {
            desX *= speed / dl;
            desY *= speed / dl;
          }
        }
      }
    } else {
      // TENIR : on garde sa position peinte ; la mêlée peut s'en écarter d'une courte laisse.
      const ax = w.anchorX[i]! - x;
      const ay = w.anchorY[i]! - y;
      const fromAnchor = Math.sqrt(ax * ax + ay * ay);
      braced = 1;
      if (!ranged && t >= 0 && !inRange && edge <= range + leash && fromAnchor < leash) {
        desX = ux * speed;
        desY = uy * speed;
      } else if (!(t >= 0 && inRange && fromAnchor < leash)) {
        desX = ax * recall;
        desY = ay * recall;
        const dl = Math.sqrt(desX * desX + desY * desY);
        if (dl > speed) {
          desX *= speed / dl;
          desY *= speed / dl;
        }
      }
    }

    w.braced[i] = braced;

    // --- Charge de cavalerie : se charge en courant, se décharge au premier coup. ---
    if (K_CHARGE[k] === 1 && w.charged[i] === 0) {
      const v = Math.sqrt(velX[i]! * velX[i]! + velY[i]! * velY[i]!);
      if (v >= CHARGE.vitesseMin * maxSpeed[i]! && !inRange) {
        const d = w.chargeDist[i]! + v * dt;
        w.chargeDist[i] = d;
        if (d >= CHARGE.distance) w.charged[i] = 1;
      } else if (v < CHARGE.vitesseMin * maxSpeed[i]!) {
        w.chargeDist[i] = 0;
      }
    }

    // --- Attaque. ---
    let cd = cooldown[i]! - dt;
    if (t >= 0 && inRange && cd <= 0) {
      attack(w, tg, ctx.projectiles, ctx.rng, ctx.scratch, i, t, ux, uy, dist);
      cd += K_INTERVAL[k]!;
      if (cd < 0) cd = 0;
    } else if (cd < 0) {
      cd = 0;
    }
    cooldown[i] = cd;

    // --- Intégration. ---
    const vx = velX[i]! + (desX - velX[i]!) * blend;
    const vy = velY[i]! + (desY - velY[i]!) * blend;
    posX[i] = x + vx * dt;
    posY[i] = y + vy * dt;
  }

  updateProjectiles(w, tg, ctx.projectiles, ctx.events, ctx.scratch, dt);

  // --- Séparation : plusieurs passes Jacobi sur une grille fine. ---
  const pushX = w.pushX;
  const pushY = w.pushY;
  ctx.grid.build(posX, posY, n);
  for (let pass = 0; pass < MOVEMENT.passesSeparation; pass++) {
    separationPass(w, ctx.grid);
    for (let i = 0; i < n; i++) {
      posX[i] = posX[i]! + pushX[i]!;
      posY[i] = posY[i]! + pushY[i]!;
    }
  }

  // --- Bornes, vitesse effective, reculs. ---
  const invDt = 1 / dt;
  for (let i = 0; i < n; i++) {
    const r = radius[i]!;
    let x = posX[i]!;
    let y = posY[i]!;
    if (x < w.minX + r) x = w.minX + r;
    else if (x > w.maxX - r) x = w.maxX - r;
    if (y < w.minY + r) y = w.minY + r;
    else if (y > w.maxY - r) y = w.maxY - r;
    posX[i] = x;
    posY[i] = y;
    // Vitesse effective : une unité bloquée ralentit réellement. Le recul s'y ajoute.
    velX[i] = (x - prevX[i]!) * invDt + w.kickX[i]!;
    velY[i] = (y - prevY[i]!) * invDt + w.kickY[i]!;
    w.kickX[i] = 0;
    w.kickY[i] = 0;
  }

  // --- Morts et fin de bataille. ---
  if (w.compact(ctx.events) > 0) ctx.projectiles.remapTargets(w.remap);
  ctx.projectiles.compact();
  w.tick++;
  // Le temps de bataille s'arrête avec la bataille (la simulation continue pour l'affichage).
  if (w.phase === PHASE_EN_COURS) {
    w.time += dt;
    const a = w.alive[0]!;
    const b = w.alive[1]!;
    if (a === 0 && b === 0) w.phase = PHASE_EGALITE;
    else if (b === 0) w.phase = PHASE_VICTOIRE_CYAN;
    else if (a === 0) w.phase = PHASE_VICTOIRE_MAGENTA;
    else if (w.maxTime > 0 && w.time >= w.maxTime) w.phase = PHASE_EGALITE;
  }
}

/**
 * Une passe de séparation : écrit dans pushX/pushY la correction de chaque unité,
 * proportionnelle à la masse de l'autre (les gros poussent les petits).
 *
 * Chaque paire n'est examinée qu'une fois : on parcourt les cases, et pour chaque unité
 * on teste les suivantes de sa case puis les 4 cases voisines « en avant »
 * (droite, bas-gauche, bas, bas-droite). Lecture seule des positions (Jacobi) et ordre
 * de parcours fixé par la grille : le résultat est déterministe.
 */
function separationPass(w: World, grid: SpatialGrid): void {
  const n = w.count;
  const posX = w.posX;
  const posY = w.posY;
  const radius = w.radius;
  const mass = w.mass;
  const pushX = w.pushX;
  const pushY = w.pushY;
  const cols = grid.cols;
  const rows = grid.rows;
  const cellStart = grid.cellStart;
  const cellItems = grid.cellItems;
  const stiffness = MOVEMENT.raideurSeparation;
  const team = w.team;
  const braced = w.braced;
  const braceMult = COMBAT.masseEnPosition;
  pushX.fill(0, 0, n);
  pushY.fill(0, 0, n);

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const cell = cy * cols + cx;
      const start = cellStart[cell]!;
      const end = cellStart[cell + 1]!;
      if (start === end) continue;
      for (let a = start; a < end; a++) {
        const i = cellItems[a]!;
        const xi = posX[i]!;
        const yi = posY[i]!;
        const ri = radius[i]!;
        const ti = team[i]!;
        const mi0 = mass[i]!;
        const mib = braced[i] ? mi0 * braceMult : mi0;
        let px = 0;
        let py = 0;
        // 5 plages : reste de la case, puis 4 voisines en avant.
        for (let nb = 0; nb < 5; nb++) {
          let from: number;
          let to: number;
          if (nb === 0) {
            from = a + 1;
            to = end;
          } else {
            const ox = nb === 1 ? 1 : nb - 3; // nb 2,3,4 -> -1, 0, +1
            const oy = nb === 1 ? 0 : 1;
            const nx = cx + ox;
            const ny = cy + oy;
            if (nx < 0 || nx >= cols || ny >= rows) continue;
            const other = ny * cols + nx;
            from = cellStart[other]!;
            to = cellStart[other + 1]!;
          }
          for (let k = from; k < to; k++) {
            const j = cellItems[k]!;
            const dx = xi - posX[j]!;
            const dy = yi - posY[j]!;
            const minD = ri + radius[j]!;
            const d2 = dx * dx + dy * dy;
            if (d2 >= minD * minD) continue;
            // Face à un allié, une unité en position pèse plus lourd.
            const ally = team[j] === ti;
            const mi = ally ? mib : mi0;
            const mj = ally && braced[j] ? mass[j]! * braceMult : mass[j]!;
            const inv = stiffness / (mi + mj);
            if (d2 > 1e-10) {
              const d = Math.sqrt(d2);
              const f = (minD - d) / d;
              const fx = dx * f;
              const fy = dy * f;
              px += fx * mj * inv;
              py += fy * mj * inv;
              pushX[j] = pushX[j]! - fx * mi * inv;
              pushY[j] = pushY[j]! - fy * mi * inv;
            } else {
              // Superposition exacte : écartement déterministe selon l'ordre des index.
              const sgn = i < j ? minD : -minD;
              px += sgn * mj * inv;
              pushX[j] = pushX[j]! - sgn * mi * inv;
            }
          }
        }
        pushX[i] = pushX[i]! + px;
        pushY[i] = pushY[i]! + py;
      }
    }
  }
}
