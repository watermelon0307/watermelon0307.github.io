// 歌單聽得懂的話。一定要說到「歌單」或「播放清單」才算；歌名、歌單的名稱各自挖出來，沒說清楚的就問。
import { chineseNumber } from '../../nl/index.mjs';
import { playlistIn, playlistNamed, playlists } from './playlist.mjs';

const LIST = '(?:歌單|播放清單)', NUM = '(\\d{1,3}|[一二兩三四五六七八九十]{1,3})', tidy = (s) => String(s || '').replace(/^[\s，,、：:《「『]+|[\s，,、。！!~～》」』]+$/g, '').trim();
const LEAD = /^(?:請|麻煩|幫我|幫忙|我要|我想要?|把|將|在|從|給|我的|那?[一這那]?[份個張](?:叫|叫做)?|叫做?|\s)+/, clean = (t) => String(t || '').trim().replace(/[。！!~～\s]+$/, ''), nameOnly = (s) => tidy(tidy(s).replace(LEAD, '').replace(/(?:這[份個]|那[份個]|的|用的)$/, (m) => (m === '用的' ? '用' : '')));
/** 「晴天、稻香」「《晴天》和《稻香》」→ 一首一首；歌名裡就有「和」的（你和我）不拆 */
function songsIn(t) {
  const s = tidy(tidy(t).replace(/^(?:了|上|進|入|再|一首|[幾這兩三]首|歌曲|歌|放|有|包含|裡面有|是)+/, '').replace(/(?:這|那)?(?:[幾兩三]首|首歌|首)$/, '')), quoted = [...String(t || '').matchAll(/[《「『]([^》」』]+)[》」』]/g)].map((m) => m[1]); if (quoted.length) return quoted;
  const cut = s.split(/\s*[、，,；;]\s*/).filter(Boolean), more = cut.flatMap((x) => { const p = x.split(/和|跟|還有|以及/).map(tidy); return p.length > 1 && p.every((k) => k.length > 1) ? p : [x]; }); return more.map(tidy).filter(Boolean);
}
const ASKING = /[?？]|[嗎呢]$|什麼|哪|幾[首份]|推薦|怎麼|想[一出個份]/, LATER = /提醒|記得|明天|明晚|後天|下週|週[一二三四五六日末]|待會|等一下|之後再/, options = () => playlists().slice(0, 8).map((x) => ({ label: x.title, value: x.title }));
const which = (field = 'playlist') => (playlists().length ? { field, type: 'pick', text: '哪一份歌單？', options: options() } : { field, type: 'text', text: '歌單要叫什麼？' });
const known = (s) => { const n = nameOnly(s), l = n ? playlistNamed(n) : []; return l.length === 1 ? l[0].title : n; }, only = () => (playlists().length === 1 ? playlists()[0].title : '');

