/* 月夜狼人 · 3D 村莊棋盤（建在 os/w3d.js 上，原生 ES module，由 werewolf.js 需要時才載入）
 *
 * 桌子中央那座「黑荊棘村莊」是一個真的有景深的 3D 場景：
 * 把村莊的插畫（assets/werewolf/blackthorn/village.webp）配上一張深度格點（depth.bin），還原成一片立體浮雕，
 * 相機放在插畫原本的視角上，所以正面看和插畫一模一樣；鏡頭緩緩擺動時，教堂、屋頂、樹與前景的路牌會各自錯開。
 * 上面再加幾樣會動的東西：窗戶與路燈的火光閃爍、飄在村裡的螢火、可以放在任何位置的月亮，以及白天／夜晚的色調漸變。
 *
 * 玩家的頭像、號碼、標記、票數仍然是 werewolf.js 的 DOM；發牌與翻牌也是原本的流程（卡面由 os/werewolf-cards.js 畫）。
 * 這個檔案只收到「現在是白天還是夜晚」與座位在畫面上的位置（用來把月亮放在兩個座位之間），
 * 任何人的身份、誰活著、誰被選中都不會進來，所以不可能從場景的動畫看出隱藏資訊。
 *
 * WW3D.mount(host, { phase:'night'|'day', seats() → [{ x, y, sz }]（host 父層的像素座標）, onSlow() }) → ctl
 *   ctl.ready            Promise（素材載完、第一幀畫完）
 *   ctl.phase(name, ms)  晝夜漸變（不重新載入）
 *   ctl.relayout()       座位重新排過之後呼叫（月亮跟著移動）
 *   ctl.dispose()
 */
import W3D from './w3d.js';

const T = W3D.T, A = W3D.anim;
const BASE = new URL('../assets/werewolf/blackthorn/', import.meta.url).href;
const BG = '#121829';
const D2R = Math.PI / 180;

function loadImage(url) {
  return new Promise((res, rej) => { const img = new Image(); img.decoding = 'async'; img.onload = () => res(img); img.onerror = () => rej(new Error('載不到圖：' + url)); img.src = url; });
}
function texFrom(img) {
  const t = new T.Texture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = W3D.Q.anisotropy || 4; t.needsUpdate = true; return t;
}
async function loadVillage(low) {
  const [meta, buf, img, moon] = await Promise.all([
    fetch(BASE + 'village.json').then((r) => { if (!r.ok) throw new Error('village.json ' + r.status); return r.json(); }),
    fetch(BASE + 'depth.bin').then((r) => { if (!r.ok) throw new Error('depth.bin ' + r.status); return r.arrayBuffer(); }),
    loadImage(BASE + (low ? 'village-1k.webp' : 'village.webp')),
    loadImage(BASE + 'moon.webp').catch(() => null)
  ]);
  const depth = new Uint16Array(buf);
  if (depth.length !== meta.gw * meta.gh) throw new Error('深度格點的大小不對');
  return { meta, depth, img, moon };
}

