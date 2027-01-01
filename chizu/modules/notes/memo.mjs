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
function readBook(observed) {
  const w = host();
  if (!w || w.WOS.chizu.memoDraft?.current?.() === false) return null;
  try {
    const raw = w.localStorage.getItem(KEY);
    if (raw == null) return structuredClone(EMPTY);
    const db = JSON.parse(raw);
    const ids = new Set();
    if (db?.v !== 2 || !Array.isArray(db.notes)) return null;
    for (const note of db.notes) {
      if (!note?.id || !['number','string'].includes(typeof note.id) ||
          ids.has(String(note.id)) || !Array.isArray(note.blocks)) return null;
      ids.add(String(note.id));
      // 只檢查可見段落。其他格式交給原編輯器，損壞時保留原檔。
      if (!note.del && visible(note) && !note.blocks.every(block =>
        block && typeof block === 'object' && !Array.isArray(block) &&
        (block.t !== 'table' || block.rows == null || Array.isArray(block.rows)) &&
        (block.t !== 'ledger' || block.items == null ||
          (Array.isArray(block.items) && block.items.every(item => item && typeof item === 'object')))))
        return null;
    }
    observed?.(raw);
    return db;
  } catch { return null; }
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

// 注意私密屬性要先判斷，才能碰段落。只保存畫面用得到的公開摘要。
const empty = () => ({ list: [], lock: 0, bad: false });
export const memos = signal(empty());
function snapshot(db) {
  if (!db) return { ...empty(), bad: true };
  let lock = 0;
  const list = [];
  try {
    for (const n of db.notes) {
      if (n.del || n.arch || typeof n.sample === 'string') continue;
      if (n.lock || n.private || n.hidden) { lock++; continue; }
      const text = plain(n), title = String(n.title || '').trim();
      const todo = n.blocks.filter(b => b.t === 'todo' && String(b.v || '').trim());
      list.push({
        id:n.id, title:title || text.slice(0,28) || '空白的備忘', text:title ? text : text.slice(28),
        all:(title + ' ' + text).toLowerCase(), pin:!!n.pin, at:Math.abs(+n.at) <= 8640000000000000 ? +n.at : 0, remind:+n.remind || 0,
        done:todo.filter(b => b.d).length, todo:todo.length
      });
    }
  } catch { return { ...empty(), bad: true }; }
  list.sort((a,b) => b.pin - a.pin || b.at - a.at);
  return { list, lock, bad:false };
}

// 模組註冊時不讀取餘溫的備忘。分割畫面和記憶挑選器共用一次讀取。
// 透過上一層寫入，這一層會收到 storage；重新聚焦輸入框無須重讀整本。
let readers = 0, stop, reflectWrite;
export function watchMemos() {
  const w = host();
  if (!w) return;
  if (++readers === 1) {
    const layer = window.frameElement?.parentElement;
    let changed = true, active = true;
    // 上層寫入後，storage 可能比重新開啟的讀取更晚抵達。比對當前身分的原文，
    // 不相信事件內的舊值。只在前景短暫保留同一個字串，絕不寫入訊號或其他儲存區。
    let recent, timer, until = 0;
    const current = () => w.WOS.chizu.memoDraft?.current?.() !== false;
    const forget = () => {
      clearTimeout(timer);
      recent = undefined;
      until = 0;
    };
    const remember = raw => {
      forget();
      if (!raw || raw.length > 2 * 1024 * 1024 || !active || layer?.hidden || !current()) return;
      recent = raw;
      until = performance.now() + 1500;
      timer = setTimeout(forget, 1500);
    };
    const update = () => {
      if (!current()) {
        forget();
        memos.value = empty();
        changed = true;
      } else if (!active || layer?.hidden) {
        forget();
      } else if (changed) {
        changed = false;
        memos.value = snapshot(readBook(remember));
      }
    };
    const invalidate = () => {
      forget();
      changed = true;
      // 背景收到權限或資料異動，先放下舊摘要，重新顯示時只讀一次。
      if (!active || layer?.hidden) {
        if (memos.peek().list.length || memos.peek().lock) memos.value = empty();
      } else update();
    };
    const retry = () => { if (memos.peek().bad) invalidate(); };
    reflectWrite = (db, raw) => {
      if (!active || layer?.hidden || !current()) return invalidate();
      remember(raw);
      changed = false;
      memos.value = snapshot(db);
    };
    const storage = e => {
      if (!e.key || e.key === 'yowen_session') return invalidate();
      if (!e.key.endsWith(KEY)) return;
      if (!changed && active && !layer?.hidden && current() && recent !== undefined &&
          performance.now() < until && !memos.peek().bad) {
        try { if (w.localStorage.getItem(KEY) === recent) return; } catch {}
      }
      invalidate();
    };
    const resume = e => { if (e.persisted) invalidate(); };
    const observer = layer && new MutationObserver(update);
    observer?.observe(layer, {attributes:true, attributeFilter:['hidden']});
    addEventListener('storage', storage);
    addEventListener('pageshow', resume);
    addEventListener('focus', retry);
    const visible = w.WOS.onVisibility?.(on => { active = on; update(); });
    const leave = w.WOS.onOwnerChange?.(update);
    update();
    let closed = false;
    const dispose = () => {
      if (closed) return;
      closed = true;
      forget();
      reflectWrite = undefined;
      observer?.disconnect();
      visible?.();
      leave?.();
      removeEventListener('storage', storage);
      removeEventListener('pageshow', resume);
      removeEventListener('focus', retry);
      removeEventListener('pagehide', hide);
      memos.value = empty();
    };
    const hide = e => { forget(); if (!e.persisted) dispose(); };
    addEventListener('pagehide', hide);
    stop = dispose;
  }
  return () => { if (!--readers) { stop(); stop = null; } };
}

function write(fn) {
  if (host()?.WOS.chizu.memoDraft?.current?.() === false) throw new Error('帳號或身分已切換，請重新開啟芝芝');
  const db = readBook(); if (!db) throw new Error('備忘錄的資料要先整理，請打開備忘錄一次');
  const r = fn(db);
  let raw;
  try { raw = JSON.stringify(db); host().localStorage.setItem(KEY, raw); } catch { throw new Error('空間不夠，沒有存進備忘錄'); }
  reflectWrite?.(db, raw);
  return r;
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
function visible(n) { return n && !n.lock && !n.hidden && !n.private && !n.arch && typeof n.sample !== 'string'; }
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
    async run({ query, limit = 20 }) { const { list, lock } = snapshot(readBook()), q = String(query || '').trim().toLowerCase(), hit = list.filter((n) => !q || n.all.includes(q)), cut = hit.slice(0, limit); return { message: cut.length ? `找到 ${hit.length} 則備忘：\n${cut.map((n) => `- ${n.title}${n.text ? `：${n.text.slice(0, 60)}` : ''}`).join('\n')}` : `沒有找到備忘${lock ? `（另有 ${lock} 則上鎖）` : ''}`, open: '#/notes?view=memo', data: cut.map((n) => ({ id: n.id, 標題: n.title, 內容: n.text.slice(0, 600) })) }; } },
  { name: 'add_memo', title: '記進備忘錄', icon: 'notepad', perm: 'create', keywords: '備忘 記一則 備忘錄寫下', desc: '在餘溫的備忘錄新增一則。只有使用者說「備忘」時用；一般的記錄用 create_note。', params: { type: 'object', properties: { text: S('內容'), title: S('標題') }, required: ['text'] },
    preview: (a) => ({ text: '記進備忘錄', items: [{ title: a.title || a.text.split('\n')[0], sub: a.title ? a.text.slice(0, 80) : undefined, icon: 'notepad' }] }),
    match(text) { const m = /^(?:請|幫我)?(?:備忘錄(?=\s*[：:])|記進備忘錄|(?:在|到)?備忘錄(?:裡)?(?:寫下|記下|記|寫|新增)|備忘)\s*[：:，,]?\s*([\s\S]+)$/.exec(text.trim()); return m ? { args: { text: m[1] }, score: 0.95 } : null; },
    async run({ text, title }) { addMemo(text, title); return { message: '記進備忘錄了', open: '#/notes?view=memo' }; } }
];
