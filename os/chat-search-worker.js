// A single conversation in one short-lived worker. Only row numbers leave the worker.
// Bigram postings narrow substring searches across CJK, Latin and mixed scripts.
'use strict';
importScripts('./chat-search.js');
const rows = [], grams = new Map();
let units = 0, postings = 0;
function add({pos, content, sub, caption}) {
  const text = WarmthSearch.fold(content + ' ' + sub);
  const full = WarmthSearch.fold(content + ' ' + caption + ' ' + sub);
  units += text.length + full.length;
  if (units > 2_400_000 || rows.length >= 16000) return false;
  const row = rows.length;
  rows.push({pos, text, full});
  const seen = new Set();
  for (const source of [text,full]) {
    for (let i=1; i<source.length; i++) {
      const key = source.slice(i-1,i+1);
      if (seen.has(key)) continue;
      seen.add(key);
      if (!grams.has(key)) grams.set(key, []);
      if (++postings > 900000 || grams.size > 80000) return false;
      grams.get(key).push(row);
    }
  }
  return true;
}
function search(needle, includeCaption) {
  let shortest = null;
  for (let i=1; i<needle.length; i++) {
    const list = grams.get(needle.slice(i-1,i+1));
    if (!list) return [];
    if (!shortest || list.length < shortest.length) shortest = list;
  }
  const result = [];
  for (const i of shortest || rows.keys()) {
    const row = rows[i];
    if ((includeCaption ? row.full : row.text).includes(needle)) {
      result.push(row.pos);
      // A very common term is cheaper with the ordered SQL LIMIT.
      if (result.length > 1500) return null;
    }
  }
  return result;
}
onmessage = ({data}) => {
  const {id, batch, needle, includeCaption} = data;
  if (batch) postMessage({id, value:batch.every(add)});
  else postMessage({id, value:search(needle, includeCaption)});
};
