// Effets du combat : projectiles (instanciés depuis l'instantané, sans travail CPU par projectile),
// éclats de mort et ondes d'explosion (petit système de particules à capacité fixe), halo du Roi.
import { EFFECT_COLORS, TEAM_COLORS, hexToRgb01 } from '../data/colors.ts';
import { ROI } from '../data/combat.ts';
import { EFFECTS } from '../data/settings.ts';
import { SECOUSSES } from '../data/options.ts';
import { scaledCount } from '../progress/options.ts';
import { UNITS } from '../data/units.ts';
import { EVENT_FLOATS, EV_EXPLOSION, EV_POUVOIR, EV_MORT } from '../sim/events.ts';
import {
  H_COUNT,
  H_EVENT_COUNT,
  H_EVENT_OFFSET,
  H_KIND_COUNTS,
  H_PROJ_COUNT,
  H_PROJ_OFFSET,
  HEADER_FLOATS,
  INSTANCE_FLOATS,
  PROJ_BYTES,
  PROJ_FLOATS,
} from '../sim/protocol.ts';
import type { Camera } from './camera.ts';

const PROJ_VS = `#version 300 es
layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec4 i_pos;   // prevX, prevY, x, y
layout(location = 2) in vec2 i_misc;  // hauteur, code (équipe + 2 × type)
uniform mat4 u_viewProj;
uniform float u_alpha;
uniform float u_is3d;
uniform float u_minSize;
uniform vec2 u_size[3];
uniform vec3 u_color[3]; // équipe 0, équipe 1, boulet
out vec3 v_color;
out vec2 v_uv;
flat out float v_round;
void main() {
  float team = mod(i_misc.y, 2.0);
  int type = int(floor(i_misc.y * 0.5 + 0.01));
  vec2 p = mix(i_pos.xy, i_pos.zw, u_alpha);
  vec2 d = i_pos.zw - i_pos.xy;
  float len = length(d);
  vec2 f = len > 1e-4 ? d / len : vec2(1.0, 0.0);
  vec2 s = max(u_size[type], vec2(u_minSize));
  vec2 side = vec2(-f.y, f.x);
  vec2 w = p + f * a_corner.x * s.x + side * a_corner.y * s.y;
  float z = u_is3d > 0.5 ? i_misc.x + 0.25 : 0.02;
  v_color = type == 1 ? u_color[2] : (team < 0.5 ? u_color[0] : u_color[1]);
  v_uv = a_corner;
  v_round = type == 1 ? 1.0 : 0.0;
  gl_Position = u_viewProj * vec4(w, z, 1.0);
}
`;

const PROJ_FS = `#version 300 es
precision mediump float;
in vec3 v_color;
in vec2 v_uv;
flat in float v_round;
out vec4 o_color;
void main() {
  // Boulet : disque ; flèche / carreau : losange effilé (pointe vers l'avant).
  if (v_round > 0.5) {
    if (length(v_uv) > 1.0) discard;
  } else if (abs(v_uv.y) > 1.0 - max(v_uv.x, 0.0) * 0.9) {
    discard;
  }
  o_color = vec4(v_color, 1.0);
}
`;

const PART_VS = `#version 300 es
layout(location = 0) in vec2 a_corner;
layout(location = 1) in vec4 i_a; // x, y, taille, opacité
layout(location = 2) in vec4 i_b; // r, g, b, forme (0 éclat, 1 anneau)
uniform mat4 u_viewProj;
uniform float u_is3d;
out vec4 v_color;
out vec2 v_uv;
flat out float v_shape;
void main() {
  vec2 w = i_a.xy + a_corner * i_a.z;
  v_color = vec4(i_b.rgb, i_a.w);
  v_uv = a_corner;
  v_shape = i_b.w;
  gl_Position = u_viewProj * vec4(w, u_is3d > 0.5 ? 0.06 : 0.015, 1.0);
}
`;

const PART_FS = `#version 300 es
precision mediump float;
in vec4 v_color;
in vec2 v_uv;
flat in float v_shape;
out vec4 o_color;
void main() {
  float r = length(v_uv);
  if (r > 1.0) discard;
  float a = v_color.a;
  if (v_shape > 0.5) {
    // Anneau : trait fin au bord, intérieur à peine teinté.
    float ring = smoothstep(0.9, 0.96, r) * (1.0 - smoothstep(0.985, 1.0, r));
    a *= 0.1 + 0.9 * ring;
  }
  o_color = vec4(v_color.rgb * a, a);
}
`;

