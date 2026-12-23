// 發布一則動態。openCompose(stage, { type, text, photos:[data URL], data, edit 動態編號, old(種類) 改用 AI 角色專用的舊發布器 })
//   type：post（文字＋照片或影片）story voice music mood game oc progress article
//   data：遊戲、收藏等頁面帶進來的內容；遊戲成績帶 from:'app' 時分數不能手改。
// 每一種自己的版面；底下固定一列：誰可以看、發布。內容隨時存成草稿（IndexedDB，不進雲端存檔）。
import { h, btn, iconBtn, icon, input, area, field, row, list, section, chips, switchRow, stepper, name, nameOf, css } from '../social/kit.mjs';
import { uid, uuid } from '../social/net.mjs';
import { vault, record, mediaURL } from '../social/media.mjs';
import { pickFriends } from '../social/share.mjs';
import { safeURL } from '../social/markdown.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { body, gist, inkOn, CUTS } from './body.mjs';
import { photo, photos, film, upload, small, forAI } from './media.mjs';
import { pickAim, askWaiting, pickAllowed, tell, lastAim, keepAim } from './see.mjs';
import { handToAI } from './ai.mjs';
css(import.meta.url, './compose.css');

export const TYPES = { post: ['發布動態', 'edit'], story: ['限時動態', 'timer', '24 小時後消失'], mood: ['心情', 'smile'], voice: ['語音', 'mic'], music: ['音樂', 'disc'], article: ['長文章', 'feather'], progress: ['創作進度', 'brush'], oc: ['原創角色', 'palette'], game: ['遊戲成績', 'trophy'], ask: ['問答', 'circle-help'], poll: ['投票', 'vote'], joint: ['共同動態', 'users', '和好友一起發'] };
const OLD = [['poll', '投票', 'list-checks'], ['qa', '提問', 'message'], ['diary', '日記', 'book-open'], ['checkin', '打卡', 'map-pin'], ['outfit', '穿搭', 'tag'], ['food', '美食', 'heart']];
const str = (x) => (x == null ? '' : String(x)), len = (s) => [...String(s || '')].length, two = (n) => String(n).padStart(2, '0'), same = (a, b) => str(a).toLowerCase() === str(b).toLowerCase();   // 伺服器存成小寫
const PAIRS = [['#C9D8E4', '#5F7F9C'], ['#F1DFC8', '#C58B62'], ['#E7D3D9', '#8F5B70'], ['#DCE5D6', '#5E7A62'], ['#DAD6EA', '#5B5688'], ['#F4E7B8', '#D39A3A'], ['#CFD4DA', '#39434F'], ['#F0C9BE', '#A9423A'], ['#1F2A3C', '#C9B27E'], ['#BFE0DC', '#2F6C74']];
const WORDS = ['平靜', '開心', '期待', '想念', '疲倦', '煩躁', '低落', '安心', '感動', '放空'];
/** 正在播的歌（餘溫自己的播放器）；沒有就是 null */
export function nowPlaying() { for (const w of [window, window.parent, window.top]) { try { const s = w.WarmthOS?.music?.state?.song; if (s?.name) return { title: str(s.name).slice(0, 80), artist: str(s.artist).slice(0, 80), album: str(s.album).slice(0, 80) }; } catch { /* 跨網域讀不到 */ } } return null; }
/** 存著的照片 → 可以顯示的；影片檔要重新拿一次網址 */
const wake = (f) => (f.file ? { ...f, src: URL.createObjectURL(f.file) } : f);
const blank = (type) => ({ type, text: '', files: [], data: type === 'mood' ? { word: '平靜', a: PAIRS[0][0], b: PAIRS[0][1], cut: 0 } : type === 'progress' ? { total: 10, done: 1, unit: '' } : type === 'story' ? { a: PAIRS[0][0], b: PAIRS[0][1] } : type === 'oc' ? { lines: [['年齡', ''], ['個性', '']] } : type === 'poll' ? { opts: ['', ''], span: 3 } : type === 'ask' ? { anon: true } : {}, men: [] });
/** 投票多久截止：天數；0＝不截止 */
const SPAN = [[1 / 24, '1 小時'], [1, '1 天'], [3, '3 天'], [7, '7 天'], [30, '30 天'], [0, '不截止']];

