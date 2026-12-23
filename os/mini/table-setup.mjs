// 共享資料庫的設定：範本、欄位（種類、選項、算式）、怎麼看（排序篩選分組）、匯入匯出。畫面在 table.mjs。
import { h, icon, iconBtn, btn, row, list, section, field, input, area, chips, segmented, stepper, progress, toggle, copy } from '../social/kit.mjs';
import { pick, save as download } from '../social/media.mjs';
import { pickPeople } from './parts.mjs';
import * as M from './table-model.mjs';

// ---------- 範本 ----------
const opts = (...list) => Object.fromEntries(list.map(([id, n, t], i) => [id, { n, t, o: i }]));
const cols = (o) => Object.fromEntries(Object.entries(o).map(([id, [n, t, more]], i) => ['c_' + id, { n, t, o: i, ...more }]));
const T = (key, name, line, hint, c, rest, sample) => ({ key, name, line, hint, data: { ...cols(c), ...rest }, sample });
export const TEMPLATES = [
  T('budget', '預算', '預計・實際・誰付', '例如：兩晚住宿', { t: ['項目', 'text'], kind: ['分類', 'pick', { opts: opts(['a', '住的', 't0'], ['b', '吃的', 't5'], ['c', '交通', 't6'], ['d', '玩的', 't4'], ['e', '其他', 't7']) }], plan: ['預計', 'num', { f: 'NT$', s: 'sum' }], real: ['實際', 'num', { f: 'NT$', s: 'sum' }], paid: ['付了', 'check'], who: ['誰付', 'who'] },
    { lead: { t: 'sum', c: 'real', of: 'plan' }, v_kind: { n: '照分類', k: 'grid', o: 1, g: 'kind' }, v_todo: { n: '還沒付', k: 'grid', o: 2, where: [['paid', 'none']] } },
    [['兩晚住宿', { kind: 'a', plan: 6400, real: 6400, paid: true }], ['來回車票', { kind: 'c', plan: 2980, real: 2980, paid: true }], ['晚餐', { kind: 'b', plan: 1800, real: 1260 }], ['展覽門票', { kind: 'd', plan: 900 }]]),
  T('shop', '購物清單', '東西・店家・誰買', '例如：牛奶兩瓶', { t: ['東西', 'text'], got: ['買到', 'check'], n: ['數量', 'num'], shop: ['在哪買', 'pick', { opts: opts(['a', '超市', 't2'], ['b', '藥妝店', 't3'], ['c', '網路', 't0']) }], price: ['大概多少', 'num', { f: 'NT$', s: 'sum' }], who: ['誰買', 'who'] },
    { lead: { t: 'left', c: 'got' }, v_todo: { n: '還沒買', k: 'grid', o: 1, where: [['got', 'none']] }, v_shop: { n: '照店家', k: 'lanes', o: 2, by: 'shop' } },
    [['牛奶兩瓶', { got: true, shop: 'a' }], ['電池', { shop: 'a' }], ['防曬', { shop: 'b' }], ['垃圾袋', { shop: 'a' }]]),
  T('cast', '人物表', '長相・個性・關係', '例如：白川 澪', { t: ['名字', 'text'], face: ['長相', 'pic'], side: ['身分', 'pick', { opts: opts(['a', '主角', 't3'], ['b', '配角', 't0'], ['c', '反派', 't4']) }], age: ['年紀', 'num'], mind: ['個性', 'text', { w: 3 }], tie: ['和誰有關', 'text'] },
    { v_cards: { n: '卡片', k: 'cards', o: 0, pic: 'face' } },
    [['白川 澪', { side: 'a', mind: '不說話的時候最生氣' }], ['黑崎 諒', { side: 'c', mind: '記得每個人的生日' }], ['奶奶', { side: 'b', mind: '家裡唯一會修收音機的人' }]]),
  T('books', '書單', '狀態・評分・封面', '例如：冰菓', { t: ['書名', 'text'], cover: ['封面', 'pic'], at: ['狀態', 'pick', { opts: opts(['a', '想看', 't0'], ['b', '在看', 't1'], ['c', '看完', 't2']) }], by: ['作者', 'text'], star: ['評分', 'stars'], who: ['誰推的', 'who'] },
    { lead: { t: 'pick', c: 'at' }, v_lane: { n: '看到哪', k: 'lanes', o: 0, by: 'at' }, v_wall: { n: '書架', k: 'cards', o: 1, pic: 'cover' } },
    [['冰菓', { at: 'c', star: 5 }], ['海邊的卡夫卡', { at: 'b' }], ['山茶文具店', { at: 'a' }], ['春雪', { at: 'a' }]]),
  T('shift', '排班', '日期・班別・人', '例如：早班', { t: ['班別', 'text'], day: ['什麼時候', 'date', { m: 1 }], who: ['誰', 'who'], place: ['在哪', 'pick', { opts: opts(['a', '櫃台', 't0'], ['b', '內場', 't5']) }], ok: ['確認了', 'check'], note: ['交班', 'text', { w: 3 }] },
    { lead: { t: 'next', c: 'day' }, v_day: { n: '照日期', k: 'grid', o: 0, g: 'day', sort: [['day', 1]] } },
    [['早班', { day: '@1T09:00', place: 'a' }], ['晚班', { day: '@1T17:00', place: 'b' }], ['早班', { day: '@2T09:00', place: 'a' }]]),
  T('plain', '空白', '自訂欄位', '第一筆叫什麼', { t: ['名稱', 'text'], note: ['說明', 'text', { w: 3 }], ok: ['好了', 'check'] }, {}, [['', {}], ['', {}], ['', {}]])
];
/** 範本的示範資料：只拿來畫縮圖，不會放進表格 */
export const sampleOf = (t) => { const d = new Date(); return t.sample.map(([title, data], i) => ({ id: 's' + i, kind: 'row', title, body: '', pos: i, made: i, marks: [], data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === 'string' && v[0] === '@' ? M.dayStr(new Date(d.getFullYear(), d.getMonth(), d.getDate() + +v[1])) + v.slice(2) : v])) })); };

