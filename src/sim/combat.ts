import { CHARGE, COMBAT, PROJECTILES, PROJ_BOULET, PROJ_CARREAU, PROJ_FLECHE } from '../data/combat.ts';
import { COMMANDEMENT } from '../data/commandement.ts';
import { EFFETS } from '../data/skills.ts';
import { DAMAGE_MULT, KIND_COUNT, MAX_UNIT_RADIUS, UNITS } from '../data/units.ts';
import type { EventBuffer } from './events.ts';
import type { Projectiles } from './projectiles.ts';
import type { Rng } from './rng.ts';
import type { TeamGrid } from './teamgrid.ts';
import type { Walls } from './walls.ts';
import type { World } from './world.ts';

// Constantes par forme, en tableaux typés pour la boucle chaude.
export const ATK_MELEE = 0;
export const ATK_ZONE_MELEE = 1;
export const ATK_FLECHE = 2;
export const ATK_BOULET = 3;
export const ATK_CARREAU = 4;
const SHIELD_MULT = COMMANDEMENT.pouvoirs.rempart.degatsSubis;
const ATK_CODES = { melee: ATK_MELEE, zoneMelee: ATK_ZONE_MELEE, fleche: ATK_FLECHE, boulet: ATK_BOULET, carreau: ATK_CARREAU };

export const K_RANGE = Float32Array.from(UNITS, (u) => u.portee);
export const K_INTERVAL = Float32Array.from(UNITS, (u) => u.intervalle);
export const K_DAMAGE = Float32Array.from(UNITS, (u) => u.degats);
export const K_ZONE = Float32Array.from(UNITS, (u) => u.rayonZone);
export const K_PIERCE = Uint8Array.from(UNITS, (u) => u.perforation);
export const K_ATTACK = Uint8Array.from(UNITS, (u) => ATK_CODES[u.attaque]);
export const K_RANGED = Uint8Array.from(UNITS, (u) => (u.attaque === 'fleche' || u.attaque === 'boulet' || u.attaque === 'carreau' ? 1 : 0));
/** Formes qui répartissent leur tir selon les dégâts déjà en vol (tir de flèches, une cible par tir). */
export const K_SPREAD_FIRE = Uint8Array.from(UNITS, (u) => (u.attaque === 'fleche' ? 1 : 0));
export const K_CHARGE = Uint8Array.from(UNITS, (u) => (u.charge ? 1 : 0));
/** Unités lourdes ou d'élite (agrippement, primes). */
export const K_HEAVY = Uint8Array.from(UNITS, (u) => (u.categorie !== 'base' ? 1 : 0));
/** Multiplicateur contre les structures (murs, portes). */
export const K_STRUCT = Float32Array.from(UNITS, (u) => u.bonusStructures);
/** Forme dont les multiplicateurs servent aux explosions de barils (dégâts explosifs). */
export const EXPLOSIVE_KIND = Math.max(0, UNITS.findIndex((u) => u.typeDegats === 'explosif'));

/** Nature d'un coup (pavois : projectiles ; épines : mêlée). */
export const HIT_MELEE = 1;
export const HIT_PROJ = 2;

/** Tampons de travail partagés (alloués une fois). */
export class CombatScratch {
  readonly hits = new Int32Array(8192);
  readonly order = new Float32Array(8192);
  readonly point = new Float64Array(2);
  /** Sources d'auras de l'arbre (bastion, effroi), listées à chaque tick. */
  readonly srcX = new Float32Array(1024);
  readonly srcY = new Float32Array(1024);
  readonly srcV = new Float32Array(1024);
  readonly srcTeam = new Uint8Array(1024);
  readonly srcType = new Uint8Array(1024);
  readonly srcUnit = new Int32Array(1024);
}

/**
 * Choisit la cible de l'unité i : l'ennemi vivant le plus proche dans le rayon de recherche.
 * Sinon, mémorise le centre du groupe ennemi le plus proche comme point d'approche.
 */
export function findTarget(w: World, tg: TeamGrid, i: number, scratch: CombatScratch): number {
  const enemy = 1 - w.team[i]!;
  const x = w.posX[i]!;
  const y = w.posY[i]!;
  const k = w.kind[i]!;
  const r = Math.max(w.tRange[w.team[i]! * KIND_COUNT + k]! + w.radius[i]! + MAX_UNIT_RADIUS, COMBAT.rayonEngagement);
  // Les archers évitent les ennemis déjà condamnés par des flèches en vol, s'ils ont mieux.
  let j = K_SPREAD_FIRE[k] === 1 ? tg.nearest(enemy, x, y, r, w.posX, w.posY, w.hp, w.incoming) : -1;
  if (j < 0) j = tg.nearest(enemy, x, y, r, w.posX, w.posY, w.hp);
  if (j >= 0) {
    w.hasApproach[i] = 0;
    return j;
  }
  if (tg.nearestGroup(enemy, x, y, scratch.point)) {
    w.approachX[i] = scratch.point[0]!;
    w.approachY[i] = scratch.point[1]!;
    w.hasApproach[i] = 1;
  } else {
    w.hasApproach[i] = 0;
  }
  return -1;
}

