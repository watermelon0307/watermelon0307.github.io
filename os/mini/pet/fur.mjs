// 把動物畫出來的引擎。一隻動物是幾十截「頭尾粗細不一樣的骨肉」，接在一起的地方自己長順；
// 毛是一根一根真的長在上面的，姿勢怎麼變都貼著身體，手摸過去會倒。
// 全部在顯示晶片上算，手機幾乎不費力；停著不動時不重畫。
import { M, add, mul, sub, dot, unit, len } from './math.mjs';

export const MOST = 48;   // 一隻動物最多幾截

const BODY = `#version 300 es
precision highp float; precision highp int;
uniform vec4 A[${MOST}], B[${MOST}], S[${MOST}]; uniform uvec2 W[${MOST}]; uniform int n; uniform float K0; uniform vec4 T[2]; uniform vec3 D[2]; uniform vec3 key;
in vec4 at; in vec4 way;   // at：哪一截、沿著它多遠、毛順著骨頭往哪邊倒、垂下來多少；way：從骨頭往外的方向、往上緣倒多少
float field(vec3 p, int o, out vec3 g) {
  uvec2 m = W[o]; float K = clamp(max(A[o].w, B[o].w) * .45, .25, K0);   // 越細的部位接得越緊，不然腳趾會糊成一團
  float sum = 0.; g = vec3(0.);
  for (int i = 0; i < n; i++) {
    uint w = i < 32 ? m.x >> uint(i) : m.y >> uint(i - 32); if ((w & 1u) == 0u) continue;
    vec3 s = S[i].xyz, ba = B[i].xyz - A[i].xyz, q = p - A[i].xyz; float k = S[i].w - 1.; q += s * dot(q, s) * k;
    float t = clamp(dot(q, ba) / max(dot(ba, ba), 1e-4), 0., 1.); vec3 d = q - ba * t; float l = length(d) + 1e-5, e = l - mix(A[i].w, B[i].w, t);
    vec3 v = d / l; v += s * dot(v, s) * k; float x = exp(-e / K); sum += x; g += v * x;
  }
  g /= sum; return -K * log(sum);
}
float near(vec3 p) {
  float o = 1e5; for (int i = 0; i < n; i++) { vec3 s = S[i].xyz, ba = B[i].xyz - A[i].xyz, q = p - A[i].xyz; q += s * dot(q, s) * (S[i].w - 1.); float t = clamp(dot(q, ba) / max(dot(ba, ba), 1e-4), 0., 1.); o = min(o, length(q - ba * t) - mix(A[i].w, B[i].w, t)); } return o;
}
void skin(out vec3 p, out vec3 nor, out vec3 flow, out vec2 lit) {
  int i = int(at.x + .5); vec3 ax = normalize(B[i].xyz - A[i].xyz + vec3(1e-5, 0., 0.)), s = normalize(S[i].xyz - ax * dot(S[i].xyz, ax)), u = cross(s, ax); vec3 o = ax * way.x + u * way.y + s * way.z / S[i].w;
  p = mix(A[i].xyz, B[i].xyz, at.y) + o * mix(A[i].w, B[i].w, at.y); vec3 g;
  for (int k = 0; k < 3; k++) { float d = field(p, i, g); p -= g * clamp(d / dot(g, g), -9., 9.); }
  field(p, i, g); nor = normalize(g); flow = ax * at.z + u * way.w + vec3(0., -at.w, 0.);
  float room = clamp(near(p + nor * 7.) / 7., 0., 1.) * .5 + clamp(near(p + nor * 17.) / 17., 0., 1.) * .5; vec3 h = p + nor * 2.;
  float dark = min(clamp(near(h + key * 11.) / 6., 0., 1.), clamp(near(h + key * 27.) / 13., 0., 1.)); lit = vec2(.02 + room * (.62 + .38 * clamp(p.y / 14., 0., 1.)), dark);
  for (int k = 0; k < 2; k++) if (T[k].w > 0.) { vec3 q = p - T[k].xyz; float f = exp(-dot(q, q) / 420.) * T[k].w; flow = mix(flow, D[k], min(f * 1.3, .92)); p -= nor * f * 2.2; }
  flow -= nor * dot(flow, nor); flow = normalize(flow + vec3(1e-4, 0., 0.)); if (mix(A[i].w, B[i].w, at.y) < .16) lit.x = -1.;
}`;
const LIGHT = `
uniform vec3 key, warm, cool, eye; uniform float amb;
vec3 shine(vec3 c, vec3 nor, vec2 lit, float gloss) {
  float d = dot(nor, key) * .5 + .5, f = smoothstep(.12, .95, d) * mix(.45, 1., lit.y), sky = nor.y * .5 + .5; vec3 o = c * mix(cool, warm, f) * mix(.5, 1., lit.x) * mix(amb, 1., sky);
  float rim = pow(1. - clamp(dot(nor, eye), 0., 1.), 3.); o += c * rim * .16 * warm; vec3 h = normalize(key + eye); float sp = pow(max(dot(nor, h), 0.), 42.); return o + gloss * (sp * .55 + rim * .1) * warm;
}`;
const ROOT = BODY + `
out vec3 oP, oN, oF; out vec2 oL; void main() { skin(oP, oN, oF, oL); gl_Position = vec4(0.); }`;
const SKIN = BODY.replace('uniform vec3 key;', '') .replace('float field', LIGHT + '\nfloat field') + `
in vec4 col; uniform mat4 V; out vec3 c; out vec3 rest; out vec3 oN; out vec2 oL; out float gl;
void main() { vec3 p, f; skin(p, oN, f, oL); c = col.rgb; gl = col.a; rest = way.xyz; gl_Position = V * vec4(p - oN * (gl > .01 ? 0. : .7), 1.); }`;
const SKINF = `#version 300 es
precision highp float; in vec3 c; in vec3 rest; in vec3 oN; in vec2 oL; in float gl; out vec4 o;` + LIGHT + `
void main() { o = vec4(shine(c, normalize(oN), oL, gl), 1.); }`;
const HAIR = `#version 300 es
precision highp float; in vec3 iP, iN, iF; in vec2 iL; in vec4 how; in vec4 col; uniform mat4 V; uniform vec3 view; uniform float blunt; uniform vec2 fate; out vec3 c;` + LIGHT + `
void main() {
  int v = gl_VertexID; float s = float(v / 2) / 3., side = (v & 1) == 0 ? -1. : 1.; vec3 f = iF, n = iN, w = cross(f, n); float up = how.z * (1. - fate.y * .8); f = normalize(f + w * how.w * (1. + fate.x * 1.4));
  vec3 dir = normalize(f * cos(up) + n * sin(up)); vec3 p = iP + dir * how.x * s - n * how.x * s * s * .32 * sin(up + .25);
  vec3 across = normalize(cross(dir, view) + vec3(1e-5)); p += across * side * how.y * mix(1. - s * s * .9, sqrt(max(0., 1. - pow(s, 3.) * .97)), blunt);
  vec3 lean = normalize(n + dir * .25); vec3 hue = mix(col.rgb, col.rgb * vec3(.7, .62, .54) + vec3(.05, .045, .04), fate.x * .62) * (1. - fate.y * .24); c = shine(hue * mix(.9, 1.06, s), lean, iL, fate.y * .12) * (1. + (col.a - .5) * .16); gl_Position = iL.x < 0. ? vec4(2., 2., 2., 1.) : V * vec4(p, 1.);
}`;
const HAIRF = `#version 300 es
precision mediump float; in vec3 c; out vec4 o; void main() { o = vec4(c, 1.); }`;
const FACE = BODY.replace('uniform vec3 key;', '').replace('float field', LIGHT + '\nfloat field') + `
uniform mat4 V; uniform vec3 fo, fx, fy, fz; out vec2 uv; out vec3 oN; out vec2 oL;
void main() { int i = int(at.x + .5); vec3 p = fo + fx * way.x + fy * way.y, g; for (int k = 0; k < 8; k++) { float d = field(p, i, g); p -= fz * clamp(d / max(dot(g, fz), .3), -8., 8.); } field(p, i, g); oN = normalize(g); uv = way.xy * .5 + .5; oL = vec2(1., 1.); gl_Position = V * vec4(p + oN * way.z, 1.); gl_Position.z -= .0016 * gl_Position.w; }`;
const FACEF = `#version 300 es
precision highp float; in vec2 uv; in vec3 oN; in vec2 oL; uniform sampler2D tex; out vec4 o;` + LIGHT + `
void main() { vec4 t = texture(tex, uv); if (t.a < .02) discard; vec3 n = normalize(oN); float d = smoothstep(.1, .9, dot(n, key) * .5 + .5); o = vec4(t.rgb * mix(mix(cool, vec3(1.), .35), mix(warm, vec3(1.), .5), d), t.a); }`;
const MESH = `#version 300 es
precision highp float; in vec3 pos, nor; in vec4 col; in vec2 uv; uniform mat4 V, Q; out vec3 c, oN; out vec2 t; out float gl; void main() { vec4 p = Q * vec4(pos, 1.); t = uv; oN = mat3(Q) * nor; c = col.rgb; gl = col.a; gl_Position = V * p; }`;
const MESHF = `#version 300 es
precision highp float; in vec3 c, oN; in vec2 t; in float gl; uniform float fade, skin, gleam; uniform vec3 dye; uniform sampler2D tex; out vec4 o;` + LIGHT + `
void main() { vec3 n = normalize(oN); if (!gl_FrontFacing) n = -n; vec4 q = vec4(c, 1.); if (skin > .5) { q = texture(tex, t); if (q.a < .5) discard; q.rgb = q.rgb / q.a * c; } o = vec4(shine(q.rgb * dye, n, vec2(1., 1.), gl * gleam), 1.) * fade; }`;
const FLOOR = `#version 300 es
precision highp float; in vec4 spot; uniform mat4 V; out vec2 q; out float a; void main() { vec2 e = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; q = e; a = spot.w; gl_Position = V * vec4(spot.x + e.x * spot.z, .3, spot.y + e.y * spot.z, 1.); gl_Position.z = gl_Position.w * .999; }`;
const FLOORF = `#version 300 es
precision mediump float; in vec2 q; in float a; uniform vec3 ink; out vec4 o; void main() { float d = 1. - dot(q, q); if (d <= 0.) discard; float k = d * d * a; o = vec4(ink * k, k); }`;

