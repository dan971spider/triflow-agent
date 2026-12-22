"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Bot,
  Check,
  HelpCircle,
  Radio,
  RotateCcw,
  Send,
  Settings,
  SkipForward,
  Sparkles,
  Square,
  Zap,
} from "lucide-react";
import {
  AgentPhase,
  AgentResponseMeta,
  ExecuteResponse,
  ModelPulseResponse,
  PlanResponse,
  TraceEntry,
  TriageResponse,
  VerifyResponse,
} from "@/types/agent";
import { countChars, INPUT_HARD_LIMITS } from "@/lib/guard";
import {
  DEFAULT_GEMINI_FAST_MODEL,
  DEFAULT_GEMINI_MAIN_MODEL,
  SNAPSHOT_VERIFIED_DATE,
} from "@/lib/modelCatalog";
import { AgentTracePanel } from "@/components/AgentTracePanel";
import { LiveModelPulse } from "@/components/LiveModelPulse";
import {
  ExecutedConfigSnapshot,
  Step3WorkflowView,
  Step4SandboxView,
} from "@/components/ResultsDashboard";
import {
  AgentTraceModal,
  JudgeGuideModal,
  SettingsModal,
} from "@/components/Modals";

const LOCAL_STORAGE_KEY = "triflow_custom_gemini_key";
const MAX_CRITIC_RETRIES = 2;

type WizardStep = 1 | 2 | 3 | 4;

const ROLE_OPTIONS = [
  { label: "🎓 大學生 / 研究者", value: "大學生 / 研究者" },
  { label: "💻 全端開發者 / 獨立開發", value: "全端開發者 / 獨立開發" },
  { label: "🎬 自媒體創作者 / 行銷", value: "自媒體創作者 / 行銷" },
  { label: "📊 產品經理 / 創業家", value: "產品經理 / 創業家" },
  { label: "💼 職場工作者 / 顧問", value: "職場工作者 / 顧問" },
];

const BUDGET_OPTIONS = [
  {
    label: "🎁 零元免費黨 ($0/月)",
    desc: "只用官方免費額度，絕不花錢",
    value: "零元免費黨 ($0/月)",
  },
  {
    label: "🟠 單訂 Claude Pro ($20/月)",
    desc: "榨乾主力 Claude，其餘搭免費版",
    value: "單訂 Claude Pro ($20/月)",
  },
  {
    label: "🟢 單訂 ChatGPT Plus ($20/月)",
    desc: "榨乾主力 ChatGPT，其餘搭免費版",
    value: "單訂 ChatGPT Plus ($20/月)",
  },
  {
    label: "🔵 單訂 Gemini 訂閱 ($20/月)",
    desc: "榨乾主力 Gemini，其餘搭免費版",
    value: "單訂 Gemini 訂閱 ($20/月)",
  },
  {
    label: "🚀 全工具訂閱 Pro ($60+/月)",
    desc: "三巨頭旗艦火力全開，追求極致產能",
    value: "全工具訂閱 Pro ($60+/月)",
  },
];

interface PresetScenario {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  role: string;
  budget: string;
  project: string;
}

const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: "clarify",
    title: "🧪 測試主動補問：「我想用 AI 做期末報告」",
    subtitle: "刻意輸入模糊短句，體驗 Agent 1 秒攔截並彈出快選補問",
    badge: "評審必測 · 主動補問",
    role: "大學生 / 研究者",
    budget: "零元免費黨 ($0/月)",
    project: "我想用 AI 做期末報告",
  },
  {
    id: "student",
    title: "🎓 大學生免費黨：3 天完成專題報告與簡報",
    subtitle: "免費體驗 12/18 最新 Gemini Helium 1M 視窗消化 15 篇論文",
    badge: "$0 免費額度接力",
    role: "大學生 / 研究者",
    budget: "零元免費黨 ($0/月)",
    project:
      "3 天內完成專題研究報告與口頭簡報：需消化 15 篇中英文論文 PDF、建立具真實引用出處的研究架構，並產出 12 頁上台簡報講稿與教授口試問答。",
  },
  {
    id: "dev",
    title: "💻 開發者單訂 Claude：一週上線訂閱制 SaaS MVP",
    subtitle: "串聯 Claude Opus 5.6 + Gemini Helium + GPT-6.3 Astra 紅隊審查",
    badge: "單一訂閱效益最大化",
    role: "全端開發者 / 獨立開發",
    budget: "單訂 Claude Pro ($20/月)",
    project:
      "一週內從零上線一個訂閱制 SaaS MVP：採用 Next.js + Supabase + 金流訂閱串接，需完成競品定價調研、RLS 資料庫設計、核心程式碼實作與資安審查。",
  },
  {
    id: "creator",
    title: "🎬 創作者全工具：每週量產 10 支短影音與分鏡",
    subtitle: "結合 Nano Banana 3 生圖 + Omni 1.2 Flash 生影 + Sonnet 5.6 口播",
    badge: "2026/12 跨模態量產",
    role: "自媒體創作者 / 行銷",
    budget: "全工具訂閱 Pro ($60+/月)",
    project:
      "每週量產 10 支高留存率短影音與分鏡腳本：鎖定科技乾貨賽道，需聯網追蹤每週最新國外趨勢、撰寫前 3 秒黃金鉤子口播稿與逐鏡視覺提示詞。",
  },
];

function nowTimeStr(): string {
  const d = new Date();
  return d.toTimeString().slice(0, 8);
}

function clampString(str: string, maxLen: number): string {
  const arr = Array.from(str);
  return arr.length <= maxLen ? str : arr.slice(0, maxLen).join("");
}

