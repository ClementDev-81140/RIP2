import { CAMERA } from '../data/settings.ts';
import { invert, lookAt, mat4, multiply, ortho, perspective } from './math.ts';

export type CameraMode = '2d' | '3d';

/**
 * Caméras du champ de bataille (repère : x à droite, y vers le haut de la carte, z vertical).
 * - 2D : vue de dessus orthographique.
 * - 3D : perspective en orbite autour d'un point du sol.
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
  yaw = 0;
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

  setViewport(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  /** Unités de monde par pixel (exact en 2D, au niveau de la cible en 3D). */
  worldPerPixel(): number {
    if (this.mode === '2d') return this.viewHeight / this.height;
    return (2 * this.distance * Math.tan(CAMERA.fov / 2)) / this.height;
  }

  update(): void {
    const aspect = this.width / this.height;
    if (this.mode === '2d') {
      const halfH = this.viewHeight / 2;
      const halfW = halfH * aspect;
      this.eyeX = this.targetX;
      this.eyeY = this.targetY;
      this.eyeZ = 500;
      lookAt(this.view, this.targetX, this.targetY, 500, this.targetX, this.targetY, 0, 0, 1, 0);
      ortho(this.proj, -halfW, halfW, -halfH, halfH, 1, 1000);
    } else {
      const cp = Math.cos(this.pitch);
      this.eyeX = this.targetX + this.distance * cp * Math.sin(this.yaw);
      this.eyeY = this.targetY - this.distance * cp * Math.cos(this.yaw);
      this.eyeZ = this.distance * Math.sin(this.pitch);
      lookAt(this.view, this.eyeX, this.eyeY, this.eyeZ, this.targetX, this.targetY, 0, 0, 0, 1);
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
    const wpp = this.worldPerPixel();
    const c = this.mode === '3d' ? Math.cos(this.yaw) : 1;
    const s = this.mode === '3d' ? Math.sin(this.yaw) : 0;
    const wx = dxPx * wpp;
    const wy = -dyPx * wpp;
    this.targetX += c * wx - s * wy;
    this.targetY += s * wx + c * wy;
  }

  /** Zoom de `factor` (> 1 = rapprocher) en gardant fixe le point sous (px, py). */
  zoomAt(factor: number, px: number, py: number): void {
    this.update();
    const hadPoint = this.screenToGround(px, py, this.tmpA);
    if (this.mode === '2d') {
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
    if (this.mode !== '3d') return;
    this.yaw += dYaw;
    this.pitch = clamp(this.pitch + dPitch, CAMERA.pitchMin, CAMERA.pitchMax);
  }

  /** Cadre tout le rectangle donné. */
  frame(minX: number, minY: number, maxX: number, maxY: number): void {
    this.targetX = (minX + maxX) / 2;
    this.targetY = (minY + maxY) / 2;
    const aspect = this.width / this.height;
    const w = maxX - minX;
    const h = maxY - minY;
    const needH = Math.max(h, w / aspect) * 1.08;
    this.viewHeight = clamp(needH, CAMERA.zoom2dMin, CAMERA.zoom2dMax);
    this.distance = clamp((needH * 0.62) / Math.tan(CAMERA.fov / 2), CAMERA.dist3dMin, CAMERA.dist3dMax);
    this.yaw = 0;
    this.pitch = CAMERA.pitchStart;
  }

  /** Change de mode en gardant à peu près la même zone visible. */
  setMode(mode: CameraMode): void {
    if (mode === this.mode) return;
    if (mode === '3d') {
      this.distance = clamp((this.viewHeight * 0.62) / Math.tan(CAMERA.fov / 2), CAMERA.dist3dMin, CAMERA.dist3dMax);
    } else {
      this.viewHeight = clamp((this.distance * Math.tan(CAMERA.fov / 2)) / 0.62, CAMERA.zoom2dMin, CAMERA.zoom2dMax);
    }
    this.mode = mode;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