export class Fur {
  #gl; #p = {}; #model = null; #dead = false; #cv;
  constructor(cv) {
    const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, powerPreference: 'low-power' }); if (!gl) throw new Error('no webgl2');
    this.#gl = gl; this.#cv = cv; this.lost = null; this.#setup();
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.#dead = true; });
    cv.addEventListener('webglcontextrestored', () => { this.#dead = false; this.#setup(); if (this.#model) this.load(this.#model.src); this.lost?.(); });
  }
  #setup() {
    const gl = this.#gl, make = (v, f, back) => {
      const p = gl.createProgram(), sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); return x; }, a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f);
      if (back) gl.transformFeedbackVaryings(p, back, gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p)); gl.deleteShader(a); gl.deleteShader(b);
      const u = {}, at = {}; for (let i = 0, k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < k; i++) { const x = gl.getActiveUniform(p, i), name = x.name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, x.name); }
      for (let i = 0, k = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < k; i++) { const x = gl.getActiveAttrib(p, i); at[x.name] = gl.getAttribLocation(p, x.name); } return { p, u, at };
    };
    const NONE = '#version 300 es\nprecision mediump float; void main() {}';
    this.#p = { root: make(ROOT, NONE, ['oP', 'oN', 'oF', 'oL']), skin: make(SKIN, SKINF), hair: make(HAIR, HAIRF), face: make(FACE, FACEF), mesh: make(MESH, MESHF), floor: make(FLOOR, FLOORF) }; this.#meshes = new Map(); this.#tex = new Map(); this.#spots = gl.createBuffer();
  }
  #meshes = new Map(); #tex = new Map(); #spots = null;
  /** 換一隻動物。model：{ masks, blend, skin: {at, way, col, idx}, hair: {at, way, how, col}, faces: [{prim, at, way, idx}] } */
  load(src) {
    const gl = this.#gl; this.#free(); const buf = (data, kind = gl.ARRAY_BUFFER, use = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, data, use); return b; }, m = { src, bufs: [], vaos: [] }, keep = (b) => { m.bufs.push(b); return b; };
    const vao = (prog, list, idx) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); m.vaos.push(v); for (const [name, b, size, type, norm, stride, off, div] of list) { const l = prog.at[name]; if (l == null) continue; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, stride, off); if (div) gl.vertexAttribDivisor(l, div); } if (idx) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx); gl.bindVertexArray(null); return v; }, F = gl.FLOAT, U = gl.UNSIGNED_BYTE;
    const s = src.skin, sa = keep(buf(s.at)), sw = keep(buf(s.way)), sc = keep(buf(s.col)), si = keep(buf(s.idx, gl.ELEMENT_ARRAY_BUFFER)); m.skin = vao(this.#p.skin, [['at', sa, 4, F, false, 0, 0], ['way', sw, 4, F, false, 0, 0], ['col', sc, 4, U, true, 0, 0]], si); m.skinN = s.idx.length;
    const h = src.hair, n = (m.n = h.at.length / 4), ha = keep(buf(h.at)), hw = keep(buf(h.way)), hh = keep(buf(h.how)), hc = keep(buf(h.col)), out = keep(buf(Math.max(1, n) * 44, gl.ARRAY_BUFFER, gl.DYNAMIC_COPY)); m.out = out;
    m.root = vao(this.#p.root, [['at', ha, 4, F, false, 0, 0], ['way', hw, 4, F, false, 0, 0]]); m.hair = vao(this.#p.hair, [['iP', out, 3, F, false, 44, 0, 1], ['iN', out, 3, F, false, 44, 12, 1], ['iF', out, 3, F, false, 44, 24, 1], ['iL', out, 2, F, false, 44, 36, 1], ['how', hh, 4, F, false, 0, 0, 1], ['col', hc, 4, U, true, 0, 0, 1]]);
    gl.bindBuffer(gl.ARRAY_BUFFER, null); m.tf = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, m.tf); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, out); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
    m.faces = (src.faces || []).map((f) => { const a = keep(buf(f.at)), w = keep(buf(f.way)), i = keep(buf(f.idx, gl.ELEMENT_ARRAY_BUFFER)); return { vao: vao(this.#p.face, [['at', a, 4, F, false, 0, 0], ['way', w, 4, F, false, 0, 0]], i), n: f.idx.length }; });
    this.#model = m;
  }
  #free() { const gl = this.#gl, m = this.#model; if (!m) return; m.bufs.forEach((b) => gl.deleteBuffer(b)); m.vaos.forEach((v) => gl.deleteVertexArray(v)); gl.deleteTransformFeedback(m.tf); this.#model = null; }
  #mesh(def) {
    let m = this.#meshes.get(def); if (m) return m; const gl = this.#gl, pr = this.#p.mesh, v = gl.createVertexArray(); gl.bindVertexArray(v); const add = (name, data, size, type, norm) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = pr.at[name]; if (l == null) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, norm, 0, 0); };
    add('pos', def.pos, 3, gl.FLOAT, false); add('nor', def.nor, 3, gl.FLOAT, false); add('col', def.col, 4, gl.UNSIGNED_BYTE, true); if (def.uv) add('uv', def.uv, 2, gl.FLOAT, false); const i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, def.idx, gl.STATIC_DRAW); gl.bindVertexArray(null); m = { v, n: def.idx.length }; this.#meshes.set(def, m); return m;
  }
  #texture(cv) {
    const gl = this.#gl; let t = this.#tex.get(cv); if (!t) { t = { id: gl.createTexture(), ver: -1 }; this.#tex.set(cv, t); gl.bindTexture(gl.TEXTURE_2D, t.id); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); } else gl.bindTexture(gl.TEXTURE_2D, t.id);
    if (t.ver !== (cv.ver || 0)) { t.ver = cv.ver || 0; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
  }
  /** 畫一格。f：{ V 鏡頭, view 眼睛的方向, light, body: {A,B,S}, faces: [{o,x,y,z,tex}], props: [{mesh, at, tex, dye, fade}], spots: [[x,z,r,a]…], touch, fate: [髒, 濕], room: {V, view, key} 東西和影子用的座標 } */
  draw(f) {
    const gl = this.#gl, m = this.#model; if (this.#dead || gl.isContextLost()) return false; const w = this.#cv.width, h = this.#cv.height, P = this.#p, L = f.light; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const body = (p) => { gl.uniform4fv(p.u.A, f.body.A); gl.uniform4fv(p.u.B, f.body.B); gl.uniform4fv(p.u.S, f.body.S); gl.uniform2uiv(p.u.W, m.src.masks); gl.uniform1i(p.u.n, f.body.A.length / 4); gl.uniform1f(p.u.K0, m.src.blend); if (p.u.T) { gl.uniform4fv(p.u.T, f.touch?.at || [0, 0, 0, 0, 0, 0, 0, 0]); gl.uniform3fv(p.u.D, f.touch?.dir || [1, 0, 0, 1, 0, 0]); } gl.uniform3fv(p.u.key, L.key); }, light = (p, q = f) => { gl.uniform3fv(p.u.key, q === f ? L.key : q.key); gl.uniform3fv(p.u.warm, L.warm); gl.uniform3fv(p.u.cool, L.cool); gl.uniform1f(p.u.amb, L.amb); gl.uniform3fv(p.u.eye, q.view); gl.uniformMatrix4fv(p.u.V, false, q.V); }, room = f.room || f;
    if (m && f.body && m.n) { gl.useProgram(P.root.p); body(P.root); gl.enable(gl.RASTERIZER_DISCARD); gl.bindVertexArray(m.root); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, m.tf); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, m.n); gl.endTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (f.spots?.length) { gl.disable(gl.DEPTH_TEST); gl.useProgram(P.floor.p); gl.uniformMatrix4fv(P.floor.u.V, false, room.V); gl.uniform3fv(P.floor.u.ink, L.shadow); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.#spots); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(f.spots.flat()), gl.STREAM_DRAW); const l = P.floor.at.spot; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(l, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, f.spots.length); gl.vertexAttribDivisor(l, 0); gl.disableVertexAttribArray(l); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const props = (list) => { if (!list.length) return; gl.useProgram(P.mesh.p); light(P.mesh, room); for (const x of list) { const k = this.#mesh(x.mesh); gl.uniformMatrix4fv(P.mesh.u.Q, false, x.at || M.id()); gl.uniform1f(P.mesh.u.fade, x.fade ?? 1); gl.uniform1f(P.mesh.u.skin, x.tex ? 1 : 0); gl.uniform1f(P.mesh.u.gleam, x.gleam ?? 1); gl.uniform3fv(P.mesh.u.dye, x.dye || [1, 1, 1]); if (x.tex) { this.#texture(x.tex); gl.uniform1i(P.mesh.u.tex, 0); } gl.bindVertexArray(k.v); gl.drawElements(gl.TRIANGLES, k.n, gl.UNSIGNED_SHORT, 0); } }, all = f.props || [];
    props(all.filter((x) => (x.fade ?? 1) >= 1));
    if (m && f.body) {
      gl.useProgram(P.skin.p); body(P.skin); light(P.skin); gl.bindVertexArray(m.skin); gl.drawElements(gl.TRIANGLES, m.skinN, gl.UNSIGNED_SHORT, 0);
      if (m.n) { gl.useProgram(P.hair.p); light(P.hair); gl.uniform3fv(P.hair.u.view, f.view); gl.uniform1f(P.hair.u.blunt, m.src.blunt || 0); gl.uniform2fv(P.hair.u.fate, f.fate || [0, 0]); gl.bindVertexArray(m.hair); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, m.n); }
      (f.faces || []).forEach((q, i) => { const k = m.faces[i]; if (!k || !q) return; gl.useProgram(P.face.p); body(P.face); light(P.face); this.#texture(q.tex); gl.uniform1i(P.face.u.tex, 0); gl.uniform3fv(P.face.u.fo, q.o); gl.uniform3fv(P.face.u.fx, q.x); gl.uniform3fv(P.face.u.fy, q.y); gl.uniform3fv(P.face.u.fz, q.z); gl.depthMask(false); gl.bindVertexArray(k.vao); gl.drawElements(gl.TRIANGLES, k.n, gl.UNSIGNED_SHORT, 0); gl.depthMask(true); });
    }
    props(all.filter((x) => (x.fade ?? 1) < 1)); gl.bindVertexArray(null); return true;
  }
  end() { if (this.#dead) return; this.#free(); this.#gl.getExtension('WEBGL_lose_context')?.loseContext(); this.#dead = true; }
}

// ---------- 鏡頭 ----------
/** 從哪裡看。w、h 畫面大小，s 一個單位幾像素，at 看著的點，x、y 那個點落在畫面的哪裡 */
export class Camera {
  constructor({ w, h, s, at = [0, 0, 0], x = w / 2, y = h / 2, pitch = 9, yaw = 0, far = 1100 }) {
    Object.assign(this, { w, h, s, at, x, y, far }); const R = (this.R = M.mul(M.rotX(pitch * Math.PI / 180), M.rotY(yaw * Math.PI / 180))), sx = 2 * s / w, sy = 2 * s / h, ox = 2 * x / w - 1, oy = 1 - 2 * y / h, P = [sx, 0, 0, 0, 0, sy, 0, 0, -ox / far, -oy / far, -1 / 700, -1 / far, ox, oy, 0, 1];
    this.V = M.mul(P, M.mul(R, M.move(-at[0], -at[1], -at[2]))); this.view = [R[2], R[6], R[10]];
  }
  /** 世界裡的一點落在畫面的哪裡（CSS 像素），z 越大越靠近我們 */
  spot(p) { const q = M.point(this.R, sub(p, this.at)), k = 1 / (1 - q[2] / this.far); return [this.x + q[0] * this.s * k, this.y - q[1] * this.s * k, q[2]]; }
  /** 畫面上的一點往裡面看出去的那條線 */
  ray(x, y) { const R = this.R, back = (z) => { const k = (1 - z / this.far) / this.s, v = [(x - this.x) * k, (this.y - y) * k, z]; return [R[0] * v[0] + R[1] * v[1] + R[2] * v[2] + this.at[0], R[4] * v[0] + R[5] * v[1] + R[6] * v[2] + this.at[1], R[8] * v[0] + R[9] * v[1] + R[10] * v[2] + this.at[2]]; }, a = back(320), b = back(-320); return { from: a, dir: unit(sub(b, a)), far: len(sub(b, a)) }; }
}
/** 線碰到身體的哪裡：手指摸到哪一截 */
export function touch(body, ray) {
  const { A, B, S } = body, n = A.length / 4; let p = ray.from, gone = 0;
  for (let k = 0; k < 60 && gone < ray.far; k++) {
    let best = 1e5, who = 0; for (let i = 0; i < n; i++) { const j = i * 4, a = [A[j], A[j + 1], A[j + 2]], ba = [B[j] - a[0], B[j + 1] - a[1], B[j + 2] - a[2]], s = [S[j], S[j + 1], S[j + 2]]; let q = sub(p, a); q = add(q, s, dot(q, s) * (S[j + 3] - 1)); const t = Math.max(0, Math.min(1, dot(q, ba) / Math.max(dot(ba, ba), 1e-4))), d = len(sub(q, mul(ba, t))) - (A[j + 3] + (B[j + 3] - A[j + 3]) * t); if (d < best) { best = d; who = i; } }
    if (best < 1.2) return { at: p, part: who }; p = add(p, ray.dir, Math.max(.8, best * .8)); gone += Math.max(.8, best * .8);
  }
  return null;
}
