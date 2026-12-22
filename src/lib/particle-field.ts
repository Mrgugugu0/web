export type FieldUniforms = {
  time: number;
  sub: number;
  bass: number;
  mid: number;
  high: number;
  flow: number;
  tension: number;
  texture: number;
  elastic: number;
  beat: number;
  pointerX: number;
  pointerY: number;
  pointerActive: number;
  ripple: number;
};

const VERT = `
attribute vec4 aP;
attribute float aLeaf;
uniform float uTime;
uniform float uSub;
uniform float uBass;
uniform float uMid;
uniform float uHigh;
uniform float uFlow;
uniform float uTension;
uniform float uTexture;
uniform float uElastic;
uniform float uBeat;
uniform vec2 uPointer;
uniform float uActive;
uniform float uRipple;
uniform float uAspect;
uniform float uDpr;
uniform float uMaxPoint;
uniform float uPass;

varying float vAlpha;
varying float vHot;
varying float vLeaf;
varying float vAngle;
varying float vShade;

vec3 shape(float x, float layer, float seed) {
  float flow = mix(0.32, 2.15, uFlow);
  float tight = mix(0.72, 2.05, uTension);
  float tex = mix(0.2, 1.0, uTexture);
  float t = uTime;
  float lp = layer * 1.17;
  float w1 = x * 1.85 * tight + t * flow * 0.88 + lp;
  float w2 = x * 3.7 * tight - t * flow * 1.15 + lp * 0.85;
  float w3 = x * (6.2 + tex * 6.5) + t * flow * 1.65 + seed * 5.0 + lp;
  float w4 = x * 1.05 * tight - t * flow * 0.38;
  float a1 = 0.16 + uBass * 0.78 + uSub * 0.2;
  float a2 = 0.07 + uMid * 0.46;
  float a3 = (0.025 + uHigh * 0.2) * tex;
  float a4 = 0.05 + uSub * 0.22;
  float amp = sin(w1) * a1 + sin(w2) * a2 + sin(w3) * a3 + sin(w4) * a4;
  float dydx = cos(w1) * a1 * 1.85 * tight
    + cos(w2) * a2 * 3.7 * tight
    + cos(w3) * a3 * (6.2 + tex * 6.5)
    + cos(w4) * a4 * 1.05 * tight;
  return vec3(amp, dydx, 0.0);
}

void main() {
  float x0 = aP.x;
  float seed = aP.w;
  float layer = aP.z;
  float x = x0 + (1.0 - aLeaf) * (seed - 0.5) * 0.01;
  vec3 sh = shape(x, layer, seed);
  float amp = sh.x;
  float dydx = sh.y;
  float ribbon = (layer - 2.0) * mix(0.072, 0.028, uTension);
  float y = ribbon + amp;

  float px = uPointer.x / 0.82 - (uAspect > 1.2 ? 0.1 : 0.0) / 0.82;
  float dx = x - px;
  float wake = exp(-dx * dx * 5.2 - (uPointer.y - 0.04) * (uPointer.y - 0.04) * 2.4) * uActive;
  y += wake * sin(dx * 14.0 - uTime * 6.5 + layer) * (0.07 + uRipple * 0.48);
  float flow = mix(0.32, 2.15, uFlow);
  float tight = mix(0.72, 2.05, uTension);
  y += sin(x * 7.4 * tight - uTime * (7.0 + flow * 3.0) + layer) * uBeat * (0.04 + uElastic * 0.4);
  y += sin(uTime * 0.37 + layer) * 0.01;
  y = clamp(y, -0.78, 0.78);

  float yScale = uAspect < 1.05 ? 1.45 : min(uAspect, 1.3);
  float shift = uAspect > 1.2 ? 0.1 : 0.0;
  float fade = smoothstep(1.05, 0.18, abs(x0));

  float tx = 0.82;
  float ty = dydx * yScale;
  float tlen = max(length(vec2(tx, ty)), 0.001);
  tx /= tlen;
  ty /= tlen;

  vLeaf = aLeaf;
  vShade = seed;
  vHot = clamp(abs(amp) * 1.6 + uHigh * 0.45 + wake, 0.0, 1.0);
  vAngle = 0.0;
  vAlpha = fade;

  if (aLeaf > 0.5) {
    float side = aP.y;
    float nx = -ty * side;
    float ny = tx * side;
    gl_Position = vec4(x * 0.82 + shift + nx * 0.05, y * yScale + 0.02 + ny * 0.05, 0.0, 1.0);
    float leafSize = (28.0 + seed * 22.0 + uMid * 6.0) * uDpr;
    gl_PointSize = clamp(leafSize, 1.0, uMaxPoint);
    vAngle = atan(nx, ny) + (seed - 0.5) * 0.45;
    vAlpha = fade * 0.96;
    vHot = 0.25 + seed * 0.75;
  } else {
    y += (aP.y - 0.5) * 0.016;
    gl_Position = vec4(x * 0.82 + shift, y * yScale + 0.02, 0.0, 1.0);
    float size = (2.4 + aP.y * 1.7 + vHot * 1.8 + wake) * uDpr;
    size *= mix(1.0, 2.05, uPass);
    gl_PointSize = clamp(size, 1.0, uMaxPoint);
    vAlpha = 0.0;
  }
}
`;

