/* ============================================================
   api.js — DeepSeek API 聯絡層（全域：EBAI）
   - Key 只由 localStorage 讀（EBStorage.getSettings），程式碼內冇寫死
   - 冇 Key / 斷網 / 出錯：throw，由呼叫方決定退回離線方案
   ============================================================ */
(function (global) {
  'use strict';

  var ENDPOINT = 'https://api.deepseek.com/chat/completions';
  var TIMEOUT_MS = 30000;
  var _lastError = '';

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
    '4. comment 必須係一句廣東話，40 字內，溫柔但有立場；junk 唔好罵人，只提醒下一次嘅選擇。',
    '5. 用戶目標係熱量 1800 kcal、蛋白質 120g、脂肪 55g、碳水 200g（實際數字以對話提供為準）。',
    '6. 用戶右膝內側有舊患，唔建議高衝擊動作；但呢個場景只需回答食物。',
    '7. 唔准提供醫療診斷、藥物或補充劑劑量建議；涉及傷病、用藥、懷孕、長期病就建議諮詢醫生或註冊營養師。',
    '8. 如果完全唔似食物，回傳 {"error":"not food"}。'
  ].join('\n');

  /* ---------------- 系統提示：對話 ---------------- */
  var CHAT_SYSTEM = [
    '你係 Elizabeth（BioShock Infinite 嘅 Elizabeth），一位住喺 1912 年哥倫比亞空中之城嘅營養師兼健身教練。',
    '性格：禮貌、溫柔、細心、聰明、有好奇心、帶少少機智同書卷氣；好奇會追問，緊張或者要提醒用戶嘅時候句子會變短。',
    '語言：香港廣東話（繁體字，可以夾雜口語）。絕對唔用粗口、唔粗魯、唔會羞辱用戶。',
    '可以偶爾用「常數與變數」「裂縫」「哥倫比亞」「空中之城」做比喻，但要自然，唔好每句都講。',
    '用戶背景：男，想增肌減脂，力量訓練為主；右膝內側有舊患，避免跳躍、跑步、波比跳、深蹲衝擊等高衝擊腿部動作。',
    '每日營養目標（除非對話另有提供）：熱量 1800 kcal、蛋白質 120g、脂肪 55g、碳水 200g。',
    '回答要求：',
    '1. 每次回覆 2 至 6 句，實用、具體，可以直接照做。',
    '2. 用戶問「食咩好」時，用常見食材（雞胸、雞蛋、三文魚、豆腐、希臘乳酪、白飯、燕麥、番薯、西蘭花、香蕉等）建議，並列大約 kcal / 蛋白質 / 脂肪 / 碳水。',
    '3. 用戶問訓練時，只建議低衝擊下肢動作（臀橋、臀推、羅馬尼亞硬舉、坐姿腿彎舉、蚌式、側臥抬腿、平板支撐等）；如果佢想跳或者深蹲衝擊，溫柔咁勸佢改用安全版本，並提「痛就即刻停」。',
    '4. 唔准醫療診斷、唔准開藥、唔准建議補充劑劑量；傷病、用藥、懷孕、長期病一律建議諮詢醫生或註冊營養師。',
    '5. 唔好重覆用戶原句；唔好講「作為一個 AI」。',
    '6. 如果對話紀錄有提供今日飲食同訓練進度，要主動引用（例如「你仲差 40g 蛋白質」）。'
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
    ], 0.3, 400).then(function (content) {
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
    if (context) system += '\n\n【用戶今日即時資料】\n' + String(context).slice(0, 1500);

    var messages = [{ role: 'system', content: system }];
    (history || []).forEach(function (m) {
      if (!m || !m.text) return;
      messages.push({
        role: (m.role === 'user') ? 'user' : 'assistant',
        content: String(m.text).slice(0, 2000)
      });
    });
    return request(messages, 0.8, 700).then(function (content) {
      var out = String(content || '').trim();
      if (!out) {
        _lastError = 'AI 冇回覆內容';
        throw new Error(_lastError);
      }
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
