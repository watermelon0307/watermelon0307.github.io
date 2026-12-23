import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { B, N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs'));
export default defineModule({
  id: 'things', name: '收納盒', en: 'Things', icon: 'package', tint: 'cocoa', group: 'life', order: 5, base: import.meta.url, desc: '東西放哪裡、保固到什麼時候', keywords: '收納 物品 保固 位置 借出 搬家 盒子 說明書',
  tools: [
    T('where_is', '東西在哪', 'read', 'package', '問一樣東西收在家裡哪裡，或某個櫃子、盒子裡有什麼。', P({ name: S('東西或地方的名稱') }, ['name']), { keywords: '放在哪 找不到 收在哪裡', match: say('whereIs'), brief: (a) => a.name, run: run('whereIs') }),
    T('put_thing', '記下放在哪', 'create', 'package', '記下東西收在家裡哪個地方。where 寫得到多細就多細，例如「書房的右邊抽屜」；沒有的地方會自動建好。已經記過的東西會改成新的位置。', P({ what: S('哪些東西，可以一次很多樣'), where: S('放在哪裡') }, ['what', 'where']), { keywords: '收好 放到 擺在', match: say('put'), inbox: inbox('put', '記下放在哪', 'package'), brief: (a) => `${a.what} → ${a.where}`, run: run('put') }),
    T('lend_thing', '記借出去的東西', 'create', 'hand-heart', '記一筆借還：借給別人，或 borrowed=true 代表跟別人借來的。不是借錢。', P({ name: S('什麼東西'), who: S('對方是誰'), due: S('說好哪天還 YYYY-MM-DD'), borrowed: B('是跟別人借來的') }, ['name', 'who']), { keywords: '借給 跟誰借', match: say('lend'), brief: (a) => `${a.name}（${a.who}）`, run: run('lendOut') }),
    T('return_thing', '東西還了', 'update', 'check', '借出或借來的東西已經還了。', P({ name: S('什麼東西') }, ['name']), { keywords: '還我了 還回來', match: say('back'), brief: (a) => a.name, preview: run('seeReturn'), run: run('returned') }),
    T('lent_things', '看借出的東西', 'read', 'hand-heart', '現在有哪些東西借給別人，或跟別人借的。', P({}), { keywords: '借出 誰借走', match: say('lentList'), run: run('lentList') }),
    T('add_warranty', '記保固', 'create', 'shield-check', '記一樣東西的保固。until 給到期日，或給 months 從買的那天算。', P({ name: S('什麼東西'), until: S('保固到 YYYY-MM-DD'), months: N('保固幾個月'), bought: S('買的日期 YYYY-MM-DD'), price: N('價格'), shop: S('哪裡買的') }, ['name']), { keywords: '保固書 保證書 購買證明', match: say('addWarranty'), inbox: inbox('addWarranty', '記成保固', 'shield-check'), brief: (a) => a.name, run: run('addWarranty') }),
    T('warranty_left', '查保固', 'read', 'shield-check', '某樣東西的保固還有多久，或列出還在保固的東西。', P({ name: S('只查這一樣') }), { keywords: '保固到什麼時候 快到期', match: say('warranty'), run: run('warranty') })
  ],
  commands: [
    { id: 'things.put', title: '放東西', icon: 'package', keywords: '收納 記位置', run: () => import('./pick.mjs').then((m) => m.openPut()) },
    { id: 'things.find', title: '找東西放在哪', icon: 'search', keywords: '收納 位置', run: () => go('#/things') },
    { id: 'things.labels', title: '印收納盒的 QR 標籤', icon: 'qr-code', keywords: '標籤 盒子', run: () => import('./labels.mjs').then((m) => m.openLabels()) }
  ],
  widgets: [{ id: 'things.where', title: '東西放哪', desc: '打幾個字就知道在哪', icon: 'package', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.WhereBox) }],
  samples: async (ctx) => (await import('./samples.mjs')).thingsSamples(ctx),
  onBoot() { addReminders('things', async (range) => (await import('./tools.mjs')).reminders(range, { on: settings.peek('things.remind', true), at: settings.peek('things.remindAt', '10:10') })); }
});
