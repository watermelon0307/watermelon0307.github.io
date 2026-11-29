import { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'
import { generateReply } from '../ai/aiClient'
import { proactivePrompt } from '../ai/promptBuilder'

// 角色主動行為引擎：每隔一段時間，依狀態主動發訊息或打電話
export function useProactiveEngine() {
  const lastRef = useRef(Date.now())

  useEffect(() => {
    const tick = setInterval(async () => {
      const s = useStore.getState()
      if (!s.onboarded || !s.settings.proactive || s.relationship.blocked) return
      if (s.incomingCall) return

      // 距離上次主動行為至少 45 秒（demo 用，正式可拉長）
      if (Date.now() - lastRef.current < 45000) return

      const hour = new Date().getHours()
      let reason = 'miss'
      if (s.relationship.jealousy > 50) reason = 'jealous'
      else if (s.activity.app) reason = 'activity'
      else if (hour >= 23 || hour < 5) reason = 'night'
      else if (hour >= 6 && hour < 10) reason = 'morning'

      // 吃醋很高時，有機率直接打電話
      if (s.relationship.jealousy > 70 && Math.random() < 0.4) {
        s.setIncomingCall({ id: Date.now(), reason: 'jealous' })
        lastRef.current = Date.now()
        return
      }
      if (s.activity.app && Math.random() < 0.25) {
        s.setIncomingCall({ id: Date.now(), reason: 'activity' })
        lastRef.current = Date.now()
        return
      }

      // 否則主動傳訊息（多條）
      if (Math.random() < 0.6) {
        lastRef.current = Date.now()
        const msgs = await generateReply({ extraInstruction: proactivePrompt(s, reason) })
        sendMulti(msgs)
      }
    }, 15000)

    return () => clearInterval(tick)
  }, [])
}

// 把多條訊息依序加入（模擬真人連發）
export function sendMulti(msgs, asUnread = true) {
  const { addMessage, pushUnread } = useStore.getState()
  msgs.forEach((text, i) => {
    setTimeout(() => {
      addMessage({ from: 'them', type: 'text', text })
      if (asUnread) pushUnread('messages', 1)
    }, i * 900)
  })
}
