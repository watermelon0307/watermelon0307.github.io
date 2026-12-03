/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   WARMTH 3D TABLETOP — os/w3d-tabletop.js（共用 3D 桌遊套件，原生 ES module，建在 os/w3d.js 上）
   給狼人殺、大富翁與之後的桌遊共用的零件：桌子、地板、座位、玩家、卡牌、籌碼與標記、骰盤、棋盤軌道、房子、箭頭、燈光、蠟燭、鏡頭、疊在上面的名牌、點選與拖曳。
   活文件與自我測試：os/w3d-tabletop-demo.html（牌桌／圓桌局／棋盤三個場景，右上角有「自我測試」；?scene=circle&n=11 可以看 12 人局）。
   AI 玩家的個性在 os/tabletop-ai.js（window.TabletopAI）。

   載入
     import TT from './w3d-tabletop.js';            一般 script 可用 window.W3DTabletop（載入後會發 'w3d-tabletop:ready'）
     const stage = W3D.stage(el, {...});             場景、材質、動畫都還是 W3D 的；這裡的零件都是普通的 Object3D，自己加進 stage.scene
   單位是公尺；桌面中心在原點上方（y＝桌面高度），鏡頭在 +Z 這一側。會動的方法（move／flip／hop／roll…）都回傳 Promise，可以 await；
   「減少動態」（W3D.reduced）時直接到終點。零件上色用 W3D.mat，所以畫質切換、stage.dispose() 都跟著 stage 走，不必另外釋放。
   手機上看得清楚比尺寸寫實重要：卡牌、籌碼、棋子都故意做得比真的大。

   ── 桌子、地板、座位 ──────────────────────────────────────────────────────────────────────────
   TT.table({ shape:'round'|'rect', radius=1.2 | size:[寬,深], height=0.76, top:'felt'|'wood'|'stone'|material, color（桌面顏色）,
              rail:'leather'|'wood'|false, railColor, trim:'brass'|'silver'|false, base:'pedestal'|'legs'|false, wood:'walnut'|'darkWood'|'oak' })
       → Group：.top（桌面高度）、.inner（圍邊以內可以放東西的半徑，或 [寬,深]）、.surface（桌面那片 Mesh，點選用）、
         .at(x, z, lift=0) → 桌面上的世界座標、.contains(x, z)、.radius｜.size、.shape
   TT.floor({ radius=8, material:'plain'|'wood'|'stone'|'concrete'|'carpet'|material, color, rug:{ radius, color, border }|false, fade })
       → Group：一片地板＋桌下的圓地毯；遠處用一圈跟背景同色的紗淡出（低角度鏡頭看不到地板的邊）。.base／.rug／.veil
   TT.ring(n, { radius, y=0, start=90, dir=1, arc=360, gap, even:'screen', pitch=0.66, toward:[x,y,z], bias=0.5 })
       → [{ i, deg, pos:Vector3, yaw, yawCenter（正對桌心的朝向）, out:Vector3（往外的方向）, room（離最近的鄰座多遠） }]，陣列本身也有 .room（最小值）
       一圈座位。角度：0＝右（+X）、90＝最前面（+Z，靠近鏡頭）、270＝正後方；start 是 0 號座位的位置，dir＝1 在畫面上順時針。
       gap＝前面留給鏡頭（玩家自己）的缺口，單位是度：TT.ring(7, { gap: 112 }) 會把七個人左右對稱排在後面的弧線上。
       even:'screen'＝沿著「畫面上被壓扁的橢圓」等距排（兩側角度拉開、後面排密），從斜上方看每個人的間隔才一樣；人多時一定要開。
       toward＋bias＝座位稍微轉向某一點（通常是鏡頭）：立牌是扁的，側邊的座位不轉的話只看得到邊。
       人物大小：立牌寬 0.36、半身像肩寬約 0.6，乘上 scale 要小於 seats.room；示範頁用 scale = 0.95 * min(1, seats.room / 0.5)。
   TT.sides(n, { size:[寬,深], y=0, margin }) → 長桌四邊的座位（同樣的格式）

   ── 玩家 ──────────────────────────────────────────────────────────────────────────────────────
   TT.player({ name, avatar, color, kind:'standee'|'bust', finish, scale=1, label }) → Object3D（包了一個 W3D.figure，再加桌遊用得到的東西）
       standee＝壓克力立牌（頭像最大、最好認，預設）；bust＝半身像（雕塑感，頭像只是胸前一枚小徽章）
       .figure（W3D.figure 本體）   .setState('idle'|'listen'|'speak'|'think'|'nod'|'away')   .lookAt(pos|null) 只轉頭   .face(pos) 整個人轉向
       .turn(bool)      腳下一圈光＝輪到這個人            .mark(color|null)   腳下的色環（被指認、被投票、選取）
       .out(bool)       出局：變暗、低頭；.isOut           .badge(token|null)  頭頂掛一個標記（警徽之類，給 TT.token 做的東西）
       .anchor(dy=0) → Vector3   頭頂上方的世界座標（放名牌、對話泡泡、箭頭的起點）      .kind   .height

   ── 卡牌 ──────────────────────────────────────────────────────────────────────────────────────
   TT.card({ w=0.2, h=0.28, r, thickness, front, back, faceUp=false, glow=0 }) → Object3D（平放在桌上；牌的「上緣」朝 −Z）
       front／back：貼圖｜圖片網址｜畫面的函式 (ctx, W, H) => {}｜{ title, glyph… }（＝TT.face.card 的參數）
       .faceUp（讀／寫，寫入不帶動畫）   .flip(ms=520, { lift }) → Promise   翻面（沿長邊翻，中途抬起）
       .raise(bool, ms=380, { tilt }) → Promise   立起來給「牌的下緣那一側」的人看（下緣留在桌上）；.raised
       .setFront(x)／.setBack(x)   .highlight(color|null)
   TT.face.card({ title, sub, glyph, index, tone:'ivory'|'night'|色碼, accent, draw(ctx, W, H, info) }) → 卡面貼圖（同樣的參數共用同一張）
   TT.face.back({ tone, accent, pattern:'lattice'|'rays'|'moon', mark }) → 卡背貼圖      TT.face.paint(key, (ctx, W, H) => {}, { w, h }) → 自己畫一張
   TT.deck({ count=30, w, h, back }) → 一疊牌：.count（寫入會變薄）、.topPos() → 最上面那張的位置
   TT.deal(cards, targets, { from, ms=420, stagger=110, arc=0.18, faceUp, inset, y }) → Promise    從 from（deck 或座標）一張一張發出去
       targets 可以直接給座位（TT.ring／TT.sides 的回傳）：牌會放在座位往桌心 inset 的地方，並轉成「坐在那裡的人看是正的」；
       也可以給 [{ pos, yaw }]。from 是 deck 的話每發一張就薄一點。
   TT.fan(cards, { center:[x,y,z], radius=0.9, spread=0.5（弧度）, yaw=0, lift=0.002 }) → [{ pos, yaw }]   一手牌攤成扇形的位置（不動牌，回傳位置）

   ── 籌碼與標記 ────────────────────────────────────────────────────────────────────────────────
   TT.chip({ color, edge, label, radius=0.045, height=0.011 }) → 一枚籌碼（側面有條紋、頂面有字）
   TT.stack({ color, edge, label, count, max, radius, height, jitter }) → 一疊（一次畫完）：.count（讀／寫）、.topPos()
   TT.token({ shape:'disc'|'star'|'gem'|'cube'|'shield'|'drop', color, size=0.06, material:'brass'|'gold'|'silver'|'glass'|'plastic'|'ceramic'|material, glyph })
   TT.marker({ radius=0.16, color, opacity, pulse=true }) → 平貼在桌面的光圈：.set({ color, radius, opacity })、.pulse(bool)、.show(bool, ms) → Promise
   TT.arrow(from, to, { color, height=0.25, width, head, opacity }) → 一道彎過去的箭頭（投票、指認）
       .set(from, to)   .grow(ms=450) → Promise（從起點長過去）   .fade(ms) → Promise（淡出後自己移除）   .setColor(c)
   TT.move(obj, { pos, yaw | rot:[x,y,z] | quat, scale, ms=500, arc（中途抬多高）, spin（整數圈）, ease, delay }) → Promise   任何零件都能用的移動

   ── 骰子 ──────────────────────────────────────────────────────────────────────────────────────
   TT.diceTray({ size:[寬,深]=[0.62,0.46], wall=0.07, color（絨布色）, rim:'walnut'|…, dice:{ size, color, pip, accent } }) → Group
       放到定位、加進場景之後再擲（物理世界照當下的位置建；之後要搬位置請先 .reset()）
       await tray.roll({ count=2, want:[點數…], seed, speed, onContact(strength, mesh) }) → { results, sum, seed, dice, duration }
           want 指定點數時軌跡不變、只轉骰子外觀（引擎的 W3D.dice.throw），所以遊戲邏輯先決定點數、再叫它演出來；骰子留在盤裡，下次擲會重用
       .dice（目前的骰子 Mesh）   .clearDice()   .reset()   .busy

   ── 棋盤軌道（大富翁那種繞一圈的格子）────────────────────────────────────────────────────────
   TT.track({ count=28, tile:[寬,深]=[0.2,0.3], gap=0.006 }) → { count, size（整圈邊長）, inner（中間空地邊長）, tiles:[{ i, pos, yaw, w, d, corner, side }],
       at(i) → 第 i 格的中心（i 會自動繞回來）   path(from, steps) → [Vector3…]（一步一格，含終點、不含起點；steps 可以是負的）
       slot(i, k, n) → 同一格站 n 個棋子時第 k 個的位置   lot(i) → 蓋房子的位置（靠盤心那一側）
       build({ y, height, tone:'night'|'ivory', color(i), stripe(i), owner(i), label(i), sub(i), draw(ctx, i, cell), facing:'front'|'out' }) → Group
           格子、色條、擁有者、文字各一個 draw call（168 格也一樣）。facing 'front'＝每格的字都正對前方的鏡頭（預設，手機上才讀得到）；'out'＝朝盤外
           draw 可以自己在每格的文字圖上畫圖示（cell＝{ cx, cy, w, h, ink, soft, unit }；回傳 true 表示不要再畫預設的字）
           .setColor(i, c) 格子底色   .setStripe(i, c|null) 靠盤心的分區色條   .setOwner(i, c|null) 靠盤外的擁有者色條
           .flash(i, color, ms) → Promise 閃一下   .tileAt(交點或座標) → 第幾格（−1＝不在格子上）   .top（格子厚度）
       格子從右前角（0 號）開始往左走，在畫面上順時針，四個角是方的——和 os/Tycoon.html 現有棋盤的編號完全一樣（88／96／168 格都可以）。
       (count − 4) 要能被 4 整除。
   TT.hop(obj, points, { ms=260（每一跳）, height=0.12, squash=true, onStep(k, point) }) → Promise   棋子沿著 points 一格一格跳
   TT.houses({ max=64, size=0.07, color, roof }) → 一大片房子（全部的牆一個 draw call、全部的屋頂一個）
       .put(id, { pos, yaw, level:1…4, color, roof }, { pop:false 不要彈出動畫 }) → Promise（同一個 id 再 put 就是改建）
       .drop(id)   .dropAll()   .has(id)   .get(id)   .count
   TT.house({ level:1…4, color, roof, size=0.07 }) → 單獨一棟（1 小屋、2 樓房、3 雙棟、4 高樓）；只有幾棟時用這個

   ── 燈光、蠟燭、鏡頭 ──────────────────────────────────────────────────────────────────────────
   TT.lights(stage, { preset:'parlor'|'day'|'night'|'dusk'|'spot', table, shadows, env:false, background:false }) → { fill, key, lamp, preset, to(preset, ms=900), dispose() }
       parlor 暖色吊燈的牌桌｜day 明亮的白天｜night 藍色月光（配蠟燭）｜dusk 黃昏｜spot 只打亮桌子中間。會一起換環境貼圖與背景色。
   TT.candles(seats, { scale=0.5, inset=0.2, y, light:'shared'|true|false, shared=1.5, pool, color }) → Group：每個座位前一支蠟燭
       .lit(i, bool, ms)   .all(bool, ms)   .count（還亮著幾支）   .list   .lamp（共用的補光）
       十幾支蠟燭只用一盞共用的補光＋桌面光斑，亮度跟著還亮著的數量走（每支各開一盞點光太貴，引擎也會限制數量）
   TT.shots(stage, { table, seats, radius, margin }) → 定義鏡頭並回傳名單：'table'（斜上方看整張桌子）、'top'（俯視）、'low'（貼近桌面）、
       'seat:<i>'（從第 i 個座位後面看出去）、'face:<i>'（看第 i 個座位的人）。之後用 stage.rig.shot(名字, ms)。
   TT.fit(stage, { radius, height, pitch（弧度，往下看的角度）, margin=1.12, look, fov }) → { pos, look, fov }   「剛好把半徑 radius 的桌面放進畫面」的鏡頭位置
   TT.frame(stage, target, { radius=0.5, pitch=0.6, yaw=0, lift, ms=800, fov }) → Promise   特寫：鏡頭飛過去框住 target（Object3D｜Vector3｜[x,y,z]）周圍 radius 公尺
       要一路跟著移動中的東西，用引擎的 stage.rig.follow(obj, {...})。

   ── 疊在畫面上的字（名牌、對話泡泡、飄字）──────────────────────────────────────────────────────
   const L = TT.labels(stage, { className });
     L.add(target, { text | html, cls, dy（往上偏幾個像素）, offset:[x,y,z] }) → { el, set(text), html(h), show(bool), remove() }
         target：Object3D｜TT.player（會用頭頂的位置）｜Vector3｜() => Vector3。位置每幀跟著 3D 走；跑到鏡頭後面會自動藏起來。
     L.float(target, text, { cls, ms=1100, rise=34 })   往上飄一下就消失的字（+$200 之類）；rise:0 就是「出現一下就消失」的提示
     L.dispose()        場景銷毀時會自動清掉。外觀由呼叫端的 CSS 決定（給 cls 就能整個蓋掉預設樣式），不會擋住點擊。

   ── 點選與拖曳 ────────────────────────────────────────────────────────────────────────────────
   const K = TT.pick(stage, { plane（拖曳時貼著哪個高度，數字或 (obj) => 數字，預設 0）, miss(e)（點到空白） });
     K.on(obj, { tap(e), hold(e), hover(on, obj), drag({ phase:'start'|'move'|'end', point:Vector3, obj, x, y }) }) → 取消函式
     K.off(obj)   K.dispose()      有掛 drag 的物件被拖的時候不會轉動鏡頭。obj 可以是任何零件（TT.player、TT.card、TT.token…）。
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
import W3D from './w3d.js';

const T = W3D.T, A = W3D.anim, G = W3D.geo, M = W3D.mat, U = W3D.util;
const PI = Math.PI, TAU = PI * 2, D2R = PI / 180;
const clamp = U.clamp, lerp = U.lerp;
const vec = (p) => U.v3(p, new T.Vector3());
const col = (c) => U.col(c);
const SERIF = '"Noto Serif TC", "Songti TC", "STSong", "Source Han Serif TC", "PMingLiU", serif';
const TT = { version: '1.0.0', W3D };
const yawMix = (a, b, t) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + d * t; };
const softDot = () => W3D.assets.canvasTex('tt-softdot', 128, 128, (x) => {
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.62)'); g.addColorStop(0.6, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
}, { repeat: false });

