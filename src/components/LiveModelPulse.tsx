"use client";

import React from "react";
import {
  ExternalLink,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import {
  FRONTIER_MODEL_CATALOG,
  SNAPSHOT_VERIFIED_DATE,
} from "@/lib/modelCatalog";
import {
  AgentResponseMeta,
  ModelPulseResponse,
  ProviderId,
} from "@/types/agent";

interface LiveModelPulseModalProps {
  open: boolean;
  onClose: () => void;
  pulseData: ModelPulseResponse | null;
  latestMeta: AgentResponseMeta | null;
  isRefreshingPulse: boolean;
  onRefreshPulse: () => void;
  isPipelineRunning: boolean;
  onTestFreshnessGate: () => void;
}

const PROVIDER_ORDER: ProviderId[] = ["gemini", "chatgpt", "claude"];

function providerAccent(provider: ProviderId) {
  if (provider === "gemini") {
    return {
      topBar: "bg-gradient-to-r from-[#4285F4] to-[#9B72CB]",
      titleColor: "text-blue-300",
      newBadge:
        "border-blue-400/60 bg-gradient-to-r from-[#4285F4]/30 to-[#9B72CB]/30 text-blue-100",
      toolChip: "border-blue-400/35 bg-blue-500/15 text-blue-100",
    };
  }
  if (provider === "chatgpt") {
    return {
      topBar: "bg-[#10A37F]",
      titleColor: "text-emerald-300",
      newBadge: "border-[#10A37F]/60 bg-[#10A37F]/25 text-emerald-100",
      toolChip: "border-[#10A37F]/35 bg-[#10A37F]/15 text-emerald-100",
    };
  }
  return {
    topBar: "bg-[#D97757]",
    titleColor: "text-orange-300",
    newBadge: "border-[#D97757]/60 bg-[#D97757]/25 text-orange-100",
    toolChip: "border-[#D97757]/35 bg-[#D97757]/15 text-orange-100",
  };
}

export function LiveModelPulse({
  open,
  onClose,
  pulseData,
  latestMeta,
  isRefreshingPulse,
  onRefreshPulse,
  isPipelineRunning,
  onTestFreshnessGate,
}: LiveModelPulseModalProps) {
  if (!open) return null;

  const activeMeta = pulseData?.meta ?? latestMeta;
  const isLiveVerified = activeMeta?.mode === "live";
  const displayTimestamp = isLiveVerified
    ? pulseData?.verifiedAt || activeMeta?.verifiedAt || SNAPSHOT_VERIFIED_DATE
    : SNAPSHOT_VERIFIED_DATE;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#111520] p-6 md:p-8 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-300">
                <Radio className="h-5 w-5 animate-pulse" />
              </span>
              <h2 className="text-2xl md:text-3xl font-bold text-[#F8FAFC]">
                📡 2026/12 三巨頭最新前線模型看板
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {isLiveVerified ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-1 font-mono text-sm font-bold text-emerald-200">
                  🟢 Live Verified · {displayTimestamp}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 px-3.5 py-1 font-mono text-sm font-semibold text-amber-200">
                  🟡 Snapshot · {SNAPSHOT_VERIFIED_DATE} 最新基準快照
                </span>
              )}
            </div>

            <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
              {pulseData?.headline ||
                "全面鎖定 2026 年 12 月最新世代：Gemini Helium (12/18) · Nano Banana 3 (12/8) · GPT-6.3 Astra (12/11) · Claude 5.5 / Fable 5.2 / Conjectures (12/18)"}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="關閉最新模型視窗"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700/80 bg-[#090B10] p-4 md:p-5">
          <div className="text-sm md:text-base text-[#CBD5E1]">
            可隨時聯網重新核對三家官方發布頁，或實測 Critic 第 5 紅線自動攔截過時舊模型。
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isPipelineRunning}
              onClick={() => {
                onClose();
                onTestFreshnessGate();
              }}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-400/60 bg-amber-500/15 px-4 py-2.5 text-sm md:text-base font-bold text-amber-100 hover:bg-amber-500/25 disabled:opacity-45 transition-colors"
            >
              <ShieldAlert className="h-5 w-5 text-amber-300" />
              <span>實測 Freshness Gate 攔截舊模型</span>
            </button>

            <button
              type="button"
              disabled={isRefreshingPulse}
              onClick={onRefreshPulse}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm md:text-base font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`h-5 w-5 ${isRefreshingPulse ? "animate-spin" : ""}`}
              />
              <span>
                {isRefreshingPulse
                  ? "聯網核對中..."
                  : "🔄 重新聯網核對最新模型"}
              </span>
            </button>
          </div>
        </div>

        {/* 3 Provider Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {PROVIDER_ORDER.map((pid) => {
            const cat = FRONTIER_MODEL_CATALOG[pid];
            const acc = providerAccent(pid);
            const liveNote = pulseData?.providerNotes?.[pid];

            return (
              <div
                key={pid}
                className="relative overflow-hidden rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 md:p-6 flex flex-col justify-between space-y-4"
              >
                <div className={`absolute inset-x-0 top-0 h-1.5 ${acc.topBar}`} />

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className={`text-xl font-extrabold ${acc.titleColor}`}>
                        {cat.brandName}
                      </span>
                      <span className="ml-2 text-sm text-slate-300">
                        {cat.vendorName}
                      </span>
                    </div>
                    <a
                      href={cat.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-sm text-slate-200 hover:border-indigo-400 hover:text-white transition-colors"
                    >
                      <span>官方模型表</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>

                  {liveNote && (
                    <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/15 p-3 text-sm text-indigo-100 leading-relaxed">
                      <Sparkles className="inline h-4 w-4 mr-1.5 text-indigo-300" />
                      {liveNote}
                    </div>
                  )}

                  <div className="space-y-3">
                    {cat.models.map((m) => (
                      <div
                        key={m.name}
                        className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-base font-bold text-[#F8FAFC]">
                            {m.name}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {m.freeTierAvailable && (
                              <span className="rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-sm font-semibold text-emerald-200">
                                免費可用
                              </span>
                            )}
                            <span
                              className={`rounded-md border px-2 py-0.5 font-mono text-sm font-bold ${
                                m.isDecemberNew
                                  ? acc.newBadge
                                  : "border-slate-700 bg-slate-800 text-slate-200"
                              }`}
                            >
                              {m.releaseBadge}
                            </span>
                          </div>
                        </div>
                        <p className="text-sm text-[#CBD5E1] leading-relaxed">
                          {m.highlights}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="text-sm font-bold text-slate-200">
                      最新多模態與功能入口：
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {cat.multimodalAndTools.map((tool) => (
                        <span
                          key={tool}
                          className={`rounded-lg border px-2.5 py-1 text-sm ${acc.toolChip}`}
                        >
                          {tool}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-3 text-sm text-slate-300 leading-relaxed">
                  🚫 {cat.deprecationNotice}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 px-6 py-3 text-base font-bold text-slate-950 hover:bg-white transition-colors"
          >
            關閉看板
          </button>
        </div>
      </div>
    </div>
  );
}
