/* ============================================================
   guide.js — 動作教學彈窗（全域：EBGuide）
   媒體來源：本機 exercises/ 資料夾（教學彈窗同動作庫縮圖共用同一個 fillMedia）
     本機示範媒體只用一個基礎檔名（例如 glute-bridge），自動偵測次序：
       1. exercises/<id>.mp4，用 <video autoplay loop muted playsinline preload="metadata">
       2. exercises/<id>.gif
       3. exercises/<id>.webp
       4. exercises/<id>.jpg
       5. exercises/<id>.png
     圖片一律用 new Image() 預載，onload 成功先插入（唔會破圖）；
     預載成功（loadeddata / canplay）先插入影片；error 或逾時 → 試下一個格式；
     全部失敗 → 復古佔位框（寫明基礎檔名同可用格式），絕對唔會破圖或者黑色方格
   ============================================================ */
(function (global) {
  'use strict';

  var modal = null;
  var mediaBox = null;
  var currentId = null;

  /* 每個候選媒體嘅等待上限（毫秒）；逾時就當失敗，試下一個格式 */
  var VIDEO_TIMEOUT = 10000;
  var IMAGE_TIMEOUT = 8000;

  /* 分辨「邊一次 fillMedia」嘅 token：防止舊嘅未載完嘅媒體插入新內容 */
  var mediaSeq = 0;

  /* ---------------- 佔位框 ---------------- */
  function placeholder(ex, compact) {
    var box = document.createElement('div');
    box.className = 'guide-placeholder' + (compact ? ' compact' : '');

    var orn = document.createElement('div');
    orn.className = 'gp-orn';
    orn.textContent = '❖';
    box.appendChild(orn);

    var title = document.createElement('div');
    title.className = 'gp-title';
    title.textContent = compact ? '未有媒體' : '教學媒體預留區';
    box.appendChild(title);

    var file = document.createElement('div');
    file.className = 'gp-file';
    file.textContent = global.EBExercises.mediaName(ex);
    box.appendChild(file);

    if (!compact) {
      var hint = document.createElement('p');
      hint.className = 'gp-hint';
      hint.textContent = '將 exercises/' + global.EBExercises.mediaName(ex)
        + '.mp4 / .gif / .webp / .jpg / .png 其中一種放入 exercises/ 資料夾，就會自動顯示。';
      box.appendChild(hint);
    }
    return box;
  }

  /* ---------------- 媒體小工具 ---------------- */
  function discardVideo(video) {
    if (!video) return;
    try { video.pause(); } catch (e) { /* 唔理 */ }
    try {
      video.removeAttribute('src');
      video.load();
    } catch (e) { /* 唔理 */ }
  }

  function stopMedia(box) {
    if (!box) return;
    var vids = box.querySelectorAll('video');
    for (var i = 0; i < vids.length; i++) discardVideo(vids[i]);
  }

  /* ---------------- 填媒體：mp4 → gif → webp → jpg → png → 佔位框 ----------------
     box：容器元素；ex：動作資料（或 id）；compact：細版（縮圖／揀選清單） */
  function fillMedia(box, ex, compact) {
    var target = (typeof ex === 'string') ? global.EBExercises.byId(ex) : ex;
    if (!box) return;
    stopMedia(box);
    box.innerHTML = '';
    if (!target) {
      box.removeAttribute('data-media-token');
      return;
    }

    /* 本機 exercises/<id>：按次序試 mp4 → gif → webp → jpg → png，全部失敗就佔位框 */
    var cands = global.EBExercises.candidates(target);
    if (!cands.length) {
      box.appendChild(placeholder(target, compact));
      return;
    }

    mediaSeq += 1;
    var token = 'eb-media-' + mediaSeq;
    box.setAttribute('data-media-token', token);

    var index = 0;
    var settled = false;

    /* 換咗動作（容器已經有新 token）就唔可以再插入舊媒體 */
    function stale() {
      return box.getAttribute('data-media-token') !== token;
    }

    function finishWith(el) {
      if (settled || stale()) return;
      settled = true;
      box.innerHTML = '';
      box.appendChild(el);
    }

    function showPlaceholder() {
      if (settled || stale()) return;
      settled = true;
      box.innerHTML = '';
      box.appendChild(placeholder(target, compact));
    }

    /* 按次序試下一個候選格式；全部試完就佔位框 */
    function attempt() {
      if (settled || stale()) return;
      if (index >= cands.length) {
        showPlaceholder();
        return;
      }
      var cand = cands[index];
      index += 1;
      if (cand.kind === 'video') tryVideo(cand);
      else tryImage(cand);
    }

    /* 影片候選（mp4）：<video> 預載成功（loadeddata / canplay）先插入 */
    function tryVideo(cand) {
      var video = document.createElement('video');
      video.className = 'guide-video';
      video.autoplay = true;
      video.loop = true;
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('preload', 'metadata');
      video.setAttribute('aria-label', target.name + ' 教學示範');

      var timer = null;
      var handled = false;

      function cleanup() {
        if (timer) {
          global.clearTimeout(timer);
          timer = null;
        }
        video.removeEventListener('loadeddata', onReady);
        video.removeEventListener('canplay', onReady);
        video.removeEventListener('error', onFail);
      }

      function onReady() {
        if (handled) return;
        handled = true;
        cleanup();
        if (settled || stale()) {
          discardVideo(video);
          return;
        }
        finishWith(video);
        try {
          var p = video.play();
          if (p && p.catch) p.catch(function () { /* 自動播放被擋都仲有第一格 */ });
        } catch (e) { /* 唔理 */ }
      }

      function onFail() {
        if (handled) return;
        handled = true;
        cleanup();
        discardVideo(video);
        attempt();
      }

      video.addEventListener('loadeddata', onReady);
      video.addEventListener('canplay', onReady);
      video.addEventListener('error', onFail);

      /* 逾時都未載到就當失敗（避免一直 hold 住空白） */
      timer = global.setTimeout(function () {
        if (handled) return;
        onFail();
      }, VIDEO_TIMEOUT);

      video.src = cand.url;
      try { video.load(); } catch (e) { /* 唔理 */ }
    }

    /* 圖片候選（gif / webp / jpg / png）：new Image() 預載成功（onload）先插入，
       唔用 inline onerror，所以唔會出現破圖圖示 */
    function tryImage(cand) {
      var img = new global.Image();
      var timer = null;
      var handled = false;

      function cleanup() {
        if (timer) {
          global.clearTimeout(timer);
          timer = null;
        }
        img.onload = null;
        img.onerror = null;
      }

      function onReady() {
        if (handled) return;
        handled = true;
        cleanup();
        if (settled || stale()) return;
        img.className = 'guide-img';
        img.alt = target.name + ' 教學示範';
        img.setAttribute('decoding', 'async');
        img.setAttribute('draggable', 'false');
        finishWith(img);
      }

      function onFail() {
        if (handled) return;
        handled = true;
        cleanup();
        attempt();
      }

      img.onload = onReady;
      img.onerror = onFail;

      /* 逾時都未載到就當失敗 */
      timer = global.setTimeout(function () {
        if (handled) return;
        onFail();
      }, IMAGE_TIMEOUT);

      img.src = cand.url;
    }

    attempt();
  }

  /* ---------------- DOM 小工具 ---------------- */
  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text || '';
  }

  function setList(id, items, itemClass) {
    var el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = '';
    (items || []).forEach(function (text) {
      var li = document.createElement('li');
      li.className = itemClass;
      li.textContent = text;
      el.appendChild(li);
    });
  }

  function setChip(id, text, cls) {
    var el = document.getElementById(id);
    if (!el) return;
    if (!text) {
      el.textContent = '';
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.className = 'guide-tag' + (cls ? ' ' + cls : '');
    el.textContent = text;
  }

  /* ---------------- 內容 ---------------- */
  function render(ex) {
    var bodypart = global.EBExercises.labelOf(ex.bodypart);
    setText('guide-title', ex.name);
    setText('guide-bodypart', bodypart);
    setText('guide-equipment', ex.equipment);
    setText('guide-target', '目標肌群：' + ex.target);
    setChip('guide-knee', ex.kneeSafe ? '護膝友好' : '', 'knee');
    setText('guide-breath', ex.breathing);
    setList('guide-steps', ex.steps, 'guide-step');
    setList('guide-notes', ex.notes, 'guide-note');
  }

  /* ---------------- 開／關 ---------------- */
  function open(id) {
    var ex = global.EBExercises.byId(id);
    if (!ex) {
      console.warn('[EBGuide] 搵唔到動作：' + id);
      return;
    }
    if (!modal) modal = document.getElementById('guide-modal');
    if (!modal) return;

    currentId = ex.id;
    render(ex);
    fillMedia(mediaBox, ex, false);

    modal.classList.add('show');
    modal.removeAttribute('aria-hidden');
    document.body.classList.add('modal-open');
    var closeBtn = modal.querySelector('.modal-close');
    if (closeBtn && closeBtn.focus) {
      try { closeBtn.focus(); } catch (e) { /* 唔理 */ }
    }
  }

  function close() {
    if (!modal) return;
    /* 關彈窗就停片，慳電唔會背景繼續播；順手取消仲未載完嘅媒體 */
    if (mediaBox) {
      mediaBox.removeAttribute('data-media-token');
      var active = mediaBox.querySelector('video');
      if (active) {
        try { active.pause(); } catch (e) { /* 唔理 */ }
      }
    }
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('modal-open');
    currentId = null;
  }

  function isOpen() {
    return !!(modal && modal.classList.contains('show'));
  }

  function keydown(e) {
    if (e.key === 'Escape' && isOpen()) close();
  }

  function init() {
    modal = document.getElementById('guide-modal');
    if (!modal) return;
    mediaBox = document.getElementById('guide-media');

    modal.addEventListener('click', function (e) {
      var t = e.target;
      if (t === modal) { close(); return; }
      if (t.closest && t.closest('[data-guide-close]')) close();
    });
    document.addEventListener('keydown', keydown);
  }

  global.EBGuide = {
    init: init,
    open: open,
    close: close,
    isOpen: isOpen,
    fillMedia: fillMedia,
    placeholder: placeholder,
    current: function () { return currentId; }
  };
})(window);
