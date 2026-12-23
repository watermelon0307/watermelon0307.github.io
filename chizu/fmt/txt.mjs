// 純文字小說 → 章節。電子書站流出的 TXT 什麼樣子都有：第一章／卷一／Chapter 1／001、簡繁中英日、
// 每行固定寬度硬折行、開頭先列一次目錄、章名重複兩次、Big5 或 GBK 編碼。
//
//   txtToChapters(文字或位元組, { name:'檔名.txt', size:每段字數 }) → { meta:{ title, author }, toc, chapters, images:[], how }
//     chapters / toc 的形狀和 readEpub 一樣；how：'titles' 找到章名、'numbers' 只有編號、'length' 按長度切
//   chapterTitle(一行字) → { title, level } 或 null（level 0 是卷、部，1 是章、回）
import { escapeText } from './chars.mjs';
import { toText } from './zip.mjs';

const NUM = '[0-9０-９零〇○一二三四五六七八九十百千萬万兩两廿卅壹貳贰參叁叄肆伍陸陆柒捌玖拾佰仟]{1,9}';
const GAP = '[\\s\\u3000:：、.．\\-－—–·・_|｜]';
// 「第一部分」「第三節課」「第二回合」是內文裡的詞，不是章名
const PROSE = '(?:分|門|门|隊|队|落|曲|長|长|團|团|中學|中学|合|課|课|目|車|车|來|来|去|題|题|宗|子|文章|作文|時|时|就|是|到|他|她|我|你|的)';
const NTH = new RegExp(`^(?:正文${GAP}*)?第\\s*${NUM}\\s*([卷部篇輯辑集冊册編编]|[章節节回話话幕折])(?!${PROSE})(${GAP}+|$)?(.*)$`);
const VOLUME = new RegExp(`^(?:卷\\s*${NUM}|[上中下終终]\\s*[卷部篇冊册集])(?:${GAP}+.{0,30})?$`);
const NAMED = new RegExp(`^(?:序|序章|序言|序幕|序曲|楔子|引子|引言|前言|自序|代序|推薦序|推荐序|作者序|導讀|导读|導言|导言|後記|后记|尾聲|尾声|終章|终章|終幕|终幕|結局|结局|大結局|大结局|跋|附錄|附录|番外篇?|外傳|外传|特別篇|特别篇|作品相關|作品相关|內容簡介|内容简介|簡介|简介|人物介紹|人物介绍|致謝|致谢|完本感言|作者的話|作者的话|プロローグ|エピローグ|あとがき|まえがき)(?:\\s*${NUM})?(?:${GAP}+.{1,30})?$`);
const WORD = '(?:\\d{1,4}|[ivxlc]{1,9}|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[- ](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|the\\s+(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last))';
const LATIN = new RegExp(`^(chapter|stave|canto|letter|scene|part|book|volume|act)\\s+${WORD}(?:\\s*[.:—–-]+\\s*|\\s+|$)(.{0,80})$`, 'i');
const LATIN_NAMED = /^(?:prologue|epilogue|preface|foreword|introduction|afterword|acknowledge?ments?|appendix(?:\s+[a-z0-9]{1,3})?|interlude|dedication|conclusion|postscript)(?:\s*[.:—–-]+\s*.{0,60})?$/i;
const BACK = /^(?:後記|后记|尾聲|尾声|跋|附錄|附录|番外|外傳|外传|特別篇|特别篇|致謝|致谢|完本感言|作者的[話话]|あとがき|エピローグ|epilogue|afterword|acknowledge?ment|appendix|postscript)/i;      // 全書最後的東西，不算在最後一卷裡
const SENTENCE = /[。；;，,]$|[。！？!?].{2,}/;

export function chapterTitle(line) {
  const s = line.trim().replace(/^[【［[《〈(（]\s*([^】］\]》〉)）]+?)\s*[】］\]》〉)）]\s*(?=(.?))/, (all, inner, next) => (!next ? inner : /^第/.test(inner) ? inner + ' ' : all));
  if (!s || s.length > 60) return null;
  let m = NTH.exec(s);
  if (m) {
    const strong = m[1] === '章' || m[2] !== undefined, rest = m[3];
    // 「第一回見到他，」「第三章就說過了。」是內文，不是章名
    if (/^[，,。！？]/.test(rest) || SENTENCE.test(rest) || (!strong && (rest.length > 16 || /[，,。]/.test(rest))) || rest.length > 45) return null;
    return { title: s.replace(/\s+/g, ' '), level: /[卷部篇輯辑集冊册編编]/.test(m[1]) ? 0 : 1 };
  }
  if (VOLUME.test(s)) return { title: s, level: 0 };
  if (NAMED.test(s) && !SENTENCE.test(s)) return { title: s, level: 1 };
  m = LATIN.exec(s);
  if (m && !/[a-z][.,;]$/.test(m[2]) && !/^[a-z]/.test(m[2])) return { title: s.replace(/[.:]\s*$/, ''), level: /^(?:part|book|volume|act)$/i.test(m[1]) ? 0 : 1 };
  return LATIN_NAMED.test(s) ? { title: s, level: 1 } : null;
}

