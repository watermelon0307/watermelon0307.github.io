// node tools/mcp-bridge/classify.test.mjs — 測 os/mcp.js 怎麼替社群 MCP Server 的工具分權限（不連網、不啟動任何 Server）
//
// 資料：fixtures/wechat-tools.json（三台微信）、fixtures/qq-tools.json（Xadeus-QQ-MCP 的 33 個工具）、
// fixtures/social-tools.json（抖音兩台、小紅書、God's Eye View）、fixtures/wxbridge-tools.json（微信桥 weixin-bridge-mcp，簡中＋英文說明），
// 都是照原始碼抄下來的工具名字、說明、annotations、參數名。另外幾個已經在工具市集裡的工具（滴滴、美團、bilibili、抖音），
// 確保加了微信／QQ 的規則之後，它們的分類一個都沒變。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');

// 一個假的瀏覽器：只有 localStorage
const store = {};
const ls = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
const win = { localStorage: ls, document: {}, addEventListener() {} };
win.window = win; win.top = win;
vm.createContext(Object.assign(win, { console, JSON, Math, Date, Promise, setTimeout, clearTimeout, URL }));
vm.runInContext(readFileSync(join(root, 'os/mcp.js'), 'utf8'), win);
const M = win.WMCP;

const fx = (f) => JSON.parse(readFileSync(join(here, 'fixtures', f), 'utf8'));
const tools = (f) => fx(f).servers.flatMap((s) => s.tools);
const byName = (list) => Object.fromEntries(list.map((t) => [t.name, t]));
const need = (t) => M.needOf(t);
let n = 0;
const eq = (a, b, m) => { assert.equal(a, b, m); n++; };
const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---------- 已經接上的那幾台：分類不能變 ---------- */
const OLD = [
  ['add_food_to_cart', '点击菜品名进详情页加购', 'cart'],
  ['click_target', '点击餐厅名进入商店', 'cart'],
  ['smart_scroll', '按像素滑动', 'cart'],
  ['fetch_meituan_content', '获取列表（自动判断状态并清洗商户/菜品残留）', 'search'],
  ['search_video', '搜索bilibili上的视频', 'search'],
  ['send_comment', '在bilibili视频下发送评论，支持顶级评论和回复评论', 'post'],
  ['get_comments', '获取bilibili资源的评论列表', 'search'],
  ['check_login_status', 'Check bilibili login status', 'read'],
  ['like_video', 'Like a video', 'cart'],
  ['follow_user', 'Follow a user', 'cart'],
  ['send_message', '发送私信', 'post'],
  ['read_messages', '读取私信列表', 'read'],
  ['send_email', 'Send an email', 'post'],
  ['create_event', 'Create a calendar event', 'plan'],
  ['taxi_create_order', '创建打车订单', 'order'],
  ['get_weather', 'Get the weather forecast', 'search']
];
for (const [name, description, want] of OLD) eq(need({ name, description }), want, name + ' 還是 ' + want);
ok(!M.userOnly({ name: 'check_login_status' }), '看登入狀態不是「只有你能用」');