const FRAG = `
precision mediump float;
varying float vAlpha;
varying float vHot;
varying float vLeaf;
varying float vAngle;
varying float vShade;

float inside(vec2 p, vec2 a, vec2 b, vec2 c) {
  float s1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  float s2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
  float s3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
  return step(0.0, s1 * s2) * step(0.0, s1 * s3);
}

void main() {
  vec2 uv = gl_PointCoord * 2.0 - 1.0;
  if (vLeaf > 0.5) {
    float co = cos(vAngle);
    float si = sin(vAngle);
    vec2 p = vec2(uv.x * co + uv.y * si, -uv.x * si + uv.y * co);
    float mid = inside(p, vec2(0.0, 0.95), vec2(-0.2, -0.08), vec2(0.2, -0.08));
    float left = inside(p, vec2(-0.88, 0.18), vec2(-0.02, 0.22), vec2(-0.1, -0.55));
    float right = inside(p, vec2(0.88, 0.18), vec2(0.02, 0.22), vec2(0.1, -0.55));
    float cover = max(mid, max(left, right));
    if (cover < 0.5) discard;
    float vein = smoothstep(0.05, 0.0, abs(p.x)) * step(p.y, 0.7) * step(-0.2, p.y);
    vec3 shadow = vec3(0.02, 0.24, 0.08);
    vec3 body = vec3(0.10, 0.52, 0.18);
    vec3 fresh = vec3(0.55, 0.86, 0.30);
    vec3 col = mix(shadow, body, 0.25 + 0.75 * vShade);
    col = mix(col, fresh, smoothstep(-0.3, 0.7, p.y) * 0.65);
    col = mix(col, vec3(0.7, 0.95, 0.5), vein * 0.85);
    gl_FragColor = vec4(col, vAlpha);
    return;
  }
  float r2 = dot(uv, uv);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 2.5);
  vec3 deep = vec3(0.04, 0.24, 0.10);
  vec3 vine = vec3(0.16, 0.74, 0.34);
  vec3 hot = vec3(0.74, 0.96, 0.58);
  vec3 col = mix(deep, vine, 0.5 + vHot * 0.5);
  col = mix(col, hot, smoothstep(0.72, 1.0, vHot) * 0.4 * core);
  gl_FragColor = vec4(col, core * vAlpha);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("无法创建着色器");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || "着色器编译失败";
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

export class ParticleField {
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private buffer: WebGLBuffer;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private count = 0;
  private silkCount = 0;
  private cols = -1;
  private thick = -1;
  private maxPoint = 64;
  private dpr = 1;
  private aspect = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("当前环境无法开启粒子海");
    this.gl = gl;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const program = gl.createProgram();
    if (!program) throw new Error("无法创建粒子程序");
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, "aP");
    gl.bindAttribLocation(program, 1, "aLeaf");
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) || "程序链接失败";
      throw new Error(log);
    }
    this.program = program;

    const names = [
      "uTime",
      "uSub",
      "uBass",
      "uMid",
      "uHigh",
      "uFlow",
      "uTension",
      "uTexture",
      "uElastic",
      "uBeat",
      "uPointer",
      "uActive",
      "uRipple",
      "uAspect",
      "uDpr",
      "uMaxPoint",
      "uPass",
    ];
    for (const name of names) this.loc[name] = gl.getUniformLocation(program, name);

    const buffer = gl.createBuffer();
    if (!buffer) throw new Error("无法创建粒子缓冲");
    this.buffer = buffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);

    const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null;
    this.maxPoint = range && range.length > 1 ? range[1]! : 64;
    gl.clearColor(0, 0, 0, 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    this.setDensity(0.58);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w < 2 || h < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.dpr = dpr;
    this.aspect = w / h;
  }

  setDensity(density: number) {
    const d = Math.min(1, Math.max(0, density));
    const cols = 180 + Math.round(d * 180);
    const thick = 4 + Math.round(d * 4);
    if (cols === this.cols && thick === this.thick) return;
    this.cols = cols;
    this.thick = thick;
    const layers = 5;
    const leafEvery = 16;
    let leafN = 0;
    for (let layer = 0; layer < layers; layer++) {
      for (let col = 3; col < cols - 3; col += leafEvery) leafN++;
    }
    const silk = cols * thick * layers;
    const data = new Float32Array((silk + leafN) * 5);
    let i = 0;
    for (let layer = 0; layer < layers; layer++) {
      for (let row = 0; row < thick; row++) {
        for (let col = 0; col < cols; col++) {
          data[i++] = (col / (cols - 1)) * 2 - 1;
          data[i++] = row / (thick - 1);
          data[i++] = layer;
          data[i++] = Math.random();
          data[i++] = 0;
        }
      }
    }
    for (let layer = 0; layer < layers; layer++) {
      let n = 0;
      for (let col = 3; col < cols - 3; col += leafEvery) {
        const side = (n + layer) % 2 === 0 ? -1 : 1;
        data[i++] = (col / (cols - 1)) * 2 - 1;
        data[i++] = side;
        data[i++] = layer;
        data[i++] = Math.random();
        data[i++] = 1;
        n++;
      }
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.silkCount = silk;
    this.count = silk + leafN;
  }

  render(u: FieldUniforms) {
    const gl = this.gl;
    this.resize();
    gl.useProgram(this.program);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const set = (name: string, value: number) => {
      const loc = this.loc[name];
      if (loc) gl.uniform1f(loc, value);
    };
    set("uTime", u.time);
    set("uSub", u.sub);
    set("uBass", u.bass);
    set("uMid", u.mid);
    set("uHigh", u.high);
    set("uFlow", u.flow);
    set("uTension", u.tension);
    set("uTexture", u.texture);
    set("uElastic", u.elastic);
    set("uBeat", u.beat);
    set("uActive", u.pointerActive);
    set("uRipple", u.ripple);
    set("uAspect", this.aspect);
    set("uDpr", this.dpr);
    set("uMaxPoint", this.maxPoint);
    const pointer = this.loc.uPointer;
    if (pointer) gl.uniform2f(pointer, u.pointerX, u.pointerY);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    const pass = this.loc.uPass;
    if (pass) gl.uniform1f(pass, 1);
    gl.drawArrays(gl.POINTS, 0, this.silkCount);
    if (pass) gl.uniform1f(pass, 0);
    gl.drawArrays(gl.POINTS, 0, this.silkCount);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.POINTS, this.silkCount, this.count - this.silkCount);
  }

  destroy() {
    const gl = this.gl;
    gl.deleteBuffer(this.buffer);
    gl.deleteProgram(this.program);
  }
}
