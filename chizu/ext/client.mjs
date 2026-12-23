// 給別的頁面用的小程式庫：配對、呼叫、聽變動。自己一個檔案，不依賴芝芝的其他程式。
//   const chizu = await connectChizu({ name, want:['read','create'], target });   target：芝芝所在的視窗（iframe.contentWindow 或 window.open 的結果）；不給就找同一個網站的其他分頁
const mark = 'chizuApi';
export async function connectChizu({ name, want = ['read'], target = null, origin = target ? '*' : location.origin, wait = 8000, onCode } = {}) {
  if (!name) throw new Error('要有名稱，芝芝會拿來問使用者'); const keep = `chizu.api.${name}`, calls = new Map(), heard = new Set(), me = crypto.randomUUID?.() || String(Math.random()).slice(2); let n = 0;
  const ch = target ? null : new BroadcastChannel('chizu.api'), send = (m) => (target ? target.postMessage(m, origin) : ch.postMessage(m)), take = (e) => { if (target && e.source !== target) return; const m = e.data; if (!m || m[mark] !== 1 || m.to !== me) return; if (m.event) return heard.forEach((f) => f(m.event)); const c = calls.get(m.id); if (!c) return; if (m.hold) return clearTimeout(c.timer); calls.delete(m.id); clearTimeout(c.timer); if (m.error) c.no(Object.assign(new Error(m.error), { code: m.code })); else c.ok(m.value); };
  if (ch) ch.onmessage = take; else addEventListener('message', take);
  const raw = (method, params, token) => new Promise((ok, no) => { const id = ++n, timer = setTimeout(() => { calls.delete(id); no(new Error('芝芝沒有回應。請確認它開著，而且在「開發者中心 › 連接」打開了「讓別的頁面使用」')); }, wait); calls.set(id, { ok, no, timer }); send({ [mark]: 1, from: me, id, method, params, token }); });
  let token = null; try { token = localStorage.getItem(keep); } catch { /* 不能存就每次重新配對 */ }
  const pair = async () => { const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0'); (onCode || ((c) => console.info(`芝芝會顯示一個數字，確認是 ${c} 再同意`)))(code); const r = await raw('pair', { name, want, code }); token = r.token; try { localStorage.setItem(keep, token); } catch { /* 同上 */ } };
  if (!token) await pair(); else await raw('hello', {}, token).catch(async (e) => { if (e.code !== 'unknown') throw e; await pair(); });
  return { call: (method, params = {}) => raw(method, params, token), on(fn) { heard.add(fn); if (heard.size === 1) raw('events.on', {}, token).catch(() => {}); return () => heard.delete(fn); }, close() { ch?.close(); removeEventListener('message', take); heard.clear(); } };
}
