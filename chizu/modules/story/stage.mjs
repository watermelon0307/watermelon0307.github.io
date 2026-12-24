// 做到哪了：分鏡的每一格、每一支動畫都用這六個階段，總進度從這裡算。
export const STAGES = [['', '草稿'], ['key', '關鍵格'], ['tween', '中間格'], ['color', '上色'], ['comp', '合成'], ['done', '完成']];
const LAST = STAGES.length - 1, at = (v) => Math.max(0, STAGES.findIndex(([id]) => id === (v || '')));
export const stageName = (v) => STAGES[at(v)][1];
/** 每個鏡頭在哪個階段。分鏡一格算一個，動畫整支算一個 */
const stagesOf = (o) => (o.kind === 'shots' ? (o.shots || []).map((s) => s.state || '') : o.kind === 'motion' ? [o.stage || ''] : []);
/** → total 幾個鏡頭、done 做完幾個、part 0～1、moved 有沒有標過、by 每個階段各幾個 */
export function progress(list) {
  const all = [].concat(list || []).flatMap(stagesOf), sum = all.reduce((n, v) => n + at(v) / LAST, 0);
  return { total: all.length, done: all.filter((v) => v === 'done').length, part: all.length ? sum / all.length : 0, moved: all.some(Boolean), by: STAGES.map(([id, name]) => [id, name, all.filter((v) => (v || '') === id).length]) };
}
/** 還沒全部做完就不寫 100% */
export const percent = (p) => (p.total && p.done === p.total ? 100 : Math.min(99, Math.round(p.part * 100)));
export const sayStages = (p) => p.by.filter(([, , n]) => n).map(([, name, n]) => `${name} ${n}`).join('、');
