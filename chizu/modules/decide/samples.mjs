// 範例：兩份常抽的清單、一個正在想的決定、一個可以回頭看的決定
export function samples({ create, day, at }) {
  const o = (id, name, d) => ({ id, name, ...d }); create('picklist', { title: '宵夜吃什麼', items: ['鹽酥雞', '滷味', '泡麵', '豆花', '去睡覺'].map((n, i) => o('w' + i, n)), log: [] });
  create('picklist', { title: '午餐吃什麼', items: ['拉麵', '便當', '水餃', '壽司', '咖哩', '義大利麵'].map((n, i) => o('m' + i, n)), log: [{ at: at(-1, '12:02'), how: 'wheel', result: '水餃' }, { at: at(-2, '11:58'), how: 'wheel', result: '便當' }] });
  const base = { pros: {}, cons: {}, worst: {}, ahead: {}, by: null, choice: null, reason: '', sure: 70, expect: '', letter: '', decidedAt: null, reviewAt: null, review: null, note: '' };
  create('decision', { ...base, title: '暑假要去實習還是修課', state: 'open', by: day(12), options: [o('a', '去實習'), o('b', '暑修'), o('c', '在家準備考試')], criteria: [o('k1', '以後的發展', { weight: 5 }), o('k2', '收入', { weight: 2 }), o('k3', '壓力', { weight: 3 }), o('k4', '能不能反悔', { weight: 2 })], scores: { a: { k1: 5, k2: 5, k3: 2, k4: 2 }, b: { k1: 3, k2: 1, k3: 3, k4: 4 }, c: { k1: 4, k2: 1, k3: 4, k4: 5 } }, pros: { a: '有收入\n知道自己喜不喜歡這一行' }, cons: { a: '開學前沒有休息' }, worst: { a: { text: '做了兩週發現不適合', bear: 'ok' } } });
  create('decision', { ...base, title: '要不要搬到離學校近一點', state: 'decided', options: [o('a', '搬'), o('b', '先不搬')], criteria: [o('k1', '通勤時間', { weight: 4 }), o('k2', '房租', { weight: 3 })], scores: { a: { k1: 5, k2: 2 }, b: { k1: 2, k2: 5 } }, choice: 'a', reason: '每天可以多睡一小時。', sure: 80, expect: '一個月內會習慣，錢會比較緊。', letter: '如果錢真的很緊，先檢查外食，不要急著後悔。', decidedAt: at(-90, '21:00'), reviewAt: day(-1) });
}
