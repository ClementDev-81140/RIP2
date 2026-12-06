// Mode Commandement, en combat : choix de la cible (armée, groupe, forme), ordres en temps réel
// (CHARGER, TENIR, ALLER ICI) et pouvoirs payés en points de Bataille, visés sur le champ.
// Les commandes partent au worker ({ type: 'commande' }) et s'appliquent au tick suivant.
import { pixelScale } from '../render/scale.ts';
import { COMMAND_COLORS } from '../data/colors.ts';
import { ORDRES_GROUPE } from '../data/combat.ts';
import { CIBLE_ARMEE, CIBLE_FORME, COMMANDEMENT, POUVOIRS_IDS, type PouvoirId } from '../data/commandement.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import type { Camera } from '../render/camera.ts';
import type { Command } from '../sim/command.ts';
import { H_BATAILLE, H_GROUPS } from '../sim/protocol.ts';
import type { BattleSetup } from '../sim/setup.ts';
import type { ToolHandler } from './input.ts';

export interface CommandCallbacks {
  send(c: Command): void;
  message(text: string): void;
}

/** Action armée : le prochain appui sur le champ donne la destination ou le centre du pouvoir. */
type Armed = 'aller' | PouvoirId | null;

const fr = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

function $(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`Élément manquant : #${id}`);
  return e;
}

/** Distance (pixels du canevas) au-delà de laquelle un appui devient un déplacement de la vue. */
const DRAG_PX = 8;
/** Rayon (monde) pour choisir un groupe en touchant le champ près de son centre. */
const PICK_RADIUS = 7;
/** Durée d'affichage d'une destination ou d'un pouvoir lancé (s). */
const MARK_S = 3;

export class CommandPanel {
  private readonly camera: Camera;
  private readonly overlay: HTMLCanvasElement;
  private readonly cb: CommandCallbacks;
  /** Vrai pendant un combat du mode Commandement. */
  active = false;
  /** Cible des ordres : CIBLE_ARMEE, groupe g, ou CIBLE_FORME + k. */
  target = CIBLE_ARMEE;
  armed: Armed = null;
  bataille = 0;
  /** Groupes magenta vivants : (x, y, nombre) par groupe (dernier instantané). */
  private readonly groups = new Float32Array(3 * ORDRES_GROUPE.groupesMax);
  /** Formes présentes dans l'armée magenta. */
  private kinds: number[] = [];
  /** Nombre de commandes envoyées (vérifications automatisées). */
  sent = 0;
  private readonly ground = new Float64Array(2);
  private hover: [number, number] | null = null;
  private press: { x: number; y: number; lx: number; ly: number; drag: boolean } | null = null;
  private marks: { x: number; y: number; r: number; until: number; kind: 'aller' | 'pouvoir' }[] = [];
  private shownGroups = '';
  private refreshAt = 0;
  private now = 0;

  constructor(camera: Camera, overlay: HTMLCanvasElement, cb: CommandCallbacks) {
    this.camera = camera;
    this.overlay = overlay;
    this.cb = cb;
    $('cmd-charger').addEventListener('click', () => this.order('charger'));
    $('cmd-tenir').addEventListener('click', () => this.order('tenir'));
    $('cmd-aller').addEventListener('click', () => this.arm(this.armed === 'aller' ? null : 'aller'));
    const pw = $('cmd-pouvoirs');
    for (const id of POUVOIRS_IDS) {
      const p = COMMANDEMENT.pouvoirs[id];
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.pouvoir = id;
      b.className = 'cmd-pouvoir';
      b.title = `${p.nom} : ${p.effet}, zone de rayon ${fr(p.rayon)} · ${fr(p.cout)} points de Bataille. Choisir, puis toucher le champ.`;
      const name = document.createElement('span');
      name.textContent = p.nom;
      const cost = document.createElement('span');
      cost.className = 'cmd-cout';
      cost.textContent = `${fr(p.cout)} pts`;
      b.append(name, cost);
      b.addEventListener('click', () => this.arm(this.armed === id ? null : id));
      pw.append(b);
    }
  }

  /** Début d'un combat (Commandement ou non). */
  start(setup: BattleSetup): void {
    this.active = setup.commandement === true;
    $('commandement').hidden = !this.active;
    this.target = CIBLE_ARMEE;
    this.armed = null;
    this.bataille = this.active ? COMMANDEMENT.bataille.depart : 0;
    this.groups.fill(0);
    this.marks = [];
    this.sent = 0;
    this.kinds = [];
    const c = setup.armies[0].counts;
    for (let k = 0; k < KIND_COUNT; k++) if ((c[k] ?? 0) > 0) this.kinds.push(k);
    this.shownGroups = '';
    if (this.active) this.buildTargets();
  }

  stop(): void {
    this.active = false;
    this.armed = null;
    this.press = null;
    $('commandement').hidden = true;
  }

