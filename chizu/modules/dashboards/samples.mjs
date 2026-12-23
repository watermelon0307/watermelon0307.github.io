// 範例：一塊「我的一週」，數字都從其他範例資料算出來
export function samples({ create }) { create('dashboard', { title: '我的一週', range: 'week', custom: null, blocks: [['tasks.done', 'm'], ['tasks.due', 'm'], ['focus.day', 'm'], ['cal.load', 'm'], ['projects.left', 'l'], ['money.where', 'm'], ['habits.keep', 'm']].map(([metric, size], i) => ({ id: 's' + i, metric, size })) }); }
