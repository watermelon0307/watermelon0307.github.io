// 名片測試共用的內容：幾張像真的一樣的名片，照片用 avatars/ 裡的圖。
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { sleep } from './kit.mjs';
const pic = (f) => 'data:image/jpeg;base64,' + readFileSync(new URL('../../avatars/' + f, import.meta.url)).toString('base64');
export const CARDS = {
  watch: { purpose: 'watch', template: 'obi', ink: 'red', title: '藍瀨', alt: 'Ranse', line: '把喜歡的片段反覆看很多遍的人', photo: 'aobuta-rio.jpg', fields: [{ k: 'bar', l: '正在追', v: { t: '葬送的芙莉蓮', n: 18, of: 28, u: '集' } }, { k: 'tags', l: '想補', v: ['蟲師', '海獸之子', '平家物語', 'Sonny Boy'] }, { k: 'like', l: '喜歡', v: ['慢熱的羈絆', '片尾曲', '手繪背景'] }, { k: 'nope', l: '雷', v: ['劇透', '拆官配'] }, { k: 'when', l: '常看時段', v: { d: '1111100', a: 21, b: 24 } }] },
  game: { purpose: 'game', template: 'ticket', ink: 'red', title: 'Haru_07', alt: '春野', line: '打野，但是會來救你', photo: 'btr-hitori.jpg', fields: [{ k: 'text', l: '遊戲', v: '第五人格' }, { k: 'text', l: '區服', v: '亞服' }, { k: 'text', l: '段位', v: '六階 2 星' }, { k: 'text', l: '語音', v: '可以開麥' }, { k: 'when', l: '時段', v: { d: '1111111', a: 22, b: 26 } }, { k: 'nope', l: '雷', v: ['罵隊友', '掛機'] }] },
  oc: { purpose: 'oc', template: 'guide', ink: 'blue', title: '艾瑟．雷文', alt: 'Aether Raven', line: '記得所有人的名字，唯獨忘了自己的。', photo: 'aobuta-mai.jpg', fields: [{ k: 'text', l: '身分', v: '舊城鐘塔的守夜人' }, { k: 'tags', l: '性格', v: ['沉默', '記仇', '怕熱'] }, { k: 'text', l: '設定', v: '左眼看得見別人剩下的時間，所以從來不約明天。' }, { k: 'text', l: '關係', v: '友人、宿敵開放，戀愛先聊' }] },
  work: { purpose: 'work', template: 'press', ink: 'cotton', title: '白露繪圖', alt: 'Hakuro', line: '厚塗與線稿，半身起接', photo: 'tpn-emma.jpg', fields: [{ k: 'tags', l: '類型', v: ['頭貼', '半身', '立繪'] }, { k: 'rows', l: '價目', v: [['頭貼', '800 起'], ['半身', '1,500 起'], ['全身立繪', '3,200 起']] }, { k: 'text', l: '排期', v: '二月下旬之後' }, { k: 'link', l: '作品集', v: { t: '', u: 'https://www.example.com/hakuro' } }] },
  rp: { purpose: 'rp', template: 'news', ink: 'grey', title: '神谷悠真與第七個星期四', alt: 'Kamiya Yuma', line: '寫得慢，但每一則都會好好回。希望對手也喜歡把沉默寫進去。', fields: [{ k: 'tags', l: '文風', v: ['細節流', '冷調', '留白'] }, { k: 'text', l: '篇幅', v: '一則 300 到 800 字，重要的場景會更長。不介意對方寫得短，只要有反應、有動作就好。' }, { k: 'tags', l: '題材', v: ['都市異聞', '校園', '架空王朝', '末日之後'] }, { k: 'text', l: '回覆', v: '平日一天一則，週末可以連著寫。忙的時候會先說，不會無故消失。' }, { k: 'nope', l: '雷點', v: ['強制關係', '替對手寫反應', '已讀不回'] }, { k: 'when', l: '時段', v: { d: '1010110', a: 20, b: 26 } }, { k: 'text', l: '關係', v: '友情、師徒、宿敵都可以。愛情線要先聊過再開，慢熱優先。' }] },
  daily: { purpose: 'daily', template: 'letter', ink: 'red', title: '默', alt: '', line: '', fields: [{ k: 'text', l: '圈子', v: '手作、老動畫' }, { k: 'when', l: '在線', v: { d: '0000011', a: 14, b: 23 } }] }
};
/** 幫某個帳號存一張，回傳編號 */
export async function put(who, key, extra = {}) {
  const id = randomUUID(), { photo: file, ...c } = CARDS[key]; let photo = null;
  if (file) { photo = randomUUID(); await who.rpc('media_put', { p_id: photo, p_data: pic(file), p_info: {} }); }
  await who.rpc('card_save', { p_id: id, p_data: { ...c, photo, ...extra } }); return id;
}
export const say = (who, room, kind, body, meta = {}) => who.rpc('send', { p_room: room, p_kind: kind, p_body: body, p_meta: meta, p_client_id: randomUUID() });
export const wait = (f, sel) => f.waitForSelector(sel + ':visible', { timeout: 30000 });
/** 進聊天室，等到人和訊息都到了：機器忙的時候，輸入框會比它們早出來 */
export async function enter(x, room) { await x.nav('Link.html#room=' + room); const f = x.frame('Link.html'); await f.waitForFunction((id) => { const s = window.WarmthLinkExt?.S; return s?.me && s.chat?.id === id && s.chat.info && !s.chat.loading; }, room, { timeout: 30000 }); await sleep(500); return f; }
