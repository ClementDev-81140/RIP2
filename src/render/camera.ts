import { CAMERA } from '../data/settings.ts';
import { invert, lookAt, mat4, multiply, ortho, perspective } from './math.ts';

export type CameraMode = '2d' | '3d' | 'survol';
export const CAMERA_MODES: readonly CameraMode[] = ['2d', '3d', 'survol'];

/**
 * Caméras du champ de bataille (repère monde : x de cyan vers magenta, y latéral, z vertical).
 * L'écran est tourné de CAMERA.capVue : par défaut, cyan en bas et magenta en haut.
 * - 2D : vue de dessus orthographique (orientation fixe, CAMERA.capVue).
 * - 3D : perspective en orbite autour d'un point du sol.
 * - SURVOL : la même perspective, en orbite lente et automatique qui suit l'action ; toute action
 *   du joueur (glisser, zoomer, pivoter) suspend l'automatisme quelques secondes (vue libre).
 * Le déplacement « attrape » le sol : le point sous le curseur reste sous le curseur.
 */
export class Camera {
  mode: CameraMode = '2d';
  targetX = 0;
  targetY = 0;
  /** 2D : hauteur visible en unités de monde. */
  viewHeight = 200;
  /** 3D : distance à la cible, cap et inclinaison. */
  distance = 200;
  yaw: number = CAMERA.capVue;
  pitch: number = CAMERA.pitchStart;

  width = 1;
  height = 1;
  readonly view = mat4();
  readonly proj = mat4();
  readonly viewProj = mat4();
  private readonly invViewProj = mat4();
  /** Position de l'œil (éclairage spéculaire éventuel). */
  eyeX = 0;
  eyeY = 0;
  eyeZ = 0;
  /** Dernière action du joueur sur la caméra (ms, horloge performance). */
  lastUserMs = -Infinity;

  /** Vrai pour les vues en perspective (3D et SURVOL). */
  get perspective(): boolean {
    return this.mode !== '2d';
  }

  private touch(): void {
    this.lastUserMs = performance.now();
  }

