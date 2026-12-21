// Work entirely on explicitly selected files. A glTF bundle is packed once,
// before rendering, so reopening a version never needs file handles or a CDN.
export const maxBytes = 300 * 1024 ** 2
const maxIndex = 24 * 1024 ** 2
type Resource = { uri?: string; byteLength: number }
type View = {
  buffer: number
  byteOffset?: number
  byteLength: number
  extensions?: { EXT_meshopt_compression?: View }
}
type ImageItem = { uri?: string; mimeType?: string; bufferView?: number }
type Model = { asset?: { version: string }; buffers: Resource[]; bufferViews?: View[]; images?: ImageItem[] }

export function localName(uri: string): string {
  let path: string
  try {
    path = decodeURIComponent(uri.replaceAll('\\', '/')).normalize('NFC')
  } catch {
    throw Error('資源名稱編碼損壞')
  }
  if (!path || /^(?:\/|[a-z][\w.+-]*:)|(?:^|\/)\.\.(?:\/|$)|[?#\u0000-\u001f\\]/i.test(path))
    throw Error('僅支援同一組本機資源，請改用已嵌入貼圖的模型')
  return path.split('/').at(-1) || ''
}
export function sidecar(files: File[], uri: string) {
  const name = localName(uri)
  const list = files.filter((f) => f.name.normalize('NFC') === name)
  if (list.length !== 1)
    throw Error(
      list.length
        ? '有重複的資源名稱，請將模型打包為 GLB'
        : '缺少「' + name.slice(0, 85) + '」。請同時選取 .gltf、.bin 與貼圖檔',
    )
  return list[0]
}
async function resource(uri: string, files: File[]) {
  if (!/^data:/i.test(uri)) return sidecar(files, uri)
  if (
    !/^data:(?:application\/(?:octet-stream|gltf-buffer)|image\/(?:jpeg|png|webp|avif|ktx2))?;base64,/i.test(
      uri,
    )
  )
    throw Error('不支援這個嵌入資源格式')
  // Decode inline bytes locally, without emitting any fetch request.
  const offset = uri.indexOf(',') + 1
  const slices: Uint8Array<ArrayBuffer>[] = []
  for (let pos = offset; pos < uri.length; pos += 65536) {
    const decoded = atob(uri.slice(pos, pos + 65536))
    const bytes = new Uint8Array(decoded.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i)
    slices.push(bytes)
  }
  return new Blob(slices, { type: uri.slice(5, uri.indexOf(';')) })
}
const align = (size: number) => Math.ceil(size / 4) * 4
function words(...values: number[]) {
  const bytes = new ArrayBuffer(values.length * 4)
  const view = new DataView(bytes)
  values.forEach((n, i) => view.setUint32(i * 4, n, true))
  return bytes
}
async function packGltf(file: File, files: File[]) {
  let json: Model
  try {
    json = JSON.parse(await file.text())
  } catch {
    throw Error('glTF JSON 不完整，請確認已下載整個檔案')
  }
  if (json?.asset?.version !== '2.0' || !Array.isArray(json.buffers) || json.buffers.length === 0)
    throw Error('需要 glTF 2.0 模型')
  const blocks: BlobPart[] = []
  const offsets: number[] = []
  let length = 0
  function append(blob: Blob) {
    if (!blob.size || length + blob.size > maxBytes) throw Error('組合後的資源大小超過限制，或含有空檔案')
    const start = length
    blocks.push(blob, new Uint8Array(align(blob.size) - blob.size))
    length += align(blob.size)
    return start
  }
  for (const buffer of json.buffers) {
    if (!buffer.uri) throw Error('缺少 glTF 網格資料')
    const data = await resource(buffer.uri, files)
    if (!Number.isSafeInteger(buffer.byteLength) || data.size < buffer.byteLength)
      throw Error('網格資料不完整')
    offsets.push(append(data.slice(0, buffer.byteLength)))
  }
  function relocate(view: View) {
    const index = view.buffer,
      n = view.byteOffset ?? 0
    if (
      !Number.isSafeInteger(index) ||
      offsets[index] == null ||
      !Number.isSafeInteger(n) ||
      n < 0 ||
      !Number.isSafeInteger(view.byteLength) ||
      view.byteLength < 0 ||
      n + view.byteLength > json.buffers[index].byteLength
    )
      throw Error('glTF 網格範圍不正確')
    view.byteOffset = offsets[index] + n
    view.buffer = 0
  }
  const views = (json.bufferViews ??= [])
  for (const view of views) {
    relocate(view)
    const extra = view.extensions?.EXT_meshopt_compression
    if (extra) relocate(extra)
  }
  for (const image of json.images || []) {
    if (!image.uri) continue
    const data = await resource(image.uri, files)
    const inferred = image.uri
      .match(/\.(png|jpe?g|webp|avif|ktx2)$/i)?.[1]
      .toLowerCase()
      .replace(/^jpg$/, 'jpeg')
    const type = image.mimeType || (inferred ? 'image/' + inferred : data.type)
    if (!/^image\/(?:jpeg|png|webp|avif|ktx2)$/.test(type)) throw Error('找不到支援的貼圖格式')
    image.mimeType = type
    image.bufferView = views.length
    views.push({ buffer: 0, byteOffset: append(data), byteLength: data.size })
    delete image.uri
  }
  json.buffers = [{ byteLength: length }]
  const index = new TextEncoder().encode(JSON.stringify(json))
  const padded = align(index.length)
  const total = 28 + padded + length
  if (padded > maxIndex || total > maxBytes) throw Error('模型或索引過大，請先壓縮貼圖或減少面數')
  return new Blob(
    [
      words(0x46546c67, 2, total, padded, 0x4e4f534a),
      index,
      new Uint8Array(padded - index.length).fill(32),
      words(length, 0x004e4942),
      ...blocks,
    ],
    { type: 'model/gltf-binary' },
  )
}

export async function selectModel(
  files: File[],
  convert: (file: File, files: File[]) => Promise<Blob>,
  unpack?: (archive: File) => Promise<File>,
) {
  if (files.length > 512 || files.reduce((sum, f) => sum + f.size, 0) > maxBytes)
    throw Error('請選取合計 300 MB 以內的模型與貼圖')
  const models = files.length === 1 ? files : files.filter((f) => /\.(gltf|glb|vrm|fbx)$/i.test(f.name))
  if (models.length !== 1) throw Error('每次請選一個角色模型和它的貼圖或 .bin 資源')
  const file = models[0]
  if (file.size < 20) throw Error('檔案不完整，請先將模型下載到裝置')
  const name = file.name.replace(/\.(glb|vrm|gltf|fbx)$/i, '') || '我的角色'
  const header = new TextDecoder().decode(await file.slice(0, 512).arrayBuffer()).trimStart()
  if (header.startsWith('glTF')) return { name, blob: file }
  const other = files.filter((f) => f !== file)
  if (header.startsWith('{')) return { name, blob: await packGltf(file, other), converted: 'glTF' }
  if (header.startsWith('Kaydara FBX Binary  ') || /FBX(HeaderExtension|Version|\s+\d)/i.test(header))
    return { name, blob: await convert(file, other), converted: 'FBX' }
  if (header.startsWith('PK')) {
    if (files.length !== 1 || !unpack) throw Error('請直接選取一個含有單一 VRM 的 ZIP，或先解壓縮。')
    const vrm = await unpack(file)
    return { name: vrm.name.replace(/\.vrm$/i, '') || '我的角色', blob: vrm }
  }
  throw Error('無法辨識模型內容，請選擇已下載的 .vrm、.glb、.gltf 或 .fbx 檔案')
}
