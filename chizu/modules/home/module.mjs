import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { L, N, P, S, T, kit } from './life/tool.mjs';

const { run, say } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));
export default defineModule({
  id: 'home', name: '家務', en: 'Home', icon: 'house', tint: 'sea', group: 'life', order: 8, base: import.meta.url, desc: '輪流做的家事與家裡的大小事', keywords: '家事 打掃 家庭 帳單 水電 濾網 維修 Wi-Fi 垃圾',
  tools: [
    T('add_chore', '加家事', 'create', 'house', '加一件固定要做的家事。title 可以直接寫「每兩週洗廁所」「每週一四倒垃圾」，會自己讀出多久一次。who 給兩個以上的名字就會輪流。', P({ title: S('做什麼'), every_days: N('幾天一次'), who: L('誰做', { type: 'string' }) }, ['title']), { keywords: '打掃 輪流 每週', match: say('add'), brief: (a) => a.title, run: run('addChore') }),
    T('chore_done', '家事做好了', 'update', 'check', '記下一件家事做好了，下次的日子重新算，並輪到下一個人。', P({ name: S('哪一件'), who: S('誰做的，不填就是輪到的人') }, ['name']), { keywords: '倒垃圾了 洗好了 拖完地', match: say('done'), brief: (a) => a.name, preview: run('seeChore'), run: run('choreDone') }),
    T('chores_today', '今天的家事', 'read', 'list-checks', '今天有哪些家事可以做、輪到誰。給 name 就只查那一件。', P({ name: S('只查這一件') }), { keywords: '輪到誰 家務', match: say('today'), run: run('choresToday') }),
    T('home_info', '問家裡的事', 'read', 'info', '查家裡記的電話、垃圾車時間、設備型號與維修電話。Wi-Fi 只會說名稱並打開卡片，不會說出密碼。', P({ what: S('要問什麼，例如 管理室電話') }), { keywords: 'Wi-Fi 電話 垃圾車 管理室', match: say('ask'), run: run('homeInfo') }),
    T('part_changed', '濾網耗材換好了', 'update', 'fan', '記下設備的濾網、濾心等耗材已經洗好或換好。', P({ gear: S('哪一台設備'), item: S('哪一樣，例如 濾網') }, ['gear']), { keywords: '洗濾網 換濾心', match: say('part'), brief: (a) => a.gear, preview: run('seePart'), run: run('partDone') }),
    T('log_repair', '記維修', 'create', 'wrench', '記一筆設備的維修紀錄，沒有這台設備會自動加。', P({ gear: S('哪一台'), what: S('修了什麼'), cost: N('花了多少'), date: S('哪天 YYYY-MM-DD'), service: S('誰修的') }, ['gear', 'what']), { keywords: '壞了 修理 師傅', match: say('repair'), brief: (a) => a.gear, run: run('logRepair') })
  ],
  commands: [{ id: 'home.chore', title: '加一件家事', icon: 'house', keywords: '家務 打掃 輪流', run: () => import('./forms.mjs').then((m) => m.openChore()) }, { id: 'home.away', title: '出門幾天，家事先停', icon: 'luggage', keywords: '旅行 不在家', run: () => import('./forms.mjs').then((m) => m.openAway()) }],
  widgets: [{ id: 'home.chores', title: '家事', desc: '今天可以做的，點一下就是做好了', icon: 'house', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.ChoreBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).homeSamples(ctx),
  onBoot() { addReminders('home', async (range) => (await import('./tools.mjs')).reminders(range)); }
});
