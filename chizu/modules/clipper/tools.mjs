// 芝芝、自動化、收件箱叫得到的剪藏工具。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { has } from '../../core/find.mjs';
import { clips, unread, addClip, refreshClip, findClip, hasText, textOf, minutesOf, setState, addTabset, tabsets, STATE } from './data.mjs';
import { place } from '../../ai/context.mjs';
import { langOf, nameOfLang, readLang } from '../translate/langs.mjs';
import { cleanUrl, hostOf, looksFeed, onlyUrl, ownHash, urlsIn, sameUrl, siteOf } from './url.mjs';

const S = (description, more) => ({ type: 'string', description, ...more }), P = (properties, required = []) => ({ type: 'object', properties, ...(required.length ? { required } : null) });
/** 用標題、網址或 id 找一篇；沒說就是最近剪的那一篇 */
export function findOne(q) { const s = String(q || '').trim(), all = clips(); if (!s) return all[0] || null; const byId = store.peek(s); if (byId?.kind === 'webclip' && !byId.deletedAt) return byId; const url = cleanUrl(s); return (url && all.find((c) => sameUrl(c.url, url))) || all.find((c) => c.title === s) || all.find((c) => has([c.title, c.site], s)) || null; }
const need = (q) => { const c = findOne(q); if (!c) throw new Error(q ? `剪藏裡找不到「${q}」。先把那一頁剪下來。` : '還沒有剪過網頁。'); return c; };
const urlOf = (item, text) => { const u = cleanUrl(item.url) ? { url: cleanUrl(item.url), title: item.title } : onlyUrl(text); return u && !item.files?.length ? { url: u.url, title: u.title && !cleanUrl(u.title) ? u.title : '' } : null; };
/** 像一篇文章的網址：有路徑、不是影片、地圖、購物、社群這些 */
export function looksArticle(url) { const u = new URL(url), h = siteOf(url); if (/^(youtube|youtu|vimeo|tiktok|spotify|netflix|instagram|facebook|threads|x|twitter|line|maps|shopee|momoshop|pchome|amazon|figma|canva|notion|github|discord)\./.test(h) || /^(maps|mail|drive|docs|calendar)\./.test(u.hostname)) return false; return u.pathname.replace(/\/$/, '').length > 6 && !/\.(pdf|zip|docx?|xlsx?|pptx?|mp[34]|png|jpe?g|webp|gif)$/i.test(u.pathname); }

