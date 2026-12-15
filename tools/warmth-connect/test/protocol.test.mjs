import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { createMcpHandler } from '@modelcontextprotocol/server'
import { legacyRequest, disconnectAll } from '../../../os/flow/legacy-sse.mjs'
import { native } from '../native.ts'
import { Gateway, connector } from '../gateway.ts'
import { openDatabase, workspace } from '../store.ts'
const data = { worldbook: [{ title: '晴天', text: '春日日記', source: '分享' }] }
const handler = createMcpHandler(() => native(data))
function browser(fetch) {
  const win = { fetch, URL, AbortController, setTimeout, clearTimeout, TextDecoder, btoa }
  win.window = win
  vm.runInNewContext(readFileSync(new URL('../../../os/mcp.js', import.meta.url), 'utf8'), win)
  return win.WMCP
}
test('existing WMCP browser client speaks modern to official HTTP server', async () => {
  const logs = []
  const m = browser(async (url, init) => {
    const msg = JSON.parse(init.body)
    logs.push(msg.method)
    assert.equal(init.headers['Mcp-Method'], msg.method)
    assert.equal(msg.params._meta['io.modelcontextprotocol/protocolVersion'], '2026-07-28')
    assert.equal(init.headers['Mcp-Session-Id'], undefined)
    return handler.fetch(new Request(url, init))
  })
  const s = { protocol: 'auto', url: 'https://warmth.example/mcp', via: 'direct' }
  assert.equal((await m.connect(s)).proto, '2026-07-28')
  assert.equal((await m.list(s)).length, 2)
  const r = await m.callVia(s, 'worldbook.retrieve', { query: '春日' })
  assert.equal(r.structured.items[0].title, '晴天')
  const assets = await m.pages(s, 'resources/list', 'resources')
  assert.equal((await m.rpc(s, 'resources/read', { uri: assets[0].uri })).contents[0].text, '春日日記')
  assert.deepEqual(logs, ['server/discover', 'tools/list', 'tools/call', 'resources/list', 'resources/read'])
})
test('400 negotiation fallback only, no auth or network downgrade', async () => {
  for (const status of [400, 401, 403, 503]) {
    const requests = []
    const m = browser(async (url, init) => {
      const msg = JSON.parse(init.body)
      requests.push(msg.method)
      if (msg.method === 'server/discover') return Response.json({ error: { code: -32601 } }, { status })
      return handler.fetch(new Request(url, init))
    })
    const s = { protocol: 'auto', url: 'https://warmth.example/mcp', via: 'direct' }
    if (status === 400) {
      assert.equal((await m.connect(s)).proto, '2025-11-25')
      assert.equal((await m.list(s)).length, 2)
    } else {
      await assert.rejects(m.connect(s))
      assert.deepEqual(requests, ['server/discover'])
    }
  }
})
test('SDK Streamable HTTP server via loopback', async () => {
  const server = createServer(async (req, res) => {
    let text = ''
    for await (const buf of req) text += buf
    const reply = await handler.fetch(
      new Request('http://' + req.headers.host + '/mcp', {
        method: req.method,
        headers: req.headers,
        body: text || undefined,
      }),
    )
    res.writeHead(reply.status, Object.fromEntries(reply.headers))
    res.flushHeaders()
    const reader = reply.body?.getReader()
    res.on('close', () => reader?.cancel().catch(() => {}))
    if (reader)
      while (!res.destroyed) {
        const { done, value } = await reader.read()
        if (done) break
        res.write(value)
      }
    res.end()
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const db = openDatabase(':memory:'),
    s = connector.parse({
      id: 'http',
      name: 'MCP',
      transport: 'http',
      url: 'http://127.0.0.1:' + server.address().port + '/mcp',
      readResources: true,
      readPrompts: true,
      grants: { 'worldbook.retrieve': 1 },
    })
  const gw = new Gateway(workspace(db, 'test', randomBytes(32)), [s])
  try {
    await gw.sync(s)
    assert.equal(gw.state()[0].protocol, '2026-07-28')
    assert.equal(gw.state()[0].resources.length, 1)
    assert.equal(gw.tools().length, 1)
    const client = gw.clients.get('http')
    assert.equal((await client.readResource({ uri: 'warmth://worldbook/0' })).contents[0].text, '春日日記')
    assert.match(
      (await client.getPrompt({ name: 'warmth.summary', arguments: { excerpt: 'Hello' } })).messages[0]
        .content.text,
      /Hello/,
    )
  } finally {
    disconnectAll()
    await gw.close()
    server.closeAllConnections()
    server.close()
    db.close()
  }
})
test('legacy SSE endpoint and JSON-RPC channel over loopback', async () => {
  let stream
  const server = createServer(async (req, res) => {
    if (req.method === 'GET') {
      stream = res
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' })
      res.write('event: endpoint\ndata: /rpc\n\n')
      return
    }
    let text = ''
    for await (const buf of req) text += buf
    const msg = JSON.parse(text)
    res.writeHead(202)
    res.end()
    if (!msg.id && msg.id !== 0) return
    const result =
      msg.method === 'initialize'
        ? {
            protocolVersion: '2025-11-25',
            capabilities: { tools: {} },
            serverInfo: { name: 'local-sse', version: '1.0.0' },
          }
        : msg.method === 'tools/list'
          ? { tools: [{ name: 'clock', inputSchema: { type: 'object' } }] }
          : { content: [{ type: 'text', text: new Date().toISOString() }] }
    stream.write('event: message\ndata: ' + JSON.stringify({ jsonrpc: '2.0', result, id: msg.id }) + '\n\n')
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const db = openDatabase(':memory:'),
    s = connector.parse({
      id: 'sse',
      timeout: 3,
      name: 'old',
      transport: 'sse',
      url: 'http://127.0.0.1:' + server.address().port + '/stream',
      grants: { clock: 0 },
    })
  const gw = new Gateway(workspace(db, 'test', randomBytes(32)), [s])
  try {
    await gw.sync(s)
    const r = await gw.clients.get('sse').callTool({ name: 'clock', arguments: {} }, { timeout: 2000 })
    assert.ok(Math.abs(Date.now() - Date.parse(r.content[0].text)) < 2000)
    await gw.close()
    const direct = { ...s, via: 'direct' }
    const init = await legacyRequest(direct, 'initialize', {})
    assert.equal(init.protocolVersion, '2025-11-25')
    assert.equal((await legacyRequest(direct, 'tools/list', {})).tools[0].name, 'clock')
    const response = await legacyRequest(direct, 'tools/call', { name: 'clock', arguments: {} })
    assert.ok(Math.abs(Date.now() - Date.parse(response.content[0].text)) < 2000)
    disconnectAll()
  } finally {
    disconnectAll()
    await gw.close()
    server.closeAllConnections()
    server.close()
    db.close()
  }
})
test('modern property mirroring, invalid header exclusion, SSE chunks and early close', async () => {
  const definitions = [
    {
      name: 'lookup',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'object',
            properties: {
              city: { type: 'string', 'x-mcp-header': 'City' },
              flag: { type: 'boolean', 'x-mcp-header': 'Flag' },
            },
          },
        },
      },
    },
    {
      name: 'invalid',
      inputSchema: { type: 'object', properties: { bad: { type: 'string', 'x-mcp-header': 'bad\nkey' } } },
    },
    {
      name: 'collision',
      inputSchema: {
        type: 'object',
        properties: {
          a: { type: 'integer', 'x-mcp-header': 'Flag' },
          b: { type: 'integer', 'x-mcp-header': 'flag' },
        },
      },
    },
    { name: 'wrong', inputSchema: { type: 'object', items: { type: 'boolean', 'x-mcp-header': 'wrong' } } },
  ]
  let closed = false,
    headers
  const m = browser(async (url, init) => {
    const msg = JSON.parse(init.body)
    if (msg.method === 'tools/list')
      return Response.json({ jsonrpc: '2.0', id: msg.id, result: { tools: definitions } })
    headers = init.headers
    const encoded = new TextEncoder().encode(
      'data: {"jsonrpc":"2.0","id":99,"result":{}}\n\ndata: {"jsonrpc":"2.0",\ndata: "id":' +
        msg.id +
        ',"result":{"content":[{"type":"text","text":"晴天"}]}}\n\n',
    )
    return new Response(
      new ReadableStream({
        start(ctrl) {
          ctrl.enqueue(encoded.slice(0, -10))
          ctrl.enqueue(encoded.slice(-10))
        },
        cancel() {
          closed = true
        },
      }),
      { headers: { 'content-type': 'text/event-stream' } },
    )
  })
  const s = { via: 'direct', url: 'https://example.org/mcp', info: { proto: '2026-07-28', caps: ['tools'] } }
  assert.equal((await m.list(s)).length, 1)
  assert.equal(s.info.excludedTools, 3)
  const result = await m.callVia(s, 'lookup', { query: { city: '台北', flag: false } })
  assert.equal(result.text, '晴天')
  assert.equal(headers['Mcp-Param-Flag'], 'false')
  assert.equal(headers['Mcp-Param-City'], '=?base64?' + Buffer.from('台北').toString('base64') + '?=')
  assert.equal(closed, true)
})
