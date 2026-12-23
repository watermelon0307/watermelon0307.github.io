// 語音工作台：聽寫、字幕、指令、朗讀。
import { html } from '../../core/lib.mjs';
import Captions from './captions.mjs';
import Command from './command.mjs';
import Dictate from './dictate.mjs';
import Read from './read.mjs';
const PAGES = { captions: Captions, command: Command, read: Read };
export default ({ path = [] }) => html`<${PAGES[path[0]] || Dictate} key=${path[0] || ''} />`;
