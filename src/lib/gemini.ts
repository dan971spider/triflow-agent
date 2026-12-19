import { GoogleGenAI } from "@google/genai";
import { extractJsonFromText } from "@/lib/json-extractor";
import { GroundingSource } from "@/types/agent";

interface GroundingChunkShape {
  web?: {
    uri?: string;
    title?: string;
  };
}

interface CandidateShape {
  groundingMetadata?: {
    groundingChunks?: GroundingChunkShape[];
    webSearchQueries?: string[];
  };
}

/**
 * 具備多模型三段容錯備援（例如 gemini-helium -> gemini-4-hydrogen -> gemini-3.5-flash-lite）的 JSON 生成器
 * 若前序模型遇到 404 / 403 / 429 或端點權限受限，自動切換下一個候選模型重試。
 */
export async function generateJsonWithModelFailover<T>(params: {
  apiKey: string;
  candidateModels: string[];
  prompt: string;
  useGoogleSearch?: boolean;
  temperature?: number;
  validator: (val: unknown) => val is T;
}): Promise<{
  data: T | null;
  actualModelId: string;
  triedModels: string[];
  sources: GroundingSource[];
  searchQueries: string[];
}> {
  const {
    apiKey,
    candidateModels,
    prompt,
    useGoogleSearch = false,
    temperature = 0.35,
    validator,
  } = params;

  const ai = new GoogleGenAI({ apiKey });
  const triedModels: string[] = [];
  let lastError: unknown = null;

  for (const modelId of candidateModels) {
    triedModels.push(modelId);
    try {
      // CRITICAL RULE: Never combine `tools: [{ googleSearch: {} }]` with `responseMimeType: "application/json"`
      const response = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: useGoogleSearch
          ? {
              tools: [{ googleSearch: {} }],
              temperature,
            }
          : {
              temperature,
            },
      });

      const rawText = response.text ?? "";
      const candidates = (response.candidates ?? []) as CandidateShape[];
      const firstMeta = candidates[0]?.groundingMetadata;

      const rawChunks = firstMeta?.groundingChunks ?? [];
      const seenUrls = new Set<string>();
      const sources: GroundingSource[] = [];

      for (const chunk of rawChunks) {
        const url = chunk.web?.uri?.trim();
        if (!url || !url.startsWith("http") || seenUrls.has(url)) continue;
        seenUrls.add(url);
        sources.push({
          title: chunk.web?.title?.trim() || "Google Search 即時查證來源",
          url,
        });
        if (sources.length >= 6) break;
      }

      const searchQueries = (firstMeta?.webSearchQueries ?? [])
        .map((q) => q.trim())
        .filter(Boolean)
        .slice(0, 5);

      const data = extractJsonFromText<T>(rawText, validator);
      if (data !== null) {
        return {
          data,
          actualModelId: modelId,
          triedModels,
          sources,
          searchQueries,
        };
      }
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[TriFlow TierRouter] Candidate model "${modelId}" failed (${msg}). Trying next failover candidate...`
      );
      continue;
    }
  }

  if (lastError) {
    throw lastError;
  }

  return {
    data: null,
    actualModelId: candidateModels[0] ?? "gemini-helium",
    triedModels,
    sources: [],
    searchQueries: [],
  };
}

/**
 * 具備多模型三段容錯備援的 Markdown 成品生成器
 */
export async function generateMarkdownWithModelFailover(params: {
  apiKey: string;
  candidateModels: string[];
  prompt: string;
  temperature?: number;
}): Promise<{
  markdown: string;
  actualModelId: string;
  triedModels: string[];
}> {
  const { apiKey, candidateModels, prompt, temperature = 0.45 } = params;
  const ai = new GoogleGenAI({ apiKey });
  const triedModels: string[] = [];
  let lastError: unknown = null;

  for (const modelId of candidateModels) {
    triedModels.push(modelId);
    try {
      const response = await ai.models.generateContent({
        model: modelId,
        contents: prompt,
        config: {
          temperature,
        },
      });

      const markdown = (response.text ?? "").trim();
      if (markdown) {
        return {
          markdown,
          actualModelId: modelId,
          triedModels,
        };
      }
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[TriFlow TierRouter] Sandbox candidate "${modelId}" failed (${msg}). Trying next failover candidate...`
      );
      continue;
    }
  }

  if (lastError) {
    throw lastError;
  }

  return {
    markdown: "",
    actualModelId: candidateModels[0] ?? "gemini-helium",
    triedModels,
  };
}
