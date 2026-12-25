# Elizabeth · 營養師 + 健身教練（1912 哥倫比亞版）

一個純前端（HTML / CSS / JS，免 build、免 npm）嘅手機 PWA：
飲食四大營養素紀錄 + 力量訓練日誌 + AI 教練對話，主題係 BioShock Infinite 嘅 1912 哥倫比亞 / Edwardian Art Nouveau。

同一部機可以同 `rebecca-fitness-app` 並存，因為所有 localStorage 鍵名都有 `elizabeth.` 前綴。

---

## 1. 點樣開

App 係靜態檔，唔可以直接雙擊 `index.html`（`file://` 之下 Service Worker 同部分 API 會失效）。

**最簡單：用本機伺服器**（喺專案資料夾開 PowerShell）

```powershell
# Python
python -m http.server 8765

# 或者 Node（任何一個都得）
npx serve -l 8765 .
```

再開瀏覽器去 `http://localhost:8765/index.html`。

> 想喺手機用／離線用：要放上 https（GitHub Pages / Netlify / Cloudflare Pages 都可以，直接拖成個資料夾上去）。
> 第一次開之後，瀏覽器選單 →「加到主畫面」，之後就同普通 App 一樣。

---

## 2. 目錄結構

```
elizabeth-fitness-app/
├── index.html                  三個分頁：對話 / 飲食 / 訓練 + 4 個彈窗
├── manifest.json               PWA 設定
├── sw.js                       Service Worker（cache 前綴 elizabeth-cache-）
├── css/style.css               全套 Art Nouveau 黃銅風格樣式（:root 有調色盤 tokens）
├── icons/
│   ├── elizabeth-source.png    原圖（556×543）
│   ├── make-icons-from-image.ps1   一鍵生成圖示
│   ├── icon-192.png / icon-512.png / icon-maskable-512.png / apple-touch-icon.png
├── exercises/                  動作示範媒體（mp4 / gif / webp / jpg / png），內附「圖片檔名清單.txt」
└── js/
    ├── storage.js      EBStorage     localStorage 讀寫（elizabeth.*）
    ├── elizabeth.js    Elizabeth     角色語錄 + 43 種離線食物庫 + 離線餐單建議
    ├── api.js          EBAI          多 Provider API（4 個 Adapter：DeepSeek / OpenAI 相容 / Gemini / Anthropic；文字食物分析、圖片識別、對話、測連線）
    ├── settings.js     Settings      設定彈窗（主 Provider、Base URL／API Key／Chat Model／Vision Model、Vision 覆蓋、四項營養目標）
    ├── datebar.js      EBDate        日期切換（睇返過去日子，唔可以去未來）
    ├── exercises.js    EBExercises   48 個動作資料（胸 7 / 背 8 / 膊 8 / 手 8 / 腿臀核心 13 / 伸展 4）
    ├── guide.js        EBGuide       教學彈窗 + exercises/ 多格式媒體（mp4→gif→webp→jpg→png）／復古佔位框
    ├── library.js      EBLibrary     動作庫分頁 + 「加入動作」揀選彈窗
    ├── nutrition.js    Nutrition     飲食頁（四項營養、進度條、食物卡）
    ├── workout.js      Workout       訓練頁（4 套菜單、每組紀錄、休息倒數、自選動作）
    ├── chat.js         Chat          同 Elizabeth 傾計（有 Key 用 AI，冇 Key 用離線回覆）
    ├── mood.js         EBMood        對話頁頂部「每日一句心情」卡（4 時段語錄＋換一句）
    ├── app.js          EBUI          分頁切換、toast、啟動流程
    └── pwa.js                        Service Worker 註冊、安裝提示、上下線提示
```

Script 載入次序（`index.html` 底部，唔好亂改）：
`storage → elizabeth → api → settings → datebar → exercises → guide → library → nutrition → workout → chat → mood → app → pwa`

---

## 3. 動作示範（exercises/ 資料夾，多格式自動偵測）

