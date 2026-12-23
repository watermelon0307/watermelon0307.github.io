// 一個角色：設定集的跨頁。左邊立繪和差分，右邊名字與基本資料，往下是能力、經歷、台詞、關係。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { collectionSource, Cell, editField } from '../../views/index.mjs';
import { snapshot } from '../../core/versions.mjs';
import { Btn, Chip, EditText, Icon, Page, Seg, copyText, pickFiles, removeObject, toast } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Gone, attempt } from '../home/life/kit.mjs';
import { savePhoto } from '../home/life/photo.mjs';
import { OWN_FIELDS, atStage, chaptersOf, people, roleName, saveWho, workOf, workUrl } from './data.mjs';
import { Portrait, artOf, looksOf } from './portrait.mjs';
import { EditBtn, toneOf } from './kit.mjs';
import { paletteOf, shade } from './tint.mjs';
import { Linked, useNames } from './linked.mjs';
import { LANGS, addStage, dropStage, editBasics, editDoll, editLine, editLook, editMoment, editNames, editSkill, editStats, editText, editTurn, editVoice } from './who-edit.mjs';
import { Bonds, Lines, Moments, Notes, Powers, Turn, Voice, Wear } from './who-parts.mjs';
import { Everyone } from './who-list.mjs';

export function WhoRoute({ path = [], query = {} }) {
  const p = people.get(path[0]); if (!path[0]) return html`<${Everyone} />`; if (!p) return html`<${Gone} what="這個角色" home="#/creator/who" />`;
  return html`<${Who} key=${p.id} base=${p} query=${query} />`;
}
export const describe = (p) => [`${p.title}${p.aliases?.length ? `（又叫 ${p.aliases.join('、')}）` : ''}`, [roleName(p.role), p.job, p.age && p.age + ' 歲', p.species].filter(Boolean).join('、'), p.line, p.traits?.length && '性格：' + p.traits.join('、'), p.persona, p.look && '外貌：' + p.look, (p.story || []).length && '經歷：' + p.story.map((s) => `${s.year ? s.year + ' 年 ' : ''}${s.text}`).join('；')].filter(Boolean).join('\n');
async function putArt(p, stage) { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (!f) return; await attempt(async () => { const pic = await savePhoto(f, { max: 2400 }); if (p.photo?.length && !stage) snapshot(p.id, '換立繪前'); saveWho(p.id, { photo: [pic] }, { stage, label: '換立繪' }); }, '立繪換好了'); }
const facts = (p, w) => [['年齡', Number.isFinite(p.age) ? `${p.age} 歲` : ''], ['生日', p.birthday], ['出生', Number.isFinite(p.birth) ? `${w?.work.era || ''} ${p.birth} 年`.trim() : ''], ['過世', p.died ? `${w?.work.era || ''} ${p.died.year ?? ''} 年`.trim() : ''], ['身高', p.height], ['性別', p.sex], ['種族', p.species], ['身分', p.job]].filter(([, v]) => v);

