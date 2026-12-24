// 新增、修改投票：一張還沒印的選票，題目和選項直接寫在上面。
import { h, icon, iconBtn, btn, area, input, segmented, select, stepper, toggle, pic, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { blobURL, pickPhotos, putBlob } from '../../social/media.mjs';
import { keep } from '../merge.mjs';
import { pad, choices, count } from './count.mjs';
import { dayOf, openPoll } from './ballot.mjs';

const FOOD = ['火鍋', '拉麵', '咖哩', '牛肉麵', '壽司', '鹹酥雞', '水餃', '便當', '義大利麵', '丼飯', '滷肉飯', '炸雞', '漢堡', '披薩', '鍋貼', '麻辣燙', '韓式炸雞', '越南河粉', '泰式料理', '涼麵', '鐵板燒', '居酒屋', '早午餐', '自助餐'];
const some = (n, not = []) => { const all = FOOD.filter((f) => !not.includes(f)), out = []; while (out.length < n && all.length) out.push(all.splice(Math.floor(Math.random() * all.length), 1)[0]); return out; };
const meal = () => { const t = new Date().getHours(); return t < 10 ? '早餐吃什麼' : t < 14 ? '午餐吃什麼' : t < 21 ? '晚餐吃什麼' : '宵夜吃什麼'; };
const blank = (n) => Array.from({ length: n }, () => ({ text: '', pic: null, day: '', at: '' }));
/** 三種常用的 */
export const KINDS = [['food', '吃什麼'], ['days', '哪天'], ['two', '二選一']];
const START = { food: () => ({ title: meal(), opts: some(4).map((t) => ({ text: t, pic: null, day: '', at: '' })), way: 'one', open: true }), days: () => ({ title: '哪天有空', opts: [], way: 'some', max: 12, open: false }), two: () => ({ title: '', opts: blank(2), way: 'one', open: false }) };
const SHOW = [['', '隨時看得到'], ['voted', '投了才看得到'], ['closed', '截止才看得到']];
const tonight = () => { const d = new Date(); d.setHours(21, 0, 0, 0); if (d.getTime() < Date.now() + 36e5) d.setDate(d.getDate() + 1); return d.getTime(); };
const UNTIL = { '1h': () => Date.now() + 36e5, night: tonight, '3d': () => Date.now() + 2592e5 }, until = () => [['', '不設'], ['1h', '1 小時後'], ['night', (new Date(tonight()).getDate() === new Date().getDate() ? '今晚' : '明晚') + ' 9 點'], ['3d', '3 天後'], ['own', '自己選']];

/** o：{ kind 哪一種範本、copy 照這一個再開一次、opts 它的選項 } */
export function editPoll(app, x = null, o = {}) {
  const s = app.store, stage = app.stage, key = 'draft:mini.poll.' + app.room.id, src = x || o.copy, kids = x ? s.list('option', { parent: x.id }) : [], today = time.dayKey(s.now());
  const f = { kind: '', title: '', body: '', opts: blank(3), way: 'one', max: 2, open: false, secret: false, show: '', until: null, when: '', quorum: 0, tell: true };
  if (src) {
    const d = src.data, had = x ? choices(x) : o.opts || choices(src);
    Object.assign(f, { title: src.title, body: src.body, opts: had.map((c) => ({ i: x ? c.i : undefined, text: c.text, pic: c.pic, day: c.day?.slice(0, 10) || '', at: c.day?.slice(11) || '' })), way: d.rank ? 'rank' : d.many ? 'some' : 'one', max: d.max || 12, open: !!d.open, secret: !!d.secret, show: d.show || '', quorum: d.quorum || 0 });
    if (x) Object.assign(f, { until: d.until ? Date.parse(d.until) : null, when: d.until ? 'own' : '' }); if (f.opts.some((c) => c.day)) f.kind = 'days';
  } else if (o.kind) Object.assign(f, { kind: o.kind }, START[o.kind]()); else { const old = prefs.peek(key); if (old?.title || old?.opts?.some((c) => c.text)) Object.assign(f, old, old.when === 'own' && !(old.until > s.now()) ? { until: null, when: '' } : {}); }
  const locked = !!x && count(x, choices(x, kids)).n > 0, start = JSON.stringify(f); let saved = false, err = '', month = (f.opts.find((c) => c.day)?.day || today).slice(0, 7);
  return app.push((v) => {
    v.el.classList.add('poll-view'); v.title(x ? '改投票' : '新的投票');
    v.guard(async () => { if (saved || JSON.stringify(f) === start) return true; if (!x) { if (f.title.trim() || f.opts.some((c) => c.text.trim())) { prefs.set(key, f); app.toast('草稿留著，下次接著寫'); } return true; } return stage.confirm({ title: '還沒有儲存', text: '現在離開，剛剛改的會不見。', ok: '不存了', cancel: '繼續改', danger: true }); });
    const set = (k, val) => { f[k] = val; v.redraw(); }, days = () => f.kind === 'days', real = () => f.opts.filter((c) => (days() ? c.day : c.text.trim()));
    const wear = (k) => { f.kind = k; Object.assign(f, k ? START[k]() : { title: '', opts: blank(3), way: 'one', open: false }); err = ''; v.redraw(); };
    const photo = (c) => app.run(async () => { const [p] = await pickPhotos({ max: 1, side: 900 }); if (!p) return; c.pic = await putBlob(app.room.id, p.data, '選項'); v.redraw(); });
    v.draw(() => h('div.poll-form',
      h('div.poll-main', { key: 'm' },
        !src && h('div.poll-kinds', { key: 'k', role: 'radiogroup', 'aria-label': '範本' }, [['', '空白'], ...KINDS].map(([k, t]) => h('button', { key: k, role: 'radio', 'aria-checked': f.kind === k, onclick: () => f.kind !== k && wear(k) }, mini(k), h('span', t)))),
        h('div.poll-paper', { key: 'p', class: ['edit', 't' + (f.kind === 'food' ? 1 : f.kind === 'days' ? 2 : f.kind === 'two' ? 3 : 0)] },
          h('header.poll-head', { key: 'h' }, area({ value: f.title, max: 80, rows: 1, tall: 160, placeholder: '要問大家什麼', label: '題目', oninput: (t) => { f.title = t.replace(/\n/g, ' '); if (err) { err = ''; v.redraw(); } } }), h('input', { value: f.body, maxlength: 300, placeholder: '補充一句（可以不寫）', 'aria-label': '補充說明', autocomplete: 'off', oninput: (e) => { f.body = e.currentTarget.value; } })),
          err && h('p.poll-err', { key: 'e', role: 'alert' }, err),
          h('div.poll-ops', { key: 'o' }, days() ? [dates(), f.opts.filter((c) => c.day).map((c, n) => { const d = dayOf(c.day + 'T' + (c.at || '00:00')); return h('div.poll-op', { key: c.day }, h('span.n', h('i.poll-no', String(n + 1))), h('span.poll-day', { class: d.red ? 'red' : d.sat && 'sat' }, h('small', d.m + ' 月'), h('b', String(d.d)), h('span', d.w)), h('label.poll-at', { class: c.at && 'set' }, h('span', { 'aria-hidden': 'true' }, c.at || '幾點'), input({ type: 'time', value: c.at, label: d.m + ' 月 ' + d.d + ' 日幾點，可以不填', disabled: locked && c.i != null, onchange: (t) => { c.at = t; v.redraw(); } })), !(locked && c.i != null) && iconBtn('x', '拿掉 ' + d.m + ' 月 ' + d.d + ' 日', () => { f.opts = f.opts.filter((q) => q !== c); v.redraw(); })); })]
            : [f.opts.map((c, n) => { const fix = locked && c.i != null; return h('div.poll-op', { key: c.i != null ? 'i' + c.i : (c.k ||= 'n' + ++editPoll.n) }, h('span.n', h('i.poll-no', String(n + 1))), h('input', { value: c.text, maxlength: 80, placeholder: '選項 ' + (n + 1), 'aria-label': '選項 ' + (n + 1), disabled: fix, autocomplete: 'off', enterkeyhint: 'next', 'data-no-hans': '', oninput: (e) => { const last = c === f.opts.at(-1), had = !!c.text; c.text = e.currentTarget.value; if (last && !had && f.kind !== 'two' && f.opts.length < 12) { f.opts.push(...blank(1)); v.redraw(); } }, onkeydown: (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); const next = e.currentTarget.closest('.poll-op').nextElementSibling?.querySelector('input'); next?.focus(); } }),
              c.pic ? h('button.poll-thumb', { 'aria-label': '選項 ' + (n + 1) + '的照片，換一張或拿掉', disabled: fix, onclick: (e) => stage.menu(e.currentTarget, [{ icon: 'image', label: '換一張', run: photo(c) }, { icon: 'trash', label: '拿掉照片', bad: true, run: () => { c.pic = null; v.redraw(); } }]) }, pic(() => blobURL(c.pic), { key: c.pic, ratio: 1 })) : !fix && iconBtn('image-plus', '選項 ' + (n + 1) + '放照片', photo(c)),
              !fix && f.opts.length > 2 && f.kind !== 'two' && iconBtn('x', '拿掉選項 ' + (n + 1), () => { f.opts = f.opts.filter((q) => q !== c); v.redraw(); })); }),
              f.kind !== 'two' && f.opts.length < 12 && h('button.poll-more', { key: 'more', onclick: () => { f.opts.push(...blank(1)); v.redraw.now(); v.inner.querySelector('.poll-ops .poll-op:last-of-type input')?.focus(); } }, icon('plus', 18), '再加一個選項')])),
        f.kind === 'food' && !src && btn('換一批', () => { const keep = f.opts.map((c) => c.text); f.opts = some(4, keep).map((t) => ({ text: t, pic: null, day: '', at: '' })); v.redraw(); }, { kind: 'text', icon: 'shuffle', key: 'mix', block: true })),
      h('div.poll-set', { key: 's' }, locked && h('p.poll-lock', { key: 'l' }, '已經有人投了，選法和原來的選項不能再改。'),
        !locked && h('div.so-fld', { key: 'way' }, h('div.lb', '怎麼選'), segmented([['one', '選一個'], ['some', '選幾個'], ['rank', '排順序']], f.way, (w) => set('way', w), { label: '怎麼選' }), f.way === 'rank' && h('p.hint', '每個人照喜歡的順序排，名次換成分數，加起來最高的贏。'), f.way === 'some' && h('div.poll-row', h('span', '最多選'), stepper(Math.min(f.max, Math.max(2, real().length || 12)), (n) => set('max', n), { min: 2, max: Math.max(2, f.open ? 12 : real().length), label: '最多選幾個' }))),
        h('div.poll-row', { key: 'until' }, h('span', '截止時間'), select(until(), f.when, (k) => { f.when = k; f.until = k === '' ? null : k === 'own' ? f.until || tonight() : UNTIL[k](); v.redraw(); }, { label: '截止時間' })),
        f.when === 'own' && h('div.poll-row', { key: 'at' }, h('span', '到'), input({ type: 'datetime-local', value: time.toInput(f.until), min: time.toInput(s.now()), label: '截止的日期和時間', onchange: (t) => { f.until = time.fromInput(t); } })),
        !locked && [h('div.poll-row', { key: 'show' }, h('span', '結果'), select(SHOW, f.show, (k) => set('show', k), { label: '結果什麼時候看得到' })),
          h('div.poll-row', { key: 'sec' }, h('span', '不記名', h('small', '看不到誰投了什麼，發起的人也一樣')), toggle(f.secret, (b) => set('secret', b), '不記名'))],
        !days() && h('div.poll-row', { key: 'open' }, h('span', '大家可以加選項'), toggle(f.open, (b) => set('open', b), '大家可以加選項')),
        !app.room.direct && app.room.people.length > 2 && h('div.poll-row', { key: 'q' }, h('span', '至少幾個人投才算', h('small', f.quorum ? '不到 ' + f.quorum + ' 個人就不算數' : '不限')), stepper(f.quorum, (n) => set('quorum', n === 1 ? (f.quorum ? 0 : 2) : n), { min: 0, max: app.room.people.length, label: '至少幾個人投' })),
        !x && h('div.poll-row', { key: 'tell' }, h('span', '發到聊天', h('small', '大家點卡片就能投')), toggle(f.tell, (b) => set('tell', b), '發到聊天')))));
    // 挑日子：點一下，下面多一列（月曆放上面，連著點幾天的時候才不會一直往下跑、點到別天）
    const dates = () => { const [y, m] = month.split('-').map(Number), has = new Set(f.opts.map((c) => c.day)), full = f.opts.filter((c) => c.day).length >= 12, turn = (n) => { month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); v.redraw(); };
      return h('div.poll-cal', { key: 'cal' }, h('div.bar', iconBtn('chevron-left', '上個月', () => turn(-1), { disabled: month <= today.slice(0, 7) }), h('b', y + ' 年 ' + m + ' 月'), iconBtn('chevron-right', '下個月', () => turn(1))),
        h('div.g', [...'日一二三四五六'].map((c, i) => h('span', { key: 'w' + i, class: i === 0 ? 'red' : i === 6 && 'sat' }, c)), time.monthGrid(y, m - 1).map((d) => (d.in ? h('button', { key: d.key, 'aria-pressed': has.has(d.key), 'aria-label': m + ' 月 ' + d.day + ' 日', disabled: d.key < today || (locked && f.opts.some((c) => c.day === d.key && c.i != null)) || (full && !has.has(d.key)), onclick: () => { if (has.has(d.key)) f.opts = f.opts.filter((c) => c.day !== d.key); else f.opts.push({ text: '', pic: null, day: d.key, at: '' }); f.opts.sort((a, b) => (a.day + a.at).localeCompare(b.day + b.at)); if (err) err = ''; v.redraw(); } }, String(d.day)) : h('i', { key: d.key })))));
    };
    const wrong = (t) => { err = t; v.redraw.now(); v.body.scrollTo({ top: 0 }); };
    const save = async () => {
      const title = f.title.replace(/\s+/g, ' ').trim(), body = f.body.trim(), name = (c) => (days() ? ((d) => d.m + ' 月 ' + d.d + ' 日 ' + d.w + (c.at ? ' ' + c.at : ''))(dayOf(c.day + 'T' + (c.at || '00:00'))) : c.text.replace(/\s+/g, ' ').trim()), list = real(), names = list.map(name);
      if (!title) return wrong('寫一下要問什麼。'); if (new Set(names).size < names.length) return wrong('有兩個選項是一樣的。');
      const least = f.open ? 1 : 2; if (list.length + (x ? kids.length : 0) < least) return wrong(days() ? '至少挑兩個日子。' : '至少寫兩個選項。');
      if (UNTIL[f.when]) f.until = UNTIL[f.when]();   // 「1 小時後」從送出的時候算起
      if (f.when && !(f.until > s.now() + 6e4)) return app.toast('截止時間要在現在之後');
      const rules = { until: f.until && f.when ? new Date(f.until).toISOString() : null, open: f.open || null, quorum: f.quorum || null }, how = { many: f.way !== 'one' || null, max: f.way === 'some' ? Math.max(2, Math.min(f.max, f.open ? 12 : list.length)) : null, rank: f.way === 'rank' || null, secret: f.secret || null, show: f.show || null }, day = (c) => (c.day ? c.day + (c.at ? 'T' + c.at : '') : null), any = (a) => { let n = a.length; while (n && !a[n - 1]) n--; return n ? a.slice(0, n) : null; };
      if (x) {
        // 原來的選項照位置改；新加的走「加選項」那條路，兩個人同時加也不會撞號
        const at = new Map(list.filter((c) => c.i != null).map((c) => [c.i, c])), base = x.data.options || [], put = (fn) => base.map((_, i) => (at.has(i) ? fn(at.get(i)) : null));
        const data = locked ? rules : { ...rules, ...how, options: pad(base.map((_, i) => (at.has(i) ? name(at.get(i)) : '')), { rank: f.way === 'rank', open: f.open }), pics: any(put((c) => c.pic)), dates: any(put(day)) };
        if (!(await keep(app, x, { title, body, data }, (n) => '題目現在是「' + n.title + '」。'))) return; for (const c of list) if (c.i == null) await s.add('option', { parent: x.id, title: name(c), data: { pic: c.pic || null, day: day(c) } });
        saved = true; v.close(); app.toast('改好了'); return;
      }
      const p = s.add('poll', { title, body, data: { ...rules, ...how, options: pad(names, { rank: f.way === 'rank', open: f.open }), pics: any(list.map((c) => c.pic)), dates: any(list.map(day)) } }), y = await p;
      saved = true; prefs.set(key, null); if (f.tell) app.share(y).catch((e) => stage.fail(e)); const v0 = v; openPoll(app, y.id); setTimeout(() => stage.views.includes(v0) && stage.pop(v0), 340);
    };
    v.foot(btn(x ? '儲存' : '發起投票', app.run(save), { kind: 'main' }));
  });
}
editPoll.n = 0;
/** 範本的小圖：一張張縮小的選票 */
export const mini = (k) => h('i.poll-mini', { class: k || 'blank', 'aria-hidden': 'true' }, k === 'days' ? Array.from({ length: 12 }, (_, i) => h('s', { class: i === 6 && 'on' })) : k === 'two' ? [h('b', '1'), h('b', '2')] : [h('u'), h('u'), h('u')]);
