// 個人生活：記帳、買菜、收納、日誌、食譜、植物、旅行、運動、願望
import { template, el, box, from, bind, show, css, mid, on, click, go, to, open, tell, set, make, put, run, ding, iff, F, pick, link, T, V, P, record, adder, plus, first, day, close, aria } from './kit.mjs';

const SPENT = { kind: '支出', day: 'thisMonth' };
const ledger = template({ id: 'ledger', name: '日日帳', group: 'life', icon: 'wallet', color: 'matcha', main: 'spend', desc: '花了什麼，三秒記下來', words: '記帳 帳本 帳務 花費 開銷 支出 收入 預算 理財 花錢 花多少錢 花了多少 多少錢 家計 財務 消費 存錢 省錢', helper: ['小帳房', '今天花了什麼？', '你幫忙記帳和看花費。金額要問清楚，不要批評花太多。', '這個月花了多少？', '哪一類花最多？'] }, () => ({
  theme: { id: 'auto', accent: '#a9c98a', round: 'soft' },
  tables: [T('spend', '帳目', 'receipt-text', '買了什麼', [
    pick('kind', '收支', ['支出|strawberry', '收入|matcha'], { def: '支出' }), F('amount', '金額', 'currency', { required: true }), pick('cat', '分類', ['吃喝|caramel', '交通|sea', '購物|strawberry', '居家|matcha', '娛樂|taro', '學習|cheese', '醫療|cocoa', '其他|gray'], { def: '吃喝' }),
    F('day', '日期', 'date', { def: 'today' }), pick('pay', '付款方式', ['現金|gray', '信用卡|sea', '行動支付|matcha', '轉帳|taro'], { def: '現金' }), F('note', '備註')
  ], [{ title: '鮮奶茶', amount: 65, cat: '吃喝', day: day(0) }, { title: '捷運儲值', amount: 500, cat: '交通', day: day(-1), pay: '信用卡' }, { title: '衛生紙', amount: 189, cat: '居家', day: day(-3) }, { title: '薪水', kind: '收入', amount: 38000, cat: '其他', day: day(-8), pay: '轉帳' }])],
  vars: [V('budget', '每個月想花多少', 'number', 20000, true), V('cat', '看哪一類')],
  nav: { type: 'bottom', items: [{ page: 'home', label: '記一筆', icon: 'pencil-line' }, { page: 'list', label: '明細', icon: 'receipt-text' }, { page: 'stats', label: '花去哪了', icon: 'chart-pie' }] },
  pages: [
    P('home', '記一筆', 'pencil-line', [
      box('stack', { gap: 8 }, [el('stat', { label: '這個月花了', unit: '元' }, from('spend', { filter: SPENT, calc: 'sum', field: 'amount' })), el('progress', { label: '預算', max: '{{vars.budget}}', tone: 'matcha' }, from('spend', { filter: SPENT, calc: 'sum', field: 'amount' }), show('vars.budget > 0'))], css({ mt: 16 })),
      box('form', { table: 'spend', submit: '記下來' }, [
        el('segment', {}, bind('form.kind'), aria('收入還是支出')), box('grid', { cols: 2, gap: 12 }, [el('number', { label: '金額', unit: '元', min: 0 }, bind('form.amount')), el('input', { label: '買了什麼', placeholder: '鮮奶茶' }, bind('form.title'))]),
        el('options', { label: '分類', cols: 4 }, bind('form.cat')), box('fold', { title: '日期、付款方式' }, [el('date', { label: '日期' }, bind('form.day')), el('segment', { label: '付款方式' }, bind('form.pay'))])
      ], on('done', ding, tell('記好了，{{event.item.title}} {{event.item.amount}} 元'))),
      box('section', { title: '今天' }, [el('list', { title: '{{item.title}}', sub: '{{item.cat}}', meta: '{{item.amount}}', swipe: true, empty: '今天還沒有花錢' }, from('spend', { filter: { day: 'today' }, sort: [{ field: 'createdAt', dir: 'desc' }] }), click(go('one')))])
    ], { header: 'none', width: 'narrow' }),
    P('list', '明細', 'receipt-text', [el('filter', { table: 'spend', field: 'cat', all: '全部', look: 'chips' }, bind('vars.cat')), el('list', { title: '{{item.title}}', sub: '{{item.day | date:"M月D日 ddd"}}・{{item.pay}}', badge: '{{item.cat}}', meta: '{{if(item.kind == "收入", "+", "") & item.amount}}', swipe: true, empty: '這一類還沒有帳' }, from('spend', { filter: { cat: '{{vars.cat}}' }, sort: [{ field: 'day', dir: 'desc' }] }), click(go('one')))]),
    P('stats', '花去哪了', 'chart-pie', [
      box('split', { ratio: '1:1', gap: 24 }, [el('donut', { title: '這個月的分類', unit: '元' }, from('spend', { filter: SPENT, group: 'cat', calc: 'sum', field: 'amount' })), el('bar', { title: '每個月花多少', unit: '元' }, from('spend', { filter: { kind: '支出' }, group: 'day', bucket: 'month', calc: 'sum', field: 'amount' }))]),
      box('section', { title: '這個月最大的幾筆' }, [el('ranking', { title: '{{item.title}}', field: 'amount', unit: ' 元', top: 5, empty: '這個月還沒有花錢' }, from('spend', { filter: SPENT }), click(go('one')))]),
      box('section', { title: '每個月想花多少' }, [el('number', { unit: '元', min: 0 }, bind('vars.budget'), aria('每個月想花多少'), css({ w: 200 }))])
    ]),
    record('one', 'spend', '筆帳', [el('detail', { table: 'spend', record: '{{params.id}}', edit: true })])
  ],
  automations: [{ id: 'monthly', name: '月底算一次帳', desc: '每個月最後幾天提醒你看看花去哪了', flow: { trigger: { type: 'repeat', every: 'month', days: [28], time: '21:00' }, nodes: [{ id: 'look', type: 'data.query', name: '看帳目', params: { collectionId: 'table:spend', limit: 500 }, dependsOn: [] }, { id: 'tell', type: 'notification.send', name: '告訴我', params: { title: '日日帳', body: '一共記了 {{look.count}} 筆，打開看看這個月花去哪了。', channel: 'app' }, dependsOn: ['look'] }] } }]
}));

