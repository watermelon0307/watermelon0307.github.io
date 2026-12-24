// 芝芝、自動化、收件箱用的工具。重的東西用到才載入。
import { store } from '../../core/store.mjs';
import { place } from '../../ai/context.mjs';
import { foldText } from '../../core/find.mjs';
import { mediaArg, mediaName, latestOf } from './which.mjs';

const all = () => store.all('media', { archived: false }).filter((o) => ['audio', 'video'].includes(o.mediaType) || o.site);
/** 說的是哪一支：編號、標題、畫面上正在看的，都沒有就用最近加入的 */
export function pickMedia(name, { fallback = true } = {}) {
  const s = String(name || '').trim(),
    l = all(),
    now = () => (place.peek()?.ids || []).map((id) => store.peek(id)).find((o) => o?.kind === 'media');
  if (s) {
    const id = store.peek(s);
    if (id?.kind === 'media') return id;
    const low = foldText(s),
      hit = l
        .filter((o) => foldText(o.title).includes(low) || low.includes(foldText(o.title)))
        .sort((a, b) => Math.abs(a.title.length - s.length) - Math.abs(b.title.length - s.length))[0];
    if (hit) return hit;
    if (/^(?:這支|這個)?(?:影片|錄音|音檔)$/.test(s)) return latestOf(s);
    if (!/^(?:這|目前|現在|剛剛|影片|錄音|這支|這段)/.test(s)) throw new Error(`影音庫裡找不到「${s}」。說完整一點的名稱，或先把它加進來。`);
  }
  const o = now() || (fallback && l.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]);
  if (!o) throw new Error('影音庫還沒有東西。先加一支影片或錄音。');
  return o;
}
/** 沒有檔案可以做：不用先問「要做嗎」，直接說原因 */
export const noMedia = (a) => {
  try {
    return !pickMedia(a.media);
  } catch {
    return true;
  }
};
const WHICH = { type: 'string', description: '哪一支影音：標題或編號。不填就是畫面上正在看的，或最近加入的那一支' },
  clock = (s) => {
    s = Math.floor(s);
    const h = Math.floor(s / 3600),
      m = Math.floor((s % 3600) / 60),
      x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };
