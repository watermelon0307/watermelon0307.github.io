import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, symlink, link, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes } from 'node:crypto'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { files, sharedDirectory } from '../files.ts'
import { homeAssistant } from '../home-assistant.ts'
import { google } from '../google.ts'
import { Gateway, connector } from '../gateway.ts'
import { workspace, openDatabase } from '../store.ts'
import { boundedGet } from '../connector-sdk.ts'
async function run(server, fn) {
  const [host, peer] = InMemoryTransport.createLinkedPair()
  const client = new Client({ name: 'warmth-test', version: '1' })
  try {
    await server.connect(peer)
    await client.connect(host)
    return await fn(client, (name, args) => client.callTool({ name, arguments: args }))
  } finally {
    await client.close()
    await server.close()
  }
}
test('file service advertises only approved text, reads real UTF-8 data, templates, rejects path and link escapes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'warmth-'))
  try {
    const note = '學習紀錄.md'
    await writeFile(join(dir, note), '完成今天課程')
    await writeFile(join(dir, 'info.txt'), 'not shared')
    await link(join(dir, 'info.txt'), join(dir, 'copy.txt'))
    await symlink(join(dir, note), join(dir, 'escape.txt'))
    await writeFile(join(dir, '.hidden.md'), 'hidden')
    await writeFile(join(dir, 'personal.json'), '{"password":"never"}')
    await writeFile(join(dir, 'large.csv'), '1'.repeat(65537))
    await writeFile(join(dir, 'bad.txt'), Buffer.of(255, 0, 255))
    const source = await sharedDirectory(dir)
    for (const name of [
      '../file.txt',
      '.hidden.md',
      '/etc/os-release',
      'copy.txt',
      'escape.txt',
      'info.txt',
      'bad.txt',
      'personal.json',
      'large.csv',
      'a/b.json',
    ]) {
      await assert.rejects(source.read(name))
    }
    await run(files(source), async (client, call) => {
      const list = await client.listTools()
      assert.deepEqual(list.tools.map((t) => t.name).sort(), ['files.read', 'files.search'])
      assert.equal(
        list.tools.every((t) => t.annotations.readOnlyHint && t.outputSchema),
        true,
      )
      const found = await call('files.search', { query: '學習' })
      assert.equal(found.structuredContent.files[0].name, note)
      assert.equal((await call('files.read', { name: note })).structuredContent.text, '完成今天課程')
      const blocked = await call('files.read', { name: 'escape.txt' })
      assert.equal(blocked.isError, true)
      assert.equal(JSON.stringify(blocked).includes(dir), false)
      const resources = await client.listResources()
      const uri = resources.resources.find((x) => x.name === note).uri
      assert.equal(
        (await client.listResourceTemplates()).resourceTemplates[0].uriTemplate,
        'warmth-file://approved/{name}',
      )
      assert.equal((await client.readResource({ uri })).contents[0].text, '完成今天課程')
    })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
test('operator allowlist filters the real file stdio process and rejects stale schemas', async () => {
  const root = await mkdtemp(join(tmpdir(), 'warmth-'))
  process.env.WARMTH_FILES_ROOT = root
  const sql = openDatabase(':memory:'),
    db = workspace(sql, 'user', randomBytes(32))
  const spec = connector.parse({
    id: 'documents',
    name: 'Docs',
    transport: 'stdio',
    command: process.execPath,
    args: [fileURLToPath(new URL('../files.ts', import.meta.url))],
    env: ['WARMTH_FILES_ROOT'],
    grants: { 'files.read': 1 },
  })
  const g = new Gateway(db, [spec])
  try {
    await writeFile(join(root, 'shared.txt'), 'approved')
    await g.connect('documents')
    const [t] = g.tools()
    assert.equal(t.name, 'files.read')
    assert.equal(g.tools().length, 1)
    const cfg = { tool: t.id, signature: t.signature, args: { name: 'shared.txt' } }
    const node = { id: 'n', type: 'mcp', config: cfg }
    const result = await g.invoke(node, cfg, { workflow: { run_id: 'r' } }, {}, AbortSignal.timeout(2000))
    assert.equal(result.text, 'approved')
    assert.throws(() => g.policy(node, {}, { ...cfg, signature: 'stale' }))
    assert.throws(() => g.policy(node, {}, { ...cfg, args: { name: '../file.txt' } }))
    assert.equal(g.state()[0].resources.length, 0)
  } finally {
    await g.close()
    sql.close()
    delete process.env.WARMTH_FILES_ROOT
    await rm(root, { recursive: true, force: true })
  }
})
test('Google adapters restrict origin, scopes, response fields and redirect behavior', async () => {
  const requests = []
  const send = async (u, options) => {
    assert.equal(options.method, 'GET')
    assert.equal(options.headers.Authorization, 'Bearer private-value')
    assert.equal(options.redirect, 'error')
    assert.ok(['www.googleapis.com', 'gmail.googleapis.com'].includes(u.hostname))
    assert.equal(u.href.includes('private-value'), false)
    requests.push(u)
    if (u.pathname.endsWith('/export')) return new Response('document text')
    if (u.pathname.endsWith('/files'))
      return Response.json({
        files: [{ name: '資料', id: 'abc', mimeType: 'text/plain', discard: 'ignored' }],
      })
    if (u.pathname.endsWith('events'))
      return Response.json({ items: [{ id: 'a', status: 'confirmed', attendees: [1] }] })
    if (u.pathname.endsWith('messages')) return Response.json({ messages: [{ id: 'm', threadId: 't' }] })
    return Response.json({
      id: 'm',
      payload: {
        headers: [
          { name: 'From', value: 'sender' },
          { name: 'X-Secret', value: 'excluded' },
        ],
      },
    })
  }
  await run(google(['drive', 'calendar', 'gmail'], 'private-value', false, send), async (client, call) => {
    const files = await call('files.search', { query: "' or trashed = true" })
    assert.ok(requests[0].searchParams.get('q').includes("\\' or trashed"))
    assert.equal(files.structuredContent.files[0].discard, undefined)
    assert.equal((await call('files.read', { id: 'abc' })).structuredContent.text, 'document text')
    const calendar = await call('calendar.list', { from: '2026-09-04T00:00:00Z', days: 3 })
    assert.equal(calendar.structuredContent.items[0].attendees, undefined)
    assert.equal(requests.at(-1).searchParams.get('timeMax'), '2026-09-07T00:00:00.000Z')
    assert.equal((await call('mail.search', { query: 'is:unread' })).structuredContent.messages[0].id, 'm')
    assert.equal((await call('mail.headers', { id: 'm' })).structuredContent.headers.length, 1)
    assert.throws(() => google(['unavailable'], 'private-value'))
    assert.equal(requests.length, 5)
    assert.equal(
      (await client.listTools()).tools.some((t) => /send|delete|modify/.test(t.name)),
      false,
    )
  })
  await run(
    google(['gmail'], 'private-value', false, async () => new Response('sensitive', { status: 401 })),
    async (client, call) => {
      assert.deepEqual((await client.listTools()).tools.map((t) => t.name).sort(), [
        'mail.headers',
        'mail.search',
      ])
      const r = await call('mail.search', { query: 'x' })
      assert.equal(r.isError, true)
      assert.doesNotMatch(JSON.stringify(r), /sensitive|private-value/)
    },
  )
})
test('home assistant is restricted to selected light and sensor status, bounded responses omit private fields', async () => {
  assert.throws(() => homeAssistant('https://home.test', ['lock.door'], 'private'))
  assert.throws(() => homeAssistant('http://home.test', ['light.test'], 'private'))
  let count = 0
  await run(
    homeAssistant('https://home.test', ['sensor.room'], 'private', false, async (u) => {
      count++
      assert.equal(u.href, 'https://home.test/api/states/sensor.room')
      return Response.json({
        entity_id: 'sensor.room',
        last_updated: 'today',
        state: '24',
        attributes: { unit_of_measurement: '°C', secret: 'sensitive' },
      })
    }),
    async (_, call) => {
      const r = await call('device.status', { entity: 'sensor.room' })
      assert.equal(r.structuredContent.unit, '°C')
      assert.doesNotMatch(JSON.stringify(r), /sensitive/)
      const other = await call('device.status', { entity: 'light.kitchen' }).catch(() => ({ isError: true }))
      assert.equal(other.isError, true)
      assert.equal(count, 1)
    },
  )
  const url = new URL('https://service.example')
  for (const data of ['x'.repeat(524289), 'private-value'])
    await assert.rejects(
      boundedGet(url, 'private-value', AbortSignal.timeout(1000), async () => new Response(data)),
    )
})
