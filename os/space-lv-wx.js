/* WARMTH 3D SPACE · 花園的天氣（第三輪）
   室外花園是最看得出天氣的一層：全域的雨絲、雪點是為整個房間的遠景做的（1px 細線、很小的點），
   拉遠看花園時幾乎看不到。這裡在花園的範圍內再加一層看得清楚的：
     雨＝斜斜的雨絲（點精靈畫成一道細長的光），落地的地方冒出一圈圈水花（一個 InstancedMesh）；
     雪＝大一點、會飄的柔軟雪片；雷雨＝雨更密、水花更多（閃電沿用全域的）；
     海底的花園（under）沒有雨：下雨時是細細往下沉的「海雪」，下雪時海雪更大更多。
   全部最多 3 個 draw call，天氣晴朗時都不畫；每幀只更新看得到的那幾個。 */
const PI = Math.PI;
let TX = null;
function textures(T) {
  if (TX) return TX;
  const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace; return t; };
  TX = {
    // 柔軟的雪片：中間亮、邊緣淡
    flake: mk(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }),
    // 雨絲：方形貼圖裡一道略斜的細長光（點精靈是正方形）
    streak: mk(32, 64, (g, w, h) => { const lg = g.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.55, 'rgba(255,255,255,.55)'); lg.addColorStop(1, 'rgba(255,255,255,1)'); g.strokeStyle = lg; g.lineWidth = 3.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.4, 2); g.lineTo(w * 0.6, h - 3); g.stroke(); }),
    // 水花：一圈細環
    ring: mk(64, 64, (g) => { g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 26, 0, PI * 2); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 16, 0, PI * 2); g.stroke(); })
  };
  return TX;
}

