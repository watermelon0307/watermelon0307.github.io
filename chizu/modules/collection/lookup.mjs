// 用名稱或條碼查資料。只有使用者同意過、又沒開「純本機」時才會送出名稱；查不到就自己填，不會卡住。
import { ConnectError, request } from '../../connect/index.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { aiReady, localOnly } from '../../ai/providers.mjs';

const GET = async (url, query, name, signal) => (await request(url, { query, as: 'json', timeout: 12, signal, name })).data;
const y = (v) => { const m = /(18|19|20)\d\d/.exec(String(v || '')); return m ? +m[0] : null; }, list = (v) => [].concat(v || []), cut = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== 0));

const googleBooks = async (q, signal) => list((await GET('https://www.googleapis.com/books/v1/volumes', { q: /^\d{10,13}$/.test(q) ? 'isbn:' + q : q, maxResults: 8, printType: 'books' }, 'Google 圖書', signal)).items).map(({ volumeInfo: v }) => cut({ title: [v.title, v.subtitle].filter(Boolean).join('：'), creator: list(v.authors).join('、'), year: y(v.publishedDate), total: v.pageCount, isbn: list(v.industryIdentifiers).find((i) => i.type === 'ISBN_13')?.identifier, cover: v.imageLinks?.thumbnail?.replace(/^http:/, 'https:').replace('&edge=curl', '') }));
const openLibrary = async (q, signal) => list((await GET('https://openlibrary.org/search.json', { ...(/^\d{10,13}$/.test(q) ? { isbn: q } : { q }), limit: 8, fields: 'title,author_name,first_publish_year,cover_i,isbn,number_of_pages_median' }, 'Open Library', signal)).docs).map((d) => cut({ title: d.title, creator: list(d.author_name).slice(0, 3).join('、'), year: d.first_publish_year, total: d.number_of_pages_median, isbn: list(d.isbn)[0], cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '' }));
const musicBrainz = async (q, signal) => list((await GET('https://musicbrainz.org/ws/2/release-group/', { query: q, fmt: 'json', limit: 8 }, 'MusicBrainz', signal))['release-groups']).map((g) => cut({ title: g.title, creator: list(g['artist-credit']).map((a) => a.name).join('、'), year: y(g['first-release-date']), cover: `https://coverartarchive.org/release-group/${g.id}/front-500` }));
const BGM = { anime: 2, comic: 1, game: 4, movie: 6 };
const bangumi = (kind) => async (q, signal) => list((await GET(`https://api.bgm.tv/search/subject/${encodeURIComponent(q)}`, { type: BGM[kind], responseGroup: 'large', max_results: 8 }, 'Bangumi', signal)).list).map((s) => cut({ title: s.name_cn || s.name, creator: '', year: y(s.air_date), total: s.eps_count || s.eps, firstAir: kind === 'anime' && /^\d{4}-\d\d-\d\d$/.test(s.air_date || '') ? s.air_date : null, also: s.name_cn && s.name !== s.name_cn ? s.name : '', cover: (s.images?.large || s.images?.common || '').replace(/^http:/, 'https:') }));
const jikan = (kind) => async (q, signal) => list((await GET(`https://api.jikan.moe/v4/${kind === 'comic' ? 'manga' : 'anime'}`, { q, limit: 8, sfw: true }, 'Jikan', signal)).data).map((a) => cut({ title: a.title_japanese || a.title, also: a.title_english || a.title, creator: list(a.studios || a.authors).map((s) => s.name).slice(0, 2).join('、'), year: a.year || y(a.aired?.from || a.published?.from), total: a.episodes || a.chapters, firstAir: kind === 'anime' ? a.aired?.from?.slice(0, 10) : null, cover: a.images?.jpg?.large_image_url }));
const wikidata = async (q, signal) => list((await GET('https://www.wikidata.org/w/api.php', { action: 'wbsearchentities', search: q, language: 'zh', uselang: 'zh-tw', type: 'item', limit: 8, format: 'json', origin: '*' }, 'Wikidata', signal)).search).map((e) => cut({ title: e.label || q, also: e.description, year: y(e.description) }));

/** 每一種依序試哪些地方：前面的查不到或連不上才換下一個 */
export const SOURCES = { book: [['Google 圖書', googleBooks], ['Open Library', openLibrary]], music: [['MusicBrainz', musicBrainz]], anime: [['Bangumi', bangumi('anime')], ['Jikan', jikan('anime')]], comic: [['Bangumi', bangumi('comic')], ['Jikan', jikan('comic')]], game: [['Bangumi', bangumi('game')], ['Wikidata', wikidata]], movie: [['Bangumi', bangumi('movie')], ['Wikidata', wikidata]] };
export const canLook = (part) => !!SOURCES[part] && !localOnly();
export const allowed = () => settings.get('collection.lookup') === 'on';
export const allow = (on) => settings.set('collection.lookup', on ? 'on' : 'off');
export const whoGets = (part) => (SOURCES[part] || []).map((s) => s[0]);

/** → { from, list, tried:[說明] }；全部失敗才丟錯 */
export async function lookup(part, q, signal) {
  if (!allowed()) throw new Error('還沒有同意上網查'); if (localOnly()) throw new Error('現在是純本機模式，不會送出任何東西'); if (navigator.onLine === false) throw new Error('現在沒有網路，先自己填，之後再補。');
  const tried = []; for (const [name, find] of SOURCES[part] || []) { try { const got = (await find(q, signal)).filter((x) => x.title); if (got.length) return { from: name, list: got, tried }; tried.push(`${name}沒有找到`); } catch (e) { if (signal?.aborted) throw e; tried.push(e instanceof ConnectError ? e.message : `${name}連不上`); } }
  return { from: '', list: [], tried };
}
/** 封面抓回來存在自己這裡，之後不用再連網 */
export async function takeCover(url, signal) { const { data } = await request(url, { as: 'blob', timeout: 20, signal, name: '封面' }); if (!data?.type?.startsWith('image/') || data.size < 300) throw new Error('封面抓不到'); return [{ blobId: await blobs.put(data, { name: '封面.jpg' }), name: '封面.jpg', size: data.size, mime: data.type }]; }

/** 讓使用者接的模型幫忙補；模型可能記錯，所以一定要讓人看過才用 */
export const canAsk = () => aiReady('extract');
export async function askModel(shelf, title, signal) {
  const { complete } = await import('../../ai/agent.mjs'), { wrapData } = await import('../../ai/context.mjs');
  const r = await complete({ use: 'extract', json: true, signal, system: `你幫忙補作品資料。只回 JSON：{"found":true 或 false,"title":"台灣常用的名稱","creator":"${shelf.by}","year":年份數字或 null${shelf.unit && shelf.unit !== '小時' ? `,"total":總共幾${shelf.unit}或 null` : ''}}。不確定的欄位填 null，沒聽過這個作品就回 {"found":false}，不要編。`, prompt: `這是一件${shelf.name}：\n${wrapData('作品名稱', title)}` }), d = typeof r === 'string' ? JSON.parse(r) : r.json || r.data || r;
  if (!d?.found) return null; return cut({ title: String(d.title || title).slice(0, 120), creator: String(d.creator || '').slice(0, 80), year: y(d.year), total: Number(d.total) || null });
}
