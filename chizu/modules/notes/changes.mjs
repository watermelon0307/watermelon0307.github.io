// 對話核對期間可以切去別的分頁修改筆記。畫面核對過哪幾篇、哪個版本，
// 這次操作就只接受那些物件，不能重找同名筆記或略過其中一篇。
import { folderTarget } from './data.mjs';
import { store } from '../../core/store.mjs';
import { areaOf, readPolicy } from '../../core/privacy.mjs';
import { allowRead, canLeave, canShareWithAI, isOn, permFor } from '../../core/registry.mjs';

export function readable(o, ctx) {
  if (!o || o.deletedAt || o.secret) return false;
  if (!ctx?.source || ctx.source === 'user') return true;
  return ctx.source === 'ai' && !ctx.local ? canShareWithAI(o, ctx.grants) : canLeave(o);
}

// 只有改動既有內容時才需另外檢查可讀範圍。一般新增不讀取既有筆記。
export async function writable(ctx = {}) {
  const ai = ctx.source === 'ai';
  let within = () => true;
  if (ai && !(await allowRead([areaOf('know')], ctx))) throw Error('沒有開放讀取筆記');
  if (ai && ctx.personaId) {
    const { inScope, personaRaw } = await import('../../ai/personas.mjs');
    const persona = personaRaw(ctx.personaId);
    if (!persona) throw Error('助手已變動，請重新確認');
    within = o => inScope(persona, o);
  }
  const policy = ai && readPolicy.peek();
  return o => !ctx.signal?.aborted && readable(o, ctx) && !o.locked && within(o)
    && (!ai || policy === readPolicy.peek() && (!ctx.session?.persona || ctx.session.persona.peek() === ctx.personaId));
}

const guarded = new Set(['append_note','edit_note','tidy_note','update_note','delete_note','merge_notes','file_note']);
const selector = a => JSON.stringify([a.id, a.ids, a.query, a.loose, a.folder]);
export function protectChanges(tool, pick) {
  if (!guarded.has(tool.name)) return tool;
  const prepareReview = async (a, ctx = {}) => {
    const allow = await writable(ctx);
    const selected = selector(a);
    const destination = tool.name === 'update_note' && a.folder ? folderTarget(a.folder, allow) : null;
    const sameFolder = () => {
      if (!destination) return true;
      // 連原先尚未建立的尾段都要重查。其他分頁即使只建立同名路徑，也不能悄悄改成搬入現有資料夾。
      const { path } = folderTarget(a.folder, allow);
      return path.length === destination.path.length && path.every((f,i) => destination.path[i] === f);
    };
    if (a.id && !a.ids?.length && (store.peek(a.id)?.kind !== 'note' || !allow(store.peek(a.id))))
      throw Error('找不到可以編輯的筆記');
    const file = tool.name === 'file_note' && await import('./file.mjs');
    const list = file && a.loose ? file.looseNotes(allow)
      : a.ids?.length ? a.ids.map(id => store.peek(id))
      : [await pick(a, { allow })];
    if (new Set(list).size !== list.length) throw Error('請勿重複選取同一篇筆記');
    if (tool.name === 'merge_notes' && list.length < 2) throw Error('至少要選兩篇筆記');
    const check = (args = a) => {
      ctx.signal?.throwIfAborted?.();
      if (selected !== selector(args) || !isOn('notes') || !sameFolder() || permFor(tool.name,ctx) === 'deny'
        || tool.name === 'merge_notes' && permFor('delete_note',ctx) === 'deny'
        || list.some(n => n?.kind !== 'note' || !allow(n) || store.peek(n.id) !== n))
        throw Error('筆記或權限已變動，請重新確認');
    };
    check();
    const filing = file && await file.prepareFiling(list, allow);
    check();
    const valid = () => {
      // 讓目前顯示的核對卡跟著其他分頁、角色和權限同步更新。
      readPolicy.value;
      ctx.session?.persona?.value;
      if (!list.every(o => store.get(o.id) === o)) return false;
      try { check(); return true; } catch { return false; }
    };
    return { list, allow, check, filing, valid, destination };
  };
  const wrap = (action, preview) => async (args, ctx, reviewed) => {
    const batch = reviewed || await prepareReview(args,ctx);
    batch.check(args);
    const result = await action(args, batch);
    if (preview) batch.check(args);
    return result;
  };
  return { ...tool, redactLog:true, prepareReview, preview:wrap(tool.preview,true), run:wrap(tool.run,false) };
}
