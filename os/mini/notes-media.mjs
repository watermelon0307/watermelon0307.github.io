// 影音轉筆記：影片（連結或自己的檔案）＋字幕 → 一頁有時間點、重點和逐字稿的筆記。
//   頁的 data.media：{ kind:'link', url, dur? } 或 { kind:'file', f:大檔案編號, name, mime, size } 或 { kind:'local', name, mime }（太大、只留在放的人的裝置上）
// 字幕從哪裡來：自己選的 srt／vtt／txt、貼上的逐字稿，或 bilibili 公開的字幕（走本站原有的 bili 雲端工具）。
// 這台裝置沒辦法把聲音變成文字，所以沒有字幕就老實說。重點是裝置照字幕挑的句子，沒有送給 AI。
import { h, icon, btn, row, list, segmented, field, input, area, name, progress } from '../social/kit.mjs';
import { pick as pickFile, readText } from '../social/media.mjs';
import { safeURL } from '../social/markdown.mjs';
import { sendFile, fileURL, bytes, ONE, sort } from './files-store.mjs';
import { chooseShelf } from './notes-kit.mjs';
import { read, toNote, site, clock } from './subtitle.mjs';

const tools = () => { try { return window.WarmthExtras || window.top.WarmthExtras || null; } catch { return null; } };
const SUB = '.srt,.vtt,.ass,.lrc,.txt,text/plain,text/vtt,application/x-subrip';
const bare = (n) => n.replace(/\.[a-z0-9]{1,5}$/i, '');