/** 立繪底下一排差分：點一下換臉、換衣服 */
function Looks({ p, stage, face, outfit, onFace, onOutfit }) {
  const faces = looksOf(p, 'face'), wears = looksOf(p, 'outfit'), art = artOf(p);
  return html`<div class="cr-looks">${art && html`<div class="cr-faces" role="radiogroup" aria-label="表情"><button type="button" role="radio" aria-checked=${!face} onClick=${() => onFace('')}><${Portrait} p=${p} outfit=${outfit} crop="face" alt="" /><span>平常</span></button>${faces.map((l) => html`<button type="button" key=${l.id} role="radio" aria-checked=${face === l.id} onClick=${() => onFace(l.id)} onDblClick=${() => !l.mood && editLook(p, stage, 'face', l)}><${Portrait} p=${p} face=${l.mood || l.id} outfit=${outfit} crop="face" alt="" /><span>${l.name}</span></button>`)}<button type="button" class="is-add" aria-label="加一個表情" onClick=${() => editLook(p, stage, 'face')}><i><${Icon} n="plus" /></i><span>表情</span></button></div>`}
    ${wears.length > 0 && html`<${Seg} size="s" label="服裝" value=${outfit} onChange=${onOutfit} options=${[{ v: '', label: '平常穿的' }, ...wears.map((l) => ({ v: l.id, label: l.name }))]} />`}</div>`;
}
function Palette({ p, stage, look }) {
  const list = p.palette || [], [busy, set] = useState(false), grab = async () => { set(true); await attempt(async () => { saveWho(p.id, { palette: await paletteOf(p, look) }, { stage, label: '從立繪抓顏色' }); }, '顏色抓好了'); set(false); };
  if (!list.length && !artOf(p)) return null;
  return html`<div class="cr-pal" aria-label="代表色">${list.map((c, i) => html`<button type="button" key=${c.hex + i} title=${`${c.name || ''} ${c.hex}`} onClick=${async () => toast(await copyText(c.hex) ? `已複製 ${c.hex}` : c.hex)}><i style=${{ background: c.hex, borderColor: shade(c.hex) }} /><span>${c.name}</span><small>${c.hex.toUpperCase()}</small></button>`)}<${Btn} size="s" kind="plain" icon="pipette" busy=${busy} onClick=${grab}>${list.length ? '重抓' : '從立繪抓顏色'}</${Btn}></div>`;
}
/** 使用者自己加的欄位（資料庫裡的欄位），跟內建的排在一起 */
function OwnFields({ id }) {
  const o = store.get(id), src = collectionSource(o.collectionId); if (!src) return null; const own = src.fields.filter((f) => !f.main && !OWN_FIELDS.has(f.id));
  return own.map((f) => html`<div key=${f.id} class="is-own"><dt><button type="button" title="欄位設定" onClick=${() => editField(src, f.id)}>${f.name}</button></dt><dd><${Cell} field=${f} value=${src.get(o, f.id)} item=${o} source=${src} onChange=${(v) => { try { src.set([id], f.id, v); } catch (e) { toast(e.message, { tone: 'warn' }); } }} /></dd></div>`);
}
const say = async (text, lang) => { const { speak, canSpeak } = await import('../../core/speech.mjs'); if (!canSpeak()) return toast('這個瀏覽器不會念字', { tone: 'warn' }); speak(text, { lang: lang === 'nan' || lang === 'x' ? 'zh-TW' : lang }); };

