import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../../index.app.js', import.meta.url), 'utf8');
const validation = source.match(/function _E\(\) \{[\s\S]*?\n\}/)?.[0];
const tone = source.match(/function ywToneOk\(e, A\) \{[\s\S]*?\n\}/)?.[0];
assert.ok(validation, '找到角色關係驗證函式');
assert.ok(tone, '找到戀愛語氣判斷函式');

const context = {
  minor: false,
  kin: false,
  cnOk: true,
  ywKinOn: () => context.kin,
  ywMinorOn: () => context.minor,
  ywSchoolOn: (data) => !!data?.schoolLock,
  ywCnRomanceOk: () => context.cnOk,
  pi() { return true; },
  u7(relation) { return /女友|戀人|情人/.test(relation); },
  wi() { return 'romance'; },
};
vm.createContext(context);
vm.runInContext(`${validation}\n${tone}`, context);

assert.equal(vm.runInContext(`_E({ age: '', relation: '女友', growth: { enabled: true, track: 'romance' }, kind: 'custom' })`, context), null, '缺少年齡仍可建立戀愛角色');
assert.equal(vm.runInContext(`_E({ age: '16', relation: '女友', growth: { enabled: true, track: 'romance' }, kind: 'custom' })`, context), null, '角色年齡不再擋戀愛路線');
assert.equal(vm.runInContext(`ywToneOk({}, { kind: 'custom', data: { age: '', relation: '女友', growth: { enabled: true, track: 'romance' } } })`, context), true, '缺少年齡仍可使用戀愛語氣');
assert.equal(vm.runInContext(`ywToneOk({}, { kind: 'custom', data: { age: '16', relation: '女友', growth: { enabled: true, track: 'romance' } } })`, context), true, '角色年齡不再關閉戀愛語氣');
assert.equal(vm.runInContext(`ywToneOk({}, { kind: 'custom', data: { schoolLock: true, relation: '女友' } })`, context), false, '原作高中生保護仍生效');
context.minor = true;
assert.equal(vm.runInContext(`ywToneOk({}, { kind: 'custom', data: { relation: '女友' } })`, context), false, '帳號未成年保護仍生效');
context.minor = false;
context.kin = true;
assert.equal(vm.runInContext(`ywToneOk({}, { kind: 'custom', data: { relation: '女友' } })`, context), false, '親情設定保護仍生效');
context.kin = false;
context.cnOk = false;
assert.equal(vm.runInContext(`ywToneOk({}, { kind: 'custom', data: { relation: '女友' } })`, context), false, '國服實名規則仍生效');

console.log('8 項戀愛年齡行為測試全部通過');
