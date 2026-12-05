// Écran de préparation : cases de forme (sélection et achats), pinceaux, gomme, sélection (copier,
// coller, déplacer, ordres par groupe), annulation, formations enregistrées, choix de la bataille,
// ordre MARCHE/TENIR et bouton COMBATTRE.
import { type CampaignLevel, ECONOMIE, levelLayout } from '../data/campaign.ts';
import { ORDER_NAMES, ORDRES_GROUPE, type OrderId } from '../data/combat.ts';
import { PREP_COLORS } from '../data/colors.ts';
import { type BattleLayout, PRACTICE_BATTLES, PREP, type PracticeBattle, type Zone } from '../data/prep.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { enemyFormation, playerFormation } from '../prep/battle.ts';
import { type CellRect, Formation, type GroupDef, History, type Pattern, clampWait, rectFromCorners, simplifyTrace } from '../prep/formation.ts';
import { FormationStore, browserStore, parsePattern } from '../prep/storage.ts';
import type { Camera } from '../render/camera.ts';
import { shapeOutline } from '../render/shapes.ts';
import type { ToolHandler } from './input.ts';

export type ToolId = 'vue' | 'petit' | 'grand' | 'gomme' | 'selection';

export const TOOL_NAMES: Readonly<Record<ToolId, string>> = {
  vue: 'Vue',
  petit: 'Pinceau petit',
  grand: 'Pinceau grand',
  gomme: 'Gomme',
  selection: 'Sélection',
};

const TOOL_HINTS: Readonly<Record<ToolId, string>> = {
  vue: 'Glisser : déplacer la vue · double-clic sur un Cercle : Roi',
  petit: `Glisser pour peindre (${PREP.pinceauPetit}×${PREP.pinceauPetit} cases) · double-clic sur un Cercle : Roi`,
  grand: `Glisser pour peindre (${PREP.pinceauGrand}×${PREP.pinceauGrand} cases) · double-clic sur un Cercle : Roi`,
  gomme: 'Cliquer ou glisser sur les unités pour les retirer une par une',
  selection: 'Encadrer des unités : les déplacer, les copier, ou leur donner un ordre (MARCHE, TENIR, ATTENDRE, TRAJET)',
};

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
}

/** Achats depuis les cases de forme (fourni par la campagne ; absent en bataille d'essai et en duel). */
export interface TileShop {
  shopTile(kind: number): ShopTile;
  /** Place sur le champ : cases occupées par toute l'armée possédée / cases disponibles. */
  places(): { occupees: number; disponibles: number };
  buy(kind: number, n: number): void;
  unlock(kind: number): void;
}

interface Tile {
  root: HTMLElement;
  choice: HTMLButtonElement;
  count: HTMLElement;
  cap: HTMLElement;
  price: HTMLElement;
  buyRow: HTMLElement;
  buy: HTMLButtonElement[];
  unlock: HTMLButtonElement;
}

/** Bouton indisponible qui reste cliquable pour donner la raison (utile au doigt, sans infobulle). */
function setAvailable(b: HTMLButtonElement, ok: boolean, title: string, reason: string): void {
  b.classList.toggle('indispo', !ok);
  b.setAttribute('aria-disabled', String(!ok));
  b.dataset.raison = ok ? '' : reason;
  b.title = ok ? title : reason;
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
export const PANELS = ['niveaux', 'formations', 'sauvegarde', 'ameliorations'] as const;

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
  kind: 'peinture' | 'gomme' | 'vue' | 'cadre' | 'deplacement' | 'collage' | 'trajet';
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
  /** Tracé du trajet (monde). */
  pts: number[];
}

