// 一個外掛的詳細頁：真的預覽、它可以做什麼、設定、做過什麼。裝好之後主要按鈕換成「下一步」。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtDate, fmtAgo } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { secretsSig, secrets } from '../../core/secrets.mjs';
import { Page, Btn, Icon, Tile, Section, Select, Note, Skeleton, Empty, Clamp, confirm, toast, download, copyText } from '../../core/ui.mjs';
import { extOf, setOn, remove, restore, goneExts, goBack, setGrant, setConfig, forget } from '../../ext/installed.mjs';
import { isPaused, forgive } from '../../ext/run.mjs';
import { newerOf } from '../../ext/feeds.mjs';
import { PACKS, packOf } from '../../ext/packs/index.mjs';
import { STATES, choices, stateOf } from '../../ext/perms.mjs';
import { extLog, loadLog, logOf, clearLog } from '../../ext/log.mjs';
import { secretName } from '../../ext/api.mjs';
import { kindsIn } from '../../ext/kinds.mjs';
import { keptBy } from '../../ext/goods.mjs';
import { catOf } from './shelf.mjs';
import { usePack, feedItem, fetchPack } from './packs.mjs';
import { askInstall, trouble, PermList, ConfigField, kindNames, fromText } from './install.mjs';
import { mainAct } from './acts.mjs';
import { Looks } from './looks.mjs';

const KB = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
/** 移除前說清楚會留下什麼 */
export async function askRemove(rec) {
  const kept = keptBy(rec), own = store.all('extdata').some((o) => o.extId === rec.extId), secret = rec.manifest.config?.some((c) => c.type === 'secret'); if (!(await confirm({ title: `移除「${rec.title}」？`, text: [own && '它自己存的資料會一起收走。', kept && `你改過的 ${kept} 份內容會留著。`, secret && '填過的金鑰會刪掉。', '之後可以在「我裝的」最下面還原。'].filter(Boolean).join(''), ok: '移除', danger: true }))) return false;
  remove(rec.extId); toast(`移除了「${rec.title}」`, { action: { label: '還原', run: () => restore(rec.extId).catch(trouble) } }); return true;
}
/** 更新：多要權限時那一張會列出來 */
export async function update(rec, to) { try { const { inspect } = await import('../../ext/installed.mjs'), { download: fetchURL } = await import('../../ext/feeds.mjs'), { packBytes } = await import('../../ext/packs/index.mjs'), look = await inspect(to.from.type === 'chizu' ? await packBytes(rec.extId) : await fetchURL(to.from.url, { sha256: to.from.sha256 })), done = await askInstall(look, to.from); if (done) toast(`「${done.title}」更新到 ${done.version}`, { tone: 'ok' }); return done; } catch (e) { trouble(e); return null; } }

