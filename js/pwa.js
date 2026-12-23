/* ============================================================
   pwa.js — Service Worker 註冊 + 安裝提示 + 上下線提示
   key：elizabeth.pwa.hinted（記住有冇提示過）
   ============================================================ */
(function (global) {
  'use strict';

  var deferredPrompt = null;
  var HINT_KEY = 'pwa.hinted';

  function isStandalone() {
    if (global.navigator.standalone) return true;
    return !!(global.matchMedia && global.matchMedia('(display-mode: standalone)').matches);
  }

  /* ---------------- 註冊 Service Worker ---------------- */
  function registerSW() {
    if (!('serviceWorker' in global.navigator)) return;
    if (global.location.protocol !== 'https:' && global.location.hostname !== 'localhost'
      && global.location.hostname !== '127.0.0.1') {
      console.log('[Elizabeth] 唔係 https 或者 localhost，Service Worker 唔會註冊（正常）。');
      return;
    }
    global.navigator.serviceWorker.register('sw.js').then(function (reg) {
      console.log('[Elizabeth] Service Worker 已註冊：' + (reg.scope || ''));
    }, function (err) {
      console.warn('[Elizabeth] Service Worker 註冊失敗', err);
    });
  }

  /* ---------------- 安裝提示 ---------------- */
  function setupInstall() {
    global.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      if (global.EBStorage.read(HINT_KEY, false)) return;
      global.EBStorage.write(HINT_KEY, true);
      global.EBUI.toast('可以將我加到主螢幕，之後離線都用得（瀏覽器選單 →「加到主畫面」）。', 5200);
    });

    global.addEventListener('appinstalled', function () {
      deferredPrompt = null;
      global.EBUI.toast(global.Elizabeth.pwaHint(), 4200);
    });
  }

  /* ---------------- 上線／離線提示 ---------------- */
  function setupNetwork() {
    global.addEventListener('offline', function () {
      global.EBUI.toast('而家離線。基本紀錄同動作庫照用得，AI 分析會自動變食物庫估算。', 4200);
    });
    global.addEventListener('online', function () {
      global.EBUI.toast('返到線上喇。', 2200);
    });
  }

  function init() {
    if (isStandalone()) {
      console.log('[Elizabeth] 以 App 模式運行。');
    }
    registerSW();
    setupInstall();
    setupNetwork();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
