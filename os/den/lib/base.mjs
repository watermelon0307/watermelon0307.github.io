// 坑單共用的字和算法：分類、狀態、單位、進度怎麼念、日期怎麼念。沒有畫面、不連網路，測試直接在 node 裡跑。
export const KINDS = [['anime', '動畫'], ['manga', '漫畫'], ['novel', '小說'], ['series', '影集'], ['film', '電影'], ['game', '遊戲'], ['drama', '廣播劇'], ['music', '音樂'], ['other', '其他']];
/** 順序就是畫面上的順序；字會跟著分類換（遊戲是「在玩」），用 stateName 拿 */
export const STATES = [['doing', '在看'], ['want', '想看'], ['done', '看完'], ['hold', '擱置'], ['drop', '棄坑']];
export const UNITS = [['ep', '集'], ['ch', '話'], ['vol', '卷'], ['sec', '章'], ['page', '頁'], ['hour', '小時'], ['custom', '自訂']];

const kinds = Object.fromEntries(KINDS), units = Object.fromEntries(UNITS), SEE = { game: '玩', music: '聽', drama: '聽' };
export const kindName = (k) => kinds[k] || '作品';
/** 這一類用哪個動詞：看、玩、聽 */
export const verb = (kind) => SEE[kind] || '看';
export const stateName = (s, kind) => { const v = verb(kind); return { doing: '在' + v, want: '想' + v, done: v + '完', hold: '擱置', drop: '棄坑' }[s] || ''; };
/** 沒選過單位時，照分類給一個最常用的；電影和專輯沒有進度可以數 */
export const unitOf = (kind) => ({ manga: 'ch', novel: 'sec', game: 'hour' })[kind] || 'ep';
export const countable = (w) => w.unit === 'custom' || +w.progress > 0 || +w.total > 1 || !['film', 'music'].includes(w.kind);
export const unitName = (w) => (w.unit === 'custom' ? w.unit_name || '格' : units[w.unit || unitOf(w.kind)] || '集');
export const num = (n) => String(Math.round((+n || 0) * 10) / 10);
const each = (w) => !['hour', 'custom'].includes(w.unit || unitOf(w.kind));   // 一集一集數的才說「第幾集」
/** 進度的一句話：「12／28 集」「第 12 集」「32 小時」「全 28 集」；沒有就空字串 */
export function progressText(w) {
  const u = unitName(w), p = +w.progress || 0, t = +w.total || 0, gap = u === '%' ? '' : ' ';
  if (w.state === 'want' && !p) return t && countable(w) ? `共 ${num(t)}${gap}${u}` : '';
  if (w.state === 'done') return t > 1 ? (u === '%' ? '' : `全 ${num(t)} ${u}`) : p > 1 ? `${num(p)}${gap}${u}` : '';
  if (!p) return t && countable(w) ? `共 ${num(t)}${gap}${u}` : '';
  if (u === '%') return num(p) + '%';
  return t ? `${num(p)}／${num(t)} ${u}` : each(w) ? `第 ${num(p)} ${u}` : `${num(p)} ${u}`;
}
/** 狀態加進度：「在看，第 12 集」「看完」 */
export const statusText = (w) => { const p = progressText(w); return stateName(w.state, w.kind) + (p && w.state !== 'want' ? '，' + p : ''); };
/** 下一格：小說的頁、遊戲的小時一次加一也合理；最後一格停住 */
export const next = (w, by = 1) => { const t = +w.total || 0, n = Math.max(0, Math.round(((+w.progress || 0) + by) * 10) / 10); return t ? Math.min(t, n) : Math.min(99999, n); };
export const share = (w) => (+w.total ? Math.max(0, Math.min(1, (+w.progress || 0) / +w.total)) : 0);

/* ---------- 日期：記得多少寫多少（2024、2024-03、2024-03-12） ---------- */
export const today = (d = new Date()) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const YEAR = new Date().getFullYear();
/** 「3 月 12 日」「2024 年 3 月」「2024 年」；同一年的不寫年份 */
export function dayText(s, { full } = {}) {
  const [y, m, d] = String(s || '').split('-'); if (!y) return '';
  const year = full || +y !== YEAR || !m ? y + ' 年' : '';
  return [year, m && +m + ' 月', d && +d + ' 日'].filter(Boolean).join(' ');
}
/** 目錄用的窄寫法：2024.3.12 */
export const dayShort = (s) => String(s || '').split('-').map((x) => +x || '').filter(Boolean).join('.');
export const okDay = (s) => { const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(s || ''); if (!m || +m[1] < 1800 || +m[1] > 2199 || (m[2] && (+m[2] < 1 || +m[2] > 12))) return false; if (!m[3]) return true; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 && +m[3] > 0; };
/** 這部算在哪一年：看完的那年；沒寫就用開始的 */
export const yearOf = (w) => (w.finished || w.started || '').slice(0, 4);
/** 作品在書架上的年月（看完的），沒有月就是 0 */
export const monthOf = (w) => +(w.finished || w.started || '').slice(5, 7) || 0;
/** 半顆星一格（1–10）→「4.5」 */
export const stars = (r) => (r > 0 ? num(r / 2) : '');
/** 一到十五字的中文量詞：重看幾次 */
export const againText = (n, kind) => (n > 0 ? `重${verb(kind)} ${n} 次` : '');
