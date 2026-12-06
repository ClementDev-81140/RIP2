import { CAMERA } from '../data/settings.ts';
import type { Camera } from '../render/camera.ts';

interface PointerState {
  x: number;
  y: number;
  button: number;
}

export interface InputActions {
  toggleCamera(): void;
  frame(): void;
  restart(): void;
  togglePause(): void;
  toggleDuel(): void;
  /** Raccourcis propres à l'écran courant ; renvoie vrai si la touche est traitée. */
  onKey?(e: KeyboardEvent): boolean;
}

/**
 * Outil de l'écran de préparation (pinceau, gomme, sélection…). Coordonnées en pixels du canevas.
 * Quand `active()` est vrai, le bouton principal (ou un doigt) sert l'outil au lieu de déplacer la vue.
 */
export interface ToolHandler {
  active(): boolean;
  down(x: number, y: number, e: PointerEvent): void;
  move(x: number, y: number): void;
  up(x: number, y: number): void;
  /** Un second doigt est arrivé : abandonner le geste en cours (on passe au pincement). */
  cancel(): void;
  /** Survol sans bouton (souris) : aperçu du pinceau. */
  hover(x: number, y: number): void;
  leave(): void;
  /** Molette : vrai si l'outil l'a prise (Ctrl+molette = taille du pinceau ou de la gomme). */
  wheel?(deltaY: number, ctrl: boolean): boolean;
}

/**
 * Souris, tactile et clavier -> caméra.
 * Les touches utilisent la position physique (event.code) : ZQSD en AZERTY = WASD en QWERTY.
 */
export class CameraInput {
  private readonly pointers = new Map<number, PointerState>();
  private readonly keys = new Set<string>();
  private pinchDist = 0;
  private readonly canvas: HTMLCanvasElement;
  private readonly camera: Camera;
  private readonly actions: InputActions;
  /** Outil actif (écran de préparation), ou null. */
  tool: ToolHandler | null = null;
  private toolPointer = -1;

  constructor(canvas: HTMLCanvasElement, camera: Camera, actions: InputActions) {
    this.canvas = canvas;
    this.camera = camera;
    this.actions = actions;
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('pointerleave', () => this.tool?.leave());
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Pixels CSS -> pixels du canevas (le canevas peut être en haute densité). */
  private scale(): number {
    return this.canvas.width / Math.max(1, this.canvas.clientWidth);
  }

  private readonly onDown = (e: PointerEvent): void => {
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Pointeur déjà relâché (tape très brève sur un appareil lent) : le geste continue sans capture.
    }
    const s = this.scale();
    const x = e.offsetX * s;
    const y = e.offsetY * s;
    this.pointers.set(e.pointerId, { x, y, button: e.button });
    if (this.pointers.size === 1 && e.button === 0 && this.tool?.active()) {
      this.toolPointer = e.pointerId;
      this.tool.down(x, y, e);
      return;
    }
    if (this.pointers.size === 2) {
      if (this.toolPointer >= 0) {
        this.tool?.cancel();
        this.toolPointer = -1;
      }
      this.pinchDist = this.currentPinch();
    }
    this.canvas.classList.add('glisse');
  };

  private currentPinch(): number {
    const it = this.pointers.values();
    const a = it.next().value;
    const b = it.next().value;
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private readonly onMove = (e: PointerEvent): void => {
    const p = this.pointers.get(e.pointerId);
    const s = this.scale();
    const x = e.offsetX * s;
    const y = e.offsetY * s;
    if (!p) {
      if (this.pointers.size === 0 && e.pointerType === 'mouse') this.tool?.hover(x, y);
      return;
    }
    if (e.pointerId === this.toolPointer) {
      p.x = x;
      p.y = y;
      this.tool?.move(x, y);
      return;
    }
    const cam = this.camera;
    if (this.pointers.size >= 2) {
      // Pincer : zoom autour du milieu des deux doigts, plus déplacement.
      const it = this.pointers.values();
      const a = it.next().value!;
      const b = it.next().value!;
      const mx0 = (a.x + b.x) / 2;
      const my0 = (a.y + b.y) / 2;
      p.x = x;
      p.y = y;
      const mx1 = (a.x + b.x) / 2;
      const my1 = (a.y + b.y) / 2;
      const d = this.currentPinch();
      if (this.pinchDist > 0 && d > 0) cam.zoomAt(d / this.pinchDist, mx1, my1);
      this.pinchDist = d;
      cam.dragGround(mx0, my0, mx1, my1);
      return;
    }
    const rotating = cam.perspective && (p.button === 2 || e.shiftKey);
    if (rotating) {
      cam.rotate(-(x - p.x) * CAMERA.mouseRotateSpeed, (y - p.y) * CAMERA.mouseRotateSpeed);
    } else {
      cam.dragGround(p.x, p.y, x, y);
    }
    p.x = x;
    p.y = y;
  };

  private readonly onUp = (e: PointerEvent): void => {
    if (e.pointerId === this.toolPointer) {
      this.toolPointer = -1;
      const s = this.scale();
      if (e.type === 'pointercancel') this.tool?.cancel();
      else this.tool?.up(e.offsetX * s, e.offsetY * s);
    }
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinchDist = 0;
    if (this.pointers.size === 0) this.canvas.classList.remove('glisse');
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.tool?.active() && this.tool.wheel?.(e.deltaY, e.ctrlKey || e.metaKey)) return;
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const steps = (-e.deltaY * unit) / 100;
    const s = this.scale();
    this.camera.zoomAt(Math.pow(CAMERA.wheelStep, steps), e.offsetX * s, e.offsetY * s);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (this.actions.onKey?.(e)) {
      e.preventDefault();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    this.keys.add(e.code);
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyC':
        this.actions.toggleCamera();
        break;
      case 'KeyF':
        this.actions.frame();
        break;
      case 'KeyR':
        this.actions.restart();
        break;
      case 'KeyT':
        this.actions.toggleDuel();
        break;
      case 'Space':
        e.preventDefault();
        this.actions.togglePause();
        break;
    }
  };

  /** Applique les touches maintenues (appelé à chaque image). */
  update(dtS: number): void {
    const k = this.keys;
    if (k.size === 0) return;
    let dx = 0;
    let dy = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) dy -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) dy += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) dx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) dx += 1;
    const cam = this.camera;
    if (dx !== 0 || dy !== 0) {
      const px = cam.height * CAMERA.keyPanSpeed * dtS;
      cam.panPixels(dx * px, dy * px);
    }
    let rot = 0;
    if (k.has('KeyQ')) rot += 1;
    if (k.has('KeyE')) rot -= 1;
    if (rot !== 0) cam.rotate(rot * CAMERA.keyRotateSpeed * dtS, 0);
  }
}
