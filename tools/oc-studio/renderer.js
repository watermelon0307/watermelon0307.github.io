import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { OutlineEffect } from 'three/addons/effects/OutlineEffect.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
export { convertFBX } from './pro/fbx.ts'
import { VRMLoaderPlugin, VRMUtils, VRMMetaLoaderPlugin } from '@pixiv/three-vrm'
import { bindHands, restPose } from './hand-pose.js'
import { bindBody } from './body-pose.js'
import { RenderQuality } from './pro/quality.ts'
import { AvatarController } from './pro/avatar.ts'
import { PhysicsController } from './pro/physics.ts'
import { configureExpressions } from './pro/vrm-expressions.ts'
import { gestureTake } from './pro/gestures.ts'
import { startTake, motionClip } from './takes.js'
import { writeVRMA, readVRMA, retargetVRMA } from './pro/vrma.ts'

// Skip 4x multisampling only on known CPU rasterizers. Do not retain or
// report a hardware identifier. Use the normal quality if the check fails.
let software
function cpuRasterizer() {
  if (software != null) return software
  let gl
  try {
    gl = document.createElement('canvas').getContext('webgl2')
    const ext = gl?.getExtension('WEBGL_debug_renderer_info')
    software =
      !!ext &&
      /llvmpipe|swiftshader|softpipe|software rasterizer|microsoft basic render/i.test(
        gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
      )
  } catch {
    software = false
  } finally {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return software
}

// A small studio panorama gives metallic PBR surfaces something to reflect.
function studioLight() {
  const w = 128,
    h = 64,
    rgba = new Uint8Array(w * h * 4)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h
      let intensity = 24 + Math.max(0, v - 0.35) * 115
      if (v > 0.33 && v < 0.77 && (Math.abs(u - 0.22) < 0.09 || Math.abs(u - 0.77) < 0.04)) intensity = 250
      if (v > 0.85) intensity = 195
      rgba.set([intensity * 0.96, intensity * 0.95, intensity, 255], 4 * (j * w + i))
    }
  const texture = new T.DataTexture(rgba, w, h)
  texture.mapping = T.EquirectangularReflectionMapping
  texture.needsUpdate = true
  return texture
}
function glbDocument(data) {
  const header = new DataView(data)
  if (
    data.byteLength < 20 ||
    header.getUint32(0, true) !== 0x46546c67 ||
    header.getUint32(4, true) !== 2 ||
    header.getUint32(8, true) !== data.byteLength
  )
    throw Error('無法辨識 GLB 2.0 格式')
  const length = header.getUint32(12, true)
  if (header.getUint32(16, true) !== 0x4e4f534a) throw Error('缺少 GLB 模型索引')
  if (length > 24 * 1024 * 1024 || length > data.byteLength - 20) throw Error('GLB 索引過大或不完整')
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, length)))
  if ([...(doc.buffers || []), ...(doc.images || [])].some((o) => o.uri && !o.uri.startsWith('data:')))
    throw Error('請使用已嵌入所有貼圖與網格的模型')
  if (doc.accessors?.some((a) => a.count > 10000000)) throw Error('模型資料超出預覽限制')
  return doc
}
const vec = (...args) => new T.Vector3(...args)
const colorHex = (m) => (m.color ? '#' + m.color.getHexString() : '#ffffff')
function materialInfo(m) {
  return {
    color: colorHex(m),
    metalness: m.metalness,
    roughness: m.roughness,
    opacity: m.opacity,
    transparent: m.transparent,
  }
}
function applyMaterial(m, s) {
  m.color?.set(s.color)
  if (m.roughness != null) m.roughness = s.roughness
  if (m.metalness != null) m.metalness = s.metalness
  m.opacity = s.opacity
  m.transparent = s.transparent || s.opacity < 1
  m.needsUpdate = true
}
function toon(m) {
  return new T.MeshToonMaterial({
    color: m.color || 0xffffff,
    map: m.map || null,
    normalMap: m.normalMap || null,
    alphaMap: m.alphaMap || null,
    opacity: m.opacity,
    transparent: m.transparent,
    side: m.side,
    vertexColors: m.vertexColors,
    alphaTest: m.alphaTest,
    depthWrite: m.depthWrite,
  })
}
function objExport(root) {
  const group = new T.Group()
  const inverse = root.parent.matrixWorld.clone().invert()
  root.traverseVisible((node) => {
    if (!node.isMesh) return
    const geometry = node.geometry.clone()
    const points = geometry.attributes.position
    const p = vec()
    for (let i = 0; i < points.count; i++) {
      node.getVertexPosition(i, p)
      points.setXYZ(i, p.x, p.y, p.z)
    }
    geometry.applyMatrix4(inverse.clone().multiply(node.matrixWorld))
    geometry.computeVertexNormals()
    const mesh = new T.Mesh(geometry, node.material)
    mesh.name = node.name
    group.add(mesh)
  })
  return new Blob([new OBJExporter().parse(group)], { type: 'text/plain' })
}

