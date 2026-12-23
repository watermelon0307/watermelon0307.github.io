// 做一套自己的主題：從現在這套、一個顏色、一張照片或一句話開始，邊改邊看，整個介面就是預覽。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { themeNow, themeOf, isDark, tryTheme, BUILTIN, pickTheme } from '../../core/theme.mjs';
import { settings } from '../../core/settings.mjs';
import { themeFrom, colorsOf, leadOf, toHex, nameOf } from '../../core/color.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Btn, IconBtn, Icon, Field, Input, Seg, Note, Spinner, ColorField, sheet, toast, pickFiles, cx, loadCSS } from '../../core/ui.mjs';
import { measure, mend, shown } from './check.mjs';
import { saveTheme, themeFromWords } from './tools.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const PARTS = [['main', '主色', '按鈕、選取'], ['rind', '深的主色', '外框、焦點'], ['paper', '頁面', '白天的底'], ['cream', '次層', '側欄、淺底'], ['ink', '文字', '白天的字'], ['night', '夜晚', '夜晚的底']];
const QUICK = ['#ffd66b', '#f7b4bb', '#f3b48c', '#c5d98c', '#a6dcc4', '#a4d2ea', '#a9b2f0', '#c8b8ec', '#d9b48f', '#b9b4ac'];
const IDEAS = ['雨天的咖啡店', '夏天傍晚的海邊', '抹茶拿鐵', '深夜的圖書館', '櫻花與奶油'];
// 內建主題的六個主色：直接從樣式表讀，改了樣式這裡也跟著對
export function sixOf(id) {
  if (id !== 'origin') { const el = document.createElement('i'); el.hidden = true; el.dataset.theme = id; document.body.append(el); const cs = getComputedStyle(el), k = Object.fromEntries(PARTS.map(([p]) => [p, toHex(cs.getPropertyValue('--k-' + p).trim())])); el.remove(); if (Object.values(k).every(Boolean)) return k; }
  const t = themeOf(id); return { paper: shown(t, 'light', '--bg'), cream: shown(t, 'light', '--surface-2'), main: shown(t, 'light', '--accent'), rind: shown(t, 'light', '--focus'), ink: shown(t, 'light', '--ink'), night: shown(t, 'dark', '--bg') };
}

function Start({ onPick, busy, setBusy, now }) {
  const [text, set] = useState(''), [photo, setPhoto] = useState(null), stop = useRef(), smart = aiReady('write');
  useEffect(() => () => { stop.current?.abort(); }, []);
  const words = async (v = text) => { const s = v.trim(); if (!s || busy) return; stop.current = new AbortController(); setBusy('words'); try { const { theme, by } = await themeFromWords(s, { signal: stop.current.signal }); if (!theme) toast('這句話裡找不到顏色。換個說法，或直接選一個顏色。'); else { onPick(theme); if (by === 'rules' && smart) toast('模型的回覆讀不懂，先用詞找的顏色'); } } catch (e) { if (e.name !== 'AbortError') toast(e.message, { tone: 'bad' }); } setBusy(null); };
  const shoot = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; setBusy('photo'); try { const list = await colorsOf(f); setPhoto(list); const c = leadOf(list); onPick(mend({ id: 'draft', name: nameOf(c) + '色', desc: '從照片取的顏色', k: themeFrom(c) })); } catch { toast('這張照片打不開，換一張試試', { tone: 'bad' }); } setBusy(null); };
  return html`<section class="thm-start"><h3>從哪裡開始</h3>
    <div class="thm-dots" role="group" aria-label="從一個顏色開始">${QUICK.map((c) => html`<button type="button" key=${c} style=${{ background: c }} aria-label=${nameOf(c)} title=${nameOf(c)} onClick=${() => onPick(mend({ id: 'draft', name: nameOf(c) + '色', desc: '', k: themeFrom(c) }))} />`)}<label class="thm-any" title="任何顏色"><${Icon} n="plus" /><input type="color" aria-label="任何顏色" onChange=${(e) => { const c = toHex(e.target.value); onPick(mend({ id: 'draft', name: nameOf(c) + '色', desc: '', k: themeFrom(c) })); }} /></label></div>
    <div class="thm-from"><${Btn} icon="image" busy=${busy === 'photo'} onClick=${shoot}>從照片取色</${Btn}><${Btn} icon="copy" onClick=${now}>從現在這套改</${Btn}></div>
    ${photo && html`<div class="thm-dots" role="group" aria-label="照片裡的顏色">${photo.map((c) => html`<button type="button" key=${c.hex} style=${{ background: c.hex }} aria-label=${nameOf(c.hex)} title=${nameOf(c.hex)} onClick=${() => onPick(mend({ id: 'draft', name: nameOf(c.hex) + '色', desc: '從照片取的顏色', k: themeFrom(c.hex) }))} />`)}<small>照片裡的顏色</small></div>`}
    <${Input} icon="sparkles" value=${text} onInput=${set} onEnter=${() => words()} placeholder="說一種感覺，例如：雨天的咖啡店" aria-label="用一句話描述想要的感覺" maxlength="60" end=${busy === 'words' ? html`<${IconBtn} n="square" size="s" label="停止" onClick=${() => { stop.current?.abort(); setBusy(null); }} />` : html`<${IconBtn} n="arrow-right" size="s" label="請芝芝配色" disabled=${!text.trim()} onClick=${() => words()} />`} />
    <div class="thm-ideas">${IDEAS.map((s) => html`<button type="button" key=${s} disabled=${!!busy} onClick=${() => { set(s); words(s); }}>${s}</button>`)}</div>
    <small class="thm-by">${busy === 'words' ? html`<${Spinner} size=${14} /> 正在配色` : smart ? '由芝芝配色，之後每個顏色都還能改。' : '還沒有接上模型，會從句子裡的詞找顏色。'}</small></section>`;
}

