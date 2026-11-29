import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const uid = () => Math.random().toString(36).slice(2, 10)

const initialState = {
  // 是否完成開局角色創建
  onboarded: false,

  // 使用者（玩家）資料
  player: {
    name: '',
    gender: '',      // male / female / other
    age: 18,
    orientation: '', // straight / gay / bi / ace ...
    mbti: '',
    avatar: '🙂',
  },

  // AI 角色資料（對方）
  character: {
    name: '小夜',
    gender: 'female',
    avatar: '🌙',
    persona: '溫柔但有點黏人、偶爾傲嬌的女孩',
    blueCheck: true,
  },

  // 關係狀態
  relationship: {
    affinity: 20,      // 好感 0-100
    mood: 'normal',    // happy / normal / jealous / sad / angry
    jealousy: 0,       // 吃醋值 0-100
    streakDays: 1,
    firstMet: null,    // 初次互動時間戳
    blocked: false,
  },

  // 玩家當前活動狀態（取代「讀螢幕」）
  activity: { app: '', detail: '' }, // 例：app:'洛克王國' detail:'在打競技場'

  // 對話訊息列表
  messages: [
    // {id, from:'me'|'them', type:'text'|'transfer'|'redpacket'|'image'|'voice', text, amount, status, ts}
  ],

  // 微信轉帳/紅包 紀錄
  transactions: [
    // {id, kind:'transfer'|'redpacket', dir:'in'|'out', amount, note, ts, opened}
  ],
  recordAccess: false,        // 是否已取得查看對方紀錄的權限
  recordRequestPending: false,

  // X (推特) 貼文
  xposts: [
    // {id, author:'me'|'them'|name, avatar, name, blueCheck, text, ts, likes, likedByMe, likedByThem, image}
  ],

  // 朋友圈
  moments: [
    // {id, author, avatar, text, image, ts, likes:[], comments:[]}
  ],

  // 音樂庫
  tracks: [
    // {id, title, artist, src, kind:'audio'|'youtube'|'bilibili', cover}
  ],

  // 角色內心獨白 / 深夜日記
  diary: [
    // {id, ts, mood, text}
  ],

  // 成就徽章
  achievements: [], // [achievementId...]

  // 相簿（相機拍的照片 dataURL）
  photos: [],

  // 設定
  settings: {
    theme: 'default',
    aiProvider: 'mock', // mock / claude
    apiKey: '',
    apiBase: 'https://api.anthropic.com/v1/messages',
    model: 'claude-opus-4-8',
    proactive: true,    // 允許角色主動發訊息/打電話
  },

  // 調酒工坊
  cocktail: {
    unlockedRecipes: ['mojito'],
    activeRecipeId: 'mojito',
    ingredients: [],
    stage: 'idle',
    menuView: 'home',
    skillLevels: {},
    saveSlots: { slot1: null, slot2: null, slot3: null },
    lastMessage: '已進入調酒工坊',
  },

  // 來電狀態
  incomingCall: null, // {id, reason}

  // 通知紅點
  unread: {}, // {messages: 2, x: 1, moments: 0}
}

