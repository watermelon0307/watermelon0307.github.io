// 編輯名片：上面一直看得到真的卡，下面分內容、外觀、設定。改了什麼上面馬上變；按儲存才送出去。
//   openCardEdit(stage, { id })
// 別台裝置改過同一張（rev 對不上）：先問要用哪一份，不會默默蓋掉。
import { h, icon, btn, iconBtn, textBtn, row, list, section, segmented, switchRow, chips, empty, waiting, broken, css, input, field, live } from '../social/kit.mjs';
import { rpc, cache, me, minor } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { pickFriends } from '../social/share.mjs';
import { FIELDS, CATS, PURPOSES, SEE, blank, say, purposeName, linkAsk } from './fields.mjs';
import { renderCard, THEMES, framed, frameKit, frameId, hold } from './render.mjs';
import { openField, photo } from './fieldedit.mjs';
import { thumbs } from './swap.mjs';
import { dropCard } from './card.mjs';
import { openFx, openMusic, openCSS, say as sayLook } from './looks.mjs';
await css(import.meta.url, './cards.css'); await css(import.meta.url, './edit.css');

/** 主色：都是低飽和、印得出來的顏色 */
const INKS = ['#6B7FA3', '#8E2F3C', '#5F7F72', '#B0716B', '#A98A4B', '#7A5C86', '#2F5D62', '#4A4E57'];
const keyOf = (d) => JSON.stringify([d.title, d.purpose, d.data.map((f) => [f.k, f.v, f.see]), d.look, d.see, d.see_ids, d.main, d.alias]);

