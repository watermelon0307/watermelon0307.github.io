// 名片的自訂樣式：把使用者寫的 CSS 讀成一份「只有數值」的清單，再一個屬性一個屬性放到名片上。
//
//   parseCSS(字) → { rules:[{ s:'name', fs:24, fg:'#…' }], bad:[{ n 第幾行, text, why }] }
//   toText(rules) → 重新排好的 CSS（編輯時用；伺服器不存原始的字，只存清單）
//   applyCSS(名片節點, rules, 上一次的回傳) → 這一次改了哪些（下次還原用）
//
// 一定要成立的事：
//   · 使用者的字永遠不會進 <style>，也不會原樣進 style 屬性；放上去的字串全部由這裡用數值、列舉、#色碼重新組出來。
//   · 只能選到名片的零件（SEL），選不到名片以外的東西；沒有 url、定位、顯示與否、動畫、變數、@ 規則。
//   · 每個數值有上下限，跟伺服器 warmth_link__pc_css 同一張表：改這裡要一起改 20270503。
export const SEL = {
  card: ['整張名片', null], cover: ['封面', '.pc-cover'], name: ['名字', '[data-k="name"]'], roman: ['羅馬字', '[data-k="roman"]'], at: ['帳號', '[data-k="at"]'], line: ['一句話', '[data-k="line"]'],
  bio: ['關於我', '[data-k="about"]'], tag: ['標籤', '.pc-tag'], avatar: ['頭像', '.pc-face'], title: ['小標題', '.pc-b > h3'], block: ['段落', '.pc-b'], facts: ['基本資料', '.pc-facts'], quote: ['語錄', '.pc-quote'],
  works: ['作品', '.pc-rows'], bars: ['興趣屬性', '.pc-bars'], likes: ['喜歡', '.pc-like'], links: ['連結', '.pc-links'], note: ['說明', '.pc-note'], text: ['自由文字', '.fr-text']
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = (v) => Math.round(v * 100) / 100;
const NAMED = { white: '#ffffff', black: '#000000', transparent: '#00000000', red: '#ff0000', gray: '#808080', grey: '#808080', silver: '#c0c0c0', pink: '#ffc0cb', navy: '#000080', gold: '#ffd700', ivory: '#fffff0', beige: '#f5f5dc', lavender: '#e6e6fa', skyblue: '#87ceeb', orange: '#ffa500', yellow: '#ffff00', green: '#008000', blue: '#0000ff', purple: '#800080', brown: '#a52a2a' };
const HEX = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/;
/** 顏色 → #rrggbb 或 #rrggbbaa；看不懂回 '' */
export function color(t) {
  const x = String(t).trim().toLowerCase(); if (NAMED[x]) return NAMED[x]; if (HEX.test(x)) return x;
  if (/^#[0-9a-f]{3,4}$/.test(x)) return '#' + [...x.slice(1)].map((c) => c + c).join('');
  const m = /^rgba?\(\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*[, ]\s*(\d{1,3})\s*(?:[,/]\s*(\d*\.?\d+)(%?)\s*)?\)$/.exec(x); if (!m) return '';
  const two = (n) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0'), a = m[4] == null ? 1 : clamp(m[5] ? m[4] / 100 : +m[4], 0, 1);
  return '#' + two(+m[1]) + two(+m[2]) + two(+m[3]) + (a < 1 ? two(a * 255) : '');
}
const px = (t) => { const m = /^(-?\d*\.?\d+)(px)?$/.exec(t.trim()); return m && (m[2] || +m[1] === 0) ? +m[1] : NaN; };
const words = (t) => t.match(/[a-z-]+\([^()]*\)|[^\s]+/gi) || [];
const commas = (t) => { const out = []; let d = 0, s = ''; for (const c of t) { if (c === '(') d++; if (c === ')') d--; if (c === ',' && !d) { out.push(s); s = ''; } else s += c; } out.push(s); return out.map((x) => x.trim()); };
const no = (why) => { throw new Error(why); };
const num = (n, a, b, unit) => (Number.isFinite(n) && n >= a && n <= b ? r2(n) : no('要寫 ' + a + '–' + b + unit));
const need = (t) => color(t) || no('看不懂這個顏色');
const pick = (t, list) => (list.includes(t) ? t : no('可用：' + list.join('、')));
function shadow(t) { if (t === 'none') return null; if (commas(t).length > 1) no('陰影只能放一層'); const w = words(t), c = w.map(color).find(Boolean), n = w.filter((x) => !color(x)).map(px); if (/inset/.test(t) || n.length < 2 || n.length > 4 || n.some((x) => !Number.isFinite(x))) no('寫法：0 4px 12px #00000033'); return { x: num(n[0], -20, 20), y: num(n[1], -20, 20), b: num(n[2] || 0, 0, 40), c: c || '#00000040' }; }
function gradient(t) {
  const m = /^linear-gradient\((.*)\)$/s.exec(t); if (!m) return null; const l = commas(m[1]); let a = 180; const d = /^(-?\d*\.?\d+)deg$/.exec(l[0]), to = { 'to right': 90, 'to left': 270, 'to top': 0, 'to bottom': 180 }[l[0]];
  if (d || to != null) { a = d ? ((+d[1] % 360) + 360) % 360 : to; l.shift(); } if (l.length < 2 || l.length > 4) no('漸層要 2–4 個顏色'); return { a: Math.round(a), c: l.map((x) => need(x.replace(/\s+\d+%$/, ''))) };
}
const back = (v) => { if (/gradient/.test(v)) { const g = gradient(v); return g ? { gr: g } : no('只支援 linear-gradient'); } return { bg: need(v) }; };
const PROPS = {
  'font-size': (v) => ({ fs: num(px(v), 10, 72, 'px') }), 'font-weight': (v) => ({ fw: { normal: 400, bold: 700 }[v] || (/^[1-9]00$/.test(v) ? clamp(+v, 300, 900) : no('要寫 300–900')) }),
  'letter-spacing': (v) => { const m = /^(-?\d*\.?\d+)em$/.exec(v); return m ? { le: num(+m[1], -.1, 1, 'em') } : { ls: num(v === 'normal' ? 0 : px(v), -2, 20, 'px') }; },
  'line-height': (v) => ({ lh: num(/^\d*\.?\d+$/.test(v) ? +v : NaN, .8, 3, '（不用單位）') }), color: (v) => ({ fg: need(v) }), background: back, 'background-color': (v) => ({ bg: need(v) }), 'background-image': back,
  border: (v) => { if (v === 'none' || v === '0') return { bo: { w: 0, s: 'solid', c: '#00000000' } }; const w = words(v), n = w.map(px).find(Number.isFinite), s = w.find((x) => /^[a-z]+$/.test(x) && !color(x)), c = w.map(color).find(Boolean); return { bo: { w: num(n, 0, 8, 'px'), s: pick(s || 'solid', ['solid', 'dashed', 'dotted', 'double']), c: c || no('要有顏色') } }; },
  'border-radius': (v) => ({ br: v === '50%' ? 999 : num(px(v), 0, 999, 'px') }), padding: (v) => ({ pd: num(px(v), 0, 24, 'px') }),
  'box-shadow': (v) => { const s = shadow(v); return s ? { sh: s } : {}; }, 'text-shadow': (v) => { const s = shadow(v); return s ? { ts: s } : {}; },
  opacity: (v) => ({ op: num(/^\d*\.?\d+$/.test(v) ? +v : NaN, .1, 1, '') }), rotate: (v) => ({ ro: num(+(/^(-?\d*\.?\d+)deg$/.exec(v) || [])[1], -45, 45, 'deg') }),
  transform: (v) => { const m = /^rotate\((-?\d*\.?\d+)deg\)$/.exec(v); return m ? { ro: num(+m[1], -45, 45, 'deg') } : no('只支援 rotate()'); },
  'text-align': (v) => ({ ta: pick(v, ['left', 'center', 'right', 'justify']) }), 'font-style': (v) => ({ it: pick(v, ['normal', 'italic']) }), 'text-decoration': (v) => ({ td: pick(v, ['none', 'underline', 'line-through']) }),
  'font-family': (v) => ({ ff: pick(v, ['serif', 'sans-serif', 'monospace', 'cursive']) })
};
export const PROP_NAMES = Object.keys(PROPS);
export const MAX_RULES = 40, MAX_TEXT = 6000;

export function parseCSS(source) {
  // 註解換成同樣行數的空白，行號才對得上
  const text = String(source || '').slice(0, MAX_TEXT).replace(/\/\*[\s\S]*?(\*\/|$)/g, (m) => m.replace(/[^\n]/g, ' ')), bad = [], rules = new Map(); let i = 0;
  const lineAt = (p) => { let n = 1; for (let k = 0; k < p; k++) if (text[k] === '\n') n++; return n; }, miss = (p, t, why) => bad.push({ n: lineAt(p), text: t.trim().replace(/\s+/g, ' ').slice(0, 80), why });
  const skipTo = (from) => { let d = 0; for (let k = from; k < text.length; k++) { if (text[k] === '{') d++; if (text[k] === '}' && --d <= 0) return k + 1; } return text.length; };
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i])) i++; if (i >= text.length) break;
    const open = text.indexOf('{', i), semi = text.indexOf(';', i);
    if (text[i] === '@') { const end = open >= 0 && (semi < 0 || open < semi) ? skipTo(open) : semi >= 0 ? semi + 1 : text.length; miss(i, text.slice(i, Math.min(end, i + 60)), '不支援 @ 規則'); i = end; continue; }
    if (text[i] === '}') { miss(i, '}', '多了一個 }'); i++; continue; }
    if (open < 0) { miss(i, text.slice(i), '少了 {'); break; }
    const heads = text.slice(i, open).split(',').map((x) => x.trim()), good = [], at = i, close = text.indexOf('}', open), end = close < 0 ? text.length : close;
    for (const x of heads) { const k = /^\.([a-z]+)$/.exec(x)?.[1]; if (k && Object.hasOwn(SEL, k)) good.push(k); else miss(at, x, '沒有這個零件'); }
    if (close < 0) miss(open, text.slice(at, open + 1), '少了 }');
    let p = open + 1;
    for (const raw of text.slice(open + 1, end).split(';')) {
      const from = p + (raw.length - raw.trimStart().length), t = raw.trim(); p += raw.length + 1; if (!t) continue;
      const c = t.indexOf(':'), k = t.slice(0, c).trim().toLowerCase(), v = t.slice(c + 1).trim().toLowerCase().replace(/\s*!important$/, '').replace(/\s+/g, ' ');
      if (c < 1) { miss(from, t, '少了冒號'); continue; }
      if (k.startsWith('--') || /var\(|env\(|attr\(/.test(v)) { miss(from, t, '不支援變數'); continue; }
      if (/url\(|image-set|expression|javascript|element\(|\\|[<>"'`{]/.test(v)) { miss(from, t, '不能放網址或特殊字元'); continue; }
      if (!Object.hasOwn(PROPS, k)) { miss(from, t, k === 'position' || k === 'display' || /^(top|left|right|bottom|z-index|width|height)$/.test(k) ? '位置與大小請用自由排版' : '不支援這個屬性'); continue; }
      let got; try { got = PROPS[k](v); } catch (e) { miss(from, t, e.message); continue; }
      for (const s of good) { if (!rules.has(s)) { if (rules.size >= MAX_RULES) continue; rules.set(s, { s }); } const r = rules.get(s); if (got.bg) delete r.gr; if (got.gr) delete r.bg; Object.assign(r, got); }
    }
    i = end + 1;
  }
  return { rules: [...rules.values()].filter((r) => Object.keys(r).length > 1), bad };
}

// ---------- 清單 → CSS ----------
const FF = { serif: 'var(--wk-serif, serif)', 'sans-serif': 'var(--wk-sans, sans-serif)', monospace: 'ui-monospace, Menlo, Consolas, monospace', cursive: '"Klee One", "Kaiti TC", "BiauKai", "STKaiti", cursive' };
const N = (v, a, b) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : null), C = (v) => (typeof v === 'string' && HEX.test(v.toLowerCase()) ? v.toLowerCase() : null), E = (v, l) => (l.includes(v) ? v : null);
const sha = (o) => { const c = C(o?.c); return c ? N(o.x, -20, 20) + 'px ' + N(o.y, -20, 20) + 'px ' + (N(o.b, 0, 40) || 0) + 'px ' + c : null; };
/** 一條規則 → [[屬性, 值]]；別人送來的資料不能信，再檢查一次。plain：寫給人看的 */
export function pairs(r, plain = false) {
  const out = [], put = (k, v, u = '') => { if (v != null && !String(v).includes('null')) out.push([k, v + u]); };
  put('font-size', N(r.fs, 10, 72), 'px'); put('font-weight', N(r.fw, 300, 900)); put('letter-spacing', N(r.le, -.1, 1), 'em'); put('letter-spacing', N(r.ls, -2, 20), 'px'); put('line-height', N(r.lh, .8, 3)); put('color', C(r.fg));
  if (r.bg) { put('background-color', C(r.bg)); if (!plain && C(r.bg)) put('background-image', 'none'); }
  if (Array.isArray(r.gr?.c)) { const l = r.gr.c.slice(0, 4).map(C); if (l.length > 1 && l.every(Boolean)) put(plain ? 'background' : 'background-image', 'linear-gradient(' + (N(r.gr.a, 0, 360) ?? 180) + 'deg, ' + l.join(', ') + ')'); }
  if (r.bo) put('border', (N(r.bo.w, 0, 8) ?? null) + 'px ' + E(r.bo.s, ['solid', 'dashed', 'dotted', 'double']) + ' ' + C(r.bo.c));
  put('border-radius', N(r.br, 0, 999), 'px'); put('padding', N(r.pd, 0, 24), 'px'); if (r.sh) put('box-shadow', sha(r.sh)); if (r.ts) put('text-shadow', sha(r.ts)); put('opacity', N(r.op, .1, 1)); put('rotate', N(r.ro, -45, 45), 'deg');
  put('text-align', E(r.ta, ['left', 'center', 'right', 'justify'])); put('font-style', E(r.it, ['normal', 'italic'])); put('text-decoration-line', E(r.td, ['none', 'underline', 'line-through']));
  if (Object.hasOwn(FF, r.ff || '')) put('font-family', plain ? r.ff : FF[r.ff]); return out;
}
export const toText = (rules) => (Array.isArray(rules) ? rules : []).filter((r) => Object.hasOwn(SEL, r?.s || '')).map((r) => '.' + r.s + ' {\n' + pairs(r, true).map(([k, v]) => '  ' + (k === 'text-decoration-line' ? 'text-decoration' : k) + ': ' + v + ';\n').join('') + '}').join('\n\n');

const camel = (k) => k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
export function applyCSS(root, rules, before = [], parts = SEL) {   // parts：別的頁面（個人主頁）用自己的零件對照，鍵一樣要在 SEL 裡
  for (const [el, k] of before) { el.style.removeProperty(k); const s = el.__p?.sty, v = s?.[k] ?? s?.[camel(k)]; if (v != null) el.style.setProperty(k, String(v)); }
  const done = []; if (!Array.isArray(rules)) return done;
  for (const r of rules.slice(0, MAX_RULES)) {
    if (!r || !Object.hasOwn(parts, r.s || '')) continue; const l = parts[r.s][1] ? root.querySelectorAll(parts[r.s][1]) : [root], p = pairs(r);
    for (const el of l) for (const [k, v] of p) { el.style.setProperty(k, v); done.push([el, k]); }
  }
  return done;
}