// ---------- 欄位 ----------
/** 改一欄：兩個人同時加選項也不會掉（撞到就拿新的再改一次） */
export async function editCol(app, sheetId, id, fn) {
  for (let i = 0; ; i++) {
    const sheet = app.store.get(sheetId); if (!sheet) return; const c = structuredClone(M.columns(sheet).find((x) => x.id === id) || { id }); fn(c);
    try { await app.store.save(sheetId, { data: { ['c_' + id]: M.pack(c) } }); return; } catch (e) { if (e.code !== 'CONFLICT' || i >= 3) throw e; }
  }
}
const FORMATS = [['', '一般'], ['NT$', 'NT$'], ['¥', '¥'], ['US$', 'US$'], ['%', '%']];
const defaults = { pick: { opts: opts(['a', '還沒', 't7'], ['b', '進行中', 't1'], ['c', '好了', 't2']) } };
/** 欄位面板：新增（id 空著）或修改 */
export function columnPanel(app, sheetId, id, { look, onlook, fail }) {
  const s = app.store, sheet = () => s.get(sheetId), ctx0 = M.context(sheet()), old = id && ctx0.map.get(id), first = id === M.TITLE, rows = s.list('row', { parent: sheetId });
  const c = structuredClone(old || { id: M.sid(), n: '', t: 'text', o: Math.max(0, ...ctx0.cols.map((x) => x.o ?? 0)) + 1 }), used = old ? rows.filter((r) => !M.isEmpty(M.raw(r, old))).length : 0; let err = '', key = '';
  const lost = () => (old && old.t !== c.t && old.t !== 'calc' ? rows.filter((r) => !M.isEmpty(M.raw(r, old)) && M.convert(M.text(r, old, ctx0), structuredClone(c)) == null).length : 0);
  const l = app.stage.sheet({ title: old ? '編輯欄位' : '新增欄位', focus: !old && 'input', full: true, body: (l) => {
    const map = new Map(ctx0.map).set(c.id, c), nums = ctx0.cols.filter((x) => x.id !== c.id && M.numeric(x));
    return [
      field('名稱', input({ value: c.n, max: 20, placeholder: '輸入名稱', oninput: (t) => { c.n = t; if (err) { err = ''; l.redraw(); } } }), { error: err }),
      !first && h('div.so-fld', h('div.lb', '種類'), h('div.tb-types', { role: 'radiogroup' }, Object.entries(M.TYPES).map(([t, [n, glyph]]) => h('button', { key: t, role: 'radio', 'aria-checked': c.t === t, onclick: () => { c.t = t; if (defaults[t] && !Object.keys(c.opts || {}).length && !old) c.opts = structuredClone(defaults[t].opts); if (['num', 'calc'].includes(t) && !old) c.s ??= 'sum'; l.redraw(); } }, icon(glyph), h('span', n)))), old && c.t !== old.t && used ? h('p.hint', used + ' 格會換成「' + M.TYPES[c.t][0] + '」' + (lost() ? '，其中 ' + lost() + ' 格換不過去，會變成空的。' : '，全部都換得過去。')) : null),
      ['pick', 'tags'].includes(c.t) && optionList(c, l),
      c.t === 'calc' && formulaBox(c, { nums, map, rows, ctx: { ...ctx0, map }, key: () => key, setKey: (k) => { key = k; }, l }),
      ['num', 'calc'].includes(c.t) && h('div.so-fld', h('div.lb', '單位'), chips(FORMATS.some(([v]) => v === (c.f || '')) ? FORMATS : [...FORMATS, [c.f, c.f]], c.f || '', (f) => { c.f = f; l.redraw(); }, { tail: h('span.tb-newopt', h('input', { placeholder: '自訂', 'aria-label': '自訂單位', maxlength: 5, value: FORMATS.some(([v]) => v === (c.f || '')) ? '' : c.f, onchange: (e) => { c.f = e.currentTarget.value.trim(); l.redraw(); } })) })),
      ['num', 'calc'].includes(c.t) && row({ title: '小數位數', bare: true, end: stepper(c.d ?? 0, (d) => { c.d = d || null; l.redraw(); }, { max: 4, label: '小數點後幾位' }) }),
      c.t === 'date' && row({ title: '包含時間', end: toggle(!!c.m, (on) => { c.m = on ? 1 : null; }, '包含時間') }),
      h('div.so-fld', h('div.lb', '底部統計'), chips([['', '無'], ...M.sumKinds(c).map((k) => [k, M.SUMS[k]])], M.sumKinds(c).includes(c.s) ? c.s : '', (k) => { c.s = k || null; l.redraw(); })),
      h('div.so-fld', h('div.lb', '寬度'), segmented([[1, '窄'], [2, '一般'], [3, '寬']], c.w || 2, (w) => { c.w = w === 2 ? null : w; l.redraw(); }, { label: '寬度' })),
      old && !first && list(
        ctx0.cols.findIndex((x) => x.id === id) > 1 && row({ icon: 'arrow-left', title: '往左移', chevron: false, onclick: () => shift(-1) }), ctx0.cols.findIndex((x) => x.id === id) < ctx0.cols.length - 1 && row({ icon: 'arrow-right', title: '往右移', chevron: false, onclick: () => shift(1) }),
        row({ icon: 'eye-off', title: '在此檢視隱藏', chevron: false, onclick: () => { onlook({ hide: { ...look().hide, [id]: 1 } }); l.close(); } }),
        row({ icon: 'trash', bad: true, title: '刪除這一欄', chevron: false, onclick: () => remove() }))
    ];
  }, foot: () => [btn(old ? '儲存' : '新增', app.run(async () => {
    c.n = c.n.replace(/\s+/g, ' ').trim(); if (!c.n) { err = '還沒填名稱'; l.redraw.now(); return; }
    if (c.t === 'calc') { const map = new Map(ctx0.map).set(c.id, c); if (!(c.e || []).length) throw new Error('算式還是空的，點上面的欄位開始。'); if (M.loops(c, map)) throw new Error('這個算式會繞回自己，換一欄試試。'); if (M.evaluate(c.e, () => 1) == null && M.evaluate(c.e, () => 2) == null) throw new Error('算式還沒寫完，檢查一下括號和符號。'); }
    if (!M.sumKinds(c).includes(c.s)) c.s = null; if (!['pick', 'tags'].includes(c.t)) delete c.opts; if (c.t !== 'calc') delete c.e; if (!['num', 'calc'].includes(c.t)) { delete c.f; delete c.d; } if (c.t !== 'date') delete c.m;
    // 換種類：把每一格原本的字讀成新的種類；單選會順便補上選項
    const turn = old && old.t !== c.t && old.t !== 'calc' ? rows.filter((r) => !M.isEmpty(M.raw(r, old))).map((r) => ({ id: r.id, patch: M.patchOf(c, c.t === 'calc' ? null : M.convert(M.text(r, old, ctx0), c)) })) : [];
    await s.save(sheetId, { data: { ['c_' + c.id]: M.pack(c) } }); if (turn.length) await s.many(turn); l.close(c.id);
  }), { kind: 'main' })] });
  const swap = async (d) => { const all = M.columns(sheet()), i = all.findIndex((x) => x.id === id), j = i + d; if (j < 1 || j >= all.length) return; all.splice(j, 0, all.splice(i, 1)[0]); const data = {}; all.forEach((x, n) => { if (x.id !== M.TITLE && x.o !== n) data['c_' + x.id] = { ...M.pack(x), o: n }; }); await s.save(sheetId, { data }, { force: true }); };
  const shift = (d) => swap(d).then(() => app.toast(d < 0 ? '往左移了一格' : '往右移了一格'), fail);
  const remove = async () => { if (!await app.stage.confirm({ title: '刪掉「' + old.n + '」？', text: used ? '這一欄有 ' + used + ' 格寫了東西，會一起不見。' : '這一欄還是空的。', ok: '刪掉', danger: true })) return; l.close(); const keep = M.pack(old); try { await s.save(sheetId, { data: { ['c_' + id]: null } }, { force: true }); app.toast('刪掉了', { action: { label: '復原', run: () => s.save(sheetId, { data: { ['c_' + id]: keep } }).catch(fail) } }); } catch (e) { fail(e); } };
  return l;
}
function optionList(c, l) {
  const all = M.options(c), put = (id, p) => { c.opts[id] = { ...c.opts[id], ...p }; l.redraw(); };
  const add = (el) => { const n = el.value.trim().slice(0, 24); if (!n) return; el.value = ''; c.opts ||= {}; if (all.length < 60 && !all.some((o) => o.n === n)) c.opts[M.sid(3)] = { n, t: 't' + (all.length % 8), o: Math.max(-1, ...all.map((o) => o.o ?? 0)) + 1 }; l.redraw(); };
  return h('div.so-fld', h('div.lb', '選項'), h('div.tb-optlist', all.map((o, i) => h('div', { key: o.id }, h('button.dot', { class: o.t, 'aria-label': '換「' + o.n + '」的顏色', onclick: () => put(o.id, { t: 't' + ((+(o.t || 't0').slice(1) + 1) % 8) }) }, h('i')), h('input', { value: o.n, maxlength: 24, 'aria-label': '選項的字', onchange: (e) => { const n = e.currentTarget.value.trim(); if (n) put(o.id, { n }); else e.currentTarget.value = o.n; } }),
    iconBtn('arrow-up', '往上', () => { all.splice(i - 1, 0, all.splice(i, 1)[0]); all.forEach((x, n) => { c.opts[x.id] = { ...c.opts[x.id], o: n }; }); l.redraw(); }, { disabled: !i }), iconBtn('x', '拿掉這個選項', () => { delete c.opts[o.id]; l.redraw(); }))),
    h('div.new', { key: 'new' }, h('span.dot', icon('plus', 15)), h('input', { placeholder: '新增選項', 'aria-label': '新增選項', maxlength: 24, enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(e.currentTarget); } }, onblur: (e) => add(e.currentTarget) }))));
}
function formulaBox(c, { nums, map, rows, ctx, key, setKey, l }) {
  c.e ||= []; const put = (...t) => { flush(); c.e.push(...t); l.redraw(); }, flush = () => { const n = parseFloat(key()); if (Number.isFinite(n)) c.e.push(n); setKey(''); };
  const one = rows.find((r) => nums.some((x) => typeof M.raw(r, x) === 'number')), out = one && c.e.length ? M.calc(one, c, ctx) : null;
  const K = (label, t, aria) => h('button', { onclick: () => put(...[].concat(t)), 'aria-label': aria || label }, label);
  if (!nums.length) return h('p.so-lead', '先新增一欄「數字」，才有東西可以算。');
  return h('div.so-fld.tb-calc', h('div.lb', '算式'), h('p.tb-formula.box', { 'aria-live': 'polite' }, M.formula(c.e, map) || h('span', '點選欄位與符號'), key() && ' ' + key()), one && out != null && h('p.hint', '試算：' + (one.title || '第一列') + ' = ' + M.num(out, c)),
    h('div.so-chips', nums.map((x) => h('button.so-chip', { key: x.id, onclick: () => put({ c: x.id }) }, x.n))),
    h('div.tb-keys', K('＋', '+', '加'), K('−', '-', '減'), K('×', '*', '乘'), K('÷', '/', '除'), K('（', '('), K('）', ')'), K('加總', 'sum('), K('平均', 'avg('), K('、', ',', '下一個'), h('span.tb-newopt', h('input', { inputmode: 'decimal', placeholder: '數字', 'aria-label': '打一個數字', maxlength: 12, value: key(), oninput: (e) => setKey(e.currentTarget.value), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); flush(); l.redraw(); } }, onblur: () => { flush(); l.redraw(); } })), iconBtn('backspace', '刪掉最後一個', () => { c.e.pop(); l.redraw(); }, { disabled: !c.e.length })));
}

