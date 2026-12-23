/* ============================================================
   settings.js — 設定彈窗（全域：Settings）
   DeepSeek API Key、模型、每日四項營養目標
   Key 只存喺本機 localStorage（elizabeth.settings），程式碼內冇寫死。
   ============================================================ */
(function (global) {
  'use strict';

  var els = {};
  var ready = false;
  var testing = false;

  function $(id) { return document.getElementById(id); }

  function setStatus(text, cls) {
    if (!els.status) return;
    if (!text) {
      els.status.hidden = true;
      els.status.textContent = '';
      els.status.className = 'settings-status';
      return;
    }
    els.status.hidden = false;
    els.status.className = 'settings-status' + (cls ? ' ' + cls : '');
    els.status.textContent = text;
  }

  function fill() {
    var s = global.EBStorage.getSettings();
    var g = global.EBStorage.getGoals();
    if (els.key) els.key.value = s.apiKey || '';
    if (els.model) els.model.value = s.model || 'deepseek-chat';
    if (els.goalKcal) els.goalKcal.value = g.kcal;
    if (els.goalProtein) els.goalProtein.value = g.protein;
    if (els.goalFat) els.goalFat.value = g.fat;
    if (els.goalCarbs) els.goalCarbs.value = g.carbs;
  }

  /* 飲食頁改咗目標之後，如果設定彈窗開住就同步 */
  function syncFromStorage() {
    if (!ready) return;
    if (!els.modal || !els.modal.classList.contains('show')) return;
    var g = global.EBStorage.getGoals();
    if (els.goalKcal) els.goalKcal.value = g.kcal;
    if (els.goalProtein) els.goalProtein.value = g.protein;
    if (els.goalFat) els.goalFat.value = g.fat;
    if (els.goalCarbs) els.goalCarbs.value = g.carbs;
  }

  function open() {
    if (!els.modal) return;
    fill();
    setStatus('');
    els.modal.classList.add('show');
    els.modal.removeAttribute('aria-hidden');
    document.body.classList.add('modal-open');
  }

  function close() {
    if (!els.modal) return;
    els.modal.classList.remove('show');
    els.modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  function isOpen() {
    return !!(els.modal && els.modal.classList.contains('show'));
  }

  function readGoals() {
    return {
      kcal: parseInt(els.goalKcal ? els.goalKcal.value : '', 10),
      protein: parseInt(els.goalProtein ? els.goalProtein.value : '', 10),
      fat: parseInt(els.goalFat ? els.goalFat.value : '', 10),
      carbs: parseInt(els.goalCarbs ? els.goalCarbs.value : '', 10)
    };
  }

  function save() {
    var key = els.key ? String(els.key.value || '').trim() : '';
    var model = els.model ? String(els.model.value || '').trim() : '';

    global.EBStorage.saveSettings({ apiKey: key, model: model });
    var saved = global.EBStorage.saveGoals(readGoals());

    if (els.key) els.key.value = saved && global.EBStorage.getSettings().apiKey;
    if (global.Chat && global.Chat.syncAiState) global.Chat.syncAiState();
    if (global.Nutrition && global.Nutrition.refresh) global.Nutrition.refresh();

    setStatus(key ? '已儲存。AI 已開啟。' : '已儲存。而家係離線模式（冇 Key）。', key ? 'ok' : 'warn');
    global.EBUI.toast(global.Elizabeth.goalSaved());
  }

  function test() {
    if (testing) return;
    var key = els.key ? String(els.key.value || '').trim() : '';
    if (!key) {
      setStatus('先貼上 API Key，我至可以試連線。', 'err');
      return;
    }
    testing = true;
    if (els.test) {
      els.test.disabled = true;
      els.test.textContent = '測試中…';
    }
    setStatus('測試緊連線⋯', 'warn');

    global.EBAI.testConnection(key).then(function (res) {
      testing = false;
      if (els.test) {
        els.test.disabled = false;
        els.test.textContent = '測試連線';
      }
      if (res.ok) setStatus(res.message, 'ok');
      else setStatus('連線失敗：' + res.message, 'err');
    });
  }

  function clearKey() {
    if (els.key) els.key.value = '';
    global.EBStorage.saveSettings({ apiKey: '' });
    if (global.Chat && global.Chat.syncAiState) global.Chat.syncAiState();
    setStatus('已清除 API Key。之後會用離線模式。', 'warn');
  }

  function onClick(e) {
    var t = e.target;
    if (!t) return;
    if (t === els.modal) { close(); return; }
    if (t.closest && t.closest('[data-settings-close]')) { close(); return; }
    if (t.closest && t.closest('#settings-save')) { save(); return; }
    if (t.closest && t.closest('#settings-test')) { test(); return; }
    if (t.closest && t.closest('#settings-clear')) { clearKey(); return; }
  }

  function init() {
    els.modal = $('settings-modal');
    els.key = $('api-key-input');
    els.model = $('model-input');
    els.goalKcal = $('goal-kcal-input');
    els.goalProtein = $('goal-protein-input');
    els.goalFat = $('goal-fat-input');
    els.goalCarbs = $('goal-carbs-input');
    els.status = $('settings-status');
    els.test = $('settings-test');

    if (!els.modal) return;
    els.modal.addEventListener('click', onClick);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) close();
    });
    ready = true;
  }

  global.Settings = {
    init: init,
    open: open,
    close: close,
    isOpen: isOpen,
    save: save,
    syncFromStorage: syncFromStorage
  };
})(window);
