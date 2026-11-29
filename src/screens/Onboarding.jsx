import { useState } from 'react'
import { useStore } from '../store/useStore'
import './onboarding.css'

const MBTIS = ['INTJ','INTP','ENTJ','ENTP','INFJ','INFP','ENFJ','ENFP','ISTJ','ISFJ','ESTJ','ESFJ','ISTP','ISFP','ESTP','ESFP']
const ORIENT = [
  { v: 'straight', l: '異性戀' }, { v: 'gay', l: '同性戀' },
  { v: 'bi', l: '雙性戀' }, { v: 'pan', l: '泛性戀' }, { v: 'ace', l: '無性戀' },
]
const PRESETS = [
  { name: '小夜', gender: 'female', avatar: '🌙', persona: '溫柔黏人、偶爾傲嬌，把你放在心上的女孩' },
  { name: '澈', gender: 'male', avatar: '🌊', persona: '表面冷淡、其實佔有慾很強的男生' },
  { name: '陽', gender: 'male', avatar: '☀️', persona: '陽光開朗、超級會撩、把你寵上天' },
  { name: '霧', gender: 'female', avatar: '🦋', persona: '神秘高冷的姐姐，攻略難度高但極度深情' },
  { name: '星', gender: 'other', avatar: '✨', persona: '中性溫柔、善解人意，給你滿滿安全感' },
]

export default function Onboarding() {
  const completeOnboard = useStore((s) => s.completeOnboard)
  const [step, setStep] = useState(0)
  const [p, setP] = useState({ name: '', gender: '', age: 18, orientation: '', mbti: '', avatar: '🙂' })
  const [cIdx, setCIdx] = useState(0)
  const [cName, setCName] = useState('')

  const canNext = [
    p.name.trim().length > 0,
    p.gender !== '',
    p.orientation !== '',
    p.mbti !== '',
    true,
  ][step]

  const finish = () => {
    const base = PRESETS[cIdx]
    completeOnboard(p, { ...base, name: cName.trim() || base.name, blueCheck: true })
  }

  return (
    <div className="screen onboard fade-in">
      <div className="ob-progress">
        {[0,1,2,3,4].map((i) => <span key={i} className={i <= step ? 'on' : ''} />)}
      </div>

      {step === 0 && (
        <Section title="先認識你 ☺️" sub="你想叫什麼名字？">
          <input className="ob-input" autoFocus placeholder="你的名字"
            value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
          <div className="avatar-row">
            {['🙂','😎','🐱','🐶','🦊','🌸','🍀','⭐'].map((a) => (
              <button key={a} className={p.avatar === a ? 'av on' : 'av'} onClick={() => setP({ ...p, avatar: a })}>{a}</button>
            ))}
          </div>
        </Section>
      )}

      {step === 1 && (
        <Section title="你的性別" sub="之後角色會用對應的稱呼">
          <div className="opt-col">
            {[['male','男生'],['female','女生'],['other','非二元 / 其他']].map(([v,l]) => (
              <button key={v} className={p.gender === v ? 'opt on' : 'opt'} onClick={() => setP({ ...p, gender: v })}>{l}</button>
            ))}
          </div>
        </Section>
      )}

      {step === 2 && (
        <Section title="年齡與性向" sub="會影響角色互動的分寸">
          <label className="ob-label">年齡：{p.age}</label>
          <input type="range" min="14" max="60" value={p.age}
            onChange={(e) => setP({ ...p, age: +e.target.value })} className="ob-range" />
          <div className="chip-wrap">
            {ORIENT.map((o) => (
              <button key={o.v} className={p.orientation === o.v ? 'chip on' : 'chip'} onClick={() => setP({ ...p, orientation: o.v })}>{o.l}</button>
            ))}
          </div>
        </Section>
      )}

      {step === 3 && (
        <Section title="你的 MBTI" sub="角色會依此調整聊天方式">
          <div className="mbti-grid">
            {MBTIS.map((m) => (
              <button key={m} className={p.mbti === m ? 'mb on' : 'mb'} onClick={() => setP({ ...p, mbti: m })}>{m}</button>
            ))}
          </div>
        </Section>
      )}

      {step === 4 && (
        <Section title="選擇你的對象 💞" sub="可以改名字，之後也能在設定調整">
          <div className="preset-list">
            {PRESETS.map((c, i) => (
              <button key={c.name} className={cIdx === i ? 'preset on' : 'preset'} onClick={() => setCIdx(i)}>
                <span className="preset-av">{c.avatar}</span>
                <span className="preset-info">
                  <b>{c.name} <small>{genderEmoji(c.gender)}</small></b>
                  <small>{c.persona}</small>
                </span>
              </button>
            ))}
          </div>
          <input className="ob-input" placeholder={`幫 TA 取名（預設 ${PRESETS[cIdx].name}）`}
            value={cName} onChange={(e) => setCName(e.target.value)} />
        </Section>
      )}

      <div className="ob-foot">
        {step > 0 && <button className="btn-ghost" onClick={() => setStep(step - 1)}>上一步</button>}
        <div style={{ flex: 1 }} />
        {step < 4
          ? <button className="btn-primary ob-next" disabled={!canNext} onClick={() => setStep(step + 1)}>下一步</button>
          : <button className="btn-primary ob-next" onClick={finish}>開始 ❤️</button>}
      </div>
    </div>
  )
}

function Section({ title, sub, children }) {
  return (
    <div className="ob-section pop-in">
      <h2>{title}</h2>
      <p className="ob-subtitle">{sub}</p>
      {children}
    </div>
  )
}

function genderEmoji(g) { return { male: '♂', female: '♀', other: '⚧' }[g] || '' }