/* ---------- 微信 ---------- */
const wx = byName(tools('wechat-tools.json'));
for (const n of ['send_text_message', 'send_wechat_message', 'schedule_wechat_message', 'wechat_send_message', 'wechat_send_multiple_messages', 'wechat_send_to_multiple_friends']) {
  eq(need(wx[n]), 'post', n + '：傳訊息算「發文與傳訊息」');
  ok(M.ALWAYS[need(wx[n])], n + '：每一次都要你確認');
}
eq(need(wx.send_typing), 'post', 'send_typing（「對方正在輸入」）也算傳出去，每次確認');
eq(need(wx.get_messages), 'read', 'get_messages 只是讀');
eq(need(wx.wechat_get_chat_history), 'read', 'wechat_get_chat_history 只是讀');
for (const n of ['login_qrcode', 'check_qrcode_status', 'logout']) ok(M.userOnly(wx[n]), n + '：只有你自己能用');
for (const n of ['get_messages', 'send_text_message', 'wechat_get_chat_history']) ok(!M.userOnly(wx[n]), n + '：角色可以用（照權限）');
// get_messages 帶 wait=true 會等到有新訊息（最久七天）：固定成不等
assert.deepEqual(JSON.parse(JSON.stringify(M.argsFor(wx.get_messages, { wait: true, timeout: 60000 }))), { wait: false, timeout: 10000 }); n++;
// 群發：確認時把每個人都列出來
assert.deepEqual(Array.from(M.targets({ to_user: ['小明', '小紅', '阿華'], message: 'hi' })), ['小明', '小紅', '阿華']); n++;
assert.deepEqual(Array.from(M.targets({ contact_name: '家人群', message: 'hi' })), ['家人群']); n++;
assert.deepEqual(Array.from(M.targets({ to: 'wxid_abc@im.wechat', text: 'hi' })), ['wxid_abc@im.wechat']); n++;

/* ---------- QQ（Xadeus-QQ-MCP） ---------- */
const qq = byName(tools('qq-tools.json'));
eq(Object.keys(qq).length, 33, '33 個工具');
for (const n of ['send_message', 'send_image', 'send_voice', 'send_file', 'send_group_notice', 'recall_message']) eq(need(qq[n]), 'post', n + ' → 發文與傳訊息');
for (const n of ['kick_member', 'mute_member', 'unmute_member', 'set_member_card']) {
  eq(need(qq[n]), 'post', n + ' → 發文與傳訊息（群組管理）');
  ok(M.moderate(qq[n]), n + '：群組管理，確認時寫出對象');
}
assert.deepEqual(Array.from(M.targets({ group_id: '123456', user_id: '654321', duration: 600 })), ['654321', '123456']); n++;
for (const n of ['check_status', 'get_group_list', 'get_friend_list', 'get_recent_context', 'batch_get_recent_context', 'wait_for_reply', 'screenshot_chat', 'get_group_member_list', 'get_group_member_info']) {
  ok(['search', 'read'].includes(need(qq[n])), n + ' 只是讀（' + need(qq[n]) + '）');
  ok(!M.userOnly(qq[n]), n + '：角色可以用');
}
const wake = Object.keys(qq).filter((k) => /wake|timer/.test(k));
eq(wake.length, 13, '喚醒與定時器共 13 個');
for (const n of wake) ok(M.userOnly(qq[n]), n + '：只有你自己能用');
eq(need(qq.compress_context), 'order', 'compress_context 會刪掉原始訊息：每次確認');
// 沒有任何一個 QQ／微信工具被當成「付款」
for (const t of [...Object.values(qq), ...Object.values(wx)]) ok(need(t) !== 'pay', t.name + ' 不是付款');
// send_message 傳完預設會一直等對方回：固定 wait_reply=false
eq(M.argsFor(qq.send_message, { target: '1', content: 'hi', wait_reply: true }).wait_reply, false, 'send_message 一定不等回覆');
eq(M.argsFor(qq.send_message, { target: '1', content: 'hi' }).content, 'hi', '其他參數照原樣');
eq(M.argsFor(qq.wait_for_reply, { target: '1', timeout: 300 }).timeout, 20, 'wait_for_reply 最多等 20 秒');
eq(M.argsFor(qq.wait_for_reply, { target: '1', timeout: 5 }).timeout, 5, '比 20 秒短就照給的');
eq(M.fixedArgs(qq.send_image, {}).length, 0, 'send_image 沒有固定參數');
// 別台 Server 也叫 send_message，但沒有 wait_reply 參數：不加東西
eq('wait_reply' in M.argsFor({ name: 'send_message', schema: { properties: { to: {}, text: {} } } }, { to: 'a' }), false, '沒有那個參數就不加');

