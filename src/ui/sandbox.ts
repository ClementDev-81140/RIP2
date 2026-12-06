// Écran du Bac à sable (cahier §8) : éditeur de niveaux (terrain, zones, champ, armée cyan),
// armée magenta peinte avec les outils de la préparation, écran des atouts, niveaux enregistrés,
// export / import JSON validé, déblocage des formes par rencontre.
// Stockage : clés BACASABLE_STOCKAGE seulement (jamais la sauvegarde de campagne ni le progrès des
// autres modes) ; l'armée de campagne possédée est reçue en paramètre (lecture seule).
import { pixelScale } from '../render/scale.ts';
import { BACASABLE, BACASABLE_STOCKAGE, EDITOR_TOOLS, type EditorTool } from '../data/bacasable.ts';
import { EDITOR_COLORS, WALL_COLORS } from '../data/colors.ts';
import { ORDER_NAMES, type OrderId } from '../data/combat.ts';
import { MODES } from '../data/modes.ts';
import type { Zone } from '../data/prep.ts';
import { BRANCH_NAMES, SKILLS, type SkillBranch } from '../data/skills.ts';
import { WALL_TYPES, type WallType } from '../data/terrain.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import type { Camera } from '../render/camera.ts';
import {
  ATOUTS_JOUEUR,
  atoutJoueur,
  atoutEnnemi,
  blockCounts,
  eraseTerrain,
  fileName,
  formationBlocks,
  kingAllowed,
  newLevel,
  paintTerrain,
  parseSandbox,
  parseSandboxText,
  placePlayer,
  resizeField,
  sandboxSetup,
  snapRect,
  snapZone,
  toFileObject,
  toFileText,
  type SandboxLevel,
} from '../sandbox/level.ts';
import { SandboxLevels } from '../sandbox/storage.ts';
import { type SandboxStore, loadEncounters, recordEncounters, setupShapes } from '../sandbox/unlock.ts';
import type { BattleSetup } from '../sim/setup.ts';
import type { ToolHandler } from './input.ts';
import { type PrepScreen, type ShopGauge, type ShopTile, type TileShop, shapeIcon } from './prep.ts';

export interface SandboxCallbacks {
  message(text: string): void;
  /** Champ, zones, terrain ou armée cyan changés : murs, zones, cadrage, affichage. */
  battleChanged(): void;
  /** Armée cyan peinte : réafficher les armées. */
  armiesChanged(): void;
  /** L'éditeur s'ouvre ou se ferme (l'outil du canevas change). */
  editing(on: boolean): void;
  /** Un niveau vient d'être enregistré (succès « architecte »). */
  saved?(): void;
}

const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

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

function button(text: string, title: string, onClick: () => void, cls = ''): HTMLButtonElement {
  const b = make('button', cls, text);
  b.type = 'button';
  b.title = title;
  b.addEventListener('click', onClick);
  return b;
}

function safeStore(): SandboxStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const LOCKED = 'Verrouillée : rencontrez-la en Campagne, Tactique, Commandement ou Rassemblement pour l’utiliser ici';
const KING_REFUSAL = 'Bac à sable : cochez l’atout « Général » (écran ATOUTS) pour couronner un Roi magenta';
const BRANCH_ORDER: readonly SkillBranch[] = ['cercle', 'carre', 'triangle', 'losange', 'economie', 'racine'];
const plural = (n: number, one: string, many: string): string => `${fr(n)} ${n > 1 ? many : one}`;