// 深度格點 → 浮雕網格。每個格點沿著它在插畫上的那條視線退到該有的深度，再轉進世界座標（地面是 y＝0、棋盤中心在原點、棋盤半徑約 1）
function reliefGeometry(meta, depth, step) {
  const { gw, gh, w, h, f } = meta, lo = meta.inv[0], hi = meta.inv[1], R = meta.rot, O = meta.origin;
  const nx = Math.floor((gw - 1) / step) + 1, ny = Math.floor((gh - 1) / step) + 1;
  const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), sky = new Float32Array(nx * ny);
  let k = 0, q = 0, n = 0;
  for (let j = 0; j < ny; j++) {
    const gj = Math.min(gh - 1, j * step), py = gj / (gh - 1) * (h - 1);
    for (let i = 0; i < nx; i++) {
      const gi = Math.min(gw - 1, i * step), px = gi / (gw - 1) * (w - 1);
      const dn = depth[gj * gw + gi] / 65535, z = 1 / (lo + dn * (hi - lo));
      sky[n++] = 1 - Math.min(1, Math.max(0, (dn - 0.05) / 0.07));           // 最遠的那一層＝天空與遠山（白天要換成天亮的顏色）
      const cx = (px - w / 2) / f * z - O[0], cy = (py - h / 2) / f * z - O[1], cz = z - O[2];
      pos[k++] = R[0][0] * cx + R[0][1] * cy + R[0][2] * cz;
      pos[k++] = R[1][0] * cx + R[1][1] * cy + R[1][2] * cz;
      pos[k++] = R[2][0] * cx + R[2][1] * cy + R[2][2] * cz;
      uv[q++] = px / (w - 1); uv[q++] = 1 - py / (h - 1);
    }
  }
  const idx = new Uint32Array((nx - 1) * (ny - 1) * 6); k = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('aSky', new T.BufferAttribute(sky, 1)); g.setIndex(new T.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// 村莊的材質：照著插畫原本的顏色畫（不吃場景的燈），自己處理火光閃爍、晝夜色調、四邊淡出
function reliefMaterial(tex) {
  return new T.ShaderMaterial({
    uniforms: { map: { value: tex }, uTime: { value: 0 }, uDay: { value: 0 }, uLit: { value: 1 }, uBg: { value: new T.Color(BG) }, uIn: { value: 0 } },
    vertexShader: 'attribute float aSky; varying vec2 vUv; varying float vSky; void main(){ vUv = uv; vSky = aSky; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform float uTime, uDay, uIn, uLit; uniform vec3 uBg; varying vec2 vUv; varying float vSky;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec3 c = texture2D(map, vUv).rgb;
        float lum0 = dot(c, vec3(0.2126, 0.7152, 0.0722));
        // 火光（窗戶、路燈）：偏暖又亮的地方。每一小塊各自閃爍，像燭火
        float warm = smoothstep(0.08, 0.34, c.r - c.b) * smoothstep(0.22, 0.62, c.r);
        vec2 cell = floor(vUv * vec2(30.0, 22.0));
        // 點燈：每一小塊有自己的時刻，uLit 0→1 時窗戶與路燈一盞一盞亮起來；沒點亮的窗是一片冷冷的暗色（白天就是這樣）
        float h0 = hash(floor(vUv * vec2(15.0, 11.0)) + 3.7) * 0.72;
        float lit = smoothstep(h0, h0 + 0.28, uLit);
        vec3 unlit = mix(c, vec3(lum0) * vec3(0.55, 0.62, 0.85), 0.78) * 0.5;
        c = mix(unlit, c, mix(1.0, lit, warm));
        float fl = vnoise(vec2(cell.x * 3.1 + cell.y * 7.7, uTime * 2.4)) * 0.7 + vnoise(vec2(cell.y * 5.3 - cell.x, uTime * 6.5)) * 0.3;
        vec3 night = c * (1.0 + warm * (fl - 0.45) * 0.62);
        night += c * warm * 0.1;
        // 白天：把暗部提起來（不是整片加亮，才不會霧霧的）、藍紫的夜色退掉一些，火光收斂，遠處的天空轉成天亮的灰藍
        vec3 day = pow(c, vec3(0.70)) * vec3(1.20, 1.13, 1.0);
        day = mix(vec3(dot(day, vec3(0.2126, 0.7152, 0.0722))), day, 0.92);
        day = mix(day, c * vec3(1.12, 1.0, 0.88), warm * 0.72);
        float sf = max(smoothstep(0.85, 0.99, vUv.y), smoothstep(0.36, 0.5, abs(vUv.x - 0.5)));        // 樹梢後面最亮，越往上、越往兩側越暗，接回背景
        day = mix(day, mix(vec3(0.27, 0.31, 0.40), uBg * 1.4, sf) + c * 0.5, smoothstep(0.2, 0.9, vSky) * 0.9);
        // 白天的色調只落在棋盤這一圈（橢圓），外面的桌面與遠處維持夜色，才接得回背景
        float inB = 1.0 - smoothstep(0.86, 1.06, length((vUv - vec2(0.5, 0.52)) / vec2(0.5, 0.47)));
        vec3 col = mix(night, day, uDay * inB);
        // 進場：從暗處亮起來
        col *= uIn;
        // 往外淡進背景色：沿著棋盤的外形（圓角方形）淡出，四個角的天空與桌面不留下一塊方形的底
        vec2 q = abs(vUv - vec2(0.5, 0.49)) / vec2(0.515, 0.535);
        float e = 1.0 - smoothstep(0.86, 1.0, pow(pow(q.x, 3.2) + pow(q.y, 3.2), 1.0 / 3.2));
        e *= smoothstep(0.0, 0.03, vUv.x) * smoothstep(0.0, 0.03, 1.0 - vUv.x);
        col = mix(uBg, col, e);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  });
}

// 螢火：飄在村裡的小光點（真的在 3D 空間裡，會被屋子擋住，鏡頭擺動時和背景錯開）
function fireflies(n) {
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, r = 0.2 + Math.sqrt(rnd()) * 0.72;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = 0.05 + rnd() * 0.24; pos[i * 3 + 2] = Math.sin(a) * r * 0.9 + 0.05;
    seed[i * 4] = rnd() * 6.28; seed[i * 4 + 1] = 0.25 + rnd() * 0.5; seed[i * 4 + 2] = rnd() * 6.28; seed[i * 4 + 3] = 0.6 + rnd() * 0.8;
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
  const m = new T.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uK: { value: 0 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 aSeed; uniform float uTime, uPx; varying float vA;
      void main(){
        vec3 p = position;
        p.x += sin(uTime * aSeed.y + aSeed.x) * 0.06; p.z += cos(uTime * aSeed.y * 0.8 + aSeed.z) * 0.06; p.y += sin(uTime * aSeed.y * 1.3 + aSeed.z) * 0.03;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * aSeed.w * 1.7 + aSeed.x * 3.0), 2.0);
        gl_PointSize = uPx * aSeed.w * 0.034 / -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float uK; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.8, 1.0, d));
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.45) * a * vA * uK, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 3; return p;
}

