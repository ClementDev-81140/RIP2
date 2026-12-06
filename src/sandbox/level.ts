// Bac à sable (cahier §8) : niveau édité, format de fichier, validation des fichiers importés, outils
// du terrain et des zones, armée peinte -> blocs, bataille d'essai du niveau.
// Le format reprend celui des niveaux de campagne (docs/NIVEAUX.md) et y ajoute l'armée magenta.
import { BACASABLE, NIVEAU_DEPART } from '../data/bacasable.ts';
import type { EnemyWave, LevelObjective } from '../data/campaign.ts';
import { TEAM_ENEMY } from '../data/colors.ts';
import { ORDRES_GROUPE, type OrderId } from '../data/combat.ts';
import { parseLevel } from '../data/levels/index.ts';
import type { EnemyBlock, Zone } from '../data/prep.ts';
import type { Scenario } from '../data/scenario.ts';
import { EFFETS_HORS_ENNEMI, SKILLS, type SkillDef } from '../data/skills.ts';
import { TERRAIN, type WallRect, type WallType } from '../data/terrain.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { enemyArmy, orderCode, placeBlocks, placedWaves, waveSetups } from '../prep/battle.ts';
import { Formation } from '../prep/formation.ts';
import { perksOf } from '../progress/perks.ts';
import { type BattleSetup, armyFromPlacements } from '../sim/setup.ts';

/** Armée magenta d'un niveau du Bac à sable. */
export interface SandboxPlayer {
  readonly ordre: OrderId;
  readonly blocs: readonly EnemyBlock[];
  /** Position (monde) du Roi magenta, s'il est couronné. */
  readonly roi: readonly [number, number] | null;
  /** Atouts (améliorations) de l'armée magenta. */
  readonly ameliorations: readonly string[];
}

/** Niveau du Bac à sable : un scénario (armée cyan, champ, zones, terrain, vagues) + l'armée magenta. */
export interface SandboxLevel extends Scenario {
  readonly champ: Zone;
  readonly zoneJoueur: Zone;
  readonly zoneEnnemie: Zone;
  readonly terrain: readonly WallRect[];
  readonly vagues: readonly EnemyWave[];
  /** Atouts (améliorations) de l'armée cyan. */
  readonly ameliorations: readonly string[];
  readonly joueur: SandboxPlayer;
}

/** Erreur de fichier : message en français, prêt à afficher. */
export class SandboxFileError extends Error {}

const round4 = (v: number): number => Math.round(v * 1e4) / 1e4;

/** Niveau neuf : champ par défaut, deux petites armées de Cercles. */
export function newLevel(nom: string = NIVEAU_DEPART.nom): SandboxLevel {
  return {
    numero: 0,
    id: 'bacasable',
    nom,
    description: 'Niveau du Bac à sable',
    ordre: NIVEAU_DEPART.ordre,
    roi: false,
    blocs: NIVEAU_DEPART.blocs,
    dureeMax: BACASABLE.dureeDefaut,
    objectif: 'aneantir',
    champ: NIVEAU_DEPART.champ,
    zoneJoueur: NIVEAU_DEPART.zoneJoueur,
    zoneEnnemie: NIVEAU_DEPART.zoneEnnemie,
    terrain: [],
    vagues: [],
    ameliorations: [],
    joueur: { ordre: 'marche', blocs: NIVEAU_DEPART.blocsJoueur, roi: null, ameliorations: [] },
  };
}

// ---------------------------------------------------------------- atouts

const HORS_COMBAT = ['aucun', 'or', 'orMaitrise', 'primes', 'reserves', 'capacite', 'debloque'];

/** L'amélioration change-t-elle une bataille du Bac à sable pour l'armée magenta ? (ni or, ni effectifs) */
export function atoutJoueur(s: SkillDef): boolean {
  return s.effets.some((e) => !HORS_COMBAT.includes(e.type));
}

/** … et pour l'armée cyan ? (mêmes règles que les niveaux de campagne) */
export function atoutEnnemi(s: SkillDef): boolean {
  return s.effets.length > 0 && !s.effets.some((e) => EFFETS_HORS_ENNEMI.includes(e.type));
}

