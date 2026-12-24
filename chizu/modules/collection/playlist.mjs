// 歌單：一份清單、很多首歌。歌名對得上影音庫裡的檔案就能放，沒有檔案的先留著名字，之後有了檔案會自己接上。
// 畫面和芝芝都走這裡，加歌、拿掉、換順序、接著放才會是同一回事。
import { shortId } from '../../core/id.mjs';
import { foldText } from '../../core/find.mjs';
import { store } from '../../core/store.mjs';
import { hasFile, library } from '../media/data.mjs';
import { spanText } from '../media/logic.mjs';
import { add, itemsOf, like, save } from './data.mjs';

const NONE = [], plain = (t) => foldText(String(t || '')).replace(/[\s《》「」『』()（）[\]【】.,，。、·・~～!！?？'’"“”:：_\-—–]/g, '');
export const playlists = () => itemsOf('playlist');

// ---------- 歌和檔案 ----------
const SPOKEN = ['recorder', 'bottle'], said = (o) => SPOKEN.includes(o.from);                       // 錄音機、漂流瓶錄的：可以自己挑進來，但不拿來對歌名
export const audio = () => library().filter((o) => o.mediaType === 'audio' && !o.show && hasFile(o)).sort((a, b) => said(a) - said(b));
/** 影音庫裡的歌，照歌名找得到：Map(歌名 → [影音…]) */
export function shelfOfFiles() { const m = new Map(); for (const o of audio()) if (!said(o)) { const k = plain(o.title); m.set(k, [...(m.get(k) || NONE), o]); } return m; }
export const artistOf = (o) => o.author || o.albumArtist || '';
/** 同名的歌有好幾首時看演出者；說了演出者卻不是同一個人的，不算同一首 */
function sameSong(song, files) {
  const l = files.get(plain(song.title)) || NONE, who = plain(song.artist); if (!who) return l[0] || null;
  return l.find((o) => { const a = plain(artistOf(o)); return a && (a.includes(who) || who.includes(a)); }) || l.find((o) => !artistOf(o)) || null;
}
/** 這首歌放得出來的檔案。使用者自己拿掉的（mediaId 是 null）就不再猜 */
export function fileOf(song, files = shelfOfFiles()) { const o = song.mediaId && store.get(song.mediaId); if (o && !o.deletedAt && hasFile(o)) return o; return song.mediaId === null ? null : sameSong(song, files); }
/** 畫面要的一首一首：多了 file（影音庫裡的檔案，或 null） */
export function songsOf(x, files = shelfOfFiles()) { return (x?.songs || NONE).map((s) => ({ ...s, file: fileOf(s, files) })); }
/** 「12 首・48 分鐘」；不是每首都有檔案時，說幾首可以放 */
export function lengthText(list) {
  const can = list.filter((s) => s.file), sec = can.reduce((n, s) => n + (s.file.duration || 0), 0); if (!list.length) return '還沒有歌';
  return [`${list.length} 首`, can.length === list.length ? sec > 0 && spanText(sec) : can.length > 0 && `${can.length} 首可以放`].filter(Boolean).join('・');
}

// ---------- 加歌 ----------
/** 一行一首：「晴天 - 周杰倫」「3. 稻香」。破折號前後要有空白才拆，歌名本身常常有減號 */
export function readSong(line) {
  const t = String(line || '').replace(/^\s*(?:\d{1,3}\s*[.、)．]|[-*•])\s*/, '').trim(), m = /^(.+?)\s*(?:\s[-–—|｜/／]\s|\t|——)\s*(.+)$/.exec(t), tidy = (s) => s.replace(/^[《「『"“]+|[》」』"”]+$/g, '').trim();
  return m ? { title: tidy(m[1]), artist: tidy(m[2]) } : { title: tidy(t), artist: '' };
}
export const readSongs = (text) => String(text || '').split('\n').map(readSong).filter((s) => s.title);
export const fromFile = (o) => ({ title: o.title, artist: artistOf(o), mediaId: o.id });
/** 有同名的檔案就接上，順便補演出者；「周杰倫 - 晴天」「周杰倫的晴天」也認得 */
function meet(song, files) {
  if (song.mediaId) return song; const o = sameSong(song, files); if (o) return { ...fromFile(o), title: song.title }; const of = !song.artist && /^(.{2,12}?)的(.{1,40})$/.exec(song.title), other = song.artist ? { title: song.artist, artist: song.title } : of && { title: of[2], artist: of[1] }, back = other && sameSong(other, files); return back && artistOf(back) ? fromFile(back) : song;
}
const sameAs = (a, b) => (a.mediaId && a.mediaId === b.mediaId) || (plain(a.title) === plain(b.title) && (!a.artist || !b.artist || plain(a.artist) === plain(b.artist)));
const fresh = (list, had) => { const files = shelfOfFiles(), out = []; for (const s of list.map((k) => meet(k, files))) if (![...had, ...out].some((e) => sameAs(e, s))) out.push({ id: shortId(), title: s.title, artist: s.artist || '', ...(s.mediaId && { mediaId: s.mediaId }) }); return out; };
/** 加進歌單，已經有的不重複加 → 真的加進去的那幾首 */
export function addSongs(x, list) { const more = fresh(list, x.songs || NONE); if (more.length) save(x, { songs: [...(x.songs || NONE), ...more] }, `「${x.title}」加 ${more.length} 首歌`); return more; }
export const makePlaylist = (title, list = NONE, rest = {}) => add('playlist', { title, ...rest, songs: fresh(list, NONE) }, { label: `新增歌單「${title}」` });
export const saveSongs = (x, songs, label) => save(x, { songs: songs.map(({ file, ...s }) => s) }, label);

// ---------- 說的是哪一份、哪一首 ----------
export const playlistNamed = (name) => like(String(name || '').replace(/的?(?:歌單|播放清單)$/, ''), playlists());
/** 句子裡提到的歌單；名字長的先比，「讀書用晚上」才不會被當成「讀書用」 */
export function playlistIn(text) { const t = plain(text); return playlists().filter((x) => plain(x.title) && t.includes(plain(x.title))).sort((a, b) => b.title.length - a.title.length)[0] || null; }
export const findSong = (x, name) => { const s = readSong(name), l = x.songs || NONE; return l.find((e) => sameAs(e, s)) || l.find((e) => plain(e.title).includes(plain(s.title)) && plain(s.title)) || null; };

// ---------- 放 ----------
/** 從某一首開始接著放；沒說就從第一首有檔案的開始 → 開始放的那一首，放不了回 null */
export async function playFrom(x, songId, { shuffle = false } = {}) {
  const list = songsOf(x).filter((s) => s.file); if (!list.length) return null; if (shuffle) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  const at = Math.max(0, list.findIndex((s) => s.id === songId)), { playIt } = await import('../media/albums.mjs'); return (await playIt(list[at].file, { fresh: true, among: list.map((s) => s.file.id) })) ? list[at] : null;
}
