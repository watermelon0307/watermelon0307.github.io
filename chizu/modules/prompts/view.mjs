// 提示詞庫：左邊找，右邊填空格就能用。改內容要按「儲存」，每存一次就多一個版本，隨時看差在哪裡、放回去。
import { html, useState, useRef, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { blobs } from '../../core/blobs.mjs';
import { AUTO_VARS, personaRaw, personaList } from '../../ai/personas.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { complete } from '../../ai/agent.mjs';
import { Page, Duo, Icon, Btn, IconBtn, Chip, Input, Area, Search, Select, Field, TagField, Empty, Img, EditText, sheet, menu, prompt, pickFiles, toast, useFileDrop, cx } from '../../core/ui.mjs';
import { cats, catOf, addCat, isMedia, search, byRecent, createPrompt, savePrompt, holes } from './logic.mjs';
import { Fill, Filled, Versions, Diff, usePrompt, valuesOf, keepValues, textsOf } from './parts.mjs';
import { newPrompt, importFiles, importText, importUrl, pickReady, exportOne, exportAll, addStarters, fail } from './io.mjs';

// ---------- 左邊：找 ----------
function Item({ p, on, go }) {
  const c = catOf(p.cat);
  return html`<li><button type="button" class=${cx('pp-it', on && 'is-on')} aria-current=${on ? 'true' : undefined} onClick=${() => go(p.id)}>${p.covers?.[0] ? html`<span class="pp-th"><${Img} id=${p.covers[0]} /></span>` : html`<${Icon} n=${c.icon} />`}<span><b>${p.title}</b><small>${p.desc || (p.body || '').replace(/\s+/g, ' ').slice(0, 80)}</small></span>${p.fav && html`<${Icon} n="star" class="pp-star" />`}</button></li>`;
}
function Listing({ all, cur, go }) {
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), drop = useRef(), have = new Set(all.map((p) => p.cat)), list = q ? search(q, { cat, limit: 300 }) : all.filter((p) => !cat || (cat === 'fav' ? p.fav : p.cat === cat)).slice().sort(byRecent);
  useFileDrop(drop, ({ files }) => { if (files.length) importFiles(go, files); });
  const more = () => [{ label: '挑現成的', icon: 'quotes', run: () => pickReady(go) }, { label: '貼上', icon: 'text', run: () => importText(go) }, { label: '匯入檔案', icon: 'upload', run: () => importFiles(go) }, { label: '從網址匯入', icon: 'link', run: () => importUrl(go) }, '-', { label: '全部匯出', icon: 'download', disabled: !all.length, run: () => exportAll(all) }];
  return html`<${Page} title="提示詞庫" class="pp" more=${more} actions=${html`<${IconBtn} n="plus" label="加提示詞" onClick=${() => newPrompt(go)} />`}><div class="pp-l" ref=${drop}><${Search} value=${q} onInput=${setQ} placeholder="找提示詞" />
    <div class="pp-cats" role="group" aria-label="分類"><${Chip} on=${!cat} onClick=${() => setCat('')}>全部</${Chip}>${all.some((p) => p.fav) && html`<${Chip} icon="star" on=${cat === 'fav'} onClick=${() => setCat('fav')}>收藏</${Chip}>`}${cats().filter((c) => have.has(c.id)).map((c) => html`<${Chip} key=${c.id} on=${cat === c.id} onClick=${() => setCat(cat === c.id ? '' : c.id)}>${c.name}</${Chip}>`)}</div>
    ${list.length ? html`<ul class="pp-its">${list.map((p) => html`<${Item} key=${p.id} p=${p} on=${p.id === cur} go=${go} />`)}</ul>` : html`<${Empty} small icon="quotes" title="沒有找到" text=${q ? '換個說法，或換一個分類。' : '這個分類還是空的。'} action=${html`<${Btn} onClick=${() => { setQ(''); setCat(''); }}>看全部</${Btn}>`} />`}</div></${Page}>`;
}

