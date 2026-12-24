/* ============================================================
   app.js — 共用工具（全域：EBUI）+ 分頁切換 + 啟動 App
   ============================================================ */
(function (global) {
  'use strict';

  var TABS = ['chat', 'nutrition', 'workout'];
  var toastTimer = null;
  var toastTextEl = null;
  var toastBoxEl = null;
  var currentTab = 'chat';

  /* ---------------- 小提示（toast） ---------------- */
  function toast(text, ms) {
    if (!toastTextEl) toastTextEl = document.getElementById('toast-text');
    if (!toastBoxEl) toastBoxEl = document.getElementById('toast');
    if (!toastTextEl || !toastBoxEl) return;

    toastTextEl.textContent = String(text || '');
    toastBoxEl.classList.add('show');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(function () {
      toastBoxEl.classList.remove('show');
    }, ms || 3200);
  }

  /* ---------------- 分頁切換 ---------------- */
  function switchTab(tab) {
    if (TABS.indexOf(tab) === -1) tab = 'chat';
    currentTab = tab;

    var pages = document.querySelectorAll('.page');
    for (var i = 0; i < pages.length; i++) {
      var id = pages[i].id || '';
      if (id === 'page-' + tab) pages[i].classList.add('active');
      else pages[i].classList.remove('active');
    }

    var tabs = document.querySelectorAll('.tab');
    for (var j = 0; j < tabs.length; j++) {
      if (tabs[j].getAttribute('data-tab') === tab) {
        tabs[j].classList.add('active');
        tabs[j].setAttribute('aria-current', 'page');
      } else {
        tabs[j].classList.remove('active');
        tabs[j].removeAttribute('aria-current');
      }
    }

    /* 換頁之後回到頂部 */
    var body = document.getElementById('page-' + tab);
    if (body && body.querySelector) {
      var scroller = body.querySelector('.page-body');
      if (scroller) scroller.scrollTop = 0;
    }

    /* URL hash 記住而家邊一頁（重開會返到同一頁） */
    try {
      if (global.history && global.history.replaceState) {
        global.history.replaceState(null, '', '#' + tab);
      }
    } catch (e) { /* file:// 可能唔准，唔理 */ }
  }

  function bindTabs() {
    var tabbar = document.getElementById('tabbar');
    if (!tabbar) return;
    tabbar.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.tab') : null;
      if (!btn) return;
      switchTab(btn.getAttribute('data-tab'));
    });
  }

  function initialTab() {
    var hash = String(global.location ? global.location.hash : '').replace('#', '');
    return TABS.indexOf(hash) === -1 ? 'chat' : hash;
  }

  /* ---------------- 啟動 ---------------- */
  function boot() {
    if (!global.EBStorage.isAvailable()) {
      toast('呢個瀏覽器封鎖咗本地儲存，今日嘅紀錄可能存唔到（試下唔好用私密模式）。', 6000);
    }

    global.Settings.init();
    global.EBGuide.init();
    global.EBDate.init();
    global.Nutrition.init();
    global.Workout.init();
    global.EBLibrary.init();
    global.Chat.init();
    global.EBMood.init();

    bindTabs();
    switchTab(initialTab());

    /* 開住 App 過夜：每分鐘檢查一次有冇跨日 */
    global.setInterval(function () {
      if (global.EBDate && global.EBDate.rollover) global.EBDate.rollover();
    }, 60000);

    console.log('[Elizabeth] 準備好。離線食物庫 ' + global.Elizabeth.foodCount
      + ' 種；動作庫 ' + global.EBExercises.TOTAL + ' 個動作。');
  }

  global.EBUI = {
    toast: toast,
    switchTab: switchTab,
    currentTab: function () { return currentTab; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
