// 聽懂「拿一張方格紙」「我要手寫」這類的話（沒有 AI 的時候用，純函式）
const PAPER = [[/五線譜|樂譜/, 'staff'], [/康乃爾/, 'cornell'], [/方格|格子/, 'grid'], [/點陣|點點/, 'dot'], [/橫線|橫格/, 'line'], [/計畫/, 'plan'], [/空白|白紙/, 'blank']];
export function matchInk(text) {
  const t = String(text || '').trim(); if (!t || t.length > 40 || /變成|轉成|辨識|認出/.test(t)) return null; const paper = PAPER.find(([re]) => re.test(t))?.[1];
  const hand = /手寫|手繪|塗鴉|用筆寫/.test(t), verb = /開|新增|新的|建|拿|來|給我|想|要|寫/.test(t), sheet = /[一張頁本]{1,2}.*(紙|五線譜|樂譜|康乃爾|方格|點陣)|^(拿|來|給我).*(紙|五線譜|樂譜)/.test(t); if (!(hand && verb) && !(sheet && verb && paper)) return null;
  const title = /(?:叫|標題(?:是|叫)?|名稱(?:是|叫)?)[「『\s]*([^」』]{1,30})[」』]?$/.exec(t)?.[1]?.trim(); return { args: { ...(paper && { paper }), ...(title && { title }), ...(/無限|很長/.test(t) && { shape: 'endless' }), ...(/橫的|橫式/.test(t) && { shape: 'wide' }) }, score: hand && sheet ? 0.9 : hand ? 0.84 : 0.88 };
}
