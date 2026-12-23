// 名片夾：收藏別人的名片，加自己的備註和資料夾。看到的永遠是現在的那一張；對方收回之後只剩名字，留著空的套子。
//   openKept(stage)
import { h, icon, btn, iconBtn, chips, finder, field, area, input, empty, waiting, broken, css, name } from '../social/kit.mjs';
import { rpc, cache, watch } from '../social/net.mjs';
import { cardBox } from './cards/art.mjs';
import { purposeOf } from './cards/words.mjs';
import { go } from '../social/go.mjs';

const box = cache('kept', 400000), NOTE = 200, FOLDER = 10;
/** 寫備註、放進資料夾。回傳新的 { note, folder, at }，沒改是 null */
export async function askNote(stage, id, kept, key) {
  let note = kept?.note || '', folder = kept?.folder || '', fresh = ''; const known = [...new Set([...(box.get()?.folders || []).map((f) => f.name), kept?.folder].filter(Boolean))];
  const s = stage.sheet({ title: '備註', focus: 'textarea', body: () => [
    field('備註', area({ value: note, max: NOTE, rows: 2, tall: 160, raw: true, placeholder: '在哪裡認識的、聊過什麼', oninput: (t) => { note = t; } }), { hint: '只有自己看得到', key: 'n' }),
    h('div.so-fld', { key: 'f' }, h('div.lb', '資料夾'), known.length > 0 && chips(known.map((x) => [x, x, 'folder']), folder, (x) => { folder = x || ''; s.redraw(); }, { off: true, label: '資料夾' }),
      h('div', { key: 'new', style: { marginTop: known.length ? '10px' : 0 } }, input({ value: fresh, max: FOLDER, raw: true, placeholder: known.length ? '新的資料夾' : '例如：同好、委託過的', label: '新的資料夾', oninput: (t) => { fresh = t; } })))
  ], foot: btn('儲存', stage.run(async () => { const r = await rpc('card_keep', { p_id: id, p_data: { note, folder: fresh.trim() || folder, key } }); s.close(r.kept); }), { kind: 'main', block: true }) });
  const r = await s.done; return r && typeof r === 'object' ? r : null;
}

export async function openKept(stage) {
  await css(import.meta.url, './cards.css');
  let d = box.get(), error = null, only = '', q = '', turn = 0, wide = false;
  return stage.push((v) => {
    const pick = () => ({ ...(only.startsWith('f:') ? { folder: only.slice(2) } : only ? { purpose: only.slice(2) } : {}), ...(q.trim() ? { q: q.trim() } : {}) }), plain = () => !only && !q.trim();
    const load = async () => {
      const t = ++turn; try { const r = await rpc('kept', { p_only: pick() }); if (t !== turn || !v.alive) return; if (plain()) box.set(r); d = r; error = null; } catch (e) { if (t !== turn) return; error = e; } if (v.alive) v.redraw();
    };
    const more = stage.run(async () => { const t = turn, r = await rpc('kept', { p_before: d.cards.at(-1).n, p_only: pick() }); if (t !== turn || !v.alive) return; d = { ...r, cards: [...d.cards, ...r.cards] }; v.redraw(); });
    let wait = 0; const find = (t) => { q = t; clearTimeout(wait); wait = setTimeout(load, 260); v.redraw(); };
    const off = stage.run(async (x) => { await rpc('kept_drop', { p_n: x.n }); d = { ...d, total: d.total - 1, cards: d.cards.filter((y) => y.n !== x.n) }; v.redraw(); stage.toast('拿掉了', { action: { label: '復原', run: stage.run(async () => { await rpc('kept_drop', { p_n: x.n, p_back: true }); await load(); }) } }); load(); });
    const note = async (x) => { const k = await askNote(stage, x.id, x); if (k) { Object.assign(x, k); v.redraw(); load(); } };
    const act = (x, el) => stage.menu(el, x.gone ? [{ icon: 'trash', label: '拿掉', bad: true, run: () => off(x) }] : [{ icon: 'pencil', label: '備註與資料夾', run: () => note(x) }, { icon: 'trash', label: '拿掉', bad: true, run: () => off(x) }]);
    const leaf = (x) => h('div.pc-k', { key: x.n, class: x.gone && 'gone' }, h('button.pc-k-c', { 'aria-label': x.gone ? x.name + '，已收回' : purposeOf(x.purpose).name + '，' + x.name, onclick: (e) => (x.gone ? act(x, e.currentTarget) : go(stage, 'card', { id: x.id })), oncontextmenu: (e) => { e.preventDefault(); act(x, e.currentTarget); } },
      x.gone ? h('span.pc-k-e', { key: 'e' }, h('b', name(x.name)), h('small', '已收回')) : cardBox(x.card, { w: wide ? 196 : 150, h: 236, mini: true, class: 'pc-lift', key: 'c' })),
      h('div.pc-k-t', h('p', { class: !x.note && 'none' }, x.gone ? purposeOf(x.purpose).name : x.note || name(x.by || x.name)), iconBtn('more', '更多', (e) => act(x, e.currentTarget))));
    const see = new ResizeObserver(() => { const w = v.el.clientWidth > 640; if (w !== wide) { wide = w; v.redraw(); } }); see.observe(v.el); v.on(() => see.disconnect());
    v.title('名片夾');
    v.draw(() => {
      if (!d) return error ? broken(error, load) : waiting();
      if (!d.total) return empty({ icon: 'bookmark', title: '還沒有收藏的名片', text: '看到喜歡的名片，按右上角的書籤收進來。' });
      const tabs = [['', '全部 ' + d.total], ...d.folders.map((f) => ['f:' + f.name, f.name, 'folder']), ...Object.keys(d.purposes).sort((a, b) => d.purposes[b] - d.purposes[a]).map((k) => ['p:' + k, purposeOf(k).name])];
      return h('div.pc-kept', { key: 'kept' }, d.total > 8 && finder({ value: q, placeholder: '名字、備註', oninput: find }), tabs.length > 2 && h('div.pc-tabs', { key: 'tabs' }, chips(tabs, only, (x) => { only = x; load(); v.redraw(); }, { line: true, label: '分類' })),
        d.cards.length ? h('div.pc-ks', { key: 'ks' }, d.cards.map(leaf)) : h('p.so-note', { key: 'none', style: { textAlign: 'center', padding: '40px 0' } }, '這裡沒有符合的名片'), d.more && h('div', { key: 'more', style: { textAlign: 'center', padding: '20px 0 0' } }, btn('再看 24 張', more, { kind: 'soft', small: true })));
    });
    load(); v.on(watch(['home'], load).stop); v.on(() => clearTimeout(wait)); v.onShow(load);
  });
}
