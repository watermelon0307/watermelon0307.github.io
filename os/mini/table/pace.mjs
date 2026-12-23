// 一次要存很多東西的時候：最多同時送幾個；伺服器說太快就等一下再送，不要整批失敗。
export async function pool(list, n, fn) { const q = [...list]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); })); }
export async function gently(fn, onwait) { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (e?.code !== 'LINK_RATE' || i >= 10) throw e; onwait?.(); await new Promise((r) => setTimeout(r, 7000)); } } }
