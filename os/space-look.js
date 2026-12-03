/* WARMTH 3D SPACE · 質感層（第四輪）
   不加模型、不加燈，只靠很便宜的 shader 與一個 draw call 的光暈，讓房間「有層次」：
     ① 接觸陰影＋牆面漸層（look）：每支不透明材質多算幾行——地板靠牆處、牆腳、牆角暗一點，牆面越往上越沉，
        像微縮模型拍照時的環境光遮蔽（AO）；外加一層很淡的世界座標污漬（大塊、低頻，看起來是舊、不是髒）。
        整頁共用一組 uniform（目前那一層的室內範圍與地板高度），換層時改值就好，不重新編譯。
     ② 燈的光暈（halos）：燈具、燭火、壁燈旁邊一圈柔和的暖光（加法混色的點精靈，一層一個 draw call），夜裡與地下室最明顯。
     ③ 燭火閃爍（flick）：暖色點光源與光暈一起輕輕閃，兩個頻率疊起來，不會規律到看得出來。
   材質依畫質重建（baker.requalify）之後要再呼叫一次 look()；已經處理過的材質會跳過。 */
let U = null;
/** 整頁共用的 uniform：uLkBox＝室內範圍（minX, minZ, maxX, maxZ，世界座標）；uLkP＝(地板 y, 強度, 牆高, 污漬強度)。 */
export function lookUniforms(T) {
  if (!U) U = { uLkBox: { value: new T.Vector4(-3.8, -3.1, 3.8, 3.1) }, uLkP: { value: new T.Vector4(0, 1, 3.2, 1) } };
  return U;
}
/** 換到某一層：box＝[[minX, minZ], [maxX, maxZ]]（世界座標的室內牆面）、floorY、牆高 h、強度 k（0＝關掉）、污漬 g。 */
export function lookAt(T, { box, floorY = 0, h = 3.2, k = 1, g = 1 }) {
  const u = lookUniforms(T);
  u.uLkBox.value.set(box[0][0], box[0][1], box[1][0], box[1][1]); u.uLkP.value.set(floorY, k, h, g);
}

const VERT_DECL = 'varying vec3 vLkW;\n';
const VERT_BODY = `
{ vec4 lkP = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  lkP = batchingMatrix * lkP;
#endif
#ifdef USE_INSTANCING
  lkP = instanceMatrix * lkP;
#endif
  vLkW = ( modelMatrix * lkP ).xyz; }
`;
const FRAG_DECL = `varying vec3 vLkW;
uniform vec4 uLkBox; uniform vec4 uLkP;
float lkH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float lkN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( lkH( i ), lkH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( lkH( i + vec2( 0.0, 1.0 ) ), lkH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
`;
const FRAG_BODY = `
if ( uLkP.y > 0.001 ) {
  vec3 lkNw = inverseTransformDirection( normal, viewMatrix );
  float h = vLkW.y - uLkP.x;
  float dx = min( vLkW.x - uLkBox.x, uLkBox.z - vLkW.x ), dz = min( vLkW.z - uLkBox.y, uLkBox.w - vLkW.z );
  float inr = smoothstep( -0.14, -0.04, min( dx, dz ) ) * smoothstep( -0.08, 0.0, h ) * ( 1.0 - smoothstep( uLkP.z + 0.05, uLkP.z + 0.4, h ) );
  float dw = max( min( dx, dz ), 0.0 ), dm = max( max( dx, dz ), 0.0 );
  float up = clamp( lkNw.y, 0.0, 1.0 ), vert = 1.0 - abs( lkNw.y );
  float isFloor = up * ( 1.0 - smoothstep( 0.12, 0.3, h ) );
  float aoF = 0.52 + 0.48 * smoothstep( 0.0, 0.95, dw );
  float aoW = ( 0.5 + 0.5 * smoothstep( 0.0, 0.6, h ) ) * ( 0.66 + 0.34 * smoothstep( 0.0, 0.9, dm ) );
  float onWall = 1.0 - smoothstep( 0.06, 0.2, dw );
  float grad = mix( 1.0, 0.8 + 0.2 * ( 1.0 - smoothstep( uLkP.z * 0.45, uLkP.z, h ) ), onWall * vert );
  float g = lkN( ( vLkW.xz + vLkW.y * vec2( 0.7, -0.4 ) ) * 1.3 ) * 0.6 + lkN( ( vLkW.zx - vLkW.y * 0.5 ) * 4.1 ) * 0.4;
  float grime = 1.0 - uLkP.w * 0.09 * smoothstep( 0.35, 0.85, g );
  float ao = mix( 1.0, aoF, isFloor ) * mix( 1.0, aoW, vert ) * grad * grime;
  outgoingLight *= mix( 1.0, ao, clamp( inr * uLkP.y, 0.0, 1.0 ) );
}
`;
/** 把 root 底下的不透明 PBR 材質都接上 ①（只做一次；透明、自發光家族、自訂 shader 跳過）。 */
export function look(T, root, opts = {}) {
  const u = lookUniforms(T), seen = new Set();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || o.userData.noLook) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      if (!m || seen.has(m)) return; seen.add(m);
      if (m.userData.look || !m.isMeshStandardMaterial || m.transparent || m.userData.fam === 'emis' || m.userData.noLook) return;
      if (opts.skip && opts.skip(m, o)) return;
      const prev = m.onBeforeCompile, k0 = m.customProgramCacheKey.call(m);
      m.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uLkBox = u.uLkBox; sh.uniforms.uLkP = u.uLkP;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_DECL).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DECL).replace('#include <opaque_fragment>', FRAG_BODY + '#include <opaque_fragment>');
      };
      m.customProgramCacheKey = () => k0 + '|look4';
      m.userData.look = true; m.needsUpdate = true;
    });
  });
}

