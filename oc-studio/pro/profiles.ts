import { detailKeys } from './face-detail.ts'
import { controls } from '../face-rig.js'
import { roleNames } from './rig.ts'
import { cleanRule } from './parameter-mapper.ts'
import { limit, newProfile, safe, vectors, type BoneRole, type Options, type Profile } from './types.ts'
export const tuningKeys = [
  ...vectors,
  ...Object.keys(controls),
  'gazeLeftX',
  'gazeLeftY',
  'gazeRightX',
  'gazeRightY',
]
const configured = new Set([
  ...detailKeys,
  ...tuningKeys,
  'irisLeftX',
  'irisLeftY',
  'irisRightX',
  'irisRightY',
])
const isRecord = (o: unknown): o is Record<string, unknown> =>
  !!o && typeof o === 'object' && !Array.isArray(o)
const validName = (n: unknown) => typeof n === 'string' && n.trim() && n.trim().length <= 32
const isSlot = (v: unknown, max: number): v is number => safe(v) && Number.isInteger(v) && v >= 0 && v < max
export const limits: Record<string, number> = {
  stability: 1,
  gain: 1.8,
  handGain: 1.5,
  clearance: 1,
  detail: 1,
  fingerDetail: 1,
  translate: 1,
  neck: 0.66,
  gaze: 1.6,
  jaw: 1.5,
  smileEyes: 0.7,
  lidFollow: 0.45,
  breath: 1,
  shoulders: 1,
  inertia: 1,
  voice: 2,
}
export const minimum: Record<string, number> = { gain: 0.25, handGain: 0.25 }

export function parseProfile(
  data: unknown,
  model: string,
  device: string,
  shapeCount: number,
  joints: number,
): Profile {
  if (!isRecord(data) || data.version !== 1 || !validName(data.label)) throw Error('設定檔格式不正確')
  if (data.model !== model) throw Error('這份設定屬於另一個模型，請先匯入相同的角色原檔')
  const p = newProfile(model, device, (data.label as string).trim())
  const s = data.settings
  if (isRecord(s)) {
    for (const [k, max] of Object.entries(limits)) {
      const n = s[k]
      if (safe(n)) Object.assign(p.settings, { [k]: limit(n, minimum[k] || 0, max) })
    }
    if (typeof s.contact === 'boolean') p.settings.contact = s.contact
    if (typeof s.mirror === 'boolean') p.settings.mirror = s.mirror
    if (typeof s.springs === 'boolean') p.settings.springs = s.springs
    if (['face', 'voice', 'mix'].includes(String(s.priority)))
      p.settings.priority = s.priority as Options['priority']
  }
  if (isRecord(data.fingers))
    for (const side of ['left', 'right'] as const) {
      const value = data.fingers[side]
      if (Array.isArray(value) && value.length === 12 && value.every((n) => safe(n) && n >= 0 && n <= 0.55))
        p.fingers[side] = value.slice()
    }
  const r = data.rest
  if (isRecord(r))
    for (const id of ['neutral', 'ranges'] as const) {
      const set = r[id]
      if (isRecord(set))
        for (const [key, value] of Object.entries(set)) {
          if (
            configured.has(key.replace(/Minus$/, '')) &&
            safe(value) &&
            Math.abs(value) <= 1000 &&
            (id === 'neutral' || value > 0)
          )
            p.rest[id][key] = value
        }
    }
  if (isRecord(data.rules))
    for (const [k, rule] of Object.entries(data.rules)) {
      if (tuningKeys.includes(k) && isRecord(rule)) p.rules[k] = cleanRule(k, rule)
    }
  if (isRecord(data.bones))
    for (const [k, i] of Object.entries(data.bones)) {
      if (Object.hasOwn(roleNames, k) && (i === -1 || isSlot(i, joints))) p.bones[k as BoneRole] = i
    }
  if (isRecord(data.mappings))
    for (const [k, src] of Object.entries(data.mappings)) {
      if (
        isSlot(+k, shapeCount) &&
        typeof src === 'string' &&
        (src === 'off' || Object.hasOwn(controls, src))
      )
        p.mappings[+k] = src
    }
  if (Array.isArray(data.hotkeys)) {
    for (const h of data.hotkeys.slice(0, 10)) {
      if (
        !isRecord(h) ||
        !isSlot(h.index, shapeCount) ||
        typeof h.key !== 'string' ||
        !/^\d$/.test(h.key) ||
        !safe(h.weight)
      )
        continue
      if (!p.hotkeys.some((x) => x.key === h.key))
        p.hotkeys.push({ index: h.index, key: h.key, weight: limit(h.weight), hold: h.hold === true })
    }
  }
  return p
}

