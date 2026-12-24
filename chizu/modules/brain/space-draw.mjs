// 立體地圖怎麼畫：點和線交給顯示卡（three），名字畫在疊上去的一張透明 canvas，字才清楚、字型才跟全站一樣。
// 位置的換算（鏡頭 → 螢幕）兩邊用同一條式子，點到的就是看到的。
import { mix, parse } from '../../graph/color.mjs';
import { Boxes } from '../../graph/labels.mjs';
import { clip, textWidth } from '../../graph/text.mjs';

export const NEAR = 3;                                                         // 比這個還靠近鏡頭的不畫
const EYE = 'uniform vec3 uCam,uR,uU,uF,uBg;uniform vec2 uHalf,uMid,uFog;uniform float uK,uDpr;\nfloat haze(float z){return clamp((z-uFog.x)/(uFog.y-uFog.x),0.,1.)*.74;}\n';
const DOT_V = `${EYE}attribute vec3 tone,rim;attribute float big,mood,hollow;uniform float uGrow;varying vec3 vTone,vRim;varying float vR,vSize,vHollow;
void main(){vec3 d=position-uCam;float z=dot(d,uF);if(z<${NEAR}.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
float s=uK/z;vec2 p=vec2(dot(d,uR),dot(d,uU))*s;gl_Position=vec4((p+uMid)/uHalf,0.,1.);
vR=clamp(big*s,1.4,96.)*uGrow*uDpr;vSize=vR*2.+2.;gl_PointSize=vSize;float f=max(haze(z),mood<0.?-mood*.84:0.);if(mood>0.)f*=1.-mood;vTone=mix(tone,uBg,f);vRim=mix(rim,uBg,f);vHollow=hollow;}`;
const DOT_F = `precision highp float;varying vec3 vTone,vRim;varying float vR,vSize,vHollow;uniform float uDpr;
void main(){float d=length(gl_PointCoord-.5)*vSize,a=clamp(vR-d+.5,0.,1.),e=clamp(d-(vR-1.1*uDpr)+.5,0.,1.);a*=mix(1.,e,vHollow);if(a<.004)discard;gl_FragColor=vec4(mix(vTone,vRim,e)*a,a);}`;
const LINE_V = `${EYE}attribute vec2 corner;attribute vec3 iA,iB,iTone;attribute float iMood;uniform float uPass;uniform vec3 uLit;varying vec3 vTone;varying float vD,vH,vA;
void main(){gl_Position=vec4(2.,2.,2.,1.);bool lit=iMood>.3;if(lit!=(uPass>.5))return;vec3 a=iA-uCam,b=iB-uCam;float za=dot(a,uF),zb=dot(b,uF);if(za<${NEAR}.&&zb<${NEAR}.)return;
if(za<${NEAR}.){a=mix(a,b,(${NEAR}.-za)/(zb-za));za=${NEAR}.;}else if(zb<${NEAR}.){b=mix(b,a,(${NEAR}.-zb)/(za-zb));zb=${NEAR}.;}
vec2 pa=vec2(dot(a,uR),dot(a,uU))*uK/za,pb=vec2(dot(b,uR),dot(b,uU))*uK/zb,dir=pb-pa;float len=length(dir);if(len<.01)return;dir/=len;
float z=mix(za,zb,corner.x),w=lit?1.9:1.15;vH=w*.5*uDpr;vD=corner.y*(vH+1.);vec2 p=mix(pa,pb,corner.x)+vec2(-dir.y,dir.x)*vD/uDpr;gl_Position=vec4((p+uMid)/uHalf,0.,1.);
vTone=mix(mix(iTone,uLit,max(iMood,0.)),uBg,lit?haze(z)*.4:haze(z));vA=iMood<0.?1.+iMood*.8:1.;}`;
const LINE_F = 'precision highp float;varying vec3 vTone;varying float vD,vH,vA;void main(){float a=clamp(vH-abs(vD)+.5,0.,1.)*vA;if(a<.004)discard;gl_FragColor=vec4(vTone*a,a);}';

