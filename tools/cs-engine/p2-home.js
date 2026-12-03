#!/usr/bin/env node
/* 組件引擎補丁 2（只改 os/Home.dc.html）：桌面層——組件工作室的組件直接放在主畫面的頁面上（和 App 圖示同一頁）。
   · 「新增」面板多一區「組件」，點一下就放到目前這一頁（自動找空位）
   · 編輯模式（長按桌面）：拖曳移動、右下角縮放、左下角旋轉、右上角開「尺寸與圖層」
   · 三個圖層：背景層（在時鐘與小組件後面）、桌面層（在圖示後面）、懸浮（在圖示前面，平常也能拖）
   已經套過會跳過（看 csDeskAdd 在不在）。 */
const fs = require('fs'), path = require('path');
const fp = path.resolve(__dirname, '../../os/Home.dc.html'); let s = fs.readFileSync(fp, 'utf8');
if (s.includes('csDeskAdd(')) { console.log('skip (already patched)'); process.exit(0); }
const rep = (from, to, n) => { const parts = s.split(from); if (parts.length - 1 !== (n || 1)) throw new Error('expected ' + (n || 1) + ' match(es), got ' + (parts.length - 1) + ' for: ' + from.slice(0, 100)); s = parts.join(to); };

// ---------- 模板 ----------
rep('<div class="cspg" style="left: {{cpg.x}}px">', '<div class="cspg {{cpg.cls}}" style="left: {{cpg.x}}px">');
// 懸浮層：把組件模板再用一次（放在圖示後面的 DOM、所以畫在圖示上面）
const A = '<sc-for list="{{cpg.its}}" as="it" hint-placeholder-count="0">', B = '\n        <sc-if value="{{cpg.expOn}}"';
const iA = s.indexOf(A), iB = s.indexOf(B); if (iA < 0 || iB < iA) throw new Error('item template not found');
const ITEM = s.slice(iA, iB);
const EB = '    <div data-nog="1" style="position: absolute; left: 14px; right: 14px; top: 8px; height: 44px; display: flex; align-items: center; gap: 8px; opacity: {{eb.op}};';
rep(EB,
  '    <div class="csfr" style="transform: translateX({{stripX}}px); transition: {{stripTr}}">\n' +
  '      <sc-for list="{{csFr}}" as="cpg" hint-placeholder-count="0"><div class="cspg {{cpg.cls}}" style="left: {{cpg.x}}px">\n        ' + ITEM + '\n' +
  '        <sc-if value="{{cpg.expOn}}" hint-placeholder-val="{{false}}"><i class="csexpbk" sc-camel-on-click="{{cpg.expClose}}"></i></sc-if>\n' +
  '      </div></sc-for>\n' +
  '    </div>\n' +
  '    <sc-if value="{{dk.selOn}}" hint-placeholder-val="{{false}}"><div class="dksl" style="left: {{dk.sx}}px; top: {{dk.sy}}px; width: {{dk.sw}}px; height: {{dk.sh}}px; transform: rotate({{dk.sr}}deg)">\n' +
  '      <button class="dkb dkrm" data-nog="1" sc-camel-on-click="{{dk.rm}}" aria-label="從桌面移除「{{dk.n}}」"><span></span></button>\n' +
  '      <button class="dkb dkgr" data-nog="1" sc-camel-on-click="{{dk.open}}" aria-label="尺寸與圖層"><svg sc-camel-view-box="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M14 4.5v5M6 14.5v5"></path></svg></button>\n' +
  '      <i class="dkb dkrt" data-nog="1" role="button" sc-camel-on-pointer-down="{{dk.rtPd}}" aria-label="旋轉"><svg sc-camel-view-box="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5"></path></svg></i>\n' +
  '      <i class="dkb dkrz" data-nog="1" role="button" sc-camel-on-pointer-down="{{dk.rzPd}}" aria-label="縮放"><svg sc-camel-view-box="0 0 24 24" aria-hidden="true"><path d="M8 20h12V8M20 20L5 5M5 11V5h6"></path></svg></i>\n' +
  '    </div></sc-if>\n' + EB);
