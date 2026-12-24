// 共同待辦：清單（list）底下放待辦（task）。每個人都能新增、打勾、改；打勾的人記在 editor。
//   task.duty 負責的人 · task.due 期限 · task.state 'done' 做好了 · task.parent 屬於哪個清單（沒有＝預設）
import { h, icon, btn, iconBtn, avatar, area, input, field, section, empty, chips, time } from '../social/kit.mjs';
import { pickPeople } from './parts.mjs';
import { keep } from './merge.mjs';

const sortTodo = (a, b) => (a.due ?? Infinity) - (b.due ?? Infinity) || a.pos - b.pos || a.made - b.made;

export default {
  open(app, item) {
    const s = app.store; let on = item?.kind === 'list' ? item.id : null, doneOpen = false;
    app.page((v) => {
      v.title('共同待辦', { sub: app.room.title });
      v.right(app.more(() => [{ icon: 'folder-plus', label: '新增清單', run: () => editList() }, on && s.get(on) && { icon: 'pencil', label: '改清單的名字', run: () => editList(s.get(on)) }, on && s.get(on) && { icon: 'trash', label: '刪掉這個清單', bad: true, run: () => dropList(s.get(on)) }]));
      const quick = h('input', { placeholder: '加一件事', 'aria-label': '加一件事', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } });
      const add = async () => {
        const t = quick.value.replace(/\s+/g, ' ').trim(); if (!t) { quick.focus(); return; }
        quick.value = '';
        try { await s.add('task', { title: t, parent: on, pos: s.after(s.list('task')) }); } catch (e) { quick.value ||= t; app.stage.fail(e); }
      };
      v.foot(h('div.mi-quick', quick, iconBtn('plus', '加進待辦', add)));
      v.draw(() => {
        const lists = s.list('list'); if (on && !s.get(on)) on = null;
        const all = s.list('task').filter((x) => !on || x.parent === on), todo = all.filter((x) => x.state !== 'done').sort(sortTodo), done = all.filter((x) => x.state === 'done').sort((a, b) => b.changed - a.changed);
        return [
          lists.length ? h('div', { style: { padding: '0 var(--pad) 14px' } }, chips([[null, '全部'], ...lists.map((x) => [x.id, x.title])], on, (id) => { on = id; v.redraw(); }, { line: true, label: '清單' })) : null,
          !all.length ? empty({ icon: 'list-checks', title: '還沒有要做的事', text: '在下面打一件，或點開之後分給誰、設個期限。' }) : null,
          todo.length ? section(null, { key: 'todo' }, h('div.so-list', todo.map(one))) : null,
          done.length ? section(null, { key: 'done', tight: true }, h('div.so-list', h('button.so-row.bare', { 'aria-expanded': doneOpen, onclick: () => { doneOpen = !doneOpen; v.redraw(); } }, h('span.so-row-x', h('b', { style: { fontSize: '14px', color: 'var(--ink2)' } }, '做好了 ' + done.length)), icon(doneOpen ? 'chevron-up' : 'chevron-down', 'chev')), doneOpen && done.map(one))) : null
        ];
      });
      const one = (x) => { const d = x.state === 'done', late = !d && x.due && x.due < s.now();
        return h('div.mi-todo', { key: x.id, class: d && 'done' },
          h('button.tick', { role: 'checkbox', 'aria-checked': d, 'aria-label': (d ? '還沒做好：' : '做好了：') + x.title, onclick: () => tick(x) }, h('span.so-check', icon('check'))),
          h('button.open', { onclick: () => edit(x) }, h('span.t', h('span', x.title), (x.due || x.body || (d && x.editor)) && h('small', x.due && !d && h('span', { class: late && 'late' }, late ? '過期 ' + time.span(s.now() - x.due) : time.at(x.due)), d && x.editor && h('span', app.room.nameOf(x.editor) + ' ' + time.ago(x.changed)), x.body && h('span.so-clip', x.body))), x.duty && avatar(app.room.person(x.duty), 28))); };
      const tick = async (x) => {
        const d = x.state === 'done';
        try { await s.save(x.id, { state: d ? '' : 'done' }); if (!d) app.toast('做好了：' + x.title, { action: { label: '復原', run: () => s.save(x.id, { state: '' }).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); }
      };
      const edit = async (x) => {
        const f = { title: x.title, body: x.body, due: x.due, duty: x.duty || null, parent: x.parent || null };
        const l = app.stage.sheet({ title: '這件事', body: () => [
          field('要做什麼', area({ value: f.title, max: 120, rows: 1, label: '要做什麼', oninput: (t) => { f.title = t; } })),
          field('誰負責', pickPeople(app.room, f.duty ? [f.duty] : [], (ids) => { f.duty = ids[0] || null; l.redraw(); }, { one: true })),
          field('什麼時候要好', input({ type: 'datetime-local', value: time.toInput(f.due), onchange: (t) => { f.due = time.fromInput(t); } })),
          s.list('list').length ? h('div.so-fld', h('div.lb', '放在哪個清單'), chips([[null, '不分類'], ...s.list('list').map((g) => [g.id, g.title])], f.parent, (id) => { f.parent = id; l.redraw(); })) : null,
          field('備註', area({ value: f.body, max: 2000, placeholder: '需要帶什麼、在哪裡、注意什麼', oninput: (t) => { f.body = t; } }))
        ], foot: () => [btn(null, async () => { l.close(); try { await s.drop(x.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(x.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), btn('發到聊天', app.run(() => app.share(x)), { class: 'fit' }), btn('儲存', app.run(async () => {
          const t = f.title.replace(/\s+/g, ' ').trim(); if (!t) throw new Error('寫一下要做什麼。');
          if (await keep(app, x, { ...f, title: t, body: f.body.trim() })) l.close();
        }), { kind: 'main' })] });
      };
      const editList = async (g) => { const t = await app.stage.ask({ title: g ? '清單的名字' : '新增清單', value: g?.title, placeholder: '例如：週末採買', max: 30, allowEmpty: false }); if (t == null) return; try { if (g) await s.save(g.id, { title: t }); else { const p = s.add('list', { title: t, pos: s.after(s.list('list')) }); on = p.id; await p; } } catch (e) { app.stage.fail(e); } };
      const dropList = async (g) => { if (!await app.stage.confirm({ title: '刪掉「' + g.title + '」？', text: '清單裡的待辦也會一起刪掉。', ok: '刪掉', danger: true })) return; on = null; try { await s.drop(g.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(g.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } };
      if (item) queueMicrotask(() => { const x = s.get(item); if (x?.kind === 'task') edit(x); else if (x?.kind === 'list') { on = x.id; v.redraw(); } });
    });
  }
};
