// 設定頁裡的「待辦」
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Select, Toggle, List } from '../../core/ui.mjs';
import { SCOPES, LOOKS } from './scope.mjs';

export default () => html`<${List}>
  <${Field} row label="打開待辦時先看"><${Select} size="s" value=${{ 135: 'today', matrix: 'all' }[settings.get('tasks.home')] || settings.get('tasks.home', 'today')} label="打開待辦時先看" options=${SCOPES.map(([v, label]) => ({ v, label }))} onChange=${(v) => settings.set('tasks.home', v)} /></${Field}>
  <${Field} row label="怎麼看" hint="切換過就記住"><${Select} size="s" value=${settings.get('tasks.look', 'list')} label="怎麼看" options=${[...LOOKS, ['more', '表格']].map(([v, label]) => ({ v, label }))} onChange=${(v) => settings.set('tasks.look', v)} /></${Field}>
  <${Field} row label="過期的自動改到今天" hint="每天第一次打開時整理一次"><${Toggle} on=${settings.get('tasks.roll', false)} label="過期的自動改到今天" onChange=${(v) => settings.set('tasks.roll', v)} /></${Field}>
  <${Field} row label="顯示做完的"><${Toggle} on=${settings.get('tasks.done', true)} label="顯示做完的" onChange=${(v) => settings.set('tasks.done', v)} /></${Field}>
</${List}>`;
