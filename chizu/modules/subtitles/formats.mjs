// 字幕檔：讀 SRT、VTT、ASS／SSA、LRC、SBV、TTML、純文字；寫 SRT、VTT、ASS、LRC、TXT。純函式。
//   parseSubs(文字, { name }) → { format, items:[{ t, end, text, tr?, who? }], timed, bilingual }
//   timed:false 表示檔案裡沒有時間（一般的文字稿），items 的 t 是 null，用 spread() 照字數估
//   toSRT(items, { show:'both'|'text'|'tr', first:'text'|'tr' })、toVTT、toASS(items, { style, w, h })、toLRC、toTXT
const p2 = (n) => String(n).padStart(2, '0');
const parts = (s) => {
  const ms = Math.max(0, Math.round(s * 1000));
  return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60, ms % 1000];
};
export const srtTime = (s) => {
  const [h, m, x, ms] = parts(s);
  return `${p2(h)}:${p2(m)}:${p2(x)},${String(ms).padStart(3, '0')}`;
};
export const vttTime = (s) => srtTime(s).replace(',', '.');
export const assTime = (s) => {
  const [h, m, x, ms] = parts(Math.round(s * 100) / 100);
  return `${h}:${p2(m)}:${p2(x)}.${p2(Math.floor(ms / 10))}`;
};
/** 1:02.5 這種給人看也給人改的時間 */
export const cueTime = (s, digits = 2) => {
  const v = Math.max(0, Number((+s).toFixed(digits))),
    h = Math.floor(v / 3600),
    m = Math.floor(v / 60) % 60,
    x = (v % 60).toFixed(digits).padStart(digits ? digits + 3 : 2, '0');
  return h ? `${h}:${p2(m)}:${x}` : `${m}:${x}`;
};
/** 「1:02.5」「00:01:02,500」「62.5」→ 秒；看不懂回 null */
export function readTime(v) {
  const s = String(v ?? '')
      .trim()
      .replace(',', '.')
      .replace(/：/g, ':'),
    m = /^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(s);
  if (!m) return null;
  return [m[1], m[2], m[3]]
    .filter((x) => x !== undefined)
    .map(Number)
    .reduce((a, b) => a * 60 + b, 0);
}
const r3 = (n) => Math.round(n * 1000) / 1000;

const unEsc = (s) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&(?:lrm|rlm);/g, '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');
const clean = (s) =>
  unEsc(
    s
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?[a-z0-9][^<>\n]*>/gi, '')
      .replace(/\{\\[^}]*\}/g, '')
  )
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');

const STAMP = '(?:\\d{1,3}:)?\\d{1,2}:\\d{2}(?:[.,]\\d{1,6})?',
  ARROW = new RegExp(`^\\s*(${STAMP})\\s*-{1,2}>\\s*(${STAMP})(.*)$`);
