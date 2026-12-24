// 自動化：「當……就……」。規則由伺服器執行，這裡只負責寫規則、開關、看紀錄。句子與資料的樣子在 flow-core.mjs。
// 只有管理者（兩個人的聊天是雙方）能改；其他人看得到有哪些規則、做過什麼。
import { h, icon, btn, iconBtn, row, list, section, empty, field, area, input, chips, segmented, stepper, switchRow, toggle, time, css, clone } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { WHEN, THEN, WEEK, STARTS, groupOnly, zone, whenText, thenText, brief, plain, shown, codes, slots } from './flow-core.mjs';
await css(import.meta.url, './flow.css');

const MOST = 20;
export default {
  open(app, item) {
    const s = app.store; let all = false; const lead = () => app.lead && !locked(app);
    app.page((v) => {
      const fail = oops(app, () => v.redraw());
      v.title('自動化', { sub: app.room.title });
      v.draw(() => {
        const rules = s.list('rule'), runs = s.list('run').sort((a, b) => b.made - a.made), can = lead(), room = rules.length < MOST;
        v.right(app.more([], {})); v.foot(can && rules.length ? btn('新增規則', () => (room ? edit(null) : app.toast('最多 ' + MOST + ' 條規則')), { kind: 'main', block: true, icon: 'plus' }) : null);
        const starts = STARTS.filter((x) => !(x.group && app.room.direct));
        return [lockBar(app),
          rules.length ? section(null, { key: 'rules', tight: true }, h('div.so-list', rules.map(one))) : can ? h('div.mf-lead', { key: 'lead' }, h('h2', '挑一條開始')) : empty({ icon: 'workflow', title: '還沒有規則', text: '管理者可以新增。' }),
          !rules.length && can && section(null, { key: 'starts', tight: true }, h('div.so-list', starts.map((x) => h('button.mf-rule', { key: x.when.t, onclick: () => edit(null, x) }, h('span.so-tile.t7', icon(WHEN[x.when.t][1])), h('span.x', h('b', plain(x.then.text)), h('small', brief(x))), icon('chevron-right', 'chev'))))),
          !rules.length && can && h('div.mf-own', { key: 'own' }, btn('自己寫一條', () => edit(null), { icon: 'plus' })),
          runs.length ? section('執行紀錄', { key: 'runs', more: runs.length > 6 && { label: all ? '收起' : '全部', onclick: () => { all = !all; v.redraw(); } } }, h('div.so-list', (all ? runs : runs.slice(0, 6)).map((x) => h('div.mf-run', { key: x.id, class: !x.data.ok && 'bad' }, icon(x.data.ok ? THEN[x.data.then]?.[1] || 'check' : 'circle-alert', 17), h('span', h('b', { 'data-no-hans': '' }, x.title), x.data.why && h('small', x.data.why)), h('time', time.ago(x.made)))))) : null
        ];
      });
      const one = (x) => { const on = x.state !== 'off', d = x.data; return h('div.mf-rule', { key: x.id, class: !on && 'off' }, h('button.o', { onclick: () => (lead() ? edit(x) : look(x)) }, h('span.so-tile', { class: on ? 't2' : 't7' }, icon(WHEN[d.when?.t]?.[1] || 'workflow')), h('span.x', h('b', { 'data-no-hans': '' }, d.then ? plain(d.then.text) : x.title), h('small', brief(d)))),
        lead() ? toggle(on, async (next) => { if (next && !d.when) { edit(x); throw new Error('先把規則寫完'); } await s.save(x.id, { state: next ? '' : 'off' }); }, (d.then?.text || x.title) + '：開關') : h('em', on ? '開啟' : '關閉')); };
      const look = (x) => app.stage.sheet({ title: '規則', body: () => [say(x.data), h('p.so-note', { style: { margin: '16px 0 0' } }, app.room.nameOf(x.author) + '建立・' + (x.state === 'off' ? '已關閉' : '開啟中'))] });
      function edit(x, from) {
        const d = clone(x?.data.when ? x.data : from ? { when: from.when, then: from.then } : { when: { t: 'word', w: '' }, then: { t: 'say', text: '' } }), direct = app.room.direct; d.when.at ||= '20:00'; d.then.text = shown(d.then.text); let ta = null, days = d.when.days || [1, 2, 3, 4, 5, 6, 7], date = d.when.date || '', due = d.then.t === 'todo' ? d.then.days ?? null : 1, gap = d.then.t === 'event' ? d.then.days : 7, at = d.then.at || '19:00';
        const pack = () => { const w = d.when.t === 'word' ? { t: 'word', w: d.when.w || '' } : d.when.t === 'time' ? { t: 'time', at: d.when.at, tz: zone(), ...(date ? { date } : { days }) } : { t: d.when.t }, k = d.then.t, t = { t: k, text: codes(d.then.text), ...(k === 'say' ? { loud: !!d.then.loud } : k === 'todo' ? (due == null ? {} : { days: due }) : k === 'event' ? { days: gap, at } : {}) }; return { when: w, then: t, tz: zone() }; }, first = JSON.stringify(pack());
        app.push((e) => {
          e.title(x ? '編輯規則' : '新增規則'); if (x) e.right(iconBtn('trash', '刪除', app.run(async () => { if (!await app.stage.confirm({ title: '刪除規則', text: '不會再執行，紀錄會留著。', ok: '刪除', danger: true })) return; e.ask = null; await s.drop(x.id); e.close(); })));
          const kind = (map, cur, set) => h('div.mf-kinds', { role: 'radiogroup' }, Object.entries(map).filter(([k]) => !(direct && groupOnly.has(k))).map(([k, [label, ic]]) => h('button', { key: k, role: 'radio', 'aria-checked': cur === k, onclick: () => { set(k); e.redraw(); } }, icon(ic, 21), h('span', label))));
          const put = (t) => { const i = ta.selectionStart ?? ta.value.length, n = ta.value.slice(0, i) + t + ta.value.slice(ta.selectionEnd ?? i); ta.value = n.slice(0, 120); d.then.text = ta.value; ta.focus(); ta.setSelectionRange(i + t.length, i + t.length); e.redraw(); };
          e.draw(() => {
            const w = d.when, t = d.then, p = pack(), ready = p.then.text.trim() && (w.t !== 'word' || (w.w || '').trim().length >= 2) && (w.t !== 'time' || date || days.length), dirty = JSON.stringify(p) !== first && (x || p.then.text);
            e.ask = dirty ? () => app.stage.confirm({ title: '放棄編輯', text: x ? '改過的地方不會保留。' : '這條規則不會保留。', ok: '放棄', danger: true }) : null;
            e.foot(btn(x ? '儲存' : '開啟', app.run(async () => { const patch = { title: p.then.text.trim().slice(0, 40), data: pack(), state: '' }; if (x) await s.save(x.id, patch); else await s.add('rule', { ...patch, pos: s.after(s.list('rule')) }); e.ask = null; e.close(); app.toast(x ? '已儲存' : '規則已開啟'); }), { kind: 'main', block: true, disabled: !ready }));
            return [h('div.mf-say', { key: 'say' }, say(p)),
              section('當', { key: 'when' }, kind(WHEN, w.t, (k) => { w.t = k; }),
                w.t === 'word' && field('關鍵字', input({ value: w.w, max: 20, placeholder: '至少 2 個字', oninput: (q) => { w.w = q; e.redraw(); } }), { key: 'w', hint: '所有人都會知道這條規則。訊息只在伺服器比對，不會交給 AI。' }),
                w.t === 'time' && h('div.mf-time', { key: 'time' }, segmented([['', '重複'], ['1', '只有一次']], date ? '1' : '', (k) => { date = k ? time.toInput(Date.now() + 864e5).slice(0, 10) : ''; e.redraw(); }),
                  date ? field('日期', input({ type: 'date', value: date, onchange: (q) => { date = q || date; e.redraw(); } }), { key: 'date' }) : h('div.so-fld', { key: 'days' }, h('div.lb', '星期'), h('div.mf-week', { role: 'group' }, [...WEEK].map((c, i) => h('button', { key: c, 'aria-pressed': days.includes(i + 1), 'aria-label': '星期' + c, onclick: () => { days = days.includes(i + 1) ? days.filter((n) => n !== i + 1) : [...days, i + 1].sort(); e.redraw(); } }, c)))),
                  field('時間', input({ type: 'time', value: w.at, onchange: (q) => { w.at = q || w.at; e.redraw(); } }), { key: 'at' }))),
              section('就', { key: 'then' }, kind(THEN, t.t, (k) => { t.t = k; }),
                field(t.t === 'say' ? '提醒內容' : t.t === 'todo' ? '待辦內容' : t.t === 'event' ? '活動名稱' : '公告內容', area({ value: t.text, max: 120, rows: 2, placeholder: '想說的話', oninput: (q) => { t.text = q; e.redraw(); } }), { key: 'text' }),
                slots(w.t).length ? h('div.mf-slots', { key: 'slots' }, slots(w.t).map((q) => h('button.so-chip', { key: q, onmousedown: (z) => z.preventDefault(), onclick: (z) => { ta = z.currentTarget.closest('.so-sec').querySelector('textarea'); put(shown(q)); } }, icon('plus'), q === '{誰}' ? '名字' : '內容'))) : null,
                t.t === 'say' && h('div.so-list', { key: 'loud' }, switchRow({ title: '同時傳通知', on: !!t.loud, onchange: (on) => { t.loud = on; e.redraw(); } })),
                t.t === 'todo' && h('div.so-fld', { key: 'due' }, h('div.lb', '期限'), chips([[null, '不設'], [0, '當天'], [1, '隔天'], [3, '3 天'], [7, '一週']], due, (k) => { due = k; e.redraw(); })),
                t.t === 'event' && h('div.mf-pair', { key: 'ev' }, h('div.so-fld', h('div.lb', '幾天後'), stepper(gap, (n) => { gap = n; e.redraw(); }, { min: 1, max: 60, label: '幾天後' })), field('時間', input({ type: 'time', value: at, onchange: (q) => { at = q || at; e.redraw(); } }))))
            ];
          });
        });
      }
      if (item) queueMicrotask(() => { const x = s.get(item); if (x?.kind === 'rule') lead() ? edit(x) : look(x); });
    });
  }
};
/** 整條規則唸成一句話：寫的時候跟著變，看的人也看這一句 */
const say = (d) => h('p.mf-line', { 'data-no-hans': '' }, '當', h('b', whenText(d.when)), '，', h('br'), '就', h('b', thenText(d.then)), d.then?.text ? ['：', h('q', plain(d.then.text).replaceAll('「', '『').replaceAll('」', '』'))] : null);
