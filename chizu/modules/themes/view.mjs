// 主題工坊：主題、介面、背景、進階。每一個選項點下去整個介面就換，不用按儲存。
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { allThemes, themeOf, look, setLook, resetLook, tryTheme, isDark, BUILTIN, LOOK, pickTheme } from '../../core/theme.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { FONTS, userFonts, ensureFont } from '../../core/fonts.mjs';
import { CURSORS } from '../../core/cursor.mjs';
import { PACKS, play } from '../../core/sound.mjs';
import { Live, LIVES } from '../../core/live.mjs';
import { ThemeGrid, ModeSeg, Mini } from '../../core/ui/look.mjs';
import { Page, Btn, IconBtn, Icon, Field, Seg, Toggle, Slider, Options, Card, Note, Img, isTouch, menu, sheet, toast, confirm, prompt, pickFiles, download, useFileDrop, reduced, cx } from '../../core/ui.mjs';
import { mine, packLook, readPack, applyPack, goesOutside, saveTheme } from './tools.mjs';
import { openMaker, dropMine } from './mine.mjs';
import { Advanced } from './code.mjs';

const TABS = [['', '主題', 'palette'], ['ui', '介面', 'sliders-horizontal'], ['back', '背景', 'wallpaper'], ['code', '進階', 'code']];

// ── 主題 ──
function Own({ value, onPick }) {
  const list = mine().map((t) => themeOf(t.id)).filter((t) => t.k), more = (e, t) => menu(e, [
    { label: '編輯', icon: 'pencil-simple', run: () => openMaker(t) }, { label: '複製一份', icon: 'copy', run: () => { const s = saveTheme({ ...t, id: null, name: (t.name + ' 2').slice(0, 12) }); toast(`已複製成「${s.name}」`); } },
    { label: '匯出', icon: 'export', run: () => download(JSON.stringify(packLook({ theme: t.id, withLook: false }), null, 2), t.name + '.chizu-look.json', 'application/json') }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => dropMine(t) }], { title: t.name });
  return html`<section class="cz-sec"><header><h2>自己做的</h2><span class="sp" />${!!list.length && html`<${Btn} kind="plain" icon="plus" onClick=${() => openMaker()}>再做一套</${Btn}>`}</header>
    ${list.length ? html`<div class="cz-themes is-desc thm-own" role="radiogroup" aria-label="自己做的主題">${list.map((t) => html`<div key=${t.id} class=${value === t.id ? 'is-on' : ''}><button type="button" role="radio" aria-checked=${value === t.id} aria-label=${t.name} onClick=${() => onPick(t.id)}><${Mini} id=${t.id} t=${t} /><b>${value === t.id && html`<${Icon} n="check" />`}${t.name}</b></button><${IconBtn} n="dots-three" size="s" label=${`「${t.name}」的更多選項`} onClick=${(e) => more(e, t)} /></div>`)}</div>`
      : html`<button type="button" class="thm-new" onClick=${() => openMaker()}><${Icon} n="plus" size=${20} /><span><b>做一套自己的</b><small>從一個顏色、一張照片或一句話開始</small></span></button>`}</section>`;
}
function Themes() {
  const two = !!look('night'), [slot, setSlot] = useState(isDark.peek() ? 'night' : 'day'), at = two ? slot : 'day', value = at === 'night' ? look('night') : look('id');
  const pick = (id) => (two ? setLook(at === 'night' ? { night: id } : { id }) : pickTheme(id));
  // 分開選的時候，正在選哪一邊就讓整個介面變成那一邊，離開這頁再變回來
  useEffect(() => { if (!two) return; tryTheme(themeOf(value), at === 'night' ? 'dark' : 'light'); }, [two, at, value]); useEffect(() => () => tryTheme(null), []); useEffect(() => { if (!two) tryTheme(null); }, [two]);
  return html`<div class="thm-mode"><${ModeSeg} /><${Field} label="夜晚用另一套" row><${Toggle} label="夜晚用另一套主題" on=${two} onChange=${(v) => { setLook({ night: v ? (['star', 'cyber'].includes(look('id')) ? look('id') : 'star') : null }); setSlot(v ? 'night' : 'day'); }} /></${Field}></div>
    ${two && html`<div class="thm-two"><${Seg} block label="正在選哪一套" value=${slot} onChange=${setSlot} options=${[{ v: 'day', label: `白天・${themeOf(look('id')).name}`, icon: 'sun' }, { v: 'night', label: `夜晚・${themeOf(look('night')).name}`, icon: 'moon' }]} /></div>`}
    <${ThemeGrid} desc list=${BUILTIN} value=${value} onPick=${pick} /><${Own} value=${value} onPick=${pick} />`;
}

