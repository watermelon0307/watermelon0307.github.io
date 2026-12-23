// 提示詞的新增與匯入：空白、貼上、檔案、網址、現成的幾份。匯入前先給人看找到什麼，也幫忙把 [主題] 這種空格換成可以填的。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { sheet, prompt, toast, pickFiles, download, Btn, Row, List, Area, Check, Clamp, Field, Toggle, loadCSS } from '../../core/ui.mjs';
import { parsePrompts, createPrompt, looseHoles, tighten, toJSON, toMarkdown, catOf } from './logic.mjs';
import { STARTERS } from './starters.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const fail = (e) => { console.warn(e); toast(e.message || '沒有成功', { tone: 'bad' }); };
const same = (d) => store.all('prompt').some((p) => p.body.trim() === d.body.trim());
function Review({ found, from, close, done }) {
  const [off, setOff] = useState(() => found.map((d, i) => (same(d) ? i : -1)).filter((i) => i >= 0)), loose = [...new Set(found.flatMap((d) => looseHoles(d.body)))], [fix, setFix] = useState(loose.length > 0), take = found.filter((_, i) => !off.includes(i)), many = found.length > 1, shown = found.slice(0, 60);
  const add = () => { const made = store.tx(take.length === 1 ? `匯入「${take[0].title}」` : `匯入 ${take.length} 份提示詞`, () => take.map((d) => createPrompt({ ...d, ...(fix ? { body: tighten(d.body), neg: d.neg && tighten(d.neg) } : {}), from }))); close(); toast(made.length === 1 ? `「${made[0].title}」加進來了` : `加了 ${made.length} 份`, { undo: true }); done(made[0].id); };
  return html`<div class="pp-pick">${loose.length > 0 && html`<${Field} row label="把空格換成可以填的" hint=${loose.slice(0, 6).join('、') + (loose.length > 6 ? ` 等 ${loose.length} 個` : '')}><${Toggle} on=${fix} label="換成可以填的空格" onChange=${setFix} /></${Field}>`}
    ${many && html`<div class="pp-pick-a"><${Check} on=${!off.length} label="全選" onChange=${(on) => setOff(on ? [] : found.map((_, i) => i))} /><span>選了 ${take.length} 份，共 ${found.length} 份</span></div>`}
    <ul class="pp-found">${shown.map((d, i) => html`<li key=${i}>${many && html`<${Check} on=${!off.includes(i)} label=${`加入「${d.title}」`} onChange=${(on) => setOff(on ? off.filter((x) => x !== i) : [...off, i])} />`}<div><b>${d.title}</b><small>${catOf(d.cat).name}${same(d) ? '，已經有一樣的' : ''}</small><${Clamp} lines=${many ? 2 : 12}><p class="pp-text">${fix ? tighten(d.body) : d.body}</p></${Clamp}></div></li>`)}</ul>${found.length > 60 && html`<p class="cz-dim">後面還有 ${found.length - 60} 份，沒有列出來，會一起加入。</p>`}
    <footer class="pp-foot"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!take.length} onClick=${add}>加入${many ? ` ${take.length} 份` : ''}</${Btn}></footer></div>`;
}
const review = (found, from, done) => { if (!found.length) throw new Error('裡面沒有看到提示詞'); return sheet(({ close }) => html`<${Review} found=${found} from=${from} close=${close} done=${done} />`, { title: found.length > 1 ? `找到 ${found.length} 份` : '加入這一份', size: 'm' }); };
export async function importFiles(done, given) {
  try { const l = given || await pickFiles({ accept: '.md,.markdown,.txt,.json,.csv', multiple: true }); if (!l?.length) return; const out = []; for (const f of l) { if (f.size > 5e6) throw new Error(`「${f.name}」太大了，超過 5 MB`); out.push(...parsePrompts(await f.text(), f.name)); } review(out, l.length > 1 ? `${l.length} 個檔案` : l[0].name, done); } catch (e) { fail(e); }
}
const raw = (u) => u.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\//, 'https://raw.githubusercontent.com/$1/').replace(/^https:\/\/gist\.github\.com\/([^/]+\/[0-9a-f]+)\/?$/, 'https://gist.githubusercontent.com/$1/raw');
export async function readUrl(text) {
  let u; try { u = new URL(raw(String(text).trim())); } catch { throw new Error('網址不完整，要從 https 開始'); } if (u.protocol !== 'https:') throw new Error('只能從 https 網址匯入');
  const r = await fetch(u, { credentials: 'omit' }).catch(() => { throw new Error('讀不到那個網址，可能不允許別的網站讀取。把內容複製起來，用「貼上」就可以'); }); if (!r.ok) throw new Error(`那個網址回了 ${r.status}，確認它是公開的`);
  const t = (await r.text()).slice(0, 5e6); if (!/^\s*<(!doctype|html)/i.test(t)) return { text: t, name: decodeURIComponent(u.pathname.split('/').pop() || ''), host: u.host };
  // 一般網頁：抓出正文，標題留著當名稱
  const d = new DOMParser().parseFromString(t, 'text/html'); d.querySelectorAll('script,style,nav,header,footer,aside,noscript').forEach((x) => x.remove()); const main = d.querySelector('article,main') || d.body, body = [...main.querySelectorAll('p,li,pre,h1,h2,h3,blockquote')].filter((x) => !x.querySelector('p,li,pre')).map((x) => x.textContent.trim()).filter(Boolean).join('\n\n');
  if (body.length < 10) throw new Error('那一頁沒有可以讀的文字，把內容複製起來，用「貼上」就可以'); return { text: body, name: d.title || '', host: u.host };
}
export async function importUrl(done) { const t = await prompt({ title: '從網址匯入', text: 'GitHub、Gist 上的檔案，或一般網頁都可以。', placeholder: 'https://…', ok: '讀取' }); if (!t) return; try { const r = await readUrl(t), l = parsePrompts(r.text, r.name); if (l.length === 1 && r.name) l[0].title = r.name.replace(/\.[^.]+$/, '').slice(0, 60); review(l, r.host, done); } catch (e) { fail(e); } }
function Paste({ close, done }) { const [t, set] = useState(''); return html`<div class="pp-pick"><${Area} rows=${10} max=${420} value=${t} onInput=${set} placeholder="貼上一份提示詞；一次很多份的話，每份前面用「# 名稱」分開" aria-label="提示詞" /><footer class="pp-foot"><${Btn} kind="primary" disabled=${!t.trim()} onClick=${() => { try { const l = parsePrompts(t); close(); review(l, '', done); } catch (e) { fail(e); } }}>下一步</${Btn}></footer></div>`; }
export const importText = (done) => sheet(({ close }) => html`<${Paste} close=${close} done=${done} />`, { title: '貼上提示詞', size: 'm' });
function Ready({ close, done }) {
  const [on, setOn] = useState([]), list = STARTERS.filter((d) => !same(d)), flip = (i) => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i]);
  return html`<div class="pp-pick"><ul class="pp-found">${list.map((d, i) => html`<li key=${d.title}><${Check} on=${on.includes(i)} label=${`加入「${d.title}」`} onChange=${() => flip(i)} /><button type="button" onClick=${() => flip(i)}><b>${d.title}</b><small>${catOf(d.cat).name}・${d.desc}</small></button></li>`)}</ul>${!list.length && html`<p class="pp-quiet">全部都加過了。</p>`}
    <footer class="pp-foot">${list.length > 0 && html`<${Btn} kind="plain" onClick=${() => setOn(on.length === list.length ? [] : list.map((_, i) => i))}>${on.length === list.length ? '都不選' : '全選'}</${Btn}>`}<span class="sp" /><${Btn} kind="primary" disabled=${!on.length} onClick=${() => { const made = addStarters(on.map((i) => list[i])); close(); toast(`加了 ${made.length} 份`, { undo: true }); done(made[0].id); }}>加入${on.length ? ` ${on.length} 份` : ''}</${Btn}></footer></div>`;
}
export const addStarters = (list = STARTERS) => store.tx(`加入 ${list.length} 份提示詞`, () => list.map((d) => createPrompt(d)));
export const pickReady = (done) => sheet(({ close }) => html`<${Ready} close=${close} done=${done} />`, { title: '現成的提示詞', sub: '加進來就是你的，隨時可以改', size: 'm' });
export const newPrompt = (done) => sheet(({ close }) => { const then = (f) => () => { close(); f(done); }; return html`<${List}><${Row} icon="pencil-line" title="自己寫一份" onClick=${() => { close(); done('new'); }} /><${Row} icon="quotes" title="挑現成的" sub=${`${STARTERS.length} 份，寫作、學習、圖像、影片都有`} onClick=${then(pickReady)} /><${Row} icon="text" title="貼上" sub="一次很多份也可以" onClick=${then(importText)} /><${Row} icon="upload" title="匯入檔案" sub="Markdown、文字、JSON、CSV" onClick=${then((d) => importFiles(d))} /><${Row} icon="link" title="從網址" sub="GitHub、Gist 或一般網頁" onClick=${then(importUrl)} /></${List}>`; }, { title: '加提示詞', size: 's' });
export const exportOne = (p) => { download(toMarkdown(p), `${p.title.replace(/[\\/:*?"<>|\n]+/g, ' ')}.md`, 'text/markdown'); toast('已匯出'); };
export const exportAll = (list) => { download(toJSON(list), `提示詞庫 ${today()}.json`, 'application/json'); toast(`匯出 ${list.length} 份`); };
