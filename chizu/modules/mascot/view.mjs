// 芝芝的房間：一邊是牠，一邊挑帽子衣服、個性、動作、角色。點下去馬上換，不用按儲存。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { Page, Btn, IconBtn, Icon, Field, Seg, Toggle, Options, List, Row, Note, sheet, toast, prompt, confirm, pickFiles, download, reduced, cx } from '../../core/ui.mjs';
import { Chizu, ChizuFace, lookNow, festiveNow, skipHoliday, checkHoliday, HAT_NAMES, OUTFIT_NAMES, COAT_NAMES, STATE_NAMES } from '../../mascot/index.mjs';
import { Body } from './body.mjs';
import { Acts, usePlay } from './acts.mjs';
import { Bodies, FormFace } from './bodies.mjs';
import { NATURES, SIZE_LIST, WHEN, TOUCH, isOn, whenNow, touchNow, natureNow, sizeNow, bodyNow, sets, saveSet, wear, wearing, put, setWhen, setTouch, allTouch, showPet, hidePet, remember, putBack } from './pet.mjs';

const TABS = [{ v: '', label: '造型' }, { v: 'nature', label: '個性' }, { v: 'acts', label: '動作' }, { v: 'who', label: '角色' }], SHOW = Object.keys(STATE_NAMES), names = (o) => Object.entries(o);
const dress = (p) => { if (p.hat) skipHoliday(); if (bodyNow()) put('body', null); put('look', { ...settings.peek('mascot.look', {}), ...p }); };

// ── 牠 ──
function Stage({ size, show, setShow, now }) {
  const [poke, setPoke] = useState(0), state = now.state || SHOW[show], turn = (d) => { now.play(null); setShow((show + d + SHOW.length) % SHOW.length); };
  return html`<section class="ms-stage"><button type="button" class="ms-cat" aria-label=${`現在是${STATE_NAMES[state]}，點一下看下一個動作`} onClick=${() => { setPoke(poke + 1); turn(1); }}><${Body} state=${state} size=${size} look=${lookNow()} still=${reduced.value} poke=${poke} /></button>
    ${now.state && now.say ? html`<p class="ms-say" aria-live="polite">${now.say}</p>` : html`<div class="ms-pose"><${IconBtn} n="chevron-left" size="s" label="上一個動作" onClick=${() => turn(-1)} /><b aria-live="polite">${STATE_NAMES[state]}</b><${IconBtn} n="chevron-right" size="s" label="下一個動作" onClick=${() => turn(1)} /></div>`}</section>`;
}