// ---------- 右邊：改 ----------
const BETTER = '你幫使用者改進一份提示詞。保留原本的目的和所有 {{空格}}（名稱與寫法一個字都不要變），補上缺少的：要交出什麼格式、怎麼判斷做得好、資料不夠時怎麼辦。不要變長太多，不要加客套話。只輸出改好的提示詞。';
function Edit({ p, title, back, done, isNew }) {
  const [d, set] = useState(() => ({ title: p.title || '', desc: p.desc || '', body: p.body || '', cat: p.cat || 'other', tags: p.tags || [], neg: p.neg || '', params: p.params || '', persona: p.persona || '' })), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [idea, setIdea] = useState(null), ta = useRef(), put = (x) => set((v) => ({ ...v, ...x })), media = isMedia(d), list = holes(...textsOf(d));
  const insert = (name) => { const el = ta.current, a = el?.selectionStart ?? d.body.length, b = el?.selectionEnd ?? a, picked = d.body.slice(a, b), n = name || picked.trim() || '主題', t = `{{${n}}}`; put({ body: d.body.slice(0, a) + t + d.body.slice(b) }); setTimeout(() => { el?.focus(); el?.setSelectionRange(a + 2, a + 2 + n.length); }); };
  const save = async () => { if (!d.body.trim()) return toast('還沒寫內容', { tone: 'warn', icon: 'info' }); setBusy(true); try { if (isNew) { const o = createPrompt(d); toast('存好了', { undo: true }); done(o.id); } else { await savePrompt(p.id, { ...d, title: d.title.trim() || p.title }, note); toast('存好了', { undo: true }); done(); } } catch (e) { fail(e); setBusy(false); } };
  const better = async () => { setBusy(true); try { const t = String(await complete({ system: BETTER, prompt: d.body, use: 'write' })).trim().replace(/^```\w*\n([\s\S]*?)\n```$/, '$1'), lost = holes(d.body).filter((h) => !holes(t).some((x) => x.name === h.name)); if (!t) throw new Error('這次沒有寫出來，再試一次'); setIdea({ text: t, lost }); } catch (e) { fail(e); } finally { setBusy(false); } };
  const newCat = async () => { const n = await prompt({ title: '新的分類', placeholder: '例如：客服', ok: '加入' }); if (n?.trim()) put({ cat: addCat(n.trim()) }); };
  const foot = html`<div class="pp-foot"><${Btn} onClick=${() => done()}>取消</${Btn}><${Btn} kind="primary" busy=${busy} onClick=${save}>儲存</${Btn}></div>`;
  return html`<${Page} title=${title} class="pp" back=${back} foot=${foot}><div class="pp-edit"><${Field} label="名稱"><${Input} value=${d.title} onInput=${(title) => put({ title: title.slice(0, 80) })} placeholder="不寫的話用第一行" auto=${isNew} /></${Field}>
    <${Field} label="內容"><${Area} rows=${10} max=${620} areaRef=${ta} value=${d.body} onInput=${(body) => put({ body })} placeholder="想讓模型做什麼、交出什麼樣子、不要做什麼" aria-label="內容" /></${Field}>
    <div class="pp-holes"><${Btn} size="s" icon="plus" onClick=${() => insert()}>放一個空格</${Btn}><${Btn} size="s" kind="plain" onClick=${(e) => menu(e, AUTO_VARS.map((v) => ({ label: v.name, hint: v.sub, run: () => insert(v.name) })), { title: '自動填好的' })}>放今天、名字</${Btn}>${aiReady('write') && html`<${Btn} size="s" kind="plain" icon="sparkles" busy=${busy && !idea} disabled=${!d.body.trim()} onClick=${better}>請芝芝改好一點</${Btn}>`}<p>${list.length ? `用的時候會問：${list.map((h) => h.name).join('、')}。` : ''}{{語氣|輕鬆、正式}} 會變成可以選的，{{字數|300}} 會先填 300。</p></div>
    ${idea && html`<section class="pp-card pp-idea"><header><b>芝芝的建議</b><small>綠色是加的，劃掉的是拿掉的</small></header><${Diff} a=${d.body} b=${idea.text} />${idea.lost.length > 0 && html`<p class="pp-warn">少了「${idea.lost.map((h) => h.name).join('、')}」這個空格，套用後要自己補回去。</p>`}<footer class="pp-foot"><${Btn} onClick=${() => setIdea(null)}>不用</${Btn}><${Btn} kind="ai" onClick=${() => { put({ body: idea.text }); setNote(note || '芝芝改過'); setIdea(null); }}>套用</${Btn}></footer></section>`}
    ${media && html`<${Field} label="不要出現的"><${Area} rows=${2} value=${d.neg} onInput=${(neg) => put({ neg })} placeholder="文字、浮水印、多餘的手指" /></${Field}><${Field} label="參數"><${Input} value=${d.params} onInput=${(params) => put({ params })} placeholder="比例 {{比例|1:1、16:9}}，步數 30" /></${Field}>`}
    <div class="pp-two"><${Field} label="分類"><${Select} label="分類" value=${d.cat} options=${[...cats().map((c) => ({ v: c.id, label: c.name, icon: c.icon })), { v: '+', label: '新的分類', icon: 'plus' }]} onChange=${(cat) => (cat === '+' ? newCat() : put({ cat }))} /></${Field}>${!media && html`<${Field} label="送給誰"><${Select} label="送給誰" value=${d.persona} options=${[{ v: '', label: '現在的助手' }, ...personaList().map((x) => ({ v: x.id, label: x.title, icon: x.icon }))]} onChange=${(persona) => put({ persona })} /></${Field}>`}</div>
    <${Field} label="一句說明"><${Input} value=${d.desc} onInput=${(desc) => put({ desc: desc.slice(0, 200) })} placeholder="什麼時候用它" /></${Field}><${Field} label="標籤"><${TagField} value=${d.tags} onChange=${(tags) => put({ tags })} /></${Field}>
    ${!isNew && d.body !== p.body && html`<${Field} label="這次改了什麼" hint="寫在版本紀錄裡，之後好找"><${Input} value=${note} onInput=${setNote} placeholder="可以不寫" /></${Field}>`}</div></${Page}>`;
}

