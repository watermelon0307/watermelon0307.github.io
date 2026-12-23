// 誰看得到：主頁、名片、動態、坑單共用的一個面板。值是 { who, tags, people }，伺服器用 warmth_link__sees 判斷。
//   who：all 所有人、friends 所有好友、tags 只給這些標籤或這些人、except 這些標籤或這些人以外、me 只有自己
import { h, btn, row, chips, avatars, empty, waiting } from './kit.mjs';
import { minor } from './net.mjs';
import { contacts, pickFriends } from './share.mjs';

const WAYS = {
  all: ['globe', '所有人'], friends: ['users', '所有好友'], tags: ['tag', '部分好友看得到'], except: ['eye-off', '不給部分好友看'], me: ['lock', '只有自己']
};
const PART = (w) => w === 'tags' || w === 'except';
/** 一句短的：放在一列的右邊、發布鈕旁邊 */
export function audienceText(v) {
  const w = v?.who || 'friends', n = (v?.tags?.length || 0), m = (v?.people?.length || 0);
  if (!PART(w)) return w === 'all' && minor() ? WAYS.friends[1] : WAYS[w]?.[1] || WAYS.friends[1];
  const some = [n && n + ' 個標籤', m && m + ' 位好友'].filter(Boolean).join('、'); return some ? (w === 'tags' ? '給 ' : '不給 ') + some : WAYS[w][1];
}
export const audienceIcon = (v) => WAYS[v?.who]?.[0] || 'users';
/** 選好回傳 { who, tags, people }，取消是 null。o：{ title, value, options:['all','friends','tags','except','me'], sub:{ all:'…' } } */
export async function pickAudience(stage, o = {}) {
  const ways = (o.options || Object.keys(WAYS)).filter((w) => WAYS[w] && !(w === 'all' && minor()));
  const old = o.value || {}; let who = ways.includes(old.who) ? old.who : ways.includes('friends') ? 'friends' : ways[0], tags = [...(old.tags || [])], people = [...(old.people || [])], data = null, error = null;
  const s = stage.sheet({ title: o.title || '誰看得到', body: () => [
    h('div.so-list.flat', { role: 'radiogroup' }, ways.map((w) => row({ key: w, icon: WAYS[w][0], tone: 'quiet', title: WAYS[w][1], sub: o.sub?.[w], checked: who === w, onclick: () => { who = w; s.redraw(); foot(); } }))),
    PART(who) && h('div', { key: 'part', style: { padding: '16px 0 0' } }, !data ? error ? empty({ small: true, title: '通訊錄未載入', text: error.message, action: { label: '再試一次', onclick: load } }) : waiting() : [
      data.tags.length ? chips(data.tags.map((t) => [t.id, t.name]), tags, (v) => { tags = v; s.redraw(); foot(); }, { multi: true, label: '標籤' }) : null,
      h('div.so-list.flat', { style: { marginTop: '8px' } }, row({ key: 'people', icon: 'user-plus', tone: 'quiet', title: people.length ? '已選 ' + people.length + ' 位好友' : '選好友', class: 'bare', end: people.length ? avatars(people.map((id) => data.friends.find((f) => f.id === id)).filter(Boolean), 28, 4) : undefined, chevron: true, onclick: async () => { const got = await pickFriends(stage, { title: WAYS[who][1], value: people, allowEmpty: true }); if (got) { people = got; s.redraw(); foot(); } } }))
    ])
  ] });
  const foot = () => s.foot(btn('完成', () => s.close({ who, tags: PART(who) ? tags : [], people: PART(who) ? people : [] }), { kind: 'main', block: true, disabled: PART(who) && !tags.length && !people.length }));
  const load = () => { error = null; return contacts((d) => { data = d; tags = tags.filter((t) => d.tags.some((x) => x.id === t)); people = people.filter((p) => d.friends.some((f) => f.id === p)); s.redraw(); foot(); }).catch((e) => { error = e; s.redraw(); }); };
  foot(); load(); const r = await s.done; return r && typeof r === 'object' ? r : null;
}