/** 做一份，或把歌加進去：「建立歌單「讀書用」：晴天、稻香」「把晴天加到讀書用歌單」「讀書用歌單加一首晴天」 */
export function makeList(text) {
  const s = clean(text); if (!new RegExp(LIST).test(s) || ASKING.test(s) || LATER.test(s) || s.length > 160 || /拿掉|刪|移除|去掉|改名|移到|排到/.test(s)) return null; let m;
  if ((m = new RegExp(`^(.+?)(?:都)?(?:加到|加進|加入|放進|放到|收進|收到)(.*?)${LIST}(?:裡面?)?[「『《]?(.*?)[」』》]?(?:裡面?)?$`).exec(s))) { const songs = songsIn(m[1].replace(LEAD, '')), title = known(m[3] || m[2]) || only(); return songs.length ? { args: { songs, ...(title && { title }) }, score: 0.98, ...(!title && { ask: [which('title')] }) } : null; }
  if ((m = new RegExp(`^(.+?)${LIST}(?:裡面?)?(?:再|多|要)?(?:加入|加上|加|放|新增)(?!到|進)(.+)$`).exec(s)) && !/^(?:請|幫我|我要|我想)*(?:建立|新增|做|開|建|弄)/.test(s)) { const songs = songsIn(m[2]), title = known(m[1]); if (songs.length && title) return { args: { title, songs }, score: 0.98 }; }
  if ((m = new RegExp(`^(?:請|麻煩|幫我|幫忙|我要|我想要?|再|來)*(?:建立|新增|新建|製作|做|開|建|弄|排|收藏)(?!車|會|心|著)(?:好|出)?(?:一)?(?:[份個張])?(.*?)(?:的)?${LIST}(.*)$`).exec(s))) {
    const after = /^\s*[，,：:]?\s*(?:名字|名稱)?(?:叫做|叫|是|為)?\s*(?:[「『《]([^」』》]+)[」』》]|([^：:，,]*))\s*[：:，,]?\s*(.*)$/.exec(m[2]) || [], before = nameOnly(m[1]), said = tidy(after[1] || after[2]), title = before || (/^(?:放|有|加|裡面)/.test(said) ? '' : said), rest = before ? m[2] : `${/^(?:放|有|加|裡面)/.test(said) ? said + '、' : ''}${after[3] || ''}`, songs = songsIn(rest);
    return { args: { ...(title && { title }), ...(songs.length && { songs }) }, score: 0.93, ...(!title && { ask: [{ field: 'title', type: 'text', text: '歌單要叫什麼？' }] }) };
  }
  return null;
}
/** 拿掉、換位置、改名：「從讀書用歌單拿掉晴天」「把晴天從讀書用歌單刪掉」「把讀書用歌單改名叫念書」 */
export function editList(text) {
  const s = clean(text); if (!new RegExp(LIST).test(s) || ASKING.test(s)) return null; const GO = '(?:拿掉|拿走|刪掉|刪除|移除|去掉)'; let m;
  const reply = (name, rest) => { const title = known(name) || only(); return { args: { ...(title && { playlist: title }), ...rest }, score: 0.94, ...(!title && { ask: [which()] }) }; };
  if ((m = new RegExp(`^(.+?)(?:從|自)(.*?)${LIST}(?:裡面?)?(?:中)?${GO}(?:掉)?$`).exec(s))) return reply(m[2], { remove: songsIn(m[1].replace(LEAD, '')) });
  if ((m = new RegExp(`^(?:從|把|將|幫我把|幫我從|請把)?(.*?)${LIST}(?:裡面?)?(?:中)?的?${GO}(.+)$`).exec(s))) return reply(m[1], { remove: songsIn(m[2]) });
  if ((m = new RegExp(`^(?:把|將|幫我把)?(.*?)${LIST}(?:裡面?)?(?:中)?的?(.{1,40}?)(?:${GO}|不要了)$`).exec(s)) && tidy(m[2])) return reply(m[1], { remove: songsIn(m[2]) });
  if ((m = new RegExp(`^(.*?)${LIST}(?:裡面?)?不要(?:放)?(.{1,40}?)了?$`).exec(s))) return reply(m[1], { remove: songsIn(m[2]) });
  if ((m = new RegExp(`^(?:把|將|幫我把)?(.*?)${LIST}(?:改名|改叫|改稱)(?:為|成|叫做?)?(.+)$`).exec(s))) return reply(m[1], { rename: tidy(m[2]) });
  if ((m = new RegExp(`^(?:把|將|幫我把)?(.+?)(?:移到|排到|放到|排在)(.*?)${LIST}(?:裡面?)?的?(?:第\\s*${NUM}\\s*首|(最前面|最上面|第一)|(最後面?|最下面))$`).exec(s))) return reply(m[2], { move: songsIn(m[1])[0], to: m[3] ? chineseNumber(m[3]) : m[4] ? 1 : 999 });
  return null;
}
/** 「播放讀書用歌單」「隨機放下雨天歌單」「放一下我的歌單」 */
export function playList(text) {
  const s = clean(text), m = new RegExp(`^(?:請|幫我|我想|我要|來|開始)*(?:隨機|從頭)?(?:播放|播|放|聽|來點)(?!進|到|在)(?:一下)?(.*?)${LIST}(.*)$`).exec(s) || new RegExp(`^(.+?)${LIST}(?:隨機)?(?:播放|開始放|放來聽|播來聽|開播)$`).exec(s); if (!m || ASKING.test(s) || /加|刪|拿掉/.test(s)) return null;
  const hit = playlistIn(s), title = hit?.title || known(/^\s*[「『《]/.test(m[2] || '') ? m[2] : m[1]) || only(); if (!playlists().length) return { args: {}, score: 0.9 }; return { args: { ...(title && { playlist: title }), ...(/隨機/.test(s) && { shuffle: true }) }, score: 0.94, ...(!title && { ask: [which()] }) };
}
/** 「我有哪些歌單」「讀書用歌單有什麼歌」 */
export function seeLists(text) {
  const s = clean(text); if (!new RegExp(LIST).test(s) || s.length > 40 || /推薦|怎麼|加|刪|建立|新增/.test(s)) return null; const x = playlistIn(s);
  if (x && /有(?:什麼|哪些|哪幾首|幾首)|(?:裡面?|的)(?:歌|內容)|多長|多久|^(?:請|幫我)?(?:看|打開|開啟)/.test(s)) return { args: { kind: 'playlist', text: x.title }, score: 0.93 };
  return /(?:有(?:哪些|哪幾份|幾份|什麼)|看看?|列出|所有|全部)(?:我的)?(?:所有的?|全部的?)?(?:歌單|播放清單)|(?:歌單|播放清單)有(?:哪些|幾份|什麼)/.test(s) ? { args: { kind: 'playlist' }, score: 0.92 } : null;
}
