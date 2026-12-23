// 模板變數的定義。開機就會載入（登錄模板時要用），所以不帶任何相依。
// 寫成一行：date topic:主題 days:幾天=3# level:難度=簡單/普通/困難 people:出席的人* note:補充~（#數字 *清單 ~多行，用 / 分開的是選項）
const KNOWN = {
  date: { label: '日期', type: 'date' }, project: { label: '專案', type: 'text', from: 'project' }, course: { label: '課程', type: 'text', from: 'course' }, author: { label: '作者', type: 'text' },
  place: { label: '地點', type: 'text' }, people: { label: '有誰', type: 'list', hint: '用頓號分開' }, start: { label: '幾點開始', type: 'time', default: '09:00' }
};
export function parseVars(line = '') {
  if (Array.isArray(line)) return line;
  return String(line).trim().split(/\s+/).filter(Boolean).map((w) => {
    const m = /^([\w\u4e00-\u9fff]+)(?::([^=]+?))?(?:=(.*?))?([#*~]?)$/.exec(w); if (!m) return null;
    const [, id, label, def, mark] = m, base = KNOWN[id] || { label: id, type: 'text' }, opts = def?.includes('/') && !mark ? def.split('/') : null;
    return { id, ...base, ...(label && { label }), ...(def != null && { default: opts ? opts[0] : def }), ...(opts && { type: 'select', options: opts }), ...(mark && { type: { '#': 'number', '*': 'list', '~': 'area' }[mark] }) };
  }).filter(Boolean);
}
export const varsText = (vars) => vars.map((v) => `${v.id}:${v.label.replace(/[\s=:]/g, '')}${v.type === 'select' ? '=' + v.options.join('/') : v.default ? '=' + v.default : ''}${{ number: '#', list: '*', area: '~' }[v.type] || ''}`).join(' ');
export const listOf = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[、,，;；\n]+/)).map((x) => String(x).trim()).filter(Boolean);
// 自己寫模板的人會直接打中文：{{日期}} 就是 {{date}}
export const ALIAS = { 日期: 'date', 今天: 'date', 專案: 'project', 課程: 'course', 作者: 'author', 地點: 'place', 時間: 'start', 有誰: 'people' };
export const known = (id) => KNOWN[id];
