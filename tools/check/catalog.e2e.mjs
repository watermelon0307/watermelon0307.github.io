// 免登入公開頁。不啟動聊天應用、不提供帳號或儲存資料。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { checkCatalogRetry } from './catalog-retry.mjs';
const base = new URL('../../', import.meta.url);
const list = JSON.parse(readFileSync(new URL('roles/catalog.json', base)));
const worlds = JSON.parse(readFileSync(new URL('roles/worlds.json', base)));
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
const origin = 'https://warmth.test';
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({viewport: {width, height: 844}, serviceWorkers:'block'});
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const u = new URL(route.request().url());
      const file = u.pathname === '/roles/' ? '/roles/index.html' : u.pathname;
      if (u.origin !== origin || !/^\/(roles\/[\w.-]+|avatars\/[\w.-]+|docs\/characters-[a-z0-9_-]+\.md)$/.test(file)) {
        errors.push(file);
        return route.abort();
      }
      return route.fulfill({path:fileURLToPath(new URL('.' + file,base))});
    });
    const view = async (name, brief = false) => {
      await page.locator('dialog[open] #story h3').first().waitFor();
      assert.equal(await page.locator('#name').innerText(), name);
      const story = await page.locator('#story').innerText();
      assert.match(story, /故事背景[\s\S]+人格與內心/);
      assert.doesNotMatch(story, /日常短篇|二創短篇|｜二創故事/);
      if (brief) {
        assert.match(await page.locator('#bio').innerText(), /二創簡介/);
        assert.doesNotMatch(story, /防 OOC|systemExtra|voiceSamples/);
      } else assert.match(story, /防 OOC/);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth + 1));
    };
    const shot = async key => {
      if (process.env.CATALOG_SHOTS) await page.screenshot({ path:process.env.CATALOG_SHOTS + '/' + width + '-' + key + '.png' });
    };
    // 例行檢查採用下列具體情境。整批上架時可另跑全圖鑑，逐部打開每張卡。
    if (process.argv.includes('--all')) {
      let count = 0, images = 0, links = 0, ages = 0;
      await page.goto(origin + '/roles/');
      for (const book of new Set(list.map(c => c.book))) {
        const group = list.filter(c => c.book === book);
        await page.locator('a.series[href="?work=' + book + '"]').click();
        await page.waitForSelector('.card[href="#' + group[0].id + '"]');
        assert.deepEqual(await page.locator('.card h2').allTextContents(), group.map(c => c.name));
        assert.deepEqual(await page.locator('.card-age').allTextContents(), group.map(c => '年齡　' + (c.ageText || '本篇歲數待核對')));
        for (const c of group) {
          await page.locator('.card[href="#' + c.id + '"]').click();
          await view(c.name, c.brief);
          const actual = await page.evaluate(async () => {
            const pic = document.querySelector('#bio img');
            if (pic) await pic.decode();
            const text = document.querySelector('#story');
            const full = text.innerText;
            const ids = () => Array.from(document.querySelectorAll('#people a'), a => a.hash).join(',');
            const links = ids();
            document.querySelector('[data-read=story]').click();
            const excerpt = text.innerText;
            const onlyBackground = text.querySelectorAll('h3').length === 1 &&
              text.querySelector('h3').innerText === '故事背景' &&
              document.querySelector('#relations').hidden && !document.querySelector('#people a') &&
              excerpt.split('故事背景').slice(1).join('故事背景').trim() ===
                full.split('人格與內心')[0].split('故事背景').slice(1).join('故事背景').trim();
            document.querySelector('[data-read=all]').click();
            return {
              onlyBackground, restored: full === text.innerText && links === ids(),
              image: pic?.getAttribute('src') || '', age: document.querySelector('#bio .age').textContent,
              work: document.querySelector('.same-work').getAttribute('href'),
              people: Array.from(document.querySelectorAll('#people a'), a => [a.hash, a.querySelector('strong').textContent]),
              story: Array.from(document.querySelectorAll('#story a'), a => [a.hash, a.textContent])
            };
          });
          assert.equal(actual.work, '?work=' + book, c.name);
          assert(actual.onlyBackground && actual.restored, c.name+' 背景模式與還原');
          assert.equal(actual.image, c.avatar, c.name);
          assert.equal(actual.age, '年齡　' + (c.ageText || '本篇歲數待核對'), c.name);
          assert.deepEqual(actual.people, actual.story, c.name);
          assert.equal(new Set(actual.people.map(([id]) => id)).size, actual.people.length, c.name);
          if (c.brief) assert.equal(actual.people.length, 0, c.name);
          for (const [hash, name] of actual.people) {
            assert(group.some(t => t.id !== c.id && '#' + t.id === hash && t.name === name), c.name + ' → ' + name);
          }
          await page.locator('#back').click();
          await page.locator('dialog').waitFor({state:'hidden'});
          assert.equal(new URL(page.url()).search, '?work=' + book);
          count++;
          if (c.avatar) images++;
          if (c.ageText) ages++;
          links += actual.people.length;
        }
        await page.locator('#reset').click();
      }
      assert.equal(count, list.length);
      assert.deepEqual(errors, []);
      console.log(width + 'px 逐卡檢查及背景切換通過，共 ' + count + ' 位，' + images + ' 張圖，' + ages + ' 筆年齡或時期資料，' + links + ' 個人物連結');
      await page.close();
      continue;
    }
    await checkCatalogRetry(page, origin, shot);
    assert.deepEqual(errors, []);
    console.log(width+'px 清單及設定重試、分版查詢、只看背景、單張防劇透、快取與舊請求通過');
    const typeTab = type => page.locator('#media button[data-type="'+type+'"]');
    const ageList = group => group.map(c=>'年齡　'+(c.ageText || '本篇歲數待核對'));
    const games = list.filter(c=>c.edition);
    const gameNames = [...new Set(games.map(c=>c.title))];
    const showsByTitle = [...new Set(list.filter(c=>!c.edition && !c.virtual).map(c=>c.title))];
    const singerTitles = [...new Set(list.filter(c=>c.virtual).map(c=>c.title))];
    const combined = async (q, names) => {
      await page.locator('#query').fill(q);
      assert.deepEqual(await page.locator('.card h2').allTextContents(), names, q);
    };
    await page.goto(origin+'/roles/?type=game&q='+encodeURIComponent('P5R 雨宮蓮'));
    await page.waitForSelector('#media');
    assert.deepEqual(await page.locator('.card h2').allTextContents(), ['雨宮蓮']);
    await page.locator('.card img').evaluate(i=>i.decode());
    await shot('search-ren');
    for (const c of games) {
      await combined(c.edition+' '+c.name, [c.name]);
      const title=worlds[c.book][c.edition].name;
      assert.equal(c.editionTitle,title);
      await combined(title+' '+c.name, [c.name]);
    }
    await combined('女神異聞錄５皇家版', games.filter(c=>c.edition==='P5R').map(c=>c.name));
    await combined('再會了絕望學園 七海',['七海千秋']);
    await page.locator('.card img').evaluate(i=>i.decode());
    await shot('title-chiaki');
    await combined('黃金版 雨宮蓮',[]);
    assert.equal(new URL(page.url()).search,'?type=game');
    await combined('Ｐ５Ｒ　Joker  咖啡', ['雨宮蓮']);
    await combined('Persona 5', games.filter(c=>c.edition==='P5R').map(c=>c.name));
    await combined('P3 雨宮蓮', []);
    await combined('SDR2 遊戲高手',['七海千秋']);
    await page.locator('#guard').click();
    await combined('皇家版 雨宮蓮',['雨宮蓮']);
    await combined('SDR2 遊戲高手',[]);
    await combined('SDR2 Chiaki Nanami',['七海千秋']);
    await combined('彈丸論破 霧切',['霧切響子']);
    await combined('DRV3 偵探',[]);
    await page.locator('#guard').click();
    await combined('DRV3 偵探',['最原終一']);
    await page.locator('.card img').evaluate(i=>i.decode());
    await shot('search-shuichi');
    await combined('冰菓 折木',[]);
    await typeTab('anime').click();
    assert.match(await page.locator('#search-hint').innerText(),/冰菓 折木/);
    await combined('Hyouka  節能  折木',['折木奉太郎']);
    await combined('冰菓 高一',list.filter(c=>c.book==='hyouka').map(c=>c.name));
    await combined('氷菓 える',['千反田愛瑠']);
    await combined('Hotaro Oreki',['折木奉太郎']);
    await combined('古典社 圖書委員',['伊原摩耶花']);
    await page.locator('.card img').evaluate(i=>i.decode());
    await shot('search-ibara');
    await combined('古典社   不存在的查詢條件',[]);
    await page.locator('#query').fill('   ');
    assert.deepEqual(await page.locator('.series h2').allTextContents(),showsByTitle);
    console.log(width+'px 遊戲版號搭配姓名、作品、別名及標籤的交集與防劇透通過');
    await page.goto(origin+'/roles/?type=game&read=story');
    await page.waitForSelector('.series');
    assert.equal(await typeTab('game').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await page.locator('.series h2').allTextContents(),gameNames);
    assert.deepEqual((await page.locator('#work option').allTextContents()).slice(1),gameNames);
    await page.locator('.series img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
    await shot('games');
    await page.locator('.series[href*="work=persona"]').click();
    await page.waitForSelector('.card-age');
    assert.deepEqual(await page.locator('.card-age').allTextContents(),ageList(games.filter(c=>c.book==='persona')));
    await page.locator('#editions button').filter({hasText:'P5R'}).click();
    await page.reload();
    await page.waitForSelector('.card-age');
    assert.deepEqual(await page.locator('.card-age').allTextContents(),ageList(games.filter(c=>c.edition==='P5R')));
    assert.equal(await page.locator('#editions [aria-pressed=true]').innerText(),'P5R');
    await page.locator('.card img').evaluateAll(images=>Promise.all(images.map(i=>i.decode())));
    await shot('game-ages');
    await page.locator('a[href="#official_persona_ren"]').click();
    await page.waitForSelector('#story h3');
    assert.deepEqual(await page.locator('#story h3').allTextContents(),['故事背景']);
    assert.match(await page.locator('.same-work').getAttribute('href'),/type=game&read=story/);
    const sameEdition = page.locator('#bio .same-edition');
    assert.equal(await sameEdition.count(),1,'遊戲角色須提供同版清單');
    assert.equal(await sameEdition.getAttribute('href'),'?work=persona&type=game&read=story&edition=P5R');
    await page.locator('[data-read=all]').click();
    assert.doesNotMatch(await page.locator('.same-work').getAttribute('href'),/read=/);
    assert.equal(await sameEdition.getAttribute('href'),'?work=persona&type=game&edition=P5R');
    await page.locator('#back').click();
    await page.locator('#reader').waitFor({state:'hidden'});
    assert(!new URL(page.url()).searchParams.has('read'));
    assert.equal(new URL(page.url()).searchParams.get('edition'),'P5R');
    await page.goForward();
    await view('雨宮蓮');
    await page.goBack();
    await page.locator('#reader').waitFor({state:'hidden'});
    await page.locator('#guard').click();
    assert.equal(await page.locator('.card-age,.tags').count(),0);
    assert(!await page.locator('.card').evaluateAll(links=>links.some(l=>l.getAttribute('aria-label').includes('年齡'))));
    await page.locator('.card').first().click();
    await page.waitForSelector('#protected');
    assert.equal(await sameEdition.count(),0);
    await page.locator('#back').click();
    await page.locator('#reader').waitFor({state:'hidden'});
    await page.locator('#guard').click();
    await typeTab('anime').press('Enter');
    assert.deepEqual(await page.locator('.series h2').allTextContents(),showsByTitle);
    assert.equal(await page.locator('#work').inputValue(),'');
    assert(await page.locator('#editions').isHidden());
    assert.equal(new URL(page.url()).search,'?type=anime');
    await page.locator('#query').fill('千秋');
    assert.equal(await page.locator('a[href="#official_dr_chiaki"]').count(),0);
    await typeTab('game').click();
    assert.equal(await page.locator('a[href="#official_dr_chiaki"]').count(),1);
    await page.locator('#reset').click();
    await page.selectOption('#work','彈丸論破系列');
    await page.locator('#editions button').filter({hasText:'SDR2'}).click();
    assert.deepEqual(await page.locator('.card-age').allTextContents(),ageList(games.filter(c=>c.edition==='SDR2')));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await typeTab('').click();
    assert.equal(await page.locator('#editions [aria-pressed=true]').innerText(),'SDR2');
    await page.locator('#reset').click();
    assert.equal(await page.locator('.series').count(),gameNames.length+showsByTitle.length+singerTitles.length);
    await combined('初音未來',['初音未來']);
    await combined('初音未來 星乃一歌',['星乃一歌']);
    await page.locator('#reset').click();
    await typeTab('virtual').click();
    assert.deepEqual(await page.locator('.series h2').allTextContents(),singerTitles);
    await combined('初音未來',['初音未來']);
    await page.locator('#reset').click();
    await typeTab('').click();
    console.log(width+'px 動漫與遊戲分類、人物清單年齡、分類搜尋、回到全部、劇透與閱讀連結通過');
    await page.goto(origin + '/roles/#official_dali_libing');
    await view('李餅');
    assert.equal(await page.locator('#bio .age').innerText(),'年齡　本篇歲數待核對');
    await page.waitForFunction(() => document.querySelector('#bio img')?.naturalWidth > 0);
    await shot('libing');
    assert.equal(await page.locator('#relations').getAttribute('open'),null);
    await page.locator('#relations summary').click();
    assert.deepEqual(await page.locator('#people strong').allTextContents(),['陳拾','丘神紀','崔倍','阿里巴巴']);
    await page.locator('#people img').evaluateAll(images => Promise.all(images.map(i => i.decode())));
    await shot('relations');
    await page.locator('#people a').first().press('Enter');
    await view('陳拾');
    await page.locator('#story a').filter({hasText:'崔倍'}).click();
    await view('崔倍');
    await page.locator('#previous').click();
    await view('陳拾');
    assert.equal(await page.locator('#story a:focus').innerText(),'崔倍');
    await page.locator('#previous').click();
    await view('李餅');
    assert.equal(await page.locator('#people a:focus strong').innerText(),'陳拾');
    assert(await page.locator('#previous').isHidden());
    await page.getByRole('button', {name:'‹ 返回圖鑑'}).click();
    await page.locator('dialog').waitFor({state:'hidden'});
    assert.equal(new URL(page.url()).hash, '');
    assert((await page.locator('#total').innerText()).includes(list.length + ' 位角色'));
    const search = page.getByRole('searchbox');
    await page.waitForFunction(() => document.querySelector('.series img')?.naturalWidth > 0);
    const works = new Map(list.map(c => [c.book, c.title]));
    assert.equal(await page.locator('.series').count(), works.size);
    assert(await page.locator('#more').isHidden());
    for (const [key,title] of works) {
      const series = page.locator('a.series[href="?work=' + key + '"]');
      assert.equal(await series.locator('h2').innerText(), title);
      assert.equal(await series.locator('small').innerText(), list.filter(c => c.book === key).length + ' 位角色');
    }
    await shot('works');
    await page.locator('a.series[href="?work=dali"]').click();
    await page.waitForSelector('a[href="#official_dali_libing"]');
    assert.equal(await page.locator('.card').count(),5);
    assert.equal(await page.locator('#work').inputValue(),'大理寺日誌');
    await page.locator('#reset').click();
    assert.equal(new URL(page.url()).search, '');
    await search.fill('大理寺日誌');
    assert.equal(await page.locator('.card').count(), 5);
    await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('.card img'), i => { i.loading='eager';return i.decode(); })));
    await shot('work');
    await search.fill('邱神紀');
    await page.locator('.card').click();
    await view('丘神紀');
    await page.locator('#relations summary').click();
    await page.locator('#people a').click();
    await view('李餅');
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({state:'hidden'});
    assert.equal(await search.inputValue(),'邱神紀');
    await search.fill('哪吒');
    assert.equal(await page.locator('.card').count(),2);
    await page.selectOption('#work','非人哉');
    await page.locator('.card').click();
    await view('哪吒');
    for (const id of await page.locator('#people a').evaluateAll(links => links.map(a => a.hash.slice(1)))) {
      assert.equal(list.find(c => c.id === id).title,'非人哉');
    }
    await page.goBack();
    await page.locator('dialog').waitFor({state:'hidden'});
    await page.locator('#reset').click();
    await search.fill('a');
    assert.equal(await page.locator('.card').count(),20);
    await page.locator('#more').click();
    assert.equal(await page.locator('.card').count(),40);
    await search.fill('三鷹朝');
    await page.locator('.card').click();
    await view('三鷹朝');
    assert.equal(await page.locator('#bio img').count(),0);
    const samples = new Map([['kny','official_tanjiro'],['blackbutler','official_ciel'],['lingqi','official_lingqi_jinghua']]);
    samples.set('dr','official_dr_chiaki');
    samples.set('persona','official_persona_ren');
    const singleGames = {sekai:{PJSK:20}, genshin:{GENSHIN:14}, hsr:{HSR:13}, zzz:{ZZZ:8}, twst:{TWST:18}};
    for (const book of Object.keys(singleGames)) samples.set(book, list.find(c => c.book === book).id);
    samples.set(list[0].book, list[0].id);
    for (const [book, id] of samples) {
      const group = list.filter(c => c.book === book);
      const profile = group.find(c => c.id === id);
      await page.goto(origin + '/roles/#' + id);
      await view(profile.name, Boolean(profile.brief));
      if (profile.tags.includes('遊戲版')) {
        const story=await page.locator('#story').innerText();
        assert.match(story,/遊戲人物資料/);
        assert.doesNotMatch(story,/動畫人物資料/);
        if (book==='dr') {
          assert.equal(group.length,10);
          assert.match(story,/人工智慧觀察者/);
          assert.doesNotMatch(story,/雪染千紗/);
          await shot('chiaki');
        }
      }
      if (book === 'lingqi') assert.match(await page.locator('#bio .age').innerText(),/生前 23 歲，影靈為少年外貌/);
      if (profile.brief) {
        assert(await page.locator('#relations').isHidden());
        assert.equal(await page.locator('#story a').count(),0);
      }
      if (profile.avatar) await page.waitForFunction(() => document.querySelector('#bio img')?.naturalWidth > 0);
      if (book === 'lingqi') await shot('jinghua');
      await page.getByRole('link', {name:'查看同作 ' + group.length + ' 位角色 ›'}).click();
      await page.waitForSelector('a[href="#' + id + '"]');
      assert.equal(new URL(page.url()).searchParams.get('work'),book);
      assert.deepEqual(await page.locator('.card h2').allTextContents(),group.map(c => c.name));
      assert(await page.locator('#more').isHidden());
      if (book === 'lingqi' || book === 'dr' || book === 'persona' || book === list[0].book) {
        await page.evaluate(() => Promise.all(Array.from(document.querySelectorAll('.card img'), i => { i.loading='eager'; return i.decode(); })));
        await shot(book);
      }
      const editions = {...singleGames, dr:{DR1:4,SDR2:3,DRV3:3}, persona:{P3:2,P4G:1,P5R:6}}[book];
      if (editions) {
        if (singleGames[book]) {
          assert.deepEqual(await page.locator('#editions button').allTextContents(),Object.keys(editions));
          assert.equal(await page.locator('#editions [aria-pressed=true]').innerText(),profile.edition);
        }
        for (const [code,n] of Object.entries(editions)) {
          const members = group.filter(c => c.aliases.includes(code));
          assert.equal(members.length,n,code);
          await page.locator('#editions').getByRole('button',{name:code,exact:true}).click();
          assert.equal(new URL(page.url()).searchParams.get('edition'),code);
          await page.reload();
          await page.waitForSelector('.card');
          assert.equal(await page.locator('#editions [aria-pressed=true]').innerText(),code);
          assert.deepEqual(await page.locator('.card h2').allTextContents(),members.map(c=>c.name));
          const entry = worlds[book][code];
          assert((await page.locator('#count').innerText()).startsWith(entry.name+' · '+code+' · '));
          if (code==='DRV3'||code==='P5R') {
            await page.locator('.card img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
            await shot('title-'+code);
          }
          const summary = page.locator('#world summary');
          assert.equal(await page.locator('#world details[open]').count(),0);
          await summary.press('Enter');
          await page.locator('#world h2').waitFor();
          const content = await page.locator('#world').innerText();
          for (const text of [entry.name,entry.period,entry.place,entry.group,entry.event,entry.scope,...Object.keys(entry.terms)]) {
            assert(content.includes(text),code+' '+text);
          }
          assert.equal(await page.locator('#world a').getAttribute('href'),entry.source);
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if (code==='P5R' || code==='SDR2') {
            await page.locator('#world').evaluate(box=>box.scrollIntoView({block:'start'}));
            await shot('world-'+code);
            if (width===390) {
              await page.setViewportSize({width:320,height:720});
              assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
                getComputedStyle(document.querySelector('#world .terms')).display==='block'));
              await page.setViewportSize({width,height:844});
            }
          }
          await summary.click();
          await page.locator('.card').first().click();
          await view(members[0].name);
          assert.equal(await page.locator('#bio .edition-link').getAttribute('href'),origin+'/roles/?work='+book+'&edition='+code+'&world=1');
          await page.keyboard.press('Escape');
          await page.locator('dialog').waitFor({state:'hidden'});
          assert.equal(await page.locator('.card').count(),n);
        }
        if (!singleGames[book]) {
          await page.locator('#editions').getByRole('button',{name:'全部',exact:true}).click();
          assert.equal(await page.locator('#world details').count(),0);
          assert.equal(await page.locator('.card').count(),group.length);
          assert(!new URL(page.url()).searchParams.has('edition'));
        }
        if (book==='persona') {
          for (const [q,n] of [['Persona 5',6],['Persona 4',1],['Persona 3',2]]) {
            await search.fill(q);
            assert.equal(await page.locator('.card').count(),n);
          }
        }
      } else assert(await page.locator('#editions').isHidden());
      await page.locator('#reset').click();
      assert(await page.locator('#editions').isHidden());
      assert.equal(await page.locator('.series').count(),works.size);
    }
    for (const [id, name, age] of [
      ['official_dinghai_chenxing','陳星','16 歲'],
      ['official_lxh_wuxian','無限','437 歲'],
      ['official_lxh_nezha','哪吒','本篇歲數待核對'],
      ['official_feiren_nezha','哪吒','三千多歲，本作以小學生的樣貌生活'],
      ['official_sseven_thirteen','梅花十三','人物條目列 17 歲，未標明對應季度'],
      ['official_btr_hitori','後藤一里','秀華高中一年級，秋季文化祭時約 15 歲（依學年與生日推算）'],
      ['official_btr_kikuri','廣井菊里','人物資料列 25 至 27 歲，動畫文化祭當年的確切歲數未明'],
      ['official_hgsn_yoshiki','辻中佳紀','高中二年級，夏季約 16 至 17 歲（依學年推算）'],
      ['official_hgsn_hikaru','忌堂光','以高二學生的外貌生活，約半年前回村，實際存在時間未明'],
      ['official_keion_yui','平澤唯','高三畢業典禮時約 18 歲（依學年與生日推算）'],
      ['official_keion_azusa','中野梓','學姊畢業時為高二，約 17 歲（依學年與生日推算）'],
      ['official_knw_taki','立花瀧','作品條目列 2016 年的瀧為 17 歲，當時高二'],
      ['official_knw_mitsuha','宮水三葉','作品條目列 2013 年的三葉為 17 歲，當時高二'],
      ['official_tnk_hodaka','森嶋帆高','高一的夏天，作品條目列 16 歲'],
      ['official_tnk_hina','天野陽菜','初遇時 14 歲，這個夏天將滿 15 歲（依作品條目）'],
      ['official_szm_suzume','岩戶鈴芽','17 歲'],
      ['official_szm_sota','宗像草太','東京的大學生，準備教師甄試，確切歲數未確認'],
      ['official_szm_daijin','大臣','以白貓姿態現身的要石，存在年數未明'],
      ['official_spirited_chihiro','荻野千尋','10 歲'],
      ['official_spirited_haku','白龍','外表約 12 歲，白龍的實齡未明'],
      ['official_spirited_kaonashi','無臉男','身世及存在年數未明，沒有可換算的人類年齡'],
      ['official_haikyu_hinata','日向翔陽','高一，春高全國賽一月時約 16 歲（依學年與生日推算）'],
      ['official_haikyu_kageyama','影山飛雄','高一，春高全國賽一月時約 16 歲（依學年與生日推算）'],
      ['official_haikyu_tsukishima','月島螢','高一，春高全國賽一月時約 16 歲（依學年與生日推算）'],
      ['official_haikyu_yamaguchi','山口忠','高一，春高全國賽一月時約 16 歲（依學年與生日推算）'],
      ['official_haikyu_oikawa','及川徹','高三，春高全國賽一月時約 18 歲（依學年與生日推算）'],
      ['official_haikyu_iwaizumi','岩泉一','高三，春高全國賽一月時約 18 歲（依學年與生日推算）'],
      ['official_haikyu_kenma','孤爪研磨','高二，春高全國賽一月時約 17 歲（依學年與生日推算）'],
      ['official_haikyu_kuroo','黑尾鐵朗','高三，春高全國賽一月時約 18 歲（依學年與生日推算）'],
      ['official_haikyu_bokuto','木兔光太郎','高三，春高全國賽一月時約 18 歲（依學年與生日推算）'],
      ['official_haikyu_akaashi','赤葦京治','高二，春高全國賽一月時約 17 歲（依學年與生日推算）'],
      ['official_haikyu_atsumu','宮侑','高二，春高全國賽一月時約 17 歲（依學年與生日推算）'],
      ['official_haikyu_osamu','宮治','高二，春高全國賽一月時約 17 歲（依學年與生日推算）'],
      ['official_haikyu_kita','北信介','高三，春高全國賽一月時約 18 歲（依學年與生日推算）'],
      ['official_haikyu_ushijima','牛島若利','高三，春高全國賽一月時約 18 歲（依學年與生日推算）'],
      ['official_haikyu_tendou','天童覺','高三，春高全國賽一月時約 18 歲（依學年與生日推算）'],
      ['official_madoka_madoka','鹿目圓','見瀧原中學二年級，約 13 至 14 歲（依學年推算）'],
      ['official_madoka_homura','曉美焰','中二轉學生，外表約 13 至 14 歲，另有反覆經歷的時間'],
      ['official_madoka_mami','巴麻美','見瀧原中學三年級，約 14 至 15 歲（依學年推算）'],
      ['official_madoka_sayaka','美樹沙耶香','與小圓同班，約 13 至 14 歲（依學年推算）'],
      ['official_madoka_kyoko','佐倉杏子','從鄰鎮來的少女，當期歲數與就學狀況未明'],
      ['official_madoka_kyubey','丘比','非人類，無可對照的人類歲數'],
      ['official_violet_violet','薇爾莉特','電視動畫初登場推定約 14 歲，出生年月不詳'],
      ['official_violet_gilbert','基爾伯特','人物資料列 29 歲，戰時回憶跨年，當幕未明說'],
      ['official_violet_claudia','克勞迪亞','人物資料列 31 歲，電視版當期未明說'],
      ['official_violet_cattleya','嘉德麗雅','戰後已任資深代筆人，電視版未明示歲數'],
      ['official_violet_benedict','貝內迪克特','戰後任職的青年郵差，電視版未明示歲數'],
      ['official_kusuri_maomao','貓貓','故事開篇 17 歲，第 29 集未重報歲數'],
      ['official_kusuri_jinshi','壬氏','登場時對外自稱 24 歲，實齡另有隱情'],
      ['official_kusuri_gaoshun','高順','約 36 至 37 歲（中日人物資料所列歲數有別）'],
      ['official_kusuri_gyokuyou','玉葉妃','故事開篇 19 歲，第 29 集未重報歲數'],
      ['official_kusuri_lihua','梨花妃','原作人物資料列 23 歲，動畫當期未另確認'],
      ['official_kusuri_xiaolan','小蘭','原作初期約 14 歲，仍在後宮服役'],
      ['official_kusuri_shisui','子翠','約 17 歲（依原作人物資料，當期未自述）'],
      ['official_kusuri_lakan','羅漢','成年，貓貓的父輩，確切歲數待核對'],
      ['official_oshi_ai','星野愛','20 歲'],
      ['official_oshi_aqua','星野阿奎亞','高一，約 15 至 16 歲（依第一季學年推算）'],
      ['official_oshi_ruby','星野露比','高一，約 15 至 16 歲（依第一季學年推算）'],
      ['official_oshi_kana','有馬佳奈','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_oshi_akane','黑川茜','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_oshi_memcho','MEM啾','25 歲'],
      ['official_gotoubun_futaro','上杉風太郎','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_gotoubun_ichika','中野一花','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_gotoubun_nino','中野二乃','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_gotoubun_miku','中野三玖','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_gotoubun_yotsuba','中野四葉','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_gotoubun_itsuki','中野五月','高二，約 16 至 17 歲（依第一季學年推算）'],
      ['official_aobuta_sakuta','梓川咲太','高二，八月約 17 歲（依學年與生日推算）'],
      ['official_aobuta_mai','櫻島麻衣','高三，八月約 17 歲（依學年與生日推算）'],
      ['official_aobuta_shoko','牧之原翔子','國一，八月約 13 歲（依學年與生日推算，限雨中遇見的翔子）'],
      ['official_aobuta_tomoe','古賀朋繪','高一，八月約 16 歲（依學年與生日推算）'],
      ['official_aobuta_rio','雙葉理央','高二，八月約 16 歲（依學年與生日推算）'],
      ['official_horimiya_hori','堀京子','高三，三月畢業時約 17 至 18 歲（依學年推算，生日待核對）'],
      ['official_horimiya_miyamura','宮村伊澄','高三，三月畢業時約 17 至 18 歲（依學年推算，生日待核對）'],
      ['official_horimiya_ishikawa','石川透','高三，三月畢業時約 17 至 18 歲（依學年推算，生日待核對）'],
      ['official_horimiya_yoshikawa','吉川由紀','高三，三月畢業時約 17 至 18 歲（依學年推算，生日待核對）'],
      ['official_horimiya_sengoku','仙石翔','高三，三月畢業時約 17 至 18 歲（依學年推算，生日待核對）'],
      ['official_horimiya_ayasaki','綾崎禮美','高三，三月畢業時約 17 至 18 歲（依學年推算，生日待核對）'],
      ['official_hyouka_oreki','折木奉太郎','高一，約 15 至 16 歲（文化祭時依學年推算，生日待核對）'],
      ['official_hyouka_chitanda','千反田愛瑠','高一，約 15 至 16 歲（文化祭時依學年推算，生日待核對）'],
      ['official_hyouka_fukube','福部里志','高一，約 15 至 16 歲（文化祭時依學年推算，生日待核對）'],
      ['official_hyouka_ibara','伊原摩耶花','高一，約 15 至 16 歲（文化祭時依學年推算，生日待核對）'],
      ['official_takagi_takagisan','高木','國一，約 12 至 13 歲（依入學學年推算，生日未明）'],
      ['official_takagi_nishikata','西片','國一，約 12 至 13 歲（依入學學年推算，生日未明）'],
      ['official_komi_shouko','古見硝子','15 歲（高一秋季，12 月 25 日生，依學年推算）'],
      ['official_komi_hitohito','只野仁人','15 至 16 歲（高一，9 月 29 日滿 16 歲，依學年推算）'],
      ['official_komi_najimi','長名馴染','15 歲（高一秋季，4 月 1 日生，依日本學年推算）'],
      ['official_kaguya_shinomiya','四宮輝夜','16 歲（高二秋季，1 月 1 日生，依學年推算）'],
      ['official_kaguya_miyuki','白銀御行','17 歲（高二秋季，已過 9 月 9 日生日，依學年推算）'],
      ['official_kaguya_chika','藤原千花','16 歲（高二秋季，3 月 3 日生，依學年推算）'],
      ['official_kaguya_ishigami','石上優','15 歲（高一秋季，3 月 3 日生，依學年推算）'],
      ['official_kaguya_hayasaka','早坂愛','約 17 歲（高二秋季，按公稱生日 4 月 2 日推算）'],
      ['official_kaguya_miko','伊井野御子','16 歲（高一秋季，已過 5 月 5 日生日，依學年推算）'],
      ['official_boku_kyotaro','市川京太郎','13 歲（國二新年，3 月 26 日生，依學年推算）'],
      ['official_boku_anna','山田杏奈','14 歲（國二新年，9 月 10 日生，依學年推算）'],
      ['official_kimiuso_kosei','有馬公生','14 歲'],
      ['official_kimiuso_kaori','宮園薰','國三春天與公生相識時 14 歲，7 月 4 日滿 15 歲（依生日推算）'],
      ['official_kimiuso_tsubaki','澤部椿','國三，5 月 19 日前 14 歲，生日後 15 歲（依學年推算）'],
      ['official_kimiuso_watari','渡亮太','國三，4 月 14 日前 14 歲，生日後 15 歲（依學年推算）'],
      ['official_koe_shoya','石田將也','高中三年級，約 17 至 18 歲（依學年推算）'],
      ['official_koe_shoko','西宮硝子','高中三年級，約 17 至 18 歲（依學年推算）'],
      ['official_koe_yuzuru','西宮結絃','國中生，約 14 至 15 歲（依與姊姊的年齡差推算）'],
      ['official_howl_howl','霍爾','日文電影作品條目列 27 歲，官網未列實齡'],
      ['official_howl_sophie','蘇菲','18 歲，受詛咒後一度呈現約 90 歲的外貌'],
      ['official_howl_calcifer','卡西法','火焰惡魔，存續時間未明'],
      ['official_kavatar_yexiu','葉修','原著開篇 25 歲，本卡取動畫第八賽季退役後'],
      ['official_foxmatch_honghong','塗山紅紅','人物條目列 600 歲以上，未標明月紅篇回憶當時的歲數'],
      ['official_mdzs_wangji','藍忘機','6 歲時母親離世，完結篇的歲數未明'],
      ['official_lxh_fengxi','風息','第一部電影時約兩百多歲，本人也記不清確切歲數'],
      ['official_sngx_wuxin','無心','5 歲成為質子，依十二年之約推算，第一季末約 17 歲'],
      ['official_hsl_shio','神戶鹽','8 歲'],
      ['official_dn_light','夜神月','18 歲（動畫第 15 話推算）'],
      ['official_jjk_nobara','釘崎野薔薇','初到東京時 15 歲，當年 8 月 7 日才滿 16 歲（依生日推算）'],
      ['official_jjk_toji','伏黑甚爾','2006 年懷玉篇時已是伏黑惠的父親，出生年份未明'],
      ['official_aot_hange','漢吉','850 年時任調查兵團分隊長，確切歲數未明'],
      ['official_csm_aki','早川秋','比電次早 3 年進入公安，確切年齡未明'],
      ['official_kami_mizuki','瑞希','以少年外貌現身的白蛇神使，實際年歲未明'],
      ['official_aod_eddie','艾迪','地下四樓的少年，與 13 歲的瑞吉兒年紀相近，確切歲數未明'],
      ['official_yiren_baobao','馮寶寶','外貌約 18 歲，實際歲數不明'],
      ['official_baiyao_moya','磨牙','小說出場描寫約 6 至 7 歲，動畫本篇歲數待核對'],
      ['official_vein','Vein','約 25 歲'],
      ['official_doma','童磨','約 20 歲時從人類變成鬼，本篇實齡未明'],
      ['official_muzan','鬼舞辻無慘','生於平安時代，至大正時代已超過千歲'],
      ['official_snake','斯內克','1871 年 3 月 15 日生，1889 年約 17 至 18 歲（依漫畫日期推算）'],
      ['official_undertaker','葬儀屋','離開死神派遣協會已有數十年，確切歲數未明'],
      ['official_daki','墮姬','人類時期 13 歲']
    ]) {
      await page.goto(origin + '/roles/#' + id);
      await view(name,Boolean(list.find(c => c.id === id).brief));
      assert.equal(await page.locator('#bio .age').innerText(),'年齡　' + age);
      const profile = (await page.locator('#story').innerText()).split('故事背景')[0];
      assert(!profile.split(/[\n·]/).some(field => field.trim() === age), name + ' 年齡重複');
      if (name === '漢吉') assert.match(profile, /分隊長[\s\S]*生日 9 月 5 日 · 身高 170 公分 · 日語配音 朴璐美/);
      if (name === '釘崎野薔薇') assert.match(profile, /一年級生[\s\S]*生日 8 月 7 日 · 日語配音 瀬戸麻沙美/);
      if (name === '早川秋') assert.match(profile, /電次的前輩[\s\S]*日語配音 坂田将吾/);
      if (name === '陳星') await shot('age');
      if (name === '無限') await shot('wuxian');
      if (name === '無心') await shot('estimate');
      if (name === '夜神月') await shot('period');
      if (name === '早川秋') await shot('aki');
      if (name === '釘崎野薔薇') await shot('nobara');
      if (name === '童磨') await shot('doma');
      if (name === '葉修') await shot('yexiu');
      if (name === '梅花十三') await shot('thirteen');
      if (name === '後藤一里') {
        await page.locator('[data-read=story]').click();
        assert.match(await page.locator('#story').innerText(), /颱風夜[\s\S]+秀華文化祭[\s\S]+滑音/);
        assert.doesNotMatch(await page.locator('#story').innerText(), /自我介紹|情境反應|演繹|說話風格/);
        await shot('hitori');
        await page.locator('[data-read=all]').click();
      }
      if (name === '斯內克') await shot('snake');
      if (name === '中野梓') {
        await page.locator('[data-read=story]').click();
        const text = await page.locator('#story').innerText();
        assert.match(text,/迎新演奏[\s\S]*二年級[\s\S]*畢業當天[\s\S]*天使にふれたよ！/);
        assert.doesNotMatch(text,/二創語氣|對話示例|角色演繹|說話風格|防 OOC|大學篇|就任部長/);
        await shot('azusa');
        await page.locator('[data-read=all]').click();
      }
      if (name === '忌堂光') {
        await page.locator('[data-read=story]').click();
        const text = await page.locator('#story').innerText();
        assert.match(text,/忌堂光本人[\s\S]*山裡的另一個存在[\s\S]*ヒカル[\s\S]*暮林/);
        assert.doesNotMatch(text,/二創語氣|對話示例|角色演繹|說話風格|防 OOC/);
        await shot('hikaru');
        await page.locator('[data-read=all]').click();
      }
      await page.locator('#back').click();
    }
    const guard = page.locator('#guard');
    const direct = origin + '/roles/?work=dr&edition=SDR2&world=1';
    let worldLoads=0;
    await page.route('**/roles/worlds.json', route => ++worldLoads===1 ? route.fulfill({status:503,body:''}) : route.fallback());
    await page.goto(direct);
    await page.getByRole('button',{name:'重試',exact:true}).click();
    await page.locator('#world h2').waitFor();
    assert.equal(worldLoads,2);
    assert.equal(await page.locator('#world h2').innerText(),worlds.dr.SDR2.name);
    await guard.click();
    assert.equal(await page.locator('#world').textContent(),'');
    await page.reload();
    await page.waitForSelector('.card');
    assert.equal(worldLoads,2);
    assert.equal(await page.locator('#world details').count(),0);
    await guard.click();
    await page.locator('#world summary').click();
    await page.locator('#world h2').waitFor();
    assert.equal(worldLoads,3);
    await page.locator('#editions button').filter({hasText:'DRV3'}).click();
    assert.equal(await page.locator('#world details[open]').count(),0);
    assert(!new URL(page.url()).searchParams.has('world'));
    assert(!((await page.locator('#world').textContent()).includes(worlds.dr.SDR2.name)));
    await page.locator('#reset').click();
    console.log(width+'px 各遊戲版本的世界觀、直連、來源、重試與劇透保護通過');
    const shows = Object.entries(worlds).filter(([, entry]) => entry.anime);
    for (const book of new Set(list.filter(c=>!c.edition).map(c=>c.book))) {
      assert(worlds[book]?.anime, book);
    }
    for (const [book, {anime:entry}] of shows) {
      const group = list.filter(c => c.book === book);
      assert(group.length && group.every(c => c.animeWorld && !c.edition), book);
      await page.selectOption('#work',entry.name);
      assert(await page.locator('#editions').isHidden());
      assert.equal(await page.locator('#world details[open]').count(),0);
      await page.locator('#world summary').press('Enter');
      await page.locator('#world h2').waitFor();
      const content = await page.locator('#world').innerText();
      for (const field of [entry.name,entry.period,entry.place,entry.group,entry.event,entry.scope,...Object.entries(entry.terms).flat()]) {
        assert(content.includes(field),book+' '+field);
      }
      assert.equal(await page.locator('#world a').getAttribute('href'),entry.source);
      assert.equal(await page.locator('.card').count(),group.length);
      if (['mygo','jjk','lc','kny','linglong','btr','hgsn','keion','knw','tnk','szm','spirited','howl','koe','kimiuso','boku','kaguya','komi','takagi','hyouka','horimiya','aobuta','gotoubun','oshi','kusuri','violet','madoka','haikyu','fm','hanako'].includes(book)) {
        await page.locator('#world').evaluate(box=>box.scrollIntoView({block:'start'}));
        await shot('world-'+book);
      }
      await page.locator('.card').first().click();
      await view(group[0].name,Boolean(group[0].brief));
      assert.equal(await page.locator('#bio .edition-link').getAttribute('href'),origin+'/roles/?work='+book+'&world=1');
      assert.equal(await sameEdition.count(),0);
      await page.keyboard.press('Escape');
      await page.locator('dialog').waitFor({state:'hidden'});
    }
    assert.equal(worldLoads,3);
    await page.selectOption('#work','時光代理人');
    await page.locator('.card[href="#official_litianxi"]').click();
    await view('李天希');
    assert.match(await page.locator('#story').innerText(),/互動情境\s+平行日常/);
    await page.locator('[data-read=story]').click();
    assert.doesNotMatch(await page.locator('#story').innerText(),/圖書車|平行日常|互動情境/);
    assert.match(await page.locator('#story').innerText(),/日語配音/);
    await page.locator('[data-read=all]').click();
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({state:'hidden'});
    const showUrl = origin + '/roles/?work=ave&world=1';
    await page.goto(showUrl);
    await page.locator('#world h2').waitFor();
    assert.equal(await page.locator('#world h2').innerText(),worlds.ave.anime.name);
    assert.equal(worldLoads,4);
    await guard.click();
    await page.reload();
    await page.waitForSelector('.card');
    assert.equal(await page.locator('#world details').count(),0);
    await page.locator('.card').first().click();
    await page.locator('#reveal').click();
    await view('豐川祥子');
    assert.equal(await page.locator('#bio .edition-link').count(),0);
    assert.equal(worldLoads,4);
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({state:'hidden'});
    await guard.click();
    await page.locator('#reset').click();
    assert.equal(await page.locator('#world details').count(),0);
    console.log(width+'px '+shows.length+' 組動漫與歌手的世界觀、詞彙、直連、來源、快取及單張劇透保護通過');
    const suppressed = async name => {
      await page.locator('dialog[open] #reveal').waitFor();
      assert.equal(await page.locator('#name').innerText(),name);
      assert.equal(await page.locator('.tags, #bio .age, #story > *, #people a').count(),0);
      for (const id of ['#relations','#story','#source','#reading']) assert(await page.locator(id).isHidden());
    };
    await guard.click();
    await search.fill('白貓少卿');
    assert.equal(await page.locator('.card').count(),0);
    const requests = [];
    page.on('request', request => {
      if (request.url().includes('/docs/characters-')) requests.push(request.url());
    });
    await page.goto(origin + '/roles/?work=dali#official_dali_libing');
    await suppressed('李餅');
    await shot('guard');
    assert.equal(await guard.getAttribute('aria-pressed'),'true');
    assert.equal(requests.length,0);
    await page.locator('#reveal').click();
    await view('李餅');
    assert.equal(requests.length,1);
    await page.locator('#relations summary').click();
    await page.locator('#people a').first().click();
    await suppressed('陳拾');
    await page.locator('#previous').click();
    await suppressed('李餅');
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({state:'hidden'});
    await page.locator('.card').first().click();
    await suppressed('李餅');
    await page.locator('#back').click();
    await guard.click();
    await page.reload();
    await page.waitForSelector('.card .tags');
    assert.equal(await guard.getAttribute('aria-pressed'),'false');
    await search.fill('白貓少卿');
    await page.locator('.card').click();
    await view('李餅');
    console.log(width + 'px 隱藏劇透、重載、跳過正文請求、只展開一位、切換角色及恢復標籤搜尋通過');
    const only = page.locator('[data-read="story"]'), everything = page.locator('[data-read="all"]');
    const checkExcerpt = async (name,code) => {
      const {book,edition,ageText} = list.find(c => c.name===name && (c.edition || c.title)===code);
      await page.locator('#story h3').first().waitFor();
      assert.equal(await only.getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('#name').innerText(),name);
      assert((await page.locator('#bio > div > small').innerText()).includes(code));
      if (edition) assert((await page.locator('#bio > div > small').innerText()).includes(worlds[book][code].name));
      assert.deepEqual(await page.locator('#story h3').allTextContents(),['故事背景']);
      const excerpt = await page.locator('#story').innerText();
      const sheet = edition ? '遊戲人物資料' : book === 'vocal' ? '歌手資料' : '動畫人物資料';
      const withoutSheet = book === 'csm' && ['三鷹朝','吉田寬文'].includes(name);
      if (withoutSheet) {
        const placeholder = page.locator('#bio > small');
        assert.equal(await placeholder.innerText(),'待補頭像');
        const box = await placeholder.boundingBox();
        assert(box.width >= 60 && Math.abs(box.width - box.height) < 1);
      }
      assert.deepEqual(await page.locator('#story strong').allTextContents(),withoutSheet ? [] : [sheet]);
      assert.equal(await page.locator('#bio .age').textContent(),'年齡　'+ageText);
      assert.equal(await page.locator('#story blockquote, #story a').count(),0);
      const text = readFileSync(new URL('docs/characters-'+book+'.md',base),'utf8');
      const profile = text.split(/^## /m).find(s => s.startsWith(name+'\n'));
      const background = profile.split('### 故事背景')[1].split('### 人格與內心')[0].trim();
      assert.equal(background.split('\n\n').length, 5, name+' 經歷段落');
      assert(!background.includes('\\n'), name+' 分段符號不應顯示');
      if (book === 'aot') {
        assert.match(excerpt,/第 57 次壁外調查前/);
        assert.doesNotMatch(excerpt,/肯尼|庫謝爾|雷貝里歐|瑪雷|女巨人|馬賽|帕拉迪島|獸之巨人|後續篇章劇透|動過人們的記憶/);
        if (name==='艾連') assert.match(background,/希干希納區[\s\S]*托洛斯特區[\s\S]*里維特別作戰班/);
        if (name==='漢吉') assert.match(background,/索尼與賓[\s\S]*沒有立刻得出結論/);
      }
      if (book === 'csm') {
        assert.doesNotMatch(excerpt,/蘇聯|支配惡魔|特殊設施|後續篇章劇透|待補頭像/);
        if (name==='電次') assert.match(background,/波奇塔[\s\S]*電話亭[\s\S]*蕾塞/);
        if (name==='吉田寬文') {
          assert.match(excerpt,/漫畫第一部・刺客篇/);
          assert.doesNotMatch(excerpt,/三鷹|第四東/);
        }
        if (name==='三鷹朝') assert.match(excerpt,/漫畫第二部・校園篇，水族館之行以前/);
      }
      if (book === 'knw') {
        assert.match(excerpt,/動畫電影[\s\S]*山頂黃昏/);
        assert.doesNotMatch(excerpt,/掌心|避難成功|須賀神社|求職|階梯上|成年後/);
        if (name==='立花瀧') assert.match(background,/義大利餐廳[\s\S]*飛驒[\s\S]*名冊[\s\S]*山頂[\s\S]*組紐/);
        if (name==='宮水三葉') assert.match(background,/一葉[\s\S]*東京[\s\S]*電車[\s\S]*剪短[\s\S]*黃昏/);
      }
      if (book === 'tnk') {
        assert.match(excerpt,/東京煙火大會後，晴天服務暫停接新委託/);
        assert.doesNotMatch(excerpt,/十八歲|18 歲|透明|活祭|三年後|東京淹沒/);
        if (name==='森嶋帆高') assert.match(background,/神津島[\s\S]*漢堡[\s\S]*雜誌稿[\s\S]*屋頂[\s\S]*煙火大會/);
        if (name==='天野陽菜') assert.match(background,/母親[\s\S]*鳥居[\s\S]*漢堡[\s\S]*跳蚤市場[\s\S]*煙火大會/);
      }
      if (book === 'szm') {
        assert.match(excerpt,/神戶遊樂園關門後/);
        assert.doesNotMatch(excerpt,/左大臣|御茶之水|成為新的要石|東北的老家/);
        if (name==='岩戶鈴芽') assert.match(background,/椿芽[\s\S]*廢墟[\s\S]*草太[\s\S]*千果[\s\S]*瑠美[\s\S]*摩天輪/);
        if (name==='宗像草太') {
          assert.match(excerpt,/意識仍在鈴芽的三腳椅裡/);
          assert.match(background,/教師甄試[\s\S]*關門師[\s\S]*鑰匙[\s\S]*摩天輪/);
        }
        if (name==='大臣') assert.match(background,/要石[\s\S]*白貓[\s\S]*渡輪[\s\S]*明石海峽大橋[\s\S]*摩天輪/);
      }
      if (book === 'spirited') {
        assert.match(excerpt,/海原電鐵開往沼底/);
        assert.doesNotMatch(excerpt,/琥珀川|饒速水|髮圈|紡紗|留在錢婆婆/);
        if (name==='荻野千尋') assert.match(background,/花束[\s\S]*契約[\s\S]*河神[\s\S]*印章[\s\S]*電車/);
        if (name==='白龍') assert.match(background,/記得|想起/);
        if (name==='無臉男') assert.match(background,/藥浴牌[\s\S]*青蛙[\s\S]*丸子[\s\S]*失去了借來的聲音/);
      }
      if (book === 'hanako') {
        assert.match(excerpt,/第一季/);
        if (name === '三葉惣助') assert.match(background,/同一班[\s\S]+鏡之地獄[\s\S]+新三葉/);
        if (name === '花子君') assert.match(background,/八尋寧寧[\s\S]+柚木普/);
        if (name === '柚木司') assert.match(background,/孿生弟弟/);
      }
      if (book === 'fm') {
        if (name === '關潮') {
          assert.match(ageText,/24 歲/);
          assert.match(background,/何明爍[\s\S]+灼石[\s\S]+07 號/);
        }
        if (name === '阿衡') {
          assert.match(excerpt,/首集/);
          assert.equal(await page.locator('#bio img').count(),1);
        }
        if (name === '主角光環') assert.match(excerpt,/真實劇院/);
      }
      if (book === 'haikyu') {
        assert.match(excerpt,/第 4 季第 25 集/);
        assert.match(ageText,/高[一二三]，春高全國賽一月時約 1[678] 歲（依學年與生日推算）/);
        assert.doesNotMatch(excerpt,/職業聯賽|里約|巴西|黑狼|飯糰宮|施懷登|二創語氣|對話示例/);
        const route = {
          日向翔陽:['雪之丘','閉眼','睜著眼睛','撿球','阿蘭','宮兄弟'],
          影山飛雄:['北川第一','沒有人起跳','菅原','集訓','田中','攔下'],
          月島螢:['明光','山口','自尊','白布','角名'],
          山口忠:['雀斑','嶋田誠','和久谷南','稻荷崎','塑膠袋','得分'],
          及川徹:['岩泉','國見','外甥','京谷','長托球'],
          岩泉一:['北川第一','副主將','京谷','長球','落淚'],
          孤爪研磨:['黑尾','翔陽','犬岡','戶美','早流川工業'],
          黑尾鐵朗:['研磨','貓又','月島','芝山','早流川工業'],
          木兔光太郎:['第三體育館','月島','日向','赤葦','東京代表資格'],
          赤葦京治:['舉球員','第三體育館','木兔','音駒','全國賽'],
          宮侑:['宮治','青年強化集訓','西谷','日向和影山','第二輪'],
          宮治:['宮侑','十一號','集訓','日向','快攻','北信介'],
          北信介:['國中','一號球衣','休息','銀島','隊友'],
          牛島若利:['左手','及川','白布','五色工','集訓'],
          天童覺:['妖怪','鷲匠','月島','決勝局','集訓']
        };
        assert.match(background,new RegExp(route[name].join('[\\s\\S]*')),name);
      }
      if (book === 'madoka') {
        const entry = list.find(c=>c.book===book && c.name===name);
        const ref = page.locator('#bio .still-ref');
        assert.equal(await page.locator('#bio .initial').textContent(),name[0]);
        assert.equal(await ref.getAttribute('href'),entry.stillRef.url);
        assert.equal(await ref.getAttribute('rel'),'noopener noreferrer');
        assert.equal(await ref.innerText(),'官網劇照 · 第 '+entry.stillRef.episode+' 集 ↗');
        assert.doesNotMatch(excerpt,/圓環之理|叛逆的物語|第 11 集|二創語氣|對話示例/);
        if (name==='巴麻美') {
          assert.match(excerpt,/TV Edition 第 2 集/);
          assert.match(background,/車禍[\s\S]*見習[\s\S]*醫院[\s\S]*蛋糕/);
          assert.doesNotMatch(background,/靈魂轉移|時間回溯|魔女之夜|月台/);
        } else if (name==='美樹沙耶香') {
          assert.match(excerpt,/TV Edition 第 7 集/);
          assert.match(background,/小提琴[\s\S]*屋頂[\s\S]*天橋[\s\S]*仁美[\s\S]*月台/);
          assert.doesNotMatch(background,/人魚魔女|葬禮/);
        } else if (name==='佐倉杏子') {
          assert.match(excerpt,/TV Edition 第 8 集/);
          assert.match(background,/父親[\s\S]*教堂[\s\S]*天橋[\s\S]*月台[\s\S]*小圓同行/);
          assert.doesNotMatch(background,/葬禮/);
        } else assert.match(excerpt,/TV Edition 第 10 集/);
        if (name==='鹿目圓') assert.match(background,/保健委員[\s\S]*唱片行[\s\S]*天橋[\s\S]*葬禮[\s\S]*避難所/);
        if (name==='曉美焰') assert.match(background,/住院[\s\S]*魔女之夜[\s\S]*悲嘆之種[\s\S]*辮子[\s\S]*命運/);
        if (name==='丘比') assert.match(background,/孵化者[\s\S]*靈魂寶石[\s\S]*能量[\s\S]*因果/);
      }
      if (book === 'violet') {
        assert.doesNotMatch(excerpt,/劇場版|艾卡爾特島|郵政博物館|外傳|二創語氣|對話示例/);
        if (name === '基爾伯特') {
          assert.match(excerpt,/第 8、9 集的戰時回憶/);
          assert.match(background,/軍校[\s\S]*紫羅蘭[\s\S]*胸針[\s\S]*因騰斯要塞[\s\S]*自由/);
          assert.doesNotMatch(background,/航空祭|代筆人|和平調印|自動手記人偶/);
        } else assert.match(excerpt,/第 13 集/);
        if (name === '薇爾莉特') {
          assert.match(ageText,/推定約 14 歲/);
          assert.match(background,/綠寶石[\s\S]*露庫莉亞[\s\S]*陽傘[\s\S]*五十年[\s\S]*航空祭/);
        }
        if (name === '克勞迪亞') assert.match(background,/軍校[\s\S]*伊芙加登夫人[\s\S]*胸針[\s\S]*身分牌[\s\S]*航空祭/);
        if (name === '嘉德麗雅') assert.match(background,/愛意[\s\S]*反話[\s\S]*王子[\s\S]*親自執筆[\s\S]*列車/);
        if (name === '貝內迪克特') assert.match(background,/便服[\s\S]*分揀[\s\S]*自動手記人偶[\s\S]*列車[\s\S]*橋上/);
      }
      if (book === 'kusuri') {
        assert.match(excerpt,/第二季第 29 集/);
        assert.doesNotMatch(excerpt,/第二季第 30 集|華瑞月|樓蘭妃|子氏一族|狩獵大會|二創語氣|對話示例/);
        if (name === '貓貓') assert.match(background,/羅門[\s\S]*翡翠宮[\s\S]*祭禮[\s\S]*桃園/);
        if (name === '壬氏') {
          assert.match(ageText,/自稱 24 歲/);
          assert.match(background,/識字[\s\S]*簪子[\s\S]*外廷[\s\S]*月精靈/);
        }
        if (name === '高順') assert.match(background,/城牆[\s\S]*器皿[\s\S]*馬閃[\s\S]*玻璃鏡/);
        if (name === '玉葉妃') assert.match(background,/鈴麗[\s\S]*布條[\s\S]*紅娘[\s\S]*有孕/);
        if (name === '梨花妃') assert.match(background,/皇子[\s\S]*白粉[\s\S]*內室[\s\S]*上級妃/);
        if (name === '小蘭') assert.match(background,/洗衣處[\s\S]*髮簪[\s\S]*讀寫[\s\S]*子翠/);
        if (name === '子翠') assert.match(background,/小貓[\s\S]*醫局[\s\S]*桃園[\s\S]*飛蛾/);
        if (name === '羅漢') assert.match(background,/羅門[\s\S]*鳳仙[\s\S]*三年[\s\S]*象棋之約[\s\S]*梅梅/);
      }
      if (book === 'oshi') {
        assert.doesNotMatch(excerpt,/第二季|東京刀劍|電影篇|二創語氣|對話示例/);
        if (name === '星野愛') {
          assert.match(excerpt,/第一季第 1 集/);
          assert.match(background,/B 小町[\s\S]*雙胞胎[\s\S]*巨蛋/);
          assert.doesNotMatch(background,/身後|遇害|新生 B 小町|音樂祭/);
        } else assert.match(excerpt,/第一季第 11 集/);
        if (name === '星野阿奎亞') assert.match(background,/醫師[\s\S]*五反田[\s\S]*鏑木[\s\S]*茜/);
        if (name === '星野露比') assert.match(background,/病房[\s\S]*試鏡[\s\S]*佳奈[\s\S]*舞台/);
        if (name === '有馬佳奈') assert.match(background,/童星[\s\S]*漫畫[\s\S]*B 小町[\s\S]*白色/);
        if (name === '黑川茜') assert.match(background,/劇團[\s\S]*節目[\s\S]*影片[\s\S]*星野愛/);
        if (name === 'MEM啾') assert.match(background,/家庭[\s\S]*節目[\s\S]*二十五歲[\s\S]*音樂祭/);
      }
      if (book === 'gotoubun') {
        assert.match(excerpt,/第一季第 12 集/);
        assert.doesNotMatch(excerpt,/京都旅行|姊妹戰爭|學園祭|新娘是|第二季|二創語氣|對話示例/);
        assert.match(background,/林間學校/);
        if (name === '上杉風太郎') assert.match(background,/餐廳[\s\S]*家教[\s\S]*期中考[\s\S]*發燒/);
        if (name === '中野一花') assert.match(background,/煙火[\s\S]*試鏡[\s\S]*倉庫/);
        if (name === '中野二乃') assert.match(background,/料理[\s\S]*期中考[\s\S]*金太郎/);
        if (name === '中野三玖') assert.match(background,/戰國[\s\S]*屋頂[\s\S]*料理[\s\S]*一花/);
        if (name === '中野四葉') assert.match(background,/上杉[\s\S]*謊[\s\S]*試膽/);
        if (name === '中野五月') assert.match(background,/餐廳[\s\S]*期中考[\s\S]*一花/);
      }
      if (book === 'aobuta') {
        assert.match(excerpt,/電視動畫第 8 集/);
        assert.doesNotMatch(excerpt,/車禍|移植|聖誕夜|第 9 集|劇場版|大學篇|二創語氣|對話示例/);
        if (name === '梓川咲太') assert.match(background,/七里濱[\s\S]*圖書館[\s\S]*朋繪[\s\S]*兩個雙葉/);
        if (name === '櫻島麻衣') assert.match(background,/童星[\s\S]*圖書館[\s\S]*大垣[\s\S]*咲太/);
        if (name === '牧之原翔子') {
          assert.match(background,/國中[\s\S]*傘[\s\S]*梓川[\s\S]*小貓/);
          assert.match(excerpt,/150 公分/);
          assert.doesNotMatch(excerpt,/160 公分/);
        }
        if (name === '古賀朋繪') assert.match(background,/博多[\s\S]*咲太[\s\S]*朋友[\s\S]*學期/);
        if (name === '雙葉理央') assert.match(background,/科學社[\s\S]*麻衣[\s\S]*兩個[\s\S]*電話/);
      }
      if (book === 'horimiya') {
        assert.match(excerpt,/第一季第 13 集/);
        assert.doesNotMatch(excerpt,/十年後|婚後|新婚生活|修學旅行|體育祭|二創語氣|對話示例/);
        assert.match(background,/片桐高中[\s\S]*畢業/);
        if (name === '堀京子') assert.match(background,/創太[\s\S]*學生會[\s\S]*發燒[\s\S]*聖誕/);
        if (name === '宮村伊澄') assert.match(background,/創太[\s\S]*進藤[\s\S]*頭髮[\s\S]*蛋糕店/);
        if (name === '石川透') assert.match(background,/堀[\s\S]*宮村[\s\S]*柳[\s\S]*河野/);
        if (name === '吉川由紀') assert.match(background,/宮村[\s\S]*河野[\s\S]*柳[\s\S]*雪/);
        if (name === '仙石翔') assert.match(background,/堀[\s\S]*學生會[\s\S]*禮美[\s\S]*聖誕/);
        if (name === '綾崎禮美') assert.match(background,/仙石[\s\S]*學生會[\s\S]*櫻[\s\S]*聖誕/);
      }
      if (book === 'hyouka') {
        assert.match(excerpt,/電視動畫第 17 集/);
        assert.doesNotMatch(excerpt,/活雛|情人節|巧克力|直升機|新年參拜|第 18 集|二創語氣|對話示例/);
        assert.match(background,/古典社[\s\S]*電影[\s\S]*文化祭/);
        if (name === '折木奉太郎') assert.match(background,/供惠[\s\S]*關谷純[\s\S]*攝影[\s\S]*十文字/);
        if (name === '千反田愛瑠') assert.match(background,/舅舅[\s\S]*四十五年[\s\S]*本鄉[\s\S]*入須/);
        if (name === '福部里志') assert.match(background,/資料庫[\s\S]*福爾摩斯[\s\S]*猜謎[\s\S]*十文字/);
        if (name === '伊原摩耶花') assert.match(background,/圖書[\s\S]*繩子[\s\S]*河內[\s\S]*麵粉/);
      }
      if (book === 'takagi') {
        assert.match(excerpt,/第一季第 12 集/);
        assert.doesNotMatch(excerpt,/夏祭典|煙火大會|林間學校|小千|太太|結婚|聖誕節|第二季/);
        assert.match(background,/入學[\s\S]*橡皮擦[\s\S]*暑假[\s\S]*換座位[\s\S]*手帕/);
        if (name === '高木') assert.match(background,/走廊[\s\S]*臉紅[\s\S]*字條/);
        if (name === '西片') assert.match(background,/伏地挺身[\s\S]*木村/);
      }
      if (book === 'komi') {
        assert.match(excerpt,/第一季第 12 集/);
        assert.doesNotMatch(excerpt,/修學旅行|情人節|聖誕節|萬場木|古見同學的告白|第二季/);
        const events = {
          古見硝子:/黑板[\s\S]*一百[\s\S]*手機[\s\S]*泳池[\s\S]*文化祭/,
          只野仁人:/黑板[\s\S]*馴染[\s\S]*班長[\s\S]*體育祭[\s\S]*文化祭/,
          長名馴染:/小學[\s\S]*放學[\s\S]*副班長[\s\S]*傳單[\s\S]*最優秀獎/,
        };
        assert.match(background,events[name]);
      }
      if (book === 'kaguya') {
        assert.match(excerpt,/第二季第 12 集/);
        assert.doesNotMatch(excerpt,/奉心祭|心形氣球|史丹佛|修學旅行|聖誕派對|第三季|後續篇章劇透/);
        const events = {
          四宮輝夜:/煙火[\s\S]*生日[\s\S]*選舉[\s\S]*手機[\s\S]*相簿/,
          白銀御行:/打工[\s\S]*排球[\s\S]*選舉[\s\S]*辯論[\s\S]*體育祭/,
          藤原千花:/鋼琴[\s\S]*排球[\s\S]*校歌[\s\S]*舞蹈[\s\S]*氣球/,
          石上優:/大友京子[\s\S]*白銀[\s\S]*選舉[\s\S]*應援團[\s\S]*接力/,
          早坂愛:/近侍[\s\S]*煙火[\s\S]*白銀[\s\S]*醫院/,
          伊井野御子:/風紀[\s\S]*藤原[\s\S]*選舉[\s\S]*辯論[\s\S]*會計監察/,
        };
        assert.match(background,events[name]);
      }
      if (book === 'boku') {
        assert.match(excerpt,/第一季第 12 集/);
        assert.doesNotMatch(excerpt,/修學旅行|京都|第二季|升上國三|已經交往|後續篇章劇透/);
        if (name==='市川京太郎') assert.match(background,/圖書室[\s\S]*電車[\s\S]*澀谷[\s\S]*秋田[\s\S]*畢業紀念冊/);
        if (name==='山田杏奈') assert.match(background,/秋野杏奈[\s\S]*圖書室[\s\S]*車站[\s\S]*澀谷[\s\S]*神社/);
      }
      if (book === 'kimiuso') {
        assert.match(excerpt,/電視動畫第 10 集/);
        assert.doesNotMatch(excerpt,/未寄出的信|為了有一天能和他同台|幼年就曾聽過|螢火蟲|四月的謊言|下一場公演|後續篇章劇透/);
        if (name==='有馬公生') assert.match(background,/母親[\s\S]*十一歲[\s\S]*櫻花樹[\s\S]*合奏[\s\S]*蕭邦/);
        if (name==='宮園薰') assert.match(background,/口風琴[\s\S]*聽眾推薦[\s\S]*鬆餅[\s\S]*琴弓[\s\S]*觀眾席/);
        if (name==='澤部椿') assert.match(background,/隔壁[\s\S]*音樂教室[\s\S]*本壘[\s\S]*公生背著椿/);
        if (name==='渡亮太') assert.match(background,/足球社[\s\S]*小提琴[\s\S]*地區賽[\s\S]*觀眾席/);
      }
      if (book === 'koe') {
        assert.match(excerpt,/動畫電影，將也高中的文化祭/);
        assert.doesNotMatch(excerpt,/成人式|成人禮|拍電影|電影製作|二創語氣|對話示例/);
        if (name==='石田將也') assert.match(background,/小學六年級[\s\S]*助聽器[\s\S]*五年後[\s\S]*手語[\s\S]*文化祭/);
        if (name==='西宮硝子') assert.match(background,/筆記本[\s\S]*佐原[\s\S]*月亮[\s\S]*摩天輪[\s\S]*文化祭/);
        if (name==='西宮結絃') assert.match(background,/外婆[\s\S]*手語教室[\s\S]*石田家[\s\S]*相機[\s\S]*文化祭/);
      }
      if (book === 'howl') {
        assert.match(excerpt,/動畫電影，城堡搬家後/);
        assert.doesNotMatch(excerpt,/流星|火焰就附在|後續篇章劇透/);
        if (name==='蘇菲') assert.match(background,/帽子店[\s\S]*老婆婆[\s\S]*早餐[\s\S]*王宮[\s\S]*花/);
        if (name==='卡西法') assert.match(background,/契約[\s\S]*蘇菲[\s\S]*煎早餐[\s\S]*搬家/);
      }
      if (['jjk','aot','csm','knw','tnk','szm','spirited','howl','koe','kimiuso','boku','kaguya','komi','takagi','hyouka','horimiya','aobuta','gotoubun','oshi','kusuri','violet','madoka','haikyu','fm','hanako'].includes(book)) {
        assert.equal(profile.split('### 人格與內心')[1].split('偏好｜')[0].trim().split('\n\n').length, 4);
        assert.equal(profile.match(/\*\*你\*\*/g)?.length,3);
        if (name === '夏油傑') assert.doesNotMatch(excerpt,/離校|百鬼夜行|教主|羂索|護送失敗/);
        if (name === '虎杖悠仁') assert.doesNotMatch(excerpt,/七海|少年院|吉野|復生|束縛/);
        if (name === '兩面宿儺') assert.match(background,/少年院[\s\S]*生得領域[\s\S]*束縛/);
        if (name === '乙骨憂太') assert.match(background,/祈本里香[\s\S]*百鬼夜行[\s\S]*海外[\s\S]*澀谷事變/);
        if (name === '釘崎野薔薇') {
          assert.match(ageText,/初到東京時 15 歲.*8 月 7 日.*16 歲.*推算/);
          assert(!excerpt.includes(ageText),'角色頂部已有年齡，正文不重複');
        }
      }
      if (name === '七海千秋') {
        assert.match(background,/賈巴沃克島[\s\S]*第一次學級裁判[\s\S]*圖書館/);
        assert.doesNotMatch(excerpt,/人工智慧|觀察者|新世界程式|雪染千紗/);
      }
      if (name === '霧切響子') assert.match(background,/第五場裁判[\s\S]*霧切仁[\s\S]*離校/);
      if (name === '江之島盾子') assert.match(background,/戰刃骸[\s\S]*最後的表決仍未揭曉/);
      if (code === 'DRV3') assert.doesNotMatch(background,/第六章|第六次裁判|第一場裁判結束|超高校級的扮裝家/);
      if (name === '望月綾時') {
        assert.match(background,/十一月[\s\S]*京都[\s\S]*埃癸斯/);
        assert.doesNotMatch(background,/死亡存在|死神|十年前|十二月|法洛斯|倪克斯/);
      }
      if (name === '明智吾郎') assert.match(background,/正義社群[\s\S]*玩家[\s\S]*十一月初/);
      assert.equal(excerpt.slice(excerpt.indexOf('故事背景')+'故事背景'.length).trim(),background);
      for (const id of ['#bio .tags','#relations']) assert(await page.locator(id).isHidden());
      assert(await page.locator('#bio .age').isVisible());
      assert(await page.evaluate(()=>document.querySelector('#reader').scrollWidth <= document.querySelector('#reader').clientWidth));
    };
    await page.goto(origin+'/roles/?work=persona&edition=P5R#official_persona_ren');
    await view('雨宮蓮');
    await only.press('Enter');
    await checkExcerpt('雨宮蓮','P5R');
    assert.equal(new URL(page.url()).searchParams.get('read'),'story');
    assert.equal(new URL(page.url()).searchParams.get('edition'),'P5R');
    await page.reload();
    await checkExcerpt('雨宮蓮','P5R');
    await shot('read-ren');
    if (width === 390) {
      await page.setViewportSize({width:320,height:720});
      await checkExcerpt('雨宮蓮','P5R');
      await page.setViewportSize({width,height:844});
    }
    for (const c of list.filter(c=>c.edition)) {
      await page.goto(origin + '/roles/?work='+c.book+'&edition='+c.edition+'&read=story#'+c.id);
      await checkExcerpt(c.name,c.edition);
      const peers = games.filter(p=>p.book===c.book && p.edition===c.edition);
      assert.equal(await sameEdition.innerText(),'只看 '+c.edition+' '+peers.length+' 位角色 ›');
      assert.equal(await sameEdition.getAttribute('href'),'?work='+c.book+'&read=story&edition='+c.edition);
      assert.equal(await page.locator('.same-work').getAttribute('href'),'?work='+c.book+'&read=story');
      if (['official_persona_ryoji','official_persona_akechi','official_dr_kyoko','official_dr_kaede'].includes(c.id)) {
        await shot('read-'+c.id.split('_').pop());
      }
      if (peers[0].id===c.id) {
        // 從全系列跨到單一遊戲。結果只顯示這版角色，保持閱讀偏好且不自動展開劇透。
        await page.goto(origin + '/roles/?work='+c.book+'&type=game&read=story#'+c.id);
        await sameEdition.press('Enter');
        await page.waitForSelector('.card');
        assert.equal(new URL(page.url()).search,'?work='+c.book+'&type=game&read=story&edition='+c.edition);
        assert.equal(await page.locator('#editions [aria-pressed=true]').innerText(),c.edition);
        assert.equal(await page.locator('#world details[open]').count(),0);
        assert.deepEqual(await page.locator('.card h2').allTextContents(),peers.map(p=>p.name));
        if (c.edition==='DRV3') await shot('edition-DRV3');
        await page.locator('.card').last().click();
        await checkExcerpt(peers.at(-1).name,c.edition);
      }
    }
    console.log(width+'px 全部遊戲版角色直連、正文和年齡通過');
    const jjk = list.filter(c=>c.book==='jjk');
    assert.equal(jjk.length,11);
    for (const c of jjk) {
      await page.goto(origin+'/roles/?work=jjk&read=story#'+c.id);
      await checkExcerpt(c.name,c.title);
      if (['夏油傑','釘崎野薔薇'].includes(c.name)) await shot('read-'+c.id.split('_').pop());
    }
    console.log(width+'px 咒術迴戰十一人直連、經歷、時期和年齡通過');
    const later = new Map([['里維','庫謝爾'],['艾爾文','動過人們的記憶'],['萊納','雷貝里歐'],['亞妮','女巨人'],['瑪奇瑪','支配惡魔'],['蕾塞','蘇聯'],['霍爾','流星'],['卡西法','流星'],['宮園薰','幼年就曾聽過']]);
    for (const [book,count] of [['aot',8],['csm',10],['knw',2],['tnk',2],['szm',3],['spirited',3],['howl',3],['koe',3],['kimiuso',4],['boku',2],['kaguya',6],['komi',3],['takagi',2],['hyouka',4],['horimiya',6],['aobuta',5],['gotoubun',6],['oshi',6],['kusuri',8],['violet',5],['madoka',6],['haikyu',15],['fm',22],['hanako',10],['vocal',11]]) {
      const entries = list.filter(c=>c.book===book);
      assert.equal(entries.length,count);
      if (book === 'fm') {
        const ids = new Set(entries.map(c => c.id));
        assert(entries.every(c => c.avatar), "記憶管理局全員應有頭像");
        assert(ids.has('official_fm_aheng') && ids.has('official_fm_guanchao'));
        for (const key of ['bug07','bug74','vip','student','shiyan']) assert(!ids.has('official_fm_'+key));
      }
      for (const c of entries) {
        await page.goto(origin+'/roles/?work='+book+'&type='+(c.virtual?'virtual':'anime')+'&read=story#'+c.id);
        await checkExcerpt(c.name,c.title);
        if (['szm','spirited','howl','koe','kimiuso','boku','kaguya','komi','takagi','hyouka','horimiya','aobuta','gotoubun','oshi','kusuri','violet','madoka','haikyu','fm','hanako'].includes(book) || ['萊納','亞妮','電次','三鷹朝','立花瀧','宮水三葉','森嶋帆高','天野陽菜'].includes(c.name)) await shot('read-'+c.id.split('_').pop());
        await everything.click();
        await view(c.name);
        const section = page.locator('#story h3').filter({hasText:'本人已知的往事'});
        if (book==='tnk') assert.match(await page.locator('#story').innerText(),/十八歲/);
        assert.equal(await section.count(),Number(later.has(c.name)));
        if (later.has(c.name)) assert((await page.locator('#story').innerText()).includes(later.get(c.name)));
        await only.click();
        await checkExcerpt(c.name,c.title);
      }
      console.log(width+'px '+entries[0].title+' '+count+' 人經歷、後續揭露、閱讀切換和年齡通過');
    }
    const gameUrl = origin+'/roles/?work=dr&edition=SDR2';
    await page.goto(gameUrl+'#official_dr_chiaki');
    await checkExcerpt('七海千秋','SDR2');
    await shot('read-chiaki');
    await everything.click();
    await view('七海千秋');
    assert(await page.locator('#relations').isVisible());
    await page.goto(gameUrl+'&read=story#official_dr_chiaki');
    await checkExcerpt('七海千秋','SDR2');
    await page.locator('#back').click();
    await guard.click();
    await page.goto(gameUrl+'&read=story#official_dr_chiaki');
    await suppressed('七海千秋');
    await page.locator('#reveal').click();
    await checkExcerpt('七海千秋','SDR2');
    await everything.click();
    await view('七海千秋');
    assert(!new URL(page.url()).searchParams.has('read'));
    await page.locator('#back').click();
    assert.equal(await page.locator('#editions [aria-pressed=true]').innerText(),'SDR2');
    console.log(width+'px 只看故事背景、版別、偏好、分享連結、單張揭示及還原通過');
    assert.deepEqual(errors, []);
    console.log(width + 'px 免登入直連、劇照、姓名與別名、同名、' + works.size + ' 部作品人數、同作連結、關係跳轉與返回焦點、簡介、返回、載入更多及缺圖通過');
    await page.close();
  }
} finally {
  await browser.close();
}
