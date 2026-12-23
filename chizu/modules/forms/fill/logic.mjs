// 填寫的邏輯：哪些題目要出現、答案對不對、計算題是多少。
// 純函式。App 裡的預覽、交給對方填、傳出去的連結與 HTML 檔都跑這一份，結果才會一樣；Node 也能測。
//
// 答案 answers[題目 id] 的樣子：
//   short long → 文字　single select → 選項 id 或 { other:'自己寫的' }　multi → [同左]　picture → 選項 id（可複選時是陣列）
//   rating scale number slider → 數字　matrix → { 列 id: 欄 id 或 [欄 id] }　date → 'YYYY-MM-DD'、'HH:mm' 或 'YYYY-MM-DDTHH:mm'
//   file → [{ name, mime, size, data 或 blobId }]　sign → { w, h, lines:[[x, y, x, y …]] } 或 { lines:[], typed:'打字簽名' }　rank → 照名次的 [選項 id]　calc → 算出來的值
// 條件 rule：{ id, any, if:[{ q, op, v }], do:'show'|'hide'|'skip'|'end', to:[題目 id], say }；show 的題目平常藏著，條件成立才出現

export const isInput = (q) => q.type !== 'text' && q.type !== 'page';
export const isAsked = (q) => isInput(q) && q.type !== 'calc';                      // 要對方動手的
export const isShown = (q) => q.type !== 'calc' || !q.show || q.show === 'here';           // 計算題可以只在最後給看，或只記下來
export const isMany = (q) => q.type === 'multi' || (q.type === 'picture' && !!q.many);
export const isPick = (q) => ['single', 'select', 'multi', 'picture'].includes(q.type);
export const isNumber = (q) => ['rating', 'scale', 'number', 'slider', 'calc'].includes(q.type);

export function isBlank(v) {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return !v.length;
  if (typeof v === 'object') return 'other' in v ? !String(v.other || '').trim() : 'lines' in v ? !v.lines.length && !v.typed : !Object.values(v).some((x) => !isBlank(x));
  return typeof v === 'string' && !v.trim();
}

// ---------- 選項 ----------
const listOf = (v) => (isBlank(v) ? [] : Array.isArray(v) ? v : [v]);
export const pickIds = (v) => listOf(v).map((x) => (typeof x === 'object' ? 'other' : x));
export const optionOf = (q, id) => (q.options || []).find((o) => o.id === id);
// 「以上皆非」這種選項選了就不能再選別的
export const isSolo = (o) => o.solo ?? /^(以上皆非|都沒有|都不要|都不行|沒有|無)$/.test(o.name || '');
export const pickName = (q, x) => (typeof x === 'object' && x ? String(x.other || '').trim() || q.otherName || '其他' : optionOf(q, x)?.name ?? '');
const range = (a, b, step = 1) => { const out = []; for (let n = a; n <= b + 1e-9; n += step) out.push(+n.toFixed(6)); return out; };
export const scaleOf = (q) => range(q.from ?? 1, q.to ?? 5);

// ---------- 給人看的字 ----------
const comma = (n, digits) => { const [a, b] = Math.abs(n).toFixed(digits ?? 6).split('.'), tail = digits === undefined ? (b || '').replace(/0+$/, '') : b; return (n < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (tail ? '.' + tail : ''); };
export function numberText(q, n) { if (typeof n !== 'number' || !isFinite(n)) return String(n ?? ''); const s = comma(+n.toFixed(q.digits ?? 4), q.digits); return q.money ? `NT$ ${s}` : q.unit ? `${s} ${q.unit}` : s; }
export function dateText(v) { const [d, t] = String(v || '').includes('T') ? v.split('T') : /^\d{2}:/.test(v || '') ? ['', v] : [v, '']; const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); return [m ? `${m[1]}/${+m[2]}/${+m[3]}` : '', t].filter(Boolean).join(' '); }
export function textOf(q, v) {
  if (isBlank(v)) return '';
  switch (q.type) {
    case 'single': case 'select': case 'multi': case 'picture': return listOf(v).map((x) => pickName(q, x)).filter(Boolean).join('、');
    case 'rank': return listOf(v).map((id, i) => `${i + 1}. ${optionOf(q, id)?.name ?? ''}`).join('　');
    case 'matrix': return (q.rows || []).filter((r) => !isBlank(v[r.id])).map((r) => `${r.name}：${listOf(v[r.id]).map((c) => (q.cols || []).find((x) => x.id === c)?.name ?? '').join('、')}`).join('；');
    case 'rating': return `${v} / ${q.max || 5}`;
    case 'number': case 'slider': case 'calc': return numberText(q, v);
    case 'date': return dateText(v);
    case 'file': return v.map((f) => f.name).join('、');
    case 'sign': return v.typed ? `${v.typed}（打字簽名）` : '已簽名';
    default: return String(v);
  }
}