/* ───────────────────────── 環境貼圖（桌遊專用）─────────────────────────
   從正前方斜上往下看桌面時，平放的金屬（籌碼、警徽、獎章）反射到的是「對面上方」那一塊天空：
   那裡要有一大片柔光，金屬才不會一片黑。所以每個環境都在對面上方（−Z、仰角約 40°）放了一片。 */
W3D.env.define('tt-parlor', (h) => {
  h.dome('#3a2616', '#22150c', '#120a06');
  h.panel('#ffd9a8', 9, [0, 9, 0], [4.5, 4.5]);                    // 正上方的吊燈
  h.panel('#ffe4c2', 2.6, [0, 6.2, -7.8], [13, 5.5]);              // 對面上方的大片柔光
  h.panel('#ffcf9a', 1.4, [-8.5, 4, 1], [6, 7]);
  h.panel('#a9c2f0', 1.5, [8.5, 4, 2], [5, 7]);                    // 右側帶一點冷色，金屬才有冷暖對比
  h.panel('#ffb977', 7, [5.5, 1.2, 7], [1.1, 1.5]);                // 身後的檯燈
  h.panel('#2b1a0e', 1, [0, -7, 0], [40, 40]);
});
W3D.env.define('tt-day', (h) => {
  h.dome('#565c68', '#383b42', '#1c1d21');
  h.panel('#ffffff', 1.8, [0, 9, 0], [9, 9]);                      // 頭頂不能太亮：上了亮漆的深色桌面會整片反白
  h.panel('#fff6e8', 2.2, [0, 6.2, -7.8], [14, 6]);
  h.panel('#fff1dc', 6, [-8, 5, 4], [5, 7]);                       // 左前方的窗
  h.panel('#dbe7ff', 3.2, [8.5, 3.5, -2], [3, 8]);
  h.panel('#45464b', 1, [0, -7, 0], [40, 40]);
});
W3D.env.define('tt-night', (h) => {
  h.dome('#0a1024', '#0b1020', '#04050a');
  h.panel('#9db8ee', 3.2, [0, 6.2, -7.8], [12, 5]);                // 對面上方的月光
  h.disc('#dfe8ff', 14, [-5, 8, -4], 0.9);                         // 月亮
  h.panel('#4d66a8', 1.4, [-8.8, 3, 1], [5, 7]);
  h.panel('#ffb066', 5, [6, 0.6, 6.5], [0.7, 1]);                  // 遠處一點暖光，冷色調才不會死
  h.panel('#05060c', 1, [0, -7, 0], [40, 40]);
});

/* ───────────────────────── 移動 ───────────────────────── */
/** 任何零件的移動：位置（可帶拋物線）、朝向、大小一起補間。同一個物件再呼叫一次會取代上一段 */
function move(obj, o) {
  o = o || {};
  const p0 = obj.position.clone(), p1 = o.pos ? vec(o.pos) : p0.clone();
  const q0 = obj.quaternion.clone();
  const q1 = o.quat ? o.quat.clone() : o.rot ? new T.Quaternion().setFromEuler(new T.Euler(o.rot[0] || 0, o.rot[1] || 0, o.rot[2] || 0)) : o.yaw != null ? new T.Quaternion().setFromEuler(new T.Euler(0, o.yaw, 0)) : null;
  const s0 = obj.scale.x, s1 = o.scale == null ? s0 : o.scale, arc = o.arc || 0, spin = Math.round(o.spin || 0), st = { t: 0 }, qs = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  if (obj.userData.ttMove) obj.userData.ttMove.cancel();
  const apply = () => {
    const t = st.t;
    obj.position.lerpVectors(p0, p1, t); if (arc) obj.position.y += Math.sin(t * PI) * arc;
    if (q1) obj.quaternion.copy(q0).slerp(q1, t);
    if (spin) { if (!q1) obj.quaternion.copy(q0); obj.quaternion.multiply(qs.setFromAxisAngle(up, t * TAU * spin)); }
    if (s1 !== s0) obj.scale.setScalar(lerp(s0, s1, t));
  };
  const h = A.tween(st, { t: 1 }, o.ms == null ? 500 : o.ms, { ease: o.ease || 'inOut', delay: o.delay || 0, onUpdate: apply });
  obj.userData.ttMove = h;
  return Promise.resolve(h).then((done) => { if (obj.userData.ttMove === h) { obj.userData.ttMove = null; if (done) { st.t = 1; apply(); } } return !!done; });
}
TT.move = move;
const shadowed = (m, cast, receive) => { m.castShadow = cast !== false; m.receiveShadow = receive !== false; return m; };

/* ───────────────────────── 桌子 ───────────────────────── */
function topMaterial(o) {
  if (o.top && o.top.isMaterial) return o.top;
  if (o.top === 'wood') return M[o.wood || 'walnut']({ repeat: [1.6, 1.6], color: o.color });
  if (o.top === 'stone') return M.blackStone({ polish: 0.7, color: o.color, repeat: [1.4, 1.4] });
  return M.felt({ color: o.color || '#14402f', repeat: [9, 9] });
}
TT.table = (o) => {
  o = o || {};
  const g = new T.Group(); g.name = 'tt:table';
  const H = o.height == null ? 0.76 : o.height, round = o.shape !== 'rect', TH = 0.07;
  const wood = () => M[o.wood || 'walnut']({ repeat: [1.4, 1.4] });
  const railMat = o.rail === false ? null : o.rail === 'wood' ? wood() : M.leather({ color: o.railColor || '#3a2418', repeat: [6, 2] });
  const trimMat = o.trim === false ? null : o.trim === 'silver' ? M.silver({ roughness: 0.3 }) : M.brass({ polish: 0.75 });
  const top = topMaterial(o);
  let surface, inner;
  if (round) {
    const R = o.radius || 1.2, RW = railMat ? Math.min(0.12, R * 0.12) : 0.02, RI = R - RW;
    // 桌面：一片圓（UV 用公尺，絨布的紋路才不會被拉大）
    const tg = new T.CircleGeometry(RI + 0.004, 96); tg.rotateX(-PI / 2); G.planarUV(tg, { axis: 'y', scale: 1 });
    surface = shadowed(new T.Mesh(tg, top), false, true); surface.position.y = H; g.add(surface);
    // 桌身：一圈木頭的裙邊，下緣往內收
    const apron = shadowed(new T.Mesh(G.lathe([[RI * 0.6, H - TH - 0.02], [R - 0.05, H - TH], [R - 0.004, H - TH + 0.012], [R, H - 0.02], [R, H - 0.004], [RI - 0.002, H - 0.004], [RI - 0.002, H - 0.0005]], 96), wood()));
    g.add(apron);
    if (railMat) {                                              // 圍邊：一圈微微鼓起的皮革
      const rail = shadowed(new T.Mesh(G.lathe([[RI - 0.004, H - 0.002], [RI, H + 0.016], [RI + RW * 0.3, H + 0.026], [RI + RW * 0.7, H + 0.024], [R - 0.006, H + 0.012], [R + 0.004, H - 0.006], [R + 0.002, H - 0.018]], 96, { smooth: 26 }), railMat));
      g.add(rail);
    }
    if (trimMat) { const tr = new T.Mesh(new T.TorusGeometry(RI - 0.008, 0.0035, 6, 120), trimMat); tr.rotation.x = PI / 2; tr.position.y = H + 0.002; g.add(tr); }
    inner = RI - 0.02;
    g.radius = R; g.contains = (x, z) => Math.hypot(x, z) <= inner;
    if (o.base !== false) {
      if (o.base === 'legs') {
        for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, leg = shadowed(new T.Mesh(G.lathe([[0.028, 0], [0.034, 0.02], [0.03, 0.2], [0.042, H - TH - 0.04], [0.05, H - TH]], 16), wood())); leg.position.set(Math.cos(a) * R * 0.66, 0, Math.sin(a) * R * 0.66); g.add(leg); }
      } else {
        g.add(shadowed(new T.Mesh(G.lathe([[0, 0], [R * 0.46, 0], [R * 0.47, 0.012], [R * 0.44, 0.03], [R * 0.2, 0.07], [R * 0.1, 0.16], [R * 0.085, 0.36], [R * 0.11, 0.5], [R * 0.24, 0.62], [R * 0.5, H - TH - 0.02], [R * 0.6, H - TH - 0.02]], 64, { smooth: 40 }), wood())));
      }
    }
  } else {
    const W = (o.size && o.size[0]) || 2.0, D = (o.size && o.size[1]) || 1.3, RW = railMat ? 0.1 : 0.02, cr = Math.min(0.16, Math.min(W, D) * 0.18);
    const tg = new T.ShapeGeometry(G.shape.roundRect(W - RW * 2 + 0.008, D - RW * 2 + 0.008, Math.max(0.01, cr - RW)), 12); tg.rotateX(-PI / 2); G.planarUV(tg, { axis: 'y', scale: 1 });
    surface = shadowed(new T.Mesh(tg, top), false, true); surface.position.y = H; g.add(surface);
    const body = shadowed(new T.Mesh(G.boxUV(G.bevel(G.shape.roundRect(W, D, cr), TH, 0.012, { curve: 10 }), 1), wood())); body.rotation.x = -PI / 2; body.position.y = H - TH / 2 - 0.004; g.add(body);
    if (railMat) {
      const sh = G.shape.roundRect(W + 0.006, D + 0.006, cr + 0.003); sh.holes.push(new T.Path(G.shape.roundRect(W - RW * 2, D - RW * 2, Math.max(0.01, cr - RW)).getPoints(10).reverse()));
      const rail = shadowed(new T.Mesh(G.boxUV(G.bevel(sh, 0.034, 0.014, { curve: 10, segments: 4 }), 2), railMat)); rail.rotation.x = -PI / 2; rail.position.y = H + 0.006; g.add(rail);
    }
    if (trimMat) {
      const sh = G.shape.roundRect(W - RW * 2 + 0.004, D - RW * 2 + 0.004, Math.max(0.01, cr - RW)); sh.holes.push(new T.Path(G.shape.roundRect(W - RW * 2 - 0.01, D - RW * 2 - 0.01, Math.max(0.008, cr - RW - 0.005)).getPoints(10).reverse()));
      const tr = new T.Mesh(G.bevel(sh, 0.004, 0.001, { curve: 10, segments: 1 }), trimMat); tr.rotation.x = -PI / 2; tr.position.y = H + 0.0022; g.add(tr);
    }
    inner = [W - RW * 2 - 0.04, D - RW * 2 - 0.04];
    g.size = [W, D]; g.contains = (x, z) => Math.abs(x) <= inner[0] / 2 && Math.abs(z) <= inner[1] / 2;
    if (o.base !== false) for (let i = 0; i < 4; i++) {
      const leg = shadowed(new T.Mesh(G.lathe([[0.03, 0], [0.036, 0.02], [0.03, 0.22], [0.044, H - TH - 0.03], [0.052, H - TH]], 16), wood()));
      leg.position.set((i % 2 ? 1 : -1) * (W / 2 - 0.14), 0, (i < 2 ? 1 : -1) * (D / 2 - 0.14)); g.add(leg);
    }
  }
  surface.name = 'tt:table:surface';
  g.top = H; g.inner = inner; g.surface = surface; g.shape = round ? 'round' : 'rect';
  g.at = (x, z, lift) => { g.updateWorldMatrix(true, false); return g.localToWorld(new T.Vector3(x, H + (lift || 0), z)); };
  return g;
};

/* ───────────────────────── 地板 ─────────────────────────
   桌子不要浮在一片黑裡：一片地板＋桌下一塊圓地毯，遠處用一圈「跟背景同色」的紗淡出，低角度的鏡頭才看不到地板的邊。 */