function readArrows(lines, vtt) {
  const out = [];
  let cur = null,
    skip = false;
  const push = () => {
    if (!cur) return;
    const who = /^<v(?:\.[^ >]*)?\s+([^>]+)>/i.exec(cur.lines.join('\n'))?.[1];
    const text = clean(cur.lines.join('\n'));
    if (text) out.push({ t: cur.t, end: cur.end, text, ...(who && { who: who.trim() }) });
    cur = null;
  };
  for (const [i, l] of lines.entries()) {
    const m = ARROW.exec(l);
    if (m) {
      push();
      skip = false;
      cur = { t: r3(readTime(m[1])), end: r3(readTime(m[2])), lines: [] };
      continue;
    }
    if (vtt && /^(NOTE|STYLE|REGION)\b/.test(l)) {
      push();
      skip = true;
      continue;
    }
    if (!l.trim()) {
      skip = false;
      if (cur?.lines.length) push();
      continue;
    }
    if (skip || !cur) continue;
    if (/^\d+$/.test(l.trim()) && ARROW.test(lines[i + 1] || '')) {
      push();
      continue;
    }
    cur.lines.push(l); // 有些檔案條目之間沒有空行，下一條的編號不能當成內容
  }
  push();
  return out;
}
function readAss(lines) {
  let cols = null,
    on = false;
  const out = [];
  for (const l of lines) {
    if (/^\s*\[/.test(l)) {
      on = /^\s*\[events\]/i.test(l);
      continue;
    }
    if (!on) continue;
    const m = /^\s*(Format|Dialogue)\s*:\s*(.*)$/i.exec(l);
    if (!m) continue;
    if (/format/i.test(m[1])) {
      cols = m[2].split(',').map((x) => x.trim().toLowerCase());
      continue;
    }
    const c = cols || ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'],
      v = m[2].split(','),
      at = (k) => (v[c.indexOf(k)] || '').trim(),
      raw = v.slice(c.indexOf('text')).join(',');
    if (/\{[^}]*\\p[1-9]/.test(raw)) continue; // \p 是用文字指令畫圖，不是字幕
    const t = readTime(at('start')),
      end = readTime(at('end')),
      text = clean(
        raw
          .replace(/\{[^}]*\}/g, '')
          .replace(/\\N/gi, '\n')
          .replace(/\\h/g, ' ')
      );
    if (t !== null && end !== null && text) out.push({ t: r3(t), end: r3(end), text, ...(at('name') && { who: at('name') }) });
  }
  return out;
}
function readLrc(lines) {
  let offset = 0;
  const out = [];
  for (const l of lines) {
    const o = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i.exec(l);
    if (o) {
      offset = -o[1] / 1000;
      continue;
    }
    const stamps = [],
      rest = l
        .replace(/\[(\d{1,3}:\d{2}(?:[.:]\d{1,3})?)\]/g, (_, s) => {
          stamps.push(readTime(s.replace(/^(\d+:\d+):(\d+)$/, '$1.$2')));
          return '';
        })
        .replace(/<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g, '');
    for (const t of stamps) out.push({ t: Math.max(0, r3(t + offset)), text: rest.trim() });
  }
  out.sort((a, b) => a.t - b.t);
  return out
    .map((x, i) => ({ ...x, end: out[i + 1] ? out[i + 1].t : r3(x.t + 4) }))
    .filter((x) => x.text)
    .map((x) => ({ t: x.t, end: x.end, text: x.text }));
}
const readSbv = (text) =>
  [...text.matchAll(/^(\d+:\d{2}:\d{2}\.\d{1,3}),(\d+:\d{2}:\d{2}\.\d{1,3})\n([\s\S]*?)(?=\n\s*\n|$(?![\s\S]))/gm)]
    .map((m) => ({ t: r3(readTime(m[1])), end: r3(readTime(m[2])), text: clean(m[3]) }))
    .filter((x) => x.text);
function readTtml(text) {
  const at = (v) =>
    v
      ? /^[\d.]+s$/.test(v)
        ? parseFloat(v)
        : readTime(v.replace(/:(\d{2})$/, (m, f, i, s) => (s.split(':').length === 4 ? '.' + Math.round((f / 30) * 1000) : m)))
      : null;
  return [...text.matchAll(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi)]
    .map((m) => {
      const g = (k) => at(new RegExp(`\\b${k}="([^"]+)"`).exec(m[1])?.[1]),
        t = g('begin'),
        end = g('end') ?? (g('dur') !== null ? t + g('dur') : null);
      return { t, end, text: clean(m[2]) };
    })
    .filter((x) => x.t !== null && x.text)
    .map((x, i, l) => ({ ...x, t: r3(x.t), end: r3(x.end ?? l[i + 1]?.t ?? x.t + 3) }));
}
// 純文字：「0:12 內容」「[00:12] 內容」，或影片網站複製下來那種一行時間一行字
function readText(lines) {
  const head = /^\s*[[(（【]?((?:\d{1,2}:)?\d{1,3}:\d{2}(?:[.,]\d{1,3})?)[\])）】]?\s*[-–—:：]?\s*(.*)$/,
    out = [];
  let stamps = 0,
    open = null;
  const full = lines.map((l) => l.trim()).filter(Boolean);
  for (const l of full) {
    const m = head.exec(l);
    if (m) {
      stamps++;
      open = { t: readTime(m[1]), text: m[2].trim() };
      out.push(open);
    } else if (open && !open.text) open.text = l;
    else {
      if (open && stamps) {
        open.text += '\n' + l;
      } else out.push({ t: null, text: l });
    }
  }
  const timed = stamps >= 2 && stamps >= full.length * 0.3,
    list = out.filter((x) => x.text);
  if (!timed) return { timed: false, items: full.map((text) => ({ t: null, end: null, text })) };
  const good = list.filter((x) => x.t !== null).sort((a, b) => a.t - b.t);
  return {
    timed: true,
    items: good.map((x, i) => {
      const who = /^([^\s:：]{1,12})[:：]\s*(?=\S)/.exec(x.text);
      return {
        t: x.t,
        end: good[i + 1]?.t > x.t ? good[i + 1].t : x.t + Math.max(2, x.text.length * 0.25),
        text: x.text,
        ...(who && !/^https?$/.test(who[1]) && { who: who[1], text: x.text.slice(who[0].length) })
      };
    })
  };
}

const HAN = /[\u3400-\u9fff]/g,
  LATIN = /[A-Za-z\u00c0-\u024f\u0400-\u04ff]/g,
  KANA = /[\u3040-\u30ff\uac00-\ud7af]/g;
