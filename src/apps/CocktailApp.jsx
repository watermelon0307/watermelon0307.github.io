import { useMemo, useState } from 'react'
import { useStore } from '../store/useStore'
import { evaluateMix, getIngredientLabel, getIngredientOptions, getRecipeStatus, RECIPE_LIBRARY, applySkillProgress, createDefaultSkillState, getLevelLabel, getNextLevelXp } from '../cocktail/cocktailLogic'
import './cocktail.css'

const BUTTONS = [
  { key: 'start', label: '開始調酒' },
  { key: 'add', label: '確認加入' },
  { key: 'reset', label: '重置材料' },
  { key: 'shake', label: '開始搖盪' },
  { key: 'stop', label: '停止搖盪' },
  { key: 'pour', label: '倒入杯中' },
  { key: 'submit', label: '提交成品' },
  { key: 'menu', label: '返回菜單' },
]

export default function CocktailApp({ onBack }) {
  const cocktail = useStore((s) => s.cocktail)
  const { setCocktailMenuView, setCocktailActiveRecipe, addCocktailIngredient, resetCocktailIngredients, setCocktailStage, unlockCocktailRecipe, saveCocktailSlot, loadCocktailSlot, setCocktailSkillLevels, setCocktailMessage } = useStore()
  const [hovered, setHovered] = useState(null)
  const [draggedIngredient, setDraggedIngredient] = useState(null)
  const [notice, setNotice] = useState('歡迎來到調酒工坊')
  const relationship = useStore((s) => s.relationship)

  const recipe = RECIPE_LIBRARY[cocktail.activeRecipeId]
  const recipeStatus = getRecipeStatus(cocktail.activeRecipeId, { affinity: relationship.affinity, streakDays: relationship.streakDays, storyProgress: 0 })
  const skill = cocktail.skillLevels[cocktail.activeRecipeId] || createDefaultSkillState(cocktail.activeRecipeId)
  const usedIngredients = cocktail.ingredients
  const ingredientOptions = useMemo(() => getIngredientOptions(), [])

  const playTone = (freq = 520) => {
    if (typeof window === 'undefined') return
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.value = freq
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12)
    osc.start()
    osc.stop(ctx.currentTime + 0.12)
  }

  const handleIngredientAdd = (ingredientId) => {
    if (!recipeStatus.locked) {
      addCocktailIngredient(ingredientId)
      playTone(560 + usedIngredients.length * 30)
      setNotice(`加入 ${getIngredientLabel(ingredientId)}`)
      setCocktailMessage(`加入 ${getIngredientLabel(ingredientId)}`)
    } else {
      setNotice('此酒譜尚未解鎖')
    }
  }

  const handleAction = (key) => {
    playTone(440)
    if (key === 'start') {
      setCocktailMenuView('recipe')
      setCocktailStage('ready')
      setNotice('選擇材料後確認加入')
      setCocktailMessage('開始調酒')
    }
    if (key === 'add') {
      if (usedIngredients.length === 0) {
        setNotice('請先添加材料')
        return
      }
      const result = evaluateMix(usedIngredients, cocktail.activeRecipeId)
      if (result.success) {
        const nextSkill = applySkillProgress(skill, true)
        setCocktailSkillLevels({ ...cocktail.skillLevels, [cocktail.activeRecipeId]: nextSkill })
        setCocktailStage('finished')
        unlockCocktailRecipe(cocktail.activeRecipeId)
        setNotice(`完成 ${recipe?.name}`)
        setCocktailMessage(`成功調出 ${recipe?.name}`)
      } else {
        const nextSkill = applySkillProgress(skill, false)
        setCocktailSkillLevels({ ...cocktail.skillLevels, [cocktail.activeRecipeId]: nextSkill })
        setCocktailStage('failed')
        setNotice(`失敗：${result.reason}`)
        setCocktailMessage(`調酒失敗：${result.reason}`)
      }
    }
    if (key === 'reset') {
      resetCocktailIngredients()
      setNotice('材料已重置')
      setCocktailMessage('材料已重置')
    }
    if (key === 'shake') {
      setCocktailStage('shaking')
      setNotice('開始搖盪')
      setCocktailMessage('開始搖盪')
    }
    if (key === 'stop') {
      setCocktailStage('ready')
      setNotice('停止搖盪')
      setCocktailMessage('停止搖盪')
    }
    if (key === 'pour') {
      setCocktailStage('poured')
      setNotice('已倒入杯中')
      setCocktailMessage('已倒入杯中')
    }
    if (key === 'submit') {
      setCocktailStage('submitted')
      setNotice('成品已提交')
      setCocktailMessage('成品已提交')
    }
    if (key === 'menu') {
      setCocktailMenuView('pause')
      setCocktailStage('idle')
      setNotice('返回主選單')
      setCocktailMessage('返回主選單')
      onBack?.()
    }
  }

  const handleRecipeSelect = (recipeId) => {
    const status = getRecipeStatus(recipeId, { affinity: relationship.affinity, streakDays: relationship.streakDays, storyProgress: 0 })
    if (status.locked) {
      setNotice('此酒譜尚未解鎖')
      return
    }
    setCocktailActiveRecipe(recipeId)
    setCocktailMenuView('recipe')
    setNotice(`已選擇 ${RECIPE_LIBRARY[recipeId]?.name}`)
    setCocktailMessage(`切換到 ${RECIPE_LIBRARY[recipeId]?.name}`)
  }

  return (
    <div className="screen cocktail-app fade-in">
      <div className="appbar">
        <button className="back" onClick={() => { setCocktailMenuView('home'); onBack?.() }}>‹</button>
        <span>調酒工坊</span>
      </div>

      <div className="cocktail-shell">
        <div className="cocktail-card">
          <div className="cocktail-head">
            <div>
              <div className="eyebrow">M1 版本</div>
              <h2>{recipe?.name || '酒譜選單'}</h2>
            </div>
            <div className="pill">{recipeStatus.locked ? '未解鎖' : '可調製'}</div>
          </div>

          {cocktail.menuView === 'home' && (
            <div className="menu-stack">
              <button className="menu-item" onClick={() => setCocktailMenuView('recipe')}>酒譜選單</button>
              <button className="menu-item" onClick={() => setCocktailMenuView('save')}>存檔 / 讀檔</button>
              <button className="menu-item" onClick={() => setCocktailMenuView('settings')}>設定選單</button>
            </div>
          )}

          {cocktail.menuView === 'pause' && (
            <div className="menu-stack">
              <button className="menu-item" onClick={() => setCocktailMenuView('home')}>繼續調酒</button>
              <button className="menu-item" onClick={() => setCocktailMenuView('recipe')}>重新選酒譜</button>
              <button className="menu-item" onClick={() => setCocktailMenuView('save')}>存檔 / 讀檔</button>
            </div>
          )}

          {cocktail.menuView === 'recipe' && (
            <>
              <div className="recipe-list">
                {Object.entries(RECIPE_LIBRARY).map(([id, item]) => {
                  const status = getRecipeStatus(id, { affinity: relationship.affinity, streakDays: relationship.streakDays, storyProgress: 0 })
                  const active = cocktail.activeRecipeId === id
                  return (
                    <button key={id} className={`recipe-pill ${active ? 'active' : ''}`} onClick={() => handleRecipeSelect(id)}>
                      <span>{status.locked ? '???' : item.name}</span>
                      <small>{status.locked ? '未解鎖' : '可製作'}</small>
                    </button>
                  )
                })}
              </div>

              <div className="ingredients-panel">
                <div className="section-title">材料</div>
                <div className="ingredient-grid">
                  {ingredientOptions.map((item) => (
                    <button
                      key={item.id}
                      className="ingredient-chip"
                      draggable
                      onDragStart={() => setDraggedIngredient(item.id)}
                      onDragEnd={() => setDraggedIngredient(null)}
                      onClick={() => handleIngredientAdd(item.id)}
                      onMouseEnter={() => setHovered(item.id)}
                      onMouseLeave={() => setHovered(null)}
                    >
                      {getIngredientLabel(item.id)}
                      {hovered === item.id && <span className="chip-hint">加入</span>}
                    </button>
                  ))}
                </div>
                <div
                  className="mixing-zone"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    if (draggedIngredient) {
                      handleIngredientAdd(draggedIngredient)
                      setDraggedIngredient(null)
                      setNotice('材料已拖入量杯')
                    } else {
                      setNotice('請先拖動材料')
                    }
                  }}
                >
                  <strong>拖放到量杯</strong>
                  <span>{usedIngredients.length ? usedIngredients.map((item) => getIngredientLabel(item)).join(' · ') : '把材料拖到這裡'}</span>
                </div>
                <div className="selected-row">
                  <div className="section-title">已加入</div>
                  <div className="selected-list">{usedIngredients.length ? usedIngredients.map((item) => getIngredientLabel(item)).join(' · ') : '尚未添加'}</div>
                </div>
              </div>
            </>
          )}

          {cocktail.menuView === 'save' && (
            <div className="save-grid">
              {Object.keys(cocktail.saveSlots).map((slotKey) => (
                <div key={slotKey} className="save-card">
                  <strong>{slotKey}</strong>
                  <p>{cocktail.saveSlots[slotKey] ? '已有存檔' : '空'}</p>
                  <button onClick={() => saveCocktailSlot(slotKey)}>存檔</button>
                  <button onClick={() => loadCocktailSlot(slotKey)}>讀檔</button>
                </div>
              ))}
            </div>
          )}

          {cocktail.menuView === 'settings' && (
            <div className="settings-card">
              <p>{notice}</p>
              <p>熟練度：{getLevelLabel(skill.level)} Lv.{skill.level}</p>
              <p>經驗值：{skill.xp}/{getNextLevelXp(skill.level)}</p>
              <p>容錯率：{Math.round(skill.tolerance * 100)}%</p>
            </div>
          )}
        </div>

        <div className="action-strip">
          {BUTTONS.map((btn) => (
            <button key={btn.key} className="action-btn" onClick={() => handleAction(btn.key)}>{btn.label}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