TT.floor = (o) => {
  o = o || {};
  const R = o.radius || 8, g = new T.Group(); g.name = 'tt:floor';
  const kind = o.material == null ? 'plain' : o.material;
  const mat = kind && kind.isMaterial ? kind
    : kind === 'wood' ? M[o.wood || 'darkWood']({ repeat: [R * 0.5, R * 0.5], color: o.color })
    : kind === 'stone' ? M.blackStone({ polish: o.polish == null ? 0.3 : o.polish, repeat: [R * 0.7, R * 0.7], color: o.color })
    : kind === 'concrete' ? M.concrete({ color: o.color || '#4a4d55', repeat: [R * 0.5, R * 0.5] })
    : kind === 'carpet' ? M.felt({ color: o.color || '#2a1c1e', repeat: [R * 5, R * 5] })
    : new T.MeshStandardMaterial({ color: col(o.color || '#1a1512'), roughness: 0.92, metalness: 0 });
  const fg = new T.CircleGeometry(R, 72); fg.rotateX(-PI / 2); G.planarUV(fg, { axis: 'y', scale: 2 * R });
  const floor = shadowed(new T.Mesh(fg, mat), false, true); floor.name = 'tt:floor:base'; g.add(floor);
  if (o.rug !== false) {
    const rg = Object.assign({}, typeof o.rug === 'object' ? o.rug : null), rr = rg.radius || 2.3, rc = col(rg.color || '#3b1820');
    const rgeo = new T.CircleGeometry(rr, 72); rgeo.rotateX(-PI / 2); G.planarUV(rgeo, { axis: 'y', scale: 1 });
    const rug = shadowed(new T.Mesh(rgeo, M.velvet({ color: rc, repeat: [1.2, 1.2] })), false, true); rug.position.y = 0.004; rug.name = 'tt:floor:rug'; g.add(rug);
    if (rg.border !== false) {                                   // 兩道細邊：地毯才有「織出來」的感覺
      const bm = new T.MeshStandardMaterial({ color: col(rg.border || '#b89a66'), roughness: 0.78, metalness: 0 });
      const b1 = new T.RingGeometry(rr * 0.9, rr * 0.915, 96), b2 = new T.RingGeometry(rr * 0.945, rr * 0.952, 96);
      const bgeo = T.mergeGeometries([b1, b2]); b1.dispose(); b2.dispose(); bgeo.rotateX(-PI / 2);
      const border = new T.Mesh(bgeo, bm); border.position.y = 0.0052; border.receiveShadow = true; border.userData.noPick = true; g.add(border);
    }
    g.rug = rug;
  }
  if (o.fade !== false) {
    const tex = W3D.assets.canvasTex('tt-floor-veil', 256, 256, (x) => {
      const gr = x.createRadialGradient(128, 128, 128 * 0.3, 128, 128, 128);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,.3)'); gr.addColorStop(0.72, 'rgba(255,255,255,.86)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
      x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    }, { repeat: false });
    const vgeo = new T.RingGeometry(R * 0.3, R * 1.002, 72, 1); vgeo.rotateX(-PI / 2);
    const P = vgeo.attributes.position, uv = vgeo.attributes.uv;
    for (let i = 0; i < P.count; i++) uv.setXY(i, P.getX(i) / (2 * R) + 0.5, P.getZ(i) / (2 * R) + 0.5);
    const vm = new T.MeshBasicMaterial({ map: tex, color: col(o.fade || '#000000'), transparent: true, depthWrite: false, toneMapped: false, fog: false });
    const veil = new T.Mesh(vgeo, vm); veil.position.y = 0.008; veil.renderOrder = 1; veil.userData.noPick = true; veil.userData.noReflect = true; veil.name = 'tt:floor:veil';
    // 顏色每幀跟著場景背景走（TT.lights 換時段時背景會變）
    if (!o.fade || o.fade === true) veil.onBeforeRender = (r, sc) => { if (sc.background && sc.background.isColor) vm.color.copy(sc.background); };
    g.add(veil); g.veil = veil;
  }
  g.radius = R; g.base = floor;
  return g;
};

/* ───────────────────────── 座位 ───────────────────────── */
const seatAt = (i, deg, r, y) => {
  const a = deg * D2R, x = Math.cos(a) * r, z = Math.sin(a) * r;
  return { i, deg, pos: new T.Vector3(x, y, z), yaw: Math.atan2(-x, -z), out: new T.Vector3(Math.cos(a), 0, Math.sin(a)) };
};
TT.ring = (n, o) => {
  o = o || {};
  const r = o.radius == null ? 1 : o.radius, dir = o.dir === -1 ? -1 : 1, gap = clamp(o.gap || 0, 0, 340), out = [];
  const arc = o.arc == null ? 360 - gap : o.arc, start = o.start == null ? 90 + dir * gap / 2 : o.start;
  const stepDeg = arc >= 360 ? 360 / Math.max(1, n) : (n > 1 ? arc / (n - 1) : 0);
  const to = o.toward ? vec(o.toward) : null, bias = to ? (o.bias == null ? 0.5 : o.bias) : 0;
  // even:'screen'——從正前方斜上看，圓桌是一個被壓扁的橢圓，等角排的話兩側的人會疊在一起。
  // 改成「沿著畫面上那個橢圓等距」：兩側角度拉開、後面排密一點，每個人在畫面上的間隔才一樣
  let degs = null;
  if (o.even === 'screen' && arc < 360 && n > 2) {
    // 不算透視：近的人在畫面上比較大、本來就需要比較寬的位置，兩者剛好抵銷
    const sp = Math.sin(o.pitch == null ? 0.66 : o.pitch), N = 720, acc = [0];
    const at = (deg) => { const a = deg * D2R; return [Math.cos(a), Math.sin(a) * sp]; };
    let prev = at(start);
    for (let q = 1; q <= N; q++) { const p = at(start + dir * arc * q / N); acc.push(acc[q - 1] + Math.hypot(p[0] - prev[0], p[1] - prev[1])); prev = p; }
    degs = []; let q = 0;
    for (let i = 0; i < n; i++) { const want = acc[N] * i / (n - 1); while (q < N && acc[q + 1] < want) q++; const f = acc[q + 1] > acc[q] ? (want - acc[q]) / (acc[q + 1] - acc[q]) : 0; degs.push(start + dir * arc * Math.min(N, q + f) / N); }
  }
  for (let i = 0; i < n; i++) {
    const s = seatAt(i, degs ? degs[i] : n === 1 && arc < 360 ? start + dir * arc / 2 : start + dir * i * stepDeg, r, o.y || 0);
    s.yawCenter = s.yaw;
    if (bias) s.yaw = yawMix(s.yaw, Math.atan2(to.x - s.pos.x, to.z - s.pos.z), bias);      // 立牌是扁的：側邊的座位要稍微轉向鏡頭才看得到臉
    out.push(s);
  }
  // room＝離最近的鄰座多遠（公尺）：人多的時候拿它來決定人物要縮多小（立牌寬 0.36、半身像肩寬約 0.6，乘上 scale 要小於 room）
  out.forEach((s, i) => {
    let m = Infinity;
    if (n > 1) { if (i > 0 || arc >= 360) m = Math.min(m, s.pos.distanceTo(out[(i + n - 1) % n].pos)); if (i < n - 1 || arc >= 360) m = Math.min(m, s.pos.distanceTo(out[(i + 1) % n].pos)); }
    s.room = isFinite(m) ? m : r * 2;
  });
  out.room = out.length ? Math.min.apply(null, out.map((s) => s.room)) : r * 2;
  return out;
};
TT.sides = (n, o) => {
  o = o || {};
  const W = (o.size && o.size[0]) || 2, D = (o.size && o.size[1]) || 1.3, m = o.margin == null ? 0.25 : o.margin, y = o.y || 0, out = [];
  const per = 2 * (W + D);
  for (let i = 0; i < n; i++) {
    // 從前緣中間開始，順時針沿著周長平均分
    let s = ((i + 0.5) / n * per + W / 2) % per, x, z, nx, nz;
    if (s < W) { x = W / 2 - s; z = D / 2 + m; nx = 0; nz = 1; }
    else if (s < W + D) { x = -W / 2 - m; z = D / 2 - (s - W); nx = -1; nz = 0; }
    else if (s < 2 * W + D) { x = -W / 2 + (s - W - D); z = -D / 2 - m; nx = 0; nz = -1; }
    else { x = W / 2 + m; z = -D / 2 + (s - 2 * W - D); nx = 1; nz = 0; }
    out.push({ i, deg: Math.atan2(z, x) / D2R, pos: new T.Vector3(x, y, z), yaw: Math.atan2(-nx, -nz), out: new T.Vector3(nx, 0, nz) });
  }
  return out;
};

