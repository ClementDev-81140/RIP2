// Sons WebAudio (étape 8) : synthèse au vol (oscillateurs et bruit), aucun fichier son.
// Le contexte audio n'est créé qu'au premier geste du joueur (règle des navigateurs). WebAudio
// fonctionne en HTTP simple (pas besoin de contexte sécurisé).
import { MIXAGE, SONS, type SoundDef, type SoundId } from '../data/sons.ts';
import type { Options } from '../data/options.ts';
import { busGain } from '../progress/options.ts';
import { EVENT_FLOATS, EV_EXPLOSION, EV_MORT, EV_POUVOIR } from '../sim/events.ts';
import { H_EVENT_COUNT, H_EVENT_OFFSET, H_PROJ_COUNT } from '../sim/protocol.ts';

type Ctx = AudioContext;

/** Sons de bataille à jouer d'après un instantané (logique pure, testée sans WebAudio). */
export interface SnapshotSounds {
  /** Morts (0 = pas de choc) et gain du choc. */
  morts: number;
  explosions: number;
  rois: number;
  pouvoirs: number;
  volee: boolean;
}

/** Lit les événements d'un instantané : chocs, explosions, chute d'un Roi, pouvoirs, volée de flèches. */
export function snapshotSounds(snap: Float32Array, prevProjectiles: number): SnapshotSounds {
  const ev = snap[H_EVENT_COUNT]! | 0;
  const base = snap[H_EVENT_OFFSET]! | 0;
  let morts = 0;
  let explosions = 0;
  let rois = 0;
  let pouvoirs = 0;
  for (let e = 0; e < ev; e++) {
    const o = base + e * EVENT_FLOATS;
    const t = snap[o]!;
    if (t === EV_MORT) {
      morts++;
      if (snap[o + 5]! > 0) rois++;
    } else if (t === EV_EXPLOSION) explosions++;
    else if (t === EV_POUVOIR) pouvoirs++;
  }
  const proj = snap[H_PROJ_COUNT]! | 0;
  return { morts, explosions, rois, pouvoirs, volee: proj - prevProjectiles >= MIXAGE.voleeSeuil };
}

/** Gain d'un choc selon le nombre de morts du paquet. */
export function chocGain(morts: number): number {
  return morts <= 0 ? 0 : Math.min(1, MIXAGE.chocBase + MIXAGE.chocParMort * Math.log2(1 + morts));
}

export class SoundEngine {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private buses: Record<'bataille' | 'interface', GainNode> | null = null;
  private noise: AudioBuffer | null = null;
  /** Fin prévue (horloge de la page, ms) des sons en cours : limite de polyphonie. */
  private readonly ends: number[] = [];
  private readonly lastAt = new Map<SoundId, number>();
  private options: Options;
  private prevProjectiles = 0;
  /** Compteurs de lecture (tests, diagnostic). */
  readonly played: Partial<Record<SoundId, number>> = {};

  constructor(options: Options) {
    this.options = options;
    // Premier geste : création du contexte (aucun avertissement « autoplay » dans la console).
    const unlock = (): void => {
      this.ensure();
      if (this.ctx) {
        removeEventListener('pointerdown', unlock, true);
        removeEventListener('keydown', unlock, true);
      }
    };
    addEventListener('pointerdown', unlock, true);
    addEventListener('keydown', unlock, true);
  }

  /** État du contexte audio : 'aucun' tant qu'aucun geste n'a eu lieu. */
  get state(): string {
    return this.ctx ? this.ctx.state : 'aucun';
  }

  setOptions(o: Options): void {
    this.options = o;
    this.applyGains();
  }

