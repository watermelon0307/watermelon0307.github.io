/* 新霓市・可以走進去的場所（場所引擎）
   讀 window.NEON_PACKS（os/neon/e/p-*.js 與加開房間 p-*-b.js），畫出像素室內、讓角色走動、點物件做事、結算時間金錢數值物品、存在 life.vs。
   也管：一間接一間的房間、NPC 的作息／熟悉度／送禮、打工資歷與加成、手機的通訊錄與履歷。
   和 NeonEntry.html 只透過 window.NNC 溝通。規格見 docs/neon-city/entry-venues.md */
(() => {
  'use strict';
  const SPR = window.NEON_SPR, MINI = window.NEON_MINI;
  const N = () => window.NNC;
  const ST = () => window.NEON_STORY || null;                       // 劇情引擎（neon/e/story.js）；沒載入時一切照舊
  const ev = o => { window.NeonWorld?.pixel?.action(o); const s = ST(); if (s && s.acted) { try { s.acted(o); } catch (e) { /* 劇情壞了也不能拖垮場所 */ } } };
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
  const rate = (k,v) => window.NeonWorld?.pixel?.rate(k,v.did) || 1;
  const costOf = (v, a) => a.cost ? Math.max(1, Math.round(a.cost * (regular(v) ? .9 : 1) * rate('price',v))) : 0;
  function addFr(q, d) {
    const vs = VS(), p = q.p, a = vs.fr[p.n] || 0, b = a + d, la = frLv(a), lb = frLv(b), out = [['熟悉度 +' + d, 'good']]; vs.fr[p.n] = b; vs.met[p.n] = 1;
    if (lb > la) { ev({ frUp: p.n, lv: lb }); const short = p.n.split('・')[0], home = NPCS[p.n] ? NPCS[p.n].v : null; out.push(['成為「' + FRL[lb][1] + '」', 'item']); N().log('和' + short + '成為' + FRL[lb][1]);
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
  const payMul = v => { const j = jobOf(v); return RANKS[rankOf(j ? j.n : 0)][2]*rate('wage',v); };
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
    if (a.cost) p.push('−' + money(costOf(v, a)) + (costOf(v, a) < a.cost ? '（優惠價）' : '')); if (a.earn) p.push('+' + money(Math.round(a.earn * payMul(v))));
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
    if (a.earn) { const jk = v.did + '/' + v.id, j = vs.job[jk] || (vs.job[jk] = { n: 0, e: 0 }), r0 = rankOf(j.n), e = Math.round(a.earn * factor * payMul(v));
      l.money += e; out.push(['+' + money(e), 'good']);
      if (rate('wage',v) > 1) out.push(['招募日 +15%', 'item']);
      if (r0 > 0) out.push(['資歷加成 ×' + RANKS[r0][2], 'item']);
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
    ev({ v, o, a, pass, score });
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
  /* ---------- 像素畫用的抖色 ---------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const by4 = (x, y) => BAYER[(x & 3) + ((y & 3) << 2)];
  /* 用有序抖色畫一條由 k0 到 k1 濃淡變化的色帶：像素畫的漸層，不用半透明 */
  function dband(g, x, y, w, h, c, k0, k1) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); if (w <= 0 || h <= 0) return;
    const s = document.createElement('canvas'); s.width = 4; s.height = h; const sg = s.getContext('2d'); sg.fillStyle = c;
    for (let j = 0; j < h; j++) { const k = k0 + (k1 - k0) * (h > 1 ? j / (h - 1) : 0); if (k <= 0) continue; for (let i = 0; i < 4; i++) if (k > by4(i, j)) sg.fillRect(i, j, 1, 1); }
    g.save(); g.translate(x, y); g.fillStyle = g.createPattern(s, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
  }
  /* 沒有反鋸齒的實心圓 */
  function pdisc(g, cx, cy, r, c) { g.fillStyle = c; cx = Math.round(cx); cy = Math.round(cy); for (let dy = -r; dy <= r; dy++) { const dx = Math.round(Math.sqrt(r * r - dy * dy)); g.fillRect(cx - dx, cy + dy, dx * 2 + 1, 1); } }
  const NEONC = ['#FF4FA8', '#3FF6FF', '#FFD23F', '#9C6BFF', '#5CFFB0', '#FF7A4A'];
  /* big＝整面戶外天空（會另外畫會動的雲與太陽月亮），小窗戶則把雲直接畫死 */
  function drawSky(g, x, y, w, h, hr, wx, seed, big, urban) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const [a, b, c] = skyColors(hr, wx), night = isNight(hr);
    /* 天空是一條一條的色帶，交界用抖色過渡 */
    const NB = big ? 11 : 7, strip = document.createElement('canvas'); strip.width = 4; strip.height = h; const sg = strip.getContext('2d');
    const col = t => (t < 0.65 ? SPR.mix(a, b, t / 0.65) : SPR.mix(b, c, (t - 0.65) / 0.35));
    for (let j = 0; j < h; j++) { const pos = j / h * NB, bi = Math.min(NB - 1, Math.floor(pos)), fr = pos - bi; sg.fillStyle = col(bi / (NB - 1)); sg.fillRect(0, j, 4, 1);
      if (fr > 0.45 && bi < NB - 1) { const k = (fr - 0.45) / 0.55; sg.fillStyle = col((bi + 1) / (NB - 1)); for (let i = 0; i < 4; i++) if (k > by4(i, j)) sg.fillRect(i, j, 1, 1); } }
    g.save(); g.translate(x, y); g.fillStyle = g.createPattern(strip, 'repeat'); g.fillRect(0, 0, w, h); g.restore();
    if (night && wx === 'clear') { const rs = rng(seed * 13 + 5); for (let i = 0; i < w / 6; i++) { const sx = x + ((rs() * w) | 0), sy = y + ((rs() * h * 0.62) | 0), k = rs();
      if (k < 0.06 && big) { P(g, sx, sy, 1, 1, '#FFFFFF'); P(g, sx - 1, sy, 3, 1, 'rgba(255,255,255,.45)'); P(g, sx, sy - 1, 1, 3, 'rgba(255,255,255,.45)'); }
      else P(g, sx, sy, 1, 1, k < 0.3 ? '#FFFFFF' : k < 0.5 ? '#FFE2AC' : k < 0.7 ? '#B9C4FF' : '#7C78B8'); } }
    if (!night && wx === 'clear' && !big) { const cw = SPR.mix(c, '#FFFFFF', 0.85), cs = SPR.mix(b, '#FFFFFF', 0.45); for (let i = 0; i < 3; i++) { const cx = x + ((i * 211 + seed * 3) % Math.max(1, w - 30)), cy = y + 10 + i * 9; P(g, cx, cy, 28, 4, cw); P(g, cx + 5, cy - 3, 15, 3, cw); P(g, cx + 10, cy - 5, 7, 2, cw); P(g, cx + 2, cy + 4, 24, 1, cs); P(g, cx + 20, cy - 2, 6, 2, cw); } }
    if (big && wx === 'clear') {                         /* 太陽／月亮：照時間從左走到右 */
      const day = hr >= 6 && hr < 18.5, k = day ? (hr - 6) / 12.5 : ((hr + 5.5) % 24) / 11.5, sx = Math.round(x + 50 + (w - 100) * k), sy = Math.round(y + 24 + 70 * Math.pow(k * 2 - 1, 2));
      const low = hr < 7.5 || hr > 16.8, sc = day ? (low ? '#FFB36B' : '#FFF3C4') : '#F4F1FF', rr = day ? 9 : 7;
      /* 光暈是一圈一圈的，不是平滑漸層 */
      pdisc(g, sx, sy, rr * 3, day ? 'rgba(255,236,180,.10)' : 'rgba(190,190,255,.07)'); pdisc(g, sx, sy, rr * 2 + 2, day ? 'rgba(255,236,180,.14)' : 'rgba(200,200,255,.09)'); pdisc(g, sx, sy, rr + 4, day ? 'rgba(255,240,196,.22)' : 'rgba(220,220,255,.13)');
      pdisc(g, sx, sy, rr, sc); if (day) { pdisc(g, sx - 1, sy - 1, rr - 3, low ? '#FFCB8C' : '#FFFBE4'); }
      else { const bg = SPR.mix(a, b, Math.min(1, (sy - y) / (h * 0.65))); pdisc(g, sx + 4, sy - 2, rr - 1, bg); P(g, sx - 5, sy + 1, 1, 2, '#CFCBEA'); P(g, sx - 3, sy + 4, 2, 1, '#CFCBEA'); P(g, sx - 6, sy - 2, 1, 1, '#CFCBEA'); }
    }
    return skyline(g, x, y, w, h, hr, wx, seed, big, urban);
  }
  /* 分層的城市天際線：越遠越淡，近的有窗格、霓虹直招牌與屋頂看板。回傳晚上會亮的東西（給會動的那層閃爍用）。
     建築的形狀只看 seed；亮幾扇窗另外用一組亂數，所以白天晚上是同一排樓。 */
  function skyline(g, x, y, w, h, hr, wx, seed, big, urban) {
    const night = isNight(hr), lit0 = night || hr >= 17.6 || hr < 6.2, sk = skyColors(hr, wx), r = rng(seed + 7), r2 = rng(seed * 3 + 11 + Math.floor(hr)), out = [];
    const base = night ? '#141031' : hr >= 16.5 || hr < 7 ? '#3B2E68' : '#566092';
    const LY = big ? [[0.66, 0.66, 26, 18, 1], [0.5, 0.42, 24, 22, 2], [0.33, 0.16, 30, 30, 3]] : [[0.6, 0.55, 14, 12, 1], [0.4, 0.22, 18, 16, 3]];
    LY.forEach(([hf, haze, bw0, bwv, lv], li) => {
      const near = lv === 3, col = SPR.mix(base, sk[2], haze), edge = SPR.mix(col, night ? '#6A5AC0' : '#FFFFFF', 0.18), dk = SPR.mix(col, '#07051A', 0.28), wc = SPR.mix(col, night ? '#05041A' : '#FFFFFF', night ? 0.3 : 0.16);
      let bx = x - ((r() * 18) | 0);
      while (bx < x + w) {
        const bw = (bw0 + r() * bwv) | 0, bh = Math.max(8, (h * hf * (0.45 + r() * 0.55)) | 0), by = y + h - bh, style = (r() * 6) | 0, sA = r(), sB = r(), sC = r(), sD = r(), sE = r(), sF = r();
        P(g, bx, by, bw, bh, col); P(g, bx, by, 1, bh, edge); P(g, bx + bw - 2, by, 2, bh, dk); P(g, bx, by, bw, 1, edge);
        if (style === 1 && bw > 14) { const iw = (bw * 0.6) | 0, ih = 5 + ((sA * 14) | 0), ix = bx + ((bw - iw) >> 1); P(g, ix, by - ih, iw, ih, col); P(g, ix, by - ih, 1, ih, edge); P(g, ix, by - ih, iw, 1, edge); P(g, ix + iw - 1, by - ih, 1, ih, dk); }
        else if (style === 2) { const ah = 6 + ((sA * 12) | 0), ax = bx + (bw >> 1); P(g, ax, by - ah, 1, ah, col); P(g, ax - 1, by - 2, 3, 2, col); if (lit0) out.push({ k: 'b', x: ax, y: by - ah - 1 }); }
        else if (style === 3 && bw > 14) { P(g, bx + 3, by - 5, 8, 5, col); P(g, bx + 2, by - 6, 10, 1, edge); P(g, bx + 4, by - 1, 1, 1, dk); P(g, bx + 9, by - 1, 1, 1, dk); }
        else if (style === 4 && bw > 10) { for (let i = 0; i < 3; i++) P(g, bx + 2 + i * 2, by - 2 - i * 2, Math.max(1, bw - 4 - i * 4), 2, col); }
        /* 窗格 */
        const lit = night ? (near ? 0.4 : 0.28) : lit0 ? 0.16 : 0, sx = near ? 4 : 3, sy = near ? 5 : 4, mode = (sB * 3) | 0;
        for (let wy = by + 3, row = 0; wy < y + h - 3; wy += sy, row++) { const rowLit = r2() < 0.45;
          for (let wx2 = bx + 2, ci = 0; wx2 < bx + bw - 3; wx2 += sx, ci++) { const q = r2(), on = lit > 0 && (mode === 1 ? rowLit && q < 0.85 : mode === 2 ? ci % 2 === 0 && q < lit * 1.8 : q < lit);
            P(g, wx2, wy, near ? 2 : 1, near ? 3 : 2, on ? (q * 97 % 1 < 0.14 ? '#FF8CC6' : q * 53 % 1 < 0.28 ? '#9FE8FF' : '#FFD98A') : wc); } }
        /* 霓虹直招牌 */
        if (urban !== false && lv > 1 && bw > 14 && sC < (near ? 0.5 : 0.22)) { const nc = NEONC[(sD * NEONC.length) | 0], sw = near ? 6 : 4, shh = Math.max(8, Math.min(bh - 8, 14 + ((sE * 22) | 0))), sx0 = bx + 2 + ((sF * (bw - sw - 4)) | 0), sy0 = by + 4, rg = rng(((sx0 * 31 + sy0) | 0) + 3);
          P(g, sx0 - 1, sy0 - 1, sw + 2, shh + 2, '#0B0920'); P(g, sx0, sy0, sw, shh, lit0 ? SPR.mix(nc, '#170E30', 0.74) : SPR.mix(col, '#10101E', 0.4));
          for (let gy = sy0 + 1; gy < sy0 + shh - 3; gy += 5) for (let k = 0; k < (sw - 2) * 3; k++) if (rg() < 0.58) P(g, sx0 + 1 + (k % (sw - 2)), gy + ((k / (sw - 2)) | 0), 1, 1, lit0 ? nc : SPR.mix(nc, col, 0.62));
          if (lit0) out.push({ k: 's', x: sx0, y: sy0, w: sw, h: shh, c: nc }); }
        /* 屋頂看板 */
        if (urban !== false && near && bw > 24 && sC > 0.68) { const bwid = 18, bhh = 10, bx0 = bx + ((bw - bwid) >> 1), by0 = by - bhh - 3, nc = NEONC[(sD * NEONC.length) | 0];
          P(g, bx0 + 3, by0 + bhh, 1, 3, dk); P(g, bx0 + bwid - 4, by0 + bhh, 1, 3, dk); P(g, bx0 - 1, by0 - 1, bwid + 2, bhh + 2, '#0B0920'); P(g, bx0, by0, bwid, bhh, lit0 ? SPR.mix(nc, '#140C2C', 0.6) : SPR.mix(col, '#1E1E36', 0.45));
          P(g, bx0 + 2, by0 + 2, 8, 1, lit0 ? '#FFFFFF' : wc); P(g, bx0 + 2, by0 + 4, 13, 1, lit0 ? nc : wc); P(g, bx0 + 2, by0 + 6, 6, 1, lit0 ? nc : wc); P(g, bx0 + 12, by0 + 6, 4, 2, lit0 ? SPR.mix(nc, '#FFFFFF', 0.5) : wc);
          if (lit0) out.push({ k: 'v', x: bx0, y: by0, w: bwid, h: bhh, c: nc }); }
        bx += bw + (near ? ((r() * 5) | 0) : 1 + ((r() * 3) | 0));
      }
      if (big && li < LY.length - 1) { const hh = (h * hf * 0.5) | 0; dband(g, x, y + h - hh, w, hh, sk[2], 0, night ? 0.3 : 0.55); }      /* 層與層之間的霧 */
    });
    return out;
  }
  const lampXs = w => { const a = []; for (let x = 80; x < w - 30; x += 160) a.push(x); return a; };
  /* 地板：靠近鏡頭的一排比較寬（一點點透視），每種材質有自己的紋理 */
  const FROWS = [0, 6, 13, 21, 30, 41, 53];
  function drawFloor(g, w, th) {
    const fc = th.floor === 'grass' ? th.fc || '#5FAF6A' : th.floor === 'sand' ? th.fc || '#E8D4A0' : th.floor === 'water' ? th.fc || '#3A8AC8' : th.fc || '#9A765C', y0 = WALL_Y, hgt = H - WALL_Y, yE = H - 3;
    P(g, 0, y0, w, hgt, fc);
    const d2 = sh(fc, -0.22), d1 = sh(fc, -0.11), l1 = sh(fc, 0.12), l2 = sh(fc, 0.26), rd = rng(Math.round(w * 7 + fc.charCodeAt(1) * 13 + fc.charCodeAt(3)));
    const rowsOf = fn => { for (let k = 0; k < FROWS.length - 1; k++) fn(y0 + FROWS[k], FROWS[k + 1] - FROWS[k], k); };
    switch (th.floor) {
      case 'wood': rowsOf((y, rh, k) => { const len = 64 + k * 12;
        for (let x = -((k * 41) % len); x < w; x += len) { const tn = rd(), pc = tn < 0.26 ? d1 : tn > 0.82 ? sh(fc, 0.07) : fc; P(g, x, y, len, rh, pc); P(g, x, y, 1, rh, d2);
          P(g, x + 5 + rd() * 18, y + 2 + ((rd() * Math.max(1, rh - 3)) | 0), 10 + rd() * 24, 1, sh(pc, -0.09)); if (rd() < 0.4) P(g, x + 26 + rd() * 20, y + 1 + ((rd() * Math.max(1, rh - 2)) | 0), 12 + rd() * 10, 1, sh(pc, 0.1));
          if (rd() < 0.16 && rh > 6) { const kx = x + 8 + rd() * (len - 22), ky = y + 2 + ((rd() * (rh - 5)) | 0); P(g, kx, ky, 3, 2, d2); P(g, kx + 1, ky, 1, 1, sh(d2, -0.25)); P(g, kx - 1, ky + 2, 5, 1, sh(pc, -0.07)); }
          P(g, x + 2, y + rh - 2, 1, 1, d2); P(g, x + len - 2, y + rh - 2, 1, 1, d2); }
        P(g, 0, y, w, 1, d2); if (rh > 6) P(g, 0, y + 1, w, 1, 'rgba(255,255,255,.07)'); }); break;
      case 'tile': rowsOf((y, rh, k) => { for (let x = 0, i = 0; x < w; x += 28, i++) { const alt = (i + k) % 2; P(g, x, y, 28, rh, alt ? fc : sh(fc, -0.055)); P(g, x + 1, y + 1, 26, 1, l1); P(g, x + 1, y + 2, 1, rh - 2, sh(fc, 0.06)); if (rh > 7) { P(g, x + 3, y + 3, 3, 1, l2); P(g, x + 3, y + 4, 1, 1, l2); } P(g, x, y, 1, rh, d2); if (rd() < 0.05 && rh > 7) { P(g, x + 8, y + 3, 6, 1, d1); P(g, x + 13, y + 4, 4, 1, d1); } }
        P(g, 0, y, w, 1, d2); }); break;
      case 'carpet': for (let y = y0; y < H; y += 2) for (let x = (y >> 1) % 2 * 2; x < w; x += 4) P(g, x, y, 1, 1, d1); for (let y = y0 + 1; y < H; y += 4) for (let x = 1 + (y % 8 ? 0 : 2); x < w; x += 8) P(g, x, y, 1, 1, l1);
        P(g, 0, y0 + 5, w, 1, d2); P(g, 0, y0 + 7, w, 1, sh(fc, 0.16)); P(g, 0, yE - 5, w, 1, d2); for (let x = 4; x < w; x += 12) { P(g, x, y0 + 10, 3, 1, l2); P(g, x + 1, y0 + 9, 1, 3, l2); P(g, x + 6, yE - 9, 3, 1, d2); P(g, x + 7, yE - 10, 1, 3, d2); } break;
      case 'concrete': for (let i = 0; i < w * 0.5; i++) P(g, (rd() * w) | 0, y0 + ((rd() * hgt) | 0), rd() < 0.3 ? 2 : 1, 1, rd() < 0.6 ? d1 : l1);
        for (let i = 0; i < w / 110; i++) dband(g, (rd() * (w - 40)) | 0, y0 + 6 + ((rd() * (hgt - 18)) | 0), 22 + rd() * 30, 4 + ((rd() * 5) | 0), d1, 0.5, 0.1);
        for (let x = 100; x < w; x += 190) { P(g, x, y0, 1, hgt, d2); P(g, x + 1, y0, 1, hgt, 'rgba(255,255,255,.08)'); } P(g, 0, y0 + 24, w, 1, d1);
        for (let i = 0; i < w / 140; i++) { let cx = (rd() * w) | 0, cy = y0 + 8 + ((rd() * 34) | 0); for (let s = 0; s < 5; s++) { const sw = 2 + ((rd() * 5) | 0); P(g, cx, cy, sw, 1, d2); cx += sw - 1; cy += rd() < 0.5 ? 1 : 0; } } break;
      case 'stone': rowsOf((y, rh, k) => { const len = 30 + k * 4; for (let x = -((k * 17) % len); x < w; x += len) { const tn = rd(), pc = tn < 0.22 ? d1 : tn > 0.8 ? sh(fc, 0.08) : fc; P(g, x, y, len, rh, pc); P(g, x + 1, y + 1, len - 2, 1, sh(pc, 0.12)); P(g, x, y, 1, rh, d2); if (rd() < 0.2 && rh > 5) P(g, x + 5 + rd() * (len - 12), y + 3 + ((rd() * (rh - 5)) | 0), 3, 1, sh(pc, -0.14)); if (rd() < 0.06) { P(g, x + 4, y + rh - 2, 2, 1, '#6FAF62'); P(g, x + 5, y + rh - 3, 1, 1, '#8FCF7A'); } }
        P(g, 0, y, w, 1, d2); }); break;
      case 'grass': for (let i = 0; i < w / 70; i++) dband(g, (rd() * (w - 60)) | 0, y0 + 4 + ((rd() * (hgt - 18)) | 0), 40 + rd() * 50, 6 + ((rd() * 7) | 0), d1, 0.55, 0.1);
        for (let i = 0; i < w * 0.9; i++) { const x = (rd() * w) | 0, yy = (rd() * hgt) | 0, tall = 1 + ((yy / hgt * 3.2) | 0), q = rd(); P(g, x, y0 + yy - tall + 1, 1, tall, q < 0.5 ? d2 : q < 0.8 ? l1 : l2); if (tall > 2 && q > 0.6) P(g, x + 1, y0 + yy - tall + 2, 1, 1, l1); }
        for (let i = 0; i < w / 22; i++) { const x = (rd() * w) | 0, y = y0 + 8 + ((rd() * (hgt - 14)) | 0), c = ['#FFFFFF', '#FFD86B', '#FF8FB8', '#B8A4FF'][i % 4]; P(g, x, y, 2, 2, c); P(g, x + (i % 2), y + (i % 2 ? 0 : 1), 1, 1, sh(c, -0.2)); P(g, x, y + 2, 1, 2, d2); }
        P(g, 0, y0, w, 2, sh(fc, -0.28)); for (let x = 0; x < w; x += 3) if (rd() < 0.5) P(g, x, y0 - 1 - (rd() < 0.3 ? 1 : 0), 1, 2, sh(fc, -0.16)); break;
      case 'sand': for (let i = 0; i < w * 0.5; i++) P(g, (rd() * w) | 0, y0 + ((rd() * hgt) | 0), 1, 1, rd() < 0.5 ? d1 : l2);
        for (let i = 0; i < w / 26; i++) { const x = (rd() * w) | 0, y = y0 + 6 + ((rd() * (hgt - 12)) | 0), len = 8 + ((rd() * 14) | 0); P(g, x, y, len, 1, d1); P(g, x + 2, y + 1, len - 3, 1, l1); }
        for (let i = 0; i < w / 80; i++) { const x = (rd() * w) | 0, y = y0 + 14 + ((rd() * 30) | 0); P(g, x, y, 4, 2, '#F8F0E4'); P(g, x + 1, y - 1, 2, 1, '#F8F0E4'); P(g, x + 1, y + 1, 1, 1, '#E4A8B4'); P(g, x, y + 2, 4, 1, d1); } break;
      case 'metal': rowsOf((y, rh, k) => { const len = 44 + k * 6; for (let x = -((k * 23) % len); x < w; x += len) { P(g, x, y, 1, rh, d2); P(g, x + 1, y, 1, rh, 'rgba(255,255,255,.10)'); P(g, x + 3, y + 2, 1, 1, l2); P(g, x + len - 3, y + 2, 1, 1, l2); if (rh > 7) { P(g, x + 3, y + rh - 2, 1, 1, l2); P(g, x + len - 3, y + rh - 2, 1, 1, l2); } if (rd() < 0.3) P(g, x + 8 + rd() * (len - 26), y + 2 + ((rd() * Math.max(1, rh - 3)) | 0), 8 + rd() * 10, 1, rd() < 0.5 ? l1 : d1); }
        P(g, 0, y, w, 1, d2); P(g, 0, y + 1, w, 1, 'rgba(255,255,255,.08)'); });
        for (let x = 0; x < w; x += 8) { P(g, x, y0 + 1, 4, 1, '#E8B63A'); P(g, x + 1, y0 + 2, 4, 1, '#E8B63A'); P(g, x + 2, y0 + 3, 4, 1, '#E8B63A'); P(g, x + 4, y0 + 1, 4, 1, '#2A2440'); P(g, x + 5, y0 + 2, 4, 1, '#2A2440'); P(g, x + 6, y0 + 3, 4, 1, '#2A2440'); } break;
      case 'water': for (let i = 0; i < w / 9; i++) { const x = (rd() * w) | 0, y = y0 + 4 + ((rd() * (hgt - 8)) | 0), len = 6 + ((rd() * 10) | 0); P(g, x, y, len, 1, l1); P(g, x + 2, y + 1, len - 4, 1, d1); } break;
      default: rowsOf((y, rh) => { P(g, 0, y, w, 1, d1); });
    }
    P(g, 0, y0, w, 1, sh(fc, -0.38));
    /* 舞台前緣：一條亮邊加一條厚度 */
    if (th.floor !== 'water') { P(g, 0, yE - 1, w, 1, sh(fc, 0.18)); P(g, 0, yE, w, 3, sh(fc, -0.42)); P(g, 0, yE, w, 1, sh(fc, -0.28)); }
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
    P(g, 0, 0, w, WALL_Y, wall); const d = sh(wall, -0.075), d2 = sh(wall, -0.16), lt = sh(wall, 0.09), rd = rng(hashS(((r && r.id) || 'x') + w) % 9973), TOP = 12, MID = 148;
    switch (th.deco) {
      case 'stripe': for (let x = 0; x < w; x += 16) { P(g, x, 0, 6, MID, d); P(g, x + 6, 0, 1, MID, lt); P(g, x - 1, 0, 1, MID, d2); }
        for (let y = TOP + 6, k = 0; y < MID - 6; y += 18, k++) for (let x = 10 + (k % 2) * 8; x < w; x += 16) { P(g, x + 1, y, 1, 3, lt); P(g, x, y + 1, 3, 1, lt); } break;
      case 'brick': for (let y = TOP, k = 0; y < MID; y += 8, k++) { for (let x = -((k % 2) * 11); x < w; x += 22) { const q = rd(), bc = q < 0.16 ? lt : q < 0.34 ? d : q > 0.94 ? d2 : wall; P(g, x, y, 21, 7, bc); P(g, x, y, 21, 1, sh(bc, 0.1)); if (q > 0.5 && q < 0.56) { P(g, x + 15, y + 5, 5, 2, d2); P(g, x + 18, y + 4, 2, 1, d2); } if (q > 0.6 && q < 0.66) P(g, x + 4, y + 3, 6, 1, sh(bc, -0.1)); P(g, x + 21, y, 1, 8, d2); } P(g, 0, y + 7, w, 1, d2); } break;
      case 'panel': for (let x = 10; x < w - 40; x += 64) { P(g, x, 24, 54, 112, d2); P(g, x + 1, 25, 52, 110, wall); P(g, x + 1, 25, 52, 1, lt); P(g, x + 1, 25, 1, 110, lt); P(g, x + 4, 28, 46, 104, d); P(g, x + 5, 29, 44, 102, wall); P(g, x + 5, 131, 44, 1, lt); P(g, x + 49, 29, 1, 103, lt); dband(g, x + 5, 118, 44, 13, d, 0, 0.45); } break;
      case 'tile': for (let y = TOP; y < MID; y += 12) for (let x = 0; x < w; x += 12) { const q = rd(); if (q < 0.08) P(g, x, y, 12, 12, q < 0.04 ? d : lt); P(g, x + 1, y + 1, 10, 1, lt); P(g, x + 1, y + 2, 1, 9, 'rgba(255,255,255,.10)'); P(g, x, y, 12, 1, d2); P(g, x, y, 1, 12, d2); if (q > 0.985) { P(g, x + 3, y + 4, 4, 1, d2); P(g, x + 6, y + 5, 3, 1, d2); } } break;
      case 'wood': for (let x = 0; x < w; x += 11) { const q = rd(); if (q < 0.3) P(g, x, 0, 11, MID, q < 0.14 ? d : sh(wall, 0.04)); P(g, x, 0, 1, MID, d2); P(g, x + 1, 0, 1, MID, lt); for (let k = 0; k < 3; k++) P(g, x + 3 + ((rd() * 6) | 0), TOP + ((rd() * (MID - 30)) | 0), 1, 6 + ((rd() * 16) | 0), d); if (q > 0.86) { const ky = TOP + 20 + ((rd() * 90) | 0); P(g, x + 4, ky, 3, 4, d2); P(g, x + 5, ky + 1, 1, 2, sh(d2, -0.2)); } } break;
      case 'glass': { const hr = hour(); for (let x = 30; x < w - 60; x += 140) { P(g, x - 4, 17, 128, 118, '#241B3A'); P(g, x - 3, 18, 126, 116, trim); P(g, x - 3, 18, 126, 1, sh(trim, 0.3)); drawSky(g, x, 21, 120, 110, hr, L().weather, x); P(g, x + 59, 21, 2, 110, trim); P(g, x, 75, 120, 1, sh(trim, -0.1)); P(g, x + 4, 24, 3, 40, 'rgba(255,255,255,.28)'); P(g, x + 9, 24, 1, 24, 'rgba(255,255,255,.18)'); P(g, x + 64, 24, 2, 30, 'rgba(255,255,255,.16)'); P(g, x - 5, 134, 130, 3, sh(trim, -0.2)); P(g, x - 5, 134, 130, 1, sh(trim, 0.25)); } break; }
      case 'aqua': { /* 水族大玻璃：一格一格的水景，魚在 ambientBack 裡游 */
        const top = th.c1 || '#2A7AB8', deep = th.c2 || '#0A2A52';
        for (let x = 30; x < w - 60; x += 140) { P(g, x - 4, 17, 128, 118, '#241B3A'); P(g, x - 3, 18, 126, 116, trim); P(g, x - 3, 18, 126, 1, sh(trim, 0.3));
          for (let k = 0; k < 8; k++) { P(g, x, 21 + k * 14, 120, 14, SPR.mix(top, deep, k / 8)); if (k < 7) dband(g, x, 21 + k * 14 + 8, 120, 6, SPR.mix(top, deep, (k + 1) / 8), 0.1, 0.9); }
          for (let i = 0; i < 4; i++) { const rx = x + 14 + i * 30 + (x % 17); for (let yy = 0; yy < 100; yy += 2) { const xx = rx - Math.round(yy * 0.18); if (xx > x && xx + 7 < x + 120) dband(g, xx, 21 + yy, 7, 2, '#BEEBFF', 0.22 * (1 - yy / 110), 0.2 * (1 - yy / 110)); } }
          P(g, x, 121, 120, 10, SPR.mix(deep, '#C8B48A', 0.22)); P(g, x, 121, 120, 1, SPR.mix(deep, '#E8D8B0', 0.3)); for (let i = 0; i < 9; i++) { const sx = x + 4 + ((i * 29 + x) % 112), hh = 4 + (i * 5 + x) % 12; if (i % 3 === 0) { P(g, sx, 131 - hh, 2, hh, '#E86A8A'); P(g, sx - 2, 131 - hh + 2, 2, 3, '#E86A8A'); P(g, sx + 2, 131 - hh + 4, 2, 3, '#E86A8A'); P(g, sx, 131 - hh, 1, 1, '#FFB0C4'); } else if (i % 3 === 1) { P(g, sx, 131 - hh, 1, hh, '#3FA37A'); P(g, sx + 2, 131 - hh + 3, 1, hh - 3, '#4FB98A'); } else { P(g, sx - 3, 127, 8, 4, SPR.mix(deep, '#8A90A8', 0.5)); P(g, sx - 2, 126, 5, 1, SPR.mix(deep, '#B0B8C8', 0.5)); } }
          P(g, x + 4, 24, 3, 40, 'rgba(255,255,255,.22)'); P(g, x + 9, 24, 1, 22, 'rgba(255,255,255,.16)'); }
        break; }
      default: for (let i = 0; i < w * 0.35; i++) { const x = (rd() * w) | 0, y = TOP + ((rd() * (MID - TOP - 2)) | 0); P(g, x, y, 2 + ((rd() * 7) | 0), 1, rd() < 0.6 ? d : lt); } for (let x = 0; x < w; x += 120) { P(g, x, 0, 1, MID, d); P(g, x + 1, 0, 1, MID, 'rgba(255,255,255,.05)'); }
    }
    if (r && th.deco !== 'glass' && th.deco !== 'panel' && th.deco !== 'aqua') wallDecor(g, r, w);
    /* 天花板與線板 */
    const ceil = sh(wall, -0.3); P(g, 0, 0, w, 9, ceil); for (let x = 0; x < w; x += 48) P(g, x, 0, 1, 9, sh(ceil, -0.2)); P(g, 0, 9, w, 1, sh(ceil, -0.3)); P(g, 0, 10, w, 2, sh(wall, -0.14)); P(g, 0, 10, w, 1, sh(wall, 0.1));
    /* 工業感的房間：天花板下面走線槽與電纜，接線盒上有指示燈（會閃的那顆畫在動態層） */
    const tech = th.deco !== 'glass' && th.deco !== 'aqua' && (th.light === 'neon' || th.light === 'cool' || th.deco === 'brick' || th.floor === 'concrete' || th.floor === 'metal'); const leds = [];
    if (tech && r) { const pc = '#3B3556'; P(g, 0, 13, w, 3, '#1E1836'); P(g, 0, 13, w, 1, '#6A6290'); P(g, 0, 14, w, 1, pc);
      for (let x = 34; x < w; x += 68) { P(g, x, 12, 3, 5, '#1E1836'); P(g, x + 1, 12, 1, 4, '#8A82B0'); }
      for (let x = 0, k = 0; x < w; x += 68, k++) { for (let i = 0; i < 68; i += 2) { const sag = Math.round(3 * (1 - Math.pow((i - 34) / 34, 2))); P(g, x - 34 + i, 17 + sag, 2, 1, '#151028'); } }
      for (let x = 150 + ((rd() * 60) | 0); x < w - 60; x += 240 + ((rd() * 80) | 0)) { P(g, x, 11, 11, 8, '#151028'); P(g, x + 1, 12, 9, 6, '#4A4470'); P(g, x + 1, 12, 9, 1, '#7A72A0'); P(g, x + 3, 15, 2, 1, '#151028'); leds.push([x + 7, 15, rd() < 0.5 ? '#5CFFB0' : '#FF5C7A']); } }
    if (r) r._led = leds;
    /* 腰牆：飾板與腰線 */
    P(g, 0, 150, w, WALL_Y - 150, wall2); const w2d = sh(wall2, -0.14), w2l = sh(wall2, 0.1);
    for (let x = 4; x < w; x += 44) { P(g, x, 156, 36, WALL_Y - 168, w2d); P(g, x + 1, 157, 34, WALL_Y - 170, wall2); P(g, x + 1, WALL_Y - 14, 34, 1, w2l); P(g, x + 35, 157, 1, WALL_Y - 170, w2l); }
    P(g, 0, MID, w, 3, trim); P(g, 0, MID, w, 1, sh(trim, 0.3)); P(g, 0, MID + 2, w, 1, sh(trim, -0.25)); dband(g, 0, 151, w, 3, sh(wall2, -0.3), 0.7, 0.15);
    P(g, 0, WALL_Y - 7, w, 7, trim); P(g, 0, WALL_Y - 7, w, 1, sh(trim, 0.32)); P(g, 0, WALL_Y - 2, w, 2, sh(trim, -0.25));
    /* 天花板燈：暖光是吊燈、冷光是嵌燈、霓虹是燈管 */
    const lt2 = th.light || 'warm', lc = { warm: '#FFE2AC', cool: '#DCF0FF', neon: th.c || '#FF8CC6', dim: '#FFC88A' }[lt2];
    for (const x of lampXs(w)) {
      if (lt2 === 'cool') { P(g, x - 15, 9, 31, 5, '#1E1836'); P(g, x - 14, 10, 29, 3, lc); P(g, x - 14, 10, 29, 1, '#FFFFFF'); P(g, x - 5, 10, 1, 3, '#B8CCE0'); P(g, x + 5, 10, 1, 3, '#B8CCE0'); }
      else if (lt2 === 'neon') { P(g, x - 13, 12, 2, 6, '#1E1836'); P(g, x + 12, 12, 2, 6, '#1E1836'); P(g, x - 14, 17, 29, 4, '#1E1836'); P(g, x - 12, 18, 25, 2, lc); P(g, x - 10, 18, 21, 1, SPR.mix(lc, '#FFFFFF', 0.6)); }
      else { P(g, x, 10, 1, 7, '#241B3A'); P(g, x - 3, 16, 7, 2, '#241B3A'); P(g, x - 6, 18, 13, 2, '#3B3556'); P(g, x - 9, 20, 19, 3, '#3B3556'); P(g, x - 8, 20, 17, 1, '#6A6290'); P(g, x - 9, 22, 19, 1, '#241B3A'); P(g, x - 6, 23, 13, 2, lc); P(g, x - 4, 23, 9, 1, SPR.mix(lc, '#FFFFFF', 0.6)); P(g, x - 3, 25, 7, 1, sh(lc, -0.1)); }
    }
  }
  function drawOutdoor(g, w, th, r) {
    const hr = hour(), wx = L().weather, night = isNight(hr), sea = th.floor === 'sand' || th.floor === 'water', park = th.floor === 'grass', urban = !sea && !park;
    r._sky = drawSky(g, 0, 0, w, urban ? WALL_Y - 8 : WALL_Y, hr, wx, (r.id.length * 31 + (r.n || '').length * 7) % 200, true, !sea);
    if (sea) { const sc = th.wall2 || '#3A7AC0', top = 176, s0 = night ? sh(sc, -0.4) : sc; P(g, 0, top, w, WALL_Y - top, s0); P(g, 0, top, w, 1, sh(s0, 0.35));
      for (let y = top + 2, k = 0; y < WALL_Y; y += 4, k++) dband(g, 0, y, w, 2, sh(s0, 0.3), 0.08 + k * 0.05, 0.04 + k * 0.04);
      const rd = rng(w + 3); for (let i = 0; i < w / 14; i++) { const x = (rd() * w) | 0, y = top + 3 + ((rd() * (WALL_Y - top - 6)) | 0), len = 4 + ((rd() * 9) | 0); P(g, x, y, len, 1, night ? '#8C90D8' : '#DFF2FF'); }
      if (th.floor === 'sand') { for (let x = 0; x < w; x += 2) { const hgt = 2 + Math.round(Math.sin(x / 23) * 1.5 + Math.sin(x / 7)); P(g, x, WALL_Y - hgt, 2, hgt, '#F6F2FF'); P(g, x, WALL_Y - hgt - 1, 2, 1, night ? '#9C9CD8' : '#FFFFFF'); } } }
    else if (park) { const hc = th.wall2 || '#4FA36B', sk = skyColors(hr, wx)[2], far = SPR.mix(hc, sk, 0.55), mid = SPR.mix(hc, sk, 0.25);
      for (let x = 0; x < w; x += 2) { const hgt = Math.round(24 + Math.sin(x / 61 + 1) * 9 + Math.sin(x / 19) * 3); P(g, x, WALL_Y - hgt, 2, hgt, far); P(g, x, WALL_Y - hgt, 2, 1, SPR.mix(far, '#FFFFFF', 0.18)); }
      const rd = rng(r.id.length * 53 + 3);
      for (let x = 6 + rd() * 30; x < w; x += 16 + rd() * 30) { const tx = Math.round(x), hgt = Math.round(22 + Math.sin(tx / 61 + 1) * 9), ty = WALL_Y - hgt - 2, s = 5 + ((rd() * 4) | 0); pdisc(g, tx, ty - s + 2, s, mid); pdisc(g, tx - 2, ty - s, s - 2, SPR.mix(mid, '#FFFFFF', 0.12)); P(g, tx, ty, 1, 5, sh(mid, -0.3)); }
      for (let x = 0; x < w; x += 2) { const hgt = Math.round(9 + Math.sin(x / 37) * 5 + Math.sin(x / 11) * 2); P(g, x, WALL_Y - hgt, 2, hgt, hc); P(g, x, WALL_Y - hgt, 2, 1, sh(hc, 0.16)); }
      for (let x = 20 + rd() * 50; x < w - 20; x += 70 + rd() * 110) { const tx = Math.round(x), ty = WALL_Y - 12, lf = sh(hc, -0.22); P(g, tx + 5, ty - 2, 2, 10, sh(hc, -0.5)); pdisc(g, tx + 6, ty - 10, 7, lf); pdisc(g, tx + 1, ty - 6, 5, lf); pdisc(g, tx + 11, ty - 6, 5, lf); pdisc(g, tx + 4, ty - 12, 4, sh(hc, 0.06)); P(g, tx + 2, ty - 13, 3, 1, sh(hc, 0.24)); P(g, tx + 9, ty - 8, 2, 1, sh(hc, 0.2)); }
      dband(g, 0, WALL_Y - 8, w, 8, sh(hc, -0.3), 0.05, 0.4); }
    else { /* 市區：遠樓前面是一道矮牆與欄杆，牆上有管線與小燈箱 */
      const wc = th.wall2 || '#3A3458', top = WALL_Y - 26, d = sh(wc, -0.2), rd = rng(r.id.length * 53 + 3);
      P(g, 0, top, w, 26, wc); P(g, 0, top, w, 2, sh(wc, 0.22)); P(g, 0, top + 2, w, 1, d); for (let x = 0; x < w; x += 20) P(g, x, top + 3, 1, 23, d); for (let i = 0; i < w / 30; i++) P(g, (rd() * w) | 0, top + 5 + ((rd() * 18) | 0), 3 + ((rd() * 6) | 0), 1, rd() < 0.5 ? d : sh(wc, 0.1));
      P(g, 0, top + 14, w, 2, '#1E1836'); P(g, 0, top + 14, w, 1, '#6A6290'); for (let x = 30; x < w; x += 76) { P(g, x, top + 12, 3, 6, '#1E1836'); P(g, x + 1, top + 12, 1, 5, '#8A82B0'); }
      for (let x = 12; x < w; x += 12) P(g, x, top - 9, 1, 9, '#2A2444'); P(g, 0, top - 10, w, 2, '#3B3556'); P(g, 0, top - 10, w, 1, '#7A72A0'); P(g, 0, top - 5, w, 1, '#2A2444');
      dband(g, 0, top + 20, w, 6, '#0E0A22', 0.05, 0.5); }
    if (th.trim && !urban) { P(g, 0, WALL_Y - 4, w, 4, th.trim); P(g, 0, WALL_Y - 4, w, 1, sh(th.trim, 0.3)); for (let x = 20; x < w; x += 46) { P(g, x, WALL_Y - 13, 2, 9, sh(th.trim, -0.2)); P(g, x, WALL_Y - 13, 1, 9, sh(th.trim, 0.2)); } P(g, 0, WALL_Y - 13, w, 2, sh(th.trim, -0.1)); P(g, 0, WALL_Y - 13, w, 1, sh(th.trim, 0.25)); }
    else if (th.trim) { P(g, 0, WALL_Y - 3, w, 3, th.trim); P(g, 0, WALL_Y - 3, w, 1, sh(th.trim, 0.3)); }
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
  function drawObjs(g, v, r, t, sel, near, plain) {
    const env = { min: L().min, sky: (g2, x, y, w, h) => drawSky(g2, x, y, w, h, hour(), L().weather, x) };
    const list = r.objs.slice().sort((a, b) => (b.wall - a.wall) || (b.h - a.h));
    for (const o of list) { const [x, y, w, h] = objBox(o), st = ost(v, o);
      if (!o.wall) { g.fillStyle = 'rgba(16,9,40,.36)'; g.fillRect(x + 3, BASE, w - 6, 2); for (let i = x + 1; i < x + w - 1; i += 2) { g.fillRect(i, BASE - 1, 1, 1); g.fillRect(i + 1, BASE + 2, 1, 1); } for (let i = x + 5; i < x + w - 5; i += 4) g.fillRect(i, BASE + 3, 1, 1); }       /* 接地的影子：實心一條，上下用點陣收邊 */
      else if (!r.theme.outdoor) { g.fillStyle = 'rgba(16,9,40,.22)'; g.fillRect(x + 2, y + h, w, 2); g.fillRect(x + w, y + 2, 2, h); }
      SPR.draw(g, o.k, x, y, w, h, { c: o.c, c2: o.c2, txt: o.txt, water: o.water, s: o.states ? st.s : undefined, dirt: o.dirt ? st.d : null }, t, env);
      if (sel === o) { const k = (Math.sin(t / 180) + 1) / 2; g.strokeStyle = 'rgba(255,196,107,' + (0.55 + 0.45 * k) + ')'; g.lineWidth = 2; g.strokeRect(x - 3, y - 3, w + 6, h + 6); }
      else if (near === o) { g.fillStyle = 'rgba(255,255,255,.85)'; for (const [cx, cy, sx, sy] of [[x - 3, y - 3, 1, 1], [x + w + 2, y - 3, -1, 1], [x - 3, y + h + 2, 1, -1], [x + w + 2, y + h + 2, -1, -1]]) { g.fillRect(cx, cy, 1, 1); g.fillRect(cx + sx, cy, 1, 1); g.fillRect(cx + sx * 2, cy, 1, 1); g.fillRect(cx + sx * 3, cy, 1, 1); g.fillRect(cx, cy + sy, 1, 1); g.fillRect(cx, cy + sy * 2, 1, 1); g.fillRect(cx, cy + sy * 3, 1, 1); } }
      if (sel !== o && !st.u && !plain) { const k = (Math.sin(t / 400 + o.x) + 1) / 2; P(g, x + w / 2 - 2, y - 9 - k * 3, 4, 4, '#241B3A'); P(g, x + w / 2 - 1, y - 8 - k * 3, 2, 2, '#FFC46B'); }
    }
  }
  /* ---------- 打光：先算每個像素的明暗與色光，再用抖色量化成幾階（像素畫的光，不用平滑漸層） ---------- */
  const GLOWK = /^(neon|screen|arcade|claw|vending|lantern|lamp|jukebox|pinball|tv|kiosk|booth|dj|campfire|stall|sign|server|atm|synth|tank)$/;
  const rgbOf = c => { const n = parseInt(String(c).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  /* 一張 w×h 的光照表：dk 是暗度，add／cone／point／rect 往上加色光，hole 讓一塊地方不被壓暗，bake 量化成兩張圖 */
  function LM(w, h) {
    const n = w * h, dk = new Float32Array(n), li = new Float32Array(n), cr = new Float32Array(n), cg = new Float32Array(n), cb = new Float32Array(n);
    const add = (x, y, v, c) => { if (x < 0 || x >= w || y < 0 || y >= h || v <= 0) return; const i = y * w + x; li[i] += v; cr[i] += c[0] * v; cg[i] += c[1] * v; cb[i] += c[2] * v; };
    const cone = (lx, ly, c, pow, spread, poolY, y1) => { y1 = y1 || h; for (let y = ly; y < y1; y++) { const t = (y - ly) / (y1 - ly), hw = 5 + (y - ly) * spread, fall = pow * (1 - t * 0.6);
        for (let x = Math.floor(lx - hw); x <= lx + hw; x++) { const u = Math.abs(x - lx) / hw; add(x, y, fall * (1 - u * u), c); } }
      if (poolY) for (let y = poolY - 32; y < Math.min(h, poolY + 24); y++) for (let x = lx - 64; x <= lx + 64; x++) { const dx = (x - lx) / 64, dy = (y - poolY) / 22, q = dx * dx + dy * dy; if (q < 1) add(x, y, pow * 0.75 * (1 - q), c); } };
    const point = (px, py, rad, c, pow) => { for (let y = Math.max(0, Math.floor(py - rad)); y <= Math.min(h - 1, py + rad); y++) for (let x = Math.max(0, Math.floor(px - rad)); x <= Math.min(w - 1, px + rad); x++) { const dx = (x - px) / rad, dy = (y - py) / rad, q = dx * dx + dy * dy; if (q < 1) add(x, y, pow * (1 - q) * (1 - q), c); } };
    const fill = (x0, y0, ww, hh, v) => { for (let y = Math.max(0, y0); y < Math.min(h, y0 + hh); y++) { const o = y * w; for (let x = Math.max(0, x0); x < Math.min(w, x0 + ww); x++) dk[o + x] = v; } };
    const bake = (tint, gain) => { const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, cd = mk(), cl = mk(), gd = cd.getContext('2d'), gl = cl.getContext('2d'), id = gd.createImageData(w, h), il = gl.createImageData(w, h), dd = id.data, ld = il.data;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const b = by4(x, y), L0 = li[i], d = Math.min(0.72, dk[i]) * (1 - Math.min(1, L0 * 1.7));
        const qd = Math.min(7, Math.floor(d / 0.1 + b)); if (qd > 0) { const p = i * 4; dd[p] = tint[0]; dd[p + 1] = tint[1]; dd[p + 2] = tint[2]; dd[p + 3] = qd * 25.5; }
        if (L0 > 0.001) { const ql = Math.min(6, Math.floor(Math.min(1, L0) * gain / 0.07 + b)); if (ql > 0) { const p = i * 4; ld[p] = cr[i] / L0; ld[p + 1] = cg[i] / L0; ld[p + 2] = cb[i] / L0; ld[p + 3] = ql * 18; } } }
      gd.putImageData(id, 0, 0); gl.putImageData(il, 0, 0); return { dark: cd, lit: cl }; };
    return { w, h, dk, add, cone, point, fill, bake };
  }
  function lightMap(r) {
    const w = r.cw, th = r.theme, hr = hour(), wx = L().weather, night = isNight(hr), out = !!th.outdoor, lt = th.light || 'warm', m = LM(w, H), dk = m.dk;
    /* 底：這個場景本來有多暗 */
    const base = out ? (hr < 5 || hr >= 19.5 ? 0.44 : hr < 6.5 ? 0.24 : hr >= 18 ? 0.18 : 0) + (wx === 'rain' ? 0.08 : 0)
      : ({ warm: night ? 0.26 : 0.05, cool: night ? 0.22 : 0.04, neon: 0.5, dim: 0.52 }[lt] || 0.05);
    for (let y = 0; y < H; y++) { let b = base;
      if (out) b *= y < 120 ? 0.25 : y < 200 ? 0.25 + 0.75 * (y - 120) / 80 : 1;                 /* 天空本身已經是夜色，不再壓暗 */
      else { if (y >= 10 && y < 22) b += 0.2 * (1 - (y - 10) / 12); if (y >= 150 && y < 156) b += 0.1 * (1 - (y - 150) / 6); if (y >= WALL_Y && y < WALL_Y + 9) b += 0.24 * (1 - (y - WALL_Y) / 9); if (y > H - 10) b += 0.1 * (y - (H - 10)) / 10; }
      const o = y * w; for (let x = 0; x < w; x++) dk[o + x] = b; }
    if (!out) for (let y = 12; y < H; y++) { const o = y * w; for (let x = 0; x < 22; x++) { const e = 0.16 * (1 - x / 22); dk[o + x] += e; dk[o + w - 1 - x] += e; } }
    if (!out) {
      const lc = { warm: [255, 226, 172], cool: [205, 232, 255], neon: rgbOf(th.c || '#FF8CC6'), dim: [255, 200, 138] }[lt], pw = lt === 'neon' ? 0.3 : lt === 'dim' ? 0.42 : night ? 0.42 : 0.2;
      for (const x of lampXs(w)) m.cone(x, lt === 'cool' ? 13 : 24, lc, pw, lt === 'cool' ? 0.3 : 0.235, 246);
      /* 白天窗戶斜照進來的光 */
      if (wx === 'clear' && hr >= 6.5 && hr < 18.2 && lt !== 'neon') { const k = hr < 12 ? -1 : 1, pv = 0.34 * Math.max(0.25, 1 - Math.abs(hr - 12.3) / 7), c = hr > 16.3 ? [255, 190, 130] : [255, 240, 200];
        for (const o of r.objs) if (o.k === 'window' && !o.water) { const [x, y, ow, oh] = objBox(o), y1 = y + oh - 2; for (let yy = y1; yy < H; yy++) { const t = (yy - y1) / (H - y1), xa = x + 3 + (k * 30 - 12) * t, xb = x + ow - 3 + (k * 30 + 12) * t; for (let xx = Math.round(xa); xx <= xb; xx++) m.add(xx, yy, pv * (1 - t * 0.35), c); } } }
      if (r.sign) { const sb = signBox(r); m.point(sb[0] + sb[2] / 2, sb[1] + 10, 34 + sb[2] / 2, rgbOf(th.c || '#FF5CA8'), base > 0.3 ? 0.34 : 0.16); }
    }
    /* 會發光的東西把自己的顏色照到周圍 */
    if (base > 0.14) for (const o of r.objs) if (GLOWK.test(o.k)) { const [x, y, ow, oh] = objBox(o), cx = x + ow / 2;
      if (o.k === 'lamp') { m.cone(Math.round(cx), y + 8, [255, 226, 172], 0.5, 0.3, 246); m.point(cx, y + 6, 26, [255, 236, 190], 0.5); continue; }
      const c = o.k === 'campfire' ? [255, 160, 80] : o.k === 'stall' || o.k === 'lantern' ? [255, 214, 150] : rgbOf(o.c && /^#[0-9a-f]{6}$/i.test(o.c) ? SPR.mix(o.c, '#FFFFFF', 0.25) : '#B8A8FF');
      m.point(cx, y + Math.min(oh / 2, 36), 30 + Math.min(44, ow / 2 + oh / 4), c, o.k === 'campfire' ? 0.55 : 0.36); if (!o.wall) m.point(cx, BASE + 14, Math.max(26, ow / 2 + 8), c, 0.2); }
    /* 量化：暗部 7 階、亮部 6 階，階與階之間用抖色 */
    const res = m.bake(lt === 'neon' && !out ? [26, 8, 58] : [14, 9, 42], base > 0.3 ? 0.62 : base > 0.14 ? 0.44 : 0.3); res.neon = lt === 'neon' && !out; return res;
  }
  const LMAP = new Map();
  function lightOf(r, key) { const k = key || (r.id + ':' + r.cw + ':' + Math.floor(L().min / 30) + L().weather); let m = LMAP.get(k); if (!m) { if (LMAP.size > 5) LMAP.clear(); m = lightMap(r); LMAP.set(k, m); } return m; }
  function lightOverlay(g, r, t, still, key) {
    const hr = hour(), th = r.theme, wx = L().weather, w = r.cw, m = lightOf(r, key);
    if (th.outdoor && hr >= 16.5 && hr < 19 && wx === 'clear') { g.fillStyle = 'rgba(255,150,90,.08)'; g.fillRect(0, 0, w, H); }
    g.drawImage(m.dark, 0, 0);
    g.save(); g.globalCompositeOperation = 'lighter'; if (m.neon && !still) g.globalAlpha = 0.86 + 0.14 * (Math.floor(t / 90) % 23 === 0 ? 0.2 : 1); g.drawImage(m.lit, 0, 0); g.restore();
    if (th.outdoor) {
      if (!still && th.floor === 'grass' && wx === 'clear' && (hr < 5 || hr >= 19.5)) for (let i = 0; i < 9; i++) { const ph = t / 1300 + i * 2.1, x = (i * 173 + 40 + Math.sin(ph) * 14) % w, y = 150 + ((i * 47) % 86) + Math.cos(ph * 1.3) * 6; if (Math.sin(ph * 2.2) > -0.2) { P(g, x - 1, y, 3, 1, 'rgba(240,255,150,.35)'); P(g, x, y - 1, 1, 3, 'rgba(240,255,150,.35)'); P(g, x, y, 1, 1, '#F8FFB0'); } }
      if (wx === 'rain') { g.fillStyle = 'rgba(200,220,255,.5)'; for (let i = 0; i < w / 7; i++) { const x = Math.round((i * 53 + t / 4) % w), y = Math.round((i * 97 + t / 2.2) % H); g.fillRect(x, y, 1, 4); g.fillRect(x - 1, y + 4, 1, 2); } g.fillStyle = 'rgba(220,235,255,.6)'; for (let i = 0; i < w / 40; i++) { const k = Math.floor(t / 160 + i * 3) % 5, x = (i * 151 + Math.floor(t / 800) * 37) % w, y = WALL_Y + 8 + (i * 29) % 40; if (k < 3) { g.fillRect(x - k * 2, y, 2, 1); g.fillRect(x + k * 2 + 1, y, 2, 1); if (k === 0) g.fillRect(x, y - 1, 1, 1); } } }
      if (wx === 'fog') { dband(g, 0, 60, w, 70, '#E6E6F0', 0.05, 0.3); dband(g, 0, 130, w, 140, '#E6E6F0', 0.3, 0.42); }
      return; }
    /* 光裡飄的灰塵 */
    const lt = th.light || 'warm';
    if (!still && (lt === 'warm' || lt === 'dim')) { g.fillStyle = 'rgba(255,244,214,.6)'; const xs = lampXs(w); for (let i = 0; i < xs.length * 4; i++) { const lx = xs[i % xs.length], ph = t / 4200 + i * 0.37, yy = 40 + ((ph * 190 + i * 53) % 190), spread = (yy - 24) / (H - 24) * 50, x = lx + Math.sin(ph * 3 + i) * spread; if ((i + Math.floor(t / 900)) % 3) g.fillRect(Math.round(x), Math.round(H - yy + 20), 1, 1); } }
  }
  /* 會動的小細節：天際線的霓虹招牌閃爍、樓頂的紅燈、夜空中的飛行器、接線盒的指示燈 */
  function ambientFx(g, r, t) {
    const th = r.theme, w = r.cw;
    if (th.outdoor && r._sky) { const hr = hour(), night = isNight(hr);
      for (const s of r._sky) { if (s.k === 'b') { if (Math.floor(t / 600 + s.x) % 3 === 0) { P(g, s.x, s.y, 1, 1, '#FF5C7A'); P(g, s.x - 1, s.y, 3, 1, 'rgba(255,92,122,.4)'); } }
        else if (s.k === 's') { const ph = Math.floor(t / 130 + s.x * 7) % 61; if (ph === 0 || ph === 2) P(g, s.x, s.y, s.w, s.h, 'rgba(11,9,32,.7)'); else if (Math.floor(t / 900 + s.x) % 4 === 0) P(g, s.x, s.y + ((Math.floor(t / 90) + s.x) % s.h), s.w, 1, 'rgba(255,255,255,.5)'); }
        else if (s.k === 'v') { const f = Math.floor(t / 1400 + s.x) % 3; P(g, s.x + 2, s.y + 2, 14, 5, SPR.mix(s.c, '#140C2C', 0.6)); if (f === 0) { P(g, s.x + 2, s.y + 2, 8, 1, '#FFFFFF'); P(g, s.x + 2, s.y + 4, 13, 1, s.c); P(g, s.x + 2, s.y + 6, 6, 1, s.c); } else if (f === 1) { P(g, s.x + 3, s.y + 2, 5, 5, s.c); P(g, s.x + 10, s.y + 3, 6, 1, '#FFFFFF'); P(g, s.x + 10, s.y + 5, 4, 1, '#FFFFFF'); } else { for (let i = 0; i < 5; i++) P(g, s.x + 2 + i * 3, s.y + 6 - ((i * 7 + 3) % 5), 2, 1 + ((i * 7 + 3) % 5), i % 2 ? s.c : '#FFFFFF'); } } }
      if (night && L().weather !== 'fog' && th.floor !== 'sand' && th.floor !== 'water') for (let i = 0; i < 3; i++) { const dir = i % 2 ? -1 : 1, sp = 0.018 + i * 0.006, span = w + 80, x = Math.round((((t * sp * dir + i * 311) % span) + span) % span - 40), y = 34 + i * 17 + Math.round(Math.sin(t / 2100 + i) * 2); P(g, x, y, 3, 1, '#2A2450'); P(g, x + (dir > 0 ? 3 : -1), y, 1, 1, '#FFF2C0'); P(g, x + (dir > 0 ? -1 : 3), y, 1, 1, Math.floor(t / 300 + i) % 2 ? '#FF5C7A' : '#7A2A44'); for (let k = 1; k < 5; k++) P(g, x + (dir > 0 ? -1 - k * 2 : 3 + k * 2), y, 1, 1, 'rgba(255,92,122,' + (0.3 - k * 0.06).toFixed(2) + ')'); } }
    if (r._led) for (const [x, y, c] of r._led) if (Math.floor(t / 520 + x) % 4) { P(g, x, y, 2, 2, c); P(g, x - 1, y, 4, 2, c === '#5CFFB0' ? 'rgba(92,255,176,.25)' : 'rgba(255,92,122,.25)'); }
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
  const UI = { root: null, v: null, ri: 0, cv: null, g: null, base: null, baseKey: '', hereKey: '', px: 70, dir: 'E', step: 0, walk: null, keys: { l: 0, r: 0 }, sel: null, selNpc: null, near: null, gift: false, busy: false, raf: 0, last: 0, k: 1, exT: 0, ex: '', res: null, ns: new Map(), cut: false, cast: new Map(), emo: null, marks: null, marksT: 0 };
  UI.expr = ex => { UI.ex = ex; clearTimeout(UI.exT); UI.exT = setTimeout(() => { UI.ex = ''; }, 2600); };
  const room = () => UI.v.rooms[UI.ri];
  const people = () => (UI.cut && UI.frozen) || npcHere(UI.v, UI.ri);
  function h(tag, attrs, kids) { const e = document.createElement(tag); if (attrs) for (const k of Object.keys(attrs)) { const val = attrs[k]; if (val == null || val === false) continue; if (k === 'text') e.textContent = val; else if (k === 'html') e.innerHTML = val; else if (k.startsWith('on')) e.addEventListener(k.slice(2), val); else e.setAttribute(k, val === true ? '' : val); } for (const c of [].concat(kids || [])) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }
  const fine = () => window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function open(did, id) {
    build(); const v = (BY[did] || []).find(x => x.id === id); if (!v) return false;
    const l = L(), vs = VS(), n = N();
    if (!isOpen(v)) { n.sfx('error'); n.toast(v.n + '現在休息中，' + hh(v.open[0]) + ' 開門'); return true; }
    const vk = did + '/' + id;
    if (v.fee && vs.fee[vk] !== l.day) { if (l.money < v.fee) { n.sfx('error'); n.toast('入場要 ' + money(v.fee) + '，錢不夠'); return true; } l.money -= v.fee; vs.fee[vk] = l.day; n.toast('買了今天的入場券 ' + money(v.fee) + '（今天可以自由進出）'); }
    vs.v[vk] = (vs.v[vk] || 0) + 1; n.pass(5); n.log('走進' + v.n); n.save(); n.hud(); ev({ open: v, first: vs.v[vk] === 1 });
    UI.v = v; UI.ri = 0; UI.px = 70; UI.dir = 'E'; UI.walk = null; UI.keys = { l: 0, r: 0 }; UI.sel = null; UI.selNpc = null; UI.near = null; UI.gift = false; UI.busy = false; UI.res = null; UI.baseKey = ''; UI.ns.clear(); UI.cut = false; UI.cast.clear(); UI.emo = null; UI.marks = null;
    mount(); n.sfx('door');
    return true;
  }
  function close(force) {
    if (!UI.root) return; if (UI.cut && force !== true) return;                    // 過場演出中先不離開
    UI.cut = false; UI.cast.clear(); UI.emo = null; cancelAnimationFrame(UI.raf); UI.raf = 0; window.removeEventListener('resize', layout); document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur);
    UI.root.remove(); UI.root = null; UI.v = null; UI.busy = false; N().sfx('back'); if (N().refresh) N().refresh();
  }
  function mount() {
    if (UI.root) { UI.root.remove(); window.removeEventListener('resize', layout); document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); }
    const v = UI.v, host = document.getElementById('s-city') || document.body;
    UI.root = h('section', { class: 'nv', role: 'dialog', 'aria-modal': 'true', 'aria-label': v.n });
    UI.root.innerHTML = `<header class="nv-top"><button class="nv-back btn-s px" aria-label="離開${esc(v.n)}">離開</button><div class="nv-title"><small></small><b></b></div><div class="nv-clock"><b></b><small></small></div><div class="nv-money"></div><div class="nv-stats"></div></header>
      <div class="nv-main"><div class="nv-stage"><div class="nv-room"><canvas></canvas><div class="nv-hot"></div><button class="nv-prompt px" hidden></button></div></div><aside class="nv-card px" aria-live="polite"></aside></div>`;
    host.append(UI.root);
    window.NeonWorld?.pixel?.venueButton(v, UI.root, () => UI.busy);
    UI.cv = UI.root.querySelector('canvas'); UI.g = UI.cv.getContext('2d');
    UI.root.querySelector('.nv-back').addEventListener('click', () => close());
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
    UI.cast.clear(); UI.emo = null; UI.marks = null; UI.marksT = 0;
    hotspots(); top(); card(); layout();
    const s = ST(); if (s && s.room) { try { s.room(v, r, !!first); } catch (e) { /* 略過 */ } }
  }
  function goRoom(i) {
    const v = UI.v; if (!UI.root || i < 0 || i >= v.rooms.length || i === UI.ri) return false;
    const step = i > UI.ri ? 1 : -1; let k = UI.ri;
    while (k !== i) { k += step; if (step > 0) { const why = roomLock(v, v.rooms[k]); if (why) { N().sfx('error'); UI.res = { err: v.rooms[k].n + '：' + why }; card(); if (k - 1 !== UI.ri) setRoomKeep(k - 1); return false; } } }
    N().sfx('door'); setRoom(i, step > 0 ? 'L' : 'R'); return true;
  }
  function setRoomKeep(i) { const res = UI.res; setRoom(i, 'L'); UI.res = res; card(); }
  function onKey(e) {
    if (!UI.root || window.NeonUI?.isOpen() || document.querySelector('.nm-game')) return;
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
    el.hidden = false; const stg = UI.root.querySelector('.nv-stage'), half = el.offsetWidth / 2 + 4, lo = (stg ? stg.scrollLeft : 0) + half, hi = (stg ? stg.scrollLeft + stg.clientWidth : rw * UI.k) - half; /* 不要跑出畫面 */
    el.style.left = (hi > lo ? clamp(n.x * UI.k, lo, hi) : n.x * UI.k) + 'px'; el.style.top = Math.max(14, py * UI.k) + 'px'; el.classList.toggle('lock', !!n.lock);
  }

  function top() {
    if (!UI.root) return; const l = L(), n = N();
    UI.root.querySelector('.nv-clock b').textContent = n.fmtMin(l.min); UI.root.querySelector('.nv-clock small').textContent = (ST() && ST().dayLabel ? ST().dayLabel() : '第 ' + l.day + ' 天') + '・' + ({ clear: '晴', rain: '雨', fog: '霧' }[l.weather] || '');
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
  /* 劇情引擎給的額外選項：放在物件／人物卡片最上面，跟一般動作分開 */
  function storyActs(list) {
    if (!list || !list.length) return null;
    return h('div', { class: 'nv-sacts' }, list.map(s => h('button', { class: 'nv-sact px', 'aria-disabled': s.why ? 'true' : 'false', onclick: () => { if (UI.busy) return; if (s.why) { N().sfx('error'); UI.res = { err: s.why }; card(); return; } N().sfx('click'); s.run(); } },
      [h('i', { text: s.tag || 'STORY' }), h('b', { text: s.t }), s.sub ? h('small', { text: s.sub }) : null, s.why ? h('em', { text: s.why }) : null])));
  }
  function card() {
    if (!UI.root) return; const box = UI.root.querySelector('.nv-card'), v = UI.v, r = room(), l = L(); box.textContent = '';
    const closed = !isOpen(v), keys = fine();
    if (UI.sel) {
      const o = UI.sel, st = ost(v, o), bestAll = o.acts.map((a, i) => VS().b[okey(v, o) + '/' + i]).filter(x => x != null);
      put(box, h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / OBJECT ' + (o.code || o.id.toUpperCase()) }),
        h('div', { class: 'nv-cn' }, [h('b', { text: o.n }), h('button', { class: 'nv-x', 'aria-label': '關閉', text: '×', onclick: () => { UI.sel = null; card(); } })]),
        o.desc ? h('p', { class: 'nv-desc', text: o.desc }) : null,
        h('div', { class: 'nv-chips' }, [o.states ? h('span', null, ['狀態 ', h('b', { text: o.states[st.s] || o.states[0] })]) : null, o.dirt ? h('span', { class: st.d >= 70 ? 'warn' : '' }, ['清潔度 ', h('b', { text: (100 - st.d) + '%' })]) : null, h('span', null, ['使用 ', h('b', { text: st.u }), ' 次']), bestAll.length ? h('span', null, ['最佳 ', h('b', { text: Math.max(...bestAll) }), ' 分']) : null]));
      put(box, storyActs(ST() && ST().objActs ? ST().objActs(v, r, o) : null));
      const grid = h('div', { class: 'nv-acts' });
      o.acts.forEach((a, i) => { const why = blocked(v, o, a, i);
        grid.append(h('button', { class: 'nv-act px', 'aria-disabled': why ? 'true' : 'false', onclick: () => doAct(v, o, a, i) },
          [keys && i < 9 ? h('kbd', { text: i + 1, 'aria-hidden': 'true' }) : null, h('b', { text: a.t }), h('small', { text: meta(v, o, a, i) || '立即' }), why ? h('em', { text: why }) : null])); });
      put(box, grid);
    } else if (UI.selNpc) {
      const q = UI.selNpc, p = q.p, vs = VS(), fr = vs.fr[p.n] || 0, lv = frLv(fr), talked = vs.ft[p.n] === l.day, gave = vs.gt[p.n] === l.day, e = NPCS[p.n], nm = p.n.split('・');
      const lines = q.kind === 'work' ? p.lines : VLINE[q.kind].concat(p.lines), say = ST() && ST().npcSay ? ST().npcSay(p.n, q.kind) : '', line = say || lines[(fr + (talked ? 1 : 0)) % lines.length], nxt = FRL[lv + 1];
      put(box, h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / PERSON' }), h('div', { class: 'nv-cn' }, [h('b', { text: nm[0] }), h('button', { class: 'nv-x', 'aria-label': '關閉', text: '×', onclick: () => { UI.selNpc = null; UI.gift = false; card(); } })]),
        h('div', { class: 'nv-chips' }, [nm[1] ? h('span', null, [h('b', { text: nm.slice(1).join('・') })]) : null, h('span', { class: 'fr' }, [h('b', { text: FRL[lv][1] }), nxt ? '　' + fr + '/' + nxt[0] : '']), h('span', null, [KIND[q.kind]])]),
        h('p', { class: 'nv-say', text: '「' + line + '」' }));
      if (!UI.gift) put(box, storyActs(ST() && ST().npcActs ? ST().npcActs(v, r, q) : null));
      if (UI.gift) {
        const items = Object.keys(l.inv).filter(k => l.inv[k] > 0 && ITEMS[k] && ITEMS[k].eat);
        put(box, h('p', { class: 'nv-tip', text: items.length ? '要送什麼？（只能送吃的喝的，每人每天一次）' : '背包裡沒有可以送的東西。吃的、喝的才能當禮物，去買一點吧。' }),
          h('div', { class: 'nv-acts' }, items.map(k => h('button', { class: 'nv-act px', onclick: () => {
            const bd = !!(ST() && ST().birthday && ST().birthday(p.n)); l.inv[k]--; vs.gt[p.n] = l.day; N().pass(5); l.st.mood = clamp(l.st.mood + 2, 0, 100); const out = [['送出 ' + itemName(k) + '×1', ''], ['心情 +2', 'good']].concat(bd ? [['生日禮物・熟悉度加倍', 'item']] : [], addFr(q, bd ? 5 : 2)); N().log('送' + nm[0] + '一份' + itemName(k) + (bd ? '當生日禮物' : '')); ev({ gift: p.n, item: k, v, bd }); N().save(); N().hud(); N().sfx('confirm');
            const th = ['謝謝你！我正好有點餓。', '哇，給我的嗎？你人真好。', '下次換我請你。', '我會好好享用的。']; UI.gift = false; UI.res = { msg: nm[0] + '收下了' + itemName(k) + '。「' + (bd ? '你記得今天是我生日？……謝謝，我會好好收著。' : th[(fr + k.length) % th.length]) + '」', out }; floaters(out); top(); card(); } }, [h('b', { text: itemName(k) }), h('small', { text: '背包有 ' + l.inv[k] + ' 個' })])).concat([h('button', { class: 'nv-act px', onclick: () => { UI.gift = false; card(); } }, [h('b', { text: '先不送' }), h('small', { text: '回上一頁' })])])));
      } else put(box, h('div', { class: 'nv-acts' }, [
        h('button', { class: 'nv-act px', 'aria-disabled': talked ? 'true' : 'false', onclick: () => {
          if (talked) { UI.res = { msg: '「' + lines[(fr + 2) % lines.length] + '」' }; N().sfx('click'); card(); return; }
          vs.ft[p.n] = l.day; N().pass(10); l.st.mood = clamp(l.st.mood + 3, 0, 100); const out = [['心情 +3', 'good']].concat(addFr(q, 1)); N().log('和' + p.n + '聊天'); ev({ talk: p.n, v }); N().save(); N().hud(); N().sfx('confirm');
          UI.res = { msg: '聊了一會兒。', out }; floaters(out); top(); card(); } }, [keys ? h('kbd', { text: 1, 'aria-hidden': 'true' }) : null, h('b', { text: '聊天' }), h('small', { text: talked ? '今天聊過了・再聽一句' : '10 分・每天一次' })]),
        h('button', { class: 'nv-act px', 'aria-disabled': gave ? 'true' : 'false', onclick: () => { if (gave) { N().sfx('error'); UI.res = { err: '今天已經送過' + nm[0] + '東西了。' }; card(); return; } N().sfx('click'); UI.gift = true; UI.res = null; card(); } }, [keys ? h('kbd', { text: 2, 'aria-hidden': 'true' }) : null, h('b', { text: '送禮' }), h('small', { text: gave ? '今天送過了' : '5 分・熟悉度 +2' })]),
        h('button', { class: 'nv-act px', onclick: () => { N().sfx('click'); vs.met[p.n] = 1; N().save(); UI.res = { msg: nm[0] + '的行程：' + (e ? schedText(e) : '不太固定。') + '（已記到手機通訊錄）' }; card(); } }, [keys ? h('kbd', { text: 3, 'aria-hidden': 'true' }) : null, h('b', { text: '問行程' }), h('small', { text: '記到通訊錄' })])]));
      if (window.NeonJourney && !UI.gift && vs.met[p.n]) {
        put(box, h('button', { class:'btn-s px', text:'拍張合照', onclick:()=>NeonJourney.open('camera',p.n) }));
      }
    } else {
      const [d, t] = progress(v), here = people(), j = jobOf(v), rk = j ? rankOf(j.n) : 0, nxr = RANKS[rk + 1];
      put(box, h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / ' + (v.en || 'VENUE') }), h('div', { class: 'nv-cn' }, [h('b', { text: UI.ri ? r.n : v.n })]),
        h('p', { class: 'nv-desc', text: r.desc || v.desc || v.sub || '' }),
        (() => { const t = ST() && ST().hereHint ? ST().hereHint(v, r) : ''; return t ? h('p', { class: 'nv-shint', text: t }) : null; })(),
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
    for (const c of UI.cast.values()) if (Math.abs(c.tx - c.x) > 0.5) { npcMove = true; break; }
    if (!moving && !npcMove && now - UI.last < 110) return; const dt = Math.min(0.05, Math.max(0.016, (now - (UI.lastT || now)) / 1000)); UI.lastT = now; UI.last = now;
    const v = UI.v, r = room(), g = UI.g, still = N().reduced();
    /* 自己 */
    const x0 = UI.px;
    if (hold) { UI.px = clamp(UI.px + hold * 150 * dt, 26, r.cw - 26); UI.dir = hold > 0 ? 'E' : 'W'; }
    else if (UI.walk) { const w = UI.walk, dir = Math.sign(w.to - UI.px); if (dir) UI.dir = dir > 0 ? 'E' : 'W'; UI.px += dir * Math.min(Math.abs(w.to - UI.px), 150 * dt); if (Math.abs(UI.px - w.to) < 1) { UI.px = w.to; UI.walk = null; if (w.then) { w.then(); if (!UI.root) return; return; } } }
    const walked = Math.abs(UI.px - x0); if (walked > 0) { UI.step += walked; follow(); }
    UI.near = findNear(); prompt();
    /* 人來人往：每半小時重算誰在場 */
    const hk = UI.cut ? UI.hereKey : hereKey(); if (hk !== UI.hereKey) { if (UI.selNpc && !people().some(q => q.p.n === UI.selNpc.p.n)) { UI.res = { msg: UI.selNpc.p.n.split('・')[0] + '離開了。' }; UI.selNpc = null; UI.gift = false; } hotspots(); card(); }
    const bk = v.id + '/' + r.id + ':' + Math.floor(L().min / 30) + L().weather + (doorR() && doorR().lock ? 'L' : ''); if (bk !== UI.baseKey) { UI.base = baseCanvas(v, r); UI.baseKey = bk; }
    g.drawImage(UI.base, 0, 0); ambientBack(g, r, still ? 0 : now); if (!still) ambientFx(g, r, now); drawSign(g, r, now); drawObjs(g, v, r, now, UI.sel, UI.near && UI.near.obj);
    /* NPC：偶爾在自己的位置附近走兩步 */
    npcBudget = 1; const list = [];
    for (const q of people()) { const s = nstate(q);
      if (!still && !UI.cut && UI.selNpc !== q && !(UI.selNpc && UI.selNpc.p.n === q.p.n) && now > s.next && Math.abs(s.tx - s.x) < 0.5) { s.tx = clamp(s.home + ((hashS(q.p.n + Math.floor(now / 1000)) % 57) - 28), 80, r.w - 40); s.next = now + 5000 + (hashS(q.p.n + 'n' + Math.floor(now / 1000)) % 7000); }
      const d = s.tx - s.x; let walking = false; if (Math.abs(d) > 0.5) { const mv = Math.sign(d) * Math.min(Math.abs(d), (s.spd || 34) * dt); s.x += mv; s.step += Math.abs(mv); s.dir = d > 0 ? 'E' : 'W'; walking = true; if (s.el) s.el.style.left = (s.x - 20) * UI.k + 'px'; }
      else if (s.then) { const f = s.then; s.then = null; f(); if (!UI.root) return; }
      list.push({ q, s, walking, x: s.x, foot: NFOOT }); }
    /* 過場演出：不是這個房間的人，由劇情叫上場 */
    for (const c of Array.from(UI.cast.values())) { const d = c.tx - c.x; let walking = false;
      if (Math.abs(d) > 0.5) { const mv = Math.sign(d) * Math.min(Math.abs(d), (c.spd || 70) * dt); c.x += mv; c.step += Math.abs(mv); c.dir = d > 0 ? 'E' : 'W'; walking = true; }
      else if (c.then) { const f = c.then; c.then = null; f(); if (!UI.root) return; }
      if (UI.cast.has(c.p.n)) list.push({ q: { p: c.p }, s: c, walking, x: c.x, foot: NFOOT }); }
    list.push({ me: 1, x: UI.px, foot: FOOT }); list.sort((a, b) => a.foot - b.foot);
    const shiny = !r.theme.outdoor && (r.theme.floor === 'tile' || r.theme.floor === 'metal');
    for (const it of list) { g.fillStyle = 'rgba(16,9,40,.34)'; const fx = Math.round(it.x), fy = it.foot; g.fillRect(fx - 9, fy - 1, 18, 1); g.fillRect(fx - 13, fy, 26, 2); g.fillRect(fx - 9, fy + 2, 18, 1); for (let i = 0; i < 4; i += 2) { g.fillRect(fx - 12 + i, fy - 1, 1, 1); g.fillRect(fx + 10 + i, fy - 1, 1, 1); g.fillRect(fx - 11 + i, fy + 2, 1, 1); g.fillRect(fx + 9 + i, fy + 2, 1, 1); }
      let sp; if (it.me) sp = playerSprite(moving && walked > 0, UI.dir, Math.floor(UI.step / 8), UI.ex);
      else { const fi = (Math.floor(now / (N().idleMs || 120)) + hashS(it.q.p.n) % 24) % (N().idleN || 24);
        sp = it.walking ? npcSprite(it.q.p, 'walk', Math.floor(it.s.step / 7), it.s.dir) : still ? null : npcSprite(it.q.p, 'idle', fi - fi % 3);
        if (sp && !it.walking) it.s.last = sp; if (!sp) sp = (!it.walking && it.s.last) || npcSprite(it.q.p, 'still');
        if (UI.selNpc && UI.selNpc.p.n === it.q.p.n) { const k = (Math.sin(now / 200) + 1) / 2; P(g, it.x - 3, it.foot - VFOOT - 12 - k * 2, 6, 6, '#241B3A'); P(g, it.x - 2, it.foot - VFOOT - 11 - k * 2, 4, 4, '#3FF6FF'); } }
      if (!sp) continue; const dx = Math.round(it.x - VIEW.w / 2), dy = it.foot - VFOOT;
      if (shiny) { g.save(); g.globalAlpha = 0.13; g.translate(0, (it.foot + 2) * 2); g.scale(1, -1); g.drawImage(sp, dx, dy + 2); g.restore(); }
      g.drawImage(sp, dx, dy); }
    lightOverlay(g, r, now, still, UI.baseKey);
    /* 季節（落櫻、螢火、落葉、雪）、頭上的情緒泡泡、可以推進故事的「！」：畫在打光之後才看得清楚 */
    const sx = ST(); if (sx && sx.fx && !still && r.theme.outdoor) { try { sx.fx(g, 0, r.cw, 0, WALL_Y + 30, now); } catch (e) { /* 略過 */ } }
    for (const it of list) { const em = it.me ? UI.emo : it.s.emo; if (!em) continue; if (now > em.until) { if (it.me) UI.emo = null; else it.s.emo = null; continue; } emote(g, it.x, it.foot - VFOOT + 6, em.k, now); }
    if (sx && sx.marks && !UI.cut) { if (now - UI.marksT > 700) { UI.marksT = now; try { UI.marks = sx.marks(v, r); } catch (e) { UI.marks = null; } }
      const mk = UI.marks; if (mk) { for (const o of r.objs) if (mk.objs[o.id] && UI.sel !== o) { const [x, y, w] = objBox(o); qmark(g, x + w / 2, Math.max(18, y - 2), now); } for (const it of list) if (!it.me && mk.npcs[it.q.p.n]) qmark(g, it.x, it.foot - VFOOT + 6, now); } }
  }
  /* 像素情緒泡泡與「！」 */
  const EMO = { '!': ['#E8A400', ['..#..', '..#..', '..#..', '..#..', '.....', '..#..']], '?': ['#1FA8C8', ['.###.', '#...#', '...#.', '..#..', '.....', '..#..']], '...': ['#6C6890', ['.....', '.....', '#.#.#', '.....', '.....', '.....']],
    note: ['#E8368C', ['..##.', '..#.#', '..#..', '.##..', '###..', '.#...']], star: ['#F0A800', ['..#..', '.###.', '#####', '.###.', '.#.#.', '.....']], sweat: ['#4C8FE8', ['..#..', '..#..', '.###.', '#####', '#####', '.###.']],
    zzz: ['#7A5FE8', ['####.', '..#..', '.#...', '####.', '.....', '.....']], idea: ['#F0A800', ['.###.', '#####', '#####', '.###.', '.....', '.###.']], glad: ['#F0703C', ['.#.#.', '.#.#.', '.....', '#...#', '.###.', '.....']],
    sad: ['#4C8FE8', ['.#.#.', '.#.#.', '.....', '.###.', '#...#', '.....']], anger: ['#D83A52', ['#.#.#', '.#.#.', '#...#', '.#.#.', '#.#.#', '.....']] };
  function emote(g, x, y, k, t) {
    const e = EMO[k] || EMO['!'], bx = Math.round(x) - 6, by = Math.round(y) - 16 + Math.round(Math.sin(t / 180) * 1.5);
    P(g, bx + 1, by, 11, 12, '#241B3A'); P(g, bx, by + 1, 13, 10, '#241B3A'); P(g, bx + 1, by + 1, 11, 10, '#FFF8F0'); P(g, bx + 4, by + 12, 4, 1, '#241B3A'); P(g, bx + 5, by + 13, 2, 1, '#241B3A'); P(g, bx + 5, by + 11, 2, 1, '#FFF8F0');
    e[1].forEach((row, j) => { for (let i = 0; i < 5; i++) if (row[i] === '#') P(g, bx + 4 + i, by + 3 + j, 1, 1, e[0]); });
  }
  function qmark(g, x, y, t) {
    const bx = Math.round(x) - 5, by = Math.round(y) - 17 + Math.round(Math.sin(t / 230) * 2);
    P(g, bx + 1, by, 9, 13, '#0B0920'); P(g, bx, by + 1, 11, 11, '#0B0920'); P(g, bx + 1, by + 1, 9, 11, '#FCEE0A'); P(g, bx + 1, by + 1, 9, 1, '#FFF8B8'); P(g, bx + 4, by + 3, 3, 5, '#0B0920'); P(g, bx + 4, by + 9, 3, 2, '#0B0920'); P(g, bx + 4, by + 13, 3, 1, '#0B0920'); P(g, bx + 5, by + 14, 1, 1, '#0B0920');
  }
  function follow() { const st = UI.root.querySelector('.nv-stage'), x = UI.px * UI.k, l = st.scrollLeft, w = st.clientWidth; if (x < l + w * 0.3) st.scrollLeft = x - w * 0.3; else if (x > l + w * 0.7) st.scrollLeft = x - w * 0.7; }

  /* ================= 行政區街景：一整條可以左右看的像素街道，每個場所是一間店面（點店面就走進去） ================= */
  /* ---------- 過場演出：劇情引擎（story.js）用這組 API 指揮場上的人 ---------- */
  const castOf = name => { const c = UI.cast.get(name); if (c) return c; const q = UI.root ? people().find(x => x.p.n === name) : null; return q ? nstate(q) : null; };
  const STAGE = {
    on: () => !!UI.root, cutting: () => UI.cut, root: () => UI.root, width: () => (UI.root ? room().w : 0),
    here: () => (UI.root ? { did: UI.v.did, vid: UI.v.id, room: room().id } : null),
    begin() { if (!UI.root) return false; { const sg = UI.root.querySelector('.nv-stage'), rm = UI.root.querySelector('.nv-room'); if (sg && rm) UI.root.style.setProperty('--cut-lift', Math.max(0, Math.round((sg.clientHeight - rm.offsetHeight) / 2 - 10)) + 'px'); } UI.frozen = npcHere(UI.v, UI.ri); UI.cut = true; UI.busy = true; UI.sel = null; UI.selNpc = null; UI.gift = false; UI.res = null; UI.walk = null; UI.keys = { l: 0, r: 0 }; UI.near = null; UI.root.classList.add('nv-cut'); for (const q of people()) { const s = nstate(q); s.tx = s.x; s.then = null; } card(); prompt(); return true; },
    end() { UI.cut = false; UI.frozen = null; UI.cast.clear(); UI.emo = null; if (!UI.root) return; UI.busy = false; UI.walk = null; UI.root.classList.remove('nv-cut'); for (const s of UI.ns.values()) { s.emo = null; s.then = null; s.spd = 0; s.next = performance.now() + 2500; } UI.marksT = 0; hotspots(); top(); card(); },
    has: name => name === 'me' || !!castOf(name),
    x: name => (name === 'me' ? UI.px : (castOf(name) || {}).x),
    /* 讓不在場的人上場：'L'／'R' 站在門口（之後用 walk 走進來），數字＝直接站在那個位置 */
    add(p, at) { if (!UI.root || !p || castOf(p.n)) return; const w = room().cw, x = at === 'L' ? 16 : at === 'R' ? w - 16 : clamp(+at || 200, 30, w - 30); UI.cast.set(p.n, { p, x, tx: x, dir: at === 'R' ? 'W' : 'E', step: 0, spd: 70, emo: null, then: null, last: null }); },
    remove(name) { UI.cast.delete(name); },
    walk(name, x, spd) { return new Promise(res => { if (!UI.root) return res(); const w = room().cw; x = x === 'L' ? 14 : x === 'R' ? w - 14 : clamp(+x || 0, 26, w - 26);
      const tm = setTimeout(res, 9000), done = () => { clearTimeout(tm); res(); };                // 卡住也不會讓劇情停在這裡
      if (name === 'me') { if (Math.abs(x - UI.px) < 4) return done(); UI.walk = { to: x, then: done }; return; }
      const c = castOf(name); if (!c) return done(); if (Math.abs(x - c.x) < 1) return done(); c.spd = spd || 70; c.tx = x; c.next = Infinity; c.then = done; }); },
    emote(name, k, ms) { const e = { k, until: performance.now() + (ms || 1700) }; if (name === 'me') UI.emo = e; else { const c = castOf(name); if (c) c.emo = e; } },
    expr: ex => UI.expr(ex),
    focus(x) { if (!UI.root) return; const st = UI.root.querySelector('.nv-stage'), to = Math.max(0, x * UI.k - st.clientWidth / 2); try { st.scrollTo({ left: to, behavior: N().reduced() ? 'auto' : 'smooth' }); } catch (e) { st.scrollLeft = to; } },
    refresh() { if (!UI.root) return; UI.marksT = 0; UI.baseKey = ''; hotspots(); top(); card(); }
  };

  const DST = {
    center: { floors: [3, 5], body: ['#5A6490', '#6E7AA8', '#4E5682', '#7A6EA8', '#566E8E'], walk: '#8E90AC', road: '#3A3852', tex: 'panel', canopy: 'led', prop: ['vending', 'bins', 'bench', 'mailbox', 'kiosk'] },
    alley: { floors: [1, 3], body: ['#A8705A', '#8E6A52', '#B08A62', '#7E6258', '#9C7A6A'], walk: '#8A7A72', road: '#3E3640', tex: 'brick', canopy: 'awning', lantern: 1, prop: ['bins', 'bike', 'vending', 'barrel', 'crate'] },
    academy: { floors: [2, 3], body: ['#C8B8A0', '#B89A84', '#D0C4B0', '#A8B0C0', '#C0A890'], walk: '#A8A49C', road: '#454258', tex: 'brick', canopy: 'awning', tree: 1, prop: ['bench', 'bike', 'mailbox', 'bins', 'sign'] },
    harbor: { floors: [2, 4], body: ['#5E4E8E', '#7A4E8A', '#4E5A96', '#8A5278', '#5A4A7A'], walk: '#807A9C', road: '#34304E', tex: 'panel', canopy: 'led', prop: ['vending', 'bins', 'sign', 'bench', 'kiosk'] },
    green: { floors: [1, 2], body: ['#C8D0B0', '#E0D4B8', '#B8C8A8', '#D8C0A8', '#C0CCC0'], walk: '#B0B4A0', road: '#4A4C5A', tex: 'plain', canopy: 'awning', tree: 1, prop: ['bench', 'planter', 'mailbox', 'bike', 'hydrant'] },
    seawall: { floors: [1, 2], body: ['#7EA8C0', '#C8D8E0', '#8EB0A8', '#B0C4D0', '#6E98B8'], walk: '#B8A88C', road: '#4A4858', tex: 'plain', canopy: 'awning', sea: 1, prop: ['bench', 'buoy', 'barrel', 'bins', 'anchor'] }
  };
  const STC = new Map(), G0 = 60, FLH = 46;
  function interior(v) { const r = v.rooms[0], c = baseCanvas(v, r), g = c.getContext('2d'); ambientBack(g, r, 0); drawSign(g, r, 0); drawObjs(g, v, r, 0, null, null, true); lightOverlay(g, r, 0, true, 'I:' + v.did + '/' + v.id + ':' + Math.floor(L().min / 30) + L().weather); return c; }
  function streetBuild(did, SH) {
    build(); const list = BY[did] || [], D0 = DST[did] || DST.center, hr = hour(), wx = L().weather, night = isNight(hr), lit0 = night || hr >= 17.6 || hr < 6.2, top = SH - H, GY = WALL_Y;
    /* 排店面：前後各補幾棟沒有名字的樓，街才不會一開頭就是空的 */
    let x = 0; const lots = [], filler = (n, tag) => { for (let i = 0; i < n; i++) { const hs = hashS(did + tag + i), fw = 120 + hs % 70; lots.push({ v: null, x, w: fw, hs, floors: D0.floors[0] + (hs >>> 3) % (D0.floors[1] - D0.floors[0] + 1), body: D0.body[(hs >>> 5) % D0.body.length] }); x += fw + (hs % 4 === 0 ? 14 : 0); } };
    filler(4, 'L');
    list.forEach((v, i) => { const hs = hashS(v.id + '@' + v.did), s = String(v.sign || v.en || v.id).toUpperCase().replace(/[^A-Z0-9 .&'!+-]/g, '').trim().slice(0, 18), fw = clamp(SPR.textW(s, 2) + 44, 156, 270);
      if (i && hs % 3 === 0) x += 12 + hs % 10;
      lots.push({ v, x, w: fw, s, hs, open: isOpen(v), floors: D0.floors[0] + (hs >>> 3) % (D0.floors[1] - D0.floors[0] + 1), body: D0.body[(hs >>> 5) % D0.body.length] }); x += fw; });
    x += 10; filler(3, 'R');
    const W = x, c = document.createElement('canvas'); c.width = W; c.height = SH; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.translate(0, top);
    const sky0 = drawSky(g, 0, -top, W, top + GY, hr, wx, hashS(did) % 200, true, !D0.sea), fx = [], Y = y => Math.round(y + top);
    if (D0.sea) { const s0 = night ? '#1A2A5A' : '#3A7AC0'; P(g, 0, 176, W, GY - 176, s0); P(g, 0, 176, W, 1, sh(s0, 0.35)); for (let y = 178, k = 0; y < GY; y += 4, k++) dband(g, 0, y, W, 2, sh(s0, 0.3), 0.08 + k * 0.05, 0.04 + k * 0.04); }
    const m = LM(W, SH), baseDk = (hr < 5 || hr >= 19.5 ? 0.5 : hr < 6.5 ? 0.26 : hr >= 18 ? 0.2 : 0) + (wx === 'rain' ? 0.08 : 0), holes = [], glows = [], warm = '#FFDC96';
    const glyphs = (x0, y0, w0, h0, col, seed) => { const rg = rng(seed); for (let gy = y0; gy < y0 + h0 - 5; gy += 8) for (let k = 0; k < w0 * 5; k++) if (rg() < 0.55) P(g, x0 + (k % w0), gy + ((k / w0) | 0), 1, 1, col); };
    for (const lot of lots) {
      const v = lot.v, bx = lot.x, fw = lot.w, hs = lot.hs, rr = rng(hs), r2 = rng(hs + Math.floor(hr) * 7), c0 = lot.body, cd = sh(c0, -0.2), cl = sh(c0, 0.14), cdd = sh(c0, -0.38), th = (v && v.theme) || {}, nc = th.c || NEONC[hs % NEONC.length], c2 = th.c2 || th.trim || NEONC[(hs + 2) % NEONC.length], on = !!(v && lot.open);
      if (v && th.outdoor) {                               /* 公園、廣場、海邊：不是一棟樓，是一道拱門 */
        const hc = th.floor === 'sand' || th.floor === 'water' ? '#6FAF8A' : th.wall2 || '#4FA36B'; m.fill(bx, Y(120), fw, GY - 120, baseDk);
        for (const tx of [bx + 22, bx + fw - 26, bx + fw / 2 + 58, bx + fw / 2 - 62]) { const s = 13 + (Math.round(tx) % 5), ty = GY - 44 - (Math.round(tx) % 9); P(g, tx - 1, ty, 3, 46, sh(hc, -0.55)); pdisc(g, tx, ty - s + 4, s, sh(hc, -0.2)); pdisc(g, tx - 6, ty - 2, s - 5, sh(hc, -0.2)); pdisc(g, tx + 7, ty - 3, s - 5, sh(hc, -0.2)); pdisc(g, tx - 3, ty - s + 1, s - 5, hc); P(g, tx - 6, ty - s - 2, 4, 1, sh(hc, 0.24)); P(g, tx + 3, ty - s + 4, 3, 1, sh(hc, 0.2)); }
        for (let xx = bx; xx < bx + fw; xx += 2) { const hh = Math.round(26 + Math.sin(xx / 13) * 4 + Math.sin(xx / 5) * 2); P(g, xx, GY - hh, 2, hh, sh(hc, -0.1)); P(g, xx, GY - hh, 2, 2, sh(hc, 0.14)); if ((xx * 7) % 11 === 0) P(g, xx, GY - hh + 5 + (xx % 9), 1, 1, sh(hc, 0.3)); }
        const tr = th.trim || '#6E5A88'; for (let xx = bx + 4; xx < bx + fw - 2; xx += 10) { P(g, xx, GY - 22, 3, 22, sh(tr, -0.15)); P(g, xx, GY - 22, 1, 22, sh(tr, 0.2)); P(g, xx, GY - 24, 3, 2, sh(tr, 0.1)); } P(g, bx, GY - 16, fw, 2, tr); P(g, bx, GY - 16, fw, 1, sh(tr, 0.3)); P(g, bx, GY - 7, fw, 2, tr);
        const gw = Math.min(fw - 30, Math.max(96, SPR.textW(lot.s, 2) + 26)), gx0 = Math.round(bx + fw / 2 - gw / 2), pc = '#3B3556';
        P(g, gx0, GY - 22, gw, 22, sh(th.fc || '#9A9AAC', -0.1)); for (let xx = gx0; xx < gx0 + gw; xx += 9) P(g, xx, GY - 22, 1, 22, sh(th.fc || '#9A9AAC', -0.3));
        for (const px of [gx0 - 8, gx0 + gw - 3]) { P(g, px - 1, 94, 13, GY - 94, '#241B3A'); P(g, px, 95, 11, GY - 95, pc); P(g, px, 95, 2, GY - 95, '#6A6290'); P(g, px + 8, 95, 3, GY - 95, '#2A2444'); P(g, px - 2, GY - 6, 15, 6, '#241B3A'); P(g, px - 1, GY - 5, 13, 4, '#5A5278'); P(g, px - 2, 90, 15, 5, '#241B3A'); P(g, px - 1, 91, 13, 3, '#6A6290'); }
        P(g, gx0 - 12, 70, gw + 24, 23, '#0B0920'); P(g, gx0 - 11, 71, gw + 22, 21, on ? SPR.mix(nc, '#150D2C', 0.84) : '#1A1630'); P(g, gx0 - 11, 71, gw + 22, 1, on ? nc : '#4A4468'); P(g, gx0 - 11, 91, gw + 22, 1, on ? nc : '#4A4468');
        SPR.prim.text(g, lot.s, Math.round(bx + fw / 2 - SPR.textW(lot.s, 2) / 2), 77, on ? SPR.mix(nc, '#FFFFFF', 0.35) : '#5A5478', 2);
        if (on) { holes.push([gx0 - 12, 70, gw + 24, 23]); glows.push([bx + fw / 2, 82, gw * 0.6, nc, 0.26]); lot.sign = { k: 'n', x: gx0 - 11, y: 71, w: gw + 22, h: 21 }; }
        else { for (let xx = gx0 + 4; xx < gx0 + gw - 3; xx += 6) { P(g, xx, GY - 60, 2, 60, '#2A2444'); P(g, xx, GY - 60, 1, 60, '#5A5278'); } P(g, gx0 + 2, GY - 62, gw - 4, 3, '#2A2444'); P(g, gx0 + 2, GY - 30, gw - 4, 2, '#2A2444'); }
        lot.hit = [gx0 - 12, 70, gw + 24, GY - 70]; lot.tagY = 66; continue; }
      const topY = G0 - lot.floors * FLH; m.fill(bx - 2, Y(topY - 6), fw + 4, GY - topY + 6, baseDk);
      /* 牆身與紋理 */
      P(g, bx, topY, fw, GY - topY, c0);
      if (D0.tex === 'brick') { for (let y = topY + 5, k = 0; y < G0; y += 6, k++) { P(g, bx + 2, y, fw - 5, 1, cd); for (let xx = bx + 4 + (k % 2) * 7; xx < bx + fw - 6; xx += 14) { P(g, xx, y - 5, 1, 5, cd); if ((xx * 3 + k * 7) % 13 === 0) P(g, xx + 1, y - 5, 13, 5, (xx + k) % 2 ? cl : sh(c0, -0.08)); } } }
      else if (D0.tex === 'panel') { for (let xx = bx + 2; xx < bx + fw - 4; xx += 26) { P(g, xx, topY, 1, G0 - topY, cd); P(g, xx + 1, topY, 1, G0 - topY, cl); } for (let y = topY + FLH; y < G0; y += FLH) dband(g, bx + 2, y - 12, fw - 5, 10, cd, 0, 0.4); }
      else for (let i = 0; i < fw * lot.floors * 0.3; i++) P(g, bx + 3 + ((rr() * (fw - 10)) | 0), topY + 3 + ((rr() * Math.max(1, G0 - topY - 6)) | 0), 2 + ((rr() * 6) | 0), 1, rr() < 0.5 ? cd : cl);
      P(g, bx, topY, 2, GY - topY, cl); P(g, bx + fw - 3, topY, 3, GY - topY, cd); P(g, bx + fw - 1, topY, 1, GY - topY, cdd);
      /* 女兒牆與屋頂上的東西 */
      P(g, bx - 2, topY - 5, fw + 4, 6, cd); P(g, bx - 2, topY - 5, fw + 4, 1, cl); P(g, bx - 2, topY, fw + 4, 1, cdd);
      const roof = (hs >>> 7) % 4;
      if (roof === 0) { const tx = bx + 14 + (hs % 30); P(g, tx, topY - 23, 18, 14, '#5A5278'); P(g, tx - 1, topY - 25, 20, 3, '#3B3556'); P(g, tx + 1, topY - 22, 2, 12, '#8A82B0'); P(g, tx + 15, topY - 22, 2, 13, '#3B3556'); P(g, tx + 2, topY - 9, 2, 4, '#3B3556'); P(g, tx + 14, topY - 9, 2, 4, '#3B3556'); }
      else if (roof === 1) { const ax = bx + fw - 24; P(g, ax, topY - 34, 1, 29, '#3B3556'); P(g, ax - 4, topY - 27, 9, 1, '#3B3556'); P(g, ax - 2, topY - 21, 5, 1, '#3B3556'); P(g, ax - 3, topY - 8, 7, 3, '#3B3556'); if (lit0) fx.push({ k: 'b', x: ax, y: topY - 35 }); }
      else if (roof === 2 && fw > 140) { const bw2 = 52, bh2 = 24, bx0 = Math.round(bx + (fw - bw2) / 2), by0 = topY - bh2 - 11, bc = NEONC[(hs + 1) % NEONC.length]; P(g, bx0 + 8, by0 + bh2, 2, 7, '#2A2444'); P(g, bx0 + bw2 - 10, by0 + bh2, 2, 7, '#2A2444'); P(g, bx0 - 2, by0 - 2, bw2 + 4, bh2 + 4, '#0B0920'); P(g, bx0 - 1, by0 - 1, bw2 + 2, bh2 + 2, '#3B3556'); P(g, bx0, by0, bw2, bh2, lit0 ? SPR.mix(bc, '#140C2C', 0.62) : SPR.mix(c0, '#1E1E36', 0.5));
        glyphs(bx0 + 4, by0 + 4, 9, 14, lit0 ? '#FFFFFF' : sh(c0, 0.1), hs + 9); P(g, bx0 + 18, by0 + 5, 28, 2, lit0 ? bc : sh(c0, 0.1)); P(g, bx0 + 18, by0 + 10, 20, 1, lit0 ? bc : sh(c0, 0.1)); P(g, bx0 + 18, by0 + 14, 24, 1, lit0 ? SPR.mix(bc, '#FFFFFF', 0.5) : sh(c0, 0.1)); P(g, bx0 + 18, by0 + 18, 12, 2, lit0 ? '#FFFFFF' : sh(c0, 0.1));
        if (lit0) { holes.push([bx0 - 1, by0 - 1, bw2 + 2, bh2 + 2]); glows.push([bx0 + bw2 / 2, by0 + bh2 / 2, 46, bc, 0.26]); fx.push({ k: 's', x: bx0, y: by0, w: bw2, h: bh2, c: bc }); } }
      else { for (const ax of [bx + 10, bx + fw - 34]) { P(g, ax, topY - 13, 20, 9, '#241B3A'); P(g, ax + 1, topY - 12, 18, 7, '#9A9EB4'); P(g, ax + 1, topY - 12, 18, 1, '#D0D4E4'); for (let j = 0; j < 3; j++) P(g, ax + 3, topY - 10 + j * 2, 9, 1, '#5A5E72'); P(g, ax + 14, topY - 10, 3, 3, '#3B3F54'); } }
      /* 樓上的窗 */
      for (let f = 0; f < lot.floors; f++) { const fy = G0 - (f + 1) * FLH, nw = Math.max(2, Math.floor((fw - 30) / 36)), gap = nw > 1 ? (fw - 30 - nw * 20) / (nw - 1) : 0;
        P(g, bx + 2, fy + FLH - 2, fw - 5, 1, cd); P(g, bx + 2, fy + FLH - 1, fw - 5, 1, cl);
        for (let i = 0; i < nw; i++) { const wx0 = Math.round(bx + 15 + i * (20 + gap)), wy0 = fy + 8, q = r2(), kind = rr(), litW = baseDk > 0.15 && q < 0.5, lc = q < 0.07 ? '#FF9CCB' : q < 0.18 ? '#A8ECFF' : warm;
          P(g, wx0 - 2, wy0 - 2, 24, 31, cdd); P(g, wx0 - 1, wy0 - 1, 22, 29, cl); P(g, wx0, wy0, 20, 27, litW ? lc : '#27305A');
          if (litW) { P(g, wx0, wy0, 20, 7, SPR.mix(lc, '#FFFFFF', 0.45)); if (kind < 0.5) { P(g, wx0 + 12, wy0 + 12, 5, 15, SPR.mix(lc, '#2A1A3A', 0.55)); pdisc(g, wx0 + 14, wy0 + 10, 2, SPR.mix(lc, '#2A1A3A', 0.55)); } }
          else { P(g, wx0, wy0, 20, 10, '#35427A'); P(g, wx0 + 2, wy0 + 2, 2, 9, 'rgba(255,255,255,.2)'); P(g, wx0 + 5, wy0 + 2, 1, 5, 'rgba(255,255,255,.14)'); }
          if (kind > 0.62 && kind < 0.8) { P(g, wx0, wy0, 6, 27, sh(c2, -0.1)); P(g, wx0 + 2, wy0, 1, 27, sh(c2, 0.14)); P(g, wx0 + 5, wy0, 1, 27, sh(c2, -0.3)); }
          P(g, wx0 + 9, wy0, 2, 27, cdd); P(g, wx0, wy0 + 12, 20, 1, cdd); P(g, wx0 - 3, wy0 + 28, 26, 2, cl); P(g, wx0 - 3, wy0 + 30, 26, 1, cdd);
          if (kind > 0.8) { P(g, wx0 + 2, wy0 + 31, 16, 8, '#241B3A'); P(g, wx0 + 3, wy0 + 32, 14, 6, '#A4A8BC'); P(g, wx0 + 3, wy0 + 32, 14, 1, '#D8DCEC'); P(g, wx0 + 4, wy0 + 34, 8, 1, '#5A5E72'); P(g, wx0 + 4, wy0 + 36, 8, 1, '#5A5E72'); P(g, wx0 + 14, wy0 + 34, 2, 2, '#3B3F54'); }
          else if (kind < 0.16) { P(g, wx0 - 1, wy0 + 24, 22, 4, '#8A5A3C'); P(g, wx0 - 1, wy0 + 24, 22, 1, '#B07A54'); for (let j = 0; j < 4; j++) { pdisc(g, wx0 + 2 + j * 5, wy0 + 22, 2, j % 2 ? '#4FA36B' : '#6FC38A'); if (j % 2) P(g, wx0 + 2 + j * 5, wy0 + 20, 1, 1, '#FF8FB8'); } }
          if (litW) { holes.push([wx0, wy0, 20, 27]); glows.push([wx0 + 10, wy0 + 14, 20, lc, 0.14]); } } }
      /* 側招牌、落水管 */
      P(g, bx + 5, topY + 2, 2, G0 - topY - 2, cdd); P(g, bx + 5, topY + 2, 1, G0 - topY - 2, cd); for (let y = topY + 20; y < G0; y += 40) P(g, bx + 4, y, 4, 2, cdd);
      if ((hs >>> 9) % 2 === 0 || (v && lot.floors > 1)) { const sw = 9, sx0 = bx + fw - 14, nfl = Math.min(lot.floors, 2), sy0 = G0 - nfl * FLH + 6, shh = nfl * FLH - 14, lit = v ? on : lit0, sc = v ? nc : NEONC[(hs + 3) % NEONC.length];
        P(g, sx0 - 4, sy0 + 5, 4, 2, cdd); P(g, sx0 - 4, sy0 + shh - 7, 4, 2, cdd); P(g, sx0 - 1, sy0 - 1, sw + 2, shh + 2, '#0B0920'); P(g, sx0, sy0, sw, shh, lit ? SPR.mix(sc, '#170E30', 0.78) : '#1A1630'); P(g, sx0, sy0, sw, 1, lit ? sc : '#4A4468'); P(g, sx0, sy0 + shh - 1, sw, 1, lit ? sc : '#4A4468');
        glyphs(sx0 + 1, sy0 + 3, sw - 2, shh - 4, lit ? sc : '#4A4468', hs + 5);
        if (lit) { holes.push([sx0 - 1, sy0 - 1, sw + 2, shh + 2]); glows.push([sx0 + 4, sy0 + shh / 2, 30, sc, 0.3]); fx.push({ k: 's', x: sx0, y: sy0, w: sw, h: shh, c: sc }); } }
      /* 一樓 */
      P(g, bx, G0, fw, GY - G0, cd); P(g, bx, G0, fw, 2, cdd); P(g, bx, G0 + 22, 8, GY - G0 - 22, c0); P(g, bx + fw - 8, G0 + 22, 8, GY - G0 - 22, c0); P(g, bx, G0 + 22, 2, GY - G0 - 22, cl); P(g, bx + fw - 2, G0 + 22, 2, GY - G0 - 22, cdd); P(g, bx, GY - 7, fw, 7, cdd); P(g, bx, GY - 7, fw, 1, cd);
      if (!v) {                                           /* 沒名字的樓：鐵捲門或住家的門 */
        const gx = bx + 14, gw = fw - 28; if (hs % 2) { P(g, gx - 2, G0 + 30, gw + 4, GY - G0 - 30, '#241B3A'); for (let yy = G0 + 32; yy < GY - 1; yy += 4) { P(g, gx, yy, gw, 3, '#6A6E84'); P(g, gx, yy, gw, 1, '#9A9EB4'); } P(g, gx + gw / 2 - 4, GY - 9, 8, 3, '#3B3F54'); glyphs(gx + 10, G0 + 50, 12, 30, NEONC[hs % NEONC.length], hs); glyphs(gx + gw - 40, G0 + 70, 9, 22, NEONC[(hs + 2) % NEONC.length], hs + 1); }
        else { const dx = bx + (fw >> 1) - 14; P(g, dx - 2, G0 + 44, 32, GY - G0 - 44, '#241B3A'); P(g, dx, G0 + 46, 28, GY - G0 - 46, sh(c2, -0.3)); P(g, dx + 3, G0 + 50, 22, 30, sh(c2, -0.42)); P(g, dx + 3, G0 + 84, 22, 38, sh(c2, -0.42)); P(g, dx + 4, G0 + 51, 20, 1, sh(c2, -0.1)); P(g, dx + 22, G0 + 90, 3, 5, '#FFD27F'); P(g, dx + 6, G0 + 34, 16, 8, '#241B3A'); P(g, dx + 7, G0 + 35, 14, 6, lit0 ? warm : '#35427A'); if (lit0) { holes.push([dx + 7, G0 + 35, 14, 6]); glows.push([dx + 14, G0 + 60, 30, warm, 0.2]); }
          for (const wx0 of [bx + 16, bx + fw - 40]) if (Math.abs(wx0 + 12 - dx - 14) > 34) { P(g, wx0 - 2, G0 + 48, 28, 36, cdd); P(g, wx0, G0 + 50, 24, 32, '#27305A'); P(g, wx0, G0 + 50, 24, 10, '#35427A'); P(g, wx0 + 11, G0 + 50, 2, 32, cdd); for (let yy = G0 + 52; yy < G0 + 82; yy += 5) P(g, wx0, yy, 24, 1, '#1A2048'); P(g, wx0 - 3, G0 + 84, 30, 2, cl); } }
        continue; }
      /* 招牌 */
      const sbx = bx + 6, sbw = fw - 12, tw = SPR.textW(lot.s, 2); P(g, sbx, G0 + 2, sbw, 21, '#0B0920'); P(g, sbx + 1, G0 + 3, sbw - 2, 19, on ? SPR.mix(nc, '#150D2C', 0.84) : '#1A1630'); P(g, sbx + 1, G0 + 3, sbw - 2, 1, on ? nc : '#4A4468'); P(g, sbx + 1, G0 + 21, sbw - 2, 1, on ? nc : '#4A4468'); P(g, sbx + 1, G0 + 3, 1, 19, on ? nc : '#4A4468'); P(g, sbx + sbw - 2, G0 + 3, 1, 19, on ? nc : '#4A4468');
      for (const px of [sbx + 3, sbx + sbw - 5]) for (const py of [G0 + 5, G0 + 18]) P(g, px, py, 2, 2, on ? SPR.mix(nc, '#150D2C', 0.4) : '#3B3556');
      SPR.prim.text(g, lot.s, Math.round(bx + fw / 2 - tw / 2), G0 + 8, on ? SPR.mix(nc, '#FFFFFF', 0.4) : '#5A5478', 2);
      if (on) { holes.push([sbx, G0 + 2, sbw, 21]); glows.push([bx + fw / 2, G0 + 12, fw * 0.45, nc, 0.28]); lot.sign = { k: 'n', x: sbx + 1, y: G0 + 3, w: sbw - 2, h: 19 }; }
      /* 雨遮 */
      const cy = G0 + 26;
      if (D0.canopy === 'awning') { P(g, bx + 3, cy - 1, fw - 6, 1, '#241B3A'); for (let xx = bx + 4, k = 0; xx < bx + fw - 4; xx += 8, k++) { const ac = k % 2 ? '#F4F1F8' : c2, ww = Math.min(8, bx + fw - 4 - xx); P(g, xx, cy, ww, 9, ac); P(g, xx, cy, ww, 1, sh(ac, 0.22)); P(g, xx, cy + 7, ww, 2, sh(ac, -0.16)); P(g, xx + 1, cy + 9, ww - 2, 2, ac); P(g, xx + 2, cy + 11, Math.max(0, ww - 4), 1, sh(ac, -0.18)); } dband(g, bx + 8, cy + 12, fw - 16, 7, '#0E0A22', 0.55, 0.05); }
      else { P(g, bx + 2, cy, fw - 4, 7, '#241B3A'); P(g, bx + 3, cy + 1, fw - 6, 5, '#3B3556'); P(g, bx + 3, cy + 1, fw - 6, 1, '#7A72A0'); P(g, bx + 5, cy + 7, fw - 10, 1, on ? nc : '#2A2444'); if (on) holes.push([bx + 5, cy + 7, fw - 10, 1]); dband(g, bx + 8, cy + 8, fw - 16, 7, '#0E0A22', 0.55, 0.05); }
      if (D0.lantern) for (let xx = bx + 16; xx < bx + fw - 16; xx += 28) { P(g, xx + 2, cy + 12, 1, 3, '#241B3A'); P(g, xx - 1, cy + 15, 7, 8, '#241B3A'); P(g, xx, cy + 15, 5, 8, '#D8403C'); P(g, xx + 1, cy + 14, 3, 1, '#E8B63A'); P(g, xx + 1, cy + 23, 3, 1, '#E8B63A'); P(g, xx + 1, cy + 17, 1, 4, '#FF9A80'); if (lit0) { holes.push([xx - 1, cy + 14, 7, 10]); glows.push([xx + 2, cy + 19, 16, '#FF9A70', 0.32]); } }
      /* 櫥窗：之後把真的室內畫面貼進來 */
      const wx0 = bx + 14, ww = fw - 14 - 52, wy0 = 110, wh = 92;
      P(g, wx0 - 3, wy0 - 3, ww + 6, wh + 6, '#241B3A'); P(g, wx0 - 2, wy0 - 2, ww + 4, wh + 4, cl); P(g, wx0 - 1, wy0 - 1, ww + 2, wh + 2, '#241B3A'); P(g, wx0, wy0, ww, wh, on ? SPR.mix(th.wall || '#C7BCE0', '#1A1433', 0.25) : '#141028');
      if (!on) { for (let yy = wy0 + 1; yy < wy0 + wh; yy += 4) { P(g, wx0, yy, ww, 2, '#34304E'); P(g, wx0, yy + 2, ww, 1, '#0C0A1C'); } P(g, wx0 + ww / 2 - 15, wy0 + wh / 2 - 6, 30, 11, '#0B0920'); P(g, wx0 + ww / 2 - 14, wy0 + wh / 2 - 5, 28, 9, '#3B3556'); SPR.prim.text(g, 'CLOSED', Math.round(wx0 + ww / 2 - 11), Math.round(wy0 + wh / 2 - 3), '#B0ACC8', 1); }
      else { lot.win = [wx0, wy0, ww, wh]; holes.push([wx0, wy0, ww, wh]); glows.push([wx0 + ww / 2, GY + 12, ww * 0.62, warm, 0.24]); }
      P(g, wx0 - 4, wy0 + wh + 3, ww + 8, 2, cl); P(g, wx0 - 4, wy0 + wh + 5, ww + 8, 1, '#241B3A'); P(g, wx0 + 6, GY - 5, 12, 1, '#0C0A1C'); P(g, wx0 + 6, GY - 3, 12, 1, '#0C0A1C');
      /* 門 */
      const dx = bx + fw - 46, dy = 100; P(g, dx - 3, dy - 3, 38, GY - dy + 3, '#241B3A'); P(g, dx - 2, dy - 2, 36, GY - dy + 2, cl); P(g, dx - 1, dy - 1, 34, GY - dy + 1, '#241B3A'); P(g, dx, dy, 32, GY - dy, on ? '#2E5A6A' : '#1E2238');
      P(g, dx + 2, dy + 2, 28, 74, on ? SPR.mix(th.wall || '#C7BCE0', '#16304A', 0.5) : '#262C48'); P(g, dx + 4, dy + 4, 3, 46, 'rgba(255,255,255,.22)'); P(g, dx + 9, dy + 4, 1, 26, 'rgba(255,255,255,.16)'); P(g, dx + 2, dy + 78, 28, GY - dy - 80, on ? '#254A58' : '#1A1E34'); P(g, dx + 3, dy + 79, 26, 1, on ? '#3E7486' : '#2A3050'); P(g, dx + 5, dy + 84, 22, GY - dy - 90, on ? '#1E3E4A' : '#15182A'); P(g, dx + 25, dy + 60, 3, 11, '#FFD27F'); P(g, dx + 25, dy + 60, 1, 11, '#FFF0C0'); P(g, dx - 4, GY - 2, 40, 2, '#5A5278');
      P(g, dx + 4, dy + 24, 24, 9, '#0B0920'); P(g, dx + 5, dy + 25, 22, 7, on ? '#1E7A54' : '#4A4A5A'); SPR.prim.text(g, on ? 'OPEN' : 'SHUT', dx + 9, dy + 26, on ? '#B8FFD8' : '#B0B0C0', 1);
      if (on) { holes.push([dx + 2, dy + 2, 28, 74]); glows.push([dx + 16, GY + 10, 30, warm, 0.2]); }
      lot.hit = [bx + 2, G0, fw - 4, GY - G0]; lot.tagY = G0 - 4;
    }
    /* 人行道、路緣、馬路 */
    const wk = D0.walk, rc = D0.road, rp = rng(hashS(did) + 17); P(g, 0, GY, W, 28, wk); m.fill(0, Y(GY), W, H - GY, baseDk);
    for (const [yy, rh, k] of [[0, 7, 0], [7, 9, 1], [16, 12, 2]]) { const len = 26 + k * 5; for (let xx = -((k * 13) % len); xx < W; xx += len) { const q = rp(); if (q < 0.2) P(g, xx, GY + yy, len, rh, sh(wk, -0.07)); else if (q > 0.86) P(g, xx, GY + yy, len, rh, sh(wk, 0.06)); P(g, xx, GY + yy, 1, rh, sh(wk, -0.2)); P(g, xx + 1, GY + yy + 1, len - 2, 1, sh(wk, 0.1)); if (q > 0.47 && q < 0.5) { P(g, xx + 6, GY + yy + 3, 5, 1, sh(wk, -0.24)); P(g, xx + 10, GY + yy + 4, 4, 1, sh(wk, -0.24)); } } P(g, 0, GY + yy, W, 1, sh(wk, -0.2)); }
    P(g, 0, GY, W, 2, sh(wk, -0.36)); dband(g, 0, GY + 2, W, 6, '#0E0A22', 0.45, 0.05);
    P(g, 0, GY + 28, W, 3, sh(wk, 0.22)); P(g, 0, GY + 30, W, 1, sh(wk, -0.34)); for (let xx = 60; xx < W; xx += 230) { P(g, xx, GY + 28, 14, 2, '#241B3A'); for (let j = 0; j < 4; j++) P(g, xx + 1 + j * 3, GY + 28, 2, 2, '#4A4468'); }
    P(g, 0, GY + 31, W, H - GY - 31, rc); for (let i = 0; i < W * 0.5; i++) P(g, (rp() * W) | 0, GY + 32 + ((rp() * 23) | 0), rp() < 0.3 ? 2 : 1, 1, rp() < 0.6 ? sh(rc, -0.14) : sh(rc, 0.12));
    for (let xx = 10; xx < W; xx += 46) { P(g, xx, GY + 43, 20, 2, '#C8C4DC'); P(g, xx + 3 + ((rp() * 10) | 0), GY + 43, 3, 1, rc); } P(g, 0, H - 3, W, 1, sh(rc, 0.2)); P(g, 0, H - 2, W, 2, sh(rc, -0.4));
    for (let xx = 150; xx < W; xx += 420) { P(g, xx, GY + 35, 16, 5, sh(rc, -0.3)); P(g, xx + 1, GY + 36, 14, 3, sh(rc, 0.1)); for (let j = 0; j < 4; j++) P(g, xx + 2 + j * 3, GY + 37, 1, 1, sh(rc, -0.3)); }
    if (wx === 'rain') { const sk = skyColors(hr, wx)[1]; for (let i = 0; i < W / 90; i++) { const px = (rp() * (W - 50)) | 0, py = GY + 34 + ((rp() * 14) | 0), pw = 20 + ((rp() * 30) | 0); dband(g, px, py, pw, 4, SPR.mix(sk, '#FFFFFF', 0.2), 0.5, 0.2); P(g, px + 3, py + 1, pw - 8, 1, SPR.mix(sk, '#FFFFFF', 0.45)); } }
    /* 路燈、行道樹與路邊的東西（都在店面交界，不擋門） */
    const env = { min: L().min, sky: () => {} }, lamps = [];
    lots.forEach((lot, i) => { let px = lot.x - 6; if (i === 0) return;
      if (i % 2 === 0) { SPR.draw(g, 'lamp', px - 8, BASE - 150, 16, 150, { s: lit0 ? 1 : 0 }, 0, env); lamps.push(px); }
      else if (D0.tree && (!lots[i - 1].v || (lots[i - 1].v.theme || {}).outdoor)) { px = lot.x - 34; g.fillStyle = 'rgba(16,9,40,.3)'; g.fillRect(px - 16, BASE, 32, 2); SPR.draw(g, 'tree', px - 30, BASE - 132, 60, 132, { c: (ST() && ST().treeC && ST().treeC()) || '#4FA36B' }, 0, env); } /* 行道樹只種在沒有店門的地方 */
      else { px = lot.x + 12; const k = D0.prop[(lot.hs >>> 2) % D0.prop.length], sz = SPR.size(k), pc = k === 'vending' || k === 'kiosk' ? NEONC[lot.hs % NEONC.length] : undefined; g.fillStyle = 'rgba(16,9,40,.34)'; g.fillRect(px - sz[0] / 2 + 3, BASE, sz[0] - 6, 2); SPR.draw(g, k, Math.round(px - sz[0] / 2), BASE - sz[1], sz[0], sz[1], { c: pc }, 0, env); if (pc) glows.push([px, BASE - sz[1] / 2, 40, pc, 0.3]); } });
    /* 光：不被壓暗的地方、路燈的光錐、招牌與櫥窗照出來的色光 */
    for (const [hx0, hy0, hw, hh] of holes) m.fill(Math.round(hx0), Y(hy0), Math.round(hw), Math.round(hh), 0);
    if (baseDk > 0.14) { for (const px of lamps) { m.cone(px, Y(BASE - 138), [255, 226, 172], 0.55, 0.3, Y(246)); m.point(px, Y(BASE - 142), 26, [255, 236, 190], 0.5); m.fill(px - 6, Y(BASE - 148), 12, 8, 0); }
      for (const [gx, gy, rad, col, pow] of glows) m.point(Math.round(gx), Y(gy), Math.round(rad), rgbOf(SPR.mix(col, '#FFFFFF', 0.2)), pow); }
    /* 遠景會動的招牌：被前面的樓擋住的就不要再畫出來 */
    for (const f of sky0) { const fw0 = f.w || 1, lot = lots.find(l => f.x + fw0 > l.x - 3 && f.x < l.x + l.w + 3); if (!lot || (lot.v && lot.v.theme && lot.v.theme.outdoor ? f.y + (f.h || 1) < 66 : f.y + (f.h || 1) < G0 - lot.floors * FLH - 34)) fx.push(f); }
    const lm = m.bake([14, 9, 42], baseDk > 0.3 ? 0.62 : 0.44);
    return { did, c, g, W, SH, top, lots, lm, fx, night, lit0, pending: lots.filter(l => l.win) };
  }
  /* 小車：畫一次存起來，之後直接貼 */
  const CARS = new Map();
  function carSprite(kind, c) {
    const key = kind + c; if (CARS.has(key)) return CARS.get(key);
    const w = kind === 'van' ? 58 : kind === 'scooter' ? 24 : 46, hh = kind === 'van' ? 26 : 20, cv = document.createElement('canvas'); cv.width = w; cv.height = hh; const g = cv.getContext('2d'), B = (...a) => SPR.prim.B(g, ...a), OLc = '#241B3A';
    if (kind === 'scooter') { P(g, 3, 18, 18, 1, 'rgba(16,9,40,.4)'); B(4, 9, 14, 6, c); P(g, 15, 3, 2, 8, OLc); P(g, 13, 2, 6, 2, OLc); P(g, 6, 6, 8, 4, OLc); P(g, 7, 7, 6, 2, '#3B3556'); pdisc(g, 5, 15, 3, '#1A1630'); pdisc(g, 18, 15, 3, '#1A1630'); P(g, 5, 15, 1, 1, '#8A86A8'); P(g, 18, 15, 1, 1, '#8A86A8'); P(g, 19, 6, 2, 2, '#FFF2C0'); P(g, 3, 10, 1, 2, '#FF5C7A'); }
    else if (kind === 'van') { P(g, 4, 25, 50, 1, 'rgba(16,9,40,.4)'); B(0, 3, 44, 19, c); B(42, 9, 16, 13, sh(c, -0.08)); P(g, 44, 11, 10, 6, '#9FD8F0'); P(g, 45, 11, 3, 2, '#E8F8FF'); P(g, 4, 7, 34, 2, sh(c, 0.3)); P(g, 6, 12, 20, 6, sh(c, -0.14)); SPR.prim.text(g, 'EX', 9, 13, '#FFFFFF', 1); pdisc(g, 11, 21, 4, '#1A1630'); pdisc(g, 46, 21, 4, '#1A1630'); P(g, 10, 20, 2, 2, '#8A86A8'); P(g, 45, 20, 2, 2, '#8A86A8'); P(g, 56, 16, 2, 3, '#FFF2C0'); P(g, 0, 16, 1, 3, '#FF5C7A'); }
    else { P(g, 4, 19, 38, 1, 'rgba(16,9,40,.4)'); B(0, 8, 46, 9, c); B(9, 0, 26, 10, sh(c, -0.1)); P(g, 11, 2, 10, 6, '#9FD8F0'); P(g, 23, 2, 10, 6, '#9FD8F0'); P(g, 12, 2, 3, 2, '#E8F8FF'); P(g, 24, 2, 3, 2, '#E8F8FF'); P(g, 2, 13, 42, 1, sh(c, -0.3)); pdisc(g, 10, 16, 3, '#1A1630'); pdisc(g, 36, 16, 3, '#1A1630'); P(g, 9, 15, 2, 2, '#8A86A8'); P(g, 35, 15, 2, 2, '#8A86A8'); P(g, 44, 10, 2, 3, '#FFF2C0'); P(g, 0, 10, 1, 3, '#FF5C7A'); P(g, 6, 18, 34, 1, 'rgba(63,246,255,.55)'); }
    CARS.set(key, cv); return cv;
  }
  function street(did) {
    build(); const cv = h('canvas'), hot = h('div', { class: 'nv-st-hot' }), el = h('div', { class: 'nv-street' }, [cv, hot]);
    const st = { cam: 0, tgt: null, dir: 1, S: null, k: 2, vw: 0, SH: 0, last: 0, t0: 0, inset: 0, hold: 0, drag: null, moved: false, walkers: null, cars: null, key: '', raf: 0, bound: false };
    const vg = cv.getContext('2d');
    const layout = () => { const r = el.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return false; const d = window.devicePixelRatio || 1, k = Math.max(1, Math.round(r.height * d / (r.width < 880 ? 330 : 500))) / d, SH = Math.ceil(r.height / k), vw = Math.ceil(r.width / k);
      if (cv.width !== vw || cv.height !== SH) { cv.width = vw; cv.height = SH; } vg.imageSmoothingEnabled = false; cv.style.width = vw * k + 'px'; cv.style.height = SH * k + 'px'; st.k = k; st.vw = vw; st.SH = SH;
      const pn = el.parentNode && el.parentNode.querySelector('.dv-panel'), pr = pn && pn.getBoundingClientRect(); st.inset = pr && r.width >= 880 ? Math.max(0, (pr.right - r.left) / k) : 0; return true; };
    const camFor = lot => clamp(lot.x + lot.w / 2 - (st.inset + (st.vw - st.inset) / 2), 0, Math.max(0, st.S.W - st.vw));
    const ensure = () => { const key = did + ':' + Math.floor(L().min / 30) + L().weather + ':' + st.SH + ':' + (ST() && ST().seasonKey ? ST().seasonKey() : ''); if (key === st.key) return; st.key = key; let S = STC.get(key); if (!S) { STC.clear(); S = streetBuild(did, st.SH); STC.set(key, S); } /* 一次只留一條街，省記憶體 */ const first = !st.S; st.S = S;
      const vl = S.lots.filter(l => l.v); if (first && vl.length) st.cam = camFor(vl[0]); st.lo = vl.length ? camFor(vl[0]) : 0; st.hi = vl.length ? camFor(vl[vl.length - 1]) : 0;
      /* 店面上的名牌（也是點擊區） */
      hot.textContent = ''; for (const lot of vl) { const v = lot.v, [hx0, hy0, hw, hh] = lot.hit, b = h('button', { class: 'nv-st-b' + (lot.open ? '' : ' shut') + (ST() && ST().venueMark && ST().venueMark(did, v.id) ? ' has-story' : ''), tabindex: '-1', 'aria-hidden': 'true', 'data-vid': v.id, onclick: () => { if (st.moved) return; if (lot.open) openV(did, v.id); else { N().sfx('error'); N().toast(v.n + '現在休息中，' + hh2(v) + ' 開門'); } } }, [h('i', { class: 'nv-st-tag', text: v.n })]);
          Object.assign(b.style, { left: hx0 * st.k + 'px', top: (hy0 + S.top) * st.k + 'px', width: hw * st.k + 'px', height: hh * st.k + 'px' }); b.firstChild.style.top = (lot.tagY - hy0) * st.k + 'px'; hot.append(b); }
      /* 路人：現在人在這一區的 NPC */
      const hr = hour(), here = Object.values(NPCS).filter(e => { const w = whereIs(e, hr); return w && w.v.did === did; }).sort((a, b) => hashS(a.p.n) - hashS(b.p.n)).slice(0, 7);
      st.walkers = here.map((e, i) => ({ p: e.p, x: (hashS(e.p.n) % 1000) / 1000 * S.W, dir: i % 2 ? -1 : 1, sp: 16 + (hashS(e.p.n + 's') % 14), step: i * 5, foot: 236 + (i % 3) * 2, last: null }));
      const cc = ['#E8506B', '#3FA8D8', '#F0C040', '#7A6EC8', '#E8E4F0', '#48B890']; st.cars = [0, 1, 2, 3].map(i => ({ kind: ['car', 'van', 'scooter', 'car'][i], c: cc[(hashS(did) + i * 2) % cc.length], x: (i * 577 + hashS(did)) % S.W, dir: i % 2 ? -1 : 1, sp: 62 + i * 17, y: i % 2 ? 251 : 266 })); };
    const hh2 = v => { const o = v.open || [0, 24]; return (o[0] % 24) + ':00'; };
    const draw = (now, still) => { const S = st.S, g = vg, cam = Math.round(st.cam), W = S.W;
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(S.c, -cam, 0); g.translate(-cam, S.top);
      if (!still) { ambientFx(g, { theme: { outdoor: true, floor: 'stone' }, cw: W, _sky: S.fx }, now);
        for (const lot of S.lots) if (lot.sign && Math.floor(now / 110 + lot.x) % 97 < 2) P(g, lot.sign.x, lot.sign.y, lot.sign.w, lot.sign.h, 'rgba(11,9,32,.6)'); }
      /* 路人 */
      npcBudget = 2; const ws = (st.walkers || []).slice().sort((a, b) => a.foot - b.foot);
      for (const wk of ws) { if (wk.x < cam - 60 || wk.x > cam + st.vw + 60) continue; const fx0 = Math.round(wk.x), fy = wk.foot; g.fillStyle = 'rgba(16,9,40,.34)'; g.fillRect(fx0 - 9, fy - 1, 18, 1); g.fillRect(fx0 - 13, fy, 26, 2); g.fillRect(fx0 - 9, fy + 2, 18, 1);
        let sp = still ? null : npcSprite(wk.p, 'walk', Math.floor(wk.step / 7), wk.dir > 0 ? 'E' : 'W'); if (sp) wk.last = sp; else sp = wk.last || npcSprite(wk.p, 'still'); if (sp) g.drawImage(sp, Math.round(wk.x - VIEW.w / 2), fy - VFOOT); }
      for (const cr of st.cars || []) { if (cr.x < cam - 80 || cr.x > cam + st.vw + 80) continue; const sp = carSprite(cr.kind, cr.c), x0 = Math.round(cr.x - sp.width / 2), y0 = cr.y - sp.height; if (cr.dir > 0) g.drawImage(sp, x0, y0); else { g.save(); g.translate(x0 + sp.width, y0); g.scale(-1, 1); g.drawImage(sp, 0, 0); g.restore(); } }
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(S.lm.dark, -cam, 0); g.save(); g.globalCompositeOperation = 'lighter'; g.drawImage(S.lm.lit, -cam, 0); g.restore();
      g.translate(-cam, S.top);
      if (S.lit0) for (const cr of st.cars || []) { if (cr.x < cam - 120 || cr.x > cam + st.vw + 120) continue; const fxh = Math.round(cr.x + cr.dir * (carSprite(cr.kind, cr.c).width / 2)), y0 = cr.y - 9; for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,242,192,' + (0.3 - i * 0.07).toFixed(2) + ')'; g.fillRect(cr.dir > 0 ? fxh + i * 7 : fxh - (i + 1) * 7, y0 - i, 7, 3 + i * 2); } }
      if (!still && ST() && ST().fx) { try { ST().fx(g, cam, st.vw, -S.top, S.SH, now); } catch (e) { /* 略過 */ } }
      if (L().weather === 'rain' && !still) { g.fillStyle = 'rgba(200,220,255,.5)'; for (let i = 0; i < st.vw / 6; i++) { const x = cam + Math.round((i * 53 + now / 4) % st.vw), y = Math.round((i * 97 + now / 2.2) % S.SH) - S.top; g.fillRect(x, y, 1, 4); g.fillRect(x - 1, y + 4, 1, 2); } }
      g.setTransform(1, 0, 0, 1, 0, 0); hot.style.transform = 'translate3d(' + (-cam * st.k) + 'px,0,0)'; };
    const loop = now => { if (!el.isConnected) { st.raf = 0; return; } st.raf = requestAnimationFrame(loop);
      if (now - st.last < 33) return; const dt = Math.min(0.1, (now - (st.last || now)) / 1000); st.last = now;
      if (!st.vw && !layout()) return; ensure(); if (!st.S) return; const S = st.S, still = N().reduced(), maxCam = Math.max(0, S.W - st.vw);
      if (!st.bound) { st.bound = true; const pn = el.parentNode; if (pn) for (const b of pn.querySelectorAll('.pl-v[data-vid]')) { const go = () => { const lot = st.S && st.S.lots.find(l => l.v && l.v.id === b.dataset.vid); if (lot) { st.tgt = camFor(lot); st.hold = performance.now() + 6000; } }; b.addEventListener('mouseenter', go); b.addEventListener('focus', go); } }
      /* 一次貼一間店的櫥窗，不要卡住畫面 */
      if (S.pending.length) { const lot = S.pending.shift(), v = lot.v, [wx0, wy0, ww, wh] = lot.win; try { const ic = interior(v), sx = clamp(Math.round(v.w * 0.42 - ww / 2), 56, Math.max(56, v.w - ww - 8)); S.g.drawImage(ic, sx, BASE + 4 - wh, ww, wh, wx0, wy0, ww, wh); } catch (e) { /* 畫不出來就留底色 */ }
        P(S.g, wx0 + Math.round(ww / 2) - 1, wy0, 2, wh, '#241B3A'); P(S.g, wx0 + 4, wy0 + 3, 3, 26, 'rgba(255,255,255,.16)'); P(S.g, wx0 + 9, wy0 + 3, 1, 14, 'rgba(255,255,255,.12)'); P(S.g, wx0 + Math.round(ww / 2) + 5, wy0 + 3, 2, 18, 'rgba(255,255,255,.12)'); P(S.g, wx0, wy0, ww, 1, 'rgba(11,9,32,.35)'); }
      /* 鏡頭：拖曳 ＞ 游標指到卡片 ＞ 自己慢慢左右看 */
      if (!st.drag) { if (st.tgt != null) { st.cam += (st.tgt - st.cam) * Math.min(1, dt * 5); if (Math.abs(st.tgt - st.cam) < 0.6) { st.cam = st.tgt; st.tgt = null; } }
        else if (!still && now > st.hold && st.hi > st.lo) { st.cam += st.dir * 7 * dt; if (st.cam >= st.hi) { st.cam = st.hi; st.dir = -1; st.hold = now + 1600; } else if (st.cam <= st.lo) { st.cam = st.lo; st.dir = 1; st.hold = now + 1600; } } }
      st.cam = clamp(st.cam, 0, maxCam);
      if (!still) { for (const wk of st.walkers) { wk.x += wk.dir * wk.sp * dt; wk.step += wk.sp * dt; if (wk.x > S.W + 40) wk.x = -40; else if (wk.x < -40) wk.x = S.W + 40; }
        for (const cr of st.cars) { cr.x += cr.dir * cr.sp * dt; if (cr.x > S.W + 200) cr.x = -200; else if (cr.x < -200) cr.x = S.W + 200; } }
      draw(now, still); };
    /* 拖曳左右看 */
    el.addEventListener('pointerdown', e => { st.drag = { x: e.clientX, cam: st.cam }; st.moved = false; });
    el.addEventListener('pointermove', e => { if (!st.drag) return; const dx = e.clientX - st.drag.x; if (Math.abs(dx) > 6) { st.moved = true; el.classList.add('dragging'); } if (st.moved) { st.cam = st.drag.cam - dx / st.k; st.tgt = null; } });
    const up = () => { if (st.drag) { st.drag = null; st.hold = performance.now() + 5000; el.classList.remove('dragging'); setTimeout(() => { st.moved = false; }, 0); } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
    const onRs = () => { if (!el.isConnected) { window.removeEventListener('resize', onRs); return; } st.vw = 0; };
    window.addEventListener('resize', onRs);
    st.raf = requestAnimationFrame(loop);
    el._st = st; return el;
  }

  /* ---------- 行政區畫面用的場所列表 ---------- */
  const THUMB = new Map();
  function thumb(v) {
    const k = v.did + '/' + v.id + ':' + Math.floor(L().min / 120); if (THUMB.has(k)) return THUMB.get(k);
    const r = v.rooms[0], c = baseCanvas(v, r), g = c.getContext('2d'); ambientBack(g, r, 0); drawSign(g, r, 0); drawObjs(g, v, r, 0, null, null); lightOverlay(g, r, 0, true, 'T:' + k);
    const t = document.createElement('canvas'); t.width = Math.round(v.w / 2); t.height = H / 2; const tg = t.getContext('2d'); tg.imageSmoothingEnabled = false; tg.drawImage(c, 0, 0, v.w, H, 0, 0, t.width, t.height);
    THUMB.set(k, t); return t;
  }
  function listEls(did) {
    build(); const out = [];
    for (const v of BY[did] || []) { const open = isOpen(v), [d, t] = progress(v), tc = thumb(v), img = document.createElement('canvas'); img.width = tc.width; img.height = tc.height; img.getContext('2d').drawImage(tc, 0, 0); img.className = 'pl-thumb'; img.setAttribute('aria-hidden', 'true');
      const j = jobOf(v), who = npcHere(v, 0).length + v.rooms.slice(1).reduce((s, r, i) => s + npcHere(v, i + 1).length, 0);
      out.push(h('button', { class: 'pl-card pl-v px' + (open ? '' : ' shut'), 'data-vid': v.id, onclick: () => isOpen(v) ? openV(did, v.id) : (N().sfx('error'), N().toast(v.n + '現在休息中，' + hh(v.open[0]) + ' 開門')) },
        [img, h('span', { class: 'pl-en', text: v.en || '' }), h('b', { text: v.n }), h('small', { text: v.sub || '' }),
          h('span', { class: 'pl-row' }, [h('span', { class: 'pl-tag' + (open ? ' on' : ''), text: open ? '營業中' : '休息中・' + hh(v.open[0]) + ' 開' }), h('span', { class: 'pl-prog', text: d ? '探索 ' + d + '/' + t : '還沒去過' }), v.rooms.length > 1 ? h('span', { class: 'pl-prog', text: v.rooms.length + ' 個房間' }) : null, h('span', { class: 'pl-prog pl-count', text: open && who ? who + ' 人在' : '' }), ST() && ST().venueMark && ST().venueMark(did, v.id) ? h('span', { class: 'pl-prog has-story', text: '有故事' }) : null, v.fee ? h('span', { class: 'pl-prog', text: '入場 ' + money(v.fee) }) : null, j && rankOf(j.n) ? h('span', { class: 'pl-prog rank', text: RANKS[rankOf(j.n)][1] }) : null])])); }
    return out;
  }
  // 讓跨班時段的卡片保留焦點、街景鏡頭與縮圖。
  function refreshHours(did) {
    const cards = document.querySelectorAll('#cvDistrict .pl-v[data-vid]');
    for (const card of cards) {
      const v = BY[did]?.find(q=>q.id===card.dataset.vid);
      if (!v) continue;
      const open = isOpen(v), tag = card.querySelector('.pl-tag'), count = card.querySelector('.pl-count');
      if (tag.classList.contains('on') !== open) {
        card.classList.toggle('shut', !open);
        tag.classList.toggle('on', open);
        tag.textContent = open ? '營業中' : '休息中・' + hh(v.open[0]) + ' 開';
      }
      const who = open && v.rooms.reduce((sum, r, i) => sum + npcHere(v, i).length, 0);
      const label = who ? who + ' 人在' : '';
      if (count.textContent !== label) count.textContent = label;
    }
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
    const jobs = []; for (const did of Object.keys(BY)) for (const v of BY[did]) { const j = vs.job[did + '/' + v.id]; if (j && (j.n || j.e)) jobs.push([v, j]); }
    if (vs.job.home?.n) jobs.push([{did:l.district,n:'自由接案 · 住家'}, vs.job.home]);
    jobs.sort((a, b) => b[1].n - a[1].n);
    const total = jobs.reduce((s, q) => s + (q[1].e || 0), 0), n = jobs.reduce((s, q) => s + q[1].n, 0);
    box.append(h('div', { class: 'nvp-head' }, [h('small', { text: 'RESUME' }), h('b', { text: window.NeonWorld?.pixel?.roles[l.flags['life.contract']] || careerTitle() }), h('span', { text: '完成 ' + n + ' 次工作・累計收入 ' + money(total) })]));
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
    street: did => street(did),
    list: did => { build(); return (BY[did] || []).slice(); },
    all: () => { build(); return Object.assign({}, BY); },
    listEls, refreshHours, open, close, isOpen, use,
    itemName, canUse: k => { build(); return !!(ITEMS[k] && ITEMS[k].eat); }, items: () => ITEMS,
    present: name => !!UI.root && people().some(q=>q.p.n===name),
    sync: top, current: () => UI.v, active: () => !!UI.root, contactsEl, resumeEl, careerTitle: () => { build(); return careerTitle(); },
    npcWhere: (name, hr) => { build(); const e = NPCS[name]; if (!e) return null; const w = whereIs(e, hr == null ? hour() : hr); return w ? { did: w.v.did, vid: w.v.id, ri: w.ri, kind: w.kind } : null; },
    npcNames: () => { build(); return Object.keys(NPCS); }, npcSpec: name => roleSpec(name),
    stage: STAGE, npc: name => { build(); const e = NPCS[name]; return e ? { p: e.p, did: e.v.did, vid: e.v.id, vn: e.v.n, ri: e.ri, room: e.v.rooms[e.ri].id } : null; },
    npcLook: p => npcLook(p), npcFace: p => face(p), frOf: name => VS().fr[name] || 0, frName: n => FRL[frLv(n)][1], frAdd: (name, d) => { build(); const e = NPCS[name]; return e ? addFr({ p: e.p }, d) : []; },
    flag: (k, val) => { const f = VS().f; if (val !== undefined) f[k] = val; return f[k]; }, visits: (did, vid) => VS().v[did + '/' + vid] || 0, met: () => Object.keys(VS().met).length, metNames: () => { build(); return Object.keys(VS().met).filter(n => NPCS[n]); },
    _run: run, _blocked: blocked, _goRoom: goRoom, _roomLock: (v, i) => roomLock(v, v.rooms[i]),
    _ui: () => (UI.root ? { ri: UI.ri, room: room().id, px: UI.px, busy: UI.busy, near: UI.near ? UI.near.n : null, people: people().map(q => ({ n: q.p.n, kind: q.kind })) } : null),
    _ranks: RANKS, _frl: FRL
  };
})();