/* ───────────────────────── 標記：光圈、箭頭 ───────────────────────── */
const ringTex = () => W3D.assets.canvasTex('tt-ring', 256, 256, (x) => {
  const g = x.createRadialGradient(128, 128, 60, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.62, 'rgba(255,255,255,.1)'); g.addColorStop(0.8, 'rgba(255,255,255,1)'); g.addColorStop(0.9, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
}, { repeat: false });
TT.marker = (o) => {
  o = o || {};
  const geo = new T.PlaneGeometry(1, 1); geo.rotateX(-PI / 2);
  const mat = new T.MeshBasicMaterial({ map: ringTex(), color: col(o.color || '#f1f0ed'), transparent: true, opacity: o.opacity == null ? 0.9 : o.opacity, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new T.Mesh(geo, mat); m.name = 'tt:marker'; m.renderOrder = 2; m.userData.noPick = true; m.userData.noReflect = true;
  let r = o.radius || 0.16, pulsing = o.pulse !== false, base = mat.opacity, shown = 1, ph = Math.random() * TAU;
  m.scale.setScalar(r * 2.5);
  m.update = (dt, t) => { const k = pulsing && !W3D.reduced ? 0.5 + 0.5 * Math.sin(t * 2.6 + ph) : 0.6; mat.opacity = base * shown * (0.62 + 0.38 * k); m.scale.setScalar(r * 2.5 * (1 + (pulsing && !W3D.reduced ? 0.05 * k : 0))); };
  m.set = (v) => { if (v.color != null) mat.color.copy(col(v.color)); if (v.radius != null) r = v.radius; if (v.opacity != null) base = v.opacity; return m; };
  m.pulse = (v) => { pulsing = !!v; return m; };
  const st = { k: 1 }; let showing = null;
  m.show = (v, ms) => {
    if (showing) showing.cancel();                               // 連續呼叫（先關再開）時，前一段的收尾不能把後一段蓋掉
    if (v && !m.visible) { st.k = 0; shown = 0; }
    m.visible = true;
    const h = A.tween(st, { k: v ? 1 : 0 }, ms == null ? 300 : ms, { onUpdate: () => { shown = st.k; } }); showing = h;
    return Promise.resolve(h).then((done) => { if (showing === h) { showing = null; if (done) { shown = v ? 1 : 0; if (!v) m.visible = false; } } return !!done; });
  };
  m.onBeforeRender = () => { m.update(0, W3D.time.value); };
  return m;
};
TT.arrow = (from, to, o) => {
  o = o || {};
  const g = new T.Group(); g.name = 'tt:arrow';
  const mat = new T.MeshBasicMaterial({ color: col(o.color || '#f1f0ed'), transparent: true, opacity: o.opacity == null ? 0.95 : o.opacity, toneMapped: false, depthWrite: false });
  const W = o.width || 0.011, HL = o.head || 0.065, SEG = 28;
  const tube = new T.Mesh(new T.BufferGeometry(), mat), head = new T.Mesh(new T.ConeGeometry(HL * 0.46, HL, 14), mat);
  tube.renderOrder = head.renderOrder = 3; tube.userData.noPick = head.userData.noPick = true; g.userData.noReflect = true;
  g.add(tube, head);
  let curve = null, full = 0;
  const tip = new T.Vector3(), tan = new T.Vector3(), yAxis = new T.Vector3(0, 1, 0);
  const headAt = (t) => { curve.getPoint(t, tip); curve.getTangent(t, tan); head.position.copy(tip); head.quaternion.setFromUnitVectors(yAxis, tan.normalize()); };
  g.set = (a, b) => {
    const p0 = vec(a), p2 = vec(b), d = p0.distanceTo(p2), mid = p0.clone().add(p2).multiplyScalar(0.5); mid.y += (o.height == null ? 0.25 : o.height) * clamp(d / 1.2, 0.5, 1.6);
    const dirv = p2.clone().sub(p0).normalize(); p2.addScaledVector(dirv, -HL * 0.6);       // 箭頭尖端剛好停在目標
    curve = new T.QuadraticBezierCurve3(p0, mid, p2);
    tube.geometry.dispose(); tube.geometry = new T.TubeGeometry(curve, SEG, W, 6, false); full = tube.geometry.index.count;
    tube.geometry.setDrawRange(0, full); headAt(1); head.visible = true;
    return g;
  };
  g.grow = (ms) => {
    const st = { t: 0 }; head.visible = false;
    return Promise.resolve(A.tween(st, { t: 1 }, ms == null ? 450 : ms, { ease: 'out', onUpdate: () => { tube.geometry.setDrawRange(0, Math.floor(full * st.t / 36) * 36); if (st.t > 0.06) { head.visible = true; headAt(clamp(st.t, 0.02, 1)); } } })).then(() => { tube.geometry.setDrawRange(0, full); headAt(1); head.visible = true; });
  };
  g.fade = (ms) => Promise.resolve(A.tween(mat, { opacity: 0 }, ms == null ? 300 : ms)).then(() => { if (g.parent) g.parent.remove(g); tube.geometry.dispose(); head.geometry.dispose(); mat.dispose(); });
  g.setColor = (c) => { mat.color.copy(col(c)); return g; };
  if (from && to) g.set(from, to);
  return g;
};

/* ───────────────────────── 玩家 ───────────────────────── */
TT.player = (o) => {
  o = o || {};
  const g = new T.Group(); g.name = 'tt:player:' + (o.name || '');
  const fig = W3D.figure({ avatar: o.avatar, name: o.name, color: o.color, kind: o.kind === 'bust' ? 'bust' : 'standee', finish: o.finish, label: o.label });
  const k = o.scale == null ? 1 : o.scale; fig.scale.setScalar(k); g.add(fig);
  const foot = (fig.kind === 'bust' ? 0.2 : 0.2) * k;
  const turn = TT.marker({ radius: foot, color: o.color || '#f1f0ed', opacity: 0.9 }); turn.position.y = 0.004; turn.visible = false; g.add(turn);
  const mark = TT.marker({ radius: foot * 1.3, color: '#ff6a5c', opacity: 0.85, pulse: false }); mark.position.y = 0.003; mark.visible = false; g.add(mark);
  const top = (fig.kind === 'bust' ? 1.0 : 0.55) * k;
  let badge = null, isOut = false;
  g.figure = fig; g.kind = fig.kind; g.height = top;
  g.setState = (s) => { if (!isOut || s === 'away') fig.setState(s); return g; };
  g.lookAt = (x, y, z) => { fig.lookAt(x, y, z); return g; };                        // 和 W3D.figure 一樣：只轉頭（整個人轉向用 face）；lookAt(null) 取消
  g.face = (p) => { const w = vec(p), s = g.getWorldPosition(new T.Vector3()); g.rotation.y = Math.atan2(w.x - s.x, w.z - s.z); return g; };
  g.turn = (v) => { turn.show(!!v, 260); if (v && !isOut) fig.setState('think'); else if (!isOut && fig.state === 'think') fig.setState('idle'); return g; };
  g.mark = (c) => { if (c) { mark.set({ color: c }); mark.show(true, 220); } else mark.show(false, 220); return g; };
  g.out = (v) => { isOut = !!v; fig.setState(isOut ? 'away' : 'idle'); if (isOut) turn.show(false, 200); return g; };
  g.badge = (tok) => {
    if (badge) { g.remove(badge); badge = null; }
    if (tok) { badge = tok; tok.position.set(0, top + 0.07 * k, 0); g.add(tok); }
    return g;
  };
  g.anchor = (dy) => g.localToWorld(new T.Vector3(0, top + (dy || 0), 0));
  Object.defineProperty(g, 'isOut', { get: () => isOut });
  return g;
};

/* ───────────────────────── 卡面 ───────────────────────── */
const FACE = { w: 512, h: 716 };
function roundRectPath(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
const TONES = {
  ivory: { bg: ['#f6f1e6', '#e9e1d0'], ink: '#1b2230', soft: 'rgba(27,34,48,.52)', line: 'rgba(27,34,48,.34)' },
  night: { bg: ['#1c2638', '#0f1622'], ink: '#eef1f6', soft: 'rgba(238,241,246,.6)', line: 'rgba(203,214,228,.36)' }
};
function toneOf(t) {
  if (!t || TONES[t]) return TONES[t || 'ivory'];
  const c = col(t), dark = c.getHSL({ h: 0, s: 0, l: 0 }).l < 0.5, b = c.clone().multiplyScalar(0.72);
  return { bg: ['#' + c.getHexString(), '#' + b.getHexString()], ink: dark ? '#f4f5f8' : '#1b2230', soft: dark ? 'rgba(244,245,248,.62)' : 'rgba(27,34,48,.55)', line: dark ? 'rgba(244,245,248,.36)' : 'rgba(27,34,48,.34)' };
}
TT.face = {
  /** 自己畫一張卡面：key 相同就共用同一張貼圖 */
  paint(key, draw, o) {
    const w = (o && o.w) || FACE.w, h = (o && o.h) || FACE.h;
    return W3D.assets.canvasTex('tt-face:' + key, w, h, (x) => { draw(x, w, h); }, { repeat: false });
  },
  card(o) {
    o = o || {};
    const key = 'c:' + [o.title, o.sub, o.glyph, o.index, o.tone, o.accent, o.draw ? (o.key || o.draw.toString().length) : ''].join('|');
    return TT.face.paint(key, (x, W, H) => {
      const tn = toneOf(o.tone), ac = o.accent || (o.tone === 'night' ? '#cbb58a' : '#8a6a3c');
      const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, tn.bg[0]); bg.addColorStop(1, tn.bg[1]);
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      x.strokeStyle = tn.line; x.lineWidth = 3; roundRectPath(x, 26, 26, W - 52, H - 52, 30); x.stroke();
      x.lineWidth = 1.2; roundRectPath(x, 38, 38, W - 76, H - 76, 22); x.stroke();
      if (o.index != null) {
        x.fillStyle = ac; x.font = '500 54px ' + SERIF; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(String(o.index), 84, 96);
        x.save(); x.translate(W - 84, H - 96); x.rotate(PI); x.fillText(String(o.index), 0, 0); x.restore();
      }
      const cy = o.title ? H * 0.42 : H * 0.5;
      if (o.draw) { x.save(); o.draw(x, W, H, { cx: W / 2, cy, ink: tn.ink, accent: ac }); x.restore(); }
      else if (o.glyph) {
        x.fillStyle = ac; x.globalAlpha = 0.16; x.beginPath(); x.arc(W / 2, cy, 132, 0, TAU); x.fill(); x.globalAlpha = 1;
        x.strokeStyle = ac; x.lineWidth = 2; x.beginPath(); x.arc(W / 2, cy, 132, 0, TAU); x.stroke();
        x.fillStyle = tn.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 ' + (Array.from(String(o.glyph)).length > 1 ? 104 : 168) + 'px ' + SERIF;
        x.fillText(String(o.glyph), W / 2, cy + 8);
      }
      if (o.title) {
        x.fillStyle = tn.ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 ' + (Array.from(String(o.title)).length > 5 ? 50 : 62) + 'px ' + SERIF;
        x.fillText(String(o.title), W / 2, H * 0.735);
        x.strokeStyle = ac; x.lineWidth = 2; x.beginPath(); x.moveTo(W / 2 - 46, H * 0.795); x.lineTo(W / 2 + 46, H * 0.795); x.stroke();
      }
      if (o.sub) { x.fillStyle = tn.soft; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '500 27px ' + W3D.font; x.fillText(String(o.sub).split('').join(' '), W / 2, H * 0.845); }
    });
  },
  back(o) {
    o = o || {};
    const key = 'b:' + [o.tone, o.accent, o.pattern, o.mark].join('|');
    return TT.face.paint(key, (x, W, H) => {
      const tn = toneOf(o.tone || 'night'), ac = o.accent || '#cbb58a';
      const bg = x.createLinearGradient(0, 0, W, H); bg.addColorStop(0, tn.bg[0]); bg.addColorStop(1, tn.bg[1]);
      x.fillStyle = bg; x.fillRect(0, 0, W, H);
      x.save(); roundRectPath(x, 40, 40, W - 80, H - 80, 22); x.clip();
      x.strokeStyle = ac; x.globalAlpha = 0.34; x.lineWidth = 1.4;
      if (o.pattern === 'rays') { for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; x.beginPath(); x.moveTo(W / 2, H / 2); x.lineTo(W / 2 + Math.cos(a) * 900, H / 2 + Math.sin(a) * 900); x.stroke(); } }
      else if (o.pattern === 'moon') { for (let r = 40; r < 700; r += 26) { x.beginPath(); x.arc(W / 2, H * 0.36, r, 0, TAU); x.stroke(); } }
      else { for (let d = -H; d < W + H; d += 30) { x.beginPath(); x.moveTo(d, 0); x.lineTo(d + H, H); x.stroke(); x.beginPath(); x.moveTo(d + H, 0); x.lineTo(d, H); x.stroke(); } }
      x.restore(); x.globalAlpha = 1;
      x.strokeStyle = ac; x.lineWidth = 3; roundRectPath(x, 26, 26, W - 52, H - 52, 30); x.stroke();
      x.lineWidth = 1.2; roundRectPath(x, 40, 40, W - 80, H - 80, 22); x.stroke();
      // 中央的徽記：一圈細環＋一枚菱形
      x.fillStyle = tn.bg[1]; x.beginPath(); x.arc(W / 2, H / 2, 84, 0, TAU); x.fill();
      x.strokeStyle = ac; x.lineWidth = 2.4; x.beginPath(); x.arc(W / 2, H / 2, 84, 0, TAU); x.stroke(); x.lineWidth = 1; x.beginPath(); x.arc(W / 2, H / 2, 70, 0, TAU); x.stroke();
      if (o.mark) { x.fillStyle = ac; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 76px ' + SERIF; x.fillText(String(o.mark), W / 2, H / 2 + 5); }
      else { x.fillStyle = ac; x.beginPath(); x.moveTo(W / 2, H / 2 - 38); x.lineTo(W / 2 + 24, H / 2); x.lineTo(W / 2, H / 2 + 38); x.lineTo(W / 2 - 24, H / 2); x.closePath(); x.fill(); }
    });
  }
};
const imgTex = new Map();
function faceTexture(src, fallback) {
  if (!src) return fallback();
  if (src.isTexture) return src;
  if (typeof src === 'function') return TT.face.paint('fn:' + src.toString().length + ':' + U.hashStr(src.toString()), src);
  if (typeof src === 'string') {
    if (!imgTex.has(src)) {
      const c = document.createElement('canvas'); c.width = FACE.w; c.height = FACE.h;
      const x = c.getContext('2d'); x.fillStyle = '#e9e1d0'; x.fillRect(0, 0, c.width, c.height);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      const img = new Image(); try { if (/^https?:/i.test(src) && new URL(src, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'; } catch (e) { /* 略過 */ }
      img.onload = () => { const k = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; try { x.drawImage(img, (c.width - w) / 2, (c.height - h) / 2, w, h); x.getImageData(0, 0, 1, 1); t.needsUpdate = true; } catch (e) { /* 跨網域不給讀：維持底色 */ } };
      img.src = src; imgTex.set(src, t);
    }
    return imgTex.get(src);
  }
  if (typeof src === 'object') return TT.face.card(src);
  return fallback();
}

/* ───────────────────────── 卡牌 ───────────────────────── */
const cardGeo = new Map();
function cardGeometry(w, h, r, th) {
  const key = [w, h, r, th].join('|'); if (cardGeo.has(key)) return cardGeo.get(key);
  const shape = G.shape.roundRect(w, h, r), front = new T.ShapeGeometry(shape, 6), fuv = front.attributes.uv;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) / w + 0.5, fuv.getY(i) / h + 0.5);
  const back = front.clone().rotateY(PI); front.translate(0, 0, th / 2); back.translate(0, 0, -th / 2);
  const pts = shape.getPoints(6), sp = [], su = [], si = [], sn = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], nx = b.y - a.y, ny = -(b.x - a.x), nl = Math.hypot(nx, ny) || 1, o = sp.length / 3;
    sp.push(a.x, a.y, th / 2, b.x, b.y, th / 2, b.x, b.y, -th / 2, a.x, a.y, -th / 2);
    for (let k = 0; k < 4; k++) { sn.push(nx / nl, ny / nl, 0); su.push(0.5, 0.5); }
    si.push(o, o + 2, o + 1, o, o + 3, o + 2);
  }
  const side = new T.BufferGeometry();
  side.setAttribute('position', new T.Float32BufferAttribute(sp, 3)); side.setAttribute('normal', new T.Float32BufferAttribute(sn, 3)); side.setAttribute('uv', new T.Float32BufferAttribute(su, 2)); side.setIndex(si);
  const g = T.mergeGeometries([front.toNonIndexed(), back.toNonIndexed(), side.toNonIndexed()], true);
  g.rotateX(-PI / 2);                                           // 平放：正面朝 +Y，卡片的「上方」朝 −Z
  front.dispose(); back.dispose(); side.dispose();
  g.userData.shared = true;
  cardGeo.set(key, g); return g;
}
const edgeMat = () => { const m = new T.MeshStandardMaterial({ color: 0xece6d8, roughness: 0.8 }); return m; };
TT.card = (o) => {
  o = o || {};
  const w = o.w || 0.2, h = o.h || 0.28, th = o.thickness || 0.003, r = o.r == null ? Math.min(w, h) * 0.07 : o.r, glow = o.glow || 0;
  const g = new T.Group(); g.name = 'tt:card';
  const stand = new T.Group(), pivot = new T.Group(); g.add(stand); stand.add(pivot);      // stand＝立起來用、pivot＝翻面用
  const mk = (tex) => new T.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0, emissive: new T.Color(0xffffff), emissiveMap: tex, emissiveIntensity: glow });
  const mf = mk(faceTexture(o.front, () => TT.face.card({ tone: 'ivory' }))), mb = mk(faceTexture(o.back, () => TT.face.back({})));
  const mesh = shadowed(new T.Mesh(cardGeometry(w, h, r, th), [mf, mb, edgeMat()]));
  mesh.position.y = th / 2; pivot.add(mesh);
  let up = !!o.faceUp, flipping = null;
  pivot.rotation.z = up ? 0 : PI;
  pivot.position.y = up ? 0 : th;                                // 翻面後貼回桌面
  g.w = w; g.h = h; g.mesh = mesh; g.thickness = th;
  Object.defineProperty(g, 'faceUp', { get: () => up, set: (v) => { up = !!v; if (flipping) { flipping.cancel(); flipping = null; } pivot.rotation.z = up ? 0 : PI; pivot.position.y = up ? 0 : th; } });
  g.flip = (ms, opt) => {
    const from = pivot.rotation.z, to = up ? PI : 0, st = { t: 0 }, lift = (opt && opt.lift) == null ? w * 0.55 : opt.lift;
    up = !up; if (flipping) flipping.cancel();
    const h2 = A.tween(st, { t: 1 }, ms == null ? 520 : ms, { ease: 'inOut', onUpdate: () => { pivot.rotation.z = lerp(from, to, st.t); pivot.position.y = Math.sin(st.t * PI) * lift + (lerp(from, to, st.t) / PI) * th; } });
    flipping = h2;
    return Promise.resolve(h2).then((done) => { if (flipping === h2) { flipping = null; pivot.rotation.z = to; pivot.position.y = up ? 0 : th; } return !!done; });
  };
  g.setFront = (x) => { const t = faceTexture(x, () => mf.map); mf.map = t; mf.emissiveMap = t; mf.needsUpdate = true; return g; };
  g.setBack = (x) => { const t = faceTexture(x, () => mb.map); mb.map = t; mb.emissiveMap = t; mb.needsUpdate = true; return g; };
  /** 立起來給鏡頭看一眼／放回桌上：下緣留在桌面上，往後仰 tilt 弧度 */
  let raised = false, raising = null;
  const standAt = (a) => { stand.rotation.x = a; stand.position.y = Math.sin(a) * h / 2; };
  g.raise = (v, ms, opt) => {
    raised = !!v;
    const to = raised ? PI / 2 - ((opt && opt.tilt) == null ? 0.22 : opt.tilt) : 0, st = { a: stand.rotation.x };
    if (raising) raising.cancel();
    const h2 = A.tween(st, { a: to }, ms == null ? 380 : ms, { ease: 'out', onUpdate: () => standAt(st.a) });
    raising = h2;
    return Promise.resolve(h2).then((done) => { if (raising === h2) { raising = null; if (done) standAt(to); } return raised; });
  };
  Object.defineProperty(g, 'raised', { get: () => raised });
  g.highlight = (c) => { [mf, mb].forEach((m) => { m.emissiveIntensity = c ? Math.max(glow, 0.28) : glow; m.emissive.copy(c ? col(c) : new T.Color(0xffffff)); }); return g; };
  g.userData.dispose = () => { [mf, mb, mesh.material[2]].forEach((m) => m.dispose()); };
  return g;
};
TT.deck = (o) => {
  o = o || {};
  const w = o.w || 0.2, h = o.h || 0.28, TH = o.thickness || 0.003;
  const g = new T.Group(); g.name = 'tt:deck';
  const sideTex = W3D.assets.canvasTex('tt-deck-side', 8, 64, (x) => { for (let i = 0; i < 64; i++) { x.fillStyle = i % 2 ? '#d9d2c2' : '#f1ecdf'; x.fillRect(0, i, 8, 1); } }, { repeat: false });
  const top = new T.MeshStandardMaterial({ map: faceTexture(o.back, () => TT.face.back({})), roughness: 0.62 });
  const side = new T.MeshStandardMaterial({ map: sideTex, roughness: 0.85 });
  // 牌堆本體是一個單位高的方塊（側面是一層一層的紙邊），頂面另外蓋一張卡背
  const bgeo = new T.BoxGeometry(w, 1, h), buv = bgeo.attributes.uv, bn = bgeo.attributes.normal;
  for (let i = 0; i < buv.count; i++) if (Math.abs(bn.getY(i)) < 0.5) buv.setX(i, 0.5);
  const box = shadowed(new T.Mesh(bgeo, side));
  const cap = new T.Mesh(cardGeometry(w * 0.998, h * 0.998, Math.min(w, h) * 0.07, 0.0006), [top, top, side]); cap.receiveShadow = true;
  g.add(box, cap);
  let n = o.count == null ? 30 : o.count;
  const fit = () => { const hh = Math.max(0.0001, n * TH); box.scale.y = hh; box.position.y = hh / 2; cap.position.y = hh + 0.0003; g.visible = n > 0; };
  Object.defineProperty(g, 'count', { get: () => n, set: (v) => { n = Math.max(0, v | 0); fit(); } });
  g.topPos = () => g.localToWorld(new T.Vector3(0, n * TH + 0.002, 0));
  g.w = w; g.h = h;
  fit();
  return g;
};
/** 發牌：cards 依序從 from 飛到 targets；from 是 deck 的話每發一張就薄一點 */
TT.deal = (cards, targets, o) => {
  o = o || {};
  const jobs = cards.map((c, i) => {
    const tg = targets[i % targets.length], from = o.from && o.from.topPos ? o.from.topPos() : o.from ? vec(o.from) : c.position.clone();
    // 目標是座位（TT.ring／TT.sides 給的）時：牌放在座位往桌心移 inset 的地方，並轉成「坐在那裡的人看是正的」
    const seat = !!(tg.out && tg.pos && tg.pos.isVector3), pos = seat ? tg.pos.clone().addScaledVector(tg.out, -(o.inset || 0)) : vec(tg.pos);
    const yaw = seat ? (tg.yawCenter == null ? tg.yaw : tg.yawCenter) + PI : (tg.yaw || 0);
    if (o.y != null) pos.y = o.y;
    c.position.copy(from); c.visible = false;
    return new Promise((res) => {
      setTimeout(() => {
        c.visible = true; if (o.from && o.from.topPos && o.from.count > 0) o.from.count = o.from.count - 1;
        move(c, { pos, yaw, ms: o.ms == null ? 420 : o.ms, arc: o.arc == null ? 0.18 : o.arc, ease: 'out' }).then(() => { if (o.faceUp && !c.faceUp) return c.flip(o.flipMs || 380); }).then(res);
      }, W3D.reduced ? 0 : i * (o.stagger == null ? 110 : o.stagger));
    });
  });
  return Promise.all(jobs);
};
TT.fan = (cards, o) => {
  o = o || {};
  const n = cards.length || cards, c = vec(o.center || [0, 0, 0]), R = o.radius == null ? 0.9 : o.radius, sp = o.spread == null ? 0.5 : o.spread, yaw = o.yaw || 0, out = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) - 0.5 : 0, a = t * sp;
    // 扇形的圓心在牌的「下方」（朝持牌的人），每張牌沿著圓弧排、順著弧線轉
    const lx = Math.sin(a) * R, lz = (1 - Math.cos(a)) * R;
    const x = c.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z = c.z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
    out.push({ pos: new T.Vector3(x, c.y + i * (o.lift == null ? 0.002 : o.lift), z), yaw: yaw - a });
  }
  return out;
};