// ---------- 怎麼看 ----------
/** 一條條件寫成一句話：「分類 是 吃的、用的」 */
export function sentence(w, ctx) {
  const c = ctx.map.get(w[0]); if (!c) return ''; const kind = M.OPS[c.t].find((o) => o[0] === w[1])?.[2], v = w[2];
  return c.n + ' ' + M.opLabel(c, w[1]) + (kind ? ' ' + (kind === 'opts' ? [].concat(v || []).map((x) => c.opts?.[x]?.n).filter(Boolean).join('、') : kind === 'who' ? [].concat(v || []).map((x) => ctx.people(x)).join('、') : kind === 'date' ? M.dateText(v) : kind === 'num' ? M.num(+v, c) : v) || '…' : '');
}
async function condition(app, ctx, was) {
  let w = was ? structuredClone(was) : null; const usable = ctx.cols.filter((c) => M.OPS[c.t]);
  if (!w) { const id = await app.stage.choose({ title: '選擇欄位', items: usable.map((c) => ({ id: c.id, icon: M.TYPES[c.t][1], title: c.n })) }); if (!id) return undefined; w = [id, M.OPS[ctx.map.get(id).t][0][0], null]; }
  const c = ctx.map.get(w[0]), l = app.stage.sheet({ title: c.n, body: (l) => { const kind = M.OPS[c.t].find((o) => o[0] === w[1])?.[2]; return [
    chips(M.OPS[c.t].map(([k, n]) => [k, n]), w[1], (k) => { const same = M.OPS[c.t].find((o) => o[0] === k)[2] === kind; w = [w[0], k, same ? w[2] : null]; l.redraw(); }, { label: '條件' }),
    kind && h('div.so-fld', { style: { marginTop: '20px' } }, kind === 'opts' ? h('div.tb-opts', M.options(c).map((o) => { const v = w[2] || [], on = v.includes(o.id); return h('button.so-chip.toned', { key: o.id, class: o.t, role: 'checkbox', 'aria-checked': on, onclick: () => { w[2] = on ? v.filter((x) => x !== o.id) : [...v, o.id]; l.redraw(); } }, on && icon('check'), o.n); }))
      : kind === 'who' ? pickPeople(app.room, w[2] || [], (ids) => { w[2] = ids; l.redraw(); }) : input({ value: w[2] ?? '', type: kind === 'date' ? 'date' : 'text', mode: kind === 'num' ? 'decimal' : undefined, label: '條件的值', placeholder: kind === 'num' ? '多少' : '什麼字', oninput: (t) => { w[2] = kind === 'num' ? M.readNum(t) : t; } }))
  ]; }, foot: () => [was && btn('拿掉', () => l.close(null), { kind: 'bad' }), btn('好了', () => { if (!M.ready(c, w)) { app.toast('條件還沒選好。'); return; } l.close(w); }, { kind: 'main' })] });
  return l.done;
}
/** 怎麼看：馬上套用在自己的畫面；「存成檢視」之後大家都有 */
export function viewPanel(app, { ctx, look, set, reset, changed, saveAs, saveBack, view, locked }) {
  const l = app.stage.sheet({ title: '檢視', full: true, body: (l) => {
    const x = look(), C = ctx(), byable = C.cols.filter((c) => ['pick', 'who', 'check', 'stars'].includes(c.t)), dated = C.cols.filter(M.canGroup), pics = C.cols.filter((c) => c.t === 'pic'), S = x.sort || [];
    return [
      segmented([['grid', '表格'], ['cards', '卡片'], ['lanes', '分欄']], x.k, (k) => { set({ k, by: k === 'lanes' ? x.by || byable[0]?.id : x.by, pic: k === 'cards' ? x.pic || pics[0]?.id : x.pic }); l.redraw(); }, { name: 'tbview', label: '樣子' }),
      x.k === 'lanes' && h('div.so-fld', h('div.lb', '依哪一欄分'), byable.length ? chips(byable.map((c) => [c.id, c.n]), x.by, (by) => { set({ by }); l.redraw(); }) : h('p.so-lead', '先新增一欄「單選」，才能分欄。')),
      x.k === 'cards' && pics.length > 0 && h('div.so-fld', h('div.lb', '封面'), chips([['', '無'], ...pics.map((c) => [c.id, c.n])], x.pic || '', (p) => { set({ pic: p || null }); l.redraw(); })),
      x.k === 'grid' && dated.length > 0 && h('div.so-fld', h('div.lb', '分組'), chips([['', '不分組'], ...dated.map((c) => [c.id, c.n])], x.g || '', (g) => { set({ g: g || null }); l.redraw(); })),
      h('div.so-fld', h('div.lb', '排序', null), h('div.so-chips', [...S.map(([id]) => C.map.get(id)).filter(Boolean), ...C.cols.filter((c) => c.t !== 'pic' && !S.some(([id]) => id === c.id))].map((c) => { const at = S.find(([id]) => id === c.id); return h('button.so-chip', { key: c.id, class: at && 'on', 'aria-pressed': !!at, onclick: () => { set({ sort: !at ? [...S, [c.id, 1]] : at[1] > 0 ? S.map((q) => (q === at ? [c.id, -1] : q)) : S.filter((q) => q !== at) }); l.redraw(); } }, at && icon(at[1] > 0 ? 'arrow-up' : 'arrow-down'), c.n); }))),
      h('div.so-fld', h('div.lb', '篩選'), list((x.where || []).map((w, i) => C.map.get(w[0]) && row({ key: i, icon: M.TYPES[C.map.get(w[0]).t][1], title: sentence(w, C), wrap: true, onclick: async () => { const r = await condition(app, C, w); if (r === undefined) return; set({ where: r ? x.where.map((q, j) => (j === i ? r : q)) : x.where.filter((q, j) => j !== i) }); l.redraw(); } })), row({ key: 'add', icon: 'plus', title: '新增條件', chevron: false, onclick: async () => { const r = await condition(app, C); if (r) { set({ where: [...(look().where || []), r] }); l.redraw(); } } }))),
      C.cols.length > 1 && h('div.so-fld', h('div.lb', '顯示欄位'), h('div.so-chips', C.cols.slice(1).map((c) => { const on = !x.hide?.[c.id]; return h('button.so-chip', { key: c.id, class: on && 'on', 'aria-pressed': on, onclick: () => { const hide = { ...x.hide }; if (on) hide[c.id] = 1; else delete hide[c.id]; set({ hide }); l.redraw(); } }, icon(on ? 'eye' : 'eye-off'), c.n); })))
    ];
  } });
  // 沒改就沒有底下的按鈕；改了才問要不要留給大家
  const feet = () => l.foot(changed() && [btn('還原', () => { reset(); l.redraw(); feet(); }), !locked && view() && btn('更新檢視', () => { l.close(); saveBack(); }), !locked && btn(view() ? '另存' : '存成檢視', () => { l.close(); saveAs(); }, { kind: view() ? 'ghost' : 'main' })]);
  const was = set; set = (p) => { was(p); feet(); }; feet();
  return l;
}

