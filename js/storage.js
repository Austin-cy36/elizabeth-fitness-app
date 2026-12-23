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

  /* ---------------- 設定（API Key / 模型） ----------------
     Key 只係存在用戶自己部機嘅 localStorage，程式碼內唔會寫死。 */
  var DEFAULT_MODEL = 'deepseek-chat';

  function getSettings() {
    var s = read('settings', null);
    if (!s || typeof s !== 'object') s = {};
    var apiKey = typeof s.apiKey === 'string' ? s.apiKey.trim() : '';
    var model = typeof s.model === 'string' && s.model.trim() ? s.model.trim() : DEFAULT_MODEL;
    return { apiKey: apiKey, model: model };
  }

  function saveSettings(next) {
    var cur = getSettings();
    var merged = {
      apiKey: next && typeof next.apiKey === 'string' ? next.apiKey.trim() : cur.apiKey,
      model: next && typeof next.model === 'string' && next.model.trim() ? next.model.trim() : cur.model
    };
    write('settings', merged);
    return merged;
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
