// 新增、編輯一位推角：單人、團體（底下好幾位）、CP（兩個名字，左右順序自己定）。上面那一件就是掛上牆的樣子，改什麼馬上看得到。
import { h, icon, iconBtn, btn, field, input, area, segmented, chips, time } from '../social/kit.mjs';
import { den, home, person, FANS, swatches, colorOf, art, cpName, photo, plate } from './made.mjs';
import { FORMS, formOf, hung } from './oshi.mjs';
import { readDay, loadRoles, suggest, sameRole } from './oshi-days.mjs';

export function openEdit(stage, { id, state } = {}) {
  return stage.push((v) => {
    const old = id && person(id), d = old ? JSON.parse(JSON.stringify({ ...old, raw: null })) : { k: 'solo', name: '', work: '', birth: '', cv: '', color: '', since: '', state: state || 'doing', why: '', cover: '', form: '', mem: [], pair: { a: '', b: '', ca: '', cb: '' }, hist: [], pics: [], days: [], cal: {}, same: '' };
    d.pair ||= { a: '', b: '', ca: '', cb: '' }; let roles = [], hits = [], err = '', dirty = false, side = 'a'; const was = JSON.stringify(d);
    v.title(old ? '編輯推角' : '新增推角'); const set = (k) => (t) => { d[k] = t; dirty = true; err = ''; v.redraw(); };
    loadRoles().then((l) => { roles = l; });
    const look = () => ({ ...d, id: 'pv', name: d.name || (d.k === 'cp' ? '左 × 右' : '名字'), pair: d.k === 'cp' ? { ...d.pair, a: d.pair.a || '左', b: d.pair.b || '右' } : null });
    const named = (t) => { d.name = t; dirty = true; err = ''; hits = d.k === 'solo' && t.trim() ? suggest(roles, t, 4).filter((r) => r.name !== t || !d.work) : []; v.redraw(); };
    const take = (r) => { d.name = r.name; d.work = r.work; if (r.birth && !d.birth) d.birth = r.birth; if (r.cv && !d.cv) d.cv = r.cv; hits = []; dirty = true; v.redraw(); stage.toast(r.birth ? '已帶入生日，可以自己改' : '已帶入作品'); };
    const member = async (i) => {
      const m = i == null ? { n: '', c: '', i: '', top: false } : { ...d.mem[i] }; let bad = '';
      const s = stage.sheet({ title: i == null ? '加成員' : '成員', focus: i == null, body: () => [field('名字', input({ value: m.n, max: 24, raw: true, placeholder: '輸入名字', oninput: (t) => { m.n = t; bad = ''; } }), { error: bad }), h('div.so-fld', { key: 'c' }, h('label', '應援色'), swatches(m.c, (c) => { m.c = c; s.redraw(); })),
        h('div.oe-mini', { key: 'p' }, m.i ? photo(m.i) : null, btn(m.i ? '換圖' : '放圖', stage.run(async () => { const x = await art(stage, { square: true, side: 360, bytes: 90000 }); if (x) { m.i = x; s.redraw(); } }), { small: true, icon: 'image-plus' }), btn(m.top ? '取消單推' : '設為單推', () => { m.top = !m.top; s.redraw(); }, { small: true, icon: 'star' }))],
        foot: () => [i != null && btn('移除', () => s.close('drop'), { kind: 'bad' }), btn('好了', () => { if (!m.n.trim()) { bad = '輸入名字'; s.redraw(); return; } s.close('ok'); }, { kind: 'main' })] });
      const r = await s.done; if (r === 'drop') d.mem.splice(i, 1); else if (r === 'ok') { m.n = m.n.trim(); if (i == null) d.mem.push(m); else d.mem[i] = m; } else return; dirty = true; v.redraw();
    };
    const save = stage.run(async () => {
      if (d.k === 'cp') { if (!d.pair.a.trim() || !d.pair.b.trim()) { err = '兩邊的名字都要填'; v.redraw(); return; } d.name = [d.pair.a.trim(), d.pair.b.trim()].join(' × '); }
      if (!d.name.trim()) { err = '輸入名字'; v.redraw(); return; } if (d.birth && !readDay(d.birth)) { stage.toast('生日寫成 8/31 或 2007-08-31'); return; }
      const day = time.dayKey(), hist = !old ? [{ d: d.since && /^\d{4}-\d{2}/.test(d.since) ? d.since.padEnd(10, '-01') : day, s: d.state }] : old.state !== d.state ? [...d.hist, { d: day, s: d.state }] : d.hist;
      const p = { ...(id ? { id } : { list: (await home('oshi')).id }), title: d.name.trim(), state: d.state, note: d.why.trim() || null, since: d.since || null, cover: d.cover || null, series: d.work.trim() || null, f: { work: d.work.trim() || null, birth: readDay(d.birth) || null, cv: d.cv.trim() || null }, 'x.k': d.k === 'solo' ? null : d.k, 'x.c': d.color || null, 'x.f': d.form || null, 'x.mem': d.k === 'group' && d.mem.length ? d.mem.slice(0, 40) : null, 'x.pair': d.k === 'cp' ? { a: d.pair.a.trim(), b: d.pair.b.trim(), ca: d.pair.ca || '', cb: d.pair.cb || '' } : null, 'x.hist': hist.slice(-60) };
      await den.put(p); dirty = false; v.ask = null; v.close(true); if (!old) stage.toast('「' + p.title + '」掛上去了');
    });
    v.guard(async () => (dirty && JSON.stringify(d) !== was ? stage.confirm({ title: '放棄這次的修改？', text: '離開後不會保留。', ok: '放棄', danger: true }) : true));
    v.draw(() => {
      const p = look(), form = formOf(p), w = form === 'banner' || form === 'pair' ? 220 : form === 'badge' ? 132 : 124, hh = form === 'banner' ? 116 : form === 'pair' ? 138 : form === 'badge' ? 132 : form === 'board' ? 140 : 168;
      return [
        h('div.oe-top', { key: 'top' }, h('div.oe-pv', { style: { width: w + 'px', height: hh + 34 + 'px' } }, hung({ p, x: 0, y: 0, w, h: hh, form })), h('div.oe-act', btn(d.cover ? '換圖' : '放圖', stage.run(async () => { const x = await art(stage, { side: 1100, bytes: 260000 }); if (x) set('cover')(x); }), { small: true, icon: 'image-plus' }), d.cover && btn('用字牌', () => set('cover')(''), { small: true })), d.k === 'solo' && d.state !== 'in' ? h('div.oe-form', segmented(FORMS, form, set('form'), { label: '掛成什麼', name: 'oe-form' })) : null),
        !old && segmented([['solo', '一位'], ['group', '團體'], ['cp', 'CP']], d.k, (k) => { d.k = k; hits = []; set('k')(k); }, { key: 'kind', label: '種類', name: 'oe-kind' }),
        d.k === 'cp' ? h('div.oe-cp', { key: 'cp' }, field('左', input({ value: d.pair.a, max: 20, raw: true, placeholder: '名字', oninput: (t) => { d.pair.a = t; set('pair')(d.pair); } })), iconBtn('arrow-left-right', '左右對調', () => { d.pair = { a: d.pair.b, b: d.pair.a, ca: d.pair.cb, cb: d.pair.ca }; dirty = true; v.redraw(); }), field('右', input({ value: d.pair.b, max: 20, raw: true, placeholder: '名字', oninput: (t) => { d.pair.b = t; set('pair')(d.pair); } })), err && h('p.err', { role: 'alert' }, err))
          : field(d.k === 'group' ? '團名' : '名字', input({ id: 'oe-name', value: d.name, max: 40, raw: true, placeholder: d.k === 'group' ? '輸入團名' : '輸入名字', oninput: named }), { key: 'name', error: err }),
        hits.length ? h('div.oe-hits', { key: 'hits' }, hits.map((r) => h('button', { key: r.name + r.work, onclick: () => take(r) }, h('b', { 'data-no-hans': '' }, r.name), h('span', { 'data-no-hans': '' }, r.work), icon('plus', 17)))) : null,
        field('出處', input({ value: d.work, max: 60, raw: true, placeholder: '作品或團體', oninput: set('work') }), { key: 'work' }),
        d.k === 'group' ? h('div.so-fld', { key: 'mem' }, h('label', '成員'), h('div.oe-mem', d.mem.map((m, i) => h('button.so-chip', { key: i, onclick: () => member(i) }, h('i', { style: { background: m.c || colorOf(d) } }), h('span', { 'data-no-hans': '' }, m.n), m.top && icon('star', 14))), d.mem.length < 40 && h('button.so-chip', { key: 'add', onclick: () => member() }, icon('plus'), '加成員'))) : null,
        h('div.so-fld', { key: 'st' }, h('label', '狀態'), chips(FANS, d.state, set('state'), { label: '狀態' })),
        h('div.so-fld', { key: 'color' }, h('label', d.k === 'cp' ? '應援色' : '應援色'), d.k === 'cp' && segmented([['a', d.pair.a || '左'], ['b', d.pair.b || '右']], side, (x) => { side = x; v.redraw(); }, { label: '哪一邊' }), swatches(d.k === 'cp' ? d.pair['c' + side] : d.color, (c) => { if (d.k === 'cp') { d.pair['c' + side] = c; dirty = true; v.redraw(); } else set('color')(c); })),
        h('div.oe-two', { key: 'two' }, field('入坑日', input({ type: 'date', value: /^\d{4}-\d{2}-\d{2}$/.test(d.since) ? d.since : '', onchange: set('since') })), d.k !== 'cp' && field('生日', input({ value: d.birth, max: 12, raw: true, placeholder: '8/31', oninput: (t) => { d.birth = t; dirty = true; } }))),
        d.k === 'solo' ? field('聲優', input({ value: d.cv, max: 40, raw: true, placeholder: '選填', oninput: (t) => { d.cv = t; dirty = true; } }), { key: 'cv' }) : null,
        field('為什麼', area({ value: d.why, max: 500, rows: 3, placeholder: '喜歡的理由', oninput: (t) => { d.why = t; dirty = true; } }), { key: 'why' })
      ];
    });
    v.foot(btn(old ? '儲存' : '掛上去', save, { kind: 'main', block: true }));
  });
}

