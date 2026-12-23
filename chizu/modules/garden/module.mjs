import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { settings } from '../../core/settings.mjs';
import { P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));
export default defineModule({
  id: 'garden', name: '花園', en: 'Garden', icon: 'sprout', tint: 'matcha', group: 'life', order: 6, base: import.meta.url, desc: '植物照顧、澆水與生長紀錄', keywords: '植物 澆水 盆栽 施肥 換盆 多肉',
  tools: [
    T('add_plant', '加一盆植物', 'create', 'sprout', '把一盆植物加進花園。species 寫種類（例如 龜背芋），會自動算出多久澆一次水。', P({ name: S('叫它什麼'), species: S('種類'), place: S('放在哪裡'), since: S('哪天來的 YYYY-MM-DD') }, ['name']), { keywords: '新植物 盆栽 買了一盆', match: say('add'), inbox: inbox('add', '加進花園', 'sprout'), brief: (a) => a.name, run: run('addPlant') }),
    T('water_plant', '澆水', 'update', 'droplet', '記下植物澆過水了，下次澆水的日子會重新算。不給 name 就是今天要澆的全部澆好了。', P({ name: S('哪一盆，不填就是今天要澆的全部'), date: S('哪天澆的 YYYY-MM-DD，不填是今天') }), { keywords: '澆花 澆好了 喝水', match: say('water'), brief: (a) => a.name || '今天要澆的', preview: run('seeWater'), run: run('water') }),
    T('plants_today', '今天要澆誰', 'read', 'sprout', '今天有哪些植物要澆水；給 name 就只查那一盆下次什麼時候澆。', P({ name: S('只查這一盆') }), { keywords: '澆水 哪些植物', match: say('todayPlants'), run: run('todayPlants') }),
    T('plant_log', '記植物的照顧', 'create', 'clipboard-list', '記一筆施肥、換盆、修剪、不對勁或隨手記。', P({ name: S('哪一盆'), kind: S('做了什麼', { enum: ['feed', 'repot', 'prune', 'sick', 'note'], description: 'feed 施肥、repot 換盆、prune 修剪、sick 不對勁、note 隨手記' }), note: S('備註'), date: S('哪天 YYYY-MM-DD') }, ['name', 'kind']), { keywords: '施肥 換盆 修剪 長蟲 黃葉', match: say('log'), brief: (a) => a.name, run: run('log') })
  ],
  commands: [{ id: 'garden.add', title: '加一盆植物', icon: 'sprout', keywords: '盆栽 花園', run: () => import('./forms.mjs').then((m) => m.openPlant()) }],
  widgets: [{ id: 'garden.sill', title: '窗台', desc: '今天要澆水的植物', icon: 'sprout', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.SillBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).gardenSamples(ctx),
  onBoot() { addReminders('garden', async (range) => (await import('./tools.mjs')).reminders(range, { on: settings.peek('garden.remind', true), at: settings.peek('garden.remindAt', '08:40') })); }
});
