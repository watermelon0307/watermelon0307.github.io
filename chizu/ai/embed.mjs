// 語意排序（選用）：有設定向量模型時，本機索引先找出候選，再依「意思近不近」重新排，芝芝找資料會更準。
// 向量只存在這台裝置，內容改過才重算。沒設定、純本機模式不允許、或連不上時，就用本機索引原本的順序。
//   設定：ai.route.embed＝連線 id，那個連線的 embedModel＝模型名稱
import { signal } from '../core/lib.mjs';
import { db } from '../core/db.mjs';
import { settings } from '../core/settings.mjs';
import { titleOf, kindInfo, areaOfObject } from '../core/registry.mjs';
import { readState } from '../core/privacy.mjs';
import { providers, embed, usable } from './providers.mjs';

const KEY = 'ai.vectors', MAX = 1500;
let cache = null, saving = 0;
export const embedSig = signal({ count: 0, error: '' });
export const embedder = () => { const p = providers().find((x) => x.id === settings.get('ai.route', {}).embed); return p?.embedModel && usable(p) ? p : null; };

async function load() { if (!cache) { cache = new Map((await db.kvGet(KEY)) || []); embedSig.value = { count: cache.size, error: '' }; } return cache; }
const save = () => { clearTimeout(saving); saving = setTimeout(() => db.kvSet(KEY, [...cache].slice(-MAX)), 800); };
// 只留方向（正規化後壓成 8 位元），一筆約 1–3 KB
function pack(v) { const n = Math.hypot(...v) || 1, out = new Int8Array(v.length); for (let i = 0; i < v.length; i++) out[i] = Math.max(-127, Math.min(127, Math.round((v[i] / n) * 127 * 4))); return out; }
function near(a, b) { let s = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return s / (Math.sqrt(x * y) || 1); }
const textOf = (o) => { let t = ''; try { t = kindInfo(o.kind).text(o) || ''; } catch { /* 讀不出內容就只用標題 */ } return `${titleOf(o)}\n${t}`.slice(0, 1200); };

export async function vectorCount() { return (await load()).size; }
export async function clearVectors() { clearTimeout(saving); cache = new Map(); await db.kvDel(KEY); embedSig.value = { count: 0, error: '' }; }

// hits：search() 的結果。回傳重新排過的同一批
export async function rerank(query,hits,{valid,ctx}={}) {
  const p = embedder();
  if (!p || hits.length < 3 || !valid || ctx?.source !== 'ai' || ctx.local) return hits;
  // 「這次對話」只授權給該連線。若另外設定其他向量服務，只供已允許的類別使用。
  const allowed = () => {
    const now = embedder();
    return !ctx.signal?.aborted && now?.id === p.id && now.base === p.base && now.embedModel === p.embedModel &&
      hits.every(valid) && (ctx.sameRecipient?.(p) || hits.every(h=>readState(areaOfObject(h.object)) === 'allow'));
  };
  if (!allowed()) return hits;
  try {
    const c = await load(), key = (h) => `${p.embedModel}|${h.id}`, stale = (h) => c.get(key(h))?.v !== h.object.version;
    const need = hits.filter(stale);
    const out = await embed(p,[query,...need.map(h=>textOf(h.object))],()=>{
      if (!allowed()) throw Error('讀取權限已變更');
    });
    if (!allowed() || c !== cache) return hits;
    const q = pack(out[0]);
    need.forEach((h, i) => { c.delete(key(h)); c.set(key(h), { v: h.object.version, d: pack(out[i + 1]) }); });
    while (c.size > MAX) c.delete(c.keys().next().value);
    if (need.length) save(); embedSig.value = { count: c.size, error: '' };
    // 關鍵字的名次也算一點，完全符合的詞才不會被擠掉
    return hits.map((h, i) => ({ h, s: 0.7 * near(q, c.get(key(h)).d) + 0.3 * (1 - i / hits.length) })).sort((a, b) => b.s - a.s).map((x) => x.h);
  } catch (e) { embedSig.value = { ...embedSig.peek(), error: e.message }; return hits; }
}
