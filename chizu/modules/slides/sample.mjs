// 範例：一份看得出各種版型的小簡報。內容只寫查得到的常識。
import { newSlide } from './model.mjs';
export const sampleDeck = () => ({ title: '起司是怎麼變成起司的', ratio: '16:9', look: { theme: 'cream' }, trans: 'magic', target: 5, slides: [
  newSlide('cover', { title: '起司是怎麼變成起司的', sub: '從一桶牛奶，到放進櫃子裡慢慢熟', by: '五分鐘分享', notes: '先問大家：早餐吃過起司的舉手？\n今天只講四個步驟。' }),
  newSlide('steps', { title: '四個步驟', items: [{ t: '凝固', d: '加乳酸菌和凝乳酶' }, { t: '切開', d: '讓乳清流出來' }, { t: '壓緊', d: '加鹽、壓進模子' }, { t: '熟成', d: '放幾天到好幾年' }], notes: '每一步一句話帶過，重點留給最後一步。' }),
  newSlide('compare', { title: '一樣是起司，差在水分', heads: ['軟的', '硬的'], items: [{ t: '水多，很快就能吃', c: 0 }, { t: '味道溫和、好抹開', c: 0 }, { t: '莫札瑞拉、布里', c: 0 }, { t: '水少，要放比較久', c: 1 }, { t: '味道濃、可以磨成粉', c: 1 }, { t: '帕瑪森、艾曼塔', c: 1 }] }),
  newSlide('quote', { items: [{ t: '一公斤的硬起司，大約要用掉十公升牛奶。' }], notes: '停三秒，讓大家想像十瓶一公升的牛奶。' }),
  newSlide('thanks', { title: '謝謝', sub: '換你說說喜歡哪一種' })
] });
