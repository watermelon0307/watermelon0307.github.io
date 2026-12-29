// Genesis 的資料列與資料表繼承所屬應用的工具權限。這個開關不會增加使用者已在 AI 中心關閉的權限。
import { store } from './store.mjs';

export const modes=['manual','read','write'];
export const appMode=o=>modes.includes(o?.toolMode)?o.toolMode:'manual';
function parent(o){
  if(o?.kind==='capp')return o;
  const c=o?.kind==='record'?store.peek(o.collectionId):o;
  if(c?.kind!=='collection'||!c.appId)return null;
  const app=store.peek(c.appId);
  if(app?.kind==='capp')return app;
  return null;
}
export function appAllows(o,write=false){
  if(!o||o.deletedAt||o.locked||o.secret)return false;
  if(o.kind==='card'){
    const deck=store.peek(o.deckId);
    if(deck?.kind!=='deck'||deck.deletedAt||deck.archived||deck.locked||deck.secret)return false;
  }
  if(o.kind==='record'){
    const c=store.peek(o.collectionId);
    if(!c||c.deletedAt||c.locked||c.secret)return false;
  }
  const app=parent(o);
  if(!app){
    const c=o.kind==='record'?store.peek(o.collectionId):o;
    return !(c.kind==='collection'&&c.appId);
  }
  return !app.deletedAt&&!app.secret&&!app.locked&&(write?appMode(app)==='write':appMode(app)!=='manual');
}
// 循環日程可能用單次覆寫展開。原始項目、圖層和父待辦同樣受權限限制。
export function planParentsAllow(item, can = appAllows) {
  if (item.kind === 'event') {
    const base = item.id && store.get(item.id);
    if (base && base !== item && !can(base)) return false;
    if ((!item.calendarId || item.calendarId === 'main') && (!base?.calendarId || base.calendarId === 'main')) return true;
    for (const id of new Set([item.calendarId,base?.calendarId])) {
      if (!id || id === 'main') continue;
      const layer = store.get(id);
      if (layer && (layer.hidden || !can(layer))) return false;
    }
  }
  if (item.kind === 'task' && (item.parentId || item.projectId)) {
    const seen = new Set();
    for (let t = item; t; t = t.parentId && store.get(t.parentId)) {
      if (seen.has(t.id) || t !== item && !can(t)) return false;
      seen.add(t.id);
      const project = t.projectId && store.get(t.projectId);
      if (project && !can(project)) return false;
    }
  }
  return true;
}

export function toolAllows(o,ctx,write=false){
  if(!o||o.deletedAt)return false;
  if(!ctx?.source||ctx.source==='user')return true;
  return !o.secret&&appAllows(o,write);
}
