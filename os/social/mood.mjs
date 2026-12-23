// 我的狀態：一張掛在門把上的紙牌。圖示決定紙的顏色，字直接寫在牌子上，掛上之後好友在通訊錄和聊天室看得到。
//   伺服器只認得幾種 key（統計與舊畫面用），其他圖示都算 custom，再帶一個 icon；字一定會送，所以沒有認得圖示的地方也讀得懂。
import { h, icon, btn, row, section, segmented, chips, css, time } from './kit.mjs';
import { rpc, me, minor, prefs, cache, watch } from './net.mjs';
import { MOODS } from './person.mjs';
import { pickAudience, audienceText, audienceIcon } from './audience.mjs';

// 圖示、先寫好的字、紙的顏色、伺服器的 key（沒寫＝custom）
const SET = [
  ['coffee', '喝咖啡', 't5'], ['book-open', '學習中', 't0', 'study'], ['laptop', '工作中', 't7', 'work'], ['gamepad', '遊戲中', 't4', 'game'], ['headphones', '聽歌中', 't3', 'music'], ['book', '看書中', 't1', 'read'],
  ['popcorn', '追劇中', 't5'], ['moon', '休息', 't4', 'rest'], ['bed', '睡了', 't0'], ['utensils', '吃飯中', 't1'], ['footprints', '散步', 't2'], ['activity', '運動中', 't2'],
  ['plane', '旅行中', 't6', 'travel'], ['house', '在家', 't5'], ['rain', '躲雨', 't0'], ['cat', '陪貓', 't1'], ['palette', '畫畫中', 't3'], ['feather', '寫字中', 't6'],
  ['camera', '拍照去', 't7'], ['graduation', '考試週', 't4'], ['shopping-bag', '逛街', 't3'], ['cake', '過生日', 't3'], ['hourglass', '等人', 't1'], ['ban', '先別找我', 't5', 'busy']
];
const find = (id) => SET.find((x) => x[0] === id);
/** 狀態用哪個圖示：新的帶 icon，舊的從 key 換 */
export const moodIcon = (m) => (find(m?.icon) ? m.icon : MOODS[m?.key]?.[0] || 'smile');
/** 紙的顏色（t0–t7），同一個圖示永遠一樣 */
export const moodTone = (m) => find(moodIcon(m))?.[2] || 't7';
/** 小牌子：別人的頁面要放狀態的時候用。m＝伺服器給的狀態 */
export const moodTag = (m, o = {}) => h('span.re-mini', { class: [moodTone(m), o.class], key: o.key }, icon(moodIcon(m)), h('span', { 'data-no-hans': '' }, m.text || MOODS[m.key]?.[1] || ''));

const LONG = [[60, '1 小時'], [240, '4 小時'], ['day', '今天'], [0, '不限']];
const minutes = (long) => (long === 'day' ? Math.max(1, Math.round((time.fromKey(time.dayKey(Date.now() + 864e5)) - Date.now()) / 6e4)) : long || null);
const ends = (t) => (time.dayGap(t) === 0 ? time.clock(t) : time.dayGap(t) === 1 && time.clock(t) === '00:00' ? '今天結束' : time.at(t));
// 字直接寫在紙上：先量整句多寬，決定字級和行數，再把輸入框縮到剛好，讓每一行差不多長，不會最後一行只剩一個字
let pen = null;
function fit(el) {
  pen ||= document.createElement('canvas').getContext('2d'); const full = el.parentNode.clientWidth - 48, big = full > 200 ? 34 : 28, t = el.value || el.placeholder, s = getComputedStyle(el);
  const wide = (px) => { pen.font = '700 ' + px + 'px ' + s.fontFamily; return pen.measureText(t).width + [...t].length * px * .04; };
  let px = big; if (wide(px) > full * 1.9) px = Math.round(big * .75); const w = wide(px), lines = Math.max(1, Math.ceil(w / (full - px * .2)));
  el.style.fontSize = px + 'px'; el.style.width = (lines > 1 ? Math.min(full, w / lines + px * .95) : full) + 'px'; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px';
}