/** Ralentit l'unité j de `frac` pendant `dur` s (le plus fort ralentissement en cours l'emporte). */
export function slow(w: World, j: number, frac: number, dur: number): void {
  if (w.slowT[j]! <= 0 || frac > w.slowF[j]!) w.slowF[j] = frac;
  if (dur > w.slowT[j]!) w.slowT[j] = dur;
}

/**
 * Inflige `amount` (avant multiplicateurs) de la forme `attKind` (équipe `attTeam`) à l'unité j.
 * `attacker` : index de l'attaquant au contact (épines), -1 sinon. Renvoie faux si un pavois a bloqué.
 * Sans compétence, tous les facteurs valent exactement 1 : résultat identique aux étapes précédentes.
 */
export function hit(w: World, attKind: number, attTeam: number, amount: number, j: number, attacker: number, flags: number): boolean {
  if ((flags & HIT_PROJ) !== 0 && w.pavise[j]! > 0) {
    w.pavise[j] = w.pavise[j]! - 1;
    return false;
  }
  const tj = w.team[j]!;
  const kj = w.kind[j]!;
  let d = amount * DAMAGE_MULT[attKind * KIND_COUNT + kj]! * w.guard[j]!;
  if (w.king[j] === 1) d *= w.kingArmor[tj]!;
  // Rempart (Commandement) : dégâts subis réduits pendant quelques secondes.
  if (w.shieldUntil[j]! > w.tick) d *= SHIELD_MULT;
  w.hp[j] = w.hp[j]! - d;
  if (attacker >= 0 && (flags & HIT_MELEE) !== 0) {
    const thorns = w.tFx.epines[tj * KIND_COUNT + kj]!;
    if (thorns > 0) w.hp[attacker] = w.hp[attacker]! - d * thorns;
  }
  const latch = w.tFx.agrippement[attTeam * KIND_COUNT + attKind]!;
  if (latch > 0 && K_HEAVY[kj] === 1) slow(w, j, latch, EFFETS.agrippement.duree);
  return true;
}

/** Dégâts de zone autour de (x, y) sur les ennemis de `team`. */
export function zoneDamage(
  w: World,
  tg: TeamGrid,
  scratch: CombatScratch,
  attKind: number,
  amount: number,
  enemyTeam: number,
  x: number,
  y: number,
  radius: number,
  attacker = -1,
  flags = 0,
): void {
  // On inclut les unités dont le bord touche la zone.
  const n = tg.query(enemyTeam, x, y, radius + MAX_UNIT_RADIUS, w.posX, w.posY, w.hp, scratch.hits);
  for (let a = 0; a < n; a++) {
    const j = scratch.hits[a]!;
    const dx = w.posX[j]! - x;
    const dy = w.posY[j]! - y;
    const reach = radius + w.radius[j]!;
    if (dx * dx + dy * dy <= reach * reach) hit(w, attKind, 1 - enemyTeam, amount, j, attacker, flags);
  }
}

/**
 * L'unité i attaque la cible t. (ux, uy) : direction unitaire vers t ; dist : distance des centres.
 */
