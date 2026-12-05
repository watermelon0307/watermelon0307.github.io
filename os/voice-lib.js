/* 精選聲音庫（window.YWVoiceLib）——建立角色、「聲音與通話」換聲音時共用的那份清單（os/voice-pick.js 用）

   每一筆
     k   我們自己的代號（只在 JS 與存檔裡；不進畫面）
     n   顯示的名字（我們取的繁體中文名，不是供應商的名字）
     p   供應商：elevenlabs／fish
     id  供應商的聲音代碼（只在 JS 裡，畫面上一律用陣列索引對回來）
     g   性別：f 女聲／m 男聲／n 中性
     a   年齡感：teen 少年少女／young 青年／adult 成熟
     l   語言：zh-TW 國語（台灣口音）／zh-CN 普通話／zh-HK 粵語／ja-JP／en-US／en-GB
     t   音色標籤（篩選與 AI 自動匹配用；跟 TAGS 同一組字）
     d   一句話描述（我們寫的）
     o   1＝餘溫原創（作者自己在 ElevenLabs 做的聲音；清單裡排最前面、加「原創」標記）
     pv  供應商公開的試聽檔網址（不用金鑰、不花額度；網址裡帶著代碼，所以只用 new Audio() 播，不放進 DOM）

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
   ・數量：國語 29（台灣口音 8、普通話 21；女聲 14、男聲 14、中性 1；其中 Fish 4）、粵語 4、日語 4、英語 3，共 40；
     另外最前面有 7 個「餘溫原創」（o: 1，作者在 ElevenLabs 用「描述一個聲音」做的：普通話 4、日語 1、粵語 1、英語 1），共 47。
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
    {"k": "gzboy", "n": "溫柔廣東男聲", "p": "elevenlabs", "id": "BDTWBMWzmrzCCQ3XBzlv", "g": "m", "a": "young", "l": "zh-HK", "t": ["溫柔", "清亮"], "d": "溫柔有耐心的廣州口音粵語，帶一點氣聲。", "o": 1, "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/5a6f990c7d3b4789bf983bf5509ab277/voices/BDTWBMWzmrzCCQ3XBzlv/473b70b1-29c1-4867-8b61-73204f31d49c.mp3"},
    {"k": "noah", "n": "Noah", "p": "elevenlabs", "id": "vOH8h4mmjY1eWSexuECP", "g": "m", "a": "young", "l": "en-US", "t": ["溫柔", "低沉"], "d": "溫暖放鬆的美式英文，像朋友在聊天。", "o": 1, "pv": "https://api.us.elevenlabs.io/v1/voices/vOH8h4mmjY1eWSexuECP/previews/audio?payload=eyJ2b2ljZV9zb3VyY2UiOiJjdXN0b20iLCJ3b3Jrc3BhY2VfaWQiOiI1YTZmOTkwYzdkM2I0Nzg5YmY5ODNiZjU1MDlhYjI3NyIsImZpbGVuYW1lIjoiMzljN2I3YTUtNGNhOS00NTVlLWFiYWItNTQxNmJhYTc2NzY1Lm1wMyIsInRpbWVzdGFtcCI6MTc5NjQ5MDAwMDAwMDAwMH0%3D"},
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
    {"k": "hope", "n": "自然英文女聲", "p": "elevenlabs", "id": "OYTbf65OHHFELVut7v2H", "g": "f", "a": "young", "l": "en-US", "t": ["清亮", "溫柔"], "d": "自然清楚的美式英文。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/user/sD92HnMHS9WZLXKNTKxmnC8XmJ32/voices/OYTbf65OHHFELVut7v2H/kTLS0DfvlR1QTyjUzOiT.mp3"},
    {"k": "mark", "n": "自然英文男聲", "p": "elevenlabs", "id": "UgBBYS2sOqTuMpoF3BR0", "g": "m", "a": "young", "l": "en-US", "t": ["元氣"], "d": "像朋友聊天的美式英文。", "pv": "https://storage.googleapis.com/eleven-public-prod/database/workspace/f94e260200764678babc807b935bfb0b/voices/UgBBYS2sOqTuMpoF3BR0/0Oc7jiXwWN9kRTXfQsmw.mp3"},
    {"k": "christopher", "n": "溫和英倫男聲", "p": "elevenlabs", "id": "G17SuINrv2H9FC6nvetn", "g": "m", "a": "adult", "l": "en-GB", "t": ["溫柔", "成熟"], "d": "溫和可靠的英式英文。", "pv": "https://storage.googleapis.com/eleven-public-prod/custom/voices/G17SuINrv2H9FC6nvetn/ofEmJDtVvrmeL3OEs0ig.mp3"},
    {"k": "fgentle", "n": "抑揚溫柔女聲", "p": "fish", "id": "faccba1a8ac54016bcfc02761285e67f", "g": "f", "a": "young", "l": "zh-CN", "t": ["溫柔", "甜"], "d": "抑揚頓挫，溫柔好聽。", "pv": "https://platform.r2.fish.audio/task/67a8fd3936304523b52b639aa54d4aeb.mp3"},
    {"k": "fstudent", "n": "畢業季女學生", "p": "fish", "id": "a1417155aa234890aab4a18686d12849", "g": "f", "a": "teen", "l": "zh-CN", "t": ["溫柔", "憂鬱"], "d": "柔和帶點感傷，像畢業季的女孩。", "pv": "https://platform.r2.fish.audio/task/7f77870798e34022b049a783411fec7c.mp3"},
    {"k": "fnatural", "n": "自然沉穩男聲", "p": "fish", "id": "29a7eea9ed484ef6b175da9bcfb49979", "g": "m", "a": "adult", "l": "zh-CN", "t": ["成熟", "知性"], "d": "說話自然、節奏從容。", "pv": "https://platform.r2.fish.audio/task/566c2d2a984a41cd81d507f37634a441.mp3"},
    {"k": "fmid", "n": "溫和中年男聲", "p": "fish", "id": "68321400e5fa458e8388a49a27800908", "g": "m", "a": "adult", "l": "zh-CN", "t": ["溫柔", "成熟"], "d": "溫和親切，像值得信任的長輩。", "pv": "https://platform.r2.fish.audio/task/b537d8eb8eb447029b003accc42bf97b.mp3"}

  ];
  // 舊的六個預設（只調瀏覽器的語速、音高）→ 聲音庫裡最像的那一個
  var PRESETS = { cool: 'steven', soft: 'evan', bright: 'yu', sweet: 'stacy', calm: 'haoran', clear: 'adriansun' };
  root.YWVoiceLib = { rev: '2026-12-06', TAGS: TAGS, list: LIST, presets: PRESETS };
})(typeof window !== 'undefined' ? window : globalThis);
