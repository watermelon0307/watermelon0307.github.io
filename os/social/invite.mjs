// 邀請連結：給還沒加的人一條自己的連結。可以限次數、限時間；一次性的可以免審核。
//   openInvites(stage)
// 一定要成立的事：
// · 免審核只能一次、最長 48 小時（伺服器也會擋）；其他的都要等我按接受。
// · 停用之後連結馬上不能用；已經加上的好友不受影響。備註只有自己看得到。
import { h, btn, iconBtn, row, list, section, field, input, chips, switchRow, empty, waiting, broken, name, copy, css } from './kit.mjs';
import { rpc, me, minor, watch, cache } from './net.mjs';
import { addLink, codeCard, saveCard, shareLink, qrReady } from './add.mjs';
await css(import.meta.url, './add.css');

const box = cache('invites');
const USES = [[1, '1 次'], [5, '5 次'], [20, '20 次'], [100, '100 次']], HOURS = [[1, '1 小時'], [24, '24 小時'], [168, '7 天'], [720, '30 天']];
/** 剩 2 天、剩 5 小時、剩 20 分鐘 */
const remain = (t) => { const ms = new Date(t) - Date.now(); return ms <= 0 ? '已過期' : ms > 48 * 36e5 ? '剩 ' + Math.ceil(ms / 864e5) + ' 天' : ms > 36e5 ? '剩 ' + Math.ceil(ms / 36e5 - .02) + ' 小時' : '剩 ' + Math.max(1, Math.ceil(ms / 6e4)) + ' 分鐘'; };
const alive = (x) => x.used < x.uses && new Date(x.expires) > Date.now();
const why = (x) => (x.used >= x.uses ? '已用完' : '已過期');
const label = (x) => x.title || (x.uses === 1 ? '一次性邀請' : '邀請連結');

export function openInvites(stage) {
  let all = box.get(), error = null;
  return stage.push((v) => {
    v.title('邀請連結');
    const put = (r) => { all = box.set(r.invites); error = null; if (v.alive) v.redraw(); return r; };
    const load = async () => { try { put(await rpc('invites')); } catch (e) { if (!all || e.code === 'MISSING') { all = null; error = e; } if (v.alive) v.redraw(); } };
    const make = stage.run(async () => {
      const x = await create(stage); if (!x) return;
      const had = new Set((all || []).map((i) => i.code)), r = put(await rpc('invites')), mine = r.invites.find((i) => i.code === x) || r.invites.find((i) => !had.has(i.code)); if (mine) one(stage, mine, put);
    });
    const line = (x) => row({ key: x.code, icon: 'link', tone: alive(x) ? 't1' : 't7', title: name(label(x)), tag: x.auto && alive(x) ? '免審核' : '', sub: '已用 ' + x.used + ' / ' + x.uses, value: alive(x) ? remain(x.expires) : why(x), onclick: () => one(stage, x, put) });
    v.draw(() => {
      if (!all) { v.foot(); return error ? broken(error, load) : waiting(); }
      const on = all.filter(alive), off = all.filter((x) => !alive(x)); v.foot(btn('建立連結', make, { kind: 'main', block: true, icon: 'plus' }));
      if (!all.length) return empty({ icon: 'link', title: '還沒有邀請連結', text: '可限制次數與期限，隨時停用' });
      return [on.length > 0 && list(on.map(line)), off.length > 0 && section('已失效', { key: 'off', more: { label: '清除', onclick: stage.run(async () => { for (const x of off) await rpc('invite_drop', { p_code: x.code }); await load(); }) } }, list(off.map(line)))];
    });
    v.on(watch(['list'], load, { first: true }).stop); v.onShow(load);
    // 剩下的時間會走：一分鐘重算一次就夠
    const t = setInterval(() => !document.hidden && all && v.redraw(), 60000); v.on(() => clearInterval(t));
  });
}

