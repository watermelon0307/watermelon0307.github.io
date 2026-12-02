/* 餘溫・桌遊俱樂部 — 五子棋／黑白棋的 3D 牌桌（os/bg-games/board-view.js，ES module）
 * 由 gomoku.js／othello.js 的 mountTable 用 import() 延遲載入：mount(container, port, ctx) → ctl
 * 只拿 port（席位把手）：畫面只能 observe()／legal()／act()／on()，拿不到 match。盤面一律照「引擎說的」畫：
 *   點一下＝在那個交叉點放一顆半透明的「預覽棋」，再點一次才送出；引擎接受（事件回來）棋子才真的落下；被拒絕就收回並說明原因。
 * 五子棋：厚實的榧木色棋盤（有棋腳）、兩個胡桃木棋罐；石頭是一黑（板岩）一白（貝殼瓷），落子有弧線與回彈。
 * 黑白棋：胡桃木框＋墨綠絨面、黃銅嵌線；雙色棋子（一面黑一面白），翻面是真的繞邊翻過去。
 * 2D 平面圖（SVG）是輔助檢視：看全盤、可以用鍵盤（方向鍵＋Enter），一樣走兩步確認。
 */
import W3D from '../w3d.js';
import TT from '../w3d-tabletop.js';

const T = W3D.T, A = W3D.anim, G = W3D.geo, M = W3D.mat;
const PI = Math.PI;
const CODE_ZH = { STALE_STATE: '局面剛變了，再看一次。', WRONG_TURN: '還沒輪到你。', ILLEGAL_ACTION: '這裡不能下。', UNAUTHORIZED: '你的席位現在交給 AI 託管中。', MATCH_ENDED: '這局已經結束了。', INVALID_PAYLOAD: '這一步的內容不對。', BUDGET_EXCEEDED: '步數到上限了。' };
const keep = (m) => { m.userData.w3dKeep = true; return m; };
const shadow = (o, c = true, r = true) => { o.castShadow = c; o.receiveShadow = r; return o; };
const COLS = 'ABCDEFGH';

