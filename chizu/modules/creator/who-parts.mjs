// 角色頁下半部的每一段。沒有內容的段落不出現，要加從最下面那一排。
import { html } from '../../core/lib.mjs';
import { RadarChart } from '../../charts/radar.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Btn, Icon, IconBtn, Img, copyText, lightbox, toast } from '../../core/ui.mjs';
import { bondAt, people } from './data.mjs';
import { Portrait, looksOf } from './portrait.mjs';
import { EditBtn, Part } from './kit.mjs';
import { Body, Linked } from './linked.mjs';
import { editBond, editLine, editLook, editMoment, editSkill, editStats, editTurn, editVoice } from './who-edit.mjs';
import { birthOf } from './check.mjs';

/** 好感一路怎麼變：每一章一個點，中線是「沒感覺」 */
export function FeelLine({ bond, chapters, width = 120 }) {
  const pts = chapters.map((c, i) => [i, bondAt(bond, c.id, chapters).v]).filter(([, v]) => v !== null); if (!pts.length) return null; const step = chapters.length > 1 ? (width - 12) / (chapters.length - 1) : 0, x = (i) => 6 + i * step, y = (v) => 16 - v * 0.12, last = pts.at(-1);
  return html`<svg class=${'cr-feelline ' + (last[1] < 0 ? 'is-cold' : 'is-warm')} width=${width} height="32" viewBox=${`0 0 ${width} 32`} role="img" aria-label=${`好感 ${last[1]}`}><path class="mid" d=${`M0 16H${width}`} />${pts.length > 1 && html`<path d=${'M' + pts.map(([i, v]) => `${x(i)} ${y(v)}`).join('L')} />`}${pts.map(([i, v]) => html`<circle key=${i} cx=${x(i)} cy=${y(v)} r=${i === last[0] ? 3.6 : 2.2} />`)}</svg>`;
}
export function Bonds({ p, w, chapters }) {
  const all = people.all(), by = new Map(all.map((x) => [x.id, x])), out = p.links.filter((l) => by.has(l.to)).map((l) => ({ ...l, from: p.id })), back = all.filter((x) => x.id !== p.id).flatMap((x) => x.links.filter((l) => l.to === p.id).map((l) => ({ ...l, from: x.id }))).filter((l) => !out.some((o) => o.to === l.from));
  const row = (l, other, rel) => { const v = bondAt(l, null, chapters).v; return html`<li key=${other.id + rel}><a href=${'#/creator/who/' + other.id}><${Portrait} p=${other} crop="face" /><span><b>${other.title}</b><small>${rel}${l.note ? '・' + l.note : ''}</small></span></a>${chapters.length > 1 ? html`<${FeelLine} bond=${l} chapters=${chapters} />` : null}${v !== null && html`<em class=${v < 0 ? 'is-cold' : ''}>${v > 0 ? '+' + v : v}</em>`}<${EditBtn} label=${`改和${other.title}的關係`} onClick=${() => editBond({ w, bond: l })} /></li>`; };
  if (!out.length && !back.length && all.length < 2) return null;
  return html`<${Part} title="關係" class="cr-bonds" action=${html`<${Btn} size="s" icon="plus" onClick=${() => editBond({ w, from: p.id })}>加關係</${Btn}>`}><ul>${out.map((l) => row(l, by.get(l.to), l.rel))}${back.map((l) => row(l, by.get(l.from), l.back || l.rel))}</ul></${Part}>`;
}
export function Powers({ p, stage, names }) {
  const stats = p.stats || [], skills = p.skills || []; if (!stats.length && !skills.length) return null;
  return html`<${Part} title="能力" class="cr-powers" action=${html`<${EditBtn} label="編輯能力值" n="sliders-horizontal" onClick=${() => editStats(p, stage)} />`}><div>${stats.length > 2 ? html`<div class="cr-radar"><${RadarChart} data=${stats.map((s) => ({ name: s.name, value: +s.value || 0 }))} max=${100} height=${230} name=${p.title} legend=${false} /></div>` : stats.length > 0 && html`<ul class="cr-bars">${stats.map((s) => html`<li key=${s.id}><span>${s.name}</span><i style=${{ '--v': (+s.value || 0) + '%' }} /><b>${s.value}</b></li>`)}</ul>`}
    <ul class="cr-skills">${skills.map((s) => html`<li key=${s.id}><button type="button" onClick=${() => editSkill(p, stage, s)}><b>${s.name}</b></button><${Linked} text=${s.text} names=${names} /></li>`)}<li><${Btn} size="s" kind="plain" icon="plus" onClick=${() => editSkill(p, stage)}>加技能</${Btn}></li></ul></div></${Part}>`;
}
export function Moments({ p, stage, w, names }) {
  const list = p.story || []; if (!list.length) return null; const born = birthOf(p, w?.work.now), at = (s) => (Number.isFinite(s.year) ? s.year : Number.isFinite(s.age) && born !== null ? born + s.age : null), sorted = [...list].sort((a, b) => (at(a) ?? 1e9) - (at(b) ?? 1e9));
  return html`<${Part} title="經歷" class="cr-moments" action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => editMoment(p, stage)}>加一件</${Btn}>`}><ol>${sorted.map((s) => { const y = at(s), age = Number.isFinite(s.age) ? s.age : y !== null && born !== null ? y - born : null; return html`<li key=${s.id}><button type="button" onClick=${() => editMoment(p, stage, s)} aria-label="編輯這段經歷"><b>${y ?? '？'}</b><small>${age === null ? '' : age < 0 ? '出生前' : s.after ? '身後' : `${age} 歲`}</small></button><${Linked} text=${s.text} names=${names} /></li>`; })}</ol></${Part}>`;
}
export function Lines({ p, stage, say }) {
  const list = p.lines || []; if (!list.length) return null;
  return html`<${Part} title="台詞" class="cr-lines" action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => editLine(p, stage)}>加一句</${Btn}>`}><ul>${list.map((l) => html`<li key=${l.id}><button type="button" onClick=${() => editLine(p, stage, l)}><q>${l.text}</q>${l.when && html`<small>${l.when}</small>`}</button><${IconBtn} n="volume-2" size="s" label="念出來" onClick=${() => say(l.text, 'zh-TW')} /><${IconBtn} n="copy" size="s" label="複製這句" onClick=${async () => toast(await copyText(l.text) ? '已複製' : '複製不了')} /></li>`)}</ul></${Part}>`;
}
export function Wear({ p, stage, onTry }) {
  const list = looksOf(p, 'outfit'); if (!list.length) return null;
  return html`<${Part} title="衣裝" class="cr-wear" action=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${() => editLook(p, stage, 'outfit')}>加一套</${Btn}>`}><ul>${list.map((l) => html`<li key=${l.id}><button type="button" aria-label=${`換上${l.name}`} onClick=${() => { onTry(l.id); document.querySelector('.cr-stand')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }}><${Portrait} p=${p} outfit=${l.id} crop="full" /></button><b>${l.name}<${EditBtn} label=${`編輯${l.name}`} onClick=${() => editLook(p, stage, 'outfit', l)} /></b>${l.note && html`<p>${l.note}</p>`}</li>`)}</ul></${Part}>`;
}
const SIDES = [['front', '正面'], ['side', '側面'], ['back', '背面']];
export function Turn({ p, stage }) {
  const has = SIDES.filter(([k]) => p.turn?.[k]?.length); if (!has.length) return null; const pics = has.map(([k, name]) => ({ ...p.turn[k][0], caption: `${p.title}　${name}` }));
  return html`<${Part} title="三視圖" class="cr-turn" action=${html`<${EditBtn} label="編輯三視圖" onClick=${() => editTurn(p, stage)} />`}><div>${has.map(([k, name], i) => html`<button type="button" key=${k} onClick=${() => lightbox(pics, i)}><${Img} id=${p.turn[k][0].blobId || p.turn[k][0].url} alt=${name} /><span>${name}</span></button>`)}</div></${Part}>`;
}
export function Voice({ p, stage }) {
  const v = p.voice; if (!v?.text && !v?.files?.length) return null; const play = async (f, e) => { const u = await blobs.url(f.blobId); if (!u) return toast('這個試音檔不在這台裝置上', { tone: 'warn' }); const el = e.currentTarget.closest('li').querySelector('audio'); if (!el.src) el.src = u; if (el.paused) el.play().catch(() => toast('這個檔案播不出來', { tone: 'bad' })); else el.pause(); };
  return html`<${Part} title="聲音" class="cr-voice" note=${v.cv ? `配音　${v.cv}` : ''} action=${html`<${EditBtn} label="編輯聲音" onClick=${() => editVoice(p, stage)} />`}>${v.text && html`<p>${v.text}</p>`}${v.files?.length > 0 && html`<ul>${v.files.map((f) => html`<li key=${f.blobId}><button type="button" onClick=${(e) => play(f, e)}><${Icon} n="play" />${f.name}</button><audio preload="none" /></li>`)}</ul>`}</${Part}>`;
}
export const Notes = ({ p, names }) => html`<${Part} title="筆記" class="cr-notes"><${Body} id=${p.id} blocks=${p.raw.blocks} names=${names} placeholder="想到什麼就寫，提到的角色和地點會自動連起來" /></${Part}>`;