export async function openCompose(stage, o = {}) {
  if ((o.type || 'post') === 'article' || o.edit && D.row(o.edit)?.type === 'article') return (await import('./write.mjs')).openWrite(stage, o);
  if (o.type === 'joint') return go(stage, 'joint', { text: o.text });
  const type0 = o.type === 'text' || o.type === 'image' || o.type === 'video' ? 'post' : o.type || 'post';
  let d = blank(TYPES[type0] ? type0 : 'post'), aim = null, circle = null, busy = 0, touched = false, key = uuid(), src = null;
  const slot = (t) => 'moments:draft:' + uid() + ':' + t;
  if (o.edit) { src = await D.one(o.edit).catch((e) => { stage.fail(e); return null; }); if (!src) return null; d = { type: ['text', 'image', 'video'].includes(src.type) ? 'post' : src.type, text: src.text || '', files: src.media.map((f, i) => ({ ...f, key: f.id, cap: src.data?.caps?.[i] || '', th: src.data?.th?.[i], tint: src.data?.tint?.[i] })), data: structuredClone(src.data || {}), men: [] }; d.place = src.data?.place || ''; }
  else if (o.text || o.photos?.length || o.data) { d.text = o.text || ''; Object.assign(d.data, o.data || {}); touched = true; for (const p of (o.photos || []).slice(0, 9)) { try { d.files.push(await photo(p)); } catch { /* 少一張 */ } } }
  else { const old = await vault.get('kv', slot(d.type)); if (old) { d = { ...d, ...old, files: (old.files || []).map(wake) }; o.resumed = true; touched = true; } }

  return stage.push((v) => {
    const edit = !!src, game = () => d.type === 'game' && d.data.from === 'app';
    // ---------- 草稿 ----------
    let st = 0; const save = () => { if (edit) return; clearTimeout(st); st = setTimeout(() => vault.set('kv', slot(d.type), { text: d.text, data: d.data, men: d.men, place: d.place, files: d.files.map(({ src: s, ...f }) => (f.file ? f : { ...f, src: s })) }), 700); };
    const forget = (t = d.type) => { clearTimeout(st); vault.del('kv', slot(t)); };
    const ch = (full = true) => { const was = touched; touched = true; save(); if (full) v.redraw(); foot(); if (!was && !edit) guard(); };
    const guard = () => v.guard(async () => { if (busy) { stage.toast('正在發布'); return false; } if (!touched || !hasAny()) { if (!edit) forget(); return true; } const l = stage.sheet({ title: edit ? '放棄修改？' : '保留草稿？', body: h('p.so-lead', edit ? '這次的修改不會儲存。' : '下次發布時可以接著寫。'), foot: (s) => (edit ? [btn('繼續編輯', () => s.close()), btn('放棄修改', () => s.close('cut'), { kind: 'bad' })] : [btn('捨棄', () => s.close('cut'), { kind: 'bad' }), btn('保留', () => s.close('keep'), { kind: 'main' })]) }); const r = await l.done; if (!r) return false; if (r === 'cut' && !edit) forget(); return true; });
    const hasAny = () => !!d.text.trim() || d.files.length > 0 || !!(d.data.title || d.data.name || d.data.project || d.data.game || d.data.opts?.some((x) => x.trim())) || edit;
    guard();
    // ---------- 種類 ----------
    const turn = (t) => { if (t === 'joint') { v.ask = null; forget(); const text = d.text; go(stage, 'joint', { text }).then(() => stage.pop(v)); return; } if (t === 'article') { v.ask = null; forget(); const text = d.text; import('./write.mjs').then((m) => m.openWrite(stage, { ...o, text, photos: null, replace: true }), (e) => stage.fail(e)); return; } const keep = { text: d.text, files: t === 'story' || t === 'music' ? d.files.slice(0, 1) : d.files }; forget(); d = { ...blank(t), text: keep.text, files: t === 'mood' || t === 'poll' || t === 'ask' ? [] : t === 'voice' ? keep.files.filter((f) => f.mime?.startsWith('image/')).slice(0, 1) : t === 'post' ? keep.files.filter((f) => /^(image|video)\//.test(f.mime)) : keep.files.filter((f) => f.mime?.startsWith('image/')) }; aim = null; ready(); v.body.scrollTop = 0; ch(); };
    const more = async () => {
      const own = Object.entries(TYPES).filter(([k]) => k !== d.type).map(([id, [title, ic, sub]]) => ({ id, title, icon: ic, sub }));
      const k = await stage.choose({ title: '選擇類型', items: [...own, o.old && { id: 'old', title: 'AI 角色專用', icon: 'sparkles', sub: '投票、日記、打卡等' }] });
      if (k === 'old') { const t = await stage.choose({ title: 'AI 角色專用', items: OLD.map(([id, title, ic]) => ({ id, title, icon: ic })) }); if (t) { v.ask = null; o.old(t); } } else if (k) turn(k);
    };
    // ---------- 照片、影片 ----------
    const add = (max = 9, camera) => stage.run(async () => { const left = max - d.files.length, got = await photos(Math.max(1, left), camera); if (!got.length) return; d.files = max === 1 ? got.slice(0, 1) : [...d.files.filter((f) => f.mime?.startsWith('image/')), ...got].slice(0, max); ch(); });
    const addFilm = stage.run(async () => { const f = await film(); if (f) { d.files = f; d.data.secs = f[0].secs; ch(); } });
    const url = (f) => f.src || (() => mediaURL(f.id));
    const isFilm = () => d.files[0]?.mime?.startsWith('video/');
    const tap = async (f) => { const i = d.files.indexOf(f), k = await stage.choose({ title: '第 ' + (i + 1) + ' 張', items: [d.type === 'post' && { id: 'cap', icon: 'edit', title: '說明', value: f.cap ? '已填寫' : '' }, i > 0 && { id: 'top', icon: 'chevron-up', title: '移到第一張' }, { id: 'cut', icon: 'trash', title: '移除', bad: true }] }); if (k === 'cap') { const t = await stage.ask({ title: '照片說明', value: f.cap || '', max: 60, placeholder: '寫一句話' }); if (t != null) { f.cap = t; ch(); } } if (k === 'top') { d.files.splice(i, 1); d.files.unshift(f); ch(); } if (k === 'cut') { d.files.splice(i, 1); ch(); } };
    function drag(e, f) {   // 按住一張照片拖到別的位置
      if (e.button || d.files.length < 2) return; const el = e.currentTarget, box = el.parentNode, id = e.pointerId, x0 = e.clientX, y0 = e.clientY; let live = false, moved = false, to = null;   // to：放開時換到誰的位置（不看 class，因為上傳中的重畫會把它洗掉）
      const start = setTimeout(() => { live = true; el.classList.add('mc-lift'); try { el.setPointerCapture(id); } catch { /* 合成事件 */ } navigator.vibrate?.(8); }, 240);
      const stop = (ev) => { if (live) ev.preventDefault(); }; el.addEventListener('touchmove', stop, { passive: false });
      const move = (ev) => { if (!live) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) end(); return; } moved = true; const k = el.getBoundingClientRect().width / el.offsetWidth || 1; el.style.transform = `translate(${(ev.clientX - x0) / k}px,${(ev.clientY - y0) / k}px) scale(1.05)`; to = [...box.querySelectorAll('.mc-shot')].find((x) => { if (x === el) return false; const r = x.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; }) || null; el.classList.add('mc-lift'); for (const x of box.children) x.classList.toggle('mc-drop', x === to); };
      const end = () => { clearTimeout(start); el.removeEventListener('touchmove', stop); for (const [t, fn] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) el.removeEventListener(t, fn); el.classList.remove('mc-lift'); el.style.transform = ''; to?.classList.remove('mc-drop'); if (moved) { el.__skip = true; setTimeout(() => { el.__skip = false; }, 60); } if (live && to) { const n = [...box.querySelectorAll('.mc-shot')].indexOf(to); d.files.splice(d.files.indexOf(f), 1); d.files.splice(n, 0, f); ch(); } };
      for (const [t, fn] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) el.addEventListener(t, fn);
    }
    const cell = (f) => h('button.mc-shot', { key: f.key || f.id, 'aria-label': '編輯照片', onpointerdown: (e) => drag(e, f), oncontextmenu: (e) => e.preventDefault(), onclick: (e) => (e.currentTarget.__skip ? null : tap(f)) }, h('img', { alt: f.cap || '', draggable: 'false', ref: (el) => { if (el.__of === f) return; el.__of = f; Promise.resolve(typeof url(f) === 'function' ? url(f)() : url(f)).then((u) => { el.src = u; }, () => {}); } }), f.cap && h('i', icon('quote')));
    const grid = (max) => h('div.mc-grid', { class: d.files.length === 0 && 'none' }, d.files.map(cell), d.files.length < max && h('button.mc-add', { key: 'add', 'aria-label': '加入照片', onclick: add(max) }, icon('plus')));
    const film1 = () => h('div.mc-film', { key: 'film' + d.files[0].key }, h('video', { src: d.files[0].src || undefined, poster: d.files[1]?.src, controls: true, playsinline: true, ref: (el) => { if (!d.files[0].src && !el.src) mediaURL(d.files[0].id).then((u) => { el.src = u; }, () => {}); } }), !edit && iconBtn('x', '移除影片', () => { d.files = []; ch(); }));
    /** 一張可以換的圖 */
    const one = (f, label, set, cls) => h('button.mc-one', { key: label, class: [cls, f && 'has'], 'aria-label': (f ? '更換' : '加入') + label, onclick: stage.run(async () => { const [p] = await photos(1); if (p) { set(p); ch(); } }) }, f ? h('img', { alt: '', ref: (el) => { if (el.__of === f) return; el.__of = f; Promise.resolve(f.src || mediaURL(f.id)).then((u) => { el.src = u; }, () => {}); } }) : [icon('image-plus'), h('span', label)]);
    const words = (ph, max = 3000, cls = '') => h('textarea.mc-text', { key: 'text', class: cls, value: d.text, maxlength: max, placeholder: ph, 'aria-label': '內容', rows: 1, ref: (el) => requestAnimationFrame(() => fit(el)), oninput: (e) => { d.text = e.currentTarget.value; fit(e.currentTarget); ch(false); } });
    const fit = (el) => { if (!el.isConnected) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };
    const put = (k, max, x = {}) => input({ key: k, value: d.data[k] ?? '', max, oninput: (t) => { d.data[k] = t; ch(!!x.live); }, ...x });
    // ---------- 每一種的版面 ----------
    const tool = (ic, label, fn, off) => h('button', { onclick: fn, disabled: !!off, key: label }, icon(ic), h('span', label));
    const men = stage.run(async () => { const r = await pickFriends(stage, { title: '提醒誰看', value: d.men, max: 9, allowEmpty: true, ok: '完成' }); if (r) { d.men = r; ch(); } });
    const place = stage.run(async () => { const t = await stage.ask({ title: '地點', value: d.place || '', max: 30, placeholder: '自行填寫' }); if (t != null) { d.place = t; ch(); } });
    const EDIT = {
      post: () => [words('寫點什麼'), isFilm() ? film1() : d.files.length > 0 && grid(9), (!edit || src.type === 'image') && h('div.mc-tools', tool('image', '照片', add(9), isFilm() || d.files.length >= 9), !edit && tool('video', '影片', addFilm, d.files.length > 0), !edit && tool('mic', '語音', () => turn('voice')), !edit && tool('more', '更多', more)),
        list(!edit && row({ title: '提醒誰看', value: d.men.length ? d.men.length + ' 位' : '未選擇', onclick: men }), d.files.length > 0 && !isFilm() && row({ title: '地點', value: d.place || '未填寫', onclick: place }))],
      story: () => { const f = d.files[0], c = inkOn(d.data.a); return [h('div.mc-story', { style: { '--a': d.data.a, '--b': d.data.b, '--ia': f ? '#fff' : c }, class: f && 'pic' }, f && (isFilm() ? h('video', { key: f.key, src: f.src, muted: true, autoplay: true, loop: true, playsinline: true }) : h('img', { key: f.key, src: f.src, alt: '' })), f && iconBtn('x', '移除', () => { d.files = []; ch(); }), words(f ? '寫一句話' : '現在在做什麼', 200)),
        !f && swatches(), h('div.mc-tools', tool('image', '照片', add(1)), tool('camera', '拍照', add(1, true)), tool('video', '影片', addFilm), tool('more', '更多', more))]; },
      mood: () => [h('div.mc-pad', body({ type: 'mood', text: d.text || '寫一句話', data: { ...d.data, word: d.data.word || '心情' }, media: [] })),
        h('div.mc-group', chips([...new Set([...WORDS, d.data.word].filter(Boolean))].map((w) => [w, w]), d.data.word, (w) => { d.data.word = w; ch(); }, { label: '心情', tail: h('button.so-chip', { key: 'own', onclick: async () => { const t = await stage.ask({ title: '自訂心情', max: 8, placeholder: '最多 8 字', allowEmpty: false }); if (t) { d.data.word = t; ch(); } } }, icon('plus'), '自訂') })),
        swatches(true), h('div.mc-pad', field('一句話', area({ value: d.text, max: 120, rows: 2, placeholder: '選填', oninput: (t) => { d.text = t; ch(); } }), { count: len(d.text) + '/120' }))],
      voice: () => { const a = d.files.find((f) => f.mime?.startsWith('audio/')), p = d.files.find((f) => f.mime?.startsWith('image/')); const again = stage.run(async () => { const r = await record(stage, { max: 60, title: '錄音' }); if (!r) return; const t = new Date(); d.data = { ...d.data, secs: r.secs, wave: r.wave.map((x) => Math.round(x * 100)), time: two(t.getHours()) + ':' + two(t.getMinutes()) }; d.files = [{ src: r.data, mime: /^data:([^;,]+)/.exec(r.data)[1], secs: r.secs, key: 'a' + Date.now() }, ...(p ? [p] : [])]; ch(); });
        if (!a) return [h('div.mc-rec', h('button', { 'aria-label': '開始錄音', onclick: again }, icon('mic')), h('b', '錄一段聲音'), h('small', '最長 60 秒'))];
        return [h('div.mc-pad', body({ type: 'voice', data: d.data, media: [a, p].filter(Boolean) }), !edit && h('button.mc-link', { onclick: again }, '重新錄音')), h('div.mc-pad', field('名稱', put('title', 30, { live: true, placeholder: '如：巷口的雨' }))), h('div.mc-pad', field('配圖', one(p, '照片', (x) => { d.files = [a, x]; }, 'sq'))), h('div.mc-pad', field('文字', area({ value: d.text, max: 500, rows: 2, placeholder: '選填', oninput: (t) => { d.text = t; ch(false); } })))]; },
      music: () => { const now = !d.data.title && nowPlaying(), bad = d.data.url && !safeURL(d.data.url); return [h('div.mc-pad', body({ type: 'music', data: { ...d.data, title: d.data.title || '歌名', url: bad ? '' : d.data.url }, media: d.files })), now && h('div.mc-pad', btn('使用正在播放的歌', () => { d.data = { ...d.data, ...now, from: 'app' }; ch(); }, { icon: 'disc', block: true })),
        h('div.mc-pad', field('歌名', put('title', 80, { raw: true, live: true, placeholder: '輸入歌名' })), field('歌手', put('artist', 80, { raw: true, live: true, placeholder: '選填' })), field('連結', put('url', 400, { raw: true, type: 'url', mode: 'url', placeholder: 'https://', onblur: () => v.redraw() }), { error: bad ? '請貼上 https 開頭的連結' : '' }), field('封面', one(d.files[0], '照片', (x) => { d.files = [x]; }, 'sq')), field('文字', area({ value: d.text, max: 1000, rows: 2, placeholder: '選填', oninput: (t) => { d.text = t; ch(false); } })))]; },
      game: () => [game() || edit ? h('div.mc-pad', body({ type: 'game', data: d.data, media: d.files })) : null, words('說點什麼', 1000, 'low'), !game() && !edit && h('div.mc-pad', field('遊戲', put('game', 30, { placeholder: '遊戲名稱' })), h('div.mc-two', field('成績', put('score', 16, { placeholder: '如 18420' })), field('單位', put('unit', 6, { placeholder: '分' })))), !game() && !edit && list(switchRow({ title: '新紀錄', on: !!d.data.best, onchange: (x) => { d.data.best = x; ch(false); } })), h('div.mc-pad', field('截圖', one(d.files[0], '照片', (x) => { d.files = [x]; }, game() && d.files[0] ? 'sq up' : 'wide')), game() && d.files[0] && h('button.mc-link', { onclick: () => { d.files = []; ch(); } }, '不附截圖')), !game() && !edit && h('p.so-note', '會標示為自己填的成績')],
      oc: () => { const L = d.data.lines || (d.data.lines = []); return [d.files.length ? grid(6) : h('div.mc-pad', one(null, '角色圖', (x) => { d.files = [x]; }, 'tall')),
        h('div.mc-pad', h('div.mc-two', field('名字', put('name', 30, { raw: true, placeholder: '角色名' })), field('別名', put('alias', 30, { raw: true, placeholder: '選填' })))), section('設定', { class: 'mc-lines', more: L.length < 6 ? { label: '新增', onclick: () => { L.push(['', '']); ch(); } } : null }, L.map((x, i) => h('div.mc-line', { key: 'l' + i }, input({ value: x[0], max: 8, placeholder: '項目', label: '項目', oninput: (t) => { x[0] = t; ch(false); } }), input({ value: x[1], max: 60, placeholder: '內容', label: '內容', oninput: (t) => { x[1] = t; ch(false); } }), iconBtn('x', '刪除這一項', () => { L.splice(i, 1); ch(); })))),
        h('div.mc-pad', field('繪師', put('art', 30, { raw: true, placeholder: '自己畫的可不填' })), field('文字', area({ value: d.text, max: 2000, rows: 2, placeholder: '選填', oninput: (t) => { d.text = t; ch(false); } }))), list(switchRow({ title: '這是我的原創角色', on: !!d.data.own, onchange: (x) => { d.data.own = x; ch(false); } })), h('p.so-note', '委託繪製的圖，請先取得繪師同意。')]; },
      progress: () => { const old = [...new Set([...D.S.rows.values()].filter((m) => D.mine(m) && m.type === 'progress').map((m) => m.data.project))].slice(0, 4), last = (p) => [...D.S.rows.values()].filter((m) => D.mine(m) && m.type === 'progress' && m.data.project === p).sort((a, b) => b.id - a.id)[0]?.data, num = (k) => put(k, 6, { mode: 'numeric', oninput: (t) => { d.data[k] = Number(t.replace(/\D/g, '')) || 0; ch(false); } });
        return [h('div.mc-pad', field('專案', put('project', 40, { placeholder: '作品名稱' })), old.length > 0 && !d.data.project && chips(old.map((x) => [x, x]), null, (p) => { const l = last(p); d.data = { ...d.data, project: p, total: l.total, unit: l.unit, done: Math.min(l.total, l.done + 1) }; ch(); }, { label: '最近的專案' }), h('div.mc-three', field('完成', num('done')), field('總共', num('total')), field('單位', put('unit', 6, { placeholder: '頁' }))), field('這次做了什麼', area({ value: d.text, max: 1000, rows: 3, placeholder: '寫一句話', oninput: (t) => { d.text = t; ch(false); } }))),
          h('div.mc-pad', field('對照圖', h('div.mc-pair', one(d.files[1] ? d.files[0] : d.old, '上次', (x) => { if (d.files.length === 2) d.files[0] = x; else if (d.files.length === 1) d.files = [x, d.files[0]]; else d.old = x; }), one(d.files[1] || (d.files[0] !== d.old ? d.files[0] : null), '這次', (x) => { d.files = d.files.length === 2 ? [d.files[0], x] : d.old ? [d.old, x] : [x]; d.old = null; }))))]; },
      ask: () => [words('想讓大家問什麼', 200, 'big'), section('', { tight: true, note: d.data.anon ? '匿名提問不會顯示名字，你也看不到是誰。違規時平台查得到。' : '' }, list(switchRow({ title: '接受匿名提問', on: !!d.data.anon, onchange: (x) => { d.data.anon = x; ch(); } }), edit && switchRow({ title: '停止提問', on: !!d.data.shut, onchange: (x) => { d.data.shut = x; ch(false); } })))],
      poll: () => { const L = d.data.opts, lock = edit && src.data.n > 0; if (lock) return [h('div.mc-pad', body({ ...src, type: 'poll', text: d.text }, {})), h('p.so-note', '已有人投票，只能提早截止。'), h('div.mc-pad', btn('提早截止', stage.run(async () => { if (!await stage.confirm({ title: '現在截止？', text: '截止後無法重新開放。', ok: '截止' })) return; const m = await D.call('vote_end', { p_id: src.id }); v.ask = null; v.close(m); }), { block: true }))];
        return [words('想問什麼', 200, 'big'), section('選項', { class: 'mc-lines' }, L.map((x, i) => h('div.mc-line', { key: 'o' + i }, input({ value: x, max: 40, placeholder: '選項 ' + (i + 1), label: '選項 ' + (i + 1), oninput: (t) => { L[i] = t; ch(false); } }), L.length > 2 && iconBtn('x', '刪除選項 ' + (i + 1), () => { L.splice(i, 1); ch(); }))), L.length < 10 && h('button.mc-plus', { key: 'plus', onclick: () => { L.push(''); ch(); setTimeout(() => [...v.inner.querySelectorAll('.mc-line input')].at(-1)?.focus(), 60); } }, icon('plus'), '新增選項')),
          section('', { tight: true, note: d.data.anon ? '滿 3 票才顯示結果，不會顯示誰投了什麼。' : '記名投票：好友看得到彼此的選擇。' }, list(switchRow({ title: '可複選', on: !!d.data.multi, onchange: (x) => { d.data.multi = x; ch(false); } }), switchRow({ title: '匿名投票', on: !!d.data.anon, onchange: (x) => { d.data.anon = x; ch(); } }), !edit && row({ title: '截止時間', value: SPAN.find((x) => x[0] === d.data.span)?.[1], onclick: async () => { const k = await stage.choose({ title: '截止時間', value: d.data.span, items: SPAN.map(([id, title]) => ({ id, title })) }); if (k != null) { d.data.span = k; ch(); } } })))]; }
    };
    function swatches(cut) { const is = ([a, b]) => same(d.data.a, a) && same(d.data.b, b), own = !PAIRS.some(is);
      return h('div.mc-sw', h('div', { role: 'radiogroup', 'aria-label': '顏色' }, h('button', { key: 'own', role: 'radio', class: !own && 'none', 'aria-checked': own, 'aria-label': '自訂配色', style: own ? { '--a': d.data.a, '--b': d.data.b } : {}, onclick: () => dye(cut) }, !own && icon('palette', 18)), PAIRS.map(([a, b]) => h('button', { key: a + b, role: 'radio', 'aria-checked': is([a, b]), 'aria-label': '配色 ' + a, style: { '--a': a, '--b': b }, onclick: () => { d.data.a = a; d.data.b = b; ch(); } }))), cut && chips(CUTS.map((x, i) => [i, x]), d.data.cut || 0, (x) => { d.data.cut = x; ch(); }, { label: '構圖', line: true })); }
    /** 自己調兩個顏色；上面直接看成品 */
    function dye(cut) {
      const l = stage.sheet({ title: '自訂配色', body: () => [cut ? body({ type: 'mood', text: d.text, data: { ...d.data, word: d.data.word || '心情' }, media: [] }) : h('div.mc-dye', { style: { '--a': d.data.a, '--b': d.data.b } }),
        h('div.mc-two', (cut ? [['a', '底色'], ['b', '圖形']] : [['a', '上方'], ['b', '下方']]).map(([k, t]) => h('label.mc-ink', { key: k }, h('i', { style: { background: d.data[k] } }), h('span', t), h('input', { type: 'color', value: str(d.data[k]).toLowerCase(), 'aria-label': t, oninput: (e) => { d.data[k] = e.currentTarget.value.toUpperCase(); l.redraw(); ch(); } }))))] });
      l.foot(btn('完成', () => l.close(), { kind: 'main', block: true }));
    }
    // ---------- 可以發了嗎 ----------
    function lack() {
      const x = d.data, n = d.files.length;
      return { post: () => (edit && src.type !== 'text' ? !n : !d.text.trim() && !n), story: () => !d.text.trim() && !n, mood: () => !x.word, voice: () => !d.files.some((f) => f.mime?.startsWith('audio/')), music: () => !x.title?.trim() || !!x.url && !safeURL(x.url), game: () => !str(x.game).trim() || !str(x.score).trim(), oc: () => !n || !x.name?.trim() || !x.own, progress: () => !x.project?.trim() || !(x.total > 0) || x.done > x.total, ask: () => !d.text.trim(), poll: () => !d.text.trim() || new Set(x.opts.map((y) => y.trim()).filter(Boolean)).size < 2 }[d.type]();
    }
    async function pack() {
      const x = { ...d.data }, f = [...d.files], T = d.type; let type = T, data = x, files = f;
      const step = (p) => { busy = Math.max(.02, p); foot(); };
      if (T === 'post' || T === 'story') { type = !f.length ? 'text' : isFilm() ? 'video' : 'image'; if (type === 'text') data = T === 'story' ? { a: x.a, b: x.b } : {}; }
      if (T === 'voice') files = [f.find((y) => y.mime.startsWith('audio/')), f.find((y) => y.mime.startsWith('image/'))].filter(Boolean);
      if (T === 'music') { data = { title: x.title.trim(), artist: str(x.artist).trim(), album: str(x.album), url: x.url ? safeURL(x.url) : '', from: x.from || 'self' }; }
      if (T === 'oc') data = { ...x, lines: x.lines.filter((l) => str(l[1]).trim()).map((l) => l.map((y) => str(y).trim())) }; if (T === 'game') data = { ...x, from: x.from || 'self' };
      if (T === 'ask') data = { anon: !!x.anon, shut: !!x.shut }; if (T === 'poll') data = { opts: x.opts.map((y) => y.trim()).filter(Boolean), multi: !!x.multi, anon: !!x.anon, ends: edit ? x.ends : x.span ? new Date(Date.now() + x.span * 864e5).toISOString() : null };
      const media = await upload(files, step);
      if (type === 'image') { data = { caps: f.map((y) => (y.cap || '').trim()), tint: f.map((y) => y.tint || '#C9CED4'), place: d.place || '' }; if (f.length > 1) { const th = await small(f); if (th) data.th = th; } } if (type === 'video') data = { secs: f[0].secs || x.secs };
      return { type, text: d.text.trim(), data, media };
    }
    const send = async () => {
      if (busy || lack()) return;
      if (!edit && !(await askWaiting(stage, aim, circle))) return;
      busy = .02; foot();
      try {
        const p = await pack(); let m;
        if (edit) m = await D.edit(src.id, src.type === 'game' ? { text: p.text } : { text: p.text, data: p.data, media: p.media });
        else { m = await D.post({ ...p, see: aim.see, see_ids: aim.see_ids, men: d.men, key, ...(d.type === 'story' ? { story: true } : {}) }); if (aim.ai) await handToAI({ fid: m.id, text: [m.text, ['text', 'image', 'video'].includes(m.type) ? '' : '〔' + TYPES[d.type][0] + '〕' + gist(m, 60)].filter(Boolean).join('\n'), imgs: await forAI(d.files), story: d.type === 'story' }).catch(() => {}); keepAim(aim, d.type === 'story'); forget(); }
        busy = 0; v.ask = null; stage.toast(m.held ? '審核後顯示' : edit ? '已儲存' : '已發布'); v.close(m);
      } catch (e) { busy = 0; foot(); stage.fail(e); }
    };
    // ---------- 頁面 ----------
    const ready = () => { if (!aim) aim = { ...lastAim(d.type === 'story') }; if (d.type === 'story' && aim.see === 'public') aim.see = 'friends'; v.title(edit ? '編輯動態' : TYPES[d.type][0]); };
    function foot() {
      if (!v.f && v.making) return; const t = edit ? null : tell(aim, circle), who = async () => { const a = t.none && aim.see === 'friends' && circle?.friends.length ? await pickAllowed(stage, circle).then((c) => { if (c) circle = c; return null; }).catch((e) => stage.fail(e)) : await pickAim(stage, aim, { story: d.type === 'story' }); if (a) aim = a; D.circle((c) => { circle = c; }).then((c) => { circle = c; foot(); }, () => {}); foot(); };
      v.foot(!edit && h('button.mc-aim', { class: t.none && !aim.ai && 'none', 'aria-label': '誰可以看：' + t.text, onclick: who }, icon(aim.see === 'private' ? 'lock' : aim.see === 'public' ? 'globe' : 'eye'), h('span', h('b', t.none && aim.see === 'friends' && circle?.friends.length ? '選擇好友' : aim.see === 'private' && aim.ai ? '僅 AI 角色' : t.text), (t.none || aim.ai && aim.see !== 'private') && h('small', t.none ? '還沒有人看得到' : '與 AI 角色')), icon('chevron-right', 16)),
        btn(busy ? (d.files.length ? Math.round(busy * 100) + '%' : '傳送中') : edit ? '儲存' : '發布', send, { kind: 'main', class: edit ? 'mc-go wide' : 'mc-go', disabled: !!busy || lack() }));
    }
    ready(); v.right(!edit && d.type !== 'game' ? iconBtn('list', '選擇類型', more, { key: 'types' }) : null); v.el.classList.add('mc');
    v.draw(() => EDIT[d.type]()); setTimeout(foot); D.circle((c) => { circle = c; if (v.alive) foot(); }).then((c) => { circle = c; if (v.alive) foot(); }, () => {});
    if (o.resumed) setTimeout(() => v.alive && stage.toast('已接續草稿', { action: { label: '清除', run: () => { forget(); d = blank(d.type); v.redraw(); foot(); } } }), 400);
    else if (d.type === 'post' && !edit) setTimeout(() => v.inner.querySelector('.mc-text')?.focus(), 380);
    v.on(() => clearTimeout(st));
  });
}
