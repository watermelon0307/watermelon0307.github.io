// 坑單整理員的眼睛：一段話、一份清單 → 可能是哪幾部作品。純函式，沒有畫面、沒有網路（tools/den-test/recognise.test.mjs 直接跑）。
//
//   await loadWorks();
//   readText('我看過陽炎Project、MILGRAM')   // → { items:[…], loose:[沒放進去的字], cut }
//   item＝{ title, work, many:[同名的別部], maybe:[很像的作品], cat, season, ver, year, score, progress, said, at:[起,迄] }
//   said＝{ text:'看過', state:'done' 或 null, off:true 或 沒有, times, n }：使用者自己寫的話
//
// 一定要成立的事：
// · 這裡只「讀」，不決定。said.state 是他寫了什麼，不是收藏狀態；要本人按了才算數（recognise.mjs）。
// · 「沒看過」「不想看」絕對不能讀成看過；講的是別人（你看過…嗎、我朋友看過…）就不記狀態。
// · 名字完全對得上才算認得；差一兩個字的只放在 maybe 給人選，名稱照他寫的留著。
import { norm, soft, find, season, bare, nameIndex, works, workById } from './works.mjs';
import { CATS } from './kinds.mjs';

export const MAX = 60000;
// ---------- 他說了什麼（比對的是 soft() 之後的字，所以一律寫簡體） ----------
const V = '[看追玩读听补刷]', NUM = '[0-9一二三四五六七八九十两百]+';
const num = (s) => { const x = String(s); if (/^\d+$/.test(x)) return +x; const d = '零一二三四五六七八九'; let n = 0, c = 0; for (const k of x) { if (k === '两') c = 2; else if (k === '十') { n += (c || 1) * 10; c = 0; } else if (k === '百') { n += (c || 1) * 100; c = 0; } else c = Math.max(0, d.indexOf(k)); } return n + c; };
// 順序就是優先順序：否定、還沒完的先認，最後才是「看過」
const SAYS = [
  [`(?:完全|根本|都|也|才|就|再也|暂时)*不(?:太|会|是很)?(?:想|打算|要|会|敢|考虑)(?:再|去|继续)?${V}(?:了)?|(?:没有?|不感)兴趣|不(?:看|追|玩)(?!完|到|懂|腻|出|下)(?:了)?`, null, { off: true }],
  [`(?:从来?|完全|都|一直|也|根本)*(?:还)?(?:没有?|未)(?:曾)?${V}过(?:完)?|未${V}`, null, { off: true }],
  [`听(?:说)?过(?:但|但是|可是|不过)?(?:是)?(?:还|都)?没(?:有)?${V}(?:过)?|只(?:有)?听(?:说)?过(?:名字)?`, 'heard'],
  [`(?:不(?:太)?确定|不记得|忘记|忘了)(?:自己|到底)?(?:有没有|是不是|是否)?${V}(?:过|完)?(?:没有?)?|(?:好像|似乎|应该)(?:有)?${V}过`, 'unsure'],
  [`(?:还|都|一直)*(?:没有?|未)${V}完|${V}到一半|${V}了?一半|${V}过?一(?:点点?|些)|${V}过?(?:前)?(?:几|两三)(?:集|话|章|卷)`, 'doing'],
  [`(?:还|都|一直)+(?:没有?|未)(?:开始)?${V}?|尚未(?:开始)?${V}?|没有?${V}(?!过|完)`, null],
  [`(?:想|打算|准备|要|该)(?:再|来)?(?:重[看追玩读刷温]|[二两2]刷)(?:一次|一遍)?`, null],
  [`(?:正在|在|目前)?(?:重[看追玩读温]|重刷|${NUM}刷)(?:中|ing)|(?:正在|目前在|在)(?:重[看追玩读温刷]|${NUM}刷)`, 'again'],
  [`(${NUM})刷(?:过|了|完)|${V}(?:过|了|完)(${NUM})[遍次]`, 'done', { times: 1 }],
  [`(${NUM})刷`, 'again', { times: 1 }],
  [`(?:有点|很|超|超级|一直|也|还|都|蛮)?想(?:要|去)?(?:${V}|入坑|收)|待[看追玩读补]|排队中|(?:打算|准备|之后要?|以后要?|有空要?|找时间|改天)(?:再|来|去)?${V}|(?:要|想)补(?:完)?|口袋名单|片单`, 'want'],
  [`(?:已经?|目前)?${V}(?:过)?到第?(${NUM})(?:集|话|章|卷|回|％|%)?|${V}(?:过|了)?(?:前)?(${NUM})(?:集|话|章|卷|回)`, 'doing', { n: 1 }],
  [`(?:正在|目前在|最近在|还在|在|一直在)(?:努力)?${V}(?:的)?(?!过|完)|${V}(?:番)?中|持续追踪|连载追`, 'doing'],
  ['(?:暂时|先|目前)?(?:搁置|放置|先放着|暂停|先停)(?:中|了)?|放着没看', 'hold'],
  [`弃(?:番|坑|追|剧|掉|[看玩])?(?:了|中)?|${V}不下去(?:了)?|放弃了?|中途放弃`, 'drop'],
  ['退坑(?:了)?|脱坑(?:了)?|出坑(?:了)?', 'out'], ['淡坑(?:了|中)?|没那么迷了', 'fade'],
  ['(?:刚|已经?|最近|早就|正式)*(?:入|掉|跳|陷)(?:了|进)?(?:这个)?坑(?:了|中)?', 'in'],
  [`(?:有|都|早就|已经?|全部?|昨天|刚刚?|终于|很久以前|小时候|以前)*${V}(?:过|完|光)(?:了|的)?|(?:都|已经?|全)*(?:看|追|补|玩|读)了(?!一)|全破|破关(?:了)?|通关(?:了)?|全通(?:了)?|已看|已读|已玩|完食|毕业了?`, 'done'],
  // 日文、英文
  ['(?:见|观|读)たくない|兴味(?:が|は)?ない', null, { off: true }], ['(?:见|观|读)た(?:こと|事)(?:が|は)?(?:ない|ありません)|(?:见|观|读)て(?:い)?(?:ない|ません)|未视聴', null, { off: true }],
  ['(?:见|观|读|やり)たい', 'want'], ['积んで(?:る|いる)|积みアニメ', 'want'], ['(?:见|观|读)て(?:い)?(?:る|ます)|视聴中', 'doing'], ['途中で(?:切った|やめた)|切った|断念', 'drop'],
  ['(?:全部|もう)?(?:见|观|读)(?:终わった|终えた|了した?|ました|た)|视聴济み?|クリアした', 'done'],
  ["\\b(?:not interested in|(?:do not|don't|dont|won't|never) (?:want to |wanna |plan to )?(?:watch|read|play)|no interest in)\\b", null, { off: true }],
  ["\\b(?:(?:have|has)?(?:n't|nt| not| never)|never)(?: yet)? (?:seen|watched|read|played|finished)\\b|\\bunwatched\\b|\\bnot (?:seen|watched)\\b", null, { off: true }],
  ['\\b(?:want to|wanna|plan(?:ning)? to|going to) (?:watch|see|read|play)\\b|\\b(?:ptw|to ?watch|plan to watch|planning|wishlist|backlog)\\b', 'want'],
  ['\\b(?:re-?watching|re-?reading|re-?playing)\\b', 'again'], ['\\b(?:currently |still )?(?:watching|reading|playing)\\b', 'doing'], ['\\b(?:on[- ]hold|paused)\\b', 'hold'], ['\\b(?:dropped|gave up on)\\b', 'drop'],
  ["\\b(?:i've |have |already |just )*(?:watched|seen|finished|completed|beaten|cleared|binged)\\b", 'done']
].map(([re, state, more]) => ({ re: new RegExp(re, 'y'), state, ...more }));
/** 講的是別人，或是在問人 */
const OTHER = /(?:你们?|妳|他们?|她们?|朋友|同学|同事|室友|弟弟?|妹妹?|哥哥?|姐姐?|姊姊?|妈妈?|爸爸?|男友|女友|老公|老婆|有人|大家|谁|各位)(?:也|都|是不是|有没有|应该|说|觉得|叫我|最近|已经|没|还|在|正)*$/;
const LAST = /^(?:的|了|过|着|啊|呀|耶|欸|诶|喔|哦|噢|啦|吧|呢|吗|嘛|哈|唷|w+|也|都|～|~|\s|,|。|\.)+/;

