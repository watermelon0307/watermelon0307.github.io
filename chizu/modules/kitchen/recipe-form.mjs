// 新增與修改食譜。貼上整段文字就會分好；材料一行一樣、步驟一行一步，用打字改最快。
import { html, useState } from '../../core/lib.mjs';
import { Area, Btn, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { Foot, attempt } from '../home/life/kit.mjs';
import { openForm } from '../home/life/form.mjs';
import { readPhoto, readWords } from '../home/life/read.mjs';
import { amount, readIngredient, readRecipe } from './recipe-text.mjs';
import { recipes } from './data.mjs';

const SHAPE = '{"title":"菜名","serves":幾人份數字,"minutes":總分鐘數字,"items":[{"name":"材料","qty":數字或null,"unit":"單位"}],"steps":["一步一句"]}';
const asLines = (r) => ({ ...r, itemsText: (r.items || []).map((i) => [i.name, amount(i), i.note && `（${i.note}）`].filter(Boolean).join(' ').replace(' （', '（')).join('\n'), stepsText: (r.steps || []).join('\n') });
const neat = (d) => ({ title: d.title || '', serves: d.serves || 2, minutes: d.minutes || null, items: (d.items || []).map((i) => (typeof i === 'string' ? readIngredient(i) : { name: i.name, qty: Number(i.qty) || null, max: null, unit: i.unit || '', note: i.note || '' })).filter((i) => i.name), steps: (d.steps || []).map(String).filter(Boolean) });

export const editRecipe = (value = {}) => openForm({
  title: value.id ? '修改食譜' : '新的食譜', value: { serves: 2, ...asLines(value) },
  fields: [{ id: 'title', label: '菜名', required: '取個菜名', placeholder: '番茄炒蛋', auto: !value.title }, { id: 'serves', label: '幾人份', type: 'step', min: 1, max: 30, half: true }, { id: 'minutes', label: '大概幾分鐘', type: 'number', unit: '分鐘', half: true },
    { id: 'itemsText', label: '材料', type: 'area', rows: 5, placeholder: '一行一樣\n番茄 2 顆\n雞蛋 3 顆\n鹽 少許' }, { id: 'stepsText', label: '步驟', type: 'area', rows: 5, placeholder: '一行一步\n蛋打散，炒到半熟先盛起來\n番茄炒 3 分鐘出汁', hint: '寫到「10 分鐘」的地方，煮的時候會變成計時器' },
    { id: 'photo', label: '照片', type: 'photo', more: true, ratio: '16/9' }, { id: 'tags', label: '標籤', type: 'tags', more: true }, { id: 'source', label: '出處', more: true, placeholder: '網址或書名' }, { id: 'note', label: '筆記', type: 'area', more: true, placeholder: '下次少放一點鹽' }],
  save: ({ itemsText, stepsText, ...d }) => {
    const body = { title: d.title, serves: d.serves || 2, minutes: d.minutes, photo: d.photo || [], tags: d.tags || [], source: d.source || '', note: d.note || '', items: String(itemsText || '').split('\n').filter((l) => l.trim()).map(readIngredient).filter((i) => i.name), steps: String(stepsText || '').split('\n').map((s) => s.trim()).filter(Boolean) };
    return value.id ? recipes.save(value.id, body, { label: `修改「${d.title}」` }) : recipes.add(body);
  }
});
export const newRecipe = (then, text = '') => sheet(({ close }) => html`<${Paste} text=${text} close=${close} then=${then} />`, { title: '加食譜', size: 'm' }).done;

function Paste({ text, close, then }) {
  const [t, set] = useState(text), [busy, setBusy] = useState('');
  const next = async (r) => { close(); const saved = await editRecipe(r); if (saved?.id) then?.(saved); };
  const read = async () => {
    if (!t.trim()) { next({}); return; }
    if (/^https?:\/\/\S+$/.test(t.trim())) { toast('網頁不讓別的網站直接讀。打開那一頁，把食譜的文字複製過來。', { tone: 'warn', ms: 5000 }); return; }
    setBusy('text'); let r = readRecipe(t); if (!r.found) { const ai = await readWords(t, SHAPE); if (ai?.items?.length || ai?.steps?.length) r = ai; } setBusy(''); next(neat(r));
  };
  const photo = async () => { const [f] = await pickFiles({ accept: 'image/*' }); if (!f) return; setBusy('photo'); const r = await attempt(() => readPhoto(f, SHAPE)); setBusy(''); if (r?.data) next({ ...neat(r.data), photo: [r.photo] }); };
  return html`<div class="lf-form"><div class="lf-full"><${Area} rows=${9} auto value=${t} placeholder=${'把整段食譜貼上來，材料和步驟會自己分好\n\n番茄炒蛋（2 人份）\n材料：番茄 2 顆、雞蛋 3 顆、鹽 少許\n作法：…'} aria-label="食譜文字" onInput=${set} /></div>
    <div class="lf-full"><${Btn} icon="camera" busy=${busy === 'photo'} onClick=${photo}>讀食譜照片</${Btn}></div>
    <${Foot} ok=${t.trim() ? '讀成食譜' : '自己慢慢寫'} busy=${busy === 'text'} onOk=${read} /></div>`;
}
