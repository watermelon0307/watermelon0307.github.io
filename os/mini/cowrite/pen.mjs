// 寫字的那一頁：上面看得到前面怎麼結尾，下面直接接著寫。草稿一直留在這台裝置，關掉再開還在。
import { h, iconBtn, btn, input } from '../../social/kit.mjs';
import { uid, pid } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';
import { price, runAction } from '../../social/actions.mjs';
import { count, num } from './words.mjs';
import { deal } from './ideas.mjs';

const MARKS = [['「」', '引號', '「', '」'], ['『』', '雙引號', '『', '』'], ['……', '刪節號', '……', ''], ['——', '破折號', '——', ''], ['＊＊＊', '換場', '\n＊＊＊\n', '']];
const box = (key) => 'cowrite:' + uid() + ':' + key;
export const draftOf = (key) => vault.get('kv', box(key)).catch(() => null);
/** o：{ key 草稿的名字, w 哪一本, title, sub, lead() 前面的樣子, min, max, most 伺服器最多收幾個字, value, name 標題欄 { value, hint }, hint, ok, save(字, 標題), check() 送出前再看一次, marks 要不要標點, look 外觀 } */
export function write(app, o) {
  const { store: s, stage } = app, most = o.most || 12000;
  return app.push((v) => {
    let text = o.value || '', name = o.name?.value || '', sent = false, pen = 0, t = 0, can = false, ver = o.item && s.get(o.item)?.ver; v.title(o.title, { sub: o.sub }); v.el.classList.add('cowrite-pen', ...(o.look ? [o.look] : []));
    const el = h('textarea.cowrite-area', { keep: true, value: text, rows: 6, maxlength: most, placeholder: o.hint || '從這裡接下去', 'aria-label': o.title, 'data-no-hans': '', autocapitalize: 'off', spellcheck: 'false', oninput: () => { text = el.value; grow(); kept(); v.redraw(); } });
    const title = o.name && h('input.cowrite-name', { keep: true, value: name, maxlength: 60, placeholder: o.name.hint, 'aria-label': o.name.hint, 'data-no-hans': '', autocomplete: 'off', enterkeyhint: 'next', oninput: () => { name = title.value; kept(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); el.focus(); } } });
    const grow = () => { const y = v.body.scrollTop; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; v.body.scrollTop = y; };
    const flush = () => { clearTimeout(t); t = 0; if (sent) return; if (text === (o.value || '') && name === (o.name?.value || '')) vault.del('kv', box(o.key)); else vault.set('kv', box(o.key), { t: text, n: name, at: Date.now() }); };
    const kept = () => { if (!t) t = setTimeout(flush, 500); if (o.w && Date.now() - pen > 9e4) { pen = Date.now(); s.mark(o.w.id, 'pen', { k: o.key.slice(0, 40) }).catch(() => {}); } };
    const put = (a, b = '') => { const i = el.selectionStart, j = el.selectionEnd, mid = el.value.slice(i, j); el.setRangeText(a + mid + b, i, j, 'end'); if (b) el.selectionStart = el.selectionEnd = i + a.length + mid.length; el.focus(); el.dispatchEvent(new Event('input')); };
    const send = app.run(async () => {
      const body = text.replace(/\s+$/, ''), n = count(body); if (!n && !o.bare) { app.toast('還沒有字'); return; } const no = await o.check?.(body, name.trim()); if (no) { app.toast(no); v.redraw(); return; } const now = o.item && s.get(o.item); if (now && now.ver !== ver && now.editor !== pid()) { ver = now.ver; if (!(await stage.confirm({ title: '剛剛有人改過這裡', text: app.room.nameOf(now.editor) + '在你寫的時候存了新的版本。照你的存，他的還能在「以前的版本」找到。', ok: '照我的存', cancel: '先不要' }))) return; } el.disabled = true;
      try { await o.save(body, name.trim()); sent = true; vault.del('kv', box(o.key)); v.close(true); } finally { el.disabled = false; }
    });
    const link = () => { const i = el.selectionStart, j = el.selectionEnd, mid = el.value.slice(i, j).trim(), l = o.links(); if (mid && !/[[\]\n]/.test(mid)) { put('[[', ']]'); return; } if (!l.length) { put('[[', ']]'); return; } let q = ''; const find = input({ value: '', placeholder: '連到哪一條，沒有的也可以直接寫', label: '連到哪一條', oninput: (x) => { q = x.trim(); m.redraw(); } }), use = (x) => { m.close(); put('[[' + x + ']]'); }, m = stage.sheet({ title: '連到另一條', body: () => [h('div.cowrite-set', find), h('div.cowrite-first', [...(q && !l.includes(q) ? [q] : []), ...l.filter((x) => !q || x.includes(q)).slice(0, 40)].map((x) => h('button', { key: x, onclick: () => use(x), 'data-no-hans': '' }, x)))] }); };
    const ideas = () => { let l = deal(); const x = stage.sheet({ title: '抽一張', body: () => h('div.cowrite-slips', l.map(([k, y], i) => h('p', { key: k + y, style: { '--r': (i % 2 ? .7 : -.6) + 'deg' } }, h('small', k), y))), foot: () => btn('再抽一次', () => { l = deal(l); x.redraw(); }, { icon: 'refresh', block: true }) }); };
    const polish = app.run(async () => { const i = el.selectionStart, j = el.selectionEnd, all = i === j, from = all ? Math.max(0, text.length - 600) : i, part = text.slice(from, all ? text.length : j).slice(0, 600); if (count(part) < 4) { app.toast('先寫一點再潤色'); return; } const r = await runAction(stage, 'polish', { title: '潤色', about: count(part) + ' 個字', payload: { text: part, tone: 'story' } }); if (!r?.text || !v.alive) return; const ok = await stage.confirm({ title: '換成這樣？', text: r.text, ok: '換上去', cancel: '留原來的' }); if (!ok) return; el.setRangeText(r.text, from, from + part.length, 'end'); el.dispatchEvent(new Event('input')); });
    v.draw(() => {
      const n = count(text), low = o.min && n < o.min, over = o.max && n > o.max; v.el.classList.toggle('over', !!over);
      v.foot(h('div.cowrite-bar', o.marks === false ? null : o.links ? h('div.m', h('button.w', { onpointerdown: (e) => e.preventDefault(), onclick: link }, '連結'), h('button.w', { onpointerdown: (e) => e.preventDefault(), onclick: () => put('**', '**') }, '重點')) : h('div.m', MARKS.map(([a, label, x, y]) => h('button', { key: a, 'aria-label': label, onpointerdown: (e) => e.preventDefault(), onclick: () => put(x, y) }, a === '＊＊＊' ? '＊' : a))), h('div.t', iconBtn('lightbulb', '抽一張靈感', ideas), can && iconBtn('wand', '潤色', polish))),
        h('div.cowrite-send', h('span', { role: 'status' }, h('b', { class: [low && 'low', over && 'over'] }, num(n)), low ? h('small', '再 ' + (o.min - n) + ' 個字') : over ? h('small', '多了 ' + (n - o.max) + ' 個字') : h('small', o.max ? '最多 ' + o.max + ' 字' : '字')), btn(o.ok || '接上去', send, { kind: 'main', disabled: !!(low || over || (!n && !o.bare)) })));
      return [o.lead ? h('div.cowrite-lead', { key: 'lead' }, o.lead()) : null, title ? h('div', { key: 'name' }, title) : null, h('div', { key: 'text' }, el), o.after ? h('div', { key: 'after' }, o.after(v)) : null];
    });
    v.on(s.on(() => { if (o.w && !s.get(o.w.id) && s.loaded === true) { app.toast('這一本被刪掉了，草稿還留著'); v.close(); } else v.redraw(); })); v.on(() => { flush(); if (pen && o.w) s.mark(o.w.id, 'pen', null).catch(() => {}); }); const hide = () => { if (document.hidden) flush(); }; document.addEventListener('visibilitychange', hide); v.on(() => document.removeEventListener('visibilitychange', hide));
    queueMicrotask(async () => { const d = await draftOf(o.key); if (!v.alive) return; if (d && !text && (d.t || d.n)) { el.value = text = d.t || ''; if (title) title.value = name = d.n || ''; app.toast('接著上次的草稿'); v.redraw(); } else if (d && d.t && d.t !== text) app.toast('有一份還沒存的草稿', { action: { label: '換成草稿', run: () => { el.value = text = d.t; if (title) title.value = name = d.n || name; grow(); v.redraw(); } } }); grow(); if (matchMedia('(pointer: fine)').matches) el.focus({ preventScroll: true }); if (text || o.lead) requestAnimationFrame(() => { v.body.scrollTop = v.body.scrollHeight; }); });
    price('polish').then((p) => { if (p != null && v.alive) { can = true; v.redraw(); } }, () => {});
  });
}