/* ───────────────────────── 籌碼與標記 ───────────────────────── */
function chipMaterials(o) {
  const c = col(o.color || '#b3202b'), e = col(o.edge || '#f1ece0'), hex = c.getHexString(), ehex = e.getHexString();
  const sideTex = W3D.assets.canvasTex('tt-chip-side:' + hex + ehex, 256, 16, (x) => { x.fillStyle = '#' + hex; x.fillRect(0, 0, 256, 16); x.fillStyle = '#' + ehex; for (let i = 0; i < 8; i++) x.fillRect(i * 32 + 4, 0, 12, 16); }, { repeat: false });
  const topTex = W3D.assets.canvasTex('tt-chip-top:' + hex + ehex + (o.label || ''), 256, 256, (x) => {
    x.fillStyle = '#' + hex; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = '#' + ehex; x.lineWidth = 16; x.setLineDash([25.6, 25.6]); x.beginPath(); x.arc(128, 128, 112, 0, TAU); x.stroke(); x.setLineDash([]);
    x.lineWidth = 3; x.beginPath(); x.arc(128, 128, 84, 0, TAU); x.stroke();
    if (o.label != null && o.label !== '') { x.fillStyle = '#' + ehex; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 ' + (String(o.label).length > 2 ? 62 : 84) + 'px ' + W3D.font; x.fillText(String(o.label), 128, 133); }
  }, { repeat: false });
  const side = new T.MeshStandardMaterial({ map: sideTex, roughness: 0.5 }), top = new T.MeshStandardMaterial({ map: topTex, roughness: 0.5 });
  return [side, top, top];
}
TT.chip = (o) => {
  o = o || {};
  const m = shadowed(new T.Mesh(new T.CylinderGeometry(o.radius || 0.045, o.radius || 0.045, o.height || 0.011, 36), chipMaterials(o)));
  m.name = 'tt:chip'; m.position.y = (o.height || 0.011) / 2; m.userData.chip = { radius: o.radius || 0.045, height: o.height || 0.011 };
  const g = new T.Group(); g.add(m); g.name = 'tt:chip'; g.mesh = m; g.height = o.height || 0.011;
  return g;
};
TT.stack = (o) => {
  o = o || {};
  const R = o.radius || 0.045, H = o.height || 0.011, MAX = Math.max(1, o.max || Math.max(o.count || 1, 40)), jit = o.jitter == null ? 0.004 : o.jitter;
  const im = new T.InstancedMesh(new T.CylinderGeometry(R, R, H, 30), chipMaterials(o), MAX), d = new T.Object3D(), r = U.rng(U.hashStr((o.color || '') + (o.label || '') + MAX));
  for (let i = 0; i < MAX; i++) { d.position.set((r() - 0.5) * jit, H / 2 + i * H, (r() - 0.5) * jit); d.rotation.set(0, r() * TAU, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); }
  im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  const g = new T.Group(); g.name = 'tt:stack'; g.add(im);
  let n = Math.min(MAX, o.count == null ? 5 : o.count); im.count = n;
  Object.defineProperty(g, 'count', { get: () => n, set: (v) => { n = clamp(v | 0, 0, MAX); im.count = n; g.visible = n > 0; } });
  g.topPos = () => g.localToWorld(new T.Vector3(0, n * H, 0));
  g.chip = { radius: R, height: H }; g.max = MAX;
  return g;
};
TT.token = (o) => {
  o = o || {};
  const s = o.size || 0.06, c = o.color || '#cbb58a';
  // 金屬要有一點粗糙度：太像鏡子的話，平放時只映出暗的天花板，看起來是黑的
  const mat = o.material && o.material.isMaterial ? o.material : o.material === 'glass' ? M.opticalGlass({ variant: 'clear', tint: c, thickness: s * 0.6 })
    : o.material === 'plastic' ? M.plastic({ color: c }) : o.material === 'ceramic' ? M.ceramic({ color: c }) : o.material === 'silver' ? M.silver({ roughness: 0.3 })
    : o.material === 'gold' ? M.gold({ color: c, roughness: 0.3 }) : M.brass({ polish: 0.8, color: c });
  let geo;
  if (o.shape === 'star') { geo = G.bevel(G.shape.star(5, s * 0.5, s * 0.22), s * 0.16, s * 0.03, { segments: 2 }); geo.rotateX(-PI / 2); }
  else if (o.shape === 'gem') {                                  // 八面切割的寶石：尖底、腰線、斜冠、平台；一個面一個法線才會閃
    const lg = G.lathe([[0, 0], [s * 0.5, s * 0.4], [s * 0.5, s * 0.45], [s * 0.3, s * 0.64], [0, s * 0.64]], 8);
    geo = lg.toNonIndexed(); lg.dispose(); geo.computeVertexNormals();
  }
  else if (o.shape === 'cube') geo = G.roundedBox(s * 0.7, s * 0.7, s * 0.7, s * 0.08, 2);
  else if (o.shape === 'shield') { geo = G.bevel([[-0.4 * s, 0.42 * s], [0.4 * s, 0.42 * s], [0.4 * s, -0.05 * s], [0, -0.5 * s], [-0.4 * s, -0.05 * s]], s * 0.14, s * 0.03, { segments: 2 }); geo.rotateX(-PI / 2); }
  else if (o.shape === 'drop') geo = G.lathe([[0, 0], [s * 0.2, s * 0.03], [s * 0.3, s * 0.2], [s * 0.24, s * 0.42], [s * 0.1, s * 0.62], [0, s * 0.76]], 20, { smooth: 18 });
  else geo = G.lathe([[0, 0], [s * 0.46, 0], [s * 0.5, s * 0.02], [s * 0.5, s * 0.09], [s * 0.46, s * 0.11], [0, s * 0.11]], 32);
  const m = shadowed(new T.Mesh(geo, mat), o.material !== 'glass'); m.name = 'tt:token';
  if (o.shape === 'cube') m.position.y = s * 0.35;
  if (o.shape === 'star' || o.shape === 'shield') m.position.y = s * 0.08;
  const g = new T.Group(); g.add(m); g.name = 'tt:token'; g.mesh = m;
  if (o.glyph) { const tx = G.text(String(o.glyph), { size: s * 0.5, color: o.glyphColor || '#1b2230', weight: 700 }); tx.rotation.x = -PI / 2; tx.position.y = (o.shape === 'disc' || !o.shape ? s * 0.111 : s * 0.17); g.add(tx); }
  return g;
};

/* ───────────────────────── 骰盤 ───────────────────────── */
TT.diceTray = (o) => {
  o = o || {};
  const W = (o.size && o.size[0]) || 0.62, D = (o.size && o.size[1]) || 0.46, WALL = o.wall || 0.07, dopt = Object.assign({ size: 0.075, color: '#f4efe4', pip: '#17171b', accent: '#b3202b' }, o.dice || {});
  const g = new T.Group(); g.name = 'tt:diceTray';
  const FLOOR = 0.007;                                            // 絨布比底板高一點，兩個面才不會打架
  const felt = shadowed(new T.Mesh(new T.PlaneGeometry(W + 0.004, D + 0.004), M.felt({ color: o.color || '#3a1420', repeat: [W * 9, D * 9] })), false, true); felt.rotation.x = -PI / 2; felt.position.y = FLOOR; felt.name = 'tt:diceTray:felt'; g.add(felt);
  const rs = G.shape.roundRect(W + 0.07, D + 0.07, 0.05); rs.holes.push(new T.Path(G.shape.roundRect(W, D, 0.022).getPoints(8).reverse()));
  const rim = shadowed(new T.Mesh(G.boxUV(G.bevel(rs, WALL, 0.01, { curve: 10 }), 1), M[o.rim || 'walnut']({ repeat: [1.6, 1.6] }))); rim.rotation.x = -PI / 2; rim.position.y = WALL / 2; g.add(rim);
  // 底板跟外框同心的圓角（原本是方塊，四個角會從大圓角外框底下露出來，淺色桌面上很明顯）
  const bot = shadowed(new T.Mesh(G.boxUV(G.bevel(G.shape.roundRect(W + 0.06, D + 0.06, 0.045), 0.004, 0, { curve: 10 }), 1), M[o.rim || 'walnut']({})), false, true); bot.rotation.x = -PI / 2; bot.position.y = 0.002; g.add(bot);
  // 骰子跟著物理世界走（世界座標），但要掛在骰盤底下，骰盤被移除／釋放時才會一起走：
  // 中間隔一個「抵銷骰盤自己位置」的群組，裡面的東西就等於直接放在世界座標
  const world = new T.Group(); world.name = 'tt:diceTray:world'; world.matrixAutoUpdate = false; g.add(world);
  const syncWorld = () => { g.updateWorldMatrix(true, false); world.matrix.copy(g.matrixWorld).invert(); world.matrixWorldNeedsUpdate = true; };
  let P = null, dice = [], shadows = [], busy = false, off = null;
  const ensure = async (n) => {
    syncWorld();
    if (!P) {
      P = await W3D.physics({ gravity: [0, -9.81, 0] });
      g.updateWorldMatrix(true, false);
      const c = g.localToWorld(new T.Vector3(0, FLOOR, 0));
      P.addGround({ y: c.y, size: 6, center: [c.x, c.z], friction: 0.8, restitution: 0.2 });
      P.addWalls({ width: W, depth: D, height: 1.2, y: c.y, center: [c.x, c.z], restitution: 0.35, roof: true });   // center 是 [x, z]
    }
    while (dice.length < n) {
      const d = W3D.dice.mesh(dopt), s = W3D.fx.contactShadow(dopt.size * 2.2, { opacity: 0.4 });
      world.add(d); world.add(s); dice.push(d); shadows.push(s);
    }
    dice.forEach((d, i) => { d.visible = i < n; shadows[i].visible = i < n; });
  };
  g.size = [W, D]; g.dice = dice;
  Object.defineProperty(g, 'busy', { get: () => busy });
  /** 擲骰：回傳 { results, sum, seed, dice }。骰盤要先放到定位並加進場景 */
  g.roll = async (r) => {
    r = r || {};
    if (busy) return null; busy = true;
    try {
      const n = r.count || (r.want ? r.want.length : 2);
      await ensure(n);
      const c = g.localToWorld(new T.Vector3(0, FLOOR, 0)), rnd = r.seed == null ? Math.random : U.rng(r.seed + 17);
      const sx = rnd() < 0.5 ? 1 : -1, sz = rnd() < 0.5 ? 1 : -1;
      const res = W3D.dice.throw(P, {
        count: n, size: dopt.size, want: r.want, seed: r.seed,
        from: r.from || [c.x + sx * W * 0.26, c.y + 0.34, c.z + sz * D * 0.24],
        impulse: r.impulse || [-sx * (0.75 + rnd() * 0.35) * W * 1.9, 0.5, -sz * (0.7 + rnd() * 0.3) * D * 1.9], spin: r.spin == null ? 15 : r.spin
      });
      const live = dice.slice(0, n);
      if (!off && g.parent) {
        const stg = [...W3D.stages].find((s) => { let p = g; while (p.parent) p = p.parent; return p === s.scene; });
        if (stg) off = stg.add(() => dice.forEach((d, i) => { if (!d.visible) return; const k = clamp(1 - (d.position.y - c.y - dopt.size / 2) * 3, 0, 1); shadows[i].position.set(d.position.x, c.y + 0.002, d.position.z); shadows[i].material.opacity = 0.42 * k; }));
      }
      await res.play(live, { speed: r.speed || (W3D.reduced ? 2 : 1), onContact: (ct) => { if (r.onContact && ct.strength > 0.06) r.onContact(ct.strength, live[Math.max(0, res.rec.items.indexOf(ct.a), res.rec.items.indexOf(ct.b))]); } });
      return { results: res.results.slice(), sum: res.results.reduce((a, b) => a + b, 0), seed: res.seed, dice: live, duration: res.duration };
    } finally { busy = false; }
  };
  g.clearDice = () => { dice.forEach((d, i) => { d.visible = false; shadows[i].visible = false; }); return g; };      // 不叫 clear：那是 Object3D 自己的方法
  g.reset = () => { if (P) { P.dispose(); P = null; } return g; };
  // 釋放時只收物理世界與每幀更新；骰子是自己的子物件，會跟著整棵樹一起釋放（這裡不能動場景結構：釋放是在走訪場景的途中呼叫的）
  g.userData.dispose = () => { if (off) { off(); off = null; } if (P) { P.dispose(); P = null; } };
  return g;
};

/* ───────────────────────── 棋盤軌道 ───────────────────────── */
TT.track = (o) => {
  o = o || {};
  const n = o.count || 28, w = (o.tile && o.tile[0]) || 0.2, d = (o.tile && o.tile[1]) || 0.3, gap = o.gap == null ? 0.006 : o.gap;
  if ((n - 4) % 4 !== 0 || n < 8) throw new Error('TT.track：格數要是 4 的倍數（含四個角），至少 8 格，現在是 ' + n);
  const k = (n - 4) / 4, S = 2 * d + k * w, c = S / 2 - d / 2, tiles = [], YAW = [0, -PI / 2, PI, PI / 2];
  // 0 號在右前角；往左走完前緣（side 0），左前角，再沿左側往後（side 1）…在畫面上順時針。和 os/Tycoon.html 的棋盤是同一套編號
  for (let i = 0; i < n; i++) {
    const side = Math.floor(i / (k + 1)), j = i % (k + 1), corner = j === 0, t = corner ? 0 : d / 2 + (j - 0.5) * w;      // 從角的中心沿這一邊走多遠
    const x = side === 0 ? c - t : side === 1 ? -c : side === 2 ? -c + t : c, z = side === 0 ? c : side === 1 ? c - t : side === 2 ? -c : -c + t;
    tiles.push({ i, side, corner, pos: new T.Vector3(x, 0, z), yaw: YAW[side], w: corner ? d : w, d });
  }
  const wrap = (i) => ((i % n) + n) % n;
  const outOf = (t) => new T.Vector3(Math.sin(t.yaw), 0, Math.cos(t.yaw)), alongOf = (t) => new T.Vector3(Math.cos(t.yaw), 0, -Math.sin(t.yaw));
  const tr = { count: n, size: S, inner: S - 2 * d, tiles, tile: [w, d] };
  tr.at = (i) => tiles[wrap(i)].pos.clone();
  tr.path = (from, steps) => { const out = [], s = steps < 0 ? -1 : 1; for (let q = 1; q <= Math.abs(steps); q++) out.push(tr.at(from + q * s)); return out; };
  /** 同一格站 cnt 個棋子時，第 kth 個的位置（沿著格子的寬度排開，靠盤外那一側） */
  tr.slot = (i, kth, cnt) => {
    const t = tiles[wrap(i)], m = Math.max(1, cnt || 1), u = m > 1 ? (kth / (m - 1) - 0.5) : 0, spread = Math.min(t.w * 0.56, 0.085 * (m - 1));
    return t.pos.clone().addScaledVector(alongOf(t), u * spread).addScaledVector(outOf(t), t.d * 0.16);
  };
  /** 蓋房子的位置：靠盤心那一側、色條上面 */
  tr.lot = (i) => { const t = tiles[wrap(i)]; return t.pos.clone().addScaledVector(outOf(t), -t.d * 0.3); };
  tr.build = (b) => {
    b = b || {};
    const g = new T.Group(); g.name = 'tt:track'; g.position.y = b.y || 0;
    const TH = b.height == null ? 0.012 : b.height, tf = [], tfc = [], slotOf = [], night = b.tone === 'night';
    const baseCol = (i) => (b.color && b.color(i)) || (night ? '#222c3d' : '#efe9dc');
    tiles.forEach((t) => { const list = t.corner ? tfc : tf; slotOf[t.i] = list.length; list.push({ pos: [t.pos.x, TH / 2, t.pos.z], rot: [0, t.yaw, 0], scale: 1, color: baseCol(t.i) }); });
    const mk = (geo, list) => { const im = G.scatter(geo, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62 }), list, { castShadow: true, receiveShadow: true }); im.frustumCulled = false; return im; };
    const side = mk(G.roundedBox(w - gap, TH, d - gap, 0.004, 1), tf), corner = mk(G.roundedBox(d - gap, TH, d - gap, 0.004, 1), tfc);
    side.name = 'tt:track:tiles'; corner.name = 'tt:track:corners';
    g.add(side, corner);
    // 兩種細條，各一個 draw call：靠盤心的「色條」（分區）和靠盤外的「擁有者」；沒有顏色的格子縮成零
    const o3 = new T.Object3D(), c3 = new T.Color();
    const band = (depth, inner) => {
      const im = new T.InstancedMesh(new T.BoxGeometry(1, 0.0016, 1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }), n);
      im.frustumCulled = false; im.receiveShadow = true; im.userData.noPick = true;
      const set = (i, cc) => {
        const t = tiles[wrap(i)];
        o3.position.copy(t.pos).addScaledVector(outOf(t), (inner ? -1 : 1) * (t.d / 2 - depth / 2 - gap)).setY(TH + 0.0008); o3.rotation.set(0, t.yaw, 0);
        if (cc && (!t.corner || !inner)) o3.scale.set(t.w - gap * 2.4, 1, depth); else o3.scale.set(0.0001, 0.0001, 0.0001);
        o3.updateMatrix(); im.setMatrixAt(t.i, o3.matrix); im.setColorAt(t.i, c3.copy(col(cc || '#000000')));
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      };
      g.add(im); return set;
    };
    const setStripe = band(d * 0.2, true), setOwner = band(d * 0.075, false);
    tiles.forEach((t) => { setStripe(t.i, b.stripe ? b.stripe(t.i) : null); setOwner(t.i, b.owner ? b.owner(t.i) : null); });
    // 文字：全部畫在同一張圖上，一個 draw call。格數多的時候每一格的解析度會自動降低（整張圖有上限）
    if (b.label || b.sub || b.draw) {
      const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), maxW = W3D.Q.tier === 'low' ? 1024 : W3D.Q.tier === 'mid' ? 1536 : 2048;
      const CW = Math.min(256, Math.floor(maxW / cols)), CH = Math.round(CW * 0.75), u = CW / 256, front = b.facing !== 'out';
      const key = 'tt-track-labels:' + U.hashStr(tiles.map((t) => (b.label ? b.label(t.i) : '') + '|' + (b.sub ? b.sub(t.i) : '') + '|' + baseCol(t.i)).join(';') + CW + (b.key || ''));
      const tex = W3D.assets.canvasTex(key, cols * CW, rows * CH, (x) => {
        x.clearRect(0, 0, cols * CW, rows * CH); x.textAlign = 'center'; x.textBaseline = 'middle';
        tiles.forEach((t) => {
          const cx = (t.i % cols + 0.5) * CW, cy = (Math.floor(t.i / cols) + 0.5) * CH, name = b.label ? String(b.label(t.i) || '') : '', sub = b.sub ? String(b.sub(t.i) || '') : '';
          const dark = col(baseCol(t.i)).getHSL({ h: 0, s: 0, l: 0 }).l < 0.5, ink = dark ? 'rgba(238,241,246,.96)' : 'rgba(27,34,48,.96)', soft = dark ? 'rgba(203,214,228,.82)' : 'rgba(27,34,48,.64)';
          if (b.draw) { x.save(); x.beginPath(); x.rect(cx - CW / 2, cy - CH / 2, CW, CH); x.clip(); const used = b.draw(x, t.i, { cx, cy, w: CW, h: CH, ink, soft, unit: u }); x.restore(); x.textAlign = 'center'; x.textBaseline = 'middle'; if (used) return; }
          const len = Array.from(name).length; x.fillStyle = ink;
          x.font = '600 ' + Math.round((len > 5 ? 40 : len > 4 ? 46 : len > 3 ? 58 : len > 2 ? 74 : 88) * u) + 'px ' + SERIF; x.fillText(name, cx, sub ? cy - 26 * u : cy + 2 * u);
          if (sub) { x.fillStyle = soft; x.font = '500 ' + Math.round(38 * u) + 'px ' + W3D.font; x.fillText(sub, cx, cy + 50 * u); }
        });
      }, { repeat: false });
      const pos = [], uv = [], idx = [];
      tiles.forEach((t) => {
        // facing 'front'（預設）：每一格的字都正對著前方的鏡頭，手機上才讀得到；'out'：像實體桌遊一樣朝盤外
        const outv = outOf(t), ax = front ? new T.Vector3(1, 0, 0) : alongOf(t), dn = front ? new T.Vector3(0, 0, 1) : outv, alongX = t.side % 2 === 0;
        const availW = t.corner ? d : front && !alongX ? t.d * 0.8 : t.w, availH = t.corner ? d : front && !alongX ? t.w : t.d * 0.8;
        let lw = availW * 0.94, lh = lw * CH / CW; if (lh > availH * 0.9) { lh = availH * 0.9; lw = lh * CW / CH; }
        const cc = t.pos.clone().addScaledVector(outv, t.corner ? 0 : t.d * 0.1).setY(TH + 0.0026), o0 = pos.length / 3;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((q) => { const p = cc.clone().addScaledVector(ax, q[0] * lw / 2).addScaledVector(dn, q[1] * lh / 2); pos.push(p.x, p.y, p.z); });
        const u0 = (t.i % cols) / cols, v1 = 1 - Math.floor(t.i / cols) / rows, u1 = u0 + 1 / cols, v0 = v1 - 1 / rows;
        uv.push(u0, v1, u1, v1, u1, v0, u0, v0); idx.push(o0, o0 + 2, o0 + 1, o0, o0 + 3, o0 + 2);
      });
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); lg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); lg.setIndex(idx);
      const lm = new T.Mesh(lg, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
      lm.renderOrder = 1; lm.userData.noPick = true; lm.frustumCulled = false; lm.name = 'tt:track:labels'; g.add(lm);
      g.labels = lm;
    }
    const cur = tiles.map((t) => col(baseCol(t.i)));              // 每格目前的底色（flash 閃完要回到這個顏色）
    const paint = (t, cc) => { const mesh = t.corner ? corner : side; mesh.setColorAt(slotOf[t.i], cc); mesh.instanceColor.needsUpdate = true; };
    g.setColor = (i, cc) => { const t = tiles[wrap(i)]; cur[t.i].copy(col(cc)); paint(t, cur[t.i]); return g; };
    /** 這一格閃一下（停在這格、被收購、被點到）：從 color 淡回原本的底色 */
    g.flash = (i, cc, ms) => {
      const t = tiles[wrap(i)], a = col(cc || '#ffffff'), st = { k: 1 }, tmp = new T.Color();
      if (t.flash) t.flash.cancel();
      const h = A.tween(st, { k: 0 }, ms == null ? 700 : ms, { ease: 'inOut', onUpdate: () => paint(t, tmp.copy(cur[t.i]).lerp(a, st.k)) }); t.flash = h;
      return Promise.resolve(h).then((done) => { if (t.flash === h) { t.flash = null; paint(t, cur[t.i]); } return !!done; });
    };
    g.setStripe = (i, cc) => { setStripe(i, cc); return g; };
    g.setOwner = (i, cc) => { setOwner(i, cc); return g; };
    /** 點到的是哪一格：把 stage.pick 的結果丟進來（或直接給世界座標） */
    g.tileAt = (hit) => {
      const p = g.worldToLocal((hit && hit.point ? hit.point : vec(hit)).clone()); let best = -1, bd = 1e9;
      for (let i = 0; i < n; i++) { const t = tiles[i], dx = p.x - t.pos.x, dz = p.z - t.pos.z, a = Math.abs(dx * Math.cos(t.yaw) - dz * Math.sin(t.yaw)), e = Math.abs(dx * Math.sin(t.yaw) + dz * Math.cos(t.yaw)); if (a <= t.w / 2 && e <= t.d / 2) { const q = dx * dx + dz * dz; if (q < bd) { bd = q; best = i; } } }
      return best;
    };
    g.top = TH; g.tiles = [side, corner];
    return g;
  };
  return tr;
};
/** 棋子沿著 points 一格一格跳 */
TT.hop = async (obj, points, o) => {
  o = o || {};
  const ms = o.ms == null ? 260 : o.ms, H = o.height == null ? 0.12 : o.height;
  for (let k = 0; k < points.length; k++) {
    const p = vec(points[k]);
    if (o.face !== false) { const dx = p.x - obj.position.x, dz = p.z - obj.position.z; if (Math.hypot(dx, dz) > 1e-4 && o.turn) obj.rotation.y = Math.atan2(dx, dz); }
    await move(obj, { pos: p, ms, arc: H, ease: 'inOutSine' });
    if (o.squash !== false && !W3D.reduced) { const s = obj.scale.x; obj.scale.set(s * 1.08, s * 0.9, s * 1.08); A.tween(obj.scale, [s, s, s], 150, { ease: 'outBack' }); }
    if (o.onStep) o.onStep(k, p);
  }
  return true;
};
TT.house = (o) => {
  o = o || {};
  const s = o.size || 0.07, lv = clamp(o.level || 1, 1, 4), g = new T.Group(); g.name = 'tt:house';
  const wall = M.ceramic({ color: o.color || '#efe6d6' }), roof = M.plastic({ color: o.roof || '#b3423a' });
  const block = (w, h, d, x, z) => { const m = shadowed(new T.Mesh(G.roundedBox(w, h, d, Math.min(w, h, d) * 0.08, 2), wall)); m.position.set(x || 0, h / 2, z || 0); g.add(m); return m; };
  const gable = (w, h, d, x, y, z) => { const m = shadowed(new T.Mesh(G.bevel([[-w / 2, 0], [w / 2, 0], [0, h]], d, 0.002, { segments: 1 }), roof)); m.position.set(x || 0, y, z || 0); g.add(m); return m; };
  if (lv === 1) { block(s, s * 0.62, s * 0.8); gable(s * 1.12, s * 0.5, s * 0.86, 0, s * 0.62, 0); }
  else if (lv === 2) { block(s, s * 1.05, s * 0.8); gable(s * 1.12, s * 0.5, s * 0.86, 0, s * 1.05, 0); }
  else if (lv === 3) { block(s * 0.9, s * 1.05, s * 0.8, -s * 0.42, 0); block(s * 0.8, s * 0.7, s * 0.7, s * 0.46, 0.01); gable(s * 1.0, s * 0.46, s * 0.86, -s * 0.42, s * 1.05, 0); gable(s * 0.9, s * 0.4, s * 0.76, s * 0.46, s * 0.7, 0.01); }
  else { block(s * 1.1, s * 1.9, s * 0.95); const cap = shadowed(new T.Mesh(G.roundedBox(s * 1.22, s * 0.12, s * 1.06, s * 0.03, 2), roof)); cap.position.y = s * 1.96; g.add(cap); const mast = new T.Mesh(new T.CylinderGeometry(s * 0.02, s * 0.02, s * 0.5, 8), M.brass({})); mast.position.y = s * 2.27; g.add(mast); }
  g.level = lv;
  return g;
};
/** 一大片房子（大富翁有上百塊地）：全部的牆一個 draw call、全部的屋頂一個 draw call，蓋幾棟都一樣。
    H.put(id, { pos, yaw, level:1…4, color, roof }, { pop }) → Promise；同一個 id 再 put 就是改建。H.drop(id)、H.dropAll()、H.has(id)、H.get(id)、H.count */
