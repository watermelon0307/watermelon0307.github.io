// 對照表，一個檔案一塊功能。加新的句子：照 lang.mjs 的 addWords 寫一行
import base from './base.mjs';
import shell from './shell.mjs';
import mods from './mods.mjs';
import base1 from './core.mjs';
import base2 from './daily.mjs';
import data from './data.mjs';
import more from './more.mjs';
import system from './system.mjs';
import flowui from './flowui.mjs';
import flownode from './flownode.mjs';
import flowtpl from './flowtpl.mjs';

export default [flowtpl, flownode, flowui, system, more, data, base2, base1, mods, shell, base];
