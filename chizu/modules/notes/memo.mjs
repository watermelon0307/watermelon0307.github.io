// 在芝芝處理文字與待辦，含附件或版面的備忘交給原編輯器。
// 餘溫內沿用 warmth.notes（信件與朋友圈也讀它），不另存副本。
// 單獨使用芝芝則在目前身分的筆記加上 quickMemo 標記，不直接碰餘溫的儲存空間。
// 一定要經過上一層頁面讀寫：每個身分的鍵名由那邊的 yw-idn.js 換，直接用這個框自己的 localStorage 會讀到別的身分。
import { signal } from '../../core/lib.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { mdToBlocks } from '../../fmt/md.mjs';
import { makeNote, nameOf } from './data.mjs';

const KEY = 'warmth.notes', OPEN = 'warmth.notes.open', EMPTY = { v: 2, folders: [], tags: [], notes: [], tpls: [], sort: {}, view: 'grid', pass: '', budget: 6000 };
/** 只有嵌在餘溫裡，才能讀寫該身分的餘溫備忘錄 */
export function host() { try { return parent !== window && parent.WOS?.chizu ? parent : null; } catch { return null; } }

// 讀不懂的格式（還沒轉的舊版、壞掉的資料）回 null：這時候只能看不能寫，免得蓋掉
function readBook() {
  const w = host();
  if (!w || w.WOS.chizu.memoDraft?.current?.() === false) return null;
  const raw = w.localStorage.getItem(KEY); if (raw == null) return structuredClone(EMPTY);
  try { const db = JSON.parse(raw); return db?.v === 2 && Array.isArray(db.notes) && db.notes.every((n) => n?.id && Array.isArray(n.blocks)) ? db : null; } catch { return null; }
}
const table = (rows) => { const l = rows.filter((r) => Array.isArray(r) && r.length); if (!l.length) return ''; const line = (r) => `| ${r.map((c) => String(c ?? '').replace(/\|/g, '／').replace(/\n/g, ' ')).join(' | ')} |`; return [line(l[0]), `| ${l[0].map(() => '---').join(' | ')} |`, ...l.slice(1).map(line)].join('\n'); };
const MARK = { h1: '# ', h2: '## ', h3: '### ', bul: '- ', num: '1. ', quote: '> ', toggle: '- ' };
/** 一則備忘 → Markdown。照片、錄音、手繪在備忘錄自己的檔案庫，帶不過來，數量記在 left */
export function memoMd(n) {
  let left = 0;
  const out = n.blocks.map((b) => {
    const v = String(b.v || '').trim();
    if (b.t === 'todo') return v && `- [${b.d ? 'x' : ' '}] ${v}`;
    if (b.t === 'div') return '---';
    if (b.t === 'table') return table(b.rows || []);
    if (b.t === 'ledger') return b.items?.length ? table([['項目', '金額'], ...b.items.map((i) => [i.n, i.a ?? i.v ?? ''])]) : '';
    if (['img', 'video', 'voice', 'file', 'draw'].includes(b.t)) { left++; return v; }
    return v && (MARK[b.t] || '') + (b.t === 'quote' ? v.replace(/\n/g, '\n> ') : v);
  }).filter(Boolean);
  return { md: out.join('\n\n').replace(/^((?:- |1\. ).*)\n\n(?=- |1\. )/gm, '$1\n'), left };
}
const plain = (n) => n.blocks.map((b) => (b.t === 'table' ? (b.rows || []).flat().join(' ') : b.t === 'ledger' ? (b.items || []).map((i) => i.n).join('、') : b.v || '')).map((t) => String(t).trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');

/** null＝讀不懂；lock＝有幾則上鎖的（內容不讀進來） */
export const memos = signal({ list: [], lock: 0, bad: false });
export function readMemos() {
  if (!host()) return;
  const db = readBook(); if (!db) { memos.value = { list: [], lock: 0, bad: true }; return; }
  const live = db.notes.filter((n) => !n.del && !n.arch && typeof n.sample !== 'string'), open = live.filter((n) => !n.lock && !n.private && !n.hidden);
  memos.value = { bad: false, lock: live.length - open.length, list: open.map((n) => { const text = plain(n), title = String(n.title || '').trim(), todo = n.blocks.filter((b) => b.t === 'todo' && String(b.v || '').trim()); return { id: n.id, title: title || text.slice(0, 28) || '空白的備忘', text: title ? text : text.slice(28), all: `${title} ${text}`.toLowerCase(), pin: !!n.pin, at: +n.at || 0, remind: +n.remind || 0, done: todo.filter((b) => b.d).length, todo: todo.length }; }).sort((a, b) => b.pin - a.pin || b.at - a.at) };
}
if (host()) { readMemos(); addEventListener('storage', (e) => { if (!e.key || e.key.endsWith(KEY)) readMemos(); }); addEventListener('focus', readMemos); }

function write(fn) {
  if (host()?.WOS.chizu.memoDraft?.current?.() === false) throw new Error('帳號或身分已切換，請重新開啟芝芝');
  const db = readBook(); if (!db) throw new Error('備忘錄的資料要先整理，請打開備忘錄一次');
  const r = fn(db);
  try { host().localStorage.setItem(KEY, JSON.stringify(db)); } catch { throw new Error('空間不夠，沒有存進備忘錄'); }
  readMemos(); return r;
}
/** 記一則：第一行是標題，其他是內文 */
export function addMemo(text, title = '') {
  const raw=String(text||'').trim(),first=raw.split(/\r?\n/,1)[0],given=String(title||'').trim();
  const head=given||Array.from(first).slice(0,60).join('');
  const body=given||head!==first?raw:raw.slice(first.length).trim();
  if(!head&&!body)throw new Error('還沒寫內容');
  if(!host()){
    const blocks=body?body.split(/\r?\n/).map(content=>newBlock('paragraph',{content})):undefined;
    return makeNote({title:head,blocks,quickMemo:true}).id;
  }
  return write((db) => {
    const now = Date.now(), uid = crypto.randomUUID(), order = db.notes.reduce((m, n) => Math.min(m, +n.order || 0), 1) - 1;
    db.notes.unshift({ id: 'n' + uid, title: head, folder: '', smart: '', pin: false, arch: false, lock: false, del: 0, tags: [], at: now, made: now, order, paper: 'cream', remind: 0, blocks: [{ id: 'b' + uid, t: 'p', v: body }], decos: [], share: {}, cmts: [], sugs: [] });
    return 'n' + uid;
  });
}
const visible=n=>n && !n.lock&&!n.hidden&&!n.private&&!n.arch&&typeof n.sample!=='string';
const readable=(db,id)=>db?.notes.find(n=>n.id===id&&!n.del&&visible(n));
const shortNote=n=>n.blocks.length>0&&n.blocks.length<=50&&n.blocks.every(b=>['p','todo'].includes(b.t)&&typeof b.v==='string'&&!b.runs&&!b.marks&&!b.rich)&&
  !n.decos?.length&&!n.share?.on&&!n.owner&&!n.readonly&&!n.shared;
export function memoDraft(id){
  const n=readable(readBook(),id);
  if(!n)throw new Error('找不到這則備忘，或備忘已上鎖');
  if(!shortNote(n))return null;
  return {id,title:n.title||'',blocks:n.blocks.map(({id,t,v,d})=>({id,t,v,d:!!d})),pin:!!n.pin,original:JSON.stringify(n)};
}
export const updateMemo=draft=>write(db=>{
  const n=readable(db,draft.id);
  if(!n||!shortNote(n)||draft.original!==JSON.stringify(n))throw new Error('備忘已在別處變更，請重新打開核對。');
  if(!draft.title.trim()&&!draft.blocks.some(b=>b.v.trim()))throw new Error('請留一行文字或標題');
  n.title=draft.title.trim();
  n.pin=!!draft.pin;
  n.at=Date.now();
  n.blocks.forEach((b,i)=>{
    if(b.id!==draft.blocks[i]?.id||b.t!==draft.blocks[i]?.t)throw new Error('段落已變更，請重新打開。');
    b.v=draft.blocks[i].v;
    if(b.t==='todo')b.d=!!draft.blocks[i].d;
  });
});
/** 移到備忘錄自己的垃圾桶；on＝false 拿回來 */
export const binMemo = (id, on = true) => write((db) => {
  const n = db.notes.find(x=>x.id===id&&visible(x));
  if(!n||!!n.del===on)throw new Error('這則備忘目前無法移動。');
  n.at = Date.now();n.del = on ? n.at : 0;
});
export function openMemo(id) { const w = host(); if (!w || w.WOS.chizu.memoDraft?.current?.() === false) return; if (id) w.sessionStorage.setItem(OPEN, JSON.stringify({ id, at: Date.now() })); w.WOS.go('Notes.dc.html'); }
/** 存一份到芝芝的筆記，原本那則不動 */
export function copyMemo(id) {
  const n = readable(readBook(),id); if (!n) throw new Error('找不到這則備忘');
  const { md, left } = memoMd(n), o = makeNote({ title: String(n.title || '').trim(), blocks: mdToBlocks(md, { keepTitle: true }).blocks }, { label: '從備忘錄存成筆記' });
  return { o, left, name: nameOf(o) };
}

const S = (title) => ({ type: 'string', title });
export const memoTools = [
  { name: 'list_memos', title: '找備忘', icon: 'notepad', perm: 'read', keywords: '備忘錄 有哪些備忘 查備忘', desc: '列出餘溫備忘錄裡的備忘（和芝芝的筆記分開）。上鎖的不會列出來。', params: { type: 'object', properties: { query: S('關鍵字'), limit: { type: 'integer', title: '最多幾則', default: 20 } } },
    match(text) { const m = /^(?:找|搜尋|查|看)(?:一下)?\s*(.*?)的?備忘錄?[？?。]?$/.exec(text.trim()); return m ? { args: m[1] ? { query: m[1].replace(/^(關於|有關)/, '').trim() } : {}, score: 0.93 } : null; },
    async run({ query, limit = 20 }) { readMemos(); const { list, lock } = memos.peek(), q = String(query || '').trim().toLowerCase(), hit = list.filter((n) => !q || n.all.includes(q)), cut = hit.slice(0, limit); return { message: cut.length ? `找到 ${hit.length} 則備忘：\n${cut.map((n) => `- ${n.title}${n.text ? `：${n.text.slice(0, 60)}` : ''}`).join('\n')}` : `沒有找到備忘${lock ? `（另有 ${lock} 則上鎖）` : ''}`, open: '#/notes?view=memo', data: cut.map((n) => ({ id: n.id, 標題: n.title, 內容: n.text.slice(0, 600) })) }; } },
  { name: 'add_memo', title: '記進備忘錄', icon: 'notepad', perm: 'create', keywords: '備忘 記一則 備忘錄寫下', desc: '在餘溫的備忘錄新增一則。只有使用者說「備忘」時用；一般的記錄用 create_note。', params: { type: 'object', properties: { text: S('內容'), title: S('標題') }, required: ['text'] },
    preview: (a) => ({ text: '記進備忘錄', items: [{ title: a.title || a.text.split('\n')[0], sub: a.title ? a.text.slice(0, 80) : undefined, icon: 'notepad' }] }),
    match(text) { const m = /^(?:請|幫我)?(?:備忘錄(?=\s*[：:])|記進備忘錄|(?:在|到)?備忘錄(?:裡)?(?:寫下|記下|記|寫|新增)|備忘)\s*[：:，,]?\s*([\s\S]+)$/.exec(text.trim()); return m ? { args: { text: m[1] }, score: 0.95 } : null; },
    async run({ text, title }) { addMemo(text, title); return { message: '記進備忘錄了', open: '#/notes?view=memo' }; } }
];