const script = (s) => {
  const h = (s.match(HAN) || []).length,
    k = (s.match(KANA) || []).length,
    l = (s.match(LATIN) || []).length / 3;
  return k > 1 && k >= h * 0.25 ? 'k' : h > l ? 'h' : l ? 'l' : '';
};
/** 雙語字幕常常是上下兩行不同文字：大部分都這樣就拆成原文與譯文 */
export function splitBilingual(items) {
  let two = 0;
  const cut = items.map((x) => {
    const l = x.text.split('\n');
    if (l.length < 2) return null;
    for (let i = 1; i < l.length; i++) {
      const a = l.slice(0, i).join('\n'),
        b = l.slice(i).join('\n'),
        sa = script(a),
        sb = script(b);
      if (sa && sb && sa !== sb) {
        two++;
        return [a, b];
      }
    }
    return null;
  });
  if (items.length < 2 || two < items.length * 0.6) return { bilingual: false, items };
  return { bilingual: true, items: items.map((x, i) => (cut[i] ? { ...x, text: cut[i][0], tr: cut[i][1] } : x)) };
}

/** 讀字幕檔。看不懂格式也會當成純文字，不會丟錯 */
export function parseSubs(input, { name = '', bilingual = true } = {}) {
  const text = String(input ?? '')
      .replace(/^\ufeff/, '')
      .replace(/\r\n?/g, '\n'),
    lines = text.split('\n'),
    done = (format, items, timed = true) => {
      items = items.map((x) => (x.t !== null && !(x.end > x.t) ? { ...x, end: r3(x.t + 1) } : x));
      const two = bilingual && timed ? splitBilingual(items) : { bilingual: false, items };
      return { format, timed, ...two };
    };
  if (/^WEBVTT/.test(text)) return done('vtt', readArrows(lines, true));
  if (/^\s*\[(script info|v4\+? styles|events)\]/im.test(text)) return done('ass', readAss(lines));
  if (/<tt[\s>]/i.test(text.slice(0, 2000))) return done('ttml', readTtml(text));
  if (lines.some((l) => ARROW.test(l))) return done('srt', readArrows(lines, false));
  if (/^\d+:\d{2}:\d{2}\.\d{1,3},\d+:\d{2}:\d{2}\.\d{1,3}$/m.test(text)) return done('sbv', readSbv(text));
  if (/\.lrc$/i.test(name) || lines.filter((l) => /^\s*(?:\[\d{1,3}:\d{2}[.:]\d{1,3}\])+/.test(l)).length > lines.length * 0.4) {
    const l = readLrc(lines);
    if (l.length) return done('lrc', l);
  }
  const plain = readText(lines);
  return done('txt', plain.items, plain.timed);
}
/** 檔案 → 文字。字幕檔常常是 Big5 或簡體編碼，直接當 UTF-8 會變亂碼 */
export async function readSubFile(file) {
  const b = new Uint8Array(await file.arrayBuffer()),
    as = (enc, fatal) => {
      try {
        return new TextDecoder(enc, { fatal }).decode(b);
      } catch {
        return null;
      }
    };
  if (b[0] === 0xff && b[1] === 0xfe) return as('utf-16le');
  if (b[0] === 0xfe && b[1] === 0xff) return as('utf-16be');
  const u = as('utf-8', true);
  if (u !== null) return u;
  const odd = (s) =>
    s === null ? 1e9 : (s.match(/[\ufffd\ue000-\uf8ff]/g) || []).length * 5 - (s.match(/[的是不我一有了人在你他們這那們会说]/g) || []).length;
  const big = as('big5'),
    gb = as('gb18030');
  return odd(big) <= odd(gb) ? big : gb;
}

/** 沒有時間的文字稿：照字數把時間平均分給每一句 */
export function spread(items, seconds, from = 0) {
  const len = items.map((x) => Math.max(2, [...x.text].length)),
    sum = len.reduce((a, b) => a + b, 0) || 1,
    all = Math.max(1, seconds - from);
  let at = from;
  return items.map((x, i) => {
    const t = at;
    at += (all * len[i]) / sum;
    return { ...x, t: r3(t), end: r3(at) };
  });
}

// ---------- 寫 ----------
/** 這一條要寫哪幾行：原文、譯文、兩個都要（誰在上面） */
export function linesOf(x, { show = 'both', first = 'text' } = {}) {
  const a = (x.text || '').trim(),
    b = (x.tr || '').trim();
  if (show === 'text' || !b) return show === 'tr' && !b ? [] : [a].filter(Boolean);
  if (show === 'tr') return [b];
  return (first === 'tr' ? [b, a] : [a, b]).filter(Boolean);
}
const rows = (items, o) =>
  items
    .filter((x) => x.t !== null)
    .slice()
    .sort((a, b) => a.t - b.t)
    .map((x) => ({ ...x, body: linesOf(x, o).join('\n') }))
    .filter((x) => x.body);
