// 自動化在聊天室裡看得到的地方：聊天資訊的一列（有開著的規則才出現），和自動提醒的那一行（點了看是哪條規則）。規則本身在 os/mini/flow.mjs。
import { h, icon, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
await css(import.meta.url, './flow.css');

export default function (X) {
  X.act('mini-flow', () => X.mini('flow'));
  X.info((info, C) => {
    if (C.flows === undefined || Date.now() - C.flowsAt > 60000) { C.flowsAt = Date.now(); const was = C.flows; C.flows ??= 0; rpc('mini', { p_room: C.id, p_app: 'flow', p_since: 0 }).then((r) => { C.flows = r.items.filter((x) => x.kind === 'rule' && !x.gone && x.state !== 'off').length; if (C.flows !== (was || 0) && X.S.chat === C) X.repaint(); }, () => {}); }
    return C.flows ? { at: 'tail', node: h('div.lk-list', X.kv('自動化', C.flows + ' 條', 'mini-flow')) } : null;
  });
  X.look((node, m) => {
    if (m.kind !== 'system' || m.meta?.app !== 'flow' || !m.meta.item) return; const t = node.textContent;
    node.replaceChildren(h('button.lf-auto', { onclick: () => X.mini('flow', m.meta.item), 'aria-label': t + '，看規則' }, icon('workflow', 15), h('span', { 'data-no-hans': '' }, t)));
  });
}