const SHELF = ['蔬果|matcha', '肉魚蛋|strawberry', '冷藏冷凍|sea', '乾貨調味|caramel', '零食飲料|cheese', '日用品|taro'];
const groceries = template({ id: 'groceries', name: '買菜清單', group: 'life', icon: 'shopping-basket', color: 'matcha', main: 'items', desc: '照貨架排好，走一圈就買齊', words: '購物 購物清單 買菜 採買 超市 清單 菜單 雜貨 補貨 全聯 市場 生鮮', helper: ['買菜夥伴', '要買什麼？', '你幫忙整理買菜清單。東西要放到對的貨架區。', '晚餐想煮咖哩，要買什麼？'] }, () => ({
  theme: { id: 'auto', accent: '#c3cf74' },
  tables: [T('items', '要買的', 'shopping-basket', '東西', [pick('shelf', '貨架', SHELF, { def: '蔬果' }), F('qty', '數量'), F('price', '大約多少錢', 'currency'), F('done', '買到了', 'check'), F('often', '常買', 'check')],
    [{ title: '番茄', shelf: '蔬果', qty: '4 顆', price: 60 }, { title: '雞蛋', shelf: '肉魚蛋', qty: '一盒', price: 95, often: true }, { title: '鮮奶', shelf: '冷藏冷凍', qty: '2 瓶', price: 180, often: true }, { title: '義大利麵', shelf: '乾貨調味', price: 65 }, { title: '洗碗精', shelf: '日用品', price: 79, done: true, often: true }])],
  vars: [V('what', '要加的東西'), V('shelf', '放哪個貨架', 'text', '蔬果')],
  pages: [
    P('home', '要買的', 'list-checks', [
      box('stack', { gap: 12 }, [el('heading', { level: 1, text: '還有 {{items.by.done.false + 0}} 樣要買' }), box('row', { gap: 8, wrap: false }, [el('input', { placeholder: '加一樣，例如 雞蛋' }, bind('vars.what'), css({ grow: true }), on('enter', run('add'))), el('button', { text: '加入', kind: 'primary' }, click(run('add')))]), el('filter', { table: 'items', field: 'shelf', look: 'chips' }, bind('vars.shelf'), aria('放到哪個貨架'))], css({ mt: 16 })),
      ...SHELF.map((s) => s.split('|')).map(([name, tone]) => box('section', { title: name, gap: 4 }, [el('todo', { done: 'done', sub: '{{item.qty}}', hide: true, add: '' }, from('items', { filter: { shelf: name } }))], show(`items.by.shelf.${name} > 0`), { name: `${name}（${tone}）` })),
      el('empty', { title: '清單是空的', text: '在上面打字就能加。', art: 'idle' }, show('items.count == 0')),
      box('row', { justify: 'between' }, [el('text', { text: '全部大約 {{items.sum.price + 0}} 元', size: 's' }), el('button', { text: '清掉買到的', icon: 'broom', size: 's' }, click(run('tidy')))], show('items.count > 0'), css({ mt: 8 }))
    ], { header: 'none', width: 'narrow' }),
    P('often', '常買的', 'heart', [el('text', { text: '點一下就放回清單。', size: 's' }), box('repeat', { dir: 'grid', min: 140, gap: 8, empty: '在一樣東西的資料裡勾「常買」，就會出現在這裡' }, [el('button', { text: '{{item.title}}', icon: 'plus', block: true }, click(put('items', { done: false }), tell('「{{item.title}}」放回清單了')))], from('items', { filter: { often: true }, sort: [{ field: 'shelf', dir: 'asc' }] }))]),
    P('all', '整理', 'table', [el('table', { show: ['title', 'shelf', 'qty', 'price', 'often'], edit: true }, from('items', { sort: [{ field: 'shelf', dir: 'asc' }] }))], { width: 'wide' })
  ],
  actions: [
    { id: 'add', name: '加到清單', args: [], steps: [{ do: 'check', rules: [{ left: '{{vars.what}}', op: 'filled', message: '先寫要買什麼' }] }, make('items', { title: '{{vars.what}}', shelf: '{{vars.shelf}}' }), set('what', '')] },
    { id: 'tidy', name: '清掉買到的', args: [], steps: [{ do: 'query', table: 'items', filter: { done: true, often: false }, as: 'gone' }, { do: 'each', list: '{{gone}}', as: 'row', steps: [{ do: 'delete', table: 'items', id: '{{row.id}}' }] }, tell('{{if(gone.count > 0, "清掉 " & gone.count & " 樣", "沒有要清的")}}')] }
  ]
}));

