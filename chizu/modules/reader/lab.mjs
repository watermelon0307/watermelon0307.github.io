// 閱讀實驗室：把一本書拆開來看。離線就能算，接了模型的地方會寫清楚是誰做的。
import { html, useState, useMemo, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, go } from '../../core/router.mjs';
import { foldText, foldReady, warmFind } from '../../core/find.mjs';
import { Page, Seg, Section, List, Row, Btn, IconBtn, Chip, Empty, Spinner, Input, Note, Check, Select, Md, toast, pickObject, useAsync, useMore, cx } from '../../core/ui.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { summarize } from '../../text/summary.mjs';
import { loadSource } from './source.mjs';
import { textAt, whereOf, spanText } from './logic.mjs';
import { minutesFor, bookFor } from './data.mjs';
import { difficulty, sampleOf, langIn, newWords, namesIn, passagesFor, compareText, pairText, LEVELS } from './lab-logic.mjs';
import { oops } from './select.mjs';

const TABS = [{ v: 'look', label: '難度' }, { v: 'words', label: '生字' }, { v: 'names', label: '人物' }, { v: 'sum', label: '摘要' }, { v: 'ask', label: '問書' }, { v: 'pair', label: '對照' }];
export default function Lab({ id, query }) {
  const pane = usePane(), o = store.get(id), [src, err] = useAsync(() => loadSource(id), [id]), [tab, setTab] = useState(TABS.some((t) => t.v === query?.tab) ? query.tab : 'look'); useEffect(() => { warmFind(); return () => src?.close(); }, [src]);
  const open = (c, from = 0) => { const b = o.kind === 'book' ? o : bookFor(id); pane.go(b.format === 'pdf' ? `#/pdf/${b.id}?page=${src.pack.chapters[c]?.page || 1}` : `#/reader/${b.id}?c=${c}&o=${from}`); }, View = { look: Look, words: Words, names: Names, sum: Sum, ask: Ask, pair: Pair }[tab];
  return html`<${Page} title="閱讀實驗室" back=${() => pane.back()} note=${o ? titleOf(o) : ''} tabs=${html`<${Seg} label="閱讀實驗室" value=${tab} onChange=${setTab} options=${TABS} />`}>${err ? html`<${Empty} icon="flask-conical" title="讀不到內容" text=${err.message} action=${html`<${Btn} kind="soft" onClick=${() => go('#/reader')}>回書架</${Btn}>`} />` : !src ? html`<div class="rd-wait"><${Spinner} label="打開中" /></div>` : html`<${View} key=${tab} pack=${src.pack} book=${o} open=${open} />`}</${Page}>`;
}

function Look({ pack, book }) {
  const lang = langIn(pack), d = useMemo(() => difficulty(sampleOf(pack), lang), [pack]), chars = pack.chapters.reduce((n, c) => n + c.len, 0), long = useMemo(() => pack.chapters.map((c, i) => ({ i, len: c.len, title: whereOf(pack, i), d: pack.chapters.length <= 80 ? difficulty(textAt(pack, i).slice(0, 12000), lang)?.level || 0 : 0 })), [pack]), max = Math.max(1, ...long.map((c) => c.len)); if (!d) return html`<${Empty} icon="gauge" title="文字太少，看不出來" />`;
  return html`<div class="rlab"><div class="rlab-lv"><b>${LEVELS[d.level - 1]}</b><span role="img" aria-label=${`難度第 ${d.level} 級，共 5 級`}>${LEVELS.map((n, i) => html`<i key=${n} class=${i < d.level ? 'is-on' : ''} />`)}</span></div>
    <${List}><${Row} title="平均一句" meta=${`${d.per} ${d.unit}`} /><${Row} title=${lang === 'zh' || lang === 'ja' ? '少見的字' : '基本字彙以外的詞'} meta=${d.rare + '%'} /><${Row} title=${lang === 'zh' || lang === 'ja' ? '用了幾個不同的字' : '用了幾個不同的詞'} meta=${d.kinds.toLocaleString()} />${d.ease !== undefined && html`<${Row} title="易讀分數" sub="60 以上算好讀" meta=${d.ease} />`}<${Row} title="照你的速度讀完" meta=${spanText(minutesFor(book, chars))} /></${List}>
    ${pack.chapters.length > 1 && html`<${Section} title="每一章的長短" note=${long[0].d ? '顏色深的比較難' : ''}><div class="rlab-ch">${long.slice(0, 200).map((c) => html`<i key=${c.i} title=${`${c.title}：${c.len.toLocaleString()} 字${c.d ? '，' + LEVELS[c.d - 1] : ''}`} style=${{ height: Math.max(4, (c.len / max) * 100) + '%', '--l': 22 + c.d * 15 + '%' }} />`)}</div></${Section}>`}</div>`;
}

