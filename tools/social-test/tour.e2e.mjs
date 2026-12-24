// 巡一遍：每個登記過的畫面都打得開、沒有出錯、沒有東西超出畫面或按不到。內容要不要對由各塊自己的測試管，這裡管「有沒有漏掉的、壞掉的頁」。
//   TOUR=social,profile,mini   只看哪幾組（預設全部）      TOUR_ONLY=home,poll   只看這幾頁
//   TOUR_TONE=night            換色調                      TOUR_SIZE=820x1180    換大小（平板）
//   TOUR_SHOTS=1               每六頁拼一張圖，存在 SHOTS
import { account, befriend, open, sheet, sleep, done, SHOTS } from './kit.mjs';
const env = process.env, groups = (env.TOUR || 'social,profile,mini').split(','), only = env.TOUR_ONLY ? env.TOUR_ONLY.split(',') : null, [W, H] = (env.TOUR_SIZE || '390x844').split('x').map(Number), toneKey = env.TOUR_TONE || 'mist';
const a = await account('藍瀨'), b = await account('一禾'), c = await account('木棉'), direct = await befriend(a, b); await befriend(a, c);
const group = await a.rpc('group_create', { p_name: '週三讀書會', p_ids: [b.me.id, c.me.id] }), room = typeof group === 'string' ? group : group.id || group.room;
await open(a, { width: W, height: H }); if (toneKey !== 'mist') await a.tone(toneKey);
const PARAM = {   // 要帶東西才有意義的路徑；null＝沒有資料時本來就打不開，由那一塊自己的測試看
  social: { u: b.me.id, friend: b.me.id, members: room, search: direct, bookmarks: direct, group: room, schedule: direct, join: null },
  profile: { u: b.me.id, guestbook: a.me.id, gifts: a.me.id, card: null, list: null, work: null }
};
const bad = [], shots = []; let n = 0;
async function look(name, page, hash) {
  if (only && !only.includes(name.split('/')[1])) return; n++;
  let f = a.frame(page); a.errors.length = 0;
  if (!f) { await a.nav(page + hash); f = a.frame(page); } else await f.evaluate((x) => { document.querySelectorAll('.so-toast.on').forEach((t) => t.classList.remove('on')); location.hash = x; }, hash);   // 上一頁留下的提示不算這一頁的
  const t = Date.now(); let state;
  for (;;) {   // 等到讀取中的樣子不見；八秒還在讀就算有問題
    state = await f.evaluate(() => { const tops = [...document.querySelectorAll('.so-view')], v = tops.at(-1); return { any: !!v, title: v?.querySelector('h1')?.textContent || '', wait: !!v?.querySelector('.so-wait'), toast: document.querySelector('.so-toast.on')?.textContent || '', text: ((v?.querySelector('.so-body') || v)?.textContent || '').trim().length }; });
    if ((state.any && !state.wait && Date.now() - t > 700) || Date.now() - t > 8000) break; await sleep(150);
  }
  await sleep(350); const say = (x) => bad.push(name + '　' + x);
  if (!state.any) say('沒有畫面'); if (state.wait) say('一直在讀取'); if (/還沒載入|重新整理|出錯|失敗/.test(state.toast)) say('跳出「' + state.toast + '」'); if (state.any && !state.text) say('整頁是空的'); if (!state.title) say('沒有標題');
  for (const e of a.errors) say('程式錯誤：' + e.slice(0, 160)); for (const x of await a.audit(page)) say(x);
  if (env.TOUR_SHOTS) shots.push(await a.shot('tour-' + name.replace('/', '-')));
}
const keys = (page, file) => a.frame(page).evaluate(async (file) => Object.keys((await import(file)).ROUTES), file);
if (groups.includes('social')) { await a.nav('Social.html#me'); for (const k of await keys('Social.html', './social/app.mjs')) if (PARAM.social[k] !== null) await look('social/' + (k || 'contacts'), 'Social.html', '#' + k + (PARAM.social[k] ? '=' + PARAM.social[k] : '')); }
if (groups.includes('profile')) { await a.nav('Profile.html#den'); for (const k of await keys('Profile.html', './profile/app.mjs')) if (PARAM.profile[k] !== null) await look('profile/' + (k || 'home'), 'Profile.html', '#' + k + (PARAM.profile[k] ? '=' + PARAM.profile[k] : '')); }
if (groups.includes('mini')) {
  await a.nav('Mini.html#room=' + direct); await sleep(900);
  const apps = await a.frame('Mini.html').evaluate(async () => Object.entries((await import('./mini/apps.mjs')).APPS).map(([k, x]) => [k, x.only || '']));
  for (const [k, where] of apps) await look('mini/' + k, 'Mini.html', '#room=' + (where === 'group' ? room : direct) + '&app=' + k);
  for (const k of ['poll', 'faq', 'calendar', 'project', 'table', 'music']) await look('mini/' + k, 'Mini.html', '#room=' + room + '&app=' + k);   // 群組裡再看一次：人多、權限不同
}
for (let i = 0; i < shots.length; i += 6) await sheet(shots.slice(i, i + 6), SHOTS + '/tour-' + groups.join('-') + '-' + toneKey + '-' + W + '-' + String(i / 6 + 1).padStart(2, '0') + '.png');
console.log(bad.length ? bad.map((x) => '✗ ' + x).join('\n') : '✓ 每一頁都打得開，沒有出錯'); console.log(`看了 ${n} 頁，${bad.length} 個問題（${toneKey}，${W}×${H}）`); await done(); if (bad.length) process.exit(1);
