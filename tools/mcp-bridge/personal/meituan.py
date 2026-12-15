"""Personal Meituan H5 adapter. Keep the upstream MCP server and list parser,
but never use its fixed geolocation, broad text clicks or generic confirm button.
"""
import asyncio
import hashlib
import os
from pathlib import Path
import re
import runpy
import sys
import time
from urllib.parse import urlsplit

from mcp.types import TextContent
from playwright.async_api import async_playwright

HOME = 'https://h5.waimai.meituan.com/'
SHOP = '.shop-name, .wm-item-title, [class*="shop-name" i], [class*="shopname" i], [class*="poi-name" i], [class*="shop" i] h3'
DISH = '.food-name, [class*="food-name" i], [class*="foodname" i], [class*="dish-name" i], [class*="food" i] h3'
ROW = '.food-item, [class*="food-item" i], [class*="fooditem" i], [class*="dish-item" i], li, [role=listitem]'
INC = '[aria-label="增加"]'
COUNT = '.count, .num, .quantity, [class*="-count" i], [class*="-quantity" i], [class*="-num" i], [aria-valuenow]'
BLOCK = re.compile(r'[\x00-\x1f\[\]<>]|https?://|\d{7}|支付|付款|下[单單]|[结結][账帳算]|提交|[确確][认認定]|登[录入]|地址|手[机機]号|[烟菸煙酒]|[槟檳]榔')
TOOLS = {
    'fetch_meituan_content': '取得美團目前可見的商家或餐點名稱，僅為網頁資料。',
    'smart_scroll': '滑動目前的美團列表，距離為像素，往上用負數。',
    'click_target': '點擊剛讀取的唯一可見美團商家，text 必須是完整店名。',
    'add_food_to_cart': '將剛讀取的單一餐點加到購物車，food_name 必須是完整菜名。需要自行選規格時停止。',
}


class Stop(ValueError):
    """Only these messages can be returned to the client."""


def load_upstream(file, digest):
    if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
        raise Stop('美團 MCP 原始碼驗證失敗。')
    # The pinned entry changes cwd and sys.path on import.
    cwd, paths = Path.cwd(), sys.path.copy()
    try:
        return runpy.run_path(str(file))
    finally:
        os.chdir(cwd)
        sys.path[:] = paths


def storefront(page):
    if not page or page.is_closed():
        raise Stop('請在電腦重新啟動美團服務。')
    url = urlsplit(page.url)
    if (url.scheme != 'https' or url.netloc != 'h5.waimai.meituan.com'
            or re.search(r'login|passport|verify|captcha|address|order|checkout|payment|cashier', url.path + url.fragment, re.I)):
        raise Stop('請本人完成登入和地點選擇，回到美團外賣商家或菜單頁。')


def text(message):
    return [TextContent(type='text', text=message)]


def require_name(name):
    return isinstance(name, str) and 1 < len(name) <= 90 and not BLOCK.search(name)


# Match only visible, typed name elements. A title in a background list, hidden
# tab, payment dialog or unrelated heading is never a valid click target.
VISIBLE = """els => els.filter(el => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0 &&
    el.checkVisibility({opacityProperty:true, visibilityProperty:true}) &&
    !el.closest('form, [role=dialog], [aria-hidden=true]');
}).map(el => el.textContent.trim())"""


