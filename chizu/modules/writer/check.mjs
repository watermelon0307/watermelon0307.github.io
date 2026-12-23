// 一致性檢查（離線規則）：名字寫法、年齡、稱謂、日期與星期、用字。只指出來，不替人改。
// 內容先攤成 paras：[{ part, no, title, b, text }]，每一則回傳 { id, type, text, tip, where:[{ part, no, title, b, quote }], fixes:[{ label, from, to }] }
import { words } from '../../text/seg.mjs';
import { plainOf } from './count.mjs';
import { numOf } from './when.mjs';

const HAN = '\\u3400-\\u9fff', SURNAMES = '王李張劉陳楊黃趙吳周徐孫馬朱胡郭何林高羅鄭梁謝宋唐許鄧韓馮曹彭曾蕭田董潘袁蔡蔣余於杜葉程魏蘇呂丁任盧姚沈鍾姜崔譚陸范汪廖石金韋賈夏付方鄒熊白孟秦邱侯江尹薛閻段雷龍黎史陶賀顧毛郝龔邵萬錢覃武戴莫孔向湯溫康施文牛樊葛邢安齊易喬伍龐顏倪莊聶章魯岳翟殷詹申歐耿關蘭焦俞左柳甘祝包寧尚符舒阮柯紀梅童凌畢單季裴霍涂成苗谷盛曲翁冉駱藍路游辛靳管柴蒙鮑華喻祁蒲房滕屈饒解牟艾尤陽時穆農司卓古吉繆簡車項連蘆麥褚婁竇戚岑景黨宮費卜冷晏席衛米柏宗瞿桂全佟應臧閔苟鄔邊卞姬師和仇欒隋商刁沙榮巫寇桑郎甄叢仲虞敖巩明佘池查麻苑遲鄺';
const DOUBLE = ['歐陽', '司馬', '上官', '諸葛', '東方', '獨孤', '南宮', '夏侯', '慕容', '尉遲', '司徒', '令狐', '皇甫', '公孫', '軒轅'];
const COMMON = new Set([...SURNAMES].slice(0, 100)), FUNC = '的了是在說就也都還又和與跟對把被讓給從到向著過嗎呢吧啊呀喔哦嘛要會能想看聽問答笑哭走跑站坐來去上下裡內外前後不沒很太更最只才便卻而且但或及等這那哪誰什麼他她它們我你您一二三兩個、，。！？「」…';
const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), around = (t, i, n) => { const a = Math.max(0, i - 12), b = Math.min(t.length, i + n + 14); return (a ? '…' : '') + t.slice(a, b) + (b < t.length ? '…' : ''); };

export const parasOf = (parts) => parts.flatMap((p) => (p.blocks || []).map((b) => ({ part: p.id, no: p.no, title: p.title, b: b.id, text: plainOf(b) })).filter((x) => x.text.trim()));
const spot = (p, i, n) => ({ part: p.part, no: p.no, title: p.title, b: p.b, quote: around(p.text, i, n) });
function* hits(paras, re) { for (const p of paras) for (const m of p.text.matchAll(re)) yield [p, m]; }
const chapterName = (w) => (w.title ? `「${w.title}」` : `第 ${w.no || 1} 章`);

