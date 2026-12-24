// 一則動態長什麼樣子。動態流、單獨一則、個人的那一頁都用這裡，只差放大縮小和旁邊帶什麼。
//   entry(stage, 編號, { mode })  feed＝動態流 · solo＝單獨一則（全文、大圖） · own＝某個人的那一頁（不重複放頭像和名字）
// 每一則是一個自己會重畫的節點：有人留了一杯茶，只動那一則，幾百則也不卡。
import { h, live, icon, avatar, btn, iconBtn, name, nameOf, pic, time } from '../social/kit.mjs';
import { pid } from '../social/net.mjs';
import { mediaURL, voice, save } from '../social/media.mjs';
import { linkCard } from '../link/cards.mjs';
import { audienceText, audienceIcon } from '../social/audience.mjs';
import { MOODS, moodText } from '../social/person.mjs';
import { moodIcon } from '../social/mood.mjs';
import { go } from '../social/go.mjs';
import { thing, tray, bud, THINGS } from './react.mjs';
import * as S from './store.mjs';
import { more } from './acts.mjs';

export const called = (id) => (id === pid() ? '你' : nameOf(S.person(id)));
export const who = (id) => name(called(id));

const TEN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'], CN = '〇一二三四五六七八九';
/** 日期：數字橫的，旁邊的月份、星期直排，像日曆紙。look：'big' 月份和星期都寫；'' 昨天、一週內的寫星期，更早的寫月份 */
export function mark(t, look = '') {
  const d = new Date(t), g = time.dayGap(t), month = TEN[d.getMonth()] + '月', year = d.getFullYear();
  const words = look === 'big' ? [month, time.weekday(t)] : g === 0 ? ['今天'] : g === -1 ? ['昨天'] : g === 1 ? ['明天'] : g > -7 && g < 7 ? [time.weekday(t)] : year === new Date().getFullYear() ? [month] : [month, [...String(year)].map((c) => CN[c]).join('')];
  return h('span.mo-mark', { class: look }, h('span.so-sr', time.date(t) + ' ' + time.weekday(t)), h('b', { 'aria-hidden': 'true' }, String(d.getDate())), words.map((w) => h('i', { 'aria-hidden': 'true' }, w)));
}

