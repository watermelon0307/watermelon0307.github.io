// 搜尋只列出錢包入口。帳本資料即使最新、已釘選或有雙向連結，也只在帳本內展示。
import assert from 'node:assert/strict';
import {withBrowser, SIZES} from './browser.mjs';

await withBrowser(async ({browser, url}) => {
  const ctx = await browser.newContext({...SIZES.desktop, locale:'zh-TW', serviceWorkers:'block'});
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(60000);
  p.on('pageerror', err => errors.push(err.message));
  try {
    await p.goto(url + '/chizu/#/apps', {waitUntil:'domcontentloaded'});
    await p.locator('html[data-ready]').waitFor({state:'attached'});
    const result = await p.evaluate(async () => {
      const [{store}, {today}, {allTags}, {byTitle}, {backlinks}, {h, render}, {pins}, {quickFind, search}] =
        await Promise.all(['core/store','core/time','core/ui/pickers','core/ui/md','modules/notes/data',
          'core/lib','modules/today/widgets','core/search'].map(name => import('/chizu/' + name + '.mjs')));
      const note = store.create('note', {title:'春季手記', pinned:true, tags:['公開標籤','共用標籤']});
      store.create('note', {title:'溪邊散步', note:'[[春季手記]]'});
      store.create('note', {title:'私藏信件', secret:true, tags:['藏起來'], pinned:true});
      const account = store.create('account', {title:'旅行零用金', pinned:true});
      const book = store.create('lbook', {title:'專案甲', solo:true});
      store.create('expense', {
        title:'專案採買', date:today(), bookId:book.id, amount:90, type:'out', tags:['專案標籤']
      });
      const expense = store.create('expense', {
        title:'橘色記事本', date:today(), account:account.id, amount:120, type:'out',
        note:'[[春季手記]] 的收據', tags:['錢包標籤','共用標籤'], pinned:true
      });
      const box = document.createElement('div');
      render(h(pins, {size:'m'}), box);
      const pinned = box.querySelector('.pn').textContent;
      render(null, box);
      return {
        visible:store.peek(expense.id).amount,
        pinned,
        tags:allTags(),
        names:['春季手記#標題','旅行零用金','橘色記事本','私藏信件'].map(t => byTitle(t)?.title || null),
        backlinks:backlinks(note.id).map(x => x.o.title),
        quick:quickFind('橘色記事本').length,
        full:(await search('橘色記事本')).length
      };
    });
    assert.equal(result.visible, 120);
    assert.equal(result.quick, 0);
    assert.equal(result.full, 0);
    assert.deepEqual(result.tags, [['公開標籤', 1], ['共用標籤', 1]]);
    assert.deepEqual(result.names, ['春季手記', null, null, null]);
    assert.deepEqual(result.backlinks, ['溪邊散步']);
    assert.match(result.pinned, /春季手記/);
    assert.doesNotMatch(result.pinned, /旅行零用金|橘色記事本|私藏信件/);
    console.log('✓ 標籤、雙向連結和今日捷徑只顯示可搜尋的內容');

    const aliases = ['小金庫','小金库','芝芝記帳','芝芝记账','起司钱包','CHEESE MONEY','收支管理'];
    const find = p.locator('.ap .cz-in input').first();
    for (const name of aliases) {
      await find.fill(name);
      await p.locator('.ap-t b').filter({hasText:'起司錢包'}).first().waitFor();
      assert.equal(await p.locator('.ap-t b').filter({hasText:'起司錢包'}).count(), 1);
    }
    await find.fill('');
    await p.evaluate(async () => (await import('/chizu/shell/palette.mjs')).openPalette());
    const options = p.locator('#sh-find-l');
    await options.getByText('春季手記', {exact:true}).waitFor();
    assert.doesNotMatch(await options.innerText(), /旅行零用金|橘色記事本|私藏信件|專案採買/);
    const field = p.locator('.sh-find-in input');
    for (const name of aliases) {
      await field.fill(name);
      await options.getByRole('option', {name:/起司錢包/}).first().waitFor();
    }
    await field.fill('小金庫');
    await options.locator('.sf-tx b').filter({hasText:/^記一筆$/}).click();
    await p.getByRole('button', {name:'店家、標籤、分帳、收據'}).click();
    const tags = p.locator('.le-more .cz-tags');
    await tags.locator('input').fill('標籤');
    await tags.getByText('#錢包標籤', {exact:true}).waitFor();
    assert.deepEqual(await tags.locator('.cz-tags-s button').allTextContents(), ['#錢包標籤', '#共用標籤']);
    const n = await p.evaluate(async () => (await import('/chizu/core/store.mjs')).store.all('expense').length);
    assert.equal(n, 2);
    assert.deepEqual(errors, []);
    console.log('✓ 功能列表與搜尋都認得錢包別名，開啟記一筆不會自動入帳');

    const selections = await p.evaluate(async () => {
      const [{store}, {settings}, {tagRecords}, {items}] = await Promise.all(
        ['core/store','core/settings','modules/ledger/data','modules/ledger/possessions']
          .map(path => import('/chizu/' + path + '.mjs'))
      );
      const project = store.all('lbook')[0].id;
      const entry = store.all('expense').find(e => e.bookId === project);
      const tagsFor = (id, rows) => tagRecords(id, rows).flatMap(x => x.tags);
      const log = [tagsFor(project), tagsFor('')];
      store.create('possession', {title:'本子', tags:['物品甲']});
      store.create('possession', {title:'耗材', tags:['物品乙'], bookId:project, expenseId:entry.id});
      log.push(tagsFor(null, items()), tagsFor(project, items()));
      store.update(entry.id, {secret:true});
      log.push(tagsFor(project), tagsFor(project, items()));
      store.update(entry.id, {secret:false});
      store.update(project, {secret:true});
      log.push(tagsFor(project), tagsFor(project, items()));
      settings.set('ledger.veil', true);
      log.push(tagsFor(null), tagsFor(null, items()));
      return log;
    });
    assert.deepEqual(selections, [
      ['專案標籤'], ['錢包標籤','共用標籤'], ['物品甲'], ['物品乙'],
      [], [], [], [], [], []
    ]);
    assert.deepEqual(errors, []);
    console.log('✓ 個人、專案和物品標籤分開，設為私密或隱藏金額後不再提示');
  } finally {
    await ctx.close();
  }
});
