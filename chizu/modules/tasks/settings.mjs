// 設定頁裡的「待辦」
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Select, Toggle, List } from '../../core/ui.mjs';

export default () => html`<${List}>
  <${Field} row label="打開待辦時先看"><${Select} size="s" value=${settings.get('tasks.home', 'today')} label="打開待辦時先看" options=${[{ v: 'today', label: '今天' }, { v: 'next', label: '接下來' }, { v: 'someday', label: '沒排日期' }, { v: '135', label: '1-3-5' }, { v: 'matrix', label: '四象限' }, { v: 'all', label: '全部' }]} onChange=${(v) => settings.set('tasks.home', v)} /></${Field}>
  <${Field} row label="過期的自動改到今天" hint="每天第一次打開時，把昨天以前沒做完的移過來。關掉的話會列在「過期了」。"><${Toggle} on=${settings.get('tasks.roll', false)} label="過期的自動改到今天" onChange=${(v) => settings.set('tasks.roll', v)} /></${Field}>
  <${Field} row label="清單下面顯示做完的"><${Toggle} on=${settings.get('tasks.done', true)} label="清單下面顯示做完的" onChange=${(v) => settings.set('tasks.done', v)} /></${Field}>
</${List}>`;