const URLS = /https?:\/\/[^\s"'<>，。]+/,
  VIDEO =
    /(?:youtu\.?be|vimeo\.com|bilibili\.com|ted\.com\/talks|soundcloud\.com|open\.spotify\.com\/(?:episode|show)|podcasts\.apple\.com|\.(?:mp4|webm|mov|m4v|mp3|m4a|wav)(?:[?#]|$))/i,
  NOUN = '(?:影片|影音|錄音|音檔|播客|podcast|課程|演講|這支|這段|這一段)';
// 哪一個在聽懂句子的時候就認出來，要不要做的那張卡片才寫得出檔名
const ask = (re, score) => (text, ctx) => (re.test(text) ? { args: mediaArg(text, ctx), score } : null),
  TO_TEXT = '(?:轉|變|打|寫|做|弄|整理|產生|生)(?:成|出|為)?(?:一份)?\\s*(?:逐字稿|文字稿|文字檔|文字)|聽打|聽寫';
const undo = (id, before) => () => store.update(id, before, { undo: false }),
  done = (o, message, data, tab, before) => ({
    message,
    data,
    ids: [o.id],
    open: `#/media/${o.id}${tab ? '?tab=' + tab : ''}`,
    ...(before && { undo: undo(o.id, before) })
  });

export const TOOLS = [
  {
    name: 'import_media',
    title: '加入影音',
    desc: '把影片或聲音加進影音庫。url 可以是 YouTube、Vimeo、Bilibili、SoundCloud、Spotify、TED 的網址（用官方播放器看，不會下載），影音檔的網址，或播客訂閱（RSS）。fileId 是已經存在這裡的檔案編號（blob_…）。',
    icon: 'video',
    perm: 'create',
    params: {
      type: 'object',
      properties: {
        url: { type: 'string', description: '網址' },
        fileId: { type: 'string', description: '已經存好的檔案編號' },
        title: { type: 'string', description: '標題，不填會自己找' }
      }
    },
    brief: (a) => `加入影音：${a.title || a.url || '檔案'}`,
    match(text) {
      const u = URLS.exec(text)?.[0];
      return u && VIDEO.test(u) && /加入|匯入|收進|存進|放進|收藏|想看|影音庫|解析/.test(text) ? { args: { url: u }, score: 0.86 } : null;
    },
    inbox: {
      label: '影音',
      icon: 'video',
      verb: '收進影音庫',
      match(item, text) {
        const u = item.url || URLS.exec(text || '')?.[0];
        if (u && VIDEO.test(u)) return { score: 0.9, args: { url: u }, why: '這是影片或聲音的網址' };
        const f = (item.files || []).find((x) => /^(video|audio)\//.test(x.mime || x.type || ''));
        return f ? { score: 0.86, args: { fileId: f.id || f.blobId, title: f.name }, why: '這是影音檔' } : null;
      }
    },
    async run({ url, fileId, title }) {
      const D = await import('./data.mjs');
      if (fileId) {
        const { blobs } = await import('../../core/blobs.mjs'),
          b = await blobs.get(fileId);
        if (!b) throw new Error('找不到這個檔案，可能已經刪掉了。');
        const r = await D.addFile(new File([b.blob], title || b.name, { type: b.mime }), { title });
        return done(store.peek(r.id), `加進影音庫了${r.why ? '。' + r.why : ''}`);
      }
      if (!url) throw new Error('要給一個網址或檔案。');
      const { look } = await import('./links.mjs'),
        i = await look(url);
      if (i.type === 'feed') {
        const e = i.episodes[0],
          r = D.addLink({ type: 'audio', url: e.url, title: e.title, author: i.title, cover: e.cover, note: e.note, publishedAt: e.at, show: i.url });
        return done(store.peek(r.id), `這是播客「${i.title}」，加了最新一集「${e.title}」`, {
          episodes: i.episodes.slice(0, 20).map((x) => ({ title: x.title, url: x.url, at: x.at }))
        });
      }
      const r = D.addLink({ ...i, title: title || i.title }),
        o = store.peek(r.id);
      return done(o, r.same ? `「${o.title}」本來就在影音庫裡` : `「${o.title}」加進影音庫了`, { id: o.id, title: o.title, site: o.site });
    }
  },
  {
    name: 'transcribe_media',
    dry: noMedia,
    title: '影音轉文字',
    desc: '把影片或錄音的聲音變成附時間的逐字稿。會把聲音送到使用者自己設定的語音模型。很長的會在背後繼續做。',
    icon: 'audio-lines',
    perm: 'external',
    params: {
      type: 'object',
      properties: { media: WHICH, lang: { type: 'string', enum: ['', 'zh', 'en', 'ja', 'ko', 'yue'], description: '說的是什麼語言，不填自動判斷' } }
    },
    brief: (a) => `轉成文字：${mediaName(a.media)}`,
    async preview(a) {
      const o = pickMedia(a.media),
        { plan } = await import('./jobs.mjs');
      return `「${o.title}」：${(await plan(o)).text}${o.transcript?.length ? '。現在的逐字稿會換掉' : ''}`;
    },
    match: ask(new RegExp(`${NOUN}[^文字]{0,14}(?:${TO_TEXT})|(?:${TO_TEXT}).{0,4}${NOUN}|幫${NOUN}.{0,6}逐字稿|^(?:請|麻煩|我|想要?|需要|要|給我|幫我|產生|做)+.{0,8}${NOUN}的?(?:逐字稿|文字稿|文字檔)$`), 0.93),
    async run(a) {
      const o = pickMedia(a.media),
        J = await import('./jobs.mjs'),
        p = await J.plan({ ...o, job: null }),
        before = { transcript: o.transcript || [], transcriptFrom: o.transcriptFrom || null, job: null },
        work = J.transcribe(o.id, { ear: p.ear, lang: a.lang, fresh: true });
      if (p.seconds > 900) {
        work.catch(() => {});
        return done(o, `開始轉了：${p.text}。好了會放在逐字稿裡`, null, 'text');
      }
      const l = await work;
      return done(
        o,
        `「${o.title}」轉好了，${l?.length || 0} 句`,
        {
          lines: (l || [])
            .slice(0, 400)
            .map((x) => `[${clock(x.t)}] ${x.text}`)
            .join('\n')
        },
        'text',
        before
      );
    }
  },
  {
    name: 'summarize_media',
    dry: noMedia,
    title: '整理影音重點',
    desc: '讀影片或錄音的逐字稿，寫出摘要和附時間的重點。要先有逐字稿。',
    icon: 'sparkles',
    perm: 'update',
    params: { type: 'object', properties: { media: WHICH } },
    brief: (a) => `整理重點：${mediaName(a.media)}`,
    async preview(a) {
      const o = pickMedia(a.media);
      return `會替「${o.title}」寫一份摘要和重點${o.digest ? '，換掉現在的' : ''}。`;
    },
    match: ask(new RegExp(`(?:摘要|總結|整理重點|重點整理|在講什麼|懶人包).{0,12}${NOUN}|${NOUN}.{0,12}(?:摘要|總結|重點|在講什麼)`), 0.84),
    async run(a, ctx) {
      const o = pickMedia(a.media),
        T = await import('./think.mjs'),
        d = await T.digest(o, { signal: ctx?.signal });
      store.update(o.id, { digest: T.stamp(d) }, { label: '整理重點' });
      return done(
        o,
        `「${o.title}」：${d.summary}`,
        { summary: d.summary, points: d.points.map((p) => ({ at: clock(p.t), text: p.text })), by: d.by },
        'digest',
        { digest: o.digest || null }
      );
    }
  },
  {
    name: 'make_chapters',
    dry: noMedia,
    title: '影音分章',
    desc: '照逐字稿的內容把影片或錄音分成章節，附時間。',
    icon: 'list-video',
    perm: 'update',
    params: { type: 'object', properties: { media: WHICH } },
    brief: (a) => `分章：${mediaName(a.media)}`,
    async preview(a) {
      const o = pickMedia(a.media);
      return `會替「${o.title}」分章節${o.chapters?.length ? `，換掉現在的 ${o.chapters.length} 章` : ''}。`;
    },
    match: ask(new RegExp(`${NOUN}.{0,10}(?:分章|切章節|章節|分段)|(?:分章|切章節|做章節|分段).{0,10}${NOUN}`), 0.86),
    async run(a, ctx) {
      const o = pickMedia(a.media),
        T = await import('./think.mjs'),
        r = await T.chapters(o, { signal: ctx?.signal });
      store.update(o.id, { chapters: r.chapters, chaptersBy: r.by }, { label: '自動分章' });
      return done(
        o,
        `「${o.title}」分成 ${r.chapters.length} 章`,
        r.chapters.map((c) => ({ at: clock(c.t), title: c.title })),
        'chapters',
        { chapters: o.chapters || [], chaptersBy: o.chaptersBy || null }
      );
    }
  },
  {
    name: 'find_in_media',
    title: '在影音裡找',
    desc: '在所有影片、錄音的逐字稿、章節、筆記、畫面文字裡找一句話或一個詞，回傳在哪一支的第幾分幾秒。給 question 會改成回答問題並附時間。',
    icon: 'search',
    perm: 'read',
    params: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '要找的字' },
        question: { type: 'string', description: '想問那支影音的問題' },
        media: { ...WHICH, description: '只在這一支裡找；不填就全部都找' }
      }
    },
    brief: (a) => `在影音裡找「${a.query || a.question}」`,
    match(text) {
      const m =
        new RegExp(`${NOUN}.{0,6}(?:哪裡|哪一段|什麼時候|幾分).{0,6}(?:提到|講到|說到|出現)(.{1,30})`).exec(text) ||
        new RegExp(`(?:找|搜尋).{0,10}${NOUN}.{0,8}(?:提到|講到|說到|裡的?)(.{1,30})`).exec(text);
      return m ? { args: { query: m[1].replace(/[「」『』?？。]|的(?:地方|片段|部分)$/g, '').trim() }, score: 0.85 } : null;
    },
    async run(a, ctx) {
      const L = await import('./logic.mjs');
      if (a.question) {
        const o = pickMedia(a.media),
          T = await import('./think.mjs'),
          r = await T.ask(o, a.question, { signal: ctx?.signal }),
          refs = r.refs.map((x) => `[${clock(x.t)}] ${x.text || ''}`).join('\n');
        return done(o, r.text || `「${o.title}」裡相關的段落：\n${refs}`, { answer: r.text, refs, by: r.by }, 'text');
      }
      if (!a.query) throw new Error('要找什麼字？');
      const list = a.media ? [pickMedia(a.media)] : all(),
        hits = list.flatMap((o) => L.findIn(o, a.query, { limit: 20 }).map((h) => ({ o, ...h }))).slice(0, 40);
      return hits.length
        ? {
            message: `找到 ${hits.length} 處，第一處在「${hits[0].o.title}」的 ${clock(hits[0].t)}`,
            data: hits.map((h) => ({
              media: h.o.title,
              at: clock(h.t),
              where: h.where,
              text: h.text,
              link: `#/media/${h.o.id}?t=${Math.floor(h.t)}`
            })),
            ids: [...new Set(hits.map((h) => h.o.id))],
            open: `#/media/${hits[0].o.id}?t=${Math.floor(hits[0].t)}`
          }
        : { message: `影音裡沒有找到「${a.query}」。要先有逐字稿才找得到裡面講的話。`, data: [] };
    }
  },
  {
    name: 'grab_frame',
    dry: noMedia,
    title: '截下影片的一格',
    desc: '把影片某個時間的畫面截下來，放進那支影片的筆記。只有自己的影片檔能截，網站上的不行。',
    icon: 'camera',
    perm: 'create',
    params: {
      type: 'object',
      required: ['at'],
      properties: {
        media: WHICH,
        at: { type: 'string', description: '時間，寫 12:30 或 1:02:03，也可以寫秒數' },
        note: { type: 'string', description: '附上的說明' }
      }
    },
    brief: (a) => `截下 ${a.at} 的畫面`,
    match(text, ctx) {
      const m = /(\d+(?::\d{1,2}){1,2}|\d+\s*分(?:\s*\d+\s*秒)?|\d+\s*秒)/.exec(text);
      if (!m && /影片.{0,6}(?:截圖|(?:截|擷取|抓)(?:下|出)?一?張?(?:圖|畫面))|(?:截|擷取|抓)(?:下|出)?一?張?.{0,4}影片.{0,4}(?:圖|畫面)$/.test(text) && !/每|張圖片|怎麼/.test(text)) return { args: mediaArg(text, ctx, { type: 'video' }), score: 0.84, ask: [{ field: 'at', type: 'text', text: '要截幾分幾秒的畫面？例如「1:20」' }] };
      if (!m || !/截圖|截下|擷取|抓.{0,4}畫面|存.{0,4}畫面|畫面.{0,4}(?:存|截|抓|留)/.test(text)) return null;
      const z = /(\d+)\s*分(?:\s*(\d+)\s*秒)?/.exec(m[1]);
      return {
        args: { at: z ? `${z[1]}:${String(z[2] || 0).padStart(2, '0')}` : m[1].replace(/\s*秒/, ''), ...mediaArg(text, ctx, { type: 'video' }) },
        score: 0.84
      };
    },
    async run(a) {
      const o = pickMedia(a.media),
        t = String(a.at)
          .split(':')
          .map(Number)
          .reduce((x, y) => x * 60 + y, 0);
      if (!Number.isFinite(t)) throw new Error('看不懂這個時間，寫成 12:30 這種樣子。');
      if (o.mediaType === 'audio') throw new Error('這是聲音檔，沒有畫面可以截。');
      if (o.duration && t > o.duration) throw new Error(`這支影片只有 ${clock(o.duration)}。`);
      const D = await import('./data.mjs'),
        V = await import('./engine/video.mjs'),
        { blobs } = await import('../../core/blobs.mjs'),
        f = await D.fileOf(o);
      let image = null;
      await V.snaps(
        f,
        [t],
        async (c) => {
          image = await blobs.put(await V.toBlob(c, 'image/jpeg', 0.9), { name: `${o.title} ${clock(t).replace(/:/g, '-')}.jpg` });
        },
        { width: 1920 }
      );
      D.addMark(o.id, { t, text: a.note || '', image });
      return {
        message: `截下「${o.title}」${clock(t)} 的畫面，放在筆記裡`,
        data: { imageId: image, at: clock(t) },
        ids: [o.id],
        open: `#/media/${o.id}?t=${Math.floor(t)}&tab=notes`
      };
    }
  }
];

/** 搜尋列：影片裡講過的話，點了直接跳到那一秒 */
export async function findSaid(q) {
  if (q.trim().length < 2) return [];
  const list = all().filter((o) => o.transcript?.length || o.screen?.length);
  if (!list.length) return [];
  const [{ findIn }, { go }] = await Promise.all([import('./logic.mjs'), import('../../core/router.mjs')]);
  return list
    .flatMap((o) =>
      findIn(o, q, { limit: 3 })
        .filter((h) => ['逐字稿', '譯文', '畫面'].includes(h.where))
        .map((h) => ({
          id: `media-${o.id}-${h.t}`,
          icon: 'video',
          title: h.text.replace(/\n/g, ' ').slice(0, 80),
          sub: `${o.title}　${clock(h.t)}`,
          run: () => go(`#/media/${o.id}?t=${Math.floor(h.t)}&tab=text`)
        }))
    )
    .slice(0, 5);
}
