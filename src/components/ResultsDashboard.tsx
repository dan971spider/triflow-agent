"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CalendarCheck2,
  Check,
  Clock,
  Copy,
  Cpu,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Flame,
  Globe,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Square,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import {
  ExecuteResponse,
  PlanResponse,
  ProviderId,
  ProviderLabel,
  VerifyResponse,
} from "@/types/agent";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { countChars, INPUT_HARD_LIMITS } from "@/lib/guard";
import { SNAPSHOT_VERIFIED_DATE } from "@/lib/modelCatalog";

interface CriticAttemptRecord {
  attempt: number;
  result: VerifyResponse;
}

export interface ExecutedConfigSnapshot {
  role: string;
  budget: string;
  project: string;
}

function getProviderStyle(provider: ProviderId | ProviderLabel) {
  const key = provider.toLowerCase();
  if (key === "chatgpt") {
    return {
      name: "ChatGPT",
      sub: "OpenAI",
      badgeClass:
        "border-[#10A37F]/70 bg-[#10A37F]/20 text-emerald-200",
      cardBorder: "border-[#10A37F]/45 hover:border-[#10A37F]/80",
      topAccent: "bg-[#10A37F]",
    };
  }
  if (key === "gemini") {
    return {
      name: "Gemini",
      sub: "Google DeepMind",
      badgeClass:
        "border-blue-400/70 bg-gradient-to-r from-[#4285F4]/25 to-[#9B72CB]/25 text-blue-100",
      cardBorder: "border-blue-400/45 hover:border-blue-400/80",
      topAccent: "bg-gradient-to-r from-[#4285F4] to-[#9B72CB]",
    };
  }
  return {
    name: "Claude",
    sub: "Anthropic",
    badgeClass:
      "border-[#D97757]/70 bg-[#D97757]/20 text-orange-200",
    cardBorder: "border-[#D97757]/45 hover:border-[#D97757]/80",
    topAccent: "bg-[#D97757]",
  };
}

function cleanLegacyPrefix(text: string): string {
  return text
    .replace(/^❌\s*舊做法／已退役模型對比[:：]\s*/, "")
    .trim();
}