export function openMedia(app, book, opened) {
  const f = { from: 'link', url: '', file: null, cues: [], sub: '', title: '', named: false, parent: '', mine: false, dur: 0 }; let why = '', asking = false, stop = null;
  app.page((v) => {
    v.title('影音轉筆記', { sub: app.room.title });
    const at = () => (f.from === 'link' ? site(safeURL(f.url.trim())) : null), call = (t) => { if (!f.named && t) { f.title = t.slice(0, 80); const el = v.inner.querySelector('#nt-m-title'); if (el) el.value = f.title; } };
    const got = (cues, from) => { if (!cues.length) throw new Error('這裡面讀不到字幕'); f.cues = cues; f.sub = from; why = ''; v.redraw(); };
    const chooseSub = app.run(async () => { const [x] = await pickFile({ accept: SUB }); if (!x) return; if (x.size > 4 * 1048576) throw new Error('字幕檔最大 4 MB'); got(read(await readText(x)), x.name); if (f.from === 'link') call(bare(x.name)); });
    const paste = async () => { const t = await app.stage.ask({ title: '貼上逐字稿', multi: true, max: 200000, raw: true, placeholder: '貼上文字' }); if (t) try { got(read(t), '貼上的文字'); } catch (e) { app.stage.fail(e); } };
    /** bilibili 公開的字幕：使用者按了才去拿 */
    const ask = app.run(async () => {
      const T = tools(); if (!T?.bili) { why = '這裡拿不到，請選字幕檔'; v.redraw(); return; } asking = true; stop = new AbortController(); v.redraw();
      try { const r = await T.bili(f.url.trim(), stop.signal); if (!v.alive) return; call(r.title); f.dur = r.dur || 0; if (r.sub?.cues?.length) got(r.sub.cues.map((c) => ({ s: +c.s, e: +c.e, t: String(c.t) })), r.sub.lan || 'bilibili 字幕'); else why = r.subWhy || '這部影片沒有公開的字幕'; } catch (e) { if (e?.name !== 'AbortError') why = /[\u4e00-\u9fff]/.test(e?.message || '') ? e.message : '現在拿不到字幕，請選字幕檔'; } finally { asking = false; if (v.alive) v.redraw(); }
    });
    const chooseMedia = app.run(async () => { const [x] = await pickFile({ accept: 'video/*,audio/*' }); if (!x) return; if (!/^(video|audio)$/.test(sort(x.name, x.type))) throw new Error('請選影片或錄音檔'); f.file = x; call(bare(x.name)); v.redraw(); });
    const make = app.run(async () => {
      const link = at(); if (f.from === 'link' && !link) throw new Error('先貼上 https 開頭的影片網址'); if (f.from === 'file' && !f.file) throw new Error('先選影片或錄音檔'); if (!f.cues.length) throw new Error('還沒有字幕'); if (!f.mine) throw new Error('請先勾選有權使用');
      const { body, cut } = toNote({ cues: f.cues }), s = app.store; let media;
      if (link) media = { kind: 'link', url: link.url }; else if (f.file.size > ONE) media = { kind: 'local', name: f.file.name.slice(0, 160), mime: f.file.type.split(';')[0] };
      else { const bar = progress(0, 1, { label: '上傳進度' }), up = sendFile(app.room.id, f.file, (p) => { bar.firstChild.style.width = p * 100 + '%'; }), l = app.stage.sheet({ title: '上傳中', body: h('div.nt-busy', h('p', name(f.file.name)), bar), foot: () => [btn('取消', () => up.stop())], onClose: (x) => { if (!x) up.stop(); } }); try { const r = await up.done; media = { kind: 'file', f: r.id, name: f.file.name.slice(0, 160), mime: r.mime, size: r.size }; } catch (e) { if (e.code === 'CANCEL') return; throw e; } finally { l.close(true); } }
      if (f.file && media.kind === 'local') mine.set(media.name, f.file);
      const p = s.add('page', { title: f.title.trim() || '影音筆記', body, parent: f.parent || null, pos: s.after(book.in(f.parent)), data: { media } }); await p; v.done = true; v.close(); opened(p.id); if (cut != null) app.toast('太長了，' + (cut >= 0 ? clock(cut) + ' 以後' : '後面') + '沒有放進來');
    });
    v.guard = async () => v.done || !(f.cues.length || f.file) || app.stage.confirm({ title: '不做了？', text: '選好的影片和字幕不會留著。', ok: '離開', cancel: '繼續' }); v.on(() => stop?.abort());
    v.foot([btn('做成筆記', make, { kind: 'main' })]);
    v.draw(() => {
      const link = at(), shelf = app.store.get(f.parent), last = f.cues.at(-1), timed = f.cues.some((c) => c.s != null);
      return [h('div.nt-m',
        segmented([['link', '影片連結'], ['file', '我的檔案']], f.from, (t) => { f.from = t; why = ''; v.redraw(); }, { name: 'nt-media', key: 'from' }),
        f.from === 'link' ? field('影片網址', input({ value: f.url, type: 'url', mode: 'url', placeholder: '貼上網址', oninput: (t) => { const was = at()?.site; f.url = t; why = ''; if (at()?.site !== was) v.redraw(); } }), { key: 'url' })
          : h('div.so-fld', { key: 'file' }, h('div.lb', '影片或錄音'), list(row({ key: 'f', icon: f.file ? (sort(f.file.name, f.file.type) === 'audio' ? 'music' : 'film') : 'plus', tone: f.file ? 't4' : '', title: f.file ? name(f.file.name) : '選擇檔案', value: f.file ? bytes(f.file.size) : '', onclick: chooseMedia })), f.file?.size > ONE ? h('p.hint', '超過 20 MB，影片只留在你的裝置，別人只看得到筆記。') : null),
        h('div.so-fld', { key: 'sub' }, h('div.lb', '字幕'), f.cues.length ? list(row({ key: 'has', icon: 'captions', tone: 't6', title: name(f.sub), sub: f.cues.length + ' 句' + (timed && last ? '・到 ' + clock(last.e ?? last.s) : '・沒有時間'), end: h('button.so-ib', { 'aria-label': '換掉字幕', onclick: () => { f.cues = []; f.sub = ''; v.redraw(); } }, icon('x')) }))
          : list(link?.site === 'bili' ? row({ key: 'bili', icon: 'download', tone: 't6', title: '讀取公開字幕', value: asking ? '讀取中' : '', disabled: asking, onclick: ask }) : null, row({ key: 'pick', icon: 'captions', tone: 't1', title: '選擇字幕檔', value: 'srt・vtt・txt', onclick: chooseSub }), row({ key: 'paste', icon: 'clipboard', tone: 't3', title: '貼上逐字稿', onclick: paste })),
          why ? h('p.err', { role: 'status' }, why) : f.from === 'file' && f.file && !f.cues.length ? h('p.hint', '這台裝置還不能把聲音變成文字，需要有字幕或逐字稿。') : null),
        field('標題', input({ id: 'nt-m-title', value: f.title, max: 80, placeholder: '輸入標題', oninput: (t) => { f.title = t; f.named = !!t; } }), { key: 'title' }),
        book.shelves.length ? h('div.so-fld', { key: 'shelf' }, h('div.lb', '放在'), list(row({ key: 'at', icon: 'folder', tone: 't2', title: shelf ? name(shelf.title) : '不分類', onclick: async () => { const id = await chooseShelf(app, book, f.parent); if (id != null) { f.parent = id; v.redraw(); } } }))) : null,
        list(row({ key: 'mine', checked: f.mine, square: true, title: '我有權使用這部影音和字幕', onclick: () => { f.mine = !f.mine; v.redraw(); } })))];
    });
  });
}

