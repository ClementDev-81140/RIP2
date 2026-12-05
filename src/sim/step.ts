import { MOVEMENT } from '../data/units.ts';
import { TEAM_PLAYER } from '../data/colors.ts';
import type { SpatialGrid } from './grid.ts';
import type { World } from './world.ts';

/**
 * Un tick de simulation (étape 1 : marche + séparation, sans combat).
 *
 * 1. Chaque armée marche vers l'autre, en convergeant doucement vers son centre.
 * 2. La grille spatiale est reconstruite.
 * 3. Séparation de type Jacobi : chaque unité calcule sa poussée à partir des positions
 *    du début de la passe, puis toutes les poussées sont appliquées. Le résultat ne dépend
 *    donc pas de l'ordre de parcours. Seules des opérations IEEE exactes (+ - * / sqrt)
 *    influencent les positions : même graine = même résultat.
 *
 * Aucune allocation : uniquement des variables locales et les tableaux du monde.
 */
export function stepWorld(w: World, grid: SpatialGrid, dt: number): void {
  const n = w.count;
  const posX = w.posX;
  const posY = w.posY;
  const velX = w.velX;
  const velY = w.velY;
  const prevX = w.prevX;
  const prevY = w.prevY;
  const team = w.team;
  const radius = w.radius;
  const maxSpeed = w.maxSpeed;
  const pushX = w.pushX;
  const pushY = w.pushY;

  // --- Centre vertical de chaque armée. ---
  let sumY0 = 0;
  let sumY1 = 0;
  let n0 = 0;
  let n1 = 0;
  for (let i = 0; i < n; i++) {
    if (team[i] === TEAM_PLAYER) {
      sumY0 += posY[i]!;
      n0++;
    } else {
      sumY1 += posY[i]!;
      n1++;
    }
  }
  const centerY0 = n0 > 0 ? sumY0 / n0 : 0;
  const centerY1 = n1 > 0 ? sumY1 / n1 : 0;

  // --- Marche. ---
  const blend = Math.min(1, MOVEMENT.acceleration * dt);
  const conv = MOVEMENT.convergence;
  const convMax = MOVEMENT.convergenceMax;
  for (let i = 0; i < n; i++) {
    const x = posX[i]!;
    const y = posY[i]!;
    prevX[i] = x;
    prevY[i] = y;
    const isPlayer = team[i] === TEAM_PLAYER;
    const forward = isPlayer ? 1 : -1;
    // Décalage latéral de toute l'armée (écart entre les deux centres) : l'armée glisse
    // vers l'adversaire sans se comprimer sur elle-même.
    let lateral = (isPlayer ? centerY1 - centerY0 : centerY0 - centerY1) * conv;
    if (lateral > convMax) lateral = convMax;
    else if (lateral < -convMax) lateral = -convMax;
    const invLen = 1 / Math.sqrt(1 + lateral * lateral);
    const s = maxSpeed[i]!;
    const vx = velX[i]! + (forward * invLen * s - velX[i]!) * blend;
    const vy = velY[i]! + (lateral * invLen * s - velY[i]!) * blend;
    posX[i] = x + vx * dt;
    posY[i] = y + vy * dt;
  }

  // --- Grille spatiale. ---
  grid.build(posX, posY, n);

  // --- Séparation : plusieurs passes Jacobi sur la même grille. ---
  const passes = MOVEMENT.passesSeparation;
  for (let pass = 0; pass < passes; pass++) {
    separationPass(w, grid);
    for (let i = 0; i < n; i++) {
      posX[i] = posX[i]! + pushX[i]!;
      posY[i] = posY[i]! + pushY[i]!;
    }
  }

  // --- Application, bornes du champ, vitesse effective. ---
  const invDt = 1 / dt;
  const minX = w.minX;
  const maxX = w.maxX;
  const minY = w.minY;
  const maxY = w.maxY;
  for (let i = 0; i < n; i++) {
    const r = radius[i]!;
    let x = posX[i]!;
    let y = posY[i]!;
    if (x < minX + r) x = minX + r;
    else if (x > maxX - r) x = maxX - r;
    if (y < minY + r) y = minY + r;
    else if (y > maxY - r) y = maxY - r;
    posX[i] = x;
    posY[i] = y;
    // Vitesse effective : une unité bloquée ralentit réellement.
    velX[i] = (x - prevX[i]!) * invDt;
    velY[i] = (y - prevY[i]!) * invDt;
  }

  w.tick++;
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
        const mi = mass[i]!;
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
            const mj = mass[j]!;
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