教學彈窗同動作庫縮圖都係讀 `exercises/` 資料夾，每個動作只用**一個基礎檔名**（例如 `glute-bridge`）：

1. 打開 `exercises/圖片檔名清單.txt`，揀一個動作（例如 `glute-bridge`、`push-up`）。
2. 將示範檔放入 `exercises/`，**基礎檔名要完全一樣**（細楷 + 連字號），格式任選一種。
3. 程式會按固定次序自動試（`EBExercises.candidates`）：
   `exercises/<id>.mp4` → `.gif` → `.webp` → `.jpg` → `.png`
   - 影片：`<video autoplay loop muted playsinline preload="metadata">`，等 `loadeddata` / `canplay`
     成功先插入畫面；`error` 或 10 秒逾時就試下一個格式。
   - 圖片：`new Image()` 預載，`onload` 成功先插入（`<img class="guide-img">`）；
     `onerror` 或 8 秒逾時就試下一個格式。冇用 inline `onerror`。
   - 五個格式全部失敗 → **復古佔位框**，框內寫明基礎檔名（例如 `glute-bridge`）＋
     `.mp4 / .gif / .webp / .jpg / .png` 提示（唔會見破圖紅叉或者黑色方格）。
4. 建議正方形：影片 480×480 至 720×720、H.264 編碼 MP4、少於 3 MB；gif 少於 3 MB。
   同一個動作放咗 mp4 就唔會再試圖，想用圖就唔好放 mp4。
5. 教學彈窗（黃銅雙線邊框）＝大圖 + 3 點標準動作步驟、呼吸節奏、注意要項／護膝提醒；
   動作庫卡同「加入動作」揀選清單＝細縮圖（同一個 `EBGuide.fillMedia` 流程）；
   關閉教學彈窗時會自動暫停條片，並取消仲未載完嘅媒體。
6. `.mp4` 唔會預先快取（冇寫入 `sw.js` 嘅 `PRECACHE`），亦唔經 Service Worker 攔截，
   直接交由瀏覽器處理（避免大檔佔 cache 同 iOS Range 請求問題）。
7. 換過任何靜態檔記得改 `sw.js` 嘅 `CACHE_VERSION`（現時 `v10`）。

---

## 4. 換 App 圖示

```powershell
powershell -ExecutionPolicy Bypass -File icons\make-icons-from-image.ps1
# 或者指定第二張圖：
powershell -ExecutionPolicy Bypass -File icons\make-icons-from-image.ps1 -Source "D:\art\elizabeth2.png"
```