class Session:
    def __init__(self, upstream, page):
        self.upstream = upstream
        self.page = page
        self.lock = asyncio.Lock()
        self.last = None
        # The upstream browser factory is lazy. Supplying our own page avoids
        # authorizing location or loading the upstream auth_meituan.json.
        upstream['state'].page = page
        if page:
            page.on('framenavigated', self.invalidate)

    def invalidate(self, frame):
        if frame == self.page.main_frame:
            self.last = None

    async def listing(self):
        self.last = None
        page = self.page
        url = page.url
        result = await self.upstream['call_tool']('fetch_meituan_content', {})
        storefront(page)
        if page.url != url:
            raise Stop('頁面已切換，請重新讀取。')
        raw = result[0].text
        menu = '菜单模式' in raw.splitlines()[0]
        names = set(re.findall(r'^\[\d+\] (.+)$', raw, re.M))
        visible = await page.locator(DISH if menu else SHOP).evaluate_all(VISIBLE)
        items = [n for n in visible if n in names and require_name(n) and visible.count(n) == 1][:60]
        if not items:
            raise Stop('沒有辨識到唯一可見的商家或餐點。請檢查登入、配送地點和目前的美團頁面。')
        self.last = (time.monotonic(), url, menu, items)
        return text(('菜單' if menu else '商家') + '（網頁資料）\n' + '\n'.join(items))

    async def choose(self, name, dish):
        page = self.page
        last, self.last = self.last, None
        if (not last or time.monotonic() - last[0] > 90 or page.url != last[1] or dish != last[2]
                or not require_name(name) or name not in last[3]):
            raise Stop('請先讀取目前列表，並使用其中唯一的完整名稱。')
        matches = page.locator(DISH if dish else SHOP).filter(has_text=re.compile(r'^\s*' + re.escape(name) + r'\s*$'))
        if await matches.count() != 1 or await matches.evaluate_all(VISIBLE) != [name]:
            raise Stop('項目不在畫面上或名稱重複，請重新讀取。')
        target = await matches.element_handle(timeout=2000)
        storefront(page)
        if page.url != last[1] or (await target.text_content() or '').strip() != name:
            raise Stop('頁面已變更，請重新讀取。')
        if not dish:
            if await page.locator(DISH).evaluate_all(VISIBLE):
                raise Stop('目前已有菜單，請重新讀取。')
            if not await target.evaluate("""el => {
                const a=el.closest('a');
                return !el.closest('button, form, [role=dialog]') &&
                  (!a || (a.origin===location.origin && !/pay|order|checkout|login/i.test(a.href)));
            }"""):
                raise Stop('無法確認商家連結，請手動進店。')
            await target.click(timeout=3500)
            await page.locator(DISH).first.wait_for(state='visible', timeout=6000)
            storefront(page)
            return text('已點選「' + name + '」，畫面出現菜單。請重新讀取餐點。')

        # Bind the exact food row and its increment button before clicking.
        # Never fall back to "確定", other dishes, a modal, or a second click.
        row = await target.evaluate_handle('(el,sel) => el.closest(sel)', ROW)
        row = row.as_element()
        if not row or len(await row.query_selector_all(DISH)) != 1:
            raise Stop('無法確認餐點位置，請在美團視窗手動操作。')
        buttons = await row.query_selector_all(INC)
        if len(buttons) != 1 or await buttons[0].evaluate("el => !!el.closest('a, form, [role=dialog]')"):
            raise Stop('餐點可能需要選規格，請在美團視窗手動加購。')
        before = await self.quantity(row)
        storefront(page)
        if page.url != last[1] or (await target.text_content() or '').strip() != name:
            raise Stop('菜單已變更，請重新讀取。')
        await buttons[0].click(timeout=3500)
        for _ in range(10):
            await asyncio.sleep(.25)
            storefront(page)
            if (page.url == last[1] and await target.is_visible()
                    and (await target.text_content() or '').strip() == name
                    and await self.quantity(row) == before + 1):
                return text('已加入購物車「' + name + '」，數量增加 1。請本人核對購物車。')
        raise Stop('無法核實加購結果，請本人檢查美團購物車，切勿自動重試。')

    async def quantity(self, row):
        values = await row.eval_on_selector_all(COUNT, r"""els => els
          .filter(el => el.checkVisibility({opacityProperty:true, visibilityProperty:true}))
          .map(el => el.getAttribute('aria-valuenow') || el.textContent.trim())
          .filter(v => /^\d{1,3}$/.test(v))""")
        if len(values) > 1:
            raise Stop('無法確認數量，請本人檢查購物車。')
        return int(values[0]) if values else 0

    async def call(self, name, args):
        if name not in TOOLS:
            raise Stop('不支援的美團工具。')
        async with self.lock:
            storefront(self.page)
            try:
                if name == 'fetch_meituan_content':
                    return await self.listing()
                if name == 'smart_scroll':
                    distance = args.get('distance')
                    if type(distance) is not int or not 0 < abs(distance) <= 1600:
                        raise Stop('捲動距離請輸入非零整數，最多 1600 像素。')
                    self.last = None
                    await self.upstream['call_tool'](name, args)
                    storefront(self.page)
                    return text('已發送捲動操作，請重新讀取目前列表。')
                dish = name == 'add_food_to_cart'
                return await self.choose(args.get('food_name' if dish else 'text'), dish)
            except Stop:
                raise
            except Exception:
                self.last = None
                raise Stop('無法核實美團操作結果。請本人檢查頁面與購物車，切勿自動重試。') from None


def bind(upstream, page):
    session = Session(upstream, page)
    server = upstream['server']

    @server.list_tools()
    async def listing():
        tools = await upstream['list_tools']()
        if {tool.name for tool in tools} != TOOLS.keys():
            raise Stop('美團 MCP 工具清單已變更。')
        for tool in tools:
            tool.description = TOOLS[tool.name]
            schema = tool.inputSchema
            schema['additionalProperties'] = False
            for key, field in schema.get('properties', {}).items():
                if key == 'distance':
                    field.update(minimum=-1600, maximum=1600)
                else:
                    field.update(minLength=2, maxLength=90)
        return tools

    server.call_tool()(session.call)
    return session


async def main():
    file, digest, *flags = sys.argv[1:]
    upstream = load_upstream(Path(file), digest)
    if flags == ['--check']:
        bind(upstream, None)
        return await upstream['main']()

    profile = Path.cwd() / 'meituan-browser'
    if profile.is_symlink():
        raise Stop('美團設定檔不可使用連結。')
    profile.mkdir(mode=0o700, exist_ok=True)
    async with async_playwright() as pw:
        context = await pw.chromium.launch_persistent_context(
            profile, chromium_sandbox=True, headless=False, accept_downloads=False,
            viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True,
            user_agent=pw.devices["Pixel 5"]["user_agent"],
            locale='zh-CN', timezone_id='Asia/Shanghai',
        )
        try:
            page = context.pages[0] if context.pages else await context.new_page()
            bind(upstream, page)
            await page.goto(HOME, wait_until='commit', timeout=15000)
            await upstream['main']()
        finally:
            await context.close()


if __name__ == '__main__':
    asyncio.run(main())
