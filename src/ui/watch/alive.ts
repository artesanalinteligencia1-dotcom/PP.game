// Paintings that move, by code: no video files. One small shader bends the still picture where a recipe says so
// (smoke climbs, a storm turns, a glove floats) and lights it (fire, stars, a dying lamp, a shadow that comes closer).

/** Everything in picture coordinates, 0..1 from the top left: centre x, y and radii x, y. */
type Spot = [x: number, y: number, rx: number, ry: number]
export type Mover =
  /** turns around its centre; faster inside. `speed` rad/s */
  | { do: 'swirl'; at: Spot; speed: number }
  /** runs in one direction without ever leaving. `vx`, `vy` pictures per second */
  | { do: 'flow'; at: Spot; vx: number; vy: number }
  /** weightless: up and down and a slow roll */
  | { do: 'float'; at: Spot; up: number; roll: number; period: number }
  /** a wave runs along it (a thread, water) */
  | { do: 'wave'; at: Spot; amp: number; freq: number; speed: number }
  /** tongues of fire, and their light */
  | { do: 'fire'; at: Spot; power: number }
  /** a light that breathes; with `broken`, it fails now and then */
  | { do: 'light'; at: Spot; power: number; broken?: number }
  /** a bright point that beats */
  | { do: 'pulse'; at: Spot; power: number; period: number }
  /** the dark enters from the right side of the spot and goes back */
  | { do: 'shade'; at: Spot; deep: number; period: number }
export interface Recipe {
  moves: Mover[]
  /** things in the air */
  air?: { vx: number; vy: number; size: number; amount: number; color: [number, number, number] }
  /** stars that twinkle above this height (0..1) */
  stars?: number
  /** slow camera: how far it pushes in, and where to */
  push?: number
  to?: [number, number]
}
const KIND = { swirl: 1, flow: 2, float: 3, wave: 4, fire: 5, light: 6, pulse: 7, shade: 8 } as const
const MAX = 6
const T = 7 // seconds of a cycle; two copies half a cycle apart hide the jump

