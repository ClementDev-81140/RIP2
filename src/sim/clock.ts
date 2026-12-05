/**
 * Horloge à pas fixe : convertit du temps réel écoulé en nombre de ticks à simuler.
 * Le reste est accumulé ; au-delà de maxSteps, le retard est abandonné.
 */
export class FixedClock {
  readonly stepMs: number;
  readonly maxSteps: number;
  private accMs = 0;
  /** Ticks abandonnés depuis la création (machine trop lente). */
  droppedSteps = 0;

  constructor(hz: number, maxSteps: number) {
    this.stepMs = 1000 / hz;
    this.maxSteps = maxSteps;
  }

  /** Ajoute le temps écoulé (ms) et renvoie le nombre de ticks à exécuter maintenant. */
  advance(elapsedMs: number): number {
    if (elapsedMs > 0) this.accMs += elapsedMs;
    // Petite tolérance : 1000/30 n'est pas exact en flottant.
    let steps = Math.floor((this.accMs + 1e-6) / this.stepMs);
    this.accMs = Math.max(0, this.accMs - steps * this.stepMs);
    if (steps > this.maxSteps) {
      this.droppedSteps += steps - this.maxSteps;
      steps = this.maxSteps;
    }
    return steps;
  }

  /** Temps restant avant le prochain tick (ms). */
  msUntilNextStep(): number {
    return Math.max(0, this.stepMs - this.accMs);
  }

  reset(): void {
    this.accMs = 0;
    this.droppedSteps = 0;
  }
}