// ---------- 條件 ----------
export const OPS = {
  pick: [['is', '選了'], ['not', '沒有選'], ['filled', '有回答'], ['empty', '沒回答']],
  number: [['gte', '大於等於'], ['lte', '小於等於'], ['eq', '等於'], ['filled', '有回答'], ['empty', '沒回答']],
  text: [['has', '有提到'], ['eq', '剛好是'], ['filled', '有回答'], ['empty', '沒回答']],
  date: [['before', '早於'], ['after', '晚於'], ['eq', '剛好是'], ['filled', '有回答'], ['empty', '沒回答']],
  any: [['filled', '有回答'], ['empty', '沒回答']]
};
export const familyOf = (q) => (isPick(q) ? 'pick' : isNumber(q) ? 'number' : q.type === 'date' ? 'date' : q.type === 'short' || q.type === 'long' ? 'text' : 'any');
export const needsValue = (op) => op !== 'filled' && op !== 'empty';
export function holds(q, op, want, v) {
  const none = isBlank(v); if (op === 'empty') return none; if (none) return false; if (op === 'filled') return true;   // 還沒回答的題目，任何比較都不算成立
  if (op === 'is' || op === 'not') { const ids = pickIds(v), hit = listOf(want).some((x) => ids.includes(x)); return op === 'is' ? hit : !hit; }
  if (op === 'has') return String(v).toLowerCase().includes(String(want).trim().toLowerCase());
  if (op === 'before') return String(v) < String(want); if (op === 'after') return String(v) > String(want);
  if (isNumber(q)) { const a = +v, b = +want; return op === 'gte' ? a >= b : op === 'lte' ? a <= b : a === b; }
  return String(v).trim() === String(want).trim();
}
export const ruleReady = (r, byId) => r.if?.length > 0 && r.if.every((c) => byId.has(c.q) && (!needsValue(c.op) || !isBlank(c.v))) && (r.do === 'end' || (r.to || []).some((id) => byId.has(id)));

// ---------- 計算題 ----------
// 公式裡用 {題目 id}；選項有填數字的（價錢、分數）就用那個數字，複選加總
export function formulaValue(q, v) {
  if (!q || isBlank(v)) return null; if (isNumber(q)) return v;
  if (isPick(q)) { const l = listOf(v).map((x) => (typeof x === 'object' ? { name: x.other } : optionOf(q, x))).filter(Boolean), nums = l.filter((o) => typeof o.n === 'number'); return nums.length ? nums.reduce((s, o) => s + o.n, 0) : l.map((o) => o.name).join('、'); }
  if (q.type === 'short') { const n = +String(v).replace(/,/g, ''); return String(v).trim() && isFinite(n) ? n : v; }
  if (q.type === 'date') return v; if (q.type === 'file' || q.type === 'rank') return v.length; if (q.type === 'matrix') return Object.values(v).flat().reduce((s, c) => s + ((q.cols || []).find((x) => x.id === c)?.n || 0), 0);
  return String(v);
}
function compute(q, get, byId, calculate, now) {
  if (!q.formula?.trim() || !calculate) return { value: null };
  const r = calculate(q.formula, { field: (id) => formulaValue(byId.get(id), get(id)), now }, { mode: 'field' });
  return r.ok ? { value: typeof r.value === 'number' || typeof r.value === 'string' ? r.value : r.text } : { value: null, error: r.error?.message || '這個算式還算不出來' };
}

