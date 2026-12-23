// 一個應用的設定：長相、資料、助手、權限、放在哪裡、版本。
import { html, useEffect, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { usePane } from '../../../core/router.mjs';
import { fmtAgo, fmtDate } from '../../../core/time.mjs';
import { me } from '../../../core/account.mjs';
import { Page, Section, List, Row, Btn, Icon, Input, Toggle, IconField, ColorDots, Empty, Field, isPhone, sheet, toast } from '../../../core/ui.mjs';
import { specOf, appTables, needsOf } from '../../../genesis/install.mjs';
import { bgOf, inkOf } from '../../../genesis/theme.mjs';
import { providers } from '../../../ai/providers.mjs';
import { LookPick } from '../home/parts.mjs';
import { isPinned, togglePin, myApps } from './list.mjs';
import { spaceOf, sizeText, syncedTo, onToday, toggleToday, tweak } from './data.mjs';
import { helperOf } from './assist.mjs';
import { openAlone, askRemove } from './menu.mjs';
import { History } from './history.mjs';
import { KeyField } from './shortcut.mjs';

const COLORS = [['#ffd56b', '起司', 'cheese'], ['#f3a9b4', '草莓', 'strawberry'], ['#b6cf83', '抹茶', 'matcha'], ['#b9a7e0', '芋泥', 'taro'], ['#8fc3e0', '海鹽', 'sea'], ['#d9a066', '焦糖', 'caramel'], ['#8a6a58', '可可', 'cocoa']];
const hexOf = (c) => COLORS.find((x) => x[2] === c)?.[0] || c || COLORS[0][0], nameOfColor = (hex) => COLORS.find((x) => x[0] === hex)?.[2] || hex;
const useLater = (fn, deps) => { const [v, set] = useState(null); useEffect(() => { let on = true; Promise.resolve(fn()).then((x) => on && set(x), () => on && set(false)); return () => { on = false; }; }, deps); return [v, set]; };
const MADE = { user: '自己從空白開始做的', template: '用現成骨架拼的', ai: '模型照你的話設計的', import: '匯入的' };
const Log = ({ made }) => html`${made.said && html`<p class="ge-said">${made.said}</p>`}${made.log?.length ? html`<ol class="ge-log">${made.log.map((l, i) => html`<li key=${i} class=${l.tone === 'warn' ? 'is-warn' : ''}><time>${String(l.at || '').slice(11, 16)}</time><span>${l.text}</span></li>`)}</ol>` : html`<p class="ge-hmm">${made.template ? '照這句話挑了一個骨架，再補上欄位和頁面。' : '沒有留下過程。'}</p>`}`;

export default function Info({ id }) {
  const pane = usePane(), app = store.get(id), spec = app && !app.deletedAt ? specOf(app) : null, pages = spec?.pages.length;
  const [space] = useLater(() => spec && spaceOf(id), [id, app?.updatedAt]), [synced] = useLater(() => spec && syncedTo(id), [id]), [today, setToday] = useLater(() => onToday(id), [id]);
  if (!spec) return html`<${Page} title="應用設定" back><${Empty} icon="app-window" title=${app?.deletedAt ? '這個應用在垃圾桶裡' : '找不到這個應用'} action=${html`<${Btn} onClick=${() => (app?.deletedAt ? store.restore(id) : pane.go('#/genesis/apps'))}>${app?.deletedAt ? '救回來' : '回到我的應用'}</${Btn}>`} /></${Page}>`;
  const set = (patch, label) => store.update(id, patch, { label }), tables = appTables(app), needs = needsOf(spec), helper = helperOf(app), splash = spec.splash || {}, granted = app.granted || [], to = (p) => () => pane.go(`#/genesis/${p}/${id}`), rows = tables.reduce((n, t) => n + t.count, 0);
  const model = helper && (helper.provider ? providers().find((p) => p.id === helper.provider)?.name : '自動挑') || '';
  return html`<${Page} class="ge-info" title="應用設定" back=${() => pane.go('#/genesis/apps')} more=${[{ label: '單獨開一個視窗', icon: 'external-link', run: () => openAlone(id) }, { label: '刪除應用', icon: 'trash-2', danger: true, run: async () => { if (await askRemove(app)) pane.go('#/genesis/apps', { replace: true }); } }]}>
    <header class="ge-me" style=${{ '--ib': bgOf(app.color || 'cheese'), '--ii': inkOf(app.color || 'cheese') }}><${IconField} value=${app.icon} size=${72} onChange=${(icon) => set({ icon }, '換圖示')} /><div><${Input} value=${app.title} maxlength=${24} onChange=${(v) => v.trim() && set({ title: v.trim() }, '改名稱')} label="名稱" /><${Input} value=${app.desc} maxlength=${60} placeholder="一句話說明" onChange=${(v) => set({ desc: v.trim() }, '改說明')} label="說明" /></div></header>
    <div class="ge-acts"><button type="button" onClick=${to('app')}><${Icon} n="app-window" />打開</button><button type="button" onClick=${to('edit')}><${Icon} n="wand-sparkles" />改造</button><button type="button" onClick=${to('build')}><${Icon} n="pencil-ruler" />編輯器</button><button type="button" onClick=${to('publish')}><${Icon} n="share" />分享</button></div>
    <${Section} title="長相"><${LookPick} value=${spec.theme.id} onChange=${(v) => tweak(id, { theme: { ...app.spec.theme, id: v || 'auto', accent: undefined } }, '換風格')} />
      <${Field} label="圖示的顏色"><${ColorDots} value=${hexOf(app.color)} colors=${COLORS} onChange=${(v) => set({ color: nameOfColor(v) }, '換顏色')} /></${Field}>
      <${Field} row label="開啟時顯示封面" hint="打開應用的那一秒"><${Toggle} label="開啟時顯示封面" on=${splash.on !== false} onChange=${(on) => tweak(id, { splash: { ...splash, on } })} /></${Field}>
      ${splash.on !== false && html`<${Field} label="封面上的字"><${Input} value=${splash.text || ''} placeholder=${app.title} maxlength=${30} onChange=${(text) => tweak(id, { splash: { ...splash, on: true, text } })} /></${Field}>`}
    </${Section}>
    <${Section} title="資料" note=${space ? sizeText(space.total) : ''}><${List}>${tables.map((t) => html`<${Row} key=${t.id} icon=${t.icon} title=${t.name} sub=${`${t.count} 筆・${(t.fields || []).filter((f) => !f.main).length} 個欄位`} onClick=${() => pane.go(`#/genesis/build/${id}/data`)} />`)}
      <${Row} icon="hard-drive" title="存在這台裝置" sub=${space ? [`${rows} 筆`, space.files && `${space.files} 個圖片或檔案（${sizeText(space.media)}）`].filter(Boolean).join('・') : '正在算…'} />
      <${Row} icon="refresh-cw" title=${synced?.length ? `會同步到${synced.map((s) => `「${s}」`).join('')}` : '沒有同步'} sub=${synced?.length ? '跟著整個芝芝一起同步' : '接上雲端硬碟之後，會跟著整個芝芝一起同步'} onClick=${() => pane.go('#/sync')} /></${List}></${Section}>
    <${Section} title="助手"><${List}><${Row} icon="sparkles" title=${helper ? helper.name : '還沒有助手'} sub=${helper ? `模型：${model}` : '可以問它問題，或請它幫你記一筆'} onClick=${to('helper')} /></${List}></${Section}>
    <${Section} title="權限">${needs.length ? html`<div class="ge-perms">${needs.map((n) => html`<${Field} key=${n.id} row label=${n.name} hint=${n.why}><${Toggle} label=${n.name} on=${granted.includes(n.id)} onChange=${(on) => store.update(id, { granted: on ? [...granted, n.id] : granted.filter((x) => x !== n.id) }, { undo: false })} /></${Field}>`)}</div><p class="ge-hmm">沒有打開的，用到的時候會先問你。</p>` : html`<p class="ge-hmm">只會讀寫自己的資料，不連網、不用相機和位置。</p>`}</${Section}>
    <${Section} title="放在順手的地方"><${Field} row label="側欄"><${Toggle} label="放在側欄" on=${isPinned(id)} onChange=${() => togglePin(id)} /></${Field}><${Field} row label="今日頁"><${Toggle} label="放在今日頁" on=${!!today} onChange=${async () => { const on = await toggleToday(id, myApps().map((a) => a.id)); setToday(on); toast(on ? '放到今日頁了' : '從今日頁拿掉了'); }} /></${Field}>${!isPhone.value && html`<${KeyField} app=${app} />`}</${Section}>
    <${Section} title="關於"><${List}><${Row} icon="history" title=${`版本 ${spec.version || '1.0.0'}`} sub="看以前的版本，想回去也可以" onClick=${() => sheet(({ close }) => html`<${History} id=${id} close=${close} />`, { title: '版本', size: 'm' })} />
      <${Row} icon="blocks" title=${MADE[app.by] || MADE.user} sub=${[`${pages} 頁`, fmtDate(app.createdAt), app.updatedAt !== app.createdAt && fmtAgo(app.updatedAt) + '改過'].filter(Boolean).join('・')} onClick=${app.made && (() => sheet(() => html`<${Log} made=${app.made} />`, { title: '怎麼做出來的', size: 'm' }))} /></${List}>
      <${Field} label="作者" hint="分享給別人時會看到"><${Input} value=${spec.author || ''} placeholder=${me.value.name || '不填就不顯示'} maxlength=${30} onChange=${(v) => tweak(id, { author: v.trim() }, '改作者')} /></${Field}></${Section}>
  </${Page}>`;
}