/* ---------- 抖音兩台、小紅書、God's Eye View（fixtures/social-tools.json） ---------- */
const sv = fx('social-tools.json').servers;
const dy1 = byName(sv[0].tools), dy2 = byName(sv[1].tools), xhs = byName(sv[2].tools), geye = byName(sv[3].tools);
eq(Object.keys(dy1).length, 8, 'hhy 抖音 8 個工具');
eq(Object.keys(dy2).length, 16, 'pazwu 抖音 16 個工具');
eq(Object.keys(xhs).length, 5, '小紅書 5 個工具');
// hhy 那台全部唯讀，角色都能用（照權限）
for (const t of Object.values(dy1)) {
  ok(['search', 'read'].includes(need(t)), 'hhy ' + t.name + ' 只是讀（' + need(t) + '）');
  ok(!M.userOnly(t), 'hhy ' + t.name + '：角色可以用');
}
// pazwu 那台：讀的照讀；登入、登出、掃碼只有你自己；下載、OCR、轉文字每次都要你點頭
for (const n of ['check_login_status', 'search_videos', 'get_video_detail', 'get_video_comments', 'get_sub_comments', 'get_user_info', 'get_user_posts', 'get_homefeed', 'resolve_share_url']) {
  ok(['search', 'read'].includes(need(dy2[n])), 'pazwu ' + n + ' 只是讀（' + need(dy2[n]) + '）');
  ok(!M.userOnly(dy2[n]), 'pazwu ' + n + '：角色可以用');
}
for (const n of ['logout', 'get_login_qrcode']) ok(M.userOnly(dy2[n]), 'pazwu ' + n + '：只有你自己能用');
for (const n of ['download_video', 'download_aweme_images', 'ocr_aweme_images', 'transcribe_video', 'batch_transcribe']) {
  eq(need(dy2[n]), 'order', 'pazwu ' + n + '：存檔或送去轉文字，每次確認');
  ok(M.ALWAYS[need(dy2[n])], n + '：開了權限也每次都問');
}
// 下載、OCR 不讓角色挑資料夾：save_dir 一律清空（用它的預設下載資料夾）
const dvt = { name: 'download_video', schema: dy2.download_video.inputSchema };
assert.deepEqual(JSON.parse(JSON.stringify(M.argsFor(dvt, { aweme_id: '1', save_dir: '/etc' }))), { aweme_id: '1', save_dir: '' }); n++;
eq(M.argsFor({ name: 'ocr_aweme_images', schema: dy2.ocr_aweme_images.inputSchema }, { aweme_id: '1', save_dir: 'C:\\Windows' }).save_dir, '', 'OCR 也一樣');
eq(M.fixedArgs({ name: 'transcribe_video', schema: dy2.transcribe_video.inputSchema }, {}).length, 0, 'transcribe_video 沒有 save_dir，不加東西');
eq('save_dir' in M.argsFor({ name: 'download_file', schema: { properties: { url: {} } } }, { url: 'x' }), false, '別台的 download 沒有 save_dir 就不加');
// 小紅書：xhs_login 能從你電腦上的 Chrome／Edge 讀出 Cookie——只有你自己能用；其他都是讀
ok(M.userOnly(xhs.xhs_login), 'xhs_login：只有你自己能用');
for (const n of ['xhs_search', 'xhs_detail', 'xhs_creator', 'xhs_status']) {
  ok(['search', 'read'].includes(need(xhs[n])), n + ' 只是讀（' + need(xhs[n]) + '）');
  ok(!M.userOnly(xhs[n]), n + '：角色可以用');
}
eq(need(xhs.xhs_status), 'read', 'xhs_status：名字結尾是 status，照讀取算（不用每次確認）');
ok(!M.userOnly({ name: 'check_login_status' }), '看登入狀態還是角色可以用（_login 只看結尾）');
// God's Eye View：全部 readOnlyHint=true 的公開資料
for (const t of Object.values(geye)) {
  ok(['search', 'read'].includes(need(t)), 'geye ' + t.name + ' 只是讀（' + need(t) + '）');
  ok(!M.userOnly(t), 'geye ' + t.name + '：角色可以用');
}
// 沒有任何一個被當成付款或傳訊息
for (const t of [...Object.values(dy1), ...Object.values(dy2), ...Object.values(xhs), ...Object.values(geye)]) ok(!['pay', 'post'].includes(need(t)), t.name + ' 不是付款／傳訊息');
// 名字有 status 但沾到錢：不走讀取捷徑
eq(need({ name: 'order_status', description: 'Get order status' }), 'order', '訂單狀態照舊算訂單');
eq(need({ name: 'resolve_payment', description: 'Resolve a payment dispute' }), 'pay', 'resolve 沾到付款不算讀');

