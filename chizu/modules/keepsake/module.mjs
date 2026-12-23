import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { B, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));
const type = S('種類', { enum: ['love', 'birthday', 'wedding', 'pet', 'home', 'start', 'miss', 'other'], description: 'love 在一起、birthday 生日、wedding 結婚、pet 寵物來的那天、home 搬家入住、start 開始做某件事、miss 想念的人、other 其他' });

export default defineModule({
  id: 'keepsake', name: '紀念冊', en: 'Keepsake', icon: 'heart', tint: 'strawberry', group: 'small', order: 18, base: import.meta.url, desc: '重要的日子與它的樣子', keywords: '紀念日 紀念 生日 在一起 結婚 寵物 農曆',
  // 倒數管「還有幾天要到」，紀念冊管「這個日子長什麼樣子」：一個日子一頁，有照片、有樣式、每年再加一張。聯絡人的生日直接讀，不另存一份。
  kinds: [{ kind: 'anniversary', name: '紀念日', icon: 'heart', color: 'strawberry', route: (o) => '#/keepsake/' + o.id, when: (o) => o.date || null, text: (o) => [o.title, o.note].filter(Boolean).join('\n'), defaults: { date: null, type: 'other', count: 'since', first: false, lunar: null, photo: [], style: 'full', remind: [0, 1], big: false, note: '', shots: [], personId: null } }],
  tools: [
    T('add_anniversary', '加進紀念冊', 'create', 'heart', '在紀念冊加一個重要的日子：在一起、結婚、生日、寵物來的那天、搬家…。date 是那天的日期（YYYY-MM-DD，生日就是出生那天）。lunar=true 表示每年照農曆過。', P({ title: S('名稱'), date: S('日期 YYYY-MM-DD'), type, lunar: B('照農曆過'), note: S('一句話') }, ['title', 'date']), { keywords: '紀念日 在一起 結婚 寵物', match: say('add'), brief: (a) => `把「${a.title}」加進紀念冊`, run: run('add') }),
    T('list_anniversaries', '看紀念日', 'read', 'heart', '看紀念冊裡的日子：在一起第幾天、下一個紀念日還有多久。', P({ title: S('哪一個，空白就是全部') }), { keywords: '在一起幾天 第幾天 紀念日', match: say('list'), run: run('list') })
  ],
  commands: [{ id: 'keepsake.add', title: '加一個紀念日', icon: 'heart', keywords: '生日 在一起 結婚 寵物', run: () => go('#/keepsake?add=1') }],
  widgets: [{ id: 'keepsake.day', title: '重要的日子', desc: '最近的那一個，或你固定的', icon: 'heart', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.Day) }],
  samples: async (ctx) => (await import('./samples.mjs')).keepsakeSamples(ctx),
  onBoot() { addReminders('keepsake', async (range) => (store.all('anniversary', { archived: false }).some((a) => a.remind?.length || a.big) ? (await import('./data.mjs')).reminders(range) : [])); }
});
