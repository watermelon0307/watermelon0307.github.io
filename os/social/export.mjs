// 匯出資料：一張裝箱單。勾好要裝的，在這台裝置上做成一個壓縮檔；怎麼拿在 export/gather.mjs，網頁怎麼寫在 export/paper.mjs。
// 聊天多的人要裝好一陣子：離開這一頁照樣繼續，回來看得到裝到哪裡；關掉整個「好友」才會停。
import { h, svg, icon, btn, row, list, section, name, nameOf, field, input, chips, waiting, broken, empty, css, time } from './kit.mjs';
import { rpc, uid } from './net.mjs';
import { save } from './media.mjs';
import { go } from './go.mjs';
import { bytes } from './chatkit.mjs';
import { toAccount } from './safety.mjs';
import { Job } from './export/gather.mjs';

const num = (n) => Number(n || 0).toLocaleString('en-US'), sum = (z, ...keys) => keys.reduce((n, k) => n + (z.n[k] || 0), 0);
/** 裝箱單上的每一行：[代號, 名字, 有幾筆]。聊天、小程式的數字要看有哪些聊天室 */
const LINES = [['people', '好友與標籤', (z) => sum(z, 'friends')], ['chats', '聊天記錄', (z, rooms) => rooms.reduce((n, r) => n + r.count, 0)], ['moments', '動態', (z) => sum(z, 'moments')], ['cards', '名片', (z) => sum(z, 'cards', 'kept')],
  ['home', '主頁和留言', (z) => sum(z, 'home', 'guests', 'gifts')], ['den', '坑單與收藏', (z) => sum(z, 'works', 'lists', 'oshi', 'goods', 'vault', 'favs', 'marks')], ['mini', '小程式內容', (z, rooms) => rooms.reduce((n, r) => n + (z.mini[r.id] || 0), 0)]];
const SPANS = [['', '全部'], ['12', '最近一年'], ['3', '最近三個月'], ['day', '自己選']];

// 打包的工作和勾選都放在這裡，不放在頁面裡：關掉這一頁再回來，還是同一張單子
let job = null, pick = { off: new Set(), rooms: new Set(), span: '', day: '', pics: true };   // off、rooms 都記「不要的」，新的聊天室預設會裝
const eyes = new Set(), busy = () => !!job && (job.state === 'run' || job.state === 'wait');

/** 紙箱：打開的 → 越裝越滿 → 封起來 */
function box(state, part) {
  const p = (d, cls) => svg('path.' + cls, { d }), sheet = (x, y, w, a) => svg('g', { transform: `rotate(${a} ${x + w / 2} 60)` }, svg('rect.f', { x, y, width: w, height: 46, rx: 2.5 }), svg('path', { d: `M${x + 6} ${y + 9}h${w - 12}M${x + 6} ${y + 16}h${w - 17}` }));
  const shut = state === 'done', front = p('M22 46h96v62H22z', 'f'), label = svg('path', { d: 'M32 88h26M32 95h17' });
  return svg('svg.ac-pic.ac-carton', { viewBox: '0 0 140 109', width: 140, height: 109, 'data-so': '', 'aria-hidden': 'true', class: shut && 'shut' },
    shut ? [p('M22 46l11-13h74l11 13z', 'f'), front, p('M62 33h16l2 13v15H60V46z', 't'), label]
      : [p('M33 33h74l5-15H28z', 'f'), p('M22 46l11-13h74l11 13z', 's'), svg('g.in', { style: { transform: `translateY(${Math.round((1 - part) * 40)}px)` } }, sheet(40, 12, 27, -7), sheet(76, 15, 26, 8), sheet(57, 7, 29, 1)), front, p('M22 46l11-13-19-9L3 38z', 'f'), p('M118 46l-11-13 19-9 11 14z', 'f'), p('M22 46h96l4 13H18z', 'f'), label]);
}