// ── 造型 ──
const Pick = ({ label, value, list, onChange, draw, cls }) => html`<section class="cz-sec"><header><h2>${label}</h2></header><div class=${cx('ms-picks', cls)} role="radiogroup" aria-label=${label}>${list.map(([id, name]) => html`<button type="button" role="radio" key=${id} aria-checked=${value === id} class=${value === id ? 'is-on' : ''} onClick=${() => onChange(id)}>${draw(id)}<span>${name}</span></button>`)}</div></section>`;
const short = (n) => (v) => (!v.trim() ? '名字不能空白' : [...v.trim()].length > n ? `最多 ${n} 個字` : '');
async function keepSet() { const l = lookNow(false), t = await prompt({ title: '幫這一套取個名字', validate: short(12), value: [...(bodyNow()?.title || (l.outfit === 'none' ? HAT_NAMES[l.hat] + '芝芝' : `${HAT_NAMES[l.hat]}＋${OUTFIT_NAMES[l.outfit]}`))].slice(0, 12).join('') }); if (t?.trim()) { saveSet(t.trim()); toast('存好了', { icon: 'check', undo: true }); } }
const manage = () => sheet(() => html`<${Manage} />`, { title: '我的搭配', size: 's' });
function Manage() { const list = sets(); return list.length ? html`<${List}>${list.map((s) => html`<${Row} key=${s.id} title=${s.title} lead=${html`<${SetFace} s=${s} size=${40} />`} end=${html`<${IconBtn} n="pencil" size="s" label=${`改「${s.title}」的名字`} onClick=${async () => { const t = await prompt({ title: '改名字', value: s.title, validate: short(12) }); if (t?.trim()) store.update(s.id, { title: t.trim() }, { label: '改名字' }); }} /><${IconBtn} n="trash-2" size="s" label=${`刪除「${s.title}」`} onClick=${() => { store.remove(s.id, { label: `刪除搭配「${s.title}」` }); toast('已移到垃圾桶', { undo: true }); }} />`} />`)}</${List}>` : html`<p class="ms-hint">沒有存著的搭配了。</p>`; }
const SetFace = ({ s, size = 52 }) => { const b = s.body && store.get(s.body); return b && !b.deletedAt ? (b.form !== 'pic' ? html`<span class="ms-form-face" style=${{ width: size + 'px', height: size + 'px' }}><${FormFace} o=${b} size=${size} /></span>` : html`<${Body} body=${b} size=${size} still />`) : html`<${ChizuFace} size=${size} hat=${s.look?.hat || 'plain'} coat=${s.look?.coat || 'cream'} animated=${false} />`; };
function Wardrobe() {
  const l = lookNow(), fest = festiveNow(), own = bodyNow(), list = sets(), on = own ? null : l;
  return html`${own && html`<${Note} icon="shirt">現在是「${own.title}」。帽子和衣服只有芝芝能穿，選了就會換回芝芝。</${Note}>`}
    <${Pick} label="帽子" value=${on?.hat} list=${names(HAT_NAMES)} onChange=${(hat) => dress({ hat })} draw=${(id) => html`<${ChizuFace} size=${56} hat=${id} coat=${l.coat} animated=${false} />`} />
    <${Field} label=${fest ? `節日自動換帽子（現在是${fest.name}）` : '節日自動換帽子'} row><${Toggle} label="節日自動換帽子" on=${settings.get('mascot.holiday', true)} onChange=${(v) => { put('holiday', v); put('skip', undefined); }} /></${Field}>
    <${Pick} label="衣服" value=${on?.outfit} list=${names(OUTFIT_NAMES)} cls="is-tall" onChange=${(outfit) => dress({ outfit })} draw=${(id) => html`<${Chizu} state="idle" size=${76} hat=${l.hat} outfit=${id} coat=${l.coat} animated=${false} label="" />`} />
    <${Pick} label="毛色" value=${on?.coat} list=${names(COAT_NAMES)} onChange=${(coat) => dress({ coat })} draw=${(id) => html`<${ChizuFace} size=${56} hat=${l.hat} coat=${id} animated=${false} />`} />
    <section class="cz-sec"><header><h2>我的搭配</h2><span class="sp" />${!!list.length && html`<${Btn} kind="plain" size="s" onClick=${manage}>管理</${Btn}>`}</header><div class="ms-picks">${list.map((s) => html`<button type="button" key=${s.id} class=${wearing(s) ? 'is-on' : ''} onClick=${() => { skipHoliday(); wear(s); }}><${SetFace} s=${s} size=${56} /><span>${s.title}</span></button>`)}<button type="button" class="ms-new" onClick=${keepSet}><i><${Icon} n="plus" size=${22} /></i><span>存下這一套</span></button></div></section>`;
}

