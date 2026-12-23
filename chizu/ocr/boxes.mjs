// 讀出來的字一格一格拿：同一列隔很開的幾段（課表、價目表、收據）readText 會收在那一行的 cells 裡，
// 要照位置對欄位的地方先用這個攤開。純計算。
//   boxesOf(lines) → [{ text, confidence, box:{x,y,w,h} }]
export const boxesOf = (lines) => (lines || []).flatMap((l) => (l.cells?.length > 1 ? l.cells.map((c) => ({ text: c.text, confidence: c.confidence ?? l.confidence ?? null, box: c.box })) : [l])).filter((b) => b.box && String(b.text || '').trim());
