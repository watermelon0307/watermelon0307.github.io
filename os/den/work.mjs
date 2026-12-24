// 一部作品和我：封面與書目、看到哪裡、幾顆星、一句話、進度日記，還有哪些朋友也有。
// 朋友的那一部也是這一頁（他的進度和公開的日記），底下是「加進我的坑單」。
import { h, icon, btn, iconBtn, field, input, area, switchRow, list, empty, waiting, broken, css, name, nameOf, avatar } from '../social/kit.mjs';
import { rpc, uuid, maybe, prefs } from '../social/net.mjs';
import { mediaURL } from '../social/media.mjs';
import { shareCard } from '../social/share.mjs';
import { go } from '../social/go.mjs';
import * as store from './lib/store.mjs';
import { kindName, stateName, statusText, countable, unitName, unitOf, num, dayText, today, stars, verb, againText } from './lib/base.mjs';
import { cover } from './lib/cover.mjs';
import { tally, rate, score, starRow, stateBar, setState, setProgress, pickDay, dayChips, addTo, full, mark, steps } from './lib/bits.mjs';
import { openForm, pickCover } from './lib/form.mjs';
import { adopt } from './lib/adopt.mjs';

const host = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
/** 照現在的速度，哪一天會看完；太久或資料不夠就不說 */
function pace(w) {
  if (w.state !== 'doing' || !w.total || !w.progress || (w.started || '').length !== 10 || w.progress >= w.total) return ''; const days = (Date.now() - new Date(w.started + 'T00:00:00').getTime()) / 864e5; if (days < 3 || w.progress < 2) return '';
  const left = Math.ceil((w.total - w.progress) / (w.progress / days)), d = new Date(Date.now() + left * 864e5); return left > 200 ? '' : left < 2 ? '這兩天' + verb(w.kind) + '完' : d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日' + verb(w.kind) + '完';
}

