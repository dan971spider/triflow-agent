"use client";

import React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  HelpCircle,
  Loader2,
  OctagonAlert,
  Terminal,
} from "lucide-react";
import { AgentPhase, TraceEntry } from "@/types/agent";

interface AgentTracePanelProps {
  phase: AgentPhase;
  traces: TraceEntry[];
  elapsedMs: number;
  inModal?: boolean;
}

const PHASE_LABELS: Record<AgentPhase, { text: string; color: string }> = {
  IDLE: {
    text: "待命中",
    color: "border-slate-600 bg-slate-800/80 text-slate-200",
  },
  TRIAGE: {
    text: "階段 1 · 意圖診斷中",
    color: "border-cyan-400/60 bg-cyan-500/15 text-cyan-200",
  },
  CLARIFY: {
    text: "等待補充釐清",
    color: "border-purple-400/60 bg-purple-500/20 text-purple-200",
  },
  PLANNING: {
    text: "階段 2 · 聯網查證與編排中",
    color: "border-blue-400/60 bg-blue-500/20 text-blue-200",
  },
  VERIFYING: {
    text: "階段 3 · Critic 五大紅線自檢中",
    color: "border-amber-400/60 bg-amber-500/20 text-amber-200",
  },
  EXECUTING: {
    text: "階段 4 · 站內沙盒生成中",
    color: "border-indigo-400/60 bg-indigo-500/20 text-indigo-200",
  },
  COMPLETED: {
    text: "✅ 自檢與編排完成",
    color: "border-emerald-400/60 bg-emerald-500/20 text-emerald-200",
  },
  STOPPED: {
    text: "⏹ 已由使用者手動停止",
    color: "border-red-400/70 bg-red-500/20 text-red-200",
  },
};

function StatusIcon({ status }: { status: TraceEntry["status"] }) {
  switch (status) {
    case "running":
      return (
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-blue-400/70 bg-blue-500/20 text-blue-300">
          <Loader2 className="h-5 w-5 animate-spin" />
        </span>
      );
    case "success":
      return (
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-emerald-400/70 bg-emerald-500/20 text-emerald-300">
          <CheckCircle2 className="h-5 w-5" />
        </span>
      );
    case "warning":
      return (
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-amber-400/70 bg-amber-500/20 text-amber-300">
          <AlertTriangle className="h-5 w-5" />
        </span>
      );
    case "waiting":
      return (
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-purple-400/70 bg-purple-500/20 text-purple-200">
          <HelpCircle className="h-5 w-5" />
        </span>
      );
    case "stopped":
      return (
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-red-400/70 bg-red-500/20 text-red-300">
          <OctagonAlert className="h-5 w-5" />
        </span>
      );
  }
}