/** 顯示卡那一半。T 是 three；開不起來會丟錯，呼叫端改用平面圖 */
export class Dots {
  constructor(T, canvas) {
    this.T = T; this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' }); this.renderer.setClearColor(0, 0);
    this.world = new T.Scene(); this.eye = new T.OrthographicCamera(); this.uniforms = { uCam: { value: new T.Vector3() }, uR: { value: new T.Vector3() }, uU: { value: new T.Vector3() }, uF: { value: new T.Vector3() }, uBg: { value: new T.Vector3() }, uLit: { value: new T.Vector3() }, uHalf: { value: new T.Vector2() }, uMid: { value: new T.Vector2() }, uFog: { value: new T.Vector2() }, uK: { value: 1 }, uDpr: { value: 1 }, uGrow: { value: 1 } };
    const skin = (vertexShader, fragmentShader, own) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { ...this.uniforms, ...own }, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false });
    this.skins = [skin(LINE_V, LINE_F, { uPass: { value: 0 } }), skin(LINE_V, LINE_F, { uPass: { value: 1 } }), skin(DOT_V, DOT_F)];
  }
  size(w, h, dpr) { this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.uniforms.uHalf.value.set(w / 2, h / 2); this.uniforms.uDpr.value = dpr; }
  /** 換資料：點一份、線一份 */
  load(scene) {
    const { T } = this, n = scene.nodes.length, m = scene.edges.length, attr = (a, k) => new T.BufferAttribute(a, k), inst = (a, k) => new T.InstancedBufferAttribute(a, k); this.drop();
    const dots = this.dots = new T.BufferGeometry(); for (const [name, k] of [['position', 3], ['tone', 3], ['rim', 3], ['big', 1], ['mood', 1], ['hollow', 1]]) dots.setAttribute(name, attr(new Float32Array(n * k), k)); dots.setIndex(attr(new Uint32Array(n), 1));
    const lines = this.lines = Object.assign(new T.BufferGeometry(), { isInstancedBufferGeometry: true, instanceCount: m }); lines.setAttribute('corner', attr(new Float32Array([0, -1, 1, -1, 1, 1, 0, 1]), 2)); lines.setIndex([0, 1, 2, 0, 2, 3]); for (const [name, k] of [['iA', 3], ['iB', 3], ['iTone', 3], ['iMood', 1]]) lines.setAttribute(name, inst(new Float32Array(m * k), k));                     // 站上這份 three 沒有把那個類別一起打包，但畫的時候認得這個記號
    const parts = [new T.Mesh(lines, this.skins[0]), new T.Mesh(lines, this.skins[1]), new T.Points(dots, this.skins[2])]; parts.forEach((o, i) => { o.frustumCulled = false; o.renderOrder = i; if (i === 2 ? n : m) this.world.add(o); });
  }
  put(name, fill, from = this.dots) { const a = from?.getAttribute(name); if (!a) return; fill(a.array); a.needsUpdate = true; }
  paint(scene, paints, theme) {
    const last = (l) => parse(l[l.length - 1]) || theme.ink3, wire = mix(theme.bg, theme.ink, theme.dark ? 0.34 : 0.27), set3 = (a, i, c) => { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }, looks = paints.list.map((t) => [t.base, last(t.rim), last(t.ghost)]);
    this.put('tone', (a) => scene.nodes.forEach((o, i) => set3(a, i, looks[paints.index[i]][o.ghost ? 2 : 0]))); this.put('rim', (a) => scene.nodes.forEach((o, i) => set3(a, i, looks[paints.index[i]][o.ghost ? 2 : 1])));
    this.put('hollow', (a) => a.set(scene.ghost)); this.put('iTone', (a) => scene.edges.forEach((e, k) => set3(a, k, (e.color && theme.of(e.color)) || wire)), this.lines);
    this.uniforms.uBg.value.set(...theme.bg.slice(0, 3)); this.uniforms.uLit.value.set(...(parse(paints.lit) || theme.accent2).slice(0, 3));
  }
  move(scene, p) { this.put('position', (a) => a.set(p)); this.put('iA', (a) => scene.edges.forEach((e, k) => { for (let c = 0; c < 3; c++) a[k * 3 + c] = p[e.a * 3 + c]; }), this.lines); this.put('iB', (a) => scene.edges.forEach((e, k) => { for (let c = 0; c < 3; c++) a[k * 3 + c] = p[e.b * 3 + c]; }), this.lines); }
  moods(nodes, edges) { this.put('mood', (a) => a.set(nodes)); this.put('iMood', (a) => a.set(edges), this.lines); }
  draw(eye, order, grow) {
    const u = this.uniforms; u.uCam.value.set(...eye.cam); u.uR.value.set(...eye.right); u.uU.value.set(...eye.up); u.uF.value.set(...eye.ahead); u.uK.value = eye.k; u.uMid.value.set(eye.cx - eye.w / 2, eye.h / 2 - eye.cy); u.uFog.value.set(eye.fog[0], eye.fog[1]); u.uGrow.value = grow;
    if (this.dots) { const i = this.dots.index; i.array.set(order); i.needsUpdate = true; }             // 遠的先畫，近的才會疊在前面
    this.renderer.render(this.world, this.eye);
  }
  drop() { this.world.clear(); this.dots?.dispose(); this.lines?.dispose(); this.dots = this.lines = null; }
  free() { this.drop(); this.skins.forEach((s) => s.dispose()); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}

