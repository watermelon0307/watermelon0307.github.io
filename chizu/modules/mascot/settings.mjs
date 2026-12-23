// 設定頁裡的「桌寵」：開關、個性、互動。造型到芝芝的房間換。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { go } from '../../core/router.mjs';
import { Field, Toggle, Seg, Row } from '../../core/ui.mjs';
import { NATURES, SIZE_LIST, isOn, natureNow, sizeNow, put, showPet, hidePet } from './pet.mjs';
export default () => html`<div>
  <${Field} label="把芝芝放到桌面上" row><${Toggle} label="把芝芝放到桌面上" on=${isOn()} onChange=${(v) => (v ? showPet() : hidePet())} /></${Field}>
  <${Field} label="個性" row><${Seg} size="s" label="個性" value=${natureNow()} options=${NATURES.map(({ v, label }) => ({ v, label }))} onChange=${(v) => put('nature', v)} /></${Field}>
  <${Field} label="大小" row><${Seg} size="s" label="大小" value=${sizeNow()} options=${SIZE_LIST} onChange=${(v) => put('size', v)} /></${Field}>
  <${Field} label="節日自動換帽子" row><${Toggle} label="節日自動換帽子" on=${settings.get('mascot.holiday', true)} onChange=${(v) => { put('holiday', v); put('skip', undefined); }} /></${Field}>
  <div style=${{ margin: '4px -12px 0' }}><${Row} icon="shirt" title="芝芝的房間" sub="換裝、動作、互動、自己的角色" onClick=${() => go('#/mascot')} /></div></div>`;
