// 定時與提醒：還沒送出去的話，和請 WARMTH 提醒我的那幾則，照時間排成一條。
//   openSchedule(stage, { room })            一個聊天室的；不給 room 就是全部
//   writeLater(stage, { room, name, … })     寫一則定時訊息（新的，或改一則還沒送的）；回傳存好的那一則或 null
//   askRemind(stage, { id, … })              「提醒我這則」：挑時間、存起來；回傳那個提醒或 null
import { h, icon, iconBtn, btn, area, row, list, switchRow, tag, name, empty, waiting, broken, time } from './kit.mjs';
import { rpc, uuid, watch, maybe } from './net.mjs';
import { pickRooms } from './share.mjs';
import { style, gist, hold, toMessage } from './chatkit.mjs';
import { askWhen } from './when.mjs';

const said = (t) => time.day(t) + ' ' + time.clock(t);

/** 寫（或改）一則定時訊息。o：{ room, name, id, body, due, meta, title } */
export async function writeLater(stage, o) {
  await style(); let body = o.body || '', due = o.due || 0, quiet = o.meta?.silent === true;
  const s = stage.sheet({ title: o.id ? '改這則定時訊息' : ['定時傳給 ', name(o.name)], focus: !o.body && 'textarea', body: () => h('div.ch-later', { key: 'w' },
    area({ value: body, max: 2000, rows: 3, tall: 260, placeholder: '到時候要說什麼', label: '內容', oninput: (x) => { body = x; foot(); } }),
    list(row({ key: 't', icon: 'clock', title: '時間', value: due ? said(due) : '還沒選', chevron: true, onclick: pickTime }), switchRow({ key: 'q', icon: 'bell-off', title: '不提醒對方', on: quiet, onchange: (x) => { quiet = x; } }))) });
  async function pickTime() { const t = await askWhen(stage, { title: '什麼時候送出', value: due, say: said }); if (t) { due = t; s.redraw(); foot(); } }
  const foot = () => s.open && s.foot(btn(due ? said(due) + ' 送出' : '選時間', stage.run(async () => {
    if (!due) return pickTime();
    const meta = { ...o.meta }; if (quiet) meta.silent = true; else delete meta.silent;
    s.close(await rpc('later_put', { p_id: o.id || uuid(), p_room: o.room, p_body: body, p_due: new Date(due).toISOString(), p_meta: meta }));
  }), { kind: 'main', disabled: !body.trim() || (!!due && due < Date.now()) }));
  foot(); const r = await s.done; return r && typeof r === 'object' ? r : null;
}
/** 提醒我這則。o：{ id 訊息編號, remind 已經有的提醒（改時間）, note } */
export async function askRemind(stage, o) {
  const t = await askWhen(stage, { title: '什麼時候提醒我', value: o.due, say: (x) => said(x) + ' 提醒我' }); if (!t) return null;
  return rpc('remind', { p_id: o.remind || uuid(), p_mid: o.id, p_due: new Date(t).toISOString(), p_note: o.note || '' });
}

