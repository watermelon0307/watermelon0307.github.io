import { signal } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { nowISO, today } from '../core/time.mjs';
import { shortId } from '../core/id.mjs';
import { readState, areaOf, ok } from '../core/privacy.mjs';

export const types = ['一般','偏好','專案','事件','關係'];
export const memories = () => settings.get('ai.memory', []);
export const expired = m => !!m.until && m.until < today();
export const usable = m => !!m && !m.off && !m.private && !expired(m);
export const contextual = m => usable(m) && !m.noPrompt;
export const searchable = m => usable(m) && !m.noSearch;
export const shareable = m => usable(m) && !m.noShare;
export const changed = '記憶已變更，請重新開啟。';
const version = () => ({rev:shortId(16),at:nowISO()});
const same = (a,b) => !!a && !!b && a.id===b.id && a.rev===b.rev && a.at===b.at;
export const current = (item,list=memories()) => same(item,list.find(x=>x.id===item?.id));
// 只記下本次服務確實用過的編號、版本及用途，不複製曾讀到的文字。
// 每次檢查都重新判斷日期，跨午夜後也不補送過期的內容。
export function memoryReads() {
  const seen = new Map(), version = signal(0);
  function include(items, allowed) {
    if (!items?.length) return;
    for (const {id,rev,at} of items) {
      const ref = seen.get(id) || {id,rev,at,checks:new Set()};
      ref.checks.add(allowed);
      seen.set(id,ref);
    }
    version.value = version.peek() + 1;
  }
  return {
    prompt:items=>include(items,contextual),
    search:items=>include(items,searchable),
    valid() {
      version.value;
      if (!seen.size) return true;
      const records = new Map(memories().map(m=>[m.id,m]));
      for (const ref of seen.values()) {
        const item = records.get(ref.id);
        if (!same(ref,item)) return false;
        for (const check of ref.checks) if (!check(item)) return false;
      }
      return true;
    }
  };
}