/* ---------- 微信桥 weixin-bridge-mcp 0.2.9（fixtures/wxbridge-tools.json，簡中、英文說明各一份） ---------- */
const wb = fx('wxbridge-tools.json').servers;
const WANT = {
  weixin_connect: 'read', weixin_initialize: 'account', weixin_channel_status: 'read', weixin_read_events: 'read',
  weixin_ack_events: 'account', weixin_send_message: 'post', weixin_delivery_status: 'read', weixin_download_attachment: 'order',
  weixin_create_form: 'post', weixin_get_form_result: 'read', weixin_share_file_link: 'post', weixin_open_my_files: 'post',
  weixin_save_my_file: 'order', weixin_open_workbench: 'post', weixin_window_receive: 'read', weixin_window_reply: 'post'
};
const OWNER = ['weixin_connect', 'weixin_initialize', 'weixin_share_file_link', 'weixin_open_my_files', 'weixin_open_workbench'];
eq(wb.length, 2, '簡中、英文兩份');
for (const sv of wb) {
  eq(sv.tools.length, 16, sv.lang + '：16 個工具（預設 8 個＋工作台 6 個＋視窗線路 2 個）');
  for (const t of sv.tools) {
    eq(need(t), WANT[t.name], sv.lang + ' ' + t.name + ' → ' + WANT[t.name] + '（不管說明是哪一種語言）');
    eq(M.userOnly(t), OWNER.includes(t.name), sv.lang + ' ' + t.name + (OWNER.includes(t.name) ? '：只有你自己能用' : '：角色可以用（照權限）'));
    ok(need(t) !== 'pay', t.name + ' 不是付款');
  }
}
// 傳出去的、存檔的：開了權限也每次都要你點頭
for (const n of ['weixin_send_message', 'weixin_window_reply', 'weixin_create_form', 'weixin_download_attachment', 'weixin_save_my_file', 'weixin_ack_events']) ok(M.ALWAYS[WANT[n]], n + '：每一次都要你確認');
// 標成已處理：跟 QQ Bot 丟棄事件一樣算「領券與帳號操作」，角色預設 L3（每次都要你點頭）
eq(M.role.level('c1', 'sx', { name: 'weixin_ack_events', need: 'account' }), 3, 'weixin_ack_events 角色預設 L3');
eq(M.role.maxLv({ name: 'weixin_ack_events', need: 'account' }), 3, 'weixin_ack_events 再怎麼開都最多 L3');
eq(M.role.level('c1', 'sx', { name: 'weixin_read_events', need: 'read' }), 1, 'weixin_read_events 角色預設 L1（唯讀）');
eq(M.role.maxLv({ name: 'weixin_open_workbench', need: 'post' }), 0, '工作台連結：角色再怎麼設都是 L0');
// 對方之後自己標「會刪東西」：照更嚴的算；名字查表時不會拿到物件本身的屬性
eq(need({ name: 'weixin_read_events', annotations: { destructiveHint: true } }), 'account', '讀訊息標了 destructiveHint 就每次確認');
ok(M.ALWAYS[need({ name: 'weixin_ack_events', annotations: { destructiveHint: true } })], '標成已處理標了 destructiveHint 也每次確認');
for (const n of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) eq(typeof need({ name: n, description: '' }), 'string', n + '：不會拿到物件本身的屬性');
// 確認時寫出傳到哪個微信對話
assert.deepEqual(Array.from(M.targets({ account_id: 'weixin', conversation_id: 'o9abc@im.wechat', request_id: 'r1', content: { type: 'text', text: 'hi' } })), ['o9abc@im.wechat']); n++;

