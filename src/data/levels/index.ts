// Niveaux de campagne : un fichier JSON par niveau (n01.json … n50.json), validés au chargement.
// Format : voir CampaignLevel (src/data/campaign.ts) et docs/NIVEAUX.md.
// <imports>
import n01 from './n01.json' with { type: 'json' };
import n02 from './n02.json' with { type: 'json' };
import n03 from './n03.json' with { type: 'json' };
import n04 from './n04.json' with { type: 'json' };
import n05 from './n05.json' with { type: 'json' };
import n06 from './n06.json' with { type: 'json' };
import n07 from './n07.json' with { type: 'json' };
import n08 from './n08.json' with { type: 'json' };
import n09 from './n09.json' with { type: 'json' };
import n10 from './n10.json' with { type: 'json' };
import n11 from './n11.json' with { type: 'json' };
import n12 from './n12.json' with { type: 'json' };
import n13 from './n13.json' with { type: 'json' };
import n14 from './n14.json' with { type: 'json' };
import n15 from './n15.json' with { type: 'json' };
import n16 from './n16.json' with { type: 'json' };
import n17 from './n17.json' with { type: 'json' };
import n18 from './n18.json' with { type: 'json' };
import n19 from './n19.json' with { type: 'json' };
import n20 from './n20.json' with { type: 'json' };
import n21 from './n21.json' with { type: 'json' };
import n22 from './n22.json' with { type: 'json' };
import n23 from './n23.json' with { type: 'json' };
import n24 from './n24.json' with { type: 'json' };
import n25 from './n25.json' with { type: 'json' };
import n26 from './n26.json' with { type: 'json' };
import n27 from './n27.json' with { type: 'json' };
import n28 from './n28.json' with { type: 'json' };
import n29 from './n29.json' with { type: 'json' };
import n30 from './n30.json' with { type: 'json' };
import n31 from './n31.json' with { type: 'json' };
import n32 from './n32.json' with { type: 'json' };
import n33 from './n33.json' with { type: 'json' };
import n34 from './n34.json' with { type: 'json' };
import n35 from './n35.json' with { type: 'json' };
import n36 from './n36.json' with { type: 'json' };
import n37 from './n37.json' with { type: 'json' };
import n38 from './n38.json' with { type: 'json' };
import n39 from './n39.json' with { type: 'json' };
import n40 from './n40.json' with { type: 'json' };
import n41 from './n41.json' with { type: 'json' };
import n42 from './n42.json' with { type: 'json' };
import n43 from './n43.json' with { type: 'json' };
import n44 from './n44.json' with { type: 'json' };
import n45 from './n45.json' with { type: 'json' };
import n46 from './n46.json' with { type: 'json' };
import n47 from './n47.json' with { type: 'json' };
import n48 from './n48.json' with { type: 'json' };
import n49 from './n49.json' with { type: 'json' };
import n50 from './n50.json' with { type: 'json' };

const RAW_LEVELS: readonly unknown[] = [
  n01, n02, n03, n04, n05, n06, n07, n08, n09, n10,
  n11, n12, n13, n14, n15, n16, n17, n18, n19, n20,
  n21, n22, n23, n24, n25, n26, n27, n28, n29, n30,
  n31, n32, n33, n34, n35, n36, n37, n38, n39, n40,
  n41, n42, n43, n44, n45, n46, n47, n48, n49, n50,
];
// </imports>
import type { CampaignLevel, EnemyWave } from '../campaign.ts';
import { ORDRES_GROUPE, type OrderId } from '../combat.ts';
import type { EnemyBlock, Zone } from '../prep.ts';
import { WALL_TYPES, type WallRect, type WallType } from '../terrain.ts';
import { EFFETS_HORS_ENNEMI, SKILLS } from '../skills.ts';
import { UNITS, type ShapeId } from '../units.ts';

const SHAPES = new Set<string>(UNITS.map((u) => u.id));

function fail(where: string, msg: string): never {
  throw new Error(`Niveau ${where} : ${msg}`);
}

function obj(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) fail(where, 'objet attendu');
  return v as Record<string, unknown>;
}

function num(o: Record<string, unknown>, k: string, where: string, min = -Infinity, max = Infinity): number {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) fail(where, `« ${k} » doit être un nombre entre ${min} et ${max}`);
  return v;
}

function str(o: Record<string, unknown>, k: string, where: string): string {
  const v = o[k];
  if (typeof v !== 'string' || v.trim() === '') fail(where, `« ${k} » doit être un texte`);
  return v;
}

function order(v: unknown, where: string): OrderId {
  if (v !== 'marche' && v !== 'tenir') fail(where, `ordre inconnu : ${String(v)}`);
  return v;
}

function zone(v: unknown, where: string): Zone {
  const o = obj(v, where);
  const z = { minX: num(o, 'minX', where), minY: num(o, 'minY', where), maxX: num(o, 'maxX', where), maxY: num(o, 'maxY', where) };
  if (z.maxX <= z.minX || z.maxY <= z.minY) fail(where, 'rectangle vide');
  return z;
}

function points(v: unknown, where: string): number[] {
  if (!Array.isArray(v) || v.length % 2 !== 0 || v.length > 6 || !v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
    fail(where, 'trajet : 1 à 3 points (x, y)');
  }
  return v as number[];
}