// ---------- 右邊：用 ----------
function Covers({ p }) {
  const list = p.covers || [], add = async () => { try { const l = await pickFiles({ accept: 'image/*', multiple: true }); if (!l?.length) return; const ids = []; for (const f of l) ids.push(await blobs.put(f, { name: f.name })); store.update(p.id, { covers: [...list, ...ids].slice(0, 12) }, { label: '放上成果' }); } catch (e) { fail(e); } };
  return html`<section class="pp-sec"><h2>做出來的樣子<${Btn} size="s" icon="image" onClick=${add}>放圖片</${Btn}></h2>${list.length ? html`<div class="pp-cov">${list.map((id) => html`<figure key=${id}><${Img} id=${id} /><${IconBtn} n="x" size="s" label="拿掉這張" onClick=${() => { store.update(p.id, { covers: list.filter((x) => x !== id) }, { label: '拿掉圖片' }); toast('拿掉了', { undo: true }); }} /></figure>`)}</div>` : html`<p class="pp-quiet">把用這份提示詞做出來的圖放在這裡，下次比較好挑。</p>`}</section>`;
}
function Use({ p }) {
  const [v, setV] = useState(() => valuesOf(p.id)), media = isMedia(p), change = (x) => { setV(x); keepValues(p.id, x); }, who = p.persona && personaRaw(p.persona), need = holes(...textsOf(p)).length;
  const main = media ? html`<${Btn} kind="primary" icon="copy" onClick=${() => usePrompt(p, v, 'copy')}>複製</${Btn}><${Btn} icon="message-circle" onClick=${() => usePrompt(p, v, 'ask')}>跟芝芝討論</${Btn}>` : html`<${Btn} kind="primary" icon="message-circle" onClick=${() => usePrompt(p, v, 'ask')}>送給${who ? who.title : '芝芝'}</${Btn}><${Btn} icon="copy" onClick=${() => usePrompt(p, v, 'copy')}>複製</${Btn}>`;
  return html`<div class="pp-use"><${Fill} key=${p.id} p=${p} values=${v} onChange=${change} /><section class="pp-card"><${Filled} text=${p.body} values=${v} />${media && p.neg && html`<div class="pp-neg"><small>不要出現</small><${Filled} text=${p.neg} values=${v} /></div>`}${media && p.params && html`<div class="pp-neg"><small>參數</small><${Filled} text=${p.params} values=${v} /></div>`}<footer class="pp-foot">${need > 0 && Object.values(v).some(Boolean) && html`<${Btn} kind="plain" onClick=${() => change({})}>清空</${Btn}>`}<span class="sp" />${main}</footer></section>${media && html`<${Covers} p=${p} />`}</div>`;
}
function Detail({ p, go }) {
  const pane = usePane(), tight = pane.size !== 'wide', [mode, setMode] = useState('use'), c = catOf(p.cat), up = pane.size === 'narrow' ? () => pane.go('#/prompts') : undefined;
  const drop = () => { store.remove(p.id, { label: `刪除「${p.title}」` }); pane.go('#/prompts'); toast(`「${p.title}」已移到垃圾桶`, { undo: true }); };
  const more = () => [tight && { label: p.fav ? '拿掉收藏' : '收藏', icon: 'star', run: () => store.update(p.id, { fav: !p.fav }, { label: p.fav ? '拿掉收藏' : '收藏提示詞' }) }, { label: '以前的版本', icon: 'history', run: () => sheet(({ close }) => html`<${Versions} p=${store.peek(p.id)} onBack=${close} />`, { title: '版本紀錄', sub: p.title, size: 'l' }) }, { label: '複製一份', icon: 'copy', run: () => { const o = createPrompt({ ...p, title: p.title + ' 2' }); go(o.id); toast('已複製', { undo: true }); } }, { label: '匯出', icon: 'download', hint: 'Markdown', run: () => exportOne(p) }, '-', { label: '刪除', icon: 'trash', danger: true, run: drop }];
  if (mode === 'edit') return html`<${Edit} title="改提示詞" p=${p} back=${() => setMode('use')} done=${() => setMode('use')} />`;
  // 平板的右半邊和手機差不多寬：標題小一點，收藏收進選單，字才放得下
  return html`<${Page} class=${cx('pp', tight && 'is-tight')} back=${up} more=${more} title=${html`<h1 class="pp-t"><${EditText} value=${p.title} onSave=${(title) => title && store.update(p.id, { title: title.slice(0, 80) }, { label: '改名' })} /></h1>`} actions=${html`${!tight && html`<${IconBtn} n="star" label=${p.fav ? '拿掉收藏' : '收藏'} on=${!!p.fav} class=${cx(p.fav && 'pp-fav')} onClick=${() => store.update(p.id, { fav: !p.fav }, { label: p.fav ? '拿掉收藏' : '收藏提示詞' })} />`}${tight ? html`<${IconBtn} n="pencil" label="修改" onClick=${() => setMode('edit')} />` : html`<${Btn} icon="pencil" onClick=${() => setMode('edit')}>修改</${Btn}>`}`}>
    <p class="pp-meta">${p.desc && html`<span class="pp-desc">${p.desc}</span>`}<span><${Icon} n=${c.icon} />${c.name}</span>${(p.tags || []).map((t) => html`<span key=${t}>#${t}</span>`)}${p.uses > 0 && html`<span>用過 ${p.uses} 次</span>`}${p.from && html`<span>來自 ${p.from}</span>`}</p><${Use} key=${p.id + p.version} p=${p} /></${Page}>`;
}

