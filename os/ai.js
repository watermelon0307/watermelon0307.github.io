/* AI 服務（WARMTH OS；原本叫「AI 與語音」，聲音的設定已經搬到「聲音與通話」）
   對話模型：從服務商清單挑，先測試連線，成功才存進 App 後端（/api/providers）。
   DeepSeek：官方 API 只剩 V4 Pro（deepseek-v4-pro）與 V4.1 Flash（deepseek-flash）；
   舊的 deepseek-chat、deepseek-reasoner 已在 2026/7/24 停用，清單裡不再出現，存著的設定會提示換掉。
   R1（671B、70B～1.5B 蒸餾）、V3、VL2 是開源權重：選了就自動切到 Ollama 本機或自架端點，
   模型名稱也換成那邊的寫法（Ollama 標籤或 Hugging Face 名稱）。VL2 Ollama 沒有收錄，只能自架。
   豆包：火山方舟（中國大陸）與 BytePlus ModelArk（國際站，台灣可以註冊），也可以填自己建立的接入點 ID（ep-…）。
   圖示是原創的（不是各家的官方 logo）；每一家都可以換成自己的圖片，存在這台裝置的 localStorage warmth.ai.icons。
   另外一區：TA 傳的照片（OpenAI Images 相容服務）。聲音的金鑰在「設定 → 聲音與通話 → 聲音服務」（Voice.html#services），這裡只留一列連過去。
   自己填模型名稱的服務（中轉站、開源與聚合）：有「看得懂圖片」開關。先照模型名稱猜，測試連線成功後用兩張純色圖實測
   （/api/providers/test-vision：兩種顏色都答對才算看得懂；很多中轉站收了圖回 200 但把圖丟掉，所以不看有沒有回 200）。
   圖片文字辨識：每張照片、表情包都讀（12/12 拿掉「什麼時候讀」）；用哪一種辨識在進階。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LOCAL = (function () { try { return !!window.top.__yuwenLocal; } catch (e) { return false; } })();

  // ---------- 服務商清單 ----------
  var EMB = {
    quill: '<g transform="translate(-2.4 -1.6) scale(1.15)"><path d="M26.5 4.5c-8.2.6-14 5.6-16.4 14.2l-1.3 4.6 3.1-1.1c7.7-2.6 12.6-8.6 14.6-17.7z" fill="#fff"/><path d="M26.5 4.5 7.2 25.6" stroke="rgba(0,0,0,.22)" stroke-width="1.3" stroke-linecap="round"/><path d="M14.6 13.4l3.4 1.2M12.6 17l3.2 1M18.2 9.8l3.2 1.2" stroke="rgba(0,0,0,.16)" stroke-width="1.1" stroke-linecap="round"/><circle cx="6.4" cy="26.4" r="1.9" fill="rgba(255,255,255,.75)"/></g>',
    aperture: '<path d="M24.6 9.4A10.5 10.5 0 1 0 25 22.2" fill="none" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/><circle cx="25.4" cy="15.8" r="2.6" fill="rgba(255,255,255,.8)"/><circle cx="16" cy="16" r="3.2" fill="rgba(255,255,255,.35)"/>',
    twins: '<ellipse cx="16" cy="16" rx="12.5" ry="4.6" transform="rotate(-28 16 16)" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="1.5"/><circle cx="12" cy="13.6" r="5.4" fill="#fff"/><circle cx="20.6" cy="18.8" r="4.2" fill="rgba(255,255,255,.82)"/><circle cx="10.4" cy="12" r="1.6" fill="rgba(255,255,255,.95)" opacity=".6"/>',
    deep: '<path d="M4 19.5c3.2-5.2 7.4-7.6 12-7.6 4.2 0 6.6 2.2 6.6 4.8 0 2-1.6 3.4-3.6 3.4-1.6 0-2.6-1-2.6-2.4" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M4 25c4-2.6 8-2.6 12 0s8 2.6 12 0" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.2" stroke-linecap="round"/><circle cx="23.5" cy="8.5" r="2.4" fill="rgba(255,255,255,.85)"/><circle cx="27" cy="12.6" r="1.3" fill="rgba(255,255,255,.6)"/>',
    bun: '<path d="M5 21.2c0-6.6 4.9-11.4 11-11.4s11 4.8 11 11.4c0 1.8-1.4 3.2-3.2 3.2H8.2C6.4 24.4 5 23 5 21.2z" fill="#fff"/><path d="M16 9.8c-.8 2.2-.6 4.2.6 5.8M12.4 11c.2 2 .9 3.6 2.2 4.8M19.6 11c-.2 2-.9 3.6-2.2 4.8" fill="none" stroke="rgba(120,60,20,.28)" stroke-width="1.2" stroke-linecap="round"/><circle cx="12.6" cy="19.4" r="1.05" fill="#5A3A2A"/><circle cx="19.4" cy="19.4" r="1.05" fill="#5A3A2A"/><path d="M14.9 20.6q1.1 1 2.2 0" fill="none" stroke="#5A3A2A" stroke-width=".9" stroke-linecap="round"/><ellipse cx="10.6" cy="21.2" rx="1.5" ry=".9" fill="rgba(255,140,140,.45)"/><ellipse cx="21.4" cy="21.2" rx="1.5" ry=".9" fill="rgba(255,140,140,.45)"/><ellipse cx="16" cy="9.6" rx="1.9" ry="1.4" fill="#E0574F"/><path d="M8.4 26.6h15.2" stroke="rgba(255,255,255,.55)" stroke-width="1.6" stroke-linecap="round"/>',
    petal: '<g fill="#fff"><path d="M16 5.5c3 2.4 4.2 5.3 3.4 8.6-2.6.4-5.4-.6-6.8-3-.8-2 .8-4.3 3.4-5.6z"/><path d="M16 5.5c3 2.4 4.2 5.3 3.4 8.6-2.6.4-5.4-.6-6.8-3-.8-2 .8-4.3 3.4-5.6z" transform="rotate(120 16 16)" opacity=".82"/><path d="M16 5.5c3 2.4 4.2 5.3 3.4 8.6-2.6.4-5.4-.6-6.8-3-.8-2 .8-4.3 3.4-5.6z" transform="rotate(240 16 16)" opacity=".64"/></g><circle cx="16" cy="16" r="2" fill="rgba(255,255,255,.9)"/>',
    moon: '<path d="M19.8 5.2A11 11 0 1 0 26.6 21a8.8 8.8 0 0 1-6.8-15.8z" fill="#fff"/><path d="M24.5 6.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" fill="rgba(255,255,255,.85)"/>',
    relay: '<path d="M6 11.5h17l-4-4M26 20.5H9l4 4" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="20.5" r="1.8" fill="rgba(255,255,255,.6)"/><circle cx="26" cy="11.5" r="1.8" fill="rgba(255,255,255,.6)"/>',
    orbit: '<ellipse cx="16" cy="16" rx="12" ry="5" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.8"/><ellipse cx="16" cy="16" rx="12" ry="5" transform="rotate(60 16 16)" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.6"/><circle cx="16" cy="16" r="3.6" fill="#fff"/><circle cx="26.4" cy="13.6" r="1.6" fill="#fff"/>'
  };
  var ICON_KEY = 'warmth.ai.icons';
  function icons() { try { return JSON.parse(localStorage.getItem(ICON_KEY) || '{}') || {}; } catch (e) { return {}; } }
  var OLLAMA_NOTE = LOCAL
    ? '在這台電腦上執行 Ollama，並用 OLLAMA_ORIGINS 允許這個網站連線（例如 OLLAMA_ORIGINS=' + location.origin + '）。手機與平板連不到電腦的 localhost，請改用自架的 https 端點。'
    : 'WARMTH 後端會從伺服器那台機器連到 localhost:11434，所以 Ollama 要跑在同一台機器上；不是的話請改用自架端點。';
  var OFFICIAL = (function () { try { return window.top.YWOfficial || null; } catch (e) { return null; } })();
  var CAT = [
    // 餘溫官方：模型金鑰在營運方的後端，不用填金鑰；每天的額度看會員等級（主畫面「餘溫商城」）
    { id: 'warmth', name: '餘溫官方', sub: '免金鑰 · 每天虹幣看會員；自接 API 需微光以上', preset: 'warmth', keyless: true, hidden: !(OFFICIAL && OFFICIAL.v1), c: ['#DDE8FF', '#8F7BFF'], g: 'moon', key: '免填', base: OFFICIAL ? OFFICIAL.v1 : '',
      groups: [{ name: '餘溫官方', models: [
        // 三種智能核心（拾光／雙星／失序）：都扣每天的基礎聊天額度；後端沒設好的核心會自動改用一般模型
        { label: '自動選擇 WARMTH AUTO', short: '自動', id: 'warmth-auto', tag: '自動', vision: true, note: '根據對話需求分配：有圖片或長篇資料用雙星、玩梗即興用失序、其他用拾光；用每天的聊天額度' },
        { label: '餘溫・拾光 AFTERGLOW', short: '拾光', id: 'warmth-afterglow', tag: '綜合', vision: true, note: 'Every moment leaves a little light. 自然、細膩的日常聊天與敘事：角色演繹、日記、書信、長篇故事；用每天的聊天額度' },
        { label: '餘溫・雙星 BINARY', short: '雙星', id: 'warmth-binary', tag: '多模態', vision: true, note: 'Two stars. Infinite perspectives. 看得懂圖片與長篇資料：立繪分析、世界觀、群聊、學習與知識問答；用每天的聊天額度' },
        { label: '餘溫・失序 CHAOS', short: '失序', id: 'warmth-chaos', tag: '創意', vision: false, note: 'Order is only one possibility. 創意發散、玩梗與即興：心理懸疑、海龜湯、劇本殺、自由沙盒、辯論；用每天的聊天額度' },
        { label: '進階對話', short: '進階', id: 'warmth-advanced', tag: '會員', vision: true, note: '更好的模型，用會員的「進階聊天」額度；用完自動改回一般' }] }] },
    { id: 'anthropic', name: 'Claude', sub: 'Anthropic', kind: 'anthropic', preset: 'anthropic', c: ['#F3B99A', '#B8705A'], g: 'quill', key: 'sk-ant-…', base: '',
      groups: [{ name: 'Claude', models: [
        { label: 'Claude Fable 5.2', id: 'claude-fable-5-2', tag: 'Mythos 級', vision: true },
        { label: 'Claude Opus 5.5', id: 'claude-opus-5-5', tag: '旗艦', vision: true },
        { label: 'Claude Sonnet 5.5', id: 'claude-sonnet-5-5', tag: '均衡', vision: true },
        { label: 'Claude Haiku 5.5', id: 'claude-haiku-5-5', tag: '快速', vision: true }] }] },
    { id: 'openai', name: 'OpenAI', sub: 'GPT', preset: 'openai', c: ['#8FE3C6', '#2E8C74'], g: 'aperture', key: 'sk-…', base: 'https://api.openai.com/v1',
      groups: [
        { name: 'GPT-6', models: [{ label: 'GPT-6 Astra', id: 'gpt-6-astra', tag: '旗艦', vision: true }, { label: 'GPT-6.1 Sol', id: 'gpt-6.1-sol', tag: '均衡', vision: true }, { label: 'GPT-6 Luna', id: 'gpt-6-luna', tag: '快速', vision: true }] },
        { name: 'GPT-5.6', models: [{ label: 'GPT-5.6 Sol', id: 'gpt-5.6-sol', vision: true }, { label: 'GPT-5.6 Terra', id: 'gpt-5.6-terra', vision: true }, { label: 'GPT-5.6 Luna', id: 'gpt-5.6-luna', vision: true }] },
        { name: '較早', models: [{ label: 'GPT-5', id: 'gpt-5', vision: true }, { label: 'GPT-4.1', id: 'gpt-4.1', vision: true }, { label: 'GPT-4o mini', id: 'gpt-4o-mini', vision: true }] }] },
    { id: 'google', name: 'Gemini', sub: 'Google AI Studio', preset: 'gemini', c: ['#A8E0FF', '#5B7CF0'], g: 'twins', key: 'AIza…', base: 'https://generativelanguage.googleapis.com/v1beta/openai',
      groups: [
        { name: 'Gemini 4', models: [{ label: 'Gemini 4 Argon', id: 'gemini-4-argon', tag: '旗艦', vision: true }, { label: 'Gemini 4 Carbon', id: 'gemini-4-carbon', vision: true }, { label: 'Gemini 4 Hydrogen', id: 'gemini-4-hydrogen', tag: '快速', vision: true }] },
        { name: 'Gemini 3', models: [{ label: 'Gemini 3.8 Flash', id: 'gemini-3.8-flash', tag: '快速', vision: true }] }] },
    { id: 'deepseek', name: 'DeepSeek', sub: '深度求索', preset: 'deepseek', c: ['#86B4FF', '#3550C8'], g: 'deep', key: 'sk-…', base: 'https://api.deepseek.com',
      endpoints: [
        { id: 'official', label: '官方 API', base: 'https://api.deepseek.com' },
        { id: 'ollama', label: 'Ollama 本機', base: 'http://localhost:11434/v1', keyless: true, local: true, note: OLLAMA_NOTE },
        { id: 'self', label: '自架／其他平台', base: '', keyOptional: true, needBase: true, local: true, basePh: 'https://你的伺服器/v1', note: '任何 OpenAI 相容端點都可以（例如 vLLM、SGLang）；模型名稱會換成 Hugging Face 上的名稱。' }],
      note: '官方 API 目前只有 V4 Pro 與 V4.1 Flash；舊的 deepseek-chat、deepseek-reasoner 已在 2026/7/24 停用。R1、V3、VL2 是開源權重，選了會自動切到 Ollama 或自架端點。',
      groups: [
        { name: 'V4 系列', via: ['official'], models: [
          { short: 'V4 Pro', label: 'DeepSeek V4 Pro', id: 'deepseek-v4-pro', tag: '旗艦', note: '1M 上下文，支援思考模式（強度 low／high／max）' },
          { short: 'V4.1 Flash', label: 'DeepSeek V4.1 Flash', id: 'deepseek-flash', tag: '快速', vision: true, note: '1M 上下文，看得懂圖片，長文便宜' }] },
        { name: 'R1 推理', via: ['ollama', 'self'], models: [
          { short: '671B 滿血版', label: 'DeepSeek R1 671B', id: 'deepseek-r1:671b', ids: { self: 'deepseek-ai/DeepSeek-R1-0528' }, note: '強化學習推理模型：數學、邏輯與程式碼' },
          { short: '70B', label: 'DeepSeek R1 70B 蒸餾', id: 'deepseek-r1:70b', ids: { self: 'deepseek-ai/DeepSeek-R1-Distill-Llama-70B' }, tag: '蒸餾', note: '以 Llama 3.3 70B 為底座' },
          { short: '32B', label: 'DeepSeek R1 32B 蒸餾', id: 'deepseek-r1:32b', ids: { self: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-32B' }, tag: '蒸餾', note: '以 Qwen2.5 32B 為底座' },
          { short: '14B', label: 'DeepSeek R1 14B 蒸餾', id: 'deepseek-r1:14b', ids: { self: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-14B' }, tag: '蒸餾', note: '以 Qwen2.5 14B 為底座' },
          { short: '8B', label: 'DeepSeek R1 8B 蒸餾', id: 'deepseek-r1:8b', ids: { self: 'deepseek-ai/DeepSeek-R1-Distill-Llama-8B' }, tag: '蒸餾', note: '輕量版（Ollama 的 8b 標籤是 R1-0528 Qwen3 8B）' },
          { short: '7B', label: 'DeepSeek R1 7B 蒸餾', id: 'deepseek-r1:7b', ids: { self: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-7B' }, tag: '蒸餾', note: '以 Qwen2.5-Math 7B 為底座' },
          { short: '1.5B', label: 'DeepSeek R1 1.5B 蒸餾', id: 'deepseek-r1:1.5b', ids: { self: 'deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B' }, tag: '蒸餾', note: '最小的蒸餾版，一般筆電就跑得動' }] },
        { name: 'V3 通用', via: ['ollama', 'self'], models: [
          { short: 'V3 · 671B', label: 'DeepSeek V3', id: 'deepseek-v3', ids: { self: 'deepseek-ai/DeepSeek-V3-0324' }, tag: 'MoE', note: '混合專家通用模型，671B 總參數：對話、寫作與程式' }] },
        { name: 'VL2 視覺', via: ['self'], models: [
          { short: 'VL2', label: 'DeepSeek VL2', id: 'deepseek-ai/deepseek-vl2', tag: '圖表 · OCR', vision: true, note: '看圖、讀圖表與文字。Ollama 沒有收錄，要自架' },
          { short: 'VL2 Small', label: 'DeepSeek VL2 Small', id: 'deepseek-ai/deepseek-vl2-small', vision: true, note: 'VL2 的較小版本，要自架' },
          { short: 'VL2 Tiny', label: 'DeepSeek VL2 Tiny', id: 'deepseek-ai/deepseek-vl2-tiny', vision: true, note: 'VL2 的最小版本，要自架' }] }] },
    { id: 'doubao', name: '豆包', sub: 'ByteDance Seed · 火山方舟', preset: 'doubao', c: ['#FFD9A8', '#E8894A'], g: 'bun', key: 'Ark API Key', base: 'https://ark.ap-southeast.bytepluses.com/api/v3', epInput: true,
      endpoints: [
        { id: 'intl', label: 'BytePlus 國際站', base: 'https://ark.ap-southeast.bytepluses.com/api/v3', note: '台灣可以直接註冊；金鑰在 BytePlus 控制台的 ModelArk → API Key。' },
        { id: 'cn', label: '火山方舟（中國大陸）', base: 'https://ark.cn-beijing.volces.com/api/v3', note: '要用火山引擎帳號（中國大陸手機實名）；金鑰在火山方舟控制台的 API Key 管理。' }],
      note: '國際站和大陸站的金鑰不能混用，模型清單也不太一樣。也可以填自己在方舟建立的接入點 ID（ep- 開頭）。',
      groups: [
        { name: 'Seed 2.1 Turbo', models: [{ short: '2.1 Turbo', label: 'Doubao Seed 2.1 Turbo', id: 'doubao-seed-2-1-turbo-260628', ids: { intl: 'dola-seed-2-1-turbo-260628' }, tag: '均衡', vision: true, note: '256K 上下文，速度快、便宜，會深度思考，看得懂圖片' }] },
        { name: 'Seed 2.1 Pro', via: ['cn'], models: [
          { short: '2.1 Pro（0915）', label: 'Doubao Seed 2.1 Pro 0915', id: 'doubao-seed-2-1-pro-260915', tag: '旗艦', vision: true, note: '1M 上下文，方舟目前推薦的旗艦版本' },
          { short: '2.1 Pro（0628）', label: 'Doubao Seed 2.1 Pro 0628', id: 'doubao-seed-2-1-pro-260628', vision: true, note: '256K 上下文的上一版' }] },
        { name: 'Seed 2.0', via: ['intl'], models: [
          { short: '2.0 Pro', label: 'Seed 2.0 Pro', id: 'seed-2-0-pro-260328', vision: true, note: '國際站的 2.0 旗艦' },
          { short: '2.0 Lite', label: 'Seed 2.0 Lite', id: 'seed-2-0-lite-260428', tag: '便宜', vision: true },
          { short: '2.0 Mini', label: 'Seed 2.0 Mini', id: 'seed-2-0-mini-260428', tag: '快速', vision: true }] }] },
    { id: 'qwen', name: '通義千問', sub: 'Qwen · 阿里雲百煉', preset: 'qwen', c: ['#C9B6FF', '#6E58E8'], g: 'petal', key: 'sk-…', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
      endpoints: [{ id: 'intl', label: '國際站', base: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1' }, { id: 'cn', label: '中國大陸', base: 'https://dashscope.aliyuncs.com/compatible-mode/v1' }],
      groups: [{ name: 'Qwen3', models: [{ label: 'Qwen3.7 Max', id: 'qwen3.7-max', tag: '旗艦' }, { label: 'Qwen3.6 Plus', id: 'qwen3.6-plus', tag: '均衡' }, { label: 'Qwen3.8 Flash', id: 'qwen3.8-flash', tag: '快速' }] }] },
    { id: 'kimi', name: 'Kimi', sub: '月之暗面', preset: 'moonshot', c: ['#B2BEDA', '#4E5B80'], g: 'moon', key: 'sk-…', base: 'https://api.moonshot.ai/v1',
      endpoints: [{ id: 'intl', label: '國際站', base: 'https://api.moonshot.ai/v1' }, { id: 'cn', label: '中國大陸', base: 'https://api.moonshot.cn/v1' }],
      groups: [{ name: 'Kimi K3', models: [{ label: 'Kimi K3.1 Pro', id: 'kimi-k3.1-pro', tag: '旗艦', vision: true }, { label: 'K3.1 Pro Highspeed', id: 'kimi-k3.1-pro-highspeed', tag: '快速', vision: true }, { label: 'Kimi K3', id: 'kimi-k3', vision: true }] }] },
    { id: 'relay', name: '中轉站', sub: 'API 代理', preset: 'relay', relay: true, c: ['#8FA8FF', '#5E74FF'], g: 'relay', key: 'sk-…', base: '', needBase: true, basePh: '代理商給的網址（通常以 /v1 結尾）', freeModel: true, modelHint: '例如 claude-sonnet-5-5、gpt-6-luna、deepseek-v4-pro' },
    { id: 'open', name: '開源與聚合', sub: '自訂端點', preset: 'custom', c: ['#FFC98A', '#E08E4E'], g: 'orbit', key: '選填', base: '', freeModel: true,
      platforms: [
        { id: 'openrouter', label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', preset: 'openrouter', hint: '例如 moonshotai/kimi-k3、qwen/qwen3.7-max' },
        { id: 'siliconflow', label: '硅基流動', base: 'https://api.siliconflow.cn/v1', hint: '例如 deepseek-ai/DeepSeek-V3' },
        { id: 'together', label: 'Together AI', base: 'https://api.together.xyz/v1' },
        { id: 'groq', label: 'Groq', base: 'https://api.groq.com/openai/v1' },
        { id: 'zhipu', label: '智譜 GLM', base: 'https://open.bigmodel.cn/api/paas/v4', preset: 'zhipu' },
        { id: 'ollama', label: 'Ollama 本機', base: 'http://localhost:11434/v1', keyless: true, local: true, note: OLLAMA_NOTE, hint: '例如 deepseek-r1:8b、qwen3:8b' },
        { id: 'ling', label: 'Ling 本機（vLLM／SGLang）', base: 'http://localhost:8787/v1', keyOptional: true, local: true, hint: 'inclusionAI/Ling-3.0-tiny',
          note: '在自己的電腦上用 vLLM 或 SGLang 跑 Ling-3.0-tiny，再啟動倉庫 tools/ling-local/proxy.py 轉接器（處理網頁連線、套用官方建議採樣參數、可關閉思考模式）。步驟見 tools/ling-local/README.md。手機連不到電腦的 localhost，要改用區網 IP 或 https 通道。' },
        { id: 'vcp', label: 'VCPToolBox', base: '', needBase: true, keyOptional: true, preset: 'vcp', local: true, basePh: 'https://你的 VCP 伺服器/v1', note: '自架的中介層，可以接你自己的插件和模型。' },
        { id: 'custom', label: '其他 OpenAI 相容', base: '', needBase: true, keyOptional: true, local: true, basePh: 'https://…/v1' }] }
  ];
  var DEAD = { 'deepseek-chat': 1, 'deepseek-reasoner': 1 };
  // 自己填模型名稱時，用名稱猜看不看得懂圖（之後實測會蓋過去）。Kimi K2、不少豆包型號只吃文字，所以不列
  var VISION_RE = /(^|[^a-z])vl|vision|gpt-4o|gpt-4\.1|gpt-5|gpt-6|claude|gemini|glm-4v|qwen.*vl|llava|pixtral|minicpm-v|internvl/i;
  var NOT_CHAT = /embed|tts|whisper|dall-e|image|moderation|rerank|audio|realtime|search|transcribe/i;

  function provOf(id) { for (var i = 0; i < CAT.length; i++) if (CAT[i].id === id) return CAT[i]; return null; }
  function tile(p, sm) {
    var own = icons()[p.id];
    if (own && /^data:image\//.test(own)) return '<span class="tile own' + (sm ? ' sm' : '') + '"><img src="' + esc(own) + '" alt=""></span>';
    return '<span class="tile' + (sm ? ' sm' : '') + '" style="--ta:' + p.c[0] + ';--tb:' + p.c[1] + '"><svg viewBox="0 0 32 32" aria-hidden="true">' + (EMB[p.g] || EMB.orbit) + '</svg></span>';
  }
  // 換成自己的圖示：裁成 96×96 存在這台裝置
  function pickIcon(pid) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > 8 * 1024 * 1024) { toast('圖片太大了（上限 8 MB）'); return; }
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'); c.width = c.height = 96; var x = c.getContext('2d'), s = Math.min(im.width, im.height);
        x.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 96, 96); URL.revokeObjectURL(url);
        var o = icons(); o[pid] = c.toDataURL('image/png');
        try { localStorage.setItem(ICON_KEY, JSON.stringify(o)); toast('圖示換好了'); } catch (e) { toast('存不下這張圖片'); }
        renderEditor(); renderMain();
      };
      im.onerror = function () { URL.revokeObjectURL(url); toast('讀不到這張圖片'); };
      im.src = url;
    };
    inp.click();
  }
  function subsOf(p) { return p.endpoints || p.platforms || null; }
  function epOf(p, id) { var l = subsOf(p) || []; for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function modelId(m, ep) { return (m.ids && ep && m.ids[ep]) || m.id; }
  function findModel(p, id) {
    var gs = p.groups || [];
    for (var i = 0; i < gs.length; i++) for (var j = 0; j < gs[i].models.length; j++) {
      var m = gs[i].models[j];
      if (m.id === id) return { g: gs[i], m: m };
      if (m.ids) for (var k in m.ids) if (m.ids[k] === id) return { g: gs[i], m: m };
    }
    return null;
  }

  // ---------- 小工具 ----------
  var toastT = 0;
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2600); }
  function api(path, opts) { return W.api(path, opts); }
  function hostOf(u) { try { return new URL(u).host; } catch (e) { return ''; } }
  // 改了設定就留個記號：設定頁（另一個畫面）收到 storage 事件會更新「AI 服務」那一列
  function bump() { try { localStorage.setItem('warmth.ai.rev', String(Date.now())); } catch (e) {} }

  // ---------- 讀取與主畫面 ----------
  var data = { list: [], defaultId: null, active: null, image: null, clip: null, voice: null, policy: '' };
  function load() {
    return Promise.all([
      api('/api/providers'),
      api('/api/settings/image').catch(function () { return null; }),
      api('/api/settings/voice').catch(function () { return null; }),
      api('/api/providers/presets').catch(function () { return null; }),
      api('/api/settings/clip').catch(function () { return null; })
    ]).then(function (r) {
      data.list = (r[0] && r[0].providers) || [];
      data.defaultId = r[0] && r[0].defaultId;
      data.active = r[0] && r[0].active;
      data.image = r[1];
      data.voice = r[2];
      data.clip = r[4];
      data.policy = (r[3] && r[3].note) || '';
      renderMain();
      visMigrate();
    });
  }
  // 自己填模型的服務（中轉站、開源與聚合）：以前的版本一律存成「看不懂圖片」，也沒有實測過。
  // 打開這頁時，對還沒決定過的那幾個在背景用兩張純色圖實測一次，結果存回去（之後她自己切、或測試連線，都算決定過）
  var VIS_KEY = 'warmth.vis.chk', visTried = {};
  function visMarks() { try { var o = JSON.parse(localStorage.getItem(VIS_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function visMark(id) { if (!id) return; var o = visMarks(); o[id] = Date.now(); try { localStorage.setItem(VIS_KEY, JSON.stringify(o)); } catch (e) { /* 略過 */ } }
  function visMigrate() {
    var M = visMarks(), todo = data.list.filter(function (sv) {
      return sv && sv.id && !sv.fromEnv && sv.vision === false && !M[sv.id] && !visTried[sv.id] && !catOfSaved(sv).p.groups;
    });
    if (!todo.length) return;
    var sv = todo[0];
    visTried[sv.id] = 1;
    api('/api/providers/test-vision', { body: { id: sv.id } }).then(function (v) {
      if (!v || !v.ok || typeof v.vision !== 'boolean') return;   // 這次測不了（沒網路、金鑰錯）：下次打開這頁再試
      visMark(sv.id);
      if (v.vision) { bump(); return load(); }
      visMigrate();
    }).catch(function () { /* 下次再試 */ });
  }
  function catOfSaved(sv) {
    var pre = sv.preset || '', b = sv.baseUrl || '';
    var byPreset = { anthropic: 'anthropic', openai: 'openai', gemini: 'google', deepseek: 'deepseek', doubao: 'doubao', qwen: 'qwen', moonshot: 'kimi', relay: 'relay' };
    var p = provOf(byPreset[pre]);
    if (!p && sv.kind === 'anthropic' && !b) p = provOf('anthropic');
    if (!p && /api\.deepseek\.com/.test(b)) p = provOf('deepseek');
    if (!p && /volces\.com|bytepluses\.com/.test(b)) p = provOf('doubao');
    if (!p) p = provOf('open');
    var ep = null;
    if (p.id === 'deepseek') ep = /:11434/.test(b) ? 'ollama' : (/api\.deepseek\.com/.test(b) || !b ? 'official' : 'self');
    else if (p.id === 'qwen') ep = /dashscope\.aliyuncs/.test(b) && !/intl/.test(b) ? 'cn' : 'intl';
    else if (p.id === 'kimi') ep = /moonshot\.cn/.test(b) ? 'cn' : 'intl';
    else if (p.id === 'doubao') ep = /volces\.com/.test(b) ? 'cn' : 'intl';
    else if (p.id === 'open') {
      var pl = p.platforms, hit = null;
      for (var i = 0; i < pl.length; i++) if ((pl[i].preset && pl[i].preset === pre) || (pl[i].base && b && hostOf(pl[i].base) === hostOf(b))) { hit = pl[i]; break; }
      if (!hit && /:11434/.test(b)) hit = epOf(p, 'ollama');
      ep = (hit || epOf(p, 'custom')).id;
    }
    return { p: p, ep: ep };
  }
  function labelOf(sv) {
    var c = catOfSaved(sv), f = c.p.groups ? findModel(c.p, sv.model) : null;
    // 只有「連線方式」需要另外寫出來；平台名稱已經是服務的名字
    return { p: c.p, ep: c.ep, model: f ? f.m.label : (sv.model || '（沒有填模型）'), epLabel: c.ep && c.p.endpoints ? (epOf(c.p, c.ep) || {}).label : '' };
  }
  function deadInfo(sv) {
    if (!/deepseek/i.test((sv.baseUrl || '') + (sv.preset || ''))) return null;
    if (DEAD[sv.model]) return { hard: true };
    if (sv.model === 'deepseek-v4-flash') return { hard: false };
    return null;
  }

  function renderMain() {
    var m = $('#main');
    if (!W || !W.live) { m.innerHTML = '<p class="note" style="margin-top:110px;text-align:center">請從 WARMTH OS 的「設定」打開這一頁。</p>'; return; }
    var def = null;
    for (var i = 0; i < data.list.length; i++) if (data.list[i].id === data.defaultId) def = data.list[i];
    var h = '';
    // 目前使用
    if (def) {
      var L = labelOf(def);
      h += '<section class="hero" aria-labelledby="hero-t"><small id="hero-t">角色現在用這個回覆</small><div class="who">' + tile(L.p) +
        '<span style="min-width:0"><b>' + esc(def.name || L.p.name) + '</b><span>' + esc(L.model) + (L.epLabel ? ' · ' + esc(L.epLabel) : '') + '</span></span></div>' +
        '<div class="acts"><button type="button" class="btn" data-act="test-def" data-id="' + esc(def.id) + '">' + ico('pulse') + '測試連線</button>' +
        (def.fromEnv ? '' : '<button type="button" class="btn" data-act="edit" data-id="' + esc(def.id) + '">修改</button>') + '</div>' +
        '<div id="hero-res" aria-live="polite"></div></section>';
    } else {
      h += '<section class="hero"><small>還沒有設定 AI</small><div class="who"><span style="min-width:0"><b>角色現在用離線示範回覆</b><span>接上任何一家 AI，TA 們就會用真正的 AI 跟你聊天。</span></span></div>' +
        '<div class="acts"><button type="button" class="btn p" data-act="add">' + ico('plus') + '新增 AI 服務</button></div></section>';
    }
    // 選擇智能模型（自動／拾光／雙星／失序）：換的是「餘溫官方」那個服務的模型；齒輪打開模型調配台（core-studio.js）
    var YC = null; try { YC = window.top.YWCores || null; } catch (e) { /* 略過 */ }
    if (YC && YC.glyph && window.YWStudio && OFFICIAL && OFFICIAL.v1) {
      var od = officialSaved(), curM = od ? od.model : '', opts = [YC.AUTO].concat(YC.list()), curO = opts.filter(function (o) { return o.id === curM; })[0];
      h += sec('智能模型');
      h += '<div class="gc pick"><div class="pick-h"><span><b id="pick-t">選擇智能模型</b><small>選擇適合當前對話的思考方式</small></span><button type="button" class="pick-gear" data-act="studio" aria-label="模型調配台：運行模式、風格、動畫與音效"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></button></div>' +
        '<div class="pick-list" role="radiogroup" aria-labelledby="pick-t">' + opts.map(function (o) {
          var on = o.id === curM, off = !!(YC.avail && !YC.avail(o.id));
          return '<button type="button" role="radio" aria-checked="' + on + '" class="pick-o' + (on ? ' on' : '') + (off ? ' soon' : '') + '" data-act="core-pick" data-id="' + o.id + '" style="--c1:' + o.c1 + ';--c2:' + o.c2 + '"' + (od && !off ? '' : ' disabled') + (off ? ' title="尚未開放"' : '') + '>' +
            '<span class="pick-ic" aria-hidden="true"><svg viewBox="0 0 32 32">' + YC.glyph(o.key) + '</svg></span><span class="pick-tx"><b>' + esc(o.key === 'auto' ? o.name : o.name) + '</b><em>' + esc(o.en) + '</em><small>' + esc(off ? '尚未開放' : o.tags) + '</small></span><i class="pick-r" aria-hidden="true"></i></button>';
        }).join('') + '</div>' +
        '<div class="pick-f"><span>目前選擇</span><b style="--c1:' + (curO ? curO.c1 : '#8FB8FF') + '">' + esc(curO ? curO.en : (od ? '其他模型' : '尚未加入餘溫官方')) + '</b></div>' +
        (od ? '' : '<p class="note">先在下面加入「餘溫官方」服務，就能在這裡選智能模型。</p>') +
        (od && data.defaultId !== od.id ? '<p class="note">角色現在用的是別的 AI 服務；選了這裡的模型會一起把「餘溫官方」設為預設。</p>' : '') + '</div>';
    }
    // 已設定的服務
    h += sec('已設定的 AI 服務');
    var ywLock = false; try { ywLock = !!(window.top.YWOfficial && window.top.YWOfficial.locked && window.top.YWOfficial.locked()); } catch (e) { /* 略過 */ }
    if (ywLock) h += '<p class="note" style="margin:0 0 10px">目前一律用「餘溫官方」回覆：自己接的 AI 服務要<b>微光（含）以上</b>會員才能用（開通後自動恢復）。</p>';
    if (data.list.length) {
      h += '<div class="gc list">';
      data.list.forEach(function (sv) {
        var L2 = labelOf(sv), dead = deadInfo(sv), ep2 = L2.ep && epOf(L2.p, L2.ep);
        var tags = (sv.id === data.defaultId ? '<span class="tag def">預設</span>' : '') + (dead && dead.hard ? '<span class="tag old">模型已停用</span>' : '') + (ep2 && ep2.local ? '<span class="tag loc">' + (ep2.id === 'ollama' ? 'Ollama 本機' : '自架') + '</span>' : '') + (sv.fromEnv ? '<span class="tag">伺服器設定</span>' : '');
        h += '<button type="button" class="prow" data-act="row" data-id="' + esc(sv.id) + '">' + tile(L2.p, true) + '<span class="t"><b>' + esc(sv.name || L2.p.name) + '</b><span class="s">' + esc(L2.model) + (L2.epLabel ? ' · ' + esc(L2.epLabel) : '') + '</span>' + (tags ? '<span class="tags">' + tags + '</span>' : '') + '</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
        if (dead) {
          h += '<div class="fix">' + (dead.hard
            ? '<b>' + esc(sv.model) + '</b> 已在 2026/7/24 停用，現在送出會失敗。換成官方的新模型：'
            : '<b>deepseek-v4-flash</b> 是舊名稱，現在由 V4.1 Flash 回覆。可以直接換成新名稱：') +
            '<div class="row"><button type="button" class="btn" data-act="mig" data-id="' + esc(sv.id) + '" data-model="deepseek-flash">V4.1 Flash（快速、便宜）</button>' +
            (dead.hard ? '<button type="button" class="btn" data-act="mig" data-id="' + esc(sv.id) + '" data-model="deepseek-v4-pro">V4 Pro（旗艦）</button>' : '') + '</div></div>';
        }
      });
      h += '</div>';
    } else h += '<div class="gc empty">還沒有任何 AI 服務。</div>';
    h += '<button type="button" class="btn p block" style="margin-top:12px" data-act="add">' + ico('plus') + '新增 AI 服務</button>';
    h += '<p class="note">可以設定好幾家，每家各自測試；預設那一家負責所有角色的回覆。金鑰只存在' + (LOCAL ? '這個瀏覽器' : '你的 WARMTH 伺服器') + '。' + (data.policy ? '<br>' + esc(data.policy) : '') + '</p>';
    // 照片
    var im = data.image;
    h += sec('TA 傳的照片（選填）', 'photos');
    if (im) {
      h += '<div class="gc form"><p class="note" style="margin:0 2px 12px">不填的話，TA 傳的照片是一張有顏色和一句話的拍立得卡片。填了 OpenAI Images 相容的服務，才會真的生成照片（每天最多 ' + esc(im.dailyCap) + ' 張，今天用了 ' + esc(im.usedToday || 0) + ' 張）。不會生成人像。</p>' +
        field('im-base', '服務網址', im.baseUrl, 'https://api.openai.com/v1', 'url') + field('im-key', 'API Key', im.apiKey, '', 'text', true) + field('im-model', '模型', im.model, 'gpt-image-1') +
        // 預設提示詞：每次生成都自動接在提示詞後面（例如固定一種畫風）；清空再儲存就不加
        '<label class="fld"><span>預設提示詞（選填）</span><span class="inp has-eye"><input id="im-style" type="text" maxlength="200" value="' + esc(im.stylePrompt || '') + '" placeholder="例：水彩風格，柔和光" autocomplete="off" spellcheck="false">' +
          '<button type="button" class="eye" data-act="im-style-clr" aria-label="清除預設提示詞">' + ico('x') + '</button></span></label>' +
        '<p class="note" style="margin:-4px 2px 12px">每次生成照片，都會自動接在提示詞的最後面（像是固定的畫風、光線）。清空再按「儲存」就不加。</p>' +
        '<div class="row2"><button type="button" class="btn" data-act="im-test">測試生成一張</button><button type="button" class="btn p" data-act="im-save">儲存</button></div><div id="im-res" aria-live="polite"></div></div>';
    } else h += '<div class="gc empty">讀不到照片設定。</div>';
    // 影片：TA 想拍時先在聊天裡問，按了才送出（yw-clip.js）
    var cl = data.clip;
    if (cl) {
      h += sec('TA 拍的影片（選填）', 'clips');
      h += '<div class="gc form"><p class="note" style="margin:0 2px 12px">用智譜的免費服務。每次都先問你，按了才拍。</p>' +
        (cl.ready ? '<div class="oc-srv ok"><i class="d"></i><span><b>已連上智譜</b><small>' + (cl.own ? '用你填的金鑰' : '用「AI 服務」裡的金鑰') + '</small></span></div>' +
          '<label class="switch"><span>TA 可以主動問</span><input class="sw" id="cl-on" data-act="cl-on" type="checkbox" role="switch"' + (cl.on ? ' checked' : '') + '></label>' : '') +
        (cl.ready && !cl.own ? '' : cl.own ? '<div class="row"><button type="button" class="btn" data-act="cl-off">移除金鑰</button></div>'
          : field('cl-key', '智譜 API Key', '', '', 'text', true) + '<div class="row"><button type="button" class="btn p" data-act="cl-save">連接</button></div>') +
        '<div id="cl-res" aria-live="polite"></div></div>';
    }
    // 聲音：金鑰搬到「設定 → 聲音與通話 → 聲音服務」（那裡可以連接、更換、移除，也能用名字挑聲音）；這裡只留一條路過去
    h += sec('聲音');
    h += '<div class="gc list"><button type="button" class="prow" data-act="go-voice"><span class="t"><b>聲音服務</b><span class="s">在「聲音與通話」連接 ElevenLabs、Fish Audio</span></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></div>';
    // 圖片文字辨識（OCR）：每張都讀（她 12/12：刪掉「什麼時候讀」）＋用哪一種辨識（進階：後端的金鑰在 Supabase，瀏覽器拿不到）
    var OC = window.WarmthOCR, oc = OC ? OC.config() : { key: '', mode: 'local', when: 'tap' };
    var OCM = [['auto', '自動', ''], ['server', '只用後端', ''], ['key', '這台裝置的金鑰', ''], ['local', '離線辨識', '不出這台裝置']];
    h += sec('圖片文字辨識');
    h += '<div class="gc form"><p class="note" style="margin:0 2px 12px">你傳的每張照片、上傳的表情包都會把字抄出來給 TA。TA 的模型看得懂圖時，照片直接給它看，不用等讀字。</p>' +
      '<div class="oc-srv" id="oc-srv" aria-live="polite"><i class="d"></i><span><b>後端辨識</b><small>檢查中…</small></span></div>' +
      '<p class="note" id="oc-when-note" style="margin:10px 2px 0">' + esc(ocWhenNote('all', oc)) + '</p>' +
      '<details class="adv"><summary>進階：用哪一種辨識</summary>' +
      '<div class="chips" role="radiogroup" aria-label="用哪一種辨識" data-wk-capsule="ai-ocmode" style="margin:6px 0 4px">' + OCM.map(function (x) {
        return '<button type="button" class="chip" role="radio" data-act="oc-mode" data-v="' + x[0] + '" aria-pressed="' + (oc.mode === x[0]) + '" aria-checked="' + (oc.mode === x[0]) + '">' + esc(x[1]) + (x[2] ? '<i>' + esc(x[2]) + '</i>' : '') + '</button>';
      }).join('') + '</div>' +
      '<p class="note" id="oc-mode-note" style="margin:6px 2px 0">' + esc(ocModeNote(oc.mode)) + '</p></details>' +
      '<div style="margin-top:14px">' + field('oc-key', 'Google API Key<em>' + (oc.key ? '（已設定' + (oc.engine ? '・' + esc(OC.engineName(oc.engine)) : '') + '）' : '（選填，備用）') + '</em>', oc.key, 'AIza…', 'text', true) +
      field('oc-url', '自建後端網址<em>（選填，例如 EasyOCR）</em>', oc.server || '', 'https://你的機器:8000/ocr', 'text') + '</div>' +
      '<div class="row2"><button type="button" class="btn" data-act="oc-test">測試辨識</button><button type="button" class="btn p" data-act="oc-save">儲存</button></div><div id="oc-res" aria-live="polite"></div>' +
      '<p class="note" style="margin:12px 2px 0">後端的 Google 金鑰放在 Supabase，不會出現在網頁裡，換手機、加到主畫面都不用再貼。<a class="lnk" href="https://github.com/watermelon0307/watermelon0307.github.io/blob/main/supabase/functions/ocr/README.md" target="_blank" rel="noopener">怎麼架後端</a></p></div>';
    m.innerHTML = h;
    paintOcrServer();
  }
  // 「什麼時候讀」下面那一行：照「用哪一種辨識」講照片實際送去哪裡
  function ocWhenNote(w, c) {
    if (w === 'tap') return '照片不會自動送去讀字。';
    c = c || {};
    var OC = window.WarmthOCR, nat = OC && OC.nativeReady && OC.nativeReady(), free = 'Gemini 的免費層金鑰，內容可能被 Google 拿去改進產品，私人照片建議用付費層。';
    var head = nat ? '先用這台裝置內建的讀字（不出手機）；不能用時，' : '';
    if (c.mode === 'local') return nat ? '只用這台裝置內建的讀字（不出手機）。' : '離線辨識不會自動讀。要自動讀，請在下面的進階改成「自動」。';
    if (c.mode === 'key') return head + (c.key ? '會用這台裝置的 Google 金鑰，直接把照片送到 Google（Vision 或 Gemini），不經過餘溫。' + free : '要先在下面貼這台裝置的 Google 金鑰才會自動讀。');
    if (c.server) return head + '會把照片送到你填的自建後端' + (c.mode === 'auto' && c.key ? '；連不到時改用這台裝置的 Google 金鑰直接送到 Google。' : '。');
    return head + '會把照片經過餘溫的 Supabase 函式送到 Google（Vision 或 Gemini）；要先登入餘溫。' + (c.mode === 'auto' && c.key ? '後端不能用時，改用這台裝置的 Google 金鑰直接送。' : '') + free;
  }
  function ocModeNote(m) {
    return m === 'server' ? '只用後端：後端不能用時會直接告訴你原因。'
      : m === 'key' ? '用這台裝置貼的 Google 金鑰讀字（金鑰只存在這個瀏覽器）。沒貼金鑰就改用離線辨識。'
      : m === 'local' ? '在這台裝置上讀字，不用網路以外的服務；第一次要下載約 10MB 的辨識資料，中文準確度普通。離線辨識不會自動讀，只在按「讀出圖片文字」時用。'
      : '先用後端；後端還沒架好或連不到時，改用這台裝置的金鑰，再不行就用離線辨識（離線辨識只在你按的時候用）。';
  }
  function paintOcrServer() {
    var box = $('#oc-srv'), OC = window.WarmthOCR;
    if (!box || !OC || !OC.serverStatus) return;
    var put = function (cls, t) { box.className = 'oc-srv ' + cls; box.querySelector('small').textContent = t; };
    OC.serverStatus().then(function (r) {
      var st = r && r.state;
      if (st === 'ok') put('ok', '已連上（' + (r.engine === 'gemini' ? 'Gemini' : r.engine === 'vision' ? 'Google Vision' : 'Google Vision，不能用時改用 Gemini') + '）');
      else if (st === 'nokey') put('warn', '後端已經架好，但還沒設定 GOOGLE_API_KEY（Supabase → Edge Functions → Secrets）');
      else if (st === 'auth') put('warn', '要先登入餘溫才能用後端');
      else if (st === 'off') put('bad', '這個網站沒有設定後端');
      else put('bad', '還沒架好或暫時連不到：先用這台裝置的金鑰或離線辨識');
    }, function () { put('bad', '暫時連不到後端'); });
  }
  function sec(t, id) { return '<h2 class="sec"' + (id ? ' id="' + id + '"' : '') + '>' + esc(t) + '</h2>'; }
  // 從別的畫面指到某一區（TA 的手機「去設定生圖服務」→ AI.html#photos）：第一次畫好之後捲過去
  function jump() { var id = String(location.hash || '').slice(1), el = /^[a-z]+$/.test(id) ? document.getElementById(id) : null; if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start' }); }
  window.addEventListener('hashchange', jump);
  // 「餘溫官方」這個服務（有好幾個時優先拿預設的那個）
  function officialSaved() {
    if (!OFFICIAL || !OFFICIAL.v1) return null;
    var want = String(OFFICIAL.v1).replace(/\/+$/, ''), hit = null;
    data.list.forEach(function (sv) { if (String(sv.baseUrl || '').replace(/\/+$/, '') === want && (!hit || sv.id === data.defaultId)) hit = sv; });
    return hit;
  }
  function pickCore(model) {
    var od = officialSaved(); if (!od) return Promise.reject(new Error('還沒有加入餘溫官方'));
    return api('/api/providers', { body: { id: od.id, kind: od.kind, preset: od.preset, name: od.name, baseUrl: od.baseUrl, model: model, vision: model !== 'warmth-chaos', tools: typeof od.tools === 'boolean' ? od.tools : true } })
      .then(function () { if (data.defaultId !== od.id) return api('/api/providers/' + encodeURIComponent(od.id) + '/default', { body: {} }); })
      .then(function () { bump(); return load(); });
  }
  function openStudio(k) {
    var cur = officialSaved(), ck = k || (cur && cur.model) || 'binary';
    window.YWStudio.open({ key: ck === 'warmth-auto' ? 'afterglow' : ck, current: cur ? cur.model : '', use: cur ? pickCore : null });
  }
  function ico(n) {
    var d = { plus: 'M12 5v14M5 12h14', pulse: 'M3 12h4l2.5-6 4 12 2.5-6H21', trash: 'M5 7h14M10 11v6M14 11v6M7 7l1 12h8l1-12M9 7V4h6v3', star: 'M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z', edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', x: 'M6 6l12 12M18 6L6 18' }[n] || '';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
  }
  function field(id, label, val, ph, type, secret) {
    return '<label class="fld"><span>' + label + '</span><span class="inp' + (secret ? ' has-eye' : '') + '"><input id="' + id + '" type="' + (secret ? 'password' : (type === 'url' ? 'url' : 'text')) + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" autocomplete="off" autocapitalize="off" spellcheck="false"' + (type === 'url' ? ' inputmode="url"' : '') + '>' +
      (secret ? '<button type="button" class="eye" data-act="eye" data-for="' + id + '" aria-label="顯示金鑰">' + ico('eye') + '</button>' : '') + '</span></label>';
  }
  function resultHtml(r) {
    if (r === 'wait') return '<div class="result wait">測試中…</div>';
    if (!r) return '';
    if (r.ok) {
      var n = (r.models || []).filter(function (x) { return !NOT_CHAT.test(x); }).length;
      return '<div class="result ok">連線成功（' + ((r.latencyMs || 0) / 1000).toFixed(1) + ' 秒）' + (r.reply ? '：「' + esc(String(r.reply).slice(0, 40)) + '」' : '') + (n ? '<small>這把金鑰可以用 ' + n + ' 個模型</small>' : '') + '</div>';
    }
    var e = r.error || {};
    return '<div class="result bad">連線失敗' + (e.code ? '（' + esc(e.code) + '）' : '') + (e.hint ? '<small>' + esc(e.hint) + '</small>' : '') + (e.message ? '<small class="mono">' + esc(String(e.message).slice(0, 220)) + '</small>' : '') + '</div>';
  }

  // ---------- 動作選單（點已設定的服務） ----------
  function openSheet(sv) {
    var el = $('#sheet'), L = labelOf(sv), isDef = sv.id === data.defaultId;
    el.innerHTML = '<div class="card"><h3 id="sh-title">' + esc(sv.name || L.p.name) + '</h3><p>' + esc(L.model) + (L.epLabel ? ' · ' + esc(L.epLabel) : '') + '<br><span class="mono">' + esc(sv.model) + ' · ' + esc(sv.baseUrl || (sv.kind === 'anthropic' ? 'Anthropic 官方' : '')) + '</span></p>' +
      (isDef ? '' : '<button type="button" class="btn" data-act="def" data-id="' + esc(sv.id) + '">' + ico('star') + '設為預設</button>') +
      '<button type="button" class="btn" data-act="test-row" data-id="' + esc(sv.id) + '">' + ico('pulse') + '測試連線</button>' +
      (sv.fromEnv ? '' : '<button type="button" class="btn" data-act="edit" data-id="' + esc(sv.id) + '">' + ico('edit') + '修改</button><button type="button" class="btn bad" data-act="del" data-id="' + esc(sv.id) + '">' + ico('trash') + '刪除</button>') +
      '<div id="sh-res" aria-live="polite"></div><button type="button" class="btn c" data-act="sheet-close">關閉</button></div>';
    el.hidden = false; el.classList.add('in'); void el.offsetWidth; el.classList.remove('in');
    var f = el.querySelector('button'); if (f) f.focus();
  }
  function closeSheet() { var el = $('#sheet'); if (el.hidden) return; el.classList.add('in'); setTimeout(function () { el.hidden = true; el.classList.remove('in'); el.innerHTML = ''; }, 260); }
  function savedById(id) { for (var i = 0; i < data.list.length; i++) if (data.list[i].id === id) return data.list[i]; return null; }

  // ---------- 編輯器 ----------
  var ed = null;
  function openEditor(sv) {
    ed = { step: sv ? 2 : 1, editId: sv ? sv.id : null, p: null, ep: null, model: '', mobj: null, base: '', key: '', kind: 'openai', makeDef: !data.list.length || (sv && sv.id === data.defaultId) || !sv, test: null, live: [], auto: '', tested: '',
      vis: sv && typeof sv.vision === 'boolean' ? { on: sv.vision, by: 'saved' } : { on: false, by: 'guess' }, visBusy: false };
    if (sv) {
      var c = catOfSaved(sv);
      ed.p = c.p; ed.ep = c.ep; ed.kind = sv.kind || c.p.kind || 'openai';
      ed.model = sv.model || '';
      ed.think = sv.extra && (sv.extra.thinking === true || sv.extra.thinking === false || sv.extra.thinking === 'auto') ? sv.extra.thinking : (c.ep === 'ling' ? 'auto' : null);
      ed.effort = (sv.extra && sv.extra.effort) || '';
      if (c.p.epInput && /^ep-/.test(ed.model)) { ed.epid = ed.model; }
      var f = c.p.groups ? findModel(c.p, sv.model) : null;
      ed.mobj = f ? f.m : null;
      var e = c.ep && epOf(c.p, c.ep), dflt = (e && e.base) || c.p.base || '';
      ed.base = sv.baseUrl && sv.baseUrl.replace(/\/+$/, '') !== dflt.replace(/\/+$/, '') ? sv.baseUrl : '';
      if (DEAD[ed.model]) { ed.model = 'deepseek-flash'; ed.mobj = findModel(c.p, 'deepseek-flash').m; ed.auto = '原本的 ' + sv.model + ' 已停用，先幫你換成 V4.1 Flash；儲存後才會生效。'; }
    }
    var el = $('#editor');
    el.hidden = false; el.classList.add('in'); void el.offsetWidth; el.classList.remove('in');
    renderEditor();
  }
  function closeEditor() { var el = $('#editor'); if (el.hidden) return; el.classList.add('in'); setTimeout(function () { el.hidden = true; el.classList.remove('in'); el.innerHTML = ''; el.removeAttribute('data-step'); ed = null; }, 300); }
  function choose(p) {
    ed.p = p; ed.kind = p.kind || 'openai'; ed.base = ''; ed.key = ''; ed.test = null; ed.live = []; ed.auto = ''; ed.tested = ''; ed.vis = { on: false, by: 'guess' };
    var subs = subsOf(p);
    ed.ep = subs ? subs[0].id : null;
    if (p.groups) { var g = p.groups[0]; ed.mobj = g.models[0]; ed.model = modelId(ed.mobj, ed.ep); } else { ed.mobj = null; ed.model = ''; }
    ed.step = 2;
    renderEditor();
  }
  function groupOk(g) { return !g.via || !ed.ep || g.via.indexOf(ed.ep) >= 0; }
  function pickModel(gi, mi) {
    var g = ed.p.groups[gi], m = g.models[mi], subs = subsOf(ed.p), before = ed.ep;
    ed.auto = '';
    if (subs && g.via && g.via.indexOf(ed.ep) < 0) {
      var from = epOf(ed.p, ed.ep);
      ed.ep = g.via[0]; ed.base = '';
      var e = epOf(ed.p, ed.ep), nm = m.short || m.label, id2 = modelId(m, ed.ep);
      if (!e.local) ed.auto = nm + ' 只在「' + e.label + '」提供，已切到那裡；模型名稱是 ' + id2 + '。';
      else if (from && from.local) ed.auto = nm + ' 在「' + from.label + '」沒有，已切到「' + e.label + '」；模型名稱換成 ' + id2 + '。';
      else ed.auto = nm + ' 是開源權重，官方 API 沒有提供，已切到「' + e.label + '」；模型名稱換成 ' + id2 + '。';
    }
    ed.mobj = m; ed.model = modelId(m, ed.ep); ed.test = null;
    renderEditor(before !== ed.ep);
  }
  function pickEp(id) {
    if (id === ed.ep) return;
    var old = ed.mobj, e = epOf(ed.p, id);
    ed.ep = id; ed.base = ''; ed.test = null; ed.auto = ''; ed.think = null;
    if (id === 'ling' && !ed.model) ed.model = 'inclusionAI/Ling-3.0-tiny';
    if (ed.p.groups) {
      var f = old && findModel(ed.p, old.id);
      if (f && groupOk(f.g)) ed.model = modelId(f.m, id);
      else {
        var g2 = null;
        for (var i = 0; i < ed.p.groups.length; i++) if (groupOk(ed.p.groups[i])) { g2 = ed.p.groups[i]; break; }
        if (g2) { ed.mobj = g2.models[0]; ed.model = modelId(ed.mobj, id); if (old) ed.auto = '「' + e.label + '」沒有 ' + (old.short || old.label) + '，改成 ' + (ed.mobj.short || ed.mobj.label) + '（' + ed.model + '）。'; }
      }
    }
    renderEditor();
  }
  function curEp() { return ed.ep ? epOf(ed.p, ed.ep) : null; }
  function baseNow() { var e = curEp(); return (ed.base || '').trim() || (e && e.base) || ed.p.base || ''; }
  function needBase() { var e = curEp(); return !!((e && e.needBase) || ed.p.needBase); }
  function keyNow() {
    var k = (ed.key || '').trim(), e = curEp();
    if (k) return k;
    if (ed.editId) return '';                       // 修改時留空＝沿用已存的金鑰
    if (ed.p.keyless) return 'warmth-official';      // 餘溫官方：身分由外殼補上登入憑證
    if (e && e.keyless) return 'ollama';             // Ollama 不看金鑰，後端要求要有一組
    if (e && e.keyOptional) return 'sk-none';        // 自架端點沒設金鑰時用佔位值
    return '';
  }
  function presetNow() { var e = curEp(); return (e && e.preset) || ed.p.preset; }
  function nameNow() {
    var e = curEp();
    if (ed.p.relay) return '中轉站（' + (ed.kind === 'anthropic' ? 'Claude 格式' : 'OpenAI 格式') + '）';
    if (ed.p.id === 'open') return e ? e.label : '自訂端點';
    return ed.p.name + (e && ed.p.endpoints && e.id !== ed.p.endpoints[0].id ? ' · ' + e.label : '');
  }
  function sig() { return [ed.p && ed.p.id, ed.ep, baseNow(), ed.model, keyNow(), ed.kind].join('|'); }

  function renderEditor(flash) {
    var el = $('#editor');
    if (!ed) return;
    var oldBody = el.querySelector('.ed-body'), keepTop = oldBody ? oldBody.scrollTop : 0, keepStep = el.getAttribute('data-step');
    var fa = document.activeElement, keepFocus = fa && el.contains(fa) && fa.getAttribute('data-act') ? ['data-act', 'data-g', 'data-m', 'data-ep', 'data-v', 'data-p'].map(function (k) { var v = fa.getAttribute(k); return v === null ? '' : '[' + k + '="' + String(v).replace(/"/g, '\\"') + '"]'; }).join('') : (fa && fa.id && el.contains(fa) ? '#' + fa.id : '');
    var h = '<div class="ed-bar"><button type="button" class="pill" data-act="ed-back" aria-label="' + (ed.step === 2 && !ed.editId ? '回到選服務商' : '取消') + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>' + (ed.step === 2 && !ed.editId ? '返回' : '取消') + '</button><h2 id="ed-title" tabindex="-1">' + (ed.editId ? '修改 AI 服務' : (ed.step === 1 ? '選一家 AI' : '設定 ' + esc(ed.p.name))) + '</h2><span class="bar-gap" aria-hidden="true"></span></div><div class="ed-body">';
    if (ed.step === 1) {
      h += '<p class="lead">每家的價格、中文表現和內容規範都不一樣；之後隨時可以再加一家或換掉。</p><div class="pgrid">';
      CAT.forEach(function (p) { if (p.hidden) return; if (OFFICIAL && OFFICIAL.v1 && p.id !== 'warmth' && !(window.YWOfficial && window.YWOfficial.ownApi && window.YWOfficial.ownApi())) return; h += '<button type="button" class="pcard" data-act="choose" data-p="' + p.id + '">' + tile(p, true) + '<span><b>' + esc(p.name) + '</b><span>' + esc(p.sub) + '</span></span></button>'; });
      h += '</div>';
    } else {
      var p = ed.p, subs = subsOf(p), e = curEp();
      h += '<div class="gc phead">' + tile(p) + '<span class="t"><b>' + esc(p.name) + '</b><span>' + esc(p.sub) + '</span></span>' + (ed.editId ? '' : '<button type="button" class="btn" data-act="ed-back">換一家</button>') + '</div>';
      h += '<div class="iconrow"><button type="button" class="lnk" data-act="icon-pick" data-p="' + p.id + '">換成自己的圖示</button>' + (icons()[p.id] ? '<button type="button" class="lnk" data-act="icon-reset" data-p="' + p.id + '">用回原本的</button>' : '') + '</div>';
      if (p.note) h += '<p class="note">' + esc(p.note) + '</p>';
      if (subs) {
        h += '<h3 class="sec" style="margin-top:18px">' + (p.platforms ? '平台' : '連線方式') + '</h3>';
        if (p.platforms) {
          h += '<div class="chips" role="group" aria-label="平台" data-wk-capsule="ai-ep-chips">';
          subs.forEach(function (s) { h += '<button type="button" class="chip" data-act="ep" data-ep="' + s.id + '" aria-pressed="' + (s.id === ed.ep) + '">' + esc(s.label) + '</button>'; });
          h += '</div>';
        } else {
          var idx = 0;
          subs.forEach(function (s, i) { if (s.id === ed.ep) idx = i; });
          h += '<div class="seg' + (flash ? ' flash' : '') + '" role="group" aria-label="連線方式" data-wk-capsule="ai-ep-seg"><span class="thumb" aria-hidden="true" style="width:calc((100% - 8px) / ' + subs.length + ');transform:translateX(' + (idx * 100) + '%)"></span>';
          subs.forEach(function (s) { h += '<button type="button" data-act="ep" data-ep="' + s.id + '" aria-pressed="' + (s.id === ed.ep) + '">' + esc(s.label) + '</button>'; });
          h += '</div>';
        }
        if (e && e.note) h += '<p class="epnote">' + esc(e.note) + '</p>';
      }
      if (p.groups) {
        h += '<h3 class="sec" style="margin-top:18px">模型</h3>';
        p.groups.forEach(function (g, gi) {
          var via = g.via ? g.via.map(function (v) { var x = epOf(p, v); return x ? x.label : v; }).join('、') : '';
          h += '<div class="grp"><h4>' + esc(g.name) + (via ? '<span class="via' + (groupOk(g) ? ' off' : '') + '">' + esc(via) + '</span>' : '') + '</h4><div class="chips">';
          g.models.forEach(function (m, mi) {
            var on = ed.mobj === m;
            h += '<button type="button" class="chip' + (groupOk(g) ? '' : ' dim') + '" data-act="model" data-g="' + gi + '" data-m="' + mi + '" aria-pressed="' + on + '">' + esc(m.short || m.label) + (m.tag ? '<i>' + esc(m.tag) + '</i>' : '') + '</button>';
          });
          h += '</div></div>';
        });
        if (ed.epid) h += '<div class="pick"><b>自己的接入點</b><span class="mono">model = ' + esc(ed.epid) + '</span><p>填了接入點 ID，上面選的模型就不會用到。</p></div>';
        else if (ed.mobj) h += '<div class="pick"><b>' + esc(ed.mobj.label) + '</b><span class="mono">model = ' + esc(ed.model) + '</span>' + (ed.mobj.note ? '<p>' + esc(ed.mobj.note) + '</p>' : '') + '<div class="auto" role="status"' + (ed.auto ? '' : ' hidden') + '>' + esc(ed.auto) + '</div></div>';
        else h += '<div class="pick"><b>' + esc(ed.model || '請選一個模型') + '</b><div class="auto" role="status"' + (ed.auto ? '' : ' hidden') + '>' + esc(ed.auto) + '</div></div>';
      }
      h += '<h3 class="sec" style="margin-top:20px">連線資料</h3><div class="gc form">';
      if (p.epInput) h += '<label class="fld"><span>接入點 ID<em>選填</em></span><span class="inp"><input id="ed-epid" type="text" value="' + esc(ed.epid || '') + '" placeholder="ep-2026…（填了就用這個）" autocomplete="off" autocapitalize="off" spellcheck="false"></span></label>';
      if (!p.groups) {
        if (ed.vis.by === 'guess') ed.vis.on = VISION_RE.test(ed.model || '');
        h += '<label class="fld"><span>模型名稱</span><span class="inp"><input id="ed-model" type="text" value="' + esc(ed.model) + '" placeholder="' + esc((e && e.hint) || p.modelHint || '照服務商的寫法填') + '" autocomplete="off" autocapitalize="off" spellcheck="false"></span></label>' + liveModels() +
          '<label class="switch vis"><span>看得懂圖片<small id="ed-vis-n" aria-live="polite">' + esc(visNote()) + '</small></span><input class="sw" id="ed-vis" type="checkbox" role="switch"' + (ed.vis.on ? ' checked' : '') + '></label>';
      }
      var keyPh = ed.editId ? '已儲存（不改就留空）' : (e && e.keyless ? '免填' : (e && e.keyOptional ? '選填' : (p.id === 'open' ? 'sk-…' : p.key)));
      h += field('ed-key', 'API Key' + (e && e.keyless ? '<em>Ollama 不需要</em>' : ''), ed.key, keyPh, 'text', true);
      if (needBase()) h += field('ed-base', '服務網址<em>必填</em>', ed.base, (e && e.basePh) || p.basePh || 'https://…/v1', 'url');
      else h += '<details class="adv"' + (ed.base ? ' open' : '') + '><summary>進階：自訂服務網址</summary>' + field('ed-base', '服務網址', ed.base, baseNow() || '用預設', 'url') + '</details>';
      // 思考模式：OpenAI 相容的服務都可以設。轉接層會用各家模型自己的參數去開關（Gemini、GPT、DeepSeek、Qwen、豆包、GLM、Kimi、本機模型…）；
      // 模型不支援就照常回覆（被供應商拒絕的參數會自動拿掉並記住）。Claude 走自己的設定（角色的「深度思考」），不在這裡。
      // 一般文字聊天預設帶 fast（把思考降到最低）；角色開「深度思考」或這裡選「一律開」時不帶。
      if (ed.kind !== 'anthropic') {
        var tk = ed.think == null ? (e && e.id === 'ling' ? 'auto' : 'none') : String(ed.think);
        h += '<label class="fld"><span>思考模式<em>會先思考再回答的模型才有作用；關掉回覆比較快</em></span><div class="chips" role="group" aria-label="思考模式" data-wk-capsule="ai-think">' +
          [['auto', '自動：聊天關、辯論與圓桌開'], ['true', '一律開'], ['false', '一律關'], ['none', '照模型預設']].map(function (x) { return '<button type="button" class="chip" data-act="think" data-v="' + x[0] + '" aria-pressed="' + (tk === x[0]) + '">' + esc(x[1]) + '</button>'; }).join('') + '</div></label>';
      }
      h += '<div class="fld" id="ed-effort">' + effortHtml() + '</div>';
      h += '<label class="switch"><span>設為預設<small>所有角色都用這一家回覆</small></span><input class="sw" id="ed-def" type="checkbox" role="switch"' + (ed.makeDef ? ' checked' : '') + '></label>';
      h += '<div class="row2"><button type="button" class="btn" data-act="ed-test">' + ico('pulse') + '只測試</button><button type="button" class="btn p" data-act="ed-save">測試並儲存</button></div><div id="ed-res" aria-live="polite">' + resultHtml(ed.test) + '</div></div>';
      if (e && e.local) h += '<p class="note">本機和自架的模型不會使用「外部服務（MCP）」的工具，避免模型不支援時整段回覆失敗。</p>';
    }
    h += '</div>';
    el.innerHTML = h;
    var sameStep = keepStep === String(ed.step);
    el.setAttribute('data-step', String(ed.step));
    var nb = el.querySelector('.ed-body');
    if (nb && sameStep) nb.scrollTop = keepTop;
    var back = sameStep && keepFocus ? el.querySelector(keepFocus) : null;
    if (back) back.focus({ preventScroll: true });
    else if (!sameStep) { var t = $('#ed-title'); if (t) t.focus({ preventScroll: true }); }
    loadEffort();
  }
  // ---------- 推理強度 ----------
  // 檔位由主程式照「網址＋模型」給（ywLv：只有各家文件寫明的才有），這裡不自己猜；選了但換到不支援的模型時，會當作沒選
  var EF_N = { minimal: '極低', low: '低', medium: '中', high: '高', xhigh: '很高', max: '最高' }, efMap = {}, efT = 0;
  function efKey() { return [ed.kind, baseNow(), ed.epid || ed.model].join('|'); }
  function loadEffort() {
    if (!ed || ed.step !== 2) return;
    var k = efKey();
    if (efMap[k]) { paintEffort(); return; }
    clearTimeout(efT);
    efT = setTimeout(function () {
      if (!ed || efKey() !== k) return;
      api('/api/providers/effort?kind=' + ed.kind + '&baseUrl=' + encodeURIComponent(baseNow()) + '&model=' + encodeURIComponent(ed.epid || ed.model)).then(function (r) {
        efMap[k] = r && Array.isArray(r.levels) ? r : { levels: [] };
        if (ed && efKey() === k) paintEffort();
      }, function () { if (ed && efKey() === k) paintEffort(true); });
    }, 260);
  }
  function effortHtml(fail) {
    var L = efMap[efKey()], h = '<span><b style="font:inherit;white-space:nowrap">推理強度</b><em>回答前先想多久；想得越多越慢，用掉的 token 也越多</em></span>', eff = ed.effort || '';
    if (!L) return h + '<p class="epnote">' + (fail ? '讀不到這個模型支援哪些檔位，先照預設。' : ed.model || ed.epid ? '正在看這個模型支援哪些檔位…' : '先選模型，才知道有哪些檔位。') + '</p>';
    if (L.official) return h + '<p class="epnote">官方服務想多少由伺服器固定，這裡不用選。虹幣照 TA 實際寫出來的字數算，思考的部分不會另外扣。</p>';
    if (!L.levels.length) return h + '<p class="epnote">這個模型沒有可以選的強度，或還沒確認它收哪些檔位，先照預設。</p>';
    var off = ed.kind !== 'anthropic' && ed.think === false;
    if (off) return h + '<p class="epnote">上面的思考模式選了「一律關」，強度就不會用到。</p>';
    var sup = L.levels.indexOf(eff) >= 0, cur = eff === 'def' || sup ? eff : '';
    var items = [['', '預設'], ['def', '照模型預設']].concat(L.levels.map(function (v) { return [v, EF_N[v] || v]; }));
    h += '<div class="chips" role="group" aria-label="推理強度" data-wk-capsule="ai-effort">' + items.map(function (x) {
      return '<button type="button" class="chip" data-act="effort" data-v="' + x[0] + '" aria-pressed="' + (cur === x[0]) + '">' + esc(x[1]) + (EF_N[x[0]] ? '<i>' + x[0] + '</i>' : '') + '</button>';
    }).join('') + '</div>';
    var t = cur === '' ? '聊天時盡量少想，回得比較快；辯論、圓桌那些照模型自己的預設。' : cur === 'def' ? '什麼都不帶，聊天也照模型自己的預設，可能會慢一點。' : '聊天也會照這一檔想。' + (ed.kind !== 'anthropic' && ed.think === 'auto' ? '不過思考模式是「自動」，一般聊天還是關著。' : '') + '費用由服務商照 token 算，思考的部分通常也算在內。';
    if (eff && eff !== 'def' && !sup) t = '原本選的「' + (EF_N[eff] || eff) + '」這個模型沒有，先照預設。' + t;
    if (sup && (L.rejected || []).indexOf(eff) >= 0) t = '服務商退回過這一檔，現在實際上照模型預設在回。換一檔試試。';
    else if (cur && cur !== 'def' && !L.sure) t += '這不是官方網址，中轉的服務可能不理會這個設定。';
    return h + '<p class="epnote">' + esc(t) + '</p>';
  }
  function paintEffort(fail) { var box = $('#ed-effort'); if (box) box.innerHTML = effortHtml(fail); }
  function liveModels() {
    if (!ed.live || !ed.live.length) return '';
    var list = ed.live.filter(function (x) { return !NOT_CHAT.test(x); }).slice(0, 24);
    if (!list.length) return '';
    return '<div class="live-models" role="group" aria-label="這把金鑰可以用的模型">' + list.map(function (x) { return '<button type="button" class="chip" data-act="live" data-v="' + esc(x) + '" aria-pressed="' + (x === ed.model) + '">' + esc(x) + '</button>'; }).join('') + '</div>';
  }
  function readInputs() {
    if (!ed || ed.step !== 2) return;
    var k = $('#ed-key'), b = $('#ed-base'), m = $('#ed-model'), d = $('#ed-def');
    if (k) ed.key = k.value; if (b) ed.base = b.value; if (m) ed.model = m.value.trim(); if (d) ed.makeDef = d.checked;
    var ep2 = $('#ed-epid'); if (ep2) ed.epid = ep2.value.trim();
    if (ed.vis && ed.vis.by === 'guess') ed.vis.on = VISION_RE.test(ed.model || '');
  }
  // 「看得懂圖片」：猜的、實測的、她自己切的，各有一句話
  // 看不到圖時，照片實際上會送出什麼（讀字設定允許自動讀、而且有馬上能用的辨識，才有圖上的字）
  function blindTail() {
    var O = window.WarmthOCR, ocr = !!O && O.ready && O.ready('novision');
    return ocr ? '照片會改送你寫的話和圖上的字' : '照片只會送出你寫的話';
  }
  function visNote() {
    var v = ed && ed.vis;
    if (!v) return '';
    if (ed.visBusy) return '實測中：給它看兩張純色圖，請它說顏色…';
    if (v.by === 'test') return v.on ? '實測過：兩種顏色都答對，照片會直接給它看' : '實測過：認不出顏色，' + blindTail();
    if (v.by === 'user') return v.on ? '你自己打開的：照片會直接給它看' : '你自己關掉的：' + blindTail();
    if (v.by === 'testfail') return '這次沒辦法實測' + (v.err ? '（' + String(v.err).slice(0, 40) + '）' : '') + '，先照模型名稱判斷';
    if (v.by === 'guess') return (v.on ? '照模型名稱猜：看得懂' : '照模型名稱猜：只看得懂文字') + '。測試連線時會用兩張純色圖實測';
    return '測試連線時會用兩張純色圖實測';
  }
  function paintVis() { var sw = $('#ed-vis'), n = $('#ed-vis-n'); if (!ed) return; if (sw) sw.checked = !!ed.vis.on; if (n) n.textContent = visNote(); }
  // 兩張純色圖實測：兩次都答對才算看得懂；答錯就關；請求失敗就維持原本的判斷
  function visionTest() {
    if (!ed || !ed.p || ed.p.groups) return Promise.resolve();
    ed.visBusy = true; paintVis();
    var b = body(); b.noSave = true;
    return api('/api/providers/test-vision', { body: b }).then(function (v) {
      if (!ed) return;
      ed.visBusy = false;
      ed.vis = v && v.ok && typeof v.vision === 'boolean' ? { on: v.vision, by: 'test' } : { on: ed.vis.on, by: 'testfail', err: (v && v.error) || '' };
      paintVis();
    }, function (er) { if (!ed) return; ed.visBusy = false; ed.vis = { on: ed.vis.on, by: 'testfail', err: er && er.message || '' }; paintVis(); });
  }
  function body() {
    var b = { id: ed.editId || undefined, kind: ed.kind, preset: presetNow(), baseUrl: baseNow(), model: ed.epid || ed.model, apiKey: keyNow() };
    var e = curEp(), tk = ed.think == null ? (e && e.id === 'ling' ? 'auto' : null) : ed.think;
    // 額外參數：思考模式（轉接層依模型家族換成各家的參數；本機模型用 chat_template_kwargs.enable_thinking）；Ling 另帶官方建議採樣參數
    if (ed.kind !== 'anthropic') {
      var x = {};
      if (tk === 'auto' || tk === true || tk === false) x.thinking = tk;
      if (e && e.id === 'ling') { x.temperature = 1; x.top_p = 0.95; x.top_k = 20; }
      b.extra = x;
    }
    if (ed.kind === 'anthropic') b.extra = {};
    if (ed.effort) b.extra.effort = ed.effort;
    return b;
  }
  function validate() {
    if (!ed.model && !ed.epid) return '請先選或填一個模型';
    if (ed.epid && !/^[A-Za-z0-9._:\/-]{2,120}$/.test(ed.epid)) return '接入點 ID 只會有英文、數字和 - 這類符號';
    if (needBase() && !/^https?:\/\//i.test(baseNow())) return '請填 http(s) 開頭的服務網址';
    if (!ed.editId && !keyNow()) return '請貼上 API Key';
    return '';
  }
  function runTest() {
    readInputs();
    var bad = validate();
    if (bad) { toast(bad); return Promise.resolve(null); }
    ed.test = 'wait'; $('#ed-res').innerHTML = resultHtml('wait');
    var s = sig();
    return api('/api/providers/test', { body: body() }).then(function (r) {
      if (!ed) return null;
      if (r && r.ok && r.kind && ed.p.relay && r.kind !== ed.kind) { ed.kind = r.kind; toast('這個中轉站用的是' + (r.kind === 'anthropic' ? ' Claude' : ' OpenAI') + ' 格式，已自動切換'); }
      ed.test = r; ed.live = (r && r.models) || []; ed.tested = r && r.ok ? sig() : '';
      if (s !== sig()) ed.tested = '';
      renderEditor(true);
      if (r && r.ok && !ed.p.groups && ed.vis.by !== 'user') return visionTest().then(function () { return r; });   // 她自己切過就照她的，不再實測蓋掉
      return r;
    }).catch(function (er) { if (ed) { ed.test = { ok: false, error: { message: er.message } }; renderEditor(true); } return null; });
  }
  function save() {
    readInputs();
    var bad = validate();
    if (bad) { toast(bad); return; }
    var go = ed.tested === sig() ? Promise.resolve(ed.test) : runTest();
    go.then(function (r) {
      if (!ed || !r || !r.ok) { if (ed && r && !r.ok) toast('連線沒有成功，先修正再儲存'); return; }
      var e = curEp(), m = ed.mobj, b = body();
      b.name = nameNow();
      b.vision = ed.p.groups ? !!(m && m.vision) : !!ed.vis.on;
      // 只是回來改推理強度之類的：同一個服務原本能用工具（聯網搜索、查天氣…）就照舊，不要存一次就悄悄關掉
      var old = ed.editId && savedById(ed.editId);
      b.tools = old && old.baseUrl === b.baseUrl ? (typeof old.tools === 'boolean' ? old.tools : old.preset !== 'vcp') : !(e && e.local);
      b.makeDefault = ed.makeDef;
      var visBy = ed.vis && ed.vis.by, custom = !ed.p.groups;
      return api('/api/providers', { body: b }).then(function (res) {
        if (res && res.id && custom) {
          visMark(res.id);
          if (b.vision && (visBy === 'user' || visBy === 'test')) api('/api/providers/' + encodeURIComponent(res.id) + '/vision-ok', { body: {} }).catch(function () { /* 清不掉就等 7 天自己失效 */ });
        }
        if (ed.makeDef && res && res.id && res.defaultId !== res.id) return api('/api/providers/' + encodeURIComponent(res.id) + '/default', { body: {} });
        return res;
      }).then(function () {
        toast(ed.editId ? '已更新' : '已加入，角色現在由真正的 AI 回覆');
        closeEditor();
        bump();
        return load();
      });
    }).catch(function (er) { toast('沒有存成功：' + (er && er.message || '請再試一次')); });
  }

  // ---------- 事件 ----------
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-act]');
    if (!b) return;
    var a = b.getAttribute('data-act'), id = b.getAttribute('data-id');
    if (a === 'back') { if (window.YWStudio && window.YWStudio.isOpen()) window.YWStudio.close(); else if (!$('#editor').hidden) closeEditor(); else W.back(); }
    else if (a === 'studio') openStudio(b.getAttribute('data-k'));
    else if (a === 'core-pick') {
      var mid = b.getAttribute('data-id'); if (b.getAttribute('aria-checked') === 'true') return;
      Array.prototype.forEach.call(document.querySelectorAll('[data-act=core-pick]'), function (x) { x.disabled = true; });
      pickCore(mid).then(function () { var YC2 = window.top.YWCores, o = mid === 'warmth-auto' ? YC2.AUTO : YC2.byId(mid); toast('之後由' + (o ? o.name : mid) + '回覆'); var nb = document.querySelector('[data-act=core-pick][data-id="' + mid + '"]'); if (nb) nb.focus(); })
        .catch(function (er) { toast((er && er.message) || '沒有換成功'); Array.prototype.forEach.call(document.querySelectorAll('[data-act=core-pick]'), function (x) { x.disabled = false; }); });
    }
    else if (a === 'add') openEditor(null);
    else if (a === 'row') { var sv = savedById(id); if (sv) openSheet(sv); }
    else if (a === 'sheet-close') closeSheet();
    else if (a === 'edit') { var sv2 = savedById(id); closeSheet(); if (sv2) openEditor(sv2); }
    else if (a === 'def') api('/api/providers/' + encodeURIComponent(id) + '/default', { body: {} }).then(function () { closeSheet(); toast('已設為預設'); bump(); return load(); }).catch(function (er) { toast(er.message); });
    else if (a === 'del') {
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.lastChild.textContent = '再按一次確定刪除'; return; }
      api('/api/providers/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () { closeSheet(); toast('已刪除'); bump(); return load(); }).catch(function (er) { toast(er.message); });
    }
    else if (a === 'test-row' || a === 'test-def') {
      var box = a === 'test-row' ? $('#sh-res') : $('#hero-res');
      box.innerHTML = resultHtml('wait');
      api('/api/providers/test', { body: { id: id } }).then(function (r) {
        box.innerHTML = resultHtml(r);
        var sv4 = savedById(id);
        if (!r || !r.ok || !sv4 || catOfSaved(sv4).p.groups) return;
        // 自己填模型的服務：順便用兩張純色圖實測看不看得懂圖片（結果直接存回這個服務）
        box.insertAdjacentHTML('beforeend', '<div class="result wait vis-r">實測看不看得懂圖片…</div>');
        return api('/api/providers/test-vision', { body: { id: id } }).then(function (v) {
          var el = box.querySelector('.vis-r'); if (!el) return;
          if (v && v.ok && typeof v.vision === 'boolean') { el.className = 'result ' + (v.vision ? 'ok' : 'bad') + ' vis-r'; el.textContent = v.vision ? '看得懂圖片：兩種顏色都答對' : '看不到圖片：認不出顏色，' + blindTail(); visMark(id); bump(); load(); }
          else { el.className = 'result bad vis-r'; el.textContent = '這次沒辦法實測看圖' + (v && v.error ? '：' + String(v.error).slice(0, 60) : ''); }
        });
      }).catch(function (er) { box.innerHTML = resultHtml({ ok: false, error: { message: er.message } }); });
    }
    else if (a === 'mig') {
      var sv3 = savedById(id), to = b.getAttribute('data-model');
      if (!sv3) return;
      b.disabled = true;
      api('/api/providers', { body: { id: sv3.id, kind: sv3.kind, preset: sv3.preset, name: sv3.name, baseUrl: sv3.baseUrl, model: to } }).then(function () { toast('已換成 ' + to); bump(); return load(); }).catch(function (er) { b.disabled = false; toast(er.message); });
    }
    else if (a === 'eye') { var inp = $('#' + b.getAttribute('data-for')); if (inp) { inp.type = inp.type === 'password' ? 'text' : 'password'; b.setAttribute('aria-label', inp.type === 'password' ? '顯示金鑰' : '隱藏金鑰'); } }
    else if (a === 'ed-back') { readInputs(); if (ed && ed.step === 2 && !ed.editId) { ed.step = 1; renderEditor(); } else closeEditor(); }
    else if (a === 'choose') choose(provOf(b.getAttribute('data-p')));
    else if (a === 'ep') { readInputs(); pickEp(b.getAttribute('data-ep')); }
    else if (a === 'model') { readInputs(); ed.epid = ''; pickModel(+b.getAttribute('data-g'), +b.getAttribute('data-m')); }
    else if (a === 'icon-pick') { readInputs(); pickIcon(b.getAttribute('data-p')); }
    else if (a === 'icon-reset') { readInputs(); var o2 = icons(); delete o2[b.getAttribute('data-p')]; try { localStorage.setItem(ICON_KEY, JSON.stringify(o2)); } catch (er) {} renderEditor(); renderMain(); }
    else if (a === 'think') { readInputs(); var tv = b.getAttribute('data-v'); ed.think = tv === 'true' ? true : tv === 'false' ? false : tv === 'auto' ? 'auto' : 'none'; renderEditor(); }
    else if (a === 'effort') { readInputs(); ed.effort = b.getAttribute('data-v') || ''; paintEffort(); var fb = document.querySelector('#ed-effort [data-v="' + ed.effort + '"]'); if (fb) fb.focus({ preventScroll: true }); }
    else if (a === 'live') { readInputs(); ed.model = b.getAttribute('data-v'); ed.test = null; renderEditor(true); }
    else if (a === 'ed-test') runTest();
    else if (a === 'ed-save') save();
    else if (a === 'im-style-clr') { var ist = $('#im-style'); if (ist) { ist.value = ''; ist.focus(); } }
    else if (a === 'cl-save' || a === 'cl-off' || a === 'cl-on') {
      var kv = a === 'cl-save' ? $('#cl-key').value.trim() : '', cres = $('#cl-res');
      if (a === 'cl-save' && !kv) { $('#cl-key').focus(); return; }
      if (a === 'cl-save') cres.innerHTML = resultHtml('wait');
      api('/api/settings/clip', { method: 'PUT', body: a === 'cl-on' ? { on: b.checked } : { key: kv } }).then(function (d) {
        data.clip = d;
        if (a !== 'cl-on') { renderMain(); toast(a === 'cl-off' ? '已移除' : '連上了'); }
      }).catch(function (er) { if (a === 'cl-on') b.checked = !b.checked; cres.innerHTML = '<div class="result bad">' + esc(er.message) + '</div>'; });
    }
    else if (a === 'im-save' || a === 'im-test') {
      var bodyI = { baseUrl: $('#im-base').value, apiKey: $('#im-key').value, model: $('#im-model').value, stylePrompt: $('#im-style') ? $('#im-style').value : undefined };
      var res = $('#im-res');
      res.innerHTML = resultHtml('wait');
      api('/api/settings/image', { method: 'PUT', body: bodyI }).then(function (d) {
        data.image = d;
        if (a === 'im-save') { res.innerHTML = '<div class="result ok">已儲存</div>'; return; }
        return api('/api/settings/image/test', { body: {} }).then(function (t) { res.innerHTML = '<div class="result ' + (t && t.ok ? 'ok' : 'bad') + '">' + esc((t && t.message) || '沒有回應') + '</div>'; });
      }).catch(function (er) { res.innerHTML = '<div class="result bad">' + esc(er.message) + '</div>'; });
    }
    else if (a === 'oc-mode') {
      var OCm = window.WarmthOCR, v = b.getAttribute('data-v');
      if (!OCm) return;
      OCm.setConfig({ mode: v });
      Array.prototype.forEach.call(document.querySelectorAll('[data-act=oc-mode]'), function (x) { var on = x.getAttribute('data-v') === v; x.setAttribute('aria-pressed', String(on)); x.setAttribute('aria-checked', String(on)); });
      var nt = $('#oc-mode-note'); if (nt) nt.textContent = ocModeNote(v);
      var wn = $('#oc-when-note'), cw = OCm.config(); if (wn) wn.textContent = ocWhenNote('all', cw);
    }
    else if (a === 'oc-save' || a === 'oc-test') {
      var OCR = window.WarmthOCR, resO = $('#oc-res');
      if (!OCR) { resO.innerHTML = '<div class="result bad">文字辨識還沒載入，重新打開這頁再試</div>'; return; }
      var kv = String(($('#oc-key') || {}).value || '').trim();
      if (kv && !/^AIza[0-9A-Za-z_\-]{20,}$/.test(kv)) { resO.innerHTML = '<div class="result bad">這看起來不像 Google 的 API Key（應該是 AIza 開頭）</div>'; return; }
      var uv = String(($('#oc-url') || {}).value || '').trim().replace(/\/$/, '');
      if (uv && !/^https?:\/\//i.test(uv)) { resO.innerHTML = '<div class="result bad">自建後端網址要以 http(s):// 開頭</div>'; return; }
      var cs = OCR.setConfig({ key: kv, server: uv }), wn2 = $('#oc-when-note'); if (wn2) wn2.textContent = ocWhenNote('all', cs);
      if (a === 'oc-save') { resO.innerHTML = '<div class="result ok">' + (kv ? '已儲存：後端不能用時，這台裝置會用這把金鑰讀字' : '已儲存（沒有這台裝置的金鑰：後端不能用時改用離線辨識）') + '</div>'; return; }
      resO.innerHTML = resultHtml('wait');
      OCR.test().then(function (r) {
        resO.innerHTML = '<div class="result ' + (r.ok ? 'ok' : 'bad') + '">' + (r.ok ? '讀到了（' + esc(OCR.engineName(r.engine, r.via)) + '，' + (r.ms / 1000).toFixed(1) + ' 秒）：「' + esc(String(r.text).replace(/\n/g, ' ').slice(0, 40)) + '」' : '沒有讀到字') + '</div>';
        paintOcrServer();
      }).catch(function (er) { resO.innerHTML = '<div class="result bad">' + esc(er && er.message || '辨識失敗') + '</div>'; paintOcrServer(); });
    }
    else if (a === 'go-voice') {
      // 聲音頁已經開在下面時，外殼只會退回去、不會換畫面：先把那一頁換到「聲音服務」（跟 yw-audio.js 的 goVoiceSettings 同一個做法）
      try { Array.prototype.forEach.call(window.top.document.querySelectorAll('iframe'), function (f) { var w = f.contentWindow; if (w && /\/Voice\.html$/.test(w.location.pathname) && w.location.hash !== '#services') w.location.replace(w.location.pathname + w.location.search + '#services'); });   /* replace：不多一筆瀏覽紀錄（外殼退回時會把它退掉） */ } catch (er) { /* 略過 */ }
      W.go('Voice.html#services', b);
    }
  });
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'ed-vis' && ed) { ed.vis = { on: !!e.target.checked, by: 'user' }; paintVis(); }
  });
  // 打模型名稱時，「看得懂圖片」跟著猜（還沒實測、也沒自己切過才會跟）
  document.addEventListener('input', function (e) {
    if (ed && e.target && /^ed-(model|base|epid)$/.test(e.target.id)) { readInputs(); paintEffort(); loadEffort(); }
    if (e.target && e.target.id === 'ed-model' && ed && ed.vis && ed.vis.by === 'guess') { ed.vis.on = VISION_RE.test(e.target.value || ''); paintVis(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!$('#sheet').hidden) closeSheet(); else if (!$('#editor').hidden) closeEditor();
  });
  $('#sheet').addEventListener('click', function (e) { if (e.target === this) closeSheet(); });

  if (!W || !W.live) { renderMain(); return; }
  // 後端開了哪些智能核心讀到之後重畫一次（還沒開的核心標「尚未開放」）
  try { var YC0 = window.top.YWCores; if (YC0 && YC0.refreshReady) YC0.refreshReady().then(function () { if (data.list.length || data.defaultId) renderMain(); }); } catch (e) { /* 略過 */ }
  load().then(jump, function (er) { $('#main').innerHTML = '<p class="note" style="margin-top:110px;text-align:center">讀不到 AI 設定：' + esc(er && er.message || '') + '</p>'; });
})();