// ---------- 走到哪裡、看得到什麼 ----------
/**
 * 依目前的答案決定要出現哪些題目。
 * → { list:[看得到的題目], pages:[{ page, items }], values:{ 計算題 id: { value, error } }, ended: 提早結束的那條規則或 null }
 */
export function route(form, answers = {}, { calculate, now } = {}) {
  const qs = form.questions || [], byId = new Map(qs.map((q) => [q.id, q])), at = new Map(qs.map((q, i) => [q.id, i]));
  const rules = (form.rules || []).filter((r) => ruleReady(r, byId)), byCondition = new Set(rules.filter((r) => r.do === 'show').flatMap((r) => r.to));
  const turnsAt = (r) => Math.max(...r.if.map((c) => at.get(c.q)));                // 跳題與結束：看完條件裡最後一題才決定
  let seen = new Set(qs.map((q) => q.id)), values = {}, ended = null;
  // 條件會互相影響（A 藏起來，靠 A 判斷的 B 也要重算），重算到穩定為止；寫成繞圈的條件最多算 8 輪
  for (let turn = 0; turn < 8; turn++) {
    const old = values, next = new Set(); values = {}; ended = null; let until = -1;
    const get = (id) => { const q = byId.get(id); return !q || !seen.has(id) ? undefined : q.type === 'calc' ? (values[id] || old[id])?.value : answers[id]; };
    const yes = (r) => { const hit = (c) => holds(byId.get(c.q), c.op, c.v, get(c.q)); return r.any ? r.if.some(hit) : r.if.every(hit); };
    for (const [i, q] of qs.entries()) {
      if (ended) break; if (i < until) continue;
      if (rules.some((r) => r.do === 'hide' && r.to.includes(q.id) && yes(r))) continue;
      if (byCondition.has(q.id) && !rules.some((r) => r.do === 'show' && r.to.includes(q.id) && yes(r))) continue;
      next.add(q.id); if (q.type === 'calc') values[q.id] = compute(q, get, byId, calculate, now);
      for (const r of rules) if (turnsAt(r) === i && (r.do === 'skip' || r.do === 'end') && yes(r)) { if (r.do === 'end') ended = r; else until = Math.max(until, at.get(r.to[0]) ?? -1); }
    }
    const steady = next.size === seen.size && [...next].every((id) => seen.has(id)) && JSON.stringify(values) === JSON.stringify(old); seen = next; if (steady) break;
  }
  const list = qs.filter((q) => seen.has(q.id)), pages = [{ page: null, items: [] }];
  for (const q of list) if (q.type === 'page') pages.push({ page: q, items: [] }); else if (isShown(q)) pages.at(-1).items.push(q);
  return { list, pages: pages.filter((p) => p.items.length), values, ended };
}