// ---------- 句子裡的小字 ----------
const HEAD = /^(?:(?:但是?|不过|可是|而且?(?=我|也)|的?有(?=[\s:：])|的有|的是|的?包括|的?[:：]|这次|我们?|咱|本人|自己|也|都|就|还有|还|有|最近|之前|以前|小时候|昨天|昨晚|今天|刚刚?|已经|早就|另外|然后|接着|跟|和|与|以及|再来|再加上|加上|像是?|例如|比如说?|包括|包含|这部|那部|动画|动漫|作品|全部|and|also|i(?=\s)|the anime(?=\s)|と|、|的(?=\s))|[\s:：,，、\-–—~～&+.…*•·#>]+)+/;
const TAIL = /(?:但是?我?|不过我?|可是我?|已经|早就|终于|目前|的|了|也|都|过|耶|欸|诶|喔|哦|啦|吧|呢|吗|嘛|啊|呀|唷|这几部|这两部|这三部|这些|这部|那部|等等?|之类的?|而已|很好看|超好看|真好看|好好看|好看|很赞|超赞|神作|和|跟|与|以及|还有|の|を|は|が|も|too|and|[\s:：,，、\-–—~～&+.…*•·！!？?]+)+$/;
const CHAT = /(?:觉得|另外|说要|老师说|记得(?!.*[话集])|开会|上班|下班|上课|作业|喔|哦|啦$|耶$|呢$|吧$|啊$|因为|所以|但是|不过|可是|如果|虽然|真的|可能|大概|怎么|什么|为什么|哪|吗|哈哈|笑死|明天|晚上|今年|去年|明年|朋友|大家|你|妳|他们|她们|谢谢|推荐|难看|喜欢|时间|每天|之后|时候|而且|其实|感觉|讨论|看完|看过|想看|剧情|结局|角色|声优|作画|哭|太(?!空|阳|鼓|极)|超级|\bi\b|\byou\b|\bis\b|\bwas\b|\bit\b|\bbut\b|\bwhen\b|http)/;
const KIND = [[/漫画(?:版)?|コミック|manga/, 'manga'], [/(?:剧场版|电影版|映画|the movie)/, 'film'], [/(?:轻小说|小说|原作小说|ラノベ|novel)(?:版)?/, 'novel'], [/(?:手游|游戏|ゲーム)(?:版)?/, 'game'], [/(?:日剧|韩剧|真人版|真人电影|电视剧|ドラマ)(?:版)?/, 'live'], [/(?:舞台剧|音乐剧|舞台)(?:版)?/, 'stage'], [/(?:动画|动漫|アニメ|番剧|tv)(?:版)?/, 'anime']];
const kindIn = (s) => { for (const [re, c] of KIND) { const m = re.exec(s); if (m && m[0].length === s.length) return c; } return ''; };
const PART = /^[\s:：\-–—]*((?:[^\s、，,。！!？?；;/]{1,10}?(?:篇|编|章|季|期))|最终季|最终章|完结篇|final season|the final)(?=[\s、，,。！!？?；;）)]|$|也|都|了|看|还|真|太|很|超|棒|弃|想)/;
const MORE = /^[\s:：]*(?:外传|前传|后传|新传|续集|续篇|番外篇?|重制版|online)(?![\p{L}\p{N}](?<![看追玩读想弃也都]))/u;
/** 平常說話就會出現的字，只有整段剛好是它（或加了書名號）才算作品 */
const PLAIN = new Set(['星期三', '四重奏', '同居人', '開拓者', '我們的', '小可愛', '委員長', '芝加哥', '小飛俠', '大都會', '隔離島', '小王子', '老夫子', '同級生', '天際線', '朋友遊戲', '青春之旅', '海賊王', '我的世界', '藍色時期', '特殊傳說', '在車上', '寄生獸', '貴族', '怪物的孩子', '小小兵', '最後生還者', '美國末日', '模擬市民', '霸王別姬', 'another', 'friends', 'monster', 'joker', 'orange', 'silent', 'mother', 'journey', 'inside', 'happiness', 'limbo', 'trick', 'quartet', 'memento', 'secret', 'island', 'citrus', 'chicago', 'avatar', 'worst', 'crows', 'touch', 'planetes', 'coffee talk', 'frozen', 'brave', 'tangled', 'seven', 'titanic', 'vivant', 'canaan', 'madlax', 'happy together', 'inside out', 'get out', 'monsters inc', 'dexter', 'hannibal', 'supernatural', 'guardian', 'bandit', 'emma', 'bubble', 'melt', 'telepathy', 'invincible', 'noblesse', 'undertale?'].map(norm));
['海賊王', '寄生獸', '霸王別姬', '最後生還者', '我的世界', '怪物的孩子', '模擬市民', '特殊傳說'].forEach((x) => PLAIN.delete(norm(x)));   // 這幾個平常不會拿來講別的事
const LATIN = /[a-z0-9]/i, wide = (k) => /[^\x00-\x7f]/.test(k);
const strong = (k) => k.length >= (wide(k) ? 3 : 5) && !PLAIN.has(k) && !/^\d+$/.test(k);

// 名字的前兩個字 → 名字（長的在前）
let book = null, bookOf = 0;
function heads() {
  const names = nameIndex(); if (book && bookOf === names.size) return book;
  book = new Map(); bookOf = names.size;
  for (const k of names.keys()) if (strong(k)) { const h = k.slice(0, 2); if (!book.has(h)) book.set(h, []); book.get(h).push(k); }
  for (const l of book.values()) l.sort((a, b) => b.length - a.length); return book;
}
/** 在一段話裡找完整的名字：最長的先，不重疊。回傳 [起, 迄, 名字]（原文的位置） */
function scan(text) {
  let s = ''; const from = []; let i = 0;
  for (const c of text) { const k = norm(c), ok = k && /[\p{L}\p{N}]/u.test(c); if (ok) for (const x of k) { s += x; from.push(i); } else if (c === '&' || c === '＆') { s += 'and'; from.push(i, i, i); } i += c.length; }
  const B = heads(), out = [];
  for (let p = 0; p < s.length - 1; p++) {
    const list = B.get(s.slice(p, p + 2)); if (!list) continue;
    for (const k of list) {
      if (!s.startsWith(k, p)) continue; const a = from[p], z = from[p + k.length - 1], end = z + (text.codePointAt(z) > 0xffff ? 2 : 1);
      if (LATIN.test(text[a]) && a && LATIN.test(text[a - 1])) continue; if (LATIN.test(text[end - 1]) && LATIN.test(text[end] || '') && !(/\d/.test(text[end]) && /[a-z]/i.test(text[end - 1]) === false)) continue;
      if (/[\n、]/.test(text.slice(a, end))) continue;   // 名字不會跨行，也不會跨過頓號
      out.push([a, end, k]); p += k.length - 1; break;
    }
  }
  return out;
}

// ---------- 很像的（錯字、漏字、被截斷） ----------
let byLen = null, lenOf = 0;
function near(a, b, max) {   // 差幾個字；超過 max 就不用算完
  if (Math.abs(a.length - b.length) > max) return 9; let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const q = [i]; let lo = i; for (let j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], q[j - 1]); if (q[j] < lo) lo = q[j]; } if (lo > max) return 9; p = q; }
  return p[b.length];
}
/** 用到哪些字的指紋（32 格）：差太多的不用細比。兩千行都認不得時差十倍 */
const sig = (n) => { let b = 0; for (let i = 0; i < n.length; i++) b |= 1 << (n.charCodeAt(i) * 31 >>> 3 & 31); return b; }, ones = (b) => { b -= b >>> 1 & 0x55555555; b = (b & 0x33333333) + (b >>> 2 & 0x33333333); return ((b + (b >>> 4) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
export function alike(title, limit = 3) {
  const cutOff = /(?:…|\.\.\.?|⋯)\s*$/.test(title), k = norm(season(bare(title.replace(/(?:…|\.\.\.?|⋯)\s*$/, ''))).base), w = wide(k), min = w ? 4 : 6; if (k.length < min) return [];
  const names = nameIndex(); if (!byLen || lenOf !== names.size) { byLen = new Map(); lenOf = names.size; for (const n of names.keys()) { if (!byLen.has(n.length)) byLen.set(n.length, []); byLen.get(n.length).push([n, sig(n), wide(n)]); } }
  const max = k.length >= (w ? 8 : 11) ? 2 : 1, hit = new Map(), chars = new Set(k), mine = sig(k);
  for (let L = k.length - max; L <= k.length + max; L++) for (const [n, bits, nw] of byLen.get(L) || []) { if (nw !== w || n.length < min || ones(mine ^ bits) > max * 2) continue; let same = 0; for (const c of n) if (chars.has(c)) same++; if (same < n.length - max) continue; const d = near(k, n, max); if (d <= max && d > 0) for (const x of names.get(n)) if (!hit.has(x) || hit.get(x) > d) hit.set(x, d); }
  if (cutOff) for (const [n, l] of names) if (n.length > k.length && n.startsWith(k)) for (const x of l) if (!hit.has(x)) hit.set(x, 1);
  return [...hit].sort((a, b) => a[1] - b[1] || (b[0].year || 0) - (a[0].year || 0)).slice(0, limit).map((x) => x[0]);
}

// ---------- 一段字 → 一部 ----------
/** 名稱 → 候選。認得就帶作品；不認得就照他寫的，附上很像的 */
export function resolve(raw, cat = '') {
  let t = bare(raw), c = cat; const m = /^(.+?)[\s(（【\[]*(漫畫|漫画|动画|動畫|動漫|劇場版|剧场版|電影版|电影版|小說|小说|輕小說|遊戲|游戏|手遊|音樂劇|舞台劇|真人版|アニメ|TV)(?:版)?[\s)）】\]]*$/iu.exec(t), pre = /^(劇場版|剧场版|電影版?|电影版?|漫畫|漫画|動畫|动画|小說|小说|遊戲|游戏)[\s:：]+(.+)$/u.exec(t);
  let hit = find(t, c);
  if (!hit && m) { c ||= kindIn(soft(m[2])); const h = find(m[1], c); if (h) { t = m[1].trim(); hit = h; } }   // 不認得就整個留著：「某部動畫」可能就是名字
  if (!hit && pre) { c ||= kindIn(soft(pre[1])) || 'film'; const h = find(pre[2], c); if (h) { t = pre[2]; hit = h; } }
  let ver = '';
  if (!hit) {   // 「鬼滅之刃 遊郭篇」「進擊的巨人 最終季」
    const v = /^(.{2,}?)[\s:：\-–—]*([^\s:：]{1,10}(?:篇|編|编|章)|最終季|最终季|(?:the )?final season|(?:season \d+ )?part \d+|(?:season \d+ )?cour \d+)$/iu.exec(t), h = v && find(v[1], c); if (h) { hit = h; ver = v[2]; t = v[1]; }
  }
  if (!hit) return make({ title: [...t].slice(0, 120).join(''), cat: c, maybe: alike(t) });
  // 他說的是漫畫、對照表只有動畫：同一部，分類照他說的
  return make({ title: hit.season || ver || c && c !== hit.work.cat ? hit.work.title : hit.work.title, work: hit.work, many: hit.many, cat: c || hit.work.cat, season: hit.season || 0, ver, clear: hit.exact || (!!c && c !== hit.work.cat) });
}
const make = (o) => ({ title: '', work: null, many: [], maybe: [], cat: '', season: 0, ver: '', year: null, score: null, progress: null, said: null, at: null, clear: true, ...o });
const CATNAME = new Map(CATS.map((c) => [c[1], c[0]]));

/** 一行裡的零件：編號、年份、評分、集數。剩下的才是名稱 */
export function peel(line) {
  let t = bare(line.replace(/^\s*\[[ xX✓v]?\]\s*/, '')), year = null, score = null, progress = null; const take = (re, fn) => { const m = re.exec(t); if (!m) return; if (fn(m) === false) return; t = (t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length)).trim(); };
  take(/[★⭐✩☆]{3,10}/u, (m) => { const full = (m[0].match(/[★⭐]/gu) || []).length, all = [...m[0]].length; if (!full) return false; score = Math.round(full / Math.max(5, all) * 100); });
  take(/(?:評分|评分|分數|score|rating)?\s*[:：]?\s*(\d{1,2}(?:\.\d)?)\s*\/\s*(10|5)(?![\d/])\s*分?/iu, (m) => { if (+m[1] > +m[2]) return false; score = Math.round(+m[1] / +m[2] * 100); });
  if (score == null) take(/(?:評分|评分|分數|score|rating)\s*[:：]?\s*(\d{1,3}(?:\.\d)?)|(?<=[\s:：,，、\-–—(（])(\d{1,2}(?:\.\d)?)\s*分(?!鐘|钟|集|之|の|区)/iu, (m) => { const n = +(m[1] ?? m[2]); if (n > 100) return false; score = Math.round(n <= 10 ? n * 10 : n); });
  take(/(?:第\s*)?(\d{1,4})\s*\/\s*(\d{1,4})\s*([集話话章卷回])?/u, (m) => { if (+m[2] < +m[1] || +m[2] < 3) return false; progress = { n: +m[1], of: +m[2], unit: unit(m[3]) }; });
  take(/[(（\[【]\s*((?:19|20)\d\d)(?:\s*年)?(?:[-/.]\d{1,2}(?:[-/.]\d{1,2})?)?\s*[)）\]】]/u, (m) => { year = +m[1]; });
  if (!year) take(/[\s,，\-–—]+((?:19|20)\d\d)(?:\s*年)?\s*$/u, (m) => { if (find(t)) return false; year = +m[1]; });
  if (!progress) take(/[\s(（\[]+(?:全\s*)?(\d{1,4})\s*([集話话章卷回])[)）\]]?\s*$/u, () => {});   // 只寫「12 集」：不知道是看到第幾集還是全部幾集，不猜
  t = t.replace(/[\s\-–—:：|｜,，、;；]+$/u, '').replace(/^[\s\-–—:：|｜,，、;；]+/u, '');
  return { title: bare(t), year, score, progress };
}
const unit = (u) => (/[話话]/.test(u || '') ? '話' : u || '集');

/** 這個位置是不是一句「看過／想看」 */
function sayAt(s, i) { for (const S of SAYS) { S.re.lastIndex = i; const m = S.re.exec(s); if (m && m[0]) return { a: i, z: i + m[0].length, S, m }; } return null; }
function says(s, taken) {
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const hole = taken.find(([a, z]) => i >= a && i < z); if (hole) { i = hole[1] - 1; continue; }
    const hit = sayAt(s, i); if (!hit) continue; const over = taken.find(([a, z]) => hit.a < z && hit.z > a); if (over) continue;
    out.push(hit); i = hit.z - 1;
  }
  return out;
}
const said = (hit, text) => {
  const { S, m, a, z } = hit, o = { text: text.slice(a, z).trim().replace(/^(?:都|也|就|有|已經|已经)+(?=.{2})/u, ''), state: S.state }, n = m.slice(1).find((x) => x); if (S.off) o.off = true; if (S.times && n) o.times = num(n) || 1; if (S.n && n) o.n = num(n); return o;
};

/** 給每一部配上那句話：往前找或往後找，用「最省事」的配法 */
function match(list) {
  // list 依序是 { t:'w'|'s', … , clause }。每句話選一邊：L＝講前面那幾部，R＝講後面那幾部
  const S = list.map((x, i) => [x, i]).filter(([x]) => x.t === 's'); if (!S.length) return;
  const runs = []; let cur = []; for (const x of list) { if (x.t === 's') { runs.push(cur); cur = []; } else cur.push(x); } runs.push(cur);   // runs[i]＝第 i 句話前面的；runs[i+1]＝後面的
  const n = S.length; let best = null;
  const cost = (dir) => {
    let c = 0; const give = new Map();
    for (let i = 0; i < n; i++) {
      const [s] = S[i], run = dir[i] === 'L' ? runs[i] : runs[i + 1]; if (!run.length) { c += 3; continue; }
      let part = run;
      if (dir[i] === 'L') { if (i && dir[i - 1] === 'R') { const near1 = run.filter((w) => w.clause === run.at(-1).clause); if (near1.length < run.length) part = near1; else { c += 4; continue; } } const gap = s.clause - run.at(-1).clause; c += gap ? 1.5 : 0; if (s.lead) c += 2; }
      else { if (s.tail) c += 2; c += run[0].clause - s.clause ? 1 : 0; if (i + 1 < n && dir[i + 1] === 'L') { const last = run.at(-1).clause, head = run.filter((w) => w.clause !== last); if (!head.length) { c += 4; continue; } part = head; } }
      for (const w of part) give.set(w, s);
    }
    for (const w of list) if (w.t === 'w' && !give.has(w)) c += 1.2; return [c, give];
  };
  if (n > 8) { for (let i = 0; i < n; i++) { const [s] = S[i], back = runs[i].filter((w) => w.clause === s.clause && !w.say), run = back.length && !s.lead ? back : runs[i + 1]; for (const w of run) w.say = s; } return; }
  for (let b = 0; b < 1 << n; b++) { const dir = Array.from({ length: n }, (_, i) => (b >> i & 1 ? 'L' : 'R')), r = cost(dir); if (!best || r[0] < best[0]) best = r; }
  for (const [w, s] of best[1]) w.say = s;
}

/** 整段文字 → 候選。mode:'ocr'＝從截圖讀來的字，認不得的行多半是按鈕和雜訊，放進 loose 讓人自己挑 */
export function readText(input, { mode = '' } = {}) {
  const whole = String(input ?? '').replace(/\r\n?/g, '\n').replace(/[\uff66-\uff9f]+/g, (x) => x.normalize('NFKC')).replace(/\u200b|\ufeff/g, ''), text = whole.slice(0, MAX), low = soft(text);
  const lines = []; let at = 0; for (const l of text.split('\n')) { lines.push({ a: at, z: at + l.length }); at += l.length + 1; }
  const full = lines.filter((l) => low.slice(l.a, l.z).trim()), listy = mode === 'ocr' || full.length >= 2;
  const items = [], loose = []; let head = null;   // head：「看過的：」單獨一行，管到空行或下一個標題
  for (const L of lines) {
    const line = text.slice(L.a, L.z), s = low.slice(L.a, L.z); if (!s.trim()) { head = null; continue; }
    if (/^[\s\-=_*#~─—]+$/.test(s)) continue;
    const got = readLine(line, s, { listy, mode, head });
    if (got.head !== undefined) { head = got.head; continue; }
    for (const it of got.items) { it.at = it.at.map((x) => x + L.a); items.push(it); } loose.push(...got.loose);
  }
  return { items: merge(items), loose: [...new Set(loose)], cut: whole.length > MAX };
}
function readLine(line, s, { listy, mode, head }) {
  const locked = [], loose = [], all1 = find(line.trim()); if (all1) { const r = resolve(line.trim()); const p = peel(line); Object.assign(r, { at: [0, line.length], year: p.year, score: p.score, progress: p.progress }); if (head) r.said = { ...head }; return { items: [r], loose }; }
  // 1. 書名號。「」也常拿來引用別人的話，所以要認得，或整句有在講看不看，才算
  const quoted = []; for (const m of line.matchAll(/《([^《》\n]{1,80})》|〈([^〈〉\n]{1,80})〉|『([^『』\n]{1,80})』|「([^「」\n]{1,80})」|“([^“”\n]{1,80})”|"([^"\n]{1,80})"/gu)) quoted.push({ a: m.index, z: m.index + m[0].length, text: m.slice(1).find((x) => x), sure: !!(m[1] || m[2]) });
  // 2. 對照表裡的名字
  const names = scan(line).filter(([a, z]) => !quoted.some((q) => a < q.z && z > q.a));
  const anySay = says(s, [...quoted.map((q) => [q.a, q.z]), ...names]).length > 0;
  for (const q of quoted) { const r = resolve(q.text); if (r.work || q.sure || (anySay && q.text.length >= 2 && !CHAT.test(soft(q.text)))) locked.push({ a: q.a, z: q.z, it: r, quoted: true }); }
  // 3. 單行清單：先拿掉年份、評分、集數，剩下的整個是名稱
  if (listy && !locked.length) {
    const p = peel(line), low1 = soft(p.title), nm = scan(p.title), sy = says(low1, nm);
    if (!sy.length || find(p.title)) {
      if (p.title && !/[。！？!?；;、]./u.test(p.title.replace(/[！!？?☆★♪~～…]+$/u, '')) || find(p.title)) {
        const r = resolve(p.title), known = !!r.work; if (!known && nm.length > 1 && nm.map(([a, z]) => z - a).reduce((x, y) => x + y, 0) > p.title.length * .5) { /* 一行好幾部：往下照句子讀 */ }
        else {
          if (!known && !p.title.replace(/[\d\s\p{P}]/gu, '')) return { items: [], loose };
          if (!known && nm.length === 1 && !r.maybe.length) r.maybe = [...new Set([...(nameIndex().get(nm[0][2]) || [])])].slice(0, 3);
          if (!known && mode === 'ocr' && !(r.maybe.length && p.title.length <= 40)) { const inside = nm.length ? nm : null; if (!inside) { if (p.title.length >= 2) loose.push(p.title); return { items: [], loose }; } r.maybe = [...new Set(inside.flatMap(([, , k]) => nameIndex().get(k) || []))].slice(0, 3); }
          if (!known && mode !== 'ocr' && (CHAT.test(low1) || [...p.title].length > 60)) { if (!nm.length) { loose.push(p.title); return { items: [], loose }; } }
          else { Object.assign(r, { year: p.year, score: p.score, progress: p.progress, at: [0, line.length] }); if (head) r.said = { ...head }; return { items: [r], loose }; }
        }
      }
    }
  }
  for (const [a, z, k] of names) {
    let end = z; const it = resolve(line.slice(a, z)); if (/[!！?？~～…。♪☆★]$/u.test(it.work?.title || '')) while (/[!！?？~～…♪☆★]/u.test(line[end] || '') && end < line.length) end++;
    if (!it.work) { it.work = nameIndex().get(k)[0]; it.many = nameIndex().get(k).slice(1); it.title = it.work.title; it.maybe = []; it.cat ||= it.work.cat; }
    locked.push({ a, z: end, it, key: k });
  }
  locked.sort((x, y) => x.a - y.a);
  for (const [i, w] of locked.entries()) {   // 後面跟著的「第二季」「遊郭篇」「漫畫」
    if (!w.it.work) continue; const stop = locked[i + 1]?.a ?? line.length, rest = s.slice(w.z, stop);
    const se = /^\s*[（(]?\s*(?:第\s*([0-9]{1,2}|[一二三四五六七八九十])\s*[季期部]|(?:season\s*|s)([0-9]{1,2})(?![0-9a-z])|([0-9]{1,2})\s*期)\s*[）)]?/.exec(rest); if (se) { w.it.season = num(se[1] || se[2] || se[3]); w.z += se[0].length; }
    else { const v = PART.exec(rest); if (v && !sayAt(v[1], 0)) { w.it.ver = line.slice(w.z + v[0].length - v[1].length, w.z + v[0].length); w.z += v[0].length; } }
    const r2 = s.slice(w.z, stop), kd = /^\s*[（(]?\s*的?\s*(漫画|剧场版|电影版|轻小说|小说|手游|游戏|动画|动漫|音乐剧|舞台剧|日剧|韩剧|真人版)(?:版)?\s*[）)]?/.exec(r2) || null;
    if (kd) { const c = kindIn(kd[1]); if (c) { w.it = { ...resolve(w.it.title, c), season: w.it.season, ver: w.it.ver }; w.z += kd[0].length; } }
    else { const back = /(漫画|剧场版|电影|小说|游戏|动画)(?:版)?的?\s*$/.exec(s.slice(locked[i - 1]?.z ?? 0, w.a)); if (back && back[1] !== '动画') { const c = kindIn(back[1] === '电影' ? '电影版' : back[1]); if (c && c === w.it.cat) w.a -= back[0].length; else if (c && !/^(?:剧场版|电影)/.test(soft(w.it.title))) { const sub = resolve(w.it.title, c); w.it = { ...sub, season: w.it.season, ver: w.it.ver }; w.a -= back[0].length; } } }
  }
  // 名字後面緊接著「外傳」「前傳」：是另一部，不能算成本傳；照他寫的留著，本傳放在「是不是這部」
  for (const [i, w] of locked.entries()) {
    if (!w.it.work || w.quoted) continue; const m = MORE.exec(s.slice(w.z, locked[i + 1]?.a ?? line.length)); if (!m) continue;
    const z = w.z + m[0].length, t = line.slice(w.a, z), r = resolve(t); w.z = z; w.it = r.work ? r : make({ title: bare(t), cat: '', maybe: [w.it.work, ...r.maybe.filter((x) => x !== w.it.work)].slice(0, 3) });
  }
  const taken = locked.map((w) => [w.a, w.z]), S = says(s, taken);
  // 一行只有「看過的：」「想看」：管下面那幾行
  if (listy && S.length === 1 && !locked.length && !s.replace(s.slice(S[0].a, S[0].z), '').replace(/^\s*(?:我|以下|这些|这几部|目前)+|[\s:：的了【】\[\]#*]|(?:清单|作品|动画|动漫|番|列表|名单|这些|如下)/g, '')) return { head: said(S[0], line) };
  // 4. 剩下的字：切成一段一段，能當名字的才留
  const marks = [...taken.map(([a, z]) => [a, z, 'w']), ...S.map((x) => [x.a, x.z, 's'])].sort((x, y) => x[0] - y[0]), gaps = []; let p = 0; for (const [a, z] of marks) { if (a > p) gaps.push([p, a]); p = Math.max(p, z); } if (p < s.length) gaps.push([p, s.length]);
  const cand = [];
  for (const [a, z] of gaps) {
    let q = a; const re = /[、，,。！!？?；;\n\t|｜]|(?<=[^\x00-\x7f\s]|\s)[/／](?=[^\x00-\x7f\s]|\s)|还有|以及|另外|然后|\. (?=\S)/g;
    for (const m of [...s.slice(a, z).matchAll(re), null]) { const e = m ? a + m.index : z; if (e > q) cand.push([q, e]); q = m ? a + m.index + m[0].length : z; }
  }
  const spans = [];
  const tryAt = (a, z, o = {}) => {
    const bareHit = find(line.slice(a, z)); if (bareHit) { const r = resolve(line.slice(a, z)); while (/\s/.test(s[a])) a++; spans.push({ a, z, it: r }); return r; }   // 整段剛好是名字（「有匪」「還願」）：不要先去頭去尾
    const same = /^\s*(?:但是?|不过|可是|而)?\s*(?:(第\s*(?:[0-9]{1,2}|[一二三四五六七八九十])\s*[季期部])|(漫画|动画|小说|游戏|剧场版|电影版?|真人版|日剧)(?:版)?)(?:的?部分)?\s*(?:我|也|都|还|就)*\s*$/.exec(s.slice(a, z)), prev = same && [...locked, ...spans].filter((w) => w.z <= a && w.it.work).sort((p, q) => q.z - p.z)[0];
    if (prev) { const it = same[1] ? { ...prev.it, season: season('x ' + same[1]).season, said: null } : { ...resolve(prev.it.title, kindIn(same[2]) || 'film'), season: 0 }; spans.push({ a, z, it }); return it; }   // 「漫畫沒看過」「第二季棄了」：講的是剛剛那一部
    let x = s.slice(a, z), h = HEAD.exec(x)?.[0].length || 0; if (h) { a += h; x = x.slice(h); } const t = TAIL.exec(x); if (t) { z = a + t.index; x = x.slice(0, t.index); }
    if (norm(x).length < (wide(x) ? 1 : 2)) return null; const raw = line.slice(a, z), r = resolve(raw); if (r.work) { spans.push({ a, z, it: r }); return r; }
    if (o.known) return null; return { a, z, raw, x, r };
  };
  const left = [];
  for (const [a, z] of cand) {
    const whole = s.slice(a, z), hit = tryAt(a, z); if (!hit || hit.work) continue;
    // 用空白或「和」連著好幾部：其中有認得的才拆
    const cuts = [...whole.matchAll(/\s+|[和跟与&＆+]|\band\b|と/g)]; if (cuts.length) { const parts = []; let q = 0; for (const m of [...cuts, null]) { const e = m ? m.index : whole.length; if (e > q) parts.push([a + q, a + e]); q = m ? m.index + m[0].length : 0; } const ok = parts.map(([x, y]) => { const n = spans.length, r = tryAt(x, y, { known: true }); const sp = spans.splice(n); return r?.work ? sp[0] : null; }); if (ok.filter(Boolean).length) { ok.forEach((o, i) => { if (o) spans.push(o); else { const u = tryAt(parts[i][0], parts[i][1]); if (u && !u.work && ok.filter(Boolean).length >= 1) left.push({ ...u, near: true }); } }); continue; } }
    left.push(hit);
  }
  const known = [...locked, ...spans], clause = (i) => { let n = 0; const all = [...taken, ...spans.map((x) => [x.a, x.z])]; for (let j = 0; j < i; j++) if (/[，,]/.test(s[j]) && !all.some(([a, z]) => j >= a && j < z)) n++; return n; };
  for (const u of left) {
    const len = norm(u.x).length, touch = (w) => w && /^[\s、，,和跟与/&]*(?:还有|以及)?[\s、，,和跟与/&]*$/.test(w.z <= u.a ? s.slice(w.z, u.a) : s.slice(u.z, w.a)), listed = known.some(touch) || left.some((o) => o !== u && /^\s*、\s*$/.test(o.z <= u.a ? s.slice(o.z, u.a) : s.slice(u.z, o.a))), told = S.some((x) => /^\s*(?:了|的是|的|：|:)?\s*$/.test(x.z <= u.a ? s.slice(x.z, u.a) : x.a >= u.z ? s.slice(u.z, x.a).replace(/^(?:我|也|都|已经|还|才|刚|\s)+/, '') : 'x'));
    const alone = !S.length && !known.length && left.length === 1 && [...line].length <= 30 && !/今天|昨天|天气|很|说|要(?!塞)|会(?!长)|在|了|\b(?:at|my|the day|we|he|she)\b|好(?:累|冷|热|饿|棒)/.test(s);
    // 緊貼在認得的名字旁邊（中間沒有任何標點）：多半是另一部名字比較長的作品，或只是閒聊
    if (/[\p{L}\p{N}]/u.test(u.x) && len >= 2 && len <= 40 && !CHAT.test(u.x) && !/^[\d\s.]+$/.test(u.x) && (told || listed || alone || u.near) && !(known.some((w) => (w.z === u.a || w.a === u.z)) && !told)) { u.r.at = [u.a, u.z]; if (!alone || u.r.maybe.length || !CHAT.test(u.x)) spans.push({ a: u.a, z: u.z, it: u.r }); } else if (len >= 2) loose.push(u.raw.trim());
  }
  const all = [...locked, ...spans].sort((x, y) => x.a - y.a); if (!all.length) return { items: [], loose: mode === 'ocr' || !listy ? loose : loose.length ? loose : [line.trim()] };
  // 5. 誰配哪一句
  let q = 0; const ends = [...s.matchAll(/[。！!？?；;]|\.(?=\s|$)/g)].map((m) => m.index).filter((i) => !all.some((w) => i >= w.a && i < w.z)); ends.push(s.length);
  for (const e of ends) {
    const seg = all.filter((w) => w.a >= q && w.a < e), sy = S.filter((x) => x.a >= q && x.a < e).map((x) => { const o = said(x, line), other = OTHER.test(s.slice(q, x.a).split(/[，,]/).at(-1)), after = seg.find((w) => w.a >= x.z), next = after ? s.slice(x.z, after.a) : null, before = [...seg].reverse().find((w) => w.z <= x.a);
      return { t: 's', a: x.a, z: x.z, clause: clause(x.a), o: other || (/^[？?]/.test(s[e] || '') && /吗|没有?$|过没/.test(s.slice(x.z, e))) ? { ...o, state: null, off: false, ask: true } : o, lead: next != null && /^\s*(?:了|的是|的有|的|：|:|\s)*$/.test(next) && !(before && /^\s*(?:我|也|都|已经|还|才|刚|早就|\s)*$/.test(s.slice(before.z, x.a)) && /[\s，,]/.test(next)), tail: !!before && /^\s*(?:我|也|都|已经|还|才|刚|早就|全部|\s)*$/.test(s.slice(before.z, x.a)) }; });
    // 「在追膽大黨，看到第8集」：沒有配到作品的那句進度，算剛剛那一部的
    for (const [i, x] of sy.entries()) { const pre = [...seg].reverse().find((w) => w.z <= x.a), prev = sy[i - 1]; if (x.o.n && pre && prev && prev.a < pre.a && prev.o.state === 'doing' && clause(pre.a) !== x.clause) { prev.o = { ...prev.o, n: x.o.n }; x.gone = true; } }
    // 「玩過明日方舟但退坑了」：後面那句才是現在的樣子
    for (const [i, x] of sy.entries()) { const pre = [...seg].reverse().find((w) => w.z <= x.a), prev = sy[i - 1], next = seg.find((w) => w.a >= x.z && !(sy[i + 1] && sy[i + 1].a < w.a)); if (!x.gone && pre && prev && prev.a < pre.a && !next && /^(?:[，,\s]*(?:但是?|不过|可是|后来|结果|然后|现在|已经|又|就|也)[，,\s]*)+$/.test(s.slice(pre.z, x.a))) { pre.over = x.o; x.gone = true; } }
    sy.splice(0, sy.length, ...sy.filter((x) => !x.gone)); match([...seg.map((w) => Object.assign(w, { t: 'w', clause: clause(w.a) })), ...sy].sort((x, y) => x.a - y.a)); q = e + 1;
  }
  const items = all.map((w) => { w.it.at = [w.a, w.z]; if (w.over) w.it.said = { ...w.over }; else if (w.say) { w.it.said = { ...w.say.o }; if (w.say.o.n) w.it.progress = { n: w.say.o.n, of: 0, unit: ['manga', 'novel'].includes(w.it.cat) ? '話' : '集' }; } else if (head) w.it.said = { ...head }; return w.it; });
  if (items.length === 1 && listy) { const p = peel(line); items[0].score ??= p.score; items[0].year ??= p.year; items[0].progress ??= p.progress; }
  return { items, loose };
}
/** 同一部講了好幾次：合成一筆，後面說的算數 */
export function merge(list) {
  const out = [], at = new Map();
  for (const it of list) {
    const k = (it.work ? 'w:' + it.work.id : 't:' + norm(it.title)) + '@' + it.cat, old = at.get(k); if (!old) { at.set(k, it); out.push(it); continue; }
    (old.also ||= []).push(it.at); if (it.said && (it.said.state || it.said.off || !old.said)) old.said = it.said; for (const f of ['season', 'ver', 'year', 'score', 'progress']) if (it[f]) old[f] = it[f];
  }
  return out;
}
/** 檔案裡的一列 → 候選。名稱認不得就試別名（原文名、羅馬字）；檔案有寫的欄位原樣留著 */
export function fromRow(row) {
  const c = row.cat || ''; let r = resolve(row.title, c); for (const a of row.alt || []) { if (r.work) break; const x = resolve(a, c); if (x.work) r = x; }
  const { title, alt, said, ...rest } = row, name = r.work && !row.keep ? r.title : String(title).trim();
  return { ...r, title: name, alt: [...new Set([title, ...(alt || [])].filter((x) => norm(x) !== norm(name)))].slice(0, 6), cat: c || r.cat, year: row.year || null, score: row.score ?? null, progress: row.progress || null, said: said || null, extra: rest };
}
export const catCode = (name) => CATNAME.get(name) || (CATS.some((c) => c[0] === name) ? name : '');
export { workById, works };
