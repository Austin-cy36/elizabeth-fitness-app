/* ============================================================
   chat.js — 同 Elizabeth 傾計（全域：Chat）
   - 有 API Key：DeepSeek 對話，會帶埋今日飲食／訓練進度做上下文
   - 冇 Key／斷網：用離線回覆（食物建議、膝傷提醒、進度摘要）
   ============================================================ */
(function (global) {
  'use strict';

  var els = {};
  var state = { messages: [], busy: false };
  var HISTORY_FOR_API = 20;   /* 每次帶最近 20 條歷史（10 輪）畀 AI，長對話連貫啲 */

  function $(id) { return document.getElementById(id); }

  function timeNow() {
    var d = new Date();
    var h = d.getHours();
    var m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function pushMessage(role, text) {
    var msg = {
      id: global.EBStorage.uid('msg'),
      role: role === 'user' ? 'user' : 'ai',
      text: String(text || ''),
      time: timeNow(),
      ts: Date.now()
    };
    state.messages.push(msg);
    global.EBStorage.saveChat(state.messages);
    return msg;
  }

  /* ---------------- 畫訊息 ---------------- */
  function buildMessage(msg) {
    var row = document.createElement('div');
    row.className = 'msg' + (msg.role === 'user' ? ' me' : '');

    if (msg.role === 'ai') {
      var avatar = document.createElement('img');
      avatar.className = 'msg-avatar';
      avatar.src = 'icons/icon-192.png';
      avatar.alt = 'Elizabeth';
      row.appendChild(avatar);
    }

    var col = document.createElement('div');
    col.className = 'msg-col';
    row.appendChild(col);

    var bubble = document.createElement('div');
    bubble.className = 'msg-bubble';
    bubble.textContent = msg.text;
    col.appendChild(bubble);

    var time = document.createElement('div');
    time.className = 'msg-time';
    time.textContent = msg.time || '';
    col.appendChild(time);

    return row;
  }

  function scrollToBottom() {
    if (!els.log) return;
    els.log.scrollTop = els.log.scrollHeight;
  }

  function renderAll() {
    if (!els.log) return;
    els.log.innerHTML = '';
    state.messages.forEach(function (m) {
      els.log.appendChild(buildMessage(m));
    });
    scrollToBottom();
  }

  function appendMessage(msg) {
    if (!els.log) return;
    els.log.appendChild(buildMessage(msg));
    scrollToBottom();
  }

  /* ---------------- 打字中提示 ---------------- */
  function showTyping(show) {
    if (!els.log) return;
    var old = els.log.querySelector('.typing-row');
    if (old) old.parentNode.removeChild(old);
    if (!show) return;

    var row = document.createElement('div');
    row.className = 'msg typing-row';

    var avatar = document.createElement('img');
    avatar.className = 'msg-avatar';
    avatar.src = 'icons/icon-192.png';
    avatar.alt = 'Elizabeth';
    row.appendChild(avatar);

    var bubble = document.createElement('div');
    bubble.className = 'msg-bubble typing';
    bubble.textContent = '⋯ 諗緊';
    row.appendChild(bubble);

    els.log.appendChild(row);
    scrollToBottom();
  }

  /* ---------------- 上下文（今日進度） ---------------- */
  function buildContext() {
    var goals = global.EBStorage.getGoals();
    var t = global.Nutrition ? global.Nutrition.todayTotals() : { kcal: 0, protein: 0, fat: 0, carbs: 0 };
    var w = global.Workout ? global.Workout.todaySummary() : { title: '未知', rest: false, done: 0, total: 0, names: [] };

    var trainLine = w.rest
      ? '【今日訓練】休息日'
      : '【今日訓練】' + w.title + '（已完成 ' + w.done + ' / ' + w.total + ' 組；動作：' + w.names.join('、') + '）';

    return [
      '【今日飲食】' + t.kcal + ' / ' + goals.kcal + ' kcal；蛋白質 ' + t.protein + ' / ' + goals.protein
        + 'g；脂肪 ' + t.fat + ' / ' + goals.fat + 'g；碳水 ' + t.carbs + ' / ' + goals.carbs + 'g',
      trainLine,
      '【用戶限制】右膝內側有舊患，避免跳躍、跑步、波比跳、深蹲衝擊等高衝擊下肢動作；只建議低衝擊動作，並提「痛就即刻停」。',
      '【安全】唔准醫療診斷、開藥或者建議補充劑劑量；傷病、用藥、懷孕、長期病一律建議諮詢醫生或註冊營養師。'
    ].join('\n');
  }

  function historyForApi() {
    var list = state.messages.slice(-HISTORY_FOR_API);
    return list.map(function (m) {
      return { role: m.role === 'user' ? 'user' : 'assistant', text: m.text };
    });
  }
  /* ---------------- 離線回覆 ---------------- */
  function offlineReply(text) {
    var s = String(text || '').toLowerCase();
    var goals = global.EBStorage.getGoals();
    var t = global.Nutrition ? global.Nutrition.todayTotals() : { kcal: 0, protein: 0, fat: 0, carbs: 0 };

    if (/食咩|食乜|食甚麼|今晚|晚餐|午餐|早餐|宵夜|餐單|吃什麼|吃什么|menu/.test(s)) {
      var remain = {
        kcal: goals.kcal - t.kcal,
        protein: goals.protein - t.protein,
        fat: goals.fat - t.fat,
        carbs: goals.carbs - t.carbs
      };
      return '（離線模式）' + global.Elizabeth.suggestMeal(remain).text;
    }

    if (/膝|痛|傷|傷患|knee/.test(s)) {
      return '（離線模式）右膝內側嘅事，我唔會叫你硬撐。有刺痛、腫或者持續唔舒服，記得去睇醫生或者物理治療師——我唔可以幫你診斷。\n'
        + '訓練上我哋可以揀唔衝擊膝頭嘅動作：臀橋、臀推、羅馬尼亞硬舉、坐姿腿彎舉、蚌式、側臥抬腿、平板支撐。痛就即刻停。';
    }

    if (/蛋白|protein/.test(s)) {
      var need = goals.protein - t.protein;
      if (need > 0) {
        return '（離線模式）你今日蛋白質食咗 ' + t.protein + 'g，目標 ' + goals.protein + 'g，仲差 ' + need + 'g。\n'
          + '可以揀：雞胸肉 150g（約 46g）、希臘乳酪 150g（約 15g）、兩隻蛋（約 13g）、一匙乳清蛋白（約 24g）。';
      }
      return '（離線模式）你今日蛋白質 ' + t.protein + 'g，已經夠 ' + goals.protein + 'g 喇。做得好好。';
    }

    if (/熱量|卡路里|減脂|減肥|瘦|calorie|kcal/.test(s)) {
      var left = goals.kcal - t.kcal;
      return '（離線模式）今日熱量 ' + t.kcal + ' / ' + goals.kcal + ' kcal。'
        + (left > 0 ? ('仲可以食大約 ' + left + ' kcal，記得蛋白質優先。') : '已經用晒額度，今晚清淡啲，飲多啲水。')
        + '\n想我幫你度一餐，講「今晚食咩好」就得。';
    }

    if (/練|訓練|健身|workout|gym|做咩運動/.test(s)) {
      var w = global.Workout ? global.Workout.todaySummary() : null;
      if (!w) return '（離線模式）我未讀到訓練資料，你可以去「訓練」頁睇下今日菜單。';
      if (w.rest) return '（離線模式）今日係休息日。行下、拉下筋就夠；休息都係訓練嘅一部分。';
      return '（離線模式）今日菜單係「' + w.title + '」，已完成 ' + w.done + ' / ' + w.total + ' 組。\n'
        + '動作：' + w.names.join('、') + '。做完記得補充蛋白質。';
    }

    return '（離線模式）' + global.Elizabeth.chatOffline();
  }

  /* ---------------- 送出 ---------------- */
  function setSending(flag) {
    state.busy = !!flag;
    if (els.send) {
      els.send.disabled = state.busy;
      els.send.textContent = state.busy ? '…' : '傳送';
    }
  }

  function finish(replyText) {
    showTyping(false);
    appendMessage(pushMessage('ai', replyText));
    setSending(false);
  }

  function send() {
    if (state.busy) return;
    var text = els.input ? String(els.input.value || '').trim() : '';
    if (!text) {
      if (els.input) els.input.focus();
      return;
    }

    appendMessage(pushMessage('user', text));
    if (els.input) els.input.value = '';
    setSending(true);
    showTyping(true);

    if (!global.EBAI.hasKey()) {
      global.setTimeout(function () {
        finish(offlineReply(text));
      }, 350);
      return;
    }

    global.EBAI.chat(historyForApi(), buildContext()).then(function (reply) {
      finish(reply);
    }, function (err) {
      var msg = (err && err.message) ? err.message : '未知錯誤';
      global.EBUI.toast('AI 唔通（' + msg + '），我用離線方式答你。');
      finish(offlineReply(text));
    });
  }
  /* ---------------- 快速提問 ---------------- */
  var QUICK_ASKS = [
    '今晚食咩好？',
    '今日仲差幾多蛋白質？',
    '右膝痛可以練咩？',
    '睇下我今日進度'
  ];

  function renderChips() {
    if (!els.chips) return;
    els.chips.innerHTML = '';
    QUICK_ASKS.forEach(function (q) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.textContent = q;
      els.chips.appendChild(btn);
    });
  }

  function onChipClick(e) {
    var btn = e.target.closest ? e.target.closest('.chip') : null;
    if (!btn) return;
    if (els.input) els.input.value = btn.textContent;
    send();
  }

  /* ---------------- 離線提示／AI 狀態 ---------------- */
  function syncAiState() {
    var on = global.EBAI.hasKey();
    if (els.note) els.note.hidden = on;
    if (els.settingsBtn) {
      if (on) els.settingsBtn.classList.add('ai-on');
      else els.settingsBtn.classList.remove('ai-on');
    }
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    els.log = $('chat-log');
    els.input = $('chat-input');
    els.send = $('chat-send');
    els.chips = $('chat-chips');
    els.note = $('offline-note');
    els.settingsBtn = $('settings-btn');

    state.messages = global.EBStorage.getChat();
    renderChips();
    renderAll();

    /* 第一次開 App：Elizabeth 打招呼（會儲存，之後再開都見到） */
    if (!state.messages.length) {
      appendMessage(pushMessage('ai', global.Elizabeth.chatHello()));
    }

    if (els.send) els.send.addEventListener('click', send);
    if (els.input) {
      els.input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          send();
        }
      });
    }
    if (els.chips) els.chips.addEventListener('click', onChipClick);
    if (els.settingsBtn) {
      els.settingsBtn.addEventListener('click', function () {
        if (global.Settings) global.Settings.open();
      });
    }

    syncAiState();
  }

  global.Chat = {
    init: init,
    send: send,
    syncAiState: syncAiState,
    offlineReply: offlineReply,
    buildContext: buildContext,
    messages: function () { return state.messages.slice(); }
  };
})(window);