// ── 介面 ──
const SHOW = ['house', 'calendar', 'file-text', 'heart'];
function Look() {
  const fonts = [...FONTS, ...userFonts.value]; useEffect(() => { fonts.forEach((f) => ensureFont(f.id)); }, [fonts.length]);
  const sound = settings.get('sound.on', false), pack = settings.get('sound.pack', 'soft');
  return html`<div class="thm-cols"><${Card}><h3>形狀</h3>
      <${Field} label="圓角" row><${Seg} size="s" label="圓角" value=${look('round')} onChange=${(round) => setLook({ round })} options=${[{ v: 'sharp', label: '方' }, { v: 'normal', label: '標準' }, { v: 'soft', label: '圓' }]} /></${Field}>
      <${Field} label="疏密" row><${Seg} size="s" label="疏密" value=${look('dense') ? 'on' : 'off'} onChange=${(v) => setLook({ dense: v === 'on' })} options=${[{ v: 'off', label: '寬鬆' }, { v: 'on', label: '緊湊' }]} /></${Field}>
      <${Field} label="毛玻璃" hint="選單與浮動列後面透出一點顏色" row><${Toggle} label="毛玻璃" on=${look('glass')} onChange=${(glass) => setLook({ glass })} /></${Field}>
      ${look('glass') && html`<${Field} label="模糊程度" row><${Slider} label="模糊程度" min=${6} max=${40} step=${2} value=${look('blur')} onChange=${(v) => settings.set('theme.blur', v)} format=${(v) => v + 'px'} /></${Field}>`}</${Card}>
    <${Card}><h3>圖示</h3><${Options} cols=${2} label="圖示樣式" value=${look('icons')} onChange=${(icons) => setLook({ icons })} options=${[{ v: 'line', label: '線條' }, { v: 'tint', label: '淡彩' }].map((o) => ({ ...o, node: html`<span class="thm-ics" data-icons=${o.v}>${SHOW.map((n) => html`<${Icon} key=${n} n=${n} />`)}</span>` }))} />
      <${Field} label="線條粗細" row><${Seg} size="s" label="線條粗細" value=${String(look('sw'))} onChange=${(v) => setLook({ sw: +v })} options=${[{ v: '1.5', label: '細' }, { v: '1.75', label: '標準' }, { v: '2.25', label: '粗' }]} /></${Field}></${Card}>
    <${Card} class="thm-span"><h3>文字</h3><div class="thm-fonts" role="radiogroup" aria-label="字體">${fonts.map((f) => html`<button type="button" key=${f.id} role="radio" aria-checked=${look('font') === f.id} class=${look('font') === f.id ? 'is-on' : ''} onClick=${() => setLook({ font: f.id })}><span style=${{ fontFamily: f.stack || `Inter, 'Noto Sans TC', sans-serif` }}>早安，Aa 123</span><b>${f.name}</b><small>${f.desc || '你加入的字體'}</small></button>`)}</div>
      <${Field} label="字的大小" row><${Slider} label="字的大小" min=${0.85} max=${1.35} step=${0.05} value=${look('scale')} onChange=${(v) => settings.set('theme.scale', v === 1 ? undefined : v)} format=${(v) => Math.round(v * 100) + '%'} /></${Field}></${Card}>
    <${Card}><h3>動作</h3><${Field} label="動畫" hint=${reduced.value ? '你的裝置設定了減少動態效果，所以現在是停用的' : ''} row><${Toggle} label="動畫" on=${look('motion') !== 'off'} onChange=${(v) => setLook({ motion: v ? 'on' : 'off' })} /></${Field}>
      ${look('motion') !== 'off' && html`<${Field} label="換頁" row><${Seg} size="s" label="換頁的樣子" value=${look('turn')} onChange=${(turn) => setLook({ turn })} options=${[{ v: 'slide', label: '滑動' }, { v: 'fade', label: '淡入' }, { v: 'rise', label: '浮起' }, { v: 'none', label: '不要' }]} /></${Field}>`}
      ${!isTouch.value && html`<${Field} label="游標" row><${Seg} size="s" label="游標" value=${look('cursor')} onChange=${(cursor) => setLook({ cursor })} options=${CURSORS.map(([v, label]) => ({ v, label }))} /></${Field}>`}</${Card}>
    <${Card}><h3>音效</h3><${Field} label="按鈕與完成的聲音" row><${Toggle} label="音效" on=${sound} onChange=${(v) => { settings.set('sound.on', v || undefined); if (v) play('check', { force: true }); }} /></${Field}>
      ${sound && html`<${Field} label="音色" row><${Seg} size="s" label="音色" value=${pack} onChange=${(v) => { settings.set('sound.pack', v); play('done', { force: true }); }} options=${PACKS.map(([v, label]) => ({ v, label }))} /></${Field}><${Field} label="音量" row><${Slider} label="音量" min=${0.1} max=${1} step=${0.1} value=${settings.get('sound.vol', 0.5)} onChange=${(v) => settings.set('sound.vol', v)} onDone=${() => play('check', { force: true })} format=${(v) => Math.round(v * 100) + '%'} /></${Field}>`}</${Card}></div>`;
}

