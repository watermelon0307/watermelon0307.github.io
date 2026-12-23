// 聊天室裡的小程式：＋面板的「小程式」開抽屜，聊天裡的小程式卡片點了直接打開那一個。
import { h, icon } from '../social/kit.mjs';
import { APPS, kindName } from '../mini/apps.mjs';

export default function (X) {
  let host = null, css = null;
  const get = async (C) => {
    const { MiniHost } = await import('../mini/host.mjs'); if (X.S.chat !== C) return null;
    css ||= new Promise((r) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'mini/mini.css'; l.onload = l.onerror = r; document.head.append(l); }); await css;
    // 頻道裡的小程式屬於整個群組
    return (stage) => (host && host.stage === stage ? host : (host = new MiniHost({ stage, room: C.id, info: C.info, chat: { sent: () => C.watcher?.now() } })));
  };
  /** X.mini('calendar', 項目編號)；不給名字就開抽屜 */
  X.mini = async (app, item, then) => {
    const C = X.S.chat; if (!C?.info) return;
    try { const make = await get(C); if (!make || X.S.chat !== C) return; X.setPanel(''); X.over.open((stage) => { const m = make(stage); if (app) m.open(app, item).then((a) => a && then?.(a)); else m.drawer(); }, { onClose: () => { host?.destroy(); host = null; } }); } catch (e) { X.fail(e); }
  };
  X.act('mini', () => X.mini());
  for (const k of ['calendar', 'music', 'draw', 'todo', 'poll']) X.act('mini-' + k, () => X.mini(k));
  X.act('mini-open', (b) => X.mini(b.dataset.app, b.dataset.item || null));
  X.card('mini', (m) => {
    const { app, kind, item } = m.meta, a = APPS[app];
    return h('button.lk-minicard', { 'data-a': 'mini-open', 'data-menu': '1', 'data-app': app, 'data-item': item || '' },
      h('span.so-tile', { class: a?.tone || 't7' }, icon(a?.icon || 'package')), h('span', h('small', a ? (item ? a.name + ' · ' + kindName(app, kind) : a.name) : '新的小程式'), h('b', m.body || a?.name || '打開看看')));
  });
}