/* ---------- 真的跑一次 run()：固定參數有帶進任務、角色叫不動「只有你能用」的工具 ---------- */
const srv = M.putServer({ name: 'QQ', url: 'http://localhost:8796/mcp', on: true, tools: Object.values(qq).map((t) => ({ name: t.name, desc: t.description, schema: t.inputSchema, ann: t.annotations, need: M.needOf(t) })) });
M.setPerm('post', true);
await M.run(srv.id, 'send_message', { target: '1', content: 'hi' }).then(() => assert.fail('不該直接送出'), (e) => {
  ok(e.confirm, '傳訊息要你先確認');
  eq(e.task.args.wait_reply, false, '任務裡的參數已經是 wait_reply=false');
});
M.setPerm('plan', true);
await M.run(srv.id, 'add_timer', { message: 'x', interval_seconds: 60 }, { cid: 'c1' }).then(() => assert.fail('角色不該叫得動'), (e) => {
  ok(/只有你自己能用/.test(e.message), '角色叫 add_timer 被擋下：' + e.message);
});
await M.run(srv.id, 'add_timer', { message: 'x', interval_seconds: 60 }).then(() => assert.fail('你自己用也要先確認'), (e) => {
  ok(e.confirm, '你自己用定時器也要先確認');
});
// 微信桥：角色叫不動掃碼配對與工作台連結；你自己傳訊息也要先確認
const wsrv = M.putServer({ name: '微信桥', url: 'http://localhost:8809/mcp', on: true, tools: wb[0].tools.map((t) => ({ name: t.name, desc: t.description, schema: t.inputSchema, need: M.needOf(t) })) });
for (const name of ['weixin_connect', 'weixin_open_workbench', 'weixin_open_my_files']) {
  await M.run(wsrv.id, name, {}, { cid: 'c1' }).then(() => assert.fail('角色不該叫得動 ' + name), (e) => {
    ok(/只有你自己能用/.test(e.message), '角色叫 ' + name + ' 被擋下');
  });
}
await M.run(wsrv.id, 'weixin_send_message', { account_id: 'weixin', conversation_id: 'o9abc@im.wechat', request_id: 'r1', content: { type: 'text', text: 'hi' } }).then(() => assert.fail('不該直接送出'), (e) => {
  ok(e.confirm, '微信桥傳訊息要你先確認');
  eq(e.task.need, 'post', '任務記成「發文與傳訊息」');
});

