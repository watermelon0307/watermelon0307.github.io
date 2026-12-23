// 點歌：自己有權分享的檔案、站內原創曲、YouTube 網址。
import { h, icon, btn, field, input, progress, explain, segmented } from '../social/kit.mjs';
import { pick } from '../social/media.mjs';
import { sendFile, dropFiles, bytes } from './files-store.mjs';
import { ORIGINALS, LONG } from './music-songs.mjs';
import { readLink, ytTitle, measure, mmss } from './stage-media.mjs';
import { dot } from './music-art.mjs';

const MOST = 8 * 1048576;
/** 「我有權分享」：沒有勾就不能送出；伺服器也會擋 */
export const rights = (on, set) => h('button.mu-ok', { key: 'ok', role: 'checkbox', 'aria-checked': on, onclick: () => set(!on) }, h('span.so-check.sq', { class: on && 'on' }, icon('check')), h('span', '我有權把它分享給這個聊天室'));

export async function addSong(app, d, { first }) {
  const s = d.store; let tab = 'orig', file = null, dur = 0, title = '', by = '', ok = false, link = '', got = null, bad = '', up = null, part = 0, busy = false;
  const put = async (item) => { const wasEmpty = !d.tracks.length, x = await s.add('track', { ...item, pos: s.after(s.list('track')) }); if (wasEmpty) await first(x); return x; };
  const l = app.stage.sheet({ title: '點歌', full: true, onClose: () => { up?.stop(); }, body: () => [
    segmented([['orig', '原創曲'], ['file', '檔案'], ['yt', 'YouTube']], tab, (k) => { if (up) return; tab = k; bad = ''; l.redraw(); foot(); }, { label: '從哪裡點', key: 'tab' }),
    tab === 'orig' && h('div', { key: 'orig', style: { marginTop: '10px' } }, ORIGINALS.map((o) => { const n = d.tracks.filter((x) => x.data.src === 'orig' && x.data.ref === o.key).length; return h('button.mu-add', { key: o.key, disabled: busy, onclick: () => add({ title: o.title, data: { src: 'orig', ref: o.key, dur: LONG } }, false) }, dot({ id: o.key }), h('span.x', h('b', o.title), h('small', o.mood)), icon(n ? 'check' : 'plus')); })),
    tab === 'file' && h('div', { key: 'file', style: { marginTop: '18px' } },
      !file ? h('button.mu-drop', { key: 'pick', onclick: choose }, icon('music'), h('span', '選音樂檔'), h('small', '8 MB 以內')) : [h('div.mu-add', { key: 'f' }, dot({ id: file.name }), h('span.x', h('b', { 'data-no-hans': '' }, file.name), h('small', mmss(dur) + '・' + bytes(file.size))), !up && btn('換一個', choose, { small: true })),
        field('歌名', input({ id: 'mu-t', value: title, max: 100, oninput: (t) => { title = t; foot(); } })), field('演出者', input({ id: 'mu-b', value: by, max: 60, placeholder: '選填', oninput: (t) => { by = t; } })), rights(ok, (on) => { ok = on; l.redraw(); foot(); }), up && h('div.mu-send', { key: 'up' }, h('p', '上傳 ' + Math.round(part * 100) + '%'), progress(part, 1, { label: '上傳進度' }))]),
    tab === 'yt' && h('div', { key: 'yt', style: { marginTop: '6px' } }, field('影片網址', input({ id: 'mu-u', type: 'url', mode: 'url', value: link, placeholder: 'https://youtu.be/…', oninput: (t) => { link = t; got = readLink(t, { bili: false }); bad = got?.bad || ''; got = got?.ref ? got : null; l.redraw(); foot(); if (got) names(got.ref); } }), { error: link.trim() ? bad : '', hint: '用官方播放器播放，離開畫面會暫停' }),
      got && field('歌名', input({ id: 'mu-t2', value: title, max: 100, oninput: (t) => { title = t; foot(); } }))),
    bad && tab === 'file' && h('p.mu-bad', { key: 'bad', role: 'alert' }, bad)] });
  const foot = () => l.foot(tab === 'orig' ? [] : [btn(up ? '上傳中…' : '點這首', submit, { kind: 'main', disabled: busy || !!up || !title.trim() || (tab === 'file' ? !file || !ok : !got) })]);
  foot();
  async function names(id) { const t = await ytTitle(id); if (t && l.open && got?.ref === id && !title.trim()) { title = t.title; by = t.by; l.redraw(); foot(); } }
  async function choose() {
    const [f] = await pick({ accept: 'audio/*,.mp3,.m4a,.wav,.ogg,.flac,.opus' }); if (!f) return; bad = '';
    if (f.size > MOST) bad = '「' + f.name + '」有 ' + bytes(f.size) + '，超過 8 MB'; else { const n = await measure(f); if (!n) bad = '這台裝置讀不出這個檔案，換 MP3 或 M4A 試試'; else { file = f; dur = Math.round(n * 10) / 10; title = f.name.replace(/\.[^.]+$/, '').slice(0, 100); } }
    l.redraw(); foot();
  }
  async function add(item, shut = true) { if (busy) return; busy = true; l.redraw(); try { await put(item); app.toast('已點「' + item.title + '」'); if (shut) l.close(true); return true; } catch (e) { if (e.code !== 'CANCEL') app.stage.fail(e); return false; } finally { busy = false; if (l.open) { l.redraw(); foot(); } } }
  async function submit() {
    if (tab === 'yt') return add({ title: title.trim(), data: { src: 'yt', ref: got.ref, by: by.trim() } });
    up = sendFile(app.room.id, file.type.startsWith('audio/') ? file : new File([file], file.name, { type: 'audio/mpeg' }), (p) => { part = p; l.redraw(); }); l.redraw(); foot();
    try { const f = await up.done; up = null; if (!await add({ title: title.trim(), data: { src: 'file', ref: f.id, dur, ok: true, by: by.trim() } })) dropFiles([f.id]).catch(() => {}); } catch (e) { up = null; if (l.open && e.code !== 'CANCEL') { bad = explain(e); l.redraw(); foot(); } }
  }
}