export function mount(container, port, ctx) {
  ctx = ctx || {};
  const game = ctx.game === 'othello' ? 'othello' : 'gomoku';
  const isGo = game === 'gomoku';
  let obs = port.observe();
  const n = obs.public.size;
  const reduced = () => !!(ctx.reduced || W3D.reduced);
  let speed = 1;

  // ───────── 舞台 ─────────
  const host = document.createElement('div');
  host.className = 'bgp-3d'; host.style.cssText = 'position:absolute;inset:0';
  container.appendChild(host);
  let stage;
  try { stage = W3D.stage(host, { fov: 32, near: 0.05, far: 60, bg: '#0b0f0d', shadows: true, controls: { minDist: 1.4, maxDist: 9, minPolar: 0.08, maxPolar: 1.18, pan: false } }); }
  catch (e) { host.innerHTML = '<div class="bgp-loading">' + (e.code === 'W3D_NO_WEBGL' ? '這台裝置沒辦法顯示 3D，已切到 2D 平面圖' : '3D 載入失敗') + '</div>'; stage = null; }

  const cell = isGo ? 0.1 : 0.165;
  const span = (n - 1) * cell;                       // 五子棋：交叉點的範圍
  const field = isGo ? span : n * cell;              // 黑白棋：格子的範圍
  const margin = isGo ? 0.085 : 0.1;
  const B = field + margin * 2;                      // 棋盤外框
  const thick = isGo ? 0.11 : 0.05;
  const legH = isGo ? 0.07 : 0.012;
  let table, top = 0.76, boardTop = 0;
  const S = {};                                      // 場景物件

  const cellPos = (r, c, y) => isGo
    ? new T.Vector3((c - (n - 1) / 2) * cell, y, (r - (n - 1) / 2) * cell)
    : new T.Vector3((c - (n - 1) / 2) * cell, y, (r - (n - 1) / 2) * cell);

  if (stage) build();

  function build() {
    const sc = stage.scene;
    // 兩款各有自己的桌：五子棋＝和室的胡桃木矮几、白天的柔光（沒有黃銅邊）；黑白棋＝俱樂部的綠絨牌桌、夜裡的吊燈
    table = isGo ? TT.table({ shape: 'rect', size: [B + 1.5, B + 1.15], top: 'wood', wood: 'walnut', color: '#6a4a33', rail: false, trim: false })
      : TT.table({ shape: 'rect', size: [B + 1.5, B + 1.15], top: 'felt', color: '#1a2c25', rail: 'wood', trim: 'brass', wood: 'walnut' });
    sc.add(table);
    sc.add(TT.floor({ rug: { radius: (B + 1.5) * 1.05, color: isGo ? '#3b3226' : '#2a1d16', border: isGo ? '#7d6a4c' : '#a8895c' } }));
    S.lights = TT.lights(stage, { preset: isGo ? 'day' : 'parlor', table });
    top = table.top;
    boardTop = top + legH + thick;

    // 棋盤本體
    const board = new T.Group(); board.name = 'bg:board';
    // 榧木：紋路放大到整塊只鋪一次多一點（以前 ×3.4 看得出貼圖平鋪），顏色偏淡金
    const woodMat = isGo ? M.oak({ color: '#e0d2b4', repeat: [1.15, 1.15] }) : M.walnut({ color: '#5a3a24' });
    const block = shadow(new T.Mesh(G.roundedBox(B, thick, B, isGo ? 0.012 : 0.02, 3, { uv: 'world', uvUnit: 0.9 }), woodMat));
    block.position.y = top + legH + thick / 2; board.add(block);
    if (isGo) {
      // 棋腳：四隻梔子形的短腳（一個 InstancedMesh）
      const legGeo = G.lathe([[0, 0], [0.05, 0], [0.058, 0.016], [0.046, 0.04], [0.054, 0.058], [0.05, legH], [0, legH]], 22);
      const legs = shadow(new T.InstancedMesh(legGeo, M.darkWood({ color: '#3b2416' }), 4));
      const d = new T.Object3D(), k = B / 2 - 0.13;
      [[-k, -k], [k, -k], [-k, k], [k, k]].forEach(([x, z], i) => { d.position.set(x, top, z); d.updateMatrix(); legs.setMatrixAt(i, d.matrix); });
      board.add(legs);
    } else {
      // 墨綠絨面嵌在胡桃木框裡
      const felt = shadow(new T.Mesh(new T.BoxGeometry(field + 0.012, 0.006, field + 0.012), M.felt({ color: '#1f4a37', repeat: 3 })), false, true);
      felt.position.y = top + legH + thick + 0.001; board.add(felt);
      boardTop += 0.004;
    }
    // 格線（一張透明貼圖，畫在棋盤表面上）
    const linesTex = W3D.assets.canvasTex('bg-grid-' + game + '-' + n, 1024, 1024, (x, W, H) => {
      x.clearRect(0, 0, W, H);
      const px = W / B, o = margin * px, step = cell * px;
      if (isGo) {
        x.strokeStyle = 'rgba(48,30,14,.86)'; x.lineWidth = 2.2;
        for (let i = 0; i < n; i++) { const p = o + i * step; x.beginPath(); x.moveTo(o, p); x.lineTo(W - o, p); x.stroke(); x.beginPath(); x.moveTo(p, o); x.lineTo(p, H - o); x.stroke(); }
        x.lineWidth = 4.2; x.strokeRect(o, o, W - 2 * o, H - 2 * o);
        x.fillStyle = 'rgba(48,30,14,.92)';
        const st = n >= 13 ? [3, (n - 1) / 2, n - 4] : [2, (n - 1) / 2, n - 3];
        st.forEach((a) => st.forEach((b) => { if ((a === st[1]) !== (b === st[1]) && n < 13) return; x.beginPath(); x.arc(o + a * step, o + b * step, 6.5, 0, PI * 2); x.fill(); }));
        // 邊上的座標（很淡）
        x.fillStyle = 'rgba(70,44,20,.55)'; x.font = '600 20px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        for (let i = 0; i < n; i++) { x.fillText(String(i + 1), o + i * step, o * 0.46); x.fillText(String(i + 1), o * 0.46, o + i * step); }
      } else {
        x.strokeStyle = 'rgba(214,186,128,.78)'; x.lineWidth = 2.6;
        for (let i = 0; i <= n; i++) { const p = o + i * step; x.beginPath(); x.moveTo(o, p); x.lineTo(W - o, p); x.stroke(); x.beginPath(); x.moveTo(p, o); x.lineTo(p, H - o); x.stroke(); }
        x.fillStyle = 'rgba(227,204,154,.95)';
        [[2, 2], [2, 6], [6, 2], [6, 6]].forEach(([a, b]) => { x.beginPath(); x.arc(o + a * step, o + b * step, 6, 0, PI * 2); x.fill(); });
        x.fillStyle = 'rgba(227,204,154,.62)'; x.font = '600 24px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        for (let i = 0; i < n; i++) { x.fillText(COLS[i], o + (i + 0.5) * step, o * 0.5); x.fillText(String(i + 1), o * 0.5, o + (i + 0.5) * step); }
      }
    }, { repeat: false });
    const lines = new T.Mesh(new T.PlaneGeometry(B, B), keep(new T.MeshStandardMaterial({ map: linesTex, transparent: true, roughness: 0.7, metalness: isGo ? 0 : 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    lines.rotation.x = -PI / 2; lines.position.y = boardTop + 0.0006; lines.receiveShadow = true; lines.renderOrder = 1; board.add(lines);
    sc.add(board); S.board = board;

    // 棋子
    if (isGo) {
      const r = cell * 0.47;
      const g = new T.SphereGeometry(r, 36, 18); g.scale(1, 0.4, 1); g.translate(0, r * 0.4, 0);
      S.stoneGeo = g;
      S.mat = { 1: M.blackStone({ polish: 0.55, color: '#1b1d20' }), 2: M.ceramic({ color: '#f4efe4', roughness: 0.22 }) };
      // 白子：蛤碁石的光澤（環境反射與清漆高光拉高）
      if (S.mat[2].isMeshPhysicalMaterial) { S.mat[2].clearcoat = 1; S.mat[2].clearcoatRoughness = 0.06; }
      S.mat[2].envMapIntensity = 1.5;
      S.inst = { 1: shadow(new T.InstancedMesh(g, S.mat[1], n * n)), 2: shadow(new T.InstancedMesh(g, S.mat[2], n * n)) };
      [1, 2].forEach((v) => { S.inst[v].count = 0; S.inst[v].frustumCulled = false; sc.add(S.inst[v]); });
      // 棋罐（胡桃木）：黑在右前、白在左後；罐裡露出幾顆
      S.bowl = {};
      const bowlGeo = G.lathe([[0, 0], [0.085, 0], [0.13, 0.03], [0.142, 0.07], [0.128, 0.105], [0.108, 0.112], [0.1, 0.104], [0.11, 0.09], [0, 0.07]], 40);
      const lidGeo = G.lathe([[0, 0.05], [0.07, 0.045], [0.112, 0.02], [0.118, 0.004], [0.11, 0], [0, 0.01]], 40);
      const woodB = M.walnut({ color: '#6b432a' }), lidMat = M.lacquer({ color: '#4a2c1b', roughness: 0.35 });
      [[1, B / 2 - 0.26, B / 2 + 0.22], [2, -B / 2 + 0.26, -B / 2 - 0.22]].forEach(([v, x, z]) => {
        const bowl = new T.Group();
        bowl.add(shadow(new T.Mesh(bowlGeo, woodB)));
        const lid = shadow(new T.Mesh(lidGeo, lidMat)); lid.position.set(v === 1 ? -0.27 : 0.27, 0, v === 1 ? 0.02 : -0.02); bowl.add(lid);
        const pile = shadow(new T.InstancedMesh(g, S.mat[v], 9)); const d = new T.Object3D(), rr = W3D.util.rng(v * 77);
        for (let i = 0; i < 9; i++) { const a = i * 2.4, rad = i ? 0.035 + (i % 3) * 0.022 : 0; d.position.set(Math.cos(a) * rad, 0.082 + (i ? 0.006 : 0.012) - rad * 0.12, Math.sin(a) * rad); d.rotation.set((rr() - 0.5) * 0.4, 0, (rr() - 0.5) * 0.4); d.updateMatrix(); pile.setMatrixAt(i, d.matrix); }
        bowl.add(pile);
        bowl.position.set(x, top, z); sc.add(bowl); S.bowl[v] = bowl;
      });
    } else {
      const r = cell * 0.41, h = 0.026;
      const gTop = new T.CylinderGeometry(r, r * 0.985, h / 2, 44, 1); gTop.translate(0, h / 4, 0);
      const gBot = new T.CylinderGeometry(r * 0.985, r, h / 2, 44, 1); gBot.translate(0, -h / 4, 0);
      const geo = G.merge([gTop, gBot], true);
      S.discH = h;
      S.mat = { 1: M.lacquer({ color: '#0b0c0e', roughness: 0.62 }), 2: M.lacquer({ color: '#efe8d8', roughness: 0.3 }) };
      // 黑子：平放的上面會把整盞暖色吊燈反射進鏡頭，量到 RGB(84,70,54) 的灰褐色——鏡面反射、清漆、環境光都壓低，保持漆黑
      S.mat[1].envMapIntensity = 0.2;
      if (S.mat[1].isMeshPhysicalMaterial) { S.mat[1].clearcoat = 0.18; S.mat[1].clearcoatRoughness = 0.4; S.mat[1].specularIntensity = 0.3; }
      S.inst = shadow(new T.InstancedMesh(geo, [S.mat[1], S.mat[2]], 64));
      S.inst.count = 64; S.inst.frustumCulled = false; sc.add(S.inst);
      S.disp = []; for (let i = 0; i < 64; i++) S.disp.push({ v: 0, ang: 0, from: 0, to: 0, t: 1, drop: 1, delay: 0 });
      // 棋子盒：一前一後兩個胡桃木淺盤，各放兩疊棋子
      S.tray = {};
      const trayGeo = G.lathe([[0, 0], [0.15, 0], [0.165, 0.012], [0.17, 0.026], [0.158, 0.028], [0.145, 0.014], [0, 0.014]], 40);
      [[1, B / 2 - 0.3, B / 2 + 0.2], [2, -B / 2 + 0.3, -B / 2 - 0.2]].forEach(([v, x, z]) => {
        const tr = new T.Group(); tr.add(shadow(new T.Mesh(trayGeo, M.walnut({ color: '#5a3a24' }))));
        const stack = shadow(new T.InstancedMesh(geo, [S.mat[1], S.mat[2]], 16)); const d = new T.Object3D();
        for (let i = 0; i < 16; i++) { const col = i < 9 ? 0 : 1, k = col ? i - 9 : i; d.position.set(col ? 0.07 : -0.045, 0.014 + h / 2 + k * h, col ? 0.03 : -0.02); d.rotation.set(v === 2 ? PI : 0, i * 0.7, 0); d.updateMatrix(); stack.setMatrixAt(i, d.matrix); }
        tr.add(stack); tr.position.set(x, top, z); sc.add(tr); S.tray[v] = tr;
      });
    }
    // 合法落點（黃銅小點）、最後一手、勝利線、預覽棋
    const dotGeo = new T.CircleGeometry(isGo ? cell * 0.11 : cell * 0.1, 20); dotGeo.rotateX(-PI / 2);
    S.legal = new T.InstancedMesh(dotGeo, keep(new T.MeshBasicMaterial({ color: '#e3cc9a', transparent: true, opacity: isGo ? 0.32 : 0.7, depthWrite: false })), n * n);
    S.legal.count = 0; S.legal.frustumCulled = false; S.legal.renderOrder = 2; S.legal.userData.noPick = true; sc.add(S.legal);
    S.last = new T.Mesh(new T.TorusGeometry(isGo ? cell * 0.16 : cell * 0.14, 0.004, 8, 28), keep(new T.MeshStandardMaterial({ color: '#c96a5a', emissive: '#c96a5a', emissiveIntensity: 0.6, roughness: 0.4 })));
    S.last.rotation.x = -PI / 2; S.last.visible = false; sc.add(S.last);
    S.ring = new T.Mesh(new T.RingGeometry(cell * 0.5, cell * 0.58, 40), keep(new T.MeshBasicMaterial({ color: '#e3cc9a', transparent: true, opacity: 0.9, depthWrite: false })));
    S.ring.rotation.x = -PI / 2; S.ring.visible = false; S.ring.renderOrder = 3; sc.add(S.ring);
    const ghostMat = keep(new T.MeshStandardMaterial({ color: '#888', transparent: true, opacity: 0.55, roughness: 0.4, depthWrite: false }));
    S.ghost = new T.Mesh(isGo ? S.stoneGeo : S.inst.geometry, isGo ? ghostMat : [ghostMat, ghostMat]); S.ghost.visible = false; S.ghost.renderOrder = 4; sc.add(S.ghost);
    S.winBar = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1, 10), keep(new T.MeshStandardMaterial({ color: '#e3cc9a', emissive: '#e3b060', emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3 })));
    S.winBar.visible = false; sc.add(S.winBar);
    // 一顆會飛的棋（落子動畫）
    S.fly = shadow(new T.Mesh(isGo ? S.stoneGeo : S.inst.geometry, isGo ? S.mat[1] : [S.mat[1], S.mat[2]])); S.fly.visible = false; sc.add(S.fly);

    stage.add(tick);
    stage.on('tap', onTap);
    stage.on('resize', () => { applyOffset(); fit(false); });
    fit(true);
  }

  // ───────── 鏡頭：棋盤剛好放進「HUD 中間那一塊」 ─────────
  function insets() { return ctx.insets || { top: 118, bottom: 124 }; }
  function applyOffset() {
    if (!stage) return;
    const w = host.clientWidth, h = host.clientHeight, ins = insets();
    const shift = (ins.top - ins.bottom) / 2;
    if (w && h) stage.camera.setViewOffset(w, h, 0, -shift, w, h); stage.camera.updateProjectionMatrix();
  }
  function fit(first) {
    if (!stage) return;
    applyOffset();
    const w = host.clientWidth || 390, h = host.clientHeight || 700, ins = insets();
    const availW = w - 22, availH = Math.max(160, h - ins.top - ins.bottom - 12);
    const elev = isGo ? 0.9 : 0.86;                 // 鏡頭仰角（從水平量起）：夠高才看得清十五路
    const look = new T.Vector3(0, boardTop, isGo ? 0.02 : 0.02);
    const dir = new T.Vector3(0, Math.sin(elev), Math.cos(elev));
    const cam = stage.camera.clone(); cam.aspect = w / h; cam.clearViewOffset(); cam.updateProjectionMatrix();
    const ez = B / 2 + (isGo ? 0.2 : 0.14), corners = [[-B / 2, -ez], [B / 2, -ez], [-B / 2, ez], [B / 2, ez]].map(([x, z]) => new T.Vector3(x, boardTop, z));
    let lo = 1, hi = 14;
    for (let k = 0; k < 26; k++) {
      const d = (lo + hi) / 2; cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld();
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      corners.forEach((p) => { const q = p.clone().project(cam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
      const pw = (x1 - x0) / 2 * w, ph = (y1 - y0) / 2 * h;
      if (pw <= availW && ph <= availH) hi = d; else lo = d;
    }
    const pos = look.clone().addScaledVector(dir, hi);
    stage.rig.define('board', { pos: pos.toArray(), look: look.toArray(), fov: 32 });
    stage.rig.define('top', { pos: [0, boardTop + hi * 1.02, 0.001], look: look.toArray(), fov: 32 });
    stage.rig.set({ minDist: hi * 0.55, maxDist: hi * 1.6 });
    if (first) stage.rig.jump({ pos: pos.toArray(), look: look.toArray(), fov: 32 }); else stage.rig.shot('board', 500);
  }

  // ───────── 盤面同步（只照觀測畫） ─────────
  const animating = new Set();
  const dummy = new T.Object3D();
  let mineTurn = false, legalSet = new Map(), sel = null;
  function cells() { const b = obs.public.board, out = []; for (let i = 0; i < n * n; i++) out.push(b[i] === 'B' ? 1 : b[i] === 'W' ? 2 : 0); return out; }

  function sync() {
    obs = port.observe();
    const L = port.seatId ? port.legal() : { actions: [] };
    mineTurn = !obs.over && !obs.paused && L.actions.length > 0 && (!port.valid || port.valid());
    legalSet = new Map(L.actions.map((a) => [a.payload.row + '_' + a.payload.col, a]));
    if (!stage) { draw2d(); return; }
    const cs = cells();
    if (isGo) {
      const cnt = { 1: 0, 2: 0 };
      for (let i = 0; i < n * n; i++) {
        const v = cs[i]; if (!v || animating.has(i)) continue;
        const r = Math.floor(i / n), c = i % n, p = cellPos(r, c, boardTop);
        dummy.position.copy(p); dummy.rotation.set(0, (i * 1.7) % PI, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
        S.inst[v].setMatrixAt(cnt[v]++, dummy.matrix);
      }
      [1, 2].forEach((v) => { S.inst[v].count = cnt[v]; S.inst[v].instanceMatrix.needsUpdate = true; });
    } else {
      for (let i = 0; i < 64; i++) {
        const d = S.disp[i], v = cs[i];
        if (!v) { d.v = 0; continue; }
        if (!d.v) { d.v = v; d.ang = v === 1 ? 0 : PI; d.t = 1; }
        else if (d.v !== v && d.t >= 1 && !animating.has(i)) { d.v = v; d.ang = v === 1 ? 0 : PI; }
      }
      writeDiscs();
    }
    // 合法落點：只在輪到你時標
    let k = 0;
    if (mineTurn) legalSet.forEach((a) => { dummy.position.copy(cellPos(a.payload.row, a.payload.col, boardTop + 0.0015)); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); S.legal.setMatrixAt(k++, dummy.matrix); });
    S.legal.count = k; S.legal.instanceMatrix.needsUpdate = true;
    // 最後一手
    const lm = obs.public.lastMove;
    if (lm && !animating.has(lm.row * n + lm.col)) {
      S.last.visible = true;
      const h = isGo ? cell * 0.47 * 0.8 + 0.002 : S.discH + 0.002;
      S.last.position.copy(cellPos(lm.row, lm.col, boardTop + h));
      S.last.material.color.set(isGo ? (cs[lm.row * n + lm.col] === 1 ? '#e3cc9a' : '#a5503f') : '#c96a5a');
    } else S.last.visible = false;
    // 勝利線
    const wl = obs.public.winLine;
    if (wl && wl.length >= 5 && !S.winBar.visible) {
      const a = cellPos(wl[0][0], wl[0][1], boardTop + cell * 0.25), b = cellPos(wl[wl.length - 1][0], wl[wl.length - 1][1], boardTop + cell * 0.25);
      S.winBar.position.copy(a).lerp(b, 0.5); S.winBar.scale.set(1, a.distanceTo(b) + cell * 0.6, 1);
      S.winBar.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      S.winBar.visible = true; S.winBar.scale.y = 0.001;
      A.tween(S.winBar.scale, { y: a.distanceTo(b) + cell * 0.6 }, reduced() ? 0 : 700, { ease: 'out' });
    }
    if (sel && !legalSet.has(sel)) clearSel();
    status();
    draw2d();
  }
  function writeDiscs() {
    for (let i = 0; i < 64; i++) {
      const d = S.disp[i], r = i >> 3, c = i & 7;
      if (!d.v) { dummy.position.set(0, -10, 0); dummy.scale.setScalar(0.0001); }
      else {
        const t = d.t, e = t < 1 ? 0.5 - Math.cos(PI * t) / 2 : 1;
        const ang = t < 1 ? d.from + (d.to - d.from) * e : d.ang;
        const lift = t < 1 ? Math.sin(PI * t) * 0.07 : 0;
        const dropY = d.drop < 1 ? (1 - easeOutBounce(d.drop)) * 0.26 : 0;
        const p = cellPos(r, c, boardTop + S.discH / 2 + lift + dropY);
        dummy.position.copy(p); dummy.rotation.set(ang, 0, 0); dummy.scale.setScalar(1);
      }
      dummy.updateMatrix(); S.inst.setMatrixAt(i, dummy.matrix);
    }
    S.inst.instanceMatrix.needsUpdate = true;
  }
  function easeOutBounce(x) { const n1 = 7.5625, d1 = 2.75; if (x < 1 / d1) return n1 * x * x; if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75; if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375; return n1 * (x -= 2.625 / d1) * x + 0.984375; }

  function tick(dt) {
    if (isGo || !S.disp) { if (S.ring && S.ring.visible) S.ring.material.opacity = 0.65 + Math.sin(performance.now() / 260) * 0.25; return; }
    let busy = false;
    for (let i = 0; i < 64; i++) {
      const d = S.disp[i];
      if (d.delay > 0) { d.delay -= dt * speed; busy = true; continue; }
      if (d.drop < 1) { d.drop = Math.min(1, d.drop + dt * speed / 0.55); busy = true; }
      if (d.t < 1) { d.t = Math.min(1, d.t + dt * speed / 0.42); busy = true; if (d.t >= 1) { d.ang = d.to; animating.delete(i); } }
      else if (d.drop >= 1 && animating.has(i) && d.delay <= 0) animating.delete(i);
    }
    if (busy || animating.size) writeDiscs();
    if (S.ring && S.ring.visible) S.ring.material.opacity = 0.65 + Math.sin(performance.now() / 260) * 0.25;
  }

  // ───────── 事件 → 動畫 ─────────
  const off = port.on((list) => {
    list.forEach((e) => {
      if (e.type === 'STONE_PLACED') dropStone(e.payload);
      if (e.type === 'DISC_PLACED') dropDisc(e.payload);
      if (e.type === 'TURN_PASSED' && ctx.toast) ctx.toast((e.payload.color === 'BLACK' ? '黑方' : '白方') + '沒有地方可下，自動略過');
    });
    sync();
  });
  function dropStone(p) {
    const i = p.row * n + p.col, v = p.color === 'BLACK' ? 1 : 2;
    clearSel();
    if (!stage || reduced()) return;
    animating.add(i);
    const fly = S.fly; fly.material = S.mat[v]; fly.visible = true;
    const to = cellPos(p.row, p.col, boardTop);
    const from = S.bowl[v].position.clone().add(new T.Vector3(0, 0.12, 0));
    const mid = from.clone().lerp(to, 0.5); mid.y = boardTop + 0.32;
    const st = { t: 0 }, ms = 520 / speed;
    fly.position.copy(from); fly.rotation.set(0.6, 0, 0.3);
    A.tween(st, { t: 1 }, ms, {
      ease: 'inOutSine',
      onUpdate: () => { const t = st.t, a = 1 - t; fly.position.set(a * a * from.x + 2 * a * t * mid.x + t * t * to.x, a * a * from.y + 2 * a * t * mid.y + t * t * to.y, a * a * from.z + 2 * a * t * mid.z + t * t * to.z); fly.rotation.x = 0.6 * a; fly.rotation.z = 0.3 * a; },
      onDone: () => {
        fly.scale.set(1.06, 0.86, 1.06);
        A.tween(fly.scale, [1, 1, 1], 180 / speed, { ease: 'outBack', onDone: () => { fly.visible = false; animating.delete(i); sync(); } });
      }
    });
  }
  function dropDisc(p) {
    clearSel();
    if (!stage) return;
    const i = p.row * 8 + p.col, v = p.color === 'BLACK' ? 1 : 2, d = S.disp[i];
    d.v = v; d.ang = v === 1 ? 0 : PI; d.t = 1; d.drop = reduced() ? 1 : 0; d.delay = 0;
    if (!reduced()) animating.add(i);
    p.flipped.forEach(([r, c], k) => {
      const j = r * 8 + c, f = S.disp[j];
      f.v = v; f.from = f.ang; f.to = v === 1 ? 0 : PI; if (f.to - f.from === 0) f.to += PI * 2;
      if (Math.abs(f.to - f.from) > PI + 0.01) f.to = f.from + (f.to > f.from ? PI : -PI);
      if (reduced()) { f.ang = f.to; f.t = 1; return; }
      f.t = 0; f.delay = 0.3 + k * 0.07; animating.add(j);
    });
    writeDiscs();
  }

  // ───────── 點選：先預覽、再確認 ─────────
  function cellAt(x, y) {
    const p = stage.pointOnPlane(x, y, boardTop);
    if (!p) return null;
    let c, r;
    if (isGo) { c = Math.round(p.x / cell + (n - 1) / 2); r = Math.round(p.z / cell + (n - 1) / 2); }
    else { c = Math.floor(p.x / cell + n / 2); r = Math.floor(p.z / cell + n / 2); }
    if (r < 0 || r >= n || c < 0 || c >= n) return null;
    if (isGo && cellPos(r, c, boardTop).distanceTo(p) > cell * 0.62) return null;
    return { r, c };
  }
  function onTap(e) {
    if (!stage || S.drag) return;
    const hit = cellAt(e.x, e.y);
    if (!hit) { clearSel(); return; }
    choose(hit.r, hit.c);
  }
  function choose(r, c) {
    const key = r + '_' + c;
    if (!port.seatId) { if (ctx.toast) ctx.toast('觀戰中，不能下'); return; }
    if (port.valid && !port.valid()) { say('你的席位現在交給 AI 託管中，按「接回」再下。'); return; }
    if (!mineTurn) { say(obs.over ? '這局已經結束了。' : obs.paused ? '暫停中，按「繼續」再下。' : '還沒輪到你。'); return; }
    if (!legalSet.has(key)) { flashBad(r, c); say(isGo ? '這個點已經有子了。' : '這裡夾不到對方的棋子，不能下。'); return; }
    if (sel === key) { submit(legalSet.get(key)); return; }
    select(r, c);
  }
  function select(r, c) {
    sel = r + '_' + c;
    const who = obs.public.toMove === 'BLACK' ? 1 : 2;
    if (stage) {
      S.ghost.visible = true;
      S.ghost.material = isGo ? S.ghost.material : S.ghost.material;
      const gm = Array.isArray(S.ghost.material) ? S.ghost.material[0] : S.ghost.material;
      gm.color.set(who === 1 ? '#2a2c30' : '#f4efe4');
      S.ghost.rotation.set(who === 1 || isGo ? 0 : PI, 0, 0);
      const p = cellPos(r, c, boardTop + (isGo ? 0.012 : S.discH / 2 + 0.012));
      S.ghost.position.copy(p).add(new T.Vector3(0, 0.05, 0));
      A.tween(S.ghost.position, p.toArray(), reduced() ? 0 : 220, { ease: 'out' });
      S.ring.visible = true; S.ring.position.copy(cellPos(r, c, boardTop + 0.002)); S.ring.material.color.set('#e3cc9a');
    }
    const a = legalSet.get(sel);
    say('預覽 ' + (isGo ? (r + 1) + '-' + (c + 1) : COLS[c] + (r + 1) + '，' + a.label.replace(/^落子 \S+/, '').replace(/[（）]/g, '')) + '・再點一次落子');
    draw2d();
  }
  function clearSel() { sel = null; if (stage && S.ghost) { S.ghost.visible = false; S.ring.visible = false; } status(); }
  function flashBad(r, c) {
    if (!stage) return;
    S.ring.visible = true; S.ring.position.copy(cellPos(r, c, boardTop + 0.002)); S.ring.material.color.set('#d69d8e');
    setTimeout(() => { if (!sel && S.ring) S.ring.visible = false; else if (sel && S.ring) S.ring.material.color.set('#e3cc9a'); }, 650);
  }
  function submit(a) {
    const res = port.act(a.legalActionId);
    if (res.accepted) return;
    // 被拒絕：預覽棋收回、說明原因
    if (stage && S.ghost.visible) {
      const p = S.ghost.position.clone();
      A.tween(S.ghost.position, [p.x, p.y + 0.06, p.z], reduced() ? 0 : 160, { ease: 'out', onDone: () => clearSel() });
    } else clearSel();
    say(CODE_ZH[res.code] || '這一步沒有被接受。');
    if (ctx.toast) ctx.toast(CODE_ZH[res.code] || '這一步沒有被接受。');
    sync();
  }
  let sayTimer = 0;
  function say(t) { if (ctx.status) ctx.status(t); clearTimeout(sayTimer); sayTimer = setTimeout(() => { if (!sel) status(); }, 3200); }
  function status() {
    if (!ctx.status) return;
    if (sel) return;
    if (mineTurn) ctx.status(isGo ? '輪到你（執' + (obs.public.toMove === 'BLACK' ? '黑' : '白') + '）・點交叉點預覽，再點一次落子' : '輪到你・黃銅點是可以下的位置');
    else ctx.status('');
  }

  // ───────── 2D 平面圖 ─────────
  const flat = document.createElement('div');
  flat.className = 'bgp-2d'; flat.hidden = true; flat.setAttribute('role', 'grid'); flat.setAttribute('aria-label', (isGo ? '五子棋' : '黑白棋') + '平面圖');
  container.appendChild(flat);
  let show2d = !!ctx.view2d || !stage, focusKey = null;
  flat.hidden = !show2d;
  function draw2d() {
    if (flat.hidden) return;
    const ins = insets(), W = host.clientWidth || container.clientWidth || 390, H = (container.clientHeight || 700) - ins.top - ins.bottom - 10;
    const size = Math.min(W - 24, H), u = size / (isGo ? n + 1 : n + 0.8);
    const o = isGo ? u : u * 0.4, cs = cells();
    let s = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" style="margin-top:' + (ins.top - ins.bottom) + 'px">';
    s += '<defs><radialGradient id="bgp-b" cx=".35" cy=".3"><stop offset="0" stop-color="#5d6166"/><stop offset=".65" stop-color="#121417"/></radialGradient><radialGradient id="bgp-w" cx=".35" cy=".3"><stop offset="0" stop-color="#fff"/><stop offset=".75" stop-color="#d8d1c1"/></radialGradient></defs>';
    s += '<rect x="0" y="0" width="' + size + '" height="' + size + '" rx="10" fill="' + (isGo ? '#d9ae6e' : '#1f4a37') + '"/>';
    const lineC = isGo ? 'rgba(48,30,14,.85)' : 'rgba(214,186,128,.7)';
    if (isGo) for (let i = 0; i < n; i++) { const p = o + i * u; s += '<line x1="' + o + '" y1="' + p + '" x2="' + (o + (n - 1) * u) + '" y2="' + p + '" stroke="' + lineC + '" stroke-width="1"/><line x1="' + p + '" y1="' + o + '" x2="' + p + '" y2="' + (o + (n - 1) * u) + '" stroke="' + lineC + '" stroke-width="1"/>'; }
    else for (let i = 0; i <= n; i++) { const p = o + i * u; s += '<line x1="' + o + '" y1="' + p + '" x2="' + (o + n * u) + '" y2="' + p + '" stroke="' + lineC + '"/><line x1="' + p + '" y1="' + o + '" x2="' + p + '" y2="' + (o + n * u) + '" stroke="' + lineC + '"/>'; }
    const lm = obs.public.lastMove, wl = obs.public.winLine || [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c, v = cs[i], key = r + '_' + c, x = isGo ? o + c * u : o + (c + 0.5) * u, y = isGo ? o + r * u : o + (r + 0.5) * u;
      const name = isGo ? (r + 1) + '-' + (c + 1) : COLS[c] + (r + 1);
      const what = v === 1 ? '黑子' : v === 2 ? '白子' : legalSet.has(key) && mineTurn ? '可以下' : '空';
      s += '<g class="bgp-cell" role="gridcell" tabindex="' + (key === (focusKey || (lm ? lm.row + '_' + lm.col : Math.floor(n / 2) + '_' + Math.floor(n / 2))) ? 0 : -1) + '" data-k="' + key + '" aria-label="' + name + '：' + what + (sel === key ? '，已預覽，再按一次落子' : '') + '">';
      s += '<rect x="' + (x - u / 2) + '" y="' + (y - u / 2) + '" width="' + u + '" height="' + u + '" fill="transparent"/>';
      if (v) s += '<circle cx="' + x + '" cy="' + y + '" r="' + u * 0.44 + '" fill="url(#bgp-' + (v === 1 ? 'b' : 'w') + ')"/>';
      else if (mineTurn && legalSet.has(key) && !isGo) s += '<circle cx="' + x + '" cy="' + y + '" r="' + u * 0.1 + '" fill="#e3cc9a" opacity=".8"/>';
      if (sel === key) s += '<circle cx="' + x + '" cy="' + y + '" r="' + u * 0.44 + '" fill="' + (obs.public.toMove === 'BLACK' ? '#2a2c30' : '#f4efe4') + '" opacity=".55" stroke="#e3cc9a" stroke-width="2"/>';
      if (lm && lm.row === r && lm.col === c) s += '<circle cx="' + x + '" cy="' + y + '" r="' + u * 0.12 + '" fill="#c96a5a"/>';
      if (wl.some((q) => q[0] === r && q[1] === c)) s += '<circle cx="' + x + '" cy="' + y + '" r="' + u * 0.2 + '" fill="none" stroke="#e3cc9a" stroke-width="2"/>';
      s += '<circle class="bgp-focus" cx="' + x + '" cy="' + y + '" r="' + u * 0.5 + '" fill="none" stroke="none"/></g>';
    }
    s += '</svg>';
    flat.innerHTML = s;
  }
  flat.addEventListener('click', (e) => { const g = e.target.closest('[data-k]'); if (!g) return; const [r, c] = g.dataset.k.split('_').map(Number); focusKey = g.dataset.k; choose(r, c); });
  flat.addEventListener('keydown', (e) => {
    const g = e.target.closest('[data-k]'); if (!g) return;
    let [r, c] = g.dataset.k.split('_').map(Number);
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); focusKey = g.dataset.k; choose(r, c); refocus(); return; }
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!mv) return;
    e.preventDefault(); r = Math.max(0, Math.min(n - 1, r + mv[0])); c = Math.max(0, Math.min(n - 1, c + mv[1])); focusKey = r + '_' + c; draw2d(); refocus();
  });
  function refocus() { const el = flat.querySelector('[data-k="' + focusKey + '"]'); if (el) el.focus(); }

  sync();
  if (!stage || show2d) draw2d();
  // 一開始就是 2D（上次選了 2D、或重播）：3D 不要在不透明的平面圖後面每幀畫
  if (stage && show2d) stage.stop();

  return {
    park() { if (stage) stage.stop(); },
    unpark() { if (stage && !show2d) stage.start(); sync(); },
    resize() { if (stage) { stage.resize(); fit(false); } draw2d(); },
    speed(x) { speed = x || 1; },
    view2d(on) { show2d = !!on || !stage; flat.hidden = !show2d; if (stage) { if (show2d) stage.stop(); else { stage.start(); sync(); } } if (show2d) draw2d(); },
    dispose() { off(); clearTimeout(sayTimer); if (stage) stage.dispose(); host.remove(); flat.remove(); },
    /** 測試用：目前的 3D 統計 */
    stats() { return stage ? { calls: stage.stats.calls, triangles: stage.stats.triangles, quality: W3D.quality } : null; },
    _stage: stage,
    /** 測試用：某個交叉點在螢幕上的位置（client 座標） */
    _screen(r, c) { if (!stage) return null; const p = stage.toScreen(cellPos(r, c, boardTop)), b = host.getBoundingClientRect(); return { x: b.left + p.x, y: b.top + p.y }; }
  };
}
export default { mount };
