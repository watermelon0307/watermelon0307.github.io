import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));
export default defineModule({
  id: 'pets', name: '寵物', en: 'Pets', icon: 'paw-print', tint: 'caramel', group: 'life', order: 7, base: import.meta.url, desc: '毛孩的飲食、就醫、疫苗與照片', keywords: '貓 狗 疫苗 驅蟲 體重 獸醫 毛孩 走失',
  tools: [
    T('add_pet_record', '記寵物的紀錄', 'create', 'paw-print', '記一筆寵物的疫苗、驅蟲、看診、用藥、體重、美容或觀察。疫苗和驅蟲會照常見間隔先排下次，獸醫說的日子請填 next。', P({ pet: S('哪一隻的名字'), kind: S('哪一種', { enum: ['vaccine', 'deworm', 'visit', 'med', 'weight', 'groom', 'note'] }), title: S('名稱，例如 三合一、體外驅蟲'), date: S('哪天 YYYY-MM-DD，不填是今天'), next: S('下次 YYYY-MM-DD'), weight: N('公斤，記體重時填'), note: S('備註、醫師說的'), clinic: S('在哪裡'), cost: N('花費') }, ['kind']), { keywords: '疫苗 驅蟲 體重 看獸醫 洗澡', match: say('record'), brief: (a) => [a.pet, a.title || (a.weight && `${a.weight} 公斤`)].filter(Boolean).join(' '), run: run('addPetRecord') }),
    T('pet_info', '問寵物的資料', 'read', 'paw-print', '寵物幾歲、多重、吃什麼、不能吃什麼、獸醫電話、下次疫苗或驅蟲是什麼時候。', P({ pet: S('哪一隻，不填就是全部') }), { keywords: '幾歲 體重 下次疫苗 獸醫電話', match: say('info'), run: run('petInfo') }),
    T('pet_done', '勾寵物今天的事', 'update', 'check', '餵過了、散步了、吃藥了。what 是哪一件，不填就勾下一件還沒做的。', P({ pet: S('哪一隻'), what: S('哪一件，例如 早餐、散步、清貓砂') }), { keywords: '餵了 遛狗 清貓砂 吃藥', match: say('done'), brief: (a) => [a.pet, a.what].filter(Boolean).join(' '), preview: run('seeDone'), run: run('petDone') }),
    T('add_pet', '加一隻寵物', 'create', 'paw-print', '幫新成員做一本護照。', P({ name: S('名字'), kind: S('是什麼', { enum: ['cat', 'dog', 'rabbit', 'bird', 'mouse', 'fish', 'turtle', 'other'] }), breed: S('品種'), born: S('生日 YYYY-MM-DD') }, ['name']), { keywords: '新成員 領養', match: say('add'), brief: (a) => a.name, run: run('addPet') })
  ],
  commands: [{ id: 'pets.record', title: '記寵物的疫苗、體重或看診', icon: 'paw-print', keywords: '毛孩 驅蟲', run: async () => { const [d, f] = await Promise.all([import('./data.mjs'), import('./forms.mjs')]), p = d.lastSeen(); return p ? f.openRecord(p.id) : f.openPet(); } }],
  widgets: [{ id: 'pets.today', title: '毛孩今天', desc: '餵食、散步、吃藥', icon: 'paw-print', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.PetBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).petsSamples(ctx),
  onBoot() { addReminders('pets', async (range) => (await import('./tools.mjs')).reminders(range)); }
});
