"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  FRONTIER_MODEL_CATALOG,
  ProviderCatalogSnapshot,
  SNAPSHOT_VERIFIED_DATE,
} from "@/lib/modelCatalog";
import {
  AgentResponseMeta,
  DetectedModelCandidate,
  ModelPulseResponse,
  ProviderId,
  VendorRadarStatus,
} from "@/types/agent";

interface LatestRadarApiResponse {
  baselineUpdatedAt: string;
  checkedAt: string;
  nextRefreshInSeconds: number;
  vendorStatuses: Record<ProviderId, VendorRadarStatus>;
  verifiedCatalog: Record<ProviderId, ProviderCatalogSnapshot>;
  detectedCandidates: DetectedModelCandidate[];
  refreshedManually?: boolean;
  rateLimitedRefresh?: boolean;
}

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
  isRefreshingPulse,
  onRefreshPulse,
  isPipelineRunning,
  onTestFreshnessGate,
}: LiveModelPulseModalProps) {
  const [radarData, setRadarData] = useState<LatestRadarApiResponse | null>(
    null
  );
  const [isRadarLoading, setIsRadarLoading] = useState<boolean>(false);

  const fetchOfficialRadar = useCallback(async (manualRefresh: boolean) => {
    setIsRadarLoading(true);
    try {
      const endpoint = manualRefresh
        ? "/api/models/latest?refresh=1"
        : "/api/models/latest";
      const res = await fetch(endpoint, {
        method: "GET",
        cache: manualRefresh ? "no-store" : "default",
      });
      if (res.ok) {
        const json = (await res.json()) as LatestRadarApiResponse;
        setRadarData(json);
      }
    } catch {
      // Silently keep verified static catalog if offline
    } finally {
      setIsRadarLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open && !radarData && !isRadarLoading) {
      void fetchOfficialRadar(false);
    }
  }, [fetchOfficialRadar, isRadarLoading, open, radarData]);

  if (!open) return null;

  const catalogToRender = radarData?.verifiedCatalog ?? FRONTIER_MODEL_CATALOG;
  const baselineDate = radarData?.baselineUpdatedAt ?? SNAPSHOT_VERIFIED_DATE;
  const candidates = radarData?.detectedCandidates ?? [];
  const isBusyRefreshing = isRadarLoading || isRefreshingPulse;

  const handleManualCheck = () => {
    void fetchOfficialRadar(true);
    onRefreshPulse();
  };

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
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-300">
                <Radio className="h-6 w-6 animate-pulse" />
              </span>
              <h2 className="text-2xl md:text-3xl font-bold text-[#F8FAFC]">
                📡 三巨頭最新前線模型與每小時官方雷達
              </h2>
            </div>

            <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
              {pulseData?.headline ||
                "全面鎖定 2026 年 12 月最新世代：Claude Opus 5.6 & Sonnet 5.6 (12/21) · Gemini Helium (12/18) · GPT-6.3 Astra (12/11) · Nano Banana 3 (12/8)"}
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

        {/* Layer 1: Compact Official Whitelist Radar Status Bar */}
        <div className="rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/45 bg-indigo-500/15 px-3.5 py-1.5 text-sm font-bold text-indigo-200">
                <Clock className="h-4 w-4" />
                每小時官方白名單自動巡檢
              </span>

              <span className="font-mono text-sm md:text-base text-[#CBD5E1]">
                上次巡檢：
                <strong className="text-[#F8FAFC] ml-1">
                  {radarData?.checkedAt
                    ? radarData.checkedAt
                    : isRadarLoading
                    ? "正在連線三家官網..."
                    : baselineDate}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isPipelineRunning}
                onClick={() => {
                  onClose();
                  onTestFreshnessGate();
                }}
                className="inline-flex items-center gap-2 rounded-xl border-2 border-amber-400/60 bg-amber-500/15 px-4 py-2.5 text-sm md:text-base font-bold text-amber-100 hover:bg-amber-500/25 disabled:opacity-45 transition-colors"
              >
                <ShieldAlert className="h-4 w-4 text-amber-300" />
                <span>實測攔截過時模型</span>
              </button>

              <button
                type="button"
                disabled={isBusyRefreshing}
                onClick={handleManualCheck}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm md:text-base font-bold text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isBusyRefreshing ? "animate-spin" : ""}`}
                />
                <span>
                  {isBusyRefreshing ? "官方核對中..." : "🔄 重新核對"}
                </span>
              </button>
            </div>
          </div>

          {/* 3 Vendor Official Connection Status Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {PROVIDER_ORDER.map((pid) => {
              const vStat = radarData?.vendorStatuses?.[pid];
              const isVendorLive = vStat?.status === "live";
              const cat = catalogToRender[pid];

              return (
                <a
                  key={pid}
                  href={vStat?.officialUrl ?? cat.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-2.5 text-sm hover:border-slate-600 transition-colors"
                >
                  <span className="font-bold text-[#F8FAFC]">
                    {cat.brandName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      isVendorLive ? "text-emerald-300" : "text-amber-200"
                    }`}
                  >
                    <span>
                      {vStat
                        ? vStat.statusLabel
                        : isRadarLoading
                        ? "⏳ 巡檢中..."
                        : "🟡 沿用基準快照"}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                  </span>
                </a>
              );
            })}
          </div>
        </div>

        {/* Layer 2 (4B Split): Newly Detected Unverified Candidates OR In-Sync Confirmation */}
        {candidates.length > 0 ? (
          <div className="rounded-2xl border-2 border-amber-400/70 bg-amber-500/10 p-5 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-lg md:text-xl font-extrabold text-amber-200">
                <Zap className="h-6 w-6 text-amber-300" />
                <span>⚡ 官方剛偵測・待確認（1 小時自動巡檢）</span>
              </div>
              <span className="rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-1 text-sm font-bold text-amber-100">
                唯讀候選・不覆寫已驗證基準與底層執行端點
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {candidates.map((cand, idx) => (
                <div
                  key={`${cand.provider}-${cand.modelName}-${idx}`}
                  className="rounded-xl border border-amber-400/40 bg-[#090B10] p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-lg font-extrabold text-[#F8FAFC]">
                      {cand.modelName}
                    </span>
                    <a
                      href={cand.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-sm font-semibold text-amber-200 hover:bg-amber-500/25 transition-colors"
                    >
                      <span>官方來源查驗</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                  <p className="text-sm text-[#CBD5E1] leading-relaxed">
                    原文摘錄：「{cand.evidenceSnippet}」
                  </p>
                  <div className="font-mono text-sm text-slate-400">
                    偵測時間：{cand.detectedAt} ｜ 狀態：待確認 (pending_verification)
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 px-5 py-4">
            <div className="flex items-center gap-2.5 text-base md:text-lg font-bold text-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-300 shrink-0" />
              <span>🟢 目前基準清單已與三家官方最新發布同步</span>
            </div>
            <span className="text-sm text-[#CBD5E1]">
              無尚未收錄之新模型變動
            </span>
          </div>
        )}

        {/* Layer 3: Verified Baseline Catalog (Strictly Preserved & Clearly Labeled) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
              ✅ 已驗證基準清單（{baselineDate}）
            </h3>
            <span className="text-sm font-medium text-[#CBD5E1]">
              經人工與 Freshness Gate 雙重驗證之穩定推薦陣容
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {PROVIDER_ORDER.map((pid) => {
              const cat = catalogToRender[pid];
              const acc = providerAccent(pid);
              const liveNote = pulseData?.providerNotes?.[pid];

              return (
                <div
                  key={pid}
                  className="relative overflow-hidden rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 md:p-6 flex flex-col justify-between space-y-4"
                >
                  <div
                    className={`absolute inset-x-0 top-0 h-1.5 ${acc.topBar}`}
                  />

                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span
                          className={`text-xl font-extrabold ${acc.titleColor}`}
                        >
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
