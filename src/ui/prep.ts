// Écran de préparation : cases de forme (sélection et achats), pinceau et gomme à taille réglable
// (unités par coup), outil Ordres (encadrer, copier, coller, déplacer, ordres par groupe et flèche
// courbe), aperçu exact avant chaque pose, annulation, formations enregistrées, choix de la bataille,
// ordre MARCHE/TENIR et bouton COMBATTRE.
import { type CampaignLevel, levelLayout } from '../data/campaign.ts';
import { ORDER_NAMES, ORDRES_GROUPE, type OrderId } from '../data/combat.ts';
import { PREP_COLORS } from '../data/colors.ts';
import { type BattleLayout, PRACTICE_BATTLES, PREP, type PracticeBattle, type Zone } from '../data/prep.ts';
import type { Scenario } from '../data/scenario.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { enemyFormation, playerFormation } from '../prep/battle.ts';
import {
  type CellRect,
  Formation,
  type GroupDef,
  History,
  type Pattern,
  type PlacePlan,
  arrowAt,
  arrowBend,
  arrowFromTrajet,
  clampWait,
  rectFromCorners,
} from '../prep/formation.ts';
import { FormationStore, browserStore, parsePattern } from '../prep/storage.ts';
import type { Camera } from '../render/camera.ts';
import { shapeOutline } from '../render/shapes.ts';
import type { ToolHandler } from './input.ts';

export type ToolId = 'vue' | 'pinceau' | 'gomme' | 'ordres';

export const TOOL_NAMES: Readonly<Record<ToolId, string>> = {
  vue: 'Vue',
  pinceau: 'Pinceau',
  gomme: 'Gomme',
  ordres: 'Ordres',
};

const TOOL_HINTS: Readonly<Record<ToolId, string>> = {
  vue: 'Glisser : déplacer la vue · double-clic sur un Cercle : Roi',
  pinceau: 'Glisser pour peindre · taille : [ et ] ou Ctrl+molette · double-clic sur un Cercle : Roi',
  gomme: 'Cliquer ou glisser sur les unités pour les retirer · taille : [ et ] ou Ctrl+molette',
  ordres:
    'Encadrer des unités, ou toucher un groupe ou sa flèche · tirer l\u2019étiquette d\u2019un groupe pour sa flèche · poignées : courber, déplacer la pointe',
};

/** Outils dont la taille se règle (unités par coup). */
type SizedTool = 'pinceau' | 'gomme';

/** Taille bornée et entière (1 à 1 000). */
export function clampSize(n: number): number {
  if (!Number.isFinite(n)) return PREP.tailleMin;
  return Math.min(PREP.tailleMax, Math.max(PREP.tailleMin, Math.round(n)));
}

/** Curseur logarithmique (0 à 1 000) -> taille, et inverse. */
export function sizeFromSlider(v: number): number {
  const pos = Math.round(Math.min(1000, Math.max(0, v)));
  // Les tailles rapides tombent juste (le curseur s'y arrête au lieu de 499 ou 501).
  for (const q of PREP.taillesRapides) if (rawSlider(q) === pos) return q;
  const t = pos / 1000;
  return clampSize(Math.exp(Math.log(PREP.tailleMin) + t * (Math.log(PREP.tailleMax) - Math.log(PREP.tailleMin))));
}

function rawSlider(n: number): number {
  const lo = Math.log(PREP.tailleMin);
  return Math.round((1000 * (Math.log(clampSize(n)) - lo)) / (Math.log(PREP.tailleMax) - lo));
}

export function sliderFromSize(n: number): number {
  return rawSlider(n);
}

/**
 * Textes d'une case de forme : grand « possédées / capacité » (sans capacité en bataille d'essai),
 * « À placer : N » ou « Tout est placé » (« Aucune » sans unité), et le résumé lu au lecteur d'écran.
 */
export function tileTexts(nom: string, owned: number, cap: number | null, placed: number): { count: string; toPlace: string; label: string } {
  const left = Math.max(0, owned - placed);
  // Bac à sable : armée sans limite (formes débloquées).
  if (owned === Infinity) return { count: 'Sans limite', toPlace: `${fr(placed)} placées`, label: `${nom} : sans limite · ${fr(placed)} placées` };
  const count = cap !== null ? `${fr(owned)} / ${fr(cap)}` : fr(owned);
  const toPlace = owned <= 0 ? 'Aucune' : left > 0 ? `À placer : ${fr(left)}` : 'Tout est placé';
  const army = cap !== null ? `armée ${fr(owned)} sur ${fr(cap)} au plus (capacité)` : `${fr(owned)} en réserve d\u2019essai`;
  return { count, toPlace, label: `${nom} : ${army} · ${toPlace}` };
}

/** Taille suivante ou précédente parmi les raccourcis (touches [ et ], Ctrl+molette). */
export function stepSize(n: number, dir: 1 | -1): number {
  const q = PREP.taillesRapides;
  if (dir > 0) return q.find((v) => v > n) ?? PREP.tailleMax;
  return [...q].reverse().find((v) => v < n) ?? PREP.tailleMin;
}

/** État d'achat d'une forme, affiché dans sa case (campagne seulement). */
export interface ShopTile {
  readonly unlocked: boolean;
  readonly cap: number;
  /** Nombre maximal recrutable maintenant (or et capacité). */
  readonly max: number;
  /** Pourquoi l'achat est impossible (vide sinon) ; pour une forme verrouillée : prérequis ou prix. */
  readonly reason: string;
  readonly unlockCost: number;
  readonly unlockOk: boolean;
  /** Forme interdite (défi de Rassemblement) : ni achat ni déblocage, la raison est dans `reason`. */
  readonly forbidden?: boolean;
}

/** Jauge au-dessus du bandeau fournie par la boutique (Rassemblement : budget dépensé). */
export interface ShopGauge {
  readonly text: string;
  readonly title: string;
  /** Remplissage (0-1). */
  readonly fill: number;
  /** Budget entièrement dépensé (couleur de la jauge). */
  readonly full: boolean;
}

/** Achats depuis les cases de forme (fourni par la campagne ; absent en bataille d'essai et en duel). */
export interface TileShop {
  /** null : pas d'achat pour cette forme (case affichée comme une réserve). */
  shopTile(kind: number): ShopTile | null;
  /** Place sur le champ : cases occupées par toute l'armée possédée / cases disponibles. */
  places(): { occupees: number; disponibles: number };
  buy(kind: number, n: number): void;
  unlock(kind: number): void;
  /** Jauge propre à la boutique (sinon : armée placée face au plafond HÉROÏQUE). */
  gauge?(): ShopGauge;
}

interface Tile {
  root: HTMLElement;
  choice: HTMLButtonElement;
  /** « Armée » : possédées / capacité (campagne) ou possédées (essai). */
  word: HTMLElement;
  count: HTMLElement;
  gauge: HTMLElement;
  gaugeFill: HTMLElement;
  /** « À placer : N » ou « Tout est placé ». */
  toPlace: HTMLElement;
  price: HTMLElement;
  infos: HTMLElement;
  buyRow: HTMLElement;
  buy: HTMLButtonElement[];
  unlock: HTMLButtonElement;
}

/** Bouton indisponible qui reste cliquable pour donner la raison (utile au doigt, sans infobulle). */
function setAvailable(b: HTMLButtonElement, ok: boolean, title: string, reason: string): void {
  b.classList.toggle('indispo', !ok);
  b.setAttribute('aria-disabled', String(!ok));
  b.dataset.raison = ok ? '' : reason;
  // L'infobulle dit toujours ce que fait le bouton, puis pourquoi c'est impossible.
  b.title = ok || !reason || reason === title ? title : `${title} · ${reason}`;
}

export interface PrepCallbacks {
  /** La formation du joueur ou l'armée ennemie a changé (réafficher). */
  changed(): void;
  /** Le joueur lance le combat. */
  fight(): void;
  /** Message bref à l'écran. */
  message(text: string): void;
}

const fr = (v: number): string => v.toLocaleString('fr-FR');

/** Fenêtres de l'écran de préparation (une seule ouverte à la fois). */
export const PANELS = ['niveaux', 'formations', 'sauvegarde', 'ameliorations', 'atouts'] as const;

function $(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e;
}

function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Icône SVG d'une forme (création RIP2, même contour que le rendu). */
export function shapeIcon(kind: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '-1.4 -1.4 2.8 2.8');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icone-forme');
  const pts = shapeOutline(UNITS[kind]!.id);
  const poly = document.createElementNS(SVG_NS, 'polygon');
  // Pointe vers le haut dans l'interface (rotation de -90°), y inversé pour l'écran.
  poly.setAttribute('points', pts.map(([x, y]) => `${(-y).toFixed(3)},${(-x).toFixed(3)}`).join(' '));
  svg.append(poly);
  return svg;
}

interface Drag {
  kind: 'peinture' | 'gomme' | 'vue' | 'cadre' | 'deplacement' | 'collage' | 'formation' | 'fleche' | 'poignee' | 'pointe' | 'groupe';
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  /** Coordonnées monde du dernier point traité. */
  wx: number;
  wy: number;
  /** Peinture différée (appui sur une case occupée : on attend un glissement). */
  pending: boolean;
  moved: boolean;
  /** Tactile : pinceau, gomme, collage… ne posent qu'au relâchement (l'appui montre l'aperçu). */
  touch: boolean;
  /** Groupe visé (flèche, poignées, appui sur un groupe). */
  group: number;
}

/** Formation enregistrée en attente de pose (aperçu, puis appui sur le champ ou Entrée). */
interface PendingFormation {
  readonly pattern: Pattern;
  readonly name: string;
  readonly c: number;
  readonly r: number;
}

export class PrepScreen implements ToolHandler {
  player: Formation;
  enemy: Formation;
  battle: PracticeBattle | CampaignLevel | Scenario;
  /** Nom des unités fournies sans achat (bataille d'essai : « réserve d'essai » ; Tactique : « armée imposée »). */
  reserveName = 'réserve d\u2019essai';
  tool: ToolId = 'pinceau';
  /** Tailles du pinceau et de la gomme (unités par coup), mémorisées. */
  readonly sizes: Record<SizedTool, number> = { pinceau: PREP.taillePinceau, gomme: PREP.tailleGomme };
  kind = 0;
  order: OrderId = 'marche';
  selection: CellRect | null = null;
  clipboard: Pattern | null = null;
  /** Mode collage : le prochain appui pose le presse-papiers. */
  pasting = false;
  /** Mode flèche : le prochain glisser (ou appui) sur le champ donne sa flèche à la sélection. */
  tracing = false;
  /** Groupe choisi en entier (appui sur le groupe ou sa flèche) ; -1 : sélection rectangulaire. */
  selGroup = -1;
  /** Formation enregistrée montrée en aperçu, posée au prochain appui sur le champ. */
  pendingFormation: PendingFormation | null = null;
  /** Flèche en cours de modification (monde : départ, poignée, pointe) pour l'aperçu. */
  private dragArrow: number[] | null = null;
  /** Achats depuis les cases (campagne) ; null = pas d'achat. */
  shop: TileShop | null = null;
  readonly history = new History();
  readonly store = new FormationStore(browserStore());
  enabled = true;
  /** Le Roi peut être couronné (campagne : compétence Général ; essai : toujours). */
  kingAllowed = true;
  /** Message affiché quand le Roi n'est pas encore disponible. */
  kingRefusal = '';
  /** Clé du brouillon de la formation (une par contexte : campagne, batailles d'essai). */
  private baseDraftKey: string = PREP.cleBrouillon;
  /** Un brouillon par taille de zone (faux en Bac à sable : la zone change sans cesse, un seul brouillon). */
  draftPerZone = true;
  /** Clé effective : celle du contexte, suivie de la taille de la zone si elle n'est pas celle par défaut. */
  private draftKey: string = PREP.cleBrouillon;
  /** Champ et zones de la bataille choisie. */
  layout: BattleLayout = levelLayout({});

