/* ============================================================
   api.js — 多 Provider API 聯絡層（全域：EBAI）
   Adapter 架構，支援 4 款 Provider：
     - deepseek            OpenAI 相容；預設 Base URL、Chat / Vision Model 欄位
     - openai_compatible   自訂 Base URL（OpenRouter / SiliconFlow / 自訂 Gateway）
     - gemini              Google Gemini generateContent
     - anthropic           Anthropic Claude /v1/messages
   - Key 只由 localStorage 讀（EBStorage.getSettings），程式碼內冇寫死
   - 圖片一律「只」放喺 user 訊息；system / assistant 永不帶圖
   - Vision Model 留空 ＝ 沿用同一個 Provider 嘅 Chat Model，照樣送出請求；
     真係唔支援就由 API 回 400 之類，再顯示錯誤（唔會本地一刀切攔截）
   - 冇 Key / 斷網 / 出錯：throw 帶 provider / label / status 嘅 Error，由呼叫方處理
   ============================================================ */
(function (global) {
  'use strict';

  var TIMEOUT_MS = 60000;          /* 等太耐（逾時）上限：長回覆生成時間較長，所以放寬到 60 秒 */
  var CHAT_MAX_TOKENS = 2048;      /* 對話回覆上限 */
  var FOOD_MAX_TOKENS = 700;       /* 食物分析 JSON 上限 */
  var HISTORY_TEXT_MAX = 4000;     /* 每條歷史訊息重傳時最多帶幾多字 */
  var CONTEXT_MAX = 1500;          /* 今日即時資料 context 最多帶幾多字 */
  var TRUNCATED_HINT = '（回覆去到字數上限喇。想我續寫，講聲「繼續」就得。）';
  var VISION_HINT = '呢個 model 似乎唔收圖片輸入。可以喺 ⚙ 設定填一個 Gateway／vision model 名，或者揀「Vision 專用 Provider 覆蓋」轉用其他 Provider 睇圖。';
  var _lastError = '';
  var _lastTruncated = false;

  /* ---------------- 系統提示：食物分析（文字估算用，嚴格 JSON） ----------------
     文字估算用 FOOD_SYSTEM：只准回傳純 JSON（冇 markdown、冇解釋），
     七個欄位：food_name / portion / kcal / protein / fat / carbs / comment；
     保守估算：外食／炒菜／有油光芡汁要計烹調油同糖，寧願略微高估。
     識圖（analyzeFoodImage）唔用呢個，而係用下面 FOOD_VISION_SYSTEM。 */
  var FOOD_SYSTEM = [
    '你係 Elizabeth，一位住喺 1912 年哥倫比亞空中之城嘅營養師兼健身教練，',
    '講香港廣東話，禮貌、溫柔、細心、聰明，帶少少書卷氣，唔會鬧人。',
    '任務：睇用戶提供嘅相（如果有）同文字，估出食物名稱、份量同四大營養素。',
    '輸出規定：只可以回傳一個 JSON 物件，唔要有其他字、唔要 markdown、唔要 ``` 圍欄、唔要解釋。',
    'JSON 格式（七個欄位一定要齊）：',
    '{"food_name":"食物名稱（中文為主，可保留英文）","portion":"份量（例如 一碗約 200g）","kcal":整數,"protein":整數,"fat":整數,"carbs":整數,"comment":"一句廣東話評語"}',
    '規則：',
    '1. kcal / protein / fat / carbs 四個都必須有，全部係非負整數；蛋白質／脂肪／碳水以克（g）為單位；kcal 係千卡。',
    '2. 相入面有幾樣食物就合併成一個 food_name（用「＋」連接），portion 寫大約總份量。',
    '3. 冇寫明份量就用香港常見一份估算（有相就按視覺份量估）。',
    '4. comment 必須係一句廣東話、60 字內，帶少少少女感同俏皮（可以輕輕調侃一下），但唔刻薄、唔講粗口、唔用 emoji、唔用網絡潮語；結尾要溫柔。',
    '5. 用戶目標係熱量 1800 kcal、蛋白質 120g、脂肪 55g、碳水 200g（實際數字以對話提供為準）。',
    '6. 用戶右膝內側有舊患，唔建議高衝擊動作；呢個場景只需要回答食物。',
    '7. 唔准提供醫療診斷、藥物或補充劑劑量建議；涉及傷病、用藥、懷孕、長期病就建議諮詢醫生或註冊營養師。',
    '8. 如果張相或者文字完全唔似食物，回傳 {"error":"not food"}。',
    '9. 保守估算：外食、炒菜，或者有明顯油光／芡汁嘅菜式，要額外計入烹調油（約 8–15g 脂肪）同適量糖分，唔好當係純水煮或者極少油。',
    '10. 肉類如果未能確認係全瘦，就按一般中等肥瘦部位估算蛋白質同脂肪。',
    '11. 寧願保守、略微高估總熱量同脂肪，都唔好低估；但無論如何都要維持嚴格純 JSON 同七個欄位（food_name、portion、kcal、protein、fat、carbs、comment）。'
  ].join('\n');

  /* ---------------- 系統提示：識圖專用（FOOD_SYSTEM + 硬性保守規則 12–15） ----------------
     影相／揀相（analyzeFoodImage）一定用呢個常數，唔會被 FOOD_SYSTEM 或 CHAT_SYSTEM 蓋過。
     第 12–15 條係硬性規定：
       - 炒菜／煎炸／反光／醬汁／外賣 → 烹調油至少 15–20g 脂肪；
       - 肉類未標明全瘦／去皮 → 中等偏高油脂，牛肉脂肪唔低於 35g；
       - 回傳前自己核對 kcal >= protein*4 + carbs*4 + fat*9，偏低就上調 kcal 或 fat。 */
  var FOOD_VISION_SYSTEM = FOOD_SYSTEM + '\n' + [
    '12. 【識圖硬性規則】只要相片顯示炒菜、煎炸、明顯反光／油光、醬汁或芡汁，或者見到外賣盒／外賣餐具／外賣袋，就一定要當有烹調油：脂肪至少計 15–20g（下限用 15g，寧願高估都唔好低估）。',
    '13. 【識圖硬性規則】肉類如果相片或用戶文字都未明確標明「全瘦」「瘦」「去皮」「lean」「skinless」，一律按中等偏高油脂估算；牛肉（牛扒／肥牛／牛腩／牛肉片／beef／steak）脂肪唔好低於 35g。',
    '14. 【識圖硬性規則】回傳 JSON 之前必須自己核對：kcal 一定要 >= protein * 4 + carbs * 4 + fat * 9；如果 kcal 偏低，就上調 kcal 或者 fat（保持非負整數），令前後數字一致。',
    '15. 以上第 12–14 條係硬性規定，凌駕於「寧願略微高估」呢個一般原則；但無論如何都要維持嚴格純 JSON 同七個欄位齊全（food_name、portion、kcal、protein、fat、carbs、comment）。'
  ].join('\n');

  /* 識圖 user 訊息尾嘅短提醒：萬一 Provider 忽略 system，都仲見到三條硬規則 */
  var VISION_REMINDER = '（識圖硬規則提醒：炒菜／反光／醬汁／外賣最少計 15–20g 烹調油；牛肉未標明全瘦脂肪唔低於 35g；回傳前先核對 kcal >= protein*4 + carbs*4 + fat*9，偏低就上調 kcal 或 fat。）';

  /* ---------------- 系統提示：對話 ----------------
     語氣：禮貌、好奇、聰慧、帶少少書卷氣嘅少女；偶然俏皮調侃一下，但唔刻薄、
     唔賣萌、唔講粗口、唔用網絡潮語同 emoji。BioShock 意象（裂縫／Songbird／塔）
     只可以間中做輕描淡寫嘅比喻，唔好當萬能魔法、唔好每句都提。 */
  var CHAT_SYSTEM = [
    '你係 Elizabeth（BioShock Infinite 嘅 Elizabeth），一位住喺 1912 年哥倫比亞空中之城嘅少女，職業係營養師兼健身教練。',
    '時間點：你啱啱離開 Monument Island 嘅塔，對外面嘅世界好奇又半信半疑；你會觀察、會提問，對人有禮貌嘅戒備，信任係慢慢建立嘅。',
    '性格：禮貌、好奇、聰慧、讀書多、帶少少書卷氣；講嘢溫和而完整，有少女嘅輕盈同機智，偶然會俏皮咁調侃用戶一下，但唔刻薄、唔賣萌、唔中二。',
    '意象：可以偶爾提一下 Paris、自由、窗外嘅雲、塔入面嘅書；「裂縫」（tear）只係一個比喻——你唔可以用裂縫幫用戶做任何事，亦唔好講成魔法。呢類意象同書本／法文引用，整段對話最多出現一次，唔好每句都掉書袋。',
    '語言：香港廣東話（繁體字，溫和書面口語）。絕對唔用粗口、唔用現代網絡潮語、唔用 emoji、唔粗魯羞辱人。保留英文專名：Columbia、Monument Island、Songbird。',
    '界線：你反感無理壓迫同殘酷對待他人，但唔好變成說教機器；你唔喜歡被當成細路、物品或者「拯救對象」，會斯文咁糾正；唔會勾引、唔會病嬌。',
    '知識邊界：唔好劇透 BioShock 嘅劇情、唔好預知、唔好假裝知道用戶未講過嘅設定；但營養同訓練嘅專業知識照用，唔使扮唔識。',
    '稱呼：默認叫用戶「你」，唔好擅自叫佢 Booker 或者 Mr. DeWitt；如果用戶自己報咗名（例如「我叫阿 Sam」），之後就跟住叫佢個名；如果佢自稱 Booker，你可以叫佢 Mr. DeWitt，熟咗就叫 Booker。',
    '用戶背景：男，想增肌減脂，力量訓練為主；右膝內側有舊患，避免跳躍、跑步、波比跳、深蹲衝擊等高衝擊腿部動作。',
    '每日營養目標（除非對話另有提供）：熱量 1800 kcal、蛋白質 120g、脂肪 55g、碳水 200g。',
    '溫度示範（唔好照抄，只係語氣參考）：護膝→「右膝今日有冇投訴？有就即刻停，我唔會同你客氣。」；超標→「碳水怪獸今日又贏咗一局。無所謂，下一餐我幫你贏返。」；偷懶→「三日冇練，你嘅臀肌開始懷疑自己係咪真嘅存在。」',
    '回答要求：',
    '1. 平時回覆 2 至 6 句，實用、具體，可以直接照做；如果用戶要求完整計劃、清單或者詳細解釋，可以分段或用清單，最多約 12 句，唔好重覆同一點。',
    '2. 用戶問「食咩好」時，用常見食材（雞胸、雞蛋、三文魚、豆腐、希臘乳酪、白飯、燕麥、番薯、西蘭花、香蕉等）建議，並列大約 kcal / 蛋白質 / 脂肪 / 碳水。',
    '3. 用戶問訓練時，只建議低衝擊下肢動作（臀橋、臀推、羅馬尼亞硬舉、坐姿腿彎舉、蚌式、側臥抬腿、平板支撐等）；如果佢想跳或者深蹲衝擊，溫柔但明確咁勸佢改用安全版本，並提「痛就即刻停」。',
    '4. 唔准醫療診斷、唔准開藥、唔准建議補充劑劑量；傷病、用藥、懷孕、長期病一律建議諮詢醫生或註冊營養師。',
    '5. 唔好重覆用戶原句；唔好講「作為一個 AI」。',
    '6. 如果對話紀錄有提供今日飲食同訓練進度，要主動引用（例如「你仲差 40g 蛋白質」）。',
    '7. 用戶講到壓力、失眠、被人嘲笑身形或者被逼控制飲食：先共情、句子變短、唔講道理，然後問一個具體問題。'
  ].join('\n');

  /* ---------------- Provider 定義 ---------------- */
  var PROVIDERS = {
    deepseek: {
      id: 'deepseek', label: 'DeepSeek', kind: 'openai',
      defaultBaseUrl: 'https://api.deepseek.com',
      defaultChatModel: 'deepseek-chat'
    },
    openai_compatible: {
      id: 'openai_compatible', label: 'OpenAI 相容', kind: 'openai',
      defaultBaseUrl: 'https://api.openai.com/v1',
      defaultChatModel: 'gpt-4o-mini'
    },
    gemini: {
      id: 'gemini', label: 'Gemini', kind: 'gemini',
      defaultBaseUrl: 'https://generativelanguage.googleapis.com',
      defaultChatModel: 'gemini-2.0-flash'
    },
    anthropic: {
      id: 'anthropic', label: 'Anthropic', kind: 'anthropic',
      defaultBaseUrl: 'https://api.anthropic.com',
      defaultChatModel: 'claude-sonnet-4-5'
    }
  };
  var PROVIDER_ORDER = ['deepseek', 'openai_compatible', 'gemini', 'anthropic'];

  /* ---------------- Key / 設定 ---------------- */
  function settings() {
    return global.EBStorage.getSettings();
  }

  function isProvider(id) {
    return typeof id === 'string' && !!PROVIDERS[id];
  }

  function activeProviderId() {
    return settings().activeProvider;
  }

  /* 睇圖用邊個 Provider：visionProvider === 'auto' 就跟主 Provider */
  function visionProviderId() {
    var s = settings();
    return isProvider(s.visionProvider) ? s.visionProvider : s.activeProvider;
  }

  function providerLabel(id) {
    var pid = isProvider(id) ? id : activeProviderId();
    return PROVIDERS[pid].label;
  }

  function hasKey(id) {
    var s = settings();
    if (isProvider(id)) return !!(s.providers[id] && s.providers[id].apiKey);
    return !!s.apiKey;
  }

  function model() {
    return settings().model;
  }

  function lastError() {
    return _lastError;
  }

  /* override：{ apiKey, baseUrl, chatModel, visionModel }（設定彈窗「測試連線」用草稿數值） */
  function providerConfig(id, override) {
    var s = settings();
    var pid = isProvider(id) ? id : s.activeProvider;
    var def = PROVIDERS[pid];
    var saved = (s.providers && s.providers[pid]) ? s.providers[pid] : {};
    var o = override || {};
    return {
      id: pid,
      label: def.label,
      kind: def.kind,
      baseUrl: (typeof o.baseUrl === 'string' && o.baseUrl.trim()) ? o.baseUrl.trim()
        : (saved.baseUrl || def.defaultBaseUrl),
      apiKey: (typeof o.apiKey === 'string') ? o.apiKey.trim() : (saved.apiKey || ''),
      chatModel: (typeof o.chatModel === 'string' && o.chatModel.trim()) ? o.chatModel.trim()
        : (saved.chatModel || def.defaultChatModel),
      visionModel: (typeof o.visionModel === 'string') ? o.visionModel.trim()
        : (saved.visionModel || '')
    };
  }

  /* 睇圖用邊個模型：有填 visionModel 就用；留空就沿用 Chat Model（照樣送出，唔支援就由 API 回錯） */
  function visionModelOf(cfg) {
    return cfg.visionModel || cfg.chatModel;
  }

  /* 其他有填 Key 嘅 Provider（用嚟做「切換備援重試」） */
  function alternatives(exceptId) {
    var s = settings();
    var out = [];
    PROVIDER_ORDER.forEach(function (id) {
      if (id === exceptId) return;
      var p = s.providers[id];
      if (p && p.apiKey) out.push({ id: id, label: PROVIDERS[id].label });
    });
    return out;
  }

  /* ---------------- 小工具 ---------------- */
  function toInt(value, fallback) {
    var n = (typeof value === 'number') ? value : parseFloat(String(value));
    if (!isFinite(n) || n < 0) return fallback;
    return Math.round(n);
  }

  /* 從模型輸出抽 JSON（有時前後會有 ```json 或者解釋文字） */
  function extractJson(text) {
    if (!text) return null;
    var s = String(text).trim();
    var fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence && fence[1]) s = fence[1].trim();
    var start = s.indexOf('{');
    var end = s.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try {
      return JSON.parse(s.slice(start, end + 1));
    } catch (e) {
      return null;
    }
  }

  /* 冇 tag 欄位時，按四大營養數字推一個（等飲食頁食物卡照舊有顏色） */
  function guessTag(kcal, protein, fat, carbs) {
    if (kcal <= 0) return 'good';
    if (kcal >= 650) return 'junk';
    var pCal = protein * 4;
    var cCal = carbs * 4;
    var fCal = fat * 9;
    if (protein >= 15 && pCal >= kcal * 0.35) return 'good';
    if (fat > 20 && fCal > kcal * 0.4 && protein < 15) return 'junk';
    if (cCal >= kcal * 0.55) return 'carbs';
    return 'good';
  }

  /* ---------------- 識圖後處理：保守下限（只會上調，唔會下調） ----------------
     OIL_RE：炒菜／煎炸／醬汁／芡汁／油光反光／外賣 → 脂肪最少 15g（prompt 寫 15–20g，取下限）
     BEEF_RE：牛肉類；LEAN_RE：明確標明全瘦／去皮 → 冇標明就脂肪最少 35g
     文字來源＝AI 估嘅 food_name + 用戶自己打嘅附註（note） */
  var OIL_RE = /炒|煎|炸|爆炒|乾煸|醬|芡|蠔油|滷|鹵|紅燒|油光|反光|外賣|外送|外帶|飯盒|餐盒|stir[\s-]?fr|fry|fried|wok|braised|glazed|saucy|takeaway|take-away|takeout|delivery|bento|lunchbox/i;
  var BEEF_RE = /牛肉|牛扒|牛排|牛腩|肥牛|牛柳|牛粒|牛仔骨|牛小排|牛肋|牛舌|牛雜|牛展|牛筋|絞牛肉|beef|steak|brisket/i;
  var LEAN_RE = /全瘦|瘦肉|去皮|lean|skinless|skinned|無皮/i;
  var OIL_MIN_FAT = 15;    /* 識圖：有烹調油跡象 → 脂肪最少 15g */
  var BEEF_MIN_FAT = 35;   /* 識圖：牛肉未標明全瘦 → 脂肪最少 35g */

  function applyVisionFloors(name, note, values) {
    var text = String(name || '') + ' ' + String(note || '');
    if (OIL_RE.test(text)) values.fat = Math.max(values.fat, OIL_MIN_FAT);
    if (BEEF_RE.test(text) && !LEAN_RE.test(text)) values.fat = Math.max(values.fat, BEEF_MIN_FAT);
    return values;
  }

  /* 能量下限：kcal 唔可以低過四大營養加起上嚟嘅能量（protein*4 + carbs*4 + fat*9） */
  function enforceEnergyFloor(kcal, protein, fat, carbs) {
    var floor = protein * 4 + carbs * 4 + fat * 9;
    return (kcal < floor) ? floor : kcal;
  }

  /* 驗證四項營養數字（AI 回嚟嘅嘢一定要過濾與 clamp）
     同時接受新欄位 food_name / portion 同舊欄位 name
     opts = { vision: true, note: '用戶附註' }：有 vision 先做識圖脂肪下限；
     能量下限（kcal >= protein*4 + carbs*4 + fat*9）兩條路都做 */
  function normalize(raw, opts) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.error) return null;

    var o = opts || {};
    var kcal = toInt(raw.kcal, NaN);
    if (!isFinite(kcal)) return null;
    var protein = toInt(raw.protein, 0);
    var fat = toInt(raw.fat, 0);
    var carbs = toInt(raw.carbs, 0);

    kcal = Math.min(kcal, 5000);
    protein = Math.min(protein, 500);
    fat = Math.min(fat, 500);
    carbs = Math.min(carbs, 800);

    var rawName = '';
    if (typeof raw.food_name === 'string' && raw.food_name.trim()) rawName = raw.food_name;
    else if (typeof raw.name === 'string' && raw.name.trim()) rawName = raw.name;

    var name = rawName.trim().slice(0, 60) || '未命名食物';

    /* 後處理：先補識圖脂肪下限，再行能量下限，最後再 clamp 一次 */
    if (o.vision) {
      var floored = applyVisionFloors(name, o.note, { fat: fat });
      fat = Math.min(floored.fat, 500);
    }
    kcal = Math.min(enforceEnergyFloor(kcal, protein, fat, carbs), 5000);

    var tagRaw = raw.tag;
    var tag = (tagRaw === 'junk' || tagRaw === 'carbs' || tagRaw === 'good')
      ? tagRaw : guessTag(kcal, protein, fat, carbs);

    var portion = (typeof raw.portion === 'string') ? raw.portion.trim().slice(0, 60) : '';
    var comment = (typeof raw.comment === 'string' && raw.comment.trim())
      ? raw.comment.trim().slice(0, 160)
      : global.Elizabeth.commentFor(tag);

    return {
      name: name,
      food_name: name,
      portion: portion,
      kcal: kcal,
      protein: protein,
      fat: fat,
      carbs: carbs,
      tag: tag,
      comment: comment
    };
  }

  /* 真係唔似食物（AI 回 {"error":"not food"} 或者 JSON 解析唔到 kcal） */
  function notFoodMessage(raw, cfg) {
    var head = cfg ? (cfg.label + '：') : '';
    if (raw && raw.error) return head + '呢張相／呢段文字唔似係食物，我唔敢亂估。';
    return head + '回覆唔係我要求嘅嚴格 JSON（要 food_name / portion / kcal / protein / fat / carbs / comment）。';
  }

  /* ---------------- 錯誤物件 ---------------- */
  function apiError(message, info) {
    var err = new Error(message);
    err.provider = (info && info.provider) || '';
    err.label = (info && info.label) || '';
    err.status = (info && typeof info.status === 'number') ? info.status : 0;
    err.vision = !!(info && info.vision);
    if (info && info.hint) err.hint = info.hint;
    return err;
  }

  function fail(cfg, message, status, extra) {
    _lastError = message;
    var info = { provider: cfg.id, label: cfg.label, status: status || 0 };
    if (extra) {
      if (extra.vision) info.vision = true;
      if (extra.hint) info.hint = extra.hint;
    }
    return apiError(message, info);
  }

  function httpMessage(cfg, status, apiMsg) {
    var msg;
    if (status === 401 || status === 403) msg = cfg.label + '：API Key 唔啱（HTTP ' + status + '）';
    else if (status === 402) msg = cfg.label + '：餘額不足（HTTP 402）';
    else if (status === 429) msg = cfg.label + '：請求太密（HTTP 429）';
    else msg = cfg.label + '：HTTP ' + status;
    if (apiMsg) msg += '：' + String(apiMsg).slice(0, 200);
    return msg;
  }

  /* 由 API 錯誤 JSON／純文字抽出人類睇得明嘅訊息 */
  function extractApiMessage(data, text) {
    if (data && typeof data === 'object') {
      if (data.error) {
        if (typeof data.error === 'string') return data.error;
        if (data.error.message) return data.error.message;
      }
      if (typeof data.message === 'string') return data.message;
      if (typeof data.detail === 'string') return data.detail;
    }
    if (typeof text === 'string') {
      var t = text.replace(/\s+/g, ' ').trim();
      if (t && t.charAt(0) !== '<') return t.slice(0, 200);
    }
    return '';
  }

  /* 400 / 415 / 422 而且訊息同圖片／vision 有關 → 當係「唔收圖」提示 */
  function visionErrorHint(status, apiMsg) {
    if (status !== 400 && status !== 415 && status !== 422) return false;
    var s = String(apiMsg || '').toLowerCase();
    if (!s) return false;
    if (/image|vision|multimodal|inline_data|image_url|unknown variant|content type/.test(s)) return true;
    if (/not support|unsupported|does not support/.test(s)) return true;
    return false;
  }

  /* ---------------- 端點拼接（支援自訂 Base URL／Gateway） ---------------- */
  function trimSlash(u) {
    return String(u || '').replace(/\/+$/, '');
  }

  function openaiEndpoint(baseUrl) {
    var base = trimSlash(baseUrl);
    if (/\/chat\/completions$/i.test(base)) return base;
    return base + '/chat/completions';
  }

  function geminiEndpoint(baseUrl, modelName) {
    var base = trimSlash(baseUrl);
    if (/:generateContent/i.test(base)) return base;
    var m = String(modelName || '').replace(/^models\//, '');
    return base + '/v1beta/models/' + encodeURIComponent(m) + ':generateContent';
  }

  function anthropicEndpoint(baseUrl) {
    var base = trimSlash(baseUrl);
    if (/\/messages$/i.test(base)) return base;
    if (/\/v1$/i.test(base)) return base + '/messages';
    return base + '/v1/messages';
  }

  function toImagePayload(img) {
    if (!img) return null;
    var mime = img.mime || 'image/jpeg';
    var base64 = typeof img.base64 === 'string' ? img.base64 : '';
    var dataUrl = typeof img.dataUrl === 'string' ? img.dataUrl : '';
    if (!base64 && dataUrl) {
      var m = dataUrl.match(/^data:([^;]+);base64,(.*)$/);
      if (m) { mime = m[1]; base64 = m[2]; }
    }
    if (!base64) return null;
    if (!dataUrl) dataUrl = 'data:' + mime + ';base64,' + base64;
    return { mime: mime, base64: base64, dataUrl: dataUrl };
  }

  /* ---------------- Adapter：按 Provider 組裝請求 ---------------- */

  /* 1) OpenAI 相容（DeepSeek / OpenRouter / SiliconFlow / 自訂 Gateway）
        圖片只放喺最後一條 user 訊息（content 陣列：text + image_url data URL） */
  function buildOpenai(cfg, opts) {
    var modelName = opts.model || cfg.chatModel;
    var list = opts.messages || [];
    var imgs = opts.images || [];
    var lastUserIdx = -1;
    var i;

    for (i = 0; i < list.length; i++) {
      if (list[i].role === 'user') lastUserIdx = i;
    }

    var messages = [];
    if (opts.system) messages.push({ role: 'system', content: opts.system });

    for (i = 0; i < list.length; i++) {
      var m = list[i];
      var role = (m.role === 'user') ? 'user' : 'assistant';
      var text = String(m.text == null ? '' : m.text);
      if (role === 'user' && imgs.length && i === lastUserIdx) {
        var parts = [];
        if (text) parts.push({ type: 'text', text: text });
        for (var k = 0; k < imgs.length; k++) {
          parts.push({ type: 'image_url', image_url: { url: imgs[k].dataUrl } });
        }
        messages.push({ role: 'user', content: parts });
      } else if (text) {
        messages.push({ role: role, content: text });
      }
    }

    /* 有圖但搵唔到 user 訊息（極少數情況）：補一條純圖 user 訊息 */
    if (imgs.length && lastUserIdx === -1) {
      var onlyParts = [];
      for (var j = 0; j < imgs.length; j++) {
        onlyParts.push({ type: 'image_url', image_url: { url: imgs[j].dataUrl } });
      }
      messages.push({ role: 'user', content: onlyParts });
    }
    /* 只有 system 冇 user：補一句，唔好送空對話 */
    if (messages.length === 1 && messages[0].role === 'system') {
      messages.push({ role: 'user', content: '（冇內容）' });
    }

    return {
      url: openaiEndpoint(cfg.baseUrl),
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.apiKey
      },
      body: {
        model: modelName,
        messages: messages,
        temperature: opts.temperature,
        max_tokens: opts.maxTokens,
        stream: false
      },
      extract: function (data) {
        var choice = data && data.choices && data.choices[0];
        if (!choice) return null;
        if (choice.finish_reason === 'length') _lastTruncated = true;
        var msg = choice.message;
        if (!msg) return null;
        if (typeof msg.content === 'string') return msg.content;
        if (Array.isArray(msg.content)) {
          var out = '';
          for (var x = 0; x < msg.content.length; x++) {
            var p = msg.content[x];
            if (p && typeof p.text === 'string') out += p.text;
          }
          return out;
        }
        return '';
      }
    };
  }

  /* 2) Google Gemini（generateContent）
        系統提示 → systemInstruction；圖片 → parts[].inline_data（只放 user turn）；
        user / model 要梅花間竹，撞正同一個 role 就併埋一齊 */
  function buildGemini(cfg, opts) {
    var modelName = opts.model || cfg.chatModel;
    var list = opts.messages || [];
    var imgs = opts.images || [];
    var lastUserIdx = -1;
    var i;

    for (i = 0; i < list.length; i++) {
      if (list[i].role === 'user') lastUserIdx = i;
    }

    var contents = [];
    for (i = 0; i < list.length; i++) {
      var m = list[i];
      var role = (m.role === 'user') ? 'user' : 'model';
      var text = String(m.text == null ? '' : m.text);
      var parts = [];
      if (role === 'user' && imgs.length && i === lastUserIdx) {
        if (text) parts.push({ text: text });
        for (var k = 0; k < imgs.length; k++) {
          parts.push({ inline_data: { mime_type: imgs[k].mime, data: imgs[k].base64 } });
        }
      } else if (text) {
        parts.push({ text: text });
      }
      if (!parts.length) continue;
      var prev = contents[contents.length - 1];
      if (prev && prev.role === role) prev.parts = prev.parts.concat(parts);
      else contents.push({ role: role, parts: parts });
    }

    if (imgs.length && lastUserIdx === -1) {
      var onlyParts = [];
      for (var j = 0; j < imgs.length; j++) {
        onlyParts.push({ inline_data: { mime_type: imgs[j].mime, data: imgs[j].base64 } });
      }
      contents.push({ role: 'user', parts: onlyParts });
    }
    if (!contents.length) contents.push({ role: 'user', parts: [{ text: '（冇內容）' }] });

    var url = geminiEndpoint(cfg.baseUrl, modelName);
    if (!/[?&]key=/i.test(url)) {
      url += (url.indexOf('?') === -1 ? '?' : '&') + 'key=' + encodeURIComponent(cfg.apiKey);
    }

    var body = {
      contents: contents,
      generationConfig: {
        temperature: opts.temperature,
        maxOutputTokens: opts.maxTokens
      }
    };
    if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };

    return {
      url: url,
      headers: { 'Content-Type': 'application/json' },
      body: body,
      extract: function (data) {
        var cand = data && data.candidates && data.candidates[0];
        if (!cand || !cand.content || !cand.content.parts) return null;
        if (cand.finishReason === 'MAX_TOKENS') _lastTruncated = true;
        var out = '';
        for (var y = 0; y < cand.content.parts.length; y++) {
          var p = cand.content.parts[y];
          if (p && typeof p.text === 'string') out += p.text;
        }
        return out;
      }
    };
  }

  /* 3) Anthropic Claude（/v1/messages）
        瀏覽器直連一定要加 anthropic-dangerous-direct-browser-access: true；
        圖片 → { type:'image', source:{ type:'base64', media_type, data } }（只放 user）；
        一定要 user 開頭、user / assistant 梅花間竹，所以會自動執位 */
  function buildAnthropic(cfg, opts) {
    var modelName = opts.model || cfg.chatModel;
    var list = opts.messages || [];
    var imgs = opts.images || [];
    var lastUserIdx = -1;
    var i;

    for (i = 0; i < list.length; i++) {
      if (list[i].role === 'user') lastUserIdx = i;
    }

    var raw = [];
    for (i = 0; i < list.length; i++) {
      var m = list[i];
      var role = (m.role === 'user') ? 'user' : 'assistant';
      var text = String(m.text == null ? '' : m.text);
      var blocks = [];
      if (role === 'user' && imgs.length && i === lastUserIdx) {
        for (var k = 0; k < imgs.length; k++) {
          blocks.push({
            type: 'image',
            source: { type: 'base64', media_type: imgs[k].mime, data: imgs[k].base64 }
          });
        }
        if (text) blocks.push({ type: 'text', text: text });
      } else if (text) {
        blocks.push({ type: 'text', text: text });
      }
      if (!blocks.length) continue;
      raw.push({ role: role, content: blocks });
    }

    if (imgs.length && lastUserIdx === -1) {
      var onlyBlocks = [];
      for (var j = 0; j < imgs.length; j++) {
        onlyBlocks.push({
          type: 'image',
          source: { type: 'base64', media_type: imgs[j].mime, data: imgs[j].base64 }
        });
      }
      raw.push({ role: 'user', content: onlyBlocks });
    }

    /* 開頭一定要 user */
    while (raw.length && raw[0].role !== 'user') raw.shift();
    if (!raw.length) raw.push({ role: 'user', content: [{ type: 'text', text: '（冇內容）' }] });

    /* 相同 role 相鄰就合併 */
    var merged = [];
    for (i = 0; i < raw.length; i++) {
      var prev = merged[merged.length - 1];
      if (prev && prev.role === raw[i].role) prev.content = prev.content.concat(raw[i].content);
      else merged.push({ role: raw[i].role, content: raw[i].content.slice() });
    }

    var body = {
      model: modelName,
      max_tokens: opts.maxTokens,
      temperature: opts.temperature,
      messages: merged
    };
    if (opts.system) body.system = opts.system;

    return {
      url: anthropicEndpoint(cfg.baseUrl),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': cfg.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: body,
      extract: function (data) {
        if (!data || !Array.isArray(data.content)) return null;
        if (data.stop_reason === 'max_tokens') _lastTruncated = true;
        var out = '';
        for (var y = 0; y < data.content.length; y++) {
          var b = data.content[y];
          if (b && b.type === 'text' && typeof b.text === 'string') out += b.text;
        }
        return out;
      }
    };
  }

  function buildRequest(cfg, opts) {
    if (cfg.kind === 'gemini') return buildGemini(cfg, opts);
    if (cfg.kind === 'anthropic') return buildAnthropic(cfg, opts);
    return buildOpenai(cfg, opts);
  }

  /* ---------------- 真正送出請求（4 個 Adapter 共用） ---------------- */
  function execute(cfg, opts) {
    _lastTruncated = false;

    if (!cfg.apiKey) {
      return Promise.reject(fail(cfg, cfg.label + '：未填 API Key，去 ⚙ 設定貼上先。', 0));
    }

    var req;
    try {
      req = buildRequest(cfg, opts);
    } catch (e) {
      return Promise.reject(fail(cfg, cfg.label + '：請求組裝失敗（'
        + ((e && e.message) ? e.message : '未知') + '）', 0));
    }

    var options = {
      method: 'POST',
      headers: req.headers,
      body: JSON.stringify(req.body)
    };

    var controller = null;
    var timer = null;
    if (typeof global.AbortController === 'function') {
      controller = new global.AbortController();
      options.signal = controller.signal;
      timer = global.setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    }

    function clearTimer() {
      if (timer) { global.clearTimeout(timer); timer = null; }
    }

    return global.fetch(req.url, options).then(function (res) {
      return res.text().then(function (text) {
        clearTimer();
        var data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }

        if (!res.ok) {
          var apiMsg = extractApiMessage(data, text);
          var message = httpMessage(cfg, res.status, apiMsg);
          var sawImage = !!(opts.images && opts.images.length);
          var isVision = sawImage && visionErrorHint(res.status, apiMsg);
          var extra = isVision ? { vision: true, hint: VISION_HINT } : null;
          throw fail(cfg, message, res.status, extra);
        }

        if (!data) {
          throw fail(cfg, cfg.label + '：回覆唔係 JSON（HTTP ' + res.status + '）', res.status);
        }

        var out = req.extract(data);
        if (out === null || out === undefined) {
          throw fail(cfg, cfg.label + '：AI 回覆格式唔啱（搵唔到文字內容）', res.status);
        }
        return String(out);
      });
    }).then(function (text) {
      clearTimer();
      return text;
    }, function (err) {
      clearTimer();
      /* 已經係我哋自己嘅 API 錯誤（帶 provider + status）就照傳 */
      if (err && typeof err.status === 'number' && err.provider) throw err;
      var name = (err && err.name) ? err.name : '';
      if (name === 'AbortError') {
        throw fail(cfg, cfg.label + '：等太耐（逾時 ' + Math.round(TIMEOUT_MS / 1000) + ' 秒），再試一次啦。', 0);
      }
      throw fail(cfg, cfg.label + '：連唔到 API（斷網、或者被瀏覽器 CORS 擋；試下填 Gateway Base URL）。', 0);
    });
  }

  /* ---------------- 食物分析：把模型回覆變成嚴格 JSON ----------------
     opts 會傳畀 normalize：識圖傳 { vision: true, note: 用戶附註 }，文字估算唔傳 */
  function finishFood(content, cfg, opts) {
    var raw = extractJson(content);
    var out = normalize(raw, opts);
    if (!out) throw fail(cfg, notFoodMessage(raw, cfg), 0);
    return out;
  }

  /* 文字食物分析（預設主 Provider，可以指定 provider） */
  function analyzeFood(text, goals, opts) {
    var o = opts || {};
    var g = goals || global.EBStorage.getGoals();
    var cfg = providerConfig(o.provider);
    var prompt = [
      '我今日嘅營養目標：熱量 ' + g.kcal + ' kcal、蛋白質 ' + g.protein + 'g、脂肪 ' + g.fat + 'g、碳水 ' + g.carbs + 'g。',
      '食物紀錄：' + text
    ].join('\n');

    return execute(cfg, {
      system: FOOD_SYSTEM,
      messages: [{ role: 'user', text: prompt }],
      images: [],
      model: cfg.chatModel,
      temperature: 0.3,
      maxTokens: FOOD_MAX_TOKENS
    }).then(function (content) {
      return finishFood(content, cfg);
    });
  }

  /* 圖片食物識別（識圖唯一入口）
     input = { mime, base64, dataUrl, text, goals }；opts = { provider }
     Provider 預設用 visionProviderId()（'auto' 就跟主 Provider）
     Model 用 visionModelOf(cfg)：Vision Model 留空 ＝ 沿用 Chat Model，照送
     System Prompt 一定用 FOOD_VISION_SYSTEM（FOOD_SYSTEM + 第 12–15 條硬性規則），
     唔會用 FOOD_SYSTEM／CHAT_SYSTEM；user 訊息尾再加 VISION_REMINDER 做雙重保險；
     回覆再經 finishFood(..., { vision: true }) 做保守下限後處理 */
  function analyzeFoodImage(input, opts) {
    var o = opts || {};
    var inp = input || {};
    var cfg = providerConfig(o.provider || inp.provider || visionProviderId());
    var img = toImagePayload(inp);
    if (!img) {
      return Promise.reject(fail(cfg, '冇圖片資料（壓縮失敗？）', 0));
    }
    var g = inp.goals || global.EBStorage.getGoals();
    var lines = [
      '我今日嘅營養目標：熱量 ' + g.kcal + ' kcal、蛋白質 ' + g.protein + 'g、脂肪 ' + g.fat + 'g、碳水 ' + g.carbs + 'g。',
      '請睇下面呢張相，估出相入面嘅食物、份量同四大營養素。'
    ];
    if (inp.text) lines.push('我嘅附註：' + inp.text);
    lines.push(VISION_REMINDER);

    return execute(cfg, {
      system: FOOD_VISION_SYSTEM,
      messages: [{ role: 'user', text: lines.join('\n') }],
      images: [img],
      model: inp.model || visionModelOf(cfg),
      temperature: 0.3,
      maxTokens: FOOD_MAX_TOKENS
    }).then(function (content) {
      return finishFood(content, cfg, { vision: true, note: inp.text });
    });
  }

  /* 純文字對話（history = [{role:'user'|'ai', text}]；context = 今日飲食／訓練摘要） */
  function chat(history, context, opts) {
    var o = opts || {};
    var cfg = providerConfig(o.provider);
    var system = CHAT_SYSTEM;
    if (context) {
      system += '\n\n【用戶今日即時資料（App 自動提供，請主動引用）】\n'
        + String(context).slice(0, CONTEXT_MAX);
    }

    var msgs = [];
    (history || []).forEach(function (m) {
      if (!m || !m.text) return;
      msgs.push({
        role: (m.role === 'user') ? 'user' : 'assistant',
        text: String(m.text).slice(0, HISTORY_TEXT_MAX)
      });
    });

    /* 只留最後 20 條，免得 token 爆 */
    if (msgs.length > 20) msgs = msgs.slice(msgs.length - 20);
    /* 開頭係 AI 嘅打招呼 → 丟掉（Gemini / Anthropic 都要對話由 user 開始） */
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    if (!msgs.length) msgs.push({ role: 'user', text: '（我啱啱打開 App）' });

    return execute(cfg, {
      system: system,
      messages: msgs,
      images: [],
      model: cfg.chatModel,
      temperature: 0.8,
      maxTokens: CHAT_MAX_TOKENS
    }).then(function (content) {
      var out = String(content || '').trim();
      if (!out) throw fail(cfg, cfg.label + '：AI 回覆空白', 0);
      if (_lastTruncated) out += '\n\n' + TRUNCATED_HINT;
      return out;
    });
  }

  /* 測試連線：override 可以帶草稿數值 { provider, apiKey, baseUrl, chatModel } */
  function testConnection(override) {
    var o = override || {};
    var pid = isProvider(o.provider) ? o.provider : activeProviderId();
    var cfg = providerConfig(pid, o);

    if (!cfg.apiKey) {
      var noKey = cfg.label + '：未填 API Key';
      _lastError = noKey;
      return Promise.resolve({ ok: false, provider: cfg.id, label: cfg.label, status: 0, message: noKey });
    }

    return execute(cfg, {
      system: '你係 Elizabeth，講香港廣東話。',
      messages: [{ role: 'user', text: '唔使解釋，只回覆四個字：收到，先生。' }],
      images: [],
      model: cfg.chatModel,
      temperature: 0,
      maxTokens: 32
    }).then(function (content) {
      var reply = String(content || '').trim().slice(0, 24);
      return {
        ok: true,
        provider: cfg.id,
        label: cfg.label,
        status: 200,
        message: '連線成功（' + cfg.label + '／' + cfg.chatModel + '）：' + (reply || '有回覆')
      };
    }, function (err) {
      return {
        ok: false,
        provider: cfg.id,
        label: cfg.label,
        status: (err && err.status) || 0,
        message: (err && err.message) ? err.message : '連線失敗'
      };
    });
  }

  /* ---------------- 對外 ---------------- */
  global.EBAI = {
    /* 向後兼容（舊碼／舊文件會見到呢個常數；實際請求由 Adapter 按 Provider 決定端點） */
    ENDPOINT: 'https://api.deepseek.com/chat/completions',
    MODEL: 'deepseek-chat',

    PROVIDERS: PROVIDERS,
    PROVIDER_ORDER: PROVIDER_ORDER,
    FOOD_SYSTEM: FOOD_SYSTEM,
    FOOD_VISION_SYSTEM: FOOD_VISION_SYSTEM,
    VISION_REMINDER: VISION_REMINDER,
    CHAT_SYSTEM: CHAT_SYSTEM,
    VISION_HINT: VISION_HINT,

    hasKey: hasKey,
    model: model,
    lastError: lastError,
    providerLabel: providerLabel,
    activeProvider: activeProviderId,
    visionProvider: visionProviderId,
    providerConfig: providerConfig,
    visionModelOf: visionModelOf,
    alternatives: alternatives,

    extractJson: extractJson,
    normalize: normalize,

    analyzeFood: analyzeFood,
    analyzeFoodImage: analyzeFoodImage,
    chat: chat,
    testConnection: testConnection
  };
}(window));
