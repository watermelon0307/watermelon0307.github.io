import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BlobReader, BlobWriter, ZipWriter } from '@zip.js/zip.js/lib/zip-core-native.js'
import { unpackVRM } from './vrm-zip.ts'
import { selectModel } from '../../oc-studio/pro/model-files.ts'

const model = readFileSync(new URL('../../oc-studio/art/star-taro.vrm', import.meta.url))
const create = async (files, level = 0) => {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false })
  for (const [name, content] of files) {
    await writer.add(name, new BlobReader(new Blob([content])), { level })
  }
  return new File([await writer.close()], '角色.ZIP', { type: 'application/octet-stream' })
}

test('Files can import a single compressed VRM, skipping metadata and unrelated bundled files', async () => {
  const archive = await create(
    [
      ['__MACOSX/角色/._星芋.VRM', 'ignore'],
      ['角色/.DS_Store', 'ignore'],
      ['角色/星芋.VRM', model],
      ['角色/動作.vrma', 'ignore'],
      ['其他.glb', 'ignore'],
    ],
    4,
  )
  const result = await selectModel([archive], undefined, unpackVRM)
  assert.equal(result.name, '星芋')
  assert.equal(result.blob.name, '星芋.VRM')
  assert.ok(model.equals(new Uint8Array(await result.blob.arrayBuffer())))
  const stored = await create([['raw.vrm', model]])
  const file = await unpackVRM(stored)
  assert.equal(file.size, model.length)
  assert.ok(model.equals(new Uint8Array(await file.arrayBuffer())))
})

test('A ZIP cannot silently select the wrong avatar, extract a non-model, or replace an unsupported archive', async () => {
  const stub = new Uint8Array(66)
  await assert.rejects(
    unpackVRM(
      await create([
        ['one.vrm', stub],
        ['dir/two.VRM', stub],
      ]),
    ),
    /多個 VRM/,
  )
  await assert.rejects(unpackVRM(await create([['notes.txt', stub]])), /沒有 .vrm/)
  await assert.rejects(unpackVRM(await create([['bad.vrm', stub]])), /格式不正確/)
  await assert.rejects(unpackVRM(new File(['PKBroken ZIP'], 'bad.zip')), /無法讀取 ZIP/)
  await assert.rejects(unpackVRM({ size: 301 * 1024 * 1024 }), /300 MB/)
  const empty = Buffer.from('{"asset":{"version":"2.0"}} ')
  const header = Buffer.alloc(20)
  ;[0x46546c67, 2, empty.length + 20, empty.length, 0x4e4f534a].forEach((n, i) =>
    header.writeUInt32LE(n, i * 4),
  )
  await assert.rejects(
    unpackVRM(await create([['ordinary.vrm', Buffer.concat([header, empty])]])),
    /缺少 VRM/,
  )
})