export const useStore = create(persist((set, get) => ({
  ...initialState,

  // ---- 開局 ----
  completeOnboard: (player, character) => set({
    onboarded: true,
    player,
    character: { ...get().character, ...character },
    relationship: { ...get().relationship, firstMet: Date.now() },
  }),

  resetAll: () => set({ ...initialState }),

  // ---- 設定 ----
  setSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),
  setActivity: (activity) => set({ activity }),

  // ---- 關係 ----
  adjustAffinity: (delta) => set((s) => ({
    relationship: { ...s.relationship, affinity: clamp(s.relationship.affinity + delta) },
  })),
  adjustJealousy: (delta) => set((s) => ({
    relationship: {
      ...s.relationship,
      jealousy: clamp(s.relationship.jealousy + delta),
      mood: clamp(s.relationship.jealousy + delta) > 50 ? 'jealous' : s.relationship.mood,
    },
  })),
  setMood: (mood) => set((s) => ({ relationship: { ...s.relationship, mood } })),
  setBlocked: (blocked) => set((s) => ({ relationship: { ...s.relationship, blocked } })),

  // ---- 訊息 ----
  addMessage: (msg) => set((s) => ({
    messages: [...s.messages, { id: uid(), ts: Date.now(), ...msg }],
  })),
  pushUnread: (key, n = 1) => set((s) => ({ unread: { ...s.unread, [key]: (s.unread[key] || 0) + n } })),
  clearUnread: (key) => set((s) => ({ unread: { ...s.unread, [key]: 0 } })),
  openRedpacket: (id) => set((s) => ({
    messages: s.messages.map((m) => m.id === id ? { ...m, status: 'opened' } : m),
  })),

  // ---- 轉帳紀錄 ----
  addTransaction: (tx) => set((s) => ({
    transactions: [{ id: uid(), ts: Date.now(), ...tx }, ...s.transactions],
  })),
  setRecordAccess: (v) => set({ recordAccess: v, recordRequestPending: false }),
  setRecordPending: (v) => set({ recordRequestPending: v }),

  // ---- X ----
  addXpost: (post) => set((s) => ({
    xposts: [{ id: uid(), ts: Date.now(), likes: 0, ...post }, ...s.xposts],
  })),
  toggleXlike: (id) => set((s) => ({
    xposts: s.xposts.map((p) => p.id === id
      ? { ...p, likedByMe: !p.likedByMe, likes: p.likes + (p.likedByMe ? -1 : 1) }
      : p),
  })),

  // ---- 朋友圈 ----
  addMoment: (m) => set((s) => ({
    moments: [{ id: uid(), ts: Date.now(), likes: [], comments: [], ...m }, ...s.moments],
  })),
  likeMoment: (id, who) => set((s) => ({
    moments: s.moments.map((m) => m.id === id
      ? { ...m, likes: m.likes.includes(who) ? m.likes.filter(x => x !== who) : [...m.likes, who] }
      : m),
  })),
  commentMoment: (id, c) => set((s) => ({
    moments: s.moments.map((m) => m.id === id ? { ...m, comments: [...m.comments, c] } : m),
  })),

  // ---- 音樂 ----
  addTrack: (t) => set((s) => ({ tracks: [{ id: uid(), ...t }, ...s.tracks] })),
  removeTrack: (id) => set((s) => ({ tracks: s.tracks.filter((t) => t.id !== id) })),

  // ---- 日記 ----
  addDiary: (d) => set((s) => ({ diary: [{ id: uid(), ts: Date.now(), ...d }, ...s.diary] })),

  // ---- 成就 ----
  unlockAchievement: (aid) => set((s) =>
    s.achievements.includes(aid) ? s : { achievements: [...s.achievements, aid] }),

  // ---- 相機 ----
  addPhoto: (dataUrl) => set((s) => ({ photos: [{ id: uid(), ts: Date.now(), src: dataUrl }, ...s.photos] })),

  // ---- 調酒工坊 ----
  setCocktailMenuView: (view) => set((s) => ({ cocktail: { ...s.cocktail, menuView: view } })),
  setCocktailActiveRecipe: (recipeId) => set((s) => ({
    cocktail: { ...s.cocktail, activeRecipeId: recipeId, ingredients: [], stage: 'idle', lastMessage: `切換到 ${recipeId}` },
  })),
  addCocktailIngredient: (ingredientId) => set((s) => ({
    cocktail: { ...s.cocktail, ingredients: [...s.cocktail.ingredients, ingredientId], stage: 'ready', lastMessage: `加入 ${ingredientId}` },
  })),
  resetCocktailIngredients: () => set((s) => ({
    cocktail: { ...s.cocktail, ingredients: [], stage: 'idle', lastMessage: '材料已重置' },
  })),
  setCocktailStage: (stage) => set((s) => ({ cocktail: { ...s.cocktail, stage } })),
  unlockCocktailRecipe: (recipeId) => set((s) => ({
    cocktail: s.cocktail.unlockedRecipes.includes(recipeId)
      ? s.cocktail
      : { ...s.cocktail, unlockedRecipes: [...s.cocktail.unlockedRecipes, recipeId] },
  })),
  saveCocktailSlot: (slotKey) => set((s) => ({
    cocktail: {
      ...s.cocktail,
      saveSlots: {
        ...s.cocktail.saveSlots,
        [slotKey]: {
          activeRecipeId: s.cocktail.activeRecipeId,
          ingredients: [...s.cocktail.ingredients],
          stage: s.cocktail.stage,
          unlockedRecipes: [...s.cocktail.unlockedRecipes],
          skillLevels: { ...s.cocktail.skillLevels },
          lastMessage: s.cocktail.lastMessage,
        },
      },
    },
  })),
  loadCocktailSlot: (slotKey) => set((s) => {
    const slot = s.cocktail.saveSlots[slotKey]
    if (!slot) return s
    return {
      cocktail: {
        ...s.cocktail,
        ...slot,
        saveSlots: s.cocktail.saveSlots,
        menuView: 'home',
      },
    }
  }),
  setCocktailSkillLevels: (skillLevels) => set((s) => ({ cocktail: { ...s.cocktail, skillLevels } })),
  setCocktailMessage: (message) => set((s) => ({ cocktail: { ...s.cocktail, lastMessage: message } })),

  // ---- 來電 ----
  setIncomingCall: (call) => set({ incomingCall: call }),
}), {
  name: 'ai-companion-store',
  version: 1,
}))

function clamp(v, lo = 0, hi = 100) { return Math.max(lo, Math.min(hi, v)) }
