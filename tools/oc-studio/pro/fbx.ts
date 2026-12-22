import { LoadingManager, Object3D } from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { VRMUtils } from '@pixiv/three-vrm'
import { sidecar } from '../../../oc-studio/pro/model-files.ts'

// Normalize to the same GLB representation as locally generated assets.
// Do not resolve paths outside the selection or save a partial texture load.
export async function convertFBX(file: File, files: File[]) {
  const manager = new LoadingManager()
  const allocated = new Set<string>()
  let failed = false,
    scene: Object3D | undefined
  let finish!: () => void
  const complete = new Promise<void>((done) => {
    finish = done
  })
  manager.onLoad = () => finish()
  manager.onError = () => {
    failed = true
  }
  manager.setURLModifier((path) => {
    if (/^blob:/.test(path)) {
      allocated.add(path)
      return path
    }
    if (/^data:image\/(?:jpeg|png|webp|bmp);base64,/i.test(path)) return path
    const url = URL.createObjectURL(sidecar(files, path))
    allocated.add(url)
    return url
  })
  // The sentinel also settles the promise when there are no images.
  manager.itemStart('source')
  try {
    scene = new FBXLoader(manager).parse(await file.arrayBuffer(), '')
    manager.itemEnd('source')
    await complete
    if (failed) throw Error('FBX 貼圖載入失敗，請確認貼圖已內嵌，或與模型一起選取')
    const data = await new GLTFExporter().parseAsync(scene, {
      binary: true,
      animations: scene.animations,
      trs: true,
      onlyVisible: false,
    })
    if (!(data instanceof ArrayBuffer)) throw Error('無法轉換這個 FBX，請先在建模軟體中轉成 GLB')
    return new Blob([data], { type: 'model/gltf-binary' })
  } finally {
    for (const url of allocated) URL.revokeObjectURL(url)
    if (scene) VRMUtils.deepDispose(scene)
  }
}