/** Flottants par particule envoyés au GPU. */
const PART_FLOATS = 8;

function shader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('Création de shader impossible');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader invalide : ${gl.getShaderInfoLog(s) ?? ''}`);
  return s;
}

function link(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram();
  if (!p) throw new Error('Création de programme impossible');
  gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Programme invalide : ${gl.getProgramInfoLog(p) ?? ''}`);
  return p;
}

export class Effects {
  private readonly gl: WebGL2RenderingContext;
  private readonly projProg: WebGLProgram;
  private readonly partProg: WebGLProgram;
  private readonly projVao: WebGLVertexArrayObject;
  private readonly partVao: WebGLVertexArrayObject;
  private readonly projBuffer: WebGLBuffer;
  private readonly partBuffer: WebGLBuffer;
  private projCapacityBytes = 0;
  private projCount = 0;

  // Particules (structure de tableaux, capacité fixe, retrait par échange avec la dernière).
  private readonly cap = EFFECTS.particleCapacity;
  private count = 0;
  private readonly px = new Float32Array(this.cap);
  private readonly py = new Float32Array(this.cap);
  private readonly vx = new Float32Array(this.cap);
  private readonly vy = new Float32Array(this.cap);
  private readonly life = new Float32Array(this.cap);
  private readonly maxLife = new Float32Array(this.cap);
  private readonly size0 = new Float32Array(this.cap);
  private readonly size1 = new Float32Array(this.cap);
  private readonly alpha0 = new Float32Array(this.cap);
  /** Couleur : 0 = cyan, 1 = magenta, 2 = neutre (explosion). Forme : 0 éclat, 1 anneau. */
  private readonly color = new Uint8Array(this.cap);
  private readonly shape = new Uint8Array(this.cap);
  /** Données GPU : particules + 2 halos de Roi. */
  private readonly gpu = new Float32Array((this.cap + 2) * PART_FLOATS);
  private readonly palette: [number, number, number][];
  private readonly kingColor: [number, number, number][];

  // Rois : position précédente / actuelle (interpolée au rendu), 0 ou 1 par équipe.
  private readonly kings = new Float32Array(8);
  private readonly kingAlive = new Uint8Array(2);

  private readonly uProj: Record<string, WebGLUniformLocation | null>;
  private readonly uPart: Record<string, WebGLUniformLocation | null>;
  /** Éclats ignorés faute de place (diagnostic). */
  droppedParticles = 0;
  /** Option « Particules » : multiplicateur du nombre d'éclats (0 : aucun éclat, les ondes restent). */
  particleMult = 1;
  /** Secousse demandée depuis la dernière lecture (pixels), lue et remise à zéro par main.ts. */
  shakeImpulse = 0;
  /** Chutes de Roi vues depuis la dernière lecture (tests, diagnostic). */
  kingFalls = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.projProg = link(gl, PROJ_VS, PROJ_FS);
    this.partProg = link(gl, PART_VS, PART_FS);
    const u = (p: WebGLProgram, names: string[]): Record<string, WebGLUniformLocation | null> => {
      const out: Record<string, WebGLUniformLocation | null> = {};
      for (const n of names) out[n] = gl.getUniformLocation(p, n);
      return out;
    };
    this.uProj = u(this.projProg, ['u_viewProj', 'u_alpha', 'u_is3d', 'u_minSize', 'u_size', 'u_color']);
    this.uPart = u(this.partProg, ['u_viewProj', 'u_is3d']);

    const team = TEAM_COLORS.map(hexToRgb01);
    const whiten = (c: [number, number, number], t: number): [number, number, number] => [
      c[0] + (1 - c[0]) * t,
      c[1] + (1 - c[1]) * t,
      c[2] + (1 - c[2]) * t,
    ];
    const neutral = hexToRgb01(EFFECT_COLORS.explosion);
    this.palette = [team[0]!, team[1]!, neutral];
    this.kingColor = [whiten(team[0]!, EFFECT_COLORS.kingWhiten), whiten(team[1]!, EFFECT_COLORS.kingWhiten)];