const storage = template({ id: 'storage', name: '東西放哪裡', group: 'life', icon: 'package-open', color: 'caramel', main: 'things', desc: '每個箱子裡有什麼，一搜就知道', words: '收納 整理 箱子 盒子 倉庫 家裡 物品 收藏位置 斷捨離 搬家 找東西 儲物', helper: ['收納員', '在找什麼？', '你記得每樣東西放在哪個箱子。回答時先說位置。', '冬天的棉被放哪？'] }, () => ({
  theme: { id: 'auto', accent: '#e0b27c' },
  tables: [
    T('boxes', '箱子', 'package', '箱子', [pick('place', '在哪裡', ['臥室|taro', '客廳|cheese', '廚房|caramel', '陽台|matcha', '儲藏室|cocoa', '公司|sea'], { def: '臥室' }), F('spot', '更詳細的位置'), F('photo', '照片', 'image')], [{ title: '冬衣箱', place: '臥室', spot: '衣櫃最上層' }, { title: '電線盒', place: '客廳', spot: '電視櫃左邊' }, { title: '露營包', place: '儲藏室', spot: '門後' }]),
    T('things', '東西', 'shapes', '東西', [link('box', '放在', 'boxes'), F('count', '數量', 'number', { def: 1 }), F('photo', '照片', 'image'), F('until', '到期日', 'date'), F('note', '備註')], [{ title: '羽絨外套', box: '冬衣箱', count: 2 }, { title: '毛帽', box: '冬衣箱', count: 3 }, { title: 'HDMI 線', box: '電線盒', count: 1 }, { title: '瓦斯罐', box: '露營包', count: 2, until: day(40) }])
  ],
  vars: [V('q', '找什麼'), V('what', '要放進來的')],
  pages: [
    P('home', '找東西', 'search', [
      box('stack', { gap: 12 }, [el('heading', { level: 1, text: '在找什麼？' }), el('search', { placeholder: '棉被、充電線、護照…' }, bind('vars.q'))], css({ mt: 24 })),
      el('list', { title: '{{item.title}}', sub: '{{item.box.title}}・{{item.box.place}} {{item.box.spot}}', meta: '{{item.count}}', image: '{{item.photo}}', empty: '沒有找到。換個說法試試？' }, from('things', { search: '{{vars.q}}' }), show('vars.q != ""'), click(go('thing'))),
      box('section', { title: '全部的箱子', note: '{{boxes.count}} 個，{{things.count}} 樣東西' }, [el('cards', { title: '{{item.title}}', sub: '{{item.place}}・{{item.spot}}', image: '{{item.photo}}', look: 'photo', min: 160 }, from('boxes', { sort: [{ field: 'place', dir: 'asc' }] }), click(go('box')))], show('vars.q == "" and boxes.count > 0')),
      first('boxes', '從第一個箱子開始', '新增箱子', 'add'), plus('新箱子', 'add', show('boxes.count > 0 and vars.q == ""'))
    ], { header: 'none' }),
    P('soon', '快到期', 'clock-alert', [el('timeline', { date: '{{item.until}}', title: '{{item.title}}', text: '{{item.box.title}}・{{item.box.spot}}', empty: '沒有會到期的東西' }, from('things', { filter: { until: 'filled' }, sort: [{ field: 'until', dir: 'asc' }] }), click(go('thing')))], { width: 'narrow' }),
    record('box', 'boxes', '個箱子', [
      el('image', { src: '{{record.photo}}', alt: '{{record.title}}', ratio: '16/9', zoom: true }), el('facts', { look: 'grid', items: [{ label: '在哪裡', value: '{{record.place}}' }, { label: '更詳細', value: '{{record.spot}}' }] }),
      box('section', { title: '裡面有' }, [box('row', { gap: 8, wrap: false }, [el('input', { placeholder: '放一樣東西進來' }, bind('vars.what'), css({ grow: true }), on('enter', run('drop', { box: '{{params.id}}' }))), el('button', { text: '放進來', kind: 'primary' }, click(run('drop', { box: '{{params.id}}' })))]), el('list', { title: '{{item.title}}', sub: '{{item.note}}', meta: '{{item.count}}', swipe: true, empty: '還是空的' }, from('things', { filter: { box: '{{params.id}}' } }), click(go('thing')))]),
      box('fold', { title: '箱子標籤' }, [el('qr', { text: '{{record.title}}\n{{record.place}} {{record.spot}}', size: 160, caption: '印出來貼在箱子上，手機一掃就知道是哪一箱' })]), box('fold', { title: '改名稱、位置、照片' }, [el('detail', { table: 'boxes', record: '{{params.id}}', edit: true })])
    ]),
    record('thing', 'things', '樣東西', [el('detail', { table: 'things', record: '{{params.id}}', edit: true })])
  ],
  dialogs: [adder('add', '新的箱子', 'boxes', ['title', 'place', 'spot', 'photo'], '做好了')],
  actions: [{ id: 'drop', name: '放一樣東西進箱子', args: ['box'], steps: [{ do: 'check', rules: [{ left: '{{vars.what}}', op: 'filled', message: '先寫是什麼東西' }] }, make('things', { title: '{{vars.what}}', box: '{{args.box}}' }), set('what', '')] }]
}));