rep('    <div class="kick" style="font-size: 10px; margin: 16px 2px 10px">小組件 · 選尺寸就會放到主畫面</div>',
  '    <div class="kick" style="font-size: 10px; margin: 16px 2px 10px">組件 · 點一下放到這一頁，可以自由拖曳、縮放、疊放</div>\n' +
  '    <div class="dkcat ns"><sc-for list="{{dkl.cats}}" as="q" hint-placeholder-count="6"><button aria-pressed="{{q.on}}" sc-camel-on-click="{{q.go}}">{{q.n}}</button></sc-for></div>\n' +
  '    <div class="dklib"><sc-for list="{{dkl.items}}" as="q" hint-placeholder-count="6"><button sc-camel-on-click="{{q.go}}" aria-label="把{{q.n}}放到桌面"><b>{{q.n}}</b><small>{{q.d}}</small><em>{{q.sz}}</em></button></sc-for></div>\n' +
  '    <a class="dkstu" href="Components.dc.html">打開組件工作室：材質、動畫、事件、整頁畫板 ›</a>\n' +
  '    <div class="kick" style="font-size: 10px; margin: 22px 2px 10px">小組件 · 選尺寸就會放到主畫面（會把圖示往下推）</div>');
rep('  <sc-if value="{{wpp.on}}" hint-placeholder-val="{{false}}">',
  '  <sc-if value="{{dk.shOn}}" hint-placeholder-val="{{false}}"><div class="gls wsh dksh ns" role="dialog" aria-label="編輯桌面組件">\n' +
  '    <div class="wgrab"></div>\n' +
  '    <div class="wshh"><div style="flex: 1; min-width: 0"><b>{{dk.n}}</b><span>{{dk.d}}</span></div><button class="pbtn wdone" sc-camel-on-click="{{dk.close}}">完成</button></div>\n' +
  '    <div class="klab">尺寸</div><div class="wchips"><sc-for list="{{dk.sizes}}" as="q" hint-placeholder-count="7"><button aria-pressed="{{q.on}}" sc-camel-on-click="{{q.go}}">{{q.n}}</button></sc-for></div>\n' +
  '    <div class="klab">圖層</div><div class="seg"><sc-for list="{{dk.lays}}" as="q" hint-placeholder-count="3"><button aria-pressed="{{q.on}}" sc-camel-on-click="{{q.go}}">{{q.n}}</button></sc-for></div><div class="dkhint">{{dk.layT}}</div>\n' +
  '    <div class="klab">排列</div><div class="wmv"><button class="gbtn" sc-camel-on-click="{{dk.front}}">移到最上</button><button class="gbtn" sc-camel-on-click="{{dk.rot0}}">{{dk.rotT}}</button><button class="gbtn" disabled="{{dk.noPrev}}" sc-camel-on-click="{{dk.prev}}">上一頁</button><button class="gbtn" disabled="{{dk.noNext}}" sc-camel-on-click="{{dk.next}}">下一頁</button></div>\n' +
  '    <div class="wmv" style="grid-template-columns: repeat(2, 1fr); margin-top: 8px"><button class="gbtn" sc-camel-on-click="{{dk.dup}}">再放一個</button><button class="gbtn" sc-camel-on-click="{{dk.studio}}">外觀、動畫、事件…</button></div>\n' +
  '    <button class="wdel" sc-camel-on-click="{{dk.rm}}">從桌面移除</button>\n' +
  '  </div></sc-if>\n\n' +
  '  <sc-if value="{{wpp.on}}" hint-placeholder-val="{{false}}">');

