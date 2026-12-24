// 手帳工具與學習教育：今天、習慣、年度計畫、倒數日、日文、題庫、課表、錯題本
import { template, el, box, from, items, bind, show, css, on, click, go, to, open, tell, set, make, put, run, ding, iff, F, pick, link, T, V, P, record, adder, plus, first, day, close, aria } from './kit.mjs';

const planner = template({ id: 'planner', name: '今天手帳', group: 'planner', icon: 'notebook-tabs', color: 'cheese', main: 'pages', desc: '今天要做的、要去的、想記的，一頁看完', words: '手帳 日程 行程 今天 待辦 計畫 週記 時間 安排 bujo 子彈筆記', helper: ['手帳', '今天想完成什麼？', '你幫忙安排今天。一次最多三件重要的事。', '幫我把今天排一排'] }, () => ({
  theme: { id: 'auto', font: 'round', round: 'soft' },
  tables: [{ id: 'todo', kind: 'task' }, { id: 'plans', kind: 'event' }, T('pages', '每日一頁', 'notebook-tabs', '今天的一句話', [F('day', '日期', 'date', { def: 'today' }), F('best', '今天最好的事'), F('body', '想到什麼就寫', 'longtext'), F('mood', '今天幾分', 'rating', { max: 5 })], [{ title: '慢慢來也可以', day: day(-1), best: '準時下班', mood: 4 }])],
  vars: [V('d', '看哪一天', 'date', '')],
  pages: [
    P('home', '今天', 'sun', [
      box('row', { justify: 'between', wrap: false }, [el('heading', { level: 1, text: '{{today | date:"M月D日"}}', sub: '{{today | date:"dddd"}}' }), el('clock', { look: 'digital' })], css({ mt: 16 })),
      box('split', { ratio: '1:1', gap: 24 }, [
        box('section', { title: '要做的' }, [el('todo', { done: 'status', add: '加一件今天要做的', hide: true }, from('todo', { filter: { due: '{{today}}' } }))]),
        box('section', { title: '要去的' }, [el('list', { title: '{{item.title}}', sub: '{{item.location.name}}', meta: '{{item.startAt | date:"HH:mm"}}', icon: 'calendar', empty: '今天沒有約' }, from('plans', { filter: { startAt: 'today' }, sort: [{ field: 'startAt', dir: 'asc' }] }))])
      ]),
      box('section', { title: '今天這一頁' }, [box('repeat', { gap: 12, empty: '今天這一頁還是白的' }, [el('input', { placeholder: '今天的一句話' }, bind('item.title'), aria('今天的一句話')), el('input', { placeholder: '今天最好的事' }, bind('item.best'), aria('今天最好的事')), el('textarea', { placeholder: '想到什麼就寫', rows: 5 }, bind('item.body'), aria('想到什麼就寫')), el('rating', { look: 'cookie' }, bind('item.mood'), aria('今天幾分'))], from('pages', { filter: { day: 'today' }, limit: 1 })), el('button', { text: '翻開今天這一頁', icon: 'pencil-line' }, click({ do: 'query', table: 'pages', filter: { day: 'today' }, as: 'old' }, iff('old.count == 0', [make('pages', { title: '{{today | date:"M月D日"}}', day: '{{today}}' })], [tell('就在上面，直接寫')])))])
    ], { header: 'none' }),
    P('week', '這一週', 'calendar-range', [el('calendar', { date: 'when', title: '{{item.title}}' }, from('plans')), box('section', { title: '這幾天到期' }, [el('todo', { done: 'status', sub: '{{item.due | date:"M月D日 ddd"}}' }, from('todo', { filter: { due: { next: 7 } }, sort: [{ field: 'due', dir: 'asc' }] }))])]),
    P('book', '翻翻以前', 'book-open', [box('repeat', { gap: 24, empty: '寫過的每一頁會在這裡' }, [box('stack', { gap: 4 }, [el('text', { text: '{{item.day | date:"M月D日 dddd"}}', size: 'x' }), el('heading', { level: 3, text: '{{item.title}}' }), el('text', { text: '{{item.best}}', size: 's' }, show('item.best != ""')), el('text', { text: '{{item.body}}', size: 's', lines: 3 }, show('item.body != ""'))])], from('pages', { sort: [{ field: 'day', dir: 'desc' }] }))], { width: 'narrow' })
  ]
}));