export async function openWork(stage, params = {}) {
  await css(import.meta.url, './library.css'); const id = params.id;
  return stage.push((v) => {
    let data = null, error = null, shown = new Set(); v.el.classList.add('dl-work-v');
    const mine = () => (data ? data.mine : !!store.get(id)), work = () => (mine() ? store.get(id) || data?.work : data?.work);
    const load = async () => { error = null; try { const r = await rpc('work', { p_id: id }); if (!v.alive) return; data = r; if (r.mine) store.boot().then(() => v.alive && v.redraw(), () => {}); } catch (e) { error = e; } if (v.alive) { bar(); v.redraw(); } };
    const set = (patch, ms = 0) => store.change(id, patch, ms);

    /* ---------- 頂列 ---------- */
    const shy = () => { if (!work().private) return false; stage.toast('這部只有你看得到，先讓別人也看得到再分享'); return true; };
    const recommend = () => shy() || shareCard(stage, { t: 'work', id }, '推薦《' + work().title + '》', { title: '推薦給' });
    const post = () => shy() || go(stage, 'compose', { type: 'progress', card: { t: 'work', id } });
    const shares = (e) => stage.menu(e.currentTarget, [{ icon: 'send', label: '推薦給朋友', run: stage.run(recommend) }, mine() && { icon: 'camera', label: '發動態', run: post }, mine() && { icon: 'list', label: '放進清單', run: () => addTo(stage, [id]) }]);
    const more = (e) => { const w = work(); stage.menu(e.currentTarget, mine() ? [{ icon: 'pencil', label: '改資料', run: () => openForm(stage, { id }) }, { icon: 'palette', label: '換封面', run: stage.run(async () => { const r = await pickCover(stage, w); if (r) set({ cover: r.cover, art: r.art || null }); }) }, { icon: w.private ? 'eye' : 'lock', label: w.private ? '讓別人也看得到' : '只有自己看得到', run: () => { set({ private: !w.private }); stage.toast(w.private ? '看得到坑單的人也看得到它了' : '只有你看得到了'); } }, '-', { icon: 'trash', label: '刪掉', bad: true, run: async () => { const t = w.title; if (stage.views.length === 1 && !stage.embedded) await go(stage, 'library'); v.close(); try { const p = store.drop([id]); stage.toast('《' + t + '》刪掉了', { action: { label: '復原', run: stage.run(() => store.undrop([id])) } }); await p; } catch (x) { stage.fail(x); } } }]
      : [{ icon: 'user', label: '看他的坑單', run: () => go(stage, 'library', { user: data.owner.id, person: data.owner }) }]); };
    const bar = () => { const w = work(); v.title(w ? kindName(w.kind) : '作品'); if (w) v.right(iconBtn('share', '分享', shares), iconBtn('more', '更多', more)); };

    /* ---------- 書目 ---------- */
    const head = (w, own) => h('header.dl-top', { key: 'top' }, h('button.dl-top-cv', { 'aria-label': w.cover ? '看封面' : own ? '換封面' : '封面', disabled: !w.cover && !own, onclick: stage.run(async () => { if (w.cover) { stage.viewer([{ src: () => mediaURL(w.cover), text: w.title }]); return; } const r = await pickCover(stage, w); if (r) set({ cover: r.cover, art: r.art || null }); }) }, cover(w)),
      h('div.dl-top-x', h('p', [w.year, w.creator].filter(Boolean).join('　') || kindName(w.kind)), h('h2', { 'data-no-hans': '' }, w.title), w.alt && h('small', { 'data-no-hans': '' }, w.alt), w.private && h('span.dl-lock', icon('lock', 13), '只有自己看得到')));
    const where = (w) => { const done = w.state === 'done', can = countable(w);
      return h('section.dl-now', { key: 'now' }, stateBar(w.state, w.kind, (s) => setState(stage, id, s), { key: 'state' }),
        done ? null : w.state === 'want' ? btn('開始' + verb(w.kind), () => setState(stage, id, 'doing'), { kind: 'soft', key: 'go', block: true }) : h('div.dl-now-k', { key: 'k' }, tally(stage, w, { size: 'l' }), can && steps(w) && !full(w) ? h('button.dl-now-e', { 'aria-label': '改進度', onclick: () => setProgress(stage, id) }, icon('pencil', 20)) : null)); };
    /** 三格：每種狀態想知道的不一樣。上面那顆鍵已經寫了進度，這裡不重複 */
    const facts = (w) => { const v2 = verb(w.kind), all = w.total ? num(w.total) + ' ' + unitName(w) : '', when = (k, title) => stage.run(async () => { const d = await pickDay(stage, { title, value: w[k] || '' }); if (d != null) set({ [k]: d || null }); }), cell = (key, label, value, fn) => h(fn ? 'button' : 'div', { key, onclick: fn || null, 'aria-label': fn ? label + '：' + (value || '沒寫') : null }, h('small', label), h('b', { class: !value && 'none' }, value || '—'));
      const from = cell('s', '開始', dayText(w.started), when('started', '開始' + v2 + '的日子')), last = cell('m', '最後一次', w.moved ? dayText(today(new Date(w.moved))) : ''), whole = countable(w) ? cell('t', '全部', all, () => setProgress(stage, id)) : null, again = cell('a', '重' + v2, w.again ? num(w.again) + ' 次' : '', () => { const was = w.again || null; set({ again: (w.again || 0) + 1 }); stage.toast('第 ' + ((w.again || 0) + 1) + ' 次重' + v2, { action: { label: '復原', run: () => set({ again: was }) } }); });
      return h('div.dl-facts', { key: 'facts' }, w.state === 'want' ? [cell('d', '加入', w.added ? dayText(today(new Date(w.added))) : ''), whole] : w.state === 'done' ? [from, cell('f', v2 + '完', dayText(w.finished), when('finished', v2 + '完的日子')), again] : w.state === 'doing' ? [from, pace(w) ? cell('e', '照這個速度', pace(w), () => setProgress(stage, id)) : w.progress ? last : null, w.again ? again : null] : [from, countable(w) ? cell('p', '停在', w.progress ? mark(w.progress, w) : '', () => setProgress(stage, id)) : null, last]); };
    const opinion = (w) => h('section.dl-op', { key: 'op' }, rate(w.rating, (n) => set({ rating: n || null }, 300)), h('button.dl-quote', { class: !w.say && 'none', onclick: stage.run(async () => { const t = await stage.ask({ title: '一句短評', value: w.say || '', max: 300, multi: true, placeholder: '用一句話跟朋友說它好不好看' }); if (t != null) set({ say: t || null }); }) }, w.say || '寫一句短評'));

    /* ---------- 進度日記 ---------- */
    const write = async (old) => {
      const w = work(), key = 'draft:note.' + id, kept = old ? null : prefs.peek(key), can = countable(w); let body = old?.body ?? kept?.body ?? '', day = old?.day || today(), n = old ? old.n ?? '' : w.progress || '', spoiler = !!(old ? old.spoiler : kept?.spoiler), open = !!(old ? old.open : prefs.peek('library.noteopen', false));
      const s = stage.sheet({ title: old ? '改這一筆' : '寫一筆', focus: 'textarea', body: () => [field(null, area({ value: body, max: 1000, rows: 4, tall: 300, placeholder: can && n !== '' ? '看到' + mark(n, w) + '，在想什麼' : '在想什麼', label: '日記', oninput: (t) => { body = t; if (!old) prefs.set(key, t.trim() ? { body: t, spoiler } : null, 900); } })),
        can && h('div.dl-say.one', { key: 'n' }, h('label', h('span', ['hour', 'custom'].includes(w.unit || unitOf(w.kind)) ? '寫在' : '寫在第'), input({ type: 'text', mode: 'decimal', value: String(n), max: 7, label: '進度', placeholder: '不寫', oninput: (t) => { n = t; } }), h('span', unitName(w)))), h('div', { key: 'd', style: { margin: '16px 0 18px' } }, dayChips(stage, day, (d) => { day = d; s.redraw(); }, { exact: true })),
        list(switchRow({ title: '有劇透', sub: '別人要點一下才看得到', on: spoiler, onchange: (x) => { spoiler = x; } }), switchRow({ title: '給朋友看', sub: w.private ? '這部只有自己看得到' : '看得到這部作品的人', on: open, onchange: (x) => { open = x; prefs.set('library.noteopen', x); } }))
      ], foot: () => [old && btn('刪掉', stage.run(async () => { s.close(); await erase(old); }), { kind: 'bad', class: 'fit' }), btn(old ? '儲存' : '寫好了', stage.run(() => save()), { kind: 'main' })] });
      const save = async () => { if (!body.trim()) { stage.toast('還沒寫字'); return; } const note = { id: old?.id || uuid(), body: body.trim(), day, n: parseFloat(n) >= 0 ? Math.round(parseFloat(n) * 10) / 10 : null, spoiler, open }, got = await rpc('work_note_put', { p_work: id, p_note: note }); if (!old) prefs.set(key, null); s.close(); if (data) data.notes = [got, ...data.notes.filter((x) => x.id !== got.id)].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.at < b.at ? 1 : -1)); if (v.alive) v.redraw(); };
    };
    const erase = async (n) => { await rpc('work_note_drop', { p_id: n.id }); data.notes = data.notes.filter((x) => x.id !== n.id); v.redraw(); stage.toast('刪掉了', { action: { label: '復原', run: stage.run(async () => { const got = await rpc('work_note_put', { p_work: id, p_note: { ...n } }); data.notes = [got, ...data.notes].sort((a, b) => (a.day < b.day ? 1 : -1)); v.redraw(); }) } }); };
    const diary = (w, own) => { const notes = data?.notes || []; if (!notes.length) return null;
      return h('section.dl-diary', { key: 'diary' }, h('header.dl-h.in', h('h2', own ? '日記' : '寫下的'), h('sup', notes.length)), h('ol', notes.map((n) => { const veil = n.spoiler && !own && !shown.has(n.id);
        return h('li', { key: n.id }, h('span.dl-di-n', n.n != null ? [h('b', { class: String(n.n).length > 3 && 'long' }, num(n.n)), h('small', unitName(w))] : h('i')), h('div', h('time', { datetime: n.day }, dayText(n.day), n.spoiler && own && h('em', '有劇透'), n.open && own && h('em', '朋友看得到')), veil ? h('button.dl-veil', { onclick: () => { shown.add(n.id); v.redraw(); } }, icon('eye-off', 17), '有劇透，點一下看') : own ? h('button.dl-di-t', { onclick: () => write(n) }, n.body) : h('p.dl-di-t', n.body))); }))); };

    /* ---------- 角色、標籤、朋友 ---------- */
    const cast = stage.run(async () => {
      const w = work(); let roles = [...(w.roles || [])], q = ''; const got = await maybe(rpc('oshi_of', {}), { rows: [] }).catch(() => ({ rows: [] })), known = (got.rows || []).map((o) => ({ id: o.id, name: o.name, work: o.work })).sort((a, b) => (b.work && w.title.includes(b.work)) - (a.work && w.title.includes(a.work)));
      const has = (n) => roles.some((r) => r.name === n), put = (n, oid) => { const t = n.trim().slice(0, 24); if (!t || has(t) || roles.length >= 12) return; const o = oid || known.find((k) => k.name === t)?.id; roles = [...roles, o ? { id: o, name: t } : { name: t }]; q = ''; s.redraw(); };
      const s = stage.sheet({ title: '喜歡的角色', body: () => [roles.length ? h('div.so-chips', { key: 'on', style: { marginBottom: '16px' } }, roles.map((r) => h('button.so-chip.on', { key: r.name, 'aria-label': '拿掉 ' + r.name, onclick: () => { roles = roles.filter((x) => x !== r); s.redraw(); } }, r.name, icon('x', 14)))) : null, h('div.dl-add', { key: 'in' }, input({ value: q, max: 24, placeholder: '角色的名字', label: '角色的名字', oninput: (t) => { q = t; }, onenter: (t) => put(t) }), btn('加上', () => put(q), { kind: 'soft' })), known.filter((k) => !has(k.name)).length ? [h('p.dl-lab', '推角圖鑑裡的'), h('div.so-chips', known.filter((k) => !has(k.name)).slice(0, 24).map((k) => h('button.so-chip', { key: k.id, onclick: () => put(k.name, k.id) }, k.name)))] : null], foot: () => [btn('好了', () => { if (q.trim()) put(q); s.close(roles); }, { kind: 'main' })] });
      const r = await s.done; if (r) set({ roles: r.length ? r : null });
    });
    const extras = (w, own) => { const rows = [], tagOf = (t) => (own ? h('button', { key: t, onclick: () => go(stage, 'library', { tag: t }) }, t) : h('span', { key: t }, t));
      if (w.roles?.length || own) rows.push(h('div', { key: 'cast' }, h('dt', '角色'), h('dd.dl-cast', (w.roles || []).map((r) => (r.id ? h('button', { key: r.name, onclick: () => go(stage, 'oshi', { id: r.id, user: own ? undefined : data.owner?.id }) }, r.name) : h('span', { key: r.name }, r.name))), own && h('button.add', { key: 'add', 'aria-label': w.roles?.length ? '改喜歡的角色' : null, onclick: cast }, w.roles?.length ? '改' : '喜歡誰'))));
      if (w.tags?.length || own) rows.push(h('div', { key: 'tags' }, h('dt', '標籤'), h('dd', (w.tags || []).map(tagOf), own && h('button.add', { key: 'add', 'aria-label': w.tags?.length ? '改標籤' : null, onclick: () => openForm(stage, { id }) }, w.tags?.length ? '改' : '加標籤'))));
      if (w.link) rows.push(h('div', { key: 'link' }, h('dt', '連結'), h('dd', h('a', { href: w.link, target: '_blank', rel: 'noopener noreferrer' }, host(w.link) || '打開', icon('external-link', 15)))));
      if (own && data?.lists?.length) rows.push(h('div', { key: 'lists' }, h('dt', '清單'), h('dd', data.lists.map((l) => h('button', { key: l.id, onclick: () => go(stage, 'list', { id: l.id }) }, l.title))))); return rows.length ? h('dl.dl-more-x', { key: 'extra' }, rows) : null; };
    const others = () => { const fs = data?.friends || []; if (!fs.length) return null; return h('section.dl-too', { key: 'too' }, h('p', data.mine ? '也有這部的朋友' : '其他也有的朋友'), h('div', fs.map((f) => h('button', { key: f.id, onclick: () => go(stage, 'work', { id: f.work.id }), 'aria-label': nameOf(f) + '，' + statusText(f.work) }, avatar(f, 44), h('b.so-clip', name(nameOf(f))), h('small', f.work.state === 'done' ? score(f.work.rating) || stateName('done', f.work.kind) : f.work.progress ? mark(f.work.progress, f.work) : stateName(f.work.state, f.work.kind)))))); };

    /* ---------- 朋友的那一部 ---------- */
    const take = () => { const w = data.work; data.have = adopt(w); v.redraw(); foot(); stage.toast('放進' + stateName('want', w.kind) + '了', { action: { label: '打開', run: () => go(stage, 'work', { id: data.have.id }) } }); };
    const theirs = (w) => h('section.dl-their', { key: 'their' }, h('button.dl-their-p', { onclick: () => go(stage, 'person', { id: data.owner.id }) }, avatar(data.owner, 40), h('span', h('b', name(nameOf(data.owner))), h('small', statusText(w) + (w.again ? '，' + againText(w.again, w.kind) : '')))), w.rating ? h('p.dl-their-r', { 'aria-label': stars(w.rating) + ' 顆星' }, starRow(w.rating), h('b', stars(w.rating))) : null, w.say && h('blockquote', w.say));
    const foot = () => { const w = work(); if (!w) { v.foot(); return; } if (mine()) { v.foot(btn('推薦', stage.run(recommend), { icon: 'send', class: 'fit' }), btn('寫一筆', () => write(), { kind: 'main', icon: 'pencil' })); return; } const have = data.have; v.foot(have ? btn('看我的那一部', () => go(stage, 'work', { id: have.id }), { kind: 'ghost' }) : btn('加進我的坑單', take, { kind: 'main', icon: 'plus' })); };

    v.draw(() => {
      const w = work(); if (!w) return error ? (/NOT_FOUND/.test(error.code || '') ? empty({ icon: 'bookmark', title: '找不到這部作品', text: '可能已經刪掉，或只給自己看。' }) : broken(error, load)) : waiting(); const own = mine();
      return h('div.dl-work', { key: 'work' }, head(w, own), h('div.dl-work-b', { key: 'b' }, own ? [where(w), facts(w), opinion(w)] : theirs(w), others(), diary(w, own), extras(w, own), error && own ? h('p.so-note', { key: 'err' }, '連不上伺服器，日記和朋友的進度晚點再來看。') : null));
    });
    store.use(v, () => { if (mine() && !store.get(id) && store.state().ready && data) { v.close(); return; } bar(); v.redraw(); foot(); }, (e) => stage.fail(e)).catch(() => {}); bar(); foot(); load().then(foot); v.onShow(() => { load().then(foot); });
  });
}