// ---------- 樣式 ----------
rep('.cspg .csi.pt0{pointer-events:none}\n',
  '.cspg .csi.pt0{pointer-events:none}\n' +
  '/* 桌面層：組件直接放在有 App 圖示的那幾頁 */\n' +
  '.cspg.desk{pointer-events:none}\n' +
  '.cspg.desk .cspgbg,.cspg.desk .cspge{display:none}\n' +
  '.cspg.desk .csi{pointer-events:auto}\n' +
  '.cspg.desk .csi.pt0{pointer-events:none}\n' +
  '.cspg.desk .csexpbk{pointer-events:auto}\n' +
  '.cspg.desk .csi.dked{pointer-events:auto;cursor:grab}\n' +
  '.cspg.desk .csi.dked .csa{pointer-events:none}\n' +
  ".cspg.desk .csi.dked::after{content:'';position:absolute;inset:-4px;border-radius:18px;border:1.5px dashed rgba(255,255,255,.42);pointer-events:none}\n" +
  '.cspg.desk .csi.dksel::after{border:2px solid #C4B5FD;box-shadow:0 0 0 4px rgba(196,181,253,.22)}\n' +
  '.cspg.desk .csi.dkdrag{transition:opacity .3s!important}\n' +
  '.csfr{position:absolute;left:0;top:0;width:390px;height:680px;pointer-events:none;z-index:6}\n' +
  '.dksl{position:absolute;z-index:8;pointer-events:none}\n' +
  '.dkb{position:absolute;width:34px;height:34px;border-radius:17px;display:flex;align-items:center;justify-content:center;pointer-events:auto;touch-action:none;background:rgba(40,48,86,.95);color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.3),0 6px 14px rgba(0,0,0,.45)}\n' +
  '.dkb svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}\n' +
  '.dkrm{left:-15px;top:-15px}.dkrm span{width:12px;height:2.5px;border-radius:2px;background:#fff}\n' +
  '.dkgr{right:-15px;top:-15px}.dkrt{left:-15px;bottom:-15px;cursor:grab}\n' +
  '.dkrz{right:-15px;bottom:-15px;cursor:nwse-resize;background:linear-gradient(110deg,#6FB4FF,#9D8CFF);color:#06102A}\n' +
  '.dksh{max-height:400px;z-index:72}\n' +
  '.dkhint{margin:8px 2px 0;font-size:12px;line-height:17px;color:#9AA9CF}\n' +
  '.dkcat{display:flex;gap:7px;overflow-x:auto;padding:2px 0 10px}\n' +
  '.dkcat button{flex:none;height:32px;padding:0 13px;border-radius:16px;font-size:13px;font-weight:700;color:#C8D6F5;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,215,255,.14)}\n' +
  '.dkcat button[aria-pressed="true"]{background:linear-gradient(110deg,rgba(111,180,255,.4),rgba(157,140,255,.4));color:#fff;box-shadow:inset 0 0 0 1px rgba(170,200,255,.6)}\n' +
  '.dklib{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n' +
  '.dklib button{position:relative;display:flex;flex-direction:column;gap:3px;min-height:62px;padding:10px 12px;border-radius:16px;text-align:left;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,215,255,.1)}\n' +
  '.dklib b{font-size:14px;font-weight:800;padding-right:38px}.dklib small{font-size:11px;line-height:15px;color:#9AA9CF}\n' +
  '.dklib em{position:absolute;right:10px;top:11px;font-style:normal;font-size:10.5px;font-weight:800;color:#8FB8FF}\n' +
  '.dkstu{display:block;margin:12px 2px 0;font-size:13px;font-weight:700;color:#A9C4FF}\n');

// ---------- 邏輯 ----------
rep("csPg: this.csHomeVals(), csGoHref:", "csPg: this.csDeskVals(false).concat(this.csHomeVals()), csFr: this.csDeskVals(true), dk: this.csDeskUI(), dkl: this.csDeskLib(), csGoHref:");
rep("lift: this.liftVals(),", "lift: this.csDeskLift(this.liftVals()),");
rep("  hpm = (e) => {\n    this.csLiveMove(e);", "  hpm = (e) => {\n    if (this.csDeskMove(e)) return;\n    this.csLiveMove(e);");
rep("  hpu = (e) => {\n    this.csLiveUp(e);", "  hpu = (e) => {\n    if (this.csDeskUp(e)) return;\n    this.csLiveUp(e);");
rep("if (g.wid) this.setState({ wed: g.wid }); else this.setState({ edit: false });", "if (g.wid) this.setState({ wed: g.wid }); else if (this.state.dkSel) this.setState({ dkSel: null, dkSheet: false }); else this.setState({ edit: false });");
rep("doneEdit: () => this.setState({ edit: false, libOn: false, wed: null })", "doneEdit: () => this.setState({ edit: false, libOn: false, wed: null, dkSel: null, dkSheet: false })");
rep("const keep = L.pages.map((pg, i) => i === 0 || pg.length > 0 || wl.some((w) => w.p === i)), map = {};\n    let n = 0; keep.forEach((k, i) => { if (k) map[i] = n++; });",
    "const keep = L.pages.map((pg, i) => i === 0 || pg.length > 0 || wl.some((w) => w.p === i) || this.csDeskHas(i)), map = {};\n    let n = 0; keep.forEach((k, i) => { if (k) map[i] = n++; });\n    this.csDeskRemap(map, L.pages.length);");
rep("    this._csLoadAt = Date.now(); this._csK = 0;\n    this._csT = setInterval(() => {", "    this._csLoadAt = Date.now(); this._csK = 0;\n    this.csxBind(); this.csDeskFix();\n    this._csT = setInterval(() => {");
rep("if (this._csK % 3 === 0 && !this._csSv && this.csSync()) setTimeout(() => { const mx", "if (this._csK % 3 === 0 && !this._csSv && this.csSync()) setTimeout(() => { this.csDeskFix(); const mx");
rep("      const b = this.csHomeBoard();\n      if (b) this.csTick(b, true);", "      const b = this.csHomeBoard() || this.csDeskOf(this.state.page);\n      if (b) this.csTick(b, true);");
rep("  csHostEdit(id) { const b = this.csFindBoard(id); this.csOpenStudio(b ? b.id : '', ''); }",
    "  csHostEdit(id) { const b = this.csFindBoard(id); if (b && b.desk >= 0) { this.setState({ edit: true, dkSel: id, dkSheet: false }); return; } this.csOpenStudio(b ? b.id : '', ''); }");
