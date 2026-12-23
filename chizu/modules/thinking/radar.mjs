// 靈感雷達：找出以前寫過、跟現在在想的事有關的筆記
import { html, useEffect, useState } from '../../core/lib.mjs';
import { search } from '../../core/search.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Icon } from '../../core/ui.mjs';

const KINDS = ['note', 'idea', 'thought', 'memo', 'journal', 'inbox', 'highlight'];
export async function related(text, { not = [], limit = 4 } = {}) {
  const words = String(text).split(/[\s，。、？！「」：；,.?!:;()（）]+/).filter((w) => w.length > 1).slice(0, 14), score = new Map(); if (!words.length) return [];
  // 一整句很少完全重複，所以拆成短句各找一次再加總
  for (const w of words) for (const [i, r] of (await search(w.slice(0, 12), { kinds: KINDS, limit: 8 })).entries()) if (!not.includes(r.id)) { const o = score.get(r.id) || { r, n: 0 }; o.n += (r.score || 1) / (i + 2); score.set(r.id, o); }
  return [...score.values()].sort((a, b) => b.n - a.n).slice(0, limit).map((x) => x.r.object || x.r);
}
export function Related({ text, not = [], title = '以前寫過的' }) {
  const [list, setList] = useState([]); useEffect(() => { let live = true; const t = setTimeout(() => related(text, { not }).then((l) => live && setList(l), () => {}), 500); return () => { live = false; clearTimeout(t); }; }, [text]);
  return list.length ? html`<section class="th-rel"><h2><${Icon} n="radar" />${title}</h2>${list.map((o) => html`<a key=${o.id} href=${routeOf(o)}><b>${titleOf(o)}</b><small>${fmtAgo(o.updatedAt)}</small></a>`)}</section>` : null;
}
