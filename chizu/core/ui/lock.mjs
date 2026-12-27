// 敏感資料（健康、財務）頁面標題下的那一行：資料在哪裡、AI 讀不讀得到，照現在的設定說；點了去改。
import { html } from '../lib.mjs';
import { settings } from '../settings.mjs';
import { areaOf, readState } from '../privacy.mjs';
import { usePane } from '../router.mjs';
import { Icon } from './base.mjs';

export const AreaLock = ({ area,locationLabel }) => { const pane = usePane(), r = readState(areaOf(area)); return html`<button type="button" class="cz-lock" onClick=${() => pane.go('#/settings/privacy')}><${Icon} n="lock" />${locationLabel||(settings.get('sync.to')?'會跟著同步':'只存在這台裝置')}・${r === 'off' ? 'AI 讀不到' : 'AI 會先問你'}</button>`; };
