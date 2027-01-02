#!/usr/bin/env node
/* 角色搜尋（ANGEL.NET 角色中心）的資料層與搜尋引擎：os/hub-data.js、os/hub-engine.js
   用法：node tools/hub-test/engine.test.mjs
   用自己捏的幾位角色（不讀真的資料），測：
   - 一句話解析：最好有／一定要／排除、性別看整句、「但」「不要」切開、MBTI、年齡範圍、找不到的關鍵字另外說
   - 排除一定排除（熱門也不能蓋過）、MUST 沒中就不列、評分只算有設的那幾組
   - 戀愛向：未滿 18 的使用者被擋下並說明；就算是成年使用者，未滿 18 的角色也不會出現在戀愛向的結果
   - AI 回來的 JSON 只收清單裡的值（亂寫的丟掉）
   - 相似角色、推薦、盲盒每天固定、隱藏角色要兩個標籤才解鎖、組合、熱搜 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const D = require('../../os/hub-data.js');
const E = require('../../os/hub-engine.js');

let pass = 0, fail = 0;
const ok = (cond, label, detail) => {
  if (cond) { pass++; console.log('  ✓ ' + label); }
  else { fail++; console.log('  ✗ ' + label + (detail === undefined ? '' : '\n      實際：' + JSON.stringify(detail).slice(0, 400))); }
};

/* ---------- 捏幾位角色 ---------- */
const mk = (id, o) => D.fromOfficial(Object.assign({ id, cat: 'urban', persona: '', personality: { rational: 50, humor: 50, empathy: 50, clingy: 50, candor: 50 } }, o));
const L = [
  mk('a', { name: '溫醫生', gender: '男', age: '29', occupation: '醫生', tags: { core: ['溫柔', '沉穩'] }, persona: '溫柔沉穩的外科醫生，話不多但很照顧人', personality: { rational: 70, humor: 30, empathy: 85, clingy: 20, candor: 50 } }),
  mk('b', { name: '黏黏', gender: '男', age: '24', occupation: '咖啡師', tags: { core: ['溫柔', '黏人'] }, persona: '溫柔又黏人的咖啡師，每天都想跟你聊天', personality: { rational: 30, humor: 60, empathy: 70, clingy: 95, candor: 60 } }),
  mk('c', { name: '冰山律師', gender: '男', age: '34', occupation: '律師', tags: { core: ['高冷', '理性'] }, persona: '冷淡理性的律師', mbti: 'INTJ', personality: { rational: 95, humor: 10, empathy: 30, clingy: 10, candor: 80 } }),
  mk('d', { name: '小晴', gender: '女', age: '26', occupation: '插畫家', tags: { core: ['溫柔', '開朗'] }, persona: '溫柔開朗的插畫家', personality: { rational: 40, humor: 75, empathy: 80, clingy: 40, candor: 55 } }),
  mk('e', { name: '少年', gender: '男', age: '16', occupation: '高中生', tags: { core: ['開朗', '溫柔'] }, persona: '開朗溫柔的高中生' }),
  mk('f', { name: '仙君', gender: '男', age: '500', cat: 'ancient', occupation: '仙人', tags: { core: ['高冷', '深情'] }, persona: '修仙界的高冷仙君，其實很深情' })
];
const names = (r) => r.map((x) => x.c.name);

// 詞表共用，角色資料每次重讀。截斷、否定、英文邊界與標籤來源都要保留。
ok(D.norm('  ＣＯＯＬ　\t温\n\n🍀 ') === 'cool 溫 🍀', '全形英數、簡繁、空白和表情符號');
const tagProbe = { id:'tag-check', name:'試讀', data:{ tagline:'ＣＯＯＬ!' } };
const firstProbe = D.fromMine(tagProbe);
ok(firstProbe.tags.includes('高冷') && firstProbe.tagWhy['高冷'] === 'cool', '英文關鍵字完整命中，說明保留原字詞');
tagProbe.data.tagline = 'cooler / schoolcool / 不是冰山';
ok(!D.fromMine(tagProbe).tags.includes('高冷'), '改過卡片後不沿用舊文字，否定詞和單字片段不命中');
tagProbe.data.tagline = '不高冷，但冷淡';
ok(D.fromMine(tagProbe).tagWhy['高冷'] === '冷淡', '跳過被否定的字詞，採用後面的有效說明');
tagProbe.data.tags = {core:['高冷']};
const ownTag = D.fromMine(tagProbe);
ok(!ownTag.tags.includes('高冷') && ownTag.allTags.includes('高冷'), '保留作者標籤，不重複推導');
ok(firstProbe.tagWhy['高冷'] === 'cool', '新卡片不覆寫舊卡片的索引內容');

