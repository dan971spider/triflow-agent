import { NextRequest, NextResponse } from "next/server";
import {
  AgentResponseMeta,
  ExecutionMode,
  FallbackReason,
  ModelTier,
} from "@/types/agent";
import {
  DEFAULT_GEMINI_FAST_MODEL,
  DEFAULT_GEMINI_MAIN_MODEL,
  formatTaipeiTimestamp,
  GEMINI_FAST_FAILOVER_CHAIN,
  GEMINI_MAIN_FAILOVER_CHAIN,
  SNAPSHOT_VERIFIED_DATE,
} from "@/lib/modelCatalog";

export const INPUT_HARD_LIMITS = {
  project: 500,
  clarifications: 300,
  prompt: 1500,
} as const;

const IP_WINDOW_MS = 10 * 60 * 1000; // 10 分鐘
const IP_MAX_REQUESTS = 15; // 單 IP 每 10 分鐘上限 15 次
const INSTANCE_WINDOW_MS = 60 * 60 * 1000; // 1 小時
const INSTANCE_MAX_REQUESTS = 120; // 單實例每小時上限 120 次
const MAX_TRACKED_IPS = 2000;

interface RateLimitStore {
  ipHits: Map<string, number[]>;
  instanceHits: number[];
}

declare global {
  // eslint-disable-next-line no-var
  var __TRIFLOW_GUARD_STORE__: RateLimitStore | undefined;
}

function getRateLimitStore(): RateLimitStore {
  if (!globalThis.__TRIFLOW_GUARD_STORE__) {
    globalThis.__TRIFLOW_GUARD_STORE__ = {
      ipHits: new Map<string, number[]>(),
      instanceHits: [],
    };
  }
  return globalThis.__TRIFLOW_GUARD_STORE__;
}

export function countChars(input: string): number {
  return Array.from(input).length;
}

function extractUrlHost(urlValue: string | null): string | null {
  if (!urlValue) return null;
  try {
    return new URL(urlValue).host.toLowerCase();
  } catch {
    return null;
  }
}

function isLoopbackHost(host: string): boolean {
  return (
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]")
  );
}

/**
 * 第 1 層保護：網域來源檢查（Production 環境檢查 origin / referer 與 host 一致）
 */
