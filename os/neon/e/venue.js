/* 新霓市・可以走進去的場所（場所引擎）
   讀 window.NEON_PACKS（os/neon/e/p-*.js 與加開房間 p-*-b.js），畫出像素室內、讓角色走動、點物件做事、結算時間金錢數值物品、存在 life.vs。
   也管：一間接一間的房間、NPC 的作息／熟悉度／送禮、打工資歷與加成、手機的通訊錄與履歷。
   和 NeonEntry.html 只透過 window.NNC 溝通。規格見 docs/neon-city/entry-venues.md */
(() => {
  'use strict';
  const SPR = window.NEON_SPR, MINI = window.NEON_MINI;
  const N = () => window.NNC;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const money = v => 'N¥ ' + Math.round(v).toLocaleString('en-US');
  const H = 270, WALL_Y = 214, BASE = 228, FOOT = 258, NFOOT = 250;
  const VIEW = { w: 76, h: 130, T: { s: 0.5, cx: 64, cy: 128, ox: 38, oy: 65 } }, VFOOT = 128;
  const STAT = { energy: '體力', hunger: '飽足', mood: '心情', hygiene: '清潔' };
  const SKILL = { music: '音樂', dance: '舞蹈', act: '演技', cook: '料理', art: '美術', photo: '攝影', code: '程式', biz: '商業', read: '學識', garden: '園藝', craft: '手作', work: '工作', style: '時尚', sport: '運動' };
  const DCODE = { center: 'CENTER', alley: 'OLD ALLEY', academy: 'ACADEMY', harbor: 'HARBOR', green: 'GREENBELT', seawall: 'SEAWALL' };
  const ITEMS = { snack: { n: '零食', eat: { hunger: 12 } }, ingredient: { n: '食材' }, ticket: { n: '咖啡館招待券' }, drink: { n: '飲料', eat: { mood: 4, hunger: 3 } } };

  const DOORW = 64;                                    // 有下一個房間時，右邊多留給門的寬度
  const RANKS = [[0, '新人', 1], [4, '熟手', 1.15], [10, '資深', 1.3], [20, '王牌', 1.5]];     // [做滿幾次, 稱呼, 收入倍率]
  const FRL = [[0, '陌生'], [1, '點頭之交'], [3, '認識'], [6, '熟人'], [10, '朋友']];             // [熟悉度, 稱呼]
  const DNAME = { center: '中央區', alley: '舊巷區', academy: '學院區', harbor: '星港娛樂區', green: '綠帶住宅區', seawall: '海堤區' };
  const FOOD = /咖啡|餐|食堂|麵|茶|小吃|夜市|甜|烘焙|酒|飯|飲|市場|超商|便利|吐司/;

  /* ---------- 資料 ---------- */
  const BY = {}, NPCS = {};
  let built = false;
  function prep(r) {
    r.w = clamp(r.w || 640, 480, 1000); r.theme = r.theme || {}; r.objs = r.objs || []; r.npc = r.npc || [];
    for (const o of r.objs) { const sz = SPR.size(o.k); o.wall = SPR.wall(o.k); o.w = o.w || sz[0]; o.h = o.h || sz[1]; if (o.wall && o.y == null) o.y = sz[2]; }
    return r;
  }
  function build() {
    if (built) return; built = true; const packs = (window.NEON_PACKS || []).filter(p => p && p.did);
    for (const p of packs) {
      Object.assign(ITEMS, p.items || {});
      const arr = BY[p.did] || (BY[p.did] = []);
      for (const v of p.venues || []) { v.did = p.did; v.theme = v.theme || {}; v.objs = v.objs || []; v.npc = v.npc || [];
        const main = prep({ id: 'main', n: v.n, desc: v.desc, w: v.w, theme: v.theme, sign: v.sign, npc: v.npc, objs: v.objs }); v.w = main.w; v.rooms = [main]; arr.push(v); }
    }
    for (const p of packs) for (const vid of Object.keys(p.rooms || {})) {
      const v = (BY[p.did] || []).find(x => x.id === vid); if (!v) continue;
      for (const r of p.rooms[vid] || []) { if (!r || !r.id || v.rooms.length >= 4 || v.rooms.some(q => q.id === r.id)) continue; r.theme = Object.assign({ c: v.theme.c }, r.theme); v.rooms.push(prep(r)); }
    }
    for (const did of Object.keys(BY)) for (const v of BY[did]) {
      v.all = [].concat(...v.rooms.map(r => r.objs));
      v.rooms.forEach((r, i) => { r.i = i; r.cw = r.w + (i < v.rooms.length - 1 ? DOORW : 0); for (const p of r.npc) if (!NPCS[p.n]) NPCS[p.n] = { p, v, ri: i }; });
    }
    const nn = N(); if (nn && nn.item) for (const k of Object.keys(ITEMS)) nn.item(k, ITEMS[k].n);
  }
  const L = () => N().life();
  const VS = () => { const l = L(); if (!l.vs || typeof l.vs !== 'object') l.vs = {}; const s = l.vs; for (const k of ['o', 'a', 'b', 'f', 'v', 'fr', 'ft', 'fee', 'gt', 'job', 'met']) if (!s[k] || typeof s[k] !== 'object') s[k] = {}; return s; };
  const okey = (v, o) => v.did + '/' + v.id + '/' + o.id;
  function ost(v, o) { const s = VS().o, k = okey(v, o); return s[k] || (s[k] = { s: 0, d: 0, u: 0 }); }
  function dailyUsed(v, o, i) { const a = VS().a[okey(v, o) + '/' + i]; return a && a[0] === L().day ? a[1] : 0; }
  const hour = () => L().min / 60;
  function inR(r, hr) { if (!r) return true; let a = r[0], b = r[1]; if (a >= 24) { a -= 24; b -= 24; } if (a === 0 && b >= 24) return true; return a <= b ? (hr >= a && hr < Math.min(24, b)) || (b > 24 && hr < b - 24) : (hr >= a || hr < b); }
  const within = r => inR(r, hour());
  const isOpen = v => within(v.open || [0, 24]);
  const hh = x => { x = ((x % 24) + 24) % 24; return (x | 0) + ':' + (x % 1 ? '30' : '00'); };
  const itemName = k => { build(); return ITEMS[k] ? ITEMS[k].n : k; };
  const hashS = s => { let x = 2166136261; for (const ch of String(s)) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; return x; };

  /* ---------- NPC：作息、熟悉度 ---------- */
  function shiftOf(e) { const h = e.p.hours || e.v.open; return !h || (h[0] === 0 && h[1] >= 24) ? (e.p.hours ? null : [6, 22]) : h; }       // null＝全天都在
  function plan(e) {
    if (e.plan) return e.plan; const x = hashS(e.p.n), sh = shiftOf(e), others = (BY[e.v.did] || []).filter(q => q !== e.v), pl = e.plan = { lunch: null, hang: null };
    if (!sh || e.p.stay) return pl;
    const len = sh[1] - sh[0], food = others.filter(q => FOOD.test(q.n + (q.sub || '')) && !q.fee), free = others.filter(q => !q.fee);
    if (len >= 7) { const t = Math.floor(sh[0] + len / 2), ok = food.filter(q => inR(q.open, (t % 24) + 0.01) && inR(q.open, (t % 24) + 0.99)); if (ok.length) pl.lunch = { v: ok[x % ok.length], h: [t, t + 1] }; }
    const end = sh[1] % 24; if (end >= 13 && end <= 22) { const ok = free.filter(q => inR(q.open, end + 0.01) && inR(q.open, (end + 1.5) % 24)); if (ok.length) pl.hang = { v: ok[(x >>> 5) % ok.length], h: [end, end + 2] }; }
    return pl;
  }
  function whereIs(e, hr) {
    const pl = plan(e), sh = shiftOf(e);
    if (pl.lunch && inR(pl.lunch.h, hr) && inR(pl.lunch.v.open, hr)) return { v: pl.lunch.v, ri: 0, kind: 'lunch' };
    if (!sh || inR(sh, hr)) return inR(e.v.open, hr) ? { v: e.v, ri: e.ri, kind: 'work' } : null;
    if (pl.hang && inR(pl.hang.h, hr) && inR(pl.hang.v.open, hr)) return { v: pl.hang.v, ri: 0, kind: 'hang' };
    return null;
  }
  const KIND = { work: '平常都在這裡', lunch: '來吃午餐', hang: '下班後來逛逛' };
  const VLINE = { lunch: ['午休時間，來這裡吃點東西。', '只有一個小時，吃飽就要回去了。', '這附近我最常來這家。'], hang: ['下班了，過來晃一晃再回家。', '工作的事明天再說，現在是我的時間。', '你也常來這裡嗎？'] };
  const HERE = new Map();
  function npcHere(v, ri) {
    const key = v.did + '/' + v.id + '/' + ri + '@' + Math.floor(L().min / 30) + '/' + L().day; if (HERE.has(key)) return HERE.get(key);
    if (HERE.size > 600) HERE.clear();
    const hr = Math.floor(L().min / 30) / 2 + 0.01, r = v.rooms[ri], out = [];
    for (const name of Object.keys(NPCS)) { const e = NPCS[name], w = whereIs(e, hr); if (!w || w.v !== v || w.ri !== ri) continue;
      out.push({ p: e.p, e, kind: w.kind, x: w.kind === 'work' ? e.p.x : 120 + hashS(name + v.id) % Math.max(60, r.w - 230) }); }
    out.sort((a, b) => (a.kind === 'work' ? 0 : 1) - (b.kind === 'work' ? 0 : 1));
    for (let i = 0; i < out.length; i++) for (let k = 0; k < 6; k++) { const hit = out.slice(0, i).find(q => Math.abs(q.x - out[i].x) < 44); if (!hit) break; out[i].x = clamp(hit.x + 48, 90, r.w - 60); if (out[i].x === r.w - 60) out[i].x = hit.x - 48; }
    HERE.set(key, out); return out;
  }
  const frLv = fr => { let k = 0; FRL.forEach((q, i) => { if (fr >= q[0]) k = i; }); return k; };
  const regular = v => v.rooms.some(r => r.npc.some(p => (VS().fr[p.n] || 0) >= 6));
  const costOf = (v, a) => (a.cost ? (regular(v) ? Math.max(1, Math.round(a.cost * 0.9)) : a.cost) : 0);
  function addFr(q, d) {
    const vs = VS(), p = q.p, a = vs.fr[p.n] || 0, b = a + d, la = frLv(a), lb = frLv(b), out = [['熟悉度 +' + d, 'good']]; vs.fr[p.n] = b; vs.met[p.n] = 1;
    if (lb > la) { const short = p.n.split('・')[0], home = NPCS[p.n] ? NPCS[p.n].v : null; out.push(['成為「' + FRL[lb][1] + '」', 'item']); N().log('和' + short + '成為' + FRL[lb][1]);
      if (lb === 3 && home) { N().msg(short, '以後來' + home.n + '，都算你熟客價（九折）。'); out.push([home.n + ' 九折', 'item']); }
      if (lb === 4) { const l = L(); l.inv.drink = (l.inv.drink || 0) + 2; N().msg(short, '放了兩瓶飲料給你，朋友之間不用客氣。'); out.push(['得到 飲料×2', 'item']); } }
    return out;
  }
  function schedText(e) {
    const sh = shiftOf(e), pl = plan(e), parts = [];
    parts.push(sh ? hh(sh[0]) + '～' + hh(sh[1]) + ' 在' + e.v.n + (e.ri ? '的' + e.v.rooms[e.ri].n : '') : '整天都在' + e.v.n);
    if (pl.lunch) parts.push(hh(pl.lunch.h[0]) + ' 左右去' + pl.lunch.v.n + '吃飯'); if (pl.hang) parts.push('下班後常去' + pl.hang.v.n);
    return parts.join('，') + '。';
  }
  function nowText(e) { const w = whereIs(e, hour()); return w ? DNAME[w.v.did] + '・' + w.v.n + (w.kind === 'work' ? '' : '（' + KIND[w.kind] + '）') : '休息中（不在外面）'; }

  /* ---------- NPC：依身分配穿著 ---------- */
  const CL = { white: '#FFFFFF', cream: '#F2E6C9', grey: '#8C8C99', slate: '#5A5A68', ink: '#33384D', black: '#26222F', dkbrown: '#5A3B2A', brown: '#8A5A3C', khaki: '#B9825B', sand: '#D9B45A', red: '#B8283C', pink: '#FF8FB8', rose: '#FFD9E3', orange: '#F28A3C', olive: '#6E7F5A', moss: '#4A5240', green: '#3FA66B', mint: '#BFEDE0', sky: '#9BE3EE', blue: '#4C8FE8', navy: '#2F3E73', violet: '#7A5FE8', lilac: '#C9A9F2' };
  function roleSpec(name) {
    const x = hashS(name), pk = (arr, s) => arr[(x >>> (s || 0)) % arr.length], t = name, tail = name.indexOf('・') >= 0 ? name.slice(name.indexOf('・') + 1) : name;
    const fem = /奶奶|阿嬤|嬸|姨|姊|姐|婆|媽|妹|小姐|娘|學姊|女/.test(t);
    const male = !fem && (/伯|爺|阿公|叔|哥|先生|大叔|弟|爸|師傅|船長|主廚|教練|保全|漁夫|守燈|導$|導・/.test(t) || /^阿|^老(?!師|闆)/.test(t) || x % 4 === 0);
    const elder = /奶奶|爺爺|阿嬤|阿公|伯(?:$|・)|婆|老爺|老漁夫|守燈人|老先生|老太太/.test(t);
    const sp = { male, elder, vivid: false, wear: {} }, W = sp.wear;
    const set = (o) => Object.assign(W, o);
    if (/機器人/.test(t)) { sp.vivid = true; sp.robot = true; set({ top: 'tech', topC: CL.sky, bottom: 'slacks', bottomC: CL.ink, shoes: 'techboot', glasses: 'visor' }); return sp; }
    if (elder) {
      const cd = pk([CL.lilac, CL.khaki, CL.olive, CL.slate, CL.rose], 3);
      if (male) set({ top: pk(['tangtop', 'shirt', 'linen'], 5), topC: pk([CL.cream, CL.white, CL.grey], 7), outer: /漁夫|守燈/.test(t) ? 'none' : 'cardigan', outerC: cd, bottom: pk(['cord', 'slacks', 'linenpants'], 9), bottomC: pk([CL.dkbrown, CL.slate, CL.moss], 11), shoes: pk(['loafer', 'slipper', 'oxford'], 13), glasses: x % 3 ? pk(['half', 'square'], 15) : 'none', hat: /漁夫|守燈|船/.test(t) ? 'beanie' : x % 5 === 0 ? 'newsboy' : 'none', hatC: CL.slate });
      else set({ top: pk(['tangtop', 'blouse', 'linen'], 5), topC: pk([CL.cream, CL.rose, CL.mint], 7), outer: 'cardigan', outerC: cd, bottom: 'long', bottomC: pk([CL.dkbrown, CL.slate, CL.moss, CL.navy], 11), shoes: pk(['slipper', 'loafer', 'flat'], 13), glasses: x % 3 ? 'round' : 'none', neck: /攤|菜|店|闆/.test(t) ? 'scarf' : 'none', neckC: CL.red });
      if (/漁夫|守燈/.test(t)) set({ top: 'knit', topC: CL.navy });
      return sp;
    }
    const lower = () => (male ? { bottom: 'slacks', bottomC: pk([CL.ink, CL.black, CL.slate], 9), shoes: 'loafer' } : { bottom: pk(['pencil', 'slacks', 'aline'], 9), bottomC: pk([CL.ink, CL.black, CL.navy], 11), shoes: pk(['loafer', 'lowHeel', 'flat'], 13) });
    if (/國小|小朋友|孩/.test(t)) set({ top: 'stripetee', topC: pk([CL.sky, CL.sand, CL.pink], 3), bottom: 'shorts', bottomC: CL.navy, shoes: 'sneaker', hat: 'cap', hatC: CL.sand, bag: 'backpack' });
    else if (/護理|醫|獸醫/.test(t)) set({ top: 'tee', topC: CL.mint, outer: 'lab', outerC: CL.white, bottom: 'slacks', bottomC: CL.white, shoes: 'sneaker', neck: 'lanyard' });
    else if (/研究員|實驗|博士/.test(t)) set(Object.assign({ top: 'turtle', topC: pk([CL.ink, CL.navy, CL.slate], 3), outer: 'lab', outerC: CL.white, glasses: pk(['square', 'round', 'rimless'], 5), neck: 'lanyard' }, lower()));
    else if (/站務|保全|警|郵務|船長|售票|驗票/.test(t)) set(Object.assign({ top: 'shirt', topC: /郵務/.test(t) ? CL.mint : CL.sky, neck: 'tie', neckC: CL.navy, hat: 'cap', hatC: /郵務/.test(t) ? CL.green : CL.navy }, lower(), { bottomC: CL.navy }, /船長/.test(t) ? { outer: 'blazer', outerC: CL.navy, hatC: CL.white } : {}));
    else if (/救生/.test(t)) set({ top: 'tee', topC: CL.red, bottom: 'shorts', bottomC: CL.sand, shoes: 'sandal', hat: 'cap', hatC: CL.red, neck: 'lanyard' });
    else if (/教練|體能|太極|舞蹈老師|舞蹈/.test(t)) set({ top: 'raglan', topC: pk([CL.white, CL.grey, CL.sky], 3), topC2: pk([CL.red, CL.navy, CL.green], 5), bottom: 'track', bottomC: pk([CL.black, CL.navy, CL.ink], 7), shoes: 'runner', neck: /教練/.test(t) ? 'lanyard' : 'none' });
    else if (/主廚|廚|麵包|烘焙|棉花糖|食堂|滷|料理|攤主|小吃/.test(t)) set({ top: 'workshirt', topC: CL.white, bottom: 'slacks', bottomC: /主廚/.test(t) ? CL.black : CL.slate, shoes: 'workBoot', neck: 'scarf', neckC: pk([CL.red, CL.orange, CL.navy], 3), hat: /主廚|麵包|烘焙/.test(t) ? 'newsboy' : 'none', hatC: CL.white });
    else if (/咖啡師|服務生|茶館|女僕|吧檯|調/.test(t)) { if (male) set({ top: 'shirt', topC: CL.white, neck: 'tie', neckC: CL.black, bottom: 'slacks', bottomC: CL.black, shoes: 'loafer', waist: 'sash', waistC: CL.dkbrown }); else set({ dress: 'cafe', shoes: 'mary', socks: 'crew' }); }
    else if (/經理|主管|專員|櫃員|同事|規劃師|助理|經紀人|房產|人資|策展|總監|監督|顧問|前台|櫃檯|接待|講師(?!.*通識)|投資/.test(t)) set(Object.assign({ top: male ? 'shirt' : 'blouse', topC: pk([CL.white, CL.cream, CL.sky], 3), outer: 'blazer', outerC: pk([CL.navy, CL.ink, CL.slate, CL.dkbrown], 5), neck: male ? 'tie' : x % 2 ? 'ribbon' : 'none', neckC: pk([CL.red, CL.navy, CL.violet], 7) }, lower(), /策展|總監/.test(t) ? { top: 'turtle', topC: CL.black, neck: 'none' } : {}));
    else if (/老師|講師|助教|館員|管理員|導師|訓練師/.test(t)) set(Object.assign({ top: male ? 'shirt' : 'blouse', topC: pk([CL.white, CL.cream], 3), outer: 'cardigan', outerC: pk([CL.navy, CL.olive, CL.khaki, CL.lilac], 5), glasses: x % 2 ? pk(['round', 'oval', 'square'], 7) : 'none', neck: /館員|管理員/.test(t) ? 'lanyard' : 'none' }, male ? { bottom: 'cord', bottomC: CL.dkbrown, shoes: 'loafer' } : { bottom: 'long', bottomC: pk([CL.ink, CL.dkbrown, CL.moss], 9), shoes: 'flat' }));
    else if (/學姊|學長|社長|練習生|學徒|同學|學生/.test(t)) set({ top: /練習生/.test(t) ? 'raglan' : 'schoolshirt', bottom: /練習生/.test(t) ? 'track' : male ? 'slacks' : 'pleat', bottomC: CL.navy, shoes: /練習生/.test(t) ? 'runner' : 'loafer', socks: 'crew', neck: /練習生/.test(t) ? 'none' : 'ribbon', neckC: CL.red, bag: x % 2 ? 'backpack' : 'none' });
    else if (/園長|花藝|溫室|園藝|農|志工/.test(t)) set({ top: 'linen', topC: pk([CL.cream, CL.mint, CL.white], 3), bottom: 'overall', bottomC: pk([CL.olive, CL.moss, CL.navy], 5), shoes: 'rainBoot', hat: /志工/.test(t) ? 'none' : 'bucket', hatC: CL.khaki, neck: /志工/.test(t) ? 'lanyard' : 'none' });
    else if (/漁|碼頭|船|港工|搬運/.test(t)) set({ top: 'knit', topC: CL.navy, bottom: 'cargo', bottomC: CL.moss, shoes: 'rainBoot', hat: 'beanie', hatC: CL.orange });
    else if (/師傅|理髮|美甲|組裝|印刷|修|技術|錄音/.test(t)) set({ top: 'workshirt', topC: pk([CL.navy, CL.slate, CL.olive, CL.dkbrown], 3), bottom: pk(['cargo', 'jeans'], 5), bottomC: pk([CL.ink, CL.navy, CL.black], 7), shoes: 'workBoot', neck: /美甲|理髮/.test(t) ? 'none' : 'lanyard', glasses: x % 3 === 0 ? 'square' : 'none' });
    else if (/藝人|設計師|攝影|美術|企劃|編劇|導演|導$|直播|DJ|音樂|策|畫|店主|古著|唱片/.test(t)) { sp.vivid = x % 2 === 0; set({ top: pk(['stripetee', 'turtle', 'tee', 'halfzip'], 3), topC: pk([CL.black, CL.cream, CL.violet, CL.red], 5), outer: pk(['denim', 'bomber', 'none', 'safari'], 7), bottom: pk(male ? ['jeans', 'cargo', 'wide'] : ['wide', 'jeans', 'pleat', 'cargoskirt'], 9), bottomC: pk([CL.ink, CL.black, CL.navy, CL.khaki], 11), shoes: pk(['boot', 'hightop', 'sneaker'], 13), hat: /美術|設計|導|畫/.test(t) ? 'beret' : x % 4 === 1 ? 'beanie' : 'none', hatC: pk([CL.black, CL.red, CL.navy], 15) }); }
    else if (/店長|店員|老闆|攤|導購|服務台|解說|導覽|廣播|引導|主人.*店/.test(t)) set(Object.assign({ top: 'workshirt', topC: pk([CL.green, CL.blue, CL.orange, CL.red, CL.violet, CL.navy], 3), neck: 'lanyard' }, lower(), /攤|老闆/.test(t) ? { bottom: 'jeans', bottomC: CL.navy, shoes: 'sneaker' } : {}));
    else set({ top: pk(['hoodie', 'tee', 'knit', 'stripetee', 'halfzip'], 3), topC: pk([CL.cream, CL.sky, CL.pink, CL.olive, CL.grey, CL.sand, CL.lilac], 5), bottom: pk(male ? ['jeans', 'cargo', 'slacks'] : ['jeans', 'wide', 'pleat', 'aline'], 9), bottomC: pk([CL.navy, CL.ink, CL.khaki, CL.slate], 11), shoes: pk(['sneaker', 'runner', 'hightop'], 13), bag: x % 3 === 0 ? 'cross' : 'none' });
    return sp;
  }
  const LOOKC = new Map(), NPCC = new Map();
  function npcLook(p) {
    if (LOOKC.has(p.n)) return LOOKC.get(p.n);
    const n = N(), sp = Object.assign(roleSpec(p.n), p.look || {}); let a = null;
    const r0 = Math.random; let s = hashS(p.n) || 1; Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    try { a = n.mkLook ? n.mkLook(sp) : n.randLook(); } catch (e) { a = null; } finally { Math.random = r0; }
    LOOKC.set(p.n, a); return a;
  }
  let npcBudget = 0;
  function npcSprite(p, mode, f, dir) {
    const n = N(), key = p.n + '|' + (mode === 'walk' ? 'w' + dir + (f & 7) : mode === 'idle' ? 'i' + f : 'd');
    if (NPCC.has(key)) return NPCC.get(key);
    if (mode !== 'still' && (npcBudget <= 0 || !n.frame)) return null;
    const a = npcLook(p); let c = null; if (mode !== 'still') npcBudget--;
    try { c = !a ? null : mode === 'walk' ? n.frame('walk', VIEW, f & 7, dir, null, a) : mode === 'idle' ? n.frame('idle', VIEW, f, 'S', 'smile', a) : n.doll(a, VIEW, 'smile'); } catch (e) { c = null; }
    if (!c && mode !== 'still') return npcSprite(p, 'still');
    NPCC.set(mode === 'still' ? p.n + '|d' : key, c); return c;
  }

  /* ---------- 打工資歷 ---------- */
  const rankOf = n => { let k = 0; RANKS.forEach((q, i) => { if (n >= q[0]) k = i; }); return k; };
  const jobOf = v => VS().job[v.did + '/' + v.id] || null;
  const payMul = v => { const j = jobOf(v); return RANKS[rankOf(j ? j.n : 0)][2]; };
  function careerTitle() { const js = Object.values(VS().job), n = js.reduce((s, j) => s + (j.n || 0), 0), top = js.filter(j => rankOf(j.n) >= 2).length, places = js.filter(j => j.n > 0).length;
    return top >= 3 ? '新霓市的招牌人物' : top >= 1 ? '獨當一面的老手' : places >= 4 ? '斜槓打工族' : n >= 5 ? '勤快的打工仔' : n >= 1 ? '剛開始賺錢' : '還沒有工作經歷'; }

  /* ---------- 條件與結算 ---------- */
  function blocked(v, o, a, i) {
    const l = L(), st = ost(v, o), nd = a.need || {};
    if (!isOpen(v)) return '已經打烊了';
    if (a.daily && dailyUsed(v, o, i) >= a.daily) return '今天已經做過了，明天再來';
    const grow = a.set != null && nd.state != null && a.daily;
    if (grow && st.sd === l.day) return '今天已經照顧過了，明天再來看看';
    if (nd.state != null && st.s !== nd.state) return '要先「' + ((o.states || [])[nd.state] || '切換狀態') + '」';
    if (nd.hour && !within(nd.hour)) return hh(nd.hour[0]) + '～' + hh(nd.hour[1]) + ' 才能做';
    if (nd.st) for (const k of Object.keys(nd.st)) if ((l.st[k] || 0) < nd.st[k]) return STAT[k] + '要 ' + nd.st[k] + ' 以上';
    if (nd.skill) for (const k of Object.keys(nd.skill)) if (((l.skill || {})[k] || 0) < nd.skill[k]) return SKILL[k] + ' Lv' + nd.skill[k] + ' 以上才能做';
    if (nd.item) for (const k of Object.keys(nd.item)) if ((l.inv[k] || 0) < nd.item[k]) return '需要「' + itemName(k) + '」×' + nd.item[k];
    if (a.take) for (const k of Object.keys(a.take)) if ((l.inv[k] || 0) < a.take[k]) return '需要「' + itemName(k) + '」×' + a.take[k];
    if (nd.flag && !VS().f[nd.flag]) return nd.hint || '還沒解鎖（先在城市裡完成前面的事）';
    if (nd.noflag && VS().f[nd.noflag]) return '已經完成了';
    if (a.cost && l.money < costOf(v, a)) return '錢不夠（要 ' + money(costOf(v, a)) + '）';
    if (a.fx && a.fx.energy < 0 && l.st.energy + a.fx.energy < 0) return '體力不夠，先休息一下';
    return '';
  }
  function roomLock(v, r) {
    const nd = r.need; if (!nd) return ''; const l = L();
    if (nd.flag && !VS().f[nd.flag]) return nd.hint || '這裡還進不去';
    if (nd.item) for (const k of Object.keys(nd.item)) if ((l.inv[k] || 0) < nd.item[k]) return nd.hint || '需要「' + itemName(k) + '」才能進去';
    if (nd.skill) for (const k of Object.keys(nd.skill)) if (((l.skill || {})[k] || 0) < nd.skill[k]) return nd.hint || SKILL[k] + ' Lv' + nd.skill[k] + ' 以上才能進去';
    return '';
  }
  const fmtM = m => (m >= 60 ? (m / 60 | 0) + ' 小時' + (m % 60 ? ' ' + m % 60 + ' 分' : '') : m + ' 分');
  function meta(v, o, a, i) {
    const p = [];
    if (a.m > 0) p.push(fmtM(a.m));
    if (a.cost) p.push('−' + money(costOf(v, a)) + (costOf(v, a) < a.cost ? '（熟客價）' : '')); if (a.earn) p.push('+' + money(Math.round(a.earn * payMul(v))));
    if (a.game) p.push('小遊戲'); if (a.give) p.push('得 ' + Object.keys(a.give).map(itemName).join('、'));
    if (a.go) p.push({ wear: '開衣櫃', photo: '進攝影棚', starlight: '開星途', estate: '看房產', transit: '叫車' }[a.go] || '');
    if (a.daily) p.push('今日 ' + dailyUsed(v, o, i) + '/' + a.daily);
    return p.filter(Boolean).join('・');
  }
  async function run(v, o, a, i) {
    const why = blocked(v, o, a, i); if (why) { N().sfx('error'); return { err: why }; }
    let score = null, got = null, factor = 1;
    if (a.game) {
      N().sfx('click');
      const r = await MINI.play(a.game, { host: UI.root, title: a.game.title || a.game.label || a.t });
      if (!r) return { err: '中途離開了，什麼都沒有扣。', soft: 1 };
      score = r.score; got = r.got || null; factor = Math.max(0.4, score / 100);
      const bk = okey(v, o) + '/' + i, b = VS().b; b[bk] = Math.max(b[bk] || 0, score);
      const why2 = blocked(v, o, a, i); if (why2) return { err: why2 };
    }
    const l = L(), st = ost(v, o), vs = VS(), pass = score == null || score >= ((a.game && a.game.pass) || 60), out = [];
    if (a.cost) { const c = costOf(v, a); l.money -= c; out.push(['−' + money(c), 'bad']); }
    let promo = null;
    if (a.earn) { const jk = v.did + '/' + v.id, j = vs.job[jk] || (vs.job[jk] = { n: 0, e: 0 }), r0 = rankOf(j.n), e = Math.round(a.earn * factor * RANKS[r0][2]);
      l.money += e; out.push(['+' + money(e), 'good']); if (r0 > 0) out.push(['資歷加成 ×' + RANKS[r0][2], 'item']);
      if (pass) j.n++; j.e = (j.e || 0) + e; j.d = l.day; const r1 = rankOf(j.n); if (r1 > r0) promo = RANKS[r1]; }
    if (a.m > 0) N().pass(a.m, { sleep: a.sleep });
    const dirty = o.dirt && st.d >= 80 && !a.clean;
    if (a.fx) for (const k of Object.keys(a.fx)) { if (!STAT[k]) continue; let d = a.fx[k];
      if (d >= 100) { l.st[k] = 100; out.push([STAT[k] + ' 回滿', 'good']); continue; }
      if (d > 0) { d = Math.round(d * factor * (dirty && k === 'mood' ? 0.5 : 1)); }
      const before = l.st[k]; l.st[k] = clamp(before + d, 0, 100); const real = Math.round(l.st[k] - before); if (real) out.push([STAT[k] + (real > 0 ? ' +' : ' ') + real, real > 0 ? 'good' : 'bad']); }
    if (a.take) for (const k of Object.keys(a.take)) { l.inv[k] = Math.max(0, (l.inv[k] || 0) - a.take[k]); out.push(['用掉 ' + itemName(k) + '×' + a.take[k], '']); }
    if (a.give && pass) for (const k of Object.keys(a.give)) { l.inv[k] = (l.inv[k] || 0) + a.give[k]; out.push(['得到 ' + itemName(k) + '×' + a.give[k], 'item']); }
    if (a.skill) { l.skill = l.skill || {}; for (const k of Object.keys(a.skill)) { const g = score == null ? a.skill[k] : Math.max(1, Math.round(a.skill[k] * factor)); l.skill[k] = (l.skill[k] || 0) + g; out.push([SKILL[k] + ' 經驗 +' + g + '（Lv' + l.skill[k] + '）', 'good']); } }
    if (a.flag && pass) for (const k of Object.keys(a.flag)) vs.f[k] = a.flag[k];
    if (a.set != null && a.need && a.need.state != null && a.daily) st.sd = l.day;
    if (a.set != null) { const n = (o.states || []).length || 2; st.s = a.set === 'toggle' ? (st.s + 1) % n : clamp(a.set, 0, n - 1); }
    if (a.clean) { st.d = 0; out.push(['清潔度 100%', 'good']); } else if (o.dirt) st.d = clamp(st.d + 8, 0, 100);
    st.u++; if (a.daily) { const ak = okey(v, o) + '/' + i, cur = vs.a[ak]; vs.a[ak] = [l.day, (cur && cur[0] === l.day ? cur[1] : 0) + 1]; }
    let msg = Array.isArray(a.msg) ? a.msg[(Math.random() * a.msg.length) | 0] : a.msg || '';
    if (score != null) msg = '小遊戲 ' + score + ' 分' + (pass ? '' : '（沒過關）') + (got && got.length ? '，夾到了' + got.join('、') : '') + (msg ? '。' + msg : '');
    if (dirty) msg += '（' + o.n + '有點髒，心情加成打折）';
    if (promo) { msg += '　你在' + v.n + '的資歷升到「' + promo[1] + '」，之後這裡的收入 ×' + promo[2] + '。'; out.push(['資歷：' + promo[1], 'item']); N().log('在' + v.n + '的資歷升到「' + promo[1] + '」'); N().msg(v.n, '辛苦了！你現在是我們的「' + promo[1] + '」，之後的酬勞算你 ' + promo[2] + ' 倍。'); N().toast('資歷升級：' + v.n + '「' + promo[1] + '」'); }
    N().log(v.n + '・' + o.n + '：' + a.t + (score != null ? '（' + score + ' 分）' : ''));
    N().save(); N().hud();
    if (a.ex) UI.expr(a.ex);
    N().sfx(promo ? 'confirm' : a.earn ? 'coin' : a.m > 0 ? 'time' : 'confirm');
    return { msg, out, go: a.go, score, promo: promo ? promo[1] : null };
  }

  /* ---------- 背景（牆、地板、窗外） ---------- */
  const P = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const sh = (c, f) => SPR.shade(c, f);
  const rng = seed => { let n = (seed % 233280 + 233280) % 233280; return () => (n = (n * 9301 + 49297) % 233280) / 233280; };
  const isNight = hr => hr < 5.5 || hr >= 19;
  function skyColors(hr, wx) {
    const k = hr < 5 ? 'n' : hr < 7 ? 'd' : hr < 16.5 ? 'y' : hr < 19 ? 's' : 'n';
    const C = { n: ['#0E0B2E', '#2A1F5A', '#4A3A7A'], d: ['#4A5AA8', '#C79AC8', '#FFD2A8'], y: ['#5AA8F0', '#9FD0F4', '#DCF0FF'], s: ['#3A3A8A', '#E87AA0', '#FFC08A'] }[k];
    return wx === 'rain' ? C.map(c => SPR.mix(c, '#5A6078', 0.45)) : wx === 'fog' ? C.map(c => SPR.mix(c, '#B8B8C8', 0.4)) : C;
  }
  /* big＝整面戶外天空（會另外畫會動的雲與太陽月亮），小窗戶則把雲直接畫死 */
  function drawSky(g, x, y, w, h, hr, wx, seed, big) {
    const [a, b, c] = skyColors(hr, wx), gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, a); gr.addColorStop(0.65, b); gr.addColorStop(1, c); g.fillStyle = gr; g.fillRect(x, y, w, h);
    const night = isNight(hr);
    if (night && wx === 'clear') for (let i = 0; i < w / 9; i++) P(g, x + ((i * 97 + seed) % w), y + ((i * 53) % (h * 0.6)), 1, 1, i % 5 ? '#FFFFFF' : '#FFE2AC');
    if (!night && wx === 'clear' && !big) { g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 3; i++) { const cx = x + ((i * 211 + seed * 3) % w), cy = y + 12 + i * 9; g.fillRect(cx, cy, 30, 5); g.fillRect(cx + 6, cy - 4, 16, 5); } }
    if (big && wx === 'clear') {                         /* 太陽／月亮：照時間從左走到右 */
      const day = hr >= 6 && hr < 18.5, k = day ? (hr - 6) / 12.5 : ((hr + 5.5) % 24) / 11.5, sx = Math.round(x + 50 + (w - 100) * k), sy = Math.round(y + 24 + 70 * Math.pow(k * 2 - 1, 2));
      const col = day ? (hr < 7.5 || hr > 16.8 ? '#FFB36B' : '#FFF3C4') : '#F4F1FF', rr = day ? 9 : 7;
      const gl = g.createRadialGradient(sx, sy, 2, sx, sy, rr * 4); gl.addColorStop(0, day ? 'rgba(255,240,190,.55)' : 'rgba(220,220,255,.3)'); gl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gl; g.fillRect(sx - rr * 4, sy - rr * 4, rr * 8, rr * 8);
      for (let dy = -rr; dy <= rr; dy++) { const dx = Math.round(Math.sqrt(rr * rr - dy * dy)); P(g, sx - dx, sy + dy, dx * 2, 1, col); }
      if (!day) { const sc = SPR.mix(a, b, Math.min(1, (sy - y) / (h * 0.65))), r2 = rr - 1; for (let dy = -r2; dy <= r2; dy++) { const dx = Math.round(Math.sqrt(r2 * r2 - dy * dy)); P(g, sx + 4 - dx, sy - 2 + dy, dx * 2, 1, sc); } P(g, sx - 5, sy + 1, 1, 2, '#D8D4EE'); P(g, sx - 3, sy + 4, 2, 1, '#D8D4EE'); }
    }
    /* 遠景大樓 */
    let bx = x - 10; const r = rng(seed + 7);
    while (bx < x + w) { const bw = 18 + r() * 34, bh = h * (0.25 + r() * 0.5) * (big ? 0.62 : 1), by = y + h - bh; P(g, bx, by, bw, bh, night ? '#1C1840' : SPR.mix(b, '#3A3A6A', 0.55));
      if (big && r() < 0.35) { P(g, bx + bw / 2, by - 8, 1, 8, night ? '#1C1840' : SPR.mix(b, '#3A3A6A', 0.55)); if (night) P(g, bx + bw / 2, by - 9, 1, 1, '#FF5C7A'); }
      for (let wy = by + 4; wy < y + h - 4; wy += 6) for (let wxx = bx + 3; wxx < bx + bw - 3; wxx += 5) if (r() < (night ? 0.35 : 0.12)) P(g, wxx, wy, 2, 3, night ? (r() < 0.3 ? '#FF8CC6' : '#FFE2AC') : 'rgba(255,255,255,.45)');
      bx += bw + 2 + r() * 6; }
  }
  const lampXs = w => { const a = []; for (let x = 80; x < w - 30; x += 160) a.push(x); return a; };
  function drawFloor(g, w, th) {
    const fc = th.floor === 'grass' ? th.fc || '#5FAF6A' : th.floor === 'sand' ? th.fc || '#E8D4A0' : th.floor === 'water' ? th.fc || '#3A8AC8' : th.fc || '#9A765C', y0 = WALL_Y, hgt = H - WALL_Y;
    P(g, 0, y0, w, hgt, fc);
    const d1 = sh(fc, -0.18), d2 = sh(fc, 0.14);
    switch (th.floor) {
      case 'wood': for (let y = y0 + 6, k = 0; y < H; y += 9, k++) { P(g, 0, y, w, 1, d1); for (let x = (k % 2) * 60; x < w; x += 120) { P(g, x, y, 1, 9, d1); P(g, x + 30 + (k * 17) % 50, y + 4, 9, 1, sh(fc, -0.08)); } } break;
      case 'tile': for (let y = y0; y < H; y += 14) P(g, 0, y, w, 1, d1); for (let x = 0, k = 0; x < w; x += 28, k++) P(g, x, y0, 1, hgt, d1); for (let y = y0 + 1; y < H; y += 14) for (let x = 1; x < w; x += 28) P(g, x, y, 10, 1, d2); break;
      case 'carpet': for (let y = y0; y < H; y += 3) for (let x = (y % 2) * 2; x < w; x += 6) P(g, x, y, 1, 1, d1); P(g, 0, y0 + 4, w, 2, sh(fc, -0.3)); P(g, 0, H - 5, w, 1, sh(fc, -0.3)); break;
      case 'concrete': for (let i = 0; i < w * 0.25; i++) P(g, (i * 131) % w, y0 + ((i * 37) % hgt), 2, 1, i % 3 ? d1 : d2); for (let x = 90; x < w; x += 180) P(g, x, y0, 1, hgt, d1); for (let i = 0; i < w / 150; i++) { const cx = (i * 263 + 40) % w, cy = y0 + 12 + (i * 19) % 30; P(g, cx, cy, 7, 1, d1); P(g, cx + 6, cy + 1, 5, 1, d1); P(g, cx + 10, cy + 2, 3, 1, d1); } break;
      case 'stone': for (let y = y0, k = 0; y < H; y += 12, k++) { P(g, 0, y, w, 1, d1); for (let x = (k % 2) * 16; x < w; x += 32) { P(g, x, y, 1, 12, d1); if ((x / 16 + k) % 5 === 0) P(g, x + 3, y + 3, 24, 7, sh(fc, 0.06)); } } break;
      case 'grass': for (let i = 0; i < w * 0.6; i++) { const x = (i * 71) % w, y = y0 + ((i * 29) % hgt); P(g, x, y, 1, 3, i % 4 ? d1 : d2); } for (let i = 0; i < w / 26; i++) { const x = (i * 113 + 9) % w, y = y0 + 8 + ((i * 41) % (hgt - 12)), c = ['#FFFFFF', '#FFD86B', '#FF8FB8'][i % 3]; P(g, x, y, 2, 2, c); P(g, x, y + 2, 1, 2, d1); } P(g, 0, y0, w, 2, sh(fc, -0.25)); break;
      case 'sand': for (let i = 0; i < w * 0.4; i++) P(g, (i * 89) % w, y0 + ((i * 23) % hgt), 1, 1, i % 2 ? d1 : d2); for (let i = 0; i < w / 90; i++) { const x = (i * 197 + 30) % w, y = y0 + 14 + (i * 13) % 30; P(g, x, y, 4, 2, '#F6EDE0'); P(g, x + 1, y - 1, 2, 1, '#F6EDE0'); } break;
      case 'metal': for (let y = y0; y < H; y += 16) P(g, 0, y, w, 1, d1); for (let x = 0; x < w; x += 40) for (let y = y0 + 4; y < H; y += 16) { P(g, x + 4, y, 2, 2, d2); P(g, x + 34, y, 2, 2, d2); } break;
      case 'water': for (let i = 0; i < w / 14; i++) P(g, (i * 61) % w, y0 + 6 + (i * 17) % (hgt - 8), 9, 1, d2); break;
      default: for (let y = y0 + 6; y < H; y += 9) P(g, 0, y, w, 1, d1);
    }
    P(g, 0, y0, w, 1, sh(fc, -0.35));
    if (!th.outdoor) {                                   /* 牆腳的陰影、燈在亮面地板上的倒影 */
      for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(20,12,40,' + (0.2 - i * 0.028).toFixed(3) + ')'; g.fillRect(0, y0 + 1 + i, w, 1); }
      if (th.floor === 'tile' || th.floor === 'metal' || th.floor === 'wood') for (const x of lampXs(w)) { g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x - 16, y0 + 2, 34, hgt); g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x - 6, y0 + 2, 14, hgt); }
    }
    g.fillStyle = 'rgba(20,12,40,.12)'; g.fillRect(0, H - 3, w, 3);
  }
  /* 牆上空著的地方補一點不搶戲的小東西（同色調），位置由房間 id 決定、每次都一樣 */
  function wallDecor(g, r, w) {
    const th = r.theme, wall = th.wall || '#C7BCE0', dk = sh(wall, -0.2), dk2 = sh(wall, -0.32), lt = sh(wall, 0.14), acc = th.c || th.trim || '#FF8CC6', rd = rng(hashS(r.id + (r.n || '')) % 9973);
    const busy = [[0, 62], [w - 70, w]]; if (r.sign) { const sb = signBox(r); busy.push([sb[0] - 8, sb[0] + sb[2] + 8]); }
    for (const o of r.objs) { if (o.wall) busy.push([o.x - 8, o.x + o.w + 8]); else if (o.h > 84) busy.push([o.x - 4, o.x + o.w + 4]); }
    busy.sort((a, b) => a[0] - b[0]); let cur = 0; const gaps = [];
    for (const [a, b] of busy) { if (a - cur >= 34) gaps.push([cur, a]); cur = Math.max(cur, b); } if (w - cur >= 34) gaps.push([cur, w]);
    for (const [a, b] of gaps) for (let x = a + 12 + rd() * 14; x + 22 < b; x += 84 + rd() * 50) {
      const k = (rd() * 7) | 0, y = 52 + ((rd() * 40) | 0), X = Math.round(x);
      if (th.deco === 'brick' || th.deco === 'tile') { if (k < 3) { P(g, X, y, 14, 1, dk); P(g, X + 4, y + 1, 1, 5, dk); P(g, X + 9, y - 4, 1, 4, dk); } else if (k < 5) { P(g, X, y - 4, 16, 20, dk); P(g, X + 1, y - 3, 14, 18, SPR.mix(wall, acc, 0.22)); P(g, X + 3, y, 10, 2, lt); P(g, X + 3, y + 5, 7, 1, dk); P(g, X + 3, y + 8, 9, 1, dk); } else { P(g, X + 5, y, 4, 7, dk2); P(g, X + 6, y + 1, 2, 3, SPR.mix(acc, '#FFFFFF', 0.5)); } continue; }
      switch (k) {
        case 0: case 1: P(g, X, y, 20, 16, dk2); P(g, X + 1, y + 1, 18, 14, lt); P(g, X + 2, y + 2, 16, 12, SPR.mix(wall, acc, 0.3)); P(g, X + 2, y + 9, 16, 5, SPR.mix(wall, acc, 0.5)); P(g, X + 12, y + 4, 3, 3, lt); P(g, X + 9, y - 3, 2, 3, dk); break;          /* 小畫框 */
        case 2: P(g, X, y + 10, 24, 2, dk2); P(g, X + 2, y + 12, 1, 3, dk); P(g, X + 21, y + 12, 1, 3, dk); P(g, X + 2, y + 2, 3, 8, SPR.mix(wall, acc, 0.45)); P(g, X + 5, y + 4, 2, 6, dk); P(g, X + 7, y + 1, 3, 9, lt); P(g, X + 15, y + 5, 6, 5, dk); P(g, X + 16, y + 1, 4, 4, SPR.mix(wall, '#3FA66B', 0.55)); break;      /* 小層板 */
        case 3: P(g, X + 4, y, 5, 9, dk2); P(g, X + 5, y + 1, 3, 4, SPR.mix(acc, '#FFFFFF', 0.55)); P(g, X + 6, y + 9, 1, 3, dk); break;                    /* 壁燈 */
        case 4: P(g, X, y - 6, 16, 22, dk); P(g, X + 1, y - 5, 14, 20, SPR.mix(wall, acc, 0.25)); P(g, X + 3, y - 2, 10, 7, SPR.mix(wall, acc, 0.55)); P(g, X + 3, y + 8, 8, 1, dk); P(g, X + 3, y + 11, 10, 1, dk); break;       /* 海報 */
        case 5: P(g, X + 3, y + 70 > 138 ? 120 : y + 60, 6, 8, lt); P(g, X + 4, (y + 70 > 138 ? 120 : y + 60) + 2, 1, 2, dk2); P(g, X + 7, (y + 70 > 138 ? 120 : y + 60) + 2, 1, 2, dk2); break;       /* 插座 */
        default: for (let i = 0; i < 3; i++) { const px = X + i * 8; P(g, px, y - 10, 7, 1, dk); P(g, px + 1, y - 9, 5, 2, i % 2 ? SPR.mix(wall, acc, 0.5) : lt); P(g, px + 2, y - 7, 3, 2, i % 2 ? SPR.mix(wall, acc, 0.5) : lt); P(g, px + 3, y - 5, 1, 1, i % 2 ? SPR.mix(wall, acc, 0.5) : lt); }      /* 小旗 */
      }
    }
  }
  function drawWall(g, w, th, r) {
    const wall = th.wall || '#C7BCE0', wall2 = th.wall2 || sh(wall, -0.12), trim = th.trim || sh(wall, -0.35);
    P(g, 0, 0, w, WALL_Y, wall); const d = sh(wall, -0.07), lt = sh(wall, 0.08);
    switch (th.deco) {
      case 'stripe': for (let x = 0; x < w; x += 16) P(g, x, 0, 6, WALL_Y, d); break;
      case 'brick': for (let y = 12, k = 0; y < 150; y += 8, k++) { P(g, 0, y, w, 1, d); for (let x = (k % 2) * 12; x < w; x += 24) { P(g, x, y, 1, 8, d); if ((x * 7 + k * 13) % 11 === 0) P(g, x + 2, y + 2, 20, 5, lt); } } break;
      case 'panel': for (let x = 10; x < w - 40; x += 64) { P(g, x, 24, 54, 110, d); P(g, x + 1, 25, 52, 108, lt); P(g, x + 3, 27, 48, 104, wall); } break;
      case 'tile': for (let y = 10; y < WALL_Y; y += 12) P(g, 0, y, w, 1, d); for (let x = 0; x < w; x += 12) P(g, x, 10, 1, WALL_Y, d); break;
      case 'wood': for (let x = 0; x < w; x += 10) { P(g, x, 0, 1, WALL_Y, d); if ((x / 10) % 7 === 3) P(g, x + 4, 40 + (x % 60), 2, 3, d); } break;
      case 'glass': { const hr = hour(); for (let x = 30; x < w - 60; x += 140) { P(g, x - 3, 18, 126, 116, trim); drawSky(g, x, 21, 120, 110, hr, L().weather, x); P(g, x + 59, 21, 2, 110, trim); P(g, x + 4, 24, 3, 40, 'rgba(255,255,255,.3)'); } break; }
      case 'aqua': { /* 水族大玻璃：一格一格的水景，魚在 ambientBack 裡游 */
        const top = th.c1 || '#2A7AB8', deep = th.c2 || '#0A2A52';
        for (let x = 30; x < w - 60; x += 140) { P(g, x - 3, 18, 126, 116, trim);
          for (let y = 0; y < 110; y += 5) P(g, x, 21 + y, 120, 5, SPR.mix(top, deep, y / 110));
          for (let i = 0; i < 4; i++) { const rx = x + 10 + i * 30 + (x % 17); g.fillStyle = 'rgba(190,235,255,.07)'; g.beginPath(); g.moveTo(rx, 21); g.lineTo(rx + 12, 21); g.lineTo(rx - 6, 131); g.lineTo(rx - 26, 131); g.fill(); }
          P(g, x, 121, 120, 10, SPR.mix(deep, '#C8B48A', 0.22)); for (let i = 0; i < 9; i++) { const sx = x + 4 + ((i * 29 + x) % 112), hh = 4 + (i * 5 + x) % 12; if (i % 3 === 0) { P(g, sx, 131 - hh, 2, hh, '#E86A8A'); P(g, sx - 2, 131 - hh + 2, 2, 3, '#E86A8A'); P(g, sx + 2, 131 - hh + 4, 2, 3, '#E86A8A'); } else if (i % 3 === 1) { P(g, sx, 131 - hh, 1, hh, '#3FA37A'); P(g, sx + 2, 131 - hh + 3, 1, hh - 3, '#4FB98A'); } else { P(g, sx - 3, 127, 8, 4, SPR.mix(deep, '#8A90A8', 0.5)); P(g, sx - 2, 126, 5, 1, SPR.mix(deep, '#B0B8C8', 0.5)); } }
          P(g, x + 4, 24, 3, 40, 'rgba(255,255,255,.22)'); P(g, x + 9, 24, 1, 22, 'rgba(255,255,255,.16)'); }
        break; }
      default: for (let x = 0; x < w; x += 14) P(g, x, 0, 1, WALL_Y, d);
    }
    if (r && th.deco !== 'glass' && th.deco !== 'panel' && th.deco !== 'aqua') wallDecor(g, r, w);
    P(g, 0, 0, w, 10, sh(wall, -0.2)); P(g, 0, 10, w, 1, sh(wall, -0.3));
    for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(20,12,40,' + (0.16 - i * 0.026).toFixed(3) + ')'; g.fillRect(0, 11 + i, w, 1); }        /* 天花板下緣的陰影 */
    P(g, 0, 150, w, WALL_Y - 150, wall2); P(g, 0, 148, w, 3, trim); P(g, 0, 148, w, 1, sh(trim, 0.25)); for (let x = 0; x < w; x += 40) P(g, x, 151, 1, WALL_Y - 151, sh(wall2, -0.12));
    P(g, 0, 151, w, 2, 'rgba(20,12,40,.14)');
    P(g, 0, WALL_Y - 6, w, 6, trim); P(g, 0, WALL_Y - 6, w, 1, sh(trim, 0.3));
    /* 天花板燈 */
    const lc = { warm: '#FFE2AC', cool: '#DCF0FF', neon: th.c || '#FF8CC6', dim: '#FFC88A' }[th.light || 'warm'];
    for (const x of lampXs(w)) { P(g, x, 10, 1, 8, '#3B3556'); P(g, x - 8, 18, 17, 5, '#3B3556'); P(g, x - 7, 18, 15, 1, '#5A5278'); P(g, x - 6, 22, 13, 2, lc); }
  }
  function drawOutdoor(g, w, th, r) {
    const hr = hour(), wx = L().weather; drawSky(g, 0, 0, w, WALL_Y, hr, wx, (r.id.length * 31 + (r.n || '').length * 7) % 200, true);
    if (th.floor === 'sand' || th.floor === 'water') { const sea = th.wall2 || '#3A7AC0', top = 176; P(g, 0, top, w, WALL_Y - top, isNight(hr) ? sh(sea, -0.35) : sea); P(g, 0, top, w, 1, sh(sea, 0.3)); for (let y = top + 3, k = 0; y < WALL_Y; y += 5, k++) P(g, 0, y, w, 1, 'rgba(255,255,255,' + (0.04 + k * 0.012).toFixed(3) + ')');
      if (th.floor === 'sand') { for (let x = 0; x < w; x += 3) { const hgt = 2 + Math.round(Math.sin(x / 23) * 1.5 + Math.sin(x / 7)); P(g, x, WALL_Y - hgt, 3, hgt, '#F6F2FF'); } } }
    else { const hc = th.wall2 || '#4FA36B', far = SPR.mix(hc, skyColors(hr, wx)[2], 0.55); for (let x = 0; x < w; x += 2) { const hgt = 22 + Math.sin(x / 61 + 1) * 9 + Math.sin(x / 19) * 3; P(g, x, WALL_Y - hgt, 2, hgt, far); }
      for (let x = 0; x < w; x += 2) { const hgt = 8 + Math.sin(x / 37) * 5 + Math.sin(x / 11) * 2; P(g, x, WALL_Y - hgt, 2, hgt, hc); }
      const rd = rng(r.id.length * 53 + 3); for (let x = 30 + rd() * 60; x < w - 20; x += 90 + rd() * 120) { const tx = Math.round(x), ty = WALL_Y - 12; P(g, tx + 5, ty - 4, 2, 10, sh(hc, -0.45)); P(g, tx, ty - 16, 12, 12, sh(hc, -0.2)); P(g, tx + 2, ty - 20, 8, 6, sh(hc, -0.2)); P(g, tx + 2, ty - 15, 4, 3, sh(hc, 0.1)); } }
    if (th.trim) { P(g, 0, WALL_Y - 4, w, 4, th.trim); P(g, 0, WALL_Y - 4, w, 1, sh(th.trim, 0.3)); for (let x = 20; x < w; x += 46) P(g, x, WALL_Y - 12, 2, 8, sh(th.trim, -0.2)); P(g, 0, WALL_Y - 12, w, 1, sh(th.trim, -0.1)); }
  }
  function signBox(r) { /* 招牌預設置中；被牆上的東西擋到就往旁邊找空位 */
    if (r._sb) return r._sb; const s = String(r.sign).slice(0, 12), tw = SPR.textW(s, 2) + 24, y = r.theme.outdoor ? 14 : 16;
    const c = Math.round(r.w / 2 - tw / 2), hit = x => r.objs.some(o => o.wall && o.x < x + tw + 4 && o.x + o.w > x - 4 && o.y < y + 24 && o.y + o.h > y - 4);
    let best = c; if (hit(c)) for (let d = 10; d < r.w; d += 10) { const l = c - d, rr = c + d; if (l >= 60 && !hit(l)) { best = l; break; } if (rr + tw <= r.w - 60 && !hit(rr)) { best = rr; break; } if (l < 60 && rr + tw > r.w - 60) break; }
    return (r._sb = [best, y, tw, s]); }
  function drawSign(g, r, t) {
    if (!r.sign) return; const [x, y, tw, s] = signBox(r);
    SPR.draw(g, 'neon', x, y, tw, 20, { txt: s, c: r.theme.c || '#FF5CA8' }, t);
  }
  /* 左邊的門：主廳是出口（EXIT），裡面的房間是回上一間；右邊的門通往下一間 */
  function drawDoor(g, v, r) {
    const out = r.theme.outdoor, first = r.i === 0, c = sh(r.theme.trim || '#6E5A88', 0.1);
    if (out) { P(g, 18, 166, 3, 48, '#3B3556'); P(g, 6, 160, 30, 14, '#241B3A'); P(g, 7, 161, 28, 12, first ? '#6FE3C9' : '#FFC46B'); SPR.prim.text(g, first ? 'EXIT' : 'BACK', 9, 164, '#241B3A'); }
    else { P(g, 8, 116, 44, 98, '#241B3A'); P(g, 10, 118, 40, 96, c); P(g, 14, 124, 32, 40, sh(c, -0.15)); P(g, 14, 168, 32, 40, sh(c, -0.15)); P(g, 15, 125, 30, 1, sh(c, 0.2)); P(g, 15, 169, 30, 1, sh(c, 0.2)); P(g, 42, 166, 4, 4, '#FFD27F');
      P(g, 14, 104, 32, 10, '#241B3A'); P(g, 15, 105, 30, 8, first ? '#2EB872' : '#C98A2E'); SPR.prim.text(g, first ? 'EXIT' : 'BACK', 19, 107, '#FFF8E8'); }
    const nx = v.rooms[r.i + 1]; if (!nx) return;
    const x0 = r.cw - 56, lock = !!roomLock(v, nx);
    if (out) { P(g, x0 + 34, 150, 3, 64, '#3B3556'); P(g, x0 + 8, 150, 40, 16, '#241B3A'); P(g, x0 + 9, 151, 38, 14, lock ? '#8C8C99' : '#FFC46B'); SPR.prim.text(g, lock ? 'LOCK' : 'NEXT', x0 + 13, 155, '#241B3A'); P(g, x0 + 48, 155, 3, 6, '#241B3A'); P(g, x0 + 51, 157, 2, 2, '#241B3A'); }
    else { if (r.cw > r.w) { P(g, r.w, 0, 2, WALL_Y, 'rgba(20,12,40,.10)'); }
      P(g, x0, 116, 44, 98, '#241B3A'); P(g, x0 + 2, 118, 40, 96, sh(c, 0.12)); P(g, x0 + 6, 124, 32, 40, lock ? sh(c, -0.2) : '#2A2344'); P(g, x0 + 6, 168, 32, 40, sh(c, -0.12)); P(g, x0 + 7, 169, 30, 1, sh(c, 0.25));
      if (!lock) { P(g, x0 + 8, 126, 28, 36, SPR.mix(nx.theme.wall || '#C7BCE0', '#1A1433', 0.35)); P(g, x0 + 8, 150, 28, 12, SPR.mix(nx.theme.fc || '#9A765C', '#1A1433', 0.3)); P(g, x0 + 10, 128, 3, 20, 'rgba(255,255,255,.18)'); }
      else { P(g, x0 + 18, 140, 8, 7, '#FFD27F'); P(g, x0 + 19, 136, 6, 5, '#241B3A'); P(g, x0 + 20, 137, 4, 4, sh(c, -0.2)); P(g, x0 + 21, 142, 2, 3, '#241B3A'); }
      P(g, x0 + 6, 166, 4, 4, '#FFD27F'); P(g, x0 + 6, 104, 32, 10, '#241B3A'); P(g, x0 + 7, 105, 30, 8, lock ? '#5A5A68' : '#C98A2E'); SPR.prim.text(g, lock ? 'LOCK' : 'NEXT', x0 + 11, 107, '#FFF8E8'); }
  }
  function baseCanvas(v, r) {
    const c = document.createElement('canvas'); c.width = r.cw; c.height = H; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const th = r.theme; if (th.outdoor) drawOutdoor(g, r.cw, th, r); else drawWall(g, r.cw, th, r); drawFloor(g, r.cw, th); drawDoor(g, v, r);
    return c;
  }
  /* 物件後面、會動的遠景：雲、海面反光、遠方的行人與小船、鳥 */
  function ambientBack(g, r, t) {
    const th = r.theme;
    if (th.deco === 'aqua') { /* 魚群只畫在玻璃格內 */
      const w0 = r.w, FC = ['#F6C04A', '#F08A6A', '#9AD8F0', '#E8F0F8', '#F2A0C0', '#7AD0A8'];
      for (let x = 30, pi = 0; x < w0 - 60; x += 140, pi++) { g.save(); g.beginPath(); g.rect(x, 21, 120, 100); g.clip();
        for (let i = 0; i < 6; i++) { const dir = (i + pi) % 2 ? -1 : 1, sp = 0.008 + ((i * 7 + pi * 3) % 5) * 0.003, span = 150, ph = (((i * 53 + pi * 31 + t * sp * dir) % span) + span) % span, fx = Math.round(x - 14 + ph), fy = 30 + ((i * 17 + pi * 11) % 80) + Math.round(Math.sin(t / 600 + i * 2 + pi) * 3), c = FC[(i + pi * 2) % FC.length], big = (i + pi) % 5 === 0;
          if (big) { P(g, fx, fy, 9, 4, c); P(g, fx + 1, fy - 1, 6, 1, c); P(g, fx + 1, fy + 4, 6, 1, c); P(g, dir > 0 ? fx - 3 : fx + 9, fy, 3, 4, c); P(g, dir > 0 ? fx - 4 : fx + 12, fy - 1, 1, 6, c); P(g, dir > 0 ? fx + 6 : fx + 2, fy + 1, 1, 1, '#1A1A2E'); }
          else { P(g, fx, fy, 5, 2, c); P(g, dir > 0 ? fx - 2 : fx + 5, fy - 1, 2, 4, c); P(g, dir > 0 ? fx + 3 : fx + 1, fy, 1, 1, '#1A1A2E'); } }
        for (let i = 0; i < 4; i++) { const bx = x + 12 + ((i * 37 + pi * 19) % 100), by = 121 - (((t * 0.02 + i * 31 + pi * 13) % 100)); P(g, bx + Math.round(Math.sin(t / 300 + i) * 1.5), Math.round(by), 1 + (i % 2), 1 + (i % 2), 'rgba(220,245,255,.5)'); }
        g.restore(); }
      /* 大魚的影子慢慢游過整面玻璃 */
      const span = w0 + 400, sx = Math.round(((t * 0.012) % span) - 200), sy = 52 + Math.round(Math.sin(t / 1700) * 10);
      g.save(); g.beginPath(); for (let x = 30; x < w0 - 60; x += 140) g.rect(x, 21, 120, 100); g.clip();
      g.fillStyle = 'rgba(8,24,52,.42)'; g.fillRect(sx, sy, 78, 15); g.fillRect(sx + 8, sy - 4, 56, 4); g.fillRect(sx + 6, sy + 15, 58, 3); g.fillRect(sx + 78, sy + 2, 12, 10); g.fillRect(sx - 14, sy + 4, 14, 6); g.fillRect(sx - 24, sy - 5, 10, 24); g.fillRect(sx + 34, sy - 13, 10, 9); g.fillRect(sx + 48, sy + 18, 16, 6);
      g.fillStyle = 'rgba(230,240,255,.3)'; for (let i = 0; i < 10; i++) g.fillRect(sx + 10 + i * 6 + (i % 2) * 2, sy + 2 + (i * 5) % 9, 1, 1);
      g.restore(); return; }
    if (!th.outdoor) return; const hr = hour(), wx = L().weather, w = r.cw, night = isNight(hr), sea = th.floor === 'sand' || th.floor === 'water';
    if (wx === 'clear') { g.fillStyle = night ? 'rgba(200,200,255,.10)' : 'rgba(255,255,255,.78)'; for (let i = 0; i < 5; i++) { const cx = Math.round(((i * 211 + r.id.length * 40 + t * 0.004 * (1 + (i % 3) * 0.5)) % (w + 120)) - 60), cy = 16 + i * 10, cw = 26 + (i * 7) % 18; g.fillRect(cx, cy, cw, 5); g.fillRect(cx + 5, cy - 4, cw - 12, 4); g.fillRect(cx + 9, cy + 5, cw - 16, 2); } }
    if (sea) { const ph = Math.floor(t / 420); for (let i = 0; i < w / 16; i++) { const x = (i * 37 + ph * 5 + (i % 3) * 11) % w, y = 180 + ((i * 13 + ph) % 6) * 5; P(g, x, y, 6 + (i % 3) * 3, 1, night ? 'rgba(190,200,255,.32)' : 'rgba(255,255,255,.55)'); }
      const bx = Math.round(((t * 0.005) % (w + 80)) - 40), by = 178 + Math.round(Math.sin(t / 900)); P(g, bx, by, 16, 3, '#3B3556'); P(g, bx + 2, by + 3, 12, 1, '#3B3556'); P(g, bx + 7, by - 11, 1, 11, '#3B3556'); P(g, bx + 8, by - 10, 6, 8, night ? '#8C8CB8' : '#FFF8E8'); if (night) P(g, bx + 1, by - 2, 2, 2, '#FFE2AC'); }
    else if (hr >= 6.5 && hr < 22.5) { const col = night ? '#141030' : sh(th.wall2 || '#4FA36B', -0.55); for (let i = 0; i < 3; i++) { const dir = i % 2 ? -1 : 1, x = Math.round((((i * 331 + t * 0.012 * dir * (1 + i * 0.3)) % (w + 40)) + w + 40) % (w + 40) - 20), y = WALL_Y - 14 - (th.trim ? 2 : 0), st = Math.floor(t / 260 + i) % 2; P(g, x, y, 3, 3, col); P(g, x - 1, y + 3, 5, 5, col); P(g, x - 1 + st, y + 8, 2, 3, col); P(g, x + 2 - st, y + 8, 2, 3, col); } }
    if (!night && wx === 'clear') for (let i = 0; i < 2; i++) { const x = Math.round(((i * 400 + t * 0.03) % (w + 60)) - 30), y = 36 + i * 16 + Math.round(Math.sin(t / 700 + i) * 4), fl = Math.floor(t / 220 + i) % 2; P(g, x, y, 2, 1, '#3B3556'); P(g, x - 2, y - (fl ? 1 : -1), 2, 1, '#3B3556'); P(g, x + 2, y - (fl ? 1 : -1), 2, 1, '#3B3556'); }
  }
  function objBox(o) { return o.wall ? [o.x, o.y, o.w, o.h] : [o.x, BASE - o.h, o.w, o.h]; }
  function drawObjs(g, v, r, t, sel, near) {
    const env = { min: L().min, sky: (g2, x, y, w, h) => drawSky(g2, x, y, w, h, hour(), L().weather, x) };
    const list = r.objs.slice().sort((a, b) => (b.wall - a.wall) || (b.h - a.h));
    for (const o of list) { const [x, y, w, h] = objBox(o), st = ost(v, o);
      if (!o.wall) { g.fillStyle = 'rgba(20,12,40,.16)'; g.fillRect(x + 1, BASE - 1, w - 2, 5); g.fillStyle = 'rgba(20,12,40,.2)'; g.fillRect(x + 4, BASE, w - 8, 3); }
      else if (!r.theme.outdoor) { g.fillStyle = 'rgba(20,12,40,.13)'; g.fillRect(x + 2, y + h, w, 2); g.fillRect(x + w, y + 2, 2, h); }
      SPR.draw(g, o.k, x, y, w, h, { c: o.c, c2: o.c2, txt: o.txt, water: o.water, s: o.states ? st.s : undefined, dirt: o.dirt ? st.d : null }, t, env);
      if (sel === o) { const k = (Math.sin(t / 180) + 1) / 2; g.strokeStyle = 'rgba(255,196,107,' + (0.55 + 0.45 * k) + ')'; g.lineWidth = 2; g.strokeRect(x - 3, y - 3, w + 6, h + 6); }
      else if (near === o) { g.fillStyle = 'rgba(255,255,255,.85)'; for (const [cx, cy, sx, sy] of [[x - 3, y - 3, 1, 1], [x + w + 2, y - 3, -1, 1], [x - 3, y + h + 2, 1, -1], [x + w + 2, y + h + 2, -1, -1]]) { g.fillRect(cx, cy, 1, 1); g.fillRect(cx + sx, cy, 1, 1); g.fillRect(cx + sx * 2, cy, 1, 1); g.fillRect(cx + sx * 3, cy, 1, 1); g.fillRect(cx, cy + sy, 1, 1); g.fillRect(cx, cy + sy * 2, 1, 1); g.fillRect(cx, cy + sy * 3, 1, 1); } }
      if (sel !== o && !st.u) { const k = (Math.sin(t / 400 + o.x) + 1) / 2; P(g, x + w / 2 - 2, y - 9 - k * 3, 4, 4, '#241B3A'); P(g, x + w / 2 - 1, y - 8 - k * 3, 2, 2, '#FFC46B'); }
    }
  }
  function lightOverlay(g, r, t, still) {
    const hr = hour(), th = r.theme, wx = L().weather, w = r.cw, night = isNight(hr);
    if (th.outdoor) { const dark = hr < 5 || hr >= 19.5 ? 0.36 : hr < 6.5 ? 0.22 : hr >= 18 ? 0.16 : 0, a = dark + (wx === 'rain' ? 0.1 : 0);
      if (hr >= 16.5 && hr < 19 && wx === 'clear') { g.fillStyle = 'rgba(255,150,90,.08)'; g.fillRect(0, 0, w, H); }
      if (a > 0) { g.fillStyle = 'rgba(16,10,44,' + a + ')'; g.fillRect(0, 0, w, H); }
      if (dark > 0.3) { g.save(); g.globalCompositeOperation = 'lighter'; for (const o of r.objs) if (/^(lamp|lantern|neon|vending|campfire|stall|booth|kiosk|arcade|claw|screen|sign)$/.test(o.k)) { const [x, y, ow, oh] = objBox(o), cx = x + ow / 2, cy = y + Math.min(oh / 2, 30), rad = 46 + Math.min(40, ow / 2); const gr = g.createRadialGradient(cx, cy, 2, cx, cy, rad); gr.addColorStop(0, o.k === 'campfire' ? 'rgba(255,170,90,.30)' : 'rgba(255,226,172,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); } g.restore();
        if (!still && th.floor === 'grass' && wx === 'clear') for (let i = 0; i < 9; i++) { const ph = t / 1300 + i * 2.1, x = (i * 173 + 40 + Math.sin(ph) * 14) % w, y = 150 + ((i * 47) % 86) + Math.cos(ph * 1.3) * 6; if (Math.sin(ph * 2.2) > -0.2) { P(g, x, y, 1, 1, '#F8FFB0'); g.fillStyle = 'rgba(240,255,150,.22)'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3); } } }
      if (wx === 'rain') { g.fillStyle = 'rgba(200,220,255,.45)'; for (let i = 0; i < w / 7; i++) { const x = (i * 53 + t / 4) % w, y = (i * 97 + t / 2.2) % H; g.fillRect(x, y, 1, 6); } g.fillStyle = 'rgba(220,235,255,.5)'; for (let i = 0; i < w / 40; i++) { const k = Math.floor(t / 160 + i * 3) % 5, x = (i * 151 + Math.floor(t / 800) * 37) % w, y = WALL_Y + 8 + (i * 29) % 40; if (k < 3) { g.fillRect(x - k * 2, y, 2, 1); g.fillRect(x + k * 2 + 1, y, 2, 1); } } }
      if (wx === 'fog') { g.fillStyle = 'rgba(230,230,240,.18)'; g.fillRect(0, 120, w, 150); g.fillStyle = 'rgba(230,230,240,.10)'; g.fillRect(0, 60, w, 60); }
      return; }
    const lt = th.light || 'warm', m = { warm: 'rgba(255,170,90,.07)', cool: 'rgba(120,170,255,.06)', neon: 'rgba(40,10,80,.28)', dim: 'rgba(20,10,30,.32)' }[lt] || 'rgba(0,0,0,0)';
    g.fillStyle = m; g.fillRect(0, 0, w, H);
    if (night && lt !== 'neon' && lt !== 'dim') { g.fillStyle = 'rgba(14,10,44,.16)'; g.fillRect(0, 0, w, H); }
    g.save(); g.globalCompositeOperation = 'lighter';
    /* 窗戶照進來的光 */
    if (wx === 'clear' && hr >= 6.5 && hr < 18.2 && lt !== 'neon') { const k = hr < 12 ? -1 : 1, a = 0.12 * Math.max(0.25, 1 - Math.abs(hr - 12.3) / 7); g.fillStyle = hr > 16.3 ? 'rgba(255,190,130,' + a.toFixed(3) + ')' : 'rgba(255,240,200,' + a.toFixed(3) + ')';
      for (const o of r.objs) if (o.k === 'window') { const [x, y, ow, oh] = objBox(o), dx = k * 30; g.beginPath(); g.moveTo(x + 3, y + oh - 2); g.lineTo(x + ow - 3, y + oh - 2); g.lineTo(x + ow + dx + 12, H); g.lineTo(x + dx - 12, H); g.closePath(); g.fill(); } }
    /* 天花板燈的光錐與地上的光圈 */
    const lc = { warm: '255,226,172', cool: '200,228,255', neon: null, dim: '255,200,138' }[lt], la = (night ? 0.12 : 0.055) * (lt === 'dim' ? 1.5 : 1);
    if (lc) for (const x of lampXs(w)) { const gr = g.createLinearGradient(0, 24, 0, H); gr.addColorStop(0, 'rgba(' + lc + ',' + (la * 1.5).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + lc + ',0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - 6, 24); g.lineTo(x + 7, 24); g.lineTo(x + 62, H); g.lineTo(x - 61, H); g.closePath(); g.fill();
      const fg = g.createRadialGradient(x, 246, 2, x, 246, 58); fg.addColorStop(0, 'rgba(' + lc + ',' + (la * 1.2).toFixed(3) + ')'); fg.addColorStop(1, 'rgba(' + lc + ',0)'); g.fillStyle = fg; g.fillRect(x - 60, WALL_Y, 120, H - WALL_Y); }
    if (lt === 'neon') { const fl = still ? 1 : 0.85 + 0.15 * Math.sin(t / 700); for (const x of lampXs(w)) { const gr = g.createRadialGradient(x, 40, 2, x, 120, 130); gr.addColorStop(0, 'rgba(255,255,255,' + (0.10 * fl).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 140, 0, 280, H); } }
    /* 會發光的物件在暗的房間裡照亮周圍 */
    if (lt === 'neon' || lt === 'dim' || night) for (const o of r.objs) if (/^(neon|screen|arcade|claw|vending|lantern|lamp|jukebox|pinball|tv|kiosk|booth|dj)$/.test(o.k)) { const [x, y, ow, oh] = objBox(o), cx = x + ow / 2, cy = y + Math.min(oh / 2, 34), rad = 34 + Math.min(36, ow / 2); const gr = g.createRadialGradient(cx, cy, 2, cx, cy, rad); gr.addColorStop(0, 'rgba(190,170,255,.13)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); }
    g.restore();
    /* 光裡飄的灰塵 */
    if (!still && lc && (lt === 'warm' || lt === 'dim')) { g.fillStyle = 'rgba(255,244,214,.5)'; const xs = lampXs(w); for (let i = 0; i < xs.length * 4; i++) { const lx = xs[i % xs.length], ph = t / 4200 + i * 0.37, yy = 40 + ((ph * 190 + i * 53) % 190), spread = (yy - 24) / (H - 24) * 50, x = lx + Math.sin(ph * 3 + i) * spread; if ((i + Math.floor(t / 900)) % 3) g.fillRect(Math.round(x), Math.round(H - yy + 20), 1, 1); } }
    /* 上下壓暗一點，讓中間的人與物更清楚 */
    g.fillStyle = 'rgba(12,8,34,.10)'; g.fillRect(0, 0, w, 6); g.fillRect(0, H - 4, w, 4);
  }

  /* ---------- 角色素材 ---------- */
  const SPC = new Map(); let spcKey = '';
  function playerSprite(walking, dir, f, ex) {
    const n = N(), k0 = JSON.stringify(n.look()); if (k0 !== spcKey) { SPC.clear(); spcKey = k0; }
    let k, mk;
    if (walking && n.frame) { k = 'w' + dir + (f & 7); mk = () => n.frame('walk', VIEW, f & 7, dir); }
    else if (ex) { k = 'e' + ex; mk = () => n.doll(null, VIEW, ex); }
    else if (n.frame && !n.reduced()) { const fi = Math.floor(performance.now() / (n.idleMs || 120)) % (n.idleN || 24); k = 'i' + fi; mk = () => n.frame('idle', VIEW, fi, 'S', 'smile'); }
    else { k = 'd'; mk = () => n.doll(null, VIEW, 'smile'); }
    if (!SPC.has(k)) { let c = null; try { c = mk(); } catch (e) { c = null; } if (!c) { try { c = n.doll(null, VIEW, 'smile'); } catch (e) { c = null; } } SPC.set(k, c); }
    return SPC.get(k);
  }

  /* ---------- 介面 ---------- */
  const UI = { root: null, v: null, ri: 0, cv: null, g: null, base: null, baseKey: '', hereKey: '', px: 70, dir: 'E', step: 0, walk: null, keys: { l: 0, r: 0 }, sel: null, selNpc: null, near: null, gift: false, busy: false, raf: 0, last: 0, k: 1, exT: 0, ex: '', res: null, ns: new Map() };
  UI.expr = ex => { UI.ex = ex; clearTimeout(UI.exT); UI.exT = setTimeout(() => { UI.ex = ''; }, 2600); };
  const room = () => UI.v.rooms[UI.ri];
  const people = () => npcHere(UI.v, UI.ri);
  function h(tag, attrs, kids) { const e = document.createElement(tag); if (attrs) for (const k of Object.keys(attrs)) { const val = attrs[k]; if (val == null || val === false) continue; if (k === 'text') e.textContent = val; else if (k === 'html') e.innerHTML = val; else if (k.startsWith('on')) e.addEventListener(k.slice(2), val); else e.setAttribute(k, val === true ? '' : val); } for (const c of [].concat(kids || [])) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }
  const fine = () => window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function open(did, id) {
    build(); const v = (BY[did] || []).find(x => x.id === id); if (!v) return false;
    const l = L(), vs = VS(), n = N();
    if (!isOpen(v)) { n.sfx('error'); n.toast(v.n + '現在休息中，' + hh(v.open[0]) + ' 開門'); return true; }
    const vk = did + '/' + id;
    if (v.fee && vs.fee[vk] !== l.day) { if (l.money < v.fee) { n.sfx('error'); n.toast('入場要 ' + money(v.fee) + '，錢不夠'); return true; } l.money -= v.fee; vs.fee[vk] = l.day; n.toast('買了今天的入場券 ' + money(v.fee) + '（今天可以自由進出）'); }
    vs.v[vk] = (vs.v[vk] || 0) + 1; n.pass(5); n.log('走進' + v.n); n.save(); n.hud();
    UI.v = v; UI.ri = 0; UI.px = 70; UI.dir = 'E'; UI.walk = null; UI.keys = { l: 0, r: 0 }; UI.sel = null; UI.selNpc = null; UI.near = null; UI.gift = false; UI.busy = false; UI.res = null; UI.baseKey = ''; UI.ns.clear();
    mount(); n.sfx('door');
    return true;
  }
  function close() {
    if (!UI.root) return; cancelAnimationFrame(UI.raf); UI.raf = 0; window.removeEventListener('resize', layout); document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
    UI.root.remove(); UI.root = null; UI.v = null; UI.busy = false; N().sfx('back'); if (N().refresh) N().refresh();
  }
  function mount() {
    if (UI.root) { UI.root.remove(); window.removeEventListener('resize', layout); document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); }
    const v = UI.v, host = document.getElementById('s-city') || document.body;
    UI.root = h('section', { class: 'nv', role: 'dialog', 'aria-modal': 'true', 'aria-label': v.n });
    UI.root.innerHTML = `<header class="nv-top"><button class="nv-back btn-s px" aria-label="離開${esc(v.n)}">離開</button><div class="nv-title"><small></small><b></b></div><div class="nv-clock"><b></b><small></small></div><div class="nv-money"></div><div class="nv-stats"></div></header>
      <div class="nv-main"><div class="nv-stage"><div class="nv-room"><canvas></canvas><div class="nv-hot"></div><button class="nv-prompt px" hidden></button></div></div><aside class="nv-card px" aria-live="polite"></aside></div>`;
    host.append(UI.root);
    UI.cv = UI.root.querySelector('canvas'); UI.g = UI.cv.getContext('2d');
    UI.root.querySelector('.nv-back').addEventListener('click', close);
    UI.cv.addEventListener('click', e => { if (UI.busy) return; const r = UI.cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * room().cw; walkTo(x); if (UI.sel || UI.selNpc) { UI.sel = null; UI.selNpc = null; UI.gift = false; card(); } });
    UI.root.querySelector('.nv-prompt').addEventListener('click', e => { e.stopPropagation(); interact(); });
    window.addEventListener('resize', layout); document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp); window.addEventListener('blur', onBlur);
    cancelAnimationFrame(UI.raf); UI.last = 0; UI.lastT = 0;
    setRoom(UI.ri, 'L', true); loop(performance.now());
    setTimeout(() => { const b = UI.root && UI.root.querySelector('.nv-back'); if (b) b.focus({ preventScroll: true }); }, 30);
  }
  /* 換房間：side＝從哪一邊的門進來 */
  function setRoom(i, side, first) {
    const v = UI.v, r = v.rooms[i]; UI.ri = i; UI.px = side === 'R' ? r.cw - 80 : 70; UI.dir = side === 'R' ? 'W' : 'E'; UI.walk = null; UI.sel = null; UI.selNpc = null; UI.near = null; UI.gift = false; UI.baseKey = ''; UI.ns.clear(); if (!first) UI.res = null;
    UI.cv.width = r.cw; UI.cv.height = H; UI.g.imageSmoothingEnabled = false; UI.root.dataset.light = r.theme.light || 'warm'; UI.root.dataset.room = r.id;
    UI.root.querySelector('.nv-title small').textContent = (DCODE[v.did] || '') + ' / ' + (v.en || '') + (v.rooms.length > 1 ? '　' + (i + 1) + '/' + v.rooms.length : '');
    UI.root.querySelector('.nv-title b').textContent = i ? v.n + '・' + r.n : v.n;
    const rm = UI.root.querySelector('.nv-room'); rm.classList.remove('nv-enter'); if (!first && !N().reduced()) { void rm.offsetWidth; rm.classList.add('nv-enter'); }
    hotspots(); top(); card(); layout();
  }
  function goRoom(i) {
    const v = UI.v; if (!UI.root || i < 0 || i >= v.rooms.length || i === UI.ri) return false;
    const step = i > UI.ri ? 1 : -1; let k = UI.ri;
    while (k !== i) { k += step; if (step > 0) { const why = roomLock(v, v.rooms[k]); if (why) { N().sfx('error'); UI.res = { err: v.rooms[k].n + '：' + why }; card(); if (k - 1 !== UI.ri) setRoomKeep(k - 1); return false; } } }
    N().sfx('door'); setRoom(i, step > 0 ? 'L' : 'R'); return true;
  }
  function setRoomKeep(i) { const res = UI.res; setRoom(i, 'L'); UI.res = res; card(); }
  function onKey(e) {
    if (!UI.root || document.querySelector('.nm-game')) return;
    const tag = document.activeElement ? document.activeElement.tagName : '', key = e.key;
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (key === 'Escape') { if (UI.busy) return; if (UI.gift) { UI.gift = false; card(); } else if (UI.sel || UI.selNpc) { UI.sel = null; UI.selNpc = null; card(); } else close(); return; }
    if (UI.busy || e.metaKey || e.ctrlKey || e.altKey) return;
    if (key === 'ArrowLeft' || key === 'a' || key === 'A') { UI.keys.l = 1; UI.walk = null; e.preventDefault(); }
    else if (key === 'ArrowRight' || key === 'd' || key === 'D') { UI.keys.r = 1; UI.walk = null; e.preventDefault(); }
    else if (key === 'e' || key === 'E' || key === 'ArrowUp' || key === 'w' || key === 'W' || ((key === 'Enter' || key === ' ') && (tag === 'BODY' || tag === 'CANVAS' || tag === 'SECTION'))) { if (UI.near) { e.preventDefault(); interact(); } }
    else if (/^[1-9]$/.test(key)) { const b = UI.root.querySelectorAll('.nv-card .nv-act')[+key - 1]; if (b) { e.preventDefault(); b.click(); } }
  }
  function onKeyUp(e) { const key = e.key; if (key === 'ArrowLeft' || key === 'a' || key === 'A') UI.keys.l = 0; else if (key === 'ArrowRight' || key === 'd' || key === 'D') UI.keys.r = 0; }
  function onBlur() { UI.keys.l = 0; UI.keys.r = 0; }
  function layout() {
    if (!UI.root) return; const st = UI.root.querySelector('.nv-stage'), rm = UI.root.querySelector('.nv-room'), d = window.devicePixelRatio || 1;
    const avail = st.clientHeight - 8; let k = Math.max(1, Math.floor(avail * d / H)) / d; if (H * k > avail + 1) k = avail / H; UI.k = k;
    rm.style.width = room().cw * k + 'px'; rm.style.height = H * k + 'px';
    for (const b of UI.root.querySelectorAll('.nv-h')) place(b, JSON.parse(b.dataset.r));
    for (const st of UI.ns.values()) if (st.el && st.el.isConnected) st.el.style.left = (st.x - 20) * k + 'px';
    st.scrollLeft = Math.max(0, UI.px * k - st.clientWidth / 2); prompt();
  }
  function place(b, r) { const k = UI.k; Object.assign(b.style, { left: r[0] * k + 'px', top: r[1] * k + 'px', width: r[2] * k + 'px', height: r[3] * k + 'px' }); }
  function doorL() { return UI.ri === 0 ? { door: 'L', n: '離開' + UI.v.n, x: 30, box: room().theme.outdoor ? [4, 156, 36, 58] : [8, 102, 44, 112] } : { door: 'L', n: '回' + UI.v.rooms[UI.ri - 1].n, x: 30, box: room().theme.outdoor ? [4, 156, 36, 58] : [8, 102, 44, 112] }; }
  function doorR() { const r = room(), nx = UI.v.rooms[UI.ri + 1]; if (!nx) return null; const x0 = r.cw - 56; return { door: 'R', n: '往' + nx.n, x: x0 + 22, box: r.theme.outdoor ? [x0 + 4, 146, 50, 68] : [x0, 102, 44, 112], lock: roomLock(UI.v, nx) }; }
  function hotspots() {
    if (!UI.root) return; const v = UI.v, r = room(), box = UI.root.querySelector('.nv-hot'); box.textContent = '';
    const add = (rect, label, fn, cls) => { const b = h('button', { class: 'nv-h' + (cls ? ' ' + cls : ''), 'data-r': JSON.stringify(rect), 'aria-label': label, onclick: e => { e.stopPropagation(); if (!UI.busy) fn(); } }, [h('span', { text: label })]); box.append(b); return b; };
    const dl = doorL(); add(dl.box, dl.n, () => useDoor(dl), 'door'); if (UI.ri > 0) box.lastChild.append(h('i', { class: 'nv-dlabel l', text: '← ' + v.rooms[UI.ri - 1].n }));
    const dr = doorR(); if (dr) { add(dr.box, dr.n + (dr.lock ? '（還進不去）' : ''), () => useDoor(dr), 'door' + (dr.lock ? ' lock' : '')); box.lastChild.append(h('i', { class: 'nv-dlabel r' + (dr.lock ? ' lock' : ''), text: v.rooms[UI.ri + 1].n + ' →' })); }
    for (const o of r.objs) add(objBox(o), o.n, () => pick(o));
    for (const q of people()) { const st = nstate(q); st.el = add([st.x - 20, NFOOT - 120, 40, 120], q.p.n, () => pickNpc(q), 'npc'); st.el.append(h('i', { class: 'nv-name' + (q.kind === 'work' ? '' : ' visit'), text: q.p.n.split('・')[0] })); }
    UI.hereKey = hereKey(); if (UI.k) layout();
  }
  const hereKey = () => UI.ri + ':' + people().map(q => q.p.n).join(',') + ':' + (doorR() && doorR().lock ? 1 : 0);
  function nstate(q) { let s = UI.ns.get(q.p.n); if (!s) { s = { x: q.x, home: q.x, tx: q.x, next: performance.now() + 2500 + (hashS(q.p.n) % 5000), dir: 'S', step: 0, el: null }; UI.ns.set(q.p.n, s); } return s; }
  function useDoor(d) {
    if (d.door === 'L' && UI.ri === 0) { close(); return; }
    if (d.lock) { N().sfx('error'); UI.sel = null; UI.selNpc = null; UI.res = { err: d.n.slice(1) + '：' + d.lock }; walkTo(d.x - 26); card(); return; }
    const to = UI.ri + (d.door === 'R' ? 1 : -1); UI.sel = null; UI.selNpc = null; walkTo(d.x, () => goRoom(to)); if (Math.abs(UI.px - d.x) < 5) goRoom(to);
  }
  function pick(o) { N().sfx('click'); UI.sel = o; UI.selNpc = null; UI.gift = false; UI.res = null; const [x, , w] = objBox(o); walkTo(x + w / 2 + (UI.px < x + w / 2 ? -Math.min(30, w / 2) : Math.min(30, w / 2))); card(); }
  function pickNpc(q) { N().sfx('click'); UI.selNpc = q; UI.sel = null; UI.gift = false; UI.res = null; const s = nstate(q); s.tx = s.x; s.next = performance.now() + 9000; walkTo(s.x + (UI.px < s.x ? -36 : 36)); card(); }
  function walkTo(x, then) { x = clamp(x, 26, room().cw - 26); UI.walk = { to: x, then: then || null }; if (Math.abs(x - UI.px) < 4) { UI.walk = null; } }
  function interact() { const n = UI.near; if (!n || UI.busy) return; if (n.door) useDoor(n); else if (n.npc) pickNpc(n.npc); else pick(n.obj); }
  /* 走到旁邊時，頭上會冒出「可以互動」的提示 */
  function findNear() {
    if (UI.sel || UI.selNpc) return null; const r = room(), px = UI.px; let best = null, bd = 40;
    const test = (cx, half, mk) => { const d = Math.max(0, Math.abs(px - cx) - half); if (d < bd) { bd = d; best = mk(); } };
    for (const q of people()) { const s = nstate(q); test(s.x, 8, () => ({ npc: q, n: q.p.n.split('・')[0], x: s.x, y: NFOOT - 124 })); }
    for (const o of r.objs) { const [x, y, w] = objBox(o); test(x + w / 2, Math.min(w / 2, 26) - (o.wall ? 6 : 0), () => ({ obj: o, n: o.n, x: x + w / 2, y: Math.max(8, y - 6) })); }
    const dl = doorL(), dr = doorR(); if (px < 62) best = Object.assign(dl, { y: 96 }); if (dr && px > r.cw - 66) best = Object.assign(dr, { y: 96 });
    return best;
  }
  function prompt() {
    if (!UI.root) return; const el = UI.root.querySelector('.nv-prompt'), n = UI.near; if (!n || UI.busy) { el.hidden = true; UI.root.classList.remove('nv-pl', 'nv-pr'); return; }
    const txt = (fine() ? 'E　' : '') + (n.door ? n.n : n.npc ? '和' + n.n + '說話' : n.n); if (el.textContent !== txt) el.textContent = txt;
    /* 提示會擋到主角的臉時，改放到頭頂上 */
    const py = Math.abs(n.x - UI.px) < 52 && n.y > FOOT - VFOOT - 6 ? FOOT - VFOOT - 6 : n.y;
    const rw = UI.v.rooms[UI.ri].cw; UI.root.classList.toggle('nv-pl', !n.door && n.x < 190 && py < 170); UI.root.classList.toggle('nv-pr', !n.door && n.x > rw - 190 && py < 170); /* 靠門口時讓門上的字先讓開 */
    el.hidden = false; el.style.left = n.x * UI.k + 'px'; el.style.top = Math.max(14, py * UI.k) + 'px'; el.classList.toggle('lock', !!n.lock);
  }

  function top() {
    if (!UI.root) return; const l = L(), n = N();
    UI.root.querySelector('.nv-clock b').textContent = n.fmtMin(l.min); UI.root.querySelector('.nv-clock small').textContent = '第 ' + l.day + ' 天・' + ({ clear: '晴', rain: '雨', fog: '霧' }[l.weather] || '');
    UI.root.querySelector('.nv-money').textContent = money(l.money);
    UI.root.querySelector('.nv-stats').innerHTML = Object.keys(STAT).map(k => { const v = Math.round(l.st[k]); return `<span class="${v < 25 ? 'low' : ''}" title="${STAT[k]} ${v}"><em>${STAT[k]}</em><i style="--v:${v}%"></i><small>${v}</small></span>`; }).join('');
  }
  function progress(v) { build(); const all = v.all || v.objs, done = all.filter(o => ost(v, o).u > 0).length; return [done, all.length]; }
  /* 做一件要花時間的事：先看時鐘走一下，再出結果 */
  function busyFor(a, from) {
    const ms = N().reduced() ? 0 : clamp(380 + (a.m || 0) * 7, 480, 1150); if (!ms || !UI.root) return Promise.resolve();
    const box = UI.root.querySelector('.nv-card'), clock = h('b', { text: N().fmtMin(from) }), el = h('div', { class: 'nv-busy', role: 'status' }, [h('p', null, [h('span', { text: a.t }), h('em', { text: '⋯' })]), h('div', { class: 'nv-bar' }, [h('i')]), h('small', null, [clock, ' → ', h('b', { text: N().fmtMin((from + a.m) % 1440) }), '（' + fmtM(a.m) + '）'])]);
    el.style.setProperty('--ms', ms + 'ms'); const old = box.querySelector('.nv-res'); if (old) old.remove(); box.append(el); el.scrollIntoView({ block: 'nearest' });
    const t0 = performance.now(); return new Promise(res => { const tick = () => { const k = Math.min(1, (performance.now() - t0) / ms); clock.textContent = N().fmtMin(Math.round(from + a.m * k) % 1440); if (k < 1 && UI.root) requestAnimationFrame(tick); else res(); }; tick(); });
  }
  async function doAct(v, o, a, i) {
    if (UI.busy) return; const why = blocked(v, o, a, i);
    if (why) { N().sfx('error'); UI.res = { err: why }; card(); return; }
    UI.busy = true; prompt(); UI.root.querySelectorAll('.nv-card .nv-act').forEach(b => { b.disabled = true; });
    try { if (!a.game && a.m > 0) await busyFor(a, L().min); if (!UI.root) return;
      const r = await run(v, o, a, i); UI.res = r; if (!UI.root) return; if (r.out) floaters(r.out); top(); hotspots(); UI.baseKey = '';
      if (r.go) setTimeout(() => goScreen(r.go), 650); }
    finally { UI.busy = false; if (UI.root) card(); }
  }
  const put = (box, ...kids) => box.append(...kids.filter(k => k != null && k !== false));      // append 會把 null 印成字，先濾掉
  function card() {
    if (!UI.root) return; const box = UI.root.querySelector('.nv-card'), v = UI.v, r = room(), l = L(); box.textContent = '';
    const closed = !isOpen(v), keys = fine();
    if (UI.sel) {
      const o = UI.sel, st = ost(v, o), bestAll = o.acts.map((a, i) => VS().b[okey(v, o) + '/' + i]).filter(x => x != null);
      put(box, h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / OBJECT ' + (o.code || o.id.toUpperCase()) }),
        h('div', { class: 'nv-cn' }, [h('b', { text: o.n }), h('button', { class: 'nv-x', 'aria-label': '關閉', text: '×', onclick: () => { UI.sel = null; card(); } })]),
        o.desc ? h('p', { class: 'nv-desc', text: o.desc }) : null,
        h('div', { class: 'nv-chips' }, [o.states ? h('span', null, ['狀態 ', h('b', { text: o.states[st.s] || o.states[0] })]) : null, o.dirt ? h('span', { class: st.d >= 70 ? 'warn' : '' }, ['清潔度 ', h('b', { text: (100 - st.d) + '%' })]) : null, h('span', null, ['使用 ', h('b', { text: st.u }), ' 次']), bestAll.length ? h('span', null, ['最佳 ', h('b', { text: Math.max(...bestAll) }), ' 分']) : null]));
      const grid = h('div', { class: 'nv-acts' });
      o.acts.forEach((a, i) => { const why = blocked(v, o, a, i);
        grid.append(h('button', { class: 'nv-act px', 'aria-disabled': why ? 'true' : 'false', onclick: () => doAct(v, o, a, i) },
          [keys && i < 9 ? h('kbd', { text: i + 1, 'aria-hidden': 'true' }) : null, h('b', { text: a.t }), h('small', { text: meta(v, o, a, i) || '立即' }), why ? h('em', { text: why }) : null])); });
      put(box, grid);
    } else if (UI.selNpc) {
      const q = UI.selNpc, p = q.p, vs = VS(), fr = vs.fr[p.n] || 0, lv = frLv(fr), talked = vs.ft[p.n] === l.day, gave = vs.gt[p.n] === l.day, e = NPCS[p.n], nm = p.n.split('・');
      const lines = q.kind === 'work' ? p.lines : VLINE[q.kind].concat(p.lines), line = lines[(fr + (talked ? 1 : 0)) % lines.length], nxt = FRL[lv + 1];
      put(box, h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / PERSON' }), h('div', { class: 'nv-cn' }, [h('b', { text: nm[0] }), h('button', { class: 'nv-x', 'aria-label': '關閉', text: '×', onclick: () => { UI.selNpc = null; UI.gift = false; card(); } })]),
        h('div', { class: 'nv-chips' }, [nm[1] ? h('span', null, [h('b', { text: nm.slice(1).join('・') })]) : null, h('span', { class: 'fr' }, [h('b', { text: FRL[lv][1] }), nxt ? '　' + fr + '/' + nxt[0] : '']), h('span', null, [KIND[q.kind]])]),
        h('p', { class: 'nv-say', text: '「' + line + '」' }));
      if (UI.gift) {
        const items = Object.keys(l.inv).filter(k => l.inv[k] > 0 && ITEMS[k] && ITEMS[k].eat);
        put(box, h('p', { class: 'nv-tip', text: items.length ? '要送什麼？（只能送吃的喝的，每人每天一次）' : '背包裡沒有可以送的東西。吃的、喝的才能當禮物，去買一點吧。' }),
          h('div', { class: 'nv-acts' }, items.map(k => h('button', { class: 'nv-act px', onclick: () => {
            l.inv[k]--; vs.gt[p.n] = l.day; N().pass(5); l.st.mood = clamp(l.st.mood + 2, 0, 100); const out = [['送出 ' + itemName(k) + '×1', ''], ['心情 +2', 'good']].concat(addFr(q, 2)); N().log('送' + nm[0] + '一份' + itemName(k)); N().save(); N().hud(); N().sfx('confirm');
            const th = ['謝謝你！我正好有點餓。', '哇，給我的嗎？你人真好。', '下次換我請你。', '我會好好享用的。']; UI.gift = false; UI.res = { msg: nm[0] + '收下了' + itemName(k) + '。「' + th[(fr + k.length) % th.length] + '」', out }; floaters(out); top(); card(); } }, [h('b', { text: itemName(k) }), h('small', { text: '背包有 ' + l.inv[k] + ' 個' })])).concat([h('button', { class: 'nv-act px', onclick: () => { UI.gift = false; card(); } }, [h('b', { text: '先不送' }), h('small', { text: '回上一頁' })])])));
      } else put(box, h('div', { class: 'nv-acts' }, [
        h('button', { class: 'nv-act px', 'aria-disabled': talked ? 'true' : 'false', onclick: () => {
          if (talked) { UI.res = { msg: '「' + lines[(fr + 2) % lines.length] + '」' }; N().sfx('click'); card(); return; }
          vs.ft[p.n] = l.day; N().pass(10); l.st.mood = clamp(l.st.mood + 3, 0, 100); const out = [['心情 +3', 'good']].concat(addFr(q, 1)); N().log('和' + p.n + '聊天'); N().save(); N().hud(); N().sfx('confirm');
          UI.res = { msg: '聊了一會兒。', out }; floaters(out); top(); card(); } }, [keys ? h('kbd', { text: 1, 'aria-hidden': 'true' }) : null, h('b', { text: '聊天' }), h('small', { text: talked ? '今天聊過了・再聽一句' : '10 分・每天一次' })]),
        h('button', { class: 'nv-act px', 'aria-disabled': gave ? 'true' : 'false', onclick: () => { if (gave) { N().sfx('error'); UI.res = { err: '今天已經送過' + nm[0] + '東西了。' }; card(); return; } N().sfx('click'); UI.gift = true; UI.res = null; card(); } }, [keys ? h('kbd', { text: 2, 'aria-hidden': 'true' }) : null, h('b', { text: '送禮' }), h('small', { text: gave ? '今天送過了' : '5 分・熟悉度 +2' })]),
        h('button', { class: 'nv-act px', onclick: () => { N().sfx('click'); vs.met[p.n] = 1; N().save(); UI.res = { msg: nm[0] + '的行程：' + (e ? schedText(e) : '不太固定。') + '（已記到手機通訊錄）' }; card(); } }, [keys ? h('kbd', { text: 3, 'aria-hidden': 'true' }) : null, h('b', { text: '問行程' }), h('small', { text: '記到通訊錄' })])]));
    } else {
      const [d, t] = progress(v), here = people(), j = jobOf(v), rk = j ? rankOf(j.n) : 0, nxr = RANKS[rk + 1];
      put(box, h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / ' + (v.en || 'VENUE') }), h('div', { class: 'nv-cn' }, [h('b', { text: UI.ri ? r.n : v.n })]),
        h('p', { class: 'nv-desc', text: r.desc || v.desc || v.sub || '' }),
        h('div', { class: 'nv-chips' }, [h('span', { class: closed ? 'warn' : '' }, [closed ? '已打烊' : '營業中', ' ', h('b', { text: v.open && !(v.open[0] === 0 && v.open[1] >= 24) ? hh(v.open[0]) + '～' + hh(v.open[1]) : '全天' })]), h('span', null, ['探索 ', h('b', { text: d + '/' + t })]), v.fee ? h('span', null, ['入場 ', h('b', { text: money(v.fee) })]) : null,
          j && j.n ? h('span', { class: 'fr' }, ['資歷 ', h('b', { text: RANKS[rk][1] }), nxr ? '　' + j.n + '/' + nxr[0] : '　×' + RANKS[rk][2]]) : null, regular(v) ? h('span', { class: 'fr' }, [h('b', { text: '熟客九折' })]) : null]));
      if (v.rooms.length > 1) put(box, h('div', { class: 'nv-rooms', role: 'group', 'aria-label': '房間' }, v.rooms.map((q, i) => { const lock = i > 0 && roomLock(v, q); return h('button', { class: 'nv-rm' + (i === UI.ri ? ' on' : '') + (lock ? ' lock' : ''), 'aria-current': i === UI.ri ? 'true' : null, title: lock || null, onclick: () => { if (!UI.busy) goRoom(i); } }, [h('small', { text: (i + 1) + '' }), q.n, lock ? h('em', { text: '未開放' }) : null]); })));
      put(box, h('p', { class: 'nv-tip', text: keys ? '← → 走動，走到東西旁邊按 E 互動，數字鍵選動作，Esc 返回。有黃色小點的是還沒碰過的東西。' : '點物件看能做什麼，點地板走過去，走到門邊可以換房間。有黃色小點的是還沒碰過的東西。' }),
        here.length ? h('div', { class: 'nv-people' }, here.map(q => h('button', { class: 'btn-s px', onclick: () => pickNpc(q), text: '和' + q.p.n.split('・')[0] + '說話' }))) : null,
        h('div', { class: 'nv-objlist' }, r.objs.map(o => h('button', { class: 'nv-chip' + (ost(v, o).u ? ' done' : ''), onclick: () => pick(o), text: o.n }))));
    }
    if (UI.res) { const rs = UI.res; put(box, h('div', { class: 'nv-res' + (rs.err ? ' err' : '') + (rs.promo ? ' promo' : ''), role: 'status' }, [h('p', { text: rs.err || rs.msg || '完成了。' }), rs.out && rs.out.length ? h('div', { class: 'nv-delta' }, rs.out.map(([t, k]) => h('span', { class: k, text: t }))) : null])); const el = box.lastChild; if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' }); }
    if (closed && (UI.sel || UI.selNpc)) put(box, h('p', { class: 'nv-tip warn', text: '已經過了營業時間，可以慢慢離開。' }));
    UI.near = findNear(); prompt();
  }
  function floaters(out) {
    const rm = UI.root && UI.root.querySelector('.nv-room'); if (!rm) return;
    out.slice(0, 3).forEach(([t, k], i) => { const el = h('span', { class: 'nv-float ' + (k || ''), text: t.replace(/（.*）/, ''), 'aria-hidden': 'true' }); el.style.left = UI.px * UI.k + 'px'; el.style.top = (FOOT - VFOOT - 6) * UI.k + 'px'; el.style.animationDelay = i * 0.18 + 's'; rm.append(el); setTimeout(() => el.remove(), 1700 + i * 180); });
  }
  function goScreen(k) {
    const n = N(); close();
    if (k === 'wear') n.go('editor', { step: 'wear' }); else if (k === 'photo') n.go('photo', { from: 'city' });
    else if (k === 'starlight' && window.STARLIGHT) window.STARLIGHT.open(); else if (k === 'estate' && n.estate) n.estate(); else if (k === 'transit' && n.transit) n.transit();
  }

  function loop(now) {
    if (!UI.root) return; UI.raf = requestAnimationFrame(loop);
    const hold = !UI.busy && (UI.keys.r - UI.keys.l), moving = !!UI.walk || !!hold; let npcMove = false; for (const s of UI.ns.values()) if (Math.abs(s.tx - s.x) > 0.5) { npcMove = true; break; }
    if (!moving && !npcMove && now - UI.last < 110) return; const dt = Math.min(0.05, Math.max(0.016, (now - (UI.lastT || now)) / 1000)); UI.lastT = now; UI.last = now;
    const v = UI.v, r = room(), g = UI.g, still = N().reduced();
    /* 自己 */
    const x0 = UI.px;
    if (hold) { UI.px = clamp(UI.px + hold * 150 * dt, 26, r.cw - 26); UI.dir = hold > 0 ? 'E' : 'W'; }
    else if (UI.walk) { const w = UI.walk, dir = Math.sign(w.to - UI.px); if (dir) UI.dir = dir > 0 ? 'E' : 'W'; UI.px += dir * Math.min(Math.abs(w.to - UI.px), 150 * dt); if (Math.abs(UI.px - w.to) < 1) { UI.px = w.to; UI.walk = null; if (w.then) { w.then(); if (!UI.root) return; return; } } }
    const walked = Math.abs(UI.px - x0); if (walked > 0) { UI.step += walked; follow(); }
    UI.near = findNear(); prompt();
    /* 人來人往：每半小時重算誰在場 */
    const hk = hereKey(); if (hk !== UI.hereKey) { if (UI.selNpc && !people().some(q => q.p.n === UI.selNpc.p.n)) { UI.res = { msg: UI.selNpc.p.n.split('・')[0] + '離開了。' }; UI.selNpc = null; UI.gift = false; } hotspots(); card(); }
    const bk = v.id + '/' + r.id + ':' + Math.floor(L().min / 30) + L().weather + (doorR() && doorR().lock ? 'L' : ''); if (bk !== UI.baseKey) { UI.base = baseCanvas(v, r); UI.baseKey = bk; }
    g.drawImage(UI.base, 0, 0); ambientBack(g, r, still ? 0 : now); drawSign(g, r, now); drawObjs(g, v, r, now, UI.sel, UI.near && UI.near.obj);
    /* NPC：偶爾在自己的位置附近走兩步 */
    npcBudget = 1; const list = [];
    for (const q of people()) { const s = nstate(q);
      if (!still && UI.selNpc !== q && !(UI.selNpc && UI.selNpc.p.n === q.p.n) && now > s.next && Math.abs(s.tx - s.x) < 0.5) { s.tx = clamp(s.home + ((hashS(q.p.n + Math.floor(now / 1000)) % 57) - 28), 80, r.w - 40); s.next = now + 5000 + (hashS(q.p.n + 'n' + Math.floor(now / 1000)) % 7000); }
      const d = s.tx - s.x; let walking = false; if (Math.abs(d) > 0.5) { const mv = Math.sign(d) * Math.min(Math.abs(d), 34 * dt); s.x += mv; s.step += Math.abs(mv); s.dir = d > 0 ? 'E' : 'W'; walking = true; if (s.el) s.el.style.left = (s.x - 20) * UI.k + 'px'; }
      list.push({ q, s, walking, x: s.x, foot: NFOOT }); }
    list.push({ me: 1, x: UI.px, foot: FOOT }); list.sort((a, b) => a.foot - b.foot);
    const shiny = !r.theme.outdoor && (r.theme.floor === 'tile' || r.theme.floor === 'metal');
    for (const it of list) { g.fillStyle = 'rgba(20,12,40,.28)'; g.beginPath(); g.ellipse(it.x, it.foot + 1, 14, 3, 0, 0, 7); g.fill();
      let sp; if (it.me) sp = playerSprite(moving && walked > 0, UI.dir, Math.floor(UI.step / 8), UI.ex);
      else { const fi = (Math.floor(now / (N().idleMs || 120)) + hashS(it.q.p.n) % 24) % (N().idleN || 24);
        sp = it.walking ? npcSprite(it.q.p, 'walk', Math.floor(it.s.step / 7), it.s.dir) : still ? null : npcSprite(it.q.p, 'idle', fi - fi % 3);
        if (sp && !it.walking) it.s.last = sp; if (!sp) sp = (!it.walking && it.s.last) || npcSprite(it.q.p, 'still');
        if (UI.selNpc && UI.selNpc.p.n === it.q.p.n) { const k = (Math.sin(now / 200) + 1) / 2; P(g, it.x - 3, it.foot - VFOOT - 12 - k * 2, 6, 6, '#241B3A'); P(g, it.x - 2, it.foot - VFOOT - 11 - k * 2, 4, 4, '#3FF6FF'); } }
      if (!sp) continue; const dx = Math.round(it.x - VIEW.w / 2), dy = it.foot - VFOOT;
      if (shiny) { g.save(); g.globalAlpha = 0.13; g.translate(0, (it.foot + 2) * 2); g.scale(1, -1); g.drawImage(sp, dx, dy + 2); g.restore(); }
      g.drawImage(sp, dx, dy); }
    lightOverlay(g, r, now, still);
  }
  function follow() { const st = UI.root.querySelector('.nv-stage'), x = UI.px * UI.k, l = st.scrollLeft, w = st.clientWidth; if (x < l + w * 0.3) st.scrollLeft = x - w * 0.3; else if (x > l + w * 0.7) st.scrollLeft = x - w * 0.7; }

  /* ---------- 行政區畫面用的場所列表 ---------- */
  const THUMB = new Map();
  function thumb(v) {
    const k = v.did + '/' + v.id + ':' + Math.floor(L().min / 120); if (THUMB.has(k)) return THUMB.get(k);
    const r = v.rooms[0], c = baseCanvas(v, r), g = c.getContext('2d'); ambientBack(g, r, 0); drawSign(g, r, 0); drawObjs(g, v, r, 0, null, null); lightOverlay(g, r, 0, true);
    const t = document.createElement('canvas'); t.width = Math.round(v.w / 2); t.height = H / 2; const tg = t.getContext('2d'); tg.imageSmoothingEnabled = false; tg.drawImage(c, 0, 0, v.w, H, 0, 0, t.width, t.height);
    THUMB.set(k, t); return t;
  }
  function listEls(did) {
    build(); const out = [];
    for (const v of BY[did] || []) { const open = isOpen(v), [d, t] = progress(v), tc = thumb(v), img = document.createElement('canvas'); img.width = tc.width; img.height = tc.height; img.getContext('2d').drawImage(tc, 0, 0); img.className = 'pl-thumb'; img.setAttribute('aria-hidden', 'true');
      const j = jobOf(v), who = npcHere(v, 0).length + v.rooms.slice(1).reduce((s, r, i) => s + npcHere(v, i + 1).length, 0);
      out.push(h('button', { class: 'pl-card pl-v px' + (open ? '' : ' shut'), onclick: () => open ? openV(did, v.id) : (N().sfx('error'), N().toast(v.n + '現在休息中，' + hh(v.open[0]) + ' 開門')) },
        [img, h('span', { class: 'pl-en', text: v.en || '' }), h('b', { text: v.n }), h('small', { text: v.sub || '' }),
          h('span', { class: 'pl-row' }, [h('span', { class: 'pl-tag' + (open ? ' on' : ''), text: open ? '營業中' : '休息中・' + hh(v.open[0]) + ' 開' }), h('span', { class: 'pl-prog', text: d ? '探索 ' + d + '/' + t : '還沒去過' }), v.rooms.length > 1 ? h('span', { class: 'pl-prog', text: v.rooms.length + ' 個房間' }) : null, open && who ? h('span', { class: 'pl-prog', text: who + ' 人在' }) : null, v.fee ? h('span', { class: 'pl-prog', text: '入場 ' + money(v.fee) }) : null, j && rankOf(j.n) ? h('span', { class: 'pl-prog rank', text: RANKS[rankOf(j.n)][1] }) : null])])); }
    return out;
  }
  const openV = (did, id) => open(did, id);

  /* ---------- 背包 ---------- */
  function use(k) {
    build(); const it = ITEMS[k], l = L(); if (!it || !it.eat || !(l.inv[k] > 0)) return '';
    l.inv[k]--; const parts = [];
    for (const s of Object.keys(it.eat)) { if (!STAT[s]) continue; const b = l.st[s]; l.st[s] = clamp(it.eat[s] >= 100 ? 100 : b + it.eat[s], 0, 100); const d = Math.round(l.st[s] - b); if (d) parts.push(STAT[s] + (d > 0 ? ' +' : ' ') + d); }
    N().pass(5); N().log('用了' + it.n); N().save(); N().hud(); N().sfx('confirm');
    return '用了' + it.n + (parts.length ? '：' + parts.join('、') : '');
  }

  /* ---------- 手機：通訊錄、履歷 ---------- */
  function face(p) { const c = document.createElement('canvas'); c.width = 38; c.height = 38; c.className = 'nvp-face'; c.setAttribute('aria-hidden', 'true'); try { const sp = npcSprite(p, 'still'); npcBudget = 1; if (sp) { const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(sp, 19, 8, 38, 38, 0, 0, 38, 38); } } catch (e) { /* 略過 */ } return c; }
  function contactsEl() {
    build(); const vs = VS(), names = Object.keys(NPCS).filter(n => vs.met[n] || vs.fr[n]).sort((a, b) => (vs.fr[b] || 0) - (vs.fr[a] || 0));
    const box = h('div', { class: 'nvp' });
    if (!names.length) { box.append(h('p', { class: 'nvp-empty', text: '還沒有認識的人。走進城裡的場所，和裡面的人聊天，就會記在這裡。' })); return box; }
    box.append(h('p', { class: 'nvp-lead', text: '認識 ' + names.length + ' 人／全城 ' + Object.keys(NPCS).length + ' 人。聊天、送禮會變熟；成為「熟人」後，對方工作的地方打九折。' }));
    for (const n of names) { const e = NPCS[n], fr = vs.fr[n] || 0, lv = frLv(fr), nm = n.split('・'), nxt = FRL[lv + 1], w = whereIs(e, hour());
      box.append(h('div', { class: 'nvp-row' }, [face(e.p), h('div', { class: 'nvp-b' }, [h('b', null, [nm[0], h('em', { text: FRL[lv][1] })]), h('small', { text: (nm[1] ? nm.slice(1).join('・') + '｜' : '') + DNAME[e.v.did] + '・' + e.v.n }), h('span', { class: w ? 'on' : '', text: '現在：' + nowText(e) }), h('small', { text: schedText(e) }),
        h('div', { class: 'nvp-bar', title: '熟悉度 ' + fr }, [h('i', { style: '--v:' + Math.min(100, fr / 10 * 100) + '%' })])])])); }
    return box;
  }
  function resumeEl() {
    build(); const l = L(), vs = VS(), box = h('div', { class: 'nvp' }), sk = Object.keys(SKILL).filter(k => (l.skill || {})[k] > 0).sort((a, b) => l.skill[b] - l.skill[a]);
    const jobs = []; for (const did of Object.keys(BY)) for (const v of BY[did]) { const j = vs.job[did + '/' + v.id]; if (j && (j.n || j.e)) jobs.push([v, j]); } jobs.sort((a, b) => b[1].n - a[1].n);
    const total = jobs.reduce((s, q) => s + (q[1].e || 0), 0), n = jobs.reduce((s, q) => s + q[1].n, 0);
    box.append(h('div', { class: 'nvp-head' }, [h('small', { text: 'RESUME' }), h('b', { text: careerTitle() }), h('span', { text: '完成 ' + n + ' 次工作・累計收入 ' + money(total) })]));
    box.append(h('h4', { text: '打工資歷' }));
    if (!jobs.length) box.append(h('p', { class: 'nvp-empty', text: '還沒有工作經歷。很多場所都有能賺錢的事（每天有次數上限），做滿 ' + RANKS[1][0] + ' 次會升一級，之後收入比較高。' }));
    for (const [v, j] of jobs) { const rk = rankOf(j.n), nx = RANKS[rk + 1], prev = RANKS[rk][0];
      box.append(h('div', { class: 'nvp-row job' }, [h('div', { class: 'nvp-b' }, [h('b', null, [v.n, h('em', { text: RANKS[rk][1] })]), h('small', { text: DNAME[v.did] + '｜做了 ' + j.n + ' 次・賺了 ' + money(j.e || 0) + '・收入 ×' + RANKS[rk][2] }),
        h('div', { class: 'nvp-bar' }, [h('i', { style: '--v:' + (nx ? Math.round((j.n - prev) / (nx[0] - prev) * 100) : 100) + '%' })]), h('small', { text: nx ? '再 ' + (nx[0] - j.n) + ' 次升「' + nx[1] + '」（×' + nx[2] + '）' : '已經是最高資歷' })])])); }
    box.append(h('h4', { text: '技能' }));
    if (!sk.length) box.append(h('p', { class: 'nvp-empty', text: '還沒有練過的技能。上課、練習、打工都會累積。' }));
    else box.append(h('div', { class: 'nvp-skills' }, sk.map(k => h('span', null, [SKILL[k], h('b', { text: 'Lv' + l.skill[k] })]))));
    return box;
  }

  window.NEON_VENUES = {
    has: did => { build(); return !!(BY[did] && BY[did].length); },
    list: did => { build(); return (BY[did] || []).slice(); },
    all: () => { build(); return Object.assign({}, BY); },
    listEls, open, close, isOpen, use,
    itemName, canUse: k => { build(); return !!(ITEMS[k] && ITEMS[k].eat); }, items: () => ITEMS,
    active: () => !!UI.root, contactsEl, resumeEl, careerTitle: () => { build(); return careerTitle(); },
    npcWhere: (name, hr) => { build(); const e = NPCS[name]; if (!e) return null; const w = whereIs(e, hr == null ? hour() : hr); return w ? { did: w.v.did, vid: w.v.id, ri: w.ri, kind: w.kind } : null; },
    npcNames: () => { build(); return Object.keys(NPCS); }, npcSpec: name => roleSpec(name),
    _run: run, _blocked: blocked, _goRoom: goRoom, _roomLock: (v, i) => roomLock(v, v.rooms[i]),
    _ui: () => (UI.root ? { ri: UI.ri, room: room().id, px: UI.px, busy: UI.busy, near: UI.near ? UI.near.n : null, people: people().map(q => ({ n: q.p.n, kind: q.kind })) } : null),
    _ranks: RANKS, _frl: FRL
  };
})();
