// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { store } from '../../core/store.mjs';
import { play } from '../../core/sound.mjs';

const S = (title, description) => ({ type: 'string', title, ...(description && { description }) }), URL_IN = /https?:\/\/[^\s，。、）)」]+/;
/** 來源可以是網址，也可以是芝芝裡某個東西的名稱 */
async function sourceOf(text, ctx) {
  const { cleanUrl, hostOf } = await import('../clipper/url.mjs'), url = cleanUrl(text); if (url) return { url, title: hostOf(url) };
  const { findThing } = await import('../objects/pool.mjs'), o = findThing(text, null, ctx); if (!o) throw new Error(`找不到「${text}」，貼上網址或換個名稱`); return { id: o.id };
}
/** 沒說是哪一張：剛做好的那張，再來是上次抽到的 */
function ideaOf(name, ctx) {
  const all = store.all('idea', { archived: false }), q = String(name || '').trim(), last = (ctx?.last || []).map((id) => store.peek(id)).find((o) => o?.kind === 'idea' && !o.deletedAt);
  const o = q ? all.find((x) => x.id === q) || all.find((x) => x.content.includes(q)) : last || all.slice().sort((a, b) => String(b.drawnAt || b.createdAt).localeCompare(String(a.drawnAt || a.createdAt)))[0]; if (!o) throw new Error(q ? `瓶子裡沒有寫到「${q}」的紙條` : '瓶子裡還沒有紙條'); return o;
}
const KINDS = { photo: '照片', sound: '錄音', source: '來源' };

export const tools = [
  { name: 'draw_idea', title: '搖一個舊點子', icon: 'milk', perm: 'read', keywords: '靈感瓶 抽一個點子 隨機靈感', desc: '從靈感瓶隨機拿一張以前丟進去的點子，越久沒看到的越容易抽到。count 給 2 就是抽兩張放在一起想。',
    params: { type: 'object', properties: { count: { type: 'integer', minimum: 1, maximum: 3 } } }, match: (t) => (/(抽|搖|撈|倒|來).{0,3}(一|兩|二|個|張|些)?.{0,3}(點子|靈感)|靈感瓶.{0,4}(搖|抽)/.test(t) && !/(丟|放|記|加|存)/.test(t) ? { args: { count: /兩|二|2/.test(t) ? 2 : 1 }, score: 0.88 } : null), run: async (a) => (await import('./draw.mjs')).fromTool(a) },
  { name: 'drop_idea', title: '丟進靈感瓶', icon: 'lightbulb', perm: 'create', keywords: '靈感 點子 丟進瓶子', desc: '把一句點子丟進靈感瓶，以後會隨機再遇到。使用者說「丟進靈感瓶」或只是一個還沒用處的點子時用。source 可以記從哪裡想到的：網址，或芝芝裡某個東西的名稱。',
    params: { type: 'object', required: ['content'], properties: { content: S('點子'), source: S('來源', '網址，或芝芝裡某個東西的名稱') } }, brief: (a) => `丟進靈感瓶：${a.content.slice(0, 30)}`,
    match: (t) => { const m = /^(?:請|幫我)*(?:把)?(.*?)(?:丟|放|存|記)(?:進|到|在)靈感瓶(?:裡)?[：:，,\s]*(.*)$/s.exec(t.trim()), c = m && (m[2] || m[1]).trim(), url = c && URL_IN.exec(c)?.[0], rest = url ? c.replace(url, '').replace(/[，,。\s]*(?:來源|出處)?(?:是|：|:)?\s*$/, '').trim() : c; return c ? { args: { content: rest || c, ...(url && rest && { source: url }) }, score: 0.92 } : null; },
    run: async ({ content, source }, ctx) => { const { dropIdea } = await import('./extras.mjs'), o = dropIdea({ content, sources: source ? [await sourceOf(source, ctx)] : [] }); play('add'); return { message: source ? '丟進瓶子裡了，來源也記好了' : '丟進瓶子裡了', ids: [o.id], open: source ? '#/bottle/' + o.id : '#/bottle' }; } },
  { name: 'add_to_idea', title: '幫點子附上照片、錄音或來源', icon: 'paperclip', perm: 'create', keywords: '靈感瓶 紙條 附照片 附錄音 來源', desc: '在靈感瓶的一張紙條上附東西。kind：photo 照片、sound 錄音、source 來源。來源直接記下來（source 填網址或芝芝裡某個東西的名稱）；照片和錄音會打開那張紙條，由使用者自己挑或按下錄音。idea 不填就是剛才那一張。',
    params: { type: 'object', properties: { idea: S('哪一張', '紙條裡的幾個字，不填就是剛才那一張'), kind: { type: 'string', enum: Object.keys(KINDS), title: '附什麼' }, source: S('來源', '網址，或芝芝裡某個東西的名稱') } }, brief: (a) => `幫點子附上${KINDS[a.kind || (a.source ? 'source' : 'photo')]}`,
    match: (t) => {
      const s = t.trim(), src = /^(?:這個|這張|剛剛的?|剛才的?|上一個)?(?:點子|靈感|紙條)的?(?:來源|出處)(?:是|：|:)\s*(.+)$/.exec(s); if (src) return { args: { kind: 'source', source: src[1].trim() }, score: 0.9 };
      const m = /^(?:請|麻煩)?(?:幫我)?(?:幫|把|在|替|給)?(?:這個|這張|剛剛的?|剛才的?|上一個)?(?:點子|靈感|紙條)(?:裡面?|上面?)?(?:再)?(?:附上?|加上?|放上?|錄)(?:一?[張段些]|幾張)?(照片|圖片|錄音|聲音)$/.exec(s); return m ? { args: { kind: /照|圖/.test(m[1]) ? 'photo' : 'sound' }, score: 0.92 } : null;   // 整句從頭到尾都對得上才算，所以給到 0.92：「…照片」結尾的句子不會被當成要找照片
    },
    run: async ({ idea, source, kind = source ? 'source' : 'photo' }, ctx) => {
      const o = ideaOf(idea, ctx); if (kind !== 'source' || !source) return { message: { photo: '打開那張紙條了，按「照片」來挑', sound: '打開那張紙條了，按「錄一段」就開始錄', source: '打開那張紙條了，貼上網址或挑一個東西' }[kind], ids: [o.id], open: `#/bottle/${o.id}?add=${kind === 'source' ? 'link' : kind}` };
      const { attach } = await import('./extras.mjs'); attach(o.id, { sources: [await sourceOf(source, ctx)] }, '記下來源'); return { message: `「${o.content.split('\n')[0].slice(0, 24)}」的來源記好了`, ids: [o.id], open: '#/bottle/' + o.id };
    } }
];
