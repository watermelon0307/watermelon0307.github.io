export const RECIPE_LIBRARY = {
  mojito: {
    name: '莫吉托',
    ingredients: ['white_rum', 'mint', 'lime', 'syrup', 'soda', 'ice'],
    requiredOrder: ['white_rum', 'mint', 'lime', 'syrup', 'soda', 'ice'],
    unlock: { kind: 'always' },
  },
  grasshopper: {
    name: '草帽',
    ingredients: ['green_liqueur', 'cream'],
    requiredOrder: ['green_liqueur', 'cream'],
    unlock: { kind: 'affinity', min: 40 },
  },
}

export const INGREDIENT_META = {
  white_rum: { label: '白朗姆', type: 'spirit' },
  mint: { label: '薄荷', type: 'herb' },
  lime: { label: '萊姆', type: 'citrus' },
  syrup: { label: '糖漿', type: 'sweetener' },
  soda: { label: '蘇打水', type: 'mixer' },
  ice: { label: '冰塊', type: 'ice' },
  green_liqueur: { label: '綠酒', type: 'spirit' },
  cream: { label: '奶油', type: 'dairy' },
}

export function createDefaultSkillState(recipeId) {
  return {
    recipeId,
    level: 1,
    xp: 0,
    totalSuccess: 0,
    totalFailure: 0,
    tolerance: 0.8,
  }
}

export function getLevelLabel(level) {
  return ['新手', '熟悉', '穩定', '專精', '招牌酒'][level - 1] || '新手'
}

export function getNextLevelXp(level) {
  return [0, 40, 60, 90, 120][level - 1] || 120
}

export function evaluateMix(ingredients, recipeId) {
  const recipe = RECIPE_LIBRARY[recipeId]
  if (!recipe) {
    return { success: false, reason: '未知酒譜' }
  }

  const normalized = ingredients.map((item) => String(item))
  const missing = recipe.ingredients.filter((item) => !normalized.includes(item))
  const extra = normalized.filter((item) => !recipe.ingredients.includes(item))
  const orderOk = normalized.length === recipe.requiredOrder.length
    && normalized.every((item, index) => item === recipe.requiredOrder[index])

  if (missing.length) {
    return { success: false, reason: '材料缺失', missing }
  }
  if (extra.length) {
    return { success: false, reason: '材料多放', extra }
  }
  if (!orderOk) {
    return { success: false, reason: '順序不對', details: normalized }
  }

  return { success: true, reason: '完成', recipe: recipe.name }
}

export function getRecipeStatus(recipeId, state = {}) {
  const recipe = RECIPE_LIBRARY[recipeId]
  if (!recipe) {
    return { locked: true, label: '未解鎖' }
  }

  if (recipe.unlock.kind === 'always') {
    return { locked: false, label: '已解鎖' }
  }

  if (recipe.unlock.kind === 'affinity' && state.affinity >= recipe.unlock.min) {
    return { locked: false, label: '已解鎖' }
  }

  return { locked: true, label: '未解鎖' }
}

export function applySkillProgress(skill, success) {
  const next = { ...skill }
  next.totalSuccess += success ? 1 : 0
  next.totalFailure += success ? 0 : 1
  next.xp += success ? 25 : 8

  while (next.xp >= getNextLevelXp(next.level)) {
    next.level += 1
    next.tolerance = Math.min(0.95, next.tolerance + 0.05)
  }

  return next
}

export function getIngredientLabel(id) {
  return INGREDIENT_META[id]?.label || id
}

export function getIngredientOptions() {
  return Object.entries(INGREDIENT_META).map(([id, meta]) => ({ id, label: meta.label, type: meta.type }))
}
