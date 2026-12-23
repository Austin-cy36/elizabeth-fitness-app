/* ============================================================
   workout.js — 訓練頁（全域：Workout）
   兩部分：
     1. 今日菜單（4 套既定菜單 + 用戶由動作庫自選加入嘅動作）
     2. 動作庫（內容由 library.js 負責，呢個檔只負責切換顯示）
   紀錄：每組重量 kg、次數／秒數、完成打剔；打剔自動開始組間休息倒數。
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- 四套既定菜單 ----------------
     全部下肢動作都係低衝擊（保護右膝內側舊患）            */
  var PLANS = {
    push: {
      day: '第一日',
      title: '上肢推 · 胸 / 肩 / 三頭',
      tip: '推嘅動作慢慢做，肩胛收穩先好推。重量寧願輕，姿勢要靚。',
      rest: false,
      exercises: [
        { libId: 'dumbbell-bench-press', sets: [[12, 10], [12, 10], [14, 8], [14, 8]] },
        { libId: 'incline-dumbbell-press', sets: [[10, 10], [10, 10], [12, 8]] },
        { libId: 'seated-shoulder-press', sets: [[8, 10], [8, 10], [10, 8]] },
        { libId: 'dumbbell-lateral-raise', sets: [[5, 12], [5, 12], [5, 12]] },
        { libId: 'cable-tricep-pushdown', sets: [[15, 12], [15, 12], [20, 10]] },
        { libId: 'dumbbell-bicep-curl', sets: [[8, 12], [8, 12], [10, 10]] }
      ]
    },
    pull: {
      day: '第二日',
      title: '上肢拉 · 背 / 二頭 / 後三角',
      tip: '拉嘅時候想像手肘帶路，唔好聳肩；腰背要保持平直。',
      rest: false,
      exercises: [
        { libId: 'lat-pulldown', sets: [[30, 10], [30, 10], [35, 8], [35, 8]] },
        { libId: 'chest-supported-dumbbell-row', sets: [[10, 10], [10, 10], [12, 8]] },
        { libId: 'seated-cable-row', sets: [[30, 12], [30, 12], [35, 10]] },
        { libId: 'face-pull', sets: [[15, 15], [15, 15], [15, 15]] },
        { libId: 'cable-bicep-curl', sets: [[15, 12], [15, 12], [20, 10]] },
        { libId: 'bent-over-reverse-fly', sets: [[4, 12], [4, 12], [4, 12]] }
      ]
    },
    legs: {
      day: '第三日',
      title: '下肢護膝 · 臀 / 腿後 / 核心',
      tip: '全部低衝擊動作。右膝內側一有刺痛就即刻停，唔好死撐。',
      rest: false,
      exercises: [
        { libId: 'glute-bridge', sets: [[0, 15], [0, 15], [0, 15], [10, 12]] },
        { libId: 'dumbbell-romanian-deadlift', sets: [[10, 10], [10, 10], [12, 10]] },
        { libId: 'seated-leg-curl', sets: [[20, 12], [20, 12], [25, 10]] },
        { libId: 'side-lying-hip-abduction', sets: [[0, 15], [0, 15], [0, 15]] },
        { libId: 'clamshell', sets: [[0, 15], [0, 15], [0, 15]] },
        { libId: 'plank', sets: [[0, 30], [0, 30], [0, 30]] }
      ]
    },
    rest: {
      day: '第四日',
      title: '休息日',
      tip: '今日唔使舉鐵。可以行下、拉下筋，讓身體修復；休息都係訓練嘅一部分。',
      rest: true,
      exercises: []
    }
  };

  var PLAN_ORDER = ['push', 'pull', 'legs', 'rest'];

  var els = {};
  var state = {
    dateKey: null,
    plan: null,
    view: 'menu',
    lastRest: 90,
    allDoneShown: false,
    ready: false
  };
  var timer = { total: 90, endAt: 0, running: false, tickId: null };

  function $(id) { return document.getElementById(id); }
  function today() { return global.EBStorage.todayKey(); }

  /* ---------------- 建立計畫 ---------------- */
  function makeEntry(ex, setsArr, custom) {
    var src = (setsArr && setsArr.length) ? setsArr : global.EBExercises.defaultSetsFor(ex);
    var sets = src.map(function (s) {
      return { kg: Number(s[0]) || 0, reps: Number(s[1]) || 0, done: false };
    });
    return {
      id: global.EBStorage.uid('ex'),
      libId: ex.id,
      name: ex.name,
      target: ex.target,
      tip: (ex.notes && ex.notes[0]) ? ex.notes[0] : (ex.breathing || ''),
      unit: (ex.unit === '秒') ? '秒' : '次',
      kneeSafe: !!ex.kneeSafe,
      custom: !!custom,
      sets: sets
    };
  }

  function buildPlan(key) {
    var def = PLANS[key] || PLANS.rest;
    var exercises = [];
    (def.exercises || []).forEach(function (item) {
      var ex = global.EBExercises.byId(item.libId);
      if (!ex) return;
      exercises.push(makeEntry(ex, item.sets, false));
    });
    return {
      id: key,
      day: def.day,
      title: def.title,
      tip: def.tip,
      rest: !!def.rest,
      exercises: exercises
    };
  }

  /* 星期幾決定預設菜單：一推、二拉、三腿、四休、五推、六拉、日休 */
  function defaultPlanFor(dateKey) {
    var map = ['rest', 'push', 'pull', 'legs', 'rest', 'push', 'pull'];
    var d = global.EBDate ? global.EBDate.parseKey(dateKey) : new Date();
    return map[d.getDay()] || 'rest';
  }

  /* 把 localStorage 讀返嚟嘅計畫整理成安全格式 */
  function normalizePlan(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.exercises)) return null;
    var plan = {
      id: typeof raw.id === 'string' ? raw.id : 'custom',
      day: typeof raw.day === 'string' ? raw.day : '自選',
      title: typeof raw.title === 'string' ? raw.title : '自選訓練',
      tip: typeof raw.tip === 'string' ? raw.tip : '',
      rest: !!raw.rest,
      exercises: []
    };
    raw.exercises.forEach(function (e) {
      if (!e || typeof e !== 'object') return;
      var lib = e.libId ? global.EBExercises.byId(e.libId) : null;
      var sets = Array.isArray(e.sets) ? e.sets : [];
      plan.exercises.push({
        id: typeof e.id === 'string' ? e.id : global.EBStorage.uid('ex'),
        libId: typeof e.libId === 'string' ? e.libId : '',
        name: typeof e.name === 'string' && e.name ? e.name : (lib ? lib.name : '動作'),
        target: typeof e.target === 'string' ? e.target : (lib ? lib.target : ''),
        tip: typeof e.tip === 'string' ? e.tip : ((lib && lib.notes && lib.notes[0]) || ''),
        unit: (e.unit === '秒') ? '秒' : (lib && lib.unit === '秒' ? '秒' : '次'),
        kneeSafe: typeof e.kneeSafe === 'boolean' ? e.kneeSafe : !!(lib && lib.kneeSafe),
        custom: !!e.custom,
        sets: sets.map(function (s) {
          return {
            kg: Number(s && s.kg) || 0,
            reps: Number(s && s.reps) || 0,
            done: !!(s && s.done)
          };
        })
      });
    });
    return plan;
  }

  function save() {
    if (!state.plan) return;
    global.EBStorage.saveWorkout(state.plan, state.dateKey);
  }
  /* ---------------- 讀取某日計畫 ---------------- */
  function load(key) {
    state.dateKey = key;
    var stored = normalizePlan(global.EBStorage.getWorkout(key));
    if (stored) {
      state.plan = stored;
    } else {
      state.plan = buildPlan(defaultPlanFor(key));
    }
    state.allDoneShown = false;
    render();
  }

  function countSets() {
    var total = 0, done = 0;
    if (!state.plan) return { total: 0, done: 0 };
    state.plan.exercises.forEach(function (e) {
      e.sets.forEach(function (s) {
        total += 1;
        if (s.done) done += 1;
      });
    });
    return { total: total, done: done };
  }

  function isAllDone() {
    var c = countSets();
    return c.total > 0 && c.done === c.total;
  }

  /* ---------------- 菜單卡（頂部主題卡） ---------------- */
  function renderTheme() {
    if (!state.plan) return;
    if (els.themeDay) els.themeDay.textContent = state.plan.day || '';
    if (els.themeTitle) els.themeTitle.textContent = state.plan.title || '';
    if (els.themeTip) els.themeTip.textContent = state.plan.tip || '';

    var c = countSets();
    if (els.themeCount) {
      els.themeCount.textContent = state.plan.rest
        ? '休息日'
        : (c.done + ' / ' + c.total + ' 組');
    }
    if (els.themeFill) {
      var pct = c.total ? Math.round(c.done / c.total * 100) : 0;
      els.themeFill.style.width = pct + '%';
      if (c.total && c.done === c.total) els.themeFill.classList.add('full');
      else els.themeFill.classList.remove('full');
    }
    if (els.themeCard) {
      if (state.plan.rest) els.themeCard.classList.add('is-rest');
      else els.themeCard.classList.remove('is-rest');
      if (state.plan.id === 'custom') els.themeCard.classList.add('is-custom');
      else els.themeCard.classList.remove('is-custom');
    }
  }

  /* ---------------- 每組一行 ---------------- */
  function buildSetRow(entry, idx) {
    var set = entry.sets[idx];

    var row = document.createElement('div');
    row.className = 'set-row' + (set.done ? ' done' : '');
    row.setAttribute('data-set', String(idx));

    var no = document.createElement('span');
    no.className = 'set-no';
    no.textContent = String(idx + 1);
    row.appendChild(no);

    var kgWrap = document.createElement('label');
    kgWrap.className = 'set-field';
    var kgInput = document.createElement('input');
    kgInput.type = 'number';
    kgInput.className = 'set-input';
    kgInput.setAttribute('data-field', 'kg');
    kgInput.setAttribute('data-set', String(idx));
    kgInput.setAttribute('inputmode', 'decimal');
    kgInput.min = '0';
    kgInput.step = '0.5';
    kgInput.value = String(set.kg);
    kgWrap.appendChild(kgInput);
    var kgUnit = document.createElement('span');
    kgUnit.className = 'set-unit';
    kgUnit.textContent = 'kg';
    kgWrap.appendChild(kgUnit);
    row.appendChild(kgWrap);

    var repsWrap = document.createElement('label');
    repsWrap.className = 'set-field';
    var repsInput = document.createElement('input');
    repsInput.type = 'number';
    repsInput.className = 'set-input';
    repsInput.setAttribute('data-field', 'reps');
    repsInput.setAttribute('data-set', String(idx));
    repsInput.setAttribute('inputmode', 'numeric');
    repsInput.min = '0';
    repsInput.step = '1';
    repsInput.value = String(set.reps);
    repsWrap.appendChild(repsInput);
    var repsUnit = document.createElement('span');
    repsUnit.className = 'set-unit';
    repsUnit.textContent = entry.unit || '次';
    repsWrap.appendChild(repsUnit);
    row.appendChild(repsWrap);

    var check = document.createElement('button');
    check.type = 'button';
    check.className = 'set-check';
    check.setAttribute('data-check', String(idx));
    check.setAttribute('aria-label', '完成呢一組');
    check.setAttribute('aria-pressed', set.done ? 'true' : 'false');
    var tick = document.createElement('span');
    tick.className = 'tick';
    tick.textContent = '✓';
    check.appendChild(tick);
    row.appendChild(check);

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'set-del';
    del.setAttribute('data-set-del', String(idx));
    del.setAttribute('aria-label', '刪除呢一組');
    del.textContent = '✕';
    row.appendChild(del);

    return row;
  }
  /* ---------------- 動作卡 ---------------- */
  function buildExCard(entry) {
    var card = document.createElement('div');
    card.className = 'ex-card' + (entry.custom ? ' is-custom' : '');
    card.setAttribute('data-ex', entry.id);

    var head = document.createElement('div');
    head.className = 'ex-head';
    card.appendChild(head);

    var titleWrap = document.createElement('div');
    titleWrap.className = 'ex-title';
    head.appendChild(titleWrap);

    var name = document.createElement('span');
    name.className = 'ex-name';
    name.textContent = entry.name;
    titleWrap.appendChild(name);

    if (entry.custom) {
      var badge = document.createElement('span');
      badge.className = 'ex-badge custom';
      badge.textContent = '自選';
      titleWrap.appendChild(badge);
    }
    if (entry.kneeSafe) {
      var knee = document.createElement('span');
      knee.className = 'knee-badge';
      knee.textContent = '護膝友好';
      titleWrap.appendChild(knee);
    }

    var actions = document.createElement('div');
    actions.className = 'ex-actions';
    head.appendChild(actions);

    if (entry.libId) {
      var guideBtn = document.createElement('button');
      guideBtn.type = 'button';
      guideBtn.className = 'guide-btn';
      guideBtn.setAttribute('data-guide', entry.libId);
      guideBtn.textContent = '教學';
      actions.appendChild(guideBtn);
    }

    if (entry.custom) {
      var removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ex-remove';
      removeBtn.setAttribute('data-remove', entry.id);
      removeBtn.setAttribute('aria-label', '移除呢個動作');
      removeBtn.textContent = '✕';
      actions.appendChild(removeBtn);
    }

    if (entry.target) {
      var target = document.createElement('div');
      target.className = 'ex-target';
      target.textContent = entry.target;
      card.appendChild(target);
    }

    if (entry.tip) {
      var tip = document.createElement('p');
      tip.className = 'ex-tip';
      tip.textContent = entry.tip;
      card.appendChild(tip);
    }

    var setList = document.createElement('div');
    setList.className = 'set-list';
    entry.sets.forEach(function (s, i) {
      setList.appendChild(buildSetRow(entry, i));
    });
    card.appendChild(setList);

    var addSet = document.createElement('button');
    addSet.type = 'button';
    addSet.className = 'add-set';
    addSet.setAttribute('data-addset', entry.id);
    addSet.textContent = '＋ 加一組';
    card.appendChild(addSet);

    return card;
  }
  function renderList() {
    if (!els.list) return;
    els.list.innerHTML = '';

    if (state.plan.rest) {
      var rest = document.createElement('div');
      rest.className = 'empty-state rest-state';
      var rt = document.createElement('div');
      rt.className = 'empty-title';
      rt.textContent = '今日休息';
      var rs = document.createElement('div');
      rs.className = 'empty-sub';
      rs.textContent = global.Elizabeth.restDay();
      rest.appendChild(rt);
      rest.appendChild(rs);
      var stretchBtn = document.createElement('button');
      stretchBtn.type = 'button';
      stretchBtn.className = 'mini-btn';
      stretchBtn.setAttribute('data-open-stretch', '1');
      stretchBtn.textContent = '去動作庫睇伸展動作';
      rest.appendChild(stretchBtn);
      els.list.appendChild(rest);
      return;
    }

    if (!state.plan.exercises.length) {
      var empty = document.createElement('div');
      empty.className = 'empty-state';
      var et = document.createElement('div');
      et.className = 'empty-title';
      et.textContent = '未有動作';
      var es = document.createElement('div');
      es.className = 'empty-sub';
      es.textContent = '可以由動作庫加入你想練嘅動作。';
      empty.appendChild(et);
      empty.appendChild(es);
      els.list.appendChild(empty);
      return;
    }

    state.plan.exercises.forEach(function (entry) {
      els.list.appendChild(buildExCard(entry));
    });
  }

  function render() {
    if (!state.ready || !state.plan) return;
    renderTheme();
    renderList();
    if (els.hint) {
      els.hint.textContent = countSets().total
        ? '打剔之後會自動開始組間休息倒數；重量同次數可以隨時改。'
        : '';
    }
  }

  /* ---------------- 分頁切換：今日菜單 / 動作庫 ---------------- */
  function setView(view) {
    state.view = (view === 'library') ? 'library' : 'menu';
    if (els.viewMenu) els.viewMenu.hidden = (state.view !== 'menu');
    if (els.viewLibrary) els.viewLibrary.hidden = (state.view !== 'library');
    if (els.switchBox) {
      var btns = els.switchBox.querySelectorAll('[data-view]');
      for (var i = 0; i < btns.length; i++) {
        if (btns[i].getAttribute('data-view') === state.view) btns[i].classList.add('active');
        else btns[i].classList.remove('active');
      }
    }
    if (state.view === 'library' && global.EBLibrary) global.EBLibrary.refresh();
    if (els.timerBar) els.timerBar.hidden = (state.view !== 'menu');
  }
  /* ---------------- 更換菜單彈窗 ---------------- */
  function buildMenuList() {
    if (!els.menuList) return;
    els.menuList.innerHTML = '';
    PLAN_ORDER.forEach(function (key) {
      var def = PLANS[key];
      if (!def) return;
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'menu-pick' + (state.plan && state.plan.id === key ? ' active' : '');
      item.setAttribute('data-plan', key);

      var day = document.createElement('div');
      day.className = 'mp-day';
      day.textContent = def.day;
      item.appendChild(day);

      var body = document.createElement('div');
      body.className = 'mp-body';
      item.appendChild(body);

      var title = document.createElement('div');
      title.className = 'mp-title';
      title.textContent = def.title;
      body.appendChild(title);

      var sub = document.createElement('div');
      sub.className = 'mp-sub';
      sub.textContent = def.rest
        ? '完全休息，唔使入健身房'
        : (def.exercises.length + ' 個動作 · 全部低衝擊下肢');
      body.appendChild(sub);

      if (state.plan && state.plan.id === key) {
        var badge = document.createElement('span');
        badge.className = 'mp-badge now';
        badge.textContent = '而家';
        item.appendChild(badge);
      }

      els.menuList.appendChild(item);
    });
  }

  function openMenu() {
    if (!els.menuModal) return;
    buildMenuList();
    els.menuModal.classList.add('show');
    els.menuModal.removeAttribute('aria-hidden');
    document.body.classList.add('modal-open');
  }

  function closeMenu() {
    if (!els.menuModal) return;
    els.menuModal.classList.remove('show');
    els.menuModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
  }

  function switchPlan(key) {
    if (!PLANS[key]) return;
    if (state.plan && state.plan.id === key) {
      closeMenu();
      return;
    }
    var c = countSets();
    if (c.done > 0) {
      var ok = global.confirm('今日已經有 ' + c.done + ' 組完成紀錄，換菜單會清除呢啲進度。確定要換？');
      if (!ok) return;
    }
    state.plan = buildPlan(key);
    state.allDoneShown = false;
    save();
    render();
    closeMenu();
    if (global.EBLibrary) global.EBLibrary.refresh();
    global.EBUI.toast(key === 'rest' ? global.Elizabeth.menuSkip() : global.Elizabeth.menuSwitch());
  }

  /* ---------------- 由動作庫加入／移除動作 ---------------- */
  function findEntry(exId) {
    if (!state.plan) return null;
    for (var i = 0; i < state.plan.exercises.length; i++) {
      if (state.plan.exercises[i].id === exId) return state.plan.exercises[i];
    }
    return null;
  }

  function hasExercise(libId) {
    if (!state.plan || !libId) return false;
    return state.plan.exercises.some(function (e) { return e.libId === libId; });
  }

  function addExercise(libId) {
    var ex = global.EBExercises.byId(libId);
    if (!ex) return { ok: false, reason: 'missing' };

    if (hasExercise(libId)) {
      global.EBUI.toast(global.Elizabeth.duplicate());
      return { ok: false, reason: 'duplicate' };
    }

    /* 休息日加入動作 → 變成「自選訓練」 */
    if (state.plan.rest) {
      state.plan = {
        id: 'custom',
        day: '自選',
        title: '自選訓練',
        tip: '你自己揀嘅組合。慢慢做，痛就即刻停。',
        rest: false,
        exercises: []
      };
    }

    state.plan.exercises.push(makeEntry(ex, null, true));
    save();
    render();
    if (global.EBLibrary) global.EBLibrary.refresh();
    global.EBUI.toast(global.Elizabeth.addedExercise(ex.name));
    return { ok: true, name: ex.name };
  }

  function removeExercise(exId) {
    if (!state.plan) return false;
    var entry = findEntry(exId);
    if (!entry) return false;

    var hasDone = entry.sets.some(function (s) { return s.done; });
    if (hasDone) {
      var ok = global.confirm('「' + entry.name + '」已經有完成嘅組數，確定移除？');
      if (!ok) return false;
    }

    state.plan.exercises = state.plan.exercises.filter(function (e) { return e.id !== exId; });
    save();
    render();
    if (global.EBLibrary) global.EBLibrary.refresh();
    global.EBUI.toast(global.Elizabeth.removedExercise(entry.name));
    return true;
  }
  /* ---------------- 組數操作 ---------------- */
  function updateCardRow(entryId, idx, set) {
    if (!els.list) return;
    var card = els.list.querySelector('[data-ex="' + entryId + '"]');
    if (!card) return;
    var rows = card.querySelectorAll('.set-row');
    var row = rows[idx];
    if (!row) return;
    if (set.done) row.classList.add('done');
    else row.classList.remove('done');
    var check = row.querySelector('.set-check');
    if (check) check.setAttribute('aria-pressed', set.done ? 'true' : 'false');
  }

  function toggleSet(exId, idx) {
    var entry = findEntry(exId);
    if (!entry) return;
    var set = entry.sets[idx];
    if (!set) return;

    set.done = !set.done;
    save();
    updateCardRow(exId, idx, set);
    renderTheme();

    if (set.done) {
      startRest(state.lastRest || 90);
    }

    if (isAllDone()) {
      if (!state.allDoneShown) {
        state.allDoneShown = true;
        global.EBUI.toast(global.Elizabeth.allDone());
      }
    } else {
      state.allDoneShown = false;
    }
  }

  function addSetTo(exId) {
    var entry = findEntry(exId);
    if (!entry) return;
    var last = entry.sets[entry.sets.length - 1];
    entry.sets.push({
      kg: last ? last.kg : 0,
      reps: last ? last.reps : 10,
      done: false
    });
    save();
    render();
  }

  function removeSet(exId, idx) {
    var entry = findEntry(exId);
    if (!entry) return;
    if (entry.sets.length <= 1) {
      global.EBUI.toast('每個動作最少留返一組。');
      return;
    }
    if (!entry.sets[idx]) return;
    entry.sets.splice(idx, 1);
    save();
    render();
  }

  function updateSetField(exId, idx, field, rawValue) {
    var entry = findEntry(exId);
    if (!entry) return;
    var set = entry.sets[idx];
    if (!set) return;

    var n = (field === 'kg') ? parseFloat(rawValue) : parseInt(rawValue, 10);
    if (!isFinite(n) || n < 0) n = 0;
    if (field === 'kg') n = Math.round(n * 100) / 100;

    if (field === 'kg' || field === 'reps') {
      set[field] = n;
      save();
    }
  }

  /* ---------------- 組間休息倒數 ---------------- */
  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function persistTimer() {
    global.EBStorage.write('restTimer', {
      total: timer.total,
      running: timer.running,
      endAt: timer.endAt
    });
  }

  function stopTick() {
    if (timer.tickId) {
      global.clearInterval(timer.tickId);
      timer.tickId = null;
    }
  }

  function renderTimer() {
    if (!els.timerDisplay) return;
    var left = timer.running ? (timer.endAt - Date.now()) / 1000 : timer.total;
    els.timerDisplay.textContent = fmtTime(left);
    if (els.timerLabel) els.timerLabel.textContent = timer.running ? '休息中' : '組間休息';
    if (els.timerBar) {
      if (timer.running) els.timerBar.classList.add('running');
      else els.timerBar.classList.remove('running');
    }
  }

  function finishRest() {
    stopTick();
    timer.running = false;
    timer.endAt = 0;
    persistTimer();
    renderTimer();
    global.EBUI.toast(global.Elizabeth.restDone());
  }

  function tickRest() {
    if (!timer.running) return;
    if (Date.now() >= timer.endAt) {
      finishRest();
      return;
    }
    renderTimer();
  }

  function startRest(seconds) {
    var secs = parseInt(seconds, 10);
    if (!isFinite(secs) || secs <= 0) secs = state.lastRest || 90;
    timer.total = secs;
    state.lastRest = secs;
    timer.endAt = Date.now() + secs * 1000;
    timer.running = true;
    persistTimer();
    stopTick();
    timer.tickId = global.setInterval(tickRest, 250);
    renderTimer();
  }

  function stopRest(silent) {
    stopTick();
    timer.running = false;
    timer.endAt = 0;
    persistTimer();
    renderTimer();
    if (!silent) global.EBUI.toast('好，休息停止。準備好就再嚟。');
  }

  /* App 重開時：如果之前仲有倒數未完，接住數 */
  function restoreTimer() {
    var saved = global.EBStorage.read('restTimer', null);
    if (!saved || typeof saved !== 'object') {
      timer.total = 90;
      state.lastRest = 90;
      renderTimer();
      return;
    }
    var total = Number(saved.total) || 90;
    state.lastRest = total;
    timer.total = total;
    if (saved.running && saved.endAt && saved.endAt > Date.now()) {
      timer.running = true;
      timer.endAt = Number(saved.endAt);
      stopTick();
      timer.tickId = global.setInterval(tickRest, 250);
    } else {
      timer.running = false;
      timer.endAt = 0;
      persistTimer();
    }
    renderTimer();
  }
  /* ---------------- 事件 ---------------- */
  function onListClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var guideBtn = t.closest('[data-guide]');
    if (guideBtn) {
      global.EBGuide.open(guideBtn.getAttribute('data-guide'));
      return;
    }

    var stretchBtn = t.closest('[data-open-stretch]');
    if (stretchBtn) {
      setView('library');
      if (global.EBLibrary && global.EBLibrary.setFilter) global.EBLibrary.setFilter('stretch', '');
      return;
    }

    var removeBtn = t.closest('[data-remove]');
    if (removeBtn) {
      removeExercise(removeBtn.getAttribute('data-remove'));
      return;
    }

    var addSetBtn = t.closest('[data-addset]');
    if (addSetBtn) {
      addSetTo(addSetBtn.getAttribute('data-addset'));
      return;
    }

    var checkBtn = t.closest('[data-check]');
    if (checkBtn) {
      var card = checkBtn.closest('.ex-card');
      if (!card) return;
      toggleSet(card.getAttribute('data-ex'), parseInt(checkBtn.getAttribute('data-check'), 10));
      return;
    }

    var setDel = t.closest('[data-set-del]');
    if (setDel) {
      var card2 = setDel.closest('.ex-card');
      if (!card2) return;
      removeSet(card2.getAttribute('data-ex'), parseInt(setDel.getAttribute('data-set-del'), 10));
    }
  }

  function onListInput(e) {
    var input = e.target;
    if (!input || !input.classList || !input.classList.contains('set-input')) return;
    if (!input.closest) return;
    var card = input.closest('.ex-card');
    if (!card) return;
    updateSetField(
      card.getAttribute('data-ex'),
      parseInt(input.getAttribute('data-set'), 10),
      input.getAttribute('data-field'),
      input.value
    );
  }

  function onTimerClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var durBtn = t.closest('[data-rest]');
    if (durBtn) {
      startRest(parseInt(durBtn.getAttribute('data-rest'), 10));
      return;
    }
    if (t.closest('#timer-stop')) stopRest();
  }

  function onMenuClick(e) {
    var t = e.target;
    if (!t) return;
    if (t === els.menuModal) { closeMenu(); return; }
    if (t.closest && t.closest('[data-menu-close]')) { closeMenu(); return; }
    var pick = t.closest ? t.closest('[data-plan]') : null;
    if (pick) switchPlan(pick.getAttribute('data-plan'));
  }

  /* ---------------- 今日摘要（畀對話頁引用） ---------------- */
  function todaySummary() {
    var key = today();
    var plan = normalizePlan(global.EBStorage.getWorkout(key)) || buildPlan(defaultPlanFor(key));
    var total = 0, done = 0, names = [];
    plan.exercises.forEach(function (e) {
      names.push(e.name);
      e.sets.forEach(function (s) {
        total += 1;
        if (s.done) done += 1;
      });
    });
    return {
      title: plan.title,
      rest: !!plan.rest,
      done: done,
      total: total,
      names: names
    };
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    els.list = $('ex-list');
    els.hint = $('workout-hint');
    els.themeCard = $('theme-card');
    els.themeDay = $('theme-day');
    els.themeTitle = $('theme-title');
    els.themeTip = $('theme-tip');
    els.themeCount = $('theme-count');
    els.themeFill = $('theme-fill');
    els.viewMenu = $('view-menu');
    els.viewLibrary = $('view-library');
    els.switchBox = $('workout-view-switch');
    els.menuModal = $('menu-modal');
    els.menuList = $('menu-list');
    els.timerBar = $('timer-bar');
    els.timerDisplay = $('timer-display');
    els.timerLabel = $('timer-label');

    var menuOpenBtn = $('menu-open');
    if (menuOpenBtn) menuOpenBtn.addEventListener('click', openMenu);

    var pickerBtn = $('open-picker');
    if (pickerBtn) {
      pickerBtn.addEventListener('click', function () {
        if (global.EBLibrary) global.EBLibrary.openPicker();
      });
    }

    if (els.switchBox) {
      els.switchBox.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('[data-view]') : null;
        if (btn) setView(btn.getAttribute('data-view'));
      });
    }

    if (els.list) {
      els.list.addEventListener('click', onListClick);
      els.list.addEventListener('input', onListInput);
      els.list.addEventListener('change', onListInput);
    }

    if (els.timerBar) els.timerBar.addEventListener('click', onTimerClick);
    if (els.menuModal) els.menuModal.addEventListener('click', onMenuClick);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && els.menuModal && els.menuModal.classList.contains('show')) {
        closeMenu();
      }
    });

    state.ready = true;
    restoreTimer();
    setView('menu');

    if (global.EBDate) {
      global.EBDate.register('workout', function (key) { load(key); });
      load(global.EBDate.current('workout'));
    } else {
      load(today());
    }
  }

  global.Workout = {
    init: init,
    load: load,
    setDate: function (key) { load(key); },
    setView: setView,
    view: function () { return state.view; },
    addExercise: addExercise,
    removeExercise: removeExercise,
    hasExercise: hasExercise,
    switchPlan: switchPlan,
    openMenu: openMenu,
    closeMenu: closeMenu,
    startRest: startRest,
    stopRest: stopRest,
    todaySummary: todaySummary,
    plan: function () { return state.plan; },
    state: function () { return state; }
  };
})(window);
