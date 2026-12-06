import { pixelScale } from './scale.ts';
import { EFFECT_COLORS, SCENE_COLORS, TEAM_COLORS, hexToRgb01 } from '../data/colors.ts';
import { ROI } from '../data/combat.ts';
import type { Zone } from '../data/prep.ts';
import { CAMERA } from '../data/settings.ts';
import { KIND_COUNT, UNITS } from '../data/units.ts';
import { H_COUNT, H_KIND_COUNTS, HEADER_FLOATS, INSTANCE_BYTES, INSTANCE_FLOATS } from '../sim/protocol.ts';
import type { Camera } from './camera.ts';
import { Effects } from './effects.ts';
import { GROUND_FS, GROUND_VS, UNIT_FS, UNIT_VS } from './shaders.ts';
import { VERTEX_FLOATS, buildShapeMesh } from './shapes.ts';
import { WallRenderer } from './walls.ts';
import type { WallCell } from '../sim/walls.ts';

interface KindDraw {
  vao: WebGLVertexArrayObject;
  capCount: number;
  fullCount: number;
  radius: number;
  height: number;
}

function compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('Création de shader impossible');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(`Shader invalide : ${gl.getShaderInfoLog(s) ?? ''}`);
  }
  return s;
}

function program(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const p = gl.createProgram();
  if (!p) throw new Error('Création de programme impossible');
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(`Programme invalide : ${gl.getProgramInfoLog(p) ?? ''}`);
  }
  return p;
}

function uniform(gl: WebGL2RenderingContext, p: WebGLProgram, name: string): WebGLUniformLocation | null {
  return gl.getUniformLocation(p, name);
}