  private ensure(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      const master = ctx.createGain();
      master.connect(ctx.destination);
      const bataille = ctx.createGain();
      const iface = ctx.createGain();
      bataille.connect(master);
      iface.connect(master);
      // Bruit blanc à graine fixe (1 s), réutilisé par tous les sons.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let s = 0x9e3779b9;
      for (let i = 0; i < len; i++) {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        d[i] = ((s >>> 0) / 4294967296) * 2 - 1;
      }
      this.ctx = ctx;
      this.master = master;
      this.buses = { bataille, interface: iface };
      this.noise = buf;
      this.applyGains();
      if (ctx.state === 'suspended') void ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.master || !this.buses) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.options.muet ? 0 : MIXAGE.gainMax, t, 0.02);
    this.buses.bataille.gain.setTargetAtTime(busGain(this.options, 'bataille', MIXAGE.courbe), t, 0.02);
    this.buses.interface.gain.setTargetAtTime(busGain(this.options, 'interface', MIXAGE.courbe), t, 0.02);
  }

  /** Joue un son (ignoré sans contexte, en muet, trop tôt après le précédent ou faute de voix). */
  play(id: SoundId, gain = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.buses || this.options.muet || gain <= 0) return;
    const def: SoundDef = SONS[id];
    const now = performance.now();
    if (now - (this.lastAt.get(id) ?? -Infinity) < def.intervalleMs) return;
    // Voix comptées à l'horloge de la page (pas sur « onended » : si la sortie audio est absente ou
    // en veille, l'horloge du contexte s'arrête et les voix ne se libéreraient jamais).
    for (let i = this.ends.length - 1; i >= 0; i--) if (this.ends[i]! <= now) this.ends.splice(i, 1);
    const parts = (def.notes?.length ?? 0) + (def.bruits?.length ?? 0);
    if (this.ends.length + parts > MIXAGE.voixMax) return;
    this.lastAt.set(id, now);
    this.played[id] = (this.played[id] ?? 0) + 1;
    const out = this.buses[def.bus];
    const t0 = ctx.currentTime + 0.005;
    const pitch = def.variation > 0 ? 1 + (Math.random() * 2 - 1) * def.variation : 1;
    let end = 0;
    for (const n of def.notes ?? []) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = n.onde;
      const a = t0 + n.debut;
      const b = a + n.duree;
      osc.frequency.setValueAtTime(n.f0 * pitch, a);
      if (n.f1 !== n.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, n.f1 * pitch), b);
      g.gain.setValueAtTime(0.0001, a);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, n.gain * gain), a + Math.min(0.012, n.duree * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0001, b);
      osc.connect(g).connect(out);
      osc.start(a);
      osc.stop(b + 0.02);
      this.track(osc);
      end = Math.max(end, b - t0);
    }
    for (const z of def.bruits ?? []) {
      if (!this.noise) break;
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = z.q;
      const g = ctx.createGain();
      const a = t0 + z.debut;
      const b = a + z.duree;
      f.frequency.setValueAtTime(z.f0 * pitch, a);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, z.f1 * pitch), b);
      g.gain.setValueAtTime(0.0001, a);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, z.gain * gain), a + Math.min(0.01, z.duree * 0.15));
      g.gain.exponentialRampToValueAtTime(0.0001, b);
      src.connect(f).connect(g).connect(out);
      // Départ à un endroit au hasard du bruit : deux chocs successifs ne sonnent pas pareil.
      src.start(a, Math.random() * 0.5);
      src.stop(b + 0.02);
      this.track(src);
      end = Math.max(end, b - t0);
    }
    for (let i = 0; i < parts; i++) this.ends.push(now + end * 1000 + 30);
  }

  private track(node: AudioScheduledSourceNode): void {
    node.onended = () => node.disconnect();
  }

  /** Nouvelle bataille : remet le compteur de projectiles à zéro. */
  reset(): void {
    this.prevProjectiles = 0;
  }

  /** Sons de bataille d'après un instantané de la simulation (appelé à chaque instantané). */
  onSnapshot(snap: Float32Array): void {
    const s = snapshotSounds(snap, this.prevProjectiles);
    this.prevProjectiles = snap[H_PROJ_COUNT]! | 0;
    if (!this.ctx) return;
    if (s.rois > 0) this.play('roi');
    if (s.explosions > 0) this.play('explosion', Math.min(1, 0.6 + 0.1 * s.explosions));
    if (s.pouvoirs > 0) this.play('pouvoir');
    if (s.morts > 0) this.play('choc', chocGain(s.morts));
    if (s.volee) this.play('volee');
  }
}
