// 流程 → 白話。explainFlow 是一段話；explainSteps 是一步一行，給「芝芝打算怎麼做」用。
import { parseDep, order } from '../model.mjs';
import { nodeType, groupOf } from '../registry.mjs';
import { describeTrigger } from '../triggers.mjs';
import { describeConditions } from '../expr.mjs';

/** 沒有模型就做不到的步驟，回傳要哪一種模型；其他 AI 步驟沒有模型時會改用內建規則 */
export const modelFor = (n) => {
  const p = n.params || {}; if (n.type === 'audio.transcribe') return 'speech'; if (n.type === 'image.describe') return 'vision';
  return n.type === 'ai.translate' || (n.type === 'ai.extract' && p.what === 'custom') || (n.type === 'ai.generate' && (p.format === 'json' || !String(p.input || '').trim())) ? 'write' : '';
};

const clip = (s, n) => { const t = [...String(s)]; return t.length > n ? t.slice(0, n - 1).join('') + '…' : t.join(''); };
const summary = (flow, n) => { try { return nodeType(n.type)?.summary?.(n.params || {}, { flow, node: n }) || ''; } catch { return ''; } };
// 使用者（或芝芝）取過名字的步驟，名字就是最好的說明；還是預設名稱時補上設定的內容
const phrase = (flow, n) => words(flow, n).replace(/我/g, '你');                       // 步驟的名字是使用者的口吻（通知我），說明是芝芝在說（通知你）
function words(flow, n) {
  const def = nodeType(n.type); if (!def) return n.name || n.type; const own = n.name && n.name !== def.name, more = own ? '' : summary(flow, n);
  if (n.type === 'logic.if') return /^如果./.test(n.name || '') ? n.name : `如果${ifText(flow, n)}`;
  if (n.type === 'user.approval') return '停下來給你看，你同意才繼續';
  return more ? `${n.name}（${clip(more, 26)}）` : n.name || def.name;
}
/** 觸發器說成「…時」；時間類的照原樣 */
export const whenText = (t) => { const s = describeTrigger(t); return ['once', 'repeat', 'schedule', 'manual'].includes(t.type) || /[時前後]$/.test(s) ? s : `${s}時`; };
const ifText = (flow, n) => { try { return describeConditions(n.params?.conditions, flow); } catch { return n.name; } };
const kids = (flow, id, port) => flow.nodes.filter((n) => !n.off && n.dependsOn.some((d) => { const p = parseDep(d); return p.id === id && (port === undefined || p.port === port); }));

const PORT = { true: '成立時', false: '不成立時', rejected: '不同意時', error: '連不上時' };
/** 一步一行：[{ id, text, icon, tone, ai, branch:'如果…'|'不然'|'' , depth }] */
export function explainSteps(flow) {
  const at = new Map(), out = [], rank = order(flow);
  const put = (n, depth, branch = '') => {
    const g = groupOf(n.type); out.push({ id: n.id, text: phrase(flow, n), icon: nodeType(n.type)?.icon || 'puzzle', tone: g.tone, ai: n.type.startsWith('ai.') || ['image.describe', 'audio.transcribe'].includes(n.type), depth, branch }); at.set(n.id, depth);
    for (const k of order(flow, n.id)) put(flow.nodes.find((x) => x.id === k), depth + 1, '每一筆都');
  };
  // 分支裡的步驟緊接在「如果」後面列完，再回到主線；不然縮排會掛在別的步驟底下
  const visit = (id) => {
    const n = flow.nodes.find((x) => x.id === id); if (!n || n.off || at.has(id)) return; const deps = n.dependsOn.map(parseDep).filter((d) => flow.nodes.some((x) => x.id === d.id && !x.off)); if (deps.some((d) => !at.has(d.id))) return;
    const gate = deps.find((d) => PORT[d.port]), depth = gate ? at.get(gate.id) + 1 : Math.max(0, ...deps.map((d) => at.get(d.id))); put(n, depth, gate ? PORT[gate.port] : '');
    const yes = (k) => (k.dependsOn.includes(`${id}:true`) ? 0 : 1); for (const k of kids(flow, id).sort((a, b) => yes(a) - yes(b))) if (depth || k.dependsOn.some((d) => { const p = parseDep(d); return p.id === id && PORT[p.port]; })) visit(k.id);
  };
  for (const id of rank) visit(id);
  return out;
}
const MODE = { approval: '會改到資料或送到外面之前，先給你看過。', draft: '只產生草稿，不會改到正式資料。' };
/** 一段白話：什麼時候、先看什麼、再做什麼、最後放哪 */
export function explainFlow(flow) {
  const live = flow.nodes.filter((n) => !n.off), when = whenText(flow.trigger); if (!live.length) return `${when}執行，但還沒有任何步驟。`;
  const told = new Set(), list = order(flow).map((id) => flow.nodes.find((n) => n.id === id)).filter((n) => !n.off), text = [];
  const first = list.filter((n) => !n.dependsOn.length); if (first.length > 1) { text.push(`先${join(first.map((n, i) => (i && /^讀取/.test(phrase(flow, first[i - 1])) ? phrase(flow, n).replace(/^讀取/, '') : phrase(flow, n))))}`); first.forEach((n) => told.add(n.id)); }
  const chain = (n) => {
    if (!n || told.has(n.id)) return; told.add(n.id);
    if (n.type === 'logic.if') { const yes = kids(flow, n.id, 'true'), no = kids(flow, n.id, 'false'); text.push(`${phrase(flow, n)}，就${say(yes) || '繼續'}${no.length ? `；不然就${say(no)}` : ''}`); return; }
    const body = order(flow, n.id); text.push(body.length ? `${phrase(flow, n)}：${body.map((id) => phrase(flow, flow.nodes.find((x) => x.id === id))).join('、')}` : phrase(flow, n));
  };
  // 分支裡的步驟一路往下說完，才不會說到一半又跳回主線
  const say = (nodes) => { const out = []; const go = (n) => { if (!n || told.has(n.id)) return; told.add(n.id); out.push(phrase(flow, n)); if (n.type !== 'logic.if') kids(flow, n.id).forEach(go); }; nodes.forEach(go); return out.join('，再'); };
  for (const n of list) if (!n.parent) chain(n);
  return `${when}，${stitch(text)}。${MODE[flow.executionMode] || ''}`;
}
const join = (a) => (a.length < 3 ? a.join('和') : `${a.slice(0, -1).join('、')}和${a.at(-1)}`);
function stitch(text) {
  if (text.length === 1) return text[0]; const out = [text[0]];
  text.slice(1).forEach((t, i, all) => out.push(/^如果/.test(t) ? t : `${i === all.length - 1 && all.length > 1 ? '最後' : i % 2 || all.length === 1 ? '再' : '接著'}${t}`)); return out.join('，');
}
