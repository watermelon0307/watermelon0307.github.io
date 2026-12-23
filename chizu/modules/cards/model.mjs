// 卡片的內容：八種題型、填空的寫法、一份內容會變成哪幾張、打字的答案對不對。純函式，不碰畫面與儲存。
//
// 「內容」（spec）是人在編輯的那一份；「卡片」是真的拿來複習的一張。雙向、填空、圖片遮罩一份內容會拆成好幾張，用 group 綁在一起。
//   cardsOf(spec) → 每一張要存的欄位      specOf(卡片, 同組的) → 拿來編輯的內容      planSave(同組的, spec) → 要改、要加、要刪哪些
import { fold } from '../../text/hans.mjs';

export const TYPES = [
  { v: 'basic', label: '正反', icon: 'square-stack', sub: '看正面，想背面' },
  { v: 'both', label: '雙向', icon: 'arrow-left-right', sub: '兩面都會考' },
  { v: 'cloze', label: '填空', icon: 'text-cursor-input', sub: '把重點挖掉' },
  { v: 'type', label: '打字', icon: 'keyboard', sub: '打出答案' },
  { v: 'choice', label: '選擇', icon: 'list-checks', sub: '從選項裡挑' },
  { v: 'listen', label: '聽音', icon: 'headphones', sub: '聽聲音，想意思' },
  { v: 'spell', label: '拼字', icon: 'spell-check', sub: '一個字母一個字母拼' },
  { v: 'mask', label: '遮圖', icon: 'square-dashed', sub: '蓋住圖上的一塊' }
];
export const typeOf = (c) => TYPES.find((t) => t.v === c?.type) || TYPES[0];