const gameCard = (id, name, edition, editionTitle) => mk(id, {
  name, fan:true, source:{type:'game',work:'女神異聞錄'}, aliases:[edition], showcase:{edition,editionTitle}
});
const royal = gameCard('persona_ren','雨宮蓮','P5R','女神異聞錄 5 皇家版');
const golden = gameCard('persona_yu','鳴上悠','P4G','女神異聞錄 4 黃金版');
const gameIndex = [...L,royal,golden];
const singer = mk('miku', { name:'初音未來', fan:true, source:{type:'virtual',work:'虛擬歌手'} });
const player = gameCard('ichika','星乃一歌','PJSK','世界計畫 繽紛舞台！ feat. 初音未來');
const musicIndex = [singer, player];
const musicSearch = q => names(E.search(musicIndex,E.parse(q,{index:musicIndex,adult:false}))).join();
ok(musicSearch('初音未來')==='初音未來' && musicSearch('初音未來 星乃一歌')==='星乃一歌' &&
  musicSearch(player.editionTitle)==='星乃一歌','虛擬歌手優先於遊戲副標，保留版名和組合搜尋');
const gameSearch = q => names(E.search(gameIndex,E.parse(q,{index:gameIndex,adult:false}))).join();
ok(['女神異聞錄５皇家版','女神異聞錄 5 皇家版 雨宮蓮','雨宮蓮 P5R','皇家版 雨宮'].every(q => gameSearch(q)==='雨宮蓮'),
  '遊戲版本與角色交集不把女神解析成屬性');
ok(gameSearch('黃金版 雨宮蓮')==='' && gameSearch('黃金版 鳴上悠')==='鳴上悠','不同版名和人名不誤配');
const conflicting = E.parse('黃金版 雨宮蓮',{index:gameIndex,adult:false});
const corrected = E.remove(conflicting,{f:'terms',v:'黃金版'});
ok(!corrected.editionPair && names(E.search(gameIndex,corrected)).join()==='雨宮蓮','移除版名後按保留的人名搜尋');
ok(['女神異聞錄５皇家版','皇家版','女神異聞錄 5 皇家版','P5R'].every(q => E.termScore(royal,q)===92),
  '中文遊戲版名、縮寫及全形數字都能直接比對角色');
ok(E.termScore(royal,'黃金版')<92 && E.termScore(golden,'黃金版')===92 &&
  E.termScore(golden,'皇家版')<92 && E.termScore(royal,'雨宮蓮')===100, '同一系列仍分版本，姓名精確比對優先');

console.log('\n年齡標示與分組');
ok(['百里胖胖','漏洞百出','郎千秋','千年的故事','追尋永生'].every(persona => !mk('fan', {persona}).ageBand), '不從名字、性格或傳聞推算年齡');
ok(['千歲','長生不老','數百年','永生'].every(age => mk('fan', {age}).ageBand === 'ageless'), '明確填在年齡欄的長壽設定可搜尋');
ok(mk('fan', {age:'16',persona:'千百年傳說'}).ageBand === 'teen' && D.fanAge('fan','16') === '16 歲', '歲數以角色卡為準');
ok(D.fanAge('fan','約 25') === '約 25 歲' && D.fanAge('fan','16 歲') === '16 歲' && !D.fanAge('fan',''), '保留估算、單位及未知狀態');
const pastAge = mk('past', {fan:true,showcase:{ageNote:'生前 23 歲，影靈為少年外貌'}});
ok(D.fanAge('official_daki','13') === '人類時期 13 歲' && D.fanAge(pastAge.rid,pastAge.age,pastAge.ageNote) === '生前 23 歲，影靈為少年外貌', '生前歲數與現在外貌分開說明');
ok(!pastAge.ageBand && D.ageNum(pastAge.age) == null && D.fanAge('test','16','另一時期') === '16 歲','展示用年齡說明不參與分組，也不取代當前年齡');