const MOODS = [['很好', 'cheese', 'laugh'], ['平靜', 'matcha', 'smile'], ['普通', 'gray', 'meh'], ['累', 'sea', 'frown'], ['難過', 'taro', 'annoyed']];
const diary = template({ id: 'diary', name: '小日子', group: 'life', icon: 'notebook-pen', color: 'strawberry', main: 'days', desc: '每天留一點點，以後的自己會想看', words: '寫日記 日記本 日記 日誌 心情 生活 紀錄 手札 隨筆 感謝 回憶', helper: ['日記本', '今天過得怎麼樣？', '你陪人寫日記。先聽，再問一個小問題，不要給建議。', '這個月我開心的事有哪些？'] }, () => ({
  theme: { id: 'auto', accent: '#f2b8a6', font: 'serif', round: 'soft' },
  tables: [T('days', '日記', 'notebook-pen', '一句話', [F('day', '日期', 'date', { def: 'today' }), pick('mood', '心情', MOODS.map(([n, c]) => `${n}|${c}`), { def: '普通' }), pick('sky', '天氣', ['晴|cheese', '多雲|gray', '雨|sea', '冷|taro', '熱|strawberry']), F('body', '今天的事', 'longtext'), F('photo', '照片', 'image'), F('thanks', '想謝謝誰')],
    [{ title: '下雨天的熱可可', day: day(-1), mood: '平靜', sky: '雨', body: '下班繞去那間小店，老闆多送了一顆棉花糖。' }, { title: '終於把房間整理好了', day: day(-3), mood: '很好', sky: '晴', body: '丟了三袋東西，地板看起來大了一倍。', thanks: '來幫忙搬櫃子的弟弟' }])],
  vars: [V('id', '今天那一篇')],
  pages: [
    P('home', '今天', 'pencil-line', [
      box('stack', { gap: 4 }, [el('text', { text: '{{today | date:"YYYY 年 M 月 D 日 dddd"}}', size: 's' }), el('heading', { level: 1, text: '今天過得怎麼樣？' })], css({ mt: 24 })),
      box('row', { gap: 8, justify: 'between', wrap: false }, MOODS.map(([name, , icon]) => box('stack', { gap: 4, align: 'center' }, [el('iconbutton', { icon, label: `今天${name}` }, click(run('feel', { mood: name }))), el('text', { text: name, size: 'x' })], css({ grow: true })))),
      box('section', { title: '最近' }, [box('repeat', { gap: 24, empty: '選一個心情，就開始寫今天' }, [box('row', { gap: 16, wrap: false, align: 'start' }, [box('stack', { gap: 0, align: 'center' }, [el('heading', { level: 2, text: '{{item.day | date:"D"}}' }), el('text', { text: '{{item.day | date:"M月"}}', size: 'x' })], css({ w: 44 })), box('stack', { gap: 4 }, [el('text', { text: '{{item.title}}', bold: true }), el('text', { text: '{{item.body}}', size: 's', lines: 2 }), el('tags', { items: '{{item.mood}}、{{item.sky}}' })], css({ grow: true })), el('image', { src: '{{item.photo}}', alt: '{{item.title}}', ratio: '1/1' }, show('item.photo.count > 0'), css({ w: 72 }))])], from('days', { sort: [{ field: 'day', dir: 'desc' }], limit: 30 }), click(go('one')))])
    ], { header: 'none', width: 'narrow' }),
    P('month', '月曆', 'calendar-heart', [el('calendar', { date: 'day', title: '{{item.title}}' }, from('days'), click(go('one')))]),
    P('look', '回頭看', 'chart-line', [el('heatmap', { title: '寫了哪幾天', unit: '篇' }, from('days', { group: 'day', calc: 'count' })), el('donut', { title: '這段日子的心情', unit: '天' }, from('days', { group: 'mood', calc: 'count' })), box('section', { title: '謝謝過的人和事' }, [box('repeat', { gap: 12, empty: '寫下想謝謝誰，會收在這裡' }, [el('quote', { text: '{{item.thanks}}', by: '{{item.day | date:"M月D日"}}' })], from('days', { filter: { thanks: 'filled' }, sort: [{ field: 'day', dir: 'desc' }] }))])]),
    record('one', 'days', '篇', [el('text', { text: '{{record.day | date:"YYYY 年 M 月 D 日 dddd"}}', size: 's' }), el('input', { placeholder: '用一句話說今天' }, bind('record.title'), aria('一句話')), el('segment', {}, bind('record.mood'), aria('心情')), el('textarea', { placeholder: '今天發生了什麼？', rows: 8 }, bind('record.body'), aria('今天的事')), el('upload', { accept: 'image/*', multi: true, look: 'photo' }, bind('record.photo'), aria('照片')), box('fold', { title: '天氣、日期、想謝謝誰' }, [el('segment', { label: '天氣' }, bind('record.sky')), el('date', { label: '日期' }, bind('record.day')), el('input', { label: '想謝謝誰' }, bind('record.thanks'))])])
  ],
  actions: [{ id: 'feel', name: '寫今天', args: ['mood'], steps: [{ do: 'query', table: 'days', filter: { day: 'today' }, limit: 1, as: 'found' }, iff('found.count > 0', [put('days', { mood: '{{args.mood}}' }, '{{found.first.id}}'), go('one', '{{found.first.id}}')], [make('days', { title: '', mood: '{{args.mood}}', day: '{{today}}' }, 'made'), go('one', '{{made.id}}')])] }],
  automations: [{ id: 'night', name: '睡前提醒寫日記', desc: '每天晚上十點輕輕提醒一次', flow: { trigger: { type: 'repeat', every: 'day', time: '22:00' }, nodes: [{ id: 'tell', type: 'notification.send', name: '提醒我', params: { title: '小日子', body: '今天過得怎麼樣？寫一句就好。', channel: 'app' }, dependsOn: [] }] } }]
}));

