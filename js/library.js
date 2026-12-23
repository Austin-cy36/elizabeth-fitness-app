/* ============================================================
   library.js — 動作庫分頁 + 「加入動作」揀選彈窗（全域：EBLibrary）
   - 動作庫：搜尋 + 部位篩選 + 48 個動作卡（教學／加入今日）
   - 揀選彈窗：同一個資料來源，可以連續加多個動作，唔會自動關閉
   ============================================================ */
(function (global) {
  'use strict';

  var els = {};
  var libState = { bodypart: 'all', query: '' };
  var pickState = { bodypart: 'all', query: '' };
  var ready = false;

  function $(id) { return document.getElementById(id); }

  function inWorkout(id) {
    return !!(global.Workout && global.Workout.hasExercise && global.Workout.hasExercise(id));
  }

  /* ---------------- 部位篩選掣 ---------------- */
  function renderChips(container, state, onPick) {
    if (!container) return;
    container.innerHTML = '';
    global.EBExercises.BODYPARTS.forEach(function (bp) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (state.bodypart === bp.key ? ' active' : '');
      btn.setAttribute('data-bp', bp.key);
      btn.textContent = bp.label;
      container.appendChild(btn);
    });
  }

  function syncChips(container, state) {
    if (!container) return;
    var btns = container.querySelectorAll('.chip');
    for (var i = 0; i < btns.length; i++) {
      var key = btns[i].getAttribute('data-bp');
      if (key === state.bodypart) btns[i].classList.add('active');
      else btns[i].classList.remove('active');
    }
  }

  /* ---------------- 動作卡（動作庫分頁） ---------------- */
  function buildLibCard(ex) {
    var added = inWorkout(ex.id);

    var card = document.createElement('div');
    card.className = 'lib-card';
    card.setAttribute('data-id', ex.id);

    var thumb = document.createElement('div');
    thumb.className = 'lib-thumb';
    card.appendChild(thumb);
    global.EBGuide.fillMedia(thumb, ex, true);

    var info = document.createElement('div');
    info.className = 'lib-info';
    card.appendChild(info);

    var nameRow = document.createElement('div');
    nameRow.className = 'lib-name';
    nameRow.textContent = ex.name;

    var bpBadge = document.createElement('span');
    bpBadge.className = 'lib-badge';
    bpBadge.textContent = global.EBExercises.labelOf(ex.bodypart);
    nameRow.appendChild(bpBadge);

    if (ex.kneeSafe) {
      var knee = document.createElement('span');
      knee.className = 'knee-badge';
      knee.textContent = '護膝友好';
      nameRow.appendChild(knee);
    }
    info.appendChild(nameRow);

    var meta1 = document.createElement('div');
    meta1.className = 'lib-meta';
    meta1.textContent = '目標：' + ex.target;
    info.appendChild(meta1);

    var meta2 = document.createElement('div');
    meta2.className = 'lib-meta';
    meta2.textContent = '器材：' + ex.equipment;
    info.appendChild(meta2);

    var actions = document.createElement('div');
    actions.className = 'lib-actions';
    info.appendChild(actions);

    var guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.className = 'mini-btn';
    guideBtn.setAttribute('data-guide', ex.id);
    guideBtn.textContent = '教學';
    actions.appendChild(guideBtn);

    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'mini-btn add-lib-btn' + (added ? ' added' : '');
    addBtn.setAttribute('data-add', ex.id);
    addBtn.textContent = added ? '已加入 ✓' : '＋ 加入今日';
    if (added) addBtn.disabled = true;
    actions.appendChild(addBtn);

    return card;
  }

  function groupTitle(text, count) {
    var div = document.createElement('div');
    div.className = 'lib-group-title';
    div.textContent = text + '（' + count + '）';
    return div;
  }

  function renderLibrary() {
    if (!els.list) return;
    var results = global.EBExercises.filter(libState.bodypart, libState.query);

    if (els.count) {
      if (!results.length) els.count.textContent = '搵唔到相符嘅動作';
      else if (libState.query) els.count.textContent = '搵到 ' + results.length + ' 個動作';
      else els.count.textContent = '共 ' + results.length + ' 個動作';
    }

    els.list.innerHTML = '';

    if (!results.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      var t = document.createElement('div');
      t.className = 'empty-title';
      t.textContent = '搵唔到';
      var sub = document.createElement('div');
      sub.className = 'empty-sub';
      sub.textContent = global.Elizabeth.libraryEmpty();
      empty.appendChild(t);
      empty.appendChild(sub);
      els.list.appendChild(empty);
      return;
    }

    /* 「全部」而且冇搜尋 → 按部位分組顯示，易睇好多 */
    var grouped = (libState.bodypart === 'all' && !libState.query);
    if (grouped) {
      global.EBExercises.BODYPARTS.forEach(function (bp) {
        if (bp.key === 'all') return;
        var items = results.filter(function (ex) { return ex.bodypart === bp.key; });
        if (!items.length) return;
        els.list.appendChild(groupTitle(bp.label, items.length));
        items.forEach(function (ex) { els.list.appendChild(buildLibCard(ex)); });
      });
    } else {
      results.forEach(function (ex) { els.list.appendChild(buildLibCard(ex)); });
    }
  }
  /* ---------------- 揀選彈窗 ---------------- */
  function buildPickRow(ex) {
    var added = inWorkout(ex.id);

    var row = document.createElement('div');
    row.className = 'pick-row';
    row.setAttribute('data-id', ex.id);

    var nameBtn = document.createElement('button');
    nameBtn.type = 'button';
    nameBtn.className = 'pick-name';
    nameBtn.setAttribute('data-guide', ex.id);

    var title = document.createElement('span');
    title.className = 'pick-title';
    title.textContent = ex.name;
    nameBtn.appendChild(title);

    var sub = document.createElement('span');
    sub.className = 'pick-sub';
    sub.textContent = global.EBExercises.labelOf(ex.bodypart) + ' · ' + ex.target
      + (ex.kneeSafe ? ' · 護膝友好' : '');
    nameBtn.appendChild(sub);
    row.appendChild(nameBtn);

    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'pick-add' + (added ? ' added' : '');
    addBtn.setAttribute('data-add', ex.id);
    addBtn.textContent = added ? '已加入 ✓' : '＋ 加入';
    if (added) addBtn.disabled = true;
    row.appendChild(addBtn);

    return row;
  }

  function renderPicker() {
    if (!els.pickList) return;
    var results = global.EBExercises.filter(pickState.bodypart, pickState.query);

    if (els.pickCount) {
      if (!results.length) els.pickCount.textContent = '搵唔到相符嘅動作';
      else els.pickCount.textContent = '共 ' + results.length + ' 個動作（可以連續加幾個）';
    }

    els.pickList.innerHTML = '';

    if (!results.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      var t = document.createElement('div');
      t.className = 'empty-title';
      t.textContent = '搵唔到';
      var sub = document.createElement('div');
      sub.className = 'empty-sub';
      sub.textContent = global.Elizabeth.libraryEmpty();
      empty.appendChild(t);
      empty.appendChild(sub);
      els.pickList.appendChild(empty);
      return;
    }

    results.forEach(function (ex) { els.pickList.appendChild(buildPickRow(ex)); });
  }

  function openPicker() {
    var modal = $('picker-modal');
    if (!modal) return;

    pickState.bodypart = 'all';
    pickState.query = '';
    if (els.pickSearch) els.pickSearch.value = '';
    syncChips(els.pickChips, pickState);
    renderPicker();

    if (els.pickHint) els.pickHint.textContent = global.Elizabeth.pickerHint();

    modal.classList.add('show');
    modal.removeAttribute('aria-hidden');
    document.body.classList.add('modal-open');

    if (els.pickSearch && els.pickSearch.focus) {
      try { els.pickSearch.focus(); } catch (e) { /* 唔理 */ }
    }
  }

  function closePicker() {
    var modal = $('picker-modal');
    if (!modal) return;
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  function isPickerOpen() {
    var modal = $('picker-modal');
    return !!(modal && modal.classList.contains('show'));
  }

  /* ---------------- 加入動作 ---------------- */
  function handleAdd(id) {
    if (!global.Workout || !global.Workout.addExercise) return;
    global.Workout.addExercise(id);
    refresh();
  }

  function refresh() {
    if (!ready) return;
    renderLibrary();
    if (isPickerOpen()) renderPicker();
  }

  /* ---------------- 事件 ---------------- */
  function bindListClicks(container) {
    if (!container) return;
    container.addEventListener('click', function (e) {
      var guideBtn = e.target.closest ? e.target.closest('[data-guide]') : null;
      if (guideBtn) {
        global.EBGuide.open(guideBtn.getAttribute('data-guide'));
        return;
      }
      var addBtn = e.target.closest ? e.target.closest('[data-add]') : null;
      if (addBtn && !addBtn.disabled) {
        handleAdd(addBtn.getAttribute('data-add'));
      }
    });
  }

  function bindChips(container, state, afterChange) {
    if (!container) return;
    container.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-bp]') : null;
      if (!btn) return;
      state.bodypart = btn.getAttribute('data-bp');
      syncChips(container, state);
      afterChange();
    });
  }

  function keydown(e) {
    if (e.key === 'Escape' && isPickerOpen()) closePicker();
  }

  function init() {
    els.list = $('lib-list');
    els.count = $('lib-count');
    els.search = $('lib-search');
    els.chips = $('lib-chips');

    els.pickList = $('picker-list');
    els.pickCount = $('picker-count');
    els.pickSearch = $('picker-search');
    els.pickChips = $('picker-chips');
    els.pickHint = $('picker-hint');

    renderChips(els.chips, libState);
    renderChips(els.pickChips, pickState);

    bindChips(els.chips, libState, renderLibrary);
    bindChips(els.pickChips, pickState, renderPicker);
    bindListClicks(els.list);
    bindListClicks(els.pickList);

    if (els.search) {
      els.search.addEventListener('input', function () {
        libState.query = els.search.value || '';
        renderLibrary();
      });
    }
    if (els.pickSearch) {
      els.pickSearch.addEventListener('input', function () {
        pickState.query = els.pickSearch.value || '';
        renderPicker();
      });
    }

    var modal = $('picker-modal');
    if (modal) {
      modal.addEventListener('click', function (e) {
        var t = e.target;
        if (t === modal) { closePicker(); return; }
        if (t.closest && t.closest('[data-picker-close]')) closePicker();
      });
    }
    document.addEventListener('keydown', keydown);

    ready = true;
    renderLibrary();
  }

  /* 由其他模組設定篩選（例如訓練頁「睇伸展動作」） */
  function setFilter(bodypart, query) {
    if (bodypart) libState.bodypart = bodypart;
    if (typeof query === 'string') {
      libState.query = query;
      if (els.search) els.search.value = query;
    }
    syncChips(els.chips, libState);
    renderLibrary();
  }

  global.EBLibrary = {
    init: init,
    refresh: refresh,
    setFilter: setFilter,
    openPicker: openPicker,
    closePicker: closePicker,
    isPickerOpen: isPickerOpen,
    renderLibrary: renderLibrary,
    renderPicker: renderPicker
  };
})(window);