const WANT = /剪藏|剪下|剪起來|剪進|存(?:下|起)?這(?:一)?(?:頁|篇)|clip/i, LATER = /稍後(?:再)?(?:讀|看)|晚點(?:再)?(?:讀|看)|之後(?:再)?(?:讀|看)|read ?later/i;
const LINK = /(?:https?:\/\/|www\.)[^\s，。、；！？）)」』》]+/gi, goLang = (v) => (v ? langOf(v)?.id || readLang(v) || '' : '');
/** 正在看的那一篇剪藏：「這個網頁」說的就是它 */
const onScreen = () => { const id = place.peek()?.ids?.[0], c = id && store.peek(id); return c?.kind === 'webclip' && !c.deletedAt ? c : null; };
const WEB = /(?:這|那)(?:一)?(?:個|篇|則|份)?(?:網頁|網站|網誌|頁面|頁|文章|新聞|剪藏)|網頁|網站|頁面/, ASK_URL = (text) => [{ field: 'url', text, type: 'text' }], stuck = (message, open) => Object.assign(new Error(message), { open });
/** 「翻譯這個網頁 <網址>」「把 <網址> 翻成中文」。網址以外還有一大段話，就是要翻那段話，不歸這裡 */
export function hearTranslate(t) {
  const u = urlsIn(t); if (u.length > 1 || !/翻譯|翻成|翻為|譯成|translate/i.test(t)) return null; const said = /(?:翻譯?|譯)(?:成|為|到)\s*([^\s，。,.!！?？的]{1,8})|(?:in)?to\s+([a-z]+)/i.exec(t.replace(LINK, ' ')), to = said ? goLang(said[1] || said[2]) : '', more = to ? { to } : {};
  if (u.length) { const rest = t.replace(LINK, ' ').replace(said?.[0] || '', ' ').replace(WEB, ' ').replace(/請|幫我|麻煩|可以|把|將|翻譯|translate|this|page|the|整(?:頁|篇|個)|全文|內容|一下|給我(?:看)?|嗎|的/gi, ' '); return /[\p{L}\p{N}]{3,}/u.test(rest) ? null : { args: { page: u[0].url, ...more }, score: 0.995 }; }
  if (!WEB.test(t) || t.length > 24) return null; const c = onScreen(); return c ? { args: { page: c.id, ...more }, score: 0.96 } : { args: more, score: 0.9, ask: [{ field: 'page', text: '哪一頁？貼上網址，或選一篇剪過的。', options: clips().filter(hasText).slice(0, 4).map((x) => ({ label: titleOf(x).slice(0, 24), value: x.id })), type: 'text' }] };
}
/** 「這個網頁有更新時告訴我」「追蹤這個網站」。網址是 RSS、又沒有要通知的，交給研究室的追蹤 */
export function hearWatch(t) {
  const u = urlsIn(t), url = u.length === 1 ? u[0].url : '', tell = /提醒|通知|告訴|叫我|跟我說|讓我知道/.test(t), keep = /追蹤|關注|盯(?:著|住|緊)?/.test(t), change = /有(?:任何)?(?:變動|更新|改變|變化|改|新(?:的|東西|文章|內容))|變了|一?更新(?:就|時|了)|改版/.test(t);
  if (u.length > 1 || /包裹|快遞|物流|訂單|檔案|筆記/.test(t) || !(keep || (tell && change))) return null; if (url) return looksFeed(url) && !tell ? null : { args: { url }, score: 0.92 };
  if (!/網頁|網站|網誌|部落格|(?:這|那)一?頁|頁面/.test(t)) return null; const c = onScreen(); return c?.url ? { args: { url: c.url }, score: 0.92 } : { args: {}, score: 0.9, ask: ASK_URL('哪一個網頁？貼上網址。') };
}
/** 「把分頁存起來」「存下目前開著的分頁」。沒有給網址，就是現在開著的那些 */
export function hearTabs(t) {
  const u = urlsIn(t); if (u.length > 1 && /分頁|存成一組|這些網址/.test(t)) return { args: { text: t }, score: 0.9 }; if (u.length || /工作表|試算表|釘選|關掉|關閉|存好的|存過的|存在哪|開新|打開/.test(t)) return null;
  const name = /(?:叫做?|取名(?:叫|為)?|名稱(?:是|叫))\s*[「『"]?([^」』"]{1,40}?)[」』"]?$/.exec(t)?.[1]; return /分頁.{0,6}(?:存|收|保存|留|記)(?:起來|下來|成|好|一下|著)?|(?:存|收|保存|記)(?:下|好|起)?.{0,10}(?:開著|打開|目前|現在|全部|所有|這些|瀏覽器).{0,6}分頁/.test(t) ? { args: name ? { title: name } : {}, score: 0.93 } : null;
}
/** 「打開網頁 <網址>」「幫我開 <網址>」：除了網址，只剩下打開的意思 */
export function hearOpen(t) {
  // 「打開 example.com」沒有寫 https 也算；「打開 report.pdf」是檔案，不是網站
  const site = /(?:打開|開啟|開|瀏覽|逛|連到|前往|看看|看一下|看)\s*(?:網頁|網站|網址)?\s*((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?)/i.exec(t)?.[1] || '', host = /^[^/]+/.exec(site)?.[0] || '', bare = site && !/\.(?:pdf|docx?|xlsx?|pptx?|md|txt|csv|tsv|png|jpe?g|gif|webp|svg|heic|mp[34]|mov|wav|m4a|zip|rar|json|html?|epub|srt|py|js|mjs|ts|css)$/i.test(host) ? cleanUrl(site) : '';
  const u = onlyUrl(t) || (bare && !urlsIn(t).length ? { url: bare, bare: true } : null); if (!u || (!u.bare && urlsIn(t).length !== 1)) return /^(?:請|幫我|我要|我想)*(?:打開|開啟|開)(?:一個)?(?:網頁|瀏覽器)$/.test(t.trim()) ? { args: {}, score: 0.96 } : null;
  return /^(?:請|幫我|麻煩|我要|我想|可以)*\s*(?:打開|開啟|開|去|瀏覽|逛|連到|前往|看看|看一下|看|open|go\s?to)\s*(?:一下)?\s*(?:這個)?\s*(?:網頁|網站|網址|連結|頁面)?\s*[:：]?\s*\S+\s*(?:(?:這個)?(?:網頁|網站)|吧|好嗎|看看|來看)?$/i.test(t.trim()) ? { args: { url: u.url }, score: 0.97 } : null;
}
/** 「打開 <網址> 的筆記」：要的是從那一頁存下來的東西，不是那個網頁 */
const SAVED = /^(?:打開|開啟|開|看看|看一下|看|找出|找一下|找|有沒有)?(?:我)?(?:從|在)?(?:這個)?(?:網頁|網站|文章)?(?:這一?頁|那一?頁)?(?:裡)?(?:的|存(?:下來)?的|記(?:下來)?的|寫的|剪(?:下來)?的|來的)*(?:筆記|剪藏|剪報|畫線|重點|摘錄)(?:在哪裡?|有哪些|呢)?$/;
export function hearSaved(t) {
  const u = urlsIn(t); if (u.length !== 1) return null; const rest = t.replace(LINK, '').replace(/^(?:請|幫我|麻煩|我要|我想|可以)+|[\s。！!？?]/g, '');
  return SAVED.test(rest) ? { args: { url: u[0].url }, score: 0.98 } : null;
}
/** 從這個網址來的東西：剪藏、寫著這個來源的筆記、剪藏做成的筆記、書籤 */
export function savedFrom(url) {
  const own = clips().filter((c) => sameUrl(c.url, url)), ids = new Set(own.map((c) => c.id)), from = (n) => sameUrl(n.sourceUrl || n.source?.url, url) || (n.links || []).some((l) => ids.has(l.to));
  return [...store.all('note').filter(from), ...own, ...store.all('bookmark').filter((b) => sameUrl(b.url, url))];
}

export const tools = [
  { name: 'open_saved_page', title: '找從網頁存下來的', icon: 'bookmark', perm: 'read', keywords: '網址 筆記 剪藏 來源', desc: '用網址找從那一頁存下來的筆記、剪藏和書籤：只有一筆就直接打開，好幾筆就列出來。不會連線。', params: P({ url: S('網址') }, ['url']), brief: (a) => `從 ${hostOf(a.url) || a.url} 存下來的`, match: hearSaved,
    async run({ url: raw }, ctx) {
      const url = cleanUrl(raw); if (!url) throw new Error('這不是一個網址，看看是不是少貼了一段。'); const list = savedFrom(url), { go } = await import('../../core/router.mjs'), { routeOf } = await import('../../core/registry.mjs');
      if (list.length === 1) { const open = routeOf(list[0]); if (ctx?.source !== 'user') go(open); return { message: `打開了「${titleOf(list[0])}」`, ids: [list[0].id], open }; }
      if (list.length) return { message: `從這一頁存下來的有 ${list.length} 筆：${list.slice(0, 5).map((o) => `「${titleOf(o)}」`).join('、')}`, ids: list.slice(0, 6).map((o) => o.id), data: list.map((o) => ({ id: o.id, title: titleOf(o) })) };
      const none = `沒有從 ${hostOf(url)} 這一頁存下來的筆記或剪藏。`, open = '#/clipper/open?url=' + encodeURIComponent(url), yes = '打開網頁', v = await ctx?.ask?.(`${none}要打開網頁嗎？`, [yes, '不用']);
      if ((v?.label ?? v) !== yes) return { message: v == null ? none : '好，先不打開。', open: v == null ? open : undefined }; go(open); return { message: `網址填好了，按「打開」就會連到 ${hostOf(url)}。`, open };
    } },
  { name: 'open_webpage', title: '開網頁', icon: 'globe', perm: 'read', keywords: '瀏覽器 上網 打開網址 網站', desc: '在芝芝裡打開「開網頁」並填好網址。不會自己連出去：使用者在那一頁按了「打開」才會連到那個網站。讀不到網頁的內容；要內容用 clip_page。', params: P({ url: S('網址，不知道就不要填') }), brief: (a) => (a.url ? `打開 ${hostOf(a.url) || a.url}` : '開網頁'), match: hearOpen,
    async run({ url: raw = '' } = {}) { const url = raw ? cleanUrl(raw) : ''; if (raw && !url) throw new Error('這不是一個網址，看看是不是少貼了一段。'); const { go } = await import('../../core/router.mjs'), open = ownHash(url) || '#/clipper/open' + (url ? '?url=' + encodeURIComponent(url) : ''); go(open); return { message: !url ? '「開網頁」打開了，貼上網址就能看。' : ownHash(url) ? '打開了。' : `網址填好了，按「打開」就會連到 ${hostOf(url)}。看不到內容的話，那一頁也有「在新分頁打開」和「讀乾淨的版本」。`, open }; } },
  { name: 'clip_page', title: '剪下網頁', icon: 'scissors', perm: 'external', keywords: '剪藏 存文章 網頁 網址', desc: '把一個網頁剪進剪藏。只給 url 時會連到那個網站抓內容；網站不讓抓，或沒有設定轉接時，只會存下網址並照實說。已經有內容就放在 text（Markdown 或純文字）或 html，不會連線。',
    params: P({ url: S('網址'), title: S('標題，不知道就不要填'), text: S('文章內容，Markdown 或純文字'), html: S('整頁或一段 HTML'), tags: { type: 'array', items: { type: 'string' }, description: '標籤' } }),
    brief: (a) => `剪下 ${hostOf(a.url) || a.title || '這段內容'}`, preview: (a) => (a.text || a.html ? `把這段內容存成剪藏${a.url ? `，出處是 ${a.url}` : ''}，不會連線。` : `連到 ${a.url} 抓文章的內容，存成一份剪藏。`),
    match: (t) => { const u = urlsIn(t); return WANT.test(t) && u.length === 1 ? { args: { url: u[0].url }, score: 0.95 } : null; },
    inbox: { label: '剪藏', icon: 'scissors', verb: '剪下來', match(item, text) { const u = urlOf(item, text); if (!u) return null; const art = looksArticle(u.url); return { score: art ? 0.9 : 0.62, args: u, why: art ? '這是一篇文章的網址' : '這是一個網址', brief: u.title || hostOf(u.url) }; } },
    async run({ url: raw, title = '', text, html: page, tags }) {
      const url = raw ? cleanUrl(raw) : ''; if (raw && !url) throw new Error('這不是一個網址，看看是不是少貼了一段。'); if (!url && !text && !page) throw new Error('要給我網址，或是文章的內容。');
      const { fromHtml, fromPaste, fetchPage } = await import('./take.mjs'), had = url ? findClip(url) : null; let data = null, note = '';
      if (page) data = await fromHtml(page, url, { via: 'tool' }); else if (text) data = (await fromPaste({ text, url })).data || null; else if (had && hasText(had)) return { message: `《${titleOf(had)}》剪過了`, ids: [had.id], open: '#/clipper/' + had.id, data: { id: had.id, title: had.title } };
      else { try { data = await fetchPage(url); } catch (e) { note = `先存了網址。${e.message}打開那一頁，全選複製後貼進來就能補上內容。`; } }
      const c = data ? (had ? refreshClip(had.id, { ...data, title: title || data.title }) : addClip({ ...data, url: url || data.url, title: title || data.title, tags })) : had || addClip({ url, title, tags, via: 'link' });
      return { message: note || `剪好了《${titleOf(c)}》，大約讀 ${minutesOf(c)} 分鐘`, ids: [c.id], open: '#/clipper/' + c.id, data: { id: c.id, title: c.title, url: c.url, minutes: minutesOf(c), hasContent: hasText(c), text: textOf(c).slice(0, 3000) } };
    } },
  { name: 'read_later', title: '放進稍後讀', icon: 'book-open', perm: 'create', keywords: '稍後讀 晚點看 閱讀清單', desc: '把網址放進稍後讀，只存網址與標題，不會連線。text 裡有好幾個網址時會一次放進去。', params: P({ url: S('一個網址'), title: S('標題'), text: S('含有好幾個網址的文字') }), brief: (a) => `稍後讀：${a.title || hostOf(a.url) || '幾個網址'}`,
    match: (t) => { const u = urlsIn(t); return LATER.test(t) && u.length ? { args: u.length === 1 ? { url: u[0].url } : { text: t }, score: 0.93 } : null; },
    run({ url, title = '', text }) {
      const list = url ? [{ url: cleanUrl(url), title }] : urlsIn(text); if (!list.length || !list[0].url) throw new Error('沒有看到網址。'); const fresh = list.filter((x) => !findClip(x.url)), made = store.tx('放進稍後讀', () => fresh.map((x) => addClip({ ...x, via: 'link' }))), one = made?.[0] || findClip(list[0].url);
      return { message: fresh.length ? (fresh.length === 1 ? `放進稍後讀了：${titleOf(one)}` : `${fresh.length} 頁放進稍後讀了`) : '本來就在稍後讀裡', ids: (made || []).map((c) => c.id), open: list.length === 1 && one ? '#/clipper/' + one.id : '#/clipper', data: { count: fresh.length } };
    } },
  { name: 'ask_page', title: '問一篇文章', icon: 'message-circle-question', perm: 'read', keywords: '網頁 問答 文章 重點', desc: '對一篇剪下來的網頁提問，只根據那一篇回答並附上原文。page 填標題、網址或 id，不填就是最近剪的那一篇。', params: P({ question: S('要問什麼'), page: S('哪一篇') }, ['question']), brief: (a) => `問《${findOne(a.page)?.title || '文章'}》：${a.question}`,
    async run({ question, page }, ctx) { const c = need(page), { askText } = await import('./answer.mjs'), quick = /^(?:這篇|文章)?(?:的)?(?:重點|摘要|大意)/.test(question) ? 'sum' : '', r = await askText({ text: textOf(c), title: c.title, url: c.url, question, quick, signal: ctx?.signal }), body = [r.answer, ...r.quotes.map((q) => `「${q.text}」`)].filter(Boolean).join('\n'); return { message: body || '文章裡找不到。', ids: [c.id], open: r.quotes[0] ? `#/clipper/${c.id}?q=${encodeURIComponent(r.quotes[0].text.slice(0, 80))}` : '#/clipper/' + c.id, data: { by: r.by, answer: r.answer, quotes: r.quotes.map((q) => q.text), title: c.title, url: c.url } }; } },
  { name: 'reading_list', title: '看稍後讀有什麼', icon: 'library', perm: 'read', desc: '列出還沒讀完的剪藏：標題、網站、要讀幾分鐘。query 可以篩標題、網站、標籤。', params: P({ query: S('要找的字'), limit: { type: 'integer', description: '最多幾篇，預設 10' } }), match: (t) => (/(?:稍後讀|閱讀清單|還沒讀的(?:文章|網頁))(?:有|裡|還|剩)?(?:哪些|什麼|多少|幾篇)|有哪些文章還沒讀/.test(t) ? { args: {}, score: 0.9 } : null),
    run({ query, limit = 10 } = {}) { const l = unread().filter((c) => !query || has([c.title, c.site, ...(c.tags || [])], query)), top = l.slice(0, limit); return { message: l.length ? `還有 ${l.length} 篇沒讀：\n${top.map((c) => `・${c.title}（${c.site || '貼上的內容'}${minutesOf(c) ? `，${minutesOf(c)} 分鐘` : ''}）`).join('\n')}` : '都讀完了。', ids: top.map((c) => c.id), open: '#/clipper', data: top.map((c) => ({ id: c.id, title: c.title, site: c.site, url: c.url, minutes: minutesOf(c), state: STATE[c.state] })) }; } },
  { name: 'mark_page_read', title: '標成讀過了', icon: 'check-circle', perm: 'update', desc: '把一篇剪藏標成讀過了，或放回還沒讀。', params: P({ page: S('標題、網址或 id'), read: { type: 'boolean', description: 'false 是放回還沒讀' } }), preview: ({ page, read = true }) => { const c = need(page); return [{ title: c.title, field: '狀態', before: STATE[c.state], after: read ? '讀過了' : '還沒讀' }]; }, brief: ({ page }) => `標成讀過了：${findOne(page)?.title || page}`, run({ page, read = true }) { const c = need(page); setState(c.id, read ? 'read' : 'new'); return { message: `《${c.title}》${read ? '標成讀過了' : '放回還沒讀'}`, ids: [c.id], open: '#/clipper/' + c.id }; } },
  { name: 'translate_page', title: '翻譯網頁', icon: 'languages', perm: 'external', keywords: '翻譯 網頁 文章 翻成中文', desc: '把一個網頁或一篇剪下來的文章整篇翻譯，存在那一份剪藏裡，可以和原文對照著看。page 填網址時，沒有剪過就會先連過去剪下來再翻。to 是語言代號，例如 zh-Hant、en、ja。', params: P({ page: S('網址、剪藏的標題或 id，不填就是最近剪的那一篇'), to: S('翻成什麼語言，預設繁體中文') }), brief: (a) => `翻譯${findOne(a.page) ? `《${findOne(a.page).title}》` : ` ${hostOf(a.page) || '網頁'}`}`,
    // 已經剪下來的不用再連出去，照平常的方式直接翻
    dry: (a) => { const c = findOne(a.page); return !!c && hasText(c); }, preview: (a) => `連到 ${a.page} 抓文章的內容，存成一份剪藏，再整篇翻成${nameOfLang(goLang(a.to) || settings.peek('clipper.to', 'zh-Hant'))}。用模型翻的話，文章會送給你設定的模型。`, match: hearTranslate,
    async run({ page, to }, ctx) {
      const goal = to ? goLang(to) : settings.peek('clipper.to', 'zh-Hant'); if (!goal) throw new Error(`不認得「${to}」這個語言。`); let c = findOne(page); const url = page ? cleanUrl(page) : '';
      if (url && (!c || !hasText(c))) { const { fetchPage } = await import('./take.mjs'); try { const d = await fetchPage(url, { signal: ctx?.signal }); c = c ? refreshClip(c.id, d) : addClip({ ...d, url: url || d.url }); } catch (e) { if (e.name === 'AbortError') throw e; c ||= addClip({ url, via: 'link' }); return { message: `還沒翻：${e.message}網址先放進剪藏了。打開那一頁，全選複製後貼進來，就能翻。`, ids: [c.id], open: '#/clipper/' + c.id, data: { id: c.id, translated: false } }; } }
      c ||= need(page); if (!hasText(c)) throw stuck('這一份只有網址，還沒有內容可以翻。打開原文，全選複製後貼進來。', '#/clipper/' + c.id); const { translateClip } = await import('./trans.mjs'); let left; try { left = await translateClip(c.id, { to: goal, signal: ctx?.signal }); } catch (e) { if (e.code !== 'none') throw e; throw stuck(`《${titleOf(c)}》在剪藏裡了，但還不能翻成${nameOfLang(goal)}。先接上一個模型，或用電腦版 Chrome 內建的翻譯。`, '#/agents/models'); } return { message: left ? `翻好了，有 ${left} 段沒有翻成功` : `《${c.title}》翻好了`, ids: [c.id], open: '#/clipper/' + c.id + '?show=to' }; } },
  { name: 'save_tabs', title: '存一組分頁', icon: 'layers', perm: 'create', keywords: '工作階段 把分頁存起來 session', desc: '把一串網址存成一組，之後可以一次打開。text 是含有網址的文字，一行一個；不給 text 就存芝芝自己開著的頁面。網頁讀不到瀏覽器裡別的分頁，那要用擴充功能收。', params: P({ text: S('一串網址，標題可以寫在網址前面'), title: S('這一組叫什麼') }), brief: (a) => `存一組分頁${a.title ? '：' + a.title : ''}`, match: hearTabs, async run({ text = '', title }) {
      const REST = '瀏覽器不讓網頁看別的分頁；要連它們一起收，按芝芝剪藏擴充功能的「存下這個視窗的分頁」，或把網址貼進來。';
      if (!text.trim()) { const { ownPages } = await import('./tabs.mjs'), own = ownPages(); if (!own.length) return { message: `芝芝裡沒有開著別的頁面。${REST}`, open: '#/clipper/tabs?add=1' }; const o = addTabset({ title, urls: own }); return { message: `存好「${o.title}」：芝芝裡開著的 ${own.length} 頁。${REST}`, ids: [o.id], open: '#/clipper/tabs/' + o.id, data: { id: o.id, titles: own.map((p) => p.title) } }; }
      const urls = urlsIn(text); if (!urls.length) throw new Error('沒有看到網址。一行貼一個。'); const o = addTabset({ title, urls }); return { message: `存好「${o.title}」，${urls.length} 個分頁`, ids: [o.id], open: '#/clipper/tabs/' + o.id }; } },
  { name: 'list_tabs', title: '看存好的分頁組', icon: 'layers', perm: 'read', desc: '列出存好的分頁組和裡面的網址。', params: P({ query: S('要找的字') }), match: (t) => (/(?:存好|存過|存下來|收好|之前存)的.{0,4}分頁|分頁組|存了(?:哪些|什麼|幾個)分頁|工作階段/.test(t) && /看|打開|開啟|列出|找|有哪些|哪些|什麼|幾/.test(t) && !/https?:/.test(t) ? { args: {}, score: 0.93 } : null), run({ query } = {}) { const l = tabsets().filter((t) => !query || has([t.title, ...t.urls.map((u) => u.title)], query)); return { message: l.length ? l.slice(0, 10).map((t) => `・${t.title}（${t.urls.length} 個）`).join('\n') : '沒有存過分頁組。', ids: l.map((t) => t.id), open: l.length === 1 ? '#/clipper/tabs/' + l[0].id : '#/clipper/tabs', data: l.slice(0, 10).map((t) => ({ id: t.id, title: t.title, urls: t.urls })) }; } },
  { name: 'watch_page', title: '有變動時提醒', icon: 'bell', perm: 'create', keywords: '追蹤網站 有更新時告訴我 盯著', desc: '做一條自動化：定時看一個網頁，內容有變動時發通知；網址是 RSS 就在有新文章時通知。做好後要使用者自己啟用，在那之前不會連線。', params: P({ url: S('網址'), title: S('這一頁叫什麼') }, ['url']), brief: (a) => `看著 ${hostOf(a.url)} 有沒有變動`, match: hearWatch, async run({ url: raw, title }) { const url = cleanUrl(raw); if (!url) throw new Error('這不是一個網址。'); const { followFlow } = await import('./follow.mjs'), f = await followFlow({ url, title: title || findClip(url)?.title || hostOf(url) }); return { message: `做好「${f.title}」了，打開它才會開始看。多數網站要先設定自己的轉接才讀得到。`, ids: [f.id], open: '#/flow/edit/' + f.id }; } }
];