export const ATOUTS_JOUEUR: readonly SkillDef[] = SKILLS.filter(atoutJoueur);
export const ATOUTS_ENNEMI: readonly SkillDef[] = SKILLS.filter(atoutEnnemi);

// ---------------------------------------------------------------- fichier : écriture

/** Objet JSON du fichier (export, enregistrement) : en-tête, puis les champs du format des niveaux. */
export function toFileObject(l: SandboxLevel): Record<string, unknown> {
  const o: Record<string, unknown> = {
    format: BACASABLE.format,
    version: BACASABLE.version,
    nom: l.nom,
    ordre: l.ordre,
    roi: l.roi,
    dureeMax: l.dureeMax,
    objectif: l.objectif ?? 'aneantir',
    champ: l.champ,
    zoneJoueur: l.zoneJoueur,
    zoneEnnemie: l.zoneEnnemie,
    terrain: l.terrain,
    blocs: l.blocs,
  };
  if (l.vagues.length > 0) o.vagues = l.vagues;
  if (l.ameliorations.length > 0) o.ameliorations = l.ameliorations;
  const j: Record<string, unknown> = { ordre: l.joueur.ordre, blocs: l.joueur.blocs };
  if (l.joueur.roi) j.roi = [...l.joueur.roi];
  if (l.joueur.ameliorations.length > 0) j.ameliorations = l.joueur.ameliorations;
  o.joueur = j;
  return o;
}

/** Texte du fichier exporté (JSON lisible). */
export function toFileText(l: SandboxLevel): string {
  return `${JSON.stringify(toFileObject(l), null, 2)}\n`;
}

/** Nom de fichier proposé à l'export (lettres, chiffres et tirets). */
export function fileName(l: SandboxLevel): string {
  const base = l.nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40);
  return `rip2-niveau-${base || 'sans-nom'}.json`;
}

// ---------------------------------------------------------------- fichier : lecture et validation

const TAG = '__bas__';

/** Valide un niveau au format des niveaux de campagne ; message reformulé avec `label`. */
function viaParseLevel(raw: Record<string, unknown>, label: string, blocsLabel: string): ReturnType<typeof parseLevel> {
  try {
    return parseLevel({ ...raw, id: TAG });
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    const head = `Niveau ${TAG}`;
    const rest = m.startsWith(head) ? m.slice(head.length) : ` : ${m}`;
    throw new SandboxFileError(`${label}${rest.replace(/^, bloc /, `, ${blocsLabel}bloc `)}`);
  }
}

function inside(z: Zone, c: Zone): boolean {
  return z.minX >= c.minX - 1e-9 && z.minY >= c.minY - 1e-9 && z.maxX <= c.maxX + 1e-9 && z.maxY <= c.maxY + 1e-9;
}

function overlap(a: Zone, b: Zone): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
}

function units(blocs: readonly EnemyBlock[]): number {
  let n = 0;
  for (const b of blocs) n += b.profondeur * b.largeur;
  return n;
}

const fr = (v: number): string => v.toLocaleString('fr-FR');