  private readonly camera: Camera;
  private readonly cb: PrepCallbacks;
  private readonly overlay: HTMLCanvasElement;
  private readonly octx: CanvasRenderingContext2D | null;
  private drag: Drag | null = null;
  private hoverX = NaN;
  private hoverY = NaN;
  private moveOffset: [number, number] = [0, 0];
  private lastTapAt = -Infinity;
  private lastTapX = 0;
  private lastTapY = 0;
  private lastTapOnUnit = false;
  private readonly ground = new Float64Array(2);
  private overlayDirty = true;

  // Éléments d'interface.
  private readonly tiles: Tile[] = [];
  /** Centres des groupes (x, y, nombre) pour la version `centersVersion` de la formation. */
  private readonly centers = new Float64Array(3 * ORDRES_GROUPE.groupesMax);
  private centersVersion = -1;
  private readonly toolButtons = new Map<ToolId, HTMLButtonElement>();

  constructor(camera: Camera, overlay: HTMLCanvasElement, cb: PrepCallbacks) {
    this.camera = camera;
    this.overlay = overlay;
    this.octx = overlay.getContext('2d');
    this.cb = cb;
    this.player = playerFormation();
    this.battle = PRACTICE_BATTLES[0]!;
    this.enemy = enemyFormation(this.battle);
    const draft = parsePattern(this.safeGet(this.draftKey));
    if (draft) this.player.load(draft);
    this.loadSizes();
    this.buildPalette();
    this.buildTools();
    this.buildLaunch();
    this.buildLevels();
    this.buildFormations();
    this.buildGroups();
    this.buildSizes();
    this.setTool('pinceau');
    this.selectKind(0);
    this.refresh();
  }