會覆蓋 `icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`apple-touch-icon.png`。
改完靜態檔記得改 `sw.js` 嘅 `CACHE_VERSION`（例如 `v2` → `v3`），否則舊快取唔會更新。

---

## 5. 填 API Key（多 Provider：DeepSeek / OpenAI 相容 / Gemini / Anthropic）

對話頁右上角 ⚙ → 揀「主 Provider」（對話 + 文字估算）→ 填該 Provider 嘅
Base URL／API Key／Chat Model／Vision Model → 「測試連線」→「儲存」。

- Key 只存喺你部機嘅 localStorage（`elizabeth.settings`），程式碼內冇寫死任何 Key。
- 4 個 Provider 各自一組設定，Key 分開存；切換下拉只係換畫面，撳「儲存」先生效，唔會清走其他 Key。
- 「Vision 專用 Provider 覆蓋」：可以主用 A 傾計、用 B 睇圖（B 要自己填 Key）。
- 影相／揀相：對話輸入列左邊「相機」「相簿」→ 自動壓縮（最長邊 ≤1024、JPEG 0.75）→
  送出識圖 → 嚴格 JSON（`food_name / portion / kcal / protein / fat / carbs / comment`）
  → 黃銅草稿卡（四項可改）→ 一鍵「加入今日飲食」。
- 估算保守原則：外食／炒菜／有明顯油光或芡汁嘅菜式會額外計烹調油（約 8–15g 脂肪）同適量糖分；肉類未確認全瘦就按中等肥瘦估；寧願略微高估都唔低估（見 `js/api.js` `FOOD_SYSTEM` 第 9–11 條）。
- Vision Model 留空＝沿用同一個 Provider 嘅 Chat Model，照樣送圖；真係唔收圖就由 API 回 400，
  錯誤氣泡會顯示 Provider 名稱＋HTTP 狀態，並提供「改用文字估算」、「用其他有 Key 嘅 Provider 重試」、
  「⚙ 設定 Key／Vision Model」。
- 唔填都可以用：飲食分析會自動用食物庫估算（43 種），對話會用離線回覆。
- API 出錯（401 / 402 / 429 / 斷網 / 逾時）時會自動退回離線方案，App 唔會壞。

---

## 6. localStorage 鍵一覽（全部 `elizabeth.` 開頭）

| 鍵 | 內容 |
| --- | --- |
| `elizabeth.settings` | `{ activeProvider, visionProvider, providers: { deepseek / openai_compatible / gemini / anthropic: { baseUrl, apiKey, chatModel, visionModel } } }`（舊 `{ apiKey, model }` 會自動遷移成 deepseek 一組） |
| `elizabeth.goals` | `{ kcal, protein, fat, carbs }`（預設 1800 / 120 / 55 / 200） |
| `elizabeth.diet.YYYY-MM-DD` | 當日飲食紀錄陣列 |
| `elizabeth.workout.YYYY-MM-DD` | 當日訓練計畫（含自選動作） |
| `elizabeth.chat` | 對話紀錄（最多 200 條） |
| `elizabeth.restTimer` | 組間休息倒數 `{ total, running, endAt }` |
| `elizabeth.mood` | 每日一句心情卡 `{ date, slot, idx }`（記住當日顯示過嘅句子，重開唔會變） |
| `elizabeth.pwa.hinted` | 有冇提示過「加到主畫面」 |
| `elizabeth.seeded` | 有冇播過首次示範飲食紀錄 |

---

## 7. 訓練安全設定

- 力量訓練為主，**所有下肢動作都係低衝擊**（臀橋、臀推、羅馬尼亞硬舉、坐姿腿彎舉、側臥抬腿、蚌式、提踵、死蟲、鳥狗式、平板、伸展）。
- 保護右膝內側舊患：靠牆靜蹲只准 30 至 45 度、教學卡有護膝提醒、AI System Prompt 都寫明。
- 唔會畀醫療診斷、藥物或補充劑劑量建議；傷病 / 用藥 / 懷孕 / 長期病一律建議諮詢醫生或註冊營養師。

---

## 8. 目前已驗證

- `node --check` 全部 JS 通過。
- 用 Chrome（headless）實際開過 App：模組全部載入、Service Worker 註冊成功、零 JS exception。
- 動作庫 48 個（7 / 8 / 8 / 8 / 13 / 4）、7 個部位篩選、搜尋「臀」= 13 個。
- 佔位框：未放媒體嘅動作卡同教學彈窗全部變佔位框、顯示基礎檔名（例如 `glute-bridge`）＋可用格式提示、唔會插入失敗嘅媒體（影片 `loadeddata` / `canplay`，圖片 `new Image()` `onload`；`error` 或逾時就試下一個格式）。
- 媒體多格式自動偵測：`exercises/<id>.mp4 → .gif → .webp → .jpg → .png`（次序固定），邊個存在就用邊個，五個都冇就佔位框、唔會破圖；教學彈窗同動作庫縮圖共用 `EBGuide.fillMedia`；`.mp4` 冇寫入 `PRECACHE`，亦唔經 Service Worker 攔截。
- 自選動作：加入 → 卡片有「自選」徽章 → 重覆加入被擋 → 可以移除；休息日加動作會變「自選訓練」。
- 飲食：離線加一餐會正確累加四項數字同更新進度條；目標超標會轉酒紅色。
- localStorage 只有 `elizabeth.*` 鍵，冇泄漏去其他前綴。