const habits = template({ id: 'habits', name: '每天一點點', group: 'planner', icon: 'repeat', color: 'matcha', main: 'habits', desc: '按一下就算做到，看自己連續幾天', words: '習慣 打卡 養成 每日 自律 目標 早起 喝水 閱讀 連續 簽到', helper: ['打卡夥伴', '今天做到了嗎？', '你陪人養成習慣。中斷也沒關係，鼓勵重新開始。'] }, () => ({
  theme: { id: 'auto', accent: '#a7cf9a', round: 'soft' },
  tables: [T('habits', '習慣', 'repeat', '習慣', [pick('at', '什麼時候', ['早上|cheese', '白天|sea', '晚上|taro', '隨時|gray'], { def: '隨時' }), F('goal', '一週幾天', 'number', { def: 7, min: 1, max: 7, unit: '天' }), F('last', '上次做到', 'date'), F('streak', '連續幾天', 'number', { def: 0 }), F('best', '最長連續', 'number', { def: 0 })], [{ title: '喝八杯水', at: '白天', last: day(-1), streak: 4, best: 9 }, { title: '睡前看書', at: '晚上', goal: 5, last: day(-1), streak: 2, best: 6 }, { title: '伸展十分鐘', at: '早上', goal: 5 }]),
    T('checks', '打卡', 'check', '備註', [link('habit', '習慣', 'habits'), F('day', '日期', 'date', { def: 'today' })], [-1, -2, -3, -4].map((n) => ({ title: '', habit: '喝八杯水', day: day(n) })).concat([-1, -2].map((n) => ({ title: '', habit: '睡前看書', day: day(n) }))))],
  pages: [
    P('home', '今天', 'circle-check', [
      el('heading', { level: 1, text: '{{today | date:"M月D日 dddd"}}', sub: '做到了就按一下。' }, css({ mt: 16 })),
      box('repeat', { gap: 8, empty: false }, [box('row', { gap: 16, wrap: false }, [
        el('iconbutton', { icon: '{{if(item.last == today, "circle-check-big", "circle")}}', label: '{{item.title}}', on: '{{item.last == today}}' }, click(run('hit', { id: '{{item.id}}', last: '{{item.last}}', streak: '{{item.streak + 0}}', best: '{{item.best + 0}}', name: '{{item.title}}' }))),
        box('stack', { gap: 0 }, [el('text', { text: '{{item.title}}', bold: true }), el('text', { text: '{{if(item.last >= dateadd(today, -1, "天"), "連續 " & item.streak & " 天", "再開始一次就好")}}', size: 's' })], css({ grow: true })), el('ring', { max: '{{item.goal}}', size: 44, tone: 'matcha' }, from('checks', { filter: { habit: '{{item.id}}', day: 'thisWeek' }, calc: 'count' }), aria('這週進度'))
      ])], from('habits', { sort: [{ field: 'at', dir: 'asc' }] }), show('habits.count > 0')),
      first('habits', '從一件很小的事開始', '新增習慣', 'add', 'happy'), plus('新習慣', 'add', show('habits.count > 0'))
    ], { header: 'none', width: 'narrow' }),
    P('look', '回頭看', 'chart-line', [el('heatmap', { title: '做到的日子', unit: '次' }, from('checks', { group: 'day', calc: 'count' })), box('split', { ratio: '1:1', gap: 24 }, [box('section', { title: '最長連續' }, [el('ranking', { title: '{{item.title}}', field: 'best', unit: ' 天', top: 8 }, from('habits'))]), el('bar', { title: '哪個做得最多', unit: '次', horizontal: true }, from('checks', { group: 'habit', calc: 'count' }))])]),
    P('all', '習慣', 'list', [el('list', { title: '{{item.title}}', sub: '{{item.at}}・一週 {{item.goal}} 天', meta: '{{item.streak}}', swipe: true, empty: '還沒有習慣' }, from('habits'), click(go('one')))], { width: 'narrow' }),
    record('one', 'habits', '個習慣', [el('stats', { items: [{ label: '現在連續', value: '{{record.streak + 0}}', unit: '天' }, { label: '最長', value: '{{record.best + 0}}', unit: '天' }] }), el('heatmap', { title: '做到的日子', unit: '次' }, from('checks', { filter: { habit: '{{params.id}}' }, group: 'day', calc: 'count' })), el('detail', { table: 'habits', record: '{{params.id}}', fields: ['title', 'at', 'goal'], edit: true })])
  ],
  dialogs: [adder('add', '新的習慣', 'habits', ['title', 'at', 'goal'], '開始')],
  actions: [{ id: 'hit', name: '打卡或取消', args: ['id', 'last', 'streak', 'best', 'name'], steps: [iff('args.last == today', [
    { do: 'query', table: 'checks', filter: { habit: '{{args.id}}', day: 'today' }, as: 'old' }, { do: 'each', list: '{{old}}', as: 'row', steps: [{ do: 'delete', table: 'checks', id: '{{row.id}}' }] }, put('habits', { last: '{{if(args.streak > 1, dateadd(today, -1, "天"), "")}}', streak: '{{max(0, args.streak - 1)}}' }, '{{args.id}}')
  ], [{ do: 'calc', value: '{{if(args.last == dateadd(today, -1, "天"), args.streak + 1, 1)}}', as: 'n' }, make('checks', { title: '', habit: '{{args.id}}', day: '{{today}}' }), put('habits', { last: '{{today}}', streak: '{{n}}', best: '{{max(args.best, n)}}' }, '{{args.id}}'), ding, iff('n > 1', [tell('「{{args.name}}」連續 {{n}} 天')])])] }]
}));

