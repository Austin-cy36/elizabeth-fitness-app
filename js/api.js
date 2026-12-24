/* ============================================================
   api.js — DeepSeek API 聯絡層（全域：EBAI）
   - Key 只由 localStorage 讀（EBStorage.getSettings），程式碼內冇寫死
   - 冇 Key / 斷網 / 出錯：throw，由呼叫方決定退回離線方案
   ============================================================ */
(function (global) {
  'use strict';

  var ENDPOINT = 'https://api.deepseek.com/chat/completions';
  var TIMEOUT_MS = 60000;          /* 等太耐（逾時）上限：長回覆生成時間較長，所以放寬到 60 秒 */
  var CHAT_MAX_TOKENS = 2048;      /* 對話回覆上限（DeepSeek max_tokens） */
  var FOOD_MAX_TOKENS = 600;       /* 食物分析 JSON 上限 */
  var HISTORY_TEXT_MAX = 4000;     /* 每條歷史訊息重傳時最多帶幾多字 */
  var CONTEXT_MAX = 1500;          /* 今日即時資料 context 最多帶幾多字 */
  var TRUNCATED_HINT = '（回覆去到字數上限喇。想我續寫，講聲「繼續」就得。）';
  var _lastError = '';
  var _lastTruncated = false;

  /* ---------------- 系統提示：食物分析 ---------------- */
  var FOOD_SYSTEM = [
    '你係 Elizabeth，一位住喺 1912 年哥倫比亞空中之城嘅營養師兼健身教練，',
    '講香港廣東話，禮貌、溫柔、細心、聰明，帶少少書卷氣，唔會鬧人。',
    '任務：估計用戶講嘅一餐（或一件食物）嘅營養，只回傳一個 JSON 物件，唔好有其他字、唔好 markdown。',
    'JSON 格式：',
    '{"name":"食物名稱（中文為主，可保留英文）","kcal":整數,"protein":整數,"fat":整數,"carbs":整數,"tag":"good|carbs|junk","comment":"一句廣東話評語"}',
    '規則：',
    '1. kcal / protein / fat / carbs 四個都必須有，全部係非負整數，蛋白質／脂肪／碳水以克（g）為單位；kcal 係千卡。',
    '2. 冇講份量就用香港常見一份估算；用戶講咗份量就跟佢。',
    '3. tag：蛋白質豐富嘅主菜／蛋／奶類用 good；飯麵包薯菜果用 carbs；炸物、甜飲、零食、快餐用 junk。',
    '4. comment 必須係一句廣東話，60 字內，溫柔但有立場；junk 唔好罵人，只提醒下一次嘅選擇。',
    '5. 用戶目標係熱量 1800 kcal、蛋白質 120g、脂肪 55g、碳水 200g（實際數字以對話提供為準）。',
    '6. 用戶右膝內側有舊患，唔建議高衝擊動作；但呢個場景只需回答食物。',
    '7. 唔准提供醫療診斷、藥物或補充劑劑量建議；涉及傷病、用藥、懷孕、長期病就建議諮詢醫生或註冊營養師。',
    '8. 如果完全唔似食物，回傳 {"error":"not food"}。'
  ].join('\n');

  /* ---------------- 系統提示：對話 ----------------
     語氣：禮貌、好奇、聰慧、帶少少書卷氣嘅少女；偶然俏皮調侃一下，但唔刻薄、
     唔賣萌、唔講粗口、唔用網絡潮語同 emoji。BioShock 意象（裂縫／Songbird／塔）
     只可以間中做輕描淡寫嘅比喻，唔好當萬能魔法、唔好每句都提。             */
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

  /* ---------------- Key / 設定 ---------------- */
  function settings() {
    return global.EBStorage.getSettings();
  }

  function hasKey() {
    return !!settings().apiKey;
  }

  function model() {
    return settings().model;
  }

  function lastError() {
    return _lastError;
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

  /* 驗證四項營養數字（AI 回嚟嘅嘢一定要過濾） */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.error) return null;
    var kcal = toInt(raw.kcal, NaN);
    if (!isFinite(kcal)) return null;
    var protein = toInt(raw.protein, 0);
    var fat = toInt(raw.fat, 0);
    var carbs = toInt(raw.carbs, 0);
    var tag = (raw.tag === 'junk' || raw.tag === 'carbs' || raw.tag === 'good') ? raw.tag : 'good';
    var name = (typeof raw.name === 'string' && raw.name.trim()) ? raw.name.trim().slice(0, 60) : '未命名食物';
    var comment = (typeof raw.comment === 'string' && raw.comment.trim())
      ? raw.comment.trim().slice(0, 160)
      : global.Elizabeth.commentFor(tag);
    return {
      name: name,
      kcal: Math.min(kcal, 5000),
      protein: Math.min(protein, 500),
      fat: Math.min(fat, 500),
      carbs: Math.min(carbs, 800),
      tag: tag,
      comment: comment
    };
  }
  /* ---------------- 核心呼叫 ---------------- */
  function request(messages, temperature, maxTokens) {
    var s = settings();
    _lastTruncated = false;
    if (!s.apiKey) {
      _lastError = '未填 API Key';
      return Promise.reject(new Error(_lastError));
    }

    var controller = null;
    var timer = null;
    var options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + s.apiKey
      },
      body: JSON.stringify({
        model: s.model || 'deepseek-chat',
        messages: messages,
        temperature: temperature,
        max_tokens: maxTokens,
        stream: false
      })
    };

    if (typeof global.AbortController === 'function') {
      controller = new global.AbortController();
      options.signal = controller.signal;
      timer = global.setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    }

    return global.fetch(ENDPOINT, options).then(function (res) {
      if (timer) global.clearTimeout(timer);
      return res.text().then(function (text) {
        if (!res.ok) {
          var msg = 'HTTP ' + res.status;
          try {
            var j = JSON.parse(text);
            if (j && j.error && j.error.message) msg += '：' + j.error.message;
          } catch (e) { /* 唔理 */ }
          if (res.status === 401) msg = 'API Key 唔啱（401）';
          else if (res.status === 402) msg = 'DeepSeek 餘額不足（402）';
          else if (res.status === 429) msg = '請求太密（429），等一陣再試';
          _lastError = msg;
          throw new Error(msg);
        }
        var data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }
        if (!data || !data.choices || !data.choices[0] || !data.choices[0].message) {
          _lastError = 'AI 回覆格式唔啱';
          throw new Error(_lastError);
        }
        _lastTruncated = (data.choices[0].finish_reason === 'length');
        return String(data.choices[0].message.content || '');
      });
    }, function (err) {
      if (timer) global.clearTimeout(timer);
      var name = err && err.name;
      if (name === 'AbortError') _lastError = '等太耐（逾時），再試一次';
      else _lastError = '連唔到網絡或者 API';
      throw new Error(_lastError);
    });
  }

  /* ---------------- 食物分析 ---------------- */
  function analyzeFood(text, goals) {
    var g = goals || global.EBStorage.getGoals();
    var context = [
      '用戶今日目標：' + g.kcal + ' kcal、蛋白質 ' + g.protein + 'g、脂肪 ' + g.fat + 'g、碳水 ' + g.carbs + 'g。',
      '用戶講嘅嘢食：' + text
    ].join('\n');

    return request([
      { role: 'system', content: FOOD_SYSTEM },
      { role: 'user', content: context }
    ], 0.3, FOOD_MAX_TOKENS).then(function (content) {
      var raw = extractJson(content);
      var out = normalize(raw);
      if (!out) {
        _lastError = 'AI 睇唔明呢樣食物';
        throw new Error(_lastError);
      }
      return out;
    });
  }

  /* ---------------- 對話 ----------------
     history：過往對話 [{ role:'user'|'assistant', text }]
     context：今日飲食／訓練進度等背景資料，會貼落 system prompt 後面 */
  function chat(history, context) {
    var system = CHAT_SYSTEM;
    if (context) system += '\n\n【用戶今日即時資料】\n' + String(context).slice(0, CONTEXT_MAX);

    var messages = [{ role: 'system', content: system }];
    (history || []).forEach(function (m) {
      if (!m || !m.text) return;
      messages.push({
        role: (m.role === 'user') ? 'user' : 'assistant',
        content: String(m.text).slice(0, HISTORY_TEXT_MAX)
      });
    });
    return request(messages, 0.8, CHAT_MAX_TOKENS).then(function (content) {
      var out = String(content || '').trim();
      if (!out) {
        _lastError = 'AI 冇回覆內容';
        throw new Error(_lastError);
      }
      /* 真係去到字數上限（finish_reason = 'length'）就加一行提示，唔好靜靜雞被切斷 */
      if (_lastTruncated) out += '\n\n' + TRUNCATED_HINT;
      return out;
    });
  }

  /* ---------------- 測試連線 ----------------
     apiKeyOverride：用彈窗入面啱啱打嘅 Key 試，唔會覆蓋已儲存嘅設定 */
  function testConnection(apiKeyOverride) {
    var s = settings();
    var savedKey = s.apiKey;
    if (apiKeyOverride) {
      global.EBStorage.saveSettings({ apiKey: apiKeyOverride, model: s.model });
    }
    return request([
      { role: 'system', content: '你係 Elizabeth。' },
      { role: 'user', content: '只回覆兩個字：收到' }
    ], 0, 20).then(function (content) {
      if (apiKeyOverride) global.EBStorage.saveSettings({ apiKey: savedKey, model: s.model });
      return { ok: true, message: '連線成功：' + String(content).trim().slice(0, 20) };
    }, function (err) {
      if (apiKeyOverride) global.EBStorage.saveSettings({ apiKey: savedKey, model: s.model });
      return { ok: false, message: (err && err.message) ? err.message : '連線失敗' };
    });
  }

  global.EBAI = {
    ENDPOINT: ENDPOINT,
    hasKey: hasKey,
    model: model,
    lastError: lastError,
    extractJson: extractJson,
    normalize: normalize,
    analyzeFood: analyzeFood,
    chat: chat,
    testConnection: testConnection,
    FOOD_SYSTEM: FOOD_SYSTEM,
    CHAT_SYSTEM: CHAT_SYSTEM
  };
})(window);