export function verify(list,allow=()=>true) {
  const all = new Map(memories().map(m=>[m.id,m]));
  for (const m of list) {
    const now=all.get(m.id);
    if (!same(m,now) || !allow(now)) throw new Error(changed);
  }
}
const norm = t => String(t || '').normalize('NFKC').trim().toLowerCase();
const cues = [['喜歡','愛好','偏好','喜愛','最愛'],['工作','專案','項目','開發'],['生日','出生日期','誕生'],['語言','語系','用語'],['朋友','好友','夥伴'],['討厭','不喜歡','不愛']];
export function score(m, query) {
  const text = norm([m.text, m.type, m.folder, ...(m.tags || [])].join(' '));
  let value = 0;
  for (const word of norm(query).split(/\s+/).filter(Boolean)) {
    if (text.includes(word)) value += 10;
    else {
      for (const group of cues) if (group.some(x => word.includes(x)) && group.some(x => text.includes(x))) value++;
      for (let i=1;i<word.length;i++) if (text.includes(word.slice(i-1,i+1))) value += 1/word.length;
    }
  }
  return value;
}
export function relevant(query, all = memories()) {
  return all.map(m => ({ m, s:score(m,query) })).filter(x => !query.trim() || x.s)
    .sort((a,b) => b.s-a.s || String(b.m.at).localeCompare(String(a.m.at))).map(x => x.m);
}
export function forPrompt(query = '', grants) {
  const area = areaOf('mind');
  if (!ok(readState(area),area,grants)) return [];
  const list = memories().filter(contextual);
  return [...new Set([...relevant(query,list), ...list.slice().reverse()])].slice(0,24);
}
function subject(m) {
  if (m.key?.trim()) return norm(m.key);
  const t = norm(m.text);
  return t.match(/^(.{1,30}?)(?:[:=]|是|改為|改成)/)?.[1] || t.match(/^(?:我)?(?:不)?(?:喜歡|愛|討厭)(.+)$/)?.[1] || '';
}
export function conflicts(m, list = memories()) {
  const key = subject(m);
  if (!key || m.off || expired(m)) return [];
  // 不讓其他專案或私密記憶的舊值出現在一般記憶的確認視窗。
  return list.filter(x => x.id!==m.id && !!x.private===!!m.private && (x.project||'')===(m.project||'')
    && !expired(x) && !x.off && subject(x)===key && norm(x.text)!==norm(m.text));
}
const write = list => {
  if (JSON.stringify(list).length > 900000) throw new Error('記憶太多，請先匯出整理。');
  settings.set('ai.memory',list);
};
export function prepare(input) {
  const text = String(input.text || '').trim();
  if (!text || text.length > 1500) throw new Error('請填寫 1 到 1500 字的記憶。');
  const until = String(input.until || '');
  if (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || !Number.isFinite(Date.parse(until)) || new Date(until).toISOString().slice(0,10) !== until)) throw new Error('請確認到期日。');
  return { text, type: types.includes(input.type) ? input.type : '一般', key: String(input.key || '').trim().slice(0,80),
    folder: String(input.folder || '').trim().slice(0,80), tags: [...new Set([].concat(input.tags || []).flatMap(x => String(x).split(/[,，、]/)).map(x => x.trim()).filter(Boolean))].slice(0,30),
    until, private: !!input.private, off: !!input.off, noPrompt:!!input.noPrompt,
    noSearch:!!input.noSearch, noShare:!!input.noShare, at: nowISO() };
}
export function putMemory(input, replace = []) {
  const m = prepare(input), all = memories(), old = input.id && all.find(x => x.id === input.id);
  if (input.id && !same(old,input)) throw new Error(changed);
  const item = { ...m, rev:shortId(16), id: old?.id || shortId(12), source: input.source || null, project: input.project || '' };
  const rest = all.filter(x => x.id !== item.id);
  if (rest.some(x => norm(x.text) === norm(item.text) && (x.project||'') === item.project && !!x.private === item.private)) throw new Error('這條記憶已經存在。');
  const allowed = new Set(conflicts(item,rest).map(x=>x.id));
  if (replace.some(id=>!allowed.has(id))) throw new Error(changed);
  write([...rest.map(x => replace.includes(x.id) ? { ...x, off:true, ...version() } : x),item]);
  return item;
}
// 核對開啟確認視窗時的候選項，也檢查期間新加入的衝突，避免停用未展示的內容。
export function saveChecked(input,previous,allow=()=>true) {
  verify(previous,allow);
  const now=conflicts(input).filter(allow);
  if (now.length!==previous.length || now.some(m=>!current(m,previous))) throw new Error(changed);
  const ids=previous.map(m=>m.id), before=input.id&&memories().find(m=>m.id===input.id);
  const item=putMemory(input,ids);
  const touched=memories().filter(m=>m.id===item.id||ids.includes(m.id));
  return {item, undo() {
    verify(touched);
    const restore = new Map(previous.map(m=>[m.id,m]));
    if(before)restore.set(before.id,before);
    const all=memories().filter(m=>m.id!==item.id||before);
    write(all.map(m=>restore.has(m.id)?{...restore.get(m.id),...version()}:m));
  }};
}
export function forget(m) {
  verify([m]);
  write(memories().filter(x => x.id !== m.id));
  return () => {
    const all=memories();
    if (all.some(x=>x.id===m.id)) throw new Error(changed);
    const conflict=conflicts(m,all).length>0;
    write([...all,{...m,...version(),off:!!m.off||conflict}]);
    return !conflict;
  };
}
export function encode(list, md) {
  const items = list.filter(m => !m.private&&!m.noShare).map(({text,type,key,tags,folder,until,off,noPrompt,noSearch}) =>
    ({text,type,key,tags,folder,until,off,noPrompt,noSearch}));
  if (!md) return JSON.stringify({ version:1, memories:items },null,2);
  return '# 芝芝的起司罐\n\n' + items.map(m => '- ' + m.text.replaceAll('\n','  \n  ') + '\n  <!--chizu:' + encodeURIComponent(JSON.stringify(m)).replaceAll('-','%2D') + '-->').join('\n\n');
}
export function decode(text, md) {
  let items;
  if (md) {
    items = [...text.matchAll(/<!--chizu:([^>]+?)-->/g)].map(x => JSON.parse(decodeURIComponent(x[1])));
    if (!items.length) items = text.split(/\r?\n/).filter(s => /^[-*] /.test(s)).map(s => ({ text:s.slice(2) }));
  } else items = JSON.parse(text).memories;
  if (!Array.isArray(items) || !items.length || items.length > 500) throw new Error('請選擇含 1 到 500 條記憶的檔案。');
  return items.map(x => prepare({ ...x, off:true }));
}
export function importMemories(items) {
  const all = memories(), seen = new Set(all.map(x => norm(x.text))), fresh = [];
  for (const x of items) if (!seen.has(norm(x.text))) {
    fresh.push({ ...prepare(x), ...version(), id:shortId(12), off:true }); seen.add(norm(x.text));
  }
  write([...all,...fresh]);
  return fresh.length;
}
export function network(list) {
  const nodes = [], edges = [], hubs = new Map();
  for (const m of list) {
    nodes.push({ id:m.id, title:m.text.slice(0,48), group:m.type || '一般', tags:m.tags });
    for (const label of [m.type || '一般', m.folder, ...m.tags || []].filter(Boolean)) {
      if (!hubs.has(label)) hubs.set(label, { id:'hub:'+hubs.size, title:label, weight:3 });
      edges.push({ from:hubs.get(label).id, to:m.id, rel:label });
    }
    if (m.project) edges.push({from:'project:'+m.project,to:m.id,rel:'專案'});
  }
  return { nodes:[...nodes,...hubs.values()], edges };
}
