// 周邊的帳：這個月、今年、全部花了多少；每位推角、每部作品、每種周邊各花多少；運費與退款；預算；自己填的匯率；記進既有的歲序簿。
// 計算都在 money.mjs（有測試）。寫進歲序簿一定先問，寫過的記在 x.book，不會寫第二次。
import { h, icon, iconBtn, btn, row, list, section, field, input, segmented, select, empty, time, css } from '../social/kit.mjs';
import { den, home, goods, asGood, person, cpName, nothing, ghost, colorOf } from './made.mjs';
await Promise.all([css(import.meta.url, './oshi.css'), css(import.meta.url, './goods.css')]);
import { MONEY, tally, into, used, show, spent, paid, readMoney, within } from './money.mjs';

const nameOfWho = (k) => { if (!k) return '沒有指定'; const p = person(k); return p ? cpName(p) : /^[0-9a-f-]{36}$/.test(k) ? '已刪除的推角' : k; };
const shift = (span, n) => { if (span.length === 4) return String(+span + n); const d = new Date(+span.slice(0, 4), +span.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
const say = (span) => (!span ? '全部' : span.length === 4 ? span + ' 年' : +span.slice(0, 4) + ' 年 ' + +span.slice(5, 7) + ' 月');

export function openCosts(stage) {
  return stage.push((v) => {
    const today = time.dayKey(); let L = null, span = today.slice(0, 7), by = 'who', open = false; v.title('周邊花費').right(iconBtn('settings', '預算與匯率', () => setup(stage, L.id))); home('goods').then((l) => { L = l; v.redraw(); });
    v.draw(() => {
      if (!L) return null; const l = den.list(L.id), all = goods(), bud = l['x.bud'] || {}, rate = l['x.rate'] || {}, rows = tally(all, span), main = bud.cur || tally(all)[0]?.cur || 'TWD', one = into(rows, main, rate), mode = !span ? 'all' : span.length === 4 ? 'y' : 'm';
      if (!all.some(paid)) return nothing({ art: ghost(['M28 18h64v84l-8-6-8 6-8-6-8 6-8-6-8 6-8-6-8 6z', 'M40 38h40M40 52h40M40 66h22']), title: '還沒有花費', action: { label: '新增周邊', onclick: async () => (await import('./goods.mjs')).openEdit(stage) } });
      const cap = mode === 'y' ? bud.y : mode === 'm' ? bud.m : 0, u = used(one.sum, cap), own = rows.find((r) => r.cur === main), future = (mode === 'm' && span >= today.slice(0, 7)) || (mode === 'y' && span >= today.slice(0, 4));
      // 換算成主要幣別再分組；沒填匯率的不混進來，另外列
      const conv = (r) => (r.cur === main ? 1 : Number(rate[r.cur]) || 0), group = (k) => { const m = new Map(); for (const r of rows) { const c = conv(r); if (c) for (const [key, n] of r[k]) m.set(key, (m.get(key) || 0) + Math.round(n * c * 100)); } return [...m].map(([key, n]) => [key, n / 100]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]); };
      const parts = group(by), top = parts[0]?.[1] || 1, shown = open ? parts : parts.slice(0, 7), sum = (k) => rows.reduce((s, r) => s + Math.round(r[k] * conv(r) * 100), 0) / 100, wait = all.filter((g) => paid(g) && within(g, span) && !g.book && spent(g)?.all > 0);
      return [
        segmented([['m', '月'], ['y', '年'], ['all', '全部']], mode, (x) => { span = x === 'm' ? (span.length === 4 && span !== today.slice(0, 4) ? span + '-12' : today.slice(0, 7)) : x === 'y' ? (span || today).slice(0, 4) : ''; open = false; v.redraw(); }, { label: '期間', key: 'seg', name: 'gc-span' }),
        h('div.gc-top', { key: 'top' }, mode !== 'all' && h('div.gc-when', iconBtn('chevron-left', '往前', () => { span = shift(span, -1); v.redraw(); }), h('span', say(span)), iconBtn('chevron-right', '往後', () => { span = shift(span, 1); v.redraw(); }, { disabled: future })),
          h('p.gc-sum', h('i', MONEY[main][0]), h('b', show(one.sum, main, { sign: false }))),
          u != null && h('div.gc-bud', h('span.bar', { class: u > 1 && 'over' }, h('i', { style: { width: Math.min(100, u * 100) + '%' } })), h('small', h('span', u > 1 ? '超出 ' + show(one.sum - cap, main) : '還有 ' + show(cap - one.sum, main)), h('span', '預算 ' + show(cap, main)))), u == null && mode !== 'all' && btn('設定預算', () => setup(stage, L.id), { small: true })),
        mode === 'y' ? year(all, span, main, rate, (m) => { span = m; v.redraw(); }) : null,
        one.miss.length || rows.some((r) => r.cur !== main) ? section('外幣', { key: 'fx' }, h('div.so-list.flat', rows.filter((r) => r.cur !== main).map((r) => row({ key: r.cur, title: MONEY[r.cur][1], sub: r.n + ' 件', value: show(r.all, r.cur), end: rate[r.cur] ? h('small.gc-fx', '≈ ' + show(r.all * rate[r.cur], main)) : h('small.gc-fx.go', '填匯率'), onclick: () => setup(stage, L.id) })))) : null,
        parts.length ? h('div.gc-by', { key: 'by' }, segmented([['who', '推角'], ['series', '作品'], ['type', '種類']], by, (x) => { by = x; open = false; v.redraw(); }, { label: '分組', name: 'gc-by', key: 'bys' }), h('div.gc-bars', shown.map(([k, n], i) => { const p = by === 'who' && k && person(k); return h('div', { key: k || '-' }, h('b', { 'data-no-hans': '' }, by === 'who' ? nameOfWho(k) : k || (by === 'series' ? '沒有填作品' : '其他')), h('em', show(n, main)), h('span', h('i', { style: { width: Math.max(1.5, n / top * 100) + '%', ...(p ? { background: colorOf(p) } : by === 'who' ? { background: '#A9B4C2' } : {}) } }))); })), parts.length > 7 && btn(open ? '收起' : '全部 ' + parts.length + ' 項', () => { open = !open; v.redraw(); }, { small: true, class: 'gd-more' })) : rows.length ? null : empty({ small: true, key: 'e', title: mode === 'm' ? '這個月沒有花費' : '這段時間沒有花費' }),
        rows.length ? h('dl.gd-facts', { key: 'sum' }, [['周邊', sum('goods')], ['運費', sum('ship')], ['退款與轉讓', -sum('back')]].filter((x) => x[1]).map(([k, n]) => h('div', { key: k }, h('dt', k), h('dd', show(n, main)))), h('div', { key: 'n' }, h('dt', '件數'), h('dd', rows.reduce((s, r) => s + r.n, 0) + ' 筆'))) : null,
        list(rows.blank ? row({ key: 'blank', icon: 'circle-alert', title: '沒有填價格', value: rows.blank + ' 件', onclick: () => some(stage, '沒有填價格', all.filter((g) => paid(g) && within(g, span) && !spent(g))) }) : null, rows.undated ? row({ key: 'und', icon: 'calendar', title: '沒有購買日', value: rows.undated + ' 件', onclick: () => some(stage, '沒有購買日', all.filter((g) => paid(g) && !g.since)) }) : null, row({ key: 'book', icon: 'book-open', title: '記進歲序簿', value: wait.length ? wait.length + ' 筆未記' : '都記好了', onclick: () => book(stage, wait) }))
      ];
    });
    v.on(den.on(() => v.redraw()));
  });
}
/** 十二個月的長條：點一下到那個月 */
function year(all, y, main, rate, go) {
  const sums = Array.from({ length: 12 }, (_, i) => { const k = y + '-' + String(i + 1).padStart(2, '0'); return [k, into(tally(all, k), main, rate).sum]; }), top = Math.max(...sums.map((x) => x[1])), now = time.dayKey().slice(0, 7); if (top <= 0) return null; const best = sums.findIndex((x) => x[1] === top);
  return h('div.gc-year', { key: 'yr' }, sums.map(([k, n], i) => h('button', { key: k, disabled: k > now, onclick: () => go(k), 'aria-label': i + 1 + ' 月 ' + show(n, main) }, h('span', i === best && h('em', show(n, main, { sign: false })), h('i', { class: k === now && 'now', style: { height: n > 0 ? Math.max(3, n / top * 100) + '%' : '0' } })), h('small', i + 1))));
}
function some(stage, title, l) { return stage.push((v) => { v.title(title); const ids = l.map((g) => g.id); v.draw(() => h('div.so-list', ids.map((id) => den.item(id)).filter(Boolean).map((i) => row({ key: i.id, title: h('span', { 'data-no-hans': '' }, i.title), sub: i.f.type || '', onclick: async () => (await import('./goods.mjs')).openEdit(stage, { id: i.id }) })))); v.on(den.on(() => v.redraw())); }); }

/** 預算與匯率 */
function setup(stage, id) {
  return stage.push((v) => {
    const l = den.list(id), b = l['x.bud'] || {}, rate = { ...(l['x.rate'] || {}) }, seen = [...new Set(goods().map((g) => g.cur))]; let cur = b.cur || seen[0] || 'TWD', m = b.m ? String(b.m) : '', y = b.y ? String(b.y) : '', err = {}; for (const k in rate) rate[k] = String(rate[k]); v.title('預算與匯率');
    v.draw(() => [h('div.so-fld', { key: 'cur' }, h('label', '主要幣別'), select(Object.entries(MONEY).map(([k, x]) => [k, x[1]]), cur, (x) => { cur = x; v.redraw(); }, { label: '主要幣別' })), h('div.oe-two', { key: 'b' }, field('每月預算', input({ value: m, mode: 'decimal', max: 12, raw: true, placeholder: '不設定', oninput: (t) => { m = t; } }), { error: err.m }), field('每年預算', input({ value: y, mode: 'decimal', max: 12, raw: true, placeholder: '不設定', oninput: (t) => { y = t; } }), { error: err.y })),
      seen.some((k) => k !== cur) ? section('匯率', { key: 'r', note: '自己填，不會自動更新' }, h('div.gc-rate', seen.filter((k) => k !== cur).map((k) => h('label', { key: k }, h('span', '1 ' + MONEY[k][1]), h('i', '＝'), input({ value: rate[k] || '', mode: 'decimal', max: 10, raw: true, placeholder: '0', label: '1 ' + MONEY[k][1] + '等於幾' + MONEY[cur][1], oninput: (t) => { rate[k] = t; } }), h('span', MONEY[cur][1]))))) : null]);
    v.foot(btn('儲存', stage.run(async () => { const a = readMoney(m), c = readMoney(y); err = { ...(Number.isNaN(a) ? { m: '輸入數字' } : {}), ...(Number.isNaN(c) ? { y: '輸入數字' } : {}) }; if (err.m || err.y) { v.redraw(); return; } const r = {}; for (const k in rate) { const n = Number(String(rate[k]).normalize('NFKC')); if (rate[k] && !(n > 0 && n < 1e6)) { stage.toast(MONEY[k][1] + '的匯率要填數字'); return; } if (n > 0 && k !== cur) r[k] = n; } await den.putList({ id, 'x.bud': { cur, ...(a ? { m: a } : {}), ...(c ? { y: c } : {}) }, 'x.rate': Object.keys(r).length ? r : null }); v.close(); }), { kind: 'main', block: true }));
  });
}

// ---------- 歲序簿 ----------
const agent = () => { try { return window.top.YWLedgerAgent; } catch { return window.YWLedgerAgent; } };
/** 寫進既有的帳本。金額是新臺幣；外幣用自己填的匯率換算，原本的金額寫在備註 */
export async function writeBook(l, main, rate) {
  const add = agent()?.add; if (!add) throw Object.assign(new Error('歲序簿還沒準備好，重新打開 WARMTH 再試一次。'), { code: 'LOCAL' }); let n = 0;
  for (const g0 of l) {
    const g = den.item(g0.id) && asGood(den.item(g0.id)); if (!g || g.book) continue; const s = spent(g), k = g.cur === main ? 1 : Number(rate[g.cur]) || 0; if (!s || s.all <= 0 || !k) continue;
    const rec = await add({ type: 'expense', amount: Math.round(s.all * k) / 100, cat: 'shopping', item: [...g.name].slice(0, 60).join(''), note: [...['周邊', g.type, g.who && nameOfWho(g.who), g.cur !== main && '原價 ' + show(s.all / 100, g.cur)].filter(Boolean).join('・')].slice(0, 200).join(''), date: g.since || time.dayKey() });
    if (!rec) throw Object.assign(new Error('這台裝置存不進歲序簿，空間可能不夠。'), { code: 'LOCAL' }); await den.put({ id: g.id, 'x.book': { t: rec.id, n: rec.no, a: s.all } }); n++;
  }
  return n;
}
async function book(stage, l) {
  if (!l.length) { stage.toast('都記好了'); return; } const L = den.list((await home('goods')).id), main = L['x.bud']?.cur || 'TWD', rate = L['x.rate'] || {}, bk = agent()?.currency?.() || 'TWD', can = l.filter((g) => g.cur === main || Number(rate[g.cur]) > 0), off = new Set();
  if (bk !== main) { stage.toast('歲序簿用' + (MONEY[bk]?.[1] || bk) + '，先把主要幣別改成一樣'); return; }
  if (!can.length) { stage.toast('先填匯率，才知道要記多少'); return; }
  const amount = (g) => Math.round(spent(g).all * (g.cur === main ? 1 : Number(rate[g.cur]))) / 100, left = () => can.filter((g) => !off.has(g.id)), foot = () => btn('記下 ' + left().length + ' 筆', () => s.close('ok'), { kind: 'main', block: true, disabled: !left().length });
  const s = stage.sheet({ title: '記進歲序簿', full: can.length > 6, body: () => [h('p.so-note', { key: 'n' }, '記成「購物」支出，每件只記一次。' + (l.length > can.length ? '有 ' + (l.length - can.length) + ' 件外幣沒有匯率，這次不記。' : '')), h('div.gc-total', { key: 't' }, h('span', '合計'), h('b', show(left().reduce((x, g) => x + Math.round(amount(g) * 100), 0) / 100, main))), h('div.so-list.flat', { key: 'l' }, can.map((g) => h('button.so-row', { key: g.id, role: 'checkbox', 'aria-checked': !off.has(g.id), onclick: () => { off.has(g.id) ? off.delete(g.id) : off.add(g.id); s.redraw(); s.foot(foot()); } }, h('span.so-row-x', h('b', { 'data-no-hans': '' }, g.name), h('small', g.since || '沒有購買日，記在今天')), h('span.so-row-v', show(amount(g), main)), h('span.so-check', icon('check')))))], foot: null }); s.foot(foot());
  if ((await s.done) !== 'ok') return; try { const n = await writeBook(left(), main, rate); stage.toast('歲序簿記下 ' + n + ' 筆'); } catch (e) { stage.fail(e); }
}
export async function bookOne(stage, id) { const g = asGood(den.item(id)); if (g.book) { stage.toast('已經記過了，歲序簿第 ' + g.book.n + ' 筆'); return; } if (!paid(g) || !(spent(g)?.all > 0)) { stage.toast('先填價格，才能記進去'); return; } return book(stage, [g]); }
