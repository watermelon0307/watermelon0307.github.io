export type Vec3 = [number, number, number]
export type Values = Record<string, number>
export type FaceObservation = {
  scores: Values
  rotation?: number[]
  matrix?: number[]
  landmarks?: Float32Array
  frame?: [number, number]
  light?: number
  pointCount?: number
  inferenceMs?: number
  quality?: number
  angles?: Vec3
  position?: Vec3
  source?: 'camera' | 'desktop' | 'arkit' | 'osc' | 'vmc' | 'socket'
}
export type Measurement = {
  kind: string
  /** Monotonic elapsed milliseconds since a local camera began sampling. */
  sourceMs?: number
  delay: number
  width: number
  height: number
  mainThread?: boolean
  start: number
  detector?: number
  compute?: string
}
export type TrackPacket = {
  face?: FaceObservation | null
  hands?: unknown[]
  pose?: unknown
}
export type ProviderCallbacks = {
  result: (data: TrackPacket, time: number, measurement?: Measurement) => void
  status: (state: string, note?: string) => void
  failure: (reason: string) => void
}
export interface TrackingProvider {
  start: () => void | Promise<void>
  stop: () => void
}
export type StageValues = {
  values: Values
  angles: Vec3
  position: Vec3
  quality: number
  driven?: Values
}
export type BoneRole =
  'head' | 'neck' | 'leftEye' | 'rightEye' | 'jaw' | 'chest' | 'leftShoulder' | 'rightShoulder'
export type RigMap = Partial<Record<BoneRole, number>>
export type ChannelRule = {
  low: number
  high: number
  from: number
  to: number
  invert: boolean
  sensitivity: number
  smoothing: number
  dead: number
  offset: number
  threshold: number
  curve: number // power of the normalized signal
}
export type RestPose = { neutral: Values; ranges: Values }
export type Vowels = 'aa' | 'ih' | 'ou' | 'ee' | 'oh'
export type Priority = 'face' | 'voice' | 'mix'
export type ExpressionKey = { key: string; index: number; weight: number; hold: boolean }
export type Options = {
  mirror: boolean
  stability: number
  gain: number
  handGain: number
  contact: boolean
  clearance: number
  detail: number
  fingerDetail: number
  translate: number
  neck: number
  gaze: number
  jaw: number
  smileEyes: number
  lidFollow: number
  breath: number
  shoulders: number
  springs: boolean
  inertia: number
  voice: number
  priority: Priority
}
export type Profile = {
  version: 1
  label: string
  device: string
  model: string
  rest: RestPose
  fingers: Partial<Record<'left' | 'right', number[]>>
  rules: Record<string, ChannelRule>
  bones: RigMap
  mappings: Record<number, string>
  hotkeys: ExpressionKey[]
  settings: Options
}
export const vectors = ['headPitch', 'headYaw', 'headRoll', 'headX', 'headY', 'headZ'] as const
export const bounds = [36, 60, 45, 12, 10, 18]
export const directions = ['Left', 'Right'] as const
export const vowels: Vowels[] = ['aa', 'ih', 'ou', 'ee', 'oh']
export const zero = (): Vec3 => [0, 0, 0]
export const limit = (value: number, min = 0, max = 1) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min
export const norm = (value: number) => (Number.isFinite(value) ? limit(value, -1, 1) : 0)
export const safe = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
export const emptyPose = (): RestPose => ({ neutral: {}, ranges: {} })
export const defaultOptions = (): Options => ({
  mirror: true,
  stability: 0.64,
  gain: 1,
  handGain: 1,
  contact: true,
  clearance: 0.25,
  detail: 0.7,
  fingerDetail: 0.7,
  translate: 0.42,
  neck: 0.27,
  gaze: 1,
  jaw: 1,
  smileEyes: 0.12,
  lidFollow: 0.075,
  breath: 0.28,
  shoulders: 0.14,
  springs: true,
  inertia: 0.55,
  voice: 1,
  priority: 'face',
})
export function newProfile(model: string, device: string, label: string): Profile {
  return {
    version: 1,
    model,
    device,
    label,
    settings: defaultOptions(),
    bones: {},
    rules: {},
    rest: emptyPose(),
    fingers: {},
    mappings: {},
    hotkeys: [],
  }
}