export class PrepScreen implements ToolHandler {
  player: Formation;
  enemy: Formation;
  battle: PracticeBattle | CampaignLevel;
  tool: ToolId = 'petit';
  kind = 0;
  order: OrderId = 'marche';
  selection: CellRect | null = null;
  clipboard: Pattern | null = null;
  /** Mode collage : le prochain appui pose le presse-papiers. */
  pasting = false;
  /** Mode tracé : les appuis sur le champ dessinent le trajet du groupe sélectionné. */
  tracing = false;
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
    this.buildPalette();
    this.buildTools();
    this.buildLaunch();
    this.buildLevels();
    this.buildFormations();
    this.buildGroups();
    this.setTool('petit');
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
      // Case : bouton de choix (icône, placées / possédées), capacité et prix, achats +1 / +10 / Max
      // ou déblocage. Les achats sont des boutons séparés : ils ne choisissent pas la forme et ne peignent pas.
      const tile = make('div', 'tuile');
      tile.dataset.forme = u.id;
      const choice = make('button', 'tuile-choix');
      choice.type = 'button';
      choice.setAttribute('role', 'radio');
      choice.setAttribute('aria-label', u.nom);
      const count = make('span', 'tuile-compte', '0 / 0');
      choice.append(shapeIcon(k), count);
      choice.addEventListener('click', () => this.selectKind(k));
      const infos = make('div', 'tuile-infos');
      const cap = make('span', 'tuile-cap');
      const price = make('span', 'tuile-prix', `${fr(u.or)} or`);
      infos.append(cap, price);
      const buyRow = make('div', 'tuile-achat');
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
      tile.append(choice, infos, buyRow, unlock);
      root.append(tile);
      this.tiles.push({ root: tile, choice, count, cap, price, buyRow, buy, unlock });
    }
  }

  private buyClick(k: number, b: HTMLButtonElement, n: number): void {
    if (!this.shop) return;
    if (b.dataset.raison) {
      this.cb.message(b.dataset.raison);
      return;
    }
    const max = this.shop.shopTile(k).max;
    this.shop.buy(k, n > 0 ? n : max);
  }

  /** Panneau des ordres du groupe (outil Sélection). */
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
    $('ordres-tracer').addEventListener('click', () => {
      const b = $('ordres-tracer') as HTMLButtonElement;
      if (b.dataset.raison) {
        this.cb.message(b.dataset.raison);
        return;
      }
      this.tracing = !this.tracing;
      if (this.tracing) this.cb.message(`Tracez le trajet sur le champ : glisser, ou toucher jusqu\u2019à ${ORDRES_GROUPE.pointsMax} points`);
      this.overlayDirty = true;
      this.refresh();
    });
    $('ordres-sans-trajet').addEventListener('click', () => this.applyGroup({ trajet: [] }));
    $('ordres-retirer').addEventListener('click', () => {
      const ids = this.selectionIds();
      if (ids.length === 0) return;
      this.history.record(this.player, () => this.player.clearGroupOrder(ids));
      this.tracing = false;
      this.cb.message('La sélection reprend l\u2019ordre de l\u2019armée');
      this.changed();
    });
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
    if (t !== 'selection') this.selection = null;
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
    if (this.tool !== 'petit' && this.tool !== 'grand') this.setTool('petit');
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
  }

  // ---------------------------------------------------------------- ordres par groupe

  /** Unités dans la sélection courante. */
  selectionIds(): number[] {
    return this.selection && !this.pasting ? this.player.idsInRect(this.selection) : [];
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
      this.cb.message('Sélectionnez d\u2019abord des unités (outil Sélection)');
      return;
    }
    const def: GroupDef = { ...this.baseDef(ids), ...patch };
    let g = -1;
    this.history.record(this.player, () => (g = this.player.setGroupOrder(ids, def)));
    if (g < 0) this.cb.message(`${ORDRES_GROUPE.groupesMax} groupes au plus : retirez l\u2019ordre d\u2019un groupe d\u2019abord`);
    this.changed();
  }

  setBattle(id: string): void {
    const b = PRACTICE_BATTLES.find((p) => p.id === id);
    if (!b) return;
    this.setEnemyBattle(b, `Bataille d'essai : ${b.nom}`);
  }

  /** Change l'armée ennemie (bataille d'essai ou niveau de campagne), avec son champ et ses zones. */
  setEnemyBattle(b: PracticeBattle | CampaignLevel, msg?: string): void {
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
    return same ? this.baseDraftKey : `${this.baseDraftKey}.${z.maxX - z.minX}x${z.maxY - z.minY}`;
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
    this.selection = null;
    this.pasting = false;
    this.tracing = false;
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
      this.selection = null;
      this.pasting = false;
      this.tracing = false;
    } else {
      this.player.setOwned(owned);
    }
    this.kingAllowed = kingAllowed;
    this.kingRefusal = kingRefusal;
    if (!kingAllowed) this.player.king = -1;
    this.changed();
  }

  undo(): void {
    if (this.history.undo(this.player)) {
      // La sélection reste (on peut corriger un ordre de suite), sauf si elle ne contient plus rien.
      this.tracing = false;
      if (this.selection && this.player.idsInRect(this.selection).length === 0) this.selection = null;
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
    const before = f.count;
    let res: 'pose' | 'repose' | 'impossible' = 'pose';
    this.history.record(f, () => (res = f.placeAll()));
    this.selection = null;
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
    this.changed();
    this.cb.message('Formation effacée (ANNULER pour revenir)');
  }

  copy(): void {
    if (!this.selection) {
      this.cb.message('Sélectionnez d’abord des unités (outil Sélection)');
      return;
    }
    const p = this.player.copy(this.selection);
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
    if (this.tool !== 'selection') this.setTool('selection');
    this.pasting = true;
    this.overlayDirty = true;
    this.cb.message('Cliquez sur le champ pour coller (Échap pour annuler)');
    this.refresh();
  }

  deleteSelection(): void {
    const sel = this.selection;
    if (!sel) return;
    let n = 0;
    this.history.record(this.player, () => (n = this.player.deleteRect(sel)));
    this.selection = null;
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

  loadFormation(p: Pattern, name: string): void {
    let res = { placed: 0, skipped: 0 };
    this.history.record(this.player, () => (res = this.player.load(p)));
    this.selection = null;
    this.changed();
    this.cb.message(
      res.skipped > 0
        ? `« ${name} » chargée : ${fr(res.placed)} unités, ${fr(res.skipped)} manquantes (réserve insuffisante)`
        : `« ${name} » chargée : ${fr(res.placed)} unités`,
    );
    this.showPanel('formations', false);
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
    if (e.altKey || e.repeat) return false;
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
        this.setTool('petit');
        return true;
      case 'KeyG':
        this.setTool('grand');
        return true;
      case 'KeyX':
        this.setTool('gomme');
        return true;
      case 'KeyV':
        this.setTool('selection');
        return true;
      case 'KeyM': {
        const ids = this.selectionIds();
        const cur = ids.length > 0 ? this.baseDef(ids).ordre : this.order;
        this.setOrder(cur === 'marche' ? 'tenir' : 'marche');
        return true;
      }
      case 'Enter':
        this.fight();
        return true;
      case 'Delete':
      case 'Backspace':
        this.deleteSelection();
        return true;
      case 'Escape':
        if (this.tracing) {
          this.tracing = false;
          this.overlayDirty = true;
          this.refresh();
          return true;
        }
        if (this.pasting || this.selection) {
          this.pasting = false;
          this.selection = null;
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
    // Jauge au-dessus du bandeau : valeur de l'armée peinte face au plafond HÉROÏQUE.
    const mine = f.value();
    const theirs = this.enemy.value();
    const ceiling = theirs * ECONOMIE.seuilHeroique;
    const scale = Math.max(1, theirs * 1.25, mine);
    const ok = mine > 0 && mine < ceiling;
    $('jauge-remplie').style.width = `${(100 * mine) / scale}%`;
    $('jauge-seuil').style.left = `${(100 * ceiling) / scale}%`;
    $('jauge').classList.toggle('heroique', ok);
    $('jauge-texte').textContent = `${fr(mine)} / ${fr(Math.ceil(ceiling) - 1)} or HÉROÏQUE${ok ? ' ✓' : ''}`;
    $('jauge').title =
      `Armée peinte : ${fr(mine)} or · plafond HÉROÏQUE : ${fr(Math.ceil(ceiling) - 1)} or (moins de ${Math.round(ECONOMIE.seuilHeroique * 100)} % ` +
      `des ${fr(theirs)} or de l'ennemi). Repère doré : le plafond.`;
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
    ($('btn-coller') as HTMLButtonElement).disabled = !this.clipboard;
    $('btn-coller').classList.toggle('actif', this.pasting);
    ($('btn-combattre') as HTMLButtonElement).disabled = f.count === 0;
    this.refreshOrderButtons();
    this.refreshGroupPanel();
    $('astuce').textContent = this.pasting
      ? 'Cliquez pour coller la copie · Échap : annuler'
      : this.tracing
        ? `Trajet : glisser, ou toucher jusqu\u2019à ${ORDRES_GROUPE.pointsMax} points · Échap : terminer`
        : TOOL_HINTS[this.tool];
    for (const b of document.querySelectorAll<HTMLButtonElement>('.niveau')) b.classList.toggle('actif', b.dataset.niveau === this.battle.id);
  }

  private refreshTile(k: number): void {
    const f = this.player;
    const t = this.tiles[k]!;
    const u = UNITS[k]!;
    const owned = f.owned[k]!;
    const info = this.shop?.shopTile(k) ?? null;
    t.count.textContent = `${fr(f.placed[k]!)} / ${fr(owned)}`;
    t.choice.title = `${u.nom} : ${u.role} · ${fr(f.placed[k]!)} placées sur ${fr(owned)} possédées (touche ${k + 1})`;
    t.root.classList.toggle('epuise', f.remaining(k) <= 0);
    t.root.classList.toggle('verrouille', info !== null && !info.unlocked);
    t.choice.disabled = owned <= 0;
    t.cap.textContent = info ? (info.unlocked ? `max ${fr(info.cap)}` : 'verrouillée') : 'essai';
    t.cap.title = info ? (info.unlocked ? `Capacité : ${fr(info.cap)} au plus` : info.reason) : 'Bataille d\u2019essai : réserve d\u2019essai, pas d\u2019achat';
    t.price.title = `${fr(u.or)} or l\u2019unité`;
    t.buyRow.hidden = !info || !info.unlocked;
    t.unlock.hidden = !info || info.unlocked;
    if (info && info.unlocked) {
      const max = info.max;
      const why = (n: number): string => (max >= n ? '' : info.reason || 'Or, capacité ou place insuffisants');
      setAvailable(t.buy[0]!, max >= 1, `Recruter 1 ${u.nom} pour ${fr(u.or)} or`, why(1));
      setAvailable(t.buy[1]!, max >= 10, `Recruter 10 ${u.nom} pour ${fr(10 * u.or)} or`, why(10));
      setAvailable(t.buy[2]!, max >= 1, `Recruter ${fr(max)} ${u.nom} pour ${fr(max * u.or)} or`, why(1));
    } else if (info) {
      t.unlock.replaceChildren(make('span', '', 'Débloquer'), make('span', 'tuile-prix', `${fr(info.unlockCost)} or`));
      setAvailable(t.unlock, info.unlockOk, info.reason, info.reason);
    }
  }

  /** Panneau des ordres : visible avec l'outil Sélection quand des unités sont sélectionnées. */
  private refreshGroupPanel(): void {
    const ids = this.tool === 'selection' ? this.selectionIds() : [];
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
    const tracer = $('ordres-tracer') as HTMLButtonElement;
    setAvailable(tracer, !tenir, `Tracer le trajet sur le champ : glisser, ou toucher jusqu\u2019à ${ORDRES_GROUPE.pointsMax} points`, noMove);
    if (tenir) this.tracing = false;
    tracer.classList.toggle('actif', this.tracing);
    const pts = def.trajet.length / 2;
    tracer.textContent = this.tracing ? `TRAJET · ${pts} / ${ORDRES_GROUPE.pointsMax}` : pts > 0 ? `TRAJET · ${pts} pt${pts > 1 ? 's' : ''}` : 'TRAJET';
    ($('ordres-sans-trajet') as HTMLButtonElement).disabled = pts === 0 || tenir;
    ($('ordres-retirer') as HTMLButtonElement).disabled = !ids.some((id) => f.grp[id]! >= 0);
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
  private isDoubleTap(x: number, y: number, onUnit: boolean): boolean {
    const now = performance.now();
    const px = PREP.doubleClicPx * (window.devicePixelRatio || 1);
    const dbl =
      onUnit && this.lastTapOnUnit && now - this.lastTapAt < PREP.doubleClicMs && Math.hypot(x - this.lastTapX, y - this.lastTapY) < px;
    this.lastTapAt = dbl ? -Infinity : now;
    this.lastTapX = x;
    this.lastTapY = y;
    this.lastTapOnUnit = onUnit;
    return dbl;
  }

  down(x: number, y: number, e: PointerEvent): void {
    if (!this.toGround(x, y)) return;
    const wx = this.ground[0]!;
    const wy = this.ground[1]!;
    const f = this.player;
    // Double-clic / double-tape sur un Cercle : Roi (sauf avec la gomme).
    const onUnit = f.unitAtWorld(wx, wy) >= 0;
    if (this.tracing) {
      const c = this.layout.champ;
      const px = Math.min(c.maxX, Math.max(c.minX, wx));
      const py = Math.min(c.maxY, Math.max(c.minY, wy));
      this.drag = { kind: 'trajet', startX: x, startY: y, lastX: x, lastY: y, wx: px, wy: py, pending: false, moved: false, pts: [px, py] };
      this.hoverX = x;
      this.hoverY = y;
      this.overlayDirty = true;
      return;
    }
    if (this.tool !== 'gomme' && !this.pasting && this.isDoubleTap(x, y, onUnit)) {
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
    const d: Drag = { kind: 'vue', startX: x, startY: y, lastX: x, lastY: y, wx, wy, pending: false, moved: false, pts: [] };
    if (this.pasting) {
      d.kind = 'collage';
    } else if (this.tool === 'vue') {
      d.kind = 'vue';
    } else if (this.tool === 'petit' || this.tool === 'grand') {
      d.kind = 'peinture';
      this.history.begin(f);
      if (f.unitAtWorld(wx, wy) >= 0) d.pending = true;
      else this.paintAt(wx, wy);
    } else if (this.tool === 'gomme') {
      d.kind = 'gomme';
      this.history.begin(f);
      if (f.eraseAt(wx, wy)) this.cb.changed();
    } else {
      const c = f.cellX(wx);
      const r = f.cellY(wy);
      const s = this.selection;
      if (s && c >= s.c0 && c < s.c1 && r >= s.r0 && r < s.r1) {
        d.kind = 'deplacement';
        this.moveOffset = [0, 0];
      } else {
        d.kind = 'cadre';
        this.selection = rectFromCorners(c, r, c, r);
      }
    }
    void e;
    this.drag = d;
    this.hoverX = x;
    this.hoverY = y;
    this.overlayDirty = true;
  }

  private brushSize(): number {
    return this.tool === 'grand' ? PREP.pinceauGrand : PREP.pinceauPetit;
  }

  private paintAt(wx: number, wy: number): void {
    const n = this.player.paint(this.kind, wx, wy, this.brushSize());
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
        if (d.pending) {
          if (!d.moved) return;
          d.pending = false;
          this.paintAt(d.wx, d.wy);
        }
        if (f.paintLine(this.kind, d.wx, d.wy, wx, wy, this.brushSize()) > 0) this.cb.changed();
        else if (f.remaining(this.kind) <= 0) this.warnEmpty();
        break;
      case 'gomme':
        if (f.eraseLine(d.wx, d.wy, wx, wy) > 0) this.cb.changed();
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
      case 'collage':
        return;
      case 'trajet': {
        const c = this.layout.champ;
        const px = Math.min(c.maxX, Math.max(c.minX, wx));
        const py = Math.min(c.maxY, Math.max(c.minY, wy));
        // Un point tous les ~1 case : assez pour simplifier le tracé, sans en garder des milliers.
        if (Math.hypot(px - d.wx, py - d.wy) >= f.cell) d.pts.push(px, py);
        else return;
        d.wx = px;
        d.wy = py;
        return;
      }
    }
    d.wx = wx;
    d.wy = wy;
  }

  up(x: number, y: number): void {
    const d = this.drag;
    this.drag = null;
    this.overlayDirty = true;
    if (!d) return;
    const f = this.player;
    switch (d.kind) {
      case 'peinture':
      case 'gomme':
        this.history.end(f);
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
          let res = { moved: 0, kept: 0, dropped: 0 };
          this.history.record(f, () => (res = f.move(s, dc, dr)));
          this.selection = { c0: s.c0 + dc, r0: s.r0 + dr, c1: s.c1 + dc, r1: s.r1 + dr };
          if (res.kept + res.dropped > 0) this.cb.message(`${fr(res.kept + res.dropped)} unités n’ont pas trouvé de place`);
          this.changed();
          this.saveDraft();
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
        this.selection = { c0: c, r0: r, c1: c + p.width, r1: r + p.height };
        this.cb.message(
          res.skipped > 0 ? `${fr(res.placed)} unités collées, ${fr(res.skipped)} sans place ou sans réserve` : `${fr(res.placed)} unités collées`,
        );
        this.changed();
        this.saveDraft();
        break;
      }
      case 'trajet': {
        const ids = this.selectionIds();
        if (ids.length === 0) {
          this.tracing = false;
          break;
        }
        const max = ORDRES_GROUPE.pointsMax;
        let pts: number[];
        if (d.moved && d.pts.length >= 4) {
          // Tracé à main levée : arrivée + points les plus marqués ; le départ est la place du groupe.
          pts = simplifyTrace(d.pts, max, 3 * f.cell);
          this.tracing = false;
        } else {
          // Appui simple : ajoute un point de passage.
          pts = [...this.baseDef(ids).trajet, d.pts[0]!, d.pts[1]!].slice(-2 * max);
          if (pts.length >= 2 * max) this.tracing = false;
        }
        this.applyGroup({ trajet: pts });
        break;
      }
      case 'vue':
        break;
    }
  }

  cancel(): void {
    const d = this.drag;
    this.drag = null;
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

  /** Fantômes des unités d'un motif dont le coin est en (c, r). */
  private ghosts(ctx: CanvasRenderingContext2D, cells: readonly number[], c: number, r: number): void {
    const f = this.player;
    const max = Math.min(cells.length, 3 * 6000);
    for (let i = 0; i + 2 < max; i += 3) {
      const k = cells[i]!;
      const fp = f.footprintOf(k);
      const cc = c + cells[i + 1]!;
      const rr = r + cells[i + 2]!;
      // Gris là où l'unité ne pourra pas être posée (hors zone ou case prise).
      ctx.fillStyle = f.canPlace(k, cc, rr) ? PREP_COLORS.fantome : PREP_COLORS.interdit;
      if (this.rectPath(ctx, cc + 0.12, rr + 0.12, cc + fp - 0.12, rr + fp - 0.12)) ctx.fill();
    }
  }

  private refreshCenters(): void {
    if (this.centersVersion === this.player.version) return;
    this.centersVersion = this.player.version;
    this.player.groupCenters(this.centers);
  }

  /**
   * Dessine les groupes : flèche du trajet depuis leur centre et étiquette (numéro, ordre, durée).
   * `time` < 0 : préparation ; sinon temps du combat (compte à rebours de l'attente).
   */
  private drawGroups(ctx: CanvasRenderingContext2D, dpr: number, time: number): void {
    const f = this.player;
    this.refreshCenters();
    const sel = time < 0 && this.tool === 'selection' ? f.groupOf(this.selectionIds()).g : -1;
    const fontPx = Math.round(12 * dpr);
    ctx.font = `700 ${fontPx}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    for (let g = 0; g < f.groups.length; g++) {
      const def = f.groups[g];
      const n = this.centers[3 * g + 2]!;
      if (!def || n <= 0) continue;
      const cx = this.centers[3 * g]!;
      const cy = this.centers[3 * g + 1]!;
      const color = g === sel ? PREP_COLORS.groupeChoisi : time >= 0 ? PREP_COLORS.groupeFaible : PREP_COLORS.groupe;
      // Flèche : centre du groupe -> points de passage, pointe sur le dernier.
      if (def.trajet.length >= 2 && def.ordre === 'marche') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 * dpr;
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
          // Points de passage numérotés discrètement (petits ronds).
          for (let i = 0; i + 1 < def.trajet.length - 2; i += 2) {
            if (!this.project(def.trajet[i]!, def.trajet[i + 1]!)) continue;
            ctx.beginPath();
            ctx.arc(this.pt.x, this.pt.y, 3 * dpr, 0, Math.PI * 2);
            ctx.fill();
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
        if (def.ordre === 'marche' && def.trajet.length > 0) parts.push('trajet');
        text = `${g + 1} · ${parts.join(' · ')}`;
      }
      if (!this.project(cx, cy)) continue;
      const w = ctx.measureText(text).width + 10 * dpr;
      const hgt = fontPx + 8 * dpr;
      const x0 = this.pt.x - w / 2;
      const y0 = this.pt.y - hgt / 2;
      ctx.fillStyle = PREP_COLORS.etiquetteFond;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5 * dpr;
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

    // Sélection (et fantôme pendant un déplacement).
    const s = this.selection;
    if (s) {
      const [dc, dr] = this.drag?.kind === 'deplacement' ? this.moveOffset : [0, 0];
      if (dc !== 0 || dr !== 0) {
        const ids = f.idsInRect(s);
        const cells: number[] = [];
        for (const id of ids) cells.push(f.kinds[id]!, f.col[id]! - s.c0, f.row[id]! - s.r0);
        this.ghosts(ctx, cells, s.c0 + dc, s.r0 + dr);
      }
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      ctx.strokeStyle = PREP_COLORS.selection;
      ctx.fillStyle = PREP_COLORS.selectionFond;
      if (this.rectPath(ctx, s.c0 + dc, s.r0 + dr, s.c1 + dc, s.r1 + dr)) {
        ctx.fill();
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    // Ordres par groupe : numéro, durée, flèche du trajet.
    this.drawGroups(ctx, dpr, -1);
    const d = this.drag;
    if (d?.kind === 'trajet' && d.pts.length >= 4) {
      ctx.strokeStyle = PREP_COLORS.groupeChoisi;
      ctx.setLineDash([4 * dpr, 4 * dpr]);
      ctx.beginPath();
      for (let i = 0; i + 1 < d.pts.length; i += 2) {
        if (!this.project(d.pts[i]!, d.pts[i + 1]!)) break;
        if (i === 0) ctx.moveTo(this.pt.x, this.pt.y);
        else ctx.lineTo(this.pt.x, this.pt.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (!Number.isFinite(this.hoverX) || !this.toGround(this.hoverX, this.hoverY)) return;
    const wx = this.ground[0]!;
    const wy = this.ground[1]!;
    const c = f.cellX(wx);
    const r = f.cellY(wy);

    if (this.pasting && this.clipboard) {
      const p = this.clipboard;
      const [pc, pr] = this.pasteOrigin(p, wx, wy);
      this.ghosts(ctx, p.cells, pc, pr);
      ctx.strokeStyle = PREP_COLORS.pinceau;
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      if (this.rectPath(ctx, pc, pr, pc + p.width, pr + p.height)) ctx.stroke();
      ctx.setLineDash([]);
      return;
    }
    if (this.tool === 'petit' || this.tool === 'grand') {
      const size = this.brushSize();
      const c0 = c - Math.floor(size / 2);
      const r0 = r - Math.floor(size / 2);
      const inZone = c0 + size > 0 && r0 + size > 0 && c0 < f.cols && r0 < f.rows;
      const ok = inZone && f.remaining(this.kind) > 0;
      ctx.strokeStyle = ok ? PREP_COLORS.pinceau : PREP_COLORS.interdit;
      ctx.fillStyle = PREP_COLORS.pinceauFond;
      if (this.rectPath(ctx, c0, r0, c0 + size, r0 + size)) {
        if (ok) ctx.fill();
        ctx.stroke();
      }
    } else if (this.tool === 'gomme') {
      const id = f.unitAt(c, r);
      ctx.strokeStyle = PREP_COLORS.gomme;
      if (id >= 0) {
        const fp = f.footprintOf(f.kinds[id]!);
        if (this.rectPath(ctx, f.col[id]!, f.row[id]!, f.col[id]! + fp, f.row[id]! + fp)) ctx.stroke();
      } else if (f.inside(c, r) && this.rectPath(ctx, c, r, c + 1, r + 1)) {
        ctx.stroke();
      }
    }
  }
}