  /** Lit la ressource de Bataille et les groupes dans l'instantané. */
  onSnapshot(snap: Float32Array, nowMs: number): void {
    if (!this.active) return;
    this.bataille = Math.max(0, snap[H_BATAILLE]!);
    for (let i = 0; i < this.groups.length; i++) this.groups[i] = snap[H_GROUPS + i]!;
    if (nowMs - this.refreshAt > 150) {
      this.refreshAt = nowMs;
      const alive = this.aliveGroups().join(',');
      if (alive !== this.shownGroups) this.buildTargets();
      this.refresh();
    }
  }

  private aliveGroups(): number[] {
    const out: number[] = [];
    for (let g = 0; g < ORDRES_GROUPE.groupesMax; g++) if (this.groups[3 * g + 2]! > 0) out.push(g);
    return out;
  }

  private targetName(t: number): string {
    if (t === CIBLE_ARMEE) return 'Toute l’armée';
    if (t >= CIBLE_FORME) return `${UNITS[t - CIBLE_FORME]!.nom}s`;
    return `Groupe ${t + 1}`;
  }

  private buildTargets(): void {
    const root = $('cmd-cibles');
    const alive = this.aliveGroups();
    this.shownGroups = alive.join(',');
    // Un groupe disparu (anéanti) n'est plus une cible : retour à l'armée.
    if (this.target >= 0 && this.target < CIBLE_FORME && !alive.includes(this.target)) this.target = CIBLE_ARMEE;
    const targets = [CIBLE_ARMEE, ...alive, ...this.kinds.map((k) => CIBLE_FORME + k)];
    root.replaceChildren();
    for (const t of targets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.cible = String(t);
      b.setAttribute('role', 'radio');
      b.textContent = t === CIBLE_ARMEE ? 'Armée' : t >= CIBLE_FORME ? UNITS[t - CIBLE_FORME]!.nom : `G${t + 1}`;
      b.title = `Ordres pour : ${this.targetName(t)}${t >= 0 && t < CIBLE_FORME ? ' (ou toucher le groupe sur le champ)' : ''}`;
      b.addEventListener('click', () => this.select(t));
      root.append(b);
    }
    this.refresh();
  }

  select(t: number): void {
    this.target = t;
    this.refresh();
  }

  private refresh(): void {
    const b = COMMANDEMENT.bataille;
    $('cmd-bataille').textContent = `${fr(Math.floor(this.bataille))} / ${fr(b.max)}`;
    $('cmd-jauge-remplie').style.width = `${(100 * this.bataille) / b.max}%`;
    for (const el of $('cmd-cibles').querySelectorAll<HTMLButtonElement>('[data-cible]')) {
      const on = Number(el.dataset.cible) === this.target;
      el.classList.toggle('actif', on);
      el.setAttribute('aria-checked', String(on));
    }
    $('cmd-aller').classList.toggle('actif', this.armed === 'aller');
    $('cmd-aller').setAttribute('aria-pressed', String(this.armed === 'aller'));
    for (const el of $('cmd-pouvoirs').querySelectorAll<HTMLButtonElement>('[data-pouvoir]')) {
      const id = el.dataset.pouvoir as PouvoirId;
      const ok = this.bataille >= COMMANDEMENT.pouvoirs[id].cout;
      el.classList.toggle('indispo', !ok);
      el.setAttribute('aria-disabled', String(!ok));
      el.classList.toggle('actif', this.armed === id);
      el.setAttribute('aria-pressed', String(this.armed === id));
    }
    $('cmd-aide').textContent =
      this.armed === 'aller'
        ? `ALLER ICI · ${this.targetName(this.target)} : toucher la destination · Échap : annuler`
        : this.armed
          ? `${COMMANDEMENT.pouvoirs[this.armed].nom} : toucher le centre de la zone · Échap : annuler`
          : `Cible : ${this.targetName(this.target)} · toucher un groupe sur le champ pour le choisir`;
  }

  private order(o: 'charger' | 'tenir'): void {
    if (!this.active) return;
    this.arm(null);
    this.emit({ type: 'ordre', cible: this.target, ordre: o });
    this.cb.message(`${this.targetName(this.target)} : ${o === 'charger' ? 'CHARGER' : 'TENIR'}`);
  }

  arm(a: Armed): void {
    if (a && a !== 'aller' && this.bataille < COMMANDEMENT.pouvoirs[a].cout) {
      const p = COMMANDEMENT.pouvoirs[a];
      this.cb.message(`${p.nom} : ${fr(p.cout)} points de Bataille, vous en avez ${fr(Math.floor(this.bataille))}`);
      return;
    }
    this.armed = a;
    this.refresh();
  }

  private emit(c: Command): void {
    this.cb.send(c);
    this.sent++;
  }