interface EditorDrag {
  kind: 'vue' | 'rect' | 'brush';
  lastX: number;
  lastY: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export class SandboxScreen implements TileShop, ToolHandler {
  private readonly prep: PrepScreen;
  private readonly camera: Camera;
  private readonly overlay: HTMLCanvasElement;
  private readonly cb: SandboxCallbacks;
  private readonly store: SandboxStore | null;
  readonly levels: SandboxLevels;
  /** Le Bac à sable a la main sur la préparation. */
  isActive = false;
  /** Niveau édité (l'armée magenta et l'armée cyan peintes y sont recopiées par capture()). */
  level: SandboxLevel;
  /** Formes débloquées (index = type). */
  unlocked: boolean[];
  editorOpen = false;
  tool: EditorTool = 'mur';
  /** Forme du pinceau cyan. */
  shape = 0;
  brush: number = BACASABLE.pinceauDefaut;
  /** L'armée cyan a été peinte depuis le dernier passage en blocs. */
  private enemyDirty = false;
  private readonly undoStack: string[] = [];
  private drag: EditorDrag | null = null;
  private hoverX = NaN;
  private hoverY = NaN;
  private readonly ground = new Float64Array(2);
  private readonly pt = { x: 0, y: 0 };
  private draftTimer = 0;
  private readonly toolButtons = new Map<EditorTool, HTMLButtonElement>();
  private readonly shapeButtons: HTMLButtonElement[] = [];

  constructor(prep: PrepScreen, camera: Camera, overlay: HTMLCanvasElement, cb: SandboxCallbacks, store: SandboxStore | null = safeStore()) {
    this.prep = prep;
    this.camera = camera;
    this.overlay = overlay;
    this.cb = cb;
    this.store = store;
    this.levels = new SandboxLevels(store);
    this.level = this.levels.loadDraft() ?? newLevel();
    this.unlocked = loadEncounters(store);
    this.buildEditor();
    $('btn-editeur').addEventListener('click', () => this.setEditor(!this.editorOpen));
    $('ed-fermer').addEventListener('click', () => this.setEditor(false));
    $('btn-atouts').addEventListener('click', () => {
      this.renderAtouts();
      this.prep.showPanel('atouts');
    });
    $('btn-niveaux').addEventListener('click', () => {
      if (this.isActive) this.renderList();
    });
    $('bac-fichier').addEventListener('change', (e) => void this.importFile(e.target as HTMLInputElement));
    $('atouts-joueur-tout').addEventListener('click', () => this.setAllAtouts('joueur', true));
    $('atouts-joueur-rien').addEventListener('click', () => this.setAllAtouts('joueur', false));
    $('atouts-ennemi-tout').addEventListener('click', () => this.setAllAtouts('ennemi', true));
    $('atouts-ennemi-rien').addEventListener('click', () => this.setAllAtouts('ennemi', false));
  }

  // ---------------------------------------------------------------- entrée, sortie, niveau

  /** Entre dans le Bac à sable. `campaignArmy` : armée de campagne possédée (formes déjà rencontrées). */
  enter(campaignArmy: readonly number[]): void {
    this.isActive = true;
    const fresh = recordEncounters(this.store, campaignArmy.map((n) => n > 0));
    this.unlocked = loadEncounters(this.store);
    if (!this.unlocked[this.shape]) this.shape = 0;
    this.prep.shop = this;
    this.prep.reserveName = 'Bac à sable';
    this.prep.draftPerZone = false;
    this.apply(this.level);
    if (fresh.length > 0) this.cb.message(`Formes débloquées : ${fresh.map((id) => UNITS.find((u) => u.id === id)!.nom).join(', ')}`);
  }

  /** Quitte le Bac à sable (brouillon enregistré, éditeur fermé). */
  exit(): void {
    if (!this.isActive) return;
    this.saveDraftNow();
    this.setEditor(false);
    this.isActive = false;
    this.prep.shop = null;
    this.prep.draftPerZone = true;
  }

  /** Unités possédées par l'armée magenta : sans limite si la forme est débloquée, sinon celles du niveau. */
  private owned(l: SandboxLevel): number[] {
    const fromLevel = blockCounts(l.joueur.blocs);
    return Array.from({ length: KIND_COUNT }, (_, k) => (this.unlocked[k] ? Infinity : fromLevel[k]!));
  }

  /** Affiche un niveau : champ, zones, terrain, les deux armées, atouts. Renvoie les unités sans place. */
  apply(l: SandboxLevel, msg?: string): number {
    this.level = l;
    this.enemyDirty = false;
    this.prep.setContext(this.owned(l), BACASABLE_STOCKAGE.cleBrouillonFormation, kingAllowed(l), KING_REFUSAL);
    this.prep.setEnemyBattle(l, msg);
    let lost = 0;
    this.prep.resetPlayer((f) => {
      lost = placePlayer(f, l.joueur);
      if (!kingAllowed(l)) f.king = -1;
    });
    if (this.prep.order !== l.joueur.ordre) this.prep.setArmyOrder(l.joueur.ordre);
    this.refreshHeader();
    this.renderEditor();
    this.cb.battleChanged();
    return lost;
  }

  /** Niveau complet tel qu'il est à l'écran (armées peintes repassées en blocs). */
  capture(): SandboxLevel {
    const f = this.prep.player;
    const magenta = formationBlocks(f).blocs;
    const roi: [number, number] | null = f.king >= 0 ? [f.centerX(f.king), f.centerY(f.king)] : null;
    const blocs = this.enemyDirty ? formationBlocks(this.prep.enemy).blocs : this.level.blocs;
    return { ...this.level, blocs, joueur: { ...this.level.joueur, ordre: this.prep.order, blocs: magenta, roi } };
  }

  /** Recopie les armées peintes dans le niveau (avant d'enregistrer, d'exporter ou de changer le champ). */
  private sync(): SandboxLevel {
    this.level = this.capture();
    this.enemyDirty = false;
    return this.level;
  }

  /** La formation magenta ou cyan a changé : brouillon enregistré un peu plus tard (regroupe les coups). */
  changed(): void {
    if (!this.isActive) return;
    window.clearTimeout(this.draftTimer);
    this.draftTimer = window.setTimeout(() => this.saveDraftNow(), 400);
    this.renderSummary();
  }

  private saveDraftNow(): void {
    window.clearTimeout(this.draftTimer);
    if (!this.isActive) return;
    this.levels.saveDraft(this.capture());
  }

  /** Bataille d'essai du niveau (bouton COMBATTRE). */
  setup(): BattleSetup | null {
    if (!this.isActive) return null;
    const l = this.sync();
    this.saveDraftNow();
    return sandboxSetup(this.prep.player, this.prep.enemy, l, this.prep.order);
  }

  /**
   * Bataille lancée dans un autre mode : ses formes sont « rencontrées » (débloquées ici).
   * Renvoie les noms des formes nouvellement débloquées.
   */
  noteBattle(s: BattleSetup): string[] {
    const fresh = recordEncounters(this.store, setupShapes(s));
    if (fresh.length > 0) this.unlocked = loadEncounters(this.store);
    return fresh.map((id) => UNITS.find((u) => u.id === id)!.nom);
  }

  /** Raison d'empêcher la bataille (armée cyan vide), ou ''. */
  blocker(): string {
    return this.prep.enemy.count === 0 && this.level.vagues.length === 0 ? 'Peignez d’abord l’armée cyan (ÉDITEUR, Pinceau cyan)' : '';
  }

  // ---------------------------------------------------------------- annulation de l'éditeur

  private pushUndo(): void {
    this.undoStack.push(JSON.stringify(toFileObject(this.capture())));
    if (this.undoStack.length > 40) this.undoStack.shift();
    ($('ed-annuler') as HTMLButtonElement).disabled = false;
  }

  undo(): void {
    const s = this.undoStack.pop();
    ($('ed-annuler') as HTMLButtonElement).disabled = this.undoStack.length === 0;
    if (!s) {
      this.cb.message('Rien à annuler dans l’éditeur');
      return;
    }
    this.apply(parseSandbox(JSON.parse(s)));
    this.changed();
  }

  /** Remplace le niveau après une modification de l'éditeur (terrain, zones, champ, réglages). */
  private commit(l: SandboxLevel, armies: boolean): void {
    if (armies) {
      const lost = this.apply(l);
      const enemyLost = Math.max(0, blockCounts(l.blocs).reduce((a, b) => a + b, 0) - this.prep.enemy.count);
      if (lost + enemyLost > 0) this.cb.message(`${plural(lost + enemyLost, 'unité hors zone retirée', 'unités hors zone retirées')} (Annuler pour revenir)`);
    } else {
      this.level = l;
      this.renderEditor();
      this.cb.battleChanged();
    }
    this.changed();
  }

  // ---------------------------------------------------------------- éditeur : panneau

  setEditor(open: boolean): void {
    if (open && !this.isActive) return;
    if (this.editorOpen === open) return;
    this.editorOpen = open;
    $('editeur').hidden = !open;
    $('btn-editeur').classList.toggle('actif', open);
    $('btn-editeur').setAttribute('aria-pressed', String(open));
    this.drag = null;
    if (open) {
      this.prep.showPanel('niveaux', false);
      this.renderEditor();
    }
    this.cb.editing(open);
  }

  private buildEditor(): void {
    const tools = $('ed-outils');
    for (const t of EDITOR_TOOLS) {
      const b = button(t.nom, t.aide, () => this.setTool(t.id), 'ed-outil');
      b.dataset.edOutil = t.id;
      b.setAttribute('role', 'radio');
      if ((WALL_TYPES as readonly string[]).includes(t.id)) {
        const sw = make('span', 'ed-pastille');
        sw.style.background = WALL_COLORS[t.id as WallType];
        b.prepend(sw);
      }
      this.toolButtons.set(t.id, b);
      tools.append(b);
    }
    const shapes = $('ed-formes');
    for (let k = 0; k < KIND_COUNT; k++) {
      const b = button('', '', () => this.selectShape(k), 'ed-forme');
      b.dataset.edForme = UNITS[k]!.id;
      b.setAttribute('role', 'radio');
      b.append(shapeIcon(k), make('span', '', UNITS[k]!.nom));
      this.shapeButtons.push(b);
      shapes.append(b);
    }
    const size = $('ed-taille') as HTMLInputElement;
    size.min = String(BACASABLE.pinceauMin);
    size.max = String(BACASABLE.pinceauMax);
    size.value = String(this.brush);
    size.addEventListener('change', () => {
      const v = Math.round(Number(size.value));
      this.brush = Math.min(BACASABLE.pinceauMax, Math.max(BACASABLE.pinceauMin, Number.isFinite(v) ? v : BACASABLE.pinceauDefaut));
      size.value = String(this.brush);
    });
    $('ed-marche').addEventListener('click', () => this.setEnemyOrder('marche'));
    $('ed-tenir').addEventListener('click', () => this.setEnemyOrder('tenir'));
    $('ed-roi').addEventListener('change', () => {
      this.pushUndo();
      this.commit({ ...this.sync(), roi: ($('ed-roi') as HTMLInputElement).checked }, true);
    });
    for (const id of ['ed-largeur', 'ed-hauteur'] as const) {
      const i = $(id) as HTMLInputElement;
      i.step = String(BACASABLE.champPas);
    }
    ($('ed-largeur') as HTMLInputElement).min = String(BACASABLE.champMin.largeur);
    ($('ed-largeur') as HTMLInputElement).max = String(BACASABLE.champMax.largeur);
    ($('ed-hauteur') as HTMLInputElement).min = String(BACASABLE.champMin.hauteur);
    ($('ed-hauteur') as HTMLInputElement).max = String(BACASABLE.champMax.hauteur);
    $('ed-champ').addEventListener('click', () => this.applyField());
    const duree = $('ed-duree') as HTMLInputElement;
    duree.min = String(BACASABLE.dureeMin);
    duree.max = String(BACASABLE.dureeMax);
    duree.addEventListener('change', () => {
      const v = Math.round(Number(duree.value));
      const d = Math.min(BACASABLE.dureeMax, Math.max(BACASABLE.dureeMin, Number.isFinite(v) ? v : BACASABLE.dureeDefaut));
      this.pushUndo();
      this.commit({ ...this.level, dureeMax: d }, false);
    });
    $('ed-objectif').addEventListener('change', () => {
      const v = ($('ed-objectif') as HTMLSelectElement).value === 'survivre' ? 'survivre' : 'aneantir';
      this.pushUndo();
      this.commit({ ...this.level, objectif: v }, false);
    });
    $('ed-annuler').addEventListener('click', () => this.undo());
    $('ed-vider-terrain').addEventListener('click', () => {
      if (this.level.terrain.length === 0) return;
      this.pushUndo();
      this.commit({ ...this.level, terrain: [] }, false);
      this.cb.message('Terrain effacé (Annuler pour revenir)');
    });
    $('ed-vider-ennemi').addEventListener('click', () => {
      if (this.prep.enemy.count === 0) return;
      this.pushUndo();
      this.commit({ ...this.sync(), blocs: [] }, true);
      this.cb.message('Armée cyan effacée (Annuler pour revenir)');
    });
    ($('ed-annuler') as HTMLButtonElement).disabled = true;
  }

  setTool(t: EditorTool): void {
    this.tool = t;
    this.drag = null;
    this.renderEditor();
  }

  selectShape(k: number): void {
    if (!this.unlocked[k]) {
      this.cb.message(`${UNITS[k]!.nom} : ${LOCKED}`);
      return;
    }
    this.shape = k;
    if (this.tool !== 'ennemi') this.tool = 'ennemi';
    this.renderEditor();
  }

  private setEnemyOrder(o: OrderId): void {
    if (this.level.ordre === o) return;
    this.pushUndo();
    this.commit({ ...this.level, ordre: o }, false);
  }

  private applyField(): void {
    const w = Number(($('ed-largeur') as HTMLInputElement).value);
    const h = Number(($('ed-hauteur') as HTMLInputElement).value);
    if (!Number.isFinite(w) || !Number.isFinite(h)) {
      this.cb.message('Largeur et hauteur : des nombres');
      return;
    }
    this.pushUndo();
    const l = resizeField(this.sync(), w, h);
    this.commit(l, true);
    this.cb.message(`Champ : ${fr(l.champ.maxX - l.champ.minX)} × ${fr(l.champ.maxY - l.champ.minY)}`);
  }

  /** Met le panneau de l'éditeur à jour (outil, formes, réglages, résumé). */
  renderEditor(): void {
    const l = this.level;
    for (const [id, b] of this.toolButtons) {
      const on = id === this.tool;
      b.classList.toggle('actif', on);
      b.setAttribute('aria-checked', String(on));
    }
    $('ed-aide').textContent = EDITOR_TOOLS.find((t) => t.id === this.tool)?.aide ?? '';
    this.shapeButtons.forEach((b, k) => {
      const on = k === this.shape;
      const open = this.unlocked[k]!;
      b.classList.toggle('actif', on && open);
      b.classList.toggle('verrouille', !open);
      b.setAttribute('aria-checked', String(on && open));
      b.setAttribute('aria-disabled', String(!open));
      b.title = open ? `${UNITS[k]!.nom} : ${UNITS[k]!.role}` : `${UNITS[k]!.nom} · ${LOCKED}`;
    });
    $('ed-pinceau').hidden = this.tool !== 'ennemi' && this.tool !== 'gommeEnnemi';
    for (const [id, o] of [
      ['ed-marche', 'marche'],
      ['ed-tenir', 'tenir'],
    ] as const) {
      $(id).classList.toggle('actif', l.ordre === o);
      $(id).setAttribute('aria-pressed', String(l.ordre === o));
    }
    ($('ed-roi') as HTMLInputElement).checked = l.roi;
    const lw = $('ed-largeur') as HTMLInputElement;
    const lh = $('ed-hauteur') as HTMLInputElement;
    if (document.activeElement !== lw) lw.value = String(l.champ.maxX - l.champ.minX);
    if (document.activeElement !== lh) lh.value = String(l.champ.maxY - l.champ.minY);
    const d = $('ed-duree') as HTMLInputElement;
    if (document.activeElement !== d) d.value = String(l.dureeMax);
    ($('ed-objectif') as HTMLSelectElement).value = l.objectif ?? 'aneantir';
    ($('ed-annuler') as HTMLButtonElement).disabled = this.undoStack.length === 0;
    this.renderSummary();
  }

  private renderSummary(): void {
    if (!this.editorOpen) return;
    const l = this.level;
    const e = this.prep.enemy;
    const waves = l.vagues.length > 0 ? ` · ${plural(l.vagues.length, 'vague', 'vagues')} (fichier)` : '';
    $('ed-resume').textContent =
      `Terrain : ${plural(l.terrain.length, 'rectangle', 'rectangles')} · cyan : ${plural(e.count, 'unité', 'unités')} (${fr(e.value())} or)${waves} · ` +
      `magenta : ${plural(this.prep.player.count, 'unité', 'unités')} (${fr(this.prep.player.value())} or)`;
  }

  // ---------------------------------------------------------------- éditeur : outil du canevas

  /** ToolHandler : l'éditeur prend le canevas quand il est ouvert. */
  active(): boolean {
    return this.editorOpen;
  }

  private toGround(x: number, y: number): boolean {
    this.camera.update();
    return this.camera.screenToGround(x, y, this.ground);
  }

  down(x: number, y: number): void {
    if (!this.toGround(x, y)) return;
    const wx = this.ground[0]!;
    const wy = this.ground[1]!;
    const t = this.tool;
    const kind: EditorDrag['kind'] = t === 'vue' ? 'vue' : t === 'ennemi' || t === 'gommeEnnemi' ? 'brush' : 'rect';
    this.drag = { kind, lastX: x, lastY: y, ax: wx, ay: wy, bx: wx, by: wy };
    if (kind === 'brush') {
      if (t === 'ennemi' && !this.unlocked[this.shape]) {
        this.cb.message(`${UNITS[this.shape]!.nom} : ${LOCKED}`);
        this.drag = null;
        return;
      }
      this.pushUndo();
      this.brushAt(wx, wy, wx, wy);
    }
  }

  move(x: number, y: number): void {
    this.hoverX = x;
    this.hoverY = y;
    const d = this.drag;
    if (!d) return;
    if (d.kind === 'vue') {
      this.camera.dragGround(d.lastX, d.lastY, x, y);
      d.lastX = x;
      d.lastY = y;
      return;
    }
    if (!this.toGround(x, y)) return;
    const wx = this.ground[0]!;
    const wy = this.ground[1]!;
    if (d.kind === 'brush') this.brushAt(d.bx, d.by, wx, wy);
    d.bx = wx;
    d.by = wy;
  }

  up(x: number, y: number): void {
    const d = this.drag;
    this.drag = null;
    if (!d || d.kind === 'vue') return;
    if (this.toGround(x, y)) {
      d.bx = this.ground[0]!;
      d.by = this.ground[1]!;
    }
    if (d.kind === 'brush') {
      this.changed();
      return;
    }
    this.applyRect(d.ax, d.ay, d.bx, d.by);
  }

  cancel(): void {
    const d = this.drag;
    this.drag = null;
    if (d?.kind === 'brush') this.changed();
  }

  hover(x: number, y: number): void {
    this.hoverX = x;
    this.hoverY = y;
  }

  leave(): void {
    this.hoverX = NaN;
    this.hoverY = NaN;
  }

  private brushAt(x0: number, y0: number, x1: number, y1: number): void {
    const e = this.prep.enemy;
    const n = this.tool === 'ennemi' ? e.stampLine(this.shape, x0, y0, x1, y1, this.brush) : e.eraseNLine(x0, y0, x1, y1, this.brush);
    if (n > 0) {
      this.enemyDirty = true;
      this.cb.armiesChanged();
    }
  }

  /** Rectangle tracé (monde) : terrain, gomme du terrain ou zone de déploiement. */
  applyRect(ax: number, ay: number, bx: number, by: number): void {
    const l = this.level;
    const t = this.tool;
    if (t === 'zoneJoueur' || t === 'zoneEnnemie') {
      const z = snapZone(l.champ, t === 'zoneJoueur' ? l.zoneEnnemie : l.zoneJoueur, ax, ay, bx, by);
      if (typeof z === 'string') {
        this.cb.message(z);
        return;
      }
      this.pushUndo();
      const cur = this.sync();
      this.commit(t === 'zoneJoueur' ? { ...cur, zoneJoueur: z } : { ...cur, zoneEnnemie: z }, true);
      return;
    }
    const r = snapRect(l.champ, ax, ay, bx, by);
    const terrain = t === 'gommeTerrain' ? eraseTerrain(l.terrain, r) : paintTerrain(l.terrain, t as WallType, r);
    if (terrain.length > BACASABLE.terrainMax) {
      this.cb.message(`${BACASABLE.terrainMax} rectangles de terrain au plus : effacez-en ou peignez de plus grands rectangles`);
      return;
    }
    if (t === 'gommeTerrain' && terrain.length === l.terrain.length && terrain.every((x, i) => x === l.terrain[i])) return;
    this.pushUndo();
    this.commit({ ...l, terrain }, false);
  }

  /** Clavier quand l'éditeur est ouvert : Échap le ferme, Ctrl+Z annule. */
  onKey(e: KeyboardEvent): boolean {
    if (!this.editorOpen) return false;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      this.undo();
      return true;
    }
    if (e.code === 'Escape') {
      this.setEditor(false);
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- éditeur : calque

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

  private zonePath(ctx: CanvasRenderingContext2D, z: Zone): boolean {
    const xs = [z.minX, z.maxX, z.maxX, z.minX];
    const ys = [z.minY, z.minY, z.maxY, z.maxY];
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      if (!this.project(xs[i]!, ys[i]!)) return false;
      if (i === 0) ctx.moveTo(this.pt.x, this.pt.y);
      else ctx.lineTo(this.pt.x, this.pt.y);
    }
    ctx.closePath();
    return true;
  }

  /** Dessine l'aperçu de l'outil (après le calque de la préparation). */
  drawOverlay(): void {
    if (!this.editorOpen) return;
    const ctx = this.overlay.getContext('2d');
    if (!ctx) return;
    const dpr = pixelScale();
    ctx.lineWidth = 1.5 * dpr;
    const d = this.drag;
    const l = this.level;
    if (d?.kind === 'rect') {
      const t = this.tool;
      const isZone = t === 'zoneJoueur' || t === 'zoneEnnemie';
      const z = isZone
        ? { minX: Math.floor(Math.min(d.ax, d.bx)), minY: Math.floor(Math.min(d.ay, d.by)), maxX: Math.ceil(Math.max(d.ax, d.bx)), maxY: Math.ceil(Math.max(d.ay, d.by)) }
        : snapRect(l.champ, d.ax, d.ay, d.bx, d.by);
      if (this.zonePath(ctx, z)) {
        const c = EDITOR_COLORS;
        if (t === 'zoneJoueur') [ctx.fillStyle, ctx.strokeStyle] = [c.zoneJoueurFond, c.zoneJoueur];
        else if (t === 'zoneEnnemie') [ctx.fillStyle, ctx.strokeStyle] = [c.zoneEnnemieFond, c.zoneEnnemie];
        else if (t === 'gommeTerrain') [ctx.fillStyle, ctx.strokeStyle] = [c.gommeFond, c.gomme];
        else {
          ctx.globalAlpha = c.terrainFondAlpha;
          ctx.fillStyle = WALL_COLORS[t as WallType];
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.strokeStyle = c.terrain;
        }
        if (t === 'zoneJoueur' || t === 'zoneEnnemie' || t === 'gommeTerrain') ctx.fill();
        ctx.setLineDash([6 * dpr, 4 * dpr]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      return;
    }
    // Aperçu du pinceau / de la gomme cyan sous le pointeur.
    if ((this.tool === 'ennemi' || this.tool === 'gommeEnnemi') && Number.isFinite(this.hoverX) && this.toGround(this.hoverX, this.hoverY)) {
      const e = this.prep.enemy;
      const wx = this.ground[0]!;
      const wy = this.ground[1]!;
      const cell = (k: number, c: number, r: number, color: string): void => {
        const fp = e.footprintOf(k);
        const z = { minX: e.cellToWorldX(c) + 0.1, minY: e.cellToWorldY(r) + 0.1, maxX: e.cellToWorldX(c + fp) - 0.1, maxY: e.cellToWorldY(r + fp) - 0.1 };
        if (this.zonePath(ctx, z)) {
          ctx.fillStyle = color;
          ctx.fill();
        }
      };
      if (this.tool === 'ennemi') {
        const plan = e.brushPlan(this.shape, wx, wy, this.brush);
        for (let i = 0; i < Math.min(plan.ok.length, 18_000); i += 3) cell(plan.ok[i]!, plan.ok[i + 1]!, plan.ok[i + 2]!, EDITOR_COLORS.pinceau);
        for (let i = 0; i < Math.min(plan.bad.length, 18_000); i += 3) cell(plan.bad[i]!, plan.bad[i + 1]!, plan.bad[i + 2]!, EDITOR_COLORS.refus);
      } else {
        for (const id of e.erasePlan(wx, wy, this.brush).slice(0, 6000)) cell(e.kinds[id]!, e.col[id]!, e.row[id]!, EDITOR_COLORS.gommeFond);
      }
    }
  }

  // ---------------------------------------------------------------- boutique (cases de forme de l'armée magenta)

  shopTile(k: number): ShopTile | null {
    if (this.unlocked[k]) return null;
    return { unlocked: false, cap: 0, max: 0, reason: LOCKED, unlockCost: 0, unlockOk: false, forbidden: true };
  }

  places(): { occupees: number; disponibles: number } {
    const f = this.prep.player;
    let occ = 0;
    for (let k = 0; k < KIND_COUNT; k++) occ += f.placed[k]! * f.footprintOf(k) ** 2;
    return { occupees: occ, disponibles: f.cols * f.rows };
  }

  buy(): void {
    this.cb.message('Bac à sable : armée sans limite, peignez-la directement');
  }

  unlock(k: number): void {
    this.cb.message(`${UNITS[k]!.nom} : ${LOCKED}`);
  }

  gauge(): ShopGauge {
    const v0 = this.prep.player.value();
    const v1 = this.prep.enemy.value();
    return {
      text: `Magenta ${fr(v0)} or · Cyan ${fr(v1)} or`,
      title: `Valeur des armées placées : magenta ${fr(v0)} or, cyan ${fr(v1)} or (vagues non comprises). Le Bac à sable ne compte ni or ni étoiles.`,
      fill: v0 + v1 > 0 ? v0 / (v0 + v1) : 0.5,
      full: false,
    };
  }

  refreshHeader(): void {
    if (!this.isActive) return;
    const or = $('or');
    $('or-montant').textContent = 'Bac à sable';
    or.title = 'Bac à sable : ni or, ni étoiles, ni progression ; armée sans limite pour les formes débloquées';
    or.classList.add('essai');
    $('etiquette').textContent = `Bac à sable · ${this.level.nom}`;
    $('etiquette').title = `Ennemi en ${ORDER_NAMES[this.level.ordre]}`;
    $('btn-rendre').hidden = true;
  }

  // ---------------------------------------------------------------- atouts

  renderAtouts(): void {
    const list = $('atouts-liste');
    list.replaceChildren();
    const l = this.level;
    const magenta = new Set(l.joueur.ameliorations);
    const cyan = new Set(l.ameliorations);
    $('atouts-compte').textContent = `Magenta : ${magenta.size} · Cyan : ${cyan.size}`;
    for (const br of BRANCH_ORDER) {
      const skills = SKILLS.filter((s) => s.branche === br && atoutJoueur(s));
      if (skills.length === 0) continue;
      list.append(make('div', 'liste-titre', BRANCH_NAMES[br]));
      for (const s of skills) {
        const row = make('div', 'atout');
        row.dataset.atout = s.id;
        const txt = make('div', 'atout-texte');
        txt.append(make('span', 'atout-nom', s.nom), make('span', 'atout-effet', s.effet));
        const box = (side: 'joueur' | 'ennemi'): HTMLLabelElement => {
          const lab = make('label', `atout-case ${side}`);
          const i = make('input');
          i.type = 'checkbox';
          i.dataset.camp = side;
          const ok = side === 'joueur' || atoutEnnemi(s);
          i.checked = side === 'joueur' ? magenta.has(s.id) : cyan.has(s.id);
          i.disabled = !ok;
          i.addEventListener('change', () => this.toggleAtout(s.id, side, i.checked));
          lab.title = ok ? `${s.nom} pour l’armée ${side === 'joueur' ? 'magenta' : 'cyan'}` : `${s.nom} : sans objet pour l’armée cyan (comme dans les niveaux de campagne)`;
          lab.append(i, document.createTextNode(side === 'joueur' ? 'Magenta' : 'Cyan'));
          return lab;
        };
        row.append(txt, box('joueur'), box('ennemi'));
        list.append(row);
      }
    }
  }

  private toggleAtout(id: string, side: 'joueur' | 'ennemi', on: boolean): void {
    const l = this.sync();
    const cur = new Set(side === 'joueur' ? l.joueur.ameliorations : l.ameliorations);
    if (on) cur.add(id);
    else cur.delete(id);
    const ids = SKILLS.filter((s) => cur.has(s.id)).map((s) => s.id);
    this.pushUndo();
    const next = side === 'joueur' ? { ...l, joueur: { ...l.joueur, ameliorations: ids } } : { ...l, ameliorations: ids };
    this.level = next;
    // Le Roi magenta dépend des atouts : contexte de la préparation mis à jour.
    this.prep.setContext(this.owned(next), BACASABLE_STOCKAGE.cleBrouillonFormation, kingAllowed(next), KING_REFUSAL);
    this.renderAtouts();
    this.changed();
  }

  /** Coche ou décoche tous les atouts d'un camp. */
  setAllAtouts(side: 'joueur' | 'ennemi', on: boolean): void {
    const l = this.sync();
    const ids = on ? (side === 'joueur' ? ATOUTS_JOUEUR : SKILLS.filter(atoutEnnemi)).map((s) => s.id) : [];
    this.pushUndo();
    const next = side === 'joueur' ? { ...l, joueur: { ...l.joueur, ameliorations: ids } } : { ...l, ameliorations: ids };
    this.level = next;
    this.prep.setContext(this.owned(next), BACASABLE_STOCKAGE.cleBrouillonFormation, kingAllowed(next), KING_REFUSAL);
    this.renderAtouts();
    this.changed();
  }

  // ---------------------------------------------------------------- niveaux enregistrés, export, import

  renderList(): void {
    $('niveaux-titre').textContent = MODES.bacasable.nom;
    $('niveaux-regles').textContent = MODES.bacasable.regles;
    const list = $('niveaux-liste');
    list.replaceChildren();
    // Enregistrer sous un nom.
    const form = make('form', 'champ bac-form');
    const name = make('input');
    name.id = 'bac-nom';
    name.type = 'text';
    name.maxLength = BACASABLE.nomMax;
    name.value = this.level.nom;
    name.setAttribute('aria-label', 'Nom du niveau');
    const save = make('button', 'principal', 'Enregistrer');
    save.type = 'submit';
    form.append(name, save);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveAs(name.value);
    });
    const acts = make('div', 'actions gauche');
    acts.append(
      button('Nouveau niveau', 'Niveau vide : champ par défaut, deux petites armées de Cercles', () => this.newLevel(), ''),
      button('Exporter', 'Télécharger ce niveau dans un fichier JSON', () => this.exportFile(), ''),
      button('Importer', 'Charger un niveau depuis un fichier JSON (vérifié avant chargement)', () => ($('bac-fichier') as HTMLInputElement).click(), ''),
    );
    acts.querySelectorAll('button').forEach((b, i) => (b.id = ['bac-nouveau', 'bac-exporter', 'bac-importer'][i]!));
    list.append(form, acts);
    // Formes débloquées.
    const open = UNITS.filter((_, k) => this.unlocked[k]).map((u) => u.nom);
    const lockedNames = UNITS.filter((_, k) => !this.unlocked[k]).map((u) => u.nom);
    const info = make('p', 'petit bac-formes');
    info.id = 'bac-formes';
    info.textContent =
      `Formes débloquées (${open.length} / ${KIND_COUNT}) : ${open.join(', ')}.` +
      (lockedNames.length > 0 ? ` À rencontrer en Campagne, Tactique, Commandement ou Rassemblement : ${lockedNames.join(', ')}.` : ' Toutes les formes sont débloquées.');
    list.append(info);
    // Niveaux enregistrés.
    const saved = this.levels.list();
    list.append(make('div', 'liste-titre', saved.length > 0 ? `Niveaux enregistrés · ${saved.length} / ${BACASABLE.niveauxMax}` : 'Aucun niveau enregistré'));
    for (const s of saved) {
      const row = make('div', 'formation bac-niveau');
      row.dataset.niveau = s.nom;
      const txt = make('div', 'formation-info');
      txt.append(make('span', 'formation-nom', s.nom));
      const date = new Date(s.date).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
      if (s.niveau) {
        const n = s.niveau;
        const units = (b: readonly { profondeur: number; largeur: number }[]): number => b.reduce((a, x) => a + x.profondeur * x.largeur, 0);
        txt.append(
          make(
            'span',
            'petit',
            `${date} · champ ${fr(n.champ.maxX - n.champ.minX)} × ${fr(n.champ.maxY - n.champ.minY)} · ${plural(n.terrain.length, 'terrain', 'terrains')} · ` +
              `magenta ${fr(units(n.joueur.blocs))} · cyan ${fr(units(n.blocs))}`,
          ),
        );
      } else {
        txt.append(make('span', 'petit alerte', `${date} · niveau abîmé : ${s.erreur}`));
      }
      const load = button('Charger', `Charger « ${s.nom} » (le niveau en cours est remplacé)`, () => {
        if (s.niveau) this.load(s.niveau, `Niveau chargé : ${s.nom}`);
      });
      load.disabled = !s.niveau;
      const del = button('Supprimer', `Supprimer « ${s.nom} »`, () => {
        this.levels.remove(s.nom);
        this.renderList();
        this.cb.message(`Niveau supprimé : ${s.nom}`);
      });
      row.append(txt, load, del);
      list.append(row);
    }
  }

  saveAs(nom: string): void {
    const n = nom.trim().slice(0, BACASABLE.nomMax);
    if (!n) {
      this.cb.message('Donnez un nom au niveau');
      return;
    }
    const l = { ...this.sync(), nom: n };
    const r = this.levels.save(l);
    if (!r.ok) {
      this.cb.message(r.raison);
      return;
    }
    this.level = l;
    this.saveDraftNow();
    this.refreshHeader();
    this.renderList();
    this.cb.message(r.remplace ? `Niveau remplacé : ${n}` : `Niveau enregistré : ${n}`);
    this.cb.saved?.();
  }

  /** Charge un niveau (enregistré ou importé) à la place du niveau en cours. */
  load(l: SandboxLevel, msg: string): void {
    this.pushUndo();
    const lost = this.apply(l);
    this.saveDraftNow();
    this.prep.showPanel('niveaux', false);
    const locked = UNITS.filter((_, k) => !this.unlocked[k] && (blockCounts(l.joueur.blocs)[k]! > 0 || blockCounts(l.blocs)[k]! > 0)).map((u) => u.nom);
    const notes = [msg];
    if (lost > 0) notes.push(`${plural(lost, 'unité magenta sans place', 'unités magenta sans place')}`);
    if (locked.length > 0) notes.push(`formes verrouillées gardées, mais non peignables : ${locked.join(', ')}`);
    this.cb.message(notes.join(' · '));
  }

  newLevel(): void {
    this.load(newLevel(), 'Nouveau niveau');
  }

  /** Texte du fichier du niveau en cours (export). */
  exportText(): string {
    return toFileText(this.sync());
  }

  exportFile(): void {
    const l = this.sync();
    const blob = new Blob([toFileText(l)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fileName(l);
    document.body.append(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this.cb.message(`Niveau exporté : ${a.download}`);
  }

  /** Importe un texte de fichier : vérifié en entier avant de remplacer le niveau en cours. */
  importText(text: string, source = 'fichier'): boolean {
    try {
      const l = parseSandboxText(text);
      this.load(l, `Niveau importé (${source}) : ${l.nom}`);
      return true;
    } catch (err) {
      this.cb.message(`Import refusé : ${err instanceof Error ? err.message : String(err)}`);
      document.getElementById('bac-erreur')?.remove();
      if (!$('niveaux').hidden) {
        const p = make('p', 'petit alerte', `Import refusé : ${err instanceof Error ? err.message : String(err)}`);
        p.id = 'bac-erreur';
        p.setAttribute('role', 'alert');
        $('niveaux-liste').prepend(p);
      }
      return false;
    }
  }

  private async importFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > BACASABLE.fichierMax) {
      this.cb.message(`Import refusé : fichier trop gros (${fr(Math.round(file.size / 1000))} ko, ${fr(BACASABLE.fichierMax / 1000)} ko au plus)`);
      return;
    }
    this.importText(await file.text(), file.name);
  }
}
