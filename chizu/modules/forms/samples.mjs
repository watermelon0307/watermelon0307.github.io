// 範例：一份已經有人填的聚餐調查。開機就會載入，所以這裡只放資料。
import { newId } from '../../core/id.mjs';
const o = (id, name) => ({ id, name });
export function samples({ create, at }) {
  const id = newId('form'), home = `#/forms/${id}/answers`, col = create('collection', { title: '週末聚餐，想吃什麼 的回覆', icon: 'clipboard-list', system: 'forms', home, titleName: '誰填的', fields: [], views: [] });
  const questions = [{ id: 'qname1', type: 'short', title: '你的名字', required: true }, { id: 'qwhen1', type: 'matrix', title: '這些時間可以嗎', required: true, rows: [o('a', '週五晚上'), o('b', '週六中午'), o('c', '週六晚上')], cols: [o('y', '可以'), o('m', '勉強'), o('n', '不行')] },
    { id: 'qfood1', type: 'multi', title: '想吃哪一種', required: true, max: 2, other: true, options: [o('hot', '火鍋'), o('bbq', '燒肉'), o('jp', '日式'), o('it', '義式'), o('tw', '台菜')] }, { id: 'qcost1', type: 'slider', title: '一個人的預算', min: 200, max: 2000, step: 100, money: true },
    { id: 'qcan01', type: 'single', title: '有不能吃的東西嗎', required: true, options: [o('no', '沒有'), o('yes', '有')] }, { id: 'qwhat1', type: 'short', title: '不能吃什麼', hint: '例如 花生、海鮮', required: true }];
  create('form', { id, title: '週末聚餐，想吃什麼', desc: '一分鐘就填完，我來訂位。', mode: 'page', look: { style: 'letter', color: '#E58F86', cover: 'check', font: 'sans', tone: 'light', coverBlob: null }, questions, rules: [{ id: 'rsample', if: [{ q: 'qcan01', op: 'is', v: ['yes'] }], do: 'show', to: ['qwhat1'] }], thanks: { title: '收到，等我消息', text: '時間和餐廳決定好會告訴大家。' }, back: { way: 'code' }, status: 'open', collectionId: col.id, lastAnswerAt: at(-1, '21:10') });
  const rows = [['小安', 'ynm', ['hot', 'jp'], 800, 'no'], ['阿哲', 'myy', ['hot'], 700, 'no'], ['Mina', 'nyy', ['bbq', 'it'], 1200, 'yes', '花生'], ['凱', 'yny', ['bbq'], 1500, 'no'], ['小雨', 'nmy', ['hot', 'tw'], 600, 'yes', '牛肉'], ['Ryan', 'yyy', ['jp'], 1000, 'no'], ['阿嬤', 'nyn', ['tw'], 500, 'yes', '太辣的'], ['書宇', 'mny', ['hot', 'bbq'], 900, 'no']];
  rows.forEach(([title, w, food, cost, can, what], i) => create('record', { title, collectionId: col.id, order: (i + 1) * 1000, home, props: { f_at: at(-1 - Math.floor(i / 3), `${String(9 + i).padStart(2, '0')}:${i % 2 ? '10' : '42'}`), qname1: title, qwhen1_a: w[0], qwhen1_b: w[1], qwhen1_c: w[2], qfood1: food, qcost1: cost, qcan01: can, ...(what && { qwhat1: what }) }, answer: { form: id, rid: null, via: 'code', ms: 42000 + i * 7000 } }));
}