// ── 只有編號的書（001、1.、一、）：要連號、間隔夠遠才算，不然會把條列當成章 ──
const DIGIT = { 零: 0, '〇': 0, '○': 0, 一: 1, 二: 2, 兩: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function numberOf(s) {
  const t = s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  if (/^\d+$/.test(t)) return +t;
  if (!/[十百千]/.test(t)) return [...t].reduce((n, c) => n * 10 + (DIGIT[c] ?? NaN), 0);
  let sum = 0, one = 0;
  for (const c of t) { if (c in DIGIT) one = DIGIT[c]; else { sum += (one || 1) * ({ 十: 10, 百: 100, 千: 1000 }[c] ?? NaN); one = 0; } }
  return sum + one;
}
function numbered(paras) {
  const list = [];
  let at = 0;
  paras.forEach((p, i) => {
    const m = p.sep ? null : /^[（(【[]?\s*([0-9０-９]{1,4}|[零〇一二兩三四五六七八九十百]{1,6})\s*(?:[)）】\]]|[.、．:：](?!\d)|\s|$)\s*(.{0,40})$/.exec(p.text), n = m ? numberOf(m[1]) : NaN;
    if (n >= 0 && !SENTENCE.test(m[2])) list.push({ i, n, at, title: p.text });
    at += p.text.length;
  });
  let best = [];
  for (const start of list.filter((x) => x.n <= 2)) {
    const run = [start];
    for (const x of list) if (x.i > run.at(-1).i && x.n === run.at(-1).n + 1) run.push(x);
    if (run.length > best.length) best = run;
  }
  return best.length >= 3 && (best.at(-1).at - best[0].at) / (best.length - 1) >= 300 ? best : [];
}

// ── 行 → 段落 ──
const RULE = /^[\s\u3000]*(?:[-=＝—－_~～*＊·•◇◆○●☆★※§#＃+]\s*){3,}[\s\u3000]*$/;
function paragraphs(text) {
  const lines = text.replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/[\u0000\uFEFF\u200B]/g, '').split('\n'), wide = wrapWidth(lines), out = [];
  let open = null;
  for (const raw of lines) {
    const line = raw.replace(/[\s\u3000]+$/, ''), body = line.replace(/^[\s\u3000]+/, '');
    if (!body) { open = null; if (out.length) out.at(-1).gap = true; continue; }
    if (RULE.test(line)) { out.push({ text: body, sep: true }); open = null; continue; }
    const title = chapterTitle(body);
    if (wide && open && !title && line.length === body.length) { open.text += (/[\w,.;:!?'")\]-]$/.test(open.text) && /^[\w('"[]/.test(body) ? (/[A-Za-z]-$/.test(open.text) ? '' : ' ') : '') + body; if (line.length < wide * 0.6) open = null; continue; }
    out.push({ text: body, title });
    open = wide && !title && line.length >= wide * 0.6 ? out.at(-1) : null;
  }
  return out;
}
// 每行都差不多長、又不是一行一段 → 是被硬折行的，要接回去。回那個寬度，不是就回 0
function wrapWidth(lines) {
  const len = lines.map((l) => l.trimEnd().length).filter(Boolean).sort((a, b) => a - b);
  if (len.length < 20) return 0;
  const top = len[Math.floor(len.length * 0.97)], cjk = /[\u3400-\u9FFF\u3040-\u30FF]/.test(lines.slice(0, 200).join('')), near = len.filter((n) => n >= top * (cjk ? 0.92 : 0.8) && n <= top * 1.05).length;
  return top <= (cjk ? 60 : 100) && top >= (cjk ? 18 : 45) && near / len.length > 0.45 ? top : 0;
}

// ── 組章節 ──
export function txtToChapters(input, { name = '', size } = {}) {
  const text = toText(input), paras = paragraphs(text), meta = bookInfo(paras, name);
  let how = 'titles';
  if (paras.filter((p) => p.title).length < 2) {
    const marks = numbered(paras);
    if (marks.length) { how = 'numbers'; for (const m of marks) paras[m.i].title = { title: m.title.trim(), level: 1 }; } else if (!paras.some((p) => p.title)) how = 'length';
  }
  const cjk = /[\u3400-\u9FFF\u3040-\u30FF]/.test(text.slice(0, 20000)), part = size || (cjk ? 6000 : 15000);
  const chapters = [], toc = [], volumes = [];
  for (const g of groups(paras)) {
    const body = trimSeps(g.body), length = body.reduce((n, p) => n + p.text.length, 0);
    if (g.level === 0 && !length) { volumes.push(g.title); continue; }      // 只有卷名：併到下一章的目錄上面
    const pieces = length > part * (how === 'length' ? 1.5 : 6) ? cut(body, part) : [body];
    pieces.forEach((list, k) => {
      const id = 'ch' + (chapters.length + 1), title = pieces.length === 1 ? g.title || (chapters.length || paras.some((p) => p.title) ? '開頭' : '全文') : g.title ? `${g.title}（${k + 1}）` : `第 ${k + 1} 部分`;
      for (const v of volumes.splice(0)) toc.push({ title: v, depth: 0, chapter: id, anchor: '' });
      toc.push({ title, depth: g.level === 1 && g.under && !BACK.test(title) ? 1 : 0, chapter: id, anchor: '' });
      chapters.push({ id, title, html: (g.title && !k ? `<h2>${escapeText(g.title)}</h2>` : '') + list.map(paraHtml).join(''), text: list.map((p) => p.text).join('\n') });
    });
  }
  return { meta, toc, chapters, images: [], how };
}
const paraHtml = (p) => (p.sep ? '<hr>' : `<p>${escapeText(p.text)}</p>`);
const trimSeps = (list) => { let a = 0, b = list.length; while (a < b && list[a].sep) a++; while (b > a && list[b - 1].sep) b--; return list.slice(a, b); };

function groups(paras) {
  const out = [];
  let now = { title: '', level: 1, body: [] }, under = false, subtitle = null;
  const close = () => { if (now.title || now.body.length) out.push(now); };
  paras.forEach((p, i) => {
    if (p === subtitle) return;
    if (!p.title) { now.body.push(p); return; }
    if (now.title && !now.body.length && same(now.title, p.title.title)) return;                    // 章名印了兩次
    if (now.title && now.body.length === 1 && same(now.body[0].text, p.title.title)) { now.body = []; return; }
    close();
    if (p.title.level === 0) under = true;
    subtitle = nextLine(p, paras[i + 1]);
    now = { title: p.title.title + (subtitle ? ' ' + subtitle.text : ''), level: p.title.level, body: [], under };
  });
  close();
  // 開頭先列了一次目錄：同名、底下沒有字的那些不是真的章
  return out.filter((g, i) => g.body.length || !out.slice(i + 1).some((x) => key(x.title).startsWith(key(g.title))));
}
const key = (s) => s.replace(/[\s\u3000:：、.．\-—]+/g, '').toLowerCase(), same = (a, b) => key(a) === key(b);
// 「CHAPTER I.」下一行緊接著才是名字
const BARE = new RegExp(`^(?:(?:chapter|part|book|act|canto|stave|volume)\\s+\\S+|第\\s*${NUM}\\s*\\S)$`, 'i');
const nextLine = (p, next) => (!p.gap && next && !next.sep && !next.title && next.gap && next.text.length <= 60 && !/[。，,.;；」”"]$/.test(next.text) && BARE.test(p.title.title) ? next : null);
// 沒有章名就按長度切：優先切在分隔線，其次空行、段落之間；一段就超長的從句子中間切
function cut(list, size) {
  const out = [[]];
  let n = 0;
  const flat = list.flatMap((p) => (p.text.length <= size * 1.5 ? [p] : sentences(p.text, size).map((text) => ({ text }))));
  flat.forEach((p, i) => {
    const prev = flat[i - 1], good = p.sep || prev?.sep ? 0.6 : prev?.gap && flat.some((x) => !x.gap) ? 0.85 : 1;
    if ((n >= size * good || (n > size * 0.4 && n + p.text.length > size * 1.4)) && out.at(-1).length) { out.push([]); n = 0; }
    if (p.sep && !out.at(-1).length) return;
    out.at(-1).push(p); n += p.text.length;
  });
  if (out.length > 1 && n < size * 0.25) { const last = out.pop(); out.at(-1).push(...last); }
  return out;
}
function sentences(text, size) {
  const out = [''];
  for (const s of text.match(/[^。！？!?.…]+(?:[。！？!?.…]+[」』”"’）)]*|$)|[。！？!?.…]+/g) || [text]) { if (out.at(-1).length + s.length > size && out.at(-1)) out.push(''); out[out.length - 1] += s; }
  return out.flatMap((s) => (s.length > size * 1.5 ? s.match(new RegExp(`[^]{1,${size}}`, 'g')) : [s]));
}

// ── 書名、作者：開頭幾行或檔名 ──
function bookInfo(paras, name) {
  const head = paras.slice(0, 20).map((p) => p.text), base = String(name).split(/[\\/]/).pop().replace(/\.(?:txt|text)$/i, '').trim(), find = (re, list = head) => { for (const l of list) { const m = re.exec(l); if (m) return m[1].trim(); } return ''; };
  const AUTHOR = /(?:^|[\s\u3000》】])(?:作者|著者|文|原作|author|by)\s*[:：]\s*([^\s\u3000，,（(【《].{0,30}?)\s*(?:$|[（(【])/i;
  const title = find(/^(?:書名|书名|title)\s*[:：]\s*(.{1,60})$/i) || find(/^《([^》]{1,60})》/) || find(/《([^》]{1,60})》/, [base]) || base.replace(/[\s_-]*(?:作者|by)\s*[:：]?.*$/i, '').trim();
  return { title, author: find(AUTHOR) || find(AUTHOR, [base]) };
}
