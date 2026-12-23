/* ============================================================
   datebar.js — 日期切換條（全域：EBDate）
   飲食頁同訓練頁各有一條，可以睇返過去日子嘅紀錄。
   只能去「今日」或者之前，唔可以睇未來。
   ============================================================ */
(function (global) {
  'use strict';

  var PAGE_LABELS = { nutrition: '飲食', workout: '訓練' };
  var handlers = {};        /* page -> function(dateKey) */
  var dates = {};           /* page -> 'YYYY-MM-DD' */
  var WEEK = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function todayKey() {
    return global.EBStorage.todayKey();
  }

  function parseKey(key) {
    var p = String(key || '').split('-');
    if (p.length !== 3) return new Date();
    var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
    return isNaN(d.getTime()) ? new Date() : d;
  }

  function addDays(key, delta) {
    var d = parseKey(key);
    d.setDate(d.getDate() + delta);
    return global.EBStorage.todayKey(d);
  }

  function monthDay(key) {
    var d = parseKey(key);
    return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
  }

  /* 相對稱呼：今日 / 昨日 / 前日 / 明日 / 12 月 20 日 */
  function relLabel(key) {
    var today = todayKey();
    if (key === today) return '今日';
    if (key === addDays(today, -1)) return '昨日';
    if (key === addDays(today, -2)) return '前日';
    if (key === addDays(today, 1)) return '明日';
    return monthDay(key) + ' · ' + WEEK[parseKey(key).getDay()];
  }

  /* 完整日期：2026 年 12 月 24 日 · 週四 */
  function dateLabel(key) {
    var d = parseKey(key);
    return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate()
      + ' 日 · ' + WEEK[d.getDay()];
  }

  function el(page) {
    return document.querySelector('[data-datebar="' + page + '"]');
  }

  function render(page) {
    var box = el(page);
    if (!box) return;
    var key = dates[page] || todayKey();
    var isToday = (key === todayKey());
    box.className = 'datebar' + (isToday ? '' : ' not-today');
    var rel = box.querySelector('.datebar-rel');
    var full = box.querySelector('.datebar-date');
    var todayBtn = box.querySelector('.datebar-today');
    var nextBtn = box.querySelector('[data-step="1"]');
    if (rel) rel.textContent = relLabel(key);
    if (full) full.textContent = dateLabel(key);
    if (todayBtn) todayBtn.hidden = isToday;
    if (nextBtn) {
      nextBtn.disabled = isToday;
      nextBtn.setAttribute('aria-disabled', isToday ? 'true' : 'false');
    }
  }

  function notify(page, key) {
    var fn = handlers[page];
    if (typeof fn === 'function') {
      try { fn(key); } catch (e) { console.warn('[EBDate] 回呼出錯', e); }
    }
  }

  function setDate(page, key, silent) {
    dates[page] = key;
    render(page);
    if (!silent) notify(page, key);
  }

  /* 註冊某頁嘅更新函數（Nutrition / Workout 喺 init 時呼叫） */
  function register(page, handler) {
    handlers[page] = handler;
    if (!dates[page]) dates[page] = todayKey();
    render(page);
  }

  function current(page) {
    if (!dates[page]) dates[page] = todayKey();
    return dates[page];
  }

  function isToday(page) {
    return current(page) === todayKey();
  }

  function shift(page, delta) {
    var cur = current(page);
    var today = todayKey();
    var next = addDays(cur, delta);
    /* 唔准去未來 */
    if (next > today) next = today;
    if (next === cur) {
      if (delta > 0) global.EBUI.toast('未來嘅日子仲未發生，我唔識計。');
      return;
    }
    var wasToday = (cur === today);
    dates[page] = next;
    render(page);
    notify(page, next);
    if (next === today) {
      global.EBUI.toast(global.Elizabeth.backToToday());
    } else if (wasToday) {
      global.EBUI.toast(global.Elizabeth.pastDay());
    }
  }

  function goToday(page) {
    var today = todayKey();
    if (current(page) === today) return;
    setDate(page, today);
    global.EBUI.toast(global.Elizabeth.backToToday());
  }

  function bindBox(box) {
    var page = box.getAttribute('data-datebar');
    if (!page) return;
    box.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('button') : null;
      if (!btn || !box.contains(btn)) return;
      if (btn.hasAttribute('data-step')) {
        shift(page, parseInt(btn.getAttribute('data-step'), 10) || 0);
      } else if (btn.classList.contains('datebar-today')) {
        goToday(page);
      }
    });
  }

  function init() {
    var boxes = document.querySelectorAll('[data-datebar]');
    for (var i = 0; i < boxes.length; i++) {
      var page = boxes[i].getAttribute('data-datebar');
      if (!dates[page]) dates[page] = todayKey();
      bindBox(boxes[i]);
      render(page);
    }
  }

  /* 跨日：如果 App 開咗過夜，返嚟時今日已經變咗，就把仍然停留喺「舊今日」嘅頁拉返新今日 */
  function rollover() {
    var today = todayKey();
    Object.keys(dates).forEach(function (page) {
      if (dates[page] < today) setDate(page, today);
    });
  }

  global.EBDate = {
    todayKey: todayKey,
    addDays: addDays,
    parseKey: parseKey,
    relLabel: relLabel,
    dateLabel: dateLabel,
    pad: pad,
    init: init,
    register: register,
    current: current,
    isToday: isToday,
    setDate: setDate,
    shift: shift,
    goToday: goToday,
    rollover: rollover,
    PAGE_LABELS: PAGE_LABELS
  };
})(window);
