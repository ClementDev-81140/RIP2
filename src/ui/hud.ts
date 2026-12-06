import { HUD } from '../data/settings.ts';

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e as T;
}

const fr = (v: number, digits = 0): string =>
  v.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/**
 * Compteurs à l'écran : images/s, unités, coût de simulation.
 * Les chiffres sont agrégés puis affichés toutes les HUD.refreshMs (évite de toucher au DOM à chaque image).
 */
export class Hud {
  private readonly fps = el('hud-fps');
  private readonly units = el('hud-unites');
  private readonly joueur = el('hud-joueur');
  private readonly ennemi = el('hud-ennemi');
  private readonly sim = el('hud-sim');
  private readonly gpu = el('hud-gpu');
  private readonly battle = el('hud-bataille');
  private readonly orders = el('hud-ordres');
  private readonly value = el('hud-valeur');
  private readonly projectiles = el('hud-projectiles');
  private battleAt = 0;

  private windowStart = -1;
  private frames = 0;
  private steps = 0;
  private simMsWeighted = 0;
  private lastTick = -1;
  private lastSimTime = 0;
  private ticksPerS = 0;
  /** Dernière valeur d'images/s affichée (lue par les tests). */
  lastFps = 0;

  setGpu(name: string): void {
    this.gpu.textContent = name;
    this.gpu.title = name;
  }

  setCounts(total: number, team0: number, team1: number): void {
    this.units.textContent = fr(total);
    this.joueur.textContent = `${fr(team0)} magenta`;
    this.ennemi.textContent = `${fr(team1)} cyan`;
  }

  setOrders(text: string): void {
    this.orders.textContent = text;
  }

  /** État de la bataille (rafraîchi au plus toutes les HUD.refreshMs). */
  setBattle(nowMs: number, timeS: number, phaseText: string, v0: number, s0: number, v1: number, s1: number, proj: number, force = false): void {
    if (!force && nowMs - this.battleAt < HUD.refreshMs) return;
    this.battleAt = nowMs;
    this.battle.textContent = `${phaseText} · ${fr(timeS, 1)} s`;
    this.value.textContent = `${fr(v0)}/${fr(s0)} · ${fr(v1)}/${fr(s1)}`;
    this.projectiles.textContent = fr(proj);
  }

  onSnapshot(simMs: number, steps: number, tick: number, simTimeS: number): void {
    this.simMsWeighted += simMs * steps;
    this.steps += steps;
    // Rythme réel des ticks, mesuré avec l'horloge du worker (fenêtre d'au moins 0,5 s).
    if (this.lastTick < 0 || tick < this.lastTick) {
      this.lastTick = tick;
      this.lastSimTime = simTimeS;
    } else if (simTimeS - this.lastSimTime >= 0.5) {
      this.ticksPerS = (tick - this.lastTick) / (simTimeS - this.lastSimTime);
      this.lastTick = tick;
      this.lastSimTime = simTimeS;
    }
  }

  onFrame(nowMs: number, paused: boolean): void {
    if (this.windowStart < 0) this.windowStart = nowMs;
    this.frames++;
    const elapsed = nowMs - this.windowStart;
    if (elapsed < HUD.refreshMs) return;
    this.lastFps = this.frames / (elapsed / 1000);
    this.fps.textContent = fr(this.lastFps);
    if (paused) {
      this.sim.textContent = 'en pause';
    } else {
      const ms = this.steps > 0 ? this.simMsWeighted / this.steps : 0;
      this.sim.textContent = `${fr(ms, 1)} ms/tick · ${fr(this.ticksPerS)} ticks/s`;
    }
    this.windowStart = nowMs;
    this.frames = 0;
    this.steps = 0;
    this.simMsWeighted = 0;
  }
}