function block(v: unknown, where: string): EnemyBlock {
  const o = obj(v, where);
  const forme = o.forme;
  if (typeof forme !== 'string' || !SHAPES.has(forme)) fail(where, `forme inconnue : ${String(forme)}`);
  const b: { -readonly [K in keyof EnemyBlock]: EnemyBlock[K] } = {
    forme: forme as ShapeId,
    x: num(o, 'x', where),
    y: num(o, 'y', where),
    profondeur: num(o, 'profondeur', where, 1, 400),
    largeur: num(o, 'largeur', where, 1, 400),
  };
  if (!Number.isInteger(b.profondeur) || !Number.isInteger(b.largeur)) fail(where, 'profondeur et largeur entières');
  if (o.ordre !== undefined) b.ordre = order(o.ordre, where);
  if (o.attente !== undefined) b.attente = num(o, 'attente', where, 0, 60);
  if (o.trajet !== undefined) b.trajet = points(o.trajet, where);
  return b;
}

function rect(v: unknown, where: string): WallRect {
  const o = obj(v, where);
  const type = o.type;
  if (typeof type !== 'string' || !(WALL_TYPES as readonly string[]).includes(type)) fail(where, `terrain inconnu : ${String(type)}`);
  return { type: type as WallType, x0: num(o, 'x0', where), y0: num(o, 'y0', where), x1: num(o, 'x1', where), y1: num(o, 'y1', where) };
}

function wave(v: unknown, where: string): EnemyWave {
  const o = obj(v, where);
  const blocs = o.blocs;
  if (!Array.isArray(blocs) || blocs.length === 0) fail(where, 'une vague a au moins un bloc');
  const w: { -readonly [K in keyof EnemyWave]: EnemyWave[K] } = {
    temps: num(o, 'temps', where, 0, 3600),
    blocs: blocs.map((b, i) => block(b, `${where}, bloc ${i + 1}`)),
  };
  if (o.ordre !== undefined) w.ordre = order(o.ordre, where);
  return w;
}

/** Lit et valide un niveau décrit en JSON. Lève une erreur claire si le fichier est incorrect. */
export function parseLevel(raw: unknown): CampaignLevel {
  const o = obj(raw, '?');
  const where = typeof o.id === 'string' ? o.id : '?';
  const blocs = o.blocs;
  if (!Array.isArray(blocs) || blocs.length === 0) fail(where, 'au moins un bloc ennemi');
  const l: { -readonly [K in keyof CampaignLevel]: CampaignLevel[K] } = {
    numero: num(o, 'numero', where, 1, 999),
    id: str(o, 'id', where),
    nom: str(o, 'nom', where),
    description: str(o, 'description', where),
    ordre: order(o.ordre, where),
    roi: o.roi === true,
    prime: num(o, 'prime', where, 0),
    plafondHeroique: num(o, 'plafondHeroique', where, 1),
    dureeMax: num(o, 'dureeMax', where, 10, 3600),
    blocs: blocs.map((b, i) => block(b, `${where}, bloc ${i + 1}`)),
  };
  if (o.partOr !== undefined) l.partOr = num(o, 'partOr', where, 0, 1);
  if (o.objectif !== undefined) {
    if (o.objectif !== 'aneantir' && o.objectif !== 'survivre') fail(where, `objectif inconnu : ${String(o.objectif)}`);
    l.objectif = o.objectif;
  }
  if (o.champ !== undefined) l.champ = zone(o.champ, `${where}, champ`);
  if (o.zoneJoueur !== undefined) l.zoneJoueur = zone(o.zoneJoueur, `${where}, zone du joueur`);
  if (o.zoneEnnemie !== undefined) l.zoneEnnemie = zone(o.zoneEnnemie, `${where}, zone ennemie`);
  if (o.terrain !== undefined) {
    if (!Array.isArray(o.terrain)) fail(where, 'terrain : liste de rectangles');
    l.terrain = o.terrain.map((r, i) => rect(r, `${where}, terrain ${i + 1}`));
  }
  if (o.vagues !== undefined) {
    if (!Array.isArray(o.vagues)) fail(where, 'vagues : liste');
    l.vagues = o.vagues.map((w, i) => wave(w, `${where}, vague ${i + 1}`));
    for (let i = 1; i < l.vagues.length; i++) if (l.vagues[i]!.temps < l.vagues[i - 1]!.temps) fail(where, 'vagues dans l’ordre des instants');
  }
  if (o.ameliorations !== undefined) {
    if (!Array.isArray(o.ameliorations)) fail(where, 'ameliorations : liste d’identifiants');
    l.ameliorations = o.ameliorations.map((id) => {
      const s = SKILLS.find((k) => k.id === id);
      if (!s) fail(where, `amélioration inconnue : ${String(id)}`);
      if (s.effets.some((e) => EFFETS_HORS_ENNEMI.includes(e.type))) fail(where, `amélioration sans objet pour l’ennemi : ${s.id}`);
      return s.id;
    });
  }
  // Un bloc avec son propre ordre devient un groupe : au plus ORDRES_GROUPE.groupesMax par armée.
  const grouped = l.blocs.filter((b) => b.ordre !== undefined || b.attente !== undefined || b.trajet !== undefined).length;
  if (grouped > ORDRES_GROUPE.groupesMax) fail(where, `au plus ${ORDRES_GROUPE.groupesMax} blocs avec leur propre ordre (${grouped})`);
  return l;
}

/** Niveaux dans l'ordre des numéros (1, 2, 3…). */
export const LEVELS: readonly CampaignLevel[] = RAW_LEVELS.map((raw: unknown) => parseLevel(raw));

LEVELS.forEach((l, i) => {
  if (l.numero !== i + 1) throw new Error(`Niveau ${l.id} : numéro ${l.numero} au lieu de ${i + 1}`);
});
