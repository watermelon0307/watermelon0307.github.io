// 寫一則動態。
//   openCompose(stage)                 空白，或接著上次沒寫完的
//   openCompose(stage, { … })          別的畫面帶東西進來，每一樣都可以不給：
//       text   先寫好的字；place 在哪裡
//       type   'ask' 問大家 · 'poll' 投票 · 'mood' 帶上我現在的狀態；其他（photo、progress、score…）只是說明，內容看下面兩個
//       card   { t, id } 一張卡片；標題和封面由伺服器查
//       media  照片，最多 9 張：[{ data, w, h }] 還沒傳的，或 [{ id, w, h }] 已經在個人媒體裡的
//       type 'anon' ＋ anon: { ask } ＋ text：匿名箱的問題和我的回答（只給 text 就當作問題，回答留給人寫）
//   openCompose(stage, { edit: id })   改一則
// 回傳那一頁；await v.done 拿到發出去的那一則，沒發就是 undefined。
// 已經有一頁在寫的時候又帶著卡片來（從這裡走去坑單、小遊戲挑東西），就把卡片放進正在寫的那一則，回到那裡。
import { h, icon, iconBtn, btn, textBtn, row, list, field, area, input, switchRow, paint, pic, time, css } from '../social/kit.mjs';
import { rpc, me, minor, prefs, uuid } from '../social/net.mjs';
import { mediaURL, pick, record, voice } from '../social/media.mjs';
import { contacts, pickFriends } from '../social/share.mjs';
import { audienceText, audienceIcon } from '../social/audience.mjs';
import { MOODS, moodText } from '../social/person.mjs';
import { moodIcon } from '../social/mood.mjs';
import { cardBody } from '../link/cards.mjs';
import { mark, film, fit, shape } from './entry.mjs';
import { pickWho, pickTime } from './acts.mjs';
import { openDoors } from './rules.mjs';
import { pickCard } from './cards.mjs';
import { shots } from './shots.mjs';
import * as up from './load.mjs';
import * as S from './store.mjs';

const KEY = 'draft:moment', LONG = [['24', '一天'], ['72', '三天'], ['168', '七天'], ['0', '不限']], MAX = 2000;
/** 我現在掛著的狀態 */
const mood = () => { const m = me()?.mood; return m && (!m.until || Date.parse(m.until) > Date.now()) ? { key: m.key || 'custom', icon: m.icon, text: m.text || '', emoji: m.emoji || '' } : null; };
const kept = (x) => (x ? { key: x.id, up: 1, ...x } : null);   // 已經傳好的（草稿、改舊的、別的畫面帶來的）
const picks = { photo: ['id', 't', 'w', 'h', 'alt'], film: ['id', 'poster', 'w', 'h', 'secs'], voice: ['id', 'secs', 'wave'] };
const only = (x, keys) => Object.fromEntries(keys.filter((k) => x[k] != null && x[k] !== '').map((k) => [k, x[k]]));

