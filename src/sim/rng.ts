/**
 * Générateur pseudo-aléatoire à graine (mulberry32).
 * Entiers 32 bits uniquement : résultat identique sur tous les moteurs JS.
 */
export class Rng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Entier non signé 32 bits. */
  nextU32(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  /** Réel dans [0, 1). */
  next(): number {
    return this.nextU32() / 4294967296;
  }

  /** Réel dans [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }
}
