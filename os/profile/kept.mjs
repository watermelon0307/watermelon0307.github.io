// 名片夾：收下與交換來的名片，照時間、用途、標籤翻；對方改版時自己決定留哪一個樣子；收回的只剩夾子上的名字。
//   openKept(stage)            名片夾
//   openKeptOne(stage, { id }) 夾子裡的一張：備註、標籤、跟著更新、新舊兩個樣子
//   openSwaps(stage)           等我回、等對方回的交換
import { h, icon, btn, iconBtn, row, list, section, finder, chips, segmented, switchRow, empty, waiting, broken, name, nameOf, time, css } from '../social/kit.mjs';
import { rpc, cache, watch } from '../social/net.mjs';
import { faces } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { PURPOSES } from './fields.mjs';
import { renderCard, hold } from './render.mjs';
import { thumbs, withOwner, answer, decline, takeBack } from './swap.mjs';
import { saveImage, report } from './card.mjs';
await css(import.meta.url, './cards.css');

const who = (k) => (k.who ? nameOf(k.who) : '');
const month = (at) => { const d = new Date(at), n = new Date(); return (d.getFullYear() === n.getFullYear() ? '' : d.getFullYear() + ' 年 ') + (d.getMonth() + 1) + ' 月'; };

export function openKept(stage) {
  const box = cache('kept', 1800000); let d = null, items = [], q = '', pick = '', error = null, busy = false, more = false, asked = 0, timer = 0, off = false; const th = thumbs();
  return stage.push((v) => {
    v.title('名片夾', { big: true }); v.on(() => clearTimeout(timer));
    const opts = (before) => ({ ...(q.trim() ? { q: q.trim() } : {}), ...(pick.startsWith('p:') ? { purpose: pick.slice(2) } : pick.startsWith('t:') ? { tag: pick.slice(2) } : {}), ...(before ? { before } : {}), n: 40 });
    const load = async (next, keep) => {   // keep：從一張名片回來、或背景更新時，原本看到第幾張就重讀到第幾張，不會縮回第一頁
      const n = ++asked; busy = true;
      try {
        const known = await faces.known(), get = (before) => rpc('card_kept', { p_opts: { ...opts(before), known } }), r = await get(next && items.at(-1)?.at); while (keep && r.more && r.items.length < items.length) { const x = await get(r.items.at(-1).at); if (!x.items.length) break; r.items.push(...x.items); r.more = x.more; }
        await faces.fill(r.items.map((x) => x.who).filter(Boolean)); if (!v.alive || n !== asked) return;
        d = r; items = next ? [...items, ...r.items.filter((x) => !items.some((y) => y.id === x.id))] : r.items; more = r.more; error = null; off = false; if (!next && !q && !pick) box.set({ ...r, items: r.items.slice(0, 24) });
      } catch (e) { if (n !== asked || !v.alive) return; const old = !d && e.code === 'NET' && box.get(); if (old) { d = old; items = old.items; more = false; off = true; } else if (!d) error = e; else if (e.code === 'NET') off = true; else stage.fail(e); }
      busy = false; v.redraw();
    };
    const filter = (x) => { pick = x || ''; load(); v.redraw(); };
    v.body.addEventListener('scroll', () => { if (more && !busy && v.body.scrollHeight - v.body.scrollTop - v.body.clientHeight < 700) load(true); }, { passive: true });
    const one = (k) => h('button.kp-one', { key: k.id, onclick: () => openKeptOne(stage, { id: k.id }) }, k.state === 'gone' ? h('span.kp-gone', '已收回') : th(withOwner(k.card, k.who), 'span.cv-th', k.id), k.changed && h('span.new', '有更新'), h('b.so-clip', name(k.name)), h('small.so-clip', k.note || (who(k) && who(k) !== k.name ? who(k) : PURPOSES[k.purpose]?.t || '')));
    v.draw(() => {
      if (error) return broken(error, load); if (!d) return waiting();
      if (!d.total) return empty({ icon: 'id-card', title: '名片夾是空的', text: '收藏或交換的名片會放在這裡。', action: { label: '交換名片', icon: 'repeat', onclick: () => go(stage, 'cardswaps') } });
      const tabs = [...Object.keys(PURPOSES).filter((k) => d.purposes[k]).map((k) => ['p:' + k, PURPOSES[k].t]), ...d.tags.map((t) => ['t:' + t.t, name(t.t)])], out = []; let m = '';
      for (const k of items) { const x = month(k.at); if (x !== m) { m = x; out.push(h('h2.kp-mon', { key: 'm' + x }, x)); out.push([]); } out.at(-1).push(one(k)); }
      return [off && h('p.cv-tip', { key: 'off' }, icon('cloud-off', 15), '離線中，顯示上次的內容'), d.total > 6 && finder({ value: q, placeholder: '搜尋名片', oninput: (t) => { q = t; clearTimeout(timer); timer = setTimeout(load, 260); } }),
        d.total > 4 && tabs.length > 1 && h('div.kp-filter', { key: 'f' }, chips([['', '全部'], ...tabs], pick, filter, { line: true, label: '篩選' })),
        out.map((x, i) => (Array.isArray(x) ? h('div.kp-grid', { key: 'g' + i }, x) : x)), !items.length && h('p.so-note', { style: { textAlign: 'center', padding: '40px 0' } }, busy ? '搜尋中…' : '沒有符合的名片')];
    });
    v.onShow(() => load(false, true)); v.on(watch(['cards'], () => load(false, true), { live: 180000, poll: 90000 })); load();
  });
}

