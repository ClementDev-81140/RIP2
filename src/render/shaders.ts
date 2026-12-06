// Shaders GLSL ES 3.0 (WebGL2).

export const UNIT_VS = `#version 300 es
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in float a_edge;
layout(location = 3) in vec4 i_pos;   // prevX, prevY, x, y
layout(location = 4) in vec2 i_misc;  // orientation, drapeaux (équipe + 2 × Roi)
uniform mat4 u_viewProj;
uniform float u_alpha;
uniform float u_radius;
uniform float u_minRadius;
uniform float u_height;
uniform vec3 u_teamColor[2];
uniform float u_kingScale;
uniform float u_kingWhiten;
out vec3 v_color;
out vec3 v_normal;
out float v_edge;
void main() {
  vec2 p = mix(i_pos.xy, i_pos.zw, u_alpha);
  float c = cos(i_misc.x);
  float s = sin(i_misc.x);
  float king = step(1.5, i_misc.y);
  float team = mod(i_misc.y, 2.0);
  vec2 l = a_pos.xy * max(u_radius, u_minRadius) * mix(1.0, u_kingScale, king);
  vec3 world = vec3(p + vec2(c * l.x - s * l.y, s * l.x + c * l.y), a_pos.z * u_height);
  v_normal = vec3(c * a_normal.x - s * a_normal.y, s * a_normal.x + c * a_normal.y, a_normal.z);
  v_color = team < 0.5 ? u_teamColor[0] : u_teamColor[1];
  v_color = mix(v_color, vec3(1.0), king * u_kingWhiten);
  v_edge = a_edge;
  world.z *= mix(1.0, u_kingScale, king);
  gl_Position = u_viewProj * vec4(world, 1.0);
}
`;

export const UNIT_FS = `#version 300 es
precision mediump float;
in vec3 v_color;
in vec3 v_normal;
in float v_edge;
uniform vec3 u_lightDir;
out vec4 o_color;
void main() {
  vec3 col;
  if (v_edge > 1.5) {
    // Flancs (vue 3D) : ombrage simple.
    float d = max(dot(normalize(v_normal), u_lightDir), 0.0);
    col = v_color * (0.22 + 0.5 * d);
  } else {
    // Dessus : cœur plus sombre, contour lumineux pour lire la forme.
    float rim = smoothstep(0.66, 0.93, v_edge);
    col = mix(v_color * 0.5, min(v_color * 1.2 + 0.08, vec3(1.0)), rim);
  }
  o_color = vec4(col, 1.0);
}
`;

export const GROUND_VS = `#version 300 es
layout(location = 0) in vec2 a_pos;
uniform mat4 u_viewProj;
uniform vec4 u_area; // minX, minY, maxX, maxY de la zone dessinée
out vec2 v_world;
void main() {
  v_world = mix(u_area.xy, u_area.zw, a_pos);
  gl_Position = u_viewProj * vec4(v_world, 0.0, 1.0);
}
`;

export const GROUND_FS = `#version 300 es
precision highp float;
in vec2 v_world;
uniform vec4 u_bounds; // champ de bataille
uniform vec3 u_bg;
uniform vec3 u_ground;
uniform vec3 u_minor;
uniform vec3 u_major;
uniform vec3 u_border;
uniform vec3 u_team0;
uniform vec3 u_team1;
uniform float u_zoneTint;
uniform vec4 u_zone0;      // zone de déploiement magenta (minX, minY, maxX, maxY)
uniform vec4 u_zone1;      // zone cyan
uniform float u_zoneMode;  // 0 = dégradé gauche/droite, 1 = rectangles
uniform float u_zoneStrength;
uniform float u_zoneFill;
uniform float u_zoneBorder;
out vec4 o_color;

// Rectangle de zone : renvoie (remplissage, bordure) en 0-1.
vec2 zone(vec2 p, vec4 r, float w) {
  float d = min(min(p.x - r.x, r.z - p.x), min(p.y - r.y, r.w - p.y));
  float fill = step(0.0, d);
  float border = 1.0 - smoothstep(0.0, w, abs(d));
  return vec2(fill, border);
}

float gridLine(vec2 p, float spacing) {
  vec2 q = p / spacing;
  vec2 w = fwidth(q);
  vec2 g = abs(fract(q - 0.5) - 0.5) / max(w, vec2(1e-5));
  float line = 1.0 - min(min(g.x, g.y), 1.0);
  // Estompe la grille quand elle devient plus fine qu'un pixel (évite le moiré).
  float fade = 1.0 - smoothstep(0.2, 0.6, max(w.x, w.y));
  return line * fade;
}

void main() {
  vec2 p = v_world;
  bool inside = p.x >= u_bounds.x && p.x <= u_bounds.z && p.y >= u_bounds.y && p.y <= u_bounds.w;
  vec3 col = inside ? u_ground : u_bg;
  if (inside) {
    if (u_zoneMode < 0.5) {
      // Zones de déploiement à peine teintées : magenta à gauche, cyan à droite.
      float halfW = (u_bounds.z - u_bounds.x) * 0.5;
      float cx = (u_bounds.x + u_bounds.z) * 0.5;
      float t = clamp((p.x - cx) / halfW, -1.0, 1.0);
      col += u_team0 * u_zoneTint * smoothstep(0.1, 0.6, -t);
      col += u_team1 * u_zoneTint * smoothstep(0.1, 0.6, t);
    }
    col = mix(col, u_minor, gridLine(p, 5.0));
    col = mix(col, u_major, gridLine(p, 25.0));
    if (u_zoneMode > 0.5) {
      // Zones de déploiement en rectangles : fond teinté et bordure fine (1,5 pixel).
      float w = max(fwidth(p).x, fwidth(p).y) * 1.5;
      vec2 z0 = zone(p, u_zone0, w);
      vec2 z1 = zone(p, u_zone1, w);
      col += u_team0 * u_zoneFill * u_zoneStrength * z0.x;
      col += u_team1 * u_zoneFill * u_zoneStrength * z1.x;
      col = mix(col, u_team0, u_zoneBorder * u_zoneStrength * z0.y);
      col = mix(col, u_team1, u_zoneBorder * u_zoneStrength * z1.y);
    }
  }
  // Bordure du champ.
  vec2 d = min(abs(p - u_bounds.xy), abs(p - u_bounds.zw));
  vec2 w = fwidth(p) * 1.5;
  float edge = 0.0;
  if (p.y >= u_bounds.y - w.y && p.y <= u_bounds.w + w.y) edge = max(edge, 1.0 - smoothstep(0.0, w.x, d.x));
  if (p.x >= u_bounds.x - w.x && p.x <= u_bounds.z + w.x) edge = max(edge, 1.0 - smoothstep(0.0, w.y, d.y));
  col = mix(col, u_border, edge);
  o_color = vec4(col, 1.0);
}
`;
