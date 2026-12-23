// 日曆的匯入與同步：上面是已經加進來的日曆和狀態，下面是加入與匯出。連帳號的事交給「應用連接」。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf } from '../../../core/registry.mjs';
import { go } from '../../../core/router.mjs';
import { connectionsFor, connection, relayUrl } from '../../../connect/index.mjs';
import { sheet, Btn, IconBtn, Icon, Row, List, Field, Input, Seg, Check, Note, ColorDots, menu, dialog, toast, Spinner, useNow } from '../../../core/ui.mjs';
import { fmtDuration, diffMinutes, nowISO } from '../../../core/time.mjs';
import { openExtra } from '../open.mjs';
import { sayWhen, sayRepeat } from '../create/words.mjs';
import { links, addLink, dropLink, syncOne, settleConflict, waiting, doneText } from './run.mjs';

const SHEET = { title: '日曆的匯入與同步', size: 'm' }, NAMES = [['#A9CBE0', '海藍'], ['#F2B8B0', '草莓'], ['#B9D3A4', '抹茶'], ['#C9B8E0', '芋頭'], ['#F0CF8E', '起司'], ['#D8B798', '焦糖'], ['#C9C5BC', '石灰']], COLORS = NAMES.map((c) => c[0]);
export const sync = (args = {}) => sheet(({ close }) => html`<${Page} args=${args} close=${close} />`, SHEET).done;
const ago = (iso) => { const m = diffMinutes(iso, nowISO()); return m < 1 ? '剛剛更新' : `${fmtDuration(m >= 1440 ? Math.floor(m / 1440) * 1440 : m >= 60 ? Math.floor(m / 60) * 60 : m)}前更新`; };
const sideName = (l) => ({ gcal: 'Google 日曆', caldav: connection(l.connId)?.name || 'CalDAV', feed: '訂閱網址' }[l.service]);

function Page({ args, close }) {
  useNow(60000); const [view, setView] = useState(args.view || null), list = links();
  if (view === 'feed') return html`<${AddFeed} url=${args.url} back=${() => setView(null)} />`; if (view === 'account') return html`<${AddAccount} back=${() => setView(null)} close=${close} />`;
  const out = (kind) => () => { close(); openExtra(kind); };
  return html`<div class="cm-panel">${list.length > 0 && html`<div class="cm-links">${list.map((l) => html`<${LinkRow} key=${l.id} link=${l} />`)}</div>`}
    <section class="cm-sec"><h4>加入日曆</h4><${List}><${Row} icon="rss" title="訂閱網址" sub="學校、公司、Outlook、Apple 公開的日曆，會自動更新" onClick=${() => setView('feed')} /><${Row} icon="calendar-sync" title="Google 日曆、CalDAV" sub="兩邊互相更新；iCloud、Nextcloud、群暉都用 CalDAV" onClick=${() => setView('account')} /><${Row} icon="file-up" title="匯入 .ics 檔" sub="加進來一次，之後不會跟著變" onClick=${out('import')} /></${List}></section>
    <section class="cm-sec"><h4>帶出去</h4><${List}><${Row} icon="file-down" title="匯出 .ics 檔" sub="加進手機行事曆，芝芝關著也會響" onClick=${out('export')} /></${List}></section></div>`;
}

