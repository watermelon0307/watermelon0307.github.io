// 新霓市（NeonEntry）故事資料包檢查：node tools/neon-test/entry-storylint.mjs
//   預設檢查 os/neon/e/s-*.js，對照 os/neon/e/p-*.js 的場所、房間、物件、人物、物品、旗標。
//   也可以只檢查指定的故事包：node tools/neon-test/entry-storylint.mjs os/neon/e/s-alley.js
// 規格：docs/neon-city/entry-story.md
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPacks, DIDS } from './entry-packlint.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(ROOT, 'os/neon/e');
export const EXPRS = 'calm happy shy angry sad jealous sleepy surprise smile laugh snicker smug tender excited moved heart starry flushed panic nervous speechless stunned confused think serious cold disdain puffed tongue wink furious cry wail gloom scared shocked dizzy asleep yawn sigh'.split(' ');
export const EMOTES = ['!', '?', '...', 'note', 'star', 'sweat', 'zzz', 'idea', 'glad', 'sad', 'anger'];
export const KINDS = ['main', 'side', 'bond', 'festival', 'request', 'city'];
export const GAMES = ['rhythm', 'timing', 'claw', 'cashier', 'quiz', 'simon', 'memory', 'sort', 'craft', 'puzzle'];
export const VOICES = ['clear', 'soft', 'genki', 'mid', 'deep', 'boy', 'calm', 'robot'];
const SKILLS = ['music', 'dance', 'act', 'cook', 'art', 'photo', 'code', 'biz', 'read', 'garden', 'fit', 'craft', 'work', 'game', 'style', 'care', 'social', 'sport'];
const STATS = ['energy', 'hunger', 'mood', 'hygiene'];
const WX = ['clear', 'rain', 'fog'], SEASON = ['spring', 'summer', 'autumn', 'winter'];
const COND = ['day', 'since', 'flag', 'nflag', 'done', 'ndone', 'end', 'season', 'dn', 'vflag', 'nvflag', 'visits', 'met', 'wd', 'hour', 'wx', 'nwx', 'fr', 'item', 'skill', 'money', 'st', 'hint'];
const OPKEYS = ['who', 't', 'ex', 'as', 'emote', 'on', 'ms', 'ch', 'label', 'go', 'if', 'then', 'else', 'elsego', 'end', 'enter', 'from', 'to', 'spd', 'nowait', 'place', 'move', 'near', 'gap', 'exit', 'focus', 'wait', 'fade', 'title', 'sub', 'kicker', 'sfx',
  'fx', 'give', 'take', 'skill', 'flag', 'unflag', 'vflag', 'fr', 'mem', 'hist', 'log', 'know', 'later', 'pass', 'game', 'win', 'lose', 'ending', 'name'];
const CHKEYS = ['t', 'note', 'if', 'need', 'then', 'go', 'fx', 'give', 'take', 'skill', 'flag', 'unflag', 'vflag', 'fr', 'mem', 'hist', 'log', 'know', 'later', 'pass'];
const BEATKEYS = ['id', 'after', 'trig', 'at', 'when', 'label', 'hint', 'scene', 'msg', 'do', 'rep', 'epi', 'end', 'quiet'];
const STORYKEYS = ['id', 'n', 'kind', 'who', 'desc', 'tease', 'when', 'len', 'fest', 'quiet', 'beats'];
const ENGINE_FLAGS = ['newcomer', 'veteran'];
/* 這座城市裡人和人只有友情與鄰里情：這些字眼出現在故事裡就擋下來 */
const ROMANCE = /戀愛|談戀|告白|交往|情人|情侶|男朋友|女朋友|男友|女友|初戀|暗戀|曖昧|接吻|親吻|吻了|心動|愛上|我愛你|喜歡上你|求婚|結婚吧|約會/;
const MAXLEN = 92;

