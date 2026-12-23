// 外部連結：只用網站官方的嵌入播放器和公開的標題、縮圖（oEmbed）。不下載、不解析、不繞過任何限制。
// 播客是公開的訂閱（RSS），每一集的音檔網址本來就是給播放器用的。
import { embedOf } from '../../editor/blocks/sites.mjs';
import { oops } from './engine/bytes.mjs';

const enc = encodeURIComponent,
  MEDIA = /\.(mp4|m4v|mov|webm|ogv|mp3|m4a|aac|wav|ogg|oga|opus|flac)(?:[?#]|$)/i,
  SOUND = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)(?:[?#]|$)/i;
const OEMBED = {
  youtube: (u) => `https://www.youtube.com/oembed?format=json&url=${enc(u)}`,
  vimeo: (u) => `https://vimeo.com/api/oembed.json?width=960&url=${enc(u)}`,
  soundcloud: (u) => `https://soundcloud.com/oembed?format=json&url=${enc(u)}`,
  spotify: (u) => `https://open.spotify.com/oembed?url=${enc(u)}`,
  tiktok: (u) => `https://www.tiktok.com/oembed?url=${enc(u)}`,
  ted: (u) => `https://www.ted.com/services/v1/oembed.json?url=${enc(u)}`,
  loom: (u) => `https://www.loom.com/v1/oembed?url=${enc(u)}`
};
const youtubeId = (src) => /embed\/([\w-]{6,})/.exec(src || '')?.[1] || '';
export const madeOf = (o) => (o?.site ? embedOf(o.url) : null);
export function cleanUrl(text) {
  const s = String(text || '').trim(),
    m = /https?:\/\/[^\s"'<>]+/.exec(s) || /^(?:www\.)?[\w-]+(?:\.[\w-]+)+\/\S*/.exec(s);
  if (!m) return null;
  try {
    return new URL(/^https?:/.test(m[0]) ? m[0] : 'https://' + m[0]).href;
  } catch {
    return null;
  }
}

/** 標題、作者、縮圖。網站不回就用猜的，之後播放器會再告訴我們 */
export async function infoOf(url, made, signal) {
  const base = {
    title: '',
    author: '',
    cover: made.site === 'youtube' && youtubeId(made.src) ? `https://i.ytimg.com/vi/${youtubeId(made.src)}/mqdefault.jpg` : ''
  };
  if (!OEMBED[made.site] || navigator.onLine === false) return base;
  try {
    const { request } = await import('../../connect/index.mjs'),
      r = await request(OEMBED[made.site](url), { timeout: 8, signal });
    return {
      title: String(r.title || ''),
      author: String(r.author_name || ''),
      cover: /^https:/.test(r.thumbnail_url || '') ? base.cover || r.thumbnail_url : base.cover,
      duration: +r.duration || 0
    };
  } catch {
    return base;
  }
}

/**
 * 看看這個網址是什麼 → { type:'video'|'audio', url, site, title, author, cover, duration }
 *   播客訂閱 → { type:'feed', title, episodes:[{ title, url, at, note, cover }] }
 *   都不是會丟錯，說明可以貼什麼
 */
export async function look(text, { signal } = {}) {
  const url = cleanUrl(text);
  if (!url) throw oops('這不是網址。貼上影片、音檔或播客訂閱的網址。', 'input');
  const made = embedOf(url);
  if (made?.video || ['soundcloud', 'spotify', 'applemusic'].includes(made?.site))
    return {
      type: ['soundcloud', 'spotify', 'applemusic'].includes(made.site) ? 'audio' : 'video',
      url,
      site: made.name,
      ...(await infoOf(url, made, signal))
    };
  if (MEDIA.test(url))
    return {
      type: SOUND.test(url) ? 'audio' : 'video',
      url,
      site: '',
      title: decodeURIComponent(
        new URL(url).pathname
          .split('/')
          .pop()
          .replace(/\.[^.]+$/, '')
      ).replace(/[-_]+/g, ' ')
    };
  if (navigator.onLine === false) throw oops('現在沒有網路，看不了這個網址。', 'offline');
  try {
    const { readFeed } = await import('../../connect/index.mjs'),
      f = await readFeed(url, { signal, limit: 100 }),
      list = f.items.filter((x) => x.media);
    if (list.length)
      return {
        type: 'feed',
        url,
        title: f.title || '播客',
        episodes: list.map((x) => ({
          title: x.title || '未命名',
          url: x.media,
          at: x.at || '',
          note: x.summary || '',
          cover: x.image || f.image || '',
          link: x.link || ''
        }))
      };
  } catch (e) {
    if (e.name === 'AbortError') throw e;
  }
  throw oops(
    '這個網站沒有提供可以嵌入的播放器。可以貼 YouTube、Vimeo、Bilibili、SoundCloud、Spotify、TED，或影音檔、播客訂閱（RSS）的網址。',
    'unsupported'
  );
}