  private safeGet(key: string): string | null {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------- construction de l'interface

  private buildPalette(): void {
    const root = $('palette');
    root.replaceChildren();
    for (let k = 0; k < KIND_COUNT; k++) {
      const u = UNITS[k]!;
      // Case : bouton de choix (icône, « Armée » possédées / capacité, jauge), « À placer : N », prix
      // à l'unité et achats +1 / +10 / Max (ou déblocage). Les achats sont des boutons séparés : ils ne
      // choisissent pas la forme et ne peignent pas.
      const tile = make('div', 'tuile');
      tile.dataset.forme = u.id;
      const choice = make('button', 'tuile-choix');
      choice.type = 'button';
      choice.setAttribute('role', 'radio');
      choice.setAttribute('aria-label', u.nom);
      const armee = make('span', 'tuile-armee');
      const word = make('span', 'tuile-mot', 'Armée');
      const count = make('span', 'tuile-compte', '0 / 0');
      armee.append(word, count);
      choice.append(shapeIcon(k), armee);
      choice.addEventListener('click', () => this.selectKind(k));
      const gauge = make('span', 'tuile-jauge');
      gauge.setAttribute('aria-hidden', 'true');
      const gaugeFill = make('span', 'tuile-jauge-remplie');
      gauge.append(gaugeFill);
      const infos = make('div', 'tuile-infos');
      const toPlace = make('span', 'tuile-placer');
      const price = make('span', 'tuile-prix', `${fr(u.or)} or/u`);
      infos.append(toPlace, price);
      const buyRow = make('div', 'tuile-achat');
      buyRow.setAttribute('role', 'group');
      buyRow.setAttribute('aria-label', `Acheter des ${u.nom}s`);
      const buy: HTMLButtonElement[] = [];
      for (const n of [1, 10, 0]) {
        const b = make('button', '', n > 0 ? `+${n}` : 'Max');
        b.type = 'button';
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          this.buyClick(k, b, n);
        });
        buy.push(b);
        buyRow.append(b);
      }
      const unlock = make('button', 'tuile-debloquer', 'Débloquer');
      unlock.type = 'button';
      unlock.addEventListener('click', (e) => {
        e.stopPropagation();
        if (unlock.dataset.raison) this.cb.message(unlock.dataset.raison);
        else this.shop?.unlock(k);
      });
      tile.append(choice, gauge, infos, buyRow, unlock);
      root.append(tile);
      this.tiles.push({ root: tile, choice, word, count, gauge, gaugeFill, toPlace, price, infos, buyRow, buy, unlock });
    }
  }

  private buyClick(k: number, b: HTMLButtonElement, n: number): void {
    if (!this.shop) return;
    if (b.dataset.raison) {
      this.cb.message(b.dataset.raison);
      return;
    }
    const max = this.shop.shopTile(k)?.max ?? 0;
    this.shop.buy(k, n > 0 ? n : max);
  }

  /** Panneau des ordres du groupe (outil Ordres). */
  private buildGroups(): void {
    const range = $('ordres-attente') as HTMLInputElement;
    range.max = String(ORDRES_GROUPE.attenteMax);
    range.addEventListener('input', () => {
      $('ordres-attente-val').textContent = this.waitText(Number(range.value));
    });
    range.addEventListener('change', () => {
      if (range.getAttribute('aria-disabled') === 'true') return;
      this.applyGroup({ attente: clampWait(Number(range.value)) });
    });
    $('ordres-marche').addEventListener('click', () => this.setOrder('marche'));
    $('ordres-tenir').addEventListener('click', () => this.setOrder('tenir'));
    $('ordres-fleche').addEventListener('click', () => {
      const b = $('ordres-fleche') as HTMLButtonElement;
      if (b.dataset.raison) {
        this.cb.message(b.dataset.raison);
        return;
      }
      this.tracing = !this.tracing;
      if (this.tracing) this.cb.message('Glissez du groupe vers sa destination (ou touchez la destination) · Échap : annuler');
      this.overlayDirty = true;
      this.refresh();
    });
    $('ordres-sans-fleche').addEventListener('click', () => this.applyGroup({ trajet: [], fleche: undefined }));
    $('ordres-supprimer').addEventListener('click', () => {
      const ids = this.selectionIds();
      if (ids.length === 0) return;
      this.history.record(this.player, () => this.player.clearGroupOrder(ids));
      this.tracing = false;
      this.selGroup = -1;
      this.cb.message('Ordre supprimé : ces unités reprennent l\u2019ordre de l\u2019armée');
      this.changed();
    });
  }

  // ---------------------------------------------------------------- taille du pinceau et de la gomme

  private loadSizes(): void {
    try {
      const raw: unknown = JSON.parse(this.safeGet(PREP.cleOutils) ?? 'null');
      if (raw && typeof raw === 'object') {
        const o = raw as Record<string, unknown>;
        if (typeof o.pinceau === 'number') this.sizes.pinceau = clampSize(o.pinceau);
        if (typeof o.gomme === 'number') this.sizes.gomme = clampSize(o.gomme);
      }
    } catch {
      // mémoire abîmée : tailles par défaut
    }
  }

  private saveSizes(): void {
    try {
      globalThis.localStorage?.setItem(PREP.cleOutils, JSON.stringify(this.sizes));
    } catch {
      // stockage indisponible : sans conséquence
    }
  }

  /** Outil dont la taille est affichée (pinceau ou gomme), ou null. */
  private sizedTool(): SizedTool | null {
    return this.tool === 'pinceau' || this.tool === 'gomme' ? this.tool : null;
  }

  /** Change la taille de l'outil courant (ou de `tool`) : 1 à 1 000 unités par coup, mémorisée. */
  setSize(n: number, tool: SizedTool | null = this.sizedTool()): void {
    if (!tool) return;
    this.sizes[tool] = clampSize(n);
    this.saveSizes();
    this.overlayDirty = true;
    this.refreshSizes();
  }

  private buildSizes(): void {
    const slider = $('taille-curseur') as HTMLInputElement;
    const input = $('taille-valeur') as HTMLInputElement;
    slider.min = '0';
    slider.max = '1000';
    input.min = String(PREP.tailleMin);
    input.max = String(PREP.tailleMax);
    slider.addEventListener('input', () => this.setSize(sizeFromSlider(Number(slider.value))));
    input.addEventListener('change', () => this.setSize(Number(input.value)));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
      e.stopPropagation();
    });
    const quick = $('taille-rapides');
    quick.replaceChildren();
    for (const v of PREP.taillesRapides) {
      const b = make('button', '', fr(v));
      b.type = 'button';
      b.dataset.taille = String(v);
      b.title = `${fr(v)} unité${v > 1 ? 's' : ''} par coup`;
      b.addEventListener('click', () => this.setSize(v));
      quick.append(b);
    }
  }

  private refreshSizes(): void {
    const tool = this.sizedTool();
    const panel = $('taille');
    const show = this.enabled && tool !== null && !this.pasting && !this.pendingFormation;
    if (panel.hidden === show) panel.hidden = !show;
    if (!tool) return;
    const n = this.sizes[tool];
    $('taille-titre').textContent = tool === 'pinceau' ? 'Pinceau' : 'Gomme';
    $('taille-unite').textContent = n > 1 ? 'unités par coup' : 'unité par coup';
    const slider = $('taille-curseur') as HTMLInputElement;
    const input = $('taille-valeur') as HTMLInputElement;
    if (document.activeElement !== slider) slider.value = String(sliderFromSize(n));
    if (document.activeElement !== input) input.value = String(n);
    for (const b of $('taille-rapides').querySelectorAll<HTMLButtonElement>('button')) {
      const on = Number(b.dataset.taille) === n;
      b.classList.toggle('actif', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  /** Ctrl+molette sur le champ : taille suivante / précédente. Renvoie vrai si la molette est prise. */
  wheel(deltaY: number, ctrl: boolean): boolean {
    if (!this.enabled || !ctrl || !this.sizedTool()) return false;
    if (deltaY !== 0) this.setSize(stepSize(this.sizes[this.sizedTool()!], deltaY < 0 ? 1 : -1));
    return true;
  }

  private waitText(s: number): string {
    return s > 0 ? `${clampWait(s)} s` : 'non';
  }

  private buildTools(): void {
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-outil]')) {
      const id = b.dataset.outil as ToolId;
      this.toolButtons.set(id, b);
      b.addEventListener('click', () => this.setTool(id));
    }
    $('btn-annuler').addEventListener('click', () => this.undo());
    $('btn-effacer').addEventListener('click', () => this.clearAll());
    $('btn-tout-placer').addEventListener('click', () => this.placeAll());
    $('btn-copier').addEventListener('click', () => this.copy());
    $('btn-coller').addEventListener('click', () => this.startPaste());
    $('btn-supprimer').addEventListener('click', () => this.deleteSelection());
  }

  private buildLaunch(): void {
    $('btn-marche').addEventListener('click', () => this.setOrder('marche'));
    $('btn-tenir').addEventListener('click', () => this.setOrder('tenir'));
    $('btn-combattre').addEventListener('click', () => this.fight());
  }

  private buildLevels(): void {
    // La liste (campagne et batailles d'essai) est construite par l'écran de campagne (ui/campaign.ts).
    $('btn-niveaux').addEventListener('click', () => this.showPanel('niveaux'));
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-fermer]')) {
      b.addEventListener('click', () => this.showPanel(b.dataset.fermer!, false));
    }
  }

  private buildFormations(): void {
    $('btn-formations').addEventListener('click', () => {
      this.renderFormations();
      this.showPanel('formations');
    });
    const form = $('formations-form') as HTMLFormElement;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('formations-nom') as HTMLInputElement;
      this.saveFormation(input.value);
      input.value = '';
    });
  }

  showPanel(id: string, show?: boolean): void {
    const el = $(id);
    const visible = show ?? el.hidden;
    for (const other of PANELS) if (other !== id) $(other).hidden = true;
    el.hidden = !visible;
  }

  private renderFormations(): void {
    const list = $('formations-liste');
    list.replaceChildren();
    const saved = this.store.list();
    if (saved.length === 0) {
      list.append(make('div', 'vide', 'Aucune formation enregistrée.'));
      return;
    }
    for (const f of saved) {
      const row = make('div', 'formation');
      let n = 0;
      let v = 0;
      for (let i = 0; i < f.motif.cells.length; i += 3) {
        n++;
        v += UNITS[f.motif.cells[i]!]!.or;
      }
      const info = make('span', 'formation-info');
      info.append(make('span', 'formation-nom', f.nom), make('span', 'petit', `${fr(n)} unités · ${fr(v)} or${f.motif.king >= 0 ? ' · Roi' : ''}`));
      const load = make('button', '', 'Charger');
      load.type = 'button';
      load.addEventListener('click', () => this.loadFormation(f.motif, f.nom));
      const del = make('button', '', 'Supprimer');
      del.type = 'button';
      del.setAttribute('aria-label', `Supprimer ${f.nom}`);
      del.addEventListener('click', () => {
        this.store.remove(f.nom);
        this.renderFormations();
      });
      row.append(info, load, del);
      list.append(row);
    }
  }

  // ---------------------------------------------------------------- actions

  setTool(t: ToolId): void {
    this.tool = t;
    this.pasting = false;
    this.tracing = false;
    this.pendingFormation = null;
    if (t !== 'ordres') {
      this.selection = null;
      this.selGroup = -1;
    }
    for (const [id, b] of this.toolButtons) {
      b.classList.toggle('actif', id === t);
      b.setAttribute('aria-pressed', String(id === t));
    }
    this.overlayDirty = true;
    this.refresh();
  }

  selectKind(k: number): void {
    this.kind = k;
    this.tiles.forEach((t, i) => {
      t.root.classList.toggle('actif', i === k);
      t.choice.setAttribute('aria-checked', String(i === k));
    });
    if (this.tool !== 'pinceau') this.setTool('pinceau');
  }

  /**
   * MARCHE / TENIR : pour la sélection si des unités sont sélectionnées (ordre de groupe),
   * sinon pour toute l'armée (et les unités sans ordre de groupe).
   */
  setOrder(o: OrderId): void {
    if (!this.enabled) return;
    if (this.selectionIds().length > 0) {
      this.applyGroup({ ordre: o });
      return;
    }
    this.order = o;
    this.refreshOrderButtons();
    this.saveDraft();
  }

  /** Ordre de toute l'armée (sans toucher aux groupes). */
  setArmyOrder(o: OrderId): void {
    this.order = o;
    this.refreshOrderButtons();
  }

  private refreshOrderButtons(): void {
    const ids = this.selectionIds();
    const o = ids.length > 0 ? this.baseDef(ids).ordre : this.order;
    const scope = ids.length > 0 ? 'la sélection' : 'toute l\u2019armée';
    for (const [id, v] of [['btn-marche', 'marche'], ['btn-tenir', 'tenir']] as const) {
      const b = $(id);
      b.classList.toggle('actif', o === v);
      b.setAttribute('aria-pressed', String(o === v));
      b.title = v === 'marche' ? `MARCHE pour ${scope} : avancer et pousser au contact (M)` : `TENIR pour ${scope} : garder sa place tout le combat (M)`;
    }
    $('lancement').classList.toggle('pour-selection', ids.length > 0);
    for (const [id, v] of [['ordres-marche', 'marche'], ['ordres-tenir', 'tenir']] as const) {
      const b = $(id);
      b.classList.toggle('actif', o === v);
      b.setAttribute('aria-pressed', String(o === v));
    }
  }

  // ---------------------------------------------------------------- ordres par groupe

  /** Unités dans la sélection courante (le groupe choisi en entier, ou le rectangle encadré). */
  selectionIds(): number[] {
    if (this.pasting || this.pendingFormation) return [];
    if (this.selGroup >= 0) return this.player.groupIds(this.selGroup);
    return this.selection ? this.player.idsInRect(this.selection) : [];
  }

  /** Choisit tout le groupe g (appui sur le groupe, son étiquette ou sa flèche). */
  selectGroup(g: number): void {
    this.selGroup = g;
    this.syncSelection();
    this.overlayDirty = true;
    this.refresh();
  }

  /** Recalcule le cadre d'un groupe choisi (après déplacement, annulation…) ; l'oublie s'il est vide. */
  private syncSelection(): void {
    if (this.selGroup < 0) return;
    const ids = this.player.groupIds(this.selGroup);
    if (ids.length === 0 || !this.player.groups[this.selGroup]) {
      this.selGroup = -1;
      this.selection = null;
      return;
    }
    this.selection = this.player.boundsOf(ids);
  }

  /** Ordre de départ pour modifier la sélection : celui de son groupe commun, sinon l'ordre de l'armée. */
  private baseDef(ids: readonly number[]): GroupDef {
    const { g } = this.player.groupOf(ids);
    const d = g >= 0 ? this.player.groups[g] : null;
    return d ?? { ordre: this.order, attente: 0, trajet: [] };
  }

  /** Modifie l'ordre de la sélection (nouveau groupe, ou son groupe s'il est choisi en entier). Annulable. */
  applyGroup(patch: Partial<GroupDef>): void {
    const ids = this.selectionIds();
    if (ids.length === 0) {
      this.cb.message('Sélectionnez d\u2019abord des unités (outil Ordres)');
      return;
    }
    const def: GroupDef = { ...this.baseDef(ids), ...patch };
    let g = -1;
    this.history.record(this.player, () => (g = this.player.setGroupOrder(ids, def)));
    if (g < 0) this.cb.message(`${ORDRES_GROUPE.groupesMax} groupes au plus : supprimez l\u2019ordre d\u2019un groupe d\u2019abord`);
    else {
      // Le groupe reste choisi : on voit et on règle ses ordres tout de suite.
      this.selGroup = g;
      this.syncSelection();
    }
    this.changed();
  }

  setBattle(id: string): void {
    const b = PRACTICE_BATTLES.find((p) => p.id === id);
    if (!b) return;
    this.setEnemyBattle(b, `Bataille d'essai : ${b.nom}`);
  }

  /** Change l'armée ennemie (bataille d'essai ou niveau de campagne), avec son champ et ses zones. */
  setEnemyBattle(b: PracticeBattle | CampaignLevel | Scenario, msg?: string): void {
    this.battle = b;
    this.layout = levelLayout(b);
    this.enemy = enemyFormation(b);
    this.fitZone();
    if (msg) this.cb.message(msg);
    this.changed();
  }

  /** Suffixe du brouillon pour une zone (vide pour la zone par défaut : anciens brouillons gardés). */
  private draftKeyFor(z: Zone): string {
    const d = PREP.zoneJoueur;
    const same = z.minX === d.minX && z.minY === d.minY && z.maxX === d.maxX && z.maxY === d.maxY;
    return same || !this.draftPerZone ? this.baseDraftKey : `${this.baseDraftKey}.${z.maxX - z.minX}x${z.maxY - z.minY}`;
  }

  /**
   * La zone du joueur a changé de taille (niveau plus grand) : nouvelle formation sur la nouvelle zone,
   * avec le brouillon de cette taille s'il existe, sinon la formation actuelle alignée sur le front.
   */
  private fitZone(): void {
    const z = this.layout.zoneJoueur;
    const old = this.player;
    const oz = old.zone;
    if (z.minX === oz.minX && z.minY === oz.minY && z.maxX === oz.maxX && z.maxY === oz.maxY) return;
    this.saveDraft();
    const pattern = old.toPattern();
    this.player = playerFormation(old.owned, z);
    this.draftKey = this.draftKeyFor(z);
    this.player.loadAligned(parsePattern(this.safeGet(this.draftKey)) ?? pattern);
    this.history.clear();
    this.resetModes();
  }

  /** Oublie sélection, collage, flèche et formation en attente (changement de zone ou de contexte). */
  private resetModes(): void {
    this.selection = null;
    this.selGroup = -1;
    this.pasting = false;
    this.tracing = false;
    this.pendingFormation = null;
    this.dragArrow = null;
  }

  /**
   * Change de contexte (campagne / batailles d'essai) : unités possédées, brouillon propre au
   * contexte, Roi autorisé ou non. Le brouillon du contexte quitté est conservé.
   */
  setContext(owned: readonly number[], draftKey: string, kingAllowed: boolean, kingRefusal = ''): void {
    if (draftKey !== this.baseDraftKey) {
      this.saveDraft();
      this.baseDraftKey = draftKey;
      this.draftKey = this.draftKeyFor(this.player.zone);
      this.player.clear();
      this.player.setOwned(owned);
      const draft = parsePattern(this.safeGet(this.draftKey));
      if (draft) this.player.loadAligned(draft);
      this.history.clear();
      this.resetModes();
    } else {
      this.player.setOwned(owned);
    }
    this.kingAllowed = kingAllowed;
    this.kingRefusal = kingRefusal;
    if (!kingAllowed) this.player.king = -1;
    this.changed();
  }

  /** Remplace la formation du joueur (Bac à sable : armée d'un niveau chargé) ; annulation remise à zéro. */
  resetPlayer(fill: (f: Formation) => void): void {
    fill(this.player);
    this.history.clear();
    this.resetModes();
    this.changed();
  }

  undo(): void {
    if (this.history.undo(this.player)) {
      // La sélection reste (on peut corriger un ordre de suite), sauf si elle ne contient plus rien.
      this.tracing = false;
      this.syncSelection();
      if (this.selGroup < 0 && this.selection && this.player.idsInRect(this.selection).length === 0) this.selection = null;
      this.changed();
    } else {
      this.cb.message('Rien à annuler');
    }
  }

  /** Pose toute la réserve (si la place libre est trop morcelée, l'armée entière est reposée). */
  placeAll(): void {
    const f = this.player;
    if (f.allPlaced()) {
      this.cb.message('Tout est déjà placé');
      return;
    }
    if (f.owned.some((n) => n === Infinity)) {
      this.cb.message('Armée sans limite : peignez-la au pinceau');
      return;
    }
    const before = f.count;
    let res: 'pose' | 'repose' | 'impossible' = 'pose';
    this.history.record(f, () => (res = f.placeAll()));
    this.selection = null;
    this.selGroup = -1;
    this.changed();
    const r = res as 'pose' | 'repose' | 'impossible';
    if (r === 'pose') this.cb.message(`${fr(f.count - before)} unités posées (ANNULER pour revenir)`);
    else if (r === 'repose') this.cb.message('Place libre trop morcelée : toute l\u2019armée a été reposée en bloc (ANNULER pour revenir)');
    else this.cb.message('Cette zone est trop petite pour toute l\u2019armée : les unités restantes attendent en réserve');
  }

  clearAll(): void {
    if (this.player.count === 0) return;
    this.history.record(this.player, () => this.player.clear());
    this.selection = null;
    this.selGroup = -1;
    this.changed();
    this.cb.message('Formation effacée (ANNULER pour revenir)');
  }

  copy(): void {
    if (!this.selection) {
      this.cb.message('Sélectionnez d’abord des unités (outil Ordres)');
      return;
    }
    const p = this.selGroup >= 0 ? this.player.copyIds(this.selectionIds()) : this.player.copy(this.selection);
    if (!p) {
      this.cb.message('La sélection est vide');
      return;
    }
    this.clipboard = p;
    this.cb.message(`${fr(p.cells.length / 3)} unités copiées`);
    this.refresh();
  }

  startPaste(): void {
    if (!this.clipboard) {
      this.cb.message('Rien à coller : copiez d’abord une sélection');
      return;
    }
    if (this.tool !== 'ordres') this.setTool('ordres');
    this.pendingFormation = null;
    this.pasting = true;
    this.overlayDirty = true;
    this.cb.message('Cliquez sur le champ pour coller (Échap pour annuler)');
    this.refresh();
  }

  deleteSelection(): void {
    const sel = this.selection;
    if (!sel) return;
    const ids = this.selectionIds();
    let n = 0;
    this.history.record(this.player, () => (n = this.player.deleteIds(ids)));
    this.selection = null;
    this.selGroup = -1;
    if (n > 0) this.cb.message(`${fr(n)} unités retirées`);
    this.changed();
  }

  saveFormation(name: string): void {
    if (this.player.count === 0) {
      this.cb.message('La formation est vide');
      return;
    }
    const n = name.trim() || `Formation ${this.store.list().length + 1}`;
    if (this.store.save(n, this.player.toPattern(), Date.now())) this.cb.message(`Formation « ${n} » enregistrée`);
    else this.cb.message('Enregistrement impossible : stockage du navigateur indisponible');
    this.renderFormations();
  }

  /**
   * Formation enregistrée : d'abord en aperçu à sa place exacte (gris : unités qui manquent ou hors de
   * la zone), posée au prochain appui sur le champ (ou Entrée) ; Échap annule.
   */
  loadFormation(p: Pattern, name: string): void {
    const f = this.player;
    const c = f.cols - p.width;
    const r = Math.round((f.rows - p.height) / 2);
    this.pasting = false;
    this.tracing = false;
    this.pendingFormation = { pattern: p, name, c: p.width === f.cols && p.height === f.rows ? 0 : c, r: p.width === f.cols && p.height === f.rows ? 0 : r };
    this.showPanel('formations', false);
    const plan = this.formationPlan()!;
    const missing = plan.bad.length / 3;
    this.cb.message(
      `Aperçu de « ${name} » : ${fr(plan.ok.length / 3)} unités${missing > 0 ? `, ${fr(missing)} manquantes (en gris)` : ''} · touchez le champ ou Entrée pour la poser, Échap pour annuler`,
    );
    this.overlayDirty = true;
    this.refresh();
  }

  /** Plan de la formation en attente (pose exacte, la formation actuelle étant d'abord vidée). */
  formationPlan(): (PlacePlan & { idx: number[] }) | null {
    const pf = this.pendingFormation;
    return pf ? this.player.pastePlan(pf.pattern, pf.c, pf.r, true) : null;
  }

  /** Pose la formation en attente (annulable d'un coup). */
  confirmFormation(): void {
    const pf = this.pendingFormation;
    if (!pf) return;
    this.pendingFormation = null;
    let res = { placed: 0, skipped: 0 };
    this.history.record(this.player, () => {
      this.player.clear();
      res = this.player.paste(pf.pattern, pf.c, pf.r, true);
    });
    this.selection = null;
    this.selGroup = -1;
    this.changed();
    this.cb.message(
      res.skipped > 0
        ? `« ${pf.name} » chargée : ${fr(res.placed)} unités, ${fr(res.skipped)} manquantes (réserve insuffisante)`
        : `« ${pf.name} » chargée : ${fr(res.placed)} unités`,
    );
  }

  fight(): void {
    if (this.player.count === 0) {
      this.cb.message('Peignez au moins une unité dans la zone cyan');
      return;
    }
    this.cb.fight();
  }

  /** Raccourcis clavier de la préparation. */
  onKey(e: KeyboardEvent): boolean {
    if (!this.enabled) return false;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') this.undo();
      else if (key === 'c') this.copy();
      else if (key === 'v') this.startPaste();
      else return false;
      return true;
    }
    if (e.altKey) return false;
    // Taille du pinceau / de la gomme : [ et ] (ou - et +), répétables.
    if (this.sizedTool() && (e.key === '[' || e.key === ']' || e.key === '-' || e.key === '+' || e.code === 'NumpadAdd' || e.code === 'NumpadSubtract')) {
      const up = e.key === ']' || e.key === '+' || e.code === 'NumpadAdd';
      this.setSize(stepSize(this.sizes[this.sizedTool()!], up ? 1 : -1));
      return true;
    }
    if (e.repeat) return false;
    const digit = /^Digit([1-8])$/.exec(e.code);
    if (digit) {
      this.selectKind(Number(digit[1]) - 1);
      return true;
    }
    switch (e.code) {
      case 'KeyH':
        this.setTool('vue');
        return true;
      case 'KeyP':
      case 'KeyB':
        this.setTool('pinceau');
        return true;
      case 'KeyX':
      case 'KeyE':
        this.setTool('gomme');
        return true;
      case 'KeyO':
      case 'KeyV':
        this.setTool('ordres');
        return true;
      case 'KeyM': {
        const ids = this.selectionIds();
        const cur = ids.length > 0 ? this.baseDef(ids).ordre : this.order;
        this.setOrder(cur === 'marche' ? 'tenir' : 'marche');
        return true;
      }
      case 'Enter':
        if (this.pendingFormation) this.confirmFormation();
        else this.fight();
        return true;
      case 'Delete':
      case 'Backspace':
        this.deleteSelection();
        return true;
      case 'Escape':
        if (this.pendingFormation) {
          this.pendingFormation = null;
          this.cb.message('Formation non chargée');
          this.overlayDirty = true;
          this.refresh();
          return true;
        }
        if (this.tracing) {
          this.tracing = false;
          this.overlayDirty = true;
          this.refresh();
          return true;
        }
        if (this.pasting || this.selection) {
          this.pasting = false;
          this.selection = null;
          this.selGroup = -1;
          this.overlayDirty = true;
          this.refresh();
          return true;
        }
        for (const id of PANELS) $(id).hidden = true;
        return true;
    }
    return false;
  }

  /** Après chaque action discrète (Roi, annuler, effacer, coller, charger…) : affichage et brouillon. */
  private changed(): void {
    this.overlayDirty = true;
    this.refresh();
    this.cb.changed();
    this.saveDraft();
  }

  /** Enregistre le brouillon (formation courante) pour le prochain chargement de la page. */
  private saveDraft(): void {
    try {
      globalThis.localStorage?.setItem(this.draftKey, JSON.stringify(this.player.toPattern()));
    } catch {
      // stockage indisponible : sans conséquence
    }
  }

  /** Compteurs, palette et boutons. */
  refresh(): void {
    const f = this.player;
    for (let k = 0; k < KIND_COUNT; k++) this.refreshTile(k);
    let owned = 0;
    for (let k = 0; k < KIND_COUNT; k++) owned += f.owned[k]!;
    $('cpt-joueur').textContent = `Armée : ${fr(f.count)} / ${fr(owned)} placées`;
    $('cpt-valeur-joueur').textContent = `${fr(f.value())} or`;
    $('cpt-ennemi').textContent = `${fr(this.enemy.count)} unités · ${fr(this.enemy.value())} or`;
    $('cpt-titre').textContent = `${this.battle.nom} · ennemi en ${ORDER_NAMES[this.battle.ordre]}`;
    $('cpt-roi').textContent = f.king >= 0 ? 'Roi couronné' : 'Pas de Roi';
    $('cpt-roi').classList.toggle('actif', f.king >= 0);
    // Jauge au-dessus du bandeau : valeur de l'armée peinte face au plafond HÉROÏQUE du niveau
    // (seules les unités placées comptent : on peut en laisser en réserve).
    const mine = f.value();
    const theirs = this.enemy.value();
    const ceiling = 'plafondHeroique' in this.battle ? this.battle.plafondHeroique : null;
    const sg = this.shop?.gauge?.() ?? null;
    if (sg) {
      $('jauge-remplie').style.width = `${Math.min(100, 100 * sg.fill)}%`;
      $('jauge-seuil').hidden = true;
      $('jauge').classList.toggle('heroique', false);
      $('jauge').classList.toggle('depasse', sg.full);
      $('jauge-texte').textContent = sg.text;
      $('jauge').title = sg.title;
    } else this.refreshHeroGauge(mine, theirs, ceiling);
    ($('btn-annuler') as HTMLButtonElement).disabled = this.history.size === 0;
    ($('btn-effacer') as HTMLButtonElement).disabled = f.count === 0;
    ($('btn-tout-placer') as HTMLButtonElement).disabled = f.allPlaced();
    const pl = this.shop?.places() ?? null;
    $('places').hidden = pl === null;
    if (pl) {
      $('places-montant').textContent = `${fr(pl.occupees)} / ${fr(pl.disponibles)}`;
      $('places').classList.toggle('plein', pl.occupees >= pl.disponibles);
    }
    ($('btn-copier') as HTMLButtonElement).disabled = !this.selection;
    ($('btn-supprimer') as HTMLButtonElement).disabled = !this.selection;
    this.refreshSizes();
    ($('btn-coller') as HTMLButtonElement).disabled = !this.clipboard;
    $('btn-coller').classList.toggle('actif', this.pasting);
    ($('btn-combattre') as HTMLButtonElement).disabled = f.count === 0;
    this.refreshOrderButtons();
    this.refreshGroupPanel();
    $('astuce').textContent = this.pendingFormation
      ? `Aperçu de « ${this.pendingFormation.name} » · toucher le champ ou Entrée : poser · Échap : annuler`
      : this.pasting
        ? 'Aperçu de la copie sous le curseur (gris : sans place ou sans réserve) · cliquer pour coller · Échap : annuler'
        : this.tracing
          ? 'Flèche : glisser du groupe vers sa destination, ou toucher la destination · Échap : annuler'
          : TOOL_HINTS[this.tool];
    for (const b of document.querySelectorAll<HTMLButtonElement>('.niveau')) b.classList.toggle('actif', b.dataset.niveau === this.battle.id);
  }

  /** Jauge par défaut : valeur de l'armée placée face au plafond HÉROÏQUE du niveau (s'il y en a un). */
  private refreshHeroGauge(mine: number, theirs: number, ceiling: number | null): void {
    const scale = Math.max(1, (ceiling ?? theirs) * 1.6, mine);
    const ok = ceiling !== null && mine > 0 && mine <= ceiling;
    $('jauge-remplie').style.width = `${(100 * mine) / scale}%`;
    $('jauge-seuil').hidden = ceiling === null;
    if (ceiling !== null) $('jauge-seuil').style.left = `${(100 * ceiling) / scale}%`;
    $('jauge').classList.toggle('heroique', ok);
    $('jauge').classList.toggle('depasse', ceiling !== null && mine > ceiling);
    $('jauge-texte').textContent = ceiling !== null ? `${fr(mine)} / ${fr(ceiling)} or HÉROÏQUE${ok ? ' ✓' : ''}` : `Armée : ${fr(mine)} or`;
    $('jauge').title =
      ceiling !== null
        ? `HÉROÏQUE : gagner avec une armée de ${fr(ceiling)} or au maximum (seules les unités placées comptent : ` +
          `laissez-en en réserve). Armée placée : ${fr(mine)} or. Repère doré : le plafond.`
        : `Armée placée : ${fr(mine)} or (pas de note HÉROÏQUE ici).`;
  }

  private refreshTile(k: number): void {
    const f = this.player;
    const t = this.tiles[k]!;
    const u = UNITS[k]!;
    const owned = f.owned[k]!;
    const info = this.shop?.shopTile(k) ?? null;
    const left = Math.max(0, f.remaining(k));
    // « Armée » : possédées / capacité (campagne) ; en bataille d'essai, la réserve d'essai.
    const cap = info && info.unlocked ? info.cap : 0;
    const txt = tileTexts(u.nom, owned, info ? cap : null, f.placed[k]!);
    t.count.textContent = txt.count;
    t.word.textContent = 'Armée';
    t.gauge.hidden = !info || !info.unlocked;
    t.gaugeFill.style.width = cap > 0 ? `${Math.min(100, (100 * owned) / cap)}%` : '0%';
    t.toPlace.textContent = txt.toPlace;
    t.choice.setAttribute('aria-label', txt.label);
    t.toPlace.classList.toggle('reste', left > 0);
    t.choice.title = info
      ? `${u.nom} : ${u.role} · armée ${fr(owned)} sur ${fr(cap)} au plus (capacité) · ${fr(f.placed[k]!)} placées, ${fr(left)} à placer (touche ${k + 1})`
      : owned === Infinity
        ? `${u.nom} : ${u.role} · sans limite (${this.reserveName}) · ${fr(f.placed[k]!)} placées (touche ${k + 1})`
        : `${u.nom} : ${u.role} · ${fr(owned)} en ${this.reserveName} · ${fr(f.placed[k]!)} placées, ${fr(left)} à placer (touche ${k + 1})`;
    t.root.classList.toggle('epuise', left <= 0);
    t.root.classList.toggle('verrouille', info !== null && !info.unlocked);
    t.choice.disabled = owned <= 0;
    t.price.textContent = `${fr(u.or)} or/u`;
    t.price.title = `Prix : ${fr(u.or)} or par unité`;
    t.infos.title = info ? '' : `${this.reserveName[0]!.toUpperCase()}${this.reserveName.slice(1)} : pas d\u2019achat`;
    t.price.hidden = !info;
    t.buyRow.hidden = !info || !info.unlocked;
    t.unlock.hidden = !info || info.unlocked || info.forbidden === true;
    t.root.classList.toggle('interdite', info?.forbidden === true);
    if (info?.forbidden) t.choice.title = `${u.nom} : ${info.reason}`;
    if (info && info.unlocked) {
      const max = info.max;
      const why = (n: number): string => (max >= n ? '' : info.reason || 'Or, capacité ou place insuffisants');
      // Le nom accessible commence par le texte visible (+1, +10, Max), puis explique l'achat.
      setAvailable(t.buy[0]!, max >= 1, `+1 : acheter 1 ${u.nom} pour ${fr(u.or)} or`, why(1));
      setAvailable(t.buy[1]!, max >= 10, `+10 : acheter 10 ${u.nom}s pour ${fr(10 * u.or)} or`, why(10));
      setAvailable(t.buy[2]!, max >= 1, `Max : acheter le maximum, ${fr(max)} ${u.nom}${max > 1 ? 's' : ''} pour ${fr(max * u.or)} or`, why(1));
      for (const b of t.buy) b.setAttribute('aria-label', b.title);
    } else if (info) {
      t.unlock.replaceChildren(make('span', '', 'Débloquer'), make('span', 'tuile-prix', `${fr(info.unlockCost)} or`));
      setAvailable(t.unlock, info.unlockOk, info.reason, info.reason);
    }
  }

  /** Panneau des ordres : visible avec l'outil Ordres quand des unités sont choisies. */
  private refreshGroupPanel(): void {
    const ids = this.tool === 'ordres' ? this.selectionIds() : [];
    const panel = $('ordres');
    const show = this.enabled && ids.length > 0;
    // Pas de recadrage quand la ligne d'ordres apparaît : le terrain bougerait sous la sélection.
    if (panel.hidden === show) panel.hidden = !show;
    if (!show) {
      this.tracing = false;
      return;
    }
    const f = this.player;
    const { g, whole } = f.groupOf(ids);
    const def = this.baseDef(ids);
    const n = fr(ids.length);
    $('ordres-titre').textContent = whole ? `Groupe ${g + 1} · ${n} unités` : g >= 0 ? `${n} unités du groupe ${g + 1}` : `Sélection · ${n} unités`;
    const range = $('ordres-attente') as HTMLInputElement;
    const tenir = def.ordre === 'tenir';
    const noMove = 'Un groupe en TENIR garde sa place tout le combat : choisissez MARCHE d\u2019abord';
    if (document.activeElement !== range) range.value = String(def.attente);
    $('ordres-attente-val').textContent = tenir ? '–' : this.waitText(def.attente);
    range.disabled = tenir;
    range.setAttribute('aria-disabled', String(tenir));
    range.title = tenir ? noMove : 'Attente avant de marcher (1 à 60 s ; tout à gauche : pas d\u2019attente)';
    const arrow = $('ordres-fleche') as HTMLButtonElement;
    const has = !!def.fleche || def.trajet.length > 0;
    setAvailable(arrow, !tenir, 'Donner une flèche au groupe : glisser du groupe vers sa destination, puis la courber avec la poignée du milieu', noMove);
    if (tenir) this.tracing = false;
    arrow.classList.toggle('actif', this.tracing);
    arrow.setAttribute('aria-pressed', String(this.tracing));
    arrow.textContent = this.tracing ? 'FLÈCHE…' : has ? 'NOUVELLE FLÈCHE' : 'FLÈCHE';
    ($('ordres-sans-fleche') as HTMLButtonElement).disabled = !has || tenir;
    ($('ordres-supprimer') as HTMLButtonElement).disabled = !ids.some((id) => f.grp[id]! >= 0);
    $('ordres-aide').textContent = has && !tenir ? 'Poignées sur le champ : courber (milieu), destination (pointe)' : 'MARCHE / TENIR, attente et flèche pour ces unités';
  }

  // ---------------------------------------------------------------- outil (pointeur sur le champ)

  active(): boolean {
    return this.enabled;
  }

  private toGround(x: number, y: number): boolean {
    this.camera.update();
    return this.camera.screenToGround(x, y, this.ground);
  }

  /**
   * Double-clic : deux appuis proches dans le temps et l'espace, tous deux sur une unité déjà en place
   * (un double-clic sur une case vide peint d'abord, il ne doit pas couronner l'unité qu'il vient de poser).
   */
  /**
   * Double clic / double tape : mesuré avec l'heure des événements (pas celle du traitement), pour
   * qu'une image lente entre les deux appuis (téléphone modeste) ne fasse pas manquer le geste.
   */
  private isDoubleTap(x: number, y: number, onUnit: boolean, at: number = performance.now()): boolean {
    const now = at;
    const px = PREP.doubleClicPx * (window.devicePixelRatio || 1);
    const dbl =
      onUnit && this.lastTapOnUnit && now - this.lastTapAt < PREP.doubleClicMs && Math.hypot(x - this.lastTapX, y - this.lastTapY) < px;
    this.lastTapAt = dbl ? -Infinity : now;
    this.lastTapX = x;
    this.lastTapY = y;
    this.lastTapOnUnit = onUnit;
    return dbl;
  }

  /** Rayon (pixels de l'écran) des poignées et étiquettes sous le doigt ou la souris. */
  private hitRadius(touch: boolean): number {
    return (touch ? 22 : 12) * (window.devicePixelRatio || 1);
  }

  /** Centre (monde) des unités `ids`. */
  private centerOf(ids: readonly number[]): [number, number] | null {
    if (ids.length === 0) return null;
    let sx = 0;
    let sy = 0;
    for (const id of ids) {
      sx += this.player.centerX(id);
      sy += this.player.centerY(id);
    }
    return [sx / ids.length, sy / ids.length];
  }

  /**
   * Flèche du groupe g en monde : [départ x, y, poignée x, y, pointe x, y] (null sans flèche, ou en
   * TENIR). Un ancien trajet est montré par sa flèche équivalente (poignées) ; pendant qu'on modifie
   * la flèche, c'est l'aperçu.
   */
  private arrowOf(g: number): number[] | null {
    const def = this.player.groups[g];
    if (!def || def.ordre !== 'marche') return null;
    this.refreshCenters();
    if (this.centers[3 * g + 2]! <= 0) return null;
    const sx = this.centers[3 * g]!;
    const sy = this.centers[3 * g + 1]!;
    if (this.dragArrow && this.drag && this.drag.group === g && this.drag.kind !== 'fleche') return this.dragArrow;
    if (def.fleche && def.fleche.length === 4) return [sx, sy, ...def.fleche];
    if (def.trajet.length >= 2) return [sx, sy, ...arrowFromTrajet(sx, sy, def.trajet)];
    return null;
  }

  /** Poignée (milieu) ou pointe d'une flèche sous (x, y) écran ; le groupe choisi passe en premier. */
  private handleHit(x: number, y: number, touch: boolean): { g: number; which: 'poignee' | 'pointe' } | null {
    const r = this.hitRadius(touch);
    let best: { g: number; which: 'poignee' | 'pointe' } | null = null;
    let bestD = r;
    const order = [this.selGroup, ...this.player.groups.map((_, g) => g).filter((g) => g !== this.selGroup)];
    for (const g of order) {
      if (g < 0) continue;
      const a = this.arrowOf(g);
      if (!a) continue;
      for (const [which, ax, ay] of [['pointe', a[4]!, a[5]!], ['poignee', a[2]!, a[3]!]] as const) {
        if (!this.project(ax, ay)) continue;
        const d = Math.hypot(this.pt.x - x, this.pt.y - y);
        if (d < bestD - (g === this.selGroup ? 0 : 1e-3)) {
          bestD = d;
          best = { g, which };
        }
      }
      if (best && g === this.selGroup) return best;
    }
    return best;
  }

  /** Étiquette d'un groupe sous (x, y) écran (dessinée par drawGroups), ou -1. */
  private labelHit(x: number, y: number, touch: boolean): number {
    const pad = touch ? 6 * (window.devicePixelRatio || 1) : 0;
    for (let g = 0; g < this.labelRects.length; g++) {
      const b = this.labelRects[g];
      if (b && x >= b[0]! - pad && x <= b[0]! + b[2]! + pad && y >= b[1]! - pad && y <= b[1]! + b[3]! + pad) return g;
    }
    return -1;
  }

  /** Flèche d'un groupe passant près de (x, y) écran, ou -1. */
  private curveHit(x: number, y: number, touch: boolean): number {
    const r = this.hitRadius(touch) * 0.7;
    const pt = [0, 0];
    for (let g = 0; g < this.player.groups.length; g++) {
      const a = this.arrowOf(g);
      if (!a) continue;
      const fl = a.slice(2);
      let px = NaN;
      let py = NaN;
      for (let i = 0; i <= 24; i++) {
        arrowAt(a[0]!, a[1]!, fl, i / 24, pt);
        if (!this.project(pt[0]!, pt[1]!)) continue;
        const qx = this.pt.x;
        const qy = this.pt.y;
        if (Number.isFinite(px)) {
          const dx = qx - px;
          const dy = qy - py;
          const len2 = dx * dx + dy * dy;
          const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / len2)) : 0;
          if (Math.hypot(x - px - t * dx, y - py - t * dy) <= r) return g;
        }
        px = qx;
        py = qy;
      }
    }
    return -1;
  }

  /** Point du champ (borné) sous (wx, wy). */
  private clampField(wx: number, wy: number): [number, number] {
    const c = this.layout.champ;
    return [Math.min(c.maxX, Math.max(c.minX, wx)), Math.min(c.maxY, Math.max(c.minY, wy))];
  }

  down(x: number, y: number, e: PointerEvent): void {
    if (!this.toGround(x, y)) return;
    const wx = this.ground[0]!;
    const wy = this.ground[1]!;
    const f = this.player;
    const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
    const onUnit = f.unitAtWorld(wx, wy) >= 0;
    const d: Drag = { kind: 'vue', startX: x, startY: y, lastX: x, lastY: y, wx, wy, pending: false, moved: false, touch, group: -1 };
    this.drag = d;
    this.hoverX = x;
    this.hoverY = y;
    this.overlayDirty = true;
    // Formation en attente, collage : l'appui montre l'aperçu, le relâchement pose.
    if (this.pendingFormation) {
      d.kind = 'formation';
      return;
    }
    if (this.pasting) {
      d.kind = 'collage';
      return;
    }
    if (this.tool === 'ordres') {
      // Mode flèche : glisser (ou toucher) donne sa flèche à la sélection.
      const ids = this.selectionIds();
      if (this.tracing && ids.length > 0) {
        d.kind = 'fleche';
        d.group = this.selGroup;
        const c = this.centerOf(ids)!;
        const [ex, ey] = this.clampField(wx, wy);
        this.dragArrow = [c[0], c[1], (c[0] + ex) / 2, (c[1] + ey) / 2, ex, ey];
        return;
      }
      // Poignée (courber) ou pointe (destination) d'une flèche.
      const h = this.handleHit(x, y, touch);
      if (h) {
        if (this.selGroup !== h.g) this.selectGroup(h.g);
        d.kind = h.which;
        d.group = h.g;
        this.dragArrow = this.arrowOf(h.g);
        return;
      }
      // Étiquette d'un groupe : le choisir ; glisser depuis elle trace sa flèche.
      const lg = this.labelHit(x, y, touch);
      if (lg >= 0) {
        this.selectGroup(lg);
        const def = f.groups[lg];
        if (def && def.ordre === 'marche') {
          d.kind = 'fleche';
          d.group = lg;
          const c = this.centerOf(f.groupIds(lg))!;
          this.dragArrow = [c[0], c[1], c[0], c[1], c[0], c[1]];
        } else {
          d.kind = 'groupe';
        }
        return;
      }
    }
    // Double-clic / double-tape sur un Cercle : Roi (sauf avec la gomme).
    if (this.tool !== 'gomme' && this.isDoubleTap(x, y, onUnit, e.timeStamp)) {
      if (!this.kingAllowed) {
        if (onUnit) {
          this.cb.message(this.kingRefusal || 'Le Roi n\u2019est pas disponible');
          this.drag = null;
          return;
        }
      } else {
        let res: 'roi' | 'retire' | null = null;
        this.history.record(f, () => (res = f.toggleKing(wx, wy)));
        if (res) {
          this.cb.message(res === 'roi' ? 'Ce Cercle devient le Roi' : 'Le Roi redevient un simple Cercle');
          this.changed();
          this.drag = null;
          return;
        }
      }
    }
    if (this.tool === 'vue') {
      d.kind = 'vue';
    } else if (this.tool === 'pinceau') {
      d.kind = 'peinture';
      this.history.begin(f);
      // Souris : on peint dès l'appui (sauf sur une case occupée : on attend un glissement).
      // Tactile : l'appui montre l'aperçu, le glisser le déplace, le relâchement pose.
      // `pending` : l'appui était sur une unité (peut-être la 1re moitié d'un double-tape du Roi).
      if (onUnit) d.pending = true;
      else if (!touch) this.paintAt(wx, wy);
    } else if (this.tool === 'gomme') {
      d.kind = 'gomme';
      d.pending = onUnit;
      this.history.begin(f);
      if (!touch && f.eraseN(wx, wy, this.sizes.gomme) > 0) this.cb.changed();
    } else {
      const c = f.cellX(wx);
      const r = f.cellY(wy);
      const s = this.selection;
      const id = f.unitAt(c, r);
      const g = id >= 0 ? f.grp[id]! : -1;
      if (s && c >= s.c0 && c < s.c1 && r >= s.r0 && r < s.r1 && (this.selGroup < 0 || g === this.selGroup || id < 0)) {
        d.kind = 'deplacement';
        this.moveOffset = [0, 0];
      } else if (g >= 0 && f.groups[g]) {
        // Appui sur une unité d'un groupe qui a un ordre : tout le groupe (glisser le déplace).
        this.selectGroup(g);
        d.kind = 'deplacement';
        this.moveOffset = [0, 0];
      } else {
        const cg = this.curveHit(x, y, touch);
        if (cg >= 0) {
          this.selectGroup(cg);
          d.kind = 'groupe';
        } else {
          d.kind = 'cadre';
          this.selGroup = -1;
          this.selection = rectFromCorners(c, r, c, r);
        }
      }
    }
  }

  /** Coup de pinceau de la taille choisie en (wx, wy). */
  private paintAt(wx: number, wy: number): void {
    const n = this.player.stamp(this.kind, wx, wy, this.sizes.pinceau);
    if (n > 0) this.cb.changed();
    else if (this.player.remaining(this.kind) <= 0) this.warnEmpty();
  }

  private warnedAt = -Infinity;
  private warnEmpty(): void {
    const now = performance.now();
    if (now - this.warnedAt < 1500) return;
    this.warnedAt = now;
    this.cb.message(`Plus de ${UNITS[this.kind]!.nom} en réserve`);
  }

  move(x: number, y: number): void {
    const d = this.drag;
    this.hoverX = x;
    this.hoverY = y;
    this.overlayDirty = true;
    if (!d) return;
    if (!d.moved && Math.hypot(x - d.startX, y - d.startY) > 4 * (window.devicePixelRatio || 1)) d.moved = true;
    if (d.kind === 'vue') {
      this.camera.dragGround(d.lastX, d.lastY, x, y);
      d.lastX = x;
      d.lastY = y;
      return;
    }
    d.lastX = x;
    d.lastY = y;
    if (!this.toGround(x, y)) return;
    const wx = this.ground[0]!;
    const wy = this.ground[1]!;
    const f = this.player;
    switch (d.kind) {
      case 'peinture':
        if (d.touch) return; // l'aperçu suit le doigt ; pose au relâchement
        if (d.pending) {
          if (!d.moved) return;
          d.pending = false;
          this.paintAt(d.wx, d.wy);
        }
        if (f.stampLine(this.kind, d.wx, d.wy, wx, wy, this.sizes.pinceau) > 0) this.cb.changed();
        else if (f.remaining(this.kind) <= 0) this.warnEmpty();
        break;
      case 'gomme':
        if (d.touch) return;
        if (f.eraseNLine(d.wx, d.wy, wx, wy, this.sizes.gomme) > 0) this.cb.changed();
        break;
      case 'cadre': {
        const c0 = f.cellX(d.wx);
        const r0 = f.cellY(d.wy);
        this.selection = rectFromCorners(c0, r0, f.cellX(wx), f.cellY(wy));
        return; // le point de départ reste celui de l'appui
      }
      case 'deplacement':
        this.moveOffset = [f.cellX(wx) - f.cellX(d.wx), f.cellY(wy) - f.cellY(d.wy)];
        return;
      case 'fleche': {
        const a = this.dragArrow;
        if (!a) return;
        const [ex, ey] = this.clampField(wx, wy);
        this.dragArrow = [a[0]!, a[1]!, (a[0]! + ex) / 2, (a[1]! + ey) / 2, ex, ey];
        return;
      }
      case 'poignee': {
        const a = this.dragArrow;
        if (!a) return;
        const [mx, my] = this.clampField(wx, wy);
        this.dragArrow = [a[0]!, a[1]!, mx, my, a[4]!, a[5]!];
        return;
      }
      case 'pointe': {
        const a = this.dragArrow;
        if (!a) return;
        const [ex, ey] = this.clampField(wx, wy);
        // Une flèche droite le reste (poignée au milieu) ; une flèche courbée garde sa poignée.
        const straight = arrowBend(a[0]!, a[1]!, a.slice(2)) < 0.5 * f.cell;
        this.dragArrow = straight ? [a[0]!, a[1]!, (a[0]! + ex) / 2, (a[1]! + ey) / 2, ex, ey] : [a[0]!, a[1]!, a[2]!, a[3]!, ex, ey];
        return;
      }
      case 'collage':
      case 'formation':
      case 'groupe':
        return;
    }
    d.wx = wx;
    d.wy = wy;
  }

  up(upX: number, upY: number): void {
    const d = this.drag;
    this.drag = null;
    this.overlayDirty = true;
    const arrow = this.dragArrow;
    this.dragArrow = null;
    if (!d) return;
    // On pose là où l'aperçu était dessiné (dernière position suivie), pas au point du relâchement
    // que certains écrans tactiles décalent : ce qui est posé est exactement ce qui était montré.
    const x = d.touch ? d.lastX : upX;
    const y = d.touch ? d.lastY : upY;
    const f = this.player;
    switch (d.kind) {
      case 'peinture':
      case 'gomme':
        // Tactile : un seul coup, là où le doigt est relevé (c'est l'aperçu qu'il voyait).
        // Un simple appui sur une unité au pinceau ne pose rien (double-tape du Roi).
        if (d.touch && !(d.kind === 'peinture' && d.pending && !d.moved) && this.toGround(x, y)) {
          const wx = this.ground[0]!;
          const wy = this.ground[1]!;
          if (d.kind === 'peinture') this.paintAt(wx, wy);
          else f.eraseN(wx, wy, this.sizes.gomme);
        }
        this.history.end(f);
        this.cb.changed();
        this.refresh();
        this.saveDraft();
        break;
      case 'cadre': {
        const s = this.selection;
        if (s && f.idsInRect(s).length === 0) this.selection = null;
        this.refresh();
        break;
      }
      case 'deplacement': {
        const s = this.selection;
        const [dc, dr] = this.moveOffset;
        this.moveOffset = [0, 0];
        if (s && (dc !== 0 || dr !== 0)) {
          const ids = this.selectionIds();
          let res = { moved: 0, kept: 0, dropped: 0 };
          this.history.record(f, () => (res = f.moveIds(ids, dc, dr)));
          if (this.selGroup >= 0) this.syncSelection();
          else this.selection = { c0: s.c0 + dc, r0: s.r0 + dr, c1: s.c1 + dc, r1: s.r1 + dr };
          if (res.kept + res.dropped > 0) this.cb.message(`${fr(res.kept + res.dropped)} unités n’ont pas trouvé de place`);
          this.changed();
        } else {
          this.refresh();
        }
        break;
      }
      case 'collage': {
        const p = this.clipboard;
        if (!p || !this.toGround(x, y)) break;
        const [c, r] = this.pasteOrigin(p, this.ground[0]!, this.ground[1]!);
        let res = { placed: 0, skipped: 0 };
        this.history.record(f, () => (res = f.paste(p, c, r)));
        this.pasting = false;
        this.selGroup = -1;
        this.selection = { c0: c, r0: r, c1: c + p.width, r1: r + p.height };
        this.cb.message(
          res.skipped > 0 ? `${fr(res.placed)} unités collées, ${fr(res.skipped)} sans place ou sans réserve` : `${fr(res.placed)} unités collées`,
        );
        this.changed();
        break;
      }
      case 'formation':
        this.confirmFormation();
        break;
      case 'fleche': {
        // Depuis l'étiquette sans glisser : le groupe est seulement choisi.
        if (!arrow || (!d.moved && !this.tracing)) {
          this.refresh();
          break;
        }
        this.tracing = false;
        const ids = this.selectionIds();
        if (ids.length === 0) break;
        const fl = arrow.slice(2);
        if (Math.hypot(fl[2]! - arrow[0]!, fl[3]! - arrow[1]!) < f.cell) {
          this.cb.message('Flèche trop courte : glissez jusqu\u2019à la destination');
          this.refresh();
          break;
        }
        this.applyGroup({ ordre: 'marche', trajet: [], fleche: fl });
        this.cb.message('Flèche posée : la poignée du milieu la courbe, la pointe change la destination');
        break;
      }
      case 'poignee':
      case 'pointe': {
        if (!arrow || !d.moved) {
          this.refresh();
          break;
        }
        if (this.selGroup !== d.group) this.selectGroup(d.group);
        this.applyGroup({ trajet: [], fleche: arrow.slice(2) });
        break;
      }
      case 'groupe':
        this.refresh();
        break;
      case 'vue':
        break;
    }
  }

  cancel(): void {
    const d = this.drag;
    this.drag = null;
    this.dragArrow = null;
    if (d && (d.kind === 'peinture' || d.kind === 'gomme')) {
      this.history.cancel(this.player);
      this.changed();
    }
    this.moveOffset = [0, 0];
    this.overlayDirty = true;
  }

  hover(x: number, y: number): void {
    this.hoverX = x;
    this.hoverY = y;
    this.overlayDirty = true;
  }

  leave(): void {
    if (this.drag) return;
    this.hoverX = NaN;
    this.hoverY = NaN;
    this.overlayDirty = true;
  }

  private pasteOrigin(p: Pattern, wx: number, wy: number): [number, number] {
    const f = this.player;
    return [f.cellX(wx) - Math.floor(p.width / 2), f.cellY(wy) - Math.floor(p.height / 2)];
  }

  // ---------------------------------------------------------------- calque (aperçus)

  /** Force le redessin du calque (caméra déplacée, redimensionnement). */
  invalidate(): void {
    this.overlayDirty = true;
  }

  private readonly pt = { x: 0, y: 0 };

  private project(wx: number, wy: number): boolean {
    const m = this.camera.viewProj;
    const cx = m[0]! * wx + m[4]! * wy + m[12]!;
    const cy = m[1]! * wx + m[5]! * wy + m[13]!;
    const w = m[3]! * wx + m[7]! * wy + m[15]!;
    if (w <= 1e-6) return false;
    this.pt.x = ((cx / w) * 0.5 + 0.5) * this.overlay.width;
    this.pt.y = (1 - ((cy / w) * 0.5 + 0.5)) * this.overlay.height;
    return true;
  }

  /** Trace le rectangle de cases [c0, c1) × [r0, r1) de la formation du joueur. */
  private rectPath(ctx: CanvasRenderingContext2D, c0: number, r0: number, c1: number, r1: number): boolean {
    const f = this.player;
    const xs = [f.cellToWorldX(c0), f.cellToWorldX(c1), f.cellToWorldX(c1), f.cellToWorldX(c0)];
    const ys = [f.cellToWorldY(r0), f.cellToWorldY(r0), f.cellToWorldY(r1), f.cellToWorldY(r1)];
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      if (!this.project(xs[i]!, ys[i]!)) return false;
      if (i === 0) ctx.moveTo(this.pt.x, this.pt.y);
      else ctx.lineTo(this.pt.x, this.pt.y);
    }
    ctx.closePath();
    return true;
  }

  /**
   * Aperçu d'un plan : chaque unité à sa place exacte, en surbrillance cyan si elle sera posée, en gris
   * si elle ne peut pas l'être (hors zone, case prise, plus de réserve). Au plus 6 000 de chaque.
   */
  private drawPlan(ctx: CanvasRenderingContext2D, plan: PlacePlan): void {
    const f = this.player;
    for (const [list, color] of [
      [plan.bad, PREP_COLORS.interdit],
      [plan.ok, PREP_COLORS.fantome],
    ] as const) {
      ctx.fillStyle = color;
      const max = Math.min(list.length, 3 * 6000);
      for (let i = 0; i + 2 < max; i += 3) {
        const fp = f.footprintOf(list[i]!);
        const cc = list[i + 1]!;
        const rr = list[i + 2]!;
        if (this.rectPath(ctx, cc + 0.12, rr + 0.12, cc + fp - 0.12, rr + fp - 0.12)) ctx.fill();
      }
    }
  }

  private refreshCenters(): void {
    if (this.centersVersion === this.player.version) return;
    this.centersVersion = this.player.version;
    this.player.groupCenters(this.centers);
  }

  /** Étiquettes des groupes (x, y, largeur, hauteur en pixels du calque), pour les toucher. */
  private readonly labelRects: (number[] | null)[] = [];

  /** Trace une flèche courbe [départ, poignée, pointe] (monde) avec sa pointe ; vrai si visible. */
  private strokeArrow(ctx: CanvasRenderingContext2D, a: readonly number[], color: string, width: number, head: number): boolean {
    const fl = a.slice(2);
    const pt = [0, 0];
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let px = NaN;
    let py = NaN;
    let lx = NaN;
    let ly = NaN;
    const steps = 32;
    for (let i = 0; i <= steps; i++) {
      arrowAt(a[0]!, a[1]!, fl, i / steps, pt);
      if (!this.project(pt[0]!, pt[1]!)) return false;
      lx = px;
      ly = py;
      px = this.pt.x;
      py = this.pt.y;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    const ang = Math.atan2(py - ly, px - lx);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - head * Math.cos(ang - 0.45), py - head * Math.sin(ang - 0.45));
    ctx.lineTo(px - head * Math.cos(ang + 0.45), py - head * Math.sin(ang + 0.45));
    ctx.closePath();
    ctx.fill();
    return true;
  }

  /** Poignée ronde (milieu) ou pointe (losange) d'une flèche. */
  private drawHandle(ctx: CanvasRenderingContext2D, x: number, y: number, dpr: number, tip: boolean): void {
    if (!this.project(x, y)) return;
    const r = (tip ? 6.5 : 6) * dpr;
    ctx.fillStyle = PREP_COLORS.poigneeFond;
    ctx.strokeStyle = PREP_COLORS.poignee;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    if (tip) {
      ctx.moveTo(this.pt.x, this.pt.y - r);
      ctx.lineTo(this.pt.x + r, this.pt.y);
      ctx.lineTo(this.pt.x, this.pt.y + r);
      ctx.lineTo(this.pt.x - r, this.pt.y);
      ctx.closePath();
    } else {
      ctx.arc(this.pt.x, this.pt.y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
  }

  /**
   * Dessine les groupes : flèche (courbe depuis leur centre, ou ancien trajet) et étiquette (numéro,
   * ordre, durée) ; en préparation avec l'outil Ordres, les poignées des flèches.
   * `time` < 0 : préparation ; sinon temps du combat (compte à rebours de l'attente).
   */
  private drawGroups(ctx: CanvasRenderingContext2D, dpr: number, time: number): void {
    const f = this.player;
    this.refreshCenters();
    const prep = time < 0;
    const sel = prep && this.tool === 'ordres' ? this.selGroup >= 0 ? this.selGroup : f.groupOf(this.selectionIds()).g : -1;
    const handles = prep && this.tool === 'ordres' && !this.pasting && !this.pendingFormation;
    const fontPx = Math.round(12 * dpr);
    ctx.font = `700 ${fontPx}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    this.labelRects.length = 0;
    for (let g = 0; g < f.groups.length; g++) {
      const def = f.groups[g];
      const n = this.centers[3 * g + 2]!;
      if (!def || n <= 0) continue;
      const cx = this.centers[3 * g]!;
      const cy = this.centers[3 * g + 1]!;
      const color = g === sel ? PREP_COLORS.groupeChoisi : time >= 0 ? PREP_COLORS.groupeFaible : PREP_COLORS.groupe;
      if (def.ordre === 'marche') {
        if (def.fleche && def.fleche.length === 4) {
          const a = this.arrowOf(g);
          if (a) this.strokeArrow(ctx, a, color, (g === sel ? 2.5 : 2) * dpr, 10 * dpr);
        } else if (def.trajet.length >= 2) {
          // Ancien trajet : suivi tel quel (ligne brisée) tant qu'on ne touche pas à ses poignées.
          ctx.strokeStyle = color;
          ctx.lineWidth = 2 * dpr;
          ctx.setLineDash([5 * dpr, 4 * dpr]);
          ctx.beginPath();
          let ok = this.project(cx, cy);
          if (ok) ctx.moveTo(this.pt.x, this.pt.y);
          let px = this.pt.x;
          let py = this.pt.y;
          let lx = px;
          let ly = py;
          for (let i = 0; ok && i + 1 < def.trajet.length; i += 2) {
            ok = this.project(def.trajet[i]!, def.trajet[i + 1]!);
            if (!ok) break;
            lx = px;
            ly = py;
            px = this.pt.x;
            py = this.pt.y;
            ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);
          if (ok) {
            const a = Math.atan2(py - ly, px - lx);
            const h = 10 * dpr;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px - h * Math.cos(a - 0.45), py - h * Math.sin(a - 0.45));
            ctx.lineTo(px - h * Math.cos(a + 0.45), py - h * Math.sin(a + 0.45));
            ctx.closePath();
            ctx.fill();
          }
        }
        if (handles) {
          const a = this.arrowOf(g);
          if (a && (g === sel || this.selGroup < 0)) {
            if (this.drag && this.drag.group === g && this.dragArrow) this.strokeArrow(ctx, this.dragArrow, PREP_COLORS.poignee, 2 * dpr, 10 * dpr);
            this.drawHandle(ctx, a[2]!, a[3]!, dpr, false);
            this.drawHandle(ctx, a[4]!, a[5]!, dpr, true);
          }
        }
      }
      // Étiquette : « 2 · attend 12 s » ; en combat, compte à rebours de l'attente.
      let text: string;
      if (time >= 0) {
        const left = def.ordre === 'marche' ? def.attente - time : 0;
        if (left <= 0 && def.ordre === 'marche') continue;
        text = def.ordre === 'tenir' ? `${g + 1} · TENIR` : `${g + 1} · départ ${Math.ceil(left)} s`;
      } else {
        const parts = [def.ordre === 'tenir' ? 'TENIR' : def.attente > 0 ? `attend ${def.attente} s` : 'MARCHE'];
        if (def.ordre === 'marche' && (def.fleche || def.trajet.length > 0)) parts.push('flèche');
        text = `${g + 1} · ${parts.join(' · ')}`;
      }
      if (!this.project(cx, cy)) continue;
      const w = ctx.measureText(text).width + 10 * dpr;
      const hgt = fontPx + 8 * dpr;
      const x0 = this.pt.x - w / 2;
      const y0 = this.pt.y - hgt / 2;
      if (prep) this.labelRects[g] = [x0, y0, w, hgt];
      ctx.fillStyle = PREP_COLORS.etiquetteFond;
      ctx.strokeStyle = color;
      ctx.lineWidth = (g === sel ? 2 : 1.5) * dpr;
      ctx.beginPath();
      ctx.roundRect(x0, y0, w, hgt, 4 * dpr);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PREP_COLORS.etiquetteTexte;
      ctx.fillText(text, x0 + 5 * dpr, this.pt.y);
    }
  }

  /** Combat : flèches des trajets et compte à rebours des groupes qui attendent. */
  drawBattleOrders(time: number): void {
    const ctx = this.octx;
    if (!ctx) return;
    const cv = this.overlay;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!this.player.groups.some((g) => g !== null)) return;
    this.drawGroups(ctx, Math.min(window.devicePixelRatio || 1, 2), Math.max(0, time));
    this.overlayDirty = true;
  }

  /** Plan de l'aperçu courant sous le pointeur (pinceau, collage, formation, déplacement), ou null. */
  previewPlan(): PlacePlan | null {
    const f = this.player;
    const fp = this.formationPlan();
    if (fp) return fp;
    const s = this.selection;
    if (s && this.drag?.kind === 'deplacement') {
      const [dc, dr] = this.moveOffset;
      return dc !== 0 || dr !== 0 ? f.movePlan(this.selectionIds(), dc, dr) : null;
    }
    if (!Number.isFinite(this.hoverX) || !this.toGround(this.hoverX, this.hoverY)) return null;
    const wx = this.ground[0]!;
    const wy = this.ground[1]!;
    if (this.pasting && this.clipboard) {
      const [pc, pr] = this.pasteOrigin(this.clipboard, wx, wy);
      return f.pastePlan(this.clipboard, pc, pr);
    }
    if (this.tool === 'pinceau' && this.drag?.kind !== 'vue') return f.brushPlan(this.kind, wx, wy, this.sizes.pinceau);
    return null;
  }

  /** Unités que la gomme retirerait sous le pointeur (aperçu). */
  erasePreview(): number[] {
    if (this.tool !== 'gomme' || !Number.isFinite(this.hoverX) || !this.toGround(this.hoverX, this.hoverY)) return [];
    return this.player.erasePlan(this.ground[0]!, this.ground[1]!, this.sizes.gomme);
  }

  /** Redessine le calque si nécessaire (appelé à chaque image ; la caméra peut avoir bougé). */
  drawOverlay(force: boolean): void {
    const ctx = this.octx;
    if (!ctx) return;
    if (!force && !this.overlayDirty) return;
    this.overlayDirty = false;
    const cv = this.overlay;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!this.enabled) return;
    const f = this.player;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.lineWidth = 1.5 * dpr;
    ctx.lineJoin = 'round';

    // Formation en attente : toute la formation à sa place exacte, l'armée actuelle voilée.
    const pf = this.pendingFormation;
    if (pf) {
      ctx.fillStyle = PREP_COLORS.etiquetteFond;
      if (this.rectPath(ctx, 0, 0, f.cols, f.rows)) ctx.fill();
      this.drawPlan(ctx, this.formationPlan()!);
      ctx.strokeStyle = PREP_COLORS.pinceau;
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      if (this.rectPath(ctx, pf.c, pf.r, pf.c + pf.pattern.width, pf.r + pf.pattern.height)) ctx.stroke();
      ctx.setLineDash([]);
      return;
    }

    // Sélection (et aperçu exact pendant un déplacement).
    const s = this.selection;
    if (s && !this.pasting) {
      const [dc, dr] = this.drag?.kind === 'deplacement' ? this.moveOffset : [0, 0];
      if (dc !== 0 || dr !== 0) this.drawPlan(ctx, this.previewPlan() ?? { ok: [], bad: [] });
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      ctx.strokeStyle = PREP_COLORS.selection;
      ctx.fillStyle = PREP_COLORS.selectionFond;
      if (this.rectPath(ctx, s.c0 + dc, s.r0 + dr, s.c1 + dc, s.r1 + dr)) {
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Ordres par groupe : numéro, durée, flèche et poignées.
    this.drawGroups(ctx, dpr, -1);
    const d = this.drag;
    if (d?.kind === 'fleche' && this.dragArrow) {
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      this.strokeArrow(ctx, this.dragArrow, PREP_COLORS.poignee, 2.5 * dpr, 12 * dpr);
      ctx.setLineDash([]);
    }

    if (!Number.isFinite(this.hoverX) || !this.toGround(this.hoverX, this.hoverY)) return;

    if (this.pasting && this.clipboard) {
      const p = this.clipboard;
      const [pc, pr] = this.pasteOrigin(p, this.ground[0]!, this.ground[1]!);
      this.drawPlan(ctx, this.previewPlan() ?? { ok: [], bad: [] });
      ctx.strokeStyle = PREP_COLORS.pinceau;
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      if (this.rectPath(ctx, pc, pr, pc + p.width, pr + p.height)) ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    if (this.tool === 'pinceau' && d?.kind !== 'vue') {
      // Aperçu exact du coup : unités posées (cyan) et refusées (gris), et le contour du bloc.
      const plan = this.previewPlan();
      if (!plan) return;
      this.drawPlan(ctx, plan);
      const all = [...plan.ok, ...plan.bad];
      let c0 = Infinity;
      let r0 = Infinity;
      let c1 = -Infinity;
      let r1 = -Infinity;
      for (let i = 0; i + 2 < all.length; i += 3) {
        const fp = f.footprintOf(all[i]!);
        c0 = Math.min(c0, all[i + 1]!);
        r0 = Math.min(r0, all[i + 2]!);
        c1 = Math.max(c1, all[i + 1]! + fp);
        r1 = Math.max(r1, all[i + 2]! + fp);
      }
      ctx.strokeStyle = plan.ok.length > 0 ? PREP_COLORS.pinceau : PREP_COLORS.interdit;
      if (Number.isFinite(c0) && this.rectPath(ctx, c0, r0, c1, r1)) ctx.stroke();
      this.drawCount(ctx, dpr, plan.ok.length / 3, this.sizes.pinceau);
    } else if (this.tool === 'gomme') {
      // Aperçu de la gomme : les unités qui seront retirées.
      const ids = this.erasePreview();
      ctx.fillStyle = PREP_COLORS.gommeFond;
      ctx.strokeStyle = PREP_COLORS.gomme;
      for (const id of ids.slice(0, 6000)) {
        const fp = f.footprintOf(f.kinds[id]!);
        if (this.rectPath(ctx, f.col[id]!, f.row[id]!, f.col[id]! + fp, f.row[id]! + fp)) {
          ctx.fill();
          if (ids.length <= 200) ctx.stroke();
        }
      }
      const c = f.cellX(this.ground[0]!);
      const r = f.cellY(this.ground[1]!);
      if (ids.length === 0 && f.inside(c, r) && this.rectPath(ctx, c, r, c + 1, r + 1)) ctx.stroke();
      this.drawCount(ctx, dpr, ids.length, this.sizes.gomme);
    }
  }

  /** Nombre d'unités du coup affiché près du pointeur (« 37 / 50 »). */
  private drawCount(ctx: CanvasRenderingContext2D, dpr: number, n: number, size: number): void {
    if (size <= 1 || !Number.isFinite(this.hoverX)) return;
    const text = n === size ? fr(n) : `${fr(n)} / ${fr(size)}`;
    const fontPx = Math.round(12 * dpr);
    ctx.font = `700 ${fontPx}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 10 * dpr;
    const x0 = this.hoverX + 14 * dpr;
    const y0 = this.hoverY - 26 * dpr;
    ctx.fillStyle = PREP_COLORS.etiquetteFond;
    ctx.beginPath();
    ctx.roundRect(x0, y0, w, fontPx + 8 * dpr, 4 * dpr);
    ctx.fill();
    ctx.fillStyle = PREP_COLORS.etiquetteTexte;
    ctx.fillText(text, x0 + 5 * dpr, y0 + (fontPx + 8 * dpr) / 2);
  }
}
