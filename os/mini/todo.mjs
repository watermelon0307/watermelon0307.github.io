// 共同待辦：清單（list）底下放待辦（task），待辦底下可以有一層子項。每個人都能新增、打勾、改。規則在 todo-core.mjs。
import { h, icon, btn, iconBtn, avatar, area, input, field, section, empty, chips, time, css } from '../social/kit.mjs';
import { pickPeople, locked, lockBar, oops } from './parts.mjs';
import { REMIND, REPEAT, zone, isDone, isSub, subs, tops, order, doneAt, tick, dueText } from './todo-core.mjs';
await css(import.meta.url, './todo.css');

const PAGE = 40, clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();

export default {
  open(app, item) {
    const s = app.store; let on = null, more = 0;   // on：null 全部、'me' 我的、其他是清單編號。more：做好的展開幾件
    app.page((v) => {
      const fail = oops(app, () => v.redraw()), group = (id) => (id && id !== 'me' ? s.get(id) : null);
      v.title('共同待辦', { sub: app.room.title });
      v.right(app.more(() => [!locked(app) && { icon: 'folder-plus', label: '新增清單', run: () => editList() }, group(on) && !locked(app) && { icon: 'pencil', label: '重新命名', run: () => editList(group(on)) }, group(on) && !locked(app) && { icon: 'trash', label: '刪除清單', bad: true, run: () => dropList(group(on)) }]));
      const quick = h('input', { placeholder: '新增待辦', 'aria-label': '新增待辦', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } });
      const add = async () => {
        const t = clean(quick.value); if (!t) { quick.focus(); return; }
        quick.value = '';
        try { await s.add('task', { title: t, parent: group(on) ? on : null, duty: on === 'me' ? app.me : null, pos: s.after(s.list('task')) }); } catch (e) { quick.value ||= t; fail(e); }
      };
      const bar = h('div.mi-quick', quick, iconBtn('plus', '加入', add));
      v.draw(() => {
        v.foot(locked(app) ? null : bar);
        const lists = s.list('list'), every = tops(s), my = every.filter((x) => x.duty === app.me || subs(s, x.id).some((k) => k.duty === app.me)); if (on && (on === 'me' ? !my.length : !group(on))) on = null;
        const all = on === 'me' ? my : on ? every.filter((x) => x.parent === on) : every, todo = all.filter((x) => !isDone(x)).sort(order), done = all.filter(isDone).sort((a, b) => doneAt(b) - doneAt(a));
        return [lockBar(app),
          lists.length || my.length && my.length < every.length ? h('div.mt-tabs', { key: 'tabs' }, chips([[null, '全部'], my.length ? ['me', '我的 ' + my.filter((x) => !isDone(x)).length] : null, ...lists.map((x) => [x.id, x.title])].filter(Boolean), on, (id) => { on = id; more = 0; v.redraw(); }, { line: true, label: '清單' })) : null,
          !all.length ? empty({ icon: 'list-checks', title: '還沒有待辦', action: locked(app) ? null : { label: '新增待辦', onclick: () => quick.focus() } }) : null,
          all.length && !todo.length ? h('p.mt-clear', { key: 'clear' }, icon('check', 20), '都做好了') : null,
          todo.length ? section(null, { key: 'todo', tight: true }, h('div.so-list', todo.map(one))) : null,
          done.length ? section(null, { key: 'done', tight: true }, h('div.so-list', h('button.so-row.bare', { 'aria-expanded': !!more, onclick: () => { more = more ? 0 : PAGE; v.redraw(); } }, h('span.so-row-x', h('b.mt-done', '已完成 ' + done.length)), icon(more ? 'chevron-up' : 'chevron-down', 'chev')), done.slice(0, more).map(one),
            more && done.length > more ? h('button.so-row.bare', { key: 'more', onclick: () => { more += PAGE; v.redraw(); } }, h('span.so-row-x', h('b.mt-done', '再看 ' + Math.min(PAGE, done.length - more) + ' 件'))) : null)) : null
        ];
      });
      const check = (x, size) => h('button.tick', { role: 'checkbox', 'aria-checked': isDone(x), 'aria-label': (isDone(x) ? '改回未完成：' : '完成：') + x.title, disabled: locked(app), onclick: () => flip(x) }, h('span.so-check', { class: size }, icon('check')));
      const one = (x) => {
        const d = isDone(x), kids = subs(s, x.id), n = kids.filter(isDone).length, who = x.data.by || x.editor, bits = [
          x.due && !d && h('span', { class: x.due < s.now() && 'late' }, dueText(x, s.now())), !d && x.data.repeat && h('span.g', icon('repeat', 13), REPEAT.find(([k]) => k === x.data.repeat)?.[1]), kids.length && h('span.g', icon('list-checks', 13), n + '/' + kids.length),
          !d && x.data.msg && h('span.g', icon('message', 13), x.data.from ? app.room.nameOf(x.data.from) : '聊天'), d && h('span', (who === app.me ? '我' : app.room.nameOf(who)) + ' ' + time.ago(doneAt(x)))].filter(Boolean);
        return h('div.mi-todo', { key: x.id, class: d && 'done' }, check(x), h('button.open', { onclick: () => edit(x.id) }, h('span.t', h('span', { 'data-no-hans': '' }, x.title), bits.length ? h('small', bits) : null), x.duty && avatar(app.room.person(x.duty), 28)));
      };
      const flip = async (x) => { try { if (await tick(s, x) && !isSub(s, x)) app.toast(x.data.repeat ? '已完成，下一次也排好了' : '已完成', { action: { label: '復原', run: () => tick(s, { ...x, state: 'done' }).catch(fail) } }); } catch (e) { fail(e); } };

      function edit(id) {
        const x = s.get(id); if (!x) return; const lock = locked(app), sub = isSub(s, x);
        const f = { title: x.title, body: x.body, due: x.due, duty: x.duty || null, parent: x.parent || null, remind: x.data.remind ?? null, repeat: x.data.repeat || null }; let off = null;
        const step = h('input', { placeholder: '新增子項', 'aria-label': '新增子項', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); plus(); } } });
        const plus = async () => { const t = clean(step.value); if (!t) { step.focus(); return; } step.value = ''; try { await s.add('task', { title: t, parent: id, pos: s.after(subs(s, id)) }); } catch (e) { step.value ||= t; fail(e); } };
        const save = app.run(async () => {
          const t = clean(f.title); if (!t) throw new Error('先寫要做什麼');
          const data = {}; if ((x.data.remind ?? null) !== f.remind || !f.due) data.remind = f.due ? f.remind : null; if ((x.data.repeat || null) !== f.repeat || !f.due) data.repeat = f.due ? f.repeat : null; if (data.remind != null || data.repeat) data.tz = zone();
          const p = { title: t, body: f.body.trim(), due: f.due, duty: f.duty, parent: f.parent }, same = Object.keys(p).every((k) => (p[k] ?? null) === (x[k] ?? null)) && !Object.keys(data).some((k) => k !== 'tz' && (data[k] ?? null) !== (x.data[k] ?? null));
          if (!same) await s.save(id, { ...p, data }); l.close();
        });
        const l = app.stage.sheet({ title: sub ? '子項' : '待辦', full: !sub, body: () => { const kids = subs(s, id), g = s.list('list'); return [
          field('內容', area({ value: f.title, max: 120, rows: 1, disabled: lock, oninput: (t) => { f.title = t; } }), { key: 'title' }),
          x.data.msg ? h('button.mt-from', { key: 'from', onclick: () => { l.close(); app.jump(x.data.msg, x.data.chan); } }, icon('message', 18), h('span', h('b', x.data.from ? (x.data.from === app.me ? '我' : app.room.nameOf(x.data.from)) + '說的' : '來自聊天'), h('small', '看原本的訊息')), icon('chevron-right', 'chev')) : null,
          sub ? null : h('div.so-fld', { key: 'kids' }, h('div.lb', kids.length ? '子項 ' + kids.filter(isDone).length + '/' + kids.length : '子項'), h('div.mt-kids', kids.map((k) => h('div.mi-todo', { key: k.id, class: isDone(k) && 'done' }, check(k, 'sm'), h('button.open', { onclick: () => edit(k.id) }, h('span.t', h('span', { 'data-no-hans': '' }, k.title)), k.duty && avatar(app.room.person(k.duty), 24)))), lock ? null : h('div.add', step, iconBtn('plus', '加入子項', plus)))),
          field('負責人', pickPeople(app.room, f.duty ? [f.duty] : [], (ids) => { if (lock) return; f.duty = ids[0] || null; l.redraw(); }, { one: true }), { key: 'duty' }),
          field('期限', input({ type: 'datetime-local', value: time.toInput(f.due), onchange: (t) => { f.due = time.fromInput(t); if (f.due && f.remind == null && x.due == null) f.remind = 60; l.redraw(); } }), { key: 'due' }),
          f.due ? h('div.so-fld', { key: 'remind' }, h('div.lb', '提醒'), chips(REMIND, f.remind, (k) => { f.remind = k; l.redraw(); }, { label: '提醒' }), f.remind != null && h('p.hint', f.duty ? '只通知負責人。' : '通知聊天室裡的每個人。')) : null,
          f.due && !sub ? h('div.so-fld', { key: 'repeat' }, h('div.lb', '重複'), chips(REPEAT, f.repeat, (k) => { f.repeat = k; l.redraw(); }, { label: '重複' })) : null,
          g.length && !sub ? h('div.so-fld', { key: 'list' }, h('div.lb', '清單'), chips([[null, '不分類'], ...g.map((q) => [q.id, q.title])], f.parent, (k) => { f.parent = k; l.redraw(); }, { label: '清單' })) : null,
          field('備註', area({ value: f.body, max: 2000, disabled: lock, placeholder: '選填', oninput: (t) => { f.body = t; } }), { key: 'body' })
        ]; }, foot: () => (lock ? [] : [btn(null, async () => { l.close(); try { await s.drop(id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }); } catch (e) { fail(e); } }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }),
          sub ? null : btn(null, app.run(() => app.share(x)), { icon: 'send', label: '發到聊天', class: 'fit' }), btn('儲存', save, { kind: 'main' })]) });
        off = s.on(() => { if (!s.get(id)) { l.close(); return; } l.redraw(); }); l.done.then(off, off);
      }
      const editList = async (g) => { const t = await app.stage.ask({ title: g ? '重新命名' : '新增清單', value: g?.title, placeholder: '週末採買', max: 30, allowEmpty: false }); if (t == null) return; try { if (g) await s.save(g.id, { title: t }); else { const p = s.add('list', { title: t, pos: s.after(s.list('list')) }); on = p.id; v.redraw(); await p; } } catch (e) { fail(e); } };
      const dropList = async (g) => { if (!await app.stage.confirm({ title: '刪除「' + g.title + '」', text: '清單裡的待辦也會一起刪除。', ok: '刪除', danger: true })) return; on = null; try { await s.drop(g.id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(g.id).catch(fail) } }); } catch (e) { fail(e); } };
      if (item) queueMicrotask(() => { const x = s.get(item); if (x?.kind === 'task') edit(x.id); else if (x?.kind === 'list') { on = x.id; v.redraw(); } else if (!x) app.toast('這件待辦已經刪除'); });
    });
  }
};