/** Vérifie la taille du champ, les zones, le terrain et les effectifs (règles propres au Bac à sable). */
export function levelProblems(l: Pick<SandboxLevel, 'champ' | 'zoneJoueur' | 'zoneEnnemie' | 'terrain' | 'blocs' | 'vagues' | 'joueur'>): string[] {
  const out: string[] = [];
  const c = l.champ;
  const w = c.maxX - c.minX;
  const h = c.maxY - c.minY;
  const { champMin: mn, champMax: mx } = BACASABLE;
  if (w < mn.largeur || w > mx.largeur) out.push(`champ : largeur ${fr(w)}, attendue entre ${mn.largeur} et ${mx.largeur}`);
  if (h < mn.hauteur || h > mx.hauteur) out.push(`champ : hauteur ${fr(h)}, attendue entre ${mn.hauteur} et ${mx.hauteur}`);
  for (const [z, nom] of [
    [l.zoneJoueur, 'zone magenta'],
    [l.zoneEnnemie, 'zone cyan'],
  ] as const) {
    if (!inside(z, c)) out.push(`${nom} : elle doit tenir dans le champ`);
    if (z.maxX - z.minX < BACASABLE.zoneMin || z.maxY - z.minY < BACASABLE.zoneMin) out.push(`${nom} : au moins ${BACASABLE.zoneMin} de côté`);
  }
  if (overlap(l.zoneJoueur, l.zoneEnnemie)) out.push('les zones magenta et cyan se chevauchent');
  if (l.terrain.length > BACASABLE.terrainMax) out.push(`terrain : ${fr(l.terrain.length)} rectangles, ${BACASABLE.terrainMax} au plus`);
  l.terrain.forEach((r, i) => {
    if (!(r.x1 > r.x0 && r.y1 > r.y0)) out.push(`terrain ${i + 1} : rectangle vide (x1 > x0 et y1 > y0 attendus)`);
    else if (!inside({ minX: r.x0, minY: r.y0, maxX: r.x1, maxY: r.y1 }, c)) out.push(`terrain ${i + 1} : hors du champ`);
  });
  const max = BACASABLE.unitesMax;
  if (units(l.blocs) > max) out.push(`armée cyan : ${fr(units(l.blocs))} unités, ${fr(max)} au plus`);
  l.vagues.forEach((v, i) => {
    if (units(v.blocs) > max) out.push(`vague ${i + 1} : ${fr(units(v.blocs))} unités, ${fr(max)} au plus`);
  });
  if (units(l.joueur.blocs) > max) out.push(`armée magenta : ${fr(units(l.joueur.blocs))} unités, ${fr(max)} au plus`);
  return out;
}

function skillList(v: unknown, where: string, ok: (s: SkillDef) => boolean, why: string): string[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new SandboxFileError(`Fichier invalide, ${where} : liste d’identifiants attendue`);
  const seen = new Set<string>();
  for (const id of v) {
    const s = SKILLS.find((k) => k.id === id);
    if (!s) throw new SandboxFileError(`Fichier invalide, ${where} : amélioration inconnue « ${String(id)} »`);
    if (!ok(s)) throw new SandboxFileError(`Fichier invalide, ${where} : « ${s.nom} » ${why}`);
    seen.add(s.id);
  }
  // Ordre de SKILLS (déterministe, sans doublon).
  return SKILLS.filter((s) => seen.has(s.id)).map((s) => s.id);
}

/**
 * Lit un niveau (objet JSON déjà décodé) : fichier exporté par le Bac à sable (`format`
 * « rip2-niveau ») ou niveau de campagne (docs/NIVEAUX.md, sans armée magenta). Lève une
 * SandboxFileError au message clair si le fichier est incorrect.
 */
