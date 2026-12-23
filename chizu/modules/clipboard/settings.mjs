// 設定頁的「剪貼簿」一節。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Toggle, Select, Btn, confirm, toast } from '../../core/ui.mjs';
import { clips, erase, trim, days, most } from './data.mjs';

const DAYS = [{ v: 1, label: '一天' }, { v: 7, label: '一週' }, { v: 30, label: '30 天' }, { v: 90, label: '90 天' }, { v: 0, label: '一直留著' }], MOST = [100, 300, 1000].map((v) => ({ v, label: `${v} 筆` }));
export default function ClipSettings() {
  const loose = clips().filter((c) => !c.pinned), set = (k, v) => { settings.set(k, v); trim(); };
  const clear = async () => { if (await confirm({ title: `清掉 ${loose.length} 筆？`, text: '釘住的會留著，其他的清掉就找不回來。', ok: '清掉', danger: true })) { const n = await erase(loose); toast(`清掉 ${n} 筆`, { icon: 'trash' }); } };
  return html`<div class="cz-form"><${Field} row label="自動留下複製的東西" hint="只留得到在芝芝裡複製的。瀏覽器不讓網頁看別的 App 複製了什麼。"><${Toggle} label="自動留下複製的東西" on=${settings.get('clip.on', true)} onChange=${(on) => settings.set('clip.on', on)} /></${Field}>
    <${Field} row label="留多久"><${Select} size="s" label="留多久" value=${days()} options=${DAYS} onChange=${(v) => set('clip.days', v)} /></${Field}>
    <${Field} row label="最多留幾筆" hint="釘住的不算在內"><${Select} size="s" label="最多留幾筆" value=${most()} options=${MOST} onChange=${(v) => set('clip.max', v)} /></${Field}>
    <${Field} row label="一律去掉格式" hint="再複製一次時只留文字，不帶顏色和粗體"><${Toggle} label="一律去掉格式" on=${settings.get('clip.plain', false)} onChange=${(on) => settings.set('clip.plain', on)} /></${Field}>
    <p style="margin:0;color:var(--ink-3);font-size:var(--fs-s);line-height:1.6">密碼、驗證碼、金鑰、信用卡號和身分證字號不會留下來。</p>
    ${loose.length > 0 && html`<div><${Btn} size="s" icon="trash" onClick=${clear}>清掉歷史</${Btn}></div>`}</div>`;
}