export function attack(
  w: World,
  tg: TeamGrid,
  proj: Projectiles,
  rng: Rng,
  scratch: CombatScratch,
  i: number,
  t: number,
  ux: number,
  uy: number,
  dist: number,
): void {
  const k = w.kind[i]!;
  const team = w.team[i]!;
  const o = team * KIND_COUNT + k;
  const amount = w.tDamage[o]! * w.dmgMult[i]!;
  switch (K_ATTACK[k]) {
    case ATK_MELEE: {
      if (w.charged[i]) {
        // Coup de charge : dégâts multipliés et recul de la cible, selon les masses.
        // Lance : les premiers coups de charge sont renforcés et ne déchargent pas tout de suite.
        const lance = w.lanceLeft[i]! > 0;
        hit(w, k, team, amount * CHARGE.degats * (lance ? EFFETS.lance.degats : 1), t, i, HIT_MELEE);
        const mi = w.mass[i]!;
        const share = ((lance ? CHARGE.recul * EFFETS.lance.recul : CHARGE.recul) * mi) / (mi + w.mass[t]!);
        w.kickX[t] = w.kickX[t]! + ux * share;
        w.kickY[t] = w.kickY[t]! + uy * share;
        if (lance) w.lanceLeft[i] = w.lanceLeft[i]! - 1;
        if (w.lanceLeft[i] === 0) {
          w.charged[i] = 0;
          w.chargeDist[i] = 0;
        }
        // Baptême du sang : cadence accrue après le coup de charge.
        if (w.tFx.bapteme[o]! > 0) w.frenzyT[i] = EFFETS.bapteme.duree;
      } else {
        hit(w, k, team, amount, t, i, HIT_MELEE);
      }
      break;
    }
    case ATK_ZONE_MELEE:
      zoneDamage(w, tg, scratch, k, amount, 1 - team, w.posX[t]!, w.posY[t]!, w.tZone[o]!, i, HIT_MELEE);
      break;
    case ATK_FLECHE:
    case ATK_BOULET: {
      const spec = K_ATTACK[k] === ATK_FLECHE ? PROJECTILES.fleche : PROJECTILES.boulet;
      const type = K_ATTACK[k] === ATK_FLECHE ? PROJ_FLECHE : PROJ_BOULET;
      // Visée anticipée au point d'interception, puis dispersion à graine.
      const r = w.radius[i]!;
      const sx = w.posX[i]! + ux * r;
      const sy = w.posY[i]! + uy * r;
      const flight = interceptTime(w.posX[t]! - sx, w.posY[t]! - sy, w.velX[t]!, w.velY[t]!, spec.vitesse);
      const spread = COMBAT.dispersionTir * dist;
      const ex = w.posX[t]! + w.velX[t]! * flight + rng.range(-spread, spread);
      const ey = w.posY[t]! + w.velY[t]! * flight + rng.range(-spread, spread);
      if (type === PROJ_FLECHE) {
        // Dégâts attendus réservés sur la cible jusqu'à l'impact (répartition du tir).
        const expected = amount * DAMAGE_MULT[k * KIND_COUNT + w.kind[t]!]!;
        if (proj.spawnArc(type, team, k, amount, sx, sy, ex, ey, spec.vitesse, t, expected)) {
          w.incoming[t] = w.incoming[t]! + expected;
        }
      } else {
        proj.spawnArc(type, team, k, amount, sx, sy, ex, ey, spec.vitesse);
      }
      break;
    }
    case ATK_CARREAU: {
      const flight = interceptTime(
        w.posX[t]! - w.posX[i]!,
        w.posY[t]! - w.posY[i]!,
        w.velX[t]!,
        w.velY[t]!,
        PROJECTILES.carreau.vitesse,
      );
      let dx = w.posX[t]! + w.velX[t]! * flight - w.posX[i]!;
      let dy = w.posY[t]! + w.velY[t]! * flight - w.posY[i]!;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 1e-6) {
        dx /= len;
        dy /= len;
      } else {
        dx = ux;
        dy = uy;
      }
      const r = w.radius[i]!;
      const maxDist = w.tRange[o]! * PROJECTILES.carreau.porteeMax + r;
      proj.spawnBolt(team, k, amount, w.posX[i]! + dx * r, w.posY[i]! + dy * r, dx, dy, maxDist, K_PIERCE[k]!);
      break;
    }
  }
}

/**
 * L'unité i frappe le bloc de mur c (assaut d'une ville). Mêlée : coup direct (x bonus contre les
 * structures) ; tir en cloche : projectile visant le centre du bloc ; carreau : tir rectiligne.
 */
export function attackWall(
  w: World,
  walls: Walls,
  proj: Projectiles,
  events: EventBuffer,
  i: number,
  c: number,
): void {
  const k = w.kind[i]!;
  const team = w.team[i]!;
  const o = team * KIND_COUNT + k;
  const amount = w.tDamage[o]! * w.dmgMult[i]!;
  const cx = walls.centerX(c);
  const cy = walls.centerY(c);
  const x = w.posX[i]!;
  const y = w.posY[i]!;
  switch (K_ATTACK[k]) {
    case ATK_MELEE:
      walls.damage(c, amount * K_STRUCT[k]!, events);
      break;
    case ATK_ZONE_MELEE:
      walls.damageZone(team, cx, cy, w.tZone[o]!, amount * K_STRUCT[k]!, events);
      break;
    case ATK_FLECHE:
    case ATK_BOULET: {
      const fleche = K_ATTACK[k] === ATK_FLECHE;
      const spec = fleche ? PROJECTILES.fleche : PROJECTILES.boulet;
      const p = proj.spawnArc(fleche ? PROJ_FLECHE : PROJ_BOULET, team, k, amount, x, y, cx, cy, spec.vitesse);
      if (p) proj.wall[proj.count - 1] = c;
      break;
    }
    case ATK_CARREAU: {
      let dx = cx - x;
      let dy = cy - y;
      const len = Math.sqrt(dx * dx + dy * dy);
      dx = len > 1e-6 ? dx / len : 1;
      dy = len > 1e-6 ? dy / len : 0;
      proj.spawnBolt(team, k, amount, x, y, dx, dy, w.tRange[o]! * PROJECTILES.carreau.porteeMax, K_PIERCE[k]!);
      break;
    }
  }
}