// 市集服務：用真實工具名稱和容易誤判的說明／提示，檢查讀取與寫入不會混在一起。
for (const name of ['get_qqbot_status', 'read_qqbot_messages', 'send_qqbot_message']) {
  const t = { name, need: need({name}) };
  eq(M.role.gate('c1', 'telppa', t).ok, false, '預設不把好友私訊交給角色');
  M.role.setLevel('c1', 'telppa', t, 4);
  eq(M.role.gate('c1', 'telppa', t).confirm, name === 'send_qqbot_message', '送出私訊仍需確認');
}
const telppa = M.putServer({ name: 'QQBot', url: 'http://localhost:8808/mcp', on: true, tools: [{name: 'read_qqbot_messages', need: 'read'}] });
await assert.rejects(M.run(telppa.id, 'read_qqbot_messages', {user_id: '12345'}, {cid:'c2'}), /L0/);
const groups = {
  search: 'campaign-calender now-time-info wyc_estimate map_geocode map_reverse_geocode map_search_places map_directions map_directions_matrix map_place_details map_road_traffic map_weather map_poi_extract search_feeds get_feed_detail get_horoscope fetch_url fetch_urls SpotifySearch qqbot_capabilities',
  read: 'get_qqbot_status read_qqbot_messages available-coupons my-coupons map_ip_location get_login_qrcode list_feeds get_my_profile list_notifications get_unread_count get_creator_stats get_note_stats SpotifyGetInfo qqbot_list_history qqbot_list_pending qqbot_status qqbot_wait_event',
  post: 'send_qqbot_message send_moments qqbot_reply_event publish_content publish_with_video post_comment_to_feed reply_comment_in_feed reply_notification',
  account: 'auto-bind-coupons like_feed favorite_feed like_notification delete_cookies qqbot_discard_event',
  order: 'wyc_new_order',
  music: 'SpotifyPlayback SpotifyPlaylist SpotifyQueue',
  local: 'browser_install'
};
for (const [kind, names] of Object.entries(groups)) {
  const writes = !['search','read'].includes(kind);
  eq(!!M.ALWAYS[kind], writes, kind);
  for (const name of names.split(' ')) {
    const t = { name, description: '查詢／列表', annotations: {readOnlyHint: true} };
    eq(need(t), kind, name);
    if (writes) ok(M.role.maxLv({...t,need:kind}) <= 3, name + ' 不可自動執行');
  }
}
for (const name of ['delete_cookies','get_login_qrcode','douyin_browser_login','browser_install','qqbot_discard_event']) {
  eq(M.role.maxLv({name,need:need({name})}), 0, name + ' 限本人');
}
eq(need({name:'search_feeds',annotations:{destructiveHint:true}}),'account','毀損提示優先');
eq(M.argsFor({name:'qqbot_wait_event',schema:{properties:{timeout_seconds:{}}}}, {timeout_seconds:3600}).timeout_seconds,20,'qqbot_wait_event 受限');
assert.deepEqual(Array.from(M.targets({event_id:'evt',feed_id:'post1',comment_id:'comment'})),['evt','post1','comment']);
// 載入舊版已存的清單，不能透過新連線在沒有憑證庫的情況下寫入密碼。
const oldMcd = { id:'mcd-demo', name:'麥當勞', url:'https://mcp.mcd.cn/mcp-servers/mcd-mcp', auth:'demo', on:true,
  tools:[{name:'auto-bind-coupons',need:'search'}] };
assert.throws(()=>M.putServer(oldMcd),/先加密/);
const beforeUpgrade = JSON.parse(ls.getItem('warmth.connect.servers'));
ls.setItem('warmth.connect.servers',JSON.stringify([...beforeUpgrade,oldMcd]));
const mcd = M.server(oldMcd.id);
eq(mcd.auth, 'demo','舊版憑證仍可由原裝置讀取');
eq(M.server(mcd.id).tools[0].need, 'account','快取的領券權限也要更新');
await assert.rejects(() => M.run(mcd.id,'auto-bind-coupons',{}), /還沒開放/);
M.setPerm('account',true);
await assert.rejects(() => M.run(mcd.id,'auto-bind-coupons',{}), e => e.confirm === true);
eq(M.credentialError({url:mcd.url,auth:'Bearer demo'}), '', '允許帶前綴的 Token');
ok(M.credentialError({url:mcd.url,auth:'Bearer YOUR_MCP_TOKEN'}), '不轉送範例 Token');
ok(M.credentialError({url:'https://mcp.didichuxing.com/mcp-servers?key=YOUR_API_KEY'}),'不轉送範例 Key');
win.fetch = async (_,init) => Response.json({ jsonrpc:'2.0', id:JSON.parse(init.body).id, result: {content:[{type:'text',text:'Unable to get horoscope data'}]} });
const horoscopeFailure = await M.callVia({via:'direct',url:'https://fixture.example/mcp'},'get_horoscope',{type:'aries',time:'today'});
eq(horoscopeFailure.ok, false, '上游失敗文字不當成功');
ok(horoscopeFailure.text.includes('沒有取得運勢') && horoscopeFailure.text.includes('api.vvhan.com'), '分辨上游失敗與 MCP 失敗');
eq(horoscopeFailure.content[0].text, horoscopeFailure.text, '工具結果與介面使用一致的訊息');
win.fetch = async (_,init) => Response.json({jsonrpc:'2.0', id:JSON.parse(init.body).id, result:{content:[{type:'text', text:'牡羊座今日運勢'}]}});
const horoscopeOk = await M.callVia({via:'direct',url:'https://fixture.example/mcp'},'get_horoscope',{type:'aries',time:'today'});
ok(horoscopeOk.ok && horoscopeOk.text === '牡羊座今日運勢', '資料來源恢復時照常顯示結果');

