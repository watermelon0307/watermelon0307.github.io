// 一句話裡說的是哪一個影音檔：有說標題照標題；沒說就是打開的那一個，再來是剛做好的、最近加進來的。
// 說「錄音」不會挑到影片。每支工具都用這一份，確認卡上才寫得出真正的檔名。
import { store } from '../../core/store.mjs';
import { route } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { foldText } from '../../core/find.mjs';
import { place } from '../../ai/context.mjs';

const QUOTED = /[「『"]([^」』"]{2,60})[」』"]/;
const isMedia = (o) => o?.kind === 'media' && !o.deletedAt && (['audio', 'video'].includes(o.mediaType) || !!o.site),
  isType = (o, type) => !type || (type === 'audio') === (o.mediaType === 'audio'),
  since = (o) => o.recordedAt || o.createdAt;

/** 正在看、正在聽的那一個 */
export const openMedia = () =>
  [...(place.peek()?.ids || []), ...(route.peek().path || [])].map((id) => store.peek(id)).find(isMedia) || null;

/** 說的是影片還是聲音；聽不出來是空的 */
export const typeSaid = (text) =>
  /影片|視頻|\bmp4\b|\bmov\b/i.test(text) ? 'video' : /錄音|音檔|聲音檔|播客|podcast|歌/i.test(text) ? 'audio' : '';

const all = () => store.all('media', { archived: false }).filter(isMedia);
/** 句子裡寫了哪一個的名稱；好幾個都對得上就挑名稱最長的 */
export const namedMedia = (text) => {
  const t = foldText(text);
  return all().filter((o) => titleOf(o).length > 1 && t.includes(foldText(titleOf(o)))).sort((a, b) => titleOf(b).length - titleOf(a).length)[0] || null;
};

/** → 編號。說了名稱但沒有這一個，就把名稱原樣交回去，讓工具照實說找不到，不要偷偷換成別的 */
export function mediaIn(text, { type = typeSaid(text), last = [] } = {}) {
  const list = all(),
    named = namedMedia(text);
  if (named) return named.id;
  const quoted = QUOTED.exec(text)?.[1];
  if (quoted) return quoted;
  const near = [openMedia(), ...last.map((id) => store.peek(id))].find((o) => isMedia(o) && isType(o, type));
  return (near || list.filter((o) => isType(o, type)).sort((a, b) => String(since(b)).localeCompare(String(since(a))))[0])?.id || '';
}
/** 只說「影片」「錄音」：最近的那一種。一個都沒有就照實說，不拿另一種來頂替 */
export function latestOf(word) {
  const type = typeSaid(word),
    id = mediaIn('', { type });
  if (!id) throw new Error({ video: '影音庫還沒有影片。先加一支進來。', audio: '還沒有錄音或音檔。先錄一段，或加一個進來。' }[type] || '影音庫還沒有東西。先加一支影片或錄音。');
  return store.peek(id);
}
/** match 用：{ media } 或空的 */
export const mediaArg = (text, ctx, more) => {
  const type = more?.type ?? typeSaid(text),
    media = mediaIn(text, { last: ctx?.last || [], type }) || { video: '影片', audio: '錄音' }[type];
  return media ? { media } : {};
};
/** 編號或標題 → 給人看的名稱 */
export const mediaName = (ref, none = '這支影音') => titleOf(store.peek(ref)) || ref || none;