// ── 背景 ──
const PAPERS = [['none', '素色'], ['grid', '方格'], ['dots', '點點'], ['lines', '橫線'], ['wash', '漸層']];
const Tiles = ({ label, list, value, onPick, draw }) => html`<div class="thm-tiles" role="radiogroup" aria-label=${label}>${list.map(([v, name]) => html`<button type="button" key=${v} role="radio" aria-checked=${value === v} class=${value === v ? 'is-on' : ''} onClick=${() => onPick(v)}>${draw(v)}<b>${value === v && html`<${Icon} n="check" />`}${name}</b></button>`)}</div>`;
function Back() {
  const wall = look('wall'), live = look('live'), any = wall || live !== 'none' || look('paper') !== 'none', box = useRef();
  const put = async (files) => { const f = (Array.isArray(files) ? files : [...(files || [])]).find((x) => /^image\//.test(x.type)); if (!f) return; const old = settings.peek('theme.wall'), id = await blobs.put(await shrink(f), { name: f.name }); setLook({ wall: id }); if (old) blobs.remove(old); toast('背景換好了', { icon: 'image' }); };
  const over = useFileDrop(box, put);
  return html`<section class="cz-sec"><header><h2>底紋</h2></header><${Tiles} label="底紋" list=${PAPERS} value=${look('paper')} onPick=${(paper) => setLook({ paper })} draw=${(v) => html`<i class="cz-paper" data-paper=${v} />`} /></section>
    <section class="cz-sec"><header><h2>會動的</h2><span class="cz-side">${reduced.value || look('motion') === 'off' ? '動畫關著，現在會停在一格' : '很慢、很淡，不會搶走注意力'}</span></header><${Tiles} label="會動的背景" list=${LIVES} value=${live} onPick=${(v) => setLook({ live: v })} draw=${(v) => html`<i class="thm-live"><${Live} kind=${v} small /></i>`} /></section>
    <section class="cz-sec"><header><h2>自己的照片</h2></header><div class=${cx('thm-wall', over && 'is-filedrop')} ref=${box}>${wall ? html`<${Img} id=${wall} alt="目前的背景照片" />` : html`<button type="button" class="thm-new" onClick=${async () => put(await pickFiles({ accept: 'image/*' }))}><${Icon} n="image" size=${20} /><span><b>選一張照片</b><small>只存在這台裝置，不會上傳</small></span></button>`}
      ${wall && html`<div class="thm-wall-f"><${Field} label="蓋上底色" hint="越高，字越清楚" row><${Slider} label="蓋上底色" min=${0.2} max=${0.95} step=${0.05} value=${look('wall.dim')} onChange=${(v) => settings.set('theme.wall.dim', v)} format=${(v) => Math.round(v * 100) + '%'} /></${Field}><div class="thm-from"><${Btn} icon="image" onClick=${async () => put(await pickFiles({ accept: 'image/*' }))}>換一張</${Btn}><${Btn} kind="plain" icon="x" onClick=${() => { const id = wall; setLook({ wall: null }); toast('已拿掉背景照片', { action: { label: '復原', run: () => setLook({ wall: id }) } }); }}>拿掉</${Btn}></div></div>`}</div></section>
    ${any && html`<section class="cz-sec thm-alpha"><${Field} label="卡片透明度" hint="讓背景從卡片透出來一點" row><${Slider} label="卡片透明度" min=${0} max=${0.5} step=${0.05} value=${Math.round((1 - look('alpha')) * 100) / 100} onChange=${(v) => settings.set('theme.alpha', v ? Math.round((1 - v) * 100) / 100 : undefined)} format=${(v) => Math.round(v * 100) + '%'} /></${Field}></section>`}`;
}
// 桌布不需要原尺寸：長邊縮到 2400，省空間也不會卡
async function shrink(f) { try { const b = await createImageBitmap(f), k = Math.min(1, 2400 / Math.max(b.width, b.height)); if (k === 1 && f.size < 2.5e6) return f; const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close?.(); return await new Promise((ok) => c.toBlob((x) => ok(x || f), 'image/jpeg', 0.86)); } catch { return f; } }

// ── 匯入、匯出 ──
export async function importLook(file) {
  const f = file || (await pickFiles({ accept: '.json,application/json' }))[0]; if (!f) return; let p; try { p = readPack(await f.text()); } catch (e) { toast(e.message, { tone: 'bad' }); return; }
  sheet(({ close }) => html`<${Incoming} p=${p} close=${close} />`, { title: '匯入外觀', size: 's' });
}
function Incoming({ p, close }) {
  const [css, setCss] = useState(false), t = p.theme ? { id: 'draft', ...p.theme } : p.builtin, bad = goesOutside(p.css);
  return html`<div class="thm-in">${t ? html`<div class="thm-in-t"><${Mini} id=${t.id} t=${t} mode="light" /><${Mini} id=${t.id} t=${t} mode="dark" /></div><b>${t.name}</b>` : html`<${Note}>這個檔案用的主題這裡沒有，只會套用其他設定。</${Note}>`}
    <p class="cz-side">${[p.theme && '一套新主題', Object.keys(p.look).length && `${Object.keys(p.look).length} 項介面設定`, p.vars && Object.keys(p.vars).length && `${Object.keys(p.vars).length} 個自訂顏色`].filter(Boolean).join('、') || '只切換主題'}</p>
    ${p.css && html`<${Field} label="也套用裡面的 CSS" hint=${bad ? '裡面有連到外部網站的部分，套用時會自動移除' : '別人寫的樣式可能會讓畫面跑掉，隨時可以在「進階」關掉'} row><${Toggle} label="也套用裡面的 CSS" on=${css} onChange=${setCss} /></${Field}>`}
    <footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" onClick=${async () => { close(true); await applyPack(p, { css }); toast('已套用', { icon: 'check-circle' }); }}>套用</${Btn}></footer></div>`;
}
const exportLook = () => { const j = packLook(); download(JSON.stringify(j, null, 2), `${j.name}.chizu-look.json`, 'application/json'); toast(settings.peek('theme.wall') ? '已匯出。背景照片是你的私人檔案，不會放進去。' : '已匯出，可以傳給別人或換到另一台裝置'); };
const reset = async () => { if (await confirm({ title: '外觀恢復預設？', text: '主題、字體、背景、自訂 CSS 都會回到最初的樣子。你做的主題會留著。', ok: '恢復預設' })) { resetLook(); ['sound.on', 'sound.pack', 'sound.vol'].forEach((k) => settings.set(k, undefined)); toast('已恢復預設'); } };

export default function View({ path, pane }) {
  const tab = TABS.some(([v]) => v === path[0]) ? path[0] : '';
  return html`<${Page} title="主題工坊" class="thm" actions=${pane.size !== 'narrow' && html`<${Btn} kind="primary" icon="plus" onClick=${() => openMaker()}>做一套自己的</${Btn}>`} more=${() => [{ label: '做一套自己的', icon: 'plus', run: () => openMaker() }, '-', { label: '匯入外觀', icon: 'download-simple', run: () => importLook() }, { label: '匯出現在的外觀', icon: 'export', run: exportLook }, '-', { label: '全部恢復預設', icon: 'arrow-counter-clockwise', run: reset }]}
    tabs=${html`<${Seg} label="主題工坊的分頁" value=${tab} block=${pane.size === 'narrow'} onChange=${(v) => pane.go('#/themes' + (v ? '/' + v : ''), { replace: true })} options=${TABS.map(([v, label, icon]) => ({ v, label, icon: pane.size === 'narrow' ? undefined : icon }))} />`}>
    ${tab === '' && html`<${Themes} />`}${tab === 'ui' && html`<${Look} />`}${tab === 'back' && html`<${Back} />`}${tab === 'code' && html`<${Advanced} onImport=${() => importLook()} onExport=${exportLook} onReset=${reset} />`}</${Page}>`;
}
