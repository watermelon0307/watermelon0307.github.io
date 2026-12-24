// 個人主頁 os/Profile.html：#路徑 → 畫面。每個畫面都是 open(stage, 參數) 函式，登記在 ../social/go.mjs。
//
//   #（空的）我的主頁   #u=<編號> 別人的主頁   #edit 編輯主頁   #cards 我的名片   #card=<編號或分享碼> 看一張   #newcard=<用途>
//   #den 次元小窩   #outfit=<分頁> 裝扮   #workshop=<主題> 主題工坊   #library 我的坑單   #list=<編號或分享碼>   #work=<編號>   #oshi #goods #vault #match #arcade=<遊戲> #archive
//   #guestbook=<編號> 留言板   #visitors 最近來訪   #gifts=<編號> 禮物櫃
import { Stage } from '../social/kit.mjs';
import { enter } from '../social/net.mjs';
import { go } from '../social/go.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i, either = (v) => (UUID.test(v || '') ? { id: v } : { code: v });
export const ROUTES = {
  '': ['個人主頁', 'home', () => ({})], u: ['個人主頁', 'home', (v) => ({ user: v })], edit: ['編輯主頁', 'homeedit', () => ({})],
  cards: ['我的名片', 'cards', () => ({})], card: ['自我介紹卡', 'card', either], newcard: ['新名片', 'cards', (v) => ({ create: v })], kept: ['收藏的名片', 'kept', () => ({})],
  guestbook: ['留言板', 'guestbook', (v) => ({ user: v })], visitors: ['最近來訪', 'visitors', () => ({})], gifts: ['禮物櫃', 'gifts', (v) => ({ user: v })],
  outfit: ['裝扮', 'outfit', (v) => ({ tab: v })], workshop: ['主題工坊', 'workshop', (v) => ({ id: v })],
  den: ['次元小窩', 'den', () => ({})],
  library: ['坑單', 'library', () => ({})], list: ['坑單', 'list', either], work: ['作品', 'work', (v) => ({ id: v })], recognise: ['辨識坑單', 'recognise', () => ({})], archive: ['興趣檔案', 'archive', () => ({})],
  oshi: ['推角圖鑑', 'oshi', () => ({})], goods: ['周邊收藏', 'goods', () => ({})], vault: ['虛擬收藏', 'vault', () => ({})], match: ['同好匹配', 'match', () => ({})], arcade: ['小遊戲', 'arcade', (v) => ({ game: v })]
};
const parse = (hash) => { const [k, v] = String(hash || '').replace(/^#/, '').split('='), r = ROUTES[k] || ROUTES['']; return { title: r[0], key: r[1], params: r[2](v ? decodeURIComponent(v) : undefined) }; };
const root = document.getElementById('stage');
if (root && document.getElementById('profile')) {
  const stage = new Stage(root, { exit: () => window.WOS.back() }), open = () => { const r = parse(location.hash); return go(stage, r.key, r.params); };
  let ready = false; const start = () => enter(stage, parse(location.hash).title, () => { ready = true; return open(); }); start();
  // 已經開著，又從別的地方點進來：換成新的那一頁，不把先前的留在底下，不然按返回會回到不相干的舊畫面
  addEventListener('hashchange', async () => { stage.reset(); if (!ready) { start(); return; } const old = stage.top; await open(); if (old && stage.top !== old) stage.pop(old); });
}