const recipes = template({ id: 'recipes', name: '家常菜', group: 'life', icon: 'chef-hat', color: 'caramel', main: 'dishes', desc: '會煮的、想煮的，照著做就好', words: '食譜 料理 煮飯 做菜 菜色 烘焙 甜點 便當 食材 晚餐 廚房', helper: ['小廚師', '今天想煮什麼？', '你幫忙找食譜和整理材料。份量要寫清楚。', '半小時內能煮好的有哪些？'] }, () => ({
  theme: { id: 'auto', accent: '#f0a868', round: 'soft' },
  tables: [T('dishes', '食譜', 'soup', '菜名', [F('photo', '照片', 'image'), pick('kind', '種類', ['主菜|strawberry', '湯|sea', '飯麵|caramel', '小菜|matcha', '點心|cheese', '早餐|taro'], { def: '主菜' }), F('time', '要多久', 'number', { unit: '分鐘', min: 0 }), F('serve', '幾人份', 'number', { def: 2 }), F('food', '材料', 'longtext'), F('how', '作法', 'longtext'), F('made', '做過幾次', 'number', { def: 0 }), F('score', '好吃嗎', 'rating', { max: 5 }), F('note', '下次要記得', 'longtext')], [
    { title: '番茄炒蛋', kind: '主菜', time: 12, serve: 2, food: '- 番茄 2 顆\n- 雞蛋 3 顆\n- 蔥 1 支\n- 鹽、糖 少許', how: '1. 番茄切塊，雞蛋打散加一點鹽\n2. 熱鍋先炒蛋，半熟就起鍋\n3. 番茄炒軟，加一點糖和水\n4. 蛋倒回去拌勻，撒蔥花', score: 5, made: 4 },
    { title: '南瓜濃湯', kind: '湯', time: 35, serve: 3, food: '- 南瓜 半顆\n- 洋蔥 半顆\n- 鮮奶 200 ml', how: '1. 南瓜蒸熟\n2. 洋蔥炒到透明\n3. 一起打成泥，加鮮奶煮熱', score: 4, made: 1 }
  ])],
  vars: [V('q', '找什麼'), V('kind', '種類')],
  pages: [
    P('home', '食譜', 'chef-hat', [
      box('row', { justify: 'between', wrap: false }, [el('heading', { level: 1, text: '今天煮什麼？' }), el('button', { text: '幫我抽', icon: 'shuffle', size: 's' }, click(open('draw')), show('dishes.count > 1'))], css({ mt: 16 })),
      el('search', { placeholder: '找菜名或材料' }, bind('vars.q'), show('dishes.count > 0')), el('filter', { table: 'dishes', field: 'kind', all: '全部', look: 'chips' }, bind('vars.kind'), show('dishes.count > 0')),
      el('cards', { title: '{{item.title}}', sub: '{{item.time}} 分鐘・{{item.serve}} 人份', image: '{{item.photo}}', rating: '{{item.score}}', look: 'photo', min: 200, empty: '沒有這樣的菜' }, from('dishes', { filter: { kind: '{{vars.kind}}' }, search: '{{vars.q}}', sort: [{ field: 'made', dir: 'desc' }] }), show('dishes.count > 0'), click(go('dish'))),
      first('dishes', '先記一道拿手菜', '新增食譜', 'add'), plus('新食譜', 'add', show('dishes.count > 0'))
    ], { header: 'none' }),
    record('dish', 'dishes', '道食譜', [
      el('image', { src: '{{record.photo}}', alt: '{{record.title}}', ratio: '16/9', zoom: true }), el('facts', { look: 'grid', items: [{ label: '時間', value: '{{record.time}} 分鐘' }, { label: '份量', value: '{{record.serve}} 人份' }, { label: '做過', value: '{{record.made}} 次' }] }),
      box('split', { ratio: '1:2', gap: 24 }, [box('section', { title: '材料' }, [el('markdown', { text: '{{record.food}}' })]), box('section', { title: '作法' }, [el('markdown', { text: '{{record.how}}' })])]),
      box('fold', { title: '計時' }, [el('timer', { minutes: '{{record.time}}', label: '{{record.title}}' })]), el('note', { text: '{{record.note}}' }, show('record.note != ""')),
      box('row', { gap: 12 }, [el('button', { text: '煮好了', icon: 'check', kind: 'primary' }, click(put('dishes', { made: '{{record.made + 1}}' }, '{{params.id}}'), ding, tell('第 {{record.made + 1}} 次做「{{record.title}}」'))), el('rating', { look: 'heart' }, bind('record.score'), aria('好吃嗎'))]),
      box('fold', { title: '修改食譜' }, [el('detail', { table: 'dishes', record: '{{params.id}}', edit: true })])
    ], { width: 'normal' })
  ],
  dialogs: [adder('add', '新的食譜', 'dishes', ['title', 'kind', 'photo', 'time', 'serve', 'food', 'how'], '收進食譜'), { id: 'draw', title: '今天就吃這個', children: [el('lots', { items: '', text: '抽一道' }, from('dishes', { filter: { kind: '{{vars.kind}}' } }), on('done', close, go('dish', '{{event.id}}')))] }]
}));

