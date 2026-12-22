import { NextRequest, NextResponse } from "next/server";
import { executeGuardedAgentRoute } from "@/lib/guard";
import { generateJsonWithModelFailover } from "@/lib/gemini";
import { buildFallbackPlan } from "@/lib/fallback-scenarios";
import {
  buildFrontierCatalogPromptContext,
  formatTaipeiTimestamp,
} from "@/lib/modelCatalog";
import { getCachedOfficialModelRadar } from "@/lib/officialModelRadar";
import {
  CapabilityDelta,
  PipelineStep,
  PlanRequest,
  PlanResponse,
  ProviderId,
  ProviderLabel,
} from "@/types/agent";

type PlanCorePayload = Omit<PlanResponse, "meta">;

interface RawLlmPlan {
  summary: string;
  capabilityDeltas: CapabilityDelta[];
  roiMetrics: {
    savedHoursPerWeek: string | number;
    recommendedStackCost: string;
    freeAlternativeNote: string;
    efficiencyBoostPercent: number | string;
  };
  pipeline: Array<Partial<PipelineStep>>;
  step1ExecutionPrompt: string;
}

function isRawLlmPlan(val: unknown): val is RawLlmPlan {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  return (
    typeof obj.summary === "string" &&
    Array.isArray(obj.capabilityDeltas) &&
    obj.capabilityDeltas.length >= 2 &&
    typeof obj.roiMetrics === "object" &&
    obj.roiMetrics !== null &&
    Array.isArray(obj.pipeline) &&
    obj.pipeline.length >= 3 &&
    typeof obj.step1ExecutionPrompt === "string"
  );
}

function normalizeProviderId(raw: unknown, index: number): ProviderId {
  const s = String(raw ?? "").toLowerCase();
  if (s.includes("gemini") || s.includes("google") || s.includes("banana")) {
    return "gemini";
  }
  if (s.includes("claude") || s.includes("anthropic") || s.includes("fable")) {
    return "claude";
  }
  if (
    s.includes("chatgpt") ||
    s.includes("openai") ||
    s.includes("gpt") ||
    s.includes("astra") ||
    s.includes("sol")
  ) {
    return "chatgpt";
  }
  const order: ProviderId[] = ["gemini", "claude", "chatgpt"];
  return order[index % order.length];
}

function normalizeProviderLabel(raw: unknown, index: number): ProviderLabel {
  const id = normalizeProviderId(raw, index);
  if (id === "gemini") return "Gemini";
  if (id === "claude") return "Claude";
  return "ChatGPT";
}

function defaultFrontierModelForProvider(
  provider: ProviderId,
  zeroBudget: boolean
): { model: string; tag: string; feature: string } {
  if (provider === "gemini") {
    return {
      model: "Gemini Helium",
      tag: "2026/12 最新 (12/18 發布)",
      feature: "Gemini Canvas + Deep Research（1M 上下文免費可用）",
    };
  }
  if (provider === "claude") {
    return zeroBudget
      ? {
          model: "Claude Sonnet 5.6",
          tag: "2026/12 最新 (12/21 發布)",
          feature: "Claude Artifacts + Writing Styles",
        }
      : {
          model: "Claude Opus 5.6",
          tag: "2026/12 最新 (12/21 發布)",
          feature: "Claude Code + MCP Tunnels + Artifacts",
        };
  }
  return zeroBudget
    ? {
        model: "GPT-6.2 Sol",
        tag: "2026/11 高速多步主力",
        feature: "ChatGPT Canvas 雙欄精修與表格轉換",
      }
    : {
        model: "GPT-6.3 Astra",
        tag: "2026/12 最新 (12/11 旗艦)",
        feature: "ChatGPT Responses 深度推理與紅隊審查",
      };
}

function clampChars(input: string, maxChars: number): string {
  const chars = Array.from(input.trim());
  if (chars.length <= maxChars) return input.trim();
  return chars.slice(0, maxChars).join("");
}

