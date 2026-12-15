// 真正的 HTTP 橋接器 → stdio → 本機模擬 NapCat。沒有登入 QQ，也沒有對外連線。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { bridgeEnv, plan } from './services.mjs';
import { qqClient, qqConfig, qqTools } from './qqbot.mjs';

const playwright = createRequire(import.meta.url).resolve(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { wsServer } = createRequire(playwright)('playwright-core/lib/utilsBundle');
const server = new wsServer({ host: '127.0.0.1', port: 0 });
await once(server, 'listening');
const env = {
  WARMTH_BRIDGE_TOKEN: 'test-bridge', WARMTH_NAPCAT_TOKEN: 'test-napcat', WARMTH_NAPCAT_PORT: String(server.address().port),
  WARMTH_QQ: '123456', WARMTH_QQ_FRIENDS: '234567,345678', WARMTH_QQ_IMAGE_HOSTS: 'images.example'
};
let peer, self = 123456, mode = '', connections = 0;
const actions = [], sent = [];
const send = packet => peer.send(JSON.stringify(packet));
const event = { post_type: 'message', message_type: 'private', sub_type: 'friend', self_id: self,
  user_id: 234567, time: 1700000000, message_id: 11, message: [{type:'text',data:{text:'晚安 🐈'}},
    {type:'image',data:{url:'https://images.example/cat.jpg'}}, {type:'text',data:{text:'明天見'}}] };
server.on('connection', (ws, req) => {
  peer = ws;
  connections++;
  assert.equal(req.url, '/');
  assert.equal(req.headers.authorization, 'Bearer ' + env.WARMTH_NAPCAT_TOKEN);
  ws.on('message', buf => {
    const { action, params, echo } = JSON.parse(String(buf));
    actions.push(action);
    const ok = data => ws.send(JSON.stringify({ echo: String(echo), status: 'ok', retcode: 0, data }));
    if (action === 'get_login_info') return ok({ user_id: self });
    assert.equal(action, 'send_private_msg');
    sent.push(params);
    if (mode === 'drop') return ws.terminate();
    if (mode === 'reject') return send({ echo, status: 'failed', retcode: 100, message: 'secret ' + env.WARMTH_NAPCAT_TOKEN });
    if (mode === 'reverse' && sent.length === 1) return setTimeout(() => ok({message_id: -1}), 100);
    ok({message_id: sent.length});
  });
});

const service = plan(['telppa-qqbot'], env).list[0];
const port = 27000 + Math.floor(Math.random() * 3000);
service.args[service.args.indexOf('--port') + 1] = String(port);
const child = spawn(process.execPath, service.args, { env: bridgeEnv(service, env), stdio: ['ignore','ignore','pipe'] });
let log = '', uid = 0;
child.stderr.on('data', data => { log += data; });
const rpc = async (method, params = {}, token = env.WARMTH_BRIDGE_TOKEN) => {
  const id = ++uid;
  const res = await fetch('http://127.0.0.1:' + port + '/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ jsonrpc: '2.0', method, params, id }), signal: AbortSignal.timeout(8000)
  });
  if (res.status === 401) return 401;
  const msg = await res.json();
  assert.equal(msg.id, id);
  assert.doesNotMatch(JSON.stringify(msg), /test-napcat|test-bridge/);
  return msg;
};
const call = async (name, args = {}) => {
  const {result} = await rpc('tools/call', { name, arguments: args });
  const text = result.content[0].text;
  if (result.isError) throw Error(text);
  return JSON.parse(text);
};
const user_id = '234567';
const sendMessage = args => call('send_qqbot_message', { user_id, ...args });
const read = args => call('read_qqbot_messages', {user_id, ...args});
try {
  for (let i = 0; i < 100 && !log.includes('已啟動') && child.exitCode == null; i++) await delay(50);
  assert.match(log, /已啟動/);
  assert.equal(await rpc('tools/list', {}, 'bad'), 401);
  assert.equal((await rpc('initialize')).result.serverInfo.name, 'telppa-qqbot');
  assert.equal(connections, 0);
  assert.deepEqual((await rpc('tools/list')).result.tools, qqTools);
  assert.equal((await call('get_qqbot_status')).user_id, env.WARMTH_QQ);
  assert.equal(connections, 1);
  peer.send('invalid-json');
  for (const [i, patch] of [{post_type:'message_sent'}, {self_id:12345}, {message_type:'group'}, {sub_type:'other'},
    {user_id:987654}, {post_type:'notice'}, {post_type:'request'}].entries()) send({...event, message_id: 40+i, ...patch});
  send(event);
  send(event);
  send({...event, message_id:12, user_id:345678, message:'另一位好友'});
  const history = await read();
  assert.deepEqual(history, [{ user_id, message_id:'11', time: event.time, content: [
    {text:'晚安 🐈'}, {image:'https://images.example/cat.jpg'}, {text:'明天見'}] }]);
  assert.deepEqual(await read(), history, '查看不消耗佇列，也不呼叫全帳號已讀');
  assert.equal((await read({user_id:'345678'}))[0].content[0].text, '另一位好友');
  assert.ok(actions.every(a => a === 'get_login_info'));
  await assert.rejects(read({limit: 0}), /limit/);
  await assert.rejects(read({user_id:'987654'}), /user_id/);
  await assert.rejects(call('send_group_msg'), /沒有這個/);
  for (const bad of [{}, {text:'  '}, {text:'hi', user_id:'99999'}, {text:'hi',group_id:'234567'},
    {image_url:'file:///test'}, {image_url:'https://images.example@other.example/a'}, {image_url:'https://127.0.0.1/'},
    {image_url:'https://images.example.evil.test/a'}, {image_url:'http://images.example/a'}, {text: 'a'.repeat(2001)}]) {
    await assert.rejects(sendMessage(bad));
  }
  assert.equal(sent.length, 0);
  const text = '測試 [CQ:image,file=a]', image_url = 'https://images.example/cat.jpg';
  mode = 'reverse';
  const first = sendMessage({ text, image_url });
  for (let i = 0; i < 200 && !sent.length; i++) await delay(5);
  assert.equal(sent.length, 1);
  const second = sendMessage({ text: '第二則' });
  assert.deepEqual((await Promise.all([first, second])).map(r => r.message_id), ['-1','2']);
  assert.deepEqual(sent[0], { user_id: 234567, message: [{type:'text',data:{text}}, {type:'image',data:{file:image_url}}] });
  mode = 'reject';
  await assert.rejects(sendMessage({text:'拒絕'}), /NapCat 未完成/);
  mode = 'drop';
  await assert.rejects(sendMessage({text:'不重送'}), /避免重複/);
  mode = '';
  for (let i = 0; i < 60 && connections < 2; i++) await delay(50);
  assert.equal(connections, 2, '斷線後自動恢復訂閱');
  send({...event, message_id:13, message:'重連後的新消息'});
  assert.equal((await read({limit:1}))[0].content[0].text, '重連後的新消息');
  self = 654321;
  await assert.rejects(sendMessage({text:'不應送出'}), /帳號.*不符/);
  assert.match((await rpc('tools/list')).error.message, /帳號.*不符/);
  assert.equal(sent.length, 4);
  assert.doesNotMatch(log, /test-napcat|test-bridge|晚安|不重送/);
} finally {
  child.kill();
  for (const ws of server.clients) ws.terminate();
  server.close();
}

// 瀏覽器取消等待時，尚未通過帳號核對的傳送不能在背景繼續。
const commands = [];
const client = qqClient(qqConfig(env), (_, open) => {
  queueMicrotask(open);
  return { send: raw => commands.push(JSON.parse(raw).action), close() {} };
}, 100);
try {
  const ctl = new AbortController();
  const request = client.call('send_qqbot_message', {user_id,text:'取消'}, ctl.signal);
  await delay(1);
  ctl.abort();
  await assert.rejects(request, /取消/);
  await assert.rejects(client.verify(), /逾時/);
  assert.deepEqual(commands, ['get_login_info','get_login_info']);
} finally { client.close(); }
console.log('telppa/QQBot：本機 WebSocket、MCP、私訊篩選、圖文、帳號核對、取消及重連通過');