function Start({ go }) {
  return html`<${Page} title="提示詞庫" class="pp"><${Empty} icon="quotes" title="把好用的說法存起來" text="同樣的要求不用每次重打。空格留給會變的地方，用的時候填一填就送出去。" action=${html`<div class="pp-start"><${Btn} kind="primary" onClick=${() => { const l = addStarters(); toast(`放好 ${l.length} 份，不要的可以刪`, { undo: true }); go(l[0].id); }}>先放現成的 12 份</${Btn}><${Btn} onClick=${() => go('new')}>自己寫一份</${Btn}><${Btn} kind="plain" onClick=${() => newPrompt(go)}>匯入</${Btn}></div>`} /></${Page}>`;
}
export default function Prompts({ path = [] }) {
  const pane = usePane(), all = store.all('prompt'), id = path[0], narrow = pane.size === 'narrow', go = (x) => pane.go('#/prompts/' + x), sorted = useMemo(() => [...all].sort(byRecent), [all]), cur = id === 'new' ? null : id ? store.get(id) : narrow ? null : sorted[0];
  if (id === 'new') { const blank = html`<${Edit} isNew title="新的提示詞" p=${{}} back=${() => pane.go('#/prompts')} done=${(x) => pane.go('#/prompts' + (x ? '/' + x : ''))} />`; return all.length ? html`<${Duo} id="prompts" width=${320} open list=${html`<${Listing} all=${all} go=${go} />`} detail=${blank} />` : blank; }
  if (!all.length) return html`<${Start} go=${go} />`;
  const lost = html`<${Page} title="提示詞庫" class="pp" back=${narrow ? () => pane.go('#/prompts') : undefined}><${Empty} icon="quotes" title="找不到這份提示詞" text="可能已經刪掉了，垃圾桶裡 30 天內找得到。" action=${html`<${Btn} onClick=${() => pane.go('#/prompts')}>看全部</${Btn}>`} /></${Page}>`;
  return html`<${Duo} id="prompts" width=${320} open=${!!id} list=${html`<${Listing} all=${all} cur=${cur?.id} go=${go} />`} detail=${cur && !cur.deletedAt && cur.kind === 'prompt' ? html`<${Detail} key=${cur.id} p=${cur} go=${go} />` : lost} />`;
}
