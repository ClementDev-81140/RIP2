// Écran de préparation : palette, pinceaux, gomme, sélection (copier, coller, déplacer), annulation,
// formations enregistrées, choix de la bataille d'essai, ordre MARCHE/TENIR et bouton COMBATTRE.
import { ECONOMIE } from '../data/campaign.ts';
import { ORDER_NAMES, type OrderId } from '../data/combat.ts';
import { PREP_COLORS } from '../data/colors.ts';
import { PRACTICE_BATTLES, PREP, type PracticeBattle } from '../data/prep.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { enemyFormation, playerFormation } from '../prep/battle.ts';
import { type CellRect, Formation, History, type Pattern, rectFromCorners } from '../prep/formation.ts';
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
  selection: 'Encadrer des unités, puis les faire glisser pour les déplacer · Copier, Coller, Supprimer',
};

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
export const PANELS = ['niveaux', 'formations', 'menu', 'ameliorations'] as const;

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
  kind: 'peinture' | 'gomme' | 'vue' | 'cadre' | 'deplacement' | 'collage';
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
}

export class PrepScreen implements ToolHandler {
  readonly player: Formation;
  enemy: Formation;
  battle: PracticeBattle;
  tool: ToolId = 'petit';
  kind = 0;
  order: OrderId = 'marche';
  selection: CellRect | null = null;
  clipboard: Pattern | null = null;
  /** Mode collage : le prochain appui pose le presse-papiers. */
  pasting = false;
  readonly history = new History();
  readonly store = new FormationStore(browserStore());
  enabled = true;
  /** Le Roi peut être couronné (campagne : compétence Général ; essai : toujours). */
  kingAllowed = true;
  /** Message affiché quand le Roi n'est pas encore disponible. */
  kingRefusal = '';
  /** Clé du brouillon de la formation (une par contexte : campagne, batailles d'essai). */
  private draftKey: string = PREP.cleBrouillon;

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
  private readonly tiles: { root: HTMLButtonElement; count: HTMLElement }[] = [];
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
      const b = make('button', 'tuile');
      b.type = 'button';
      b.dataset.forme = u.id;
      b.setAttribute('role', 'radio');
      b.title = `${u.nom} : ${u.role}, ${fr(u.or)} or (touche ${k + 1})`;
      b.setAttribute('aria-label', u.nom);
      // Tuile carrée : l'icône et le nombre d'unités encore à poser ; nom et prix en infobulle.
      const icon = shapeIcon(k);
      const count = make('span', 'tuile-compte', '0');
      b.append(icon, count);
      b.addEventListener('click', () => this.selectKind(k));
      root.append(b);
      this.tiles.push({ root: b, count });
    }
  }

  private buildTools(): void {
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-outil]')) {
      const id = b.dataset.outil as ToolId;
      this.toolButtons.set(id, b);
      b.addEventListener('click', () => this.setTool(id));
    }
    $('btn-annuler').addEventListener('click', () => this.undo());
    $('btn-effacer').addEventListener('click', () => this.clearAll());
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
      t.root.setAttribute('aria-checked', String(i === k));
    });
    if (this.tool !== 'petit' && this.tool !== 'grand') this.setTool('petit');
  }

  setOrder(o: OrderId): void {
    this.order = o;
    $('btn-marche').classList.toggle('actif', o === 'marche');
    $('btn-tenir').classList.toggle('actif', o === 'tenir');
    $('btn-marche').setAttribute('aria-pressed', String(o === 'marche'));
    $('btn-tenir').setAttribute('aria-pressed', String(o === 'tenir'));
  }

  setBattle(id: string): void {
    const b = PRACTICE_BATTLES.find((p) => p.id === id);
    if (!b) return;
    this.setEnemyBattle(b, `Bataille d'essai : ${b.nom}`);
  }

  /** Change l'armée ennemie (bataille d'essai ou niveau de campagne). */
  setEnemyBattle(b: PracticeBattle, msg?: string): void {
    this.battle = b;
    this.enemy = enemyFormation(b);
    if (msg) this.cb.message(msg);
    this.changed();
  }

  /**
   * Change de contexte (campagne / batailles d'essai) : unités possédées, brouillon propre au
   * contexte, Roi autorisé ou non. Le brouillon du contexte quitté est conservé.
   */
  setContext(owned: readonly number[], draftKey: string, kingAllowed: boolean, kingRefusal = ''): void {
    if (draftKey !== this.draftKey) {
      this.saveDraft();
      this.draftKey = draftKey;
      this.player.clear();
      this.player.setOwned(owned);
      const draft = parsePattern(this.safeGet(draftKey));
      if (draft) this.player.load(draft);
      this.history.clear();
      this.selection = null;
      this.pasting = false;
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
      this.selection = null;
      this.changed();
    } else {
      this.cb.message('Rien à annuler');
    }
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
      case 'KeyM':
        this.setOrder(this.order === 'marche' ? 'tenir' : 'marche');
        return true;
      case 'Enter':
        this.fight();
        return true;
      case 'Delete':
      case 'Backspace':
        this.deleteSelection();
        return true;
      case 'Escape':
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
    for (let k = 0; k < KIND_COUNT; k++) {
      const t = this.tiles[k]!;
      const u = UNITS[k]!;
      t.count.textContent = fr(f.remaining(k));
      t.root.title = `${u.nom} : ${u.role}, ${fr(u.or)} or · ${fr(f.placed[k]!)} posés / ${fr(f.owned[k]!)} (touche ${k + 1})`;
      t.root.classList.toggle('epuise', f.remaining(k) <= 0);
      t.root.disabled = f.owned[k]! <= 0;
    }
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
    ($('btn-copier') as HTMLButtonElement).disabled = !this.selection;
    ($('btn-supprimer') as HTMLButtonElement).disabled = !this.selection;
    ($('btn-coller') as HTMLButtonElement).disabled = !this.clipboard;
    $('btn-coller').classList.toggle('actif', this.pasting);
    ($('btn-combattre') as HTMLButtonElement).disabled = f.count === 0;
    $('astuce').textContent = this.pasting ? 'Cliquez pour coller la copie · Échap : annuler' : TOOL_HINTS[this.tool];
    for (const b of document.querySelectorAll<HTMLButtonElement>('.niveau')) b.classList.toggle('actif', b.dataset.niveau === this.battle.id);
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
    const d: Drag = { kind: 'vue', startX: x, startY: y, lastX: x, lastY: y, wx, wy, pending: false, moved: false };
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