    gl.useProgram(this.projProg);
    const pc = [...whiten(team[0]!, EFFECT_COLORS.projectileWhiten), ...whiten(team[1]!, EFFECT_COLORS.projectileWhiten), ...neutral];
    gl.uniform3fv(this.uProj.u_color!, new Float32Array(pc));
    const sizes = new Float32Array(6);
    for (let t = 0; t < 3; t++) {
      sizes[t * 2] = EFFECTS.projectileHalfLength[t]!;
      sizes[t * 2 + 1] = EFFECTS.projectileHalfWidth[t]!;
    }
    gl.uniform2fv(this.uProj.u_size!, sizes);

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const pb = gl.createBuffer();
    const qb = gl.createBuffer();
    const pv = gl.createVertexArray();
    const qv = gl.createVertexArray();
    if (!pb || !qb || !pv || !qv) throw new Error('Ressources WebGL indisponibles');
    this.projBuffer = pb;
    this.partBuffer = qb;
    this.projVao = pv;
    this.partVao = qv;

    gl.bindVertexArray(pv);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PROJ_BYTES, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, PROJ_BYTES, 16);
    gl.vertexAttribDivisor(2, 1);

    gl.bindVertexArray(qv);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, this.gpu.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PART_FLOATS * 4, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, PART_FLOATS * 4, 16);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
  }

  /** Vide les particules (nouvelle bataille). */
  clear(): void {
    this.count = 0;
    this.projCount = 0;
    this.kingAlive.fill(0);
  }

  get particleCount(): number {
    return this.count;
  }

  get projectileCount(): number {
    return this.projCount;
  }

  /** Lit un instantané : projectiles vers le GPU, événements vers les particules, position des Rois. */
  ingest(snap: Float32Array): void {
    const gl = this.gl;
    // Projectiles : copiés tels quels (le shader interpole et oriente).
    const n = snap[H_PROJ_COUNT]! | 0;
    this.projCount = n;
    if (n > 0) {
      const bytes = n * PROJ_BYTES;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.projBuffer);
      if (bytes > this.projCapacityBytes) {
        this.projCapacityBytes = Math.max(bytes, this.projCapacityBytes * 2);
        gl.bufferData(gl.ARRAY_BUFFER, this.projCapacityBytes, gl.DYNAMIC_DRAW);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, snap, snap[H_PROJ_OFFSET]! | 0, n * PROJ_FLOATS);
    }

    // Événements.
    const ev = snap[H_EVENT_COUNT]! | 0;
    const base = snap[H_EVENT_OFFSET]! | 0;
    for (let e = 0; e < ev; e++) {
      const o = base + e * EVENT_FLOATS;
      const x = snap[o + 1]!;
      const y = snap[o + 2]!;
      const team = snap[o + 3]! | 0;
      if (snap[o] === EV_MORT) {
        const kind = snap[o + 4]! | 0;
        const king = snap[o + 5]! > 0;
        const r = king ? ROI.rayon : (UNITS[kind]?.rayon ?? 0.5);
        const pieces = scaledCount(EFFECTS.deathFragments * (king ? EFFECTS.kingBurst : 1) * Math.max(1, Math.round(r / 0.45)), this.particleMult, Math.random());
        for (let k = 0; k < pieces; k++) this.fragment(x, y, team, r);
        if (king) {
          // Chute d'un Roi (étape 8) : double onde de la couleur de son armée et secousse.
          this.spawn(x, y, 0, 0, EFFECTS.roiLife, ROI.rayon, ROI.rayonAura * 1.6, 0.9, team, 1);
          this.spawn(x, y, 0, 0, EFFECTS.roiLife * 0.6, ROI.rayon, ROI.rayonAura * 0.8, 1, 2, 1);
          this.shakeImpulse += SECOUSSES.roi;
          this.kingFalls++;
        }
      } else if (snap[o] === EV_EXPLOSION) {
        const radius = snap[o + 4]!;
        this.spawn(x, y, 0, 0, EFFECTS.explosionLife, radius * 0.25, radius, 0.85, 2, 1);
        const n = scaledCount(EFFECTS.explosionFragments, this.particleMult, Math.random());
        for (let k = 0; k < n; k++) this.fragment(x, y, 2, radius * 0.25);
        this.shakeImpulse += SECOUSSES.explosion * Math.min(2, radius / 3);
      } else if (snap[o] === EV_POUVOIR) {
        // Pouvoir (Commandement) : onde de la couleur de l'équipe sur toute la zone touchée.
        const radius = snap[o + 4]!;
        this.spawn(x, y, 0, 0, EFFECTS.pouvoirLife, radius * 0.2, radius, 0.45, team, 1);
        const n = scaledCount(EFFECTS.pouvoirFragments, this.particleMult, Math.random());
        for (let k = 0; k < n; k++) this.fragment(x, y, team, radius * 0.12);
      }
    }

    // Rois : Cercles avec le drapeau Roi (bit 2 du dernier flottant), en tête des instances.
    this.kingAlive.fill(0);
    const circles = snap[H_KIND_COUNTS]! | 0; // le Cercle est la forme 0
    for (let i = 0; i < circles; i++) {
      const o = HEADER_FLOATS + i * INSTANCE_FLOATS;
      const flags = snap[o + 5]!;
      if (flags < 1.5) continue;
      const t = flags - 2 >= 0.5 ? 1 : 0;
      this.kings[t * 4] = snap[o]!;
      this.kings[t * 4 + 1] = snap[o + 1]!;
      this.kings[t * 4 + 2] = snap[o + 2]!;
      this.kings[t * 4 + 3] = snap[o + 3]!;
      this.kingAlive[t] = 1;
    }
  }

  /**
   * Salve de victoire (étape 8) : ondes et éclats montant de quelques unités de l'armée gagnante,
   * prises à intervalle régulier dans l'instantané. Rien en cas d'égalité.
   */
  victory(snap: Float32Array, team: number): number {
    const n = snap[H_COUNT]! | 0;
    if (n === 0) return 0;
    const stride = Math.max(1, Math.floor(n / (EFFECTS.victoireOndes * 3)));
    let made = 0;
    for (let i = 0; i < n && made < EFFECTS.victoireOndes; i += stride) {
      const o = HEADER_FLOATS + i * INSTANCE_FLOATS;
      if ((snap[o + 5]! | 0) % 2 !== team) continue;
      const x = snap[o + 2]!;
      const y = snap[o + 3]!;
      const delay = made / EFFECTS.victoireOndes;
      this.spawn(x, y, 0, 0, EFFECTS.victoireLife + delay, 0.3, 2.5 + 2 * delay, 0.7, team, 1);
      const k = scaledCount(EFFECTS.victoireEclats, this.particleMult, Math.random());
      for (let j = 0; j < k; j++) this.fragment(x, y, team, 0.9);
      made++;
    }
    return made;
  }

  private fragment(x: number, y: number, color: number, r: number): void {
    const a = Math.random() * Math.PI * 2;
    const [s0, s1] = EFFECTS.fragmentSpeed;
    const [l0, l1] = EFFECTS.fragmentLife;
    const sp = s0 + Math.random() * (s1 - s0);
    const size = r * EFFECTS.fragmentSize * (0.7 + Math.random() * 0.6);
    this.spawn(x, y, Math.cos(a) * sp, Math.sin(a) * sp, l0 + Math.random() * (l1 - l0), size, size * 0.3, 1, color, 0);
  }

  private spawn(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    s0: number,
    s1: number,
    alpha: number,
    color: number,
    shape: number,
  ): void {
    if (this.count >= this.cap) {
      this.droppedParticles++;
      return;
    }
    const p = this.count++;
    this.px[p] = x;
    this.py[p] = y;
    this.vx[p] = vx;
    this.vy[p] = vy;
    this.life[p] = life;
    this.maxLife[p] = life;
    this.size0[p] = s0;
    this.size1[p] = s1;
    this.alpha0[p] = alpha;
    this.color[p] = color;
    this.shape[p] = shape;
  }

  /** Avance les particules de dt secondes (0 en pause). */
  update(dt: number): void {
    if (dt <= 0) return;
    const drag = Math.max(0, 1 - EFFECTS.fragmentDrag * dt);
    let p = 0;
    while (p < this.count) {
      const l = this.life[p]! - dt;
      if (l <= 0) {
        // Retrait par échange avec la dernière particule.
        const last = --this.count;
        this.px[p] = this.px[last]!;
        this.py[p] = this.py[last]!;
        this.vx[p] = this.vx[last]!;
        this.vy[p] = this.vy[last]!;
        this.life[p] = this.life[last]!;
        this.maxLife[p] = this.maxLife[last]!;
        this.size0[p] = this.size0[last]!;
        this.size1[p] = this.size1[last]!;
        this.alpha0[p] = this.alpha0[last]!;
        this.color[p] = this.color[last]!;
        this.shape[p] = this.shape[last]!;
        continue;
      }
      this.life[p] = l;
      this.px[p] = this.px[p]! + this.vx[p]! * dt;
      this.py[p] = this.py[p]! + this.vy[p]! * dt;
      this.vx[p] = this.vx[p]! * drag;
      this.vy[p] = this.vy[p]! * drag;
      p++;
    }
  }

  private auraCount = 0;
  private partCount = 0;

  /** Remplit et envoie les données des particules et des halos (une fois par image, avant tout dessin). */
  prepare(alpha: number): void {
    const g = this.gpu;
    let m = 0;
    // Halos des Rois d'abord (dessinés au sol, sous les unités), puis les éclats.
    for (let k = 0; k < 2; k++) {
      if (!this.kingAlive[k]) continue;
      const o = m++ * PART_FLOATS;
      const c = this.kingColor[k]!;
      g[o] = this.kings[k * 4]! + (this.kings[k * 4 + 2]! - this.kings[k * 4]!) * alpha;
      g[o + 1] = this.kings[k * 4 + 1]! + (this.kings[k * 4 + 3]! - this.kings[k * 4 + 1]!) * alpha;
      g[o + 2] = ROI.rayonAura;
      g[o + 3] = EFFECT_COLORS.kingAuraAlpha;
      g[o + 4] = c[0];
      g[o + 5] = c[1];
      g[o + 6] = c[2];
      g[o + 7] = 1;
    }
    this.auraCount = m;
    for (let p = 0; p < this.count; p++) {
      const t = 1 - this.life[p]! / this.maxLife[p]!;
      const o = m++ * PART_FLOATS;
      const c = this.palette[this.color[p]!]!;
      g[o] = this.px[p]!;
      g[o + 1] = this.py[p]!;
      g[o + 2] = this.size0[p]! + (this.size1[p]! - this.size0[p]!) * t;
      g[o + 3] = this.alpha0[p]! * (1 - t * t);
      g[o + 4] = c[0];
      g[o + 5] = c[1];
      g[o + 6] = c[2];
      g[o + 7] = this.shape[p]!;
    }
    this.partCount = m - this.auraCount;
    if (m > 0) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, g, 0, m * PART_FLOATS);
    }
  }

  /** Halos des Rois : marquage au sol, dessiné après le sol et avant les unités. */
  renderGround(camera: Camera): number {
    if (this.auraCount === 0) return 0;
    this.drawParticles(camera, 0, this.auraCount, false);
    return 1;
  }

  private drawParticles(camera: Camera, first: number, n: number, depthTest: boolean): void {
    const gl = this.gl;
    gl.useProgram(this.partProg);
    gl.uniformMatrix4fv(this.uPart.u_viewProj!, false, camera.viewProj);
    gl.uniform1f(this.uPart.u_is3d!, camera.perspective ? 1 : 0);
    gl.bindVertexArray(this.partVao);
    // Pas de baseInstance en WebGL2 : on décale les pointeurs d'attributs.
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuffer);
    const off = first * PART_FLOATS * 4;
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, PART_FLOATS * 4, off);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, PART_FLOATS * 4, off + 16);
    if (depthTest) gl.enable(gl.DEPTH_TEST);
    else gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.disable(gl.BLEND);
    gl.depthMask(true); // sinon l'effacement de la profondeur à l'image suivante serait ignoré
    gl.bindVertexArray(null);
  }

  render(camera: Camera, alpha: number): number {
    const gl = this.gl;
    const is3d = camera.perspective ? 1 : 0;
    let calls = 0;

    if (this.projCount > 0) {
      gl.useProgram(this.projProg);
      gl.uniformMatrix4fv(this.uProj.u_viewProj!, false, camera.viewProj);
      gl.uniform1f(this.uProj.u_alpha!, alpha);
      gl.uniform1f(this.uProj.u_is3d!, is3d);
      gl.uniform1f(this.uProj.u_minSize!, is3d ? 0 : EFFECTS.projectileMinPixels * camera.worldPerPixel());
      gl.bindVertexArray(this.projVao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.projCount);
      calls++;
    }

    // Éclats et ondes (mélange prémultiplié, sans écriture de profondeur), après les unités.
    if (this.partCount > 0) {
      this.drawParticles(camera, this.auraCount, this.partCount, true);
      calls++;
    }
    gl.bindVertexArray(null);
    return calls;
  }
}
