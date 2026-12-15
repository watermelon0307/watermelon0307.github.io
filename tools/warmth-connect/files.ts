import { ResourceTemplate } from '@modelcontextprotocol/server'
import { constants } from 'node:fs'
import { open, lstat, opendir, realpath } from 'node:fs/promises'
import { isAbsolute, join, parse, resolve } from 'node:path'
import { homedir } from 'node:os'
import { z } from 'zod'
import { ReadConnector, required, serve } from './connector-sdk.ts'
import { safeData, check } from '../../os/flow/graph.mjs'

// Only a dedicated, explicitly shared flat directory, no traversal, hidden files,
// hard/symbolic links, device files, executables or user-selected absolute paths.
const allowed = z
  .string()
  .min(1)
  .max(144)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} _.-]*\.(?:txt|md|csv|json)$/iu)
  .refine((s) => !/(?:\.{2}|credential|private[-_ ]?key|password|token|secret|config|^auth\b)/i.test(s))
const file = z.object({ name: allowed, bytes: z.number().int(), modified: z.string() })
const maximum = 65536
export async function sharedDirectory(root: string) {
  check(isAbsolute(root), '需要絕對路徑')
  const dir = await realpath(root)
  check(dir === resolve(root) && dir !== parse(dir).root && dir !== homedir(), '請指定獨立的分享目錄')
  const rootInfo = await lstat(dir)
  check(rootInfo.isDirectory(), '分享目錄無效')
  async function verifyRoot() {
    const info = await lstat(dir)
    check(
      info.isDirectory() &&
        info.dev === rootInfo.dev &&
        info.ino === rootInfo.ino &&
        (await realpath(dir)) === dir,
      '分享目錄已變更',
    )
  }
  async function inspect(name: string) {
    const path = join(dir, allowed.parse(name))
    const info = await lstat(path)
    check(
      info.isFile() && info.nlink === 1 && info.size <= maximum && (await realpath(path)) === path,
      '無法讀取指定文件',
    )
    return { path, info }
  }
  async function list(query: string, limit: number, signal?: AbortSignal) {
    await verifyRoot()
    let seen = 0
    const matches = []
    const directory = await opendir(dir)
    for await (const entry of directory) {
      signal?.throwIfAborted()
      if (++seen > 5000) break
      if (
        !entry.isFile() ||
        !allowed.safeParse(entry.name).success ||
        !entry.name.toLowerCase().includes(query.toLowerCase())
      )
        continue
      try {
        const { info } = await inspect(entry.name)
        matches.push({ name: entry.name, bytes: info.size, modified: info.mtime.toISOString() })
      } catch {
        continue
      }
      if (matches.length === limit) break
    }
    return matches
  }
  async function read(name: string, signal?: AbortSignal) {
    await verifyRoot()
    const { path, info } = await inspect(name)
    const fd = await open(
      path,
      constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0),
    )
    try {
      const stat = await fd.stat()
      check(
        stat.isFile() &&
          stat.nlink === 1 &&
          stat.dev === info.dev &&
          stat.ino === info.ino &&
          stat.size <= maximum,
        '文件已更換',
      )
      await verifyRoot()
      const bytes = Buffer.alloc(maximum + 1)
      let offset = 0
      while (offset < bytes.length) {
        signal?.throwIfAborted()
        const result = await fd.read(bytes, offset, bytes.length - offset, offset)
        if (!result.bytesRead) break
        offset += result.bytesRead
      }
      check(offset <= maximum, '文件過大')
      const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset))
      check(
        !/\0|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:api[-_]?key|password|client[-_]?secret|access[-_]?token)\W+[:=]/i.test(
          text,
        ),
        '不可分享二進位或含憑證的資料',
      )
      if (name.toLowerCase().endsWith('.json')) safeData(JSON.parse(text))
      return { name, text: safeData(text) }
    } finally {
      await fd.close()
    }
  }
  return { list, read }
}

export function files(source: Awaited<ReturnType<typeof sharedDirectory>>, legacy = false) {
  const connector = new ReadConnector('warmth-files', '1.0.0', legacy)
  connector
    .add({
      name: 'files.search',
      description: 'Search approved text file names in the shared folder.',
      input: z.strictObject({
        query: z.string().max(144),
        limit: z.number().int().min(1).max(50).optional(),
      }),
      output: z.object({ files: z.array(file) }),
      read: async ({ query, limit }, signal) => ({ files: await source.list(query, limit || 20, signal) }),
    })
    .add({
      name: 'files.read',
      description: 'Read one approved UTF-8 text file by name.',
      input: z.strictObject({ name: allowed }),
      output: z.object({ name: allowed, text: z.string() }),
      read: ({ name }, signal) => source.read(name, signal),
    })
  const template = new ResourceTemplate('warmth-file://approved/{name}', {
    list: async () => ({
      resources: (await source.list('', 50)).map((f) => ({
        uri: 'warmth-file://approved/' + encodeURIComponent(f.name),
        name: f.name,
        mimeType: 'text/plain',
      })),
    }),
  })
  connector.server.registerResource('shared-text', template, { mimeType: 'text/plain' }, async (uri) => {
    try {
      const { text } = await source.read(decodeURIComponent(uri.pathname.slice(1)))
      return { contents: [{ uri: uri.href, mimeType: 'text/plain', text }] }
    } catch {
      throw Error('指定的分享文件無法讀取')
    }
  })
  return connector.server
}
if (import.meta.main) {
  const source = await sharedDirectory(required('WARMTH_FILES_ROOT'))
  await serve((legacy) => files(source, legacy))
}
