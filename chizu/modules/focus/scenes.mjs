// 場景：自己的小島加上八個地方，每個都有自己的環境音、燈光和天氣。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Icon, Toggle, Field, List, toast, cx } from '../../core/ui.mjs';
import { studyKey } from './study-room.mjs';
import { SCENE_IDS } from '../../pixel/scenes.mjs';
import { SCENES, Stage, sceneNow, sceneName } from './stage.mjs';
import { setScene, room } from './begin.mjs';
import { now, isRunning } from './clock.mjs';
import { playSound, playing } from './sound.mjs';
import { Frame } from './ui.mjs';

const ALL = ['isle', studyKey, ...SCENE_IDS], note = (id) => (id === 'isle' ? '跟著季節和現在的時間' : SCENES[id].note);
export function Scenes() {
  const at = sceneNow(), r = now(), on = r && isRunning(r);
  return html`<${Frame} top wide title="場景" class="fo-scenes" actions=${html`<${Btn} size="s" icon="maximize" onClick=${() => { room.value = true; }}>沉浸</${Btn}>`}>
    <div class="fo-sg">${ALL.map((id) => html`<article key=${id} class=${cx(id === at && 'is-on')}><button type="button" aria-pressed=${id === at} aria-label=${`用「${sceneName(id)}」`} onClick=${() => { setScene(id); toast(`換到${sceneName(id)}`, { icon: 'image' }); }}><${Stage} poster scene=${id} kind=${on ? r.kind : id === 'isle' ? '' : 'focus'} act=${on ? r.act : 'read'} height=${150} /></button><footer><div><b>${sceneName(id)}</b><small>${note(id)}</small></div>${id === at ? html`<em><${Icon} n="check" />使用中</em>` : null}</footer></article>`)}</div>
    <${List} class="fo-opts"><${Field} row label="跟著場景換音景" hint="換場景時，環境音一起換成那裡的聲音。"><${Toggle} on=${settings.get('focus.follow', true)} label="跟著場景換音景" onChange=${(v) => settings.set('focus.follow', v)} /></${Field}></${List}>${!playing.value && html`<p class="fo-quiet">現在沒有放聲音。<${Btn} size="s" kind="plain" icon="play" onClick=${() => playSound()}>放來聽聽</${Btn}></p>`}</${Frame}>`;
}
/** 沉浸畫面裡的小選單 */
export function QuickScene() { const at = sceneNow(); return html`<div class="cz-pick fo-qs" role="radiogroup" aria-label="場景">${ALL.map((id) => html`<button type="button" key=${id} role="radio" aria-checked=${id === at} class=${cx(id === at && 'is-on')} onClick=${() => setScene(id)}><span><b>${sceneName(id)}</b><small>${note(id)}</small></span>${id === at && html`<${Icon} n="check" />`}</button>`)}</div>`; }
