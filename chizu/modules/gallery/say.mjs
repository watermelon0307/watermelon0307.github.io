import { today } from '../../core/time.mjs';

// 先中先贏：講得越明確的排越前面（「我做的遊戲」要在「遊戲」前面，「我的電影作品」是電影不是作品）
const KIND = [
  ['made', /(?:我|自己)們?(?:獨立)?(?:開發|做|製作|設計|寫)(?:過|出來|好)?的[^的]{0,4}遊戲|(?:開發|自製)的?[^的]{0,2}遊戲/], ['cast', /角色|人設|立繪|人物設定|(?:^|[^a-z])OCs?(?![a-z])/i],
  ['trpg', /trpg|跑團/i], ['anime', /動畫|番劇|追過的番/], ['movie', /電影/], ['comic', /漫畫/], ['book', /(?:的|我|讀過|看過)書|藏書|書單|書展|圖書/], ['music', /唱片|音樂|專輯/], ['game', /遊戲/], ['photos', /照片|相片|攝影/],
  ['days', /紀念日|紀念冊|(?:重要|特別|值得記得)的(?:日子|事件|那?幾?天)|大日子/], ['life', /生活|回憶|日記|手帳|人生/], ['art', /美術|畫展|插畫|插圖|畫作|作品|創作|原創|(?:我|自己)畫|畫布|手寫/]
];
const HALL = [['corridor', /長廊|走廊/], ['salon', /沙龍/], ['cinema', /放映廳/], ['library', /閱覽室/], ['plinth', /展台/], ['records', /唱片行/], ['paper', /紙上展|圖錄/], ['white', /白牆/]];
const WANT = /(?:辦|策|做|弄|開|變|布置|蓋)(?:成|出|一下)?(?:一|個|場|座|間)*.{0,16}?(?:展覽館?|博物館|美術館|收藏館|年度展|(?:電影|照片|攝影|書|遊戲|唱片|音樂|漫畫|動畫|角色|個|作品|畫|回憶)?展)(?:$|[，,、\s]|叫|名)/;
// 去看別人的展、打開收藏館來看，都不是要辦一場
const NOT = /去(?:看|逛|辦)|門票|排隊|報名|開展|展場佈置會議|打開|點開|在哪|怎麼(?:辦|做|弄)/;
const MINE = /^(?:我|我們|我自己|自己|所有|全部|這些|全部的角色)$/;
export function create(text) {
  const t = text.trim().replace(/[。！!]+$/, ''); if (t.length > 70 || !WANT.test(t) || NOT.test(t)) return null;
  const album = /[「『](.{1,40}?)[」』](?:相簿|這本相簿)/.exec(t), y = /(20\d\d)\s*年?/.exec(t), title = /(?:叫做?|名字是|展名是)\s*[「『]?(.{1,30}?)[」』]?$/.exec(t), body = title ? t.slice(0, title.index) : t, near = /(?:用|把|拿)(.{1,8}?)的(?:照片|相片)/.exec(t), Y = +today().slice(0, 4);
  const from = album ? 'album' : /年度/.test(body) ? 'year' : KIND.find(([, re]) => re.test(body))?.[0], venue = HALL.find(([, re]) => re.test(t))?.[0], work = from === 'cast' && (/[《「『](.{1,24}?)[》」』]/.exec(body)?.[1] || /(?:用|把|拿|幫)(.{1,12}?)(?:裡面?)?的?(?:所有|全部)?的?(?:角色|人設|立繪|人物設定)/.exec(body)?.[1]);
  const year = ['year', 'life', 'days', 'photos'].includes(from) ? (y ? +y[1] : /今年/.test(t) ? Y : /去年/.test(t) ? Y - 1 : /前年/.test(t) ? Y - 2 : from === 'year' ? Y : 0) : 0, name = album?.[1] || (from === 'photos' && near && !MINE.test(near[1]) && !/年$/.test(near[1]) && near[1]) || (work && !MINE.test(work) && work);
  return { args: { ...(from && { from }), ...(name && { name }), ...(year && { year }), ...(title && { title: title[1] }), ...(venue && { venue }) }, score: 0.95, ...(!from && { ask: [{ field: 'from', text: '用什麼來展？', type: 'pick', options: [{ value: 'art', label: '我的作品' }, { value: 'cast', label: '我的角色' }, { value: 'photos', label: '照片' }, { value: 'life', label: '回憶' }, { value: 'movie', label: '電影' }, { value: 'book', label: '書' }] }] }) };
}