function Who({ base, query }) {
  const pane = usePane(), w = workOf(base.work?.[0]), stages = base.stages || [], [stage, setStage] = useState(stages.some((s) => s.id === query.at) ? query.at : ''), live = stages.some((s) => s.id === stage) ? stage : '', p = atStage(base, live);
  const [face, setFace] = useState(''), [outfit, setOutfit] = useState(''), names = useNames(w?.id, p.id), save = (patch, label) => saveWho(p.id, patch, { stage: live, label });
  useEffect(() => { setFace(''); setOutfit(''); }, [live]);
  usePlace({ title: `角色「${p.title}」`, ids: [p.id], text: () => describe(p), apply: (text) => save({ persona: text }, '改個性與動機') });
  const newStage = async () => { const id = await addStage(base); if (id) setStage(id); }, art = artOf(p, { face, outfit, crop: 'full' });
  const sheetOut = async () => (await import('./who-sheet.mjs')).exportSheet(p, w, { face, outfit });
  const empty = [['讀音', 'languages', !p.names?.length, () => editNames(p)], ['個性與動機', 'heart', !p.persona, () => editText(p, live, 'persona', '個性與動機', '想要什麼、害怕什麼、為什麼這樣做')], ['外貌', 'scan-face', !p.look, () => editText(p, live, 'look', '外貌', '別人第一眼會記得什麼')], ['能力', 'swords', !p.stats?.length && !p.skills?.length, () => editStats(p, live)], ['經歷', 'hourglass', !p.story?.length, () => editMoment(p, live)], ['台詞', 'message-square-quote', !p.lines?.length, () => editLine(p, live)], ['衣裝', 'shirt', !looksOf(p, 'outfit').length, () => editLook(p, live, 'outfit')], ['聲音', 'audio-lines', !p.voice?.text && !p.voice?.files?.length, () => editVoice(p, live)], ['三視圖', 'rotate-3d', !['front', 'side', 'back'].some((k) => p.turn?.[k]?.length), () => editTurn(p, live)]].filter((x) => x[2]);
  const more = () => [{ label: p.photo?.length ? '換立繪' : '放立繪', icon: 'image-up', run: () => putArt(p, live) }, { label: '調整替身', icon: 'person-standing', run: () => editDoll(p, live) }, { label: '加一個時期', icon: 'history', run: newStage }, live && { label: `刪除「${p.stageName}」`, icon: 'eraser', run: async () => { if (await dropStage(base, live)) setStage(''); } }, '-',
    { label: '加自訂欄位', icon: 'text-cursor-input', run: () => { const src = collectionSource(store.peek(p.id).collectionId); src && editField(src, null); } }, { label: '複製成新角色', icon: 'copy', run: async () => { const { id, raw, links, createdAt, updatedAt, archived, order, stages: s, ...rest } = base, made = people.add({ ...rest, title: base.title + '（副本）', links: [] }, { label: '複製角色' }); pane.go('#/creator/who/' + made.id); } }, { label: '改過的紀錄', icon: 'clock', run: () => import('../history/index.mjs').then((m) => m.openHistory(p.id)) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => { pane.go(w ? workUrl(w.id, 'who') : '#/creator/who', { replace: true }); removeObject(store.peek(p.id)); } }].filter(Boolean);
  return html`<${Page} title=${w?.title || '角色'} back=${() => pane.go(w ? workUrl(w.id, 'who') : '#/creator/who', { replace: true })} class="cr cr-who" wide actions=${art && html`<${Btn} icon="image-down" onClick=${sheetOut}>設定圖</${Btn}>`} more=${more} tabs=${stages.length > 0 && html`<${Seg} label="時期" value=${live} onChange=${setStage} options=${[{ v: '', label: '平常' }, ...stages.map((s) => ({ v: s.id, label: s.name }))]} />`}>
    <article class="cr-book" style=${{ '--wc': toneOf(p, toneOf(w)) }}>
      <div class="cr-stand"><div class="cr-stage">${art ? html`<${Portrait} p=${p} face=${face} outfit=${outfit} crop="full" />` : html`<div class="cr-noart"><${Portrait} p=${p} crop="bust" /><${Btn} icon="image-up" onClick=${() => putArt(p, live)}>放立繪</${Btn}><${Btn} kind="plain" icon="person-standing" onClick=${() => editDoll(p, live)}>先捏一個替身</${Btn}></div>`}</div><${Looks} p=${p} stage=${live} face=${face} outfit=${outfit} onFace=${setFace} onOutfit=${setOutfit} /></div>
      <div class="cr-id">
        <p class="cr-kick">${[roleName(p.role), p.stageName].filter(Boolean).join('・') || '角色'}</p>
        <h2 class="cr-name"><${EditText} value=${p.title} onSave=${(t) => t && save({ title: t }, '改名')} /></h2>
        ${p.names?.length > 0 && html`<p class="cr-read">${p.names.map((n) => html`<button type="button" key=${n.id} title=${`念${LANGS.find(([l]) => l === n.lang)?.[1] || ''}`} lang=${n.lang} onClick=${() => say(n.text, n.lang)}>${n.text}</button>`)}<${EditBtn} label="改讀音" onClick=${() => editNames(p)} /></p>`}
        <blockquote class="cr-says"><${EditText} multiline value=${p.line} placeholder="他是誰，或他會說的一句話" onSave=${(t) => save({ line: t }, '改一句話')} /></blockquote>
        <section class="cr-facts"><dl>${facts(p, w).map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}<${OwnFields} id=${p.id} /></dl><${Btn} size="s" kind="plain" icon="pencil-line" onClick=${() => editBasics(p, live)}>${facts(p, w).length ? '編輯' : '填基本資料'}</${Btn}></section>
        ${p.traits?.length > 0 && html`<p class="cr-traits">${p.traits.map((t) => html`<span key=${t}>${t}</span>`)}</p>`}
        ${p.persona && html`<section class="cr-prose"><h3>個性與動機<${EditBtn} label="編輯個性與動機" onClick=${() => editText(p, live, 'persona', '個性與動機')} /></h3><${Linked} text=${p.persona} names=${names} /></section>`}
        ${p.look && html`<section class="cr-prose"><h3>外貌<${EditBtn} label="編輯外貌" onClick=${() => editText(p, live, 'look', '外貌')} /></h3><${Linked} text=${p.look} names=${names} /></section>`}
        <${Palette} p=${p} stage=${live} look=${{ outfit }} />
      </div>
    </article>
    <div class="cr-rest"><${Bonds} p=${p} w=${w} chapters=${chaptersOf(w)} /><${Powers} p=${p} stage=${live} names=${names} /><${Moments} p=${p} stage=${live} w=${w} names=${names} /><${Lines} p=${p} stage=${live} say=${say} /><${Wear} p=${p} stage=${live} onTry=${setOutfit} /><${Turn} p=${p} stage=${live} /><${Voice} p=${p} stage=${live} /><${Notes} p=${base} names=${names} /></div>
    ${empty.length > 0 && html`<div class="cr-lack"><span>還可以寫</span>${empty.map(([name, icon, , run]) => html`<${Chip} key=${name} icon=${icon} onClick=${run}>${name}</${Chip}>`)}</div>`}
  </${Page}>`;
}
