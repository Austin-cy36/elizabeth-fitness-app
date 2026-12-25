/* ============================================================
   chat.js — 同 Elizabeth 傾計（全域：Chat）
   - 有 API Key：用主 Provider 對話，會帶埋今日飲食／訓練進度做上下文
   - 影相／揀相：壓縮（最長邊 ≤1024、JPEG 0.75）→ Vision Provider 識圖
     → 嚴格 JSON → 黃銅草稿卡（四項可改）→ 一鍵「加入今日飲食」
   - 失敗（唔收圖／401／CORS／解析唔到）：出錯誤氣泡，可以「改用文字估算」、
     換其他有 Key 嘅 Provider 重試，或者開設定
   - 冇 Key／斷網：用離線回覆（食物建議、膝傷提醒、進度摘要）
   ============================================================ */
(function (global) {
  'use strict';

  var els = {};
  var state = {
    messages: [],
    busy: false,
    photo: null,   /* 揀好未送出嘅相：{ mime, base64, dataUrl, thumb } */
    blobs: {}      /* msg.id → 大圖（只留記憶體，唔寫 localStorage，方便重試） */
  };
  var HISTORY_FOR_API = 20;   /* 每次帶最近 20 條歷史（10 輪）畀 AI，長對話連貫啲 */
  var IMG_MAX_EDGE = 1024;    /* 送畀 AI 嘅圖：最長邊上限（px） */
  var IMG_QUALITY = 0.75;     /* JPEG 質素 */
  var THUMB_MAX_EDGE = 200;   /* localStorage 只存細縮圖 */
  var THUMB_QUALITY = 0.55;
  var PHOTO_MAX_BYTES = 12 * 1024 * 1024;  /* 原檔上限 12MB */

  function $(id) { return document.getElementById(id); }

  function timeNow() {
    var d = new Date();
    var h = d.getHours();
    var m = d.getMinutes();
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function pushMessage(role, text, extra) {
    var msg = {
      id: global.EBStorage.uid('msg'),
      role: role === 'user' ? 'user' : 'ai',
      text: String(text || ''),
      time: timeNow(),
      ts: Date.now()
    };
    if (extra && typeof extra === 'object') {
      Object.keys(extra).forEach(function (k) {
        if (extra[k] !== undefined && extra[k] !== null) msg[k] = extra[k];
      });
    }
    state.messages.push(msg);
    persistChat();
    return msg;
  }

  /* 存對話紀錄；爆 quota 就丟舊訊息嘅縮圖再試一次 */
  function persistChat() {
    if (global.EBStorage.saveChat(state.messages)) return true;

    var keepFrom = Math.max(0, state.messages.length - 6);
    var stripped = [];
    state.messages.forEach(function (m, i) {
      if (i < keepFrom && m.thumb) {
        var copy = {};
        Object.keys(m).forEach(function (k) { copy[k] = m[k]; });
        delete copy.thumb;
        stripped.push(copy);
      } else {
        stripped.push(m);
      }
    });
    if (global.EBStorage.saveChat(stripped)) {
      state.messages = stripped;
      return true;
    }
    return false;
  }

  /* ---------------- 相片：揀檔 → 壓縮 → 縮圖 ---------------- */
  function splitDataUrl(dataUrl) {
    var m = String(dataUrl || '').match(/^data:([^;]+);base64,(.*)$/);
    if (!m) return null;
    return { mime: m[1], base64: m[2], dataUrl: String(dataUrl) };
  }

  /* 讀檔 → 縮到最長邊 ≤ maxEdge → JPEG dataURL */
  function fileToScaledJpeg(file, maxEdge, quality) {
    return new Promise(function (resolve, reject) {
      if (!file) { reject(new Error('冇檔案')); return; }
      var reader = new global.FileReader();
      reader.onerror = function () { reject(new Error('讀唔到張相')); };
      reader.onload = function () {
        var img = new global.Image();
        img.onerror = function () { reject(new Error('張相開唔到（格式唔支援？）')); };
        img.onload = function () {
          try {
            var w = img.naturalWidth || img.width;
            var h = img.naturalHeight || img.height;
            if (!w || !h) { reject(new Error('張相尺寸古怪')); return; }
            var scale = Math.min(1, maxEdge / Math.max(w, h));
            var cw = Math.max(1, Math.round(w * scale));
            var ch = Math.max(1, Math.round(h * scale));
            var canvas = document.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            var ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';   /* 透明 PNG 轉 JPEG 唔會變黑底 */
            ctx.fillRect(0, 0, cw, ch);
            ctx.drawImage(img, 0, 0, cw, ch);
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (e) {
            reject(new Error('壓縮失敗'));
          }
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function onPickFile(input) {
    var file = input && input.files && input.files[0];
    if (input) input.value = '';   /* 清空，等用戶可以再揀同一張相 */
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) {
      global.EBUI.toast('淨係收圖片檔（JPG／PNG／WebP）。');
      return;
    }
    if (file.size > PHOTO_MAX_BYTES) {
      global.EBUI.toast('張相太大喇（超過 12MB），換一張細啲嘅。');
      return;
    }
    global.EBUI.toast('幫你壓縮緊張相…', 1200);

    Promise.all([
      fileToScaledJpeg(file, IMG_MAX_EDGE, IMG_QUALITY),
      fileToScaledJpeg(file, THUMB_MAX_EDGE, THUMB_QUALITY)
    ]).then(function (out) {
      var big = splitDataUrl(out[0]);
      if (!big) throw new Error('壓縮失敗');
      state.photo = {
        mime: big.mime,
        base64: big.base64,
        dataUrl: big.dataUrl,
        thumb: out[1]
      };
      renderPreview();
    }, function (err) {
      global.EBUI.toast('處理唔到張相：' + ((err && err.message) ? err.message : '未知問題'));
    });
  }

  /* 輸入列上面嘅縮圖預覽 */
  function renderPreview() {
    if (!els.preview) return;
    els.preview.innerHTML = '';
    if (!state.photo) {
      els.preview.hidden = true;
      return;
    }
    els.preview.hidden = false;

    var img = document.createElement('img');
    img.src = state.photo.thumb;
    img.alt = '準備送出嘅相片';
    els.preview.appendChild(img);

    var txt = document.createElement('span');
    txt.className = 'chat-preview-text';
    txt.textContent = '相片會交畀 ' + global.EBAI.providerLabel(global.EBAI.visionProvider()) + ' 睇圖';
    els.preview.appendChild(txt);

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mini-btn';
    btn.id = 'chat-preview-clear';
    btn.textContent = '移除';
    els.preview.appendChild(btn);
  }

  /* ---------------- 黃銅草稿卡（識圖／估算結果，四項可改） ---------------- */
  function numOf(v) {
    var n = parseInt(v, 10);
    return (isFinite(n) && n > 0) ? n : 0;
  }

  function buildDraftCard(msg) {
    var d = msg.draft;
    var card = document.createElement('div');
    card.className = 'draft-card' + (d.added ? ' added' : '');
    card.setAttribute('data-draft', msg.id);

    var head = document.createElement('div');
    head.className = 'draft-head';
    var title = document.createElement('div');
    title.className = 'draft-title';
    title.textContent = d.added ? '已入帳' : 'Elizabeth 嘅估算';
    head.appendChild(title);
    if (d.portion) {
      var portion = document.createElement('div');
      portion.className = 'draft-portion';
      portion.textContent = d.portion;
      head.appendChild(portion);
    }
    card.appendChild(head);

    var nameWrap = document.createElement('label');
    nameWrap.className = 'draft-name-field';
    var nameLab = document.createElement('span');
    nameLab.textContent = '食物';
    nameWrap.appendChild(nameLab);
    var nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'field-input';
    nameInput.setAttribute('data-draft-field', 'name');
    nameInput.setAttribute('autocomplete', 'off');
    nameInput.value = d.name || '';
    nameInput.disabled = !!d.added;
    nameWrap.appendChild(nameInput);
    card.appendChild(nameWrap);

    var grid = document.createElement('div');
    grid.className = 'draft-grid';
    [['kcal', '熱量 kcal'], ['protein', '蛋白質 g'], ['fat', '脂肪 g'], ['carbs', '碳水 g']].forEach(function (pair) {
      var cell = document.createElement('label');
      cell.className = 'draft-cell';
      var lab = document.createElement('span');
      lab.textContent = pair[1];
      cell.appendChild(lab);
      var inp = document.createElement('input');
      inp.type = 'number';
      inp.min = '0';
      inp.step = '1';
      inp.inputMode = 'numeric';
      inp.className = 'field-input';
      inp.setAttribute('data-draft-field', pair[0]);
      inp.value = String(numOf(d[pair[0]]));
      inp.disabled = !!d.added;
      cell.appendChild(inp);
      grid.appendChild(cell);
    });
    card.appendChild(grid);

    if (d.comment) {
      var c = document.createElement('p');
      c.className = 'draft-comment';
      c.textContent = d.comment;
      card.appendChild(c);
    }

    if (d.added) {
      var done = document.createElement('div');
      done.className = 'draft-done';
      done.textContent = '已加入今日飲食（+' + numOf(d.kcal) + ' kcal）';
      card.appendChild(done);
      return card;
    }

    var actions = document.createElement('div');
    actions.className = 'draft-actions';
    var addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'mini-btn primary';
    addBtn.setAttribute('data-draft-add', msg.id);
    addBtn.textContent = '加入今日飲食';
    actions.appendChild(addBtn);
    var dropBtn = document.createElement('button');
    dropBtn.type = 'button';
    dropBtn.className = 'mini-btn';
    dropBtn.setAttribute('data-draft-drop', msg.id);
    dropBtn.textContent = '唔要';
    actions.appendChild(dropBtn);
    card.appendChild(actions);
    return card;
  }

  /* 失敗氣泡下面嘅三個一鍵掣：改用文字估算 / 換 Provider 重試 / 開設定 */
  function buildFailActions(msg) {
    var f = msg.photoFail;
    if (!f) return null;
    var wrap = document.createElement('div');
    wrap.className = 'fail-actions';

    var textBtn = document.createElement('button');
    textBtn.type = 'button';
    textBtn.className = 'mini-btn primary';
    textBtn.setAttribute('data-photo-retry-text', msg.id);
    textBtn.textContent = '改用文字估算';
    wrap.appendChild(textBtn);

    var alts = global.EBAI.alternatives(f.provider);
    alts.slice(0, 3).forEach(function (alt) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'mini-btn';
      b.setAttribute('data-photo-retry-provider', alt.id);
      b.setAttribute('data-photo-msg', msg.id);
      b.textContent = '用 ' + alt.label + ' 重試';
      wrap.appendChild(b);
    });

    var setBtn = document.createElement('button');
    setBtn.type = 'button';
    setBtn.className = 'mini-btn';
    setBtn.setAttribute('data-open-settings', '1');
    setBtn.textContent = '⚙ 設定 Key／Vision Model';
    wrap.appendChild(setBtn);

    return wrap;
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

    if (msg.thumb) {
      var pic = document.createElement('img');
      pic.className = 'msg-photo';
      pic.src = msg.thumb;
      pic.alt = '食物相片';
      col.appendChild(pic);
    }

    if (msg.text || !msg.thumb) {
      var bubble = document.createElement('div');
      bubble.className = 'msg-bubble' + (msg.photoFail ? ' fail' : '');
      bubble.textContent = msg.text;
      col.appendChild(bubble);
    }

    if (msg.draft) col.appendChild(buildDraftCard(msg));

    if (msg.photoFail) {
      var failActions = buildFailActions(msg);
      if (failActions) col.appendChild(failActions);
    }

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

  function findMessage(id) {
    var i;
    for (i = 0; i < state.messages.length; i++) {
      if (state.messages[i].id === id) return state.messages[i];
    }
    return null;
  }

  /* 送一張相去指定 Provider 做食物識別（Vision Model 留空＝沿用 Chat Model） */
  function askVision(pic, text, pid) {
    if (!global.EBAI.hasKey(pid)) {
      var label = global.EBAI.providerLabel(pid);
      var noKey = new Error(label + '：未填 API Key，去 ⚙ 設定貼上先。');
      noKey.provider = pid;
      noKey.label = label;
      noKey.status = 0;
      return Promise.reject(noKey);
    }
    return global.EBAI.analyzeFoodImage({
      mime: pic.mime,
      base64: pic.base64,
      dataUrl: pic.dataUrl,
      text: text
    }, { provider: pid });
  }

  function send() {
    if (state.busy) return;
    var text = els.input ? String(els.input.value || '').trim() : '';
    if (!text && !state.photo) {
      if (els.input) els.input.focus();
      return;
    }

    var extra = {};
    if (state.photo) extra.thumb = state.photo.thumb;
    var userMsg = pushMessage('user', text, extra);
    appendMessage(userMsg);
    if (els.input) els.input.value = '';

    /* 有相：送去識圖（大圖只留記憶體，方便重試） */
    if (state.photo) {
      var pic = {
        mime: state.photo.mime,
        base64: state.photo.base64,
        dataUrl: state.photo.dataUrl
      };
      state.photo = null;
      renderPreview();
      state.blobs[userMsg.id] = pic;
      runVision(pic, text, global.EBAI.visionProvider(), userMsg.id);
      return;
    }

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
  /* ---------------- 識圖：成功出草稿卡，失敗出錯誤氣泡 ---------------- */
  function runVision(pic, text, pid, srcMsgId) {
    setSending(true);
    showTyping(true);
    askVision(pic, text, pid).then(function (parsed) {
      showTyping(false);
      pushDraftMessage(parsed, 'ai');
      setSending(false);
      scrollToBottom();
    }, function (err) {
      showTyping(false);
      pushVisionFail(err, pid, text, srcMsgId);
      setSending(false);
      scrollToBottom();
    });
  }

  /* 出「AI 估算／離線估算 + 黃銅草稿卡」 */
  function pushDraftMessage(parsed, src) {
    var offline = (src === 'offline');
    var reply = '（' + (offline ? '離線食物庫估算' : 'AI 估算') + '）我估係「' + parsed.name + '」'
      + (parsed.portion ? '（' + parsed.portion + '）' : '')
      + '，大約 ' + numOf(parsed.kcal) + ' kcal／蛋白質 ' + numOf(parsed.protein)
      + 'g／脂肪 ' + numOf(parsed.fat) + 'g／碳水 ' + numOf(parsed.carbs) + 'g。'
      + '數字唔啱就喺下面張卡自己改，滿意就撳「加入今日飲食」。';

    var aiMsg = pushMessage('ai', reply);
    aiMsg.draft = {
      name: parsed.name || '未命名食物',
      portion: parsed.portion || '',
      kcal: numOf(parsed.kcal),
      protein: numOf(parsed.protein),
      fat: numOf(parsed.fat),
      carbs: numOf(parsed.carbs),
      tag: parsed.tag || '',
      comment: parsed.comment || '',
      src: offline ? 'offline' : 'ai',
      added: false
    };
    persistChat();
    appendMessage(aiMsg);
    return aiMsg;
  }

  /* 出錯誤氣泡（顯示 Provider 名稱 + HTTP 狀態），下面有三個一鍵掣 */
  function pushVisionFail(err, pid, text, srcMsgId) {
    var label = global.EBAI.providerLabel(pid);
    var status = (err && err.status) ? ('HTTP ' + err.status) : '未有回應';
    var lines = [];
    lines.push('（Provider：' + label + ' · ' + status + '）');
    lines.push('相片睇唔到：' + ((err && err.message) ? err.message : '未知錯誤'));
    if (err && err.hint) lines.push(err.hint);
    lines.push('撳下面嘅掣：可以改用文字估算，或者換其他 Provider 再試一次。');

    var aiMsg = pushMessage('ai', lines.join('\n'));
    aiMsg.photoFail = {
      provider: pid,
      text: String(text || ''),
      srcMsgId: srcMsgId || ''
    };
    persistChat();
    appendMessage(aiMsg);
    return aiMsg;
  }

  /* ---------------- 失敗重試／草稿卡操作 ---------------- */

  /* 「改用文字估算」：有附註就即刻估；冇就請用戶打低係咩 */
  function retryAsText(msgId) {
    if (state.busy) return;
    var msg = findMessage(msgId);
    var f = msg && msg.photoFail;
    var text = (f && f.text) ? String(f.text).trim() : '';
    if (!text) {
      if (els.input) els.input.focus();
      global.EBUI.toast('打低呢碟係咩（例如「雞胸肉飯 一碗」），我即刻用文字幫你估。');
      return;
    }

    setSending(true);
    showTyping(true);

    var p;
    if (global.EBAI.hasKey()) p = global.EBAI.analyzeFood(text);
    else p = Promise.reject(new Error('未填 API Key'));

    p.then(function (parsed) {
      showTyping(false);
      pushDraftMessage(parsed, 'ai');
      setSending(false);
      scrollToBottom();
    }, function (err) {
      showTyping(false);
      var res = global.Elizabeth.analyze(text);
      if (res) {
        pushDraftMessage(res, 'offline');
        global.EBUI.toast('AI 唔通（' + ((err && err.message) ? err.message : '未知錯誤')
          + '），改用離線食物庫估算。', 3200);
      } else {
        finish(offlineReply(text));
      }
      setSending(false);
      scrollToBottom();
    });
  }

  /* 「用 X 重試」：換 Provider 再送同一張相（大圖仲喺記憶體先得） */
  function retryWithProvider(pid, msgId) {
    if (state.busy) return;
    var msg = findMessage(msgId);
    if (!msg || !msg.photoFail) return;
    var srcId = msg.photoFail.srcMsgId;
    var pic = state.blobs[srcId];
    if (!pic) {
      global.EBUI.toast('原本張大相已經唔喺記憶體（例如重開過 App），請重新揀一次相。', 3200);
      return;
    }
    runVision(pic, msg.photoFail.text, pid, srcId);
  }

  /* 草稿卡「加入今日飲食」→ Nutrition.addFood 寫入 elizabeth.diet.YYYY-MM-DD */
  function addDraftToDiet(msgId) {
    var msg = findMessage(msgId);
    if (!msg || !msg.draft || msg.draft.added) return;
    var d = msg.draft;
    var name = String(d.name || '').trim() || '未命名食物';

    var added = null;
    if (global.Nutrition && global.Nutrition.addFood) {
      added = global.Nutrition.addFood({
        name: name,
        kcal: numOf(d.kcal),
        protein: numOf(d.protein),
        fat: numOf(d.fat),
        carbs: numOf(d.carbs),
        tag: d.tag || '',
        comment: d.comment || ''
      }, (d.src === 'offline') ? 'offline' : 'ai');
    }
    if (!added) {
      global.EBUI.toast('寫唔到入今日飲食紀錄（儲存空間可能爆咗）。', 3200);
      return;
    }

    d.added = true;
    persistChat();
    renderAll();
    global.EBUI.toast((d.comment ? d.comment + '　' : '') + '已加入今日飲食。', 3200);
  }

  function dropDraft(msgId) {
    var msg = findMessage(msgId);
    if (!msg || !msg.draft || msg.draft.added) return;
    delete msg.draft;
    persistChat();
    renderAll();
    global.EBUI.toast('唔要就唔要，冇入帳。');
  }

  /* ---------------- 對話紀錄上的事件（草稿卡／重試掣） ---------------- */
  function draftCardOf(node) {
    if (!node || !node.closest) return null;
    var card = node.closest('[data-draft]');
    if (!card) return null;
    return findMessage(card.getAttribute('data-draft'));
  }

  function onLogInput(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var field = t.getAttribute('data-draft-field');
    if (!field) return;
    var msg = draftCardOf(t);
    if (!msg || !msg.draft || msg.draft.added) return;
    if (field === 'name') msg.draft.name = String(t.value || '').trim().slice(0, 60);
    else msg.draft[field] = numOf(t.value);
  }

  /* 離開輸入格（change）時存一次，重開都見到改過嘅數字 */
  function onLogChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute || !t.getAttribute('data-draft-field')) return;
    persistChat();
  }

  function onLogClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var addBtn = t.closest('[data-draft-add]');
    if (addBtn) { addDraftToDiet(addBtn.getAttribute('data-draft-add')); return; }

    var dropBtn = t.closest('[data-draft-drop]');
    if (dropBtn) { dropDraft(dropBtn.getAttribute('data-draft-drop')); return; }

    var textBtn = t.closest('[data-photo-retry-text]');
    if (textBtn) { retryAsText(textBtn.getAttribute('data-photo-retry-text')); return; }

    var provBtn = t.closest('[data-photo-retry-provider]');
    if (provBtn) {
      retryWithProvider(provBtn.getAttribute('data-photo-retry-provider'), provBtn.getAttribute('data-photo-msg'));
      return;
    }

    if (t.closest('[data-open-settings]')) {
      if (global.Settings) global.Settings.open();
      return;
    }
  }

  function onPreviewClick(e) {
    var t = e.target;
    if (!t || !t.closest || !t.closest('#chat-preview-clear')) return;
    state.photo = null;
    renderPreview();
    global.EBUI.toast('已移除相片。');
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
    els.preview = $('chat-preview');
    els.cameraBtn = $('chat-camera-btn');
    els.albumBtn = $('chat-album-btn');
    els.cameraInput = $('chat-camera-input');
    els.albumInput = $('chat-album-input');

    state.messages = global.EBStorage.getChat();
    renderChips();
    renderAll();
    renderPreview();

    /* 第一次開 App：Elizabeth 打招呼（會儲存，之後再開都見到） */
    if (!state.messages.length) {
      appendMessage(pushMessage('ai', global.Elizabeth.chatHello()));
    }

    /* 影相／揀相 */
    if (els.cameraBtn && els.cameraInput) {
      els.cameraBtn.addEventListener('click', function () { els.cameraInput.click(); });
      els.cameraInput.addEventListener('change', function () { onPickFile(els.cameraInput); });
    }
    if (els.albumBtn && els.albumInput) {
      els.albumBtn.addEventListener('click', function () { els.albumInput.click(); });
      els.albumInput.addEventListener('change', function () { onPickFile(els.albumInput); });
    }
    if (els.preview) els.preview.addEventListener('click', onPreviewClick);

    /* 草稿卡／重試掣（事件委派） */
    if (els.log) {
      els.log.addEventListener('click', onLogClick);
      els.log.addEventListener('input', onLogInput);
      els.log.addEventListener('change', onLogChange);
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