/** box＝[[minX,minY,minZ],[maxX,maxY,maxZ]]（花園的世界範圍，minY＝地面）；under＝海底；tint＝雨的顏色。回傳 { update(dt,t,wx,calm,night), dispose() }。 */
export function gardenWeather({ T, root, box, under = false, tint = '#d8ecff', snowTint = '#ffffff', quality = 1 }) {
  const tx = textures(T), [lo, hi] = box, W = hi[0] - lo[0] + 1.2, D = hi[2] - lo[2] + 1.2, cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, y0 = lo[1], H = 5.5;
  const q = Math.max(0.45, Math.min(1, quality));
  const g = new T.Group(); g.name = 'lv:gwx'; g.userData.noPick = true; g.userData.noSnap = true; root.add(g);
  const pts = (n, tex, color, size, opacity) => {
    const pos = new Float32Array(n * 3), sp = new Float32Array(n), ph = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = cx + (Math.random() - 0.5) * W; pos[i * 3 + 1] = y0 + Math.random() * H; pos[i * 3 + 2] = cz + (Math.random() - 0.5) * D; sp[i] = Math.random(); ph[i] = Math.random() * PI * 2; }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const mat = new T.PointsMaterial({ map: tex, color, size, sizeAttenuation: true, transparent: true, depthWrite: false, opacity, fog: true });
    mat.userData.w3dKeep = true;
    const p = new T.Points(geo, mat); p.frustumCulled = false; p.visible = false; p.userData.noPick = true; p.userData.noSnap = true; p.renderOrder = 7; g.add(p);
    return { p, geo, mat, pos, sp, ph, n };
  };
  // 雪（海底＝海雪：小一點、帶一點藍）
  const snow = pts(Math.round((under ? 520 : 460) * q), tx.flake, under ? '#e6f6ff' : snowTint, under ? 0.16 : 0.3, 0);   // 花園是拉遠看的（手機約 30 公尺外）：雪片要這麼大，螢幕上才有 4 px 左右
  // 雨（海底沒有雨）
  const rain = under ? null : pts(Math.round(380 * q), tx.streak, tint, 1.05, 0);   // 全域的雨也會落在花園，這裡補密一點就好
  // 水花
  const NS = under ? 0 : Math.round(30 * q), spl = [];
  let splash = null;
  if (NS) {
    const pg = new T.PlaneGeometry(1, 1); pg.rotateX(-PI / 2);
    const sm = new T.MeshBasicMaterial({ map: tx.ring, color: '#ffffff', transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: true }); sm.userData.w3dKeep = true;
    splash = new T.InstancedMesh(pg, sm, NS); splash.frustumCulled = false; splash.visible = false; splash.userData.noPick = true; splash.userData.noSnap = true; splash.renderOrder = 6;
    splash.instanceMatrix.setUsage(T.DynamicDrawUsage); splash.setColorAt(0, new T.Color(0, 0, 0));
    for (let i = 0; i < NS; i++) spl.push({ t: 9, x: 0, z: 0 });
    g.add(splash);
  }
  const M = new T.Matrix4(), Q0 = new T.Quaternion(), S = new T.Vector3(), P = new T.Vector3(), C0 = new T.Color(), RT = new T.Color(tint);
  let spT = 0, si = 0;
  function update(dt, t, wx, calm, night) {
    if (!wx) return;
    const rA = wx.rain || 0, sA = wx.snow || 0, wind = (wx.wind || 0.2);
    // —— 雪（海底：下雨、下雪都是海雪） ——
    const snowK = under ? Math.min(1, sA + rA * 0.7) : sA;
    snow.p.visible = snowK > 0.02;
    if (snow.p.visible) {
      snow.mat.opacity = Math.min(1, snowK) * (under ? 0.75 : 0.95) * (1 - night * 0.15);
      if (!calm && dt) {
        const a = snow.pos, k = dt, fall = under ? 0.18 : 0.55;
        for (let i = 0; i < snow.n; i++) {
          let y = a[i * 3 + 1] - (fall + snow.sp[i] * fall) * k;
          if (y < y0) y += H;
          a[i * 3 + 1] = y; a[i * 3] += (Math.sin(t * 0.6 + snow.ph[i]) * 0.16 + wind * 0.12) * k; a[i * 3 + 2] += Math.cos(t * 0.45 + snow.ph[i]) * 0.1 * k;
          if (a[i * 3] > cx + W / 2) a[i * 3] -= W;
        }
        snow.geo.attributes.position.needsUpdate = true;
      }
    }
    if (!rain) return;
    // —— 雨 ——
    rain.p.visible = rA > 0.02;
    if (splash) splash.visible = rain.p.visible;
    if (!rain.p.visible) return;
    rain.mat.opacity = Math.min(1, rA) * 0.72 * (1 - night * 0.2);
    if (!calm && dt) {
      const a = rain.pos, k = dt, gap = 1 / (46 * Math.max(0.2, rA)); spT += dt;   // 水花一秒最多約 46 個（雨越大越多）
      for (let i = 0; i < rain.n; i++) {
        let y = a[i * 3 + 1] - (9 + rain.sp[i] * 4) * k;
        if (y < y0 + 0.15) {
          y += H;
          if (splash && spT > gap) { spT = 0; const s = spl[si]; si = (si + 1) % NS; s.t = 0; s.x = a[i * 3]; s.z = a[i * 3 + 2]; s.d = 0.45 + rain.sp[i] * 0.35; }
        }
        a[i * 3 + 1] = y; a[i * 3] += wind * 0.9 * k; if (a[i * 3] > cx + W / 2) a[i * 3] -= W;
      }
      rain.geo.attributes.position.needsUpdate = true;
    }
    // —— 水花：一圈圈擴大、淡掉（加法混色，顏色變暗＝變透明） ——
    if (splash) {
      for (let i = 0; i < NS; i++) {
        const s = spl[i]; s.t += calm ? 0 : dt; const k = Math.min(1, s.t / (s.d || 0.6)), on = k < 1;
        const sc = on ? 0.06 + 0.5 * Math.sqrt(k) : 0.0001;
        S.set(sc, 1, sc); P.set(s.x, y0 + 0.025, s.z); M.compose(P, Q0, S); splash.setMatrixAt(i, M);
        C0.copy(RT).multiplyScalar(on ? (1 - k) * 0.85 * Math.min(1, rA * 1.2) : 0); splash.setColorAt(i, C0);
      }
      splash.instanceMatrix.needsUpdate = true; if (splash.instanceColor) splash.instanceColor.needsUpdate = true;
    }
  }
  return {
    group: g, update,
    dispose() { root.remove(g); [snow, rain].forEach((x) => { if (x) { x.geo.dispose(); x.mat.dispose(); } }); if (splash) { splash.geometry.dispose(); splash.material.dispose(); splash.dispose && splash.dispose(); } }
  };
}
