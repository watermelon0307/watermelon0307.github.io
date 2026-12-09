/* 人格調香室的 3D 香水（os/persona-3d.js，ES module；persona.js 需要時才 import）
 * window.PS3D：
 *   .attach(el)      把唯一那張 3D 畫布搬進 el（調配台的大瓶、裝瓶台都是同一張；搬走就停在新位置畫）
 *   .set(rc)         換配方：液體分層、瓶型、金飾、瓶蓋顏色都照配方
 *   .detach()        收起來（不畫，不耗電）
 * - 瓶身輪廓和 2D 小圖共用 PSBottles.SHAPES（140×200 的畫布座標），所以列表裡的小瓶和 3D 大瓶是同一只
 * - 液體：瓶身縮小一圈的同形狀，著色器照高度分層（下＝基調、中＝中調、上＝前調），液面在世界座標裡永遠水平、會輕輕晃
 * - 玻璃用 MeshPhysicalMaterial 的 transmission（真的會折射瓶裡的液體），外面再套一層菲涅耳描邊，淺色背景上也看得出玻璃；金飾是金屬材質，珍珠有虹彩
 * - 手指左右拖可以轉瓶子；放手一下就自己慢慢轉；頁面藏起來或畫布不在畫面上就不畫
 * - 開不了 WebGL：PS3D.ok = false，persona.js 照舊用 2D 的 SVG 瓶子 */
import * as T from '../vendor/three/three.min.js';

const P = window.YWPersona, B = window.PSBottles;
const S = 1 / 50, X = (x) => (x - 70) * S, Y = (y) => (120 - y) * S, L = (v) => v * S;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

let R = null, scene, cam, canvas, host = null, root = null, shadow = null, raf = 0, tPrev = 0, tAll = 0;
let built = '', rcCur = null, yaw = -0.5, vel = 0, drag = null, idleAt = 0, fitBox = null;
const MAT = {};

function init() {
  canvas = document.createElement('canvas'); canvas.className = 'ps-3d';
  try {
    R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'default' });
  } catch (e) { return false; }
  R.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  R.setClearColor(0x000000, 0);
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  R.outputColorSpace = T.SRGBColorSpace;
  scene = new T.Scene();
  const pm = new T.PMREMGenerator(R);
  scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;
  const key = new T.DirectionalLight(0xfff1e6, 1.6); key.position.set(-2, 4, 3); scene.add(key);
  const rim = new T.DirectionalLight(0xffd6e6, 1.2); rim.position.set(3, 1.5, -2.5); scene.add(rim);
  scene.add(new T.HemisphereLight(0xfff6f0, 0xe8c9d4, 0.5));
  cam = new T.PerspectiveCamera(26, 1, 0.1, 50);
  materials();
  shadow = makeShadow(); scene.add(shadow);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stop(); PS3D.ok = false; document.dispatchEvent(new CustomEvent('ps3d-lost')); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });
  return true;
}