// ---------- 填空：{{c1::答案::提示}} ----------
export const BLANK_OPEN = '\uE000', BLANK_CLOSE = '\uE001';                          // 畫面看到這一對就畫成空格（見 face.mjs）
const OPEN = /\{\{c(\d{1,3})::/y;

// → [{ t:'文字' } | { n:1, body:[…], hint:'' }]，空格裡可以再有空格。還沒打完的 {{c1:: 當成一般文字
export function parseCloze(text) {
  const s = String(text ?? ''); let i = 0;
  const run = (deep, braces) => {
    const out = []; let buf = '', open = 0; const push = () => { if (buf) out.push({ t: buf }); buf = ''; };
    while (i < s.length) {
      OPEN.lastIndex = i; const m = OPEN.exec(s);
      if (m) {
        const at = i; let inner = null;
        for (const strict of [true, false]) { i = at + m[0].length; inner = run(true, strict); if (inner.closed) break; } // 先把公式的大括號成對算；算不攏再不管它
        if (inner.closed) { push(); out.push({ n: +m[1], body: inner.nodes, hint: inner.hint }); continue; }
        i = at + m[0].length; buf += m[0]; continue;
      }
      if (deep) {
        if (s.startsWith('}}', i) && !(braces && open)) { i += 2; push(); return { nodes: out, hint: '', closed: true }; }
        if (s.startsWith('::', i) && !open) { const end = s.indexOf('}}', i); if (end < 0) break; const hint = s.slice(i + 2, end); i = end + 2; push(); return { nodes: out, hint, closed: true }; }
        if (braces && s[i] === '{') open++; else if (braces && s[i] === '}' && open) open--;
      }
      buf += s[i++];
    }
    push(); return { nodes: out, hint: '', closed: false };
  };
  return run(false, true).nodes;
}
const textOf = (nodes) => nodes.map((x) => x.t ?? textOf(x.body)).join('');
const numbers = (nodes, set = new Set()) => { for (const x of nodes) if (x.n) { set.add(x.n); numbers(x.body, set); } return set; };
export const clozeNumbers = (text) => [...numbers(parseCloze(text))].sort((a, b) => a - b);
export const nextCloze = (text) => Math.max(0, ...clozeNumbers(text)) + 1;
export const clozePlain = (text) => textOf(parseCloze(text));
export const hasCloze = (text) => /\{\{c\d+::/.test(text || '') && clozeNumbers(text).length > 0;
// 這一張的題目或答案。marks：給畫面看的用記號包起來；不要記號時題目寫成 […]
export function clozeSide(text, n, side, { marks = true } = {}) {
  const draw = (nodes) => nodes.map((x) => { if (x.t != null) return x.t; if (x.n !== n) return draw(x.body); const inner = side === 'q' ? x.hint : textOf(x.body); return marks ? BLANK_OPEN + inner + BLANK_CLOSE : side === 'q' ? `[${x.hint || '…'}]` : inner; }).join('');
  return draw(parseCloze(text));
}
export function clozeAnswer(text, n) { const out = [], walk = (l) => l.forEach((x) => { if (x.n === n) out.push(textOf(x.body)); else if (x.n) walk(x.body); }); walk(parseCloze(text)); return out.join('、'); }
// 把選到的字挖掉；沒選字就放一個空的在游標那裡。same：和上一個用同一個號碼（一起考）
export function addCloze(text, from, to, { same = false } = {}) {
  const n = same ? Math.max(1, nextCloze(text) - 1) : nextCloze(text), open = `{{c${n}::`, mid = text.slice(from, to);
  return { text: text.slice(0, from) + open + mid + '}}' + text.slice(to), from: from + open.length, to: from + open.length + mid.length };
}

// ---------- 內容 ↔ 卡片 ----------
const trim = (s) => String(s ?? '').trim();
export function checkSpec(s) {
  const type = s.type || 'basic';
  if (type === 'cloze') return !trim(s.text) ? '先打一句話，再把重點挖空' : !clozeNumbers(s.text).length ? '還沒有挖空：選取一段字，按「挖空」' : null;
  if (type === 'mask') return !s.image ? '先放一張圖片' : !s.masks?.length ? '在圖上拖出要蓋住的地方' : null;
  if (!trim(s.front)) return { listen: '要念什麼還沒填', spell: '題目還是空的', choice: '題目還是空的' }[type] || '正面還是空的';
  if (type === 'choice') { const ok = (s.options || []).filter((o) => trim(o)); return ok.length < 2 ? '選擇題至少要兩個選項' : !(s.answer || []).some((i) => trim(s.options[i])) ? '還沒選哪一個是對的' : null; }
  if (!trim(s.back)) return { listen: '意思還沒填', spell: '答案還沒填', type: '答案還沒填' }[type] || '背面還是空的';
  return null;
}
// 每一張要存的欄位。front、back 一定是看得懂的字：提醒、自動化、匯出直接拿去用
export function cardsOf(spec) {
  const type = spec.type || 'basic', front = trim(spec.front), back = trim(spec.back);
  const base = { type, hint: trim(spec.hint), extra: trim(spec.extra), lang: spec.lang || null, text: null, options: null, answer: null, image: null, masks: null, hideAll: false };
  if (type === 'both') return [{ ...base, ord: 0, front, back }, { ...base, ord: 1, front: back, back: front }];
  if (type === 'cloze') return clozeNumbers(spec.text).map((n) => ({ ...base, ord: n, text: trim(spec.text), front: clozeSide(trim(spec.text), n, 'q', { marks: false }), back: clozeAnswer(spec.text, n) }));
  if (type === 'mask') return spec.masks.map((m) => ({ ...base, ord: m.id, image: spec.image, masks: spec.masks, hideAll: !!spec.hideAll, front: front || '圖片上遮住的是什麼？', back: trim(m.label) }));
  if (type === 'choice') { const keep = (spec.options || []).map((o, i) => [trim(o), i]).filter(([o]) => o), options = keep.map(([o]) => o), answer = keep.map(([, i], k) => (spec.answer.includes(i) ? k : -1)).filter((k) => k >= 0); return [{ ...base, ord: 0, front, options, answer, back: answer.map((k) => options[k]).join('、') }]; }
  return [{ ...base, ord: 0, front, back }];
}
export function specOf(card, siblings = []) {
  const c = card || {}, type = c.type || 'basic', out = { type, front: c.front || '', back: c.back || '', text: c.text || '', extra: c.extra || '', hint: c.hint || '', lang: c.lang || null, options: c.options || ['', '', '', ''], answer: c.answer || [], image: c.image || null, masks: c.masks || [], hideAll: !!c.hideAll };
  if (type === 'both') { const a = [c, ...siblings].find((x) => x.type === 'both' && x.ord === 0); if (a) { out.front = a.front; out.back = a.back; } else { out.front = c.back; out.back = c.front; } }
  if (type === 'mask' && out.front === '圖片上遮住的是什麼？') out.front = '';
  return out;
}
// 改內容：同一個空、同一塊遮罩沿用原本那張，記得多牢才不會重來
export function planSave(siblings, spec) {
  const want = cardsOf(spec), left = [...siblings], out = { update: [], create: [], remove: [] };
  const sameType = siblings.every((c) => (c.type || 'basic') === (spec.type || 'basic'));
  for (const w of want) { const i = left.findIndex((c) => (sameType ? (c.ord ?? 0) === w.ord : true)); if (i >= 0) out.update.push([left.splice(i, 1)[0].id, w]); else out.create.push(w); }
  out.remove = left.map((c) => c.id); return out;
}

// ---------- 打字的答案 ----------
export const plainText = (s) => clozePlain(s).replace(/!\[[^\]]*\]\([^)]*\)|\[sound:[^\]]*\]/g, '').replace(/([\u3400-\u9fff\uf900-\ufaff々〆ヶ][\u3040-\u30ffー]*)\[([^\]\n]{1,24})\](?![({])/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\{[^}]*\}/g, '$1').replace(/\*\*|__|~~|==|`|^\s*(?:#{1,6}|>|[-*+])\s+/gm, '').replace(/\\([!-/:-@[-`{-~])/g, '$1').trim();
// 簡繁不計較；重音符號要計較（café 寫成 cafe 是拼錯），所以拉丁字母不走 fold
const keyOf = (ch) => { const low = ch.normalize('NFKC').toLowerCase(), k = /^[\u3400-\u9fff\uf900-\ufaff]/.test(low) ? fold(low) : low; return /^[\s\p{P}\p{S}]*$/u.test(k) ? '' : k; };
const hira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const loose = (k) => hira(k.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));      // 重音符號、平片假名寫錯算「差一點」
const units = (s) => [...String(s).normalize('NFC')].map((ch) => ({ ch, k: keyOf(ch) }));

