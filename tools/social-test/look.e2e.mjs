// 裝扮在聊天室裡：對方馬上看到我的頭像框、氣泡、進場；兩個人用同一張背景；不想看別人的可以關；群組收斂成淡淡一點顏色；
// 每一種氣泡在每個色調都讀得清楚（印出最差的幾組）。挑裝扮在 look-outfit，主題在 look-shop。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { L, clean, database, enter, say, until } from './chat-lib.mjs';
import { ok, pictures, put, top } from './look-lib.mjs';

const pic = await pictures(), a = await account('小安', pic.a), b = await account('藍瀨', pic.b), c = await account('長庚'), ab = await befriend(a, b); await befriend(a, c); await befriend(b, c);
for (const x of [a, b, c]) await x.rpc('privacy', { p_options: { presence: 'online' } });
const first = await say(b, ab, '你到哪裡了'); await say(a, ab, '剛過橋，有人在賣烤地瓜，我買兩個回去。你要原味的還是要撒梅粉？'); await say(a, ab, '原味的比較甜，我買原味的好了', { reply: first.id }); await say(a, ab, '樓下的貓坐在你的車上不肯走', { sec: 6 }, 'voice'); await say(b, ab, '', { img: pic.cat, w: 900, h: 900 }, 'image'); await say(b, ab, '水我先燒上');
await open(b); await enter(b, ab); const his = L(b).locator('.lk-msg:not(.me, .sys)'), mine = L(b).locator('.lk-msg.me');

// ---------- 換上，對方那邊不用重開 ----------
await his.first().waitFor(); assert.equal(await L(b).locator('.sk-b').count(), 0, '沒有人裝扮的時候，聊天室跟原本一模一樣'); assert.equal(await L(b).locator('.lo-w:not([hidden])').count(), 0);
await a.rpc('outfit_set', { p_patch: { frame: { m: await put(a, pic.ring, { w: 240, h: 240 }), n: '月桂', k: 1320, c: ['#c9dbd2', '#4e7a62'] }, bubble: { k: 'stamp', c: '#dccbe0', l: '#7b5c86' }, enter: { k: 'leaf', t: '我來了' } } });
await his.first().locator('.lk-bub.sk-stamp').waitFor(); await until(() => his.first().locator('.lk-av .lo-w:not([hidden]) img').evaluate((el) => el.complete && el.naturalWidth === 240), '頭像框的圖'); assert.equal(await his.locator('.sk-stamp').count(), 3, '文字、回覆、語音都換了'); assert.equal(await mine.locator('.sk-stamp').count(), 0, '我說的話還是我自己的樣子');
const box = await his.first().locator('.lk-av').boundingBox(); assert.deepEqual([box.width, box.height], [36, 36], '戴了框，頭像佔的位置不變'); ok('對方換上頭像框和氣泡，我這邊開著的聊天馬上換');

// ---------- 進場 ----------
await open(a); await enter(a, ab); const door = L(b).locator('.sk-door .sk-e'); await door.waitFor(); assert.match((await door.innerText()).replace(/\s+/g, ''), /^小安我來了$/);
assert.ok(await L(b).evaluate(() => { const r = document.querySelector('.sk-door .sk-e').getBoundingClientRect(); return !document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('.sk-door'); }), '進場的時候照樣按得到後面的東西');
await door.waitFor({ state: 'detached', timeout: 4500 }); const db = await database(), later = () => db.all("update public.warmth_link_entrances set at = at - interval '11 minutes'"), again = async () => { await a.nav('Settings.html'); await enter(a, ab); };
await again(); await sleep(2600); assert.equal(await door.count(), 0, '十分鐘內只有一次');
await b.p.emulateMedia({ reducedMotion: 'reduce' }); await b.nav('Settings.html'); await enter(b, ab); await later(); await again(); await sleep(2600); assert.equal(await door.count(), 0, '減少動態效果就不放'); await b.p.emulateMedia({ reducedMotion: 'no-preference' });
ok('進場：對方開著聊天才看得到，不擋按鈕，十分鐘一次，減少動態效果時不放');

// ---------- 不想看別人的裝扮 ----------
const look = async (x) => { await L(x).locator('[data-a="info"]').first().click(); await L(x).locator('[data-a="bubble"]').click(); await top(L(x), '.lo-tabs').waitFor(); await sleep(500); }, back = async (x) => { await top(L(x), '.so-bar .so-ib').first().click(); await sleep(400); await L(x).locator('.lk-main [data-a="back"]').first().click(); await L(x).locator('#lk-msgs').waitFor(); await sleep(300); };
await look(b); await top(L(b), '.so-bar .so-ib').last().click(); const others = L(b).locator('.so-sheet [role=switch]').first(); assert.equal(await others.getAttribute('aria-checked'), 'true'); await others.click(); await L(b).locator('.so-sheet header .so-ib').click(); await sleep(300); await back(b);
await until(async () => await his.locator('.sk-stamp').count() === 0, '別人的氣泡收起來'); assert.ok(await his.first().locator('.lk-av .lo-w:not([hidden])').count(), '頭像框是臉的一部分，照樣看得到');
await look(b); await top(L(b), '.so-bar .so-ib').last().click(); await others.click(); await L(b).locator('.so-sheet header .so-ib').click(); await sleep(300); await back(b); await his.first().locator('.sk-stamp').waitFor(); ok('「看別人的裝扮」關掉就都是我的樣子，再打開就回來');

