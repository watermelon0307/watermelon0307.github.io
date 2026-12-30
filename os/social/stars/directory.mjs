// The search term is never sent to a third party. The public CC0
// dictionaries are fetched from the app's own origin only on demand.
export const shelves = new Map([
  ['acg', ['動漫與漫畫', 25000]],
  ['gaming', ['遊戲作品', 20000]],
  ['music', ['音樂人與團體', 20000]],
  ['film', ['電影與影集', 15000]],
  ['books', ['書籍與文學', 10000]],
  ['style', ['美學與風格', 2400]],
  ['travel', ['博物館與國家公園', 3000]],
]);
export const workCount = Array.from(shelves.values()).reduce((n, item) => n + item[1], 0);
export const norm = (s) =>
  String(s)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '');
export function workInfo(id) {
  const parts = /^([a-z]+)\/(Q[1-9]\d{0,10})\/(.+)$/.exec(id);
  if (!parts || !shelves.has(parts[1])) return null;
  const [, group, qid, label] = parts;
  return { id, group, qid, label, section: shelves.get(group)[0] };
}
export function parseShelf(raw, group) {
  const caption = shelves.get(group);
  if (!caption || raw.length > 1100000) throw new Error('無法辨識作品分類。');
  const lines = raw.trimEnd().split(/\r?\n/);
  if (lines.length !== caption[1]) throw new Error('作品索引不完整。');
  return lines.map((line) => {
    const [qid, label, ...also] = line.split('\t');
    if (
      !/^Q[1-9]\d{0,10}$/.test(qid) ||
      !label ||
      label.length > 100 ||
      line.length > 512 ||
      /[<>\u0000-\u0008]/.test(line)
    )
      throw new Error('作品索引版本不相符。');
    return {
      id: group + '/' + qid + '/' + label,
      group,
      qid,
      label,
      section: caption[0],
      also,
      q: [norm(label), ...also.map(norm), qid.toLowerCase()].join('\0'),
    };
  });
}
const loaded = new Map();
async function readShelf(group) {
  const url = new URL('./index/' + group + '.tsv', import.meta.url);
  let cache;
  try {
    cache = await globalThis.caches?.open('angel-public-cc0-20261230');
    const found = await cache?.match(url);
    if (found) return parseShelf(await found.text(), group);
  } catch {
    /* Quota and private browsing do not disable local search. */
  }
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!r.ok) throw new Error('目前無法下載作品索引。');
  const raw = await r.text(),
    items = parseShelf(raw, group);
  if (cache)
    cache
      .put(url, new Response(raw, { headers: { 'content-type': 'text/tab-separated-values;charset=utf-8' } }))
      .catch(() => {});
  return items;
}
export function library(group) {
  if (!shelves.has(group)) throw new Error('沒有這個作品分類。');
  if (!loaded.has(group))
    loaded.set(
      group,
      readShelf(group).catch((err) => {
        loaded.delete(group);
        throw err;
      }),
    );
  return loaded.get(group);
}
export function lookup(items, term, limit = 20) {
  const words = term.trim().split(/\s+/).map(norm).filter(Boolean);
  if (!words.length) return { count: items.length, items: items.slice(0, limit) };
  const exact = words.join(''),
    result = [[], [], []];
  let count = 0;
  for (const item of items) {
    if (!words.every((w) => item.q.includes(w))) continue;
    count++;
    const hits = item.q.split('\0');
    const rank = hits.includes(exact) ? 0 : hits.some((s) => s.startsWith(words[0])) ? 1 : 2;
    if (result[rank].length < limit) result[rank].push(item);
  }
  return { count, items: result.flat().slice(0, limit) };
}