function materials() {
  MAT.glass = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.35, ior: 1.46, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1, envMapIntensity: 1.3 });
  MAT.facet = MAT.glass.clone(); MAT.facet.flatShading = true; MAT.facet.thickness = 0.6;
  MAT.gold = new T.MeshStandardMaterial({ color: 0xe9c46f, metalness: 1, roughness: 0.26, envMapIntensity: 1.25 });
  MAT.wire = new T.MeshStandardMaterial({ color: 0xe9c46f, metalness: 1, roughness: 0.3, wireframe: true });
  MAT.pearl = new T.MeshPhysicalMaterial({ color: 0xfff6f3, roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.85, iridescenceIOR: 1.6, sheen: 0.6, sheenColor: new T.Color('#ffd9e6') });
  MAT.satin = new T.MeshPhysicalMaterial({ color: new T.Color('#f2b1c3'), roughness: 0.5, sheen: 1, sheenColor: new T.Color('#ffe6ee'), sheenRoughness: 0.35 });
  MAT.leaf = new T.MeshStandardMaterial({ color: new T.Color('#9fc49a'), roughness: 0.6 });
  MAT.jewel = new T.MeshPhysicalMaterial({ color: new T.Color('#e5809e'), roughness: 0.05, transmission: 0.5, thickness: 0.2, ior: 1.7, clearcoat: 1 });
  MAT.tint = new T.MeshPhysicalMaterial({ color: 0xffc8da, roughness: 0.04, transmission: 0.9, thickness: 0.5, ior: 1.5, clearcoat: 1, attenuationColor: new T.Color('#ffc8da'), attenuationDistance: 0.5 });
  MAT.tintFacet = MAT.tint.clone(); MAT.tintFacet.flatShading = true;
  MAT.rim = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uEdge: { value: new T.Color('#8f6479') } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uEdge; varying vec3 vN; varying vec3 vV;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        gl_FragColor = vec4(uEdge, clamp(f * 0.62, 0.0, 0.62));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  MAT.liquid = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      uCol: { value: Array.from({ length: 8 }, () => new T.Color()) },
      uStop: { value: new Array(8).fill(1) },
      uN: { value: 1 }, uFill: { value: 0 }, uBot: { value: -1 }, uTime: { value: 0 }
    },
    vertexShader: `
      varying vec3 vW; varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vec4 mv = viewMatrix * w; vV = -mv.xyz; vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uCol[8]; uniform float uStop[8]; uniform int uN; uniform float uFill; uniform float uBot; uniform float uTime;
      varying vec3 vW; varying vec3 vN; varying vec3 vV;
      void main() {
        float surf = uFill + sin(vW.x * 5.0 + uTime * 1.7) * 0.012 + sin(vW.z * 6.0 + uTime * 1.3) * 0.01;
        if (vW.y > surf) discard;
        float t = clamp((vW.y - uBot) / max(uFill - uBot, 0.001), 0.0, 1.0);
        vec3 c = uCol[0];
        for (int i = 1; i < 8; i++) { if (i < uN) c = mix(c, uCol[i], smoothstep(uStop[i] - 0.012, uStop[i] + 0.012, t)); }
        if (!gl_FrontFacing) { gl_FragColor = vec4(mix(c, vec3(1.0), 0.22), 1.0); }
        else {
          vec3 n = normalize(vN), v = normalize(vV);
          float fr = pow(1.0 - abs(dot(n, v)), 2.0);
          float lam = 0.62 + 0.38 * max(dot(n, normalize(vec3(-0.45, 0.6, 0.65))), 0.0);
          vec3 col = c * lam * (0.9 + 0.2 * (1.0 - fr)) + fr * 0.18 + smoothstep(0.035, 0.0, surf - vW.y) * 0.3;
          gl_FragColor = vec4(col, 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function makeShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(110,60,80,.42)'); gr.addColorStop(1, 'rgba(110,60,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const m = new T.Mesh(new T.PlaneGeometry(2.4, 0.9), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1;
  return m;
}

// ---------- 小工具 ----------
function mesh(geo, mat, x, y, z) { const m = new T.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); return m; }
function v3(x, y, z) { return new T.Vector3(X(x), Y(y), L(z || 0)); }
function tube(pts, r, closed) { return new T.TubeGeometry(new T.CatmullRomCurve3(pts, !!closed), Math.max(16, pts.length * 10), L(r), 8, !!closed); }
// SVG 路徑（M L H V C Q Z，大小寫都可）→ THREE.Shape（已換成世界座標）
function shapeOf(d) {
  const tk = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g), sh = new T.Shape();
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  const isN = (t) => !/^[a-zA-Z]$/.test(t), n = () => parseFloat(tk[i++]);
  while (i < tk.length) {
    if (!isN(tk[i])) cmd = tk[i++]; else if (cmd === 'M') cmd = 'L'; else if (cmd === 'm') cmd = 'l';
    const rel = cmd === cmd.toLowerCase(), ox = rel ? x : 0, oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case 'M': x = ox + n(); y = oy + n(); sx = x; sy = y; sh.moveTo(X(x), Y(y)); break;
      case 'L': x = ox + n(); y = oy + n(); sh.lineTo(X(x), Y(y)); break;
      case 'H': x = ox + n(); sh.lineTo(X(x), Y(y)); break;
      case 'V': y = oy + n(); sh.lineTo(X(x), Y(y)); break;
      case 'C': { const a = ox + n(), b = oy + n(), c = ox + n(), e = oy + n(); x = ox + n(); y = oy + n(); sh.bezierCurveTo(X(a), Y(b), X(c), Y(e), X(x), Y(y)); break; }
      case 'Q': { const a = ox + n(), b = oy + n(); x = ox + n(); y = oy + n(); sh.quadraticCurveTo(X(a), Y(b), X(x), Y(y)); break; }
      case 'Z': x = sx; y = sy; sh.closePath(); break;
      default: i++;
    }
  }
  return sh;
}
function extrude(sh, depth, bt, bs, seg, curve) {
  const g = new T.ExtrudeGeometry(sh, { depth: L(depth), bevelEnabled: true, bevelThickness: L(bt), bevelSize: L(bs), bevelSegments: seg, curveSegments: curve || 40 });
  g.translate(0, 0, -L(depth) / 2); g.computeVertexNormals();
  return g;
}
function shrink(geo, sx, sy, sz) {
  const g = geo.clone(); g.computeBoundingBox(); const c = new T.Vector3(); g.boundingBox.getCenter(c);
  g.translate(-c.x, -c.y, -c.z); g.scale(sx, sy, sz); g.translate(c.x, c.y, c.z); return g;
}
function pearlsAlong(pts, n, r, grp) {
  const curve = new T.CatmullRomCurve3(pts), geo = new T.SphereGeometry(L(r), 14, 10);
  for (let i = 0; i <= n; i++) { const p = curve.getPoint(i / n); grp.add(mesh(geo, MAT.pearl, p.x, p.y, p.z)); }
}
function ringOf(geo, mat, count, rad, y, grp, cx) {
  for (let i = 0; i < count; i++) { const a = i / count * Math.PI * 2; grp.add(mesh(geo, mat, (cx || 0) + Math.cos(a) * rad, y, Math.sin(a) * rad)); }
}
function cyl(rt, rb, h, x, y, mat, seg) { return mesh(new T.CylinderGeometry(L(rt), L(rb), L(h), seg || 40), mat || MAT.gold, X(x), Y(y), 0); }

// ---------- 六只瓶子：回傳 { g: 群組, body: 會裝液體的玻璃, fill: 液面世界高度, sq: 液體縮小比例 } ----------
const BUILD = {
  shell() {
    const g = new T.Group(), D = 26, BT = 6, zf = L(D / 2 + BT);
    const body = mesh(extrude(shapeOf(B.SHAPES.shell.body), D, BT, 4, 5), MAT.glass); g.add(body);
    g.add(cyl(8, 8, 30, 70, 77, MAT.glass, 28)); g.add(cyl(13, 13, 10, 70, 89));
    ringOf(new T.SphereGeometry(L(1.8), 10, 8), MAT.pearl, 16, L(13.6), Y(85), g);
    const vs = B.SHELL_VALLEYS, hinge = v3(70, 184);
    [1, -1].forEach((sd) => vs.forEach((v, i) => {
      if (!i || i === vs.length - 1) return;
      const end = new T.Vector3(X(v[0]), Y(v[1]), sd * zf * 0.55), mid = hinge.clone().lerp(end, 0.5); mid.z = sd * (zf + L(1.5)); hinge.z = sd * zf * 0.6;
      g.add(mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(hinge.clone(), mid, end), 14, L(0.9), 6), MAT.gold));
    }));
    const foot = cyl(20, 25, 8, 70, 193); foot.scale.z = 0.6; g.add(foot);
    g.add(cyl(12, 8, 6, 70, 63)); g.add(mesh(new T.SphereGeometry(L(16), 40, 28), MAT.pearl, X(70), Y(44), 0));
    g.add(mesh(new T.ConeGeometry(L(2.6), L(11), 16), MAT.gold, X(70), Y(24), 0));
    return { g, body, fill: Y(100), sq: [0.86, 0.88, 0.7] };
  },
  heart() {
    const g = new T.Group(), D = 22, BT = 9, zf = L(D / 2 + BT);
    const body = mesh(extrude(shapeOf(B.SHAPES.heart.body), D, BT, 6, 7), MAT.glass); g.add(body);
    g.add(cyl(7, 7, 34, 70, 81, MAT.glass, 28)); g.add(cyl(12, 12, 10, 70, 91));
    pearlsAlong([v3(36, 122, zf * 50 - 2), v3(52, 140, zf * 50), v3(70, 150, zf * 50 + 0.5), v3(88, 140, zf * 50), v3(104, 122, zf * 50 - 2)], 12, 2, g);
    const loop = new T.TorusGeometry(L(7), L(2.6), 10, 28);
    [-1, 1].forEach((sd) => {
      const m = mesh(loop, MAT.satin, X(70 + sd * 9), Y(88), L(13)); m.scale.set(1.4, 0.85, 0.6); m.rotation.z = -sd * 0.35; g.add(m);
      const tl = mesh(new T.BoxGeometry(L(4), L(20), L(1.4)), MAT.satin, X(70 + sd * 6), Y(103), zf + L(0.8)); tl.rotation.z = sd * 0.42; g.add(tl);
    });
    g.add(mesh(new T.SphereGeometry(L(4.2), 16, 12), MAT.satin, X(70), Y(90), L(13.5)));
    g.add(mesh(new T.SphereGeometry(L(2.6), 14, 10), MAT.gold, X(70), Y(187), 0));
    g.add(cyl(10, 7, 6, 70, 63));
    const st = mesh(extrude(shapeOf('M70 58C64 50 50 46 50 36c0-10 13-13 20-4 7-9 20-6 20 4 0 10-14 14-20 22z'), 6, 3, 2, 4, 28), MAT.tint); g.add(st);
    return { g, body, fill: Y(104), sq: [0.86, 0.88, 0.66] };
  },
  atomizer() {
    const g = new T.Group(), cx = X(58);
    const body = mesh(new T.SphereGeometry(L(40), 56, 40), MAT.glass, cx, Y(140), 0); g.add(body);
    g.add(cyl(6, 6, 18, 58, 96, MAT.glass, 24)); g.add(cyl(12, 12, 12, 58, 98));
    const dome = mesh(new T.SphereGeometry(L(9), 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), MAT.gold, cx, Y(92), 0); dome.scale.y = 1.35; g.add(dome);
    const noz = cyl(2, 2, 12, 44, 82); noz.rotation.z = Math.PI / 2; g.add(noz);
    g.add(mesh(new T.TubeGeometry(new T.CubicBezierCurve3(v3(69, 96), v3(86, 97, 4), v3(94, 86, 6), v3(104, 86, 2)), 30, L(1.3), 8), MAT.gold));
    const bulb = mesh(new T.SphereGeometry(L(13), 32, 24), MAT.satin, X(114), Y(94), L(2)); bulb.scale.set(1, 1.3, 1); bulb.rotation.z = -0.3; g.add(bulb);
    const net = mesh(new T.SphereGeometry(L(13.5), 10, 8), MAT.wire, X(114), Y(94), L(2)); net.scale.copy(bulb.scale); net.rotation.z = -0.3; g.add(net);
    g.add(cyl(0.7, 0.7, 20, 116, 120)); g.add(mesh(new T.SphereGeometry(L(3.6), 16, 12), MAT.gold, X(116), Y(131), 0));
    g.add(mesh(new T.ConeGeometry(L(6), L(22), 18, 1, true), MAT.gold, X(116), Y(145), 0));
    const band = mesh(new T.TorusGeometry(L(39.6), L(1.3), 8, 80), MAT.gold, cx, Y(134), 0); band.rotation.x = Math.PI / 2; g.add(band);
    ringOf(new T.SphereGeometry(L(1.9), 10, 8), MAT.pearl, 36, L(41), Y(141), g, cx);
    g.add(cyl(22, 26, 10, 58, 184));
    return { g, body, fill: Y(112), sq: [0.9, 0.9, 0.9] };
  },
  crystal() {
    const g = new T.Group(), D = 30, zf = L(D / 2 + 5);
    const body = mesh(extrude(shapeOf(B.SHAPES.crystal.body), D, 5, 5, 1, 1), MAT.facet); g.add(body);
    g.add(cyl(8, 8, 18, 70, 85, MAT.glass, 8)); g.add(cyl(12, 12, 9, 70, 90, MAT.gold, 8));
    const st = mesh(new T.OctahedronGeometry(1, 0), MAT.tintFacet, X(70), Y(40), 0); st.scale.set(L(15), L(30), L(15)); st.rotation.y = Math.PI / 8; g.add(st);
    g.add(cyl(10, 10, 9, 70, 72, MAT.gold, 8));
    g.add(mesh(new T.BoxGeometry(L(58), L(8), L(40)), MAT.gold, X(70), Y(187), 0));
    const bead = new T.SphereGeometry(L(2.6), 14, 10);
    [[40, 92], [100, 92], [116, 112], [116, 160], [100, 182], [40, 182], [24, 160], [24, 112]].forEach((c) => [1, -1].forEach((sd) => {
      g.add(mesh(bead, MAT.gold, X(c[0]), Y(c[1]), sd * L(D / 2 + 2)));
    }));
    return { g, body, fill: Y(104), sq: [0.86, 0.88, 0.72] };
  },
  urn() {
    const g = new T.Group(), prof = [[0, 176], [12, 176], [24, 172], [34, 162], [39, 148], [40, 132], [38, 118], [32, 108], [22, 102], [14, 97], [10, 90], [10, 84]];
    const body = mesh(new T.LatheGeometry(prof.map((p) => new T.Vector2(L(p[0]), Y(p[1]))), 64), MAT.glass); g.add(body);
    const rim = mesh(new T.TorusGeometry(L(11), L(2.2), 10, 40), MAT.gold, 0, Y(83), 0); rim.rotation.x = Math.PI / 2; g.add(rim);
    const hp = [[53, 103], [40, 99], [27, 103], [22, 116], [27, 127], [33, 128], [34, 122], [30, 120]];
    [1, -1].forEach((sd) => g.add(mesh(tube(hp.map((p) => v3(sd > 0 ? p[0] : 140 - p[0], p[1])), 1.9), MAT.gold)));
    const rAt = (y) => { for (let i = 1; i < prof.length; i++) { const a = prof[i - 1], b = prof[i]; if ((y - a[1]) * (y - b[1]) <= 0) return a[0] + (b[0] - a[0]) * (y - a[1]) / ((b[1] - a[1]) || 1); } return 30; };
    const gp = [];
    for (let a = -64; a <= 64; a += 8) { const y = 114 + 12 * (1 - (a / 64) * (a / 64)), r = rAt(y) + 1.2, t = a * Math.PI / 180; gp.push(new T.Vector3(L(r * Math.sin(t)), Y(y), L(r * Math.cos(t)))); }
    pearlsAlong(gp, 16, 1.6, g);
    [0, 0.5, 1].forEach((u) => {
      const p = new T.CatmullRomCurve3(gp).getPoint(u), big = u === 0.5;
      g.add(mesh(new T.SphereGeometry(L(big ? 5 : 4.2), 18, 14), MAT.satin, p.x, p.y + L(1), p.z + L(0.8)));
      const lf = mesh(new T.SphereGeometry(L(3), 10, 8), MAT.leaf, p.x + L(4), p.y - L(2), p.z + L(0.3)); lf.scale.set(1.4, 0.6, 0.5); g.add(lf);
    });
    g.add(mesh(new T.LatheGeometry([[0, 193], [20, 193], [19, 187], [11, 183], [10, 176], [0, 176]].map((p) => new T.Vector2(L(p[0]), Y(p[1]))), 48), MAT.gold));
    g.add(mesh(new T.SphereGeometry(L(13), 36, 28), MAT.tint, X(70), Y(64), 0));
    g.add(cyl(8, 6, 6, 70, 78)); g.add(mesh(new T.ConeGeometry(L(6), L(22), 24), MAT.gold, X(70), Y(41), 0));
    g.add(mesh(new T.SphereGeometry(L(2.4), 12, 10), MAT.gold, X(70), Y(29), 0));
    return { g, body, fill: Y(110), sq: [0.88, 0.9, 0.88] };
  },
  medal() {
    const g = new T.Group(), D = 18, BT = 8, zf = L(D / 2 + BT), sh = new T.Shape();
    sh.absellipse(0, Y(130), L(38), L(46), 0, Math.PI * 2, false, 0);
    const body = mesh(extrude(sh, D, BT, 4, 6, 64), MAT.glass); g.add(body);
    g.add(cyl(7, 7, 24, 70, 76, MAT.glass, 24));
    const ell = (rx, ry, z) => { const p = []; for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; p.push(new T.Vector3(L(rx * Math.cos(a)), Y(130) + L(ry * Math.sin(a)), z)); } return p; };
    [1, -1].forEach((sd) => {
      g.add(mesh(tube(ell(39, 47, sd * (zf - L(3))), 2.8, true), MAT.gold));
      g.add(mesh(tube(ell(33, 41, sd * (zf - L(0.5))), 0.7, true), MAT.gold));
    });
    const bead = new T.SphereGeometry(L(1.5), 10, 8);
    ell(39, 47, zf + L(0.2)).forEach((p, i) => { if (i % 3 === 0) g.add(mesh(bead, MAT.pearl, p.x, p.y, p.z)); });
    const crest = mesh(new T.CircleGeometry(L(13), 12, Math.PI * 0.12, Math.PI * 0.76), MAT.gold, X(70), Y(92), zf - L(1)); crest.material = MAT.gold.clone(); crest.material.side = T.DoubleSide; g.add(crest);
    const arc = new T.TorusGeometry(L(8), L(1.5), 6, 18, Math.PI * 1.2);
    [[27, 122, 0.9], [27, 138, -0.9 - Math.PI * 0.2], [113, 122, Math.PI - 0.9 - Math.PI * 0.2], [113, 138, Math.PI + 0.9]].forEach((c) => { const m = mesh(arc, MAT.gold, X(c[0]), Y(c[1]), 0); m.rotation.z = c[2]; g.add(m); });
    [-1, 1].forEach((sd) => { const f = cyl(2, 3, 16, 70 + sd * 10, 185); f.rotation.z = sd * 0.5; g.add(f); });
    const band = mesh(new T.CylinderGeometry(L(12), L(12), L(9), 40, 1, true), MAT.gold.clone(), X(70), Y(60), 0); band.material.side = T.DoubleSide; g.add(band);
    const spike = new T.ConeGeometry(L(2.6), L(12), 12), tip = new T.SphereGeometry(L(2), 12, 10);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a) * L(11), z = Math.sin(a) * L(11); g.add(mesh(spike, MAT.gold, x, Y(49), z)); g.add(mesh(tip, MAT.pearl, x, Y(42), z)); }
    g.add(mesh(new T.SphereGeometry(L(3.2), 18, 14), MAT.jewel, X(70), Y(60), L(12.5)));
    return { g, body, fill: Y(96), sq: [0.88, 0.9, 0.62] };
  }
};

let cur = null, liquid = null;
const FIN = { gold: ['#e9c46f', 0.26], rose: ['#e9ab98', 0.28], pearl: ['#dcd9e8', 0.22] };

function rebuild(id) {
  if (root) { scene.remove(root); root.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
  cur = (BUILD[id] || BUILD.shell)(); root = cur.g; built = id;
  const glassy = [];
  root.traverse((o) => { if (o.isMesh && (o.material === MAT.glass || o.material === MAT.facet)) glassy.push(o); });
  glassy.forEach((o) => { const r = new T.Mesh(o.geometry, MAT.rim); r.scale.setScalar(1.004); r.renderOrder = 3; o.add(r); });
  const lg = shrink(cur.body.geometry, cur.sq[0], cur.sq[1], cur.sq[2]);
  liquid = new T.Mesh(lg, MAT.liquid); liquid.position.copy(cur.body.position); liquid.renderOrder = 0;
  root.add(liquid);
  scene.add(root);
  root.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(root); fitBox = box;
  lg.computeBoundingBox();
  MAT.liquid.uniforms.uBot.value = lg.boundingBox.min.y + cur.body.position.y;
  MAT.liquid.uniforms.uFill.value = cur.fill;
  shadow.position.set((box.min.x + box.max.x) / 2, box.min.y - 0.005, 0);
  fit();
}

function paint(rc) {
  const lay = B.layers(P, rc), u = MAT.liquid.uniforms, tot = lay.reduce((s, x) => s + x.pct, 0) || 1;
  let acc = 0;
  lay.slice(0, 8).forEach((x, i) => { u.uCol.value[i].set(x.c); u.uStop.value[i] = acc / tot; acc += x.pct; });
  u.uN.value = Math.max(1, Math.min(8, lay.length));
  const tint = new T.Color(P.colorOf(rc)).lerp(new T.Color('#ffffff'), 0.25);
  MAT.tint.color.copy(tint); MAT.tint.attenuationColor.copy(tint); MAT.tintFacet.color.copy(tint); MAT.tintFacet.attenuationColor.copy(tint);
  const f = FIN[rc.finish] || FIN.gold;
  [MAT.gold, MAT.wire].forEach((m) => { m.color.set(f[0]); m.roughness = f[1]; });
  root && root.traverse((o) => { if (o.material && o.material !== MAT.gold && o.material.metalness === 1 && !o.material.wireframe) { o.material.color.set(f[0]); o.material.roughness = f[1]; } });
}

function fit() {
  if (!host || !fitBox) return;
  const w = host.clientWidth || 150, h = host.clientHeight || 210;
  R.setSize(w, h, false); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  cam.aspect = w / h;
  const c = new T.Vector3(); fitBox.getCenter(c);
  const sz = new T.Vector3(); fitBox.getSize(sz);
  const rad = Math.max(sz.x, sz.z) * 0.5, tan = Math.tan(cam.fov * Math.PI / 360);
  const dist = Math.max((sz.y / 2) / tan, (rad * 1.1) / (tan * cam.aspect)) * 1.08 + rad;
  cam.position.set(0, c.y + dist * 0.16, dist); cam.lookAt(0, c.y - sz.y * 0.01, 0);
  cam.updateProjectionMatrix();
}

// ---------- 手勢 ----------
function down(e) { drag = { x: e.clientX, t: performance.now() }; vel = 0; try { canvas.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } }
function move(e) {
  if (!drag) return; const dx = e.clientX - drag.x, now = performance.now(), dt = Math.max(1, now - drag.t);
  yaw += dx * 0.012; vel = dx * 0.012 / (dt / 1000); drag = { x: e.clientX, t: now }; e.preventDefault();
}
function up() { if (drag) { drag = null; idleAt = performance.now(); vel = Math.max(-8, Math.min(8, vel)); } }

function frame() {
  raf = 0;
  if (!host || !host.isConnected || document.hidden) return;
  const now = performance.now(), dt = Math.min((now - (tPrev || now)) / 1000, 0.05); tPrev = now; tAll += dt; const t = tAll;
  if (!drag) {
    yaw += vel * dt; vel *= Math.pow(0.04, dt);
    if (!RM && Math.abs(vel) < 0.3 && performance.now() - idleAt > 1600) yaw += 0.32 * dt;
  }
  if (root) { root.rotation.y = yaw; root.rotation.z = RM ? 0 : Math.sin(t * 0.9) * 0.025; }
  MAT.liquid.uniforms.uTime.value = RM ? 0 : t;
  R.render(scene, cam);
  loop();
}
function loop() { if (!raf && host) raf = requestAnimationFrame(frame); }
function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }

const PS3D = {
  ok: false,
  attach(el) {
    if (!PS3D.ok || !el) return false;
    host = el; el.textContent = ''; el.appendChild(canvas); el.classList.add('is3d');
    if (rcCur) PS3D.set(rcCur); fit(); tPrev = 0; loop();
    return true;
  },
  detach() { stop(); if (canvas.parentNode) canvas.parentNode.removeChild(canvas); host = null; },
  set(rc) {
    if (!PS3D.ok) return; rcCur = P.norm(rc);
    if (built !== rcCur.bottle) { const keep = yaw; rebuild(rcCur.bottle); yaw = keep; }
    paint(rcCur); loop();
  },
  spin(v) { vel = v || 6; idleAt = performance.now(); loop(); }
};
window.PS3D = PS3D;
PS3D.ok = !!(P && B && init());
if (PS3D.ok) { try { rebuild('shell'); } catch (e) { PS3D.ok = false; console.warn('[ps3d]', e); } }
addEventListener('resize', () => { if (host) fit(); });
document.dispatchEvent(new CustomEvent('ps3d-ready'));