// ---------- 最上面放什麼 ----------
export function leadPanel(app, sheet, fail) {
  const C = M.context(sheet), kinds = M.leadKinds(C.cols), f = { title: sheet.title, lead: structuredClone(sheet.data.lead || null), hint: sheet.data.hint };
  const LB = { sum: '合計', left: '未完成', pick: '分布', next: '下一個日期' }, fit = { sum: (c) => ['num', 'calc'].includes(c.t), left: (c) => c.t === 'check', pick: (c) => c.t === 'pick', next: (c) => c.t === 'date' };
  const l = app.stage.sheet({ title: '表格設定', body: (l) => { const L = f.lead, able = L ? C.cols.filter(fit[L.t]) : []; return [
    field('名稱', input({ value: f.title, max: 60, placeholder: '輸入名稱', oninput: (t) => { f.title = t; } })),
    h('div.so-fld', h('div.lb', '置頂重點'), chips([['', '無'], ...kinds.map((k) => [k, LB[k]])], L?.t || '', (t) => { f.lead = t ? { t, c: C.cols.find(fit[t]).id } : null; l.redraw(); }), !kinds.length && h('p.hint', '需要數字、勾選、單選或日期欄。')),
    L && able.length > 1 && h('div.so-fld', h('div.lb', '欄位'), chips(able.map((c) => [c.id, c.n]), L.c, (c) => { f.lead = { t: L.t, c }; l.redraw(); })),
    L?.t === 'sum' && h('div.so-fld', h('div.lb', '對照'), chips([['', '無'], ...able.filter((c) => c.id !== L.c).map((c) => [c.id, c.n])], typeof L.of === 'string' ? L.of : '', (of) => { f.lead = { ...L, of: of || null }; l.redraw(); }), h('div.tb-fld2', input({ mode: 'decimal', label: '自己訂的目標', placeholder: '或輸入目標', value: typeof L.of === 'number' ? String(L.of) : '', oninput: (t) => { const n = M.readNum(t); if (n != null) f.lead = { ...f.lead, of: n }; else if (typeof f.lead.of === 'number') f.lead = { ...f.lead, of: null }; } })))
  ]; }, foot: () => [btn('儲存', app.run(async () => { const t = f.title.replace(/\s+/g, ' ').trim(); if (!t) throw new Error('還沒填名稱。'); const L = f.lead && Object.fromEntries(Object.entries(f.lead).filter(([, v]) => v != null)); try { await app.store.save(sheet.id, { title: t, data: { lead: L } }); l.close(); } catch (e) { fail(e); } }), { kind: 'main' })] });
}

