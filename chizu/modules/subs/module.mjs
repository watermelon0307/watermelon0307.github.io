import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }),
  N = (title, extra) => ({ type: 'number', title, ...extra }),
  P = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
const run = (name) => async (a, ctx) => (await import('./tools.mjs'))[name](a, ctx),
  say = (name) => async (t, ctx) => (await import('../ledger/match.mjs'))[name](t, ctx),
  CYCLE = S('多久扣一次', { enum: ['week', 'month', 'quarter', 'half', 'year'] });

export default defineModule({
  id: 'subs',
  name: '訂閱簿',
  en: 'Subscriptions',
  icon: 'repeat',
  tint: 'caramel',
  group: 'small',
  order: 16,
  base: import.meta.url,
  desc: '每個月自動扣款的有哪些',
  keywords: '訂閱 會員 扣款',
  commands: [{ id: 'subs.new', title: '新增訂閱', icon: 'repeat', keywords: '會員 月費 扣款', run: () => go('#/subs?new=1') }],
  tools: [
    {
      name: 'add_subscription',
      title: '新增訂閱',
      perm: 'create',
      icon: 'repeat',
      keywords: '會員 月費 年費 自動扣款 試用',
      desc: '把會自動扣款的服務記進訂閱簿。試用中的要填 trial_until（試用最後一天）。',
      params: P(
        {
          title: S('服務名稱'),
          amount: N('一次扣多少', { minimum: 0 }),
          currency: S('幣別代號，不填是台幣'),
          cycle: CYCLE,
          next: S('下次扣款 YYYY-MM-DD'),
          trial_until: S('試用到哪天 YYYY-MM-DD'),
          account: S('用哪個帳戶或哪張卡付'),
          category: S('分類'),
          remind_days: N('提前幾天提醒', { minimum: 0, maximum: 30 }),
          note: S('備註')
        },
        ['title']
      ),
      brief: (a) => [a.title, a.amount].filter((x) => x !== undefined).join(' '),
      match: say('subscribe'),
      run: run('add')
    },
    {
      name: 'list_subscriptions',
      title: '看訂閱',
      perm: 'read',
      icon: 'repeat',
      keywords: '有哪些訂閱 一個月多少',
      desc: '現在有哪些訂閱、平均一個月與一年花多少、下次什麼時候扣。',
      params: P({}),
      match: say('listSubs'),
      run: run('list')
    },
    {
      name: 'update_subscription',
      title: '改訂閱',
      perm: 'update',
      icon: 'pencil',
      keywords: '漲價 想取消 停掉 改日期',
      desc: '改一個訂閱：漲價了填 amount，想取消填 wants_out，已經取消填 state=off。這裡只改紀錄，不會真的替使用者去取消。',
      params: P(
        {
          title: S('服務名稱'),
          amount: N('新的金額', { minimum: 0 }),
          cycle: CYCLE,
          next: S('下次扣款 YYYY-MM-DD'),
          trial_until: S('試用到哪天 YYYY-MM-DD'),
          state: S('on 使用中、trial 試用中、off 已停', { enum: ['on', 'trial', 'off'] }),
          wants_out: { type: 'boolean', title: '想取消' },
          new_title: S('新名稱')
        },
        ['title']
      ),
      brief: (a) => a.title,
      preview: async (a) => (await import('./tools.mjs')).preview(a),
      match: say('resub'),
      run: run('update')
    },
    {
      name: 'remove_subscription',
      title: '刪掉訂閱',
      perm: 'delete',
      icon: 'trash-2',
      keywords: '刪除',
      desc: '從訂閱簿刪掉一筆紀錄。使用者只是取消了服務時，用 update_subscription 標成已停比較好。',
      params: P({ title: S('服務名稱') }, ['title']),
      brief: (a) => a.title,
      preview: async (a) => (await import('./tools.mjs')).beforeRemove(a),
      run: run('remove')
    }
  ]
});