export function parseSandbox(raw: unknown): SandboxLevel {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SandboxFileError('Fichier invalide : un objet JSON { … } est attendu');
  const o = raw as Record<string, unknown>;
  if (o.format !== undefined) {
    if (o.format !== BACASABLE.format) throw new SandboxFileError(`Ce fichier n’est pas un niveau RIP2 (« format » : « ${BACASABLE.format} » attendu)`);
    if (typeof o.version !== 'number' || !Number.isInteger(o.version) || o.version < 1) throw new SandboxFileError('Fichier invalide : « version » doit être un entier');
    if (o.version > BACASABLE.version) throw new SandboxFileError(`Niveau d’une version plus récente (${o.version}) : ce jeu lit la version ${BACASABLE.version}`);
  } else if (!Array.isArray(o.blocs)) {
    throw new SandboxFileError('Ce fichier n’est pas un niveau RIP2 : ni « format », ni « blocs »');
  }
  const nomRaw = typeof o.nom === 'string' ? o.nom.trim() : '';
  if (o.nom !== undefined && typeof o.nom !== 'string') throw new SandboxFileError('Fichier invalide : « nom » doit être un texte');
  const nom = (nomRaw || 'Niveau importé').slice(0, BACASABLE.nomMax);
  if (o.blocs !== undefined && !Array.isArray(o.blocs)) throw new SandboxFileError('Fichier invalide : « blocs » doit être une liste');
  const blocs = (o.blocs as unknown[] | undefined) ?? [];
  // Les champs communs passent par la validation des niveaux de campagne (mêmes messages, même format).
  const dummy = { forme: 'cercle', x: 0, y: 0, profondeur: 1, largeur: 1 };
  const base = {
    numero: 1,
    nom,
    description: 'Bac à sable',
    ordre: o.ordre ?? 'marche',
    roi: o.roi,
    prime: 0,
    plafondHeroique: 1,
    dureeMax: o.dureeMax ?? BACASABLE.dureeDefaut,
    objectif: o.objectif,
    champ: o.champ,
    zoneJoueur: o.zoneJoueur,
    zoneEnnemie: o.zoneEnnemie,
    terrain: o.terrain,
    vagues: o.vagues,
    ameliorations: o.ameliorations,
  };
  if (typeof o.dureeMax === 'number' && (o.dureeMax < BACASABLE.dureeMin || o.dureeMax > BACASABLE.dureeMax)) {
    throw new SandboxFileError(`Fichier invalide : « dureeMax » doit être entre ${BACASABLE.dureeMin} et ${BACASABLE.dureeMax} s`);
  }
  const main = viaParseLevel({ ...base, blocs: blocs.length > 0 ? blocs : [dummy] }, 'Fichier invalide', 'armée cyan, ');
  // Armée magenta : mêmes blocs que l'armée cyan.
  const jr = o.joueur;
  if (jr !== undefined && (typeof jr !== 'object' || jr === null || Array.isArray(jr))) throw new SandboxFileError('Fichier invalide : « joueur » doit être un objet');
  const j = (jr ?? {}) as Record<string, unknown>;
  if (j.blocs !== undefined && !Array.isArray(j.blocs)) throw new SandboxFileError('Fichier invalide, armée magenta : « blocs » doit être une liste');
  const jb = (j.blocs as unknown[] | undefined) ?? [];
  const magenta = viaParseLevel({ ...base, vagues: undefined, ameliorations: undefined, ordre: j.ordre ?? 'marche', blocs: jb.length > 0 ? jb : [dummy] }, 'Fichier invalide, armée magenta', '');
  let roi: [number, number] | null = null;
  if (j.roi !== undefined && j.roi !== null) {
    const r = j.roi;
    if (!Array.isArray(r) || r.length !== 2 || !r.every((v) => typeof v === 'number' && Number.isFinite(v))) {
      throw new SandboxFileError('Fichier invalide, armée magenta : « roi » doit être une position [x, y]');
    }
    roi = [r[0] as number, r[1] as number];
  }
  const level: SandboxLevel = {
    numero: 0,
    id: 'bacasable',
    nom,
    description: 'Niveau du Bac à sable',
    ordre: main.ordre,
    roi: main.roi,
    blocs: blocs.length > 0 ? main.blocs : [],
    dureeMax: main.dureeMax,
    objectif: (main.objectif ?? 'aneantir') as LevelObjective,
    champ: main.champ ?? NIVEAU_DEPART.champ,
    zoneJoueur: main.zoneJoueur ?? NIVEAU_DEPART.zoneJoueur,
    zoneEnnemie: main.zoneEnnemie ?? NIVEAU_DEPART.zoneEnnemie,
    terrain: main.terrain ?? [],
    vagues: main.vagues ?? [],
    ameliorations: main.ameliorations ? [...main.ameliorations] : [],
    joueur: {
      ordre: magenta.ordre,
      blocs: jb.length > 0 ? magenta.blocs : [],
      roi,
      ameliorations: skillList(j.ameliorations, 'armée magenta, ameliorations', atoutJoueur, 'ne change rien en bataille (or ou effectifs)'),
    },
  };
  const problems = levelProblems(level);
  if (problems.length > 0) throw new SandboxFileError(`Fichier invalide, ${problems[0]}${problems.length > 1 ? ` (et ${problems.length - 1} autre${problems.length > 2 ? 's' : ''} problème${problems.length > 2 ? 's' : ''})` : ''}`);
  return level;
}