/* ───────────────────────── ② 光暈 ───────────────────────── */
let HT = null;
function haloTex(T) {
  if (HT) return HT;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.5, 'rgba(255,255,255,.14)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  HT = new T.CanvasTexture(c); if (T.SRGBColorSpace) HT.colorSpace = T.SRGBColorSpace; return HT;
}
const WARM_SKIP = /sky|win|screen|moon|neon|tv|monitor|lcd|aqua|sea|caus|water|ice/i;
/** 在模型裡找燈（自發光、暖色、小件）：在每一盞的中心放一個看不見的標記 halo（跟著家具／牆移動）。要在 baker 合併之前呼叫。
    o.child＝標記掛在模型最上層的子節點（建築殼：子節點會被搬到各面牆的群組裡）；否則掛在模型本身。 */
export function markGlow(T, model, o = {}) {
  model.updateMatrixWorld(true);
  const bb = new T.Box3(), sz = new T.Vector3(), c = new T.Vector3(), out = [];
  model.traverse((m) => {
    if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
    const mt = m.material, mn = m.userData.mn || mt.name || '';
    if (!/^emissive_|flame|candle|bulb|fire/i.test(mn + ' ' + m.name) || WARM_SKIP.test(mn + ' ' + m.name)) return;
    if (!mt.emissive || mt.emissiveIntensity <= 0) return;
    const e = mt.emissive; if (e.r < e.b * 1.05 && !o.cool) return;   // 冷光（月亮、霓虹藍）不加暖暈
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    bb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); bb.getSize(sz); if (Math.max(sz.x, sz.y, sz.z) > (o.max || 0.9)) return;
    bb.getCenter(c);
    if (out.some((p) => p.w.distanceTo(c) < (o.merge || 0.28))) return;   // 一盞燭台的六根蠟燭：一圈暈就好
    let host = model; if (o.child) { let p = m; while (p.parent && p.parent !== model) p = p.parent; host = p.parent === model ? p : model; }
    const mk = new T.Object3D(); mk.name = 'halo'; mk.position.copy(host.worldToLocal(c.clone())); mk.userData.haloCol = '#' + e.getHexString(); host.add(mk); out.push({ w: c.clone(), mk });
  });
  return out.map((x) => x.mk);
}
/** 一層樓的光暈：markers＝markGlow 放的標記（或 { position, userData }）＋固定的點（世界座標）。回傳 { update(dt, t, night, aw, base), refresh() }。 */
export function halos(T, parent, { root, fixed = [], size = 0.85, base = [0.22, 0.75] } = {}) {
  let marks = [];
  const pos = new Float32Array(96 * 3), col = new Float32Array(96 * 3), geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setDrawRange(0, 0);
  const mat = new T.PointsMaterial({ map: haloTex(T), size, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.5, fog: false });
  mat.userData.w3dKeep = true;
  const pts = new T.Points(geo, mat); pts.name = 'halos'; pts.frustumCulled = false; pts.renderOrder = 8; pts.userData.noPick = true; pts.userData.noSnap = true; parent.add(pts);
  const C0 = new T.Color(), V = new T.Vector3();
  function refresh() {
    marks = []; if (root) root.traverse((o) => { if (o.name === 'halo' && o.userData.haloCol) marks.push(o); });
    fixed.forEach((f) => marks.push({ fixed: f }));
    marks = marks.slice(0, 96); geo.setDrawRange(0, marks.length);
  }
  refresh();
  return {
    points: pts, refresh,
    update(dt, t, night, aw, k = 1, calm = false) {
      const on = marks.length > 0 && aw > 0.02; pts.visible = on; if (!on) return;
      mat.opacity = (base[0] + (base[1] - base[0]) * night) * aw * k;
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i];
        if (m.fixed) { V.set(m.fixed[0], m.fixed[1], m.fixed[2]); C0.set(m.fixed[3] || '#ffc88a'); }
        else { let vis = true; for (let p = m; p; p = p.parent) if (!p.visible) { vis = false; break; } m.getWorldPosition(V); C0.set(m.userData.haloCol); if (!vis) C0.setRGB(0, 0, 0); }
        const f = calm ? 1 : flick(t, i);
        pos[i * 3] = V.x; pos[i * 3 + 1] = V.y; pos[i * 3 + 2] = V.z; col[i * 3] = C0.r * f; col[i * 3 + 1] = C0.g * f; col[i * 3 + 2] = C0.b * f;
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    },
    dispose() { parent.remove(pts); geo.dispose(); mat.dispose(); }
  };
}
/** ③ 燭火閃爍：1 附近、±6% 左右，兩個頻率疊加＋偶爾一下暗。 */
export function flick(t, i) {
  const a = Math.sin(t * 7.3 + i * 2.1) * Math.sin(t * 3.1 + i * 1.3), b = Math.sin(t * 13.7 + i * 0.7);
  return 1 + a * 0.05 + b * 0.02 - Math.max(0, Math.sin(t * 0.9 + i * 3.3) - 0.93) * 1.2;
}
