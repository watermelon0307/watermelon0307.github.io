// 芝芝與自動化用的字幕工具。
import { store } from '../../core/store.mjs';
import { noMedia, pickMedia } from '../media/tools.mjs';
import { mediaArg, mediaName, openMedia } from '../media/which.mjs';
const WHICH = { type: 'string', description: '哪一支影音：標題或編號。不填就是正在看的，或最近加入的那一支' },
  LANG = {
    中文: 'zh-Hant',
    繁體中文: 'zh-Hant',
    繁中: 'zh-Hant',
    簡體中文: 'zh-Hans',
    英文: 'en',
    日文: 'ja',
    韓文: 'ko',
    法文: 'fr',
    德文: 'de',
    西班牙文: 'es',
    泰文: 'th',
    越南文: 'vi',
    印尼文: 'id'
  },
  // 「字幕」是要翻的東西，不是要翻的那兩個字
  TRANSLATE = /字幕.{0,10}(?:翻譯?|譯|換|轉|變)(?:成|為|到)|(?:翻譯?|譯).{0,14}字幕|雙語字幕|字幕.{0,6}雙語/;
/** 有字幕就用，沒有就從逐字稿做一份 */
async function trackFor(o) {
  const M = await import('./model.mjs');
  let t = M.trackOf(o);
  if (!t) {
    if (!o.transcript?.length) throw new Error(`「${o.title}」還沒有逐字稿。先把聲音轉成文字，或匯入字幕檔。`);
    M.fromTranscript(o);
    t = M.trackOf(store.peek(o.id));
    return { t, M, made: true };
  }
  return { t, M, made: false };
}
export const TOOLS = [
  {
    name: 'create_subtitles',
    dry: noMedia,
    title: '做字幕',
    desc: '從逐字稿做一份影片字幕：長句切短、時間對好，可以在字幕組裡改。會回傳 SRT 內容。要先有逐字稿。',
    icon: 'subtitles',
    perm: 'create',
    params: { type: 'object', properties: { media: WHICH } },
    brief: (a) => `做字幕：${mediaName(a.media, '這支影片')}`,
    match: (t, ctx) =>
      /(?:做|產生|生成|加上?|上|配上?)\s*(?:一份)?字幕/.test(t) && !/翻|譯|雙語/.test(t)
        ? { args: mediaArg(t, ctx), score: 0.84 }
        : null,
    async run(a) {
      const o = pickMedia(a.media);
      if (!o.transcript?.length) throw new Error(`「${o.title}」還沒有逐字稿。先把聲音轉成文字，或匯入字幕檔。`);
      const [M, { fixAll }, { toSRT }] = await Promise.all([import('./model.mjs'), import('./check.mjs'), import('./formats.mjs')]),
        id = M.fromTranscript(o),
        t = M.trackOf(store.peek(o.id), id),
        { items } = fixAll(t.items);
      M.setItems(o.id, id, items, '整理字幕', { undo: false });
      return {
        message: `「${o.title}」的字幕做好了，${items.length} 句`,
        data: { count: items.length, srt: toSRT(items).slice(0, 12000) },
        ids: [o.id],
        open: `#/subtitles/${o.id}?track=${id}`,
        undo: () => M.dropTrack(o.id, id)
      };
    }
  },
  {
    name: 'translate_subtitles',
    dry: noMedia,
    title: '翻譯字幕',
    desc: '把影片字幕翻成另一種語言，時間不變，做成雙語。沒有字幕會先從逐字稿做一份。',
    icon: 'languages',
    perm: 'update',
    params: {
      type: 'object',
      properties: {
        media: WHICH,
        to: { type: 'string', enum: ['zh-Hant', 'zh-Hans', 'en', 'ja', 'ko', 'fr', 'de', 'es', 'th', 'vi', 'id'], description: '翻成什麼語言' }
      }
    },
    brief: (a) => `翻譯字幕：${mediaName(a.media, '這支影片')}`,
    async preview(a) {
      const o = pickMedia(a.media),
        n = o.subtitles?.[0]?.items.length || o.transcript?.length || 0;
      return `會翻譯「${o.title}」的 ${n} 句字幕，時間不變。`;
    },
    match(t, ctx) {
      if (!TRANSLATE.test(t) || /^翻譯.{0,8}[：:]|[「『]字幕[」』]|字幕(?:這|兩)個?字|即時.{0,4}字幕|怎麼/.test(t)) return null;
      if (/^(?:請|幫我)?(?:打開|開啟|開|顯示)(?:一下)?雙語字幕$/.test(t.trim()) && !openMedia()) return null; // 沒有打開影片時，說的是即時字幕
      const to = Object.keys(LANG).find((k) => t.includes(k) || t.includes(k.replace(/文$/, '語')));
      return { args: { ...mediaArg(t, ctx), ...(to && { to: LANG[to] }) }, score: 0.99 };
    },
    async run(a, ctx) {
      const o = pickMedia(a.media),
        { t, M } = await trackFor(o),
        { settings } = await import('../../core/settings.mjs'),
        before = t.items,
        r = await M.translateTrack(store.peek(o.id), t, { to: a.to || settings.peek('translate.to', 'zh-Hant'), signal: ctx?.signal }),
        now = M.trackOf(store.peek(o.id), t.id),
        { toSRT } = await import('./formats.mjs');
      return {
        message: `「${o.title}」的字幕翻好 ${r.done} 句`,
        data: { done: r.done, total: r.total, srt: toSRT(now.items, { show: 'both' }).slice(0, 12000) },
        ids: [o.id],
        open: `#/subtitles/${o.id}?track=${t.id}`,
        undo: () => M.setItems(o.id, t.id, before, '復原翻譯')
      };
    }
  }
];