const mine = new Map();   // 太大沒上傳的檔案：這次打開期間先記著
const WHERE = { youtube: 'YouTube', bili: 'bilibili' };
const BOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation';
/** 畫出影片，回傳 jump(秒)。外站的播放器要使用者按了才連過去 */
export function player(app, v, node, page) {
  const m = page.data.media, put = (...n) => { if (v.alive) node.replaceChildren(...n); };
  if (m.kind === 'link') {
    const x = site(safeURL(m.url)); if (!x) { put(h('p.nt-m-no', '這個影片網址打不開')); return () => {}; }
    let fr = null; const inside = x.site === 'youtube' || (x.site === 'bili' && x.vid);
    const src = (t) => (x.site === 'youtube' ? 'https://www.youtube-nocookie.com/embed/' + x.vid + '?enablejsapi=1&playsinline=1&rel=0&autoplay=1&start=' + t + '&origin=' + encodeURIComponent(location.origin) : 'https://player.bilibili.com/player.html?isOutside=true&' + (/^av/i.test(x.vid) ? 'aid=' + x.vid.slice(2) : 'bvid=' + x.vid) + '&p=' + x.p + '&page=' + x.p + '&autoplay=1&high_quality=1' + (t ? '&t=' + t : ''));
    const start = (t) => { fr = h('iframe', { src: src(t), title: '影片', sandbox: BOX, allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture', allowfullscreen: '', referrerpolicy: 'strict-origin-when-cross-origin' }); put(fr); };
    const out = (t) => { const u = new URL(x.url); if (t) u.searchParams.set('t', x.site === 'youtube' ? t + 's' : t); window.open(u.href, '_blank', 'noopener,noreferrer'); };
    put(h('button.nt-m-tap', { onclick: () => (inside ? start(x.at || 0) : out(x.at || 0)) }, h('span.go', icon(inside ? 'play' : 'external-link', 26)), h('span', inside ? '在這裡播放' : '到網站播放'), h('small', name(WHERE[x.site] || new URL(x.url).hostname.replace(/^www\./, '')))));
    return (t) => { t = Math.floor(t); if (!inside) return out(t); node.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); if (!fr) return start(t); if (x.site === 'youtube') { for (const [func, args] of [['seekTo', [t, true]], ['playVideo', []]]) fr.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com'); } else fr.src = src(t); };
  }
  let el = null, want = null; const kind = /^audio/.test(m.mime || '') || sort(m.name, m.mime) === 'audio' ? 'audio' : 'video'; node.classList.toggle('is-audio', kind === 'audio');
  const use = (src) => { el = h(kind, { controls: true, playsinline: '', preload: 'metadata', src }); el.onerror = () => put(h('p.nt-m-no', '這個格式在這台裝置放不出來')); put(el); if (want != null) go(want); };
  const go = (t) => { want = t; node.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); if (!el) return start(); const f = () => { el.currentTime = t; el.play().catch(() => {}); }; el.readyState ? f() : el.addEventListener('loadedmetadata', f, { once: true }); };
  const tap = (label, sub, fn) => put(h('button.nt-m-tap', { onclick: fn }, h('span.go', icon('play', 26)), h('span', label), sub && h('small', sub)));
  const own = (file) => { const u = URL.createObjectURL(file); v.on(() => URL.revokeObjectURL(u)); use(u); };
  async function start() {
    if (m.kind === 'local') { const [x] = await pickFile({ accept: 'video/*,audio/*' }); if (x) { mine.set(m.name, x); own(x); } return; }
    const bar = progress(0, 1, { label: '下載進度' }); put(h('div.nt-m-tap', bar));
    try { const u = await fileURL(m.f, (p) => { bar.firstChild.style.width = p * 100 + '%'; }); if (v.alive) use(u); } catch (e) { if (e?.code === 'NET') { tap('再試一次', '連不上伺服器', start); } else put(h('p.nt-m-no', '影片已經不在了，筆記還在')); }
  }
  if (m.kind === 'local') { if (mine.has(m.name)) own(mine.get(m.name)); else tap('選擇影片', '影片在 ' + (page.author === app.me ? '你' : app.room.nameOf(page.author)) + ' 的裝置上', start); }
  else if (m.size > 6 * 1048576) tap('播放', bytes(m.size), start); else start();
  return go;
}