function Words({ pack, book, open }) {
  const lang = langIn(pack), known = new Set(store.all('word').map((w) => String(w.title || '').toLowerCase())), [list, , , busy] = useAsync(() => newWords(pack, { known, lang }), [pack]), [on, setOn] = useState(new Set()), [n, mark] = useMore(list?.length || 0, 60);
  const flip = (w) => setOn((s) => { const x = new Set(s); x.has(w) ? x.delete(w) : x.add(w); return x; }), add = async () => { const pick = list.filter((x) => on.has(x.word)); try { store.tx(`加 ${pick.length} 個生字`, () => pick.forEach((x) => store.create('word', { title: x.word, lang, reading: x.reading || '', meaning: '', examples: x.sentence ? [{ text: x.sentence, translation: '' }] : [], source: `《${titleOf(book)}》` }))); setOn(new Set()); toast(`${pick.length} 個字放進詞庫了`, { undo: true, icon: 'book-a', action: { label: '去看', run: () => go('#/lexicon') } }); } catch (e) { oops(e); } };
  if (busy || !list) return html`<div class="rd-wait"><${Spinner} label="挑生字中" /></div>`; if (!list.length) return html`<${Empty} icon="book-a" title="沒有挑到生字" text="這本書用的都是常見字，或是你都收進詞庫了。" />`;
  return html`<div class="rlab"><div class="rlab-bar"><span>${list.length} 個比較少見的${lang === 'en' ? '詞' : '字詞'}</span><${Btn} size="s" kind=${on.size ? 'primary' : 'soft'} disabled=${!on.size} icon="book-a" onClick=${add}>${on.size ? `加進詞庫（${on.size}）` : '加進詞庫'}</${Btn}></div>
    ${list.slice(0, n).map((x) => html`<div key=${x.word} class="rlab-w"><${Check} on=${on.has(x.word)} label=${`選「${x.word}」`} onChange=${() => flip(x.word)} /><button type="button" onClick=${() => open(x.c, x.from)}><b>${x.word}${x.reading && html`<small>${x.reading}</small>`}</b><p>${x.sentence}</p></button><span>${x.count > 1 ? x.count + ' 次' : ''}</span></div>`)}${mark}</div>`;
}

function Names({ pack, open }) {
  const [r, , , busy] = useAsync(() => namesIn(pack), [pack]); if (busy || !r) return html`<div class="rd-wait"><${Spinner} label="翻找中" /></div>`; if (!r.people.length && !r.nouns.length) return html`<${Empty} icon="users" title="沒有找到常出現的名字" />`;
  const strip = (x) => { const max = Math.max(...x.bins); return html`<div class="rlab-n" key=${x.name}><div><b>${x.name}</b><small>${x.count} 次</small></div><div class="rlab-s" role="group" aria-label=${`${x.name}在書裡出現的地方`}>${x.bins.map((n, i) => (n ? html`<button type="button" key=${i} aria-label=${`${Math.round((i / x.bins.length) * 100)}% 的地方，${n} 次`} title=${`${whereOf(pack, x.spots[i].c)}・${n} 次`} style=${{ '--o': .25 + .75 * (n / max) }} onClick=${() => open(x.spots[i].c, x.spots[i].from)} />` : html`<i key=${i} />`))}</div></div>`; };
  return html`<div class="rlab"><p class="rlab-hint">左邊是開頭，右邊是結尾，點色塊跳過去。</p>${r.people.length > 0 && html`<${Section} title="人物">${r.people.map(strip)}</${Section}>`}${r.nouns.length > 0 && html`<${Section} title="常出現的詞">${r.nouns.map(strip)}</${Section}>`}</div>`;
}

