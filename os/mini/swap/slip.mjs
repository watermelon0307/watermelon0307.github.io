// 寫一份清單：就寫在那張索引卡上。一行一個名字，下面一句為什麼選它。寫到一半離開，下次還在。
import { h, icon, btn, iconBtn, area, input, field } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { KINDS, called, frozen, host, kindOf, link, look, say, theme } from './deal.mjs';
import { sub } from './card.mjs';

const key = (id) => 'draft:swap:' + id, some = (it) => (it.t || '').trim();
/** 草稿裡寫了幾樣 */
export const draftOf = (id) => (prefs.peek(key(id))?.items || []).filter(some).length;
const TYPES = { anime: '動畫', manga: '漫畫', novel: '小說', series: '影集', film: '電影', game: '遊戲', drama: '廣播劇', music: '音樂' };

export function openSlip(app, id, target, sealed) {
  const { store: s, stage } = app, r0 = s.get(id), l0 = look(app, r0), old = l0.mine; let busy = false;
  const start = old ? { items: old.data.items, body: old.body } : prefs.peek(key(id)) || {}, seq = { n: 0 }, wrap = (it) => ({ ...it, id: 'i' + ++seq.n });
  const st = { items: (start.items || []).map(wrap), body: start.body || '' }; if (!st.items.length) st.items.push(wrap({ k: 'work', t: '' }));
  const pure = () => st.items.filter(some).map(({ k, t, by, n, u, s: sort }) => Object.fromEntries(Object.entries({ k, t: t.replace(/\s+/g, ' ').trim(), by: (by || '').trim(), n: (n || '').trim(), u, s: sort }).filter(([, x]) => x)));
  return app.page((v) => {
    const max = () => s.get(id)?.data.n || 5, keep = () => { if (!old) { const items = pure(); prefs.set(key(id), items.length || st.body.trim() ? { items, body: st.body } : null, 900); } }, up = () => { keep(); v.redraw(); };
    const at = (i, x) => v.inner.querySelectorAll('.swap-card li')[i]?.querySelector(x)?.focus();
    const add = (x) => { if (st.items.length >= max()) { app.toast(`每份最多 ${max()} 樣`); return; } st.items.push(wrap({ k: st.items.at(-1)?.k || 'work', t: '', ...x })); up(); v.redraw.now(); if (!x) at(st.items.length - 1, 'input'); };
    const move = (i, d) => { const [x] = st.items.splice(i, 1); st.items.splice(i + d, 0, x); up(); };
    const library = stage.run(async () => {
      const m = await import('../../den/lib/works.mjs'), room = max() - st.items.filter(some).length; if (room < 1) { app.toast(`每份最多 ${max()} 樣`); return; }   // 坑單是另一個功能，用到才載
      const got = await m.pickWorks(stage, { max: room }); if (!got?.length) return;
      st.items = [...st.items.filter(some), ...got.map((w) => wrap({ k: w.kind === 'music' ? 'song' : w.kind === 'novel' ? 'book' : 'work', s: TYPES[w.kind] || '', t: w.title, by: w.creator || '', u: w.link || '' }))].slice(0, max()); up();
    });
    const more = (it) => { const d = { by: it.by || '', u: it.u || '' }, [, , , , ask] = kindOf(it.k); let bad = ''; const sh = stage.sheet({ title: it.t || '多寫一點', body: () => [field(ask, input({ id: 'swap-by', key: 'b', value: d.by, max: 40, raw: true, oninput: (x) => { d.by = x; } }), { key: 'f1' }), field('連結（可以不放）', input({ id: 'swap-u', key: 'u', value: d.u, max: 300, mode: 'url', raw: true, placeholder: '貼上網址', oninput: (x) => { bad = ''; d.u = x; } }), { key: 'f2', error: bad })],
      foot: (c) => [btn('好了', () => { const u = link(d.u); if (u === null) { bad = '這不像網址。'; sh.redraw.now(); return; } it.by = d.by; it.u = u; c.close(); up(); }, { kind: 'main' })] }); };
    const done = stage.run(async () => {
      const items = pure(); if (busy || !items.length) return; busy = true;
      try {
        if (old) await s.save(old.id, { body: st.body.trim(), data: { items } }); else { await s.add('pick', { parent: id, body: st.body.trim(), data: { items } }); prefs.set(key(id), null, 50); }
        await s.sync().catch(() => {}); v.close(); sealed?.();   // 我這份一到，對方那份就打開了：先拿回來再關
      } finally { busy = false; }
    });
    v.right(iconBtn('library', '從我的坑單挑', library)); if (!old) v.on(() => keep());
    v.draw(() => {
      const r = s.get(id), l = r && look(app, r); if (!r || frozen(app)) { v.foot(); return h('div.so-empty', h('h2', '這一輪已經收掉了')); }
      if (old && l.open && l.step !== 'late') { v.foot(); return h('div.so-empty', h('h2', '袋子已經拆開了'), h('p', '兩邊都到齊了，清單不能再改。')); }
      const to = l.pair ? called(app, app.room.people.find((p) => !p.me)?.id) : l.all ? '大家' : called(app, target), n = st.items.filter(some).length; v.title(say`給${to}的片單`, { sub: theme(app, r) });
      v.foot(btn(old ? '放回袋子裡' : '放進袋子', done, { kind: 'main', disabled: !n, key: 'go' }));
      return [h('article.swap-card.edit', { key: 'card' }, h('header', h('b', { 'data-no-hans': '' }, say`${called(app, app.me)}給${to}`), h('time', `${n} / ${max()}`)), h('h2', { 'data-no-hans': '' }, theme(app, r)),
        h('ol', st.items.map((it, i) => { const [, name, glyph] = kindOf(it.k); return h('li', { key: it.id }, iconBtn(glyph, `這是${name}，換一種`, (e) => stage.menu(e.currentTarget, KINDS.map(([k, label, g]) => ({ icon: g, label, on: k === it.k, run: () => { it.k = k; if (k !== 'work') it.s = ''; up(); } }))), { key: 'k' }),
          h('div.tx', input({ key: 't', value: it.t, max: 60, enter: 'next', raw: true, label: `第 ${i + 1} 樣的名字`, placeholder: ['想推給他的第一樣', '再來呢', '還有嗎'][i] || '名字', oninput: (x) => { it.t = x; up(); }, onenter: () => { if (i === st.items.length - 1) add(); else at(i + 1, 'input'); } }),
            (it.by || it.s || it.u) && h('small', { key: 'by' }, [sub(it), host(it.u)].filter(Boolean).join('，')),
            area({ key: 'n', value: it.n || '', max: 160, rows: 1, tall: 160, label: `為什麼選${it.t || '它'}`, placeholder: '為什麼選它', oninput: (x) => { it.n = x; keep(); } })),
          iconBtn('more', '更多：' + (it.t || `第 ${i + 1} 樣`), (e) => stage.menu(e.currentTarget, [{ icon: 'feather', label: it.by || it.u ? '改作者、連結' : '寫作者、放連結', run: () => more(it) }, i > 0 && { icon: 'arrow-up', label: '往上移', run: () => move(i, -1) }, i < st.items.length - 1 && { icon: 'arrow-down', label: '往下移', run: () => move(i, 1) }, st.items.length > 1 && { icon: 'trash', label: '拿掉', bad: true, run: () => { const x = st.items.splice(i, 1)[0]; up(); app.toast('拿掉了', { action: { label: '放回來', run: () => { st.items.splice(i, 0, x); up(); } } }); } }]), { key: 'm' })); })),
        st.items.length < max() ? h('button.more', { key: 'more', onclick: () => add() }, icon('plus'), `再放一樣（還可以放 ${max() - st.items.length} 樣）`) : null,
        area({ key: 'ps', value: st.body, max: 600, rows: 2, tall: 260, label: '寫在最後', placeholder: '最後想跟他說什麼，可以不寫', oninput: (x) => { st.body = x; keep(); } })),
        !l.pair && h('p.swap-say', { key: 'say' }, l.all ? '拆開之後，群組裡的人都看得到。' : '拆開之後，群組裡的人都看得到誰寫給誰。')];
    });
  });
}
