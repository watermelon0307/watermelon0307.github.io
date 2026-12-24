// 問一題、改一題、改回答：直接寫在手冊的紙上。
import { h, btn, icon, area, toggle } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { keep } from '../merge.mjs';
import { cats, catOf, tones } from './book.mjs';
import { glyph, tray, addPhotos, openAsk } from './page.mjs';

/** x 是要改的那一題；沒有就是問新的。o：{ title, body, cat } 先填好的字 */
export function editAsk(app, x = null, o = {}) {
  const s = app.store, stage = app.stage, key = 'draft:mini.faq.' + app.room.id, old = !x && !o.title ? prefs.peek(key) : null, from = x ? { title: x.title, body: x.body, cat: catOf(x), pics: x.data.pics } : { ...o, ...old };
  const f = { title: from.title || '', body: from.body || '', cat: from.cat || '', pics: from.pics || [], tell: true }, start = JSON.stringify([f.title, f.body, f.cat, f.pics]), now = () => JSON.stringify([f.title, f.body, f.cat, f.pics]); let saved = false, err = '', fresh = '';
  return app.push((v) => {
    v.el.classList.add('faq-view'); v.title(x ? '改問題' : '問一個問題');
    v.guard(async () => {
      if (saved) return true;
      if (!x) { if (f.title.trim() || f.body.trim() || f.pics.length) { prefs.set(key, { title: f.title, body: f.body, cat: f.cat, pics: f.pics }); if (now() !== start) app.toast('草稿留著，下次接著寫'); } else if (prefs.peek(key)) prefs.set(key, null); return true; }
      return now() === start || stage.confirm({ title: '還沒有儲存', text: '現在離開，剛剛改的會不見。', ok: '不存了', cancel: '繼續改', danger: true });
    });
    const set = (k, val) => { f[k] = val; v.redraw(); }, add = addPhotos(app, () => f.pics, (l) => set('pics', l));
    v.draw(() => {
      const asks = s.list('ask'), hue = tones(asks), all = cats(asks).map(([c]) => c); if (f.cat && !all.includes(f.cat)) all.push(f.cat); if (fresh && !all.includes(fresh)) all.push(fresh);
      return h('div.faq-desk', { class: 'one' }, h('div.faq-sheet', { class: 'edit', key: 'p' }, h('section.faq-q', glyph('問', 'q'), h('div.tx', area({ value: f.title, max: 120, rows: 1, tall: 200, placeholder: '想問什麼', label: '問題', key: 't', oninput: (t) => { f.title = t.replace(/\n/g, ' '); if (err) { err = ''; v.redraw(); } } }), err && h('p.faq-err', { key: 'e', role: 'alert' }, err),
        area({ value: f.body, max: 1000, rows: 3, tall: 360, placeholder: '補充一下（可以不寫）', label: '補充說明', key: 'b', oninput: (t) => { f.body = t; } }), tray(app, f.pics, (l) => set('pics', l)), btn('放照片', add, { kind: 'text', icon: 'image-plus', key: 'pic' }))), h('p.faq-in', { id: 'faq-in' }, '放在哪一類')),
        h('section.faq-pick', { key: 'c' }, h('div', { role: 'radiogroup', 'aria-labelledby': 'faq-in' }, all.map((c) => h('button.faq-cat', { key: c, class: hue.get(c), role: 'radio', 'aria-checked': f.cat === c, 'data-no-hans': '', onclick: () => set('cat', f.cat === c ? '' : c) }, c)),
          h('button.faq-cat', { key: '+', class: 'new', onclick: async () => { const c = await stage.ask({ title: '新的分類', placeholder: all.length ? '最多 8 個字' : '像是「約吃飯」「規矩」', max: 8, ok: '好', allowEmpty: false }); if (c?.trim()) { fresh = c.trim(); set('cat', fresh); } } }, icon('plus', 16), all.length ? '新的' : '新的分類'))),
        !x && h('div.faq-tell', { key: 'tell' }, h('span', '發到聊天', h('small', '大家點卡片就能回答')), toggle(f.tell, (b) => set('tell', b), '發到聊天')));
    });
    const save = async () => {
      const title = f.title.replace(/\s+/g, ' ').trim(), data = { cat: f.cat || null, pics: f.pics.length ? f.pics : null }; if (!title) { err = '寫一下想問什麼。'; v.redraw.now(); v.body.scrollTo({ top: 0 }); return; }
      if (x) { if (await keep(app, x, { title, body: f.body.trim(), data }, (n) => '現在是「' + n.title + '」。')) { saved = true; v.close(); app.toast('改好了'); } return; }
      const y = await s.add('ask', { title, body: f.body.trim(), data }); saved = true; prefs.set(key, null); if (f.tell) app.share(y, ('問大家：' + title).slice(0, 60)).catch((e) => stage.fail(e));
      openAsk(app, y.id); setTimeout(() => stage.views.includes(v) && stage.pop(v), 340);
    };
    v.foot(btn(x ? '儲存' : '問大家', app.run(save), { kind: 'main' }));
  });
}
/** 改自己的回答 */
export function editReply(app, r) {
  const f = { body: r.body, pics: r.data.pics || [] }, start = JSON.stringify(f); let saved = false;
  return app.push((v) => {
    v.el.classList.add('faq-view'); v.title('改回答'); v.guard(() => saved || JSON.stringify(f) === start || app.stage.confirm({ title: '還沒有儲存', text: '現在離開，剛剛改的會不見。', ok: '不存了', cancel: '繼續改', danger: true }));
    const add = addPhotos(app, () => f.pics, (l) => { f.pics = l; v.redraw(); });
    v.draw(() => h('div.faq-desk', { class: 'one' }, h('div.faq-sheet', { class: 'edit', key: 'p' }, h('section.faq-a', glyph('答'), h('div.tx', area({ value: f.body, max: 6000, rows: 6, tall: 460, placeholder: '寫下你的回答', label: '回答', key: 'b', oninput: (t) => { f.body = t; } }), tray(app, f.pics, (l) => { f.pics = l; v.redraw(); }), btn('放照片', add, { kind: 'text', icon: 'image-plus', key: 'pic' }))))));
    v.foot(btn('儲存', app.run(async () => { if (!f.body.trim() && !f.pics.length) { app.toast('寫一點東西再存'); return; } await app.store.save(r.id, { body: f.body.trim(), data: { pics: f.pics.length ? f.pics : null } }); saved = true; v.close(); app.toast('改好了'); }), { kind: 'main' }));
  });
}
