/* ============================================================
   guide.js — 動作教學彈窗（全域：EBGuide）
   圖片處理：用 new Image() 預載，先試 exercises/<id>.gif，
   唔得就試 .png，兩樣都冇就顯示復古佔位框（寫明所需檔名）。
   絕對唔會出現破圖圖示。
   ============================================================ */
(function (global) {
  'use strict';

  var modal = null;
  var mediaBox = null;
  var currentId = null;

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
    title.textContent = compact ? '未有圖片' : '教學圖預留區';
    box.appendChild(title);

    var file = document.createElement('div');
    file.className = 'gp-file';
    file.textContent = global.EBExercises.mediaName(ex);
    box.appendChild(file);

    if (!compact) {
      var hint = document.createElement('p');
      hint.className = 'gp-hint';
      hint.textContent = '將 GIF 或者 PNG 放入 exercises/ 資料夾，就會自動顯示。';
      box.appendChild(hint);
    }
    return box;
  }

  /* ---------------- 填圖片／佔位框 ----------------
     box：容器元素；ex：動作資料（或 id）；compact：細版佔位框 */
  function fillMedia(box, ex, compact) {
    var target = (typeof ex === 'string') ? global.EBExercises.byId(ex) : ex;
    if (!box) return;
    box.innerHTML = '';
    if (!target) return;

    var cands = global.EBExercises.candidates(target);
    if (!cands.length) {
      box.appendChild(placeholder(target, compact));
      return;
    }

    var index = 0;
    var settled = false;

    function attempt() {
      if (settled) return;
      if (index >= cands.length) {
        settled = true;
        box.innerHTML = '';
        box.appendChild(placeholder(target, compact));
        return;
      }
      var url = cands[index];
      index += 1;
      var img = new Image();
      img.onload = function () {
        if (settled) return;
        settled = true;
        img.className = 'guide-img';
        img.alt = target.name + ' 教學示範';
        box.innerHTML = '';
        box.appendChild(img);
      };
      img.onerror = function () {
        attempt();
      };
      img.src = url;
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
    setText('guide-file', global.EBExercises.mediaName(ex));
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
