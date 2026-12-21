import { FaceLandmarker, FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision'
import { faceMetadata } from './pro/camera-face.ts'
import { regions, detailInput, restoreCrops, handRegions } from './precision-crop.js'

// The standard modes share a video frame. Precision pipelines can run as
// independent single-task workers, or as one graph on the main thread.
export async function openDetector(mode, makeCanvas, options = {}) {
  const base = new URL('./vendor/face', import.meta.url).href
  const files = await FilesetResolver.forVisionTasks(base)
  const compute = options.compute === 'GPU' ? 'GPU' : 'CPU'
  const setup = (name) => ({
    canvas: makeCanvas?.(),
    baseOptions: { modelAssetPath: base + '/' + name + '.task', delegate: compute },
    runningMode: 'VIDEO',
  })
  const enabled = (key) =>
    mode === 'multi' ? options.tracks.includes(key) : mode === key || (mode === 'both' && key !== 'pose')
  let face, hands, pose
  const detail = detailInput(),
    metadata = faceMetadata()
  function close() {
    for (const model of [face, hands, pose]) {
      try {
        model?.close()
      } catch {
        /* A lost WebGL context may be unavailable. */
      }
    }
    detail.release()
    metadata.close()
  }
  try {
    // Each graph owns a separate canvas and the loaders share a single
    // temporary global module factory. Initialize them in order.
    if (enabled('pose')) {
      const variant = options.poseModel === 'heavy' ? 'heavy' : 'full'
      pose = await PoseLandmarker.createFromOptions(files, {
        ...setup('pose_landmarker_' + variant),
        numPoses: 1,
        minPoseDetectionConfidence: 0.57,
        minPosePresenceConfidence: 0.6,
        minTrackingConfidence: 0.58,
        outputSegmentationMasks: false,
      })
    }
    if (enabled('face'))
      face = await FaceLandmarker.createFromOptions(files, {
        ...setup('face_landmarker'),
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.55,
        minTrackingConfidence: 0.5,
        minFacePresenceConfidence: 0.55,
      })
    if (enabled('hands'))
      hands = await HandLandmarker.createFromOptions(files, {
        ...setup('hand_landmarker'),
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      })
  } catch (err) {
    close()
    if (compute === 'GPU') return openDetector(mode, makeCanvas, { ...options, compute: 'CPU' })
    throw err
  }
  function expression(frame, time, w, h, crop) {
    const res = face.detectForVideo(frame, time)
    const scores = res.faceBlendshapes[0]?.categories
    if (!scores?.length) return null
    const matrix = res.facialTransformationMatrixes[0]?.data
    return {
      scores: Object.fromEntries(scores.map(({ categoryName, score }) => [categoryName, score])),
      rotation: matrix && [matrix[0], matrix[1], matrix[2], matrix[6], matrix[10]],
      ...(options.precise ? metadata.build(frame, time, res.faceLandmarks[0], matrix, w, h, crop) : {}),
    }
  }
  function palms(frame, time) {
    const res = hands.detectForVideo(frame, time)
    return res.landmarks.map((points, index) => {
      const label = res.handedness[index]?.[0]
      return {
        label: label?.categoryName,
        confidence: label?.score,
        points: points.map(({ x, y }) => [x, y]),
        world: res.worldLandmarks[index]?.map(({ x, y, z }) => [x, y, z]),
      }
    })
  }
  function posture(frame, time) {
    const result = pose.detectForVideo(frame, time)
    const img = result.landmarks[0],
      world = result.worldLandmarks[0]
    if (img?.length !== 33 || world?.length !== 33) return null
    return {
      points: img.map(({ x, y, visibility }) => [x, y, visibility ?? 0]),
      world: world.map(({ x, y, z }) => [x, y, z]),
    }
  }
  const focus = handRegions()
  let misses = 0
  return {
    close,
    compute,
    detect(frame, time, hints) {
      const data = {}
      if (pose) data.pose = posture(frame, time)
      const w = frame.videoWidth || frame.width,
        h = frame.videoHeight || frame.height
      const roi = options.precise && (face || hands) ? regions(pose ? data.pose?.points : hints, w, h) : null
      if (face) {
        const image = roi?.face ? detail.crop(frame, [roi.face], 384) : frame
        data.face = expression(image, time, w, h, image === frame ? undefined : roi.face)
      } else if (!options.precise) data.face = null
      if (hands) {
        // Recheck the full frame if a hand leaves a crop. Do not create
        // fingers from the pose model's coarse wrist or fingertip estimates.
        const boxes = roi?.hands?.length ? roi.hands : options.precise ? focus.boxes(w, h, time) : undefined
        const image = boxes?.length && misses < 3 ? detail.crop(frame, boxes, 384) : frame
        const found = palms(image, time)
        data.hands = image === frame ? found : restoreCrops(found, boxes, w, h)
        if (options.precise) focus.remember(data.hands, w, h, time)
        misses = image !== frame && data.hands.length < boxes.length ? misses + 1 : 0
      } else if (!options.precise) data.hands = []
      return data
    },
  }
}