// ---------- 匯入 ----------
const decode = (buf) => { const go = (e) => { try { return new TextDecoder(e, { fatal: true }).decode(buf); } catch { return null; } }; for (const [e, n] of [['utf-8', 'UTF-8'], ['big5', 'Big5'], ['gb18030', 'GBK']]) { const t = go(e); if (t != null) return [e, n, t]; } return ['utf-8', 'UTF-8', new TextDecoder().decode(buf)]; };
const ENC = [['utf-8', 'UTF-8'], ['big5', 'Big5'], ['gb18030', 'GBK'], ['shift_jis', 'Shift JIS']];
/** 匯入一頁：檔案或貼上 → 看過、改欄位 → 放進新表格（sheetId 空著）或接在這張後面。完成時 done(sheetId) */
export function importPage(app, { sheetId = null, text = '', done }) {
  const s = app.store; let buf = null, enc = 'utf-8', name = '', raw = text, table = [], head = true, plan = [], busy = 0;
  const sheet = () => sheetId && s.get(sheetId), read = () => { table = M.parseCSV(raw); if (table.length && !sheetId) head = table.length > 1 && guessHead(table); plan = setup(); };
  const guessHead = (t) => t[0].every(Boolean) && new Set(t[0]).size === t[0].length && !t[0].some((x) => M.readNum(x) != null || M.readDate(x));
  const body = () => (head ? table.slice(1) : table);
  const setup = () => {
    const w = table[0]?.length || 0, rows = body(), cols = sheet() ? M.columns(sheet()) : [], out = [];
    for (let i = 0; i < w; i++) { const n = (head ? table[0][i] : '') || '第 ' + (i + 1) + ' 欄', hit = cols.find((c) => c.n === n && c.t !== 'calc' && c.t !== 'pic' && c.t !== 'who' && !out.some((p) => p.to === c.id)); out.push({ i, n: n.slice(0, 20), to: hit ? hit.id : sheet() ? (i === 0 && !out.some((p) => p.to === M.TITLE) ? M.TITLE : 'new') : i === 0 ? M.TITLE : 'new', t: M.guess(rows.slice(0, 400).map((r) => r[i])) }); }
    return out.map((p, i) => (sheet() && p.to === M.TITLE && out.findIndex((q) => q.to === M.TITLE) !== i ? { ...p, to: 'new' } : p));
  };
  if (text) read();
  const v = app.stage.push((v) => {
    v.title('匯入表格', { sub: sheetId ? sheet()?.title : app.room.title });
    v.draw(() => {
      if (!table.length) { v.foot(); return [
        section(null, list(row({ icon: 'file-text', tone: 't6', title: '選擇檔案', sub: 'CSV、TSV 或文字檔', onclick: app.run(async () => { const [f] = await pick({ accept: '.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain' }); if (!f) return; if (f.size > 4e6) throw new Error('檔案太大了，先拆成 4 MB 以下。'); buf = await f.arrayBuffer(); const [e, , t] = decode(buf); enc = e; raw = t; name = f.name.replace(/\.\w+$/, ''); read(); if (!table.length) throw new Error('這個檔案裡沒有東西。'); v.redraw(); }) }))),
        section('或直接貼上', area({ rows: 6, tall: 320, label: '貼上表格', placeholder: '從試算表複製後貼上', oninput: (t) => { if (/[\n\t,]/.test(t)) { raw = t; read(); if (table.length > 1 || table[0]?.length > 1) v.redraw(); } } }))
      ]; }
      const rows = body(), cols = sheet() ? M.columns(sheet()) : [], use = plan.filter((p) => p.to), tmp = use.map((p) => (p.to === 'new' || !sheet() ? { id: 'x' + p.i, n: p.n, t: p.to === M.TITLE ? 'text' : p.t, f: p.t === 'num' ? money(rows, p.i) : '' } : structuredClone(cols.find((c) => c.id === p.to)))), show = rows.slice(0, 5); let bad = 0;
      for (const r of rows.slice(0, 2000)) use.forEach((p, i) => { if (r[p.i] && M.convert(r[p.i], tmp[i]) == null) bad++; });
      v.foot(btn(busy ? '匯入中…' : '匯入 ' + rows.length + ' 列', app.run(go), { kind: 'main', disabled: !!busy || !rows.length || !use.some((p) => p.to === M.TITLE) }));
      return [
        busy ? section(null, h('div.so-card', h('p', { style: { marginBottom: '12px' } }, '已匯入 ' + Math.round(busy * rows.length) + ' 列'), progress(busy, 1, { label: '匯入進度' }))) : null,
        section('預覽', { note: bad ? bad + ' 格無法辨識，會留空。' : null }, h('div.tb-preview', h('table', h('thead', h('tr', tmp.map((c, i) => h('th', { key: i, class: c.t === 'num' && 'num' }, c.n)))), h('tbody', show.map((r, k) => h('tr', { key: k }, use.map((p, i) => { const val = M.convert(r[p.i], tmp[i]); return h('td', { key: i, class: [tmp[i].t === 'num' && 'num', r[p.i] && val == null && 'bad'] }, val == null ? r[p.i] || '' : tmp[i].t === 'pick' ? h('span.so-tag', { class: tmp[i].opts[val].t }, tmp[i].opts[val].n) : M.text({ title: '', data: { [tmp[i].id]: val } }, tmp[i].id === M.TITLE ? { ...tmp[i], id: '_', t: 'text' } : tmp[i], { people: () => '' }) || (tmp[i].id === M.TITLE ? String(val) : '')); }))))))),
        section(null, list(row({ title: '首列為欄位名稱', end: toggle(head, (on) => { head = on; plan = setup(); v.redraw(); }, '首列為欄位名稱') }), buf && row({ title: '文字編碼', end: h('select.so-sel.tb-mini', { value: enc, 'aria-label': '編碼', onchange: (e) => { enc = e.currentTarget.value; raw = new TextDecoder(enc).decode(buf); read(); v.redraw(); } }, ENC.map(([k, n]) => h('option', { value: k }, n))) }))),
        section('欄位對應', list(plan.map((p) => row({ key: p.i, title: p.n, sub: rows.slice(0, 30).map((r) => r[p.i]).filter(Boolean).slice(0, 3).join('、') || '空的', end: h('select.so-sel.tb-mini', { value: p.to === 'new' ? 'new:' + p.t : p.to || '', 'aria-label': p.n + ' 放到哪裡', onchange: (e) => { const x = e.currentTarget.value; if (x.startsWith('new:')) { p.to = 'new'; p.t = x.slice(4); } else { if (x) for (const q of plan) if (q.to === x) { q.to = 'new'; } p.to = x || null; } v.redraw(); } },
          sheet() ? cols.filter((c) => !['calc', 'pic', 'who'].includes(c.t)).map((c) => h('option', { value: c.id }, '放進「' + c.n + '」')) : h('option', { value: M.TITLE }, '第一欄（名稱）'), ['text', 'num', 'date', 'pick', 'tags', 'check', 'stars', 'link'].map((t) => h('option', { value: 'new:' + t }, (sheet() ? '新的一欄：' : '') + M.TYPES[t][0])), h('option', { value: '' }, '不要')) }))))
      ];
    });
    v.guard(async () => !busy || app.stage.confirm({ title: '匯入還沒完成', text: '現在離開，剩下的不會繼續匯入。', ok: '離開' }));
  });
  const money = (rows, i) => { const t = rows.map((r) => r[i]).find((x) => /[^\d\s.,()\-−+%]/.test(x || '')) || ''; return /NT\$/.test(t) ? 'NT$' : /US\$/.test(t) ? 'US$' : /[¥￥]/.test(t) ? '¥' : /\$/.test(t) ? '$' : rows.some((r) => /%\s*$/.test(r[i] || '')) ? '%' : ''; };
  async function go() {
    const rows = body(), have = sheetId ? s.list('row', { parent: sheetId }).length : 0; if (rows.length + s.list('row').length > 5000) throw new Error('這個聊天室最多放 5000 列，現在已經有 ' + s.list('row').length + ' 列。');
    const base = sheet() ? M.columns(sheet()) : [], made = {}, target = []; let o = Math.max(0, ...base.map((c) => c.o ?? 0));
    for (const p of plan) { if (!p.to) continue; let c; if (p.to === M.TITLE) c = base[0] || { id: M.TITLE, n: p.n, t: 'text', o: 0 }; else if (p.to === 'new') c = { id: M.sid(), n: p.n, t: p.t, o: ++o, ...(p.t === 'num' ? { f: money(rows, p.i), s: 'sum' } : {}) }; else c = structuredClone(base.find((x) => x.id === p.to)); target.push([p.i, c]); if (p.to === 'new' || (!sheet() && p.to === M.TITLE) || c.opts) made[c.id] = c; }
    const pos = sheetId ? s.after(s.list('row', { parent: sheetId })) : 1024, out = rows.map((r, k) => { const patch = { parent: null, pos: pos + k * 1024, title: '', data: {} }; for (const [i, c] of target) { const val = M.convert(r[i], c); if (val == null) continue; if (c.id === M.TITLE) patch.title = String(val).slice(0, 120); else patch.data[c.id] = val; } return patch; });
    busy = .001; v.redraw.now();
    try {
      const data = Object.fromEntries(Object.values(made).map((c) => ['c_' + c.id, M.pack(c)])); let id = sheetId;
      if (id) { if (Object.keys(data).length) await s.save(id, { data }); } else { const cs = Object.values(made), lead = cs.find((c) => c.t === 'num') ? { t: 'sum', c: cs.find((c) => c.t === 'num').id } : null, p = s.add('sheet', { title: (name || '匯入的表格').slice(0, 60), pos: s.before(s.list('sheet')), data: { ...data, ...(lead && { lead }) } }); id = p.id; await p; }
      await s.many(out.map((patch) => ({ kind: 'row', patch: { ...patch, parent: id } })), (x) => { busy = x; if (v.alive) v.redraw(); });
      busy = 0; v.ask = null; if (v.alive) v.close(); app.toast('匯入 ' + rows.length + ' 列', have ? {} : {}); done?.(id);
    } catch (e) { busy = 0; if (v.alive) v.redraw(); throw e; }
  }
  return v;
}
export async function exportSheet(app, sheet, { cols, rows, all, allCols, ctx }) {
  const full = all.length === rows.length && cols.length === allCols.length; let use = [cols, rows];
  if (!full) { const k = await app.stage.choose({ title: '匯出範圍', items: [{ id: 'view', icon: 'eye', title: '目前檢視', sub: rows.length + ' 列、' + cols.length + ' 欄' }, { id: 'all', icon: 'table', title: '全部', sub: all.length + ' 列、' + allCols.length + ' 欄' }] }); if (!k) return; if (k === 'all') use = [allCols, all]; }
  const how = await app.stage.choose({ title: '匯出方式', items: [{ id: 'csv', icon: 'download', title: '存成 CSV', sub: '可用試算表開啟' }, { id: 'copy', icon: 'copy', title: '複製', sub: '貼到試算表' }] }); if (!how) return;
  if (how === 'copy') app.toast(await copy(M.toCSV(use[0], use[1], ctx, '\t')) ? '複製了 ' + use[1].length + ' 列' : '複製失敗，請改用 CSV。'); else await download('\uFEFF' + M.toCSV(use[0], use[1], ctx), (sheet.title || '表格').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.csv', 'text/csv;charset=utf-8');
}
