"use client";

import React, { useEffect, useState } from "react";
import {
  Award,
  Cpu,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Lock,
  Play,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { SNAPSHOT_VERIFIED_DATE } from "@/lib/modelCatalog";
import { AgentPhase, TraceEntry, VerifyResponse } from "@/types/agent";
import { AgentTracePanel } from "@/components/AgentTracePanel";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  demoMode: boolean;
  onToggleDemoMode: (val: boolean) => void;
  strictMode: boolean;
  onToggleStrictMode: (val: boolean) => void;
  savedKey: string;
  onSaveKey: (key: string) => void;
  hasServerKey: boolean;
}

export function SettingsModal({
  open,
  onClose,
  demoMode,
  onToggleDemoMode,
  strictMode,
  onToggleStrictMode,
  savedKey,
  onSaveKey,
  hasServerKey,
}: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState(savedKey);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setDraftKey(savedKey);
  }, [savedKey, open]);

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveKey(draftKey.trim());
    onClose();
  };

  const handleClearKey = () => {
    setDraftKey("");
    onSaveKey("");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#111520] p-6 md:p-8 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-400/40 bg-indigo-500/15 text-indigo-300">
              <Settings className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-2xl font-bold text-[#F8FAFC]">
                ⚙️ 系統模式與 API Key 設定
              </h3>
              <p className="text-sm md:text-base text-[#CBD5E1]">
                自由切換審查強度、基準快照演示與自帶 Gemini API Key 覆寫
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="關閉設定視窗"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5">
          {/* Switch 1: Strict Critic Mode */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-700/90 bg-[#090B10] p-5">
            <div className="space-y-1 flex-1 min-w-[220px]">
              <div className="flex items-center gap-2 text-lg font-bold text-[#F8FAFC]">
                <ShieldCheck className="h-5 w-5 text-indigo-400" />
                <span>嚴格審查模式（Strict Critic Mode）</span>
              </div>
              <p className="text-sm md:text-base text-[#CBD5E1] leading-relaxed">
                推薦保持開啟！Critic 將高標準審核免費額度細節與交接規格，完整展示「初審 74 分退回 → 自動觸發 Retry #2 → 複檢 95 分通過」的自我修正閉環。
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleStrictMode(!strictMode)}
              className={`rounded-xl border-2 px-5 py-2.5 text-base font-extrabold transition-all ${
                strictMode
                  ? "border-indigo-400 bg-indigo-600 text-white shadow-lg shadow-indigo-500/25"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              {strictMode ? "已開啟 ON" : "已關閉 OFF"}
            </button>
          </div>

          {/* Switch 2: Demo Snapshot Mode */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-700/90 bg-[#090B10] p-5">
            <div className="space-y-1 flex-1 min-w-[220px]">
              <div className="flex items-center gap-2 text-lg font-bold text-[#F8FAFC]">
                <Zap className="h-5 w-5 text-amber-400" />
                <span>基準快照演示模式（Demo Mode）</span>
              </div>
              <p className="text-sm md:text-base text-[#CBD5E1] leading-relaxed">
                開啟時將直接使用內建 {SNAPSHOT_VERIFIED_DATE} 驗證快照秒速展示多步驟 Agent 閉環，不消耗任何即時 API 配額。
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleDemoMode(!demoMode)}
              className={`rounded-xl border-2 px-5 py-2.5 text-base font-extrabold transition-all ${
                demoMode
                  ? "border-amber-400 bg-amber-500/25 text-amber-100"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
              }`}
            >
              {demoMode ? "已開啟 ON" : "已關閉 OFF"}
            </button>
          </div>

          {/* Section 3: Custom Gemini API Key */}
          <div className="rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 space-y-4">
            <div className="flex items-center gap-2 text-lg font-bold text-[#F8FAFC]">
              <KeyRound className="h-5 w-5 text-emerald-400" />
              <span>自訂 Gemini API Key（BYOK 本機覆寫）</span>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 text-sm md:text-base text-[#CBD5E1] space-y-1.5 leading-relaxed">
              <div className="flex items-center gap-2 font-bold text-emerald-300">
                <Lock className="h-4 w-4" />
                <span>零硬編碼金鑰與隱私保證</span>
              </div>
              <p>
                • 站方環境變數目前狀態：
                <strong
                  className={
                    hasServerKey ? "text-emerald-300 ml-1" : "text-amber-300 ml-1"
                  }
                >
                  {hasServerKey
                    ? "已設定伺服器金鑰"
                    : `未設定（自動啟用 ${SNAPSHOT_VERIFIED_DATE} 保護快照）`}
                </strong>
              </p>
              <p>
                • 您在下方填入的金鑰僅保存在您的瀏覽器{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-100">
                  localStorage
                </code>
                ，可自動跳過站方每 10 分鐘限流配額並啟用三段容錯路由（
                <code className="text-indigo-200">
                  gemini-helium → gemini-4-hydrogen → gemini-3.5-flash-lite
                </code>
                ）。
              </p>
            </div>

            <div>
              <label className="mb-2 block text-sm md:text-base font-semibold text-slate-200">
                輸入 Google AI Studio API Key（選填）
              </label>
              <div className="relative">
                <input
                  type={visible ? "text" : "password"}
                  value={draftKey}
                  onChange={(e) => setDraftKey(e.target.value)}
                  placeholder="AIzaSy..."
                  autoComplete="off"
                  className="w-full rounded-xl border-2 border-slate-700 bg-slate-950 px-4 py-3 pr-12 font-mono text-base text-[#F8FAFC] placeholder:text-slate-500 focus:border-indigo-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setVisible((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                  aria-label="顯示或隱藏金鑰"
                >
                  {visible ? (
                    <EyeOff className="h-5 w-5" />
                  ) : (
                    <Eye className="h-5 w-5" />
                  )}
                </button>
              </div>
            </div>

            {savedKey && (
              <div>
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="inline-flex items-center gap-2 rounded-xl border border-red-400/50 bg-red-500/15 px-4 py-2 text-sm md:text-base font-semibold text-red-200 hover:bg-red-500/25 transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>清除已儲存的本機金鑰</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-base font-semibold text-slate-200 hover:bg-slate-800 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-6 py-3 text-base font-bold text-white hover:bg-indigo-500 transition-colors"
            >
              儲存並套用設定
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface JudgeGuideModalProps {
  open: boolean;
  onClose: () => void;
  onQuickTestClarify: () => void;
  onQuickTestFreshnessGate: () => void;
  onQuickTestFullRun: () => void;
}

export function JudgeGuideModal({
  open,
  onClose,
  onQuickTestClarify,
  onQuickTestFreshnessGate,
  onQuickTestFullRun,
}: JudgeGuideModalProps) {
  if (!open) return null;

  const pillars = [
    {
      step: "獨特性 1 · 分層模型路由",
      model: "gemini-3.5-flash-lite × gemini-helium",
      title: "Model Tier Routing 與三段自動容錯備援",
      desc: "輕量診斷走極速 flash-lite，核心編排與沙盒走 12/18 最新 gemini-helium；遇端點權限或 429 自動備援至 gemini-4-hydrogen → flash-lite，永不因單一端點當機。",
      icon: Cpu,
      accent: "border-cyan-400/50 bg-cyan-500/15 text-cyan-200",
    },
    {
      step: "獨特性 2 · 意圖診斷補問",
      model: "POST /api/agent/triage",
      title: "拒絕盲猜！主動攔截模糊需求並提供快選補問",
      desc: "自動檢查字數（< 20 字必攔截）與目標具體度；資訊不足時主動彈出大字體快選補問卡，點選即補齊脈絡。",
      icon: Sparkles,
      accent: "border-purple-400/50 bg-purple-500/15 text-purple-200",
    },
    {
      step: "獨特性 3 · Freshness Gate",
      model: "POST /api/agent/verify",
      title: "雙層反過時模型攔截 ＋ Critic 自動重試（上限 2 次）",
      desc: "結合確定性黑名單與 AI 審查 5 大紅線；一旦出現退役舊模型立即壓低至 <70 分並自動觸發 Retry #2 升級為 2026/12 最新陣容。",
      icon: RefreshCw,
      accent: "border-amber-400/50 bg-amber-500/15 text-amber-200",
    },
    {
      step: "獨特性 4 · 實戰沙盒與停止",
      model: "POST /api/agent/execute + AbortController",
      title: "今昔對比 ＋ 站內直接產出第一步成品 ＋ 隨時停止",
      desc: "不只給建議，站內直接生成可下載 .md 的第一步成品；全程支援 AbortController 毫秒級停止並完整保留已產出進度。",
      icon: Square,
      accent: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#111520] p-6 md:p-8 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-400/50 bg-amber-500/15 text-amber-300">
              <Award className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-2xl md:text-3xl font-bold text-[#F8FAFC]">
                🏆 評審 60 秒導覽與 Agent 技術架構
              </h3>
              <p className="text-base text-[#CBD5E1] mt-0.5">
                AI Agent 組核心指標對照：感知補問 → 聯網檢索 → 自檢重試 → 實戰執行 → 隨時停止
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="關閉評審導覽"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* One-Click Judge Interactive Shortcuts */}
        <div className="rounded-2xl border-2 border-indigo-400/45 bg-indigo-500/10 p-5 md:p-6 space-y-4">
          <div className="text-lg md:text-xl font-bold text-[#F8FAFC]">
            ⚡ 評審一鍵實測捷徑（點擊立即在主舞台現場跑給您看）：
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <button
              type="button"
              onClick={() => {
                onClose();
                onQuickTestClarify();
              }}
              className="flex flex-col items-start justify-between rounded-xl border border-purple-400/50 bg-[#090B10] p-4 text-left hover:border-purple-300 hover:bg-slate-900 transition-all space-y-2"
            >
              <span className="inline-flex items-center gap-1.5 text-base font-bold text-purple-200">
                <Play className="h-4 w-4 fill-current" />
                ① 實測「主動意圖補問」
              </span>
              <span className="text-sm text-[#CBD5E1] leading-relaxed">
                自動帶入模糊短句並啟動，1 秒觀測 Agent 攔截並彈出大字體快選補問卡。
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onQuickTestFreshnessGate();
              }}
              className="flex flex-col items-start justify-between rounded-xl border border-amber-400/50 bg-[#090B10] p-4 text-left hover:border-amber-300 hover:bg-slate-900 transition-all space-y-2"
            >
              <span className="inline-flex items-center gap-1.5 text-base font-bold text-amber-200">
                <ShieldAlert className="h-4 w-4" />
                ② 實測「攔截過時舊模型」
              </span>
              <span className="text-sm text-[#CBD5E1] leading-relaxed">
                注入退役模型草案，親眼看 Freshness Gate 壓至 64 分並自動重修升級為 2026/12 模型。
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onQuickTestFullRun();
              }}
              className="flex flex-col items-start justify-between rounded-xl border border-emerald-400/50 bg-[#090B10] p-4 text-left hover:border-emerald-300 hover:bg-slate-900 transition-all space-y-2"
            >
              <span className="inline-flex items-center gap-1.5 text-base font-bold text-emerald-200">
                <Search className="h-4 w-4" />
                ③ 實測「完整自檢與今昔對比」
              </span>
              <span className="text-sm text-[#CBD5E1] leading-relaxed">
                完整走過聯網編排、Critic 74→95 分自動重修，直達今昔對比與工作流卡片。
              </span>
            </button>
          </div>
        </div>

        {/* 4 Core Uniqueness Pillars */}
        <div className="space-y-3">
          <h4 className="text-xl font-bold text-[#F8FAFC] flex items-center gap-2">
            <Layers className="h-5 w-5 text-indigo-400" />
            <span>為何這是真正的 AI Agent？（4 大技術獨特性）</span>
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pillars.map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.step}
                  className="rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-sm font-bold ${p.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                      {p.step}
                    </span>
                    <code className="font-mono text-sm text-cyan-200">
                      {p.model}
                    </code>
                  </div>
                  <div className="text-lg font-bold text-[#F8FAFC]">
                    {p.title}
                  </div>
                  <p className="text-sm md:text-base text-[#CBD5E1] leading-relaxed">
                    {p.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4-Layer Security Architecture */}
        <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-5 md:p-6 space-y-3">
          <div className="flex items-center gap-2 text-lg md:text-xl font-bold text-emerald-200">
            <ShieldCheck className="h-6 w-6 text-emerald-300" />
            <span>四層資安防線與「評審零報錯」韌性設計（src/lib/guard.ts）</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm md:text-base text-slate-100">
            <div className="rounded-xl border border-slate-700/80 bg-[#090B10]/90 p-3.5">
              <strong>1. Production 同源防盜打：</strong>
              嚴格驗證 Origin / Referer 與 Host，阻擋外部爬蟲濫用 API。
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-[#090B10]/90 p-3.5">
              <strong>2. 雙層滑動視窗限流：</strong>
              單 IP 10 分鐘 15 次、單實例每小時 120 次；自帶金鑰自動豁免。
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-[#090B10]/90 p-3.5">
              <strong>3. 輸入字數硬上限：</strong>
              專案 500 字、補問 300 字、沙盒指令 1,500 字前後端雙重防護。
            </div>
            <div className="rounded-xl border border-slate-700/80 bg-[#090B10]/90 p-3.5">
              <strong>4. 零紅字無縫快照降級：</strong>
              無金鑰、觸發限流或上游忙碌時，自動切換 {SNAPSHOT_VERIFIED_DATE} 最新基準快照。
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 px-6 py-3 text-base font-bold text-slate-950 hover:bg-white transition-colors"
          >
            回到主畫面
          </button>
        </div>
      </div>
    </div>
  );
}

interface AgentTraceModalProps {
  open: boolean;
  onClose: () => void;
  phase: AgentPhase;
  traces: TraceEntry[];
  elapsedMs: number;
  latestVerify: VerifyResponse | null;
}

export function AgentTraceModal({
  open,
  onClose,
  phase,
  traces,
  elapsedMs,
  latestVerify,
}: AgentTraceModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-700 bg-[#111520] p-6 md:p-8 shadow-2xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <span className="rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 py-1 text-sm font-bold text-indigo-200">
            🤖 Agent 完整執行日誌與 Critic 審查明細
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label="關閉軌跡視窗"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <AgentTracePanel
          phase={phase}
          traces={traces}
          elapsedMs={elapsedMs}
          inModal
        />

        {latestVerify && (
          <div className="rounded-2xl border border-slate-700/90 bg-[#090B10] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-lg font-bold text-[#F8FAFC]">
                🛡️ 獨立 Critic 五大紅線驗收報告（{latestVerify.score} / 100 分）
              </div>
              <span
                className={`rounded-lg border px-3 py-1 font-mono text-sm font-bold ${
                  latestVerify.freshnessPassed
                    ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                    : "border-red-400/50 bg-red-500/20 text-red-200"
                }`}
              >
                Freshness Gate:{" "}
                {latestVerify.freshnessPassed ? "2026/12 PASS" : "BLOCKED"}
              </span>
            </div>
            <div className="space-y-2.5">
              {latestVerify.checks.map((chk, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-sm md:text-base"
                >
                  <div className="font-bold text-slate-100">
                    {chk.passed ? "✅ " : "⚠️ "}
                    {chk.criterion}
                  </div>
                  <p className="mt-1 text-[#CBD5E1] leading-relaxed">
                    {chk.note}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-100 px-6 py-3 text-base font-bold text-slate-950 hover:bg-white transition-colors"
          >
            關閉軌跡視窗
          </button>
        </div>
      </div>
    </div>
  );
}
