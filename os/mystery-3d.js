/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   迷霧劇場 MYSTERY THEATER —— 3D 場景模組（os/mystery-3d.js，原生 ES module，建在 os/w3d.js 上）
   一座半寫實的劇本殺館（深酒紅、胡桃木、黃銅、暖黃燈光：私人劇院＋偵探事務所）＋七種主題的推理包廂；人物是二次元風格的簡化模型。
   所有貼圖都是程式畫的、所有造型都是程式建的，不載入任何外部網路資源。活文件與自我測試：os/mystery-3d-demo.html。

   載入
     <script type="module" src="mystery-3d.js"></script>   載好後有 window.MYS3D，並發出 window 的 'mys3d:ready' 事件
     import MYS3D from './mystery-3d.js';

   MYS3D.supported   能不能建立 WebGL2（＝W3D.supported）。false 時 hall()／booth() 仍回傳控制器，但所有方法都不做事、ctl.error＝'W3D_NO_WEBGL'
   MYS3D.zones       大廳的十個區域 [{ id, name, en }]      MYS3D.themes   七種主題 [{ id, name }]

   ── 大廳 MYS3D.hall(el, { avatar:{ name, color, url? }, onZone(zoneId), onReady(), labels?, labelInset? }) → ctl ────────
     可以走動的館：點地板走過去（tap-to-walk），點區域的招牌或區域名牌就進入那個區域。
     onZone(zoneId) 什麼時候觸發：
       · 點招牌、點名牌 → 立刻觸發一次，角色再走過去（走到了不會再觸發）
       · 自己點地板走動 → 只看「停下來的位置」：停在某個區域裡才觸發一次；路過不算；停在同一個區域不重複，離開後再回來才會再觸發
       · ctl.go() → 永遠不觸發（不管起點、路上、終點在哪個區域）
     區域名牌：疊在 canvas 上的 HTML 按鈕（class mys3d-zl），畫面內的浮在區域上方，畫面外的貼在邊緣、箭頭指向那個區域；手機直式也全部看得到、可以點。
       labels:false 不要名牌；labelInset:{ top, right, bottom, left }（px）讓出畫面邊緣給自己的 UI（例如上方標題列、下方說明文字）
     zoneId：'reception' 接待大廳｜'shelf' 劇本陳列室｜'cinema' 放映廳｜'dressing' 更衣室｜'booth' 推理包廂｜'whisper' 私密談話室｜
             'evidence' 證物收藏室｜'review' 復盤劇院｜'honor' 榮譽展覽館｜'studio' 創作者工作室
     ctl.go(zoneId) → Promise<true|false>   讓角色走到那個區域（會繞過家具和隔間；不觸發 onZone；被點地板打斷回 false）
     ctl.setView('third'|'first'|'top')     第三人稱（預設，拖曳轉視角、雙指／滾輪縮放）｜第一人稱（拖曳轉頭）｜俯視
                                            第三人稱和俯視時，鏡頭和角色之間的柱子、家具會用網點自動挖空，角色不會被擋住
     ctl.dispose()                          釋放所有資源
     opts.detail（預設 true）：載入 Blender 烘焙的精緻大廳 os/mystery/models/hall.glb（載入中顯示進度；失敗或超過 8 秒用程式建的）
     ctl.detail → { glb:true|false, nodes }（現在用的是不是精緻場景；準備好之前是 null）；包廂的 ctl.detail → { glb, rooms:{ 區域 id: 'main'|'roomA'|'roomB'|'roomS' }, props }（props：道具用了 props.glb 的精緻版）
     window.__mys3dNoDetail = true 可以全站關掉精緻場景（除錯、比較用）
     另外：ctl.ready（Promise）、ctl.stage、ctl.zone（目前所在區域或 null）、ctl.view、ctl.where() → { x, z, zone }
   avatar.url：.vrm 網址（或 'vrm:<形象 id>'，要先載入 avatar-store.js）會試著用 vendor/three-vrm 載入 VRM 形象，失敗就用內建的二次元人物；
               圖片網址（png／jpg／svg／data:image）會當成人物胸前的頭像徽章。

   ── 包廂 MYS3D.booth(el, opts) → ctl ─────────────────────────────────────────────────────────────────────────────
     opts：{ theme:'hospital'|'manor'|'rabbit'|'train'|'neon'|'school'|'snow'|'river'（忘川河畔：孟婆茶亭、奈何橋）,
             areas:[{ id, name }]          第一個是主包廂（圓桌；公館與列車是長桌）；其他是從門走過去的調查區域（同一個 stage 裡的不同房間）
                                           公館的調查區域名稱有「靈堂／靈位／喪禮／告別／靈柩／祭壇」（簡體也可以）時做成靈堂（供桌、遺照、白燭、花圈、棺木）
             detail（預設 true）：載入 Blender 烘焙的精緻場景 os/mystery/models/<主題>.glb（主包廂先、調查區域背景載入）；
                                  載入失敗或超過 8 秒就用程式建的場景（介面、道具、互動都一樣）。false＝只用程式建的
             seats:[{ id, name, color, url?, you?:true }]      依人數圍桌；you 的那位是玩家（鏡頭在他身後）
             props:[{ id, kind, label, area, locked?, found? }]
                 kind：'chair'|'script'|'photo'|'phone'|'drawer'|'computer'|'recorder'|'door'|'whiteboard'|'ballot'|'item'
             horror:{ level:0..3, jump:boolean },  sound（預設 true；false＝完全不出聲）,
             onProp(propId), onSeat(seatId), onArea(areaId), onReady() }
     點道具：hover／tap 高亮並呼叫 onProp（照片會翻面、抽屜會拉開、錄音機會轉、手機亮螢幕、劇本翻開、門推一下）；locked 的有鎖頭、點了不觸發；
             found 的變淡並加一個勾。點人物或椅子 → onSeat；點通往其他區域的門 → onArea（沒給 onArea 時自動 goArea）。
     ctl.setProps(props)           整份換掉（同 id 的保留位置，只更新狀態）
     ctl.highlight(propId|null)    持續高亮某個道具（提示用）
     ctl.goArea(areaId) → Promise  切到另一個區域（暗場轉場）
     ctl.speak(seatId, bool)       發言：嘴巴開合、身體小動作、座位發光，其他人轉頭看他
     ctl.setPhase(name)            只改燈光氣氛：'intro'|'read'|'search'（亮一點）|'discuss'|'vote'（聚光投票箱）|'reveal'|'ending'（暗場）|其他＝預設
     ctl.fx(name, opts) → Promise  'memory' 回憶（褪色、去飽和、柔焦；opts.duration 毫秒，hold:true 一直維持）
                                   'loop' 時間回溯（時鐘倒轉、閃白後恢復）
                                   'reveal' 身分揭曉（opts.seatId 的座位聚光、名牌換成 opts.name）
                                   'shift' 氣氛轉變（opts.mood：'calm'|'tense'|'storm'|'alarm'|'blackout'|'dawn'|'cold'|'broadcast'）
                                   'meta' 打破第四面牆（畫面內的雜訊、異常文字貼圖；opts.text 自訂一句；全部在 canvas 裡）
                                   'ending' 結局（鏡頭緩慢推遠、暗場；一直維持到 fx('clear') 或 setPhase）
                                   'clear' 把以上全部收掉
     ctl.setView('third'|'first'|'top')   ctl.setHorror({ level, jump })   ctl.dispose()
     娃娃屋剖面：鏡頭轉到牆外或貼近牆面時，那面牆自動用網點挖空；俯視時天花板挖空（地板永遠不挖）
     另外：ctl.ready、ctl.stage、ctl.area（目前區域 id）、ctl.layout() → { seats:[{ id, x, y, visible }] }（畫布內像素，擺 HTML 用）
   恐怖：level 控制燈光閃爍、陰影（暗角、霧、遠處慢慢浮現又消失的黑影）、音效（低頻嗡鳴、木頭聲、心跳；Web Audio 現場合成，第一次點畫面後才會出聲）。
         jump＝false 時絕不做突然的驚嚇（只有緩慢的變化）；jump＝true 且 level≥1 才會偶爾突然熄燈＋閃現。
         W3D.reduced（prefers-reduced-motion）時：閃爍變慢變弱、不晃鏡頭、不閃白，突然的驚嚇改成慢慢暗下來。
   效能：低畫質（W3D.Q.tier＝'low'）一樣是完整場景，只少掉陰影、部分小擺設與點光源；靜態的家具依材質合併成少數幾個 draw call；
         分頁隱藏、畫面捲走時 W3D 會自動暫停。
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
import W3D from './w3d.js';

const T = W3D.T, U = W3D.util, MAT = W3D.mat, GEO = W3D.geo, FX = W3D.fx, AN = W3D.anim;
const TAU = Math.PI * 2, PI = Math.PI;
const clamp = U.clamp, lerp = U.lerp, sstep = U.sstep, rng = U.rng, hashStr = U.hashStr;
const SERIF = '"Noto Serif TC","Songti TC","Source Han Serif TC","PMingLiU","WenQuanYi Zen Hei",serif';
const SANS = W3D.font;
const V3 = (x, y, z) => new T.Vector3(x || 0, y || 0, z || 0);
const warn = (...a) => { try { console.warn('[MYS3D]', ...a); } catch (e) { /* 略過 */ } };
const noop = () => {};
const smoothK = (rate, dt) => 1 - Math.exp(-rate * dt);
const wrapPi = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
// 平滑的一維雜訊（閃爍、火光用）
function n1(x) { const i = Math.floor(x), f = x - i, h = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }; const u = f * f * (3 - 2 * f); return h(i) * (1 - u) + h(i + 1) * u; }

/* ───────────────────────── 畫布小工具 ───────────────────────── */
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function texOf(c, o) {
  o = o || {};
  const t = new T.CanvasTexture(c); t.colorSpace = o.data ? T.NoColorSpace : T.SRGBColorSpace;
  t.anisotropy = Math.min(8, W3D.Q.anisotropy || 4);
  if (o.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
  if (o.mip === false) { t.generateMipmaps = false; t.minFilter = T.LinearFilter; }
  return t;
}
// 快取的靜態貼圖（同一個 key 全站共用一份；stage 銷毀時只放掉 GPU 那份）
const ctex = (key, w, h, draw, o) => W3D.assets.canvasTex('mys:' + key, w, h, draw, o);
function rrect(x, X, Y, W, H, R) {
  R = Math.min(R, W / 2, H / 2); x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.closePath();
}
const hexA = (hex, a) => { const c = new T.Color(hex); return 'rgba(' + Math.round(c.r ** (1 / 2.2) * 255) + ',' + Math.round(c.g ** (1 / 2.2) * 255) + ',' + Math.round(c.b ** (1 / 2.2) * 255) + ',' + a + ')'; };
const mix = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString();
const shade = (a, k) => '#' + new T.Color(a).multiplyScalar(k).getHexString();
function fitText(x, s, maxW, px, weight, font) {
  let p = px; x.font = (weight || 600) + ' ' + p + 'px ' + (font || SANS);
  while (p > 8 && x.measureText(s).width > maxW) { p -= 2; x.font = (weight || 600) + ' ' + p + 'px ' + (font || SANS); }
  return p;
}
// 雜訊顆粒（底片感、靜電）
function grainCanvas(N, seed, alpha) {
  const c = cv(N, N), x = c.getContext('2d'), im = x.createImageData(N, N), r = rng(seed || 7);
  for (let i = 0; i < N * N; i++) { const v = (r() * 255) | 0; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = alpha == null ? 255 : alpha; }
  x.putImageData(im, 0, 0); return c;
}

/* ───────────────────────── 程式畫的材質貼圖 ───────────────────────── */
const TX = {
  // 大馬士革壁紙：深酒紅底＋暗紋＋細金線（一張＝0.8 公尺見方）
  damask(base, ink, line) {
    return ctex('damask:' + base + ink + line, 256, 256, (x, W, H) => {
      x.fillStyle = base; x.fillRect(0, 0, W, H);
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(255,255,255,.03)'); g.addColorStop(1, 'rgba(0,0,0,.08)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = ink;
      const motif = (cx, cy, s) => {
        x.save(); x.translate(cx, cy); x.scale(s, s); x.beginPath();
        x.moveTo(0, -46); x.bezierCurveTo(22, -30, 30, -8, 12, 6); x.bezierCurveTo(30, 12, 34, 34, 0, 48); x.bezierCurveTo(-34, 34, -30, 12, -12, 6); x.bezierCurveTo(-30, -8, -22, -30, 0, -46); x.fill();
        x.beginPath(); x.ellipse(0, -6, 6, 14, 0, 0, TAU); x.fillStyle = base; x.fill(); x.fillStyle = ink;
        for (const sx of [-1, 1]) { x.beginPath(); x.moveTo(sx * 14, 20); x.quadraticCurveTo(sx * 46, 8, sx * 40, -24); x.quadraticCurveTo(sx * 30, -4, sx * 14, 20); x.fill(); }
        x.restore();
      };
      motif(64, 64, 0.95); motif(192, 192, 0.95); motif(192, 64, 0.5); motif(64, 192, 0.5); motif(0, 128, 0.5); motif(256, 128, 0.5); motif(128, 0, 0.5); motif(128, 256, 0.5);
      if (line) { x.strokeStyle = line; x.lineWidth = 1.2; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, H); x.stroke(); } }
    });
  },
  tiles(color, grout, n) {
    return ctex('tiles:' + color + grout + n, 256, 256, (x, W, H) => {
      const s = W / n, r = rng(hashStr(color));
      x.fillStyle = grout; x.fillRect(0, 0, W, H);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = 0.94 + r() * 0.1; x.fillStyle = shade(color, k); x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
        const g = x.createLinearGradient(i * s, j * s, i * s + s, j * s + s); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.08)');
        x.fillStyle = g; x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
      }
    });
  },
  checker(a, b, n) {
    return ctex('checker:' + a + b + n, 256, 256, (x, W, H) => {
      const s = W / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * s, j * s, s, s); }
      const r = rng(5); x.globalAlpha = 0.05; for (let i = 0; i < 300; i++) { x.fillStyle = r() > 0.5 ? '#fff' : '#000'; x.fillRect(r() * W, r() * H, 2, 2); } x.globalAlpha = 1;
    });
  },
  stripes(a, b, n) {
    return ctex('stripes:' + a + b + n, 256, 256, (x, W, H) => {
      const s = W / n; for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? a : b; x.fillRect(i * s, 0, s, H); }
      x.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < n; i++) x.fillRect(i * s, 0, 2, H);
    });
  },
  logs(c) {
    return ctex('logs:' + c, 256, 256, (x, W, H) => {
      const n = 4, s = H / n, r = rng(31);
      for (let j = 0; j < n; j++) {
        const g = x.createLinearGradient(0, j * s, 0, j * s + s);
        g.addColorStop(0, shade(c, 0.45)); g.addColorStop(0.18, shade(c, 1.05)); g.addColorStop(0.5, shade(c, 1.2)); g.addColorStop(0.85, shade(c, 0.8)); g.addColorStop(1, shade(c, 0.35));
        x.fillStyle = g; x.fillRect(0, j * s, W, s);
        x.strokeStyle = 'rgba(40,20,10,.25)'; x.lineWidth = 1;
        for (let k = 0; k < 6; k++) { const y = j * s + 8 + r() * (s - 16); x.beginPath(); x.moveTo(0, y); for (let i = 0; i <= 8; i++) x.lineTo(i * W / 8, y + (r() - 0.5) * 4); x.stroke(); }
        if (r() > 0.4) { x.fillStyle = 'rgba(50,25,10,.45)'; x.beginPath(); x.ellipse(r() * W, j * s + s / 2, 7, 5, 0, 0, TAU); x.fill(); }
      }
    });
  },
  // 長條木地板：一張＝8 排木條，每條深淺不同、有細木紋和接縫（左右可無縫重複）
  parquet(c) {
    return ctex('parquet:' + c, 512, 512, (x, W, H) => {
      const rows = 8, s = H / rows, r = rng(hashStr(c) + 7);
      for (let j = 0; j < rows; j++) {
        let px = -r() * 256; const y0 = j * s;
        while (px < W) {
          const len = 200 + r() * 150, k = 0.78 + r() * 0.36, col = shade(c, k);
          for (const off of [0, W]) {
            const X = px - off; if (X + len < 0 || X > W) continue;
            x.fillStyle = col; x.fillRect(X, y0, len, s);
            const g = x.createLinearGradient(0, y0, 0, y0 + s); g.addColorStop(0, 'rgba(255,230,200,.07)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.16)'); x.fillStyle = g; x.fillRect(X, y0, len, s);
          }
          // 木紋：幾條微彎的細線（用同一組亂數，兩份畫得一樣）
          const lines = [];
          for (let q = 0; q < 9; q++) lines.push([y0 + 3 + r() * (s - 6), (r() - 0.5) * 5, r() * 0.14 + 0.05, r() > 0.75]);
          for (const off of [0, W]) {
            const X = px - off; if (X + len < 0 || X > W) continue;
            for (const [ly, bend, a, light] of lines) {
              x.strokeStyle = light ? 'rgba(255,214,160,' + (a * 0.6).toFixed(3) + ')' : 'rgba(25,10,4,' + a.toFixed(3) + ')'; x.lineWidth = light ? 1 : 1.3;
              x.beginPath(); x.moveTo(X + 2, ly); x.bezierCurveTo(X + len * 0.3, ly + bend, X + len * 0.7, ly - bend, X + len - 2, ly + bend * 0.4); x.stroke();
            }
            x.fillStyle = 'rgba(12,5,2,.85)'; x.fillRect(X + len - 1.5, y0, 2, s);   // 木條尾端的接縫
          }
          px += len;
        }
        x.fillStyle = 'rgba(12,5,2,.9)'; x.fillRect(0, y0, W, 2);   // 排與排之間的接縫
      }
    });
  },
  panel(base, seam, dot) {
    return ctex('panel:' + base + seam + dot, 256, 256, (x, W, H) => {
      x.fillStyle = base; x.fillRect(0, 0, W, H);
      x.strokeStyle = seam; x.lineWidth = 3; x.strokeRect(4, 4, W / 2 - 8, H - 8); x.strokeRect(W / 2 + 4, 4, W / 2 - 8, H / 2 - 8); x.strokeRect(W / 2 + 4, H / 2 + 4, W / 2 - 8, H / 2 - 8);
      if (dot) { x.fillStyle = dot; for (let i = 0; i < 6; i++) x.fillRect(W / 2 + 20 + i * 12, H / 2 - 18, 5, 3); }
    });
  },
  ceilingTiles(c, line) {
    return ctex('ceil:' + c + line, 256, 256, (x, W, H) => {
      x.fillStyle = c; x.fillRect(0, 0, W, H); const r = rng(9);
      x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 900; i++) x.fillRect(r() * W, r() * H, 1.5, 1.5);
      x.strokeStyle = line; x.lineWidth = 3; x.strokeRect(1, 1, W / 2 - 2, H / 2 - 2); x.strokeRect(W / 2 + 1, 1, W / 2 - 2, H / 2 - 2); x.strokeRect(1, H / 2 + 1, W / 2 - 2, H / 2 - 2); x.strokeRect(W / 2 + 1, H / 2 + 1, W / 2 - 2, H / 2 - 2);
    });
  },
  // 地毯：深酒紅底、金色邊框與中央圓章（不重複的一整張）
  rug(base, gold, edge) {
    return ctex('rug:' + base + gold + edge, 512, 512, (x, W, H) => {
      x.fillStyle = edge; x.fillRect(0, 0, W, H);
      x.fillStyle = base; x.fillRect(28, 28, W - 56, H - 56);
      x.strokeStyle = gold; x.lineWidth = 5; x.strokeRect(40, 40, W - 80, H - 80); x.lineWidth = 2; x.strokeRect(54, 54, W - 108, H - 108);
      x.save(); x.translate(W / 2, H / 2); x.strokeStyle = gold; x.lineWidth = 3;
      for (let i = 0; i < 16; i++) { x.rotate(TAU / 16); x.beginPath(); x.ellipse(0, -70, 14, 44, 0, 0, TAU); x.stroke(); }
      x.beginPath(); x.arc(0, 0, 120, 0, TAU); x.stroke(); x.beginPath(); x.arc(0, 0, 30, 0, TAU); x.fillStyle = gold; x.globalAlpha = 0.7; x.fill(); x.restore();
      x.globalAlpha = 0.6; x.fillStyle = gold; for (let i = 0; i < 4; i++) { x.save(); x.translate(i % 2 ? W - 100 : 100, i < 2 ? 100 : H - 100); x.rotate(PI / 4); x.fillRect(-14, -14, 28, 28); x.restore(); }
      x.globalAlpha = 1; const r = rng(3); x.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 3000; i++) x.fillRect(r() * W, r() * H, 2, 1);
    }, { repeat: false });
  },
  runner(base, gold) {
    return ctex('runner:' + base + gold, 128, 256, (x, W, H) => {
      x.fillStyle = base; x.fillRect(0, 0, W, H); x.strokeStyle = gold; x.lineWidth = 4; x.beginPath(); x.moveTo(12, 0); x.lineTo(12, H); x.moveTo(W - 12, 0); x.lineTo(W - 12, H); x.stroke();
      x.lineWidth = 2; for (let j = 0; j < 4; j++) { x.beginPath(); x.moveTo(W / 2, j * 64 + 8); x.lineTo(W - 28, j * 64 + 32); x.lineTo(W / 2, j * 64 + 56); x.lineTo(28, j * 64 + 32); x.closePath(); x.stroke(); }
    });
  }
};
const Q = () => W3D.Q;
const dense = (k) => W3D.Q.density >= k;

/* ───────────────────────── 合併靜態幾何（每種材質一個 draw call） ───────────────────────── */
const _m4 = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new T.Vector3(), _p = new T.Vector3(), _col = new T.Color();
function normGeo(geo) {
  let g = geo;
  if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups(); g.morphAttributes = {};
  return g;
}
function paintGeo(g, c) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3); _col.set(c == null ? '#ffffff' : c);
  for (let i = 0; i < n; i++) { a[i * 3] = _col.r; a[i * 3 + 1] = _col.g; a[i * 3 + 2] = _col.b; }
  g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
}
function batch(name) {
  const groups = new Map(), stack = [new T.Matrix4()];
  const B = {
    name: name || '', dyn: 0, dynTag: '',   // dyn＞0 時加進來的幾何標成「會變的」（依人數、區域數擺的桌椅門），不烘進 GLB
    // 之後加進來的東西都以 (x,y,z) 為原點、繞 Y 轉 ry
    push(x, y, z, ry, s) { const m = new T.Matrix4().compose(_p.set(x || 0, y || 0, z || 0), _q.setFromEuler(_e.set(0, ry || 0, 0)), _s.setScalar(s || 1)); stack.push(stack[stack.length - 1].clone().multiply(m)); return B; },
    pop() { if (stack.length > 1) stack.pop(); return B; },
    add(key, geo, o) {
      o = o || {};
      let g = normGeo(geo);
      _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ'));
      if (o.q) _q.copy(o.q);
      const s = o.s; if (Array.isArray(s)) _s.set(s[0], s[1], s[2]); else _s.setScalar(s == null ? 1 : s);
      const p = o.p || [0, 0, 0]; _m4.compose(_p.set(p[0], p[1], p[2]), _q, _s); if (o.m) _m4.premultiply(o.m); _m4.premultiply(stack[stack.length - 1]);
      g.applyMatrix4(_m4);
      if (o.uv) { GEO.boxUV(g, o.uv); }
      if (o.c != null) paintGeo(g, o.c);
      if (B.dyn > 0) g.userData.mysDyn = B.dynTag || 'dyn';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(g);
      return g;
    },
    box(key, w, h, d, p, o) { return B.add(key, new T.BoxGeometry(w, h, d), Object.assign({ p }, o)); },
    rbox(key, w, h, d, r, p, o) { return B.add(key, GEO.roundedBox(w, h, d, r, 2), Object.assign({ p }, o)); },
    cyl(key, rt, rb, h, p, o) { o = o || {}; return B.add(key, new T.CylinderGeometry(rt, rb, h, o.seg || 16, 1, !!o.open, o.ts || 0, o.tl || TAU), Object.assign({ p }, o)); },
    sph(key, r, p, o) { o = o || {}; return B.add(key, new T.SphereGeometry(r, o.ws || 14, o.hs || 10, 0, TAU, 0, o.tl || PI), Object.assign({ p }, o)); },
    plane(key, w, h, p, o) { return B.add(key, new T.PlaneGeometry(w, h), Object.assign({ p }, o)); },
    // a→b 的圓柱（手腳、管子、桿子）
    rod(key, a, b, r1, r2, o) {
      o = o || {}; const A = V3(a[0], a[1], a[2]), Bv = V3(b[0], b[1], b[2]), d = Bv.clone().sub(A), L = d.length();
      const g = new T.CylinderGeometry(r2 == null ? r1 : r2, r1, L, o.seg || 10, 1, !!o.open); g.translate(0, L / 2, 0);
      const q = new T.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize());
      return B.add(key, g, Object.assign({}, o, { p: a, q, rx: 0, ry: 0, rz: 0 }));
    },
    get size() { let n = 0; groups.forEach((l) => { n += l.length; }); return n; },
    // GLB 模式：拿掉已經烘進 GLB 的靜態幾何（保留 dyn 標記的、和 keepKey 的材質：會動、半透明的）
    dropStatic(pal) {
      [...groups.keys()].forEach((key) => {
        if (keepKey(pal, key)) return;
        const list = groups.get(key), keep = list.filter((g) => g.userData.mysDyn);
        list.forEach((g) => { if (!g.userData.mysDyn) g.dispose(); });
        if (keep.length) groups.set(key, keep); else groups.delete(key);
      });
    },
    // 給 tools/mystery-blender/capture.mjs 用：把這個 batch 的幾何與材質資訊交出去（window.__mys3dCapture 存在時才做）
    capture(pal) { if (name && typeof window !== 'undefined' && Array.isArray(window.__mys3dCapture)) window.__mys3dCapture.push(captureBatch(name, groups, pal)); },
    // 取出還沒合併的幾何（key → 幾何陣列），之後再搬去別的 batch 合併（道具的靜態部分用）
    geos() { const out = new Map(groups); groups.clear(); return out; },
    keys() { return [...groups.keys()]; },
    // 合併：每個 key 一個 Mesh，材質由 pal.get(key) 決定
    build(parent, pal, o) {
      o = o || {}; const out = {};
      B.capture(pal);
      if (o.dropStatic) B.dropStatic(pal);
      // 沒貼圖、不透明的單色材質：把顏色寫進頂點色，併進同粗糙度的共用材質（少很多 draw call，畫面一樣）
      if (pal.fold) [...groups.keys()].forEach((key) => {
        const fk = pal.fold(key, o); if (!fk || fk === key) return;
        const c = pal.get(key).color, list = groups.get(key); list.forEach((g) => paintGeo(g, c));
        groups.delete(key); if (!groups.has(fk)) groups.set(fk, []); groups.get(fk).push(...list);
      });
      groups.forEach((list, key) => {
        if (!list.length) return;
        const hasC = list.some((g) => g.attributes.color), wantC = pal.vc(key);
        list.forEach((g) => { if (wantC && !g.attributes.color) paintGeo(g, '#ffffff'); if (!wantC && g.attributes.color) g.deleteAttribute('color'); });
        let merged = null;
        try { merged = T.mergeGeometries(list, false); } catch (e) { merged = null; }
        if (!merged) { warn('合併失敗', key, hasC); list.forEach((g) => g.dispose()); return; }
        list.forEach((g) => g.dispose());
        merged.computeBoundingSphere();
        const m = new T.Mesh(merged, pal.get(key)); m.name = 'mys:' + key;
        const sh = !(o.noShadow && o.noShadow.indexOf(key) >= 0) && !pal.isGlow(key);
        m.castShadow = sh; m.receiveShadow = !pal.isGlow(key);
        if (pal.isGlow(key)) m.userData.noPick = true;
        parent.add(m); out[key] = m;
      });
      groups.clear();
      return out;
    }
  };
  return B;
}

/* ───────────────────────── 材質盤（同一個 stage 裡同名共用一份） ───────────────────────── */
const BASE_MATS = {
  walnut: () => MAT.walnut({}), dark: () => MAT.darkWood({}), oak: () => MAT.oak({}),
  brass: () => MAT.brass({ polish: 0.7 }), gold: () => MAT.gold({}), chrome: () => MAT.chrome({}), iron: () => MAT.iron({}), silver: () => MAT.silver({}),
  marble: () => MAT.marble({ tone: 'cream', polish: 0.75 }), marbleB: () => MAT.marble({ tone: 'black', polish: 0.8 }),
  velvet: () => MAT.velvet({ color: '#6e0c1e' }), velvetG: () => MAT.velvet({ color: '#173a2b' }), velvetB: () => MAT.velvet({ color: '#1d2240' }),
  leather: () => MAT.leather({ color: '#4a2418' }), paper: () => MAT.paper({ color: '#efe6d2' }), felt: () => MAT.felt({ color: '#1f4a35' }),
  lacquer: () => MAT.lacquer({ color: '#4a0d18' }), lacquerK: () => MAT.lacquer({ color: '#0d0b0c' }), lacquerW: () => MAT.lacquer({ color: '#eee6dc' }),
  plaster: () => MAT.plaster({ color: '#d9cdb8' }), concrete: () => MAT.concrete({ color: '#8b8a86' }),
  vc: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0 }),
  vcm: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.75 }),
  glow: () => new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }),
  glass: () => new T.MeshStandardMaterial({ color: '#d6ecff', transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.25, envMapIntensity: 1.6, depthWrite: false }),
  mirror: () => new T.MeshStandardMaterial({ color: '#c9ced6', roughness: 0.03, metalness: 1, envMapIntensity: 1.5 }),
  black: () => new T.MeshStandardMaterial({ color: '#08070a', roughness: 0.9 })
};
// 會在執行中被動畫改顏色／透明度的材質不能併
const NOFOLD = new Set(['floor', 'ceil', 'wall', 'glass', 'mirror', 'fig', 'curtainS', 'fire', 'tubeBad', 'bulbA', 'bulbB', 'neonA', 'signs', 'signs2', 'staticT', 'rainfx', 'outside', 'snowfx']);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// GLB 模式下仍由程式建的材質：會在執行中改顏色／貼圖位移的、半透明的、鏡面（其餘的靜態幾何都烘進 GLB）
const KEEP = new Set([...NOFOLD].filter((k) => k !== 'floor' && k !== 'ceil' && k !== 'wall').concat(['mirror', 'glass']));
function keepKey(pal, k) {
  if (KEEP.has(k)) return true;
  const m = pal.get(k);
  return !!(!m || m.transparent || m.isShaderMaterial || (m.userData && m.userData.mysKeep));
}
/* 擷取（只給建模工具用）：每個材質一份，靜態／dyn 分開；位置、UV（已經套了貼圖的 repeat／offset）、頂點色、件號 */
function b64(arr) { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function texInfo(t) {
  if (!t || !t.image) return null;
  try {
    const im = t.image, w = im.width || (im.data && im.width), h = im.height;
    const c = cv(Math.min(1024, w), Math.min(1024, h)), x = c.getContext('2d');
    if (im.data) { const d = new ImageData(new Uint8ClampedArray(im.data.buffer ? im.data : im.data), im.width, im.height); const c0 = cv(im.width, im.height); c0.getContext('2d').putImageData(d, 0, 0); x.drawImage(c0, 0, 0, c.width, c.height); }
    else x.drawImage(im, 0, 0, c.width, c.height);
    t.updateMatrix();
    return { png: c.toDataURL('image/png'), m: t.matrix.elements.slice(), flipY: t.flipY !== false, srgb: t.colorSpace === T.SRGBColorSpace };
  } catch (e) { return { err: String(e) }; }
}
function matInfo(m) {
  if (!m) return null;
  const o = { type: m.type, color: m.color ? '#' + m.color.getHexString() : null, opacity: m.opacity, transparent: !!m.transparent, vc: !!m.vertexColors, rough: m.roughness, metal: m.metalness,
    emissive: m.emissive ? '#' + m.emissive.getHexString() : null, ei: m.emissiveIntensity, basic: !!m.isMeshBasicMaterial, side: m.side, toneMapped: m.toneMapped, blending: m.blending };
  o.map = texInfo(m.map); o.emap = m.emissiveMap && m.emissiveMap !== m.map ? texInfo(m.emissiveMap) : (m.emissiveMap ? 'map' : null);
  return o;
}
function captureBatch(name, groups, pal) {
  const out = { name, keys: {} };
  groups.forEach((list, key) => {
    const m = pal.get(key), mat = m && m.map ? m.map : null; if (mat) mat.updateMatrix();
    const ent = out.keys[key] = { keep: keepKey(pal, key), mat: matInfo(m), parts: [] };
    const tags = [...new Set(list.map((g) => g.userData.mysDyn || ''))];
    for (const dyn of tags) {
      const gl = list.filter((g) => (g.userData.mysDyn || '') === dyn); if (!gl.length) continue;
      let n = 0; gl.forEach((g) => { n += g.attributes.position.count; });
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2), C = gl.some((g) => g.attributes.color) ? new Float32Array(n * 3) : null, ID = new Uint32Array(n);
      let at = 0;
      gl.forEach((g, gi) => {
        const c = g.attributes.position.count; P.set(g.attributes.position.array, at * 3); N.set(g.attributes.normal.array, at * 3);
        const uv = g.attributes.uv.array;
        for (let i = 0; i < c; i++) { let u = uv[i * 2], v = uv[i * 2 + 1]; if (mat) { const e = mat.matrix.elements; const u2 = e[0] * u + e[3] * v + e[6], v2 = e[1] * u + e[4] * v + e[7]; u = u2; v = v2; } UV[(at + i) * 2] = u; UV[(at + i) * 2 + 1] = v; }
        if (C) { if (g.attributes.color) { const ca = g.attributes.color; for (let i = 0; i < c; i++) { C[(at + i) * 3] = ca.getX(i); C[(at + i) * 3 + 1] = ca.getY(i); C[(at + i) * 3 + 2] = ca.getZ(i); } } else C.fill(1, at * 3, (at + c) * 3); }
        ID.fill(gi, at, at + c); at += c;
      });
      ent.parts.push({ dyn, n, pos: b64(P), nrm: b64(N), uv: b64(UV), col: C ? b64(C) : null, id: b64(ID) });
    }
  });
  return out;
}
function palette(defs) {
  const cache = new Map(); defs = defs || {};
  const P = {
    fold(k, o) {
      if (NOFOLD.has(k) || k === 'vc' || k === 'vcm' || k === 'glow' || k.indexOf('fold:') === 0) return null;
      if (o && (o.noFold || (o.noShadow && o.noShadow.indexOf(k) >= 0))) return null;
      const m = P.get(k);
      if (!m || m.type !== 'MeshStandardMaterial' || m.vertexColors || m.transparent || m.side !== T.FrontSide || (m.userData && (m.userData.w3d || m.userData.noFold)) || own(m, 'onBeforeCompile')) return null;
      if (m.map || m.emissiveMap || m.normalMap || m.roughnessMap || m.metalnessMap || m.alphaMap || m.aoMap || m.bumpMap || m.lightMap || m.displacementMap || m.envMap) return null;
      if (m.emissive.r + m.emissive.g + m.emissive.b > 0.001 || m.envMapIntensity !== 1 || m.opacity < 1 || m.alphaTest > 0 || m.flatShading || m.wireframe || !m.toneMapped || !m.fog || m.polygonOffset || !m.depthWrite || !m.depthTest || !m.visible) return null;
      const r = Math.round(m.roughness * 4) / 4, me = m.metalness < 0.25 ? 0 : m.metalness < 0.75 ? 0.5 : 1;
      if (me === 0 && r === 0.75) return 'vc';
      const fk = 'fold:' + r + ':' + me;
      if (!defs[fk]) defs[fk] = () => new T.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: me });
      return fk;
    },
    defs,
    get(k) { if (!cache.has(k)) cache.set(k, P.make(k)); return cache.get(k); },
    make(k) { const f = defs[k] || BASE_MATS[k]; if (!f) { warn('沒有這個材質：' + k); return new T.MeshStandardMaterial({ color: '#888888' }); } return f(); },
    vc(k) { const m = P.get(k); return !!m.vertexColors; },
    isGlow(k) { const m = P.get(k); return !!(m.isMeshBasicMaterial || (m.userData && m.userData.glow)); },
    clear() { cache.clear(); }
  };
  return P;
}
// 自發光的貼圖材質（招牌、螢幕、封面）
function glowMat(map, o) {
  o = o || {};
  const m = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: new T.Color(o.emissive || '#ffffff'), emissiveIntensity: o.intensity == null ? 1 : o.intensity, roughness: o.rough == null ? 0.5 : o.rough, metalness: 0, transparent: !!o.transparent, side: o.side || T.FrontSide, toneMapped: o.toneMapped !== false });
  m.userData.glow = !!o.unlitTag; return m;
}
function basicTex(map, o) {
  o = o || {};
  return new T.MeshBasicMaterial(Object.assign({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false, side: T.DoubleSide }, o));
}
// 用平面幾何的 UV 取圖集的一格
function uvRect(g, u0, v0, u1, v1) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, lerp(u0, u1, uv.getX(i)), lerp(v0, v1, uv.getY(i))); return g; }

/* ───────────────────────── 剖面：擋住視線的牆、柱子用網點慢慢挖空 ─────────────────────────
   兩種模式可同時開：
   圓形（大廳）：畫面上角色周圍一圈、比角色離鏡頭近的東西挖掉，角色永遠看得到。
   帶狀（包廂）：鏡頭貼近或跑到某面牆外時，那面牆附近 band 公尺內的東西挖掉；俯視時把天花板附近的吊燈也挖掉。
   地面（y<0.03）一律不挖。所有材質共用同一組 uniform，每幀改數字就好，不會重新編譯。 */
const CUT_FRAG = `
{
  float cutK = 1.0;
  if ( vCutW.y > 0.03 ) {
    if ( uCutOn.x > 0.5 && vCutC.z < uCut.w ) {
      vec2 cutD = ( vCutC.xy / vCutC.z - uCut.xy ) * vec2( uCutOn.z, 1.0 );
      cutK = min( cutK, smoothstep( 0.62, 1.0, length( cutD ) / uCut.z ) );
    }
    if ( uCutOn.y > 0.5 ) {
      float cutE = uBand.x, cutS = 0.12;
      if ( uSide.x > 0.5 ) cutK = min( cutK, smoothstep( cutE - cutS, cutE, vCutW.x - uBox.x ) );
      if ( uSide.y > 0.5 ) cutK = min( cutK, smoothstep( cutE - cutS, cutE, uBox.z - vCutW.x ) );
      if ( uSide.z > 0.5 ) cutK = min( cutK, smoothstep( cutE - cutS, cutE, vCutW.z - uBox.y ) );
      if ( uSide.w > 0.5 ) cutK = min( cutK, smoothstep( cutE - cutS, cutE, uBox.w - vCutW.z ) );
      if ( uBand.z > 0.5 ) cutK = min( cutK, 1.0 - smoothstep( uBand.y - cutS, uBand.y, vCutW.y ) );
    }
  }
  if ( cutK < 0.999 && cutK <= fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard;
}`;
function makeCut() {
  const u = { uCut: { value: new T.Vector4(0, 0, 0.3, 0) }, uCutOn: { value: new T.Vector4(0, 0, 1, 0) }, uBox: { value: new T.Vector4(-5, -5, 5, 5) }, uSide: { value: new T.Vector4() }, uBand: { value: new T.Vector4(0.35, 99, 0, 0) } };
  const patch = (m) => {
    if (!m || !m.userData || m.userData.mysCut || m.userData.mysNoCut || m.isShaderMaterial) return;
    if (!(m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return;
    m.userData.mysCut = true;
    const prev = own(m, 'onBeforeCompile') ? m.onBeforeCompile : null, prevKey = own(m, 'customProgramCacheKey') ? m.customProgramCacheKey : null;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutW; varying vec3 vCutC;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 cutP = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\ncutP = instanceMatrix * cutP;\n#endif\nvCutW = ( modelMatrix * cutP ).xyz; vCutC = gl_Position.xyw; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutW; varying vec3 vCutC; uniform vec4 uCut; uniform vec4 uCutOn; uniform vec4 uBox; uniform vec4 uSide; uniform vec4 uBand;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + CUT_FRAG);
    };
    m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : prev ? prev.toString() : '') + '|mys-cut'; };
    m.needsUpdate = true;
  };
  const C = {
    u,
    patch,
    patchTree(root) { root.traverse((o) => { if (o.isMesh && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(patch); }); },
    // 圓形：p＝角色中心（世界座標），h＝角色身高
    circle(cam, p, h, on) {
      u.uCutOn.value.x = on ? 1 : 0; if (!on) return;
      const a = _cv.copy(p).project(cam), b = _cv2.copy(p).add(_cv3.set(0, h * 0.5, 0)).project(cam);
      _cv3.copy(p).applyMatrix4(cam.matrixWorldInverse);
      u.uCut.value.set(a.x, a.y, Math.max(0.08, Math.abs(b.y - a.y) * 1.25), -_cv3.z - 0.45);
      u.uCutOn.value.z = cam.aspect || 1;
    },
    // 帶狀：box＝牆的內側 [x0,z0,x1,z1]；鏡頭離某面牆不到 near 公尺或在牆外就挖那面；ceilY＞0 時挖掉這個高度以上
    band(camPos, box, band, ceilY, near) {
      const v = u.uSide.value, nr = near == null ? 0.3 : near;
      u.uBox.value.set(box[0], box[1], box[2], box[3]);
      v.set(camPos.x < box[0] + nr ? 1 : 0, camPos.x > box[2] - nr ? 1 : 0, camPos.z < box[1] + nr ? 1 : 0, camPos.z > box[3] - nr ? 1 : 0);
      u.uBand.value.set(band, ceilY > 0 ? ceilY : 99, ceilY > 0 ? 1 : 0, 0);
      u.uCutOn.value.y = v.x + v.y + v.z + v.w + u.uBand.value.z > 0 ? 1 : 0;
    }
  };
  return C;
}
const _cv = new T.Vector3(), _cv2 = new T.Vector3(), _cv3 = new T.Vector3();

/* ───────────────────────── 光暈合併：所有柔光暈畫成一個 mesh（每幀面向鏡頭） ─────────────────────────
   make(color, size, opacity) 回傳一個空的 Object3D：照常 add 到場景、改 .material.opacity、.visible 就好。 */
function haloBatch(scene) {
  const items = [], tmp = FX.halo('#ffffff', 1, 1), tex = tmp.material.map; tmp.material.dispose();
  const mat = new T.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  let cap = 0, geo = null;
  const mesh = new T.Mesh(new T.BufferGeometry(), mat); mesh.frustumCulled = false; mesh.userData.noPick = true; mesh.name = 'mys:halos'; scene.add(mesh);
  const grow = (n) => {
    cap = Math.max(16, n * 2); if (geo) geo.dispose();
    geo = new T.BufferGeometry(); const idx = new Uint16Array(cap * 6), uv = new Float32Array(cap * 8);
    for (let i = 0; i < cap; i++) { idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6); uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); }
    geo.setIndex(new T.BufferAttribute(idx, 1)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(cap * 12), 3)); geo.setAttribute('color', new T.BufferAttribute(new Float32Array(cap * 16), 4));
    mesh.geometry = geo;
  };
  const R = new T.Vector3(), U = new T.Vector3(), P = new T.Vector3();
  const visUp = (o) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };
  return {
    mesh,
    make(color, size, opacity) {
      const o = new T.Object3D(); o.name = 'mys:halo'; o.userData.noPick = true;
      o.userData.halo = { c: new T.Color(color || '#ffd9a0'), size: size || 0.5 };
      o.material = { opacity: opacity == null ? 0.6 : opacity, color: o.userData.halo.c, userData: {}, dispose: noop };
      items.push(o); return o;
    },
    remove(o) { const i = items.indexOf(o); if (i >= 0) items.splice(i, 1); },
    update(cam) {
      const list = items.filter((o) => o.material.opacity > 0.003 && o.parent && visUp(o));
      if (list.length > cap) grow(list.length);
      if (!list.length) { mesh.visible = false; return; }
      mesh.visible = true;
      const e = cam.matrixWorld.elements; R.set(e[0], e[1], e[2]).normalize(); U.set(e[4], e[5], e[6]).normalize();
      const pa = geo.attributes.position.array, ca = geo.attributes.color.array;
      list.forEach((o, i) => {
        o.updateWorldMatrix(true, false); P.setFromMatrixPosition(o.matrixWorld);
        const h = o.userData.halo, s = h.size * 0.5 * o.scale.x, c = o.material.color || h.c, a = o.material.opacity;
        for (let k = 0; k < 4; k++) {
          const sx = k === 0 || k === 3 ? -1 : 1, sy = k < 2 ? -1 : 1, j = (i * 4 + k) * 3, q = (i * 4 + k) * 4;
          pa[j] = P.x + (R.x * sx + U.x * sy) * s; pa[j + 1] = P.y + (R.y * sx + U.y * sy) * s; pa[j + 2] = P.z + (R.z * sx + U.z * sy) * s;
          ca[q] = c.r; ca[q + 1] = c.g; ca[q + 2] = c.b; ca[q + 3] = a;
        }
      });
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.setDrawRange(0, list.length * 6);
    },
    dispose() { if (geo) geo.dispose(); mat.dispose(); }
  };
}

/* 會動的一小組東西（布簾、火焰）合成一個 mesh：每幀照各自假物件的 position/rotation/scale 重算頂點 */
function liveMerge(parent, mat, items) {
  const geos = items.map((it) => normGeo(it.geo)), merged = T.mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  const pos = merged.attributes.position, nrm = merged.attributes.normal, P0 = pos.array.slice(), N0 = nrm.array.slice(), ranges = [];
  let at = 0; geos.forEach((g) => { ranges.push([at, g.attributes.position.count]); at += g.attributes.position.count; });
  const mesh = new T.Mesh(merged, mat); mesh.frustumCulled = false; mesh.userData.noPick = true; parent.add(mesh);
  const v = new T.Vector3(), nm = new T.Matrix3();
  const update = () => {
    items.forEach((it, k) => {
      it.o.updateMatrix(); const m = it.o.matrix, [a, n] = ranges[k]; nm.getNormalMatrix(m);
      for (let i = a; i < a + n; i++) {
        v.set(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]).applyMatrix4(m); pos.array[i * 3] = v.x; pos.array[i * 3 + 1] = v.y; pos.array[i * 3 + 2] = v.z;
        v.set(N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]).applyMatrix3(nm).normalize(); nrm.array[i * 3] = v.x; nrm.array[i * 3 + 1] = v.y; nrm.array[i * 3 + 2] = v.z;
      }
    });
    pos.needsUpdate = true; nrm.needsUpdate = true;
  };
  update();
  return { mesh, update };
}

/* ───────────────────────── 精緻場景：Blender 烘焙的 GLB（os/mystery/models/，工具在 tools/mystery-blender/） ─────────────────────────
   進入哪個場景才下載那個場景的檔案；下載時畫面上有進度；失敗或超過 8 秒就用程式建的場景（遊戲照常）。快取交給瀏覽器（同一頁內另外記住）。
   大廳 hall.glb：節點 hall、hallCeil（天花板格樑，俯視時藏起來）。包廂 <主題>.glb：節點 main；<主題>-rooms.glb：roomA／roomB（調查區域的兩種樣式）、roomS（公館的靈堂）。
   道具 props.glb：11 種道具的精緻版靜態部分（每種一個節點，材質名稱＝材質 key；會動的部分仍由程式建）。
   材質 bake＝光照已經烘進貼圖的漫射（MeshBasicMaterial，執行時依燈光氣氛整體調亮暗）；bakeM＝金屬、拋光的東西（再加環境反射與燈的高光）。
   烘進去的只有不會動的東西；桌椅（依人數）、門（依區域數）、會動或半透明的擺設、道具、人物仍由程式建。 */
const DETAIL = { base: 'mystery/models/', timeout: 8000, files: new Map() };
try { DETAIL.base = new URL('mystery/models/', import.meta.url).href; } catch (e) { /* 略過 */ }
function detailFile(name, onProgress) {
  const url = ((typeof window !== 'undefined' && window.__mys3dDetailBase) || DETAIL.base) + name + '.glb';   // __mys3dDetailBase：測試「載不到」用
  let f = DETAIL.files.get(url);
  if (!f) {
    f = { cbs: [], loaded: 0, total: 0 };
    const ent = f;
    ent.p = (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      ent.total = +(res.headers.get('content-length') || 0);
      let blob;
      if (res.body && res.body.getReader) {
        const rd = res.body.getReader(), parts = [];
        for (;;) { const r = await rd.read(); if (r.done) break; parts.push(r.value); ent.loaded += r.value.length; ent.cbs.forEach((cb) => { try { cb(ent.loaded, ent.total); } catch (e) { /* 略過 */ } }); }
        blob = new Blob(parts, { type: 'model/gltf-binary' });
      } else blob = await res.blob();
      return URL.createObjectURL(blob);
    })();
    ent.p.catch(() => { DETAIL.files.delete(url); });
    DETAIL.files.set(url, f);
  }
  if (onProgress) { f.cbs.push(onProgress); if (f.loaded) onProgress(f.loaded, f.total); }
  return f.p.then((u) => W3D.assets.model(u));
}
// 下載＋逾時：回傳 Promise<root|null>（null＝退回程式化場景）
function detailLoad(name, o) {
  o = o || {};
  if (o.off || (typeof window !== 'undefined' && window.__mys3dNoDetail)) return Promise.resolve(null);
  return new Promise((res) => {
    let done = false; const fin = (v, why) => { if (done) return; done = true; if (!v && why) warn('精緻場景 ' + name + ' 沒載入（' + why + '），改用程式建的場景'); res(v); };
    const tm = o.timeout ? setTimeout(() => fin(null, '超過 ' + Math.round(o.timeout / 1000) + ' 秒'), o.timeout) : 0;
    detailFile(name, o.onProgress).then((r) => { clearTimeout(tm); fin(r); }, (e) => { clearTimeout(tm); fin(null, e && e.message); });
  });
}
const BAKE_K = 2;   // 光照貼圖存的是 ×0.5 的亮度（留亮部空間），顯示時乘回來
function bakedMaterial(old, K) {
  const map = old.map || null; if (map) map.anisotropy = Math.min(8, W3D.Q.anisotropy || 4);
  let m;
  if (old.name === 'bakeM') m = new T.MeshStandardMaterial({ map, color: '#ffffff', metalness: 1, roughness: 0.32, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: K, envMapIntensity: 0.9 });
  else if (old.name === 'bakeT') {   // 會重複的貼圖（UV0）× 只有光照的貼圖（UV1；GLB 裡放在 occlusion 的位置）
    const lm = old.aoMap || null;
    if (lm) { lm.channel = 1; lm.colorSpace = T.SRGBColorSpace; lm.needsUpdate = true; }
    m = new T.MeshBasicMaterial({ map, lightMap: lm, lightMapIntensity: PI, color: new T.Color(K, K, K) });
  } else m = new T.MeshBasicMaterial({ map, color: new T.Color(K, K, K) });
  m.name = 'mys:' + (old.name || 'bake'); m.userData.w3dKeep = true; m.userData.mysBake = { K, metal: old.name === 'bakeM' };
  return m;
}
// GLB 的一個節點 → 換成烘焙材質、不投影、不可點；回傳 { node, mats }
function detailNode(root, name) {
  if (!root) return null;
  let node = null; root.traverse((o) => { if (!node && o.name === name) node = o; });
  if (!node) return null;
  if (node.parent) node.parent.remove(node);
  const mats = [];
  node.traverse((o) => {
    if (!o.isMesh) return;
    const K = (node.userData.extras && node.userData.extras.k ? 1 / node.userData.extras.k : BAKE_K);
    o.material = bakedMaterial(o.material, K); mats.push(o.material);
    o.castShadow = false; o.receiveShadow = false; o.userData.noPick = true;
  });
  node.userData.mysMats = mats;
  return node;
}
// 進度：蓋在畫面上的一層（下載完或放棄就淡出）
function loadVeil(el, title, bg) {
  let d = null;
  try {
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    d = document.createElement('div'); d.className = 'mys3d-load';
    d.style.cssText = 'position:absolute;inset:0;z-index:8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:' + (bg || '#0b0507') + ';color:#ead9bd;font:500 13px/1.5 ' + SANS + ';letter-spacing:.12em;transition:opacity .4s;pointer-events:auto';
    d.innerHTML = '<div style="font-size:15px;letter-spacing:.2em">' + title + '</div><div style="width:min(220px,60%);height:3px;border-radius:2px;background:rgba(234,217,189,.15);overflow:hidden"><i style="display:block;height:100%;width:6%;background:#d9b26a;transition:width .2s"></i></div><small style="opacity:.6;font-size:11px">載入場景… </small>';
    el.appendChild(d);
  } catch (e) { d = null; }
  const bar = d && d.querySelector('i'), sm = d && d.querySelector('small');
  return {
    set(n, total) { if (!d) return; const p = total ? clamp(n / total, 0, 1) : 0.5; bar.style.width = Math.round(6 + p * 94) + '%'; sm.textContent = '載入場景… ' + (total ? Math.round(p * 100) + '%' : Math.round(n / 1024) + ' KB'); },
    done() { if (!d) return; const x = d; d = null; x.style.opacity = '0'; x.style.pointerEvents = 'none'; setTimeout(() => { if (x.parentNode) x.parentNode.removeChild(x); }, 450); }
  };
}

/* ───────────────────────── 二次元人物（程式建的簡化模型） ───────────────────────── */
const SKINS = ['#ffe6d6', '#fbdcc8', '#f1cdb2', '#e8bf9f'];
const HAIRS = ['#2b2230', '#3d2a22', '#6e4029', '#d8d2e6', '#6b1d2f', '#22294a', '#e8c98a', '#3a3a40', '#8c5a8f', '#a9483a'];
// 頭的骨頭：頂點屬性 hb＝1 的點跟著 uHeadM 轉（頭相對身體的矩陣）
const ZERO_M = new T.Matrix4().set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
const boneVS = (vs) => vs.replace('#include <common>', '#include <common>\nattribute float hb;\nuniform mat4 uHeadM;')
  .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif ( hb > 0.5 ) objectNormal = mat3( uHeadM ) * objectNormal;')
  .replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( hb > 0.5 ) transformed = ( uHeadM * vec4( transformed, 1.0 ) ).xyz;');
function boneMerge(bm, hm, head, base) {
  const bg = bm.geometry, hg = hm.geometry;
  if (Object.keys(bg.attributes).sort().join() !== Object.keys(hg.attributes).sort().join()) return null;
  bg.setAttribute('hb', new T.BufferAttribute(new Float32Array(bg.attributes.position.count), 1));
  hg.setAttribute('hb', new T.BufferAttribute(new Float32Array(hg.attributes.position.count).fill(1), 1));
  let g = null; try { g = T.mergeGeometries([bg, hg], false); } catch (e) { g = null; }
  if (!g) return null;
  bg.dispose(); hg.dispose(); g.computeBoundingSphere(); g.boundingSphere.radius += 0.05;
  const U = { uHeadM: { value: head.matrix } };
  const mat = base.clone(); mat.userData = { mysNoCut: true, boneU: U };
  mat.onBeforeCompile = (sh) => { sh.uniforms.uHeadM = U.uHeadM; sh.vertexShader = boneVS(sh.vertexShader); };
  mat.customProgramCacheKey = () => 'mys-bone';
  const m = new T.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; m.name = 'mys:fig';
  const dm = new T.MeshDepthMaterial({ depthPacking: 3201 });   // RGBADepthPacking
  dm.onBeforeCompile = (sh) => { sh.uniforms.uHeadM = U.uHeadM; sh.vertexShader = boneVS(sh.vertexShader); }; dm.customProgramCacheKey = () => 'mys-bone-depth';
  m.customDepthMaterial = dm;
  m.userData.boneU = U;
  return m;
}
function figureKit(pal) {
  return {
    body: pal.get('fig'),
    face: (map) => { const m = new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.userData.mysNoCut = true; return m; }
  };
}
// 臉：四格（睜眼閉嘴／睜眼張嘴／閉眼閉嘴／閉眼張嘴），每格 192×144
function drawFace(x, eye, o, glasses) {
  const CW = 192, CH = 144;
  for (let f = 0; f < 4; f++) {
    const ox = f * CW, blink = f >= 2, open = f % 2 === 1;
    x.save(); x.translate(ox, 0);
    // 腮紅
    x.fillStyle = 'rgba(255,120,140,.22)'; for (const sx of [44, 148]) { x.beginPath(); x.ellipse(sx, 102, 15, 7, 0, 0, TAU); x.fill(); }
    x.strokeStyle = 'rgba(230,90,110,.35)'; x.lineWidth = 1.4; for (const sx of [44, 148]) for (let k = -1; k <= 1; k++) { x.beginPath(); x.moveTo(sx + k * 6 - 2, 105); x.lineTo(sx + k * 6 + 3, 99); x.stroke(); }
    for (const [ex, side] of [[56, -1], [136, 1]]) {
      const ey = 76;
      if (blink) {
        x.strokeStyle = '#2b1a1f'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(ex - 20, ey + 2); x.quadraticCurveTo(ex, ey + 12, ex + 20, ey + 2); x.stroke();
        x.lineWidth = 2.5; x.beginPath(); x.moveTo(ex + side * 20, ey + 2); x.lineTo(ex + side * 26, ey - 3); x.stroke();
      } else {
        x.fillStyle = '#fffaf6'; x.beginPath(); x.ellipse(ex, ey + 2, 19, 23, 0, 0, TAU); x.fill();
        const g = x.createLinearGradient(0, ey - 20, 0, ey + 24); g.addColorStop(0, shade(eye, 0.35)); g.addColorStop(0.55, eye); g.addColorStop(1, mix(eye, '#ffffff', 0.55));
        x.fillStyle = g; x.beginPath(); x.ellipse(ex, ey + 4, 15, 20, 0, 0, TAU); x.fill();
        x.fillStyle = shade(eye, 0.2); x.beginPath(); x.ellipse(ex, ey + 2, 7, 10, 0, 0, TAU); x.fill();
        x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(ex - 6, ey - 6, 6, 7, -0.4, 0, TAU); x.fill();
        x.beginPath(); x.arc(ex + 6, ey + 12, 3, 0, TAU); x.fill();
        // 上睫毛：粗弧線＋外側上翹
        x.strokeStyle = '#2b1a1f'; x.lineCap = 'round'; x.lineWidth = 5; x.beginPath(); x.ellipse(ex, ey + 4, 21, 24, 0, PI * 1.08, PI * 1.92); x.stroke();
        x.lineWidth = 3; x.beginPath(); x.moveTo(ex + side * 19, ey - 10); x.lineTo(ex + side * 27, ey - 16); x.stroke();
        x.lineWidth = 1.6; x.beginPath(); x.ellipse(ex, ey + 3, 17, 22, 0, PI * 0.25, PI * 0.75); x.stroke();
      }
      // 眉毛
      x.strokeStyle = o.brow; x.lineWidth = 3; x.beginPath(); x.moveTo(ex - 15, ey - 32 + (side > 0 ? 0 : 0)); x.quadraticCurveTo(ex, ey - 37, ex + 15, ey - 32); x.stroke();
    }
    if (glasses) { x.strokeStyle = 'rgba(40,30,30,.9)'; x.lineWidth = 2.5; for (const ex of [56, 136]) { x.beginPath(); x.ellipse(ex, 78, 26, 24, 0, 0, TAU); x.stroke(); } x.beginPath(); x.moveTo(82, 74); x.quadraticCurveTo(96, 68, 110, 74); x.stroke(); }
    // 嘴
    x.lineCap = 'round';
    if (open) {
      x.fillStyle = '#7a2632'; x.beginPath(); x.moveTo(86, 116); x.quadraticCurveTo(96, 114, 106, 116); x.quadraticCurveTo(104, 130, 96, 131); x.quadraticCurveTo(88, 130, 86, 116); x.fill();
      x.fillStyle = '#e57b8b'; x.beginPath(); x.ellipse(96, 127, 5, 3, 0, 0, TAU); x.fill();
    } else { x.strokeStyle = '#7a3a40'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(89, 119); x.quadraticCurveTo(96, 123, 103, 119); x.stroke(); }
    x.restore();
  }
}
function headShape(x, y, z, R) {   // 下半收成下巴
  const t = clamp(-y / R, 0, 1), k = t * t;
  return [x * (1 - 0.14 * k), y * 0.97, z * (1 - 0.06 * k) + 0.012 * k * R / 0.15];
}
/* chibi({ name, color, pose:'sit'|'stand', walk, hat, seed, badge（頭像網址） }, kit) → Group
   原點：stand＝腳底；sit＝臀部（坐在椅面上）。面向 +Z。站姿高約 1.0（再自己 scale）。 */
function chibi(o, kit) {
  o = o || {};
  const name = o.name || '？', h = hashStr((o.seed || '') + name), r = rng(h);
  const accent = new T.Color(o.color || '#c9a46a'), acc = '#' + accent.getHexString();
  const skin = o.skin || SKINS[h % SKINS.length], hair = o.hair || HAIRS[(h >>> 3) % HAIRS.length];
  const style = o.style == null ? (h >>> 7) % 6 : o.style, outfit = o.outfit == null ? (h >>> 11) % 3 : o.outfit;
  const jacket = mix(mix(acc, '#000000', 0.45), '#2a1418', 0.3), shirt = '#f3ece2', legC = outfit === 1 ? '#2a2228' : shade(jacket, 0.7), shoe = '#1a1214';
  const eye = mix(acc, '#ffffff', 0.12), sit = o.pose === 'sit', walk = !!o.walk && !sit;
  const g = new T.Group(); g.name = 'mys:fig:' + name;
  const R = 0.15, hipY = sit ? 0 : 0.4;
  const mkMesh = (B) => { const tmp = new T.Group(); const out = B.build(tmp, { get: () => kit.body, vc: () => true, isGlow: () => false }); const m = out.fig; if (m) { m.castShadow = true; m.receiveShadow = true; } return m; };
  // ── 身體 ──
  const body = new T.Group(); body.position.y = hipY; g.add(body);
  const BB = batch();
  const torso = [[0.0, 0], [0.1, 0.0], [0.105, 0.03], [0.094, 0.08], [0.084, 0.12], [0.096, 0.17], [0.106, 0.2], [0.1, 0.222], [0.068, 0.238], [0.036, 0.246], [0, 0.248]];
  BB.add('fig', GEO.lathe(torso, 18), { s: [1, 1, 0.78], c: jacket });
  if (outfit !== 2) BB.add('fig', GEO.lathe(sit ? [[0.098, 0.05], [0.13, 0.0], [0.15, -0.03], [0.0, -0.03]] : [[0.098, 0.06], [0.12, 0.0], [0.155, -0.1], [0.165, -0.14], [0.0, -0.14]], 18), { s: [1, 1, 0.82], c: outfit === 1 ? acc : shade(jacket, 0.85) });
  BB.add('fig', GEO.lathe([[0.042, 0.232], [0.074, 0.222], [0.066, 0.244], [0.04, 0.256]], 14), { s: [1, 1, 0.85], c: shirt });
  BB.cyl('fig', 0.03, 0.034, 0.07, [0, 0.27, 0], { c: skin, seg: 10 });
  if (outfit === 1 || r() > 0.5) { for (const sx of [-1, 1]) BB.sph('fig', 0.03, [sx * 0.03, 0.212, 0.078], { s: [1.1, 0.7, 0.5], c: acc, ws: 8, hs: 6 }); BB.sph('fig', 0.016, [0, 0.212, 0.084], { c: shade(acc, 0.7), ws: 8, hs: 6 }); }
  else BB.box('fig', 0.026, 0.11, 0.01, [0, 0.16, 0.082], { c: acc, rx: -0.12 });
  if (outfit === 0) for (let i = 0; i < 2; i++) BB.sph('fig', 0.009, [0.03, 0.13 - i * 0.05, 0.083], { c: '#d9b26a', ws: 6, hs: 5 });
  // 手腳
  const limb = (Bx, a, b, r1, r2, c) => { Bx.rod('fig', a, b, r1, r2, { c, seg: 8 }); Bx.sph('fig', r2 * 1.02, b, { c, ws: 8, hs: 6 }); };
  const arms = [], legs = [];
  if (sit) {
    for (const sx of [-1, 1]) {
      limb(BB, [sx * 0.112, 0.215, 0], [sx * 0.15, 0.1, 0.09], 0.034, 0.03, jacket);
      limb(BB, [sx * 0.15, 0.1, 0.09], [sx * 0.09, 0.17, 0.25], 0.03, 0.027, jacket);
      BB.sph('fig', 0.03, [sx * 0.085, 0.17, 0.275], { c: skin, ws: 8, hs: 6 });
      limb(BB, [sx * 0.055, 0.02, 0], [sx * 0.06, 0.03, 0.2], 0.05, 0.045, legC);
      limb(BB, [sx * 0.06, 0.03, 0.2], [sx * 0.06, -(o.shin || 0.26), 0.22], 0.042, 0.035, legC);
      BB.rbox('fig', 0.06, 0.04, 0.1, 0.015, [sx * 0.06, -(o.shin || 0.26) - 0.01, 0.24], { c: shoe });
    }
  } else if (!walk) {
    for (const sx of [-1, 1]) {
      limb(BB, [sx * 0.112, 0.21, 0], [sx * 0.135, 0.1, 0.0], 0.034, 0.03, jacket);
      limb(BB, [sx * 0.135, 0.1, 0.0], [sx * 0.13, 0.0, 0.03], 0.03, 0.027, jacket);
      BB.sph('fig', 0.03, [sx * 0.13, -0.025, 0.035], { c: skin, ws: 8, hs: 6 });
      limb(BB, [sx * 0.055, 0.0, 0], [sx * 0.058, -0.2, 0.0], 0.05, 0.043, legC);
      limb(BB, [sx * 0.058, -0.2, 0.0], [sx * 0.058, -0.36, 0.0], 0.043, 0.035, legC);
      BB.rbox('fig', 0.065, 0.045, 0.11, 0.016, [sx * 0.058, -0.375, 0.02], { c: shoe });
    }
  }
  const bodyMesh = mkMesh(BB);
  if (walk) {
    for (const sx of [-1, 1]) {
      const A = new T.Group(); A.position.set(sx * 0.112, 0.21, 0); body.add(A);
      const AB = batch(); limb(AB, [0, 0, 0], [sx * 0.02, -0.11, 0], 0.034, 0.03, jacket); limb(AB, [sx * 0.02, -0.11, 0], [sx * 0.018, -0.21, 0.02], 0.03, 0.027, jacket); AB.sph('fig', 0.03, [sx * 0.018, -0.235, 0.025], { c: skin, ws: 8, hs: 6 });
      const am = mkMesh(AB); if (am) A.add(am); arms.push(A);
      const L = new T.Group(); L.position.set(sx * 0.055, 0.0, 0); body.add(L);
      const LB = batch(); limb(LB, [0, 0, 0], [sx * 0.003, -0.2, 0.0], 0.05, 0.043, legC); limb(LB, [sx * 0.003, -0.2, 0.0], [sx * 0.003, -0.36, 0.0], 0.043, 0.035, legC); LB.rbox('fig', 0.065, 0.045, 0.11, 0.016, [sx * 0.003, -0.375, 0.02], { c: shoe });
      const lm = mkMesh(LB); if (lm) L.add(lm); legs.push(L);
    }
  }
  // ── 頭 ──
  const head = new T.Group(); head.position.set(0, 0.268, 0); body.add(head);
  const HB = batch(), HC = 0.13;   // 頭心在頸頂上方 0.13
  const sg = new T.SphereGeometry(R, 22, 16), sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) { const p = headShape(sp.getX(i), sp.getY(i), sp.getZ(i), R); sp.setXYZ(i, p[0], p[1], p[2]); }
  sg.computeVertexNormals();
  HB.add('fig', sg, { p: [0, HC, 0], c: skin });
  for (const sx of [-1, 1]) HB.sph('fig', 0.03, [sx * 0.135, HC - 0.01, 0], { s: [0.45, 0.75, 0.6], c: skin, ws: 8, hs: 6 });
  const hl = mix(hair, '#ffffff', 0.42), hd = shade(hair, 0.82);
  HB.add('fig', new T.SphereGeometry(R * 1.08, 22, 10, 0, TAU, 0, 1.3), { p: [0, HC, 0], rx: -0.36, c: hair });
  HB.add('fig', new T.TorusGeometry(R * 1.08 * Math.sin(0.72), 0.0065, 5, 30), { p: [0, HC + R * 1.08 * Math.cos(0.72) * Math.cos(0.36) - 0.004, -0.035], rx: PI / 2 - 0.36, c: hl });
  const backLen = style === 4 ? 0.85 : style === 0 ? 1.35 : 1.25;
  HB.add('fig', new T.SphereGeometry(R * 1.1, 20, 10, PI - 0.3, PI + 0.6, 1.0, backLen), { p: [0, HC, -0.004], s: style === 0 ? [1.08, 1, 1.05] : 1, c: hd });
  // 瀏海
  const nb = style === 4 ? 5 : 7, bias = style === 5 ? 0.35 : 0;
  for (let i = 0; i < nb; i++) {
    const a = -0.78 + 1.56 * i / (nb - 1) + bias * 0.2, yc = HC + 0.088, rr = Math.sqrt((R * 1.06) ** 2 - 0.088 ** 2);
    HB.sph('fig', 1, [Math.sin(a) * rr, yc, Math.cos(a) * rr], { s: [0.048, 0.078 + (i % 2) * 0.012, 0.03], ry: a, rx: -0.5, rz: -a * 0.32 - bias * 0.5 + (r() - 0.5) * 0.12, order: 'YXZ', c: i % 2 ? hair : hd, ws: 8, hs: 6 });
  }
  for (const sx of [-1, 1]) { if (style === 4 && sx > 0) continue; HB.sph('fig', 1, [sx * 0.142, HC - 0.04, 0.05], { s: [0.034, style === 5 && sx < 0 ? 0.2 : 0.14, 0.03], rz: sx * 0.12, c: hair, ws: 8, hs: 6 }); }
  if (style === 1) HB.add('fig', new T.CapsuleGeometry(0.1, 0.24, 4, 10), { p: [0, HC - 0.2, -0.085], s: [1.45, 1, 0.5], c: hd });
  if (style === 2) for (const sx of [-1, 1]) { HB.sph('fig', 1, [sx * 0.17, HC - 0.1, -0.05], { s: [0.06, 0.2, 0.06], rz: sx * 0.22, c: hair, ws: 10, hs: 8 }); HB.sph('fig', 0.024, [sx * 0.15, HC + 0.08, -0.04], { c: acc, ws: 8, hs: 6 }); }
  if (style === 3) { HB.sph('fig', 1, [0, HC - 0.06, -0.19], { s: [0.065, 0.19, 0.06], rx: 0.35, c: hair, ws: 10, hs: 8 }); HB.sph('fig', 0.022, [0, HC + 0.07, -0.16], { c: acc, ws: 8, hs: 6 }); }
  if (style === 4) for (let i = 0; i < 5; i++) { const a = PI + (i - 2) * 0.5; HB.add('fig', new T.ConeGeometry(0.035, 0.09, 6), { p: [Math.sin(a) * 0.12, HC + 0.06 + (i % 2) * 0.03, Math.cos(a) * 0.12], rx: Math.cos(a) * 1.1, rz: -Math.sin(a) * 1.1, c: hair }); }
  if (r() < 0.35 || o.ahoge) HB.add('fig', new T.TubeGeometry(new T.CatmullRomCurve3([V3(0, HC + 0.155, 0.01), V3(0.012, HC + 0.205, 0.03), V3(0.03, HC + 0.222, 0.06), V3(0.042, HC + 0.205, 0.08)]), 10, 0.007, 5), { c: hair });
  const hat = o.hat || (r() < 0.22 ? 'bow' : null);
  if (hat === 'bow' && style !== 2) { for (const sx of [-1, 1]) HB.sph('fig', 1, [0.07 + sx * 0.035, HC + 0.135, -0.04], { s: [0.04, 0.026, 0.018], rz: sx * 0.4, c: acc, ws: 8, hs: 6 }); HB.sph('fig', 0.014, [0.07, HC + 0.135, -0.04], { c: shade(acc, 0.7), ws: 6, hs: 5 }); }
  if (hat === 'detective') {
    HB.add('fig', new T.SphereGeometry(R * 1.13, 20, 8, 0, TAU, 0, 1.15), { p: [0, HC + 0.01, 0], rx: -0.25, c: '#6b4a32' });
    HB.cyl('fig', R * 1.28, R * 1.32, 0.012, [0, HC + 0.055, 0.0], { rx: -0.25, c: '#5a3d29', seg: 24 });
    HB.add('fig', new T.TorusGeometry(R * 0.98, 0.012, 5, 24), { p: [0, HC + 0.075, -0.004], rx: PI / 2 - 0.25, c: acc });
  }
  const headMesh = mkMesh(HB);
  const merged = bodyMesh && headMesh && kit.bone !== false ? boneMerge(bodyMesh, headMesh, head, kit.body) : null;
  const boneU = merged ? merged.userData.boneU : null;
  if (merged) body.add(merged); else { if (bodyMesh) body.add(bodyMesh); if (headMesh) head.add(headMesh); }
  // 臉（四格貼圖，換 offset 切表情）
  const fc = cv(768, 144), fx = fc.getContext('2d');
  drawFace(fx, eye, { brow: shade(hair, 0.8) }, !!o.glasses || (h >>> 15) % 7 === 0);
  const faceTex = texOf(fc); faceTex.repeat.set(0.25, 1); faceTex.wrapS = T.ClampToEdgeWrapping;
  const fg = new T.SphereGeometry(R * 1.012, 18, 12, PI / 2 - 0.95, 1.9, 0.95, 1.25), fp = fg.attributes.position;
  for (let i = 0; i < fp.count; i++) { const p = headShape(fp.getX(i), fp.getY(i), fp.getZ(i), R * 1.012); fp.setXYZ(i, p[0], p[1], p[2]); }
  fg.computeVertexNormals();
  const face = new T.Mesh(fg, kit.face(faceTex)); face.position.y = HC; face.renderOrder = 2; head.add(face);
  // 胸前的頭像徽章（avatar 是圖片時）
  if (o.badge) {
    const bt = W3D.assets.avatar(o.badge, name, { size: 128 });
    const bm = new T.Mesh(new T.CircleGeometry(0.034, 20), new T.MeshStandardMaterial({ map: bt, roughness: 0.5, emissive: new T.Color('#ffffff'), emissiveMap: bt, emissiveIntensity: 0.25 }));
    bm.position.set(-0.05, 0.17, 0.083); bm.rotation.x = -0.15; body.add(bm);
    const rim = new T.Mesh(new T.TorusGeometry(0.035, 0.005, 5, 20), MAT.gold({})); rim.position.copy(bm.position); rim.rotation.x = -0.15; body.add(rim);
  }
  // 說話時的光暈
  const halo = (kit.halo || FX.halo)(acc, 0.85, 0); halo.position.set(0, hipY + 0.42, -0.12); halo.userData.noPick = true; g.add(halo);

  // ── 動作 ──
  const st = { t: r() * 10, blinkAt: 1 + r() * 3, blinkT: 0, speak: false, mouth: 0, look: null, ly: 0, lp: 0, walk: 0, phase: 0, nod: 0, dim: 0, bob: 0 };
  const tmp = V3(), wq = new T.Quaternion();
  g.head = head; g.body = body; g.faceTex = faceTex; g.accent = accent; g.R = R; g.halo = halo;
  g.faceMesh = face; g.faceGeo = fg; g.faceCanvas = fc; g.HC = HC; g.faceFrame = 0; g.headHidden = false;
  // 第一人稱時把自己的頭藏起來（頭已經併進身體的 mesh，用矩陣把它縮成一點）
  g.setHeadHidden = (b) => { g.headHidden = !!b; if (boneU) boneU.uHeadM.value = b ? ZERO_M : head.matrix; else if (headMesh) headMesh.visible = !b; face.visible = !b && !g.faceMerged; return g; };
  g.headWorld = (out) => head.localToWorld((out || V3()).set(0, HC, 0));
  g.setSpeak = (b) => { st.speak = !!b; return g; };
  g.setWalk = (v) => { st.walk = clamp(v || 0, 0, 1); return g; };
  g.look = (p) => { if (!p) st.look = null; else st.look = (st.look || V3()).copy(p); return g; };
  g.nod = () => { st.nod = 1; return g; };
  g.setDim = (k) => { st.dim = k; return g; };
  g.update = (dt) => {
    st.t += dt; const t = st.t, red = W3D.reduced;
    // 眨眼
    st.blinkAt -= dt; if (st.blinkAt <= 0) { st.blinkT = 0.13; st.blinkAt = 2 + r() * 3.5; }
    if (st.blinkT > 0) st.blinkT -= dt;
    // 嘴
    let mo = 0; if (st.speak) { const s = Math.sin(t * 13.5) + Math.sin(t * 7.7 + 1.3) * 0.6 + (n1(t * 5) - 0.5); mo = s > 0.1 ? 1 : 0; }
    const frame = (st.blinkT > 0 ? 2 : 0) + mo;
    faceTex.offset.x = frame * 0.25; g.faceFrame = frame;
    // 看向某處（只轉頭）
    let ty = 0, tp = 0;
    if (st.look) { tmp.copy(st.look); head.parent.worldToLocal(tmp); tmp.sub(head.position); tmp.y -= HC; ty = clamp(Math.atan2(tmp.x, tmp.z), -0.95, 0.95); tp = clamp(-Math.atan2(tmp.y, Math.hypot(tmp.x, tmp.z)), -0.35, 0.4); }
    const k = smoothK(red ? 20 : 5, dt); st.ly += (ty - st.ly) * k; st.lp += (tp - st.lp) * k;
    st.nod = Math.max(0, st.nod - dt * 1.4); const nodA = st.nod > 0 ? Math.sin((1 - st.nod) * TAU * 1.5) * 0.18 * st.nod : 0;
    const sway = red ? 0 : 1, sp = st.speak ? 1 : 0;
    head.rotation.set(st.lp + nodA + sway * sp * Math.sin(t * 6.1) * 0.035 + sway * Math.sin(t * 0.7) * 0.015, st.ly + sway * Math.sin(t * 0.43) * 0.04 * (1 - sp) + sway * sp * Math.sin(t * 1.7) * 0.08, sway * Math.sin(t * 0.9) * 0.03 * (sp + 0.5), 'YXZ');
    const br = red ? 0 : Math.sin(t * 1.6);
    body.scale.set(1 + br * 0.008, 1 + br * 0.006, 1 + br * 0.012);
    body.rotation.x = (sit ? 0.04 : 0) + sp * 0.05 + sway * sp * Math.sin(t * 2.3) * 0.02;
    // 走路
    if (walk) {
      st.phase += dt * (6 + st.walk * 5) * st.walk; const sw = Math.sin(st.phase) * 0.62 * st.walk;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw; arms[0].rotation.x = -sw * 0.8; arms[1].rotation.x = sw * 0.8;
      arms[0].rotation.z = -0.08; arms[1].rotation.z = 0.08;
      body.position.y = hipY + Math.abs(Math.cos(st.phase)) * 0.018 * st.walk;
    }
    // 光暈
    const hk = smoothK(4, dt); halo.material.opacity += ((st.speak ? 0.34 : 0) - halo.material.opacity) * hk; halo.visible = halo.material.opacity > 0.01;
  };
  g.userData.dispose = () => { faceTex.dispose(); };
  return g;
}

/* ───────────────────────── VRM 形象（失敗就退回內建人物） ───────────────────────── */
let vrmLibP = null;
const isVRM = (u) => typeof u === 'string' && (/\.vrm(\?|#|$)/i.test(u) || /^(vrm|avatar):/i.test(u));
const isImg = (u) => typeof u === 'string' && (/^data:image\//i.test(u) || /\.(png|jpe?g|webp|gif|svg|avif)(\?|#|$)/i.test(u));
async function loadVRM(url) {
  if (!vrmLibP) vrmLibP = import(new URL('../vendor/three-vrm/three-vrm.bundle.min.js', import.meta.url).href).catch((e) => { vrmLibP = null; throw e; });
  const L = await vrmLibP, loader = new L.GLTFLoader();
  loader.register((p) => new L.VRMLoaderPlugin(p));
  let gltf; const m = /^(?:vrm|avatar):(.+)$/i.exec(url);
  if (m) {
    const A = window.YWAvatars; if (!A || !A.data) throw new Error('沒有載入 avatar-store.js');
    const d = await A.data(m[1]); if (!d || !d.buf) throw new Error('找不到這個 VRM 形象');
    gltf = await loader.parseAsync(d.buf, '');
  } else gltf = await loader.loadAsync(url);
  const vrm = gltf.userData && gltf.userData.vrm; if (!vrm) throw new Error('檔案裡讀不到 VRM 設定');
  try { L.VRMUtils.removeUnnecessaryVertices(gltf.scene); } catch (e) { /* 舊模型可能不行 */ }
  try { (L.VRMUtils.combineSkeletons || L.VRMUtils.removeUnnecessaryJoints)(gltf.scene); } catch (e) { /* 同上 */ }
  try { L.VRMUtils.rotateVRM0(vrm); } catch (e) { /* 略過 */ }
  vrm.scene.traverse((o) => { o.frustumCulled = false; if (o.isMesh) { o.castShadow = true; } });
  return vrm;
}
/* 把 VRM 套進人物：成功就把內建的身體藏起來（名牌、光暈照舊）。pose：'sit'|'stand'；height＝站姿身高（公尺，對應人物的 scale 前高度 1.0） */
function attachVRM(fig, url, pose, onDone) {
  let alive = true;
  loadVRM(url).then((vrm) => {
    if (!alive || !fig.parent) { try { W3D.disposeTree(vrm.scene); } catch (e) { /* 略過 */ } return; }
    const H = vrm.humanoid, bone = (n) => { try { return H.getNormalizedBoneNode(n); } catch (e) { return null; } };
    const b = { lUA: bone('leftUpperArm'), rUA: bone('rightUpperArm'), lLA: bone('leftLowerArm'), rLA: bone('rightLowerArm'), lUL: bone('leftUpperLeg'), rUL: bone('rightUpperLeg'), lLL: bone('leftLowerLeg'), rLL: bone('rightLowerLeg'), head: bone('head'), hips: bone('hips') };
    if (b.lUA) b.lUA.rotation.z = -1.2; if (b.rUA) b.rUA.rotation.z = 1.2;
    if (pose === 'sit') { if (b.lUL) b.lUL.rotation.x = -1.45; if (b.rUL) b.rUL.rotation.x = -1.45; if (b.lLL) b.lLL.rotation.x = 1.45; if (b.rLL) b.rLL.rotation.x = 1.45; if (b.lUA) { b.lUA.rotation.z = -1.0; b.lUA.rotation.y = 0.5; } if (b.rUA) { b.rUA.rotation.z = 1.0; b.rUA.rotation.y = -0.5; } }
    vrm.update(0);
    const box = new T.Box3().setFromObject(vrm.scene), hipW = V3(); if (b.hips) b.hips.getWorldPosition(hipW);
    const tall = Math.max(0.3, box.max.y - box.min.y), k = (pose === 'sit' ? 0.82 : 0.98) / tall;
    const holder = new T.Group(); holder.scale.setScalar(k); holder.add(vrm.scene);
    if (pose === 'sit') holder.position.y = -hipW.y * k + 0.02; else holder.position.y = -box.min.y * k;
    fig.body.visible = false; fig.add(holder); fig.vrm = vrm;
    const em = vrm.expressionManager, base = fig.update; let tt = 0;
    fig.update = (dt) => {
      base(dt); tt += dt;
      if (em) { try { em.setValue('aa', fig.faceTex.offset.x === 0.25 || fig.faceTex.offset.x === 0.75 ? 0.7 : 0); em.setValue('blink', fig.faceTex.offset.x >= 0.5 ? 1 : 0); } catch (e) { /* 略過 */ } }
      if (b.head) { b.head.rotation.y = fig.head.rotation.y * 0.7; b.head.rotation.x = fig.head.rotation.x * 0.7; }
      try { vrm.update(dt); } catch (e) { /* 略過 */ }
    };
    if (onDone) onDone(true);
  }).catch((e) => { warn('VRM 載入失敗，改用內建人物：' + ((e && e.message) || e)); if (onDone) onDone(false); });
  return () => { alive = false; };
}
// 依 url 決定：VRM → 試著載入；圖片 → 胸前徽章
function makeFigure(o, kit, onVRM) {
  const url = o.url || o.avatar || '';
  const fig = chibi(Object.assign({}, o, { badge: isImg(url) ? url : null }), kit);
  if (isVRM(url) || (url && !isImg(url) && /\.(glb|gltf)(\?|#|$)/i.test(url))) fig.cancelVRM = attachVRM(fig, url, o.pose, onVRM);
  return fig;
}

/* ───────────────────────── 畫面層（貼在鏡頭前的幾片：褪色、暗角、雜訊、閃白、暗場、時鐘）—— 全部畫在 canvas 裡 ───────────────────────── */
function screenLayer(stage) {
  const cam = stage.camera; if (!cam.parent) stage.scene.add(cam);
  const D = 0.1, root = new T.Group(); root.name = 'mys:screen'; root.position.z = -D; cam.add(root);
  const mb = (o) => new T.MeshBasicMaterial(Object.assign({ transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }, o));
  let order = 0;
  const plane = (mat, parent) => { const m = new T.Mesh(new T.PlaneGeometry(1, 1), mat); m.renderOrder = 9000 + (order++); m.frustumCulled = false; m.userData.noPick = true; m.visible = false; (parent || root).add(m); return m; };
  const vig = ctex('vignette', 256, 256, (x, W, H) => { const g = x.createRadialGradient(W / 2, H / 2, W * 0.16, W / 2, H / 2, W * 0.72); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.3)'); g.addColorStop(1, 'rgba(255,255,255,1)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }, { repeat: false });
  const grain = texOf(grainCanvas(128, 11), { repeat: true }); grain.repeat.set(5, 5);
  const stripes = texOf((() => { const c = cv(64, 64), x = c.getContext('2d'), r = rng(19); for (let j = 0; j < 64; j++) { const v = r(); x.fillStyle = v > 0.66 ? 'rgba(255,40,90,.9)' : v > 0.33 ? 'rgba(40,255,230,.9)' : 'rgba(255,255,255,.8)'; x.fillRect(0, j, 64, r() > 0.5 ? 1 : 2); } return c; })(), { repeat: true });
  // 全螢幕的幾層（褪色、柔光、紅、暗角、雜訊／閃白、暗場）各合成一片：照原本的先後順序在 shader 裡一層一層疊，畫面一樣、只要 1～2 次繪製
  // m：0 單色、1 暗角貼圖當遮罩、2 雜訊貼圖
  const grainOff = new T.Vector2();
  const comp = (layers) => {
    const n = layers.length, body = layers.map((l, i) => {
      const a = l.m === 1 ? 'uA[' + i + '] * vg' : l.m === 2 ? 'uA[' + i + '] * gr.a' : 'uA[' + i + ']', rgb = l.m === 2 ? 'uC[' + i + '] * gr.rgb' : 'uC[' + i + ']';
      return '  { float a = ' + a + '; vec3 c = linearToOutputTexel( vec4( ' + rgb + ', 1.0 ) ).rgb; acc = vec4( c * a + acc.rgb * ( 1.0 - a ), a + acc.a * ( 1.0 - a ) ); }';
    }).join('\n');
    const mat = new T.ShaderMaterial({
      uniforms: { tVig: { value: vig }, tGrain: { value: grain }, uOff: { value: grainOff }, uC: { value: layers.map((l) => new T.Color(l.c)) }, uA: { value: layers.map(() => 0) } },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'uniform sampler2D tVig; uniform sampler2D tGrain; uniform vec2 uOff; uniform vec3 uC[' + n + ']; uniform float uA[' + n + ']; varying vec2 vUv;\nvoid main() {\n  float vg = texture2D( tVig, vUv ).a; vec4 gr = texture2D( tGrain, vUv * 5.0 + uOff );\n  vec4 acc = vec4( 0.0 );\n' + body + '\n  gl_FragColor = acc;\n}',
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, premultipliedAlpha: true   // 一般混合＋預乘：ONE, ONE_MINUS_SRC_ALPHA，等於一層一層疊上去
    });
    const m = plane(mat); m.userData.mysNoCut = true; m.userData.idx = {}; layers.forEach((l, i) => { m.userData.idx[l.k] = i; }); return m;
  };
  const under = comp([{ k: 'tint', c: '#c8b38c' }, { k: 'soft', c: '#f6ecd9', m: 1 }, { k: 'red', c: '#5a0610' }, { k: 'dark', c: '#000000', m: 1 }, { k: 'grain', c: '#ffffff', m: 2 }]);
  const L = { comps: [under], bands: [], text: null, clock: null };
  // 雜訊條（meta）：五條併成一個 mesh；L.bands 是五個代理物件（visible／position／scale／material.opacity），每格把看得到的寫進頂點
  const bandGeo = new T.BufferGeometry(), bandPos = new Float32Array(60), bandUv = new Float32Array(40), bandIdx = [];
  for (let i = 0; i < 5; i++) { bandUv.set([0, 1, 1, 1, 0, 0, 1, 0], i * 8); bandIdx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 2, i * 4 + 3, i * 4 + 1); }
  bandGeo.setAttribute('position', new T.BufferAttribute(bandPos, 3)); bandGeo.setAttribute('uv', new T.BufferAttribute(bandUv, 2)); bandGeo.setIndex(bandIdx);
  const bandMesh = new T.Mesh(bandGeo, mb({ map: stripes, blending: T.AdditiveBlending })); bandMesh.renderOrder = 9000 + (order++); bandMesh.frustumCulled = false; bandMesh.userData.noPick = true; bandMesh.visible = false; root.add(bandMesh);
  for (let i = 0; i < 5; i++) L.bands.push({ visible: false, position: new T.Vector3(), scale: new T.Vector3(1, 1, 1), material: { opacity: 0 } });
  // 異常文字（meta）：一張會換字的貼圖
  const tc = cv(1024, 192), tx = tc.getContext('2d'), tt = texOf(tc, { mip: false });
  L.text = plane(mb({ map: tt }));
  L.setText = (s) => {
    tx.clearRect(0, 0, 1024, 192); const p = fitText(tx, s, 960, 84, 700, SANS); tx.textAlign = 'center'; tx.textBaseline = 'middle';
    tx.fillStyle = 'rgba(255,30,80,.85)'; tx.fillText(s, 512 - 5, 98); tx.fillStyle = 'rgba(30,255,230,.85)'; tx.fillText(s, 512 + 5, 94); tx.fillStyle = '#ffffff'; tx.fillText(s, 512, 96);
    tx.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) tx.fillRect(0, 20 + i * 18, 1024, 4); tx.globalCompositeOperation = 'source-over';
    tt.needsUpdate = true; L.text.userData.aspect = 1024 / 192; L.text.userData.px = p;
  };
  // 時鐘（loop）
  const clk = new T.Group(); clk.visible = false; root.add(clk); L.clock = clk;
  const face = ctex('clockface', 512, 512, (x, W) => {
    const c = W / 2; x.clearRect(0, 0, W, W);
    const g = x.createRadialGradient(c, c, c * 0.2, c, c, c); g.addColorStop(0, 'rgba(255,236,200,.08)'); g.addColorStop(0.85, 'rgba(255,220,160,.22)'); g.addColorStop(1, 'rgba(255,220,160,0)'); x.fillStyle = g; x.fillRect(0, 0, W, W);
    x.strokeStyle = 'rgba(255,214,150,.95)'; x.lineWidth = 6; x.beginPath(); x.arc(c, c, c * 0.86, 0, TAU); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(c, c, c * 0.8, 0, TAU); x.stroke();
    const RN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    x.fillStyle = 'rgba(255,224,170,.95)'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 34px ' + SERIF;
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU - PI / 2; x.fillText(RN[i], c + Math.cos(a) * c * 0.66, c + Math.sin(a) * c * 0.66); }
    for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, l = i % 5 ? 0.03 : 0.06; x.lineWidth = i % 5 ? 2 : 4; x.beginPath(); x.moveTo(c + Math.cos(a) * c * 0.8, c + Math.sin(a) * c * 0.8); x.lineTo(c + Math.cos(a) * c * (0.8 - l), c + Math.sin(a) * c * (0.8 - l)); x.stroke(); }
  }, { repeat: false });
  const addM = (m) => { m.renderOrder = 9000 + (order++); m.frustumCulled = false; return m; };
  const cf = addM(new T.Mesh(new T.PlaneGeometry(1, 1), mb({ map: face, blending: T.AdditiveBlending, opacity: 1 }))); clk.add(cf);
  const hand = (len, w) => { const g = new T.PlaneGeometry(w, len); g.translate(0, len / 2 - 0.02, 0); const m = addM(new T.Mesh(g, mb({ color: '#ffd9a0', blending: T.AdditiveBlending, opacity: 1 }))); clk.add(m); return m; };
  const hH = hand(0.26, 0.022), hM = hand(0.38, 0.014);
  L.hands = [hH, hM]; L.clockMats = [cf.material, hH.material, hM.material];
  L.comps.push(comp([{ k: 'flash', c: '#ffffff' }, { k: 'fade', c: '#000000' }]));
  const slot = {}; L.comps.forEach((m) => { Object.keys(m.userData.idx).forEach((k) => { slot[k] = { m, i: m.userData.idx[k] }; }); });
  let lastA = 0, lastF = 0;
  L.set = (name, v) => {
    const q = slot[name]; if (!q) return; const a = q.m.material.uniforms.uA.value; a[q.i] = v > 0.003 ? v : 0;
    q.m.visible = a.some((x) => x > 0);
  };
  L.get = (name) => { const q = slot[name]; return q ? q.m.material.uniforms.uA.value[q.i] : 0; };
  L.update = (dt, t) => {
    if (cam.aspect !== lastA || cam.fov !== lastF) {
      lastA = cam.aspect; lastF = cam.fov;
      const h = 2 * D * Math.tan(cam.fov * PI / 360) * 1.04, w = h * cam.aspect;
      L.comps.forEach((m) => m.scale.set(w, h, 1));
      L.bands.forEach((b) => b.scale.set(w, h * 0.04, 1));
      L.text.scale.set(Math.min(w * 0.86, h * 0.2 * (L.text.userData.aspect || 5.3)), Math.min(w * 0.86, h * 0.2 * (L.text.userData.aspect || 5.3)) / (L.text.userData.aspect || 5.3), 1);
      clk.scale.setScalar(h * 0.62);
      L.w = w; L.h = h;
    }
    if (L.get('grain') > 0) grainOff.set(Math.random(), Math.random());
    let bo = 0;
    L.bands.forEach((b, i) => {
      if (!b.visible) { bandPos.fill(0, i * 12, i * 12 + 12); return; }
      const hw = b.scale.x / 2, hh = b.scale.y / 2, x = b.position.x, y = b.position.y; bo = Math.max(bo, b.material.opacity);
      bandPos.set([x - hw, y + hh, 0, x + hw, y + hh, 0, x - hw, y - hh, 0, x + hw, y - hh, 0], i * 12);
    });
    bandMesh.visible = bo > 0.003; if (bandMesh.visible) { bandMesh.material.opacity = bo; bandGeo.attributes.position.needsUpdate = true; }
  };
  return L;
}

/* ───────────────────────── 聲音（Web Audio 現場合成；第一次點畫面才建立） ───────────────────────── */
function audioKit(enabled) {
  let ctx = null, out = null, drone = null, alive = true;
  const K = {
    get on() { return !!(enabled && alive && ctx && ctx.state === 'running'); },
    wake() {
      if (!enabled || !alive) return;
      if (!ctx) { ctx = W3D.audio.context(); if (!ctx) return; out = ctx.createGain(); out.gain.value = 0.55; out.connect(ctx.destination); }
      W3D.audio.resume();
    },
    tone(f, dur, o) {
      if (!K.on) return; o = o || {}; const t0 = ctx.currentTime + (o.at || 0), osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t0); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.gain || 0.2, t0 + (o.atk || 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(o.dest || out); osc.start(t0); osc.stop(t0 + dur + 0.05);
    },
    noise(dur, o) {
      if (!K.on) return; o = o || {}; const t0 = ctx.currentTime + (o.at || 0), n = Math.max(1, Math.floor(ctx.sampleRate * dur)), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf; const f = ctx.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1; f.frequency.setValueAtTime(o.f0 || 800, t0); if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t0 + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.gain || 0.15, t0 + (o.atk || 0.02)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(out); src.start(t0); src.stop(t0 + dur + 0.05);
    },
    chime() { K.tone(659, 1.2, { gain: 0.12 }); K.tone(523, 1.6, { gain: 0.12, at: 0.45 }); },
    creak() { K.noise(0.7, { f0: 300, f1: 900, q: 12, gain: 0.06 }); },
    heart() { K.tone(52, 0.18, { gain: 0.35, to: 38 }); K.tone(48, 0.2, { gain: 0.28, to: 36, at: 0.24 }); },
    whoosh(rev) { K.noise(1.4, { f0: rev ? 3000 : 300, f1: rev ? 200 : 2800, q: 2, gain: 0.12, atk: rev ? 1.1 : 0.05 }); },
    bell() { K.tone(880, 2.2, { gain: 0.08 }); K.tone(1320, 1.6, { gain: 0.04 }); },
    stinger() { [233, 247, 349, 370].forEach((f) => K.tone(f, 1.1, { type: 'sawtooth', gain: 0.07, atk: 0.005 })); K.noise(0.6, { f0: 1200, q: 0.5, gain: 0.25, atk: 0.003 }); },
    glitch() { for (let i = 0; i < 5; i++) K.tone(200 + Math.random() * 1800, 0.06, { type: 'square', gain: 0.03, at: i * 0.07 }); },
    drone(level) {
      if (!K.on) return;
      if (!drone && level > 0) {
        const g = ctx.createGain(); g.gain.value = 0; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; f.connect(g); g.connect(out);
        const a = ctx.createOscillator(), b = ctx.createOscillator(); a.type = 'sawtooth'; b.type = 'sawtooth'; a.frequency.value = 55; b.frequency.value = 55.6; a.connect(f); b.connect(f); a.start(); b.start();
        drone = { g, a, b, f };
      }
      if (drone) drone.g.gain.setTargetAtTime([0, 0.025, 0.045, 0.07][level | 0] || 0, ctx.currentTime, 1.2);
    },
    dispose() {
      alive = false;
      if (drone) { try { drone.a.stop(); drone.b.stop(); drone.g.disconnect(); } catch (e) { /* 略過 */ } drone = null; }
      if (out) { try { out.disconnect(); } catch (e) { /* 略過 */ } out = null; }
    }
  };
  return K;
}

/* ───────────────────────── 鏡頭（環繞／眼睛兩種；拖曳、雙指、滾輪；限制在房間裡） ───────────────────────── */
function camCtl(stage) {
  const cam = stage.camera;
  const C = {
    mode: 'orbit', target: V3(), yaw: 0, pitch: 0.5, dist: 6, eye: V3(), lyaw: 0, lpitch: 0,
    lim: { pitch: [0.1, 1.45], dist: [2, 14], yaw: null, lpitch: [-0.7, 0.55], lyaw: null },
    bounds: null, rate: 6, distMul: 1, roll: 0, user: true,
    cur: { pos: V3(0, 3, 8), look: V3() }, goal: { pos: V3(), look: V3() }, shake: 0,
    computeGoal() {
      const g = C.goal;
      if (C.mode === 'orbit') {
        const d = C.dist * C.distMul, cp = Math.cos(C.pitch);
        g.look.copy(C.target); g.pos.set(C.target.x + Math.sin(C.yaw) * cp * d, C.target.y + Math.sin(C.pitch) * d, C.target.z + Math.cos(C.yaw) * cp * d);
      } else {
        const cp = Math.cos(C.lpitch);
        g.pos.copy(C.eye); g.look.set(C.eye.x - Math.sin(C.lyaw) * cp, C.eye.y + Math.sin(C.lpitch), C.eye.z - Math.cos(C.lyaw) * cp);
        if (C.distMul !== 1) { const back = (C.distMul - 1) * 2.5; g.pos.x += Math.sin(C.lyaw) * back; g.pos.z += Math.cos(C.lyaw) * back; g.pos.y += back * 0.35; }
      }
      if (C.bounds) { const b = C.bounds; g.pos.set(clamp(g.pos.x, b.min[0], b.max[0]), clamp(g.pos.y, b.min[1], b.max[1]), clamp(g.pos.z, b.min[2], b.max[2])); }
    },
    snap() { C.computeGoal(); C.cur.pos.copy(C.goal.pos); C.cur.look.copy(C.goal.look); C.apply(0); },
    apply(dt) {
      cam.position.copy(C.cur.pos);
      if (C.shake > 0 && !W3D.reduced) { C.shake = Math.max(0, C.shake - dt); const a = C.shake * 0.05; cam.position.x += Math.sin(stage.time * 83) * a; cam.position.y += Math.sin(stage.time * 101 + 1) * a; }
      cam.lookAt(C.cur.look);
      if (C.roll) cam.rotateZ(C.roll);
    },
    update(dt) {
      C.computeGoal();
      const k = smoothK(W3D.reduced ? C.rate * 2.5 : C.rate, dt);
      C.cur.pos.lerp(C.goal.pos, k); C.cur.look.lerp(C.goal.look, k);
      C.apply(dt);
    },
    clampAll() {
      const l = C.lim;
      C.pitch = clamp(C.pitch, l.pitch[0], l.pitch[1]); C.dist = clamp(C.dist, l.dist[0], l.dist[1]); C.lpitch = clamp(C.lpitch, l.lpitch[0], l.lpitch[1]);
      if (l.yaw) C.yaw = clamp(C.yaw, l.yaw[0], l.yaw[1]); if (l.lyaw) C.lyaw = clamp(C.lyaw, l.lyaw[0], l.lyaw[1]);
    },
    drag(dx, dy) {
      if (!C.user) return;
      const H = stage.el.clientHeight || 600;
      if (C.mode === 'orbit') { C.yaw -= dx / H * PI * 0.9; C.pitch += dy / H * PI * 0.55; }
      else { C.lyaw += dx / H * PI * 0.75; C.lpitch += dy / H * PI * 0.5; }
      C.clampAll();
    },
    zoom(f) { if (!C.user || C.mode !== 'orbit') return; C.dist *= f; C.clampAll(); }
  };
  stage.on('drag', (e) => { if (e.phase === 'move') C.drag(e.dx, e.dy); });
  stage.on('pinch', (e) => { if (e.phase === 'move' && e.scale > 0) C.zoom(1 / e.scale); });
  stage.on('wheel', (e) => C.zoom(Math.exp(clamp(e.delta, -240, 240) * 0.0012)));
  return C;
}

/* ═══════════════════════════════════════════ 大廳 ═══════════════════════════════════════════ */
const HALL = { x0: -12, x1: 12, z0: -10, z1: 11, H: 4.6 };
const ZONES = [
  { id: 'reception', name: '接待大廳', en: 'RECEPTION', c: [0, 2.4], r: 2.6, stand: [0, 4.5], sign: [0, 3.35, 2.4], sy: 0, hang: true },
  { id: 'shelf', name: '劇本陳列室', en: 'SCRIPT LIBRARY', c: [-9.6, -2.6], r: 2.5, stand: [-9.2, -2.6], sign: [-11.93, 3.25, -2.6], sy: PI / 2 },
  { id: 'cinema', name: '放映廳', en: 'SCREENING ROOM', c: [9.2, -2.6], r: 2.6, stand: [8.4, -2.6], sign: [11.93, 3.62, -2.6], sy: -PI / 2 },
  { id: 'dressing', name: '更衣室', en: 'DRESSING ROOM', c: [-9.8, 5.2], r: 2.2, stand: [-9.0, 5.2], sign: [-11.93, 3.25, 5.2], sy: PI / 2 },
  { id: 'booth', name: '推理包廂', en: 'MYSTERY BOOTHS', c: [0, -8.3], r: 2.4, stand: [0, -7.7], sign: [0, 3.05, -9.93], sy: 0 },
  { id: 'whisper', name: '私密談話室', en: 'WHISPER ROOM', c: [-8.6, -7.6], r: 2.3, stand: [-7.4, -6.4], sign: [-8.6, 3.25, -9.93], sy: 0 },
  { id: 'evidence', name: '證物收藏室', en: 'EVIDENCE VAULT', c: [8.6, -7.6], r: 2.3, stand: [8.5, -5.9], sign: [8.6, 3.25, -9.93], sy: 0 },
  { id: 'review', name: '復盤劇院', en: 'REPLAY THEATER', c: [9.6, 5.4], r: 2.3, stand: [8.4, 5.4], sign: [11.93, 3.35, 5.4], sy: -PI / 2 },
  { id: 'honor', name: '榮譽展覽館', en: 'HALL OF HONOR', c: [-7.0, 9.0], r: 2.1, stand: [-7.0, 8.2], sign: [-7.0, 3.25, 10.93], sy: PI },
  { id: 'studio', name: '創作者工作室', en: 'CREATOR STUDIO', c: [7.0, 9.0], r: 2.1, stand: [7.0, 8.2], sign: [7.0, 3.25, 10.93], sy: PI }
];
const ZMAP = {}; ZONES.forEach((z) => { ZMAP[z.id] = z; });

// 招牌圖集：12 格（10 個區域＋大招牌兩格），每格 512×160
function signAtlas() {
  return ctex('signs', 1024, 1024, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    const cell = (i, zh, en) => {
      const cx = (i % 2) * 512, cy = Math.floor(i / 2) * 160;
      x.save(); x.translate(cx, cy);
      const g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#5a1222'); g.addColorStop(1, '#2a0710'); x.fillStyle = g; x.fillRect(4, 4, 504, 152);
      x.strokeStyle = '#d9b26a'; x.lineWidth = 4; x.strokeRect(12, 12, 488, 136); x.lineWidth = 1.5; x.strokeRect(20, 20, 472, 120);
      for (const [a, b] of [[12, 12], [500, 12], [12, 148], [500, 148]]) { x.fillStyle = '#d9b26a'; x.beginPath(); x.arc(a, b, 6, 0, TAU); x.fill(); }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      fitText(x, zh, 440, 62, 700, SERIF); x.fillStyle = '#f3d79a'; x.shadowColor = 'rgba(255,200,120,.6)'; x.shadowBlur = 10; x.fillText(zh, 256, 68); x.shadowBlur = 0;
      x.font = '500 19px ' + SANS; x.fillStyle = 'rgba(232,206,150,.85)'; x.fillText(en.split('').join(String.fromCharCode(8202)), 256, 120);
      x.restore();
    };
    ZONES.forEach((z, i) => cell(i, z.name, z.en));
    cell(10, '迷霧劇場', 'MYSTERY THEATER · EST. 1931'); cell(11, '大門', 'GRAND ENTRANCE');
  }, { repeat: false });
}
function coverAtlas() {
  const T6 = [['雪夜山莊', '#e8eef7', '#24344f'], ['白兔失蹤事件', '#f7d7e2', '#4a1d38'], ['永夜列車', '#f3d79a', '#141a30'], ['新霓之城', '#7ff3ff', '#1a0f2e'], ['病院十三號', '#cfe8d8', '#1b2f26'], ['公館之謎', '#f0d28a', '#3a0f18'], ['放學後的密室', '#ffe1c0', '#3a2a40'], ['第七位客人', '#e9e2ff', '#20123a']];
  return ctex('covers', 1024, 512, (x) => {
    T6.forEach((c, i) => {
      const ox = (i % 4) * 256, oy = Math.floor(i / 4) * 256;
      x.save(); x.translate(ox, oy);
      const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, c[2]); g.addColorStop(1, shade(c[2], 0.45)); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
      x.strokeStyle = c[1]; x.globalAlpha = 0.8; x.lineWidth = 3; x.strokeRect(14, 14, 228, 228); x.globalAlpha = 1;
      x.fillStyle = c[1]; x.globalAlpha = 0.3; x.beginPath(); x.arc(128, 104, 54, 0, TAU); x.fill(); x.globalAlpha = 1;
      x.fillStyle = shade(c[2], 0.3); x.beginPath(); x.ellipse(128, 120, 22, 40, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(128, 70, 18, 0, TAU); x.fill();
      x.textAlign = 'center'; x.textBaseline = 'middle'; fitText(x, c[0], 210, 34, 700, SERIF); x.fillStyle = c[1]; x.shadowColor = c[1]; x.shadowBlur = 12; x.fillText(c[0], 128, 196); x.shadowBlur = 0;
      x.font = '500 12px ' + SANS; x.fillText('MYSTERY  SCRIPT  No.' + (i + 1), 128, 226);
      x.restore();
    });
  }, { repeat: false });
}

function hall(el, opts) {
  opts = opts || {};
  const onZone = opts.onZone || noop, onReady = opts.onReady || noop, av = opts.avatar || {};
  if (!W3D.supported) return stub('hall', el);
  // 軟體繪圖等靜態模型備妥才編譯，避免先暖機半套場景，第一幀再同步補編。
  const stage = W3D.stage(el, { autoStart: !W3D.gpu.soft, fov: 46, near: 0.05, far: 90, bg: '#0c0507', env: 'warm-room', envOptions: { intensity: 0.55 }, controls: false, exposure: 1.06 });
  stage.scene.environmentIntensity = 0.55;
  stage.fog('#120609', 0.018);
  // 精緻場景（Blender 烘焙）：先開始下載，房子的靜態幾何等下載結果再決定要用哪一套
  const wantDetail = opts.detail !== false && !(typeof window !== 'undefined' && window.__mys3dNoDetail);
  const veil = wantDetail ? loadVeil(el, '迷霧劇場', '#0c0507') : null;
  const detP = detailLoad('hall', { off: !wantDetail, timeout: DETAIL.timeout, onProgress: veil ? veil.set : null });
  let detail = null;
  const scene = stage.scene, pal = palette({
    wall: () => { const m = new T.MeshStandardMaterial({ map: TX.damask('#4a0f1c', '#5d1726', 'rgba(217,178,106,.18)'), roughness: 0.86 }); return m; },
    floor: () => new T.MeshStandardMaterial({ map: TX.parquet('#5c3420'), roughness: 0.45, metalness: 0, envMapIntensity: 0.9 }),
    ceil: () => new T.MeshStandardMaterial({ color: '#1e0c10', roughness: 0.95 }),
    rug: () => new T.MeshStandardMaterial({ map: TX.rug('#5a0f1e', '#d9b26a', '#2a070f'), roughness: 0.95 }),
    runner: () => new T.MeshStandardMaterial({ map: TX.runner('#4a0c18', '#c89b52'), roughness: 0.95 }),
    signs: () => glowMat(signAtlas(), { intensity: 0.55, rough: 0.6 }),
    covers: () => glowMat(coverAtlas(), { intensity: 1.1 }),
    fig: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0 })
  });
  const kit = figureKit(pal), cleanup = [], ups = [], R = rng(1931);
  const root = new T.Group(); root.name = 'mys:hall'; scene.add(root);
  const B = batch('hall'), obst = { circles: [], boxes: [] };
  const circ = (x, z, r) => obst.circles.push({ x, z, r }), boxo = (x0, z0, x1, z1) => obst.boxes.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) });
  const pickables = [];   // 招牌、區域的家具（看不見的點擊範圍）
  const proxy = (zone, w, h, d, p, ry, kind) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ visible: false })); m.position.set(p[0], p[1], p[2]); m.rotation.y = ry || 0; m.userData.zone = zone; m.userData.kind = kind || 'furniture'; root.add(m); pickables.push(m); return m; };

  /* ── 房子：地板、牆、天花板 ── */
  const { x0, x1, z0, z1, H } = HALL, W = x1 - x0, Dp = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  B.plane('floor', W, Dp, [cx, 0, cz], { rx: -PI / 2, uv: 1.6 });
  B.plane('rug', 7, 9, [0, 0.006, -2.2], { rx: -PI / 2 });
  B.plane('runner', 1.6, 5.2, [0, 0.007, 7.9], { rx: -PI / 2 });
  B.plane('ceil', W, Dp, [cx, H, cz], { rx: PI / 2 });
  const wainH = 1.15;
  const wall = (len, p, ry) => {
    B.push(p[0], 0, p[1], ry);
    B.plane('wall', len, H - wainH, [0, wainH + (H - wainH) / 2, 0], { uv: 0.8 });
    B.box('walnut', len, wainH, 0.08, [0, wainH / 2, 0.04], { uv: 1.2 });
    for (let i = 0; i < Math.floor(len / 1.6); i++) B.box('dark', 1.2, 0.62, 0.02, [-len / 2 + 0.8 + i * 1.6 + (len % 1.6) / 2, 0.52, 0.09], { uv: 1 });
    B.box('brass', len, 0.05, 0.05, [0, wainH + 0.02, 0.07]);
    B.box('dark', len, 0.22, 0.14, [0, H - 0.11, 0.07]);
    B.box('brass', len, 0.025, 0.03, [0, H - 0.23, 0.13]);
    B.box('dark', len, 0.12, 0.1, [0, 0.06, 0.1]);
    B.pop();
  };
  wall(W, [cx, z0], 0); wall(W, [cx, z1], PI); wall(Dp, [x0, cz], PI / 2); wall(Dp, [x1, cz], -PI / 2);
  // 天花板的格樑
  // （另外合併成一塊，俯視時藏起來，才不會擋住往下看）
  const BC = batch('hallCeil');
  for (let i = -2; i <= 2; i++) BC.box('walnut', W, 0.18, 0.22, [0, H - 0.09, -0.5 + i * 4.2], { uv: 1.5 });
  for (let i = -2; i <= 2; i++) BC.box('walnut', 0.22, 0.18, Dp, [i * 4.8, H - 0.09, cz], { uv: 1.5 });
  let coffer = null;
  // 柱子
  for (const [px, pz] of [[-5.4, -5.2], [5.4, -5.2], [-5.4, 1.6], [5.4, 1.6]]) {
    B.cyl('marbleB', 0.26, 0.26, H - 0.6, [px, (H - 0.6) / 2 + 0.3, pz], { seg: 20 });
    B.cyl('walnut', 0.38, 0.4, 0.3, [px, 0.15, pz], { seg: 20 }); B.cyl('brass', 0.3, 0.3, 0.04, [px, 0.32, pz], { seg: 20 });
    B.cyl('brass', 0.36, 0.28, 0.3, [px, H - 0.45, pz], { seg: 20 }); B.cyl('walnut', 0.42, 0.42, 0.16, [px, H - 0.24, pz], { seg: 20 });
    circ(px, pz, 0.45);
  }
  // 吊燈（大廳中央、包廂走廊、接待上方）
  const chandelier = (x, y, z, s) => {
    B.cyl('brass', 0.012, 0.012, H - y, [x, y + (H - y) / 2, z], { seg: 6 });
    B.add('brass', new T.TorusGeometry(0.62 * s, 0.025, 6, 32), { p: [x, y, z], rx: PI / 2 });
    B.add('brass', new T.TorusGeometry(0.36 * s, 0.02, 6, 24), { p: [x, y + 0.28 * s, z], rx: PI / 2 });
    B.sph('brass', 0.08, [x, y - 0.1, z], {});
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; B.sph('glow', 0.045, [x + Math.cos(a) * 0.62 * s, y + 0.07, z + Math.sin(a) * 0.62 * s], { c: '#ffd9a0' }); B.cyl('brass', 0.022, 0.03, 0.06, [x + Math.cos(a) * 0.62 * s, y + 0.02, z + Math.sin(a) * 0.62 * s], { seg: 8 }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; B.sph('glow', 0.04, [x + Math.cos(a) * 0.36 * s, y + 0.34 * s, z + Math.sin(a) * 0.36 * s], { c: '#ffe2b0' }); }
    const hl = FX.halo('#ffcf8a', 2.4 * s, 0.32); hl.position.set(x, y + 0.1, z); root.add(hl);
  };
  chandelier(0, 3.3, -2.4, 1.2); chandelier(0, 3.5, -7.0, 0.8); chandelier(-7.5, 3.6, 2.0, 0.7); chandelier(7.5, 3.6, 2.0, 0.7);

  /* ── 接待大廳：環形櫃台＋接待員 ── */
  {
    const [rx, rz] = ZMAP.reception.c, ring = (r0, r1, a0, a1) => { const s = new T.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true); s.closePath(); return s; };
    const a0 = -PI * 0.15, a1 = PI * 1.15;   // 開口朝 -Z（後面）
    const body = GEO.bevel(ring(1.05, 1.32, a0, a1), 1.0, 0.0, { curve: 40, center: false }); body.rotateX(PI / 2); body.translate(0, 1.0, 0);
    B.add('walnut', body, { p: [rx, 0, rz], uv: 1 });
    const top = GEO.bevel(ring(1.0, 1.4, a0 - 0.04, a1 + 0.04), 0.06, 0.012, { curve: 40, center: false }); top.rotateX(PI / 2); top.translate(0, 1.06, 0);
    B.add('marble', top, { p: [rx, 0, rz], uv: 1.2 });
    const band = GEO.bevel(ring(1.31, 1.34, a0, a1), 0.04, 0, { curve: 40, center: false }); band.rotateX(PI / 2); band.translate(0, 0.84, 0);
    B.add('brass', band, { p: [rx, 0, rz] });
    for (let i = 0; i < 9; i++) { const a = a0 + (a1 - a0) * (i + 0.5) / 9; B.box('velvet', 0.32, 0.5, 0.02, [rx + Math.cos(a) * 1.33, 0.42, rz + Math.sin(a) * 1.33], { ry: PI / 2 - a }); }
    // 櫃台上：服務鈴、名冊、小檯燈
    B.cyl('brass', 0.06, 0.07, 0.015, [rx + 0.5, 1.08, rz + 1.05], { seg: 16 }); B.sph('brass', 0.055, [rx + 0.5, 1.09, rz + 1.05], { tl: PI / 2, ws: 16, hs: 8 }); B.cyl('brass', 0.008, 0.008, 0.03, [rx + 0.5, 1.16, rz + 1.05], { seg: 6 });
    B.box('leather', 0.36, 0.04, 0.26, [rx - 0.45, 1.09, rz + 1.08], { ry: 0.2 }); B.box('paper', 0.33, 0.02, 0.23, [rx - 0.45, 1.115, rz + 1.08], { ry: 0.2 });
    B.cyl('brass', 0.07, 0.08, 0.03, [rx - 0.95, 1.1, rz + 0.7], { seg: 12 }); B.cyl('brass', 0.01, 0.01, 0.32, [rx - 0.95, 1.26, rz + 0.7], { seg: 6 }); B.cyl('glow', 0.07, 0.13, 0.14, [rx - 0.95, 1.43, rz + 0.7], { seg: 16, c: '#ffcf8a', open: false });
    const lh = FX.halo('#ffcf8a', 0.9, 0.35); lh.position.set(rx - 0.95, 1.42, rz + 0.7); root.add(lh);
    // 後方的鑰匙櫃
    B.box('walnut', 1.6, 1.8, 0.3, [rx, 0.9, rz - 1.9], { uv: 1 }); for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { B.box('dark', 0.22, 0.32, 0.02, [rx - 0.62 + i * 0.25, 0.4 + j * 0.4, rz - 1.74]); B.sph('brass', 0.015, [rx - 0.62 + i * 0.25, 0.4 + j * 0.4, rz - 1.72], { ws: 6, hs: 4 }); }
    circ(rx, rz, 1.45); boxo(rx - 0.85, rz - 2.1, rx + 0.85, rz - 1.7);
    proxy('reception', 2.8, 1.2, 2.8, [rx, 0.6, rz], 0);
    // 招牌（雙面、吊著）
    B.cyl('brass', 0.01, 0.01, H - 3.75, [rx - 0.9, 3.75 + (H - 3.75) / 2, rz], { seg: 6 }); B.cyl('brass', 0.01, 0.01, H - 3.75, [rx + 0.9, 3.75 + (H - 3.75) / 2, rz], { seg: 6 });
  }
  // 接待員
  const npc = makeFigure({ name: '接待・霧子', color: '#8c1c2e', pose: 'stand', style: 1, outfit: 2, seed: 'npc', hat: 'bow' }, kit);
  npc.scale.setScalar(1.42); npc.position.set(ZMAP.reception.c[0], 0, ZMAP.reception.c[1] - 0.4); root.add(npc);

  /* ── 劇本陳列室：西牆書櫃（發光封面） ── */
  const coverQuads = [];
  {
    const zx = x0 + 0.02, zc = ZMAP.shelf.c[1];
    for (let k = -1; k <= 1; k++) {
      const z = zc + k * 2.0;
      B.box('dark', 0.42, 2.7, 1.9, [zx + 0.21, 1.35, z], { uv: 1 });
      B.box('walnut', 0.46, 0.1, 2.0, [zx + 0.23, 2.75, z], { uv: 1 });
      for (let s = 0; s < 5; s++) {
        const y = 0.12 + s * 0.52; B.box('walnut', 0.38, 0.035, 1.82, [zx + 0.24, y, z], { uv: 1 });
        let zz = z - 0.86; const rs = rng(hashStr('s' + k + s));
        while (zz < z + 0.84) {
          if (s % 2 === 1 && Math.abs(zz - z) < 0.2 && !coverQuads.some((q) => q.z === z && q.s === s)) { coverQuads.push({ z, s, y: y + 0.02 }); zz += 0.36; continue; }
          const w = 0.035 + rs() * 0.035, hb = 0.28 + rs() * 0.14; B.box('vc', 0.26, hb, w, [zx + 0.3 - rs() * 0.03, y + 0.02 + hb / 2, zz + w / 2], { c: ['#5a1222', '#1f2f4a', '#2a4a35', '#6a4a22', '#3a1a3a', '#d8c9a8'][Math.floor(rs() * 6)], rz: rs() < 0.1 ? 0.2 : 0 });
          zz += w + 0.004;
        }
      }
      boxo(x0, z - 1, x0 + 0.55, z + 1);
    }
    // 封面（面朝外、發光）
    const covers = []; coverQuads.forEach((q, i) => { const g = new T.PlaneGeometry(0.3, 0.42); const c = i % 8; uvRect(g, (c % 4) / 4, 1 - (Math.floor(c / 4) + 1) / 2, (c % 4 + 1) / 4, 1 - Math.floor(c / 4) / 2); g.rotateY(PI / 2); g.translate(zx + 0.46, q.y + 0.21, q.z); covers.push(g); });
    // 展示台：正中央一本翻開的劇本
    B.box('walnut', 0.5, 1.0, 0.5, [x0 + 1.5, 0.5, zc], { uv: 1 }); B.box('brass', 0.54, 0.04, 0.54, [x0 + 1.5, 1.02, zc]);
    B.box('paper', 0.32, 0.03, 0.44, [x0 + 1.5, 1.06, zc], { rz: 0.12 }); B.box('leather', 0.34, 0.02, 0.46, [x0 + 1.5, 1.04, zc]);
    circ(x0 + 1.5, zc, 0.45);
    const cg = covers.length ? T.mergeGeometries(covers.map((g) => normGeo(g))) : null; covers.forEach((g) => g.dispose());
    if (cg) { const cm = new T.Mesh(cg, pal.get('covers')); cm.name = 'mys:covers'; root.add(cm); }
    proxy('shelf', 0.6, 2.7, 6, [x0 + 0.3, 1.35, zc], 0);
    const gl = FX.halo('#ffe3b0', 3.2, 0.12); gl.position.set(x0 + 0.8, 1.5, zc); root.add(gl);
  }
  /* ── 放映廳：東牆的布幕與銀幕 ── */
  let screenMat = null;
  {
    const zx = x1, zc = ZMAP.cinema.c[1];
    const sc = cv(512, 288), x = sc.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 288); g.addColorStop(0, '#2a3550'); g.addColorStop(0.6, '#8a6a5a'); g.addColorStop(1, '#1a1418'); x.fillStyle = g; x.fillRect(0, 0, 512, 288);
    x.fillStyle = '#f3d79a'; x.globalAlpha = 0.9; x.beginPath(); x.arc(380, 92, 30, 0, TAU); x.fill(); x.globalAlpha = 1;
    x.fillStyle = '#0c0a10'; x.fillRect(0, 200, 512, 88); x.beginPath(); x.moveTo(60, 200); x.lineTo(60, 120); x.lineTo(110, 90); x.lineTo(160, 120); x.lineTo(160, 200); x.fill(); x.fillRect(150, 150, 120, 50);
    x.fillStyle = '#ffcf7a'; x.fillRect(92, 140, 16, 22); x.fillStyle = '#0c0a10'; x.beginPath(); x.ellipse(330, 210, 14, 40, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(330, 160, 13, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,240,220,.9)'; x.font = '600 20px ' + SERIF; x.textAlign = 'center'; x.fillText('—— 第一幕　霧中的來客 ——', 256, 262);
    const st = texOf(sc); screenMat = glowMat(st, { intensity: 1.05, rough: 0.9 }); screenMat.userData.w3dKeep = true;
    const scr = new T.Mesh(new T.PlaneGeometry(4.0, 2.25), screenMat); scr.rotation.y = -PI / 2; scr.position.set(zx - 0.06, 2.05, zc); root.add(scr);
    B.box('walnut', 0.12, 2.7, 4.7, [zx - 0.06, 2.05, zc], { uv: 1 }); B.box('black', 0.02, 2.35, 4.1, [zx - 0.1, 2.05, zc]);
    B.box('brass', 0.06, 0.06, 4.8, [zx - 0.14, 3.42, zc]); B.box('brass', 0.06, 0.06, 4.8, [zx - 0.14, 0.7, zc]);
    // 布幕：有皺褶的絲絨（左右各一，上方垂幔）
    const curtain = (w, h, folds) => { const g = new T.PlaneGeometry(w, h, folds * 4, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5; p.setZ(i, Math.sin(u * folds * TAU) * 0.06 + 0.06); } g.computeVertexNormals(); return g; };
    B.add('velvet', curtain(1.3, 3.6, 6), { p: [zx - 0.3, 1.8, zc - 2.6], ry: -PI / 2 }); B.add('velvet', curtain(1.3, 3.6, 6), { p: [zx - 0.3, 1.8, zc + 2.6], ry: -PI / 2 });
    B.add('velvet', curtain(5.8, 0.7, 14), { p: [zx - 0.32, 3.75, zc], ry: -PI / 2 });
    for (const s of [-1, 1]) B.add('brass', new T.TorusGeometry(0.1, 0.02, 6, 16), { p: [zx - 0.38, 1.4, zc + s * 2.1], ry: PI / 2 });
    // 兩排小座椅
    for (let rI = 0; rI < 2; rI++) for (let i = 0; i < 3; i++) {
      const px = zx - 3.0 - rI * 1.0, pz = zc + (i - 1) * 0.85;
      B.rbox('velvet', 0.62, 0.14, 0.56, 0.04, [px, 0.44, pz]); B.rbox('velvet', 0.12, 0.62, 0.62, 0.04, [px - 0.28, 0.76, pz]);
      B.box('brass', 0.06, 0.44, 0.06, [px, 0.22, pz]); B.box('walnut', 0.5, 0.06, 0.06, [px, 0.6, pz - 0.31]); B.box('walnut', 0.5, 0.06, 0.06, [px, 0.6, pz + 0.31]);
    }
    boxo(zx - 4.4, zc - 1.4, zx - 2.6, zc + 1.4);
    // 投影機光束
    B.box('iron', 0.3, 0.22, 0.24, [zx - 5.4, 2.6, zc]); B.cyl('chrome', 0.05, 0.05, 0.08, [zx - 5.22, 2.6, zc], { rz: PI / 2 }); B.cyl('iron', 0.025, 0.025, H - 2.7, [zx - 5.4, 2.7 + (H - 2.7) / 2, zc], { seg: 6 });
    const beam = FX.lightShaft({ length: 5.0, radius: 1.3, top: 0.05, color: '#ffe6c0', intensity: Q().tier === 'low' ? 0.1 : 0.16 }); beam.rotation.z = PI / 2; beam.position.set(zx - 5.2, 2.6, zc); beam.scale.set(1, 1, 1.6); root.add(beam);
    proxy('cinema', 0.6, 2.8, 5, [zx - 0.3, 1.9, zc], 0);
    proxy('cinema', 2.4, 1, 3, [zx - 3.5, 0.5, zc], 0);
  }
  /* ── 更衣室：化妝鏡、衣架、帽架、屏風 ── */
  {
    const zx = x0, zc = ZMAP.dressing.c[1];
    B.box('walnut', 0.5, 0.78, 1.4, [zx + 0.3, 0.39, zc - 0.7], { uv: 1 }); B.box('marble', 0.54, 0.04, 1.44, [zx + 0.3, 0.8, zc - 0.7]);
    B.box('mirror', 0.02, 1.0, 1.1, [zx + 0.06, 1.55, zc - 0.7]); B.box('gold', 0.03, 1.12, 0.06, [zx + 0.07, 1.55, zc - 1.28]); B.box('gold', 0.03, 1.12, 0.06, [zx + 0.07, 1.55, zc - 0.12]); B.box('gold', 0.03, 0.06, 1.22, [zx + 0.07, 2.08, zc - 0.7]);
    for (let i = 0; i < 5; i++) { B.sph('glow', 0.035, [zx + 0.1, 1.08 + i * 0.24, zc - 1.3], { c: '#fff0d0' }); B.sph('glow', 0.035, [zx + 0.1, 1.08 + i * 0.24, zc - 0.1], { c: '#fff0d0' }); }
    for (let i = 0; i < 4; i++) B.sph('glow', 0.035, [zx + 0.1, 2.12, zc - 1.1 + i * 0.27], { c: '#fff0d0' });
    const vh = FX.halo('#fff0d0', 1.6, 0.22); vh.position.set(zx + 0.3, 1.55, zc - 0.7); root.add(vh);
    B.cyl('marble', 0.03, 0.06, 0.1, [zx + 0.35, 0.87, zc - 0.4], { seg: 10 }); B.cyl('vc', 0.025, 0.02, 0.07, [zx + 0.25, 0.86, zc - 0.95], { c: '#a8323f', seg: 8 });
    // 衣架
    const rx = zx + 1.5, rz = zc + 0.6;
    B.cyl('chrome', 0.015, 0.015, 1.6, [rx, 1.65, rz], { rx: PI / 2, seg: 8 }); for (const s of [-1, 1]) { B.cyl('chrome', 0.015, 0.015, 1.65, [rx, 0.83, rz + s * 0.8], { seg: 8 }); B.cyl('chrome', 0.18, 0.18, 0.02, [rx, 0.02, rz + s * 0.8], { seg: 12 }); }
    const coats = ['#5a1222', '#20304a', '#6b4a32', '#2a2a30', '#7a5a8a', '#c9b48e', '#1f4a35'];
    coats.forEach((c, i) => { const z = rz - 0.68 + i * 0.22; B.add('vc', GEO.lathe([[0.0, 0], [0.18, 0], [0.16, 0.4], [0.2, 0.78], [0.05, 0.86], [0, 0.86]], 12), { p: [rx, 0.72, z], s: [1, 1, 0.22], c }); B.add('brass', new T.TorusGeometry(0.03, 0.005, 4, 10, PI), { p: [rx, 1.63, z], ry: PI / 2 }); });
    // 帽架
    B.cyl('walnut', 0.025, 0.03, 1.8, [zx + 1.2, 0.9, zc - 1.6], { seg: 8 }); B.cyl('walnut', 0.22, 0.25, 0.04, [zx + 1.2, 0.02, zc - 1.6], { seg: 12 });
    B.add('vc', new T.SphereGeometry(0.15, 14, 8, 0, TAU, 0, PI / 2), { p: [zx + 1.2, 1.78, zc - 1.6], c: '#6b4a32' }); B.cyl('vc', 0.22, 0.22, 0.012, [zx + 1.2, 1.78, zc - 1.6], { c: '#5a3d29', seg: 16 });
    // 屏風
    for (let i = 0; i < 3; i++) { const z = zc + 1.6 + i * 0.5; B.box('walnut', 0.04, 1.7, 0.5, [zx + 0.6 + (i % 2) * 0.12, 0.88, z], { ry: (i % 2 ? 0.25 : -0.25) }); B.box('velvetG', 0.02, 1.4, 0.42, [zx + 0.62 + (i % 2) * 0.12, 0.9, z], { ry: (i % 2 ? 0.25 : -0.25) }); }
    boxo(x0, zc - 1.5, x0 + 0.6, zc + 0.1); circ(rx, rz, 0.9); circ(zx + 1.2, zc - 1.6, 0.3); boxo(x0, zc + 1.3, x0 + 0.9, zc + 3.0);
    proxy('dressing', 0.8, 2.2, 1.5, [zx + 0.4, 1.1, zc - 0.7], 0); proxy('dressing', 0.6, 1.8, 1.8, [rx, 0.9, rz], 0);
  }
  /* ── 復盤劇院：小圓舞台、講台、跑馬燈招牌、觀眾椅 ── */
  {
    const zc = ZMAP.review.c[1], sx = x1 - 1.3;
    B.cyl('walnut', 1.5, 1.55, 0.36, [sx, 0.18, zc], { seg: 36, uv: 1 }); B.cyl('brass', 1.56, 1.56, 0.04, [sx, 0.36, zc], { seg: 36 });
    B.cyl('velvet', 1.42, 1.42, 0.01, [sx, 0.37, zc], { seg: 36 });
    B.box('walnut', 0.5, 1.1, 0.4, [sx - 0.2, 0.92, zc], { uv: 1 }); B.box('brass', 0.52, 0.04, 0.44, [sx - 0.2, 1.48, zc], { rz: -0.2 });
    // 跑馬燈招牌
    const mq = cv(512, 128), x = mq.getContext('2d'); x.fillStyle = '#1a0508'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#ffe2a8'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 64px ' + SERIF; x.shadowColor = '#ffb04a'; x.shadowBlur = 16; x.fillText('復 盤 時 刻', 256, 64);
    const mm = new T.Mesh(new T.PlaneGeometry(2.4, 0.6), glowMat(texOf(mq), { intensity: 1.1 })); mm.rotation.y = -PI / 2; mm.position.set(x1 - 0.12, 2.55, zc); root.add(mm);
    for (let i = 0; i < 14; i++) { const t = i / 13; B.sph('glow', 0.03, [x1 - 0.1, 2.2, zc - 1.25 + t * 2.5], { c: '#ffd590' }); B.sph('glow', 0.03, [x1 - 0.1, 2.9, zc - 1.25 + t * 2.5], { c: '#ffd590' }); }
    B.box('brass', 0.05, 0.8, 2.6, [x1 - 0.06, 2.55, zc]);
    for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.5, px = sx - 3.0 + Math.abs(i - 1) * 0.3, pz = zc + Math.sin(a) * 1.4; B.rbox('velvet', 0.5, 0.1, 0.5, 0.03, [px, 0.45, pz], { ry: -PI / 2 + a }); B.box('brass', 0.04, 0.45, 0.04, [px, 0.22, pz]); B.rbox('velvet', 0.08, 0.5, 0.5, 0.03, [px - 0.22 * Math.cos(a), 0.72, pz + 0.22 * Math.sin(a)], { ry: -a }); }
    circ(sx, zc, 1.7);
    const sp = FX.lightShaft({ length: 3.6, radius: 1.1, top: 0.08, color: '#ffe8c8', intensity: 0.12 }); sp.position.set(sx - 0.3, H - 0.1, zc); root.add(sp);
    proxy('review', 3.2, 1.2, 3.2, [sx, 0.6, zc], 0);
  }
  /* ── 推理包廂：北牆一排包廂門 ── */
  const boothDoors = [];
  {
    const zc = z0, names = ['壹', '貳', '參', '肆'];
    for (let i = 0; i < 4; i++) {
      const px = (i - 1.5) * 2.3;
      B.box('walnut', 1.3, 2.55, 0.16, [px, 1.275, zc + 0.08], { uv: 1 });
      B.box('lacquer', 1.0, 2.3, 0.06, [px, 1.15, zc + 0.17]);
      for (const yy of [0.62, 1.62]) B.box('lacquer', 0.78, 0.8, 0.03, [px, yy, zc + 0.215]);
      B.sph('brass', 0.035, [px + 0.38, 1.1, zc + 0.24], {}); B.box('brass', 0.03, 0.18, 0.02, [px + 0.38, 1.1, zc + 0.215]);
      B.cyl('brass', 0.14, 0.14, 0.02, [px, 2.05, zc + 0.24], { rx: PI / 2, seg: 18 });
      B.sph('glow', 0.045, [px + 0.5, 2.42, zc + 0.24], { c: i % 3 === 1 ? '#ff4a4a' : '#7dff9a' });
      B.cyl('brass', 0.06, 0.1, 0.16, [px, 2.78, zc + 0.24], { rx: PI / 2, seg: 12 }); B.sph('glow', 0.05, [px, 2.72, zc + 0.3], { c: '#ffd9a0' });
      boothDoors.push({ x: px, label: names[i] });
    }
    // 門牌號（一張圖）
    const nc = cv(512, 128), x = nc.getContext('2d'); x.fillStyle = '#d9b26a'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#2a0710'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 80px ' + SERIF;
    names.forEach((n, i) => { x.beginPath(); x.arc(64 + i * 128, 64, 58, 0, TAU); x.fillStyle = '#3a0a14'; x.fill(); x.fillStyle = '#f0d28a'; x.fillText(n, 64 + i * 128, 68); });
    const nt = texOf(nc); const plates = boothDoors.map((d, i) => { const g = new T.CircleGeometry(0.12, 20); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + uv.getX(k)) / 4, uv.getY(k)); g.translate(d.x, 2.05, zc + 0.252); return normGeo(g); });
    const pm = new T.Mesh(T.mergeGeometries(plates), glowMat(nt, { intensity: 0.4, rough: 0.35 })); root.add(pm); plates.forEach((g) => g.dispose());
    proxy('booth', 9.4, 2.6, 0.8, [0, 1.3, zc + 0.4], 0);
    const lg = FX.halo('#ffcf8a', 4, 0.14); lg.position.set(0, 2.6, zc + 0.6); root.add(lg);
  }
  /* ── 私密談話室：西北角的隔間、兩張絲絨扶手椅、小圓桌、落地燈、厚簾 ── */
  {
    const [wx, wz] = ZMAP.whisper.c;
    B.box('walnut', 0.14, 2.6, 3.6, [x0 + 4.6, 1.3, z0 + 1.8], { uv: 1 }); B.box('brass', 0.16, 0.04, 3.62, [x0 + 4.6, 2.6, z0 + 1.8]);
    B.box('walnut', 2.0, 2.6, 0.14, [x0 + 1.0, 1.3, z0 + 3.6], { uv: 1 });
    const curtain = (w, h, f) => { const g = new T.PlaneGeometry(w, h, f * 4, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5; p.setZ(i, Math.sin(u * f * TAU) * 0.05); } g.computeVertexNormals(); return g; };
    B.add('velvet', curtain(0.9, 2.5, 4), { p: [x0 + 2.45, 1.3, z0 + 3.62] });
    B.cyl('brass', 0.015, 0.015, 2.7, [x0 + 3.25, 2.6, z0 + 3.62], { rz: PI / 2, seg: 6 });
    const arm = (px, pz, ry) => {
      B.push(px, 0, pz, ry);
      B.rbox('velvetB', 0.72, 0.18, 0.66, 0.05, [0, 0.42, 0]); B.rbox('velvetB', 0.72, 0.7, 0.16, 0.06, [0, 0.8, -0.28], { rx: -0.08 });
      for (const s of [-1, 1]) { B.rbox('velvetB', 0.14, 0.34, 0.62, 0.05, [s * 0.33, 0.58, 0]); B.cyl('walnut', 0.025, 0.02, 0.32, [s * 0.3, 0.16, 0.25], { seg: 8 }); B.cyl('walnut', 0.025, 0.02, 0.32, [s * 0.3, 0.16, -0.25], { seg: 8 }); }
      B.pop();
    };
    arm(wx - 0.6, wz + 0.2, PI / 2 - 0.3); arm(wx + 1.0, wz + 0.2, -PI / 2 + 0.3);
    B.cyl('walnut', 0.34, 0.34, 0.04, [wx + 0.2, 0.62, wz + 0.2], { seg: 24 }); B.cyl('walnut', 0.04, 0.06, 0.6, [wx + 0.2, 0.31, wz + 0.2], { seg: 10 }); B.cyl('brass', 0.2, 0.22, 0.03, [wx + 0.2, 0.015, wz + 0.2], { seg: 16 });
    B.cyl('lacquerW', 0.06, 0.06, 0.05, [wx + 0.25, 0.66, wz + 0.15], { seg: 12 }); B.cyl('vc', 0.04, 0.035, 0.07, [wx + 0.08, 0.675, wz + 0.28], { c: '#e9e0cf', seg: 10 });
    const cdl = FX.candle({ height: 0.12, radius: 0.022, light: false, seed: 0.3 }); cdl.position.set(wx + 0.25, 0.685, wz + 0.15); root.add(cdl);
    B.cyl('brass', 0.012, 0.012, 1.5, [wx - 1.1, 0.75, wz - 0.9], { seg: 6 }); B.cyl('brass', 0.16, 0.18, 0.03, [wx - 1.1, 0.015, wz - 0.9], { seg: 12 }); B.cyl('glow', 0.12, 0.22, 0.26, [wx - 1.1, 1.58, wz - 0.9], { seg: 16, c: '#ffcf8a' });
    const fh = FX.halo('#ffcf8a', 1.4, 0.3); fh.position.set(wx - 1.1, 1.55, wz - 0.9); root.add(fh);
    boxo(x0 + 4.5, z0, x0 + 4.7, z0 + 3.6); boxo(x0, z0 + 3.5, x0 + 2.0, z0 + 3.7); circ(wx - 0.6, wz + 0.2, 0.5); circ(wx + 1.0, wz + 0.2, 0.5); circ(wx + 0.2, wz + 0.2, 0.4);
    proxy('whisper', 3.2, 1.2, 2.2, [wx + 0.2, 0.6, wz + 0.2], 0);
  }
  /* ── 證物收藏室：東北角的玻璃展示櫃、紅龍柱 ── */
  {
    const [ex, ez] = ZMAP.evidence.c;
    B.box('walnut', 0.14, 2.6, 3.6, [x1 - 4.6, 1.3, z0 + 1.8], { uv: 1 }); B.box('brass', 0.16, 0.04, 3.62, [x1 - 4.6, 2.6, z0 + 1.8]);
    const cases = [[ex - 1.1, ez - 0.7], [ex + 0.9, ez - 0.7], [ex - 1.1, ez + 1.0], [ex + 0.9, ez + 1.0]];
    cases.forEach(([px, pz], i) => {
      B.box('marbleB', 0.6, 0.95, 0.6, [px, 0.475, pz], { uv: 1 }); B.box('brass', 0.64, 0.04, 0.64, [px, 0.96, pz]);
      B.box('glass', 0.56, 0.5, 0.56, [px, 1.23, pz]); B.box('brass', 0.6, 0.03, 0.6, [px, 1.49, pz]);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.box('brass', 0.02, 0.5, 0.02, [px + a * 0.28, 1.23, pz + b * 0.28]);
      if (i === 0) { B.box('chrome', 0.03, 0.006, 0.26, [px, 1.02, pz], { ry: 0.6 }); B.box('vc', 0.03, 0.02, 0.1, [px - 0.1, 1.02, pz + 0.07], { ry: 0.6, c: '#2a1a14' }); }
      if (i === 1) { B.cyl('gold', 0.07, 0.07, 0.015, [px, 1.0, pz], { seg: 20 }); B.add('gold', new T.TorusGeometry(0.02, 0.004, 4, 10), { p: [px, 1.0, pz - 0.09], rx: PI / 2 }); }
      if (i === 2) { B.box('brass', 0.16, 0.01, 0.025, [px, 0.99, pz], { ry: 0.3 }); B.add('brass', new T.TorusGeometry(0.03, 0.008, 5, 14), { p: [px - 0.09, 0.99, pz + 0.03], rx: PI / 2 }); }
      if (i === 3) { B.box('paper', 0.22, 0.004, 0.15, [px, 0.985, pz], { ry: -0.2 }); B.cyl('vc', 0.022, 0.022, 0.006, [px + 0.02, 0.99, pz], { c: '#8a1020', seg: 12 }); }
      const hl = FX.halo('#e6f0ff', 0.6, 0.18); hl.position.set(px, 1.42, pz); root.add(hl);
      circ(px, pz, 0.48);
    });
    for (let i = 0; i < 5; i++) { const px = ex - 2.0 + i * 0.95, pz = ez + 2.1; B.cyl('brass', 0.022, 0.03, 0.9, [px, 0.45, pz], { seg: 8 }); B.sph('brass', 0.04, [px, 0.92, pz], {}); B.cyl('brass', 0.12, 0.14, 0.03, [px, 0.015, pz], { seg: 12 }); if (i < 4) B.add('velvet', GEO.tube([[px, 0.85, pz], [px + 0.475, 0.7, pz], [px + 0.95, 0.85, pz]], 0.018, { segments: 12 }), {}); }
    boxo(x1 - 4.7, z0, x1 - 4.5, z0 + 3.6);
    proxy('evidence', 3.2, 1.6, 2.8, [ex - 0.1, 0.8, ez + 0.15], 0);
  }
  /* ── 榮譽展覽館：南牆的獎盃櫃、大獎盃、獎狀 ── */
  {
    const [hx, hz] = ZMAP.honor.c, wz = z1;
    B.box('walnut', 3.0, 2.2, 0.5, [hx, 1.1, wz - 0.25], { uv: 1 }); B.box('glass', 2.8, 1.5, 0.02, [hx, 1.35, wz - 0.51]);
    for (let s = 0; s < 3; s++) { const y = 0.65 + s * 0.5; B.box('brass', 2.8, 0.02, 0.4, [hx, y, wz - 0.28]); for (let i = 0; i < 5; i++) { const tx = hx - 1.1 + i * 0.55, sc = 0.7 + ((i + s) % 3) * 0.15; B.add('gold', GEO.lathe([[0.0, 0], [0.06, 0], [0.06, 0.02], [0.02, 0.04], [0.015, 0.1], [0.06, 0.14], [0.075, 0.22], [0.07, 0.26], [0, 0.26]].map(([a, b]) => [a * sc, b * sc]), 16), { p: [tx, y + 0.01, wz - 0.28] }); } }
    B.cyl('marble', 0.32, 0.36, 1.0, [hx, 0.5, hz - 0.6], { seg: 24 }); B.cyl('brass', 0.37, 0.37, 0.04, [hx, 1.0, hz - 0.6], { seg: 24 });
    B.add('gold', GEO.lathe([[0, 0], [0.16, 0], [0.16, 0.05], [0.05, 0.08], [0.04, 0.22], [0.15, 0.3], [0.2, 0.48], [0.19, 0.56], [0, 0.56]], 24), { p: [hx, 1.02, hz - 0.6] });
    for (const s of [-1, 1]) B.add('gold', new T.TorusGeometry(0.1, 0.018, 6, 16, PI), { p: [hx + s * 0.2, 1.42, hz - 0.6], rz: s * PI / 2, ry: 0 });
    const tl = FX.halo('#ffd98a', 1.5, 0.28); tl.position.set(hx, 1.4, hz - 0.6); root.add(tl);
    // 獎狀（一張圖兩框）
    const pc = cv(512, 256), x = pc.getContext('2d');
    for (let i = 0; i < 2; i++) { x.save(); x.translate(i * 256, 0); x.fillStyle = '#f3ead6'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#b8954a'; x.lineWidth = 8; x.strokeRect(12, 12, 232, 232); x.fillStyle = '#5a1222'; x.textAlign = 'center'; x.font = '700 30px ' + SERIF; x.fillText(i ? '最佳偵探' : '年度推理王', 128, 90); x.font = '500 18px ' + SERIF; x.fillText('迷霧劇場 謹贈', 128, 140); x.fillStyle = '#b8102a'; x.beginPath(); x.arc(190, 200, 24, 0, TAU); x.fill(); x.restore(); }
    const pt = texOf(pc), pq = [0, 1].map((i) => { const g = new T.PlaneGeometry(0.7, 0.7); uvRect(g, i / 2, 0, (i + 1) / 2, 1); g.rotateY(PI); g.translate(hx + (i ? 2.1 : -2.1), 1.9, wz - 0.03); return normGeo(g); });
    const pmesh = new T.Mesh(T.mergeGeometries(pq), new T.MeshStandardMaterial({ map: pt, roughness: 0.8 })); root.add(pmesh); pq.forEach((g) => g.dispose());
    for (const s of [-1, 1]) { B.box('gold', 0.78, 0.05, 0.04, [hx + s * 2.1, 2.27, wz - 0.03]); B.box('gold', 0.78, 0.05, 0.04, [hx + s * 2.1, 1.53, wz - 0.03]); B.box('gold', 0.05, 0.78, 0.04, [hx + s * 2.1 - 0.37, 1.9, wz - 0.03]); B.box('gold', 0.05, 0.78, 0.04, [hx + s * 2.1 + 0.37, 1.9, wz - 0.03]); }
    boxo(hx - 1.55, wz - 0.55, hx + 1.55, wz); circ(hx, hz - 0.6, 0.45);
    proxy('honor', 3.2, 2.3, 1.4, [hx, 1.1, wz - 0.6], 0);
  }
  /* ── 創作者工作室：書桌、綠色檯燈、打字機、軟木板（紅線） ── */
  {
    const [sx, sz] = ZMAP.studio.c, wz = z1;
    B.box('walnut', 1.8, 0.06, 0.85, [sx, 0.76, sz + 0.75], { uv: 1 }); for (const a of [-1, 1]) B.box('walnut', 0.5, 0.72, 0.8, [sx + a * 0.6, 0.37, sz + 0.75], { uv: 1 });
    B.box('brass', 0.12, 0.02, 0.02, [sx - 0.6, 0.5, sz + 0.34]); B.box('brass', 0.12, 0.02, 0.02, [sx + 0.6, 0.5, sz + 0.34]);
    B.cyl('brass', 0.08, 0.09, 0.02, [sx + 0.6, 0.8, sz + 0.95], { seg: 12 }); B.cyl('brass', 0.01, 0.01, 0.34, [sx + 0.6, 0.96, sz + 0.95], { seg: 6 });
    B.add('vc', new T.CylinderGeometry(0.06, 0.06, 0.34, 14, 1, false, 0, PI), { p: [sx + 0.6, 1.14, sz + 0.88], rz: PI / 2, ry: 0, c: '#1f6a45' });
    const gl = FX.halo('#ffe1a8', 1.0, 0.4); gl.position.set(sx + 0.6, 1.0, sz + 0.82); root.add(gl);
    B.rbox('iron', 0.44, 0.12, 0.32, 0.02, [sx - 0.1, 0.85, sz + 0.68], { rx: 0.15 }); B.cyl('lacquerK', 0.03, 0.03, 0.5, [sx - 0.1, 0.95, sz + 0.86], { rz: PI / 2, seg: 10 }); B.box('paper', 0.24, 0.26, 0.004, [sx - 0.1, 1.04, sz + 0.9], { rx: -0.25 });
    for (let i = 0; i < 4; i++) B.box('paper', 0.24, 0.012, 0.32, [sx - 0.62, 0.8 + i * 0.013, sz + 0.75], { ry: (i - 2) * 0.06 });
    // 椅子
    B.rbox('leather', 0.5, 0.1, 0.48, 0.03, [sx, 0.48, sz + 0.05]); B.rbox('leather', 0.5, 0.5, 0.08, 0.03, [sx, 0.78, sz - 0.2]); B.cyl('chrome', 0.03, 0.03, 0.4, [sx, 0.24, sz + 0.05], { seg: 8 }); B.cyl('chrome', 0.25, 0.25, 0.02, [sx, 0.02, sz + 0.05], { seg: 12 });
    // 紙團
    B.cyl('chrome', 0.14, 0.12, 0.3, [sx + 1.15, 0.15, sz + 0.6], { open: true, seg: 14 }); for (let i = 0; i < 4; i++) B.sph('paper', 0.045, [sx + 1.15 + (R() - 0.5) * 0.12, 0.3 + (i % 2) * 0.04, sz + 0.6 + (R() - 0.5) * 0.12], {});
    for (let i = 0; i < 3; i++) B.sph('paper', 0.04, [sx + 0.9 + R() * 0.4, 0.04, sz + 0.2 + R() * 0.5], {});
    // 軟木板
    const cc = cv(512, 320), x = cc.getContext('2d'), r2 = rng(77);
    x.fillStyle = '#b48a5a'; x.fillRect(0, 0, 512, 320); for (let i = 0; i < 2600; i++) { x.fillStyle = r2() > 0.5 ? 'rgba(90,60,30,.35)' : 'rgba(230,200,150,.3)'; x.fillRect(r2() * 512, r2() * 320, 2, 2); }
    const notes = [[70, 60, '#fff3a8', '動機？'], [210, 40, '#ffffff', ''], [380, 70, '#ffd0d8', '23:40'], [110, 200, '#d8f0ff', '不在場'], [300, 190, '#ffffff', ''], [430, 220, '#fff3a8', '密室']];
    notes.forEach(([nx, ny, c, s], i) => { x.save(); x.translate(nx, ny); x.rotate((r2() - 0.5) * 0.2); x.fillStyle = c; x.fillRect(-42, -36, 84, 72); if (!s) { x.fillStyle = '#3a3440'; x.fillRect(-34, -28, 68, 46); x.fillStyle = '#e8dcc8'; x.beginPath(); x.arc(0, -10, 9, 0, TAU); x.fill(); x.fillRect(-14, 0, 28, 18); } else { x.fillStyle = '#3a2a2a'; x.font = '600 20px ' + SANS; x.textAlign = 'center'; x.fillText(s, 0, 6); } x.restore(); });
    x.strokeStyle = '#c0182a'; x.lineWidth = 3; x.beginPath(); x.moveTo(70, 50); x.lineTo(210, 34); x.lineTo(380, 62); x.lineTo(300, 182); x.lineTo(110, 192); x.lineTo(70, 50); x.moveTo(210, 34); x.lineTo(430, 212); x.stroke();
    notes.forEach(([nx, ny]) => { x.fillStyle = '#d02030'; x.beginPath(); x.arc(nx, ny - 26, 6, 0, TAU); x.fill(); });
    const cm = new T.Mesh(new T.PlaneGeometry(1.8, 1.12), new T.MeshStandardMaterial({ map: texOf(cc), roughness: 0.95 })); cm.rotation.y = PI; cm.position.set(sx, 1.85, wz - 0.04); root.add(cm);
    B.box('walnut', 1.9, 0.06, 0.05, [sx, 2.43, wz - 0.03]); B.box('walnut', 1.9, 0.06, 0.05, [sx, 1.27, wz - 0.03]);
    boxo(sx - 0.95, sz + 0.3, sx + 0.95, sz + 1.2); circ(sx, sz + 0.05, 0.35); circ(sx + 1.15, sz + 0.6, 0.2);
    proxy('studio', 2.0, 1.2, 1.2, [sx, 0.6, sz + 0.75], 0);
  }
  /* ── 大門（南牆）＋主招牌（北牆上方） ── */
  {
    for (const s of [-1, 1]) { B.box('lacquer', 0.92, 2.7, 0.08, [s * 0.47, 1.35, z1 - 0.06]); B.box('brass', 0.04, 0.5, 0.04, [s * 0.12, 1.25, z1 - 0.12]); for (const yy of [0.7, 1.9]) B.box('lacquer', 0.7, 0.9, 0.03, [s * 0.47, yy, z1 - 0.11]); }
    B.box('walnut', 2.2, 3.0, 0.14, [0, 1.5, z1 - 0.02], { uv: 1 }); B.box('brass', 2.2, 0.06, 0.06, [0, 3.0, z1 - 0.1]);
  }
  // 招牌：每個區域一片（牆上的貼牆、接待的吊牌兩面），合成一個 mesh
  {
    const sg = [], W2 = 1.9, H2 = W2 * 160 / 512;
    const cellUV = (g, i) => { const u0 = (i % 2) / 2, v1 = 1 - Math.floor(i / 2) * 160 / 1024, v0 = v1 - 160 / 1024; uvRect(g, u0 + 0.004, v0 + 0.002, u0 + 0.5 - 0.004, v1 - 0.002); return g; };
    ZONES.forEach((z, i) => {
      const add = (ry, off) => { const g = cellUV(new T.PlaneGeometry(W2, H2), i); g.rotateY(ry); const dx = Math.sin(ry) * off, dz = Math.cos(ry) * off; g.translate(z.sign[0] + dx, z.sign[1], z.sign[2] + dz); sg.push(normGeo(g)); };
      if (z.hang) { add(0, 0.035); add(PI, 0.035); B.box('walnut', W2 + 0.1, H2 + 0.1, 0.06, z.sign, {}); }
      else { add(z.sy, 0.06); B.box('walnut', W2 + 0.12, H2 + 0.12, 0.05, [z.sign[0], z.sign[1], z.sign[2]], { ry: z.sy, p: [z.sign[0] + Math.sin(z.sy) * 0.025, z.sign[1], z.sign[2] + Math.cos(z.sy) * 0.025] }); }
      const pr = proxy(z.id, W2 + 0.2, H2 + 0.3, 0.3, z.sign, z.sy, 'sign'); pr.userData.sign = true;
    });
    const big = (i, p, ry, w) => { const g = cellUV(new T.PlaneGeometry(w, w * 160 / 512), i); g.rotateY(ry); g.translate(p[0], p[1], p[2]); sg.push(normGeo(g)); B.box('walnut', w + 0.14, w * 160 / 512 + 0.14, 0.05, p, { ry, p: [p[0] - Math.sin(ry) * 0.03, p[1], p[2] - Math.cos(ry) * 0.03] }); };
    big(10, [0, 3.95, z0 + 0.12], 0, 2.6); big(11, [0, 3.4, z1 - 0.12], PI, 1.4);
    const sm = new T.Mesh(T.mergeGeometries(sg), pal.get('signs')); sm.name = 'mys:signs'; root.add(sm); sg.forEach((g) => g.dispose());
  }
  // 房子的靜態幾何：有 GLB 就用烘好的（程式建的只留會動、半透明的），沒有就全部程式建
  function finalizeStatic(glb) {
    const hn = detailNode(glb, 'hall'), cn = detailNode(glb, 'hallCeil');
    if (hn) { B.build(root, pal, { dropStatic: true, noShadow: ['floor', 'ceil', 'wall', 'rug', 'runner', 'glass'] }); root.add(hn); }
    else B.build(root, pal, { noShadow: ['floor', 'ceil', 'wall', 'rug', 'runner', 'glass'] });
    if (cn && hn) { BC.build(root, pal, { dropStatic: true }); coffer = cn; root.add(cn); }
    else coffer = BC.build(root, pal, { noShadow: ['walnut'] }).walnut;
    detail = hn ? { glb: true, nodes: ['hall'].concat(cn ? ['hallCeil'] : []) } : { glb: false };
    if (coffer) coffer.visible = view !== 'top';
    CUT.patchTree(root);
  }

  /* ── 燈光 ── */
  const hemi = W3D.light.fill({ sky: '#ffd8b0', ground: '#3a1a14', intensity: 0.62 }); scene.add(hemi);
  const key = W3D.light.key({ pos: [5, 12, 6], target: [0, 0, 0], color: '#ffe2bc', intensity: 1.05, area: 13, far: 34 }); scene.add(key, key.target);
  const lamps = [W3D.light.point({ pos: [0, 3.0, -2.4], color: '#ffc988', intensity: 26, distance: 15 })];
  if (Q().lights >= 5) lamps.push(W3D.light.point({ pos: [0, 3.1, -7.2], color: '#ffc988', intensity: 12, distance: 9 }), W3D.light.point({ pos: [x1 - 2.4, 2.6, ZMAP.cinema.c[1]], color: '#b8c8ff', intensity: 6, distance: 7 }));
  lamps.forEach((l) => scene.add(l));
  const dust = FX.dust(140, [20, 4, 18], { color: '#ffe0b0', size: 0.025, opacity: 0.35 }); dust.position.set(0, 2, 0); root.add(dust);

  /* ── 玩家 ── */
  const me = makeFigure({ name: av.name || '你', color: av.color || '#c9a46a', url: av.url, pose: 'stand', walk: true, hat: 'detective', seed: 'me' }, kit);
  me.scale.setScalar(1.45); me.position.set(0, 0, 6.6); me.rotation.y = PI; root.add(me);
  const tag = GEO.text(av.name || '你', { size: 0.15, color: '#f6e6c4', bg: 'rgba(42,8,16,.78)', radius: 0.5, weight: 600, pad: 0.35 }); tag.renderOrder = 20; tag.material.depthTest = false; tag.material.userData.mysNoCut = true; root.add(tag);
  const marker = new T.Mesh(new T.RingGeometry(0.22, 0.3, 32), new T.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide })); marker.rotation.x = -PI / 2; marker.position.y = 0.02; marker.userData.noPick = true; root.add(marker);

  /* ── 鏡頭 ── */
  const cam = camCtl(stage);
  const fitFov = () => { const a = (stage.width || 1) / Math.max(1, stage.height || 1); stage.camera.fov = a < 1 ? lerp(60, 48, clamp((a - 0.45) / 0.55, 0, 1)) : 46; stage.camera.updateProjectionMatrix(); };
  let wasPort = null;
  stage.on('resize', () => { fitFov(); const port = (stage.width || 1) < (stage.height || 1); if (wasPort !== null && port !== wasPort && view === 'third') setView('third'); wasPort = port; }); fitFov();
  const inBounds = { min: [x0 + 0.35, 0.4, z0 + 0.35], max: [x1 - 0.35, H - 0.3, z1 - 0.35] };
  cam.bounds = inBounds;
  let view = 'third';
  const setView = (v) => {
    view = v === 'first' || v === 'top' ? v : 'third';
    me.visible = view !== 'first'; tag.visible = view !== 'first';
    cam.bounds = view === 'top' ? null : inBounds; if (coffer) coffer.visible = view !== 'top';   // 俯視要飛到天花板外面往下看（天花板單面朝下，從上面看是透明的）
    if (view === 'third') { const port = (stage.width || 1) < (stage.height || 1); cam.mode = 'orbit'; cam.lim.pitch = [0.12, 1.2]; cam.lim.dist = [2.6, 12]; cam.pitch = port ? 0.5 : 0.4; cam.dist = port ? 7.8 : 6.4; cam.rate = 6; }
    else if (view === 'top') {
      // 俯視當地圖用：距離抓到大致看得到兩側的區域（直式畫面要拉遠一點）
      const a = (stage.width || 1) / Math.max(1, stage.height || 1), tv = Math.tan(stage.camera.fov * PI / 360);
      cam.mode = 'orbit'; cam.lim.pitch = [0.9, 1.52]; cam.lim.dist = [8, 32]; cam.pitch = 1.3; cam.dist = clamp(Math.max(12 / (tv * a), 10.5 / tv), 18, 28); cam.yaw = 0; cam.rate = 4;
    }
    else { cam.mode = 'eye'; cam.lyaw = me.rotation.y + PI; cam.lpitch = -0.08; cam.rate = 10; }
    cam.clampAll();
  };
  setView('third'); wasPort = (stage.width || 1) < (stage.height || 1);
  cam.target.set(me.position.x, 1.1, me.position.z); cam.snap();

  /* ── 走路 ── */
  // zone＝現在站在哪個區域（隨時更新、不觸發）；fired＝上次停下來時通知過（或 go 抵達）的區域；mode：user＝自己點地板／家具，go＝程式叫的，sign＝點招牌（已經先觸發過）
  const mv = { path: [], speed: 2.6, res: null, stuck: 0, last: V3(), zone: null, fired: null, mode: 'user', moving: false };
  const free = (x, z, r) => {
    r = r || 0.32;
    x = clamp(x, x0 + 0.4, x1 - 0.4); z = clamp(z, z0 + 0.4, z1 - 0.4);
    for (let it = 0; it < 3; it++) {
      for (const c of obst.circles) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m) { const k = d > 1e-4 ? m / d : 1; x = c.x + (d > 1e-4 ? dx : 1) * k; z = c.z + (d > 1e-4 ? dz : 0) * k; } }
      for (const b of obst.boxes) { if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) { const dl = x - (b.x0 - r), dr = b.x1 + r - x, dn = z - (b.z0 - r), ds = b.z1 + r - z, m = Math.min(dl, dr, dn, ds); if (m === dl) x = b.x0 - r; else if (m === dr) x = b.x1 + r; else if (m === dn) z = b.z0 - r; else z = b.z1 + r; } }
    }
    return [clamp(x, x0 + 0.4, x1 - 0.4), clamp(z, z0 + 0.4, z1 - 0.4)];
  };
  // 找路：圓形和方形障礙物周圍放一圈路點，路點之間直線不撞到東西就連起來，用最短路走（只建一次）；找不到才直接走直線
  const CLR = 0.3;
  const segOK = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    for (const c of obst.circles) { const t = L2 < 1e-6 ? 0 : clamp(((c.x - ax) * dx + (c.z - az) * dz) / L2, 0, 1); if (Math.hypot(ax + dx * t - c.x, az + dz * t - c.z) < c.r + CLR) return false; }
    for (const q of obst.boxes) {   // 線段和放大的方框（Liang–Barsky）
      let t0 = 0, t1 = 1; const bx0 = q.x0 - CLR, bx1 = q.x1 + CLR, bz0 = q.z0 - CLR, bz1 = q.z1 + CLR, P = [-dx, dx, -dz, dz], Q = [ax - bx0, bx1 - ax, az - bz0, bz1 - az]; let hit = true;
      for (let i = 0; i < 4; i++) { if (Math.abs(P[i]) < 1e-9) { if (Q[i] < 0) { hit = false; break; } } else { const r = Q[i] / P[i]; if (P[i] < 0) { if (r > t1) { hit = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { hit = false; break; } if (r < t1) t1 = r; } } }
      if (hit && t0 <= t1) return false;
    }
    return true;
  };
  let NAV = null;
  const navBuild = () => {
    const pts = [], inside = (x, z) => x > x0 + 0.4 && x < x1 - 0.4 && z > z0 + 0.4 && z < z1 - 0.4;
    const clear = (x, z) => obst.circles.every((c) => Math.hypot(x - c.x, z - c.z) >= c.r + CLR + 0.05) && obst.boxes.every((q) => !(x > q.x0 - CLR - 0.05 && x < q.x1 + CLR + 0.05 && z > q.z0 - CLR - 0.05 && z < q.z1 + CLR + 0.05));
    const add = (x, z) => { if (inside(x, z) && clear(x, z)) pts.push([x, z]); };
    obst.circles.forEach((c) => { for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, m = c.r + CLR + 0.22; add(c.x + Math.cos(a) * m, c.z + Math.sin(a) * m); } });
    obst.boxes.forEach((q) => { const m = CLR + 0.2; add(q.x0 - m, q.z0 - m); add(q.x1 + m, q.z0 - m); add(q.x0 - m, q.z1 + m); add(q.x1 + m, q.z1 + m); });
    const adj = pts.map(() => []);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (segOK(pts[i][0], pts[i][1], pts[j][0], pts[j][1])) { const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); adj[i].push([j, d]); adj[j].push([i, d]); }
    NAV = { pts, adj };
  };
  const route = (fx, fz, tx, tz) => {
    if (segOK(fx, fz, tx, tz)) return [[tx, tz]];
    if (!NAV) navBuild();
    const { pts, adj } = NAV, n = pts.length, S = n, G = n + 1, P = pts.concat([[fx, fz], [tx, tz]]);
    const ext = (k) => (k < n ? adj[k] : []).slice();
    const link = (k) => { const out = []; for (let i = 0; i < n; i++) if (segOK(P[k][0], P[k][1], pts[i][0], pts[i][1])) out.push([i, Math.hypot(P[k][0] - pts[i][0], P[k][1] - pts[i][1])]); return out; };
    const sL = link(S), gL = link(G), toG = new Map(gL.map(([i, d]) => [i, d]));
    const dist = new Float64Array(n + 2).fill(1e9), prev = new Int32Array(n + 2).fill(-1), done = new Uint8Array(n + 2);
    dist[S] = 0;
    for (;;) {   // Dijkstra（點不多，直接掃）
      let u = -1, bd = 1e9; for (let i = 0; i < n + 2; i++) if (!done[i] && dist[i] < bd) { bd = dist[i]; u = i; }
      if (u < 0 || u === G) break; done[u] = 1;
      const nb = u === S ? sL : ext(u); if (u < n && toG.has(u)) nb.push([G, toG.get(u)]);
      for (const [v, d] of nb) if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = u; }
    }
    if (prev[G] < 0) return [[tx, tz]];
    const out = []; for (let k = G; k !== S && k >= 0; k = prev[k]) out.unshift(P[k]);
    return out;
  };
  const walkTo = (x, z, mode) => {
    const f = free(x, z);
    if (mv.res) { const r = mv.res; mv.res = null; r(false); }
    mv.path = route(me.position.x, me.position.z, f[0], f[1]); mv.stuck = 0; mv.mode = mode || 'user'; mv.moving = true;
    marker.position.x = f[0]; marker.position.z = f[1]; marker.material.opacity = 0.9; marker.scale.setScalar(1);
    return new Promise((res) => { mv.res = res; });
  };
  const fireZone = (id) => { mv.fired = id; try { onZone(id); } catch (e) { warn(e); } };
  const zoneAt = (x, z) => { for (const q of ZONES) if (Math.hypot(x - q.c[0], z - q.c[1]) < q.r) return q.id; return null; };
  const enterZone = (id) => { snd.wake(); const z = ZMAP[id]; if (!z) return; fireZone(z.id); walkTo(z.stand[0], z.stand[1], 'sign'); };

  /* ── 點擊 ── */
  const snd = audioKit(opts.sound !== false);
  stage.on('tap', (e) => {
    snd.wake();
    const hit = stage.pick(e.x, e.y, pickables);
    if (hit && hit.object.userData.zone) {
      const z = ZMAP[hit.object.userData.zone];
      if (hit.object.userData.sign || view === 'top') { enterZone(z.id); return; }
      walkTo(z.stand[0], z.stand[1]); return;
    }
    const p = stage.pointOnPlane(e.x, e.y, 0);
    if (p && p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) walkTo(p.x, p.z);
  });
  let hoverQ = null;
  stage.on('hover', (e) => { hoverQ = e; });

  /* ── 每幀 ── */
  const tmp = V3(), camQ = new T.Quaternion();
  let signGlow = 0, t0 = 0;
  stage.add((dt, t) => {
    t0 = t;
    // 移動
    let spd = 0;
    if (mv.path.length) {
      const [tx, tz] = mv.path[0], dx = tx - me.position.x, dz = tz - me.position.z, d = Math.hypot(dx, dz);
      if (d < 0.08) { mv.path.shift(); if (!mv.path.length) { me.position.x = tx; me.position.z = tz; if (mv.res) { const r = mv.res; mv.res = null; r(true); } } }   // 最後一點：直接站到目標上
      else {
        const step = Math.min(d, mv.speed * dt), nx = me.position.x + dx / d * step, nz = me.position.z + dz / d * step, f = free(nx, nz);
        const moved = Math.hypot(f[0] - me.position.x, f[1] - me.position.z);
        me.position.x = f[0]; me.position.z = f[1]; spd = clamp(moved / Math.max(1e-4, mv.speed * dt), 0, 1);
        const want = Math.atan2(dx, dz); me.rotation.y += wrapPi(want - me.rotation.y) * smoothK(W3D.reduced ? 30 : 10, dt);
        if (moved < step * 0.2) { mv.stuck += dt; if (mv.stuck > 0.6) { mv.path.shift(); mv.stuck = 0; if (!mv.path.length && mv.res) { const r = mv.res; mv.res = null; r(false); } } } else mv.stuck = 0;
      }
    }
    me.setWalk(spd);
    // 區域
    // 只在停下來時判定：自己走過去的才通知，而且同一區域不重複；路過不算
    const inZ = zoneAt(me.position.x, me.position.z); mv.zone = inZ;
    if (mv.moving && !mv.path.length) {
      mv.moving = false;
      if (mv.mode === 'user') { if (inZ && inZ !== mv.fired) fireZone(inZ); else if (!inZ) mv.fired = null; }
      else mv.fired = inZ;
    }
    // 接待員看著玩家
    me.headWorld(tmp); npc.look(Math.hypot(me.position.x - npc.position.x, me.position.z - npc.position.z) < 6 ? tmp : null);
    npc.update(dt); me.update(dt);
    // 名牌、目的地圈
    tag.position.set(me.position.x, me.position.y + 1.72, me.position.z); stage.camera.getWorldQuaternion(camQ); tag.quaternion.copy(camQ);
    if (marker.material.opacity > 0) { marker.material.opacity = Math.max(0, marker.material.opacity - dt * (mv.path.length ? 0.4 : 1.6)); marker.scale.setScalar(1 + (W3D.reduced ? 0 : Math.sin(t * 6) * 0.08)); }
    marker.visible = marker.material.opacity > 0.01;
    // 招牌呼吸、銀幕閃爍
    const sm = pal.get('signs'); signGlow += ((mv.zone ? 0.85 : 0.55) - signGlow) * smoothK(3, dt); sm.emissiveIntensity = signGlow;
    if (screenMat) screenMat.emissiveIntensity = 1.0 + (W3D.reduced ? 0 : (n1(t * 9) - 0.5) * 0.18);
    // 鏡頭
    if (view === 'first') { me.headWorld(cam.eye); if (spd > 0.05) cam.lyaw += wrapPi(me.rotation.y + PI - cam.lyaw) * smoothK(4, dt); }
    else if (view === 'top') cam.target.set(clamp(me.position.x, -3, 3), 0, clamp(me.position.z, -2, 1.5));   // 俯視：大致看整個大廳，人一直在畫面裡
    else cam.target.set(me.position.x, 1.15, me.position.z);
    cam.update(dt);
    cutP.set(me.position.x, 0.95, me.position.z); stage.camera.updateMatrixWorld(); CUT.circle(stage.camera, cutP, 1.6, view !== 'first');
    layoutLabels();
    // 滑鼠移到招牌、家具上：游標變手指
    if (hoverQ) { const h = stage.pick(hoverQ.x, hoverQ.y, pickables); stage.canvas.style.cursor = h ? 'pointer' : 'default'; hoverQ = null; }
  });

  /* ── 區域名牌：疊在 canvas 上的 HTML 按鈕。畫面內的浮在區域上方；畫面外的貼在邊緣，箭頭指方向。點了就觸發 onZone 並走過去 ── */
  const LI = opts.labelInset, LIn = (k) => Math.max(0, +(typeof LI === 'number' ? LI : (LI && LI[k])) || 0);
  const LB = { on: opts.labels !== false, list: [], lay: null, inset: { t: LIn('top'), r: LIn('right'), b: LIn('bottom'), l: LIn('left') } };
  if (LB.on) {
    if (!document.getElementById('mys3d-css')) {
      const css = document.createElement('style'); css.id = 'mys3d-css';
      // 每一條都加 !important：外層頁面常會把 button 的樣式整個清掉（例如 #app button { background:none }）
      const I = (r) => r.replace(/;/g, ' !important;');
      css.textContent = '.mys3d-lay{' + I('position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2;') + '}'
        + '.mys3d-lay .mys3d-zl{' + I('position:absolute;left:0;top:0;pointer-events:auto;display:flex;align-items:center;gap:5px;margin:0;padding:5px 10px;border-radius:999px;border:1px solid rgba(217,178,106,.7);background:rgba(36,7,14,.84);color:#f6e6c4;font:600 12px/1.25 ' + SANS + ';letter-spacing:.04em;white-space:nowrap;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.45);opacity:1;text-shadow:none;') + '-webkit-tap-highlight-color:transparent;will-change:transform;transition:background .2s,color .2s,opacity .2s}'
        + '.mys3d-lay .mys3d-zl:hover,.mys3d-lay .mys3d-zl:focus-visible{' + I('background:rgba(120,24,40,.92);outline:none;') + '}'
        + '.mys3d-lay .mys3d-zl.cur{' + I('background:rgba(217,178,106,.95);color:#2a0710;border-color:#f6e6c4;') + '}'
        + '.mys3d-lay .mys3d-zl .ar{' + I('display:none;flex:none;box-sizing:content-box;width:9px;height:11px;padding:0;border:0;background:currentColor;-webkit-clip-path:polygon(50% 0,100% 50%,66% 50%,66% 100%,34% 100%,34% 50%,0 50%);clip-path:polygon(50% 0,100% 50%,66% 50%,66% 100%,34% 100%,34% 50%,0 50%);opacity:.9;') + '}'   // 有箭桿的箭頭：轉到哪個方向都看得出指哪裡
        + '.mys3d-lay .mys3d-zl.edge{' + I('padding:4px 9px;font-size:11px;opacity:.92;') + '}.mys3d-lay .mys3d-zl.edge .ar{' + I('display:block;') + '}'
        + '@media (prefers-reduced-motion: reduce){.mys3d-lay .mys3d-zl{transition:none}}';
      document.head.appendChild(css);
    }
    LB.lay = document.createElement('div'); LB.lay.className = 'mys3d-lay'; el.appendChild(LB.lay);
    ZONES.forEach((z) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mys3d-zl'; b.dataset.zone = z.id; b.setAttribute('aria-label', '前往' + z.name);
      const ar = document.createElement('span'); ar.className = 'ar'; const tx = document.createElement('span'); tx.textContent = z.name; b.append(ar, tx);
      const stop = (e) => e.stopPropagation();
      b.addEventListener('pointerdown', stop); b.addEventListener('pointerup', stop); b.addEventListener('wheel', stop, { passive: true });
      b.addEventListener('click', (e) => { e.stopPropagation(); enterZone(z.id); });
      LB.lay.appendChild(b);
      LB.list.push({ z, b, ar, w: 0, h: 0, x: -999, y: -999, edge: null, cur: null, anchor: V3(z.c[0], z.id === 'reception' ? 2.05 : 1.9, z.c[1]) });
    });
    cleanup.push(() => { if (LB.lay && LB.lay.parentNode) LB.lay.parentNode.removeChild(LB.lay); });
  }
  const pv = V3(), cw = V3();
  // 一維排開：pos 是中心點，sz 是長度，排在 [lo, hi] 之間不重疊
  function pack1(arr, lo, hi, gap) {
    arr.sort((a, b) => a.p - b.p);
    for (let i = 0; i < arr.length; i++) { const a = arr[i]; a.p = Math.max(a.p, lo + a.s / 2); if (i) a.p = Math.max(a.p, arr[i - 1].p + (arr[i - 1].s + a.s) / 2 + gap); }
    for (let i = arr.length - 1; i >= 0; i--) { const a = arr[i]; a.p = Math.min(a.p, hi - a.s / 2); if (i < arr.length - 1) a.p = Math.min(a.p, arr[i + 1].p - (arr[i + 1].s + a.s) / 2 - gap); }
    for (let i = 0; i < arr.length; i++) { const a = arr[i]; a.p = Math.max(a.p, lo + a.s / 2); }
  }
  function layoutLabels() {
    if (!LB.on) return;
    const W = stage.width || el.clientWidth, H = stage.height || el.clientHeight, cam3 = stage.camera, M = 8, I = LB.inset;
    const X0 = M + I.l, X1 = W - M - I.r, Y0 = M + I.t, Y1 = H - M - I.b, cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
    cam3.updateMatrixWorld(); cam3.getWorldPosition(cw);
    const items = LB.list.map((L) => {
      if (!L.w) { L.w = L.b.offsetWidth || 80; L.h = L.b.offsetHeight || 24; }
      pv.copy(L.anchor).applyMatrix4(cam3.matrixWorldInverse); const behind = pv.z > -0.1;
      pv.copy(L.anchor).project(cam3);
      let x = (pv.x * 0.5 + 0.5) * W, y = (-pv.y * 0.5 + 0.5) * H - L.h / 2;   // x, y＝名牌中心（名牌浮在錨點上方）
      if (behind) { x = W - x; y = H - y; }
      let edge = null, ang = 0;
      const inside = !behind && x > 0 && x < W && y > -L.h / 2 && y < H + L.h / 2;   // 只差一點點出界的也算畫面內，貼邊放
      if (inside) { x = clamp(x, X0 + L.w / 2, X1 - L.w / 2); y = clamp(y, Y0 + L.h / 2, Y1 - L.h / 2); }
      else {
        let dx = x - cx, dy = y - cy; if (behind && Math.abs(dy) < 1) dy = H;
        if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = 1;
        const hw = Math.max(1, (X1 - X0) / 2 - L.w / 2), hh = Math.max(1, (Y1 - Y0) / 2 - L.h / 2), kx = hw / Math.max(1e-3, Math.abs(dx)), ky = hh / Math.max(1e-3, Math.abs(dy)), k = Math.min(kx, ky);
        x = cx + dx * k; y = cy + dy * k; ang = Math.atan2(dx, -dy);
        edge = kx <= ky ? (dx < 0 ? 'l' : 'r') : (dy < 0 ? 't' : 'b');
      }
      return { L, x, y, edge, ang, d: L.anchor.distanceTo(cw), cur: mv.zone === L.z.id };
    });
    // 邊緣的：同一邊的沿著邊排開；上下兩排有東西時，左右兩排讓出角落
    const grp = { l: [], r: [], t: [], b: [] }; items.forEach((it) => { if (it.edge) grp[it.edge].push(it); });
    const rowH = (g) => g.reduce((m, it) => Math.max(m, it.L.h), 0);
    const yLo = Y0 + (grp.t.length ? rowH(grp.t) + 4 : 0), yHi = Y1 - (grp.b.length ? rowH(grp.b) + 4 : 0);
    ['l', 'r'].forEach((k) => { const a = grp[k].map((it) => ({ it, p: it.y, s: it.L.h })); pack1(a, yLo, yHi, 4); a.forEach((q) => { q.it.y = q.p; }); });
    ['t', 'b'].forEach((k) => { const a = grp[k].map((it) => ({ it, p: it.x, s: it.L.w })); pack1(a, X0, X1, 6); a.forEach((q) => { q.it.x = q.p; }); });
    const placed = items.filter((it) => it.edge).map((it) => ({ x: it.x, y: it.y, w: it.L.w, h: it.L.h }));
    // 畫面內的：目前所在區域優先，其次近的；疊到就往上推（頂到上緣改往下）
    items.filter((it) => !it.edge).sort((a, b) => (b.cur - a.cur) || (a.d - b.d)).forEach((it) => {
      const L = it.L; let x = it.x, y = it.y, dir = -1;
      for (let k = 0; k < 8; k++) {
        const hit = placed.find((r) => Math.abs(r.x - x) < (r.w + L.w) / 2 + 4 && Math.abs(r.y - y) < (r.h + L.h) / 2 + 3); if (!hit) break;
        let ny = hit.y + dir * ((hit.h + L.h) / 2 + 4);
        if (ny < Y0 + L.h / 2 || ny > Y1 - L.h / 2) { dir = -dir; ny = hit.y + dir * ((hit.h + L.h) / 2 + 4); }
        y = clamp(ny, Y0 + L.h / 2, Y1 - L.h / 2);
      }
      it.y = y; placed.push({ x, y, w: L.w, h: L.h });
    });
    items.forEach((it) => {
      const L = it.L, x = it.x, y = it.y + L.h / 2, e = !!it.edge;   // L.x/L.y 存的是左右中心、下緣
      if (Math.abs(x - L.x) > 0.4 || Math.abs(y - L.y) > 0.4) { L.x = x; L.y = y; L.b.style.transform = 'translate(' + (x - L.w / 2).toFixed(1) + 'px,' + (y - L.h).toFixed(1) + 'px)'; }
      if (L.edge !== e) { L.edge = e; L.b.classList.toggle('edge', e); L.w = 0; }
      if (e) L.ar.style.transform = 'rotate(' + it.ang.toFixed(2) + 'rad)';
      if (L.cur !== it.cur) { L.cur = it.cur; L.b.classList.toggle('cur', it.cur); }
    });
  }
  // 剖面：鏡頭和自己之間的牆、柱子、家具用網點挖空
  const CUT = makeCut(); CUT.patchTree(root);
  stage.on('quality', () => CUT.patchTree(root));
  const cutP = V3();

  /* ── 準備好 ── */
  let disposed = false;
  const ready = (async () => {
    const glb = await detP;
    if (disposed) return false;
    finalizeStatic(glb); if (veil) veil.done();
    if (W3D.gpu.soft) stage.start();
    await stage.warm();
    if (disposed) return false;
    if (view === 'third') { const port = (stage.width || 1) < (stage.height || 1); if (port !== wasPort) { setView('third'); cam.snap(); } wasPort = port; }
    try { onReady(); } catch (e) { warn(e); }
    return true;
  })();
  const ctl = {
    stage, ready, zones: ZONES.map((z) => ({ id: z.id, name: z.name, en: z.en })),
    get zone() { return mv.zone; }, get view() { return view; },
    where() { return { x: me.position.x, z: me.position.z, zone: mv.zone }; },
    go(zoneId) { const z = ZMAP[zoneId]; if (!z) { warn('沒有這個區域：' + zoneId); return Promise.resolve(false); } return walkTo(z.stand[0], z.stand[1], 'go'); },
    setView(v) { setView(v); return ctl; },
    get detail() { return detail; },
    _debug: { me, npc, cam, mv, obst, pickables, CUT, get glb() { return detail; }, get walking() { return mv.moving || mv.path.length > 0; },
      // 區域名牌（HTML 按鈕）
      label(id) { const L = LB.list.find((q) => q.z.id === id); return L ? L.b : null; },
      labels() { return LB.list.map((L) => { const r = L.b.getBoundingClientRect(); return { id: L.z.id, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, edge: !!L.edge }; }); },
      // 地板上一點在頁面上的位置（clientX/Y）
      floorPoint(x, z) { const s = stage.toScreen(V3(x, 0, z)), rc = stage.canvas.getBoundingClientRect(); return { x: rc.left + s.x, y: rc.top + s.y, visible: !!s.visible }; },
      zoneAt, free, route, ZONES,
      signPoint(id) { const z = ZMAP[id]; if (!z) return null; const s = stage.toScreen(V3(z.sign[0], z.sign[1], z.sign[2])), rc = stage.canvas.getBoundingClientRect(); return { x: rc.left + s.x, y: rc.top + s.y, visible: !!s.visible }; } },
    dispose() {
      if (disposed) return; disposed = true;
      if (veil) veil.done();
      if (mv.res) { const r = mv.res; mv.res = null; r(false); }
      cleanup.forEach((f) => { try { f(); } catch (e) { /* 略過 */ } });
      if (me.cancelVRM) me.cancelVRM();
      snd.dispose(); stage.dispose();
    }
  };
  return ctl;
}

// 不支援 WebGL2：回傳什麼都不做的控制器（呼叫端應先看 MYS3D.supported）
function stub(kind, el) {
  try { if (el) { const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;color:#e8d9c0;font:14px/1.8 ' + SANS; d.textContent = '這個裝置沒辦法顯示 3D 場景（不支援 WebGL2）。'; if (getComputedStyle(el).position === 'static') el.style.position = 'relative'; el.appendChild(d); } } catch (e) { /* 略過 */ }
  const p = Promise.resolve(false);
  const c = { error: 'W3D_NO_WEBGL', ready: p, stage: null, go: () => p, goArea: () => p, setView: () => c, setProps: () => c, highlight: () => c, speak: () => c, setPhase: () => c, fx: () => p, setHorror: () => c, layout: () => ({ seats: [] }), dispose: noop };
  return c;
}

/* ═══════════════════════════════════════════ 推理包廂 ═══════════════════════════════════════════ */
const PROP_KINDS = ['chair', 'script', 'photo', 'phone', 'drawer', 'computer', 'recorder', 'door', 'whiteboard', 'ballot', 'item'];
const WALL_KINDS = { chair: 1, drawer: 1, computer: 1, door: 1, whiteboard: 1 };
const PHASES = {
  intro: { hemi: 1, key: 1, lamp: 1, exp: 1, fog: 1 },
  read: { hemi: 0.9, key: 0.85, lamp: 1.25, exp: 1, fog: 1 },
  search: { hemi: 1.45, key: 1.35, lamp: 1.2, exp: 1.12, fog: 0.75 },
  discuss: { hemi: 0.95, key: 0.85, lamp: 1.15, exp: 1, fog: 1 },
  vote: { hemi: 0.5, key: 0.4, lamp: 0.55, exp: 0.95, fog: 1.2, spot: 'ballot' },
  reveal: { hemi: 0.6, key: 0.55, lamp: 0.7, exp: 0.95, fog: 1.2 },
  ending: { hemi: 0.22, key: 0.15, lamp: 0.3, exp: 0.72, fog: 1.6 },
  default: { hemi: 1, key: 1, lamp: 1, exp: 1, fog: 1 }
};
const MOODS = {
  normal: { hemi: 1, key: 1, lamp: 1, fog: 1, tint: null, weather: 1 },
  calm: { hemi: 1.12, key: 1.1, lamp: 1.05, fog: 0.85, tint: '#ffe2bc', weather: 0.5 },
  tense: { hemi: 0.78, key: 0.7, lamp: 0.9, fog: 1.25, tint: '#ffb48a', weather: 1.3 },
  storm: { hemi: 0.62, key: 0.55, lamp: 0.85, fog: 1.45, tint: '#a9b9ff', weather: 2.2, lightning: true },
  alarm: { hemi: 0.5, key: 0.4, lamp: 1.1, fog: 1.1, tint: '#ff2a2a', pulse: true, weather: 1 },
  blackout: { hemi: 0.14, key: 0.06, lamp: 0.02, fog: 1.7, tint: '#7f8cff', weather: 1 },
  dawn: { hemi: 1.28, key: 1.3, lamp: 0.6, fog: 0.8, tint: '#ffc9d6', weather: 0.4 },
  cold: { hemi: 0.85, key: 0.9, lamp: 0.75, fog: 1.55, tint: '#a6d0ff', weather: 1.6 },
  broadcast: { hemi: 0.9, key: 0.85, lamp: 1.0, fog: 1, tint: '#fff0d2', chime: true, weather: 1 }
};
const META_LINES = ['這只是一場遊戲？', '你一直在看著我們', '不要相信劇本', '第四面牆 ▒▒▒ 已破損', '你也是嫌疑人', 'ERROR：角色不存在', '螢幕外的你，是誰？'];

// ── 道具用的小貼圖 ──
function scriptCover(label, color) {
  const c = cv(256, 352), x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 352); g.addColorStop(0, shade(color, 1.1)); g.addColorStop(1, shade(color, 0.6)); x.fillStyle = g; x.fillRect(0, 0, 256, 352);
  x.strokeStyle = '#d9b26a'; x.lineWidth = 6; x.strokeRect(14, 14, 228, 324); x.lineWidth = 2; x.strokeRect(24, 24, 208, 304);
  x.fillStyle = '#f0d28a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '700 56px ' + SERIF; x.fillText('劇本', 128, 120);
  x.font = '500 16px ' + SANS; x.fillText('S C R I P T', 128, 164);
  fitText(x, label || '', 200, 30, 600, SERIF); x.fillText(label || '', 128, 250);
  x.beginPath(); x.arc(128, 300, 10, 0, TAU); x.fill();
  return texOf(c);
}
// 兩張圖並排成一張（劇本封面＋內頁、照片正面＋背面），一個材質就畫得完
function pairCanvas(a, b, w, h) { const c = cv(w * 2, h), x = c.getContext('2d'); x.drawImage(a.image, 0, 0, w, h); x.drawImage(b.image, w, 0, w, h); return texOf(c); }
function coverPair(label, color) { const a = scriptCover(label, color), t = pairCanvas(a, pageTex(), 256, 352); a.dispose(); return t; }
function photoPair(label) { const a = photoTex(label, 1, false), b = photoTex(label, 2, true), t = pairCanvas(a, b, 256, 312); a.dispose(); b.dispose(); return t; }
// 劇本封面：上面＝封面（圖左半）、下面＝內頁（圖右半）、四個薄邊取封面邊框的顏色
function coverGeo() {
  const g = new T.BoxGeometry(0.21, 0.004, 0.29), uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    if (f === 2) uv.setX(i, uv.getX(i) * 0.5);
    else if (f === 3) uv.setX(i, 0.5 + uv.getX(i) * 0.5);
    else uv.setXY(i, 0.012, 0.985);
  }
  return g;
}
// 照片：正面（圖左半）＋背面（圖右半）合成一個幾何
function photoGeo() {
  const a = new T.PlaneGeometry(0.13, 0.158).translate(0, 0.079, 0.0015), b = new T.PlaneGeometry(0.13, 0.158).translate(0, 0.079, 0.0015).rotateY(PI);
  uvRect(a, 0, 0, 0.5, 1); uvRect(b, 0.5, 0, 1, 1);
  const g = T.mergeGeometries([a, b]); a.dispose(); b.dispose(); return g;
}
function pageTex() {
  return ctex('page', 256, 352, (x) => {
    x.fillStyle = '#f4ecdc'; x.fillRect(0, 0, 256, 352); x.fillStyle = '#5a2a2a'; x.font = '700 22px ' + SERIF; x.textAlign = 'left'; x.fillText('第一幕', 26, 44);
    const r = rng(4); x.fillStyle = 'rgba(60,40,40,.55)'; for (let i = 0; i < 15; i++) x.fillRect(26, 70 + i * 18, 120 + r() * 90, 4);
  }, { repeat: false });
}
function photoTex(label, seed, back) {
  const c = cv(256, 312), x = c.getContext('2d'), r = rng(hashStr(label || 'p') + seed);
  if (back) {
    x.fillStyle = '#efe6d4'; x.fillRect(0, 0, 256, 312); x.strokeStyle = 'rgba(40,40,90,.75)'; x.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) { x.beginPath(); let y = 70 + i * 30; x.moveTo(28, y); for (let k = 0; k < 14; k++) x.lineTo(28 + k * 14, y + Math.sin(k * 1.7 + i) * 3 + (r() - 0.5) * 3); x.stroke(); }
    x.fillStyle = 'rgba(40,40,90,.85)'; x.font = '600 22px ' + SERIF; x.fillText(['1998.11.03', '午夜 0:17', '別相信他', '他在說謊'][Math.floor(r() * 4)], 40, 46);
    x.strokeStyle = 'rgba(190,20,40,.8)'; x.lineWidth = 3; x.beginPath(); x.ellipse(170, 250, 50, 26, -0.2, 0, TAU); x.stroke();
  } else {
    x.fillStyle = '#f6f2ea'; x.fillRect(0, 0, 256, 312);
    const g = x.createLinearGradient(0, 18, 0, 236); const h = r() * 360; g.addColorStop(0, 'hsl(' + h + ',25%,22%)'); g.addColorStop(1, 'hsl(' + ((h + 30) % 360) + ',30%,48%)'); x.fillStyle = g; x.fillRect(18, 18, 220, 218);
    x.fillStyle = 'rgba(255,230,190,.7)'; x.beginPath(); x.arc(60 + r() * 140, 60, 16, 0, TAU); x.fill();
    x.fillStyle = 'rgba(10,8,14,.9)';
    if (r() > 0.5) { x.fillRect(18, 170, 220, 66); x.beginPath(); x.moveTo(70, 170); x.lineTo(70, 110); x.lineTo(110, 84); x.lineTo(150, 110); x.lineTo(150, 170); x.fill(); x.fillStyle = '#ffcf7a'; x.fillRect(100, 124, 14, 18); }
    else { x.beginPath(); x.ellipse(128, 200, 40, 70, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(128, 116, 30, 0, TAU); x.fill(); x.fillRect(18, 226, 220, 10); }
    x.fillStyle = '#3a3040'; x.textAlign = 'center'; fitText(x, label || '', 210, 26, 600, SERIF); x.fillText(label || '', 128, 276);
  }
  return texOf(c);
}
function phoneTex() {
  return ctex('phone', 160, 320, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, '#1a2440'); g.addColorStop(1, '#3a1a3a'); x.fillStyle = g; x.fillRect(0, 0, 160, 320);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.font = '200 52px ' + SANS; x.fillText('03:17', 80, 90); x.font = '500 13px ' + SANS; x.fillText('11月3日 星期二', 80, 114);
    x.fillStyle = 'rgba(255,255,255,.18)'; rrect(x, 12, 150, 136, 46, 10); x.fill(); x.fillStyle = '#ffffff'; x.textAlign = 'left'; x.font = '600 12px ' + SANS; x.fillText('未接來電 ×3', 22, 170); x.font = '400 11px ' + SANS; x.fillText('「快離開那棟房子」', 22, 187);
  }, { repeat: false });
}
function screenTex(theme) {
  const neon = theme === 'neon';
  return ctex('screen:' + neon, 256, 192, (x) => {
    x.fillStyle = neon ? '#04121a' : '#0a1a10'; x.fillRect(0, 0, 256, 192); const c = neon ? '#5ff3ff' : '#7dff9a';
    x.fillStyle = c; x.font = '600 14px ui-monospace, Menlo, monospace'; x.fillText('> LOGIN: ********', 14, 28); x.fillText('> 檔案：案件_031.doc', 14, 52); x.fillText('> 最後修改 23:41', 14, 76);
    x.globalAlpha = 0.5; for (let i = 0; i < 4; i++) x.fillRect(14, 96 + i * 18, 80 + i * 30, 6); x.globalAlpha = 1; x.fillRect(14, 170, 10, 14);
    x.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 0; y < 192; y += 3) x.fillRect(0, y, 256, 1);
  }, { repeat: false });
}
function boardTex(label) {
  const c = cv(512, 320), x = c.getContext('2d'), r = rng(hashStr(label || 'wb'));
  x.fillStyle = '#f4f6f4'; x.fillRect(0, 0, 512, 320);
  x.fillStyle = '#20304a'; x.font = '700 28px ' + SANS; x.fillText(label || '案件整理', 24, 44);
  x.strokeStyle = '#2050c0'; x.lineWidth = 3; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(110 + i * 150, 150, 42, 0, TAU); x.stroke(); }
  x.fillStyle = '#2a2a2a'; x.font = '600 22px ' + SANS; x.textAlign = 'center'; ['A', 'B', '？'].forEach((s, i) => x.fillText(s, 110 + i * 150, 158));
  x.strokeStyle = '#d0202a'; x.beginPath(); x.moveTo(152, 150); x.lineTo(218, 150); x.moveTo(302, 150); x.lineTo(368, 150); x.stroke();
  x.textAlign = 'left'; x.fillStyle = '#d0202a'; x.font = '600 18px ' + SANS; x.fillText('23:00 → 23:40 ？', 40, 250); x.fillStyle = '#2a2a2a'; x.fillText('凶器：未確認', 300, 250);
  for (let i = 0; i < 3; i++) { x.fillStyle = '#ffffff'; x.save(); x.translate(380 + i * 40, 40 + r() * 20); x.rotate((r() - 0.5) * 0.3); x.fillRect(-20, -14, 40, 32); x.fillStyle = '#5a5a6a'; x.fillRect(-16, -10, 32, 22); x.restore(); x.fillStyle = '#e03030'; x.beginPath(); x.arc(380 + i * 40, 30, 5, 0, TAU); x.fill(); }
  return texOf(c);
}
function tagTex(text, bg, fg) {
  const c = cv(256, 96), x = c.getContext('2d'); x.fillStyle = bg || '#f3e6c4'; rrect(x, 4, 4, 248, 88, 14); x.fill();
  x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; rrect(x, 10, 10, 236, 76, 10); x.stroke();
  x.fillStyle = fg || '#3a1a14'; x.textAlign = 'center'; x.textBaseline = 'middle'; fitText(x, text, 220, 44, 700, SERIF); x.fillText(text, 128, 50);
  return texOf(c);
}
const checkTex = () => ctex('check', 128, 128, (x) => { x.fillStyle = '#2f9e5a'; x.beginPath(); x.arc(64, 64, 58, 0, TAU); x.fill(); x.strokeStyle = '#ffffff'; x.lineWidth = 14; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(36, 66); x.lineTo(56, 86); x.lineTo(94, 44); x.stroke(); }, { repeat: false });
const silhouetteTex = () => ctex('silhouette', 128, 256, (x) => {
  const g = x.createRadialGradient(64, 120, 10, 64, 120, 120); g.addColorStop(0, 'rgba(0,0,0,.95)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = '#000'; x.filter = 'blur(4px)'; x.beginPath(); x.arc(64, 44, 22, 0, TAU); x.fill(); x.beginPath(); x.moveTo(30, 250); x.quadraticCurveTo(26, 90, 64, 70); x.quadraticCurveTo(102, 90, 98, 250); x.fill(); x.filter = 'none';
}, { repeat: false });
const scareTex = () => ctex('scare', 256, 256, (x) => {
  const g = x.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(230,225,220,1)'); g.addColorStop(0.7, 'rgba(120,110,110,.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#050304'; x.beginPath(); x.ellipse(92, 112, 22, 30, 0.2, 0, TAU); x.fill(); x.beginPath(); x.ellipse(164, 112, 22, 30, -0.2, 0, TAU); x.fill(); x.beginPath(); x.ellipse(128, 190, 26, 40, 0, 0, TAU); x.fill();
}, { repeat: false });
const cardTex = (name, o) => {
  o = o || {}; const c = cv(256, 112), x = c.getContext('2d');
  const gold = !!o.reveal;
  x.fillStyle = gold ? '#2a0710' : '#f3ead6'; x.fillRect(0, 0, 256, 112);
  x.strokeStyle = gold ? '#f0d28a' : '#b8954a'; x.lineWidth = 5; x.strokeRect(6, 6, 244, 100);
  x.fillStyle = o.color || '#8c1c2e'; x.fillRect(6, 6, 10, 100);
  x.fillStyle = gold ? '#f6dc9a' : '#2a1418'; x.textAlign = 'center'; x.textBaseline = 'middle'; fitText(x, name, 210, 48, 700, SERIF); x.fillText(name, 134, 58);
  if (o.you) { x.fillStyle = '#b8102a'; x.font = '700 15px ' + SANS; x.fillText('YOU', 222, 22); }
  return texOf(c);
};


/* ═══════════════════════════════════════════ 包廂主題 ═══════════════════════════════════════════ */
const B_TOP = 0.75, B_SEAT = 0.47;
// 動畫用的貼圖要自己一份（快取的那份全站共用，不能直接改 offset）
function ownTex(t, rx, ry) { const c = t.clone(); c.needsUpdate = true; c.wrapS = c.wrapT = T.RepeatWrapping; c.repeat.set(rx || 1, ry || rx || 1); return c; }
const basicVC = () => new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false });
const stdTex = (map, o) => new T.MeshStandardMaterial(Object.assign({ map, roughness: 0.85, metalness: 0 }, o));

/* ── 窗外、海報、招牌（程式畫） ── */
const TX2 = {
  night(kind) {
    return ctex('out:' + kind, 256, 256, (x, W, H) => {
      const r = rng(hashStr(kind)), sky = { river: ['#070a12', '#26324a'], rain: ['#060a16', '#1a2236'], snow: ['#0c1220', '#3a4660'], dusk: ['#2a1640', '#ff9a5a'], city: ['#08041a', '#3a0f4a'] }[kind] || ['#05070f', '#141a2a'];
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
      if (kind === 'dusk') {
        const s = x.createRadialGradient(W * 0.7, H * 0.72, 4, W * 0.7, H * 0.72, 90); s.addColorStop(0, 'rgba(255,236,180,1)'); s.addColorStop(0.15, 'rgba(255,180,110,.8)'); s.addColorStop(1, 'rgba(255,140,90,0)'); x.fillStyle = s; x.fillRect(0, 0, W, H);
        x.fillStyle = '#2a1a2e'; for (let i = 0; i < 9; i++) { const w = 18 + r() * 30, h = 30 + r() * 70; x.fillRect(i * 30 - 5, H - h, w, h); }
        x.strokeStyle = 'rgba(30,20,30,.8)'; x.lineWidth = 1.2; for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(0, 40 + k * 8); x.quadraticCurveTo(W / 2, 70 + k * 8, W, 36 + k * 8); x.stroke(); }
        return;
      }
      if (kind === 'city') {
        for (let i = 0; i < 14; i++) { const w = 14 + r() * 26, h = 60 + r() * 150, bx = i * 19 - 8; x.fillStyle = '#0c0818'; x.fillRect(bx, H - h, w, h); for (let k = 0; k < 18; k++) if (r() > 0.55) { x.fillStyle = r() > 0.5 ? 'rgba(255,60,200,.85)' : r() > 0.5 ? 'rgba(80,240,255,.85)' : 'rgba(255,210,120,.7)'; x.fillRect(bx + 2 + r() * (w - 5), H - h + 4 + r() * (h - 8), 3, 2); } }
        x.fillStyle = 'rgba(255,40,180,.18)'; x.fillRect(0, H - 40, W, 40); return;
      }
      x.fillStyle = 'rgba(220,230,255,.85)'; x.beginPath(); x.arc(W * 0.74, H * 0.22, 12, 0, TAU); x.fill();
      const mg = x.createRadialGradient(W * 0.74, H * 0.22, 8, W * 0.74, H * 0.22, 60); mg.addColorStop(0, 'rgba(200,215,255,.35)'); mg.addColorStop(1, 'rgba(200,215,255,0)'); x.fillStyle = mg; x.fillRect(0, 0, W, H);
      const ground = kind === 'snow' ? '#cfd8ea' : '#05070c';
      x.fillStyle = kind === 'snow' ? '#56627c' : '#0b0f1a'; x.beginPath(); x.moveTo(0, H * 0.7); for (let i = 0; i <= 8; i++) x.lineTo(i * W / 8, H * 0.62 + r() * 30); x.lineTo(W, H); x.lineTo(0, H); x.fill();
      x.fillStyle = ground; x.fillRect(0, H * 0.86, W, H * 0.14);
      for (let i = 0; i < 7; i++) {
        const tx = r() * W, th = 50 + r() * 60, ty = H * 0.9; x.fillStyle = kind === 'snow' ? '#1c2434' : '#020305';
        x.beginPath(); x.moveTo(tx, ty - th); x.lineTo(tx - th * 0.28, ty); x.lineTo(tx + th * 0.28, ty); x.fill();
        if (kind === 'snow') { x.fillStyle = 'rgba(235,242,255,.85)'; for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(tx, ty - th + k * th * 0.22); x.lineTo(tx - th * 0.07 * k, ty - th + k * th * 0.22 + 6); x.lineTo(tx + th * 0.07 * k, ty - th + k * th * 0.22 + 6); x.fill(); } }
      }
      if (kind === 'rain') { x.fillStyle = 'rgba(255,200,120,.9)'; x.fillRect(W * 0.2, H * 0.66, 6, 8); }
      if (kind === 'river') {   // 忘川：霧裡的河、遠處的奈何橋、兩岸的彼岸花與燈籠
        x.fillStyle = '#0a1018'; x.beginPath(); x.moveTo(0, H * 0.58); for (let i = 0; i <= 8; i++) x.lineTo(i * W / 8, H * 0.5 - r() * 26); x.lineTo(W, H); x.lineTo(0, H); x.fill();
        const rv = x.createLinearGradient(0, H * 0.62, 0, H); rv.addColorStop(0, '#22344a'); rv.addColorStop(1, '#0a121c'); x.fillStyle = rv; x.fillRect(0, H * 0.64, W, H * 0.36);
        x.strokeStyle = 'rgba(160,190,220,.35)'; x.lineWidth = 1; for (let i = 0; i < 26; i++) { const yy = H * 0.66 + r() * H * 0.3, xx = r() * W; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx + 10 + r() * 24, yy); x.stroke(); }
        x.strokeStyle = '#1a222c'; x.lineWidth = 9; x.beginPath(); x.arc(W * 0.5, H * 0.78, W * 0.3, PI * 1.08, PI * 1.92); x.stroke();
        x.fillStyle = '#1a222c'; x.fillRect(W * 0.2 - 4, H * 0.6, 8, H * 0.12); x.fillRect(W * 0.8 - 4, H * 0.6, 8, H * 0.12);
        for (let i = 0; i < 7; i++) { const lx = W * (0.24 + i * 0.087), ly = H * 0.7 - Math.sin((i + 0.5) / 7 * PI) * H * 0.2; x.fillStyle = 'rgba(255,120,70,.95)'; x.beginPath(); x.ellipse(lx, ly, 3, 4, 0, 0, TAU); x.fill(); const lg = x.createRadialGradient(lx, ly, 1, lx, ly, 14); lg.addColorStop(0, 'rgba(255,120,70,.45)'); lg.addColorStop(1, 'rgba(255,120,70,0)'); x.fillStyle = lg; x.fillRect(lx - 14, ly - 14, 28, 28); }
        for (let i = 0; i < 70; i++) { const fx = r() * W, fy = H * (0.6 + r() * 0.06) + (r() < 0.5 ? 0 : H * 0.3); x.fillStyle = r() < 0.8 ? 'rgba(220,30,40,.9)' : 'rgba(255,90,80,.9)'; x.fillRect(fx, fy, 2 + r() * 2, 2); }
        const fg = x.createLinearGradient(0, H * 0.4, 0, H * 0.75); fg.addColorStop(0, 'rgba(150,175,200,0)'); fg.addColorStop(0.6, 'rgba(150,175,200,.28)'); fg.addColorStop(1, 'rgba(150,175,200,.05)'); x.fillStyle = fg; x.fillRect(0, 0, W, H);
        return;
      }
    }, { repeat: false });
  },
  rain() { return ctex('fx:rain', 128, 256, (x, W, H) => { x.clearRect(0, 0, W, H); const r = rng(77); for (let i = 0; i < 90; i++) { const px = r() * W, py = r() * H, l = 10 + r() * 22; x.strokeStyle = 'rgba(190,210,255,' + (0.25 + r() * 0.5) + ')'; x.lineWidth = 1; x.beginPath(); x.moveTo(px, py); x.lineTo(px - 2, py + l); x.stroke(); } for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(210,225,255,.35)'; x.beginPath(); x.arc(r() * W, r() * H, 1 + r() * 2, 0, TAU); x.fill(); } }); },
  mist() { return ctex('fx:mist', 256, 128, (x, W, H) => { x.clearRect(0, 0, W, H); const r = rng(91); for (let i = 0; i < 40; i++) { const px = r() * W, py = H * (0.3 + r() * 0.6), rr = 18 + r() * 40, g = x.createRadialGradient(px, py, 2, px, py, rr); g.addColorStop(0, 'rgba(190,210,235,.22)'); g.addColorStop(1, 'rgba(190,210,235,0)'); x.fillStyle = g; for (const dx of [-W, 0, W]) x.fillRect(px - rr + dx, py - rr, rr * 2, rr * 2); } }); },
  snowfx() { return ctex('fx:snow', 256, 256, (x, W, H) => { x.clearRect(0, 0, W, H); const r = rng(55); for (let i = 0; i < 160; i++) { const s = r() < 0.15 ? 2.6 : 1 + r(); x.fillStyle = 'rgba(255,255,255,' + (0.45 + r() * 0.5) + ')'; x.beginPath(); x.arc(r() * W, r() * H, s, 0, TAU); x.fill(); } }); },
  land() {   // 列車窗外：可以一直往旁邊捲的夜景
    return ctex('out:land', 1024, 256, (x, W, H) => {
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#050816'); g.addColorStop(0.7, '#18203a'); g.addColorStop(1, '#0a0c14'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      const r = rng(8); x.fillStyle = '#ffffff'; for (let i = 0; i < 120; i++) { x.globalAlpha = 0.2 + r() * 0.6; x.fillRect(r() * W, r() * H * 0.5, 1.4, 1.4); } x.globalAlpha = 1;
      x.fillStyle = '#e8ecff'; x.beginPath(); x.arc(300, 50, 14, 0, TAU); x.fill();
      const ridge = (y0, amp, c, seed) => { const rr = rng(seed); x.fillStyle = c; x.beginPath(); x.moveTo(0, H); const pts = []; for (let i = 0; i <= 32; i++) pts.push(y0 - rr() * amp); pts[32] = pts[0]; pts.forEach((y, i) => x.lineTo(i * W / 32, y)); x.lineTo(W, H); x.fill(); };
      ridge(150, 60, '#10162a', 3); ridge(190, 30, '#080b16', 5);
      for (let i = 0; i < 40; i++) { x.fillStyle = r() > 0.3 ? 'rgba(255,200,120,.9)' : 'rgba(255,240,210,.9)'; x.fillRect(r() * W, 175 + r() * 40, 2.5, 2); }
      x.fillStyle = '#030408'; for (let i = 0; i < 8; i++) { const px = i * 128 + 40; x.fillRect(px, 70, 4, 186); x.fillRect(px - 14, 80, 32, 3); }
      x.strokeStyle = 'rgba(0,0,0,.8)'; x.lineWidth = 1.5; for (let k = 0; k < 2; k++) { x.beginPath(); for (let i = 0; i <= 8; i++) { const px = i * 128 + 42; if (i === 0) x.moveTo(px, 82 + k * 3); else x.quadraticCurveTo(px - 64, 100 + k * 3, px, 82 + k * 3); } x.stroke(); }
    });
  },
  stone() {
    return ctex('stone', 256, 256, (x, W, H) => {
      x.fillStyle = '#3a3633'; x.fillRect(0, 0, W, H); const r = rng(41);
      for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) { const w = 46 + r() * 10, h = 32 + r() * 6, px = i * 52 + (j % 2) * 26 - 10, py = j * 37; const c = 90 + r() * 50; x.fillStyle = 'rgb(' + (c + 10) + ',' + (c + 4) + ',' + c + ')'; rrect(x, px + 3, py + 3, w - 6, h - 4, 9); x.fill(); x.fillStyle = 'rgba(255,255,255,.08)'; rrect(x, px + 5, py + 4, w - 14, 6, 3); x.fill(); }
    });
  },
  plaid(a, b) {
    return ctex('plaid:' + a + b, 128, 128, (x, W, H) => {
      x.fillStyle = a; x.fillRect(0, 0, W, H); x.globalAlpha = 0.45; x.fillStyle = b; x.fillRect(0, 40, W, 28); x.fillRect(40, 0, 28, H); x.globalAlpha = 0.25; x.fillStyle = '#000'; x.fillRect(0, 100, W, 8); x.fillRect(100, 0, 8, H); x.globalAlpha = 1;
    });
  },
  grate() { return ctex('grate', 128, 128, (x, W, H) => { x.fillStyle = '#121118'; x.fillRect(0, 0, W, H); x.strokeStyle = '#2a2834'; x.lineWidth = 3; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16, H); x.stroke(); x.beginPath(); x.moveTo(0, i * 16); x.lineTo(W, i * 16); x.stroke(); } x.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 8; i++) x.fillRect(i * 16 + 2, 0, 2, H); }); },
  static() { return ctex('static', 128, 128, (x, W, H) => { const im = x.createImageData(W, H), r = rng(3); for (let i = 0; i < W * H; i++) { const v = (r() * 200 + 30) | 0; im.data[i * 4] = v * 0.8; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v * 0.9; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); for (let y = 0; y < H; y += 2) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, y, W, 1); } }); },
  // 監視器畫面：四格（走廊、門口、樓梯、空房），每格 128×96
  cams() {
    return ctex('cams', 512, 96, (x) => {
      ['CAM 01 走廊', 'CAM 02 後門', 'CAM 03 樓梯', 'CAM 04 ▒▒'].forEach((s, i) => {
        x.save(); x.translate(i * 128, 0); const g = x.createLinearGradient(0, 0, 0, 96); g.addColorStop(0, '#1a2a22'); g.addColorStop(1, '#0a120e'); x.fillStyle = g; x.fillRect(0, 0, 128, 96);
        x.strokeStyle = 'rgba(150,255,190,.5)'; x.lineWidth = 1.5; x.beginPath();
        if (i === 0) { x.moveTo(20, 96); x.lineTo(54, 30); x.lineTo(74, 30); x.lineTo(108, 96); x.moveTo(54, 30); x.lineTo(54, 10); x.moveTo(74, 30); x.lineTo(74, 10); }
        else if (i === 1) { x.rect(44, 20, 40, 70); x.moveTo(78, 56); x.arc(76, 56, 2, 0, TAU); }
        else if (i === 2) { for (let k = 0; k < 6; k++) { x.moveTo(20 + k * 14, 90 - k * 12); x.lineTo(34 + k * 14, 90 - k * 12); x.lineTo(34 + k * 14, 78 - k * 12); } }
        else { x.rect(30, 40, 70, 40); x.moveTo(60, 40); x.lineTo(60, 20); }
        x.stroke();
        if (i === 3) { x.fillStyle = 'rgba(0,0,0,.85)'; x.beginPath(); x.ellipse(92, 60, 7, 18, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(92, 38, 6, 0, TAU); x.fill(); }
        x.fillStyle = 'rgba(180,255,200,.85)'; x.font = '600 10px ui-monospace, Menlo, monospace'; x.fillText(s, 6, 12); x.fillStyle = '#ff3030'; x.beginPath(); x.arc(118, 9, 3, 0, TAU); x.fill();
        x.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < 96; y += 3) x.fillRect(0, y, 128, 1);
        x.restore();
      });
    }, { repeat: false });
  },
  // 招牌／海報圖集：每格 256×128，8 格（2 欄 × 4 列）
  boards(theme) {
    const D = {
      hospital: [['第十三病房', '#e9f3ee', '#1f5a44'], ['肅　靜', '#f4f4ee', '#a01a22'], ['病歷室', '#e9f3ee', '#1f5a44'], ['護理站', '#e9f3ee', '#1f5a44'], ['禁止進入', '#f6e04a', '#1a1a1a'], ['手術中', '#2a0a0a', '#ff4040'], ['ICU', '#e9f3ee', '#1f5a44'], ['出口', '#1f8a4c', '#ffffff']],
      manor: [['霧宅', '#2a0710', '#f0d28a'], ['1931', '#2a0710', '#f0d28a'], ['書房', '#2a0710', '#f0d28a'], ['酒窖', '#2a0710', '#f0d28a'], ['奠', '#f4f2ec', '#1a1a1a'], ['靈堂', '#141414', '#f4f2ec'], ['', '#000', '#000'], ['出口', '#1f8a4c', '#ffffff']],
      rabbit: [['白兔馬戲團', '#f7d7e2', '#8a1c3a'], ['售票處', '#fff3c4', '#8a1c3a'], ['TICKET', '#8a1c3a', '#fff3c4'], ['旋轉木馬', '#f7d7e2', '#4a1d6a'], ['鏡之屋', '#2a1440', '#ffd0f0'], ['今晚 0 點', '#fff3c4', '#8a1c3a'], ['★', '#8a1c3a', '#ffd84a'], ['出口', '#1f8a4c', '#ffffff']],
      train: [['永夜號', '#141a30', '#f3d79a'], ['餐車 3', '#141a30', '#f3d79a'], ['禁菸', '#f3ecd8', '#a01a22'], ['臥鋪車', '#141a30', '#f3d79a'], ['', '#000', '#000'], ['', '#000', '#000'], ['', '#000', '#000'], ['出口', '#1f8a4c', '#ffffff']],
      neon: [['新霓', '#000000', '#ff3ad8'], ['24H', '#000000', '#4af6ff'], ['偵探社', '#000000', '#ffd84a'], ['BAR', '#000000', '#ff5a5a'], ['ACCESS', '#000000', '#4af6ff'], ['危險', '#000000', '#ff3a3a'], ['DATA', '#000000', '#9aff5a'], ['出口', '#000000', '#3aff8a']],
      school: [['三年二班', '#f3ecd8', '#2a2a2a'], ['保健室', '#f3ecd8', '#2a6a4a'], ['值日生', '#f3ecd8', '#2a2a2a'], ['安靜', '#f3ecd8', '#a01a22'], ['', '#000', '#000'], ['', '#000', '#000'], ['', '#000', '#000'], ['出口', '#1f8a4c', '#ffffff']],
      snow: [['雪見山莊', '#3a2414', '#f3e2c4'], ['小心滑倒', '#f3e2c4', '#3a2414'], ['倉庫', '#3a2414', '#f3e2c4'], ['', '#000', '#000'], ['', '#000', '#000'], ['', '#000', '#000'], ['', '#000', '#000'], ['出口', '#1f8a4c', '#ffffff']],
      river: [['忘川', '#10161c', '#ff8a6a'], ['孟婆茶', '#2a0a0c', '#f3d79a'], ['奈何橋', '#10161c', '#e8e0d0'], ['渡口', '#10161c', '#ff8a6a'], ['回頭是岸', '#2a0a0c', '#f3d79a'], ['', '#000', '#000'], ['', '#000', '#000'], ['出口', '#1f8a4c', '#ffffff']]
    }[theme] || [];
    const neon = theme === 'neon';
    return ctex('boards:' + theme, 512, 512, (x) => {
      x.clearRect(0, 0, 512, 512);
      D.forEach((d, i) => {
        if (!d[0]) return; const ox = (i % 2) * 256, oy = Math.floor(i / 2) * 128;
        x.save(); x.translate(ox, oy);
        if (neon) { x.fillStyle = '#05030a'; rrect(x, 6, 6, 244, 116, 14); x.fill(); x.strokeStyle = d[2]; x.lineWidth = 5; x.shadowColor = d[2]; x.shadowBlur = 16; rrect(x, 14, 14, 228, 100, 12); x.stroke(); }
        else { x.fillStyle = d[1]; rrect(x, 4, 4, 248, 120, 10); x.fill(); x.strokeStyle = d[2]; x.globalAlpha = 0.6; x.lineWidth = 3; rrect(x, 12, 12, 232, 104, 8); x.stroke(); x.globalAlpha = 1; }
        x.fillStyle = neon ? '#ffffff' : d[2]; x.textAlign = 'center'; x.textBaseline = 'middle'; fitText(x, d[0], 210, 64, 800, neon ? SANS : SERIF);
        if (neon) { x.shadowColor = d[2]; x.shadowBlur = 22; x.fillText(d[0], 128, 66); x.shadowBlur = 8; x.fillStyle = d[2]; x.globalAlpha = 0.6; x.fillText(d[0], 128, 66); }
        else x.fillText(d[0], 128, 66);
        x.restore();
      });
    }, { repeat: false });
  },
  portrait() {
    return ctex('portraits', 512, 256, (x) => {
      for (let i = 0; i < 2; i++) {
        x.save(); x.translate(i * 256, 0); const r = rng(i + 3);
        const g = x.createRadialGradient(128, 90, 10, 128, 120, 170); g.addColorStop(0, i ? '#4a3a2a' : '#3a2a2e'); g.addColorStop(1, '#120a08'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
        x.fillStyle = i ? '#1a1410' : '#2a0e14'; x.beginPath(); x.ellipse(128, 240, 90, 80, 0, 0, TAU); x.fill();
        x.fillStyle = '#c9a888'; x.beginPath(); x.ellipse(128, 112, 36, 46, 0, 0, TAU); x.fill();
        x.fillStyle = i ? '#6a5a4a' : '#1a1012'; x.beginPath(); x.ellipse(128, 86, 42, 30, 0, PI, TAU); x.fill(); if (!i) { x.fillRect(86, 86, 16, 70); x.fillRect(154, 86, 16, 70); }
        x.fillStyle = '#2a1a1a'; x.fillRect(110, 108, 12, 4); x.fillRect(134, 108, 12, 4);
        x.globalAlpha = 0.12; for (let k = 0; k < 400; k++) { x.fillStyle = r() > 0.5 ? '#000' : '#fff'; x.fillRect(r() * 256, r() * 256, 2, 2); } x.globalAlpha = 1;
        x.restore();
      }
    }, { repeat: false });
  },
  blackboard() {
    return ctex('blackboard', 1024, 384, (x, W, H) => {
      x.fillStyle = '#1e3a2c'; x.fillRect(0, 0, W, H); const r = rng(12);
      x.globalAlpha = 0.08; for (let i = 0; i < 60; i++) { x.fillStyle = '#ffffff'; x.beginPath(); x.ellipse(r() * W, r() * H, 60 + r() * 120, 10 + r() * 20, r() * 0.4, 0, TAU); x.fill(); } x.globalAlpha = 1;
      x.fillStyle = 'rgba(245,245,235,.9)'; x.font = '600 52px ' + SERIF; x.fillText('放學後，不要回頭。', 60, 100);
      x.font = '500 34px ' + SANS; x.fillText('值日生：', 60, 180); x.fillText('6/13（五）', 60, 230);
      x.strokeStyle = 'rgba(245,245,235,.8)'; x.lineWidth = 3; x.beginPath(); x.arc(720, 200, 80, 0, TAU); x.stroke(); x.beginPath(); x.moveTo(640, 200); x.lineTo(800, 200); x.moveTo(720, 120); x.lineTo(720, 280); x.stroke();
      x.fillStyle = 'rgba(255,160,170,.85)'; x.font = '600 30px ' + SANS; x.fillText('誰 是 第 七 個 ？', 600, 340);
      x.fillStyle = 'rgba(245,245,235,.85)'; x.font = '500 28px ' + SANS; x.fillText('1 + 1 = 3', 820, 90);
    }, { repeat: false });
  },
  clockFace(dark) {
    return ctex('clock:' + !!dark, 256, 256, (x, W) => {
      const c = W / 2; x.fillStyle = dark ? '#1a1410' : '#f6f0e2'; x.beginPath(); x.arc(c, c, c - 2, 0, TAU); x.fill();
      x.strokeStyle = dark ? '#d9b26a' : '#2a2a2a'; x.lineWidth = 6; x.beginPath(); x.arc(c, c, c - 6, 0, TAU); x.stroke();
      x.fillStyle = dark ? '#e8cf96' : '#2a2a2a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 26px ' + SERIF;
      const RN = dark ? ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'] : ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'];
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU - PI / 2; x.fillText(RN[i], c + Math.cos(a) * c * 0.72, c + Math.sin(a) * c * 0.72); }
      for (let i = 0; i < 60; i++) { const a = i / 60 * TAU; x.lineWidth = i % 5 ? 1.5 : 3; x.beginPath(); x.moveTo(c + Math.cos(a) * c * 0.88, c + Math.sin(a) * c * 0.88); x.lineTo(c + Math.cos(a) * c * (i % 5 ? 0.84 : 0.8), c + Math.sin(a) * c * (i % 5 ? 0.84 : 0.8)); x.stroke(); }
    }, { repeat: false });
  },
  mirror() {
    return ctex('mirror', 128, 256, (x, W, H) => {
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#d8dce8'); g.addColorStop(0.45, '#8a90a8'); g.addColorStop(0.55, '#c8ccd8'); g.addColorStop(1, '#4a4e60'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.fillStyle = 'rgba(255,255,255,.4)'; x.save(); x.translate(30, 0); x.rotate(0.3); x.fillRect(0, 0, 14, H * 1.4); x.fillRect(26, 0, 6, H * 1.4); x.restore();
      x.fillStyle = 'rgba(20,10,30,.55)'; x.beginPath(); x.ellipse(W / 2, H * 0.62, 18, 40, 0, 0, TAU); x.fill(); x.beginPath(); x.ellipse(W / 2, H * 0.4, 12, 14, 0, 0, TAU); x.fill();
      x.beginPath(); x.ellipse(W / 2 - 8, H * 0.3, 4, 14, -0.2, 0, TAU); x.fill(); x.beginPath(); x.ellipse(W / 2 + 8, H * 0.3, 4, 14, 0.2, 0, TAU); x.fill();
    }, { repeat: false });
  }
};
// 圖集的一格（2 欄 × 4 列）
const cell8 = (g, i) => uvRect(g, (i % 2) * 0.5, 1 - (Math.floor(i / 2) + 1) * 0.25, (i % 2) * 0.5 + 0.5, 1 - Math.floor(i / 2) * 0.25);

/* ── 擺設小工具 ── */
// 以某面牆為基準：back＝-Z 牆、left＝-X 牆、right＝+X 牆、front＝+Z 牆；s＝沿牆的世界座標；local +Z 朝房間內
function onWall(ctx, side, s, fn) {
  const { B, W, D, ox } = ctx, W2 = W / 2, D2 = D / 2;
  if (side === 'back') B.push(ox + s, 0, -D2, 0); else if (side === 'front') B.push(ox + s, 0, D2, PI);
  else if (side === 'left') B.push(ox - W2, 0, s, PI / 2); else B.push(ox + W2, 0, s, -PI / 2);
  try { fn(ctx.B); } finally { ctx.B.pop(); }
}
function wallGroup(ctx, side, s) {
  const { W, D, ox } = ctx, g = new T.Group();
  if (side === 'back') { g.position.set(ox + s, 0, -D / 2); } else if (side === 'front') { g.position.set(ox + s, 0, D / 2); g.rotation.y = PI; }
  else if (side === 'left') { g.position.set(ox - W / 2, 0, s); g.rotation.y = PI / 2; } else { g.position.set(ox + W / 2, 0, s); g.rotation.y = -PI / 2; }
  ctx.root.add(g); return g;
}
const DECO = {
  // 窗（在牆的 local 座標裡；out＝窗外材質 key，fx＝疊在上面的雨／雪 key）
  window(B, o) {
    const w = o.w || 1.2, h = o.h || 1.4, y = o.y == null ? 0.9 : o.y, fr = o.frame || 'trim2', t = 0.07;
    B.plane(o.out || 'outside', w, h, [0, y + h / 2, 0.012], o.outUV ? { uv: o.outUV } : {});
    if (o.fx) B.plane(o.fx, w, h, [0, y + h / 2, 0.022], { uv: o.fxUV || 1 });
    B.box(fr, w + t * 2, t, 0.09, [0, y + h + t / 2, 0.045]); B.box(fr, w + t * 2, t, 0.09, [0, y - t / 2, 0.045]);
    B.box(fr, t, h, 0.09, [-w / 2 - t / 2, y + h / 2, 0.045]); B.box(fr, t, h, 0.09, [w / 2 + t / 2, y + h / 2, 0.045]);
    const [cx, cy] = o.mull || [2, 2];
    for (let i = 1; i < cx; i++) B.box(fr, 0.03, h, 0.04, [-w / 2 + i * w / cx, y + h / 2, 0.03]);
    for (let j = 1; j < cy; j++) B.box(fr, w, 0.03, 0.04, [0, y + j * h / cy, 0.03]);
    if (o.sill !== false) B.box(fr, w + 0.24, 0.04, 0.18, [0, y - 0.07, 0.09]);
    if (o.curtain) for (const sx of [-1, 1]) { for (let k = 0; k < 4; k++) B.cyl(o.curtain, 0.05, 0.06, h + 0.4, [sx * (w / 2 + 0.12 + k * 0.07), y + h / 2 + 0.1, 0.16 + (k % 2) * 0.03], { seg: 8 }); }
    if (o.curtain) B.cyl(o.rod || 'brass', 0.015, 0.015, w + 0.9, [0, y + h + 0.32, 0.17], { rz: PI / 2, seg: 8 });
  },
  chandelier(B, x, y, z, s, H, o) {
    o = o || {}; const k = o.metal || 'brass', bc = o.bulb || '#ffd9a0';
    B.cyl(k, 0.012, 0.012, H - y, [x, y + (H - y) / 2, z], { seg: 6 });
    B.add(k, new T.TorusGeometry(0.5 * s, 0.022, 6, 28), { p: [x, y, z], rx: PI / 2 });
    B.add(k, new T.TorusGeometry(0.28 * s, 0.018, 6, 20), { p: [x, y + 0.24 * s, z], rx: PI / 2 });
    B.sph(k, 0.07 * s, [x, y - 0.08, z], {});
    const n = o.n || 8;
    for (let i = 0; i < n; i++) { const a = i / n * TAU; B.sph(o.glow || 'glow', 0.04 * s, [x + Math.cos(a) * 0.5 * s, y + 0.07, z + Math.sin(a) * 0.5 * s], { c: bc }); B.cyl(k, 0.02, 0.028, 0.05, [x + Math.cos(a) * 0.5 * s, y + 0.02, z + Math.sin(a) * 0.5 * s], { seg: 8 }); }
  },
  fluoro(B, x, y, z, len, ry, o) {
    o = o || {}; B.push(x, y, z, ry || 0);
    B.box(o.house || 'lacquerW', len + 0.1, 0.06, 0.26, [0, 0.03, 0]);
    for (const sz of [-0.06, 0.06]) B.cyl(o.glow || 'glow', 0.022, 0.022, len, [0, -0.02, sz], { rz: PI / 2, seg: 8, c: o.c || '#eafff6' });
    B.pop();
  },
  pendant(B, x, y, z, H, o) {
    o = o || {}; B.cyl(o.cord || 'iron', 0.006, 0.006, H - y, [x, y + (H - y) / 2, z], { seg: 5 });
    B.add(o.shade || 'brass', GEO.lathe([[0.02, 0.12], [0.05, 0.1], [0.16, 0.0], [0.17, -0.01]], 18), { p: [x, y, z] });
    B.sph(o.glow || 'glow', 0.05, [x, y + 0.01, z], { c: o.c || '#ffe2b0' });
  },
  frame(B, w, h, p, key, o) {   // 畫框＋畫（key＝畫的材質；o.cell 取 portraits 圖集的一半）
    o = o || {}; const g = new T.PlaneGeometry(w, h); if (o.u != null) uvRect(g, o.u, 0, o.u + 0.5, 1);
    B.add(key, g, { p: [p[0], p[1], p[2] + 0.025] });
    const f = o.frame || 'gold', t = o.t || 0.06;
    B.box(f, w + t * 2, t, 0.05, [p[0], p[1] + h / 2 + t / 2, p[2] + 0.02]); B.box(f, w + t * 2, t, 0.05, [p[0], p[1] - h / 2 - t / 2, p[2] + 0.02]);
    B.box(f, t, h, 0.05, [p[0] - w / 2 - t / 2, p[1], p[2] + 0.02]); B.box(f, t, h, 0.05, [p[0] + w / 2 + t / 2, p[1], p[2] + 0.02]);
  },
  sign(B, w, h, p, i, key) { B.add(key || 'boards', cell8(new T.PlaneGeometry(w, h), i), { p }); },
  plant(B, x, z, s, o) {
    o = o || {}; s = s || 1;
    B.add(o.pot || 'lacquer', GEO.lathe([[0.0, 0], [0.13, 0], [0.16, 0.3], [0.17, 0.32], [0.0, 0.32]], 16), { p: [x, 0, z], s });
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, l = 0.35 + (i % 3) * 0.12; B.sph('vc', 1, [x + Math.cos(a) * 0.12 * s, (0.4 + l * 0.5) * s, z + Math.sin(a) * 0.12 * s], { s: [0.05 * s, l * 0.5 * s, 0.11 * s], ry: -a, rz: 0.5, order: 'YXZ', c: i % 2 ? '#2d5a32' : '#3d6e3a', ws: 8, hs: 6 }); }
  },
  rug(B, x, z, w, d, key, y) { B.plane(key, w, d, [x, y || 0.006, z], { rx: -PI / 2 }); },
  books(B, x, y, z, len, ry, r) {   // 一排書（沿 local X）
    B.push(x, y, z, ry || 0); let s = -len / 2;
    while (s < len / 2 - 0.04) { const w = 0.03 + r() * 0.03, h = 0.2 + r() * 0.1; B.box('vc', w, h, 0.17, [s + w / 2, h / 2, 0], { c: ['#5a1222', '#1f2f4a', '#2a4a35', '#6a4a22', '#3a1a3a', '#d8c9a8'][Math.floor(r() * 6)] }); s += w + 0.004; }
    B.pop();
  },
  shelf(B, w, h, d, p, key, r, o) {   // 靠牆的書架（local：背面貼牆，z＝0）
    o = o || {}; const n = o.n || 4;
    B.box(key, w, h, 0.03, [p[0], p[1] + h / 2, p[2] + 0.015]);
    for (const sx of [-1, 1]) B.box(key, 0.035, h, d, [p[0] + sx * (w / 2 - 0.0175), p[1] + h / 2, p[2] + d / 2]);
    for (let i = 0; i <= n; i++) { const y = p[1] + 0.03 + i * (h - 0.06) / n; B.box(key, w - 0.06, 0.03, d - 0.02, [p[0], y, p[2] + d / 2]); if (i < n && o.books !== false) DECO.books(B, p[0], y + 0.015, p[2] + d / 2, w - 0.12, 0, r); }
  }
};

/* ── 椅子（local：面向 +Z，坐墊頂＝B_SEAT；坐墊顏色跟座位顏色） ── */
const CHAIR = {
  dining(B, s, o) {
    o = o || {}; const w = o.wood || 'walnut', cush = mix(s.color, o.tint || '#1a0a0a', 0.4), bh = o.high ? 0.82 : 0.52;
    for (const [x, z] of [[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.17], [0.2, -0.17]]) B.cyl(w, 0.022, 0.017, B_SEAT - 0.06, [x, (B_SEAT - 0.06) / 2, z], { seg: 8 });
    B.rbox(w, 0.48, 0.045, 0.46, 0.012, [0, B_SEAT - 0.07, 0.015]);
    B.rbox('vc', 0.44, 0.05, 0.42, 0.02, [0, B_SEAT - 0.025, 0.02], { c: cush });
    for (const x of [-0.205, 0.205]) B.box(w, 0.04, bh + 0.02, 0.04, [x, B_SEAT + bh / 2 - 0.06, -0.2], { rx: -0.07 });
    B.rbox(w, 0.48, 0.07, 0.045, 0.012, [0, B_SEAT + bh - 0.06, -0.2 - bh * 0.035], { rx: -0.07 });
    if (o.high) B.rbox('vc', 0.34, bh * 0.72, 0.045, 0.016, [0, B_SEAT + bh * 0.46, -0.19], { rx: -0.07, c: cush });
    else for (const x of [-0.08, 0, 0.08]) B.box(w, 0.035, bh * 0.6, 0.02, [x, B_SEAT + bh * 0.42, -0.198], { rx: -0.07 });
  },
  metal(B, s, o) {
    o = o || {}; const m = o.metal || 'chrome', cush = mix(s.color, o.vinyl || '#2f6b56', 0.55);
    for (const sx of [-1, 1]) { B.rod(m, [sx * 0.2, 0, 0.2], [sx * 0.2, B_SEAT - 0.05, 0.18], 0.012); B.rod(m, [sx * 0.2, 0, -0.18], [sx * 0.2, B_SEAT + 0.42, -0.22], 0.012); }
    B.rbox('vc', 0.46, 0.06, 0.42, 0.025, [0, B_SEAT - 0.03, 0.01], { c: cush });
    B.rbox('vc', 0.44, 0.26, 0.05, 0.02, [0, B_SEAT + 0.26, -0.21], { rx: -0.08, c: cush });
  },
  stool(B, s, o) {
    const cush = mix(s.color, '#ffffff', 0.15);
    B.cyl('brass', 0.03, 0.03, B_SEAT - 0.05, [0, (B_SEAT - 0.05) / 2, 0], { seg: 10 }); B.cyl('brass', 0.2, 0.22, 0.03, [0, 0.015, 0], { seg: 18 });
    B.cyl('vc', 0.24, 0.23, 0.08, [0, B_SEAT - 0.04, 0.01], { seg: 22, c: cush });
    B.add('brass', new T.TorusGeometry(0.245, 0.014, 6, 24), { p: [0, B_SEAT - 0.04, 0.01], rx: PI / 2 });
    B.add('vc', new T.TorusGeometry(0.2, 0.03, 8, 20, PI), { p: [0, B_SEAT + 0.24, -0.05], rx: -0.1, rz: 0, ry: PI, c: mix(s.color, '#f7d7e2', 0.5) });
    for (const sx of [-1, 1]) B.rod('brass', [sx * 0.2, B_SEAT, -0.05], [sx * 0.2, B_SEAT + 0.24, -0.07], 0.012);
  },
  shell(B, s) {
    B.cyl('lacquerK', 0.03, 0.03, B_SEAT - 0.06, [0, (B_SEAT - 0.06) / 2, 0], { seg: 10 }); B.cyl('chrome', 0.22, 0.22, 0.02, [0, 0.01, 0], { seg: 18 });
    B.rbox('lacquerK', 0.5, 0.07, 0.46, 0.03, [0, B_SEAT - 0.035, 0.01]);
    B.add('shell', new T.CylinderGeometry(0.27, 0.25, 0.42, 20, 1, true, PI * 0.7, PI * 0.6), { p: [0, B_SEAT + 0.2, 0.05] });
    B.box('glow', 0.48, 0.012, 0.012, [0, B_SEAT, 0.24], { c: s.color });
    B.add('glow', new T.TorusGeometry(0.26, 0.006, 4, 20, PI * 0.6), { p: [0, B_SEAT + 0.41, 0.05], rx: PI / 2, rz: PI * 1.2, c: s.color });
  },
  school(B, s) {
    for (const sx of [-1, 1]) { B.rod('iron', [sx * 0.19, 0, 0.18], [sx * 0.19, B_SEAT - 0.04, 0.17], 0.012); B.rod('iron', [sx * 0.19, 0, -0.17], [sx * 0.19, B_SEAT + 0.4, -0.21], 0.012); }
    B.rbox('oak', 0.42, 0.03, 0.38, 0.01, [0, B_SEAT - 0.015, 0.01], { uv: 0.5 });
    B.rbox('oak', 0.4, 0.2, 0.025, 0.01, [0, B_SEAT + 0.28, -0.205], { rx: -0.08, uv: 0.5 });
    B.box('vc', 0.12, 0.04, 0.006, [0, B_SEAT + 0.28, -0.19], { c: s.color, rx: -0.08 });
  },
  rustic(B, s) {
    const w = 'logs2';
    for (const [x, z] of [[-0.2, 0.19], [0.2, 0.19], [-0.2, -0.17], [0.2, -0.17]]) B.cyl(w, 0.035, 0.03, B_SEAT - 0.05, [x, (B_SEAT - 0.05) / 2, z], { seg: 8 });
    B.rbox(w, 0.5, 0.06, 0.46, 0.02, [0, B_SEAT - 0.06, 0.01]);
    B.rbox('plaid', 0.42, 0.05, 0.4, 0.02, [0, B_SEAT - 0.015, 0.02], { uv: 0.4 });
    for (const x of [-0.21, 0.21]) B.cyl(w, 0.03, 0.03, 0.62, [x, B_SEAT + 0.28, -0.2], { seg: 8 });
    for (const y of [0.2, 0.42]) B.cyl(w, 0.025, 0.025, 0.44, [0, B_SEAT + y, -0.2], { rz: PI / 2, seg: 8 });
    B.box('vc', 0.1, 0.06, 0.02, [0, B_SEAT + 0.31, -0.19], { c: s.color });
  }
};

/* ── 共用的房間布局：圓桌房間 W×D；回傳（wallSlot, doorSlot） ── */
function roundSlots(ctx, wallSlot, doorSlot) {
  const W2 = ctx.W / 2 - 0.02, D2 = ctx.D / 2 - 0.02;
  wallSlot(-2.1, -D2, 0); wallSlot(2.1, -D2, 0); wallSlot(-W2, -0.9, PI / 2); wallSlot(W2, -0.9, -PI / 2);
  doorSlot(-W2, -D2 + 1.0, PI / 2); doorSlot(W2, -D2 + 1.0, -PI / 2); doorSlot(-W2, D2 - 1.3, PI / 2); doorSlot(W2, D2 - 1.3, -PI / 2);
}

/* ── 主題 ── */
const THEMES = {};
const SHRINE_RE = /靈堂|靈位|喪禮|告別|靈柩|祭壇|灵堂|灵位|丧礼|告别|灵柩|祭坛/;   // 公館的調查區域叫這些名字時做成靈堂
THEMES.hospital = {
  name: '廢棄病院', bg: '#060c0a', fog: ['#0c1714', 0.05], env: 'studio', envI: 0.35, exposure: 1.0, table: 'round',
  light: { sky: '#e2fff2', ground: '#203a30', hemi: 0.55, key: ['#e8fff6', 1.0], lamp: ['#dffaf0', 10] },
  flicker: 0.05, hlC: '#9affd0', scriptC: '#1f4a3a', furnKey: 'cabinet', armKey: 'vinyl', recKey: 'lacquerW', flatScreen: false, exitC: '#5aff9a', wain: 1.2, wainKey: 'tileG', wallUV: 1.2, floorUV: 1.6, runner: false,
  mats: {
    wall: () => stdTex(TX.tiles('#eef2ec', '#c9d3cc', 8), { roughness: 0.35 }), tileG: () => stdTex(TX.tiles('#9cc8b0', '#6f9a84', 8), { roughness: 0.3 }),
    floor: () => stdTex(TX.checker('#c4cfc6', '#8ea398', 6), { roughness: 0.42 }), ceil: () => stdTex(TX.ceilingTiles('#d9ddd6', '#a9b1aa'), { roughness: 0.95 }),
    trim: () => MAT.chrome({}), trim2: () => new T.MeshStandardMaterial({ color: '#c8d0c8', roughness: 0.5, metalness: 0.3 }), base: () => new T.MeshStandardMaterial({ color: '#4a6a5a', roughness: 0.6 }),
    top: () => new T.MeshStandardMaterial({ color: '#e8ece6', roughness: 0.4 }), rim: () => MAT.chrome({}), door: () => new T.MeshStandardMaterial({ color: '#8fb3a0', roughness: 0.55, metalness: 0.1 }),
    cabinet: () => new T.MeshStandardMaterial({ color: '#c9d4cc', roughness: 0.45, metalness: 0.35 }), vinyl: () => new T.MeshStandardMaterial({ color: '#2f6b56', roughness: 0.45 }),
    boards: () => glowMat(TX2.boards('hospital'), { intensity: 0.35, rough: 0.6, transparent: true }), tubeBad: basicVC, curtainH: () => new T.MeshStandardMaterial({ color: '#cfe3da', roughness: 0.9, side: T.DoubleSide })
  },
  chair: (B, s) => CHAIR.metal(B, s, { metal: 'chrome', vinyl: '#2f6b56' }),
  slots: roundSlots,
  decor(ctx) {
    const { B, H, D, W } = ctx, D2 = D / 2;
    // 天花板日光燈（其中一支是壞的、會閃）
    for (const [x, z] of [[-1.4, -1.2], [1.4, -1.2], [-1.4, 1.4], [1.4, 1.4]]) DECO.fluoro(B, x, H - 0.08, z, 1.2, 0);
    const bad = new T.Group(); bad.position.set(0, H - 0.08, -2.9); ctx.root.add(bad);
    { const BB = batch(); DECO.fluoro(BB, 0, 0, 0, 1.2, 0, { glow: 'tubeBad' }); BB.build(bad, ctx.pal); }
    const tb = ctx.pal.get('tubeBad');
    ctx.anim((dt, t, E) => { const on = E.red ? 0.7 : (n1(t * 9) > 0.35 + E.level * 0.1 ? 1 : 0.12) * (0.85 + 0.15 * n1(t * 40)); tb.color.setScalar(on); });
    // 病歷架（後牆中央）
    onWall(ctx, 'back', 0, (B) => {
      B.box('cabinet', 2.2, 2.0, 0.42, [0, 1.0, 0.24]);
      for (let j = 0; j < 4; j++) { B.box('cabinet', 2.12, 0.025, 0.4, [0, 0.2 + j * 0.46, 0.26]); let x = -1.0; const r = rng(j + 9); while (x < 0.98) { const w = 0.025 + r() * 0.02; B.box('vc', w, 0.3 + r() * 0.06, 0.32, [x + w / 2, 0.38 + j * 0.46, 0.27], { c: ['#e9e0b8', '#9cc8e8', '#f0b8b8', '#c8e8b0', '#f3ecd8'][Math.floor(r() * 5)] }); x += w + 0.003; } }
      DECO.sign(B, 0.9, 0.45, [0, 2.4, 0.03], 2);
    });
    // 病床＋點滴架（左後角）
    {
      const x = -W / 2 + 1.0, z = -D2 + 1.3; B.box('cabinet', 0.95, 0.05, 2.0, [x, 0.55, z]); B.rbox('vc', 0.9, 0.14, 1.9, 0.04, [x, 0.64, z], { c: '#eef3ee' }); B.rbox('vc', 0.6, 0.1, 0.35, 0.04, [x, 0.75, z - 0.75], { c: '#ffffff' });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl('chrome', 0.02, 0.02, 0.55, [x + a * 0.43, 0.275, z + b * 0.95], { seg: 8 });
      B.box('chrome', 0.95, 0.4, 0.03, [x, 0.9, z - 1.0]); B.rbox('vc', 0.85, 0.04, 0.6, 0.02, [x, 0.71, z + 0.35], { c: '#9cc8b0' });
      B.cyl('chrome', 0.012, 0.012, 1.8, [x + 0.62, 0.9, z - 0.6], { seg: 6 }); B.cyl('chrome', 0.18, 0.18, 0.02, [x + 0.62, 0.02, z - 0.6], { seg: 5 });
      B.rbox('glass', 0.14, 0.24, 0.05, 0.02, [x + 0.62, 1.62, z - 0.6]); B.cyl('chrome', 0.004, 0.004, 0.9, [x + 0.58, 1.1, z - 0.5], { rx: 0.4, seg: 4 });
      // 隔簾（軌道＋布）
      B.cyl('chrome', 0.012, 0.012, 2.4, [x + 0.7, H - 0.3, z + 0.1], { rx: PI / 2, seg: 6 });
      for (let k = 0; k < 7; k++) B.cyl('curtainH', 0.06, 0.06, H - 0.55, [x + 0.7 + (k % 2) * 0.04, (H - 0.55) / 2 + 0.25, z - 1.0 + k * 0.16], { seg: 8 });
    }
    // 右後角：洗手台＋鏡子＋垃圾桶
    onWall(ctx, 'right', -D2 + 2.4, (B) => { B.box('lacquerW', 0.6, 0.12, 0.45, [0, 0.85, 0.25]); B.cyl('chrome', 0.03, 0.03, 0.85, [0, 0.42, 0.25], { seg: 8 }); B.box('mirror', 0.5, 0.65, 0.02, [0, 1.5, 0.02]); B.box('chrome', 0.56, 0.71, 0.015, [0, 1.5, 0.01]); });
    B.cyl('lacquerW', 0.15, 0.13, 0.4, [W / 2 - 0.35, 0.2, -D2 + 1.85], { seg: 14 });
    // 牆上標示
    onWall(ctx, 'left', 0.9, (B) => { DECO.sign(B, 1.0, 0.5, [0, 2.2, 0.03], 1); });
    onWall(ctx, 'right', 0.9, (B) => { DECO.sign(B, 0.9, 0.45, [0, 2.2, 0.03], 0); B.box('cabinet', 0.5, 1.6, 0.4, [0, 0.8, 0.22]); B.box('vc', 0.36, 0.08, 0.02, [0, 1.3, 0.43], { c: '#c02020' }); });
    // 輪椅（翻倒的那種詭異感：放在前右）
    {
      const x = W / 2 - 1.0, z = 1.9; B.push(x, 0, z, -0.7);
      for (const sx of [-1, 1]) { B.add('iron', new T.TorusGeometry(0.28, 0.018, 6, 24), { p: [sx * 0.26, 0.3, 0], ry: PI / 2 }); B.cyl('iron', 0.012, 0.012, 0.5, [sx * 0.22, 0.55, -0.15], { seg: 6 }); }
      B.rbox('vc', 0.44, 0.04, 0.42, 0.02, [0, 0.48, 0.05], { c: '#2f3f38' }); B.rbox('vc', 0.42, 0.4, 0.03, 0.02, [0, 0.72, -0.16], { c: '#2f3f38' }); B.pop();
    }
  },
  room(ctx, i) {
    const { B, ox, H, D } = ctx, D2 = D / 2;
    DECO.fluoro(B, ox, H - 0.08, 0, 1.2, 0);
    if (i % 2) {   // 病房：一張床靠後牆＋點滴架
      const x = ox, z = -D2 + 1.05; B.box('cabinet', 0.9, 0.05, 1.9, [x, 0.55, z]); B.rbox('vc', 0.86, 0.14, 1.8, 0.04, [x, 0.64, z], { c: '#eef3ee' }); B.rbox('vc', 0.6, 0.1, 0.35, 0.04, [x, 0.75, z - 0.7], { c: '#ffffff' });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl('chrome', 0.02, 0.02, 0.55, [x + a * 0.4, 0.275, z + b * 0.9], { seg: 8 });
      B.box('chrome', 0.9, 0.45, 0.03, [x, 0.9, z - 0.95]); B.cyl('chrome', 0.012, 0.012, 1.8, [x + 0.65, 0.9, z - 0.5], { seg: 6 }); B.rbox('glass', 0.14, 0.24, 0.05, 0.02, [x + 0.65, 1.62, z - 0.5]);
    } else {   // 藥品室：藥櫃
      onWall(ctx, 'back', 0, (B) => { for (const x of [-0.55, 0.55]) { B.box('cabinet', 1.0, 2.0, 0.4, [x, 1.0, 0.22]); B.box('glass', 0.9, 1.0, 0.02, [x, 1.45, 0.43]); for (let k = 0; k < 8; k++) B.cyl('vc', 0.03, 0.03, 0.12, [x - 0.35 + k * 0.1, 1.06 + (k % 2) * 0.46, 0.3], { seg: 8, c: ['#c86a2a', '#ffffff', '#4a8ac8'][k % 3] }); } });
    }
    DECO.sign(B, 0.8, 0.4, [ox, 2.45, -D2 + 0.03], i % 2 ? 6 : 4);
  }
};

THEMES.manor = {
  name: '霧宅公館', bg: '#080304', fog: ['#120608', 0.035], env: 'warm-room', envI: 0.5, exposure: 1.02, table: 'long',
  light: { sky: '#ffd8b0', ground: '#2a1010', hemi: 0.45, key: ['#ffe0b8', 0.85], lamp: ['#ffc98a', 12] },
  hlC: '#ffd98a', scriptC: '#5a1222', furnKey: 'walnut', armKey: 'velvet', recKey: 'iron', wain: 1.0, wainKey: 'walnut', wallUV: 0.8, floorUV: 1.6, runnerKey: 'velvet',
  dims: (tb) => ({ W: 7.6, D: Math.max(10.5, tb.L + 6.8), H: 3.5 }),
  mats: {
    wall: () => stdTex(TX.damask('#4a0f1c', '#5d1726', 'rgba(217,178,106,.16)'), { roughness: 0.86 }), floor: () => MAT.walnut({}), ceil: () => new T.MeshStandardMaterial({ color: '#1e0c10', roughness: 0.95 }),
    trim: () => MAT.brass({ polish: 0.7 }), trim2: () => MAT.darkWood({}), base: () => MAT.darkWood({}), top: () => MAT.walnut({}), rim: () => MAT.darkWood({}), door: () => MAT.walnut({}),
    outside: () => basicTex(TX2.night('rain'), { transparent: false, side: T.FrontSide }), rainfx: () => basicTex(ownTex(TX2.rain(), 2, 1.2), { blending: T.AdditiveBlending, opacity: 0.8 }),
    rug: () => new T.MeshStandardMaterial({ map: TX.rug('#5a0f1e', '#d9b26a', '#2a070f'), roughness: 0.95 }), art: () => new T.MeshStandardMaterial({ map: TX2.portrait(), roughness: 0.7 }),
    clockface: () => new T.MeshStandardMaterial({ map: TX2.clockFace(true), roughness: 0.4 }), curtain: () => MAT.velvet({ color: '#5a0a18' }), boards: () => glowMat(TX2.boards('manor'), { intensity: 0.3, transparent: true })
  },
  chair: (B, s) => CHAIR.dining(B, s, { wood: 'dark', high: true }),
  slots(ctx, wallSlot, doorSlot) {
    const W2 = ctx.W / 2 - 0.02, D2 = ctx.D / 2 - 0.02;
    wallSlot(-1.9, -D2, 0); wallSlot(1.9, -D2, 0); wallSlot(-W2, -2.8, PI / 2); wallSlot(W2, -2.8, -PI / 2); wallSlot(-W2, 0.2, PI / 2); wallSlot(W2, 0.2, -PI / 2);
    doorSlot(-W2, -D2 + 0.9, PI / 2); doorSlot(W2, -D2 + 0.9, -PI / 2); doorSlot(-W2, D2 - 1.6, PI / 2); doorSlot(W2, D2 - 1.6, -PI / 2);
  },
  decor(ctx, tb) {
    const { B, H, D, W, pal } = ctx, D2 = D / 2, L = tb.L;
    DECO.rug(B, 0, 0, 3.0, L + 2.4, 'rug');
    // 吊燈兩盞（長桌上方）
    DECO.chandelier(B, 0, H - 0.9, -L / 4, 1.0, H, { n: 8 }); DECO.chandelier(B, 0, H - 0.9, L / 4, 1.0, H, { n: 8 });
    for (const z of [-L / 4, L / 4]) { const h = ctx.halo('#ffcf8a', 2.2, 0.28); h.position.set(0, H - 0.85, z); ctx.root.add(h); }
    // 桌上燭台
    for (const z of [-L / 2 + 0.5, L / 2 - 0.5]) {
      B.cyl('brass', 0.07, 0.09, 0.03, [0, B_TOP + 0.015, z], { seg: 14 }); B.cyl('brass', 0.012, 0.012, 0.32, [0, B_TOP + 0.18, z], { seg: 6 });
      B.add('brass', new T.TorusGeometry(0.12, 0.01, 5, 16, PI), { p: [0, B_TOP + 0.3, z], rz: PI });
      for (const sx of [-0.12, 0, 0.12]) { B.cyl('vc', 0.014, 0.014, 0.12, [sx, B_TOP + 0.37 + (sx ? 0 : 0.06), z], { seg: 8, c: '#efe4cc' }); B.sph('glow', 0.012, [sx, B_TOP + 0.445 + (sx ? 0 : 0.06), z], { c: '#ffcf7a', s: [1, 1.8, 1] }); }
      const h = ctx.halo('#ffb860', 0.5, 0.45); h.position.set(0, B_TOP + 0.47, z); ctx.root.add(h); ctx.anim((dt, t) => { h.material.opacity = 0.32 + 0.1 * n1(t * 7 + z); });
    }
    // 後牆：雨夜的大窗＋窗簾
    onWall(ctx, 'back', 0, (B) => { DECO.window(B, { w: 1.5, h: 2.1, y: 0.75, out: 'outside', fx: 'rainfx', fxUV: 0.7, frame: 'trim2', mull: [2, 3], curtain: 'curtain', rod: 'brass' }); });
    const rf = pal.get('rainfx'), out = pal.get('outside');
    ctx.anim((dt, t, E) => { rf.map.offset.y += dt * (E.red ? 0.4 : 1.4) * (0.6 + E.weather * 0.5); rf.opacity = clamp(0.5 + E.weather * 0.25, 0.3, 1); out.color.setScalar(1 + E.lightning * 3); });
    // 老爺鐘（後牆左角）＋擺錘
    onWall(ctx, 'back', -3.15, (B) => {
      B.box('dark', 0.56, 2.3, 0.38, [0, 1.15, 0.22]); B.box('walnut', 0.64, 0.14, 0.44, [0, 2.33, 0.24]); B.box('walnut', 0.62, 0.12, 0.42, [0, 0.06, 0.23]);
      B.add('walnut', GEO.bevel(GEO.shape.arch(0.6, 0.3), 0.4, 0.01, { center: true }), { p: [0, 2.4, 0.22] });
      B.add('clockface', new T.CircleGeometry(0.2, 28), { p: [0, 2.05, 0.416] }); B.add('brass', new T.TorusGeometry(0.205, 0.015, 6, 28), { p: [0, 2.05, 0.415] });
      B.box('glass', 0.36, 1.1, 0.01, [0, 1.15, 0.415]);
    });
    const pend = new T.Group(); pend.position.set(-3.15, 1.78, -D2 + 0.3); ctx.root.add(pend);
    { const BB = batch(); BB.box('brass', 0.012, 0.75, 0.008, [0, -0.37, 0]); BB.cyl('brass', 0.08, 0.08, 0.015, [0, -0.78, 0], { rx: PI / 2, seg: 20 }); BB.build(pend, pal); }
    const hands = new T.Group(); hands.position.set(-3.15, 2.05, -D2 + 0.43); ctx.root.add(hands);
    const hm = new T.Object3D(), hh = new T.Object3D(); hh.rotation.z = -0.4;   // 兩根指針併成一個 mesh
    const handM = liveMerge(hands, pal.get('iron'), [{ geo: new T.BoxGeometry(0.012, 0.15, 0.004).translate(0, 0.065, 0), o: hm }, { geo: new T.BoxGeometry(0.016, 0.1, 0.004).translate(0, 0.045, 0), o: hh }]);
    { const gg = handM.mesh.geometry; gg.computeBoundingSphere(); gg.boundingSphere.center.set(0, 0, 0); gg.boundingSphere.radius = 0.15; handM.mesh.frustumCulled = true; }   // 指針怎麼轉都在半徑 0.2 內，看不到時照樣略過不畫
    ctx.anim((dt, t, E) => { pend.rotation.z = E.red ? 0 : Math.sin(t * 2.6) * 0.16; hm.rotation.z = -t * 0.05 * (E.rewind ? -40 : 1); handM.update(); });
    ctx.clock = hm;
    // 右後角：書架
    onWall(ctx, 'back', 3.2, (B) => DECO.shelf(B, 0.9, 2.3, 0.36, [0, 0, 0.0], 'walnut', rng(21), { n: 5 }));
    // 側牆：肖像畫、壁燈
    for (const side of ['left', 'right']) {
      onWall(ctx, side, -1.3, (B) => { DECO.frame(B, 0.62, 0.8, [0, 2.3, 0], 'art', { u: side === 'left' ? 0 : 0.5, frame: 'gold' }); });
      onWall(ctx, side, 1.7, (B) => { B.box('brass', 0.08, 0.2, 0.06, [0, 1.9, 0.04]); B.rod('brass', [0, 1.9, 0.06], [0, 2.0, 0.22], 0.01); B.add('glow', GEO.lathe([[0.02, 0], [0.07, 0.04], [0.06, 0.14], [0.0, 0.15]], 12), { p: [0, 2.0, 0.22], c: '#ffd59a' }); DECO.frame(B, 0.5, 0.36, [0, 1.35, 0], 'art', { u: side === 'left' ? 0.5 : 0, frame: 'gold', t: 0.04 }); });
    }
    for (const sx of [-1, 1]) { const h = ctx.halo('#ffc070', 0.9, 0.3); h.position.set(sx * (W / 2 - 0.25), 2.06, 1.7); ctx.root.add(h); }
    DECO.plant(B, W / 2 - 0.5, D2 - 2.6, 1.2, { pot: 'brass' }); DECO.plant(B, -W / 2 + 0.5, D2 - 2.6, 1.2, { pot: 'brass' });
  },
  room(ctx, i) {
    const { B, ox, H, D } = ctx, D2 = D / 2;
    if (SHRINE_RE.test((ctx.area && ctx.area.name) || '')) { THEMES.manor.shrine(ctx); return; }
    DECO.chandelier(B, ox, H - 0.7, 0, 0.7, H, { n: 6 });
    if (i % 2) { onWall(ctx, 'back', 0, (B) => { for (const x of [-0.5, 0.5]) DECO.shelf(B, 0.95, 2.4, 0.36, [x, 0, 0], 'walnut', rng(i * 7 + x * 3 + 5), { n: 5 }); }); DECO.sign(B, 0.6, 0.3, [ox, 2.7, -D2 + 0.4], 2); }
    else { onWall(ctx, 'back', 0, (B) => { B.box('dark', 2.0, 2.0, 0.5, [0, 1.0, 0.25]); for (let j = 0; j < 4; j++) for (let k = 0; k < 8; k++) B.cyl('vc', 0.035, 0.035, 0.3, [-0.77 + k * 0.22, 0.3 + j * 0.45, 0.36], { rx: PI / 2, seg: 8, c: ['#1a3a1a', '#3a0a14', '#2a2a10'][(j + k) % 3] }); }); DECO.sign(B, 0.6, 0.3, [ox, 2.4, -D2 + 0.03], 3); }
    DECO.rug(B, ox, 0.2, 2.6, 2.2, 'rug');
  },
  // 靈堂：後牆白幔、供桌（遺照、白燭、香爐、供品）、兩側花圈、供桌前的棺木
  shrine(ctx) {
    const { B, ox, H, D, root } = ctx, D2 = D / 2;
    DECO.pendant(B, ox - 1.2, H - 0.8, -0.6, H, { shade: 'paper', c: '#f4f0e6' }); DECO.pendant(B, ox + 1.2, H - 0.8, -0.6, H, { shade: 'paper', c: '#f4f0e6' });
    onWall(ctx, 'back', 0, (B) => {
      for (let k = 0; k < 13; k++) B.cyl('vc', 0.07, 0.08, H - 0.3, [-1.5 + k * 0.25, (H - 0.3) / 2, 0.1 + (k % 2) * 0.04], { seg: 8, c: '#ece8de' });
      B.box('vc', 3.4, 0.3, 0.12, [0, H - 0.3, 0.12], { c: '#141414' });
      B.box('dark', 2.0, 0.78, 0.6, [0, 0.39, 0.45]); B.box('vc', 2.08, 0.05, 0.66, [0, 0.8, 0.45], { c: '#f2efe6' }); B.box('vc', 2.08, 0.5, 0.02, [0, 0.58, 0.78], { c: '#f2efe6' });
      B.box('dark', 1.2, 0.4, 0.36, [0, 1.02, 0.3]); B.box('vc', 1.26, 0.03, 0.4, [0, 1.235, 0.3], { c: '#f2efe6' });
      DECO.frame(B, 0.46, 0.6, [0, 1.62, 0.28], 'art', { u: 0, frame: 'black', t: 0.05 });
      for (const sx of [-1, 1]) B.box('vc', 0.06, 0.34, 0.02, [sx * 0.14, 1.88, 0.34], { rz: sx * 0.7, c: '#0a0a0a' });
      B.sph('vc', 0.05, [0, 1.95, 0.34], { c: '#0a0a0a', s: [1.4, 1, 0.6] });
      for (const sx of [-0.75, -0.55, 0.55, 0.75]) { B.cyl('brass', 0.05, 0.06, 0.04, [sx, 0.845, 0.4], { seg: 10 }); B.cyl('vc', 0.03, 0.03, 0.3, [sx, 1.01, 0.4], { seg: 10, c: '#f6f4ee' }); B.sph('glow', 0.018, [sx, 1.19, 0.4], { c: '#ffd890', s: [1, 1.8, 1] }); }
      B.cyl('brass', 0.12, 0.09, 0.1, [0, 0.875, 0.55], { seg: 14 }); for (const dx of [-0.03, 0, 0.03]) B.cyl('vc', 0.003, 0.003, 0.22, [dx, 1.03, 0.55], { seg: 4, c: '#8a3a1a' });
      for (const sx of [-0.35, 0.35]) { B.cyl('vc', 0.13, 0.1, 0.03, [sx, 0.84, 0.58], { seg: 14, c: '#f2efe6' }); for (let k = 0; k < 4; k++) B.sph('vc', 0.045, [sx + (k % 2 - 0.5) * 0.07, 0.89 + (k > 1 ? 0.05 : 0), 0.58 + (k % 2 ? 0.02 : -0.02)], { c: k % 2 ? '#e8a030' : '#c8302a' }); }
      DECO.sign(B, 0.55, 0.28, [0, 2.45, 0.2], 4);
    });
    for (const s of [-1, 1]) {   // 花圈（三腳架＋白黃菊花圈）
      const x = ox + s * 1.45, z = -D2 + 0.55;
      for (const a of [0, 2.1, 4.2]) B.rod('dark', [x + Math.cos(a) * 0.22, 0, z + Math.sin(a) * 0.12], [x, 1.15, z], 0.012);
      B.add('vc', new T.TorusGeometry(0.36, 0.08, 8, 24), { p: [x, 1.45, z + 0.04], c: '#f2f0e8' });
      for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; B.sph('vc', 0.055, [x + Math.cos(a) * 0.36, 1.45 + Math.sin(a) * 0.36, z + 0.1], { c: k % 3 ? '#f6f2e6' : '#f0c840', ws: 8, hs: 5 }); }
      B.add('vc', new T.CircleGeometry(0.2, 20), { p: [x, 1.45, z + 0.06], c: '#1a1a1a' }); B.box('vc', 0.06, 0.6, 0.01, [x + s * 0.1, 1.05, z + 0.1], { c: '#f6f4ee' });
    }
    { const z = -D2 + 1.75; B.box('dark', 2.0, 0.08, 0.7, [ox, 0.08, z]); B.rbox('walnut', 1.9, 0.46, 0.6, 0.03, [ox, 0.38, z]); B.rbox('dark', 1.96, 0.1, 0.66, 0.03, [ox, 0.66, z]); B.box('dark', 1.6, 0.06, 0.5, [ox, 0.74, z]);
      for (const sx of [-0.6, 0, 0.6]) for (const sz of [-1, 1]) B.box('brass', 0.12, 0.03, 0.03, [ox + sx, 0.4, z + sz * 0.315]);
      B.box('vc', 0.5, 0.006, 0.68, [ox, 0.775, z], { c: '#f2efe6' }); }
    const h = ctx.halo('#ffd890', 1.0, 0.3); h.position.set(ox, 1.15, -D2 + 0.4); root.add(h);
  }
};

THEMES.rabbit = {
  name: '白兔遊樂園', bg: '#0e0610', fog: ['#1a0a18', 0.04], env: 'warm-room', envI: 0.55, exposure: 1.04, table: 'round',
  light: { sky: '#ffd0e8', ground: '#2a1030', hemi: 0.6, key: ['#ffe2f0', 0.85], lamp: ['#ffb8d8', 10] },
  hlC: '#ffd84a', scriptC: '#8a1c3a', furnKey: 'lacquerW', armKey: 'velvet', recKey: 'lacquer', wain: 0.9, wainKey: 'wallLow', wallUV: 1.0, floorUV: 1.2, runner: false,
  mats: {
    wall: () => stdTex(TX.stripes('#f4cfdc', '#fbe8ee', 8), { roughness: 0.8 }), wallLow: () => new T.MeshStandardMaterial({ color: '#8a1c3a', roughness: 0.5 }),
    floor: () => stdTex(TX.checker('#2a1424', '#f2c4d4', 4), { roughness: 0.4 }), ceil: () => new T.MeshStandardMaterial({ color: '#2a0e26', roughness: 0.9 }),
    trim: () => MAT.gold({}), trim2: () => new T.MeshStandardMaterial({ color: '#f6efe2', roughness: 0.45 }), base: () => MAT.gold({}),
    top: () => new T.MeshStandardMaterial({ color: '#f6efe2', roughness: 0.35 }), rim: () => MAT.gold({}), door: () => new T.MeshStandardMaterial({ color: '#c23a5a', roughness: 0.45 }),
    bulbA: basicVC, bulbB: basicVC, canopy: () => stdTex(TX.stripes('#d8304a', '#fff3e2', 2), { roughness: 0.7, side: T.DoubleSide }),
    boards: () => glowMat(TX2.boards('rabbit'), { intensity: 0.45, transparent: true }), mirrorT: () => new T.MeshStandardMaterial({ map: TX2.mirror(), roughness: 0.08, metalness: 0.6 }), fur: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  },
  dims: (tb) => { const W = Math.max(8.4, 2 * tb.R + 5.6); return { W, D: W + 1.2, H: 3.6 }; },
  chair: (B, s) => CHAIR.stool(B, s),
  slots: roundSlots,
  decor(ctx, tb) {
    const { B, H, D, W, pal, root } = ctx, D2 = D / 2, R = tb.R;
    // 旋轉木馬頂篷（桌子正上方，會慢慢轉）
    const can = new T.Group(); can.position.set(0, H - 0.8, 0); root.add(can);
    {
      const BB = batch(); BB.add('canopy', new T.ConeGeometry(0.6, 0.45, 16, 1, true), { p: [0, 0.5, 0] });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; BB.rod('trim', [Math.cos(a) * 0.55, 0.29, Math.sin(a) * 0.55], [Math.cos(a) * (R + 0.3), 0, Math.sin(a) * (R + 0.3)], 0.012); }
      BB.add('trim', new T.TorusGeometry(R + 0.3, 0.025, 6, 32), { p: [0, 0, 0], rx: PI / 2 }); BB.sph('trim', 0.08, [0, 0.76, 0], {});
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; BB.sph(i % 2 ? 'bulbA' : 'bulbB', 0.035, [Math.cos(a) * (R + 0.3), -0.04, Math.sin(a) * (R + 0.3)], { c: '#ffe7a8', ws: 8, hs: 6 }); BB.add('canopy', new T.ConeGeometry(0.09, 0.14, 3, 1, true), { p: [Math.cos(a) * (R + 0.3), -0.1, Math.sin(a) * (R + 0.3)], rx: PI, ry: -a }); }
      BB.cyl('trim', 0.03, 0.03, 0.75, [0, 0.95, 0], { seg: 8 }); BB.build(can, pal);
    }
    // 牆上的燈串（沿四面牆的垂弧）
    const W2 = W / 2 - 0.08, D2b = D2 - 0.08;
    const string = (ax, az, bx, bz, n) => { for (let i = 0; i <= n; i++) { const k = i / n, x = ax + (bx - ax) * k, z = az + (bz - az) * k, y = H - 0.25 - Math.sin(k * PI) * 0.35; B.sph(i % 2 ? 'bulbA' : 'bulbB', 0.03, [x, y, z], { c: ['#ffe7a8', '#ff9ac8', '#a8e8ff'][i % 3], ws: 8, hs: 6 }); } };
    for (let k = 0; k < 3; k++) { const x0 = -W2 + k * W2 * 2 / 3; string(x0, -D2b, x0 + W2 * 2 / 3, -D2b, 8); }
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const z0 = -D2b + k * D2b * 2 / 3; string(sx * W2, z0, sx * W2, z0 + D2b * 2 / 3, 8); }
    const bA = pal.get('bulbA'), bB = pal.get('bulbB');
    ctx.anim((dt, t, E) => { const ph = E.red ? 0.5 : (Math.floor(t * 2.5) % 2); const lv = 1 - E.level * 0.15; bA.color.setScalar((ph ? 1 : 0.35) * lv); bB.color.setScalar((ph ? 0.35 : 1) * lv); can.rotation.y += dt * (E.red ? 0.02 : 0.12); });
    // 售票亭（後牆中央）
    onWall(ctx, 'back', 0, (B) => {
      B.box('wallLow', 1.5, 1.1, 0.8, [0, 0.55, 0.42]); B.box('trim2', 1.6, 0.06, 0.9, [0, 1.12, 0.45]);
      for (const sx of [-1, 1]) B.box('trim2', 0.08, 1.0, 0.08, [sx * 0.7, 1.6, 0.8]);
      B.box('glass', 1.32, 0.9, 0.01, [0, 1.6, 0.8]); B.box('trim', 0.4, 0.12, 0.02, [0, 1.17, 0.83]);
      B.add('canopy', new T.ConeGeometry(1.05, 0.5, 4, 1, true), { p: [0, 2.35, 0.45], ry: PI / 4, s: [1.05, 1, 0.65] });
      DECO.sign(B, 1.1, 0.55, [0, 2.75, 0.05], 0); DECO.sign(B, 0.6, 0.3, [0, 0.8, 0.83], 2);
    });
    // 鏡子（左牆）＋布偶（右後角堆一堆）
    onWall(ctx, 'left', 1.0, (B) => { B.add('mirrorT', new T.CircleGeometry(0.5, 28), { p: [0, 1.55, 0.05], s: [0.9, 1.6, 1] }); B.add('trim', new T.TorusGeometry(0.5, 0.04, 8, 32), { p: [0, 1.55, 0.05], s: [0.9, 1.6, 1] }); DECO.sign(B, 0.7, 0.35, [0, 2.65, 0.04], 4); });
    const bunny = (x, z, s, c, ry) => {
      B.push(x, 0, z, ry); B.sph('fur', 0.16 * s, [0, 0.15 * s, 0], { c, s: [1, 0.9, 0.85] }); B.sph('fur', 0.12 * s, [0, 0.36 * s, 0.02 * s], { c });
      for (const sx of [-1, 1]) { B.sph('fur', 1, [sx * 0.05 * s, 0.53 * s, 0], { s: [0.035 * s, 0.13 * s, 0.025 * s], rz: -sx * 0.18, c }); B.sph('fur', 0.05 * s, [sx * 0.1 * s, 0.05 * s, 0.1 * s], { c }); B.sph('vc', 0.014 * s, [sx * 0.045 * s, 0.39 * s, 0.12 * s], { c: '#8a1020' }); }
      B.sph('vc', 0.02 * s, [0, 0.35 * s, 0.135 * s], { c: '#ff8aa8' }); B.add('vc', new T.TorusGeometry(0.06 * s, 0.012 * s, 5, 12), { p: [0, 0.27 * s, 0.04 * s], rx: PI / 2 + 0.3, c: '#d8304a' }); B.pop();
    };
    bunny(W / 2 - 0.6, -D2 + 0.7, 1.6, '#f6f0ea', -0.6); bunny(W / 2 - 1.15, -D2 + 0.55, 1.2, '#f2c4d4', -0.2); bunny(W / 2 - 0.5, -D2 + 1.3, 1.1, '#d8d0e8', -1.2); bunny(-3.5, -D2 + 0.45, 1.3, '#f6f0ea', 0.4);
    // 爆米花推車（左後角）
    { const x = -W / 2 + 0.8, z = D2 - 2.4; B.box('wallLow', 0.7, 0.7, 0.5, [x, 0.5, z]); B.box('glass', 0.66, 0.5, 0.46, [x, 1.1, z]); B.sph('vc', 0.25, [x, 0.95, z], { s: [1.2, 0.5, 0.8], c: '#fff1c0' }); B.box('trim2', 0.76, 0.06, 0.56, [x, 1.38, z]); for (const sx of [-1, 1]) B.add('iron', new T.TorusGeometry(0.15, 0.02, 6, 16), { p: [x + sx * 0.36, 0.16, z], ry: PI / 2 }); }
    onWall(ctx, 'right', 1.0, (B) => { DECO.sign(B, 0.9, 0.45, [0, 2.2, 0.03], 3); DECO.sign(B, 0.7, 0.35, [0, 1.65, 0.03], 5); });
  },
  room(ctx, i) {
    const { B, ox, H, D } = ctx, D2 = D / 2;
    for (let k = 0; k <= 10; k++) B.sph(k % 2 ? 'bulbA' : 'bulbB', 0.03, [ox - 3 + k * 0.6, H - 0.3 - Math.sin(k / 10 * PI) * 0.3, -D2 + 0.1], { c: '#ffe7a8', ws: 8, hs: 6 });
    DECO.pendant(B, ox, H - 0.8, 0.2, H, { shade: 'trim' });
    if (i % 2) { onWall(ctx, 'back', 0, (B) => { for (let k = 0; k < 3; k++) { B.add('mirrorT', new T.PlaneGeometry(0.62, 1.9), { p: [-0.7 + k * 0.7, 1.15, 0.06 + (k % 2) * 0.05], ry: (k - 1) * 0.2 }); B.box('trim', 0.68, 0.05, 0.08, [-0.7 + k * 0.7, 2.13, 0.06]); } DECO.sign(B, 0.7, 0.35, [0, 2.55, 0.04], 4); }); }
    else { onWall(ctx, 'back', 0, (B) => { B.cyl('trim', 0.015, 0.015, 2.2, [0, 1.8, 0.4], { rz: PI / 2, seg: 6 }); for (let k = 0; k < 6; k++) B.box('vc', 0.3, 0.8, 0.04, [-0.9 + k * 0.36, 1.35, 0.4], { ry: 0.3 * Math.sin(k), c: ['#d8304a', '#f6efe2', '#4a1d6a', '#ffd84a'][k % 4] }); DECO.sign(B, 0.7, 0.35, [0, 2.4, 0.04], 1); }); }
  }
};

THEMES.train = {
  name: '永夜列車', bg: '#04050a', fog: ['#0a0c16', 0.03], env: 'warm-room', envI: 0.5, exposure: 1.02, table: 'long', sway: true,
  light: { sky: '#ffe2c0', ground: '#2a1810', hemi: 0.5, key: ['#ffe8cc', 0.7], keyPos: [1, 6, 3], lamp: ['#ffcf98', 7] },
  hlC: '#ffd98a', scriptC: '#141a30', furnKey: 'walnut', armKey: 'velvetB', recKey: 'iron', wain: 0.9, wainKey: 'walnut', wallUV: 1.2, floorUV: 1.2, runnerKey: 'velvetB', lampY: 2.15,
  dims: (tb) => ({ W: 3.5, D: Math.max(10.5, tb.L + 7), H: 2.65 }),
  mats: {
    wall: () => MAT.walnut({}), floor: () => new T.MeshStandardMaterial({ map: TX.runner('#3a0c18', '#c89b52'), roughness: 0.95 }), ceil: () => new T.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.8 }),
    trim: () => MAT.brass({ polish: 0.8 }), trim2: () => MAT.darkWood({}), base: () => MAT.brass({ polish: 0.6 }), top: () => new T.MeshStandardMaterial({ color: '#f3ece0', roughness: 0.75 }), rim: () => MAT.darkWood({}), door: () => MAT.darkWood({}),
    outside: () => basicTex(ownTex(TX2.land(), 1, 1), { transparent: false, side: T.FrontSide }), arch: () => new T.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.8, side: T.BackSide }), lampS: () => new T.MeshStandardMaterial({ color: '#f0d8a8', emissive: new T.Color('#ffc070'), emissiveIntensity: 0.6, roughness: 0.6 }),
    boards: () => glowMat(TX2.boards('train'), { intensity: 0.35, transparent: true })
  },
  chair: (B, s) => CHAIR.dining(B, s, { wood: 'dark', high: true, tint: '#101428' }),
  slots(ctx, wallSlot, doorSlot, tb) {
    const W2 = ctx.W / 2 - 0.02, D2 = ctx.D / 2 - 0.02, e = tb.win.end;   // 窗戶那一段（|z|<e）之外才放
    wallSlot(-W2, -e - 0.95, PI / 2); wallSlot(W2, -e - 0.95, -PI / 2); wallSlot(-W2, -e - 2.3, PI / 2); wallSlot(W2, -e - 2.3, -PI / 2);
    doorSlot(0, -D2, 0); doorSlot(-W2, e + 0.75, PI / 2); doorSlot(W2, e + 0.75, -PI / 2);
    wallSlot(-W2, e + 2.05, PI / 2); wallSlot(W2, e + 2.05, -PI / 2);
  },
  decor(ctx, tb) {
    const { B, H, D, W, pal } = ctx, D2 = D / 2, L = tb.L, W2 = W / 2;
    // 圓弧天花板
    B.add('arch', new T.CylinderGeometry(W2, W2, D, 24, 1, true, -PI / 2, PI).scale(1, 1, 0.25), { p: [0, H - 0.45, 0], rx: -PI / 2 });
    // 兩側的窗（只在桌子那一段）＋行李架
    const { nW, span } = tb.win;
    for (const side of ['left', 'right']) {
      for (let k = 0; k < nW; k++) { const z = -span / 2 + k * 1.2; onWall(ctx, side, z, (B) => DECO.window(B, { w: 0.85, h: 0.8, y: 1.0, out: 'outside', outUV: 3, frame: 'trim', mull: [1, 1], sill: true })); }
      onWall(ctx, side, 0, (B) => { B.box('trim', L + 2.2, 0.02, 0.02, [0, 2.12, 0.35]); B.box('trim', L + 2.2, 0.02, 0.02, [0, 2.12, 0.18]); for (let k = 0; k < 8; k++) B.rod('trim', [-(L + 2) / 2 + k * (L + 2) / 7, 2.3, 0.02], [-(L + 2) / 2 + k * (L + 2) / 7, 2.12, 0.35], 0.008); B.rbox('vc', 0.5, 0.25, 0.3, 0.03, [side === 'left' ? 0.6 : -0.9, 2.26, 0.25], { c: side === 'left' ? '#6a3a22' : '#3a2a4a' }); });
    }
    const out = pal.get('outside');
    ctx.anim((dt, t, E) => { out.map.offset.x += dt * (E.red ? 0.03 : 0.22); out.color.setScalar(1 + E.lightning * 2); });
    // 桌上的小檯燈
    for (let k = 0; k < 2; k++) { const z = -L / 2 + 0.55 + k * (L - 1.1); B.cyl('trim', 0.05, 0.06, 0.02, [0, B_TOP + 0.01, z], { seg: 12 }); B.cyl('trim', 0.008, 0.008, 0.22, [0, B_TOP + 0.12, z], { seg: 6 }); B.add('lampS', GEO.lathe([[0.03, 0.1], [0.06, 0.08], [0.1, 0.0], [0.0, 0.0]], 14), { p: [0, B_TOP + 0.22, z] }); const h = ctx.halo('#ffc070', 0.6, 0.4); h.position.set(0, B_TOP + 0.27, z); ctx.root.add(h); }
    // 天花板吊燈一排
    for (let k = -2; k <= 2; k++) { B.cyl('trim', 0.06, 0.06, 0.04, [0, H - 0.2, k * 2.0], { seg: 12 }); B.sph('glow', 0.07, [0, H - 0.27, k * 2.0], { c: '#ffe0b0', s: [1, 0.6, 1] }); }
    // 盡頭的牆：車廂號碼、時刻表
    onWall(ctx, 'back', 0, (B) => { DECO.sign(B, 0.5, 0.25, [-1.15, 1.85, 0.03], 1); DECO.sign(B, 0.4, 0.2, [1.15, 1.85, 0.03], 2); DECO.sign(B, 0.6, 0.3, [1.15, 1.45, 0.03], 0); });
    void W2;
  },
  room(ctx, i) {
    const { B, ox, H, D } = ctx, D2 = D / 2;
    // 臥鋪：上下舖
    onWall(ctx, 'back', 0, (B) => { for (const y of [0.45, 1.5]) { B.box('walnut', 1.9, 0.08, 0.8, [0, y, 0.42]); B.rbox('vc', 1.8, 0.12, 0.72, 0.04, [0, y + 0.1, 0.42], { c: '#efe6d2' }); B.rbox('vc', 0.4, 0.1, 0.3, 0.04, [-0.65, y + 0.2, 0.42], { c: '#ffffff' }); B.rbox('vc', 0.7, 0.04, 0.6, 0.02, [0.3, y + 0.17, 0.45], { c: i % 2 ? '#3a2a4a' : '#5a1a22' }); } B.box('trim', 0.03, 2.2, 0.03, [0.95, 1.1, 0.8]); for (let k = 0; k < 5; k++) B.box('trim', 0.3, 0.02, 0.02, [0.95, 0.7 + k * 0.3, 0.8], { ry: PI / 2 }); });
    onWall(ctx, 'left', 0.25, (B) => DECO.window(B, { w: 1.0, h: 0.8, y: 1.0, out: 'outside', outUV: 3, frame: 'trim', mull: [1, 1] }));
    DECO.pendant(B, ox, H - 0.6, 0.2, H, { shade: 'trim' });
    DECO.sign(B, 0.6, 0.3, [ox, 2.4, -D2 + 0.04], 3);
  }
};

THEMES.neon = {
  name: '新霓之城', bg: '#05020a', fog: ['#0e0618', 0.045], env: 'studio', envI: 0.3, exposure: 1.0, table: 'round',
  light: { sky: '#8a5aff', ground: '#10061a', hemi: 0.45, key: ['#a8c8ff', 0.6], lamp: ['#ff4ad8', 9] },
  flicker: 0.02, hlC: '#4af6ff', scriptC: '#1a0f2e', furnKey: 'lacquerK', armKey: 'leather', recKey: 'lacquerK', flatScreen: true, exitC: '#3aff8a', wain: 0, wallUV: 1.2, floorUV: 0.8, runner: false, inlay: false,
  mats: {
    wall: () => stdTex(TX.panel('#16141c', '#2a2636', '#ff2bd6'), { roughness: 0.6, metalness: 0.3 }), floor: () => stdTex(TX2.grate(), { roughness: 0.5, metalness: 0.5 }), ceil: () => new T.MeshStandardMaterial({ color: '#0a0910', roughness: 0.8 }),
    trim: () => MAT.chrome({}), trim2: () => new T.MeshStandardMaterial({ color: '#2a2836', roughness: 0.4, metalness: 0.6 }), base: () => new T.MeshStandardMaterial({ color: '#1a1822', roughness: 0.5, metalness: 0.6 }),
    top: () => new T.MeshStandardMaterial({ color: '#101018', roughness: 0.15, metalness: 0.6 }), rim: () => new T.MeshStandardMaterial({ color: '#22202c', roughness: 0.3, metalness: 0.8 }), door: () => new T.MeshStandardMaterial({ color: '#2a2836', roughness: 0.35, metalness: 0.7 }),
    neonA: basicVC, neonB: basicVC, signs: () => basicTex(TX2.boards('neon'), { blending: T.AdditiveBlending }), signs2: () => basicTex(TX2.boards('neon'), { blending: T.AdditiveBlending }),
    camsT: () => basicTex(TX2.cams(), { transparent: false, side: T.FrontSide }), staticT: () => basicTex(ownTex(TX2.static(), 1, 1), { blending: T.AdditiveBlending, opacity: 0.25 }),
    shell: () => new T.MeshStandardMaterial({ color: '#0d0b0c', roughness: 0.25, metalness: 0.3, side: T.DoubleSide }),
    term: () => basicTex(screenTex('neon'), { transparent: false, side: T.FrontSide }), outside: () => basicTex(TX2.night('city'), { transparent: false, side: T.FrontSide }), cable: () => new T.MeshStandardMaterial({ color: '#0a0a0e', roughness: 0.6 })
  },
  chair: (B, s) => CHAIR.shell(B, s),
  slots: roundSlots,
  decor(ctx, tb) {
    const { B, H, D, W, pal } = ctx, D2 = D / 2, R = tb.R;
    // 桌緣一圈光
    B.add('neonA', new T.TorusGeometry(R + 0.01, 0.012, 4, 56), { p: [0, B_TOP - 0.02, 0], rx: PI / 2, c: '#4af6ff' });
    B.add('neonB', new T.TorusGeometry(R * 0.55, 0.008, 4, 40), { p: [0, B_TOP + 0.003, 0], rx: PI / 2, c: '#ff3ad8' });
    // 天花板的環形燈
    B.add('neonA', new T.TorusGeometry(R + 0.2, 0.03, 6, 48), { p: [0, H - 0.05, 0], rx: PI / 2, c: '#ff3ad8' });
    // 後牆：監視器牆（3×3）
    onWall(ctx, 'back', 0, (B) => {
      B.box('trim2', 2.3, 1.75, 0.35, [0, 1.65, 0.18]);
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const x = -0.74 + i * 0.74, y = 1.08 + j * 0.56, k = (i + j * 3) % 4; B.box('lacquerK', 0.7, 0.52, 0.06, [x, y, 0.38]); B.add('camsT', uvRect(new T.PlaneGeometry(0.62, 0.44), k * 0.25, 0, k * 0.25 + 0.25, 1), { p: [x, y, 0.412] }); B.plane('staticT', 0.62, 0.44, [x, y, 0.416]); }
      B.box('lacquerK', 2.4, 0.08, 0.6, [0, 0.75, 0.3]); B.box('trim2', 2.4, 0.7, 0.5, [0, 0.38, 0.26]);
      for (let k = 0; k < 14; k++) B.box('neonA', 0.05, 0.02, 0.02, [-1.0 + k * 0.15, 0.8, 0.6], { c: ['#4af6ff', '#ff3ad8', '#9aff5a'][k % 3] });
    });
    const stT = pal.get('staticT');
    ctx.anim((dt, t, E) => { if (E.red) return; if ((t * 14 | 0) !== (ctx._st | 0)) { ctx._st = t * 14; stT.map.offset.set(Math.random(), Math.random()); } stT.opacity = 0.18 + E.level * 0.12 + (n1(t * 3) > 0.85 ? 0.4 : 0); });
    // 霓虹招牌（側牆）＋窗外的城市
    onWall(ctx, 'left', 1.0, (B) => { B.add('signs', cell8(new T.PlaneGeometry(1.4, 0.7), 0), { p: [0, 2.2, 0.06] }); B.add('signs2', cell8(new T.PlaneGeometry(0.9, 0.45), 1), { p: [0, 1.45, 0.06] }); });
    onWall(ctx, 'right', 1.0, (B) => { DECO.window(B, { w: 1.4, h: 1.2, y: 1.0, out: 'outside', frame: 'trim2', mull: [3, 1] }); B.add('signs', cell8(new T.PlaneGeometry(0.9, 0.45), 2), { p: [0, 2.55, 0.06] }); });
    onWall(ctx, 'back', -3.2, (B) => { B.add('signs2', cell8(new T.PlaneGeometry(0.8, 0.4), 3), { p: [0, 2.4, 0.06] }); });
    onWall(ctx, 'back', 3.2, (B) => { B.add('signs', cell8(new T.PlaneGeometry(0.8, 0.4), 5), { p: [0, 2.4, 0.06] }); });
    const s1 = pal.get('signs'), s2 = pal.get('signs2');
    ctx.anim((dt, t, E) => { const bz = E.red ? 1 : (n1(t * 6) > 0.12 + E.level * 0.08 ? 1 : 0.25); s1.opacity = bz; s2.opacity = E.red ? 1 : 0.75 + 0.25 * Math.sin(t * 3); });
    // 電子終端機（兩個角落）
    for (const sx of [-1, 1]) {
      const x = sx * 3.3, z = -D2 + 0.4; B.push(x, 0, z, 0);
      B.box('trim2', 0.6, 1.0, 0.45, [0, 0.5, 0]); B.box('lacquerK', 0.62, 0.5, 0.06, [0, 1.25, -0.1], { rx: -0.3 }); B.add('term', new T.PlaneGeometry(0.54, 0.42), { p: [0, 1.255, -0.067], rx: -0.3 });
      B.box('lacquerK', 0.56, 0.04, 0.3, [0, 1.0, 0.12], { rx: 0.15 }); B.box('neonA', 0.6, 0.015, 0.015, [0, 0.9, 0.23], { c: sx > 0 ? '#ff3ad8' : '#4af6ff' }); B.pop();
    }
    // 地上的電纜
    for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 8; i++) pts.push(V3(-W / 2 + 0.3 + i * 0.5 + k * 0.3, 0.02, -D2 + 0.4 + Math.sin(i + k) * 0.25 + k * 0.15)); B.add('cable', GEO.tube(pts, 0.018, { segments: 24 }), {}); }
    const nA = pal.get('neonA'); ctx.anim((dt, t, E) => { nA.color.setScalar(E.red ? 1 : 0.85 + 0.15 * Math.sin(t * 2.2)); });
    void H;
  },
  room(ctx, i) {
    const { B, ox, H, D } = ctx, D2 = D / 2;
    onWall(ctx, 'back', 0, (B) => { for (const x of [-0.5, 0.5]) { B.box('lacquerK', 0.9, 2.1, 0.7, [x, 1.05, 0.38]); for (let k = 0; k < 12; k++) B.box(k % 3 ? 'neonA' : 'neonB', 0.04, 0.015, 0.01, [x - 0.3 + (k % 4) * 0.2, 0.3 + Math.floor(k / 4) * 0.6, 0.735], { c: k % 3 ? '#4af6ff' : '#9aff5a' }); } });
    B.add('neonA', new T.TorusGeometry(0.6, 0.02, 4, 32), { p: [ox, H - 0.3, 0.2], rx: PI / 2, c: '#4af6ff' });
    onWall(ctx, 'left', 0.25, (B) => { B.add('signs', cell8(new T.PlaneGeometry(0.9, 0.45), i % 2 ? 6 : 4), { p: [0, 2.0, 0.06] }); });
    void D2;
  }
};

THEMES.school = {
  name: '放學後的教室', bg: '#0c0806', fog: ['#1a1210', 0.035], env: 'warm-room', envI: 0.55, exposure: 1.05, table: 'round',
  light: { sky: '#ffd8b0', ground: '#3a2a1a', hemi: 0.7, key: ['#ffc890', 1.2], keyPos: [-5, 4, -2], lamp: ['#fff0dc', 7] },
  hlC: '#ffd98a', scriptC: '#3a2a40', furnKey: 'oak', armKey: 'leather', recKey: 'lacquerW', wain: 0.9, wainKey: 'oak', wallUV: 1.2, floorUV: 1.2, runner: false, inlay: false,
  mats: {
    wall: () => new T.MeshStandardMaterial({ color: '#e8dfca', roughness: 0.9 }), floor: () => MAT.oak({}), ceil: () => stdTex(TX.ceilingTiles('#ebe6da', '#c9c2b2'), { roughness: 0.95 }),
    trim: () => new T.MeshStandardMaterial({ color: '#7a6a52', roughness: 0.6 }), trim2: () => new T.MeshStandardMaterial({ color: '#8a7a62', roughness: 0.55 }), base: () => new T.MeshStandardMaterial({ color: '#4a3a2a', roughness: 0.6 }),
    top: () => MAT.oak({}), rim: () => new T.MeshStandardMaterial({ color: '#5a6a5e', roughness: 0.5, metalness: 0.4 }), door: () => new T.MeshStandardMaterial({ color: '#b8a888', roughness: 0.55 }),
    board: () => new T.MeshStandardMaterial({ map: TX2.blackboard(), roughness: 0.85 }), outside: () => basicTex(TX2.night('dusk'), { transparent: false, side: T.FrontSide }),
    curtainS: () => new T.MeshStandardMaterial({ color: '#d8ecd8', roughness: 0.9, side: T.DoubleSide, transparent: true, opacity: 0.92 }), clockface: () => new T.MeshStandardMaterial({ map: TX2.clockFace(false), roughness: 0.4 }),
    locker: () => new T.MeshStandardMaterial({ color: '#6a8aa0', roughness: 0.45, metalness: 0.45 }), boards: () => glowMat(TX2.boards('school'), { intensity: 0.25, transparent: true })
  },
  chair: (B, s) => CHAIR.school(B, s),
  slots: roundSlots,
  decor(ctx) {
    const { B, H, D, W, pal, root } = ctx, D2 = D / 2;
    // 黑板（後牆）
    onWall(ctx, 'back', 0, (B) => { B.box('trim', 2.45, 1.1, 0.04, [0, 1.65, 0.02]); B.add('board', new T.PlaneGeometry(2.35, 1.0), { p: [0, 1.65, 0.045] }); B.box('trim', 2.35, 0.04, 0.1, [0, 1.1, 0.08]); for (let k = 0; k < 4; k++) B.box('vc', 0.08, 0.015, 0.015, [-0.5 + k * 0.15, 1.09, 0.08], { c: ['#ffffff', '#ff9aaa', '#fff3a0', '#ffffff'][k] }); B.box('vc', 0.2, 0.05, 0.08, [0.6, 1.1, 0.08], { c: '#3a3a3a' }); DECO.sign(B, 0.6, 0.3, [0, 2.6, 0.03], 0); });
    // 時鐘（黑板上方偏右）＋秒針
    onWall(ctx, 'back', 2.0, (B) => { B.cyl('trim', 0.21, 0.21, 0.04, [0, 2.6, 0.02], { rx: PI / 2, seg: 28 }); B.add('clockface', new T.CircleGeometry(0.2, 28), { p: [0, 2.6, 0.042] }); B.add('trim', new T.TorusGeometry(0.2, 0.015, 6, 28), { p: [0, 2.6, 0.045] }); });
    const sec = new T.Mesh(new T.BoxGeometry(0.006, 0.17, 0.003).translate(0, 0.07, 0), new T.MeshBasicMaterial({ color: '#c02020' })); sec.position.set(2.0, 2.6, -D2 + 0.055); root.add(sec);
    ctx.anim((dt, t, E) => { sec.rotation.z = -Math.floor(t) / 60 * TAU * (E.rewind ? -30 : 1); });
    ctx.clock = sec;
    // 左牆：窗（夕陽）
    for (const z of [-2.1, 0.0, 2.1]) onWall(ctx, 'left', z, (B) => DECO.window(B, { w: 1.4, h: 1.5, y: 0.95, out: 'outside', frame: 'trim2', mull: [2, 2] }));
    // 右牆：置物櫃
    onWall(ctx, 'right', 1.0, (B) => { for (let k = 0; k < 4; k++) { B.box('locker', 0.38, 1.7, 0.42, [-0.6 + k * 0.4, 0.85, 0.22]); for (let j = 0; j < 4; j++) B.box('iron', 0.2, 0.012, 0.01, [-0.6 + k * 0.4, 1.4 + (j % 2) * 0.03 - Math.floor(j / 2) * 0.06, 0.435]); } DECO.sign(B, 0.7, 0.35, [0, 2.2, 0.03], 2); });
    // 後方的課桌（兩排，被推到角落）
    const desk = (x, z, ry) => { B.push(x, 0, z, ry); B.rbox('oak', 0.6, 0.03, 0.42, 0.01, [0, 0.72, 0], { uv: 0.5 }); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.rod('rim', [a * 0.26, 0, b * 0.17], [a * 0.26, 0.71, b * 0.17], 0.012); B.box('rim', 0.56, 0.1, 0.36, [0, 0.62, -0.02]); B.pop(); };
    desk(-W / 2 + 1.4, -D2 + 0.8, 0.1); desk(-W / 2 + 2.15, -D2 + 0.85, -0.05); desk(W / 2 - 1.3, -D2 + 0.9, 0.2);
    // 保健室的隔簾（右後角，會輕輕飄）
    const cur = new T.Group(); cur.position.set(W / 2 - 1.0, 0, -D2 + 1.0); root.add(cur);
    { const BB = batch(); BB.cyl('rim', 0.012, 0.012, 1.8, [-0.9, H - 0.4, 0], { rz: PI / 2, seg: 6 }); BB.build(cur, pal); }
    const panels = []; for (let k = 0; k < 6; k++) { const m = new T.Mesh(new T.PlaneGeometry(0.32, H - 0.65, 1, 4).translate(0, -(H - 0.65) / 2, 0), pal.get('curtainS')); m.position.set(-1.7 + k * 0.3, H - 0.42, (k % 2) * 0.05); m.rotation.y = (k % 2 ? 0.25 : -0.25); m.castShadow = true; cur.add(m); panels.push(m); }
    // 六片布簾合成一個 mesh，每幀照各片的角度重算頂點
    const curM = liveMerge(cur, pal.get('curtainS'), panels.map((m) => { cur.remove(m); return { geo: m.geometry, o: m }; })); curM.mesh.castShadow = true;
    ctx.anim((dt, t, E) => { if (E.red) return; panels.forEach((m, k) => { m.rotation.x = Math.sin(t * 0.9 + k) * 0.05 * (0.5 + E.weather * 0.5) + (E.level >= 2 ? Math.max(0, n1(t * 0.5 + k) - 0.7) * 0.6 : 0); }); curM.update(); });
    // 日光燈
    for (const [x, z] of [[-1.5, -1.2], [1.5, -1.2], [-1.5, 1.4], [1.5, 1.4]]) DECO.fluoro(B, x, H - 0.06, z, 1.2, 0, { c: '#fff6e8' });
  },
  room(ctx, i) {
    const { B, ox, H, D } = ctx, D2 = D / 2;
    DECO.fluoro(B, ox, H - 0.06, 0, 1.2, 0, { c: '#fff6e8' });
    if (i % 2) { const x = ox, z = -D2 + 1.05; B.box('rim', 0.9, 0.05, 1.9, [x, 0.55, z]); B.rbox('vc', 0.86, 0.14, 1.8, 0.04, [x, 0.64, z], { c: '#f3f6f0' }); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl('rim', 0.02, 0.02, 0.55, [x + a * 0.4, 0.275, z + b * 0.9], { seg: 8 }); B.cyl('rim', 0.012, 0.012, 2.0, [x + 0.7, H - 0.35, z], { rx: PI / 2, seg: 6 }); for (let k = 0; k < 6; k++) B.box('curtainS', 0.02, H - 0.7, 0.32, [x + 0.7 + (k % 2) * 0.04, (H - 0.7) / 2 + 0.3, z - 0.8 + k * 0.32], { ry: (k % 2 ? 0.2 : -0.2) }); DECO.sign(B, 0.6, 0.3, [ox, 2.4, -D2 + 0.03], 1); }
    else { onWall(ctx, 'back', 0, (B) => { for (let k = 0; k < 5; k++) { B.box('locker', 0.38, 1.7, 0.42, [-0.8 + k * 0.4, 0.85, 0.22]); B.box('iron', 0.2, 0.012, 0.01, [-0.8 + k * 0.4, 1.4, 0.435]); } }); DECO.sign(B, 0.6, 0.3, [ox, 2.4, -D2 + 0.03], 3); }
    onWall(ctx, 'left', 0.25, (B) => DECO.window(B, { w: 1.0, h: 1.3, y: 0.95, out: 'outside', frame: 'trim2', mull: [2, 2] }));
  }
};

THEMES.snow = {
  name: '雪夜山莊', bg: '#05070c', fog: ['#0e1018', 0.035], env: 'warm-room', envI: 0.5, exposure: 1.05, table: 'round',
  light: { sky: '#c8d8ff', ground: '#3a2014', hemi: 0.45, key: ['#b8ccff', 0.5], keyPos: [4, 6, -3], lamp: ['#ffb870', 10] },
  hlC: '#ffd98a', scriptC: '#24344f', furnKey: 'logs2', armKey: 'plaid', recKey: 'iron', wain: 0, wallUV: 1.0, floorUV: 1.4, runner: false,
  mats: {
    wall: () => stdTex(TX.logs('#8a5a32'), { roughness: 0.85 }), floor: () => MAT.oak({}), ceil: () => stdTex(TX.logs('#6a4426'), { roughness: 0.9 }),
    trim: () => MAT.iron({}), trim2: () => stdTex(TX.logs('#5a3a20'), { roughness: 0.85 }), base: () => new T.MeshStandardMaterial({ color: '#3a2414', roughness: 0.8 }),
    top: () => MAT.oak({}), rim: () => stdTex(TX.logs('#5a3a20'), { roughness: 0.85 }), door: () => MAT.oak({}), logs2: () => stdTex(TX.logs('#7a4a28'), { roughness: 0.85 }),
    stone: () => stdTex(TX2.stone(), { roughness: 0.95 }), plaid: () => stdTex(TX2.plaid('#8a1c22', '#1a2a4a'), { roughness: 0.95 }), rugP: () => stdTex(TX2.plaid('#5a1a14', '#c8a060'), { roughness: 1 }),
    outside: () => basicTex(TX2.night('snow'), { transparent: false, side: T.FrontSide }), snowfx: () => basicTex(ownTex(TX2.snowfx(), 1.5, 1.5), { blending: T.AdditiveBlending, opacity: 0.9 }),
    fire: basicVC, ember: () => new T.MeshStandardMaterial({ color: '#2a1008', emissive: new T.Color('#ff5a10'), emissiveIntensity: 1.2, roughness: 0.9 }), boards: () => glowMat(TX2.boards('snow'), { intensity: 0.25, transparent: true }),
    antler: () => new T.MeshStandardMaterial({ color: '#e8dcc4', roughness: 0.7 })
  },
  chair: (B, s) => CHAIR.rustic(B, s),
  slots: roundSlots,
  decor(ctx) {
    const { B, H, D, W, pal, root } = ctx, D2 = D / 2;
    DECO.rug(B, 0, 0, 4.4, 4.4, 'rugP');
    // 天花板的橫樑＋車輪吊燈
    for (const z of [-2.5, 0, 2.5]) B.box('logs2', W, 0.22, 0.24, [0, H - 0.11, z], { uv: 1 });
    B.add('logs2', new T.TorusGeometry(0.55, 0.05, 6, 24), { p: [0, H - 0.8, 0], rx: PI / 2 }); for (let i = 0; i < 3; i++) B.rod('iron', [Math.cos(i / 3 * TAU) * 0.55, H - 0.8, Math.sin(i / 3 * TAU) * 0.55], [0, H - 0.15, 0], 0.006);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; B.cyl('vc', 0.02, 0.02, 0.1, [Math.cos(a) * 0.55, H - 0.7, Math.sin(a) * 0.55], { seg: 8, c: '#efe4cc' }); B.sph('glow', 0.016, [Math.cos(a) * 0.55, H - 0.635, Math.sin(a) * 0.55], { c: '#ffcf7a', s: [1, 1.8, 1] }); }
    // 壁爐（後牆中央）
    onWall(ctx, 'back', 0, (B) => {
      B.box('stone', 2.2, 1.3, 0.6, [0, 0.65, 0.3], { uv: 0.8 }); B.box('stone', 1.6, H - 1.3, 0.5, [0, 1.3 + (H - 1.3) / 2, 0.25], { uv: 0.8 }); B.box('logs2', 2.4, 0.14, 0.7, [0, 1.36, 0.35], { uv: 1 });
      B.box('black', 1.1, 0.8, 0.45, [0, 0.5, 0.39]); B.box('stone', 2.4, 0.12, 0.9, [0, 0.06, 0.45], { uv: 0.8 });
      for (const x of [-0.25, 0.05, 0.3]) B.cyl('logs2', 0.07, 0.07, 0.6, [x * 0.6, 0.2, 0.42], { rz: PI / 2, ry: x, seg: 8 });
      B.add('antler', new T.TorusGeometry(0.25, 0.025, 6, 16, PI), { p: [0, 2.0, 0.52] }); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) B.rod('antler', [sx * (0.1 + k * 0.07), 2.0 + 0.15 + k * 0.04, 0.52], [sx * (0.14 + k * 0.08), 2.0 + 0.3 + k * 0.05, 0.52], 0.012, 0.006);
      B.box('logs2', 0.36, 0.28, 0.06, [0, 1.98, 0.5]);
    });
    const fire = new T.Group(); fire.position.set(0, 0.2, -D2 + 0.45); root.add(fire);
    const flames = []; for (let k = 0; k < 5; k++) { const m = new T.Mesh(new T.ConeGeometry(0.08 + (k % 2) * 0.03, 0.4, 7, 1, true).translate(0, 0.2, 0), pal.get('fire')); const c = new T.Color(k % 2 ? '#ff8a20' : '#ffd060'); const n = m.geometry.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } m.geometry.setAttribute('color', new T.BufferAttribute(a, 3)); m.position.x = -0.24 + k * 0.12; m.userData.noPick = true; fire.add(m); flames.push(m); }
    pal.get('fire').transparent = true; pal.get('fire').opacity = 0.85; pal.get('fire').blending = T.AdditiveBlending; pal.get('fire').depthWrite = false; pal.get('fire').side = T.DoubleSide;
    const fireM = liveMerge(fire, pal.get('fire'), flames.map((m) => { fire.remove(m); return { geo: m.geometry, o: m }; }));   // 五道火焰一個 mesh
    const fh = ctx.halo('#ff9a40', 1.8, 0.55); fh.position.set(0, 0.45, -D2 + 0.6); root.add(fh);
    let fl = null; if (Q().lights >= 5) { fl = W3D.light.point({ pos: [0, 0.6, -D2 + 0.9], color: '#ff9a40', intensity: 6, distance: 7 }); ctx.lights.push(fl); }
    ctx.anim((dt, t, E) => { const k = E.red ? 0.9 : 0.75 + 0.35 * n1(t * 8); flames.forEach((m, i) => { m.scale.set(1, (E.red ? 1 : 0.7 + 0.5 * n1(t * 6 + i * 3)) * (1 - E.level * 0.12), 1); }); fireM.update(); fh.material.opacity = 0.4 * k; if (fl) fl.intensity = 6 * k; });
    // 窗外的暴風雪（左牆兩扇）
    for (const z of [-1.6, 1.4]) onWall(ctx, 'left', z, (B) => DECO.window(B, { w: 1.0, h: 1.2, y: 1.0, out: 'outside', fx: 'snowfx', fxUV: 0.8, frame: 'trim2', mull: [2, 2] }));
    const sf = pal.get('snowfx'), out = pal.get('outside');
    ctx.anim((dt, t, E) => { const w = E.red ? 0.2 : 0.5 + E.weather * 0.6; sf.map.offset.x -= dt * 0.6 * w; sf.map.offset.y += dt * 0.9 * w; out.color.setScalar(1 + E.lightning * 2); });
    // 右牆：雪鞋、獵槍架、掛著的燈籠
    onWall(ctx, 'right', 1.0, (B) => { for (const sx of [-1, 1]) { B.add('logs2', new T.TorusGeometry(0.16, 0.02, 6, 16), { p: [sx * 0.25, 1.7, 0.05], s: [0.7, 1.4, 1] }); for (let k = 0; k < 4; k++) B.box('vc', 0.004, 0.36, 0.004, [sx * 0.25 + (k - 1.5) * 0.04, 1.7, 0.06], { c: '#c8b090' }); } B.box('logs2', 1.2, 0.08, 0.12, [0, 1.25, 0.06]); DECO.sign(B, 0.8, 0.4, [0, 2.4, 0.03], 0); });
    onWall(ctx, 'back', -3.0, (B) => { for (let k = 0; k < 9; k++) B.cyl('logs2', 0.08, 0.08, 0.5, [-0.25 + (k % 3) * 0.17, 0.09 + Math.floor(k / 3) * 0.16, 0.3], { rx: PI / 2, seg: 8 }); });
    onWall(ctx, 'back', 3.0, (B) => { B.rod('iron', [0, 2.2, 0.02], [0, 2.2, 0.25], 0.01); B.cyl('iron', 0.08, 0.08, 0.04, [0, 2.0, 0.25], { seg: 10 }); B.cyl('glass', 0.07, 0.07, 0.2, [0, 1.88, 0.25], { seg: 10 }); B.sph('glow', 0.03, [0, 1.88, 0.25], { c: '#ffb860' }); B.cyl('iron', 0.08, 0.09, 0.03, [0, 1.77, 0.25], { seg: 10 }); });
    { const h = ctx.halo('#ffb860', 0.7, 0.35); h.position.set(3.0, 1.88, -D2 + 0.27); root.add(h); }
    void W;
  },
  room(ctx, i) {
    const { B, ox, H, D } = ctx, D2 = D / 2;
    DECO.pendant(B, ox, H - 0.7, 0.2, H, { shade: 'trim' });
    if (i % 2) { onWall(ctx, 'back', 0, (B) => { for (let k = 0; k < 15; k++) B.cyl('logs2', 0.08, 0.08, 0.5, [-0.9 + (k % 5) * 0.36, 0.09 + Math.floor(k / 5) * 0.16, 0.3], { rx: PI / 2, seg: 8 }); for (const x of [0.75, 0.95]) B.box('vc', 0.08, 1.7, 0.02, [x, 0.95, 0.1], { rz: 0.1, c: x > 0.85 ? '#c02a2a' : '#2a4ac0' }); }); DECO.sign(B, 0.6, 0.3, [ox, 2.3, -D2 + 0.03], 2); }
    else { onWall(ctx, 'back', 0, (B) => { DECO.shelf(B, 1.6, 2.0, 0.4, [0, 0, 0], 'logs2', rng(i + 5), { n: 4 }); }); B.box('vc', 0.8, 0.5, 0.5, [ox + 2.4, 0.25, 2.2], { c: '#5a3a22' }); B.box('iron', 0.82, 0.04, 0.52, [ox + 2.4, 0.5, 2.2]); }
    onWall(ctx, 'left', 0.25, (B) => DECO.window(B, { w: 1.0, h: 1.1, y: 1.0, out: 'outside', fx: 'snowfx', fxUV: 0.8, frame: 'trim2', mull: [2, 2] }));
    DECO.rug(B, ox, 0.2, 2.4, 2.0, 'rugP');
  }
};
THEMES.river = {
  name: '忘川河畔', bg: '#04060a', fog: ['#16202c', 0.055], env: 'warm-room', envI: 0.4, exposure: 1.04, table: 'round',
  light: { sky: '#9fb8d8', ground: '#1a2030', hemi: 0.5, key: ['#c8d8ff', 0.6], lamp: ['#ffb070', 8] },
  hlC: '#ff9a7a', scriptC: '#3a1418', furnKey: 'dark', armKey: 'velvet', recKey: 'iron', wain: 0.95, wainKey: 'lacquerR', wallUV: 1.0, floorUV: 1.2, runner: false, exitC: '#ff7a5a',
  mats: {
    wall: () => stdTex(TX.damask('#2a3644', '#33414f', 'rgba(220,90,70,.14)'), { roughness: 0.9 }), floor: () => stdTex(TX2.stone(), { roughness: 0.8, color: '#9aa4b0' }),
    ceil: () => new T.MeshStandardMaterial({ color: '#120e0c', roughness: 0.95 }), lacquerR: () => MAT.lacquer({ color: '#6a1414' }),
    trim: () => MAT.gold({}), trim2: () => MAT.darkWood({}), base: () => MAT.darkWood({}), top: () => MAT.darkWood({}), rim: () => MAT.lacquer({ color: '#5a1010' }), door: () => MAT.darkWood({}),
    outside: () => basicTex(TX2.night('river'), { transparent: false, side: T.FrontSide }), rainfx: () => basicTex(ownTex(TX2.mist(), 1, 1), { blending: T.AdditiveBlending, opacity: 0.9 }),
    stoneB: () => stdTex(TX2.stone(), { roughness: 0.9, color: '#b8b4ac' }), water: () => new T.MeshStandardMaterial({ color: '#0e1a26', roughness: 0.12, metalness: 0.6, envMapIntensity: 1.2 }),
    paperL: () => new T.MeshStandardMaterial({ color: '#2a0806', emissive: new T.Color('#ff5a2a'), emissiveIntensity: 1.3, roughness: 0.8 }),
    boards: () => glowMat(TX2.boards('river'), { intensity: 0.35, transparent: true })
  },
  chair: (B, s) => CHAIR.dining(B, s, { wood: 'dark', tint: '#1a0a0a' }),
  slots: roundSlots,
  decor(ctx) {
    const { B, H, D, W, pal, root } = ctx, D2 = D / 2, W2 = W / 2;
    // 茶亭的紅柱、橫樑（四個角）
    for (const [x, z] of [[-W2 + 0.45, -D2 + 0.45], [W2 - 0.45, -D2 + 0.45], [-W2 + 0.45, D2 - 0.45], [W2 - 0.45, D2 - 0.45]]) { B.cyl('lacquerR', 0.13, 0.13, H, [x, H / 2, z], { seg: 16 }); B.cyl('stoneB', 0.2, 0.22, 0.18, [x, 0.09, z], { seg: 12 }); }
    for (const z of [-D2 + 0.45, D2 - 0.45]) B.box('trim2', W - 0.6, 0.22, 0.2, [0, H - 0.2, z]);
    for (const x of [-W2 + 0.45, W2 - 0.45]) B.box('trim2', 0.2, 0.22, D - 0.6, [x, H - 0.2, 0]);
    // 紅燈籠（桌子四角上方）
    const lantern = (x, y, z, s) => { B.cyl('iron', 0.004, 0.004, H - y, [x, y + (H - y) / 2, z], { seg: 4 }); B.sph('paperL', 0.16 * s, [x, y - 0.18 * s, z], { s: [1, 1.15, 1] }); B.cyl('lacquerK', 0.07 * s, 0.07 * s, 0.04 * s, [x, y, z], { seg: 10 }); B.cyl('lacquerK', 0.07 * s, 0.07 * s, 0.04 * s, [x, y - 0.36 * s, z], { seg: 10 }); };
    for (const [x, z] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) { lantern(x, H - 0.45, z, 1); const h = ctx.halo('#ff6a3a', 1.1, 0.35); h.position.set(x, H - 0.63, z); root.add(h); }
    // 後牆：看得到忘川與奈何橋的大窗＋飄過的霧
    onWall(ctx, 'back', 0, (B) => { DECO.window(B, { w: 2.6, h: 1.7, y: 0.85, out: 'outside', fx: 'rainfx', fxUV: 1, frame: 'trim2', mull: [3, 2] }); DECO.sign(B, 0.9, 0.45, [0, 2.95, 0.04], 0); });
    const mf = pal.get('rainfx'); ctx.anim((dt, t, E) => { mf.map.offset.x += dt * (E.red ? 0.01 : 0.03); mf.opacity = 0.7 + E.weather * 0.2; });
    // 左牆：孟婆的茶攤（櫃台、大湯鍋、一疊碗）
    onWall(ctx, 'left', 1.6, (B) => {
      B.box('trim2', 1.6, 0.9, 0.6, [0, 0.45, 0.32]); B.box('lacquerR', 1.7, 0.05, 0.66, [0, 0.92, 0.34]);
      B.cyl('iron', 0.26, 0.22, 0.34, [-0.35, 1.12, 0.34], { seg: 16 }); B.cyl('iron', 0.28, 0.28, 0.03, [-0.35, 1.3, 0.34], { seg: 16 });
      for (let k = 0; k < 6; k++) B.cyl('vc', 0.07, 0.05, 0.035, [0.25 + (k % 2) * 0.17, 0.96 + Math.floor(k / 2) * 0.036, 0.3], { seg: 12, c: '#e8e0d0' });
      DECO.sign(B, 0.7, 0.35, [0, 2.1, 0.03], 1);
    });
    { const h = ctx.halo('#ffb070', 0.7, 0.25); h.position.set(-W2 + 0.34, 1.35, 1.6); root.add(h); }
    // 右牆：奈何橋的告示＋彼岸花盆
    onWall(ctx, 'right', 1.6, (B) => { DECO.sign(B, 0.8, 0.4, [0, 2.1, 0.03], 2); });
    const lily = (x, z, n, seed) => { const r = rng(seed); B.cyl('stoneB', 0.28, 0.24, 0.3, [x, 0.15, z], { seg: 12 }); for (let k = 0; k < n; k++) { const a = r() * TAU, d = r() * 0.18, h = 0.35 + r() * 0.25; B.cyl('vc', 0.006, 0.006, h, [x + Math.cos(a) * d, 0.3 + h / 2, z + Math.sin(a) * d], { seg: 4, c: '#2a4a22' }); B.sph('vc', 0.05, [x + Math.cos(a) * d, 0.32 + h, z + Math.sin(a) * d], { c: k % 3 ? '#c81a22' : '#e8303a', s: [1.3, 0.7, 1.3], ws: 8, hs: 5 }); } };
    lily(W2 - 0.55, D2 - 1.6, 9, 3); lily(-W2 + 0.55, D2 - 1.7, 8, 5); lily(W2 - 0.9, -D2 + 1.3, 7, 8);
    // 地上一道淺淺的河（前面，鏡頭那側）
    B.plane('water', W - 1.4, 0.9, [0, 0.012, D2 - 0.75], { rx: -PI / 2 });
    for (const sx of [-1, 1]) B.box('stoneB', W - 1.3, 0.06, 0.1, [0, 0.03, D2 - 0.75 + sx * 0.5], { uv: 0.6 });
  },
  room(ctx, i) {
    const { B, ox, H, D, W, root } = ctx, D2 = D / 2;
    B.cyl('iron', 0.004, 0.004, 0.5, [ox, H - 0.25, 0.2], { seg: 4 }); B.sph('paperL', 0.17, [ox, H - 0.68, 0.2], { s: [1, 1.15, 1] });
    { const h = ctx.halo('#ff6a3a', 1.0, 0.3); h.position.set(ox, H - 0.68, 0.2); root.add(h); }
    if (i % 2) {   // 孟婆茶亭（奇數區域）：櫃台、湯鍋、碗
      onWall(ctx, 'back', 0, (B) => { B.box('trim2', 2.0, 0.9, 0.6, [0, 0.45, 0.32]); B.box('lacquerR', 2.1, 0.05, 0.66, [0, 0.92, 0.34]); B.cyl('iron', 0.28, 0.24, 0.36, [-0.4, 1.13, 0.34], { seg: 16 }); for (let k = 0; k < 8; k++) B.cyl('vc', 0.07, 0.05, 0.035, [0.2 + (k % 3) * 0.17, 0.96 + Math.floor(k / 3) * 0.036, 0.3], { seg: 12, c: '#e8e0d0' }); DECO.sign(B, 0.7, 0.35, [0, 2.3, 0.03], 1); });
    } else {   // 奈何橋／渡口（偶數區域）：後牆一座石拱橋、橋下的水、一艘小船
      onWall(ctx, 'back', 0, (B) => {
        B.plane('water', W - 0.6, 1.4, [0, 0.014, 0.8], { rx: -PI / 2 });
        for (let k = 0; k < 11; k++) { const a = PI * (k + 0.5) / 11, x = -Math.cos(a) * 1.3, y = Math.sin(a) * 0.8; B.box('stoneB', 0.4, 0.22, 0.9, [x, y, 0.5], { rz: Math.atan2(0.8 * Math.cos(a), 1.3 * Math.sin(a)), uv: 0.5 }); }
        for (let k = 0; k < 8; k++) { const x0 = -1.75 + k * 0.5, y0 = 0.95 - Math.pow(Math.abs(x0 + 0.25) / 1.9, 2) * 0.55; B.box('stoneB', 0.52, 0.12, 1.0, [x0 + 0.25, y0, 0.5], { uv: 0.5 }); if (k > 0) for (const sz of [0.06, 0.94]) B.cyl('stoneB', 0.035, 0.035, 0.3, [x0, y0 + 0.2, sz], { seg: 6 }); }
        for (const sx of [-1, 1]) B.box('stoneB', 0.5, 0.5, 1.0, [sx * 1.6, 0.25, 0.5], { uv: 0.5 });
        DECO.sign(B, 0.7, 0.35, [0, 2.4, 0.03], 2);
      });
      B.push(ox + 1.2, 0, -D2 + 1.0, 0.3); B.box('trim2', 1.3, 0.12, 0.45, [0, 0.08, 0]); for (const sz of [-1, 1]) B.box('trim2', 1.3, 0.16, 0.04, [0, 0.18, sz * 0.22]); B.box('trim2', 0.04, 0.16, 0.45, [0.64, 0.18, 0]); B.pop();
    }
    onWall(ctx, 'left', -0.6, (B) => DECO.window(B, { w: 1.1, h: 1.1, y: 1.0, out: 'outside', frame: 'trim2', mull: [2, 2] }));
  }
};
const THEME_LIST = Object.keys(THEMES).map((id) => ({ id, name: THEMES[id].name }));

/* 桌上的名牌：所有座位的三角立牌合成一個 mesh（一張圖集），發言時各自變亮（頂點屬性 gk 調自發光） */
function cardSet(parent, n) {
  const CW = 256, CH = 112, cols = 2, rows = Math.max(1, Math.ceil(n / cols));
  const atlas = cv(CW * cols, CH * rows), ax = atlas.getContext('2d'), tex = texOf(atlas);
  const ga = new T.PlaneGeometry(0.22, 0.096).translate(0, 0.048, 0).rotateX(-0.3).translate(0, 0, 0.014), gb = ga.clone().rotateY(PI);
  const base = T.mergeGeometries([ga, gb]); ga.dispose(); gb.dispose();
  const bp = base.attributes.position.array, bn = base.attributes.normal.array, bu = base.attributes.uv.array, bi = base.index.array, nv = base.attributes.position.count, ni = bi.length;
  const g = new T.BufferGeometry(), pos = new Float32Array(n * nv * 3), nrm = new Float32Array(n * nv * 3), uv = new Float32Array(n * nv * 2), gk = new Float32Array(n * nv), idx = new Uint16Array(n * ni);
  for (let i = 0; i < n; i++) for (let k = 0; k < ni; k++) idx[i * ni + k] = bi[k] + i * nv;
  g.setIndex(new T.BufferAttribute(idx, 1)); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('gk', new T.BufferAttribute(gk, 1));
  base.dispose();
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: new T.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 1 });
  mat.userData.mysNoCut = true;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float gk; varying float vGk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGk = gk;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGk;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGk;');
  };
  mat.customProgramCacheKey = () => 'mys-cards';
  const mesh = new T.Mesh(g, mat); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.noPick = true; mesh.name = 'mys:cards'; parent.add(mesh);
  const cards = [], M = new T.Matrix4(), Qn = new T.Quaternion(), N3 = new T.Matrix3(), v = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
  const draw = (i, t) => { const c = i % cols, r = Math.floor(i / cols); ax.clearRect(c * CW, r * CH, CW, CH); if (t && t.image) ax.drawImage(t.image, c * CW, r * CH, CW, CH); tex.needsUpdate = true; if (t) t.dispose(); };
  const S = {
    mesh,
    add(x, y, z, ry, t) {
      const i = cards.length, c = i % cols, r = Math.floor(i / cols);
      for (let k = 0; k < nv; k++) { uv[(i * nv + k) * 2] = (c + bu[k * 2]) / cols; uv[(i * nv + k) * 2 + 1] = (rows - r - 1 + bu[k * 2 + 1]) / rows; }
      g.attributes.uv.needsUpdate = true; draw(i, t);
      const cd = { i, p: V3(x, y, z), ry, scale: V3(1, 1, 1), mat: { emissiveIntensity: 0.12 }, setTex: (t2) => draw(i, t2) };
      cards.push(cd); return cd;
    },
    update() {
      cards.forEach((cd) => {
        M.compose(cd.p, Qn.setFromAxisAngle(Y, cd.ry), cd.scale); N3.getNormalMatrix(M);
        for (let k = 0; k < nv; k++) {
          const j = (cd.i * nv + k) * 3;
          v.set(bp[k * 3], bp[k * 3 + 1], bp[k * 3 + 2]).applyMatrix4(M); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
          v.set(bn[k * 3], bn[k * 3 + 1], bn[k * 3 + 2]).applyMatrix3(N3).normalize(); nrm[j] = v.x; nrm[j + 1] = v.y; nrm[j + 2] = v.z;
          gk[cd.i * nv + k] = cd.mat.emissiveIntensity;
        }
      });
      g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.attributes.gk.needsUpdate = true;
    }
  };
  return S;
}
/* 所有人的臉合成一個 mesh（一張圖集）：每幀照各自頭的位置重算頂點、照表情換 UV */
function faceSet(parent, figs, kit) {
  const list = figs.filter((f) => f && f.faceGeo && f.faceCanvas);
  if (!list.length) return null;
  const n = list.length, FW = 768, FH = 144, atlas = cv(FW, FH * n), ax = atlas.getContext('2d');
  list.forEach((f, i) => ax.drawImage(f.faceCanvas, 0, i * FH));
  const tex = texOf(atlas); tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
  const fg = list[0].faceGeo, nv = fg.attributes.position.count, bi = fg.index ? fg.index.array : null, ni = bi ? bi.length : 0;
  const g = new T.BufferGeometry(), pos = new Float32Array(n * nv * 3), nrm = new Float32Array(n * nv * 3), uv = new Float32Array(n * nv * 2);
  const base = list.map((f) => ({ p: f.faceGeo.attributes.position.array.slice(), n: f.faceGeo.attributes.normal.array.slice(), u: f.faceGeo.attributes.uv.array.slice(), frame: -1, hid: false }));
  if (bi) { const idx = new Uint32Array(n * ni); for (let i = 0; i < n; i++) for (let k = 0; k < ni; k++) idx[i * ni + k] = bi[k] + i * nv; g.setIndex(new T.BufferAttribute(idx, 1)); }
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const mat = kit.face(tex), mesh = new T.Mesh(g, mat); mesh.renderOrder = 2; mesh.frustumCulled = false; mesh.userData.noPick = true; mesh.name = 'mys:faces'; parent.add(mesh);
  list.forEach((f) => { f.faceMerged = true; f.faceMesh.visible = false; });
  const M = new T.Matrix4(), Tm = new T.Matrix4(), N3 = new T.Matrix3(), v = new T.Vector3(), inv = new T.Matrix4();
  const visUp = (o) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o.isScene) return true; } return false; };
  return {
    mesh,
    update() {
      parent.updateWorldMatrix(true, false); inv.copy(parent.matrixWorld).invert();
      list.forEach((f, i) => {
        const b = base[i], hide = f.headHidden || !!f.vrm || !visUp(f.body);
        if (hide) { if (!b.hid) { pos.fill(0, i * nv * 3, (i + 1) * nv * 3); b.hid = true; } return; }
        b.hid = false;
        f.head.updateWorldMatrix(true, false); M.multiplyMatrices(inv, f.head.matrixWorld).multiply(Tm.makeTranslation(0, f.HC, 0)); N3.getNormalMatrix(M);
        for (let k = 0; k < nv; k++) {
          const j = (i * nv + k) * 3;
          v.set(b.p[k * 3], b.p[k * 3 + 1], b.p[k * 3 + 2]).applyMatrix4(M); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
          v.set(b.n[k * 3], b.n[k * 3 + 1], b.n[k * 3 + 2]).applyMatrix3(N3).normalize(); nrm[j] = v.x; nrm[j + 1] = v.y; nrm[j + 2] = v.z;
        }
        if (b.frame !== f.faceFrame) {
          b.frame = f.faceFrame;
          for (let k = 0; k < nv; k++) { const q = (i * nv + k) * 2; uv[q] = (b.u[k * 2] + f.faceFrame) * 0.25; uv[q + 1] = (n - i - 1 + b.u[k * 2 + 1]) / n; }
          g.attributes.uv.needsUpdate = true;
        }
      });
      g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true;
    }
  };
}

function trainWin(L) { const nW = Math.max(2, Math.round((L + 1.6) / 1.2)), span = (nW - 1) * 1.2; return { nW, span, end: span / 2 + 0.5 }; }

function booth(el, opts) {
  opts = opts || {};
  if (!W3D.supported) return stub('booth', el);
  const thId = THEMES[opts.theme] ? opts.theme : 'manor', TH = THEMES[thId];
  if (opts.theme && !THEMES[opts.theme]) warn('沒有這個主題：' + opts.theme + '，改用 manor');
  const onProp = opts.onProp || noop, onSeat = opts.onSeat || noop, onArea = opts.onArea, onReady = opts.onReady || noop;
  const areas = (opts.areas && opts.areas.length ? opts.areas : [{ id: 'main', name: '主包廂' }]).map((a, i) => ({ id: String(a.id == null ? 'area' + i : a.id), name: a.name || ('區域 ' + (i + 1)), i }));
  const mainId = areas[0].id;
  const stage = W3D.stage(el, { fov: 44, near: 0.05, far: 80, bg: TH.bg, env: TH.env || 'warm-room', envOptions: { intensity: TH.envI == null ? 0.5 : TH.envI }, controls: false, exposure: TH.exposure || 1 });
  stage.scene.environmentIntensity = TH.envI == null ? 0.5 : TH.envI;
  stage.fog(TH.fog[0], TH.fog[1]);
  // 精緻場景（Blender 烘焙）：主包廂先下載（有進度、最多等 8 秒），調查區域的檔案在場景準備好之後才在背景下載
  const wantDetail = opts.detail !== false && !(typeof window !== 'undefined' && window.__mys3dNoDetail);
  const veil = wantDetail ? loadVeil(el, TH.name, TH.bg) : null;
  const detMain = detailLoad(thId, { off: !wantDetail, timeout: DETAIL.timeout, onProgress: veil ? veil.set : null });
  const detail = { glb: false, rooms: {}, props: false }, BAKED = [];
  let readyDone = false;
  // 道具的精緻版靜態部分（tools/mystery-blender/props.py）：kind → Map(材質 key → [幾何])；載到之後換掉所有道具的靜態部分
  const PROPD = { v: 0, map: null };
  const propsP = detailLoad('props', { off: !wantDetail, timeout: DETAIL.timeout });
  const scene = stage.scene, pal = palette(Object.assign({ fig: () => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0 }) }, TH.mats));
  const kit = figureKit(pal), rnd = rng(hashStr(thId));
  const snd = audioKit(opts.sound !== false), anims = [];
  const SL = screenLayer(stage);
  const ROOMS = {}, pickables = [];
  const HB = haloBatch(scene);   // 所有柔光暈一個 draw call
  kit.halo = (c, sz, o) => HB.make(c, sz, o);
  const CUT = makeCut();         // 鏡頭貼近／跑出某面牆時把那面牆挖空（娃娃屋剖面）
  const TOP = B_TOP, SEAT_H = B_SEAT, FS = 1.42;

  /* ── 座位的位置（依人數） ── */
  const seatsIn = (opts.seats || []).map((s, i) => ({ id: String(s.id == null ? 'seat' + i : s.id), name: String(s.name || '座位' + (i + 1)), color: s.color || '#c9a46a', url: s.url, you: !!s.you }));
  let youIdx = seatsIn.findIndex((s) => s.you); if (youIdx < 0 && seatsIn.length) { youIdx = 0; seatsIn[0].you = true; }
  seatsIn.forEach((s, i) => { if (i !== youIdx) s.you = false; });
  const ordered = youIdx < 0 ? [] : [seatsIn[youIdx]].concat(seatsIn.filter((s, i) => i !== youIdx));
  const n = ordered.length, long = TH.table === 'long';
  const tb = long ? { L: Math.max(2.0, Math.ceil(Math.max(1, n - 1) / 2) * 0.82 + 0.6), Wd: 1.05 } : { R: clamp(0.62 + n * 0.11, 0.95, 1.6) };
  const seatPos = [];
  if (long) {
    const L = tb.L; if (n) seatPos.push({ x: 0, z: L / 2 + 0.52, yaw: PI });
    const rest = Math.max(0, n - 1), sides = rest % 2 === 1 && rest >= 3 ? rest - 1 : rest, per = Math.ceil(sides / 2);
    for (let k = 0; k < sides; k++) { const side = k % 2 ? 1 : -1, j = Math.floor(k / 2), z = L / 2 - 0.45 - (per > 1 ? j * (L - 0.9) / (per - 1) : (L - 0.9) / 2); seatPos.push({ x: side * (tb.Wd / 2 + 0.42), z, yaw: side > 0 ? -PI / 2 : PI / 2 }); }
    if (sides < rest) seatPos.push({ x: 0, z: -L / 2 - 0.52, yaw: 0 });
  } else {
    const Rs = tb.R + 0.44; for (let k = 0; k < n; k++) { const a = PI / 2 + k / n * TAU, x = Math.cos(a) * Rs, z = Math.sin(a) * Rs; seatPos.push({ x, z, yaw: Math.atan2(-x, -z) }); }
  }
  if (thId === 'train') { const tw = trainWin(tb.L); tb.win = tw; }
  const DIM = TH.dims ? TH.dims(tb) : long ? { W: 7.6, D: Math.max(10.5, tb.L + 6.5), H: 3.4 } : (() => { const W = Math.max(8.4, 2 * tb.R + 5.6); return { W, D: W + 1.2, H: 3.2 }; })();
  if (thId === 'train') DIM.D = Math.max(DIM.D, 2 * (tb.win.end + 3.2));

  /* ── 房間外殼（四面完整的牆；前牆＝鏡頭那一側。鏡頭退到牆外時，牆本身是單面、從外面看不到，牆上的東西由剖面挖掉，像娃娃屋） ── */
  function shell(ctx) {
    const { B, W, D, H, ox } = ctx, wain = TH.wain || 0;
    B.plane('floor', W, D + 6, [ox, 0, 3], { rx: -PI / 2, uv: TH.floorUV || 1.6 });
    B.plane('ceil', W, D, [ox, H, 0], { rx: PI / 2, uv: 2 });
    const wall = (len, x, z, ry, open) => {
      B.push(x, 0, z, ry);
      if (open) { B.plane('wall', len, H, [0, H / 2, 0], { uv: TH.wallUV || 0.8 }); B.pop(); return; }
      B.plane('wall', len, H - wain, [0, wain + (H - wain) / 2, 0], { uv: TH.wallUV || 0.8 });
      if (wain) { B.box(TH.wainKey || 'wallLow', len, wain, 0.06, [0, wain / 2, 0.03], { uv: 1 }); B.box('trim', len, 0.04, 0.05, [0, wain, 0.06]); }
      B.box('base', len, 0.1, 0.03, [0, 0.05, 0.075]);
      B.box('base', len, 0.12, 0.08, [0, H - 0.06, 0.04]);
      B.pop();
    };
    wall(W, ox, -D / 2, 0); wall(W, ox, D / 2, PI); wall(D, ox - W / 2, 0, PI / 2); wall(D, ox + W / 2, 0, -PI / 2);
  }
  // 不會動的門（區域之間的門）：直接加進房間的 batch
  function doorLeafGeo(B) {
    const dk = TH.doorKey || 'door';
    B.add(dk, GEO.roundedBox(0.92, 2.08, 0.05, 0.012, 2), { p: [0, 1.06, 0.12] });
    for (const yy of [0.62, 1.5]) B.box(dk, 0.66, 0.66, 0.02, [0, yy, 0.152]);
    B.sph('brass', 0.035, [0.38, 1.02, 0.18], {}); B.box('brass', 0.06, 0.16, 0.012, [0.38, 1.0, 0.148]);
  }
  function doorLeaf(P) {
    const g = new T.Group(), leaf = new T.Group(); leaf.position.x = -0.46; g.add(leaf);
    const LB = batch(), dk = TH.doorKey || 'door';
    LB.add(dk, GEO.roundedBox(0.92, 2.08, 0.05, 0.012, 2), { p: [0.46, 1.06, 0.12] });
    for (const yy of [0.62, 1.5]) LB.box(dk, 0.66, 0.66, 0.02, [0.46, yy, 0.152]);
    LB.sph('brass', 0.035, [0.84, 1.02, 0.18], {}); LB.box('brass', 0.06, 0.16, 0.012, [0.84, 1.0, 0.148]);
    LB.build(leaf, P || pal);
    g.leaf = leaf; return g;
  }

  /* ── 建一個房間（主包廂 index 0；調查區域 i 在 x＝i×40） ── */
  function buildRoom(area) {
    const main = area.i === 0, ox = area.i * 40;
    const dims = main ? DIM : { W: 6.6, D: 6.6, H: Math.min(DIM.H, 3.2) };
    const root = new T.Group(); root.name = 'mys:room:' + area.id; scene.add(root);
    const B = batch('room' + area.i);
    const ctx = { B, root, pal, W: dims.W, D: dims.D, H: dims.H, ox, main, area, theme: thId, anim: (f) => anims.push({ f, room: area.id }), lights: [], stage, halo: (c, sz, o) => HB.make(c, sz, o) };
    shell(ctx);
    const slots = { table: [], front: [], wall: [], door: [], center: null };
    const wallSlot = (x, z, ry) => slots.wall.push({ p: V3(ox + x, 0, z), ry, wall: true, used: null });
    const doorSlot = (x, z, ry) => slots.door.push({ p: V3(ox + x, 0, z), ry, wall: true, used: null });
    const W2 = dims.W / 2 - 0.02, D2 = dims.D / 2 - 0.02;
    if (main) {
      B.dyn++; B.dynTag = 'table';   // 桌子依人數變大小：不烘（只在烘焙時當遮擋）
      if (long) {
        const L = tb.L, w = tb.Wd;
        B.rbox('top', w, 0.06, L, 0.02, [0, TOP - 0.03, 0], { uv: 1.2 });
        B.box('rim', w + 0.06, 0.05, L + 0.06, [0, TOP - 0.075, 0], { uv: 1.2 });
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl('rim', 0.045, 0.035, TOP - 0.1, [a * (w / 2 - 0.1), (TOP - 0.1) / 2, b * (L / 2 - 0.12)], { seg: 10 });
        if (TH.runner !== false) B.box(TH.runnerKey || 'velvet', 0.36, 0.006, L - 0.2, [0, TOP + 0.003, 0]);
        for (let k = 0; k < 6; k++) { const z = -L / 2 + 0.35 + k * (L - 0.7) / 5; slots.table.push({ p: V3(k % 2 ? 0.2 : -0.2, TOP, z), ry: 0, used: null }); }
        slots.center = { p: V3(0, TOP, 0), ry: 0, used: null };
      } else {
        const R = tb.R;
        B.cyl('top', R, R, 0.05, [0, TOP - 0.025, 0], { seg: 48, uv: 1.2 });
        B.add('rim', new T.TorusGeometry(R, 0.035, 8, 56), { p: [0, TOP - 0.03, 0], rx: PI / 2 });
        B.add('trim', new T.TorusGeometry(R + 0.008, 0.008, 5, 56), { p: [0, TOP + 0.002, 0], rx: PI / 2 });
        B.cyl('rim', 0.12, 0.16, TOP - 0.08, [0, (TOP - 0.08) / 2, 0], { seg: 18 });
        B.cyl('rim', 0.55, 0.6, 0.06, [0, 0.03, 0], { seg: 24 });
        if (TH.inlay !== false) B.add('trim', new T.TorusGeometry(R * 0.55, 0.006, 4, 48), { p: [0, TOP + 0.001, 0], rx: PI / 2 });
        [-90, -50, -130, -15, -165, 25, 155, 60, 120].forEach((d) => { const a = d * PI / 180; slots.table.push({ p: V3(Math.cos(a) * R * 0.5, TOP, Math.sin(a) * R * 0.5), ry: -a - PI / 2, used: null }); });
        slots.center = { p: V3(0, TOP, 0), ry: 0, used: null };
      }
      B.dyn--; B.dynTag = '';
      // 每個座位前的劇本位置（第一個是你）
      seatPos.forEach((s) => {
        let fx, fz;
        if (long) { if (Math.abs(s.x) < 0.01) { fx = 0.12; fz = s.z - Math.sign(s.z) * 0.6; } else { fx = s.x - Math.sign(s.x) * 0.66; fz = s.z + 0.12; } }
        else { const a = Math.atan2(s.z, s.x), r = tb.R - 0.34, da = 0.14 / tb.R; fx = Math.cos(a + da) * r; fz = Math.sin(a + da) * r; }
        slots.front.push({ p: V3(fx, TOP, fz), ry: s.yaw + PI, used: null });
      });
      if (TH.slots) TH.slots(ctx, wallSlot, doorSlot, tb); else roundSlots(ctx, wallSlot, doorSlot);
      TH.decor(ctx, tb, seatPos);
      // 椅子也併進房間的幾何
      B.dyn++; B.dynTag = 'chair'; ordered.forEach((st, i) => { const sp = seatPos[i], yaw = sp.yaw, back = 0.06; B.push(sp.x - Math.sin(yaw) * back, 0, sp.z - Math.cos(yaw) * back, yaw); TH.chair(B, st, i); B.pop(); }); B.dyn--; B.dynTag = '';
    } else {
      // 調查區域：中間一張小桌
      B.rbox('top', 1.2, 0.05, 0.75, 0.015, [ox, 0.62, 0.2], { uv: 1 }); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl('rim', 0.03, 0.025, 0.6, [ox + a * 0.52, 0.3, 0.2 + b * 0.3], { seg: 8 });
      [[-0.32, 0.05], [0.32, 0.08], [0, 0.32], [-0.36, 0.36], [0.36, 0.38], [0, 0.02]].forEach(([x, z]) => slots.table.push({ p: V3(ox + x, 0.645, z), ry: 0, used: null }));
      wallSlot(-2.15, -D2, 0); wallSlot(2.15, -D2, 0); wallSlot(W2, -1.0, -PI / 2); wallSlot(W2, 1.2, -PI / 2); wallSlot(-W2, -1.3, PI / 2);
      TH.room(ctx, area.i);
    }
    // 門：主包廂每個調查區域一扇；調查區域有一扇回主包廂的門
    const doors = [];
    const mkDoor = (slot, to, label) => {
      slot.used = 'door:' + to;
      const g = new T.Group(); g.position.copy(slot.p); g.rotation.y = slot.ry; root.add(g);
      B.dyn++; B.dynTag = 'door'; B.push(slot.p.x, 0, slot.p.z, slot.ry); doorLeafGeo(B); B.box('trim2', 1.12, 2.28, 0.1, [0, 1.14, 0.05]); B.box('glow', 0.5, 0.05, 0.02, [0, 2.36, 0.08], { c: TH.exitC || '#7dffb0' }); B.pop(); B.dyn--; B.dynTag = '';
      const sign = GEO.text(label, { size: 0.14, color: '#f6e2b6', bg: 'rgba(40,10,16,.9)', radius: 0.3, weight: 600, pad: 0.4 }); sign.position.set(0, 2.55, 0.12); sign.userData.noPick = true; g.add(sign);
      const hit = new T.Mesh(new T.BoxGeometry(1.1, 2.4, 0.5), new T.MeshBasicMaterial({ visible: false })); hit.position.set(0, 1.2, 0.25); hit.userData.pick = { type: 'area', id: to }; g.add(hit);
      doors.push({ to, g, hit }); pickables.push(hit);
    };
    if (main) areas.slice(1).forEach((a, k) => { const s = slots.door.find((q) => !q.used) || { p: V3(ox + (k % 2 ? 1 : -1) * 1.0 * (1 + k), 0, -dims.D / 2 + 0.01), ry: 0 }; mkDoor(s, a.id, '→ ' + a.name); });
    else mkDoor({ p: V3(ox - W2, 0, 1.6), ry: PI / 2, used: null }, mainId, '← ' + areas[0].name);
    ctx.lights.forEach((l) => scene.add(l));
    const room = { area, root, ctx, slots, doors, dims, ox, main, B };   // B（靜態幾何）等精緻場景有沒有載到再建：finalizeRoom
    ROOMS[area.id] = room;
    return room;
  }
  areas.forEach((a) => buildRoom(a));
  // 調查區域用哪一種烘焙好的房間（跟 tools/mystery-blender/themes.py 的 variant 一致）
  const roomVariant = (r) => (r.main ? 'main' : thId === 'manor' && SHRINE_RE.test(r.area.name) ? 'roomS' : r.area.i % 2 === 0 ? 'roomA' : 'roomB');
  // 房間的靜態幾何定案：node＝GLB 節點（null＝全部程式建）
  function finalizeRoom(room, node) {
    if (!room.B) return; const B = room.B; room.B = null;
    const ns = ['floor', 'ceil', 'wall', 'glass', 'outside', 'rug', 'rugP'];
    if (node) {
      B.build(room.root, pal, { dropStatic: true, noShadow: ns });
      const ex = node.userData.extras || {}, d0 = ex.dims;
      node.position.set(room.ox, 0, 0);
      if (d0 && d0.W && d0.D && d0.H) node.scale.set(room.dims.W / d0.W, room.dims.H / d0.H, room.dims.D / d0.D);   // 人數多、房間大一點時跟著伸縮
      room.root.add(node); room.glb = node; (node.userData.mysMats || []).forEach((m) => BAKED.push(m));
      detail.rooms[room.area.id] = roomVariant(room); if (room.main) detail.glb = true;
    } else B.build(room.root, pal, { noShadow: ns });
    CUT.patchTree(room.root); singlePass();
  }
  Object.values(ROOMS).forEach((r) => CUT.patchTree(r.root)); CUT.patch(HB.mesh.material);
  // 雙面＋半透明的平面（招牌、雨、雪、火、窗簾）一次畫完：three 預設會正反面各畫一次，對平面來說畫面一樣、多一次繪製
  const singlePass = () => Object.values(ROOMS).forEach((r) => r.root.traverse((o) => { const m = o.material; if (o.isMesh && m && !Array.isArray(m) && m.transparent && m.side === T.DoubleSide) m.forceSinglePass = true; }));
  singlePass();

  /* ── 椅子＋人物＋名牌 ── */
  const seats = [];
  let youSeat = null;
  {
    const room = ROOMS[mainId], root = room.root, CS = cardSet(root, ordered.length);
    ordered.forEach((s, i) => {
      const sp = seatPos[i], yaw = sp.yaw;
      const fig = makeFigure({ name: s.name, color: s.color, url: s.url, pose: 'sit', seed: thId, shin: (SEAT_H - 0.02) / FS }, kit);
      fig.scale.setScalar(FS); fig.position.set(sp.x, SEAT_H + 0.005, sp.z); fig.rotation.y = yaw; root.add(fig);
      // 名牌：桌上的三角立牌（兩面合成一個 mesh）
      let px, pz;
      if (long) { if (Math.abs(sp.x) < 0.01) { px = -0.14; pz = sp.z - Math.sign(sp.z) * 0.36; } else { px = sp.x - Math.sign(sp.x) * 0.42; pz = sp.z - 0.14; } }
      else { const a = Math.atan2(sp.z, sp.x), r = tb.R - 0.14, da = -0.16 / tb.R; px = Math.cos(a + da) * r; pz = Math.sin(a + da) * r; }
      const card = CS.add(px, TOP, pz, yaw + PI, cardTex(s.name, { color: s.color, you: s.you }));
      const hit = new T.Mesh(new T.BoxGeometry(0.7, 1.45, 0.7), new T.MeshBasicMaterial({ visible: false })); hit.position.set(sp.x, 0.72, sp.z); hit.rotation.y = yaw; hit.userData.pick = { type: 'seat', id: s.id }; root.add(hit); pickables.push(hit);
      const seat = { id: s.id, data: s, fig, card, hit, pos: V3(sp.x, 0, sp.z), yaw, speaking: false, name: s.name, glow: 0 };
      seats.push(seat); if (s.you) youSeat = seat;
    });
    seats.cards = CS; seats.faces = faceSet(root, seats.map((q) => q.fig), kit);
  }
  const seatById = (id) => seats.find((s) => s.id === String(id));

  /* ── 燈光：固定一組（不在途中增減燈，避免重新編譯 shader 卡頓） ── */
  const Lr = TH.light;
  const hemi = W3D.light.fill({ sky: Lr.sky, ground: Lr.ground, intensity: Lr.hemi }); scene.add(hemi);
  const keyOff = Lr.keyPos || [3, 7, 4];
  const key = W3D.light.key({ pos: keyOff, target: [0, 0.6, 0], color: Lr.key[0], intensity: Lr.key[1], area: Math.max(DIM.W, DIM.D) * 0.6, far: 24 }); scene.add(key, key.target);
  const lamp = W3D.light.point({ pos: [0, TH.lampY || DIM.H - 0.7, 0], color: Lr.lamp[0], intensity: Lr.lamp[1], distance: 12 }); scene.add(lamp);
  const spot = W3D.light.spot({ pos: [0, DIM.H - 0.1, 0.6], target: [0, TOP, 0], color: '#fff1d6', intensity: 0, angle: 0.34, penumbra: 0.55, distance: 12, shadow: false }); scene.add(spot, spot.target);
  const lampBase = lamp.color.clone(), keyBase = key.color.clone();
  const halo = HB.make(Lr.lamp[0], 3.2, 0.12); halo.position.set(0, (TH.lampY || DIM.H - 0.7), 0); scene.add(halo);
  const spotCone = FX.lightShaft({ length: DIM.H - TOP, radius: 0.55, top: 0.06, color: '#fff1d6', intensity: 0.0 }); spotCone.visible = false; spotCone.userData.noPick = true; scene.add(spotCone);

  /* ── 道具 ── */
  const props = new Map();
  let hl = null, hover = null;
  function buildProp(pd) {
    const kind = PROP_KINDS.indexOf(pd.kind) >= 0 ? pd.kind : 'item', g = new T.Group(); g.name = 'mys:prop:' + pd.id;
    // 靜態的部分（PB）之後和同房間其他道具按材質合併成一個 mesh（rebuildStatics）；會動的部分各自一份材質（才能單獨變淡）
    const pp = palette(pal.defs), PB = batch();
    const P = { id: pd.id, kind, g, parts: {}, top: 0.3, size: [0.3, 0.3, 0.3], act: null, open: false, pp, solo: kind === 'chair' };
    const sub = (parent, p, r) => { const s = new T.Group(); if (p) s.position.set(p[0], p[1], p[2]); if (r) s.rotation.set(r[0], r[1], r[2]); (parent || g).add(s); return s; };
    const mesh = (geo, k, parent, o) => { o = o || {}; const m = new T.Mesh(geo, typeof k === 'string' ? pp.get(k) : k); if (o.p) m.position.set(o.p[0], o.p[1], o.p[2]); if (o.r) m.rotation.set(o.r[0], o.r[1], o.r[2]); m.castShadow = o.cast !== false; m.receiveShadow = true; (parent || g).add(m); return m; };
    const rb = (w, h, d) => GEO.roundedBox(w, h, d, Math.min(w, h, d) * 0.15, 2);
    const glowPlane = (w, h, tex, parent, o) => mesh(new T.PlaneGeometry(w, h), glowMat(tex, { intensity: (o && o.i) || 1 }), parent, Object.assign({ cast: false }, o));
    const wood = TH.furnKey || 'walnut';
    switch (kind) {
      case 'script': {
        PB.add('paper', rb(0.2, 0.02, 0.28), { p: [0, 0.012, 0] }); PB.box('leather', 0.21, 0.004, 0.29, [0, 0.002, 0]);
        const hinge = sub(g, [-0.104, 0.024, 0]);
        const cover = mesh(coverGeo(), new T.MeshStandardMaterial({ map: coverPair(pd.label || '', TH.scriptC || '#5a1222'), roughness: 0.65 }), hinge, { p: [0.105, 0, 0] });
        P.parts.hinge = hinge; P.parts.cover = cover; P.top = 0.06; P.size = [0.28, 0.08, 0.34];
        P.act = () => { P.open = !P.open; AN.tween(hinge.rotation, { z: P.open ? 2.7 : 0 }, 650, { ease: 'outCubic' }); };
        break;
      }
      case 'photo': {
        PB.cyl('brass', 0.035, 0.04, 0.012, [0, 0.006, 0], { seg: 14 }); PB.box('brass', 0.006, 0.05, 0.006, [0, 0.03, 0]);
        const card = sub(g, [0, 0.055, 0], [-0.18, 0, 0]);
        mesh(photoGeo(), new T.MeshStandardMaterial({ map: photoPair(pd.label), roughness: 0.62 }), card);
        P.parts.card = card; P.top = 0.24; P.size = [0.22, 0.26, 0.14];
        P.act = () => { P.open = !P.open; AN.tween(card.rotation, { y: P.open ? PI : 0 }, 700, { ease: 'inOut' }); };
        break;
      }
      case 'phone': {
        PB.add('lacquerK', rb(0.078, 0.009, 0.158), { p: [0, 0.005, 0] });
        const scr = glowPlane(0.07, 0.146, phoneTex(), g, { p: [0, 0.0102, 0], r: [-PI / 2, 0, 0], i: 0.55 });
        P.parts.scr = scr; P.top = 0.05; P.size = [0.16, 0.06, 0.22];
        P.act = () => { const m = scr.material; AN.tween(m, { emissiveIntensity: 1.6 }, 200, { force: true }).then(() => AN.tween(m, { emissiveIntensity: 0.55 }, 1400)); };
        break;
      }
      case 'drawer': {
        PB.add(wood, rb(0.62, 0.82, 0.46), { p: [0, 0.41, 0], uv: 0.6 }); PB.box(wood, 0.66, 0.03, 0.5, [0, 0.835, 0], { uv: 0.6 });
        for (let k = 0; k < 2; k++) { PB.add(wood, rb(0.54, 0.2, 0.03), { p: [0, 0.16 + k * 0.24, 0.232], uv: 0.6 }); PB.box('brass', 0.12, 0.018, 0.02, [0, 0.16 + k * 0.24, 0.257]); }
        const d = sub(g, [0, 0.64, 0.232]);
        mesh(rb(0.54, 0.2, 0.03), wood, d); mesh(new T.BoxGeometry(0.12, 0.018, 0.02), 'brass', d, { p: [0, 0, 0.025] });
        mesh(new T.BoxGeometry(0.5, 0.12, 0.38), 'dark', d, { p: [0, -0.02, -0.2], cast: false }); mesh(new T.BoxGeometry(0.16, 0.005, 0.11), 'paper', d, { p: [0.05, 0.045, -0.2] });
        PB.box('lacquerK', 0.1, 0.05, 0.08, [0.18, 0.875, 0.05]); PB.cyl('vc', 0.03, 0.03, 0.08, [-0.18, 0.89, 0.0], { seg: 10, c: '#d9c6a0' });
        P.parts.dr = d; P.top = 0.95; P.size = [0.7, 0.92, 0.5];
        P.act = () => { P.open = !P.open; AN.tween(d.position, { z: P.open ? 0.52 : 0.232 }, 550, { ease: 'outCubic' }); };
        break;
      }
      case 'computer': {
        PB.add(wood, rb(1.0, 0.04, 0.55), { p: [0, 0.72, 0], uv: 0.8 }); for (const a of [-1, 1]) PB.add(wood, rb(0.04, 0.7, 0.5), { p: [a * 0.46, 0.35, 0], uv: 0.8 });
        const flat = TH.flatScreen;
        if (flat) { PB.add('lacquerK', rb(0.5, 0.32, 0.03), { p: [0, 1.02, -0.12] }); PB.box('lacquerK', 0.06, 0.18, 0.05, [0, 0.82, -0.14]); PB.box('lacquerK', 0.42, 0.02, 0.14, [0, 0.75, 0.12]); }
        else { PB.add('lacquerW', rb(0.44, 0.36, 0.38), { p: [0, 0.94, -0.1] }); PB.box('lacquerW', 0.42, 0.02, 0.14, [0, 0.75, 0.12]); PB.box('lacquerW', 0.16, 0.08, 0.26, [0, 0.78, -0.1]); }
        const scr = glowPlane(flat ? 0.46 : 0.36, flat ? 0.28 : 0.27, screenTex(thId), g, { p: [0, flat ? 1.02 : 0.95, flat ? -0.103 : 0.093], i: 1.0 });
        PB.box('lacquerK', 0.06, 0.02, 0.09, [0.3, 0.75, 0.14]);
        const sh = HB.make(thId === 'neon' ? '#5ff3ff' : '#7dff9a', 0.7, 0.16); sh.position.set(0, 0.98, 0.16); g.add(sh);
        P.parts.sh = sh; P.parts.scr = scr; P.top = 1.25; P.size = [1.0, 1.3, 0.6];
        P.act = () => { const m = scr.material; AN.timeline().to(m, { emissiveIntensity: 0.2 }, 80, { force: true }).to(m, { emissiveIntensity: 1.7 }, 120, { force: true }).to(m, { emissiveIntensity: 1.0 }, 600, { force: true }).play(); };
        break;
      }
      case 'recorder': {
        PB.add(TH.recKey || 'iron', rb(0.26, 0.07, 0.16), { p: [0, 0.035, 0] });
        PB.add('black', new T.PlaneGeometry(0.16, 0.05), { p: [-0.02, 0.0712, 0], rx: -PI / 2 });
        for (let k = 0; k < 4; k++) PB.box('vc', 0.022, 0.012, 0.03, [0.095, 0.075, -0.05 + k * 0.032], { c: k === 0 ? '#c0282a' : '#d8d2c6' });
        PB.add('vc', new T.CylinderGeometry(0.03, 0.03, 0.004, 16), { p: [0.03, 0.072, 0.055], c: '#5a5a60' });
        // 兩個捲盤：同一個 InstancedMesh（一個 draw call）
        const reelIM = new T.InstancedMesh(new T.CylinderGeometry(0.018, 0.018, 0.006, 6), pp.get('lacquerW'), 2); reelIM.castShadow = true; g.add(reelIM);
        const reels = [-1, 1].map((s, i) => { const o = new T.Object3D(); o.position.set(-0.02 + s * 0.045, 0.073, 0); o.updateMatrix(); reelIM.setMatrixAt(i, o.matrix); return o; });
        reels.im = reelIM;
        const led = mesh(new T.SphereGeometry(0.006, 8, 6), new T.MeshBasicMaterial({ color: '#401010', toneMapped: false }), g, { p: [0.1, 0.073, 0.065], cast: false });
        P.parts.reels = reels; P.parts.led = led; P.top = 0.12; P.size = [0.32, 0.12, 0.22]; P.spin = 0;
        P.act = () => { P.spin = 3.2; };
        break;
      }
      case 'door': {
        const d = doorLeaf(pp); g.add(d); PB.box('trim2', 1.12, 2.28, 0.1, [0, 1.14, 0.05]);
        P.parts.leaf = d.leaf; P.top = 2.4; P.size = [1.1, 2.4, 0.4]; P.flush = true;
        P.act = () => { if (W3D.reduced) return; AN.timeline().to(d.leaf.rotation, { y: -0.45 }, 420, { ease: 'outCubic' }).wait(500).to(d.leaf.rotation, { y: 0 }, 600, { ease: 'inOut' }).play(); };
        break;
      }
      case 'whiteboard': {
        const board = mesh(new T.PlaneGeometry(1.5, 0.94), new T.MeshStandardMaterial({ map: boardTex(pd.label), roughness: 0.25, metalness: 0.05 }), g, { p: [0, 1.45, 0.075], cast: false });
        PB.add('chrome', rb(1.58, 1.02, 0.03), { p: [0, 1.45, 0.055] }); PB.box('chrome', 1.4, 0.03, 0.08, [0, 0.95, 0.1]);
        for (let k = 0; k < 3; k++) PB.cyl('vc', 0.008, 0.008, 0.11, [-0.3 + k * 0.08, 0.975, 0.11], { rz: PI / 2, seg: 6, c: ['#d0202a', '#2050c0', '#1a1a1a'][k] });
        P.parts.board = board; P.top = 2.0; P.size = [1.6, 1.1, 0.2]; P.hitY = 1.45; P.flush = true;
        P.act = () => { if (!W3D.reduced) AN.timeline().to(board.scale, { x: 1.03, y: 1.03 }, 140).to(board.scale, { x: 1, y: 1 }, 300).play(); };
        break;
      }
      case 'ballot': {
        PB.add(wood, rb(0.3, 0.26, 0.3), { p: [0, 0.13, 0], uv: 0.5 }); PB.box('brass', 0.32, 0.025, 0.32, [0, 0.27, 0]);
        PB.add('black', new T.BoxGeometry(0.16, 0.006, 0.025), { p: [0, 0.284, 0] });
        const tag = mesh(new T.PlaneGeometry(0.2, 0.075), new T.MeshStandardMaterial({ map: tagTex(pd.label || '投票箱', '#d9b26a', '#2a0710'), roughness: 0.35, metalness: 0.3 }), g, { p: [0, 0.15, 0.152], cast: false });
        for (let k = 0; k < 3; k++) PB.box('paper', 0.06, 0.004, 0.09, [0.21 + k * 0.012, 0.003 + k * 0.004, 0.05 - k * 0.03], { ry: 0.3 * k });
        P.top = 0.36; P.size = [0.4, 0.35, 0.4];
        P.act = () => { if (!W3D.reduced) AN.timeline().to(tag.scale, { x: 1.18, y: 1.18 }, 120).to(tag.scale, { x: 1, y: 1 }, 260, { ease: 'outBack' }).play(); };
        break;
      }
      case 'chair': {
        const k1 = TH.armKey || 'velvet';
        PB.add(k1, rb(0.72, 0.16, 0.66), { p: [0, 0.42, 0] }); PB.add(k1, rb(0.72, 0.72, 0.14), { p: [0, 0.82, -0.28], rx: -0.1 });
        for (const s of [-1, 1]) { PB.add(k1, rb(0.13, 0.32, 0.62), { p: [s * 0.33, 0.58, 0] }); for (const zz of [-0.25, 0.25]) PB.cyl(wood, 0.025, 0.02, 0.34, [s * 0.3, 0.17, zz], { seg: 8 }); }
        P.top = 1.25; P.size = [0.8, 1.2, 0.8];
        P.act = () => { if (!W3D.reduced) AN.timeline().to(g.rotation, { z: 0.04 }, 90).to(g.rotation, { z: -0.03 }, 120).to(g.rotation, { z: 0 }, 160).play(); };
        break;
      }
      default: {   // item：證物袋＋黃色號碼立牌
        PB.add('glass', rb(0.17, 0.035, 0.13), { p: [0, 0.018, 0] });
        const inner = mesh(new T.BoxGeometry(0.08, 0.02, 0.05), new T.MeshStandardMaterial({ color: ['#8a1a20', '#c8a050', '#30303a', '#5a3a22'][hashStr(pd.id) % 4], roughness: 0.4, metalness: 0.4 }), g, { p: [0, 0.018, 0], r: [0, 0.4, 0] });
        const tent = sub(g, [0.14, 0, 0.02]);
        const tt = tagTex(String((hashStr(pd.id) % 9) + 1), '#f2c230', '#1a1a1a'), ga = new T.PlaneGeometry(0.06, 0.05).translate(0, 0.025, 0).rotateX(-0.45).translate(0, 0, 0.012), gb = ga.clone().rotateY(PI);
        mesh(T.mergeGeometries([ga, gb]), new T.MeshStandardMaterial({ map: tt, roughness: 0.6 }), tent); ga.dispose(); gb.dispose();
        P.parts.inner = inner; P.top = 0.12; P.size = [0.32, 0.1, 0.22];
        P.act = () => { if (!W3D.reduced) AN.timeline().to(inner.position, { y: 0.07 }, 220, { ease: 'outCubic' }).to(inner.rotation, { y: inner.rotation.y + PI }, 500, { with: true }).to(inner.position, { y: 0.018 }, 320, { ease: 'inOut' }).play(); };
      }
    }
    const det = PROPD.map && PROPD.map.get(kind === 'computer' && TH.flatScreen ? 'computerF' : kind);
    if (det) {   // 精緻版：程式建的靜態部分換成 GLB 的（會動的部分不變）
      PB.geos().forEach((l) => l.forEach((gg) => gg.dispose()));
      det.forEach((list, k) => { const key = k === '$wood' ? wood : k === '$arm' ? (TH.armKey || 'velvet') : k === '$rec' ? (TH.recKey || 'iron') : k; list.forEach((gg) => PB.add(key, gg.clone(), key === 'vc' || key === 'glass' ? {} : { uv: 0.6 })); });
      P.detail = true;
    }
    P.dv = PROPD.v;
    if (P.solo) PB.build(g, pp, {}); else P.statics = PB.geos();
    // 點擊範圍、標籤、勾、鎖頭、光圈
    const s = P.size, hit = new T.Mesh(new T.BoxGeometry(Math.max(0.24, s[0]), Math.max(0.18, s[1]), Math.max(0.24, s[2])), new T.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, P.hitY || s[1] / 2, P.flush ? s[2] / 2 : 0); hit.userData.pick = { type: 'prop', id: pd.id }; g.add(hit); P.hit = hit;
    const big = Math.max(s[0], s[2]);
    const glow = HB.make(TH.hlC || '#ffd98a', Math.max(0.5, big * 1.8), 0); glow.position.set(0, Math.min(0.6, s[1] * 0.5), P.flush ? 0.2 : 0); glow.visible = false; g.add(glow); P.glow = glow;
    const ring = new T.Mesh(new T.RingGeometry(Math.max(0.13, big * 0.56), Math.max(0.13, big * 0.56) + 0.025, 40), new T.MeshBasicMaterial({ color: TH.hlC || '#ffd98a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: T.DoubleSide }));
    ring.rotation.x = -PI / 2; ring.position.set(0, 0.004, P.flush ? s[2] / 2 + 0.1 : 0); ring.userData.noPick = true; ring.visible = false; g.add(ring); P.ring = ring;
    collectMats(P);
    return P;
  }
  function collectMats(P) { P.mats = []; P.g.traverse((o) => { if (o.isMesh && o !== P.hit && o !== P.ring && o !== P.label && o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (P.mats.indexOf(m) < 0) P.mats.push(m); }); }); }
  function labelFor(P, text) {
    if (P.label) { if (P.label.userData.text !== text) P.label.userData.setText(text); return; }
    const lb = GEO.text(text, { size: 0.085, color: '#fff3dc', bg: 'rgba(30,8,14,.88)', radius: 0.4, weight: 600, pad: 0.4 }); lb.material.depthTest = false; lb.renderOrder = 30; lb.position.y = P.top + 0.13; if (P.flush) lb.position.z = 0.25; lb.visible = false; lb.userData.noPick = true; P.g.add(lb); P.label = lb;
  }
  function applyState(P) {
    const pd = P.data, f = !!pd.found;
    P.mats.forEach((m) => {
      if (m.userData.mysBase == null) m.userData.mysBase = { o: m.opacity, t: m.transparent, d: m.depthWrite };
      const b = m.userData.mysBase, tr = f || b.t;
      if (m.transparent !== tr) m.needsUpdate = true;
      m.transparent = tr; m.opacity = f ? b.o * 0.4 : b.o; m.depthWrite = f ? false : b.d;
    });
    if (f && !P.check) { const c = new T.Sprite(new T.SpriteMaterial({ map: checkTex(), depthTest: false, transparent: true })); c.scale.setScalar(0.13); c.position.set(0, P.top + 0.03, P.flush ? 0.2 : 0); c.renderOrder = 31; c.userData.noPick = true; P.g.add(c); P.check = c; }
    if (P.check) P.check.visible = f;
    if (pd.locked && !P.lock) {
      const lk = new T.Group(), LB = batch();
      LB.add('brass', GEO.roundedBox(0.07, 0.06, 0.03, 0.008, 2), {}); LB.add('chrome', new T.TorusGeometry(0.024, 0.006, 6, 16, PI), { p: [0, 0.03, 0] }); LB.add('black', new T.CircleGeometry(0.008, 10), { p: [0, -0.004, 0.0155] });
      LB.build(lk, pal);
      const big = WALL_KINDS[P.kind] ? 1.8 : 1.1; lk.scale.setScalar(big);
      const y = P.kind === 'door' ? 1.05 : P.kind === 'whiteboard' ? 1.0 : P.kind === 'computer' ? 0.82 : Math.min(P.top * 0.55, 0.6) + 0.03;
      lk.position.set(0, y, (P.flush ? 0.12 : P.size[2] / 2) + 0.035); lk.userData.noPick = true; P.g.add(lk); P.lock = lk;
    }
    if (P.lock) P.lock.visible = !!pd.locked;
    labelFor(P, (pd.label || P.kind) + (pd.locked ? '・上鎖' : '') + (f ? '・已調查' : ''));
  }
  // 依種類找一個空位
  function place(P) {
    const room = ROOMS[P.data.area] || ROOMS[mainId], S = room.slots;
    let slot = null;
    const take = (list) => { const s = list.find((q) => !q.used); if (s) s.used = P.id; return s || null; };
    if (P.kind === 'ballot' && S.center && !S.center.used) { slot = S.center; slot.used = P.id; }
    if (!slot && P.kind === 'script' && room.main) slot = take(S.front);
    if (!slot && WALL_KINDS[P.kind]) slot = take(S.wall) || (P.kind === 'door' ? take(S.door) : null);
    if (!slot && !WALL_KINDS[P.kind]) slot = take(S.table) || take(S.front) || (S.center && !S.center.used ? (S.center.used = P.id, S.center) : null);
    if (!slot) {   // 沒位子了：沿著房間後半排在地上
      const k = room.extra = (room.extra || 0) + 1, W2 = room.dims.W / 2 - 0.9, D2 = room.dims.D / 2;
      slot = { p: V3(room.ox - W2 + ((k - 1) % 5) * (W2 * 2 / 4), 0, -D2 + 1.6 + Math.floor((k - 1) / 5) * 1.0), ry: 0, used: P.id, floor: true };
    }
    P.slot = slot; P.room = room;
    P.g.position.copy(slot.p); P.g.rotation.y = slot.ry || 0;
    if (slot.wall && !P.flush) { const off = P.size[2] / 2 + 0.08; P.g.position.x += Math.sin(slot.ry) * off; P.g.position.z += Math.cos(slot.ry) * off; }
    if (slot.wall && P.kind === 'chair') P.g.position.y = 0;
    room.root.add(P.g);
  }
  // 變淡（已調查）的道具：靜態部分用半透明的複本材質
  const foundPal = {
    cache: new Map(),
    get(k) { let m = this.cache.get(k); if (!m) { const b = pal.get(k); m = b.clone(); m.userData = Object.assign({}, b.userData, { w3dKeep: true }); delete m.userData.w3d; m.transparent = true; m.opacity = (b.opacity == null ? 1 : b.opacity) * 0.4; m.depthWrite = false; this.cache.set(k, m); } return m; },
    vc(k) { return pal.vc(k); }, isGlow(k) { return pal.isGlow(k); }, clear() { this.cache.clear(); }
  };
  // 同一間房所有道具的靜態部分：一般的一組、已調查的一組，按材質合併
  function rebuildStatics(room) {
    (room.pstat || []).forEach((m) => { if (m.parent) m.parent.remove(m); m.geometry.dispose(); });
    room.pstat = [];
    const BN = batch(), BF = batch();
    props.forEach((P) => {
      if (P.room !== room || !P.statics) return;
      P.g.updateMatrix(); const Bx = P.data && P.data.found ? BF : BN;
      P.statics.forEach((list, key) => list.forEach((gg) => Bx.add(key, gg.clone(), { m: P.g.matrix })));
    });
    const tmp = new T.Group(); BN.build(tmp, pal, {}); BF.build(tmp, foundPal, {});
    [...tmp.children].forEach((m) => { m.name = 'mys:pstat:' + m.name.replace('mys:', ''); m.userData.noPick = true; room.root.add(m); room.pstat.push(m); });
  }
  function removeProp(P) {
    props.delete(P.id); if (P.slot) P.slot.used = null;
    if (P.glow) HB.remove(P.glow); if (P.parts.sh) HB.remove(P.parts.sh);
    if (P.statics) { P.statics.forEach((list) => list.forEach((gg) => gg.dispose())); P.statics = null; }
    const i = pickables.indexOf(P.hit); if (i >= 0) pickables.splice(i, 1);
    if (P.g.parent) P.g.parent.remove(P.g);
    W3D.disposeTree(P.g);
  }
  function setProps(list) {
    const seen = new Set(), dirty = new Set();
    (Array.isArray(list) ? list : []).forEach((pd) => {
      if (!pd || pd.id == null) return; const id = String(pd.id); if (seen.has(id)) return; seen.add(id);
      const d = Object.assign({}, pd, { id, kind: PROP_KINDS.indexOf(pd.kind) >= 0 ? pd.kind : 'item', area: pd.area == null ? mainId : String(pd.area) });
      if (!ROOMS[d.area]) { warn('道具 ' + id + ' 的區域不存在：' + d.area + '，放在主包廂'); d.area = mainId; }
      let P = props.get(id);
      if (P && (P.data.kind !== d.kind || P.data.area !== d.area || P.data.label !== d.label || P.dv !== PROPD.v)) { dirty.add(P.room); removeProp(P); P = null; }
      if (!P) { P = buildProp(d); P.data = d; place(P); props.set(id, P); pickables.push(P.hit); dirty.add(P.room); }
      else if (!!P.data.found !== !!d.found) dirty.add(P.room);
      P.data = d; applyState(P);
    });
    [...props.values()].forEach((P) => { if (!seen.has(P.id)) { dirty.add(P.room); removeProp(P); } });
    dirty.forEach((r) => { if (r) rebuildStatics(r); });
    if (hl && !props.has(hl)) hl = null;
  }

  /* ── 點擊與滑過 ── */
  let curArea = mainId, busy = false;
  const visibleUp = (o) => { while (o && o !== scene) { if (!o.visible) return false; o = o.parent; } return true; };
  const pickAt = (x, y) => { const h = stage.pick(x, y, pickables.filter(visibleUp)); return h ? h.object.userData.pick : null; };
  stage.on('tap', (e) => {
    snd.wake(); if (HZ.level) snd.drone(HZ.level);
    if (busy) return;
    const pk = pickAt(e.x, e.y); if (!pk) return;
    if (pk.type === 'prop') {
      const P = props.get(pk.id); if (!P) return;
      if (P.data.locked) { if (P.lock && !W3D.reduced) AN.timeline().to(P.lock.rotation, { z: 0.25 }, 70).to(P.lock.rotation, { z: -0.25 }, 90).to(P.lock.rotation, { z: 0 }, 90).play(); snd.tone(180, 0.12, { type: 'square', gain: 0.04 }); return; }
      P.flash = 1; if (P.act) P.act(); if (P.kind === 'recorder') snd.noise(1.5, { f0: 2500, q: 0.6, gain: 0.03 }); else snd.tone(660, 0.18, { gain: 0.05 });
      try { onProp(P.id); } catch (er) { warn(er); }
    } else if (pk.type === 'seat') {
      const s = seatById(pk.id); if (s) s.fig.nod();
      try { onSeat(pk.id); } catch (er) { warn(er); }
    } else if (pk.type === 'area') {
      if (onArea) { try { onArea(pk.id); } catch (er) { warn(er); } } else goArea(pk.id);
    }
  });
  let hoverQ = null; stage.on('hover', (e) => { hoverQ = e; });

  /* ── 鏡頭 ── */
  const cam = camCtl(stage);
  let view = 'third';
  const fovFor = () => { const a = (stage.width || 1) / Math.max(1, stage.height || 1); return a < 1 ? lerp(58, 46, clamp((a - 0.45) / 0.55, 0, 1)) : 44; };
  // 把半徑 R 的範圍放進畫面需要的距離
  function fitDist(R, pitch) {
    const a = (stage.width || 1) / Math.max(1, stage.height || 1), tv = Math.tan(stage.camera.fov * PI / 360), th = tv * a;
    return Math.max(R * 1.06 / th, R * Math.sin(pitch) * 1.1 / tv + R * 0.35) * 1.08;
  }
  function setView(v, keepAngles) {
    view = v === 'first' || v === 'top' ? v : 'third';
    stage.camera.fov = fovFor(); stage.camera.updateProjectionMatrix();
    const room = ROOMS[curArea], b = room.dims, ox = room.ox;
    cam.bounds = view === 'top' ? null : { min: [ox - b.W / 2 + 0.25, 0.35, -b.D / 2 + 0.25], max: [ox + b.W / 2 - 0.25, b.H - 0.12, b.D / 2 + 8] };
    if (youSeat) youSeat.fig.setHeadHidden(view === 'first' && room.main);
    const keep = keepAngles && cam.mode === (view === 'first' ? 'eye' : 'orbit');
    if (room.main) {
      const yp = youSeat ? youSeat.pos : V3(0, 0, 2), baseYaw = long ? 0 : Math.atan2(yp.x, yp.z);
      const fitR = long ? Math.max(1.45, (thId === 'train' ? 1.5 : 1.6)) : tb.R + 0.95;
      if (view === 'third') {
        cam.mode = 'orbit'; cam.target.set(0, TOP + 0.1, long ? 0.3 : 0.1);
        if (!keep) { cam.yaw = baseYaw; cam.pitch = long ? 0.5 : 0.62; }
        const dTable = long ? Math.max(fitDist(fitR, cam.pitch), tb.L / 2 + 2.2) : fitDist(fitR, cam.pitch);
        cam.dist = dTable; cam.lim.yaw = [baseYaw - 1.3, baseYaw + 1.3]; cam.lim.pitch = [0.15, 1.35]; cam.lim.dist = [1.6, dTable * 1.6];
      } else if (view === 'top') {
        cam.mode = 'orbit'; cam.target.set(0, 0.4, 0); if (!keep) { cam.yaw = baseYaw; cam.pitch = 1.42; }
        const r = long ? Math.max(tb.L / 2 + 1.0, 1.8) : tb.R + 1.2; cam.dist = fitDist(r, 1.42); cam.lim.yaw = null; cam.lim.pitch = [0.9, 1.53]; cam.lim.dist = [2.5, cam.dist * 1.8];
      } else {
        cam.mode = 'eye'; if (youSeat) { youSeat.fig.updateMatrixWorld(true); youSeat.fig.headWorld(cam.eye); } else cam.eye.set(0, 1.25, 2.2);
        const d = V3(0, TOP + 0.05, long ? -0.5 : 0).sub(cam.eye).normalize(); cam.lyaw = Math.atan2(-d.x, -d.z); cam.lpitch = Math.asin(clamp(d.y, -1, 1));
        cam.lim.lyaw = [cam.lyaw - 1.5, cam.lyaw + 1.5]; cam.lim.lpitch = [-0.9, 0.5];
      }
    } else {
      if (view === 'third') { cam.mode = 'orbit'; cam.target.set(ox, 0.75, -0.6); if (!keep) { cam.yaw = 0; cam.pitch = 0.5; } cam.dist = fitDist(2.4, cam.pitch); cam.lim.yaw = [-1.1, 1.1]; cam.lim.pitch = [0.15, 1.3]; cam.lim.dist = [1.6, cam.dist * 1.5]; }
      else if (view === 'top') { cam.mode = 'orbit'; cam.target.set(ox, 0.3, 0); if (!keep) { cam.yaw = 0; cam.pitch = 1.42; } cam.dist = fitDist(3.0, 1.42); cam.lim.yaw = null; cam.lim.pitch = [0.9, 1.53]; cam.lim.dist = [2.5, cam.dist * 1.8]; }
      else { cam.mode = 'eye'; cam.eye.set(ox, 1.5, b.D / 2 - 0.8); cam.lyaw = 0; cam.lpitch = -0.2; cam.lim.lyaw = [-1.4, 1.4]; cam.lim.lpitch = [-0.9, 0.5]; }
    }
    cam.clampAll();
  }
  stage.on('resize', () => setView(view, true));
  function showArea(id) {
    Object.values(ROOMS).forEach((r) => { r.root.visible = r.area.id === id; });
    const room = ROOMS[id];
    if (room.B && (!room.main || readyDone)) finalizeRoom(room, null);   // 調查區域的精緻版還沒到：先用程式建的
    lamp.position.set(room.ox, room.main ? (TH.lampY || DIM.H - 0.7) : room.dims.H - 0.6, room.main ? 0 : 0.2);
    halo.position.copy(lamp.position);
    key.position.set(room.ox + keyOff[0], keyOff[1], keyOff[2]); key.target.position.set(room.ox, 0.6, 0); key.target.updateMatrixWorld();
    curArea = id;
  }
  function goArea(id) {
    id = String(id); if (!ROOMS[id]) { warn('沒有這個區域：' + id); return Promise.resolve(false); }
    if (id === curArea) return Promise.resolve(true);
    if (busy) return Promise.resolve(false);
    busy = true; snd.creak();
    const st = { k: SL.get('fade') };
    return AN.tween(st, { k: 1 }, W3D.reduced ? 160 : 380, { force: true, onUpdate: () => SL.set('fade', st.k) }).then(() => {
      showArea(id); setView(view); cam.snap(); hover = null;
      return AN.tween(st, { k: 0 }, W3D.reduced ? 200 : 520, { force: true, onUpdate: () => SL.set('fade', Math.max(st.k, FXS.ending * 0.9)) });
    }).then(() => { busy = false; return true; });
  }

  /* ── 燈光氣氛：階段、特效、恐怖疊在一起，每幀算一次 ── */
  const phaseMul = Object.assign({}, PHASES.default), moodMul = { hemi: 1, key: 1, lamp: 1, fog: 1, weather: 1, tintK: 0 };
  let phase = 'default', mood = 'normal', spotWant = 0, spotOwner = null;
  const FXS = { memory: 0, ending: 0, reveal: 0, meta: 0, loop: 0, loopSpin: 0, flash: 0, lightning: 0 };
  const fogBase = new T.Color(TH.fog[0]), fogMem = new T.Color('#cdbb9c'), moodTint = new T.Color('#ffffff'), tmpC = new T.Color(), bakeFlash = new T.Color();
  function aimSpot(p, k, owner) {
    const H = ROOMS[curArea].dims.H; spot.position.set(p.x + 0.35, H - 0.08, p.z + 0.45); spot.target.position.copy(p); spot.target.updateMatrixWorld(); spotWant = k; spotOwner = owner;
    spotCone.position.set(p.x, H - 0.05, p.z); spotCone.scale.set(1, (H - p.y + 0.6) / (DIM.H - TOP), 1);
  }
  function setPhase(name) {
    phase = PHASES[name] ? name : 'default';
    const P = PHASES[phase]; AN.tween(phaseMul, { hemi: P.hemi, key: P.key, lamp: P.lamp, exp: P.exp, fog: P.fog }, 1100, { ease: 'inOut' });
    if (phase !== 'ending' && FXS.ending > 0) clearFx();
    if (phase === 'ending' && FXS.ending < 1) tw(FXS, { ending: 0.55 }, 2500);
    if (P.spot === 'ballot') { const b = [...props.values()].find((q) => q.kind === 'ballot' && q.room.area.id === curArea); aimSpot(b ? b.g.getWorldPosition(V3()) : V3(ROOMS[curArea].ox, TOP, 0), 1, 'phase'); }
    else if (spotOwner === 'phase') { spotWant = 0; spotOwner = null; }
  }

  /* ── 恐怖 ── */
  const HZ = { level: 0, jump: false, next: 0, shadowNext: 0, shadow: null, heartNext: 0, scare: 0, creakNext: 0 };
  const scareGap = () => [0, 80, 45, 26][HZ.level] * (0.7 + rnd() * 0.6);
  function setHorror(h) {
    h = h || {}; HZ.level = clamp(Math.round(Number(h.level == null ? HZ.level : h.level) || 0), 0, 3); HZ.jump = h.jump == null ? HZ.jump : !!h.jump;
    HZ.next = HZ.jump && HZ.level > 0 ? stage.time + Math.min(scareGap(), opts.firstScare || 1e9, 12 + rnd() * 10) : 0;
    HZ.shadowNext = stage.time + 6 + rnd() * 8;
    if (!HZ.jump && HZ.scare > 0) { HZ.scare = 0; scare.visible = false; }
    snd.drone(HZ.level);
  }
  const ghost = new T.Mesh(new T.PlaneGeometry(0.75, 1.7), new T.MeshBasicMaterial({ map: silhouetteTex(), transparent: true, opacity: 0, depthWrite: false, fog: false, color: '#000000' })); ghost.visible = false; ghost.userData.noPick = true; scene.add(ghost);
  const scare = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: scareTex(), transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); scare.renderOrder = 9050; scare.visible = false; scare.frustumCulled = false; scare.position.z = -0.095; stage.camera.add(scare);

  /* ── 特效 ── */
  let fxSeq = 0;
  const wait = (ms) => new Promise((r) => { AN.tween({ k: 0 }, { k: 1 }, ms, { force: true, onDone: () => r(true) }); });
  const tw = (obj, to, ms, o) => AN.tween(obj, to, ms, Object.assign({ ease: 'inOut' }, o));
  const metaDecals = [];
  function clearFx() {
    fxSeq++;
    tw(FXS, { memory: 0, ending: 0, reveal: 0, meta: 0, loop: 0, flash: 0 }, 700, { force: true });
    tw(cam, { distMul: 1 }, 900, { force: true });
    if (spotOwner === 'reveal') { spotWant = 0; spotOwner = null; }
    seats.forEach((s) => s.fig.look(null));
    metaDecals.forEach((m) => { m.visible = false; });
    SL.clock.visible = false;
    setMood('normal');
  }
  function setMood(m) {
    mood = MOODS[m] ? m : 'tense'; if (m && !MOODS[m]) warn('沒有這個氣氛：' + m + '，改用 tense');
    const M = MOODS[mood];
    tw(moodMul, { hemi: M.hemi, key: M.key, lamp: M.lamp, fog: M.fog, weather: M.weather, tintK: M.tint ? 0.55 : 0 }, 1400, { force: true });
    if (M.tint) moodTint.set(M.tint);
  }
  function fx(name, o) {
    o = o || {}; const my = ++fxSeq, red = W3D.reduced; snd.wake();
    switch (name) {
      case 'memory': {
        snd.bell();
        const p = tw(FXS, { memory: 1 }, red ? 400 : 1400, { force: true });
        if (o.hold) return p.then(() => true);
        const dur = o.duration == null ? 6000 : o.duration;
        return p.then(() => wait(dur)).then(() => (fxSeq === my ? tw(FXS, { memory: 0 }, 1600, { force: true }) : null)).then(() => true);
      }
      case 'loop': {
        snd.whoosh(true); SL.clock.visible = true; FXS.loopSpin = 0;
        const st = { spin: 0 };
        return tw(FXS, { loop: 1 }, 350, { force: true })
          .then(() => tw(st, { spin: 1 }, red ? 1400 : 2200, { force: true, ease: 'in', onUpdate: () => { FXS.loopSpin = st.spin; } }))
          .then(() => { snd.bell(); return tw(FXS, { flash: red ? 0.35 : 1 }, red ? 600 : 160, { force: true }); })
          .then(() => { FXS.loop = 0; SL.clock.visible = false; FXS.loopSpin = 0; seats.forEach((s) => s.fig.nod()); return tw(FXS, { flash: 0 }, red ? 900 : 700, { force: true }); })
          .then(() => true);
      }
      case 'reveal': {
        const s = seatById(o.seatId); if (!s) { warn('reveal：找不到座位 ' + o.seatId); return Promise.resolve(false); }
        if (curArea !== mainId) showArea(mainId), setView(view), cam.snap();
        snd.tone(392, 1.5, { gain: 0.1 }); snd.tone(587, 1.8, { gain: 0.08, at: 0.2 });
        const p = s.pos.clone(); p.y = 0.9; aimSpot(p, 1.4, 'reveal');
        tw(FXS, { reveal: 1 }, red ? 300 : 900, { force: true });
        if (o.name != null) {
          s.card.setTex(cardTex(String(o.name), { color: s.data.color, you: s.data.you, reveal: true })); s.name = String(o.name);
          if (!red) { s.card.scale.setScalar(1.35); tw(s.card.scale, 1, 700, { ease: 'outBack' }); }
        }
        s.revealed = true; s.fig.nod(); const hw = s.fig.headWorld(); seats.forEach((q) => { if (q !== s) q.fig.look(hw); });
        if (!o.hold) { const dur = o.duration == null ? 6000 : o.duration; wait(dur).then(() => { if (fxSeq === my) { tw(FXS, { reveal: 0 }, 1200, { force: true }); if (spotOwner === 'reveal') { spotWant = 0; spotOwner = null; } seats.forEach((q) => q.fig.look(null)); } }); }
        return wait(red ? 300 : 1500);
      }
      case 'shift': {
        setMood(o.mood || 'tense');
        if (MOODS[mood].chime) snd.chime();
        if (mood === 'alarm') for (let i = 0; i < 4; i++) snd.tone(880, 0.35, { type: 'square', gain: 0.05, at: i * 0.5 });
        if (mood === 'storm') { FXS.lightning = 1; snd.noise(2.2, { f0: 120, type: 'lowpass', gain: 0.25, at: 0.3 }); }
        if (mood === 'blackout') snd.tone(110, 0.4, { type: 'square', gain: 0.06, to: 40 });
        if (mood === 'broadcast') { SL.setText(o.text || '【館內廣播】請各位回到座位'); FXS.broadcast = 1; tw(FXS, { broadcast: 0 }, 4200, { force: true, ease: 'in' }); }
        return wait(1400);
      }
      case 'meta': {
        snd.glitch();
        const line = o.text || META_LINES[Math.floor(rnd() * META_LINES.length)];
        SL.setText(line);
        const room = ROOMS[curArea];
        const texts = [line].concat(META_LINES.filter((s) => s !== line).sort(() => rnd() - 0.5).slice(0, 2));
        while (metaDecals.length < 3) { const m = GEO.text('', { size: 0.3, color: '#ff2a4a', weight: 800, stroke: 'rgba(0,0,0,.6)' }); m.userData.noPick = true; m.visible = false; scene.add(m); metaDecals.push(m); }
        const W2 = room.dims.W / 2 - 0.08, D2 = room.dims.D / 2 - 0.08;
        const spots = [[room.ox, 2.3, -D2 + 0.45, 0], [room.ox - W2 + 0.2, 2.0, -0.3, PI / 2], [room.ox + W2 - 0.2, 2.4, 0.4, -PI / 2]];
        metaDecals.forEach((m, i) => { m.userData.setText(texts[i] || '？？？'); const s = spots[i]; m.position.set(s[0], s[1], s[2]); m.rotation.set(0, s[3], (rnd() - 0.5) * 0.15); m.visible = true; });
        seats.forEach((s) => s.fig.look(stage.camera.getWorldPosition(V3())));
        tw(FXS, { meta: 1 }, red ? 300 : 250, { force: true });
        const dur = o.duration == null ? 4500 : o.duration;
        return wait(dur).then(() => { if (fxSeq !== my) return true; metaDecals.forEach((m) => { m.visible = false; }); seats.forEach((s) => s.fig.look(null)); return tw(FXS, { meta: 0 }, 600, { force: true }).then(() => true); });
      }
      case 'ending': {
        snd.tone(220, 4, { gain: 0.06 }); snd.tone(165, 5, { gain: 0.05, at: 0.6 });
        tw(cam, { distMul: o.far || 1.8 }, red ? 600 : 7000, { ease: 'inOut', force: true });
        return tw(FXS, { ending: 1 }, red ? 800 : 6000, { ease: 'in', force: true }).then(() => true);
      }
      case 'clear': clearFx(); return wait(700);
      default: warn('沒有這個特效：' + name); return Promise.resolve(false);
    }
  }

  /* ── 每幀 ── */
  const camW = V3(), E = { weather: 1, level: 0, lightning: 0, red: false, rewind: false };
  stage.add((dt, t) => {
    const red = W3D.reduced, room = ROOMS[curArea];
    seats.forEach((s) => s.fig.update(dt));
    E.weather = moodMul.weather; E.level = HZ.level; E.lightning = FXS.lightning; E.red = red; E.rewind = FXS.loop > 0.5;
    anims.forEach((a) => { if (a.room === curArea) { try { a.f(dt, t, E); } catch (er) { warn(er); a.f = noop; } } });
    // 道具
    props.forEach((P) => {
      if (P.room !== room) return;
      const want = P.id === hl ? 1 : P.id === hover ? 0.65 : 0; P.hk = (P.hk || 0) + (Math.max(want, P.flash || 0) - (P.hk || 0)) * smoothK(8, dt);
      if (P.flash) P.flash = Math.max(0, P.flash - dt * 1.5);
      const pulse = red ? 1 : 0.85 + 0.15 * Math.sin(t * 4), on = P.hk > 0.01;
      P.glow.visible = on; P.ring.visible = on; if (on) { P.glow.material.opacity = P.hk * 0.5 * pulse; P.ring.material.opacity = P.hk * 0.85 * pulse; }
      if (P.label) { P.label.visible = P.hk > 0.3; if (P.label.visible) { P.label.quaternion.copy(P.g.quaternion).invert().multiply(stage.camera.quaternion); } }
      if (P.kind === 'recorder') { const go = P.spin > 0; if (go) { P.spin -= dt; const rl = P.parts.reels; rl.forEach((r, i) => { r.rotation.y += 9 * dt; r.updateMatrix(); rl.im.setMatrixAt(i, r.matrix); }); rl.im.instanceMatrix.needsUpdate = true; } P.parts.led.material.color.set(go && (t * 4 % 1) < 0.6 ? '#ff2020' : '#401010'); }
    });
    // 名牌：發言時亮、揭曉後金色
    seats.forEach((s) => { const want = s.speaking ? 0.85 : s.revealed ? 0.45 : 0.12; s.card.mat.emissiveIntensity += (want - s.card.mat.emissiveIntensity) * smoothK(5, dt); });
    if (seats.cards) seats.cards.update(); if (seats.faces && room.main) seats.faces.update();
    // 恐怖：閃爍、暗角、黑影、驚嚇
    const lv = HZ.level, amp = ((TH.flicker || 0) + [0, 0.12, 0.24, 0.42][lv]) * (red ? 0.25 : 1), sp = red ? 0.8 : 7;
    let flick = 1 - amp * Math.pow(n1(t * sp + 3.7), 3) * 1.6; if (lv >= 2 && !red) flick *= 1 - 0.5 * sstep(0.8, 0.95, n1(t * 0.6 + 9));
    flick = clamp(flick, 0.15, 1);
    if (lv >= 2 && t > HZ.shadowNext && !HZ.shadow && !busy) {
      const D2 = room.dims.D / 2 - 0.45, W2 = room.dims.W / 2 - 0.6, sx = room.ox + (rnd() > 0.5 ? -1 : 1) * W2 * (0.5 + rnd() * 0.4);
      ghost.position.set(sx, 0.85, -D2); ghost.visible = true; HZ.shadow = { t: 0 }; if (rnd() > 0.5) snd.creak();
    }
    if (HZ.shadow) {
      HZ.shadow.t += dt; const a = HZ.shadow.t, k = a < 2.5 ? sstep(0, 2.5, a) : a < 5 ? 1 : 1 - sstep(5, 7.5, a);
      ghost.material.opacity = k * (lv >= 3 ? 0.8 : 0.55); stage.camera.getWorldPosition(camW); ghost.rotation.y = Math.atan2(camW.x - ghost.position.x, camW.z - ghost.position.z);
      if (a > 7.5 || lv < 2) { HZ.shadow = null; ghost.visible = false; HZ.shadowNext = t + (lv >= 3 ? 16 : 28) + rnd() * 20; }
    }
    if (lv >= 3 && t > HZ.heartNext) { snd.heart(); HZ.heartNext = t + 1.3; }
    if (lv >= 1 && t > HZ.creakNext) { if (HZ.creakNext) snd.creak(); HZ.creakNext = t + 14 + rnd() * 20; }
    if (HZ.jump && lv > 0 && HZ.next && t > HZ.next && !busy) { HZ.next = t + scareGap(); HZ.scare = 0.001; HZ.scareRed = red; if (!red) snd.stinger(); else snd.creak(); }
    let scareDark = 0;
    if (HZ.scare > 0) {
      HZ.scare += dt; const a = HZ.scare;
      if (HZ.scareRed) { scareDark = a < 1.2 ? sstep(0, 1.2, a) * 0.85 : 0.85 * (1 - sstep(1.6, 3, a)); if (a > 3) HZ.scare = 0; }
      else {
        scareDark = a < 0.55 ? 1 : 1 - sstep(0.9, 1.6, a);
        const show = a > 0.3 && a < 0.62; scare.visible = show; if (show) { const s = (SL.h || 0.08) * (0.55 + (a - 0.3) * 2.4); scare.scale.set(s, s, 1); scare.material.opacity = 1; }
        if (a < 0.05) cam.shake = 0.3;
        if (a > 1.7) { HZ.scare = 0; scare.visible = false; }
      }
    }
    // 閃電
    if (MOODS[mood].lightning && !red && rnd() < dt * 0.12 * moodMul.weather) FXS.lightning = 1;
    FXS.lightning = Math.max(0, FXS.lightning - dt * (red ? 0.8 : 2.5));
    // 燈光
    const m = FXS.memory, e = FXS.ending, rv = FXS.reveal, pulse = MOODS[mood].pulse ? (red ? 0.75 : 0.55 + 0.45 * Math.sin(t * 6)) : 1, lit = FXS.lightning * (red ? 0.3 : 1);
    hemi.intensity = Lr.hemi * phaseMul.hemi * moodMul.hemi * (1 - e * 0.85) * (1 + m * 0.45) * (1 - rv * 0.4) * (1 - scareDark) + lit * 1.2;
    key.intensity = Lr.key[1] * phaseMul.key * moodMul.key * flick * (1 - e * 0.9) * (1 - m * 0.3) * (1 - rv * 0.45) * (1 - scareDark) + lit * 2.5;
    lamp.intensity = Lr.lamp[1] * phaseMul.lamp * moodMul.lamp * flick * pulse * (1 - e * 0.8) * (1 - rv * 0.35) * (1 - scareDark);
    halo.material.opacity = 0.12 * flick * phaseMul.lamp * moodMul.lamp * (1 - e) * (1 - scareDark);
    lamp.color.copy(lampBase).lerp(moodTint, moodMul.tintK); key.color.copy(keyBase).lerp(moodTint, moodMul.tintK * 0.6);
    if (lit > 0.01) key.color.lerp(tmpC.set('#c8d8ff'), lit);
    spot.intensity += ((spotWant * 70) * (1 - e * 0.7) * (1 - scareDark) - spot.intensity) * smoothK(4, dt);
    spotCone.visible = spot.intensity > 2; if (spotCone.visible) spotCone.material.opacity = clamp(spot.intensity / 100, 0, 0.6);
    stage.exposure = (TH.exposure || 1) * phaseMul.exp * (1 - e * 0.45) * (1 + m * 0.12) * [1, 0.95, 0.88, 0.8][lv];
    // 烘焙好的房間不受即時燈光影響：照燈光的整體強弱、氣氛色調一起調
    if (BAKED.length) {
      const lvB = clamp(0.3 * hemi.intensity / Lr.hemi + 0.25 * key.intensity / Math.max(0.01, Lr.key[1]) + 0.45 * lamp.intensity / Math.max(0.01, Lr.lamp[1]), 0.02, 2.2);
      tmpC.setRGB(1, 1, 1).lerp(moodTint, moodMul.tintK * 0.55); if (lit > 0.01) tmpC.lerp(bakeFlash.set('#c8d8ff'), lit * 0.5);
      BAKED.forEach((mt) => { const K = mt.userData.mysBake.K * lvB; if (mt.userData.mysBake.metal) { mt.emissiveIntensity = K; mt.emissive.copy(tmpC); } else mt.color.copy(tmpC).multiplyScalar(K); });
    }
    if (scene.fog) { scene.fog.density = TH.fog[1] * phaseMul.fog * moodMul.fog * (1 + m * 1.8) * (1 + lv * 0.25) * (1 + e) * (view === 'top' ? 0.35 : 1); scene.fog.color.copy(fogBase).lerp(fogMem, m * 0.75); }
    // 畫面層
    SL.set('tint', m * 0.34); SL.set('soft', m * 0.55);
    SL.set('grain', Math.max(m * 0.08, FXS.meta * (red ? 0.16 : 0.14 + 0.2 * n1(t * 20)), lv >= 2 ? 0.035 : 0));
    SL.set('dark', Math.max([0, 0.26, 0.42, 0.58][lv], rv * 0.35, e * 0.5));
    SL.set('red', lv >= 3 ? 0.06 + (red ? 0 : 0.03 * Math.sin(t * 2)) : MOODS[mood].pulse ? 0.08 * pulse : 0);
    SL.set('flash', FXS.flash);
    if (!busy) SL.set('fade', Math.max(e * 0.92, scareDark));
    const tx = Math.max(FXS.meta, FXS.broadcast || 0);
    SL.text.visible = tx > 0.05 && (red || FXS.broadcast > 0.05 || n1(t * 9) > 0.25);
    if (SL.text.visible) { SL.text.material.opacity = tx * 0.92; SL.text.position.set(red || FXS.broadcast ? 0 : (n1(t * 30) - 0.5) * 0.004, (SL.h || 0.08) * (FXS.broadcast ? -0.36 : 0.28), 0); }
    SL.bands.forEach((b, i) => { const on = FXS.meta > 0.05 && !red && n1(t * 14 + i * 7) > 0.62; b.visible = on; if (on) { b.material.opacity = 0.35 * FXS.meta; b.position.set((n1(t * 40 + i) - 0.5) * 0.01, (n1(t * 3 + i * 3) - 0.5) * (SL.h || 0.08), 0); } });
    metaDecals.forEach((d, i) => { if (d.visible) d.material.opacity = red ? 0.9 : 0.55 + 0.45 * n1(t * 12 + i * 5); });
    if (SL.clock.visible) {
      SL.clockMats.forEach((mm) => { mm.opacity = FXS.loop * 0.85; });
      const s = FXS.loopSpin || 0; SL.hands[0].rotation.z = s * TAU * (red ? 0.5 : 2.2) + 0.8; SL.hands[1].rotation.z = s * TAU * (red ? 3 : 14); SL.clock.rotation.z = red ? 0 : Math.sin(t * 3) * 0.02 * FXS.loop;
    }
    cam.roll = TH.sway && !red ? Math.sin(t * 1.3) * 0.004 + Math.sin(t * 3.1) * 0.0015 : 0;
    if (view === 'first' && room.main && youSeat) youSeat.fig.headWorld(cam.eye);
    cam.update(dt); SL.update(dt, t);
    // 剖面：鏡頭貼近或跑到牆外，就把那面牆附近挖掉；俯視從天花板上面看時，連吊燈一起挖掉
    { stage.camera.updateMatrixWorld(); stage.camera.getWorldPosition(camW); const b = room.dims, hi = view === 'top' && camW.y > b.H - 0.05;
      CUT.band(camW, [room.ox - b.W / 2, -b.D / 2, room.ox + b.W / 2, b.D / 2], 0.35, hi ? (TH.cutY ? TH.cutY(b) : b.H - 1.05) : 0, 0.3); }
    HB.update(stage.camera);
    if (hoverQ) { const pk = busy ? null : pickAt(hoverQ.x, hoverQ.y); hover = pk && pk.type === 'prop' ? pk.id : null; const P = hover && props.get(hover); stage.canvas.style.cursor = pk ? (P && P.data.locked ? 'not-allowed' : 'pointer') : 'default'; hoverQ = null; }
  });
  stage.on('quality', () => {
    pal.clear(); props.forEach((P) => { P.pp.clear(); collectMats(P); P.mats.forEach((mm) => { delete mm.userData.mysBase; }); applyState(P); });
    Object.values(ROOMS).forEach((r) => CUT.patchTree(r.root)); singlePass();
  });

  showArea(mainId); setView('third'); cam.snap();
  setProps(opts.props || []);
  if (opts.horror) setHorror(opts.horror);

  let disposed = false;
  const ready = (async () => {
    const [glb, pglb] = await Promise.all([detMain, propsP]);
    if (disposed) return false;
    if (pglb) {   // 道具：每種一個節點，節點底下每段的材質名稱＝材質 key
      const map = new Map();
      pglb.children.forEach((nd) => { const m = new Map(); nd.traverse((o) => { if (!o.isMesh) return; const k = o.material.name || 'vc'; if (!m.has(k)) m.set(k, []); m.get(k).push(o.geometry); }); if (m.size) map.set(nd.name, m); });
      if (map.size) { PROPD.map = map; PROPD.v++; detail.props = true; setProps([...props.values()].map((P) => P.data)); }
    }
    finalizeRoom(ROOMS[mainId], detailNode(glb, 'main')); if (veil) veil.done();
    readyDone = true;
    // 其他區域：有主包廂的精緻版才去拿調查區域的（背景下載；還沒到就先用程式建的）
    const others = Object.values(ROOMS).filter((r) => !r.main);
    if (others.length) {
      const fin = (rg) => {
        if (disposed) return; const used = {};
        others.forEach((r) => {
          if (!r.B) return; const v = roomVariant(r);
          let node = used[v] ? used[v].clone() : detailNode(rg, v);
          if (node && used[v]) node.userData.mysMats = used[v].userData.mysMats;
          if (node && !used[v]) used[v] = node;
          finalizeRoom(r, node);
        });
      };
      if (detail.glb) detailLoad(thId + '-rooms', {}).then(fin); else fin(null);
    }
    try { await stage.warm(); } catch (e) { warn(e); }
    if (disposed) return false; setView(view, true); cam.snap(); try { onReady(); } catch (e) { warn(e); } return true;
  })();
  const ctl = {
    stage, ready, theme: thId, kind: 'booth', get detail() { return detail; },
    get area() { return curArea; }, get view() { return view; }, get phase() { return phase; }, get mood() { return mood; }, get horror() { return { level: HZ.level, jump: HZ.jump }; },
    setProps(list) { if (!disposed) setProps(list); return ctl; },
    highlight(id) { hl = id == null ? null : String(id); if (hl && !props.has(hl)) warn('highlight：沒有這個道具 ' + hl); return ctl; },
    goArea(id) { return disposed ? Promise.resolve(false) : goArea(id); },
    speak(seatId, on) {
      const s = seatById(seatId); if (!s) { warn('speak：找不到座位 ' + seatId); return ctl; }
      s.speaking = !!on; s.fig.setSpeak(!!on); if (on) snd.tone(520, 0.08, { gain: 0.02 });
      const sp = seats.filter((q) => q.speaking), last = sp[sp.length - 1];
      seats.forEach((q) => { if (q.speaking || !last) q.fig.look(null); else q.fig.look(last.fig.headWorld()); });
      return ctl;
    },
    setPhase(name) { if (!disposed) setPhase(name); return ctl; },
    fx(name, o) { return disposed ? Promise.resolve(false) : fx(name, o); },
    setView(v) { if (!disposed) setView(v); return ctl; },
    setHorror(h) { if (!disposed) setHorror(h); return ctl; },
    layout() {
      const r = stage.canvas.getBoundingClientRect();
      return { width: r.width, height: r.height, seats: seats.map((s) => { const p = s.fig.headWorld().add(V3(0, 0.35, 0)), q = stage.toScreen(p); return { id: s.id, x: q.x, y: q.y, visible: !!q.visible && curArea === mainId }; }) };
    },
    _debug: {
      props, seats, ROOMS, HZ, FXS, cam, SL, pickables, CUT, HB, BAKED, get glb() { return detail; },
      get hl() { return hl; },
      // 道具在頁面上的位置（clientX/Y），測試用
      propPoint(id) { const P = props.get(String(id)); if (!P) return null; P.g.updateMatrixWorld(true); const p = P.hit.getWorldPosition(V3()), s = stage.toScreen(p), rc = stage.canvas.getBoundingClientRect(); return { x: rc.left + s.x, y: rc.top + s.y, visible: !!s.visible }; },
      scareNow() { HZ.next = stage.time; }
    },
    dispose() {
      if (disposed) return; disposed = true;
      if (veil) veil.done();
      seats.forEach((s) => { if (s.fig.cancelVRM) s.fig.cancelVRM(); });
      props.forEach((P) => removeProp(P));
      HB.dispose(); snd.dispose(); stage.dispose();
    }
  };
  return ctl;
}

/* ═══════════════════════════════════════════ 匯出 ═══════════════════════════════════════════ */
const MYS3D = {
  version: '1.0.0',
  get supported() { return !!W3D.supported; },
  zones: ZONES.map((z) => ({ id: z.id, name: z.name, en: z.en })),
  themes: THEME_LIST,
  phases: Object.keys(PHASES).filter((k) => k !== 'default'),
  moods: Object.keys(MOODS).filter((k) => k !== 'normal'),
  fxList: ['memory', 'loop', 'reveal', 'shift', 'meta', 'ending', 'clear'],
  propKinds: PROP_KINDS.slice(),
  hall, booth, W3D
};
window.MYS3D = MYS3D;
try { window.dispatchEvent(new Event('mys3d:ready')); } catch (e) { /* 略過 */ }
export default MYS3D;
