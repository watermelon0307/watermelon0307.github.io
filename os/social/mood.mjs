// 我的狀態：學習中、遊戲中、忙碌、休息…或自己寫一句；到時間自動收起來；可以選誰看得到。
//   openMood(stage)                       整頁
//   moodTag(狀態)                          小小一顆，好友頁、通訊錄用
//   pickWho(stage, 值)                     「給誰看」的面板，回傳 { k, tags, ids } 或 null；隱私頁也用這一支
// 資料：rpc('mood') 存狀態、rpc('privacy_more') 存給誰看。看不看得到由伺服器判斷，這裡不做放行。
import { h, svg, icon, btn, row, list, section, input, chips, waiting, broken, name, nameOf, time, field } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, me, minor, maybe, cache } from './net.mjs';
import { pickFriends } from './share.mjs';
import { MOODS } from './person.mjs';
await css(import.meta.url, './friend.css');

const label = (m) => m.text || MOODS[m.key]?.[1] || '';
/** 一個人的狀態，小小一顆 */
export const moodTag = (m) => h('span.fr-mood', m.emoji ? h('span', { 'data-no-hans': '' }, m.emoji) : icon(MOODS[m.key]?.[0] || 'smile'), h('span.so-clip', { 'data-no-hans': m.text ? '' : undefined }, label(m)));

// ---------- 給誰看 ----------
const people = () => cache('contacts', 2500000).get() || { friends: [], tags: [] };
/** 一句話說完現在給誰看 */
export function whoText(w, off = false) {
  if (off) return '僅自己';
  if (!w || w.k === 'all') return '全部好友';
  const n = new Set([...(w.ids || []), ...people().friends.filter((f) => f.tags?.some((t) => w.tags?.includes(t))).map((f) => f.id)]).size;
  return w.k === 'only' ? '僅 ' + n + ' 位好友' : n + ' 位好友除外';
}
export async function pickWho(stage, now, { title = '誰可以看', none = false } = {}) {
  const d = { k: now?.k || 'all', tags: [...(now?.tags || [])], ids: [...(now?.ids || [])] }, C = people();
  const s = stage.sheet({ title, body: () => [
    list([['all', '全部好友'], ['only', '僅部分好友'], ['not', '部分好友除外'], none && ['none', '僅自己']].filter(Boolean).map(([k, t]) => row({ key: k, title: t, checked: d.k === k, onclick: () => { d.k = k; s.redraw(); } }))),
    ['only', 'not'].includes(d.k) && [
      C.tags.length > 0 && h('div.so-fld', { key: 'tags', style: { marginTop: '20px' } }, h('div.lb', '標籤'), chips(C.tags.map((t) => [t.id, name(t.name)]), d.tags, (x) => { d.tags = x; s.redraw(); }, { multi: true, max: 60, label: '標籤' })),
      h('div.so-fld', { key: 'ids', style: { marginTop: '20px' } }, h('div.lb', '好友'), list(row({ title: '選擇好友', value: d.ids.length ? d.ids.length + ' 位' : '', onclick: async () => { const x = await pickFriends(stage, { title: '選擇好友', value: d.ids, max: 100, allowEmpty: true }); if (x) { d.ids = x; s.redraw(); } } })))]
  ], foot: btn('完成', () => {
    if (['only', 'not'].includes(d.k) && !d.tags.length && !d.ids.length) { stage.toast('至少選擇一位好友'); return; }
    s.close(d);
  }, { kind: 'main' }) });
  const r = await s.done; return r?.k ? r : null;
}
/** 存「狀態給誰看」。伺服器還沒有細分的版本時，只留開關 */
export async function saveWho(w) { await rpc('privacy', { p_options: { mood: w.k !== 'none' } }); if (w.k !== 'none') await rpc('privacy_more', { p_options: { mood_to: w } }); }

