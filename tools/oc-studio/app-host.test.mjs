// Use memory only. Native pickers and sharing sheets must be checked on device.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { deviceName, nativeDownload, writeForShare } from '../../oc-studio/app-host.js'

const original = readFileSync(new URL('../../oc-studio/art/star-taro.vrm', import.meta.url))
const file = new Blob([original])
const target = 'tests/星芋.vrm'
const read = async (chunk) =>
  'data:application/octet-stream;base64,' + Buffer.from(await chunk.arrayBuffer()).toString('base64')

test('Private cache paths keep an ordinary extension, reject directories and stay within a filename', () => {
  assert.equal(deviceName('../folder/我的角色.vrm'), '我的角色.vrm')
  assert.equal(deviceName('C:\\ignored\\...a?\u202Eb.vrma'), 'a__b.vrma')
  assert.equal(deviceName('..'), 'OC-Studio')
  assert.equal(deviceName('.vrm'), 'OC-Studio.vrm')
  const name = deviceName('🎨'.repeat(400) + '.glb')
  assert.ok(Buffer.byteLength(name) < 255 && name.endsWith('.glb'))
})

test('The native file picker receives the original bytes in bounded cache writes', async () => {
  const blocks = []
  const check = (part) => {
    assert.equal(part.path, target)
    assert.equal(part.directory, 'CACHE')
    assert.ok(part.data.length <= 512 * 1024)
    blocks.push(Buffer.from(part.data, 'base64'))
  }
  const fs = {
    async writeFile(first) {
      assert.equal(blocks.length, 0)
      assert.equal(first.recursive, true)
      check(first)
      return { uri: 'file:///cache/' + target }
    },
    async appendFile(part) {
      assert.ok(blocks.length > 0)
      check(part)
    },
  }
  const result = await writeForShare(fs, target, file, read, () => true)
  assert.equal(result, 'file:///cache/' + target)
  assert.ok(blocks.length > 10)
  assert.deepEqual(Buffer.concat(blocks), original)
})

test('A change of owner, hidden panel or nonlocal return URI interrupts preparation', async () => {
  let count = 0
  const fs = {
    async writeFile() {
      count++
      return { uri: 'file:///tmp/test.vrm' }
    },
    async appendFile() {
      count++
    },
  }
  await assert.rejects(
    writeForShare(fs, target, file, read, () => false),
    /cancelled/,
  )
  assert.equal(count, 0)
  await assert.rejects(
    writeForShare(fs, target, file, read, () => count < 2),
    /cancelled/,
  )
  assert.equal(count, 2)
  await assert.rejects(
    writeForShare({ writeFile: () => ({ uri: 'https://example.invalid' }) }, target, file, read, () => true),
    /local/,
  )
  await assert.rejects(
    writeForShare(fs, target, new Blob(), read, () => true),
    /empty/,
  )
})

test('A browser tab never uses the native sheet, cancellation releases the private cache', async () => {
  const messages = [],
    calls = []
  const clear = Promise.withResolvers()
  const fs = {
    async writeFile(request) {
      calls.push(request)
      return { uri: 'file:///cache/' + request.path }
    },
    async rmdir(request) {
      clear.resolve(request)
    },
  }
  const share = {
    async share(request) {
      calls.push(request)
      throw Error('Share canceled')
    },
  }
  const savedWindow = globalThis.window
  try {
    globalThis.window = {
      frameElement: null,
      top: { Capacitor: { isNativePlatform: () => true, Plugins: { Filesystem: fs, Share: share } } },
    }
    const small = file.slice(0, 100)
    const run = () => nativeDownload(small, '../角色.vrma', (text) => messages.push(text), read)
    assert.equal(run(), false)
    assert.equal(calls.length, 0)
    globalThis.window.frameElement = { ocStudioHost: { active: () => true, releaseAfterShare() {} } }
    assert.equal(run(), true)
    assert.equal(run(), true)
    const removed = await clear.promise
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(calls.length, 2)
    assert.deepEqual(calls[1].files, ['file:///cache/' + calls[0].path])
    assert.ok(calls[0].path.endsWith('/角色.vrma'))
    assert.deepEqual(removed, { path: calls[0].path.split('/')[0], directory: 'CACHE', recursive: true })
    assert.ok(messages.at(-1).includes('取消'))
  } finally {
    if (savedWindow === undefined) delete globalThis.window
    else globalThis.window = savedWindow
  }
})
