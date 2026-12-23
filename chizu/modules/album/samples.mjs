// 範例相片：十四張畫出來的照片、一本相簿。其他模組（回憶館、展覽館、紀念冊）用 ids.photo[名稱] 拿同一批。
import { blobs } from '../../core/blobs.mjs';
import { colorsOf } from '../../core/color.mjs';
import { sceneBlob, sceneNames } from './art.mjs';

const YEAR = 365, SPOT = { tainan: { name: '台南', lat: 22.9999, lng: 120.2269 }, kyoto: { name: '京都', lat: 35.0116, lng: 135.7681 }, hualien: { name: '花蓮', lat: 23.9769, lng: 121.6044 }, taipei: { name: '台北', lat: 25.033, lng: 121.5654 }, sapporo: { name: '札幌', lat: 43.0618, lng: 141.3545 } };
// [畫面, 幾天前, 時間, 地點, 人（an 小安、zhe 阿哲）, 說明, 標籤, 最愛]
const LIST = [
  ['desk', -2, '21:40', 'taipei', [], '新檯燈到了，晚上寫字終於不會酸', ['家'], false], ['cat', -5, '08:12', 'taipei', [], '每天早上都在同一格曬太陽', ['貓'], true], ['rain', -9, '18:22', 'taipei', ['an'], '下大雨，小安撐著那把紅傘', [], false], ['cake', -31, '20:05', 'taipei', ['an', 'zhe'], '小安生日，蠟燭吹了三次', ['生日'], true],
  ['noodle', -72, '12:10', 'tainan', ['zhe'], '第二天早上那碗，還想再吃一次', ['吃的'], false], ['sea', -71, '17:36', 'tainan', ['zhe'], '四草的傍晚', ['旅行'], true], ['two', -71, '17:48', 'tainan', ['an', 'zhe'], '海堤坐到天黑', ['旅行'], false], ['city', -70, '19:20', 'tainan', [], '最後一晚的巷子', ['旅行'], false],
  ['field', -YEAR, '10:24', 'hualien', ['an'], '縱谷的花開了', ['旅行'], true], ['train', -YEAR - 1, '09:02', 'hualien', [], '往花蓮的第一班車', ['旅行'], false], ['hill', -YEAR + 1, '06:10', 'hualien', [], '五點起床換來的', ['旅行'], false],
  ['gate', -YEAR * 2, '09:40', 'kyoto', ['zhe'], '第一次出國，在這裡走了兩小時', ['旅行', '京都'], true], ['wood', -YEAR * 2 + 1, '11:15', 'kyoto', [], '安靜到只聽得到自己走路', ['旅行', '京都'], false], ['snow', -YEAR * 2 + 40, '16:30', 'sapporo', ['an'], '晚餐前的小屋', ['旅行'], false]
];
const drawn = new WeakMap();
/** 別的模組的範例也要用同一批照片。誰先跑到都一樣，只畫一次 → { sea: 照片物件, cat: … } */
export function samplePhotos(ctx) { if (typeof document === 'undefined') return Promise.resolve({}); if (!drawn.has(ctx.ids)) drawn.set(ctx.ids, make(ctx)); return drawn.get(ctx.ids); }
async function make({ create, at, ids }) {
  const out = ids.photo = {};
  for (const [k, d, t, s, who, note, tags, fav] of LIST) {
    const pic = await sceneBlob(k), blobId = await blobs.put(pic.blob, { name: sceneNames[k] + '.jpg' }), pal = (await colorsOf(pic.canvas, 4).catch(() => [])).map((c) => c.hex);
    out[k] = create('media', { title: sceneNames[k], mediaType: 'image', blobId, mime: 'image/jpeg', size: pic.blob.size, fileName: sceneNames[k] + '.jpg', icon: 'image', w: pic.w, h: pic.h, takenAt: at(d, t), pal, spot: { ...SPOT[s] }, people: who.filter((w) => ids[w]).map((w, i) => ({ id: ids[w], name: w === 'an' ? '小安' : '阿哲', ...(k === 'two' && { x: i ? 0.54 : 0.44, y: i ? 0.53 : 0.56 }) })), note, tags, pinned: fav });
  }
  return out;
}
export async function albumSamples(ctx) {
  const pic = await samplePhotos(ctx); if (!pic.sea) return; const pick = (...l) => l.map((k) => pic[k].id), { create } = ctx;
  create('photoalbum', { title: '出去走走', note: '每一次離開台北', items: pick('sea', 'two', 'noodle', 'city', 'field', 'hill', 'train', 'gate', 'wood', 'snow'), cover: pic.sea.id, order: 1 }); create('photoalbum', { title: '家裡的事', items: pick('cat', 'desk', 'cake', 'rain'), cover: pic.cat.id, order: 2 });
}
