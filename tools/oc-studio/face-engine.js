import { FaceLandmarker, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

// Both tasks run against the same video frame. Only load the detectors that
// the user selected. No camera frame or landmark leaves the device.
export async function openDetector(mode, makeCanvas) {
  const base = new URL('./vendor/face', import.meta.url).href
  const files = await FilesetResolver.forVisionTasks(base)
  const options = (kind) => ({
    canvas: makeCanvas?.(),
    baseOptions: { modelAssetPath: base + '/' + kind + '_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
  })
  let face, hands
  function close() {
    try {
      face?.close()
    } finally {
      hands?.close()
    }
  }
  try {
    // The two MediaPipe graphs must own separate canvases. Initialize in order
    // because both WASM loaders install a temporary global module factory.
    if (mode !== 'hands')
      face = await FaceLandmarker.createFromOptions(files, {
        ...options('face'),
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.55,
        minTrackingConfidence: 0.5,
        minFacePresenceConfidence: 0.55,
      })
    if (mode !== 'face')
      hands = await HandLandmarker.createFromOptions(files, {
        ...options('hand'),
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      })
  } catch (err) {
    close()
    throw err
  }
  function expression(frame, time) {
    const res = face.detectForVideo(frame, time)
    const scores = res.faceBlendshapes[0]?.categories
    if (!scores?.length) return null
    const matrix = res.facialTransformationMatrixes[0]?.data
    return {
      scores: Object.fromEntries(scores.map(({ categoryName, score }) => [categoryName, score])),
      rotation: matrix && [matrix[0], matrix[1], matrix[2], matrix[6], matrix[10]],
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
  return {
    close,
    detect(frame, time) {
      return { face: face ? expression(frame, time) : null, hands: hands ? palms(frame, time) : [] }
    },
  }
}