TT.houses = (o) => {
  o = o || {};
  const MAX = Math.max(1, o.max || 64), s = o.size || 0.07, g = new T.Group(); g.name = 'tt:houses';
  const wallGeo = G.roundedBox(1, 1, 1, 0.06, 2); wallGeo.translate(0, 0.5, 0);                    // 單位方塊，原點在底面
  const A0 = [-0.5, 0, 0.5], B0 = [0.5, 0, 0.5], C0 = [0, 1, 0.5], A1 = [-0.5, 0, -0.5], B1 = [0.5, 0, -0.5], C1 = [0, 1, -0.5];
  const roofGeo = new T.BufferGeometry();                                                          // 單位山形屋頂（三角柱）
  roofGeo.setAttribute('position', new T.Float32BufferAttribute([].concat(A0, B0, C0, B1, A1, C1, A0, C0, C1, A0, C1, A1, B0, B1, C1, B0, C1, C0), 3)); roofGeo.computeVertexNormals();
  const mkIM = (geo, mat) => { const im = new T.InstancedMesh(geo, mat, MAX * 2); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = MAX * 2; g.add(im); return im; };
  const walls = mkIM(wallGeo, M.ceramic({ color: '#ffffff' })), roofs = mkIM(roofGeo, M.plastic({ color: '#ffffff', roughness: 0.5 }));
  const zero = new T.Matrix4().makeScale(0, 0, 0), base = new T.Matrix4(), part = new T.Matrix4(), q = new T.Quaternion(), yAxis = new T.Vector3(0, 1, 0), v1 = new T.Vector3(), v2 = new T.Vector3(), c3 = new T.Color(), qI = new T.Quaternion();
  for (let i = 0; i < MAX * 2; i++) { walls.setMatrixAt(i, zero); roofs.setMatrixAt(i, zero); walls.setColorAt(i, c3.set('#ffffff')); roofs.setColorAt(i, c3); }
  const slots = new Map(), free = []; for (let i = MAX - 1; i >= 0; i--) free.push(i);
  // 每個等級由哪些零件組成：[種類(0 牆／1 屋頂), x, y, z, 寬, 高, 深, 用屋頂色]（單位是 size）
  const PARTS = {
    1: [[0, 0, 0, 0, 1, 0.62, 0.8], [1, 0, 0.62, 0, 1.12, 0.5, 0.86]],
    2: [[0, 0, 0, 0, 1, 1.05, 0.8], [1, 0, 1.05, 0, 1.12, 0.5, 0.86]],
    3: [[0, -0.42, 0, 0, 0.9, 1.05, 0.8], [0, 0.46, 0, 0.01, 0.8, 0.7, 0.7], [1, -0.42, 1.05, 0, 1.0, 0.46, 0.86], [1, 0.46, 0.7, 0.01, 0.9, 0.4, 0.76]],
    4: [[0, 0, 0, 0, 1.1, 1.9, 0.95], [0, 0, 1.9, 0, 1.22, 0.12, 1.06, 1]]
  };
  const write = (r) => {
    const wi = r.slot * 2, used = [0, 0];
    base.compose(r.pos, q.setFromAxisAngle(yAxis, r.yaw), v1.setScalar(r.k));
    PARTS[r.level].forEach((p) => {
      const im = p[0] ? roofs : walls, at = wi + used[p[0]]++;
      part.compose(v1.set(p[1] * s, p[2] * s, p[3] * s), qI, v2.set(p[4] * s, p[5] * s, p[6] * s)).premultiply(base);
      im.setMatrixAt(at, part); im.setColorAt(at, c3.copy(p[0] || p[7] ? r.roof : r.color));
    });
    for (let t = 0; t < 2; t++) for (let e = used[t]; e < 2; e++) (t ? roofs : walls).setMatrixAt(wi + e, zero);
    walls.instanceMatrix.needsUpdate = roofs.instanceMatrix.needsUpdate = true; walls.instanceColor.needsUpdate = roofs.instanceColor.needsUpdate = true;
  };
  const erase = (r) => { for (let e = 0; e < 2; e++) { walls.setMatrixAt(r.slot * 2 + e, zero); roofs.setMatrixAt(r.slot * 2 + e, zero); } walls.instanceMatrix.needsUpdate = roofs.instanceMatrix.needsUpdate = true; };
  g.put = (id, v, opt) => {
    v = v || {};
    let r = slots.get(id);
    if (!r) { if (!free.length) { console.warn('[TT] houses：超過上限 ' + MAX + ' 棟，建立時把 max 調大'); return Promise.resolve(false); } r = { slot: free.pop(), pos: new T.Vector3(), yaw: 0, level: 1, color: col(o.color || '#efe6d6'), roof: col(o.roof || '#b3423a'), k: 1, tw: null }; slots.set(id, r); }
    if (v.pos) r.pos.copy(vec(v.pos)); if (v.yaw != null) r.yaw = v.yaw; if (v.level != null) r.level = clamp(v.level | 0, 1, 4);
    if (v.color) r.color.copy(col(v.color)); if (v.roof) r.roof.copy(col(v.roof));
    if (r.tw) r.tw.cancel();
    if (opt && opt.pop === false) { r.k = 1; write(r); return Promise.resolve(true); }
    const st = { k: 0.05 }; r.k = st.k; write(r);
    r.tw = A.tween(st, { k: 1 }, (opt && opt.ms) || 460, { ease: 'outBack', onUpdate: () => { r.k = st.k; write(r); } });
    return Promise.resolve(r.tw).then((done) => { if (done) { r.k = 1; write(r); } return !!done; });
  };
  // 注意：不能叫 remove／clear——那是 Object3D 自己的方法，蓋掉會讓場景釋放出錯
  g.drop = (id) => { const r = slots.get(id); if (!r) return g; if (r.tw) r.tw.cancel(); erase(r); free.push(r.slot); slots.delete(id); return g; };
  g.dropAll = () => { [...slots.keys()].forEach((id) => g.drop(id)); return g; };
  g.has = (id) => slots.has(id);
  g.get = (id) => { const r = slots.get(id); return r ? { pos: r.pos.clone(), yaw: r.yaw, level: r.level } : null; };
  Object.defineProperty(g, 'count', { get: () => slots.size });
  g.max = MAX; g.walls = walls; g.roofs = roofs;
  return g;
};

