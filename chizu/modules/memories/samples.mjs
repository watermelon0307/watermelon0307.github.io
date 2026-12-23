import { samplePhotos } from '../album/samples.mjs';
import { makeCapsule } from './data.mjs';

const SPOT = { tainan: { name: '台南', lat: 22.9999, lng: 120.2269 }, taipei: { name: '台北', lat: 25.033, lng: 121.5654 }, kyoto: { name: '京都', lat: 35.0116, lng: 135.7681 }, kaohsiung: { name: '高雄', lat: 22.6273, lng: 120.3014 }, sapporo: { name: '札幌', lat: 43.0618, lng: 141.3545 } };
export async function memorySamples(ctx) {
  const { create, day, at, ids } = ctx, pic = await samplePhotos(ctx), p = (...k) => k.map((x) => pic[x]?.id).filter(Boolean), who = (...k) => k.filter((x) => ids[x]).map((x) => ({ id: ids[x], name: x === 'an' ? '小安' : '阿哲' })), put = (title, d) => create('memory', { title, life: true, ...d });
  put('離開高雄，去台南念書', { date: day(-3020), place: SPOT.kaohsiung, category: 'school', note: '爸爸幫忙把棉被塞進後車廂。' }); put('在台南遇到小安', { date: day(-1203), place: SPOT.tainan, category: 'love', people: who('an'), photos: p('two'), note: '那天下雨，傘只有一把。' }); put('搬到台北', { date: day(-812), place: SPOT.taipei, category: 'home', photos: p('desk'), note: '第一個自己的房間，窗戶對著鐵軌。' });
  put('第一次出國', { date: day(-730), endDate: day(-729), place: SPOT.kyoto, category: 'trip', people: who('zhe'), photos: p('gate', 'wood'), note: '在千本鳥居走了兩小時，出來的時候腳已經不是自己的。' }); put('第一次看到雪', { date: day(-690), place: SPOT.sapporo, category: 'first', people: who('an'), photos: p('snow'), note: '小安把雪放進保溫瓶，說要帶回家。' }); put('開始做自己的遊戲', { date: day(-140), place: SPOT.taipei, category: 'make', note: '第一個能走動的方塊。' });
  if (!globalThis.crypto?.subtle) return; await makeCapsule({ title: '給明年生日的我', text: '你應該已經把主城做完了吧？', date: day(200) }, { create, sample: true, data: { sealedAt: at(-165, '22:10') } }); await makeCapsule({ title: '一年前寫的', text: '現在是凌晨兩點，剛把第一個方塊放進場景裡。\n\n如果你讀到這裡還在做這個遊戲，去吃一頓好的。如果沒有，也去吃一頓好的。', date: day(-1) }, { create, sample: true, data: { sealedAt: at(-366, '02:14') } });
}