// ---------- 字 ----------
const STOP = '\\s#@，。、！？；：「」『』（）()【】《》〈〉,.!?;:"\'…~～', LINK = 'https?://[^\\s，。、！？；：「」『』（）【】《》〈〉<>"\']+';   // 話題到哪裡結束：跟伺服器同一套
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 段落裡可以按的字：用連結，一段一段跟著字換行 */
const tap = (text, run) => h('a.mo-w', { href: '#', onclick: (e) => { e.preventDefault(); run(); } }, text);
/** 把字拆開：網址、#話題、@提到的人可以按，其他都是純文字 */
export function words(stage, text, tagged = []) {
  const at = tagged.map((t) => '@' + t.name), re = new RegExp('(' + LINK + ')|#([^' + STOP + ']{1,30})' + (at.length ? '|(' + at.sort((a, b) => b.length - a.length).map(esc).join('|') + ')' : ''), 'g'), out = []; let from = 0;
  for (const m of text.matchAll(re)) {
    if (m[2] && (/[A-Za-z0-9/&=#]/.test(text[m.index - 1] || '') || /^\d+$/.test(m[2]))) continue;
    out.push(text.slice(from, m.index)); from = m.index + m[0].length;
    if (m[1]) { const u = m[1].replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''); out.push(h('a.mo-w', { href: m[1], target: '_blank', rel: 'noopener noreferrer' }, u.length > 30 ? u.slice(0, 28) + '…' : u)); }
    else if (m[2]) out.push(tap(m[0], () => go(stage, 'feed', { topic: m[2] })));
    else { const t = tagged.find((x) => '@' + x.name === m[0]); out.push(tap(m[0], () => go(stage, 'person', { id: t.id }))); }
  }
  out.push(text.slice(from)); return out;
}
const lines = (t) => t.split('\n').reduce((n, p) => n + Math.max(1, Math.ceil([...p].length / 21)), 0);

// ---------- 照片 ----------
export const fit = (x, lo, hi) => Math.min(hi, Math.max(lo, x)), shape = (p) => (p.w && p.h ? p.w / p.h : 1);
/** 幾張照片怎麼排：照原本的長寬分成幾列，挑整體最舒服、裁掉最少的那一種。回傳 [{ at, n, high }]，high 是高和寬的比 */
export function rows(photos) {
  const r = photos.map((p) => fit(shape(p), .66, 1.9)), n = r.length, cap = n === 2 ? .78 : n === 3 ? .64 : .5, want = n === 2 ? .56 : n < 5 ? .46 : .38, tall = n < 5 ? 1.12 : 1.3; let best = null;
  const walk = (i, list, cost, sum) => {
    if (i === n) { const c = cost + Math.max(0, sum - tall) * 5; if (!best || c < best.c) best = { c, list }; return; }
    for (let k = 1; k <= Math.min(3, n - i); k++) { const real = 1 / r.slice(i, i + k).reduce((a, b) => a + b, 0), high = fit(real, .26, cap); walk(i + k, [...list, { at: i, n: k, high }], cost + Math.log(high / want) ** 2 + 1.6 * Math.log(real / high) ** 2 + (k === 1 && n > 4 ? .2 : 0), sum + high); }
  };
  walk(0, [], 0, 0); return best.list;
}
/** 看大圖，可以存下來 */
export const look = (stage, photos, i) => stage.viewer(photos.map((x) => ({ src: () => (x.src ? x.src : mediaURL(x.id)), text: x.alt, id: x.id })), i, { actions: [{ icon: 'download', label: '存下來', run: stage.run(async (_, n) => { const x = photos[n]; await save(await (await fetch(x.src || await mediaURL(x.id))).blob(), 'warmth-' + (n + 1) + '.jpg'); }) }] });
const saveable = (stage, photos) => (i) => look(stage, photos, i);
function photos(stage, list, solo) {
  const open = saveable(stage, list), one = (x, i, big) => pic(x.src || (() => mediaURL(big ? x.id : x.t || x.id).catch((e) => { if (big || !x.t) throw e; return mediaURL(x.id); })), { key: x.id || x.src, alt: x.alt || '第 ' + (i + 1) + ' 張照片', onclick: () => open(i) });
  if (list.length === 1) { const s = fit(shape(list[0]), .7, 2.2); return h('div.mo-ph.one', { key: 'ph', style: { '--s': s } }, one(list[0], 0, true)); }
  return h('div.mo-ph', { key: 'ph' }, rows(list).map((l) => h('div.r', { key: l.at, style: { aspectRatio: String(Math.round(1000 / l.high) / 1000) } }, list.slice(l.at, l.at + l.n).map((x, j) => { const p = one(x, l.at + j, solo && l.n < 3); p.style.flex = fit(shape(x), .66, 1.9) + ' 1 0'; return p; }))));
}

// ---------- 影片：按了才下載、才播；捲出去就停 ----------
/** v：{ id, poster, w, h, secs }；寫的時候還沒傳，給這台裝置上的 { src, still } */
export function film(stage, v) {
  const s = fit((v.w || 16) / (v.h || 9), .62, 2), box = h('div.mo-ph.one.film', { key: 'film', style: { '--s': s }, gone: () => box.querySelector('video')?.pause() });
  const play = stage.run(async () => {
    const src = v.src || await mediaURL(v.id), still = v.poster ? await mediaURL(v.poster).catch(() => '') : v.still || '', el = h('video', { src, poster: still || undefined, controls: true, playsinline: true, preload: 'auto' });
    box.replaceChildren(el); new IntersectionObserver((es) => { if (es.every((x) => !x.isIntersecting)) el.pause(); }).observe(el); el.play().catch(() => { /* 等太久瀏覽器不讓自動出聲：控制列已經在了，再按一次就好 */ });
  });
  box.append(pic(v.still || (() => (v.poster ? mediaURL(v.poster) : Promise.reject(new Error('沒有封面')))), { alt: '影片' }), h('button.play', { 'aria-label': '播放影片' + (v.secs ? '，' + time.track(v.secs) : ''), onclick: play }, h('i', icon('play', 'fill'))), v.secs ? h('span.t.so-num', { 'aria-hidden': 'true' }, time.track(v.secs)) : ''); return box;
}

// ---------- 投票：一行一個選項，底下一條細線變成長條 ----------
function poll(p, picks, pick, send) {
  const q = p.poll, open = p.pal && !q.over && p.state !== 'later', top = Math.max(1, q.total), sel = q.multi && picks ? picks : q.mine;
  return h('div.mo-poll', { key: 'poll', role: 'group', 'aria-label': '投票' }, q.options.map((t, i) => {
    const on = sel.includes(i), n = q.sums?.[i], tag = open ? 'button' : 'div';
    return h(tag + '.o', { key: i, class: [on && 'on', n != null && 'done'], role: open ? (q.multi ? 'checkbox' : 'radio') : undefined, 'aria-checked': open ? on : undefined, onclick: open ? () => pick(i) : undefined, 'aria-label': t + (n != null ? '，' + n + ' 票' : '') },
      h('span.c', { class: q.multi && 'sq' }, on && icon('check')), h('span.x', { 'data-no-hans': '' }, t), n != null && h('b', String(n)), h('i.bar', { style: { '--v': n != null ? n / top : 0 } }));
  }), h('p.ft', q.total ? q.total + ' 人投票' : '還沒有人投', q.until && h('span', q.over ? '結束了' : time.left(q.until)), q.multi && !q.over && open && h('span', '可以複選'), picks && btn('投票', send, { kind: 'soft', small: true, disabled: !picks.length })));
}

// ---------- 名字底下那一行：時間、地點、心情、限時、給誰看 ----------
function meta(p, mode) {
  const bit = (glyph, text, key) => h('span', { key }, glyph && icon(glyph), text), own = p.author === pid();
  return h('span.mo-meta', { key: 'meta' }, bit('', h('time', { datetime: p.at }, mode === 'solo' || p.state === 'later' ? time.at(p.at) : time.clock(p.at)), 't'), p.place && bit('map-pin', h('span', { class: mode !== 'solo' && 'so-clip', 'data-no-hans': '' }, p.place), 'p'),
    p.mood && p.kind !== 'mood' && bit(p.mood.emoji ? '' : moodIcon(p.mood), h('span', { 'data-no-hans': '' }, moodText(p.mood)), 'm'), p.edited && bit('', '編輯過', 'e'), p.until && p.state !== 'past' && bit('hourglass', time.left(p.until), 'u'),
    own && (p.who !== 'friends' || mode === 'solo') && bit(audienceIcon(p), audienceText(p), 'w'), own && !p.talk && bit('message', '不開放留言', 'c'));
}
const NOTE = { later: ['clock', '還沒發布'], past: ['hourglass', '24 小時到了，現在只有你看得到'], hidden: ['eye-off', '有人檢舉，暫時只有你看得到'] };

// ---------- 留下的東西和按鈕 ----------
const some = (r, all) => { const list = r.who.slice(0, all ? 20 : 3); return [list.map((id, i) => [i > 0 && '、', who(id)]), r.n > list.length && ' 等 ' + r.n + ' 人']; };
export const gifts = (p, o = {}) => p.reacts.map((r) => h('span.mo-gift', { key: r.k }, thing(r.k, o.size || 22, THINGS[r.k]?.[0]), h('span', some(r, o.all))));

/** @returns {{ id, el, redraw, stop }} */
export function entry(stage, id, { mode = 'feed', reply } = {}) {
  const el = h('article.mo-e', { key: id, class: mode, tabindex: mode === 'solo' ? undefined : '-1' }), kept = {}, solo = mode === 'solo'; let open = false, picks = null;
  // 照片、影片、語音做好一次就一直用：重畫不會重新下載、播到一半不會斷
  const once = (k, sig, make) => (kept[k]?.sig === sig ? kept[k].el : (kept[k] = { sig, el: make() }).el);
  const read = (o) => { if (solo) reply?.(o?.comment); else go(stage, 'moment', { id, ...o }); };
  const give = (e) => { const p = S.post(id); tray(stage, e.currentTarget, p.mine, (k) => S.react(id, k).catch((x) => stage.fail(x))); };
  const pick = (i) => { const p = S.post(id); if (!p.poll.multi) { if (!p.poll.mine.includes(i)) S.vote(id, [i]).catch((x) => stage.fail(x)); return; } picks ||= [...p.poll.mine]; picks = picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i]; redraw(); };
  const send = stage.run(async () => { await S.vote(id, picks); picks = null; redraw(); });
  const draw = () => {
    const p = S.post(id); if (!p) return null; const ask = p.kind === 'ask', a = S.person(p.author), short = !solo && p.kind === 'text' && !p.body && [...p.text].length <= 42 && lines(p.text) <= 3, folds = !solo && lines(p.text) > 8, said = p.said.slice(-3), dots = iconBtn('more', '更多', (e) => more(stage, e.currentTarget, id), { class: 'mo-dots' });
    const left = (tag) => h(tag, { key: 'left', onclick: () => read(), 'aria-label': p.reacts.map((r) => THINGS[r.k]?.[0] + ' ' + r.n).join('、') }, gifts(p));
    return [
      mode !== 'own' && h('div.mo-by', { key: 'by' }, h('button.p', { onclick: () => go(stage, 'person', { id: p.author }), 'aria-label': nameOf(a) + '的名片' }, avatar(a, solo ? 42 : 38)), h('span.x', h('button.n', { onclick: () => go(stage, 'person', { id: p.author }), tabindex: '-1' }, name(nameOf(a), { class: 'so-clip' })), meta(p, mode)), dots),
      p.state && h('p.mo-state', { key: 'state' }, icon(NOTE[p.state][0]), NOTE[p.state][1]),
      p.kind === 'anon' && h('div.mo-slip', { key: 'q' }, h('small', '匿名的問題'), h('p', { 'data-no-hans': '' }, p.anon.ask)),
      p.kind === 'mood' && h('p.mo-mood', { key: 'mood' }, p.mood.emoji ? h('span.e', p.mood.emoji) : icon(moodIcon(p.mood)), h('span', { 'data-no-hans': '' }, p.mood.text || MOODS[p.mood.key]?.[1])),
      p.text && h('div.mo-tx', { key: 'tx', class: [short && 'short', ask && 'ask', p.poll && p.text.length <= 60 && 'vote', folds && !open && 'fold'], 'data-no-hans': '', 'data-audit': folds && !open ? 'off' : undefined, onclick: solo ? undefined : (e) => { if (!e.target.closest('a,button') && !String(getSelection())) read(); } }, p.text.split(/\n\s*\n/).map((t) => h('p', words(stage, t, p.tagged)))),
      folds && h('button.mo-more', { key: 'all', 'aria-expanded': open, onclick: () => { open = !open; redraw(); if (!open) el.scrollIntoView({ block: 'nearest' }); } }, open ? '收起' : '全文'),
      p.photos && once('ph', p.photos.map((x) => x.id + (x.alt || '')).join(), () => photos(stage, p.photos, solo)),
      p.video && once('film', p.video.id, () => film(stage, p.video)),
      p.voice && once('voice', p.voice.id, () => h('div.mo-voice', { key: 'voice' }, voice(() => mediaURL(p.voice.id), p.voice.secs, { wave: p.voice.wave }))),
      p.poll && poll(p, picks, pick, send),
      p.card && once('card', p.card.t + p.card.id + p.card.title, () => h('div.mo-card', { key: 'card' }, linkCard(p.card, stage))),
      (mode === 'own' || p.reacts.length > 0 || p.pal) && h('div.mo-act', { key: 'act' }, mode === 'own' ? meta(p, mode) : p.reacts.length && !solo ? left('button.g') : h('span.g'),
        p.pal && p.state !== 'later' && [h('button.so-ib.give', { key: 'give', 'aria-label': p.mine ? '你留下了' + THINGS[p.mine][1] : '留下一樣東西', onclick: give }, p.mine ? thing(p.mine, 25) : bud()), (p.talk || p.author === pid()) && iconBtn('message', ask ? '回答' : '留言', () => read({ say: true }), { class: 'say' })], mode === 'own' && dots),
      mode === 'own' && p.reacts.length > 0 && left('button.mo-gifts'),
      !solo && said.length > 0 && h('button.mo-said', { key: 'said', onclick: (e) => read({ comment: e.target.closest('[data-c]')?.dataset.c }) }, said.map((c) => h('span.l', { key: c.id, data: { c: c.id } }, h('b', name(nameOf(S.person(c.who)))), c.to && h('span.to', ' 回覆 ', name(nameOf(S.person(c.to)))), h('span.w', { 'data-no-hans': '' }, c.text))), p.talks > said.length && h('span.all', { key: 'all' }, '看全部 ' + p.talks + ' 則' + (ask ? '回答' : '留言')))
    ];
  };
  const redraw = live(el, draw);
  return { id, el, redraw, stop: () => redraw.stop() };
}