// 可以接受的寫法：整段、斜線或分號隔開的其中一個、括號拿掉或只有括號裡
export function answersOf(back) {
  const s = plainText(back), out = new Set([s.replace(/\s*\n\s*/g, ' ')]);
  for (const part of [s.split('\n')[0], ...s.split(/\n|\s*[/／;；|｜]\s*/)]) { const p = part.trim(); if (!p) continue; out.add(p); const bare = p.replace(/[（(][^（）()]*[)）]/g, '').trim(), ins = [...p.matchAll(/[（(]([^（）()]+)[)）]/g)].map((m) => m[1].trim()); if (bare && bare !== p) { out.add(bare); ins.forEach((x) => out.add(x)); } }
  return [...out].filter(Boolean);
}
// 兩段字對齊：same 對的、del 多打的、add 漏掉的
function align(a, b) {
  const n = a.length, m = b.length, cost = Array.from({ length: n + 1 }, (_, i) => { const r = new Uint16Array(m + 1); r[0] = i; return r; }); for (let j = 0; j <= m; j++) cost[0][j] = j;
  const eq = (i, j) => a[i].k === b[j].k;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) cost[i][j] = eq(i - 1, j - 1) ? cost[i - 1][j - 1] : 1 + Math.min(cost[i - 1][j - 1], cost[i - 1][j], cost[i][j - 1]);
  const parts = []; const put = (op, ch) => { const p = parts[0]; if (p?.op === op) p.text = ch + p.text; else parts.unshift({ op, text: ch }); };
  for (let i = n, j = m; i || j;) { if (i && j && eq(i - 1, j - 1)) { put('same', b[--j].ch); i--; } else if (i && j && cost[i][j] === cost[i - 1][j - 1] + 1) { put('add', b[--j].ch); put('del', a[--i].ch); } else if (j && cost[i][j] === cost[i][j - 1] + 1) put('add', b[--j].ch); else put('del', a[--i].ch); }
  return { dist: cost[n][m], parts: tidy(parts) };
}
// 同一處寫錯好幾個字時，先列打錯的、再列對的，比一個一個交錯好讀
function tidy(parts) { const out = []; for (let i = 0; i < parts.length;) { if (parts[i].op === 'same') { out.push(parts[i++]); continue; } let del = '', add = ''; for (; i < parts.length && parts[i].op !== 'same'; i++) { if (parts[i].op === 'del') del += parts[i].text; else add += parts[i].text; } if (del) out.push({ op: 'del', text: del }); if (add) out.push({ op: 'add', text: add }); } return out; }
const slack = (n) => (n < 4 ? 0 : n < 8 ? 1 : n < 15 ? 2 : Math.floor(n * 0.15));
// → { ok 對了, near 差一點, parts 對照, best 最像的那個答案, grade 建議的評分 }。大小寫、全半形、標點、空白、簡繁不計較
export function checkAnswer(typed, back) {
  const mine = units(String(typed ?? '').trim()).slice(0, 400), list = Array.isArray(back) ? back : answersOf(back); let best = null;
  for (const ans of list) {
    const want = units(ans).slice(0, 400), a = mine.filter((u) => u.k), b = want.filter((u) => u.k), same = a.map((u) => u.k).join('') === b.map((u) => u.k).join('');
    const { dist, parts } = same ? { dist: 0, parts: [{ op: 'same', text: ans }] } : align(a, b), near = !same && a.length > 0 && (a.map((u) => loose(u.k)).join('') === b.map((u) => loose(u.k)).join('') || dist <= slack(b.length));
    const r = { ok: same && a.length > 0, near, dist, parts, best: ans, score: b.length ? 1 - Math.min(1, dist / Math.max(a.length, b.length)) : 0 };
    if (!best || r.ok > best.ok || (r.ok === best.ok && r.score > best.score)) best = r; if (r.ok) break;
  }
  if (!best) return { ok: false, near: false, parts: [], best: '', score: 0, grade: 1 };
  return { ...best, grade: best.ok ? 3 : best.near ? 2 : 1 };
}

