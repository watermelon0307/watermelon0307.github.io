// 一起看：各自手上的檔案。同一個檔案直接對上；不同的檔案說清楚；自己調差幾秒；聊天裡傳過的短片也能放；YouTube 用嵌入播放器一起播、一起停。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { eye, gap, go, img, item, list, until } from './m11-lib.mjs';
const ok = (t) => console.log('✓ ' + t), F = (x) => x.frame('Mini.html'), tap = (x, name) => F(x).getByRole('button', { name, exact: true }).last().click(), over = (x) => F(x).locator('.cinema-h-over');
const film = readFileSync(new URL('./m11-film.webm', import.meta.url)), other = Buffer.concat([film, Buffer.from([0xec, 0x84, 0, 0, 0, 0])]);   // 尾巴多一個空的區塊：片長一樣、內容不一樣
const a = await account('藍瀨', img('aobuta-mai.jpg')), b = await account('小雨', img('aobuta-tomoe.jpg')), room = await befriend(a, b); for (const x of [a, b]) await open(x);
const same = async (why, want = 0, most = .3) => { let g = null; await until(async () => { const [x, y] = await Promise.all([eye(a), eye(b)]); if (!x?.on || !y?.on) return false; g = await gap(a, b, eye); return Math.abs(g - want) < most; }, why, 14000).catch((e) => { throw new Error(e.message + '，差 ' + g); }); return g.toFixed(3); };
const give = async (x, name, buffer, click) => { const [c] = await Promise.all([x.p.waitForEvent('filechooser'), click()]); await c.setFiles({ name, mimeType: 'video/webm', buffer }); };

// 甲選自己的檔案；不會上傳
await go(a, room, 'cinema'); await tap(a, '放一部片'); await give(a, '銀河旅店 第三集.webm', film, () => tap(a, '選手機裡的影片')); await F(a).getByText('各自的檔案').waitFor(); assert.equal(await F(a).locator('[aria-label="片名"]').inputValue(), '銀河旅店 第三集'); await tap(a, '進放映廳');
await until(async () => (await list(a, room, 'cinema', 'show')).length === 1, '排好'); const id = (await list(a, room, 'cinema', 'show'))[0].id, src = (await item(b, id)).data.src; assert.equal(src.t, 'file'); assert.equal(src.size, film.length); assert.ok(Math.abs(src.len - 40000) < 200); assert.match(src.sum, /^[0-9a-f]{32}$/); assert.ok(JSON.stringify(src).length < 400, '伺服器上只有檔名、大小、片長、指紋');
// 乙選了內容不一樣的：照實說，但是一樣長，可以用
await go(b, room, 'cinema'); await tap(b, '進場'); await over(b).getByText('選你手上的檔案').waitFor(); await give(b, 'galaxy_ep3.webm', other, () => over(b).getByRole('button', { name: '選檔案' }).click()); await F(b).getByText('不是同一個檔案，但是一樣長').waitFor(); await over(b).getByRole('button', { name: '進場', exact: true }).click().catch(() => {}); await over(a).getByText('小雨也坐好了').waitFor(); ok('各自的檔案，指紋不一樣會說');
await tap(a, '開始放映'); ok('兩個檔案一起放，差 ' + await same('一起放'));
// 乙的版本片頭比較短：自己調一秒，只動自己這邊
await tap(b, '更多'); await F(b).locator('.so-menu button').filter({ hasText: '我這邊差幾秒' }).click(); await tap(b, '我比大家慢'); await tap(b, '我比大家慢'); ok('自己調一秒，差 ' + await same('只動自己這邊', -1)); assert.ok((await item(a, id)).marks.some((m) => m.k === 'here' && m.p === b.me.id && m.v?.o === 1), '其他人看得到他調了幾秒');
await tap(a, '更多'); await F(a).locator('.so-menu button').filter({ hasText: '散場' }).click(); await F(a).getByRole('button', { name: '散場' }).last().click(); await F(b).getByRole('slider', { name: '分數' }).waitFor();

// 聊天裡傳過的短片
await a.rpc('send', { p_room: room, p_kind: 'asset', p_body: '', p_meta: { name: '貓跳上櫃子.webm', mime: 'video/webm', data: film.toString('base64') }, p_client_id: randomUUID() }); await go(b, room, 'cinema'); await tap(b, '排一場'); await F(b).getByRole('button', { name: '聊天裡傳過的影片' }).click(); await F(b).getByText('貓跳上櫃子').click(); await tap(b, '進放映廳'); await until(async () => (await eye(b))?.src.startsWith('blob:'), '從聊天拿下來'); ok('聊天裡的短片放得出來');

// YouTube：假的嵌入播放器，照真的那一套訊息說話
const TUBE = `<!doctype html><script>let s=2,t=0,at=Date.now(),L=null;const now=()=>s===1?t+(Date.now()-at)/1000:t,set=(n)=>{t=now();at=Date.now();s=n;say('onStateChange',n);info()},say=(event,info)=>L&&parent.postMessage(JSON.stringify({event,info,id:'wt',channel:'widget'}),'*'),info=()=>say('infoDelivery',{currentTime:now(),currentTimeLastUpdated_:Date.now()/1000,duration:212,playerState:s});window.tube=()=>({s,t:now()});addEventListener('message',(e)=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.event==='listening'){if(!L){L=1;say('initialDelivery',{duration:212,playerState:s,currentTime:0});say('onReady')}return}if(m.func==='playVideo')set(1);if(m.func==='pauseVideo')set(2);if(m.func==='seekTo'){t=m.args[0];at=Date.now();info()}});setInterval(info,250)</script>`;
for (const x of [a, b]) await x.ctx.route('https://www.youtube-nocookie.com/embed/**', (r) => r.fulfill({ contentType: 'text/html', body: TUBE }));
const tube = (x) => x.p.frames().find((f) => f.url().includes('youtube-nocookie.com/embed'))?.evaluate(() => ({ ...window.tube(), now: Date.now() / 1000 }));
await go(a, room, 'cinema'); await tap(a, '排一場'); await F(a).fill('.so-find input', '【貓咪的一天】 https://youtu.be/M7lc1UVf-VE'); await tap(a, '進放映廳'); await until(async () => (await list(a, room, 'cinema', 'show')).some((x) => x.data.src?.t === 'yt'), 'YouTube 那一場'); const y = (await list(a, room, 'cinema', 'show')).find((x) => x.data.src?.t === 'yt'); assert.equal(y.title, '貓咪的一天');
await go(b, room, 'cinema', y.id); await F(b).getByRole('button', { name: '進場，藍瀨在裡面' }).click(); await sleep(500); if (await over(b).getByRole('button', { name: '進場', exact: true }).count()) await over(b).getByRole('button', { name: '進場', exact: true }).click(); await over(a).getByText('小雨也坐好了').waitFor(); await tap(a, '開始放映'); await until(async () => { const [p, q] = await Promise.all([tube(a), tube(b)]); return p?.s === 1 && q?.s === 1 && Math.abs((p.t - p.now) - (q.t - q.now)) < .5; }, 'YouTube 一起播', 15000); await tap(b, '暫停'); await until(async () => (await tube(a)).s === 2, '一起停'); ok('YouTube 一起播、一起停');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();