  /** Appui bref sur le champ, au point monde (x, y). */
  private act(x: number, y: number): void {
    const a = this.armed;
    if (a === 'aller') {
      this.emit({ type: 'aller', cible: this.target, x, y });
      this.marks.push({ x, y, r: 1.5, until: this.now + MARK_S, kind: 'aller' });
      this.cb.message(`${this.targetName(this.target)} : ALLER ICI`);
      this.arm(null);
      return;
    }
    if (a) {
      const p = COMMANDEMENT.pouvoirs[a];
      if (this.bataille < p.cout) {
        this.arm(null);
        this.cb.message(`${p.nom} : pas assez de points de Bataille`);
        return;
      }
      this.emit({ type: 'pouvoir', pouvoir: a, x, y });
      this.bataille -= p.cout; // affichage immédiat ; l'instantané suivant donne la vraie valeur
      this.marks.push({ x, y, r: p.rayon, until: this.now + MARK_S, kind: 'pouvoir' });
      this.cb.message(`${p.nom} lancé`);
      this.arm(null);
      return;
    }
    // Rien d'armé : choisir le groupe le plus proche du point touché.
    let best = -1;
    let bestD = PICK_RADIUS * PICK_RADIUS;
    for (let g = 0; g < ORDRES_GROUPE.groupesMax; g++) {
      if (this.groups[3 * g + 2]! <= 0) continue;
      const d = (this.groups[3 * g]! - x) ** 2 + (this.groups[3 * g + 1]! - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = g;
      }
    }
    if (best >= 0) {
      this.select(best);
      this.cb.message(`Groupe ${best + 1} choisi`);
    }
  }

  /** Outil du champ en combat : appui bref = action, glisser = déplacer la vue. */
  readonly tool: ToolHandler = {
    active: () => this.active,
    down: (x, y) => {
      this.press = { x, y, lx: x, ly: y, drag: false };
    },
    move: (x, y) => {
      const p = this.press;
      if (!p) return;
      if (!p.drag && Math.hypot(x - p.x, y - p.y) > DRAG_PX) p.drag = true;
      if (p.drag) this.camera.dragGround(p.lx, p.ly, x, y);
      p.lx = x;
      p.ly = y;
      this.setHover(x, y);
    },
    up: (x, y) => {
      const p = this.press;
      this.press = null;
      if (!p || p.drag) return;
      if (this.camera.screenToGround(x, y, this.ground)) this.act(this.ground[0]!, this.ground[1]!);
    },
    cancel: () => {
      this.press = null;
    },
    hover: (x, y) => this.setHover(x, y),
    leave: () => {
      this.hover = null;
    },
  };

  private setHover(x: number, y: number): void {
    this.hover = this.camera.screenToGround(x, y, this.ground) ? [this.ground[0]!, this.ground[1]!] : null;
  }

  /** Touche Échap : annule l'action armée. */
  onKey(e: KeyboardEvent): boolean {
    if (!this.active) return false;
    if (e.code === 'Escape' && this.armed) {
      this.arm(null);
      return true;
    }
    return false;
  }

  /** Calque : groupe choisi, zone du pouvoir sous le pointeur, destinations et pouvoirs récents. */
  draw(time: number): void {
    this.now = time;
    if (!this.active) return;
    const ctx = this.overlay.getContext('2d');
    if (!ctx) return;
    const dpr = pixelScale();
    ctx.save();
    ctx.lineWidth = 2 * dpr;
    // Groupe choisi : anneau autour de son centre.
    const t = this.target;
    if (t >= 0 && t < CIBLE_FORME && this.groups[3 * t + 2]! > 0) {
      this.circle(ctx, this.groups[3 * t]!, this.groups[3 * t + 1]!, 4, COMMAND_COLORS.groupe, null);
    }
    // Pouvoir armé : zone sous le pointeur.
    if (this.armed && this.armed !== 'aller' && this.hover) {
      const p = COMMANDEMENT.pouvoirs[this.armed];
      this.circle(ctx, this.hover[0], this.hover[1], p.rayon, COMMAND_COLORS.pouvoir, COMMAND_COLORS.pouvoirFond);
    } else if (this.armed === 'aller' && this.hover) {
      this.circle(ctx, this.hover[0], this.hover[1], 1.5, COMMAND_COLORS.destination, COMMAND_COLORS.destinationFond);
    }
    this.marks = this.marks.filter((m) => m.until > time);
    for (const m of this.marks) {
      const a = Math.max(0, Math.min(1, (m.until - time) / MARK_S));
      const col = m.kind === 'aller' ? `rgba(${COMMAND_COLORS.allerRgb}, ${a})` : `rgba(${COMMAND_COLORS.pouvoirRgb}, ${a})`;
      this.circle(ctx, m.x, m.y, m.r, col, null);
    }
    ctx.restore();
  }

  private circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stroke: string, fill: string | null): void {
    const m = this.camera.viewProj;
    const W = this.overlay.width;
    const H = this.overlay.height;
    // Cercle au sol : 32 points projetés (juste en 2D comme en perspective).
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const wx = x + Math.cos(a) * r;
      const wy = y + Math.sin(a) * r;
      const cx = m[0]! * wx + m[4]! * wy + m[12]!;
      const cy = m[1]! * wx + m[5]! * wy + m[13]!;
      const w = m[3]! * wx + m[7]! * wy + m[15]!;
      if (w <= 1e-6) return;
      const px = ((cx / w) * 0.5 + 0.5) * W;
      const py = (1 - ((cy / w) * 0.5 + 0.5)) * H;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
