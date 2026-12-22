// Files on iOS can know about ZIP but not VRM. Inspect a local archive by
// range, extract exactly one self-contained model, never materialize paths.
import { BlobReader, ZipReader, type FileEntry } from '@zip.js/zip.js/lib/zip-core-native.js'

const limit = 300 * 1024 * 1024
const failed = '無法讀取 ZIP，請確認已下載完整檔案，或先解壓再選取 .vrm。'

class ArchiveError extends Error {}

async function choose(reader: ZipReader<Blob>) {
  let selected: FileEntry | undefined
  let count = 0
  for await (const entry of reader.getEntriesGenerator()) {
    if (++count > 512) throw new ArchiveError('ZIP 內檔案過多。請先解壓，再選取一個 .vrm。')
    const path = entry.filename.replaceAll('\\', '/')
    if (entry.directory || !/\.vrm$/i.test(path) || /(^|\/)(__MACOSX\/|\._)/i.test(path)) continue
    if (entry.symlink || /(^|\/)\.\.(\/|$)|^\/|^[a-z]:|[\u0000-\u001f]/i.test(path))
      throw new ArchiveError('請把原始 .vrm 放進 ZIP，不支援捷徑或外部路徑。')
    if (selected) throw new ArchiveError('ZIP 內有多個 VRM。請先解壓，再選取想用的 .vrm。')
    selected = entry
  }
  if (!selected) throw new ArchiveError('ZIP 內沒有 .vrm。請放入一個 VRM 0.x 或 1.0 角色。')
  if (selected.encrypted) throw new ArchiveError('請先在裝置上解開加密的 ZIP，再選取 .vrm。')
  if (![0, 8].includes(selected.compressionMethod))
    throw new ArchiveError('只支援一般 ZIP 壓縮。請先在裝置解壓，再選取 .vrm。')
  if (!Number.isSafeInteger(selected.uncompressedSize) || selected.uncompressedSize < 20)
    throw new ArchiveError('ZIP 中的模型檔案不完整。')
  if (selected.uncompressedSize > limit) throw new ArchiveError('解壓後的 VRM 超過 300 MB。')
  return selected
}

async function verify(file: File) {
  const header = new DataView(await file.slice(0, 20).arrayBuffer())
  const word = (offset: number) => header.getUint32(offset, true)
  const length = word(12)
  if (
    word(0) !== 0x46546c67 ||
    word(4) !== 2 ||
    word(8) !== file.size ||
    word(16) !== 0x4e4f534a ||
    length + 20 > file.size ||
    length > 24 * 1024 ** 2
  )
    throw new ArchiveError('ZIP 中的 .vrm 格式不正確或檔案不完整。')
  const doc = JSON.parse(await file.slice(20, 20 + length).text())
  if (!doc?.extensions?.VRM && !doc?.extensions?.VRMC_vrm)
    throw new ArchiveError('ZIP 中的角色缺少 VRM 設定。普通 GLB 可直接在角色編輯頁匯入。')
}

export async function unpackVRM(archive: File) {
  if (archive.size > limit) throw new ArchiveError('請選取 300 MB 以內的 ZIP。')
  const reader = new ZipReader(new BlobReader(archive), {
    useWebWorkers: false,
    checkLocalFilename: true,
    checkCrc32: true,
  })
  try {
    const model = await choose(reader)
    const parts: Blob[] = []
    let total = 0
    // Check the output as it is produced as well as the declared size.
    await model.getData(
      new WritableStream<Uint8Array<ArrayBuffer>>({
        write(chunk) {
          total += chunk.byteLength
          if (total > model.uncompressedSize || total > limit) throw new ArchiveError(failed)
          parts.push(new Blob([chunk]))
        },
      }),
    )
    if (total !== model.uncompressedSize) throw new ArchiveError(failed)
    const name = model.filename.replaceAll('\\', '/').split('/').pop()!
    const file = new File(parts, name, { type: 'application/octet-stream' })
    await verify(file)
    return file
  } catch (error) {
    throw error instanceof ArchiveError ? error : new ArchiveError(failed)
  } finally {
    await reader.close()
  }
}
