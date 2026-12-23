// 聊天室裡的名片：名片卡片、＋面板的「名片」、點成員頭像看名片。登記方式見 ext.mjs。
// 訊息裡只有編號、名字、虹信號（伺服器查過才寫進去），沒有頭像：先畫名字，看得到的時候再用 lookup('card', 訊息編號) 補。
// 一定要成立的事：能不能轉發、看不看得到，都由伺服器決定；這裡的「未開放」只是先說一聲。
import { h, btn, avatar, row, finder, empty, waiting, name, nameOf, css } from '../social/kit.mjs';
import { rpc, me, pid, cache } from '../social/net.mjs';
import { contacts } from '../social/share.mjs';
await css(import.meta.url, './person.css');

const faces = new Map();   // 訊息編號 → 頭像（這次開著的時候）
const pal = (id) => cache('contacts', 2500000).get()?.friends?.find((f) => f.id === id);
const known = (id) => (id === pid() ? me() : pal(id));

/** 看得到才問一次；問不到（對方關掉了、刪了）就維持名字的第一個字 */
function fill(slot, m, c) {
  if (known(c.id) || !m.id) return;
  const put = (a) => { if (a) slot.replaceChildren(avatar({ id: c.id, nickname: c.name, avatar: a }, 48, { plain: true })); };
  if (faces.has(m.id)) { put(faces.get(m.id)); return; }
  const io = new IntersectionObserver((es) => {
    if (!es.some((x) => x.isIntersecting)) return;
    io.disconnect(); faces.set(m.id, null);
    rpc('lookup', { p_by: 'card', p_key: String(m.id) }).then((r) => { faces.set(m.id, r.found ? r.person.avatar : null); put(faces.get(m.id)); }, () => faces.delete(m.id));
  });
  io.observe(slot);
}

export default function (X) {
  /** 在聊天上面疊一層名片頁 */
  const open = async (o) => {
    try { const { openPerson } = await import('../social/person.mjs'); X.setPanel(''); X.over.open((stage) => openPerson(stage, o)); } catch (e) { X.fail(e); }
  };

  X.card('card:person', (m) => {
    const c = m.meta.card || {}, slot = h('span.lp-av', avatar({ id: c.id, nickname: c.name, avatar: known(c.id)?.avatar }, 48, { plain: true }));
    fill(slot, m, c);
    return h('button.lp-card', { 'data-a': 'card-open', 'data-menu': '1', 'data-id': m.id || '', 'data-u': c.id || '', 'aria-label': (c.name || '') + '的名片' },
      h('span.top', slot, h('span.who', h('b', name(c.name || '旅人')), c.handle && h('small', name(c.handle)))), h('span.end', '個人名片'));
  });
  X.act('card-open', (b) => {
    const id = b.dataset.id, u = b.dataset.u; if (!id) return;   // 還在傳
    const m = X.S.chat?.msgs.find((x) => String(x.id) === id), by = m && !X.isMine(m) ? X.memName(m.sender) : '';
    open(known(u) ? { id: u } : { by: 'card', key: id, from: { by: 'card', ref: by } });
  });

  // 點成員頭像：群裡記得是從哪個群看到的
  X.ext.member = (m, C) => { open({ id: m.id, from: C.info.kind === 'group' ? { by: 'member', room: C.id, ref: C.info.main?.name || C.info.name } : null }); return true; };

  // ＋面板的「名片」：我的放第一個
  X.act('card-pick', () => {
    const C = X.S.chat; if (!C) return;
    X.setPanel('');
    X.over.open((stage) => stage.push((v) => {
      let data = null, error = null, q = ''; const on = new Map();
      v.title('傳送名片');
      const load = () => contacts((d) => { data = d; error = null; if (v.alive) v.redraw(); }).catch((e) => { error = e; if (v.alive) v.redraw(); });
      const send = () => { const list = [...on.values()]; X.over.close(); for (const p of list) X.queue('card', '[名片] ' + p.nickname, { card: { t: 'person', id: p.id, name: p.nickname, handle: p.handle || '' } }); };
      const pick = (p, closed) => { if (closed) { stage.toast('對方未開放名片轉發'); return; } if (on.has(p.id)) on.delete(p.id); else if (on.size >= 9) { stage.toast('一次最多傳 9 張'); return; } else on.set(p.id, p); v.redraw(); };
      v.draw(() => {
        const mine = me(), key = q.trim().toLowerCase(), hit = (p) => !key || [nameOf(p), p.nickname, p.handle].some((x) => x && x.toLowerCase().includes(key));
        v.foot(btn('傳送' + (on.size > 1 ? '（' + on.size + '）' : ''), send, { kind: 'main', block: true, disabled: !on.size }));
        // 對方本人的名片不用再傳給他；沒開放轉發的排最後
        const peer = C.info?.peer?.id, all = (data?.friends || []).filter((f) => f.id !== peer), list = all.filter(hit).sort((a, b) => (a.card === false) - (b.card === false));
        const one = (p, sub) => { const closed = p.card === false; return row({ key: p.id, person: p, title: name(nameOf(p)), sub, checked: closed ? undefined : on.has(p.id), chevron: false, value: closed ? '未開放' : '', class: closed && 'lp-off', onclick: () => pick(p, closed) }); };
        return [all.length > 8 && finder({ value: q, placeholder: '搜尋好友', oninput: (t) => { q = t; v.redraw(); } }),
          mine && hit(mine) && h('div.so-list', { key: 'me' }, one(mine, '我的名片')),
          !data ? (error ? empty({ key: 'err', icon: 'refresh', title: '通訊錄未載入', text: error.message, action: { label: '再試一次', kind: 'ghost', onclick: load } }) : waiting())
            : list.length > 0 && h('div.so-list', { key: 'all' }, list.map((p) => one(p, p.handle)))];
      });
      load();
    }));
  });
}
