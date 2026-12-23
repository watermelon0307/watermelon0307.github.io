// 冰箱裡的一樣東西：改了就存。最下面是最常做的兩件事：用完了、再買。
import { html } from '../../core/lib.mjs';
import { Area, Btn, DateField, EditText, Field, IconBtn, Input, Options, Stepper, menu, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { attempt, daysTo, leftText, shortDate } from '../home/life/kit.mjs';
import { photoOf, savePhoto } from '../home/life/photo.mjs';
import { PLACES } from './foods.mjs';
import { foods, movePlace, wantMore } from './data.mjs';
import { Food } from './art.mjs';

export const openFood = (id) => sheet(({ close }) => html`<${Card} id=${id} close=${close} />`, { size: 's' }).done;

function Card({ id, close }) {
  const f = foods.get(id); if (!f) return null;
  const save = (p) => foods.save(id, p, { merge: 'food:' + id }), n = daysTo(f.expire);
  const photo = async () => { const [file] = await pickFiles({ accept: 'image/*' }); if (file) attempt(async () => save({ photo: [await savePhoto(file, { max: 900 })] })); };
  const drop = () => { close(); attempt(() => foods.drop(id, `刪除「${f.title}」`), `「${f.title}」刪掉了`); };
  const more = (e) => menu(e.currentTarget, [{ label: photoOf(f) ? '換照片' : '加照片', icon: 'camera', run: photo }, photoOf(f) && { label: '拿掉照片', icon: 'x', run: () => save({ photo: [] }) }, { label: f.opened ? '取消開封' : '今天開封', icon: 'package-open', hint: f.opened ? shortDate(f.opened) : '', run: () => save({ opened: f.opened ? null : new Date().toLocaleDateString('sv') }) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: drop }].filter(Boolean));
  const sub = [f.size, n !== null && `${f.guess ? '約 ' : ''}${leftText(n)}（${shortDate(f.expire)}）`, f.opened && `${shortDate(f.opened)} 開封`].filter(Boolean).join('・');
  return html`<div class="lf-form kt-food"><header class="lf-full"><${Food} item=${f} size=${76} /><div><h2><${EditText} value=${f.title} label="名稱" onSave=${(title) => title && save({ title })} /></h2><p>${sub || '沒有寫期限'}</p></div><${IconBtn} n="dots-three" label="更多" onClick=${more} /></header>
    <div class="lf-full"><${Options} value=${f.place || 'cold'} options=${PLACES} cols=${3} label="放哪一格" onChange=${(p) => save(movePlace(f, p))} /></div>
    <div class="lf-half"><${Field} label="到期日"><${DateField} value=${f.expire} clear placeholder="沒有期限" label="到期日" onChange=${(expire) => save({ expire, guess: false })} /></${Field}></div>
    <div class="lf-half"><${Field} label="單位"><${Input} value=${f.unit || ''} placeholder="顆、瓶、包" aria-label="單位" onInput=${(unit) => save({ unit })} /></${Field}></div>
    <div class="lf-full"><${Field} label="數量" row><${Stepper} value=${f.qty || 1} min=${0.5} step=${f.qty < 1 ? 0.5 : 1} label="數量" onChange=${(qty) => save({ qty })} /></${Field}></div>
    <div class="lf-full"><${Field} label="備註"><${Area} rows=${1} value=${f.note || ''} placeholder="要留給誰、哪個牌子好吃" aria-label="備註" onInput=${(note) => save({ note })} /></${Field}></div>
    <footer class="lf-foot"><${Btn} size="l" block icon="shopping-basket" onClick=${() => attempt(() => wantMore([{ name: f.title }]), `「${f.title}」加到要買的`)}>再買</${Btn}><${Btn} size="l" kind="primary" block icon="check" onClick=${() => { close(); attempt(() => foods.drop(id, `「${f.title}」用完了`), `「${f.title}」用完了`, { action: { label: '再買', run: () => attempt(() => wantMore([{ name: f.title }]), `「${f.title}」加到要買的`) } }); }}>用完了</${Btn}></footer></div>`;
}