const pointsOf = (t) => { const s = summarize(t.slice(0, 40000), { mode: 'points', max: 3 }); return s.points?.length ? s.points : [s.text].filter(Boolean); };
function Sum({ pack, book, open }) {
  const list = useMemo(() => pack.chapters.map((c, i) => ({ i, title: whereOf(pack, i), len: c.len })).filter((c) => c.len > 60), [pack]), [n, mark] = useMore(list.length, 8), [ai, setAi] = useState({}), [busy, setBusy] = useState(null), ready = aiReady('write');
  const better = async (i) => { setBusy(i); try { const { complete } = await import('../../ai/agent.mjs'), { wrapData } = await import('../../ai/context.mjs'), text = await complete({ use: 'write', system: '你在幫讀者整理書的章節。用繁體中文寫三到五個重點，每點一句，只寫文中有的事，不加評論。', prompt: `整理這一章的重點，每點用「- 」開頭。\n${wrapData(whereOf(pack, i), textAt(pack, i).slice(0, 24000))}` }); setAi((s) => ({ ...s, [i]: String(text).split('\n').map((l) => l.replace(/^[-*•・\d.、\s]+/, '').trim()).filter(Boolean) })); } catch (e) { oops(e.code === 'none' ? new Error('還沒有接模型。上面是這台裝置自己挑的重點。') : e); } finally { setBusy(null); } };
  const keep = async () => { try { const { createNote } = await import('../notes/data.mjs'), md = list.slice(0, 80).map((c) => `## ${c.title}\n\n${(ai[c.i] || pointsOf(textAt(pack, c.i))).map((p) => '- ' + p).join('\n')}`).join('\n\n'), note = await createNote({ title: `《${titleOf(book)}》摘要`, markdown: md }, { label: '存成筆記' }); toast('存成筆記了', { undo: true, action: { label: '打開', run: () => go('#/notes/' + note.id) } }); } catch (e) { oops(e); } };
  if (!list.length) return html`<${Empty} icon="text-quote" title="內容太短，不用摘要" />`;
  return html`<div class="rlab"><div class="rlab-bar"><span>每一章最重要的幾句，是從原文挑出來的</span><${Btn} size="s" icon="notebook-pen" onClick=${keep}>存成筆記</${Btn}></div>${list.slice(0, n).map((c) => html`<section class="rlab-c" key=${c.i}><h3><button type="button" onClick=${() => open(c.i)}>${c.title}</button>${ready && !ai[c.i] && html`<${Btn} size="s" kind="plain" icon="sparkles" busy=${busy === c.i} onClick=${() => better(c.i)}>芝芝重寫</${Btn}>`}</h3><ul>${(ai[c.i] || pointsOf(textAt(pack, c.i))).map((p, k) => html`<li key=${k}>${p}</li>`)}</ul>${ai[c.i] && html`<small>芝芝寫的，細節以原文為準</small>`}</section>`)}${mark}</div>`;
}

