// 總開關：關掉之後排程和事件都不會自己觸發，手動還是可以按。
import { settings } from '../../core/settings.mjs';
export const masterOn = () => settings.get('flow.master', true);
export const setMaster = (on) => settings.set('flow.master', !!on);