const plants = template({ id: 'plants', name: '植物日記', group: 'life', icon: 'sprout', color: 'matcha', main: 'plants', desc: '今天該幫誰澆水', words: '植物 盆栽 澆水 園藝 花 多肉 種菜 陽台 綠', helper: ['小園丁', '今天誰渴了？', '你照顧植物。說明要短，先看澆水時間。'] }, () => ({
  theme: { id: 'auto', accent: '#9cc57b', round: 'soft' },
  tables: [T('plants', '植物', 'sprout', '名字', [F('photo', '照片', 'image'), pick('place', '放在哪', ['窗邊|cheese', '陽台|matcha', '室內|taro', '浴室|sea'], { def: '窗邊' }), F('every', '幾天澆一次', 'number', { def: 7, min: 1, unit: '天' }), F('last', '上次澆水', 'date'), F('next', '下次澆水', 'date', { def: 'today' }), F('born', '哪天帶回家', 'date', { def: 'today' }), F('note', '照顧重點', 'longtext')], [{ title: '龜背芋', place: '窗邊', every: 7, last: day(-7), next: day(0), born: day(-120), note: '葉子垂下來就是渴了' }, { title: '玉露', place: '陽台', every: 14, last: day(-3), next: day(11), born: day(-40) }]),
    T('logs', '紀錄', 'droplets', '做了什麼', [link('plant', '哪一盆', 'plants'), F('day', '日期', 'date', { def: 'today' }), F('photo', '照片', 'image')], [{ title: '澆水', plant: '玉露', day: day(-3) }])],
  pages: [
    P('home', '今天', 'droplets', [
      el('heading', { level: 1, text: '今天要澆水的', sub: '{{today | date:"M月D日 dddd"}}' }, css({ mt: 16 })),
      el('list', { title: '{{item.title}}', sub: '{{item.place}}・每 {{item.every}} 天一次', image: '{{item.photo}}', empty: '都喝飽了，今天不用澆水' }, from('plants', { filter: { next: { lte: '{{today}}' } }, sort: [{ field: 'next', dir: 'asc' }] }), click(go('one')), { children: [el('button', { text: '澆好了', icon: 'droplet', size: 's' }, click(run('water', { id: '{{item.id}}', every: '{{item.every}}', name: '{{item.title}}' })))] }),
      box('section', { title: '全部的植物' }, [el('cards', { title: '{{item.title}}', sub: '{{if(item.next <= today, "今天澆水", days(item.next, today) & " 天後澆水")}}', image: '{{item.photo}}', look: 'photo', min: 150 }, from('plants', { sort: [{ field: 'next', dir: 'asc' }] }), click(go('one')))], show('plants.count > 0')),
      first('plants', '把第一盆帶進來', '新增植物', 'add', 'idle'), plus('新的一盆', 'add', show('plants.count > 0'))
    ], { header: 'none' }),
    P('month', '月曆', 'calendar-days', [el('calendar', { date: 'next', title: '{{item.title}}' }, from('plants'), click(go('one')))]),
    record('one', 'plants', '盆植物', [
      el('image', { src: '{{record.photo}}', alt: '{{record.title}}', ratio: '4/3', zoom: true }), el('facts', { look: 'grid', items: [{ label: '來家裡', value: '{{days(today, record.born)}} 天' }, { label: '下次澆水', value: '{{record.next | date:"M月D日"}}' }, { label: '放在', value: '{{record.place}}' }] }), el('note', { text: '{{record.note}}' }, show('record.note != ""')),
      el('button', { text: '澆好了', icon: 'droplet', kind: 'primary' }, css({ w: 'full' }), click(run('water', { id: '{{params.id}}', every: '{{record.every}}', name: '{{record.title}}' }))),
      box('section', { title: '紀錄' }, [el('timeline', { date: '{{item.day}}', title: '{{item.title}}', empty: '還沒有紀錄' }, from('logs', { filter: { plant: '{{params.id}}' }, sort: [{ field: 'day', dir: 'desc' }], limit: 30 }))]), box('fold', { title: '改名稱、照片、幾天澆一次' }, [el('detail', { table: 'plants', record: '{{params.id}}', edit: true })])
    ])
  ],
  dialogs: [adder('add', '新的一盆', 'plants', ['title', 'photo', 'place', 'every'], '帶它回家')],
  actions: [{ id: 'water', name: '澆水', args: ['id', 'every', 'name'], steps: [put('plants', { last: '{{today}}', next: '{{dateadd(today, args.every, "天")}}' }, '{{args.id}}'), make('logs', { title: '澆水', plant: '{{args.id}}', day: '{{today}}' }), ding, tell('「{{args.name}}」喝飽了')] }]
}));

