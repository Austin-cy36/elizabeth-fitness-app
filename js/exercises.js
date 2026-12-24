/* ============================================================
   exercises.js — 動作庫資料（全域：EBExercises）
   48 個動作：胸 7 / 背 8 / 膊 8 / 手 8 / 腿臀核心 13 / 伸展 4
   每個動作示範媒體只用一個基礎檔名（例如 glute-bridge），
   格式按次序自動試：exercises/<id>.mp4 → .gif → .webp → .jpg → .png
   全部都冇就顯示復古佔位框（唔會破圖）。
   ============================================================ */
(function (global) {
  'use strict';

  var BODYPARTS = [
    { key: 'all', label: '全部' },
    { key: 'chest', label: '胸' },
    { key: 'back', label: '背' },
    { key: 'shoulder', label: '膊' },
    { key: 'arm', label: '手' },
    { key: 'legs', label: '腿臀核心' },
    { key: 'stretch', label: '伸展' }
  ];

  var BODYPART_LABEL = {
    chest: '胸', back: '背', shoulder: '膊', arm: '手', legs: '腿臀核心', stretch: '伸展'
  };

  /* 自選動作嘅預設組數：[重量kg, 次數（或秒數）] */
  var DEFAULT_SETS = {
    chest: [[0, 10], [0, 10], [0, 10]],
    back: [[0, 10], [0, 10], [0, 10]],
    shoulder: [[0, 10], [0, 10], [0, 10]],
    arm: [[0, 10], [0, 10], [0, 10]],
    legs: [[0, 12], [0, 12], [0, 12]],
    stretch: [[0, 30], [0, 30]]
  };

  var EXERCISES = [
    /* ================= 胸 chest（7） ================= */
    {
      id: 'dumbbell-bench-press',
      name: '啞鈴臥推',
      bodypart: 'chest',
      target: '胸大肌 · 三頭肌 · 前三角',
      equipment: '平凳 + 啞鈴',
      kneeSafe: false,
      steps: [
        '平躺喺凳上面，雙腳踩實地面，肩胛微微收後收落。',
        '手肘同身體約 45 度，慢慢落 3 秒，啞鈴落到胸口兩側。',
        '呼氣推返起，頂點手腕保持中立，唔好鎖死手肘。'
      ],
      breathing: '落嘅時候吸氣，推起時呼氣；每組留 1 至 2 下餘力。',
      notes: [
        '手肘外開成 90 度好易令肩前側痛，保持約 45 度。',
        '落太快用胸口反彈等於借力，要慢落快上。',
        '臀部要貼實凳，唔好拱腰。'
      ],
      aliases: ['dumbbell bench press', '臥推', '推胸', 'bench press', '啞鈴推胸']
    },
    {
      id: 'incline-dumbbell-press',
      name: '上斜啞鈴推',
      bodypart: 'chest',
      target: '上胸 · 前三角 · 三頭肌',
      equipment: '上斜凳（30 至 45 度）+ 啞鈴',
      kneeSafe: false,
      steps: [
        '凳較到 30 至 45 度，坐好，背脊貼實凳背。',
        '啞鈴由鎖骨水平慢慢落，手肘保持約 45 度。',
        '呼氣向上推，頂點兩隻啞鈴靠近但唔好相撞。'
      ],
      breathing: '落吸推呼，全程唔好憋氣。',
      notes: [
        '角度太斜會變咗做肩推，30 至 45 度就夠。',
        '落嘅時候唔好低過鎖骨太多，減少肩關節壓力。',
        '膊頭有響聲或者痛，即刻停。'
      ],
      aliases: ['incline press', '上斜推胸', '上胸', 'incline dumbbell']
    },
    {
      id: 'dumbbell-fly',
      name: '啞鈴飛鳥',
      bodypart: 'chest',
      target: '胸大肌（伸展同收縮）',
      equipment: '平凳 + 啞鈴（輕重量）',
      kneeSafe: false,
      steps: [
        '平躺，雙手舉起喺胸口上方，手肘微彎固定。',
        '手臂好似抱樹咁慢慢打開，去到胸口有拉扯感就停。',
        '用胸肌發力夾返埋，頂點唔好撞埋一齊。'
      ],
      breathing: '打開時吸氣，夾返埋時呼氣。',
      notes: [
        '手肘角度全程唔變，唔好變成彎舉。',
        '用輕重量，呢個動作唔係鬥重。',
        '肩膀保持自然，唔好刻意向下壓。'
      ],
      aliases: ['fly', '飛鳥', '夾胸', 'chest fly', '啞鈴夾胸']
    },
    {
      id: 'cable-crossover',
      name: '繩索夾胸',
      bodypart: 'chest',
      target: '胸大肌 · 前三角',
      equipment: '龍門架繩索',
      kneeSafe: false,
      steps: [
        '兩邊繩索較到胸口高度，一前一後站穩。',
        '手肘微彎，雙手由兩側畫弧線夾到身前。',
        '夾到最窄停一秒，再慢慢打開返原位。'
      ],
      breathing: '夾嘅時候呼氣，打開時吸氣。',
      notes: [
        '身體微微前傾就夠，唔好靠腰前後搖。',
        '重量寧願輕，重點係感受胸肌收縮。',
        '打開唔好過頭，避免肩膀被拉扯。'
      ],
      aliases: ['crossover', '繩索夾胸', 'cable fly', '龍門架夾胸']
    },
    {
      id: 'push-up',
      name: '標準掌上壓',
      bodypart: 'chest',
      target: '胸 · 三頭肌 · 核心',
      equipment: '徒手（地板）',
      kneeSafe: false,
      steps: [
        '手掌略闊過肩，身體由頭到腳成一直線。',
        '慢慢落到胸口接近地面，手肘約 45 度。',
        '推返上去，全程收腹夾臀，唔好塌腰。'
      ],
      breathing: '落吸上呼。',
      notes: [
        '做唔到就做上斜掌上壓或者跪姿版本。',
        '腰唔好塌，臀部唔好翹起。',
        '手腕痛可以握住啞鈴做。'
      ],
      aliases: ['pushup', 'push up', '掌上壓', '伏地挺身', '俯臥撐']
    },
    {
      id: 'incline-push-up',
      name: '上斜掌上壓',
      bodypart: 'chest',
      target: '胸（上胸） · 三頭肌',
      equipment: '穩陣嘅凳或者枱邊',
      kneeSafe: false,
      steps: [
        '雙手撐住凳邊或者枱邊，略闊過肩。',
        '身體由頭到腳成一直線，雙腳向後。',
        '慢慢落，胸口接近邊緣，再推返上去。'
      ],
      breathing: '落吸上呼。',
      notes: [
        '支撑物越矮越難，可以由高枱開始。',
        '唔好塌腰，收腹夾臀。',
        '推嘅時候唔好聳肩。'
      ],
      aliases: ['incline push up', '上斜掌上壓', '靠凳掌上壓']
    },
    {
      id: 'chest-press-machine',
      name: '坐姿器械推胸',
      bodypart: 'chest',
      target: '胸大肌 · 三頭肌',
      equipment: '坐姿推胸機',
      kneeSafe: false,
      steps: [
        '坐好，背脊貼實椅背，握柄大約喺胸口水平。',
        '呼氣推出，手臂伸直但唔好鎖死。',
        '慢慢收返原位，感受胸口被拉開。'
      ],
      breathing: '推呼收吸。',
      notes: [
        '椅背要較到握柄同胸口中間水平。',
        '手肘唔好完全外開。',
        '慢慢控制，唔好俾重量彈返。'
      ],
      aliases: ['machine chest press', '器械推胸', '推胸機', 'chest press machine']
    },
    /* ================= 背 back（8） ================= */
    {
      id: 'lat-pulldown',
      name: '滑輪下拉',
      bodypart: 'back',
      target: '背闊肌 · 二頭肌 · 中背',
      equipment: '滑輪下拉機（長槓）',
      kneeSafe: false,
      steps: [
        '坐好，大腿頂住軟墊，雙手略闊過肩握槓。',
        '肩胛先向下沉，再用背闊肌將槓拉向上胸口。',
        '慢慢放返上去，手臂伸直但唔好聳肩。'
      ],
      breathing: '拉落嚟時呼氣，放返上去時吸氣。',
      notes: [
        '身體只可以輕微後傾，唔好用力向後仰借力。',
        '想像手肘插向自己腰側，唔好淨係用手拉。',
        '唔好拉到頸後面。'
      ],
      aliases: ['lat pulldown', '下拉', '高位下拉', 'pulldown']
    },
    {
      id: 'one-arm-dumbbell-row',
      name: '單臂啞鈴划船',
      bodypart: 'back',
      target: '背闊肌 · 中斜方肌 · 二頭肌',
      equipment: '平凳 + 啞鈴',
      kneeSafe: false,
      steps: [
        '一隻手一隻膝撐住凳，背脊保持平直。',
        '手肘貼近身體，將啞鈴拉向腰側。',
        '頂點夾實肩胛一秒，慢慢放低。'
      ],
      breathing: '拉起呼氣，放低吸氣。',
      notes: [
        '唔好用腰扭動借力，軀幹保持穩定。',
        '拉起時唔好聳肩。',
        '重量太重就會開始轉腰，寧願輕啲做靚姿勢。'
      ],
      aliases: ['dumbbell row', '單臂划船', '啞鈴划船', '單手划船']
    },
    {
      id: 'seated-cable-row',
      name: '坐姿繩索划船',
      bodypart: 'back',
      target: '中背 · 背闊肌 · 二頭肌',
      equipment: '龍門架（V 柄）+ 矮凳',
      kneeSafe: false,
      steps: [
        '坐低，雙腳踩實腳踏，膝蓋微彎，腰背挺直。',
        '手肘貼身向後拉，握柄拉到肚臍附近。',
        '夾實肩胛，慢慢伸返手臂。'
      ],
      breathing: '拉呼放吸。',
      notes: [
        '腰唔好前後搖，用背肌唔係用腰。',
        '唔好聳肩或者縮頸。',
        '回程唔好完全放鬆，保持少少張力。'
      ],
      aliases: ['cable row', '坐姿划船', '繩索划船', 'seated row']
    },
    {
      id: 'barbell-bent-over-row',
      name: '槓鈴俯身划船',
      bodypart: 'back',
      target: '背闊肌 · 中背 · 豎脊肌',
      equipment: '槓鈴',
      kneeSafe: false,
      steps: [
        '雙腳與肩同闊，髖部摺向前，背脊保持平直約 45 度。',
        '槓鈴貼住大腿慢慢向上拉向下腹。',
        '頂點停一秒，慢慢放低返。'
      ],
      breathing: '拉起呼氣，放低吸氣。',
      notes: [
        '腰背一定要平，開始彎腰就即刻停。',
        '重量太重會令下背痛，寧願輕啲。',
        '膝蓋微彎，唔好鎖死。'
      ],
      aliases: ['barbell row', '槓鈴划船', '俯身划船']
    },
    {
      id: 'chest-supported-dumbbell-row',
      name: '上斜凳支撐啞鈴划船',
      bodypart: 'back',
      target: '中背 · 背闊肌',
      equipment: '上斜凳（30 至 45 度）+ 啞鈴',
      kneeSafe: false,
      steps: [
        '胸口趴喺上斜凳，雙腳踩地，雙手各拎一個啞鈴。',
        '手肘向後拉，啞鈴拉向腰側。',
        '夾實肩胛，慢慢放低返。'
      ],
      breathing: '拉呼放吸。',
      notes: [
        '胸口有凳支撐，下背壓力細好多，係最穩陣嘅划船。',
        '唔好用力抬頭。',
        '放低時保持背部張力，唔好完全鬆。'
      ],
      aliases: ['chest supported row', '支撐划船', '上斜划船', '胸部支撐划船']
    },
    {
      id: 'straight-arm-pulldown',
      name: '直臂下壓',
      bodypart: 'back',
      target: '背闊肌',
      equipment: '龍門架（長槓或繩索）',
      kneeSafe: false,
      steps: [
        '站喺龍門架前，雙手略闊過肩握槓，手臂伸直。',
        '保持手肘微彎，用背闊肌將槓壓向大腿。',
        '感受到背闊肌收緊，慢慢舉返到肩高度。'
      ],
      breathing: '壓落呼氣，舉返吸氣。',
      notes: [
        '手肘角度固定，唔好變成三頭下壓。',
        '用輕至中重量。',
        '軀幹微微前傾，唔好彎腰。'
      ],
      aliases: ['straight arm pulldown', '直臂下拉', '直臂']
    },
    {
      id: 'pull-up',
      name: '引體上升',
      bodypart: 'back',
      target: '背闊肌 · 二頭肌',
      equipment: '單槓（或輔助引體機）',
      kneeSafe: false,
      steps: [
        '雙手略闊過肩握槓，肩胛先向下沉。',
        '用背闊肌發力，下巴過槓或者胸口接近槓。',
        '慢慢落返去，手臂伸直但唔好完全鬆塌。'
      ],
      breathing: '上去呼氣，落嚟吸氣。',
      notes: [
        '做唔到就用輔助機、彈力帶，或者只做「慢慢落」嘅離心版本。',
        '唔好靠腳踢，或者吊住唔動。',
        '肩膊痛就停。'
      ],
      aliases: ['pullup', 'pull up', '引體', 'chin up', '引體向上']
    },
    {
      id: 'dumbbell-pullover',
      name: '啞鈴仰臥拉舉',
      bodypart: 'back',
      target: '背闊肌 · 胸 · 三頭肌',
      equipment: '平凳 + 啞鈴',
      kneeSafe: false,
      steps: [
        '平躺，雙手托住一個啞鈴舉喺胸口上方。',
        '手肘微彎，慢慢將啞鈴放去頭後面。',
        '感到背闊肌同胸有拉伸，就用背肌拉返原位。'
      ],
      breathing: '放後吸氣，拉返呼氣。',
      notes: [
        '唔好過度拉扯肩關節，有痛就縮細幅度。',
        '手肘唔好完全鎖死。',
        '用輕重量，慢上慢落。'
      ],
      aliases: ['pullover', '仰臥拉舉', '啞鈴拉舉', '拉舉']
    },
    /* ================= 膊 shoulder（8） ================= */
    {
      id: 'seated-shoulder-press',
      name: '坐姿肩推',
      bodypart: 'shoulder',
      target: '前三角 · 側三角 · 三頭肌',
      equipment: '有背靠嘅凳 + 啞鈴',
      kneeSafe: false,
      steps: [
        '坐好，背脊貼實凳背，啞鈴舉到耳仔水平。',
        '手掌向前，慢慢向上推。',
        '頂點手臂伸直但唔好鎖死，慢慢落返。'
      ],
      breathing: '推呼落吸。',
      notes: [
        '唔好拱腰，核心要收緊。',
        '手肘唔好完全向外開。',
        '落唔到太低，去到耳仔水平就夠。'
      ],
      aliases: ['shoulder press', '肩推', '肩上推舉', '啞鈴推肩']
    },
    {
      id: 'arnold-press',
      name: '阿諾推舉',
      bodypart: 'shoulder',
      target: '三角肌（前同側）',
      equipment: '有背靠嘅凳 + 啞鈴',
      kneeSafe: false,
      steps: [
        '坐好，啞鈴放喺胸前，手掌向住自己。',
        '向上推嘅同時手腕旋轉，變成手掌向前。',
        '慢慢落返，同時轉返手掌向住自己。'
      ],
      breathing: '推呼落吸。',
      notes: [
        '旋轉要順滑，唔好硬扭。',
        '重量要比普通肩推輕少少。',
        '膊頭有痛就唔好做。'
      ],
      aliases: ['arnold press', '阿諾推舉', '阿諾']
    },
    {
      id: 'dumbbell-lateral-raise',
      name: '啞鈴側平舉',
      bodypart: 'shoulder',
      target: '側三角',
      equipment: '啞鈴（輕重量）',
      kneeSafe: false,
      steps: [
        '站直，雙手各拎啞鈴放喺身體兩側，手肘微彎。',
        '手臂向側面舉起，去到肩水平就停。',
        '慢慢落返，唔好借力搖。'
      ],
      breathing: '舉起呼氣，落嚟吸氣。',
      notes: [
        '唔好聳肩，用側三角發力。',
        '由手肘帶動，唔係用手腕甩。',
        '重量輕就好，寧願做多幾下。'
      ],
      aliases: ['lateral raise', '側平舉', 'side raise', '側舉']
    },
    {
      id: 'cable-lateral-raise',
      name: '繩索側平舉',
      bodypart: 'shoulder',
      target: '側三角',
      equipment: '龍門架（低位繩索）',
      kneeSafe: false,
      steps: [
        '龍門架較到低位，單手或雙手握住手柄，繩索喺身體側前方。',
        '手臂微彎，向側面舉到肩水平。',
        '慢慢控制落返原位。'
      ],
      breathing: '舉呼落吸。',
      notes: [
        '繩索全程都有張力，比啞鈴更難借力。',
        '身體唔好左右搖。',
        '用最輕嘅重量開始。'
      ],
      aliases: ['cable lateral raise', '繩索側平舉']
    },
    {
      id: 'dumbbell-front-raise',
      name: '啞鈴前平舉',
      bodypart: 'shoulder',
      target: '前三角',
      equipment: '啞鈴（輕重量）',
      kneeSafe: false,
      steps: [
        '站直，啞鈴放喺大腿前面，手掌向後。',
        '手臂向前舉到肩水平。',
        '慢慢落返。'
      ],
      breathing: '舉呼落吸。',
      notes: [
        '唔好舉過肩水平。',
        '唔好用腰向後仰借力。',
        '前三角日常已經用得多，唔使做大重量。'
      ],
      aliases: ['front raise', '前平舉', 'front']
    },
    {
      id: 'bent-over-reverse-fly',
      name: '俯身反向飛鳥',
      bodypart: 'shoulder',
      target: '後三角 · 中背',
      equipment: '啞鈴（輕重量）',
      kneeSafe: false,
      steps: [
        '雙腳與肩同闊，髖部摺向前，背脊保持平直。',
        '雙手垂低，手肘微彎，向兩側打開到肩水平。',
        '夾實肩胛，慢慢放低。'
      ],
      breathing: '打開呼氣，放低吸氣。',
      notes: [
        '用輕重量，重點係後三角。',
        '唔好聳肩。',
        '腰背保持平直，唔好彎腰。'
      ],
      aliases: ['reverse fly', '反向飛鳥', '後三角', 'rear delt']
    },
    {
      id: 'face-pull',
      name: '面拉 Face Pull',
      bodypart: 'shoulder',
      target: '後三角 · 旋轉肌腱 · 中背',
      equipment: '龍門架（高位繩索 + 繩柄）',
      kneeSafe: false,
      steps: [
        '繩索較到頭部高度，雙手握手柄，退後一步。',
        '拉向面部，同時手肘向外打開，好似「雙二頭」姿勢。',
        '夾實肩胛一秒，慢慢伸返手。'
      ],
      breathing: '拉呼放吸。',
      notes: [
        '重量唔使重，姿勢要緊。',
        '拉嘅時候唔好聳肩。',
        '呢個動作對肩關節健康好有用。'
      ],
      aliases: ['face pull', '面拉', 'facepull']
    },
    {
      id: 'dumbbell-shrug',
      name: '啞鈴聳肩',
      bodypart: 'shoulder',
      target: '上斜方肌',
      equipment: '啞鈴',
      kneeSafe: false,
      steps: [
        '站直，雙手垂低拎啞鈴，手肘微彎。',
        '肩膀向上聳，去到最高停一秒。',
        '慢慢放低。'
      ],
      breathing: '聳起呼氣，放低吸氣。',
      notes: [
        '直上直落，唔好轉圈。',
        '唔好聳到頸部過度用力。',
        '可以用重少少嘅重量，但一定要控制。'
      ],
      aliases: ['shrug', '聳肩', '斜方肌', 'shrugs']
    },
    /* ================= 手 arm（8） ================= */
    {
      id: 'cable-tricep-pushdown',
      name: '繩索三頭下壓',
      bodypart: 'arm',
      target: '三頭肌',
      equipment: '龍門架（高位繩索）',
      kneeSafe: false,
      steps: [
        '龍門架較到高位，雙手握繩柄或直槓，手肘貼身。',
        '前臂向下壓，直到手臂伸直。',
        '頂點停一秒，慢慢放返上去。'
      ],
      breathing: '壓落呼氣，放返吸氣。',
      notes: [
        '手肘要固定喺身體兩側，唔好前後郁。',
        '唔好聳肩，或者用成個身體壓落去。',
        '頂點唔好用力鎖死手肘。'
      ],
      aliases: ['tricep pushdown', '三頭下壓', 'pushdown', '下壓', '三頭肌']
    },
    {
      id: 'overhead-tricep-extension',
      name: '過頭三頭伸展',
      bodypart: 'arm',
      target: '三頭肌（長頭）',
      equipment: '啞鈴（或繩索）',
      kneeSafe: false,
      steps: [
        '站或坐，雙手托住一個啞鈴舉過頭。',
        '手肘固定，慢慢彎曲放低到頭後面。',
        '用三頭肌伸直手臂返原位。'
      ],
      breathing: '放低吸氣，伸直呼氣。',
      notes: [
        '手肘向內收，唔好向外張。',
        '肩關節或者腰唔舒服就改坐姿，或者跳過。',
        '重量要輕，感受三頭拉長。'
      ],
      aliases: ['overhead extension', '三頭伸展', '過頭伸展', '三頭']
    },
    {
      id: 'skull-crusher',
      name: '仰臥三頭伸展',
      bodypart: 'arm',
      target: '三頭肌',
      equipment: '平凳 + 啞鈴',
      kneeSafe: false,
      steps: [
        '平躺，雙手托住啞鈴舉喺胸口上方。',
        '手肘固定，慢慢將啞鈴放近額頭。',
        '用三頭肌推返上去。'
      ],
      breathing: '放低吸氣，推返呼氣。',
      notes: [
        '手肘唔好向外張開。',
        '放低嘅位置喺額頭上方，唔好撞到頭。',
        '用輕重量，寧願慢。'
      ],
      aliases: ['skull crusher', '三頭彎舉', '仰臥三頭伸展', '碎顱者']
    },
    {
      id: 'bench-dip',
      name: '椅邊撐體',
      bodypart: 'arm',
      target: '三頭肌 · 前三角',
      equipment: '穩陣嘅凳',
      kneeSafe: false,
      steps: [
        '背對凳，雙手撐住凳邊，手指向前，臀部離開凳。',
        '屈肘慢慢落，去到上臂大約同地面平行。',
        '用三頭肌推返上去。'
      ],
      breathing: '落吸上呼。',
      notes: [
        '膝蓋彎曲踩地可以減輕重量。',
        '肩膀唔好過度前移，唔好聳肩。',
        '肩前側痛就停。'
      ],
      aliases: ['bench dip', '撐體', '椅邊撐', 'dip', '三頭撐體']
    },
    {
      id: 'dumbbell-bicep-curl',
      name: '啞鈴二頭彎舉',
      bodypart: 'arm',
      target: '二頭肌 · 前臂',
      equipment: '啞鈴',
      kneeSafe: false,
      steps: [
        '站直，雙手垂低拎啞鈴，手掌向前。',
        '手肘貼身，前臂向上彎起。',
        '頂點夾實二頭一秒，慢慢放低。'
      ],
      breathing: '彎起呼氣，放低吸氣。',
      notes: [
        '手肘唔好前後擺動。',
        '唔好用腰向後仰借力。',
        '放低時慢慢控制，唔好俾佢跌。'
      ],
      aliases: ['bicep curl', '二頭彎舉', '彎舉', 'curl', '二頭']
    },
    {
      id: 'hammer-curl',
      name: '錘式彎舉',
      bodypart: 'arm',
      target: '二頭肌 · 肱肌 · 前臂',
      equipment: '啞鈴',
      kneeSafe: false,
      steps: [
        '站直，啞鈴放喺身體兩側，手掌向內。',
        '手肘固定，向上彎起，保持手掌向內。',
        '慢慢放低。'
      ],
      breathing: '彎呼放吸。',
      notes: [
        '手掌向內，全程唔好轉。',
        '手肘唔好郁。',
        '可以雙手一齊做，或者左右交替。'
      ],
      aliases: ['hammer curl', '錘式', 'hammer', '錘式彎舉']
    },
    {
      id: 'concentration-curl',
      name: '集中彎舉',
      bodypart: 'arm',
      target: '二頭肌',
      equipment: '平凳 + 啞鈴',
      kneeSafe: false,
      steps: [
        '坐喺凳邊，雙腳分開，一隻手撐住大腿內側。',
        '另一隻手握啞鈴，手肘靠住大腿內側。',
        '慢慢彎起，頂點夾實，慢慢放低。'
      ],
      breathing: '彎呼放吸。',
      notes: [
        '手肘貼住大腿固定，唔好郁。',
        '重量比站姿輕。',
        '集中精神感受二頭收縮。'
      ],
      aliases: ['concentration curl', '集中彎舉', '坐姿彎舉']
    },
    {
      id: 'cable-bicep-curl',
      name: '繩索彎舉',
      bodypart: 'arm',
      target: '二頭肌',
      equipment: '龍門架（低位繩索）',
      kneeSafe: false,
      steps: [
        '龍門架較到低位，雙手握槓，掌心向上。',
        '手肘貼身，慢慢彎起。',
        '頂點停一秒，慢慢放低。'
      ],
      breathing: '彎呼放吸。',
      notes: [
        '繩索全程有張力，唔好靠後仰借力。',
        '手肘唔好向前傾。',
        '用中輕重量。'
      ],
      aliases: ['cable curl', '繩索彎舉', '繩索二頭']
    },
    /* ================= 腿臀核心 legs（13）— 全部低衝擊 ================= */
    {
      id: 'glute-bridge',
      name: '臀橋',
      bodypart: 'legs',
      target: '臀大肌 · 腿後肌',
      equipment: '瑜珈墊（徒手）',
      kneeSafe: true,
      steps: [
        '平躺，雙膝彎曲，雙腳平放約與肩同闊。',
        '收緊臀部，將髖部推高，直到身體成一直線。',
        '頂點夾實臀部一秒，慢慢落返。'
      ],
      breathing: '推高時呼氣，落返時吸氣。',
      notes: [
        '用臀部發力，唔好靠腰拗起。',
        '膝蓋對準腳尖，唔好內扣。',
        '右膝唔舒服就縮細幅度；痛就即刻停。'
      ],
      aliases: ['glute bridge', '臀橋', '橋式', 'bridge', '臀部']
    },
    {
      id: 'hip-thrust',
      name: '臀推',
      bodypart: 'legs',
      target: '臀大肌',
      equipment: '凳 + 槓鈴（或啞鈴）',
      kneeSafe: true,
      steps: [
        '上背靠住凳邊，槓鈴或者啞鈴放喺髖部上面（加軟墊）。',
        '雙腳踩實，收臀推高髖部，直到身體成一直線。',
        '頂點停一秒，慢慢落返。'
      ],
      breathing: '推呼落吸。',
      notes: [
        '下巴微微收，唔好過度拗腰。',
        '小腿保持垂直地面。',
        '膝蓋對腳尖，痛就即刻停。'
      ],
      aliases: ['hip thrust', '臀推', 'barbell hip thrust', '臀部']
    },
    {
      id: 'dumbbell-romanian-deadlift',
      name: '啞鈴羅馬尼亞硬舉',
      bodypart: 'legs',
      target: '腿後肌 · 臀大肌 · 下背',
      equipment: '啞鈴',
      kneeSafe: true,
      steps: [
        '站直，雙手拎啞鈴喺大腿前，膝蓋微彎。',
        '髖部向後推，上身向前傾，啞鈴貼住大腿滑落。',
        '感到大腿後側拉扯，就用臀部推返上位。'
      ],
      breathing: '落吸上呼。',
      notes: [
        '背脊全程保持平直，唔好彎腰。',
        '膝蓋只係微彎，呢個係髖主導動作。',
        '重量唔好貪重；右膝痛就即刻停。'
      ],
      aliases: ['rdl', 'romanian deadlift', '硬舉', '羅馬尼亞', 'deadlift', '腿後肌']
    },
    {
      id: 'single-leg-romanian-deadlift',
      name: '單腿羅馬尼亞硬舉',
      bodypart: 'legs',
      target: '臀大肌 · 腿後肌 · 平衡',
      equipment: '啞鈴（或徒手）',
      kneeSafe: true,
      steps: [
        '單腳站，支撐腳微彎，對側手拎啞鈴。',
        '髖部向後推，上身向前傾，後腿向後伸。',
        '感到腿後拉扯，就用臀部推返直立。'
      ],
      breathing: '落吸上呼。',
      notes: [
        '可以先扶住牆練平衡。',
        '支撐膝蓋唔好內扣。',
        '背脊保持平直，唔好拱。'
      ],
      aliases: ['single leg rdl', '單腿硬舉', '單腳硬舉', '單腿']
    },
    {
      id: 'seated-leg-curl',
      name: '坐姿腿彎舉',
      bodypart: 'legs',
      target: '腿後肌',
      equipment: '坐姿腿彎舉機',
      kneeSafe: true,
      steps: [
        '坐好，大腿貼住軟墊，小腿放喺滾墊上面。',
        '慢慢屈膝，將滾墊向後勾。',
        '頂點停一秒，慢慢放返。'
      ],
      breathing: '勾呼放吸。',
      notes: [
        '如果膝蓋內側痛，減少重量或者幅度。',
        '唔好用力踢，慢慢控制。',
        '背脊貼實椅背坐好。'
      ],
      aliases: ['leg curl', '腿彎舉', '坐姿腿彎舉', '腿後肌']
    },
    {
      id: 'cable-glute-kickback',
      name: '繩索後踢腿',
      bodypart: 'legs',
      target: '臀大肌',
      equipment: '龍門架（低位繩索 + 腳踝帶）',
      kneeSafe: true,
      steps: [
        '腳踝綁住繩索，面向龍門架，身體微微前傾扶住機身。',
        '保持膝蓋微彎，將腿向後踢。',
        '頂點夾實臀部一秒，慢慢放返。'
      ],
      breathing: '踢呼放吸。',
      notes: [
        '唔好用腰拗起借力。',
        '幅度唔使大，感受到臀部就夠。',
        '支撐腳膝蓋保持微彎。'
      ],
      aliases: ['kickback', '後踢腿', 'glute kickback', '繩索後踢', '臀部']
    },
    {
      id: 'side-lying-hip-abduction',
      name: '側臥抬腿',
      bodypart: 'legs',
      target: '臀中肌',
      equipment: '瑜珈墊（徒手；可加腳踝沙袋）',
      kneeSafe: true,
      steps: [
        '側躺，身體成一直線，下面嘅手墊住頭。',
        '上面嘅腿保持伸直或者微彎，慢慢向上抬。',
        '頂點停一秒，慢慢放低。'
      ],
      breathing: '抬呼放吸。',
      notes: [
        '身體唔好前後翻。',
        '唔好聳起盆骨代償。',
        '膝痛就減幅度或者停。'
      ],
      aliases: ['hip abduction', '側臥抬腿', '抬腿', 'abduction', '臀中肌']
    },
    {
      id: 'clamshell',
      name: '蚌式開合',
      bodypart: 'legs',
      target: '臀中肌 · 臀小肌',
      equipment: '瑜珈墊（徒手）',
      kneeSafe: true,
      steps: [
        '側躺，雙膝彎曲，兩腳拍埋，頭枕喺下面嘅手。',
        '保持雙腳貼住，上面嘅膝蓋慢慢向上打開。',
        '頂點停一秒，慢慢合返。'
      ],
      breathing: '打開呼氣，合返吸氣。',
      notes: [
        '盆骨唔好向後翻。',
        '動作細都得，感受臀部外側。',
        '膝蓋內側唔舒服就停。'
      ],
      aliases: ['clamshell', '蚌式', '蚌式開合', '臀中肌']
    },
    {
      id: 'wall-sit',
      name: '靠牆靜蹲（淺角度）',
      bodypart: 'legs',
      target: '股四頭肌 · 臀',
      equipment: '牆',
      kneeSafe: false,
      unit: '秒',
      defaults: [[0, 30], [0, 30], [0, 30]],
      steps: [
        '背脊貼牆，雙腳向前行一步，與肩同闊。',
        '慢慢向下滑，膝蓋只彎到約 30 至 45 度，唔好去到 90 度。',
        '保持背脊貼牆，撐住指定秒數。'
      ],
      breathing: '保持自然呼吸，唔好憋氣。',
      notes: [
        '⚠️ 右膝內側有舊患：角度要淺，痛就即刻停，唔好死撐。',
        '膝蓋唔好過腳尖。',
        '覺得辛苦就停，唔需要勉強。'
      ],
      aliases: ['wall sit', '靠牆靜蹲', '靜蹲', '靠牆']
    },
    {
      id: 'standing-calf-raise',
      name: '站姿提踵',
      bodypart: 'legs',
      target: '小腿',
      equipment: '徒手（可加啞鈴）',
      kneeSafe: true,
      steps: [
        '站直，雙腳與肩同闊，可以扶住牆保持平衡。',
        '慢慢提起腳跟，去到最高停一秒。',
        '慢慢放低腳跟。'
      ],
      breathing: '提呼放吸。',
      notes: [
        '慢慢做，唔好彈跳。',
        '膝蓋保持微彎，唔好鎖死。',
        '小腿有拉扯感就夠。'
      ],
      aliases: ['calf raise', '提踵', '小腿', 'calf']
    },
    {
      id: 'dead-bug',
      name: '死蟲 Dead Bug',
      bodypart: 'legs',
      target: '核心 · 深層腹肌',
      equipment: '瑜珈墊（徒手）',
      kneeSafe: true,
      steps: [
        '平躺，雙手舉向天花板，雙膝彎曲成 90 度。',
        '慢慢伸出右手加左腳，貼近地面但唔好掂到。',
        '返去中間，再換另一邊。'
      ],
      breathing: '伸出時呼氣，收返時吸氣。',
      notes: [
        '下背要貼實地面，拱起就縮細幅度。',
        '動作慢，唔好搶。',
        '腰有事就只做手或者只做腳。'
      ],
      aliases: ['dead bug', '死蟲', '死蟲式', '核心', 'core']
    },
    {
      id: 'bird-dog',
      name: '鳥狗式 Bird Dog',
      bodypart: 'legs',
      target: '核心 · 臀 · 下背穩定',
      equipment: '瑜珈墊（徒手）',
      kneeSafe: true,
      steps: [
        '四點跪姿，手喺肩下面，膝喺髖下面。',
        '伸出右手加左腳，同身體成一直線。',
        '停一秒，慢慢收返中間，再換邊。'
      ],
      breathing: '伸出呼氣，收返吸氣。',
      notes: [
        '盆骨唔好左右歪。',
        '腰唔好塌，收腹。',
        '膝蓋跪住唔舒服就墊毛巾。'
      ],
      aliases: ['bird dog', '鳥狗式', 'birddog', '核心']
    },
    {
      id: 'plank',
      name: '平板支撐',
      bodypart: 'legs',
      target: '核心 · 肩穩定',
      equipment: '瑜珈墊（徒手）',
      kneeSafe: true,
      unit: '秒',
      defaults: [[0, 30], [0, 30], [0, 30]],
      steps: [
        '前臂撐地，手肘喺肩正下方，雙腳向後伸。',
        '收腹夾臀，身體由頭到腳成一直線。',
        '保持指定秒數，唔好塌腰或者翹臀。'
      ],
      breathing: '保持自然呼吸，唔好憋氣。',
      notes: [
        '腰一塌就即刻停，唔好死撐。',
        '可以跪姿減難度。',
        '肩膀唔好縮起。'
      ],
      aliases: ['plank', '平板', '平板支撐', '棒式', '核心']
    },
    /* ================= 伸展 stretch（4） ================= */
    {
      id: 'cat-cow',
      name: '貓牛式伸展',
      bodypart: 'stretch',
      target: '脊椎活動度 · 下背',
      equipment: '瑜珈墊（徒手）',
      kneeSafe: true,
      unit: '秒',
      defaults: [[0, 30], [0, 30]],
      steps: [
        '四點跪姿，手喺肩下面，膝喺髖下面。',
        '吸氣：肚向下沉，抬頭望前（牛式）。',
        '呼氣：拱背收腹，下巴收向胸口（貓式）。'
      ],
      breathing: '牛式吸氣，貓式呼氣，慢慢來回 8 至 10 次。',
      notes: [
        '動作要慢，跟住自己嘅呼吸。',
        '膝蓋跪住唔舒服就墊毛巾。',
        '唔好用力壓腰。'
      ],
      aliases: ['cat cow', '貓牛式', '貓牛', '伸展', 'stretch']
    },
    {
      id: 'hip-flexor-stretch',
      name: '髖屈肌伸展',
      bodypart: 'stretch',
      target: '髖屈肌（腰大肌）',
      equipment: '瑜珈墊',
      kneeSafe: true,
      unit: '秒',
      defaults: [[0, 30], [0, 30]],
      steps: [
        '半跪姿，前腳踩地成 90 度，後膝跪地（墊毛巾）。',
        '收臀，將盆骨微微向前推。',
        '感到後腳大腿前方有拉扯，保持呼吸 30 秒。'
      ],
      breathing: '保持慢而深嘅呼吸。',
      notes: [
        '係推盆骨，唔好拗腰。',
        '後膝跪地可以墊軟墊保護。',
        '有拉扯感就夠，唔好去到痛。'
      ],
      aliases: ['hip flexor stretch', '髖屈肌', '半跪伸展', '伸展']
    },
    {
      id: 'foam-roll-it-band',
      name: '泡沫軸放鬆大腿外側',
      bodypart: 'stretch',
      target: '髂脛束 · 大腿外側',
      equipment: '泡沫軸',
      kneeSafe: true,
      unit: '秒',
      defaults: [[0, 30], [0, 30]],
      steps: [
        '側躺，泡沫軸放喺大腿外側下面，前臂撐地。',
        '由髖部慢慢滾到膝蓋對上位置。',
        '遇到痛點就停低，深呼吸 20 至 30 秒。'
      ],
      breathing: '保持慢呼吸，唔好憋氣。',
      notes: [
        '唔好直接滾膝蓋骨或者膝內側。',
        '痛點唔好死壓，輕力就夠。',
        '每邊大約 1 分鐘。'
      ],
      aliases: ['foam roll', '泡沫軸', 'it band', '放鬆大腿', '滾筒', '伸展']
    },
    {
      id: 'hamstring-stretch',
      name: '腿後肌伸展',
      bodypart: 'stretch',
      target: '腿後肌',
      equipment: '瑜珈墊（或坐椅）',
      kneeSafe: true,
      unit: '秒',
      defaults: [[0, 30], [0, 30]],
      steps: [
        '坐喺墊上，一隻腳伸直，另一隻腳屈膝貼住大腿內側。',
        '背脊保持平直，由髖部向前傾。',
        '感到大腿後側拉扯，保持 30 秒。'
      ],
      breathing: '慢而深嘅呼吸，唔好彈。',
      notes: [
        '唔好彎腰駝背，係由髖部摺。',
        '唔好彈震式拉扯。',
        '膝蓋微彎都可以，唔使鎖死。'
      ],
      aliases: ['hamstring stretch', '腿後肌', '大腿後側伸展', '伸展']
    }
  ];

  /* ---------------- 索引同查詢 ---------------- */
  var INDEX = {};
  EXERCISES.forEach(function (ex) { INDEX[ex.id] = ex; });

  function list() { return EXERCISES.slice(); }

  function byId(id) { return INDEX[id] || null; }

  function labelOf(key) { return BODYPART_LABEL[key] || ''; }

  /* 示範媒體格式（按次序試）：影片 mp4 → 圖片 gif / webp / jpg / png */
  var MEDIA_EXTS = [
    { ext: 'mp4', kind: 'video' },
    { ext: 'gif', kind: 'image' },
    { ext: 'webp', kind: 'image' },
    { ext: 'jpg', kind: 'image' },
    { ext: 'png', kind: 'image' }
  ];

  /* 基礎檔名（唔帶延伸格式），例如 glute-bridge */
  function mediaName(exOrId) {
    var id = (typeof exOrId === 'string') ? exOrId : (exOrId && exOrId.id);
    return id ? String(id) : '';
  }

  /* 示範媒體候選路徑：exercises/<id>.mp4 → .gif → .webp → .jpg → .png
     回傳 [{ url, kind, ext }, ...]；kind = 'video' | 'image' */
  function candidates(exOrId) {
    var id = mediaName(exOrId);
    if (!id) return [];
    return MEDIA_EXTS.map(function (f) {
      return { url: 'exercises/' + id + '.' + f.ext, kind: f.kind, ext: f.ext };
    });
  }

  /* 佔位框提示用：可用格式字串（例如 'mp4 / gif / webp / jpg / png'） */
  function mediaExts() {
    return MEDIA_EXTS.map(function (f) { return f.ext; }).join(' / ');
  }

  /* 搜尋：bodypart = 'all' 或者部位 key；
     query 可以用空格分開多個關鍵字（要全部命中：名稱、目標、器材、別名、id） */
  function filter(bodypart, query) {
    var bp = bodypart || 'all';
    var raw = String(query || '').toLowerCase().trim();
    var terms = raw ? raw.split(/\s+/) : [];

    return EXERCISES.filter(function (ex) {
      if (bp !== 'all' && ex.bodypart !== bp) return false;
      if (!terms.length) return true;
      var hay = [ex.name, ex.target, ex.id, labelOf(ex.bodypart), ex.equipment]
        .concat(ex.aliases || []).join(' ').toLowerCase();
      return terms.every(function (t) { return hay.indexOf(t) !== -1; });
    });
  }

  /* 自選動作嘅預設組數（回傳新陣列，唔會改到原始資料） */
  function defaultSetsFor(ex) {
    var src = (ex && ex.defaults && ex.defaults.length)
      ? ex.defaults
      : (DEFAULT_SETS[(ex && ex.bodypart) || 'legs'] || DEFAULT_SETS.legs);
    return src.map(function (s) {
      return [Number(s[0]) || 0, Number(s[1]) || 0];
    });
  }

  function countByBodypart() {
    var out = { all: EXERCISES.length };
    BODYPARTS.forEach(function (b) { if (b.key !== 'all') out[b.key] = 0; });
    EXERCISES.forEach(function (ex) {
      out[ex.bodypart] = (out[ex.bodypart] || 0) + 1;
    });
    return out;
  }

  global.EBExercises = {
    BODYPARTS: BODYPARTS,
    BODYPART_LABEL: BODYPART_LABEL,
    DEFAULT_SETS: DEFAULT_SETS,
    TOTAL: EXERCISES.length,
    list: list,
    byId: byId,
    filter: filter,
    labelOf: labelOf,
    MEDIA_EXTS: MEDIA_EXTS,
    candidates: candidates,
    mediaName: mediaName,
    mediaExts: mediaExts,
    defaultSetsFor: defaultSetsFor,
    countByBodypart: countByBodypart
  };
})(window);