export async function openCompose(stage, o = {}) {
  await css(import.meta.url, './moments.css');
  const back = o.card && [...stage.views].reverse().find((x) => x.attach);
  if (back) { while (stage.top !== back) stage.pop(); await back.attach(o.card); return back; }
  const old = o.edit ? S.post(o.edit) || await S.load(o.edit) : null, set0 = prefs.get('moments'); await Promise.race([set0, new Promise((r) => setTimeout(r, 1200))]);   // 預設給誰看是跟著帳號的：先等一下，不要用錯
  return stage.push((v) => {
    const blank = !old && !Object.values(o).some((x) => x != null), draft = blank ? prefs.peek(KEY) : null, spare = !old && (blank || !prefs.peek(KEY));   // spare＝離開可以存成草稿；已經有一則沒寫完的就不蓋掉它
    const wide = () => { const r = S.rules(); return { who: r.who === 'all' && minor() ? 'friends' : r.who, tags: r.tags, people: r.people }; };
    const fresh = () => ({ key: uuid(), type: 'text', text: '', names: [], photos: [], film: null, voice: null, mood: null, card: null, poll: null, anon: null, place: '', day24: false, at: null, talk: true, forward: true, who: wide() });
    let s = fresh(), reach = null, chose = false, touched = false, sent = false, big = true, held = '', seen = Promise.resolve();
    if (draft) s = { ...s, ...draft, photos: (draft.photos || []).map(kept), film: kept(draft.film), voice: kept(draft.voice) };
    if (old) Object.assign(s, { type: old.poll ? 'poll' : old.ask ? 'ask' : old.anon ? 'anon' : 'text', text: old.text || '', names: old.tagged, photos: (old.photos || []).map(kept), film: kept(old.video), voice: kept(old.voice), mood: old.mood || null, card: old.card || null, anon: old.anon || null, place: old.place || '', day24: !!old.until, at: old.state === 'later' ? Date.parse(old.at) : null, talk: old.talk, forward: old.forward,
      poll: old.poll ? { options: [...old.poll.options], multi: !!old.poll.multi, hours: 0, set: old.state !== 'later' } : null, who: { who: old.who, tags: old.tags || [], people: old.people || [] } });
    if (!old && !blank) {
      const ask = o.anon?.ask || o.ask || (o.type === 'anon' ? o.text : ''), t = o.type === 'anon' && !(o.anon?.ask || o.ask) ? '' : o.text;
      Object.assign(s, { type: ['ask', 'poll', 'anon'].includes(o.type) ? o.type : 'text', text: String(t || '').slice(0, MAX), place: o.place || '', anon: o.type === 'anon' ? { ask: String(ask || '').slice(0, 300) } : null, mood: o.type === 'mood' ? mood() : null });
    }
    const poll = () => (s.poll ||= { options: ['', ''], multi: false, hours: 72 }); if (s.type === 'poll') poll();
    const files = () => [...s.photos, s.film, s.voice].filter(Boolean), ready = (x) => x.id && !x.bad;

    // ---------- 存草稿 ----------
    const pack = () => ({ ...only(s, ['key', 'type', 'text', 'names', 'mood', 'card', 'anon', 'place', 'day24', 'at', 'talk', 'forward', 'who']), poll: s.type === 'poll' || s.poll?.options.some((x) => x.trim()) ? s.poll : null, photos: s.photos.filter(ready).map((x) => only(x, picks.photo)), film: s.film && ready(s.film) ? only(s.film, picks.film) : null, voice: s.voice && ready(s.voice) ? only(s.voice, picks.voice) : null });
    const some = () => !!(s.text.trim() || files().length || s.mood || s.card || s.place || (s.type === 'poll' && s.poll?.options.some((x) => x.trim()))), first = JSON.stringify(pack());
    /** 草稿裡的檔案跟伺服器說一聲：要留著 */
    const hold = (ids = files().filter(ready).flatMap((x) => [x.id, x.t, x.poster]).filter(Boolean)) => { if (!spare || ids.join() === held) return seen; held = ids.join(); return (seen = rpc('moment_draft', { p_ids: ids }).catch(() => { held = '?'; return null; })); };
    const keep = (wait = 1500) => { touched = true; if (spare && !sent) { prefs.set(KEY, some() ? pack() : null, wait); hold(); } };
    const set = (patch) => { Object.assign(s, patch); keep(); v.redraw(); foot(); };
    const full = () => (s.type === 'poll' ? !!s.text.trim() && new Set(s.poll.options.map((x) => x.trim()).filter(Boolean)).size > 1 : s.type !== 'text' ? !!s.text.trim() : !!(s.text.trim() || files().length || s.mood || s.card));

    // ---------- 照片、影片、語音 ----------
    const tick = (x) => { if (x.up < 1 && !x.bad) { if (x.bar) x.bar.style.transform = `scaleX(${x.up})`; else wall.tick(x); return; } keep(400); if (v.alive) { v.redraw(); foot(); } };
    const load = (x) => { up.send(x, tick); set({}); };
    const add = async (list) => {
      const clip = list.find((f) => f.type.startsWith('video/')), pics = list.filter((f) => !f.type.startsWith('video/')), room = 9 - s.photos.length;
      if (clip) { if (s.photos.length || pics.length) stage.toast('照片和影片不能放在同一則'); else { const x = await up.film(clip); if (v.alive) { s.film = x; load(x); } } if (!pics.length) return; }
      if (pics.length > room) stage.toast('一則最多 9 張照片');
      for (const f of pics.slice(0, room)) { try { const x = await up.photo(f); if (!v.alive) return; s.photos.push(x); load(x); } catch (e) { stage.fail(e); } }
    };
    const album = async () => { const fs = await pick({ accept: up.ACCEPT, multi: true }); if (fs.length) await add(fs); };
    const speak = async () => { const r = await record(stage); if (r && v.alive) { s.voice = up.sound(r); load(s.voice); } };
    /** 拿掉一樣東西：六秒內可以復原，過了才真的刪檔案 */
    const trash = new Map(), empty = (x) => { clearTimeout(trash.get(x)); trash.delete(x); up.toss(x); };
    const lose = (key, x) => {
      const i = key === 'photos' ? s.photos.indexOf(x) : 0; if (key === 'photos') s.photos.splice(i, 1); else s[key] = null; set({}); if (x.up != null) trash.set(x, setTimeout(() => empty(x), 6500));
      stage.toast('拿掉了', { action: { label: '復原', run: () => { clearTimeout(trash.get(x)); trash.delete(x); if (!v.alive || x.gone) return; if (key === 'photos') s.photos.splice(i, 0, x); else s[key] = x; set({}); } } });
    };
    const about = async (x) => {
      const src = x.id ? () => mediaURL(x.id) : x.src, l = stage.sheet({ title: '第 ' + (s.photos.indexOf(x) + 1) + ' 張照片', body: () => [h('div.mo-look', { key: 'p', style: { '--s': fit(shape(x), .7, 2) } }, pic(src, { key: x.key, alt: x.alt })), field('說明', area({ id: 'mo-alt', value: x.alt, max: 140, rows: 2, placeholder: '寫給看不到圖的人', oninput: (t) => { x.alt = t; } }))], foot: (q) => [btn('拿掉', () => q.close('drop'), { kind: 'bad' }), btn('完成', () => q.close(), { kind: 'main' })] });
      const was = x.alt, r = await l.done; if (r === 'drop') lose('photos', x); else if (x.alt !== was) set({});
    };
    const wall = shots({ open: about, again: load, sort: (photos) => set({ photos }) }); v.on(wall);
    /** 影片、語音：節點只做一次，重畫不會斷掉正在播的 */
    const held1 = (key, x, node, name) => {
      if (!x.box) { x.bar = h('i'); x.lay = h('span.lay'); x.box = h('div.mo-got', { key: x.key, class: key }, node(), x.lay, iconBtn('x', '拿掉' + name, () => lose(key, x), { class: 'off' })); }
      paint(x.lay, x.bad ? h('button.bad', { key: 'bad', onclick: () => load(x) }, icon('refresh'), '沒傳上去，再試一次') : x.up < 1 ? h('i.up', { key: 'up' }, x.bar) : null); return x.box;
    };

    // ---------- 提到誰、心情、卡片 ----------
    const pen = () => v.el.querySelector('.mo-ink textarea');
    const mention = async (typed) => {
      const el = pen(), at = el.selectionStart ?? s.text.length, ids = await pickFriends(stage, { title: '提到誰', max: 10, ok: '提到' }); if (!v.alive) return; if (!ids?.length) { if (typed) el.focus(); return; }
      const c = await contacts(), who = ids.map((id) => c.friends.find((f) => f.id === id)).filter(Boolean).map((f) => ({ id: f.id, name: f.nickname }));   // 用對方自己的暱稱：我給他的備註不能寫出去
      const from = typed && s.text[at - 1] === '@' ? at - 1 : at, head = s.text.slice(0, from), gap = head && !/\s$/.test(head) ? ' ' : '', words = gap + who.map((x) => '@' + x.name + ' ').join('');
      set({ text: (head + words + s.text.slice(at)).slice(0, MAX), names: [...s.names.filter((x) => !who.some((y) => y.id === x.id)), ...who] }); v.redraw.now(); el.focus(); el.setSelectionRange((head + words).length, (head + words).length);
    };
    const feel = async () => {
      const had = new Set(), all = [mood(), s.mood, ...((prefs.peek('mood') || {}).used || []).slice(0, 6).map((x) => ({ key: 'custom', ...x })), ...Object.keys(MOODS).filter((k) => k !== 'custom').map((k) => ({ key: k, icon: MOODS[k][0], text: MOODS[k][1] }))].filter((m) => m && !had.has(moodText(m)) && had.add(moodText(m)));
      let text = ''; const own = () => text.trim() && l.close({ key: 'custom', icon: 'feather', text: text.trim() }), feet = () => l.foot(text.trim() ? btn('用這一句', own, { kind: 'main' }) : null);
      const l = stage.sheet({ title: '現在怎麼樣', body: () => [input({ id: 'mo-feel', value: text, max: 24, label: '自己寫', placeholder: '自己寫一句', oninput: (t) => { text = t; feet(); }, onenter: own }), h('div.mo-feels', all.map((m) => h('button', { key: moodText(m), 'aria-pressed': !!s.mood && moodText(m) === moodText(s.mood), onclick: () => l.close(m) }, m.emoji ? h('i', m.emoji) : icon(moodIcon(m)), h('span', { 'data-no-hans': '' }, m.text || MOODS[m.key]?.[1]))))] });
      const m = await l.done; if (m?.key) set({ mood: m });
    };
    v.attach = async (card) => { try { const c = await rpc('moment_card', { p_card: { t: card.t, id: card.id } }); if (v.alive) set({ card: c }); } catch (e) { stage.fail(e); } };
    const cards = async () => { const c = await pickCard(stage); if (c && v.alive) await v.attach(c); };

    // ---------- 投票 ----------
    const ballot = () => {
      const p = poll(), more = () => { p.options.push(''); set({}); v.redraw.now(); [...v.el.querySelectorAll('.mo-poll input')].at(-1)?.focus(); };
      if (p.set) return h('div.mo-poll', { key: 'poll' }, p.options.map((t, i) => h('div.o', { key: i }, h('span.c', { class: p.multi && 'sq' }), h('span.x', { 'data-no-hans': '' }, t), h('i.bar'))));
      return h('div.mo-poll.mk', { key: 'poll' }, p.options.map((t, i) => h('div.o', { key: 'o' + i }, h('span.c', { class: p.multi && 'sq' }), h('input', { value: t, maxlength: 40, placeholder: '選項 ' + (i + 1), 'aria-label': '選項 ' + (i + 1), 'data-no-hans': '', enterkeyhint: 'next', oninput: (e) => { p.options[i] = e.currentTarget.value; keep(); foot(); }, onkeydown: (e) => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); const next = v.el.querySelectorAll('.mo-poll input')[i + 1]; if (next) next.focus(); else if (p.options.length < 6 && e.currentTarget.value.trim()) more(); } }), p.options.length > 2 && iconBtn('x', '拿掉選項 ' + (i + 1), () => { p.options.splice(i, 1); set({}); }), h('i.bar'))),
        p.options.length < 6 && h('button.mo-more', { key: 'more', onclick: more }, '加一個選項'),
        h('div.so-list.flat', { key: 'set' }, switchRow({ key: 'multi', title: '可以複選', on: p.multi, onchange: (x) => { p.multi = x; set({}); } }), row({ key: 'long', title: '投多久', value: LONG.find(([n]) => n === String(p.hours || 0))?.[1] || p.hours + ' 小時', onclick: stage.run(async () => { const n = await stage.choose({ title: '投多久', value: String(p.hours || 0), items: LONG.map(([id, title]) => ({ id, title })) }); if (n != null) { p.hours = +n; set({}); } }) })));
    };

    // ---------- 這一則的設定 ----------
    const where = async () => { const t = await stage.ask({ title: '在哪裡', value: s.place, max: 40, placeholder: '地名、店名', ok: '完成', raw: true }); if (t != null) set({ place: t }); };
    const when = async () => {
      if (s.at) { const c = await stage.choose({ title: '什麼時候發布', value: 'at', items: [!old && { id: 'now', title: '現在' }, { id: 'at', title: time.at(s.at) }, { id: 'new', title: '換一個時間' }] }); if (c === 'now') set({ at: null }); if (c !== 'new') return; }
      const t = await pickTime(stage, s.at); if (t) set({ at: t });
    };
    const more = () => {
      const l = stage.sheet({ title: '這一則', body: () => list(row({ key: 'place', title: '在哪裡', value: s.place || '不寫', onclick: async () => { await where(); l.redraw(); } }), (!old || s.at) && row({ key: 'at', title: '什麼時候發布', value: s.at ? time.at(s.at) : '現在', onclick: async () => { await when(); l.redraw(); } }),
        switchRow({ key: '24', title: '24 小時後消失', sub: s.day24 ? '之後只有你看得到' : '', on: s.day24, onchange: (x) => { set({ day24: x }); l.redraw(); } }), switchRow({ key: 'talk', title: '可以留言', on: s.talk, onchange: (x) => set({ talk: x }) }), switchRow({ key: 'fw', title: '可以轉傳到聊天', on: s.forward, onchange: (x) => set({ forward: x }) })) });
    };
    const feeling = async () => { const c = await stage.choose({ title: moodText(s.mood), items: [{ id: 'new', title: '換一個' }, { id: 'no', title: '拿掉', bad: true }] }); if (c === 'new') await feel(); if (c === 'no') set({ mood: null }); };
    const bits = () => {
      const bit = (key, glyph, text, fn) => h('button', { key, onclick: stage.run(async () => fn()) }, glyph && icon(glyph), h('span', { 'data-no-hans': '' }, text));
      const x = [s.mood && bit('m', s.mood.emoji ? '' : moodIcon(s.mood), moodText(s.mood), feeling), s.place && bit('p', 'map-pin', s.place, where), s.at && bit('a', 'clock', time.at(s.at) + '發布', when), s.day24 && bit('d', 'hourglass', '24 小時後消失', more), !s.talk && bit('t', 'message', '不開放留言', more), !s.forward && bit('f', 'ban', '不給轉傳', more)].filter(Boolean);
      return x.length > 0 && h('div.mo-bits', { key: 'bits' }, x);
    };

    // ---------- 給誰看 ----------
    const count = async () => { const w = s.who, r = await rpc('moment_reach', { p_who: w.who, p_tags: w.tags, p_people: w.people }).catch(() => null); if (r && w === s.who && v.alive) { reach = r; v.redraw(); foot(); } };
    const whom = async () => { const w = await pickWho(stage, s.who); if (w) { chose = true; reach = null; set({ who: w }); await count(); } };
    const crowd = () => (s.who.who === 'me' ? '' : !reach ? '\u00a0' : reach.n ? reach.n + ' 位好友看得到' : reach.friends ? '好友還看不到' : '還沒有好友');
    const doors = stage.run(async () => { if (await openDoors(stage) != null) await count(); });
    set0.then(() => { if (v.alive && !old && !draft && !chose) { const w = wide(); if (JSON.stringify(w) !== JSON.stringify(s.who)) { s.who = w; v.redraw(); foot(); count(); } } });

    // ---------- 發布 ----------
    const body = () => {
      const p = pack(), q = s.type === 'poll' && !s.poll.set ? { options: s.poll.options.map((x) => x.trim()).filter(Boolean), multi: s.poll.multi, hours: s.poll.hours || undefined } : null;
      return { text: s.text.trim(), photos: p.photos.length ? p.photos : null, video: p.film && only(p.film, ['id', 'poster']), voice: p.voice, mood: s.mood, card: s.card && { t: s.card.t, id: s.card.id }, ...(!s.poll?.set && { poll: q }), ask: s.type === 'ask' || null, anon: s.type === 'anon' ? s.anon : null, place: s.place || null, mentions: s.names.filter((x) => s.text.includes('@' + x.name)).map((x) => x.id), talk: s.talk, forward: s.forward };
    };
    const change = () => {   // 改舊的：給誰看、什麼時候，有動到才送
      const a = JSON.parse(first), b = pack(), patch = body(); if (JSON.stringify(a.who) !== JSON.stringify(b.who)) Object.assign(patch, s.who);
      if (!!a.day24 !== !!b.day24) patch[b.day24 ? 'day24' : 'stay'] = true; if (b.at && a.at !== b.at) patch.at = new Date(b.at).toISOString(); return patch;
    };
    const publish = stage.run(async () => {
      if (!full()) return; await set0; for (const x of files().filter((x) => x.bad)) up.send(x, tick);   // 沒傳上去的順便再試一次
      for (let wait; (wait = files().filter((x) => !ready(x) && !x.bad)).length;) await Promise.all(wait.map((x) => x.wait));
      const bad = files().filter((x) => x.bad).length; if (!v.alive) return; if (bad) { stage.toast('有 ' + bad + ' 樣東西沒傳上去，再按一次試試。'); v.redraw(); return; }
      if (old) { const p = await S.edit(old.id, change()); sent = true; v.close(p); stage.toast('改好了'); return; }
      const d = Object.fromEntries(Object.entries({ ...body(), ...s.who, day24: s.day24 || null, at: s.at ? new Date(s.at).toISOString() : null }).filter(([, x]) => x != null)), r = await S.publish(s.key, d), open = reach;
      sent = true; if (spare) { prefs.set(KEY, null, 0); held && rpc('moment_draft', { p_ids: [] }).catch(() => { /* 照片已經是這一則的了，晚點清也沒關係 */ }); } v.close(r.post);
      if (s.at) stage.toast('排好了，' + time.at(s.at) + '發布'); else if (!r.reach && s.who.who !== 'me' && open?.friends) stage.toast('發布了，好友還看不到', { action: { label: '開放', run: () => openDoors(stage).catch((e) => stage.fail(e)) } }); else stage.toast('發布了');
    });

    // ---------- 畫面 ----------
    const tool = (glyph, label, fn, off) => h('button', { key: label, disabled: !!off, onclick: stage.run(async () => fn()) }, icon(glyph), h('span', label));
    const foot = () => v.foot(h('div.mo-tools', { key: 'tools', role: 'toolbar', 'aria-label': '放進這一則' }, tool('image', '相簿', album, s.voice || s.film || s.photos.length > 8), tool('mic', '語音', speak, s.voice || s.film || s.photos.length), tool('smile', '心情', feel), tool('id-card', '卡片', cards), tool('at', '提到', () => mention()), tool('more', '更多', more)),
      h('div.mo-send', { key: 'send' }, h('button.mo-aud', { onclick: whom, 'aria-label': '誰看得到：' + audienceText(s.who) }, icon(audienceIcon(s.who)), h('span', h('b', h('span.so-clip', audienceText(s.who)), icon('chevron-down')), crowd() && h('small', crowd()))), btn(old ? '儲存' : s.at ? '排進去' : '發布', publish, { kind: 'main', disabled: !full() })));
    const HINT = { ask: '想問大家什麼', poll: '想讓大家選什麼', anon: '寫下你的回答' };
    /** 短短一兩句用大一點的字，跟發出去一樣；寫長了就收小，刪到剩幾個字才會再變大 */
    const size = () => { const n = [...s.text].length, l = s.text.split('\n').length; if (big ? n > 42 || l > 3 : n < 24 && l < 3) big = !big; const room = files().length || s.card ? 'with' : ''; return s.type !== 'text' ? s.type : big && !room ? 'short' : room; };
    const write = (e) => { const el = e.currentTarget, t = el.value, was = full(), long = s.text.length > MAX - 200, cls = size(); s.text = t; el.parentNode.dataset.t = t + '\n'; keep(); if (full() !== was) foot(); if (size() !== cls || long || t.length > MAX - 200) v.redraw(); if (e.data === '@' && !/[A-Za-z0-9._-]/.test(t[(el.selectionStart || 1) - 2] || '')) mention(true).catch((x) => stage.fail(x)); };
    const ink = () => h('div.mo-ink', { key: 'ink', class: size(), 'data-t': s.text + '\n' }, h('textarea', { key: 't', value: s.text, maxlength: MAX, rows: 1, autocapitalize: 'sentences', 'data-no-hans': '', 'aria-label': HINT[s.type] || '內容', placeholder: HINT[s.type] || (s.photos.length ? '說說這些照片' : s.film ? '說說這段影片' : '寫點什麼'), oninput: write }));
    const kind = (id, label) => h('button', { key: id, role: 'tab', 'aria-selected': s.type === id, onclick: () => { if (s.type === id) return; if (id === 'poll') poll(); set({ type: id }); pen()?.focus(); } }, label), fixed = s.type === 'anon' || !!(old && (s.poll?.set || !s.at));
    const clear = () => { const was = s, open = [...trash.keys()]; s = { ...fresh(), who: s.who }; open.forEach(empty); set({}); right(); stage.toast('清空了', { action: { label: '復原', run: () => { if (!v.alive) return; s = was; set({}); right(); } } }); };
    const right = () => v.right(draft && some() ? textBtn('清空', clear) : null);

    v.title(old ? '編輯動態' : s.type === 'anon' ? '寫回答' : '寫動態'); v.el.classList.add('mo-write'); v.inner.classList.add('mo-flow'); right();
    v.draw(() => [
      h('div.mo-now', { key: 'now' }, mark(s.at || old?.at || Date.now(), 'big')), !fixed && h('div.mo-tabs', { key: 'tabs', role: 'tablist', 'aria-label': '寫哪一種' }, kind('text', '隨手寫'), kind('ask', '問大家'), kind('poll', '投票')),
      s.type === 'anon' && h('div.mo-slip', { key: 'q' }, h('small', '匿名的問題'), h('p', { 'data-no-hans': '' }, s.anon.ask)), ink(), s.text.length > MAX - 200 && h('p.mo-left', { key: 'n', role: 'status' }, '還可以寫 ' + (MAX - s.text.length) + ' 字'),
      s.type === 'poll' && ballot(), s.photos.length > 0 && (wall.draw(s.photos), wall.el), s.photos.length > 1 && h('p.mo-left', { key: 'tip' }, '按住換順序，點一下寫說明'),
      s.film && held1('film', s.film, () => film(stage, s.film), '影片'), s.voice && held1('voice', s.voice, () => voice(s.voice.src || (() => mediaURL(s.voice.id)), s.voice.secs, { wave: s.voice.wave, key: 'v' }), '語音'),
      s.card && h('div.mo-got.card', { key: 'card' }, h('div.so-linkcard', cardBody(s.card)), iconBtn('x', '拿掉卡片', () => lose('card', s.card), { class: 'off' })), bits(),
      reach && !reach.n && reach.friends > 0 && s.who.who !== 'me' && h('p.mo-shut', { key: 'shut' }, reach.closed === reach.friends ? '好友現在看不到你的動態。' : '這樣選，沒有好友看得到。', reach.closed > 0 && h('button', { onclick: doors }, '開放給好友'))
    ]);
    foot(); count(); if (!old && o.card) v.attach(o.card);
    for (const x of (!old && o.media || []).slice(0, 9)) { if (x.id) s.photos.push(kept({ alt: '', ...x })); else up.photo(x.data || x).then((p) => { if (v.alive) { s.photos.push(p); load(p); } }, (e) => stage.fail(e)); }
    if (draft) hold()?.then((r) => { if (!r || !v.alive) return; const here = (x) => r.kept.includes(x.id), n = files().length; Object.assign(s, { photos: s.photos.filter(here), film: s.film && here(s.film) ? s.film : null, voice: s.voice && here(s.voice) ? s.voice : null }); if (files().length < n) { stage.toast('放太久，有' + (n - files().length) + ' 樣東西不在了'); set({}); } });
    v.body.addEventListener('click', (e) => { if (e.target === v.body || e.target === v.inner) pen()?.focus(); });   // 點空白的地方就接著寫
    if (blank && !(draft && files().length)) setTimeout(() => { if (v.alive && stage.top === v && !stage.layers.length) pen()?.focus({ preventScroll: true }); }, 340);

    v.guard(async () => {
      if (sent || !touched || !some()) return true;
      if (old) return JSON.stringify(pack()) === first || stage.confirm({ title: '不改了嗎', text: '剛剛改的不會留下來。', ok: '不改了', cancel: '繼續寫', danger: true });
      if (!spare) return stage.confirm({ title: '不發了嗎', text: '之前還有一則沒寫完的草稿，這一則不會留下來。', ok: '不發了', cancel: '繼續寫', danger: true });
      prefs.set(KEY, pack(), 0); stage.toast('存成草稿了'); return true;
    });
    v.on(() => { for (const x of [...trash.keys()]) empty(x); if (!sent && !spare) for (const x of files()) up.toss(x); });
  });
}