/** 建立一條；回傳代碼，取消是 undefined */
async function create(stage) {
  const f = { title: '', uses: 1, hours: 24, auto: false };
  const s = stage.sheet({ title: '建立邀請連結', body: () => [
    field('備註（僅自己可見）', input({ value: f.title, max: 24, placeholder: '例：社團招新', oninput: (t) => { f.title = t; } }), { key: 'title' }),
    h('div.so-fld', { key: 'uses' }, h('div.lb', '可用次數'), chips(USES, f.uses, (x) => { f.uses = x; if (x > 1) f.auto = false; s.redraw(); }, { label: '可用次數' })),
    h('div.so-fld', { key: 'hours' }, h('div.lb', '有效期限'), chips(HOURS, f.hours, (x) => { f.hours = x; if (x > 48) f.auto = false; s.redraw(); }, { label: '有效期限' })),
    !minor() && h('div.so-list.flat', { key: 'auto', style: { marginTop: '14px' } }, switchRow({ key: 'auto' + f.auto, title: '免審核', sub: '點擊即成為好友，限用一次', on: f.auto, onchange: (x) => { f.auto = x; if (x) { f.uses = 1; if (f.hours > 48) f.hours = 24; } s.redraw(); } }))
  ], foot: btn('建立', stage.run(async () => { const r = await rpc('invite_new', { p_opts: { title: f.title.trim(), uses: f.uses, hours: f.hours, auto: f.auto } }); s.close(r.invites[0]?.code); }), { kind: 'main', block: true }) });
  return s.done;
}

/** 一條邀請：二維碼名片、存圖、分享、停用 */
function one(stage, x, put) {
  let ready = !!window.qrcode, error = null;
  return stage.push((v) => {
    v.title('邀請連結');
    const p = me(), link = addLink(x.code), load = () => { error = null; qrReady().then(() => { ready = true; if (v.alive) v.redraw(); }, (e) => { error = e; if (v.alive) v.redraw(); }); };
    const stop = stage.run(async () => {
      if (alive(x) && !(await stage.confirm({ title: '停用這條連結？', text: '已經傳出去的連結與二維碼會立即失效，無法復原。', ok: '停用', danger: true }))) return;
      const live = alive(x); put(await rpc('invite_drop', { p_code: x.code })); stage.toast(live ? '連結已停用' : '已刪除'); if (v.alive) v.close();
    });
    const copyIt = stage.run(async () => { stage.toast((await copy(link)) ? '已複製連結' : '複製不了，請長按連結選取'); });
    v.draw(() => {
      const on = alive(x);
      v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [on && { icon: 'download', label: '存成圖片', run: stage.run(() => saveCard(v.inner.querySelector('.ad-card'), '邀請二維碼.png')) }, { icon: on ? 'unlink' : 'trash', label: on ? '停用連結' : '刪除', bad: true, run: stop }])));
      if (error) return h('div.ad-miss', h('h2', '二維碼未載入'), h('p', error.message), btn('再試一次', load, { small: true }));
      if (!ready || !p) return waiting();
      if (on) v.foot(btn('複製連結', copyIt, { icon: 'copy' }), btn('分享', stage.run(() => shareLink(stage, p.nickname + ' 邀請你在餘溫 WARMTH 加好友', link)), { icon: 'share', kind: 'main' })); else v.foot(btn('刪除', stop, { block: true }));
      return h('div.ad-mid', { key: 'mid' }, codeCard(p, link, { sub: '邀請你成為好友', label: '邀請二維碼', off: !on, end: x.uses === 1 ? '限用一次' : '限用 ' + x.uses + ' 次' }),
        h('dl.ad-facts', { key: 'facts' }, [x.title && ['備註', name(x.title)], ['已使用', x.used + ' / ' + x.uses], ['期限', on ? remain(x.expires) : why(x)], ['加入方式', x.auto ? '免審核' : '需你接受']].filter(Boolean).map(([k, t]) => h('div', { key: k }, h('dt', k), h('dd', t)))));
    });
    if (!ready) load();
    v.on(watch(['list'], async () => { const r = await rpc('invites'); put(r); const next = r.invites.find((i) => i.code === x.code); if (next && v.alive) { x = next; v.redraw(); } }).stop);
  });
}
