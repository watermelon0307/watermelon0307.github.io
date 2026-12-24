// 時光機：剛才做的每一步、每天自動留的一份、每一篇自己的版本。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { titleOf, iconOf, kindInfo, routeOf } from '../../core/registry.mjs';
import { fmtRelDay, dateOf, timeOf, fmtAgo } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Empty, Spinner, List, Row, useAsync, toast, confirm, menu, prompt, sheet } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { listCheckpoints, readCheckpoint, compare, restoreCheckpoint, checkpoint, dropCheckpoint, keepCheckpoint, cpSig } from '../../core/checkpoint.mjs';
import { versionsOf, restoreVersion } from '../../core/versions.mjs';
import { openVersions } from '../../editor/versions.mjs';

const WHO = { ai: ['芝芝', 'sparkle'], flow: ['自動化', 'workflow'], plugin: ['外掛', 'puzzle'], voice: ['用說的', 'microphone'] };
export default function History({ path }) {
  const pane = usePane(), tab = { days: 'days', versions: 'versions' }[path[0]] || 'steps', at = tab === 'days' && path[1];
  if (at) return html`<${Day} key=${at} id=${at} />`;
  return html`<${Page} title="時光機" tabs=${html`<${Seg} label="看哪一種" value=${tab} onChange=${(v) => pane.go('#/history' + (v === 'steps' ? '' : '/' + v), { replace: true })} options=${[{ v: 'steps', label: '剛才' }, { v: 'days', label: '每天' }, { v: 'versions', label: '每一篇' }]} />`} actions=${tab === 'days' && html`<${Btn} icon="bookmark" onClick=${async () => { const t = await prompt({ title: '現在留一份', placeholder: '例如：大改版之前', text: '自己留的不會自動清掉。' }); if (t == null) return; await checkpoint(t.trim() || '自己留的', { keep: true }); toast('留好了'); }}>現在留一份</${Btn}>`}>${tab === 'steps' ? html`<${Steps} />` : tab === 'days' ? html`<${Days} />` : html`<${Each} />`}</${Page}>`;
}
const day = (l, get, row) => { let d = ''; return l.map((x) => { const n = fmtRelDay(dateOf(get(x))), h = n !== d && html`<h2 class="hs-d">${n}</h2>`; d = n; return html`${h}${row(x)}`; }); };