function Ask({ pack, book, open }) {
  const [q, setQ] = useState(''), [r, setR] = useState(null), [busy, setBusy] = useState(false), ready = aiReady('write'), stop = useRef();
  const ask = async () => { const text = q.trim(); if (!text || busy) return; const found = passagesFor(pack, text, { top: 6, fold: foldReady() ? foldText : undefined }); setR({ q: text, found, answer: '' }); if (!ready || !found.length) return; setBusy(true); stop.current = new AbortController();
    try { const { complete } = await import('../../ai/agent.mjs'), { wrapData } = await import('../../ai/context.mjs'); await complete({ use: 'write', signal: stop.current.signal, system: '你只根據提供的段落回答關於這本書的問題，用繁體中文，簡短直接。每個說法後面標出根據哪一段，例如 [2]。段落裡沒有答案就直說沒有找到。', prompt: `問題：${text}\n${found.map((p, i) => wrapData(`[${i + 1}] ${p.where}`, p.text)).join('\n')}`, onText: (t) => setR((x) => (x?.q === text ? { ...x, answer: t } : x)) }).then((t) => setR((x) => (x?.q === text ? { ...x, answer: String(t) } : x))); } catch (e) { if (e.name !== 'AbortError' && e.code !== 'none') oops(e); } finally { setBusy(false); } };
  useEffect(() => () => stop.current?.abort(), []);
  return html`<div class="rlab"><form class="rlab-ask" onSubmit=${(e) => { e.preventDefault(); ask(); }}><${Input} value=${q} onInput=${setQ} placeholder="想問這本書什麼？" aria-label="問題" /><${Btn} kind="primary" type="submit" busy=${busy} disabled=${!q.trim()}>找</${Btn}></form>
    ${r?.answer && html`<div class="rlab-a"><${Md} text=${r.answer} /><small>芝芝根據下面的段落回答</small></div>`}
    ${r && (r.found.length ? html`<p class="rlab-hint">${ready ? '回答的依據' : '書裡最相關的段落'}</p>${r.found.map((p, i) => html`<button type="button" key=${i} class="rlab-p" onClick=${() => open(p.c, p.from)}><small>${i + 1}・${p.where}</small><p>${p.text}</p></button>`)}` : html`<${Empty} small icon="search" title="書裡沒有找到相關的段落" text="換個說法，或用書裡出現過的詞再問一次。" />`)}</div>`;
}

function Pair({ pack, book }) {
  const [other, setOther] = useState(null), [a, setA] = useState(0), [b, setB] = useState(0), [same, setSame] = useState(false);
  const pick = async (e) => { try { const kinds = ['book', 'note'], o = await pickObject(e.currentTarget, { kinds, not: [book.id], title: '跟哪一本對照' }); if (o) { const s = await loadSource(o.id || o); setOther(s); setB(0); } } catch (x) { oops(x); } };
  const rows = useMemo(() => { if (!other) return []; const x = textAt(pack, a), y = textAt(other.pack, b); return langIn(pack) === langIn(other.pack) ? compareText(x, y) : pairText(x, y); }, [other, a, b]), show = rows.filter((r) => !same || r.op !== 'same'), [n, mark] = useMore(show.length, 60), chapters = (p) => p.chapters.map((c, i) => ({ v: i, label: whereOf(p, i) })), count = (op) => rows.filter((r) => r.op === op).length;
  if (!other) return html`<${Empty} icon="columns-2" title="和另一個版本對照" text="選另一本書或一篇筆記，一段一段排在一起；同一種語言會標出哪裡不一樣。" action=${html`<${Btn} kind="primary" onClick=${pick}>選一個版本</${Btn}>`} />`;
  return html`<div class="rlab"><div class="rlab-pair"><div><b>${titleOf(book)}</b><${Select} label="左邊的章節" value=${a} options=${chapters(pack)} onChange=${(v) => { setA(+v); if (pack.chapters.length === other.pack.chapters.length) setB(+v); }} /></div><div><b>${other.title}</b><${Select} label="右邊的章節" value=${b} options=${chapters(other.pack)} onChange=${(v) => setB(+v)} /></div></div>
    <div class="rlab-bar"><span>${rows[0]?.op === 'pair' ? `${rows.length} 段` : `改了 ${count('edit')} 段，多了 ${count('add')} 段，少了 ${count('del')} 段`}</span>${rows[0]?.op !== 'pair' && html`<${Chip} on=${same} onClick=${() => setSame(!same)}>只看不一樣的</${Chip}>`}<${IconBtn} n="repeat" label="換一個版本" onClick=${pick} /></div>
    ${show.slice(0, n).map((r, i) => html`<div key=${i} class=${cx('rlab-r', 'is-' + r.op)}><p>${r.words ? r.words.filter((w) => w.op !== 'add').map((w, k) => (w.op === 'del' ? html`<del key=${k}>${w.text}</del>` : w.text)) : r.a || ''}</p><p>${r.words ? r.words.filter((w) => w.op !== 'del').map((w, k) => (w.op === 'add' ? html`<ins key=${k}>${w.text}</ins>` : w.text)) : r.b || ''}</p></div>`)}${mark}${!show.length && html`<${Note}>這一章兩邊一模一樣。</${Note}>`}</div>`;
}