/** Lit le texte d'un fichier importé (JSON), avec des messages clairs. */
export function parseSandboxText(text: string): SandboxLevel {
  if (text.length > BACASABLE.fichierMax) throw new SandboxFileError(`Fichier trop gros (${fr(Math.round(text.length / 1000))} ko, ${fr(BACASABLE.fichierMax / 1000)} ko au plus)`);
  if (text.trim() === '') throw new SandboxFileError('Fichier vide');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new SandboxFileError(`Fichier illisible : ce n’est pas du JSON valide (${err instanceof Error ? err.message : String(err)})`);
  }
  return parseSandbox(raw);
}

// ---------------------------------------------------------------- armées : formation <-> blocs

/**
 * Armée peinte -> blocs rectangulaires (même forme, même groupe, unités jointives), dans l'ordre
 * des colonnes. placeBlocks(f', blocs) dans la même zone redonne exactement les mêmes cases.
 * Les ordres de groupe deviennent l'ordre propre des blocs (abandonnés au-delà de
 * ORDRES_GROUPE.groupesMax blocs : `ordersDropped`).
 */
export function formationBlocks(f: Formation): { blocs: EnemyBlock[]; ordersDropped: boolean } {
  const n = f.count;
  const ids = Array.from({ length: n }, (_, i) => i);
  ids.sort((a, b) => f.kinds[a]! - f.kinds[b]! || f.grp[a]! - f.grp[b]! || f.col[a]! - f.col[b]! || f.row[a]! - f.row[b]!);
  const used = new Uint8Array(n);
  const out: { b: EnemyBlock; g: number }[] = [];
  for (const id of ids) {
    if (used[id]) continue;
    const k = f.kinds[id]!;
    const g = f.grp[id]!;
    const c = f.col[id]!;
    const r = f.row[id]!;
    const fp = f.footprintOf(k);
    const same = (cc: number, rr: number): number => {
      if (!f.inside(cc, rr)) return -1;
      const j = f.unitAt(cc, rr);
      return j >= 0 && !used[j] && f.kinds[j] === k && f.grp[j] === g && f.col[j] === cc && f.row[j] === rr ? j : -1;
    };
    let w = 1;
    while (same(c, r + w * fp) >= 0) w++;
    let d = 1;
    grow: for (;;) {
      for (let j = 0; j < w; j++) if (same(c + d * fp, r + j * fp) < 0) break grow;
      d++;
    }
    for (let i = 0; i < d; i++) for (let j = 0; j < w; j++) used[f.unitAt(c + i * fp, r + j * fp)] = 1;
    const b: EnemyBlock = {
      forme: UNITS[k]!.id,
      x: round4(f.zone.minX + (c + (d * fp) / 2) * f.cell),
      y: round4(f.zone.minY + (r + (w * fp) / 2) * f.cell),
      profondeur: d,
      largeur: w,
    };
    out.push({ b, g });
  }
  const grouped = out.filter((x) => x.g >= 0 && f.groups[x.g]).length;
  const keep = grouped <= ORDRES_GROUPE.groupesMax;
  // Trajet suivi en combat (la flèche courbe devient ses points de passage), au plus 3 points.
  const path = (g: number): number[] => {
    const p = f.pathOf(g);
    const m = Math.floor(p.length / 2);
    const idx = m <= 3 ? Array.from({ length: m }, (_, i) => i) : [0, 1, 2].map((j) => Math.round(((j + 1) * m) / 3) - 1);
    return idx.flatMap((i) => [round4(p[2 * i]!), round4(p[2 * i + 1]!)]);
  };
  const blocs = out.map(({ b, g }) => {
    const def = g >= 0 ? f.groups[g] : null;
    if (!def || !keep) return b;
    return {
      ...b,
      ordre: def.ordre,
      ...(def.attente > 0 ? { attente: def.attente } : {}),
      ...(path(g).length > 0 ? { trajet: path(g) } : {}),
    };
  });
  return { blocs, ordersDropped: grouped > 0 && !keep };
}

