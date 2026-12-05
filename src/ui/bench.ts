import { SIM } from '../data/battle.ts';
import { BENCH } from '../data/settings.ts';

/** Lit ?bench=N dans l'adresse ; renvoie null si absent ou invalide. */
export function parseBenchParam(search: string): number | null {
  const raw = new URLSearchParams(search).get('bench');
  if (raw === null) return null;
  const n = Math.floor(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(SIM.maxUnits, Math.max(SIM.minUnits, n));
}

/** Lit ?bench=n48 (banc d'essai sur un niveau de campagne) ; renvoie l'identifiant ou null. */
export function parseBenchLevel(search: string): string | null {
  const raw = new URLSearchParams(search).get('bench');
  return raw !== null && /^n\d{2}$/.test(raw) ? raw : null;
}

export interface BenchResult {
  /** Niveau de campagne mesuré (?bench=n48), sinon absent (bataille de démonstration). */
  niveau?: string;
  unites: number;
  camera: string;
  dureeMesureS: number;
  imagesParSeconde: number;
  imageMedianeMs: number;
  image95eCentileMs: number;
  imagePireMs: number;
  simulationMsParTick: number;
  ticksParSeconde: number;
  ticksAbandonnes: number;
  /** Combat pendant la mesure : morts, projectiles en vol (maximum). */
  mortsPendantMesure: number;
  projectilesMax: number;
  resolution: string;
  gpu: string;
  coeursLogiques: number;
  navigateur: string;
}

export type BenchPhase = 'prechauffage' | 'mesure' | 'termine';

function percentile(sorted: Float64Array, p: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))));
  return sorted[i]!;
}

/**
 * Mesure : préchauffage, puis BENCH.measureS secondes de mesure des images
 * (temps entre deux requestAnimationFrame) et des ticks du worker.
 */
export class BenchRunner {
  phase: BenchPhase = 'prechauffage';
  readonly units: number;
  private startMs = -1;
  private measureStartMs = 0;
  private frames = 0;
  private readonly frameMs = new Float64Array(20000);
  private simMsWeighted = 0;
  private steps = 0;
  private droppedAtStart = -1;
  private droppedNow = 0;
  private tickStart = -1;
  private timeStart = 0;
  private tickEnd = 0;
  private timeEnd = 0;
  private deathsNow = 0;
  private deathsAtStart = -1;
  private projMax = 0;
  result: BenchResult | null = null;

  /** À appeler à chaque instantané : morts cumulées et projectiles en vol. */
  onCombat(deaths: number, projectiles: number): void {
    this.deathsNow = deaths;
    if (this.phase !== 'mesure') return;
    if (this.deathsAtStart < 0) this.deathsAtStart = deaths;
    if (projectiles > this.projMax) this.projMax = projectiles;
  }

  private readonly warmupS: number;
  private readonly measureS: number;

  constructor(units: number, warmupS: number = BENCH.warmupS, measureS: number = BENCH.measureS) {
    this.units = units;
    this.warmupS = warmupS;
    this.measureS = measureS;
  }

  /** Secondes restantes dans la phase courante. */
  remainingS(nowMs: number): number {
    if (this.startMs < 0) return this.warmupS;
    if (this.phase === 'prechauffage') return this.warmupS - (nowMs - this.startMs) / 1000;
    if (this.phase === 'mesure') return this.measureS - (nowMs - this.measureStartMs) / 1000;
    return 0;
  }

  /** À appeler à chaque instantané reçu. */
  onSnapshot(simMs: number, steps: number, dropped: number, tick: number, simTimeS: number): void {
    this.droppedNow = dropped;
    if (this.phase !== 'mesure') return;
    if (this.droppedAtStart < 0) this.droppedAtStart = dropped;
    // Rythme mesuré avec l'horloge du worker : insensible au retard de livraison des messages.
    if (this.tickStart < 0) {
      this.tickStart = tick;
      this.timeStart = simTimeS;
    }
    this.tickEnd = tick;
    this.timeEnd = simTimeS;
    this.simMsWeighted += simMs * steps;
    this.steps += steps;
  }

