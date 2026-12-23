// 舊版次元小窩（2026-12 以前）的一份完整資料，與把它放進 IndexedDB「anima」的方法。
// nest.e2e.mjs 用它確認：升級之後使用者的每一樣東西都還在。欄位照舊的 os/anima.js，不要跟著新版改。
const at = Date.parse('2026-05-01T12:00:00Z');
export const old = {
  profile: { name: 'みどり', handle: 'midori_1027', bio: '喜歡熬夜聽歌的二次元居民', mbti: 'INFP', birthday: '2001-10-27', avatar: 'm-ava', cover: 'm-cov', tags: ['Vocaloid', '原創 OC'], oshi: [{ name: '鏡音鈴', work: 'VOCALOID' }, { name: '夏目貴志', work: '夏目友人帳' }],
    music: { title: '夜に駆ける', artist: 'YOASOBI' }, notice: '交換請先私訊，不收劇透。', homeCard: 'c1', sections: [{ id: 'oshi', on: true }, { id: 'card', on: true }, { id: 'music', on: true }, { id: 'items', on: true }, { id: 'ocs', on: true }, { id: 'notice', on: true }] },
  cards: [{ id: 'c1', kind: 'self', ocId: '', tpl: 'moon', ratio: 'tall', title: 'みどり', sub: '@midori_1027', avatar: 'm-ava', fields: [{ id: 'f1', label: '推し', value: '鏡音鈴', on: true }, { id: 'f2', label: 'NG', value: '劇透', on: false }], updated: at },
    { id: 'c2', kind: 'oc', ocId: 'o1', tpl: 'gothic', ratio: 'square', title: '澪', sub: '人魚', avatar: 'm-oc1', fields: [{ id: 'f3', label: '名字', value: '澪', on: true }], updated: at }],
  items: [{ id: 'g1', name: '鈴 生日徽章', cat: '吧唧', status: '已收藏', work: 'VOCALOID', chara: '鏡音鈴', series: '2025 生日', date: '2025-12-27', price: 180, qty: 2, note: '盲抽', story: '在場次遇到的', fav: true, imgs: ['m-g1', 'm-g1b'], created: at },
    { id: 'g2', name: '夏目立牌', cat: '立牌', status: '預購中', work: '夏目友人帳', chara: '夏目貴志', series: '', date: '2026-04-01', price: 620, qty: 1, note: '', story: '', fav: false, imgs: [], created: at - 1000 }],
  friends: [{ id: 'p1', nick: '阿綠', rel: '同好', place: 'FF 場次', met: '2024-08-10', works: 'VOCALOID', oshi: '鏡音連', pref: '不吃甜', tags: ['交換'], note: '私人筆記：她其實不喜歡被叫學姊', npc: false, avatar: 'm-f1', created: at },
    { id: 'p2', cid: 'char-x', nick: '沈硯', rel: '其他', place: 'WARMTH', met: '2026-01-01', works: '', oshi: '', pref: '', tags: ['WARMTH'], note: '', npc: true, created: at }],
  ocs: [{ id: 'o1', name: '澪', age: '17', species: '人魚', world: '沉沒都市', personality: '安靜，記仇', likes: '貝殼', dislikes: '乾燥', story: '她住在淹沒的圖書館裡。'.repeat(60), outfits: '深藍長裙', img: 'm-oc1', rel: [{ to: '千早', kind: '青梅竹馬' }], timeline: [{ date: '第 3 年春', text: '第一次上岸' }],
    commissions: [{ artist: '某位繪師', price: 3500, due: '2026-06-01', license: '個人使用', done: true }], versions: [{ at: at - 5000, data: { id: 'o1', name: '澪（舊）', age: '16', story: '舊的故事' } }], created: at, updated: at },
    { id: 'o2', name: '千早', age: '18', species: '人類', world: '沉沒都市', personality: '', likes: '', dislikes: '', story: '', outfits: '', img: '', rel: [], timeline: [], commissions: [], versions: [], created: at - 9000, updated: at }],
  prefs: { theme: 'mint', tab: 'items', view: 'cab', itemStatus: '', itemCat: '', friendFilter: 'all', q: '' },
  look: { v: 1, theme: 'forest-05', favs: ['forest-05'], mine: [{ id: 'my-1', name: '我的夜色', base: 'forest-05', ov: { accent: '#5F7FB0' }, at }], recent: ['forest-05'], auto: { mode: 'manual' } }
};
export const PICS = ['m-ava', 'm-cov', 'm-g1', 'm-g1b', 'm-oc1', 'm-f1'];
/** 在一個同源的頁面裡放進去（會先清掉那一台原本的） */
export const plant = (page, extra = {}) => page.evaluate(async ([data, pics]) => {
  const pic = (i, w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'), L = [['#24405c', '#9bb7d4'], ['#c9d8e6', '#7e98b5'], ['#6b4a63', '#dfb7c4'], ['#2c5a55', '#a6cfc4'], ['#1f3350', '#86a9d8'], ['#5a4a7a', '#c7b8e4']][i % 6], s = g.createLinearGradient(0, 0, w * .4, hh); s.addColorStop(0, L[0]); s.addColorStop(1, L[1]); g.fillStyle = s; g.fillRect(0, 0, w, hh);
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(w * .68, hh * .27, w * .11, 0, 7); g.fill(); g.fillStyle = L[0]; g.beginPath(); g.ellipse(w * .5, hh * .52, w * .2, hh * .19, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * .14, hh); g.quadraticCurveTo(w * .5, hh * .5, w * .86, hh); g.fill(); return c.toDataURL('image/jpeg', .85); };
  const db = await new Promise((ok, no) => { const r = indexedDB.open('anima', 1); r.onupgradeneeded = () => { for (const s of ['kv', 'img']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  await new Promise((ok, no) => { const t = db.transaction(['kv', 'img'], 'readwrite'); t.objectStore('kv').clear(); t.objectStore('img').clear(); for (const [k, v] of Object.entries(data)) t.objectStore('kv').put(v, k); pics.forEach((id, i) => t.objectStore('img').put(pic(i, id === 'm-cov' ? 900 : 480, id === 'm-cov' ? 420 : 640), id)); t.oncomplete = ok; t.onerror = () => no(t.error); });
  db.close();
}, [{ ...old, ...extra }, PICS]);
/** 讀回舊資料庫 */
export const dig = (page) => page.evaluate(async () => {
  const db = await new Promise((ok, no) => { const r = indexedDB.open('anima'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), out = {};
  await new Promise((ok) => { const t = db.transaction(['kv', 'img']); const c = t.objectStore('kv').openCursor(); c.onsuccess = () => { const q = c.result; if (q) { out[q.key] = q.value; q.continue(); } }; const k = t.objectStore('img').getAllKeys(); k.onsuccess = () => { out.pics = k.result; }; t.oncomplete = ok; }); db.close(); return out;
});
