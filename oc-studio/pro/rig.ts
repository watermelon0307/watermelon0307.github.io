import type { BoneRole, RigMap } from './types.ts'

export const roleNames: Record<BoneRole, string> = {
  head: '頭部',
  neck: '頸部',
  leftEye: '左眼球',
  rightEye: '右眼球',
  jaw: '下顎',
  chest: '胸腔',
  leftShoulder: '左肩',
  rightShoulder: '右肩',
}
const roles = Object.keys(roleNames) as BoneRole[]
const names: Record<BoneRole, string[]> = {
  head: ['head', '頭', '头', '頭部', '頭部骨骼'],
  neck: ['neck', 'neck1', 'neck01', '首', '脖子', '頸', '颈'],
  leftEye: ['lefteye', 'eyel', 'leye', 'lefteyeball', 'eyeballl', 'leyeball', '左目', '左眼', '左眼球'],
  rightEye: ['righteye', 'eyer', 'reye', 'righteyeball', 'eyeballr', 'reyeball', '右目', '右眼', '右眼球'],
  jaw: ['jaw', 'mandible', 'lowerjaw', 'jawbone', 'jawopen', '下顎', '下巴', 'あご', '顎', '下颌'],
  chest: ['chest', 'upperchest', 'spine2', 'spine02', 'spine1', 'spine', '胸部', '胸', '上半身2', '上半身'],
  leftShoulder: ['leftshoulder', 'shoulderl', 'lshoulder', 'leftclavicle', 'claviclel', '左肩'],
  rightShoulder: ['rightshoulder', 'shoulderr', 'rshoulder', 'rightclavicle', 'clavicler', '右肩'],
}
export const normalized = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s_.:\-/]/g, '')
    .replace(/^(?:mixamorig\d*|jbipc?|jadjc?|jsecc?|bip\d*|def|ccbase|armature|normalized)/, '')
export function scanRoles(joints: { name: string }[], overrides: RigMap = {}) {
  const clean = joints.map((j) => normalized(j.name))
  const auto: RigMap = {},
    mapped: RigMap = {}
  const used = new Set<number>()
  for (const key of roles) {
    const i = names[key].map((k) => clean.indexOf(k)).find((i) => i >= 0)
    if (i !== undefined) auto[key] = i
    const n = overrides[key]
    if (n != null && Number.isSafeInteger(n) && n >= 0 && joints[n] && !used.has(n)) {
      mapped[key] = n
      used.add(n)
    }
  }
  for (const key of roles) {
    const j = auto[key]
    if (j != null && !used.has(j) && overrides[key] === undefined) {
      mapped[key] = j
      used.add(j)
    }
  }
  return { auto, mapped }
}

export const compatibilityGroups: [string, string[], BoneRole[]][] = [
  ['頭部旋轉與位移', [], ['head']],
  ['頭頸連動', [], ['neck']],
  ['左眼眨眼', ['eyeBlinkLeft', 'blink'], []],
  ['右眼眨眼', ['eyeBlinkRight', 'blink'], []],
  [
    '左眼視線',
    ['lookUp', 'lookDown', 'lookLeft', 'lookRight', 'eyeLookInLeft', 'eyeLookOutLeft'],
    ['leftEye'],
  ],
  [
    '右眼視線',
    ['lookUp', 'lookDown', 'lookLeft', 'lookRight', 'eyeLookInRight', 'eyeLookOutRight'],
    ['rightEye'],
  ],
  ['左眉', ['browOuterUpLeft', 'browDownLeft', 'browUp', 'browDown'], []],
  ['右眉', ['browOuterUpRight', 'browDownRight', 'browUp', 'browDown'], []],
  ['左嘴角', ['mouthSmileLeft', 'mouthFrownLeft', 'smile', 'frown'], []],
  ['右嘴角', ['mouthSmileRight', 'mouthFrownRight', 'smile', 'frown'], []],
  ['張嘴與下顎', ['aa', 'jawOpen'], ['jaw']],
  ['下顎平移', ['jawLeft', 'jawRight', 'jawForward'], ['jaw']],
  ['嘟嘴', ['mouthPucker', 'mouthFunnel', 'ou', 'oh'], []],
  ['鼓腮與臉頰', ['cheekPuff', 'cheekSquintLeft', 'cheekSquintRight'], []],
  ['皺鼻', ['noseSneerRight', 'noseSneerLeft'], []],
  ['吐舌 · 外部訊號', ['tongueOut'], []],
  ['待機呼吸', [], ['chest']],
  ['肩膀連動', [], ['leftShoulder', 'rightShoulder']],
]
export function activeRoles(links: (string | undefined | null)[], map: RigMap) {
  const result = { ...map }
  for (const side of ['Left', 'Right']) {
    if (
      links.some(
        (k) => k && (/^look(?:Up|Down|Left|Right)$/.test(k) || (k.startsWith('eyeLook') && k.endsWith(side))),
      )
    )
      delete result[side === 'Left' ? 'leftEye' : 'rightEye']
  }
  return result
}
