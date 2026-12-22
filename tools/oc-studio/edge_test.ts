// The app never imports this file. HTTP fixtures cannot contact a provider.
// Optional DB coverage needs a disposable, empty loopback PostgreSQL database
// with anon and authenticated roles. No production connection string is accepted.
import assert from 'node:assert/strict'
import {
  chunkSize,
  configuration,
  describePng,
  Job,
  Tripo,
} from '../../supabase/functions/oc-studio/tripo.ts'
import { Studio } from '../../supabase/functions/oc-studio/service.ts'
import {
  inspectGLB,
  Ledger,
  PrivateFiles,
  saveModel,
} from '../../supabase/functions/oc-studio/persistence.ts'

const model = await Deno.readFile(
  new URL('../../assets/models/space/chocolate/camera.glb', import.meta.url),
)
const image = new Blob([
  Uint8Array.from(
    atob(
      'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAAJ0lEQVR4nO3BAQ0AAADCoPdPbQ8HFAAAAAAAAAAAAAAAAAAAAADwZ0BAAAHcX8WZAAAAAElFTkSuQmCC',
    ),
    (c) => c.charCodeAt(0),
  ),
], { type: 'image/png' })
const origin = 'https://watermelon0307.github.io'
const base = 'https://project.invalid/functions/v1/oc-studio'
const access = crypto.randomUUID()
const key = crypto.randomUUID()
const cfg = { name: '夜羽', provider: 'tripo', options: [], tier: 'HD', format: 'GLB', confirmed: true }
function job(): Job {
  const { config, plan } = configuration(cfg, 1)
  return {
    id: crypto.randomUUID(),
    rev: 0,
    config,
    plan,
    stage: 'model',
    images: [],
    created: Date.now() / 1000,
    started: Date.now(),
    next: 0,
    state: 'queued',
    history: [],
    remote: null,
    files: [],
    error: '',
    progress: null,
    failures: 0,
  }
}
const wrapped = (data: object) => Response.json({ code: 0, data })
function upstream() {
  const auth = 'Bearer ' + key
  const calls: { url: string; body: Record<string, unknown> }[] = []
  let count = 0
  const fx: typeof fetch = async (input, init) => {
    const url = String(input)
    if (url === 'https://cdn.tripo3d.ai/fixture.glb') {
      assert(!new Headers(init?.headers).has('Authorization'))
      return new Response(model.slice())
    }
    assert(url.startsWith('https://openapi.tripo3d.ai/v3/'))
    assert.equal(new Headers(init?.headers).get('Authorization'), auth)
    if (url.endsWith('/account/balance')) return wrapped({ balance: 12.5 })
    if (url.endsWith('/files')) {
      const f = (init?.body as FormData).get('file') as Blob
      assert.equal(f.type, 'image/png')
      return wrapped({ file_token: 'upload_' + (++count) })
    }
    if (url.includes('/tasks/')) {
      const task_id = url.split('/').at(-1)
      return wrapped({
        task_id,
        status: 'success',
        progress: 100,
        credits_consumed: 3.75,
        output: { model_url: 'https://cdn.tripo3d.ai/fixture.glb' },
      })
    }
    calls.push({ url, body: JSON.parse(String(init?.body)) })
    return wrapped({ task_id: 'task_' + calls.length })
  }
  return { provider: new Tripo(key, fx), calls }
}
function storage() {
  const objects = new Map<string, Blob>()
  const fx: typeof fetch = async (input, init) => {
    assert.equal(new Headers(init?.headers).get('apikey'), 'private-storage-test')
    const path = new URL(String(input)).pathname.replace('/authenticated/', '/')
    if (path.includes('/bucket/')) return Response.json({ id: 'warmth-oc-studio', public: false })
    const name = path.split('/warmth-oc-studio/')[1]
    if (init?.method === 'POST') {
      objects.set(name, init.body as Blob)
      return Response.json({})
    }
    if (init?.method === 'DELETE') {
      for (const k of JSON.parse(String(init.body)).prefixes) objects.delete(k)
      return Response.json([])
    }
    return objects.has(name) ? new Response(objects.get(name)) : new Response(null, { status: 404 })
  }
  return { files: new PrivateFiles('https://project.invalid', 'private-storage-test', fx), objects }
}
Deno.test('Tripo v3 image, directional and multi-step contracts and canonical costs', async () => {
  const { provider } = upstream()
  const j = job()
  j.images = [await describePng(image, 0)]
  let op = await provider.prepare(j, () => Promise.resolve(image))
  assert.equal(op.path, '/generation/image-to-model')
  assert.deepEqual(op.payload, {
    input: 'upload_1',
    model: 'v3.1-20260211',
    texture: true,
    pbr: true,
    face_limit: 60000,
  })
  j.images.push(await describePng(image, 1), await describePng(image, 2))
  op = await provider.prepare(j, () => Promise.resolve(image))
  assert.deepEqual(op.payload.inputs, [{ front: 'upload_2' }, { left: 'upload_3' }, { back: 'upload_4' }])
  j.images.push(await describePng(image, 3))
  op = await provider.prepare(j, () => Promise.resolve(image))
  assert.deepEqual(op.payload.inputs, [
    { front: 'upload_5' },
    { left: 'upload_6' },
    { back: 'upload_7' },
    { right: 'upload_8' },
  ])
  const pro = configuration({ ...cfg, tier: 'PRO', estimate: 0, options: ['views', 'rig', 'rig'] }, 1)
  assert.deepEqual(pro.plan, ['views', 'model', 'retopo', 'rig'])
  assert.equal(pro.config.estimate, 27600)
  j.config = pro.config
  j.history = [{ stage: 'views', id: 'views', state: 'done', credits: 5 }]
  op = await provider.prepare(j, () => Promise.resolve(image))
  assert.deepEqual(op.payload.inputs, [{ task_id: 'views' }])
  j.history.push({ stage: 'model', id: 'mesh', state: 'done', credits: 10 })
  j.stage = 'retopo'
  op = await provider.prepare(j, () => Promise.resolve(image))
  assert.equal(op.payload.face_limit, 20000)
  j.history.push({ stage: 'retopo', id: 'new-mesh', state: 'done', credits: 30 })
  j.stage = 'rig'
  op = await provider.prepare(j, () => Promise.resolve(image))
  assert.equal(op.payload.input, 'https://cdn.tripo3d.ai/fixture.glb')
  assert.equal(op.payload.model, 'v3.0-20260909')
  j.config = configuration({ ...cfg, options: ['parts'] }, 1).config
  j.history = []
  j.stage = 'model'
  op = await provider.prepare(j, () => Promise.resolve(image))
  assert.equal(op.payload.texture, false)
  assert.equal(op.payload.pbr, false)
  assert.equal(op.payload.generate_parts, true)
  for (
    const invalid of [{ provider: 'mesh' }, { tier: 'MASTER' }, { tier: 'PRO', options: ['parts'] }, {
      options: ['texture8k'],
    }, { format: 'FBX' }]
  ) {
    assert.throws(() => configuration({ ...cfg, ...invalid }, 1))
  }
  assert.throws(() => configuration({ ...cfg, options: ['views'] }, 3))
})
Deno.test('Private chunked models validate binary structure before becoming downloadable', async () => {
  const { files } = storage(), j = job()
  assert.throws(() => inspectGLB(new Uint8Array(42), 42, j.config))
  assert.throws(() => inspectGLB(model, model.length, { ...j.config, options: ['rig'] }))
  assert(!!inspectGLB(model, model.length, j.config).vertices)
  const padded = new Uint8Array(chunkSize + 128)
  padded.set(model)
  const header = new DataView(padded.buffer)
  header.setUint32(8, padded.length, true)
  const n = header.getUint32(12, true)
  header.setUint32(20 + n, padded.length - 28 - n, true)
  await saveModel(j, new Response(padded), files)
  assert.deepEqual(j.files, ['model.glb'])
  assert.deepEqual(new Uint8Array(await new Response(files.stream(j)).arrayBuffer()), padded)
  await assert.rejects(() =>
    upstream().provider.modelResponse({ output: { model_url: 'http://untrusted.invalid/download' } })
  )
})
Deno.test('Public status, private routes, CORS and missing credentials', async () => {
  const { files } = storage()
  const ledger = { check: async () => {}, ready: async () => {} } as unknown as Ledger
  const studio = new Studio({
    ledger,
    files,
    provider: new Tripo(''),
    origin,
    access: '',
    waitUntil: () => {},
  })
  const res = await studio.handle(new Request(base + '/status', { headers: { origin } }))
  assert.equal(res.headers.get('access-control-allow-origin'), origin)
  assert.equal(res.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await res.json(), {
    backend: 'tripo-v3',
    providers: { tripo: false, meshy: false, hunyuan: false },
    access: false,
    connection: 'missing',
    cloud: true,
  })
  assert.equal((await studio.handle(new Request(base + '/jobs'))).status, 401)
  assert.equal(
    (await studio.handle(
      new Request(base + '/verify', { headers: { origin: 'https://elsewhere.invalid' } }),
    )).status,
    403,
  )
  assert.equal(
    (await studio.handle(new Request(base + '/jobs', { method: 'OPTIONS', headers: { origin } }))).status,
    204,
  )
  const { provider } = upstream()
  const online = new Studio({ ledger, files, provider, origin, access, waitUntil: () => {} })
  const status = await (await online.handle(new Request(base + '/status'))).json()
  assert(!('balance' in status))
  assert.equal(status.connection, 'verified')
  assert(!JSON.stringify(status).includes(key))
  assert(!JSON.stringify(status).includes(access))
})
Deno.test('Unknown paid submission cannot auto-repeat', async () => {
  const { files } = storage()
  const j = job()
  j.images = [await describePng(image, 0)]
  await files.put(j.id, j.images[0].original, image)
  let billable = 0
  const provider = new Tripo(key, async (u) => {
    if (String(u).endsWith('/files')) return wrapped({ file_token: 'token' })
    billable++
    throw Error('lost acknowledgement')
  })
  const ledger = { save: async () => {} } as unknown as Ledger
  const studio = new Studio({ ledger, files, provider, origin, access, waitUntil: () => {} })
  await studio.step(j)
  assert.equal(j.state, 'failed')
  assert.match(j.error, /核對/)
  j.state = 'submitting'
  await studio.step(j)
  assert.equal(j.state, 'failed')
  assert.equal(billable, 1)
})
const dburl = Deno.env.get('TEST_DATABASE_URL')
Deno.test({
  name: 'Loopback PostgreSQL queue and full HTTP lifecycle',
  ignore: !dburl,
  fn: async () => {
    assert.equal(new URL(dburl!).hostname, '127.0.0.1')
    const ledger = new Ledger(dburl!)
    const { provider, calls } = upstream()
    const { files, objects } = storage()
    const promises: Promise<void>[] = []
    const service = new Studio({
      ledger,
      files,
      provider,
      origin,
      access,
      waitUntil: (p) => promises.push(p),
    })
    const request = async (method: string, route: string, data?: object) => {
      const headers = new Headers({ origin, authorization: 'Bearer ' + access })
      if (!data) return service.handle(new Request(base + route, { method, headers }))
      const form = new FormData()
      form.append('config', JSON.stringify(data))
      form.append('images', image, 'input.png')
      const req = new Request(base + route, { method, headers, body: form })
      req.headers.set('content-length', String((await req.clone().arrayBuffer()).byteLength))
      return service.handle(req)
    }
    const requestId = crypto.randomUUID(), path = '/jobs/' + requestId
    try {
      assert.deepEqual(await (await request('GET', '/verify')).json(), { verified: true, balance: 12.5 })
      assert.equal((await request('POST', '/jobs', { ...cfg, requestId, confirmed: false })).status, 422)
      const created = await Promise.all([
        request('POST', '/jobs', { ...cfg, requestId }),
        request('POST', '/jobs', { ...cfg, requestId }),
      ])
      for (const res of created) assert.equal(res.status, 202, await res.text())
      await Promise.all(promises)
      assert.equal(calls.length, 1)
      const list = await (await request('GET', '/jobs')).json()
      const task = list.find((j: Job) => j.id === requestId)
      assert.equal(task.state, 'done', JSON.stringify(task))
      assert.equal(task.history[0].credits, 3.75)
      assert.deepEqual(
        new Uint8Array(await (await request('GET', path + '/files/model.glb')).arrayBuffer()),
        model,
      )
      assert.equal((await request('GET', path + '/files/source-0.png')).status, 200)
      assert.equal((await request('POST', path + '/retry')).status, 409)
      assert.equal((await request('DELETE', path)).status, 200)
      assert.equal(objects.size, 0)
      assert.equal((await request('GET', path + '/files/model.glb')).status, 404)
      const j = job()
      await ledger.reserve(j)
      await ledger.save(j)
      const [a, b] = await Promise.all([ledger.get(j.id), ledger.get(j.id)])
      const won = await Promise.all([ledger.claim(a), ledger.claim(b)])
      assert.deepEqual(won.sort(), [false, true])
      const path2 = '/jobs/' + j.id
      assert.equal((await request('POST', path2 + '/cancel')).status, 200)
      assert.equal((await ledger.get(j.id)).state, 'cancelled')
      assert.equal((await request('DELETE', path2)).status, 200)
    } finally {
      await Promise.all(promises)
      await ledger.sql.end({ timeout: 3 })
    }
  },
})
