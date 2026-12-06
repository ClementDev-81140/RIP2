// Options (étape 8) : lecture tolérante, écriture sous leur propre clé (jamais la sauvegarde).
import { OPTIONS_DEFAUT, OPTIONS_STOCKAGE, PARTICULES, QUALITES, type Options, type ParticlesId, type QualityId } from '../data/options.ts';

export interface OptionsStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const vol = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : d);
const isQuality = (v: unknown): v is QualityId => QUALITES.some((q) => q.id === v);
const isParticles = (v: unknown): v is ParticlesId => PARTICULES.some((p) => p.id === v);

/** Options lues d'un objet quelconque : chaque champ invalide reprend sa valeur par défaut. */
export function parseOptions(raw: unknown): Options {
  const o = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d = OPTIONS_DEFAUT;
  return {
    volume: vol(o.volume, d.volume),
    volumeBataille: vol(o.volumeBataille, d.volumeBataille),
    volumeInterface: vol(o.volumeInterface, d.volumeInterface),
    muet: typeof o.muet === 'boolean' ? o.muet : d.muet,
    qualite: isQuality(o.qualite) ? o.qualite : d.qualite,
    particules: isParticles(o.particules) ? o.particules : d.particules,
    secousses: typeof o.secousses === 'boolean' ? o.secousses : d.secousses,
  };
}

export function loadOptions(store: OptionsStore | null): Options {
  if (!store) return OPTIONS_DEFAUT;
  try {
    const raw = store.getItem(OPTIONS_STOCKAGE.cle);
    return raw ? parseOptions({ ...(JSON.parse(raw) as object) }) : OPTIONS_DEFAUT;
  } catch {
    return OPTIONS_DEFAUT;
  }
}

export function saveOptions(store: OptionsStore | null, o: Options): void {
  try {
    store?.setItem(OPTIONS_STOCKAGE.cle, JSON.stringify({ version: 1, ...o }));
  } catch {
    // Stockage plein ou interdit : les options valent pour cette visite seulement.
  }
}

/**
 * Remplacements temporaires par l'adresse (banc d'essai, tests) : ?qualite=basse&particules=aucune&son=0.
 * Jamais enregistrés.
 */
export function urlOverrides(o: Options, search: string): Options {
  const p = new URLSearchParams(search);
  const q = p.get('qualite');
  const pa = p.get('particules');
  const son = p.get('son');
  return {
    ...o,
    qualite: isQuality(q) ? q : o.qualite,
    particules: isParticles(pa) ? pa : o.particules,
    muet: son === '0' ? true : son === '1' ? false : o.muet,
  };
}

export const qualityDef = (id: QualityId) => QUALITES.find((q) => q.id === id)!;
export const particlesDef = (id: ParticlesId) => PARTICULES.find((p) => p.id === id)!;

/** Volume effectif d'un bus (0 à 1) : général × bus, sur une courbe perceptive. */
export function busGain(o: Options, bus: 'bataille' | 'interface', courbe: number): number {
  if (o.muet) return 0;
  const g = (o.volume / 100) * ((bus === 'bataille' ? o.volumeBataille : o.volumeInterface) / 100);
  return Math.pow(g, courbe);
}

/**
 * Nombre d'éclats réellement créés pour `n` éclats prévus, avec le multiplicateur de l'option
 * (partie fractionnaire tirée au hasard : affichage seulement). `rnd` dans [0, 1).
 */
export function scaledCount(n: number, mult: number, rnd: number): number {
  if (mult <= 0 || n <= 0) return 0;
  const x = n * mult;
  const whole = Math.floor(x);
  return whole + (rnd < x - whole ? 1 : 0);
}