/** 幫已經有的推角查生日：只列名字與作品都對得上的，打勾才寫進去 */
export async function fillBirths(stage, list) {
  const roles = await loadRoles(), found = list.filter((p) => p.k === 'solo' && !p.birth).map((p) => ({ p, r: sameRole(roles, p) })).filter((x) => x.r?.birth), on = new Set(found.map((x) => x.p.id));
  if (!found.length) { stage.toast('沒有查到能帶入的生日'); return; }
  const s = stage.sheet({ title: '帶入生日', body: () => [h('div.so-list.flat', found.map(({ p, r }) => h('button.so-row', { key: p.id, role: 'checkbox', 'aria-checked': on.has(p.id), onclick: () => { on.has(p.id) ? on.delete(p.id) : on.add(p.id); s.redraw(); } }, h('span.so-row-x', h('b', { 'data-no-hans': '' }, p.name), h('small', { 'data-no-hans': '' }, r.work)), h('span.so-row-v', r.birth.replace('-', ' / ')), h('span.so-check', icon('check'))))), h('p.so-note', '來源：站內角色資料，之後可以自己改')], foot: btn('帶入', () => s.close('ok'), { kind: 'main', block: true }) });
  if ((await s.done) !== 'ok' || !on.size) return; await den.put(found.filter((x) => on.has(x.p.id)).map(({ p, r }) => ({ id: p.id, 'f.birth': r.birth }))); stage.toast('已帶入 ' + on.size + ' 位');
}
export { cpName, plate };
