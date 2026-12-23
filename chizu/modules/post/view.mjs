// 郵局：信箱、寫信、拆信
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { diffDays, today, dateOf } from '../../core/time.mjs';
import { ensureFont } from '../../core/fonts.mjs';
import { usePlace } from '../../ai/context.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Page, Btn, IconBtn, Empty, Section, List, Row, Img, menu, objectMenu, usePress, prompt, toast, pickObject, pickFiles, lightbox, reduced, useNow, cx } from '../../core/ui.mjs';
import { BlockView } from '../../editor/index.mjs';
import { arrivedAt, capsuleFrom, dayText, firstLine, open, peekInside, receive, tidy, toNote } from './letters.mjs';
import { Envelope, EnvelopeBack, Paper } from './art.mjs';
import { Write } from './write.mjs';

const leftOf = (l) => Math.max(1, diffDays(today(), dateOf(l.openAt)));
const fail = (e) => toast(e.message, { tone: 'bad' });
async function takeFile() { const [f] = await pickFiles({ accept: '.html,text/html' }); if (!f) return; try { receive(await f.text()); toast('放進信箱了', { undo: true }); } catch (e) { fail(e); } }
async function capsule(pane, at) { const n = await pickObject(at, { kinds: ['note'], title: '把哪一則筆記封起來' }); if (n) pane.go('#/post/write/' + capsuleFrom(n).id); }

function Letter({ l, now }) {
  const press = usePress((at) => menu(at, objectMenu(l, { hide: ['rename', 'dup', 'copy', 'tags', 'split', 'tab'] })));
  return html`<a class="po-a" href=${'#/post/' + l.id} ...${press}><${Envelope} l=${l} mark size=${now ? '' : 's'} /><span>${now ? html`<b>到了，拆開看看</b>` : l.to === 'friend' ? `${dayText(l.openAt)}打得開` : html`還有 <b>${leftOf(l).toLocaleString('en-US')}</b> 天`}</span></a>`;
}
function Home() {
  const pane = usePane(), clock = useNow(60000); useEffect(() => { tidy(); ensureFont('hand'); }, []); const all = store.all('letter'), here = all.filter((l) => arrivedAt(l, +clock)), way = all.filter((l) => l.state === 'sent' && !arrivedAt(l, +clock)).sort((a, b) => a.openAt.localeCompare(b.openAt)), read = all.filter((l) => l.state === 'open').sort((a, b) => (b.openedAt || '').localeCompare(a.openedAt || '')), drafts = all.filter((l) => l.state === 'draft');
  usePlace({ title: '郵局', ids: read.map((l) => l.id), text: () => `到了還沒拆 ${here.length} 封，在路上 ${way.length} 封，拆開過 ${read.length} 封。` });
  const more = (e) => [{ label: '把一則筆記封進時間膠囊', icon: 'package', run: () => capsule(pane, e) }, { label: '收進朋友寄來的信檔', icon: 'mailbox', run: takeFile }];
  return html`<${Page} title="郵局" class="po" more=${more()} foot=${html`<div class="po-foot"><${Btn} kind="primary" size="l" block icon="pen-line" onClick=${() => pane.go('#/post/write')}>寫一封信</${Btn}></div>`}>
    ${here.length > 0 && html`<div class="po-here">${here.map((l) => html`<${Letter} key=${l.id} l=${l} now />`)}</div>`}
    ${drafts.length > 0 && html`<${List} class="po-drafts">${drafts.map((l) => html`<${Row} key=${l.id} icon="pen-line" title=${l.capsule ? `膠囊：${l.capsule.title}` : firstLine(l.body) || '還沒寫字的信'} sub="寫到一半" onClick=${() => pane.go('#/post/write/' + l.id)} end=${html`<${IconBtn} n="trash" size="s" label="丟掉這封草稿" onClick=${() => { store.remove(l.id, { label: '丟掉草稿' }); toast('草稿丟掉了', { undo: true }); }} />`} />`)}</${List}>`}
    ${way.length > 0 && html`<${Section} title="在路上" note=${way.length + ' 封'}><div class="po-way">${way.map((l) => html`<${Letter} key=${l.id} l=${l} />`)}</div></${Section}>`}
    ${read.length > 0 && html`<${Section} title="拆開過的"><${List}>${read.map((l) => html`<${Row} key=${l.id} icon="mail-open" title=${l.capsule?.title || firstLine(l.body) || '一封信'} sub=${`${l.from ? l.from + '・' : ''}${dayText(l.sentAt)}寄`} href=${'#/post/' + l.id} />`)}</${List}></${Section}>`}
    ${!all.length && html`<${Empty} art=${html`<div class="po-empty"><${Envelope} l=${{ paper: 'line', stamp: 'moon' }} /></div>`} title="寫給以後的自己" text="封起來以後，到那天才打得開。" />`}
  </${Page}>`;
}