/**
 * Rendu WebGL2 instancié : un appel de dessin par forme (8 au total), quel que soit
 * le nombre d'unités. Les instances arrivent groupées par forme depuis le worker ;
 * l'absence de baseInstance en WebGL2 est compensée en décalant les pointeurs d'attributs.
 */
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  readonly gpuName: string;
  private readonly unitProg: WebGLProgram;
  private readonly groundProg: WebGLProgram;
  private readonly kinds: KindDraw[] = [];
  private readonly instanceBuffer: WebGLBuffer;
  private instanceCapacityBytes = 0;
  private readonly groundVao: WebGLVertexArrayObject;
  private readonly kindCounts = new Int32Array(KIND_COUNT);
  private instanceCount = 0;
  private readonly bounds = new Float32Array([-100, -100, 100, 100]);
  private readonly clearColor = hexToRgb01(SCENE_COLORS.background);
  /** Projectiles, éclats et halos du Roi. */
  readonly effects: Effects;
  /** Murs et portes (villes). */
  readonly walls: WallRenderer;
  /** Nombre d'appels de dessin lors de la dernière image. */
  drawCalls = 0;

  // Emplacements des uniformes.
  private readonly uViewProj: WebGLUniformLocation | null;
  private readonly uAlpha: WebGLUniformLocation | null;
  private readonly uRadius: WebGLUniformLocation | null;
  private readonly uMinRadius: WebGLUniformLocation | null;
  private readonly uHeight: WebGLUniformLocation | null;
  private readonly uLightDir: WebGLUniformLocation | null;
  private readonly gViewProj: WebGLUniformLocation | null;
  private readonly gArea: WebGLUniformLocation | null;
  private readonly gBounds: WebGLUniformLocation | null;
  private readonly gZone0: WebGLUniformLocation | null;
  private readonly gZone1: WebGLUniformLocation | null;
  private readonly gZoneMode: WebGLUniformLocation | null;
  private readonly gZoneStrength: WebGLUniformLocation | null;
  /** Zones de déploiement en rectangles (null = dégradé gauche/droite des étapes 1-2). */
  private zones: { z0: Float32Array; z1: Float32Array; strength: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error('WebGL2 indisponible');
    this.gl = gl;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpuName = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

    this.unitProg = program(gl, UNIT_VS, UNIT_FS);
    this.groundProg = program(gl, GROUND_VS, GROUND_FS);
    this.uViewProj = uniform(gl, this.unitProg, 'u_viewProj');
    this.uAlpha = uniform(gl, this.unitProg, 'u_alpha');
    this.uRadius = uniform(gl, this.unitProg, 'u_radius');
    this.uMinRadius = uniform(gl, this.unitProg, 'u_minRadius');
    this.uHeight = uniform(gl, this.unitProg, 'u_height');
    this.uLightDir = uniform(gl, this.unitProg, 'u_lightDir');
    this.gViewProj = uniform(gl, this.groundProg, 'u_viewProj');
    this.gArea = uniform(gl, this.groundProg, 'u_area');
    this.gBounds = uniform(gl, this.groundProg, 'u_bounds');
    this.gZone0 = uniform(gl, this.groundProg, 'u_zone0');
    this.gZone1 = uniform(gl, this.groundProg, 'u_zone1');
    this.gZoneMode = uniform(gl, this.groundProg, 'u_zoneMode');
    this.gZoneStrength = uniform(gl, this.groundProg, 'u_zoneStrength');

    // Uniformes constants.
    gl.useProgram(this.unitProg);
    const c0 = hexToRgb01(TEAM_COLORS[0]);
    const c1 = hexToRgb01(TEAM_COLORS[1]);
    gl.uniform3fv(uniform(gl, this.unitProg, 'u_teamColor'), new Float32Array([...c0, ...c1]));
    gl.uniform1f(uniform(gl, this.unitProg, 'u_kingScale'), ROI.rayon / UNITS[0]!.rayon);
    gl.uniform1f(uniform(gl, this.unitProg, 'u_kingWhiten'), EFFECT_COLORS.kingWhiten);
    const l = [-0.35, -0.55, 0.76];
    const ll = Math.hypot(l[0]!, l[1]!, l[2]!);
    gl.uniform3f(this.uLightDir, l[0]! / ll, l[1]! / ll, l[2]! / ll);
    gl.useProgram(this.groundProg);
    gl.uniform3fv(uniform(gl, this.groundProg, 'u_bg'), hexToRgb01(SCENE_COLORS.background));
    gl.uniform3fv(uniform(gl, this.groundProg, 'u_ground'), hexToRgb01(SCENE_COLORS.ground));
    gl.uniform3fv(uniform(gl, this.groundProg, 'u_minor'), hexToRgb01(SCENE_COLORS.gridMinor));
    gl.uniform3fv(uniform(gl, this.groundProg, 'u_major'), hexToRgb01(SCENE_COLORS.gridMajor));
    gl.uniform3fv(uniform(gl, this.groundProg, 'u_border'), hexToRgb01(SCENE_COLORS.border));
    gl.uniform3fv(uniform(gl, this.groundProg, 'u_team0'), c0);
    gl.uniform3fv(uniform(gl, this.groundProg, 'u_team1'), c1);
    gl.uniform1f(uniform(gl, this.groundProg, 'u_zoneTint'), SCENE_COLORS.zoneTint);
    gl.uniform1f(uniform(gl, this.groundProg, 'u_zoneFill'), SCENE_COLORS.zoneFill);
    gl.uniform1f(uniform(gl, this.groundProg, 'u_zoneBorder'), SCENE_COLORS.zoneBorder);

    const ib = gl.createBuffer();
    if (!ib) throw new Error('Tampon impossible');
    this.instanceBuffer = ib;

    // Une VAO par forme : géométrie propre + attributs d'instance (pointeurs fixés au dessin).
    for (let k = 0; k < KIND_COUNT; k++) {
      const def = UNITS[k]!;
      const mesh = buildShapeMesh(def.id);
      const vao = gl.createVertexArray();
      if (!vao) throw new Error('VAO impossible');
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
      const stride = VERTEX_FLOATS * 4;
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 24);
      const eb = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribDivisor(3, 1);
      gl.enableVertexAttribArray(4);
      gl.vertexAttribDivisor(4, 1);
      this.kinds.push({
        vao,
        capCount: mesh.capIndexCount,
        fullCount: mesh.indices.length,
        radius: def.rayon,
        height: def.hauteur,
      });
    }
    gl.bindVertexArray(null);

    // Sol : un quadrilatère.
    const gvao = gl.createVertexArray();
    if (!gvao) throw new Error('VAO impossible');
    this.groundVao = gvao;
    gl.bindVertexArray(gvao);
    const gb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    gl.bindVertexArray(null);
    this.effects = new Effects(gl);
    this.walls = new WallRenderer(gl, [l[0]! / ll, l[1]! / ll, l[2]! / ll]);
  }

  /** Plan des murs de la bataille affichée (liste vide : aucun mur). */
  setWalls(cells: readonly WallCell[], owner = 1): void {
    this.walls.setLayout(cells, owner);
  }

  setBounds(minX: number, minY: number, maxX: number, maxY: number): void {
    this.bounds[0] = minX;
    this.bounds[1] = minY;
    this.bounds[2] = maxX;
    this.bounds[3] = maxY;
  }

  /** Zones de déploiement dessinées au sol (rectangles), ou null pour le dégradé simple. */
  setZones(z0: Zone | null, z1: Zone | null, strength = 1): void {
    if (!z0 || !z1) {
      this.zones = null;
      return;
    }
    const v = (z: Zone): Float32Array => new Float32Array([z.minX, z.minY, z.maxX, z.maxY]);
    this.zones = { z0: v(z0), z1: v(z1), strength };
  }

  /** Envoie un instantané du worker au GPU (le tampon peut être rendu au worker ensuite). */
  upload(snapshot: Float32Array): void {
    const gl = this.gl;
    const count = snapshot[H_COUNT]! | 0;
    for (let k = 0; k < KIND_COUNT; k++) this.kindCounts[k] = snapshot[H_KIND_COUNTS + k]! | 0;
    this.instanceCount = count;
    const bytes = count * INSTANCE_BYTES;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
    if (bytes > this.instanceCapacityBytes) {
      gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
      this.instanceCapacityBytes = bytes;
    }
    if (count > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, snapshot, HEADER_FLOATS, count * INSTANCE_FLOATS);
    this.effects.ingest(snapshot);
    this.walls.ingest(snapshot);
  }

  /** Ajuste la taille du canevas à l'affichage (plafonné à 2x la densité de pixels). */
  resize(canvas: HTMLCanvasElement, camera: Camera): void {
    const dpr = pixelScale();
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    camera.setViewport(w, h);
  }

  render(camera: Camera, alpha: number): void {
    const gl = this.gl;
    camera.update();
    gl.viewport(0, 0, camera.width, camera.height);
    const bg = this.clearColor;
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawCalls = 0;

    // Sol (sans profondeur).
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.useProgram(this.groundProg);
    gl.uniformMatrix4fv(this.gViewProj, false, camera.viewProj);
    const b = this.bounds;
    const pad = Math.max(b[2]! - b[0]!, b[3]! - b[1]!) * 3;
    gl.uniform4f(this.gArea, b[0]! - pad, b[1]! - pad, b[2]! + pad, b[3]! + pad);
    gl.uniform4fv(this.gBounds, b);
    const z = this.zones;
    gl.uniform1f(this.gZoneMode, z ? 1 : 0);
    if (z) {
      gl.uniform4fv(this.gZone0, z.z0);
      gl.uniform4fv(this.gZone1, z.z1);
      gl.uniform1f(this.gZoneStrength, z.strength);
    }
    gl.bindVertexArray(this.groundVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.drawCalls++;
    this.effects.prepare(alpha);
    this.drawCalls += this.effects.renderGround(camera);
    this.drawCalls += this.walls.render(camera);

    // Unités.
    if (this.instanceCount > 0) {
      const is3d = camera.perspective;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.useProgram(this.unitProg);
      gl.uniformMatrix4fv(this.uViewProj, false, camera.viewProj);
      gl.uniform1f(this.uAlpha, alpha);
      gl.uniform1f(this.uMinRadius, is3d ? 0 : CAMERA.minPixelRadius * camera.worldPerPixel());
      let base = 0;
      for (let k = 0; k < KIND_COUNT; k++) {
        const n = this.kindCounts[k]!;
        if (n === 0) continue;
        const kd = this.kinds[k]!;
        gl.bindVertexArray(kd.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuffer);
        const off = base * INSTANCE_BYTES;
        gl.vertexAttribPointer(3, 4, gl.FLOAT, false, INSTANCE_BYTES, off);
        gl.vertexAttribPointer(4, 2, gl.FLOAT, false, INSTANCE_BYTES, off + 16);
        gl.uniform1f(this.uRadius, kd.radius);
        gl.uniform1f(this.uHeight, is3d ? kd.height : 0.01);
        // En 2D, seul le dessus est visible : on saute les flancs.
        gl.drawElementsInstanced(gl.TRIANGLES, is3d ? kd.fullCount : kd.capCount, gl.UNSIGNED_SHORT, 0, n);
        this.drawCalls++;
        base += n;
      }
      gl.bindVertexArray(null);
    }
    this.drawCalls += this.effects.render(camera, alpha);
  }
}
