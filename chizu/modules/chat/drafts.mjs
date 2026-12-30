// 側欄、全頁與迷你視窗共用同一份輸入。只保存一般對話的文字，附件留在當前頁面。
// 這些資料不在 chat 物件裡，不參與模型內容、對話分支、全文索引和匯出。
import { signal } from '../../core/lib.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { store } from '../../core/store.mjs';
import { settings, mergeSetting } from '../../core/settings.mjs';
import { me } from '../../core/account.mjs';

const empty = () => ({ text: '', imgs: [], docs: [], refs: [] });
const bySession = new WeakMap(), records = new Map(), revision = signal(0);
const dirty = a => !!(a.text || a.imgs.length || a.docs.length || a.refs.length);
const key = () => 'draft_' + shortId(12);
const touched = () => { revision.value = revision.peek() + 1; };
export const readable = c => c?.kind === 'chat' && !c.deletedAt && !c.secret && !c.locked;
const legacyId = settings.peek('ai.chat');
let loaded = false, last = '', owner, seen, focused;

const versionOf = item => Number.isSafeInteger(item?.version) && item.version > 0 ? item.version : 0;
function make(id, info = {}) {
  const { text = '', persona = 'chizu', spaceId = null, at = nowISO() } = info;
  return { id, persona, spaceId, at, version: versionOf(info), data: signal({ ...empty(), text }) };
}

function restore() {
  if (loaded) return;
  loaded = true;
  owner = me.peek().id;
  const saved = seen = settings.peek('ai.draft');
  // 舊版只有一個輸入框。只把這段文字接回上次所在的對話，不複製給每段歷史。
  if (typeof saved === 'string' && saved) {
    const id = legacyId || key();
    records.set(id, make(id, { text: saved, persona: settings.peek('ai.persona'), spaceId: settings.peek('space') }));
    last = id;
  } else if (Array.isArray(saved?.items)) {
    for (const [id, item] of storedRows(saved)) if (item.text) records.set(id, make(id, item));
    last = saved.last;
  }
}

// 清空也要有版本。只留最近清除的編號和版本，讓延遲寫入的舊分頁不能把文字帶回來。
const CLEAR_LIMIT = 64;
function storedRows(data) {
  const rows = new Map();
  if (Array.isArray(data?.items)) {
    for (const item of data.items) {
      if (typeof item?.id !== 'string' || typeof item.text !== 'string' || !item.text) continue;
      rows.set(item.id, typeof item.at === 'string' ? item : { ...item, at: nowISO() });
    }
  }
  if (Array.isArray(data?.cleared)) {
    for (const item of data.cleared.slice(-CLEAR_LIMIT)) {
      if (typeof item?.id === 'string' && !rows.has(item.id)) rows.set(item.id, { id: item.id, version: versionOf(item) });
    }
  }
  return rows;
}

function packRows(rows) {
  const items = [], cleared = [];
  for (const row of rows.values()) {
    if (row.text) items.push(row);
    else cleared.push({ id: row.id, version: versionOf(row) });
  }
  return items.length || cleared.length ? { items, last, cleared: cleared.slice(-CLEAR_LIMIT) } : undefined;
}
function saveRows(rows) {
  seen = packRows(rows);
  settings.set('ai.draft', seen);
}

// 收到別頁更新或準備寫入前先合併清單。正在編輯的欄位不插入別頁輸入。
function syncTabs(saved, priorValue, pending) {
  if (!loaded || saved === seen || owner !== me.peek().id) return;
  if (pending && !Array.isArray(saved?.items)) return;
  const incoming = storedRows(saved), previous = storedRows(seen);
  const tracked = Array.isArray(saved?.cleared);
  // 舊版的清空沒有版本。只對這類資料比對儲存事件的前一份快照。
  const before = tracked ? null : storedRows(priorValue);
  let changed = false, merge = false;
  for (const id of new Set([...previous.keys(), ...incoming.keys()])) {
    const row = incoming.get(id), prior = previous.get(id);
    const d = records.get(id) || (focused?.id === id ? focused : null);
    // 不同草稿各自合併。清空蓋過同一版文字，再輸入時版本會前進。
    if (prior && row) {
      const diff = versionOf(prior) - versionOf(row);
      if (diff > 0 || (diff === 0 && !prior.text && row.text)) {
        incoming.set(id, prior); merge = true; continue;
      }
    } else if (prior && !row) {
      const missing = tracked || (before && (!before.has(id) || versionOf(prior) > versionOf(before.get(id))));
      if (missing && (prior.text || (tracked && saved.cleared.length < CLEAR_LIMIT))) {
        incoming.set(id, prior); merge = true; continue;
      }
    }
    if (prior?.text === row?.text) {
      if (d) d.version = Math.max(d.version, versionOf(row));
      continue;
    }
    if (id === last && d?.data.peek().text && row?.text) continue;
    changed = true;
    if (d) {
      const next = { ...d.data.peek(), text: row?.text || '' };
      if (!dirty(next)) records.delete(id);
      else records.set(id, d);
      if (row?.text) d.at = row.at;
      d.version = Math.max(d.version, versionOf(row));
      d.data.value = next;
    } else if (row?.text) records.set(id, make(id, row));
  }
  if (changed) touched();
  // 切換對話即使沒有改字也會更新 last。合併磁碟上的舊清單不能讓重新整理回到另一篇。
  if (pending && last !== saved?.last) merge = true;
  seen = merge ? packRows(incoming) : saved;
  return { value:seen, changed:merge };
}
mergeSetting('ai.draft', syncTabs);