// 一台伺服器超過 24 個工具時，其他服務仍能出現在聊天可用工具清單。
win.document = { readyState: 'loading', addEventListener() {} };
vm.runInContext(readFileSync(join(root, 'os/mcp-agent.js'), 'utf8'), win);
const register = (id, names) => M.putServer({
  id, name: id, via: 'direct', url: 'http://localhost:8807/mcp', on: true,
  tools: names.map(name => ({name, need: need({name})}))
});
register('spotify', ['SpotifySearch', 'SpotifyPlayback']);
register('xhs', ['search_feeds','get_login_qrcode','delete_cookies']);
register('didi', ['wyc_estimate','wyc_new_order']);
register('many', Array.from({length: 100}, (_, i) => 'search_item_' + i));
const before = win.YWMcpAgent.note('test');
for (const tool of ['SpotifySearch','search_feeds','wyc_estimate']) ok(before.includes(tool), '多服務可見 ' + tool);
for (const tool of ['get_login_qrcode','delete_cookies','SpotifyPlayback','wyc_new_order']) ok(!before.includes(tool), '不公開 ' + tool);
M.setPerm('music',true);
M.setPerm('order',true);
const after = win.YWMcpAgent.note('test');
for (const tool of ['SpotifyPlayback','wyc_new_order','wyc_estimate']) {
  ok(after.split('\n').some(line => line.includes(tool) && line.includes('需確認')), '需確認 ' + tool);
}
for (const name of ['add_food_to_cart', 'click_target']) {
  const t = { name, need: 'cart' };
  ok(M.role.sensitive(t), '美團總是確認 ' + name);
  eq(M.role.maxLv(t), 3, '美團禁止免確認 ' + name);
}

