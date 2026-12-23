import { samplePhotos } from '../album/samples.mjs';
import { shownOf } from '../album/data.mjs';
import { lunarFrom } from './data.mjs';

export async function keepsakeSamples(ctx) {
  const { create, day } = ctx, pics = await samplePhotos(ctx), p = (k) => (pics[k] ? [{ blobId: shownOf(pics[k]) }] : []), put = (title, data) => create('anniversary', { title, remind: [0, 1], big: true, ...data });
  put('和小安在一起', { type: 'love', date: day(-1203), count: 'since', first: true, photo: p('two'), style: 'full', color: 'strawberry', note: '那天下雨，傘只有一把。', pinned: true, shots: pics.sea ? [{ id: 's1', year: +day(0).slice(0, 4), blobId: shownOf(pics.sea), note: '' }] : [] });
  put('橘子來家裡', { type: 'pet', date: day(-389), count: 'since', first: true, photo: p('cat'), style: 'ticket', color: 'caramel', note: '第一晚躲在鞋櫃後面。' }); const born = `1968-${day(23).slice(5)}`;
  put('媽媽的生日', { type: 'birthday', date: born, lunar: lunarFrom(born), count: 'next', style: 'calendar', color: 'red', photo: [], big: false }); put('搬進現在的家', { type: 'home', date: day(-812), count: 'since', photo: p('wood'), style: 'film', color: 'matcha' });
}
