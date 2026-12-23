// 聊天裡的坑單卡片：架上那件東西＋名稱與數量（都是伺服器查的），點了在聊天上面打開。登記方式見 ext.mjs。
import { h, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { thing, toneOf } from '../den/covers.mjs';
import { threeOf, kindOf, isKind } from '../den/kinds.mjs';
await css(import.meta.url, './list.css');

export default function (X) {
  const open = (c) => { X.setPanel(''); X.over.open((stage) => go(stage, 'list', { id: c.id, code: c.code })); };
  // 長按一句話 → 交給坑單整理員，一部一部確認才會加。別人寫的不提供 AI（other）
  X.menu(({ C, m, push }) => { if (m.kind === 'text' && m.room === C.id && (m.body || '').trim().length > 1 && !/^https?:\/\/\S+$/.test(m.body.trim())) push('加到坑單', () => X.over.open((stage) => go(stage, 'recognise', { text: m.body, other: !X.isMine(m) })), { id: 'den', icon: 'library' }); });
  X.card('card:list', (m) => {
    const c = m.meta.card || {}, kind = isKind(c.kind) ? c.kind : 'custom', K = kindOf(kind), first = K.count ? c.into : c.done, peek = (c.peek || []).filter(Boolean).slice(0, 3);
    // 剛按送出、伺服器還沒回：只有列表那句話
    if (!c.kind) return h('div.ll-card', { 'data-menu': '1' }, h('span.t', h('b', String(m.body || '').replace(/^\[坑單\]\s*/, ''))));
    return h('button.ll-card', { 'data-menu': '1', onclick: () => m.id && open(c), 'aria-label': '坑單 ' + c.title },
      h('span.shelf', thing(kind, { tone: toneOf(c), n: c.n, img: c.cover?.img, size: 78 }), h('span.names', { 'data-no-hans': '' }, peek.map((t) => h('i', t)))), h('span.dn-plank'),
      h('span.t', h('b', c.title || K.name), h('small', c.n ? threeOf(kind)[0] + ' ' + (first || 0) + (c.want ? '・' + threeOf(kind)[2] + ' ' + c.want : '') : '還沒有作品')), h('span.end', '坑單'));
  });
}
