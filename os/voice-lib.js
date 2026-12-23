/* 精選聲音庫（window.YWVoiceLib）——建立角色、「聲音與通話」換聲音時共用的那份清單（os/voice-pick.js 用）

   每一筆
     k   我們自己的代號（只在 JS 與存檔裡；不進畫面）
     n   顯示的名字（我們取的繁體中文名，不是供應商的名字）
     p   供應商：elevenlabs／fish
     id  供應商的聲音代碼（只在 JS 裡，畫面上一律用陣列索引對回來）
     g   性別：f 女聲／m 男聲／n 中性
     a   年齡感：teen 少年少女／young 青年／adult 成熟
     l   語言：zh-TW 國語（台灣口音）／zh-CN 普通話／zh-HK 粵語／ja-JP 日語／ko-KR 韓語／en-US 美式英語／en-GB 英式英語
     t   音色標籤（篩選與 AI 自動匹配用；跟 TAGS 同一組字）
     d   一句話描述（我們寫的）
     o   1＝餘溫原創（作者自己在 ElevenLabs 做的聲音；清單裡排最前面、加「原創」標記）
     pv  供應商公開的試聽檔網址（不用金鑰、不花額度；網址裡帶著代碼，所以只用 new Audio() 播，不放進 DOM）
     w   口音／方言（有寫才有；畫面上蓋過 l 的語言名稱，自動匹配時會往後排）

   cloud（另一份清單，格式一樣、沒有 pv）
     硅基流動（CosyVoice2，8 個）和阿里雲百煉（千問 TTS，36 個）的內建聲音。這兩家在國內可以直接連，
     但沒有現成的試聽檔，要連上之後才能用自己的額度唸來聽，所以連上那一家之後才出現在「精選」裡（os/voice-pick.js 的 pool）。
     名字：硅基流動沿用原本的英文名，百煉用官方的中文名（轉繁體）；描述、音色標籤是我們照官方說明寫的，沒有逐一試聽過。
     沒有放進來的：像小孩的聲音、只適合俄／西／義／德／法文的聲音。

   怎麼挑出來的（2026-12-05）
   ・ElevenLabs：只用免費的清單端點 GET /v1/shared-voices（language=zh／ja／en，accent=cantonese，gender、age 篩選，
     sort=usage_character_count_1y，一頁 100 筆，共約 600 筆候選）。留下的條件：
       free_users_allowed＝true（免費方案也能用）、live_moderation_enabled＝false、notice_period ≥ 180 天
       （notice_period 是聲音主人保證「就算下架，已經在用的人還能用多久」，不是下架通知；清單裡沒有其他下架旗標）、
       最近 7 天還有人在用（usage_character_count_7d > 0）、category 不是 famous（名人聲音）、
       名字與描述看起來不是在模仿真實的公眾人物；使用者自己的聲音（帳號裡那一個）不放進來。
       再照性別、年齡、口音平均挑，同一型只留用量最高的那一個。
     共享聲音能不能直接拿來合成：實測一次（短句、最便宜的模型）——沒有先加進帳號，用 voice_id 直接呼叫
     /v1/text-to-speech 就成功（200、audio/mpeg）。所以不用「先加進帳號」那一步；GET /v1/voices/{id} 對沒加入的共享聲音會回
     voice_not_found，這是正常的（帳號清單裡本來就沒有它）。
   ・Fish Audio：公開模型清單 GET https://api.fish.audio/model（language=zh，sort_by=task_count）不用金鑰就讀得到。
     那裡大多是名人、動漫角色的仿聲，只挑「名字本身就是在描述聲音」的幾個，而且 dmca_taken_down＝false、
     takedown_category、pvc_retire_requested_at、pvc_retire_effective_at、pvc_notice_period_months 都是空的。
     Fish 的合成用 reference_id 指定公開模型，不用先複製到自己的帳號。
   ・2026-12-06 使用者（作者）指定加入一批：中文、日語、韓語、英語共 32 個，另把兩個舊的改成使用者取的名字
     （溫柔廣東男聲 → 南風、自然英文女聲 → Hope；k 代號沒改，舊存檔照樣對得到）。名字照使用者寫的；韓語聲音的名字是「韓文 · 英文」。
     資料（性別、年齡、口音、試聽檔）來自 GET /v1/voices/{id}（作者帳號裡的）或 GET /v1/shared-voices?search={id}（共享的），
     描述是我們自己寫的。這一批沒有套上面的挑選條件：sydney、kota、sora、kim、minjun、haru 是 free_users_allowed＝false
     （免費方案的金鑰可能不能用）；kota 使用者給的代碼少了開頭的 p，照共享清單裡的 pvxGJdhknm00gMyYHtET 放。
   ・數量：國語 30（台灣口音 8、普通話 22；女聲 14、男聲 15、中性 1；其中 Fish 4）、粵語 4、日語 15、韓語 6、英語 11（英式 2），共 66；
     另外最前面有 13 個「餘溫原創」（o: 1，作者在 ElevenLabs 用「描述一個聲音」做的：普通話 7、日語 1、粵語 1、英語 3、韓語 1），共 79。
   ・韓語（ko-KR）合成用預設的 eleven_multilingual_v2（「反應快」是 eleven_flash_v2_5、「有表情」是 eleven_v3，三個都支援韓語）；
     台詞有韓文字時 index.app.js 的 ywElLang 會帶 language_code=ko。
   ・粵語聲音合成時一律走 eleven_v3＋最穩的穩定度（index.app.js 的 ywElFix；實測其他模型會念成國語腔）。
   ・舊的六個預設（PRESETS）對到最像的那一個，舊草稿、舊模板選過的預設照樣有意義。

   怎麼更新
     node tools/voice-lib/curate.mjs --check        每一筆的試聽檔還在不在（不用金鑰）
     ELEVENLABS_API_KEY=… node tools/voice-lib/curate.mjs --candidates zh   列出候選（同樣的條件），照性別、年齡、口音挑，
       自己替它取中文名字、寫一句描述、標上音色，貼進下面的 LIST。金鑰只放在環境變數，不要寫進任何檔案。
     改完跑 node tools/check/check.mjs --pages Create,Voice。 */