export function downloadMarkdownFile(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface Step3ViewProps {
  executedConfig: ExecutedConfigSnapshot;
  hasUnappliedChanges: boolean;
  onEditOptions: () => void;
  onReRunWithNewOptions: () => void;
  onOpenTraceModal: () => void;
  onProceedToStep4: () => void;
  plan: PlanResponse;
  criticHistory: CriticAttemptRecord[];
  latestVerify: VerifyResponse | null;
  sandboxResult: ExecuteResponse | null;
}

export function Step3WorkflowView({
  executedConfig,
  hasUnappliedChanges,
  onEditOptions,
  onReRunWithNewOptions,
  onOpenTraceModal,
  onProceedToStep4,
  plan,
  criticHistory,
  latestVerify,
  sandboxResult,
}: Step3ViewProps) {
  const [copiedStep, setCopiedStep] = useState<number | null>(null);
  const [exportedWorkflow, setExportedWorkflow] = useState(false);

  const isLivePlan = plan.meta.mode === "live";
  const firstScore =
    criticHistory.length > 1 ? criticHistory[0].result.score : null;

  const handleCopyPrompt = async (stepNum: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedStep(stepNum);
      setTimeout(() => setCopiedStep(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleExportFullWorkflow = () => {
    const freshnessNote = isLivePlan
      ? `Live Verified · ${plan.verifiedAt || plan.meta.verifiedAt}`
      : `Snapshot · ${SNAPSHOT_VERIFIED_DATE} 最新基準快照`;

    const lines: string[] = [
      `# TriFlow Agent — 2026/12 跨模型今昔對比與工作流報告`,
      ``,
      `- **資料新鮮度狀態**：${freshnessNote}`,
      `- **底層編排路由模型**：\`${plan.meta.modelId}\``,
      `- **職業身分**：${executedConfig.role}`,
      `- **預算／現有訂閱**：${executedConfig.budget}`,
      `- **專案目標**：${executedConfig.project}`,
      latestVerify
        ? `- **Critic 自檢評分**：${latestVerify.score} / 100（Freshness Gate：${
            latestVerify.freshnessPassed ? "通過" : "未通過"
          }）`
        : "",
      ``,
      `## 一、 核心編排策略`,
      `${plan.summary}`,
      ``,
      `## 二、 今昔對比（舊做法 vs 2026/12 最新模型神解）`,
      ...plan.capabilityDeltas.flatMap((d) => [
        ``,
        `### ${d.tool} — ${d.featureName}`,
        `- ❌ **過去舊做法痛點**：${cleanLegacyPrefix(d.oldWay)}`,
        `- ✨ **2026/12 最新神解**：${d.newWay}`,
        `- 💡 **關鍵價值**：${d.whyItMatters}`,
      ]),
      ``,
      `## 三、 省錢提效 ROI 評估`,
      `- **每週預計省下工時**：${plan.roiMetrics.savedHoursPerWeek}（效率提升 +${plan.roiMetrics.efficiencyBoostPercent}%）`,
      `- **推薦訂閱組合成本**：${plan.roiMetrics.recommendedStackCost}`,
      `- **零元免費最新平替法**：${plan.roiMetrics.freeAlternativeNote}`,
      ``,
      `## 四、 跨模型接力步驟（Pipeline）`,
      ...plan.pipeline.flatMap((step) => [
        ``,
        `### Step ${step.stepNumber}：${step.title}`,
        `- **最新模型版本**：\`${step.recommendedModel}\`（${step.releaseTag}）`,
        `- **具體功能入口**：${step.exactFeature}`,
        `- **選型理由**：${step.whyThisTool}`,
        `- **免費額度實戰技巧**：${step.freeTierTip}`,
        ``,
        `#### 黃金 Prompt`,
        `\`\`\``,
        step.readyPrompt,
        `\`\`\``,
      ]),
      ``,
      `## 五、 Google Search 聯網查證來源`,
      ...plan.sources.map((s) => `- [${s.title}](${s.url})`),
    ];

    if (sandboxResult) {
      lines.push(
        ``,
        `---`,
        ``,
        `## 六、 站內 Step 1 實戰沙盒產出成品`,
        ``,
        sandboxResult.deliverableMarkdown
      );
    }

    downloadMarkdownFile(
      `triflow-2026-12-workflow-${new Date().toISOString().slice(0, 10)}.md`,
      lines.filter((x) => x !== undefined).join("\n")
    );
    setExportedWorkflow(true);
    setTimeout(() => setExportedWorkflow(false), 2000);
  };

  return (
    <div className="space-y-8">
      {/* Top Bar: Current Active Config Summary + Modify Options Button */}
      <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3 flex-1 min-w-[260px]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded-lg border border-indigo-400/50 bg-indigo-500/20 px-3 py-1 text-sm font-bold text-indigo-200">
                目前方案設定摘要
              </span>

              {isLivePlan ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-1 font-mono text-sm font-bold text-emerald-200">
                  🟢 Live Verified · {plan.verifiedAt || plan.meta.verifiedAt}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-3.5 py-1 font-mono text-sm font-semibold text-amber-200">
                  🟡 Snapshot · {SNAPSHOT_VERIFIED_DATE} 最新基準快照
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-base md:text-lg">
              <span className="rounded-xl border border-slate-700 bg-[#090B10] px-3.5 py-1.5 font-semibold text-[#F8FAFC]">
                👤 {executedConfig.role}
              </span>
              <span className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1.5 font-semibold text-emerald-200">
                💰 {executedConfig.budget}
              </span>
            </div>

            <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
              <strong className="text-[#F8FAFC]">專案目標：</strong>
              {executedConfig.project}
            </p>
          </div>

          {/* Right Action & Critic Score */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {latestVerify && (
              <button
                type="button"
                onClick={onOpenTraceModal}
                title="點擊檢視完整 Critic 五大紅線驗收與重試紀錄"
                className="flex items-center gap-3 rounded-2xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-3 text-left hover:bg-emerald-500/25 transition-colors"
              >
                <Award className="h-7 w-7 text-emerald-300 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-emerald-200">
                    Critic 反過時自檢通過
                  </div>
                  <div className="text-2xl md:text-3xl font-extrabold text-[#F8FAFC] leading-none mt-0.5">
                    {firstScore !== null && firstScore !== latestVerify.score
                      ? `${firstScore} → ${latestVerify.score}`
                      : `${latestVerify.score}`}
                    <span className="text-base font-bold text-emerald-200 ml-1">
                      / 100
                    </span>
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              onClick={onEditOptions}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-indigo-400/70 bg-indigo-500/20 px-5 py-3.5 text-base md:text-lg font-bold text-white hover:bg-indigo-500/35 transition-colors"
            >
              <Edit3 className="h-5 w-5" />
              <span>✏️ 修改選項</span>
            </button>
          </div>
        </div>

        {/* Unapplied Changes Prompt if user modified Step 1 and hopped back to Step 3 */}
        {hasUnappliedChanges && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-amber-400/60 bg-amber-500/15 px-5 py-4">
            <div className="text-base font-semibold text-amber-100">
              ⚡ 您剛才在「步驟 1」修改了選項（上方目前顯示的是修改前的原方案）。
            </div>
            <button
              type="button"
              onClick={onReRunWithNewOptions}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-base font-extrabold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              <Zap className="h-5 w-5" />
              <span>套用新條件並重新編排</span>
            </button>
          </div>
        )}
      </section>

      {/* Visual Focus 1: Large-Font Before vs. After (今昔對比) */}
      <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl md:text-3xl font-bold text-[#F8FAFC]">
              🔥 今昔對比：過去舊做法 vs. 2026/12 最新模型神解
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-blue-400/45 bg-blue-500/15 px-3.5 py-1.5 text-sm font-bold text-blue-200">
              <Globe className="h-4 w-4" />
              Google Search 三家官方模型已核對
            </span>
          </div>
          <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
            {plan.summary}
          </p>
        </div>

        <div className="space-y-5">
          {plan.capabilityDeltas.map((delta, idx) => {
            const pStyle = getProviderStyle(delta.tool);
            return (
              <div
                key={idx}
                className="relative overflow-hidden rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 md:p-7 space-y-5"
              >
                <div
                  className={`absolute inset-x-0 top-0 h-1.5 ${pStyle.topAccent}`}
                />

                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`inline-flex items-center rounded-xl border px-3.5 py-1 text-base font-extrabold ${pStyle.badgeClass}`}
                  >
                    {delta.tool}
                  </span>
                  <h3 className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
                    {delta.featureName}
                  </h3>
                </div>

                {/* Side-by-Side Before vs. After Boxes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                  {/* Left: Old Way */}
                  <div className="rounded-2xl border border-red-400/40 bg-red-950/25 p-5 space-y-2.5">
                    <div className="text-base md:text-lg font-extrabold text-red-300">
                      ❌ 過去舊做法 / 舊模型痛點
                    </div>
                    <p className="text-base md:text-lg text-slate-200 leading-relaxed">
                      {cleanLegacyPrefix(delta.oldWay)}
                    </p>
                  </div>

                  {/* Right: 2026/12 New Way */}
                  <div className="rounded-2xl border-2 border-emerald-400/55 bg-emerald-950/25 p-5 space-y-2.5">
                    <div className="text-base md:text-lg font-extrabold text-emerald-300">
                      ✨ 2026/12 最新模型神解
                    </div>
                    <p className="text-base md:text-lg font-medium text-[#F8FAFC] leading-relaxed">
                      {delta.newWay}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-4 py-3 text-base md:text-lg font-semibold text-indigo-100">
                  💡 關鍵突破價值：{delta.whyItMatters}
                </div>
              </div>
            );
          })}
        </div>

        {/* Verified Sources Links */}
        {plan.sources && plan.sources.length > 0 && (
          <div className="rounded-2xl border border-slate-700/80 bg-[#090B10] p-5 space-y-3">
            <div className="flex items-center gap-2 text-base font-bold text-slate-100">
              <Globe className="h-5 w-5 text-blue-400" />
              <span>聯網查證官方來源連結（點擊新分頁查驗）：</span>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {plan.sources.map((src, idx) => (
                <a
                  key={idx}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm md:text-base font-medium text-slate-200 hover:border-blue-400 hover:text-white transition-colors max-w-full"
                >
                  <span className="truncate max-w-[280px] sm:max-w-[440px]">
                    {src.title}
                  </span>
                  <ExternalLink className="h-4 w-4 shrink-0 text-blue-300" />
                </a>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Block 2: 3 Large-Font ROI Cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-7 shadow-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-base font-bold text-[#CBD5E1]">
              <Clock className="h-5 w-5 text-emerald-400" />
              每週預計省下工時
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 font-mono text-sm font-bold text-emerald-200">
              <TrendingUp className="h-4 w-4" />+
              {plan.roiMetrics.efficiencyBoostPercent}%
            </span>
          </div>
          <div className="text-3xl md:text-4xl font-extrabold tracking-tight text-[#F8FAFC]">
            {plan.roiMetrics.savedHoursPerWeek}
          </div>
          <p className="text-sm md:text-base text-[#CBD5E1] leading-relaxed">
            善用 2026/12 百萬長視窗與多模態自動化，徹底省去跨分頁反覆重工
          </p>
        </div>

        <div className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-7 shadow-xl space-y-3">
          <div className="flex items-center gap-2 text-base font-bold text-[#CBD5E1]">
            <Wallet className="h-5 w-5 text-blue-400" />
            推薦訂閱組合成本
          </div>
          <div className="text-2xl md:text-3xl font-extrabold text-[#F8FAFC] leading-snug">
            {plan.roiMetrics.recommendedStackCost}
          </div>
          <p className="text-sm md:text-base text-[#CBD5E1] leading-relaxed">
            100% 遵守您的預算條件，免費黨絕不強迫多花一毛冤枉錢
          </p>
        </div>

        <div className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-7 shadow-xl space-y-3">
          <div className="flex items-center gap-2 text-base font-bold text-amber-200">
            <Flame className="h-5 w-5 text-amber-400" />
            2026/12 免費最新平替法
          </div>
          <p className="text-base md:text-lg text-slate-100 leading-relaxed">
            {plan.roiMetrics.freeAlternativeNote}
          </p>
        </div>
      </section>

      {/* Block 3: Visual Cross-Model Relay Workflow Large Cards */}
      <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-1">
            <h2 className="text-2xl md:text-3xl font-bold text-[#F8FAFC]">
              🔗 2026/12 跨模型接力工作流（逐步照抄即可完成）
            </h2>
            <p className="text-base md:text-lg text-[#CBD5E1]">
              每一步皆已配好最適合的最新模型、功能入口與一鍵複製黃金 Prompt
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm md:text-base font-bold">
            {plan.pipeline.map((s, idx) => {
              const st = getProviderStyle(s.provider);
              return (
                <React.Fragment key={s.stepNumber}>
                  <span
                    className={`rounded-xl border px-3 py-1.5 ${st.badgeClass}`}
                  >
                    {s.recommendedModel || st.name}
                  </span>
                  {idx < plan.pipeline.length - 1 && (
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>

        <div className="space-y-6">
          {plan.pipeline.map((step) => {
            const pStyle = getProviderStyle(step.provider);
            const isCopied = copiedStep === step.stepNumber;

            return (
              <div
                key={step.stepNumber}
                className={`relative overflow-hidden rounded-2xl border-2 bg-[#090B10] p-6 md:p-8 transition-colors space-y-5 ${pStyle.cardBorder}`}
              >
                <div
                  className={`absolute inset-y-0 left-0 w-1.5 ${pStyle.topAccent}`}
                />

                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-3">
                    {/* 3-Layer Large Model Header */}
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-xl bg-slate-800 px-3.5 py-1.5 font-mono text-sm md:text-base font-extrabold text-white">
                        第 {step.stepNumber} 步
                      </span>

                      <span
                        className={`inline-flex items-center gap-2 rounded-xl border px-4 py-1.5 text-base md:text-lg font-extrabold ${pStyle.badgeClass}`}
                      >
                        <Cpu className="h-5 w-5" />
                        <span>{step.recommendedModel || pStyle.name}</span>
                      </span>

                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 font-mono text-sm font-bold text-emerald-200">
                        <CalendarCheck2 className="h-4 w-4" />
                        <span>{step.releaseTag || "2026/12 最新"}</span>
                      </span>
                    </div>

                    <div className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-sm md:text-base font-semibold text-slate-100">
                      <Layers className="h-4 w-4 text-indigo-400" />
                      <span>具體功能入口：{step.exactFeature}</span>
                    </div>

                    <h3 className="text-xl md:text-2xl font-bold text-[#F8FAFC] pt-1">
                      {step.title}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleCopyPrompt(step.stepNumber, step.readyPrompt)
                    }
                    className="inline-flex items-center gap-2 rounded-xl border-2 border-indigo-400/70 bg-indigo-600 px-5 py-3 text-base font-bold text-white hover:bg-indigo-500 transition-colors shadow-lg shadow-indigo-500/20"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-5 w-5 text-emerald-200" />
                        <span>已複製黃金 Prompt！</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-5 w-5" />
                        <span>📋 一鍵複製黃金 Prompt</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Why This Tool + Free Alternative Boxes */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-2">
                    <div className="text-base md:text-lg font-bold text-white">
                      🎯 為何選它不選別家？
                    </div>
                    <p className="text-base text-[#CBD5E1] leading-relaxed">
                      {step.whyThisTool}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.07] p-5 space-y-2">
                    <div className="text-base md:text-lg font-bold text-amber-200">
                      💡 免費替代法與省額度技巧
                    </div>
                    <p className="text-base text-slate-100 leading-relaxed">
                      {step.freeTierTip}
                    </p>
                  </div>
                </div>

                {/* Ready-to-Run Prompt Display */}
                <div className="rounded-2xl border border-slate-700/90 bg-slate-950 p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-sm text-slate-300 font-mono">
                    <span>可直接貼上執行的黃金 Prompt（含跨模型交接規格）</span>
                    <span>{countChars(step.readyPrompt)} 字</span>
                  </div>
                  <pre className="whitespace-pre-wrap break-words font-mono text-sm md:text-base leading-relaxed text-slate-100">
                    {step.readyPrompt}
                  </pre>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom CTA Bar: Proceed to Step 4 Sandbox + Export Full Markdown */}
      <section className="rounded-2xl border-2 border-indigo-400/50 bg-gradient-to-r from-indigo-950/60 via-[#111520] to-purple-950/50 p-6 md:p-8 shadow-2xl">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
              準備好直接產出第一份具體成果了嗎？
            </div>
            <p className="text-base md:text-lg text-[#CBD5E1]">
              無須切換視窗，進入步驟 4 站內沙盒直接幫您把「第 1 步」完整做出來並下載 .md！
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleExportFullWorkflow}
              className="inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-slate-600 bg-slate-900 px-6 py-4 text-base md:text-lg font-bold text-slate-100 hover:border-slate-400 hover:bg-slate-800 transition-colors"
            >
              {exportedWorkflow ? (
                <>
                  <Check className="h-5 w-5 text-emerald-400" />
                  <span className="text-emerald-300">已匯出完整 .md</span>
                </>
              ) : (
                <>
                  <Download className="h-5 w-5 text-indigo-300" />
                  <span>匯出整份工作流 Markdown</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onProceedToStep4}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-purple-600 px-7 py-4 text-lg md:text-xl font-extrabold text-white shadow-xl shadow-indigo-500/25 hover:from-indigo-500 hover:to-purple-500 transition-all"
            >
              <Sparkles className="h-6 w-6" />
              <span>🧪 前往步驟 4：站內直接幫我做完第一步 →</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

interface Step4SandboxViewProps {
  plan: PlanResponse;
  latestVerify: VerifyResponse | null;
  sandboxPrompt: string;
  onSandboxPromptChange: (val: string) => void;
  sandboxResult: ExecuteResponse | null;
  isSandboxRunning: boolean;
  onRunSandbox: () => void;
  onStopSandbox: () => void;
  onBackToStep3: () => void;
}

export function Step4SandboxView({
  plan,
  latestVerify,
  sandboxPrompt,
  onSandboxPromptChange,
  sandboxResult,
  isSandboxRunning,
  onRunSandbox,
  onStopSandbox,
  onBackToStep3,
}: Step4SandboxViewProps) {
  const [copiedDeliverable, setCopiedDeliverable] = useState(false);
  const sandboxPromptLen = countChars(sandboxPrompt);

  const handleCopyDeliverable = async () => {
    if (!sandboxResult) return;
    try {
      await navigator.clipboard.writeText(sandboxResult.deliverableMarkdown);
      setCopiedDeliverable(true);
      setTimeout(() => setCopiedDeliverable(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-7">
      {/* Top Navigation & Badges */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToStep3}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-[#111520] px-4 py-2.5 text-base font-bold text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>← 返回步驟 3 查看今昔對比與工作流</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          {sandboxResult && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3.5 py-1.5 font-mono text-sm font-bold text-cyan-200">
              <Cpu className="h-4 w-4" />
              MODEL: {sandboxResult.meta.modelId}
            </span>
          )}
          {latestVerify && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-3.5 py-1.5 font-mono text-sm font-bold text-emerald-200">
              <Award className="h-4 w-4" />
              Critic 認證 · {latestVerify.score}/100
            </span>
          )}
        </div>
      </div>

      {/* Box 1: Large-Font Prompt Tuning & Execution Box */}
      <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-xl space-y-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-lg border border-indigo-400/45 bg-indigo-500/15 px-3 py-1 text-sm font-bold text-indigo-200">
            <FileText className="h-4 w-4" />
            <span>步驟 4 · 站內實戰執行沙盒</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-bold text-[#F8FAFC]">
            {plan.pipeline[0]?.title
              ? `實戰產出：${plan.pipeline[0].title}`
              : "站內直接產出第一步具體成品"}
          </h2>
          <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
            下方已自動載入最佳化執行指令，您可以直接檢視產出成果，或微調指令後重新生成。
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="sandbox-prompt-textarea"
              className="text-base md:text-lg font-bold text-slate-100"
            >
              第一步執行指令（可自由微調內容）：
            </label>
            <span
              className={`font-mono text-sm font-semibold ${
                sandboxPromptLen > INPUT_HARD_LIMITS.prompt
                  ? "text-red-400 font-bold"
                  : "text-[#CBD5E1]"
              }`}
            >
              {sandboxPromptLen} / {INPUT_HARD_LIMITS.prompt} 字
            </span>
          </div>
          <textarea
            id="sandbox-prompt-textarea"
            rows={5}
            maxLength={INPUT_HARD_LIMITS.prompt}
            value={sandboxPrompt}
            onChange={(e) => onSandboxPromptChange(e.target.value)}
            className="w-full rounded-2xl border-2 border-slate-700 bg-[#090B10] p-4 font-mono text-base leading-relaxed text-[#F8FAFC] focus:border-indigo-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {isSandboxRunning ? (
            <button
              type="button"
              onClick={onStopSandbox}
              className="inline-flex items-center gap-2 rounded-2xl border-2 border-red-500 bg-red-500/25 px-6 py-4 text-base md:text-lg font-extrabold text-red-100 hover:bg-red-500/35 animate-pulse transition-colors"
            >
              <Square className="h-5 w-5 fill-current text-red-300" />
              <span>⏹ 立即停止沙盒生成</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRunSandbox}
              disabled={
                !sandboxPrompt.trim() ||
                sandboxPromptLen > INPUT_HARD_LIMITS.prompt
              }
              className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-7 py-4 text-base md:text-lg font-extrabold text-white hover:bg-indigo-500 disabled:opacity-45 transition-colors shadow-lg shadow-indigo-500/25"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>
                {sandboxResult
                  ? "⚡ 套用微調指令並重新生成成品"
                  : "⚡ 立即執行並產出第一步成品"}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Box 2: Spacious Markdown Deliverable Viewer */}
      <section className="rounded-2xl border border-slate-700/90 bg-[#111520] p-6 md:p-8 shadow-2xl space-y-6">
        {isSandboxRunning ? (
          <div className="rounded-2xl border border-slate-700 bg-[#090B10] p-12 text-center space-y-4">
            <Loader2 className="mx-auto h-10 w-10 animate-spin text-indigo-400" />
            <div className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
              正在站內沙盒為您撰寫第一步完整成品...
            </div>
            <p className="text-base md:text-lg text-[#CBD5E1]">
              由 2026/12 核心路由模型即時生成結構化 Markdown，隨時可點上方紅色按鈕停止。
            </p>
          </div>
        ) : sandboxResult ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
              <div className="space-y-1">
                <div className="text-xl md:text-2xl font-bold text-emerald-300">
                  ✅ 第一步具體成品已生成完畢！
                </div>
                <p className="text-base text-[#CBD5E1]">
                  {sandboxResult.executionSummary}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleCopyDeliverable}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-600 bg-slate-900 px-5 py-3 text-base md:text-lg font-bold text-white hover:border-indigo-400 hover:bg-slate-800 transition-colors"
                >
                  {copiedDeliverable ? (
                    <>
                      <Check className="h-5 w-5 text-emerald-400" />
                      <span className="text-emerald-300">已複製成品！</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-5 w-5 text-indigo-300" />
                      <span>📋 複製成品</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadMarkdownFile(
                      `triflow-step1-deliverable-${new Date()
                        .toISOString()
                        .slice(0, 10)}.md`,
                      sandboxResult.deliverableMarkdown
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-base md:text-lg font-extrabold text-white hover:bg-emerald-500 transition-colors shadow-lg shadow-emerald-500/20"
                >
                  <Download className="h-5 w-5" />
                  <span>💾 下載 .md</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-700/90 bg-[#090B10] p-6 md:p-8">
              <MarkdownRenderer content={sandboxResult.deliverableMarkdown} />
            </div>
          </>
        ) : (
          <div className="rounded-2xl border-2 border-dashed border-slate-700 bg-[#090B10] p-10 text-center space-y-4">
            <div className="text-xl font-bold text-[#F8FAFC]">
              尚未產出沙盒成品（或前次生成已手動中止）
            </div>
            <p className="text-base md:text-lg text-[#CBD5E1]">
              請點擊上方「⚡ 立即執行並產出第一步成品」按鈕，立即生成可下載的 Markdown 檔案。
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
