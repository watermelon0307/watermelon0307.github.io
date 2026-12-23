// 生活與時間：01～10
import { store } from '../../core/store.mjs';
import { template, n, daily, weekly, iff, write, part, parts, save, tell, openNote, soft, V, DAY } from './kit.mjs';

const others = () => { try { return store.all('flow', { archived: false }).map((f) => ({ v: f.id, label: f.title || '未命名的自動化' })); } catch { return []; } };
const BILLS = '繳|帳單|電費|水費|瓦斯|電話費|房租|信用卡|保險|學費|稅';

export const LIFE = [
  template({
    id: 'good-morning', no: 1, title: '早安芝芝', sub: '生成每日晨間簡報', desc: '每天早上把天氣、行程和待辦寫成一份簡報，打開就知道今天要做什麼。', group: 'life', icon: 'sun', official: true,
    vars: [V.time('07:00'), V.place(), V.folder(), { id: 'aloud', label: '同時唸給我聽', type: 'toggle', default: false }],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('calendar', 'calendar.get_events', '讀取今天的行程', { range: 'today' }), n('weather', 'weather.forecast', '查今天的天氣', { place: v.place, days: 1 }, [], soft), n('tasks', 'tasks.get_pending', '讀取今天的待辦', { scope: 'today' }),
      n('brief', 'ai.generate', '寫晨間簡報', write('寫一份晨間簡報。第一行用一句話說今天的重點；接著依序寫最重要的事、行程、待辦。快到期和過期的待辦放最上面，天氣只說要注意什麼。', parts(part('天氣', '{{weather.text}}'), part('今天的行程', '{{calendar.text}}'), part('今天的待辦', '{{tasks.text}}'))), ['calendar', 'weather', 'tasks']),
      n('note', 'note.create', '存成筆記', save(`晨間簡報 ${DAY}`, '{{brief.text}}', v, { tags: ['晨間簡報'] }), 'brief'),
      n('notify', 'notification.send', v.aloud ? '唸給我聽' : '通知我', v.aloud ? tell('早安', '{{brief.text}}', openNote(), 'voice') : tell('早安，今天的簡報好了', '{{calendar.count}} 個行程、{{tasks.count}} 件待辦', openNote()), 'note')
    ] })
  }),
  template({
    id: 'good-night', no: 2, title: '晚安芝芝', sub: '整理明日行程', desc: '睡前看一眼明天有什麼、今天還剩什麼，順便知道明天要不要帶傘。', group: 'life', icon: 'moon', official: true,
    vars: [V.time('21:30'), V.place(), V.folder()],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('calendar', 'calendar.get_events', '讀取明天的行程', { range: 'tomorrow' }), n('tasks', 'tasks.get_pending', '讀取今天沒做完的', { scope: 'today' }), n('weather', 'weather.forecast', '查明天的天氣', { place: v.place, days: 2 }, [], soft),
      n('brief', 'ai.generate', '整理明天要注意的', write('寫一份睡前整理，語氣平靜。先寫明天第一個行程幾點開始、幾點該出門，再列明天的行程，最後列今天沒做完、建議移到明天的事。天氣只說明天要不要帶傘、會不會冷。', parts(part('明天的行程', '{{calendar.text}}'), part('明天的天氣', '{{weather.forecast[1].title}}，降雨機率 {{weather.forecast[1].rain}}%'), part('今天沒做完的', '{{tasks.text}}'))), ['calendar', 'tasks', 'weather']),
      n('note', 'note.create', '存成筆記', save(`明日整理 ${DAY}`, '{{brief.text}}', v), 'brief'), n('notify', 'notification.send', '通知我', tell('明天的行程整理好了', '明天有 {{calendar.count}} 個行程，今天還剩 {{tasks.count}} 件', openNote()), 'note')
    ] })
  }),
  template({
    id: 'weekly-plan', no: 3, title: '每週計畫', sub: '生成下週安排草稿', desc: '週末把下週的行程、還沒做完的事和空檔放在一起，排成一份計畫草稿。', group: 'life', icon: 'calendar-days',
    vars: [V.day(7), V.time('20:00'), V.folder()],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('calendar', 'calendar.get_events', '讀取下週的行程', { range: 'next7' }), n('tasks', 'tasks.get_pending', '讀取還沒做完的待辦', { scope: 'all' }), n('slots', 'calendar.free_slots', '找下週的空檔', { range: 'next7', minutes: 60 }),
      n('plan', 'ai.generate', '排下週計畫', write('排一份下週計畫草稿。先列最重要的三件事，再依日期寫每天適合做什麼；要避開已經有的行程，把需要專心的事放進空檔，每天留一點空白。', parts(part('下週的行程', '{{calendar.text}}'), part('還沒做完的待辦', '{{tasks.text}}'), part('空檔', '{{slots.text}}'))), ['calendar', 'tasks', 'slots']),
      n('note', 'note.create', '存成草稿', save(`下週計畫 ${DAY}`, '{{plan.text}}', v, { tags: ['週計畫'] }), 'plan'), n('notify', 'notification.send', '通知我', tell('下週計畫草稿好了', '{{calendar.count}} 個行程、{{tasks.count}} 件待辦', openNote()), 'note')
    ] })
  }),
  template({
    id: 'task-follow', no: 4, title: '任務追蹤', sub: '確認指定任務進度', desc: '每天固定時間看一個專案還有幾件沒做、幾件已經過期，有剩才提醒。', group: 'life', icon: 'list-checks',
    vars: [V.project('追蹤哪個專案'), V.time('17:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('tasks', 'tasks.get_pending', '讀取還沒做完的', { scope: 'all', projectId: v.project || '' }), n('check', 'logic.if', '如果還有沒做完的', iff('{{tasks.count}}', 'gt', 0), 'tasks'),
      n('notify', 'notification.send', '告訴我進度', tell('還有 {{tasks.count}} 件沒做完', '其中 {{tasks.overdue | count}} 件已經過期\n{{tasks.text}}', '#/tasks'), 'check:true')
    ] })
  }),
  template({
    id: 'birthdays', no: 5, title: '生日提醒', sub: '提醒重要生日', desc: '聯絡人的生日快到時提前告訴你，留時間準備。', about: '生日寫在聯絡人的資料裡。還沒有聯絡人時不會打擾你。', group: 'life', icon: 'cake',
    vars: [V.number('days', '提早幾天', 7, { max: 60 }), V.time('09:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('birthdays', 'people.birthdays', '看快到的生日', { days: Number(v.days) }), n('check', 'logic.if', '如果有人快生日', iff('{{birthdays.count}}', 'gt', 0), 'birthdays'),
      n('notify', 'notification.send', '提醒我', tell('有人快生日了', '{{birthdays.text}}'), 'check:true')
    ] })
  }),
  template({
    id: 'bills', no: 6, title: '帳單助手', sub: '到期前提醒繳費', desc: '從待辦裡挑出繳費類的事，到期前幾天開始提醒。', about: '把帳單記成待辦並寫上期限，例如「繳電費 1/15」。名稱裡有「繳、帳單、房租、信用卡」這些字就會認得，也可以改成自己的字。', group: 'life', icon: 'receipt',
    vars: [V.number('days', '到期前幾天開始提醒', 3, { max: 30 }), { id: 'words', label: '怎麼認出帳單', type: 'text', default: BILLS, required: true, hint: '用直線分開，名稱裡有其中一個就算。' }, V.time('09:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('tasks', 'tasks.get_pending', '讀取全部待辦', { scope: 'all', limit: 200 }),
      n('bills', 'data.filter', '挑出快到期的帳單', { list: '{{tasks.pending}}', conditions: { op: 'and', rules: [{ left: '{{item.title}}', op: 'matches', right: v.words }, { left: '{{item.due}}', op: 'filled' }, { left: '{{item.due}}', op: 'before', right: `{{current_date + ${Number(v.days) + 1}}}` }] } }, 'tasks'),
      n('check', 'logic.if', '如果有要繳的', iff('{{bills.count}}', 'gt', 0), 'bills'), n('notify', 'notification.send', '提醒我繳費', tell('有 {{bills.count}} 筆快到期了', '{{bills.text}}', '#/tasks'), 'check:true')
    ] })
  }),
  template({
    id: 'subscriptions', no: 7, title: '訂閱雷達', sub: '提醒服務續費', desc: '訂閱快扣款時先告訴你，不想續的還來得及取消。', group: 'life', icon: 'credit-card',
    vars: [V.number('days', '提早幾天', 3, { max: 30 }), V.time('10:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('subs', 'subs.renewals', '看快扣款的訂閱', { days: Number(v.days) }), n('check', 'logic.if', '如果有要扣款的', iff('{{subs.count}}', 'gt', 0), 'subs'), n('notify', 'notification.send', '提醒我', tell('{{subs.count}} 個訂閱快扣款了', '{{subs.text}}'), 'check:true')
    ] })
  }),
  template({
    id: 'packing', no: 8, title: '出門準備', sub: '根據日程生成攜帶清單', desc: '有寫地點的行程開始前，依行程和天氣列出要帶的東西。', group: 'life', icon: 'briefcase',
    vars: [{ id: 'before', label: '提早多久', type: 'duration', default: 60, required: true }, V.place()],
    steps: (v) => ({ trigger: { type: 'event.start', beforeMinutes: Number(v.before) }, nodes: [
      n('check', 'logic.if', '如果要出門', iff('{{trigger.location}}', 'filled')), n('weather', 'weather.forecast', '查今天的天氣', { place: v.place, days: 1 }, 'check:true', soft),
      n('list', 'ai.generate', '列出要帶的東西', write('依這個行程和天氣列出要帶的東西，寫成打勾清單，最多八項。每項後面用括號簡短說明原因。只列這個行程用得到的，不要列手機、錢包這種一定會帶的。', parts(part('行程', '{{trigger.title}}\n時間 {{trigger.startAt | date:"HH:mm"}}\n地點 {{trigger.location}}'), part('天氣', '{{weather.text}}'))), 'weather'),
      n('notify', 'notification.send', '通知我', tell('準備出門：{{trigger.title}}', '{{list.text}}', '#/calendar'), 'list')
    ] })
  }),
  template({
    id: 'shopping', no: 9, title: '購物整理', sub: '合併重複購物事項', desc: '把購物專案裡重複的東西合在一起，排成一張好拿的清單。', about: '把要買的東西記成待辦，放在同一個專案（例如「購物」）裡。', group: 'life', icon: 'shopping-cart',
    vars: [V.project('購物清單在哪個專案', '例如「購物」。', true), V.day(6), V.time('10:00')],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('tasks', 'tasks.get_pending', '讀取要買的東西', { scope: 'all', projectId: v.project, limit: 200 }), n('check', 'logic.if', '如果有要買的', iff('{{tasks.count}}', 'gt', 0), 'tasks'), n('unique', 'data.dedupe', '合併重複的', { list: '{{tasks.pending}}', by: 'title', like: true }, 'check:true'),
      n('list', 'ai.generate', '排成購物清單', write('整理成購物清單：依賣場分區（生鮮、乾貨、日用品、其他），每項寫成打勾清單，同樣的東西寫在一起並加上數量。', '{{unique.items | list}}'), 'unique'),
      n('note', 'note.create', '存成筆記', save(`購物清單 ${DAY}`, '{{list.text}}', {}, { tags: ['購物'] }), 'list'), n('notify', 'notification.send', '通知我', tell('購物清單好了', '{{unique.count}} 樣東西，合併了 {{unique.removed | count}} 個重複的', openNote()), 'note')
    ] })
  }),
  template({
    id: 'holiday', no: 10, title: '假期模式', sub: '暫停非必要提醒', desc: '放假那幾天自動暫停你選的自動化，收假當天再全部打開。', about: '放假前挑好要暫停的自動化。中間想提早恢復，到「我的工作流」打開就好。芝芝要在開始和結束那兩天打開過，才會準時切換。', group: 'life', icon: 'plane',
    vars: [{ id: 'from', label: '哪天開始', type: 'date', required: true }, { id: 'to', label: '哪天恢復', type: 'date', required: true }, { id: 'flows', label: '要暫停哪些', type: 'multi', required: true, options: others }],
    steps: (v) => ({ mode: 'auto', trigger: { type: 'once', at: v.from ? `${v.from}T00:05:00` : '' }, nodes: [
      n('stopall', 'logic.foreach', '每一條都暫停', { list: v.flows || [], max: 100 }), n('pause', 'tool.pause_workflow', '暫停', { workflow: '{{item}}' }, [], { parent: 'stopall', ...soft }),
      n('hello', 'notification.send', '告訴我開始了', tell('假期模式開始', `暫停了 {{stopall.count}} 條自動化，${v.to || '收假'}會自動恢復`, '#/flow/list'), 'stopall'), n('wait', 'logic.wait', '等到收假', { mode: 'until', until: v.to ? `${v.to}T07:00:00` : '' }, 'hello'),
      n('startall', 'logic.foreach', '每一條都恢復', { list: v.flows || [], max: 100 }, 'wait'), n('resume', 'tool.enable_workflow', '重新啟用', { workflow: '{{item}}' }, [], { parent: 'startall', ...soft }), n('back', 'notification.send', '告訴我恢復了', tell('假期結束', '{{startall.count}} 條自動化已經重新打開', '#/flow/list'), 'startall')
    ] })
  })
];