function Maker({ from, draft, close, bind }) {
  const first = useRef(from ? structuredClone(from) : null), [t, setT] = useState(() => (draft ? structuredClone(draft) : first.current)), [mode, setMode] = useState(isDark.peek() ? 'dark' : 'light'), [busy, setBusy] = useState(null), [bad, setBad] = useState([]), [touched, touch] = useState(false);
  const put = (x) => { setT((o) => ({ ...x, id: o?.id || 'draft', name: o && touched ? o.name : x.name })); };
  useEffect(() => { tryTheme(t, mode); if (t) requestAnimationFrame(() => setBad(['light', 'dark'].flatMap((m) => measure({ ...t, id: 'draft' }, m)).filter((x) => !x.ok))); }, [t, mode]);
  useEffect(() => () => tryTheme(null), []);
  bind.draft = t; bind.dirty = !!t && JSON.stringify(t) !== JSON.stringify(first.current);
  const save = () => { const s = saveTheme({ id: t.id, name: (t.name || '').trim() || '我的主題', desc: t.desc || '', k: t.k, vars: t.vars }); bind.saved = true; tryTheme(null); close(s.id); toast(`「${s.name}」已儲存並換上`, { icon: 'check-circle' }); };
  const color = (p, v) => { const c = toHex(v); if (c) setT({ ...t, k: { ...t.k, [p]: c } }); };
  return html`<div class="thm-make">
    ${(!t || !from) && html`<${Start} onPick=${put} busy=${busy} setBusy=${setBusy} now=${() => put({ name: themeOf(themeNow.peek()).name + '（我的）', desc: '', k: sixOf(themeNow.peek()) })} />`}
    ${t && html`<hr /><${Field} label="名稱"><${Input} value=${t.name} maxlength="12" onInput=${(name) => { touch(true); setT({ ...t, name }); }} aria-label="主題名稱" /></${Field}>
      <${Field} label="六個顏色"><div class="thm-six">${PARTS.map(([p, name, use]) => html`<label key=${p}><span class="thm-sw" style=${{ background: t.k[p] }}><input type="color" value=${t.k[p]} aria-label=${name} onInput=${(e) => color(p, e.target.value)} /></span><span><b>${name}</b><small>${use}</small></span><code>${t.k[p]}</code></label>`)}</div></${Field}>
      <${Field} label="看看樣子"><${Seg} block label="預覽白天或夜晚" value=${mode} onChange=${setMode} options=${[{ v: 'light', label: '白天', icon: 'sun' }, { v: 'dark', label: '夜晚', icon: 'moon' }]} /></${Field}>
      ${bad.length ? html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => setT(mend(t))}>幫我調整</${Btn}>`}>${bad.length > 3 ? `有 ${bad.length} 個地方不夠清楚` : bad.map((x) => `${x.mode === 'dark' ? '夜晚' : '白天'}的${x.name}`).join('、') + '不夠清楚'}</${Note}>` : html`<p class="thm-ok"><${Icon} n="check" />白天和夜晚的字都看得清楚</p>`}`}
    <footer><${Btn} kind="plain" onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!t || !!busy} onClick=${save}>儲存並套用</${Btn}></footer></div>`;
}
// 沒儲存就關掉也不會白做：提示上可以接著編輯
export function openMaker(theme, draft) {
  const bind = {}, s = sheet(({ close }) => html`<${Maker} from=${theme} draft=${draft} close=${close} bind=${bind} />`, { title: theme ? '編輯主題' : '做一套自己的', side: true, clear: true, cls: 'is-look is-maker' });
  s.done.then((id) => { tryTheme(null); if (!id && !bind.saved && bind.dirty) toast('剛剛的配色沒有儲存', { action: { label: '接著編輯', run: () => openMaker(theme, bind.draft) } }); }); return s.done;
}
export function dropMine(t) {
  const at = settings.peek('theme.mine', []), used = settings.peek('theme.id') === t.id, night = settings.peek('theme.night') === t.id; settings.set('theme.mine', at.filter((x) => x.id !== t.id)); import('../../core/theme.mjs').then(({ dropTheme }) => dropTheme(t.id)); if (used) pickTheme(BUILTIN[0].id); if (night) settings.set('theme.night', null);
  toast(`已刪除「${t.name}」`, { action: { label: '復原', run: () => { saveTheme(t, { use: used }); if (night) settings.set('theme.night', t.id); } } });
}