// ---------- 多久後收起來 ----------
const HOUR = 60;
const endOfDay = () => { const d = new Date(); return Math.max(1, Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d) / 6e4)); };
const leftText = (until) => { const m = Math.round((until - Date.now()) / 6e4); return m < 1 ? '即將結束' : m < 60 ? '還有 ' + m + ' 分鐘' : m < 1440 ? '還有 ' + Math.round(m / 60) + ' 小時' : '還有 ' + Math.round(m / 1440) + ' 天'; };
/** 門牌：掛在牆上的一塊板子，寫著現在的狀態。換字的時候輕輕晃一下 */
const plate = (m, sub) => h('div.fm-door', { key: 'door' }, svg('svg', { viewBox: '0 0 260 44', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M130 7L34 44M130 7L226 44' }), svg('circle', { cx: 130, cy: 6, r: 4 })),
  h('div.fm-plate', { class: !m && 'off', role: 'status' }, m ? [m.emoji ? h('i', { 'data-no-hans': '' }, m.emoji) : icon(MOODS[m.key]?.[0] || 'smile', 24), h('b', { 'data-no-hans': m.text ? '' : undefined }, label(m) || '自訂')] : h('b', '未設定狀態')), sub && h('small', sub));

const FACES = ['😌', '😴', '🥱', '😵‍💫', '🤒', '😭', '😤', '🤔', '🥳', '😎', '🫠', '🙈', '☕️', '🍚', '🧋', '🍰', '🎧', '🎮', '🎬', '🎨', '📚', '✏️', '💻', '🏃', '🚿', '🚌', '✈️', '🏕️', '🌧️', '🌙', '🐈', '🌱'];
async function pickFace(stage, now) {
  const s = stage.sheet({ title: '表情', body: h('div.fm-faces', { 'data-no-hans': '' }, FACES.map((x) => h('button', { key: x, 'aria-pressed': x === now, onclick: () => s.close(x) }, x))), foot: now ? btn('不使用', () => s.close('-')) : null });
  const r = await s.done; return r === '-' ? '' : typeof r === 'string' ? r : null;
}

export function openMood(stage) {
  const now = me()?.mood || null, d = { key: now?.key || '', text: now?.text || '', emoji: now?.emoji || '', mins: 4 * HOUR, until: 0 }; let set = now, who = null, off = false, more = true, locked = false, error = null, ready = false, touched = false;
  return stage.push((v) => {
    v.title('我的狀態');
    const load = async () => {
      try {
        const [p, m] = await Promise.all([rpc('privacy'), maybe(rpc('privacy_more'), null)]); if (!v.alive) return;
        off = !p.mood; locked = p.protected || minor(); more = !!m; who = m?.mood_to || { k: 'all' }; ready = true; error = null;
      } catch (e) { error = e; }
      if (v.alive) { v.redraw(); foot(); }
    };
    const choose = (key) => { touched = true; d.key = d.key === key && !d.text ? '' : key; v.redraw(); foot(); };
    const draft = () => { const key = d.key || (d.text.trim() || d.emoji ? 'custom' : ''); return key ? { key, text: d.text.trim(), emoji: d.emoji } : null; };
    const custom = async () => {
      const t = await stage.ask({ title: '自選時間', label: '結束於', type: 'datetime-local', value: time.toInput(new Date(Date.now() + 6 * 36e5)), allowEmpty: false, ok: '確定', check: (x) => { const n = time.fromInput(x) - Date.now(); return !(n > 6e4) ? '選擇之後的時間' : n > 7 * 864e5 ? '最長 7 天' : ''; } });
      if (t) { d.mins = 0; d.until = +time.fromInput(t); touched = true; v.redraw(); foot(); }
    };
    const save = stage.run(async () => {
      const m = draft(), minutes = d.until ? Math.max(1, Math.round((d.until - Date.now()) / 6e4)) : d.mins === 'day' ? endOfDay() : d.mins;
      set = await rpc('mood', { p_mood: { ...m, minutes } }); if (me()) me().mood = set; stage.toast('狀態已更新'); v.close(true);
    });
    const clear = stage.run(async () => { await rpc('mood', { p_mood: {} }); if (me()) me().mood = null; Object.assign(d, { key: '', text: '', emoji: '' }); set = null; touched = false; stage.toast('狀態已清除'); v.redraw(); foot(); });
    const foot = () => { if (!ready) { v.foot(); return; } const m = draft(); v.foot(set?.key && btn('清除狀態', clear, { key: 'x', class: 'fit' }), btn(set?.key && !touched ? '更新' : '設為狀態', save, { key: 'ok', kind: 'main', disabled: !m })); };
    v.draw(() => {
      if (!ready) return error ? broken(error, load) : waiting();
      const m = draft(), until = set?.until && !touched ? Date.parse(set.until) : 0;
      return [
        plate(m, until ? leftText(until) : m ? (d.until ? '到 ' + time.stamp(d.until) : d.mins === 'day' ? '到今天結束' : '維持 ' + d.mins / HOUR + ' 小時') : ''),
        h('div.fr-quick.fm-grid', { key: 'grid', role: 'radiogroup', 'aria-label': '狀態' }, Object.entries(MOODS).filter(([k]) => k !== 'custom').map(([k, [glyph, t]]) => h('button', { key: k, role: 'radio', 'aria-checked': d.key === k, onclick: () => choose(k) }, icon(glyph), t))),
        section('自訂', { key: 'own' }, h('div.fm-own', h('button.fm-face', { 'aria-label': '選擇表情', onclick: async () => { const x = await pickFace(stage, d.emoji); if (x != null) { d.emoji = x; touched = true; v.redraw(); foot(); } } }, d.emoji ? h('span', { 'data-no-hans': '' }, d.emoji) : icon('smile')),
          input({ key: 'text', value: d.text, max: 24, raw: true, placeholder: '正在做什麼', label: '自訂文字', oninput: (t) => { d.text = t; touched = true; v.redraw(); foot(); } }))),
        section('持續時間', { key: 'long' }, chips([[HOUR, '1 小時'], [4 * HOUR, '4 小時'], ['day', '今天'], [0, d.until ? '到 ' + time.stamp(d.until) : '自選']], d.until ? 0 : d.mins, (x) => { if (x === 0) { custom(); return; } d.mins = x; d.until = 0; touched = true; v.redraw(); foot(); }, { label: '持續時間' })),
        section(null, { key: 'who', note: locked ? '受保護的帳號，狀態僅自己可見' : null }, list(row({ title: '誰可以看', value: locked ? '僅自己' : whoText(who, off), disabled: locked, onclick: stage.run(async () => {
          const w = await pickWho(stage, off ? { k: 'none' } : who, { none: true }); if (!w) return;
          if (!more && ['only', 'not'].includes(w.k)) { stage.toast('指定好友尚未開通'); return; }
          await (more ? saveWho(w) : rpc('privacy', { p_options: { mood: w.k !== 'none' } })); off = w.k === 'none'; if (!off) who = w; v.redraw();
        }) })))
      ];
    });
    load();
  });
}