const AREAS = ['健康|matcha', '學習|cheese', '工作|sea', '關係|strawberry', '錢|caramel', '好玩的|taro'];
const yearplan = template({ id: 'yearplan', name: '今年想做的事', group: 'planner', icon: 'target', color: 'caramel', main: 'goals', desc: '一年很長，也很快，先寫下來', words: '年度 計畫 目標 新年 願望 人生 清單 OKR 規劃 夢想 里程碑', helper: ['軍師', '今年最想完成什麼？', '你幫忙把大目標拆成這週就能做的小步。'] }, () => ({
  theme: { id: 'auto', accent: '#e9b872', font: 'serif' },
  tables: [T('goals', '目標', 'target', '想做的事', [pick('area', '哪一塊', AREAS, { def: '學習' }), F('progress', '做到多少', 'progress', { def: 0 }), F('due', '希望什麼時候', 'date'), F('why', '為什麼想做', 'longtext'), pick('state', '狀態', ['進行中|cheese', '先放著|gray', '完成|matcha|done'], { def: '進行中' }), F('finish', '完成那天', 'date')], [{ title: '跑完一場十公里', area: '健康', progress: 40, why: '想知道自己可以' }, { title: '日文考過 N3', area: '學習', progress: 25 }, { title: '帶爸媽去旅行', area: '關係', progress: 10 }]), T('steps', '小步', 'footprints', '這一步', [link('goal', '哪個目標', 'goals'), F('done', '做到了', 'check')], [{ title: '報名比賽', goal: '跑完一場十公里', done: true }, { title: '一週跑兩次', goal: '跑完一場十公里' }])],
  pages: [
    P('home', '今年', 'target', [
      box('row', { gap: 24, wrap: false }, [el('ring', { value: '{{datedif(startof(today, "年"), today, "D") + 1}}', max: 365, size: 104, tone: 'caramel' }, aria('今年過了多少')), box('stack', { gap: 4 }, [el('heading', { level: 1, text: '{{today | date:"YYYY"}} 年' }), el('text', { text: '還有 {{datedif(today, endof(today, "年"), "D")}} 天', size: 's' })], css({ grow: true })), el('stat', { label: '今年完成', unit: '件' }, from('goals', { filter: { state: '完成', finish: 'thisYear' }, calc: 'count' }))], css({ mt: 16 })),
      ...AREAS.map((a) => a.split('|')).map(([name, tone]) => box('section', { title: name }, [box('repeat', { gap: 16, empty: false }, [el('progress', { label: '{{item.title}}', value: '{{item.progress + 0}}', max: 100, unit: '%', tone })], from('goals', { filter: { area: name }, sort: [{ field: 'progress', dir: 'desc' }] }), click(go('one')))], show(`goals.by.area.${name} > 0`))),
      first('goals', '今年想做什麼？', '寫第一件', 'add'), plus('再寫一件', 'add', show('goals.count > 0'))
    ], { header: 'none', width: 'narrow' }),
    P('wheel', '平不平衡', 'radar', [el('radar', { title: '每一塊的進度', unit: '%' }, from('goals', { group: 'area', calc: 'avg', field: 'progress' })), el('text', { text: '太扁的那一塊，下個月多給它一點時間。', size: 's' }, css({ text: 'center' }))]),
    record('one', 'goals', '個目標', [el('quote', { text: '{{record.why}}' }, show('record.why != ""')), el('slider', { label: '做到多少', min: 0, max: 100, step: 5, unit: '%' }, bind('record.progress')), box('section', { title: '下一小步' }, [el('list', { title: '{{item.title}}', badge: '{{if(item.done, "做到了", "")}}', empty: '拆成這週就能做的一小步' }, from('steps', { filter: { goal: '{{params.id}}' }, sort: [{ field: 'done', dir: 'asc' }] }), click(put('steps', { done: '{{!item.done}}' }))), el('button', { text: '加一小步', icon: 'plus', size: 's' }, click({ do: 'ask', title: '下一小步是什麼？', placeholder: '一週內做得到的', as: 'step' }, make('steps', { title: '{{step}}', goal: '{{params.id}}' })))]), box('fold', { title: '改名稱、日期、理由' }, [el('detail', { table: 'goals', record: '{{params.id}}', edit: true })])])
  ],
  dialogs: [adder('add', '今年想做的事', 'goals', ['title', 'area', 'due', 'why'], '寫下來')]
}));

