// 這個模組常用的元件集中在一個地方進來
export { Section, Field, Area, Input, Check, Btn, IconBtn, DateField, TimeField, DurationField, EditText, Icon, Chip, Seg, Empty, Note, Toggle, Options, Row, List, Spinner, toast, menu, sheet, confirm, prompt, copyText, download, useNow, useAsync, cx, isTouch } from '../../core/ui.mjs';
export { usePane } from '../../core/router.mjs';
import { fmtClock } from '../../core/time.mjs';
import { toast } from '../../core/ui.mjs';
import { drop } from './data.mjs';
/** 拿掉一列（議程、紀錄、投票、提問…），手機上沒有別的地方能復原，所以一定給一個 */
export const takeOut = (id, key, eid, label) => { drop(id, key, eid, label); toast('拿掉了', { undo: true }); };
/** 大大的時間。超過一小時字比較多，isLong 就縮小一點，手機才放得下 */
export const clockText = (ms) => fmtClock(Math.abs(ms) / 1000), isLong = (t) => t.length > 5;
