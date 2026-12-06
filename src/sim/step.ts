import { CHARGE, COMBAT, ORDER_MARCHE, ORDRES_GROUPE, ROI } from '../data/combat.ts';
import { TEAM_COUNT } from '../data/colors.ts';
import { COMMANDEMENT } from '../data/commandement.ts';
import { EFFETS } from '../data/skills.ts';
import { SIEGE_A_DISTANCE, TERRAIN } from '../data/terrain.ts';
import { KIND_COUNT, MOVEMENT, UNITS, kindIndex } from '../data/units.ts';
import {
  type CombatScratch,
  EXPLOSIVE_KIND,
  K_CHARGE,
  K_RANGED,
  attack,
  attackWall,
  findTarget,
  K_SPREAD_FIRE,
  updateProjectiles,
  zoneDamage,
} from './combat.ts';
import type { EventBuffer } from './events.ts';
import type { SpatialGrid } from './grid.ts';
import type { Projectiles } from './projectiles.ts';
import type { Rng } from './rng.ts';
import type { TeamGrid } from './teamgrid.ts';
import type { Walls } from './walls.ts';
import {
  NO_PATH,
  PATH_POINTS,
  PHASE_EGALITE,
  PHASE_EN_COURS,
  PHASE_VICTOIRE_JOUEUR,
  PHASE_VICTOIRE_ENNEMI,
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
  readonly walls: Walls;
}

/** Formes qui bombardent les murs de loin (sinon : seulement le bloc voisin). */
const K_SIEGE = Uint8Array.from(UNITS, (u) => (SIEGE_A_DISTANCE.includes(u.id) ? 1 : 0));
const CIRCLE = kindIndex('cercle');
const SRC_BASTION = 0;
const SRC_EFFROI = 1;