/** Unités par forme décrites par des blocs. */
export function blockCounts(blocs: readonly EnemyBlock[]): number[] {
  const out = new Array<number>(KIND_COUNT).fill(0);
  for (const b of blocs) {
    const k = UNITS.findIndex((u) => u.id === b.forme);
    out[k] = out[k]! + b.profondeur * b.largeur;
  }
  return out;
}

/** Pose l'armée magenta d'un niveau dans une formation (vidée) ; renvoie les unités qui n'ont pas trouvé place. */
export function placePlayer(f: Formation, p: SandboxPlayer): number {
  f.clear();
  const wanted = placeBlocks(f, p.blocs);
  if (p.roi) f.toggleKing(p.roi[0], p.roi[1]);
  return Math.max(0, wanted - f.count);
}

// ---------------------------------------------------------------- terrain et zones

/** Rectangle aligné sur la grille du terrain (blocs de TERRAIN.case depuis le coin du champ), dans le champ. */
export function snapRect(champ: Zone, ax: number, ay: number, bx: number, by: number): Zone {
  const s = TERRAIN.case;
  const lo = (v: number, o: number): number => o + Math.floor((v - o) / s + 1e-9) * s;
  const hi = (v: number, o: number): number => o + Math.ceil((v - o) / s - 1e-9) * s;
  let x0 = lo(Math.min(ax, bx), champ.minX);
  let y0 = lo(Math.min(ay, by), champ.minY);
  let x1 = hi(Math.max(ax, bx), champ.minX);
  let y1 = hi(Math.max(ay, by), champ.minY);
  if (x1 <= x0) x1 = x0 + s;
  if (y1 <= y0) y1 = y0 + s;
  x0 = Math.max(champ.minX, x0);
  y0 = Math.max(champ.minY, y0);
  x1 = Math.min(champ.maxX, x1);
  y1 = Math.min(champ.maxY, y1);
  return { minX: x0, minY: y0, maxX: x1, maxY: y1 };
}

/** Morceaux de `a` hors de `b` (au plus 4 rectangles). */
export function subtractRect(a: WallRect, b: Zone): WallRect[] {
  if (!(a.x0 < b.maxX && b.minX < a.x1 && a.y0 < b.maxY && b.minY < a.y1)) return [a];
  const out: WallRect[] = [];
  const t = a.type;
  if (a.x0 < b.minX) out.push({ type: t, x0: a.x0, y0: a.y0, x1: b.minX, y1: a.y1 });
  if (b.maxX < a.x1) out.push({ type: t, x0: b.maxX, y0: a.y0, x1: a.x1, y1: a.y1 });
  const mx0 = Math.max(a.x0, b.minX);
  const mx1 = Math.min(a.x1, b.maxX);
  if (a.y0 < b.minY) out.push({ type: t, x0: mx0, y0: a.y0, x1: mx1, y1: b.minY });
  if (b.maxY < a.y1) out.push({ type: t, x0: mx0, y0: b.maxY, x1: mx1, y1: a.y1 });
  return out;
}

/**
 * Peint un rectangle de terrain : il remplace ce qu'il recouvre, sauf le pont, posé par-dessus
 * (l'eau reste dessous et revient si l'on gomme le pont seul… en repeignant l'eau).
 */
export function paintTerrain(terrain: readonly WallRect[], type: WallType, z: Zone): WallRect[] {
  const r: WallRect = { type, x0: z.minX, y0: z.minY, x1: z.maxX, y1: z.maxY };
  const kept = type === 'pont' ? [...terrain] : terrain.flatMap((t) => subtractRect(t, z));
  return [...kept, r];
}

/** Retire le terrain sous un rectangle. */
export function eraseTerrain(terrain: readonly WallRect[], z: Zone): WallRect[] {
  return terrain.flatMap((t) => subtractRect(t, z));
}