export function openKeptOne(stage, { id }) {
  let k = null, error = null, el = null, side = 'old';
  return stage.push((v) => {
    v.title('名片'); v.el.classList.add('cv-page');
    const shown = () => ({ ...(side === 'new' && k.fresh ? k.fresh : k.card), ...(k.who && { owner: k.who }) });   // 沒有另外放頭像的卡用主人的頭像，新舊兩個樣子都要
    // 還不是好友：跟伺服器再要一次這張卡，裡面有加好友要用的聯絡資料；好友的話，那一頁自己會換成好友頁
    const contact = stage.run(async () => { const o = k.state === 'ok' ? (await rpc('card', { p_id: k.card.id })).owner : null; await go(stage, 'person', { id: k.who.id, person: o?.state && o.state !== 'friend' ? o : undefined }); });
    const load = async () => { try { const r = await rpc('card_kept', { p_opts: { id } }); if (!v.alive) return; k = r.gone ? { gone: true } : r; error = null; if (k.card) { el ? el.update(shown()) : (el = renderCard(shown(), { size: 'full' })); } } catch (e) { error = e; } v.redraw(); };
    const set = async (p) => { k = await rpc('card_kept_set', { p_id: id, p_patch: p }); if (k.card) { side = 'old'; el?.update(shown()); } v.redraw(); };
    const drop = async () => { if (!(await stage.confirm({ title: '移出名片夾', text: '備註與標籤會一起刪除，無法復原。', ok: '移出', danger: true }))) return; try { await rpc('card_kept_drop', { p_ids: [id] }); stage.toast('已移出名片夾'); v.close(); } catch (e) { stage.fail(e); } };
    const tags = async () => { const t = await stage.ask({ title: '標籤', label: '用頓號或空白分開，最多 6 個', value: (k.tags || []).join('、'), max: 80, placeholder: '例：漫展、同好' }); if (t != null) try { await set({ tags: [...new Set(t.split(/[、,，\s]+/).filter(Boolean))].slice(0, 6) }); } catch (e) { stage.fail(e); } };
    const note = async () => { const t = await stage.ask({ title: '備註（僅自己可見）', value: k.note, max: 300, multi: true, placeholder: '例：漫展第二天認識' }); if (t != null) try { await set({ note: t }); } catch (e) { stage.fail(e); } };
    const menu = (e) => stage.menu(e.currentTarget, [k.state === 'ok' && { icon: 'image', label: '存成圖片', run: () => saveImage(stage, k.card) }, k.who && { icon: 'user', label: '聯絡名片', run: contact }, k.state === 'ok' && { icon: 'flag', label: '檢舉', run: () => report(stage, { ...k.card, owner: k.who }) }, { icon: 'trash', label: '移出名片夾', bad: true, run: drop }]);
    v.draw(() => {
      if (error) return broken(error, load); if (!k) return waiting(); if (k.gone) { v.right(); return empty({ icon: 'id-card', title: '名片夾裡沒有這張' }); }
      v.right(iconBtn('more', '更多', menu)); v.foot(k.changed ? [btn('保留當時的', stage.run(async () => { await set({ take: 'old' }); stage.toast('已保留當時的版本'); })), btn('換成新的', stage.run(async () => { await set({ take: 'new' }); stage.toast('已換成新的版本'); }), { kind: 'main' })] : null);
      const mine = section(null, { key: 'me' }, list(row({ title: '備註', value: k.note || '未填寫', onclick: note }), row({ title: '標籤', value: k.tags.join('・') || '未設定', onclick: tags }), k.state === 'ok' && switchRow({ key: 'follow', title: '跟隨對方更新', on: k.follow, onchange: (x) => set({ follow: x }) }), row({ title: k.via === 'swap' ? '交換日期' : '收藏日期', value: time.fullDate(k.at), chevron: false })));
      if (k.state === 'gone') return [h('div', { key: 'gone', style: { width: '196px', margin: '18px auto 26px' } }, h('div.kp-gone', '已收回')), h('div.cd-cap', { key: 'n' }, h('h2', name(k.name)), h('p', '對方已收回或刪除')), mine];
      return [k.changed && h('div.kp-vs', { key: 'vs' }, segmented([['old', '收下時'], ['new', '現在']], side, (x) => { side = x; el.update(shown()); v.redraw(); }, { name: 'kept-vs', label: '比較版本' })), hold(el, 'div.cv-full', { key: 'card' }), mine];
    });
    v.on(watch(['cards'], load, { live: 180000, poll: 120000 })); load();
  });
}