function Main({ rec, to, pick, size, onInstall, busy }) {
  const a = rec?.on ? mainAct(rec, pick, size) : null, [done, setDone] = useState(false), lay = settings.get('today.layouts'); useEffect(() => { let live = true; a?.check?.().then((v) => live && setDone(v)); return () => { live = false; }; }, [rec?.hash, rec?.on, lay]);
  if (!rec) return html`<${Btn} kind="primary" icon="download" busy=${busy} onClick=${onInstall}>安裝</${Btn}>`;
  if (!rec.on) return html`<${Btn} kind="primary" icon="power" onClick=${() => setOn(rec.extId, true)}>打開</${Btn}>`;
  if (to) return html`<${Btn} kind="primary" icon="refresh-cw" onClick=${() => update(rec, to)}>更新到 ${to.version}</${Btn}>`;
  const b = done && a.done ? a.done : a; return b ? html`<${Btn} kind=${b.off ? undefined : 'primary'} icon=${b.icon} disabled=${b.off} onClick=${b.run}>${b.label}</${Btn}>` : null;
}
function Perms({ rec, m }) {
  return html`<${Section} title="它可以做什麼"><${PermList} manifest=${m} config=${rec?.config}>${rec && ((p) => html`<${Select} size="s" label="可不可以" value=${stateOf(m, rec.grants, p.id)} options=${choices(p.id).map((v) => ({ v, label: STATES[v] }))} onChange=${(v) => setGrant(rec.extId, p.id, v)} />`)}</${PermList}>${m.permissions.length > 0 && html`<p class="xs-small">沒列在這裡的都不行。健康、密碼、證件一律看不到。</p>`}</${Section}>`;
}
function Config({ rec }) {
  secretsSig.value; const list = rec.manifest.config || [], set = (f, v) => { try { Promise.resolve(setConfig(rec.extId, f.id, v)).then(() => f.type === 'secret' && toast('收進機密管理了', { tone: 'ok' }), trouble); } catch (e) { trouble(e); } };
  return !list.length ? null : html`<${Section} title="設定"><div class="xs-conf">${list.map((f) => html`<${ConfigField} key=${f.id} f=${f} value=${rec.config?.[f.id] ?? f.default} has=${f.type === 'secret' && secrets.has(secretName(rec.extId, f.id))} onChange=${(v) => set(f, v)} />`)}</div></${Section}>`;
}
function Log({ rec }) {
  const [all, setAll] = useState(false); useEffect(() => { loadLog(); }, []); extLog.value; const list = logOf(rec.extId); if (!list.length) return null;
  return html`<${Section} title="它做過什麼" action=${html`<${Btn} size="s" kind="plain" onClick=${() => clearLog(rec.extId)}>清掉</${Btn}>`}><ul class="xs-log">${list.slice(0, all ? 200 : 6).map((e) => html`<li key=${e.id} class=${e.ok ? '' : 'is-no'}><${Icon} n=${e.ok ? 'check' : 'ban'} size=${16} title=${e.ok ? '做了' : '擋下來了'} /><span>${e.what}${e.n > 1 ? `（${e.n} 次）` : ''}${!e.ok && e.error ? html`<small>${e.error}</small>` : ''}</span><time>${fmtAgo(e.at)}</time></li>`)}</ul>${list.length > 6 && !all && html`<${Btn} size="s" kind="plain" onClick=${() => setAll(true)}>看全部 ${list.length} 筆</${Btn}>`}</${Section}>`;
}
function About({ m, pack, rec, from }) {
  const log = m.changelog || [], hash = rec?.hash || pack?.hash || ''; return html`<${Section} title="關於"><dl class="xs-dl"><dt>版本</dt><dd class="num">${m.version}</dd><dt>作者</dt><dd>${m.author}</dd><dt>種類</dt><dd>${kindNames(kindsIn(m))}</dd><dt>大小</dt><dd class="num">${KB(rec?.size || pack?.size || 0)}</dd><dt>適用</dt><dd>芝芝外掛介面 ${m.chizu === '*' ? '任何版本' : m.chizu.replace('>=', '') + ' 以上'}</dd><dt>來源</dt><dd>${fromText(rec?.from || from)}</dd>${rec && html`<dt>更新</dt><dd>${fmtDate(rec.updated, { week: false })}</dd>`}${m.home && html`<dt>網站</dt><dd><a href=${m.home} target="_blank" rel="noopener noreferrer">${new URL(m.home).hostname}</a></dd>`}<dt>檔案指紋</dt><dd><button type="button" class="xs-hash" title="SHA-256，和作者公布的一樣才是同一個檔案" onClick=${() => copyText(hash, '複製了檔案指紋')}>${hash.slice(0, 12)}…</button></dd></dl>
    ${log.length > 0 && html`<${Clamp} lines=${5}><ul class="xs-change">${log.map((l, i) => html`<li key=${i}><b class="num">${l.version}</b><span>${l.text}</span></li>`)}</ul></${Clamp}>`}</${Section}>`;
}

