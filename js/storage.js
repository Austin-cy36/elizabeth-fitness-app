/* ============================================================
   storage.js — localStorage 讀寫層（全域：EBStorage）
   所有 key 都會加前綴 "elizabeth."，絕對唔會同其他 App 撞名。
   ============================================================ */
(function (global) {
  'use strict';

  var PREFIX = 'elizabeth.';
  var DEFAULT_GOALS = { kcal: 1800, protein: 120, fat: 55, carbs: 200 };
  var CHAT_MAX = 200;   /* 對話紀錄最多保留幾多條（太舊嘅自動丟） */

  /* 今日日期 key，格式：YYYY-MM-DD（用本機時間，唔用 UTC） */
  function todayKey(date) {
    var d = date || new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function read(key, fallback) {
    try {
      var raw = global.localStorage.getItem(PREFIX + key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      console.warn('[EBStorage] 讀取失敗：' + key, e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      global.localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('[EBStorage] 寫入失敗：' + key, e);
      return false;
    }
  }

  function remove(key) {
    try {
      global.localStorage.removeItem(PREFIX + key);
    } catch (e) {
      console.warn('[EBStorage] 刪除失敗：' + key, e);
    }
  }

  /* 檢查瀏覽器有冇開放 localStorage（部分私密模式會封鎖） */
  function isAvailable() {
    try {
      global.localStorage.setItem(PREFIX + '__test', '1');
      global.localStorage.removeItem(PREFIX + '__test');
      return true;
    } catch (e) {
      return false;
    }
  }

  /* 簡單唯一 ID（唔用 uuid 庫） */
  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function toPositive(value, fallback) {
    var n = typeof value === 'number' ? value : parseFloat(String(value));
    if (!isFinite(n) || n <= 0) return fallback;
    return Math.round(n);
  }

  /* ---------------- 每日四項營養目標 ---------------- */
  function getGoals() {
    var g = read('goals', null);
    if (!g || typeof g !== 'object') g = {};
    return {
      kcal: toPositive(g.kcal, DEFAULT_GOALS.kcal),
      protein: toPositive(g.protein, DEFAULT_GOALS.protein),
      fat: toPositive(g.fat, DEFAULT_GOALS.fat),
      carbs: toPositive(g.carbs, DEFAULT_GOALS.carbs)
    };
  }

  function saveGoals(goals) {
    var cur = getGoals();
    var next = {
      kcal: toPositive(goals && goals.kcal, cur.kcal),
      protein: toPositive(goals && goals.protein, cur.protein),
      fat: toPositive(goals && goals.fat, cur.fat),
      carbs: toPositive(goals && goals.carbs, cur.carbs)
    };
    write('goals', next);
    return next;
  }

  /* ---------------- 設定（多 Provider API Key / 模型） ----------------
     Key 只係存在用戶自己部機嘅 localStorage，程式碼內唔會寫死。
     全部存喺一個鍵 elizabeth.settings：
     {
       activeProvider: 'deepseek',           // 主 Provider（對話 + 文字估算）
       visionProvider: 'auto',               // 'auto' = 跟隨主 Provider；或指定某個 Provider 做識圖
       providers: {
         deepseek:          { baseUrl, apiKey, chatModel, visionModel },
         openai_compatible: { baseUrl, apiKey, chatModel, visionModel },
         gemini:            { baseUrl, apiKey, chatModel, visionModel },
         anthropic:         { baseUrl, apiKey, chatModel, visionModel }
       }
     }
     舊格式 { apiKey, model } 會自動遷移成 deepseek 一組，其他 Provider 留空。 */
  var PROVIDER_IDS = ['deepseek', 'openai_compatible', 'gemini', 'anthropic'];
  var DEFAULT_PROVIDER = 'deepseek';
  var PROVIDER_DEFAULTS = {
    deepseek: { baseUrl: 'https://api.deepseek.com', chatModel: 'deepseek-chat', visionModel: '' },
    openai_compatible: { baseUrl: 'https://api.openai.com/v1', chatModel: 'gpt-4o-mini', visionModel: '' },
    gemini: { baseUrl: 'https://generativelanguage.googleapis.com', chatModel: 'gemini-2.0-flash', visionModel: '' },
    anthropic: { baseUrl: 'https://api.anthropic.com', chatModel: 'claude-sonnet-4-5', visionModel: '' }
  };

  function isProviderId(id) {
    return typeof id === 'string' && PROVIDER_IDS.indexOf(id) !== -1;
  }

  function normalizeProvider(id, raw) {
    var def = PROVIDER_DEFAULTS[id] || { baseUrl: '', chatModel: '', visionModel: '' };
    var p = (raw && typeof raw === 'object') ? raw : {};
    var baseUrl = typeof p.baseUrl === 'string' ? p.baseUrl.trim() : '';
    var chatModel = typeof p.chatModel === 'string' ? p.chatModel.trim() : '';
    return {
      baseUrl: baseUrl || def.baseUrl || '',
      apiKey: typeof p.apiKey === 'string' ? p.apiKey.trim() : '',
      chatModel: chatModel || def.chatModel || '',
      visionModel: typeof p.visionModel === 'string' ? p.visionModel.trim() : ''
    };
  }

  function getSettings() {
    var s = read('settings', null);
    if (!s || typeof s !== 'object') s = {};

    var rawProviders = (s.providers && typeof s.providers === 'object') ? s.providers : null;
    var activeProvider = isProviderId(s.activeProvider) ? s.activeProvider : DEFAULT_PROVIDER;
    var visionProvider = (s.visionProvider === 'auto' || isProviderId(s.visionProvider))
      ? s.visionProvider : 'auto';

    var providers = {};
    PROVIDER_IDS.forEach(function (id) {
      providers[id] = normalizeProvider(id, rawProviders ? rawProviders[id] : null);
    });

    /* 舊格式遷移：以前只有 { apiKey, model } → 當係 DeepSeek 一組 */
    var legacyKey = typeof s.apiKey === 'string' ? s.apiKey.trim() : '';
    var legacyModel = typeof s.model === 'string' ? s.model.trim() : '';
    if (!rawProviders && (legacyKey || legacyModel)) {
      if (legacyKey) providers.deepseek.apiKey = legacyKey;
      if (legacyModel) providers.deepseek.chatModel = legacyModel;
      write('settings', {
        activeProvider: activeProvider,
        visionProvider: visionProvider,
        providers: providers
      });
    }

    var active = providers[activeProvider];
    return {
      activeProvider: activeProvider,
      visionProvider: visionProvider,
      providers: providers,
      /* 向後兼容（舊程式碼用 apiKey / model）＝ 主 Provider 嘅 Key 同 Chat Model */
      apiKey: active.apiKey,
      model: active.chatModel
    };
  }

  function saveProviders(providers, activeProvider, visionProvider) {
    var cur = getSettings();
    var nextProviders = {};
    PROVIDER_IDS.forEach(function (id) {
      var raw = providers ? providers[id] : (cur.providers ? cur.providers[id] : null);
      nextProviders[id] = normalizeProvider(id, raw);
    });
    var active = isProviderId(activeProvider) ? activeProvider : cur.activeProvider;
    var vision = (visionProvider === 'auto' || isProviderId(visionProvider))
      ? visionProvider : cur.visionProvider;
    write('settings', {
      activeProvider: active,
      visionProvider: vision,
      providers: nextProviders
    });
    return getSettings();
  }

  /* 舊介面：saveSettings({ apiKey, model }) 會寫入「主 Provider」 */
  function saveSettings(next) {
    var cur = getSettings();
    var providers = {};
    PROVIDER_IDS.forEach(function (id) {
      providers[id] = normalizeProvider(id, cur.providers[id]);
    });
    var activeId = (next && isProviderId(next.activeProvider)) ? next.activeProvider : cur.activeProvider;
    var target = providers[activeId];
    if (next && typeof next.apiKey === 'string') target.apiKey = next.apiKey.trim();
    if (next && typeof next.model === 'string' && next.model.trim()) target.chatModel = next.model.trim();
    return saveProviders(providers, activeId, cur.visionProvider);
  }

  global.EBStorage = {
    PREFIX: PREFIX,
    todayKey: todayKey,
    read: read,
    write: write,
    remove: remove,
    uid: uid,
    isAvailable: isAvailable,
    getGoals: getGoals,
    saveGoals: saveGoals,
    getSettings: getSettings,
    saveSettings: saveSettings,

    /* 多 Provider 設定 */
    PROVIDER_IDS: PROVIDER_IDS,
    PROVIDER_DEFAULTS: PROVIDER_DEFAULTS,
    saveProviders: saveProviders,
    getProviders: function () { return getSettings().providers; },
    getActiveProvider: function () { return getSettings().activeProvider; },
    getVisionProvider: function () { return getSettings().visionProvider; },

    /* 飲食：每日一個陣列 */
    getDiet: function (dateKey) {
      var list = read('diet.' + (dateKey || todayKey()), null);
      return Array.isArray(list) ? list : null;
    },
    saveDiet: function (items, dateKey) {
      return write('diet.' + (dateKey || todayKey()), items);
    },

    /* 訓練：每日一個物件 */
    getWorkout: function (dateKey) {
      return read('workout.' + (dateKey || todayKey()), null);
    },
    saveWorkout: function (plan, dateKey) {
      return write('workout.' + (dateKey || todayKey()), plan);
    },

    /* 對話：一個陣列（舊至新排列），最多 CHAT_MAX 條 */
    getChat: function () {
      var list = read('chat', null);
      return Array.isArray(list) ? list : [];
    },
    saveChat: function (messages) {
      var list = Array.isArray(messages) ? messages : [];
      if (list.length > CHAT_MAX) list = list.slice(list.length - CHAT_MAX);
      return write('chat', list);
    }
  };
})(window);
