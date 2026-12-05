import { MOVEMENT, UNITS } from '../data/units.ts';

/**
 * État de toutes les unités, en structure de tableaux (SoA).
 * Tout est alloué une seule fois à la construction : aucun objet par soldat.
 */
export class World {
  readonly capacity: number;
  count = 0;
  tick = 0;

  // Position et vitesse courantes.
  readonly posX: Float32Array;
  readonly posY: Float32Array;
  readonly velX: Float32Array;
  readonly velY: Float32Array;
  // Position au tick précédent (interpolation du rendu).
  readonly prevX: Float32Array;
  readonly prevY: Float32Array;
  // Constantes par unité, recopiées depuis src/data à l'apparition (accès rapide).
  readonly kind: Uint8Array;
  readonly team: Uint8Array;
  readonly radius: Float32Array;
  readonly maxSpeed: Float32Array;
  readonly mass: Float32Array;
  // Tampons de travail de la séparation.
  readonly pushX: Float32Array;
  readonly pushY: Float32Array;

  // Limites du champ de bataille.
  minX = -100;
  maxX = 100;
  minY = -100;
  maxY = 100;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.posX = new Float32Array(capacity);
    this.posY = new Float32Array(capacity);
    this.velX = new Float32Array(capacity);
    this.velY = new Float32Array(capacity);
    this.prevX = new Float32Array(capacity);
    this.prevY = new Float32Array(capacity);
    this.kind = new Uint8Array(capacity);
    this.team = new Uint8Array(capacity);
    this.radius = new Float32Array(capacity);
    this.maxSpeed = new Float32Array(capacity);
    this.mass = new Float32Array(capacity);
    this.pushX = new Float32Array(capacity);
    this.pushY = new Float32Array(capacity);
  }

  setBounds(minX: number, minY: number, maxX: number, maxY: number): void {
    this.minX = minX;
    this.minY = minY;
    this.maxX = maxX;
    this.maxY = maxY;
  }

  clear(): void {
    this.count = 0;
    this.tick = 0;
  }

  /** Ajoute une unité et renvoie son index. */
  add(kind: number, team: number, x: number, y: number): number {
    if (this.count >= this.capacity) throw new Error('Capacité du monde dépassée');
    const def = UNITS[kind];
    if (!def) throw new Error(`Type d'unité inconnu : ${kind}`);
    const i = this.count++;
    this.posX[i] = x;
    this.posY[i] = y;
    this.prevX[i] = x;
    this.prevY[i] = y;
    this.velX[i] = 0;
    this.velY[i] = 0;
    this.kind[i] = kind;
    this.team[i] = team;
    this.radius[i] = def.rayon;
    this.maxSpeed[i] = def.vitesse * MOVEMENT.echelleVitesse;
    this.mass[i] = def.masse;
    return i;
  }
}