// Local-only profile groups, separated by source model and camera. The
// exported settings replace the local hardware identifier with a blank.
export class ProfileStore {
  model: string
  device: string
  shapeCount: number
  jointCount: number
  entries: Profile[] = []
  current: Profile
  key: string
  loaded = false
  constructor(model: string, device: string, shapeCount: number, joints: number) {
    this.model = model
    this.device = device
    this.shapeCount = shapeCount
    this.jointCount = joints
    this.key = 'oc.face-pro.v1.' + model + '.' + encodeURIComponent(device)
    let index = 0
    try {
      const stored = JSON.parse(localStorage.getItem(this.key) || 'null')
      if (stored?.profiles && Array.isArray(stored.profiles)) {
        for (const candidate of stored.profiles.slice(0, 30)) {
          try {
            this.entries.push(parseProfile(candidate, model, device, shapeCount, joints))
          } catch {
            /* Skip only the broken entry. */
          }
        }
        this.loaded = this.entries.length > 0
        if (isSlot(stored.selected, this.entries.length)) index = stored.selected
      }
    } catch {
      /* An unavailable store must not prevent a camera session. */
    }
    if (!this.entries.length) this.entries.push(newProfile(model, device, '使用者 1'))
    this.current = this.entries[index]
  }
  save() {
    localStorage.setItem(
      this.key,
      JSON.stringify({ profiles: this.entries, selected: this.entries.indexOf(this.current) }),
    )
    this.loaded = true
    return this.current
  }
  // Before permission, the device is known only as "default" / "environment".
  // Keep preflight edits when that alias first resolves, never when it switches
  // from one real camera to another. Existing profiles take precedence.
  identify(deviceId: string) {
    if (!deviceId || this.device === 'external' || this.device === 'id:' + deviceId) return this
    const actual = new ProfileStore(this.model, 'id:' + deviceId, this.shapeCount, this.jointCount)
    if (!actual.loaded && !this.device.startsWith('id:')) {
      actual.entries = this.entries
      for (const p of actual.entries) p.device = actual.device
      actual.current = this.current
    }
    return actual
  }
  select(index: number) {
    if (!this.entries[index]) throw Error('找不到這個設定檔')
    this.current = this.entries[index]
    return this.save()
  }
  rename(label: string) {
    label = label.trim()
    if (!validName(label)) throw Error('請輸入 1 至 32 字的名稱')
    if (this.entries.some((p) => p !== this.current && p.label === label)) throw Error('這個名稱已經使用')
    this.current.label = label
    return this.save()
  }
  remove() {
    this.entries.splice(this.entries.indexOf(this.current), 1)
    if (!this.entries.length) this.entries.push(newProfile(this.model, this.device, '使用者 1'))
    return this.select(0)
  }
  add(label: string, source?: unknown) {
    if (this.entries.length >= 30) throw Error('這部攝影機的個人設定已滿，請先移除不用的設定')
    const entry = source
      ? parseProfile(source, this.model, this.device, this.shapeCount, this.jointCount)
      : newProfile(this.model, this.device, label.trim())
    if (!validName(entry.label)) throw Error('請輸入設定檔名稱')
    if (this.entries.some((p) => p.label === entry.label)) throw Error('請改用其他設定檔名稱')
    this.entries.push(entry)
    return this.select(this.entries.length - 1)
  }
  export() {
    return JSON.stringify({ ...this.current, device: '' }, null, 2)
  }
}