const VERT = 'attribute vec2 p; varying vec2 v; void main() { v = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }'
const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D pic;
uniform vec2 size, cover, eye;
uniform float t, zoom, kick, stars, aspect;
uniform vec4 at[${MAX}];
uniform vec4 how[${MAX}];
uniform vec4 air;
uniform vec3 airColor;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// soft spot: 1 in the middle, 0 at the edge
float spot(vec2 u, vec4 a, float core) { return 1.0 - smoothstep(core, 1.0, length((u - a.xy) / a.zw)); }
float specks(vec2 u, float s, float seed) {
  vec2 q = (u * vec2(aspect, 1.0) - air.xy * vec2(aspect, 1.0) * t) * s;
  q.x += sin(q.y * 0.7 + t * 0.6 + seed) * 0.35;
  vec2 c = floor(q);
  float h = hash(c + seed);
  vec2 o = vec2(hash(c + seed + 3.1), hash(c + seed + 7.7)) * 0.6 + 0.2;
  float r = 0.05 + 0.1 * fract(h * 17.0);
  return step(1.0 - air.w, h) * (1.0 - smoothstep(r * 0.55, r, length(fract(q) - o)));
}
void main() {
  vec2 u = (vec2(v.x, 1.0 - v.y) - 0.5) * cover / (zoom * (1.0 + kick * 0.018)) + eye;
  u += kick * 0.004 * vec2(sin(t * 91.0), cos(t * 77.0));
  vec2 bend = vec2(0.0);
  vec2 da = vec2(0.0), db = vec2(0.0);
  float fa = fract(t / ${T}.0), fb = fract(t / ${T}.0 + 0.5);
  float heat = 0.0, light = 1.0, glow = 0.0;
  for (int i = 0; i < ${MAX}; i++) {
    vec4 a = at[i], h = how[i];
    if (h.x < 0.5) continue;
    vec2 d = (u - a.xy) * vec2(aspect, 1.0);
    if (h.x < 1.5) {
      float r = length((u - a.xy) / a.zw);
      float m = (1.0 - smoothstep(0.62, 1.0, r)) * (0.35 + 0.65 * exp(-r * r * 2.2));
      da += (rot(h.y * m * (fa - 0.5) * ${T}.0) * d - d) / vec2(aspect, 1.0);
      db += (rot(h.y * m * (fb - 0.5) * ${T}.0) * d - d) / vec2(aspect, 1.0);
    } else if (h.x < 2.5) {
      float m = spot(u, a, 0.25) * (0.75 + 0.5 * noise(u * 5.0 + t * 0.05));
      vec2 curl = vec2(noise(u * 9.0 + t * 0.17), noise(u * 9.0 - t * 0.13 + 9.0)) - 0.5;
      da -= (h.yz * (fa - 0.5) * ${T}.0 + curl * 0.012) * m;
      db -= (h.yz * (fb - 0.5) * ${T}.0 + curl * 0.012) * m;
    } else if (h.x < 3.5) {
      float m = spot(u, a, 0.72), w = 6.2832 / h.w;
      vec2 back = rot(h.z * sin(t * w * 0.73 + 1.0)) * d / vec2(aspect, 1.0) - (u - a.xy);
      bend += m * (back - vec2(h.y * 0.45 * sin(t * w * 0.61), h.y * sin(t * w)));
    } else if (h.x < 4.5) {
      float m = spot(u, a, 0.3);
      bend.y += m * h.y * (sin(u.x * h.z - t * h.w) + 0.5 * sin(u.x * h.z * 1.7 - t * h.w * 1.3 + 2.0));
      bend.x += m * h.y * 0.35 * sin(u.y * h.z * 1.9 + t * h.w * 0.8);
    } else if (h.x < 5.5) {
      float m = spot(u, a, 0.55);
      vec2 q = vec2(u.x * 34.0, u.y * 22.0 + t * 3.4);
      bend += m * 0.011 * vec2(noise(q) - 0.5, (noise(q + 31.0) - 0.35) * 1.5);
      heat += m * h.y * (0.55 + 0.9 * noise(vec2(t * 5.0, a.x * 40.0)) + 0.5 * noise(vec2(u.x * 9.0, t * 3.0)));
    } else if (h.x < 6.5) {
      float m = spot(u, a, 0.35), fail = step(1.0 - h.z, noise(vec2(floor(t * 11.0) * 0.37, a.x * 9.0)));
      light *= 1.0 + m * (h.y * (noise(vec2(t * 1.6, a.y * 30.0)) - 0.5) - 0.62 * max(fail, kick * 0.8));
    } else if (h.x < 7.5) {
      float b = pow(0.5 + 0.5 * sin(t * 6.2832 / h.z), 3.0);
      glow += h.y * (0.35 + b) * pow(max(0.0, spot(u, a, 0.0)), 2.6);
    } else {
      float edge = (u.x - a.x) / a.z + 0.16 * noise(vec2(u.y * 4.0, t * 0.2)) + (u.y - a.y) / a.w * 0.22;
      float reach = 0.15 + 0.85 * (0.5 + 0.5 * cos(t * 6.2832 / h.z));
      light *= mix(1.0, h.y, smoothstep(reach - 0.14, reach + 0.1, edge));
    }
  }
  float k = abs(fa * 2.0 - 1.0);
  vec3 c = mix(texture2D(pic, u + bend + da).rgb, texture2D(pic, u + bend + db).rgb, k);
  float raw = dot(c, vec3(0.3, 0.6, 0.1));
  // only what is already burning gets brighter
  float warm = smoothstep(0.12, 0.5, c.r - c.b) * smoothstep(0.45, 0.8, c.r);
  c *= 1.0 + heat * warm * 0.55;
  c += vec3(1.0, 0.42, 0.12) * heat * 0.07;
  c *= light;
  c += vec3(1.0, 0.95, 0.84) * glow;
  if (stars > 0.0) {
    // a star is brighter than everything around it; land is not
    vec3 w = vec3(0.3, 0.6, 0.1);
    vec2 px = 7.0 / size;
    float around = max(max(dot(texture2D(pic, u + vec2(px.x, 0.0)).rgb, w), dot(texture2D(pic, u - vec2(px.x, 0.0)).rgb, w)), max(dot(texture2D(pic, u + vec2(0.0, px.y)).rgb, w), dot(texture2D(pic, u - vec2(0.0, px.y)).rgb, w)));
    float star = smoothstep(0.12, 0.3, raw - around) * (1.0 - smoothstep(0.3, 0.45, around));
    c *= max(0.4, 1.0 + star * (1.0 - smoothstep(stars - 0.08, stars, u.y)) * (noise(u * 60.0 + t * 1.7) - 0.45) * 2.0);
  }
  if (air.w > 0.0) {
    float s = specks(u, air.z, 1.0) + 0.7 * specks(u + 0.31, air.z * 1.7, 5.0) + 0.5 * specks(u + 0.73, air.z * 2.6, 9.0);
    c = mix(c, airColor, min(0.85, s));
  }
  gl_FragColor = vec4(c, 1.0);
}`

export interface Alive {
  /** `seconds` since it started; `kick` 0..1 shakes it */
  draw(seconds: number, kick?: number): void
  dispose(): void
}

/** Null when there is no WebGL: the still picture stays behind. `fill` shows the whole picture; otherwise it covers. */
export function createAlive(canvas: HTMLCanvasElement, image: TexImageSource & { width: number; height: number }, r: Recipe, fill = false): Alive | null {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true })
  if (!gl) return null
  const prog = gl.createProgram()!
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VERT],
    [gl.FRAGMENT_SHADER, FRAG],
  ] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    gl.attachShader(prog, s)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    if (import.meta.env.DEV && !gl.isContextLost()) console.warn('alive', gl.getProgramInfoLog(prog), gl.getAttachedShaders(prog)?.map((s) => gl.getShaderInfoLog(s)))
    return null
  }
  gl.useProgram(prog)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const corner = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(corner)
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image)
  for (const [k, w] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ])
    gl.texParameteri(gl.TEXTURE_2D, k, w)
  const u = (n: string) => gl.getUniformLocation(prog, n)
  const at = new Float32Array(MAX * 4)
  const how = new Float32Array(MAX * 4)
  r.moves.slice(0, MAX).forEach((m, i) => {
    at.set(m.at, i * 4)
    const p =
      m.do === 'swirl' ? [m.speed] : m.do === 'flow' ? [m.vx, m.vy] : m.do === 'float' ? [m.up, m.roll, m.period] : m.do === 'wave' ? [m.amp, m.freq, m.speed] : m.do === 'fire' ? [m.power] : m.do === 'light' ? [m.power, m.broken ?? 0] : m.do === 'pulse' ? [m.power, m.period] : [m.deep, m.period]
    how.set([KIND[m.do], ...p], i * 4)
  })
  const aspect = image.width / image.height
  gl.uniform4fv(u('at'), at)
  gl.uniform4fv(u('how'), how)
  gl.uniform2f(u('size'), image.width, image.height)
  gl.uniform1f(u('aspect'), aspect)
  gl.uniform1f(u('stars'), r.stars ?? 0)
  gl.uniform4f(u('air'), r.air?.vx ?? 0, r.air?.vy ?? 0, r.air?.size ?? 1, r.air?.amount ?? 0)
  gl.uniform3fv(u('airColor'), r.air?.color ?? [1, 1, 1])
  const loc = { t: u('t'), zoom: u('zoom'), kick: u('kick'), cover: u('cover'), eye: u('eye') }
  return {
    draw(t, kick = 0) {
      const { width: w, height: h } = canvas
      gl.viewport(0, 0, w, h)
      const c = w / h / aspect
      const cover: [number, number] = fill ? [1, 1] : c > 1 ? [1, 1 / c] : [c, 1]
      // the push never ends and never reaches: it slows down
      const z = fill ? 1 : 1.03 + (r.push ?? 0.08) * (1 - Math.exp(-t / 9))
      const to = r.to ?? [0.5, 0.5]
      const lim = (x: number, k: number) => Math.max(k / 2, Math.min(1 - k / 2, x))
      const e = 1 - Math.exp(-t / 9)
      gl.uniform2f(loc.cover, cover[0], cover[1])
      gl.uniform2f(loc.eye, fill ? 0.5 : lim(0.5 + (to[0] - 0.5) * e, cover[0] / z), fill ? 0.5 : lim(0.5 + (to[1] - 0.5) * e, cover[1] / z))
      gl.uniform1f(loc.t, t)
      gl.uniform1f(loc.zoom, z)
      gl.uniform1f(loc.kick, kick)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
