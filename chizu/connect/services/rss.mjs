// RSS：把常看的網站、部落格、播客、YouTube 頻道收在一起，流程每天去看有沒有新的。
import { defineService } from '../registry.mjs';
import { readFeed, feedText, FEED_VIA, feedsIn } from '../feed.mjs';
import { relayUrl } from '../relay.mjs';
import { fail } from '../errors.mjs';

const via = (c) => ({ via: c.via === 'auto' ? undefined : c.via, template: c.template });
const urlsOf = (v) => [...new Set(String(v || '').split(/[\s,，]+/).map((s) => s.trim()).filter(Boolean).map((s) => (/^[a-z][\w+.-]*:/i.test(s) ? s : 'https://' + s)))];
// 一次最多同時問四個網站；有一個讀不到，不影響其他的
async function readAll(conn, urls, o) {
  const out = [], todo = [...urls.entries()];
  await Promise.all(Array.from({ length: Math.min(4, urls.length) }, async () => { for (let next; (next = todo.shift());) { const [i, url] = next; try { out[i] = { url, feed: await readFeed(url, { ...via(conn.config), ...o }) }; } catch (error) { if (o.signal?.aborted) throw error; out[i] = { url, error }; } } }));
  return out;
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
async function read(conn, p, o) {
  const urls = p.url ? urlsOf(p.url) : urlsOf(conn.config.urls), limit = +p.limit || 20, word = String(p.query || '').trim().toLowerCase();
  const got = await readAll(conn, urls, { limit: 0, days: +p.days || 0, signal: o.signal }), bad = got.filter((g) => g.error);
  if (bad.length === got.length && bad.length) throw bad[0].error;
  bad.forEach((b) => o.log?.(`${hostOf(b.url)} 這次讀不到：${b.error.message}`, 'warn'));
  const items = got.flatMap((g) => (g.feed ? g.feed.items.map((i) => ({ ...i, from: g.feed.title || hostOf(g.url), text: i.summary })) : [])).filter((i) => !word || `${i.title} ${i.summary}`.toLowerCase().includes(word)).sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, limit);
  return { items, count: items.length, text: feedText(items) };
}
export default defineService({
  id: 'rss', name: 'RSS 訂閱', logo: 'rss', icon: 'rss', group: 'life', desc: '部落格、新聞、播客、YouTube 頻道的新內容', keywords: 'atom feed 部落格 新聞 播客 podcast youtube 訂閱',
  how: 'direct', cors: 'needs-setup', reach: 'direct', can: ['feed'], importer: 'opml',
  why: '有些網站開放網頁讀它的訂閱，貼上就能用；沒開放的很多，芝芝會告訴你是哪一個，再換一種讀法就好。',
  auth: {
    type: 'none',
    fields: [
      { id: 'urls', label: '訂閱網址', type: 'longtext', required: true, placeholder: 'https://example.com/feed.xml', hint: '一行一個。只知道網站首頁也可以貼，芝芝會去找它的訂閱', file: { label: '從 OPML 檔帶入', accept: '.opml,.xml', read: async (f) => { const l = feedsIn(await f.text()); if (!l.length) throw fail('format', '這個檔案裡沒有訂閱', { steps: ['從原本的閱讀器匯出 OPML 檔再試'] }); return l.map((x) => x.url).join('\n'); } } },
      { id: 'via', label: '怎麼讀', type: 'select', default: 'auto', options: () => [{ v: 'auto', label: '自動', hint: '先直接讀，不行就走你的轉接' }, ...FEED_VIA.filter((v) => v.v !== 'direct' && (v.v !== 'relay' || relayUrl()))] },
      { id: 'template', label: '轉換網址', type: 'text', required: true, when: (c) => c.via === 'custom', placeholder: 'https://你的服務/?url={url}', hint: '{url} 會換成訂閱的網址' }
    ],
    help: [
      { text: '到網站找「RSS」或「訂閱」的連結，複製網址貼到下面。很多部落格是網址後面加 /feed。' },
      { text: 'YouTube 頻道：貼 https://www.youtube.com/feeds/videos.xml?channel_id= 加上頻道編號。' }
    ]
  },
  tidy: (c) => ({ urls: urlsOf(c.urls).join('\n'), via: c.via || 'auto', ...(c.via === 'custom' ? { template: c.template } : {}) }),
  hostsOf: () => [],
  other: [{ title: '自己的轉接', text: '內容只經過你自己的帳號，最穩', open: 'relay' }, { title: '換一種讀法', text: '在上面的「怎麼讀」選 rss2json，馬上能用，但那個服務會看到你訂閱的網址' }],
  async test(conn) {
    const urls = urlsOf(conn.config.urls), got = await readAll(conn, urls, { limit: 0 });
    for (const g of got) if (g.error?.found?.length) { try { g.feed = await readFeed(g.error.found[0], { ...via(conn.config), limit: 0 }); g.url = g.error.found[0]; g.error = null; } catch (e) { g.error = e; } }   // 貼的是網站首頁：換成找到的訂閱
    const ok = got.filter((g) => g.feed), bad = got.filter((g) => g.error); if (!ok.length) throw bad[0].error;
    conn.set({ urls: got.map((g) => g.url).join('\n') });
    const names = ok.map((g) => g.feed.title || hostOf(g.url)), newest = ok.flatMap((g) => g.feed.items)[0];
    return { name: names.length === 1 ? names[0] : undefined, who: names.length > 1 ? `${names.length} 個訂閱` : hostOf(ok[0].url), note: newest ? `最新：${newest.title.slice(0, 30)}` : '目前沒有文章', warn: bad.length ? `${bad.map((b) => hostOf(b.url)).join('、')} 讀不到：${bad[0].error.message}` : '' };
  },
  actions: [{ id: 'read_items', name: '讀取這組訂閱', desc: '把這個連線裡的訂閱一次讀完，照時間排好', icon: 'newspaper', level: 'read', fields: [{ id: 'limit', label: '最多幾篇', type: 'number', default: 20 }, { id: 'days', label: '最近幾天', type: 'number', default: 1, hint: '0 是不限' }, { id: 'query', label: '只要包含這些字', type: 'text', vars: true, advanced: true }], outputs: [{ id: 'items', name: '文章', type: 'list', sample: [{ id: 'a1', title: '打光的三個小習慣', link: 'https://example.com/light', summary: '先決定主光從哪裡來…', from: '攝影日記', at: '2026-05-01T08:00:00.000Z' }] }, { id: 'text', name: '整理成文字', type: 'text', sample: '- [打光的三個小習慣](https://example.com/light)' }, { id: 'count', name: '數量', type: 'number', sample: 1 }], run: read }]
});
