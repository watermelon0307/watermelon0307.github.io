// 這句話說的是不是芝芝的某個功能？「把兩份 PDF 合併」「整理畫布」「開始錄音」
// 工具自己的 match 都沒認出來時才用。只比字：功能名稱裡的詞句子都有、句子剩下的只是客套話，才算說的就是它；
// 像一點點的不直接做，留給 near()，在「我聽不懂」的時候拿來問「是不是要……」。
import { commandList, toolList } from '../core/registry.mjs';
import { foldText } from '../core/find.mjs';

// 客套話和指東西的詞：不影響是哪個功能
const FILL = /請問?|麻煩|拜託|幫忙|幫我|幫|芝芝|我?想要?|我?要(?!點)|給我|一下|一個|一份|一張|一段|一條|一支|這個|這些|那個|那些|這(?=[一二兩三幾\d])|那(?=[一二兩三幾\d])|這份|這張|這篇|這則|[一二兩三四五六七八九十幾\d]+[個份張篇則條本段支筆]|全部的?|所有的?|我的|把|將|可以|能不能|嗎|吧|呢|啊|喔|的|了|現在|馬上|立刻|打開|開啟|看看|有什麼|有哪些|用|和|跟|與|在/g;
// 折疊（繁簡、大小寫）要放在最後：上面的詞都是繁體寫的
const bare = (s) => String(s ?? '').replace(/[，,。.！!？?：:；;「」『』（）()、~～…]/g, ' '), tidy = (s) => foldText(bare(s)), core = (s) => foldText(bare(s).replace(FILL, ' ')).replace(/\s+/g, ' ').trim();
const wide = (s) => /[^\x00-\x7f]/.test(s);
const size = (s) => (s.match(/[a-z0-9]+|[^\x00-\x7f]/g) || []).length;           // 一個英文字、一個中文字都算 1
// 兩段文字共有、最長的一塊：中文至少兩個字，英文要整個字
function shared(a, b) {
  let best = ''; const words = new Set(b.match(/[a-z0-9]+/g) || []); for (const w of a.match(/[a-z0-9]+/g) || []) if (words.has(w) && w.length > best.length) best = w; if (best) return best;
  for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length && wide(a[j]) && wide(a[i]) && b.includes(a.slice(i, j + 1)); j++) if (j - i + 1 > best.length && !/[\s\u0001]/.test(a.slice(i, j + 1))) best = a.slice(i, j + 1);
  return best;
}
// name 說的事 text 裡有多少：miss 名稱還剩幾個字沒對上，extra 句子多出幾個字
export function cover(name, text) {
  let a = core(/看|列出|有什麼|有哪些/.test(text) ? name.replace(/^看(?=\S{2})/, '') : name) || tidy(name).trim(), b = core(text), hit = 0; const got = [];
  for (let k = 0; k < 6; k++) { const c = shared(a, b); if (!c) break; a = a.replace(c, '\u0001'); b = b.replace(c, '\u0001'); hit += size(c); got.push(c); }
  return { hit, got, miss: size(a.replace(/\u0001/g, ' ')), extra: size(b.replace(/\u0001/g, ' ')) };
}
// 工具少了一定要的東西時問得出來才用：只有文字、數字、是非、選項問得出來
const askable = (t) => (t.params?.required || []).every((k) => ['string', 'number', 'integer', 'boolean'].includes([].concat(t.params.properties?.[k]?.type)[0]));
const all = () => [...commandList().map((c) => ({ kind: 'command', id: c.id, title: c.title, icon: c.icon, keywords: c.keywords || '', it: c })), ...toolList().filter((t) => !['use_feature', 'find_tools', 'use_tool', 'ask_user', 'ask_agent', 'open_page'].includes(t.name) && t.source !== 'mcp' && askable(t)).map((t) => ({ kind: 'tool', id: t.name, title: t.title, icon: t.icon, keywords: t.keywords || '', it: t }))];

// 只是「整理、新增」這種每個功能都有的動詞對上，不算像
const PLAIN = '整理 新增 建立 打開 開始 檢查 記下 記一 放進 匯入 匯出 分享 修改 刪除 找重複 看一 寫一 加一 做一 開一 新的 內容 資料 今天 一份'.split(' ');
// 「掃 QR、條碼」「換背景與桌布」也有人只說前半
const namesOf = (f) => [f.title, ...(/[、與和或]/.test(f.title) && size(f.title.split(/[、與和或]/)[0]) > 2 ? [f.title.split(/[、與和或]/)[0]] : [])];

// 「寫年度報告」「交年度報告」：只在功能的名字前面加一個動詞、又沒有請芝芝幫忙，是自己要做的事；「看、打開」才是要用那個功能
const OWN = /^(?:我?(?:要|得|該|想)?(?:去|來|先)?)(寫|做|交|趕|補|改|印|送|弄|準備|完成|檢查|搞定)(?!一|好|出)/, ASKED = /^(?:芝芝|請|幫|麻煩|拜託|可以|能)/;
/** 就是在說這個功能 → { kind:'command'｜'tool', id, title, icon, it }｜null。打得出畫面的指令優先，同樣符合時挑名稱最長的 */
export function featureOf(text) {
  const s = core(text) || tidy(text).trim(), whole = tidy(text).replace(/\s+/g, ''), open = /^(?:請|幫我)?(?:打開|開啟|切到|叫出)/.test(text.trim()), own = !ASKED.test(text.trim()) && foldText(OWN.exec(text.trim())?.[1] || ''); if (size(whole) < 2 || size(s) > 14) return null; let best = null;
  const take = (f, p) => { if (!best || p > best.p) best = { ...f, p }; };
  for (const f of all()) {
    if (tidy(f.title).replace(/\s+/g, '') === whole) { take(f, 1000 + (f.kind === 'command' ? 1 : 0)); continue; }          // 一字不差
    if (open && f.kind === 'command' && tidy(f.keywords).split(/\s+/).some((k) => size(k) > 1 && k === s)) take(f, 15);        // 「打開聚光燈」：說的是別名
    for (const name of namesOf(f)) { const c = cover(name, text); if (c.hit < 2 || c.miss > 0 || c.extra > (c.hit >= 4 ? 1 : 0) || (own && c.extra && !c.got.some((g) => g.includes(own)))) continue; take(f, c.hit * 10 - c.extra * 6 + (f.kind === 'command' ? 1 : 0)); }
  }
  return best;
}
/** 有一部分像的功能，最像的在前面。用來問「是不是要……」 */
export function near(text, n = 3) {
  const s = core(text); if (size(s) < 2) return []; const out = [], plain = new Set(PLAIN.map(foldText));
  for (const f of all()) { const c = cover(f.title, text), k = f.keywords ? tidy(f.keywords).split(/\s+/).filter((w) => size(w) > 1 && s.includes(w)).reduce((x, w) => x + size(w), 0) : 0, p = c.hit * 2 - c.miss + Math.min(k, 4); if (c.hit >= 2 && p >= 3 && !c.got.every((x) => plain.has(x))) out.push({ ...f, p: p + (f.kind === 'command' ? 0.5 : 0) }); }
  const seen = new Set(); return out.sort((a, b) => b.p - a.p).filter((f) => !seen.has(f.title) && seen.add(f.title)).slice(0, n);
}