console.log('\n一句話解析');
{
  const c = E.parse('溫柔但不要太黏人的男生', { adult: false });
  ok(c.should.tags.indexOf('溫柔') >= 0, '「溫柔」放進最好有', c.should);
  ok(c.not.tags.indexOf('黏人') >= 0, '「不要太黏人」放進排除（「但」「不要」有切開）', c.not);
  ok(c.must.gender.indexOf('男') >= 0, '「男生」看整句：一定要是男', c.must);
  const r = E.search(L, c);
  ok(r.length > 0 && r.every((x) => x.c.gender === '男'), '結果都是男生', names(r));
  ok(names(r).indexOf('黏黏') < 0, '黏人的那位被排除', names(r));
  ok(names(r)[0] === '溫醫生', '最符合的排第一', r.map((x) => x.c.name + ' ' + x.S));
  ok(r[0].why.indexOf('溫柔') >= 0, '推薦理由寫出對上的條件', r[0].why);
}
{
  const c = E.parse('INTJ', { adult: false });
  ok(c.should.mbti.indexOf('INTJ') >= 0 || c.must.mbti.indexOf('INTJ') >= 0, 'MBTI 被認出來', c);
  const r = E.search(L, c);
  ok(r.length && r[0].c.name === '冰山律師', '作者寫的 INTJ 排第一', names(r));
}
{
  const c = E.parse('25到35歲', { adult: false });
  ok(Array.isArray(c.age) && c.age[0] === 25 && c.age[1] === 35, '年齡範圍', c.age);
  const r = E.search(L, c);
  ok(r.length && r.every((x) => { const a = D.ageNum(x.c.age); return a >= 25 && a <= 35; }), '只留 25–35 歲', r.map((x) => x.c.name + x.c.age));
}
{
  const c = E.parse('醫生', { adult: false });
  const r = E.search(L, c);
  ok(r.length >= 1 && r[0].c.name === '溫醫生', '職業找得到', names(r));
}
{
  const c = E.parse('喵喵星人火箭', { adult: false });
  const r = E.search(L, c);
  ok(r.length === 0, '沒人對得上的關鍵字：不把全部角色列出來', names(r));
  ok((r.unmatched || []).length >= 1, '另外告訴使用者哪些詞找不到', r.unmatched);
}
{
  const c = E.parse('古代 仙俠', { adult: false });
  const r = E.search(L, c);
  ok(r.length >= 1 && r[0].c.name === '仙君', '世界觀：古代仙俠', names(r));
}

console.log('\n戀愛向與年齡');
{
  const c = E.parse('想找戀人', { adult: false });
  ok(c.blocked.length >= 1, '未滿 18 的使用者：戀愛向條件被擋下並說明', c.blocked);
  ok(c.must.rels.concat(c.should.rels).every((k) => !/lover|married|crush/.test(k)), '擋下的條件不會拿去搜', c);
  const ca = E.parse('想找戀人', { adult: true });
  ok(!ca.blocked.length, '成年使用者可以用戀愛向條件', ca.blocked);
  const r = E.search(L, ca);
  ok(names(r).indexOf('少年') < 0, '就算是成年使用者，未滿 18 的角色也不會出現在戀愛向結果', names(r));
}

console.log('\n排除一定排除、一定要沒中就不列');
{
  const c = E.blank();
  c.not.tags.push('高冷');
  const r = E.search(L, c, { boost: (x) => (x.name === '冰山律師' ? 999 : 0) });
  ok(names(r).indexOf('冰山律師') < 0 && names(r).indexOf('仙君') < 0, '加了熱門加分，被排除的還是不出現', names(r));
  const m = E.blank();
  m.must.tags.push('黏人');
  ok(names(E.search(L, m)).join() === '黏黏', '一定要「黏人」：只剩那一位', names(E.search(L, m)));
}
{
  const c = E.blank();
  c.should.tags.push('溫柔');
  const r = E.search(L, c);
  ok(r.every((x) => x.act.K === false && x.act.P === true), '只設了性格：關鍵字那組不算分', r[0] && r[0].act);
}