const trip = template({ id: 'trip', name: '旅行手冊', group: 'life', icon: 'luggage', color: 'sea', main: 'plans', desc: '行程、行李、花費，一本帶著走', words: '旅行 旅遊 行程 出國 自由行 機票 住宿 景點 行李 日本 露營 出遊', helper: ['小導遊', '想去哪裡？', '你幫忙排行程。每一站都要留走路的時間。', '第一天下午可以去哪？'] }, () => ({
  theme: { id: 'auto', accent: '#8fbdd3' },
  tables: [T('plans', '行程', 'map-pin', '去哪裡', [F('day', '哪一天', 'date', { def: 'today' }), F('at', '幾點', 'time'), pick('kind', '種類', ['景點|sea', '吃的|caramel', '交通|gray', '住宿|taro', '逛街|strawberry'], { def: '景點' }), F('where', '地點', 'location'), F('cost', '花費', 'currency'), F('booked', '訂好了', 'check'), F('link', '連結', 'url'), F('note', '備註', 'longtext')], [{ title: '搭早班機', day: day(12), at: '08:20', kind: '交通', cost: 8600, booked: true }, { title: '鴨川散步', day: day(12), at: '16:00', kind: '景點', where: { name: '京都', lat: 35.01, lng: 135.77 } }, { title: '清水寺', day: day(13), at: '07:30', kind: '景點', cost: 110 }, { title: '湯豆腐', day: day(13), at: '12:00', kind: '吃的', cost: 700 }]),
    T('bags', '行李', 'luggage', '要帶的', [pick('bag', '放哪裡', ['隨身包|sea', '行李箱|caramel'], { def: '行李箱' }), F('done', '放好了', 'check')], ['護照|隨身包', '手機充電線|隨身包', '行動電源|隨身包', '常備藥|隨身包', '換洗衣物|行李箱', '盥洗用品|行李箱', '摺疊傘|行李箱', '轉接頭|行李箱'].map((s) => ({ title: s.split('|')[0], bag: s.split('|')[1] })), true)],
  vars: [V('place', '去哪裡', 'text', '下一趟旅行', true), V('start', '哪天出發', 'date', day(12), true)],
  pages: [
    P('home', '行程', 'map', [
      el('hero', { title: '{{vars.place}}', sub: '{{if(vars.start >= today, "再 " & days(vars.start, today) & " 天出發", "旅行中")}}・{{plans.count}} 個行程', tone: 'sea' }, click(open('cover')), css({ mt: 12 })),
      el('timeline', { date: '{{item.day}}', title: '{{item.at}} {{item.title}}', text: '{{item.kind}}{{if(item.booked, "・訂好了", "")}}{{if(item.where.name != "", "・" & item.where.name, "")}}', empty: '先放第一個想去的地方' }, from('plans', { sort: [{ field: 'day', dir: 'asc' }, { field: 'at', dir: 'asc' }] }), click(go('one'))), plus('加行程', 'add')
    ], { header: 'none', width: 'narrow' }),
    P('map', '地圖', 'map-pinned', [el('map', { field: 'where', title: '{{item.title}}', height: 420 }, from('plans', { filter: { where: 'filled' } }), click(go('one'))), el('text', { text: '在行程裡填了地點，就會出現在地圖上。', size: 's' })]),
    P('bags', '行李', 'luggage', [el('progress', { label: '放好了', max: '{{bags.count}}', value: '{{bags.by.done.true + 0}}', unit: ' 樣', tone: 'sea' }), box('split', { ratio: '1:1', gap: 24 }, ['隨身包', '行李箱'].map((b) => box('section', { title: b }, [el('todo', { done: 'done', add: `加一樣到${b}` }, from('bags', { filter: { bag: b } }))])))]),
    P('money', '花費', 'wallet', [el('stat', { label: '目前估計', unit: '元', value: '{{plans.sum.cost + 0}}' }), el('donut', { title: '花在哪裡', unit: '元' }, from('plans', { group: 'kind', calc: 'sum', field: 'cost' })), box('section', { title: '還沒訂的' }, [el('list', { title: '{{item.title}}', sub: '{{item.day | date:"M月D日"}}・{{item.kind}}', meta: '{{item.cost}}', empty: '都訂好了' }, from('plans', { filter: { booked: false, kind: ['交通', '住宿', '景點'] }, sort: [{ field: 'day', dir: 'asc' }] }), click(go('one')))])], { width: 'narrow' }),
    record('one', 'plans', '個行程', [el('detail', { table: 'plans', record: '{{params.id}}', edit: true }), el('link', { text: '打開連結', url: '{{record.link}}' }, show('record.link != ""'))])
  ],
  dialogs: [adder('add', '加一個行程', 'plans', ['title', 'kind', 'day', 'at', 'where', 'cost'], '加入'), { id: 'cover', title: '這趟旅行', size: 's', children: [el('input', { label: '去哪裡', placeholder: '京都五天四夜' }, bind('vars.place')), el('date', { label: '哪天出發' }, bind('vars.start')), el('button', { text: '好了', kind: 'primary', block: true }, click(close))] }]
}));

const workout = template({ id: 'workout', name: '動一動', group: 'life', icon: 'dumbbell', color: 'sea', main: 'sets', desc: '記下每一組，看自己變強', words: '健身 運動 重訓 體重 減肥 跑步 訓練 肌肉 瘦身 瑜伽 健康', not: '貓 狗 寵物 毛孩 寶寶 嬰兒 小孩 兔 倉鼠', helper: ['教練', '今天練哪裡？', '你記錄訓練。提醒人量力而為，不舒服就停。', '這週練了幾次腿？'] }, () => ({
  theme: { id: 'auto', accent: '#7fc4c0', round: 'sharp' },
  tables: [T('sets', '訓練', 'dumbbell', '動作', [pick('part', '部位', ['胸|strawberry', '背|sea', '腿|caramel', '肩|taro', '手|cheese', '核心|matcha', '有氧|gray'], { def: '腿' }), F('kg', '重量', 'number', { unit: 'kg', min: 0 }), F('reps', '一組幾下', 'number', { def: 10, min: 0 }), F('sets', '幾組', 'number', { def: 3, min: 0 }), F('day', '日期', 'date', { def: 'today' }), F('volume', '總量', 'formula', { formula: '{重量} * {一組幾下} * {幾組}' }), F('note', '感覺')], [{ title: '深蹲', part: '腿', kg: 40, reps: 10, sets: 3, day: day(0) }, { title: '硬舉', part: '背', kg: 50, reps: 8, sets: 3, day: day(-2) }, { title: '臥推', part: '胸', kg: 30, reps: 10, sets: 4, day: day(-5) }, { title: '深蹲', part: '腿', kg: 35, reps: 10, sets: 3, day: day(-9) }]),
    T('body', '體重', 'scale', '標記', [F('day', '日期', 'date', { def: 'today' }), F('kg', '體重', 'number', { unit: 'kg' })], [{ title: '早上', day: day(-14), kg: 61.2 }, { title: '早上', day: day(-7), kg: 60.8 }, { title: '早上', day: day(0), kg: 60.5 }])],
  vars: [V('kg', '今天體重', 'number', null)],
  pages: [
    P('home', '今天', 'dumbbell', [
      box('grid', { min: 100, gap: 12 }, [el('stat', { label: '這週幾組', unit: '組' }, from('sets', { filter: { day: 'thisWeek' }, calc: 'sum', field: 'sets' })), el('stat', { label: '最重', unit: 'kg' }, from('sets', { calc: 'max', field: 'kg' })), box('repeat', { empty: false }, [el('stat', { label: '現在體重', value: '{{item.kg}}', unit: 'kg' })], from('body', { sort: [{ field: 'day', dir: 'desc' }], limit: 1 }))], css({ mt: 16 })),
      box('split', { ratio: '1:1', gap: 24 }, [box('section', { title: '今天練了' }, [el('list', { title: '{{item.title}}', sub: '{{item.kg}} kg × {{item.reps}} 下 × {{item.sets}} 組', badge: '{{item.part}}', swipe: true, empty: '今天還沒動，先暖身吧' }, from('sets', { filter: { day: 'today' }, sort: [{ field: 'createdAt', dir: 'asc' }] }), click(go('one')))]), box('section', { title: '組間休息' }, [el('timer', { minutes: 1.5, label: '90 秒' })])]),
      plus('記一個動作', 'add')
    ], { header: 'none' }),
    P('history', '紀錄', 'history', [el('table', { show: ['title', 'part', 'kg', 'reps', 'sets', 'volume', 'day'], edit: true }, from('sets', { sort: [{ field: 'day', dir: 'desc' }] }))], { width: 'wide' }),
    P('grow', '進步', 'trending-up', [el('area', { title: '每週的訓練總量', unit: 'kg' }, from('sets', { group: 'day', bucket: 'week', calc: 'sum', field: 'volume' })), el('radar', { title: '練到哪些部位', unit: '次' }, from('sets', { group: 'part', calc: 'count' })), box('section', { title: '體重' }, [el('line', { unit: 'kg' }, from('body', { group: 'day', calc: 'avg', field: 'kg' })), box('row', { gap: 8 }, [el('number', { unit: 'kg', min: 0 }, bind('vars.kg'), aria('今天體重'), css({ w: 140 })), el('button', { text: '記下體重' }, click(make('body', { title: '體重', kg: '{{vars.kg}}', day: '{{today}}' }), set('kg', null), tell('記好了')))])])]),
    record('one', 'sets', '筆', [el('detail', { table: 'sets', record: '{{params.id}}', edit: true })])
  ],
  dialogs: [adder('add', '記一個動作', 'sets', ['title', 'part', 'kg', 'reps', 'sets'], '記下來')]
}));