rep("  csCurBoard() { return this.csHomeBoard(); }", "  csCurBoard() { return this.csHomeBoard() || this.csDeskOf(this.state.page); }");
rep("      return { x: (n0 + i) * 390, bg: this.csBgCss(b), its:", "      return { cls: '', x: (n0 + i) * 390, bg: this.csBgCss(b), its:");

const DESK = String.raw`
  // ================= 桌面層：組件工作室的組件直接放在主畫面的頁面上（和 App 圖示同一頁） =================
  // 每一頁最多一個「桌面畫板」（board.desk＝第幾頁）。組件有三個圖層：back 背景層、一般（桌面層）、float 懸浮。
  CS_DKSZ = [['S', '2×2'], ['W', '3×2'], ['M', '4×2'], ['T', '2×4'], ['L', '4×4'], ['X', '4×6'], ['F', '全螢幕']];
  csDeskBoards() { const d = (this.state && this.state.csD) || {}; return (d.boards || []).filter((b) => b.desk >= 0); }
  csDeskOf(p) { return this.csDeskBoards().find((b) => b.desk === p) || null; }
  csDeskHas(p) { const b = this.csDeskOf(p); return !!(b && b.items.length); }
  csDeskFind(id) { return this.csDeskBoards().find((b) => b.items.some((x) => x.id === id)) || null; }
  csDeskItem(id) { const b = this.csDeskFind(id); return b ? b.items.find((x) => x.id === id) || null : null; }
  csDeskName(p) { return '桌面 · 第 ' + (p + 1) + ' 頁'; }
  // 存檔裡的桌面畫板指到還不存在的頁面時，把頁面補出來（例如在組件工作室按了「放到桌面」）
  csDeskFix() {
    const s = this.state, mx = this.csDeskBoards().filter((b) => b.items.length).reduce((m, b) => Math.max(m, b.desk), -1);
    if (mx < s.L.pages.length || mx > 4) return;
    const L = { pages: s.L.pages.concat(Array.from({ length: mx + 1 - s.L.pages.length }, () => [])), dock: s.L.dock };
    this.setState({ L }); this.saveLay(L);
  }
  // 主畫面收掉空白頁時，後面的頁碼會往前補：桌面畫板跟著改（以畫板 id 指定新頁碼，重複呼叫也不會多移）
  csDeskRemap(map, n) {
    const ch = this.csDeskBoards().filter((b) => b.desk < n && map[b.desk] !== b.desk).map((b) => [b.id, map[b.desk] === undefined ? -1 : map[b.desk]]);
    if (!ch.length) return;
    this.setState((st) => ({ csD: Object.assign({}, st.csD, { boards: st.csD.boards.map((b) => { const c = ch.find((q) => q[0] === b.id); return c && c[1] >= 0 ? Object.assign({}, b, { desk: c[1], name: this.csDeskName(c[1]) }) : b; }).filter((b) => { const c = ch.find((q) => q[0] === b.id); return !(c && c[1] < 0 && !b.items.length); }) }) }));
    this.csSaveSoon();
  }
  // 這一頁已經被占掉的地方（時鐘、小組件、圖示、其他桌面組件）
  csDeskRects(p) {
    const s = this.state, R = [], n0 = s.L.pages.length;
    if (p === 0) R.push([0, 40, 390, 126]);
    const rows = p < n0 ? this.wRows(p) : 0; if (rows) R.push([0, this.wTop(p), 390, rows * 178]);
    const apps = p < n0 ? s.L.pages[p].length : 0, top = p < n0 ? this.gridTop(p) : 64;
    for (let i = 0; i < apps; i++) R.push([20 + (i % 4) * 87.5, top + Math.floor(i / 4) * 100, 88, 92]);
    const b = this.csDeskOf(p); if (b) b.items.forEach((x) => { if (!x.back && !x.parent) R.push([x.layout.x, x.layout.y, x.layout.width, x.layout.height]); });
    return R;
  }
  // 找空位：先找目前這一頁，再找其他頁，都沒有就開新的一頁；真的放不下才疊在目前這一頁中間
  csDeskSpot(p0, w, h) {
    const n0 = this.state.L.pages.length, order = [p0].concat(Array.from({ length: n0 }, (v, i) => i).filter((i) => i !== p0));
    if (n0 < 5) order.push(n0);
    const xs = w >= 350 ? [Math.round((390 - w) / 2)] : [20, 110, 200, 290].filter((x) => x + w <= 370).concat([370 - w]);
    for (const p of order) {
      const R = this.csDeskRects(p);
      for (let y = 60; y + h <= 676; y += 10) for (const x of xs) {
        if (!R.some((r) => x < r[0] + r[2] + 6 && x + w + 6 > r[0] && y < r[1] + r[3] + 6 && y + h + 6 > r[1])) return { p, x, y, over: false };
      }
    }
    return { p: p0, x: Math.round((390 - w) / 2), y: Math.max(60, Math.round((676 - h) / 2)), over: true };
  }
  csDeskAdd(type) {
    const s = this.state, T = this.CST[type]; if (!T) return;
    const sz = this.CSZ[T[4]] || [170, 170], full = sz[0] >= 390 && sz[1] >= 844, p0 = Math.min(s.page, s.L.pages.length - 1);
    const sp = full ? { p: p0, x: 0, y: 0, over: false } : this.csDeskSpot(p0, sz[0], sz[1]);
    const cur = this.csDeskOf(sp.p);
    if (cur && cur.items.length >= 40) { this.flash('這一頁的組件太多了，先移除一些吧'); return; }
    const z = cur ? cur.items.reduce((m, x) => Math.max(m, x.layout.zIndex), 0) + 1 : 1;
    const it = this.csNew(type, { x: sp.x, y: sp.y, z }); if (!it) return;
    if (full) it.back = true;
    const nb = cur ? Object.assign({}, cur, { items: cur.items.concat([it]), updated: Date.now() }) : this.csNormBoard({ id: this.csUid('b'), name: this.csDeskName(sp.p), desk: sp.p, items: [it] }, 'local');
    if (!nb) return;
    const L = sp.p >= s.L.pages.length ? { pages: s.L.pages.concat([[]]), dock: s.L.dock } : s.L;
    this.setState((st) => ({ csD: Object.assign({}, st.csD, { boards: cur ? st.csD.boards.map((b) => (b.id === cur.id ? nb : b)) : st.csD.boards.concat([nb]) }), L, page: sp.p, libOn: false, edit: true, dkSel: it.id, dkSheet: false, wed: null }));
    this.csSaveSoon(); if (L !== s.L) this.saveLay(L);
    this.flash(sp.over ? '這一頁滿了，先疊在上面：拖曳可以移開' : '已把「' + T[0] + '」放到第 ' + (sp.p + 1) + ' 頁：拖曳移動、拉右下角縮放');
  }
  csDeskVals(front) {
    const s = this.state, n0 = s.L.pages.length, now = s.csNow || Date.now(), g = s.dkG, ed = !!s.edit;
    return this.csDeskBoards().filter((b) => b.desk < n0).map((b) => {
      const p = b.desk, near = Math.abs(s.page - p) <= 1, drag = {}, xcls = {}, back = {}, ids = {};
      b.items.forEach((x) => { if (!x.parent && !!x.float === front) ids[x.id] = 1; });
      const items = b.items.filter((x) => (x.parent ? ids[x.parent] : ids[x.id]));
      if (!items.length) return null;
      const add = (id, c) => { xcls[id] = (xcls[id] ? xcls[id] + ' ' : '') + c; };
      items.forEach((x) => {
        const L = x.layout;
        if (!ed && s.csExp === x.id) { const eh = L.height > L.width ? 560 : 350; drag[x.id] = { x: 20, y: Math.round((844 - eh) / 2), w: 350, h: eh, r: 0 }; add(x.id, 'expd'); }
        else if (g && g.id === x.id) drag[x.id] = { x: g.x, y: g.y, w: g.w, h: g.h, r: g.r };
        else if (s.csFl && s.csFl.id === x.id) drag[x.id] = { x: s.csFl.x, y: s.csFl.y, w: L.width, h: L.height, r: L.rotation };
        if (ed) add(x.id, 'dked' + (s.dkSel === x.id ? ' dksel' : '') + (g && g.id === x.id ? ' dkdrag' : ''));
        else if (this.CS_EVK.every((k) => x.events[k].do === 'none') && !x.float && !x.expand && (this.csFam(x.type) === 'dk' || this.csFam(x.type) === 'txt' || x.type === 'png')) add(x.id, 'pt0');
        if (x.back) back[x.id] = 1;
      });
      const skin = Object.assign({}, b, { bg: s.wall && s.wall.light ? 'dawn' : 'night', bgImg: '' });
      const its = near ? this.csBoardVM(Object.assign({}, b, { items }), { host: (front ? 'F' : 'D') + p, board: skin, now, live: !ed, drag, xcls, pd: this.csDeskPd }) : [];
      its.forEach((v) => { if (back[v.id]) v.z -= 100000; });
      return { cls: 'desk', x: p * 390, bg: 'none', its, n: b.name, expOn: !ed && items.some((x) => x.id === s.csExp), expClose: () => this.setState({ csExp: '' }), edit: this._csN || (() => {}) };
    }).filter(Boolean);
  }
  csDeskLib() {
    const s = this.state; if (!s.libOn) return { cats: [], items: [] };
    const cat = s.dkCat || 'char', SZN = {}; this.CS_DKSZ.forEach((q) => { SZN[q[0]] = q[1]; });
    return { cats: this.CSCAT.filter((c) => ['all', 'mine', 'box'].indexOf(c[0]) < 0).map((c) => ({ n: c[1], on: String(cat === c[0]), go: () => this.setState({ dkCat: c[0] }) })),
      items: Object.keys(this.CST).filter((k) => this.CST[k][1] === cat).map((k) => { const T = this.CST[k]; return { n: T[0], d: T[5], sz: SZN[T[4]] || '', go: () => this.csDeskAdd(k) }; }) };
  }
  csDeskUI() {
    const s = this.state, N = this._csN || (this._csN = () => {}), it = s.edit && s.dkSel ? this.csDeskItem(s.dkSel) : null, b = it ? this.csDeskFind(it.id) : null;
    if (!it || !b || it.parent) return { selOn: false, shOn: false, sx: 0, sy: 0, sw: 0, sh: 0, sr: 0, n: '', d: '', sizes: [], lays: [], layT: '', rotT: '', noPrev: true, noNext: true, rm: N, open: N, close: N, rtPd: N, rzPd: N, front: N, rot0: N, prev: N, next: N, dup: N, studio: N };
    const g = s.dkG && s.dkG.id === it.id ? s.dkG : null, L = it.layout, x = g ? g.x : L.x, y = g ? g.y : L.y, w = g ? g.w : L.width, h = g ? g.h : L.height, r = g ? g.r : L.rotation, n0 = s.L.pages.length, id = it.id;
    const lay = it.back ? 'back' : it.float ? 'float' : 'mid';
    const LT = { back: '在時鐘、小組件與圖示的後面，像桌布的一部分。', mid: '和小組件同一層，App 圖示會蓋在它上面。', float: '浮在圖示上面；不在編輯模式也能直接拖著走。' };
    return { selOn: true, shOn: !!s.dkSheet, sx: (b.desk - s.page) * 390 + (s.sw || 0) + x, sy: y, sw: w, sh: h, sr: r, n: it.name,
      d: Math.round(w) + ' × ' + Math.round(h) + (r ? ' · ' + r + '°' : '') + ' · 第 ' + (b.desk + 1) + ' 頁',
      sizes: this.CS_DKSZ.map((q) => ({ n: q[1], on: String(L.width === this.CSZ[q[0]][0] && L.height === this.CSZ[q[0]][1]), go: () => this.csDeskSize(id, q[0]) })),
      lays: [['back', '背景層'], ['mid', '桌面層'], ['float', '懸浮']].map((q) => ({ n: q[1], on: String(lay === q[0]), go: () => this.csPatch(id, (v) => { v.back = q[0] === 'back'; v.float = q[0] === 'float'; }) })),
      layT: LT[lay], rotT: r ? '轉正（' + r + '°）' : '沒有旋轉', noPrev: b.desk <= 0, noNext: b.desk >= 4 || (b.desk + 1 >= n0 && n0 >= 5),
      rm: () => this.csDeskRm(id), open: () => this.setState({ dkSheet: !s.dkSheet, wed: null, libOn: false }), close: () => this.setState({ dkSheet: false }),
      rtPd: (e) => this.csDeskHandle(e, 'rot'), rzPd: (e) => this.csDeskHandle(e, 'size'),
      front: () => this.csPatch(id, (v) => { v.layout.zIndex = Math.min(999, b.items.reduce((m, q) => Math.max(m, q.layout.zIndex), 0) + 1); }),
      rot0: () => this.csPatch(id, (v) => { v.layout.rotation = 0; }), prev: () => this.csDeskPage(id, -1), next: () => this.csDeskPage(id, 1), dup: () => this.csDeskDup(id), studio: () => this.csOpenStudio(b.id, '') };
  }
  csDeskLift(base) {
    const s = this.state; if (!s.edit || !s.dkSheet || !s.dkSel) return base;
    const it = this.csDeskItem(s.dkSel); if (!it) return base;
    return Math.min(base || 0, -Math.max(0, Math.min(380, it.layout.y + it.layout.height + 24 - 444)));
  }
  // ---------- 編輯模式的手勢：拖曳移動、縮放、旋轉 ----------
  csDeskPd = (e, id) => {
    if (!this.state.edit) { this.csHomePd(e, id); return; }
    const b = this.csDeskFind(id); let it = b && b.items.find((x) => x.id === id); if (!it) return;
    if (it.parent) it = b.items.find((x) => x.id === it.parent) || it;
    this._csOwn = Date.now(); this.csDeskGrab(e, it, 'move');
  };
  csDeskHandle(e, mode) { const it = this.csDeskItem(this.state.dkSel); if (!it) return; this._csOwn = Date.now(); this.csDeskGrab(e, it, mode); }
  csDeskGrab(e, it, mode) {
    const p = this.loc(e), L = it.layout, b = this.csDeskFind(it.id), s = this.state;
    this._dk = { id: it.id, pid: e.pointerId, mode, px: p.x, py: p.y, x: L.x, y: L.y, w: L.width, h: L.height, r: L.rotation, mv: false, cx: ((b ? b.desk : s.page) - s.page) * 390 + L.x + L.width / 2, cy: L.y + L.height / 2 };
    this.capture(e.pointerId); clearTimeout(this.lpT);
    if (s.dkSel !== it.id) this.setState({ dkSel: it.id });
  }
  csDeskSnap(v, pts, tol) { for (let i = 0; i < pts.length; i++) if (Math.abs(v - pts[i]) <= tol) return pts[i]; return v; }
  csDeskMove(e) {
    const g = this._dk; if (!g || e.pointerId !== g.pid) return false;
    const p = this.loc(e), dx = p.x - g.px, dy = p.y - g.py;
    if (!g.mv && Math.hypot(dx, dy) < 6) return true;
    g.mv = true;
    let x = g.x, y = g.y, w = g.w, h = g.h, r = g.r;
    if (g.mode === 'move') {
      x = Math.round(Math.max(-w * 0.6, Math.min(390 - w * 0.4, g.x + dx))); y = Math.round(Math.max(-h * 0.5, Math.min(844 - h * 0.5, g.y + dy)));
      x = this.csDeskSnap(x, [0, 20, 110, 200, 290, 370 - w, 390 - w, Math.round((390 - w) / 2)], 6); y = this.csDeskSnap(y, [0, 64, 844 - h], 5);
    } else if (g.mode === 'size') {
      const a = -g.r * Math.PI / 180, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      w = this.csDeskSnap(Math.round(Math.max(48, Math.min(390, g.w + lx))), [80, 170, 260, 350, 390], 7);
      h = this.csDeskSnap(Math.round(Math.max(40, Math.min(844, g.h + ly))), [80, 170, 260, 350, 530, 844], 7);
    } else {
      const a0 = Math.atan2(g.py - g.cy, g.px - g.cx), a1 = Math.atan2(p.y - g.cy, p.x - g.cx);
      r = Math.round(g.r + (a1 - a0) * 180 / Math.PI); r = ((r + 540) % 360) - 180;
      r = this.csDeskSnap(r, [-180, -135, -90, -45, 0, 45, 90, 135, 180], 4);
    }
    this.setState({ dkG: { id: g.id, x, y, w, h, r } });
    return true;
  }
  csDeskUp(e) {
    const g = this._dk; if (!g || (e && e.pointerId !== g.pid)) return false;
    this._dk = null;
    const d = this.state.dkG;
    if (g.mv && d && d.id === g.id) this.csPatch(g.id, (v) => { Object.assign(v.layout, { x: d.x, y: d.y, width: d.w, height: d.h, rotation: d.r }); });
    if (d) this.setState({ dkG: null });
    return true;
  }
  csDeskSize(id, k) {
    const S = this.CSZ[k]; if (!S) return;
    this.csPatch(id, (v) => {
      const L = v.layout, cx = L.x + L.width / 2, cy = L.y + L.height / 2; L.width = S[0]; L.height = S[1];
      if (k === 'F') { L.x = 0; L.y = 0; L.rotation = 0; v.back = true; v.float = false; }
      else { L.x = Math.round(Math.max(0, Math.min(390 - S[0], cx - S[0] / 2))); L.y = Math.round(Math.max(0, Math.min(676 - Math.min(S[1], 616), cy - S[1] / 2))); }
    });
    if (k === 'F') this.flash('全螢幕的組件先放到背景層，圖示和小組件會疊在上面');
  }
  // 整理：拿掉空的桌面畫板、收掉空白頁
  csDeskTidy() {
    setTimeout(() => {
      const L = this.trim(this.state.L);
      if (L.pages.length !== this.state.L.pages.length) { this.setState({ L, page: Math.min(this.state.page, L.pages.length - 1) }); this.saveLay(L); }
    }, 30);
  }
  csDeskRm(id) {
    const b = this.csDeskFind(id); if (!b) return; const it = b.items.find((x) => x.id === id);
    const items = b.items.filter((x) => x.id !== id && x.parent !== id);
    this.setState((st) => ({ csD: Object.assign({}, st.csD, { boards: items.length ? st.csD.boards.map((x) => (x.id === b.id ? Object.assign({}, b, { items, rules: (b.rules || []).filter((r) => r.target !== id), updated: Date.now() }) : x)) : st.csD.boards.filter((x) => x.id !== b.id) }), dkSel: null, dkSheet: false, dkG: null }));
    this.csSaveSoon(); this.csDeskTidy();
    if (it) this.flash('已從桌面移除「' + it.name + '」');
  }
  csDeskDup(id) {
    const b = this.csDeskFind(id), it = b && b.items.find((x) => x.id === id); if (!it) return;
    if (this.csFam(it.type) === 'box') { this.flash('容器請到組件工作室複製'); return; }
    if (b.items.length >= 40) { this.flash('這一頁的組件太多了'); return; }
    const c = JSON.parse(JSON.stringify(it)); c.id = this.csUid('i');
    c.layout.x = Math.min(390 - 40, it.layout.x + 18); c.layout.y = Math.min(676 - 40, it.layout.y + 18); c.layout.zIndex = Math.min(999, b.items.reduce((m, x) => Math.max(m, x.layout.zIndex), 0) + 1);
    this.csCommit(Object.assign({}, b, { items: b.items.concat([c]) }));
    this.setState({ dkSel: c.id });
  }
  csDeskPage(id, dir) {
    const s = this.state, b = this.csDeskFind(id); if (!b) return;
    const np = b.desk + dir, n0 = s.L.pages.length, it = b.items.find((x) => x.id === id);
    if (!it || it.parent || np < 0 || np > 4 || (np >= n0 && n0 >= 5)) return;
    const move = b.items.filter((x) => x.id === id || x.parent === id), rest = b.items.filter((x) => move.indexOf(x) < 0), tgt = this.csDeskOf(np);
    if (tgt && tgt.items.length + move.length > 40) { this.flash('第 ' + (np + 1) + ' 頁放不下了'); return; }
    const z = tgt ? Math.min(999, tgt.items.reduce((m, x) => Math.max(m, x.layout.zIndex), 0) + 1) : 1;
    const mv = move.map((x) => (x.id === id ? Object.assign({}, x, { layout: Object.assign({}, x.layout, { zIndex: z }) }) : x));
    const nt = tgt ? Object.assign({}, tgt, { items: tgt.items.concat(mv), updated: Date.now() }) : this.csNormBoard({ id: this.csUid('b'), name: this.csDeskName(np), desk: np, items: mv }, 'local');
    if (!nt) return;
    const L = np >= n0 ? { pages: s.L.pages.concat([[]]), dock: s.L.dock } : s.L;
    this.setState((st) => {
      let boards = st.csD.boards.map((x) => (x.id === b.id ? Object.assign({}, b, { items: rest, rules: (b.rules || []).filter((r) => r.target !== id), updated: Date.now() }) : tgt && x.id === tgt.id ? nt : x));
      if (!tgt) boards = boards.concat([nt]);
      return { csD: Object.assign({}, st.csD, { boards: boards.filter((x) => !(x.desk >= 0 && !x.items.length)) }), L, page: np, dkG: null };
    });
    this.csSaveSoon(); if (L !== s.L) this.saveLay(L); this.csDeskTidy();
    this.flash('移到第 ' + (np + 1) + ' 頁');
  }
}
</script>`;
// 接在 Component 類別的最後（csHomeVals 之後）
const TAIL = "        expOn: !!xcls[s.csExp], expClose: () => this.setState({ csExp: '' }), edit: () => this.csPut('warmth.cs.open', b.id) };\n    });\n  }\n}\n</script>";
rep(TAIL, TAIL.replace(/\n}\n<\/script>$/, '') + DESK);
fs.writeFileSync(fp, s);
console.log('patched os/Home.dc.html');
