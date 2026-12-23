// 題庫裡作品的名字：猜番打字時的建議、同好匹配加興趣時的建議。名字在伺服器，這裡只留一份快取；答案不會從這裡拿到。
import { rpc, cache } from '../../social/net.mjs';
import { keyOf } from '../lib/key.mjs';

const box = cache('arcade.titles', 400000);
let made = null, busy = null;
const shape = (d) => ({ v: d.v, list: d.list.map((names) => ({ name: names[0], names, keys: names.map(keyOf) })) });

/** 上次的名單（沒有就是 null）；同時去問有沒有新的 */
export async function titles() {
  const old = box.get(); if (!made && old?.list) made = shape(old);
  busy ||= rpc('arcade_titles', { p_v: old?.list ? old.v : null }).then((r) => { if (r.list) { box.set(r); made = shape(r); } else if (!made && old) made = shape(old); return made; }).finally(() => { busy = null; });
  if (made) { busy.catch(() => {}); return made; }
  return busy;
}
/** 打到一半的字 → 最像的幾部 [{ name, via }]；via 是對到的別名（跟名字不一樣才有） */
export function lookup(data, text, max = 5) {
  const k = keyOf(text); if (!data || !k) return [];
  const out = [];
  for (const w of data.list) {
    let best = 9, via = '';
    w.keys.forEach((x, i) => { const s = x === k ? 0 : x.startsWith(k) ? 1 : k.length > 1 && x.includes(k) ? 2 : 9, at = s * 10 + (i ? 1 : 0); if (s < 9 && at < best * 10) { best = at / 10; via = i ? w.names[i] : ''; } });
    if (best < 9) out.push({ name: w.name, via, best });
  }
  return out.sort((a, b) => a.best - b.best || a.name.length - b.name.length).slice(0, max);
}
