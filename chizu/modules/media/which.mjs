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

/** → 編號。說了名稱但沒有這一個，就把名稱原樣交回去，讓工具照實說找不到，不要偷偷換成別的 */
export function mediaIn(text, { type = typeSaid(text), last = [] } = {}) {
  const list = store.all('media', { archived: false }).filter(isMedia),
    t = foldText(text),
    named = list.filter((o) => titleOf(o).length > 1 && t.includes(foldText(titleOf(o)))).sort((a, b) => titleOf(b).length - titleOf(a).length)[0];
  if (named) return named.id;
  const quoted = QUOTED.exec(text)?.[1];
  if (quoted) return quoted;
  const near = [openMedia(), ...last.map((id) => store.peek(id))].find((o) => isMedia(o) && isType(o, type));
  return (near || list.filter((o) => isType(o, type)).sort((a, b) => String(since(b)).localeCompare(String(since(a))))[0])?.id || '';
}
/** match 用：{ media } 或空的 */
export const mediaArg = (text, ctx, more) => {
  const media = mediaIn(text, { last: ctx?.last || [], ...more });
  return media ? { media } : {};
};
/** 編號或標題 → 給人看的名稱 */
export const mediaName = (ref, none = '這支影音') => titleOf(store.peek(ref)) || ref || none;