// ── 個性與互動 ──
const Switches = ({ list, value, onChange }) => html`<div class="ms-form">${list.map(([k, label]) => html`<${Field} key=${k} label=${label} row><${Toggle} label=${label} on=${value[k]} onChange=${(v) => onChange(k, v)} /></${Field}>`)}</div>`;
function Nature() {
  const w = whenNow(), t = touchNow(), any = Object.values(t).some(Boolean);
  return html`<section class="cz-sec"><header><h2>個性</h2></header><${Options} label="個性" value=${natureNow()} options=${NATURES} onChange=${(v) => put('nature', v)} /></section>
    <section class="cz-sec"><header><h2>大小</h2></header><${Seg} block label="大小" value=${sizeNow()} options=${SIZE_LIST} onChange=${(v) => put('size', v)} /></section>
    <section class="cz-sec"><header><h2>什麼時候出現</h2><span class="cz-side">${w.always ? '有事時會換個姿勢' : '只在這些時候出來'}</span></header><${Switches} list=${WHEN} value=${w} onChange=${setWhen} />${!Object.values(w).some(Boolean) && html`<p class="ms-hint">全部關掉的話，芝芝不會出現。</p>`}</section>
    <section class="cz-sec"><header><h2>互動</h2><span class="sp" /><${Btn} kind="plain" size="s" onClick=${() => allTouch(!any)}>${any ? '全部關掉' : '全部打開'}</${Btn}></header><${Switches} list=${TOUCH} value=${t} onChange=${setTouch} /></section>`;
}

// ── 整頁 ──
async function bringIn() {
  const [f] = await pickFiles({ accept: '.json,application/json' }); if (!f) return; try { if (f.size > 60e6) throw new Error('這個檔案太大了。'); const { readPet, applyPet } = await import('./share.mjs'), p = readPet(await f.text()), old = remember(), about = ['一套搭配', p.body && `角色「${p.body.title}」`, p.acts.length && `${p.acts.length} 個動作`].filter(Boolean).join('、'); if (!(await confirm({ title: `換成「${p.name}」？`, text: `會加入${about}，現在這一套不會不見。`, ok: '換上' }))) return; await applyPet(p); const step = store.lastTx; toast('換好了', { icon: 'check', action: { label: '復原', run: () => { store.undoStep(step); putBack(old); } } }); } catch (e) { toast(e.message || '讀不懂這個檔案', { tone: 'bad', ms: 5000 }); }
}
async function sendOut() { const { packPet } = await import('./share.mjs'), solid = (bodyNow()?.form || 'pic') !== 'pic', p = await packPet(bodyNow()?.title || '我的芝芝'); download(JSON.stringify(p), `${p.name}.chizu-pet.json`, 'application/json'); toast(solid ? '匯出好了，不含模型檔' : '匯出好了', { icon: 'check' }); }
function reset() { const old = remember(); ['look', 'size', 'nature', 'when', 'touch', 'body', 'holiday', 'skip'].forEach((k) => put(k, undefined)); settings.set('remind.pet', undefined); toast('回到原本的樣子了', { action: { label: '復原', run: () => putBack(old) } }); }

export default function Room({ path, pane }) {
  const tab = TABS.some((t) => t.v === path[0]) ? path[0] : '', [show, setShow] = useState(0), now = usePlay(), on = isOn(); useEffect(() => { checkHoliday(); }, []);
  const more = [{ label: '匯出這一套', icon: 'share', run: sendOut }, { label: '匯入別人的', icon: 'download', run: bringIn }, '-', { label: '回到原本的樣子', icon: 'rotate-ccw', run: reset }];
  return html`<${Page} title="芝芝的房間" class="ms" more=${more}><div class="ms-room">
    <div class="ms-left"><${Stage} size=${{ narrow: 168, mid: 230 }[pane.size] || 290} show=${show} setShow=${setShow} now=${now} />
      ${on ? html`<${Btn} block size="l" icon="house" onClick=${hidePet}>讓牠回房間</${Btn}>` : html`<${Btn} block size="l" kind="primary" onClick=${() => showPet()}>放到桌面上</${Btn}>`}</div>
    <div class="ms-right"><${Seg} block label="芝芝的房間" value=${tab} options=${TABS} onChange=${(v) => pane.go('#/mascot' + (v ? '/' + v : ''), { replace: true })} />
      <div class="ms-tab" key=${tab}>${tab === 'nature' ? html`<${Nature} />` : tab === 'acts' ? html`<${Acts} now=${now} />` : tab === 'who' ? html`<${Bodies} now=${now} />` : html`<${Wardrobe} />`}</div></div>
  </div></${Page}>`;
}
