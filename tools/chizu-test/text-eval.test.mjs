// 用 text-corpus.test.mjs 的 40 篇短文與人工標註，量化 text/ 各功能的正確率。
// dev 是調規則時看的，test 是驗收用的，兩組分開報；數字會印在診斷訊息裡，低於門檻就算改壞了。
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as T from '../../chizu/text/index.mjs';
import { CORPUS, QUERIES, VAULT_TAGS, NOW, CTX } from './text-corpus.test.mjs';

const noParser = !existsSync(new URL('../../chizu/nl/index.mjs', import.meta.url)) && '日程解析（chizu/nl/index.mjs）還沒有';
const SETS = ['dev', 'test'], docs = (set) => CORPUS.filter((d) => d.set === set), fold = T.fold;
const squash = (s) => s.replace(/\s+/g, '').replace(/[*_`#]/g, ''), width = (s) => [...s].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
const near = (a, b) => { const x = fold(a), y = fold(b); return x === y || (y.length > 1 && x.includes(y)) || (x.length > 1 && y.includes(x)); };

// 一項指標：results 是 [對不對, 說明]，兩組各有門檻
function rate(t, label, results, floor) {
  const bad = results.filter(([ok]) => !ok), n = results.length, value = n ? (n - bad.length) / n : 1;
  t.diagnostic(`${label}：${n - bad.length}/${n}（${(value * 100).toFixed(0)}%）`);
  assert.ok(value >= floor, `${label} 只有 ${n - bad.length}/${n}\n${bad.map((x) => x[1]).join('\n')}`);
}

test('關鍵詞：前五個有七成是人也會選的', (t) => {
  for (const [set, floor] of [['dev', 0.72], ['test', 0.68]]) rate(t, `${set} 前五個關鍵詞`, docs(set).flatMap((d) => T.keywords(d.text, { top: 5 }).map((k) => [d.keywords.some((g) => near(k.word, g)), `${d.id} ${k.word}`])), floor);
});

test('標籤：第一個建議', (t) => {
  for (const [set, fresh, old] of [['dev', 0.9, 0.85], ['test', 0.8, 0.8]]) for (const [name, existing, floor] of [['新標籤', [], fresh], ['既有標籤', VAULT_TAGS, old]]) {
    rate(t, `${set} ${name}第一個`, docs(set).map((d) => { const [x] = T.suggestTags(d.text, { existing }); return [!!x && d.tags.some((g) => near(x.tag, g)), `${d.id} ${x?.tag}`]; }), floor);
  }
});

test('標題：抓到重點，2–20 個字', (t) => {
  for (const [set, floor] of [['dev', 0.95], ['test', 0.95]]) rate(t, `${set} 標題`, docs(set).map((d) => { const x = T.suggestTitle(d.text); return [width(x) >= 2 && width(x) <= 20 && d.title.some((g) => fold(x).includes(fold(g))), `${d.id} ${x}`]; }), floor);
});

test('摘要：判斷需不需要、重點句留得住，不輸同樣長度的開頭', (t) => {
  for (const [set, floor] of [['dev', 0.8], ['test', 0.65]]) {
    rate(t, `${set} 需不需要摘要`, docs(set).map((d) => { const s = T.summarize(d.text); return [!!d.brief === !s.needed, `${d.id} ${s.reason}`]; }), 0.95);
    const long = docs(set).filter((d) => !d.brief && d.key.length), kept = (cut) => long.flatMap((d) => d.key.map((k) => [squash(cut(d)).includes(squash(k)), `${d.id} ${k}`]));
    const detail = (d) => T.summarize(d.text, { mode: 'detail' }).text, ours = kept(detail), opening = kept((d) => squash(d.text).slice(0, squash(detail(d)).length));
    rate(t, `${set} 詳細摘要的重點句`, ours, floor);
    t.diagnostic(`${set} 同樣長度的開頭：${opening.filter((x) => x[0]).length}/${opening.length}`);
    assert.ok(ours.filter((x) => x[0]).length >= opening.filter((x) => x[0]).length - 1);
  }
});

test('待辦：該抽的都抽到，期限與對象也對，不多抓', (t) => {
  for (const set of SETS) {
    const hit = [], extra = [];
    for (const d of docs(set)) {
      const got = T.extractTasks(d.text, CTX), used = new Set();
      for (const w of d.tasks) { const g = got.find((x) => !used.has(x) && x.title.includes(w.has)); used.add(g); hit.push([!!g && (!w.due || g.due === w.due) && (!w.assignee || g.assignee === w.assignee), `${d.id} ${w.has} → ${g?.title} ${g?.due} ${g?.assignee}`]); }
      for (const g of got) if (!used.has(g) && !(d.maybe || []).some((m) => d.text.slice(...g.span).includes(m) || g.title.includes(m))) extra.push(`${d.id} ${g.title}`);
    }
    rate(t, `${set} 待辦`, hit, 0.95);
    assert.deepEqual(extra, [], `${set} 多抓`);
  }
});

test('日程：篇數與件數都對', { skip: noParser }, async (t) => {
  for (const set of SETS) {
    const out = [];
    for (const d of docs(set)) { const got = await T.extractEvents(d.text, { ...CTX, prefs: {} }), want = d.events || 0; out.push([want ? got.length >= want && got.length <= want + 1 : !got.length, `${d.id} ${got.map((g) => g.title).join('、')}`]); }
    rate(t, `${set} 日程`, out, 0.95);
  }
});

test('名詞解釋', (t) => {
  for (const set of SETS) rate(t, `${set} 名詞解釋`, docs(set).flatMap((d) => { const got = T.extractFacts(d.text); return (d.facts || []).map((w) => { const term = typeof w === 'string' ? w : w.term ?? w[0]; return [got.some((g) => near(g.term, term)), `${d.id} ${term}`]; }); }), 0.95);
});

const SAME_MOOD = { 累: '疲累 累 疲倦 疲憊', 輕鬆: '輕鬆 放鬆', 有成就感: '有成就感 成就感 驕傲', 感謝: '感謝 感恩', 捨不得: '捨不得 不捨', 沮喪: '沮喪 失落', 想念: '想念 懷念', 感動: '感動 溫暖' };
test('心情：有寫的猜得到，沒寫的不亂猜', (t) => {
  for (const set of SETS) {
    const hit = (d, w) => (SAME_MOOD[w] || w || '').split(' ').some((x) => d.mood.includes(x)), first = (d) => T.moodWords(d.text)[0]?.word;
    rate(t, `${set} 有寫心情`, docs(set).filter((d) => d.mood.length).map((d) => [hit(d, first(d)), `${d.id} ${first(d)}`]), 0.95);
    rate(t, `${set} 沒寫心情`, docs(set).filter((d) => !d.mood.length).map((d) => [!first(d), `${d.id} ${first(d)}`]), 0.95);
  }
});

const FOLDERS = { work: '工作', life: '生活', diary: '日記', reading: '閱讀', study: '學習', travel: '旅行', health: '健康', idea: '靈感', money: '理財', fun: '娛樂', create: '創作' };
test('分類：只看資料夾名稱、再加上另一組當樣本', (t) => {
  for (const [set, floor] of [['dev', 0.9], ['test', 0.8]]) for (const withSamples of [false, true]) {
    const others = CORPUS.filter((d) => d.set !== set), list = Object.entries(FOLDERS).map(([id, name]) => ({ id, name, samples: withSamples ? others.filter((d) => d.folder === id).map((d) => d.text) : [] }));
    rate(t, `${set} 分類（${withSamples ? '名稱＋樣本' : '只有名稱'}）`, docs(set).map((d) => { const [x] = T.classify(d.text, list); return [x.id === d.folder, `${d.id} ${x.id} ${x.score}`]; }), floor);
  }
});

test('搜尋：62 個查法', (t) => {
  const ix = new T.SearchIndex();
  for (const d of CORPUS) ix.add(d.id, { title: d.text.split('\n')[0].replace(/^#+\s*/, '').slice(0, 30), text: d.text, kind: 'note', time: NOW });
  for (const set of SETS) {
    const list = QUERIES.filter((q) => q.set === set).map((q) => ({ q, ids: ix.search(q.q, { limit: 10, now: NOW }).map((r) => r.id) }));
    rate(t, `${set} 第一名`, list.map(({ q, ids }) => [q.ids.includes(ids[0]), `${q.q} → ${ids.slice(0, 3).join(' ')}`]), 0.93);
    rate(t, `${set} 前五名`, list.map(({ q, ids }) => [q.ids[q.all ? 'every' : 'some']((id) => ids.slice(0, 5).includes(id)), `${q.q} → ${ids.slice(0, 5).join(' ')}`]), 0.96);
  }
});