function mount(host, opts) {
  opts = opts || {};
  let dead = false, phase = opts.phase === 'day' ? 'day' : 'night';
  const low = !!(W3D.Q && W3D.Q.tier === 'low');
  const stage = W3D.stage(host, { fov: 40, near: 0.2, far: 40, bg: BG, shadows: false, controls: false, fps: 30 });
  const sc = stage.scene, cam = stage.camera;
  sc.add(cam);
  let meta = null, mat = null, flies = null, moon = null, moonGlow = null, home = null, tanH = 0.32, wantFov = 40;
  const sway = { t: 0, on: !W3D.reduced };
  let live = [], phased = false;
  const lift = { v: 1 };                                             // 月亮升起的進度（0＝還在樹梢後面）
  const vTmp = new T.Vector3(), qY = new T.Quaternion(), qX = new T.Quaternion(), right = new T.Vector3(), UP = new T.Vector3(0, 1, 0);

  // 鏡頭：以插畫原本的相機為準，繞著棋盤中心小幅擺動。插畫的寬度剛好鋪滿容器的寬度
  function fitFov() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    wantFov = 2 * Math.atan(tanH / (w / h)) / D2R;
    cam.aspect = w / h; cam.fov = wantFov; cam.updateProjectionMatrix();
    if (home) { try { stage.rig.jump({ pos: home.look.clone().add(home.off).toArray(), look: home.look.toArray(), fov: wantFov }); } catch (e) { /* 略過 */ } }
    if (flies) flies.material.uniforms.uPx.value = h * (stage.renderer ? stage.renderer.getPixelRatio() : 1);
  }
  function placeCamera(yaw, pitch) {
    if (!home) return;
    vTmp.copy(home.off); right.crossVectors(home.up, home.off).normalize();
    qY.setFromAxisAngle(UP, yaw); qX.setFromAxisAngle(right, pitch);
    vTmp.applyQuaternion(qX).applyQuaternion(qY);
    cam.position.copy(home.look).add(vTmp);
    cam.up.copy(home.up).applyQuaternion(qX).applyQuaternion(qY);
    cam.lookAt(home.look);
  }
  // 月亮：固定在畫面上的位置（掛在相機底下），放在最上面兩個座位之間，不被頭像蓋住
  function placeMoon() {
    if (!moon) return;
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    let x = w * 0.72, y = h * 0.16, size = 26;
    const list = opts.seats ? opts.seats() : null;
    if (list && list.length > 1) {
      // 找出最靠上、而且偏右的那個空檔（相鄰兩個座位的中點），月亮放在那裡
      const ox = host.offsetLeft, oy = host.offsetTop; let best = null;
      const cx0 = list.reduce((s, p) => s + p.x, 0) / list.length, cy0 = list.reduce((s, p) => s + p.y, 0) / list.length;
      for (let i = 0; i < list.length; i++) {
        const a = list[i], b = list[(i + 1) % list.length], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.sz + b.sz) / 2, score = -my + (mx > cx0 ? 6 : 0) + Math.min(0, gap - 30) * 4;
        if (!best || score > best.score) best = { mx, my, gap, score };
      }
      if (best) { size = Math.max(18, Math.min(30, best.gap - 8)); x = best.mx + (cx0 - best.mx) * 0.04 - ox; y = best.my + (cy0 - best.my) * 0.02 - oy; }
    }
    y += (1 - lift.v) * 54;
    const d = 4.4, th = Math.tan(cam.fov * D2R / 2) * d, tw = th * cam.aspect;
    moon.position.set((x / w * 2 - 1) * tw, -(y / h * 2 - 1) * th, -d);
    const s = size / h * 2 * th; moon.scale.set(s, s, 1);
    moonGlow.position.copy(moon.position); moonGlow.position.z -= 0.01; moonGlow.scale.set(s * 4.2, s * 4.2, 1);
  }

  const ready = (async () => {
    const data = await loadVillage(low);
    if (dead) return;
    meta = data.meta; tanH = meta.w / 2 / meta.f;
    const tex = texFrom(data.img);
    mat = reliefMaterial(tex); mat.uniforms.uDay.value = phase === 'day' ? 1 : 0; mat.uniforms.uLit.value = phase === 'day' ? 0 : 1; mat.userData.w3dKeep = true;
    const relief = new T.Mesh(reliefGeometry(meta, data.depth, low ? 2 : 1), mat); relief.name = 'ww3d:village'; relief.frustumCulled = false; sc.add(relief);
    // 相機的家：位置、視線落在地面上的那一點（差不多就是棋盤中心）、上方
    const c = new T.Vector3().fromArray(meta.cam), f = new T.Vector3().fromArray(meta.fwd).normalize(), t = c.y / -f.y;
    const look = c.clone().addScaledVector(f, t);
    home = { look, off: c.clone().sub(look), up: new T.Vector3().fromArray(meta.up).normalize() };
    fitFov(); placeCamera(0, 0);
    if (!low) { flies = fireflies(34); flies.material.userData.w3dKeep = true; sc.add(flies); }
    if (data.moon) {
      const mt = texFrom(data.moon);
      moon = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: mt, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0 }));
      const glowTex = W3D.assets.canvasTex('ww3d-moonglow', 128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(190,205,255,.55)'); g.addColorStop(0.3, 'rgba(150,170,235,.2)'); g.addColorStop(1, 'rgba(120,140,220,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }, { repeat: false });
      moonGlow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: T.AdditiveBlending, opacity: 0 }));
      [moon, moonGlow].forEach((m) => { m.material.userData.w3dKeep = true; m.frustumCulled = false; cam.add(m); });
      moon.renderOrder = 5; moonGlow.renderOrder = 4;
      placeMoon();
    }
    fitFov();
    stage.step(1 / 60);
    const ms = W3D.reduced ? 0 : 1400, night = phase === 'day' ? 0 : 1;
    A.tween(mat.uniforms.uIn, { value: 1 }, ms, { ease: 'out' });
    if (flies) live.push(A.tween(flies.material.uniforms.uK, { value: night }, ms + 600));
    if (moon) live.push(A.tween(moon.material, { opacity: night }, ms + 400), A.tween(moonGlow.material, { opacity: night * 0.9 }, ms + 400));
  })();

  stage.add((dt, t) => {
    if (!mat) return;
    mat.uniforms.uTime.value = t;
    if (flies) flies.material.uniforms.uTime.value = t;
    if (moonGlow) { const k = 1 + Math.sin(t * 0.6) * 0.05; moonGlow.scale.x = moonGlow.scale.y = moon.scale.x * 4.2 * k; }
    // 引擎的鏡頭控制每幀會把相機放回它記得的位置與視角，這裡排在它後面再擺一次
    if (Math.abs(cam.fov - wantFov) > 1e-3) { cam.fov = wantFov; cam.updateProjectionMatrix(); }
    if (sway.on) { sway.t += dt; placeCamera(Math.sin(sway.t * 0.21) * 3.4 * D2R, Math.sin(sway.t * 0.16 + 1.3) * 1.3 * D2R); }
    else placeCamera(sway.yaw || 0, sway.pitch || 0);
  });
  const off = stage.on('resize', () => { fitFov(); placeMoon(); });
  // 跑不動的時候（畫質自動）：降解析度 → 再降並停止擺動 → 交給呼叫端退回平面
  let gt = 0, gn = 0, warm = false, bad = 0, lv = 0;
  stage.add((dt) => {
    if (W3D.quality !== 'auto' || lv >= 3 || document.hidden) return;
    gt += dt; gn++; if (gt < 2.5) return;
    const avg = gt / gn; gt = 0; gn = 0;
    if (!warm) { warm = true; return; }
    if (avg < 1 / 20) { bad = 0; return; }
    if (++bad < 2) return; bad = 0; lv++;
    if (lv === 1) { stage.opts.resolution = 0.8; stage.resize(); }
    else if (lv === 2) { stage.opts.resolution = 0.6; sway.on = false; stage.resize(); }
    else if (opts.onSlow) opts.onSlow();
  });

  const ctl = {
    stage, ready,
    get phaseName() { return phase; },
    // 測試用：把鏡頭擺到指定角度（度）；不給就回到自動擺動
    view(yaw, pitch) { if (yaw == null) { sway.on = !W3D.reduced; sway.yaw = sway.pitch = 0; return; } sway.on = false; sway.yaw = yaw * D2R; sway.pitch = (pitch || 0) * D2R; },
    relayout() { if (!dead) placeMoon(); },
    phase(name, ms) {
      if ((name !== 'day' && name !== 'night') || dead) return;
      if (name === phase && mat && phased) return;                      // 遊戲每走一步都會再說一次現在是白天或夜晚：沒有變就不重跑
      phase = name; if (!mat) return;
      phased = true; live.forEach((h) => h.cancel()); live = [];          // 上一段漸變還沒跑完就換了：先取消，不然兩段會互相蓋掉
      ms = W3D.reduced ? 0 : (ms == null ? 2500 : ms);
      const d = name === 'day' ? 1 : 0;
      live.push(A.tween(mat.uniforms.uDay, { value: d }, ms, { ease: 'inOut' }));
      // 入夜：窗戶與路燈一盞一盞亮起來、月亮從樹梢後面升上來；天亮：燈熄掉
      live.push(A.tween(mat.uniforms.uLit, { value: 1 - d }, d ? ms * 0.8 : ms * 1.25, { ease: 'linear' }));
      if (moon && !d && ms > 0) { lift.v = 0; placeMoon(); live.push(A.tween(lift, { v: 1 }, ms * 0.9, { ease: 'out', onUpdate: placeMoon })); } else { lift.v = 1; placeMoon(); }
      if (flies) live.push(A.tween(flies.material.uniforms.uK, { value: 1 - d }, ms));
      if (moon) live.push(A.tween(moon.material, { opacity: 1 - d }, ms), A.tween(moonGlow.material, { opacity: (1 - d) * 0.9 }, ms));
    },
    dispose() { if (dead) return; dead = true; if (off) off(); try { stage.dispose(); } catch (e) { /* 略過 */ } }
  };
  host.__ww3d = ctl;
  return ctl;
}

window.WW3D = { get supported() { return W3D.supported; }, mount, W3D };
export default window.WW3D;