export async function openExport(stage) {
  await css(import.meta.url, './account.css');
  if (job && job.owner !== uid()) { job.stop(); job = null; pick = { off: new Set(), rooms: new Set(), span: '', day: '', pics: true }; }
  return stage.push((v) => {
    v.title('匯出資料');
    let z = null, rooms = [], err = null;
    /** 從哪一刻開始；全部＝null */
    const since = () => { const d = new Date(); if (pick.span === 'day') return pick.day ? new Date(time.fromKey(pick.day)).toISOString() : null; if (!pick.span) return null; d.setMonth(d.getMonth() - pick.span); return d.toISOString(); };
    const load = async () => {
      try {
        const [r, s] = await Promise.all([rpc('rooms'), rpc('export_sizes', { p_since: since() })]), n = (id) => s.rooms[id]?.n || 0, size = (id) => s.rooms[id]?.bytes || 0;
        rooms = r.rooms.map((x) => { const channels = (r.channels || []).filter((c) => c.parent === x.id && n(c.id)), all = [x, ...channels]; return { ...x, name: x.kind === 'direct' ? nameOf(x.peer) : x.name || '群聊', channels, count: all.reduce((t, c) => t + n(c.id), 0), bytes: all.reduce((t, c) => t + size(c.id), 0) }; });
        z = s; err = null;
      } catch (e) { if (z) throw e; err = e; }
      if (v.alive) v.redraw();
    };
    const picked = () => rooms.filter((r) => r.count && !pick.rooms.has(r.id)), on = (key) => !pick.off.has(key), flip = (set, key) => { if (!set.delete(key)) set.add(key); v.redraw(); };
    const lines = () => LINES.map(([key, label, count]) => ({ key, name: label, of: count(z, key === 'chats' ? picked() : rooms), any: count(z, rooms) })).filter((l) => l.any);
    const weight = () => (on('chats') ? picked().reduce((n, r) => n + r.bytes, 0) : 0) + (['moments', 'cards', 'home', 'den'].some(on) ? z.media.bytes : 0);

    const start = () => {
      const parts = lines().filter((l) => l.of && on(l.key)); if (!parts.length) return;
      job = new Job({ parts, rooms: picked(), all: rooms, sizes: z, pics: pick.pics }, () => {
        eyes.forEach((f) => f());
        if (job?.state !== 'run' && ![...eyes].some((f) => f.seen())) stage.toast(job.state === 'done' ? '打包好了' : '打包停了', { action: { label: '去看', run: () => go(stage, 'export') } });
      });
      const base = stage.views[0], old = base.ask;   // 最底下那一頁一關，整個視窗就關了，打包也跟著停：先問一句
      base.ask = async () => { if (busy() && !await stage.confirm({ title: '還在打包，要離開嗎？', text: '關掉「好友」就會停，裝到一半的會丟掉。', ok: '離開', danger: true })) return false; base.ask = old; stage.back(); return false; };
      job.run().finally(() => { base.ask = old; }); v.redraw();
    };
    const again = () => { job.stop(); job = null; load(); v.redraw(); };
    const keep = stage.run(async () => { if (await save(job.blob, job.name, 'application/zip')) { job.saved = true; v.redraw(); } });

    const chooser = () => {
      const l = stage.sheet({ title: '要裝哪些聊天', full: true, body: () => {
        const all = rooms.filter((r) => r.count), none = all.every((r) => pick.rooms.has(r.id)), set = stage.run(async () => { await load(); l.redraw(); });
        return [chips(SPANS, pick.span, (x) => { pick.span = x; l.redraw(); if (x !== 'day' || pick.day) set(); }, { label: '哪段時間', key: 'span' }),
          pick.span === 'day' && field('從哪一天開始', input({ type: 'date', value: pick.day, label: '從哪一天開始', oninput: (x) => { pick.day = x; if (x) set(); } })),
          section('', { key: 'rooms', tight: true, note: all.length ? '清掉的訊息、進群以前的、封鎖的人說的話，不會在裡面。' : null }, h('div.ac-all', h('h2', all.length ? all.length + ' 個聊天室' : '這段時間沒有聊天'), all.length > 0 && h('button', { onclick: () => { pick.rooms = new Set(none ? [] : all.map((r) => r.id)); v.redraw(); l.redraw(); } }, none ? '全選' : '全部不選')),
            all.length > 0 && list(all.map((r) => row({ key: r.id, person: r.peer || { id: r.id, nick: r.name, avatar: r.avatar }, group: r.kind === 'group', size: 40, title: name(r.name), value: num(r.count), checked: !pick.rooms.has(r.id), square: true, onclick: () => { flip(pick.rooms, r.id); l.redraw(); } }))))];
      }, foot: btn('好了', () => l.close(), { kind: 'main' }) });
    };

    /** 一行：勾、名字、虛線、數字。打包的時候虛線從左邊填過去 */
    const line = (o) => h('div.ac-ln', { key: o.key, class: o.state }, h(o.flip ? 'button' : 'div', { onclick: o.flip, role: o.flip && 'checkbox', 'aria-checked': o.flip && !!o.on, 'aria-label': o.flip && o.name + '，' + [o.value, o.unit].filter(Boolean).join(' ') },
      h('span.so-check.sq', { class: !o.flip && (o.state === 'miss' ? 'no' : o.on && 'on') }, icon(o.state === 'miss' ? 'x' : 'check')), h('span.w', o.name), h('i', { style: { '--v': o.part ?? 0 } }), h('b', o.value, o.unit && h('small', o.unit))), o.more);
    const local = () => { let L = null; try { L = window.top.__yuwenLocal; } catch { /* 不在桌面裡 */ } if (L?.backup) L.backup(); else toAccount(''); };

    const choosing = () => {
      const all = lines(), some = all.some((l) => l.of && on(l.key)), span = pick.span === 'day' ? (pick.day ? time.date(time.fromKey(pick.day)) + '之後' : '全部時間') : { '': '全部時間', 12: '最近一年', 3: '最近三個月' }[pick.span], [size, unit] = bytes(weight()).split(' ');
      if (!all.length) { v.foot(); return empty({ key: 'empty', icon: 'package', title: '還沒有東西可以裝', text: '聊過天、發過動態之後，會列在這裡。角色和這台裝置上的存檔另外備份。', action: { label: '備份這台的存檔', onclick: local } }); }
      v.foot(btn('開始打包', start, { kind: 'main', key: 'go', disabled: !some }));
      return h('div.ac-ex', { key: 'ex' }, h('header.ac-top', { key: 'top' }, h('div.x', h('h2', '裝箱單'), h('p', '打勾的會裝成一個檔案')), box('', 0)),
        h('div.ac-lines', { key: 'lines' }, all.map((l) => line({ ...l, on: l.of && on(l.key), value: num(l.of), flip: () => flip(pick.off, l.key), state: !on(l.key) && 'off', more: l.key === 'chats' && on('chats') && h('button.ac-sub', { onclick: chooser }, h('span', picked().length + ' 個聊天室，' + span), icon('chevron-right', 16)) })),
          weight() > 0 && h('div.ac-last', { key: 'last' }, line({ key: 'pics', name: '照片和檔案的原檔', on: pick.pics, value: size, unit, flip: () => { pick.pics = !pick.pics; v.redraw(); }, state: !pick.pics && 'off' }))),
        h('p.ac-fine', { key: 'fine' }, '檔案不會加密，拿到的人都打得開，裡面也有朋友說的話。角色和這台裝置上的存檔不在這一箱，要', h('button', { onclick: local }, '另外備份'), '。'));
    };
    const packing = () => {
      const s = job.state, done = s === 'done', [n, unit] = done ? bytes(job.size).split(' ') : [Math.min(99, Math.floor(job.part * 100)), '%'], sub = { run: job.slow ? '拿得太快了，休息幾秒再繼續' : '正在裝' + (job.say || job.at?.name || '…'), wait: job.why, lost: job.why, done: job.saved ? '存好了，點一下會解開\n從「先看這裡」讀起' : job.name }[s];
      v.foot(...(done ? [btn('重新選', again, { key: 'again' }), btn(job.saved ? '再存一次' : '存到這台裝置', keep, { kind: job.saved ? '' : 'main', key: 'keep' })] : s === 'lost' ? [btn('重新打包', again, { kind: 'main', key: 'again' })] : s === 'wait' ? [btn('不裝了', again, { key: 'drop' }), btn('接著裝', () => job.resume(), { kind: 'main', key: 'on' })] : [btn('停下來', () => job.pause(), { key: 'stop' })]));
      return h('div.ac-ex', { key: 'ex' }, h('header.ac-top', { key: 'top', role: 'status' }, h('div.x', h('b', String(n), h('small', unit)), h('p', { 'data-no-hans': '' }, sub)), box(s, job.part)),
        h('div.ac-lines', { key: 'lines' }, job.lines.map((l) => line({ key: l.key, name: l.name, on: l.state === 'ok', state: l.state || 'next', part: l.state === 'ok' ? 1 : l.state ? Math.min(1, l.done / Math.max(1, l.of)) : 0, value: num(l.state ? l.done : l.of) })),
          job.photos > 0 && h('div.ac-last', { key: 'last' }, line({ key: 'pics', name: '照片和檔案的原檔', on: done, state: done ? 'ok' : 'run', part: done ? 1 : job.part, value: num(job.photos) }))),
        s === 'run' && h('p.ac-fine', { key: 'fine' }, '可以先去看別的，不要關掉「好友」就好。'), done && h('p.ac-fine', { key: 'fine' }, '檔案沒有加密，放在只有你打得開的地方。'),
        job.lack.length > 0 && section('沒有裝到的', { key: 'lack' }, h('ul.ac-lack', job.lack.map((x, i) => h('li', { key: i }, h('b', { 'data-no-hans': '' }, x.what), h('small', x.why))))));
    };
    v.draw(() => { if (job && job.state !== 'off') return packing(); if (err) return broken(err, load); return z ? choosing() : waiting(); });
    const eye = Object.assign(() => v.redraw(), { seen: () => v.alive && stage.top === v }); eyes.add(eye); v.on(() => eyes.delete(eye));
    if (!job) load(); else if (!z) load().catch(() => {});
  });
}
