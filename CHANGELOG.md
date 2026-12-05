# Changelog

本專案遵循 [Semantic Versioning](https://semver.org/lang/zh-TW/)。
格式參考 [Keep a Changelog](https://keepachangelog.com/zh-TW/1.1.0/)。

---

## [2.18.0] - 2026-12-05 · 老師姓名去識別化

### 🔒 Changed
- **公開頁面的老師姓名改成去識別化顯示**：三字姓名遮中間（黃O楊）、兩字遮第二字（王O）、四字保留頭尾（歐OO明）、英文名保留頭尾字母（G**y）
- 套用在教師課表（按鈕、課表標題）、班級課表（每節授課老師、導師）與公開唯讀課表；搜尋姓氏照樣找得到
- 自動排課等管理員頁面仍顯示全名，方便排課與調代課；資料庫內容不變
- 新增 `src/utils/maskName.js` 與單元測試

---

## [2.17.0] - 2026-11-27 · 教師課表改用按鈕選擇

### 🔧 Changed
- **教師課表不用再開下拉選單**：導師依年級分行（照班序，按鈕顯示「姓名／帶的班級」），科任老師一組（同科目排在一起，按鈕顯示主要科目）；「全部／導師／科任」與搜尋框保留
- 搜尋可打姓名、班級或科目，比對老師教的所有科目（例：搜「英語」也找得到主要教國際的王O、莊O欣），「五年5」會轉成「5年5」
- 課表上方顯示老師、身分（2年1班 導師／科任・英語）與本週節數
- 全校課表在進頁時讀取一次，點老師直接在瀏覽器算出課表，切換更快
- 班級與教師課表共用 `src/styles/picker.css`

---

## [2.16.0] - 2026-11-27 · 班級課表改用按鈕選擇

### 🔧 Changed
- **班級課表不用再開下拉選單**：點年級直接出現該年級的班級按鈕，點班級立即顯示課表；選「全部」時 31 班依年級分行排列；搜尋框即時篩選按鈕
- **專科教室也改成按鈕**（23 間，顯示教室名稱與代碼），搜尋「自然」等關鍵字即可篩選
- 課表上方顯示目前查看的班級／教室與導師（例：🏫 5年5班　導師：劉財福）
- 點選後自動捲到課表；電腦版扣掉固定導覽列高度、改用 offsetTop 計算，不被滑入動畫影響
- 手機一行 5 個班級按鈕，一到五年級各剛好一行

---

## [2.15.0] - 2026-11-27 · 手機版閱讀加強

### 🔧 Changed
- **手機／平板版面**（`src/styles/mobile-ux.css`，電腦版不受影響）：
  - 課表五天一次看完：取消 900px 最小寬度，手機一欄約 62px、平板 620～844px 全週可見（原本 390 寬只看得到「週一」）
  - 導覽列改成兩行（標誌＋學期／頁面＋登入），高度 224px → 92px，手機不再固定在畫面上方
  - 外層留白只留一層：課表可見寬度 242px → 354px；班級篩選區 509px → 224px，年級按鈕改一列可左右滑
  - 首頁卡片改橫排小卡（首頁總長 1919px → 844px）；手機頁尾只留品牌、連結與署名（631px → 235px）
- 教室課表的小字改成「科目 老師」，手機在空格處換行，人名不再從中間斷開

---

## [2.14.1] - 2026-11-27 · 舊版網頁卡住不換版的修正

### 🐛 Fixed
- **v2.13 以前開過網站的瀏覽器停在舊版**（專科教室課表一片空白）：舊網頁是「自動更新」模式，不會處理等待中的新版，也不會跳通知。新增 `public/sw-transition.js`，第一次安裝「通知模式」的 Service Worker 時直接接手一次，舊網頁會自動重新整理成新版；之後的新版照常跳通知讓使用者按
- 換成新版後跳出「課表系統已更新到 vX」提示與更新內容（按更新、關掉分頁後自動換版、從舊版轉換都會顯示一次），老師就知道現在是新版；內容在 `src/pwa/updateNotifier.js` 的 `WHATS_NEW`，每次發版同步修改

---

## [2.14.0] - 2026-11-27 · 電腦版介面、專科教室、分享卡片、更新通知

### ✨ Added
- **專科教室課表**：23 間專科教室（電腦、自然、美勞、音樂、英語教室、智慧教室、課照班、魚寶屋、研習中心、校史室），資料來自教學組的專科教室課表與最新班級課表；每節課記錄上課教室（`period.roomId`），族語直播共學、本土語分組、課照班記在教室的使用時段
- **新版本更新通知**：偵測到新版時右下角跳出通知卡，按「立即更新」才重新整理（不再自動重整）；以 `version.json` 版本比對，同版本重新建置不會誤報，按「稍後」同一次瀏覽不再提醒
- **網站圖示與社群分享卡片**：課表圖示 favicon（ico／svg／apple-touch／PWA 192、512 與 maskable）、1200×630 LINE／Facebook 分享圖（真校徽＋實際課表畫面）、完整 Open Graph／Twitter meta；產生器 `scripts/make-brand-assets.py`

### 🔧 Changed
- **電腦版閱讀加強**（`src/styles/desktop-ux.css`）：桌機根字級 17～18px、內容寬度 min(1480px, 94vw)、課表格子字放大（主字 1.32rem、小字 1.02rem）、教師課表搜尋與選單並排、首頁卡片兩欄橫排
- 首頁卡片說明改為實際提供的功能（原本寫的列印／批量導出只有管理員頁才有）
- 版本號改由 package.json 自動注入（頁尾不再寫死）

### 🐛 Fixed
- 教師課表與班級課表頁的同名 CSS class 互相覆蓋，教師課表搜尋區被擠成中間一條
- 首頁 `.grid-container` 被 index.css 覆蓋，卡片變小擠在左邊
- favicon.ico 其實是 732KB PNG、PWA 圖示指向不存在的檔案、重複的 manifest

---

## [2.13.0] - 2026-11-27 · 115-1 學期上線

### ✨ Added
- **全校教師總課表 PDF 轉檔** (`scripts/importTimetablePdf.js`)：排課系統匯出的教師總課表 PDF → 網站資料格式，自動核對每位老師節數與表上合計、檢查衝堂
- **學期資料上傳** (`scripts/uploadSemesterRest.js`)：以專案擁有者身分寫入 Firestore，學期已存在時中止避免覆蓋
- 115-1 學期資料：65 位老師、31 班、872 節、437 筆排課需求
- **班級課表校正** (`scripts/mergeClassTimetables.js`)：以較新的 1~6 年級班級課表 PDF 校正總課表（115-1 補上 505 導師劉財福 13 節、403 班 2 節，改正 203/602/603/605 共 5 組對調）

### 🔧 Changed
- 出現較新的學期時，所有使用者自動切到最新學期一次（之後手動切換仍會記住）
- 特色課程名稱「鮮活」改為正式名稱「鱻活石門」（總課表字型缺「鱻」字，轉檔時自動更正）
- `scripts/parser.js` 可指定學期代碼（`node scripts/parser.js 115-1`）

### 🐛 Fixed
- 新增學期時「學期代碼已存在」「複製資料失敗」兩則錯誤訊息亂碼
- **停用中的舊 Service Worker** (`public/sw.js`)：修正離線快取只清除自己的舊快取，不再誤刪同網域其他工具的快取
  - 只刪本站舊快取 `smes-cache-v1`、`smes-runtime-cache` 與名稱含 `/course/` 範圍網址的 workbox 快取，仍保留自我登出並重新整理
  - 註：正式站 `/course/sw.js` 由 vite-plugin-pwa 產生並覆蓋此檔，此檔目前不會上線

---

## [2.12.2] - 2026-11-18 · App 內建瀏覽器防護

### ✨ Added
- `index.html` 加入 App 內建瀏覽器防護：LINE 自動改用外部瀏覽器、Android 臉書／IG 自動叫出 Chrome、iPhone 顯示引導（避免 Google 登入 403 disallowed_useragent）

---

## [2.12.1] - 2026-11-17 · Site Footer

### ✨ Added
- **網站頁尾** (`src/components/SiteFooter.{jsx,css}`)
  - 系統簡介、三個功能重點、快速連結(首頁/教師課表/班級課表)、版本號
  - 署名「Made with ❤️ by 阿凱老師」連到阿凱老師教育科技創新專區

---

## [2.12.0] - 2026-04-16 · DX & Testing Foundation

### ✨ Added
- **Toast 通知系統** (`src/contexts/ToastContext.{jsx,css}`)
  - 5 種類型:success / error / warning / info / loading
  - 內建 Confirm Dialog 取代 `window.confirm`
  - 支援 `toast.update(id, ...)` 做 loading → success 替換
- **快捷鍵系統** (`src/hooks/useKeyboardShortcuts.js`)
  - `Ctrl+S` 儲存、`Ctrl+Z` 快照管理、`Ctrl+E` 匯出
  - `Ctrl+Enter` 開始演算、`Esc` 停止
  - 跨 Mac/Windows 自動適配 `Cmd`/`Ctrl`(`mod` 鍵)
  - `formatShortcut()` 依平台顯示符號(⌘ vs Ctrl+)
- **排課 ETA 預估** (`src/hooks/useScheduleETA.js`)
  - 已花費時間 / 代/秒速度 / 預估剩餘時間 / 停滯警示四晶片
- **測試基礎建設**
  - `vitest.config.js` + `vitest.rules.config.js` + `src/test/setup.js`
  - 12 支測試檔 / **127 個單元測試**(SubstituteService 96% / ExcelImporter 98% / useKeyboardShortcuts 93% / ToastContext 88% / useScheduleETA 88%)
  - **23 個 Firestore Rules 測試**(emulator 驅動,無 emulator 自動 skip)
  - `@firebase/rules-unit-testing` 整合
- **GitHub Actions CI** (`.github/workflows/ci.yml`)
  - Job 1:Lint + Unit tests + Coverage
  - Job 2:Firestore Rules tests(via emulator)
  - Job 3:Production build + bundle size check
- **狀態管理與 hooks**
  - `src/store/scheduleStore.js`:Zustand store 統一管理 15+ UI field
  - `src/hooks/useSchedulerEngine.js`:GA Worker 生命週期封裝
  - `src/hooks/useExcelImport.js`:Excel 匯入 + 合併邏輯
  - `src/hooks/useSnapshot.js`:Smart Seed 讀寫
- **測試腳本**
  - `npm run test:run` / `test:coverage` / `test:rules`
- **CHANGELOG.md**(本文件)

### 🔧 Changed
- `AutoSchedule.jsx` 整合 Toast/快捷鍵/ETA/3 新 hooks,業務邏輯從 UI 組件抽離
- `App.jsx` 包入 `<ToastProvider>`
- `README.md` 更新至 v2.12.0,補 Tests / CI badges
- `PROGRESS.md` 補 v2.12 Sprint 戰果速覽,更新 KPI 指標 + Sprint 計畫
- `package.json` 新增 6 個 devDependencies:`happy-dom`、`@vitest/coverage-v8`、`@testing-library/{react,user-event,jest-dom}`、`@firebase/rules-unit-testing`
- `package.json` 新增一個生產 dependency:`zustand`

### 🐛 Fixed
- **`ExcelImporter.js` 欄位偏移 off-by-one bug**
  - `vals[classCol + 1]` 的 `+1` 讓每個欄位讀取錯位
  - 寫測試時意外發現;修正後 11 個 Excel 匯入測試全綠
- `ConstraintChecker.test.js` 2 個過時測試值(反映硬性限制已升級)

### 📊 Metrics
- 測試:9 → **127**(+13x)+ 23 rules tests
- 測試覆蓋率(核心模組):~10% → **88-98%**
- `AutoSchedule.jsx` 行數:2211 → ~2180(業務邏輯已抽出,為下一輪 UI 瘦身鋪路)
- `alert()` 使用:111 → 89(關鍵路徑已改)

---

## [2.11.0] - 2026-02-19 · Excel Import, Substitute Rec, Smart Seed

### ✨ Added
- Excel 配課表匯入(全半形正規化、欄位別名、模糊比對)
- 智慧代課推薦引擎(3 級推薦 + 過勞防護)
- Smart Seed 跨學期最佳染色體注入

### 🔧 Changed
- GA 演算法:50/50 多樣性策略(半族群啟發式 + 半族群隨機)

---

## [2.8.1] - 2026-02 · UI/UX 全面升級

### ✨ Added
- Excel 匯出三欄漸層卡片
- 年級 Tab 彈簧動畫
- 班級 Pill 彩虹漸層
- 點擊自動平滑滾動至課表預覽

---

## [2.7.x] - 2026-01 · GA v3.1 混合修復突變

### ✨ Added
- 教師衝突修復突變(30%)
- 數學修復突變(17.5%)
- 國語修復突變(17.5%)
- 定向優化突變(21%)
- 隨機交換(14%)
- 演算法規則總表 `ALGORITHM_SUMMARY.md`
- 教師跳轉 URL `?id=` 參數

### 🔧 Changed
- 硬性限制升級:數學下午禁排 / 數學每日限一節 / 國語每日限兩節(−50,000/次)

---

## [2.6.x] - 2026-01 · Quality Analysis

### ✨ Added
- Phase 1.1 排課品質分析報告
- Phase 1.2 教師連堂疲勞偵測
- 品質報告扣分跳轉
- 年級分頁班級快選器

---

## [2.5.0] - 2025-12 · User Management & Mobile UX

### ✨ Added
- LINE/FB 內建瀏覽器 Guard (`InAppBrowserGuard.jsx`)
- 管理員刪除帳號功能(Admin-safe deletion)
- "Editorial Luxury" 列印樣式(4px/2px 粗黑格線 + 16pt 特粗字體)

### 🐛 Fixed
- GitHub Pages 部署路徑 404
- Firebase Secrets 環境變數注入

---

## [2.1.x - 2.4.x] - 2025 · PWA & Offline

### ✨ Added
- PWA 全面支援(Manifest + Service Worker)
- IndexedDB 離線資料庫(`idb`)
- AI 鏈式衝突解決(深度 BFS 多步交換)
- 版本快照管理(Firestore 雲端備份 + 還原)
- 響應式 Premium UI(毛玻璃 + 動態過場)

---

## [1.0.0] - 2025 · Initial Release

### ✨ Added
- Firebase Auth + Firestore 整合
- React 19 + Vite + Vanilla CSS
- Custom Claims 權限控制(admin/editor)
- `.env` 環境隔離 + 嚴格安全盤查
