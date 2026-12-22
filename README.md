# TriFlow Agent — AI 三巨頭跨模型工作流自主編排 Agent（2026/12 Frontier Edition）

> **一句話定位**：100% 鎖定 **2026 年 12 月最新官方前線陣容**（`GPT-6.3 Astra` / `6.2 Sol` × `Gemini Helium` / `Nano Banana 3` × `Claude 5.6` / `Fable 5.2`）——透過具備「**分層模型路由 → 主動意圖補問 → 動態日期聯網檢索 → Freshness Gate 反過時自檢與自動重試 → 站內實戰沙盒產出 → 隨時中止控制**」完整閉環的自主 Agent，為使用者編排零過時、最省錢高效的跨模型接力工作流。

---

## 🌐 Live Demo 線上實測網址

<!-- 部署後貼上 Vercel 網址 -->
- **正式競賽網站（Vercel Live Demo）**：[https://your-triflow-agent.vercel.app](https://your-triflow-agent.vercel.app) <!-- 部署後貼上 Vercel 網址 -->
- **雙重資料新鮮度信任徽章**：
  - 即時聯網模式顯示 `🟢 Live Verified · YYYY-MM-DD HH:mm`。
  - 未設定 API Key 或保護降級時誠實顯示 `🟡 Snapshot · 2026-12-22 最新基準快照`，並可於右上角點擊 **「API Key」** 填入個人金鑰（僅存於瀏覽器 `localStorage`）一鍵解鎖即時聯網推理。

---

## 🧠 為何這是一個真正的 AI Agent？（7 大奪冠級核心技術亮點）

**TriFlow Agent** 針對「模型快速迭代導致舊系統推薦過時退役模型」的真實痛點，設計了**分層模型路由（Model Tier Routing）**與**雙層反過時攔截閘門（Freshness Gate）**的多階段原子化狀態機：

| Agent 核心能力維度 | 一般單次對話 Wrapper 做法 | TriFlow Agent 真實閉環工程實作 | 對應程式碼模組 |
| :--- | :--- | :--- | :--- |
| **1. 分層模型路由與三段容錯**<br/>*(Model Tier Routing & Failover)* | 全站綁死單一舊模型端點，遇權限或 429 直接整站掛點 | 輕量診斷走 **`gemini-3.5-flash-lite`**，核心編排／審查／沙盒走 12/18 最新 **`gemini-helium`**；遇 404/403/429 自動依序備援 **`gemini-4-hydrogen` → `gemini-3.5-flash-lite`**，並於軌跡印出實際 `[MODEL: ...]` | `src/lib/guard.ts`<br/>`src/lib/gemini.ts` |
| **2. 需求診斷與主動補問**<br/>*(Intent Triage & Clarify)* | 無論輸入多模糊皆硬猜直出，浪費推理額度 | 自動檢測字數（`< 20 字` 必攔截）與目標具體度；資訊不足時彈出**最多 2 題 × 3 個快選按鈕**互動補問卡，亦支援略過直行 | `POST /api/agent/triage`<br/>`TriFlowWorkspace.tsx` |
| **3. 動態日期注入與三巨頭聯網檢索**<br/>*(Time-Anchored Search Grounding)* | 受限舊訓練記憶盲區，頻繁推薦已退役舊世代模型 | 每次動態注入當下日期（`2026-12-XX`）並啟用 **Google Search Grounding** 同步覆蓋 OpenAI、Google DeepMind、Anthropic 最新發布文件，回傳 `verifiedAt` 與查證來源連結 | `POST /api/agent/plan`<br/>`POST /api/agent/pulse` |
| **4. 雙層反過時檢查與 Critic 自檢重試**<br/>*(Freshness Gate & Bounded Retry)* | 球員兼裁判，輸出已棄用舊模型或違反免費預算也照單全收 | **第 1 層確定性 Regex 黑名單**掃描已退役模型（如舊世代 GPT-4o / o1 / o3 / 5.6、Claude 3.5~4.5、Gemini 1.5~2.5 / 4 Argon），命中即強制壓至 **`< 70 分`** 並退回；**第 2 層 AI Critic** 審核 5 大紅線，未達 85 分自動觸發 **Retry #2**（硬上限 2 次） | `src/lib/modelCatalog.ts`<br/>`POST /api/agent/verify` |
| **5. 站內實戰執行沙盒**<br/>*(Actionable Execution Sandbox)* | 僅給出建議步驟，使用者仍須自己從空白頁摸索 | 通過五大紅線驗證後，自動於站內沙盒執行 Step 1 產出可複製、可下載 `.md` 的高完成度成品（支援微調指令重跑） | `POST /api/agent/execute`<br/>`ResultsDashboard.tsx` |
| **6. 毫秒級隨時停止機制**<br/>*(Real-Time Abort Control)* | 按下送出後無法取消進行中的多步請求 | 全流程綁定原生 **`AbortController`**，執行途中點擊紅色 **`⏹ 立即停止 Agent`** 立即切斷連線、寫入 `STOPPED_BY_USER` 並保留已完成進度 | `abortRef.current.abort()`<br/>`AgentTracePanel.tsx` |
| **7. 四層防呆與優雅降級**<br/>*(4-Layer Guard & Zero-Crash)* | 遇無金鑰、限流或 JSON 雜訊直接跳 500 紅字崩潰 | 整合**同源防盜打、雙層滑動視窗限流、字數硬上限（500/300/1500）、抗雜訊 JSON 擷取與 `2026-12-22` 最新基準快照降級**，確保評審 **100% 零紅字當機** | `src/lib/guard.ts`<br/>`src/lib/json-extractor.ts` |

---

## 📊 2026/12 三巨頭最新前線模型基準表（`src/lib/modelCatalog.ts`）

全站「三巨頭最新前線模型看板（Live Model Pulse）」、Fallback 基準引擎與 Critic Freshness Gate 共用以下 `2026-12-22` 驗證快照：

| 陣營 | 2026/12 最新現役主力模型 | 最新多模態與核心功能入口 | Freshness Gate 黑名單（嚴禁推薦之退役／舊模型） |
| :--- | :--- | :--- | :--- |
| **Google**<br/>*(Gemini)* | • **`Gemini Helium`** (`gemini-helium`, **12/18 最新發布**, 1M 視窗免費／付費皆可用)<br/>• **`Gemini 4 Carbon / Neon`** (2026/11 頂級推理旗艦)<br/>• **`Gemini 4 Hydrogen`**、`Gemini 3.5 Flash-Lite` | `Nano Banana 3` (12/8 生圖編修)、`Gemini Omni 1.2 Flash` (生影)、`Lyria 4` (配樂)、`Gemini 4 Live Duplex 1`、`Gemini Canvas`、`Deep Research` | ❌ `gemini-2.5-flash` (12/1 已棄用)、`gemini-4-argon` (12/15 已棄用)、`Gemini 1.5 / 2.0` |
| **OpenAI**<br/>*(ChatGPT)* | • **`GPT-6.3 Astra`** (**12/11 最新發布**, 旗艦深度推理／寫扣／研究)<br/>• **`GPT-6.2 Sol`** (2026/11 高速低成本多步驟主力)<br/>• `GPT-6.2 Astra`、`GPT-6.1 Terra`、`GPT-6 Luna` | `ChatGPT Responses`、`ChatGPT Canvas`、`Deep Research Agents` | ❌ `GPT-5.6 Sol/Terra` (12/23 退役)、`GPT-4o`、`GPT-4.5`、`o1`、`o3` |
| **Anthropic**<br/>*(Claude)* | • **`Claude Fable 5.2`** (2026/11 長程 Agent 與複雜推理旗艦)<br/>• **`Claude Opus 5.6`** (長程寫扣與知識工作主力)<br/>• **`Claude Sonnet 5.6`** (高 CP 平衡主力)、`Claude Haiku 5.5` | `Claude Conjectures` (**12/18 最新科學探索**)、`Claude Code + MCP Tunnels`、`Managed Agents`、`Artifacts` | ❌ `Claude 3.5 / 3.7`、`Claude 4 / 4.5` |

---

## 🔄 系統狀態機架構圖（Mermaid State Machine）

```mermaid
flowchart TD
    Start(["使用者輸入需求 / 點選一鍵測試情境"]) --> Guard["四層 API 安全防護 (src/lib/guard.ts)<br/>同源檢查 · 滑動視窗限流 · 字數硬上限 · 無縫快照降級"]

    Guard --> FastRouter["Model Tier Router (Fast Tier)<br/>預設 gemini-3.5-flash-lite"]
    FastRouter --> Triage["Stage 1: Triage 意圖診斷<br/>POST /api/agent/triage"]

    Triage -->|"needsClarification = true<br/>(描述 < 20 字或缺少交付脈絡)"| Clarify["Clarify 互動補問卡片<br/>最多 2 題 × 每題 3 個快選按鈕"]
    Triage -->|"needsClarification = false"| MainRouter["Model Tier Router (Main Tier + 三段容錯)<br/>gemini-helium → gemini-4-hydrogen → gemini-3.5-flash-lite"]
    Clarify -->|"送出補充條件 / 略過直行"| MainRouter

    MainRouter --> SearchPlan["Stage 2: 動態日期注入 + Google Search 聯網編排<br/>POST /api/agent/plan (強制覆蓋三巨頭 2026/12 最新模型)"]

    SearchPlan --> FreshnessGate{"Stage 3a: Freshness Gate 確定性黑名單<br/>掃描是否誤用已退役舊世代模型?"}
    FreshnessGate -->|"命中過時黑名單!<br/>freshnessPassed = false · 強制壓至 < 70 分"| RetryLoop["寫入軌跡重試日誌 (上限 2 次)<br/>攜帶替換工單觸發 Retry #2"]
    FreshnessGate -->|"100% 符合 2026/12 最新陣容"| CriticAI{"Stage 3b: Independent Critic 語意審查<br/>POST /api/agent/verify (5 大紅線 >= 85 分?)"}

    CriticAI -->|"score < 85 且 retryCount < 2<br/>(如免費平替配額或交接契約不足)"| RetryLoop
    RetryLoop --> SearchPlan

    CriticAI -->|"score >= 85 審查通過<br/>(或達重試上限 2 次自動收斂)"| Sandbox["Stage 4: Sandbox 站內實戰執行<br/>POST /api/agent/execute (gemini-helium)"]

    Sandbox --> Done(["READY 閉環完成<br/>三層最新模型規格卡 · 匯出工作流 .md · 下載 Step 1 成品"])

    Triage -.->|"點擊 ⏹ 立即停止 Agent<br/>AbortController.abort()"| Stopped(["STOPPED_BY_USER<br/>毫秒級切斷請求並完整保留已產出進度"])
    SearchPlan -.->|"點擊 ⏹ 立即停止 Agent"| Stopped
    CriticAI -.->|"點擊 ⏹ 立即停止 Agent"| Stopped
    Sandbox -.->|"點擊 ⏹ 立即停止 Agent"| Stopped
```

---

## ⚡ 評審 60 秒快速體驗指南

1. **測「輕量路由主動補問（`gemini-3.5-flash-lite`）」**
   - 點擊左側 **`🧪 測試主動補問：「我想用 AI 做期末報告」`**，1 秒內觀測軌跡印出 `MODEL: gemini-3.5-flash-lite` 並彈出雙題快選補問卡。
2. **測「Freshness Gate 過時模型攔截與自動升級重試（64 分 → 95 分）」**
   - 點擊右側頂部「三巨頭最新前線模型看板」右上角的 **`實測攔截過時模型`** 按鈕。
   - **預期行為**：系統將含退役舊模型的測試樣本送入 `/api/agent/verify`，Critic 的 **Freshness Gate** 立即攔截並壓低至 **`64/100 BLOCKED`**，自動觸發 **Retry #2** 重跑 `/api/agent/plan`，全數升級為 `Gemini Helium` / `Claude Opus 5.6` / `GPT-6.3 Astra` 後以 **`95/100 PASS`** 通過並產出沙盒成品！
3. **測「2026/12 最新跨模態與單一訂閱最佳化情境」**
   - 點擊 **`🎓 大學生免費黨`**（免費體驗 12/18 最新 `Gemini Helium` 1M 視窗）、**`💻 開發者單訂 Claude`**（`Claude Opus 5.6` + `Gemini Helium` + `GPT-6.3 Astra`）或 **`🎬 創作者全工具`**（`Gemini Helium` + `Nano Banana 3` + `Gemini Omni 1.2 Flash` + `Claude Sonnet 5.6` + `GPT-6.2 Sol`）。
4. **測「AbortController 隨時停止」與「重新聯網核對最新模型」**
   - 執行途中點擊紅色 **`⏹ 立即停止 Agent`** 驗證即時中止；或點擊模型看板 **`🔄 重新聯網核對最新模型`** 即時更新查證時間戳。

---

## 🚀 本機啟動步驟與環境變數安全說明

### 1. 安裝相依套件
```bash
git clone <your-github-repo-url>
cd triflow-agent
npm install
```

### 2. 設定環境變數（零硬編碼金鑰規範）
本專案**絕對不在任何程式碼中寫死 API Key**，且 `.gitignore` 與 `.vercelignore` 已嚴格排除 `.env.local` 與 `.env*.local`。

```bash
cp .env.example .env.local
```

打開 `.env.local` 填入您的 Gemini API Key（若留空未填，全站亦會自動以 `2026-12-22` 最新模型保護快照零報錯運行）：
```env
GEMINI_API_KEY=your_actual_gemini_api_key

# 選填：2026/12 分層模型路由覆寫（預設已採用最新官方陣容）
# GEMINI_FAST_MODEL=gemini-3.5-flash-lite
# GEMINI_MAIN_MODEL=gemini-helium
```

### 3. 開發預覽與生產級打包檢查
```bash
npm run dev
npm run build
npm run start
```

---

## 📂 專案目錄結構

```text
triflow-agent/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── models/latest/route.ts # 每小時官方白名單自動巡檢雷達 API (1h Edge Cache)
│   │   │   └── agent/
│   │   │       ├── triage/route.ts    # 階段 1 (Fast Tier)：需求診斷與主動補問
│   │   │       ├── plan/route.ts      # 階段 2 (Main Tier)：動態日期注入 + Google Search 聯網編排
│   │   │       ├── verify/route.ts    # 階段 3 (Main Tier)：Freshness Gate 黑名單 + AI 五大紅線自檢
│   │   │       ├── execute/route.ts   # 階段 4 (Main Tier)：站內 Step 1 實戰沙盒成品生成
│   │   │       ├── pulse/route.ts     # 模型看板 (Fast Tier)：重新聯網核對 2026/12 最新模型動態
│   │   │       └── status/route.ts    # 零機密分層路由狀態與基準日期探針
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── LiveModelPulse.tsx     # 2026/12 三巨頭最新前線模型看板 + 新鮮度信任徽章
│   │   ├── TriFlowWorkspace.tsx   # 核心 Agent 狀態機、過時模型攔截演練與 AbortController
│   │   ├── AgentTracePanel.tsx    # 即時 Agent 執行軌跡（含分層底層 [MODEL: ...] 標籤）
│   │   ├── ResultsDashboard.tsx   # 三層精準步驟卡、五大紅線驗收明細與 Step 1 沙盒
│   │   ├── MarkdownRenderer.tsx   # 零外部依賴 GFM 表格／程式碼渲染器
│   │   └── Modals.tsx             # BYOK 金鑰設定與分層路由架構說明視窗
│   ├── lib/
│   │   ├── modelCatalog.ts        # 2026-12-22 官方最新模型基準表與 Freshness Gate 黑名單掃描器
│   │   ├── officialModelRadar.ts  # 三巨頭官方白名單並行防超時自動偵測雷達引擎
│   │   ├── guard.ts               # 四層 API 防護 + 分層模型路由設定與無縫快照降級
│   │   ├── gemini.ts              # @google/genai 三段模型自動容錯備援封裝
│   │   ├── json-extractor.ts      # 平衡括號與抗雜訊 JSON 擷取器
│   │   └── fallback-scenarios.ts  # 100% 升級為 2026/12 最新陣容之四大情境降級庫
│   └── types/
│       └── agent.ts               # 前後端共用嚴格 TypeScript 型別契約
├── .env.example
├── .gitignore
├── .vercelignore
└── README.md
```