const wishes = template({ id: 'wishes', name: '想要的東西', group: 'life', icon: 'gift', color: 'strawberry', main: 'wishes', desc: '先放三天，還想要再存錢買', words: '願望 想買 清單 存錢 禮物 許願 儲蓄 目標 夢想', helper: ['許願池', '最近想要什麼？', '你幫忙管理想買的東西，提醒還差多少錢。'] }, () => ({
  theme: { id: 'auto', accent: '#f3b6bd', round: 'soft' },
  tables: [T('wishes', '願望', 'gift', '想要什麼', [F('photo', '照片', 'image'), F('price', '多少錢', 'currency'), F('saved', '存了多少', 'currency', { def: 0 }), F('want', '多想要', 'rating', { max: 5 }), pick('state', '狀態', ['想一想|gray', '存錢中|cheese', '到手了|matcha|done'], { def: '想一想' }), F('link', '連結', 'url'), F('why', '為什麼想要', 'longtext')], [{ title: '降噪耳機', price: 6900, saved: 2300, want: 5, state: '存錢中', why: '通勤的時候想安靜一點' }, { title: '陶瓷咖啡杯', price: 680, saved: 0, want: 3 }])],
  pages: [
    P('home', '願望', 'gift', [
      el('heading', { level: 1, text: '想要的東西', sub: '一共存了 {{wishes.sum.saved + 0}} 元' }, css({ mt: 16 })),
      box('repeat', { dir: 'grid', min: 260, gap: 24, empty: '沒有正在存錢的' }, [box('stack', { gap: 12 }, [el('image', { src: '{{item.photo}}', alt: '{{item.title}}', ratio: '4/3' }, show('item.photo.count > 0')), box('row', { justify: 'between', wrap: false }, [el('heading', { level: 3, text: '{{item.title}}' }), el('rating', { look: 'heart', readonly: true }, bind('item.want'), aria('多想要'))]), el('progress', { label: '存了', value: '{{item.saved + 0}}', max: '{{item.price}}', unit: ' 元', tone: 'strawberry' }), box('row', { gap: 8 }, [100, 500].map((n) => el('button', { text: `存 ${n}`, icon: 'plus', size: 's' }, click(run('save', { id: '{{item.id}}', to: `{{item.saved + ${n}}}`, price: '{{item.price}}', name: '{{item.title}}' })))))])], from('wishes', { filter: { state: ['想一想', '存錢中'] }, sort: [{ field: 'want', dir: 'desc' }] }), show('wishes.count > 0'), click(go('one'))),
      first('wishes', '許第一個願望', '寫下來', 'add', 'happy'), plus('許願', 'add', show('wishes.count > 0'))
    ], { header: 'none' }),
    P('got', '到手了', 'party-popper', [el('cards', { title: '{{item.title}}', sub: '{{item.price}} 元', image: '{{item.photo}}', look: 'poster', min: 140, empty: '第一個願望實現時，會放在這裡' }, from('wishes', { filter: { state: '到手了' }, sort: [{ field: 'updatedAt', dir: 'desc' }] }), click(go('one')))]),
    record('one', 'wishes', '個願望', [el('detail', { table: 'wishes', record: '{{params.id}}', edit: true }), box('row', { gap: 8 }, [el('button', { text: '到手了', icon: 'party-popper', kind: 'primary' }, click(put('wishes', { state: '到手了' }, '{{params.id}}'), ding, tell('恭喜，「{{record.title}}」到手了'))), el('link', { text: '去看看', url: '{{record.link}}' }, show('record.link != ""'))])])
  ],
  dialogs: [adder('add', '許一個願', 'wishes', ['title', 'photo', 'price', 'want', 'link'], '放進願望')],
  actions: [{ id: 'save', name: '存一點錢', args: ['id', 'to', 'price', 'name'], steps: [put('wishes', { saved: '{{args.to}}', state: '存錢中' }, '{{args.id}}'), iff('args.price > 0 and args.to >= args.price', [ding, tell('「{{args.name}}」的錢存夠了')], [tell('「{{args.name}}」存了 {{args.to}} 元')])] }]
}));

export default [ledger, groceries, storage, diary, recipes, plants, trip, workout, wishes];