// ---------- 檢查 ----------
export const FORMATS = { text: '文字', email: 'Email', phone: '電話', url: '網址', pattern: '自訂格式' };
const formatWrong = {
  email: (s) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) ? '' : 'Email 的格式不太對，例如 name@example.com'),
  phone: (s) => { const n = s.replace(/[\s\-()+.#轉分機]/g, ''); return /^\d{7,15}$/.test(n) ? '' : '電話要是 7 到 15 個數字'; },
  url: (s) => { try { return new URL(/^[a-z]+:\/\//i.test(s) ? s : 'https://' + s).hostname.includes('.') ? '' : '網址不完整'; } catch { return '網址不完整，例如 example.com'; } }
};
const BLANK_SAY = { single: '選一個', select: '選一個', picture: '選一個', multi: '至少選一個', rating: '點一下給分', scale: '選一個數字', slider: '拉一下滑桿', date: '選日期', file: '還沒放檔案', sign: '請在框裡簽名', rank: '照順序點一點', matrix: '每一列都要選' };
/** 這一題的答案哪裡不對，沒問題回空字串 */
export function problem(q, v) {
  if (!isAsked(q)) return '';
  if (isBlank(v)) return q.required ? (q.type === 'date' && q.want === 'time' ? '選時間' : BLANK_SAY[q.type] || '這一題要填') : '';
  if (listOf(v).some((x) => x && typeof x === 'object' && 'other' in x && !String(x.other || '').trim())) return '選了「其他」，請寫一下是什麼';
  if (q.type === 'short' || q.type === 'long') {
    const s = String(v).trim(), n = [...s].length; if (q.min && n < q.min) return `至少 ${q.min} 個字，現在 ${n} 個`; if (q.max && n > q.max) return `最多 ${q.max} 個字，現在 ${n} 個`;
    if (q.format === 'pattern' && q.pattern) { try { if (!new RegExp(`^(?:${q.pattern})$`, 'u').test(s)) return q.patternSay || '格式不對'; } catch { return ''; } }
    return q.type === 'short' ? formatWrong[q.format]?.(s) || '' : '';
  }
  if (q.type === 'number') { const n = +v; if (!isFinite(n)) return '這裡要填數字'; if (q.integer && !Number.isInteger(n)) return '要是整數'; if (q.min != null && n < q.min) return `不能小於 ${numberText(q, q.min)}`; if (q.max != null && n > q.max) return `不能大於 ${numberText(q, q.max)}`; }
  if (q.type === 'multi' || (q.type === 'picture' && q.many)) { if (q.min && v.length < q.min) return `至少選 ${q.min} 個，還差 ${q.min - v.length} 個`; if (q.max && v.length > q.max) return `最多選 ${q.max} 個，多了 ${v.length - q.max} 個`; }
  if (q.type === 'matrix' && q.required) { const left = (q.rows || []).filter((r) => isBlank(v[r.id])); if (left.length) return `還有 ${left.length} 列沒選：${left.slice(0, 2).map((r) => r.name).join('、')}${left.length > 2 ? '…' : ''}`; }
  if (q.type === 'rank') { const need = Math.min(q.top || 99, (q.options || []).length); if (v.length < need) return `還有 ${need - v.length} 個沒排到`; }
  if (q.type === 'date') { const d = String(v); if (q.want === 'datetime' && d.startsWith('T')) return '還要選日期'; if (q.want === 'datetime' && !d.includes('T')) return '還要選時間'; if (q.min && d < q.min) return `不能早於 ${dateText(q.min)}`; if (q.max && d.slice(0, q.max.length) > q.max) return `不能晚於 ${dateText(q.max)}`; }
  if (q.type === 'file') { if (v.length > (q.max || 1)) return `最多 ${q.max || 1} 個檔案`; const big = v.find((f) => f.size > (q.mb || 10) * 1048576); if (big) return `「${big.name}」超過 ${q.mb || 10} MB`; }
  return '';
}
/** 送出前整理：看不到的題目不送，計算題把結果一起記下來 */
export function finalAnswers(form, answers, opts) {
  const r = route(form, answers, opts), out = {};
  for (const q of r.list) { const v = q.type === 'calc' ? r.values[q.id]?.value : answers[q.id]; if (isInput(q) && !isBlank(v)) out[q.id] = typeof v === 'string' ? v.trim() : v; }
  return out;
}

const SECONDS = { short: 8, long: 30, multi: 9, matrix: 14, date: 8, file: 25, sign: 12, rank: 15, text: 4, page: 0, calc: 0 };
/** 大概要填多久（分鐘，至少 1） */
export const minutesOf = (form) => Math.max(1, Math.round((form.questions || []).reduce((s, q) => s + (SECONDS[q.type] ?? 6) + [...(q.title || '')].length * 0.12, 0) / 60));