/* ───────────────────────── 燈光 ───────────────────────── */
const LIGHTS = {
  parlor: { env: 'tt-parlor', envK: 0.6, exposure: 1.0, bg: '#0c0907', fill: ['#bcd0ff', '#2a1c10', 0.28], key: ['#ffe9c8', 1.0], lamp: ['#ffe2bd', 34] },
  day: { env: 'tt-day', envK: 0.7, exposure: 1.0, bg: '#1a1d24', fill: ['#dfe9ff', '#3a342c', 0.6], key: ['#fff6e8', 1.7], lamp: ['#fff0dc', 8] },
  dusk: { env: 'tt-parlor', envK: 0.45, exposure: 0.98, bg: '#120d10', fill: ['#c9a9b8', '#1c1410', 0.36], key: ['#ffb98a', 1.2], lamp: ['#ffd0a0', 24] },
  night: { env: 'tt-night', envK: 0.5, exposure: 1.0, bg: '#05070d', fill: ['#5d7fbf', '#080a12', 0.4], key: ['#8fb0ee', 0.8], lamp: ['#9db8e8', 6] },
  spot: { env: 'tt-night', envK: 0.25, exposure: 1.0, bg: '#040507', fill: ['#8fa6c9', '#06070a', 0.12], key: ['#cfdcf0', 0.22], lamp: ['#fff0dc', 60] }
};
TT.lights = (stage, o) => {
  o = o || {};
  const H = (o.table && o.table.top) || 0.76, R = (o.table && (o.table.radius || Math.max(o.table.size[0], o.table.size[1]) / 2)) || 1.2;
  const fill = W3D.light.fill({ intensity: 0.3 });
  const key = W3D.light.key({ pos: [-R * 1.6, H + R * 2.4, R * 1.8], target: [0, H, 0], area: R * 1.9, far: R * 9 + 8, shadow: o.shadows !== false, soft: 4 });
  const lamp = W3D.light.spot({ pos: [0, H + R * 1.7 + 0.6, 0.001], target: [0, H, 0], angle: Math.atan((R * 1.25) / (R * 1.7 + 0.6)), penumbra: 0.8, distance: R * 6 + 4, decay: 1.6, shadow: false });
  stage.scene.add(fill, key, key.target, lamp, lamp.target);
  const api = {
    fill, key, lamp, preset: null,
    to(name, ms) {
      const p = LIGHTS[name] || LIGHTS.parlor; api.preset = LIGHTS[name] ? name : 'parlor';
      ms = W3D.reduced ? 0 : ms == null ? 900 : ms;
      A.tween(fill.color, p.fill[0], ms); A.tween(fill.groundColor, p.fill[1], ms); A.tween(fill, { intensity: p.fill[2] }, ms);
      A.tween(key.color, p.key[0], ms); A.tween(key, { intensity: p.key[1] }, ms);
      A.tween(lamp.color, p.lamp[0], ms); A.tween(lamp, { intensity: p.lamp[1] }, ms);
      A.tween(stage, { exposure: p.exposure }, ms);
      if (o.env !== false) stage.setEnv(p.env, { intensity: p.envK });
      if (o.background !== false) { if (!stage.scene.background || !stage.scene.background.isColor) stage.scene.background = new T.Color(p.bg); A.tween(stage.scene.background, p.bg, ms); }
      return api;
    },
    // 拿掉這組燈（陰影貼圖也要一起釋放，不然每換一次場景就漏一張）
    dispose() { [fill, key, lamp].forEach((l) => { if (l.target && l.target.parent) l.target.parent.remove(l.target); if (l.parent) l.parent.remove(l); W3D.disposeTree(l); if (l.dispose) l.dispose(); }); }
  };
  api.to(o.preset || 'parlor', 0);
  return api;
};
TT.lightPresets = LIGHTS;
/* 一圈蠟燭。十幾支蠟燭各開一盞點光太貴（引擎也會限制數量，結果有的亮有的不亮），所以預設是：
   每支只有火焰＋光暈＋桌面上一圈暖光（全部一個 draw call），再加「一盞共用的補光」，亮度跟著還亮著的蠟燭數量走。
   opts：{ scale=0.5（蠟燭整體大小，1＝22 公分高）, inset=0.2（從座位往桌心移多少）, y, light:'shared'|true（每支自己一盞點光）|false,
           shared=1.5（共用補光的強度）, pool:false 不要桌面光斑, poolSize, poolStrength, color } */