export function openSwaps(stage) {
  let l = null, error = null; const th = thumbs(92);
  return stage.push((v) => {
    v.title('交換名片');
    const load = async () => { try { l = (await rpc('card_swaps')).items; error = null; } catch (e) { if (!l) error = e; else stage.fail(e); } if (v.alive) v.redraw(); };
    const start = async () => { const { pickFriends } = await import('../social/share.mjs'); const f = await pickFriends(stage, { title: '和誰交換', one: true }); if (!f) return; const { offer } = await import('./swap.mjs'); if (await offer(stage, { id: f[0] })) load(); };
    const one = (s) => h('div.sw-one', { key: s.id }, h('button', { 'aria-label': '看這張名片', onclick: () => s.card && go(stage, 'card', { id: s.card.id }) }, s.card ? th(withOwner(s.card, s.who), 'span.cv-th', s.id) : h('span.kp-gone', '已收回')), h('div.x', h('b', name(nameOf(s.who))), h('p', s.note || (s.dir === 'in' ? '想和你交換名片' : '等待對方回覆')), h('p', time.ago(s.at)),
      h('div.acts', s.dir === 'in' ? [btn('回一張', async () => { if (await answer(stage, s)) load(); }, { small: true, kind: 'soft' }), btn('略過', stage.run(async () => { await decline(stage, s); load(); }), { small: true, kind: 'text' })] : btn('收回', async () => { if (await takeBack(stage, s)) load(); }, { small: true }))));
    v.draw(() => {
      if (error) return broken(error, load); if (!l) return waiting(); v.foot(l.length ? btn('遞出名片', start, { kind: 'main', block: true, icon: 'repeat' }) : null);
      if (!l.length) return empty({ icon: 'repeat', title: '沒有進行中的交換', action: { label: '遞出名片', onclick: start } });
      const a = l.filter((s) => s.dir === 'in'), b = l.filter((s) => s.dir !== 'in');
      return [a.length > 0 && section('等你回覆', { key: 'in' }, h('div.so-list', a.map(one))), b.length > 0 && section('已遞出', { key: 'out' }, h('div.so-list', b.map(one)))];
    });
    v.onShow(load); v.on(watch(['cards'], load, { live: 120000, poll: 45000 })); load();
  });
}
