// 成分鑑定的內容：十二題送驗單、二十六種成分、每個答案對應的標示文字。全部手寫，同樣的答案和坑單永遠驗出同樣的結果。
// 成分的比例＝答案加總，再加上坑單裡看得出來的事（想看的一大堆、都給高分、看很舊的）。
import { kindName } from '../lib/base.mjs';
/** [題目, [[選項, { 成分: 份量 }], ×4]] */
export const QUESTIONS = [
  ['第一集看完覺得普通，你會', [['看完三集再說', { wait: 4, plan: 1 }], ['直接換下一部', { rush: 4, season: 1 }], ['邊滑手機邊放著', { drift: 4, night: 1 }], ['先去看評論', { essay: 2, proof: 3 }]]],
  ['片頭曲響起', [['每一集都聽完', { opening: 4, wait: 1 }], ['第二集就開始跳過', { rush: 3, drift: 1 }], ['存進歌單循環一個月', { opening: 5 }], ['一格一格找伏筆', { proof: 4, frame: 1 }]]],
  ['不小心看到結局', [['沒關係，過程比較重要', { wait: 2, frame: 2 }], ['馬上封鎖那個人', { shield: 5 }], ['其實我自己先查過了', { source: 2, proof: 2 }], ['假裝沒事，難過三天', { hard: 3, after: 2 }]]],
  ['最喜歡的角色通常', [['笑起來很溫柔', { sugar: 2, heart: 3 }], ['嘴硬，但會偷偷幫忙', { hard: 4, heart: 1 }], ['活不過中段', { blade: 5, tear: 1 }], ['只出場五分鐘', { rare: 5 }]]],
  ['現在是深夜一點，你在', [['補上一季', { night: 3, hoard: 1 }], ['看同人', { sugar: 3, night: 2 }], ['躺好了，但沒有睡', { night: 4 }], ['真的在睡', { sleep: 6 }]]],
  ['新的一季開始了', [['排好每天的時間表', { plan: 5, season: 1 }], ['挑一部慢慢看', { wait: 3, frame: 1 }], ['先全部收藏', { hoard: 5 }], ['我在看十年前的', { old: 5 }]]],
  ['演到感人的地方', [['直接哭出來', { tear: 5 }], ['忍住，等一下在廁所哭', { hard: 3, tear: 2 }], ['稱讚分鏡', { frame: 5 }], ['上網找人一起哭', { tear: 2, share: 3 }]]],
  ['限定周邊要排三小時', [['排', { legs: 5, heart: 1 }], ['請朋友代買', { shy: 2, share: 2 }], ['等二手', { wait: 2, hoard: 2 }], ['拍照就好', { rush: 1, frame: 2, sleep: 1 }]]],
  ['朋友要你推薦一部', [['馬上傳一份清單', { share: 5 }], ['先問他最近過得怎樣', { kind: 5 }], ['還是那一部，推十年了', { heart: 4, old: 1 }], ['說沒有，怕他不喜歡', { shy: 5 }]]],
  ['一部作品完結了', [['馬上重看一次', { heart: 2, old: 2 }], ['去找原作和設定集', { source: 5 }], ['難過到不想開新的', { after: 5 }], ['今晚就補下一部', { season: 3, rush: 2 }]]],
  ['朋友的看法跟你相反', [['寫三千字說明', { essay: 5 }], ['各看各的', { shield: 2, wait: 1 }], ['點頭，回家再難過', { shy: 3, hard: 2 }], ['問他為什麼這樣想', { kind: 4, essay: 1 }]]],
  ['你的房間比較像', [['圖書館', { source: 3, plan: 2 }], ['倉庫', { hoard: 5 }], ['供奉某個人的地方', { heart: 5 }], ['普通房間，東西都在手機裡', { drift: 2, shy: 1 }]]]
];
/** 成分：[印在標籤上的名字, 品名, 色帶] */
export const STUFF = {   // lint-ok 內容美術：每種口味一個色帶
  wait: ['慢火熬的耐心', '文火慢燉觀眾', '#B98A4A'], rush: ['衝動起泡劑', '即食觀眾', '#E8743B'], old: ['懷舊糖漿', '古早味觀眾', '#A8632F'], tear: ['眼淚（凍乾）', '多汁觀眾', '#5C9BC4'],   // lint-ok 內容美術
  hard: ['嘴硬萃取物', '硬殼夾心觀眾', '#7C6A58'], proof: ['考據粉末', '研磨觀眾', '#6D7F4E'], hoard: ['囤貨澱粉', '真空包裝觀眾', '#C9A227'], night: ['熬夜濃縮液', '深夜限定觀眾', '#3C4A7A'],   // lint-ok 內容美術
  opening: ['片頭曲香料', '有聲觀眾', '#D3557A'], share: ['推坑酵母', '會繁殖的觀眾', '#79A83B'], rare: ['冷門作品籽', '小農直送觀眾', '#8C9A3C'], heart: ['本命精華', '單一產區觀眾', '#C8453B'],   // lint-ok 內容美術
  blade: ['食用級刀片', '帶刺觀眾', '#8E2F3C'], sugar: ['同人糖', '全糖觀眾', '#EE8FA5'], essay: ['長篇心得纖維', '高纖觀眾', '#5E8C61'], shy: ['怕生（天然）', '獨立包裝觀眾', '#8A7FB5'],   // lint-ok 內容美術
  legs: ['排隊用的體力', '耐放觀眾', '#D98E2B'], plan: ['時間表結晶', '定時定量觀眾', '#2F7F86'], drift: ['分心（滑手機）', '綜合口味觀眾', '#B9789F'], kind: ['替別人著想的油脂', '分享包觀眾', '#E0A07A'],   // lint-ok 內容美術
  frame: ['分鏡鑑賞素', '細嚼慢嚥觀眾', '#4F6D8F'], shield: ['防雷劑', '密封觀眾', '#4C5560'], after: ['完結後的空虛', '後勁很強的觀眾', '#6B7A99'], season: ['當季新番', '當季現採觀眾', '#5BA98C'],   // lint-ok 內容美術
  source: ['原作精裝本', '原汁原味觀眾', '#7D5A3C'], sleep: ['早睡（真的）', '稀有批次觀眾', '#A7B8C9']   // lint-ok 內容美術
};
/** 每一題的答案印成標籤上的哪一欄、寫什麼 */
export const SAYS = [
  ['食用方式', ['請耐心咀嚼三集，前兩集沒有味道屬正常現象。', '開封十分鐘沒有反應，即自動丟棄。', '可搭配手機食用，但會流失約四成劇情。', '食用前會先研讀五百則評論。']],
  ['添加物', ['片頭曲完整保留，不可跳過。', '第二集起不含片頭。', '單曲循環三十天，屬正常範圍。', '片頭已逐格檢查，伏筆十二處。']],
  ['過敏原', ['對結局不過敏，可與劇透的人共用餐具。', '微量劇透即產生嚴重反應，請立即封鎖來源。', '結局已由本人提前食用完畢。', '遇劇透時外觀無變化，內部會難過三天。']],
  ['警語', ['看到溫柔的笑容容易融化，請避免連續曝露。', '外殼堅硬，內餡柔軟，請勿以外殼判斷口味。', '長期依賴短命的角色，每季固定心碎一次。', '可能突然開始介紹一個只出場五分鐘的人。']],
  ['保存方式', ['請於深夜存放，日照下活性降低。', '置於棉被內，螢幕亮度調到最低。', '標示為已就寢，實際上沒有。', '夜間請勿打擾，本品會準時休眠。']],
  ['有效日期', ['至本季最後一集播出當日 23:59。', '不會壞，慢慢吃。', '未拆封可放十年，目前仍未拆封。', '早已過期，風味反而更好。']],
  ['含水量', ['偏高，開封時請準備面紙。', '本人聲稱為零。', '正常，分鏡好的時候會上升。', '高，與網路上的陌生人共同持有。']],
  ['內容量', ['含三小時的隊伍，現場秤重。', '由朋友代為搬運，感謝朋友。', '可耐受長時間等待，價格越低越活躍。', '不含周邊，另有照片四千張未計入。']],
  ['接觸反應', ['接觸後會收到一份附評分的清單。', '推薦前會先問診，請誠實回答。', '同一部推薦已持續十年，尚未放棄。', '問推薦時會說沒有，請再問一次。']],
  ['開封後', ['吃完會立刻再吃一次。', '吃完會繼續找包裝、說明書和原料。', '出現空虛感約一週，屬正常現象。', '可連續食用，中間不需要休息。']],
  ['混用注意', ['勿與不同意見混合，會產生三千字。', '可與任何口味並存，互不沾染。', '點頭不代表同意。', '遇到不同意見會先問為什麼，沒有惡意。']],
  ['產地', ['書櫃第三層，分類有規則，只有本人知道。', '紙箱堆中，確切位置不明。', '房間正中央，採光良好，有供品。', '一支容量永遠不夠的手機。']]
];
/** 檢驗員的話：從坑單看出來的事，第一個符合的印在最下面 */
const NOTES = [
  [(w) => !w.n, () => '坑單是空的，本次只依十二題檢驗。放進幾部作品再驗一次，會更準。'],
  [(w) => w.late && (w.states?.hold || 0) >= 3, (w) => `擱著的有 ${w.states.hold} 部，最久的是《${w.late}》。它還在等你。`],
  [(w) => (w.states?.want || 0) > (w.states?.done || 0) * 2 && w.states.want >= 6, (w) => `想看的有 ${w.states.want} 部，看完的 ${w.states?.done || 0} 部。建議先停止囤貨。`],
  [(w) => w.rated >= 5 && w.mean >= 4.4, (w) => `平均給 ${w.mean} 顆星。檢驗員懷疑你只看喜歡的，這樣很好。`],
  [(w) => w.rated >= 5 && w.mean <= 2.8, (w) => `平均給 ${w.mean} 顆星。標準很高，請問你快樂嗎。`],
  [(w) => w.again >= 3, (w) => `有 ${w.again} 部看過不只一次。這不叫沒進度，叫念舊。`],
  [(w) => w.top && w.five > 0, (w) => `給滿分的有 ${w.five} 部，主要風味來自《${w.top}》。`],
  [(w) => w.old && w.old < 2000, (w) => `檢出 ${w.old} 年的成分，仍具活性。`],
  [(w) => w.roles >= 6, (w) => `記下名字的角色有 ${w.roles} 位，遠超過電話簿裡會打的人數。`],
  [(w) => w.n >= 1, (w) => `坑單共 ${w.n} 部，成分穩定，無不良反應。`]
];
/** 坑單裡看得出來的事，換成成分 */
function fromShelf(w) {
  const o = {}, add = (k, v) => { o[k] = (o[k] || 0) + v; }; if (!w?.n) return o; const s = w.states || {};
  if (s.want >= 6 && s.want > (s.done || 0)) add('hoard', 4); if (s.hold >= 3) add('drift', 3); if ((s.done || 0) >= 10) add('wait', 2); if ((s.doing || 0) >= 5) add('season', 3);
  if (w.old && w.old < 2005) add('old', 3); if (w.again >= 2) add('heart', 2); if (w.rated >= 5) add(w.mean >= 4 ? 'kind' : 'essay', 2); if (w.roles >= 4) add('heart', 2);
  if ((w.kinds?.novel || 0) + (w.kinds?.manga || 0) > (w.kinds?.anime || 0)) add('source', 3); return o;
}
/** 每種成分最多拿得到幾分：只出現在一題裡的（片頭曲、早睡）才不會永遠輸給到處都有的 */
const FULL = {}; for (const [, o] of QUESTIONS) { const best = {}; for (const [, g] of o) for (const k in g) best[k] = Math.max(best[k] || 0, g[k]); for (const k in best) FULL[k] = (FULL[k] || 0) + best[k]; }
/** d：{ a:'十二個 0–3', name, w } → 標籤要印的每一樣東西 */
export function analyse(d) {
  const sum = {}, w = d.w || {}; const add = (o) => { for (const k in o) sum[k] = (sum[k] || 0) + o[k]; };
  [...d.a].forEach((c, i) => add(QUESTIONS[i][1][+c][1])); add(fromShelf(w));
  const order = Object.keys(STUFF), all = Object.entries(sum).map(([k, v]) => [k, (v / FULL[k] ** .72) ** 2.3]).sort((x, y) => y[1] - x[1] || order.indexOf(x[0]) - order.indexOf(y[0])), top = all.slice(0, 5), total = all.reduce((n, x) => n + x[1], 0);
  // 前五名照比例取整數，剩下的歸到「其他」，加起來剛好一百
  const parts = top.map(([k, v]) => ({ k, name: STUFF[k][0], pct: Math.max(1, Math.round((v / total) * 100)) })), rest = 100 - parts.reduce((n, x) => n + x.pct, 0);
  if (rest > 0 && all.length > 5) parts.push({ k: '', name: all.length > 6 ? '其他 ' + (all.length - 5) + ' 種' : STUFF[all[5][0]][0], pct: rest }); else if (parts.length) parts[0].pct += rest;
  const pick = [...d.a].map((c, i) => [SAYS[i][0], SAYS[i][1][+c]]), s = w.states || {}, kinds = Object.entries(w.kinds || {}).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, n]) => kindName(k) + ' ' + n);
  const facts = w.n ? [['坑單總量', w.n + ' 部'], ['看完', (s.done || 0) + ' 部'], ['正在追', (s.doing || 0) + ' 部'], ['想看', (s.want || 0) + ' 部'], w.rated > 0 && ['平均給分', w.mean + ' 顆星'], w.old && ['年份', w.old === w.new ? String(w.old) : w.old + ' 到 ' + w.new], kinds.length > 0 && ['種類', kinds.join('、')], w.tags?.length > 0 && ['天然香料', w.tags.join('、')]].filter(Boolean) : [];
  const note = NOTES.find(([ok]) => ok(w)); return { parts, kind: STUFF[top[0][0]][1], ink: STUFF[top[0][0]][2], says: pick, facts, note: note ? note[1](w) : '', sub: parts.slice(0, 3).map((p) => p.name + ' ' + p.pct + '%').join('、') };
}