const kingX = new Float64Array(TEAM_COUNT);
const aura2T = new Float64Array(TEAM_COUNT);
const hasDread = new Uint8Array(TEAM_COUNT);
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
  // Cercles tombés au tick précédent (mitose, barils) : les naissances avant la grille.
  const fallen = w.fallenCount;
  if (fallen > 0) resolveFallen(ctx, fallen);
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
  if (fallen > 0) explodeKegs(ctx, fallen);
  w.fallenCount = 0;

  // Navigation autour des murs : champ recalculé périodiquement ou quand un bloc tombe.
  const walls = ctx.walls;
  const hasWalls = walls.any;
  if (hasWalls) {
    const period = TERRAIN.ticksNavigation;
    if (walls.dirty) {
      // Un bloc est tombé (ou début de bataille) : tous les champs tout de suite.
      for (let t = 0; t < TEAM_COUNT; t++) walls.buildFlow(t, posX, posY, team, n);
      // Points de passage : la cible ne bouge pas, on ne recalcule que si un bloc est tombé.
      for (let p = 0; p < w.pathCount; p++) {
        for (let s = 0; s < w.pathLen[p]!; s++) {
          const slot = p * PATH_POINTS + s;
          walls.buildFlowTo(w.pathFlow[p]! + s, w.pathTeam[p]!, w.pathX[slot]!, w.pathY[slot]!);
        }
      }
      walls.dirty = false;
      walls.age = 0;
    } else {
      // Sinon chaque armée à son tour, à un demi-cycle d'écart (le coût est étalé).
      walls.age++;
      for (let t = 0; t < TEAM_COUNT; t++) {
        if ((walls.age + Math.floor((t * period) / TEAM_COUNT)) % period === 0) walls.buildFlow(t, posX, posY, team, n);
      }
    }
  }
  const navCells = walls.cells;

  // Sources d'auras (bastion, effroi) : quelques unités lourdes, listées une fois par tick.
  const scratch = ctx.scratch;
  let src = 0;
  hasDread.fill(0);
  let anyAura = false;
  for (let t = 0; t < TEAM_COUNT; t++) {
    for (let k = 0; k < KIND_COUNT; k++) {
      if (w.tFx.bastion[t * KIND_COUNT + k]! > 0 || w.tFx.effroi[t * KIND_COUNT + k]! > 0) anyAura = true;
    }
  }
  if (anyAura) {
    for (let i = 0; i < n && src < scratch.srcX.length; i++) {
      const o = team[i]! * KIND_COUNT + kind[i]!;
      const b = w.tFx.bastion[o]!;
      const d = w.tFx.effroi[o]!;
      if (b > 0 && src < scratch.srcX.length) {
        scratch.srcX[src] = posX[i]!;
        scratch.srcY[src] = posY[i]!;
        scratch.srcV[src] = b;
        scratch.srcTeam[src] = team[i]!;
        scratch.srcType[src] = SRC_BASTION;
        scratch.srcUnit[src++] = i;
      }
      if (d > 0 && src < scratch.srcX.length) {
        scratch.srcX[src] = posX[i]!;
        scratch.srcY[src] = posY[i]!;
        scratch.srcV[src] = d;
        scratch.srcTeam[src] = team[i]!;
        scratch.srcType[src] = SRC_EFFROI;
        scratch.srcUnit[src++] = i;
        hasDread[team[i]!] = 1;
      }
    }
  }
  const srcCount = src;
  const bastion2 = EFFETS.bastion.rayon * EFFETS.bastion.rayon;
  const dread2 = EFFETS.effroi.rayon * EFFETS.effroi.rayon;
  const wallGap = EFFETS.murBoucliers.ecart;
  const wallMax = EFFETS.murBoucliers.max;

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
  for (let t = 0; t < TEAM_COUNT; t++) {
    const r = ROI.rayonAura * w.auraMult[t]!;
    aura2T[t] = r * r;
  }
  const auraMult = 1 + ROI.bonusVitesse;
  const auraCombat = ROI.auraSeulementAuCombat;

  const blend = Math.min(1, MOVEMENT.acceleration * dt);
  const retarget = COMBAT.ticksCiblage;
  const tick = w.tick;
  const pressure = COMBAT.pressionMarche;
  const leash = COMBAT.laisseTenir;
  const recall = COMBAT.rappelTenir;
  const stopFrac = COMBAT.margeTir;
  const pathEngage = ORDRES_GROUPE.engagementTrajet;
  const arrive2 = ORDRES_GROUPE.arriveeTrajet * ORDRES_GROUPE.arriveeTrajet;
  const cmdArrive2 = COMMANDEMENT.arrivee * COMMANDEMENT.arrivee;
  const rallyMult = COMMANDEMENT.pouvoirs.ralliement.vitesse;
  const fMinX = w.minX;
  const fMaxX = w.maxX;
  const fMinY = w.minY;
  const fMaxY = w.maxY;

  for (let i = 0; i < n; i++) {
    const x = posX[i]!;
    const y = posY[i]!;
    prevX[i] = x;
    prevY[i] = y;
    const tm = team[i]!;
    const k = kind[i]!;
    const o = tm * KIND_COUNT + k;
    const ranged = K_RANGED[k] === 1;
    const range = w.tRange[o]!;

    // --- Effets en cours : brûlure, ralentissement, frénésie. ---
    if (w.burnT[i]! > 0) {
      w.hp[i] = w.hp[i]! - w.burnDps[i]! * dt;
      w.burnT[i] = w.burnT[i]! - dt;
    }
    let slowMult = 1;
    if (w.slowT[i]! > 0) {
      slowMult = 1 - w.slowF[i]!;
      w.slowT[i] = w.slowT[i]! - dt;
    }
    if (w.frenzyT[i]! > 0) w.frenzyT[i] = w.frenzyT[i]! - dt;

    // --- Cible. ---
    let t = target[i]!;
    if (t >= 0 && w.hp[t]! <= 0) t = -1;
    // Un archer abandonne une cible que les flèches déjà en vol suffiront à tuer.
    if (t >= 0 && K_SPREAD_FIRE[k] === 1 && w.hp[t]! - w.incoming[t]! <= 0) t = -1;
    // Sans cible ni point d'approche (cible tuée, début de bataille) : recherche immédiate.
    // Une unité loin de l'ennemi garde son point d'approche jusqu'à son tour (échelonné).
    const periodic = (tick + i) % retarget === 0;
    if ((t < 0 && w.hasApproach[i] === 0) || periodic) {
      t = findTarget(w, tg, i, scratch);
      // Un obstacle (mur, eau…) coupe-t-il le chemin à pied vers la cible ?
      if (hasWalls) w.blocked[i] = t >= 0 && !walls.lineClear(tm, x, y, posX[t]!, posY[t]!, true) ? 1 : 0;
    }
    target[i] = t;

    // --- Dégâts subis réduits (mur de boucliers, bastion), recalculés périodiquement. ---
    if (periodic && w.needGuard[tm] === 1) {
      let g = 1;
      const per = w.tFx.mur[o]!;
      if (per > 0) {
        const m = tg.query(tm, x, y, 2 * radius[i]! + wallGap, posX, posY, w.hp, scratch.hits);
        let near = 0;
        for (let a = 0; a < m; a++) {
          const j = scratch.hits[a]!;
          if (j !== i && kind[j] === k) near++;
        }
        const red = near * per;
        g *= 1 - (red < wallMax ? red : wallMax);
      }
      for (let s2 = 0; s2 < srcCount; s2++) {
        if (scratch.srcType[s2] !== SRC_BASTION || scratch.srcTeam[s2] !== tm || scratch.srcUnit[s2] === i) continue;
        const ddx = scratch.srcX[s2]! - x;
        const ddy = scratch.srcY[s2]! - y;
        if (ddx * ddx + ddy * ddy <= bastion2) {
          g *= 1 - scratch.srcV[s2]!;
          break;
        }
      }
      w.guard[i] = g;
    }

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
    let speed = maxSpeed[i]! * slowMult;
    // Ralliement (Commandement) : vitesse accrue pendant quelques secondes.
    if (w.rallyUntil[i]! > tick) speed *= rallyMult;
    if (w.king[i] === 0 && (t >= 0 || !auraCombat)) {
      const kx = kingX[tm]!;
      if (kx === kx) {
        const ddx = kx - x;
        const ddy = kingY[tm]! - y;
        if (ddx * ddx + ddy * ddy <= aura2T[tm]!) speed *= auraMult;
      }
    }

    // --- Ordre : vitesse voulue. ---
    let desX = 0;
    let desY = 0;
    let braced = 0;
    let wallHit = -1;
    // Ordre propre à l'unité (ordres par groupe) : TENIR, ou attente avant de marcher.
    const waiting = tick < w.waitUntil[i]!;
    const pid = w.pathId[i]!;
    // Ordre « Aller ici » (Commandement) arrivé : on tient la place atteinte.
    const cmdDone = pid !== NO_PATH && w.pathCmd[pid] === 1 && w.pathStep[i]! >= w.pathLen[pid]!;
    const holding = waiting || w.uOrder[i] !== ORDER_MARCHE || cmdDone;
    // Trajet : point de passage personnel = point du groupe + décalage de l'unité dans le groupe.
    let pathMove = false;
    let wpX = 0;
    let wpY = 0;
    let wpSlot = -1;
    if (!holding && pid !== NO_PATH) {
      const len = w.pathLen[pid]!;
      const cmd = w.pathCmd[pid] === 1;
      const offX = w.anchorX[i]! - w.pathCX[pid]!;
      const offY = w.anchorY[i]! - w.pathCY[pid]!;
      let s = w.pathStep[i]!;
      while (s < len) {
        const slot = pid * PATH_POINTS + s;
        let px = w.pathX[slot]! + offX;
        let py = w.pathY[slot]! + offY;
        px = px < fMinX + 1 ? fMinX + 1 : px > fMaxX - 1 ? fMaxX - 1 : px;
        py = py < fMinY + 1 ? fMinY + 1 : py > fMaxY - 1 ? fMaxY - 1 : py;
        // Segment précédent : depuis la position peinte, ou depuis le point d'avant.
        const qx = s === 0 ? w.anchorX[i]! : w.pathX[slot - 1]! + offX;
        const qy = s === 0 ? w.anchorY[i]! : w.pathY[slot - 1]! + offY;
        const ex = x - px;
        const ey = y - py;
        // Atteint (assez près) ou dépassé (au-delà du point, dans le sens du segment) : point suivant.
        // Ordre en temps réel : seulement atteint (l'unité a pu bouger depuis sa position peinte),
        // puis elle tient cette place (nouvelle position de garde).
        if (cmd ? ex * ex + ey * ey <= cmdArrive2 : ex * ex + ey * ey <= arrive2 || ex * (px - qx) + ey * (py - qy) > 0) {
          s++;
          w.pathBlocked[i] = 0;
          if (cmd) {
            w.anchorX[i] = px;
            w.anchorY[i] = py;
          }
          continue;
        }
        wpX = px;
        wpY = py;
        wpSlot = w.pathFlow[pid]! + s;
        break;
      }
      w.pathStep[i] = s;
      if (s < len) {
        // En route, on ne se détourne que pour un ennemi tout proche ou à portée de tir.
        const engageAt = range > pathEngage ? range : pathEngage;
        pathMove = !(t >= 0 && edge <= engageAt);
        if (pathMove && hasWalls && periodic) w.pathBlocked[i] = walls.lineClear(tm, x, y, wpX, wpY, true) ? 0 : 1;
      }
    }
    // Murs : sans cible, ou cible derrière un mur et hors de portée, on suit le champ de navigation
    // (vers l'ennemi, ou vers le point de passage si un mur coupe la ligne droite).
    const nav = hasWalls && !holding && (pathMove ? w.pathBlocked[i] === 1 : t < 0 || (w.blocked[i] === 1 && !inRange));
    const field = pathMove ? walls.wpNext : walls.next;
    const fieldBase = pathMove ? wpSlot * navCells : tm * navCells;
    let navNext = -1;
    if (nav) {
      const c = walls.cellAt(x, y);
      navNext = field[fieldBase + c]!;
      if (navNext >= 0) {
        // Bloc solide sur le chemin et à portée : on le frappe.
        const steps = K_SIEGE[k] === 1 ? Math.ceil(range / walls.size) + 1 : 1;
        const reach = K_SIEGE[k] === 1 ? range : ranged ? walls.size : range + TERRAIN.allongeMur;
        // Bouchon (presque à l'arrêt) : une porte voisine (ou un pan de mur aussi entamé), même hors
        // du chemin. Pas un mur intact : la foule ne s'arrête pas pour saper un rempart.
        const v2 = velX[i]! * velX[i]! + velY[i]! * velY[i]!;
        const slow = speed * TERRAIN.bouchonVitesse;
        if (v2 < slow * slow) {
          const cx0 = walls.cellX(x);
          const cy0 = walls.cellY(y);
          for (let dy = -1; dy <= 1 && wallHit < 0; dy++) {
            const cy = cy0 + dy;
            if (cy < 0 || cy >= walls.rows) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const cx = cx0 + dx;
              if (cx < 0 || cx >= walls.cols) continue;
              const nc = cy * walls.cols + cx;
              if (walls.hp[nc]! <= TERRAIN.pv.porte && walls.solidFor(tm, nc) && walls.attackableBy(tm, nc) && walls.edgeDistance(nc, x, y) - radius[i]! <= reach) {
                wallHit = nc;
                break;
              }
            }
          }
        }
        let probe = wallHit >= 0 ? -1 : navNext;
        for (let s2 = 0; s2 < steps && probe >= 0; s2++) {
          if (walls.solidFor(tm, probe)) {
            if (walls.attackableBy(tm, probe) && walls.edgeDistance(probe, x, y) - radius[i]! <= reach) wallHit = probe;
            break;
          }
          probe = field[fieldBase + probe]!;
        }
      }
    }
    if (wallHit >= 0) {
      braced = 1;
    } else if (nav && navNext >= 0) {
      // Champ de flux : vise le point de visée de sa case (case suivante, ou celle d'après si libre).
      const aimField = pathMove ? walls.wpAim : walls.aim;
      const aim = aimField[fieldBase + walls.cellAt(x, y)]!;
      const ax = walls.centerX(aim) - x;
      const ay = walls.centerY(aim) - y;
      const al = Math.sqrt(ax * ax + ay * ay);
      if (al > 1e-6) {
        desX = (ax / al) * speed;
        desY = (ay / al) * speed;
      }
    } else if (pathMove) {
      // Trajet : droit vers le point de passage personnel.
      const ax = wpX - x;
      const ay = wpY - y;
      const al = Math.sqrt(ax * ax + ay * ay);
      if (al > 1e-6) {
        desX = (ax / al) * speed;
        desY = (ay / al) * speed;
      }
    } else if (!holding) {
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
      // Resserrement du front : dérive latérale vers l'axe de l'armée (unités en mouvement, hors trajet).
      if ((desX !== 0 || desY !== 0) && pid === NO_PATH) {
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
      // TENIR (ou attente) : on garde sa position peinte. En TENIR, la mêlée peut s'en écarter
      // d'une courte laisse ; pendant une attente, chacun reste à sa place et frappe ce qui est à portée.
      const ax = w.anchorX[i]! - x;
      const ay = w.anchorY[i]! - y;
      const fromAnchor = Math.sqrt(ax * ax + ay * ay);
      const lsh = waiting ? 0 : leash;
      braced = 1;
      if (!ranged && t >= 0 && !inRange && edge <= range + lsh && fromAnchor < lsh) {
        desX = ux * speed;
        desY = uy * speed;
      } else if (!(t >= 0 && inRange && fromAnchor < lsh)) {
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

    // --- Attaque (un ennemi à portée d'abord, sinon le mur qui barre le chemin). ---
    let cd = cooldown[i]! - dt;
    const strike = t >= 0 && inRange;
    if ((strike || wallHit >= 0) && cd <= 0) {
      if (strike) attack(w, tg, ctx.projectiles, ctx.rng, scratch, i, t, ux, uy, dist);
      else attackWall(w, walls, ctx.projectiles, ctx.events, i, wallHit);
      let interval = w.tInterval[o]!;
      if (w.frenzyT[i]! > 0) interval /= w.tFx.bapteme[o]!;
      if (hasDread[1 - tm] === 1) {
        // Effroi : près d'une source ennemie, on attaque moins vite.
        for (let s2 = 0; s2 < srcCount; s2++) {
          if (scratch.srcType[s2] !== SRC_EFFROI || scratch.srcTeam[s2] === tm) continue;
          const ddx = scratch.srcX[s2]! - x;
          const ddy = scratch.srcY[s2]! - y;
          if (ddx * ddx + ddy * ddy <= dread2) {
            interval /= 1 - scratch.srcV[s2]!;
            break;
          }
        }
      }
      cd += interval;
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

  updateProjectiles(w, tg, ctx.projectiles, ctx.events, scratch, dt, walls);

  // --- Séparation : plusieurs passes Jacobi sur une grille fine. ---
  const pushX = w.pushX;
  const pushY = w.pushY;
  ctx.grid.build(posX, posY, n);
  for (let pass = 0; pass < MOVEMENT.passesSeparation; pass++) {
    separationPass(w, ctx.grid, pass === 0);
    for (let i = 0; i < n; i++) {
      posX[i] = posX[i]! + pushX[i]!;
      posY[i] = posY[i]! + pushY[i]!;
    }
  }
  // Les murs ne se traversent pas.
  if (hasWalls) walls.resolve(posX, posY, radius, team, n);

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
    // Des vagues restent à venir : l'armée ennemie n'est pas encore détruite.
    const pending = w.wavesPending > 0;
    if (a === 0 && b === 0 && !pending) w.phase = PHASE_EGALITE;
    else if (a === 0) w.phase = PHASE_VICTOIRE_ENNEMI;
    else if (b === 0 && !pending) w.phase = PHASE_VICTOIRE_JOUEUR;
    // Chronomètre écoulé : victoire si l'objectif est de tenir, sinon égalité.
    else if (w.maxTime > 0 && w.time >= w.maxTime) w.phase = w.survive ? PHASE_VICTOIRE_JOUEUR : PHASE_EGALITE;
  }
}

/**
 * Tampons de la séparation, rangés dans l'ordre de la grille (case par case) : la boucle des paires
 * lit alors la mémoire en séquence au lieu de sauter d'une unité à l'autre. Agrandis seulement
 * quand l'effectif dépasse leur taille (jamais à chaque tick).
 */
let sepCap = 0;
let sepX = new Float32Array(0);
let sepY = new Float32Array(0);
let sepR = new Float32Array(0);
let sepM = new Float32Array(0);
let sepT = new Uint8Array(0);
let sepB = new Uint8Array(0);
let sepPX = new Float32Array(0);
let sepPY = new Float32Array(0);

function sepEnsure(n: number): void {
  if (n <= sepCap) return;
  sepCap = Math.max(n, sepCap * 2, 1024);
  sepX = new Float32Array(sepCap);
  sepY = new Float32Array(sepCap);
  sepR = new Float32Array(sepCap);
  sepM = new Float32Array(sepCap);
  sepT = new Uint8Array(sepCap);
  sepB = new Uint8Array(sepCap);
  sepPX = new Float32Array(sepCap);
  sepPY = new Float32Array(sepCap);
}

/**
 * Une passe de séparation : écrit dans pushX/pushY la correction de chaque unité,
 * proportionnelle à la masse de l'autre (les gros poussent les petits).
 *
 * Chaque paire n'est examinée qu'une fois : on parcourt les cases, et pour chaque unité
 * on teste les suivantes de sa case puis les 4 cases voisines « en avant »
 * (droite, bas-gauche, bas, bas-droite). Lecture seule des positions (Jacobi) et ordre
 * de parcours fixé par la grille : le résultat est déterministe.
 *
 * Étape 8 (mesuré) : les données sont d'abord recopiées dans l'ordre de la grille (rayon, masse,
 * équipe et position une seule fois par tick, positions à chaque passe), les plages des cases
 * voisines sont calculées une fois par case, puis les poussées sont rendues aux unités. Les
 * opérations et leur ordre sont inchangés : résultat identique au bit près
 * (`npm run sim:empreinte`).
 */
function separationPass(w: World, grid: SpatialGrid, first: boolean): void {
  const n = w.count;
  const pushX = w.pushX;
  const pushY = w.pushY;
  const cols = grid.cols;
  const rows = grid.rows;
  const cellStart = grid.cellStart;
  const cellItems = grid.cellItems;
  const stiffness = MOVEMENT.raideurSeparation;
  const braceMult = COMBAT.masseEnPosition;
  const total = cellStart[cols * rows]!;
  sepEnsure(total);
  const sx = sepX;
  const sy = sepY;
  const sr = sepR;
  const sm = sepM;
  const st = sepT;
  const sb = sepB;
  const spx = sepPX;
  const spy = sepPY;
  {
    const posX = w.posX;
    const posY = w.posY;
    for (let k = 0; k < total; k++) {
      const i = cellItems[k]!;
      sx[k] = posX[i]!;
      sy[k] = posY[i]!;
    }
    if (first) {
      const radius = w.radius;
      const mass = w.mass;
      const team = w.team;
      const braced = w.braced;
      for (let k = 0; k < total; k++) {
        const i = cellItems[k]!;
        sr[k] = radius[i]!;
        sm[k] = mass[i]!;
        st[k] = team[i]!;
        sb[k] = braced[i]!;
      }
    }
  }
  pushX.fill(0, 0, n);
  pushY.fill(0, 0, n);
  spx.fill(0, 0, total);
  spy.fill(0, 0, total);

  for (let cy = 0; cy < rows; cy++) {
    const lastRow = cy + 1 >= rows;
    for (let cx = 0; cx < cols; cx++) {
      const cell = cy * cols + cx;
      const start = cellStart[cell]!;
      const end = cellStart[cell + 1]!;
      if (start === end) continue;
      // Plages des 4 voisines en avant (vides hors de la grille) : droite, bas-gauche, bas, bas-droite.
      const right = cx + 1 < cols;
      const r0 = right ? cellStart[cell + 1]! : 0;
      const r1 = right ? cellStart[cell + 2]! : 0;
      const below = cell + cols;
      const bl0 = !lastRow && cx > 0 ? cellStart[below - 1]! : 0;
      const bl1 = !lastRow && cx > 0 ? cellStart[below]! : 0;
      const b0 = !lastRow ? cellStart[below]! : 0;
      const b1 = !lastRow ? cellStart[below + 1]! : 0;
      const br0 = !lastRow && right ? cellStart[below + 1]! : 0;
      const br1 = !lastRow && right ? cellStart[below + 2]! : 0;
      for (let a = start; a < end; a++) {
        const xi = sx[a]!;
        const yi = sy[a]!;
        const ri = sr[a]!;
        const ti = st[a]!;
        const mi0 = sm[a]!;
        const mib = sb[a] ? mi0 * braceMult : mi0;
        let px = 0;
        let py = 0;
        // 5 plages : reste de la case, puis 4 voisines en avant.
        for (let nb = 0; nb < 5; nb++) {
          const from = nb === 0 ? a + 1 : nb === 1 ? r0 : nb === 2 ? bl0 : nb === 3 ? b0 : br0;
          const to = nb === 0 ? end : nb === 1 ? r1 : nb === 2 ? bl1 : nb === 3 ? b1 : br1;
          for (let k = from; k < to; k++) {
            const dx = xi - sx[k]!;
            const dy = yi - sy[k]!;
            const minD = ri + sr[k]!;
            const d2 = dx * dx + dy * dy;
            if (d2 >= minD * minD) continue;
            // Face à un allié, une unité en position pèse plus lourd.
            const ally = st[k] === ti;
            const mi = ally ? mib : mi0;
            const mj = ally && sb[k] ? sm[k]! * braceMult : sm[k]!;
            const inv = stiffness / (mi + mj);
            if (d2 > 1e-10) {
              const d = Math.sqrt(d2);
              const f = (minD - d) / d;
              const fx = dx * f;
              const fy = dy * f;
              px += fx * mj * inv;
              py += fy * mj * inv;
              spx[k] = spx[k]! - fx * mi * inv;
              spy[k] = spy[k]! - fy * mi * inv;
            } else {
              // Superposition exacte : écartement déterministe selon l'ordre des index.
              const sgn = cellItems[a]! < cellItems[k]! ? minD : -minD;
              px += sgn * mj * inv;
              spx[k] = spx[k]! - sgn * mi * inv;
            }
          }
        }
        spx[a] = spx[a]! + px;
        spy[a] = spy[a]! + py;
      }
    }
  }
  for (let k = 0; k < total; k++) {
    const i = cellItems[k]!;
    pushX[i] = spx[k]!;
    pushY[i] = spy[k]!;
  }
}

/**
 * Cercles tombés (tick précédent) : tirage des barils (mémorisé, explosion après la grille)
 * puis de la mitose (deux Cercles naissent à la place du mort). Tirages dans l'ordre des morts.
 */
function resolveFallen(ctx: StepContext, fallen: number): void {
  const w = ctx.world;
  for (let f = 0; f < fallen; f++) {
    const t = w.fallenTeam[f]!;
    let flags = w.fallenSpawned[f]!;
    if (w.kegs[t]! > 0 && ctx.rng.next() < w.kegs[t]!) flags |= 2;
    w.fallenSpawned[f] = flags;
    if (w.mitosis[t]! > 0 && (flags & 1) === 0 && ctx.rng.next() < w.mitosis[t]!) {
      const x = w.fallenX[f]!;
      const y = w.fallenY[f]!;
      const off = UNITS[CIRCLE]!.rayon;
      for (let side = -1; side <= 1; side += 2) {
        if (w.count >= w.capacity) break;
        const j = w.add(CIRCLE, t, x, y + side * off, true);
        w.target[j] = -1;
        w.cooldown[j] = w.tInterval[t * KIND_COUNT + CIRCLE]!;
      }
    }
  }
}

/** Explosions des barils tirés dans resolveFallen (dégâts explosifs aux ennemis proches). */
function explodeKegs(ctx: StepContext, fallen: number): void {
  const w = ctx.world;
  const r = EFFETS.barils.rayon;
  for (let f = 0; f < fallen; f++) {
    if ((w.fallenSpawned[f]! & 2) === 0) continue;
    const t = w.fallenTeam[f]!;
    const x = w.fallenX[f]!;
    const y = w.fallenY[f]!;
    zoneDamage(w, ctx.teamGrid, ctx.scratch, EXPLOSIVE_KIND, EFFETS.barils.degats, 1 - t, x, y, r);
    ctx.events.explosion(x, y, t, r);
  }
}
