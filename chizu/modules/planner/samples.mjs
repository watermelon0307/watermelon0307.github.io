// 第一次打開時的範例：一年一個方向、一季兩個目標、這個月一小段，速度照今天是哪一天算，不會一打開就全部落後。
import { today, addDays, diffDays, atISO } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { periodOf, rangeOf } from './periods.mjs';

const T = () => today(), gone = ({ from, to }) => Math.min(1, (diffDays(from, T()) + 1) / (diffDays(from, to) + 1));
/** 每一兩週記一筆，記到現在的數字 */
const trail = (r, value) => { const days = Math.max(1, diffDays(r.from, T())), n = Math.min(8, Math.max(1, Math.floor(days / 6))); return Array.from({ length: n }, (_, i) => [addDays(T(), -Math.round((days * (n - 1 - i)) / n)), Math.round((value * (i + 1)) / n)]); };
export function samples({ create }) {
  const span = (l) => ({ level: l, period: periodOf(l, T()), ...rangeOf(l, periodOf(l, T())) }), y = span('year'), q = span('quarter'), m = span('month');
  const add = (s, f) => create('goal', { status: 'active', method: 'smart', level: s.level, period: s.period, due: s.to, start: s.from, why: '', ...f });
  const number = (r, target, unit, pace = 1) => { const current = Math.max(1, Math.min(target - 1, Math.round(target * gone(r) * pace))); return { by: 'number', start: 0, target, current, unit, log: trail(r, current) }; };
  const far = add(y, { title: '花 200 個小時做自己的作品', why: '拿得出來給朋友看，也想再做下一件', order: 1, measure: number(y, 200, '小時') });
  const n3 = add(q, { title: '準備好日檢 N3', why: '看得懂喜歡的漫畫，不用等翻譯', order: 1, method: 'okr', keyResults: [{ id: shortId(6), title: '背 600 個單字', ...number(q, 600, '個') }, { id: shortId(6), title: '寫完 20 回模擬題', ...number(q, 20, '回') }] });
  const book = add(q, { title: '讀完 6 本書', why: '睡前不滑手機，改成看書', order: 2, measure: number(q, 6, '本', 1.05) });
  const step = add(m, { title: '把第一章做完', why: '', order: 1, start: addDays(T(), -7), parentId: far.id, measure: { by: 'tasks' } });
  const names = [['寫第一章大綱', true, -6, 60], ['畫角色草圖', true, -3, 90], ['寫完第一章初稿', false, 2, 120], ['請朋友試看', false, 4, 30]]; let prev = null;
  for (const [title, done, n, estimate] of names) { const at = addDays(T(), n), t = create('task', { title, goalId: step.id, due: at, estimate, category: 'create', status: done ? 'done' : 'todo', ...(done && { doneAt: atISO(at, '20:00') }), ...(prev && !done && { blockedBy: [prev] }) }); prev = t.id; }
  return [far, n3, book, step];
}