export function verifySameOrigin(req: NextRequest): {
  allowed: boolean;
  errorMessage?: string;
} {
  if (process.env.NODE_ENV !== "production") {
    return { allowed: true };
  }

  const rawHost =
    req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
  const expectedHost = rawHost.split(",")[0].trim().toLowerCase();

  if (!expectedHost) {
    return { allowed: true };
  }

  const originHost = extractUrlHost(req.headers.get("origin"));
  const refererHost = extractUrlHost(req.headers.get("referer"));

  const allowedHosts = new Set<string>([expectedHost]);
  if (process.env.VERCEL_URL) {
    allowedHosts.add(process.env.VERCEL_URL.trim().toLowerCase());
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowedHosts.add(
      process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().toLowerCase()
    );
  }

  if (originHost) {
    if (!allowedHosts.has(originHost)) {
      return {
        allowed: false,
        errorMessage: "網域來源驗證未通過（Origin 不符），拒絕外部跨站呼叫。",
      };
    }
    return { allowed: true };
  }

  if (refererHost) {
    if (!allowedHosts.has(refererHost)) {
      return {
        allowed: false,
        errorMessage: "網域來源驗證未通過（Referer 不符），拒絕外部跨站呼叫。",
      };
    }
    return { allowed: true };
  }

  if (!isLoopbackHost(expectedHost)) {
    return {
      allowed: false,
      errorMessage: "缺少有效網域來源標頭，已攔截外部腳本請求。",
    };
  }

  return { allowed: true };
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

/**
 * 第 2 層保護：滑動視窗限流
 */
export function checkSlidingWindowLimit(
  clientIp: string,
  hasUserCustomKey: boolean
): {
  withinQuota: boolean;
  remainingIpQuota: number;
} {
  if (hasUserCustomKey) {
    return { withinQuota: true, remainingIpQuota: IP_MAX_REQUESTS };
  }

  const now = Date.now();
  const store = getRateLimitStore();

  store.instanceHits = store.instanceHits.filter(
    (ts) => now - ts < INSTANCE_WINDOW_MS
  );

  if (store.ipHits.size > MAX_TRACKED_IPS) {
    for (const [ip, hits] of store.ipHits.entries()) {
      const valid = hits.filter((ts) => now - ts < IP_WINDOW_MS);
      if (valid.length === 0) {
        store.ipHits.delete(ip);
      } else {
        store.ipHits.set(ip, valid);
      }
    }
  }

  const currentIpHits = (store.ipHits.get(clientIp) ?? []).filter(
    (ts) => now - ts < IP_WINDOW_MS
  );

  if (
    currentIpHits.length >= IP_MAX_REQUESTS ||
    store.instanceHits.length >= INSTANCE_MAX_REQUESTS
  ) {
    store.ipHits.set(clientIp, currentIpHits);
    return { withinQuota: false, remainingIpQuota: 0 };
  }

  currentIpHits.push(now);
  store.ipHits.set(clientIp, currentIpHits);
  store.instanceHits.push(now);

  return {
    withinQuota: true,
    remainingIpQuota: Math.max(0, IP_MAX_REQUESTS - currentIpHits.length),
  };
}

/**
 * 第 3 層保護：輸入字數硬上限驗證
 */
export interface InputValidationTarget {
  project?: unknown;
  requireProject?: boolean;
  clarifications?: unknown;
  prompt?: unknown;
  requirePrompt?: boolean;
}

export function validateInputLengths(target: InputValidationTarget): {
  valid: boolean;
  errorMessage?: string;
} {
  if (target.requireProject) {
    if (typeof target.project !== "string" || !target.project.trim()) {
      return { valid: false, errorMessage: "請輸入專案或任務需求描述。" };
    }
  }

  if (typeof target.project === "string") {
    const len = countChars(target.project.trim());
    if (len > INPUT_HARD_LIMITS.project) {
      return {
        valid: false,
        errorMessage: `專案需求描述超過上限（目前 ${len} 字，上限 ${INPUT_HARD_LIMITS.project} 字）。`,
      };
    }
  }

  if (
    target.clarifications !== undefined &&
    target.clarifications !== null &&
    typeof target.clarifications === "string"
  ) {
    const len = countChars(target.clarifications.trim());
    if (len > INPUT_HARD_LIMITS.clarifications) {
      return {
        valid: false,
        errorMessage: `補問回覆超過上限（目前 ${len} 字，上限 ${INPUT_HARD_LIMITS.clarifications} 字）。`,
      };
    }
  }

  if (target.requirePrompt) {
    if (typeof target.prompt !== "string" || !target.prompt.trim()) {
      return { valid: false, errorMessage: "缺少沙盒執行 Prompt 指令。" };
    }
  }

  if (typeof target.prompt === "string") {
    const len = countChars(target.prompt.trim());
    if (len > INPUT_HARD_LIMITS.prompt) {
      return {
        valid: false,
        errorMessage: `執行指令 Prompt 超過上限（目前 ${len} 字，上限 ${INPUT_HARD_LIMITS.prompt} 字）。`,
      };
    }
  }

  return { valid: true };
}

/**
 * 2026/12 分層模型路由（Model Tier Routing）與容錯候選清單解析
 * - fast tier (triage / pulse): process.env.GEMINI_FAST_MODEL || "gemini-3.5-flash-lite"
 * - main tier (plan / verify / execute): process.env.GEMINI_MAIN_MODEL || "gemini-helium"
 *   備援順序：gemini-helium -> gemini-4-hydrogen -> gemini-3.5-flash-lite
 */
export function resolveTieredGeminiConfig(
  tier: ModelTier = "main",
  userApiKey?: unknown
): {
  apiKey: string | null;
  usingCustomKey: boolean;
  requestedModel: string;
  candidateModels: string[];
} {
  const fastPrimary =
    process.env.GEMINI_FAST_MODEL?.trim() || DEFAULT_GEMINI_FAST_MODEL;
  const mainPrimary =
    process.env.GEMINI_MAIN_MODEL?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    DEFAULT_GEMINI_MAIN_MODEL;

  const requestedModel = tier === "fast" ? fastPrimary : mainPrimary;
  const baseChain =
    tier === "fast" ? GEMINI_FAST_FAILOVER_CHAIN : GEMINI_MAIN_FAILOVER_CHAIN;

  const candidateModels = Array.from(
    new Set<string>([requestedModel, ...baseChain])
  );

  const custom = typeof userApiKey === "string" ? userApiKey.trim() : "";
  if (custom.length >= 15) {
    return {
      apiKey: custom,
      usingCustomKey: true,
      requestedModel,
      candidateModels,
    };
  }

  const envKey = process.env.GEMINI_API_KEY?.trim() || "";
  const isValidEnvKey =
    envKey.length >= 15 && envKey !== "your_gemini_api_key_here";

  return {
    apiKey: isValidEnvKey ? envKey : null,
    usingCustomKey: false,
    requestedModel,
    candidateModels,
  };
}

export function getFallbackReasonText(reason?: FallbackReason): string {
  switch (reason) {
    case "DEMO_MODE":
      return `使用者開啟演示模式（載入 ${SNAPSHOT_VERIFIED_DATE} 最新模型基準快照）`;
    case "NO_API_KEY":
      return `未設定 API Key，自動啟用 ${SNAPSHOT_VERIFIED_DATE} 最新模型保護快照`;
    case "RATE_LIMITED":
      return "站方體驗配額達滑動視窗上限，無縫切換最新基準快照模式（可自訂 Key 解鎖）";
    case "UPSTREAM_ERROR":
      return "所有候選模型端點忙碌或權限受限，已無縫切換 2026/12 基準保護模式";
    case "JSON_PARSE_FALLBACK":
      return "模型輸出結構異常，已由保護引擎自動修復結構";
    default:
      return "即時聯網與分層模型路由推理完成";
  }
}

export async function simulateAgentPacing(
  req: NextRequest,
  ms: number
): Promise<void> {
  if (req.signal.aborted) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    req.signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true }
    );
  });
}