export function loadStories(files) {
  const window = { NEON_STORIES: [] }, ctx = vm.createContext({ window, console });
  for (const f of files) { const n0 = window.NEON_STORIES.length; vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }); for (let i = n0; i < window.NEON_STORIES.length; i++) window.NEON_STORIES[i]._file = path.basename(f); }
  return window.NEON_STORIES;
}

/* 場所資料包 → 世界：哪一區哪間店有哪些房間、物件、人；全市的人名、物品、旗標 */
export function world(packs) {
  const W = { v: {}, npc: {}, items: new Set(['snack', 'ingredient', 'ticket', 'drink']), eats: new Set(['snack', 'drink']), vflags: new Set(), buy: new Set() };
  const addRoom = (did, vid, rid, r) => {
    const V = W.v[did + '/' + vid]; if (!V) return; const R = V.rooms[rid] = { n: r.n || V.n, w: r.w || 0, objs: new Map(), npcs: new Set(), need: r.need || null };
    for (const p of r.npc || []) { R.npcs.add(p.n); if (!W.npc[p.n]) W.npc[p.n] = { did, vid, rid, hours: p.hours || null, x: p.x }; }
    for (const o of r.objs || []) { R.objs.set(o.id, o.n); for (const a of o.acts || []) { for (const f of Object.keys(a.flag || {})) W.vflags.add(f);
      if (a.cost && a.give && !a.game && !a.take && !r.need && !(a.need && (a.need.flag || a.need.item || a.need.skill || a.need.state != null)) && Object.keys(a.give).length === 1 && a.cost <= 400) W.buy.add(Object.keys(a.give)[0]); } }
  };
  for (const p of packs) for (const [k, it] of Object.entries(p.items || {})) { W.items.add(k); if (it && it.eat) W.eats.add(k); }
  for (const p of packs) for (const v of p.venues || []) { W.v[p.did + '/' + v.id] = { n: v.n, open: v.open, rooms: {} }; addRoom(p.did, v.id, 'main', v); }
  for (const p of packs) for (const [vid, rs] of Object.entries(p.rooms || {})) for (const r of rs || []) addRoom(p.did, vid, r.id, r);
  return W;
}

