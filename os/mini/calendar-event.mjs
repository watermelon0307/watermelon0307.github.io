// 共同日程：一件事的頁面。上面是日曆紙與時間，中間是要知道的事，底下是我的回覆。
import { h, icon, btn, row, list, section, empty, avatar, name } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { leaf, person, who, canEdit, answer, otherTime, moved, decide, take, cancel, sayButtons, stateLine, changed } from './calendar-parts.mjs';
import { edit, form } from './calendar-edit.mjs';
import { said, SAY, SAY_ASK, roll, pick, dateLine, dateShort, timeLine, repeatLine, remindLine, zoneLine, REMIND, REMIND_DAY } from './calendar-core.mjs';

/** openEvent(app, 編號, 哪一次)；哪一次＝活動當地的日期，沒給就是下一次 */
export function openEvent(app, id, key) {
  const s = app.store;
  return app.page((v) => {
    v.title('約定', { sub: app.room.title });
    const get = () => s.get(id);
    // 重複的約定、本來說會到：先問是這一次還是之後都不去
    const away = (x, o) => (x.data.repeat && !x.state && o && said(x, app.me)?.s === 'yes' && !said(x, app.me).not?.includes(o.key) ? async () => { const r = await app.stage.choose({ title: '不去哪一次？', items: [{ id: 'one', icon: 'calendar', title: '只有 ' + dateShort(o.at) }, { id: 'all', icon: 'repeat', title: '之後都不去' }] }); if (r) return r === 'one' ? once(pick(x, o.key)) : answer(app, x, 'no'); } : undefined);
    const once = (o) => { const x = o.x, mine = said(x, app.me) || {}, not = mine.not || [], off = not.includes(o.key); return answer(app, x, mine.s || 'yes', { not: off ? not.filter((k) => k !== o.key) : [...not, o.key] }).then((r) => r && app.stage.toast(off ? '這次會到' : '這次不去，其他次照舊')); };
    const skip = async (o) => { if (!await app.stage.confirm({ title: '取消這一次？', text: dateLine(o.at) + '這次不辦，之後照舊。', ok: '取消這次', cancel: '先不要', danger: true })) return; try { await s.save(o.x.id, { data: { skip: [...(o.x.data.skip || []), o.key] } }); changed(); app.stage.toast('這次取消了'); v.close(); } catch (e) { oops(app, v.redraw)(e); } };
    const remove = async (x) => { if (!await app.stage.confirm({ title: '刪掉「' + x.title + '」？', text: x.data.repeat ? '每一次都會一起刪掉，回覆也會不見。' : '大家的回覆也會一起不見。', ok: '刪掉', danger: true })) return; v.close(); try { await s.drop(x.id); changed(); app.stage.toast('已刪除', { action: { label: '復原', run: () => s.restore(x.id).then(changed, (e) => app.stage.fail(e)) } }); } catch (e) { oops(app)(e); } };
    const alarm = async (x) => {
      const mine = said(x, app.me) || {}, set = x.data.allDay ? REMIND_DAY : REMIND, now = 'r' in mine ? (mine.r === false ? null : mine.r) : x.data.remind ?? null;
      const r = await app.stage.choose({ title: '我的提醒', value: now ?? 'off', items: set.map(([k, t]) => ({ id: k ?? 'off', title: t })) }); if (r == null) return;
      await answer(app, x, mine.s || 'maybe', { r: r === 'off' ? false : r });
    };
    v.right(app.more(() => {
      const x = get(); if (!x) return []; const o = pick(x, key), can = canEdit(app, x), on = x.state === '';
      return [
        can && x.state !== 'canceled' && { icon: 'pencil', label: '修改', run: () => form(app, edit(x)) },
        x.data.repeat && on && said(x, app.me)?.s === 'yes' && o && { icon: 'calendar', label: said(x, app.me).not?.includes(o.key) ? '這次會到' : '這次不去', run: () => once(o) },
        can && x.data.repeat && on && o && { icon: 'calendar', label: '取消這一次', run: () => skip(o) },
        can && x.state === 'canceled' && { icon: 'undo', label: '恢復約定', run: async () => { try { await s.save(id, { state: x.data.sure ? '' : 'ask' }); changed(); } catch (e) { oops(app, v.redraw)(e); } } },
        can && x.state !== 'canceled' && { icon: 'ban', label: x.state === 'ask' ? '收回' : '取消約定', bad: true, run: () => cancel(app, x) },
        can && { icon: 'trash', label: '刪除', bad: true, run: () => remove(x) }
      ];
    }, { share: () => (get()?.state === 'canceled' ? null : get()) }));

    v.draw(() => {
      const x = get(); if (!x) { v.foot(); return empty({ icon: 'calendar', title: '這個約定已經刪除', action: { label: '返回', onclick: () => v.close(), kind: 'ghost' } }); }
      const o = pick(x, key), r = roll(app.room, x, x.data.repeat && o?.key), ask = x.state === 'ask', gone = x.state === 'canceled', mine = said(x, app.me), can = canEdit(app, x), words = ask ? SAY_ASK : SAY;
      const now = mine && 'r' in mine ? mine.r : x.data.remind, zone = o && zoneLine(x, o.at), rep = repeatLine(x);
      const facts = [
        x.data.place && row({ key: 'place', icon: 'map-pin', title: name(x.data.place), wrap: true, class: 'mcal-full' }),
        rep && row({ key: 'rep', icon: 'repeat', title: rep, wrap: true }),
        !gone && !ask && row({ key: 'bell', icon: 'bell', title: '我的提醒', value: remindLine(now, x.data.allDay), onclick: locked(app) ? null : () => alarm(x) })
      ].filter(Boolean);
      const group = (label, people) => (people.length ? h('div.mcal-roll', { key: label }, h('small', label + (people.length > 1 ? ' ' + people.length : '')), h('div', people.slice(0, 40).map((m) => person(app, m.p)), people.length > 40 && h('span.mcal-who', '還有 ' + (people.length - 40) + ' 人'))) : null);
      const buttons = [
        ask && !app.room.direct && x.author === app.me ? btn('就這樣約', app.stage.run(() => decide(app, x)), { kind: 'main' }) : null,
        !(ask && x.author === app.me && !mine?.stale && mine?.s === 'yes') ? h('div.mcal-say', sayButtons(app, x, away(x, o), x.data.repeat && o?.key)) : app.room.direct ? btn('改時間', app.stage.run(() => otherTime(app, x))) : null
      ];
      v.foot(locked(app) || gone ? [] : buttons);
      return [
        lockBar(app),
        h('div.mcal-hero', { key: 'hero', class: gone && 'gone' }, leaf(o.at, { big: true, off: gone }), h('div', h('h2', x.title), h('p', o.allDay ? (o.last === o.first ? '整天' : dateShort(o.at) + ' – ' + dateShort(o.end)) : timeLine(o)), zone && h('p', { style: { fontSize: '13px' } }, zone))),
        (ask || gone || mine?.stale) && h('p.mcal-state', { key: 'state', class: gone && 'quiet' }, icon(gone ? 'ban' : ask || mine?.stale ? 'hourglass' : 'calendar-check'), h('span', stateLine(app, x) + (ask && !/等你|再確認/.test(stateLine(app, x)) ? '，還沒放進日程' : ''))),
        facts.length ? section(null, { key: 'facts', tight: true }, list(facts)) : null,
        x.body ? section('說明', { key: 'body' }, h('div.so-card', h('p.mcal-note', { 'data-no-hans': '' }, x.body))) : null,
        x.data.poll ? section(null, { key: 'poll', tight: true }, list(row({ icon: 'vote', title: '看投票結果', onclick: () => app.open?.('poll', x.data.poll) }), x.data.film && row({ icon: 'film', title: '在觀影清單', onclick: () => app.open?.('watch', x.data.film) }))) : null,
        section(ask ? '誰可以' : '誰會到', { key: 'who' }, h('div.so-list',
          r.alt.map((m) => h('div.mcal-alt', { key: 'alt' + m.p }, avatar(app.room.person(m.p), 32), h('span.x', h('b', dateLine(Date.parse(m.v.t))), h('small', (x.data.allDay ? '' : timeLine({ at: Date.parse(m.v.t) }) + '・') + who(app, m.p) + '提議')), can && !locked(app) && m.p !== app.me && btn('改成這時', app.stage.run(() => (app.room.direct ? s.save(id, moved(x, Date.parse(m.v.t))).then(changed, oops(app, v.redraw)) : take(app, x, m.p))), { small: true, kind: 'soft' }))),
          group(words.yes, r.yes), group('候補', r.wait), group(words.maybe, r.maybe), group(words.no, r.no), group('未回覆', r.none)), x.data.cap ? h('p.so-note', '名額 ' + x.data.cap + ' 人，' + (r.wait.length || r.yes.length >= x.data.cap ? '額滿，之後的排候補' : '還有 ' + (x.data.cap - r.yes.length) + ' 位')) : null),
        h('p.so-note', { key: 'by', style: { margin: '14px calc(var(--pad) + 4px) 0' } }, who(app, x.author) + (x.author === app.me ? '提出' : ' 提出') + (x.data.msg ? '，來自聊天' : ''))
      ];
    });
  });
}