function Steps() {
  const l = store.history(); if (!l.length) return html`<${Empty} art=${html`<${Chizu} pose="sit" size=${130} />`} title="打開之後還沒有改過東西" text="這裡會列出每一步，做錯了可以單獨退回那一步。更早以前的在「每天」。" />`;
  return html`<ol class="hs-steps">${l.map((s) => html`<li key=${s.id}><time>${timeOf(s.at)}</time><i /><span><b>${s.label}</b>${WHO[s.source] && html`<small><${Icon} n=${WHO[s.source][1]} />${WHO[s.source][0]}做的</small>`}</span><${Btn} size="s" onClick=${() => { const t = store.undoStep(s.id); if (t) toast(`退回了「${t}」`, { action: { label: '重做', run: () => store.redo() } }); }}>退回</${Btn}></li>`)}</ol><p class="cz-dim">只退那一步，後來做的其他事不受影響。關掉芝芝之後，這個清單會重新開始。</p>`;
}
function Days() {
  const pane = usePane(), v = cpSig.value, [l] = useAsync(listCheckpoints, [v]); if (!l) return html`<${Spinner} />`; if (!l.length) return html`<${Empty} art=${html`<${Chizu} pose="read" size=${130} />`} title="還沒有留過" text="每天第一次打開時會自動留一份，最近七天每天一份，再往前每週一份。" />`;
  return html`${day(l, (x) => x.at, (x) => html`<div class="hs-row" key=${x.id}><button type="button" onClick=${() => pane.go('#/history/days/' + x.id)}><time>${timeOf(x.at)}</time><span><b>${x.reason === '每天自動' ? '自動留的' : x.reason}</b><small>${x.count} 筆${x.keep ? '・一直留著' : ''}</small></span><${Icon} n="caret-right" /></button><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => menu(e.currentTarget, [!x.keep && { label: '一直留著', icon: 'bookmark', run: () => keepCheckpoint(x.id) }, { label: '刪掉這一份', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: '刪掉這一份？', text: '只刪掉這個時間點，現在的東西不受影響。', ok: '刪掉', danger: true })) dropCheckpoint(x.id); } }])} /></div>`)}<p class="cz-dim">文字、日期、設定好的欄位都會留；圖片和錄音只留一份原檔，不重複佔空間。</p>`;
}
function Day({ id }) {
  const pane = usePane(), [d, err] = useAsync(async () => { const [it, old] = await Promise.all([listCheckpoints().then((l) => l.find((x) => x.id === id)), readCheckpoint(id)]); return { it, old }; }, [id]), n = store.everything().length, c = d && n >= 0 && compare(d.old), sum = c && c.gone.length + c.changed.length + c.added.length, name = d && `${fmtRelDay(dateOf(d.it.at))} ${timeOf(d.it.at)}`;
  const one = async (o) => { const live = store.peek(o.id), k = await restoreCheckpoint(d.old, [o.id]); if (k) toast(live && !live.deletedAt ? `「${titleOf(o)}」換回${name}的樣子` : `「${titleOf(o)}」放回來了`, { undo: true }); }, all = async () => { if (!(await confirm({ title: `整個回到${name}？`, text: [c.gone.length && `放回不見的 ${c.gone.length} 樣`, c.changed.length && `換回改過的 ${c.changed.length} 樣`, c.added.length && `後來多的 ${c.added.length} 樣移到垃圾桶`].filter(Boolean).join('，') + '。現在的樣子會先留一份。', ok: '回到那時候' }))) return; await restoreCheckpoint(d.old); toast(`回到${name}了`, { undo: true, icon: 'history' }); };
  const part = (t, l, act) => l.length > 0 && html`<section class="hs-sec"><h2>${t}<small>${l.length}</small></h2><${List}>${l.slice(0, 60).map((o) => html`<${Row} key=${o.id} icon=${iconOf(o)} title=${titleOf(o)} sub=${kindInfo(o.kind).name} end=${act ? html`<${Btn} size="s" onClick=${() => one(o)}>${act}</${Btn}>` : routeOf(o) && html`<${Btn} size="s" kind="plain" onClick=${() => pane.go(routeOf(o))}>打開</${Btn}>`} />`)}</${List}>${l.length > 60 && html`<p class="cz-dim">還有 ${l.length - 60} 樣</p>`}</section>`;
  return html`<${Page} title=${name || '那一天'} back=${() => pane.go('#/history/days')} actions=${sum > 0 && html`<${Btn} icon="undo-2" onClick=${all}>整個換回</${Btn}>`}>${err ? html`<${Empty} icon="history" title="這一份讀不到了" action=${html`<${Btn} onClick=${() => pane.go('#/history/days')}>看其他的</${Btn}>`} />` : !c ? html`<${Spinner} />` : !sum ? html`<${Empty} art=${html`<${Chizu} pose="sit" mood="happy" size=${130} />`} title="和現在一樣" text="從那時候到現在，沒有東西不同。" />` : html`${part('後來不見的', c.gone, '放回來')}${part('後來改過的', c.changed, '換回來')}${part('後來多的', c.added)}`}</${Page}>`;
}
function Each() {
  const [l, , again] = useAsync(async () => { const m = new Map(); for (const v of await db.all('versions')) { const g = m.get(v.obj) || { id: v.obj, n: 0, at: '' }; g.n++; if (Date.parse(v.at) > (Date.parse(g.at) || 0)) g.at = v.at; if (v.label) g.named = (g.named || 0) + 1; m.set(v.obj, g); } return [...m.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)); }, []), live = (l || []).filter((x) => { const o = store.get(x.id); return o && !o.deletedAt && !o.secret; }); if (!l) return html`<${Spinner} />`;
  if (!live.length) return html`<${Empty} art=${html`<${Chizu} pose="write" mood="work" size=${130} />`} title="還沒有之前的版本" text="寫筆記時，每隔十分鐘會自動留一版。" />`;
  return html`<${List}>${live.slice(0, 200).map((x) => { const o = store.peek(x.id); return html`<${Row} key=${x.id} icon=${iconOf(o)} title=${titleOf(o)} sub=${`${x.n} 個版本${x.named ? `，${x.named} 個有名字` : ''}・${fmtAgo(x.at)}留的`} onClick=${async () => { await (o.blocks ? openVersions(o.id) : plain(o)); again(); }} />`; })}</${List}>`;
}
// 不是文章的東西：只列時間，選一個換回去
const plain = (o) => sheet(({ close }) => html`<${Plain} o=${o} close=${close} />`, { title: titleOf(o), size: 's', center: true }).done;
function Plain({ o, close }) { const [l] = useAsync(() => versionsOf(o.id), [o.id]); return html`<${List}>${(l || []).map((v) => html`<${Row} key=${v.key} title=${v.label || `${fmtRelDay(dateOf(v.at))} ${timeOf(v.at)}`} sub=${`${titleOf(v.data)}・${v.reason}`} end=${html`<${Btn} size="s" onClick=${async () => { await restoreVersion(o.id, v.key); close(); toast('換回去了', { undo: true }); }}>換回這一版</${Btn}>`} />`)}</${List}>`; }