const countdown = template({ id: 'countdown', name: '倒數日', group: 'planner', icon: 'hourglass', color: 'taro', main: 'days', desc: '還有幾天、已經幾天', words: '倒數 紀念日 生日 考試 節日 截止 交往 週年 重要日子 天數', helper: ['日子管家', '哪一天很重要？', '你記得重要的日子，提醒還有幾天。'] }, () => ({
  theme: { id: 'auto', accent: '#c3bdec', round: 'soft' }, nav: { type: 'none' },
  tables: [T('days', '日子', 'calendar-heart', '什麼日子', [F('day', '哪一天', 'date', { required: true }), pick('kind', '種類', ['紀念日|strawberry', '生日|cheese', '考試|sea', '旅行|matcha', '截止|caramel', '其他|gray'], { def: '紀念日' }), F('photo', '照片', 'image')], [{ title: '日文檢定', day: day(34), kind: '考試' }, { title: '小滿生日', day: day(9), kind: '生日' }, { title: '開始寫日記', day: day(-128), kind: '紀念日' }])],
  pages: [
    P('home', '倒數日', 'hourglass', [
      box('repeat', { gap: 0, empty: false }, [box('stack', { gap: 4, align: 'center' }, [el('text', { text: '離「{{item.title}}」還有', size: 'l' }), el('heading', { level: 1, text: '{{days(item.day, today)}} 天' }), el('text', { text: '{{item.day | date:"YYYY 年 M 月 D 日 dddd"}}', size: 's' })], css({ pad: 32, text: 'center' }))], from('days', { filter: { day: { gte: '{{today}}' } }, sort: [{ field: 'day', dir: 'asc' }], limit: 1 }), css({ bg: 'accent', radius: 'l', mt: 16 }), show('days.count > 0'), click(go('one'))),
      box('repeat', { dir: 'grid', min: 150, gap: 12, empty: false }, [el('countdown', { title: '{{item.title}}', date: '{{item.day}}' })], from('days', { sort: [{ field: 'day', dir: 'desc' }] }), show('days.count > 0'), click(go('one'))), first('days', '哪一天最重要？', '新增日子', 'add'), plus('新的日子', 'add', show('days.count > 0'))
    ], { header: 'none' }),
    record('one', 'days', '個日子', [el('image', { src: '{{record.photo}}', alt: '{{record.title}}', ratio: '4/3' }), el('countdown', { title: '{{record.title}}', date: '{{record.day}}', tone: 'taro' }), el('detail', { table: 'days', record: '{{params.id}}', edit: true })])
  ],
  dialogs: [adder('add', '新的日子', 'days', ['title', 'day', 'kind', 'photo'], '記住它')]
}));

