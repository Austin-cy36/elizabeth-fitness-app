/* ============================================================
   elizabeth.js — Elizabeth 角色：語錄庫 + 離線食物庫（四營養素）
   全域：window.Elizabeth
   tag：good（有蛋白質）/ junk（垃圾食物）/ carbs（碳水為主）
   每個食物都有 kcal / protein / fat / carbs（以「一份」估算）
   ============================================================ */
(function (global) {
  'use strict';

  /* ---------------- 離線食物庫（43 種） ----------------
     keys：用嚟比對你打嘅字（中英都得，全部細楷）
     kcal / protein / fat / carbs：以「一份」估算                      */
  var FOODS = [
    /* ---- 蛋白質類 ---- */
    { name: '雞胸肉 (150g)', kcal: 248, protein: 46, fat: 5, carbs: 0, tag: 'good', keys: ['雞胸', '雞胸肉', 'chicken breast', 'chicken'] },
    { name: '雞胸肉沙律', kcal: 420, protein: 46, fat: 12, carbs: 18, tag: 'good', keys: ['雞胸肉沙律', '雞胸沙律', '雞肉沙律', 'chicken salad'] },
    { name: '雞蛋 (2 隻)', kcal: 156, protein: 13, fat: 11, carbs: 1, tag: 'good', keys: ['雞蛋', '烚蛋', '炒蛋', '兩隻蛋', 'egg', 'eggs'] },
    { name: '三文魚 (150g)', kcal: 312, protein: 34, fat: 18, carbs: 0, tag: 'good', keys: ['三文魚', '鮭魚', 'salmon'] },
    { name: '牛肉 (150g)', kcal: 330, protein: 39, fat: 18, carbs: 0, tag: 'good', keys: ['牛肉', '牛扒', 'steak', 'beef'] },
    { name: '豬柳 (150g)', kcal: 220, protein: 33, fat: 9, carbs: 0, tag: 'good', keys: ['豬柳', '豬肉', 'pork', 'pork loin'] },
    { name: '蝦 (150g)', kcal: 150, protein: 30, fat: 2, carbs: 1, tag: 'good', keys: ['蝦', 'shrimp', 'prawn'] },
    { name: '豆腐 (200g)', kcal: 152, protein: 16, fat: 8, carbs: 5, tag: 'good', keys: ['豆腐', 'tofu'] },
    { name: '希臘乳酪 (150g)', kcal: 108, protein: 15, fat: 4, carbs: 6, tag: 'good', keys: ['希臘乳酪', '乳酪', 'greek yogurt', 'yogurt'] },
    { name: '乳清蛋白 (1 匙)', kcal: 120, protein: 24, fat: 2, carbs: 3, tag: 'good', keys: ['蛋白粉', '乳清', 'whey', 'protein shake'] },
    { name: '吞拿魚罐頭 (1 罐)', kcal: 130, protein: 28, fat: 1, carbs: 0, tag: 'good', keys: ['吞拿魚', '鮪魚', 'tuna'] },
    { name: '火雞胸 (120g)', kcal: 150, protein: 32, fat: 2, carbs: 0, tag: 'good', keys: ['火雞', 'turkey'] },
    { name: '牛油果 (半個)', kcal: 160, protein: 2, fat: 15, carbs: 9, tag: 'good', keys: ['牛油果', '酪梨', 'avocado'] },

    /* ---- 碳水 / 主食 ---- */
    { name: '白飯 (1 碗)', kcal: 205, protein: 4, fat: 0, carbs: 45, tag: 'carbs', keys: ['白飯', '一碗飯', '白米飯', 'rice'] },
    { name: '燕麥 / 麥皮 (1 碗)', kcal: 150, protein: 5, fat: 3, carbs: 27, tag: 'carbs', keys: ['燕麥', '麥皮', 'oats', 'oatmeal'] },
    { name: '全麥麵包 (2 片)', kcal: 160, protein: 8, fat: 2, carbs: 28, tag: 'carbs', keys: ['全麥包', '全麥麵包', '麥包', 'whole wheat'] },
    { name: '番薯 (1 條)', kcal: 130, protein: 2, fat: 0, carbs: 30, tag: 'carbs', keys: ['番薯', '地瓜', 'sweet potato'] },
    { name: '意粉 (1 碗)', kcal: 380, protein: 13, fat: 8, carbs: 62, tag: 'carbs', keys: ['意粉', '意大利粉', 'pasta', 'spaghetti'] },
    { name: '烏冬 (1 碗)', kcal: 320, protein: 10, fat: 3, carbs: 60, tag: 'carbs', keys: ['烏冬', 'udon'] },
    { name: '三文治 (1 份)', kcal: 280, protein: 12, fat: 10, carbs: 35, tag: 'carbs', keys: ['三文治', '三明治', 'sandwich'] },
    { name: '壽司 (6 件)', kcal: 300, protein: 15, fat: 5, carbs: 48, tag: 'carbs', keys: ['壽司', 'sushi'] },
    { name: '拉麵 (1 碗)', kcal: 600, protein: 25, fat: 22, carbs: 70, tag: 'carbs', keys: ['拉麵', 'ramen'] },
    { name: '炒飯 (1 碟)', kcal: 620, protein: 15, fat: 22, carbs: 85, tag: 'carbs', keys: ['炒飯', 'fried rice'] },

    /* ---- 蔬果 ---- */
    { name: '香蕉 (1 隻)', kcal: 105, protein: 1, fat: 0, carbs: 27, tag: 'carbs', keys: ['香蕉', 'banana'] },
    { name: '蘋果 (1 個)', kcal: 95, protein: 0, fat: 0, carbs: 25, tag: 'carbs', keys: ['蘋果', 'apple'] },
    { name: '西蘭花 (1 碗)', kcal: 55, protein: 4, fat: 1, carbs: 11, tag: 'carbs', keys: ['西蘭花', 'broccoli'] },
    { name: '蔬菜 / 菜 (1 碗)', kcal: 60, protein: 3, fat: 1, carbs: 12, tag: 'carbs', keys: ['蔬菜', '沙律菜', '青菜', '菜心', 'vegetable', 'veggie'] },

    /* ---- 垃圾食物 ---- */
    { name: '麥當勞大麥克', kcal: 563, protein: 25, fat: 33, carbs: 45, tag: 'junk', keys: ['大麥克', 'big mac', '麥當勞'] },
    { name: '薯條 (中)', kcal: 337, protein: 4, fat: 17, carbs: 42, tag: 'junk', keys: ['薯條', 'fries'] },
    { name: '炸雞 (2 件)', kcal: 480, protein: 28, fat: 28, carbs: 26, tag: 'junk', keys: ['炸雞', 'fried chicken', 'kfc'] },
    { name: '漢堡包 (1 個)', kcal: 350, protein: 17, fat: 17, carbs: 33, tag: 'junk', keys: ['漢堡', 'burger'] },
    { name: '披薩 (1 塊)', kcal: 285, protein: 12, fat: 10, carbs: 36, tag: 'junk', keys: ['披薩', '薄餅', 'pizza'] },
    { name: '珍珠奶茶 (1 杯)', kcal: 520, protein: 4, fat: 20, carbs: 80, tag: 'junk', keys: ['珍珠奶茶', '珍奶', '波霸', 'bubble tea', 'boba'] },
    { name: '可樂 (330ml)', kcal: 139, protein: 0, fat: 0, carbs: 35, tag: 'junk', keys: ['可樂', '汽水', 'coke', 'cola', 'soda'] },
    { name: '薯片 (1 包)', kcal: 274, protein: 3, fat: 18, carbs: 26, tag: 'junk', keys: ['薯片', 'chips'] },
    { name: '泡麵 / 公仔麵', kcal: 450, protein: 10, fat: 18, carbs: 60, tag: 'junk', keys: ['泡麵', '即食麵', '公仔麵', 'instant noodle'] },
    { name: '蛋糕 (1 件)', kcal: 350, protein: 5, fat: 18, carbs: 45, tag: 'junk', keys: ['蛋糕', 'cake'] },
    { name: '甜甜圈 (1 個)', kcal: 260, protein: 3, fat: 15, carbs: 31, tag: 'junk', keys: ['甜甜圈', '冬甩', 'donut', 'doughnut'] },
    { name: '菠蘿包 (1 個)', kcal: 320, protein: 6, fat: 14, carbs: 45, tag: 'junk', keys: ['菠蘿包', '菠蘿油', 'pineapple bun'] },
    { name: '叉燒飯 (1 碟)', kcal: 750, protein: 30, fat: 26, carbs: 95, tag: 'junk', keys: ['叉燒飯', '燒味飯', '燒肉飯'] },
    { name: '咖喱魚蛋 (1 份)', kcal: 300, protein: 10, fat: 18, carbs: 25, tag: 'junk', keys: ['魚蛋', '咖喱魚蛋', 'curry fish ball'] },
    { name: '雪糕 (1 杯)', kcal: 200, protein: 4, fat: 11, carbs: 23, tag: 'junk', keys: ['雪糕', '冰淇淋', 'ice cream'] },
    { name: '啤酒 (1 罐)', kcal: 150, protein: 1, fat: 0, carbs: 13, tag: 'junk', keys: ['啤酒', 'beer'] }
  ];
  /* ---------------- Elizabeth 語錄庫 ----------------
     語氣：禮貌、溫柔、細心、聰明、少少機智同好奇心、帶少少書卷氣；
     好奇會追問、緊張時句子變短、唔用粗口；
     偶爾用「常數與變數」「裂縫」「哥倫比亞」做比喻。            */
  var LINES = {
    greeting: [
      '早晨。今日嘅第一餐，準備好未？',
      '你嚟咗。我啱啱望住窗外嘅雲，諗起你今日嘅目標。',
      '又見面喇。常數與變數——你嘅決心係常數，定係變數呢？',
      '我喺度。今日想食得舒服，定係食得聰明？'
    ],
    empty: [
      '今日仲未有任何紀錄。係未食，定係未寫落嚟？',
      '空白嘅一頁。唔緊要，由下一餐開始記。',
      '我未見到任何飲食紀錄。你係咪忙到連食都唔記得？'
    ],
    good: [
      '呢一餐揀得好。蛋白質夠，肌肉會記住。',
      '唔錯。呢種就係我講嘅穩陣選擇。',
      '好。你今日嘅變數，開始向善嘅方向走。',
      '食得聰明。多謝你聽我講。'
    ],
    junk: [
      '呢一餐……我唔會話你。只係下次，可以換一個冇咁甜嘅選擇？',
      '嗯，我見到喇。裂縫出現嘅時候，通常都係由一包薯條開始。',
      '你食得開心就好。不過聽日我哋要一齊補返數，好唔好？',
      '呢啲嘢好容易令人忘記原本嘅目標。我提一提你，就係咁。'
    ],
    carbs: [
      '主食有食，好事。要唔要配返一份蛋白質？',
      '碳水唔係敵人，份量先係。',
      '呢餐偏碳水多啲。加隻蛋或者一塊豆腐，就平衡啲。'
    ],
    unknown: [
      '你講嘅嘢我有啲唔肯定。不如你自己填返個數字？',
      '我認唔到呢樣食物。可以幫我寫得具體啲，或者直接改數字？',
      '嗯……我嘅筆記本冇呢一項。你手動填返，好嗎？'
    ],
    over: [
      '今日嘅熱量已經過咗目標。唔緊要，唔好怪自己；下一餐食輕啲，我陪你。',
      '超出咗少少。常數與變數，今日嘅變數係熱量。飲多啲水，好嗎？',
      '過咗目標喇。我唔會生氣，但我會提你：今晚清淡啲。'
    ],
    restStart: [
      '休息一陣。深呼吸，飲啖水，我喺度等你。',
      '組間休息開始。唔使急，準備好再嚟。',
      '唞下先。心跳慢返落嚟，再望下一次。'
    ],
    restDone: [
      '時間到喇。準備好未？慢慢嚟，但係要開始。',
      '休息完。你仲有力氣嘅，我知道。',
      '好啦，返嚟喇。下一組，我陪住你。'
    ],
    allDone: [
      '今日全部完成。好好休息，你值得嘅。',
      '做完喇。我望住你由第一組行到最後一組，真係好。',
      '收工。記得補充蛋白質，仲有——今晚早啲瞓。'
    ],
    restDay: [
      '今日係休息日。行下、拉下筋，讓身體修復。',
      '休息都係訓練嘅一部分。唔使內疚。',
      '今日唔使舉鐵。你嘅肌肉正在偷偷變強。'
    ],
    menuSwitch: [
      '好，我幫你換咗菜單。記得右膝內側——跳躍同深蹲衝擊，我哋都唔會做。',
      '揀咗第二套？可以。安全第一，動作第二。',
      '換好喇。動作要慢慢做，唔好同自己鬥快。'
    ],
    menuSkip: [
      '跳過今日？好。休息一日唔係罪，聽日再見。',
      '明白，今日休息。我幫你記住，聽日再提你。',
      '好，休息。不過連續幾日都跳過，我會開始擔心你嘅臀肌。'
    ],
    backToToday: [
      '返到今日喇。過去嘅留喺裂縫另一邊，我哋望前面。',
      '睇完舊日子？好，返今日。',
      '今日嘅問題，只有今日可以答。'
    ],
    pastDay: [
      '我幫你翻返呢一日嘅紀錄。數字係當時嘅你填嘅，我唔會改。',
      '過去嘅一日。想補記啲嘢？',
      '呢日嘅紀錄喺度。慢慢睇。'
    ],
    chatHello: [
      '你嚟喇。想傾計、想問食咩、想講下今日練咗幾多，都得。',
      '我喺度。有咩想問？唔知食咩就講「今晚食咩好」。',
      '今日過成點？我鍾意聽你講。'
    ],
    chatOffline: [
      '我而家離線（或者你未填 API Key），只可以講幾句。想我正常陪你，去 ⚙ 填返個 Key 好嗎？',
      '離線模式。我手上只得一本食物筆記，答得慢啲、笨啲。',
      '冇 Key，我嘅思緒比較散。你填返個 Key，我會清晰好多。'
    ],
    picker: [
      '想加多幾個動作？可以。慢慢揀，我陪你。',
      '既定菜單以外，仲有好多選擇。你想練邊一部分？'
    ],
    duplicate: [
      '呢個動作今日已經喺菜單入面喇。想加組嘅話，用「＋ 加一組」。',
      '佢已經喺你今日嘅菜單入面。唔使加兩次。'
    ],
    libraryEmpty: [
      '我嘅圖書館搵唔到相符嘅動作。換個關鍵字試下？',
      '嗯……冇符合嘅動作。試下用部位名，例如「臀」或者「肩」。'
    ],
    goalSaved: [
      '目標更新咗。數字係你嘅地圖，唔係枷鎖。',
      '收到，新目標記低咗。'
    ]
  };

  function pick(list) {
    if (!list || !list.length) return '';
    return list[Math.floor(Math.random() * list.length)];
  }

  /* 把 %s 換成名字（例如動作名） */
  function pickWith(list, name) {
    return pick(list).replace(/%s/g, name || '');
  }

  function commentFor(tag) {
    if (tag === 'junk') return pick(LINES.junk);
    if (tag === 'good') return pick(LINES.good);
    if (tag === 'carbs') return pick(LINES.carbs);
    return pick(LINES.unknown);
  }
  /* ---------------- 食物分析（離線）
     1. 逐個食物比對有冇出現關鍵字
     2. 長 keyword 優先（「雞胸肉沙律」唔會被拆做「雞胸」）
     3. 已配對嘅字串遮蓋成「|」，避免重複計算
     認唔到就回傳 null                                            */
  function analyze(text) {
    if (!text) return null;
    var working = String(text).toLowerCase();
    var matches = [];

    FOODS.forEach(function (food) {
      var hit = null;
      for (var i = 0; i < food.keys.length; i++) {
        var key = food.keys[i].toLowerCase();
        if (working.indexOf(key) !== -1) { hit = key; break; }
      }
      if (hit !== null) matches.push({ food: food, key: hit });
    });

    if (!matches.length) return null;

    matches.sort(function (a, b) { return b.key.length - a.key.length; });

    var picked = [];
    matches.forEach(function (m) {
      if (working.indexOf(m.key) === -1) return;
      picked.push(m.food);
      working = working.split(m.key).join('|');
    });

    if (!picked.length) return null;

    var kcal = 0, protein = 0, fat = 0, carbs = 0, names = [], worst = 'good';
    picked.forEach(function (food) {
      kcal += food.kcal;
      protein += food.protein;
      fat += food.fat;
      carbs += food.carbs;
      names.push(food.name);
      if (food.tag === 'junk') worst = 'junk';
      else if (food.tag === 'carbs' && worst !== 'junk') worst = 'carbs';
    });

    return {
      name: names.join(' + '),
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      fat: Math.round(fat),
      carbs: Math.round(carbs),
      tag: worst,
      comment: commentFor(worst)
    };
  }
  /* ---------------- 離線餐單建議 ----------------
     冇 API Key / AI 唔通時用：由食物庫揀蛋白質 + 主食 + 菜，
     盡量貼近「仲可以食」嘅四項額度。
     remain：{ kcal, protein, fat, carbs }（可以係 null）          */
  function suggestMeal(remain) {
    var budget = remain && isFinite(remain.kcal) && remain.kcal > 0
      ? Math.min(Math.round(remain.kcal), 900)
      : 600;
    var need = remain && isFinite(remain.protein) && remain.protein > 0
      ? Math.min(Math.round(remain.protein), 55)
      : 40;

    var picked = [];
    var kcal = 0, protein = 0, fat = 0, carbs = 0;

    function take(food) {
      picked.push(food);
      kcal += food.kcal;
      protein += food.protein;
      fat += food.fat;
      carbs += food.carbs;
    }

    /* 1) 蛋白質：按蛋白質由高至低，揀第一樣放得落預算嘅 */
    var proteins = FOODS.filter(function (f) { return f.tag === 'good'; });
    var byProtein = proteins.slice().sort(function (a, b) { return b.protein - a.protein; });

    var i, first = null;
    for (i = 0; i < byProtein.length; i++) {
      if (byProtein[i].kcal <= budget) { first = byProtein[i]; break; }
    }
    if (!first) {
      first = proteins.slice().sort(function (a, b) { return a.kcal - b.kcal; })[0];
    }
    if (first) take(first);

    /* 2) 蛋白質未夠目標 → 加多一份（如果仲有位） */
    if (protein < need) {
      for (i = 0; i < byProtein.length; i++) {
        if (byProtein[i] === first) continue;
        if (kcal + byProtein[i].kcal <= budget) { take(byProtein[i]); break; }
      }
    }

    /* 3) 主食（碳水）：揀放得落、熱量較低嘅一樣 */
    var mains = FOODS.filter(function (f) { return f.tag === 'carbs' && f.kcal >= 120; })
      .sort(function (a, b) { return a.kcal - b.kcal; });
    for (i = 0; i < mains.length; i++) {
      if (kcal + mains[i].kcal <= budget) { take(mains[i]); break; }
    }

    /* 4) 蔬菜 */
    var veg = FOODS.filter(function (f) { return f.name.indexOf('西蘭花') === 0 || f.name.indexOf('蔬菜') === 0; });
    for (i = 0; i < veg.length; i++) {
      if (kcal + veg[i].kcal <= budget) { take(veg[i]); break; }
    }

    var lines = ['冇 Key 我都照答你——呢一餐大約咁食：'];
    picked.forEach(function (f) {
      lines.push('• ' + f.name + ' — ' + f.kcal + ' kcal / 蛋白質 ' + f.protein + 'g / 脂肪 '
        + f.fat + 'g / 碳水 ' + f.carbs + 'g');
    });
    lines.push('合計：約 ' + Math.round(kcal) + ' kcal / 蛋白質 ' + Math.round(protein)
      + 'g / 脂肪 ' + Math.round(fat) + 'g / 碳水 ' + Math.round(carbs) + 'g');

    if (kcal > budget) {
      lines.push('（預算唔夠，我已經揀最少嘅份量。真係唔夠就食半份，但蛋白質唔好減。）');
    } else if (protein < need) {
      lines.push('蛋白質仲差少少，可以加多隻蛋或者一匙蛋白粉。');
    }
    lines.push('（離線模式，數字係食物庫估算。想我度身訂造就去 ⚙ 填返 API Key。）');

    return {
      text: lines.join('\n'),
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      fat: Math.round(fat),
      carbs: Math.round(carbs)
    };
  }
  global.Elizabeth = {
    analyze: analyze,
    commentFor: commentFor,
    pick: pick,
    pickWith: pickWith,
    greeting: function () { return pick(LINES.greeting); },
    emptyDiet: function () { return pick(LINES.empty); },
    unknownFood: function () { return pick(LINES.unknown); },
    over: function () { return pick(LINES.over); },
    restStart: function () { return pick(LINES.restStart); },
    restDone: function () { return pick(LINES.restDone); },
    allDone: function () { return pick(LINES.allDone); },
    restDay: function () { return pick(LINES.restDay); },
    menuSwitch: function () { return pick(LINES.menuSwitch); },
    menuSkip: function () { return pick(LINES.menuSkip); },
    backToToday: function () { return pick(LINES.backToToday); },
    pastDay: function () { return pick(LINES.pastDay); },
    chatHello: function () { return pick(LINES.chatHello); },
    chatOffline: function () { return pick(LINES.chatOffline); },
    pickerHint: function () { return pick(LINES.picker); },
    duplicate: function () { return pick(LINES.duplicate); },
    libraryEmpty: function () { return pick(LINES.libraryEmpty); },
    goalSaved: function () { return pick(LINES.goalSaved); },
    addedExercise: function (name) {
      return pickWith([
        '已加入「%s」。重量同次數你自己改，我會睇住。',
        '「%s」加咗喇。慢慢嚟，做完整嘅幅度。'
      ], name);
    },
    removedExercise: function (name) {
      return pickWith([
        '「%s」移除咗。如果係因為痛，記得同我講。',
        '好，我幫你拎走咗「%s」。'
      ], name);
    },
    pwaHint: function () {
      return pick(['搞掂，而家離線都用到我，記得將我加到主螢幕。']);
    },
    suggestMeal: suggestMeal,
    foodCount: FOODS.length
  };
})(window);
