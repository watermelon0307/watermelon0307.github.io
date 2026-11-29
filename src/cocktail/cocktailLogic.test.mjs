import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateMix, getRecipeStatus, getNextLevelXp, getLevelLabel, createDefaultSkillState, applySkillProgress } from './cocktailLogic.js'

test('evaluateMix reports unknown recipe', () => {
  const result = evaluateMix(['ice'], 'no_such_recipe')
  assert.equal(result.success, false)
  assert.equal(result.reason, '未知酒譜')
})

test('evaluateMix reports missing ingredients', () => {
  const result = evaluateMix(['white_rum', 'mint'], 'mojito')
  assert.equal(result.success, false)
  assert.equal(result.reason, '材料缺失')
  assert.deepEqual(result.missing, ['lime', 'syrup', 'soda', 'ice'])
})

test('evaluateMix reports extra ingredients', () => {
  const result = evaluateMix(['white_rum', 'mint', 'lime', 'syrup', 'soda', 'ice', 'cream'], 'mojito')
  assert.equal(result.success, false)
  assert.equal(result.reason, '材料多放')
  assert.deepEqual(result.extra, ['cream'])
})

test('evaluateMix reports wrong order', () => {
  const result = evaluateMix(['mint', 'white_rum', 'lime', 'syrup', 'soda', 'ice'], 'mojito')
  assert.equal(result.success, false)
  assert.equal(result.reason, '順序不對')
})

test('evaluateMix rejects duplicated required ingredients', () => {
  const result = evaluateMix(['white_rum', 'white_rum', 'mint', 'lime', 'syrup', 'soda', 'ice'], 'mojito')
  assert.equal(result.success, false)
  assert.equal(result.reason, '順序不對')
})

test('grasshopper unlocks at affinity 40', () => {
  assert.equal(getRecipeStatus('grasshopper', { affinity: 40 }).locked, false)
  assert.equal(getRecipeStatus('grasshopper', { affinity: 39 }).locked, true)
})

test('applySkillProgress awards xp and levels up', () => {
  let skill = createDefaultSkillState('mojito')
  skill = applySkillProgress(skill, true)
  assert.equal(skill.xp, 25)
  assert.equal(skill.level, 1)
  skill = applySkillProgress(skill, true)
  assert.equal(skill.xp, 50)
  assert.equal(skill.level, 2)
  assert.equal(skill.totalSuccess, 2)
  assert.ok(skill.tolerance > 0.8)
})

test('applySkillProgress records failures with smaller xp', () => {
  const skill = applySkillProgress(createDefaultSkillState('mojito'), false)
  assert.equal(skill.totalFailure, 1)
  assert.equal(skill.xp, 8)
})

test('mojito recipe succeeds when all required ingredients are added in order', () => {
  const result = evaluateMix(['white_rum', 'mint', 'lime', 'syrup', 'soda', 'ice'], 'mojito')
  assert.equal(result.success, true)
  assert.equal(result.reason, '完成')
})

test('recipe reports locked status when prerequisites are not met', () => {
  const status = getRecipeStatus('grasshopper', { affinity: 10, streakDays: 1, storyProgress: 0 })
  assert.equal(status.locked, true)
  assert.equal(status.label, '未解鎖')
})

test('skill state creates levels and xp thresholds', () => {
  const skill = createDefaultSkillState('mojito')
  assert.equal(skill.level, 1)
  assert.equal(skill.xp, 0)
  assert.equal(getLevelLabel(3), '穩定')
  assert.equal(getNextLevelXp(2), 60)
})
