import { native } from '../face-rig.js'
import { CalibrationManager } from './calibration.ts'
import { SignalProcessor, validFace } from './signal-processor.ts'
import { directionSums, ExpressionMixer } from './expressions.ts'
import { ParameterMapper } from './parameter-mapper.ts'
import {
  bounds,
  limit,
  newProfile,
  vectors,
  type FaceObservation,
  type Options,
  type Profile,
  type StageValues,
  type Values,
} from './types.ts'

type Settings = Pick<Options, 'mirror' | 'gain' | 'stability'>

export class FaceTrackingEngine {
  profile: Profile
  processor = new SignalProcessor()
  calibration: CalibrationManager
  mapper: ParameterMapper
  mixer: ExpressionMixer
  raw: Values | null = null
  filtered: Values = {}
  quality = 0
  live = false
  lastSeen = -Infinity
  constructor(profile: Profile = newProfile('', 'default', '預設')) {
    this.profile = profile
    this.mapper = new ParameterMapper(profile.rules)
    this.calibration = new CalibrationManager(profile.rest)
    this.mixer = new ExpressionMixer(profile.settings)
  }
  reset() {
    this.processor.reset()
    this.calibration.clear()
    this.mapper.reset()
    this.raw = null
    this.filtered = {}
    this.live = false
    this.lastSeen = -Infinity
    this.quality = 0
  }
  ready() {
    return this.calibration.ready && this.live && !this.calibration.active
  }
  calibrate() {
    if (!this.ready() || !this.calibration.quick()) return false
    this.processor.reset()
    this.mapper.reset()
    return true
  }
  valid(observation: FaceObservation | null) {
    return validFace(observation)
  }
  sample(data: FaceObservation | null, now: number, settings: Settings = this.profile.settings) {
    const r = this.processor.process(
      data,
      now,
      settings.mirror,
      settings.gain,
      settings.stability,
      this.calibration,
      this.profile.settings.detail,
    )
    this.filtered = r.filtered
    this.raw = r.raw
    this.live = r.found
    if (this.live) this.lastSeen = now
    this.quality = r.found ? (data?.quality ?? 1) : 0
    return this.render(this.filtered, now)
  }
  simulate(values: Values, time: number, voice?: Values) {
    const filtered: Values = {}
    for (const key of native) filtered[key] = limit(values[key] || 0)
    vectors.forEach((key, i) => (filtered[key] = limit(values[key] || 0, -bounds[i], bounds[i])))
    return this.render(filtered, time, true, voice)
  }
  render(filtered: Values, time: number, manual = false, voice?: Values): StageValues {
    const v = this.mapper.map(filtered, time, manual, directionSums)
    return this.mix(v, voice, manual || this.live)
  }
  mix(mapped: Values, voice?: Values, hasFace = this.live): StageValues {
    const values = this.mixer.mix(mapped, voice, hasFace)
    const { headPitch, headYaw, headRoll, headX, headY, headZ } = values
    return {
      values,
      angles: [headPitch || 0, headYaw || 0, headRoll || 0],
      position: [headX || 0, headY || 0, headZ || 0],
      quality: this.quality,
    }
  }
}