function LinkRow({ link: l }) {
  const [busy, setBusy] = useState(false), [wait, setWait] = useState(0), cal = store.get(l.calendarId), name = titleOf(cal) || l.remote?.name || '日曆', n = store.where('event', (e) => e.calendarId === l.calendarId).length;
  useEffect(() => { let on = true; waiting(l).then((x) => on && setWait(x)); return () => { on = false; }; }, [l.at, n]);
  const go1 = async (force) => { setBusy(true); try { const r = await syncOne(l.id, { force }); if (!r.busy) toast(`「${name}」${doneText(r)}`, { icon: 'circle-check' }); } catch { /* 原因寫在下面 */ } setBusy(false); };
  const more = (e) => menu(e.currentTarget, [{ label: '現在更新', icon: 'refresh-cw', run: () => go1() }, { label: '換顏色', icon: 'palette', run: async () => { await dialog(({ close }) => html`<div class="cm-ask"><h3>「${name}」的顏色</h3><${ColorDots} value=${cal?.color} colors=${NAMES} onChange=${(color) => { store.update(l.calendarId, { color }, { label: '換日曆顏色' }); close(); }} /></div>`, { title: '換顏色', bare: true }).done; } },
    l.service === 'feed' && { label: '複製網址', icon: 'copy', run: () => navigator.clipboard?.writeText(l.url).then(() => toast('已複製')) }, '-', { label: '中斷，日程留著', icon: 'unplug', run: async () => { await dropLink(l.id, { keep: true }); toast(`「${name}」不再更新，日程還在`); } }, { label: '中斷，日程一起移除', icon: 'trash-2', danger: true, run: async () => { await dropLink(l.id, { keep: false }); toast(`「${name}」已移除`, { undo: true }); } }]);
  const state = busy ? '正在更新' : l.error ? '沒有更新成功' : l.at ? ago(l.at) : '還沒更新過';
  return html`<div class="cm-link"><i style=${{ background: cal?.color }} /><div><b>${name}</b><small>${sideName(l)}・${n} 個・${state}${wait > 0 && l.at ? `・${wait} 筆等著送出` : ''}${l.twoWay ? '' : '・只讀進來'}</small></div>${busy ? html`<${Spinner} />` : html`<${IconBtn} n="refresh-cw" label=${`更新「${name}」`} onClick=${() => go1()} />`}<${IconBtn} n="ellipsis" label=${`「${name}」的更多動作`} onClick=${more} />
    ${l.error && html`<${Note} tone="warn">${l.error.message}${l.error.steps?.length > 0 && html`<br />${l.error.steps.join('；')}`}${l.error.code === 'lost' && html`<br /><${Btn} size="s" onClick=${() => go1(true)}>照對方的更新</${Btn}>`}${l.error.code === 'cors' && !relayUrl() && html`<br /><${Btn} size="s" onClick=${() => go('#/flow/connect/relay')}>設定自己的轉接</${Btn}>`}</${Note}>`}
    ${l.hold > 0 && html`<${Note} tone="warn">這裡一次刪了 ${l.hold} 個，先沒有刪掉對方的。<br /><${Btn} size="s" onClick=${() => go1(true)}>對方的也刪掉</${Btn}></${Note}>`}${l.conflicts?.length > 0 && html`<button type="button" class="cm-link-c" onClick=${() => compare(l.id)}><${Icon} n="git-compare" /><span>${l.conflicts.length} 個兩邊都改過，要選留哪個</span><${Icon} n="chevron-right" /></button>`}</div>`;
}