export async function openSchedule(stage, { room } = {}) {
  await style();
  return stage.push((v) => {
    let d = null, error = null;
    const load = async () => { try { await maybe(rpc('later_due'), null).catch(() => {}); const r = await rpc('later_list', { p_room: room || null }); if (!v.alive) return; d = r; error = null; } catch (e) { error = d ? null : e; if (d) throw e; } v.redraw(); };
    const swap = (key, x) => { const all = d[key], i = all.findIndex((y) => y.id === x.id); if (i < 0) all.push(x); else all[i] = x; v.redraw(); };

    // ---------- 定時訊息 ----------
    const fix = async (o) => { const r = await writeLater(stage, { id: o.id, room: o.room, name: o.place, body: o.body, due: +new Date(o.due), meta: o.meta }); if (r && v.alive) swap('outbox', r); };
    const cancel = async (o) => {
      d.outbox = d.outbox.filter((x) => x !== o); v.redraw();
      try { await rpc('later_drop', { p_id: o.id }); } catch (e) { d.outbox.push(o); v.redraw(); stage.fail(e); return; }
      stage.toast('取消了，不會送出去', { action: { label: '復原', run: async () => { if (new Date(o.due) < Date.now()) return fix({ ...o, id: uuid(), due: 0 }); try { swap('outbox', await rpc('later_put', { p_id: uuid(), p_room: o.room, p_body: o.body, p_due: o.due, p_meta: o.meta })); } catch (e) { stage.fail(e); } } } });
    };
    const now = async (o) => { const r = await rpc('later_put', { p_id: o.id, p_room: o.room, p_body: o.body, p_due: new Date().toISOString(), p_meta: o.meta }); swap('outbox', r); await load(); const left = d.outbox.find((x) => x.id === o.id); if (!left) stage.toast('送出去了'); };
    const letter = (o) => h('button.it', { key: o.id, class: o.state === 'failed' && 'bad', onclick: () => fix(o), ...hold((el) => stage.menu(el, menu(o))) }, h('time', time.clock(o.due)),
      h('span.x', h('small.k', icon(o.silent ? 'bell-off' : 'send', 14), h('span.so-clip', '傳給 ', name(o.place))), h('span.b.so-clip3', { 'data-no-hans': '' }, o.body), o.state === 'failed' && h('small.why', o.why || '沒有送出去')));
    const menu = (o) => [{ icon: 'edit', label: o.state === 'failed' ? '重新排時間' : '改內容或時間', run: () => fix(o) }, { icon: 'send', label: '現在就送', run: () => now(o).catch((e) => stage.fail(e)) }, { icon: 'trash', label: '取消傳送', bad: true, run: () => cancel(o) }];

    // ---------- 提醒 ----------
    const shift = async (r) => { const n = await askRemind(stage, { id: r.mid, remind: r.id, note: r.note, due: r.state === 'rung' ? 0 : +new Date(r.due) }).catch((e) => { stage.fail(e); }); if (n && v.alive) swap('reminders', n); };
    const forget = async (r, say) => {
      d.reminders = d.reminders.filter((x) => x !== r); v.redraw();
      try { await rpc('remind_drop', { p_ids: [r.id] }); } catch (e) { d.reminders.push(r); v.redraw(); stage.fail(e); return; }
      stage.toast(say, { action: { label: '復原', run: async () => { if (new Date(r.due) < Date.now()) return shift({ ...r, id: uuid(), state: 'rung' }); try { swap('reminders', await rpc('remind', { p_id: uuid(), p_mid: r.mid, p_due: r.due, p_note: r.note })); } catch (e) { stage.fail(e); } } } });
    };
    const bell = (r) => h('button.it', { key: r.id, class: r.state === 'rung' && 'rung', onclick: () => toMessage(r.room, r.mid), ...hold((el) => stage.menu(el, [{ icon: 'arrow-up-right', label: '在聊天裡看', run: () => toMessage(r.room, r.mid) }, { icon: 'clock', label: '改時間', run: () => shift(r) }, { icon: 'trash', label: '不用提醒了', bad: true, run: () => forget(r, '不提醒了') }])) }, h('time', time.clock(r.due)),
      h('span.x', h('small.k', icon('bell', 14), h('span.so-clip', '提醒我', !room && [' ', name(r.place)])), h('span.b.so-clip2', { 'data-no-hans': '' }, name(r.by), '：', gist(r.kind, r.text))));

    /** 照天分組；放在最上面的是要處理的（沒送出去的、響過還沒看的） */
    const days = () => {
      const all = [...d.outbox.filter((o) => o.state === 'wait').map((o) => [+new Date(o.due), letter(o)]), ...d.reminders.filter((r) => r.state === 'wait').map((r) => [+new Date(r.due), bell(r)])].sort((a, b) => a[0] - b[0]), out = [];
      for (const [t, el] of all) { const k = time.dayKey(t); if (out.at(-1)?.k !== k) out.push({ k, t, all: [] }); out.at(-1).all.push(el); }
      return out.map((g) => { const near = time.dayGap(g.t) < 3; return h('section', { key: g.k }, h('h2', near ? time.day(g.t) : time.date(g.t), h('small', near ? time.date(g.t) + ' ' + time.weekday(g.t) : time.weekday(g.t))), h('div.r', g.all)); });
    };
    const add = async () => {
      const to = room ? [{ id: room, name: (await rpc('room', { p_room: room }).then((r) => (r.kind === 'direct' ? r.peer?.remark || r.peer?.nickname : r.name)).catch(() => '')) || '這個聊天' }] : await pickRooms(stage, { title: '定時傳給', max: 1, note: false }); if (!to?.length || !v.alive) return;
      const r = await writeLater(stage, { room: to[0].id, name: to[0].name }); if (r && v.alive) { swap('outbox', r); stage.toast(said(r.due) + ' 會送出去'); }
    };

    v.title('定時與提醒'); v.right(iconBtn('plus', '寫一則定時訊息', stage.run(add)));
    v.draw(() => {
      if (error) return broken(error, load); if (!d) return waiting();
      const failed = d.outbox.filter((o) => o.state === 'failed'), rung = d.reminders.filter((r) => r.state === 'rung');
      if (!d.outbox.length && !d.reminders.length) return empty({ icon: 'clock', title: '還沒有排好的事', text: '長按「送出」可以挑時間再傳；長按一則訊息可以請 WARMTH 晚點提醒你。', action: { label: '寫一則', onclick: stage.run(add), kind: 'soft' } });
      return h('article.ch-plan', { key: 'plan' },
        failed.length > 0 && h('section.top', { key: 'failed' }, h('h2', '沒有送出去', tag(String(failed.length), { quiet: true })), h('div.r', failed.map(letter))),
        rung.length > 0 && h('section.top', { key: 'rung' }, h('h2', '提醒過的'), h('div.r', rung.map((r) => h('div.done', { key: r.id }, bell(r), h('button.ok', { 'aria-label': '看過了', onclick: () => forget(r, '收起來了') }, icon('check', 20)))))),
        days(), !d.cron && d.outbox.some((o) => o.state === 'wait') && h('p.so-note', { key: 'cron' }, '時間到了，要等你打開 WARMTH 才會送出去。'));
    });
    load().catch(() => {}); v.onShow(() => load().catch(() => {})); v.on(watch(['prefs'], load));
  });
}