export function AgentTracePanel({
  phase,
  traces,
  elapsedMs,
  inModal = false,
}: AgentTracePanelProps) {
  const phaseBadge = PHASE_LABELS[phase];

  return (
    <section
      className={
        inModal
          ? "space-y-5"
          : "rounded-2xl border border-slate-700/85 bg-[#111520] p-6 md:p-8 shadow-2xl space-y-6"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-300">
            <Terminal className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl md:text-2xl font-bold text-[#F8FAFC]">
              即時 Agent 決策與模型路由軌跡
            </h2>
            <p className="text-sm md:text-base text-[#CBD5E1] mt-0.5">
              清楚記錄分層模型調用（gemini-3.5-flash-lite / gemini-helium）、聯網檢索與 Freshness Gate 自檢重試
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {elapsedMs > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-[#090B10] px-3.5 py-1.5 font-mono text-sm md:text-base font-semibold text-slate-200">
              <Clock className="h-4 w-4 text-indigo-300" />
              {(elapsedMs / 1000).toFixed(1)} 秒
            </span>
          )}
          <span
            className={`inline-flex items-center rounded-xl border px-3.5 py-1.5 text-sm md:text-base font-bold ${phaseBadge.color}`}
          >
            {phaseBadge.text}
          </span>
        </div>
      </div>

      {/* Pipeline Stage Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/80 bg-[#090B10] px-4 py-3 text-sm font-mono">
        {[
          { key: "TRIAGE", label: "1. 意圖診斷 (flash-lite)" },
          { key: "CLARIFY", label: "2. 主動補問" },
          { key: "PLANNING", label: "3. 聯網編排 (helium)" },
          { key: "VERIFYING", label: "4. 反過時自檢⇄重試" },
          { key: "EXECUTING", label: "5. 實戰沙盒" },
        ].map((item, idx, arr) => {
          const isActive = phase === item.key;
          return (
            <React.Fragment key={item.key}>
              <span
                className={`rounded-lg px-2.5 py-1 transition-colors ${
                  isActive
                    ? "bg-indigo-500/30 text-white border border-indigo-400 font-bold"
                    : "text-slate-300"
                }`}
              >
                {item.label}
              </span>
              {idx < arr.length - 1 && (
                <span className="text-slate-500 font-bold">→</span>
              )}
            </React.Fragment>
          );
        })}
      </div>

      {traces.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-700 bg-[#090B10]/70 p-8 text-center">
          <p className="text-base md:text-lg text-[#CBD5E1] leading-relaxed">
            尚未啟動執行紀錄。請於「步驟 1」設定好情境並點擊啟動，此處將即時呈現完整多步驟 Agent 決策流。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {traces.map((entry, idx) => {
            const isLast = idx === traces.length - 1;
            const cardBorder =
              entry.status === "warning"
                ? "border-amber-400/55 bg-amber-500/[0.08]"
                : entry.status === "stopped"
                ? "border-red-400/60 bg-red-500/[0.09]"
                : entry.status === "waiting"
                ? "border-purple-400/60 bg-purple-500/[0.09]"
                : entry.status === "running"
                ? "border-blue-400/60 bg-blue-500/[0.09]"
                : "border-slate-700/90 bg-[#090B10]/90";

            return (
              <div key={entry.id} className="relative flex items-start gap-4">
                {!isLast && (
                  <div className="absolute left-[17px] top-10 bottom-[-18px] w-0.5 bg-slate-700" />
                )}
                <div className="relative z-10 mt-1 shrink-0">
                  <StatusIcon status={entry.status} />
                </div>

                <div
                  className={`flex-1 rounded-2xl border p-4 md:p-5 transition-all ${cardBorder}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${
                          entry.status === "warning"
                            ? "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                            : entry.status === "stopped"
                            ? "bg-red-500/25 text-red-200 border border-red-400/40"
                            : entry.status === "waiting"
                            ? "bg-purple-500/25 text-purple-200 border border-purple-400/40"
                            : entry.status === "running"
                            ? "bg-blue-500/25 text-blue-200 border border-blue-400/40"
                            : "bg-slate-800 text-slate-100 border border-slate-700"
                        }`}
                      >
                        [{entry.tag}]
                      </span>

                      {entry.modelBadge && (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 font-mono text-sm font-semibold text-cyan-200">
                          <Cpu className="h-4 w-4" />
                          MODEL: {entry.modelBadge}
                        </span>
                      )}

                      {entry.toolBadge && (
                        <span className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-sm text-indigo-200">
                          {entry.toolBadge}
                        </span>
                      )}

                      {entry.scoreBadge && (
                        <span
                          className={`rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${
                            entry.status === "warning"
                              ? "bg-amber-500/25 text-amber-200 border border-amber-400/50"
                              : "bg-emerald-500/25 text-emerald-200 border border-emerald-400/50"
                          }`}
                        >
                          {entry.scoreBadge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 font-mono text-sm text-slate-300">
                      {entry.durationMs !== undefined && (
                        <span className="rounded-lg bg-slate-800/90 px-2.5 py-0.5 text-slate-200">
                          {entry.durationMs} ms
                        </span>
                      )}
                      <span>{entry.timestamp}</span>
                    </div>
                  </div>

                  <div className="mt-2.5 text-base md:text-lg font-bold text-[#F8FAFC] leading-snug">
                    {entry.title}
                  </div>
                  <p className="mt-1.5 text-base leading-relaxed text-[#CBD5E1] whitespace-pre-line">
                    {entry.detail}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