export const toSRT = (items, o) =>
  rows(items, o)
    .map((x, i) => `${i + 1}\n${srtTime(x.t)} --> ${srtTime(x.end)}\n${x.body.replace(/\n{2,}/g, '\n')}\n`)
    .join('\n');
export const toVTT = (items, o) =>
  'WEBVTT\n\n' +
  rows(items, o)
    .map(
      (x) =>
        `${vttTime(x.t)} --> ${vttTime(x.end)}\n${x.who ? `<v ${x.who.replace(/[<>]/g, '')}>` : ''}${x.body.replace(/&/g, '&amp;').replace(/</g, '&lt;')}\n`
    )
    .join('\n');
export const toLRC = (items, o) =>
  rows(items, o)
    .map((x) => {
      const m = Math.floor(x.t / 60);
      return `[${p2(m)}:${(x.t - m * 60).toFixed(2).padStart(5, '0')}]${x.body.replace(/\n/g, ' ')}`;
    })
    .join('\n') + '\n';
export const toTXT = (items, { times = false, ...o } = {}) =>
  items
    .map((x) => {
      const l = linesOf(x, o).join('\n');
      return l && (times && x.t !== null ? `${cueTime(x.t, 0)} ${x.who ? x.who + '：' : ''}${l}` : `${x.who ? x.who + '：' : ''}${l}`);
    })
    .filter(Boolean)
    .join('\n') + '\n';

const assColor = (hex, alpha = 1) => {
  const h = /^#?([0-9a-f]{6})/i.exec(hex || '')?.[1] || 'ffffff';
  return `&H${Math.round((1 - alpha) * 255)
    .toString(16)
    .padStart(2, '0')}${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toUpperCase();
};
export const ASS_FONTS = { sans: 'Noto Sans TC', round: 'jf-openhuninn-2.0', serif: 'Noto Serif TC', kai: 'DFKai-SB' };
/** ASS 連樣式一起帶走：放進影音軟體就是現在看到的樣子。譯文用另一個樣式，才能分開改 */
export function toASS(items, { style = {}, w = 1920, h = 1080, title = '字幕', ...o } = {}) {
  const s = {
      font: 'sans',
      size: 5.4,
      color: '#FFFFFF',
      edge: '#000000',
      outline: 2,
      back: 'none',
      place: 'bottom',
      margin: 5,
      trSize: 0.8,
      trColor: '#FFFFFF',
      bold: true,
      first: 'text',
      ...style
    },
    px = (v) => Math.round((v * h) / 100),
    align = { bottom: 2, middle: 5, top: 8 }[s.place] || 2,
    boxed = s.back !== 'none',
    edge = Math.round(((s.outline * h) / 1080) * 1.6 * 10) / 10;
  const row = (name, size, color) =>
      `Style: ${name},${ASS_FONTS[s.font] || s.font},${size},${assColor(color)},${assColor(color)},${assColor(boxed ? s.backColor || '#000000' : s.edge, boxed ? (s.backAlpha ?? 0.6) : 1)},${assColor('#000000', 0.5)},${s.bold ? -1 : 0},0,0,0,100,100,0,0,${boxed ? 3 : 1},${boxed ? Math.round(size * 0.18) : edge},0,${align},${Math.round(w * 0.05)},${Math.round(w * 0.05)},${px(s.margin)},1`,
    one = (t) => t.replace(/[{}]/g, '').replace(/\n/g, '\\N');
  const body = rows(items, { ...o, first: s.first }).map((x) => {
    const l =
      o.show === 'text' || !x.tr
        ? o.show === 'tr' && !x.tr
          ? []
          : [[0, x.text]]
        : o.show === 'tr'
          ? [[1, x.tr]]
          : s.first === 'tr'
            ? [
                [1, x.tr],
                [0, x.text]
              ]
            : [
                [0, x.text],
                [1, x.tr]
              ];
    return `Dialogue: 0,${assTime(x.t)},${assTime(x.end)},原文,${(x.who || '').replace(/,/g, '，')},0,0,0,,${l
      .map(([k, t]) => (k ? '{\\r譯文}' : '') + one(t.trim()))
      .join('\\N{\\r原文}')
      .replace('{\\r原文}{\\r譯文}', '{\\r譯文}')}`;
  });
  return [
    '[Script Info]',
    `Title: ${title.replace(/\n/g, ' ')}`,
    'ScriptType: v4.00+',
    `PlayResX: ${w}`,
    `PlayResY: ${h}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    row('原文', px(s.size), s.color),
    row('譯文', px(s.size * s.trSize), s.trColor),
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...body,
    ''
  ].join('\n');
}