// ---------- 學習 ----------
const KANA = 'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya - ゆyu - よyo らra りri るru れre ろro わwa - - - をo んn'.split(' ').map((s) => ({ k: s === '-' ? '' : s[0], r: s.slice(1) }));
const nihongo = template({ id: 'nihongo', name: '日文小卡', group: 'study', icon: 'languages', color: 'strawberry', main: 'words', desc: '每天翻幾張，忘掉的會再出現', words: '日文 日語 單字 背單字 五十音 假名 N5 N4 N3 語言 英文 韓文 詞彙 字卡 檢定 外語', helper: ['日文老師', '今天學哪個字？', '你教日文。例句要短，附上假名和中文。', '出三個 N5 單字考我'] }, () => ({
  theme: { id: 'auto', accent: '#f0a9b4', round: 'soft' },
  tables: [T('words', '單字', 'languages', '單字', [F('kana', '讀音'), F('mean', '意思', 'text', { required: true }), pick('level', '程度', ['N5|matcha', 'N4|sea', 'N3|cheese', 'N2|caramel', 'N1|strawberry'], { def: 'N5' }), F('say', '例句', 'longtext'), F('stage', '熟了幾次', 'number', { def: 0 }), F('due', '下次複習', 'date', { def: 'today' }), F('again', '上次忘記', 'date', { time: true, hidden: true })], [{ title: '猫', kana: 'ねこ', mean: '貓', say: '猫が窓のそばで寝ている。', due: day(0) }, { title: '一緒に', kana: 'いっしょに', mean: '一起', say: '一緒に帰りましょう。', due: day(0) }, { title: '甘い', kana: 'あまい', mean: '甜的', say: 'このケーキは甘い。', stage: 2, due: day(0) }, { title: '約束', kana: 'やくそく', mean: '約定', level: 'N4', say: '約束を守る。', stage: 1, due: day(2) }])],
  vars: [V('kana', '五十音', 'list', KANA), V('q', '找字'), V('level', '程度')],
  nav: { type: 'bottom', items: [{ page: 'home', label: '複習', icon: 'square-stack' }, { page: 'words', label: '單字', icon: 'book-a' }, { page: 'kana', label: '五十音', icon: 'grid-3x3' }] },
  pages: [
    P('home', '複習', 'square-stack', [
      el('heading', { level: 1, text: '今天的單字' }, css({ mt: 16, text: 'center' })),
      box('repeat', { gap: 16, empty: '今天的都複習完了，明天見。' }, [
        el('flip', { front: '{{item.title}}', back: '{{item.kana}}　{{item.mean}}', buttons: true }, on('good', run('learn', { id: '{{item.id}}', stage: '{{item.stage + 1}}' })), on('bad', put('words', { stage: 0, due: '{{today}}', again: '{{now}}' })), { data: { list: '{{item}}' }, name: '單字卡' }),
        box('row', { justify: 'center', gap: 8 }, [el('button', { text: '聽', icon: 'volume-2', size: 's' }, click({ do: 'speak', text: '{{item.title}}' }))]), box('fold', { title: '例句' }, [el('text', { text: '{{item.say}}', size: 'l' })], show('item.say != ""'))
      ], from('words', { filter: { due: { lte: '{{today}}' } }, sort: [{ field: 'again', dir: 'asc' }, { field: 'due', dir: 'asc' }], limit: 1 })),
      el('text', { text: '記得的會隔幾天再出現，忘記的馬上再來一次。', size: 'x' }, css({ text: 'center' }))
    ], { header: 'none', width: 'narrow' }),
    P('words', '單字', 'book-a', [el('search', { placeholder: '找單字、讀音或意思' }, bind('vars.q')), el('filter', { table: 'words', field: 'level', all: '全部', look: 'chips' }, bind('vars.level')), el('list', { title: '{{item.title}}', sub: '{{item.kana}}　{{item.mean}}', badge: '{{item.level}}', swipe: true, empty: '沒有這個字' }, from('words', { filter: { level: '{{vars.level}}' }, search: '{{vars.q}}', sort: [{ field: 'createdAt', dir: 'desc' }] }), click(go('one'))), plus('新單字', 'add')]),
    P('kana', '五十音', 'grid-3x3', [el('text', { text: '點一下聽發音。', size: 's' }, css({ text: 'center' })), box('repeat', { dir: 'grid', min: 58, gap: 8 }, [box('stack', { gap: 0, align: 'center' }, [el('text', { text: '{{item.k}}', size: 'l', bold: true }), el('text', { text: '{{item.r}}', size: 'x' })], show('item.k != ""'), css({ pad: 8, text: 'center' }))], items('vars.kana'), css({ w: 360, align: 'center' }), click({ do: 'speak', text: '{{item.k}}' }))]),
    record('one', 'words', '個字', [el('heading', { level: 1, text: '{{record.title}}', sub: '{{record.kana}}' }, css({ text: 'center', mt: 16 })), box('row', { justify: 'center' }, [el('button', { text: '聽', icon: 'volume-2' }, click({ do: 'speak', text: '{{record.title}}' })), el('button', { text: '聽例句', icon: 'volume-2' }, show('record.say != ""'), click({ do: 'speak', text: '{{record.say}}' }))]), el('detail', { table: 'words', record: '{{params.id}}', edit: true })])
  ],
  dialogs: [adder('add', '新單字', 'words', ['title', 'kana', 'mean', 'level', 'say'], '加進小卡')],
  actions: [{ id: 'learn', name: '排下一次複習', args: ['id', 'stage'], steps: [put('words', { stage: '{{args.stage}}', due: '{{dateadd(today, switch(args.stage, 1, 1, 2, 2, 3, 4, 4, 7, 5, 15, 6, 30, 60), "天")}}' }, '{{args.id}}')] }]
}));

