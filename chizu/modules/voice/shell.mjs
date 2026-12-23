// 語音工作台的外框：四個分頁。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, cx } from '../../core/ui.mjs';
const TABS = [{ v: '', label: '聽寫' }, { v: 'captions', label: '字幕' }, { v: 'command', label: '指令' }, { v: 'read', label: '朗讀' }];
export function Shell({ tab, children, class: c, ...rest }) { const pane = usePane(); return html`<${Page} title="語音" class=${cx('vc', c)} tabs=${html`<${Seg} label="要做什麼" value=${tab} options=${TABS} onChange=${(v) => pane.go('#/voice' + (v ? '/' + v : ''))} />`} ...${rest}>${children}</${Page}>`; }