export async function openMood(stage) {
  await css(import.meta.url, './reach.css');
  const box = cache('privacy'), kid = minor(), now = () => { const m = me()?.mood; return m && (!m.until || Date.parse(m.until) > Date.now()) ? m : null; };
  const read = (m) => ({ icon: moodIcon(m), text: m.text || '', long: null, who: { who: m.who || 'friends', tags: m.tags || [], people: m.people || [] } });
  const mine = prefs.peek('mood') || {}, draft = prefs.peek('draft:mood');
  let up = now(), dirty = !!draft && !up, swing = 0, presence = box.get()?.presence || null, e;
  const blank = () => { const u = (mine.used || [])[0], x = find(u?.icon) || SET[0]; return { icon: x[0], text: x[1], long: mine.long ?? 'day', who: kid ? { who: 'me' } : mine.who || { who: 'friends' } }; };
  e = draft && !up ? { ...blank(), ...draft } : up ? read(up) : blank();
  return stage.push((v) => {
    v.title('我的狀態');
    const keep = () => { dirty = true; prefs.set('draft:mood', { icon: e.icon, text: e.text, long: e.long, who: e.who }, 1500); };
    const set = (to) => { if (up && !dirty) e.long = mine.long ?? 'day'; Object.assign(e, to); keep(); v.redraw(); foot(); };
    const choose = (id) => { const old = find(e.icon); set({ icon: id, text: !e.text.trim() || e.text === old?.[1] ? find(id)[1] : e.text }); };
    const used = () => (prefs.peek('mood') || {}).used || [];
    const send = async (x, mins) => {
      const [id, , , key = 'custom'] = find(x.icon) || SET[0], m = await rpc('mood', { p_mood: { key, icon: id, text: x.text.trim(), minutes: mins, ...x.who } });
      Object.assign(me(), { mood: m }); return m;
    };
    const hang = stage.run(async () => {
      const x = { ...e, text: e.text.trim() || find(e.icon)[1] }; up = await send(x, minutes(x.long)); if (!v.alive) return;
      prefs.set('mood', { long: x.long, who: x.who, used: [{ icon: x.icon, text: x.text }, ...used().filter((u) => u.text !== x.text || u.icon !== x.icon)].slice(0, 12) }); prefs.set('draft:mood', null);
      mine.long = x.long; e = read(up); dirty = false; swing++; navigator.vibrate?.(8); v.redraw(); foot();
    });
    const down = stage.run(async () => {
      const old = up, x = read(old), mins = old.until ? Math.max(1, Math.round((Date.parse(old.until) - Date.now()) / 6e4)) : null;
      await rpc('mood', { p_mood: null }); me().mood = null; if (!v.alive) return;
      up = null; dirty = false; e = { ...x, long: mine.long ?? 'day' }; v.redraw(); foot();
      stage.toast('收起來了', { action: { label: '復原', run: () => send(x, mins).then((m) => { up = m; e = read(m); if (v.alive) { swing++; v.redraw(); foot(); } }, (err) => stage.fail(err)) } });
    });
    const foot = () => v.foot(up && btn('收起來', down, { class: dirty ? 'fit' : '' }), (!up || dirty) && btn(up ? '換上' : '掛上', hang, { kind: 'main' }));
    const audience = async () => { const who = await pickAudience(stage, { title: '誰看得到', value: e.who, options: ['friends', 'tags', 'except', 'me'] }); if (who) set({ who }); };
    const tag = () => {
      const until = up && !dirty ? up.until : minutes(e.long) && Date.now() + minutes(e.long) * 6e4;
      return h('div.re-hang', { key: 'hang' + swing, class: [find(e.icon)?.[2], up && !dirty && 'up', swing && 'swing'] },
        h('span.re-hole', h('i')), icon(e.icon),
        h('textarea.re-say', { value: e.text, maxlength: 24, rows: 1, placeholder: '寫點什麼', 'aria-label': '狀態', enterkeyhint: 'done', 'data-no-hans': '', ref: (el) => requestAnimationFrame(() => el.isConnected && fit(el)),
          oninput: (ev) => { const t = ev.currentTarget; if (up && !dirty) e.long = mine.long ?? 'day'; e.text = t.value.replace(/\s+/g, ' '); fit(t); const first = !dirty; keep(); if (first) { v.redraw(); foot(); } },
          onkeydown: (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); ev.currentTarget.blur(); } } }),
        h('p.re-fine', h('span', !until ? '一直掛著' : (up && !dirty ? '掛到 ' : '到 ') + ends(until)), h('span', icon(audienceIcon(e.who)), audienceText(e.who))));
    };
    v.draw(() => h('div.re-mood',
      h('div.re-door', { key: 'door' }, tag()),
      h('div.re-set', { key: 'set' },
        h('div.re-icons', { key: 'icons', role: 'radiogroup', 'aria-label': '圖示', ref: (el) => requestAnimationFrame(() => { const on = el.querySelector('[aria-checked="true"]'); if (on) el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }) },
          SET.map(([id, label, tone]) => h('button.re-ic', { key: id, class: tone, role: 'radio', 'aria-checked': e.icon === id, 'aria-label': label, title: label, onclick: () => choose(id) }, icon(id)))),
        h('div.re-long', { key: 'long' }, chips(LONG, up && !dirty ? undefined : e.long, (x) => set({ long: x }), { label: '掛多久' })),
        kid ? null : h('div.so-list', { key: 'who', role: 'group' }, row({ title: '誰看得到', value: audienceText(e.who), onclick: audience }))),
      used().length > 1 && section('用過的', { key: 'used', class: 're-used', more: { label: '清掉', onclick: wipe } }, h('div.re-minis', used().map((u) =>
        h('button.re-mini', { key: u.icon + u.text, class: find(u.icon)?.[2], 'aria-label': '用「' + u.text + '」', onclick: () => set({ icon: u.icon, text: u.text }) }, icon(find(u.icon) ? u.icon : 'smile'), h('span', { 'data-no-hans': '' }, u.text))))),
      kid || !presence ? null : section('上線時', { key: 'line', class: 're-line', note: presence === 'hidden' ? '好友看不到你在不在，也看不到你正在輸入。' : null },
        h('div.re-seg', segmented([['online', '在線'], ['busy', '忙碌'], ['hidden', '隱身']], presence, seen, { name: 're-line', label: '上線時顯示' })))));
    const wipe = () => { const old = prefs.peek('mood'); prefs.set('mood', { ...old, used: [] }); v.redraw(); stage.toast('清掉了', { action: { label: '復原', run: () => { prefs.set('mood', old); if (v.alive) v.redraw(); } } }); };
    const seen = async (to) => { const old = presence; presence = to; v.redraw(); try { presence = box.set(await rpc('privacy', { p_options: { presence: to } })).presence; } catch (err) { presence = old; stage.fail(err); } if (v.alive) v.redraw(); };
    foot();
    rpc('privacy').then((r) => { presence = box.set(r).presence; if (v.alive) v.redraw(); }, () => { /* 這一格先不顯示 */ });
    v.on(watch(['mood'], async () => { Object.assign(me(), await rpc('hello')); if (!v.alive || dirty) return; up = now(); if (up) e = read(up); v.redraw(); foot(); }).stop);
    v.on(prefs.on('mood', () => v.redraw()));
  });
}