export function openCardEdit(stage, o = {}) {
  let c = null, d = null, base = '', tab = 'data', error = null, gone = false, peek = null; const th = thumbs(108);
  return stage.push((v) => {
    v.title('編輯名片'); v.el.classList.add('ce-view');
    const top = h('div.ce-top', { hidden: true }), tabs = h('div.ce-tabs', { hidden: true }); v.head.after(top, tabs);
    const bar = live(tabs, () => segmented([['data', '內容'], ['look', '外觀'], ['set', '設定']], tab, (x) => { tab = x; bar(); v.body.scrollTop = 0; v.redraw(); }, { name: 'card-tab', label: '編輯名片' })); v.on(() => bar.stop());
    const face = me()?.avatar || '', dirty = () => d && keyOf(d) !== base;
    const take = (x) => { c = x; d = { title: x.title, purpose: x.purpose, data: x.data.map((f) => ({ ...f })), look: { ...x.look }, see: x.see, see_ids: x.see_ids || [], main: x.main, alias: x.alias }; base = keyOf(d); };
    const shown = () => ({ ...c, ...d, data: d.data.filter((f) => !blank(f.v)) });
    const draw = () => {
      if (!d) return; const x = shown();
      if (!peek) { peek = renderCard(x, { size: 'thumb', width: 156, now: true }); top.replaceChildren(h('button.ce-peek', { 'aria-label': '放大預覽', onclick: full }, peek)); top.hidden = tabs.hidden = false; } else peek.update(x);
      v.right(textBtn('儲存', store, { disabled: !dirty() })); v.redraw();
    };
    const load = async () => { try { const r = await rpc('card', { p_id: o.id }); if (!v.alive) return; error = null; if (r.gone || !r.mine) gone = true; else take(r); } catch (e) { error = e; } v.redraw(); draw(); };
    const send = async (rev) => {
      const r = await rpc('card_save', { p_id: c.id, p_card: { ...d, data: d.data.filter((f) => !blank(f.v)).map(({ k, v, see }) => ({ k, v, ...(see ? { see } : {}) })) }, p_rev: rev });
      if (r.stale) { const a = await stage.choose({ title: '其他裝置更新過', text: '這張名片在別的裝置改過。選擇要保留的內容。', items: [{ id: 'mine', title: '使用這次的修改' }, { id: 'new', title: '使用其他裝置的版本' }] }); if (a === 'mine') return send(r.card.rev); if (a === 'new') { take(r.card); return true; } return false; }
      take(r); return true;
    };
    const store = stage.run(async () => { if (await send(c.rev)) { stage.toast('已儲存'); draw(); } });
    v.guard(async () => {
      if (!dirty()) return true; const a = await stage.choose({ title: '尚未儲存', items: [{ id: 'save', title: '儲存並離開' }, { id: 'no', title: '不儲存', bad: true }] });
      if (a === 'no') return true; if (a !== 'save') return false; try { return await send(c.rev); } catch (e) { stage.fail(e); return false; }
    });
    // ---- 內容 ----
    const edit = (k, onclose) => { const f = d.data.find((x) => x.k === k) || { k }; openField(stage, { k, entry: f, alias: d.alias, face, onclose, save: (e) => { const i = d.data.findIndex((x) => x.k === k), y = { k, v: e.v, ...(e.see ? { see: e.see } : {}), ...(f.x ? { x: f.x } : ['now', 'hundred', 'sheet'].includes(k) ? { x: null } : {}) }; if (blank(e.v)) { if (i >= 0) d.data.splice(i, 1); } else if (i >= 0) d.data[i] = y; else d.data.push(y); draw(); } }); };
    const all = () => stage.push((w) => { w.title('全部欄位'); w.draw(() => CATS.map(([cat, t]) => { const l = Object.entries(FIELDS).filter(([k, f]) => f.cat === cat && !(k === 'now' && d.alias)); return l.length > 0 && section(t, { key: cat }, list(l.map(([k, f]) => one(k, f)))); })); });
    const one = (k, f) => { const x = d.data.find((y) => y.k === k); return row({ key: k, title: f.t, value: x && !blank(x.v) ? h('span.ce-v', x.see && icon('lock', 14), h('span.so-clip', { 'data-no-hans': '' }, say(k, x.v))) : '', onclick: () => edit(k) }); };
    const sort = async () => {
      const l = d.data.slice(); const s = stage.sheet({ title: '調整順序', full: l.length > 8, body: () => list(l.map((f, i) => row({ key: f.k, title: FIELDS[f.k]?.t || f.k, end: h('span', { style: { display: 'flex' } }, iconBtn('arrow-up', '上移', () => { l.splice(i - 1, 0, l.splice(i, 1)[0]); s.redraw(); }, { disabled: !i }), iconBtn('arrow-down', '下移', () => { l.splice(i + 1, 0, l.splice(i, 1)[0]); s.redraw(); }, { disabled: i === l.length - 1 })) }))), foot: btn('完成', () => s.close('ok'), { kind: 'main' }) });
      if ((await s.done) === 'ok') { d.data = l; draw(); }
    };
    const content = () => { const on = d.data.filter((f) => FIELDS[f.k] && !blank(f.v)), P = PURPOSES[d.purpose], rest = [...new Set([...P.ask, ...P.next])].filter((k) => !on.some((f) => f.k === k) && !(k === 'now' && d.alias));
      return [section('已放上', { key: 'on', more: on.length > 2 && { label: '排序', onclick: sort } }, on.length ? list(on.map((f) => one(f.k, FIELDS[f.k]))) : list(row({ title: '名字', onclick: () => edit('name') }))),
        rest.length > 0 && section('可以加上', { key: 'add' }, h('div.so-chips', rest.map((k) => h('button.so-chip', { key: k, onclick: () => edit(k) }, icon('plus'), FIELDS[k].t)))),
        section(null, { key: 'all' }, list(row({ title: '全部欄位', value: Object.keys(FIELDS).length + ' 種', onclick: all })))]; };
    // ---- 外觀 ----
    const look = (x) => { d.look = { ...d.look, ...x }; for (const k in x) if (x[k] == null) delete d.look[k]; draw(); };
    const frame = async () => {
      let FK; try { FK = await frameKit(); } catch (e) { stage.fail(e); return; }
      const lib = FK.library(), sets = [...new Map(lib.map((x) => [x.series, x])).keys()], names = Object.fromEntries((FK.SERIES || []).map((s) => [s.id, s.n || s.name])); let set = lib.find((x) => frameId(x) === d.look.frame)?.series || sets[0], n = 12;
      const s = stage.sheet({ title: '頭像框', full: true, right: d.look.frame && textBtn('移除', () => { look({ frame: null }); s.close(); }), body: () => { const l = lib.filter((x) => x.series === set); return [chips(sets.map((x) => [x, names[x] || l.find((y) => y.series === x)?.name.split('・')[0] || x]), set, (x) => { set = x; n = 12; s.redraw(); s.body.scrollTop = 0; }, { line: true, key: 'sets', label: '系列' }), h('div.ce-frames', { key: set }, l.slice(0, n).map((x) => { const id = frameId(x), el = h('span', { key: id, keep: true }, h('img', { alt: '' })); framed(id, '', 168).then((u) => { if (u) el.firstChild.src = u; }); return h('button', { key: id, 'aria-label': x.name, 'aria-pressed': d.look.frame === id, onclick: () => { look({ frame: id }); s.close(); } }, el); })), l.length > n && btn('更多', () => { n += 12; s.redraw(); }, { kind: 'text', block: true, key: 'm' })]; } });
    };
    const opt = (x) => { const n = { ...d.look.opt, ...x }; for (const k in n) if (!n[k]) delete n[k]; look({ opt: Object.keys(n).length ? n : null }); };
    const pickTheme = async (k) => { if (!d.look.layout) return look({ theme: k }); if (await stage.confirm({ title: '改用版型', text: '自由排版的內容會移除，儲存前仍可放棄修改。', ok: '改用' })) look({ theme: k, layout: null, back: null }); };
    const qrOn = async () => { if (d.look.opt?.qr) return opt({ qr: null }); if (!['public', 'link'].includes(d.see)) { if (minor()) return stage.toast('受保護的帳號，名片僅限好友查看'); if (!(await stage.confirm(linkAsk(d)))) return; d.see = 'link'; } opt({ qr: true }); };
    const background = async (e) => { const swap = async () => { const p = await photo(stage, 1600); if (p) look({ bg: { img: p.img, dim: d.look.bg?.dim || 0 } }); }; if (!d.look.bg?.img) return swap(); stage.menu(e.currentTarget, [{ icon: 'image', label: '更換圖片', run: swap }, { icon: 'trash', label: '移除', bad: true, run: () => look({ bg: null }) }]); };
    const style = () => { const cur = d.look.theme || 'mist', acc = d.look.accent || '';
      return [section('版型', { key: 'th' }, h('div.ce-themes', { role: 'radiogroup', 'aria-label': '版型' }, Object.entries(THEMES).map(([k, T]) => h('button', { key: k, role: 'radio', 'aria-checked': k === cur && !d.look.layout, onclick: () => pickTheme(k) }, th({ ...shown(), look: { ...d.look, theme: k, layout: null, back: null } }, undefined, k), h('b', T.name))))),
        section('主色', { key: 'ink' }, h('div.ce-inks', { role: 'radiogroup', 'aria-label': '主色' }, h('button.auto', { role: 'radio', 'aria-checked': !acc, 'aria-label': '預設', onclick: () => look({ accent: null }) }, '預設'), INKS.map((x) => h('button', { key: x, role: 'radio', 'aria-checked': acc.toLowerCase() === x.toLowerCase(), 'aria-label': x, style: { '--c': x }, onclick: () => look({ accent: x }) })), h('label.any', { class: acc && !INKS.some((x) => x.toLowerCase() === acc.toLowerCase()) && 'on', style: { '--c': acc || '#888888' } }, icon('palette', 18), h('input', { type: 'color', value: acc || '#6B7FA3', 'aria-label': '自訂顏色', onchange: (e) => look({ accent: e.currentTarget.value }) })))),
        section(null, { key: 'free' }, list(row({ title: '自由排版', value: d.look.layout ? '已使用' : '未使用', onclick: () => go(stage, 'studio', { card: shown(), onsave: (l, data, see) => { d.look = l; d.data = data; d.see = see; draw(); } }) }))),
        section(null, { key: 'pic' }, list(!d.look.layout && row({ key: 'bg', title: '背景圖', value: d.look.bg?.img ? '已設定' : '未設定', onclick: background }), row({ title: '頭像框', value: d.look.frame ? '已使用' : '未使用', onclick: frame }), row({ key: 'fx', title: '背景動態', value: sayLook(d.look).fx, onclick: () => openFx(stage, { v: d.look.fx, set: (x) => look({ fx: x }) }) }), row({ key: 'mu', title: '背景音樂', value: sayLook(d.look).music, onclick: () => openMusic(stage, { v: d.look.music, set: (x) => look({ music: x }) }) }),
          row({ key: 'qr', title: '二維碼', value: d.look.opt?.qr ? (['public', 'link'].includes(d.see) ? '已放上' : '未開放連結') : '未放上', onclick: qrOn }), row({ key: 'css', title: '自訂樣式', value: sayLook(d.look).css, onclick: () => openCSS(stage, { v: d.look.css, card: shown(), set: (x) => look({ css: x }) }) }), cur === 'araku' && !d.look.layout && row({ key: 'ft', title: '頁尾文字', value: d.look.opt?.foot ?? 'ANGEL.NET', onclick: async () => { const t = await stage.ask({ title: '頁尾文字', value: d.look.opt?.foot ?? 'ANGEL.NET', max: 20, raw: true }); if (t != null) opt({ foot: t }); } })))]; };
    // ---- 設定 ----
    const settings = () => [
      section(null, { key: 'a' }, list(row({ title: '名片名稱', value: d.title || '未命名', onclick: async () => { const t = await stage.ask({ title: '名片名稱', value: d.title, max: 24, placeholder: purposeName(d) }); if (t != null) { d.title = t; draw(); } } }),
        row({ title: '用途', value: purposeName(d), onclick: async () => { const p = await stage.choose({ title: '用途', value: d.purpose, items: Object.entries(PURPOSES).map(([k, x]) => ({ id: k, title: x.t })) }); if (p) { d.purpose = p; draw(); } } }))),
      section('誰可以看', { key: 'see', note: d.alias ? '另一個身分僅能以連結分享。' : minor() ? '受保護的帳號僅能給好友查看。' : '' }, list(Object.entries(SEE).filter(([k]) => (d.alias ? ['link', 'private'].includes(k) : !(minor() && ['public', 'link'].includes(k)))).map(([k, x]) => row({ key: k, title: x.t, sub: k === 'picked' && d.see === 'picked' && d.see_ids.length ? '已選 ' + d.see_ids.length + ' 位' : k === 'link' && d.alias ? '持連結可看' : x.s, checked: d.see === k, onclick: async () => { if (k === 'picked') { const l = await pickFriends(stage, { title: '指定好友', value: d.see_ids, max: 200 }); if (!l) return; d.see_ids = l; } d.see = k; draw(); } })))),
      section(null, { key: 'b', note: d.alias ? '他人不會看到你的帳號，檢舉仍會連回本人。' : '' }, list(!d.alias && switchRow({ key: 'main', title: '主要名片', sub: '顯示在好友資料頁', on: d.main, onchange: (x) => { if (!x && c.main) { stage.toast('請將另一張設為主要名片'); throw Object.assign(new Error(), { code: 'CANCEL' }); } d.main = x; draw(); } }),
        switchRow({ key: 'alias', title: '另一個身分', sub: '不顯示你的帳號', on: d.alias, onchange: (x) => { d.alias = x; if (x) { d.main = false; if (d.see === 'public') d.see = 'link'; else if (d.see !== 'link') d.see = 'private'; } else if (d.see === 'private') d.see = 'friends'; draw(); } }))),
      section(null, { key: 'x' }, list(row({ title: '版本紀錄', onclick: async () => { const { openPast } = await import('./history.mjs'); if (dirty()) { stage.toast('請先儲存修改'); return; } openPast(stage, { id: c.id }); } }), row({ title: '刪除名片', bad: true, onclick: async () => { if (await dropCard(stage, c)) { v.ask = null; v.close(); } } })))
    ];
    /** 整張攤開看；點哪一塊就改哪一欄 */
    const full = () => { let el = null; stage.push((w) => { w.title('預覽'); w.el.classList.add('cv-page'); w.draw(() => { el ||= renderCard(shown(), { size: 'full', onfield: (k) => { if (FIELDS[k]) edit(k, () => el.update(shown())); } }); return [h('p.so-note.ce-hint', { key: 'n' }, '點卡片上的內容即可編輯'), hold(el, 'div.cv-full', { key: 'c' })]; }); w.onShow(() => el?.update(shown())); }); };
    v.draw(() => {
      if (error) return broken(error, load); if (gone) return empty({ icon: 'id-card', title: '找不到這張名片', action: { label: '返回', kind: 'ghost', onclick: () => stage.back() } }); if (!d) return waiting();
      return h('div', { key: tab }, tab === 'data' ? content() : tab === 'look' ? style() : settings());
    });
    v.onShow(() => { if (d && !dirty()) load(); }); load();
  });
}