export default function Item({ id }) {
  const pane = usePane(), rec = extOf(id), gone = !rec && goneExts().find((r) => r.extId === id), shop = packOf(id), feed = shop ? null : feedItem(id), [go, setGo] = useState(!feed), { pack, from, error, retry } = usePack(id, rec, !!rec || !!shop || (!!feed && go));
  const m = rec?.manifest || pack?.manifest || null, card = m || shop || feed || gone?.manifest, [pick, setPick] = useState(null), [size, setSize] = useState(null), [busy, setBusy] = useState(false); extLog.value; settings.get('theme.id'); settings.get('mascot.look'); settings.get('lang.pack');
  if (!card) return html`<${Page} title="找不到這個外掛" back=${() => pane.go('#/store')}><${Empty} icon="puzzle" title="找不到這個外掛" text="它可能是從檔案裝的，已經移除了。" action=${html`<${Btn} onClick=${() => pane.go('#/store')}>回商店</${Btn}>`} /></${Page}>`;
  const to = rec ? newerOf(rec, PACKS) : null, firstPick = m?.themes?.[0]?.id || m?.hats?.[0]?.id, sizes = m?.widgets?.[0]?.sizes || ['m'], sz = size || (sizes.includes('m') ? 'm' : sizes[0]), kinds = m ? kindsIn(m) : shop?.kinds || feed?.kinds || gone?.kinds || [], tone = catOf({ importer: 'files', exporter: 'files' }[kinds[0]] || kinds[0])?.tone || 'gray';
  const put = async () => { setBusy(true); try { const look = await fetchPack(id), done = await askInstall(look, look.from); if (done) toast(`「${done.title}」裝好了`, { tone: 'ok' }); } catch (e) { trouble(e); } finally { setBusy(false); } };
  const more = rec && [rec.on ? { label: '停用', icon: 'power', run: () => { setOn(id, false); toast(`「${rec.title}」關起來了，內容都還在`); } } : null, rec.old?.length ? { label: `換回 ${rec.old[0].version}`, icon: 'history', run: () => goBack(id).then((r) => r && toast(`換回 ${r.version} 了`), trouble) } : null, pack && { label: '存成檔案', icon: 'download', run: () => download(pack.bytes, `${id}-${m.version}${pack.bytes[0] === 0x50 ? '.zip' : pack.bytes[0] === 0x7b ? '.json' : '.js'}`, 'application/octet-stream') }, m?.widgets || m?.blocks ? { label: '看程式', icon: 'code-xml', run: () => pane.go('#/dev/make?from=' + id) } : null, '-', { label: '移除', icon: 'trash-2', danger: true, run: () => askRemove(rec).then((ok) => ok && pane.go(shop || feed ? '#/store/ext/' + id : '#/store/mine')) }].filter(Boolean);
  return html`<${Page} class="xs xs-item" title="" back=${() => (history.length > 1 ? pane.back() : pane.go('#/store'))} more=${more}>
    <header class="xs-top"><${Tile} n=${card.icon || 'puzzle'} tone=${tone} size=${72} /><div><h1>${card.name}</h1><p>${card.desc}</p><small>${[card.author || (shop && '芝芝'), card.version && `${card.version}`, kindNames(kinds), rec && !rec.on && '關著'].filter(Boolean).join('・')}</small></div><div class="xs-act">${gone ? html`<${Btn} kind="primary" icon="undo-2" onClick=${() => restore(id).then(() => toast('還原了', { tone: 'ok' }), trouble)}>還原</${Btn}><${Btn} kind="plain" onClick=${async () => { if (await confirm({ title: '完全刪掉？', text: '檔案和它存過的資料都會清掉，不能再還原。', ok: '刪掉', danger: true })) forget(id); }}>完全刪掉</${Btn}>` : html`<${Main} rec=${rec} to=${to} pick=${pick} size=${sz} onInstall=${put} busy=${busy} />`}</div></header>
    ${rec?.on && isPaused(id) && html`<${Note} tone="bad" action=${html`<${Btn} size="s" onClick=${() => { forgive(id); toast('再讓它試一次'); pane.go('#/store/ext/' + id); }}>再試一次</${Btn}>`}>它連續當掉三次，先停下來了。芝芝的其他部分沒有受影響。</${Note}>`}
    ${error ? html`<${Note} tone="bad" action=${html`<${Btn} size="s" onClick=${retry}>再試一次</${Btn}>`}>${error.message}</${Note}>` : feed && !go && !rec ? html`<${Note} action=${html`<${Btn} size="s" onClick=${() => setGo(true)}>下載來看</${Btn}>`}>這個外掛放在 ${new URL(feed.url).hostname}。按下去才會連過去。</${Note}>` : null}
    <div class="xs-two"><div class="xs-main">${(pack || rec) && !error ? html`<${Looks} pack=${pack} rec=${rec} pick=${pick || firstPick} onPick=${setPick} size=${sz} onSize=${setSize} />` : !error && (go || rec) && !gone ? html`<${Skeleton} lines=${6} />` : null}${rec && html`<${Config} rec=${rec} />`}</div>
      ${m && html`<div class="xs-info"><${Perms} rec=${rec} m=${m} />${rec && html`<${Log} rec=${rec} />`}<${About} m=${m} pack=${pack} rec=${rec} from=${from} /></div>`}</div></${Page}>`;
}