// ---------- 訂閱網址 ----------
function AddFeed({ url: u0 = '', back }) {
  const [url, setUrl] = useState(u0), [got, setGot] = useState(null), [err, setErr] = useState(null), [busy, setBusy] = useState(false), [name, setName] = useState(''), [color, setColor] = useState(COLORS[links().length % COLORS.length]);
  const look = async () => { setBusy(true); setErr(null); try { const { readFeed } = await import('./feed.mjs'), r = await readFeed(url); setGot(r); setName(r.name || '訂閱的日曆'); } catch (e) { setErr(e); } setBusy(false); };
  const add = async () => { const { cleanFeed } = await import('./feed.mjs'), l = addLink({ service: 'feed', url: cleanFeed(url), remote: { id: url, name }, name: name.trim() || '訂閱的日曆', color }); setBusy(true); try { const r = await syncOne(l.id); toast(`已加入 ${r.added} 個日程，之後會自動更新`, { icon: 'calendar-check' }); } catch (e) { toast(e.message, { tone: 'bad' }); } back(); };
  return html`<div class="cm-panel"><button type="button" class="cm-back" onClick=${back}><${Icon} n="chevron-left" />返回</button>
    <${Field} label="日曆的網址" hint=${got ? '' : 'Google：設定 → 整合日曆 → iCal 格式的私人網址。Outlook：共用日曆 → 發布 → ICS。Apple：公開日曆 → 分享連結。'} error=${err?.message}><${Input} auto type="url" inputmode="url" value=${url} placeholder="https:// 或 webcal://" onInput=${(v) => { setUrl(v); setGot(null); setErr(null); }} onEnter=${look} /></${Field}>
    ${err?.steps?.length > 0 && html`<${Note}>${err.steps.map((s) => html`<div key=${s}>${s}</div>`)}${err.code === 'cors' && html`<div class="cz-chips cm-gap"><${Btn} size="s" onClick=${() => go('#/flow/connect/relay')}>設定自己的轉接</${Btn}><${Btn} size="s" onClick=${() => openExtra('import')}>改用匯入檔案</${Btn}></div>`}</${Note}>`}
    ${got && html`<p class="cm-ok"><${Icon} n="circle-check" />找到 ${got.events.length} 個日程</p><${Field} label="名稱"><${Input} value=${name} onInput=${setName} /></${Field}><${Field} label="顏色"><${ColorDots} value=${color} colors=${NAMES} onChange=${setColor} /></${Field}>`}
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!url.trim()} onClick=${got ? add : look}>${got ? '加入這個日曆' : '看看讀不讀得到'}</${Btn}></footer></div>`;
}

// ---------- Google、CalDAV ----------
const canSend = (c) => ['create', 'update', 'delete'].every((x) => c.allow?.includes(x)) || (c.service === 'caldav' && c.allow?.includes('create') && c.allow?.includes('update'));
function AddAccount({ back, close }) {
  const conns = connectionsFor({ can: 'calendar' }), [id, setId] = useState(conns[0]?.id), [list, setList] = useState(null), [err, setErr] = useState(null), [on, setOn] = useState([]), [way, setWay] = useState('read'), [busy, setBusy] = useState(false), c = conns.find((x) => x.id === id);
  useEffect(() => { let live = true; setList(null); setErr(null); setOn([]); if (!c) return undefined; import(c.service === 'gcal' ? './google.mjs' : './caldav.mjs').then((m) => m.calendars(c.id)).then((l) => { if (live) setList(l.filter((x) => !links().some((k) => k.connId === c.id && k.remote.id === x.id))); }, (e) => live && setErr(e)); return () => { live = false; }; }, [id]);
  if (!conns.length) return html`<div class="cm-panel"><button type="button" class="cm-back" onClick=${back}><${Icon} n="chevron-left" />返回</button><p class="cm-lead">先在「應用連接」連好帳號，再回來選要同步哪些日曆。</p><${List}><${Row} icon="calendar-sync" title="Google 日曆" sub="要用自己申請的 Client ID，第一次大約十分鐘" onClick=${() => { close(); go('#/flow/connect'); }} /><${Row} icon="calendar-sync" title="CalDAV 行事曆" sub="Nextcloud、群暉、Fastmail；iCloud 需要自己的轉接" onClick=${() => { close(); go('#/flow/connect'); }} /></${List}><p class="cm-tip">不想設定帳號的話，用「訂閱網址」最快，只是不能從這裡改回去。</p></div>`;
  const pick = (list || []).filter((x) => on.includes(x.id)), two = way === 'both', add = async () => { setBusy(true); let n = 0; for (const x of pick) { const l = addLink({ service: c.service, connId: c.id, remote: { id: x.id, name: x.name }, name: x.name, color: x.color || COLORS[links().length % COLORS.length], twoWay: two && x.write }); try { n += (await syncOne(l.id)).added; } catch (e) { toast(`「${x.name}」${e.message}`, { tone: 'bad' }); } } setBusy(false); if (n) toast(`已加入 ${n} 個日程`, { icon: 'calendar-check' }); back(); };
  return html`<div class="cm-panel"><button type="button" class="cm-back" onClick=${back}><${Icon} n="chevron-left" />返回</button>${conns.length > 1 && html`<${Seg} block label="哪個帳號" value=${id} onChange=${setId} options=${conns.map((x) => ({ v: x.id, label: x.name }))} />`}
    ${err ? html`<${Note} tone="warn">${err.message}${(err.steps || []).map((s) => html`<div key=${s}>${s}</div>`)}</${Note}>` : !list ? html`<div class="cm-wait"><${Spinner} />正在看有哪些日曆</div>` : !list.length ? html`<p class="cm-none">這個帳號的日曆都已經加進來了。</p>` : html`<div class="cm-many">${list.map((x) => html`<label key=${x.id} class="cm-one is-2"><${Check} on=${on.includes(x.id)} label=${x.name} onChange=${(v) => setOn(v ? [...on, x.id] : on.filter((y) => y !== x.id))} /><span><b>${x.name}</b>${!x.write && html`<small>對方只開放讀</small>`}</span></label>`)}</div>
    <${Field} label="怎麼同步" hint=${!canSend(c) ? '要從這裡改到對方，先在應用連接打開這個帳號的「建立、修改、刪除」' : two ? '這裡新增、修改、刪除的，也會改到對方那邊' : '對方改了這裡會跟著變；這裡不能改'}><${Seg} block label="怎麼同步" value=${way} onChange=${setWay} options=${[{ v: 'read', label: '只讀進來' }, { v: 'both', label: '兩邊互相更新', disabled: !canSend(c) }]} /></${Field}>`}
    <footer class="cm-foot"><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!pick.length || (two && !canSend(c))} onClick=${add}>${pick.length ? `加入 ${pick.length} 個日曆` : '勾選要加入的'}</${Btn}></footer></div>`;
}

