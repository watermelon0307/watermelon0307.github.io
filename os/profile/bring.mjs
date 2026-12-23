// 從次元小窩（os/Anima.html，資料在這台裝置的 IndexedDB「anima」）把舊名片帶過來。只讀、不改那邊的東西。
//   await oldCards() → [{ title, purpose, data:[…], load() → 連同圖片都上傳好的 data }]
import { putMedia } from '../social/media.mjs';

const read = () => new Promise((ok) => {
  // 沒用過次元小窩就不要替它建立空的資料庫
  const start = () => { const r = indexedDB.open('anima'); let fresh = false; r.onupgradeneeded = () => { fresh = true; r.transaction.abort(); }; r.onerror = () => ok(null); r.onsuccess = () => { if (fresh) { r.result.close(); ok(null); } else ok(r.result); }; };
  if (!window.indexedDB) ok(null); else if (indexedDB.databases) indexedDB.databases().then((l) => (l.some((x) => x.name === 'anima') ? start() : ok(null)), start); else start();
});
const get = (db, store, key) => new Promise((ok) => { try { const r = db.transaction(store).objectStore(store).get(key); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } });
/** 舊名片的標籤是自己打的字，這裡認得常見的幾種；認不出來的收進「關於我」，不會不見 */
const MAP = [[/^(暱稱|名字|姓名)$/, 'name'], [/^(稱呼)$/, 'call'], [/代名詞|性別稱謂/, 'pronoun'], [/mbti/i, 'mbti'], [/語言/, 'langs'], [/推|本命/, 'oshi'], [/坑|作品|動漫/, 'works'], [/遊戲/, 'game'], [/音樂|歌/, 'music'], [/雷|不想|地雷|界線/, 'bounds'], [/搭子|想找|徵/, 'seek'], [/座右銘|語錄|喜歡的一句/, 'motto'], [/簽名/, 'sign'], [/自介|關於|簡介/, 'about'], [/創作/, 'makes'], [/回覆/, 'pace']];
const LISTS = new Set(['langs', 'oshi', 'works', 'game', 'music', 'seek', 'motto', 'makes']), cut = (s, n) => [...String(s || '').trim()].slice(0, n).join('');
const split = (s, n) => String(s).split(/[、,，/／\n;；]+/).map((x) => cut(x, n)).filter(Boolean).slice(0, 12).map((t) => ({ t }));

function turn(card, profile) {
  const out = new Map(), rest = []; const put = (k, v) => { if (!out.has(k)) out.set(k, v); };
  if (card.kind !== 'oc') { if (profile?.name) put('name', cut(profile.name, 24)); if (/^\d{4}-\d\d-\d\d$/.test(profile?.birthday || '')) put('birthday', { d: profile.birthday, show: 'day' }); if (profile?.tags?.length) put('tags', profile.tags.slice(0, 12).map((t) => ({ t: cut(t, 12) }))); }
  if (card.title) out.set('name', cut(card.title, 24)); if (card.sub) put('line', cut(card.sub, 40));
  for (const f of card.fields || []) {
    if (!f?.value || f.on === false) continue; const hit = MAP.find(([re]) => re.test(f.label || ''));
    if (!hit || out.has(hit[1])) { rest.push((f.label ? f.label + '：' : '') + f.value); continue; }
    const k = hit[1]; put(k, k === 'bounds' ? { tags: split(f.value, 12) } : LISTS.has(k) ? split(f.value, k === 'motto' ? 80 : ['seek', 'makes'].includes(k) ? 12 : 30) : cut(f.value, k === 'about' ? 600 : k === 'mbti' ? 12 : 16));
  }
  if (rest.length) out.set('about', cut([out.get('about'), ...rest].filter(Boolean).join('\n'), 600));
  return out;
}
export async function oldCards() {
  const db = await read(); if (!db) return []; if (!db.objectStoreNames.contains('kv')) { db.close(); return []; }
  const [cards, profile] = await Promise.all([get(db, 'kv', 'cards'), get(db, 'kv', 'profile')]);
  const val = (x) => (x && typeof x === 'object' && 'v' in x && !Array.isArray(x) ? x.v : x);
  return (Array.isArray(val(cards)) ? val(cards) : []).map((c) => { const m = turn(c, val(profile)), data = [...m].map(([k, v]) => ({ k, v })); return { title: c.title || '沒有標題', purpose: c.kind === 'oc' ? 'oc' : 'daily', data, async load() { const img = c.avatar && (await get(db, 'img', c.avatar)); if (typeof img === 'string' && img.startsWith('data:image/')) { try { data.push({ k: 'avatar', v: { img: await putMedia(img) } }); } catch (e) { console.warn('[profile] 舊名片的圖片沒帶到', e); } } return data; } }; }).filter((x) => x.data.length);
}
