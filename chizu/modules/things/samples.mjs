// 第一次打開看得到的範例：四個地方、十幾樣東西、三個保固、兩筆借還。
import { store } from '../../core/store.mjs';
import { pathText, places, things } from './data.mjs';
import { catOf } from './words.mjs';

export function thingsSamples({ day }) {
  store.tx('收納範例', () => {
    let no = 0; const at = (title, inside, level, color) => places.add({ title, inside, level, order: no, color: color || null, ...(level === 'box' && { no: ++no }) }, { sample: true, label: '範例' }).id;
    const put = (where, list) => { for (const x of list) { const [title, qty = 1, unit = '', more] = [].concat(x); things.add({ title, qty, unit, cat: catOf(title), placeId: where, where: where ? pathText(where) : '', ...more }, { sample: true, label: '範例' }); } };
    const living = at('客廳', null, 'room'), bed = at('臥室', null, 'room'), study = at('書房', null, 'room'), deck = at('陽台', null, 'room');
    const tv = at('電視櫃', living, 'spot'), cables = at('線材盒', tv, 'box', 'sea'), top = at('衣櫃上層', bed, 'spot'), season = at('換季收納箱', top, 'box', 'taro'), drawer = at('右邊抽屜', study, 'spot'), shelf = at('書架', study, 'spot'), kit = at('工具箱', deck, 'box', 'cheese');
    put(cables, [['HDMI 線', 2, '條'], ['延長線', 1, '條'], ['USB C 充電線', 3, '條']]); put(tv, [['三號電池', 8, '顆'], '遙控器', '手電筒']); put(season, [['厚棉被', 2, '條'], '羽絨外套', '毛毯']); put(top, ['行李箱', '電風扇']);
    put(drawer, [['護照', 1, '本', { note: '兩本在同一個封套' }], '印章', '備用鑰匙', ['存摺', 3, '本']]); put(shelf, [['小王子', 1, '本', { lentTo: '小安', lentWay: 'out', lentAt: day(-18), lentDue: day(3) }]]); put(kit, ['電鑽', '捲尺', '螺絲起子組', '膠帶']);
    put(living, [['吸塵器', 1, '', { bought: day(-706), until: day(24), price: 12900, shop: '全國電子', serial: 'VC-2041-88731' }], ['除濕機', 1, '', { bought: day(-210), until: day(885), price: 9490, shop: '燦坤' }]]); put(study, [['筆記型電腦', 1, '', { bought: day(-420), until: day(675), price: 38900 }]]);
    put(null, [['折疊梯', 1, '', { lentTo: '樓下陳太太', lentWay: 'in', lentAt: day(-2) }]]);
  });
}