console.log('\nAI 回來的條件');
{
  const c = E.fromAI({ must: { gender: ['男'], tags: ['溫柔', '亂寫的標籤'] }, not: { tags: ['黏人'] }, should: { rels: ['lover'] }, traits: { active: 'high', bogus: 'x' }, dims: { empathy: [60, 100], nope: [1, 2] }, keywords: ['醫院'] }, { adult: false });
  ok(c.must.gender.join() === '男' && c.must.tags.join() === '溫柔', '只收清單裡的值', c.must);
  ok(c.not.tags.join() === '黏人', '排除收進來', c.not);
  ok(!c.should.rels.length && c.blocked.length === 1, '未滿 18：AI 給的戀愛向條件也擋下', { rels: c.should.rels, blocked: c.blocked });
  ok(c.traits.active === 'high' && !('bogus' in c.traits), '互動習慣只收認得的', c.traits);
  ok(c.dims.empathy && !c.dims.nope, '人格範圍只收認得的', c.dims);
  ok(c.terms.join() === '醫院', '關鍵字', c.terms);
  const p = E.aiPrompt('溫柔的醫生', null);
  ok(/只輸出 JSON/.test(p.system) && /溫柔的醫生/.test(p.prompt), '給模型的提示詞', p.prompt);
}

console.log('\n相似、推薦、盲盒、組合、熱搜');
{
  const s = E.similar(L, L[0], 3);
  ok(s.length === 3 && s.every((x) => x.c.id !== L[0].id), '相似角色不含自己', s.map((x) => x.c.name));
  const rc = E.recs(L, { favs: [L[0].id] });
  ok(rc && typeof rc === 'object' && Object.keys(rc).length >= 5, '推薦有好幾排', Object.keys(rc || {}));
  const day = Date.parse('2026-12-11T10:00:00+08:00');
  const b1 = E.blind(L, day), b2 = E.blind(L, day + 3600e3);
  ok(b1.mystery && b2.mystery && b1.mystery.id === b2.mystery.id, '盲盒同一天抽到同一位（不能一直重抽）', [b1.mystery && b1.mystery.name, b2.mystery && b2.mystery.name]);
  let dupDays = 0;
  for (let d = 0; d < 40; d++) { const b = E.blind(L, day + d * 86400e3), ids = [b.mystery, b.persona, b.world, b.newbie, b.hidden && b.hidden.c].filter(Boolean).map((c) => c.id); if (new Set(ids).size !== ids.length) dupDays++; }
  ok(dupDays === 0, '盲盒同一批五張不會抽到同一個人（連看 40 天）', dupDays);
  if (b1.hidden) {
    const lock = E.blank(); lock.should.tags.push(b1.hidden.key[0]);
    ok(!E.unlocks(lock, b1.hidden), '隱藏角色：只有一個標籤不會解鎖');
    lock.should.tags.push(b1.hidden.key[1]);
    ok(E.unlocks(lock, b1.hidden), '隱藏角色：兩個標籤同時在才解鎖');
  }
  const party = E.combos(L, 'party');
  ok(Array.isArray(party), '組合：小隊', party);
  const bd = E.boards([{ q: '溫柔', at: day - 1000, tags: ['溫柔'] }, { q: '溫柔', at: day - 2000, tags: ['溫柔'] }, { q: '古代', at: day - 5 * 864e5 }], L, day);
  ok(bd && bd.today && bd.today[0] && /溫柔/.test(JSON.stringify(bd.today[0])), '今天的熱搜是「溫柔」', bd && bd.today);
  const sg = E.suggest(L, '溫', ['溫柔醫生']);
  ok(sg.length >= 1, '打一個字就有建議', sg);
}

console.log('\n人設完整度與標籤來源');
{
  const full = mk('z', { name: '完整', gender: '女', age: '27', occupation: '記者', birthday: '3/14', tags: { core: ['開朗'] }, persona: '開朗的記者。'.repeat(20), background: '在海邊長大。'.repeat(20), appearance: '短髮', likes: ['咖啡'], dislikes: ['下雨'], opening: '嗨', speech: { catchphrases: ['真的假的'] } });
  ok(full.complete > L[4].complete, '寫得越完整，完整度越高', [full.complete, L[4].complete]);
  const g = mk('g', { name: '推測', tags: { core: ['溫柔'] }, persona: '很黏人，常常撒嬌' });
  ok(g.authorTags.indexOf('溫柔') >= 0 && g.allTags.indexOf('溫柔') >= 0, '作者寫的標籤留著（畫面標「官方／作者」）', g.allTags);
  ok(g.allTags.indexOf('黏人') >= 0 && g.authorTags.indexOf('黏人') < 0 && !!g.tagWhy['黏人'], '從設定推測的標籤有記下根據（畫面標「AI 推測」）', g.tagWhy);
}

console.log('\n' + (fail ? '✗ ' + fail + ' 項沒過，' : '✓ 全部通過，') + pass + ' 項通過');
process.exit(fail ? 1 : 0);
