// 歌單的動作：做一份、加歌、拿掉、換順序、放來聽。畫面上按的和這裡走同一份 playlist.mjs。
import { link } from '../../core/router.mjs';
import { moveIn } from '../../core/ui.mjs';
import { itemOf, save } from './data.mjs';
import { addSongs, findSong, lengthText, makePlaylist, playFrom, playlistNamed, playlists, readSong, saveSongs, songsOf } from './playlist.mjs';

const open = (x) => link('collection', ['playlist', x.id]), names = (l) => l.slice(0, 5).map((s) => `「${s.title}」`).join('、') + (l.length > 5 ? `等 ${l.length} 首` : ''), listOf = (v) => [].concat(v || []).map((s) => readSong(s)).filter((s) => s.title);
/** 名稱可以只說一部分；沒說而且只有一份歌單時，就是那一份 */
function need(name) {
  const all = playlists(); if (!all.length) throw new Error('還沒有歌單。說「建立歌單「讀書用」：晴天、稻香」就會做一份。'); if (!name) { if (all.length === 1) return all[0]; throw new Error(`有好幾份歌單：${all.slice(0, 6).map((x) => x.title).join('、')}，要哪一份？`); }
  const l = playlistNamed(name); if (l.length === 1) return l[0]; if (l.length) throw new Error(`「${name}」有好幾份：${l.slice(0, 5).map((x) => x.title).join('、')}，說完整一點。`); throw new Error(`沒有叫「${name}」的歌單。現在有：${all.slice(0, 6).map((x) => x.title).join('、')}。`);
}

export function makeList({ title, songs }) {
  const list = listOf(songs), old = title && playlistNamed(title).length === 1 && playlistNamed(title)[0], x = old || (title ? makePlaylist(title.trim(), list) : need());
  if (x !== old && title) return { message: `歌單「${x.title}」做好了${list.length ? `：${names(itemOf(x.id).songs)}` : '，還沒有歌。說「把晴天加到' + x.title + '歌單」就能放進去'}。`, ids: [x.id], open: open(x) };
  if (!list.length) return { message: `本來就有「${x.title}」這份歌單，${lengthText(songsOf(x))}。`, ids: [x.id], open: open(x) };
  const more = addSongs(x, list); return { message: more.length ? `「${x.title}」加了${names(more)}，現在有 ${itemOf(x.id).songs.length} 首。` : `${names(list)}本來就在「${x.title}」裡。`, ids: [x.id], open: open(x) };
}

/** 要改成什麼樣子：預覽和真的做用同一份 */
function plan({ playlist, remove, move, to, rename }) {
  const x = need(playlist), pick = (n) => { const s = findSong(x, n); if (!s) throw new Error(`「${x.title}」裡沒有「${n}」。`); return s; }, out = [].concat(remove || []).map(pick), one = move && pick(move); let songs = (x.songs || []).filter((s) => !out.includes(s));
  if (one) songs = moveIn(songs, one.id, Math.max(0, Math.min(songs.length - 1, (to || 1) - 1))); if (!out.length && !one && !rename) throw new Error('要改什麼？可以拿掉歌、換順序或改名稱。'); return { x, songs, out, one, title: rename?.trim() || x.title };
}
export function seeEdit(a) { const { x, songs, out, one, title } = plan(a), rows = (l) => l.map((s, i) => `${i + 1}. ${s.title}`).join('\n'); return [...(title !== x.title ? [{ title: '名稱', before: x.title, after: title }] : []), ...(out.length || one ? [{ title: out.length ? `拿掉${names(out)}` : `「${one.title}」換位置`, before: rows(x.songs || []), after: rows(songs) }] : [])]; }
export function editList(a) {
  const { x, songs, out, one, title } = plan(a); if (out.length || one) saveSongs(x, songs, out.length ? `從「${x.title}」拿掉 ${out.length} 首` : '調整順序'); if (title !== x.title) save(itemOf(x.id), { title });
  return { message: [out.length && `從「${title}」拿掉${names(out)}，剩 ${songs.length} 首`, one && `「${one.title}」移到第 ${songs.indexOf(one) + 1} 首`, title !== x.title && `歌單改名叫「${title}」`].filter(Boolean).join('，') + '。', ids: [x.id], open: open(x) };
}

export async function playList({ playlist, song, shuffle }) {
  const x = need(playlist), from = song && findSong(x, song), list = songsOf(x); if (!list.length) return { message: `「${x.title}」還沒有歌。`, ids: [x.id], open: open(x) };
  if (!list.some((s) => s.file)) return { message: `「${x.title}」的 ${list.length} 首都還沒有檔案，沒辦法放。把音樂檔案放進影音庫，同名的會自己接上。`, ids: [x.id], open: open(x) };
  const s = await playFrom(x, from?.id, { shuffle }); if (!s) return { message: '這首的檔案不在這台裝置上。', ids: [x.id], open: open(x) };
  // 有些瀏覽器要使用者自己按一下才肯出聲，沒響就老實說
  const { voice } = await import('../media/deck.mjs'); await new Promise((ok) => setTimeout(ok, 400)); const on = voice().playing.peek(), n = list.filter((k) => k.file).length;
  return { message: `${on ? '開始放' : '準備好了，按底下的播放鍵就會放'}「${x.title}」：${s.title}${s.artist ? `（${s.artist}）` : ''}${n > 1 ? `，接下來還有 ${n - 1} 首` : ''}。`, ids: [x.id], open: open(x) };
}
/** 看歌單：說了哪一份就列歌，沒說就列有哪幾份 */
export function seeLists({ text } = {}) {
  const l = text ? playlistNamed(text) : playlists(); if (text && l.length === 1) { const x = l[0], list = songsOf(x); return { message: list.length ? `「${x.title}」有 ${lengthText(list)}：${list.slice(0, 12).map((s) => s.title + (s.artist ? `（${s.artist}）` : '')).join('、')}${list.length > 12 ? '…' : ''}。` : `「${x.title}」還沒有歌。`, data: list.map((s) => ({ 歌名: s.title, 演出者: s.artist, 有檔案: !!s.file })), ids: [x.id], open: open(x) }; }
  return { message: l.length ? `有 ${l.length} 份歌單：${l.slice(0, 8).map((x) => `${x.title}（${x.songs?.length || 0} 首）`).join('、')}。` : '還沒有歌單。說「建立歌單「讀書用」」就會做一份。', data: l.map((x) => ({ 歌單: x.title, 幾首: x.songs?.length || 0 })), ids: l.map((x) => x.id), open: '#/collection/playlist' };
}