const ABCD = ['A', 'B', 'C', 'D'];
const quizbank = template({ id: 'quizbank', name: '題庫', group: 'study', icon: 'file-check', color: 'sea', main: 'asks', desc: '自己出題，錯的會多考幾次', words: '題庫 考試 測驗 選擇題 刷題 證照 國考 練習 模擬考 複習', helper: ['出題老師', '要考哪一科？', '你幫忙出選擇題，附答案和一句解釋。', '幫我出三題歷史'] }, () => ({
  theme: { id: 'auto', accent: '#8dbfe0' },
  tables: [T('asks', '題目', 'circle-help', '題目', [F('a', '選項 A'), F('b', '選項 B'), F('c', '選項 C'), F('d', '選項 D'), pick('answer', '答案', ['A|matcha', 'B|sea', 'C|cheese', 'D|strawberry'], { def: 'A' }), F('why', '解釋', 'longtext'), F('subject', '科目'), F('seen', '做過幾次', 'number', { def: 0 }), F('wrong', '錯幾次', 'number', { def: 0 }), F('last', '上次做', 'date', { time: true })], [{ title: '起司是用什麼做的？', a: '牛奶', b: '麵粉', c: '黃豆', d: '蜂蜜', answer: 'A', why: '牛奶凝固之後壓掉水分，就是起司。', subject: '生活' }, { title: '台灣最高的山是哪一座？', a: '雪山', b: '合歡山', c: '玉山', d: '阿里山', answer: 'C', why: '玉山 3,952 公尺。', subject: '地理' }, { title: '一個圓的角度是多少？', a: '90 度', b: '180 度', c: '270 度', d: '360 度', answer: 'D', subject: '數學' }])],
  vars: [V('picked', '選了哪個'), V('ok', '答對', 'number', 0), V('n', '做了幾題', 'number', 0)],
  pages: [
    P('home', '做題', 'pencil', [
      box('row', { justify: 'between' }, [el('heading', { level: 1, text: '做題' }), el('text', { text: '這次 {{vars.ok}} / {{vars.n}}', size: 's' })], css({ mt: 16 })),
      box('repeat', { gap: 12, empty: '還沒有題目，先出一題吧' }, [el('text', { text: '{{item.subject}}', size: 's' }), el('heading', { level: 2, text: '{{item.title}}' }),
        ...ABCD.map((k) => el('button', { text: `${k}　{{item.${k.toLowerCase()}}}`, block: true, size: 'l', kind: `{{if(vars.picked != "" and item.answer == "${k}", "primary", if(vars.picked == "${k}", "danger", "soft"))}}`, disabled: `{{vars.picked != "" and vars.picked != "${k}" and item.answer != "${k}"}}` }, show(`item.${k.toLowerCase()} != ""`), click(iff('vars.picked == ""', [set('picked', k), set('n', '{{vars.n + 1}}'), iff(`item.answer == "${k}"`, [set('ok', '{{vars.ok + 1}}'), ding])])))),
        el('note', { text: '{{item.why}}', kind: '{{if(vars.picked == item.answer, "ok", "warn")}}' }, show('vars.picked != "" and item.why != ""')), el('button', { text: '下一題', icon: 'arrow-right', kind: 'primary', block: true }, show('vars.picked != ""'), click(put('asks', { seen: '{{item.seen + 1}}', wrong: '{{item.wrong + if(vars.picked == item.answer, 0, 1)}}', last: '{{now}}' }), set('picked', '')))
      ], from('asks', { sort: [{ field: 'seen', dir: 'asc' }, { field: 'last', dir: 'asc' }], limit: 1 })), plus('出一題', 'add', show('asks.count == 0'))
    ], { header: 'none', width: 'narrow' }),
    P('bank', '題目', 'library', [el('list', { title: '{{item.title}}', sub: '{{item.subject}}・做過 {{item.seen}} 次', badge: '{{if(item.wrong > 0, "錯 " & item.wrong & " 次", "")}}', swipe: true, empty: '還沒有題目' }, from('asks', { sort: [{ field: 'wrong', dir: 'desc' }] }), click(go('one'))), plus('出一題', 'add')]),
    P('score', '看弱點', 'chart-column', [el('bar', { title: '每一科錯了幾次', unit: '次' }, from('asks', { group: 'subject', calc: 'sum', field: 'wrong' })), box('section', { title: '最常錯的' }, [el('ranking', { title: '{{item.title}}', field: 'wrong', unit: ' 次', top: 8, empty: '還沒有錯過' }, from('asks', { filter: { wrong: { gte: 1 } } }), click(go('one')))])]),
    record('one', 'asks', '題', [el('detail', { table: 'asks', record: '{{params.id}}', edit: true })])
  ],
  dialogs: [adder('add', '出一題', 'asks', ['title', 'a', 'b', 'c', 'd', 'answer', 'why', 'subject'], '放進題庫')]
}));

