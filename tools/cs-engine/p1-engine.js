#!/usr/bin/env node
/* 組件引擎補丁 1：擴充組件家族（ext）、桌面層（desk／back）、新材質、新遮罩、韓文詞庫、新尺寸。
   引擎在 os/Home.dc.html 與 os/Components.dc.html 各有一份完全相同的拷貝，這支腳本同時改兩份。
   已經套過會直接跳過（看 csxMerge 在不在）。 */
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), FILES = ['os/Home.dc.html', 'os/Components.dc.html'];
function patch(file) {
  const fp = path.join(ROOT, file); let s = fs.readFileSync(fp, 'utf8');
  if (s.includes('csxMerge()')) { console.log('skip (already patched):', file); return; }
  const rep = (from, to, n) => {
    const parts = s.split(from);
    if (parts.length - 1 !== (n || 1)) throw new Error(file + ': expected ' + (n || 1) + ' match(es), got ' + (parts.length - 1) + ' for: ' + from.slice(0, 90));
    s = parts.join(to);
  };
  // --- 常數 ---
  rep("CSCAT = [['all', '全部'], ['time', '時間資訊'], ['char', '角色社交'], ['media', '音樂療癒'], ['life', '手帳生活'], ['rpg', '新霓市'], ['deco', '裝飾'], ['box', '容器'], ['mine', '我的預設']];",
      "CSCAT = [['all', '全部'], ['time', '時間資訊'], ['char', '角色社交'], ['media', '音樂療癒'], ['eco', '生態療癒'], ['life', '手帳生活'], ['rpg', '新霓市'], ['deco', '裝飾'], ['box', '容器'], ['mine', '我的預設']];");
  rep("  // 尺寸：S 170×170、M 350×170、L 350×350、T 170×350\n  CSZ = { S: [170, 170], M: [350, 170], L: [350, 350], T: [170, 350] };",
      "  // 尺寸（桌面是 4 欄的格子，一格 80、間距 10）：S 2×2、W 3×2、M 4×2、T 2×4、L 4×4、X 4×6、F 全螢幕\n  CSZ = { S: [170, 170], W: [260, 170], M: [350, 170], L: [350, 350], T: [170, 350], X: [350, 530], F: [390, 844] };");
  rep("['jelly', '果凍', 0], ['pearl', '珍珠母貝', 1], ['pixel', '電子像素', 0]];", "['jelly', '果凍', 0], ['pearl', '珍珠母貝', 1], ['ceramic', '陶瓷', 1], ['velvet', '絲絨', 1], ['pixel', '電子像素', 0]];");
  rep("pearl: '柔和珠光、細膩反射', pixel:", "pearl: '柔和珠光、細膩反射', ceramic: '溫潤釉面、柔和高光', velvet: '深色絨面、細密絨毛', pixel:");
  rep("CSMASK = [['none', '無'], ['circle', '圓形'], ['round', '圓角'], ['heart', '愛心'], ['star', '星形'], ['arch', '拱門']];",
      "CSMASK = [['none', '無'], ['circle', '圓形'], ['round', '圓角'], ['heart', '愛心'], ['star', '星形'], ['arch', '拱門'], ['hex', '六角'], ['diamond', '菱形'], ['cloud', '雲朵'], ['flower', '花朵'], ['ticket', '票券'], ['blob', '卵石']];");
  rep("['whisper', '低語'], ['neon', '霓虹'] ] };", "['whisper', '低語'], ['neon', '霓虹'] ], ko: [['안녕하세요', '你好'], ['감사합니다', '謝謝'], ['하늘', '天空'], ['별', '星星'], ['꿈', '夢想'], ['비', '雨'], ['바다', '大海'], ['봄', '春天']] };");
  rep("deck: [['ja', '日文'], ['en', '英文'], ['mine', '自訂']]", "deck: [['ja', '日文'], ['en', '英文'], ['ko', '韓文'], ['mine', '自訂']]");
  rep("if (out.deck !== undefined && ['ja', 'en', 'mine'].indexOf(out.deck) < 0)", "if (out.deck !== undefined && ['ja', 'en', 'ko', 'mine'].indexOf(out.deck) < 0)");
  rep("txt: ['bg', 'main', 'deco'], box: ['bg', 'ctrl'] };", "txt: ['bg', 'main', 'deco'], box: ['bg', 'ctrl'], ext: ['bg', 'main'] };");
  // --- 擴充組件登記（csx-*.js 用 CSX.reg 登記的組件併進註冊中心，類型 id 是 x_鍵） ---
  rep("  // ================= Component Studio 引擎 · 核心（Studio 與主畫面共用；所有成員以 cs 開頭） =================\n",
      "  // 擴充組件（os/csx-*.js 用 CSX.reg 登記；內容由那邊畫進 .csx 節點）：併進註冊中心，類型 id 是「x_鍵」、家族 ext\n" +
      "  _csx = this.csxMerge();\n" +
      "  csxMerge() {\n" +
      "    const X = window.CSX; if (!X || !X.defs) return 0; let n = 0;\n" +
      "    X.order.forEach((k) => { const d = X.defs[k], id = 'x_' + k; if (!d || this.CST[id]) return;\n" +
      "      this.CST[id] = [String(d.name || k).slice(0, 12), this.CSCAT.some((c) => c[0] === d.cat) ? d.cat : 'deco', 'ext', k, this.CSZ[d.size] ? d.size : 'S', String(d.desc || '').slice(0, 40), [], JSON.parse(JSON.stringify(d.cfg || {}))];\n" +
      "      if (Array.isArray(d.fields) && d.fields.length) this.CSFIELD[id] = d.fields;\n" +
      "      if (d.opts) Object.keys(d.opts).forEach((o) => { if (!this.CSOPT[o]) this.CSOPT[o] = d.opts[o]; });\n" +
      "      n++; });\n" +
      "    return n;\n" +
      "  }\n" +
      "  csxDef(type) { const T = this.CST[type], X = window.CSX; return T && T[2] === 'ext' && X ? X.defs[T[3]] || null : null; }\n" +
      "  csxBind() { const X = window.CSX; if (!X) return; X.host = { set: (id, p) => this.csCfgSet(id, p), toast: (t) => this.csToast(t), music: { now: () => this.csMusicNow(), toggle: () => this.csAuToggle(), next: (d) => this.csAuNext(d < 0 ? -1 : 1) } }; if (X.rescan) X.rescan(); }\n" +
      "  // ================= Component Studio 引擎 · 核心（Studio 與主畫面共用；所有成員以 cs 開頭） =================\n");
  // --- 預設 ---
  rep("csDefMat(type) { const f = this.csFam(type); return f", "csDefMat(type) { const f = this.csFam(type); if (f === 'ext') { const d = this.csxDef(type); return d && this.CSMAT.some((m) => m[0] === d.mat) ? d.mat : 'liquid'; } return f");
  rep("csDefRad(type, w, h) { const f = this.csFam(type); if (f === 'dk'", "csDefRad(type, w, h) { const f = this.csFam(type); if (f === 'ext' && this.csDefMat(type) === 'none') return 0; if (f === 'dk'");
  rep("gid: '', parent: '', float: false, expand: false, variants: [], vi: 0,", "gid: '', parent: '', float: false, expand: false, back: false, variants: [], vi: 0,");
  rep("it.float = !!r.float; it.expand = !!r.expand;", "it.float = !!r.float; it.expand = !!r.expand; it.back = !!r.back;");
  rep("    const out = JSON.parse(JSON.stringify(def)); if (!c || typeof c !== 'object') return out;\n    Object.keys(def).forEach((k) => {",
      "    if (this.csFam(type) === 'ext') { const X = window.CSX; return X && X.cleanCfg ? X.cleanCfg(c, def) : JSON.parse(JSON.stringify(def)); }\n    const out = JSON.parse(JSON.stringify(def)); if (!c || typeof c !== 'object') return out;\n    Object.keys(def).forEach((k) => {");
  // --- 畫板：desk＝疊在主畫面第幾頁（-1＝不是桌面層） ---
  rep("return { id: this.csId(b.id) || this.csUid('b'), v: 1, name: this.csStr(b.name, 20) || '我的畫板',", "return { id: this.csId(b.id) || this.csUid('b'), v: 1, desk: Number.isInteger(b.desk) && b.desk >= 0 && b.desk <= 4 ? b.desk : -1, name: this.csStr(b.name, 20) || '我的畫板',");
  rep("d.boards = (Array.isArray(o.boards) ? o.boards : []).slice(0, 12).map(", "d.boards = (Array.isArray(o.boards) ? o.boards : []).slice(0, 17).map(");
  rep("d.home = (Array.isArray(o.home) ? o.home : []).filter((x) => typeof x === 'string' && d.boards.some((b) => b.id === x)).slice(0, 2);",
      "{ const dk = {}; d.boards = d.boards.filter((b) => { if (b.desk < 0) return true; if (dk[b.desk]) return false; dk[b.desk] = 1; return true; }); const free = d.boards.filter((b) => b.desk < 0).slice(0, 12); d.boards = d.boards.filter((b) => b.desk >= 0 || free.indexOf(b) >= 0); }\n" +
      "    d.home = (Array.isArray(o.home) ? o.home : []).filter((x) => typeof x === 'string' && d.boards.some((b) => b.id === x && b.desk < 0)).slice(0, 2);");
  // --- 畫面資料 ---
  rep("isDk: false, isTxt: false, isBox: false,\n", "isDk: false, isTxt: false, isBox: false, isExt: false,\n      e: { k: '', id: '', st: 'demo', cfg: '{}', v: '', c: '', ink: '' },\n");
  rep("    if (m === 'paper' || m === 'pearl') return '#3A3048';", "    if (m === 'paper' || m === 'pearl' || m === 'ceramic') return '#3A3048';");
  rep("    if (m === 'metal' || m === 'pixel') return '#EEF2FF';", "    if (m === 'metal' || m === 'pixel' || m === 'velvet') return '#F6EEF8';");
  rep("arch: '<path d=\"M0 100V48A50 48 0 0 1 100 48v52z\"/>' };",
      "arch: '<path d=\"M0 100V48A50 48 0 0 1 100 48v52z\"/>', hex: '<path d=\"M25 3h50l25 47-25 47H25L0 50z\"/>', diamond: '<path d=\"M50 0l50 50-50 50L0 50z\"/>',\n" +
      "      cloud: '<path d=\"M27 90a25 25 0 0 1-6-49 31 31 0 0 1 59-9 29 29 0 0 1-4 58z\"/>', flower: '<circle cx=\"50\" cy=\"22\" r=\"22\"/><circle cx=\"77\" cy=\"42\" r=\"22\"/><circle cx=\"67\" cy=\"74\" r=\"22\"/><circle cx=\"33\" cy=\"74\" r=\"22\"/><circle cx=\"23\" cy=\"42\" r=\"22\"/><circle cx=\"50\" cy=\"52\" r=\"26\"/>',\n" +
      "      ticket: '<path d=\"M0 8a8 8 0 0 1 8-8h84a8 8 0 0 1 8 8v30a12 12 0 0 0 0 24v30a8 8 0 0 1-8 8H8a8 8 0 0 1-8-8V62a12 12 0 0 0 0-24z\"/>', blob: '<path d=\"M52 2c22 1 42 14 46 36 4 24-8 50-30 58-24 8-52-2-62-24C-4 50 4 22 22 10 31 4 41 1 52 2z\"/>' };");
  rep("  // ---------- 時鐘 ----------\n",
      "  // ---------- 擴充組件：只交出設定，內容由 csx-core.js 畫 ----------\n" +
      "  csF_ext(it, v, o) {\n" +
      "    const T = this.CST[it.type], st = o.demo || o.still || o.blk ? 'demo' : o.live ? 'live' : 'edit', cfg = JSON.stringify(it.cfg || {});\n" +
      "    v.isExt = true; v.e = { k: T[3], id: it.id, st, cfg, v: this.csHash(cfg) + '.' + v.w + 'x' + v.h + '.' + v.c + '.' + v.ink + '.' + st, c: v.c, ink: v.ink };\n" +
      "  }\n" +
      "  // ---------- 時鐘 ----------\n");
  // --- 模板：每一份組件模板都加上擴充組件的空節點 ---
  const TPL = /^([ \t]*)<!-- 粒子／掃描等動畫覆蓋層 -->$/gm; let n = 0;
  s = s.replace(TPL, (m, ind) => { n++; return ind + '<!-- ===== 擴充組件（內容由 csx-*.js 畫進來） ===== -->\n' + ind + '<sc-if value="{{it.isExt}}" hint-placeholder-val="{{false}}"><div class="csx" data-csx="{{it.e.k}}" data-id="{{it.e.id}}" data-st="{{it.e.st}}" data-v="{{it.e.v}}" data-c="{{it.e.c}}" data-ink="{{it.e.ink}}" data-cfg="{{it.e.cfg}}" style="opacity: {{it.ly.main}}"></div></sc-if>\n' + m; });
  if (n !== (file.includes('Home') ? 1 : 5)) throw new Error(file + ': template copies = ' + n);
  // --- 樣式：新材質 ---
  rep(".m-jelly .csbg::after{left:10%;right:55%;top:9%;bottom:auto;height:16%;background:rgba(255,255,255,.55);border-radius:999px;filter:blur(1px)}\n",
      ".m-jelly .csbg::after{left:10%;right:55%;top:9%;bottom:auto;height:16%;background:rgba(255,255,255,.55);border-radius:999px;filter:blur(1px)}\n" +
      ".m-ceramic .csbg{background:radial-gradient(120% 90% at 26% 10%,#FFFFFF,rgba(255,255,255,0) 48%),linear-gradient(165deg,color-mix(in srgb,var(--cl) 34%,#FFFFFF),color-mix(in srgb,var(--c) 26%,#F5F2EC) 58%,color-mix(in srgb,var(--c) 44%,#E4DED6));box-shadow:var(--shd),inset 0 -14px 24px rgba(120,100,90,.2),inset 0 2px 0 rgba(255,255,255,.95),inset 0 0 0 1px rgba(255,255,255,.6)}\n" +
      ".m-ceramic .csbg::after{left:8%;right:46%;top:7%;bottom:auto;height:20%;background:linear-gradient(180deg,rgba(255,255,255,.9),rgba(255,255,255,0));border-radius:999px;filter:blur(2.5px);transform:rotate(-7deg)}\n" +
      ".m-velvet .csbg{background:radial-gradient(140% 110% at 28% 0%,var(--c1),rgba(0,0,0,0) 56%),linear-gradient(170deg,var(--cd),color-mix(in srgb,var(--cd) 62%,#000) 82%);box-shadow:var(--shd),inset 0 0 28px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.14)}\n" +
      ".m-velvet .csbg::before{background:repeating-linear-gradient(98deg,rgba(255,255,255,.055) 0 1px,rgba(255,255,255,0) 1px 3px),repeating-linear-gradient(8deg,rgba(0,0,0,.1) 0 1px,rgba(0,0,0,0) 1px 4px),radial-gradient(90% 60% at 72% 100%,var(--c2),rgba(0,0,0,0) 70%)}\n" +
      ".m-velvet .csbg::after{box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),inset 0 -1px 0 rgba(0,0,0,.4)}\n");
  // --- 載入擴充組件的程式 ---
  rep('<script src="lib/dc-runtime.js"></script>', '<script src="csx-core.js"></script>\n<script src="csx-time.js"></script>\n<script src="csx-life.js"></script>\n<script src="csx-char.js"></script>\n<script src="lib/dc-runtime.js"></script>');
  fs.writeFileSync(fp, s);
  console.log('patched:', file);
}
FILES.forEach(patch);
