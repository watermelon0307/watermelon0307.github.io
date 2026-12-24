// 個人主頁 os/Profile.html：#路徑 → 畫面。每個畫面都是 open(stage, 參數) 函式，登記在 ../social/go.mjs。
//
//   #（空的）我的主頁   #u=<編號> 別人的主頁   #edit 編輯主頁   #cards 我的名片   #card=<編號或分享碼> 看一張   #newcard=<用途>
//   #kept 名片夾   #swaps 交換名片   #hundred 100 問   #asks 自介問卷（#asks=<編號> 一份）   #now 最近在看
//   #outfit=<分頁> 裝扮   #workshop 主題工坊   #studio=<名片編號> 自由排版   #library 我的坑單   #list=<編號或分享碼>   #oshi #goods #vault #match #arcade #archive
import { Stage } from '../social/kit.mjs';
import { enter } from '../social/net.mjs';
import { go } from '../social/go.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i, either = (v) => (UUID.test(v || '') ? { id: v } : { code: v });
export const ROUTES = {
  '': ['個人主頁', 'home', () => ({})], u: ['個人主頁', 'home', (v) => ({ user: v })], edit: ['編輯主頁', 'homeedit', () => ({})],
  cards: ['我的名片', 'cards', () => ({})], card: ['自我介紹卡', 'card', either], newcard: ['新名片', 'cards', (v) => ({ create: v })], kept: ['名片夾', 'kept', () => ({})],
  cardedit: ['編輯名片', 'cardedit', (v) => ({ id: v })], studio: ['自由排版', 'studio', (v) => ({ id: v })], swaps: ['交換名片', 'cardswaps', () => ({})], hundred: ['100 問', 'hundred', () => ({})], asks: ['自介問卷', 'asks', (v) => (v ? { id: v } : {})], now: ['最近在看', 'cardnow', () => ({})],
  outfit: ['裝扮', 'outfit', (v) => ({ tab: v })], workshop: ['主題工坊', 'workshop', () => ({})],
  nest: ['小窩', 'nest', (v) => ({ user: v })],
  library: ['坑單', 'library', (v) => ({ user: v })], list: ['坑單', 'list', either], recognise: ['辨識坑單', 'recognise', () => ({})], archive: ['興趣檔案', 'archive', () => ({})],
  oshi: ['推角圖鑑', 'oshi', () => ({})], goods: ['周邊收藏', 'goods', () => ({})], vault: ['虛擬收藏', 'vault', () => ({})], match: ['同好匹配', 'match', () => ({})], arcade: ['小遊戲', 'arcade', (v) => ({ game: v })]
};
const parse = (hash) => { const [k, v] = String(hash || '').replace(/^#/, '').split('='), r = ROUTES[k] || ROUTES['']; return { title: r[0], key: r[1], params: r[2](v ? decodeURIComponent(v) : undefined) }; };
const root = document.getElementById('stage');
if (root && document.getElementById('profile')) {
  const stage = new Stage(root, { exit: () => window.WOS.back() }), open = () => { const r = parse(location.hash); return go(stage, r.key, r.params); };
  // 坑單以這台裝置為主：沒登入、離線都打得開，不用先等伺服器
  if (['library', 'list', 'oshi', 'goods', 'vault', 'arcade'].includes(parse(location.hash).key)) open(); else enter(stage, parse(location.hash).title, open);
  let at = 0;   // 網址說的那一頁在第幾層
  addEventListener('hashchange', () => { stage.reset(); at = stage.views.length; open(); });
  addEventListener('wos:again', () => { if (!stage.again(at)) open(); });
}
