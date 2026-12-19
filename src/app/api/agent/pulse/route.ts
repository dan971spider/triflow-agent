import { NextRequest } from "next/server";
import { executeGuardedAgentRoute } from "@/lib/guard";
import { generateJsonWithModelFailover } from "@/lib/gemini";
import { buildFallbackPulse } from "@/lib/fallback-scenarios";
import {
  buildFrontierCatalogPromptContext,
  formatTaipeiTimestamp,
  SNAPSHOT_VERIFIED_DATE,
} from "@/lib/modelCatalog";
import { ModelPulseResponse, ProviderId } from "@/types/agent";

type PulseCorePayload = Omit<ModelPulseResponse, "meta">;

interface RawPulseJson {
  headline: string;
  providerNotes: Record<ProviderId, string>;
}

function isRawPulseJson(val: unknown): val is RawPulseJson {
  if (!val || typeof val !== "object") return false;
  const obj = val as Record<string, unknown>;
  if (typeof obj.headline !== "string" || !obj.providerNotes || typeof obj.providerNotes !== "object") {
    return false;
  }
  const notes = obj.providerNotes as Record<string, unknown>;
  return (
    typeof notes.gemini === "string" &&
    typeof notes.chatgpt === "string" &&
    typeof notes.claude === "string"
  );
}

export async function POST(req: NextRequest) {
  let body: { apiKey?: string; demoMode?: boolean } = {};
  try {
    body = (await req.json()) as { apiKey?: string; demoMode?: boolean };
  } catch {
    // Allow empty body
  }

  const demoMode = Boolean(body.demoMode);

  return executeGuardedAgentRoute<PulseCorePayload>({
    req,
    tier: "fast", // 輕量聯網查核節點：預設 gemini-3.5-flash-lite
    inputValidation: {},
    userApiKey: body.apiKey,
    demoMode,
    simulatedDelayMs: 460,
    runFallback: () => buildFallbackPulse(),
    runLive: async ({ apiKey, candidateModels }) => {
      const today = new Date().toISOString().slice(0, 10);
      const fallbackRef = buildFallbackPulse();

      const prompt = `今天是 ${today}。請使用 Google Search 即時核對 OpenAI、Google DeepMind、Anthropic 截至 ${today}（2026 年 12 月）的最新官方模型陣容與更新動態。
${buildFrontierCatalogPromptContext(today)}

請只輸出純 JSON 物件，結構如下：
{
  "headline": "一句話總結截至 ${today} 三巨頭最新模型動態（繁體中文，60字內）",
  "providerNotes": {
    "gemini": "Google Gemini 最新現役模型與多模態重點（45字內）",
    "chatgpt": "OpenAI ChatGPT 最新現役模型重點（45字內）",
    "claude": "Anthropic Claude 最新現役模型與功能重點（45字內）"
  }
}`;

      const { data, actualModelId, triedModels, sources } =
        await generateJsonWithModelFailover<RawPulseJson>({
          apiKey,
          candidateModels,
          prompt,
          useGoogleSearch: true,
          temperature: 0.2,
          validator: isRawPulseJson,
        });

      if (!data) return null;

      return {
        actualModelId,
        triedModels,
        payload: {
          snapshotDate: SNAPSHOT_VERIFIED_DATE,
          verifiedAt: formatTaipeiTimestamp(),
          headline: data.headline.trim() || fallbackRef.headline,
          providerNotes: {
            gemini:
              data.providerNotes.gemini.trim() ||
              fallbackRef.providerNotes.gemini,
            chatgpt:
              data.providerNotes.chatgpt.trim() ||
              fallbackRef.providerNotes.chatgpt,
            claude:
              data.providerNotes.claude.trim() ||
              fallbackRef.providerNotes.claude,
          },
          sources: sources.length > 0 ? sources : fallbackRef.sources,
        },
      };
    },
  });
}