  setViewport(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  /** Unités de monde par pixel (exact en 2D, au niveau de la cible en 3D). */
  worldPerPixel(): number {
    if (!this.perspective) return this.viewHeight / this.height;
    return (2 * this.distance * Math.tan(CAMERA.fov / 2)) / this.height;
  }

  /** Secousse (étape 8) : décalage passager de la visée, en unités de monde (0 hors combat). */
  shakeX = 0;
  shakeY = 0;

  update(): void {
    const aspect = this.width / this.height;
    const tx = this.targetX + this.shakeX;
    const ty = this.targetY + this.shakeY;
    if (!this.perspective) {
      const halfH = this.viewHeight / 2;
      const halfW = halfH * aspect;
      this.eyeX = tx;
      this.eyeY = ty;
      this.eyeZ = 500;
      // Haut de l'écran = direction (-sin cap, cos cap) au sol.
      lookAt(this.view, tx, ty, 500, tx, ty, 0, -Math.sin(CAMERA.capVue), Math.cos(CAMERA.capVue), 0);
      ortho(this.proj, -halfW, halfW, -halfH, halfH, 1, 1000);
    } else {
      const cp = Math.cos(this.pitch);
      this.eyeX = tx + this.distance * cp * Math.sin(this.yaw);
      this.eyeY = ty - this.distance * cp * Math.cos(this.yaw);
      this.eyeZ = this.distance * Math.sin(this.pitch);
      lookAt(this.view, this.eyeX, this.eyeY, this.eyeZ, tx, ty, 0, 0, 0, 1);
      const near = Math.max(0.1, this.distance * 0.01);
      perspective(this.proj, CAMERA.fov, aspect, near, this.distance * 20 + 500);
    }
    multiply(this.viewProj, this.proj, this.view);
    invert(this.invViewProj, this.viewProj);
  }

  /**
   * Point du sol (z = 0) sous le pixel (px, py). Écrit dans out[0], out[1].
   * Renvoie false si le rayon ne touche pas le sol (vers le ciel).
   */
  screenToGround(px: number, py: number, out: Float64Array): boolean {
    const nx = (px / this.width) * 2 - 1;
    const ny = 1 - (py / this.height) * 2;
    const m = this.invViewProj;
    // Points proche (z = -1) et lointain (z = 1) en coordonnées monde.
    let w0 = m[3]! * nx + m[7]! * ny - m[11]! + m[15]!;
    const x0 = (m[0]! * nx + m[4]! * ny - m[8]! + m[12]!) / w0;
    const y0 = (m[1]! * nx + m[5]! * ny - m[9]! + m[13]!) / w0;
    const z0 = (m[2]! * nx + m[6]! * ny - m[10]! + m[14]!) / w0;
    w0 = m[3]! * nx + m[7]! * ny + m[11]! + m[15]!;
    const x1 = (m[0]! * nx + m[4]! * ny + m[8]! + m[12]!) / w0;
    const y1 = (m[1]! * nx + m[5]! * ny + m[9]! + m[13]!) / w0;
    const z1 = (m[2]! * nx + m[6]! * ny + m[10]! + m[14]!) / w0;
    const dz = z1 - z0;
    if (Math.abs(dz) < 1e-9) return false;
    const t = -z0 / dz;
    if (t < 0) return false;
    out[0] = x0 + (x1 - x0) * t;
    out[1] = y0 + (y1 - y0) * t;
    return true;
  }

  private readonly tmpA = new Float64Array(2);
  private readonly tmpB = new Float64Array(2);

  /** Fait glisser la vue pour que le sol sous (ax, ay) se retrouve sous (bx, by). */
  dragGround(ax: number, ay: number, bx: number, by: number): void {
    this.touch();
    this.update();
    if (!this.screenToGround(ax, ay, this.tmpA) || !this.screenToGround(bx, by, this.tmpB)) return;
    let dx = this.tmpA[0]! - this.tmpB[0]!;
    let dy = this.tmpA[1]! - this.tmpB[1]!;
    // Limite en vue rasante (rayons presque parallèles au sol).
    const maxStep = this.worldPerPixel() * 200;
    const len = Math.hypot(dx, dy);
    if (len > maxStep) {
      dx *= maxStep / len;
      dy *= maxStep / len;
    }
    this.targetX += dx;
    this.targetY += dy;
  }

  /** Déplacement en pixels d'écran (clavier). */
  panPixels(dxPx: number, dyPx: number): void {
    this.touch();
    const wpp = this.worldPerPixel();
    const yaw = this.perspective ? this.yaw : CAMERA.capVue;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const wx = dxPx * wpp;
    const wy = -dyPx * wpp;
    this.targetX += c * wx - s * wy;
    this.targetY += s * wx + c * wy;
  }

  /** Zoom de `factor` (> 1 = rapprocher) en gardant fixe le point sous (px, py). */
  zoomAt(factor: number, px: number, py: number): void {
    this.touch();
    this.update();
    const hadPoint = this.screenToGround(px, py, this.tmpA);
    if (!this.perspective) {
      this.viewHeight = clamp(this.viewHeight / factor, CAMERA.zoom2dMin, CAMERA.zoom2dMax);
    } else {
      this.distance = clamp(this.distance / factor, CAMERA.dist3dMin, CAMERA.dist3dMax);
    }
    this.update();
    if (hadPoint && this.screenToGround(px, py, this.tmpB)) {
      this.targetX += this.tmpA[0]! - this.tmpB[0]!;
      this.targetY += this.tmpA[1]! - this.tmpB[1]!;
    }
  }

  rotate(dYaw: number, dPitch: number): void {
    if (!this.perspective) return;
    this.touch();
    this.yaw += dYaw;
    this.pitch = clamp(this.pitch + dPitch, CAMERA.pitchMin, CAMERA.pitchMax);
  }

  /** Cadre tout le rectangle donné. */
  frame(minX: number, minY: number, maxX: number, maxY: number): void {
    this.targetX = (minX + maxX) / 2;
    this.targetY = (minY + maxY) / 2;
    const aspect = this.width / this.height;
    const [w, h] = screenExtent(maxX - minX, maxY - minY);
    const needH = Math.max(h, w / aspect) * 1.08;
    this.viewHeight = clamp(needH, CAMERA.zoom2dMin, CAMERA.zoom2dMax);
    this.distance = clamp((needH * 0.62) / Math.tan(CAMERA.fov / 2), CAMERA.dist3dMin, CAMERA.dist3dMax);
    this.yaw = CAMERA.capVue;
    this.pitch = CAMERA.pitchStart;
  }

  /**
   * Cadre le rectangle dans la partie de l'écran laissée libre par l'interface :
   * `insets` = marges en pixels du canevas (gauche, haut, droite, bas).
   */
  frameInside(minX: number, minY: number, maxX: number, maxY: number, insets: readonly [number, number, number, number]): void {
    const [l, t, r, b] = insets;
    const availW = Math.max(1, this.width - l - r);
    const availH = Math.max(1, this.height - t - b);
    const [w, h] = screenExtent(maxX - minX, maxY - minY);
    const needH = Math.max(h / availH, w / availW) * this.height * 1.04;
    this.viewHeight = clamp(needH, CAMERA.zoom2dMin, CAMERA.zoom2dMax);
    // En perspective, le champ incliné paraît plus petit : on se rapproche un peu plus qu'en 2D.
    this.distance = clamp((needH * 0.5) / Math.tan(CAMERA.fov / 2), CAMERA.dist3dMin, CAMERA.dist3dMax);
    this.yaw = CAMERA.capVue;
    this.pitch = CAMERA.pitchStart;
    // Décale la cible pour que le rectangle soit centré dans la partie libre (exact en 2D).
    // Droite de l'écran au sol = (cos cap, sin cap) ; haut = (-sin cap, cos cap).
    const wpp = this.viewHeight / this.height;
    const right = -((l - r) / 2) * wpp;
    const up = ((t - b) / 2) * wpp;
    const c = Math.cos(CAMERA.capVue);
    const s = Math.sin(CAMERA.capVue);
    this.targetX = (minX + maxX) / 2 + c * right - s * up;
    this.targetY = (minY + maxY) / 2 + s * right + c * up;
  }

  /** Change de mode en gardant à peu près la même zone visible. */
  setMode(mode: CameraMode): void {
    if (mode === this.mode) return;
    const wasPerspective = this.perspective;
    if (mode !== '2d' && !wasPerspective) {
      this.distance = clamp((this.viewHeight * 0.62) / Math.tan(CAMERA.fov / 2), CAMERA.dist3dMin, CAMERA.dist3dMax);
    } else if (mode === '2d' && wasPerspective) {
      this.viewHeight = clamp((this.distance * Math.tan(CAMERA.fov / 2)) / 0.62, CAMERA.zoom2dMin, CAMERA.zoom2dMax);
    }
    if (mode === '3d' && this.mode === 'survol') this.pitch = CAMERA.pitchStart;
    if (mode === 'survol') this.lastUserMs = -Infinity;
    this.mode = mode;
  }

  /**
   * SURVOL : fait tourner la caméra autour de l'action (cx, cy) et recule pour voir une zone de
   * taille `extent`. Sans effet hors SURVOL ou pendant la pause qui suit une action du joueur.
   */
  updateSurvol(dtS: number, nowMs: number, cx: number, cy: number, extent: number): void {
    if (this.mode !== 'survol' || nowMs - this.lastUserMs < CAMERA.survolReprise * 1000) return;
    const k = 1 - Math.exp(-CAMERA.survolSuivi * dtS);
    this.yaw += CAMERA.survolVitesse * dtS;
    this.targetX += (cx - this.targetX) * k;
    this.targetY += (cy - this.targetY) * k;
    const want = clamp((extent * CAMERA.survolRecul) / Math.tan(CAMERA.fov / 2), CAMERA.dist3dMin, CAMERA.dist3dMax);
    this.distance += (want - this.distance) * k;
    this.pitch += (CAMERA.survolInclinaison - this.pitch) * k;
  }
}

/** Largeur et hauteur à l'écran d'un rectangle du monde (w le long de x, h le long de y). */
function screenExtent(w: number, h: number): [number, number] {
  const c = Math.abs(Math.cos(CAMERA.capVue));
  const s = Math.abs(Math.sin(CAMERA.capVue));
  return [w * c + h * s, w * s + h * c];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