/* ---------- 高德、瑞幸、HTTP 工具 ---------- */
for (const t of tools('amap-tools.json')) {
  eq(need(t), t.name === 'maps_ip_location' ? 'read' : 'search', '高德 ' + t.name + ' 只是查資料');
  ok(M.gate(need(t)).ok, '高德 ' + t.name + ' 預設就能查');
}
for (const name of ['maps_schema_take_taxi', 'maps_schema_navi']) eq(need({ name, description: '打开高德' }), 'order', '高德的喚起連結每次確認 ' + name);
{
  const all = tools('amap-tools.json').map(t => ({ name: t.name, desc: t.description, need: need(t), schema: t.inputSchema }));
  M.putServer({ id: 'amap', name: '高德地圖', on: true, via: 'relay', transport: 'http', url: 'https://mcp.amap.com/mcp', tools: all });
  const walk = M.server('amap').tools.find(t => t.name === 'maps_direction_walking');
  ok(/高德/.test(M.actionWarning(walk)) && !/滴滴/.test(M.actionWarning(walk)), '同名工具不會說成送往滴滴');
  ok(/滴滴/.test(M.actionWarning({ name: 'maps_direction_walking', need: 'search' })), '滴滴的提示沒變');
  const list = win.YWMcpAgent.avail('test').filter(x => x.sid === 'amap');
  ok(['maps_geo', 'maps_direction_driving', 'maps_around_search'].every(k => list.find(x => x.t.name === k).confirm), '會送出地點的都先問');
  for (const k of ['maps_geo', 'maps_regeocode', 'maps_ip_location', 'maps_direction_driving', 'maps_around_search']) eq(M.role.maxLv(all.find(t => t.name === k)), 3, '高德 ' + k + ' 不能設成自動');
  eq(M.role.maxLv(all.find(t => t.name === 'maps_weather')), 4, '查城市天氣可以設成自動');
  ok(win.YWMcpAgent.route('test', '用高德查一下外灘附近').some(x => x.sid === 'amap'), '說到高德會找到');
}
// 瑞幸：工具名沒有核對過，只確認下單與付款這類名字一定要問
for (const [name, description, want] of [['createOrder', '提交订单', 'order'], ['cancelOrder', '取消订单', 'order'], ['queryPayLink', '获取支付链接', 'pay'], ['doSomething', '', 'order']])
  eq(need({ name, description }), want, '瑞幸 ' + name);
{
  const http = (o) => ({ id: 'h', name: '我的匯率', on: true, via: 'direct', transport: 'rest', authType: 'none', url: 'https://api.example.com/',
    rest: [{ name: 'get_rate', title: '查匯率', desc: '想知道兩種貨幣怎麼換', method: 'GET', template: '/v1/{a}', params: [{ name: 'a', type: 'string', required: true }], ...o }],
    tools: [{ name: 'get_rate', need: 'search', http: { method: 'GET' } }] });
  const t = (o, s) => M.rest.tools({ ...http(o), ...s })[0];
  eq(t().need, 'search', 'HTTP GET 是查資料');
  eq(t({}, { authType: 'bearer' }).need, 'read', '帶金鑰的 GET 算讀帳號資料');
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'get', '', undefined]) {
    const x = t({ method, title: '查詢', desc: '唯讀，只是搜尋，不會改任何東西 read only' });
    ok(M.ALWAYS[x.need] && M.role.maxLv(x) === 3 && M.role.sensitive(x), 'HTTP ' + method + ' 說明再無害都要確認');
  }
  eq(t({ desc: '幫我付款' }).need, 'pay', '說明只會變嚴'); eq(t({ name: 'delete_all' }).need, 'order', '刪除類的 GET 要確認');
  // 地點、地址、電話：查資料也每次確認，不能設成自動
  for (const [name, desc] of [['latitude'], ['userLat'], ['lon'], ['origin', '起點座標'], ['to_address'], ['phoneNumber'], ['q', '收件地址']]) {
    const x = t({ params: [{ name: 'a', type: 'string' }, { name, type: 'string', desc }] });
    ok(x.need === 'search' && M.role.sensitive(x) && M.role.maxLv(x) === 3 && /地點、地址或電話/.test(M.actionWarning(x)), 'HTTP 參數 ' + name + ' 每次確認');
  }
  for (const [name, desc] of [['language'], ['translate'], ['longest'], ['city', '城市名稱'], ['platform']]) eq(M.role.maxLv(t({ params: [{ name, type: 'string', desc }] })), 4, 'HTTP 參數 ' + name + ' 不算地點');
  M.putServer(http({ method: 'POST' }));
  eq(M.server('h').tools[0].need, 'order', '存檔裡寫 search 不算數');
  M.putServer(http());
  ok(win.YWMcpAgent.route('test', '現在日圓匯率多少').some(x => x.sid === 'h'), '用自己取的名稱找得到');
  ok(!win.YWMcpAgent.route('test', '晚安，早點睡').some(x => x.sid === 'h'), '不相干的話不帶');
  ok(/高德的座標|伺服器=我的匯率 名稱=get_rate/.test(win.YWMcpAgent.note('test', '查一下匯率')), '寫進可用工具');
}
console.log('classify：' + n + ' 項全部通過');
