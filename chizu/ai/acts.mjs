// 這一頁可以請芝芝做的事。各模組寫在自己的 defineModule({ acts: (ctx) => [動作…] })，叫出芝芝時才算。
//   ctx　{ one, ids, title, hash }　one 是正打開的那一筆
//   動作　{ label, icon, tool, args }　交給工具：讀的直接回答；會改內容的先給看，同意了才做
//   　　　{ label, icon, run(at) }　　　自己開一張表（找空檔、倒推計畫）
//   　　　{ label, icon, say, model }　當成你說了這句話；model:true 表示要接了模型才列
import { store } from '../core/store.mjs';
import { route } from '../core/router.mjs';
import { modules, tools, isOn } from '../core/registry.mjs';
import { areaOf, readState, areaOfKind } from '../core/privacy.mjs';
import { aiReady } from './providers.mjs';
import { place } from './context.mjs';

const COMMON = [{ label: '今天有什麼事', icon: 'sun', tool: 'list_events', args: {} }, { label: '還有哪些待辦', icon: 'list-checks', tool: 'list_tasks', args: { when: 'today' } }, { label: '最近寫了什麼', icon: 'note', tool: 'list_notes', args: { days: 7 } }];
// 健康、收支這兩頁屬於敏感資料：沒有開放就只回傳是哪一類，不去碰內容
const AREA = { health: 'health', mood: 'health', ledger: 'money' };
export async function actsHere() {
  const r = route.peek(), at = place.peek(), m = modules.get(r.id), area = areaOf(AREA[r.id]);
  if (area && readState(area) === 'off') return { name: m.name, shut: area, list: [] };
  const ids = (at?.ids || []).filter((i) => store.peek(i)), one = ids.length === 1 ? store.peek(ids[0]) : null, off = one && (one.secret || readState(areaOfKind(one.kind)) === 'off');
  let l = null; if (m?.acts && !off) try { l = (await m.acts({ one, ids, title: at?.title || '', hash: r.hash }))?.filter(Boolean) || null; } catch (e) { console.error('這一頁的操作載入失敗', r.id, e); }
  const list = (l?.length ? l : COMMON).filter((a) => a && (!a.model || aiReady('chat')) && (!a.tool || (tools.has(a.tool) && (!tools.get(a.tool).module || isOn(tools.get(a.tool).module)))));
  return { name: at?.title || m?.name || '', shut: null, list };
}
