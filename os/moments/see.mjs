// 誰可以看：真人好友和 AI 角色分成兩塊，互不影響。發布前選、發布後也能改。
//   const aim = await pickAim(stage, { see, see_ids, ai }, { ai: 要不要顯示 AI 那一塊, story })   → { see, see_ids, ai } 或 null
// 「允許查看動態」（一位好友一個開關，預設關）是另一道門：指定了但還沒開放的，伺服器不會給他看，所以這裡會寫清楚現在到底幾個人看得到。
import { h, btn, list, row, section, switchRow, icon, waiting, nameOf, tag, card } from '../social/kit.mjs';
import { minor, prefs } from '../social/net.mjs';
import { pickFriends } from '../social/share.mjs';
import * as D from './data.mjs';

const count = (n) => n + ' 位好友';
/** 一句話：現在誰看得到。{ text, none 一個人都沒有 } */
export function tell(aim, c) {
  if (aim.see === 'private') return { text: '僅自己可見' }; if (aim.see === 'public') return { text: '公開' };
  if (!c) return { text: D.SEE[aim.see] }; const n = D.reach(aim, c).see.length; return n ? { text: count(n) } : { text: '還沒有人看得到', none: true };
}
/** 選哪幾位可以看我的動態（好友自己的開關，一次改好幾位） */
export async function pickAllowed(stage, c) {
  const on = [...c.allow], r = await pickFriends(stage, { title: '允許查看動態', value: on, allowEmpty: true, ok: '儲存' }); if (!r) return null;
  const add = r.filter((id) => !c.allow.has(id)), off = on.filter((id) => !r.includes(id)); if (add.length || off.length) await D.allow(add, off);
  return { ...c, allow: new Set(r), friends: c.friends.map((f) => ({ ...f, see_me: r.includes(f.id) })) };
}
/** 指定了、但還沒開放的：發送前一起問。回傳 false＝先不發 */
export async function askWaiting(stage, aim, c) {
  if (!c || (aim.see !== 'picked' && aim.see !== 'tags')) return true; const w = D.reach(aim, c).wait; if (!w.length) return true;
  const who = w.length > 2 ? w.length + ' 位好友' : w.map((f) => nameOf(f)).join('、');
  const l = stage.sheet({ title: '同時允許查看動態？', body: h('p.so-lead', h('bdi', { 'data-no-hans': '' }, who), '尚未開放。允許後，也看得到你其他給好友看的動態。'), foot: (s) => [btn('不允許', () => s.close('skip')), btn('允許並發布', () => s.close('ok'), { kind: 'main' })] });
  const r = await l.done; if (r === 'ok') { await D.allow(w.map((f) => f.id)); return true; } return r === 'skip';
}

export function pickAim(stage, aim, { ai = true, story = false, ok = '完成' } = {}) {
  const a = { see: aim.see || 'friends', see_ids: [...(aim.see_ids || [])], ai: !!aim.ai }; let c = null, error = null;
  const v = stage.push((v) => {
    v.title('誰可以看');
    const take = (x) => { c = x; if (v.alive) { v.redraw(); } }, load = () => D.circle(take).then(take, (e) => { error = e; v.redraw(); }); load();
    const set = (see, ids) => { a.see = see; a.see_ids = ids || []; v.redraw(); };
    const friends = async (see) => { const r = await pickFriends(stage, { title: see === 'except' ? '不給誰看' : '指定好友', value: a.see === see ? a.see_ids : [], ok: '選好了' }); if (r) set(see, r); };
    const tags = async () => {
      const on = new Set(a.see === 'tags' ? a.see_ids : []), l = stage.sheet({ title: '指定標籤', body: () => h('div.so-list.flat', c.tags.map((t) => row({ key: t.id, icon: 'tag', title: t.name, sub: count(t.n), checked: on.has(t.id), onclick: () => { on.has(t.id) ? on.delete(t.id) : on.add(t.id); l.redraw(); foot(); } }))) });
      const foot = () => l.foot(btn('選好了', () => l.close('ok'), { kind: 'main', block: true, disabled: !on.size })); foot(); if ((await l.done) === 'ok') set('tags', [...on]);
    };
    const opt = (see, title, sub, onclick) => row({ key: see, title, sub, chevron: false, onclick, end: a.see === see ? icon('check', 'mark') : null });
    v.draw(() => {
      if (!c && !error) return waiting(); const n = (see, ids) => { const k = D.reach({ see, see_ids: ids }, c || { friends: [], tags: [], allow: new Set() }); return k.see.length; }, mine = (see) => (a.see === see ? n(see, a.see_ids) + ' 位看得到' : '');
      return [section('真人好友', list(
          opt('friends', '好友', c ? n('friends') + ' 位看得到' : '', () => set('friends')), opt('picked', '指定好友', mine('picked'), () => friends('picked')), c?.tags.length > 0 && opt('tags', '指定標籤', mine('tags'), tags),
          opt('except', '不給誰看', mine('except'), () => friends('except')), !story && !minor() && opt('public', '公開', '從個人主頁看得到', () => set('public')), opt('private', '僅自己可見', '', () => set('private')))),
        c && c.friends.length > 0 && section('', { tight: true, note: '未開放的好友，看不到任何給好友看的動態。' }, list(row({ title: '允許查看動態', value: c.allow.size ? c.allow.size + ' 位' : '未開放', onclick: stage.run(async () => { const x = await pickAllowed(stage, c); if (x) { c = x; v.redraw(); } }) }))),
        ai && section('AI 角色', { note: '角色會讀到這則內容並留言；好友的留言不會給角色。' }, list(switchRow({ title: '讓角色看到', sub: a.ai ? '已開啟' : '未開啟', on: a.ai, onchange: (x) => { a.ai = x; v.redraw(); } })))];
    });
    v.foot(btn(ok, () => v.close(a), { kind: 'main', block: true }));
  });
  return v.done.then((r) => r || null);
}
/** 上次選的範圍：跟著帳號走。限時動態另外記 */
export const lastAim = (story) => prefs.peek(story ? 'moments.aim.story' : 'moments.aim') || { see: 'friends', see_ids: [], ai: false };
export const keepAim = (a, story) => prefs.set(story ? 'moments.aim.story' : 'moments.aim', { see: a.see, see_ids: a.see_ids.slice(0, 500), ai: !!a.ai });