/**
 * Temps au bout duquel un projectile de vitesse `speed`, parti de l'origine, rejoint une cible
 * en (dx, dy) qui se déplace à (vx, vy) : plus petite racine positive de |D + V t| = speed · t.
 * Sans solution (cible plus rapide que le projectile), on vise sa position actuelle.
 */
export function interceptTime(dx: number, dy: number, vx: number, vy: number, speed: number): number {
  const a = vx * vx + vy * vy - speed * speed;
  const b = 2 * (dx * vx + dy * vy);
  const c = dx * dx + dy * dy;
  const direct = Math.sqrt(c) / speed;
  if (Math.abs(a) < 1e-9) return b < 0 ? -c / b : direct;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return direct;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / (2 * a);
  const t2 = (-b + sq) / (2 * a);
  const lo = Math.min(t1, t2);
  const hi = Math.max(t1, t2);
  const t = lo > 0 ? lo : hi;
  return t > 0 ? t : direct;
}

/** Fait avancer tous les projectiles d'un tick et applique leurs impacts. */
export function updateProjectiles(
  w: World,
  tg: TeamGrid,
  proj: Projectiles,
  events: EventBuffer,
  scratch: CombatScratch,
  dt: number,
  walls: Walls | null = null,
): void {
  const fx = w.tFx;
  const n = proj.count;
  const posX = w.posX;
  const posY = w.posY;
  for (let p = 0; p < n; p++) {
    if (!proj.live[p]) continue;
    const x = proj.x[p]!;
    const y = proj.y[p]!;
    proj.prevX[p] = x;
    proj.prevY[p] = y;
    const team = proj.team[p]!;
    const enemy = 1 - team;
    const kind = proj.kind[p]!;
    const o = team * KIND_COUNT + kind;
    if (proj.type[p] === PROJ_CARREAU) {
      // Segment parcouru pendant ce tick ; chaque ennemi dont le centre se projette dans
      // le segment et qui est assez proche de la trajectoire est traversé (une seule fois).
      const step = PROJECTILES.carreau.vitesse * dt;
      const dx = proj.dirX[p]!;
      const dy = proj.dirY[p]!;
      const half = step / 2;
      const n2 = tg.query(enemy, x + dx * half, y + dy * half, half + MAX_UNIT_RADIUS + 0.5, posX, posY, w.hp, scratch.hits);
      let m = 0;
      for (let a = 0; a < n2; a++) {
        const j = scratch.hits[a]!;
        const rx = posX[j]! - x;
        const ry = posY[j]! - y;
        const s = rx * dx + ry * dy;
        if (s < 0 || s >= step) continue;
        const perp = rx * dy - ry * dx;
        const reach = w.radius[j]! + PROJECTILES.carreau.rayonImpact;
        if (perp * perp > reach * reach) continue;
        // Tri par insertion selon l'avancée le long du segment (les plus proches d'abord).
        let b = m++;
        while (b > 0 && scratch.order[b - 1]! > s) {
          scratch.order[b] = scratch.order[b - 1]!;
          scratch.hits[n2 + b] = scratch.hits[n2 + b - 1]!;
          b--;
        }
        scratch.order[b] = s;
        scratch.hits[n2 + b] = j;
        if (n2 + m >= scratch.hits.length) break;
      }
      for (let b = 0; b < m && proj.pierce[p]! > 0; b++) {
        hit(w, kind, team, proj.damage[p]!, scratch.hits[n2 + b]!, -1, HIT_PROJ);
        proj.pierce[p] = proj.pierce[p]! - 1;
      }
      proj.x[p] = x + dx * step;
      proj.y[p] = y + dy * step;
      // Un carreau s'arrête sur un mur ennemi (et l'endommage), ou sur un bâtiment / rocher (intacts).
      if (walls !== null && walls.any && proj.pierce[p]! > 0) {
        const c = walls.cellAt(proj.x[p]!, proj.y[p]!);
        if (walls.attackableBy(team, c)) {
          walls.damage(c, proj.damage[p]! * K_STRUCT[kind]!, events);
          proj.live[p] = 0;
          continue;
        }
        if (walls.blocksShot(team, c)) {
          proj.live[p] = 0;
          continue;
        }
      }
      proj.traveled[p] = proj.traveled[p]! + step;
      if (proj.pierce[p] === 0 || proj.traveled[p]! >= proj.maxDist[p]!) proj.live[p] = 0;
      continue;
    }
    // Tir en cloche.
    const time = proj.time[p]! + dt;
    proj.time[p] = time;
    const dur = proj.duration[p]!;
    const s = time >= dur ? 1 : time / dur;
    const sx = proj.startX[p]!;
    const sy = proj.startY[p]!;
    const ex = proj.endX[p]!;
    const ey = proj.endY[p]!;
    proj.x[p] = sx + (ex - sx) * s;
    proj.y[p] = sy + (ey - sy) * s;
    const isArrow = proj.type[p] === PROJ_FLECHE;
    const arc = isArrow ? PROJECTILES.fleche.arc : PROJECTILES.boulet.arc;
    const len = Math.sqrt((ex - sx) * (ex - sx) + (ey - sy) * (ey - sy));
    proj.z[p] = arc * len * 4 * s * (1 - s);
    if (s < 1) continue;
    proj.live[p] = 0;
    const wallCell = proj.wall[p]!;
    if (isArrow && wallCell >= 0) {
      // Flèche tirée sur un mur.
      if (walls !== null) walls.damage(wallCell, proj.damage[p]! * K_STRUCT[kind]!, events);
      continue;
    }
    if (isArrow) {
      const aimed = proj.target[p]!;
      if (aimed >= 0) {
        const left = w.incoming[aimed]! - proj.expected[p]!;
        w.incoming[aimed] = left > 0 ? left : 0;
      }
      // La flèche touche l'ennemi vivant le plus proche du point d'impact, s'il est assez près.
      const tol = PROJECTILES.fleche.rayonImpact;
      const n2 = tg.query(enemy, ex, ey, tol + MAX_UNIT_RADIUS, posX, posY, w.hp, scratch.hits);
      let best = -1;
      let bestD = Infinity;
      for (let a = 0; a < n2; a++) {
        const j = scratch.hits[a]!;
        const ddx = posX[j]! - ex;
        const ddy = posY[j]! - ey;
        const d = Math.sqrt(ddx * ddx + ddy * ddy) - w.radius[j]!;
        if (d <= tol && d < bestD) {
          bestD = d;
          best = j;
        }
      }
      if (best >= 0 && hit(w, kind, team, proj.damage[p]!, best, -1, HIT_PROJ)) {
        // Flèches barbelées, enflammées, perçantes.
        const barbed = fx.barbelees[o]!;
        if (barbed > 0) slow(w, best, barbed, EFFETS.barbelees.duree);
        const burn = fx.brulure[o]!;
        if (burn > 0) {
          w.burnT[best] = EFFETS.brulure.duree;
          if (burn > w.burnDps[best]!) w.burnDps[best] = burn;
        }
        const pierce = fx.percantes[o]!;
        if (pierce > 0) {
          const r2 = EFFETS.percantes.rayon;
          const n3 = tg.query(enemy, ex, ey, r2 + MAX_UNIT_RADIUS, posX, posY, w.hp, scratch.hits);
          let second = -1;
          let secondD = Infinity;
          for (let a = 0; a < n3; a++) {
            const j = scratch.hits[a]!;
            if (j === best) continue;
            const ddx = posX[j]! - ex;
            const ddy = posY[j]! - ey;
            const d = Math.sqrt(ddx * ddx + ddy * ddy) - w.radius[j]!;
            if (d <= r2 && (d < secondD || (d === secondD && j < second))) {
              secondD = d;
              second = j;
            }
          }
          if (second >= 0) hit(w, kind, team, proj.damage[p]! * pierce, second, -1, HIT_PROJ);
        }
      }
    } else {
      const zone = w.tZone[o]!;
      zoneDamage(w, tg, scratch, kind, proj.damage[p]!, enemy, ex, ey, zone, -1, HIT_PROJ);
      if (walls !== null && walls.any) walls.damageZone(team, ex, ey, zone, proj.damage[p]! * K_STRUCT[kind]!, events);
      events.explosion(ex, ey, team, zone);
    }
  }
}
