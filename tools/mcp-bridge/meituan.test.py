"""Run with the kit Python, MEITUAN_SOURCE=<pinned server.py> and optional CHROMIUM_PATH.
The MCP callbacks are real. All web traffic is intercepted before navigation.
"""
import asyncio
import os
from pathlib import Path
import sys

from mcp import types
from playwright.async_api import async_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent / 'personal'))
import meituan as adapter

SHA = 'cc635fd3765c1031228f67a0077e42c1ef0fafaa906000a8da254439b38399b6'
SHOPS = """
<div class="shop-name">暖暖麵館</div><h3>私人資料</h3>
<div class="shop-name">重複店</div><div class="shop-name">重複店</div>
<div class="shop-name" hidden>隱藏店</div><div class="shop-name">立即付款</div>
<div style="height:1800px"></div><div class="shop-name">畫面外</div>"""
MENU = """
<div class="food-item">
  <span class="food-name">紅燒牛肉麵</span>
  <button aria-label="增加" onclick="this.nextElementSibling.textContent++">+</button>
  <b class="count">0</b>
</div>
<div class="food-item">
  <span class="food-name">規格未選</span>
  <button onclick="window.wrong=true">确定</button>
</div>
<div class="food-item">
  <span class="food-name">待確認餐點</span>
  <button aria-label="增加" onclick="window.wrong=true">+</button>
</div>
<div class="food-item">
  <span class="food-name">手工湯包</span>
  <button aria-label="增加" onclick="window.clicks++;this.nextElementSibling.textContent++;this.parentNode.lastElementChild.textContent++">+</button>
  <b class="discount">0</b><b hidden class="count">0</b>
</div>"""


async def test():
    source = Path(os.environ['MEITUAN_SOURCE']).resolve()
    upstream = adapter.load_upstream(source, SHA)
    handlers = upstream['server'].request_handlers

    async def call(name='fetch_meituan_content', fail=False, **args):
        request = types.CallToolRequest(method='tools/call',
                                        params=types.CallToolRequestParams(name=name, arguments=args))
        result = (await handlers[types.CallToolRequest](request)).root
        assert result.isError == fail, (name, result)
        return result.content[0].text

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = await browser.new_page(viewport={'width': 390, 'height': 844})
        await page.route('**/*', lambda route: route.fulfill(content_type='text/html;charset=utf-8', body=SHOPS))
        session = adapter.bind(upstream, page)
        tools = (await handlers[types.ListToolsRequest](types.ListToolsRequest(method='tools/list'))).root.tools
        assert len(tools) == 4 and all(t.inputSchema['additionalProperties'] is False for t in tools)
        await page.goto(adapter.HOME)
        await page.evaluate("""menu => {
          document.querySelector('.shop-name').onclick = () => {document.body.innerHTML = menu};
          window.clicks = 0; window.wrong = false;
        }""", MENU)
        enter, add = 'click_target', 'add_food_to_cart'
        await call(enter, fail=True, text='暖暖麵館')
        await call('smart_scroll', fail=True, distance=1601)
        await call(fail=True, url='https://example.org')
        assert (await call()).splitlines()[1:] == ['暖暖麵館']
        await call(enter, fail=True, text='麵館')
        await call()
        stamp, *state = session.last
        session.last = (stamp - 91, *state)
        await call(enter, fail=True, text='暖暖麵館')
        await call()
        await call(enter, text='暖暖麵館')
        assert (await call()).splitlines()[1:] == ['紅燒牛肉麵', '規格未選', '手工湯包']
        await call(add, food_name='紅燒牛肉麵')
        await call(add, fail=True, food_name='紅燒牛肉麵')
        assert await page.locator('.count:visible').text_content() == '1'
        await call()
        await call(add, fail=True, food_name='規格未選')
        await call()
        assert '切勿自動重試' in await call(add, fail=True, food_name='手工湯包')
        assert await page.evaluate('window.clicks === 1 && !window.wrong')
        await call()
        await call('smart_scroll', distance=250)
        assert session.last is None
        await call(add, fail=True, food_name='紅燒牛肉麵')
        await page.goto(adapter.HOME + 'checkout')
        await call(fail=True)
        await page.goto('https://example.org/')
        await call(fail=True)
        await browser.close()
        print('Meituan • upstream MCP + isolated Chromium storefront checks passed')


asyncio.run(test())