export interface LiveExecutionOutput<TPayload> {
  payload: TPayload;
  actualModelId: string;
  triedModels: string[];
}

/**
 * 第 4 層保護：統一包裹 `/api/agent/*` 四層防護、分層模型路由與無縫降級機制
 */
export async function executeGuardedAgentRoute<TPayload extends object>(options: {
  req: NextRequest;
  tier: ModelTier;
  inputValidation: InputValidationTarget;
  userApiKey?: unknown;
  demoMode?: boolean;
  simulatedDelayMs?: number;
  runLive: (ctx: {
    apiKey: string;
    requestedModel: string;
    candidateModels: string[];
    usingCustomKey: boolean;
  }) => Promise<LiveExecutionOutput<TPayload> | null>;
  runFallback: (reason: FallbackReason) => TPayload;
}): Promise<NextResponse> {
  const startedAt = Date.now();
  const {
    req,
    tier,
    inputValidation,
    userApiKey,
    demoMode = false,
    simulatedDelayMs = 420,
    runLive,
    runFallback,
  } = options;

  // Layer 1: Same-Origin protection in production
  const originCheck = verifySameOrigin(req);
  if (!originCheck.allowed) {
    return NextResponse.json(
      { error: originCheck.errorMessage },
      { status: 403 }
    );
  }

  // Layer 3: Input length hard caps
  const lengthCheck = validateInputLengths(inputValidation);
  if (!lengthCheck.valid) {
    return NextResponse.json(
      { error: lengthCheck.errorMessage },
      { status: 400 }
    );
  }

  const { apiKey, usingCustomKey, requestedModel, candidateModels } =
    resolveTieredGeminiConfig(tier, userApiKey);

  // Explicit Demo Mode toggled by user
  if (demoMode) {
    await simulateAgentPacing(req, simulatedDelayMs);
    const fallbackData = runFallback("DEMO_MODE");
    const meta: AgentResponseMeta = {
      mode: "demo",
      reason: "DEMO_MODE",
      reasonText: getFallbackReasonText("DEMO_MODE"),
      tier,
      requestedModel,
      modelId: requestedModel,
      model: `${requestedModel} (Snapshot ${SNAPSHOT_VERIFIED_DATE})`,
      verifiedAt: SNAPSHOT_VERIFIED_DATE,
      latencyMs: Date.now() - startedAt,
      usingCustomKey,
    };
    return NextResponse.json({ ...fallbackData, meta });
  }

  // Layer 4a: Missing API Key -> seamless degradation without throwing
  if (!apiKey) {
    await simulateAgentPacing(req, simulatedDelayMs);
    const fallbackData = runFallback("NO_API_KEY");
    const meta: AgentResponseMeta = {
      mode: "fallback",
      reason: "NO_API_KEY",
      reasonText: getFallbackReasonText("NO_API_KEY"),
      tier,
      requestedModel,
      modelId: requestedModel,
      model: `${requestedModel} (Snapshot ${SNAPSHOT_VERIFIED_DATE})`,
      verifiedAt: SNAPSHOT_VERIFIED_DATE,
      latencyMs: Date.now() - startedAt,
      usingCustomKey: false,
    };
    return NextResponse.json({ ...fallbackData, meta });
  }

  // Layer 2: Sliding window rate limit (skipped if user brings own custom API Key)
  const clientIp = getClientIp(req);
  const quota = checkSlidingWindowLimit(clientIp, usingCustomKey);
  if (!quota.withinQuota) {
    await simulateAgentPacing(req, simulatedDelayMs);
    const fallbackData = runFallback("RATE_LIMITED");
    const meta: AgentResponseMeta = {
      mode: "fallback",
      reason: "RATE_LIMITED",
      reasonText: getFallbackReasonText("RATE_LIMITED"),
      tier,
      requestedModel,
      modelId: requestedModel,
      model: `${requestedModel} (Quota Shield)`,
      verifiedAt: SNAPSHOT_VERIFIED_DATE,
      latencyMs: Date.now() - startedAt,
      usingCustomKey: false,
    };
    return NextResponse.json({ ...fallbackData, meta });
  }

  // Layer 4b: Execute live Gemini call with Model-Tier Failover Cascade + Schema Recovery
  try {
    const liveOutput = await runLive({
      apiKey,
      requestedModel,
      candidateModels,
      usingCustomKey,
    });

    if (!liveOutput) {
      const fallbackData = runFallback("JSON_PARSE_FALLBACK");
      const meta: AgentResponseMeta = {
        mode: "fallback",
        reason: "JSON_PARSE_FALLBACK",
        reasonText: getFallbackReasonText("JSON_PARSE_FALLBACK"),
        tier,
        requestedModel,
        modelId: requestedModel,
        model: `${requestedModel} (Schema Recovery)`,
        verifiedAt: SNAPSHOT_VERIFIED_DATE,
        latencyMs: Date.now() - startedAt,
        usingCustomKey,
      };
      return NextResponse.json({ ...fallbackData, meta });
    }

    const mode: ExecutionMode = "live";
    const nowVerified = formatTaipeiTimestamp();
    const meta: AgentResponseMeta = {
      mode,
      reasonText: getFallbackReasonText(undefined),
      tier,
      requestedModel,
      modelId: liveOutput.actualModelId,
      model: liveOutput.actualModelId,
      failoverChainTried: liveOutput.triedModels,
      verifiedAt: nowVerified,
      latencyMs: Date.now() - startedAt,
      usingCustomKey,
    };
    return NextResponse.json({ ...liveOutput.payload, meta });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Unknown upstream error";
    console.warn("[TriFlow Guard] All candidate models degraded safely:", errMsg);

    const fallbackData = runFallback("UPSTREAM_ERROR");
    const meta: AgentResponseMeta = {
      mode: "fallback",
      reason: "UPSTREAM_ERROR",
      reasonText: getFallbackReasonText("UPSTREAM_ERROR"),
      tier,
      requestedModel,
      modelId: requestedModel,
      model: `${requestedModel} (Auto-Failover)`,
      failoverChainTried: candidateModels,
      verifiedAt: SNAPSHOT_VERIFIED_DATE,
      latencyMs: Date.now() - startedAt,
      usingCustomKey,
    };
    return NextResponse.json({ ...fallbackData, meta });
  }
}
