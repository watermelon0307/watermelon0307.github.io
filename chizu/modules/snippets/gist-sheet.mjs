// Gist 的兩個對話框：拿進來、放上去。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { sheet, toast, copyText, useAsync, Btn, Field, Input, Options, Note, Search, List, Row, Spinner } from '../../core/ui.mjs';
import { hub, gistId, readGist, myGists, fromGist, sendGist } from './gist.mjs';
import { createSnippet, bodyOf, isSet, langFor } from './data.mjs';
import { keysIn, hideKeys } from './danger.mjs';
import { fileName } from './make.mjs';
import { loadStyle } from './style.mjs';
import { langExt } from '../../editor/blocks/tokens.mjs';

const CONNECT = '#/agents/connect/github';
export const Oops = ({ e }) => html`<${Note} tone="bad" icon="circle-alert"><b>${e.message}</b>${e.steps?.length > 0 && html`<br />${e.steps.join('。')}。`}</${Note}>`;
const Link = ({ close, text }) => html`<${Row} icon="plug" title="接上 GitHub" sub=${text} onClick=${() => { close(); go(CONNECT); }} />`;

function Import({ close }) {
  const [url, setUrl] = useState(''), [q, setQ] = useState(''), [busy, setBusy] = useState(''), [bad, setBad] = useState(null), on = hub(), [list, err] = useAsync(() => myGists(), [on?.id]);
  const take = async (ref) => { setBusy(ref); setBad(null); try { const got = fromGist(await readGist(ref)); if (!got.length) throw new Error('這份 Gist 裡沒有文字檔。'); const have = new Map(store.all('snippet').filter((s) => s.gist?.id).map((s) => [s.gist.id + s.gist.file, s])), made = store.tx('從 Gist 匯入', () => got.map((d) => { const old = have.get(d.gist.id + d.gist.file); return old ? store.update(old.id, d) && old : createSnippet(d); })); close(); toast(`拿進來 ${made.length} 份`, { undo: true }); go('#/snippets/' + made[0].id); } catch (e) { setBad(e); setBusy(''); } };
  const names = (g) => Object.keys(g.files || {}), show = (list || []).filter((g) => !q || `${g.description} ${names(g).join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  return html`<div class="cz-form sn-gist"><${Field} label="Gist 網址"><${Input} value=${url} icon="link" clear inputmode="url" placeholder="gist.github.com/…" onInput=${(v) => { setUrl(v); setBad(null); }} onEnter=${() => gistId(url) && take(url)} /></${Field}>${bad && html`<${Oops} e=${bad} />`}<${Btn} kind="primary" size="l" block busy=${busy === url && !!url} disabled=${!url.trim() || !!busy} onClick=${() => take(url)}>拿進來</${Btn}>
    ${!on ? html`<${Link} close=${close} text="接上之後可以直接挑自己的 Gist" />` : html`<section><h3>我的 Gist</h3>${err ? html`<${Oops} e=${err} />` : !list ? html`<${Spinner} />` : !list.length ? html`<p class="sn-hint">帳號裡還沒有 Gist。</p>` : html`${list.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找名稱" />`}<${List}>${show.slice(0, 60).map((g) => html`<${Row} key=${g.id} icon=${g.public ? 'globe' : 'lock'} title=${g.description || names(g)[0]} sub=${`${names(g).slice(0, 3).join('、')}${names(g).length > 3 ? ` 等 ${names(g).length} 個檔案` : ''}`} meta=${busy === g.id ? '拿取中…' : fmtAgo(g.updated_at)} onClick=${() => !busy && take(g.id)} />`)}</${List}>`}</section>`}</div>`;
}
export async function openImport() { await loadStyle(); return sheet(({ close }) => html`<${Import} close=${close} />`, { title: '從 Gist 拿進來', size: 'm' }); }

const nameOf = (s) => s.gist?.file || (/^[\w.-]+$/.test(s.title) ? fileName(s) : `snippet.${isSet(s) ? 'sh' : langExt(s.lang || langFor(s.code))}`);
function Send({ s, close }) {
  const old = s.gist, [file, setFile] = useState(nameOf(s)), [open, setOpen] = useState(!!old?.open), [busy, setBusy] = useState(false), [bad, setBad] = useState(null), [done, setDone] = useState(null), code = bodyOf(s), keys = keysIn(code), [hide, setHide] = useState(true), on = hub();
  if (!on) return html`<div class="cz-form"><${Link} close=${close} text="貼上一組權杖，帳號權限要開 Gists" /></div>`;
  const send = async () => { setBusy(true); setBad(null); try { const gist = await sendGist(s, { file, open, code: hide ? hideKeys(code) : code }); store.update(s.id, { gist }, { undo: false, keepTime: true }); setDone(gist); } catch (e) { setBad(e); } setBusy(false); };
  if (done) return html`<div class="cz-form"><${Input} value=${done.url} readOnly aria-label="網址" /><${Btn} kind="primary" size="l" block icon="copy" onClick=${async () => { if (await copyText(done.url)) { toast('網址複製好了', { icon: 'check' }); close(); } }}>複製網址</${Btn}><${Btn} size="l" block icon="arrow-square-out" onClick=${() => window.open(done.url, '_blank', 'noopener')}>打開網頁</${Btn}></div>`;
  return html`<div class="cz-form"><${Field} label="檔名"><${Input} value=${file} spellcheck=${false} onInput=${setFile} /></${Field}>
    ${!old && html`<${Field} label="誰看得到"><${Options} label="誰看得到" cols=${2} value=${open ? 'open' : 'link'} onChange=${(v) => setOpen(v === 'open')} options=${[{ v: 'link', label: '有網址的人', icon: 'link', sub: '搜尋不到' }, { v: 'open', label: '所有人', icon: 'globe', sub: '會出現在個人頁' }]} /></${Field}>`}
    ${keys.length > 0 && html`<${Note} tone="warn" icon="key-round" action=${html`<${Btn} size="s" onClick=${() => setHide(!hide)}>${hide ? '照原樣放' : '換成空格'}</${Btn}>`}>${hide ? '裡面的金鑰會換成空格再放上去' : '金鑰會直接放上去，看得到的人都能用'}</${Note}>`}${bad && html`<${Oops} e=${bad} />`}
    <${Btn} kind="primary" size="l" block busy=${busy} disabled=${!file.trim()} onClick=${send}>${old ? '更新' : '放上去'}</${Btn}></div>`;
}
export async function openSend(id) { await loadStyle(); return sheet(({ close }) => html`<${Send} s=${store.peek(id)} close=${close} />`, { title: store.peek(id)?.gist ? '更新 Gist' : '放上 Gist', sub: store.peek(id)?.title, size: 's' }); }
