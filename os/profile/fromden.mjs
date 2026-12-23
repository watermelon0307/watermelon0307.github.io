// 從坑單帶到名片：只拿本人設成「公開」的坑單，單筆藏起來的也不拿。坑單讀不到（沒開過、瀏覽器不給用）就當作沒有。
//   await publicWorks() → [{ t 名稱, c:'watch'｜'read'｜'play'｜'listen'｜null, s 進度, d 開始日期, on 進行中 }]，進行中的排前面
const KIND = { anime: 'watch', film: 'watch', live: 'watch', stage: 'watch', vtuber: 'watch', manga: 'read', novel: 'read', doujin: 'read', game: 'play', trpg: 'play', vocaloid: 'listen', project: 'listen' };
const NOT = new Set(['want', 'wait', 'heard', 'unsure', 'out', 'drop']);
/** strict：讀不到就丟錯，坑單還是空的（剛換裝置、還沒同步）回 null；自動更新要分得出「沒有在看」和「還不知道」 */
export async function publicWorks({ strict = false } = {}) {
  try {
    const { den } = await import('../den/store.mjs'); await den.ready(); const out = new Map(); if (strict && !den.items(null, {}).length) return null;
    for (const l of den.lists()) if (l.see === 'public' && !l.hidden) for (const i of den.items(l.id, {})) {
      if (i.hide || !i.title || NOT.has(i.state)) continue; const p = i.progress, on = ['doing', 'again'].includes(i.state), k = i.key || i.title, x = { t: String(i.title).slice(0, 60), c: KIND[i.cat] || null, s: p?.n ? '第 ' + p.n + ' ' + (p.unit || '集') : '', d: i.since || '', on, at: i.at || 0 };
      if (!out.has(k) || (on && !out.get(k).on)) out.set(k, x);
    }
    return [...out.values()].sort((a, b) => b.on - a.on || b.at - a.at);
  } catch (e) { if (strict) throw e; return []; }
}