// ---------- 兩邊都改過 ----------
export const compare = (linkId) => sheet(({ close }) => html`<${Compare} id=${linkId} close=${close} />`, { title: '兩邊都改過', sub: '選要留哪一個', size: 'm' }).done;
const facts = (e) => [e.title || '未命名', sayWhen(e) + (e.recurrence ? `・${sayRepeat(e.recurrence)}` : ''), e.location || '', (e.description || '').slice(0, 200)];
function Compare({ id, close }) {
  const l = links().find((x) => x.id === id), list = l?.conflicts || [], c = list[0], mine = c && store.get(c.id); useEffect(() => { if (!list.length) { close(); syncOne(id).catch(() => {}); } }, [list.length]); if (!c || !mine) return null;
  const a = facts(mine), b = c.deleted ? null : facts({ ...mine, ...c.event }), done = (how) => settleConflict(id, c.rid, how), Side = ({ title, x, other, how }) => html`<section class="cm-side1"><h4>${title}</h4>${x ? html`<b class=${x[0] !== other?.[0] ? 'is-diff' : ''}>${x[0]}</b>${x.slice(1).map((t, i) => t && html`<p key=${i} class=${t !== other?.[i + 1] ? 'is-diff' : ''}>${t}</p>`)}` : html`<p>已經刪掉了</p>`}<${Btn} block onClick=${() => done(how)}>${x ? '留這個' : '照對方，刪掉'}</${Btn}></section>`;
  return html`<div class="cm-panel"><div class="cm-both"><${Side} title="芝芝裡的" x=${a} other=${b} how="mine" /><${Side} title=${sideName(l)} x=${b} other=${a} how="theirs" /></div>${!c.deleted && html`<${Btn} kind="plain" onClick=${() => done('both')}>兩個都留</${Btn}>`}${list.length > 1 && html`<p class="cm-tip">還有 ${list.length - 1} 個。</p>`}</div>`;
}