export async function POST(req: NextRequest) {
  let body: Partial<PlanRequest>;
  try {
    body = (await req.json()) as Partial<PlanRequest>;
  } catch {
    return NextResponse.json(
      { error: "無效的 JSON 請求格式。" },
      { status: 400 }
    );
  }

  const role =
    typeof body.role === "string" && body.role.trim()
      ? body.role.trim()
      : "專業工作者";
  const budget =
    typeof body.budget === "string" && body.budget.trim()
      ? body.budget.trim()
      : "零元免費黨 ($0/月)";
  const project = typeof body.project === "string" ? body.project.trim() : "";
  const clarifications =
    typeof body.clarifications === "string"
      ? body.clarifications.trim()
      : undefined;
  const previousIssues = Array.isArray(body.previousIssues)
    ? body.previousIssues
        .filter(
          (x): x is string => typeof x === "string" && Boolean(x.trim())
        )
        .slice(0, 5)
    : undefined;
  const attempt =
    typeof body.attempt === "number" && body.attempt >= 1
      ? Math.min(3, Math.floor(body.attempt))
      : 1;
  const strictMode = Boolean(body.strictMode);
  const demoMode = Boolean(body.demoMode);

  const planReq: PlanRequest = {
    role,
    budget,
    project,
    clarifications,
    previousIssues,
    attempt,
    strictMode,
    demoMode,
    apiKey: body.apiKey,
  };

  return executeGuardedAgentRoute<PlanCorePayload>({
    req,
    tier: "main", // 核心編排節點：預設 gemini-helium -> gemini-4-hydrogen -> gemini-3.5-flash-lite
    inputValidation: {
      project: body.project,
      requireProject: true,
      clarifications: body.clarifications,
    },
    userApiKey: body.apiKey,
    demoMode,
    simulatedDelayMs: attempt > 1 ? 660 : 740,
    runFallback: () => buildFallbackPlan(planReq),
    runLive: async ({ apiKey, candidateModels }) => {
      const today = new Date().toISOString().slice(0, 10);
      const zeroBudget = /零元|免費|\$0|0元/.test(budget);
      const fallbackRef = buildFallbackPlan(planReq);

      const retryDirective =
        previousIssues && previousIssues.length > 0
          ? `\n【⚠️ 重要：這是第 ${attempt} 次重試修正（Critic 審查／Freshness Gate 退回重修）】
前次規劃未通過審查，你必須在本次輸出中「100% 針對以下瑕疵完成具體修正」：
${previousIssues.map((issue, idx) => `${idx + 1}. ${issue}`).join("\n")}
特別注意：嚴禁殘留任何過時退役模型（如 GPT-4o、o1、o3、GPT-5.6、Claude 3.5/3.7/4/4.5、Gemini 1.5/2.0/2.5、Gemini 4 Argon），且每一步必須具備明確免費額度細節與【跨模型交接輸出契約】！\n`
          : "";

      const clarifyBlock = clarifications
        ? `\n- 使用者補充釐清條件：${clarifications}`
        : "";

      // 非阻塞唯讀參考 1 小時自動巡檢快取之候選新模型（不影響底層執行模型，逾時或失敗直接略過）
      let radarCandidatesHint = "";
      try {
        const radarSnapshot = await Promise.race([
          getCachedOfficialModelRadar(),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
        ]);
        if (radarSnapshot && radarSnapshot.detectedCandidates.length > 0) {
          const lines = radarSnapshot.detectedCandidates
            .slice(0, 6)
            .map(
              (c) =>
                `- [${c.provider}] ${c.modelName}（官方來源：${c.sourceUrl}）`
            )
            .join("\n");
          radarCandidatesHint = `\n【📡 官方雷達 1 小時內最新偵測候選（唯讀補充參考）】：\n${lines}\n（若經 Google Search 印證屬實且適合本任務，可於推薦結果補充提及。）\n`;
        }
      } catch {
        // Ignore non-blocking radar cache read errors
      }

      const prompt = `今天是 ${today}。你必須檢索 OpenAI、Google、Anthropic 截至本月（2026 年 12 月）最新發布的模型與功能，嚴禁推薦已退役舊世代模型。

你是「TriFlow Agent — AI 三巨頭跨模型工作流自主編排架構師」（全繁體中文，台灣專業自然用語）。
請務必透過 Google Search 同步覆蓋查證三家官方最新更新：
1. OpenAI Model Release Notes（GPT-6.3 Astra、GPT-6.2 Sol、ChatGPT Responses / Canvas）
2. Google DeepMind / AI Studio 最新模型（Gemini Helium [12/18 發布, 1M 視窗免費可用]、Gemini 4 Carbon / Neon / Hydrogen、Nano Banana 3 [12/8 生圖]、Gemini Omni 1.2 Flash、Lyria 4、Gemini 4 Live Duplex 1）
3. Anthropic Claude Models Overview（Claude Opus 5.6 [12/21 發布]、Claude Sonnet 5.6 [12/21 發布]、Claude Fable 5.2、Claude Haiku 5.5、Claude Conjectures [12/18 發布]、Claude Code + MCP Tunnels）

${buildFrontierCatalogPromptContext(today)}${radarCandidatesHint}

【使用者需求】
- 職業角色：${role}
- 預算／現有訂閱：${budget}
- 核心專案任務：${project}${clarifyBlock}
${retryDirective}
【編排鐵律】
1. 真・跨模型互補：pipeline 規劃 3~4 個接力步驟，至少分配給 2~3 家不同模型（"gemini" | "claude" | "chatgpt"）。
2. 每張步驟卡必須明確填寫 3 層精準資訊：
   - recommendedModel：2026/12 最新模型版本（例如 "Gemini Helium"、"Claude Opus 5.6"、"Claude Sonnet 5.6"、"GPT-6.3 Astra"、"GPT-6.2 Sol"、"Nano Banana 3 + Gemini Omni 1.2 Flash"）
   - releaseTag：發布新鮮度標籤（例如 "2026/12 最新"、"2026/11 旗艦"）
   - exactFeature：具體功能入口與定位（例如 "Gemini Canvas + Deep Research"、"Claude Code + MCP Tunnels"、"ChatGPT Responses + Canvas"）
3. 嚴格遵守預算：若為免費黨（$0），recommendedStackCost 必須為 NT$ 0 / 月，且優先選用免費可用之最新模型（如 Gemini App 免費版 Helium、Claude Sonnet 5.6 免費層、GPT-6.2 Sol 免費層）。
4. capabilityDeltas 的 oldWay 可對比過去舊世代做法，但 newWay、featureName 與 pipeline 絕不可推薦已退役舊模型！
5. step1ExecutionPrompt 長度控制在 300~1100 字內。請「只輸出合法 JSON 物件」，結構嚴格如下：

{
  "summary": "一句話點出 2026/12 三巨頭最新模型如何分工接力的核心策略",
  "capabilityDeltas": [
    {
      "tool": "Gemini" | "Claude" | "ChatGPT",
      "featureName": "2026/12 最新模型與官方功能名稱",
      "oldWay": "❌ 舊做法／已退役模型對比：...",
      "newWay": "2026/12 最新官方能力突破做法",
      "whyItMatters": "對本專案省時或品質提升的關鍵價值"
    }
  ],
  "roiMetrics": {
    "savedHoursPerWeek": "例如 15.5 小時",
    "recommendedStackCost": "例如 NT$ 0 / 月（100% 2026/12 官方免費層接力） 或 US$ 20 / 月",
    "freeAlternativeNote": "零成本免費最新平替（如 Gemini App 免費版 Helium）與額度調度說明",
    "efficiencyBoostPercent": 360
  },
  "pipeline": [
    {
      "stepNumber": 1,
      "title": "步驟標題",
      "provider": "gemini" | "claude" | "chatgpt",
      "recommendedModel": "例如 Gemini Helium / Claude Opus 5.6 / GPT-6.3 Astra",
      "releaseTag": "例如 2026/12 最新",
      "exactFeature": "例如 Gemini Canvas + Deep Research",
      "whyThisTool": "為何這一步選這顆 2026/12 最新模型",
      "freeTierTip": "免費額度邊界與單輪批次省配額實戰技巧",
      "readyPrompt": "使用者可直接一鍵複製執行的完整結構化 Prompt（含【跨模型交接輸出契約】）"
    }
  ],
  "step1ExecutionPrompt": "站內沙盒直接執行第一步產出具體成品的完整指令（上限 1100 字）"
}`;

      const { data, actualModelId, triedModels, sources, searchQueries } =
        await generateJsonWithModelFailover<RawLlmPlan>({
          apiKey,
          candidateModels,
          prompt,
          useGoogleSearch: true,
          temperature: 0.35,
          validator: isRawLlmPlan,
        });

      if (!data) return null;

      const deltas: CapabilityDelta[] = data.capabilityDeltas
        .slice(0, 3)
        .map((d, idx) => ({
          tool: normalizeProviderLabel(d.tool, idx),
          featureName:
            String(d.featureName ?? "").trim() ||
            fallbackRef.capabilityDeltas[idx % fallbackRef.capabilityDeltas.length]
              .featureName,
          oldWay:
            String(d.oldWay ?? "").trim() ||
            "❌ 舊做法／已退役模型對比：傳統單一視窗手動切分與反覆查證",
          newWay:
            String(d.newWay ?? "").trim() || "2026/12 最新跨模型自動化結構產出",
          whyItMatters:
            String(d.whyItMatters ?? "").trim() || "顯著降低重工與過時幻覺率",
        }));

      const pipeline: PipelineStep[] = data.pipeline
        .slice(0, 4)
        .map((step, idx) => {
          const provider = normalizeProviderId(
            step.provider ?? step.recommendedModel,
            idx
          );
          const defaults = defaultFrontierModelForProvider(provider, zeroBudget);
          return {
            stepNumber: idx + 1,
            title: String(step.title ?? "").trim() || `階段 ${idx + 1}`,
            provider,
            recommendedModel:
              String(step.recommendedModel ?? "").trim() || defaults.model,
            releaseTag: String(step.releaseTag ?? "").trim() || defaults.tag,
            exactFeature:
              String(step.exactFeature ?? "").trim() || defaults.feature,
            whyThisTool:
              String(step.whyThisTool ?? "").trim() ||
              "發揮 2026/12 該模型差異化核心優勢",
            freeTierTip:
              String(step.freeTierTip ?? "").trim() ||
              "建議集中單輪批次提問節省免費配額",
            readyPrompt:
              String(step.readyPrompt ?? "").trim() ||
              fallbackRef.pipeline[idx % fallbackRef.pipeline.length]
                .readyPrompt,
          };
        });

      const rawSaved = data.roiMetrics?.savedHoursPerWeek;
      const savedHoursPerWeek =
        typeof rawSaved === "number"
          ? `${rawSaved} 小時`
          : String(rawSaved ?? "14.5 小時").trim();

      const rawBoost = Number(data.roiMetrics?.efficiencyBoostPercent);
      const efficiencyBoostPercent =
        Number.isFinite(rawBoost) && rawBoost > 0
          ? Math.min(999, Math.round(rawBoost))
          : 350;

      const safeStep1Prompt = clampChars(
        data.step1ExecutionPrompt || fallbackRef.step1ExecutionPrompt,
        1400
      );

      return {
        actualModelId,
        triedModels,
        payload: {
          summary: data.summary.trim() || fallbackRef.summary,
          capabilityDeltas:
            deltas.length >= 2 ? deltas : fallbackRef.capabilityDeltas,
          roiMetrics: {
            savedHoursPerWeek,
            recommendedStackCost:
              String(data.roiMetrics?.recommendedStackCost ?? "").trim() ||
              fallbackRef.roiMetrics.recommendedStackCost,
            freeAlternativeNote:
              String(data.roiMetrics?.freeAlternativeNote ?? "").trim() ||
              fallbackRef.roiMetrics.freeAlternativeNote,
            efficiencyBoostPercent,
          },
          pipeline,
          step1ExecutionPrompt: safeStep1Prompt,
          sources: sources.length > 0 ? sources : fallbackRef.sources,
          searchQueries:
            searchQueries.length > 0
              ? searchQueries
              : fallbackRef.searchQueries,
          verifiedAt: formatTaipeiTimestamp(),
        },
      };
    },
  });
}