/** Zone de déploiement tracée : entière, dans le champ ; erreur si trop petite ou sur l'autre zone. */
export function snapZone(champ: Zone, other: Zone, ax: number, ay: number, bx: number, by: number): Zone | string {
  const z = {
    minX: Math.max(champ.minX, Math.floor(Math.min(ax, bx))),
    minY: Math.max(champ.minY, Math.floor(Math.min(ay, by))),
    maxX: Math.min(champ.maxX, Math.ceil(Math.max(ax, bx))),
    maxY: Math.min(champ.maxY, Math.ceil(Math.max(ay, by))),
  };
  if (z.maxX - z.minX < BACASABLE.zoneMin || z.maxY - z.minY < BACASABLE.zoneMin) return `Zone trop petite : au moins ${BACASABLE.zoneMin} × ${BACASABLE.zoneMin}`;
  if (overlap(z, other)) return 'Les zones magenta et cyan ne peuvent pas se chevaucher';
  return z;
}

/**
 * Nouveau champ (centré sur 0, dimensions arrondies au pas) : terrain rogné, zones ramenées dans le
 * champ (proportionnellement si elles n'y tiennent plus). Les unités hors zone tombent à la pose.
 */
export function resizeField(l: SandboxLevel, largeur: number, hauteur: number): SandboxLevel {
  const { champMin: mn, champMax: mx, champPas: p } = BACASABLE;
  const w = Math.min(mx.largeur, Math.max(mn.largeur, Math.round(largeur / p) * p));
  const h = Math.min(mx.hauteur, Math.max(mn.hauteur, Math.round(hauteur / p) * p));
  const champ: Zone = { minX: -w / 2, minY: -h / 2, maxX: w / 2, maxY: h / 2 };
  const sx = w / (l.champ.maxX - l.champ.minX);
  const sy = h / (l.champ.maxY - l.champ.minY);
  const fit = (z: Zone): Zone => {
    if (inside(z, champ)) return z;
    // Mise à l'échelle depuis le centre de l'ancien champ, arrondie à l'unité.
    return {
      minX: Math.max(champ.minX, Math.floor(z.minX * sx)),
      minY: Math.max(champ.minY, Math.floor(z.minY * sy)),
      maxX: Math.min(champ.maxX, Math.ceil(z.maxX * sx)),
      maxY: Math.min(champ.maxY, Math.ceil(z.maxY * sy)),
    };
  };
  const terrain = l.terrain
    .map((r) => ({ ...r, x0: Math.max(champ.minX, r.x0), y0: Math.max(champ.minY, r.y0), x1: Math.min(champ.maxX, r.x1), y1: Math.min(champ.maxY, r.y1) }))
    .filter((r) => r.x1 > r.x0 && r.y1 > r.y0);
  return { ...l, champ, zoneJoueur: fit(l.zoneJoueur), zoneEnnemie: fit(l.zoneEnnemie), terrain };
}

// ---------------------------------------------------------------- bataille

/** Bataille d'essai du niveau : armée magenta peinte (atouts magenta) contre l'armée, le terrain et les vagues du niveau. */
export function sandboxSetup(player: Formation, enemy: Formation, l: SandboxLevel, playerOrder: OrderId): BattleSetup {
  const magenta = perksOf(l.joueur.ameliorations);
  const cyan = l.ameliorations.length > 0 ? perksOf(l.ameliorations).mods : null;
  const a = player.toPlacements();
  const waves = placedWaves(l);
  return {
    seed: BACASABLE.graine,
    maxTime: l.dureeMax,
    field: l.champ,
    mods: [magenta.mods, cyan],
    ...(l.terrain.length > 0 ? { walls: { rects: l.terrain, owner: TEAM_ENEMY } } : {}),
    ...(waves.length > 0 ? { waves: waveSetups(waves) } : {}),
    ...(l.objectif === 'survivre' ? { survive: true } : {}),
    armies: [
      { ...armyFromPlacements(a.placements, orderCode(playerOrder), magenta.roi ? a.king : -1), groups: a.groups, unitGroups: a.unitGroups },
      enemyArmy(enemy, l.ordre),
    ],
  };
}

/** Le Roi magenta est-il permis ? (atout « Général » ou tout atout qui donne le Roi) */
export function kingAllowed(l: SandboxLevel): boolean {
  return perksOf(l.joueur.ameliorations).roi;
}
