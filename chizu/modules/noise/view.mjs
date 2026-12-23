// 白噪音：一格就是一條音量。點一下打開，左右拖調大小聲；上面是組合，下面是播放、總音量、定時。
import { html, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Page, Icon, Chip, Btn, IconBtn, Slider, menu, prompt, toast, cx, usePress } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { noise, mine, playNoise, toggleNoise, setSound, setVolume, saveMix, dropMix, endIn, SOUNDS, PRESETS } from './player.mjs';
import { sameMix } from './sounds.mjs';
import { useLeft } from './quick.mjs';

const TIMES = [15, 30, 45, 60, 90, 120];
// 一格音量。手指左右拖＝音量，點一下＝開關；鍵盤用裡面藏著的拉桿
function Fader({ s, v }) {
  const g = useRef(null), last = useRef(v || 0.5), [drag, setDrag] = useState(false), pct = Math.round(v * 100); if (v) last.current = v;
  const toggle = () => setSound(s.id, v ? 0 : last.current || 0.5);
  const down = (e) => { if (e.button) return; g.current = { x: e.clientX, v: v || 0, w: e.currentTarget.offsetWidth, moved: false, id: e.pointerId, el: e.currentTarget }; };
  const move = (e) => { const o = g.current; if (!o) return; const dx = e.clientX - o.x; if (!o.moved) { if (Math.abs(dx) < 7) return; o.moved = true; o.x = e.clientX; o.el.setPointerCapture(o.id); setDrag(true); return; } setSound(s.id, Math.max(0.03, Math.min(1, o.v + (e.clientX - o.x) / o.w))); };
  const up = () => { const o = g.current; g.current = null; setDrag(false); if (o && !o.moved) toggle(); };
  return html`<div class=${cx('nz-f', v > 0 && 'is-on', drag && 'is-drag')} style=${{ '--v': pct + '%' }} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${() => { g.current = null; setDrag(false); }}><i /><${Icon} n=${s.icon} /><span>${s.name}</span>${v > 0 && html`<b class="num" aria-hidden="true">${pct}</b>`}
    <input type="range" min="0" max="100" step="5" value=${pct} aria-label=${`${s.name}的音量`} aria-valuetext=${v ? `${pct}` : '沒開'} onPointerDown=${(e) => e.preventDefault()} onInput=${(e) => setSound(s.id, +e.target.value / 100)} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } }} /></div>`;
}
function Combo({ p, own }) {
  const s = noise.value, on = sameMix(s.mix, p.mix), press = usePress(own ? (at) => menu(at, [{ label: '刪掉這個組合', icon: 'trash', danger: true, run: () => { const back = dropMix(p.id); toast(`「${p.name}」刪掉了`, { action: { label: '復原', run: back } }); } }], { title: p.name }) : null);
  return html`<${Chip} on=${on} ...${press} onClick=${(e) => { press.onClick(e); if (!e.defaultPrevented) playNoise(p.id); }}>${p.name}</${Chip}>`;
}
export default function Noise() {
  const s = noise.value, own = mine(), has = Object.keys(s.mix).length > 0, known = [...own, ...PRESETS].some((p) => sameMix(p.mix, s.mix)), left = useLeft(s.until), vol = Math.round(settings.get('noise.vol', 0.8) * 100);
  usePlace({ title: '白噪音', text: () => (s.on ? `正在播「${s.name}」` : '沒有在播') });
  const save = async () => { const n = (await prompt({ title: '存成自己的組合', placeholder: '例如：趕稿的晚上', value: '', ok: '存起來', validate: (v) => (v.trim() ? '' : '取個名字，之後才找得到') }))?.trim(); if (n) { saveMix(n); toast(`存好了：${n}`); } };
  const timer = (e) => menu(e.currentTarget, [{ label: '一直放', checked: !s.until, run: () => endIn(null) }, ...TIMES.map((m) => ({ label: `${m} 分鐘後停`, run: () => { settings.set('noise.minutes', m); if (!s.on) playNoise(null, { minutes: m }); else endIn(m); } }))], { title: '慢慢變小聲，然後停掉' });
  return html`<${Page} title="白噪音" class="nz" actions=${has && !known && html`<${Btn} size="s" icon="plus" onClick=${save}>存成組合</${Btn}>`} foot=${html`<div class="nz-foot"><button type="button" class=${cx('nz-play', s.on && 'is-on')} aria-label=${s.on ? '停掉' : '播放'} title=${s.on ? '停掉' : '播放'} onClick=${toggleNoise}><${Icon} n=${s.on ? 'pause' : 'play'} /></button><div class="nz-now"><b>${s.blocked ? '點一下畫面就會出聲' : s.name || '點一種聲音開始'}</b><${Slider} label="總音量" value=${vol} onChange=${(v) => setVolume(v / 100)} /></div><${Btn} kind="plain" icon="timer" class="nz-t" onClick=${timer} aria-label=${left ? `${left} 分鐘後停，點一下修改` : '定時停止'}>${left ? `${left} 分` : '定時'}</${Btn}></div>`}>
    <div class="nz-sets" role="group" aria-label="組合">${own.map((p) => html`<${Combo} key=${p.id} p=${p} own />`)}${PRESETS.map((p) => html`<${Combo} key=${p.id} p=${p} />`)}</div>
    <div class="nz-g">${SOUNDS.map((x) => html`<${Fader} key=${x.id} s=${x} v=${s.mix[x.id] || 0} />`)}</div>
    <p class="nz-tip">點一下打開，左右拖調大小聲。沒有網路也能放。</p>
  </${Page}>`;
}
