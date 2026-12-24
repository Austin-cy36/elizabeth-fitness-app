/* ============================================================
   mood.js — 每日一句心情（全域：EBMood）
   - 位置：對話頁（首頁）頂部
   - 收起時只係一條細黃銅標籤（「Elizabeth 備註」＋箭嘴），
     點擊先展開文字，唔會佔用首頁主畫面高度
   - 根據本機時間自動切換 早晨 / 晏晝 / 夜晚 / 深夜 語錄
   - 「換一句」手動輪換；用 elizabeth.mood 記住當日顯示過嘅句子
     （存嘅形狀：{ date:'YYYY-MM-DD', slot:'evening', idx:2 }）
   - 同一日、同一時段重開 App 會顯示返同一句，唔會一開就變
   - 純文字操作：唔會碰飲食、訓練或者 api.js 嘅邏輯
   ============================================================ */
(function (global) {
  'use strict';

  var MOOD_KEY = 'mood';        /* → elizabeth.mood */
  var CHECK_MS = 60000;         /* 每分鐘檢查一次有冇跨日／跨時段 */
  var els = {};
  var state = { date: '', slot: '', idx: 0 };
  var timer = null;

  function $(id) { return document.getElementById(id); }

  function todayKey() {
    return global.EBStorage.todayKey();
  }

  function currentSlot() {
    return global.Elizabeth.moodSlot(new Date());
  }

  /* 讀返存檔；格式唔啱就當冇 */
  function loadSaved() {
    var saved = global.EBStorage.read(MOOD_KEY, null);
    if (!saved || typeof saved !== 'object') return null;
    return saved;
  }

  function save() {
    global.EBStorage.write(MOOD_KEY, {
      date: state.date,
      slot: state.slot,
      idx: state.idx
    });
  }

  /* 畫卡：時段徽章 + 句子 */
  function render() {
    if (els.badge) els.badge.textContent = global.Elizabeth.moodLabel(state.slot);
    if (els.text) els.text.textContent = global.Elizabeth.moodLine(state.slot, state.idx);
  }

  /* 決定而家顯示邊一句：
     - 同一日、同一時段 → 用返存檔嘅 idx（重開唔會變）
     - 新一日／轉時段／第一次 → 隨機揀一句並寫入存檔 */
  function resolve() {
    var date = todayKey();
    var slot = currentSlot();
    var count = global.Elizabeth.moodCount(slot);
    var saved = loadSaved();
    var sameSlot = !!(saved && saved.date === date && saved.slot === slot);
    var savedIdx = sameSlot ? parseInt(saved.idx, 10) : NaN;

    state.date = date;
    state.slot = slot;

    if (isFinite(savedIdx) && savedIdx >= 0 && savedIdx < count) {
      state.idx = savedIdx;
    } else {
      state.idx = global.Elizabeth.moodRandomIndex(slot);
      save();
    }
    render();
  }

  /* 「換一句」：順序輪住去，輪完一圈先會重覆 */
  function next() {
    var count = global.Elizabeth.moodCount(state.slot);
    if (count < 1) return;
    state.idx = (state.idx + 1) % count;
    save();
    render();
  }

  /* 開住 App 過夜／擺低咗幾個鐘：跨日或者過咗時段就自動換新一句 */
  function refresh() {
    if (!els.card) return;
    if (todayKey() !== state.date || currentSlot() !== state.slot) resolve();
  }

  /* 展開／收起：預設一定收起，唔記住展開狀態
     （所以唔使加新 localStorage key，elizabeth.mood 照舊） */
  function setOpen(open) {
    if (!els.toggle || !els.body) return;
    els.toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    els.body.hidden = !open;
  }

  function toggle() {
    if (!els.toggle) return;
    setOpen(els.toggle.getAttribute('aria-expanded') !== 'true');
  }

  function init() {
    els.card = $('mood-card');
    els.text = $('mood-text');
    els.badge = $('mood-badge');
    els.btn = $('mood-btn');
    els.toggle = $('mood-toggle');
    els.body = $('mood-body');
    if (!els.card) return;

    resolve();

    setOpen(false);   /* 一開 App 一定係收起嘅細標籤 */
    if (els.toggle) els.toggle.addEventListener('click', toggle);
    if (els.btn) els.btn.addEventListener('click', next);

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refresh();
    });

    if (!timer) timer = global.setInterval(refresh, CHECK_MS);
  }

  global.EBMood = {
    init: init,
    next: next,
    refresh: refresh,
    toggle: toggle,
    /* 而家顯示緊嘅狀態（除錯／將來擴充用） */
    status: function () {
      return { date: state.date, slot: state.slot, idx: state.idx };
    }
  };
})(window);
