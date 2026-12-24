// 聊天裡的約定：有人說「星期六下午一起開會」，那一則下面出現一行「加到共同日程 · 12/26（六）下午 3:00」。
// 只在這台裝置上比對文字（os/shared/when.mjs），不問 AI、不把訊息送去哪裡。按了才會打開「確認約定」，發出去之後要對方也同意才進日程。
// 不想看到就關掉：聊天資訊的「約定提示」，或共同日程右上角的選單（設定 cal.hint，跟著帳號走）。
import { h, icon } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { planAfter, when } from '../shared/when.mjs';
import { css } from '../social/dom.mjs';
import { clock, dateShort } from '../mini/calendar-core.mjs';

const KEEP = 30 * 864e5;
export default function (X) {
  css(import.meta.url, '../mini/calendar.css');
  const seen = new Map(), at = (m) => Date.parse(m.at || m.created_at || m.created || '') || (typeof m.at === 'number' ? m.at : Date.now());
  const on = () => prefs.peek('cal.hint') !== false;
  const usable = (C) => !!C?.info && !(C.info.kind === 'direct' && !C.info.peer?.friend);
  /** 前面幾則文字，最近的在最前面 */
  const before = (m, C) => { const l = C?.msgs || [], i = l.indexOf(m), out = []; for (let k = i - 1; k >= 0 && k >= i - 8; k--) if (l[k].kind === 'text' && l[k].body && !l[k].recalled) out.push({ text: l[k].body, at: at(l[k]) }); return out; };
  /** 這一則有沒有約定；同一句話只算一次 */
  function find(m, C) {
    if (m.kind !== 'text' || !m.id || m.recalled || !m.body) return null;
    const old = seen.get(m.id); if (old?.body === m.body) return old.r;
    let r = null; try { if (Date.now() - at(m) < KEEP) r = planAfter(m.body, at(m), before(m, C)); } catch (e) { console.warn('[link] 約定辨識', e); }
    if (seen.size > 800) seen.clear(); seen.set(m.id, { body: m.body, r }); return r;
  }
  const added = (C, m) => C.live?.calendar?.store.list('event', { where: (x) => x.data.msg === String(m.id) })[0] || null;
  /** 要顯示什麼：null＝不顯示 */
  function hint(m, C) {
    if (!usable(C)) return null; const x = C.live?.calendar && added(C, m); if (x && x.state !== 'canceled') return { x };
    if (x || !on()) return null; const r = find(m, C); return r && (r.allDay ? (r.until || r.at) + 864e5 : r.at) > Date.now() ? { r } : null;
  }
  /** 今天、明天直接說，其他寫日期（短一點，一行放得下） */
  const say = (r) => { const d = Math.round((new Date(r.at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5); return (d === 0 ? '今天' : d === 1 ? '明天' : dateShort(r.at).replace(/^(\d+)月(\d+)日/, '$1/$2')) + (r.allDay ? '' : clock(r.at)); };

  X.salt((m, C) => { const t = m.kind === 'text' ? hint(m, C) : null; if (!t) return ''; wake(C); return t.x ? 'cx' + t.x.state + t.x.due + (t.x.data.allDay ? 'a' : '') : 'cr'; });
  X.look((node, m, C) => {
    const t = m.kind === 'text' ? hint(m, C) : null, col = t && node.querySelector('.lk-col'), bub = col?.querySelector(':scope > .lk-bub'); if (!bub) return;
    const line = t.x ? h('button.mcal-hint.set', { onclick: () => X.mini('calendar', t.x.id) }, icon(t.x.state === 'ask' ? 'hourglass' : 'calendar-check'), h('span', (t.x.state === 'ask' ? '等確認' : '已在共同日程') + ' · ', h('span', say({ at: t.x.due, allDay: t.x.data.allDay }))))
      : h('button.mcal-hint', { onclick: () => add(C, m, t.r) }, icon('calendar-plus'), h('span', '加到共同日程 · ', h('span', say(t.r))));
    bub.after(line);
  });
  // 畫面上有約定時才讀這個聊天室的共同日程：看看這句話是不是已經有人加過
  function wake(C) { if (C.calWake) return; C.calWake = true; X.miniLive('calendar').then(() => X.S.chat === C && X.paintList(), () => {}); }
  X.on('mini-live', (C) => { if (X.S.chat === C && C.live?.calendar) { cancelAnimationFrame(C.calRaf); C.calRaf = requestAnimationFrame(() => X.S.chat === C && X.paintList()); } });

  async function add(C, m, r) {
    try {
      const [app, { confirmSheet, fresh }] = await Promise.all([X.miniLive('calendar'), import('../mini/calendar-edit.mjs')]); if (X.S.chat !== C) return;
      const old = added(C, m); if (old) { X.mini('calendar', old.id); return; }
      await confirmSheet(app.fresh(), fresh(app, { ...r, msg: m.id, quote: m.body.slice(0, 120) }));
    } catch (e) { X.fail(e); }
  }
  // 長按任何一則提到時間的話都能加，就算提示關著、或沒認出是在約
  X.menu(({ C, m, push }) => { if (m.kind !== 'text' || !m.body || !usable(C)) return; const r = find(m, C) || when(m.body, at(m)); if (r && r.at > Date.now() - 864e5) push('加到日程', () => add(C, m, r), { id: 'plan', icon: 'calendar-plus' }); });
  X.info(() => ({ at: 'tail', node: h('div.lk-list', X.sw('約定提示', '', on(), 'cal-hint')) }));
  X.act('cal-hint', (b) => { const next = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(next)); prefs.set('cal.hint', next ? null : false, 0); });
  X.on('ready', () => prefs.on('cal.', () => X.repaint()));
}
