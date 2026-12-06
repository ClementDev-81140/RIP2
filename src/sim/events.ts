/** Événements visuels produits par la simulation (morts, explosions) pour les particules. */
export const EV_MORT = 0;
export const EV_EXPLOSION = 1;
/** Pouvoir du mode Commandement : paramètre = rayon, drapeau = index dans POUVOIRS_IDS. */
export const EV_POUVOIR = 2;
/** Flottants par événement : type, x, y, équipe, paramètre (forme ou rayon), Roi. */
export const EVENT_FLOATS = 6;

/**
 * Tampon d'événements à capacité fixe. Au-delà, les événements sont ignorés
 * (purement visuel : la simulation n'en dépend pas).
 */
export class EventBuffer {
  readonly data: Float32Array;
  readonly capacity: number;
  count = 0;

  constructor(capacity: number) {
    this.capacity = capacity;
    this.data = new Float32Array(capacity * EVENT_FLOATS);
  }

  private push(type: number, x: number, y: number, team: number, param: number, flag: number): void {
    if (this.count >= this.capacity) return;
    const o = this.count++ * EVENT_FLOATS;
    const d = this.data;
    d[o] = type;
    d[o + 1] = x;
    d[o + 2] = y;
    d[o + 3] = team;
    d[o + 4] = param;
    d[o + 5] = flag;
  }

  death(x: number, y: number, team: number, kind: number, king: number): void {
    this.push(EV_MORT, x, y, team, kind, king);
  }

  explosion(x: number, y: number, team: number, radius: number): void {
    this.push(EV_EXPLOSION, x, y, team, radius, 0);
  }

  power(x: number, y: number, team: number, radius: number, power: number): void {
    this.push(EV_POUVOIR, x, y, team, radius, power);
  }

  clear(): void {
    this.count = 0;
  }
}
