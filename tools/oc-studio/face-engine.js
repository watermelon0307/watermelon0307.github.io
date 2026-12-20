import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

// All three assets are pinned locally. No camera frame or landmark leaves the device.
export async function openDetector(canvas) {
  const base = new URL('./vendor/face', import.meta.url).href
  const files = await FilesetResolver.forVisionTasks(base)
  const detector = await FaceLandmarker.createFromOptions(files, {
    canvas,
    baseOptions: { modelAssetPath: base + '/face_landmarker.task', delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
    minFaceDetectionConfidence: 0.55,
    minTrackingConfidence: 0.5,
    minFacePresenceConfidence: 0.55,
  })
  return {
    close: () => detector.close(),
    detect(frame, time) {
      const res = detector.detectForVideo(frame, time)
      const scores = res.faceBlendshapes[0]?.categories
      if (!scores?.length) return null
      // Discard 3D landmarks, geometry and camera translation immediately.
      const matrix = res.facialTransformationMatrixes[0]?.data
      return {
        scores: Object.fromEntries(scores.map(({ categoryName, score }) => [categoryName, score])),
        rotation: matrix && [matrix[0], matrix[1], matrix[2], matrix[6], matrix[10]],
      }
    },
  }
}