const WEEK = ['一', '二', '三', '四', '五'];
const timetable = template({ id: 'timetable', name: '課表', group: 'study', icon: 'calendar-days', color: 'cheese', main: 'lessons', desc: '下一堂在哪，一眼就看到', words: '課表 上課 大學 選課 學校 作業 教室 課程 學期 功課 補習', helper: ['學伴', '下一堂是什麼課？', '你記得課表和作業。回答先說時間和教室。'] }, () => ({
  theme: { id: 'auto' },
  tables: [T('lessons', '課', 'book-open', '課名', [pick('day', '星期', ['一|cheese', '二|sea', '三|matcha', '四|strawberry', '五|taro'], { def: '一' }), F('at', '幾點', 'time', { def: '09:10' }), F('till', '到幾點', 'time', { def: '10:00' }), F('room', '教室'), F('teacher', '老師'), F('note', '備註')], [{ title: '微積分', day: '一', at: '09:10', till: '12:00', room: '綜合 301', teacher: '林老師' }, { title: '日文', day: '二', at: '13:20', till: '15:10', room: '語言 204' }, { title: '設計概論', day: '三', at: '10:20', till: '12:10', room: '藝術 B1' }, { title: '體育', day: '四', at: '08:10', till: '10:00', room: '體育館' }, { title: '程式設計', day: '五', at: '14:20', till: '17:10', room: '資訊 102' }]), T('works', '作業', 'clipboard-list', '作業', [link('lesson', '哪一門課', 'lessons'), F('due', '哪天交', 'date', { def: 'today' }), F('done', '交了', 'check')], [{ title: '習題 3.2', lesson: '微積分', due: day(3) }, { title: '期中報告大綱', lesson: '設計概論', due: day(8) }])],
  vars: [V('d', '星期幾', 'text', '一')],
  pages: [
    P('home', '課表', 'calendar-days', [
      box('stack', { gap: 16 }, [el('segment', { options: WEEK }, bind('vars.d'), aria('星期幾')), box('repeat', { gap: 8, empty: '這天沒有課' }, [box('row', { gap: 16, wrap: false }, [box('stack', { gap: 0 }, [el('text', { text: '{{item.at}}', bold: true }), el('text', { text: '{{item.till}}', size: 'x' })], css({ w: 48 })), box('stack', { gap: 0 }, [el('text', { text: '{{item.title}}', bold: true }), el('text', { text: '{{item.room}} {{item.teacher}}', size: 's' })], css({ grow: true, pad: 12, bg: 'cheese' }))])], from('lessons', { filter: { day: '{{vars.d}}' }, sort: [{ field: 'at', dir: 'asc' }] }), click(go('one')))], { at: { mid: { hidden: true } } }),
      box('grid', { cols: 5, gap: 12 }, WEEK.map((d, i) => box('stack', { gap: 8 }, [el('text', { text: `週${d}`, bold: true, size: 's' }, css({ text: 'center' })), box('repeat', { gap: 8, empty: false }, [box('stack', { gap: 0 }, [el('text', { text: '{{item.at}}', size: 'x' }), el('text', { text: '{{item.title}}', bold: true, size: 's' }), el('text', { text: '{{item.room}}', size: 'x' })], css({ pad: 12, bg: ['cheese', 'sea', 'matcha', 'strawberry', 'taro'][i] }))], from('lessons', { filter: { day: d }, sort: [{ field: 'at', dir: 'asc' }] }), click(go('one')))])), { hidden: true, at: { mid: { hidden: false } }, name: '一週課表' }), plus('加一堂課', 'add')
    ], { on: { open: [set('d', '{{switch(weekday(today, 2), 1, "一", 2, "二", 3, "三", 4, "四", 5, "五", "一")}}')] } }),
    P('works', '作業', 'clipboard-list', [el('todo', { done: 'done', sub: '{{item.lesson.title}}・{{item.due | date:"M月D日 ddd"}}', hide: true, add: '加一份作業' }, from('works', { sort: [{ field: 'due', dir: 'asc' }] }), click(go('work')))], { width: 'narrow' }),
    record('one', 'lessons', '堂課', [el('detail', { table: 'lessons', record: '{{params.id}}', edit: true }), box('section', { title: '這門課的作業' }, [el('todo', { done: 'done', sub: '{{item.due | date:"M月D日"}}' }, from('works', { filter: { lesson: '{{params.id}}' } }))])]), record('work', 'works', '份作業', [el('detail', { table: 'works', record: '{{params.id}}', edit: true })])
  ],
  dialogs: [adder('add', '加一堂課', 'lessons', ['title', 'day', 'at', 'till', 'room', 'teacher'], '加進課表')]
}));