/** 名字：近的、大的先寫，不互相疊；已經寫出來的優先留著，轉動時才不會一直閃 */
export class Names {
  constructor() { this.boxes = new Boxes(); this.on = new Float32Array(0); this.spots = []; }
  size(n) { this.on = new Float32Array(n); }
  // s：{ scene, theme, eye, sx, sy, sz, sr, order, select, hover, lit, blocks, mood, dt }；回傳還有沒有在淡入淡出
  draw(pen, s) {
    const { scene, theme, eye, sx, sy, sz, sr } = s, n = scene.nodes.length, { boxes, on } = this, [front, back] = eye.fog, room = Math.max(8, Math.round((eye.w * eye.h) / 11000)), few = n <= 14, k = theme.calm ? 1 : 1 - Math.exp(-s.dt * 11); let moving = false; this.spots = [];
    boxes.reset(); for (const b of s.blocks) boxes.add(b.x, b.y, b.w, b.h);
    const near = (i) => 1 - (sz[i] - front) / (back - front || 1), shown = (i) => sz[i] > 1 && sx[i] > 0 && sx[i] < eye.w && sy[i] > 0 && sy[i] < eye.h, special = (i) => i === s.select || i === s.hover, score = (i) => (special(i) ? 1e6 : 0) + (s.lit?.has(i) ? 1e4 : 0) + (on[i] > 0.5 ? 1.35 : 1) * (sr[i] + near(i) * 5);
    const list = []; for (let i = 0; i < n; i++) if (shown(i) && (special(i) || s.lit?.has(i) || few || (!s.lit && near(i) > 0.42 && sr[i] > 1.9))) list.push(i);
    list.sort((a, b) => score(b) - score(a)); const want = new Set(); let left = s.lit ? Math.min(60, room + 10) : Math.min(60, room);
    for (const i of list) { if (!left) break; const l = this.place(s, i, special(i)); if (!l) continue; want.add(i); left--; this.spots.push(l); }
    pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round';
    for (const l of this.spots.reverse()) { const go = special(l.i) || s.lit?.has(l.i) || few ? 1 : Math.min(1, Math.max(0.25, (near(l.i) - 0.36) * 4)); on[l.i] += (go - on[l.i]) * k; if (Math.abs(go - on[l.i]) > 0.02) moving = true; else on[l.i] = go; this.write(pen, theme, l, on[l.i], special(l.i)); }
    for (let i = 0; i < n; i++) if (on[i] && !want.has(i)) on[i] = 0;
    return moving;
  }
  place({ scene, theme, eye, sx, sy, sr }, i, special) {
    const size = Math.max(11.5, Math.min(16, 10.5 + sr[i] * 0.22)) * theme.scale, weight = special || sr[i] > 14 ? theme.weight.title : theme.weight.medium, font = theme.font.ui, most = special ? Math.min(eye.w * 0.7, 280) : 150, text = clip(scene.titles[i], most, (t) => textWidth(t, size, font, weight)), w = textWidth(text, size, font, weight) + (special ? 16 : 4), h = size * 1.45 + (special ? 4 : 0);
    const x = Math.max(4, Math.min(eye.w - w - 4, sx[i] - w / 2)); for (const y of [sy[i] + sr[i] + 4, sy[i] - sr[i] - 4 - h]) if (special || this.boxes.cover(x, y, w, h, -1) === 0) { this.boxes.add(x, y, w, h); return { i, x, y, w, h, text, size, weight, font }; } return null;
  }
  write(pen, theme, l, alpha, special) {
    const css = (c, a = 1) => `rgba(${c.slice(0, 3).map((v) => Math.round(v * 255)).join(',')},${a})`, x = l.x + l.w / 2, y = l.y + l.h / 2; pen.globalAlpha = alpha; pen.font = `${l.weight} ${l.size}px ${l.font}`;
    if (special) { pen.fillStyle = css(theme.raised); pen.strokeStyle = css(theme.line); pen.lineWidth = 1; pen.beginPath(); pen.roundRect(l.x, l.y, l.w, l.h, 7); pen.fill(); pen.stroke(); } else { pen.strokeStyle = css(theme.bg, 0.92); pen.lineWidth = 3.5; pen.strokeText(l.text, x, y); }
    pen.fillStyle = css(special ? theme.ink : theme.ink2); pen.fillText(l.text, x, y); pen.globalAlpha = 1;
  }
}