export function lintStories(packs, stories) {
  const errs = [], warns = [], E = (w, m) => errs.push(w + '：' + m), Wn = (w, m) => warns.push(w + '：' + m);
  const W = world(packs), arr = x => (x == null ? [] : Array.isArray(x) ? x : [x]);
  const cast = {}, items = new Set(W.items), byId = {}, flagsSet = new Set(ENGINE_FLAGS), flagsUsed = [], vflagsSet = new Set(W.vflags), endings = {}, beatKeys = new Set();
  let nS = 0, nB = 0, nL = 0, nC = 0;
  for (const pk of stories) { for (const [k, c] of Object.entries(pk.cast || {})) { if (cast[k]) E(pk._file + ' cast ' + k, '重複的劇情人物代號'); cast[k] = c; }
    for (const [k, it] of Object.entries(pk.items || {})) { if (!/^st\.[a-z0-9_]+$/.test(k)) E(pk._file + ' 物品 ' + k, '故事物品代號要用 st. 開頭'); if (!it || !it.n) E(pk._file + ' 物品 ' + k, '缺名稱'); if (items.has(k)) E(pk._file + ' 物品 ' + k, '代號重複'); items.add(k); } }
  const isNpc = n => !!W.npc[n], isWho = n => n === 'me' || !!cast[n] || isNpc(n);
  const castName = n => (cast[n] ? cast[n].n : n);
  /* 先收集：所有故事、段落、結局、會被設定的旗標 */
  const walkOps = function* (script) { for (const op of script || []) { if (!op || typeof op !== 'object') continue; yield op; for (const k of ['then', 'else', 'win', 'lose']) if (op[k]) yield* walkOps(op[k]); if (op.ch) for (const c of op.ch) { yield Object.assign({ _ch: 1 }, c); if (c.then) yield* walkOps(c.then); } } };
  for (const pk of stories) for (const st of pk.stories || []) {
    if (!st || !st.id) { E(pk._file, '有故事缺 id'); continue; } if (byId[st.id]) { E(pk._file + ' ' + st.id, '故事 id 重複'); continue; } byId[st.id] = st; st._file = pk._file; endings[st.id] = new Set();
    for (const b of st.beats || []) { beatKeys.add(st.id + '/' + b.id); if (b.end) endings[st.id].add(typeof b.end === 'string' ? b.end : 'done');
      for (const op of [...walkOps(b.scene), b.do || {}]) { for (const f of arr(op.flag)) flagsSet.add(f); for (const f of arr(op.vflag)) vflagsSet.add(f); if (op.ending) endings[st.id].add(op.ending); } }
  }
  const cond = (w, where) => {
    if (w == null) return; if (typeof w !== 'object' || Array.isArray(w)) { E(where, '條件要是物件'); return; }
    for (const k of Object.keys(w)) if (!COND.includes(k)) E(where, '不認得的條件 ' + k);
    for (const f of arr(w.flag).concat(arr(w.nflag))) flagsUsed.push([f, where]);
    for (const f of arr(w.vflag).concat(arr(w.nvflag))) if (!vflagsSet.has(f)) E(where, '場所旗標 ' + f + ' 沒有任何動作會設定');
    if (w.since && (!Array.isArray(w.since) || !beatKeys.has(w.since[0]) || typeof w.since[1] !== 'number')) E(where, 'since 要寫 [\'故事/段落\', 天數]，而且段落要存在');
    for (const k of arr(w.done).concat(arr(w.ndone))) if (k.includes('/') ? !beatKeys.has(k) : !byId[k]) E(where, 'done／ndone 指到不存在的 ' + k);
    for (const [sid, ids] of Object.entries(w.end || {})) { if (!byId[sid]) E(where, 'end 指到不存在的故事 ' + sid); else for (const id of arr(ids)) if (!endings[sid].has(id)) E(where, '故事 ' + sid + ' 沒有結局 ' + id); }
    for (const s of arr(w.season)) if (!SEASON.includes(s)) E(where, 'season 要用 ' + SEASON.join('／'));
    for (const d of arr(w.dn)) if (!(d >= 1 && d <= 14)) E(where, 'dn 是 1～14');
    for (const d of arr(w.wd)) if (!(d >= 0 && d <= 6)) E(where, 'wd 是 0（週一）～6（週日）');
    if (w.hour && !(Array.isArray(w.hour) && w.hour.length === 2 && w.hour[0] >= 0 && w.hour[0] < 24 && w.hour[1] > 0 && w.hour[1] <= 30)) E(where, 'hour 要寫 [開始, 結束]，例如 [18, 26]');
    for (const x of arr(w.wx).concat(arr(w.nwx))) if (!WX.includes(x)) E(where, '天氣只有 clear／rain／fog');
    for (const n of Object.keys(w.fr || {})) if (!isNpc(n)) E(where, 'fr：城裡沒有「' + n + '」（要寫全名）');
    for (const k of Object.keys(w.item || {})) if (!items.has(k)) E(where, 'item：沒有物品 ' + k);
    for (const k of Object.keys(w.skill || {})) if (!SKILLS.includes(k)) E(where, 'skill：沒有技能 ' + k);
    for (const k of Object.keys(w.st || {})) if (!STATS.includes(k)) E(where, 'st：沒有狀態 ' + k);
    for (const k of Object.keys(w.visits || {})) if (!W.v[k]) E(where, 'visits：沒有場所 ' + k);
  };
  const text = (t, where) => { if (typeof t !== 'string' || !t.trim()) { E(where, '台詞是空的'); return; } nL++; if (Array.from(t).length > MAXLEN) Wn(where, '台詞太長（' + Array.from(t).length + ' 字，建議 ' + MAXLEN + ' 以內）：' + t.slice(0, 16) + '…'); if (ROMANCE.test(t)) E(where, '出現戀愛向字眼（這裡只寫友情與鄰里情）：' + t.slice(0, 24)); if (/\{(?!me\}|home\}|season\}|t\})/.test(t)) E(where, '不認得的樣板：' + t.slice(0, 24)); };
  const effects = (op, where) => {
    for (const k of Object.keys(op.fx || {})) if (k !== 'money' && !STATS.includes(k)) E(where, 'fx：沒有 ' + k);
    for (const k of Object.keys(op.give || {}).concat(Object.keys(op.take || {}))) if (!items.has(k)) E(where, '物品 ' + k + ' 不存在（故事物品要先寫在 items）');
    for (const k of Object.keys(op.skill || {})) if (!SKILLS.includes(k)) E(where, 'skill：沒有技能 ' + k);
    for (const n of Object.keys(op.fr || {})) { if (!isNpc(n)) E(where, 'fr：城裡沒有「' + n + '」（要寫全名；劇情人物不算熟悉度）'); else if (!(op.fr[n] > 0 && op.fr[n] <= 5)) E(where, 'fr 一次加 1～5'); }
    if (op.mem != null) { const m = typeof op.mem === 'string' ? { t: op.mem } : op.mem; text(m.t, where + ' mem'); if (m.w && !isNpc(m.w)) E(where, 'mem.w：城裡沒有「' + m.w + '」'); }
    if (op.hist != null) text(op.hist, where + ' hist'); if (op.log != null) text(op.log, where + ' log');
    for (const k of arr(op.know)) if (!byId[k]) E(where, 'know：沒有故事 ' + k);
    for (const m of arr(op.later)) { if (!m || !m.f || !m.t) E(where, 'later 要有 f（寄件人）和 t'); else text(m.t, where + ' later'); }
    if (op.pass != null && !(op.pass > 0 && op.pass <= 240)) E(where, 'pass 是 1～240 分鐘');
  };
  const scene = (script, where, top, labels, here) => {
    if (!Array.isArray(script)) { E(where, '劇本要是陣列'); return; }
    script.forEach((op, i) => {
      const at = where + '#' + (i + 1); if (!op || typeof op !== 'object') { E(at, '不是指令'); return; }
      for (const k of Object.keys(op)) if (!OPKEYS.includes(k)) E(at, '不認得的指令欄位 ' + k);
      if (op.label && !top) E(at, 'label 只能放在最外層');
      if (op.who != null && !isWho(op.who)) E(at, '城裡沒有「' + op.who + '」（要寫全名，或先寫進 cast）');
      if (op.t != null) text(op.t, at); if (op.ex && !EXPRS.includes(op.ex)) E(at, '沒有表情 ' + op.ex);
      if (op.emote && !EMOTES.includes(op.emote)) E(at, '沒有情緒符號 ' + op.emote);
      for (const n of arr(op.enter).concat(arr(op.exit), Object.keys(op.place || {}), op.move && op.move !== 'me' ? [op.move] : [], op.on && op.on !== 'me' ? [op.on] : [], op.near && op.near !== 'me' ? [op.near] : [], typeof op.focus === 'string' && op.focus !== 'me' ? [op.focus] : [])) if (!isWho(n) || n === 'me') E(at, '走位：城裡沒有「' + n + '」');
      if (op.enter && !['L', 'R', undefined].includes(op.from)) E(at, 'from 只有 L／R');
      if (here && here.w) for (const x of arr(op.to).concat(Object.values(op.place || {}))) if (typeof x === 'number' && (x < 20 || x > here.w + 70)) E(at, '位置 ' + x + ' 超出房間（寬 ' + here.w + '）');
      if (op.move && op.to == null && !op.near) E(at, 'move 要有 to 或 near');
      if (op.fade && !['out', 'in'].includes(op.fade)) E(at, 'fade 只有 out／in');
      if (op.title != null) { text(op.title, at); if (op.sub != null) text(op.sub, at); }
      if (op.if) cond(op.if, at + ' if');
      for (const g of [op.go, op.elsego]) if (g != null && !labels.has(g)) E(at, 'go 找不到 label「' + g + '」');
      effects(op, at);
      if (op.game) { if (!GAMES.includes(op.game.id)) E(at, '沒有小遊戲 ' + op.game.id); if (op.game.id === 'quiz' && !((op.game.qs || []).length >= 5)) E(at, 'quiz 至少 5 題'); if (op.game.id === 'sort' && !((op.game.items || []).length >= 8)) E(at, 'sort 至少 8 個'); if (!op.win || !op.lose) Wn(at, '小遊戲最好有 win 和 lose 兩段（輸了也要能繼續）'); }
      if (op.ending && !op.name) E(at, 'ending 要有 name（結局的名字）');
      for (const k of ['then', 'else', 'win', 'lose']) if (op[k]) scene(op[k], at + '.' + k, false, labels, here);
      if (op.ch) { nC++; if (!Array.isArray(op.ch) || op.ch.length < 2 || op.ch.length > 5) E(at, '選項 2～5 個'); let free = 0;
        (op.ch || []).forEach((c, j) => { const ct = at + '.選項' + (j + 1); for (const k of Object.keys(c)) if (!CHKEYS.includes(k)) E(ct, '不認得的選項欄位 ' + k); text(c.t, ct); if (Array.from(c.t || '').length > 30) Wn(ct, '選項太長（' + Array.from(c.t).length + ' 字）'); if (c.note != null) text(c.note, ct);
          cond(c.if, ct + ' if'); cond(c.need, ct + ' need'); if (!c.if && !c.need) free++; effects(c, ct); if (c.go != null && !labels.has(c.go)) E(ct, 'go 找不到 label「' + c.go + '」'); if (c.then) scene(c.then, ct + '.then', false, labels, here); });
        if (!free) E(at, '至少要有一個沒有條件的選項，不然可能沒得選'); }
    });
  };
  for (const pk of stories) {
    const f = pk._file;
    for (const [k, c] of Object.entries(pk.cast || {})) { if (!c.n || !c.n.includes('・')) E(f + ' cast ' + k, 'n 要寫「名字・身分」'); if (isNpc(c.n)) E(f + ' cast ' + k, '城裡已經有同名的人，直接用全名就好'); if (c.voice && !VOICES.includes(c.voice)) E(f + ' cast ' + k, '沒有聲線 ' + c.voice); if (ROMANCE.test(c.n)) E(f + ' cast ' + k, '身分出現戀愛向字眼'); }
    for (const [n, T] of Object.entries(pk.texts || {})) { if (!isNpc(n)) E(f + ' texts', '城裡沒有「' + n + '」'); for (const k of Object.keys(T)) { if (!['any', 'rain', 'fest'].includes(k)) E(f + ' texts ' + n, '只有 any／rain／fest'); for (const t of T[k] || []) text(t, f + ' texts ' + n); } if (!(T.any || []).length) E(f + ' texts ' + n, '至少要有 any'); }
    for (const [n, b] of Object.entries(pk.birthdays || {})) { if (!isNpc(n)) E(f + ' birthdays', '城裡沒有「' + n + '」'); if (!(Array.isArray(b) && b[0] >= 0 && b[0] <= 3 && b[1] >= 1 && b[1] <= 14)) E(f + ' birthdays ' + n, '要寫 [季 0～3, 日 1～14]'); }
    for (const [n, list] of Object.entries(pk.asks || {})) { if (!isNpc(n)) E(f + ' asks', '城裡沒有「' + n + '」'); for (const a of list || []) { if (!W.buy.has(a.item) || !W.eats.has(a.item)) E(f + ' asks ' + n, '「' + a.item + '」不是店裡隨時買得到的吃喝（要是 400 元以內、沒有前置條件的單一商品）'); text(a.t, f + ' asks ' + n); if (a.thx != null) text(a.thx, f + ' asks ' + n); cond(a.when, f + ' asks ' + n); } }
    for (const [n, hg] of Object.entries(pk.hang || {})) { if (!isNpc(n)) E(f + ' hang', '城裡沒有「' + n + '」'); if (!hg.what) E(f + ' hang ' + n, '缺 what'); for (const k of ['what', 'ask', 'mem']) if (hg[k] != null) text(hg[k], f + ' hang ' + n); if (hg.scene) { const e = W.npc[n], V = e && W.v[e.did + '/' + e.vid]; scene(hg.scene, f + ' hang ' + n, true, new Set(), V ? V.rooms[e.rid] : null); } }
    for (const q of pk.says || []) { if (!isNpc(q.npc)) E(f + ' says', '城裡沒有「' + q.npc + '」'); cond(q.when, f + ' says ' + q.npc); if (!q.when) E(f + ' says ' + q.npc, '要有 when（不然會永遠蓋掉原本的台詞）'); for (const t of arr(q.t)) text(t, f + ' says ' + q.npc); }
    for (const st of pk.stories || []) {
      if (!st || !st.id || byId[st.id] !== st) continue; nS++; const sw = f + ' ' + st.id;
      for (const k of Object.keys(st)) if (!STORYKEYS.includes(k) && k[0] !== '_') E(sw, '不認得的故事欄位 ' + k);
      if (!/^[a-z0-9_]+$/.test(st.id)) E(sw, 'id 只能用小寫英數與底線'); if (!st.n) E(sw, '缺故事名 n'); else text(st.n, sw);
      if (st.kind && !KINDS.includes(st.kind)) E(sw, 'kind 只有 ' + KINDS.join('／'));
      if (st.who && !isNpc(st.who)) E(sw, 'who：城裡沒有「' + st.who + '」'); if (st.desc) text(st.desc, sw + ' desc'); else Wn(sw, '缺 desc（手帳上的一句介紹）'); if (st.tease) text(st.tease, sw + ' tease');
      cond(st.when, sw + ' when');
      if (st.fest) { const fs2 = st.fest; if (!(fs2.season >= 0 && fs2.season <= 3 && fs2.dn >= 1 && fs2.dn <= 14)) E(sw, 'fest：season 0～3、dn 1～14'); if (!Array.isArray(fs2.hour)) E(sw, 'fest 缺 hour'); if (!W.v[fs2.did + '/' + fs2.vid]) E(sw, 'fest：沒有場所 ' + fs2.did + '/' + fs2.vid); if (st.kind !== 'festival') E(sw, '有 fest 的故事 kind 要是 festival'); }
      if (!Array.isArray(st.beats) || !st.beats.length) { E(sw, '沒有段落'); continue; }
      const ids = new Set();
      st.beats.forEach((b, i) => {
        nB++; const bw = sw + '/' + (b.id || '?'); for (const k of Object.keys(b)) if (!BEATKEYS.includes(k)) E(bw, '不認得的段落欄位 ' + k);
        if (!b.id || !/^[a-z0-9_]+$/.test(b.id)) E(bw, '段落 id 只能用小寫英數與底線'); if (ids.has(b.id)) E(bw, '段落 id 重複'); ids.add(b.id);
        for (const a of arr(b.after)) if (!st.beats.some(x => x.id === a)) E(bw, 'after 指到不存在的段落 ' + a);
        cond(b.when, bw + ' when'); const at = b.at || {}; let here = null;
        if (b.msg) { for (const m of arr(b.msg)) { if (!m.f || !m.t) E(bw, 'msg 要有 f 和 t'); else text(m.t, bw + ' msg'); } if (b.scene) E(bw, '手機訊息的段落不能有 scene（結果寫在 do）'); }
        else if (at.npc) { const e = W.npc[at.npc]; if (!e) E(bw, 'at.npc：城裡沒有「' + at.npc + '」（要寫全名）'); else { if (at.vid && (at.did !== e.did || at.vid !== e.vid)) E(bw, at.npc + ' 不在 ' + at.did + '/' + at.vid + '（在 ' + e.did + '/' + e.vid + '）'); here = W.v[e.did + '/' + e.vid].rooms[e.rid]; } if (!b.label) E(bw, '找人說話的段落要有 label（按鈕上的字）'); }
        else if (at.vid) { const V = W.v[at.did + '/' + at.vid]; if (!V) E(bw, 'at：沒有場所 ' + at.did + '/' + at.vid); else { here = V.rooms[at.room || 'main']; if (!here) E(bw, 'at.room：' + at.vid + ' 沒有房間 ' + at.room); else if (at.obj && !here.objs.has(at.obj)) E(bw, 'at.obj：' + at.vid + '/' + (at.room || 'main') + ' 沒有物件 ' + at.obj); } if (at.obj && !b.label) E(bw, '碰物件的段落要有 label（按鈕上的字）'); }
        else if (!at.home) E(bw, '沒有觸發方式（at.npc／at.obj／at.vid／at.home／msg 擇一）');
        if (!DIDS.includes(at.did) && at.vid) E(bw, 'at.did 錯誤');
        if (!b.hint) Wn(bw, '缺 hint（手帳的「下一步」會沒有提示）'); else text(b.hint, bw + ' hint'); if (b.label) { text(b.label, bw + ' label'); if (Array.from(b.label).length > 22) Wn(bw, 'label 太長'); }
        if (b.do) effects(b.do, bw + ' do');
        if (b.scene) { const labels = new Set(b.scene.filter(o => o && o.label).map(o => o.label)); scene(b.scene, bw, true, labels, here); }
        else if (!b.msg) E(bw, '缺 scene');
      });
      const last = st.beats[st.beats.length - 1];
      if (!endings[st.id].size) E(sw, '沒有任何結局（最後一段加 end，或在劇本裡用 { ending, name }）');
      if (st.len != null && !(st.len >= 1 && st.len <= st.beats.length)) E(sw, 'len（手帳顯示的總段數）要在 1～' + st.beats.length + ' 之間'); void last;
    }
  }
  for (const [f, where] of flagsUsed) if (!flagsSet.has(f)) E(where, '旗標 ' + f + ' 沒有任何指令會設定');
  return { errs, warns, stats: { stories: nS, beats: nB, lines: nL, choices: nC, endings: Object.values(endings).reduce((a, s) => a + s.size, 0) }, world: W };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ls = re => fs.readdirSync(DIR).filter(f => re.test(f)).sort().map(f => path.join(DIR, f));
  const only = process.argv.slice(2).filter(a => !a.startsWith('-')).map(a => path.resolve(a));
  /* 指定檔案時只載入主線包＋指定的檔案（其他人還在寫的包不會害你檢查不了）；不指定＝全部一起檢查（含跨包重複） */
  const sfiles = only.length ? [...new Set([path.join(DIR, 's-main.js'), ...only])] : ls(/^s-.*\.js$/);
  const packs = loadPacks(ls(/^p-.*\.js$/)), all = loadStories(sfiles);
  const r = lintStories(packs, all), pick = only.length ? new Set(only.map(f => path.basename(f))) : null;
  const show = list => (pick ? list.filter(m => [...pick].some(f => m.startsWith(f))) : list);
  for (const w of show(r.warns)) console.log('  ! ' + w);
  for (const e of show(r.errs)) console.log('  ✗ ' + e);
  console.log('\n故事資料包：' + r.stats.stories + ' 個故事、' + r.stats.beats + ' 段、' + r.stats.lines + ' 句、' + r.stats.choices + ' 個選擇、' + r.stats.endings + ' 種結局　錯誤 ' + show(r.errs).length + '、提醒 ' + show(r.warns).length);
  process.exit(show(r.errs).length ? 1 : 0);
}
