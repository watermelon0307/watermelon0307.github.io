import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { petTools, petReminders, petIn } from './tools.mjs';

const css = () => loadCSS(new URL('./style.css', import.meta.url).href), record = (o) => Promise.all([import('./forms.mjs'), css()]).then(([m]) => m.openRecord(o)), W = (id, title, desc, icon, sizes, more) => ({ id: 'pets.' + id, title, desc, icon, sizes, ...more, load: () => Promise.all([import('./widgets.mjs'), css()]).then(([m]) => m[id]) });
const K = (kind, name, icon, route, defaults, more) => ({ kind, name, icon, color: 'sea', private: true, noSearch: true, linkable: false, route, defaults, ...more });
export default defineModule({
  id: 'pets', name: 'Mofutopia', short: 'Mofutopia', en: 'Mofutopia', icon: 'paw-print', tint: 'sea', group: 'life', order: 4, base: import.meta.url, desc: '毛茸茸的理想鄉：寵物照護與成長手帳', keywords: '寵物 貓 狗 兔子 倉鼠 鳥 疫苗 驅蟲 飼料 獸醫 體檢 mofu pet',
  // private：AI 與搜尋預設碰不到，要在「隱私與安全」打開
  kinds: [
    K('pet', '寵物', 'paw-print', (o) => '#/pets/pet/' + o.id, { nick: '', species: 'cat', breed: '', sex: '', birth: null, home: null, look: {}, passed: null }),
    K('petlog', '寵物紀錄', 'clipboard-list', (o) => '#/pets/log?d=' + (o.date || ''), { type: 'feed', date: null, time: null, value: null, what: '', note: '', photos: [] }), K('petplan', '寵物照護', 'calendar-heart', () => '#/pets/plan', { type: 'feed', times: [], every: null, next: null, paused: false }), K('petfood', '寵物食品', 'package-open', () => '#/pets/food', { form: '乾糧', left: null, total: null, petIds: [] }),
    K('petreport', '寵物體檢', 'microscope', (o) => '#/pets/report/' + o.id, { type: '血液檢查', items: [], pages: [] }), K('petmoment', '寵物手帳', 'book-heart', (o) => '#/pets/moment/' + o.id, { text: '', photos: [], stickers: [], layout: 'polaroid' }), K('petdevice', '寵物設備', 'plug', () => '#/pets/connect', { type: 'feeder', link: null, entity: '' })
  ],
  tools: petTools,
  acts: () => [{ label: '今天照護完成了嗎', icon: 'paw-print', tool: 'read_pet', args: { about: 'today' } }, { label: '下次疫苗、驅蟲', icon: 'syringe', tool: 'read_pet', args: { about: 'medical' } }, { label: '最近的體重', icon: 'scale', tool: 'read_pet', args: { about: 'weight', days: 180 } }],
  quick: [{ id: 'pet', title: '寵物紀錄', act: '記寵物', icon: 'paw-print', tint: 'sea', order: 9, tool: 'log_pet', verb: '記下來', hint: '奶油剪指甲了、餵了 30 克飼料', args: (text) => petTools[0].match(petIn(text) ? text : `寵物${text}`)?.args || { text }, run: ({ date } = {}) => record({ date }) }],
  commands: [{ id: 'pets.log', title: '記寵物', icon: 'paw-print', keywords: '餵食 體重 洗澡', run: () => record() }, { id: 'pets.card', title: '寵物緊急資訊卡', icon: 'siren', keywords: '獸醫 急診', run: () => go('#/pets/family?card=1') }, { id: 'pets.diary', title: '寫寵物手帳', icon: 'book-heart', keywords: '日記 照片', run: () => go('#/pets/moment/new') }],
  widgets: [W('pal', '寵物小屋', '像素分身、相伴天數、下一個提醒', 'paw-print', ['s', 'm', 'l'], { full: true }), W('care', '寵物照護', '今天要做的，做了就勾', 'clipboard-list', ['s', 'm', 'l'], { full: true }), W('photo', '每日一張', '每天翻出一張寵物照片', 'image', ['s', 'm'], { full: true })],
  settings: [{ id: 'pets', title: '寵物提醒', icon: 'paw-print', order: 45, cat: 'alerts', words: '餵食 疫苗 驅蟲 mofutopia', load: () => import('./settings.mjs') }],
  samples({ create, day }) {
    const p = create('pet', { title: '奶油', nick: 'Cream', species: 'cat', breed: '英國短毛貓', sex: 'f', birth: day(-820), home: day(-760), look: { fur: '#F7E3C1', fur2: '#E3C08E', belly: '#FFFBF4', pattern: 'solid', tail: 'fluffy', eye: '#E0A33E', collar: 'bell' }, nature: '黏人，怕吸塵器', toys: '老鼠布偶' }), id = p?.id || p; if (!id) return;
    for (const [type, title, time, more] of [['feed', '早餐', '08:00', { value: 30 }], ['water', '更換飲用水', '10:00'], ['litter', '清理貓砂盆', '18:00'], ['feed', '晚餐', '19:00', { value: 30 }]]) create('petplan', { petId: id, type, title, times: [time], start: day(-20), ...more }); create('petplan', { petId: id, type: 'wormin', title: '體內驅蟲', every: { n: 3, unit: 'month' }, next: day(7), ahead: 7 }); create('petplan', { petId: id, type: 'vaccine', title: '疫苗接種', every: { n: 1, unit: 'year' }, next: day(42), ahead: 7 });
    [[-80, 3.9], [-60, 4], [-40, 4.1], [-20, 4.15], [-1, 4.2]].forEach(([n, v]) => create('petlog', { petId: id, type: 'weight', date: day(n), time: '09:00', value: v })); create('petlog', { petId: id, type: 'nail', date: day(-3), time: '20:00' });
  },
  onBoot() { addReminders('pets', petReminders); return import('./cal.mjs').then((m) => m.bootCal()); }
});