// ── 名字 ──
const isName = (s) => new RegExp(`^[${HAN}]{2,4}$`).test(s);
/** 從「林雨晴說」這種地方猜出有哪些人：[{ name, count }] */
export function guessNames(text, known = []) {
  const skip = new Set(known), count = new Map(), sur = `(?:${DOUBLE.join('|')}|[${SURNAMES}])`, re = new RegExp(`(?:^|[^${HAN}])(${sur}[${HAN}]{1,2}?)(?=[${'說問道喊叫笑想看點搖走站坐抬低轉回沒皺嘆伸拿愣'}]|的(?:聲音|手|眼|臉))`, 'gm');
  for (const m of String(text || '').matchAll(re)) { const n = m[1]; if (!skip.has(n) && !FUNC.includes(n[n.length - 1])) count.set(n, (count.get(n) || 0) + 1); }
  return [...count].map(([name, count]) => ({ name, count })).filter((x) => x.count > 1).sort((a, b) => b.count - a.count);
}
function nameIssues(paras, names) {
  const known = new Set(names), out = [], all = paras.map((p) => p.text).join('\n');
  for (const n of names.filter(isName)) {
    const total = all.split(n).length - 1, found = new Map(); if (!total) continue;
    if (n.length >= 3) {
      const near = [...n].map((_, i) => [...n].map((c, j) => (i === j ? `[${HAN}]` : c)).join('')).join('|');
      for (const [p, m] of hits(paras, new RegExp(near, 'g'))) {
        const w = m[0], at = [...w].findIndex((c, i) => c !== n[i]); if (w === n || known.has(w) || at < 0) continue;
        if (at === 0 ? !COMMON.has(w[0]) : at === n.length - 1 && FUNC.includes(w[at])) continue;
        if (!found.has(w)) found.set(w, []); found.get(w).push(spot(p, m.index, w.length));
      }
    }
    for (const g of guessNames(all, names)) if (g.name.length === n.length && n.length === 2 && g.name[0] === n[0] && g.count < total) for (const [p, m] of hits(paras, new RegExp(g.name, 'g'))) { if (!found.has(g.name)) found.set(g.name, []); found.get(g.name).push(spot(p, m.index, 2)); }
    for (const [w, where] of found) if (where.length < total) out.push({ id: `name:${n}:${w}`, type: 'name', text: `「${w}」是不是「${n}」？`, tip: `「${n}」出現 ${total} 次，「${w}」${where.length} 次`, where, fixes: [{ label: `改成「${n}」`, from: w, to: n }] });
  }
  for (const n of names.filter((x) => /^[A-Za-z][A-Za-z' -]{2,}$/.test(x))) {
    const odd = new Map(); for (const [p, m] of hits(paras, new RegExp(`\\b${esc(n)}\\b`, 'gi'))) if (m[0] !== n) { if (!odd.has(m[0])) odd.set(m[0], []); odd.get(m[0]).push(spot(p, m.index, m[0].length)); }
    for (const [w, where] of odd) out.push({ id: `name:${n}:${w}`, type: 'name', text: `「${w}」的大小寫和「${n}」不一樣`, tip: `${where.length} 處`, where, fixes: [{ label: `改成「${n}」`, from: w, to: n }] });
  }
  return out;
}

// ── 年齡 ──
const NUM = '(\\d{1,4}|[一二兩三四五六七八九十百零〇]{1,6})';
function ageIssues(paras, people) {
  const out = [];
  for (const who of people) {
    const names = [who.name, ...(who.aliases || [])].filter((n) => n && n.length > 1).map(esc); if (!names.length) continue;
    const re = new RegExp(`(?:${names.join('|')})[^。！？\\n「」]{0,10}?${NUM}\\s*[歲岁](?!那|時|的時候|以|左右|大|小)|${NUM}\\s*[歲岁]的(?:${names.join('|')})`, 'g'), seen = new Map();
    for (const [p, m] of hits(paras, re)) { if (/[大小比]\s*(?:\d|[一二兩三四五六七八九十])/.test(m[0])) continue; const v = numOf(m[1] || m[2]); if (v == null || v > 2000) continue; if (!seen.has(v)) seen.set(v, []); seen.get(v).push(spot(p, m.index, m[0].length)); }
    const card = Number.isFinite(+who.age) && who.age !== '' && who.age != null ? +who.age : null, vals = [...seen.keys()];
    if (vals.length > 1 || (vals.length === 1 && card != null && vals[0] !== card)) out.push({ id: `age:${who.id || who.name}`, type: 'age', text: `${who.name}的年齡有 ${[...new Set([...vals, ...(card != null ? [card] : [])])].sort((a, b) => a - b).join('、')} 歲`, tip: card != null ? `人物卡上寫 ${card} 歲。中間過了幾年的話就沒有問題` : '中間過了幾年的話就沒有問題', where: [...seen.values()].flat(), fixes: [] });
  }
  return out;
}

// ── 稱謂 ──
const TITLES = [['醫師', '醫生'], ['老闆', '老板'], ['師父', '師傅'], ['護理師', '護士'], ['女士', '小姐', '太太'], ['警官', '警察', '警員'], ['教授', '老師'], ['律師', '大律師'], ['總經理', '總裁', '董事長']];
function titleIssues(paras) {
  const out = [];
  for (const group of TITLES) {
    const by = new Map();
    for (const [p, m] of hits(paras, new RegExp(`([${[...COMMON].join('')}])(${group.join('|')})`, 'g'))) { const k = m[1]; if (!by.has(k)) by.set(k, new Map()); const t = by.get(k); if (!t.has(m[2])) t.set(m[2], []); t.get(m[2]).push(spot(p, m.index, m[0].length)); }
    for (const [sur, uses] of by) if (uses.size > 1) { const list = [...uses].sort((a, b) => b[1].length - a[1].length), main = sur + list[0][0]; out.push({ id: `title:${sur}:${group[0]}`, type: 'title', text: `稱呼有 ${list.map(([t]) => `「${sur}${t}」`).join('、')}`, tip: list.map(([t, w]) => `${sur}${t} ${w.length} 次`).join('，') + '。不同的人這樣叫就沒有問題', where: list.slice(1).flatMap(([, w]) => w), fixes: list.slice(1).map(([t]) => ({ label: `「${sur}${t}」改成「${main}」`, from: sur + t, to: main })) }); }
  }
  const mixed = []; for (const [p, m] of hits(paras, /「[^「」]*」/g)) if (/您/.test(m[0]) && /你(?!們)/.test(m[0])) mixed.push(spot(p, m.index, m[0].length));
  if (mixed.length) out.push({ id: 'title:you', type: 'title', text: '同一句話裡有「你」也有「您」', tip: `${mixed.length} 處`, where: mixed, fixes: [] });
  return out;
}

// ── 時間 ──
const WEEK = '日一二三四五六';
function timeIssues(paras) {
  const where = [], say = [];
  for (const [p, m] of hits(paras, /(\d{4}|[〇零一二三四五六七八九]{4})\s*年\s*(\d{1,2}|[一二三四五六七八九十]{1,3})\s*月\s*(\d{1,2}|[一二三四五六七八九十]{1,3})\s*[日號][（(，,、\s]{0,3}(?:星期|禮拜|週|周)([一二三四五六日天])/g)) {
    const [y, mo, d] = [m[1], m[2], m[3]].map(numOf), at = new Date(Date.UTC(y, mo - 1, d)), real = WEEK[at.getUTCDay()], said = m[4] === '天' ? '日' : m[4];
    if (at.getUTCMonth() !== mo - 1 || real !== said) { where.push(spot(p, m.index, m[0].length)); say.push(at.getUTCMonth() !== mo - 1 ? `${y} 年 ${mo} 月沒有 ${d} 日` : `${y} 年 ${mo} 月 ${d} 日是星期${real}`); }
  }
  return where.length ? [{ id: 'time:week', type: 'time', text: '日期和星期對不起來', tip: [...new Set(say)].join('；'), where, fixes: [] }] : [];
}

// ── 兩種寫法都有用 ──
const VARIANTS = [['裡', '裏'], ['台灣', '臺灣'], ['台北', '臺北'], ['台中', '臺中'], ['台南', '臺南'], ['台東', '臺東'], ['為', '爲'], ['床', '牀'], ['峰', '峯'], ['群', '羣'], ['線', '綫'], ['吃', '喫'], ['著', '着'], ['麵', '麪'], ['啟', '啓'], ['污', '汙', '汚'], ['祕', '秘'], ['洩', '泄'], ['部分', '部份'], ['身分', '身份'], ['計畫', '計劃'], ['週末', '周末'], ['唯一', '惟一'], ['彷彿', '仿佛', '彷佛'], ['徬徨', '彷徨'], ['精采', '精彩'], ['想像', '想象'], ['好像', '好象'], ['其他', '其它']];
function variantIssues(paras) {
  const out = [], all = paras.map((p) => p.text).join('\n');
  for (const g of VARIANTS) {
    const used = g.map((w) => [w, all.split(w).length - 1]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]); if (used.length < 2) continue;
    const less = used.slice(1).map(([w]) => w), where = []; for (const [p, m] of hits(paras, new RegExp(less.join('|'), 'g'))) where.push(spot(p, m.index, m[0].length));
    out.push({ id: 'variant:' + g[0], type: 'variant', text: `${used.map(([w]) => `「${w}」`).join('和')}都有用`, tip: used.map(([w, n]) => `${w} ${n} 次`).join('，'), where, fixes: used.flatMap(([w]) => used.filter(([x]) => x !== w).map(([x]) => ({ label: `都用「${w}」`, from: x, to: w }))) });
  }
  return out;
}
export const TYPES = [{ id: 'name', name: '名字', icon: 'user-round' }, { id: 'age', name: '年齡', icon: 'cake' }, { id: 'title', name: '稱謂', icon: 'message-circle' }, { id: 'time', name: '時間', icon: 'clock' }, { id: 'variant', name: '用字', icon: 'spell-check' }];
export function checkAll(parts, { people = [], places = [] } = {}) {
  const paras = parasOf(parts), names = [...new Set([...people.flatMap((p) => [p.name, ...(p.aliases || [])]), ...places].filter(Boolean))];
  return [...nameIssues(paras, names), ...ageIssues(paras, people), ...titleIssues(paras), ...timeIssues(paras), ...variantIssues(paras)];
}
/** 按「改成…」：把某個寫法整本換掉。回傳有改到的 [{ id, blocks }] */
export function replaceIn(parts, from, to) {
  if (!from || from === to) return [];
  return parts.map((p) => { let hit = 0; const blocks = (p.blocks || []).map((b) => { if (typeof b.content !== 'string' || !b.content.includes(from)) return b; hit++; return { ...b, content: b.content.split(from).join(to) }; }); return hit ? { id: p.id, blocks } : null; }).filter(Boolean);
}

// ── 常用字與重複 ──
const STOP = new Set('一個 這個 那個 自己 沒有 什麼 怎麼 他們 我們 你們 她們 不是 就是 還是 可以 因為 所以 但是 如果 已經 知道 時候 這樣 那樣 一樣 一點 一下 有點 起來 出來 過來 過去 回來 下來 上來 進來 出去 回去 進去 這裡 那裡 哪裡 現在 今天 只是 不會 不能 不要 或者 而且 然後 還有 這些 那些 以為 覺得 看著 聽見 看見 東西 事情 地方 一直 一起 一些 有些 不過 於是 之後 之前 以後 以前 裡面 外面 上面 下面 旁邊'.split(' '));
// 「有人」「很小」「他說」「我的」這種每篇都有，列出來也沒得改
const useful = (w) => (/^[\u3400-\u9fff]{2,}$/.test(w) && !/^(?:[我你妳他她它很不沒也都還又再就只有是在這那哪每一兩幾]|什麼|怎麼).?$/.test(w) && !/[的了著在]$/.test(w)) || /^[A-Za-z]{4,}$/.test(w);
export function topWords(paras, { names = [], max = 40 } = {}) {
  const n = new Map(), inName = (w) => names.some((x) => x.includes(w)); for (const p of paras) for (const w of words(p.text)) if (useful(w) && !STOP.has(w) && !inName(w)) n.set(w, (n.get(w) || 0) + 1);
  return [...n].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, max).map(([word, count]) => ({ word, count }));
}
/** 靠得很近的重複：同一個詞在 100 字裡出現三次以上；連續三句用同一個詞開頭 */
export function repeats(paras, { names = [], span = 100, times = 3 } = {}) {
  const inName = (w) => names.some((x) => x.includes(w)), out = [];
  for (const p of paras) {
    const at = new Map(); let i = 0;
    for (const w of words(p.text)) { const k = p.text.indexOf(w, i); if (k < 0) continue; i = k + w.length; if (!useful(w) || STOP.has(w) || inName(w)) continue; if (!at.has(w)) at.set(w, []); at.get(w).push(k); }
    for (const [w, pos] of at) for (let j = 0; j + times <= pos.length; j++) if (pos[j + times - 1] - pos[j] <= span) { let n = times; while (pos[j + n] - pos[j] <= span) n++; out.push({ ...spot(p, pos[j], w.length), word: w, count: n, type: 'near' }); break; }
    const heads = (p.text.match(/[^。！？\n]+[。！？]?/g) || []).map((s) => s.trim().replace(/^[「『（]+/, '')).filter((s) => s.length > 2).map((s) => s.slice(0, /^[他她我你它]/.test(s) ? 1 : 2));
    for (let j = 0; j + 3 <= heads.length; j++) { let n = 1; while (heads[j + n] === heads[j]) n++; if (n >= 3 && !/^[「『]/.test(p.text)) { out.push({ ...spot(p, p.text.indexOf(heads[j]), 1), word: heads[j], count: n, type: 'head' }); break; } }
  }
  return out;
}