// ---------- 兩個人用同一張 ----------
await look(a); await top(L(a), '.lo-tabs button').first().click(); await top(L(a), '.bgs .lo-cell').filter({ hasText: '花枝' }).click(); await sleep(400); await clean(a, 'Link.html', '聊天外觀'); await top(L(a), '.lo-pair.ask').click(); await until(async () => /回答/.test(await top(L(a), '.lo-pair').innerText()), '問過了');
const ask = L(b).locator('.sk-ask'); await ask.waitFor(); assert.equal(await L(b).locator('.lk-main.sk-on').count(), 0, '還沒答應之前什麼都沒有換'); await clean(b, 'Link.html', '對方的提議'); await ask.locator('.main').click(); await L(b).locator('.lk-main.sk-on .sk-bgd canvas').waitFor(); await clean(b, 'Link.html', '先看看'); assert.equal((await b.rpc('outfit_room', { p_room: ab })).shared, null, '看看而已');
await ask.locator('.main').click(); await ask.waitFor({ state: 'detached' }); await until(async () => (await a.rpc('outfit_room', { p_room: ab })).shared?.look.bg.k === 'branch', '說好了'); await until(async () => /用同一張/.test(await top(L(a), '.lo-pair').innerText()) && !/回答/.test(await top(L(a), '.lo-pair').innerText()), 'A 那邊也換了'); await back(a);
await L(a).locator('.lk-main.sk-on .sk-bgd canvas').waitFor(); await L(b).getByText('現在兩個人用同一張聊天背景').waitFor(); await clean(b, 'Link.html', '聊天室', true); ok('提議 → 對方先看看再答應 → 兩邊同一張，聊天裡留下一句');
await look(b); await top(L(b), '.lo-tabs button').first().click(); await top(L(b), '.lo-pair button').click(); await sleep(500); await back(b); await until(async () => await L(b).locator('.lk-main.sk-on').count() === 0, '各用各的'); await until(async () => await L(a).locator('.lk-main.sk-on').count() === 0, '對方也換回來'); ok('任何一邊都可以換回自己的');

// ---------- 群組 ----------
const camp = (await a.rpc('group_create', { p_name: '週末去露營', p_ids: [b.me.id, c.me.id] })).room; await c.rpc('outfit_set', { p_patch: { bubble: { k: 'film', c: '#33363b', l: '#d9d5c8' } } }); await say(a, camp, '帳篷我帶，誰有睡袋？'); await say(c, camp, '我有兩個，一個是夏天的'); await say(b, camp, '我帶鍋子');
await enter(b, camp); await until(async () => await his.locator('.lk-bub.sk-c').count() === 2, '群組裡的顏色'); assert.deepEqual(await his.locator('.lk-bub').evaluateAll((l) => l.map((x) => x.classList.contains('sk-plain'))), [true, true], '郵票和底片在群組裡都是素面，只留一點顏色'); await clean(b, 'Link.html', '群組'); ok('群組：每個人只留一點點自己的顏色');

// ---------- 每一種氣泡 × 每一個色調 ----------
const all = []; for (const tone of ['mist', 'night', 'sakura', 'mint', 'deep', 'graphite']) {
  await b.tone(tone); await sleep(200);
  all.push(...await L(b).evaluate(async (tone) => {
    const { BUBBLES, preset, dress } = await import('./profile/look/bubbles.mjs'), g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
    const rgb = (css, under) => { g.clearRect(0, 0, 1, 1); if (under) { g.fillStyle = under; g.fillRect(0, 0, 1, 1); } g.fillStyle = css; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); }, lum = (c) => { const [r, gg, bb] = c.map((v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * gg + .0722 * bb; }, ratio = (x, y) => { const [p, q] = [lum(x), lum(y)].sort((m, n) => n - m); return (p + .05) / (q + .05); };
    const host = document.createElement('div'); host.className = 'lk-msg'; document.querySelector('#lk-msgs').append(host); const out = [];
    for (const s of BUBBLES) for (const mine of [true, false]) for (const [what, cfg] of [['預設', preset(s.k)], ['跟著系統配色', { ...preset(s.k), c: null, l: null }]]) {
      host.className = 'lk-msg' + (mine ? ' me' : ''); const el = document.createElement('div'); el.className = 'lk-bub'; host.replaceChildren(el); dress(el, cfg, { mine, seal: '安' }); const probe = (prop, value) => { const i = document.createElement('i'); i.style.setProperty(prop, value); el.append(i); const v = getComputedStyle(i).getPropertyValue(prop); i.remove(); return v; };
      const base = getComputedStyle(document.body).backgroundColor, fill = probe('background-color', 'var(--kf)'), f = rgb(fill, base), text = getComputedStyle(el).color;
      out.push([ratio(rgb(text, fill), f), '字'], [ratio(rgb(probe('color', 'var(--ink2)'), fill), f), '次要的字'], [ratio(rgb(probe('color', 'var(--acc)'), fill), f), '連結']); if (s.under) out.push([ratio(rgb(text, fill), rgb(probe('background-color', 'var(--ks)'), fill)), '字和底下的線']);
      for (const x of out) if (x.length === 2) x.push(`${tone} ${s.name}（${what}，${mine ? '我' : '對方'}）`);
    }
    host.remove(); return out;
  }, tone));
}
await b.tone('mist'); all.sort((x, y) => x[0] - y[0]); console.log('  對比最低的五組：\n' + all.slice(0, 5).map(([n, what, who]) => '    ' + n.toFixed(2) + ' : 1　' + who + '，' + what).join('\n')); assert.ok(all.length > 500 && all[0][0] >= 4.5, '有一組氣泡讀不清楚：' + all[0]); ok(all.length + ' 組氣泡配色都在 4.5 : 1 以上');
await db.end(); assert.deepEqual([a.errors, b.errors], [[], []]); await done();