(function (root) {
  'use strict';
  var TAGS = ['溫柔', '清冷', '元氣', '低沉', '甜', '沙啞', '成熟', '少年感', '慵懶', '知性', '磁性', '清亮', '憂鬱'];
  var LIST = [
    // ── 餘溫原創（o: 1）：作者在 ElevenLabs 用「描述一個聲音」做的 7 個聲音，排在最前面 ──
    {"k": "peijin", "n": "裴錦", "p": "elevenlabs", "id": "mg3uPt0YrCVpmPlkQwBk", "g": "m", "a": "young", "l": "zh-CN", "t": ["溫柔", "知性"], "d": "柔和溫暖的白月光青年，像會陪你練琴的老師。", "o": 1, "pv": "https://api.us.elevenlabs.io/v1/voices/mg3uPt0YrCVpmPlkQwBk/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI1YTZmOTkwYzdkM2I0Nzg5YmY5ODNiZjU1MDlhYjI3NyIsImZpbGVuYW1lIjoiMzFiYTcxNWQtNzViNC00YmU5LWI5ZWQtMjhkMWFjYjBlYmE0Lm1wMyIsInRpbWVzdGFtcCI6MTc5NjQ5MDAwMDAwMDAwMH0%3D"},
    {"k": "jiwuyan", "n": "季無言", "p": "elevenlabs", "id": "43BRvj0xXwXwcU89YNbW", "g": "m", "a": "young", "l": "zh-CN", "t": ["憂鬱", "低沉", "慵懶"], "d": "疲倦又細膩的輕氣聲，說話慢，像在沉思的調香師。", "o": 1, "pv": "https://api.us.elevenlabs.io/v1/voices/43BRvj0xXwXwcU89YNbW/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI1YTZmOTkwYzdkM2I0Nzg5YmY5ODNiZjU1MDlhYjI3NyIsImZpbGVuYW1lIjoiYmU5NWIyM2UtYzU3OC00YzEyLWIxOTAtZWVhZjYxYWRiNmE1Lm1wMyIsInRpbWVzdGFtcCI6MTc5NjQ5MDAwMDAwMDAwMH0%3D"},
    {"k": "toka", "n": "水無瀨透花", "p": "elevenlabs", "id": "IHyIUoe1wVHgVeUhBIcC", "g": "f", "a": "young", "l": "ja-JP", "t": ["慵懶", "甜"], "d": "迷迷糊糊、軟綿綿的日語女孩，說話慢吞吞的。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/IHyIUoe1wVHgVeUhBIcC/54c2daaf-6fb8-42f1-9f1e-30667d07b27a.mp3"},
    {"k": "soda", "n": "汽水", "p": "elevenlabs", "id": "ed6JoYka4RbhmxRT8xYy", "g": "m", "a": "young", "l": "zh-CN", "t": ["元氣", "甜", "少年感"], "d": "明亮有活力、很愛笑，帶一點中性的少年感。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/ed6JoYka4RbhmxRT8xYy/f10db53a-b7fd-4b2f-a48e-41f55d012270.mp3"},
    {"k": "mint", "n": "薄荷", "p": "elevenlabs", "id": "x50pRBiLdEu1DpfpcuMF", "g": "m", "a": "young", "l": "zh-CN", "t": ["清亮", "溫柔", "少年感"], "d": "清透帶氣聲，輕輕柔柔，有點中性。", "o": 1, "pv": "https://api.us.elevenlabs.io/v1/voices/x50pRBiLdEu1DpfpcuMF/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI1YTZmOTkwYzdkM2I0Nzg5YmY5ODNiZjU1MDlhYjI3NyIsImZpbGVuYW1lIjoiNTZlMTlhYzgtYmEzYS00MjQ3LTliZWUtNzU4MmIzNDZmYjc1Lm1wMyIsInRpbWVzdGFtcCI6MTc5NjQ5MDAwMDAwMDAwMH0%3D"},
    {"k": "gzboy", "n": "南風", "p": "elevenlabs", "id": "BDTWBMWzmrzCCQ3XBzlv", "g": "m", "a": "young", "l": "zh-HK", "t": ["溫柔", "清亮"], "d": "溫柔有耐心的廣州口音粵語，帶一點氣聲。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/BDTWBMWzmrzCCQ3XBzlv/473b70b1-29c1-4867-8b61-73204f31d49c.mp3"},
    {"k": "noah", "n": "Noah", "p": "elevenlabs", "id": "vOH8h4mmjY1eWSexuECP", "g": "m", "a": "young", "l": "en-US", "t": ["溫柔", "低沉"], "d": "溫暖放鬆的美式英文，像朋友在聊天。", "o": 1, "pv": "https://api.us.elevenlabs.io/v1/voices/vOH8h4mmjY1eWSexuECP/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI1YTZmOTkwYzdkM2I0Nzg5YmY5ODNiZjU1MDlhYjI3NyIsImZpbGVuYW1lIjoiMzljN2I3YTUtNGNhOS00NTVlLWFiYWItNTQxNmJhYTc2NzY1Lm1wMyIsInRpbWVzdGFtcCI6MTc5NjQ5MDAwMDAwMDAwMH0%3D"},
    // 2026-12-06 使用者指定加入：作者帳號裡自己做的聲音（ElevenLabs「描述一個聲音」）
    {"k": "ethanen", "n": "Ethan", "p": "elevenlabs", "id": "3AVvBkRnG7bDSb8trYuM", "g": "m", "a": "young", "l": "en-US", "t": ["元氣", "清亮"], "d": "明亮清爽的美式英文青年，聊什麼都很投入。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/3AVvBkRnG7bDSb8trYuM/03ef275b-598c-4d36-a97d-7177a7c8d0fc.mp3"},
    {"k": "peach", "n": "Peach", "p": "elevenlabs", "id": "HZQSN3l2NkqJeyFotHhg", "g": "f", "a": "young", "l": "en-US", "t": ["元氣", "甜", "清亮"], "d": "明亮活潑的美式英文女孩，語氣跟著心情起伏。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/HZQSN3l2NkqJeyFotHhg/4bda8b1a-792b-4b3f-80c9-8fec4a68845a.mp3"},
    {"k": "yuna", "n": "유나 · Yuna", "p": "elevenlabs", "id": "dLb1isA44rk0mX0hc9qv", "g": "f", "a": "young", "l": "ko-KR", "t": ["元氣", "清亮"], "d": "明亮清透的首爾腔女聲，親切又有活力。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/dLb1isA44rk0mX0hc9qv/c3ed44ae-6146-49f5-90fb-91fa43b220e7.mp3"},
    {"k": "yuechen", "n": "月沉", "p": "elevenlabs", "id": "u4pzyXnIUNb0ZeXc53x6", "g": "m", "a": "young", "l": "zh-CN", "t": ["清冷", "溫柔"], "d": "清冷寡言的青年音，關心人時才會輕輕放軟。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/u4pzyXnIUNb0ZeXc53x6/bed3e55f-fad3-4a3c-a2d6-34a90f64e939.mp3"},
    {"k": "shenhai", "n": "深海", "p": "elevenlabs", "id": "hwBMt8lOLhXOnh2l4V71", "g": "m", "a": "adult", "l": "zh-CN", "t": ["低沉", "慵懶", "磁性"], "d": "深沉柔和的低音，說話慢，偶爾冒出一點幽默。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/hwBMt8lOLhXOnh2l4V71/8126fefe-2ede-4b1b-b6d4-61ce021820f7.mp3"},
    {"k": "qingchuan", "n": "清川", "p": "elevenlabs", "id": "vM1Y3AzWqXgEJxYGW5X8", "g": "m", "a": "young", "l": "zh-CN", "t": ["清亮", "溫柔", "磁性"], "d": "清澈溫柔、略帶中性的青年音，乾淨耐聽。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/vM1Y3AzWqXgEJxYGW5X8/96ebec56-578a-47fd-8530-d40dd6a5b973.mp3"},
    // ── 精選共享聲音 ──
    {"k": "anna", "n": "台灣鄰家女孩", "p": "elevenlabs", "id": "9lHjugDhwqoxA5MhX0az", "g": "f", "a": "young", "l": "zh-TW", "t": ["元氣", "清亮"], "d": "輕快自然的台灣口音，像每天一起吃午餐的朋友。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/iWxuY2XaYrWRf6GQxIUY2M0J0gJ3/voices/9lHjugDhwqoxA5MhX0az/55SoO0ERY953JPIuC271.mp3"},
    {"k": "stacy", "n": "甜美少女音", "p": "elevenlabs", "id": "hkfHEbBvdQFNX4uWHqRF", "g": "f", "a": "teen", "l": "zh-CN", "t": ["甜", "元氣"], "d": "甜甜的、帶點撒嬌，笑起來很好聽。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/caa5a1882b534d379d7d1037f8cd2248/voices/hkfHEbBvdQFNX4uWHqRF/n5W0eNZRtazdqGAfoBDR.mp3"},
    {"k": "stella", "n": "清冷御姐音", "p": "elevenlabs", "id": "BqljjWyTnrioXPCNkCd4", "g": "f", "a": "adult", "l": "zh-CN", "t": ["清冷", "成熟", "低沉"], "d": "冷淡從容，話不多，每句都很穩。", "pv": "https://api.us.elevenlabs.io/v1/voices/BqljjWyTnrioXPCNkCd4/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoiWmhOTkFOUmNqSmZGUmdLckZxRFhyZkVQcVFBMyIsImZpbGVuYW1lIjoiVDZ0dFV3V3k1WG85NmplNlo1ZncubXAzIiwidGltZXN0YW1wIjoxNzk2NDgyODAwMDAwMDAwfQ%3D%3D"},
    {"k": "sage", "n": "溫柔治癒女聲", "p": "elevenlabs", "id": "APSIkVZudNbPAwyPoeVO", "g": "f", "a": "young", "l": "zh-CN", "t": ["溫柔", "慵懶"], "d": "輕輕的、慢慢的，像睡前陪你說話。", "pv": "https://api.us.elevenlabs.io/v1/voices/APSIkVZudNbPAwyPoeVO/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiJkOGM0ZThmYmZhM2U0ZTFkYTkwZGUwMzFmMmZmYzI0NCIsImZpbGVuYW1lIjoiYTBkM2JiMjMtNDM3My00MWUyLTk1YTctMzJjMzVjOGM3OGM4Lm1wMyIsInRpbWVzdGFtcCI6MTc5NjQ4MjgwMDAwMDAwMH0%3D"},
    {"k": "julia", "n": "知性青年女聲", "p": "elevenlabs", "id": "tOuLUAIdXShmWH7PEUrU", "g": "f", "a": "young", "l": "zh-CN", "t": ["知性", "清亮"], "d": "乾淨俐落，說理清楚，有點小自信。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/lyCyP7PysDfJntM6nncwX4S69pn2/voices/tOuLUAIdXShmWH7PEUrU/cLRFoBrJT4slo9iXmsFk.mp3"},
    {"k": "tingting", "n": "軟甜台灣女孩", "p": "elevenlabs", "id": "gU2KtIu9OZWy3KqiqNj6", "g": "f", "a": "teen", "l": "zh-TW", "t": ["甜", "溫柔"], "d": "軟軟的台灣腔，說話時帶著笑。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/1Wi7ZTcHCLVjU7jHGVJ7y5jZVIw1/voices/gU2KtIu9OZWy3KqiqNj6/lyK68Sk7deNUMy7K3vC1.mp3"},
    {"k": "chihiro", "n": "清甜女聲", "p": "elevenlabs", "id": "NIqnuIdrAT3LLSSxN05L", "g": "f", "a": "young", "l": "zh-TW", "t": ["甜", "清亮", "溫柔"], "d": "清透又溫和，適合安靜的聊天。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/HuCnBtMSFaTypirYF938vsnGIBE3/voices/NIqnuIdrAT3LLSSxN05L/W5NCBxuDIPvmx0SCNvHb.mp3"},
    {"k": "yun", "n": "溫婉姐姐音", "p": "elevenlabs", "id": "YxbjaPemDJV2xlfvkiIG", "g": "f", "a": "adult", "l": "zh-CN", "t": ["溫柔", "成熟", "知性"], "d": "優雅溫婉，像會替你泡茶的姐姐。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/KID6bP63XXPAUsepL8rvencoBQ43/voices/YxbjaPemDJV2xlfvkiIG/eac85287-2f97-44c8-9c5c-928d15ecf30d.mp3"},
    {"k": "jane", "n": "低聲慵懶女聲", "p": "elevenlabs", "id": "0Aj540a9UWvQPWdx9Zq4", "g": "f", "a": "adult", "l": "zh-TW", "t": ["慵懶", "低沉"], "d": "低低的、慢慢的，深夜電台的感覺。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/FQO0uAe1zIfirxyxjp4BRUl5ML13/voices/0Aj540a9UWvQPWdx9Zq4/3c665ef9-133e-4807-adc1-0e0ac33eecc4.mp3"},
    {"k": "mingyao", "n": "憂傷文藝女聲", "p": "elevenlabs", "id": "JZLpE3AGwpKYZI2X65hN", "g": "f", "a": "adult", "l": "zh-CN", "t": ["憂鬱", "溫柔"], "d": "帶著心事的聲音，適合多愁善感的角色。", "pv": "https://api.us.elevenlabs.io/v1/voices/JZLpE3AGwpKYZI2X65hN/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoiYUhMd2o5WmtLb1dnUHluMERRbmhmZkF5ZXphMiIsImZpbGVuYW1lIjoiNDJ2ZkFFZmwxUEdoZVFXajBEZkMubXAzIiwidGltZXN0YW1wIjoxNzk2NDgyODAwMDAwMDAwfQ%3D%3D"},
    {"k": "lily", "n": "活力甜心音", "p": "elevenlabs", "id": "ncfVpckS6VF8edUd8USJ", "g": "f", "a": "teen", "l": "zh-CN", "t": ["元氣", "甜"], "d": "精神滿滿，節奏輕快，很會撒嬌。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/448b28afe32e48b68f955b056e6f52e9/voices/ncfVpckS6VF8edUd8USJ/OV8HyVeLjrBbPYmUMzCV.mp3"},
    {"k": "ling", "n": "沉穩台灣女聲", "p": "elevenlabs", "id": "Z8Aisvg1z70p27kGvkZZ", "g": "f", "a": "adult", "l": "zh-TW", "t": ["知性", "成熟"], "d": "穩重踏實，像可靠的前輩。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/QSwtaUNyT8TthyKKrkMIXL2hGrI2/voices/Z8Aisvg1z70p27kGvkZZ/b7cb87fa-deea-4daf-91a0-abd9e4785744.mp3"},
    {"k": "jamesgao", "n": "溫暖大哥哥", "p": "elevenlabs", "id": "4VZIsMPtgggwNg7OXbPY", "g": "m", "a": "adult", "l": "zh-CN", "t": ["溫柔", "成熟"], "d": "溫和友善，聽了讓人安心。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/qCmCyqVqIbevIuA9FVI25BpgadC2/voices/4VZIsMPtgggwNg7OXbPY/9fLlmDXPhO819IAIRK44.mp3"},
    {"k": "evan", "n": "溫柔低音", "p": "elevenlabs", "id": "MI36FIkp9wRP7cpWKPTl", "g": "m", "a": "young", "l": "zh-CN", "t": ["溫柔", "低沉"], "d": "低低的、很穩，像學長在旁邊說話。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/Z4YmgeFNh2To6n9dYoppEePJeMr1/voices/MI36FIkp9wRP7cpWKPTl/ZdfInoVLSM5izvMkRQFp.mp3"},
    {"k": "yu", "n": "元氣少年音", "p": "elevenlabs", "id": "fQj4gJSexpu8RDE2Ii5m", "g": "m", "a": "teen", "l": "zh-TW", "t": ["元氣", "少年感"], "d": "有精神、有朝氣的台灣少年。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/8OXM7U7aZFcKI05Whl3sOM2HBaN2/voices/fQj4gJSexpu8RDE2Ii5m/xXnDtL0jvbLE622bVoEA.mp3"},
    {"k": "jason", "n": "磁性低音", "p": "elevenlabs", "id": "DowyQ68vDpgFYdWVGjc3", "g": "m", "a": "adult", "l": "zh-CN", "t": ["磁性", "低沉"], "d": "低沉有磁性，說話很有分量。", "pv": "https://api.us.elevenlabs.io/v1/voices/DowyQ68vDpgFYdWVGjc3/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiJmMTdlNzY0YjQ2MzU0OTM0YWViOTFhNDRkNDRiN2ZkMyIsImZpbGVuYW1lIjoiWjh6bnNZaXJXRTV3RVhNM1MxdTIubXAzIiwidGltZXN0YW1wIjoxNzk2NDgyODAwMDAwMDAwfQ%3D%3D"},
    {"k": "martin", "n": "沙啞大叔音", "p": "elevenlabs", "id": "WuLq5z7nEcrhppO0ZQJw", "g": "m", "a": "adult", "l": "zh-CN", "t": ["沙啞", "低沉", "成熟"], "d": "帶一點沙啞，嚴肅、有故事。", "pv": "https://storage.googleapis.com/eleven-public-prod/custom/voices/WuLq5z7nEcrhppO0ZQJw/VQoMkMi8aSXSAwz6NHzh.mp3"},
    {"k": "kevin", "n": "沉穩台灣男聲", "p": "elevenlabs", "id": "BrbEfHMQu0fyclQR7lfh", "g": "m", "a": "adult", "l": "zh-TW", "t": ["成熟", "知性"], "d": "自然、穩重的台灣口音。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/b5Zp2CfP11gb1M1Z0C1qw5rmVBh1/voices/BrbEfHMQu0fyclQR7lfh/ce3695e5-8510-40c7-925d-96d49a59c266.mp3"},
    {"k": "haoran", "n": "沉穩大叔音", "p": "elevenlabs", "id": "pU9NaAwkoR3v0Mrg3uKz", "g": "m", "a": "adult", "l": "zh-CN", "t": ["低沉", "成熟"], "d": "又深又穩，可靠的長輩。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/H79ZdRWHdQYLqHU5CQ9Fcdf6iE63/voices/pU9NaAwkoR3v0Mrg3uKz/OyAgLV46qFj8zWNuBRLa.mp3"},
    {"k": "steven", "n": "清冷青年音", "p": "elevenlabs", "id": "M0TrFmFeBJS9H4xzdk8Z", "g": "m", "a": "young", "l": "zh-CN", "t": ["清冷", "低沉"], "d": "低聲、平靜，話少但溫和。", "pv": "https://api.us.elevenlabs.io/v1/voices/M0TrFmFeBJS9H4xzdk8Z/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoiOXpId1JuQTc1ZVdEQW5BeHNNeVpJY3hwNGZyMSIsImZpbGVuYW1lIjoiMmcwS1NuaGVNb2ZzU2d1SkJKc2YubXAzIiwidGltZXN0YW1wIjoxNzk2NDgyODAwMDAwMDAwfQ%3D%3D"},
    {"k": "danyu", "n": "清亮少年音", "p": "elevenlabs", "id": "BWN0mOtkGHghA3CYFzFK", "g": "m", "a": "teen", "l": "zh-CN", "t": ["清亮", "少年感"], "d": "乾淨清爽，像剛上大學的男生。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/fu2LfBnTx4bUl3m39eC5X07W76w1/voices/BWN0mOtkGHghA3CYFzFK/zSqqkKsBASRwe6uZSbGR.mp3"},
    {"k": "ethan", "n": "慵懶磁性男聲", "p": "elevenlabs", "id": "brChkoggsUHF1stW6omH", "g": "m", "a": "adult", "l": "zh-CN", "t": ["慵懶", "磁性", "低沉"], "d": "低低的、慢慢的，有點撩人。", "pv": "https://api.us.elevenlabs.io/v1/voices/brChkoggsUHF1stW6omH/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI5YWE4NTU0NjE0NGM0MTgyYTdjYWYxMzhiYTQwOTVlZiIsImZpbGVuYW1lIjoidUQySkIzbGpJVXRUQkJ5ZzBxancubXAzIiwidGltZXN0YW1wIjoxNzk2NDgyODAwMDAwMDAwfQ%3D%3D"},
    {"k": "yaoyuan", "n": "暖甜男友音", "p": "elevenlabs", "id": "R55vTH9XmVSyAcM6YvtV", "g": "m", "a": "young", "l": "zh-TW", "t": ["溫柔", "甜"], "d": "溫暖親切的台灣男生。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/Tx9G0iZwRqa73wUCUuWX3kFoJ2I2/voices/R55vTH9XmVSyAcM6YvtV/Gz0n3eMNN70YvMVupsSq.mp3"},
    {"k": "aman", "n": "耳語系男聲", "p": "elevenlabs", "id": "Z5oklYidFFuqcVQNGzYK", "g": "m", "a": "young", "l": "zh-CN", "t": ["溫柔", "慵懶"], "d": "很輕的氣聲，像在耳邊說話。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/34efce2586ed49969be41a03bd076862/voices/Z5oklYidFFuqcVQNGzYK/N1NfNBo1FaY8gFCAy6Jm.mp3"},
    {"k": "adriansun", "n": "中性清亮", "p": "elevenlabs", "id": "br5zxCrqmrANOZvHTTrb", "g": "n", "a": "young", "l": "zh-CN", "t": ["清亮", "少年感"], "d": "明亮乾淨，不分男女的聲線。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/34d015f37687483290b3eddab64c52db/voices/br5zxCrqmrANOZvHTTrb/Va34bnu2bZ41BLfK3bVc.mp3"},
    {"k": "chloe", "n": "元氣港女", "p": "elevenlabs", "id": "n4xdXKggn5lFcXFYE4TA", "g": "f", "a": "young", "l": "zh-HK", "t": ["元氣", "清亮"], "d": "語速快、很有活力的香港女生。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/WF8D5xsr4UXPEoEAUXBrEYwvG5m1/voices/n4xdXKggn5lFcXFYE4TA/nrqRRy0OoUfGzbhnrSdP.mp3"},
    {"k": "life", "n": "溫柔粵語女聲", "p": "elevenlabs", "id": "xOyqA5sPlDFS7VD5wa3P", "g": "f", "a": "adult", "l": "zh-HK", "t": ["溫柔", "成熟"], "d": "溫柔平和、娓娓道來的粵語。", "pv": "https://api.us.elevenlabs.io/v1/voices/xOyqA5sPlDFS7VD5wa3P/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiJhYzEyNzY0YTg5OTE0MTZiYmIzNjhiMDM3M2Q4YmNhOSIsImZpbGVuYW1lIjoiZjllZTBkNDItMWE0Ny00MDM1LWExOGQtMzNmNjMwZDVmNmE1Lm1wMyIsInRpbWVzdGFtcCI6MTc5NjQ4MjgwMDAwMDAwMH0%3D"},
    {"k": "tung", "n": "爽朗粵語少年", "p": "elevenlabs", "id": "OjkyUe8dIihIFvOisuvM", "g": "m", "a": "young", "l": "zh-HK", "t": ["元氣", "少年感"], "d": "風趣爽朗的香港男生。", "pv": "https://api.us.elevenlabs.io/v1/voices/OjkyUe8dIihIFvOisuvM/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ1c2VyX2lkIjoiQ0lGeGIxTkRQM2RqRG9XMHQ0NVNxVUNOdDEzMyIsImZpbGVuYW1lIjoiQWlCY21GZ2V0NnRJaWdEWUZMMGEubXAzIiwidGltZXN0YW1wIjoxNzk2NDgyODAwMDAwMDAwfQ%3D%3D"},
    {"k": "felix", "n": "沉穩粵語男聲", "p": "elevenlabs", "id": "KuIqDaMc7NB5yIasXZ0d", "g": "m", "a": "adult", "l": "zh-HK", "t": ["成熟", "低沉"], "d": "平靜沉穩的粵語。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/e217c3d0173546ce9204e82c48db6e43/voices/KuIqDaMc7NB5yIasXZ0d/289cfb9f-d6af-4e1c-ad80-7413440271c7.mp3"},
    {"k": "kuon", "n": "元氣日系少女", "p": "elevenlabs", "id": "B8gJV1IhpuegLxdpXFOE", "g": "f", "a": "teen", "l": "ja-JP", "t": ["元氣", "甜"], "d": "開朗清亮的日語少女音。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/5InJxTNw62QKlkwHZntu42lkOMk1/voices/B8gJV1IhpuegLxdpXFOE/38bca842-43a2-4be7-9fbd-0097cca97d45.mp3"},
    {"k": "shizuka", "n": "溫柔日系女聲", "p": "elevenlabs", "id": "WQz3clzUdMqvBf0jswZQ", "g": "f", "a": "young", "l": "ja-JP", "t": ["溫柔"], "d": "自然柔和的日語。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/RMHdgNhg2pS9x3XNkTco8dWZO9K2/voices/WQz3clzUdMqvBf0jswZQ/i6AmEdWw199PgEgmzXn0.mp3"},
    {"k": "ishibashi", "n": "慵懶日系青年", "p": "elevenlabs", "id": "Mv8AjrYZCBkdsmDHNwcB", "g": "m", "a": "young", "l": "ja-JP", "t": ["慵懶", "沙啞", "磁性"], "d": "帶點煙嗓的日語青年。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/smdM9RgSCIge9Dbjj1mxNOLqVtn1/voices/Mv8AjrYZCBkdsmDHNwcB/BzyYgIBOY4ecjGAkbfEJ.mp3"},
    {"k": "kenzo", "n": "沉靜日系男聲", "p": "elevenlabs", "id": "b34JylakFZPlGS0BnwyY", "g": "m", "a": "young", "l": "ja-JP", "t": ["清冷", "知性"], "d": "冷靜、輕聲的日語。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/27aHAGxlxQTnqsfNkGU7nAoYC7J3/voices/b34JylakFZPlGS0BnwyY/91470e05-c687-43d7-b770-09449b622e63.mp3"},
    {"k": "hope", "n": "Hope", "p": "elevenlabs", "id": "OYTbf65OHHFELVut7v2H", "g": "f", "a": "young", "l": "en-US", "t": ["清亮", "溫柔"], "d": "自然清楚的美式英文。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/sD92HnMHS9WZLXKNTKxmnC8XmJ32/voices/OYTbf65OHHFELVut7v2H/kTLS0DfvlR1QTyjUzOiT.mp3"},
    {"k": "mark", "n": "自然英文男聲", "p": "elevenlabs", "id": "UgBBYS2sOqTuMpoF3BR0", "g": "m", "a": "young", "l": "en-US", "t": ["元氣"], "d": "像朋友聊天的美式英文。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/f94e260200764678babc807b935bfb0b/voices/UgBBYS2sOqTuMpoF3BR0/0Oc7jiXwWN9kRTXfQsmw.mp3"},
    {"k": "christopher", "n": "溫和英倫男聲", "p": "elevenlabs", "id": "G17SuINrv2H9FC6nvetn", "g": "m", "a": "adult", "l": "en-GB", "t": ["溫柔", "成熟"], "d": "溫和可靠的英式英文。", "pv": "https://storage.googleapis.com/eleven-public-prod/custom/voices/G17SuINrv2H9FC6nvetn/ofEmJDtVvrmeL3OEs0ig.mp3"},
    // 2026-12-06 使用者指定加入的共享聲音（中文、日語、韓語、英語）
    {"k": "xinghe", "n": "星河", "p": "elevenlabs", "id": "lt7GBaCoAHWbT7JSZ5Xs", "g": "m", "a": "young", "l": "zh-CN", "t": ["溫柔", "磁性"], "d": "溫暖自然又有磁性，適合輕鬆聊天。", "pv": "https://api.us.elevenlabs.io/v1/voices/lt7GBaCoAHWbT7JSZ5Xs/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiIyY2M1ZjVmMTFhYzY0M2U3ODJjNmVlY2ViMTNmMzUzZiIsImZpbGVuYW1lIjoiTzIwaVMwTlNkUlEyQnBoWFRYNG8ubXAzIiwidGltZXN0YW1wIjoxNzk2NTQ0MDAwMDAwMDAwfQ%3D%3D"},
    {"k": "sameno", "n": "sameno", "p": "elevenlabs", "id": "hMK7c1GPJmptCzI4bQIu", "g": "f", "a": "young", "l": "ja-JP", "t": ["甜", "溫柔", "清亮"], "d": "清透甜美的日語女聲，像童話裡的天使。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/a3c6d5f3415a419386fef3f38b7a23cd/voices/hMK7c1GPJmptCzI4bQIu/VlW4Rtsov6JM92J4sl6T.mp3"},
    {"k": "kurumin", "n": "くるみん", "p": "elevenlabs", "id": "UiDW9qKjB9LaJDdoINsZ", "g": "f", "a": "teen", "l": "ja-JP", "t": ["甜", "元氣"], "d": "可愛甜美的動畫系日語少女。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/758e13740394414793ba08d8d77009bb/voices/UiDW9qKjB9LaJDdoINsZ/XMQOIw9aGQ3OVO1cpTj4.mp3"},
    {"k": "koto", "n": "琴", "p": "elevenlabs", "id": "DUaaauk49y0Nnf8ba7Ak", "g": "f", "a": "young", "l": "ja-JP", "t": ["甜", "溫柔"], "d": "柔和甜美的日語女聲，說話輕輕的很療癒。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/81c414457e4f4f09b06ae031f66a5bf0/voices/DUaaauk49y0Nnf8ba7Ak/yEtE00JnKlQ9gjR19YS6.mp3"},
    {"k": "kano", "n": "鹿乃", "p": "elevenlabs", "id": "OSwaPSNdfituxkWcjlkR", "g": "f", "a": "teen", "l": "ja-JP", "t": ["元氣", "甜"], "d": "活潑開朗的動畫系日語少女。", "pv": "https://api.us.elevenlabs.io/v1/voices/OSwaPSNdfituxkWcjlkR/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI1ZjJiZjljYjQyZGQ0MTkyODk2NmFlN2FmODVmOGY3OSIsImZpbGVuYW1lIjoiUklQQXBydVVNMnNJdFJWVEIydVgubXAzIiwidGltZXN0YW1wIjoxNzk2NTQ0MDAwMDAwMDAwfQ%3D%3D"},
    {"k": "ryo", "n": "ryo", "p": "elevenlabs", "id": "jyogAI7BN5DyoykAgSk6", "g": "m", "a": "adult", "l": "ja-JP", "t": ["低沉", "成熟"], "d": "低沉冷靜的日語男聲，適合沉著的角色。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/1987b1a0a5ab4636876773e798880c17/voices/jyogAI7BN5DyoykAgSk6/gTYM730Pssi1vsUfBbhd.mp3"},
    {"k": "ritsu", "n": "律", "p": "elevenlabs", "id": "A4AyGcPAjb1pHgflyZZp", "g": "m", "a": "young", "l": "ja-JP", "t": ["清亮", "溫柔"], "d": "王子系的日語青年，優雅又帶點夢幻。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/cda515cc56d4408fbffd3f464fc33f4f/voices/A4AyGcPAjb1pHgflyZZp/Fxw3m7egebTQzEoB6lXz.mp3"},
    {"k": "haru", "n": "春", "p": "elevenlabs", "id": "vY4PC2kSleyw73YRUOI6", "g": "m", "a": "young", "l": "ja-JP", "t": ["溫柔", "甜"], "d": "甜甜的日語男友音，溫柔又療癒。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/ef905fa234f44ef5a753e44b6b5d1c47/voices/vY4PC2kSleyw73YRUOI6/KE5RKZuKnSGEAfVk0f0M.mp3"},
    {"k": "ken", "n": "健", "p": "elevenlabs", "id": "mWOVfPBSOPWsUxKpIoEg", "g": "m", "a": "young", "l": "ja-JP", "t": ["溫柔", "甜", "慵懶"], "d": "慢條斯理的日語王子音，溫柔得像在念童話。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/76a73de652fd423c96e10f45dd184a7b/voices/mWOVfPBSOPWsUxKpIoEg/KT3EamjPmR37P2wYJboC.mp3"},
    {"k": "goro", "n": "五郎", "p": "elevenlabs", "id": "OixLI492Bx532sSKQRim", "g": "m", "a": "adult", "l": "ja-JP", "t": ["元氣", "成熟"], "d": "道地關西腔的日語大叔，直爽又好笑。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/25f5fffc689b4e6d86b1e8fe3edadd6a/voices/OixLI492Bx532sSKQRim/LNecNmCnJfHngasQ18vI.mp3"},
    {"k": "takayuki", "n": "隆幸", "p": "elevenlabs", "id": "ScPQKLRUjviCkw0qP47u", "g": "m", "a": "young", "l": "ja-JP", "t": ["磁性", "低沉", "知性"], "d": "溫暖清楚、低音飽滿的日語男聲，戲路很廣。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/7942b63d6e474cdaaa3b4cc428f64978/voices/ScPQKLRUjviCkw0qP47u/LOU6LEu5r8F87Bw47Usl.mp3"},
    {"k": "hikari", "n": "光", "p": "elevenlabs", "id": "ZUGgdvOA3Ci1wlNYW0yJ", "g": "m", "a": "adult", "l": "ja-JP", "t": ["沙啞", "元氣"], "d": "帶點沙啞的活力日語男聲，也能演可疑的角色。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/7942b63d6e474cdaaa3b4cc428f64978/voices/ZUGgdvOA3Ci1wlNYW0yJ/8ioOEq1HlWzi1N8x7io8.mp3"},
    {"k": "su", "n": "수 · Su", "p": "elevenlabs", "id": "fucCZkuDBeKO8ZpPNr6N", "g": "f", "a": "adult", "l": "ko-KR", "t": ["溫柔", "成熟"], "d": "舒服自在的韓語女聲，像親切的姐姐。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/8dc2eb7c8669482bb9c4343eca051d1b/voices/fucCZkuDBeKO8ZpPNr6N/OVXa3Z8niwzX4LMbNwu6.mp3"},
    {"k": "sora", "n": "소라 · sora", "p": "elevenlabs", "id": "R57C1ECBzXRSHUbNYPYx", "g": "f", "a": "young", "l": "ko-KR", "t": ["元氣", "清亮"], "d": "自然有表情的首爾腔女聲，聊起天來很順。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/22bf7ba5cdee426dbdc88707523ead0d/voices/R57C1ECBzXRSHUbNYPYx/48c92d26-b601-41ea-98c2-6bca43040fcb.mp3"},
    {"k": "kim", "n": "김 · Kim", "p": "elevenlabs", "id": "tdOXMhPhFbhsML7xHZdc", "g": "m", "a": "young", "l": "ko-KR", "t": ["清亮", "少年感"], "d": "年輕自然的韓語男聲，乾淨好入耳。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/1454f291fde94cbf8661426c40014a02/voices/tdOXMhPhFbhsML7xHZdc/e4bff107-4caa-437e-9a1f-e11b3ff114d2.mp3"},
    {"k": "yubi", "n": "유비 · Yu-Bi", "p": "elevenlabs", "id": "w5lItzLdYvX99qFNZg2J", "g": "m", "a": "adult", "l": "ko-KR", "t": ["低沉", "磁性", "成熟"], "d": "渾厚有威嚴的韓語男聲，適合王者或首領。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/57d5da017adf44a587be0e6741a5245b/voices/w5lItzLdYvX99qFNZg2J/hJLi7Famz5PctJd9FV4s.mp3"},
    {"k": "jin", "n": "진 · Jin", "p": "elevenlabs", "id": "2yNXOIO2Ytr6o8D3ZsRC", "g": "m", "a": "young", "l": "ko-KR", "t": ["溫柔", "低沉", "磁性"], "d": "輕聲貼耳的韓語男聲，低低的很有共鳴。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/57d5da017adf44a587be0e6741a5245b/voices/2yNXOIO2Ytr6o8D3ZsRC/qG1Yh0J4uoRiCBy2HBy3.mp3"},
    {"k": "minjun", "n": "민준 · minjun", "p": "elevenlabs", "id": "DkAJhrMznCtWh38YrjTv", "g": "m", "a": "young", "l": "ko-KR", "t": ["知性", "溫柔"], "d": "穩定自然的首爾腔男聲，適合說故事、念書。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/71698927d3c54f23b0f26e3285f310e7/voices/DkAJhrMznCtWh38YrjTv/8TuWen1jDXz5lEFELwJT.mp3"},
    {"k": "quibble", "n": "Quibble", "p": "elevenlabs", "id": "8BzjalMgEzfm9kp80AYY", "g": "m", "a": "adult", "l": "en-US", "t": ["元氣", "沙啞"], "d": "古靈精怪的卡通嗓，誇張又逗趣。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/e3e318c12d324e7ea2b7bf57dbf99261/voices/8BzjalMgEzfm9kp80AYY/oY735w4enzkZ0MUuZGEQ.mp3"},
    {"k": "severin", "n": "Severin", "p": "elevenlabs", "id": "ib8aaABAPZQpTo6hx8Jr", "g": "m", "a": "adult", "l": "en-GB", "t": ["成熟", "低沉", "知性"], "d": "沉穩威嚴的英式英文，像不怒自威的君王。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/f1affe425a5841d88b0c1f6aa4666fc0/voices/ib8aaABAPZQpTo6hx8Jr/byGFjo8l9l8IIGiY4vDg.mp3"},
    {"k": "brian", "n": "Brian", "p": "elevenlabs", "id": "gPPH6SLdL8XSX6GNJ40G", "g": "m", "a": "adult", "l": "en-US", "t": ["低沉", "溫柔", "成熟"], "d": "低沉友善的美式英文，像博學又親切的大哥。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/84bfa28459634f8fb30ca6e5a8643fd4/voices/gPPH6SLdL8XSX6GNJ40G/qbaemxmSQxwPLNeQhGdy.mp3"},
    {"k": "sam", "n": "Sam", "p": "elevenlabs", "id": "scOwDtmlUjD3prqpp97I", "g": "m", "a": "adult", "l": "en-US", "t": ["溫柔", "成熟"], "d": "溫暖清楚的美式英文，說明事情有條不紊。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/60df5e8e85434c87b586860524fe605c/voices/scOwDtmlUjD3prqpp97I/tjCTVpjaOxteXatbVF2L.mp3"},
    {"k": "kota", "n": "Kota", "p": "elevenlabs", "id": "pvxGJdhknm00gMyYHtET", "g": "f", "a": "adult", "l": "en-US", "t": ["磁性", "成熟"], "d": "圓潤飽滿的美式英文，溫暖又帶點神祕感。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/8f68264023ce481db070132bbcc70ff5/voices/pvxGJdhknm00gMyYHtET/3p2oi817fk3v9AWJKgYL.mp3"},
    {"k": "misa", "n": "Misa", "p": "elevenlabs", "id": "XlDdozLmuTofIxK4BjPD", "g": "f", "a": "young", "l": "en-US", "t": ["溫柔", "甜", "慵懶"], "d": "輕柔甜美的美式英文，帶一點氣泡音，慢慢地聊。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/2333a89fbe7243f3a576def3db309d76/voices/XlDdozLmuTofIxK4BjPD/o6PDWE5V8lgAGZYfTICz.mp3"},
    {"k": "sydney", "n": "Sydney", "p": "elevenlabs", "id": "JDPatEvlpEV4gU041hTM", "g": "f", "a": "young", "l": "en-US", "t": ["沙啞", "慵懶", "溫柔"], "d": "微啞撩人的美式英文，像深夜講電話的女友。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/1OyFVG41A4VxpjESQpCiJFRjRaA3/voices/JDPatEvlpEV4gU041hTM/ZEnw6L5qW8zOVsrpTDwT.mp3"},
    {"k": "autumn", "n": "Autumn", "p": "elevenlabs", "id": "xlicDQTKpL4FQEp0IehJ", "g": "f", "a": "adult", "l": "en-US", "t": ["低沉", "溫柔", "成熟"], "d": "溫暖帶煙嗓的低音女聲，適合安靜地說故事。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/13edee8ee2424f7ab0ff44f7aea686b7/voices/xlicDQTKpL4FQEp0IehJ/932af16c-d19d-4fff-aea3-dc2f6ef957a6.mp3"},
    {"k": "fgentle", "n": "抑揚溫柔女聲", "p": "fish", "id": "faccba1a8ac54016bcfc02761285e67f", "g": "f", "a": "young", "l": "zh-CN", "t": ["溫柔", "甜"], "d": "抑揚頓挫，溫柔好聽。", "pv": "https://platform.r2.fish.audio/task/67a8fd3936304523b52b639aa54d4aeb.mp3"},
    {"k": "fstudent", "n": "畢業季女學生", "p": "fish", "id": "a1417155aa234890aab4a18686d12849", "g": "f", "a": "teen", "l": "zh-CN", "t": ["溫柔", "憂鬱"], "d": "柔和帶點感傷，像畢業季的女孩。", "pv": "https://platform.r2.fish.audio/task/7f77870798e34022b049a783411fec7c.mp3"},
    {"k": "fnatural", "n": "自然沉穩男聲", "p": "fish", "id": "29a7eea9ed484ef6b175da9bcfb49979", "g": "m", "a": "adult", "l": "zh-CN", "t": ["成熟", "知性"], "d": "說話自然、節奏從容。", "pv": "https://platform.r2.fish.audio/task/566c2d2a984a41cd81d507f37634a441.mp3"},
    {"k": "fmid", "n": "溫和中年男聲", "p": "fish", "id": "68321400e5fa458e8388a49a27800908", "g": "m", "a": "adult", "l": "zh-CN", "t": ["溫柔", "成熟"], "d": "溫和親切，像值得信任的長輩。", "pv": "https://platform.r2.fish.audio/task/b537d8eb8eb447029b003accc42bf97b.mp3"}

  ];
  // 舊的六個預設（只調瀏覽器的語速、音高）→ 聲音庫裡最像的那一個
  var PRESETS = { cool: 'steven', soft: 'evan', bright: 'yu', sweet: 'stacy', calm: 'haoran', clear: 'adriansun' };
  // 國內可以直接連的兩家（連上之後才出現）：硅基流動 8 個、阿里雲百煉 36 個
  var CLOUD = [
    {"k": "sf-alex", "n": "Alex", "p": "siliconflow", "id": "alex", "g": "m", "a": "adult", "l": "zh-CN", "t": ["低沉", "成熟"], "d": "沉穩的男聲，說話不急不徐。"},
    {"k": "sf-benjamin", "n": "Benjamin", "p": "siliconflow", "id": "benjamin", "g": "m", "a": "adult", "l": "zh-CN", "t": ["低沉", "磁性"], "d": "低沉的男聲，適合深夜慢慢聊。"},
    {"k": "sf-charles", "n": "Charles", "p": "siliconflow", "id": "charles", "g": "m", "a": "adult", "l": "zh-CN", "t": ["磁性", "成熟"], "d": "有磁性的男聲，咬字從容。"},
    {"k": "sf-david", "n": "David", "p": "siliconflow", "id": "david", "g": "m", "a": "young", "l": "zh-CN", "t": ["元氣", "清亮"], "d": "輕快的男聲，像心情很好的朋友。"},
    {"k": "sf-anna", "n": "Anna", "p": "siliconflow", "id": "anna", "g": "f", "a": "adult", "l": "zh-CN", "t": ["知性", "成熟"], "d": "沉穩的女聲，說話有條理。"},
    {"k": "sf-bella", "n": "Bella", "p": "siliconflow", "id": "bella", "g": "f", "a": "young", "l": "zh-CN", "t": ["元氣", "清亮"], "d": "情緒飽滿的女聲，很有感染力。"},
    {"k": "sf-claire", "n": "Claire", "p": "siliconflow", "id": "claire", "g": "f", "a": "young", "l": "zh-CN", "t": ["溫柔"], "d": "溫柔的女聲，輕聲細語。"},
    {"k": "sf-diana", "n": "Diana", "p": "siliconflow", "id": "diana", "g": "f", "a": "young", "l": "zh-CN", "t": ["元氣", "甜"], "d": "開朗的女聲，聽起來在笑。"},
    {"k": "bl-cherry", "n": "芊悅", "p": "bailian", "id": "Cherry", "g": "f", "a": "young", "l": "zh-CN", "t": ["元氣", "清亮"], "d": "陽光、親切自然的年輕女聲。"},
    {"k": "bl-serena", "n": "蘇瑤", "p": "bailian", "id": "Serena", "g": "f", "a": "young", "l": "zh-CN", "t": ["溫柔"], "d": "溫柔的年輕女聲，輕輕地說。"},
    {"k": "bl-ethan", "n": "晨煦", "p": "bailian", "id": "Ethan", "g": "m", "a": "young", "l": "zh-CN", "t": ["元氣", "溫柔"], "d": "溫暖有朝氣的男聲，帶一點北方口音。"},
    {"k": "bl-chelsie", "n": "千雪", "p": "bailian", "id": "Chelsie", "g": "f", "a": "young", "l": "zh-CN", "t": ["甜", "清亮"], "d": "輕巧甜美，像動畫裡的女主角。"},
    {"k": "bl-momo", "n": "茉兔", "p": "bailian", "id": "Momo", "g": "f", "a": "young", "l": "zh-CN", "t": ["甜", "元氣"], "d": "愛撒嬌又愛搞笑，逗你開心。"},
    {"k": "bl-vivian", "n": "十三", "p": "bailian", "id": "Vivian", "g": "f", "a": "young", "l": "zh-CN", "t": ["清亮", "清冷"], "d": "跩跩的、有點小脾氣，其實很可愛。"},
    {"k": "bl-moon", "n": "月白", "p": "bailian", "id": "Moon", "g": "m", "a": "young", "l": "zh-CN", "t": ["清亮", "少年感"], "d": "率性帥氣的年輕男聲。"},
    {"k": "bl-maia", "n": "四月", "p": "bailian", "id": "Maia", "g": "f", "a": "adult", "l": "zh-CN", "t": ["知性", "溫柔"], "d": "知性和溫柔剛剛好的女聲。"},
    {"k": "bl-kai", "n": "凱", "p": "bailian", "id": "Kai", "g": "m", "a": "adult", "l": "zh-CN", "t": ["慵懶", "磁性"], "d": "放鬆、舒服的男聲，很適合睡前聽。"},
    {"k": "bl-nofish", "n": "不吃魚", "p": "bailian", "id": "Nofish", "g": "m", "a": "young", "l": "zh-CN", "t": ["少年感", "慵懶"], "d": "不太捲舌的男生，隨性好聊。"},
    {"k": "bl-ryan", "n": "甜茶", "p": "bailian", "id": "Ryan", "g": "m", "a": "young", "l": "zh-CN", "t": ["清亮", "少年感"], "d": "節奏明快、很有戲的男聲。"},
    {"k": "bl-katerina", "n": "卡捷琳娜", "p": "bailian", "id": "Katerina", "g": "f", "a": "adult", "l": "zh-CN", "t": ["成熟", "磁性"], "d": "御姐聲線，越聽越有味道。"},
    {"k": "bl-bellona", "n": "燕錚鶯", "p": "bailian", "id": "Bellona", "g": "f", "a": "adult", "l": "zh-CN", "t": ["清亮", "成熟"], "d": "聲音洪亮、字字清楚，很有氣勢。"},
    {"k": "bl-vincent", "n": "田叔", "p": "bailian", "id": "Vincent", "g": "m", "a": "adult", "l": "zh-CN", "t": ["沙啞", "磁性"], "d": "沙啞的煙嗓，有江湖味。"},
    {"k": "bl-neil", "n": "阿聞", "p": "bailian", "id": "Neil", "g": "m", "a": "adult", "l": "zh-CN", "t": ["知性", "清亮"], "d": "字正腔圓，像新聞主播。"},
    {"k": "bl-elias", "n": "墨講師", "p": "bailian", "id": "Elias", "g": "f", "a": "adult", "l": "zh-CN", "t": ["知性"], "d": "條理清楚的女講師，難的事也講得明白。"},
    {"k": "bl-sage", "n": "滄明子", "p": "bailian", "id": "Eldric Sage", "g": "m", "a": "adult", "l": "zh-CN", "t": ["沙啞", "成熟"], "d": "沉穩睿智的老者，像一棵老松。"},
    {"k": "bl-arthur", "n": "徐大爺", "p": "bailian", "id": "Arthur", "g": "m", "a": "adult", "l": "zh-CN", "t": ["沙啞", "成熟"], "d": "質樸的老人家，慢慢把故事講給你聽。"},
    {"k": "bl-nini", "n": "鄰家妹妹", "p": "bailian", "id": "Nini", "g": "f", "a": "young", "l": "zh-CN", "t": ["甜", "溫柔"], "d": "又軟又黏的甜嗓，很會撒嬌。"},
    {"k": "bl-seren", "n": "小婉", "p": "bailian", "id": "Seren", "g": "f", "a": "young", "l": "zh-CN", "t": ["溫柔", "慵懶"], "d": "溫和舒緩，適合哄睡。"},
    {"k": "bl-stella", "n": "少女阿月", "p": "bailian", "id": "Stella", "g": "f", "a": "teen", "l": "zh-CN", "t": ["甜", "元氣"], "d": "甜甜的、有點迷糊的少女音。"},
    {"k": "bl-andre", "n": "安德雷", "p": "bailian", "id": "Andre", "g": "m", "a": "adult", "l": "zh-CN", "t": ["磁性", "低沉"], "d": "自然舒服、沉穩有磁性的男聲。"},
    {"k": "bl-dylan", "n": "曉東", "p": "bailian", "id": "Dylan", "g": "m", "a": "young", "l": "zh-CN", "t": ["元氣", "少年感"], "d": "胡同裡長大的北京小夥子。", "w": "北京話"},
    {"k": "bl-jada", "n": "阿珍", "p": "bailian", "id": "Jada", "g": "f", "a": "adult", "l": "zh-CN", "t": ["清亮", "成熟"], "d": "風風火火的上海阿姐。", "w": "上海話"},
    {"k": "bl-li", "n": "老李", "p": "bailian", "id": "Li", "g": "m", "a": "adult", "l": "zh-CN", "t": ["成熟", "溫柔"], "d": "很有耐心的南京男聲。", "w": "南京話"},
    {"k": "bl-marcus", "n": "秦川", "p": "bailian", "id": "Marcus", "g": "m", "a": "adult", "l": "zh-CN", "t": ["低沉", "沙啞"], "d": "話不多、聲音厚實的老陝。", "w": "陝西話"},
    {"k": "bl-roy", "n": "阿傑", "p": "bailian", "id": "Roy", "g": "m", "a": "young", "l": "zh-CN", "t": ["元氣", "少年感"], "d": "爽朗風趣，講閩南語。", "w": "閩南語"},
    {"k": "bl-peter", "n": "李彼得", "p": "bailian", "id": "Peter", "g": "m", "a": "adult", "l": "zh-CN", "t": ["元氣", "成熟"], "d": "像天津相聲裡幫腔的那一位。", "w": "天津話"},
    {"k": "bl-sunny", "n": "晴兒", "p": "bailian", "id": "Sunny", "g": "f", "a": "young", "l": "zh-CN", "t": ["甜", "元氣"], "d": "甜到心裡的四川妹子。", "w": "四川話"},
    {"k": "bl-eric", "n": "程川", "p": "bailian", "id": "Eric", "g": "m", "a": "young", "l": "zh-CN", "t": ["元氣", "清亮"], "d": "活潑愛聊的成都男生。", "w": "四川話"},
    {"k": "bl-rocky", "n": "阿強", "p": "bailian", "id": "Rocky", "g": "m", "a": "young", "l": "zh-HK", "t": ["元氣"], "d": "幽默愛講笑的粵語男聲。"},
    {"k": "bl-kiki", "n": "阿清", "p": "bailian", "id": "Kiki", "g": "f", "a": "young", "l": "zh-HK", "t": ["甜", "元氣"], "d": "甜美的粵語女聲，像你的好閨蜜。"},
    {"k": "bl-jennifer", "n": "詹妮弗", "p": "bailian", "id": "Jennifer", "g": "f", "a": "adult", "l": "en-US", "t": ["知性", "成熟"], "d": "電影感的美式英文女聲。"},
    {"k": "bl-aiden", "n": "艾登", "p": "bailian", "id": "Aiden", "g": "m", "a": "young", "l": "en-US", "t": ["元氣", "少年感"], "d": "開朗的美式英文男聲，像鄰居大男孩。"},
    {"k": "bl-sohee", "n": "素熙", "p": "bailian", "id": "Sohee", "g": "f", "a": "young", "l": "ko-KR", "t": ["溫柔", "元氣"], "d": "溫柔開朗、情緒豐富的韓語女聲。"},
    {"k": "bl-ono", "n": "小野杏", "p": "bailian", "id": "Ono Anna", "g": "f", "a": "young", "l": "ja-JP", "t": ["元氣", "甜"], "d": "鬼靈精怪的日語女聲，像一起長大的朋友。"}
  ];
  root.YWVoiceLib = { rev: '2026-12-24', TAGS: TAGS, list: LIST, cloud: CLOUD, presets: PRESETS };
})(typeof window !== 'undefined' ? window : globalThis);