// 每次只改指定的草稿。另一個分頁新增的紀錄不因這一頁的快照較舊而消失。
function persist(ids = []) {
  if (owner !== me.peek().id) return;
  const saved = settings.peek('ai.draft'), rows = storedRows(saved);
  if (typeof saved === 'string') ids = new Set([...ids, ...records.keys()]);
  for (const id of ids) {
    const d = records.get(id), text = d?.data.peek().text;
    if (text) {
      d.version = Math.max(d.version, versionOf(rows.get(id))) + 1;
      rows.set(id, { id, text, persona: d.persona, spaceId: d.spaceId, at: d.at, version: d.version });
    } else if (rows.has(id)) {
      const version = versionOf(rows.get(id));
      rows.delete(id);
      rows.set(id, { id, version });
    }
  }
  saveRows(rows);
}

// 「新對話」還沒有 chat 編號。第一則訊息送達後，後續輸入跟著它移到正式編號。
export function compose(s, pending) {
  let d = bySession.get(s);
  if (d) return d;
  if (s.temporary) d = make(key());
  else {
    restore();
    d = records.get(s.id || pending) || make(s.id || key(), { persona: s.persona.peek(), spaceId: s.spaceId });
    focused = d;
    if (last !== d.id) { last = d.id; if (records.size) persist(); }
  }
  bySession.set(s, d);
  return d;
}

export function keepDraft(s) {
  const d = bySession.get(s);
  if (!d || s.temporary || !s.id || d.id === s.id) return;
  const old = d.id;
  d.id = s.id;
  if (last === old) last = d.id;
  if (!records.delete(old)) return;
  records.set(d.id, d);
  touched(); persist([old, d.id]);
}

// 時間碼只跟著本次加入的圖片。移除、改成文字或改變順序時，重新編號或一起移除。
// 以物件身分連結，不靠附件名稱猜測。傳給模型的文件不含草稿裡的識別碼。
const timelines=new WeakMap();
export function timingDocument(images,clocks) {
  const times=new Map();
  images.forEach((row,i)=>{if(clocks[i])times.set(row.id,clocks[i]);});
  if(!times.size)return;
  const doc={name:'畫面時間',text:''};
  timelines.set(doc,times);
  return alignTimes(doc,images);
}
function alignTimes(doc,images){
  const times=timelines.get(doc);
  if(!times)return doc;
  const stamps=images.flatMap((p,i)=>times.has(p.id)?['['+(i+1)+'] '+times.get(p.id)]:[]);
  if(!stamps.length)return;
  const text=stamps.join('\n');
  if(text===doc.text)return doc;
  const next={name:doc.name,text};
  timelines.set(next,times);
  return next;
}

export function changeDraft(s, patch) {
  const d = compose(s);
  const was = d.data.peek(), next = { ...was, ...patch };
  if(next.imgs!==was.imgs&&next.docs.some(x=>timelines.has(x)))
    next.docs=next.docs.map(x=>alignTimes(x,next.imgs)).filter(Boolean);
  if (!s.temporary) {
    if (owner !== me.peek().id || (s.id && !readable(store.peek(s.id)))) return;
    keepDraft(s);
    d.at = nowISO();
    d.persona = s.persona.peek();
    if (dirty(next)) records.set(d.id, d);
    else records.delete(d.id);
    focused = d;
    last = d.id;
    if (dirty(was) !== dirty(next)) touched();
  }
  d.data.value = next;
  if (!s.temporary && next.text !== was.text) persist([d.id]);
}

export const clearDraft = s => changeDraft(s, empty());
export function discardDraft(id) {
  const d = records.get(id);
  if (!d) return;
  records.delete(id);
  d.data.value = empty();
  touched(); persist([id]);
}
export function pendingDraft(id) {
  restore();
  const d = records.get(id || last);
  return d?.id.startsWith('draft_') ? d : null;
}
export function draftList() {
  restore();
  revision.value;
  return [...records.values()].filter(d => d.id.startsWith('draft_') || readable(store.peek(d.id)));
}

// 放進垃圾桶還可以放回。永久刪除後，一併捨棄該段對話的未送出內容。
store.on(e => {
  if (e.type !== 'destroy' || !e.ids?.length) return;
  restore();
  if (owner !== me.peek().id) return;
  let removed = false;
  for (const id of e.ids) {
    const d = records.get(id);
    if (!d) continue;
    records.delete(id);
    d.data.value = empty();
    removed = true;
  }
  if (removed) { touched(); persist(e.ids); }
});
