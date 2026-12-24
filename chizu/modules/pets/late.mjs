// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { B, N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));

export const tools = [
  T('add_pet_record', '記寵物的紀錄', 'create', 'paw-print', '記一筆寵物的疫苗、驅蟲、看診、用藥、體重、美容或觀察。疫苗和驅蟲會照常見間隔先排下次，獸醫說的日子請填 next。', P({ pet: S('哪一隻的名字'), kind: S('哪一種', { enum: ['vaccine', 'deworm', 'visit', 'med', 'weight', 'groom', 'note'] }), title: S('名稱，例如 三合一、體外驅蟲'), date: S('哪天 YYYY-MM-DD，不填是今天'), next: S('下次 YYYY-MM-DD'), weight: N('公斤，記體重時填'), note: S('備註、醫師說的'), clinic: S('在哪裡'), cost: N('花費'), book: B('花費也記進帳本') }, ['kind']), { keywords: '疫苗 驅蟲 體重 看獸醫 洗澡', match: say('record'), brief: (a) => [a.pet, a.title || (a.weight && `${a.weight} 公斤`)].filter(Boolean).join(' '), run: run('addPetRecord') }),
  T('pet_info', '問寵物的資料', 'read', 'paw-print', '寵物幾歲、多重、吃什麼、不能吃什麼、獸醫電話、下次疫苗或驅蟲是什麼時候。', P({ pet: S('哪一隻，不填就是全部') }), { keywords: '幾歲 體重 下次疫苗 獸醫電話', match: say('info'), run: run('petInfo') }),
  T('pet_done', '勾寵物今天的事', 'update', 'check', '餵過了、散步了、吃藥了。what 是哪一件，不填就勾下一件還沒做的。', P({ pet: S('哪一隻'), what: S('哪一件，例如 早餐、散步、清貓砂') }), { tick: true, keywords: '餵了 遛狗 清貓砂 吃藥', match: say('done'), brief: (a) => [a.pet, a.what].filter(Boolean).join(' '), preview: run('seeDone'), run: run('petDone') }),
  T('add_pet', '加一隻寵物', 'create', 'paw-print', '幫新成員做一本護照。', P({ name: S('名字'), kind: S('是什麼', { enum: ['cat', 'dog', 'rabbit', 'bird', 'mouse', 'fish', 'turtle', 'other'] }), breed: S('品種'), born: S('生日 YYYY-MM-DD') }, ['name']), { keywords: '新成員 領養', match: say('add'), brief: (a) => a.name, run: run('addPet') }),
  T('pet_supplies', '寵物用品還剩多少', 'read', 'package', '飼料、貓砂、罐頭大約還可以用幾天、家裡還有幾包。', P({ name: S('哪一樣，不填就是全部') }), { keywords: '飼料 貓砂 罐頭 存量 還剩', match: say('stock'), brief: (a) => a.name || '全部', run: run('petSupplies') }),
  T('update_pet_supply', '更新寵物用品', 'update', 'package-open', '開了新的一包、買了幾包，或重新數過手邊還剩幾個。', P({ name: S('哪一樣，例如 貓砂、咪咪的飼料'), opened: B('開了新的一包'), bought: N('買了幾個'), left: N('手邊還剩幾個') }, ['name']), { keywords: '開了一包 買了 補貨', match: say('restock'), brief: (a) => [a.name, a.opened && '開了新的', a.bought && `買了 ${a.bought}`].filter(Boolean).join(' '), preview: run('seeSupply'), run: run('updateSupply') }),
  T('add_pet_supply', '記寵物用品', 'create', 'package', '記一樣會用完的東西，之後會算還能用幾天、快沒了提醒。一包用好幾天的填 lasts，一天用幾個的填 per_day。', P({ name: S('名稱，例如 貓飼料 3 公斤'), kind: S('種類', { enum: ['food', 'can', 'litter', 'pad', 'treat', 'health', 'clean', 'other'] }), pet: S('給哪一隻，大家一起用就不填'), lasts: N('一包大約幾天'), per_day: N('一天用幾個'), stock: N('還沒開的有幾包，或手邊有幾個'), opened: S('現在這包哪天開的 YYYY-MM-DD') }, ['name']), { keywords: '飼料 貓砂 罐頭 可以吃幾天', match: say('supply'), brief: (a) => a.name, run: run('newSupply') })
];
