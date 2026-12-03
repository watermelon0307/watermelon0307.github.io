/* WARMTH 3D SPACE — 主房間家具的小物理（第三輪）
   flipPages：日記封面翻開後，幾張書頁一張一張翻過去。每張書頁是一個彈簧（先快後慢、翻到底輕輕回彈），
              樞紐和封面同一條書脊；闔上時倒著翻回來，停下來就藏起來、拿掉每幀更新。
   wobble：玩偶落地後的晃動（彈簧＋阻尼，兩個軸），晃到停就拿掉每幀更新。 */
const PI = Math.PI;
let pageTex = null;
/** 書頁：米白紙、淡藍橫線、幾行手寫字跡（整個頁面共用一張） */
function pageMap(T) {
  if (pageTex) return pageTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = '#fbf7ec'; g.fillRect(0, 0, 128, 160);
  g.strokeStyle = 'rgba(120,140,190,.32)'; g.lineWidth = 1; for (let y = 24; y < 154; y += 12) { g.beginPath(); g.moveTo(10, y); g.lineTo(118, y); g.stroke(); }
  g.strokeStyle = 'rgba(70,58,92,.6)'; g.lineWidth = 1.3;
  for (let r = 0; r < 8; r++) { const y = 22 + r * 12, L = 46 + ((r * 37) % 52); g.beginPath(); g.moveTo(14, y); for (let x = 14; x < 14 + L; x += 3) g.lineTo(x, y - 2 - Math.sin(x * 0.8 + r * 1.7) * 2); g.stroke(); }
  pageTex = new T.CanvasTexture(c); if (T.SRGBColorSpace) pageTex.colorSpace = T.SRGBColorSpace; return pageTex;
}

/** 書頁翻動。env：{ T, stage, audio }；cover＝會繞 z 軸打開的封面節點（樞紐在它的原點）。回傳 { close() }。 */
export function flipPages(env, f, cover, o = {}) {
  const { T, stage } = env; if (!cover || !cover.parent || !stage) return null;
  let P = f._pages;
  if (!P) {
    // 封面在「闔上」時的大小（封面自己的座標）：書頁就照這個大小、貼在封面底下
    const r0 = cover.rotation.z; cover.rotation.z = 0; cover.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(cover.matrixWorld).invert(), bb = new T.Box3(), tb = new T.Box3();
    cover.traverse((m) => { if (!m.isMesh || !m.geometry) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); tb.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).applyMatrix4(inv); bb.union(tb); });
    cover.rotation.z = r0; cover.updateMatrixWorld(true);
    if (bb.isEmpty() || !isFinite(bb.min.x)) return null;
    const x0 = Math.max(0, bb.min.x), w = (bb.max.x - x0) * 0.92, d = (bb.max.z - bb.min.z) * 0.88, cz = (bb.max.z + bb.min.z) / 2, y0 = bb.min.y - 0.0015;
    const geo = new T.PlaneGeometry(w, d); geo.rotateX(-PI / 2); geo.translate(x0 + w / 2 + 0.002, 0, cz);
    const mat = new T.MeshStandardMaterial({ map: pageMap(T), color: o.color || '#ffffff', roughness: 0.92, side: T.DoubleSide }); mat.userData.w3dKeep = true;
    const leaves = [];
    for (let i = 0; i < (o.n || 4); i++) {
      const g = new T.Group(); g.position.copy(cover.position); g.rotation.copy(cover.rotation); g.rotation.z = 0; g.scale.copy(cover.scale);
      const m = new T.Mesh(geo, mat); m.position.y = y0 - i * 0.0014; m.userData.noPick = true; m.userData.noSnap = true; m.raycast = () => {}; g.add(m);
      g.visible = false; g.userData.noPick = true; cover.parent.add(g); leaves.push({ g, a: 0, v: 0, goal: 0, t: 0 });
    }
    P = f._pages = { leaves, off: null, closeAt: 0 };
  }
  const tick = (dt) => {
    const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n; let moving = false;
    for (const l of P.leaves) {
      for (let s = 0; s < n; s++) { l.v += ((l.goal - l.a) * 70 - l.v * 9.5) * h; l.a += l.v * h; if (l.a > 2.95) { l.a = 2.95; l.v *= -0.3; } if (l.a < 0) { l.a = 0; l.v *= -0.25; } }
      l.g.rotation.z = l.a; if (Math.abs(l.v) > 0.03 || Math.abs(l.goal - l.a) > 0.01) moving = true;
    }
    if (!moving && P.closeAt && performance.now() > P.closeAt) { P.leaves.forEach((l) => { l.g.visible = false; }); P.closeAt = 0; if (P.off) { P.off(); P.off = null; } }
  };
  const run = () => { if (!P.off) P.off = stage.add(tick); };
  const open = o.open == null ? 2.75 : o.open;
  P.closeAt = 0; run();
  P.leaves.forEach((l, i) => {
    clearTimeout(l.t); l.g.visible = true;
    l.t = setTimeout(() => { l.goal = open - 0.07 - i * 0.05; if (env.audio && env.audio.sfx && i % 2 === 0) env.audio.sfx('tap'); }, (o.delay == null ? 260 : o.delay) + i * (o.gap || 190));
  });
  return {
    close() {
      const k = P.leaves.length; run();
      P.leaves.forEach((l, i) => { clearTimeout(l.t); l.t = setTimeout(() => { l.goal = 0; }, (k - 1 - i) * 55); });
      P.closeAt = performance.now() + k * 55 + 120;
    }
  };
}

/** 玩偶晃動：obj 繞 x、z 兩軸像不倒翁一樣晃到停。kick 給初速度（弧度／秒）。 */
export function wobble(env, obj, kick = [2.4, -1.8], o = {}) {
  if (!obj || !env.stage) return;
  const k = o.k || 42, c = o.c || 3.2, max = o.max || 0.5, base = obj.userData.wob0 || (obj.userData.wob0 = { x: obj.rotation.x, z: obj.rotation.z });
  const S = obj.userData.wob || (obj.userData.wob = { ax: 0, az: 0, vx: 0, vz: 0, off: null });
  S.vx += kick[0]; S.vz += kick[1];
  if (S.off) return;
  S.off = env.stage.add((dt) => {
    const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n;
    for (let s = 0; s < n; s++) { S.vx += (-S.ax * k - S.vx * c) * h; S.vz += (-S.az * k - S.vz * c) * h; S.ax = Math.max(-max, Math.min(max, S.ax + S.vx * h)); S.az = Math.max(-max, Math.min(max, S.az + S.vz * h)); }
    obj.rotation.x = base.x + S.ax; obj.rotation.z = base.z + S.az;
    if (Math.abs(S.ax) + Math.abs(S.az) < 0.002 && Math.abs(S.vx) + Math.abs(S.vz) < 0.01) { obj.rotation.x = base.x; obj.rotation.z = base.z; S.ax = S.az = S.vx = S.vz = 0; S.off(); S.off = null; }
  });
}
