// 逐字稿的計算：現在唸到哪、排成段落、分章、找重點、回答問題。純函式，沒有畫面也沒有模型。
import { keywords, summarize, extractTasks, extractEvents, tokens, fold } from '../../text/index.mjs';

const r2 = (n) => Math.round(n * 100) / 100;
export const clock = (s) => {
  s = Math.max(0, Math.floor((+s || 0) + 0.001));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
};
export const spanText = (s) => {
  s = Math.round(+s || 0);
  const h = Math.floor(s / 3600),
    m = Math.round((s % 3600) / 60);
  return s < 60 ? `${s} 秒` : h ? `${h} 小時${m ? ` ${m} 分` : ''}` : `${m} 分鐘`;
};

/** 播到 t 秒時是第幾句（二分搜尋）。兩句之間的空白算前一句，-1 是還沒開始 */
export function lineAt(lines, t) {
  let a = 0,
    b = lines.length - 1,
    hit = -1;
  while (a <= b) {
    const m = (a + b) >> 1;
    if (lines[m].t <= t + 0.05) {
      hit = m;
      a = m + 1;
    } else b = m - 1;
  }
  return hit;
}
/** 任何來源的句子 → 逐字稿：照時間排、去掉空的、補上結束時間 */
export function tidy(items, seconds = 0) {
  const l = items
    .filter((x) => String(x.text || '').trim())
    .map((x) => ({ ...x, t: r2(Math.max(0, +x.t || 0)) }))
    .sort((a, b) => a.t - b.t);
  return l.map((x, i) => {
    const next = l[i + 1]?.t,
      end = x.end > x.t ? x.end : next > x.t ? next : seconds > x.t ? Math.min(seconds, x.t + 6) : x.t + 4,
      o = {
        t: x.t,
        end: r2(end),
        text: String(x.text)
          .replace(/[ \t]+/g, ' ')
          .trim()
      };
    if (x.tr) o.tr = x.tr;
    if (x.who) o.who = x.who;
    return o;
  });
}
/** 一句一句 → 一段一段，當文章讀：換人、停很久、或夠長了就換段 */
export function paragraphs(lines, { size = 180, gap = 2.5 } = {}) {
  const out = [];
  let cur = null;
  for (const [i, x] of lines.entries()) {
    const last = lines[i - 1],
      full = cur && cur.len >= size && /[。！？.!?」』]$/.test(last.text);
    if (!cur || (x.who || '') !== (cur.who || '') || x.t - last.end > gap || full || cur.len > size * 2) {
      cur = { t: x.t, who: x.who, from: i, items: [], len: 0 };
      out.push(cur);
    }
    cur.items.push(x);
    cur.len += x.text.length;
  }
  return out;
}
// 中文一個字算 1，英文字母算 0.35：一句大約多長
const width = (s) => [...s].reduce((n, c) => n + (/[\u2e80-\uffff]/.test(c) ? 1 : 0.35), 0);
const latin = (s) => /[A-Za-z0-9,.!?;:'")]$/.test(s);
// 字幕檔多半沒有標點。整份都沒有句號時，看停頓、語氣詞、下一行的開頭和長度猜一句到哪裡，不然摘要和重點會把整份當成一句
const ENDED = /[。！？.!?；;…」』]$/,
  GOING = /(?:[的和跟與及或在把被是會要對從到為以讓給向比因就也都]|因為|如果|所以|但是|可是|而且|然後|雖然|的話|\b(?:the|a|an|of|to|and|or|in|on|with|for|is|are|that|because|if))$/i,
  CLOSES = /(?:了|嗎|呢|吧|啊|喔|哦|啦|囉|耶|而已|對不對|是不是)$/,
  OPENS =
    /^(?:好|所以|但是|不過|可是|然後|接著|接下來|再來|另外|而且|那(?!個|些|裡|種|樣)|首先|其次|第[一二三四五六七八九十]|最後|總之|總結|例如|比如|比方|因為|如果|其實|同時|也就是說|換句話說|now\b|so\b|but\b|then\b|next\b|first\b|second\b|finally\b|because\b|however\b|also\b)/i;
const noStops = (lines) => lines.length > 3 && lines.filter((x) => ENDED.test(x.text.trim())).length < lines.length * 0.12;
const stopsAt = (last, next, size) =>
  size >= 60 || (!GOING.test(last.text.trim()) && (size >= 36 || (size >= 6 && next.t - last.end >= 1) || (size >= 10 && CLOSES.test(last.text.trim())) || (size >= 12 && OPENS.test(next.text.trim()))));
/** 接成一整段字，並記得每個字是第幾秒 → { text, at(字的位置) → 秒 } */
export function flow(lines) {
  let text = '',
    from = 0;
  const marks = [],
    guess = noStops(lines);
  for (const [i, x] of lines.entries()) {
    const s = x.text.replace(/\s*\n\s*/g, ' ');
    if (guess && i && !ENDED.test(text) && stopsAt(lines[i - 1], x, width(text.slice(from)))) {
      text = text.replace(/[，、,\s]+$/, '') + (latin(text) ? '.' : '。');
      from = text.length + 1;
    }
    if (text) text += /[。！？.!?；;]$/.test(text) ? '\n' : latin(text) ? ' ' : /[，、：]$/.test(text) ? '' : '，';
    marks.push([text.length, x.t]);
    text += s;
  }
  return {
    text,
    at: (p) => {
      let a = 0,
        b = marks.length - 1,
        hit = 0;
      while (a <= b) {
        const m = (a + b) >> 1;
        if (marks[m][0] <= p) {
          hit = m;
          a = m + 1;
        } else b = m - 1;
      }
      return marks[hit]?.[1] ?? 0;
    }
  };
}

// ---------- 給模型看的樣子 ----------
/** 「[12:30] 內容」一行一句，附時間；太長就分成幾份 */
export function forModel(lines, max = 14000) {
  const out = [];
  let cur = '',
    from = 0;
  for (const x of lines) {
    const l = `[${clock(x.t)}] ${x.who ? x.who + '：' : ''}${x.text.replace(/\n/g, ' ')}\n`;
    if (cur && cur.length + l.length > max) {
      out.push({ text: cur, from });
      cur = '';
    }
    if (!cur) from = x.t;
    cur += l;
  }
  if (cur) out.push({ text: cur, from });
  return out;
}
export const readClock = (v) => {
  if (typeof v === 'number') return v;
  const m = /^\[?(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)\]?$/.exec(String(v ?? '').trim());
  return m ? (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] : null;
};
/** 模型說的時間不一定準：貼到最近的一句，超出範圍的不要 */
export function snapTime(lines, v) {
  const t = readClock(v);
  if (t === null || !lines.length || t > lines.at(-1).end + 5) return null;
  const i = lineAt(lines, t);
  return lines[Math.max(0, i)].t;
}

// ---------- 分章（離線） ----------
const STOP = /^[\p{P}\p{S}\s\d]+$/u;
const bag = (lines) => {
  const m = new Map();
  for (const x of lines)
    for (const w of tokens(x.text)) {
      if (w.type === 'punct' || STOP.test(w.text) || (w.text.length < 2 && !/[\u4e00-\u9fff]/.test(w.text))) continue;
      const k = fold(w.text);
      m.set(k, (m.get(k) || 0) + (w.text.length > 1 ? 1 : 0.15));
    }
  return m;
};
const alike = (a, b) => {
  let dot = 0,
    x = 0,
    y = 0;
  for (const [k, v] of a) {
    x += v * v;
    if (b.has(k)) dot += v * b.get(k);
  }
  for (const v of b.values()) y += v * v;
  return x && y ? dot / Math.sqrt(x * y) : 0;
};
const TURN =
  /^(?:好[，,]?)?(?:接下來|接著|再來|下一個|下一步|然後我們|最後|第[一二三四五六七八九十]+[，,、個點部步]|首先|那麼|所以我們來看|總結|結論|now|next|finally|first|second|third|let's|moving on|in summary|to sum up)/i;
// 「接下來我們看光反應」→ 光反應：講的人自己說了這段要講什麼，比算出來的關鍵字準
const SAYS =
  /(?:接下來|接著|再來|下一個|下一步|然後|最後|首先|第[一二三四五六七八九十]+(?:點|部分|個|步)?|那麼|好)[，,\s]*(?:我們|就|要|來|再|是|就是)*(?:看|講|談|說|介紹|聊|進入|討論|做)(?:的是|一下|一看|看|到)?(?:關於)?([^，。,.!?！？\n]{2,16})/;
/** 話題換了、講到「接下來」、或停了一下的地方，就是新的一章 → [{ t, title }] */
export function autoChapters(lines, seconds = lines.at(-1)?.end || 0) {
  if (lines.length < 8 || seconds < 90) return [];
  const said = (x) => TURN.test(x.text) && SAYS.test(x.text),
    turns = lines.filter((x, i) => i && said(x)).length,
    want = Math.max(2, Math.min(14, Math.max(turns + 1, Math.round(seconds / (seconds < 600 ? 90 : seconds < 2400 ? 240 : 420))))),
    min = Math.max(25, seconds / (want * 2.4)),
    k = Math.max(3, Math.min(18, Math.round(lines.length / (want * 2)))),
    cuts = [];
  for (let i = 2; i < lines.length - 1; i++) {
    const a = bag(lines.slice(Math.max(0, i - k), i)),
      b = bag(lines.slice(i, i + k)),
      pause = lines[i].t - lines[i - 1].end;
    const sure = said(lines[i]); // 講的人自己說「接下來看…」，比算出來的準
    cuts.push({
      i,
      t: lines[i].t,
      sure,
      score:
        1 -
        alike(a, b) +
        Math.min(0.5, pause * 0.12) +
        (sure ? 1.2 : TURN.test(lines[i].text) ? 0.45 : 0) +
        (/[。.!?！？]$/.test(lines[i - 1].text) ? 0.08 : 0)
    });
  }
  const pick = [{ i: 0, t: lines[0].t }],
    apart = (a, b) => (a.sure || b.sure ? Math.min(min, 10) : min);
  for (const c of cuts.sort((a, b) => b.score - a.score)) {
    if (pick.length >= want) break;
    if (!c.sure && (c.t < min * 0.7 || seconds - c.t < min * 0.5)) continue;
    if (pick.every((p) => Math.abs(p.t - c.t) >= apart(p, c))) pick.push(c);
  }
  pick.sort((a, b) => a.i - b.i);
  const all = flow(lines).text,
    used = new Set();
  return pick.map((p, n) => {
    const part = lines.slice(p.i, pick[n + 1]?.i ?? lines.length);
    return { t: n ? p.t : 0, title: titleOf(part, all, used) };
  });
}
function titleOf(part, all, used) {
  const said = SAYS.exec(part[0].text)?.[1]
    ?.replace(/(?:的部分|這個|了|吧|喔|啦)$/g, '')
    .trim();
  if (said && !used.has(said)) {
    used.add(said);
    return said;
  }
  const text = flow(part).text,
    l = keywords(text, { top: 6 })
      .map((x) => x.word)
      .filter((w) => w.length > 1 && !used.has(w));
  if (l.length) {
    used.add(l[0]);
    const lead = l[0],
      second = l.find((w) => w !== lead && !lead.includes(w) && !w.includes(lead));
    if (second && second.length + lead.length < 14) used.add(second);
    return second && second.length + lead.length < 14 ? `${lead}、${second}` : lead;
  }
  const s = part[0].text.replace(/^(?:好|那麼|接下來|然後)[，,\s]*/, '').split(/[，。,.!?！？\n]/)[0];
  return [...s].slice(0, 16).join('');
}

// ---------- 重點、待辦、日程（離線） ----------
export function autoDigest(lines) {
  const f = flow(lines),
    long = f.text.length,
    s = summarize(f.text, { mode: long > 400 ? 'detail' : 'short' }),
    p = summarize(f.text, { mode: 'points', max: long > 4000 ? 10 : long > 1200 ? 7 : 5 });
  return { summary: s.text, points: p.points.map((text, i) => ({ t: f.at(p.sourceSpans[i][0]), text: text.trim() })), by: 'rules' };
}
const SPEAKER = /^(?:講|談|聊|介紹|說明|說一下|看一下|來看|分享|跟大家|告訴)/; // 「今天要講光合作用」是講者在說自己，不是你的待辦
export async function findPlans(lines, ctx) {
  const f = flow(lines),
    tasks = extractTasks(f.text, ctx)
      .filter((x) => !SPEAKER.test(x.title))
      .map((x) => ({ ...x, t: f.at(x.span[0]) })),
    events = (await extractEvents(f.text, ctx)).map((x) => ({ ...x, t: f.at(x.span[0]) }));
  return { tasks, events, by: 'rules' };
}

// ---------- 問答與搜尋 ----------
const ASK =
  /(?:請問|為什麼|怎麼|如何|什麼|哪些|哪個|哪裡|多少|是不是|有沒有|嗎|呢|吧|的|是|了|在|會|要|有|和|跟|與|對|於|這|那|我|你|他|說|講|提到|影片|老師|講者|\?|？)/g;
/** 沒有模型時的回答：找最相關的幾段原文，不自己編 → [{ t, text, score }] */
export function answerFrom(lines, q, top = 3) {
  const words = [
    ...new Set(
      tokens(q.replace(ASK, ' '))
        .filter((w) => w.type !== 'punct')
        .map((w) => fold(w.text))
        .filter((w) => w.trim() && (w.length > 1 || /[\u4e00-\u9fff]/.test(w)))
    )
  ];
  if (!words.length) return [];
  const texts = lines.map((x) => fold(x.text)),
    weigh = words.map((w) => {
      const n = texts.filter((t) => t.includes(w)).length;
      return n ? (w.length > 1 ? 1 : 0.35) * Math.log(1 + lines.length / n) : 0;
    }),
    spots = [];
  // 一句到四句的小窗，涵蓋到越多問題裡的詞越好；同樣好就選短的
  for (let i = 0; i < lines.length; i++) {
    const has = new Set();
    let score = 0;
    for (let n = 0; n < 4 && i + n < lines.length; n++) {
      words.forEach((w, k) => {
        if (!has.has(k) && texts[i + n].includes(w)) {
          has.add(k);
          score += weigh[k];
        }
      });
      if (!n && !has.size) break;
      spots.push({ i, n: n + 1, score: score * (1 - n * 0.09) });
    }
  }
  const best = Math.max(0, ...spots.map((x) => x.score)),
    out = [];
  for (const s of spots.sort((a, b) => b.score - a.score || a.n - b.n)) {
    if (out.length >= top || s.score < Math.max(0.6, best * 0.45)) break;
    if (out.every((o) => s.i + s.n <= o.i || s.i >= o.i + o.n)) out.push(s);
  }
  return out
    .sort((a, b) => a.i - b.i)
    .map((o) => {
      const l = lines.slice(o.i, o.i + o.n);
      return { t: l[0].t, text: l.map((x) => x.text.replace(/\n/g, ' ')).join(latin(l[0].text) ? ' ' : ''), score: r2(o.score) };
    });
}
/** 在一份影音裡找字 → [{ t, text, where }]。逐字稿、章節、筆記、畫面上的字、譯文都找 */
export function findIn(o, q, { limit = 50 } = {}) {
  const w = fold(q).split(/\s+/).filter(Boolean),
    out = [];
  if (!w.length) return out;
  const hit = (s) => {
      const t = fold(s || '');
      return w.every((x) => t.includes(x));
    },
    add = (t, text, where) => {
      if (out.length < limit && !out.some((x) => x.t === t && x.text === text)) out.push({ t, text, where });
    };
  for (const c of o.chapters || []) if (hit(c.title)) add(c.t, c.title, '章節');
  for (const m of o.marks || []) if (hit(m.text)) add(m.t, m.text, '筆記');
  const l = o.transcript || [];
  l.forEach((x, i) => {
    if (hit(x.text)) add(x.t, x.text, '逐字稿');
    else if (hit(x.tr)) add(x.t, x.tr, '譯文');
    else if (w.length > 1 && l[i + 1] && !hit(l[i + 1].text) && hit(x.text + ' ' + l[i + 1].text)) add(x.t, x.text + ' ' + l[i + 1].text, '逐字稿');
  });
  for (const s of o.screen || []) if (hit(s.text) || hit(s.look)) add(s.t, s.text || s.look, '畫面');
  if (!l.length) for (const s of o.subtitles || []) for (const x of s.items || []) if (hit(x.text) || hit(x.tr)) add(x.t, x.text, '字幕');
  return out.sort((a, b) => a.t - b.t);
}
/** 把找到的字標出來 → [[文字, 是不是找到的]] */
export function marked(text, q, around = 0) {
  const s = String(text || '').replace(/\n/g, ' '),
    f = fold(s),
    w = fold(q || '')
      .split(/\s+/)
      .filter(Boolean);
  if (!w.length || f.length !== s.length) return [[s, false]];
  const on = new Uint8Array(s.length);
  for (const x of w) for (let i = f.indexOf(x); i >= 0; i = f.indexOf(x, i + x.length)) on.fill(1, i, i + x.length);
  let from = 0;
  if (around) {
    const first = on.indexOf(1);
    if (first > around) from = first - around;
  }
  const out = from ? [['…', false]] : [];
  for (let i = from; i < s.length;) {
    let k = i;
    while (k < s.length && on[k] === on[i]) k++;
    out.push([s.slice(i, k), !!on[i]]);
    i = k;
  }
  return out;
}

/** 說話速度與長度：先說大約要多久、分幾份 */
export const partsFor = (seconds, minutes = 10) => Math.max(1, Math.ceil(seconds / (minutes * 60)));