// ---------- 老是忘的卡：為什麼難記、可以怎麼改 ----------
const width = (s) => [...String(s || '')].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
export function itemsIn(back) { const s = plainText(back), lines = s.split('\n').map((x) => x.replace(/^\s*(?:\d+[.)、]|[-*•・])\s*/, '').trim()).filter(Boolean); if (lines.length >= 3) return lines; const parts = s.split(/[、；;]|,\s|，/).map((x) => x.trim()).filter(Boolean); return lines.length === 1 && parts.length >= 3 && parts.every((x) => width(x) <= 16) ? parts : []; }
// similar：同一副裡長得很像的另一張（可以沒有）。action：split 拆開｜trim 只留重點｜edit 自己改
export function adviceFor(card, similar) {
  const out = [], back = plainText(card.back), front = plainText(card.front), items = card.type === 'cloze' || card.type === 'mask' || card.type === 'choice' ? [] : itemsIn(card.back);
  if (similar) out.push({ why: `和「${plainText(similar.front).slice(0, 18)}」很像，容易搞混`, how: '在正面加一點分辨的線索', action: 'edit' });
  if (items.length) out.push({ why: `背面有 ${items.length} 件事，要一次全部想起來`, how: `拆成 ${items.length} 張，一次只問一件`, action: 'split' });
  else if (width(back) > 48 && card.type !== 'cloze') out.push({ why: '背面太長，很難判斷自己算不算記得', how: '只留最重要的一句，其他移到補充', action: 'trim' });
  if (/^(?:是|否|對|不對|錯|可以|不可以|yes|no|true|false)[。.]?$/i.test(back)) out.push({ why: '只有對或不對，用猜的就會過', how: '改成問「為什麼」或填空', action: 'edit' });
  if (width(front) <= 4 && !card.hint && !card.extra && !out.length && ['basic', 'both', undefined].includes(card.type)) out.push({ why: '只有一個詞，沒有別的線索', how: '加一句例句、一張圖，或一個聯想', action: 'edit' });
  return out.length ? out : [{ why: '同樣的問法已經忘了好幾次', how: '換一種問法，或加一張圖當線索', action: 'edit' }];
}
// 拆成一次問一件：寫成清單，每一項挖一個空
export function splitSpec(card) { const items = itemsIn(card.back); return items.length ? { type: 'cloze', text: `${plainText(card.front)}\n${items.map((x, i) => `- {{c${i + 1}::${x}}}`).join('\n')}`, extra: card.extra || '', hint: '', tags: card.tags || [] } : null; }
export function trimSpec(card) { const s = plainText(card.back), m = /^[\s\S]*?[。．.!?！？\n]/.exec(s), first = (m ? m[0] : s).trim(), rest = s.slice(m ? m[0].length : s.length).trim(); return rest ? { ...specOf(card), back: first, extra: [card.extra, rest].filter(Boolean).join('\n') } : null; }

// ---------- 找重複 ----------
const same = (s) => units(plainText(s)).map((u) => u.k).join('');
// → [{ ids:[…], why }]：正面一樣的排一起；同一組（雙向、填空的兄弟）不算重複
export function duplicateCards(cards) {
  const by = new Map(); for (const c of cards) { const k = c.type === 'mask' ? '' : c.type === 'cloze' ? `${same(c.text)}#${c.ord}` : same(c.front); if (!k) continue; const l = by.get(k); if (l) l.push(c); else by.set(k, [c]); }
  return [...by.values()].filter((l) => l.length > 1 && new Set(l.map((c) => c.group || c.id)).size > 1).map((l) => ({ ids: l.map((c) => c.id), why: new Set(l.map((c) => same(c.back))).size === 1 ? '兩面都一樣' : '正面一樣，背面不同' }));
}
export const sameFront = (a, b) => { const x = same(a); return !!x && x === same(b); };
export const frontKey = same;
// 長得很像的另一張：只差一兩個字
export function lookAlike(card, others) { const a = units(plainText(card.front)).filter((u) => u.k); if (a.length < 2 || a.length > 24) return null; let best = null; for (const o of others) { if (o.id === card.id || (o.group && o.group === card.group)) continue; const b = units(plainText(o.front)).filter((u) => u.k); if (Math.abs(a.length - b.length) > 1 || b.length < 2) continue; const { dist } = align(a, b); if (dist > 0 && dist <= (a.length < 5 ? 1 : 2) && (!best || dist < best.dist)) best = { dist, o }; } return best?.o || null; }