export function TriFlowWorkspace() {
  // Wizard Step Navigation (Never clears form or results on switch!)
  const [activeStep, setActiveStep] = useState<WizardStep>(1);
  const [selectedPresetId, setSelectedPresetId] = useState<string>("student");

  // Step 1 Form Inputs (Persistent top-level state)
  const [role, setRole] = useState<string>(PRESET_SCENARIOS[1].role);
  const [budget, setBudget] = useState<string>(PRESET_SCENARIOS[1].budget);
  const [project, setProject] = useState<string>(PRESET_SCENARIOS[1].project);

  // Snapshot of the options that produced the current `planData`
  const [executedConfig, setExecutedConfig] =
    useState<ExecutedConfigSnapshot | null>(null);

  // Settings switches
  const [strictMode, setStrictMode] = useState<boolean>(true);
  const [demoMode, setDemoMode] = useState<boolean>(false);

  // Server & Custom API Key + Tier Router status
  const [hasServerKey, setHasServerKey] = useState<boolean>(false);
  const [fastModelName, setFastModelName] = useState<string>(
    DEFAULT_GEMINI_FAST_MODEL
  );
  const [mainModelName, setMainModelName] = useState<string>(
    DEFAULT_GEMINI_MAIN_MODEL
  );
  const [customApiKey, setCustomApiKey] = useState<string>("");
  const [lastMeta, setLastMeta] = useState<AgentResponseMeta | null>(null);

  // Live Model Pulse state
  const [pulseData, setPulseData] = useState<ModelPulseResponse | null>(null);
  const [isRefreshingPulse, setIsRefreshingPulse] = useState<boolean>(false);

  // Top Navbar Modals
  const [pulseModalOpen, setPulseModalOpen] = useState<boolean>(false);
  const [traceModalOpen, setTraceModalOpen] = useState<boolean>(false);
  const [judgeModalOpen, setJudgeModalOpen] = useState<boolean>(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);

  // Agent State Machine
  const [phase, setPhase] = useState<AgentPhase>("IDLE");
  const [traces, setTraces] = useState<TraceEntry[]>([]);
  const [elapsedMs, setElapsedMs] = useState<number>(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Clarification state
  const [triageData, setTriageData] = useState<TriageResponse | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<
    Record<string, string>
  >({});
  const [customClarifyNote, setCustomClarifyNote] = useState<string>("");

  // Results & Sandbox state
  const [planData, setPlanData] = useState<PlanResponse | null>(null);
  const [criticHistory, setCriticHistory] = useState<
    Array<{ attempt: number; result: VerifyResponse }>
  >([]);
  const [latestVerify, setLatestVerify] = useState<VerifyResponse | null>(null);
  const [sandboxPrompt, setSandboxPrompt] = useState<string>("");
  const [sandboxResult, setSandboxResult] = useState<ExecuteResponse | null>(
    null
  );
  const [isSandboxOnlyRunning, setIsSandboxOnlyRunning] =
    useState<boolean>(false);

  // AbortController & timer refs
  const abortRef = useRef<AbortController | null>(null);
  const runStartedAtRef = useRef<number | null>(null);

  const scrollToTopSmooth = useCallback(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) setCustomApiKey(saved);
    } catch {
      // ignore storage errors
    }

    fetch("/api/agent/status")
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          data: {
            hasServerApiKey?: boolean;
            fastModel?: string;
            mainModel?: string;
          } | null
        ) => {
          if (!data) return;
          if (typeof data.hasServerApiKey === "boolean") {
            setHasServerKey(data.hasServerApiKey);
          }
          if (data.fastModel) setFastModelName(data.fastModel);
          if (data.mainModel) setMainModelName(data.mainModel);
        }
      )
      .catch(() => {
        // silent fallback
      });
  }, []);

  const handleSaveCustomKey = (newKey: string) => {
    setCustomApiKey(newKey);
    try {
      if (newKey) {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, newKey);
      } else {
        window.localStorage.removeItem(LOCAL_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
  };

  const isPipelineRunning =
    phase === "TRIAGE" ||
    phase === "PLANNING" ||
    phase === "VERIFYING" ||
    phase === "EXECUTING";

  useEffect(() => {
    if (!isPipelineRunning && !isSandboxOnlyRunning) return;
    if (!runStartedAtRef.current) {
      runStartedAtRef.current = Date.now();
    }
    const interval = setInterval(() => {
      if (runStartedAtRef.current) {
        setElapsedMs(Date.now() - runStartedAtRef.current);
      }
    }, 100);
    return () => clearInterval(interval);
  }, [isPipelineRunning, isSandboxOnlyRunning]);

  const appendTrace = useCallback((entry: Omit<TraceEntry, "timestamp">) => {
    setTraces((prev) => [...prev, { ...entry, timestamp: nowTimeStr() }]);
  }, []);

  const updateTraceById = useCallback(
    (id: string, patch: Partial<TraceEntry>) => {
      setTraces((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
      );
    },
    []
  );

  // Genuine AbortController cancellation ("⏹ 立即停止 Agent")
  const handleStopAgent = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsSandboxOnlyRunning(false);
    setPhase("STOPPED");

    setTraces((prev) => {
      const updated = prev.map((t) =>
        t.status === "running"
          ? {
              ...t,
              status: "stopped" as const,
              detail: `${t.detail}（已於執行途中接收 AbortSignal 即時中止）`,
            }
          : t
      );
      return [
        ...updated,
        {
          id: `stop-${Date.now()}`,
          tag: "STOPPED_BY_USER",
          title: "使用者手動停止 Agent 執行流程",
          detail:
            "已透過 AbortController 立即切斷進行中的網路請求，並完整保留目前已產出的設定與階段成果。",
          status: "stopped",
          toolBadge: "AbortController.abort()",
          timestamp: nowTimeStr(),
        },
      ];
    });
  }, []);

  // Refresh Live Model Pulse ("🔄 重新聯網核對最新模型")
  const handleRefreshPulse = async () => {
    setIsRefreshingPulse(true);
    const traceId = `pulse-${Date.now()}`;
    appendTrace({
      id: traceId,
      tag: "PULSE 最新模型聯網核對",
      title:
        "正在即時核對 OpenAI / Google DeepMind / Anthropic 2026/12 最新模型動態...",
      detail: "呼叫 POST /api/agent/pulse 檢索最新發布版本與棄用狀態。",
      status: "running",
      modelBadge: fastModelName,
      toolBadge: "googleSearch + /api/agent/pulse",
    });

    try {
      const res = await fetch("/api/agent/pulse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          demoMode,
          apiKey: customApiKey || undefined,
        }),
      });
      if (!res.ok) {
        throw new Error(`模型看板更新失敗 (${res.status})`);
      }
      const data = (await res.json()) as ModelPulseResponse;
      setPulseData(data);
      setLastMeta(data.meta);

      updateTraceById(traceId, {
        title:
          data.meta.mode === "live"
            ? `已完成即時聯網核對（${data.verifiedAt}）`
            : `已同步 ${data.snapshotDate} 最新模型基準快照`,
        detail: data.headline,
        status: "success",
        modelBadge: data.meta.modelId,
        durationMs: data.meta.latencyMs,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "核對發生錯誤";
      updateTraceById(traceId, {
        title: "模型看板核對已切換至內建基準保護快照",
        detail: msg,
        status: "warning",
      });
    } finally {
      setIsRefreshingPulse(false);
    }
  };

  // Run Step 4 Sandbox execution (called when user enters Step 4 or clicks Run in Step 4)
  const executeStep1Sandbox = useCallback(
    async (params: {
      targetProject: string;
      step1Title: string;
      promptText: string;
    }) => {
      const { targetProject, step1Title, promptText } = params;
      if (!promptText.trim()) return;

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setIsSandboxOnlyRunning(true);
      setErrorBanner(null);
      runStartedAtRef.current = Date.now();

      const traceId = `sandbox-${Date.now()}`;
      appendTrace({
        id: traceId,
        tag: "EXECUTE 站內沙盒實戰",
        title: `正在執行第一步：「${step1Title}」具體成品生成...`,
        detail: `呼叫 POST /api/agent/execute（指令長度：${countChars(
          promptText.trim()
        )} 字）`,
        status: "running",
        modelBadge: mainModelName,
        toolBadge: "POST /api/agent/execute",
      });

      try {
        const res = await fetch("/api/agent/execute", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            project: targetProject.trim(),
            stepTitle: step1Title,
            prompt: clampString(
              promptText.trim(),
              INPUT_HARD_LIMITS.prompt
            ),
            demoMode,
            apiKey: customApiKey || undefined,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errJson.error || `沙盒生成失敗 (${res.status})`
          );
        }

        const payload = (await res.json()) as ExecuteResponse;
        if (controller.signal.aborted) return;

        setSandboxResult(payload);
        setLastMeta(payload.meta);
        updateTraceById(traceId, {
          tag: "READY 沙盒成品就緒",
          title: `第一步具體成品生成完畢（共 ${payload.wordCount} 字結構化 Markdown）`,
          detail: payload.executionSummary,
          status: "success",
          modelBadge: payload.meta.modelId,
          durationMs: payload.meta.latencyMs,
        });
        setPhase("COMPLETED");
      } catch (err: unknown) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        const msg = err instanceof Error ? err.message : "沙盒生成發生錯誤";
        setErrorBanner(msg);
      } finally {
        setIsSandboxOnlyRunning(false);
        runStartedAtRef.current = null;
      }
    },
    [appendTrace, customApiKey, demoMode, mainModelName, updateTraceById]
  );

  // Core Stage 2 (Search & Plan) → Stage 3 (Critic & Freshness Gate Retry Loop) → Auto-switch to Step 3!
  const runPlanAndVerifyToStep3 = useCallback(
    async (params: {
      activeRole: string;
      activeBudget: string;
      activeProject: string;
      clarificationsText?: string;
      initialAttempt?: number;
      initialIssues?: string[];
      activeStrictMode: boolean;
      activeDemoMode: boolean;
      controller: AbortController;
    }) => {
      const {
        activeRole,
        activeBudget,
        activeProject,
        clarificationsText,
        initialAttempt = 1,
        initialIssues,
        activeStrictMode,
        activeDemoMode,
        controller,
      } = params;

      let attempt = initialAttempt;
      let retryCount = initialAttempt > 1 ? 1 : 0;
      let previousIssues: string[] | undefined = initialIssues;
      let verifiedPlan: PlanResponse | null = null;

      while (retryCount <= MAX_CRITIC_RETRIES) {
        if (controller.signal.aborted) return;

        // Stage 2: Google Search Grounding + Cross-Model Plan
        setPhase("PLANNING");
        const searchTraceId = `plan-${attempt}-${Date.now()}`;
        appendTrace({
          id: searchTraceId,
          tag:
            attempt === 1
              ? "TOOL: Google Search 聯網檢索"
              : `PLAN #${attempt} 針對瑕疵重編排`,
          title:
            attempt === 1
              ? "正在聯網查證 2026/12 三巨頭最新官方模型（Helium / GPT-6.3 Astra / Claude 5.6）與免費額度..."
              : `正在根據 Critic / Freshness Gate 退回工單執行第 ${attempt} 輪最新模型重修...`,
          detail:
            attempt === 1
              ? "動態注入當下日期並呼叫 POST /api/agent/plan 覆蓋三家官方模型庫。"
              : `重修項目：${(previousIssues ?? []).join("；")}`,
          status: "running",
          modelBadge: mainModelName,
          toolBadge: "googleSearch + /api/agent/plan",
        });

        const planRes = await fetch("/api/agent/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: activeRole,
            budget: activeBudget,
            project: activeProject,
            clarifications: clarificationsText || undefined,
            previousIssues,
            attempt,
            strictMode: activeStrictMode,
            demoMode: activeDemoMode,
            apiKey: customApiKey || undefined,
          }),
          signal: controller.signal,
        });

        if (!planRes.ok) {
          const errJson = (await planRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errJson.error || `規劃階段請求失敗 (${planRes.status})`
          );
        }

        const planPayload = (await planRes.json()) as PlanResponse;
        if (controller.signal.aborted) return;

        verifiedPlan = planPayload;
        setPlanData(planPayload);
        setExecutedConfig({
          role: activeRole,
          budget: activeBudget,
          project: activeProject,
        });
        setSandboxPrompt(planPayload.step1ExecutionPrompt);
        setSandboxResult(null);
        setLastMeta(planPayload.meta);

        const relayModels = planPayload.pipeline
          .map((s) => s.recommendedModel)
          .join(" → ");

        updateTraceById(searchTraceId, {
          tag:
            attempt === 1
              ? "TOOL: Google Search 聯網檢索"
              : `PLAN #${attempt} 最新模型重編排完成`,
          title:
            attempt === 1
              ? `聯網查證完成（擷取 ${planPayload.sources.length} 筆官方來源）並建立初版接力方案`
              : `第 ${attempt} 輪修正完成（100% 對齊 2026/12 最新模型、免費平替與交接契約）`,
          detail: `模型接力鏈：${relayModels}｜查證標記：${planPayload.verifiedAt}`,
          status: "success",
          modelBadge: planPayload.meta.modelId,
          durationMs: planPayload.meta.latencyMs,
        });

        if (attempt === 1) {
          appendTrace({
            id: `plan-node-${Date.now()}`,
            tag: "PLAN 跨模型編排",
            title: `已建立 ${planPayload.pipeline.length} 段式今昔對比與異質模型接力架構`,
            detail: planPayload.summary,
            status: "success",
            modelBadge: planPayload.meta.modelId,
            toolBadge: relayModels,
          });
        }

        // Stage 3: Critic & Freshness Gate Verification
        setPhase("VERIFYING");
        const verifyTraceId = `verify-${attempt}-${Date.now()}`;
        appendTrace({
          id: verifyTraceId,
          tag: `CRITIC & FRESHNESS GATE #${attempt}`,
          title:
            "獨立 Critic Agent 正在審核 5 大紅線（預算／跨模型／功能入口／交接度／反過時檢查）...",
          detail: activeStrictMode
            ? "嚴格審查模式開啟中：高標準查驗免費額度防斷鏈細節、交接契約與退役模型黑名單。"
            : "執行確定性反過時黑名單掃描與標準品質審查（通過門檻 >= 85 分）。",
          status: "running",
          modelBadge: mainModelName,
          toolBadge: "POST /api/agent/verify",
        });

        const { meta: _unusedMeta, ...planCore } = planPayload;
        void _unusedMeta;

        const verifyRes = await fetch("/api/agent/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: activeRole,
            budget: activeBudget,
            project: activeProject,
            plan: planCore,
            attempt,
            strictMode: activeStrictMode,
            demoMode: activeDemoMode,
            apiKey: customApiKey || undefined,
          }),
          signal: controller.signal,
        });

        if (!verifyRes.ok) {
          const errJson = (await verifyRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errJson.error || `自檢階段請求失敗 (${verifyRes.status})`
          );
        }

        const verifyPayload = (await verifyRes.json()) as VerifyResponse;
        if (controller.signal.aborted) return;

        setLatestVerify(verifyPayload);
        setCriticHistory((prev) => [
          ...prev,
          { attempt, result: verifyPayload },
        ]);
        setLastMeta(verifyPayload.meta);

        if (verifyPayload.passed) {
          updateTraceById(verifyTraceId, {
            tag:
              attempt > 1
                ? `CRITIC 複檢 ${verifyPayload.score}/100 通過`
                : `CRITIC 自檢 ${verifyPayload.score}/100 通過`,
            title:
              attempt > 1
                ? `自動重修通過！Freshness Gate 100% 合規，品質分數提升至 ${verifyPayload.score}/100`
                : `一次通過 Critic 五大紅線與反過時審查（${verifyPayload.score}/100 分）`,
            detail: verifyPayload.checks
              .map((c) => `✓ ${c.criterion}`)
              .join(" ｜ "),
            status: "success",
            modelBadge: verifyPayload.meta.modelId,
            scoreBadge: `${verifyPayload.score}/100 PASS`,
            durationMs: verifyPayload.meta.latencyMs,
          });
          break;
        }

        if (retryCount < MAX_CRITIC_RETRIES) {
          const nextAttempt = attempt + 1;
          const gateTag = !verifyPayload.freshnessPassed
            ? `FRESHNESS GATE 攔截過時模型 (${verifyPayload.score}/100) → 重試 #${nextAttempt}`
            : `CRITIC 自檢評分 ${verifyPayload.score}/100 → 自動觸發重試 #${nextAttempt}`;

          updateTraceById(verifyTraceId, {
            tag: gateTag,
            title: !verifyPayload.freshnessPassed
              ? `Freshness Gate 攔截舊世代模型！總分強制壓至 ${verifyPayload.score}/100 (<70)，自動重修升級為 2026/12 模型`
              : `發現可優化細節（${verifyPayload.score}/100 < 85 門檻），自動攜帶修正工單執行 Retry #${nextAttempt}！`,
            detail: `退回重修項目：\n${verifyPayload.issuesToFix
              .map((it, i) => `  ${i + 1}. ${it}`)
              .join("\n")}`,
            status: "warning",
            modelBadge: verifyPayload.meta.modelId,
            scoreBadge: `${verifyPayload.score}/100 RETRY`,
            durationMs: verifyPayload.meta.latencyMs,
          });

          previousIssues = verifyPayload.issuesToFix;
          retryCount++;
          attempt = nextAttempt;
          continue;
        } else {
          updateTraceById(verifyTraceId, {
            tag: `CRITIC 達重試上限 (${verifyPayload.score}/100)`,
            title: `已達最大重試上限（${MAX_CRITIC_RETRIES} 次），自動收斂並採用最佳方案`,
            detail: "防無限重試保護機制已生效，準備揭曉今昔對比與跨模型工作流。",
            status: "warning",
            modelBadge: verifyPayload.meta.modelId,
            scoreBadge: `${verifyPayload.score}/100 MAX_RETRY`,
            durationMs: verifyPayload.meta.latencyMs,
          });
          break;
        }
      }

      if (!verifiedPlan || controller.signal.aborted) return;

      setPhase("COMPLETED");

      // Brief beat so user registers green PASS state on Step 2, then smoothly reveal Step 3!
      await new Promise((r) => setTimeout(r, 480));
      if (controller.signal.aborted) return;
      setActiveStep(3);
      scrollToTopSmooth();
    },
    [appendTrace, customApiKey, mainModelName, scrollToTopSmooth, updateTraceById]
  );

  // Launch Agent from Step 1 (Transitions immediately to Step 2 Live Stage!)
  const launchAgentFromStep1 = useCallback(
    async (override?: { role: string; budget: string; project: string }) => {
      const activeRole = override ? override.role : role;
      const activeBudget = override ? override.budget : budget;
      const activeProject = (override ? override.project : project).trim();

      if (!activeProject) {
        setErrorBanner("請先輸入您最近在做的專案或任務描述，或點選上方快速範例。");
        return;
      }

      if (countChars(activeProject) > INPUT_HARD_LIMITS.project) {
        setErrorBanner(`專案描述請控制在 ${INPUT_HARD_LIMITS.project} 字以內。`);
        return;
      }

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setErrorBanner(null);
      setTraces([]);
      setTriageData(null);
      setSelectedOptions({});
      setCustomClarifyNote("");
      setCriticHistory([]);
      setElapsedMs(0);
      runStartedAtRef.current = Date.now();

      // Switch immediately to Step 2 Live Execution Stage!
      setActiveStep(2);
      scrollToTopSmooth();

      setPhase("TRIAGE");
      const triageTraceId = `triage-${Date.now()}`;
      appendTrace({
        id: triageTraceId,
        tag: "TRIAGE 意圖診斷",
        title: "輕量路由模型正在檢查需求具體度與產出條件...",
        detail: `身分：${activeRole}｜預算：${activeBudget}｜描述字數：${countChars(
          activeProject
        )} 字`,
        status: "running",
        modelBadge: fastModelName,
        toolBadge: "POST /api/agent/triage",
      });

      try {
        const triageRes = await fetch("/api/agent/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role: activeRole,
            budget: activeBudget,
            project: activeProject,
            strictMode,
            demoMode,
            apiKey: customApiKey || undefined,
          }),
          signal: controller.signal,
        });

        if (!triageRes.ok) {
          const errJson = (await triageRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            errJson.error || `需求診斷請求失敗 (${triageRes.status})`
          );
        }

        const triagePayload = (await triageRes.json()) as TriageResponse;
        if (controller.signal.aborted) return;

        setLastMeta(triagePayload.meta);

        if (triagePayload.needsClarification) {
          updateTraceById(triageTraceId, {
            title: "偵測到需求描述較為簡略，已攔截盲猜並啟動互動補問",
            detail: triagePayload.reason,
            status: "success",
            modelBadge: triagePayload.meta.modelId,
            durationMs: triagePayload.meta.latencyMs,
          });

          appendTrace({
            id: `clarify-wait-${Date.now()}`,
            tag: "CLARIFY 主動補問",
            title: `已生成 ${triagePayload.questions.length} 題關鍵釐清問題，請於上方補問方框點選快選選項`,
            detail: "點選快選即可秒速補齊脈絡，也可點擊「略過補問直接執行」。",
            status: "waiting",
            modelBadge: triagePayload.meta.modelId,
            toolBadge: "Human-in-the-Loop",
          });

          setTriageData(triagePayload);
          setPhase("CLARIFY");
          runStartedAtRef.current = null;
          return;
        }

        updateTraceById(triageTraceId, {
          title: "需求目標明確，分層路由自動切換至核心編排模型",
          detail: triagePayload.reason,
          status: "success",
          modelBadge: triagePayload.meta.modelId,
          durationMs: triagePayload.meta.latencyMs,
        });

        await runPlanAndVerifyToStep3({
          activeRole,
          activeBudget,
          activeProject,
          activeStrictMode: strictMode,
          activeDemoMode: demoMode,
          controller,
        });
      } catch (err: unknown) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        const msg =
          err instanceof Error ? err.message : "執行過程發生未預期錯誤";
        setErrorBanner(msg);
        setPhase("IDLE");
      } finally {
        runStartedAtRef.current = null;
      }
    },
    [
      appendTrace,
      budget,
      customApiKey,
      demoMode,
      fastModelName,
      project,
      role,
      runPlanAndVerifyToStep3,
      scrollToTopSmooth,
      strictMode,
      updateTraceById,
    ]
  );

  // Proceed after Step 2 Clarification Card
  const handleProceedFromClarification = async (skip: boolean) => {
    const composedParts: string[] = [];
    if (!skip && triageData) {
      for (const q of triageData.questions) {
        const picked = selectedOptions[q.id];
        if (picked) composedParts.push(picked);
      }
      if (customClarifyNote.trim()) {
        composedParts.push(customClarifyNote.trim());
      }
    }

    const combinedClarification = clampString(
      composedParts.join("；"),
      INPUT_HARD_LIMITS.clarifications
    );

    setTraces((prev) =>
      prev.map((t) =>
        t.status === "waiting"
          ? {
              ...t,
              status: "success",
              title: skip
                ? "使用者選擇略過補問，以通用最佳實踐啟動編排"
                : "已接收補充條件，切換核心模型啟動 2026/12 聯網編排",
              detail: skip
                ? "採用高彈性預設條件進入聯網查證。"
                : `補充條件：${combinedClarification || "已套用快選建議方向"}`,
            }
          : t
      )
    );

    setTriageData(null);

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    runStartedAtRef.current = Date.now();
    setErrorBanner(null);

    try {
      await runPlanAndVerifyToStep3({
        activeRole: role,
        activeBudget: budget,
        activeProject: project.trim(),
        clarificationsText: combinedClarification || undefined,
        activeStrictMode: strictMode,
        activeDemoMode: demoMode,
        controller,
      });
    } catch (err: unknown) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      const msg = err instanceof Error ? err.message : "接續編排過程發生錯誤";
      setErrorBanner(msg);
      setPhase("IDLE");
    } finally {
      runStartedAtRef.current = null;
    }
  };

  // Interactive Freshness Gate Drill (Triggered from Judge Modal or Model Pulse Modal)
  const handleTestFreshnessGateDrill = async () => {
    const activeProject = project.trim() || PRESET_SCENARIOS[2].project;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorBanner(null);
    setTraces([]);
    setTriageData(null);
    setCriticHistory([]);
    setElapsedMs(0);
    runStartedAtRef.current = Date.now();

    setActiveStep(2);
    scrollToTopSmooth();

    // ❌ Critic 過時黑名單壓力測試樣本（非推薦內容，僅用於驗證 Freshness Gate 攔截重修）
    const legacyPoisonedTestDraft: Omit<PlanResponse, "meta"> = {
      summary:
        "【Critic 過時黑名單攔截測試樣本】故意混入舊世代已退役模型以驗證 Freshness Gate。",
      capabilityDeltas: [
        {
          tool: "Gemini",
          featureName: "Gemini 2.5 (黑名單測試樣本)",
          oldWay: "傳統人工檢索",
          newWay: "故意填入已棄用的 Gemini 2.5 測試攔截",
          whyItMatters: "測試攔截",
        },
        {
          tool: "ChatGPT",
          featureName: "GPT-4o (黑名單測試樣本)",
          oldWay: "傳統人工整理",
          newWay: "故意填入已退役的 GPT-4o 測試攔截",
          whyItMatters: "測試攔截",
        },
      ],
      roiMetrics: {
        savedHoursPerWeek: "8 小時",
        recommendedStackCost: "US$ 20 / 月",
        freeAlternativeNote: "測試樣本",
        efficiencyBoostPercent: 180,
      },
      pipeline: [
        {
          stepNumber: 1,
          title: "黑名單測試節點 A",
          provider: "gemini",
          recommendedModel: "Gemini 2.5",
          releaseTag: "已棄用測試樣本",
          exactFeature: "舊版對話",
          whyThisTool: "測試 Freshness Gate",
          freeTierTip: "測試",
          readyPrompt: "測試指令",
        },
        {
          stepNumber: 2,
          title: "黑名單測試節點 B",
          provider: "claude",
          recommendedModel: "Claude 3.5",
          releaseTag: "已退役測試樣本",
          exactFeature: "舊版對話",
          whyThisTool: "測試 Freshness Gate",
          freeTierTip: "測試",
          readyPrompt: "測試指令",
        },
        {
          stepNumber: 3,
          title: "黑名單測試節點 C",
          provider: "chatgpt",
          recommendedModel: "GPT-4o",
          releaseTag: "已退役測試樣本",
          exactFeature: "舊版對話",
          whyThisTool: "測試 Freshness Gate",
          freeTierTip: "測試",
          readyPrompt: "測試指令",
        },
      ],
      step1ExecutionPrompt: "測試",
      sources: [],
      verifiedAt: SNAPSHOT_VERIFIED_DATE,
    };

    try {
      setPhase("VERIFYING");
      const drillTraceId = `drill-verify-${Date.now()}`;
      appendTrace({
        id: drillTraceId,
        tag: "FRESHNESS GATE 壓力測試",
        title:
          "已注入含退役舊模型（Gemini 2.5 / Claude 3.5 / GPT-4o）之測試草案，送交 /api/agent/verify 檢驗...",
        detail:
          "驗證 Critic 第 5 條硬性紅線是否能確定性攔截過時模型並觸發自動升級重試。",
        status: "running",
        modelBadge: mainModelName,
        toolBadge: "POST /api/agent/verify",
      });

      const verify1Res = await fetch("/api/agent/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          budget,
          project: activeProject,
          plan: legacyPoisonedTestDraft,
          attempt: 1,
          strictMode: true,
          demoMode,
          apiKey: customApiKey || undefined,
        }),
        signal: controller.signal,
      });

      if (!verify1Res.ok) {
        throw new Error(`Freshness Gate 測試請求失敗 (${verify1Res.status})`);
      }

      const verify1Payload = (await verify1Res.json()) as VerifyResponse;
      if (controller.signal.aborted) return;

      setCriticHistory([{ attempt: 1, result: verify1Payload }]);
      setLatestVerify(verify1Payload);
      setLastMeta(verify1Payload.meta);

      updateTraceById(drillTraceId, {
        tag: `FRESHNESS GATE 攔截成功 (${verify1Payload.score}/100) → 觸發 Retry #2`,
        title: `成功攔截過時模型！freshnessPassed = false，分數強制壓至 ${verify1Payload.score}/100 (<70)，立即啟動 Retry #2 升級為 2026/12 最新模型`,
        detail: verify1Payload.issuesToFix.join("\n"),
        status: "warning",
        modelBadge: verify1Payload.meta.modelId,
        scoreBadge: `${verify1Payload.score}/100 BLOCKED`,
        durationMs: verify1Payload.meta.latencyMs,
      });

      await runPlanAndVerifyToStep3({
        activeRole: role,
        activeBudget: budget,
        activeProject,
        initialAttempt: 2,
        initialIssues: verify1Payload.issuesToFix,
        activeStrictMode: strictMode,
        activeDemoMode: demoMode,
        controller,
      });
    } catch (err: unknown) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      const msg = err instanceof Error ? err.message : "攔截測試發生錯誤";
      setErrorBanner(msg);
      setPhase("IDLE");
    } finally {
      runStartedAtRef.current = null;
    }
  };

  // Navigate to Step 4 Sandbox (and auto-execute Step 1 if not yet generated!)
  const handleGoToStep4Sandbox = useCallback(() => {
    if (!planData) return;
    setActiveStep(4);
    scrollToTopSmooth();

    if (!sandboxResult && !isSandboxOnlyRunning) {
      const targetProj = executedConfig?.project || project;
      const step1Title =
        planData.pipeline[0]?.title || "Step 1 專案核心藍圖產出";
      void executeStep1Sandbox({
        targetProject: targetProj,
        step1Title,
        promptText: sandboxPrompt || planData.step1ExecutionPrompt,
      });
    }
  }, [
    executeStep1Sandbox,
    executedConfig,
    isSandboxOnlyRunning,
    planData,
    project,
    sandboxPrompt,
    sandboxResult,
    scrollToTopSmooth,
  ]);

  const hasAnyLiveKey = Boolean(customApiKey) || hasServerKey;
  const isLiveActive =
    !demoMode && hasAnyLiveKey && (!lastMeta || lastMeta.mode === "live");

  const projectCharCount = countChars(project);

  const hasUnappliedChanges = Boolean(
    planData &&
      executedConfig &&
      (executedConfig.role !== role ||
        executedConfig.budget !== budget ||
        executedConfig.project.trim() !== project.trim())
  );

  const composedClarifyPreview = [
    ...(triageData
      ? triageData.questions
          .map((q) => selectedOptions[q.id])
          .filter(Boolean)
      : []),
    customClarifyNote.trim(),
  ]
    .filter(Boolean)
    .join("；");
  const clarifyCharCount = countChars(composedClarifyPreview);

  const stepperItems: Array<{
    step: WizardStep;
    title: string;
    unlocked: boolean;
  }> = [
    { step: 1, title: "1. 設定情境與專案", unlocked: true },
    {
      step: 2,
      title: "2. Agent 診斷與編排",
      unlocked: traces.length > 0 || isPipelineRunning || phase !== "IDLE",
    },
    {
      step: 3,
      title: "3. 今昔對比與最新工作流",
      unlocked: Boolean(planData),
    },
    {
      step: 4,
      title: "4. 站內實戰沙盒",
      unlocked: Boolean(planData),
    },
  ];

  const handleStepClick = (step: WizardStep, unlocked: boolean) => {
    if (!unlocked) return;
    if (step === 4) {
      handleGoToStep4Sandbox();
      return;
    }
    setActiveStep(step);
    scrollToTopSmooth();
  };

  // Status dot color for "🤖 Agent 軌跡" button in Navbar
  const traceDotClass =
    isPipelineRunning || isSandboxOnlyRunning
      ? "bg-blue-400 animate-ping"
      : phase === "STOPPED"
      ? "bg-red-400"
      : phase === "CLARIFY"
      ? "bg-purple-400 animate-pulse"
      : latestVerify?.passed
      ? "bg-emerald-400"
      : "bg-slate-400";

  return (
    <div className="min-h-screen bg-[#090B10] bg-tech-grid flex flex-col">
      {/* Competition Official Website Style Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#090B10]/92 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 md:h-20 max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 md:px-6">
          {/* Left: Prominent Logo + Compact Status Badge */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setActiveStep(1);
                scrollToTopSmooth();
              }}
              className="flex items-center gap-3 text-left group"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-[#111520] shadow-inner group-hover:border-indigo-400 transition-colors">
                <div className="flex items-center gap-1">
                  <span className="h-3 w-2.5 rounded-full bg-[#10A37F]" />
                  <span className="h-4 w-2.5 rounded-full bg-gradient-to-b from-[#4285F4] to-[#9B72CB]" />
                  <span className="h-3 w-2.5 rounded-full bg-[#D97757]" />
                </div>
              </div>
              <span className="text-xl md:text-2xl font-extrabold tracking-tight text-[#F8FAFC]">
                TriFlow Agent
              </span>
            </button>

            {isLiveActive ? (
              <span
                title={lastMeta?.reasonText || "已連接即時聯網與分層模型路由"}
                className="inline-flex items-center rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-sm font-bold text-emerald-200"
              >
                🟢 即時聯網
              </span>
            ) : (
              <span
                title={
                  lastMeta?.reasonText ||
                  `目前使用 ${SNAPSHOT_VERIFIED_DATE} 最新模型基準快照（可於設定填入 API Key）`
                }
                className="inline-flex items-center rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-sm font-bold text-amber-200"
              >
                🟡 基準快照
              </span>
            )}
          </div>

          {/* Right: 4 Clean Official-Style Action Buttons */}
          <nav
            aria-label="主要功能選單"
            className="flex flex-wrap items-center gap-2 w-full md:w-auto"
          >
            <button
              type="button"
              onClick={() => setPulseModalOpen(true)}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#111520] px-3.5 py-2 text-sm md:text-base font-medium text-[#F8FAFC] hover:border-indigo-400 hover:bg-slate-800 transition-colors"
            >
              <Radio className="h-4 w-4 text-blue-400 shrink-0" />
              <span>📡 最新模型</span>
            </button>

            <button
              type="button"
              onClick={() => setTraceModalOpen(true)}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#111520] px-3.5 py-2 text-sm md:text-base font-medium text-[#F8FAFC] hover:border-indigo-400 hover:bg-slate-800 transition-colors"
            >
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span
                  className={`inline-flex h-2.5 w-2.5 rounded-full ${traceDotClass}`}
                />
              </span>
              <Bot className="h-4 w-4 text-cyan-300 hidden sm:inline shrink-0" />
              <span>🤖 Agent 軌跡</span>
              {latestVerify && (
                <span className="rounded-md bg-emerald-500/25 border border-emerald-400/40 px-1.5 py-0.5 font-mono text-sm font-bold text-emerald-200">
                  {latestVerify.score}分
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setJudgeModalOpen(true)}
              className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-500/20 to-indigo-500/20 px-4 py-2 text-sm md:text-base font-bold text-amber-100 hover:border-amber-300 hover:from-amber-500/30 hover:to-indigo-500/30 transition-all shadow-md shadow-amber-500/10"
            >
              <Award className="h-4 w-4 text-amber-300 shrink-0" />
              <span>🏆 評審入口</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#111520] px-3.5 py-2 text-sm md:text-base font-medium text-[#F8FAFC] hover:border-indigo-400 hover:bg-slate-800 transition-colors"
            >
              <Settings className="h-4 w-4 text-slate-300 shrink-0" />
              <span>⚙️ 設定</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Centered Container (max-w-5xl) */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 md:px-6 space-y-8">
        {/* Persistent Clickable 4-Step Stepper */}
        <nav
          aria-label="操作步驟進度條"
          className="rounded-2xl border border-slate-700/90 bg-[#111520] p-3 md:p-4 shadow-xl"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {stepperItems.map((item) => {
              const isCurrent = activeStep === item.step;
              const isDone =
                (item.step === 1 && Boolean(planData)) ||
                (item.step === 2 && Boolean(planData) && !isPipelineRunning) ||
                (item.step === 3 && Boolean(planData)) ||
                (item.step === 4 && Boolean(sandboxResult));

              return (
                <button
                  key={item.step}
                  type="button"
                  disabled={!item.unlocked}
                  onClick={() => handleStepClick(item.step, item.unlocked)}
                  className={`flex items-center justify-between gap-2 rounded-xl border-2 px-4 py-3 text-left text-sm md:text-base font-bold transition-all ${
                    isCurrent
                      ? "border-indigo-400 bg-indigo-600/30 text-white shadow-lg shadow-indigo-500/20"
                      : item.unlocked
                      ? "border-slate-700 bg-[#090B10] text-slate-200 hover:border-slate-500 hover:text-white cursor-pointer"
                      : "border-slate-800/80 bg-[#090B10]/40 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  <span>{item.title}</span>
                  {isDone && !isCurrent && (
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/25 border border-emerald-400/50 text-emerald-300">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        {errorBanner && (
          <div className="rounded-2xl border-2 border-amber-400/60 bg-amber-500/15 p-5 text-base md:text-lg font-semibold text-amber-100">
            ⚠️ {errorBanner}
          </div>
        )}

        {/* ==================== STEP 1: 設定情境與專案 ==================== */}
        {activeStep === 1 && (
          <div className="space-y-7">
            {/* Hero Intro */}
            <div className="space-y-3 text-center md:text-left">
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#F8FAFC] leading-tight">
                3 步幫你串起 2026/12 最新 ChatGPT × Gemini × Claude 工作流
              </h1>
              <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
                不用每家都花錢訂閱盲試！選好你的身分、預算與專案，Agent 會自動聯網查證最新官方模型、攔截過時舊做法，並生成一目了然的「今昔對比」與黃金接力指令。
              </p>
            </div>

            {/* Existing Plan Return / Re-run Banner when user jumps back to Step 1 */}
            {planData && (
              <div
                className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 p-5 md:p-6 ${
                  hasUnappliedChanges
                    ? "border-amber-400/70 bg-amber-500/15"
                    : "border-emerald-400/50 bg-emerald-500/10"
                }`}
              >
                <div className="space-y-1">
                  <div className="text-lg md:text-xl font-bold text-[#F8FAFC]">
                    {hasUnappliedChanges
                      ? "✏️ 您已修改選項（先前的今昔對比方案仍完整保留）"
                      : "✅ 您已有一份生成完畢的 2026/12 工作流方案"}
                  </div>
                  <p className="text-sm md:text-base text-[#CBD5E1]">
                    {hasUnappliedChanges
                      ? "點擊「套用新條件並重新編排」取得新方案，或隨時返回步驟 3 查看原方案。"
                      : "您可以直接修改下方任一條件重新編排，或點右側按鈕立即返回步驟 3。"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveStep(3);
                      scrollToTopSmooth();
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-900 px-5 py-3 text-base font-bold text-slate-100 hover:bg-slate-800 transition-colors"
                  >
                    <span>查看原今昔對比方案 →</span>
                  </button>

                  {hasUnappliedChanges && (
                    <button
                      type="button"
                      onClick={() => void launchAgentFromStep1()}
                      className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-base font-extrabold text-slate-950 hover:bg-amber-400 transition-colors"
                    >
                      <Zap className="h-5 w-5" />
                      <span>⚡ 套用新條件並重新編排</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quick Example Presets Box */}
            <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
                  ⚡ 一鍵快速體驗範例（點一下自動填好下方所有選項）
                </h2>
                <span className="text-sm font-semibold text-indigo-300">
                  含「測試主動補問」情境
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PRESET_SCENARIOS.map((preset) => {
                  const isSelected =
                    selectedPresetId === preset.id &&
                    project === preset.project &&
                    budget === preset.budget;

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedPresetId(preset.id);
                        setRole(preset.role);
                        setBudget(preset.budget);
                        setProject(preset.project);
                      }}
                      className={`flex flex-col justify-between rounded-2xl border-2 p-5 text-left transition-all space-y-3 ${
                        isSelected
                          ? "border-indigo-400 bg-indigo-500/20 shadow-lg shadow-indigo-500/15"
                          : "border-slate-700/90 bg-[#090B10] hover:border-slate-500 hover:bg-slate-900/80"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-2.5 py-1 text-sm font-bold text-indigo-200">
                            {preset.badge}
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 text-sm font-bold text-emerald-300">
                              <Check className="h-4 w-4" />
                              已填入下方
                            </span>
                          )}
                        </div>
                        <div className="text-base md:text-lg font-bold text-[#F8FAFC] leading-snug">
                          {preset.title}
                        </div>
                        <p className="text-sm md:text-base text-[#CBD5E1] leading-relaxed">
                          {preset.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Box 1: Your Role */}
            <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-4">
              <h2 className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
                ① 你的職業身分
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {ROLE_OPTIONS.map((item) => {
                  const active = role === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setRole(item.value)}
                      className={`flex items-center justify-between gap-2 rounded-xl border-2 px-4 py-4 text-left text-base md:text-lg font-bold transition-all ${
                        active
                          ? "border-indigo-400 bg-indigo-600/30 text-white shadow-md shadow-indigo-500/20"
                          : "border-slate-700 bg-[#090B10] text-slate-200 hover:border-slate-500 hover:text-white"
                      }`}
                    >
                      <span>{item.label}</span>
                      {active && (
                        <Check className="h-5 w-5 shrink-0 text-indigo-300" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Box 2: Existing Subscription / Budget */}
            <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-4">
              <div className="space-y-1">
                <h2 className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
                  ② 現有訂閱／每月預算
                </h2>
                <p className="text-sm md:text-base text-[#CBD5E1]">
                  獨立 Critic 審查員會嚴格把關預算紅線，零元免費黨絕不推薦強制付費功能
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {BUDGET_OPTIONS.map((item) => {
                  const active = budget === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setBudget(item.value)}
                      className={`flex items-start justify-between gap-3 rounded-xl border-2 p-4 text-left transition-all ${
                        active
                          ? "border-emerald-400 bg-emerald-500/20 text-white shadow-md shadow-emerald-500/15"
                          : "border-slate-700 bg-[#090B10] text-slate-200 hover:border-slate-500 hover:text-white"
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="text-base md:text-lg font-bold">
                          {item.label}
                        </div>
                        <div className="text-sm text-[#CBD5E1]">
                          {item.desc}
                        </div>
                      </div>
                      {active && (
                        <Check className="mt-1 h-5 w-5 shrink-0 text-emerald-300" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Box 3: Project Input */}
            <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label
                    htmlFor="project-main-textarea"
                    className="block text-xl md:text-2xl font-bold text-[#F8FAFC]"
                  >
                    ③ 最近在做的專案或任務目標
                  </label>
                  <p className="text-sm md:text-base text-[#CBD5E1] mt-1">
                    若描述少於 20 字或不夠具體，Agent 會在下一步主動詢問您關鍵細節
                  </p>
                </div>
                <span
                  className={`font-mono text-sm md:text-base font-bold ${
                    projectCharCount > INPUT_HARD_LIMITS.project
                      ? "text-red-400"
                      : "text-[#CBD5E1]"
                  }`}
                >
                  {projectCharCount} / {INPUT_HARD_LIMITS.project} 字
                </span>
              </div>

              <textarea
                id="project-main-textarea"
                rows={4}
                maxLength={INPUT_HARD_LIMITS.project}
                value={project}
                onChange={(e) => setProject(e.target.value)}
                placeholder="請描述你想完成的專案（例如：3 天內完成生成式 AI 專題研究報告與 12 頁口頭簡報，希望全程免費且文獻有真實出處...）"
                className="w-full rounded-2xl border-2 border-slate-700 bg-[#090B10] p-5 text-base md:text-lg text-[#F8FAFC] placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none leading-relaxed"
              />
            </section>

            {/* Bottom Mega Launch CTA */}
            <div className="flex flex-col sm:flex-row items-stretch gap-4 pt-2">
              <button
                type="button"
                disabled={isPipelineRunning || !project.trim()}
                onClick={() => void launchAgentFromStep1()}
                className="flex-1 inline-flex items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-purple-600 px-8 py-5 text-lg md:text-xl font-extrabold text-white shadow-2xl shadow-indigo-500/30 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-45 transition-all"
              >
                <Sparkles className="h-6 w-6 shrink-0" />
                <span>
                  {hasUnappliedChanges
                    ? "⚡ 套用新條件並重新編排 →"
                    : "🚀 啟動 TriFlow Agent 分析並生成今昔對比 →"}
                </span>
              </button>

              {planData && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveStep(3);
                    scrollToTopSmooth();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-600 bg-[#111520] px-6 py-5 text-base md:text-lg font-bold text-slate-100 hover:border-slate-400 hover:bg-slate-800 transition-colors"
                >
                  <span>直接看目前已生成方案</span>
                  <ArrowRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ==================== STEP 2: Agent 診斷與編排 ==================== */}
        {activeStep === 2 && (
          <div className="space-y-7">
            {/* Stage 2 Live Control Header */}
            <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="text-sm font-bold text-indigo-300 uppercase tracking-wider">
                    步驟 2 · Autonomous Agent Execution Stage
                  </div>
                  <h2 className="text-2xl md:text-3xl font-bold text-[#F8FAFC]">
                    {phase === "CLARIFY"
                      ? "💬 Agent 需要您補充 2 個關鍵細節"
                      : phase === "STOPPED"
                      ? "⏹ Agent 執行已由您手動停止"
                      : phase === "COMPLETED"
                      ? "✅ Agent 診斷、聯網編排與自檢已完成！"
                      : "🤖 TriFlow Agent 正在為您聯網查證與自檢編排..."}
                  </h2>
                  <p className="text-base md:text-lg text-[#CBD5E1]">
                    分層路由：{fastModelName}（輕量診斷）→ {mainModelName}（核心聯網與五大紅線自檢）
                  </p>
                </div>

                {/* Prominent Red Stop Button during active run */}
                {isPipelineRunning ? (
                  <button
                    type="button"
                    onClick={handleStopAgent}
                    className="inline-flex items-center justify-center gap-2.5 rounded-2xl border-2 border-red-500 bg-red-500/25 px-7 py-4 text-base md:text-lg font-extrabold text-red-100 shadow-xl shadow-red-500/25 hover:bg-red-500/40 animate-pulse transition-colors"
                  >
                    <Square className="h-5 w-5 fill-current text-red-300" />
                    <span>⏹ 立即停止 Agent</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveStep(1);
                        scrollToTopSmooth();
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#090B10] px-5 py-3 text-base font-bold text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
                    >
                      <ArrowLeft className="h-5 w-5" />
                      <span>返回步驟 1 修改條件</span>
                    </button>

                    {phase === "STOPPED" && (
                      <button
                        type="button"
                        onClick={() => void launchAgentFromStep1()}
                        className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-base font-bold text-white hover:bg-indigo-500 transition-colors"
                      >
                        <RotateCcw className="h-5 w-5" />
                        <span>重新啟動編排</span>
                      </button>
                    )}

                    {planData && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStep(3);
                          scrollToTopSmooth();
                        }}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-base font-extrabold text-white hover:bg-emerald-500 transition-colors"
                      >
                        <span>前往步驟 3 查看今昔對比 →</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Centerpiece Spacious Clarification Box (when needsClarification === true) */}
            {phase === "CLARIFY" && triageData && (
              <section className="rounded-2xl border-2 border-purple-400/75 bg-[#141726] p-6 md:p-8 shadow-2xl shadow-purple-500/15 space-y-6">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-purple-400/50 bg-purple-500/20 text-purple-200">
                    <HelpCircle className="h-7 w-7" />
                  </div>
                  <div className="space-y-1.5">
                    <span className="inline-block rounded-lg bg-purple-500/25 border border-purple-400/40 px-3 py-1 font-mono text-sm font-bold text-purple-200">
                      STAGE 1 · 主動意圖補問
                    </span>
                    <h3 className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
                      為了幫您挑出最精準的 2026/12 模型組合，請點選補充：
                    </h3>
                    <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
                      {triageData.reason}
                    </p>
                  </div>
                </div>

                <div className="space-y-5">
                  {triageData.questions.map((q) => (
                    <div
                      key={q.id}
                      className="rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 md:p-6 space-y-3.5"
                    >
                      <div className="text-lg md:text-xl font-bold text-[#F8FAFC]">
                        {q.question}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {q.quickOptions.map((opt) => {
                          const picked = selectedOptions[q.id] === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setSelectedOptions((prev) => ({
                                  ...prev,
                                  [q.id]: prev[q.id] === opt ? "" : opt,
                                }))
                              }
                              className={`flex items-center justify-between gap-2 rounded-xl border-2 p-4 text-left text-base font-bold transition-all leading-snug ${
                                picked
                                  ? "border-purple-400 bg-purple-500/30 text-white shadow-md shadow-purple-500/20"
                                  : "border-slate-700 bg-slate-900/90 text-slate-200 hover:border-slate-500 hover:text-white"
                              }`}
                            >
                              <span>{opt}</span>
                              {picked && (
                                <Check className="h-5 w-5 shrink-0 text-purple-200" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm md:text-base">
                      <label
                        htmlFor="clarify-custom-input"
                        className="font-semibold text-slate-200"
                      >
                        其他補充說明（選填，只點上方快選按鈕即可直接送出）
                      </label>
                      <span
                        className={`font-mono text-sm font-bold ${
                          clarifyCharCount > INPUT_HARD_LIMITS.clarifications
                            ? "text-red-400"
                            : "text-[#CBD5E1]"
                        }`}
                      >
                        合計 {clarifyCharCount} /{" "}
                        {INPUT_HARD_LIMITS.clarifications} 字
                      </span>
                    </div>
                    <input
                      id="clarify-custom-input"
                      type="text"
                      maxLength={200}
                      value={customClarifyNote}
                      onChange={(e) => setCustomClarifyNote(e.target.value)}
                      placeholder="例如：希望下週二前完成、偏向台灣本土案例..."
                      className="w-full rounded-xl border-2 border-slate-700 bg-[#090B10] px-4 py-3.5 text-base md:text-lg text-[#F8FAFC] placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleProceedFromClarification(false)}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-2xl bg-purple-600 px-6 py-4 text-base md:text-lg font-extrabold text-white hover:bg-purple-500 transition-colors shadow-lg shadow-purple-500/25"
                  >
                    <Send className="h-5 w-5" />
                    <span>✨ 送出補充並繼續編排 →</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleProceedFromClarification(true)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-600 bg-slate-900 px-6 py-4 text-base md:text-lg font-bold text-slate-200 hover:border-slate-400 hover:text-white transition-colors"
                  >
                    <SkipForward className="h-5 w-5" />
                    <span>略過補問直接執行</span>
                  </button>
                </div>
              </section>
            )}

            {/* Full-Width Large-Font Live Agent Trace */}
            <AgentTracePanel
              phase={phase}
              traces={traces}
              elapsedMs={elapsedMs}
            />
          </div>
        )}

        {/* ==================== STEP 3: 今昔對比與最新工作流 ==================== */}
        {activeStep === 3 && planData && (
          <Step3WorkflowView
            executedConfig={
              executedConfig ?? { role, budget, project: project.trim() }
            }
            hasUnappliedChanges={hasUnappliedChanges}
            onEditOptions={() => {
              setActiveStep(1);
              scrollToTopSmooth();
            }}
            onReRunWithNewOptions={() => void launchAgentFromStep1()}
            onOpenTraceModal={() => setTraceModalOpen(true)}
            onProceedToStep4={handleGoToStep4Sandbox}
            plan={planData}
            criticHistory={criticHistory}
            latestVerify={latestVerify}
            sandboxResult={sandboxResult}
          />
        )}

        {/* ==================== STEP 4: 站內實戰沙盒 ==================== */}
        {activeStep === 4 && planData && (
          <Step4SandboxView
            plan={planData}
            latestVerify={latestVerify}
            sandboxPrompt={sandboxPrompt}
            onSandboxPromptChange={setSandboxPrompt}
            sandboxResult={sandboxResult}
            isSandboxRunning={isSandboxOnlyRunning}
            onRunSandbox={() =>
              void executeStep1Sandbox({
                targetProject: executedConfig?.project || project,
                step1Title:
                  planData.pipeline[0]?.title || "Step 1 專案核心藍圖產出",
                promptText: sandboxPrompt,
              })
            }
            onStopSandbox={handleStopAgent}
            onBackToStep3={() => {
              setActiveStep(3);
              scrollToTopSmooth();
            }}
          />
        )}
      </main>

      {/* Clean Legible Footer */}
      <footer className="mt-12 border-t border-slate-800/90 py-6 text-center text-sm text-[#CBD5E1]">
        <div className="mx-auto max-w-5xl px-4 md:px-6 flex flex-wrap items-center justify-between gap-3">
          <span>
            TriFlow Agent — 2026/12 最新三巨頭（GPT-6.3 Astra × Gemini Helium × Claude 5.6）自主編排系統
          </span>
          <span className="font-mono text-sm text-slate-400">
            Model Tier Routing · Freshness Gate · 4-Layer API Guard
          </span>
        </div>
      </footer>

      {/* 4 Official Navbar Modals */}
      <LiveModelPulse
        open={pulseModalOpen}
        onClose={() => setPulseModalOpen(false)}
        pulseData={pulseData}
        latestMeta={lastMeta}
        isRefreshingPulse={isRefreshingPulse}
        onRefreshPulse={() => void handleRefreshPulse()}
        isPipelineRunning={isPipelineRunning || isSandboxOnlyRunning}
        onTestFreshnessGate={() => void handleTestFreshnessGateDrill()}
      />

      <AgentTraceModal
        open={traceModalOpen}
        onClose={() => setTraceModalOpen(false)}
        phase={phase}
        traces={traces}
        elapsedMs={elapsedMs}
        latestVerify={latestVerify}
      />

      <JudgeGuideModal
        open={judgeModalOpen}
        onClose={() => setJudgeModalOpen(false)}
        onQuickTestClarify={() => {
          const p = PRESET_SCENARIOS[0];
          setSelectedPresetId(p.id);
          setRole(p.role);
          setBudget(p.budget);
          setProject(p.project);
          void launchAgentFromStep1({
            role: p.role,
            budget: p.budget,
            project: p.project,
          });
        }}
        onQuickTestFreshnessGate={() => void handleTestFreshnessGateDrill()}
        onQuickTestFullRun={() => {
          const p = PRESET_SCENARIOS[1];
          setSelectedPresetId(p.id);
          setRole(p.role);
          setBudget(p.budget);
          setProject(p.project);
          void launchAgentFromStep1({
            role: p.role,
            budget: p.budget,
            project: p.project,
          });
        }}
      />

      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        demoMode={demoMode}
        onToggleDemoMode={setDemoMode}
        strictMode={strictMode}
        onToggleStrictMode={setStrictMode}
        savedKey={customApiKey}
        onSaveKey={handleSaveCustomKey}
        hasServerKey={hasServerKey}
      />
    </div>
  );
}