TT.candles = (seats, o) => {
  o = o || {};
  const g = new T.Group(); g.name = 'tt:candles';
  const k = o.scale == null ? 0.5 : o.scale, own = o.light === true, shared = o.light == null || o.light === 'shared', tint = col(o.color || '#ffb14a').lerp(new T.Color('#ffd9a8'), 0.4);
  const list = seats.map((s, i) => {
    const c = W3D.fx.candle({ height: o.height == null ? 0.22 : o.height, radius: o.radius || 0.028, seed: i * 0.37 + 0.11, intensity: o.intensity == null ? 0.6 : o.intensity, light: own, color: o.color, wax: o.wax });
    const p = s.pos.clone().addScaledVector(s.out, -(o.inset == null ? 0.2 : o.inset)); c.position.set(p.x, o.y == null ? p.y : o.y, p.z); c.scale.setScalar(k); g.add(c); return c;
  });
  const n = list.length, c3 = new T.Color();
  let pools = null, lamp = null;
  if (o.pool !== false && n) {
    const pg = new T.PlaneGeometry(1, 1); pg.rotateX(-PI / 2);
    pools = new T.InstancedMesh(pg, new T.MeshBasicMaterial({ map: softDot(), color: 0xffffff, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), n);
    const d3 = new T.Object3D(), size = (o.poolSize == null ? 0.9 : o.poolSize) * k;
    list.forEach((c, i) => { d3.position.set(c.position.x, c.position.y + 0.003, c.position.z); d3.scale.setScalar(size); d3.updateMatrix(); pools.setMatrixAt(i, d3.matrix); pools.setColorAt(i, tint); });
    pools.renderOrder = 2; pools.frustumCulled = false; pools.userData.noPick = true; pools.userData.noReflect = true; pools.name = 'tt:candles:pools'; g.add(pools);
  }
  // 共用的燈＝從桌面往上打的暖色補光（半球光的「地面色」）：人物的正面、下巴都會被燭光染暖，桌面本身不受影響。
  // 不用點光：點光在上了亮漆的桌面會反出一顆很亮的光球，看起來像桌上多了一盞不存在的燈
  if (shared && n) { lamp = new T.HemisphereLight(0x000000, tint, 0); g.add(lamp); }
  // 每幀讀每支蠟燭自己的亮度（點燃／熄滅的漸變與閃爍都在裡面），反映到光斑與共用的燈
  const base = o.shared == null ? 1.5 : o.shared, poolK = o.poolStrength == null ? 0.34 : o.poolStrength;
  const tick = () => {
    let sum = 0;
    for (let i = 0; i < n; i++) { const f = list[i].halo.visible ? list[i].halo.material.opacity / 0.42 : 0; sum += f; if (pools) pools.setColorAt(i, c3.copy(tint).multiplyScalar(poolK * f)); }
    if (pools && pools.instanceColor) pools.instanceColor.needsUpdate = true;
    if (lamp) lamp.intensity = base * (n ? sum / n : 0);
  };
  if (n) (pools || list[0].flame).onBeforeRender = tick;
  g.list = list; g.lamp = lamp; g.pools = pools;
  g.lit = (i, v, ms) => { if (list[i]) list[i].setLit(!!v, ms); return g; };
  g.all = (v, ms) => { list.forEach((c) => c.setLit(!!v, ms)); return g; };
  Object.defineProperty(g, 'count', { get: () => list.filter((c) => c.lit).length });
  return g;
};

/* ───────────────────────── 鏡頭 ───────────────────────── */
/** 算出「把桌面上半徑 radius 的圓放進畫面」的鏡頭：從正前方、往下看 pitch 弧度 */
TT.fit = (stage, o) => {
  o = o || {};
  const R = o.radius || 1.2, H = o.height == null ? 0.76 : o.height, pitch = o.pitch == null ? 0.62 : o.pitch, m = o.margin == null ? 1.12 : o.margin, fov = o.fov || 34;
  const w = Math.max(1, stage.width), h = Math.max(1, stage.height), aspect = w / h, tv = Math.tan(fov * D2R / 2), th = tv * aspect;
  // 圓在畫面上是橢圓：寬度看水平視角，高度看垂直視角（圓被壓扁成 sin(pitch)）
  const dist = Math.max(R * m / th, R * m * Math.sin(pitch) / tv + R * Math.cos(pitch) * 0.2);
  const look = o.look ? vec(o.look) : new T.Vector3(0, H, 0);
  return { pos: [look.x, look.y + Math.sin(pitch) * dist, look.z + Math.cos(pitch) * dist], look: [look.x, look.y, look.z], fov };
};
TT.shots = (stage, o) => {
  o = o || {};
  const tb = o.table, H = (tb && tb.top) || o.height || 0.76, R = o.radius || (tb && (tb.radius || Math.hypot(tb.size[0], tb.size[1]) / 2)) || 1.2, rig = stage.rig, names = [];
  const def = (n, p) => { rig.define(n, p); names.push(n); };
  def('table', TT.fit(stage, { radius: R, height: H, pitch: 0.66, margin: o.margin }));
  def('top', TT.fit(stage, { radius: R, height: H, pitch: PI / 2 - 0.02, margin: (o.margin || 1.12) * 0.98, fov: 30 }));
  def('low', TT.fit(stage, { radius: R, height: H + 0.05, pitch: 0.24, margin: (o.margin || 1.12) * 0.86 }));
  (o.seats || []).forEach((s) => {
    const back = s.pos.clone().addScaledVector(s.out, R * 0.75); back.y = H + R * 0.75;
    def('seat:' + s.i, { pos: [back.x, back.y, back.z], look: [-s.out.x * R * 0.25, H, -s.out.z * R * 0.25], fov: 38 });
    const front = s.pos.clone().addScaledVector(s.out, -R * 0.95); front.y = s.pos.y + 0.42;
    def('face:' + s.i, { pos: [front.x, front.y, front.z], look: [s.pos.x, s.pos.y + 0.3, s.pos.z], fov: 30 });
  });
  return names;
};
/** 特寫：把鏡頭移到「剛好框住 target 周圍 radius 公尺」的位置。target：Object3D｜Vector3｜[x,y,z]；
    opts：{ radius=0.5, pitch=0.6（往下看的角度）, yaw=0（從哪一側看，0＝正前方）, lift（看的點往上移）, ms=800（0＝直接切）, fov } → Promise */
TT.frame = (stage, target, o) => {
  o = o || {};
  const look = target && target.isObject3D ? target.getWorldPosition(new T.Vector3()) : vec(target);
  if (o.lift) look.y += o.lift;
  const p = TT.fit(stage, { radius: o.radius == null ? 0.5 : o.radius, pitch: o.pitch == null ? 0.6 : o.pitch, margin: o.margin, fov: o.fov, look });
  if (o.yaw) { const dx = p.pos[0] - look.x, dz = p.pos[2] - look.z, cs = Math.cos(o.yaw), sn = Math.sin(o.yaw); p.pos[0] = look.x + dx * cs + dz * sn; p.pos[2] = look.z - dx * sn + dz * cs; }
  if (o.ms === 0) { stage.rig.jump(p); return Promise.resolve(true); }
  return stage.rig.flyTo(p, o.ms == null ? 800 : o.ms);
};

/* ───────────────────────── 疊在畫面上的字 ───────────────────────── */
let labelCss = false;
TT.labels = (stage, o) => {
  o = o || {};
  if (!labelCss) {
    labelCss = true;
    const st = document.createElement('style'); st.id = 'tt-label-css';
    // 預設外觀包在 :where() 裡（權重 0）：呼叫端只要給一個 class 就能整個蓋掉，不必跟套件比誰的選擇器重
    st.textContent = '.tt-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2}.tt-label,.tt-float{position:absolute;left:0;top:0;will-change:transform;transform:translate(-9999px,-9999px)}' +
      ':where(.tt-label,.tt-float){white-space:nowrap}:where(.tt-label){font:500 11px/1.4 system-ui,sans-serif;color:#eef1f6;text-shadow:0 1px 6px rgba(0,0,0,.85)}:where(.tt-float){font:600 14px/1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.8)}.tt-float{transition:opacity .25s}';
    document.head.appendChild(st);
  }
  const box = document.createElement('div'); box.className = 'tt-labels' + (o.className ? ' ' + o.className : ''); box.setAttribute('aria-hidden', 'true'); stage.el.appendChild(box);
  const items = new Set(), tmp = new T.Vector3();
  const where = (it) => {
    const t = it.target;
    if (typeof t === 'function') tmp.copy(t()); else if (t.isVector3) tmp.copy(t); else if (t.anchor) tmp.copy(t.anchor(0)); else t.getWorldPosition(tmp);
    if (it.offset) tmp.add(it.offset);
    return stage.toScreen(tmp);
  };
  const off = stage.add((dt) => {
    items.forEach((it) => {
      if (it.life != null) { it.age += dt * 1000; if (it.age >= it.life) { it.el.remove(); items.delete(it); return; } }
      if (it.hidden) return;
      const s = where(it);
      if (!s.visible) { if (it.shown) { it.el.style.opacity = '0'; it.shown = false; } return; }
      const rise = it.life != null ? -it.rise * (1 - Math.pow(1 - it.age / it.life, 2)) : 0;
      it.el.style.transform = 'translate(' + s.x.toFixed(1) + 'px,' + (s.y - it.dy + rise).toFixed(1) + 'px) translate(-50%,-100%)';
      const op = it.life != null ? (it.age > it.life * 0.7 ? '0' : '1') : '1';
      if (!it.shown || it.op !== op) { it.el.style.opacity = op; it.shown = true; it.op = op; }
    });
  });
  const make = (cls, target, v) => {
    const el = document.createElement('div'); el.className = cls + (v.cls ? ' ' + v.cls : '');
    if (v.html != null) el.innerHTML = v.html; else el.textContent = v.text == null ? '' : v.text;
    box.appendChild(el);
    const it = { el, target, dy: v.dy || 0, offset: v.offset ? vec(v.offset) : null, shown: false, hidden: false, op: '1' };
    items.add(it); return it;
  };
  let gone = false;
  const dispose = () => { if (gone) return; gone = true; off(); items.clear(); box.remove(); };
  stage.on('dispose', dispose);                                  // 場景銷毀時名牌一起清掉，呼叫端忘了 dispose 也不會留在畫面上
  return {
    el: box,
    add(target, v) {
      const it = make('tt-label', target, v || {});
      return { el: it.el, set(t) { it.el.textContent = t; return this; }, html(h) { it.el.innerHTML = h; return this; }, show(b) { it.hidden = !b; it.el.style.opacity = b ? '1' : '0'; it.shown = !!b; return this; }, remove() { it.el.remove(); items.delete(it); } };
    },
    float(target, text, v) {
      v = v || {};
      const tgt = typeof target === 'function' || target.isVector3 ? (target.isVector3 ? target.clone() : target) : (target.anchor ? target.anchor(0) : target.getWorldPosition(new T.Vector3()));
      const it = make('tt-float', tgt, { text, cls: v.cls, dy: v.dy });
      it.life = W3D.reduced ? Math.min(700, v.ms || 1100) : (v.ms || 1100); it.age = 0; it.rise = W3D.reduced ? 0 : (v.rise == null ? 34 : v.rise);
      return it.el;
    },
    dispose
  };
};

/* ───────────────────────── 點選與拖曳 ───────────────────────── */
TT.pick = (stage, o) => {
  o = o || {};
  const map = new Map(), offs = [];
  const roots = () => [...map.keys()];
  const owner = (obj) => { for (let p = obj; p; p = p.parent) if (map.has(p)) return p; return null; };
  const hit = (e) => { const h = e.pick(roots()); return h ? { obj: owner(h.object), point: h.point } : null; };
  let dragging = null, hovered = null;
  offs.push(stage.on('tap', (e) => { const h = hit(e); if (h && map.get(h.obj).tap) map.get(h.obj).tap(Object.assign(e, { obj: h.obj, point: h.point })); else if (o.miss) o.miss(e); }));
  offs.push(stage.on('hold', (e) => { const h = hit(e); if (h && map.get(h.obj).hold) map.get(h.obj).hold(Object.assign(e, { obj: h.obj, point: h.point })); }));
  offs.push(stage.on('hover', (e) => { const h = hit(e), ob = h ? h.obj : null; if (ob === hovered) return; if (hovered && map.get(hovered) && map.get(hovered).hover) map.get(hovered).hover(false, hovered); hovered = ob; if (ob && map.get(ob).hover) map.get(ob).hover(true, ob); }));
  offs.push(stage.on('drag', (e) => {
    if (e.phase === 'start') { const h = hit({ pick: (objs) => stage.pick(e.x0 == null ? e.x : e.x0, e.y0 == null ? e.y : e.y0, objs) }); dragging = h && map.get(h.obj).drag ? h.obj : null; if (dragging) e.capture(); }
    if (!dragging) return;
    const y = typeof o.plane === 'function' ? o.plane(dragging) : (o.plane || 0), p = stage.pointOnPlane(e.x, e.y, y);
    map.get(dragging).drag({ phase: e.phase, point: p, obj: dragging, x: e.x, y: e.y });
    if (e.phase === 'end') dragging = null;
  }));
  return {
    on(obj, handlers) { map.set(obj, handlers || {}); return () => map.delete(obj); },
    off(obj) { map.delete(obj); },
    dispose() { offs.forEach((f) => f && f()); map.clear(); }
  };
};

if (typeof window !== 'undefined') {
  window.W3DTabletop = TT;
  try { window.dispatchEvent(new CustomEvent('w3d-tabletop:ready', { detail: TT })); } catch (e) { /* 略過 */ }
}
export default TT;
