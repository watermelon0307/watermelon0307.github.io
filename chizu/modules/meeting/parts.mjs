// 一場會議裡的每一部分，和搜尋要的文字。開機就會用到，所以從 logic.mjs 分出來；資料壞掉或少欄位時當作空的。
export const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []), str = (v) => String(v ?? '').trim();
export const agendaOf = (m) => list(m?.agenda), entriesOf = (m) => list(m?.entries), pollsOf = (m) => list(m?.polls), asksOf = (m) => list(m?.asks), peopleOf = (m) => list(m?.people), prepOf = (m) => list(m?.prep), recsOf = (m) => list(m?.recordings);
/** 給搜尋用的全部文字 */
export const wordsOf = (m) => [m.title, m.goal, m.place, ...peopleOf(m).map((p) => p.name), ...agendaOf(m).map((a) => a.title), ...entriesOf(m).flatMap((e) => [e.text, e.why, e.who]), ...pollsOf(m).map((p) => p.q), ...asksOf(m).map((a) => a.text), m.minutes?.text].map(str).filter(Boolean).join('\n');
