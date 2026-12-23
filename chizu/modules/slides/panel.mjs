// 右邊的設定（手機是從下面升起來的一頁）：版型、主題、動畫、內容。每個選項都用現在這一張直接畫給你看。
import { html, useMemo } from '../../core/lib.mjs';
import { IconBtn, Seg, Field, Input, Options, Slider, ColorDots, ColorField, Select, toast, cx, Icon } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { userFonts } from '../../core/fonts.mjs';
import { LAYOUTS, newSlide, unseen, norm, slim, ratioOf } from './model.mjs';
import { LOOKS, ACCENTS, FACES, lookOf } from './looks.mjs';
import { withLayout, setLayout, setLook, setRatio } from './deck.mjs';
import { Thumb } from './page.mjs';
import { RatioPicker } from './new.mjs';
import { SlideForm } from './form.mjs';
import { Switch } from './bits.mjs';
import { unlockAll } from './free.mjs';

const SAMPLE = { cover: { title: '封面標題', sub: '副標題', by: '名字' }, section: { title: '章節名稱' }, bullets: { title: '標題', items: ['第一個重點', '第二個重點', '第三個重點'] }, two: { title: '標題', heads: ['左邊', '右邊'], items: [{ t: '重點', c: 0 }, { t: '重點', c: 0 }, { t: '重點', c: 1 }, { t: '重點', c: 1 }] }, image: { title: '標題', items: ['重點', '重點'] }, photo: { title: '' }, gallery: { title: '標題' }, quote: { items: [{ t: '一句話', d: '誰說的' }] }, big: { title: '標題', items: [{ t: '87%', d: '說明' }] }, compare: { title: '標題', heads: ['之前', '之後'], items: [{ t: '重點', c: 0 }, { t: '重點', c: 0 }, { t: '重點', c: 1 }, { t: '重點', c: 1 }] }, timeline: { title: '標題', items: [{ w: '一月', t: '事情' }, { w: '二月', t: '事情' }, { w: '三月', t: '事情' }] }, steps: { title: '標題', items: [{ t: '步驟' }, { t: '步驟' }, { t: '步驟' }] }, table: { title: '標題', table: { rows: [['欄名', '欄名', '欄名'], ['內容', '內容', '內容'], ['內容', '內容', '內容']], head: true } }, chart: { title: '標題', table: { rows: [['', '數值'], ['一', '3'], ['二', '5'], ['三', '4']], head: true }, chart: { type: 'bar' } }, thanks: { title: '謝謝' }, free: { els: [{ id: 'a', k: 'text', x: 120, y: 90, w: 460, h: 60, size: 46, weight: 700, t: '文字' }, { id: 'b', k: 'shape', s: 'round', x: 700, y: 120, w: 380, h: 260, fill: 'soft' }, { id: 'c', k: 'shape', s: 'ellipse', x: 160, y: 300, w: 220, h: 220, fill: 'accent' }] } };
const samples = Object.fromEntries(LAYOUTS.map((l) => [l.id, { ...newSlide(l.id, SAMPLE[l.id]), id: 'sample-' + l.id }]));
/** 版型一格一格。fresh：新增用的，放示範內容；不然就是把這一張換過去的樣子 */
export function LayoutGrid({ deck, i = 0, fresh, value, onPick }) {
  const slide = deck.slides[i], list = useMemo(() => LAYOUTS.map((l) => ({ l, deck: { ...deck, slides: fresh ? [samples[l.id]] : deck.slides.map((s, k) => (k === i ? withLayout(deck, i, l.id) : s)) } })), [fresh ? 0 : slide, deck.look, deck.ratio, fresh ? 0 : i, fresh]), tall = ratioOf(deck.ratio).h > ratioOf(deck.ratio).w;
  return html`<div class=${cx('sl-lays', tall && 'is-tall')}>${list.map(({ l, deck: d }) => html`<button type="button" key=${l.id} class=${cx('sl-lay', value === l.id && 'is-on')} aria-pressed=${value === undefined ? undefined : value === l.id} onClick=${() => onPick(l.id)}><${Thumb} deck=${d} i=${fresh ? 0 : i} /><span>${l.name}</span></button>`)}</div>`;
}
function LayoutTab({ ed }) {
  const { deck, i, slide } = ed, s = norm(slide), left = unseen(slide), locked = s.els.filter((e) => e.lock).length;
  return html`${left.length > 0 && html`<p class="sl-hint">這個版型沒有放：${left.join('、')}。內容還留著，換別的版型就會出現。</p>`}${s.lay === 'free' && html`<p class="sl-hint">每樣東西都可以自己搬。換成其他版型會照內容重新排。${locked > 0 && html`<button type="button" onClick=${() => unlockAll(ed)}>解鎖 ${locked} 個鎖住的東西</button>`}</p>`}
    ${s.lay === 'image' && html`<${Field} label="圖放哪一邊"><${Seg} block value=${s.side || 'right'} onChange=${(side) => ed.change((q) => slim({ ...q, side: side === 'left' ? 'left' : '' }), { label: '圖換邊' })} options=${[{ v: 'left', label: '左' }, { v: 'right', label: '右' }]} /></${Field}>`}
    <${LayoutGrid} deck=${deck} i=${i} value=${s.lay} onPick=${(lay) => { const had = s.els.length; setLayout(ed.id, slide.id, lay); if (s.lay === 'free' && had) toast('已照內容重新排', { undo: true }); }} />`;
}
function ThemeTab({ ed }) {
  const { deck, i, id } = ed, look = deck.look || {}, T = lookOf(look.theme), decks = useMemo(() => LOOKS.map((t) => ({ t, deck: { ...deck, look: { ...look, theme: t.id, accent: '', bg: '', title: '', body: '' } } })), [deck.slides[i], deck.ratio, look.size]), faces = [{ v: '', label: '跟主題一樣' }, ...FACES, ...userFonts.value.map((f) => ({ v: f.id, label: f.name }))];
  return html`<div class="sl-looks">${decks.map(({ t, deck: d }) => html`<button type="button" key=${t.id} class=${cx('sl-look', T.id === t.id && 'is-on')} aria-pressed=${T.id === t.id} onClick=${() => setLook(id, { theme: t.id, accent: '', bg: '', title: '', body: '' })}><${Thumb} deck=${d} i=${i} /><b>${t.name}</b></button>`)}</div>
    <${Field} label="主色"><${ColorDots} value=${look.accent || T.colors.accent} colors=${ACCENTS} onChange=${(c) => c && setLook(id, { accent: c }, { merge: 'slides:look' + id })} /></${Field}>
    <${Field} label="底色" row><${ColorField} value=${look.bg || T.colors.bg} onChange=${(c) => setLook(id, { bg: c || '' }, { merge: 'slides:look' + id })} />${(look.bg || look.accent) && html`<button type="button" class="sl-link" onClick=${() => setLook(id, { bg: '', accent: '' })}>用原本的顏色</button>`}</${Field}>
    <${Field} label="標題字體"><${Select} value=${look.title || ''} options=${faces} onChange=${(v) => setLook(id, { title: v })} /></${Field}><${Field} label="內文字體"><${Select} value=${look.body || ''} options=${faces} onChange=${(v) => setLook(id, { body: v })} /></${Field}>
    <${Field} label="字的大小"><${Seg} block value=${look.size || 'm'} onChange=${(v) => setLook(id, { size: v === 'm' ? '' : v })} options=${[{ v: 's', label: '小' }, { v: 'm', label: '中' }, { v: 'l', label: '大' }]} /></${Field}>
    <${Field} label="比例"><${RatioPicker} value=${deck.ratio || '16:9'} onChange=${(r) => setRatio(id, r, ratioOf)} /></${Field}>
    <${Field} label="頁尾"><${Input} value=${deck.foot || ''} placeholder="每一頁下面的小字，例如課名" onInput=${(foot) => store.update(id, { foot }, { label: '改頁尾', merge: 'slides:foot' + id })} /></${Field}><${Switch} label="顯示頁碼" on=${deck.no !== false} onChange=${(no) => store.update(id, { no }, { label: '頁碼' })} />`;
}
export const TRANS = [{ v: 'none', label: '沒有', icon: 'square' }, { v: 'fade', label: '淡入', icon: 'circle-half' }, { v: 'push', label: '推移', icon: 'arrow-right' }, { v: 'magic', label: '神奇移動', icon: 'magic-wand' }];
function MotionTab({ ed }) {
  const { deck, slide, id } = ed, all = deck.trans || 'fade', auto = deck.auto || {}, setAuto = (p) => store.update(id, { auto: { ...auto, ...p } }, { label: '自動播放', merge: 'slides:auto' + id }), every = deck.slides.every((s) => s.build === 'each');
  const saveAll = (fn, label) => store.update(id, { slides: deck.slides.map(fn) }, { label });
  return html`<${Field} label="換頁" hint=${all === 'magic' ? '前後兩張有同一段字或同一張圖時，會從舊的位置滑到新的位置。' : ''}><${Options} cols=${2} value=${all} options=${TRANS} onChange=${(trans) => store.update(id, { trans, slides: deck.slides.map((s) => (s.trans ? slim({ ...s, trans: '' }) : s)) }, { label: '換頁動畫' })} /></${Field}>
    <${Field} label="只有這一張"><${Select} value=${slide.trans || ''} options=${[{ v: '', label: '跟整份一樣' }, ...TRANS.map(({ v, label }) => ({ v, label }))]} onChange=${(trans) => ed.change((s) => slim({ ...s, trans }), { label: '換頁動畫' })} /></${Field}>
    <${Switch} label="這一張逐項出現" hint="按一下出來一項" on=${slide.build === 'each'} onChange=${(on) => ed.change((s) => slim({ ...s, build: on ? 'each' : '' }), { label: '逐項出現' })} /><${Switch} label="每一張都逐項出現" on=${every} onChange=${(on) => saveAll((s) => slim({ ...s, build: on ? 'each' : '' }), '逐項出現')} />
    <${Switch} label="自動播放" hint="放在展場或當背景時用" on=${!!auto.on} onChange=${(on) => setAuto({ on, sec: auto.sec || 8 })} />${auto.on && html`<${Field} label="每張停幾秒"><${Slider} value=${auto.sec || 8} min=${2} max=${60} onChange=${(sec) => setAuto({ sec })} format=${(v) => v + ' 秒'} label="每張停幾秒" /></${Field}><${Switch} label="播完從頭再來" on=${!!auto.loop} onChange=${(loop) => setAuto({ loop })} />`}`;
}
const TABS = [{ v: 'layout', label: '版型' }, { v: 'theme', label: '主題' }, { v: 'motion', label: '動畫' }, { v: 'content', label: '內容' }];
export function Panel({ ed, bare }) {
  const body = html`<div class="sl-form">${ed.tab === 'theme' ? html`<${ThemeTab} ed=${ed} />` : ed.tab === 'motion' ? html`<${MotionTab} ed=${ed} />` : ed.tab === 'content' ? html`<${SlideForm} key=${ed.slide.id} ed=${ed} />` : html`<${LayoutTab} ed=${ed} />`}</div>`;
  if (bare) return body;
  return html`<aside class="sl-panel" aria-label="設定"><header><${Seg} block value=${ed.tab} onChange=${ed.setTab} options=${TABS} /><${IconBtn} n="x" size="s" label="關掉" onClick=${() => ed.setTab('')} /></header><div class="sl-panel-s">${body}</div></aside>`;
}
export { Icon };
