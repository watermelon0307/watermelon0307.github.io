// 搬進來、搬出去：檔案、從試算表貼上、存成 CSV。
import { h, icon, btn, area, field, select, switchRow, copy, progress, row, list } from '../../social/kit.mjs';
import { pick, save, readText } from '../../social/media.mjs';
import { parse, make, guess } from './csv.mjs';
import { Sheet, newId } from './model.mjs';

/** 一格一格的字 → 每一列要存的值。沒有的選項一次加好 */
async function convert(sh, cols, table) {
  const need = new Map(), ask = (c, n) => { const m = need.get(c.id) || need.set(c.id, new Map()).get(c.id); if (!m.has(n) && m.size + c.opts.length < 100) m.set(n, null); return m.has(n) ? '?' + n : null; };
  const out = table.map((r) => { const v = {}; cols.forEach((c, i) => { if (!c) return; const x = sh.parse(c, r[i] ?? '', ask); if (x != null) v[c.id] = x; }); return v; });
  if (need.size) {
    const patch = {}; for (const [cid, m] of need) { const c = sh.col(cid), p = sh.newOpts(c, [...m.keys()]); Object.keys(p).forEach((k, i) => m.set([...m.keys()][i], k.split(':')[2])); Object.assign(patch, p); }
    await sh.put(patch, { force: true }); const real = (cid, x) => (typeof x === 'string' && x[0] === '?' ? need.get(cid)?.get(x.slice(1)) : x);
    for (const v of out) for (const cid of need.keys()) if (cid in v) v[cid] = Array.isArray(v[cid]) ? v[cid].map((x) => real(cid, x)).filter(Boolean) : real(cid, v[cid]);
  }
  return out;
}
/** 貼在表格上：從那一格往右、往下填；列不夠就加 */
export async function fill(ctx, table, rows, cols) {
  if (!table.length) return; const { app, sh } = ctx, cs = cols.slice(0, table[0].length); const vals = await convert(sh, cs, table), jobs = [];
  vals.forEach((v, i) => { if (rows[i]) { const p = {}; cs.forEach((c) => { if (c.t !== 'calc' && c.t !== 'pic') p[c.id] = v[c.id] ?? null; }); jobs.push([rows[i], p]); } }); const more = vals.slice(rows.length).filter((v) => Object.keys(v).length);
  ctx.remember(jobs.map(([r, p]) => [r, Object.fromEntries(Object.keys(p).map((k) => [k, k === 't' ? r.title : r.v[k] ?? null]))])); await ctx.many(jobs); if (more.length) await sh.bulk(more); app.toast('貼好 ' + (jobs.length + more.length) + ' 列');
}
export async function exportSheet(ctx) {
  const { app, sh } = ctx, rows = ctx.look().rows, cols = sh.cols.filter((c) => !ctx.st.hide.includes(c.id)), table = () => [cols.map((c) => c.n), ...rows.map((r) => cols.map((c) => sh.say(r, c, true)))], few = rows.length !== sh.rows.length;
  const how = await app.stage.choose({ title: '匯出' + (few ? '看得到的 ' : ' ') + rows.length + ' 列', items: [{ id: 'csv', icon: 'download', title: '存成 CSV 檔', sub: 'Excel、Numbers、Google 試算表都能開' }, { id: 'tsv', icon: 'copy', title: '複製', sub: '貼到試算表會自己分格' }] });
  if (how === 'csv') await save('\ufeff' + make(table()), (sh.item.title || '表格') + '.csv', 'text/csv'); if (how === 'tsv') app.toast((await copy(make(table(), '\t'))) ? '複製好了' : '這個瀏覽器不讓複製，改用存成檔案。');
}
/** 匯入：先看一眼每一欄被當成什麼，再放進來。into＝放進哪個表格（不給就是新的）。回傳表格 id */
export async function importSheet(app, into = null, ctx = null) {
  const stage = app.stage; let text = '', name = '', table = null, head = true, plan = [], step = 'pick', done = 0, n = 0;
  const read = (t) => { const x = parse(t).filter((r) => r.some(Boolean)); if (!x.length || !x[0].length) { stage.toast('裡面沒有看得懂的表格。'); return; } table = x.map((r) => r.slice(0, 40)); const first = table[0], rest = table.slice(1); head = rest.length > 0 && first.every((c) => c && !/^[\d.,$%]+$/.test(c)) && new Set(first).size === first.length; shape(); step = 'look'; l.title(into ? '放進「' + (into.item?.title || '表格') + '」' : '匯入'); l.redraw.now(); feet(); };
  const shape = () => { const rows = head ? table.slice(1) : table; plan = table[0].map((c, i) => { const title = head ? c.slice(0, 24) : '第 ' + (i + 1) + ' 欄', same = into && head ? into.cols.find((x) => x.n === c) : null; return { n: title || '第 ' + (i + 1) + ' 欄', t: guess(rows.slice(0, 400).map((r) => r[i] || '')), to: same?.id || null, i }; }); if (into && !plan.some((p) => p.to === 't')) plan[0].to = 't'; if (!into) { const t = plan.find((p) => p.t === 'text') || plan[0]; t.to = 't'; } };
  const kinds = [['text', '文字'], ['num', '數字'], ['one', '單選'], ['many', '多選'], ['date', '日期'], ['check', '勾選'], ['star', '評分'], ['link', '連結'], ['tally', '計數']];
  const choice = (p) => (p.to === 't' ? 't' : p.to ? 'to:' + p.to : p.t === 'skip' ? 'skip' : 'new:' + p.t);
  const l = stage.sheet({ title: into ? '匯入到「' + (into.item?.title || '表格') + '」' : '匯入表格', full: true, body: () => step === 'pick' ? [
    list(row({ icon: 'file-text', tone: 't6', title: '選一個檔案', sub: 'CSV、TSV 或純文字', onclick: async () => { const [f] = await pick({ accept: '.csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain' }); if (!f) return; if (f.size > 4e6) { stage.toast('檔案太大了，拆成幾個再匯入。'); return; } name = f.name.replace(/\.\w+$/, ''); read(await readText(f)); } })),
    h('div', { style: { height: '20px' } }), field('或從試算表複製，貼在這裡', area({ value: text, rows: 6, tall: 300, max: 2e6, placeholder: '書名\t作者\t狀態', label: '貼上表格', oninput: (t) => { text = t; feet(); } }))
  ] : step === 'look' ? [
    h('p.so-lead', (head ? table.length - 1 : table.length) + ' 列、' + plan.length + ' 欄。看一下每一欄對不對。'), h('div', { style: { height: '10px' } }), switchRow({ title: '第一列是欄位名稱', on: head, onchange: async (v) => { head = v; shape(); l.redraw(); } }),
    h('div.tbl-plan', plan.map((p) => h('div', { key: p.i }, h('span', h('b.so-clip', { 'data-no-hans': '' }, p.n), h('small.so-clip', { 'data-no-hans': '' }, (head ? table.slice(1) : table).map((r) => r[p.i]).filter(Boolean).slice(0, 3).join('、') || '都是空的')), select([['t', into ? '放進「' + into.cols[0].n + '」' : '每列的名稱'], ...(into ? into.cols.slice(1).filter((c) => c.t !== 'calc' && c.t !== 'pic').map((c) => ['to:' + c.id, '放進「' + c.n + '」']) : []), ...kinds.map(([v, t]) => ['new:' + v, into ? '新欄位：' + t : t]), ['skip', '不要這一欄']], choice(p), (v) => { if (v === 't') plan.forEach((q) => { if (q.to === 't') { q.to = null; } }); p.to = v === 't' ? 't' : v.startsWith('to:') ? v.slice(3) : null; p.t = v === 'skip' ? 'skip' : v.startsWith('new:') ? v.slice(4) : p.t; l.redraw(); }, { label: p.n + '放在哪裡' }))))
  ] : h('div.tbl-moving', h('b.so-num', done + ' / ' + n), progress(done, n || 1, { label: '匯入進度' })) });
  const feet = () => l.foot(step === 'pick' ? btn('下一步', () => read(text), { kind: 'main', block: true, disabled: !text.trim() }) : step === 'look' ? [btn('重選', () => { step = 'pick'; l.redraw.now(); feet(); }, { class: 'fit' }), btn('匯入 ' + (head ? table.length - 1 : table.length) + ' 列', app.run(run), { kind: 'main', disabled: !(head ? table.length - 1 : table.length) })] : null);
  async function run() {
    const rows = head ? table.slice(1) : table; if (!plan.some((p) => p.to === 't')) throw new Error('選一欄當作每一列的名稱。'); if (rows.length > 4000) throw new Error('一次最多 4000 列，拆成幾次匯入。');
    let sh = into; const mine = !into, made = {}, base = into ? Math.max(0, ...into.cols.filter((c) => c.id !== 't').map((c) => c.o)) : 0; plan.forEach((p, i) => { if (p.to || p.t === 'skip') return; const id = newId(); p.made = id; made['c:' + id] = { n: p.n, t: p.t, o: base + (i + 1) * 1024 }; });
    step = 'go'; n = rows.length; l.redraw.now(); feet();
    try {
      if (mine) { const t = plan.find((p) => p.to === 't'), x = await app.store.add('sheet', { title: (name || '匯入的表格').slice(0, 40), data: { 'c:t': { n: t.n }, ...made }, pos: app.store.after(app.store.list('sheet')) }); sh = new Sheet(app, x.id); } else if (Object.keys(made).length) await sh.put(made);
      const cols = plan.map((p) => sh.col(p.made || p.to)), vals = (await convert(sh, cols, rows)).filter((v) => Object.keys(v).length); await sh.bulk(vals, (k) => { done = k; l.redraw(); }); const id = sh.id; if (mine) sh.off(); l.close(id); app.toast('匯入 ' + vals.length + ' 列');
    } catch (e) { if (mine && sh) sh.off(); step = 'look'; l.redraw.now(); feet(); throw e; }
  }
  feet(); return (await l.done) ?? null;
}
