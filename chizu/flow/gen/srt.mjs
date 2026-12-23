// 逐字稿排成字幕檔（.srt）：時間的格式是固定的，用程式排最準，不交給模型。生成器和模板共用同一段。
/** 放進 code.js 的程式；input.lines 是 audio.transcribe 的 lines（t 是秒）。每一句的結束時間就是下一句的開始 */
export const SRT = `// 把逐字稿排成字幕檔（.srt）
const two = (n) => String(n).padStart(2, '0');
const at = (s) => { const ms = Math.round(s * 1000); return two(Math.floor(ms / 3600000)) + ':' + two(Math.floor(ms / 60000) % 60) + ':' + two(Math.floor(ms / 1000) % 60) + ',' + String(ms % 1000).padStart(3, '0'); };
const lines = input.lines || [];
return lines.map((l, i) => (i + 1) + '\\n' + at(l.t) + ' --> ' + at(lines[i + 1] ? lines[i + 1].t : l.t + 3) + '\\n' + l.text + '\\n').join('\\n');`;
/** 請模型翻譯字幕：只准動文字 */
export const captionPrompt = (lang, both) => `這是一份 .srt 字幕。把每一句翻成${lang}（已經是的照抄），${both ? '原文留在上面一行、譯文放在下面一行' : '只留譯文'}。編號和時間一個字都不要改，不要加任何說明。`;