  /** À appeler à chaque image ; renvoie true quand la mesure vient de se terminer. */
  onFrame(nowMs: number, dtMs: number): boolean {
    if (this.startMs < 0) {
      this.startMs = nowMs;
      return false;
    }
    if (this.phase === 'prechauffage') {
      if (nowMs - this.startMs >= this.warmupS * 1000) {
        this.phase = 'mesure';
        this.measureStartMs = nowMs;
        this.droppedAtStart = this.droppedNow;
        this.deathsAtStart = this.deathsNow;
      }
      return false;
    }
    if (this.phase === 'mesure') {
      if (this.frames < this.frameMs.length) this.frameMs[this.frames] = dtMs;
      this.frames++;
      if (nowMs - this.measureStartMs >= this.measureS * 1000) {
        this.phase = 'termine';
        return true;
      }
    }
    return false;
  }

  finish(nowMs: number, info: { camera: string; resolution: string; gpu: string }): BenchResult {
    const dur = (nowMs - this.measureStartMs) / 1000;
    const n = Math.min(this.frames, this.frameMs.length);
    const sorted = this.frameMs.slice(0, n).sort();
    const r: BenchResult = {
      unites: this.units,
      camera: info.camera,
      dureeMesureS: round(dur, 2),
      imagesParSeconde: round(this.frames / dur, 1),
      imageMedianeMs: round(percentile(sorted, 0.5), 2),
      image95eCentileMs: round(percentile(sorted, 0.95), 2),
      imagePireMs: round(n > 0 ? sorted[n - 1]! : 0, 2),
      simulationMsParTick: round(this.steps > 0 ? this.simMsWeighted / this.steps : 0, 2),
      ticksParSeconde: round(
        this.timeEnd > this.timeStart ? (this.tickEnd - this.tickStart) / (this.timeEnd - this.timeStart) : 0,
        1,
      ),
      ticksAbandonnes: Math.max(0, this.droppedNow - this.droppedAtStart),
      mortsPendantMesure: Math.max(0, this.deathsNow - Math.max(0, this.deathsAtStart)),
      projectilesMax: this.projMax,
      resolution: info.resolution,
      gpu: info.gpu,
      coeursLogiques: navigator.hardwareConcurrency || 0,
      navigateur: navigator.userAgent,
    };
    this.result = r;
    return r;
  }
}

function round(v: number, d: number): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

/** Texte français du résultat. */
export function formatBenchResult(r: BenchResult): string {
  const fr = (v: number): string => v.toLocaleString('fr-FR');
  return [
    `${r.niveau !== undefined ? `Niveau ${r.niveau} (armée maximale) · ` : ''}Unités : ${fr(r.unites)} · caméra ${r.camera.toUpperCase()} · ${r.resolution}`,
    `Images/s moyennes : ${fr(r.imagesParSeconde)} (sur ${fr(r.dureeMesureS)} s)`,
    `Image : médiane ${fr(r.imageMedianeMs)} ms · 95e centile ${fr(r.image95eCentileMs)} ms · pire ${fr(r.imagePireMs)} ms`,
    `Simulation : ${fr(r.simulationMsParTick)} ms/tick · ${fr(r.ticksParSeconde)} ticks/s (cible ${SIM.tickHz}) · abandonnés : ${fr(r.ticksAbandonnes)}`,
    `Combat pendant la mesure : ${fr(r.mortsPendantMesure)} morts · jusqu'à ${fr(r.projectilesMax)} projectiles en vol`,
    `GPU : ${r.gpu}`,
    `Cœurs logiques : ${r.coeursLogiques}`,
    `Navigateur : ${r.navigateur}`,
  ].join('\n');
}