export async function openModel(blob, onAxis, onTime) {
  const data = await blob.arrayBuffer()
  const doc = glbDocument(data)
  if (doc.extensions?.VRMC_vrm_animation)
    throw Error('這是 VRMA 動作檔。請先匯入 VRM 角色，再從「動作」匯入 VRMA。')
  const id = globalThis.crypto?.subtle ? new Uint8Array(await crypto.subtle.digest('SHA-256', data)) : null
  const modelKey = id ? Array.from(id, (n) => n.toString(16).padStart(2, '0')).join('') : null
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (/^blob:|^data:/.test(url)) return url
    throw Error('不允許外部模型資源')
  })
  const loader = new GLTFLoader(manager)
  loader.setMeshoptDecoder(MeshoptDecoder)
  const draco = new DRACOLoader().setDecoderPath(new URL('./draco/', import.meta.url).href)
  loader.setDRACOLoader(draco)
  const vrmTag = doc.extensions?.VRMC_vrm ? 'VRMC_vrm' : doc.extensions?.VRM ? 'VRM' : ''
  if (vrmTag) {
    loader.register((parser) => {
      // Several existing exporters include VRM data but omit extensionsUsed.
      // Normalize only the in-memory parse. The original file stays intact.
      const used = (parser.json.extensionsUsed ??= [])
      if (!used.includes(vrmTag)) used.push(vrmTag)
      return new VRMLoaderPlugin(parser, {
        metaPlugin: new VRMMetaLoaderPlugin(parser, {
          acceptLicenseUrls: ['https://vrm.dev/licenses/1.0/', 'https://vrm.dev/licenses/1.0'],
          needThumbnailImage: false,
        }),
      })
    })
  }
  let gltf
  try {
    gltf = await loader.parseAsync(data, '')
  } finally {
    draco.dispose()
  }
  const root = gltf.scene,
    vrm = gltf.userData.vrm
  if (vrmTag && !vrm) throw Error('VRM 資料不完整，請檢查版本、授權與必要的人形骨骼')
  if (vrm) VRMUtils.rotateVRM0(vrm)
  const scene = new T.Scene(),
    frame = new T.Group()
  scene.add(frame)
  frame.add(root)
  root.updateMatrixWorld(true)
  const bounds = new T.Box3().setFromObject(root)
  if (bounds.isEmpty()) throw Error('模型中沒有可顯示的幾何')
  const size = bounds.getSize(vec()),
    center = bounds.getCenter(vec())
  const max = Math.max(size.x, size.y, size.z)
  if (!Number.isFinite(max) || !max) throw Error('模型尺寸不正確')
  frame.scale.setScalar(2 / max)
  frame.position.copy(center).multiplyScalar(-2 / max)
  frame.updateMatrixWorld(true)
  size.multiplyScalar(2 / max)
  const meshes = [],
    parts = [],
    shapes = [],
    bones = []
  let triangles = 0
  root.traverse((node) => {
    if (node.isBone) bones.push(node)
    if (!node.isMesh) return
    meshes.push(node)
    const m = node.material
    // glTF primitives are individual meshes. Make their colour overrides independent.
    if (!Array.isArray(m) && !vrm) node.material = m.clone()
    const material = node.material
    if (!Array.isArray(material)) {
      parts.push({
        name: [node.name, material.name].filter(Boolean).join(' · ') || '網格 ' + meshes.length,
        node,
        material,
        initial: materialInfo(material),
        toon: toon(material),
        wire: new T.MeshBasicMaterial({ wireframe: true, color: 0xc4adff }),
      })
    }
    triangles += Math.floor((node.geometry.index?.count || node.geometry.attributes.position.count) / 3)
  })
  if (!parts.length) throw Error('未找到支援的網格與材質')
  // Preserve the order of expression slots in older saved projects. VRM files
  // can also contain empty presets and independent ARKit morphs on the meshes.
  const bound = new Map()
  if (vrm?.expressionManager) {
    for (const [name, expression] of Object.entries(vrm.expressionManager.expressionMap)) {
      for (const bind of expression.binds) {
        for (const mesh of bind.primitives || []) {
          if (!bound.has(mesh)) bound.set(mesh, new Set())
          bound.get(mesh).add(bind.index)
        }
      }
      shapes.push({
        name,
        expression,
        available: expression.binds.some((b) => !b.primitives || (b.primitives.length && b.weight !== 0)),
        get: () => vrm.expressionManager.getValue(name),
        set: (n) => vrm.expressionManager.setValue(name, n),
      })
    }
  }
  for (const node of meshes) {
    for (const [name, index] of Object.entries(node.morphTargetDictionary || {})) {
      if (bound.get(node)?.has(index)) continue
      shapes.push({
        name,
        node,
        index,
        get: () => node.morphTargetInfluences[index],
        set: (n) => (node.morphTargetInfluences[index] = n),
      })
    }
  }
  const joints = vrm
    ? Object.entries(vrm.humanoid.normalizedHumanBones).map(([name, b]) => ({ name, node: b.node }))
    : bones.map((node, i) => ({ node, name: node.name || '骨骼 ' + (i + 1) }))
  for (const j of joints) {
    j.base = j.node.quaternion.clone()
    j.home = j.node.position.clone()
    j.savedPosition = j.home.clone()
    j.angles = [0, 0, 0]
  }
  function pose(i, angles) {
    const j = joints[i]
    j.angles = [...angles]
    j.node.quaternion
      .copy(j.base)
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(...angles.map(T.MathUtils.degToRad))))
    mark()
  }
  const quality = new RenderQuality(meshes)
  const physics = new PhysicsController(joints, vrm, configureExpressions(vrm?.expressionManager, shapes))
  let onRender
  // Overlay camera input after the animation mixer and before VRM evaluates its
  // expressions. Keep the editor pose untouched until an explicit freeze.
  let faceLayer
  const rest = restPose(joints, vrm ? [] : meshes, root)
  const prepareHands = bindHands(joints, [], root, rest)
  function beginCapture(links, headIndex, handLayout, arms, bodyLayout, channels, pro) {
    physics.beforeFrame()
    const body = bindBody(joints, rest, bodyLayout, channels)
    const hands = prepareHands(handLayout, arms && !body)
    const avatar = pro
      ? new AvatarController(joints, shapes, links, pro.bones, pro.options, vrm, !!body)
      : null
    const headJoint = joints[headIndex]
    const original = headJoint?.node.quaternion.clone()
    const headWorld = headJoint?.node.getWorldQuaternion(new T.Quaternion())
    const turn = new T.Quaternion(),
      euler = new T.Euler()
    const targets = links.flatMap((key, i) =>
      key ? [{ shape: shapes[i], key, before: shapes[i].get() }] : [],
    )
    let frame,
      droveFace = false
    function resetFace() {
      for (const { shape, before } of targets) shape.set(before)
      if (headJoint) headJoint.node.quaternion.copy(original)
      droveFace = false
    }
    function apply(final = false) {
      if (!frame) return
      body?.apply(frame, final)
      if (avatar) avatar.apply(frame, final)
      else if (frame.faceActive && (!final || frame.faceVisible)) {
        droveFace = true
        for (const { shape, key } of targets) shape.set(frame.values[key])
        if (headJoint) {
          const [x, y, z] = frame.angles.map(T.MathUtils.degToRad)
          turn.setFromEuler(euler.set(x, y, z, 'ZYX'))
          if (body && headJoint.node.parent) {
            // The face detector measures head orientation in camera space.
            // Compensate for any parent movement already applied to the torso.
            const parent = headJoint.node.parent.getWorldQuaternion(new T.Quaternion())
            headJoint.node.quaternion.copy(parent.invert()).multiply(turn).multiply(headWorld).normalize()
          } else headJoint.node.quaternion.copy(original).multiply(turn)
        }
      } else if (droveFace) {
        resetFace()
      }
      hands?.apply(frame, final)
    }
    faceLayer = apply
    return {
      update(next) {
        physics.beforeFrame()
        frame = next
        apply()
        mark()
      },
      end(keep) {
        if (faceLayer !== apply) return
        faceLayer = null
        physics.beforeFrame()
        if (keep && frame) {
          animate(-1, false)
          apply(true)
          const retained = [
            ...(body?.retained() ?? []),
            ...(hands?.retained() ?? []),
            ...(avatar?.retained ?? []),
          ]
          if (headJoint && droveFace) retained.push(headIndex)
          for (const index of retained) {
            const joint = joints[index]
            const q = joint.base.clone().invert().multiply(joint.node.quaternion)
            const angles = euler.setFromQuaternion(q, 'XYZ').toArray().slice(0, 3).map(T.MathUtils.radToDeg)
            pose(index, angles)
            joint.savedPosition.copy(joint.node.position)
          }
        } else {
          if (avatar) avatar.restore()
          else resetFace()
          body?.restore()
          hands?.restore()
          if (action) mixer.update(0)
        }
        physics.updateVRM(0)
        mark()
      },
    }
  }
  const animations = gltf.animations,
    mixer = new T.AnimationMixer(root)
  const embedded = animations.length,
    takes = []
  function appendTake(take) {
    if (!take) return -1
    const name = take.name || '動捕 ' + (takes.length + 1) + ' · ' + take.times.at(-1).toFixed(1) + ' 秒'
    const recorded = motionClip(take, joints, shapes, name)
    if (!recorded) return -1
    takes.push({ ...take, name })
    return animations.push(recorded) - 1
  }
  function deleteTake(i) {
    if (i < embedded || i >= animations.length) return
    animate(-1, false)
    mixer.uncacheClip(animations[i])
    animations.splice(i, 1)
    takes.splice(i - embedded, 1)
  }
  const camera = new T.PerspectiveCamera(30, 1, 0.01, 200)
  const detail = camera.clone()
  const ambient = new T.HemisphereLight(0xffffff, 0xbab5d6, 1.7)
  const key = new T.DirectionalLight(0xffffff, 2.2),
    rim = new T.DirectionalLight(0xb6a9ff, 1.6)
  rim.position.set(2, 2, -3)
  scene.add(ambient, key, rim)
  let renderer
  try {
    renderer = new T.WebGLRenderer({
      alpha: true,
      antialias: !cpuRasterizer(),
      powerPreference: 'high-performance',
    })
  } catch {
    throw Error('此瀏覽器無法啟用 WebGL 2，請開啟硬體加速後重試')
  }
  if (parts.some((p) => p.material.isMeshStandardMaterial)) scene.environment = studioLight()
  const effect = new OutlineEffect(renderer, {
    defaultThickness: 0.0022,
    defaultColor: [0.035, 0.028, 0.065],
  })
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.15
  controls.minDistance = 0.1
  controls.maxDistance = 70
  const secondary = document.createElement('canvas'),
    ctx = secondary.getContext('2d')
  const head =
    vrm?.humanoid?.getRawBoneNode('head') || bones.find((b) => /head$|頭$/.test(b.name.toLowerCase()))
  // A head joint halfway up a stylized character needs substantially more room
  // than a human proportioned rig. Keep eyes and mouth inside the close-up.
  const aboveHead = head && size.y ? 0.5 - head.getWorldPosition(vec()).y / size.y : 0
  const portraitScale = T.MathUtils.clamp(aboveHead * 1.55, 0.27, 0.79)
  const facePoint = () =>
    head
      ? head.getWorldPosition(vec()).add(vec(0, aboveHead > 0.23 ? 0 : size.y * 0.034, 0))
      : vec(0, size.y * 0.392, 0)
  let viewport,
    portrait,
    resize,
    raf,
    action,
    clip = -1,
    mode = 0,
    outline = false,
    dirty = true,
    prev = 0,
    faceHeight = portraitScale
  let active = true,
    detailOffset = 0
  const mark = () => (dirty = true)
  controls.addEventListener('change', mark)
  function draw(cam) {
    if (outline) effect.render(scene, cam)
    else renderer.render(scene, cam)
  }
  let dynamicScale = 1,
    lastDetail = 0,
    resizePending = false
  let exporting = false
  function paint(full = false) {
    dirty = false
    quality.usePreview(!full && !exporting && quality.slow && !!(onRender || faceLayer))
    const canvas = renderer.domElement
    const delta = camera.position.clone().sub(controls.target).normalize()
    const target = facePoint()
    target.y += detailOffset
    detail.position
      .copy(target)
      .addScaledVector(delta, (Math.max(size.y, 0.5) * faceHeight) / (2 * Math.tan(Math.PI / 12)))
    detail.lookAt(target)
    const sw = Math.min(canvas.width, secondary.width),
      sh = Math.min(canvas.height, secondary.height)
    const now = performance.now()
    if (
      quality.detail &&
      sw &&
      sh &&
      ((!onRender && !faceLayer) || now - lastDetail >= (quality.slow ? (software ? 405 : 270) : 32))
    ) {
      lastDetail = now
      detail.aspect = sw / sh
      detail.updateProjectionMatrix()
      renderer.setViewport(0, 0, sw, sh)
      draw(detail)
      ctx.clearRect(0, 0, secondary.width, secondary.height)
      ctx.drawImage(canvas, 0, canvas.height - sh, sw, sh, 0, 0, secondary.width, secondary.height)
    }
    renderer.setViewport(0, 0, canvas.width, canvas.height)
    draw(camera)
    onRender?.(performance.now())
    const foot = vec(0, -size.y * 0.5, 0).project(camera)
    onAxis(
      controls.getAzimuthalAngle(),
      Math.PI / 2 - controls.getPolarAngle() + 0.25,
      foot,
      fittedDistance() / controls.getDistance(),
    )
  }
  function loop(time) {
    if (!active) return
    raf = requestAnimationFrame(loop)
    // In the app the studio may be covered without a document visibility event.
    if (
      document.hidden ||
      document.documentElement.hasAttribute('data-oc-paused') ||
      time - prev < (onRender ? 6 : 15)
    )
      return
    // Limit the pixel cost only while simultaneous inference and rendering
    // cannot keep up. Restore full quality for editing and still photos.
    const frameMs = time - prev
    const realtime = !!(faceLayer || onRender)
    quality.sample(frameMs, realtime)
    const shortSide = Math.min(viewport.clientWidth, viewport.clientHeight)
    const budget = software ? 0.55 : 0.64
    const targetScale =
      realtime && quality.slow
        ? Math.min(
            1,
            Math.max(budget, (software ? 316 : 360) / Math.max(1, shortSide)),
            1.1 / devicePixelRatio,
          )
        : 1
    if (dynamicScale !== targetScale || resizePending) {
      dynamicScale = targetScale
      resizeCanvases()
    }
    const dt = Math.min(frameMs * 0.001, 0.06)
    prev = time
    physics.beforeFrame()
    controls.update()
    if (action && !action.paused) {
      mixer.update(Math.min(frameMs * 0.001, 0.5))
      faceLayer?.()
      onTime(action.time)
      mark()
    }
    if (physics.tick(dt, !!action && !action.paused)) mark()
    if (vrm) {
      const animated =
        vrm.lookAt?.target ||
        vrm.materials?.some(
          (m) =>
            m.uniforms?.uvAnimationScrollXSpeedFactor?.value ||
            m.uniforms?.uvAnimationScrollYSpeedFactor?.value ||
            m.uniforms?.uvAnimationRotationSpeedFactor?.value,
        )
      if (dirty || animated || vrm.springBoneManager?.joints.size) {
        physics.updateVRM(dt)
        if (physics.springsMoved() || animated) mark()
      }
    }
    if (dirty) paint()
  }
  function fittedDistance() {
    return Math.max(size.y, size.x / camera.aspect) / (0.74 * 2 * Math.tan(Math.PI / 12)) + size.z * 0.5
  }
  function fit() {
    const distance = fittedDistance()
    controls.target.set(0, -size.y * 0.015, 0)
    camera.position.copy(controls.target).add(vec(0, 0, distance))
    controls.update()
    mark()
  }
  function resizeCanvases() {
    resizePending = false
    lastDetail = -Infinity
    const w = viewport.clientWidth,
      h = viewport.clientHeight,
      dpr = dynamicScale * Math.min(devicePixelRatio, 2, 2400 / Math.max(w, h))
    if (!w || !h) return
    renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false)
    const previous = fittedDistance()
    camera.aspect = w / h
    // Keep apparent framing when a touch inspector is opened or the device rotates.
    camera.position
      .sub(controls.target)
      .multiplyScalar(fittedDistance() / previous)
      .add(controls.target)
    camera.updateProjectionMatrix()
    secondary.width = Math.round(portrait.clientWidth * dpr)
    secondary.height = Math.round(portrait.clientHeight * dpr)
    mark()
  }
  function shade(n) {
    mode = n
    for (const p of parts) {
      applyMaterial(p.toon, materialInfo(p.material))
      p.node.material = [p.material, p.toon, p.wire][n]
    }
    mark()
  }
  function animate(i, play) {
    if (action) action.stop()
    clip = i
    action = null
    if (i >= 0) {
      action = mixer.clipAction(animations[i])
      action.play()
      action.paused = !play
    }
    mark()
  }
  function state() {
    return {
      takes: takes.slice(),
      mode,
      outline,
      pose: joints.map((j) => j.angles),
      positions: joints.map((j) => j.savedPosition.toArray()),
      parts: parts.map((p) => ({ ...materialInfo(p.material), visible: p.node.visible })),
      shapes: shapes.map((s) => s.get()),
      clip,
      time: action?.time || 0,
    }
  }
  function restore(s) {
    animate(-1, false)
    while (animations.length > embedded) deleteTake(animations.length - 1)
    for (const take of s.takes || []) appendTake(take)
    s.pose?.forEach((angles, i) => pose(i, angles))
    joints.forEach((j, i) => {
      j.savedPosition.copy(j.home)
      if (s.positions?.[i]?.length === 3 && s.positions[i].every(Number.isFinite))
        j.savedPosition.fromArray(s.positions[i])
      j.node.position.copy(j.savedPosition)
    })
    animate(s.clip < animations.length ? s.clip : -1, false)
    if (action) {
      action.time = s.time || 0
      mixer.update(0)
    }
    s.parts.forEach((val, i) => {
      const p = parts[i]
      applyMaterial(p.material, val)
      p.node.visible = val.visible
    })
    s.shapes.forEach((v, i) => shapes[i].set(v))
    outline = s.outline
    shade(s.mode)
  }
  return {
    kind: vrm ? 'VRM' : 'GLB',
    modelKey,
    vrmVersion: vrm?.meta?.metaVersion,
    physics: physics.info,
    quality(level = 'auto', detail = true) {
      quality.quality = level
      quality.detail = detail
      if (!onRender && !faceLayer) quality.usePreview(false)
      mark()
    },
    previewMode: () => (quality.slow ? '省電畫質' : '完整畫質'),
    dynamics: (map, settings) => {
      physics.configure(map, settings)
      mark()
    },
    monitor: (fn) => {
      onRender = fn
      mark()
    },
    renderCanvas: renderer.domElement,
    streamPose: () => {
      const bones = joints.slice(0, 300).map(({ node, name, base, home }) => ({
        name: name.slice(0, 90),
        rotation: node.quaternion.toArray(),
        position: node.position.toArray(),
        delta: base.clone().invert().multiply(node.quaternion).toArray(),
        offset: node.position.clone().sub(home).toArray(),
      }))
      const expressions = shapes
        .flatMap((s, i) =>
          s.available === false ? [] : [{ name: s.name.slice(0, 90), index: i, weight: s.get() || 0 }],
        )
        .slice(0, 440)
      return { bones, expressions }
    },
    playing: () => !!action && !action.paused,
    selectedClip: () => clip,
    refresh: mark,
    parts,
    shapes,
    shapeCount: shapes.filter((s) => s.available !== false).length,
    animations,
    joints,
    pose,
    beginCapture,
    startTake(ids, links) {
      if (action) {
        // Bake the animation beneath the live layer, including preset
        // arm gestures. Do not allocate tracks for unrelated bones.
        const paths = new Set(
          animations[clip].tracks.map((t) => T.PropertyBinding.parseTrackName(t.name).nodeName),
        )
        const has = (node) => node && (paths.has(node.uuid) || paths.has(node.name))
        ids = ids.slice()
        links = links.slice()
        joints.forEach(({ node }, i) => {
          if (has(node)) ids.push(i)
        })
        shapes.forEach(({ expression, node }, i) => {
          if (has(node) || has(expression)) links[i] = 'clip'
        })
      }
      return startTake(joints, shapes, ids, links)
    },
    motionFile(index = clip) {
      if (!vrm || index < embedded || !takes[index - embedded]) throw Error('請先選擇一段 VRM 動作')
      return writeVRMA(takes[index - embedded], joints, shapes, vrm.meta.metaVersion)
    },
    async importMotion(file) {
      if (!vrm) throw Error('請先載入 VRM 角色')
      if (!file || file.size > 32 * 1024 ** 2) throw Error('請選擇 32 MB 以內的 VRMA')
      const bytes = await file.arrayBuffer()
      const source = await readVRMA(bytes, glbDocument(bytes))
      const title = file.name.replace(/\.vrma$/i, '').slice(0, 52)
      const { take, unbound } = retargetVRMA(source, vrm, joints, shapes, 'VRMA · ' + title)
      if (!active) throw Error('角色已更換，請在目前模型重新匯入')
      const index = appendTake(take)
      if (index < 0) throw Error('目前模型沒有可套用的動作')
      return { index, unbound }
    },
    addGesture: (arms, kind) => appendTake(gestureTake(rest, arms, kind)),
    appendTake,
    deleteTake,
    embedded,
    bones: bones.length,
    triangles,
    state,
    restore,
    shade,
    fit,
    mount(surface, face) {
      viewport = surface
      portrait = face
      surface.append(renderer.domElement)
      face.append(secondary)
      let drag
      secondary.onpointerdown = (e) => {
        drag = [e.clientY, detailOffset]
        secondary.setPointerCapture(e.pointerId)
      }
      secondary.onpointermove = (e) => {
        if (drag) {
          detailOffset = T.MathUtils.clamp(
            drag[1] + ((e.clientY - drag[0]) * faceHeight * size.y) / face.clientHeight,
            -size.y,
            0.25 * size.y,
          )
          mark()
        }
      }
      secondary.onlostpointercapture = () => (drag = null)
      secondary.onwheel = (e) => {
        e.preventDefault()
        faceHeight = T.MathUtils.clamp(faceHeight * Math.exp(e.deltaY * 0.001), 0.12, 1.5)
        mark()
      }
      // Changing a WebGL drawing buffer clears the previous image. Resize
      // just before the next paint to avoid a blank frame on mobile WebKit.
      resize = new ResizeObserver(() => {
        resizePending = true
      })
      resize.observe(surface)
      resize.observe(face)
      resizeCanvases()
      fit()
      raf = requestAnimationFrame(loop)
    },
    update(i, values) {
      const p = parts[i]
      applyMaterial(p.material, { ...p.initial, ...values })
      p.node.visible = values.visible
      shade(mode)
    },
    shape(i, v) {
      shapes[i].set(v)
      mark()
    },
    outline(enabled) {
      outline = enabled
      mark()
    },
    light(a, b, strength, angle) {
      scene.environmentIntensity = 0.75 * strength
      scene.environmentRotation.y = (angle * Math.PI) / 180
      key.color.set(a)
      rim.color.set(b)
      key.position.set(3 * Math.sin((angle * Math.PI) / 180), 2, 3 * Math.cos((angle * Math.PI) / 180))
      key.intensity = 2.2 * strength
      rim.intensity = 1.3 * strength
      ambient.intensity = 1.65 * strength
      mark()
    },
    zoom(factor) {
      camera.position
        .sub(controls.target)
        .multiplyScalar(1 / factor)
        .add(controls.target)
      controls.update()
      mark()
    },
    focus(close) {
      if (!close) {
        fit()
        return
      }
      const dir = camera.position.clone().sub(controls.target).normalize()
      controls.target.copy(facePoint())
      const distance = size.y * Math.max(0.62, portraitScale * 2.15)
      camera.position
        .copy(controls.target)
        .addScaledVector(dir, Math.max(0.6, distance, (distance * 0.82) / camera.aspect))
      controls.update()
      mark()
    },
    orient(i) {
      const d = controls.getDistance(),
        a = (i * Math.PI) / 2
      camera.position.set(d * Math.sin(a), 0, d * Math.cos(a)).add(controls.target)
      controls.update()
      mark()
    },
    panMode(pan) {
      controls.mouseButtons.LEFT = pan ? T.MOUSE.PAN : T.MOUSE.ROTATE
      controls.touches.ONE = pan ? T.TOUCH.PAN : T.TOUCH.ROTATE
    },
    animate,
    play(value) {
      if (action) action.paused = !value
    },
    seek(t) {
      if (action) {
        action.time = t
        mixer.update(0)
        mark()
      }
    },
    capture(c) {
      const low = dynamicScale
      try {
        if (low !== 1 || resizePending) {
          dynamicScale = 1
          resizeCanvases()
        }
        const src = renderer.domElement
        c.width = src.width
        c.height = src.height
        physics.updateVRM(0)
        paint(true)
        c.getContext('2d').drawImage(src, 0, 0)
      } finally {
        if (low !== 1) {
          dynamicScale = low
          resizePending = true
        }
      }
    },
    async export(fmt) {
      if (!parts.some((p) => p.node.visible)) throw Error('請至少顯示一個網格')
      const old = mode
      exporting = true
      quality.usePreview(false)
      try {
        shade(0)
        scene.updateMatrixWorld(true)
        if (fmt === 'OBJ') return objExport(root)
        const binary = fmt === 'GLB'
        // GLTFLoader represents the file's scene as a Group. Exporting that
        // group directly adds a parent node on every round trip. Give the
        // exporter a scene view without reparenting any live meshes or bones.
        const outputScene = new T.Scene()
        outputScene.name = root.name
        outputScene.userData = root.userData
        outputScene.children = root.children.slice()
        const out = await new GLTFExporter().parseAsync(outputScene, {
          binary,
          onlyVisible: true,
          animations,
          trs: true,
        })
        return new Blob([binary ? out : JSON.stringify(out)], {
          type: binary ? 'model/gltf-binary' : 'model/gltf+json',
        })
      } finally {
        exporting = false
        shade(old)
      }
    },
    dispose() {
      active = false
      onRender = null
      faceLayer = null
      cancelAnimationFrame(raf)
      resize?.disconnect()
      controls.dispose()
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
      shade(0)
      for (const p of parts) {
        p.toon.dispose()
        p.wire.dispose()
      }
      VRMUtils.deepDispose(root)
      scene.environment?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      secondary.remove()
      renderer.domElement.remove()
    },
  }
}