// 還在路上：只看得到信封
const Waiting = ({ l }) => html`<div class="po-wait"><${Envelope} l=${l} mark /><p class="po-big">${l.to === 'friend' ? html`<b>${dayText(l.openAt)}</b><span>打得開</span>` : html`<span>還有</span><b>${leftOf(l).toLocaleString('en-US')}</b><span>天</span>`}</p><p class="po-say">${l.to === 'friend' ? '信檔交給對方，到那天用瀏覽器打開就看得到。' : '內容已經加密，到那天之前在這裡拆不開，你和芝芝也一樣。忘了也沒關係，那天早上會提醒你。'}</p>${l.to === 'friend' && html`<${Btn} icon="download" onClick=${async () => (await import('./gift.mjs')).handOver(l)}>再存一次信檔</${Btn}>`}</div>`;
function Arrived({ l }) {
  const [go, setGo] = useState(false);
  const tear = async () => {
    let pass = ''; if (l.sealed.pass) { pass = await prompt({ title: '通關密語', text: '寄信的人有另外告訴你一句話。', ok: '拆開' }); if (!pass) return; }
    try { const inside = await peekInside(l, pass); setGo(true); await new Promise((r) => setTimeout(r, reduced.value ? 0 : 1250)); await open(l.id, pass, inside); } catch (e) { setGo(false); toast(e.code === 'early' ? '這台裝置的日期好像比實際快，還沒到打開的日子' : e.message, { tone: 'bad' }); }
  };
  return html`<div class="po-wait"><button type="button" class="po-tear" onClick=${tear} disabled=${go} aria-label="拆開這封信"><${EnvelopeBack} l=${l} opening=${go} /></button><p class="po-say">${l.from ? `${l.from}在 ${dayText(l.sentAt)}寄給你的` : `你在 ${dayText(l.sentAt)}寄出的`}</p><${Btn} kind="primary" size="l" busy=${go} onClick=${tear}>拆開</${Btn}></div>`;
}
function Opened({ l }) {
  const pane = usePane(), save = () => { const n = toNote(l); toast('放進筆記了', { undo: true }); pane.go('#/notes/' + n.id); };
  return html`<div class="po-read"><${Paper} l=${l}><div class="po-text">${l.body}</div>${l.capsule && html`<div class="po-cap"><h2>${l.capsule.title}</h2><${BlockView} blocks=${l.capsule.blocks} /></div>`}${l.photos?.length > 0 && html`<div class="po-pics">${l.photos.map((p, i) => html`<button type="button" key=${p} aria-label="放大照片" onClick=${() => lightbox(l.photos.map((blobId) => ({ blobId })), i)}><${Img} id=${p} alt="信裡的照片" /></button>`)}</div>`}<p class="po-date">${dayText(l.sentAt)}</p></${Paper}>
    <div class="po-acts"><${Btn} icon="pen-line" onClick=${() => { const n = store.create('letter', { replyTo: l.id, links: [{ to: l.id, rel: '回信' }] }, { undo: false }); pane.go('#/post/write/' + n.id); }}>回一封</${Btn}><${Btn} icon="notebook-text" onClick=${save}>${l.capsule ? '放回筆記' : '存成筆記'}</${Btn}></div></div>`;
}
function One({ id }) {
  const l = store.get(id), clock = useNow(60000); useEffect(() => { ensureFont('hand'); if (l?.face) ensureFont(l.face); }, [l?.face]);
  usePlace(l?.state === 'open' ? { title: titleOf(l), ids: [id] } : { title: '一封信', ids: [] });
  if (!l || l.deletedAt) return html`<${Page} title="郵局" back><${Empty} icon="mailbox" title="這封信不在信箱裡" text="可能已經移到垃圾桶。" action=${html`<a class="cz-btn is-soft" href="#/post"><span>回信箱</span></a>`} /></${Page}>`;
  const kind = l.state === 'open' ? 'open' : arrivedAt(l, +clock) ? 'here' : 'way';
  return html`<${Page} title="" back class=${cx('po po-one', 'is-' + kind)} more=${objectMenu(l, { hide: ['rename', 'dup', 'copy', ...(kind === 'open' ? [] : ['tags', 'link'])] })}>${kind === 'open' ? html`<${Opened} l=${l} />` : kind === 'here' ? html`<${Arrived} l=${l} />` : html`<${Waiting} l=${l} />`}</${Page}>`;
}
export default function Post({ path }) {
  if (path[0] === 'write') return html`<${Write} key=${path[1] || 'new'} id=${path[1]} />`;
  return path[0] ? html`<${One} key=${path[0]} id=${path[0]} />` : html`<${Home} />`;
}
