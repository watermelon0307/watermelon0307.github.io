// 同一張專輯、同一個節目的聲音排在一起，一首放完接下一首。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { go, route } from '../../core/router.mjs';
import { library, seen } from './data.mjs';
import { nowId, openVoice, tellSystem } from './deck.mjs';

const low = (s) =>
  String(s || '')
    .trim()
    .toLowerCase();
/** 這段聲音屬於哪一組：訂閱的節目看訂閱網址，音樂看專輯＋演出者。不屬於任何一組回空的 */
export const keyOf = (o) =>
  o.mediaType !== 'audio' || o.site ? '' : o.show ? 'show:' + o.show : o.album ? `album:${low(o.albumArtist || o.author)}|${low(o.album)}` : '';
const isShow = (key) => key.startsWith('show:');
const day = (o) => o.publishedAt || o.createdAt;
const IN_ORDER = {
  show: (a, b) => day(a).localeCompare(day(b)), // 舊的在前：聽完接著新的一集
  album: (a, b) =>
    (a.disc || 1) - (b.disc || 1) || (a.track || 999) - (b.track || 999) || a.title.localeCompare(b.title, 'zh-Hant', { numeric: true })
};
/** 每一組照播放順序排好 → Map(編號 → [影音…]) */
export function groups(list = library()) {
  const all = new Map();
  for (const o of list) {
    const k = keyOf(o);
    if (k) all.set(k, [...(all.get(k) || []), o]);
  }
  for (const [k, l] of all) l.sort(IN_ORDER[isShow(k) ? 'show' : 'album']);
  return all;
}
export const groupOf = (key) => (key && groups().get(key)) || [];
export const albumUrl = (key) => '#/media/album?k=' + encodeURIComponent(key);
/** 這一組叫什麼、誰的、用哪一張封面 */
export function aboutGroup(key, list) {
  const show = isShow(key),
    o = list.find((x) => x.cover || x.coverUrl) || list[0];
  return {
    show,
    face: o,
    title: show ? o.author || '節目' : o.album,
    by: show ? '' : o.albumArtist || (list.every((x) => x.author === o.author) ? o.author : '') || '',
    unit: show ? '集' : '首',
    feed: show ? key.slice(5) : ''
  };
}
// 從歌單開始放的：上一首、下一首照歌單的順序。改放別的地方的歌，這個順序就不算了
let line = [];
/** 上一首、下一首。節目往下接時跳過聽完的 */
export function nextOf(o, step = 1) {
  const l = line.includes(o.id) ? line.map((id) => store.peek(id)).filter((x) => x && !x.deletedAt) : groupOf(keyOf(o)),
    at = l.findIndex((x) => x.id === o.id);
  for (let i = at + step; at >= 0 && l[i]; i += step) if (!o.show || step < 0 || seen(l[i]) < 1) return l[i];
  return null;
}
/** among：這一首在哪一串裡（一串編號，照順序），歌單用；專輯、節目不用給 */
export async function playIt(o, { fresh = false, among = [] } = {}) {
  const src = o.blobId ? await blobs.url(o.blobId) : o.url;
  if (!src) return false;
  line = among;
  const d = await openVoice(o, src, { fresh }),
    card = await cardOf(o);
  if (nowId.peek() !== o.id) return false; // 等封面的時候被關掉、刪掉或換成別首了：不要對著空的播放器按播放
  tellSystem(d, card);
  d.play();
  return true;
}
/** 鎖定畫面、耳機上看到的資料和按得到的鍵 */
export async function cardOf(o) {
  return {
    title: o.title,
    artist: o.author || '芝芝',
    album: o.album || '',
    cover: o.cover ? await blobs.url(o.cover) : o.coverUrl,
    next: nextOf(o) && (() => skip(1)),
    prev: nextOf(o, -1) && (() => skip(-1))
  };
}
/** 換到同一組的下一個。正看著這一首的頁面會跟著換過去 */
export async function skip(step = 1) {
  const o = store.peek(nowId.peek()),
    n = o && nextOf(o, step);
  if (!n) return false;
  const here = route.peek().id === 'media' && route.peek().path[0] === o.id;
  if (!(await playIt(n, { fresh: !n.show, among: line }))) return false;
  if (here) go('#/media/' + n.id, { replace: true });
  return true;
}