const mistakes = template({ id: 'mistakes', name: '錯題本', group: 'study', icon: 'notebook-text', color: 'strawberry', main: 'errors', desc: '拍下來，寫一句為什麼錯', words: '錯題 訂正 考試 複習 數學 英文 國文 理化 錯誤 弱點', helper: ['訂正小老師', '哪一題卡住了？', '你陪人訂正。先問想法，再一步一步解釋。'] }, () => ({
  theme: { id: 'auto', accent: '#f3a7a0' },
  tables: [T('errors', '錯題', 'notebook-text', '哪一題', [F('photo', '題目照片', 'image'), pick('subject', '科目', ['國文|caramel', '英文|sea', '數學|strawberry', '自然|matcha', '社會|taro', '其他|gray'], { def: '數學' }), pick('why', '為什麼錯', ['粗心|cheese', '觀念不懂|strawberry', '沒背熟|taro', '題目看錯|sea', '時間不夠|gray'], { def: '觀念不懂' }), F('fix', '正確的作法', 'longtext'), F('times', '訂正幾次', 'number', { def: 0 }), F('next', '下次再看', 'date', { def: 'today' }), F('ok', '真的會了', 'check')], [{ title: '二次函數頂點', subject: '數學', why: '觀念不懂', fix: '先配方，再看括號裡變成 0 的 x。', next: day(0) }, { title: '關係代名詞 which / that', subject: '英文', why: '粗心', fix: '逗號後面只能用 which。', times: 1, next: day(4) }])],
  vars: [V('s', '科目')],
  pages: [
    P('home', '今天再看', 'refresh-cw', [
      el('heading', { level: 1, text: '今天再看一次' }, css({ mt: 16 })),
      box('repeat', { gap: 16, empty: '今天沒有要複習的。新的錯題按下面加進來。' }, [box('row', { gap: 8 }, [el('badge', { text: '{{item.subject}}' }), el('badge', { text: '{{item.why}}' })]), el('heading', { level: 2, text: '{{item.title}}' }), el('image', { src: '{{item.photo}}', alt: '{{item.title}}', zoom: true }), box('fold', { title: '看正確的作法' }, [el('markdown', { text: '{{item.fix}}' })]), box('grid', { cols: 2, gap: 8 }, [el('button', { text: '還不熟', block: true }, click(put('errors', { times: '{{item.times + 1}}', next: '{{dateadd(today, 1, "天")}}' }))), el('button', { text: '會了', kind: 'primary', block: true }, click(put('errors', { times: '{{item.times + 1}}', next: '{{dateadd(today, 7, "天")}}', ok: '{{item.times >= 2}}' }), tell('一週後再考你一次')))])], from('errors', { filter: { next: { lte: '{{today}}' }, ok: false }, sort: [{ field: 'next', dir: 'asc' }], limit: 1 })), plus('記一題', 'add')
    ], { header: 'none', width: 'narrow' }),
    P('all', '全部', 'layout-grid', [el('filter', { table: 'errors', field: 'subject', all: '全部', look: 'chips', count: true }, bind('vars.s')), el('cards', { title: '{{item.title}}', sub: '{{item.why}}', image: '{{item.photo}}', badge: '{{if(item.ok, "會了", "")}}', look: 'card', min: 160, empty: '這一科還沒有錯題' }, from('errors', { filter: { subject: '{{vars.s}}' }, sort: [{ field: 'createdAt', dir: 'desc' }] }), click(go('one')))]),
    P('look', '看弱點', 'chart-pie', [box('split', { ratio: '1:1', gap: 24 }, [el('donut', { title: '為什麼錯', unit: '題' }, from('errors', { group: 'why', calc: 'count' })), el('bar', { title: '哪一科', unit: '題' }, from('errors', { group: 'subject', calc: 'count' }))])]),
    record('one', 'errors', '題', [el('image', { src: '{{record.photo}}', alt: '{{record.title}}', zoom: true }), el('detail', { table: 'errors', record: '{{params.id}}', edit: true })])
  ],
  dialogs: [adder('add', '記一題', 'errors', ['title', 'photo', 'subject', 'why', 'fix'], '收進錯題本')]
}));

export default [planner, habits, yearplan, countdown, nihongo, quizbank, timetable, mistakes];
